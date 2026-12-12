-- E5: delete my account (Apple 5.1.1(v), Google Play account deletion) · E8: feedback and anonymous crash reports
-- · hardening: functions that need a signed-in person are not callable by the public (anon) role.

-- ---------- delete my account ----------
-- Deletes the signed-in person's sign-in and everything only they could see:
--   · a family where they are the only member is deleted entirely, with all its data;
--   · in a shared family their membership, phone keys and notifications are removed, the family's shared
--     payments stay with the others (their name stays on payments they added; who-created link is cleared);
--     if they owned it, the longest-standing other member becomes owner.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid(); h record; others int; heir uuid;
begin
  if uid is null then raise exception 'not signed in'; end if;
  for h in select household_id, role from members where user_id = uid loop
    select count(*) into others from members where household_id = h.household_id and user_id <> uid;
    if others = 0 then
      delete from households where id = h.household_id;            -- everything cascades
    else
      if h.role = 'owner' then
        select user_id into heir from members where household_id = h.household_id and user_id <> uid order by created_at limit 1;
        update members set role = 'owner', updated_at = now() where household_id = h.household_id and user_id = heir;
      end if;
      update transactions set created_by = null where household_id = h.household_id and created_by = uid;
    end if;
  end loop;
  update transactions set created_by = null where created_by = uid;
  update invites set used_by = null where used_by = uid;
  delete from invites where created_by = uid;
  delete from feedback where user_id = uid;
  delete from auth.users where id = uid;                             -- members, keys, push subscriptions cascade
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- ---------- feedback and crash reports ----------
-- Write-only for the app: nobody can read them back through the app's API (no select policy);
-- the developer reads them in the Supabase dashboard. Crash reports carry no user or family id.
create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('feedback', 'crash')),
  message text not null check (char_length(message) between 1 and 4000),
  context jsonb not null default '{}'::jsonb check (pg_column_size(context) < 4000),
  user_id uuid references auth.users(id) on delete cascade,
  email text check (email is null or char_length(email) < 200),
  check (kind = 'feedback' or (user_id is null and email is null))
);
alter table public.feedback enable row level security;
create policy "send feedback as myself" on public.feedback for insert to authenticated
  with check (kind = 'feedback' and user_id = auth.uid());
create policy "send anonymous crash reports" on public.feedback for insert to anon, authenticated
  with check (kind = 'crash' and user_id is null and email is null);
revoke all on public.feedback from anon, authenticated;
grant insert on public.feedback to anon, authenticated;

-- ---------- hardening ----------
revoke execute on function public.delete_household_data(uuid) from anon;
revoke execute on function public.create_household(text, text) from anon;
revoke execute on function public.create_invite(uuid, text) from anon;
revoke execute on function public.join_household(text) from anon;
revoke execute on function public.new_ingest_key(uuid, text) from anon;
