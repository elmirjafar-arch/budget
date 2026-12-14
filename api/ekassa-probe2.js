// TEMPORARY (test branch only): same probe on Node in Frankfurt, http or https. Removed before going live.
import https from 'node:https';
export const config = { regions: ['fra1'] };
export default function handler(req, res) {
  const u = new URL(req.url, 'http://x'), p = u.searchParams.get('p') || '';
  const r = https.get({ host: 'monitoring.e-kassa.gov.az', path: '/' + p.replace(/^\//, ''), rejectUnauthorized: u.searchParams.get('strict') === '1', headers: { 'user-agent': 'Mozilla/5.0', accept: '*/*' }, timeout: 15000 }, (rr) => {
    let b = ''; rr.on('data', (c) => { b += c; if (b.length > 40000) rr.destroy(); }); rr.on('close', () => { res.setHeader('content-type', 'text/plain; charset=utf-8'); res.end(`STATUS ${rr.statusCode} ${rr.headers['content-type']}\n\n` + b.slice(0, +(u.searchParams.get('n') || 20000))); });
  });
  r.on('error', (e) => { res.end('ERROR ' + e.code + ' ' + e.message); });
  r.on('timeout', () => { r.destroy(new Error('timeout')); });
}
