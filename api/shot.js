// iPhone Back Tap → screenshot of a receipt → here, with the phone's key.
// The picture is read right here (Azerbaijani text recognition, on Vercel in Frankfurt), the text goes to the inbox like any
// receipt (parts sent within 10 minutes are joined into one receipt and attached to the payment), and the picture is dropped.
// If it can't be read, it's kept for the family's app to read later (add_receipt_shot), as before.
//   POST /shot/   header x-budget-key: bk_…   body: the picture (JPEG or PNG), as the Shortcuts app sends a file
import Tesseract from 'tesseract.js';
import { createRequire } from 'module';
import path from 'path';
import { cleanOcr } from './_cleanocr.js';
const require = createRequire(import.meta.url);
const SB = 'https://jxkojfpbzsnjumavdvij.supabase.co', ANON = 'sb_publishable_wamCJCI4xYWBU-Z6OWzhIQ_C2HwEdBi';   // public by design
const LANG = path.join(path.dirname(require.resolve('@tesseract.js-data/aze/package.json')), '4.0.0_best_int');
// the answer is JSON {ok, message}: a shortcut shows it with "Get Value for message" (or the whole text)
const reply = (s, status = 200) => new Response(JSON.stringify({ ok: status < 300 && !/^❌/.test(s), message: s }), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

let worker = null;   // kept warm between requests on the same instance
async function read(buf) {
  if (!worker) worker = await Tesseract.createWorker('aze', 1, { langPath: LANG, cachePath: '/tmp/tess', gzip: true });
  const r = await worker.recognize(buf);
  return cleanOcr(r.data.text);
}
async function keep(key, buf, type) {   // could not read it here: keep it for the app, as before
  const img = `data:${type};base64,` + Buffer.from(buf).toString('base64');
  if (img.length > 7900000) return '❌ Not saved · the picture is too big · add “Convert Image” to JPEG in the shortcut';
  const r = await fetch(SB + '/rest/v1/rpc/add_receipt_shot', { method: 'POST', headers: { apikey: ANON, authorization: 'Bearer ' + ANON, 'content-type': 'application/json' }, body: JSON.stringify({ p_key: key, p_img: img }) });
  const j = await r.json().catch(() => ({}));
  return j.message || (r.ok ? '🧾 Screenshot saved · open the app to read it' : '❌ Not saved · try again in a moment');
}

export async function GET(req) {
  // ?check=1 reads a made-up sample receipt (api/_selftest.jpg) to prove reading works here · no family data involved
  if (new URL(req.url).searchParams.get('check')) { const fs = await import('fs'); const t0 = Date.now();
    const t = await read(fs.readFileSync(new URL('./_selftest.jpg', import.meta.url))).catch(e => 'ERR ' + e);
    return new Response(JSON.stringify({ ms: Date.now() - t0, chars: t.length, total: /C\S*mi:\s*15\.76/.test(t), region: process.env.VERCEL_REGION || '' }), { headers: { 'content-type': 'application/json' } }); }
  return reply('Budget · receipt screenshots arrive here with POST.');
}
export async function POST(req) {
  const url = new URL(req.url), key = (req.headers.get('x-budget-key') || url.searchParams.get('key') || '').trim();
  if (!key) return reply('❌ Not saved · the budget key is missing', 400);
  const ctype = (req.headers.get('content-type') || '').toLowerCase();
  let buf = null, type = 'image/jpeg';
  if (ctype.includes('json')) { const j = await req.json().catch(() => ({})); const s = String(j.image || j.img || j.file || ''); const m = s.match(/^data:([^;]+);base64,(.*)$/s); if (m) type = m[1]; buf = Buffer.from(m ? m[2] : s, 'base64'); }
  else if (ctype.includes('multipart/form-data')) { const f = await req.formData().catch(() => null); const v = f && [...f.values()].find(x => typeof x !== 'string'); if (v) { type = v.type || type; buf = Buffer.from(await v.arrayBuffer()); } }
  else { buf = Buffer.from(await req.arrayBuffer()); if (ctype.startsWith('image/')) type = ctype.split(';')[0]; }
  if (!buf || buf.length < 100) return reply('❌ Not saved: no picture arrived');
  let text = '';
  try { text = await read(buf); } catch (e) { console.error('read failed', e); }
  if (text.replace(/\s/g, '').length < 30) {
    try { return reply(await keep(key, buf, type)); } catch (e) { return reply('❌ Not saved · no connection to the budget · try again'); }
  }
  try {   // the text goes in as a receipt, exactly like a shared receipt page; the inbox joins parts and attaches it to the payment
    const r = await fetch(SB + '/functions/v1/inbox', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key, source: 'receipt', text }) });
    const j = await r.json().catch(() => ({}));
    return reply(j.message || (r.ok ? '🧾 Receipt read' : '❌ Not saved · try again in a moment'));
  } catch (e) {
    try { return reply(await keep(key, buf, type)); } catch (e2) { return reply('❌ Not saved · no connection to the budget · try again'); }
  }
}
