// POST https://<project>.supabase.co/functions/v1/widget  { key }  →  numbers for the home-screen widget (read only)
import postgres from 'npm:postgres@3.4.5';
import { widgetData } from 'https://cdn.jsdelivr.net/gh/elmirjafar-arch/budget@COMMIT/v2/shared/widget.js';
const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 2, idle_timeout: 20 });
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type, x-budget-key', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  let key = req.headers.get('x-budget-key') || new URL(req.url).searchParams.get('key') || '';
  if (!key && req.method === 'POST') { try { key = (await req.json()).key || ''; } catch { /* empty */ } }
  let out; try { out = await widgetData(sql, key); } catch (e) { console.error(e); out = { ok: false, error: 'server error' }; }
  return new Response(JSON.stringify(out), { headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
});
