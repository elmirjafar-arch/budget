// Numbers for the iPhone home-screen widget (Scriptable): left to spend, today, safe per day, last payment.
// Read-only. The widget sends the phone's personal key, the same one the shortcuts use.
import { sha256 } from './inbox.js';

export async function widgetData(sql, key, tz = 'Asia/Baku') {
  key = String(key || '').trim();
  if (!key) return { ok: false, error: 'no key' };
  const [k] = await sql`select household_id from ingest_keys where key_hash = ${await sha256(key)} and revoked_at is null`;
  if (!k) return { ok: false, error: 'key not valid' };
  const hid = k.household_id;
  const [w] = await sql`
    with b as (select date_trunc('month', now() at time zone ${tz}) at time zone ${tz} as m0,
                      date_trunc('day', now() at time zone ${tz}) at time zone ${tz} as d0,
                      extract(day from (date_trunc('month', now() at time zone ${tz}) + interval '1 month - 1 day'))::int as days,
                      extract(day from now() at time zone ${tz})::int as today),
    spend as (select t.amount, t.ts from transactions t left join categories c on c.id = t.category_id, b
              where t.household_id = ${hid} and t.deleted_at is null and t.type = 'expense' and t.ts >= b.m0
                and (c.kind in ('Fixed', 'Flexible', 'Repayment') or c.id is null))
    select (select coalesce(sum(amount), 0) from spend)::float as spent,
           (select coalesce(sum(amount), 0) from spend, b where spend.ts >= b.d0)::float as today,
           (select coalesce(sum(bu.amount), 0) from budgets bu join categories c on c.id = bu.category_id
              where bu.household_id = ${hid} and bu.deleted_at is null and bu.subcategory_id is null and bu.month is null and c.kind in ('Fixed', 'Flexible', 'Repayment'))::float as budget,
           b.days, b.today as day from b`;
  const [last] = await sql`select coalesce(t.what, t.merchant, c.name, 'Payment') as name, t.amount::float as amount, t.ts, t.type, t.paid_by, coalesce(c.name, 'Uncategorized') as cat
    from transactions t left join categories c on c.id = t.category_id
    where t.household_id = ${hid} and t.deleted_at is null and t.type in ('expense', 'income') order by t.ts desc limit 1`;
  const [top] = await sql`select c.name, sum(t.amount)::float as v from transactions t join categories c on c.id = t.category_id
    where t.household_id = ${hid} and t.deleted_at is null and t.type = 'expense' and c.kind in ('Fixed', 'Flexible', 'Repayment')
      and t.ts >= date_trunc('month', now() at time zone ${tz}) at time zone ${tz} group by c.name order by 2 desc limit 1`;
  const left = w.budget - w.spent, daysLeft = Math.max(1, w.days - w.day + 1);
  const r2 = (v) => Math.round(v * 100) / 100;
  return {
    ok: true, spent: r2(w.spent), budget: r2(w.budget), left: r2(left), today: r2(w.today),
    safePerDay: w.budget ? r2(Math.max(0, (left + w.today) / daysLeft)) : null,
    monthPct: w.budget ? Math.min(2, w.spent / w.budget) : null, dayPct: w.day / w.days,
    last: last ? { name: last.name, amount: r2(last.amount), ts: last.ts, type: last.type, by: last.paid_by, cat: last.cat } : null,
    top: top ? { name: top.name, amount: r2(top.v) } : null,
    updated: new Date().toISOString(),
  };
}
