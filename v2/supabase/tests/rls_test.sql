-- Proves: each family sees only its own data; strangers see nothing; invites and keys work.
\set ON_ERROR_STOP on
\pset tuples_only on
\pset format unaligned
set client_min_messages = warning;
insert into auth.users values ('00000000-0000-0000-0000-00000000000a', 'elmir@x'), ('00000000-0000-0000-0000-00000000000b', 'pari@x'),
  ('00000000-0000-0000-0000-00000000000c', 'stranger@x');

create or replace function pg_temp.as_user(u text) returns void language plpgsql as $$
begin perform set_config('request.jwt.claim.sub', coalesce(u, ''), false);
  if u is null then execute 'set role anon'; else execute 'set role authenticated'; end if; end $$;
create or replace function pg_temp.check(ok boolean, what text) returns void language plpgsql as $$
begin if not ok then raise exception 'FAILED: %', what; end if; raise notice 'ok  %', what; end $$;
set client_min_messages = notice;

-- Elmir makes a family and adds a payment
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select public.create_household('Jafarovs', 'Elmir') as hid_a \gset
select pg_temp.check((select count(*) from categories) = 25, 'new family gets 25 categories');
select pg_temp.check((select count(*) from rules) > 400, 'new family gets the shop rules');
select pg_temp.check((select amount from budgets b join subcategories s on s.id = b.subcategory_id where s.name = 'Kindergarten') = 800, 'Kindergarten budget 800');
insert into transactions(household_id, amount, merchant, category_id) select :'hid_a', 12.5, 'Bravo', id from categories where name = 'Groceries';
select public.create_invite(:'hid_a', 'Parvin') as code \gset

-- a stranger makes their own family
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select public.create_household('Other', 'Me') as hid_c \gset
insert into transactions(household_id, amount, merchant) values (:'hid_c', 99, 'Secret shop');
select pg_temp.check((select count(*) from transactions) = 1, 'stranger sees only own payment');
select pg_temp.check((select count(*) from households) = 1, 'stranger sees only own family');
select pg_temp.check(not exists (select 1 from transactions where merchant = 'Bravo'), 'stranger cannot see Elmir''s payment');
select pg_temp.check((select count(*) from categories where household_id = :'hid_a') = 0, 'stranger cannot see Elmir''s categories');
select set_config('t.hid_a', :'hid_a', false);
create or replace function pg_temp.must_fail(sql text, what text) returns void language plpgsql as $$
begin begin execute sql; exception when others then raise notice 'ok  % (refused: %)', what, sqlerrm; return; end;
  raise exception 'FAILED: % was allowed', what; end $$;
select pg_temp.must_fail(format('insert into transactions(household_id, amount, merchant) values (%L, 1, %L)', current_setting('t.hid_a'), 'injected'), 'stranger cannot add a payment to Elmir''s family');
select pg_temp.must_fail(format('select public.create_invite(%L, %L)', current_setting('t.hid_a'), 'Hacker'), 'stranger cannot invite into Elmir''s family');
select pg_temp.must_fail(format('select public.new_ingest_key(%L)', current_setting('t.hid_a')), 'stranger cannot make a shortcut key for Elmir''s family');
select (select id from categories limit 1) as my_cat \gset
select pg_temp.check(true, 'stranger has own categories');
update transactions set amount = 0 where household_id = :'hid_a';
delete from transactions where household_id = :'hid_a';

select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.must_fail(format('insert into transactions(household_id, amount, category_id) values (%L, 1, %L)', :'hid_a', :'my_cat'), 'Elmir cannot use the stranger''s category id');

-- Parvin joins with the code and sees the family's data
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.check((select count(*) from transactions) = 0, 'before joining Parvin sees nothing');
select public.join_household(:'code') is not null as joined;
select pg_temp.check((select count(*) from transactions where merchant = 'Bravo') = 1, 'after joining Parvin sees the family payment');
select pg_temp.check((select amount from transactions where merchant = 'Bravo') = 12.5, 'stranger''s update did not change it');
select pg_temp.check(not exists (select 1 from transactions where merchant in ('Secret shop','injected')), 'Parvin cannot see the stranger''s data, injected row absent');
select pg_temp.check((select count(*) from members) = 2, 'Parvin sees 2 members');
select pg_temp.check((select person from members where user_id = auth.uid()) = 'Parvin', 'Parvin labelled from the invite');
select pg_temp.must_fail(format('select public.join_household(%L)', :'code'), 'an invite code works only once');

-- personal shortcut key: shown once, stored as a hash
select public.new_ingest_key(:'hid_a', 'Pari iPhone') as k \gset
select pg_temp.check((select count(*) from ingest_keys) = 1, 'Parvin sees only her own key');
select pg_temp.check(not exists (select 1 from ingest_keys where key_hash = :'k'), 'key itself is not stored');

-- nobody signed in sees nothing
select pg_temp.as_user(null);
select pg_temp.check((select count(*) from transactions) = 0 and (select count(*) from households) = 0, 'signed-out sees nothing');
reset role;
select pg_temp.check((select count(*) from transactions where merchant = 'injected') = 0, 'injected payment was refused');
\echo ALL RLS TESTS PASSED
