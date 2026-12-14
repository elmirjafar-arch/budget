// TEMPORARY (test branch only): look at how the public e-kassa receipt site loads a receipt. Removed before going live.
export const config = { runtime: 'edge' };
export default async function handler(req) {
  const u = new URL(req.url), p = u.searchParams.get('p') || '', host = u.searchParams.get('h') || 'monitoring.e-kassa.gov.az';
  if (!/^[a-z0-9.-]*e-kassa\.gov\.az$/.test(host)) return new Response('host not allowed', { status: 400 });
  let r; try { r = await fetch('https://' + host + '/' + p.replace(/^\//, ''), { headers: { 'user-agent': 'Mozilla/5.0', accept: u.searchParams.get('a') || '*/*' } }); } catch (e) { return new Response('FETCH FAILED: ' + (e && (e.message + ' ' + (e.cause ? JSON.stringify(e.cause) + ' ' + e.cause : '')) || e)); }
  const t = await r.text();
  return new Response(`STATUS ${r.status} ${r.headers.get('content-type')}\n\n` + t.slice(0, +(u.searchParams.get('n') || 20000)), { headers: { 'content-type': 'text/plain; charset=utf-8' } });
}
