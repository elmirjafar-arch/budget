// End-to-end test of the v2 app in a real browser (Chromium) against the local database through fake_supabase.mjs.
//   sh v2/tools/test_env.sh && node v2/app/test/app.test.cjs   (defaults: the repo, the invented demo family, .cache/supabase.esm.js)
//   REPO=… DATA=folder-with-sheets_full.json SB=… override them
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const REPO = process.env.REPO || path.resolve(__dirname, '../../..'), SB = process.env.SB || path.resolve(__dirname, '../../.cache/supabase.esm.js');
const DATA_FILE = process.env.DATA ? process.env.DATA + '/sheets_full.json' : path.resolve(__dirname, 'fixtures/demo_sheets_full.json');
const assert = (c, m) => { if (!c) throw new Error('FAILED: ' + m); console.log('ok ', m); };
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png' };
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
  // onboarding questions before the account
  await page.click('#wGo'); await page.click('#wGo'); await page.click('#wGo'); await page.click('#wGo'); await page.waitForTimeout(400);
  await page.evaluate(() => obStart(0)); await page.click('.ob-opt[data-v="save"]'); await page.waitForTimeout(400);
  await page.click('.ob-opt[data-v="kids"]'); await page.waitForTimeout(400);
  await page.click('[data-sp="3000"]'); assert((await page.textContent('#obSp')).includes('3,000'), 'onboarding: quick guess sets the monthly spending'); await page.click('#obNext');
  await page.fill('[data-fx="kg"]', '800'); assert((await page.textContent('#obFxSum')).includes('800'), 'onboarding: fixed costs add up live'); await page.click('#obNext');
  await page.click('.ob-opt[data-v="trip"]'); await page.fill('#obGAmt', '1200'); await page.click('#obNext');
  assert((await page.textContent('.ob')).includes('Monthly limits'), 'onboarding: “Your plan” shows limits');
  await page.click('#obGo'); await page.waitForSelector('#sGo', { timeout: 5000 }); assert(true, 'onboarding leads to creating the account');
  await page.evaluate(() => localStorage.removeItem('v2-ob'));   // applied separately below, so the rest of the test starts from an empty family
  await page.click('#sBack'); await page.waitForSelector('#lIn', { timeout: 5000 });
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
  // once a category has subcategory budgets, its budget is their sum (Elmir, Dec 2026)
  assert(d.budget.find(b => b.cat === 'Groceries').amount === 120 && d.subBudget.some(b => b.sub === 'Fruits & vegetables' && b.amount === 120), 'budgets saved; category = sum of its subcategories');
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
  await page.click('#nhAv');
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
  for (const v of ['overview', 'trends', 'groceries', 'tx', 'plan']) {
    if (v === 'groceries') { await page.click('#shopsLink'); await page.waitForTimeout(700); assert(await page.$('#v-groceries:not([hidden])'), 'Groceries & prices opens from Spending'); await page.click('#nhBack'); await page.waitForTimeout(500); assert(await page.$('#v-trends:not([hidden])'), 'back from Groceries goes to Spending'); await page.click('#shopsLink'); await page.waitForTimeout(500); }
    else { await page.click('.tab[data-v="' + v + '"]'); await page.waitForTimeout(700); }
    await page.screenshot({ path: '/tmp/v2_tab_' + v + '.png', fullPage: v === 'overview' || v === 'trends' });
  }
  { const r = await page.evaluate(() => { const keep = [S.data.tx, S.data.items]; const now = Date.now();
      const T = (row, where, amount) => ({ row, where, what: '', amount, ts: now, type: 'expense', cur: 'AZN', cat: 'Groceries' });
      S.data.tx = [T(1, '2116 Bazarstore 46273 2', 10), T(2, 'Bazarstore 3', 5), T(3, 'Corner Shop', 4), T(4, 'Corner Shop', 6), T(5, 'Rossmann 28 May', 3), Object.assign(T(6, 'Azerishiq', 9), { cat: 'Housing & bills' }), Object.assign(T(7, 'Bazarstore', 2), { cat: 'Household' })];
      S.data.items = [{ row: 1, ts: now, total: 10 }, { row: 3, ts: now, total: 4 }, { row: 6, ts: now, total: 9 }];
      const c = rcCover(now - 864e5); S.data.tx = keep[0]; S.data.items = keep[1]; return [c.pays.length, c.has.length, c.covered, c.total, c.miss.map(t => t.row).join()]; });
    assert(r.join('|') === '4|2|14|25|4,2', 'supermarket receipts: Groceries only (no bills), chains + shops that gave a receipt: ' + r.join('|')); }
  await page.click('.tab[data-v="trends"]'); await page.waitForTimeout(700);
  { const n = await page.$$eval('#dnSvg path[data-dn]', l => l.length); assert(n >= 3, 'Spending: categories shown as a donut (' + n + ')');
    await page.click('#dnLegend .dnrow'); await page.waitForTimeout(500); assert(await page.evaluate(() => !!S.dn), 'Spending: tapping the biggest category opens it'); await page.evaluate(() => { S.dn = ''; render(); }); }
  // the calm headers
  await page.click('.tab[data-v="tx"]'); await page.waitForTimeout(600);
  { const all = await page.$$eval('#txList .cell', l => l.length); await page.click('#nhFilt'); await page.waitForTimeout(500); await page.click('[data-pk="income"]'); await page.waitForTimeout(600);
    const inc = await page.$$eval('#txList .end.in', l => l.length), cells = await page.$$eval('#txList .cell', l => l.length);
    assert(cells > 0 && cells < all && inc === cells, 'Payments: the filter “Income” shows only income (' + cells + ' of ' + all + ')');
    assert(await page.evaluate(() => !document.querySelector('[data-nhk]') && !!document.querySelector('#txAct [data-unf="kind"]')), 'Payments: no chip row, the chosen filter shows as a chip with ✕');
    await page.click('#txAct [data-unf="kind"]'); await page.waitForTimeout(400); }
  await page.click('#nhSearch'); await page.waitForTimeout(300); assert(await page.isVisible('#fQ'), 'Payments: the search button shows search and filters'); await page.click('#nhSearch');
  await page.click('#nhPer'); await page.waitForTimeout(400); await page.click('[data-pr="year"]'); await page.waitForTimeout(400);
  assert(await page.evaluate(() => S.range === 'year'), 'the period sheet changes the period'); await page.click('[data-pr="month"]'); await page.waitForTimeout(300); await page.evaluate(() => closeSheet()); await page.waitForTimeout(300);
  await page.click('.tab[data-v="trends"]'); await page.waitForTimeout(500); await page.click('#nhPer'); await page.waitForTimeout(500); await page.click('[data-pr="year"]'); await page.waitForTimeout(500); await page.click('#pdDone'); await page.waitForTimeout(600);
  assert(await page.evaluate(() => S.range === 'year' && /^\s*\d{4}/.test(document.querySelector('#nhPer').textContent)), 'Spending: the Year chip switches to the year');
  await page.click('#nhPer'); await page.waitForTimeout(500); await page.click('[data-pr="month"]'); await page.waitForTimeout(500); await page.click('#pdDone'); await page.waitForTimeout(600);
  // budgets: what you typed survives a visit to subcategories; a category with subcategory limits = their sum
  await page.evaluate(() => openBudgets()); await page.waitForTimeout(400);
  { const r = await page.evaluate(async () => {
      const rows = S.data.budget.filter(b => b.cat !== 'Uncategorized'), i = rows.findIndex(b => b.type === 'Flexible'), j = rows.findIndex((b, k) => k !== i && ['Fixed', 'Flexible'].includes(b.type));
      const a = document.querySelector(`[data-ba="${i}"]`); a.value = '777'; a.dispatchEvent(new Event('input', { bubbles: true }));
      document.querySelector(`[data-subbud="${rows[j].cat}"]`).click(); await new Promise(r => setTimeout(r, 300));
      document.getElementById('sbBack').click(); await new Promise(r => setTimeout(r, 300));
      return { kept: document.querySelector(`[data-ba="${i}"]`).value, cat: rows[j].cat }; });
    assert(r.kept === '777', 'Budgets: a typed amount is kept after visiting subcategories');
    await page.evaluate(() => { S._budDraft = null; closeSheet(); });
    const sum = await page.evaluate(async (cat) => { openSubBudgets(cat); await new Promise(r => setTimeout(r, 300));
      const ins = [...document.querySelectorAll('[data-sb]')]; ins.slice(0, 2).forEach((x, k) => { x.value = String(100 + k * 50); });
      document.getElementById('sbSave').click(); await new Promise(r => setTimeout(r, 1500));
      return { bud: (S.data.budget.find(b => b.cat === cat) || {}).amount, subs: S.data.subBudget.filter(x => x.cat === cat).reduce((a, x) => a + x.amount, 0) }; }, r.cat);
    assert(sum.subs > 0 && Math.abs(sum.bud - sum.subs) < 0.01, 'Budgets: the category budget becomes the sum of its subcategories: ' + JSON.stringify(sum));
    await page.evaluate(() => closeSheet()); }
  await page.click('.tab[data-v="plan"]'); await page.waitForTimeout(600);
  assert(await page.isVisible('#ptBud') && await page.isVisible('.pt-week') && (await page.$$('.pt-tools button')).length === 6, 'Plan: budget ring, this week, six tools');
  await page.click('.tab[data-v="overview"]'); await page.waitForTimeout(500);
  await page.click('#trustBtn'); await page.waitForTimeout(500);
  assert((await page.textContent('#sheetBody')).includes('Who can see your money'), 'Home: the trust line opens the privacy promises');
  await page.evaluate(() => closeSheet()); await page.waitForTimeout(400);
  await page.click('#editHome'); await page.waitForTimeout(500);
  assert(await page.$('#sheet.on'), 'Home: the small Edit Home link opens the card picker'); await page.evaluate(() => closeSheet()); await page.waitForTimeout(400);
  const chip = await page.$('#reviewChip:not([hidden])');
  if (chip) { await page.click('.tab[data-v="overview"]'); await page.click('#reviewChip'); await page.waitForTimeout(500); assert(await page.$('#v-review:not([hidden])'), 'review opens from the Home chip'); }
  // the Add screen: keypad amount, a category picked by hand, yesterday, saved with that category
  await page.evaluate(() => { closeSheet && closeSheet(); openAdd(); }); await page.waitForTimeout(600);
  for (const k of ['7', '.', '4', '0']) await page.click(`#aPad [data-k="${k}"]`);
  await page.fill('#aWhat', 'parking zone'); await page.dispatchEvent('#aWhat', 'input');
  await page.evaluate(() => { const b = [...document.querySelectorAll('#aCatWrap [data-cat]')].find(x => x.dataset.cat === 'Groceries'); b.click(); });
  await page.click('[data-p="when"]'); await page.click('[data-when="1"]');
  assert(/7\.40/.test(await page.textContent('#aSave')) && /Groceries/.test(await page.textContent('#aSave')), 'add screen: the button says the amount and the category');
  assert(await page.textContent('#aGhost') === '', 'add screen: no grey digits left once 7.40 is typed in full');
  { const lv = await page.$('#aLive:not([hidden])'); if (lv) assert(/left/.test(await lv.textContent()), 'add screen: the budget answers live under the amount'); }
  await page.click('#aSave'); await page.waitForTimeout(1500);
  const added = await page.evaluate(() => { const t = S.data.tx.filter(x => x.amount === 7.4).pop(); return t && { cat: t.cat, what: t.what, days: Math.round((Date.now() - t.ts) / 864e5) }; });
  assert(added && added.cat === 'Groceries' && /parking/i.test(added.what) && added.days === 1, 'add screen: saved as Groceries, yesterday: ' + JSON.stringify(added));

  // E8 feedback + crash reports, E5 delete my account (last: it removes this family)
  const q = (x) => require('child_process').execSync(`psql -h ${process.env.PGHOST || '/tmp'} -p ${process.env.PGPORT || 5433} -U postgres budget_test -tAc "${x}"`).toString().trim();
  // receipt screenshots: parts sent within 5 minutes by one person are one receipt; overlapping lines are kept once
  { const r = await page.evaluate(async () => {
      const t0 = Date.parse('2026-12-14T10:00:00Z'), at = (m) => new Date(t0 + m * 60000).toISOString();
      const g = V2.groupShots([{ id: 'a', person: 'Elmir', created_at: at(0) }, { id: 'b', person: 'Elmir', created_at: at(2) }, { id: 'c', person: 'Elmir', created_at: at(30) }, { id: 'd', person: 'Parvin', created_at: at(31) }]);
      const top = 'Obyektin adı: Bazarstore\nVÖEN: 1234567891\nMəhsulun adı Say Qiymət Cəmi\nSüd 2.5% 1L 1 2.45 2.45\nYumurta 10 əd 1 3.90 3.90\nPendir 1 7.80 7.80';
      const bottom = 'Yumurta 10 əd 1 3.90 3.90\nPendir 1 7.80 7.80\nÇörək 1 0.70 0.70\nCəmi 14.85\nNağdsız 14.85';
      const joined = V2.joinReceiptParts(orderReceiptParts([bottom, top]));
      const waiting = await V2.receiptShotsWaiting();
      return { groups: g.map(x => x.ids.join('')), pendir: (joined.match(/Pendir/g) || []).length, cörək: /Çörək/.test(joined), first: joined.split('\n')[0], waitingOk: Array.isArray(waiting) };
    });
    assert(JSON.stringify(r.groups) === '["ab","c","d"]', 'receipt screenshots: grouped by person within 5 minutes ' + JSON.stringify(r.groups));
    assert(r.pendir === 1 && r.cörək && /Obyektin/.test(r.first), 'receipt screenshots: two parts joined top first, overlap kept once');
    assert(r.waitingOk, 'receipt screenshots: the app can ask for waiting screenshots'); }
  // vs last month: only the same days of last month are compared, and the sheet shows where the difference comes from
  { const r = await page.evaluate(() => {
      const d = cmpData('last'), [a, b] = mtdWin(1), now = new Date();
      const then = S.data.tx.filter(t => t.ts >= a && t.ts < b && passFilters(t, true) && isSpend(t)).reduce((x, t) => x + t.amount, 0);
      const whole = S.data.tx.filter(t => t.ts >= a && t.ts < addMonths(startOfMonth(now), 0).getTime() && passFilters(t, true) && isSpend(t)).reduce((x, t) => x + t.amount, 0);
      const cut = new Date(b); openCompare('last');
      return { same: Math.abs(d.then - then) < 0.01, dayOk: cut.getDate() === now.getDate() || cut.getDate() === 1, notWhole: b <= startOfMonth(now).getTime(), sumOk: Math.abs(d.cats.reduce((x, c) => x + c.diff, 0) - (d.now - d.then)) < 1, rows: document.querySelectorAll('#sheetBody .cm-row').length };
    });
    assert(r.same && r.dayOk && r.notWhole && r.sumOk && r.rows > 0, 'vs last month: same days only, categories add up to the difference: ' + JSON.stringify(r));
    await page.evaluate(() => closeSheet());
    // a real finger tap (not a script click) on the Spending chip opens it too
    await page.evaluate(() => showView('trends')); await page.waitForTimeout(600);
    const chip = await page.$('#dnCmp');
    if (chip) { await chip.scrollIntoViewIfNeeded(); const bb = await chip.boundingBox(); await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(600);
      assert(await page.evaluate(() => !!document.querySelector('#sheetBody .cm-seg')), 'vs last month: tapping the Spending chip opens the comparison');
      await page.evaluate(() => closeSheet()); }
    await page.evaluate(() => showView('overview')); }
  // a filter set from elsewhere shows on Payments with ✕ and Clear
  { await page.waitForTimeout(600); await page.evaluate(() => { S.cats = ['Groceries']; S.q = 'Bazar'; showView('tx'); }); await page.waitForTimeout(800);
    const n = await page.evaluate(() => document.querySelectorAll('#txAct [data-unf]').length);
    await page.click('#txAct [data-unf=all]'); await page.waitForTimeout(300);
    const cleared = await page.evaluate(() => !S.cats.length && !S.q && document.getElementById('txAct').hidden);
    assert(n === 3 && cleared, 'Payments: active filters are shown and Clear removes them: ' + n + ' ' + cleared);
    await page.waitForTimeout(600); await page.evaluate(() => showView('overview')); await page.waitForTimeout(600); }
  // Home always shows this month, whatever period or filter was left on Payments
  { await page.waitForTimeout(600); await page.evaluate(() => { S.cats = ['Paid for others']; S.q = 'x'; setRange('all'); showView('tx'); }); await page.waitForTimeout(800);
    await page.evaluate(() => showView('overview')); await page.waitForTimeout(800);
    const r = await page.evaluate(() => ({ range: S.range, cur: +startOfMonth(S.month) === +startOfMonth(new Date()), f: S.cats.length + (S.q ? 1 : 0) }));
    assert(r.range === 'month' && r.cur && !r.f, 'Home: back to this month with no filters: ' + JSON.stringify(r)); }
  // paid back to a card: the transfer that already came in is re-labelled, not added again
  { const r = await page.evaluate(async () => {
      const n0 = S.data.tx.length, card = (myCards()[0] || '*1111');
      const inc = S.data.tx.find(t => t.type === 'income' && t.cat !== 'Paid for others' && Date.now() - t.ts < 25 * 864e5);
      if (!inc) return { skip: true };
      await V2.call('apiSettle', ['Mom', String(inc.full || inc.amount), card]); await load();
      const t2 = S.data.tx.find(t => t.id === inc.id);
      return { same: S.data.tx.length === n0, cat: t2 && t2.cat, sub: t2 && t2.sub };
    });
    assert(r.skip || (r.same && r.cat === 'Paid for others' && r.sub === 'Mom'), 'Paid back to a card re-labels the arrived transfer: ' + JSON.stringify(r)); }
  // Payments: a chip with the other person's name shows only their payments
  { await page.waitForTimeout(600); await page.evaluate(() => showView('tx')); await page.waitForTimeout(800);
    const has = await page.evaluate(() => S.data.tx.some(t => t.by === 'Wife'));
    if (has) { await page.click('#nhFilt'); await page.waitForTimeout(500); await page.click('[data-pk="hers"]'); await page.waitForTimeout(500);
      const ok = await page.evaluate(() => S.txKind === 'hers'); assert(ok, 'Payments: the wife chip filters to her payments');
      await page.evaluate(() => { S.txKind = 'all'; }); }
    await page.waitForTimeout(400); await page.evaluate(() => showView('overview')); await page.waitForTimeout(600); }
  // a payment's card can be fixed: card → cash → another card, and the edit sheet offers it
  { const r = await page.evaluate(async () => {
      const t = S.data.tx.find(x => x.type === 'expense' && x.card && x.card !== 'Cash');
      openEdit(t.row, t.ts); const has = !!document.getElementById('ePay') && [...document.getElementById('ePay').options].some(o => o.value === 'Cash'); closeSheet();
      await V2.call('apiUpdate', [t.row, '', { card: 'Cash' }]); await load(); const a = S.data.tx.find(x => x.id === t.id).card;
      await V2.call('apiUpdate', [t.row, '', { card: '4321' }]); await load(); const b = S.data.tx.find(x => x.id === t.id).card;
      return { has, a, b };
    });
    assert(r.has && r.a === 'Cash' && r.b === '*4321', 'Edit: Paid with changes card and cash: ' + JSON.stringify(r)); }
  // cards: add one by its last 4 digits with a name and owner; it shows up in Paid with · and a payment's date can be changed
  { const r = await page.evaluate(async () => {
      await V2.call('apiSaveCard', [{ id: '', last4: '7788', label: 'Kapital Umico', person: 'Leyla' }]); await load();
      const st = await V2.call('apiSettings', []); const c = (st.cards || []).find(x => x.last4 === '7788');
      const fc = familyCards().find(x => x.card === '*7788');
      const t = S.data.tx.find(x => x.type === 'expense'); const when = t.ts - 3 * 864e5;
      await V2.call('apiUpdate', [t.row, '', { ts: when }]); await load();
      const t2 = S.data.tx.find(x => x.id === t.id);
      return { card: !!c && c.label === 'Kapital Umico' && c.person === 'Leyla', inPay: !!fc && fc.who === 'Leyla', moved: Math.abs(t2.ts - when) < 1000 };
    });
    assert(r.card && r.inPay && r.moved, 'Cards can be added and named, a payment date can be changed: ' + JSON.stringify(r)); }
  // Spending for one person: the Everyone · Me · partner switch filters the categories to that person's payments
  { await page.waitForTimeout(600); await page.evaluate(() => showView('trends')); await page.waitForTimeout(800);
    const has = await page.evaluate(() => !!document.querySelector('#nhWho') && !!document.querySelector('#nhPer'));
    if (has) { await page.click('#nhWho'); await page.waitForTimeout(500); await page.click('[data-pk="Wife"]'); await page.waitForTimeout(600); }
    const r = await page.evaluate(() => { const a = startOfMonth(S.month).getTime(), b = addMonths(startOfMonth(S.month), 1).getTime();
      const hers = S.data.tx.filter(t => t.ts >= a && t.ts < b && isSpend(t) && t.by === 'Wife').reduce((x, t) => x + t.amount, 0);
      const shown = Number((document.querySelector('#dnCenter b') || {}).textContent.replace(/[^0-9.]/g, ''));
      return { by: S.by, hers: Math.round(hers), shown: Math.round(shown), chip: !!document.querySelector('#nhWhoX'), sameAsPayments: !!document.querySelector('.nh-t #nhPer') }; });
    assert(has && r.by === 'Wife' && Math.abs(r.hers - r.shown) <= 1 && r.chip && r.sameAsPayments, 'Spending: filter button like Payments, the partner shows only her spending, as a chip with ✕: ' + JSON.stringify(r));
    await page.evaluate(() => { S.by = ''; }); await page.waitForTimeout(400); await page.evaluate(() => showView('overview')); await page.waitForTimeout(600); }
  // the onboarding answers become budgets, a bill and a goal when a family is created
  await page.evaluate(() => { localStorage.setItem('v2-ob', JSON.stringify({ done: true, who: 'kids', spend: 3000, fixed: { kg: 800 }, goal: 'trip', goalAmt: 1200, goalMonths: 6 })); return window.obApply(); });
  { const r = await page.evaluate(async () => { const d = await V2.call('apiData'); return { g: (d.budget.find(b => b.cat === 'Groceries') || {}).amount, k: (d.budget.find(b => b.cat === 'Childcare') || {}).amount, goal: (d.goals || []).some(x => x.name === 'Summer trip' && x.amount === 1200), bill: V2.billSettings().bills.some(b => b.name === 'Kindergarten' && b.amount === 800), left: localStorage.getItem('v2-ob') }; });
    assert(r.g > 0 && r.k === 800 && r.goal && r.bill && !r.left, 'onboarding plan applied: budgets, kindergarten bill, trip goal: ' + JSON.stringify(r)); }
  await call('apiFeedback', 'Love it, but the map is slow', true, 'me@test.az');
  const fb = q("select kind||'|'||(user_id is not null)::text||'|'||email||'|'||coalesce(context->>'lang', (context#>>'{}')::jsonb->>'lang') from feedback where message like 'Love it%'");
  assert(fb === 'feedback|true|me@test.az|en', 'feedback arrives, linked to the sender: ' + fb);
  await page.evaluate(() => window.V2.reportCrash(new Error('boom on card 4169123412341234'), 'test'));
  await page.evaluate(() => window.V2.reportCrash(new Error('boom on card 4169123412341234'), 'test'));
  await page.waitForTimeout(800);
  const cr = q("select count(*)||'|'||max(message)||'|'||bool_and(user_id is null and email is null) from feedback where kind='crash' and message like 'boom%'");
  assert(cr === '1|boom on card #|true', 'one anonymous crash report, card number masked: ' + cr);
  // redesign: the bottom bar shows its labels, Spending's Explore has its five groups with jump chips, cards are solid
  { const r = await page.evaluate(() => ({
      labels: [...document.querySelectorAll('.tabs .tab')].map(b => parseFloat(getComputedStyle(b).fontSize) >= 11 && b.textContent.trim().length > 0),
      jumps: document.querySelectorAll('#explore [data-jump]').length,
      groups: [...document.querySelectorAll('#explore .st-sec')].map(x => x.id),
      solid: getComputedStyle(document.querySelector('.card')).backdropFilter }));
    assert(r.labels.length === 4 && r.labels.every(Boolean) && r.jumps === 5 && r.groups.join() === 'exg0,exg1,exg2,exg3,exg4' && (r.solid === 'none' || !r.solid), 'redesign: labelled bottom bar, Explore in five groups, solid cards: ' + JSON.stringify(r)); }
  // Explore and Plan's More tools are tabs (one group / one tool at a time); Add shows 4 categories + More, no sideways scroll
  { const r = await page.evaluate(async () => { const w = (t) => new Promise(x => setTimeout(x, t));
      showView('trends'); await w(400); document.querySelector('#explore [data-jump="2"]').click(); await w(100);
      const ex = [...document.querySelectorAll('#explore .st-grp[data-g]')].map(g => !g.hidden);
      showView('plan'); await w(500); document.querySelector('[data-pt="worthCard"]').click(); await w(200);
      const pt = ['wishCard', 'worthCard'].map(id => getComputedStyle(document.getElementById(id)).display !== 'none');
      showView('overview'); await w(300); openAdd(); await w(500);
      const row = document.querySelector('#aCats'), tiles = row.querySelectorAll('.ad-cat').length, scrolls = row.scrollWidth > row.clientWidth + 1;
      document.querySelector('#aMore').click(); const open = !document.querySelector('#aCatsAll').hidden && getComputedStyle($('aPad')).display === 'none';
      const far = [...document.querySelectorAll('#aCatsAll [data-cat]')].pop(); far.click(); await w(100);
      const kept = [...row.querySelectorAll('[data-cat]')].some(b => b.dataset.cat === far.dataset.cat && b.classList.contains('on')) && document.querySelector('#aCatsAll').hidden && getComputedStyle($('aPad')).display !== 'none';
      closeSheet(); setExTab(0); localStorage.removeItem('v2-pttab'); return { ex, pt, tiles, scrolls, open, kept }; });
    assert(r.ex.join() === 'false,false,true,false,false' && r.pt.join() === 'false,true' && r.tiles <= 5 && !r.scrolls && r.open && r.kept, 'tabs in Explore and More tools; Add: short category row + More: ' + JSON.stringify(r)); await page.waitForTimeout(400); }
  // accessibility: a payment row is a keyboard button (Enter opens it), Escape closes, focus comes back
  { const vp = await page.getAttribute('meta[name="viewport"]', 'content');
    await page.evaluate(() => showView('tx')); await page.waitForTimeout(500);
    const row = await page.$('#txList .cell[role="button"][tabindex="0"]'); await row.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(600);
    const opened = await page.evaluate(() => $('sheet').classList.contains('on') && $('sheet').contains(document.activeElement));
    await page.keyboard.press('Escape'); await page.waitForTimeout(500);
    const back = await page.evaluate(() => !$('sheet').classList.contains('on') && document.activeElement && document.activeElement.matches('.cell'));
    assert(row && opened && back, 'a11y: rows work with the keyboard, Escape closes and focus returns: ' + JSON.stringify({ vp, opened, back })); }
  // laptop: explicit grid (no flowing columns) and the bar becomes a sidebar
  { await page.setViewportSize({ width: 1280, height: 900 }); await page.evaluate(() => showView('overview')); await page.waitForTimeout(500);
    const r = await page.evaluate(() => ({ grid: getComputedStyle($('v-overview')).display, cols: getComputedStyle($('v-overview')).columnCount,
      side: Math.round(document.querySelector('.tabs').getBoundingClientRect().height) > 400, heroLeft: $('heroCard').getBoundingClientRect().width < $('v-overview').getBoundingClientRect().width * 0.7 /* the hero sits in the left column, not across */ }));
    await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
    assert(r.grid === 'grid' && r.cols === 'auto' && r.side && r.heroLeft, 'laptop: Home is a two-column grid and the tabs are a sidebar: ' + JSON.stringify(r)); }
  // functional QA of the everyday flows: delete + undo, theme switch, search, a new goal, a new bill, the app's own confirm
  { const r = await page.evaluate(async () => { const w = (t) => new Promise(x => setTimeout(x, t)); const out = {};
      const t = S.data.tx.find(x => x.type === 'expense'), n0 = S.data.tx.length;
      await deleteWithUndo(t); out.deleted = S.data.tx.length === n0 - 1; document.getElementById('undoGo').click(); await w(1500);
      out.undone = S.data.tx.some(x => x.row === t.row);
      const th0 = document.documentElement.dataset.theme; $('themeBtn').click(); await w(200); out.theme = document.documentElement.dataset.theme !== th0; $('themeBtn').click(); await w(200);
      openSpot(); await w(300); const q = $('spQ'); q.value = label(t).slice(0, 4); q.dispatchEvent(new Event('input')); await w(500);
      out.search = !!document.querySelector('#spot .sp-it, #spot .cell'); closeSpot(); await w(300);
      const g0 = (S.data.goals || []).length; openGoal(); await w(300); $('gName').value = 'QA goal'; $('gAmt').value = '500'; $('gSave').click(); await w(1500);
      out.goal = (S.data.goals || []).length === g0 + 1;
      openBillEdit(); await w(300); $('beName').value = 'QA bill'; $('beAmt').value = '20'; $('beSave').click(); await w(1500);
      out.bill = V2.billSettings().bills.some(b => b.name === 'QA bill'); closeSheet(); await w(300);
      const p = ask('QA?'); await w(100); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); out.askEsc = (await p) === false;
      return out; });
    assert(Object.values(r).every(Boolean), 'everyday flows: delete+undo, theme, search, new goal, new bill, own confirm dialog: ' + JSON.stringify(r)); await page.waitForTimeout(400); }
  // insights: only with evidence, one quiet line on Spending (none on Home), the sheet lists them; Explore pages open from anywhere
  { const r = await page.evaluate(async () => { const w = (t) => new Promise(x => setTimeout(x, t)); showView('overview'); await w(400);
      const home = !document.querySelector('#v-overview #insSpend, #v-overview .ins'); const ins = insights(); const ok = ins.every(x => x.t && x.d);
      showView('trends'); await w(400); const q = $('insSpend'); const quiet = !q || q.hidden || q.tagName === 'BUTTON';
      showView('overview'); await w(300); openPage('trends'); await w(900); const drawn = !!document.querySelector('#pgBody svg'); closePage(); showView('overview'); await w(300); render(); await w(300);
      return { home, ok, quiet, drawn, minis: $('homeMinis').offsetWidth }; });
    assert(Object.values(r).every(Boolean), 'insights quiet and evidence-based; Explore pages draw when opened from Home: ' + JSON.stringify(r)); }
  // the Forest & Linen palette: linen page, forest text, sage accent, Inter Tight for amounts
  { const r = await page.evaluate(() => { const c = getComputedStyle(document.documentElement); return { bg: c.getPropertyValue('--surface-linen').trim(), ac: c.getPropertyValue('--brand-sage').trim(), ink: c.getPropertyValue('--text-primary').trim(), num: c.getPropertyValue('--font-num') }; });
    assert(r.bg === '#f3f1ea' && r.ac === '#a9cba4' && r.ink === '#18342b' && /Inter Tight/.test(r.num), 'premium palette: ' + JSON.stringify(r)); }
  // every Explore page opens without a script error (charts, colours, category looks)
  { const before = errors.length;
    const keys = await page.evaluate(() => Object.keys(PAGE_IC));
    for (const k of keys) { await page.evaluate((k) => { try { openPage(k); } catch (e) { throw new Error(k + ': ' + e.message); } }, k); await page.waitForTimeout(250); }
    await page.evaluate(() => { try { closeSheet(); showView('overview'); } catch (e) {} }); await page.waitForTimeout(300);
    assert(errors.length === before, 'Explore pages open cleanly (' + keys.length + '): ' + errors.slice(before).join(' | ').slice(0, 300)); }
  // the app doesn't zoom: no pinch or double-tap zoom (bigger text lives in Settings → Text size)
  { const r = await page.evaluate(() => ({ vp: document.querySelector('meta[name=viewport]').content, ta: getComputedStyle(document.body).touchAction }));
    assert(/user-scalable=no/.test(r.vp) && /maximum-scale=1/.test(r.vp) && r.ta === 'manipulation', 'no zoom: ' + JSON.stringify(r)); }
  // the Budgets screen's total is the same month budget as Plan and Home (debt repayment counts as spending)
  { const r = await page.evaluate(async () => { const plan = safePlan().bud; openBudgets(); await new Promise(r => setTimeout(r, 400));
      const shown = Number(document.getElementById('bTotal').textContent.replace(/[^0-9.]/g, '')); closeSheet();
      const sub = (c) => (S.data.subBudget || []).filter(x => x.cat === c).reduce((a, x) => a + (Number(x.amount) || 0), 0);
      const odd = S.data.budget.filter(b => sub(b.cat) > 0 && Math.abs(sub(b.cat) - b.amount) > .01).map(b => [b.cat, b.type, b.amount, sub(b.cat)]);
      return { plan, shown, odd }; });
    // and a category with subcategory budgets is exactly their sum (no "odd" ones)
    assert(Math.abs(r.plan - r.shown) < 1 && !r.odd.length, 'Budgets total = Plan; category budget = sum of its subcategories: ' + JSON.stringify(r)); }
  // every semantic token resolves (a typo or a self-reference makes a token silently empty)
  { const r = await page.evaluate(() => { const c = getComputedStyle(document.documentElement);
      const names = ['--brand-forest','--brand-sage','--brand-sage-soft','--surface-linen','--surface-oat','--fill-muted','--fill-subtle','--border-subtle','--text-primary','--text-secondary','--text-tertiary','--interactive-primary','--interactive-on-primary','--success','--warning','--error','--savings','--bar-track','--bar-spent','--surface-overlay','--surface-sheet'];
      return names.filter(n => !c.getPropertyValue(n).trim()); });
    assert(!r.length, 'tokens that resolve to nothing: ' + r.join(', ')); }
  // the brand: logo, app icon and every manifest icon load from v2/brand/ (one source, no old icons)
  { const r = await page.evaluate(async () => { const man = await (await fetch('manifest.json')).json();
      const urls = ['../brand/logo-light.svg', '../brand/logo-dark.svg', '../brand/app-icon-rounded.svg', '../brand/favicon.svg', ...man.icons.map(i => i.src)];
      const bad = []; for (const u of urls) { const x = await fetch(u); if (!x.ok) bad.push(u); }
      return { bad, old: man.icons.some(i => !/brand\//.test(i.src)), name: man.name }; });
    assert(!r.bad.length && !r.old && r.name === 'Budce', 'brand files: ' + JSON.stringify(r)); }
  // a category keeps its colour: the same in every chart and in every month (not by rank)
  { const r = await page.evaluate(() => { const a = catColor('Groceries'), b = catColor('Childcare'); const m0 = S.month; S.month = addMonths(S.month, -1); const a2 = catColor('Groceries'); S.month = m0;
      return { a, a2, b, custom: catColor('My own thing') === catColor('My own thing') }; });
    assert(r.a === r.a2 && r.a !== r.b && r.custom, 'stable category colours: ' + JSON.stringify(r)); }
  // Settings → Text size grows every text together; the edit sheet offers everything a swipe does
  { const r = await page.evaluate(async () => { const h = () => parseFloat(getComputedStyle(document.querySelector('.card h2')).fontSize);
      const a = h(); setTextSize('xl'); const b = h(); setTextSize(''); const c = h();
      const t = S.data.tx.find(x => x.type === 'expense'); openEdit(t.row, t.ts); await new Promise(x => setTimeout(x, 500));
      const oth = !!document.querySelector('#eOth') && !!document.querySelector('#eDel'); closeSheet(); return { a, b, c, oth }; });
    assert(r.b > r.a * 1.2 && r.c === r.a && r.oth, 'text size setting scales the type; edit sheet has the swipe actions: ' + JSON.stringify(r)); await page.waitForTimeout(400); }
  // the test app (…-dev.… address): reads the real data, but its own changes stay on that phone and never reach the database
  { const hid0 = await page.evaluate(() => window.V2.family().hid);
    const auth = await page.evaluate(() => localStorage.getItem('v2-auth'));
    const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const p2 = await ctx2.newPage();
    p2.on('dialog', d => d.accept()); p2.on('pageerror', e => console.log('P2ERR', String(e))); p2.on('console', m => { if (m.type() === 'error') console.log('P2CON', m.text().slice(0, 200)); });
    await p2.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ path: SB, contentType: 'text/javascript' }));
    await p2.route('https://jxkojfpbzsnjumavdvij.supabase.co/**', async r => { const u = r.request().url().replace('https://jxkojfpbzsnjumavdvij.supabase.co', 'http://localhost:8124'); if (/realtime|functions/.test(u)) return r.abort(); r.fulfill({ response: await r.fetch({ url: u }) }); });
    await p2.addInitScript((a) => { if (!localStorage.getItem('v2-auth')) { localStorage.setItem('v2-auth', a); localStorage.setItem('v2-welcomed', '1'); localStorage.setItem('v2-onboard', 'done'); } }, auth);
    await p2.goto('http://app-dev.localhost:8123/budget/v2/app/'); await p2.waitForSelector('#v-overview:not([hidden])', { timeout: 15000 });
    const call2 = (fn, ...args) => p2.evaluate(([fn, args]) => window.V2.call(fn, args), [fn, args]);
    const live0 = q(`select count(*) from transactions where household_id='${hid0}' and deleted_at is null`);
    for (let i = 0; i < 40 && !(await call2('apiData')).tx.length; i++) await p2.waitForTimeout(250);   // first open: the copy fills from the real data
    const d2 = await call2('apiData');
    const victim = (d2.tx || []).find(x => x.type === 'expense' || x.amount < 0) || (d2.tx || [])[0];
    await call2('apiDelete', victim.row);
    const after = q(`select count(*) from transactions where household_id='${hid0}' and deleted_at is null`);
    const gone = !(await call2('apiData')).tx.some(x => x.id === victim.id);
    await call('apiAdd', '7 test-from-real', '', '', 0, {});   // a change in the real app…
    await p2.reload(); await p2.waitForSelector('#v-overview:not([hidden])', { timeout: 15000 }); await p2.waitForTimeout(1500);
    const d3 = await call2('apiData');
    const r = { sandbox: await p2.evaluate(() => window.V2.SANDBOX), dbSame: after === live0, goneHere: gone, stillGoneAfterReload: !d3.tx.some(x => x.id === victim.id), realArrives: d3.tx.some(x => /test-from-real/.test(x.where || x.merchant || x.text || '')) || d3.tx.length >= Number(live0), tag: await p2.evaluate(() => (document.getElementById('sbxTag') || {}).textContent) };
    assert(r.sandbox && r.dbSame && r.goneHere && r.stillGoneAfterReload && r.realArrives && /TEST/.test(r.tag || ''), 'test app: deleting there never touches the real data, real changes still arrive: ' + JSON.stringify(r));
    await ctx2.close(); }
  const hid = await page.evaluate(() => window.V2.family().hid);
  await call('apiDeleteAccount', 'DELETE');
  const left = q(`select (select count(*) from households where id='${hid}')||'|'||(select count(*) from feedback where message like 'Love it%')||'|'||(select count(*) from feedback where kind='crash' and message like 'boom%')`);
  assert(left === '0|0|1', 'account deleted: family gone, feedback gone, anonymous crash report stays: ' + left);
  assert(!(await page.evaluate(() => localStorage.getItem('v2-db'))), 'phone copy cleared after deleting the account');
  assert(errors.length === 0, 'no errors in the page' + (errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''));
  await browser.close(); srv.close();
  console.log('\nAPP: all checks passed');
})().catch(async e => { console.error(e.message); process.exit(1); });
