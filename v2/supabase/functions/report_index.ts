// POST https://<project>.supabase.co/functions/v1/report  { kind: 'week' | 'month' | 'alerts' | 'morning' }
// alerts: a category reached 80% / 100% of its budget (each once a month). morning: safe to spend today. Family totals only, no names.
// From the scheduler (header x-cron-key): every family with notifications on.
// From the app (the person's sign-in token, { test: true }): only that person's phones, as a preview.
import postgres from 'npm:postgres@3.4.5';
import webpush from 'npm:web-push@3.6.7';
import { reportData, alertData, morningData } from 'https://cdn.jsdelivr.net/gh/elmirjafar-arch/budget@COMMIT/v2/shared/report.js';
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
  const kind = ['month', 'alerts', 'morning'].includes(body.kind) ? body.kind : 'week';
  const dflt = kind === 'morning' ? false : true;   // the morning note is opt-in
  try {
    const k = await secrets();
    let subs: any[];
    if (req.headers.get('x-cron-key') && req.headers.get('x-cron-key') === k.report_cron_key) {
      subs = await sql`select * from push_subscriptions where coalesce((prefs->>${kind})::boolean, ${dflt})`;
      if (kind === 'alerts') { const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Baku', hour: 'numeric', hourCycle: 'h23' }).format(new Date())); if (h < 8 || h >= 22) return json({ ok: true, kind, quiet: true }); }   // never at night
    } else {
      const uid = await userFrom(req); if (!uid) return json({ ok: false, error: 'not signed in' }, 401);
      subs = await sql`select * from push_subscriptions where user_id = ${uid}`;
      if (!subs.length) return json({ ok: false, error: 'Notifications are not on for this phone yet' });
    }
    const byHouse = new Map<string, any[]>(); let sent = 0, gone = 0;
    const msgsFor = async (hid: string) => {
      if (kind === 'week' || kind === 'month') { const r = await reportData(sql, hid, kind); return (body.test || r.n) ? [{ ...r, tag: 'report-' + kind }] : []; }   // nothing happened: stay quiet
      if (kind === 'morning') { const r = await morningData(sql, hid); return r ? [r] : []; }
      const list = await alertData(sql, hid, new Date(), 'Asia/Baku', !!body.test);
      if (!body.test) for (const a of list) for (const lv of a.levels) await sql`insert into budget_alerts(household_id, month, category_id, level) values (${hid}, date_trunc('month', (now() at time zone 'Asia/Baku'))::date, ${a.cat}, ${lv}) on conflict do nothing`;
      return list;
    };
    for (const s of subs) {
      if (!byHouse.has(s.household_id)) byHouse.set(s.household_id, await msgsFor(s.household_id));
      for (const r of byHouse.get(s.household_id)!) {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
            JSON.stringify({ title: (body.test ? '(Preview) ' : '') + r.title, body: r.body, url: r.url, tag: r.tag }), { TTL: 60 * 60 * 12 });
          sent++;
        } catch (e: any) {
          if (e && (e.statusCode === 404 || e.statusCode === 410)) { await sql`delete from push_subscriptions where id = ${s.id}`; gone++; break; }   // the phone turned them off
          else console.error('push failed', e && e.statusCode, e && e.body);
        }
      }
    }
    return json({ ok: true, kind, sent, gone });
  } catch (e) { console.error(e); return json({ ok: false, error: String(e) }, 500); }
});
