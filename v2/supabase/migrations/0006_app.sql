-- What the app needs beyond the inbox: accounts (net worth), monthly net-worth history, family settings,
-- and live updates (a payment recorded by a shortcut appears in the open app at once).
alter table public.households add column if not exists settings jsonb not null default '{}'::jsonb;   -- e.g. pairs marked "not a duplicate"
drop policy if exists "owner renames" on public.households;
create policy "members update their family" on public.households for update using (public.is_member(id)) with check (public.is_member(id));

create table if not exists public.accounts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  kind text not null default 'Asset' check (kind in ('Asset', 'Debt')),
  amount numeric(14,2) not null default 0,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create table if not exists public.worth_months (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  month date not null,
  cards numeric(14,2), cash numeric(14,2), assets numeric(14,2), debts numeric(14,2), net numeric(14,2),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (household_id, month)
);
do $$ declare t text; begin
  foreach t in array array['accounts','worth_months'] loop
    execute format('create trigger touch before update on public.%I for each row execute function public.touch_updated_at()', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "family only" on public.%I for all using (public.is_member(household_id)) with check (public.is_member(household_id))', t);
    execute format('create index on public.%I(household_id, updated_at)', t);
  end loop;
end $$;
create index if not exists receipts_updated on public.receipts(household_id, updated_at);
create index if not exists categories_updated on public.categories(household_id, updated_at);

-- live updates (each person only receives rows of their own family: the same access rules apply)
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.transactions, public.skipped, public.receipts, public.receipt_items, public.cards;
  end if;
end $$;
