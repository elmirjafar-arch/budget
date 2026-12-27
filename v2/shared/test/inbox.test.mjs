// Runs the inbox against a real local Postgres with the migrations applied (supabase/tests/run.sh creates it).
//   PGHOST=/tmp PGPORT=5433 node shared/test/inbox.test.mjs   (optional DATA=folder with rc/*.txt receipts)
import fs from 'node:fs';
import assert from 'node:assert/strict';
import postgres from 'postgres';
import { handleInbox, sha256 } from '../inbox.js';
import { receiptStep } from '../logic.js';
const sql = postgres({ host: process.env.PGHOST || '/tmp', port: Number(process.env.PGPORT || 5433), user: 'postgres', database: 'budget_test', onnotice: () => {} });
let clock = new Date('2026-12-01T08:00:00Z');
const at = (min) => { clock = new Date(clock.getTime() + min * 60000); };
const send = (body) => handleInbox(sql, body, { now: () => clock, rate: async (c) => (c === 'USD' ? 1.7 : 0) });
let n = 0; const ok = (c, what) => { assert.ok(c, what); n++; console.log('ok ', what); };

// two families, made the way the app makes them (as the signed-in user)
async function family(uid, email, name, person) {
  await sql`insert into auth.users values (${uid}, ${email}) on conflict do nothing`;
  return sql.begin(async (t) => {
    await t`select set_config('request.jwt.claim.sub', ${uid}, true)`; await t`set local role authenticated`;
    const [{ hid }] = await t`select public.create_household(${name}, ${person}) as hid`;
    const [{ key }] = await t`select public.new_ingest_key(${hid}, 'iPhone') as key`;
    return { hid, key };
  });
}
const A = await family('00000000-0000-0000-0000-0000000000a1', 'e@x', 'Jafarovs', 'Elmir');
const B = await family('00000000-0000-0000-0000-0000000000b1', 'o@x', 'Others', 'Me');
await sql`insert into cards(household_id, last4, person) values (${A.hid}, '1111', 'Elmir'), (${A.hid}, '2222', 'Elmir')`;
const txs = (hid) => sql`select t.*, c.name cat, s.name sub from transactions t left join categories c on c.id = t.category_id left join subcategories s on s.id = t.subcategory_id where t.household_id = ${hid} and t.deleted_at is null order by ts`;

let r = await send({ key: 'bk_wrong', source: 'push', text: 'x' });
ok(!r.ok && /not valid/.test(r.message), 'unknown key refused');
r = await send({ key: A.key, source: 'push', text: 'Ödəniş: -12.50 AZN BRAVO SUPERMARKET kart *1111 Balans: 300.00 AZN' });
ok(r.result === 'added' && r.ask === 'yes' && /^✅ ₼12\.50 · Bravo Supermarket → Groceries/.test(r.message) && r.notify === 'yes', 'bank push recorded and categorised: ' + r.message);
at(1); r = await send({ key: A.key, source: 'applepay', amount: '12,50 ₼', merchant: 'Bravo', card: 'Birbank_0035' });
ok(r.result === 'merged' && /^↺ Same payment/.test(r.message), 'Apple Pay tap of the same payment counted once');
let list = await txs(A.hid);
ok(list.length === 1 && list[0].source === 'applepay+push' && list[0].paid_by === 'Elmir', 'one row, both sources, paid by Elmir');
ok(Number((await sql`select balance from cards where household_id = ${A.hid} and last4 = '1111'`)[0].balance) === 300, 'card balance captured');
r = await send({ key: A.key, source: 'push', text: 'Kredit 5000 AZN-ə qədər! 0% faiz. Müraciət edin' });
ok(r.result === 'skipped' && !('message' in r) && r.notify === 'no', 'advert skipped quietly (no message)');
ok((await sql`select count(*)::int n from skipped where household_id = ${A.hid}`)[0].n === 1, 'advert kept in Skipped for review');
at(2); r = await send({ key: A.key, source: 'cash', text: '15 taxi', note: '-' });
ok(r.result === 'added' && /Transport/.test(r.message), 'typed cash: ' + r.message);
r = await send({ key: A.key, source: 'note', text: 'to airport' });
ok(/📝 Note saved/.test(r.message), 'follow-up note on the last payment');
at(1); r = await send({ key: A.key, source: 'push', text: 'Ödəniş: -40.00 AZN ZOOPARK LLC kart *1111' });
ok(/no category yet/.test(r.message), 'unknown shop: ' + r.message);
r = await send({ key: A.key, source: 'note', text: '-' });
ok(r.askCat === 'yes' && r.cats.includes('Entertainment'), 'asks for a category with the list');
r = await send({ key: A.key, source: 'category', text: 'Entertainment' });
ok(/remembered for "zoopark"/.test(r.message) && r.subs.startsWith('General'), r.message);
r = await send({ key: A.key, source: 'subcategory', text: 'Outings' });
ok(/next time automatic/.test(r.message), r.message);
at(30); r = await send({ key: A.key, source: 'push', text: 'Ödəniş: -10.00 AZN ZOOPARK LLC kart *1111' });
ok(/Entertainment › Outings/.test(r.message), 'learned shop is automatic next time: ' + r.message);
// location from the Apple Pay shortcut is kept for the money map
at(30); r = await send({ key: A.key, source: 'applepay', amount: '9,40 ₼', merchant: 'Coffee Moffie', card: 'Birbank_0035', lat: '40.3777', lng: '49.8920' });
let [locRow] = await sql`select lat, lng from transactions where household_id = ${A.hid} and merchant ilike 'coffee%'`;
ok(r.result === 'added' && locRow && locRow.lat == null && locRow.lng == null, 'a location sent by an old shortcut is not stored (places are not collected)');
at(1); r = await send({ key: A.key, source: 'push', text: 'Ödəniş: -9.40 AZN COFFEE MOFFIE kart *1111' });
ok(r.result === 'merged', 'bank push merges into the located Apple Pay payment');
// places turned off in Settings → Privacy: the location is dropped, the payment still recorded
await sql`update households set settings = settings || '{"placesOff":{"Elmir":true}}'::jsonb where id = ${A.hid}`;
at(30); r = await send({ key: A.key, source: 'applepay', amount: '4,20 ₼', merchant: 'Kofe Evi', card: 'Birbank_0035', lat: '40.3777', lng: '49.8920' });
[locRow] = await sql`select lat, lng from transactions where household_id = ${A.hid} and merchant ilike 'kofe evi%'`;
ok(r.result === 'added' && locRow && locRow.lat == null && locRow.lng == null, 'places off: payment recorded without a place');
await sql`update households set settings = settings - 'placesOff' where id = ${A.hid}`;
// moving money between own cards
at(30); await send({ key: A.key, source: 'push', text: 'Köçürmə: -50.00 AZN kart *1111' });
at(1); r = await send({ key: A.key, source: 'push', text: 'Mədaxil: +50.00 AZN köçürmə kart *2222' });
ok(/moved between your cards/.test(r.message), 'own transfer detected: ' + r.message);
list = await txs(A.hid);
ok(list.filter(t => t.merchant === 'Between my cards').length === 2, 'both halves marked as moving money');
// foreign currency
at(30); r = await send({ key: A.key, source: 'push', text: 'Payment: -10.00 USD SPOTIFY P2F3A card *1111' });
list = await txs(A.hid); const usd = list[list.length - 1];
ok(Number(usd.amount) === 17 && usd.orig_currency === 'USD' && /Subscriptions/.test(r.message), 'USD converted at CBAR rate: ' + r.message);
// "skip" removes it; a later report of the same payment stays removed
r = await send({ key: A.key, source: 'note', text: 'skip' });
ok(/Removed/.test(r.message), 'skip removes the payment');
at(1); r = await send({ key: A.key, source: 'applepay', amount: '17 ₼', merchant: 'Spotify' });
ok(r.result === 'skipped', 'a second report of a removed payment is not recorded');
// the other family's key never touches this family
r = await send({ key: B.key, source: 'note', text: 'hacked' });
ok(!r.ok, 'other family cannot add a note to this family\'s payment');
await send({ key: B.key, source: 'cash', text: '5 coffee' });
ok((await txs(A.hid)).every(t => t.note !== 'hacked') && (await txs(B.hid)).length === 1, 'families stay separate');
// receipts
if (process.env.DATA && fs.existsSync(process.env.DATA + '/rc')) {
  const files = fs.readdirSync(process.env.DATA + '/rc');
  let saved = 0, refused = 0, firstSaved = null;
  for (const f of files) {
    at(20); const t = fs.readFileSync(process.env.DATA + '/rc/' + f, 'utf8');
    const x = await send({ key: A.key, source: 'receipt-full', text: t });
    if (x.result === 'receipt') { saved++; firstSaved = firstSaved || t; } else if (x.result === 'unreadable' || x.result === 'duplicate') refused++;
  }
  const [{ items }] = await sql`select count(*)::int items from receipt_items where household_id = ${A.hid}`;
  ok(saved > 0 && items > 0, `real receipts: ${saved} saved (${items} items), ${refused} refused or duplicate`);
  at(20); r = await send({ key: A.key, source: 'receipt-full', text: firstSaved });
  ok(r.result === 'duplicate', 'same receipt twice is noticed: ' + r.message);
}
// a long receipt in two screenshots (PARTS = folder with card_a.txt, card_b.txt), and the same screen sent twice
if (process.env.PARTS) {
  // the full receipt cut into two overlapping "screenshots", the way the phone reads a long receipt
  const L = fs.readFileSync(process.env.PARTS + '/full_lines.txt', 'utf8').split('\n');
  const end = L.findIndex((l, i) => i > 10 && /^\s*c[əe]mi\b/i.test(l) && !/qiym/i.test(L[i - 1] || '') && !/^\s*c[əe]mi\s*$/i.test(l)) ;
  const cut = Math.floor(L.length * 0.55);
  const a = L.slice(0, cut).join('\n'), b = L.slice(cut - 12).join('\n');
  at(30); r = await send({ key: A.key, source: 'receipt', text: a });
  ok(/Part 1/.test(r.message), 'first screenshot waits: ' + r.message);
  at(1); r = await send({ key: A.key, source: 'receipt', text: a });
  ok(/Same part/.test(r.message), 'same screen again is noticed');
  at(1); r = await send({ key: A.key, source: 'receipt', text: b });
  ok(r.result === 'receipt', 'second screenshot finishes the receipt: ' + r.message);
  const f = fs.readFileSync(process.env.PARTS + '/full_tabbed.txt', 'utf8');
  at(30); r = await send({ key: A.key, source: 'receipt-full', text: f });
  ok(r.result === 'duplicate', 'Safari full page of the same receipt is a duplicate: ' + r.message);
}
// receipt reading: Baku time, a misread "Cəmi", and a second screenshot that starts with the phone's status bar
{
  const head = 'Vergi ödəyicisinin adı: "TEST MARKET"\nSatış çeki N: 900001\nTarix: 05.01.2027\nVaxt: 21:10:00\nMəhsulun adı Say QiymətCəmi\n';
  const it = (n, p) => n + ' (ədəd) 1 ' + p + ' ' + p + '\n*ƏDV: 18%\n';
  let p = receiptStep(null, { text: head + it('Alma qirmizi yerli', '1.50') + it('Corek tendir adi', '0.80') + 'Cəmi 1.30\nNağdsız: 2.30\nNağd: 0.00\n' }).parsed;
  ok(p.total === 2.3, 'misread "Cəmi" corrected by the amount paid: ' + p.total);
  ok(p.date.toISOString() === '2027-01-05T17:10:00.000Z', 'receipt time is Baku time on a UTC server: ' + p.date.toISOString());
  const a = head + it('Pecenye sokoladli boyuk paket', '2.20') + it('Sneki kartof duzlu orta', '1.40');
  const b = '09:48 LTE\nCamera\n' + it('Pecenye sokoladll boyuk pakct', '2.20') + it('Sneki kartof duzlu orta', '1.40') + it('Sire alma tebii', '1.00') + 'Cəmi 4.60\nNağdsız: 4.60\n';
  const s1 = receiptStep(null, { text: a }, 1000), s2 = receiptStep({ text: s1.text, n: s1.n, ts: 1000 }, { text: b }, 2000);
  const four = it('Yoqurt yunan sade boyuk', '1.80') + it('Kesmik albali kicik qab', '2.25') + it('Pudinq vanil protein qab', '3.99') + it('Market torba kicik olcu', '0.05');
  p = receiptStep(null, { text: head + four + 'ız bd\nQ VANIL\n*ƏDV: 18%\nCəmi 8.09\nNağdsız: 8.09\n' }).parsed;
  ok(!p.missing && p.items.length === 4, 'a repeated name end with no price is not an extra item: ' + p.items.length);
  const bad = four.replace('2.25 2.25', '2.25 21.25');
  p = receiptStep(null, { text: head + bad + '-—\nSs...1i1i 1111\n' + four + 'Cəmi 8.09\nNağdsız: 8.09\n' }).parsed;
  ok(!p.missing && p.items.length === 4 && p.total === 8.09, 'the list read twice is kept once, the readable copy wins: ' + p.items.length);
  ok(s2.parsed && s2.parsed.items.length === 3 && s2.parsed.total === 4.6, 'overlap found past the status bar, no doubled items: ' + (s2.parsed && s2.parsed.items.length));
}
// revoked key
await sql`update ingest_keys set revoked_at = now() where key_hash = ${await sha256(A.key)}`;
r = await send({ key: A.key, source: 'cash', text: '1 x' });
ok(!r.ok, 'revoked key refused');
console.log(`\nINBOX: ${n} checks passed`);
await sql.end();
