// Checks that shared/readers.js reads every message and receipt exactly like the Apps Script does.
// Uses your own exported data from a folder outside the repo (never committed):
//   GS=path/to/expense_tracker.gs DATA=path/to/data node shared/test/same_as_sheets.test.mjs
import fs from 'node:fs';
import assert from 'node:assert/strict';
import * as R from '../readers.js';
const GS = process.env.GS, DATA = process.env.DATA;
if (!GS || !DATA) { console.log('skip: set GS and DATA'); process.exit(0); }
const stub = `var SpreadsheetApp={},PropertiesService={getScriptProperties:()=>({getProperty:()=>null,setProperty(){},deleteProperty(){}})},CacheService={},UrlFetchApp={},MailApp={},DriveApp={},ScriptApp={},LockService={},ContentService={createTextOutput:s=>({setMimeType(){return this},getContent:()=>s}),MimeType:{}},Utilities={formatDate:(d)=>d.toISOString()},Logger={log(){}},Session={getScriptTimeZone:()=>'Asia/Baku'};`;
const OLD = new Function(stub + fs.readFileSync(GS, 'utf8') + '; return { buildTx_, skipReason_, parseCash_, parseReceipt_, itemType_, mergeReceiptText_, receiptNewLines_ };')();
const sheets = JSON.parse(fs.readFileSync(DATA + '/sheets_full.json', 'utf8'));
const strip = (o) => o && JSON.parse(JSON.stringify({ ...o, date: undefined }));
let n = 0;
const texts = new Set();
sheets.Transactions.slice(1).forEach(r => { if (r[13]) texts.add(String(r[13])); });
sheets.Skipped.slice(1).forEach(r => r.forEach(c => { if (typeof c === 'string' && c.length > 15) texts.add(c); }));
const own = sheets['My cards'].slice(1).map(r => String(r[0]).replace(/\D/g, '').slice(-4)).filter(x => x.length === 4);
for (const t of texts) for (const source of ['push', 'sms']) {
  assert.deepEqual(strip(R.buildTx_({ source, text: t }, own)), strip(OLD.buildTx_({ source, text: t }, own)), t); n++;
  assert.equal(R.skipReason_({ text: t }), OLD.skipReason_({ text: t })); n++;
}
sheets.Transactions.slice(1).forEach(r => { const s = r[1] + ' ' + (r[4] || r[3] || ''); assert.deepEqual(R.parseCash_(s), OLD.parseCash_(s)); n++; });
const rc = fs.readdirSync(DATA + '/rc').map(f => fs.readFileSync(DATA + '/rc/' + f, 'utf8'));
rc.forEach((t, i) => {
  assert.deepEqual(strip(R.parseReceipt_(t)), strip(OLD.parseReceipt_(t))); n++;
  R.parseReceipt_(t).items.forEach(it => { assert.equal(R.itemType_(it.name), OLD.itemType_(it.name)); n++; });
  if (i) { assert.equal(R.mergeReceiptText_(rc[i - 1], t), OLD.mergeReceiptText_(rc[i - 1], t)); assert.equal(R.receiptNewLines_(rc[i - 1], t), OLD.receiptNewLines_(rc[i - 1], t)); n += 2; }
});
console.log(`same as Google Sheets version: ${n} checks on ${texts.size} bank messages and ${rc.length} receipts`);
