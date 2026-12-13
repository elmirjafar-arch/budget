// End-to-end test of the v2 app in a real browser (Chromium) against the local database through fake_supabase.mjs.
//   sh v2/tools/test_env.sh && node v2/app/test/app.test.cjs   (defaults: the repo, the invented demo family, .cache/supabase.esm.js)
//   REPO=… DATA=folder-with-sheets_full.json SB=… override them
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const REPO = process.env.REPO || path.resolve(__dirname, '../../..'), SB = process.env.SB || path.resolve(__dirname, '../../.cache/supabase.esm.js');
const DATA_FILE = process.env.DATA ? process.env.DATA + '/sheets_full.json' : path.resolve(__dirname, 'fixtures/demo_sheets_full.json');
const assert = (c, m) => { if (!c) throw new Error('FAILED: ' + m); console.log('ok ', m); };
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => {
  const p = path.join(REPO, decodeURIComponent(q.url.split('?')[0]).replace(/^\/budget\//, '/').replace(/\/$/, '/index.html'));
  fs.readFile(p, (e, b) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'text/plain' }); s.end(b); });
}).listen(8123);

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/websocket|realtime|ERR_|Failed to load resource/i.test(m.text())) errors.push(m.text()); });
  page.on('dialog', d => d.accept(d.type() === 'prompt' ? (d.message().includes('name') ? 'Parvin' : 'iPhone') : undefined));
  await page.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ path: SB, contentType: 'text/javascript' }));
  await page.route('https://jxkojfpbzsnjumavdvij.supabase.co/**', async r => {
    const u = r.request().url().replace('https://jxkojfpbzsnjumavdvij.supabase.co', 'http://localhost:8124');
    if (/realtime|functions/.test(u)) return r.abort();
    const resp = await r.fetch({ url: u });
    r.fulfill({ response: resp });
  });
  const sheets = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  await page.route('https://script.google.com/**', r => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true, result: { version: 'v28', categoriesV2: true, tabs: sheets } }) }));

  await page.goto('http://localhost:8123/budget/v2/app/');
  await page.waitForSelector('#wGo', { timeout: 15000 });
  assert(true, 'first visit shows the welcome walkthrough');
  await page.click('#wIn'); await page.waitForSelector('#lIn', { timeout: 5000 });
  assert(true, 'sign-in screen shows');
  await page.click('#lNew');
  await page.fill('#sEmail', 'elmir@test.local'); await page.fill('#sPass', 'secret123'); await page.click('#sGo');
  await page.waitForSelector('#fmA', { timeout: 8000 }).then(() => page.click('#fmA')).then(() => page.waitForSelector('#fNew', { timeout: 8000 })).catch(async (e) => { await page.screenshot({ path: '/tmp/v2_fail.png' }); console.log('errors', errors, await page.$eval('#loading', x => x.innerText.slice(0, 300))); throw e; });
  assert(true, 'new account → family screen');
  await page.fill('#fPerson', 'Elmir'); await page.click('#fNew');
  await page.waitForSelector('#v-overview:not([hidden])', { timeout: 15000 });
  assert(true, 'family created → app opens');
  await page.waitForSelector('#tour .tr-tip', { timeout: 15000 }); assert(true, 'a new family gets the tour');
  assert(await page.$eval('#gsCard', e => !e.hidden && e.innerText.includes('Getting started')), 'and the getting-started list');
  await page.click('#trSkip'); await page.evaluate(() => { localStorage.setItem('v2-onboard', 'done'); render(); }); await page.waitForTimeout(400);
  await page.screenshot({ path: '/tmp/v2_overview_empty.png' });

  const call = (fn, ...args) => page.evaluate(([fn, args]) => window.V2.call(fn, args), [fn, args]);
  let t = await call('apiAdd', '15 taxi', '', '', 0, {});
  assert(t.cat === 'Transport' && t.sub === 'Taxi' && typeof t.row === 'number', 'cash payment added and categorised: ' + t.cat + ' › ' + t.sub);
  t = await call('apiAdd', '40 zoopark', '', '', 0, { card: '*1111' });
  assert(t.cat === 'Uncategorized' && t.source === 'manual', 'card payment by hand, unknown shop');
  t = await call('apiUpdate', t.row, { ts: t.ts }, { where: 'Zoopark', manCat: 'Entertainment', manSub: 'Outings', remember: true });
  assert(t.cat === 'Entertainment' && t.sub === 'Outings' && t.learned, 'remember category for the shop → rule "' + t.learned + '"');
  const t2 = await call('apiAdd', '10 zoopark', '', '', 0, {});
  assert(t2.cat === 'Entertainment' && t2.sub === 'Outings', 'next payment there is automatic');
  await call('apiUpdate', t2.row, { ts: t2.ts }, { oneoff: true, forWho: 'Child', by: 'Wife' });
  let d = await call('apiData');
  const u2 = d.tx.find(x => x.row === t2.row);
  assert(u2.oneoff && u2.forWho === 'Child' && u2.by === 'Wife', 'one-off, for whom, paid by');
  assert(d.budget.every(b => b.amount === 0) && d.subBudget.length === 0, 'new family starts with empty budgets');
  await call('apiSaveBudget', [{ cat: 'Groceries', amount: 550, type: 'Flexible' }]);
  await call('apiSaveSubBudgets', [{ cat: 'Groceries', sub: 'Fruits & vegetables', amount: 120 }]);
  d = await call('apiData');
  assert(d.budget.find(b => b.cat === 'Groceries').amount === 550 && d.subBudget.some(b => b.sub === 'Fruits & vegetables' && b.amount === 120), 'budgets saved');
  let items = await call('apiAddItems', { shop: 'bravo', ts: Date.now(), row: t2.row, items: [{ name: 'Süd 1L', qty: 2, price: 1.9 }, { name: 'Alma', qty: 1.5, unit: 'kq', price: 2 }] });
  assert(items.length === 2 && items[0].row === t2.row && items.some(i => i.group === 'Dairy'), 'grocery items without a receipt (Dairy, Fruit…)');
  items = await call('apiSetItemType', 'Alma', 'Snacks & nuts');
  assert(items.find(i => i.item === 'Alma').group === 'Snacks & nuts', 'item type fixed and remembered');
  items = await call('apiDeleteReceipt', items[0].receipt, items[0].ts);
  assert(items.length === 0, 'receipt deleted');
  const cc = await call('apiCashCount', 0);
  assert(cc.diff === -15 || cc.diff === 15 || Math.abs(cc.diff) > 0, 'cash count adjustment: ' + cc.diff);
  const rep = await call('apiReport', new Date().getFullYear(), new Date().getMonth() + 1);
  assert(rep.spent > 0 && rep.budget > 0, 'monthly report: spent ₼' + rep.spent + ' of ₼' + rep.budget);
  await call('apiSaveGoal', { name: 'Car insurance', kind: 'Yearly', amount: 600, before: 100, due: Date.now() + 90 * 864e5 });
  await call('apiSaveAccount', { name: 'ABB Invest', kind: 'Asset', amount: 5000 });
  const w = await call('apiSnapshotWorth');
  assert(w.now.assets === 5000 && w.months.length === 1, 'net worth snapshot');
  await call('apiDelete', t.row, { ts: t.ts });
  d = await call('apiData');
  assert(!d.tx.some(x => x.row === t.row), 'payment deleted');

  // family screen + invite + phone key
  await page.evaluate(() => window.load());
  await page.click('#famCard');
  await page.waitForSelector('#fmInvite');
  await page.click('#fmInvite');
  await page.waitForSelector('#ivShare');
  const code = await page.$eval('#ivCode', e => e.textContent.trim()).catch(() => '');
  assert(/^[0-9A-F]{8}$/.test(code), 'invite code made: ' + code);
  await page.click('#ivDone'); await page.waitForSelector('#fmKey'); await page.click('#fmKey');
  await page.waitForSelector('[data-copy="k"]');
  const key = await page.$eval('code:nth-of-type(1)', e => e.textContent).catch(() => '');
  const shown = await page.$$eval('code', els => els.map(e => e.textContent));
  assert(shown[0].includes('/functions/v1/inbox') && /^bk_[0-9a-f]{48}$/.test(shown[1]), 'shortcut key shown once with the inbox address');
  await page.screenshot({ path: '/tmp/v2_key.png' });
  void key;

  // copy history from the Google Sheet
  await page.click('#kyDone'); await page.waitForSelector('#fmImport');
  await page.evaluate(() => localStorage.setItem('cfg', JSON.stringify({ u: 'https://script.google.com/macros/s/TEST/exec', k: 'x' })));
  const n = await page.evaluate(() => window.V2.importFromSheet(window.V2.oldSheetConfig(), () => {}));
  d = await call('apiData');
  assert(n.transactions > 100 && d.tx.length >= n.transactions, 'imported ' + n.transactions + ' payments, ' + n.receipts + ' receipts from the sheet');
  const n2 = await page.evaluate(() => window.V2.importFromSheet(window.V2.oldSheetConfig(), () => {}));
  assert(n2.transactions === 0 && n2.receipts === 0, 'second import adds nothing');

  // open again: instant from the phone's copy
  await page.reload();
  await page.waitForTimeout(4000);
  await page.screenshot({ path: '/tmp/v2_reload.png' });
  console.log('loading text:', await page.$eval('#loading', e => e.hidden + ' ' + e.innerText.slice(0, 200)), errors);
  await page.waitForSelector('#v-overview:not([hidden])', { timeout: 15000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: '/tmp/v2_overview.png' });
  for (const v of ['overview', 'trends', 'tx', 'groceries', 'plan']) {
    await page.click('.tab[data-v="' + v + '"]'); await page.waitForTimeout(700);
    await page.screenshot({ path: '/tmp/v2_tab_' + v + '.png', fullPage: v === 'overview' || v === 'trends' });
  }
  const chip = await page.$('#reviewChip:not([hidden])');
  if (chip) { await page.click('.tab[data-v="overview"]'); await page.click('#reviewChip'); await page.waitForTimeout(500); assert(await page.$('#v-review:not([hidden])'), 'review opens from the Home chip'); }
  // the Add screen: keypad amount, a category picked by hand, yesterday, saved with that category
  await page.evaluate(() => { closeSheet && closeSheet(); openAdd(); }); await page.waitForTimeout(600);
  for (const k of ['7', '.', '4', '0']) await page.click(`#aPad [data-k="${k}"]`);
  await page.fill('#aWhat', 'parking zone'); await page.dispatchEvent('#aWhat', 'input');
  await page.evaluate(() => { const b = [...document.querySelectorAll('#aCatWrap [data-cat]')].find(x => x.dataset.cat === 'Groceries'); b.click(); });
  await page.click('[data-p="when"]'); await page.click('[data-when="1"]');
  assert(/7\.40/.test(await page.textContent('#aSave')) && /Groceries/.test(await page.textContent('#aSave')), 'add screen: the button says the amount and the category');
  await page.click('#aSave'); await page.waitForTimeout(1500);
  const added = await page.evaluate(() => { const t = S.data.tx.filter(x => x.amount === 7.4).pop(); return t && { cat: t.cat, what: t.what, days: Math.round((Date.now() - t.ts) / 864e5) }; });
  assert(added && added.cat === 'Groceries' && /parking/i.test(added.what) && added.days === 1, 'add screen: saved as Groceries, yesterday: ' + JSON.stringify(added));

  // redesign looks: the pill opens the switcher, a tap changes <html data-look>, the choice survives a reload,
  // ?look= opens a look and remembers it, Midnight is always dark, Settings → Look switches too
  const lookOf = () => page.evaluate(() => [document.documentElement.dataset.look, document.documentElement.dataset.theme, localStorage.getItem('v2-look')].join('|'));
  assert(/^classic\|light\|/.test(await lookOf()), 'looks: Classic by default: ' + await lookOf());
  await page.evaluate(() => closeSheet()); await page.click('#lkPill'); await page.waitForSelector('#lkSheet.on');
  await page.click('#lkSheet [data-look-id="warm"]'); await page.waitForTimeout(400);
  assert(await lookOf() === 'warm|light|warm' && await page.evaluate(() => catLook('Groceries')[1]) === '#3c8a4e', 'looks: a tap on Warm local switches the look and recolours categories');
  await page.click('#lkDone');
  await page.reload(); await page.waitForSelector('#v-overview:not([hidden])', { timeout: 15000 });
  assert(await lookOf() === 'warm|light|warm' && /Warm local/.test(await page.textContent('#lkPill')), 'looks: Warm local survives a reload');
  await page.goto('http://localhost:8123/budget/v2/app/?look=midnight'); await page.waitForSelector('#v-overview:not([hidden])', { timeout: 15000 });
  assert(await lookOf() === 'midnight|dark|midnight', 'looks: ?look=midnight opens Midnight, dark, and remembers it');
  await page.evaluate(() => openSettings()); await page.waitForSelector('#stLook');
  await page.selectOption('#stLook', 'bold'); await page.waitForTimeout(300);
  assert(await lookOf() === 'bold|light|bold', 'looks: Settings → Look switches to Bold colour, back to light');
  for (const [id, th] of [['xalca', 'dark'], ['cek', 'light'], ['od', 'dark']]) {
    await page.selectOption('#stLook', id); await page.waitForTimeout(300);
    assert(await lookOf() === `${id}|${th}|${id}`, `looks: the new ${id} look switches on (${th}): ` + await lookOf());
    if (id === 'cek') assert(/conic/.test(await page.evaluate(() => { const c = getComputedStyle(document.querySelector('.hero')); return c.maskImage || c.webkitMaskImage; })), 'looks: Çek gives the Home card torn receipt edges');
  }
  await page.selectOption('#stLook', 'classic'); await page.evaluate(() => closeSheet());
  assert(await lookOf() === 'classic|light|classic', 'looks: back to Classic');

  // E8 feedback + crash reports, E5 delete my account (last: it removes this family)
  const q = (x) => require('child_process').execSync(`psql -h ${process.env.PGHOST || '/tmp'} -p ${process.env.PGPORT || 5433} -U postgres budget_test -tAc "${x}"`).toString().trim();
  await call('apiFeedback', 'Love it, but the map is slow', true, 'me@test.az');
  const fb = q("select kind||'|'||(user_id is not null)::text||'|'||email||'|'||coalesce(context->>'lang', (context#>>'{}')::jsonb->>'lang') from feedback where message like 'Love it%'");
  assert(fb === 'feedback|true|me@test.az|en', 'feedback arrives, linked to the sender: ' + fb);
  await page.evaluate(() => window.V2.reportCrash(new Error('boom on card 4169123412341234'), 'test'));
  await page.evaluate(() => window.V2.reportCrash(new Error('boom on card 4169123412341234'), 'test'));
  await page.waitForTimeout(800);
  const cr = q("select count(*)||'|'||max(message)||'|'||bool_and(user_id is null and email is null) from feedback where kind='crash' and message like 'boom%'");
  assert(cr === '1|boom on card #|true', 'one anonymous crash report, card number masked: ' + cr);
  const hid = await page.evaluate(() => window.V2.family().hid);
  await call('apiDeleteAccount', 'DELETE');
  const left = q(`select (select count(*) from households where id='${hid}')||'|'||(select count(*) from feedback where message like 'Love it%')||'|'||(select count(*) from feedback where kind='crash' and message like 'boom%')`);
  assert(left === '0|0|1', 'account deleted: family gone, feedback gone, anonymous crash report stays: ' + left);
  assert(!(await page.evaluate(() => localStorage.getItem('v2-db'))), 'phone copy cleared after deleting the account');
  assert(errors.length === 0, 'no errors in the page' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close(); srv.close();
  console.log('\nAPP: all checks passed');
})().catch(async e => { console.error(e.message); process.exit(1); });
