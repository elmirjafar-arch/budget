// Copies your history from the Google Sheet (the script's apiExportAll) into the new family database.
// Safe to run again: rows already copied are recognised and skipped.
//
// planImport(exported, people) turns the sheet tabs into plain records (no database needed — easy to test).
// runImport(store, plan, progress) writes them through a small "store" with three methods, so the same code
// works from the app (Supabase client, with the family's access rules) and from tests (direct Postgres):
//   store.all(table)                 → every row of that table the user can see
//   store.insert(table, rows)        → inserts, returns the new rows (with id)
//   store.update(table, id, patch)

const C = { DATE: 0, AMOUNT: 1, CURRENCY: 2, MERCHANT: 3, WHAT: 4, NOTE: 5, CAT: 6, SUB: 7, MAN_CAT: 8, MAN_SUB: 9, CARD: 10, SOURCE: 11, TYPE: 12, RAW: 13, ONEOFF: 14, FOR: 15, BY: 16 };
const KINDS = ['Fixed', 'Flexible', 'Saving', 'Repayment', 'Reimbursable', 'Transfer'];
const BY_TYPE = ['Income', 'Cash', 'Own transfer'];   // shown by payment type; not budget categories
const s = (v) => String(v == null ? '' : v).trim();
const num = (v) => { const n = Number(String(v).replace(',', '.')); return isFinite(n) ? n : 0; };
const iso = (v) => { if (!v) return null; const d = new Date(v); return isNaN(d) ? null : d.toISOString(); };
const body = (tab) => (tab || []).slice(1);

export function planImport(exported, people = {}) {
  const T = exported.tabs || {};
  const who = (v) => (s(v).toLowerCase() === 'wife' ? people.Wife || 'Wife' : people.Me || 'Me');
  const plan = { categories: [], subcategories: [], budgets: [], rules: [], cards: [], transactions: [], receipts: [], itemRules: [], goals: [], skipped: [], warnings: [] };
  if (!exported.categoriesV2) plan.warnings.push('The sheet still uses the old categories. In the script editor run switchToNewCategories once, then import.');

  const cats = new Map();   // name → { name, kind, amount, sort }
  body(T.Budget).forEach((r, i) => {
    const name = s(r[0]); if (!name) return;
    cats.set(name, { name, kind: KINDS.includes(s(r[2])) ? s(r[2]) : 'Flexible', amount: num(r[1]), sort: i });
  });
  const subs = new Map();   // "cat|sub" → { category, name }
  const addCat = (c) => { if (c && !BY_TYPE.includes(c) && !cats.has(c)) cats.set(c, { name: c, kind: 'Flexible', amount: 0, sort: 900 + cats.size }); };
  const addSub = (c, n) => { if (!c || BY_TYPE.includes(c) || !n || n === 'General') return; addCat(c); subs.set(c + '|' + n, { category: c, name: n }); };

  body(T.Mapping).forEach((r, i) => {
    const kw = s(r[0]), cat = s(r[1]); if (!kw || !cat) return;
    addCat(cat); addSub(cat, s(r[2]));
    plan.rules.push({ keyword: kw.toLowerCase(), category: cat, subcategory: s(r[2]) || 'General', display_name: s(r[3]) || null, sort: i });
  });
  body(T['Sub budgets']).forEach(r => {
    const c = s(r[0]), n = s(r[1]); if (!c || !n) return;
    addSub(c, n); plan.budgets.push({ category: c, subcategory: n, amount: num(r[2]) });
  });
  body(T['My cards']).forEach(r => {
    const d = s(r[0]).replace(/\D/g, '').slice(-4); if (d.length !== 4) return;
    plan.cards.push({ last4: d, label: s(r[1]) || null, person: who(r[2]) });
  });

  const seen = new Map(); const rowId = new Map();   // sheet row number → external id
  body(T.Transactions).forEach((r, i) => {
    const ts = iso(r[C.DATE]), amount = num(r[C.AMOUNT]);
    if (!ts || !amount) return;
    const base = ['sheet', ts, amount.toFixed(2), s(r[C.SOURCE]), s(r[C.MERCHANT]).toLowerCase()].join('|');
    const k = (seen.get(base) || 0) + 1; seen.set(base, k);
    const external_id = base + '|' + k;
    rowId.set(i + 2, external_id);
    const manCat = s(r[C.MAN_CAT]), manSub = s(r[C.MAN_SUB]);
    const cat = manCat || s(r[C.CAT]), sub = manCat ? (manSub || 'General') : (s(r[C.SUB]) || 'General');
    addSub(cat, sub); if (cat !== 'Uncategorized') addCat(cat);
    const orig = s(r[C.RAW]).match(/\[(\d+(?:\.\d+)?) ([A-Z]{3}) × ([\d.]+) CBAR\]/);
    const type = ['expense', 'income', 'transfer'].includes(s(r[C.TYPE])) ? s(r[C.TYPE]) : 'expense';
    plan.transactions.push({
      external_id, ts, amount, type,
      orig_amount: orig ? num(orig[1]) : null, orig_currency: orig ? orig[2] : (s(r[C.CURRENCY]) && s(r[C.CURRENCY]) !== 'AZN' ? s(r[C.CURRENCY]) : null),
      merchant: s(r[C.MERCHANT]) || null, what: s(r[C.WHAT]) || null, note: s(r[C.NOTE]) || null,
      category: BY_TYPE.includes(cat) || !cat ? null : cat, subcategory: sub, category_set_by: manCat ? 'person' : 'rule',
      card: s(r[C.CARD]) || null, source: s(r[C.SOURCE]) || 'import', raw: s(r[C.RAW]) || null,
      one_off: s(r[C.ONEOFF]).toLowerCase() === 'yes', for_whom: s(r[C.FOR]) || null, paid_by: who(r[C.BY]),
    });
  });

  // receipts: the Groceries rows grouped by receipt; the Receipts tab adds the total and the text that was read
  const texts = new Map();
  body(T.Receipts).forEach(r => { const no = s(r[2]); if (no && !texts.has(no)) texts.set(no, { total: num(r[3]), text: s(r[5]), shop: s(r[1]) }); });
  const groups = new Map();
  body(T.Groceries).forEach(r => {
    const ts = iso(r[0]); if (!ts || !s(r[2])) return;
    const no = s(r[9]);
    const key = no ? 'no:' + no : 'day:' + ts.slice(0, 16) + '|' + s(r[1]);
    if (!groups.has(key)) groups.set(key, { number: no || null, ts, shop: s(r[1]) || 'Receipt', payment: rowId.get(Number(r[10])) || null, items: [] });
    groups.get(key).items.push({ name: s(r[2]), raw: s(r[3]) || null, qty: num(r[4]) || 1, unit: s(r[5]) || 'ədəd', price: r[6] === '' ? null : num(r[6]), total: num(r[7]), item_type: s(r[8]) || null });
  });
  groups.forEach(g => {
    const t = g.number && texts.get(g.number);
    const sum = Math.round(g.items.reduce((a, x) => a + x.total, 0) * 100) / 100;
    plan.receipts.push({ ...g, total: t && t.total ? t.total : sum, raw_text: t ? t.text : null });
  });
  body(T['Item types']).forEach(r => { const k = s(r[0]), t = s(r[1]); if (k && t) plan.itemRules.push({ keyword: k, item_type: t }); });
  body(T.Goals).forEach(r => {
    const name = s(r[0]); if (!name) return;
    plan.goals.push({ name, kind: s(r[1]) === 'Yearly' ? 'Yearly' : 'Goal', target: num(r[2]) || null, saved: num(r[3]), due: iso(r[4]) ? iso(r[4]).slice(0, 10) : null, notes: s(r[5]) || null });
  });
  body(T.Skipped).forEach(r => {
    const ts = iso(r[0]), text = s(r[2]); if (!ts || !text || text === '(empty)') return;
    const st = s(r[3]).toLowerCase();
    plan.skipped.push({ external_id: 'sheet|' + ts + '|' + text.slice(0, 40), ts, source: s(r[1]) || null, text, status: !st ? 'new' : /record/.test(st) ? 'recorded' : 'dismissed' });
  });
  plan.categories = [...cats.values()];
  plan.subcategories = [...subs.values()];
  return plan;
}

const chunks = (a, n = 400) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };

export async function runImport(store, hid, plan, progress = () => {}) {
  const done = { categories: 0, subcategories: 0, budgets: 0, rules: 0, cards: 0, transactions: 0, receipts: 0, items: 0, goals: 0, skipped: 0 };
  const insertAll = async (table, rows) => { const out = []; for (const c of chunks(rows)) out.push(...(await store.insert(table, c))); return out; };

  progress('Categories');
  const catId = new Map((await store.all('categories')).map(c => [c.name, c]));
  for (const c of plan.categories) {
    const have = catId.get(c.name);
    if (have) { if (have.kind !== c.kind || have.deleted_at) await store.update('categories', have.id, { kind: c.kind, deleted_at: null }); }
    else { const [n] = await store.insert('categories', [{ household_id: hid, name: c.name, kind: c.kind, sort: c.sort }]); catId.set(c.name, n); done.categories++; }
  }
  const subKey = (cid, n) => cid + '|' + n;
  const subId = new Map((await store.all('subcategories')).map(x => [subKey(x.category_id, x.name), x.id]));
  const newSubs = plan.subcategories.filter(x => catId.has(x.category) && !subId.has(subKey(catId.get(x.category).id, x.name)))
    .map((x, i) => ({ household_id: hid, category_id: catId.get(x.category).id, name: x.name, sort: 500 + i }));
  (await insertAll('subcategories', newSubs)).forEach(x => subId.set(subKey(x.category_id, x.name), x.id));
  done.subcategories = newSubs.length;
  const ids = (cat, sub) => {
    const c = cat && catId.get(cat); if (!c) return { category_id: null, subcategory_id: null };
    return { category_id: c.id, subcategory_id: sub && sub !== 'General' ? subId.get(subKey(c.id, sub)) || null : null };
  };

  progress('Budgets');
  const budgets = await store.all('budgets');
  const bKey = (c, sb) => c + '|' + (sb || '');
  const haveB = new Map(budgets.filter(b => !b.month && !b.deleted_at).map(b => [bKey(b.category_id, b.subcategory_id), b]));
  const wantB = plan.categories.map(c => ({ ...ids(c.name), amount: c.amount })).concat(plan.budgets.map(b => ({ ...ids(b.category, b.subcategory), amount: b.amount })));
  for (const b of wantB) {
    if (!b.category_id) continue;
    const have = haveB.get(bKey(b.category_id, b.subcategory_id));
    if (have) { if (Number(have.amount) !== b.amount) await store.update('budgets', have.id, { amount: b.amount }); }
    else if (b.amount > 0) { await store.insert('budgets', [{ household_id: hid, category_id: b.category_id, subcategory_id: b.subcategory_id, amount: b.amount }]); done.budgets++; }
  }

  progress('Shop rules');
  // your Mapping tab becomes the rule list, in the same order (first match wins)
  const rules = new Map((await store.all('rules')).map(r => [r.keyword, r]));
  const want = new Set();
  const newRules = [];
  for (const r of plan.rules) {
    const x = ids(r.category, r.subcategory); if (!x.category_id || want.has(r.keyword)) continue;
    want.add(r.keyword);
    const row = { ...x, display_name: r.display_name, sort: r.sort, mine: true, deleted_at: null };
    const have = rules.get(r.keyword);
    if (have) await store.update('rules', have.id, row); else newRules.push({ household_id: hid, keyword: r.keyword, ...row });
  }
  await insertAll('rules', newRules); done.rules = newRules.length;
  for (const [kw, r] of rules) if (!want.has(kw) && !r.deleted_at && plan.rules.length) await store.update('rules', r.id, { deleted_at: new Date().toISOString() });

  progress('Cards');
  const cards = new Set((await store.all('cards')).map(c => c.last4));
  const newCards = plan.cards.filter(c => !cards.has(c.last4)).map(c => ({ household_id: hid, ...c }));
  await insertAll('cards', newCards); done.cards = newCards.length;

  progress('Payments');
  const txHave = new Map((await store.all('transactions')).filter(t => t.external_id).map(t => [t.external_id, t.id]));
  const newTx = plan.transactions.filter(t => !txHave.has(t.external_id)).map(t => {
    const { category, subcategory, ...rest } = t;
    return { household_id: hid, ...rest, ...ids(category, subcategory) };
  });
  for (const c of chunks(newTx)) { (await store.insert('transactions', c)).forEach(t => txHave.set(t.external_id, t.id)); done.transactions += c.length; progress('Payments ' + done.transactions + ' / ' + newTx.length); }

  progress('Receipts');
  const rcHave = new Set((await store.all('receipts')).map(r => (r.number || '') + '|' + (r.number ? '' : new Date(r.ts).toISOString())));
  for (const r of plan.receipts) {
    const key = (r.number || '') + '|' + (r.number ? '' : new Date(r.ts).toISOString());
    if (rcHave.has(key)) continue;
    const [rc] = await store.insert('receipts', [{ household_id: hid, ts: r.ts, shop: r.shop, number: r.number, total: r.total, raw_text: r.raw_text,
      transaction_id: r.payment ? txHave.get(r.payment) || null : null }]);
    await insertAll('receipt_items', r.items.map(it => ({ household_id: hid, receipt_id: rc.id, ...it })));
    rcHave.add(key); done.receipts++; done.items += r.items.length;
  }
  const irHave = new Set((await store.all('item_type_rules')).map(x => x.keyword));
  await insertAll('item_type_rules', plan.itemRules.filter(x => !irHave.has(x.keyword)).map(x => ({ household_id: hid, ...x })));

  progress('Goals and skipped messages');
  const gHave = new Set((await store.all('goals')).map(g => g.name));
  const newGoals = plan.goals.filter(g => !gHave.has(g.name)).map(g => ({ household_id: hid, ...g }));
  await insertAll('goals', newGoals); done.goals = newGoals.length;
  const sHave = new Set((await store.all('skipped')).map(x => x.external_id).filter(Boolean));
  const newSkipped = plan.skipped.filter(x => !sHave.has(x.external_id)).map(x => ({ household_id: hid, ...x }));
  await insertAll('skipped', newSkipped); done.skipped = newSkipped.length;
  progress('Done');
  return done;
}
