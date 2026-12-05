// Budget — home-screen widget for the free Scriptable app (iPhone).
// Setup: Scriptable → + → paste this → name it "Budget". Long-press the home screen → + → Scriptable → pick a size →
// tap the widget → Script: Budget · Parameter: your phone key (Budget app → Family & shortcuts → Set up shortcuts).
const API = 'https://jxkojfpbzsnjumavdvij.supabase.co/functions/v1/widget';
const APP = 'https://budceaz.vercel.app/v2/app/';
const key = String(args.widgetParameter || '').trim();
const fm = FileManager.local(), cacheFile = fm.joinPath(fm.cacheDirectory(), 'budget-widget.json');

async function load() {
  try {
    const r = new Request(API); r.method = 'POST'; r.headers = { 'Content-Type': 'application/json' }; r.body = JSON.stringify({ key }); r.timeoutInterval = 12;
    const d = await r.loadJSON();
    if (d && d.ok) fm.writeString(cacheFile, JSON.stringify(d));
    return d;
  } catch (e) {
    return fm.fileExists(cacheFile) ? Object.assign(JSON.parse(fm.readString(cacheFile)), { stale: true }) : { ok: false, error: 'offline' };
  }
}
const money = (v) => (v < 0 ? '−' : '') + '₼' + Math.round(Math.abs(v)).toLocaleString('en-US');
const dark = Device.isUsingDarkAppearance();
const C = { bg1: dark ? '#1c1c1e' : '#ffffff', bg2: dark ? '#2c2c2e' : '#f2f2f7', text: dark ? '#ffffff' : '#000000', sub: dark ? '#98989f' : '#6e6e73',
  good: '#30d158', warn: '#ff9f0a', bad: '#ff3b30', track: dark ? '#3a3a3c' : '#e5e5ea', accent: '#0a84ff' };

// a ring as an image (Scriptable has no arc drawing, so it's made of many small dots)
function ring(pct, color, size = 120, width = 13) {
  const dc = new DrawContext(); dc.size = new Size(size, size); dc.opaque = false; dc.respectScreenScale = true;
  const r = (size - width) / 2, cx = size / 2, cy = size / 2, N = 160;
  const dot = (i, col) => { const a = -Math.PI / 2 + (i / N) * Math.PI * 2; dc.setFillColor(new Color(col)); dc.fillEllipse(new Rect(cx + r * Math.cos(a) - width / 2, cy + r * Math.sin(a) - width / 2, width, width)); };
  for (let i = 0; i < N; i++) dot(i, C.track);
  const n = Math.round(Math.min(1, pct) * N); for (let i = 0; i < n; i++) dot(i, color);
  return dc.getImage();
}
function text(stack, s, size, color, weight) {
  const t = stack.addText(s); t.font = weight === 'bold' ? Font.boldRoundedSystemFont(size) : weight === 'semi' ? Font.semiboldSystemFont(size) : Font.systemFont(size);
  t.textColor = new Color(color); t.minimumScaleFactor = 0.6; t.lineLimit = 1; return t;
}

const d = await load();
const w = new ListWidget(); w.url = APP; w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
const g = new LinearGradient(); g.colors = [new Color(C.bg1), new Color(C.bg2)]; g.locations = [0, 1]; w.backgroundGradient = g;
w.setPadding(14, 14, 14, 14);
const family = config.widgetFamily || 'medium';

if (!d.ok) {
  text(w, 'Budget', 15, C.sub, 'semi'); w.addSpacer(6);
  text(w, !key ? 'Add your phone key as the widget Parameter' : d.error === 'key not valid' ? 'This key is turned off — make a new one in the app' : 'Can’t reach the budget right now', 14, C.text);
} else {
  const pct = d.budget ? d.spent / d.budget : 0, behind = d.monthPct !== null && d.monthPct > d.dayPct + 0.05;
  const col = !d.budget ? C.accent : d.left < 0 ? C.bad : behind ? C.warn : C.good;
  if (family === 'small' || family === 'accessoryCircular') {
    const top = w.addStack(); top.centerAlignContent();
    text(top, 'Left to spend', 12, C.sub, 'semi'); top.addSpacer();
    const im = top.addImage(ring(pct, col, 60, 9)); im.imageSize = new Size(26, 26);
    w.addSpacer(4);
    text(w, d.budget ? money(d.left) : money(d.spent), 30, d.left < 0 ? C.bad : C.text, 'bold');
    w.addSpacer();
    text(w, `${money(d.today)} today`, 13, C.text, 'semi');
    if (d.safePerDay !== null) text(w, `${money(d.safePerDay)}/day is safe`, 12, C.sub);
  } else {
    const row = w.addStack(); row.centerAlignContent();
    const left = row.addStack(); left.layoutVertically();
    text(left, 'Left to spend', 13, C.sub, 'semi');
    text(left, d.budget ? money(d.left) : money(d.spent), 34, d.left < 0 ? C.bad : C.text, 'bold');
    text(left, `${money(d.spent)} of ${money(d.budget)}`, 12, C.sub);
    row.addSpacer();
    const im = row.addImage(ring(pct, col)); im.imageSize = new Size(70, 70);
    w.addSpacer(10);
    const b = w.addStack(); b.spacing = 14;
    const c1 = b.addStack(); c1.layoutVertically(); text(c1, 'Today', 11, C.sub, 'semi'); text(c1, money(d.today), 15, C.text, 'semi');
    if (d.safePerDay !== null) { const c2 = b.addStack(); c2.layoutVertically(); text(c2, 'Safe / day', 11, C.sub, 'semi'); text(c2, money(d.safePerDay), 15, C.text, 'semi'); }
    if (d.last) { const c3 = b.addStack(); c3.layoutVertically(); text(c3, 'Last', 11, C.sub, 'semi'); text(c3, `${money(d.last.amount)} · ${d.last.name}`, 15, C.text, 'semi'); }
  }
  if (d.stale) { w.addSpacer(2); text(w, 'offline · last saved', 9, C.sub); }
}
if (config.runsInWidget) Script.setWidget(w); else await w.presentMedium();
Script.complete();
