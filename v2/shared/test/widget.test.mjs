// The widget numbers on the local test database (after inbox.test.mjs created a family with payments).
import assert from 'node:assert/strict';
import postgres from 'postgres';
import { widgetData } from '../widget.js';
const sql = postgres({ host: process.env.PGHOST || '/tmp', port: Number(process.env.PGPORT || 5433), user: 'postgres', database: 'budget_test', onnotice: () => {} });
const uid = '00000000-0000-0000-0000-0000000000c9';
await sql`insert into auth.users values (${uid}, 'w@x') on conflict do nothing`;
const { hid, key } = await sql.begin(async (t) => { await t`select set_config('request.jwt.claim.sub', ${uid}, true)`; await t`set local role authenticated`;
  const [{ hid }] = await t`select public.create_household('W', 'Elmir') as hid`; const [{ key }] = await t`select public.new_ingest_key(${hid}) as key`; return { hid, key }; });
const cat = async (n) => (await sql`select id from categories where household_id = ${hid} and name = ${n}`)[0].id;
await sql`insert into budgets(household_id, category_id, amount) values (${hid}, ${await cat('Groceries')}, 500), (${hid}, ${await cat('Transport')}, 100)`;
await sql`insert into transactions(household_id, ts, amount, merchant, category_id) values (${hid}, now(), 20, 'Bravo', ${await cat('Groceries')}), (${hid}, now() - interval '1 minute', 5, 'Bolt', ${await cat('Transport')})`;
await sql`insert into transactions(household_id, ts, amount, merchant, category_id) values (${hid}, now(), 300, 'ABB Invest', ${await cat('Savings & investing')})`;
const w = await widgetData(sql, key);
assert.equal(w.ok, true); assert.equal(w.budget, 600); assert.equal(w.spent, 25, 'savings are not spending'); assert.equal(w.left, 575); assert.equal(w.today, 25);
assert.equal(w.top.name, 'Groceries'); assert.ok(w.safePerDay > 0);
assert.equal((await widgetData(sql, 'bk_wrong')).ok, false);
console.log('WIDGET: ok', JSON.stringify(w));
await sql.end();
