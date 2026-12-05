const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const REPO = process.env.REPO; let marker = 'VERSION-A';
const srv = http.createServer((q, s) => {
  const p = path.join(REPO, decodeURIComponent(q.url.split('?')[0]).replace(/^\/budget\//, '/').replace(/\/$/, '/index.html'));
  fs.readFile(p, (e, b) => { if (e) { s.writeHead(404); return s.end(); }
    let body = b; if (p.endsWith('v2/app/index.html')) body = Buffer.from(b.toString().replace('<title>Budget</title>', '<title>Budget</title><meta name="marker" content="' + marker + '">'));
    s.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : p.endsWith('.html') ? 'text/html' : 'application/octet-stream' }); s.end(body); });
}).listen(8125);
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext();
  await ctx.route('https://cdn.jsdelivr.net/**', r => r.fulfill({ path: process.env.SB, contentType: 'text/javascript' }));
  await ctx.route('https://jxkojfpbzsnjumavdvij.supabase.co/**', r => r.abort());
  const page = await ctx.newPage(); page.on('console', m => console.log('PAGE:', m.text())); ctx.on('serviceworker', w => console.log('SW started'));
  const mk = () => page.$eval('meta[name=marker]', m => m.content).catch(() => 'none');
  await page.goto('http://localhost:8125/budget/v2/app/'); await page.waitForTimeout(2500);
  await page.reload(); await page.waitForTimeout(1500);
  console.log('controlled by SW:', await page.evaluate(() => !!navigator.serviceWorker.controller), 'shows', await mk());
  marker = 'VERSION-B'; await page.evaluate(() => navigator.serviceWorker.addEventListener('message', e => console.log('msg', JSON.stringify(e.data))));                       // publish a new version
  await page.reload(); await page.waitForTimeout(4000);  // opens old copy instantly, finds new one, reloads itself
  console.log('cache now:', await page.evaluate(async () => { const ks = await caches.keys(); const c = await caches.open(ks[ks.length-1]); const r = await c.match('/budget/v2/app/index.html'); const t = r ? await r.text() : 'none'; return ks.join(',') + ' ' + (t.match(/VERSION-\w/)||['?'])[0]; }));
  console.log('after publish, without re-adding to home screen:', await mk());
  await browser.close(); srv.close();
})();
