const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const REPO = '/home/claude/budget';
const srv = http.createServer((q, s) => { const p = path.join(REPO, decodeURIComponent(q.url.split('?')[0]).replace(/^\/budget\//, '/').replace(/\/$/, '/index.html'));
  fs.readFile(p, (e, b) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': p.endsWith('.js') ? 'text/javascript' : 'text/html' }); s.end(b); }); }).listen(8132);
(async () => {
  const browser = await chromium.launch(); const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await ctx.route('https://cdn.jsdelivr.net/**', r => { const u = r.request().url();
    if (u.includes('leaflet')) { const f = '/tmp/node_modules/leaflet/dist/' + u.split('/dist/')[1]; return r.fulfill({ path: f, contentType: f.endsWith('.css') ? 'text/css' : 'text/javascript' }); }
    r.fulfill({ path: '/tmp/supabase.esm.js', contentType: 'text/javascript' }); });
  await ctx.route('https://*.basemaps.cartocdn.com/**', r => r.abort());
  await ctx.route('https://jxkojfpbzsnjumavdvij.supabase.co/**', async r => { if (/realtime|functions/.test(r.request().url())) return r.abort(); r.fulfill({ response: await r.fetch({ url: r.request().url().replace('https://jxkojfpbzsnjumavdvij.supabase.co', 'http://localhost:8124') }) }); });
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto('http://localhost:8132/budget/v2/app/'); await page.waitForSelector('#lIn');
  await page.fill('#lEmail', 'elmir@test.local'); await page.fill('#lPass', 'secret123'); await page.click('#lIn');
  await page.waitForSelector('#v-overview:not([hidden])', { timeout: 15000 }); await page.waitForTimeout(1200);
  await page.evaluate(() => { const P = [['Bravo', 40.3953, 49.8822, 'Groceries'], ['Araz', 40.4093, 49.8671, 'Groceries'], ['Coffee Moffie', 40.3777, 49.892, 'Cafes & restaurants'], ['28 Mall', 40.3797, 49.8495, 'Clothing & shoes'], ['Socar', 40.4211, 49.9001, 'Car']];
    S.data.tx.filter(t => t.type === 'expense').slice(0, 40).forEach((t, i) => { const p = P[i % P.length]; t.where = p[0]; t.cat = p[3]; t.lat = p[1] + (i % 3) * 0.0002; t.lng = p[2]; t.ts = new Date(2026, 11, 1 + (i % 4)).getTime(); }); });
  await page.click('.tab[data-v="trends"]'); await page.waitForTimeout(500);
  console.log('button:', await page.$eval('#mapBtnSub', e => e.textContent));
  await page.click('#mapBtn'); await page.waitForTimeout(1500); await page.screenshot({ path: '/tmp/map_places.png' });
  await page.click('#mapMode [data-mm="dots"]'); await page.waitForTimeout(600); await page.screenshot({ path: '/tmp/map_dots.png' });
  await page.click('#mapMode [data-mm="places"]'); await page.click('.mv-pin >> nth=0'); await page.waitForTimeout(500); await page.screenshot({ path: '/tmp/map_popup.png' });
  await page.click('#mapX'); console.log('closed', await page.evaluate(() => $('mapView').hidden), 'errors', errs);
  await browser.close(); srv.close();
})();
