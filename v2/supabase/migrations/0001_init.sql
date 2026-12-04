-- Budget v2 — database structure
-- Every family ("household") sees only its own rows. The database enforces this itself (Row Level Security),
-- so even a bug in the app cannot read another family's data.
-- Every synced table has updated_at (set automatically) and deleted_at (soft delete), so phones can fetch
-- "what changed since my last sync" and keep a fast local copy.

create extension if not exists pgcrypto;

-- ---------- helpers ----------
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

-- ---------- families ----------
create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'My family',
  currency text not null default 'AZN',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member')),
  person text not null default 'Me',          -- how this person's payments are labelled ("Elmir", "Parvin")
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (household_id, user_id)
);
create index on public.members(user_id);

-- is the logged-in user part of this family? (used by every access rule)
create or replace function public.is_member(hid uuid) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (select 1 from public.members m where m.household_id = hid and m.user_id = auth.uid())
$$;
create or replace function public.is_owner(hid uuid) returns boolean
language sql stable security definer set search_path = public, extensions as $$
  select exists (select 1 from public.members m where m.household_id = hid and m.user_id = auth.uid() and m.role = 'owner')
$$;

create table public.invites (
  code text primary key,
  household_id uuid not null references public.households(id) on delete cascade,
  created_by uuid not null references auth.users(id),
  person text not null default 'Member',
  expires_at timestamptz not null default now() + interval '7 days',
  used_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);

-- personal keys for shortcuts: only a hash is stored; the key itself is shown once
create table public.ingest_keys (
  id uuid primary key default gen_random_uuid(),
  key_hash text not null unique,
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null default 'iPhone',
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

-- ---------- categories, budgets, rules ----------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null,
  kind text not null default 'Flexible' check (kind in ('Fixed', 'Flexible', 'Saving', 'Repayment', 'Reimbursable', 'Transfer')),
  icon text, color text,
  sort int not null default 0,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (household_id, name)
);
create table public.subcategories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  name text not null,
  sort int not null default 0,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (category_id, name)
);
-- a monthly budget for a category, or for one subcategory inside it (month null = every month)
create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  subcategory_id uuid references public.subcategories(id) on delete cascade,
  month date,
  amount numeric(12,2) not null check (amount >= 0),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index budgets_one on public.budgets(category_id, coalesce(subcategory_id, '00000000-0000-0000-0000-000000000000'::uuid), coalesce(month, '1900-01-01'::date)) where deleted_at is null;

-- "this shop / word → this category" (the family's own rules sit on top of the defaults)
create table public.rules (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  keyword text not null,
  category_id uuid not null references public.categories(id) on delete cascade,
  subcategory_id uuid references public.subcategories(id) on delete set null,
  display_name text,
  mine boolean not null default true,            -- made by the family
  sort bigint not null default 0,                 -- tried in this order, first match wins (a rule learned from a fix goes first)
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (household_id, keyword)
);

create table public.cards (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  last4 text not null,
  label text,
  person text,                                   -- whose card: payments on it are marked "paid by" this person
  balance numeric(12,2), balance_at timestamptz,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (household_id, last4)
);

-- ---------- payments ----------
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  ts timestamptz not null default now(),
  amount numeric(12,2) not null,                 -- in the family currency (AZN)
  orig_amount numeric(12,2), orig_currency text, -- when paid in another currency
  type text not null default 'expense' check (type in ('expense', 'income', 'transfer')),
  merchant text, what text, note text,
  category_id uuid references public.categories(id) on delete set null,
  subcategory_id uuid references public.subcategories(id) on delete set null,
  category_set_by text not null default 'rule' check (category_set_by in ('rule', 'person')),
  card text, source text,                        -- applepay / push / sms / cash / manual / import
  paid_by text,                                  -- person label
  for_whom text,
  one_off boolean not null default false,
  raw text,
  created_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index on public.transactions(household_id, ts desc);
create index on public.transactions(household_id, updated_at);

-- messages that weren't payments (adverts, codes…) — kept for Review, never shown as spending
create table public.skipped (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  ts timestamptz not null default now(),
  source text, text text, reason text,
  status text not null default 'new' check (status in ('new', 'dismissed', 'recorded')),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index on public.skipped(household_id, updated_at);

-- ---------- receipts and grocery items ----------
create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  ts timestamptz not null,
  shop text, number text, total numeric(12,2),
  transaction_id uuid references public.transactions(id) on delete set null,
  raw_text text,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index receipts_once on public.receipts(household_id, number, total) where number is not null and deleted_at is null;
create table public.receipt_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  receipt_id uuid not null references public.receipts(id) on delete cascade,
  name text not null, raw text,
  qty numeric(12,3) not null default 1, unit text not null default 'ədəd',
  price numeric(12,2), total numeric(12,2) not null,
  item_type text,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index on public.receipt_items(household_id, updated_at);
create table public.item_type_rules (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  keyword text not null, item_type text not null,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (household_id, keyword)
);

-- ---------- plans ----------
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null, target numeric(12,2), saved numeric(12,2) not null default 0, due date,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- ---------- defaults every new family starts with (read-only for everyone) ----------
create table public.default_categories (name text primary key, kind text not null, amount numeric(12,2) not null default 0, icon text, color text, sort int not null);
create table public.default_subcategories (category text not null references public.default_categories(name) on delete cascade, name text not null, sort int not null default 0, amount numeric(12,2), primary key (category, name));
create table public.default_rules (keyword text primary key, category text not null, subcategory text not null, display_name text, sort int not null default 0);

-- ---------- updated_at on every change ----------
do $$ declare t text; begin
  foreach t in array array['households','members','categories','subcategories','budgets','rules','cards','transactions','skipped','receipts','receipt_items','item_type_rules','goals'] loop
    execute format('create trigger touch before update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- ---------- access rules ----------
alter table public.households enable row level security;
alter table public.members enable row level security;
alter table public.invites enable row level security;
alter table public.ingest_keys enable row level security;
alter table public.default_categories enable row level security;
alter table public.default_subcategories enable row level security;
alter table public.default_rules enable row level security;

create policy "see my families" on public.households for select using (public.is_member(id));
create policy "owner renames" on public.households for update using (public.is_owner(id));
create policy "see my family's members" on public.members for select using (public.is_member(household_id));
create policy "owner manages members" on public.members for update using (public.is_owner(household_id));
create policy "owner removes members, anyone leaves" on public.members for delete using (public.is_owner(household_id) or user_id = auth.uid());
create policy "owner sees invites" on public.invites for select using (public.is_owner(household_id));
create policy "my keys" on public.ingest_keys for select using (user_id = auth.uid());
create policy "revoke my keys" on public.ingest_keys for update using (user_id = auth.uid());
create policy "defaults readable" on public.default_categories for select using (true);
create policy "defaults readable" on public.default_subcategories for select using (true);
create policy "defaults readable" on public.default_rules for select using (true);

-- the family's own data: read and write only inside your family
do $$ declare t text; begin
  foreach t in array array['categories','subcategories','budgets','rules','cards','transactions','skipped','receipts','receipt_items','item_type_rules','goals'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "family only" on public.%I for all using (public.is_member(household_id)) with check (public.is_member(household_id))', t);
  end loop;
end $$;

-- ---------- actions the app calls (they check who is asking themselves) ----------

-- a new family for the logged-in user, filled with the default categories, budgets and shop rules
create or replace function public.create_household(p_name text default 'My family', p_person text default 'Me')
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare hid uuid; begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  insert into households(name) values (coalesce(nullif(p_name, ''), 'My family')) returning id into hid;
  insert into members(household_id, user_id, role, person) values (hid, auth.uid(), 'owner', coalesce(nullif(p_person, ''), 'Me'));
  insert into categories(household_id, name, kind, icon, color, sort)
    select hid, name, kind, icon, color, sort from default_categories;
  insert into subcategories(household_id, category_id, name, sort)
    select hid, c.id, d.name, d.sort from default_subcategories d join categories c on c.household_id = hid and c.name = d.category;
  insert into budgets(household_id, category_id, amount)
    select hid, c.id, d.amount from default_categories d join categories c on c.household_id = hid and c.name = d.name where d.amount > 0;
  insert into budgets(household_id, category_id, subcategory_id, amount)
    select hid, c.id, s.id, d.amount from default_subcategories d
      join categories c on c.household_id = hid and c.name = d.category
      join subcategories s on s.category_id = c.id and s.name = d.name where d.amount > 0;
  insert into rules(household_id, keyword, category_id, subcategory_id, display_name, mine, sort)
    select hid, r.keyword, c.id, s.id, r.display_name, false, r.sort from default_rules r
      join categories c on c.household_id = hid and c.name = r.category
      left join subcategories s on s.category_id = c.id and s.name = r.subcategory;
  return hid;
end $$;

-- invite someone into your family: returns a short code they type in the app
create or replace function public.create_invite(p_household uuid, p_person text default 'Member')
returns text language plpgsql security definer set search_path = public, extensions as $$
declare c text; begin
  if not is_owner(p_household) then raise exception 'only the family owner can invite'; end if;
  c := upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8));
  insert into invites(code, household_id, created_by, person) values (c, p_household, auth.uid(), coalesce(nullif(p_person, ''), 'Member'));
  return c;
end $$;

create or replace function public.join_household(p_code text)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare i invites; begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into i from invites where code = upper(trim(p_code)) and used_by is null and expires_at > now();
  if not found then raise exception 'this invite code is not valid any more'; end if;
  insert into members(household_id, user_id, role, person) values (i.household_id, auth.uid(), 'member', i.person)
    on conflict (household_id, user_id) do nothing;
  update invites set used_by = auth.uid() where code = i.code;
  return i.household_id;
end $$;

-- a personal key for the shortcuts on one phone; returned once, only its hash is kept
create or replace function public.new_ingest_key(p_household uuid, p_label text default 'iPhone')
returns text language plpgsql security definer set search_path = public, extensions as $$
declare k text; begin
  if not is_member(p_household) then raise exception 'not a member of this family'; end if;
  k := 'bk_' || encode(gen_random_bytes(24), 'hex');
  insert into ingest_keys(key_hash, household_id, user_id, label) values (encode(digest(k, 'sha256'), 'hex'), p_household, auth.uid(), coalesce(nullif(p_label, ''), 'iPhone'));
  return k;
end $$;

-- only signed-in users may call these; the inbox server function uses its own service key
revoke all on function public.create_household(text, text), public.create_invite(uuid, text), public.join_household(text), public.new_ingest_key(uuid, text) from public, anon;
grant execute on function public.create_household(text, text), public.create_invite(uuid, text), public.join_household(text), public.new_ingest_key(uuid, text) to authenticated;

-- a row may only point at categories of its own family (stops mixing families through a copied id)
create or replace function public.same_family() returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare j jsonb := to_jsonb(new); c uuid := (j->>'category_id')::uuid; s uuid := (j->>'subcategory_id')::uuid;
begin
  if c is not null and not exists (select 1 from categories where id = c and household_id = new.household_id) then
    raise exception 'category belongs to another family'; end if;
  if s is not null and not exists (select 1 from subcategories where id = s and household_id = new.household_id) then
    raise exception 'subcategory belongs to another family'; end if;
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['subcategories','budgets','rules','transactions'] loop
    execute format('create trigger same_family before insert or update on public.%I for each row execute function public.same_family()', t);
  end loop;
end $$;
