# Builds v2/app/index.html from the current app's App.html: same screens, new data layer (backend.js + ui.js).
#   python3 v2/tools/build_app.py path/to/App.html
import re, sys, os
here = os.path.dirname(os.path.abspath(__file__))
src = open(sys.argv[1]).read()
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
card = '<div class="card install press" id="installCard" hidden>'
assert card in out
out = out.replace(card, '<div class="card press" id="famCard" style="display:flex;align-items:center;gap:12px;padding:14px 16px"><div style="font-size:24px">👨‍👩‍👦</div><div style="flex:1"><b>Family & shortcuts</b><div class="small" style="color:var(--text-2)">Invite, set up a phone, copy history</div></div><div style="color:var(--text-3)">›</div></div>\n    ' + card, 1)
out = out.replace('<base target="_top">\n', '')
head = """<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="Budget">
<meta name="theme-color" content="#f2f2f7">
<link rel="manifest" href="manifest.json">
<link rel="apple-touch-icon" href="../../apple-touch-icon.png">
<link rel="icon" type="image/png" href="../../icon-192.png">
<link rel="modulepreload" href="backend.js">
<title>Budget</title>"""
out = out.replace('<title>Budget</title>', head, 1)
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
