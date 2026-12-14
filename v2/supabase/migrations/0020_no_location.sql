-- 0020 · Location is not collected any more (Dec 2026).
-- Whatever sends a payment (an old shortcut, the app, anything), the database drops a location before it is stored.
-- Places saved before this change are left alone here; deleting them is a separate, explicit step.
create or replace function private.drop_place() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.lat is not null or new.lng is not null then
    if tg_op = 'INSERT' or old.lat is distinct from new.lat or old.lng is distinct from new.lng then
      new.lat := case when tg_op = 'UPDATE' then old.lat else null end;
      new.lng := case when tg_op = 'UPDATE' then old.lng else null end;
      if tg_op = 'INSERT' then new.lat := null; new.lng := null; end if;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists drop_place_if_off on public.transactions;
drop trigger if exists drop_place on public.transactions;
create trigger drop_place before insert or update of lat, lng on public.transactions
  for each row execute function private.drop_place();
