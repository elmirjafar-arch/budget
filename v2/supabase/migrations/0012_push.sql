-- Push notifications (weekly & monthly report): one row per phone that turned them on.
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  prefs jsonb not null default '{"week": true, "month": true}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger touch before update on public.push_subscriptions for each row execute function public.touch_updated_at();
alter table public.push_subscriptions enable row level security;
create policy "my phones" on public.push_subscriptions for all
  using (user_id = auth.uid() and public.is_member(household_id)) with check (user_id = auth.uid() and public.is_member(household_id));

-- Server-only settings (push signing key, the scheduler's key). Not in the "public" schema, so the app's API can't see it;
-- only the server functions, which connect to the database directly, read it.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table if not exists private.app_secrets (name text primary key, value text not null);
revoke all on private.app_secrets from public, anon, authenticated;
-- values are set once by hand (never in this repository):
--   insert into private.app_secrets values ('vapid_public', '…'), ('vapid_private', '…'), ('report_cron_key', '…');
-- and the schedule (Sunday 20:00 and the 1st at 09:00, Baku time) with pg_cron + pg_net calling the "report" function.
