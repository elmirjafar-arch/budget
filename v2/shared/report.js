import { safeToday } from './safe.js';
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
    from spend_tx t left join categories c on c.id = t.category_id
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
  const [saved] = await sql`select coalesce(sum(t.amount), 0)::float as v from spend_tx t join categories c on c.id = t.category_id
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

// ---------- budget alerts: a category reaches 80% or 100% of its month's budget ----------
// Family totals only — never who paid. Each level is sent once per category per month (the caller records it in budget_alerts).
async function monthState(sql, hid, now, tz) {
  const L = local(now, tz), iso = (y, mo, d) => new Date(Date.UTC(y, mo, d)).toISOString().slice(0, 10);
  const first = iso(L.y, L.mo, 1), next = iso(L.y, L.mo + 1, 1);
  const cats = await sql`
    select c.id, c.name, coalesce(mb.amount, db.amount)::float as budget, coalesce(s.v, 0)::float as spent
    from categories c
    left join budgets db on db.category_id = c.id and db.deleted_at is null and db.subcategory_id is null and db.month is null
    left join budgets mb on mb.category_id = c.id and mb.deleted_at is null and mb.subcategory_id is null and mb.month = ${first}::date
    left join lateral (select sum(t.amount) as v from spend_tx t where t.category_id = c.id and t.household_id = ${hid} and t.deleted_at is null and t.type = 'expense'
      and t.ts >= (${first}::timestamp at time zone ${tz}) and t.ts < (${next}::timestamp at time zone ${tz})) s on true
    where c.household_id = ${hid} and c.kind = any(${SPEND}) and coalesce(mb.amount, db.amount) > 0`;
  const daysIn = new Date(Date.UTC(L.y, L.mo + 1, 0)).getUTCDate();
  return { L, first, cats, daysIn, daysLeft: daysIn - L.d + 1 };
}
export async function alertData(sql, hid, now = new Date(), tz = 'Asia/Baku', preview = false) {
  const st = await monthState(sql, hid, now, tz), out = [];
  if (preview) st.cats = st.cats.sort((a, b) => b.spent / b.budget - a.spent / a.budget).slice(0, 1).map(c => Object.assign(c, { spent: Math.max(c.spent, c.budget * 0.8) }));
  const sent = new Set((await sql`select category_id, level from budget_alerts where household_id = ${hid} and month = ${st.first}::date`).map(r => r.category_id + ':' + r.level));
  for (const c of st.cats) {
    const lvl = c.spent >= c.budget ? 100 : c.spent >= c.budget * 0.8 ? 80 : 0;
    if (!lvl || (!preview && sent.has(c.id + ':' + lvl))) continue;
    const dl = st.daysLeft, days = `${dl} day${dl === 1 ? '' : 's'} to go`;
    out.push(lvl === 100
      ? { cat: c.id, level: 100, title: `${c.name} is over budget`, body: `${m(c.spent)} of ${m(c.budget)} this month · ${m(c.spent - c.budget)} over · ${days}`, tag: 'alert-' + c.id }
      : { cat: c.id, level: 80, title: `${c.name}: ${Math.floor(c.spent / c.budget * 100)}% of the budget used`, body: `${m(c.budget - c.spent)} left of ${m(c.budget)} for ${days}`, tag: 'alert-' + c.id });
  }
  // a category that jumped straight past 100% gets only the over-budget alert; both levels are recorded
  return out.map(a => Object.assign(a, { url: '/v2/app/', levels: a.level === 100 ? [80, 100] : [80] }));
}
// ---------- morning: what's safe to spend today ----------
export async function morningData(sql, hid, now = new Date(), tz = 'Asia/Baku') {
  const st = await monthState(sql, hid, now, tz);
  if (!st.cats.length) return null;
  const budget = st.cats.reduce((s, c) => s + c.budget, 0), spent = st.cats.reduce((s, c) => s + c.spent, 0), left = budget - spent;
  const name = MONTHS[st.L.mo];
  if (left <= 0) return { title: `${name} is over budget`, body: `${m(-left)} over across your budgeted categories · a no-spend day helps`, url: '/v2/app/', tag: 'morning' };
  const sf = await safeToday(sql, hid, left, 0, now, tz), today = sf.today, close = st.cats.filter(c => c.spent < c.budget && c.spent >= c.budget * 0.8).map(c => c.name).slice(0, 2);
  return { title: `Safe to spend today: ${m(today)}`, body: `${m(left)} left in ${name}'s budget for ${st.daysLeft} day${st.daysLeft === 1 ? '' : 's'}${sf.bills >= 1 ? ` · ${m(sf.bills)} kept for bills to come` : ''}${sf.busy ? ` · ${sf.busy} are usually bigger` : ''}${close.length ? ` · nearly used up: ${close.join(', ')}` : ''}`, url: '/v2/app/', tag: 'morning' };
}
