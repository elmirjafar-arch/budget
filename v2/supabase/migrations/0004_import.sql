-- Copying history over from the Google Sheet: each old row gets a stable id, so running the import twice adds nothing twice.
alter table public.transactions add column if not exists external_id text;
create unique index if not exists transactions_external on public.transactions(household_id, external_id) where external_id is not null;
alter table public.skipped add column if not exists external_id text;
create unique index if not exists skipped_external on public.skipped(household_id, external_id) where external_id is not null;
alter table public.goals add column if not exists kind text not null default 'Goal' check (kind in ('Goal', 'Yearly')),
  add column if not exists notes text;
create unique index if not exists goals_name on public.goals(household_id, name) where deleted_at is null;
