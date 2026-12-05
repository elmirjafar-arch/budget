-- Shared wishlist: things the family plans to buy; the app watches receipt prices and the month's room in the budget.
create table if not exists public.wishlist (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  price numeric(12,2),            -- about how much it costs
  target numeric(12,2),           -- buy when it's at or under this
  for_whom text,
  link text,
  notes text,
  added_by text,                  -- the person's name in the family
  bought_at timestamptz,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create trigger touch before update on public.wishlist for each row execute function public.touch_updated_at();
alter table public.wishlist enable row level security;
create policy "family only" on public.wishlist for all using (public.is_member(household_id)) with check (public.is_member(household_id));
create index on public.wishlist(household_id, updated_at);
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.wishlist;
  end if;
end $$;
