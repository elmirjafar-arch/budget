// Budget v2 — the app's data layer. Replaces the Google Apps Script calls with the family database (Supabase).
// The screens are the same as before; every `call('apiSomething', …)` lands here and gets the same answer shape.
// A copy of the family's data is kept on the phone: the app opens instantly and works offline, then catches up.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.49.1/+esm';
import { buildTx_, parseSms_, skipReason_, merchantKeyword_, norm_, itemKey_, itemType_, titleCase_, money_, ITEM_TYPES, ONEOFF_WORDS, AUTO_SOURCES } from '../shared/readers.js';
import { compileRules, classify, receiptStep, shopName, tagsIn, cleanTags } from '../shared/logic.js';
import { planImport, runImport } from '../shared/import.js';

export const CONF = {
  url: 'https://jxkojfpbzsnjumavdvij.supabase.co',
  key: 'sb_publishable_wamCJCI4xYWBU-Z6OWzhIQ_C2HwEdBi',   // public by design: what each person can see is decided by the database's family rules
};
const realSb = createClient(CONF.url, CONF.key, { auth: { persistSession: true, storageKey: 'v2-auth', autoRefreshToken: true } });
let sb = realSb;   // in the sample family this becomes an in-memory stand-in (see demo below)
// ---------------- the test app (budceaz-dev.vercel.app): reads the family's real data, never writes it ----------------
// Every read goes to the real database; the test app's own changes (edits, deletes, new payments, settings) are kept only
// on this phone, in 'v2-sandbox', and laid over what the database returns. Changes made in the real app still arrive.
export const SANDBOX = (() => { try { return /-dev[.]/.test(location.hostname); } catch (e) { return false; } })();
const SBX_KEY = 'v2-sandbox';
let SBX = {}; try { SBX = JSON.parse(localStorage.getItem(SBX_KEY) || '{}') || {}; } catch (e) { SBX = {}; }
const sbxSave = () => { try { localStorage.setItem(SBX_KEY, JSON.stringify(SBX)); } catch (e) {} };
export function sandboxCount() { return Object.values(SBX).reduce((n, t) => n + Object.keys(t).length, 0); }
export function sandboxReset() { try { localStorage.removeItem(SBX_KEY); localStorage.removeItem('v2-db'); localStorage.removeItem('v2-cache'); localStorage.removeItem('v2-outbox'); } catch (e) {} location.reload(); }
function sbxLay(t, rows) {   // put this phone's test changes over rows that came from the database
  const o = SBX[t]; if (!o || !rows) return rows;
  const one = !Array.isArray(rows), list = one ? [rows] : rows;
  const out = list.map(r => (r && o[r.id]) ? Object.assign({}, r, o[r.id]) : r);
  return one ? out[0] : out;
}
function sandboxClient() {
  const NO = { data: null, error: { message: 'Not in the test app · try it in the real app' } };
  class HQ {
    constructor(t) { this.t = t; this.calls = []; this.op = 'select'; this.v = null; this.f = []; this.one = false; }
    _c(n, a) { this.calls.push([n, a]); return this; }
    select(...a) { return this._c('select', a); } order(...a) { return this._c('order', a); } limit(...a) { return this._c('limit', a); } range(...a) { return this._c('range', a); } not(...a) { return this._c('not', a); }
    single() { this.one = true; return this._c('single', []); } maybeSingle() { this.one = true; return this._c('maybeSingle', []); }
    eq(k, v) { this.f.push(r => String(r[k]) === String(v)); return this._c('eq', [k, v]); } neq(k, v) { this.f.push(r => String(r[k]) !== String(v)); return this._c('neq', [k, v]); }
    in(k, a) { const st = new Set(a.map(String)); this.f.push(r => st.has(String(r[k]))); return this._c('in', [k, a]); }
    is(k, v) { this.f.push(r => (r[k] == null) === (v === null)); return this._c('is', [k, v]); }
    gt(k, v) { this.f.push(r => r[k] > v); return this._c('gt', [k, v]); } gte(k, v) { this.f.push(r => r[k] >= v); return this._c('gte', [k, v]); }
    lt(k, v) { this.f.push(r => r[k] < v); return this._c('lt', [k, v]); } lte(k, v) { this.f.push(r => r[k] <= v); return this._c('lte', [k, v]); }
    update(v) { this.op = 'update'; this.v = v; return this; } upsert(v) { this.op = 'upsert'; this.v = [].concat(v); return this; } insert(v) { return this.upsert(v); } delete() { this.op = 'delete'; return this; }
    async run() {
      if (this.op === 'select') {   // read the real database, then lay this phone's test changes over it
        let q = realSb.from(this.t); for (const [n, a] of this.calls) q = q[n](...a);
        const r = await q; if (r.error) return r;
        let data = sbxLay(this.t, r.data);
        const o = SBX[this.t];   // rows made only in the test app
        if (o && Array.isArray(data) && this.calls.some(([n, a]) => n === 'eq' && a[0] === 'household_id')) { const ids = new Set(data.map(x => x.id)); Object.values(o).forEach(x => { if (x.__new && !ids.has(x.id) && this.f.every(f => f(x))) data.push(Object.assign({}, x)); }); }
        return { data, error: null };
      }
      if (this.t === 'feedback') return realSb.from('feedback').insert(this.v);   // feedback and crash reports still reach you
      const tbl = this.t === 'households' ? [D.household] : this.t === 'members' ? D.members : (D[this.t] || []);
      const o = SBX[this.t] = SBX[this.t] || {};
      let data = [];
      if (this.op === 'update' || this.op === 'delete') {
        tbl.filter(r => r && this.f.every(f => f(r))).forEach(r => {
          const ch = this.op === 'delete' ? { deleted_at: nowIso() } : this.v;
          o[r.id] = Object.assign(o[r.id] || {}, ch); data.push(Object.assign({}, r, ch));
        });
      } else {
        data = this.v.map(v => { const have = v.id && tbl.find(r => r.id === v.id);
          if (have) { o[have.id] = Object.assign(o[have.id] || {}, v); return Object.assign({}, have, v); }
          const r = Object.assign({ id: crypto.randomUUID(), household_id: D.hid, seq: String(Date.now()), updated_at: '1970-01-01T00:00:00Z', __new: true }, v); o[r.id] = r; return Object.assign({}, r); });
      }
      sbxSave();
      return { data: this.one ? (data[0] || null) : data, error: null };
    }
    then(ok, bad) { return this.run().then(ok, bad); }
  }
  return { from: (t) => new HQ(t), rpc: async () => NO, functions: { invoke: async () => NO }, channel: (...a) => realSb.channel(...a), auth: realSb.auth };
}
if (SANDBOX) sb = sandboxClient();
// opened from a "reset password" email: ask for the new one
realSb.auth.onAuthStateChange((ev) => {
  if (ev !== 'PASSWORD_RECOVERY') return;
  setTimeout(async () => { const p = prompt('Type a new password (8+ characters)'); if (p && p.length >= 8) { try { await setPassword(p); alert('Password changed'); } catch (e) { alert(e); } } }, 300);
});
export const INBOX_URL = CONF.url + '/functions/v1/inbox';
export const WIDGET_URL = CONF.url + '/functions/v1/widget';   // read-only numbers; also what Siri speaks ("say")

const TABLES = ['categories', 'subcategories', 'budgets', 'rules', 'cards', 'transactions', 'skipped', 'receipts', 'receipt_items', 'item_type_rules', 'goals', 'accounts', 'worth_months', 'wishlist'];
const SMALL = ['categories', 'subcategories', 'budgets', 'rules', 'cards', 'item_type_rules', 'goals', 'accounts', 'worth_months', 'wishlist'];
const LIVE = ['transactions', 'skipped', 'receipts', 'receipt_items', 'cards', 'wishlist'];
const STORE = 'v2-db';
const DAY = 864e5;
const r2 = (v) => Math.round(Number(v) * 100) / 100;
const nowIso = () => new Date().toISOString();

// ---------------- local copy ----------------
let D = blank();
function blank() { const o = { hid: null, uid: null, person: '', members: [], household: null, synced: {} }; TABLES.forEach(t => o[t] = []); return o; }
function save() { if (DEMO) return; try { localStorage.setItem(STORE, JSON.stringify(D)); } catch (e) { /* phone storage full: the app still works, it just loads from the internet */ } }
function restore(uid) { try { const o = JSON.parse(localStorage.getItem(STORE) || 'null'); if (o && o.uid === uid) { D = Object.assign(blank(), o); return true; } } catch (e) {} return false; }
const byId = (t) => { const m = new Map(); D[t].forEach(r => m.set(r.id, r)); return m; };
function merge(table, rows) {
  if (!rows || !rows.length) return;
  const idx = new Map(D[table].map((r, i) => [r.id, i]));
  rows.forEach(r => { const i = idx.get(r.id); if (i === undefined) { idx.set(r.id, D[table].length); D[table].push(r); } else D[table][i] = r; });
}
const live = (t) => D[t].filter(r => !r.deleted_at);

// ---------------- crash reports (E8) ----------------
// What went wrong in the app, sent without any user or family id. No payment data: only the error,
// where in the code it happened, the screen, the app version, language and phone type. At most 5 a session.
export function appContext() {
  let lang = 'en'; try { lang = localStorage.getItem('v2-lang') || 'en'; } catch (e) {}
  const ua = navigator.userAgent || '';
  return { v: (document.querySelector('meta[name="app-version"]') || {}).content || '', lang, screen: window.__view || 'overview',
    device: /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : 'other',
    os: (ua.match(/OS (\d+)[_.](\d+)/) || ua.match(/Android (\d+)/) || []).slice(1).join('.'), standalone: !!(navigator.standalone || matchMedia('(display-mode: standalone)').matches) };
}
const sentCrash = new Set();
export function reportCrash(err, where) {
  try {
    if (DEMO || sentCrash.size >= 5 || !navigator.onLine) return;
    try { if (localStorage.getItem('v2-crash-off') === '1') return; } catch (e) {}
    const msg = String((err && err.message) || err || 'error').replace(/\d{4,}/g, '#').slice(0, 300);   // long numbers out: no card or phone numbers
    const stack = String((err && err.stack) || '').split('\n').slice(0, 6).map(l => l.replace(/https?:\/\/[^ )]+\//g, '').replace(/\d{4,}(?![:\d]*\))/g, '#')).join('\n').slice(0, 1200);
    const key = msg + '|' + stack.split('\n')[1]; if (sentCrash.has(key)) return; sentCrash.add(key);
    realSb.from('feedback').insert({ kind: 'crash', message: msg, context: Object.assign(appContext(), { where: where || '', stack }) }).then(() => {}, () => {});
  } catch (e) {}
}

// ---------------- the sample family ----------------
// A visitor can look around an invented family before signing up. Everything runs on the phone:
// the data comes from demo.json (dates moved to "now"), and every change stays in memory — nothing is saved or sent.
let DEMO = false;
const DEMO_MSG = 'Not in the sample family — create your account to do this';
export function isDemo() { try { return DEMO || localStorage.getItem('v2-demo') === '1'; } catch (e) { return DEMO; } }
export function enterDemo() { try { localStorage.setItem('v2-demo', '1'); } catch (e) {} }
export function exitDemo(next) { try { localStorage.removeItem('v2-demo'); if (next) localStorage.setItem('v2-next', next); } catch (e) {} location.reload(); }
async function loadDemo() {
  const j = await (await fetch(new URL('demo.json', location.href))).json();
  const WEEK = 7 * DAY, shift = Math.round((Date.now() - Date.parse(j.now)) / WEEK) * WEEK;   // whole weeks, so weekdays stay true
  const mv = (v) => new Date(Date.parse(v) + shift).toISOString();
  const mvDay = (v) => mv(v + 'T12:00:00Z').slice(0, 10);
  D = blank(); DEMO = true; sb = demoClient();
  D.hid = 'demo'; D.uid = 'demo'; D.person = j.person; D.members = j.members.map(m => Object.assign({ household_id: 'demo', user_id: 'demo-' + m.person }, m));
  D.household = Object.assign({}, j.household, { id: 'demo' });
  const st = D.household.settings || {};
  (st.bills || []).forEach(b => { if (b.trialEnd) b.trialEnd = mvDay(b.trialEnd); });
  TABLES.forEach(t => { D[t] = (j[t] || []).map(r => { r.household_id = 'demo'; if (r.ts) r.ts = mv(r.ts); if (r.due) r.due = mv(r.due); if (r.bought_at) r.bought_at = mv(r.bought_at); r.updated_at = nowIso(); return r; }); });
  const now = Date.now(); D.transactions = D.transactions.filter(r => Date.parse(r.ts) <= now); D.receipts = D.receipts.filter(r => Date.parse(r.ts) <= now);
}
// the sample family's "magic moment": a payment lands by itself a few seconds in, as it would from Apple Pay
export function demoArrive() {
  if (!DEMO) return;
  const cat = D.categories.find(c => c.name === 'Transport'), sub = cat && D.subcategories.find(x => x.category_id === cat.id && /taxi/i.test(x.name));
  const r = { id: crypto.randomUUID(), household_id: 'demo', ts: nowIso(), amount: '6.40', type: 'expense', merchant: 'Bolt', category_id: cat ? cat.id : null, subcategory_id: sub ? sub.id : null,
    category_set_by: 'rule', card: '*2286', source: 'applepay', paid_by: 'Leyla', one_off: false, reviewed: true, tags: [], seq: String(Date.now()), updated_at: nowIso() };
  D.transactions.push(r); changeCb('transactions', r);
}
// the few database calls the screens make, answered from the copy on the phone
function demoClient() {
  const rowsOf = (t) => t === 'households' ? [D.household] : t === 'members' ? D.members : (D[t] || []);
  class Q {
    constructor(t) { this.t = t; this.f = []; this.op = 'select'; this.one = false; }
    select() { return this; } order() { return this; } limit() { return this; } range() { return this; }
    update(v) { this.op = 'update'; this.v = v; return this; } upsert(v) { this.op = 'upsert'; this.v = [].concat(v); return this; } insert(v) { return this.upsert(v); }
    delete() { this.op = 'delete'; return this; }
    eq(k, v) { this.f.push(r => String(r[k]) === String(v)); return this; } neq(k, v) { this.f.push(r => String(r[k]) !== String(v)); return this; }
    in(k, a) { const s = new Set(a.map(String)); this.f.push(r => s.has(String(r[k]))); return this; }
    is(k, v) { this.f.push(r => (r[k] == null) === (v === null)); return this; }
    gt(k, v) { this.f.push(r => r[k] > v); return this; } gte(k, v) { this.f.push(r => r[k] >= v); return this; } lt(k, v) { this.f.push(r => r[k] < v); return this; } lte(k, v) { this.f.push(r => r[k] <= v); return this; }
    single() { this.one = true; return this; } maybeSingle() { this.one = true; return this; }
    run() {
      const all = rowsOf(this.t), hit = all.filter(r => this.f.every(f => f(r)));
      let data = hit;
      if (this.op === 'update') hit.forEach(r => Object.assign(r, this.v, { updated_at: nowIso() }));
      if (this.op === 'delete') { if (D[this.t]) D[this.t] = D[this.t].filter(r => !hit.includes(r)); data = []; }
      if (this.op === 'upsert') {
        if (!D[this.t]) return { data: null, error: { message: DEMO_MSG } };
        data = this.v.map(v => { const have = v.id && D[this.t].find(r => r.id === v.id);
          if (have) return Object.assign(have, v, { updated_at: nowIso() });
          const r = Object.assign({ id: crypto.randomUUID(), household_id: 'demo', seq: String(Date.now()) }, v, { updated_at: nowIso() }); D[this.t].push(r); return r; });
      }
      return { data: this.one ? (data[0] || null) : data, error: null };
    }
    then(ok, bad) { return Promise.resolve().then(() => this.run()).then(ok, bad); }
  }
  const no = async () => ({ data: null, error: { message: DEMO_MSG } });
  return { from: (t) => new Q(t), rpc: no, channel: () => ({ on() { return this; }, subscribe() {} }),
    functions: { invoke: no }, auth: { getSession: async () => ({ data: { session: null } }), signOut: async () => ({}), updateUser: no, resetPasswordForEmail: no } };
}

// ---------------- sign in, family ----------------
let changeCb = () => {};
export function onChange(fn) { changeCb = fn; }
export async function session() { const { data } = await sb.auth.getSession(); return data.session; }
export async function signIn(email, password) { const { error } = await sb.auth.signInWithPassword({ email, password }); if (error) throw error.message; }
export async function signUp(email, password) {
  const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin + location.pathname } });
  if (error) throw error.message;
  return !!data.session;   // false = confirm the email first
}
export async function signInWithGoogle() {
  const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + location.pathname } });
  if (error) throw /not enabled|unsupported provider/i.test(error.message) ? 'Google sign-in is not switched on yet' : error.message;
}
export async function signOut() { if (DEMO) return exitDemo(); await sb.auth.signOut(); try { localStorage.removeItem(STORE); localStorage.removeItem('v2-cache'); localStorage.removeItem('v2-outbox'); } catch (e) {} location.reload(); }
export async function resetPassword(email) { const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }); if (error) throw error.message; }
export async function setPassword(p) { const { error } = await sb.auth.updateUser({ password: p }); if (error) throw error.message; }

// returns 'ready' | 'no-family' | 'signed-out'
export async function start() {
  if (isDemo()) { await loadDemo(); return 'ready'; }
  const s = await session();
  if (!s) return 'signed-out';
  if (!restore(s.user.id)) { D = blank(); D.uid = s.user.id; }
  if (!D.hid) {
    const { data, error } = await sb.from('members').select('household_id, person, role').eq('user_id', s.user.id).limit(1);
    if (error) { if (D.hid) return 'ready'; throw error.message; }
    if (!data.length) return 'no-family';
    D.hid = data[0].household_id; D.person = data[0].person; save();
  }
  sync().then(() => changeCb()).catch(() => {});
  listen();
  return 'ready';
}
export async function createFamily(name, person) {
  const { data, error } = await sb.rpc('create_household', { p_name: name || 'My family', p_person: person || 'Me' });
  if (error) throw error.message;
  D = blank(); D.uid = (await session()).user.id; D.hid = data; D.person = person || 'Me'; save();
  await sync();
  return data;
}
export async function joinFamily(code) {
  const { data, error } = await sb.rpc('join_household', { p_code: code });
  if (error) throw error.message;
  D = blank(); D.uid = (await session()).user.id; D.hid = data;
  const { data: m } = await sb.from('members').select('person').eq('user_id', D.uid).eq('household_id', data).single();
  D.person = (m && m.person) || 'Me'; save();
  await sync();
  return data;
}
export async function invite(person) { const { data, error } = await sb.rpc('create_invite', { p_household: D.hid, p_person: person || 'Member' }); if (error) throw error.message; return data; }
export async function newShortcutKey(label) { const { data, error } = await sb.rpc('new_ingest_key', { p_household: D.hid, p_label: label || 'iPhone' }); if (error) throw error.message; return data; }
export async function myKeys() { const { data } = await sb.from('ingest_keys').select('id, label, created_at, last_used_at, revoked_at').order('created_at'); return data || []; }
export async function revokeKey(id) { const { error } = await sb.from('ingest_keys').update({ revoked_at: nowIso() }).eq('id', id); if (error) throw error.message; }
// any small family setting (shop logos chosen by the family, …)
export function getSetting(k) { return ((D.household && D.household.settings) || {})[k]; }
export async function setSetting(k, v) {
  const s = Object.assign({}, (D.household && D.household.settings) || {}, { [k]: v });
  if (JSON.stringify(s).length > 400000) throw 'Too much saved · remove a few logos first';
  const { data, error } = await sb.from('households').update({ settings: s }).eq('id', D.hid).select().single();
  if (error) throw error.message;
  D.household = Object.assign({}, D.household, data && data.id ? data : {}, { settings: s }); save(); return true;
}
// bills: ones added by hand, and detected ones the family said are not bills
export function billSettings() { const st = (D.household && D.household.settings) || {}; return { bills: st.bills || [], ignore: st.billsIgnore || [] }; }
export async function setBillSettings(bills, ignore) {
  const s = Object.assign({}, (D.household && D.household.settings) || {});
  if (bills) s.bills = bills.slice(0, 60); if (ignore) s.billsIgnore = ignore.slice(-200);
  const { data, error } = await sb.from('households').update({ settings: s }).eq('id', D.hid).select().single();
  if (error) throw error.message;
  D.household = Object.assign({}, D.household, data && data.id ? data : {}, { settings: s }); save(); return true;
}
// L22: the family's savings challenges, kept with the household so both phones see them
export function challenges() { return ((D.household && D.household.settings && D.household.settings.challenges) || []); }
export async function setChallenges(list) {
  const s = Object.assign({}, (D.household && D.household.settings) || {}, { challenges: (list || []).slice(0, 20) });
  const { data, error } = await sb.from('households').update({ settings: s }).eq('id', D.hid).select().single();
  if (error) throw (/fetch|network/i.test(error.message) ? 'You\'re offline — try again in a moment' : error.message);
  D.household = Object.assign({}, D.household, data && data.id ? data : {}, { settings: s }); save(); return s.challenges;
}
// places of payments: each person decides for their own payments (Settings → Privacy)
export function placesOn() { const off = getSetting('placesOff') || {}; return !off[D.person]; }
export async function setPlacesOn(on) {
  if (DEMO) throw DEMO_MSG;
  const off = Object.assign({}, getSetting('placesOff') || {}); if (on) delete off[D.person]; else off[D.person] = true;
  return setSetting('placesOff', off);
}
export function myPlacesCount() { return D.transactions.filter(t => t.paid_by === D.person && t.lat != null && !t.deleted_at).length; }
export async function forgetMyPlaces() {
  if (DEMO) throw DEMO_MSG;
  const { error } = await sb.from('transactions').update({ lat: null, lng: null }).eq('household_id', D.hid).eq('paid_by', D.person).not('lat', 'is', null);
  if (error) throw error.message;
  D.transactions.forEach(t => { if (t.paid_by === D.person) { t.lat = null; t.lng = null; } }); save();
  try { localStorage.removeItem('v2-cache'); } catch (e) {}
  return true;
}
// the family's shared shortcut links (iCloud), so a new phone can install them in a tap
export function familyShortcuts() { return ((D.household && D.household.settings && D.household.settings.shortcuts) || []).filter(x => x && x.link); }
export async function setFamilyShortcuts(list) {
  const clean = (list || []).map(x => ({ name: String(x.name || '').trim().slice(0, 40), link: String(x.link || '').trim() }))
    .filter(x => x.name && /^https:\/\/(www\.)?icloud\.com\/shortcuts\/[0-9a-f]{20,}/i.test(x.link)).slice(0, 12);
  const s = Object.assign({}, (D.household && D.household.settings) || {}, { shortcuts: clean });
  const { data, error } = await sb.from('households').update({ settings: s }).eq('id', D.hid).select().single();
  if (error) throw error.message;
  D.household = Object.assign({}, D.household, data && data.id ? data : {}, { settings: s }); save(); return clean;
}
export function family() { return { hid: D.hid, person: D.person, members: D.members, name: D.household && D.household.name }; }

// ---------------- catching up with the server ----------------
let syncing = null;
export function sync() { if (DEMO) return Promise.resolve(); if (!syncing) syncing = doSync().finally(() => { syncing = null; }); return syncing; }
async function doSync() {
  if (!D.hid) return;
  const [{ data: hh }, { data: mem }] = await Promise.all([
    sb.from('households').select('*').eq('id', D.hid).single(),
    sb.from('members').select('user_id, person, role').eq('household_id', D.hid),
  ]);
  if (hh) D.household = hh;
  if (mem) D.members = mem;
  // small tables are re-read whole, so rows removed on the server also disappear here
  await Promise.all(SMALL.map(async (t) => {
    const { data, error } = await sb.from(t).select('*').eq('household_id', D.hid).limit(5000);
    if (error) throw error.message;
    D[t] = data; D.synced[t] = data.reduce((m, r) => (r.updated_at > m ? r.updated_at : m), '1970-01-01T00:00:00Z');
  }));
  await Promise.all(TABLES.filter(t => !SMALL.includes(t)).map(async (t) => {
    let since = D.synced[t] || '1970-01-01T00:00:00Z';
    for (let page = 0; page < 50; page++) {
      const { data, error } = await sb.from(t).select('*').eq('household_id', D.hid).gt('updated_at', since).order('updated_at').limit(1000);
      if (error) throw error.message;
      merge(t, data);
      if (data.length) since = data[data.length - 1].updated_at;
      if (data.length < 1000) break;
    }
    D.synced[t] = since;
  }));
  save();
}
let channel = null;
function listen() {
  if (DEMO || channel || !D.hid) return;
  channel = sb.channel('family-' + D.hid);
  LIVE.forEach(t => channel.on('postgres_changes', { event: '*', schema: 'public', table: t, filter: 'household_id=eq.' + D.hid }, (p) => {
    if (p.new && p.new.id) { const row = SANDBOX ? sbxLay(t, p.new) : p.new; merge(t, [row]); save(); changeCb(t, row); }
  }));
  channel.subscribe();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) sync().then(() => changeCb()).catch(() => {}); });
}

// ---------------- writes ----------------
const OFFLINE = { offline: true };
async function put(table, rows) {   // insert or update full rows; returns saved rows
  rows = [].concat(rows).map(r => Object.assign({ household_id: D.hid }, r));
  const clean = rows.map(r => { const o = Object.assign({}, r); delete o.seq; delete o.updated_at; return o; });
  const { data, error } = await sb.from(table).upsert(clean, { defaultToNull: false }).select();
  if (error) throw (/fetch|network/i.test(error.message) ? OFFLINE : error.message);
  merge(table, data); save();
  return data;
}
async function patch(table, id, fields) {
  const { data, error } = await sb.from(table).update(fields).eq('id', id).select();
  if (error) throw (/fetch|network/i.test(error.message) ? OFFLINE : error.message);
  merge(table, data); save();
  return data[0];
}

// ---------------- names ↔ ids ----------------
const catByName = (n) => live('categories').find(c => c.name === n);
const subByName = (cid, n) => live('subcategories').find(s => s.category_id === cid && s.name === n);
async function idsFor(cat, sub) {
  const c = catByName(cat);
  if (!c) return { category_id: null, subcategory_id: null };
  if (!sub || sub === 'General') return { category_id: c.id, subcategory_id: null };
  let s = subByName(c.id, sub);
  if (!s) [s] = await put('subcategories', { category_id: c.id, name: sub, sort: 999 });
  return { category_id: c.id, subcategory_id: s.id };
}
async function ensureCategory(name, kind) {
  let c = catByName(name);
  if (c) { if (kind && c.kind !== kind) [c] = await put('categories', Object.assign({}, c, { kind })); return c; }
  const unc = catByName('Uncategorized');
  [c] = await put('categories', { name, kind: kind || 'Flexible', sort: unc ? unc.sort - 0.5 | 0 : 900 });
  return c;
}
function rulesNow() {
  const cats = byId('categories'), subs = byId('subcategories');
  return compileRules(live('rules').map(r => ({ keyword: r.keyword, category: (cats.get(r.category_id) || {}).name, subcategory: (subs.get(r.subcategory_id) || {}).name || 'General',
    display_name: r.display_name, kind: (cats.get(r.category_id) || {}).kind, sort: Number(r.sort), tags: r.tags || [], one_off: r.one_off, min_amount: r.min_amount, max_amount: r.max_amount })).filter(r => r.category));
}
// what the family's rules would file this under, as you type it (for the Add screen)
export function ruleCat(text) {
  const t = String(text || '').trim(); if (t.length < 2) return null;
  try { const c = classify({ type: 'expense', what: t, merchant: t, amount: 0 }, rulesNow()); return c && !NO_CAT.includes(c.category) && c.category !== 'Uncategorized' ? { cat: c.category, sub: c.subcategory } : null; }
  catch (e) { return null; }
}
// the category the shop rules give each payment (payments a person categorised keep theirs); saves what changed
async function recategorize(only) {
  const rules = rulesNow();
  const changed = [];
  for (const t of live('transactions')) {
    if (only && !only.includes(t.id)) continue;
    if (t.category_set_by === 'person') {   // filed by you: only #hashtags are picked up
      const tg = cleanTags([...(t.tags || []), ...tagsIn(String(t.what || '') + ' ' + String(t.note || ''))]);
      if (tg.length !== (t.tags || []).length) changed.push(Object.assign({}, t, { tags: tg }));
      continue;
    }
    const c = classify(t, rules);
    const ids = NO_CAT.includes(c.category) ? { category_id: null, subcategory_id: null } : await idsFor(c.category, c.subcategory);
    const p = {};
    if ((ids.category_id || null) !== (t.category_id || null)) p.category_id = ids.category_id;
    if ((ids.subcategory_id || null) !== (t.subcategory_id || null)) p.subcategory_id = ids.subcategory_id;
    if (c.display && t.merchant && t.merchant !== c.display && t.type !== 'transfer') { p.merchant = c.display; if (!String(t.raw || '').trim()) p.raw = 'Original name: ' + t.merchant; }
    if (!t.one_off && (c.oneoff || ONEOFF_WORDS.test(String(t.what || '') + ' ' + String(t.note || '')))) p.one_off = true;
    const want = cleanTags([...(t.tags || []), ...(c.tags || []), ...tagsIn(String(t.what || '') + ' ' + String(t.note || ''))]);   // rule tags + #hashtags, only added
    if (want.length !== (t.tags || []).length) p.tags = want;
    if (Object.keys(p).length) changed.push(Object.assign({}, t, p));
  }
  for (let i = 0; i < changed.length; i += 300) await put('transactions', changed.slice(i, i + 300));
  return changed.length;
}
const NO_CAT = ['Income', 'Cash', 'Own transfer', 'Uncategorized'];

// ---------------- payments in the shape the screens use ----------------
const otherPerson = () => (D.members.find(m => m.person !== D.person) || {}).person || 'Wife';
const byLabel = (paid) => (!paid || paid === D.person ? 'Me' : 'Wife');
const byPerson = (by) => (by === 'Wife' ? otherPerson() : D.person || 'Me');
function catOf(t, cats, subs) {
  const c = cats.get(t.category_id), s = subs.get(t.subcategory_id);
  if (c) return [c.name, s ? s.name : 'General'];
  if (t.type === 'income') return ['Income', 'General'];
  if (['ATM withdrawal', 'Cash deposit', 'Cash found'].includes(t.merchant)) return ['Cash', t.merchant];
  if (t.merchant === 'Between my cards') return ['Own transfer', 'Between my cards'];
  return ['Uncategorized', 'Unmapped'];
}
function forWho(t, cat) {
  const set = String(t.for_whom || '').trim();
  if (['Me', 'Wife', 'Child', 'Family'].includes(set)) return set;
  const mine = norm_(String(t.what || '') + ' ' + String(t.note || ''));
  if (/(^| )(for me|myself|ozum|ozume|mene|для себя)( |$)/.test(mine)) return 'Me';
  if (/(^| )(wife|for wife|heyat yoldas\S*|yoldasim\S*|xanim\S*|жен\S*)( |$)/.test(mine)) return 'Wife';
  if (/(^| )(usaq\S*|child|kid|kids|bala\S*|oglum\S*|qizim\S*|ребен\S*|дет\S*)( |$)/.test(mine)) return 'Child';
  if (cat === 'Kids') return 'Child';
  if (cat === 'Work') return 'Me';
  return 'Family';
}
function rec(t, cats = byId('categories'), subs = byId('subcategories')) {
  const [cat, sub] = catOf(t, cats, subs);
  const person = t.category_set_by === 'person';
  return {
    // L7: a spread payment counts 1/N here; the app adds the other N−1 parts in the months after (full = what was paid)
    row: Number(t.seq), id: t.id, ts: new Date(t.ts).getTime(), amount: Number(t.amount) / (Number(t.spread_months) > 1 ? Number(t.spread_months) : 1), cur: 'AZN',
    full: Number(t.amount), spreadN: Number(t.spread_months) > 1 ? Number(t.spread_months) : 0, reviewed: t.reviewed !== false,
    where: t.merchant || '', what: t.what || '', note: t.note || '', cat, sub,
    manCat: person ? cat : '', manSub: person && sub !== 'General' ? sub : '',
    card: t.card || '', source: t.source || '', type: t.type, oneoff: !!t.one_off, tags: Array.isArray(t.tags) ? t.tags : [],
    forWho: forWho(t, cat), forSet: !!String(t.for_whom || '').trim(), by: byLabel(t.paid_by),
    orig: t.orig_currency ? (Number(t.orig_amount) + ' ' + t.orig_currency) : '',
    lat: t.lat == null ? null : Number(t.lat), lng: t.lng == null ? null : Number(t.lng),
    splitTotal: t.split_total == null ? 0 : Number(t.split_total), splitOf: t.split_of ? Number((byId('transactions').get(t.split_of) || {}).seq || 0) : 0,
  };
}
const txBySeq = (row) => live('transactions').find(t => Number(t.seq) === Number(row));
function needTx(row) { const t = txBySeq(row); if (!t) throw 'This payment was changed on another phone — pull down to refresh'; return t; }

// ---------------- the app's functions (same names and answers as the Google script) ----------------
const API = {
  async apiData() {
    const cats = byId('categories'), subs = byId('subcategories');
    const tx = live('transactions').map(t => rec(t, cats, subs)).sort((a, b) => a.ts - b.ts);
    // a category with subcategory budgets: its budget IS their sum (one number on every screen)
    const subTotal = (cid) => live('budgets').filter(x => x.category_id === cid && x.subcategory_id && !x.month).reduce((a, x) => a + (Number(x.amount) || 0), 0);
    const budget = live('categories').slice().sort((a, b) => a.sort - b.sort).map(c => {
      const b = live('budgets').find(x => x.category_id === c.id && !x.subcategory_id && !x.month), st = subTotal(c.id);
      return { cat: c.name, amount: st > 0 ? Math.round(st * 100) / 100 : b ? Number(b.amount) : 0, type: c.kind };
    });
    const subBudget = live('budgets').filter(b => b.subcategory_id && !b.month && Number(b.amount) > 0).map(b => ({ cat: (cats.get(b.category_id) || {}).name, sub: (subs.get(b.subcategory_id) || {}).name, amount: Number(b.amount) })).filter(x => x.cat && x.sub);
    const subMap = {};
    live('subcategories').forEach(s => { const c = cats.get(s.category_id); if (c && !c.deleted_at) (subMap[c.name] = subMap[c.name] || []).push(s.name); });
    tx.forEach(t => { if (t.sub && t.sub !== 'General') { const l = subMap[t.cat] = subMap[t.cat] || []; if (!l.includes(t.sub)) l.push(t.sub); } });
    Object.keys(subMap).forEach(c => subMap[c].sort((a, b) => a.localeCompare(b)));
    const lastAuto = tx.filter(t => String(t.source).split('+').some(x => AUTO_SOURCES.includes(x))).reduce((m, t) => Math.max(m, t.ts), 0);
    const since = Date.now() - 30 * DAY;
    const skipped = live('skipped').filter(x => x.status === 'new' && new Date(x.ts).getTime() >= since && x.text && x.text !== '(empty)')
      .sort((a, b) => new Date(b.ts) - new Date(a.ts)).slice(0, 60)
      .map(x => ({ ts: new Date(x.ts).getTime(), source: x.source || '', text: x.text, status: '', reason: x.reason || skipReason_({ text: x.text }), amount: (parseSms_(x.text) || {}).amount || null }));
    return {
      tx, budget, subBudget, cashLeft: cashLeft(tx), updated: Date.now(), version: 'v2', skipped,
      notDup: (D.household && D.household.settings && D.household.settings.notDup) || [],
      pay: Number((D.household && D.household.settings && D.household.settings.pay) || 0),
      cardInfo: live('cards').map(c => ({ last4: c.last4, label: c.label || '', person: c.person || '' })),
      balances: live('cards').filter(c => c.balance !== null && c.balance !== undefined).map(c => ({ card: c.last4, name: c.label || '', bal: Number(c.balance), cur: 'AZN', ts: new Date(c.balance_at || c.updated_at).getTime() })).sort((a, b) => b.ts - a.ts),
      health: { lastAuto, lastBackup: Date.now(), lastSkipped: 0, automations: true },
      catMeta: live('categories').filter(c => c.icon || c.color).map(c => ({ name: c.name, icon: c.icon || '', color: c.color || '' })),
      wishes: wishes(), goals: goals(), accounts: accounts(), worth: worth(tx), subs: subMap, items: items(), itemTypes: ITEM_TYPES.map(x => [x[0], x[1]]),
    };
  },

  async apiAdd(text, where, note, ts, opts) {
    opts = opts || {};
    const tx = buildTx_({ source: 'cash', text, where, note });
    if (!tx) throw 'No amount found — try "15 taxi"';
    const card = String(opts.card || '').trim();
    if (card && card.toLowerCase() !== 'cash') { tx.card = card.slice(0, 40); tx.source = 'manual'; }
    const when = Number(ts) > 0 && Number(ts) < Date.now() + 6e4 && Number(ts) > Date.now() - 400 * DAY ? new Date(Number(ts)) : new Date();
    const [row] = await put('transactions', { ts: when.toISOString(), amount: tx.amount, type: tx.type, merchant: tx.merchant || null, what: tx.what || null, note: tx.note || null,
      card: tx.card || null, source: tx.source, raw: tx.raw || null, paid_by: byPerson(opts.by), created_by: D.uid });
    await recategorize([row.id]);
    // a category picked by hand when adding: it wins over the rules
    const cat = String(opts.cat || '').trim();
    if (cat && tx.type === 'expense') {
      const c = await ensureCategory(cat);
      await patch('transactions', row.id, Object.assign({}, await idsFor(c.name, String(opts.sub || '').trim()), { category_set_by: 'person' }));
    }
    return rec(byId('transactions').get(row.id));
  },

  async apiUpdate(row, fp, f) {
    const t = needTx(row);
    const p = {};
    const s = (v) => String(v).trim();
    if (f.where !== undefined) p.merchant = s(f.where) || null;
    if (f.what !== undefined) p.what = s(f.what) || null;
    if (f.note !== undefined) p.note = s(f.note) || null;
    if (f.amount !== undefined && Number(f.amount) > 0) p.amount = Number(f.amount);
    if (f.type && /^(expense|income|transfer)$/.test(f.type)) p.type = f.type;
    if (f.oneoff !== undefined) p.one_off = !!f.oneoff;
    if (f.by !== undefined) p.paid_by = byPerson(f.by);
    if (f.ts !== undefined) { const d = new Date(f.ts); if (!isNaN(d) && d.getFullYear() > 2000 && d.getTime() < Date.now() + 864e5) p.ts = d.toISOString(); }   // a payment added late or with the wrong day
    if (f.card !== undefined) { const c = s(f.card); p.card = /^cash$/i.test(c) ? 'Cash' : /^\*?\d{4}$/.test(c) ? '*' + c.replace('*', '') : (c || null); }   // fix card ↔ cash, or which card
    if (f.spread !== undefined) p.spread_months = Number(f.spread) >= 2 && Number(f.spread) <= 36 ? Math.round(Number(f.spread)) : null;
    p.reviewed = true;   // looked at and saved: nothing left to review
    if (f.tags !== undefined) p.tags = cleanTags([...[].concat(f.tags || []), ...tagsIn((f.what !== undefined ? f.what : t.what || '') + ' ' + (f.note !== undefined ? f.note : t.note || ''))]);
    if (f.forWho !== undefined) p.for_whom = ['Me', 'Wife', 'Child', 'Family'].includes(f.forWho) ? f.forWho : null;
    if (f.manCat !== undefined) {
      if (s(f.manCat)) { const c = await ensureCategory(s(f.manCat)); Object.assign(p, await idsFor(c.name, s(f.manSub || '')), { category_set_by: 'person' }); }
      else p.category_set_by = 'rule';
    } else if (f.manSub !== undefined && t.category_set_by === 'person' && t.category_id) {
      Object.assign(p, await idsFor(byId('categories').get(t.category_id).name, s(f.manSub)));
    }
    // "Always use this category for this shop": a rule from the name the bank/Apple Pay used
    let learned = '';
    if (f.remember) {
      const oldWhere = String(t.merchant || '').trim();
      const newWhere = f.where !== undefined ? s(f.where) : oldWhere;
      const raw = String(t.raw || '');
      const kwFrom = /^Original name: /.test(raw) ? raw.replace(/^Original name: /, '') : (oldWhere || newWhere);
      const cur = rec(t);
      const cat = s(f.manCat || '') || cur.cat;
      const sub = s(f.manSub || '') || (f.manCat ? '' : cur.sub);
      const kw = cat && !NO_CAT.includes(cat) && t.type !== 'transfer' ? merchantKeyword_(kwFrom) : '';
      if (kw) {
        const ids = await idsFor(cat, sub || 'General');
        const have = D.rules.find(r => r.keyword === kw && r.min_amount == null && r.max_amount == null);
        await put('rules', Object.assign(have ? { id: have.id } : {}, { keyword: kw, category_id: ids.category_id, subcategory_id: ids.subcategory_id,
          display_name: newWhere !== oldWhere ? newWhere : (have && !have.deleted_at ? have.display_name : null), mine: true, sort: -Math.floor(Date.now() / 1000), deleted_at: null }));
        if (newWhere !== oldWhere && !raw.trim()) p.raw = 'Original name: ' + oldWhere;
        p.category_set_by = 'rule'; delete p.category_id; delete p.subcategory_id;
        learned = kw;
      }
    }
    // L11 categories that learn: the second time you put the same shop in the same category, the app makes the rule itself
    let auto = '';
    if (!learned && p.category_set_by === 'person' && p.category_id && t.type === 'expense') {
      const raw = String(t.raw || '');
      const kw = merchantKeyword_(/^Original name: /.test(raw) ? raw.replace(/^Original name: /, '') : String(t.merchant || ''));
      const have = kw ? live('rules').find(r => r.keyword === kw && r.min_amount == null && r.max_amount == null) : null;
      if (kw && kw.length >= 3 && !(have && have.category_id === p.category_id && (have.subcategory_id || null) === (p.subcategory_id || null))) {
        const kwOf = (x) => { const r2 = String(x.raw || ''); return merchantKeyword_(/^Original name: /.test(r2) ? r2.replace(/^Original name: /, '') : String(x.merchant || '')); };
        const before = live('transactions').filter(x => x.id !== t.id && x.category_set_by === 'person' && x.category_id === p.category_id && x.type === 'expense' && kwOf(x) === kw);
        if (before.length >= 1) {
          await put('rules', Object.assign(have ? { id: have.id } : {}, { keyword: kw, category_id: p.category_id, subcategory_id: p.subcategory_id || null,
            display_name: have ? have.display_name : null, mine: true, learned: true, sort: -Math.floor(Date.now() / 1000), deleted_at: null }));
          auto = kw;
        }
      }
    }
    await patch('transactions', t.id, p);
    if (learned || auto) await recategorize(); else await recategorize([t.id]);
    const out = rec(byId('transactions').get(t.id));
    if (learned) out.learned = learned;
    if (auto) { out.autoLearned = auto; out.ruleId = (live('rules').find(r => r.keyword === auto && r.learned) || {}).id; }
    return out;
  },

  // L1: "looks right" for one or many automatic payments
  async apiReview(rows) {
    const ids = [].concat(rows).map(r => (txBySeq(r) || {}).id).filter(Boolean);
    if (!ids.length) return 0;
    const { data, error } = await sb.from('transactions').update({ reviewed: true }).in('id', ids).select();
    if (error) throw (/fetch|network/i.test(error.message) ? OFFLINE : error.message);
    merge('transactions', data); save(); return data.length;
  },
  async apiDelete(row) { const t = needTx(row); await patch('transactions', t.id, { deleted_at: nowIso() }); return true; },
  // undo a delete (the row is still here, only marked deleted)
  async apiRestore(row) { const t = D.transactions.find(r => Number(r.seq) === Number(row)); if (!t) throw 'That payment is gone — pull down to refresh'; const u = await patch('transactions', t.id, { deleted_at: null }); return rec(u); },

  async apiMerge(keep, drop) {
    const a = needTx(keep.row), b = needTx(drop.row);
    if (a.id === b.id) throw 'Same payment';
    const p = {};
    ['merchant', 'what', 'note', 'card', 'raw', 'for_whom'].forEach(k => { if (!String(a[k] || '').trim() && String(b[k] || '').trim()) p[k] = b[k]; });
    if (a.category_set_by !== 'person' && b.category_set_by === 'person') Object.assign(p, { category_id: b.category_id, subcategory_id: b.subcategory_id, category_set_by: 'person' });
    if (!a.one_off && b.one_off) p.one_off = true;
    p.source = String(a.source || '').split('+').concat(String(b.source || '').split('+')).filter((x, i, l) => x && l.indexOf(x) === i).join('+');
    await patch('transactions', a.id, p);
    await patch('transactions', b.id, { deleted_at: nowIso() });
    await recategorize([a.id]);
    return rec(byId('transactions').get(a.id));
  },
  // ---------- settings: family, people, cards, categories, shop rules ----------
  apiSettings() {
    const cats = byId('categories'), subs = byId('subcategories'), tx = live('transactions');
    const nCat = {}, nSub = {}; tx.forEach(t => { if (t.category_id) nCat[t.category_id] = (nCat[t.category_id] || 0) + 1; if (t.subcategory_id) nSub[t.subcategory_id] = (nSub[t.subcategory_id] || 0) + 1; });
    return {
      family: (D.household && D.household.name) || '', me: D.person, owner: (D.members.find(m => m.user_id === D.uid) || {}).role === 'owner',
      people: D.members.map(m => ({ person: m.person, role: m.role, me: m.user_id === D.uid })),
      cards: (() => { const known = live('cards').map(c => ({ id: c.id, last4: c.last4, label: c.label || '', person: c.person || '', n: tx.filter(t => String(t.card || '').includes(c.last4)).length }));
        const seen = {}; tx.forEach(t => { const d = String(t.card || '').replace(/\D/g, ''); if (d.length === 4 && !known.some(k => k.last4 === d)) seen[d] = (seen[d] || 0) + 1; });   // cards seen in payments but never named yet
        return known.concat(Object.keys(seen).map(d => ({ id: '', last4: d, label: '', person: '', n: seen[d] }))).sort((a, b) => b.n - a.n); })(),
      categories: live('categories').slice().sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name)).map(c => ({ id: c.id, name: c.name, kind: c.kind, icon: c.icon || '', color: c.color || '', n: nCat[c.id] || 0,
        subs: live('subcategories').filter(x => x.category_id === c.id).sort((a, b) => a.name.localeCompare(b.name)).map(x => ({ id: x.id, name: x.name, n: nSub[x.id] || 0 })) })),
      rules: live('rules').slice().sort((a, b) => a.keyword.localeCompare(b.keyword)).map(x => ({ id: x.id, keyword: x.keyword, cat: (cats.get(x.category_id) || {}).name || '', sub: (subs.get(x.subcategory_id) || {}).name || '', display: x.display_name || '', mine: x.mine,
        tags: x.tags || [], oneoff: !!x.one_off, min: x.min_amount == null ? '' : Number(x.min_amount), max: x.max_amount == null ? '' : Number(x.max_amount), learned: !!x.learned })),
    };
  },
  async apiRenameFamily(name) {
    name = String(name || '').trim().slice(0, 60); if (!name) throw 'Give the family a name';
    const { data, error } = await sb.from('households').update({ name }).eq('id', D.hid).select().single(); if (error) throw error.message;
    D.household = Object.assign({}, D.household, data && data.id ? data : { name }); save(); return name;
  },
  // renaming a person also renames "paid by" on their payments and cards, so nothing is lost
  async apiRenamePerson(old, name) {
    name = String(name || '').trim().slice(0, 40); if (!name) throw 'Type a name';
    if (D.members.some(m => m.person === name && m.person !== old)) throw 'Someone in the family already has that name';
    const m = D.members.find(x => x.person === old); if (!m) throw 'Not found';
    const { error } = await sb.from('members').update({ person: name }).eq('household_id', D.hid).eq('user_id', m.user_id); if (error) throw (/permission|policy|row-level/i.test(error.message) ? 'Only the family owner can rename people' : error.message);
    await sb.from('transactions').update({ paid_by: name }).eq('household_id', D.hid).eq('paid_by', old);
    await sb.from('cards').update({ person: name }).eq('household_id', D.hid).eq('person', old);
    if (D.person === old) D.person = name;
    m.person = name; save(); await sync(); return true;
  },
  async apiSaveCard(c) {
    if (!c.id) {   // a new card, or one only seen in payments: last 4 digits, a name, whose
      const d = String(c.last4 || '').replace(/\D/g, ''); if (d.length !== 4) throw 'Type the last 4 digits';
      const old = D.cards.find(x => x.last4 === d);   // also a removed one: bring it back
      const f = { label: String(c.label || '').trim().slice(0, 40) || null, person: String(c.person || '').trim() || null };
      if (old) await patch('cards', old.id, Object.assign(f, { deleted_at: null })); else await put('cards', Object.assign({ last4: d }, f));
      return true;
    }
    const have = live('cards').find(x => x.id === c.id); if (!have) throw 'Card not found';
    if (c.remove) { await patch('cards', have.id, { deleted_at: nowIso() }); return true; }
    await patch('cards', have.id, { label: String(c.label || '').trim().slice(0, 40) || null, person: String(c.person || '').trim() || null }); return true;
  },
  async apiSaveCategory(c) {
    const KINDS = ['Fixed', 'Flexible', 'Saving', 'Repayment', 'Reimbursable', 'Transfer'];
    const have = c.id ? live('categories').find(x => x.id === c.id) : null;
    if (c.remove || c.mergeInto) {
      if (!have) throw 'Not found';
      const into = c.mergeInto ? live('categories').find(x => x.id === c.mergeInto) : null;
      const used = live('transactions').some(t => t.category_id === have.id);
      if (used && !into) throw 'It has payments · move them to another category first';
      if (into) {
        // its subcategories go along (same name joins the target's one), then payments and shop rules follow
        for (const sc of live('subcategories').filter(x => x.category_id === have.id)) {
          const same = live('subcategories').find(x => x.category_id === into.id && x.name.toLowerCase() === sc.name.toLowerCase());
          const to = same || (await put('subcategories', { category_id: into.id, name: sc.name }))[0];
          await sb.from('transactions').update({ category_id: into.id, subcategory_id: to.id }).eq('household_id', D.hid).eq('subcategory_id', sc.id);
          await sb.from('rules').update({ category_id: into.id, subcategory_id: to.id }).eq('household_id', D.hid).eq('subcategory_id', sc.id);
        }
        await sb.from('transactions').update({ category_id: into.id }).eq('household_id', D.hid).eq('category_id', have.id);
        await sb.from('rules').update({ category_id: into.id }).eq('household_id', D.hid).eq('category_id', have.id);
      }
      await sb.from('budgets').delete().eq('household_id', D.hid).eq('category_id', have.id);
      await patch('categories', have.id, { deleted_at: nowIso(), name: have.name + ' (removed ' + Date.now() + ')' });
      await sync(); return true;
    }
    const name = String(c.name || '').trim().slice(0, 40); if (!name) throw 'Give it a name';
    if (live('categories').some(x => x.name.toLowerCase() === name.toLowerCase() && x.id !== c.id)) throw 'There is already a category called ' + name;
    const kind = KINDS.includes(c.kind) ? c.kind : 'Flexible';
    const row = { name, kind, icon: String(c.icon || '').trim().slice(0, 8) || null, color: /^#[0-9a-f]{6}$/i.test(c.color || '') ? c.color : null };
    if (have) await patch('categories', have.id, row);
    else await put('categories', Object.assign(row, { sort: live('categories').reduce((mx, x) => Math.max(mx, x.sort), 0) + 1 }));
    return true;
  },
  async apiSaveSub(x) {
    const have = x.id ? live('subcategories').find(s => s.id === x.id) : null;
    if (x.remove || x.mergeInto) {
      if (!have) throw 'Not found';
      const into = x.mergeInto ? live('subcategories').find(s => s.id === x.mergeInto) : null;
      await sb.from('transactions').update({ subcategory_id: into ? into.id : null, category_id: into ? into.category_id : have.category_id }).eq('household_id', D.hid).eq('subcategory_id', have.id);
      await sb.from('rules').update({ subcategory_id: into ? into.id : null }).eq('household_id', D.hid).eq('subcategory_id', have.id);
      await sb.from('budgets').delete().eq('household_id', D.hid).eq('subcategory_id', have.id);
      await patch('subcategories', have.id, { deleted_at: nowIso(), name: have.name + ' (removed ' + Date.now() + ')' });
      await sync(); return true;
    }
    const name = String(x.name || '').trim().slice(0, 40); if (!name) throw 'Give it a name';
    const catId = have ? have.category_id : x.catId;
    if (live('subcategories').some(s => s.category_id === catId && s.name.toLowerCase() === name.toLowerCase() && s.id !== x.id)) throw 'That subcategory already exists';
    if (have) await patch('subcategories', have.id, { name }); else await put('subcategories', { category_id: catId, name });
    return true;
  },
  async apiSaveRule(x) {
    const have = x.id ? live('rules').find(r => r.id === x.id) : null;
    if (x.remove) { if (have) await patch('rules', have.id, { deleted_at: nowIso(), keyword: have.keyword + ' (removed ' + Date.now() + ')' }); return 0; }
    const keyword = String(x.keyword || '').trim().toLowerCase().slice(0, 60); if (keyword.length < 2) throw 'Type a word from the shop name';
    const ids = await idsFor(x.cat, x.sub || ''); if (!ids.category_id) throw 'Pick a category';
    const num = (v) => v === '' || v == null || isNaN(Number(String(v).replace(',', '.'))) ? null : Math.max(0, Number(String(v).replace(',', '.')));
    const row = { keyword, category_id: ids.category_id, subcategory_id: ids.subcategory_id, display_name: String(x.display || '').trim().slice(0, 60) || null, mine: true,
      tags: cleanTags(String(x.tags || '').split(/[\s,]+/)), one_off: !!x.oneoff, min_amount: num(x.min), max_amount: num(x.max), learned: false };
    if (row.min_amount != null && row.max_amount != null && row.min_amount > row.max_amount) throw 'The "from" amount is bigger than "up to"';
    if (live('rules').some(r => r.keyword === keyword && r.id !== x.id && (r.min_amount == null ? '' : Number(r.min_amount)) === (row.min_amount == null ? '' : row.min_amount) && (r.max_amount == null ? '' : Number(r.max_amount)) === (row.max_amount == null ? '' : row.max_amount))) throw 'There is already a rule for “' + keyword + '”';
    if (have) await patch('rules', have.id, row); else await put('rules', Object.assign(row, { sort: -Math.floor(Date.now() / 1000) }));
    return await recategorize();   // payments the rules filed follow the change (ones you filed yourself stay)
  },
  async apiSetPay(v) {
    const s = Object.assign({}, (D.household && D.household.settings) || {});
    s.pay = Math.max(0, Math.round(Number(v) || 0));
    const { data, error } = await sb.from('households').update({ settings: s }).eq('id', D.hid).select().single();
    if (error) throw error.message;
    D.household = Object.assign({}, D.household, data && data.id ? data : {}, { settings: s }); save();
    return s.pay;
  },
  // ---- Fair split: keep your share on the payment, each other person's share becomes "Paid for others › name" ----
  // split one payment into parts by category: each part becomes its own payment (same time, shop and card);
  // the original keeps what's left, in its own category. Parts may also name a person (older splits: their share is owed to you).
  async apiSplit(row, parts) {
    const t = needTx(row);
    if (t.type !== 'expense') throw 'Only payments can be split';
    const total = Number(t.split_total || t.amount);
    const kids = live('transactions').filter(x => x.split_of === t.id);   // re-splitting replaces the earlier parts
    if (kids.length) await put('transactions', kids.map(x => Object.assign({}, x, { deleted_at: nowIso() })));
    parts = (parts || []).map(p => ({ cat: String(p.cat || '').trim(), sub: String(p.sub || '').trim(), person: String(p.person || '').trim().slice(0, 40), amount: r2(Number(String(p.amount).replace(',', '.')) || 0) }))
      .filter(p => (p.cat || p.person) && p.amount > 0);
    const out = r2(parts.reduce((a, p) => a + p.amount, 0));
    if (out >= total) throw 'The parts add up to the whole payment · leave something in the original category';
    if (!parts.length) { await patch('transactions', t.id, { amount: total, split_total: null }); return rec(byId('transactions').get(t.id)); }
    const where = t.merchant || t.what || 'a payment';
    let reimb = null;
    for (const p of parts) {
      let ids, note;
      if (p.cat) { if (!catByName(p.cat)) throw 'Unknown category: ' + p.cat; ids = await idsFor(p.cat, p.sub); note = `Part of ${money_(total)} at ${where}`; }
      else { reimb = reimb || live('categories').find(c => c.kind === 'Reimbursable') || await ensureCategory('Paid for others', 'Reimbursable'); ids = await idsFor(reimb.name, p.person); note = `Their share of ${money_(total)} at ${where}`; }
      await put('transactions', { ts: t.ts, amount: p.amount, type: 'expense', merchant: t.merchant, what: t.what, card: t.card, source: 'split', paid_by: t.paid_by, one_off: t.one_off,
        note, category_id: ids.category_id, subcategory_id: ids.subcategory_id, category_set_by: 'person', split_of: t.id, created_by: D.uid });
    }
    await patch('transactions', t.id, { amount: r2(total - out), split_total: total });
    return rec(byId('transactions').get(t.id));
  },
  // someone paid you back: money in, under "Paid for others › name" (not counted as income)
  async apiSettle(person, amount, card) {
    const v = r2(Number(String(amount).replace(',', '.')) || 0); if (!(v > 0)) throw 'Type the amount';
    const cat = live('categories').find(c => c.kind === 'Reimbursable') || await ensureCategory('Paid for others', 'Reimbursable');
    const ids = await idsFor(cat.name, String(person).trim());
    const c = String(card || 'Cash');
    // paid back to a card: the bank's message already brought that money in as income · re-label that payment instead of adding a second one
    if (c.toLowerCase() !== 'cash') {
      const since = Date.now() - 30 * 864e5;
      const got = live('transactions').filter(t => t.type === 'income' && new Date(t.ts).getTime() >= since && Math.abs(Number(t.amount) - v) < 0.01 && t.category_id !== cat.id)
        .sort((x, y) => new Date(y.ts) - new Date(x.ts))[0];
      if (got) { await patch('transactions', got.id, { category_id: ids.category_id, subcategory_id: ids.subcategory_id, category_set_by: 'person', note: got.note || 'Paid back' });
        return rec(byId('transactions').get(got.id)); }
    }
    const [row] = await put('transactions', { ts: nowIso(), amount: v, type: 'income', what: 'Paid back', merchant: String(person).trim(), card: c.toLowerCase() === 'cash' ? null : c,
      source: c.toLowerCase() === 'cash' ? 'cash' : 'manual', note: 'Paid back', category_id: ids.category_id, subcategory_id: ids.subcategory_id, category_set_by: 'person', created_by: D.uid });
    return rec(byId('transactions').get(row.id));
  },
  async apiNotDup(k) { return API.apiNotDupMany([k]); },
  async apiNotDupMany(keys) {
    const s = Object.assign({}, (D.household && D.household.settings) || {});
    const list = (s.notDup || []).slice();
    (keys || []).forEach(k => { if (!list.includes(String(k))) list.push(String(k)); });
    s.notDup = list.slice(-500);
    const { data, error } = await sb.from('households').update({ settings: s }).eq('id', D.hid).select().single();
    if (error) throw error.message;
    D.household = Object.assign({}, D.household, data && data.id ? data : {}, { settings: s }); save();
    return true;
  },

  // ---- Review: messages that were not recorded ----
  async apiDismissSkipped(ts) { const x = skippedAt(ts); await patch('skipped', x.id, { status: 'dismissed' }); return true; },
  async apiDismissAllSkipped() {
    const list = live('skipped').filter(x => x.status === 'new');
    for (let i = 0; i < list.length; i += 300) await put('skipped', list.slice(i, i + 300).map(x => Object.assign({}, x, { status: 'dismissed' })));
    return list.length;
  },
  async apiRecordSkipped(ts, amount, type) {
    const x = skippedAt(ts);
    const p = parseSms_(x.text) || {};
    const amt = Number(amount) > 0 ? Number(amount) : p.amount;
    if (!amt) throw 'No amount found — type the amount';
    const [row] = await put('transactions', { ts: x.ts, amount: Math.abs(amt), type: /^(expense|income)$/.test(type || '') ? type : (p.type || 'expense'),
      merchant: p.merchant || null, what: p.autoName || null, card: p.card || null, source: ['sms', 'push', 'applepay'].includes(x.source) ? x.source : 'push', raw: x.text, paid_by: D.person, created_by: D.uid });
    await recategorize([row.id]);
    await patch('skipped', x.id, { status: 'recorded' });
    return rec(byId('transactions').get(row.id));
  },

  // ---- Budgets ----
  async apiSaveBudget(list) {
    for (const x of list || []) {
      const cat = String(x.cat || '').trim(); if (!cat) continue;
      const kinds = ['Fixed', 'Flexible', 'Saving', 'Repayment', 'Reimbursable', 'Transfer'];
      const c = await ensureCategory(cat, kinds.includes(x.type) ? x.type : 'Flexible');
      // with subcategory budgets the category's amount is their sum: keep it so (only the type can change here)
      const st = live('budgets').filter(b => b.category_id === c.id && b.subcategory_id && !b.month).reduce((a, b) => a + (Number(b.amount) || 0), 0);
      await setBudget(c.id, null, st > 0 ? st : Math.max(0, Number(x.amount) || 0));
    }
    return (await API.apiData()).budget;
  },
  async apiSaveSubBudgets(list) {
    for (const x of list || []) {
      const cat = String(x.cat || '').trim(), sub = String(x.sub || '').trim(); if (!cat || !sub) continue;
      const c = await ensureCategory(cat);
      const ids = await idsFor(c.name, sub);
      await setBudget(c.id, ids.subcategory_id, Math.max(0, Number(x.amount) || 0));
    }
    return (await API.apiData()).subBudget;
  },

  // ---- Goals, accounts, net worth ----
  async apiSaveGoal(g) {
    const have = live('goals').find(x => x.name === String(g.old || g.name || '').trim());
    if (g.remove) { if (have) await patch('goals', have.id, { deleted_at: nowIso() }); return goals(); }
    const name = String(g.name || '').trim(); if (!name) throw 'Give it a name';
    const Y = g.kind === 'Yearly';
    await put('goals', Object.assign(have ? { id: have.id } : {}, { name, kind: Y ? 'Yearly' : 'Goal', target: Math.max(0, Number(g.amount) || 0),
      // a yearly cost keeps what's been put aside for it when edited
      saved: Y ? (have ? Number(have.saved) || 0 : Math.max(0, Number(g.before) || 0)) : Math.max(0, Number(g.before) || 0),
      due: g.due ? new Date(Number(g.due)).toISOString().slice(0, 10) : null, notes: String(g.notes || '') || null,
      every_months: Y ? Math.min(24, Math.max(1, Math.round(Number(g.every) || 12))) : 12 }));
    return goals();
  },
  // L5: put money aside for a yearly cost (adds to what's saved for it), or mark it paid (back to zero, next due date)
  async apiPutAside(name, amount) {
    const g = live('goals').find(x => x.name === name); if (!g) throw 'That yearly cost is gone — pull down to refresh';
    const v = Number(amount) || 0;
    await patch('goals', g.id, { saved: Math.max(0, Math.round(((Number(g.saved) || 0) + v) * 100) / 100), put_at: v > 0 ? nowIso() : g.put_at });
    return goals();
  },
  async apiYearlyPaid(name) {
    const g = live('goals').find(x => x.name === name); if (!g) throw 'That yearly cost is gone — pull down to refresh';
    const every = Number(g.every_months) || 12;
    let d = g.due ? new Date(g.due + 'T12:00:00') : new Date();
    const next = new Date(d.getFullYear(), d.getMonth() + every, d.getDate(), 12);
    await patch('goals', g.id, { saved: 0, due: next.toISOString().slice(0, 10), put_at: null });
    return goals();
  },
  async apiSaveWish(w) {
    const have = w.id ? live('wishlist').find(x => x.id === w.id) : null;
    if (w.remove) { if (have) await patch('wishlist', have.id, { deleted_at: nowIso() }); return wishes(); }
    if (w.bought !== undefined && have) { await patch('wishlist', have.id, { bought_at: w.bought ? nowIso() : null }); return wishes(); }
    const name = String(w.name || '').trim(); if (!name) throw 'Give it a name';
    const num = (v) => { const n = Number(String(v == null ? '' : v).replace(',', '.')); return n > 0 ? r2(n) : null; };
    await put('wishlist', Object.assign(have ? { id: have.id } : { added_by: D.person || 'Me' }, { name: name.slice(0, 80), price: num(w.price), target: num(w.target),
      for_whom: String(w.forWho || '').trim() || null, link: /^https?:\/\//i.test(String(w.link || '').trim()) ? String(w.link).trim().slice(0, 500) : null, notes: String(w.notes || '').trim().slice(0, 300) || null }));
    return wishes();
  },
  async apiSaveAccount(a) {
    const have = live('accounts').find(x => x.name === String(a.old || a.name || '').trim());
    if (a.remove) { if (have) await patch('accounts', have.id, { deleted_at: nowIso() }); return accounts(); }
    const name = String(a.name || '').trim(); if (!name) throw 'Give it a name';
    const n = (v) => { const x = Number(String(v == null ? '' : v).replace(',', '.')); return x > 0 ? r2(x) : null; };
    const debt = a.kind === 'Debt';
    await put('accounts', Object.assign(have ? { id: have.id } : {}, { name, kind: debt ? 'Debt' : 'Asset', amount: Math.max(0, Number(String(a.amount).replace(',', '.')) || 0),
      monthly: debt ? n(a.monthly) : null, rate: debt ? (n(a.rate) || 0) : null }));
    return accounts();
  },
  async apiSnapshotWorth() {
    const w = worthNow(live('transactions').map(t => rec(t)));
    const d = new Date(), month = new Date(d.getFullYear(), d.getMonth(), 1);
    const iso = month.getFullYear() + '-' + String(month.getMonth() + 1).padStart(2, '0') + '-01';
    const have = live('worth_months').find(x => x.month === iso);
    await put('worth_months', Object.assign(have ? { id: have.id } : {}, { month: iso, cards: w.cards, cash: w.cash, assets: w.assets, debts: w.debts, net: w.net }));
    return worth();
  },

  // ---- Cash in pocket ----
  async apiCashCount(actual) {
    const have = r2(actual);
    if (!(have >= 0)) throw 'Type the cash you have';
    const diff = r2(cashLeft(live('transactions').map(t => rec(t))) - have);
    if (Math.abs(diff) < 0.01) return { diff: 0 };
    // missing cash = spent without logging; extra cash = cash you had from before (not income)
    const ids = diff > 0 ? await idsFor('Other', 'Misc cash') : { category_id: null, subcategory_id: null };
    const [row] = await put('transactions', { ts: nowIso(), amount: Math.abs(diff), type: diff > 0 ? 'expense' : 'transfer', what: diff > 0 ? 'Cash not tracked' : null,
      merchant: diff > 0 ? null : 'Cash found', card: 'Cash', source: 'cash', paid_by: D.person, created_by: D.uid,
      category_set_by: diff > 0 ? 'person' : 'rule', category_id: ids.category_id, subcategory_id: ids.subcategory_id });
    return { diff, record: rec(byId('transactions').get(row.id)) };
  },

  // ---- Report for one month ----
  async apiReport(y, m) { return report(Number(y), Number(m)); },

  // ---- A5/A10: everything the family has, as one file (a backup you keep) ----
  async apiExportAll() {
    const tables = ['transactions', 'categories', 'subcategories', 'budgets', 'rules', 'goals', 'accounts', 'wishlist', 'cards', 'worth_months', 'receipt_items'];
    const out = { exported_at: nowIso(), household: D.household ? { name: D.household.name, settings: D.household.settings } : null };
    tables.forEach(t => { try { out[t] = live(t); } catch (e) { out[t] = []; } });
    const blob = new Blob([JSON.stringify(out, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'budget-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    return Object.fromEntries(tables.map(t => [t, (out[t] || []).length]));
  },
  // ---- A10: delete everything this family has stored (keeps the sign-in) ----
  async apiDeleteAll(confirmWord) {
    if (String(confirmWord || '').trim().toUpperCase() !== 'DELETE') throw 'Type DELETE to confirm';
    const { error } = await sb.rpc('delete_household_data', { p_household: D.hid });
    if (error) throw error.message;
    try { localStorage.removeItem(STORE); localStorage.removeItem('v2-cache'); } catch (e) {}
    return true;
  },
  // ---- E5: delete my account (sign-in, my phone keys; my family too if I am its only member) ----
  async apiDeleteAccount(confirmWord) {
    if (DEMO) throw DEMO_MSG;
    if (String(confirmWord || '').trim().toUpperCase() !== 'DELETE') throw 'Type DELETE to confirm';
    const { error } = await sb.rpc('delete_my_account');
    if (error) throw error.message;
    try { await sb.auth.signOut({ scope: 'local' }); } catch (e) {}
    try { ['v2-db', 'v2-cache', 'v2-outbox', 'v2-auth', 'v2-welcomed', 'v2-onboard'].forEach(k => localStorage.removeItem(k)); } catch (e) {}
    return true;
  },
  // ---- E8: feedback (with who sent it, so we can answer) ----
  async apiFeedback(message, withDetails, email) {
    const m = String(message || '').trim(); if (!m) throw 'Type a message first';
    if (DEMO) return true;
    const row = { kind: 'feedback', message: m.slice(0, 4000), user_id: D.uid, email: (String(email || '').trim().slice(0, 190)) || null,
      context: withDetails ? appContext() : {} };
    const { error } = await sb.from('feedback').insert(row);
    if (error) throw error.message;
    return true;
  },
  // ---- Export: a CSV file to download ----
  async apiExport(name, csv) {
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = String(name || 'budget-export').replace(/[^\w\- ]/g, '') + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    return url;
  },

  // ---- Grocery items ----
  async apiAddItems(d) {
    d = d || {};
    const when = Number(d.ts) > 0 ? new Date(Number(d.ts)) : new Date();
    const shop = titleCase_(String(d.shop || '').trim()) || 'No receipt';
    const own = ownTypes();
    const list = (d.items || []).map(it => {
      const name = String(it.name || '').trim(), qty = Number(String(it.qty || 1).replace(',', '.')) || 1;
      const price = r2(Number(String(it.price || 0).replace(',', '.')) || 0);
      const nice = /[a-zəçşğıöü]/.test(name) ? name.charAt(0).toUpperCase() + name.slice(1) : titleCase_(itemKey_(name));
      return name && price > 0 ? { name: nice, raw: name, qty, unit: it.unit === 'kq' ? 'kq' : 'ədəd', price, total: r2(qty * price), item_type: itemType_(name, own) } : null;
    }).filter(Boolean);
    if (!list.length) throw 'Add at least one item with a price';
    const pay = d.row ? txBySeq(d.row) : null;
    const [rc] = await put('receipts', { ts: when.toISOString(), shop, number: 'manual-' + when.getTime(), total: r2(list.reduce((s, x) => s + x.total, 0)), transaction_id: pay ? pay.id : null });
    await put('receipt_items', list.map(x => Object.assign({ receipt_id: rc.id }, x)));
    if (pay && !String(pay.note || '').trim()) await patch('transactions', pay.id, { note: '🧾 ' + list.map(x => x.name).slice(0, 4).join(', ') + (list.length > 4 ? ' +' + (list.length - 4) : '') });
    return items();
  },
  // A whole receipt pasted into the app (copied from the e-kassa page): read it and save its items
  apiReadReceipt(text) {
    const s = receiptStep(null, { text, full: 'yes' });
    if (s.step !== 'done') { const n = (String(s.message).match(/(\d+) items?/) || [, '0'])[1];
      return { ok: false, part: true, message: `Only the top part so far (${n} item${n === '1' ? '' : 's'}) · the total "Cəmi" isn't in it yet. Tap 📷 Photos and add the next screenshot: it joins on.`, items: [] }; }
    const r = s.parsed;
    const why = String(s.message || '').replace(/^⚠\s*/, '').replace(/ · open the receipt in Safari.*$/, ' · copy the page again: press and hold → Select All → Copy');
    return { ok: s.ok, message: s.ok ? '' : why, shop: shopName(r.shop), total: r.total || 0, date: r.date ? r.date.getTime() : 0, no: r.no || r.fiscal || '',
      items: r.items.map(it => ({ name: titleCase_(itemKey_(it.name)), qty: it.qty, unit: it.unit, price: it.price, total: it.total })), sumOk: !!r.ok, sum: r.sum || 0, text: s.text, repaired: !!s.repaired };
  },
  async apiKeepReceiptText(text, reason) {
    await put('skipped', { ts: nowIso(), source: 'receipt-paste', text: String(text).slice(0, 45000), reason: String(reason || 'the app could not read this receipt').slice(0, 300), status: 'new' });
    return true;
  },
  async apiAddReceiptText(text) {
    const s = receiptStep(null, { text, full: 'yes' });
    if (s.step !== 'done' || !s.ok) throw (s.step !== 'done' ? 'The total ("Cəmi") is missing · copy the whole receipt' : s.message.replace(/^⚠\s*/, ''));
    const r = s.parsed;
    const when = r.date || new Date();
    if (live('receipts').some(x => Math.abs(Number(x.total) - r.total) < 0.011 && ((r.no && String(x.number) === String(r.no)) || (r.date && Math.abs(new Date(x.ts) - when) < 120000) || x.raw_text === s.text.slice(0, 45000))))
      throw 'This receipt was already added';
    const pay = r.total ? live('transactions').filter(t => t.type === 'expense' && Math.abs(Number(t.amount) - r.total) <= 0.011 && Math.abs(new Date(t.ts) - when) <= 2 * DAY)
      .sort((a, b) => Math.abs(new Date(a.ts) - when) - Math.abs(new Date(b.ts) - when))[0] : null;
    const own = ownTypes(), shop = shopName(r.shop);
    const [rc] = await put('receipts', { ts: when.toISOString(), shop, number: r.no ? String(r.no) : (r.fiscal || null), total: r.total || null, transaction_id: pay ? pay.id : null, raw_text: s.text.slice(0, 45000) });
    const list = r.items.map(it => ({ receipt_id: rc.id, name: titleCase_(itemKey_(it.name)), raw: it.name, qty: it.qty, unit: it.unit, price: it.price, total: it.total, item_type: itemType_(it.name, own) }));
    await put('receipt_items', list);
    if (pay && !String(pay.note || '').trim()) await patch('transactions', pay.id, { note: '🧾 ' + list.map(x => x.name).slice(0, 4).join(', ') + (list.length > 4 ? ' +' + (list.length - 4) : '') });
    return { items: items(), n: list.length, shop, total: r.total, linked: !!pay };
  },
  async apiDeleteReceipt(receipt, ts) {
    const rcs = live('receipts').filter(r => String(r.number || r.id) === String(receipt) && Math.abs(new Date(r.ts).getTime() - Number(ts)) < 60000);
    for (const r of rcs) {
      await put('receipt_items', live('receipt_items').filter(i => i.receipt_id === r.id).map(i => Object.assign({}, i, { deleted_at: nowIso() })));
      await patch('receipts', r.id, { deleted_at: nowIso() });
      const pay = r.transaction_id && byId('transactions').get(r.transaction_id);
      if (pay && /^🧾/.test(String(pay.note || ''))) await patch('transactions', pay.id, { note: null });
    }
    return items();
  },
  async apiSetItemType(item, type) {
    type = String(type || '').trim(); item = String(item || '').trim();
    if (!type || !item) throw 'Pick a type';
    const k = norm_(itemKey_(item));
    const have = live('item_type_rules').find(r => norm_(r.keyword) === k);
    await put('item_type_rules', Object.assign(have ? { id: have.id } : {}, { keyword: k, item_type: type }));
    const ch = live('receipt_items').filter(i => norm_(itemKey_(i.name)) === k && i.item_type !== type).map(i => Object.assign({}, i, { item_type: type }));
    for (let i = 0; i < ch.length; i += 300) await put('receipt_items', ch.slice(i, i + 300));
    return items();
  },
};

function skippedAt(ts) { const x = live('skipped').find(s => Math.abs(new Date(s.ts).getTime() - Number(ts)) < 1000); if (!x) throw 'That message is gone — refresh'; return x; }
async function setBudget(cid, sid, amount) {
  const have = live('budgets').find(b => b.category_id === cid && (b.subcategory_id || null) === (sid || null) && !b.month);
  if (have) { if (Number(have.amount) !== amount) await patch('budgets', have.id, { amount }); }
  else if (amount > 0) await put('budgets', { category_id: cid, subcategory_id: sid, amount });
}
function ownTypes() {
  const list = live('item_type_rules').map(r => ({ k: norm_(r.keyword), t: r.item_type })).sort((a, b) => b.k.length - a.k.length);
  const types = {}; list.forEach(x => types[x.t] = 1);
  return { list, types };
}
function items() {
  const rcs = byId('receipts'), tx = byId('transactions');
  return live('receipt_items').map(i => {
    const r = rcs.get(i.receipt_id); if (!r || r.deleted_at) return null;
    const pay = r.transaction_id && tx.get(r.transaction_id);
    return { ts: new Date(r.ts).getTime(), shop: r.shop || '', item: i.name, raw: i.raw || '', qty: Number(i.qty), unit: i.unit, price: Number(i.price) || 0, total: Number(i.total),
      group: i.item_type || 'Other', receipt: r.number || r.id, row: pay && !pay.deleted_at ? Number(pay.seq) : 0 };
  }).filter(Boolean).sort((a, b) => a.ts - b.ts);
}
function wishes() { return live('wishlist').map(w => ({ id: w.id, name: w.name, price: Number(w.price) || 0, target: Number(w.target) || 0, forWho: w.for_whom || '', link: w.link || '',
  notes: w.notes || '', by: w.added_by || '', bought: w.bought_at ? new Date(w.bought_at).getTime() : 0, ts: new Date(w.updated_at).getTime() })); }
function goals() { return live('goals').map(g => ({ name: g.name, kind: g.kind || 'Goal', amount: Number(g.target) || 0, before: Number(g.saved) || 0, due: g.due ? new Date(g.due).getTime() : 0, notes: g.notes || '',
  every: Number(g.every_months) || 12, putAt: g.put_at ? new Date(g.put_at).getTime() : 0 })); }
function accounts() { return live('accounts').map(a => ({ name: a.name, kind: a.kind, amount: Number(a.amount), ts: new Date(a.updated_at).getTime(),
  monthly: a.monthly == null ? 0 : Number(a.monthly), rate: a.rate == null ? 0 : Number(a.rate) })); }
function cashLeft(tx) {
  let withdrawn = 0, spent = 0;
  tx.forEach(t => {
    if (t.cat === 'Cash' && t.type === 'transfer' && t.where === 'Cash deposit') withdrawn -= t.amount;
    else if (t.cat === 'Cash' && t.type === 'transfer') withdrawn += t.amount;
    else if (t.card === 'Cash' && t.type === 'income') withdrawn += t.amount;
    else if (t.card === 'Cash' && t.type === 'expense') spent += t.amount;
  });
  return r2(withdrawn - spent);
}
function worthNow(tx) {
  const cards = live('cards').reduce((s, c) => s + (Number(c.balance) || 0), 0);
  const cash = Math.max(0, cashLeft(tx));
  const acc = accounts();
  const assets = acc.filter(a => a.kind === 'Asset').reduce((s, a) => s + a.amount, 0), debts = acc.filter(a => a.kind === 'Debt').reduce((s, a) => s + a.amount, 0);
  return { cards: r2(cards), cash: r2(cash), assets: r2(assets), debts: r2(debts), net: r2(cards + cash + assets - debts) };
}
function worth(tx) {
  return { now: worthNow(tx || live('transactions').map(t => rec(t))),
    months: live('worth_months').sort((a, b) => a.month.localeCompare(b.month)).map(w => ({ ts: new Date(w.month + 'T00:00:00').getTime(), net: Number(w.net) || 0 })).slice(-24) };
}
function report(y, m) {
  const tx = live('transactions').map(t => rec(t));
  const kind = {}; live('categories').forEach(c => kind[c.name] = c.kind);
  const typeOf = (c) => kind[c] || 'Flexible';
  const a = new Date(y, m - 1, 1).getTime(), b = new Date(y, m, 1).getTime(), p0 = new Date(y, m - 4, 1).getTime();
  // the month still running is compared with the SAME days of the months before (days 1–today), never with whole months
  const now = Date.now(), live_ = now >= a && now < b, upTo = now - a;
  const inWin = (t) => { if (!live_) return true; const d = new Date(t.ts), ms = new Date(d.getFullYear(), d.getMonth(), 1).getTime(); return t.ts - ms < upTo; };
  const inM = tx.filter(t => t.ts >= a && t.ts < b), prev = tx.filter(t => t.ts >= p0 && t.ts < a && inWin(t));
  const spend = (t) => t.type === 'expense' && ['Fixed', 'Flexible', 'Repayment'].includes(typeOf(t.cat));
  const sum = (l) => r2(l.reduce((s, t) => s + t.amount, 0));
  const byCat = (l) => { const o = {}; l.filter(spend).forEach(t => o[t.cat] = (o[t.cat] || 0) + t.amount); return o; };
  const cur = byCat(inM), old = byCat(prev);
  const first = tx.length ? Math.min(...tx.map(t => t.ts)) : a;
  const months = Math.max(1, Math.min(3, Math.round((a - Math.max(p0, first)) / (30.4 * DAY))));
  const changes = Object.keys(Object.assign({}, cur, old)).map(c => ({ cat: c, now: r2(cur[c] || 0), avg: r2((old[c] || 0) / months) }))
    .map(x => Object.assign(x, { diff: r2(x.now - x.avg) })).filter(x => Math.abs(x.diff) >= 5).sort((p, q) => Math.abs(q.diff) - Math.abs(p.diff)).slice(0, 5);
  const ofType = (k, l) => sum(l.filter(t => t.type === 'expense' && typeOf(t.cat) === k));
  const spent = inM.filter(spend);
  const oneoffs = spent.filter(t => t.oneoff).map(t => ({ what: t.what || t.where || t.cat, amount: t.amount }));
  const budgetTotal = live('categories').filter(c => ['Fixed', 'Flexible', 'Repayment'].includes(c.kind)).reduce((s, c) => {
    const bb = live('budgets').find(x => x.category_id === c.id && !x.subcategory_id && !x.month); return s + (bb ? Number(bb.amount) : 0); }, 0);
  const budgetOf = (c) => { const cc = catByName(c); const bb = cc && live('budgets').find(x => x.category_id === cc.id && !x.subcategory_id && !x.month); return bb ? Number(bb.amount) : 0; };
  const overs = Object.keys(cur).map(c => ({ cat: c, spent: r2(cur[c]), budget: budgetOf(c) })).filter(x => x.budget > 0 && x.spent > x.budget).sort((p, q) => (q.spent - q.budget) - (p.spent - p.budget));
  const top = Object.keys(cur).map(c => ({ cat: c, spent: r2(cur[c]) })).sort((p, q) => q.spent - p.spent).slice(0, 5);
  const reimbOut = sum(tx.filter(t => t.type === 'expense' && typeOf(t.cat) === 'Reimbursable')), reimbIn = sum(tx.filter(t => t.type === 'income' && typeOf(t.cat) === 'Reimbursable'));
  return { y, m, spent: sum(spent), budget: r2(budgetTotal), income: sum(inM.filter(t => t.type === 'income' && typeOf(t.cat) !== 'Reimbursable')),
    fixed: ofType('Fixed', inM), flexible: ofType('Flexible', inM), saved: ofType('Saving', inM), repaid: ofType('Repayment', inM),
    oneoff: r2(oneoffs.reduce((s, x) => s + x.amount, 0)), oneoffs: oneoffs.slice(0, 6), avg3: r2(sum(prev.filter(spend)) / months), months,
    changes, overs, top, owed: r2(reimbOut - reimbIn), payments: spent.length, sameDays: live_ ? new Date().getDate() : 0 };
}
export async function call(fn, args) {
  if (!API[fn]) throw 'Not available yet in the new app: ' + fn;
  if (fn !== 'apiData' && navigator.onLine === false) throw OFFLINE;
  return API[fn](...(args || []));
}

// ---------------- copy history from the Google Sheet ----------------
// Uses the old app's address and secret if this phone has them (same website), or the ones you paste.
export function oldSheetConfig() { try { const c = JSON.parse(localStorage.getItem('cfg') || '{}'); return c.u && c.k ? c : null; } catch (e) { return null; } }
export async function importFromSheet(cfg, progress) {
  const r = await fetch(cfg.u, { method: 'POST', body: JSON.stringify({ api: 'apiExportAll', key: cfg.k, args: [] }) }).then(x => x.json());
  if (!r || !r.ok) throw (r && (r.message || r.error)) || 'The Google script did not answer — is v28 deployed?';
  const plan = planImport(r.result, { Me: D.person, Wife: otherPerson() });
  if (plan.warnings.length && !confirm(plan.warnings.join('\n') + '\n\nImport anyway?')) throw 'Import cancelled';
  const store = {
    all: async (t) => { await sync(); return D[t].slice(); },
    insert: async (t, rows) => rows.length ? put(t, rows.map(x => { const o = Object.assign({}, x); delete o.household_id; return o; })) : [],
    update: async (t, id, p) => patch(t, id, p),
  };
  const done = await runImport(store, D.hid, plan, progress);
  await sync();
  return done;
}

// receipt screenshots sent from the iPhone (Back Tap): they wait in the database until the app reads them here
export async function receiptShotsWaiting() {
  if (isDemo() || navigator.onLine === false) return [];
  try { const { data, error } = await sb.from('receipt_shots').select('id,person,created_at').order('created_at'); return error ? [] : (data || []); } catch (e) { return []; }
}
export async function receiptShotImages(ids) { const { data, error } = await sb.from('receipt_shots').select('id,img').in('id', ids); if (error) throw error; return data || []; }
export async function deleteReceiptShots(ids) { if (!ids.length) return; const { error } = await sb.from('receipt_shots').delete().in('id', ids); if (error) throw error; }
// screenshots sent within a few minutes of each other by the same person are parts of one long receipt
export function groupShots(list, gapMin = 5) {
  const out = []; let cur = null;
  list.slice().sort((a, b) => new Date(a.created_at) - new Date(b.created_at)).forEach(x => {
    const t = +new Date(x.created_at);
    if (cur && cur.person === x.person && t - cur.last <= gapMin * 60000) { cur.ids.push(x.id); cur.last = t; }
    else { cur = { person: x.person, ids: [x.id], first: t, last: t }; out.push(cur); }
  });
  return out;
}
// several screenshots of one long receipt, top to bottom: join them the way the shortcut does (overlaps removed)
export function joinReceiptParts(texts) {
  let pend = null, s = null;
  for (const t of texts) {
    if (!String(t || '').trim()) continue;
    s = receiptStep(pend, { text: t }, Date.now());
    if (s.step === 'done') return s.text;
    pend = { text: s.text, n: s.n, ts: Date.now() };
  }
  return s ? s.text : '';
}
// read a pasted receipt without saving it (live preview in the app)
export function readReceipt(text) { return API.apiReadReceipt(text); }

// everything the Settings screen lists
export function settings() { return API.apiSettings(); }

// ---------- push notifications (weekly & monthly report) ----------
const VAPID_PUBLIC = 'BGJs5MnBq7bXKpn4WSVNnIj-tHWPvqxZFDoGSJFF8PcK7CjjJ5Lcf0F8VYlvY-jf8MV4e1gVf77pVdD-J9q4ghM';
const b64u = (s) => { const p = '='.repeat((4 - s.length % 4) % 4), b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...b].map(c => c.charCodeAt(0))); };
export async function pushStatus() {
  const can = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  if (!can) return { can, standalone, on: false };
  const reg = await Promise.race([navigator.serviceWorker.ready, new Promise(r => setTimeout(() => r(null), 4000))]);
  if (!reg) return { can: false, standalone, on: false };
  const sub = await reg.pushManager.getSubscription();
  let prefs = { week: true, month: true };
  if (sub) { const { data } = await sb.from('push_subscriptions').select('prefs').eq('endpoint', sub.endpoint).maybeSingle(); if (data) prefs = data.prefs; else return { can, standalone, on: false, perm: Notification.permission }; }
  return { can, standalone, on: !!sub, prefs, perm: Notification.permission };
}
export async function pushEnable(prefs) {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw 'Notifications are blocked · iPhone Settings → Notifications → Budget → Allow';
  const reg = await navigator.serviceWorker.ready;
  const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(VAPID_PUBLIC) });
  const j = sub.toJSON();
  const { error } = await sb.from('push_subscriptions').upsert({ household_id: D.hid, user_id: D.uid, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, prefs: prefs || { week: true, month: true } }, { onConflict: 'endpoint' });
  if (error) throw error.message; return true;
}
export async function pushPrefs(prefs) {
  const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription(); if (!sub) throw 'Notifications are off';
  const { error } = await sb.from('push_subscriptions').update({ prefs }).eq('endpoint', sub.endpoint); if (error) throw error.message; return true;
}
export async function pushDisable() {
  const reg = await navigator.serviceWorker.ready, sub = await reg.pushManager.getSubscription();
  if (sub) { await sb.from('push_subscriptions').delete().eq('endpoint', sub.endpoint); await sub.unsubscribe(); }
  return true;
}
export async function pushTest(kind) {
  const { data } = await sb.auth.getSession(); const tok = data.session && data.session.access_token;
  const r = await fetch(CONF.url + '/functions/v1/report', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok, apikey: CONF.key }, body: JSON.stringify({ kind, test: true }) });
  const j = await r.json().catch(() => ({})); if (!j.ok) throw j.error || 'Could not send'; return j;
}
