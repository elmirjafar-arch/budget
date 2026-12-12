// Shop logos for the app, fetched here so Google / DuckDuckGo never see the phone or who is looking.
//   /logo/g/<domain>  → Google's icon service     /logo/d/<domain> → DuckDuckGo's
export const config = { runtime: 'edge' };
export default async function handler(req) {
  const u = new URL(req.url), dom = (u.searchParams.get('d') || '').toLowerCase(), src = u.searchParams.get('s');
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(dom) || dom.length > 80) return new Response('', { status: 400 });
  const url = src === 'd' ? `https://icons.duckduckgo.com/ip3/${dom}.ico` : `https://www.google.com/s2/favicons?domain=${dom}&sz=128`;
  try {
    const r = await fetch(url, { redirect: 'follow', headers: { 'user-agent': 'Mozilla/5.0 (logo proxy)' } });
    const type = r.headers.get('content-type') || '';
    if (!r.ok || !/^image\//.test(type)) return new Response('', { status: 404, headers: { 'cache-control': 'public, s-maxage=86400' } });
    return new Response(r.body, { headers: { 'content-type': type, 'cache-control': 'public, max-age=604800, s-maxage=2592000', 'x-content-type-options': 'nosniff' } });
  } catch (e) { return new Response('', { status: 502 }); }
}
