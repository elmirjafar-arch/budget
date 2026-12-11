-- A7 Loans and taksit planner: a debt can carry its monthly payment and yearly interest, so the app can show the payoff date
alter table public.accounts add column if not exists monthly numeric(12,2);
alter table public.accounts add column if not exists rate numeric(6,3);   -- yearly interest, %; 0 for taksit

-- A10 Delete everything: a family member can wipe the family's money data (payments, plans, rules, receipts).
-- The family, its members and sign-ins stay, so the app can start fresh.
create or replace function public.delete_household_data(p_household uuid) returns void
language plpgsql security definer set search_path = public as $$
declare t text;
begin
  if not public.is_member(p_household) then raise exception 'not a member of this family'; end if;
  -- tables the phones sync get deleted_at (so the other phone drops them too); the rest are removed
  foreach t in array array['receipt_items','receipts','transactions','skipped','budgets','rules','goals','accounts','worth_months','wishlist','cards','budget_alerts','item_type_rules'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = t and column_name = 'deleted_at') then
      execute format('update public.%I set deleted_at = now()%s where household_id = $1 and deleted_at is null', t,
        case when exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = t and column_name = 'updated_at') then ', updated_at = now()' else '' end) using p_household;
    else
      execute format('delete from public.%I where household_id = $1', t) using p_household;
    end if;
  end loop;
  update public.households set settings = '{}'::jsonb where id = p_household;
end $$;
revoke all on function public.delete_household_data(uuid) from public;
grant execute on function public.delete_household_data(uuid) to authenticated;
