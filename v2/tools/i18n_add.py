# Adds Azerbaijani and Russian for new English strings to the app's dictionary (the I18N line in app/src/App.html).
#   python3 tools/i18n_add.py new_strings.json      file: {"English text": ["Azərbaycanca", "По-русски"], ...}
#   python3 tools/i18n_add.py --missing             lists English strings in the dictionary missing az or ru
# How translation works at runtime: the app walks the page's text nodes (and placeholder / aria-label / title) and
# swaps each English text for its entry. Keys are whole text nodes, so "<b>Add</b> 5 items" is two keys: "Add" and "5 items"
# (numbers are matched by the I18N_PAT patterns: "{n} items"). Blocks already written in the reader's language are
# marked data-notr and left alone. After adding, run tools/build_app.py.
import json, re, sys, os
P = os.path.join(os.path.dirname(__file__), '..', 'app', 'src', 'App.html')
src = open(P, encoding='utf-8').read()
m = re.search(r'^const I18N = (\{.*\});$', src, re.M)
I = json.loads(m.group(1))
if len(sys.argv) > 1 and sys.argv[1] == '--missing':
    keys = set(I['az']) | set(I['ru'])
    for k in sorted(keys):
        if not I['az'].get(k) or not I['ru'].get(k): print(repr(k), 'az' if I['az'].get(k) else '-', 'ru' if I['ru'].get(k) else '-')
    sys.exit()
new = json.load(open(sys.argv[1], encoding='utf-8'))
for k, (az, ru) in new.items():
    if az: I['az'][k] = az
    if ru: I['ru'][k] = ru
src = src[:m.start()] + 'const I18N = ' + json.dumps(I, ensure_ascii=False) + ';' + src[m.end():]
open(P, 'w', encoding='utf-8').write(src)
print('added', len(new), '· dictionary now', len(I['az']), 'az /', len(I['ru']), 'ru')
