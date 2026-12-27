// The parts of the Google Sheets script that worked on sheet rows, rewritten for plain objects.
// Used by the inbox (server) and by the app (to show categories instantly, even offline).
import {
  norm_, escape_, money_, LEND_WORDS, REIMB_CAT, personOf_, DEDUPE_MINUTES, AUTO_SOURCES,
  titleCase_, isAutoNotice_, isTransferWord_, hasSender_, receiptNewLines_, parseReceipt_, recLine_,
} from './readers.js';

const NOT_SPENDING = ['Saving', 'Reimbursable', 'Transfer'];
const digits = (v) => String(v || '').replace(/\D/g, '');

// rules: [{ keyword, category, subcategory, display_name, kind, sort }] → ready to match, in "sort" order (first match wins,
// like the rows of the Mapping tab: a rule learned from your fix gets the lowest number, so it is tried first).
export function compileRules(rules) {
  return rules
    .filter(r => String(r.keyword || '').trim() && r.category)
    .map(r => ({
      kw: String(r.keyword).trim(), cat: r.category, sub: r.subcategory || 'General', display: r.display_name || '',
      sort: Number(r.sort) || 0, reimb: r.kind === 'Reimbursable' || r.category === REIMB_CAT,
      min: r.min_amount == null || r.min_amount === '' ? null : Number(r.min_amount), max: r.max_amount == null || r.max_amount === '' ? null : Number(r.max_amount),
      tags: Array.isArray(r.tags) ? r.tags : [], oneoff: !!r.one_off,
      re: new RegExp('(^|[^\\p{L}\\d])' + escape_(norm_(r.keyword)) + '($|[^\\p{L}\\d])', 'u'),
    }))
    .map((r, i) => ({ r, i })).sort((a, b) => ((a.r.min == null && a.r.max == null) - (b.r.min == null && b.r.max == null)) || (a.r.sort - b.r.sort) || (a.i - b.i)).map(x => x.r);   // amount-range rules are tried first
}
// a rule with an amount range only fits payments in it ("Bolt over ₼30" → Travel)
const fits = (r, tx) => { const a = Number(tx.amount); return !(r.min != null && !(a >= r.min)) && !(r.max != null && !(a <= r.max)); };

// #hashtags written in what/note become tags: "cake #birthday" → ['birthday']
export function tagsIn(text) {
  const out = []; String(text || '').replace(/(^|\s)#([\p{L}\d][\p{L}\d_-]{0,29})/gu, (_, a, w) => { w = w.toLowerCase(); if (!out.includes(w)) out.push(w); return _; });
  return out;
}
export function cleanTags(list) {
  return [...new Set([].concat(list || []).map(x => String(x || '').trim().replace(/^#+/, '').toLowerCase().replace(/\s+/g, '-').slice(0, 30)).filter(Boolean))].slice(0, 10);
}

// tx: { type, merchant, what, note, raw, category?, subcategory? (set by a person) } → { category, subcategory, display }
export function classify(tx, rules) {
  const manSub = String(tx.manualSub || '').trim();
  if (tx.manualCat) return { category: tx.manualCat, subcategory: manSub || 'General', display: '' };
  const type = String(tx.type || '').toLowerCase();
  const mine = (String(tx.what || '') + ' ' + String(tx.note || '')).trim();
  const out = (c, s, d, r) => ({ category: c, subcategory: s, display: d || '', tags: r ? r.tags : [], oneoff: !!(r && r.oneoff) });
  if ((type === 'expense' || type === 'income') && LEND_WORDS.test(mine)) return out(REIMB_CAT, manSub || personOf_(mine));
  if (type === 'income') {
    const texts = [mine, tx.merchant, tx.raw].map(norm_);
    for (let k = 0; k < texts.length; k++) {
      if (!texts[k]) continue;
      for (const r of rules) if (r.reimb && fits(r, tx) && r.re.test(texts[k])) return out(r.cat, manSub || r.sub, k > 0 ? r.display : '', r);
    }
    return out('Income', manSub || 'General');
  }
  if (type === 'transfer') {
    const m = String(tx.merchant || '');
    if (m === 'ATM withdrawal') return out('Cash', 'ATM withdrawal');
    if (m === 'Cash deposit') return out('Cash', 'Cash deposit');
    if (m === 'Cash found') return out('Cash', 'Cash found');
    if (m === 'Between my cards') return out('Own transfer', 'Between my cards');
    return out('Family transfers', manSub || 'Own accounts');
  }
  // what you wrote beats the shop name, which beats the raw bank text
  const texts = [String(tx.what || '') + ' ' + String(tx.note || ''), tx.merchant, tx.raw].map(norm_);
  for (let k = 0; k < texts.length; k++) {
    if (!texts[k]) continue;
    for (const r of rules) if (fits(r, tx) && r.re.test(texts[k])) return out(r.cat, manSub || r.sub, k > 0 ? r.display : '', r);
  }
  // A4: no rule knows this shop — guess from words in its name (Azerbaijani, Russian, English); still better than "No category"
  const name = norm_(String(tx.merchant || '') + ' ' + String(tx.what || ''));
  for (const [re, c, sub] of GUESS) if (re.test(name)) return out(c, manSub || sub, '');
  return out('Uncategorized', manSub || 'Unmapped');
}
// word → category for shops no rule knows; whole words only, checked in this order
const W = (s) => new RegExp('(^|[^\\p{L}])(' + s + ')', 'iu');
const GUESS = [
  [W('aptek|apteka|pharm|eczane|аптек'), 'Health', 'Pharmacy'],
  [W('stomatolo|dental|dent |di[sş] klinika'), 'Health', 'Dentist'],
  [W('klinik|clinic|hospital|x[əe]st[əe]xana|tibb|medical|medic|laboratori|lab |поликлиник|больниц'), 'Health', 'Doctor & clinic'],
  [W('azpetrol|socar petrol|lukoil|benzin|yanacaq|petrol|fuel|azs|gas station|азс|заправк'), 'Car', 'Fuel'],
  [W('avtoyuma|moyka|car ?wash|автомойк'), 'Car', 'Car wash'],
  [W('parking|parkovka|dayanacaq|парковк'), 'Car', 'Parking'],
  [W('servis|autoservice|avtoservis|shinomontaj|s[ıi]nomontaj|tire|t[əe]k[əe]r|автосервис'), 'Car', 'Service & repair'],
  [W('taksi|taxi|uber|bolt|yango|такси'), 'Transport', 'Taxi'],
  [W('metro|bakikart|bak[ıi]kart|avtobus|bus '), 'Transport', 'Public transport'],
  [W('hotel|otel|hostel|booking|airbnb|гостиниц|отель'), 'Travel', 'Hotels'],
  [W('airlines|airways|avia|azal|pegasus|flydubai|wizz|turkish air|аэрофлот'), 'Travel', 'Flights'],
  [W('wolt|bolt food|yemeksepeti|delivery|çatdırılma|catdirilma|доставк'), 'Eating out', 'Delivery'],
  [W('coffee|kofe|caf[eé]|kafe|q[əe]hv[əe]|starbucks|costa|кофе|кафе'), 'Eating out', 'Cafe & coffee'],
  [W('burger|pizza|pizzeria|d[öo]n[əe]r|doner|lavash|lava[şs]|kfc|mcdonald|fast ?food|shawarma|шаурм'), 'Eating out', 'Fast food'],
  [W('restoran|restaurant|kabab|kebab|grill|steak|sushi|bistro|lounge|ресторан'), 'Eating out', 'Restaurant'],
  [W('[çc][öo]r[əe]k|bakery|pekarn|chorek|выпечк|пекарн|hleb|xl[əe]b'), 'Groceries', 'Bakery'],
  [W('[əe]t |butcher|qəssab|q[əe]ssab|myaso|мясо|balıq|baliq|fish'), 'Groceries', 'Butcher & fish'],
  [W('meyv[əe]|t[əe]r[əe]v[əe]z|fruit|vegetable|овощ|фрукт'), 'Groceries', 'Fruits & vegetables'],
  [W('bazar|bazaar|рынок'), 'Groceries', 'Market & bazaar'],
  [W('market|supermarket|hypermarket|minimarket|mağaza|magaza|ərzaq|[əe]rzaq|grocery|магазин|продукт|универсам'), 'Groceries', 'Supermarket'],
  [W('b[əe]rb[əe]r|barber|salon|beauty|g[öo]z[əe]llik|spa |парикмахер|салон'), 'Personal care', 'Salon & spa'],
  [W('kosmetik|cosmetic|parfum|perfume|makeup|косметик'), 'Personal care', 'Cosmetics'],
  [W('geyim|clothing|fashion|boutique|butik|одежд'), 'Clothing & shoes', 'Clothes'],
  [W('ayaqqab|shoes|обув'), 'Clothing & shoes', 'Shoes'],
  [W('oyuncaq|toys|toy |игрушк'), 'Kids', 'Toys'],
  [W('u[şs]aq ba[ğg]ças[ıi]|kindergarten|bağça|bagca|детский сад'), 'Kids', 'Kindergarten'],
  [W('kitab|book|книг'), 'Education', 'Books'],
  [W('kurs|course|academy|akademiya|t[əe]dris|курс'), 'Education', 'Courses'],
  [W('gym|fitness|idman|sport|pool|hovuz|фитнес|спорт'), 'Sports & fitness', 'Gym'],
  [W('kino|cinema|cinemaplus|park cinema|кино'), 'Entertainment', 'Cinema'],
  [W('teatr|theatre|theater|konsert|concert|ticket|bilet|iticket|билет'), 'Entertainment', 'Events & tickets'],
  [W('g[üu]l|[çc]i[çc][əe]k|flower|flora|цвет'), 'Gifts & charity', 'Flowers'],
  [W('elektronika|electronics|kontakt|irshad|baku electronics|smartfon|telefon'), 'Electronics', 'Phones & computers'],
  [W('mebel|furniture|ikea|interior|мебел'), 'Home', 'Furniture & decor'],
  [W('tikinti|hardware|repair|t[əe]mir|ремонт|строй'), 'Home', 'Repairs'],
  [W('azercell|bakcell|nar |narmobile|mobile|mobil'), 'Housing & bills', 'Mobile'],
  [W('internet|provider|aile|citynet|katv|ktv'), 'Housing & bills', 'Internet & TV'],
  [W('azeri[şs]iq|azerishiq|elektrik|electric|svet'), 'Housing & bills', 'Electricity'],
  [W('azeriqaz|azerigaz|qaz |gas bill'), 'Housing & bills', 'Gas'],
  [W('azersu|su |water'), 'Housing & bills', 'Water'],
  [W('s[ıi][ğg]orta|insurance|страхов'), 'Insurance, fees & taxes', 'Other insurance'],
  [W('netflix|spotify|youtube|apple\\.com|icloud|google storage|subscription|abun[əe]'), 'Subscriptions', 'Streaming'],
];

// One payment often arrives 2–3 times (Apple Pay tap, bank push, SMS). Returns the earlier record it repeats, and what to update on it.
// recent: the family's payments from the last ~15 minutes: { id, ts, amount, source ('push+applepay'), raw, card, type, merchant, what }
export function findSamePayment(tx, recent) {
  if (AUTO_SOURCES.indexOf(tx.source) === -1) return null;   // cash and typed entries are never merged
  const list = recent.slice().sort((a, b) => new Date(b.ts) - new Date(a.ts));
  for (const r of list) {
    if (Math.abs(new Date(tx.ts) - new Date(r.ts)) / 60000 > DEDUPE_MINUTES) continue;
    if (Math.abs(Number(r.split_total || r.amount) - tx.amount) > 0.005) continue;   // a split payment: the bank still says the full amount
    const have = String(r.source || '').split('+');
    if (!have.every(x => AUTO_SOURCES.indexOf(x) !== -1)) continue;
    const oneIsNotice = isAutoNotice_(tx.raw) !== isAutoNotice_(String(r.raw || ''));
    if (have.indexOf(tx.source) !== -1 && !oneIsNotice) continue;
    const involvesApplePay = tx.source === 'applepay' || have.indexOf('applepay') !== -1;
    const c1 = digits(r.card).slice(-4), c2 = digits(tx.card).slice(-4);
    if (!involvesApplePay && c1.length === 4 && c2.length === 4 && c1 !== c2) continue;
    const ownLeg = r.type === 'transfer' && r.merchant === 'Between my cards';
    if (r.type !== tx.type && !ownLeg) continue;
    const patch = {};
    if (tx.source === 'applepay') {
      if (tx.merchant) patch.merchant = tx.merchant;
      if (tx.card) patch.card = tx.card;
    } else {
      if (!r.raw || /^Original name: /.test(String(r.raw))) patch.raw = tx.raw;
      if (!r.merchant && tx.merchant) patch.merchant = tx.merchant;
      if (!r.what && tx.what) patch.what = tx.what;
      if (!r.card && tx.card) patch.card = tx.card;
      if (isAutoNotice_(String(r.raw || '')) && !isAutoNotice_(tx.raw)) { patch.raw = tx.raw; if (tx.merchant) patch.merchant = tx.merchant; }
    }
    patch.source = AUTO_SOURCES.filter(x => have.indexOf(x) !== -1 || x === tx.source).join('+');
    return { id: r.id, patch };
  }
  return null;
}

// Money left one of your cards and the same amount arrived on another: moving money, not spending.
// Returns the id of the other half, or null.
export function findOwnTransfer(tx, recent, ownCards) {
  const bank = (src) => String(src || '').split('+').every(x => x === 'sms' || x === 'push');
  if (!bank(tx.source) || (tx.type !== 'expense' && tx.type !== 'income')) return null;
  const list = recent.slice().sort((a, b) => new Date(b.ts) - new Date(a.ts));
  for (const r of list) {
    if (Math.abs(new Date(tx.ts) - new Date(r.ts)) / 60000 > DEDUPE_MINUTES) continue;
    if (Math.abs(Number(r.amount) - tx.amount) > 0.005) continue;
    if (!bank(r.source)) continue;
    const otherType = tx.type === 'expense' ? 'income' : 'expense';
    const c1 = digits(r.card), c2 = digits(tx.card);
    if (c1 && c2 && c1 === c2) continue;
    const ownLeg = r.type === 'transfer' && r.merchant === 'Between my cards';
    if (r.type !== otherType && !ownLeg) continue;
    const bothMine = c1.length >= 4 && c2.length >= 4 && ownCards.indexOf(c1.slice(-4)) !== -1 && ownCards.indexOf(c2.slice(-4)) !== -1;
    const outRaw = tx.type === 'expense' ? tx.raw : String(r.raw || '');
    const inRaw = tx.type === 'expense' ? String(r.raw || '') : tx.raw;
    if (!ownLeg && !isTransferWord_(outRaw)) continue;
    if (!ownLeg && !bothMine && !isTransferWord_(inRaw)) continue;
    if (!ownLeg && !bothMine && hasSender_(inRaw)) continue;
    return r.id;
  }
  return null;
}

// The reply the phone shows after a payment is recorded.
export function paymentMessage(tx, merged, kind) {
  const amount = (tx.currency || 'AZN') === 'AZN' ? money_(tx.amount) : (Math.round(Number(tx.amount) * 100) / 100) + ' ' + tx.currency;
  const place = String(tx.what || tx.merchant || '').trim();
  const at = place ? ' · ' + place : '';
  const cat = tx.category, sub = tx.subcategory || '';
  const catText = cat + (sub && sub !== 'General' ? ' › ' + sub : '');
  if (merged) return '↺ Same payment, counted once · ' + amount + at;
  if (tx.type === 'transfer' && tx.merchant === 'Between my cards') return '↔ ' + amount + ' moved between your cards · not spending';
  if (tx.type === 'transfer' && tx.merchant === 'ATM withdrawal') return '💵 ' + amount + ' ATM withdrawal · added to cash in pocket';
  if (tx.type === 'transfer' && tx.merchant === 'Cash deposit') return '💵 ' + amount + ' cash put on card · not income';
  if (tx.type === 'income' && kind === 'Reimbursable') return '↩ ' + amount + ' paid back · ' + (sub || 'Others') + ' · not income';
  if (tx.type === 'income') return '➕ Income ' + amount + at;
  if (cat === 'Uncategorized') return '⚠ ' + amount + at + ' · no category yet';
  if (tx.one_off) return '✅ ' + amount + at + ' → ' + catText + ' · one-off';
  if (kind === 'Saving') return '💰 ' + amount + at + ' → ' + catText + ' · saved, not spending';
  if (kind === 'Reimbursable') return '🤝 ' + amount + at + ' · paid for ' + (sub || 'others') + ' · they owe you, not spending';
  if (kind === 'Repayment') return '💳 ' + amount + at + ' → ' + catText + ' · debt repayment';
  return '✅ ' + amount + at + ' → ' + catText;
}
export const isSpending = (kind) => NOT_SPENDING.indexOf(kind) === -1;

// Receipt screenshots arrive one part at a time. Given the part waiting (or null) and the new text, decide what to do.
// Returns { step: 'same' | 'wait' | 'done', text, n, parsed?, message? }
// Two screenshots (or readings) of one receipt, top part first: keep A, add what B shows below it.
// Only product lines count as "already seen": the VAT lines ("*ƏDV: 18%"), units and prices repeat on every item,
// so matching them would throw away the new items in B.
const itemLine_ = (l) => { const k = recLine_(l).replace(/\(?(adad|aded|ad|kq|kg)\)?.*$/, ''); return /^\*?[a-z]?dv|ticar|^cami|^say|^qiym|mahsulun/.test(k) ? '' : (/[a-z]{4,}/.test(k) ? k : ''); };
const STATUS_BAR_ = /\blte\b|\bcamera\b|^\W{0,3}\d{1,2}:\d{2}(\s|$)|monitoring\.e-kassa/i;
// at most 2 letters changed, added or dropped
const near2_ = (a, b) => {
  if (Math.abs(a.length - b.length) > 2) return false;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); low = Math.min(low, cur[j]); }
    if (low > 2) return false; prev = cur;
  }
  return prev[b.length] <= 2;
};
export function mergeParts_(a, b) {
  const A = String(a).split('\n').map(x => x.trim()).filter(Boolean), B = String(b).split('\n').map(x => x.trim()).filter(Boolean);
  for (let k = Math.min(A.length, B.length); k >= 2; k--) if (A.slice(A.length - k).join('\n') === B.slice(0, k).join('\n')) return A.concat(B.slice(k)).join('\n');
  const seen = new Set(A.map(itemLine_).filter(Boolean));
  // the same product read twice can differ by a letter or two ("Suveet" / "Svveet")
  const has = (k) => seen.has(k) || (k.length >= 10 && [...seen].some(x => near2_(x, k)));
  // the overlap is at the top of B: walk down while B's products are ones A already has; stop at the first run of new ones.
  // The phone's status bar ("LTE", "Camera", the clock) is not a product.
  let cut = 0, fresh = 0;
  for (let i = 0; i < B.length; i++) {
    if (STATUS_BAR_.test(B[i])) continue;
    const k = itemLine_(B[i]); if (!k) continue;
    if (has(k)) { cut = i + 1; fresh = 0; } else if (++fresh >= 2) break;
  }
  let tail = B.slice(cut);
  // no shared product: drop the phone's clock and the page title, and header lines A already has
  if (!cut) tail = tail.filter((l, i) => !/^\d{1,2}:\d{2}(\s|$)|monitoring\.e-kassa/i.test(l)
    && !(i < 25 && A.includes(l) && /obyektin|v[öo]en|vergi [öo]d|sat\S* [çc]eki|kassir|tarix|vaxt|m\S?hsulun|say qiym/i.test(l)));
  return A.concat(tail).join('\n');
}
// Prices the phone's text reader garbled ("(ədəd) 1 iln 155"): "155" is 1.55, words are dropped; if then exactly one
// item still has no price, it is what's left of the total (marked as worked out).
const UNIT_HEAD_ = /(\((?:[əeaә]d[əeaә]d|kq|kg|litr|l)\)\s*(\d+(?:[.,]\d+)?))(?:\s+(.*))?$/i;
export function repairPrices_(text, before) {
  const L = String(text).split('\n');
  const fixed = L.map(l => {
    const m = l.match(UNIT_HEAD_); if (!m || m[3] === undefined) return l;
    const rest = m[3].trim(); if (/^\d+[.,]\d{2}(\s+\d+[.,]\d{1,2})?$/.test(rest)) return l;
    const toks = rest.split(/\s+/).map(x => /^\d{3,4}$/.test(x) ? x.slice(0, -2) + '.' + x.slice(-2) : x.replace(',', '.')).filter(x => /^\d+\.\d{2}$/.test(x));
    const q = Number(m[2].replace(',', '.')) || 1;
    if (toks.length === 1) toks.push((Number(toks[0]) * q).toFixed(2));   // one price left: unit price × quantity
    return l.slice(0, m.index) + m[1] + (toks.length ? ' ' + toks.slice(-2).join(' ') : '');
  });
  let p = parseReceipt_(fixed.join('\n')), out = fixed, guessed = '';
  if (p.missing === 1 && p.total) {
    const sum = p.items.reduce((a, it) => a + it.total, 0), left = Math.round((p.total - sum) * 100) / 100;
    const heads = out.map((l, i) => [l, i]).filter(([l]) => { const m = l.match(UNIT_HEAD_); return m && (m[3] === undefined || !m[3].trim()); });
    if (left > 0 && left < p.total && heads.length === 1) {
      const [l, i] = heads[0], q = Number(l.match(UNIT_HEAD_)[2].replace(',', '.')) || 1, price = Math.round(left / q * 100) / 100;
      const tryOut = out.slice(); tryOut[i] = l.replace(/\s*$/, ' ' + price.toFixed(2) + ' ' + left.toFixed(2));
      const p2 = parseReceipt_(tryOut.join('\n'));
      if (!p2.missing && p2.items.length === p.items.length + 1) { p = p2; out = tryOut; guessed = (p2.items.find(it => Math.abs(it.total - left) < 0.005) || {}).name || ''; }
    }
  }
  if (p.items.length <= before.items.length) return null;
  p.repaired = true; if (guessed) p.guessed = guessed;
  return { p, text: out.join('\n') };
}
export function receiptStep(pending, data, now = Date.now()) {
  const full = /^(yes|true|1)$/i.test(String(data.full || '')) || /^receipt-?full$/i.test(String(data.source || ''));
  const clean = (x) => String(x || '').replace(/\r/g, '').replace(/[\t ]+/g, ' ').replace(/[​-‏‪-‮⁦-⁩﻿]/g, '')
    .replace(/^[\s\d.)(]*\.{2,}[\s.)(\d]*$|^\s*[.,]\s*$/gm, '')   // reader noise like "12...)" or a lone "."
    .replace(/^[ *]*ticar\S*t\s*[əeaәo3@]lav\S*.*$/gim, '*ƏDV-dən azad');   // "Ticarət əlavəsi: 18%" closes an item like a VAT line (goods sold by weight)
  const pend = full ? null : pending;
  let text = clean(data.text);
  const live = pend && now - pend.ts < 10 * 60000 && text.trim();
  if (live) {
    const hasFoot = /na[ğg]ds[ıi]z|na[ğg]d\s*:|fiskal id|[öo]d[əeaәo3@]ni[şs] n[öo]v/i.test(text);
    if (!hasFoot && receiptNewLines_(pend.text, text) < 2)
      return { step: 'same', text: pend.text, n: pend.n || 1, message: '↺ Same part as before · scroll down until "Cəmi" (the total) is on screen, then triple-tap. Easier: open the receipt in Safari → Share → Receipt (full)' };
    text = mergeParts_(pend.text, text);
  }
  const part = parseReceipt_(text);
  // the total "Cəmi" comes after the last item's VAT line ("*ƏDV: 18%"); a "Cəmi" column title above the items is not it
  const TL = text.split('\n');
  const lastVat = TL.reduce((m, l, i) => /^\s*\*?\s*[əeaәo3@]dv\s*:\s*\d+\s*%\s*$/i.test(l) ? i : m, -1);
  const hasTotal = TL.some((l, i) => i > lastVat && /^\s*c[əeaәo3@]mi\b/i.test(l) && !/qiym[əeaәo3@]t|\bsay\b/i.test(l))
    || /na[ğg]ds[ıi]z|na[ğg]d\s*:|fiskal id|bank kart|[öo]d[əeaәo3@]nil/i.test(text);
  if (!hasTotal && (part.items.length || /m[əeaәo3@]hsulun ad[ıi]|obyektin ad[ıi]|vergi [öo]d[əeaәo3@]yici/i.test(text))) {
    const n = live ? (pend.n || 1) + 1 : 1;
    return { step: 'wait', text: text.slice(0, 30000), n,
      message: '🧾 Part ' + n + ' · ' + part.items.length + ' item' + (part.items.length === 1 ? '' : 's') + ' so far · scroll down and triple-tap again (the last part must show "Cəmi")' };
  }
  let r = part;
  if (r.missing && !r.namesLost) { const fx = repairPrices_(text, r); if (fx) { r = fx.p; text = fx.text; } }
  const namesLost = r.namesLost || r.items.some(x => /m\S?hsulun ad/i.test(x.name));
  if (namesLost) return { step: 'done', text, parsed: r, ok: false, message: '⚠ The phone could not read the product names · open the receipt in Safari → Share → Receipt (full)' };
  if (!r.items.length) return { step: 'done', text, parsed: r, ok: false, message: '⚠ Could not read the items on this receipt' };
  if (r.missing) return { step: 'done', text, parsed: r, ok: false, message: '⚠ Read ' + r.items.length + ' of ' + (r.items.length + r.missing) + ' items, so nothing was saved · try a screenshot with the whole table' };
  return { step: 'done', text, parsed: r, ok: true, repaired: !!r.repaired };
}

export function shopName(raw) {
  const t = String(raw || '').toLowerCase().replace(/m[əeaәo3@]hdud m[əeaәo3@]suliyy[əeaәo3@]tli c[əeaәo3@]miyy[əeaәo3@]ti|mmc|asc|qsc|llc/gi, '').replace(/["«»]/g, '').trim();
  return titleCase_(t) || 'Receipt';
}
