# Builds v2/app/index.html from the current app's App.html: same screens, new data layer (backend.js + ui.js).
#   python3 v2/tools/build_app.py            (source: v2/app/src/App.html, the v2 copy of the screens)
import re, sys, os
here = os.path.dirname(os.path.abspath(__file__))
src = open(sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '../app/src/App.html')).read()
out = src
gas = re.search(r'/\*GAS\*/.*?/\*END\*/', out).group(0)
out = out.replace(gas, "const KEY = 'v2'; const EXEC_URL = 'v2'; const IS_WEB = true;")
send_old = re.search(r"function send\(fn, args\) \{\n.*?\n\}\n", out, re.S).group(0)
out = out.replace(send_old, """function send(fn, args) {
  return window.V2.call(fn, args).catch((e) => { throw (e && e.offline) ? OFFLINE : ((e && e.message) || e); });
}
""")
# its own copy on the phone, separate from the Google-Sheets app on the same website
out = out.replace("'bt-cache-v1'", "'v2-cache'").replace("'bt-outbox'", "'v2-outbox'")
start = "if (IS_WEB && (!KEY || !EXEC_URL)) setupScreen();\nelse load();"
assert start in out
out = out.replace(start, "// started by ui.js once you are signed in")
# family, phones & settings behind an avatar button at the top
theme = '<button class="circle press" id="themeBtn"'
assert theme in out
out = out.replace(theme, '<button class="circle press" id="famCard" aria-label="Family, phones and settings"><svg viewBox="0 0 24 24"><circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/></svg></button>\n    ' + theme, 1)
out = out.replace('<base target="_top">\n', '')
head = """<meta name="app-version" content="%VER%">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="Budce">
<meta name="theme-color" id="themeColor" content="#eceef1">
<link rel="manifest" href="manifest.json">
<link rel="apple-touch-icon" href="../brand/apple-touch-icon.png">
<link rel="icon" type="image/svg+xml" href="../brand/favicon.svg">
<link rel="icon" type="image/png" sizes="32x32" href="../brand/favicon-32.png">
<link rel="modulepreload" href="backend.js">
<title>Budce</title>
<script>/* the test copy (budceaz-dev.vercel.app) calls itself "Budce TEST" on the Home Screen and wears an orange TEST tag */
if (/-dev[.]/.test(location.hostname)) { document.title = 'Budce TEST'; document.querySelector('meta[name="apple-mobile-web-app-title"]').content = 'Budce TEST';
  document.documentElement.classList.add('is-dev'); }</script>
<style>.is-dev body::after { content: none !important; } .is-dev-x body::after { content: 'TEST'; position: fixed; z-index: 9999; top: calc(env(safe-area-inset-top) + 2px); left: 50%; transform: translateX(-50%); background: #ff8a00; color: #fff; font: 700 10px/1 -apple-system, sans-serif; letter-spacing: .08em; padding: 4px 8px; border-radius: 99px; pointer-events: none; }</style>"""
import datetime, subprocess
try: sha = subprocess.run(['git', '-C', here, 'rev-parse', '--short', 'HEAD'], capture_output=True, text=True).stdout.strip()
except Exception: sha = ''
out = out.replace('<title>Budce</title>', head.replace('%VER%', datetime.datetime.now(datetime.timezone.utc).strftime('%Y.%m.%d') + ('-' + sha if sha else '')), 1)
out = out.replace('</body>', """<script type="module" src="ui.js"></script>
<script>setTimeout(() => { if (!window.V2) document.getElementById('loading').innerHTML = 'Could not start the app<br><small>Check the internet connection, then open it again</small>'; }, 15000);</script>
<script>
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js', { scope: './' }).then((r) => { r.update().catch(() => {}); document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); }); }).catch(() => {});
  // a new version was published: reload once, at a quiet moment (not while a form is open)
  let pending = false;
  const reloadNow = () => { if (!pending) return; const sh = document.getElementById('sheet'); if ((sh && sh.classList.contains('on')) || document.body.classList.contains('setup-mode') && document.activeElement && document.activeElement.tagName === 'INPUT') return; pending = false; location.reload(); };
  navigator.serviceWorker.addEventListener('message', (e) => { if (e.data && e.data.type === 'app-updated' && !sessionStorage.getItem('v2-reloaded-' + Math.floor(Date.now() / 30000))) { sessionStorage.setItem('v2-reloaded-' + Math.floor(Date.now() / 30000), '1'); pending = true; setTimeout(reloadNow, 300); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(reloadNow, 300); });
  setInterval(reloadNow, 5000);
}
</script>
</body>""", 1)
assert '<?' not in out, 'template tag left'
open(os.path.join(here, '../app/index.html'), 'w').write(out)
print('v2/app/index.html', len(out))
