-- 0021 · Receipt screenshots from the iPhone (Back Tap → screenshot → sent with the phone's key).
-- They wait here, visible only to the family, until the app on the phone reads them (text read on the phone, not here);
-- the app deletes them right after, and anything older than 7 days is deleted every night.
create table if not exists public.receipt_shots (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  person text,
  created_at timestamptz not null default now(),
  img text not null check (length(img) <= 8000000)
);
create index if not exists receipt_shots_household on public.receipt_shots(household_id, created_at);
alter table public.receipt_shots enable row level security;
create policy "family sees its waiting screenshots" on public.receipt_shots for select using (public.is_member(household_id));
create policy "family removes its waiting screenshots" on public.receipt_shots for delete using (public.is_member(household_id));
revoke all on public.receipt_shots from anon;

-- the only way in: a valid, not turned-off phone key (the same keys the shortcuts use)
create or replace function public.add_receipt_shot(p_key text, p_img text) returns json
language plpgsql security definer set search_path = public, extensions as $$
declare k record; n int;
begin
  select ik.household_id, m.person into k from ingest_keys ik join members m on m.household_id = ik.household_id and m.user_id = ik.user_id
    where ik.key_hash = encode(digest(coalesce(p_key, ''), 'sha256'), 'hex') and ik.revoked_at is null;
  if k.household_id is null then return json_build_object('ok', false, 'message', '❌ Not saved: this shortcut''s key is not valid · open the app → Family & shortcuts'); end if;
  if coalesce(length(p_img), 0) < 100 then return json_build_object('ok', false, 'message', '❌ Not saved: no picture arrived'); end if;
  select count(*) into n from receipt_shots where household_id = k.household_id;
  if n >= 30 then return json_build_object('ok', false, 'message', '❌ Not saved: 30 screenshots are already waiting · open the app to read them'); end if;
  update ingest_keys set last_used_at = now() where key_hash = encode(digest(p_key, 'sha256'), 'hex');
  insert into receipt_shots(household_id, person, img) values (k.household_id, k.person, p_img);
  return json_build_object('ok', true, 'message', '🧾 Screenshot saved · open the app to read the receipt');
end $$;
revoke all on function public.add_receipt_shot(text, text) from public;
grant execute on function public.add_receipt_shot(text, text) to anon, authenticated;

-- nothing waits for ever
create or replace function private.forget_old_shots() returns void language sql security definer set search_path = public as $$
  delete from public.receipt_shots where created_at < now() - interval '7 days';
$$;
select cron.schedule('forget-old-shots', '17 3 * * *', 'select private.forget_old_shots()');
