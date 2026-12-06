// The weekly (Sunday evening) and monthly (1st) report, as a push notification.
// Spending = Fixed + Flexible + Debt & taksit, the same as the app.

const SPEND = ['Fixed', 'Flexible', 'Repayment'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const m = (v) => '₼' + Math.round(v).toLocaleString('en-US');

// local (Baku) calendar pieces of a moment
function local(ts, tz) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: tz, year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short' })
    .formatToParts(ts).map(x => [x.type, x.value]));
  return { y: +p.year, mo: +p.month - 1, d: +p.day, wd: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(p.weekday) };
}

export async function reportData(sql, hid, kind, now = new Date(), tz = 'Asia/Baku') {
  const L = local(now, tz);
  const spendBetween = async (a, b) => (await sql`
    select coalesce(c.name, 'Uncategorized') as cat, sum(t.amount)::float as v, count(*)::int as n,
           sum(case when t.one_off then t.amount else 0 end)::float as oneoff
    from transactions t left join categories c on c.id = t.category_id
    where t.household_id = ${hid} and t.deleted_at is null and t.type = 'expense'
      and (c.kind = any(${SPEND}) or c.id is null)
      and t.ts >= (${a}::timestamp at time zone ${tz}) and t.ts < (${b}::timestamp at time zone ${tz})
    group by 1 order by 2 desc`);
  const total = (rows) => rows.reduce((s, r) => s + r.v, 0);
  const [bud] = await sql`select coalesce(sum(bu.amount), 0)::float as v from budgets bu join categories c on c.id = bu.category_id
    where bu.household_id = ${hid} and bu.deleted_at is null and bu.subcategory_id is null and bu.month is null and c.kind = any(${SPEND})`;
  const iso = (y, mo, d) => new Date(Date.UTC(y, mo, d)).toISOString().slice(0, 10);

  if (kind === 'week') {
    // Monday 00:00 of this week → tomorrow 00:00 (the report goes out Sunday evening)
    const mon = iso(L.y, L.mo, L.d - L.wd), end = iso(L.y, L.mo, L.d + 1);
    const rows = await spendBetween(mon, end), week = total(rows);
    let past = 0; for (let i = 1; i <= 4; i++) past += total(await spendBetween(iso(L.y, L.mo, L.d - L.wd - 7 * i), iso(L.y, L.mo, L.d - L.wd - 7 * (i - 1))));
    const usual = past / 4;
    const month = total(await spendBetween(iso(L.y, L.mo, 1), end));
    const daysIn = new Date(Date.UTC(L.y, L.mo + 1, 0)).getUTCDate(), daysLeft = daysIn - L.d;
    const top = rows.slice(0, 2).map(r => `${r.cat} ${m(r.v)}`).join(', ');
    const cmp = usual > 20 ? (week > usual * 1.15 ? ` · ${Math.round((week / usual - 1) * 100)}% above your usual week` : week < usual * 0.85 ? ` · ${Math.round((1 - week / usual) * 100)}% below your usual week` : ' · about a usual week') : '';
    const left = bud.v ? (bud.v - month >= 0 ? `${m(bud.v - month)} left in ${MONTHS[L.mo]} for ${daysLeft} day${daysLeft === 1 ? '' : 's'}` : `${MONTHS[L.mo]} is ${m(month - bud.v)} over budget`) : `${m(month)} so far in ${MONTHS[L.mo]}`;
    return { title: `Your week: ${m(week)}`, body: `${top ? top + cmp : 'A quiet week' + cmp}\n${left}`, url: '/v2/app/', n: rows.reduce((s, r) => s + r.n, 0) };
  }
  // month: the one that just ended
  const pm = L.mo === 0 ? 11 : L.mo - 1, py = L.mo === 0 ? L.y - 1 : L.y;
  const rows = await spendBetween(iso(py, pm, 1), iso(L.y, L.mo, 1)), spent = total(rows);
  const prev = await spendBetween(iso(py, pm - 1, 1), iso(py, pm, 1)), before = total(prev);
  const [saved] = await sql`select coalesce(sum(t.amount), 0)::float as v from transactions t join categories c on c.id = t.category_id
    where t.household_id = ${hid} and t.deleted_at is null and t.type = 'expense' and c.kind = 'Saving'
      and t.ts >= (${iso(py, pm, 1)}::timestamp at time zone ${tz}) and t.ts < (${iso(L.y, L.mo, 1)}::timestamp at time zone ${tz})`;
  // the category that changed most against the month before
  const pv = Object.fromEntries(prev.map(r => [r.cat, r.v]));
  const ch = rows.map(r => ({ cat: r.cat, d: r.v - (pv[r.cat] || 0) })).concat(prev.filter(r => !rows.some(x => x.cat === r.cat)).map(r => ({ cat: r.cat, d: -r.v })))
    .filter(x => Math.abs(x.d) >= 20).sort((a, b) => Math.abs(b.d) - Math.abs(a.d))[0];
  const oneoff = rows.reduce((s, r) => s + r.oneoff, 0);
  const parts = [];
  if (bud.v) parts.push(spent <= bud.v ? `${m(bud.v - spent)} under budget 🎉` : `${m(spent - bud.v)} over budget`);
  if (before > 20) parts.push(`${spent <= before ? '↓' : '↑'} ${Math.abs(Math.round((spent / before - 1) * 100))}% vs ${MONTHS[pm === 0 ? 11 : pm - 1]}`);
  if (ch) parts.push(`${ch.cat} ${ch.d > 0 ? '+' : '−'}${m(Math.abs(ch.d))}`);
  const extra = [oneoff >= 20 ? `one-offs ${m(oneoff)}` : '', saved.v ? `set aside ${m(saved.v)}` : ''].filter(Boolean).join(' · ');
  return { title: `${MONTHS[pm]}: ${m(spent)} spent`, body: `${parts.join(' · ')}${extra ? '\n' + extra : ''}\nTap to watch your Money Wrapped`, url: '/v2/app/?open=wrapped', n: rows.reduce((s, r) => s + r.n, 0) };
}
