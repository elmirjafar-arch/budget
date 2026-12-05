const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const REPO = '/home/claude/budget';
const srv = http.createServer((q, s) => { const p = path.join(REPO, decodeURIComponent(q.url.split('?')[0]).replace(/^\/budget\//, '/').replace(/\/$/, '/index.html'));
  fs.readFile(p, (e, b) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : 'text/html' }); s.end(b); }); }).listen(8130);
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
  await ctx.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ path: '/tmp/supabase.esm.js', contentType: 'text/javascript' }));
  await ctx.route('https://jxkojfpbzsnjumavdvij.supabase.co/**', async r => { if (/realtime|functions/.test(r.request().url())) return r.abort(); r.fulfill({ response: await r.fetch({ url: r.request().url().replace('https://jxkojfpbzsnjumavdvij.supabase.co', 'http://localhost:8124') }) }); });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://localhost:8130/budget/v2/app/'); await page.waitForSelector('#lIn');
  await page.fill('#lEmail', 'elmir@test.local'); await page.fill('#lPass', 'secret123'); await page.click('#lIn');
  await page.waitForSelector('#v-overview:not([hidden])', { timeout: 15000 }); await page.waitForTimeout(1500);
  await page.evaluate(() => { const add = (mo, d, item, shop, price, qty, unit) => S.data.items.push({ ts: new Date(2026, mo, d).getTime(), shop, item, raw: item, qty, unit: unit || 'ədəd', price, total: +(price * qty).toFixed(2), group: 'Dairy' }); [[8,'Süd 1L','Bravo',1.9],[8,'Kərə yağı','Bravo',4.2],[8,'Yumurta 10','Araz',2.8],[8,'Alma','Bazar',1.5,2,'kq'],[8,'Çörək','Araz',.6]].forEach(x => add(x[0], 10, x[1], x[2], x[3], x[4] || 1, x[5])); [[10,'Süd 1L','Bravo',2.1],[10,'Kərə yağı','Bravo',5.4],[10,'Yumurta 10','Araz',2.6],[10,'Alma','Bazar',1.8,2,'kq'],[10,'Çörək','Araz',.6],[10,'Süd 1L','Araz',1.95],[10,'Kərə yağı','Araz',4.9]].forEach(x => add(x[0], 12, x[1], x[2], x[3], x[4] || 1, x[5])); S.pwMonth = null; }); await page.click('.tab[data-v="groceries"]'); await page.waitForTimeout(800);
  const card = await page.$('#pwCard'); await card.scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
  await card.screenshot({ path: '/tmp/pw_a.png' }); await page.waitForTimeout(1500); await card.screenshot({ path: '/tmp/pw.png' });
  await page.click('.tab[data-v="trends"]'); await page.waitForTimeout(800); const mini = await page.$('#pwMini'); console.log('mini hidden', await mini.evaluate(e => e.hidden)); if (!(await mini.evaluate(e => e.hidden))) { await mini.scrollIntoViewIfNeeded(); await mini.screenshot({ path: '/tmp/pw_mini.png' }); }
  console.log('errors', errs);
  await browser.close(); srv.close();
})();
