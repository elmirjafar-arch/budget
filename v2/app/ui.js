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
// the app's mark: a budget ring closing, in a rounded tile
const MARK = (sz = 44) => `<svg class="mark" width="${sz}" height="${sz}" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="mkG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3d9bff"/><stop offset="1" stop-color="#0a5cff"/></linearGradient></defs><rect width="64" height="64" rx="15" fill="url(#mkG)"/><circle cx="32" cy="32" r="17" fill="none" stroke="rgba(255,255,255,.28)" stroke-width="7"/><circle cx="32" cy="32" r="17" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-dasharray="80 107" transform="rotate(-90 32 32)"/><circle cx="32" cy="32" r="4.5" fill="#fff"/></svg>`;
const BRAND = `<div class="brand">${MARK(34)}<span>Budget</span></div>`;
const catIc = (cat) => { const l = window.catLook && window.catLook(cat); return l ? `<i style="background:color-mix(in srgb, ${l[1]} 18%, transparent)">${l[0]}</i>` : '<i></i>'; };
const ROW = (cat, _bg, t, s, a) => `<div class="wa-row">${catIc(cat)}<div><b>${t}</b><small>${s}</small></div><em class="num">${a}</em></div>`;
// each slide shows a small piece of the real app, animated, instead of a picture
const WELCOME_ = () => [
  ['Every payment, on its own', 'Your bank\'s notifications land here the moment you pay. No bank login.',
    `<div class="wa wa-pay"><div class="wa-note"><i>${MARK(22)}</i><div><b>ABB · Bazarstore</b><small>₼23.40 · Groceries</small></div><span>now</span></div>
     <div class="wa-card">${ROW('Groceries', '', 'Bazarstore', 'Groceries · just now', '−₼23.40')}${ROW('Transport', '', 'Bolt', 'Transport · 9:12', '−₼4.80')}${ROW('Cafes & restaurants', '', 'Gloria Jean\'s', 'Cafes · yesterday', '−₼6.50')}</div></div>`],
  ['One budget for the family', 'Everyone adds from their own phone. You see who paid, for what, live.',
    `<div class="wa wa-fam"><div class="wa-av"><span style="--c:#ff9f0a">L</span><span style="--c:#0a84ff">A</span></div>
     <div class="wa-card">${ROW('Kids', '', 'Kids · Leyla', 'Toy store · 10:40', '−₼18.00')}${ROW('Car', '', 'Fuel · Ali', 'SOCAR · 8:05', '−₼40.00')}${ROW('Groceries', '', 'Groceries · Leyla', 'Araz · yesterday', '−₼31.20')}</div></div>`],
  ['Every receipt, every item', 'Paste an e-kassa receipt. See what each item costs and what got pricier.',
    `<div class="wa wa-rc"><div class="wa-card wa-paper"><div class="wa-rch"><b>Bazarstore</b><small>e-kassa · 7 Dec</small></div>
     <div class="wa-it"><span>Süd 2.5% 1L</span><em class="num">₼2.45</em></div><div class="wa-it up"><span>Yumurta 10 əd.</span><em class="num">₼3.90 <u>▲ ₼0.40</u></em></div>
     <div class="wa-it"><span>Pendir</span><em class="num">₼7.80</em></div><div class="wa-it"><span>Çörək</span><em class="num">₼0.70</em></div><div class="wa-tot"><span>Total</span><em class="num">₼14.85</em></div></div></div>`],
  ['Plan, not just track', 'Budgets close like rings. Bills show before they\'re due. Goals fill like jars.',
    `<div class="wa wa-plan"><div class="wa-card wa-rings">${[['#34c759', .62, 'Groceries'], ['#ff9f0a', .84, 'Cafes'], ['#0a84ff', .4, 'Transport']].map(([c, p, n]) => `<div><svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="17" stroke="${c}" opacity=".18"/><circle class="wa-rg" cx="22" cy="22" r="17" stroke="${c}" style="--p:${p}"/></svg><small>${n}</small></div>`).join('')}</div>
     <div class="wa-card wa-jar"><div class="wa-jarv"><i></i></div><div><b>Summer trip</b><small>₼1,240 of ₼2,000</small></div></div></div>`],
  ['Private to your family', 'Only your family sees your numbers. EU servers, no ads, Face ID lock.',
    `<div class="wa wa-lock"><div class="wa-shield"><svg viewBox="0 0 64 64"><path d="M32 6l20 8v16c0 13-8.6 23.4-20 28C20.6 53.4 12 43 12 30V14z" fill="url(#shG)"/><defs><linearGradient id="shG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c77dff"/><stop offset="1" stop-color="#8a3ffc"/></linearGradient></defs><path class="wa-tick" d="M22 32l7 7 13-14" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
     <div class="wa-tags"><span>🔒 Face ID</span><span>🇪🇺 EU servers</span><span>🚫 No ads</span></div></div>`],
];
function welcomeScreen() {
  const WELCOME = WELCOME_();
  screen(`<div class="wel">${BRAND}<div class="wel-track" id="wTrack">${WELCOME.map(([t, d, art], i) => `<div class="wel-sl${i ? '' : ' on'}"><div class="wel-art">${art}</div><h2>${t}</h2><p>${d}</p></div>`).join('')}</div>
    <div class="wel-foot"><div class="wel-dots" id="wDots">${WELCOME.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>
    <button id="wGo">Next</button><button class="link" id="wIn">I already have an account</button><div class="wel-trust">No bank login · Only your family sees it · Data in the EU</div></div></div>`);
  const tr = $('wTrack'), dots = [...$('wDots').children], go = $('wGo'), sl = [...tr.children];
  const at = () => Math.round(tr.scrollLeft / tr.clientWidth);
  const paint = () => { const i = at(); dots.forEach((d, j) => d.classList.toggle('on', j === i)); sl.forEach((d, j) => d.classList.toggle('on', j === i)); go.textContent = i === WELCOME.length - 1 ? 'Create an account' : 'Next'; };
  tr.addEventListener('scroll', () => requestAnimationFrame(paint), { passive: true });
  const done = () => { try { localStorage.setItem('v2-welcomed', '1'); } catch (e) {} };
  go.onclick = () => { const i = at(); if (i < WELCOME.length - 1) tr.scrollTo({ left: (i + 1) * tr.clientWidth, behavior: 'smooth' }); else { done(); onboard(0); } };
  $('wIn').onclick = () => { done(); loginScreen(); };
  if (window.startDemo) { const d = document.createElement('button'); d.className = 'link'; d.id = 'wDemo'; d.textContent = 'Look around with a sample family'; $('wIn').before(d); d.onclick = () => window.startDemo(); }
}

// ---------- onboarding: five quick questions before the account (kept on this phone, applied when the family is made) ----------
const OB_KEY = 'v2-ob';
const obGet = () => { try { return JSON.parse(localStorage.getItem(OB_KEY)) || {}; } catch (e) { return {}; } };
const obSet = (o) => { try { localStorage.setItem(OB_KEY, JSON.stringify(o)); } catch (e) {} };
const AZN = (v) => '₼' + Math.round(v).toLocaleString('en-US');
const OB_FIXED = [['rent', 'Rent or mortgage', 'Rent', 'Fixed'], ['kg', 'Kindergarten', 'Childcare', 'Fixed'], ['car', 'Car loan or leasing', 'Debt repayment', 'Repayment'], ['loan', 'Loan or taksit', 'Debt repayment', 'Repayment'], ['net', 'Internet & phone', 'Phone & internet', 'Fixed']];
const OB_GOALS = [['rainy', '☔', 'Rainy-day fund'], ['car', '🚗', 'A car'], ['trip', '✈️', 'Summer trip'], ['home', '🏡', 'A home'], ['none', '—', 'Not now']];
function planOf(o) {
  const B = Number(o.spend) || 2400;
  const fixed = OB_FIXED.filter(f => o.fixed && Number(o.fixed[f[0]]) > 0).map(f => ({ key: f[0], name: f[1], cat: f[2], type: f[3], amount: Number(o.fixed[f[0]]) }));
  const F = fixed.reduce((a, f) => a + f.amount, 0);
  const g = o.goal && o.goal !== 'none' && Number(o.goalAmt) > 0 ? { name: (OB_GOALS.find(x => x[0] === o.goal) || [, , 'Goal'])[2], amount: Number(o.goalAmt), months: Number(o.goalMonths) || 12 } : null;
  const S = g ? Math.round(g.amount / g.months) : 0;
  const flex = Math.max(0, B - F - S);
  const shares = [['Groceries', .45], ['Cafes & restaurants', .15], ['Transport', .13], [o.who === 'kids' ? 'Kids' : 'Shopping', .13]];
  return { B, fixed, F, goal: g, S, flex, perDay: flex / 30.4, limits: shares.map(([cat, k]) => ({ cat, amount: Math.round(flex * k / 10) * 10 })) };
}
function obHead(i, n) {
  return `<div class="ob-top"><button class="ob-back" id="obBack" aria-label="Back">‹</button><div class="ob-prog">${Array.from({ length: n }, (_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('')}</div><button class="link ob-skip" id="obSkip">Skip</button></div>`;
}
function onboard(i) {
  const o = obGet(), N = 5, go = (k) => k < N ? onboard(k) : planScreen(), save = () => obSet(o);
  const choice = (key, opts, sub) => `<div class="ob-ch">${opts.map(([v, e, t, d]) => `<button class="ob-opt ${o[key] === v ? 'on' : ''}" data-v="${v}"><span class="ob-e">${e}</span><span class="ob-t"><b>${t}</b>${d ? `<small>${d}</small>` : ''}</span></button>`).join('')}</div>`;
  let body = '';
  if (i === 0) body = `<div class="ob-k"><span>1 / 5</span> · <span>it takes a minute</span></div><h2>What do you want most from it?</h2>` + choice('want', [['see', '👀', 'See where money goes', 'Every payment, sorted on its own'], ['less', '📉', 'Spend less', 'Warnings before, not after'], ['save', '🎯', 'Save for something', 'A car, a trip, a rainy-day fund'], ['loan', '🏦', 'Pay off a loan or taksit', 'A plan and the date it ends'], ['share', '👫', 'Share money with my partner', 'One budget, both phones']]);
  if (i === 1) body = `<div class="ob-k">2 / 5</div><h2>Who's in this budget?</h2>` + choice('who', [['me', '🙂', 'Just me'], ['two', '👫', 'Me and my partner'], ['kids', '👨‍👩‍👧', 'Family with kids'], ['more', '🏠', 'Others too']]);
  if (i === 2) { const v = Number(o.spend) || 2400;
    body = `<div class="ob-k">3 / 5</div><h2>About how much does your family spend a month?</h2>
      <div class="ob-big num" id="obSp">${AZN(v)}</div><div class="ob-sub" id="obSpD"></div>
      <input type="range" class="ob-ruler" id="obRange" min="500" max="6000" step="50" value="${v}" aria-label="Monthly spending">
      <div class="ob-chips">${[1500, 2000, 3000, 4000].map(x => `<button class="ob-chip" data-sp="${x}">${AZN(x)}</button>`).join('')}</div>
      <p class="ob-note">A rough number is fine: after a month the app knows the real one.</p><button id="obNext">Continue</button>`; }
  if (i === 3) body = `<div class="ob-k">4 / 5</div><h2>What do you pay every month?</h2><p>Tick what you have and type about how much.</p>
      <div class="ob-fixed">${OB_FIXED.map(([k, t]) => `<label class="ob-fx"><span>${t}</span><input type="number" inputmode="decimal" min="0" placeholder="₼" data-fx="${k}" value="${o.fixed && o.fixed[k] ? o.fixed[k] : ''}"></label>`).join('')}</div>
      <div class="ob-sub" id="obFxSum"></div><button id="obNext">Continue</button>`;
  if (i === 4) body = `<div class="ob-k">5 / 5</div><h2>Saving for something?</h2>` + choice('goal', OB_GOALS.map(([v, e, t]) => [v, e, t]))
      + `<div class="ob-goal" id="obGoal" ${o.goal && o.goal !== 'none' ? '' : 'hidden'}><label class="ob-fx"><span>How much</span><input type="number" inputmode="decimal" min="0" placeholder="₼" id="obGAmt" value="${o.goalAmt || ''}"></label>
        <label class="ob-fx"><span>By when</span><select id="obGMo">${[[6, 'In 6 months'], [12, 'In a year'], [24, 'In 2 years']].map(([m, t]) => `<option value="${m}" ${Number(o.goalMonths || 12) === m ? 'selected' : ''}>${t}</option>`).join('')}</select></label><div class="ob-sub" id="obGS"></div></div>
      <button id="obNext">See my plan</button>`;
  screen(`<div class="ob">${obHead(i, N)}${body}</div>`);
  $('obBack').onclick = () => i ? onboard(i - 1) : welcomeScreen();
  $('obSkip').onclick = () => { save(); signUpScreen(); };
  document.querySelectorAll('.ob-opt').forEach(b => b.onclick = () => { const key = i === 0 ? 'want' : i === 1 ? 'who' : 'goal'; o[key] = b.dataset.v; save();
    document.querySelectorAll('.ob-opt').forEach(x => x.classList.toggle('on', x === b));
    if (i < 4) setTimeout(() => go(i + 1), 180); else { $('obGoal').hidden = o.goal === 'none'; if (o.goal === 'none') setTimeout(() => go(5), 180); } });
  if (i === 2) { const paint = () => { const v = Number($('obRange').value); o.spend = v; save(); $('obSp').textContent = AZN(v); $('obSpD').innerHTML = `<span>≈ ${AZN(v / 30.4)}</span><span>a day</span>`; };
    $('obRange').oninput = paint; document.querySelectorAll('[data-sp]').forEach(b => b.onclick = () => { $('obRange').value = b.dataset.sp; paint(); }); paint(); }
  if (i === 3) { const paint = () => { o.fixed = {}; document.querySelectorAll('[data-fx]').forEach(x => { if (Number(x.value) > 0) o.fixed[x.dataset.fx] = Number(x.value); }); save();
      const F = Object.values(o.fixed).reduce((a, b) => a + b, 0); $('obFxSum').innerHTML = F ? `<span>${AZN(F)}</span><span>a month is already spoken for</span>` : ''; };
    document.querySelectorAll('[data-fx]').forEach(x => x.oninput = paint); paint(); }
  if (i === 4) { const paint = () => { o.goalAmt = Number($('obGAmt').value) || 0; o.goalMonths = Number($('obGMo').value); save(); $('obGS').innerHTML = o.goalAmt ? `<span>≈ ${AZN(o.goalAmt / o.goalMonths)}</span><span>a month</span>` : ''; };
    $('obGAmt').oninput = paint; $('obGMo').onchange = paint; paint(); }
  if ($('obNext')) $('obNext').onclick = () => go(i + 1);
}
function planScreen() {
  const o = obGet(), P = planOf(o); o.done = true; obSet(o);
  screen(`<div class="ob">${obHead(4, 5)}<div class="ob-k">Your plan</div>
    <div class="ob-big num">${AZN(P.perDay)}</div><div class="ob-sub">safe to spend a day</div>
    <div class="ob-chips"><span class="ob-chip"><span>${AZN(P.B)}</span><span>budget</span></span>${P.F ? `<span class="ob-chip"><span>${AZN(P.F)}</span><span>fixed</span></span>` : ''}${P.S ? `<span class="ob-chip"><span>${AZN(P.S)}</span><span>to savings</span></span>` : ''}</div>
    <div class="ob-card"><b>Monthly limits</b>${P.limits.map(l => `<div class="ob-lim"><span>${l.cat}</span><b class="num">${AZN(l.amount)}</b></div>`).join('')}
      ${P.goal ? `<div class="ob-lim"><span>🎯 ${esc(P.goal.name)}</span><b class="num"><span>${AZN(P.S)}</span><small>a month</small></b></div>` : ''}</div>
    <p class="ob-note">Split the way families usually spend. Change any limit later in Plan.</p>
    <button id="obGo">Looks good — create my account</button></div>`);
  $('obBack').onclick = () => onboard(4); $('obSkip').onclick = () => signUpScreen(); $('obGo').onclick = () => signUpScreen();
}
window.obStart = onboard; window.obPlan = planScreen; window.obApply = () => applyPlan();   // used by tests and screenshots
// after “I'm the first one”: turn the answers into budgets, bills and a goal (never blocks starting the family)
async function applyPlan() {
  const o = obGet(); if (!o.done) return;
  try {
    const P = planOf(o), by = {};
    P.limits.forEach(l => { by[l.cat] = { cat: l.cat, amount: l.amount, type: 'Flexible' }; });
    P.fixed.forEach(f => { by[f.cat] = { cat: f.cat, amount: ((by[f.cat] && by[f.cat].type !== 'Flexible') ? by[f.cat].amount : 0) + f.amount, type: f.type }; });
    await V2.call('apiSaveBudget', [Object.values(by)]);
    if (P.goal) await V2.call('apiSaveGoal', [{ name: P.goal.name, kind: 'Goal', amount: P.goal.amount, due: Date.now() + P.goal.months * 30.4 * 864e5 }]);
    if (P.fixed.length) await V2.setBillSettings(P.fixed.map((f, k) => ({ id: String(Date.now() + k), name: f.name, amount: f.amount, day: 1, cat: f.cat, match: '' })));
    localStorage.removeItem(OB_KEY);
  } catch (e) { console.warn('plan not applied', e); }
}
const GOOGLE_BTN = `<button id="gIn" class="gbtn"><svg width="18" height="18" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.2l7.9 6.2C12.5 13.6 17.8 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z"/><path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.2C1 16.6 0 20.2 0 24s1 7.4 2.7 10.8l7.9-6.2z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-5 2.3-8.2 2.3-6.2 0-11.5-4.1-13.4-9.8l-7.9 6.2C6.6 42.6 14.6 48 24 48z"/></svg>Continue with Google</button><div class="or"><span>or with email</span></div>`;
function loginScreen(msg) {
  screen(`<div class="auth">${BRAND}<h2>Welcome back</h2><p>${msg || 'Sign in to your family budget.'}</p>
    ${GOOGLE ? GOOGLE_BTN : ''}
    <div class="fgroup"><input id="lEmail" type="email" placeholder="Email" aria-label="Email" autocomplete="username" autocapitalize="off" autocorrect="off"><input id="lPass" type="password" placeholder="Password" aria-label="Password" autocomplete="current-password"></div>
    <button id="lIn">Sign in</button>
    <button class="link" id="lForgot">Forgot password?</button>
    <div class="auth-foot"><button class="link" id="lNew">New here? <b>Create an account</b></button><button class="link sub" id="lWhat">What is this app?</button></div></div>`);
  const vals = () => [$('lEmail').value.trim(), $('lPass').value];
  $('lIn').onclick = async () => { const [e, p] = vals(); if (!e || !p) return toast('Type your email and password'); try { await V2.signIn(e, p); boot(); } catch (x) { toast(x); } };
  $('lPass').onkeydown = (ev) => { if (ev.key === 'Enter') $('lIn').click(); };
  if ($('gIn')) $('gIn').onclick = async () => { try { await V2.signInWithGoogle(); } catch (x) { toast(x); } };
  $('lNew').onclick = () => signUpScreen();
  $('lWhat').onclick = () => welcomeScreen();
  $('lForgot').onclick = async () => { const e = vals()[0]; if (!e) return toast('Type your email first'); try { await V2.resetPassword(e); toast('Email sent — open the link, then set a new password'); } catch (x) { toast(x); } };
}
function signUpScreen() {
  screen(`<div class="auth">${STEPS(1)}<h2>Create your account</h2><p>Each person in the family makes their own.</p>
    ${GOOGLE ? GOOGLE_BTN : ''}
    <div class="fgroup"><input id="sEmail" type="email" placeholder="Email" aria-label="Email" autocomplete="username" autocapitalize="off" autocorrect="off"><input id="sPass" type="password" placeholder="Password (8+ characters)" aria-label="Password" autocomplete="new-password"></div>
    <button id="sGo">Create account</button>
    <div class="auth-foot"><button class="link" id="sBack">I already have an account</button></div></div>`);
  $('sBack').onclick = () => loginScreen();
  if ($('gIn')) $('gIn').onclick = async () => { try { await V2.signInWithGoogle(); } catch (x) { toast(x); } };
  $('sGo').onclick = async () => {
    const e = $('sEmail').value.trim(), p = $('sPass').value;
    if (!e) return toast('Type your email');
    if (p.length < 8) return toast('Use at least 8 characters');
    try { const inNow = await V2.signUp(e, p); if (inNow) boot(); else loginScreen('<b>Almost there.</b> We sent a link to ' + esc(e) + '. Tap it, then sign in here.'); } catch (x) { toast(x); }
  };
}
function familyScreen(mode) {
  if (!mode) {
    screen(`<div class="auth">${STEPS(2)}<h2>Your family</h2><p>Everyone in a family sees and adds to the same payments.</p>
      <div class="fam-ch" id="fmA"><span>🏡</span><div><b>I'm the first one</b><small>Start a new family budget, then invite the others</small></div><em>›</em></div>
      <div class="fam-ch" id="fmB"><span>✉️</span><div><b>Someone invited me</b><small>Join with the 8-character code they sent you</small></div><em>›</em></div>
      <div class="auth-foot"><button class="link sub" id="fOut">Sign out</button></div></div>`);
    $('fmA').onclick = () => familyScreen('new'); $('fmB').onclick = () => familyScreen('join');
    $('fOut').onclick = () => V2.signOut();
    return;
  }
  const flag = (v) => { try { localStorage.setItem('v2-onboard', v); localStorage.removeItem('v2-toured'); } catch (e) {} };
  if (mode === 'new') {
    screen(`<div class="auth">${STEPS(2)}<h2>Start your family budget</h2><p>Your name shows on the payments you add. Invite the others right after.</p>
      <label>Your name</label><input id="fPerson" placeholder="e.g. Sam" autocomplete="given-name">
      <button id="fNew">Create the family budget</button>
      <div class="auth-foot"><button class="link" id="fBack">‹ Back</button></div></div>`);
    $('fNew').onclick = async () => { const n = $('fPerson').value.trim(); if (!n) return toast('Type your name'); try { await V2.createFamily('My family', n); await applyPlan(); flag('new'); boot(); } catch (x) { toast(x); } };
  } else {
    screen(`<div class="auth">${STEPS(2)}<h2>Join your family</h2><p>Type the code from their message. It works once, for 7 days.</p>
      <label>Invite code</label><input id="fCode" autocapitalize="characters" autocorrect="off" placeholder="8 letters and digits" style="letter-spacing:3px;font-weight:600">
      <button id="fJoin">Join my family</button>
      <div class="auth-foot"><button class="link" id="fBack">‹ Back</button></div></div>`);
    $('fJoin').onclick = async () => { const c = $('fCode').value.trim(); if (!c) return toast('Type the invite code'); try { await V2.joinFamily(c); flag('joined'); boot(); } catch (x) { toast(x); } };
  }
  $('fBack').onclick = () => familyScreen();
}

// ---------- Family, phones & shortcuts ----------
async function openFamily() {
  const f = V2.family();
  const keys = await V2.myKeys().catch(() => []);
  const old = V2.oldSheetConfig();
  window.openSheet(`<div class="navbar"><span></span><div class="nt">Family & shortcuts</div><button id="fmDone">Done</button></div>
    <div class="fm-quick"><button id="fmSpot">🔍<span>Search</span></button><button id="fmRc">🧾<span>Receipt</span></button><button id="fmTheme">🌓<span>Light / dark</span></button><button id="fmSync">↻<span>Refresh</span></button></div>
    <div class="form" style="margin-top:14px"><div class="fr" id="fmSettings" style="cursor:pointer"><span>⚙️ Settings</span><span style="margin-left:auto;color:var(--text-2);font-size:14px">cards, categories, shop rules</span></div>
      <div class="fr" id="fmHelp" style="cursor:pointer"><span>❓ Help & FAQ</span><span style="margin-left:auto;color:var(--text-2);font-size:14px">how-tos, tour</span></div></div>
    <div class="ghead">Family</div>
    <div class="form">${(f.members || []).map(m => `<div class="fr"><span>${esc(m.person)}${m.person === f.person ? ' (you)' : ''}</span><span style="margin-left:auto;color:var(--text-2)">${m.role === 'owner' ? 'owner' : 'member'}</span></div>`).join('')}
      <div class="fr" id="fmInvite" style="color:var(--accent);cursor:pointer">＋ Invite someone</div></div>
    <div class="gfoot">They open this app, create their own account, choose “Someone invited me” and type the code. They see and add to the same budget.</div>

    <div class="ghead">Your phone's shortcuts</div>
    <div class="form">${keys.filter(k => !k.revoked_at).map(k => `<div class="fr"><span>🔑 ${esc(k.label)}<small style="display:block;color:var(--text-2);font-size:12px">${k.last_used_at ? 'last used ' + new Date(k.last_used_at).toLocaleString() : 'not used yet'}</small></span><button data-revoke="${k.id}" style="margin-left:auto;color:var(--bad);background:none;border:0;font-size:15px">Turn off</button></div>`).join('')}
      ${ANDROID ? '' : `<div class="fr" id="fmNotify" style="color:var(--accent);cursor:pointer">＋ Bank notifications on this iPhone (easiest)</div><div class="fr" id="fmShot" style="color:var(--accent);cursor:pointer">＋ Receipts by triple tap</div><div class="fr" id="fmKey" style="color:var(--accent);cursor:pointer">＋ Other shortcuts (cash, receipts)</div>`}
      <div class="fr" id="fmAndroid" style="color:var(--accent);cursor:pointer">＋ Set up ${ANDROID ? 'this' : 'an'} Android phone</div>
      ${ANDROID ? `<div class="fr" id="fmKey" style="color:var(--accent);cursor:pointer">＋ Set up an iPhone</div>` : ''}</div>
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
  [['fmSpot', 'spotBtn'], ['fmRc', 'rcBtn'], ['fmTheme', 'themeBtn'], ['fmSync', 'reload']].forEach(([a, b]) => { $(a).onclick = () => { if (b !== 'themeBtn') window.closeSheet(); setTimeout(() => $(b).click(), b === 'themeBtn' ? 0 : 280); }; });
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
  if ($('fmShot')) $('fmShot').onclick = async () => {
    const label = prompt('Name this phone', 'iPhone'); if (!label) return;
    try { const key = await V2.newShortcutKey(label.trim()); shotSheet(key); } catch (x) { toast(x); }
  };
  if ($('fmNotify')) $('fmNotify').onclick = async () => {
    const label = prompt('Name this phone', 'iPhone'); if (!label) return;
    try { const key = await V2.newShortcutKey(label.trim()); iphoneNotifySheet(key); } catch (x) { toast(x); }
  };
  $('fmAndroid').onclick = async () => {
    const label = prompt('Name this phone', 'Android'); if (!label) return;
    try { const key = await V2.newShortcutKey(label.trim()); androidSheet(key); } catch (x) { toast(x); }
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
// Android: the free MacroDroid app passes the bank apps' notifications to our /android/ address, with this phone's key
const ANDROID = /Android/i.test(navigator.userAgent);
const BRIDGE = location.origin + '/android/';
const AN_TEXT = {
  en: { h: 'Automatic payments on Android', p: 'A free app, <b>MacroDroid</b>, passes your bank\'s notifications to your budget. Set it up once, in about five minutes.',
    addr: 'Address', key: 'Your key · shown only now', copy: 'Copy', copied: '✓ Copied', play: 'Open Google Play',
    steps: ['Install <b>MacroDroid</b> from Google Play.{PLAY}', 'Open MacroDroid → <b>Add Macro</b>. Name it <i>Budget</i>.',
      '<b>Triggers ＋</b> → search <b>Notification</b> → <b>Notification Received</b>. Pick the apps you pay with: your bank apps and Google Wallet. Content: <b>Any</b>. Allow notification access when Android asks.',
      '<b>Actions ＋</b> → search <b>HTTP Request</b>. Method <b>POST</b>. URL: paste the <b>Address</b>.',
      '<b>Content body</b>: type <b>text/plain</b>. Tap the magic text button <b>…</b> → <b>Notification title</b>, new line, then <b>Notification text</b>.',
      '<b>Header params ＋</b>: name <code>x-budget-key</code> {HDR}, value: paste <b>your key</b>. Save the action, then the macro <b>✓</b>.',
      'Keep it awake: Android <b>Settings → Apps → MacroDroid → Battery → Unrestricted</b>. On Xiaomi also turn on <b>Autostart</b>.',
      'Test it: pay something small. Within seconds it is in <b>To review</b>, and this phone shows “last used” in Family &amp; shortcuts.'],
    note: 'Only the apps you picked are read. One-time codes and passwords are never sent. Messages that aren\'t payments are ignored.' },
  az: { h: 'Android-də avtomatik ödənişlər', p: 'Pulsuz <b>MacroDroid</b> tətbiqi bankınızın bildirişlərini büdcənizə ötürür. Bir dəfə, təxminən beş dəqiqəyə qurulur.',
    addr: 'Ünvan', key: 'Açarınız · yalnız indi göstərilir', copy: 'Kopyala', copied: '✓ Kopyalandı', play: 'Google Play-i aç',
    steps: ['Google Play-dən <b>MacroDroid</b> quraşdırın.{PLAY}', 'MacroDroid-i açın → <b>Add Macro</b>. Adını <i>Budget</i> qoyun.',
      '<b>Triggers ＋</b> → <b>Notification</b> axtarın → <b>Notification Received</b>. Ödəniş etdiyiniz tətbiqləri seçin: bank tətbiqləri və Google Wallet. Content: <b>Any</b>. Android soruşanda bildirişlərə girişə icazə verin.',
      '<b>Actions ＋</b> → <b>HTTP Request</b> axtarın. Method <b>POST</b>. URL: <b>Ünvanı</b> yapışdırın.',
      '<b>Content body</b>: növ <b>text/plain</b>. Magic text düyməsinə <b>…</b> toxunun → <b>Notification title</b>, yeni sətir, sonra <b>Notification text</b>.',
      '<b>Header params ＋</b>: ad <code>x-budget-key</code> {HDR}, dəyər: <b>açarınızı</b> yapışdırın. Əməliyyatı, sonra makronu saxlayın <b>✓</b>.',
      'Oyaq qalsın: Android <b>Ayarlar → Tətbiqlər → MacroDroid → Batareya → Məhdudiyyətsiz</b>. Xiaomi-də <b>Autostart</b>-ı da açın.',
      'Yoxlayın: kiçik bir ödəniş edin. Bir neçə saniyəyə <b>Yoxlanılacaq</b> bölməsində olacaq, bu telefon da Ailə və qısayollar bölməsində “son istifadə” göstərəcək.'],
    note: 'Yalnız seçdiyiniz tətbiqlər oxunur. Birdəfəlik kodlar və parollar heç vaxt göndərilmir. Ödəniş olmayan mesajlar nəzərə alınmır.' },
  ru: { h: 'Автоматические платежи на Android', p: 'Бесплатное приложение <b>MacroDroid</b> передаёт уведомления банка в ваш бюджет. Настраивается один раз, минут за пять.',
    addr: 'Адрес', key: 'Ваш ключ · показан только сейчас', copy: 'Копировать', copied: '✓ Скопировано', play: 'Открыть Google Play',
    steps: ['Установите <b>MacroDroid</b> из Google Play.{PLAY}', 'Откройте MacroDroid → <b>Add Macro</b>. Назовите <i>Budget</i>.',
      '<b>Triggers ＋</b> → найдите <b>Notification</b> → <b>Notification Received</b>. Выберите приложения, которыми платите: банковские и Google Wallet. Content: <b>Any</b>. Разрешите доступ к уведомлениям, когда Android спросит.',
      '<b>Actions ＋</b> → найдите <b>HTTP Request</b>. Method <b>POST</b>. URL: вставьте <b>Адрес</b>.',
      '<b>Content body</b>: тип <b>text/plain</b>. Нажмите кнопку magic text <b>…</b> → <b>Notification title</b>, новая строка, затем <b>Notification text</b>.',
      '<b>Header params ＋</b>: имя <code>x-budget-key</code> {HDR}, значение: вставьте <b>ваш ключ</b>. Сохраните действие, затем макрос <b>✓</b>.',
      'Не давайте ему засыпать: Android <b>Настройки → Приложения → MacroDroid → Батарея → Без ограничений</b>. На Xiaomi также включите <b>Автозапуск</b>.',
      'Проверьте: оплатите что-нибудь небольшое. Через несколько секунд платёж будет в <b>На проверку</b>, а у этого телефона в «Семья и быстрые команды» появится время последнего использования.'],
    note: 'Читаются только выбранные приложения. Одноразовые коды и пароли никогда не отправляются. Сообщения, не являющиеся платежами, игнорируются.' },
};
function androidSheet(key) {
  let lang = 'en'; try { lang = localStorage.getItem('v2-lang') || 'en'; } catch (e) {}
  const T = AN_TEXT[lang] || AN_TEXT.en;
  const copy = (id) => `<button class="an-copy press" data-copy="${id}">${T.copy}</button>`;
  const v = { u: BRIDGE, k: key, h: 'x-budget-key' };
  const play = `<br><a class="an-link" href="https://play.google.com/store/apps/details?id=com.arlosoft.macrodroid" target="_blank" rel="noopener">${T.play}</a>`;
  window.openSheet(`<div class="navbar"><span></span><div class="nt">Android phone</div><button id="anDone">Done</button></div>
    <div data-notr>
    <div class="hp-hero"><span class="hp-ic">🤖</span><h3>${T.h}</h3><p>${T.p}</p></div>
    <div class="an-card">
      <div class="an-row"><div><small>${T.addr}</small><code>${esc(BRIDGE)}</code></div>${copy('u')}</div>
      <div class="an-row"><div><small>${T.key}</small><code>${esc(key)}</code></div>${copy('k')}</div>
    </div>
    <ol class="hp-steps">${T.steps.map(x => `<li>${x.replace('{PLAY}', play).replace('{HDR}', copy('h'))}</li>`).join('')}</ol>
    <div class="note" style="padding:2px 20px 28px;line-height:1.5">${T.note}</div></div>`);
  $('anDone').onclick = openFamily;
  $('sheetBody').onclick = (ev) => {
    const b = ev.target.closest('[data-copy]'); if (!b) return;
    navigator.clipboard.writeText(v[b.dataset.copy]).then(() => { b.textContent = T.copied; setTimeout(() => { b.textContent = T.copy; }, 1600); }, () => toast('Select the text and copy it'));
  };
}
window.openAndroidSetup = androidSheet;

// iPhone: one automation, one step — every bank notification goes to the budget (no typing, no location)
const NOTIFY = location.origin + '/notify/';
const IN_TEXT = {
  en: { h: 'Bank notifications on this iPhone', p: 'One automation with one step. Every payment notification from your banks is recorded by itself.',
    addr: 'Address', key: 'Your key · shown only now', copy: 'Copy', copied: '✓ Copied',
    steps: ['Open <b>Shortcuts</b> → <b>Automation</b> → <b>＋</b> → <b>Notification</b>.',
      'Tap <b>App</b> and choose your bank apps: ABB, Birbank, Leobank, PASHA Bank… Choose <b>Run Immediately</b> and turn off <b>Notify When Run</b>. Tap <b>Next</b> → <b>New Blank Automation</b>.',
      'Add the action <b>Get Contents of URL</b>. URL: paste the <b>Address</b>.',
      'Tap <b>▸</b> next to it: Method <b>POST</b>, Request Body <b>JSON</b>. Add three <b>Text</b> fields:<br><code>key</code> → paste <b>your key</b><br><code>title</code> → the <b>Shortcut Input → Title</b> variable<br><code>text</code> → the <b>Shortcut Input → Body</b> variable',
      'Done. Test it: pay something small. It shows in <b>To review</b> within seconds.'],
    note: 'Only the apps you choose are read. One-time codes and passwords are never recorded.' },
  az: { h: 'Bu iPhone-da bank bildirişləri', p: 'Bir avtomatlaşdırma, bir addım. Banklarınızdan gələn hər ödəniş bildirişi öz-özünə qeyd olunur.',
    addr: 'Ünvan', key: 'Açarınız · yalnız indi göstərilir', copy: 'Kopyala', copied: '✓ Kopyalandı',
    steps: ['<b>Shortcuts</b> → <b>Automation</b> → <b>＋</b> → <b>Notification</b> açın.',
      '<b>App</b>-a toxunun və bank tətbiqlərinizi seçin: ABB, Birbank, Leobank, PASHA Bank… <b>Run Immediately</b> seçin, <b>Notify When Run</b>-u söndürün. <b>Next</b> → <b>New Blank Automation</b>.',
      '<b>Get Contents of URL</b> əməliyyatını əlavə edin. URL: <b>Ünvanı</b> yapışdırın.',
      'Yanındakı <b>▸</b>-ə toxunun: Method <b>POST</b>, Request Body <b>JSON</b>. Üç <b>Text</b> sahəsi əlavə edin:<br><code>key</code> → <b>açarınızı</b> yapışdırın<br><code>title</code> → <b>Shortcut Input → Title</b> dəyişəni<br><code>text</code> → <b>Shortcut Input → Body</b> dəyişəni',
      'Hazırdır. Yoxlayın: kiçik bir ödəniş edin. Bir neçə saniyəyə <b>Yoxlanılacaq</b> bölməsində görünəcək.'],
    note: 'Yalnız seçdiyiniz tətbiqlər oxunur. Birdəfəlik kodlar və parollar heç vaxt qeyd olunmur. ' },
  ru: { h: 'Уведомления банков на этом iPhone', p: 'Одна автоматизация, один шаг. Каждое уведомление о платеже от ваших банков записывается само.',
    addr: 'Адрес', key: 'Ваш ключ · показан только сейчас', copy: 'Копировать', copied: '✓ Скопировано',
    steps: ['Откройте <b>Команды</b> → <b>Автоматизация</b> → <b>＋</b> → <b>Уведомление</b>.',
      'Нажмите <b>Приложение</b> и выберите банковские приложения: ABB, Birbank, Leobank, PASHA Bank… Выберите <b>Запускать сразу</b> и выключите <b>Уведомлять при запуске</b>. <b>Далее</b> → <b>Новая пустая автоматизация</b>.',
      'Добавьте действие <b>Получить содержимое URL</b>. URL: вставьте <b>Адрес</b>.',
      'Нажмите <b>▸</b> рядом: Метод <b>POST</b>, Тело запроса <b>JSON</b>. Добавьте три поля <b>Текст</b>:<br><code>key</code> → вставьте <b>ваш ключ</b><br><code>title</code> → переменная <b>Входные данные → Заголовок</b><br><code>text</code> → переменная <b>Входные данные → Текст</b>',
      'Готово. Проверьте: оплатите что-нибудь небольшое. Через несколько секунд платёж появится в <b>На проверку</b>.'],
    note: 'Читаются только выбранные приложения. Одноразовые коды и пароли никогда не записываются.' },
};
function iphoneNotifySheet(key) {
  let lang = 'en'; try { lang = localStorage.getItem('v2-lang') || 'en'; } catch (e) {}
  const T = IN_TEXT[lang] || IN_TEXT.en, v = { u: NOTIFY, k: key };
  const copy = (id) => `<button class="an-copy press" data-copy="${id}">${T.copy}</button>`;
  window.openSheet(`<div class="navbar"><span></span><div class="nt">iPhone</div><button id="inDone">Done</button></div>
    <div data-notr><div class="hp-hero"><span class="hp-ic">🔔</span><h3>${T.h}</h3><p>${T.p}</p></div>
    <div class="an-card"><div class="an-row"><div><small>${T.addr}</small><code>${esc(NOTIFY)}</code></div>${copy('u')}</div>
      <div class="an-row"><div><small>${T.key}</small><code>${esc(key)}</code></div>${copy('k')}</div></div>
    <ol class="hp-steps">${T.steps.map(x => `<li>${x}</li>`).join('')}</ol>
    <div class="note" style="padding:2px 20px 28px;line-height:1.5">${T.note}</div></div>`);
  $('inDone').onclick = openFamily;
  $('sheetBody').onclick = (ev) => { const b = ev.target.closest('[data-copy]'); if (!b) return;
    navigator.clipboard.writeText(v[b.dataset.copy]).then(() => { b.textContent = T.copied; setTimeout(() => { b.textContent = T.copy; }, 1600); }, () => toast('Select the text and copy it')); };
}
window.openIphoneNotify = iphoneNotifySheet;

// iPhone: Back Tap (triple tap) → screenshot of a receipt → the app reads it later, on the phone
const SHOT = location.origin + '/shot/';
const SH_TEXT = {
  en: { h: 'Receipts by triple tap', p: 'Triple-tap the back of the iPhone on a receipt. The screenshot goes to your budget and the app reads it when you open it. Long receipt: scroll and triple-tap again within 5 minutes — the parts are joined and the overlap removed.',
    addr: 'Address', key: 'Your key · shown only now', copy: 'Copy', copied: '✓ Copied',
    steps: ['Open <b>Shortcuts</b> → <b>＋</b>. Name it <b>Budget receipt</b>.',
      'Add the action <b>Take Screenshot</b>.',
      'Add <b>Convert Image</b>: to <b>JPEG</b> (keeps it small).',
      'Add <b>Get Contents of URL</b>. URL: paste the <b>Address</b>. Tap <b>▸</b>: Method <b>POST</b>. <b>Headers</b> ＋: <code>x-budget-key</code> → paste <b>your key</b>. Request Body <b>File</b> → <b>Converted Image</b>.',
      'Add <b>Show Notification</b> → <b>Contents of URL</b> (so you see “🧾 Screenshot saved”).',
      'iPhone <b>Settings → Accessibility → Touch → Back Tap → Triple Tap</b> → choose <b>Budget receipt</b>.',
      'Use: open the receipt, triple-tap. Then open the app and tap <b>Receipt screenshots to read</b> on Home.'],
    note: 'The screenshots wait only for your family, are read on your phone, and are deleted right after (or after 7 days).' },
  az: { h: 'Üç toxunuşla çeklər', p: 'Çek ekranda olanda iPhone-un arxasına üç dəfə toxunun. Ekran görüntüsü büdcənizə gedir, tətbiqi açanda oxunur. Uzun çek: aşağı sürüşdürün və 5 dəqiqə ərzində yenə üç dəfə toxunun — hissələr birləşdirilir, təkrarlanan sətirlər çıxarılır.',
    addr: 'Ünvan', key: 'Açarınız · yalnız indi göstərilir', copy: 'Kopyala', copied: '✓ Kopyalandı',
    steps: ['<b>Shortcuts</b> → <b>＋</b> açın. Adını <b>Budget receipt</b> qoyun.',
      '<b>Take Screenshot</b> əməliyyatını əlavə edin.',
      '<b>Convert Image</b> əlavə edin: <b>JPEG</b> (kiçik qalsın).',
      '<b>Get Contents of URL</b> əlavə edin. URL: <b>Ünvanı</b> yapışdırın. <b>▸</b>: Method <b>POST</b>. <b>Headers</b> ＋: <code>x-budget-key</code> → <b>açarınızı</b> yapışdırın. Request Body <b>File</b> → <b>Converted Image</b>.',
      '<b>Show Notification</b> → <b>Contents of URL</b> əlavə edin (“🧾 Screenshot saved” görünsün).',
      'iPhone <b>Ayarlar → Əlçatımlılıq → Toxunma → Arxaya toxunma → Üç dəfə toxunma</b> → <b>Budget receipt</b> seçin.',
      'İstifadə: çeki açın, üç dəfə toxunun. Sonra tətbiqi açın və Əsas ekranda <b>Oxunacaq çek görüntüləri</b>-nə toxunun.'],
    note: 'Ekran görüntüləri yalnız ailəniz üçün gözləyir, telefonunuzda oxunur və dərhal (və ya 7 gündən sonra) silinir.' },
  ru: { h: 'Чеки тройным касанием', p: 'Когда чек на экране, коснитесь задней панели iPhone три раза. Снимок экрана уходит в бюджет, приложение прочитает его, когда вы его откроете. Длинный чек: прокрутите и коснитесь три раза ещё раз в течение 5 минут — части соединятся, повторы уберутся.',
    addr: 'Адрес', key: 'Ваш ключ · показан только сейчас', copy: 'Копировать', copied: '✓ Скопировано',
    steps: ['Откройте <b>Команды</b> → <b>＋</b>. Назовите <b>Budget receipt</b>.',
      'Добавьте действие <b>Сделать снимок экрана</b>.',
      'Добавьте <b>Конвертировать изображение</b>: в <b>JPEG</b> (чтобы был небольшим).',
      'Добавьте <b>Получить содержимое URL</b>. URL: вставьте <b>Адрес</b>. <b>▸</b>: Метод <b>POST</b>. <b>Заголовки</b> ＋: <code>x-budget-key</code> → вставьте <b>ваш ключ</b>. Тело запроса <b>Файл</b> → <b>Конвертированное изображение</b>.',
      'Добавьте <b>Показать уведомление</b> → <b>Содержимое URL</b> (чтобы видеть «🧾 Screenshot saved»).',
      'iPhone <b>Настройки → Универсальный доступ → Касание → Касание задней панели → Тройное касание</b> → выберите <b>Budget receipt</b>.',
      'Как пользоваться: откройте чек, коснитесь три раза. Потом откройте приложение и нажмите на Главной <b>Снимки чеков для чтения</b>.'],
    note: 'Снимки ждут только вашу семью, читаются на вашем телефоне и удаляются сразу после этого (или через 7 дней).' },
};
function shotSheet(key) {
  let lang = 'en'; try { lang = localStorage.getItem('v2-lang') || 'en'; } catch (e) {}
  const T = SH_TEXT[lang] || SH_TEXT.en, v = { u: SHOT, k: key };
  const copy = (id) => `<button class="an-copy press" data-copy="${id}">${T.copy}</button>`;
  window.openSheet(`<div class="navbar"><span></span><div class="nt">iPhone</div><button id="shDone2">Done</button></div>
    <div data-notr><div class="hp-hero"><span class="hp-ic">🧾</span><h3>${T.h}</h3><p>${T.p}</p></div>
    <div class="an-card"><div class="an-row"><div><small>${T.addr}</small><code>${esc(SHOT)}</code></div>${copy('u')}</div>
      <div class="an-row"><div><small>${T.key}</small><code>${esc(key)}</code></div>${copy('k')}</div></div>
    <ol class="hp-steps">${T.steps.map(x => `<li>${x}</li>`).join('')}</ol>
    <div class="note" style="padding:2px 20px 28px;line-height:1.5">${T.note}</div></div>`);
  $('shDone2').onclick = openFamily;
  $('sheetBody').onclick = (ev) => { const b = ev.target.closest('[data-copy]'); if (!b) return;
    navigator.clipboard.writeText(v[b.dataset.copy]).then(() => { b.textContent = T.copied; setTimeout(() => { b.textContent = T.copy; }, 1600); }, () => toast('Select the text and copy it')); };
}
window.openShotSetup = shotSheet;
// how to share one of your shortcuts so the others get it without your key inside
function shareHowSheet() {
  window.openSheet(`<div class="navbar"><span></span><div class="nt">Share a shortcut</div><button id="shDone">Done</button></div>
    <div class="gfoot" style="line-height:1.6;padding-top:14px">For each Budget shortcut (Apple Pay, bank notifications, Cash, Receipt), once:<br>
    <b>1.</b> In Shortcuts, open it and tap <b>ⓘ</b> → <b>Setup</b> → <b>Add New Question</b>. Pick the <b>key</b> field (the one holding your key in <i>Get contents of URL</i>) and write the question: <i>Paste your budget key</i>.<br>
    Your own key is then <b>not</b> shared: iPhone empties that field in the copy.<br>
    <b>2.</b> Tap the share button → <b>Copy iCloud Link</b>.<br>
    <b>3.</b> Here: <b>＋ Add a shortcut link</b>, paste it and name it.<br><br>
    On the other phone: Family & shortcuts → <b>Set up shortcuts on this phone</b> → tap <b>Install</b> next to each one. The app copies that phone's key first, so when Shortcuts asks the question they just paste.<br><br>
    <b>No location.</b> The app does not use where you pay. If an older Apple Pay shortcut has <i>Get Current Location</i>, delete that step; anything it sends is ignored.<br><br>
    If Setup won't save the question (a known iPhone bug in some iOS 18 versions), share it anyway: on the other phone, open the shortcut once and replace the key in <i>Get contents of URL</i> with theirs.</div>`);
  $('shDone').onclick = openFamily;
}
function invitedSheet(who, code) {
  window.openSheet(`<div class="navbar"><span></span><div class="nt">Invite ${esc(who)}</div><button id="ivDone">Done</button></div>
    <div style="padding:24px 16px;text-align:center"><div style="font-size:15px;color:var(--text-2)">Invite code (valid 7 days, works once)</div>
    <div id="ivCode" style="font-size:34px;font-weight:700;letter-spacing:4px;margin:10px 0" class="num">${esc(code)}</div>
    <button id="ivShare" style="padding:12px 20px;border-radius:12px;border:0;background:var(--accent);color:#fff;font-weight:600;font-size:16px">Send to ${esc(who)}</button></div>`);
  $('ivDone').onclick = openFamily;
  const text = `Join our family budget 💸\n1. Open ${location.origin + location.pathname} (iPhone: Share → Add to Home Screen · Android: ⋮ → Install app)\n2. Create your account\n3. Choose “Someone invited me” and type the code ${code}`;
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

// ---------- the sample family ----------
window.startDemo = () => { try { localStorage.setItem('v2-welcomed', '1'); } catch (e) {} V2.enterDemo(); boot(); };
function demoBar() {
  if ($('demoBar')) return;
  const b = document.createElement('div'); b.id = 'demoBar';
  b.innerHTML = `<span><b>Sample family</b><small>Look around — nothing is saved</small></span><button id="dbGo">Create yours</button><button id="dbX" aria-label="Leave the sample family">✕</button>`;
  document.body.appendChild(b);
  $('dbGo').onclick = () => V2.exitDemo('signup');
  $('dbX').onclick = () => V2.exitDemo();
  setTimeout(() => { if (!document.hidden) V2.demoArrive(); }, 6500);
}

// ---------- start ----------
let reloadTimer = null;
async function boot() {
  let st;
  try { st = await V2.start(); } catch (x) { st = 'error'; toast(x); }
  if (st === 'signed-out') {
    let seen = false, next = null; try { seen = !!localStorage.getItem('v2-welcomed'); next = localStorage.getItem('v2-next'); localStorage.removeItem('v2-next'); } catch (e) {}
    if (next === 'signup') return signUpScreen();
    return seen ? loginScreen() : welcomeScreen();
  }
  if (st === 'no-family') return familyScreen();
  document.body.classList.remove('setup-mode');
  $('loading').innerHTML = '<div class="skel big"></div><div class="skel mid"></div><div class="skel"></div>';
  V2.onChange(() => { clearTimeout(reloadTimer); reloadTimer = setTimeout(() => window.load(), 300); });   // a payment from a shortcut appears at once
  window.load();
  if (V2.isDemo()) { document.body.classList.add('demo'); demoBar(); return; }
  if (window.startOnboarding) setTimeout(window.startOnboarding, 900);   // first time in: the tour and the getting-started list
}
const fam = $('famCard'); if (fam) fam.onclick = openFamily;
boot();
