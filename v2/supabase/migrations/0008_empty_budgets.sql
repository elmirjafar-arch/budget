-- A new family starts with the categories and shop rules, but no budget amounts: each family sets its own.
update public.default_categories set amount = 0;
update public.default_subcategories set amount = null;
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
  insert into rules(household_id, keyword, category_id, subcategory_id, display_name, mine, sort)
    select hid, r.keyword, c.id, s.id, r.display_name, false, r.sort from default_rules r
      join categories c on c.household_id = hid and c.name = r.category
      left join subcategories s on s.category_id = c.id and s.name = r.subcategory;
  return hid;
end $$;
