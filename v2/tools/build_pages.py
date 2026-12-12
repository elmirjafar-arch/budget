# Builds the public pages the stores ask for: /privacy/, /terms/, /support/, /delete-account/ (en · az · ru in one page).
#   python3 v2/tools/build_pages.py      → writes <repo>/privacy/index.html etc.
# Fill in the three settings below once; every page uses them.
import os, re, sys, html, importlib.util, datetime
APP = 'Budget'                      # the app's name (parked: placeholder)
DEV = 'Elmir'                       # who publishes the app — use the name the store accounts will show
EMAIL = ''                          # the support inbox — empty shows a placeholder; fill in before launch
SITE = 'https://budceaz.vercel.app'
UPDATED = {'en': '12 December 2026', 'az': '12 dekabr 2026', 'ru': '12 декабря 2026'}
here = os.path.dirname(os.path.abspath(__file__)); root = os.path.normpath(os.path.join(here, '../..'))
def load(l):
    spec = importlib.util.spec_from_file_location('c' + l, os.path.join(here, '../site/content_%s.py' % l)); m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m); return m
C = {l: load(l) for l in ('en', 'az', 'ru')}
def fmt(s, l):
    s = html.escape(s, quote=False)
    s = s.replace('{APP}', APP).replace('{DEV}', html.escape(DEV)).replace('{UPDATED}', UPDATED[l])
    s = s.replace('{EMAIL}', '<a href="mailto:%s">%s</a>' % (EMAIL, EMAIL) if EMAIL else '[support email]')
    s = re.sub(r'\{SITE\}(/[\w/-]*)', lambda m: '<a href="%s">%s</a>' % (m.group(1), SITE.replace('https://', '') + m.group(1)), s)
    return re.sub(r'\*(.+?)\*', r'<b>\1</b>', s)
CSS = """:root{color-scheme:light dark;--bg:#f2f2f7;--card:#fff;--ink:#1c1c1e;--sub:#6e6e73;--acc:#0a84ff;--line:rgba(60,60,67,.14)}
@media (prefers-color-scheme:dark){:root{--bg:#000;--card:#1c1c1e;--ink:#f2f2f7;--sub:#98989f;--line:rgba(235,235,245,.14)}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.55 -apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Roboto,sans-serif;-webkit-text-size-adjust:100%}
main{max-width:720px;margin:0 auto;padding:28px 18px 64px}header{display:flex;align-items:center;gap:12px;margin-bottom:6px}
header img{width:40px;height:40px;border-radius:10px}header .ap{font-weight:600}nav.lg{margin-left:auto;display:flex;gap:4px}
nav.lg a{padding:4px 10px;border-radius:99px;color:var(--sub);text-decoration:none;font-size:14px}nav.lg a.on{background:var(--card);color:var(--ink);font-weight:600}
h1{font-size:32px;line-height:1.15;letter-spacing:-.02em;margin:22px 0 14px}section{background:var(--card);border-radius:16px;padding:16px 18px;margin:12px 0}
h2{font-size:17px;margin:0 0 6px}p{margin:6px 0}.lead{font-size:17px;color:var(--sub);background:none;padding:0 2px}a{color:var(--acc)}
footer{color:var(--sub);font-size:14px;margin-top:22px;display:flex;flex-wrap:wrap;gap:6px 16px}footer a{color:var(--sub)}[hidden]{display:none!important}"""
NAMES = {'en': 'English', 'az': 'Azərbaycan', 'ru': 'Русский'}
for page in C['en'].PAGES:
    blocks = []
    for l in ('en', 'az', 'ru'):
        title, secs = C[l].PAGES[page]
        out = ['<article lang="%s" data-l="%s"%s>' % (l, l, '' if l == 'en' else ' hidden'), '<h1>%s</h1>' % html.escape(title)]
        for h, ps in secs:
            if not h: out.append('<section class="lead">' + ''.join('<p>%s</p>' % fmt(p, l) for p in ps) + '</section>')
            else: out.append('<section><h2>%s</h2>%s</section>' % (html.escape(h), ''.join('<p>%s</p>' % fmt(p, l) for p in ps)))
        links = ' '.join('<a href="/%s/?lang=%s">%s</a>' % (p, l, html.escape(C[l].PAGES[p][0])) for p in C[l].PAGES if p != page)
        out.append('<footer><a href="/v2/app/">%s</a> %s</footer></article>' % (C[l].UI['back'], links))
        blocks.append('\n'.join(out))
    doc = """<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>%s · %s</title><meta name="description" content="%s"><link rel="icon" type="image/png" href="/icon-192.png"><style>%s</style></head>
<body><main><header><img src="/apple-touch-icon.png" alt=""><span class="ap">%s</span><nav class="lg">%s</nav></header>
%s
</main><script>
(function(){var q=new URLSearchParams(location.search).get('lang'),n=(navigator.language||'en').slice(0,2),l=['en','az','ru'].indexOf(q)>=0?q:(['az','ru'].indexOf(n)>=0?n:'en');
function show(x){document.documentElement.lang=x;document.querySelectorAll('article').forEach(function(a){a.hidden=a.dataset.l!==x});document.querySelectorAll('nav.lg a').forEach(function(a){a.classList.toggle('on',a.dataset.l===x)});var h=document.querySelector('article:not([hidden]) h1');document.title=h.textContent+' · %s'}
document.querySelectorAll('nav.lg a').forEach(function(a){a.onclick=function(e){e.preventDefault();show(a.dataset.l);history.replaceState(null,'','?lang='+a.dataset.l)}});show(l)})();
</script></body></html>
""" % (html.escape(C['en'].PAGES[page][0]), APP, html.escape(C['en'].PAGES[page][1][0][1][0].replace('{APP}', APP).replace('{DEV}', DEV))[:160], CSS, APP,
       ''.join('<a href="?lang=%s" data-l="%s">%s</a>' % (l, l, NAMES[l]) for l in ('en', 'az', 'ru')), '\n'.join(blocks), APP)
    d = os.path.join(root, page); os.makedirs(d, exist_ok=True)
    open(os.path.join(d, 'index.html'), 'w').write(doc); print(page, len(doc))
