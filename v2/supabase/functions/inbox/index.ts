// POST https://<project>.supabase.co/functions/v1/inbox
// Body (JSON): { key, source, text?, amount?, merchant?, card?, note?, what?, where?, full? } — the same fields the shortcuts send today,
// with "key" (the phone's personal key from the app) instead of the shared secret.
import postgres from 'npm:postgres@3.4.5';
import { handleInbox, cbarRate } from '../_shared/inbox.js';

const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 3, idle_timeout: 20 });
const rates = new Map<string, number>();
const rate = async (cur: string, date: Date) => {
  const k = cur + date.toISOString().slice(0, 10);
  if (!rates.has(k)) rates.set(k, await cbarRate(cur, date));
  return rates.get(k)!;
};
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type, x-budget-key', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return json({ ok: true, service: 'budget inbox' });
  let body: Record<string, unknown> = {};
  try {
    const t = await req.text();
    body = t.trim().startsWith('{') ? JSON.parse(t) : Object.fromEntries(new URLSearchParams(t));
  } catch { return json({ ok: false, error: 'bad request', message: '❌ Not recorded: the shortcut sent something unreadable' }); }
  const hk = req.headers.get('x-budget-key');
  if (hk && !body.key) body.key = hk;
  try {
    return json(await handleInbox(sql, body, { rate }));
  } catch (e) {
    console.error(e);
    return json({ ok: false, error: String(e), message: '❌ Not recorded · server error, try again', notify: 'yes' });
  }
});
