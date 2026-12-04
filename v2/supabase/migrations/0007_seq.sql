-- A short number per payment (the app's screens refer to payments by number, as they did with sheet rows).
alter table public.transactions add column if not exists seq bigint generated always as identity;
create unique index if not exists transactions_seq on public.transactions(seq);
