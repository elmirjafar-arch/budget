-- Fair split: a payment shared with others keeps your share; each other person's share becomes its own
-- "Paid for others › <person>" payment (they owe it), linked back to the original.
alter table public.transactions add column if not exists split_total numeric(12,2);   -- the amount the bank charged, before splitting
alter table public.transactions add column if not exists split_of uuid references public.transactions(id) on delete set null;
create index if not exists transactions_split_of on public.transactions(split_of) where split_of is not null;
