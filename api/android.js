// Android: MacroDroid (or Tasker) sends each bank notification here as plain text, with the phone's key in a header.
// We pass it on to the app's inbox exactly like the iPhone shortcuts do, and answer with the inbox's message.
//   POST /android/   header x-budget-key: bk_…   body: the notification title and text
// One-time codes and passwords are never passed on: they don't belong in a budget.
export const config = { runtime: 'edge' };
const INBOX = 'https://jxkojfpbzsnjumavdvij.supabase.co/functions/v1/inbox';
const CODE = /(\botp\b|one[- ]time|\bkod|\bcode\b|код|şifr|\bsifr|\bparol|пароль|password|3-?d ?secure)/i;
const text = (s, status = 200) => new Response(s, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

export function cleanNotification(raw) {
  let t = String(raw || '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{2,}/g, '\n').trim().slice(0, 1500);
  // MacroDroid leaves magic text it could not fill in brackets, e.g. "[not_title]": drop those
  t = t.replace(/\[(not_[a-z_]+|notification[a-z_]*)\]/gi, '').trim();
  return t;
}
export function isCode(t) { return CODE.test(t) && !/(-|\+)\s?\d+[.,]\d{2}\s?(azn|₼|usd|eur|rub|try|gel)/i.test(t); }

export default async function handler(req) {
  if (req.method === 'GET') return text('Budget · notification bridge is working (Android and iPhone). Send notifications here with POST.');
  if (req.method !== 'POST') return text('POST only', 405);
  const url = new URL(req.url);
  let body = await req.text(), key = req.headers.get('x-budget-key') || url.searchParams.get('key') || '';
  if (body.trim().startsWith('{')) { try { const j = JSON.parse(body); key = key || j.key || ''; body = [j.title, j.text].filter(Boolean).join('\n'); } catch (e) {} }
  const t = cleanNotification(body);
  if (!key) return text('❌ Not recorded · the budget key is missing (header x-budget-key)', 400);
  if (!t) return text('⏭ Nothing to record · the notification was empty');
  if (isCode(t)) return text('⏭ Not sent · looks like a one-time code');
  try {
    const r = await fetch(INBOX, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: key.trim(), source: 'push', text: t, device: url.searchParams.get('from') === 'iphone' ? 'iphone' : 'android' }) });
    const j = await r.json().catch(() => ({}));
    return text(j.message || (j.ok ? '✓ Sent' : '❌ Not recorded'), j.ok === false && /key/i.test(j.error || '') ? 401 : 200);
  } catch (e) { return text('❌ Not recorded · the budget server did not answer, try again', 502); }
}
