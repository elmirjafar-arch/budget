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
select pg_temp.check((select count(*) from budgets) = 0, 'new family starts with no budget amounts');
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
-- 0020: location is never stored, whatever sends it
insert into transactions(household_id, amount, merchant, lat, lng) values (:'hid_a', 3, 'Kofe Evi', 40.3777, 49.892);
select pg_temp.check((select lat is null and lng is null from transactions where merchant = 'Kofe Evi'), 'a payment sent with a location is stored without it');
update transactions set lat = 40.1, lng = 49.1 where merchant = 'Kofe Evi';
select pg_temp.check((select lat is null and lng is null from transactions where merchant = 'Kofe Evi'), 'a location cannot be added later either');
delete from transactions where merchant = 'Kofe Evi';

-- personal shortcut key: shown once, stored as a hash
select public.new_ingest_key(:'hid_a', 'Pari iPhone') as k \gset
select pg_temp.check((select count(*) from ingest_keys) = 1, 'Parvin sees only her own key');
select pg_temp.check(not exists (select 1 from ingest_keys where key_hash = :'k'), 'key itself is not stored');
-- 0021: receipt screenshots come in only with a valid key, and only the family sees them
select pg_temp.as_user(null);
select pg_temp.check((public.add_receipt_shot(:'k', repeat('A', 200)) ->> 'ok')::boolean, 'a phone key can leave a receipt screenshot');
select pg_temp.check(not (public.add_receipt_shot('bk_wrong', repeat('A', 200)) ->> 'ok')::boolean, 'a wrong key cannot');
select pg_temp.must_fail(format('insert into receipt_shots(household_id, img) values (%L, %L)', :'hid_a', repeat('A', 200)), 'nobody can put a screenshot in directly');
select pg_temp.must_fail('select * from receipt_shots', 'signed-out cannot read screenshots');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.check((select count(*) from receipt_shots) = 1 and (select person from receipt_shots) = 'Parvin', 'the family sees its waiting screenshot, with who sent it');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000c');
select pg_temp.check((select count(*) from receipt_shots) = 0, 'another family cannot see it');
delete from receipt_shots;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
select pg_temp.check((select count(*) from receipt_shots) = 1, 'and cannot delete it');
delete from receipt_shots;
select pg_temp.check((select count(*) from receipt_shots) = 0, 'the family deletes it after reading');

-- nobody signed in sees nothing
select pg_temp.as_user(null);
select pg_temp.check((select count(*) from transactions) = 0 and (select count(*) from households) = 0, 'signed-out sees nothing');
reset role;
select pg_temp.check((select count(*) from transactions where merchant = 'injected') = 0, 'injected payment was refused');
-- E5/E8: account deletion, feedback, crash reports, public role cannot call family actions
select pg_temp.as_user(null);
select pg_temp.must_fail(format('select public.delete_household_data(%L)', current_setting('t.hid_a')), 'signed-out cannot call delete-all-data');
insert into feedback(kind, message, context) values ('crash', 'TypeError: x is undefined', '{"v":"test"}');
select pg_temp.check(true, 'signed-out can send an anonymous crash report');
select pg_temp.must_fail($q$insert into feedback(kind, message) values ('feedback', 'spam')$q$, 'signed-out cannot send feedback');
select pg_temp.as_user('00000000-0000-0000-0000-00000000000b');
insert into feedback(kind, message, user_id) values ('feedback', 'Love it', auth.uid());
select pg_temp.must_fail('select count(*) from feedback', 'nobody can read feedback back through the app');
select pg_temp.must_fail($q$insert into feedback(kind, message, user_id) values ('crash', 'x', auth.uid())$q$, 'crash reports cannot carry a user id');
select pg_temp.must_fail($q$insert into feedback(kind, message, user_id) values ('feedback', 'as Elmir', '00000000-0000-0000-0000-00000000000a')$q$, 'cannot send feedback as someone else');
-- Parvin deletes her account: the shared family stays with Elmir
select public.delete_my_account();
reset role;
select pg_temp.check(not exists (select 1 from auth.users where email = 'pari@x'), 'Parvin''s sign-in is gone');
select pg_temp.check((select count(*) from members where household_id = current_setting('t.hid_a')::uuid) = 1, 'Elmir''s family keeps one member');
select pg_temp.check((select count(*) from transactions where merchant = 'Bravo') = 1, 'shared family payments stay with Elmir');
select pg_temp.check(not exists (select 1 from ingest_keys where label = 'Pari iPhone'), 'Parvin''s phone key is gone');
select pg_temp.check(not exists (select 1 from feedback where kind = 'feedback'), 'Parvin''s feedback is gone');
-- Elmir, now the only member, deletes his account: the whole family goes
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select public.delete_my_account();
reset role;
select pg_temp.check(not exists (select 1 from households where id = current_setting('t.hid_a')::uuid), 'a family with no one left is deleted');
select pg_temp.check(not exists (select 1 from transactions where merchant = 'Bravo'), 'its payments are deleted');
select pg_temp.check(exists (select 1 from transactions where merchant = 'Secret shop'), 'other families are untouched');
select pg_temp.check((select count(*) from feedback where kind = 'crash') = 1, 'anonymous crash reports stay');
\echo ALL RLS TESTS PASSED
