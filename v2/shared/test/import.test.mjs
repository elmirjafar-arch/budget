// Imports your exported sheet into a fresh family on local Postgres, as the signed-in user (family access rules on).
//   DATA=folder-with-sheets_full.json PGHOST=/tmp PGPORT=5433 node shared/test/import.test.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import postgres from 'postgres';
import { planImport, runImport } from '../import.js';
if (!process.env.DATA) { console.log('skip: set DATA'); process.exit(0); }
const sql = postgres({ host: process.env.PGHOST || '/tmp', port: Number(process.env.PGPORT || 5433), user: 'postgres', database: 'budget_test', onnotice: () => {} });
const uid = '00000000-0000-0000-0000-0000000000f1';
await sql`insert into auth.users values (${uid}, 'imp@x') on conflict do nothing`;
const asUser = (fn) => sql.begin(async (t) => { await t`select set_config('request.jwt.claim.sub', ${uid}, true)`; await t`set local role authenticated`; return fn(t); });
const hid = await asUser(async (t) => (await t`select public.create_household('Jafarovs', 'Elmir') as h`)[0].h);
const store = {
  all: (table) => asUser((t) => t`select * from ${t(table)}`),
  insert: (table, rows) => rows.length ? asUser((t) => t`insert into ${t(table)} ${t(rows)} returning *`) : [],
  update: (table, id, patch) => asUser((t) => t`update ${t(table)} set ${t(patch)} where id = ${id}`),
};
const tabs = JSON.parse(fs.readFileSync(process.env.DATA + '/sheets_full.json', 'utf8'));
const exported = { version: 'v28', categoriesV2: true, tabs };
const plan = planImport(exported, { Me: 'Elmir', Wife: 'Parvin' });
const first = await runImport(store, hid, plan);
console.log('first run', first);
const second = await runImport(store, hid, planImport(exported, { Me: 'Elmir', Wife: 'Parvin' }));
console.log('second run', second);
assert.equal(second.transactions + second.receipts + second.rules + second.cards, 0, 'running twice adds nothing');
const sheetTx = tabs.Transactions.slice(1).filter(r => r[0] && Number(r[1]));
const [{ n, total }] = await sql`select count(*)::int n, sum(amount)::float total from transactions where household_id = ${hid}`;
const sheetTotal = sheetTx.reduce((a, r) => a + Number(r[1]), 0);
assert.equal(n, sheetTx.length, 'every payment copied');
assert.ok(Math.abs(total - sheetTotal) < 0.01, 'amounts add up the same');
// categories match the sheet row by row
const rows = await sql`select t.external_id, coalesce(c.name, '') cat, coalesce(s.name, 'General') sub from transactions t left join categories c on c.id = t.category_id left join subcategories s on s.id = t.subcategory_id where t.household_id = ${hid}`;
const byId = new Map(rows.map(r => [r.external_id, r]));
let same = 0;
plan.transactions.forEach(t => { const r = byId.get(t.external_id); if ((t.category || '') === r.cat && (t.category ? t.subcategory || 'General' : 'General') === r.sub) same++; else console.log('differs', t.category, t.subcategory, r); });
assert.equal(same, plan.transactions.length, 'every payment keeps its category and subcategory');
const [{ wife }] = await sql`select count(*)::int wife from transactions where household_id = ${hid} and paid_by = 'Parvin'`;
console.log(`OK: ${n} payments (₼${total.toFixed(2)}) with categories as in the sheet, ${wife} by Parvin; ${first.receipts} receipts / ${first.items} items; ${first.rules} new rules; second run added nothing`);
if (plan.warnings.length) console.log('warnings:', plan.warnings);
await sql.end();
