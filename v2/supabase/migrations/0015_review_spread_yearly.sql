-- L1 To review: automatic payments (bank texts, pushes, Apple Pay) wait until someone looks at them.
-- Everything already recorded counts as seen; the inbox sets reviewed = false on new automatic payments.
alter table public.transactions add column if not exists reviewed boolean not null default true;

-- L7 Spread a big payment: counted as 1/N in each of N months, starting with the month it was paid.
alter table public.transactions add column if not exists spread_months int check (spread_months is null or spread_months between 2 and 36);

-- L5 Yearly costs: how often they come (12 = yearly, 6 = twice a year, 3 = quarterly); goals.saved is what's put aside so far.
alter table public.goals add column if not exists every_months int not null default 12 check (every_months between 1 and 24);
alter table public.goals add column if not exists put_at timestamptz;   -- when money was last put aside for it

-- Spending as the reports count it: a spread payment becomes N equal parts, one per month (Baku calendar).
create or replace view public.spend_tx with (security_invoker = true) as
select t.id, t.household_id, t.category_id, t.subcategory_id, t.type, t.one_off, t.deleted_at, t.paid_by, t.merchant, t.what,
  case when t.spread_months > 1 then ((t.ts at time zone 'Asia/Baku') + make_interval(months => g.i)) at time zone 'Asia/Baku' else t.ts end as ts,
  case when t.spread_months > 1 then t.amount / t.spread_months else t.amount end as amount
from public.transactions t
cross join lateral generate_series(0, coalesce(t.spread_months, 1) - 1) as g(i);
