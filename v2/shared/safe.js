// What's safe to spend today, the way the family actually spends (the app's Home uses the same idea):
// bills still to come this month are set aside first, and the rest is shared over the days left by weekday habits,
// so a usual big Friday gets more room than a quiet Tuesday. Not an even split.

// local (Baku) calendar pieces of a moment
function local(ts, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short' })
    .formatToParts(ts).map(x => [x.type, x.value]));
  return { y: +p.year, mo: +p.month - 1, d: +p.day, wd: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday) };
}
const iso = (y, mo, d) => new Date(Date.UTC(y, mo, d)).toISOString().slice(0, 10);

// bills not paid yet this month: the family's own (settings.bills) and Fixed shops paid in each of the last two months
export async function billsLeft(sql, hid, now = new Date(), tz = 'Asia/Baku') {
  const L = local(now, tz), m0 = iso(L.y, L.mo, 1), m1 = iso(L.y, L.mo + 1, 1), p1 = iso(L.y, L.mo - 1, 1), p2 = iso(L.y, L.mo - 2, 1);
  const [hh] = await sql`select settings from households where id = ${hid}`;
  const own = ((hh && hh.settings && hh.settings.bills) || []).filter(b => !b.trialEnd && Number(b.amount) > 0 && Math.min(28, Number(b.day) || 1) >= L.d);
  let total = 0; const words = [];
  for (const b of own) {
    const w = String(b.match || b.name || '').toLowerCase().trim(); if (!w) continue; words.push(w);
    const [p] = await sql`select 1 from transactions where household_id = ${hid} and deleted_at is null and type = 'expense'
      and ts >= (${m0}::timestamp at time zone ${tz}) and ts < (${m1}::timestamp at time zone ${tz})
      and lower(coalesce(merchant, '') || ' ' || coalesce(what, '') || ' ' || coalesce(note, '')) like ${'%' + w + '%'} limit 1`;
    if (!p) total += Number(b.amount);
  }
  const rows = await sql`
    with f as (select lower(t.merchant) as k, t.amount, t.ts at time zone ${tz} as lt from transactions t join categories c on c.id = t.category_id
               where t.household_id = ${hid} and t.deleted_at is null and t.type = 'expense' and c.kind = 'Fixed' and t.merchant is not null
                 and t.ts >= (${p2}::timestamp at time zone ${tz}) and t.ts < (${m1}::timestamp at time zone ${tz}))
    select k, (select sum(amount) from f f2 where f2.k = f.k and f2.lt >= ${p1}::timestamp and f2.lt < ${m0}::timestamp)::float as v,
           max(extract(day from lt)) filter (where lt >= ${p1}::timestamp and lt < ${m0}::timestamp)::int as d
    from f group by k
    having count(*) filter (where lt >= ${p2}::timestamp and lt < ${p1}::timestamp) > 0
       and count(*) filter (where lt >= ${p1}::timestamp and lt < ${m0}::timestamp) between 1 and 2
       and count(*) filter (where lt >= ${m0}::timestamp) = 0`;
  for (const r of rows) if (r.d >= L.d && r.v > 0 && !words.some(w => r.k.includes(w))) total += r.v;
  return Math.round(total * 100) / 100;
}

// left = budget minus everything spent this month (today included); spentToday = what's spent so far today
export async function safeToday(sql, hid, left, spentToday, now = new Date(), tz = 'Asia/Baku') {
  const L = local(now, tz), daysIn = new Date(Date.UTC(L.y, L.mo + 1, 0)).getUTCDate(), daysLeft = daysIn - L.d + 1;
  const bills = await billsLeft(sql, hid, now, tz);
  // the last 12 weeks: a typical day of each weekday (day-to-day spending, one-offs left out)
  const wk = await sql`select extract(dow from t.ts at time zone ${tz})::int as wd, sum(t.amount)::float as v
    from spend_tx t join categories c on c.id = t.category_id
    where t.household_id = ${hid} and t.deleted_at is null and t.type = 'expense' and c.kind = 'Flexible' and not t.one_off
      and t.ts >= (${iso(L.y, L.mo, L.d - 84)}::timestamp at time zone ${tz}) and t.ts < (${iso(L.y, L.mo, L.d)}::timestamp at time zone ${tz})
    group by 1`;
  const avg = Array(7).fill(0); wk.forEach(r => { avg[r.wd] = r.v / 12; });
  const all = avg.reduce((a, b) => a + b, 0) / 7, enough = wk.length >= 4 && all > 0;
  const w = (wd) => enough ? Math.max(0.3, avg[wd] / all) : 1;
  let sum = 0; for (let i = 0; i < daysLeft; i++) sum += w((L.wd + i) % 7);
  const free = left + spentToday - bills, share = w(L.wd) / sum;
  const r2 = (v) => Math.round(v * 100) / 100;
  return { bills, daysLeft, perDay: r2(Math.max(0, (free - spentToday) / daysLeft)), today: r2(Math.max(0, free * share - spentToday)),
    busy: enough && w(L.wd) >= 1.3 ? ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'][L.wd] : '' };
}
