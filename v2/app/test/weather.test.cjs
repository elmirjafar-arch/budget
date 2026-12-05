const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const REPO = '/home/claude/budget';
const srv = http.createServer((q, s) => { const p = path.join(REPO, decodeURIComponent(q.url.split('?')[0]).replace(/^\/budget\//, '/').replace(/\/$/, '/index.html'));
  fs.readFile(p, (e, b) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : 'text/html' }); s.end(b); }); }).listen(8133);
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, serviceWorkers: 'block' });
  await ctx.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ path: '/tmp/supabase.esm.js', contentType: 'text/javascript' }));
  await ctx.route('https://jxkojfpbzsnjumavdvij.supabase.co/**', async r => { if (/realtime|functions/.test(r.request().url())) return r.abort(); r.fulfill({ response: await r.fetch({ url: r.request().url().replace('https://jxkojfpbzsnjumavdvij.supabase.co', 'http://localhost:8124') }) }); });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://localhost:8133/budget/v2/app/'); await page.waitForSelector('#lIn');
  await page.fill('#lEmail', 'elmir@test.local'); await page.fill('#lPass', 'secret123'); await page.click('#lIn');
  await page.waitForSelector('#v-overview:not([hidden])', { timeout: 15000 }); await page.waitForTimeout(1500);
  await page.waitForTimeout(600);
  const card = await page.$('#wxCard'); await card.scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
  await card.screenshot({ path: '/tmp/wx_a.png' }); await page.waitForTimeout(1500); await card.screenshot({ path: '/tmp/wx.png' });
  console.log('hidden', await card.evaluate(e => e.hidden));
  console.log('errors', errs);
  await browser.close(); srv.close();
})();
