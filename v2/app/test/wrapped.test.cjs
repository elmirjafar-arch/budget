const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const REPO = '/home/claude/budget';
const srv = http.createServer((q, s) => { const p = path.join(REPO, decodeURIComponent(q.url.split('?')[0]).replace(/^\/budget\//, '/').replace(/\/$/, '/index.html'));
  fs.readFile(p, (e, b) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : 'text/html' }); s.end(b); }); }).listen(8131);
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, serviceWorkers: 'block', acceptDownloads: true });
  await ctx.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ path: '/tmp/supabase.esm.js', contentType: 'text/javascript' }));
  await ctx.route('https://jxkojfpbzsnjumavdvij.supabase.co/**', async r => { if (/realtime|functions/.test(r.request().url())) return r.abort(); r.fulfill({ response: await r.fetch({ url: r.request().url().replace('https://jxkojfpbzsnjumavdvij.supabase.co', 'http://localhost:8124') }) }); });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://localhost:8131/budget/v2/app/'); await page.waitForSelector('#lIn');
  await page.fill('#lEmail', 'elmir@test.local'); await page.fill('#lPass', 'secret123'); await page.click('#lIn');
  await page.waitForSelector('#v-overview:not([hidden])', { timeout: 15000 }); await page.waitForTimeout(1200);
  await page.evaluate(() => openWrapped(new Date(2026, 10, 1)));
  const n = await page.evaluate(() => WR.slides.length); console.log('slides', n);
  for (let i = 0; i < n; i++) { await page.evaluate((i) => wrShow(i), i); await page.waitForTimeout(1300); await page.screenshot({ path: `/tmp/wr_${i}.png` }); }
  const dl = page.waitForEvent('download', { timeout: 5000 }).catch(() => null); await page.click('#wrShare'); const d = await dl; if (d) { await d.saveAs('/tmp/wr_share.png'); console.log('share image saved'); }
  await page.mouse.click(350, 400); console.log('closed after last', await page.evaluate(() => $('wrap').hidden));
  console.log('errors', errs); await browser.close(); srv.close();
})();
