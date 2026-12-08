-- Budget alerts: which levels (80 / 100 %) a category already got this month, so each is sent once.
create table if not exists public.budget_alerts (
  household_id uuid not null references public.households(id) on delete cascade,
  month date not null,
  category_id uuid not null references public.categories(id) on delete cascade,
  level int not null,
  sent_at timestamptz not null default now(),
  primary key (household_id, month, category_id, level)
);
alter table public.budget_alerts enable row level security;   -- server only: no policies, so the app's API sees nothing
-- every 30 minutes (the function stays quiet at night, 22:00–08:00 Baku), and the morning note at 08:30 Baku (04:30 UTC)
select cron.schedule('budget-alerts', '*/30 * * * *', $$select private.send_report('alerts')$$);
select cron.schedule('morning-note', '30 4 * * *', $$select private.send_report('morning')$$);
-- Categories already past 80 % / 100 % this month count as told, so turning this on doesn't send a burst of old news.
insert into public.budget_alerts(household_id, month, category_id, level)
select c.household_id, date_trunc('month', now() at time zone 'Asia/Baku')::date, c.id, lv.level
from public.categories c
join public.budgets b on b.category_id = c.id and b.deleted_at is null and b.subcategory_id is null and b.month is null and b.amount > 0
join lateral (select coalesce(sum(t.amount), 0) as v from public.transactions t where t.category_id = c.id and t.deleted_at is null and t.type = 'expense'
  and t.ts >= (date_trunc('month', now() at time zone 'Asia/Baku') at time zone 'Asia/Baku')) s on true
join lateral (values (80), (100)) lv(level) on s.v >= b.amount * lv.level / 100.0
where c.kind in ('Fixed', 'Flexible', 'Repayment')
on conflict do nothing;
