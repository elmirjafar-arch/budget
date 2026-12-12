// The inbox: every shortcut (Apple Pay, bank notification, cash, receipt, note, category) posts here.
// Same answers and messages as the Google Sheets script's doPost, but on the family's database.
// `sql` is a postgres.js connection (npm:postgres) — the same code runs in the Supabase function and in tests.
import {
  buildTx_, skipReason_, SKIP_WORD, LEND_WORDS, ONEOFF_WORDS, clean_, snippet_, money_, parseSms_, parseAmount_, CURRENCY_MAP,
  merchantKeyword_, itemKey_, itemType_, norm_, titleCase_,
} from './readers.js';
import { compileRules, classify, findSamePayment, findOwnTransfer, paymentMessage, receiptStep, shopName, tagsIn, cleanTags } from './logic.js';

const INVISIBLE = /[​-‏‪-‮⁦-⁩﻿]/g;
const NO_CATEGORY = ['Income', 'Cash', 'Own transfer', 'Uncategorized'];   // shown by payment type, not a budget category
const FOLLOW_UP_MIN = 15;

export async function sha256(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}

// Reply as the shortcuts expect: "notify" is yes only when there is a message to show.
const reply = (o) => { if ('message' in o && !('notify' in o)) o.notify = String(o.message || '').trim() ? 'yes' : 'no'; return o; };

// opts: { now: () => Date, rate: async (currency, date) => number (₼ per 1 unit, 0 if unknown) }
export async function handleInbox(sql, body, opts = {}) {
  const now = opts.now ? opts.now() : new Date();
  const data = { ...(body || {}) };
  ['text', 'amount', 'merchant', 'note', 'what', 'where', 'card'].forEach(k => { if (data[k] != null) data[k] = String(data[k]).replace(INVISIBLE, ''); });
  const key = String(data.key || data.secret || '').trim();
  if (!key) return reply({ ok: false, error: 'no key', message: '❌ Not recorded: this shortcut has no key · open the app → Shortcuts' });
  const [k] = await sql`
    select k.id, k.household_id, k.user_id, k.last_tx_id, k.last_tx_at, k.last_cat, k.receipt_part, m.person
    from ingest_keys k join members m on m.household_id = k.household_id and m.user_id = k.user_id
    where k.key_hash = ${await sha256(key)} and k.revoked_at is null`;
  if (!k) return reply({ ok: false, error: 'unauthorized', message: '❌ Not recorded: this shortcut\'s key is not valid any more · open the app → Shortcuts' });

  // one message at a time per family: the Apple Pay tap and the bank push of one payment often arrive together
  return sql.begin(async (db) => {
    await db`select pg_advisory_xact_lock(hashtext(${k.household_id}::text))`;
    await db`update ingest_keys set last_used_at = ${now} where id = ${k.id}`;
    const ctx = { db, k, hid: k.household_id, now, opts };
    const src = String(data.source || '').trim().toLowerCase();
    // the e-kassa page before the receipt has loaded (only its "Çeki yüklə" button): nothing to read yet
    if (/[çc]eki\s*y[üu]kl/i.test(String(data.text || '')) && !/m\S?hsulun|c\S?mi|fiskal/i.test(String(data.text || '')))
      return reply({ ok: false, result: 'receipt-not-open', message: '🧾 The receipt is not open yet · tap "Çeki yüklə", wait until the items show, then share again' });
    if (src === 'note') return reply(await addNote(ctx, data));
    if (src === 'category') return reply(await setCategory(ctx, data));
    if (src === 'subcategory') return reply(await setSubcategory(ctx, data));
    if (['receipt', 'receipt-full', 'receiptfull', 'receipts', 'cek', 'çek'].includes(src) ||
        (src !== 'cash' && src !== 'applepay' && /m\S?hsulun ad\S|obyektin ad\S|sat\S{1,3}\s*[çc]eki|fiskal id/i.test(String(data.text || ''))))
      return reply(await addReceipt(ctx, data));
    return reply(await addPayment(ctx, data, src));
  });
}

async function loadRules(db, hid) {
  const rows = await db`
    select r.keyword, c.name as category, coalesce(s.name, 'General') as subcategory, r.display_name, c.kind, r.sort, r.tags, r.one_off, r.min_amount, r.max_amount
    from rules r join categories c on c.id = r.category_id left join subcategories s on s.id = r.subcategory_id
    where r.household_id = ${hid} and r.deleted_at is null and c.deleted_at is null`;
  return compileRules(rows);
}

// category / subcategory names → ids (a missing subcategory is created, e.g. "Mom" under "Paid for others")
async function resolve(db, hid, catName, subName) {
  if (!catName || NO_CATEGORY.includes(catName)) return { category_id: null, subcategory_id: null, kind: null };
  const [c] = await db`select id, kind from categories where household_id = ${hid} and name = ${catName} and deleted_at is null`;
  if (!c) return { category_id: null, subcategory_id: null, kind: null };
  if (!subName || subName === 'General') return { category_id: c.id, subcategory_id: null, kind: c.kind };
  let [s] = await db`select id from subcategories where category_id = ${c.id} and name = ${subName}`;
  if (!s) [s] = await db`insert into subcategories(household_id, category_id, name, sort) values (${hid}, ${c.id}, ${subName}, 999)
                          on conflict (category_id, name) do update set deleted_at = null returning id`;
  return { category_id: c.id, subcategory_id: s.id, kind: c.kind };
}

// Puts the rule-based category on payments (all of them, or the given ids). Payments a person categorised keep theirs.
async function recategorize(db, hid, ids) {
  const rules = await loadRules(db, hid);
  const rows = ids
    ? await db`select t.*, c.name as cat_name, s.name as sub_name from transactions t left join categories c on c.id = t.category_id left join subcategories s on s.id = t.subcategory_id
               where t.household_id = ${hid} and t.id in ${db(ids)}`
    : await db`select t.*, c.name as cat_name, s.name as sub_name from transactions t left join categories c on c.id = t.category_id left join subcategories s on s.id = t.subcategory_id
               where t.household_id = ${hid} and t.deleted_at is null and t.category_set_by = 'rule'`;
  const cache = new Map();
  for (const t of rows) {
    if (t.category_set_by === 'person') continue;
    const c = classify(t, rules);
    const key = c.category + '|' + c.subcategory;
    if (!cache.has(key)) cache.set(key, await resolve(db, hid, c.category, c.subcategory));
    const r = cache.get(key);
    const patch = {};
    if (r.category_id !== t.category_id) patch.category_id = r.category_id;
    if (r.subcategory_id !== t.subcategory_id) patch.subcategory_id = r.subcategory_id;
    // Mapping "display name": AZERIGAZ 1001… → Azerigaz (the original name is kept in raw)
    if (c.display && t.merchant && t.merchant !== c.display && t.type !== 'transfer') {
      patch.merchant = c.display;
      if (!String(t.raw || '').trim()) patch.raw = 'Original name: ' + t.merchant;
    }
    if (!t.one_off && (c.oneoff || ONEOFF_WORDS.test(String(t.what || '') + ' ' + String(t.note || '')))) patch.one_off = true;
    // tags: the rule's, plus any #hashtag written in what/note (added, never removed)
    const want = cleanTags([...(t.tags || []), ...(c.tags || []), ...tagsIn(String(t.what || '') + ' ' + String(t.note || ''))]);
    if (want.length !== (t.tags || []).length) patch.tags = want;
    if (Object.keys(patch).length) await db`update transactions set ${db(patch)} where id = ${t.id}`;
  }
}

async function txView(db, id) {
  const [t] = await db`select t.*, coalesce(c.name, case when t.type = 'income' then 'Income' when t.merchant in ('ATM withdrawal','Cash deposit','Cash found') then 'Cash'
      when t.merchant = 'Between my cards' then 'Own transfer' else 'Uncategorized' end) as category, coalesce(s.name, 'General') as subcategory, c.kind
    from transactions t left join categories c on c.id = t.category_id left join subcategories s on s.id = t.subcategory_id where t.id = ${id}`;
  return t;
}

async function placesOff(db, hid, person) {
  const [h] = await db`select settings->'placesOff' as off from households where id = ${hid}`;
  return !!(h && h.off && h.off[person || '']);
}

async function addPayment(ctx, data, src) {
  const { db, k, hid, now, opts } = ctx;
  if (SKIP_WORD.test(String(data.note || '')))
    return { ok: true, result: 'skipped', ask: 'no', askCat: 'no', message: '⏭ Not recorded · you typed "' + String(data.note).trim() + '"' };
  const ownCards = (await db`select last4 from cards where household_id = ${hid} and deleted_at is null`).map(r => r.last4);
  const tx = buildTx_(data, ownCards);
  if (!tx) {
    const why = skipReason_(data);
    await db`insert into skipped(household_id, ts, source, text, reason) values (${hid}, ${now}, ${data.source || ''}, ${String(data.text || data.amount || '').slice(0, 4000)}, ${why})`;
    // adverts, codes, reminders… from bank notifications stay quiet (no "message"); typed entries always answer
    const quiet = src !== 'cash' && src !== 'receipt';
    const out = { ok: true, result: 'skipped', reason: why, silent: quiet ? 'yes' : 'no', notify: quiet ? 'no' : 'yes' };
    if (!quiet) out.message = '⏭ Not recorded · ' + why + snippet_(data.text || data.amount);
    return out;
  }
  tx.ts = now;
  // where it happened (the Apple Pay shortcut can send the phone's location): lat/lng, or "40.40, 49.86"
  // …unless this person turned places off in Settings → Privacy: then it is dropped here and never stored
  const loc = readLocation(data);
  if (loc && !(await placesOff(db, hid, k.person))) { tx.lat = loc.lat; tx.lng = loc.lng; }
  // another currency → ₼ at the central bank (CBAR) rate of the day, original kept
  if (tx.currency && tx.currency !== 'AZN' && opts.rate) {
    const rate = await opts.rate(tx.currency, now).catch(() => 0);
    if (rate) {
      tx.orig_amount = Math.round(tx.amount * 100) / 100; tx.orig_currency = tx.currency;
      tx.raw = (tx.raw ? tx.raw + ' ' : '') + '[' + tx.orig_amount + ' ' + tx.currency + ' × ' + rate.toFixed(4) + ' CBAR]';
      tx.amount = Math.round(tx.orig_amount * rate * 100) / 100; tx.currency = 'AZN';
    }
  }
  await captureBalance(db, hid, tx.raw, tx.card, now);

  const recent = await db`select id, ts, amount, split_total, source, raw, card, type, merchant, what, deleted_at, lat, lng from transactions
    where household_id = ${hid} and ts > ${new Date(now.getTime() - 20 * 60000)} order by ts desc limit 50`;
  const same = findSamePayment(tx, recent);
  if (same) {
    const r = recent.find(x => x.id === same.id);
    if (r.deleted_at) return { ok: true, result: 'skipped', ask: 'no', askCat: 'no', message: '⏭ Not recorded · you skipped this payment' };
    if (tx.lat != null && r.lat == null) { same.patch.lat = tx.lat; same.patch.lng = tx.lng; }
    await db`update transactions set ${db(same.patch)} where id = ${same.id}`;
    await recategorize(db, hid, [same.id]);
    const t = await txView(db, same.id);
    return { ok: true, result: 'merged', id: same.id, ask: 'no', amount: t.amount, category: t.category + ' / ' + t.subcategory,
      message: paymentMessage(t, true, t.kind) };
  }
  const pairedId = findOwnTransfer(tx, recent.filter(x => !x.deleted_at), ownCards);
  if (pairedId) {
    await db`update transactions set type = 'transfer', merchant = 'Between my cards' where id = ${pairedId}`;
    tx.type = 'transfer'; tx.merchant = 'Between my cards';
  }
  const [row] = await db`insert into transactions ${db({
    household_id: hid, ts: now, amount: tx.amount, orig_amount: tx.orig_amount || null, orig_currency: tx.orig_currency || null,
    type: tx.type, merchant: tx.merchant || null, what: tx.what || null, note: tx.note || null, card: tx.card || null,
    source: tx.source, raw: tx.raw || null, paid_by: k.person, created_by: k.user_id, lat: tx.lat ?? null, lng: tx.lng ?? null,
    reviewed: !String(tx.source || '').split('+').some(x => ['applepay', 'sms', 'push'].includes(x)),   // automatic ones wait in To review
  })} returning id`;
  await recategorize(db, hid, pairedId ? [row.id, pairedId] : [row.id]);
  await db`update ingest_keys set last_tx_id = ${row.id}, last_tx_at = ${now} where id = ${k.id}`;
  const t = await txView(db, row.id);
  return { ok: true, result: pairedId ? 'added (transfer between your cards)' : 'added', id: row.id, ask: 'yes', amount: t.amount,
    category: t.category + ' / ' + t.subcategory, message: paymentMessage(t, false, t.kind) };
}

export function readLocation(data) {
  let lat = Number(String(data.lat ?? '').replace(',', '.')), lng = Number(String(data.lng ?? data.lon ?? '').replace(',', '.'));
  if (!(isFinite(lat) && isFinite(lng)) || (!lat && !lng)) {
    const m = String(data.location || data.loc || '').match(/(-?\d{1,2}[.,]\d+)\s*[,; ]\s*(-?\d{1,3}[.,]\d+)/);
    if (!m) return null;
    lat = Number(m[1].replace(',', '.')); lng = Number(m[2].replace(',', '.'));
  }
  if (!(lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) || (!lat && !lng)) return null;
  return { lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5 };
}

async function captureBalance(db, hid, raw, card, now) {
  const m = String(raw || '').replace(/ /g, ' ')
    .match(/(?:balans|balance|qal[ıi]q|баланс|остаток)\s*[:\-]?\s*([+\-−]?\d+(?:[.,]\d{3})*(?:[.,]\d{1,2})?)\s*(AZN|USD|EUR|₼|\$|€)?/i);
  const d = String(card || '').replace(/\D/g, '').slice(-4);
  if (!m || d.length !== 4) return;
  await db`insert into cards(household_id, last4, balance, balance_at) values (${hid}, ${d}, ${parseAmount_(m[1])}, ${now})
           on conflict (household_id, last4) do update set balance = excluded.balance, balance_at = excluded.balance_at`;
}

// the payment a follow-up (note / category) belongs to: the last one this phone reported, within 15 minutes
async function lastTx(ctx, data) {
  const { db, k, hid, now } = ctx;
  const id = data.id || (k.last_tx_id && now - new Date(k.last_tx_at) < FOLLOW_UP_MIN * 60000 ? k.last_tx_id : null);
  if (!id) return null;
  const [t] = await db`select * from transactions where id = ${id} and household_id = ${hid}`;
  return t || null;
}

async function categoryQuestion(ctx, t, out) {
  const v = await txView(ctx.db, t.id);
  out.category = v.category + ' / ' + v.subcategory;
  out.askCat = v.category === 'Uncategorized' && v.type === 'expense' ? 'yes' : 'no';
  if (out.askCat === 'yes') out.cats = (await ctx.db`select name from categories where household_id = ${ctx.hid} and deleted_at is null and name <> 'Uncategorized' order by sort`).map(r => r.name).join('\n');
  return out;
}

async function addNote(ctx, data) {
  const { db, hid } = ctx;
  const t = await lastTx(ctx, data);
  if (!t) return { ok: false, error: 'bad row' };
  if (SKIP_WORD.test(String(data.text || data.note || ''))) {
    await db`update transactions set deleted_at = ${ctx.now} where id = ${t.id}`;
    return { ok: true, result: 'skipped', message: '⏭ Removed · ' + money_(t.amount) + (t.merchant ? ' · ' + t.merchant : '') };
  }
  const note = clean_(data.text || data.note);
  if (note) {
    const patch = { note };
    // "borc atam" on something taken as a move between your cards: it was money for someone, put it back
    if (LEND_WORDS.test(note) && t.type === 'transfer' && t.merchant === 'Between my cards') {
      const p = parseSms_(String(t.raw || ''));
      patch.type = p ? p.type : 'expense'; patch.merchant = (p && p.merchant) || null;
    }
    await db`update transactions set ${db(patch)} where id = ${t.id}`;
    await recategorize(db, hid, [t.id]);
  }
  const out = await categoryQuestion(ctx, t, { ok: true, result: note ? 'note saved' : 'no note' });
  const [{ one_off }] = await db`select one_off from transactions where id = ${t.id}`;
  out.message = note ? '📝 Note saved · ' + out.category.replace(' / ', ' › ') + (one_off ? ' · tagged one-off' : '') : '';
  return out;
}

async function setCategory(ctx, data) {
  const { db, k, hid, now } = ctx;
  const t = await lastTx(ctx, data);
  const cat = String(data.text || data.category || '').trim();
  if (!t || !cat) return { ok: false, error: 'bad row or category' };
  const r = await resolve(db, hid, cat, 'General');
  if (!r.category_id) return { ok: false, error: 'unknown category', message: '⚠ No category called "' + cat + '"' };
  const kw = merchantKeyword_(t.merchant);
  if (kw) {
    await db`insert into rules(household_id, keyword, category_id, subcategory_id, mine, sort)
             values (${hid}, ${kw}, ${r.category_id}, null, true, ${-Math.floor(now.getTime() / 1000)})
             on conflict (household_id, keyword, (coalesce(min_amount, -1)), (coalesce(max_amount, -1))) do update set category_id = excluded.category_id, subcategory_id = null, mine = true, sort = excluded.sort, deleted_at = null`;
    await db`update transactions set category_set_by = 'rule' where id = ${t.id}`;
    await recategorize(db, hid);
  } else {
    await db`update transactions set category_id = ${r.category_id}, subcategory_id = null, category_set_by = 'person' where id = ${t.id}`;
  }
  await db`update transactions set reviewed = true where id = ${t.id}`;   // picked right after paying: nothing left to review
  await db`update ingest_keys set last_cat = ${db.json({ tx: t.id, kw, cat, at: now.getTime() })} where id = ${k.id}`;
  const subs = ['General'].concat((await db`select name from subcategories where category_id = ${r.category_id} and deleted_at is null order by sort, name`).map(x => x.name));
  return { ok: true, result: kw ? 'saved · "' + kw + '" will always be ' + cat : 'saved', subs: subs.slice(0, 25).join('\n'),
    message: kw ? '🏷 ' + cat + ' · remembered for "' + kw + '"' : '🏷 ' + cat };
}

async function setSubcategory(ctx, data) {
  const { db, k, hid, now } = ctx;
  const sub = String(data.text || data.subcategory || '').trim();
  const last = k.last_cat;
  if (!last || now.getTime() - last.at > FOLLOW_UP_MIN * 60000 || !sub) return { ok: false, error: 'pick a category first' };
  const r = await resolve(db, hid, last.cat, sub);
  if (last.kw) {
    await db`update rules set subcategory_id = ${r.subcategory_id} where household_id = ${hid} and keyword = ${last.kw}`;
    await recategorize(db, hid);
  } else {
    await db`update transactions set category_id = ${r.category_id}, subcategory_id = ${r.subcategory_id}, category_set_by = 'person' where id = ${last.tx} and household_id = ${hid}`;
  }
  return { ok: true, result: 'saved', category: last.cat + ' / ' + sub,
    message: '🏷 Saved · ' + last.cat + (sub && sub !== 'General' ? ' › ' + sub : '') + (last.kw ? ' · next time automatic' : '') };
}

async function addReceipt(ctx, data) {
  const { db, k, hid, now } = ctx;
  const s = receiptStep(k.receipt_part, data, now.getTime());
  if (s.step === 'same') {
    await db`update ingest_keys set receipt_part = ${db.json({ text: s.text, n: s.n, ts: now.getTime() })} where id = ${k.id}`;
    return { ok: true, result: 'partial', message: s.message };
  }
  if (s.step === 'wait') {
    await db`update ingest_keys set receipt_part = ${db.json({ text: s.text, n: s.n, ts: now.getTime() })} where id = ${k.id}`;
    return { ok: true, result: 'partial', message: s.message };
  }
  await db`update ingest_keys set receipt_part = null where id = ${k.id}`;
  const r = s.parsed;
  if (!s.ok) {
    await db`insert into skipped(household_id, ts, source, text, reason) values (${hid}, ${now}, 'receipt', ${s.text.slice(0, 45000)}, ${s.message})`;
    return { ok: false, result: 'unreadable', message: s.message };
  }
  if (r.no) {
    const [dup] = await db`select id from receipts where household_id = ${hid} and number = ${String(r.no)} and total = ${r.total} and deleted_at is null`;
    if (dup) return { ok: true, result: 'duplicate', message: '↺ This receipt was already added · ' + money_(r.total) };
  }
  const when = r.date || now;
  // the payment it belongs to: same total, within 2 days
  const [pay] = r.total ? await db`select id, note from transactions where household_id = ${hid} and type = 'expense' and deleted_at is null
      and abs(amount - ${r.total}) <= 0.011 and ts between ${new Date(when.getTime() - 2 * 864e5)} and ${new Date(when.getTime() + 2 * 864e5)}
      order by abs(extract(epoch from ts - ${when})) limit 1` : [];
  const shop = shopName(r.shop);
  const own = { list: (await db`select keyword, item_type from item_type_rules where household_id = ${hid} and deleted_at is null`)
    .map(x => ({ k: norm_(x.keyword), t: x.item_type })).sort((a, b) => b.k.length - a.k.length), types: {} };
  const [rc] = await db`insert into receipts ${db({ household_id: hid, ts: when, shop, number: r.no ? String(r.no) : (r.fiscal || null), total: r.total || null,
    transaction_id: pay ? pay.id : null, raw_text: s.text.slice(0, 45000) })} returning id`;
  const items = r.items.map(it => ({ household_id: hid, receipt_id: rc.id, name: titleCase_(itemKey_(it.name)), raw: it.name, qty: it.qty, unit: it.unit,
    price: it.price, total: it.total, item_type: itemType_(it.name, own) }));
  await db`insert into receipt_items ${db(items)}`;
  if (pay && !String(pay.note || '').trim())
    await db`update transactions set note = ${'🧾 ' + items.map(x => x.name).slice(0, 4).join(', ') + (items.length > 4 ? ' +' + (items.length - 4) : '')} where id = ${pay.id}`;
  const checked = r.ok ? '' : ' · ⚠ items add up to ' + money_(r.sum) + ', receipt says ' + money_(r.total);
  return { ok: true, result: 'receipt', items: items.length,
    message: '🧾 ' + items.length + ' item' + (items.length === 1 ? '' : 's') + ' from ' + shop + ' · ' + money_(r.total) + (pay ? ' · linked to the payment' : ' · no matching payment found') + checked };
}

// ₼ per 1 unit of a currency from the central bank (CBAR), looking back up to 5 days for weekends and holidays.
export async function cbarRate(cur, date, fetchFn = fetch) {
  for (let back = 0; back < 6; back++) {
    const d = new Date(date.getTime() - back * 864e5 + 4 * 3600e3);   // Baku date
    const ds = String(d.getUTCDate()).padStart(2, '0') + '.' + String(d.getUTCMonth() + 1).padStart(2, '0') + '.' + d.getUTCFullYear();
    try {
      const xml = await (await fetchFn('https://www.cbar.az/currencies/' + ds + '.xml')).text();
      const m = xml.match(new RegExp('Code="' + cur + '"[\\s\\S]*?<Nominal>\\s*([\\d.,]+)[\\s\\S]*?<Value>\\s*([\\d.,]+)'));
      if (m) { const rate = Number(m[2].replace(',', '.')) / (Number(m[1].replace(',', '.')) || 1); if (rate > 0) return rate; }
    } catch (e) {}
  }
  return 0;
}
