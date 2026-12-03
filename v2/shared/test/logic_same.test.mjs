// The object-based logic (classify, same payment, own transfer) gives the same answers as the sheet version on your real data.
//   GS=path/to/expense_tracker.gs DATA=path/to/data node shared/test/logic_same.test.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { compileRules, classify, findSamePayment, findOwnTransfer, receiptStep } from '../logic.js';
const GS = process.env.GS, DATA = process.env.DATA;
if (!GS || !DATA) { console.log('skip: set GS and DATA'); process.exit(0); }
const stub = `var SpreadsheetApp={},PropertiesService={getScriptProperties:()=>({getProperty:()=>null,setProperty(){},deleteProperty(){}})},CacheService={},UrlFetchApp={},MailApp={},DriveApp={},ScriptApp={},LockService={},ContentService={createTextOutput:s=>({setMimeType(){return this},getContent:()=>s}),MimeType:{}},Utilities={formatDate:(d)=>d.toISOString()},Logger={log(){}},Session={getScriptTimeZone:()=>'Asia/Baku'};`;
const OLD = new Function(stub + fs.readFileSync(GS, 'utf8') + '; return { classify_, C, escape_, norm_, REIMB_CAT };')();
const S = JSON.parse(fs.readFileSync(DATA + '/sheets_full.json', 'utf8'));
const budgetKind = {}; S.Budget.slice(1).forEach(r => { if (r[0]) budgetKind[r[0]] = r[2]; });
const mapRows = S.Mapping.slice(1).filter(r => String(r[0]).trim() && String(r[1]).trim());
// old rules exactly as loadRules_ builds them
const oldRules = mapRows.map(r => ({ kw: String(r[0]).trim(), cat: String(r[1]).trim(), sub: String(r[2]).trim() || 'General', display: String(r[3] || '').trim(),
  re: new RegExp('(^|[^\\p{L}\\d])' + OLD.escape_(OLD.norm_(r[0])) + '($|[^\\p{L}\\d])', 'u'), reimb: budgetKind[String(r[1]).trim()] === 'Reimbursable' || String(r[1]).trim() === OLD.REIMB_CAT }));
const newRules = compileRules(mapRows.map((r, i) => ({ keyword: r[0], category: String(r[1]).trim(), subcategory: String(r[2]).trim(), display_name: String(r[3] || '').trim(), kind: budgetKind[String(r[1]).trim()], sort: i })));
const C = OLD.C; let n = 0, paid = 0;
for (const row of S.Transactions.slice(1)) {
  if (!row[1]) continue;
  const o = OLD.classify_(row, oldRules);
  const tx = { type: row[C.TYPE - 1], merchant: row[C.MERCHANT - 1], what: row[C.WHAT - 1], note: row[C.NOTE - 1], raw: row[C.RAW - 1], manualCat: String(row[C.MAN_CAT - 1] || '').trim(), manualSub: String(row[C.MAN_SUB - 1] || '').trim() };
  const c = classify(tx, newRules);
  assert.deepEqual([c.category, c.subcategory, c.display || ''], [o[0], o[1], o[2] || ''], JSON.stringify(tx).slice(0, 200)); n++; paid++;
}
// same payment / own transfer on synthetic cases
const base = { id: 'a', ts: '2026-11-01T10:00:00Z', amount: 12.5, source: 'push', raw: 'Ödəniş: -12.50 AZN Bravo kart *5516', card: '*5516', type: 'expense', merchant: 'Bravo' };
assert.equal(findSamePayment({ ts: '2026-11-01T10:03:00Z', amount: 12.5, source: 'applepay', raw: '', card: 'Birbank_0035', type: 'expense', merchant: 'Bravo Supermarket' }, [base]).id, 'a'); n++;
assert.equal(findSamePayment({ ts: '2026-11-01T10:30:00Z', amount: 12.5, source: 'applepay', card: '', type: 'expense', raw: '' }, [base]), null); n++;
assert.equal(findSamePayment({ ts: '2026-11-01T10:01:00Z', amount: 12.5, source: 'push', card: '*5516', type: 'expense', raw: 'x' }, [base]), null, 'same source twice = two payments'); n++;
assert.equal(findSamePayment({ ts: '2026-11-01T10:01:00Z', amount: 12.5, source: 'cash', type: 'expense' }, [base]), null); n++;
const out = { id: 'o', ts: '2026-11-01T10:00:00Z', amount: 50, source: 'push', raw: 'Köçürmə: -50 AZN kart *1111', card: '*1111', type: 'expense' };
assert.equal(findOwnTransfer({ ts: '2026-11-01T10:01:00Z', amount: 50, source: 'push', raw: 'Mədaxil +50 AZN köçürmə kart *2222', card: '*2222', type: 'income' }, [out], ['1111', '2222']), 'o'); n++;
assert.equal(findOwnTransfer({ ts: '2026-11-01T10:01:00Z', amount: 50, source: 'push', raw: 'Mədaxil +50 AZN köçürmə Göndərən: AYNUR J. kart *2222', card: '*2222', type: 'income' }, [out], ['1111']), null); n++;
// receipt parts
const rc = fs.readdirSync(DATA + '/rc').map(f => fs.readFileSync(DATA + '/rc/' + f, 'utf8'));
for (const t of rc) { const s = receiptStep(null, { source: 'receipt-full', text: t }); assert.ok(['done', 'wait'].includes(s.step)); n++; }
console.log(`object logic same as sheet logic: ${n} checks (${paid} real payments classified identically)`);
