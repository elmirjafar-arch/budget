// A small stand-in for Supabase's web API (sign in + REST + RPC) on top of the local test Postgres,
// with the same family access rules (every query runs as the signed-in user). Only for tests.
//   node v2/app/test/fake_supabase.mjs 8124
import http from 'node:http';
import crypto from 'node:crypto';
import postgres from 'postgres';

const sql = postgres({ host: process.env.PGHOST || '/tmp', port: Number(process.env.PGPORT || 5433), user: 'postgres', database: 'budget_test', onnotice: () => {} });
const port = Number(process.argv[2] || 8124);
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (sub) => b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 }) + '.sig';
const subOf = (req) => { const a = req.headers.authorization || ''; try { return JSON.parse(Buffer.from(a.split(' ')[1].split('.')[1], 'base64url').toString()).sub; } catch (e) { return null; } };
const users = new Map();   // email → { id, password }
function session(u) { return { access_token: jwt(u.id), token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r-' + u.id, user: { id: u.id, email: u.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {} } }; }
const asUser = (sub, fn) => sql.begin(async (t) => {
  await t`select set_config('request.jwt.claim.sub', ${sub || ''}, true)`;
  await t.unsafe(sub ? 'set local role authenticated' : 'set local role anon');
  return fn(t);
});
// text[] columns (tags) get a Postgres array literal; other objects go as JSON
const pgVal = (v) => Array.isArray(v) && v.every(x => typeof x === 'string') ? '{' + v.map(x => '"' + x.replace(/(["\\])/g, '\\$1') + '"').join(',') + '}' : (v !== null && typeof v === 'object') ? JSON.stringify(v) : v;
const ident = (s) => { if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error('bad name ' + s); return '"' + s + '"'; };
function where(params, vals) {
  const parts = [];
  for (const [k, v] of params) {
    if (['select', 'order', 'limit', 'columns', 'on_conflict', 'offset'].includes(k)) continue;
    const m = v.match(/^(eq|gt|gte|lt|lte|neq|is)\.(.*)$/); if (!m) continue;
    const op = { eq: '=', gt: '>', gte: '>=', lt: '<', lte: '<=', neq: '<>' }[m[1]];
    if (m[1] === 'is') { parts.push(ident(k) + ' is ' + (m[2] === 'null' ? 'null' : 'not null')); continue; }
    vals.push(m[2]); parts.push(ident(k) + '::text ' + op + ' $' + vals.length + (k.endsWith('_at') ? '' : ''));
  }
  return parts.length ? ' where ' + parts.join(' and ') : '';
}
// timestamps compare as timestamps, not text
function whereTyped(params, vals) {
  return where(params, vals).replace(/"(\w+_at|ts)"::text ([<>=]+) \$(\d+)/g, '"$1" $2 $$$3::timestamptz');
}
async function body(req) { let s = ''; for await (const c of req) s += c; return s ? JSON.parse(s) : null; }
const send = (res, code, obj, headers = {}) => { res.writeHead(code, Object.assign({ 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Expose-Headers': '*' }, headers)); res.end(obj === undefined ? '' : JSON.stringify(obj)); };

http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') return send(res, 200);
  const u = new URL(req.url, 'http://x');
  try {
    if (u.pathname === '/auth/v1/signup') {
      const b = await body(req);
      const id = crypto.randomUUID();
      await sql`insert into auth.users(id, email) values (${id}, ${b.email})`;
      const usr = { id, email: b.email, password: b.password }; users.set(b.email, usr);
      return send(res, 200, session(usr));
    }
    if (u.pathname === '/auth/v1/token') {
      const b = await body(req);
      if (u.searchParams.get('grant_type') === 'refresh_token') { const id = String(b.refresh_token).slice(2); const usr = [...users.values()].find(x => x.id === id); return usr ? send(res, 200, session(usr)) : send(res, 400, { error: 'invalid_grant' }); }
      const usr = users.get(b.email);
      if (!usr || usr.password !== b.password) return send(res, 400, { error: 'invalid_grant', error_description: 'Invalid login credentials', msg: 'Invalid login credentials' });
      return send(res, 200, session(usr));
    }
    if (u.pathname === '/auth/v1/user') { const sub = subOf(req); const usr = [...users.values()].find(x => x.id === sub); return usr ? send(res, 200, session(usr).user) : send(res, 401, { msg: 'no' }); }
    if (u.pathname === '/auth/v1/logout') return send(res, 204);
    const rpc = u.pathname.match(/^\/rest\/v1\/rpc\/(\w+)$/);
    const sub = subOf(req);
    if (rpc) {
      const b = (await body(req)) || {};
      const names = Object.keys(b);
      const out = await asUser(sub, (t) => t.unsafe(`select ${ident(rpc[1])}(${names.map((n, i) => ident(n) + ' => $' + (i + 1)).join(', ')}) as v`, names.map(n => b[n])));
      return send(res, 200, out[0].v);
    }
    const tm = u.pathname.match(/^\/rest\/v1\/(\w+)$/);
    if (!tm) return send(res, 404, { message: 'not found ' + u.pathname });
    const table = ident(tm[1]);
    const single = /vnd\.pgrst\.object/.test(req.headers.accept || '');
    const one = (rows) => single ? (rows.length === 1 ? send(res, 200, rows[0]) : send(res, 406, { message: 'not one row' })) : send(res, 200, rows);
    if (req.method === 'GET') {
      const vals = [];
      let q = `select * from ${table}` + whereTyped(u.searchParams, vals);
      const ord = u.searchParams.get('order'); if (ord) q += ' order by ' + ord.split(',').map(o => { const [c, d] = o.split('.'); return ident(c) + (d === 'desc' ? ' desc' : ' asc'); }).join(', ');
      const lim = u.searchParams.get('limit'); if (lim) q += ' limit ' + Number(lim);
      return one(await asUser(sub, (t) => t.unsafe(q, vals)));
    }
    if (req.method === 'PATCH') {
      const b = await body(req); const vals = []; const sets = Object.keys(b).map(k => { vals.push(pgVal(b[k])); return ident(k) + ' = $' + vals.length; });
      const q = `update ${table} set ${sets.join(', ')}` + whereTyped(u.searchParams, vals) + ' returning *';
      return one(await asUser(sub, (t) => t.unsafe(q, vals)));
    }
    if (req.method === 'POST') {
      const b = await body(req); const rows = [].concat(b);
      const upsert = /merge-duplicates/.test(req.headers.prefer || ''), minimal = !/return=representation/.test(req.headers.prefer || '');
      const out = await asUser(sub, async (t) => {
        const got = [];
        for (const r of rows) {
          const ks = Object.keys(r); const vals = ks.map(k => pgVal(r[k]));
          let q = `insert into ${table} (${ks.map(ident).join(', ')}) values (${ks.map((_, i) => '$' + (i + 1)).join(', ')})`;
          if (upsert && ks.includes('id')) q += ` on conflict (id) do update set ${ks.filter(k => k !== 'id').map(k => ident(k) + ' = excluded.' + ident(k)).join(', ') || 'id = excluded.id'}`;
          if (minimal) await t.unsafe(q, vals); else got.push(...await t.unsafe(q + ' returning *', vals));
        }
        return got;
      });
      if (minimal) return send(res, 201);
      return one(out);
    }
    send(res, 405, { message: 'method' });
  } catch (e) {
    send(res, 400, { message: e.message, code: e.code || 'XX000' });
  }
}).listen(port, () => console.log('fake supabase on', port));
