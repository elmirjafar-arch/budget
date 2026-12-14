// iPhone Back Tap → screenshot of a receipt → here, with the phone's key. We keep it (only for that family) until the
// app on the phone reads it; nothing is read here. The key is checked by the database (add_receipt_shot).
//   POST /shot/   header x-budget-key: bk_…   body: the picture (JPEG or PNG), as the Shortcuts app sends a file
export const config = { runtime: 'edge' };
const SB = 'https://jxkojfpbzsnjumavdvij.supabase.co', ANON = 'sb_publishable_wamCJCI4xYWBU-Z6OWzhIQ_C2HwEdBi';   // public by design
// the answer is JSON {ok, message}: a shortcut shows it with "Get Value for message" (or the whole text)
const text = (s, status = 200) => new Response(JSON.stringify({ ok: status < 300 && !/^❌/.test(s), message: s }), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const b64 = (buf) => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };

export default async function handler(req) {
  if (req.method === 'GET') return text('Budget · receipt screenshots arrive here with POST.');
  if (req.method !== 'POST') return text('POST only', 405);
  const url = new URL(req.url), key = (req.headers.get('x-budget-key') || url.searchParams.get('key') || '').trim();
  if (!key) return text('❌ Not saved · the budget key is missing', 400);
  const type = (req.headers.get('content-type') || '').toLowerCase();
  let img = '';
  if (type.includes('json')) { const j = await req.json().catch(() => ({})); img = String(j.image || j.img || j.file || ''); }
  else if (type.includes('multipart/form-data')) { const f = await req.formData().catch(() => null); const v = f && [...f.values()].find(x => typeof x !== 'string'); if (v) img = `data:${v.type || 'image/jpeg'};base64,` + b64(await v.arrayBuffer()); }
  else { const buf = await req.arrayBuffer(); if (buf.byteLength) img = `data:${type.startsWith('image/') ? type.split(';')[0] : 'image/jpeg'};base64,` + b64(buf); }
  if (img && !img.startsWith('data:')) img = 'data:image/jpeg;base64,' + img;
  if (img.length > 7900000) return text('❌ Not saved · the picture is too big · add “Convert Image” to JPEG in the shortcut');
  try {
    const r = await fetch(SB + '/rest/v1/rpc/add_receipt_shot', { method: 'POST', headers: { apikey: ANON, authorization: 'Bearer ' + ANON, 'content-type': 'application/json' }, body: JSON.stringify({ p_key: key, p_img: img }) });
    const j = await r.json().catch(() => ({}));
    return text(j.message || (r.ok ? '🧾 Screenshot saved' : '❌ Not saved · try again in a moment'));
  } catch (e) { return text('❌ Not saved · no connection to the budget · try again'); }
}
