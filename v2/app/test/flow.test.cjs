const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const REPO = '/home/claude/budget';
const srv = http.createServer((q, s) => { const p = path.join(REPO, decodeURIComponent(q.url.split('?')[0]).replace(/^\/budget\//, '/').replace(/\/$/, '/index.html'));
  fs.readFile(p, (e, b) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : 'text/html' }); s.end(b); }); }).listen(8128);
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
  await ctx.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ path: '/tmp/supabase.esm.js', contentType: 'text/javascript' }));
  await ctx.route('https://jxkojfpbzsnjumavdvij.supabase.co/**', async r => { if (/realtime|functions/.test(r.request().url())) return r.abort(); r.fulfill({ response: await r.fetch({ url: r.request().url().replace('https://jxkojfpbzsnjumavdvij.supabase.co', 'http://localhost:8124') }) }); });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://localhost:8128/budget/v2/app/'); await page.waitForSelector('#lIn');
  await page.fill('#lEmail', 'elmir@test.local'); await page.fill('#lPass', 'secret123'); await page.click('#lIn');
  await page.waitForSelector('#v-overview:not([hidden])', { timeout: 15000 }); await page.waitForTimeout(1500);
  await page.evaluate(() => { S.month = new Date(2026, 10, 1); }); await page.click('.tab[data-v="trends"]'); await page.waitForTimeout(400);
  const card = await page.$('#flowCard'); await card.scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
  await card.screenshot({ path: '/tmp/flow_mid.png' }); await page.waitForTimeout(1500); await card.screenshot({ path: '/tmp/flow.png' });
  await page.click('#flowSvg rect[data-n="Groceries"]').catch(e => console.log('no groceries node')); await page.waitForTimeout(400); await card.screenshot({ path: '/tmp/flow_focus.png' });
  console.log('errors', errs);
  await browser.close(); srv.close();
})();
