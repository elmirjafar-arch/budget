# Builds app/demo.json — the invented "sample family" a visitor can look around in before signing up.
# Input: a local copy (localStorage 'v2-db') of the invented demo family from the test database. Never real data.
#   python3 tools/make_demo.py /tmp/demo/snap_raw.json
import json, sys
src = json.load(open(sys.argv[1]))
NOW = '2026-12-07T05:41:00.000Z'          # the moment the sample was taken; the app shifts everything to "now" on load
DROP = {'household_id', 'updated_at', 'created_at', 'deleted_at', 'raw_text', 'raw'}
out = {'now': NOW, 'person': 'Ali', 'members': [{'person': 'Ali', 'role': 'owner'}, {'person': 'Leyla', 'role': 'member'}]}
hh = dict(src['household']); st = hh.get('settings') or {}
if isinstance(st, str): st = json.loads(st)
out['household'] = {'id': 'demo', 'name': 'Sample family', 'currency': hh.get('currency', 'AZN'), 'settings': st}
for t in ['categories', 'subcategories', 'budgets', 'rules', 'cards', 'transactions', 'skipped', 'receipts', 'receipt_items', 'item_type_rules', 'goals', 'accounts', 'worth_months', 'wishlist']:
    rows = []
    for r in src.get(t, []):
        if r.get('deleted_at'): continue
        if t == 'transactions' and (r.get('ts') or '') > NOW: continue
        r = {k: v for k, v in r.items() if k not in DROP and v is not None}
        if r.get('paid_by') == 'Wife': r['paid_by'] = 'Leyla'
        if t == 'cards' and r.get('person') == 'Wife': r['person'] = 'Leyla'
        rows.append(r)
    out[t] = rows
s = json.dumps(out, ensure_ascii=False, separators=(',', ':'))
for bad in ['Elmir', 'Parvin', 'Atilla', 'Jafar', 'Hajili']: assert bad.lower() not in s.lower(), bad
open('app/demo.json', 'w').write(s)
print('app/demo.json', len(s), {k: len(v) for k, v in out.items() if isinstance(v, list)})
