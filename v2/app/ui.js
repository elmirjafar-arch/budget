// Budget v2 — sign in, family, phones & shortcuts, and starting the app. The rest of the screens are the existing app.
import * as V2 from './backend.js';
window.V2 = V2;
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const GOOGLE = true;   // Google sign-in is switched on in Supabase (Google Cloud project "Budget", test users only for now)
const toast = (m) => window.toast(String(m && m.message ? m.message : m));

function screen(html) {
  document.body.classList.add('setup-mode');
  $('loading').hidden = false; $('loading').className = '';
  $('loading').innerHTML = `<div class="setup">${html}</div>`;
}

// ---------- first visit: a short walkthrough of what the app does ----------
const STEPS = (n) => `<div class="stp">${['Account', 'Family', 'Your phone'].map((t, i) => `<span class="${i < n ? 'on' : ''} ${i === n - 1 ? 'cur' : ''}"><b>${i + 1}</b>${t}</span>`).join('<i></i>')}</div>`;
const WELCOME = [
  ['💳', 'Every payment, on its own', 'Apple Pay and your bank\'s messages are recorded the moment you pay — through iPhone Shortcuts, never your bank login.', '#0a84ff'],
  ['👨‍👩‍👧', 'One budget for the family', 'Everyone adds to the same budget from their own phone. You see who paid, for what, live.', '#30b0c7'],
  ['🧾', 'Every receipt, every item', 'Paste an e-kassa receipt or snap a photo. See what each item costs and what got pricier.', '#34c759'],
  ['🎯', 'Plan, not just track', 'Budgets that close like rings, bills before they\'re due, savings goals that fill like jars.', '#ff9f0a'],
  ['🔒', 'Private to your family', 'Only your family can see your data. Lock it with Face ID if you like.', '#bf5af2'],
];
function welcomeScreen() {
  screen(`<div class="wel"><div class="wel-track" id="wTrack">${WELCOME.map(([e, t, d, c]) => `<div class="wel-sl"><div class="wel-art" style="--c:${c}"><span>${e}</span></div><h2>${t}</h2><p>${d}</p></div>`).join('')}</div>
    <div class="wel-dots" id="wDots">${WELCOME.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>
    <button id="wGo">Next</button><p style="margin-top:14px;text-align:center"><a href="#" id="wIn">I already have an account</a></p></div>`);
  const tr = $('wTrack'), dots = [...$('wDots').children], go = $('wGo');
  const at = () => Math.round(tr.scrollLeft / tr.clientWidth);
  const paint = () => { const i = at(); dots.forEach((d, j) => d.classList.toggle('on', j === i)); go.textContent = i === WELCOME.length - 1 ? 'Create an account' : 'Next'; };
  tr.addEventListener('scroll', () => requestAnimationFrame(paint), { passive: true });
  const done = () => { try { localStorage.setItem('v2-welcomed', '1'); } catch (e) {} };
  go.onclick = () => { const i = at(); if (i < WELCOME.length - 1) tr.scrollTo({ left: (i + 1) * tr.clientWidth, behavior: 'smooth' }); else { done(); signUpScreen(); } };
  $('wIn').onclick = (ev) => { ev.preventDefault(); done(); loginScreen(); };
}
function loginScreen(msg) {
  screen(`<h2>Budget</h2><p>${msg || 'Sign in to your family budget.'}</p>
    ${GOOGLE ? `<button id="gIn" style="background:#fff;color:#1f1f1f;border:1px solid #dadce0;display:flex;align-items:center;justify-content:center;gap:10px"><svg width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.2l7.9 6.2C12.5 13.6 17.8 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z"/><path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.2C1 16.6 0 20.2 0 24s1 7.4 2.7 10.8l7.9-6.2z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-5 2.3-8.2 2.3-6.2 0-11.5-4.1-13.4-9.8l-7.9 6.2C6.6 42.6 14.6 48 24 48z"/></svg>Continue with Google</button>
    <p style="margin:14px 0 4px;text-align:center;color:var(--text-2)">or with email</p>` : ''}
    <label>Email</label><input id="lEmail" type="email" autocomplete="username" autocapitalize="off" autocorrect="off">
    <label>Password</label><input id="lPass" type="password" autocomplete="current-password">
    <button id="lIn">Sign in</button>
    <p style="margin-top:18px;text-align:center"><a href="#" id="lNew">New here? Create an account</a> · <a href="#" id="lForgot">Forgot password</a></p>`);
  const vals = () => [$('lEmail').value.trim(), $('lPass').value];
  $('lIn').onclick = async () => { const [e, p] = vals(); try { await V2.signIn(e, p); boot(); } catch (x) { toast(x); } };
  if ($('gIn')) $('gIn').onclick = async () => { try { await V2.signInWithGoogle(); } catch (x) { toast(x); } };
  $('lNew').onclick = (ev) => { ev.preventDefault(); signUpScreen(); };
  const tourL = document.createElement('p'); tourL.style.cssText = 'margin-top:6px;text-align:center'; tourL.innerHTML = '<a href="#" id="lWhat">What is this app?</a>';
  $('loading').querySelector('.setup').appendChild(tourL); $('lWhat').onclick = (ev) => { ev.preventDefault(); welcomeScreen(); };
  $('lForgot').onclick = async (ev) => { ev.preventDefault(); const e = vals()[0]; if (!e) return toast('Type your email first'); try { await V2.resetPassword(e); toast('Email sent — open the link, then set a new password'); } catch (x) { toast(x); } };
}
function signUpScreen() {
  screen(`${STEPS(1)}<h2>Create your account</h2><p>Use your email and a password (8+ characters). Your family's data is private to your family. If both of you will use the app, each of you makes your own account.</p>
    <label>Email</label><input id="sEmail" type="email" autocomplete="username" autocapitalize="off" autocorrect="off">
    <label>Password</label><input id="sPass" type="password" autocomplete="new-password">
    <button id="sGo">Create account</button>
    <p style="margin-top:18px;text-align:center"><a href="#" id="sBack">I already have an account</a></p>`);
  $('sBack').onclick = (ev) => { ev.preventDefault(); loginScreen(); };
  $('sGo').onclick = async () => {
    const e = $('sEmail').value.trim(), p = $('sPass').value;
    if (p.length < 8) return toast('Use at least 8 characters');
    try { const inNow = await V2.signUp(e, p); if (inNow) boot(); else loginScreen('<b>Almost there.</b> We sent a confirmation link to ' + esc(e) + '. Tap it, come back here and sign in — then you\'ll set up your family.'); } catch (x) { toast(x); }
  };
}
function familyScreen(mode) {
  if (!mode) {
    screen(`${STEPS(2)}<h2>Your family</h2><p>A family budget is shared: everyone in it sees and adds to the same payments.</p>
      <div class="fam-ch" id="fmA"><span>🏡</span><div><b>I'm the first one</b><small>Start a new family budget, then invite the others</small></div><em>›</em></div>
      <div class="fam-ch" id="fmB"><span>✉️</span><div><b>Someone invited me</b><small>Join with the 8-character code they sent you</small></div><em>›</em></div>
      <p style="margin-top:22px;text-align:center"><a href="#" id="fOut">Sign out</a></p>`);
    $('fmA').onclick = () => familyScreen('new'); $('fmB').onclick = () => familyScreen('join');
    $('fOut').onclick = (ev) => { ev.preventDefault(); V2.signOut(); };
    return;
  }
  const flag = (v) => { try { localStorage.setItem('v2-onboard', v); localStorage.removeItem('v2-toured'); } catch (e) {} };
  if (mode === 'new') {
    screen(`${STEPS(2)}<h2>Start your family budget</h2><p>Your name is shown on the payments you add. You can invite your partner right after.</p>
      <label>Your name</label><input id="fPerson" placeholder="e.g. Elmir" autocomplete="given-name">
      <button id="fNew">Create the family budget</button>
      <p style="margin-top:18px;text-align:center"><a href="#" id="fBack">‹ Back</a></p>`);
    $('fNew').onclick = async () => { const n = $('fPerson').value.trim(); if (!n) return toast('Type your name'); try { await V2.createFamily('My family', n); flag('new'); boot(); } catch (x) { toast(x); } };
  } else {
    screen(`${STEPS(2)}<h2>Join your family</h2><p>Type the invite code from the message they sent. It works once and for 7 days — if it expired, ask them for a new one (Family & shortcuts → Invite someone).</p>
      <label>Invite code</label><input id="fCode" autocapitalize="characters" autocorrect="off" placeholder="8 letters and digits" style="letter-spacing:3px;font-weight:600">
      <button id="fJoin">Join my family</button>
      <p style="margin-top:18px;text-align:center"><a href="#" id="fBack">‹ Back</a></p>`);
    $('fJoin').onclick = async () => { const c = $('fCode').value.trim(); if (!c) return toast('Type the invite code'); try { await V2.joinFamily(c); flag('joined'); boot(); } catch (x) { toast(x); } };
  }
  $('fBack').onclick = (ev) => { ev.preventDefault(); familyScreen(); };
}

// ---------- Family, phones & shortcuts ----------
async function openFamily() {
  const f = V2.family();
  const keys = await V2.myKeys().catch(() => []);
  const old = V2.oldSheetConfig();
  window.openSheet(`<div class="navbar"><span></span><div class="nt">Family & shortcuts</div><button id="fmDone">Done</button></div>
    <div class="form" style="margin-top:14px"><div class="fr" id="fmSettings" style="cursor:pointer"><span>⚙️ Settings</span><span style="margin-left:auto;color:var(--text-2);font-size:14px">cards, categories, shop rules</span></div>
      <div class="fr" id="fmHelp" style="cursor:pointer"><span>❓ Help & FAQ</span><span style="margin-left:auto;color:var(--text-2);font-size:14px">how-tos, tour</span></div></div>
    <div class="ghead">Family</div>
    <div class="form">${(f.members || []).map(m => `<div class="fr"><span>${esc(m.person)}${m.person === f.person ? ' (you)' : ''}</span><span style="margin-left:auto;color:var(--text-2)">${m.role === 'owner' ? 'owner' : 'member'}</span></div>`).join('')}
      <div class="fr" id="fmInvite" style="color:var(--accent);cursor:pointer">＋ Invite someone</div></div>
    <div class="gfoot">They open this app, create their own account, choose “Someone invited me” and type the code. They see and add to the same budget.</div>

    <div class="ghead">Your phone's shortcuts</div>
    <div class="form">${keys.filter(k => !k.revoked_at).map(k => `<div class="fr"><span>🔑 ${esc(k.label)}<small style="display:block;color:var(--text-2);font-size:12px">${k.last_used_at ? 'last used ' + new Date(k.last_used_at).toLocaleString() : 'not used yet'}</small></span><button data-revoke="${k.id}" style="margin-left:auto;color:var(--bad);background:none;border:0;font-size:15px">Turn off</button></div>`).join('')}
      <div class="fr" id="fmKey" style="color:var(--accent);cursor:pointer">＋ Set up shortcuts on this phone</div></div>
    <div class="gfoot">Each phone has its own key. A lost phone's key can be turned off here without touching the others.</div>

    <div class="ghead">Family shortcuts</div>
    <div class="form">${V2.familyShortcuts().map((x, i) => `<div class="fr"><span>⚡ ${esc(x.name)}</span><button data-scdel="${i}" style="margin-left:auto;color:var(--bad);background:none;border:0;font-size:15px">Remove</button></div>`).join('')}
      <div class="fr" id="fmScAdd" style="color:var(--accent);cursor:pointer">＋ Add a shortcut link</div><div class="fr" id="fmScHow" style="color:var(--accent);cursor:pointer">How to share a shortcut</div></div>
    <div class="gfoot">Shared once, then anyone in the family installs them in one tap from “Set up shortcuts on this phone”, with their own key.</div>

    <div class="ghead">History</div>
    <div class="form"><div class="fr" id="fmImport" style="color:var(--accent);cursor:pointer">⤓ Copy my history from Google Sheets</div></div>
    <div class="gfoot">${old ? 'Uses the Google script this phone already knows.' : 'You will paste the old script address and secret.'} Safe to run again: nothing is copied twice.</div>

    <div class="form" style="margin-top:22px"><div class="fr danger" id="fmOut">Sign out</div></div>`);
  $('fmDone').onclick = window.closeSheet;
  $('fmSettings').onclick = () => window.openSettings();
  $('fmHelp').onclick = () => window.openHelp();
  $('fmOut').onclick = () => V2.signOut();
  $('fmInvite').onclick = async () => {
    const who = prompt('Their name (shown on their payments)'); if (!who) return;
    try { const code = await V2.invite(who.trim()); invitedSheet(who.trim(), code); } catch (x) { toast(x); }
  };
  $('fmKey').onclick = async () => {
    const label = prompt('Name this phone', 'iPhone'); if (!label) return;
    try { const key = await V2.newShortcutKey(label.trim()); keySheet(key); } catch (x) { toast(x); }
  };
  $('fmScAdd').onclick = async () => {
    const link = prompt('Paste the iCloud link of the shortcut (https://www.icloud.com/shortcuts/…)'); if (!link) return;
    const name = prompt('What is it called?', 'Apple Pay'); if (!name) return;
    try { await V2.setFamilyShortcuts(V2.familyShortcuts().concat({ name, link })); if (!V2.familyShortcuts().some(x => x.link === link.trim())) throw 'That is not an iCloud shortcut link'; toast('Added'); openFamily(); } catch (x) { toast(x); }
  };
  $('fmScHow').onclick = shareHowSheet;
  $('sheetBody').onclick = async (ev) => {
    const d = ev.target.closest('[data-scdel]');
    if (d) { const l = V2.familyShortcuts(); l.splice(+d.dataset.scdel, 1); try { await V2.setFamilyShortcuts(l); openFamily(); } catch (x) { toast(x); } return; }
    const b = ev.target.closest('[data-revoke]'); if (!b) return;
    if (!confirm('Turn off this key? Shortcuts using it will stop recording.')) return;
    try { await V2.revokeKey(b.dataset.revoke); toast('Turned off'); openFamily(); } catch (x) { toast(x); }
  };
  $('fmImport').onclick = () => importSheet(old);
}
// how to share one of your shortcuts so the others get it without your key inside
function shareHowSheet() {
  window.openSheet(`<div class="navbar"><span></span><div class="nt">Share a shortcut</div><button id="shDone">Done</button></div>
    <div class="gfoot" style="line-height:1.6;padding-top:14px">For each Budget shortcut (Apple Pay, bank notifications, Cash, Receipt), once:<br>
    <b>1.</b> In Shortcuts, open it and tap <b>ⓘ</b> → <b>Setup</b> → <b>Add New Question</b>. Pick the <b>key</b> field (the one holding your key in <i>Get contents of URL</i>) and write the question: <i>Paste your budget key</i>.<br>
    Your own key is then <b>not</b> shared: iPhone empties that field in the copy.<br>
    <b>2.</b> Tap the share button → <b>Copy iCloud Link</b>.<br>
    <b>3.</b> Here: <b>＋ Add a shortcut link</b>, paste it and name it.<br><br>
    On the other phone: Family & shortcuts → <b>Set up shortcuts on this phone</b> → tap <b>Install</b> next to each one. The app copies that phone's key first, so when Shortcuts asks the question they just paste.<br><br>
    If Setup won't save the question (a known iPhone bug in some iOS 18 versions), share it anyway: on the other phone, open the shortcut once and replace the key in <i>Get contents of URL</i> with theirs.</div>`);
  $('shDone').onclick = openFamily;
}
function invitedSheet(who, code) {
  window.openSheet(`<div class="navbar"><span></span><div class="nt">Invite ${esc(who)}</div><button id="ivDone">Done</button></div>
    <div style="padding:24px 16px;text-align:center"><div style="font-size:15px;color:var(--text-2)">Invite code (valid 7 days, works once)</div>
    <div id="ivCode" style="font-size:34px;font-weight:700;letter-spacing:4px;margin:10px 0" class="num">${esc(code)}</div>
    <button id="ivShare" style="padding:12px 20px;border-radius:12px;border:0;background:var(--accent);color:#fff;font-weight:600;font-size:16px">Send to ${esc(who)}</button></div>`);
  $('ivDone').onclick = openFamily;
  const text = `Join our family budget 💸\n1. Open ${location.origin + location.pathname} (on iPhone: Share → Add to Home Screen)\n2. Create your account\n3. Choose “Someone invited me” and type the code ${code}`;
  $('ivShare').onclick = () => navigator.share ? navigator.share({ text }).catch(() => {}) : navigator.clipboard.writeText(text).then(() => toast('Copied'));
}
function keySheet(key) {
  const row = (label, val, id) => `<div class="fr" style="flex-direction:column;align-items:stretch;gap:6px"><span style="font-size:13px;color:var(--text-2)">${label}</span>
    <code style="font-size:13px;word-break:break-all;user-select:all">${esc(val)}</code><button data-copy="${id}" style="align-self:flex-start;border:0;background:none;color:var(--accent);font-size:15px;padding:0">Copy</button></div>`;
  window.openSheet(`<div class="navbar"><span></span><div class="nt">Shortcuts on this phone</div><button id="kyDone">Done</button></div>
    <div class="ghead">1 · The two things your shortcuts need</div>
    <div class="form">${row('Address', V2.INBOX_URL, 'u')}${row('Your key (shown only now — copy it)', key, 'k')}</div>
    <div class="ghead">2 · Point your existing shortcuts here</div>
    <div class="gfoot" style="line-height:1.5">In the Shortcuts app open each of your Budget shortcuts (Apple Pay, bank notifications, Cash, Receipt, Receipt (full)) and in its <b>Get contents of URL</b> step:<br>
      • replace the address with the one above,<br>• put your key in place of the old secret (the field can stay called <b>secret</b>),<br>• the <b>by</b> field is no longer needed — your key already says it's you.<br>
      Everything else, notifications included, stays the same. Your old Google sheet stops receiving new payments from that moment, so switch when you are ready.</div>
    ${V2.familyShortcuts().length ? `<div class="ghead">Or · install the family's shortcuts</div>
    <div class="form">${V2.familyShortcuts().map((x, i) => `<div class="fr"><span>⚡ ${esc(x.name)}</span><button data-inst="${i}" style="margin-left:auto;border:0;background:var(--accent);color:#fff;border-radius:99px;padding:6px 14px;font-weight:600">Install</button></div>`).join('')}</div>
    <div class="gfoot">Install copies your key first. When Shortcuts asks “Paste your budget key”, paste it. Then come back here for the next one.</div>` : ''}`);
  $('kyDone').onclick = openFamily;
  $('sheetBody').onclick = (ev) => {
    const ins = ev.target.closest('[data-inst]');
    if (ins) { const sc = V2.familyShortcuts()[+ins.dataset.inst];
      navigator.clipboard.writeText(key).catch(() => {}).finally(() => { ins.textContent = '✓ Opened'; location.href = sc.link; }); return; }
    const b = ev.target.closest('[data-copy]'); if (!b) return;
    navigator.clipboard.writeText(b.dataset.copy === 'u' ? V2.INBOX_URL : key).then(() => toast('Copied'), () => toast('Select the text and copy it'));
  };
}
async function importSheet(old) {
  let cfg = old;
  if (!cfg) {
    const u = prompt('Old Google script address (ends with /exec)'); if (!u) return;
    const k = prompt('Old secret'); if (!k) return;
    cfg = { u: u.trim(), k: k.trim() };
  }
  window.openSheet(`<div class="navbar"><span></span><div class="nt">Copying history</div><span></span></div><div style="padding:30px 16px;text-align:center" id="imStep">Asking Google…</div>`);
  try {
    const n = await V2.importFromSheet(cfg, (s) => { const el = $('imStep'); if (el) el.textContent = s; });
    $('imStep').innerHTML = `✅ Copied ${n.transactions} payments, ${n.receipts} receipts (${n.items} items), ${n.rules} shop rules, ${n.cards} cards.<br><br><button id="imOk" style="padding:12px 20px;border-radius:12px;border:0;background:var(--accent);color:#fff;font-weight:600">Done</button>`;
    $('imOk').onclick = () => { window.closeSheet(); window.load(); };
  } catch (x) { $('imStep').textContent = '⚠ ' + (x && x.message ? x.message : x); }
}

// ---------- start ----------
let reloadTimer = null;
async function boot() {
  let st;
  try { st = await V2.start(); } catch (x) { st = 'error'; toast(x); }
  if (st === 'signed-out') { let seen = false; try { seen = !!localStorage.getItem('v2-welcomed'); } catch (e) {} return seen ? loginScreen() : welcomeScreen(); }
  if (st === 'no-family') return familyScreen();
  document.body.classList.remove('setup-mode');
  $('loading').innerHTML = '<div class="skel big"></div><div class="skel mid"></div><div class="skel"></div>';
  V2.onChange(() => { clearTimeout(reloadTimer); reloadTimer = setTimeout(() => window.load(), 300); });   // a payment from a shortcut appears at once
  window.load();
  if (window.startOnboarding) setTimeout(window.startOnboarding, 900);   // first time in: the tour and the getting-started list
}
const fam = $('famCard'); if (fam) fam.onclick = openFamily;
boot();
