// Screenshot any screen of the app in the invented sample family (no account, no network needed).
//   node tools/shot.cjs --out /tmp/add.png --eval "openAdd()" [--lang az|ru|en] [--dark] [--w 390 --h 844]
//                       [--wait 900] [--scroll "#selector"] [--android] [--welcome]
// --welcome shows the first-run welcome screen instead of the sample family.
// Several screens at once: repeat --eval/--out pairs in order (each --out takes the shot after the --eval before it).
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..'), SB = path.resolve(__dirname, '../.cache/supabase.esm.js');
const a = process.argv.slice(2), opt = { lang: 'en', w: 390, h: 844, wait: 900, steps: [] };
for (let i = 0; i < a.length; i++) {
  const k = a[i].replace(/^--/, ''), v = a[i + 1];
  if (k === 'dark' || k === 'android' || k === 'welcome') opt[k] = true;
  else if (k === 'eval') { opt.steps.push({ eval: v }); i++; }
  else if (k === 'out') { opt.steps.push({ out: v }); i++; }
  else if (k === 'scroll') { opt.steps.push({ scroll: v }); i++; }
  else { opt[k] = /^\d+$/.test(v) ? Number(v) : v; i++; }
}
if (!opt.steps.some(s => s.out)) opt.steps.push({ out: '/tmp/shot.png' });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const srv = http.createServer((q, s) => {
  let p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html';
  fs.readFile(p, (e, b) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); s.end(b); });
}).listen(0, async () => {
  const port = srv.address().port, browser = await chromium.launch();
  const ctx = await browser.newContext({ ...(opt.android ? devices['Pixel 7'] : {}), viewport: { width: opt.w, height: opt.h }, deviceScaleFactor: 2, serviceWorkers: 'block', colorScheme: opt.dark ? 'dark' : 'light' });
  await ctx.addInitScript(([l, d]) => { localStorage.setItem('v2-lang', l); if (d) localStorage.setItem('theme', 'dark'); }, [opt.lang, !!opt.dark]);
  await ctx.route('https://cdn.jsdelivr.net/**', r => /supabase-js/.test(r.request().url()) && fs.existsSync(SB) ? r.fulfill({ path: SB, contentType: 'text/javascript' }) : r.abort());
  await ctx.route(/supabase\.co|openstreetmap|google\.com|duckduckgo/, r => r.abort());
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.goto(`http://localhost:${port}/v2/app/`); await page.waitForTimeout(1200);
  if (!opt.welcome) { await page.click('#wDemo'); await page.waitForSelector('#v-overview:not([hidden])', { timeout: 20000 }); await page.waitForTimeout(1500); }
  for (const s of opt.steps) {
    if (s.eval) { await page.evaluate(s.eval); await page.waitForTimeout(opt.wait); }
    if (s.scroll) { await page.evaluate((q) => { const e = document.querySelector(q); e && e.scrollIntoView({ block: 'center' }); }, s.scroll); await page.waitForTimeout(400); }
    if (s.out) { await page.screenshot({ path: s.out }); console.log('saved', s.out); }
  }
  if (errs.length) console.log('page errors:', errs);
  await browser.close(); srv.close();
});
