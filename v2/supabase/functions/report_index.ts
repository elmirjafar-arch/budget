// POST https://<project>.supabase.co/functions/v1/report  { kind: 'week' | 'month' }
// From the scheduler (header x-cron-key): every family with notifications on.
// From the app (the person's sign-in token, { test: true }): only that person's phones, as a preview.
import postgres from 'npm:postgres@3.4.5';
import webpush from 'npm:web-push@3.6.7';
import { reportData } from 'https://cdn.jsdelivr.net/gh/elmirjafar-arch/budget@COMMIT/v2/shared/report.js';
const sql = postgres(Deno.env.get('SUPABASE_DB_URL')!, { prepare: false, max: 2, idle_timeout: 20 });
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'content-type, authorization, apikey, x-cron-key', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
let keys: Record<string, string> | null = null;
async function secrets() {
  if (!keys) { keys = Object.fromEntries((await sql`select name, value from private.app_secrets`).map((r: any) => [r.name, r.value]));
    webpush.setVapidDetails('https://budceaz.vercel.app', keys.vapid_public, keys.vapid_private); }
  return keys;
}
async function userFrom(req: Request) {
  const auth = req.headers.get('authorization') || '';
  if (!/^bearer /i.test(auth)) return null;
  const r = await fetch(Deno.env.get('SUPABASE_URL') + '/auth/v1/user', { headers: { Authorization: auth, apikey: Deno.env.get('SUPABASE_ANON_KEY')! } });
  return r.ok ? (await r.json()).id as string : null;
}
Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  let body: any = {}; try { body = await req.json(); } catch { /* empty */ }
  const kind = body.kind === 'month' ? 'month' : 'week';
  try {
    const k = await secrets();
    let subs: any[];
    if (req.headers.get('x-cron-key') && req.headers.get('x-cron-key') === k.report_cron_key) {
      subs = await sql`select * from push_subscriptions where coalesce((prefs->>${kind})::boolean, true)`;
    } else {
      const uid = await userFrom(req); if (!uid) return json({ ok: false, error: 'not signed in' }, 401);
      subs = await sql`select * from push_subscriptions where user_id = ${uid}`;
      if (!subs.length) return json({ ok: false, error: 'Notifications are not on for this phone yet' });
    }
    const byHouse = new Map<string, any>(); let sent = 0, gone = 0;
    for (const s of subs) {
      if (!byHouse.has(s.household_id)) byHouse.set(s.household_id, await reportData(sql, s.household_id, kind));
      const r = byHouse.get(s.household_id);
      if (!body.test && !r.n) continue;   // nothing happened: stay quiet
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify({ title: (body.test ? '(Preview) ' : '') + r.title, body: r.body, url: r.url, tag: 'report-' + kind }), { TTL: 60 * 60 * 12 });
        sent++;
      } catch (e: any) {
        if (e && (e.statusCode === 404 || e.statusCode === 410)) { await sql`delete from push_subscriptions where id = ${s.id}`; gone++; }   // the phone turned them off
        else console.error('push failed', e && e.statusCode, e && e.body);
      }
    }
    return json({ ok: true, kind, sent, gone });
  } catch (e) { console.error(e); return json({ ok: false, error: String(e) }, 500); }
});
