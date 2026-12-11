-- L9 Tags: #birthday, #car-repair, #guests — across categories, with their own totals
alter table public.transactions add column if not exists tags text[] not null default '{}';
create index if not exists transactions_tags_idx on public.transactions using gin (tags);

-- L10 Smarter rules: a rule can also add tags, mark one-off, and only match an amount range (e.g. Bolt over ₼30 → Travel)
-- L11 Categories that learn: rules the app made itself after two of your fixes are marked learned
alter table public.rules add column if not exists tags text[] not null default '{}';
alter table public.rules add column if not exists one_off boolean not null default false;
alter table public.rules add column if not exists min_amount numeric(12,2);
alter table public.rules add column if not exists max_amount numeric(12,2);
alter table public.rules add column if not exists learned boolean not null default false;

-- the same shop may now have a plain rule and amount-range rules ("bolt" → Transport, "bolt" over ₼30 → Travel)
alter table public.rules drop constraint if exists rules_household_id_keyword_key;
create unique index if not exists rules_keyword_range_uq on public.rules (household_id, keyword, coalesce(min_amount, -1), coalesce(max_amount, -1));
