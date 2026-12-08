// The weekly and monthly report texts on the local test database.
import assert from 'node:assert/strict';
import postgres from 'postgres';
import { reportData, alertData, morningData } from '../report.js';
const sql = postgres({ host: process.env.PGHOST || '/tmp', port: Number(process.env.PGPORT || 5433), user: 'postgres', database: 'budget_test', onnotice: () => {} });
const uid = '00000000-0000-0000-0000-0000000000d1';
await sql`insert into auth.users values (${uid}, 'r@x') on conflict do nothing`;
const hid = await sql.begin(async (t) => { await t`select set_config('request.jwt.claim.sub', ${uid}, true)`; await t`set local role authenticated`;
  const [{ hid }] = await t`select public.create_household('R', 'Elmir') as hid`; return hid; });
const cat = async (n) => (await sql`select id from categories where household_id = ${hid} and name = ${n}`)[0].id;
const G = await cat('Groceries'), T = await cat('Transport'), S = await cat('Savings & investing');
await sql`insert into budgets(household_id, category_id, amount) values (${hid}, ${G}, 500), (${hid}, ${T}, 100)`;
// "now" = Sunday 6 Dec 2026, 20:00 Baku (16:00 UTC)
const now = new Date('2026-12-06T16:00:00Z');
const at = (iso) => new Date(iso);
await sql`insert into transactions(household_id, ts, amount, merchant, category_id) values
  (${hid}, ${at('2026-12-01T08:00:00Z')}, 40, 'Bravo', ${G}), (${hid}, ${at('2026-12-05T08:00:00Z')}, 10, 'Bolt', ${T}),
  (${hid}, ${at('2026-11-29T19:59:00Z')}, 7, 'Bolt Sunday night', ${T}),
  (${hid}, ${at('2026-11-24T08:00:00Z')}, 30, 'Bravo', ${G}), (${hid}, ${at('2026-11-10T08:00:00Z')}, 200, 'Bravo', ${G}),
  (${hid}, ${at('2026-10-10T08:00:00Z')}, 300, 'Bravo', ${G}), (${hid}, ${at('2026-11-12T08:00:00Z')}, 100, 'ABB Invest', ${S})`;
const w = await reportData(sql, hid, 'week', now);
assert.equal(w.title, 'Your week: ₼50', 'the week is Mon 30 Nov 00:00 Baku → now; Sunday 29th 23:59 Baku stays out');
assert.match(w.body, /Groceries ₼40, Transport ₼10/);
assert.match(w.body, /₼550 left in December for 25 days/);
const mo = await reportData(sql, hid, 'month', new Date('2026-12-01T05:00:00Z'));
assert.equal(mo.title, 'November: ₼237 spent');
assert.match(mo.body, /₼363 under budget/); assert.match(mo.body, /↓ 21% vs October/); assert.match(mo.body, /set aside ₼100/); assert.equal(mo.url, '/v2/app/?open=wrapped');
console.log('REPORT: ok |', w.title, '|', w.body.replace(/\n/g, ' / '), '||', mo.title, '|', mo.body.replace(/\n/g, ' / '));
// budget alerts: Groceries 450/500 = 90% → the 80% alert; Transport 10/100 → nothing
await sql`create table if not exists budget_alerts (household_id uuid, month date, category_id uuid, level int, sent_at timestamptz default now(), primary key (household_id, month, category_id, level))`;
await sql`insert into transactions(household_id, ts, amount, merchant, category_id) values (${hid}, ${at('2026-12-06T09:00:00Z')}, 410, 'Bravo big', ${G})`;
let al = await alertData(sql, hid, now);
assert.equal(al.length, 1); assert.equal(al[0].title, 'Groceries: 90% of the budget used'); assert.match(al[0].body, /₼50 left of ₼500 for 26 days to go/);
assert.ok(!/Elmir|Wife/.test(al[0].title + al[0].body), 'no names');
await sql`insert into budget_alerts(household_id, month, category_id, level) values (${hid}, '2026-12-01', ${G}, 80)`;
assert.equal((await alertData(sql, hid, now)).length, 0, 'sent once');
await sql`insert into transactions(household_id, ts, amount, merchant, category_id) values (${hid}, ${at('2026-12-06T10:00:00Z')}, 80, 'Bravo again', ${G})`;
al = await alertData(sql, hid, now); assert.equal(al[0].title, 'Groceries is over budget'); assert.match(al[0].body, /₼530 of ₼500 this month · ₼30 over/);
const mn = await morningData(sql, hid, now); assert.match(mn.title, /^Safe to spend today: ₼2$/); assert.match(mn.body, /₼60 left in December's budget for 26 days/);
console.log('ALERTS: ok |', al[0].title, '|', al[0].body, '||', mn.title, '|', mn.body);
await sql.end();
