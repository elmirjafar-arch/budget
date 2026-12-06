-- Weekly report Sundays 20:00 Baku (16:00 UTC), monthly report the 1st at 09:00 Baku (05:00 UTC).
-- The scheduler's key is read from private.app_secrets when the job runs, so it is never in this file.
create extension if not exists pg_cron;
create or replace function private.send_report(p_kind text) returns bigint language sql security definer set search_path = public, private as $$
  select net.http_post('https://jxkojfpbzsnjumavdvij.supabase.co/functions/v1/report', jsonb_build_object('kind', p_kind), '{}'::jsonb,
    jsonb_build_object('Content-Type', 'application/json', 'x-cron-key', (select value from private.app_secrets where name = 'report_cron_key')), 60000);
$$;
revoke all on function private.send_report(text) from public, anon, authenticated;
select cron.schedule('weekly-report', '0 16 * * 0', $$select private.send_report('week')$$);
select cron.schedule('monthly-report', '0 5 1 * *', $$select private.send_report('month')$$);
