# Invents the sample family "Ali & Leyla": a year of payments, receipts, bills, goals, all made up here.
# No shop, amount, card or name comes from anyone's real data. One run writes both:
#   app/demo.json                               — the "Look around with a sample family" data
#   app/test/fixtures/demo_sheets_full.json     — the same year as a Google-Sheet export, for the import test
#   python3 tools/invent_demo.py                (seeded: the same output every time)
# Categories and subcategories are the app's own defaults, taken from the current demo.json.
import json, random, uuid, os, datetime as dt
HERE = os.path.dirname(os.path.abspath(__file__))
DEMO = os.path.join(HERE, '../app/demo.json'); FIX = os.path.join(HERE, '../app/test/fixtures/demo_sheets_full.json')
rnd = random.Random(2026)
uid = lambda: str(uuid.UUID(int=rnd.getrandbits(128), version=4))
NOW = '2026-12-07T05:41:00.000Z'; END = dt.datetime(2026, 12, 7, 9, 41)       # Baku time (UTC+4)
old = json.load(open(DEMO))
CATS = {c['name']: c for c in old['categories']}
SUBS = {}
for s in old['subcategories']:
    cn = next(c['name'] for c in old['categories'] if c['id'] == s['category_id']); SUBS[(cn, s['name'])] = s['id']
def sub_id(c, s): assert (c, s) in SUBS, (c, s); return SUBS[(c, s)]

CARDS = [('1934', 'Salary card', 'Ali'), ('6620', 'Cashback card', 'Leyla'), ('3071', 'Credit card', 'Ali')]
CARD_OF = {'Ali': ['*1934', '*3071'], 'Leyla': ['*6620']}
BUDGET = {'Groceries': 550, 'Cafes & restaurants': 200, 'Food delivery': 100, 'Kids': 150, 'Childcare': 450, 'Transport': 140, 'Car': 180,
          'Utilities': 90, 'Phone & internet': 50, 'Subscriptions': 25, 'Health': 80, 'Beauty & care': 60, 'Clothing & shoes': 150, 'Shopping': 120,
          'Home': 100, 'Entertainment': 60, 'Sports & fitness': 55, 'Savings & investing': 300, 'Debt repayment': 150}

# ---- items for grocery receipts (name, unit, price, group); a few drift up through the year for "price watch" ----
ITEMS = [('Süd 1L', 'ədəd', 2.10, 'Dairy'), ('Qatıq 0.5kq', 'ədəd', 1.60, 'Dairy'), ('Pendir ağ', 'kq', 11.00, 'Dairy'), ('Kəsmik', 'kq', 6.50, 'Dairy'),
  ('Kərə yağı 200q', 'ədəd', 4.20, 'Dairy'), ('Pomidor', 'kq', 2.80, 'Vegetables'), ('Xiyar', 'kq', 2.20, 'Vegetables'), ('Kartof', 'kq', 1.10, 'Vegetables'),
  ('Soğan', 'kq', 0.90, 'Vegetables'), ('Bibər', 'kq', 3.50, 'Vegetables'), ('Alma', 'kq', 2.00, 'Fruits'), ('Banan', 'kq', 3.20, 'Fruits'),
  ('Portağal', 'kq', 2.60, 'Fruits'), ('Nar', 'kq', 3.00, 'Fruits'), ('Su 5L', 'ədəd', 1.90, 'Drinks'), ('Şirə 1L', 'ədəd', 2.80, 'Drinks'),
  ('Çay 250q', 'ədəd', 5.50, 'Drinks'), ('Düyü 1kq', 'ədəd', 3.90, 'Grocery'), ('Makaron 500q', 'ədəd', 1.50, 'Grocery'), ('Şəkər 1kq', 'ədəd', 1.80, 'Grocery'),
  ('Günəbaxan yağı 1L', 'ədəd', 4.30, 'Grocery'), ('Toyuq filesi', 'kq', 9.50, 'Meat & sausages'), ('Mal əti', 'kq', 17.00, 'Meat & sausages'),
  ('Kolbasa', 'kq', 12.00, 'Meat & sausages'), ('Çörək', 'ədəd', 0.70, 'Bakery'), ('Lavaş', 'ədəd', 0.50, 'Bakery'), ('Yumurta 10 əd', 'ədəd', 2.90, 'Eggs'),
  ('Uşaq bezi', 'ədəd', 24.00, 'Baby'), ('Uşaq pürəsi', 'ədəd', 2.20, 'Baby')]
DRIFT = {'Süd 1L': .012, 'Yumurta 10 əd': .015, 'Kərə yağı 200q': .01, 'Mal əti': .008}

tx = []            # dicts: when (local datetime), amount, type, merchant, cat, sub, card, source, by, what, for, one_off, items
def add(when, amount, merchant, cat, sub, by='Ali', source=None, what=None, for_whom=None, one_off=False, kind='expense', items=None, card=None):
    if when > END: return
    if source is None: source = rnd.choice(['applepay', 'applepay', 'push', 'cash'])
    if card is None and source != 'cash': card = rnd.choice(CARD_OF[by])
    tx.append(dict(when=when, amount=round(amount, 2), merchant=merchant, cat=cat, sub=sub, by=by, source=source, card=card if source != 'cash' else None,
                   what=what, for_whom=for_whom, one_off=one_off, type=kind, items=items))
def at(m, d, h=None, mi=None):
    d = min(d, [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1])
    return dt.datetime(2026, m, d, h if h is not None else rnd.randint(8, 21), mi if mi is not None else rnd.randint(0, 59), rnd.randint(0, 59))
def some(m, per_month, fn):
    n = int(per_month) + (1 if rnd.random() < per_month % 1 else 0)
    for _ in range(n): fn(at(m, rnd.randint(1, 31)))
U = lambda a, b: rnd.uniform(a, b)

for m in range(1, 13):
    # fixed every month
    add(at(m, 1, 9, 5), 450, 'Günəbaxan Uşaq Bağçası', 'Childcare', 'Kindergarten', source='push')
    add(at(m, 1, 10, 30), 300, 'Yığım hesabı', 'Savings & investing', 'Savings', source='manual')
    add(at(m, 2, 11, 0), 150, 'Texno Dünya taksit', 'Debt repayment', 'Taksit', source='push')
    add(at(m, 3, 9, 10), 3400, 'Maaş', 'Transfers', 'Salary', source='push', what='Salary', kind='income', card='*1934')
    add(at(m, 5, 9, 40), 1800, 'Maaş', 'Transfers', 'Salary', by='Leyla', source='push', what='Salary', kind='income', card='*6620')
    add(at(m, 4, 19), 55, 'Güc Fitnes', 'Sports & fitness', 'Gym', by='Leyla', source='applepay')
    add(at(m, 6), 18, 'Mobil Xətt', 'Phone & internet', 'Mobile', source='applepay')
    add(at(m, 8), 28 if m < 10 else 32, 'EvNet', 'Phone & internet', 'Home internet', source='applepay')
    gas = [38, 34, 27, 19, 13, 11, 10, 10, 12, 18, 26, 33][m - 1]
    add(at(m, 12), gas * U(.93, 1.07), 'Qaz Təchizatı', 'Utilities', 'Gas', source='applepay')
    add(at(m, 14), [24, 22, 20, 18, 19, 26, 31, 30, 22, 19, 21, 24][m - 1] * U(.95, 1.05), 'Elektrik Təchizatı', 'Utilities', 'Electricity', source='applepay')
    add(at(m, 15), 6.8 * U(.9, 1.1), 'Su Təchizatı', 'Housing & bills', 'Water', source='applepay')
    add(at(m, 9, 7, 0), 11.99 if m < 11 else 13.99, 'KinoBox', 'Subscriptions', 'Streaming', source='push')
    add(at(m, 17, 7, 0), 6.99, 'Melodiya', 'Subscriptions', 'Music', source='push')
    add(at(m, 21, 7, 0), 1.99, 'Bulud+', 'Subscriptions', 'Cloud', source='push')
    # groceries with receipts
    def shop(when, name, lo, hi, by=None):
        by = by or rnd.choice(['Ali', 'Leyla']); src = rnd.choice(['applepay', 'push', 'applepay', 'cash'])
        if src == 'cash' or rnd.random() < .3: return add(when, U(lo, hi), name, 'Groceries', 'Supermarket', by=by, source=src)
        items, total, want = [], 0, U(lo, hi)
        for it in rnd.sample(ITEMS, len(ITEMS)):
            if total >= want: break
            name_, unit, price, grp = it
            if grp == 'Baby' and rnd.random() < .6: continue
            price = round(price * (1 + DRIFT.get(name_, 0) * (m - 1)) * U(.97, 1.03), 2)
            qty = round(U(.4, 2.2), 3) if unit == 'kq' else rnd.choice([1, 1, 1, 2, 3])
            line = round(price * qty, 2); items.append((name_, unit, qty, price, line, grp)); total += line
        add(when, round(sum(i[4] for i in items), 2), name, 'Groceries', 'Supermarket', by=by, source=src, items=items)
    some(m, 8, lambda w: shop(w, 'Nar Market', 18, 70))
    some(m, 4, lambda w: shop(w, 'Səbət Supermarket', 14, 55))
    some(m, 2.5, lambda w: shop(w, 'Günəş Market', 10, 40))
    some(m, 8, lambda w: add(w.replace(hour=rnd.randint(7, 9)), U(.6, 3), 'Təndir Çörək', 'Groceries', 'Bakery', source='cash'))
    some(m, 4, lambda w: add(w, U(3, 15), 'Meyvə Bağı', 'Groceries', 'Fruits & vegetables', source='cash'))
    some(m, 10, lambda w: add(w, U(3, 9), 'Yol Taksi', 'Transport', 'Taxi', by=rnd.choice(['Ali', 'Leyla']), source='applepay'))
    some(m, 5, lambda w: add(w, U(3, 8), 'Sürət Taksi', 'Transport', 'Taxi', by=rnd.choice(['Ali', 'Leyla']), source='applepay'))
    some(m, 6, lambda w: add(w.replace(hour=rnd.randint(8, 10)), U(4, 8), 'Dəmlik Kofe', 'Cafes & restaurants', 'Coffee'))
    some(m, 4, lambda w: add(w, U(5, 12), 'Kofe Küncü', 'Cafes & restaurants', 'Coffee', by=rnd.choice(['Ali', 'Leyla'])))
    some(m, 2.5, lambda w: add(w.replace(hour=rnd.randint(19, 21)), U(25, 60), 'Ləzzət Evi', 'Cafes & restaurants', 'Restaurants', by=rnd.choice(['Ali', 'Leyla'])))
    some(m, .4, lambda w: add(w.replace(hour=rnd.randint(19, 21)), U(50, 110), 'Qala Bistro', 'Cafes & restaurants', 'Restaurants'))
    some(m, 4, lambda w: add(w.replace(hour=rnd.randint(19, 22)), U(15, 40), 'Tez Yemək', 'Food delivery', 'Delivery', by=rnd.choice(['Ali', 'Leyla']), source='applepay'))
    some(m, 3, lambda w: add(w, U(35, 55), 'Yanacaq 24', 'Car', 'Fuel', source=rnd.choice(['applepay', 'cash'])))
    some(m, 2.5, lambda w: add(w, rnd.choice([10, 12, 15]), 'Parıltı Avtoyuma', 'Car', 'Car wash', source='cash'))
    some(m, 2.5, lambda w: add(w, U(5, 40), 'Şəfa Aptek', 'Health', 'Pharmacy', by='Leyla'))
    some(m, 2.5, lambda w: add(w, U(8, 35), 'Oyuncaq Diyarı', 'Kids', 'Toys', by='Leyla', for_whom='Child'))
    some(m, .4, lambda w: add(w, U(30, 80), 'Balaca Moda', 'Kids', 'Clothes & shoes', by='Leyla', for_whom='Child'))
    some(m, .5, lambda w: add(w, 15, 'Usta Bərbər', 'Beauty & care', 'Hair', source='cash'))
    some(m, .35, lambda w: add(w, U(30, 70), 'Salon Lalə', 'Personal care', 'Salon & spa', by='Leyla'))
    some(m, 2.5, lambda w: add(w, U(6, 35), 'Ev Dükanı', 'Home', 'Household supplies'))
    some(m, 2.5, lambda w: add(w, U(6, 40), 'Onlayn Bazar', 'Shopping', 'Online', by='Leyla', source='applepay'))
    some(m, .45, lambda w: add(w, U(40, 150), 'Moda Evi', 'Clothing & shoes', 'Clothes', by=rnd.choice(['Ali', 'Leyla'])))
    some(m, .45, lambda w: add(w.replace(hour=rnd.randint(18, 21)), U(16, 30), 'Kino Ulduz', 'Entertainment', 'Cinema'))
    some(m, .4, lambda w: add(w, U(35, 90), 'Dosta borc', 'Paid for others', 'Friends', source='manual', what='dinner for Rauf'))
# a few bigger, one-off payments
add(at(3, 14, 17, 20), 699, 'Texno Dünya', 'Electronics & gadgets', 'Appliances', source='applepay', what='Washing machine', one_off=True)
add(at(7, 2, 12, 5), 860, 'Səma Avia', 'Travel', 'Flights', source='push', what='Flights to the sea', one_off=True)
add(at(9, 1, 18, 0), 120, 'Balaca Moda', 'Kids', 'Clothes & shoes', by='Leyla', what='Back to kindergarten', for_whom='Child')
tx.sort(key=lambda t: t['when'])

# ---------- the Google-Sheet export (test fixture) ----------
iso = lambda w: w.strftime('%Y-%m-%dT%H:%M:%S')
sheet_tx = [['Date', 'Amount', 'Currency', 'Merchant / where', 'What (purpose)', 'Note', 'Category', 'Subcategory', 'Manual category', 'Manual subcategory', 'Card', 'Source', 'Type', 'Raw', 'One-off', 'For', 'Paid by']]
groc = [['Date', 'Shop', 'Item', 'Item (as printed)', 'Qty', 'Unit', 'Price', 'Total', 'Group', 'Receipt', 'Payment row']]
for t in tx:
    sheet_tx.append([iso(t['when']), t['amount'], 'AZN', t['merchant'], t['what'] or '', None, t['cat'], t['sub'], t['cat'], t['sub'], t['card'], t['source'], t['type'], None,
                     True if t['one_off'] else None, t['for_whom'], 'Me' if t['by'] == 'Ali' else 'Wife'])
    if t['items']:
        t['receipt'] = float(rnd.randint(300000, 899999))
        for (n, u, q, p, line, g) in t['items']: groc.append([iso(t['when']), t['merchant'], n, n.upper(), q, u, p, line, g, t['receipt'], float(len(sheet_tx))])
old_fix = json.load(open(FIX))           # keep the sheet's category rows and kinds, invent only the amounts
budget = [old_fix['Budget'][0]] + [[r[0], float(BUDGET.get(r[0], 0)), r[2], None, None] for r in old_fix['Budget'][1:]]
RULES = [('nar market', 'Groceries', 'Supermarket'), ('səbət', 'Groceries', 'Supermarket'), ('yol taksi', 'Transport', 'Taxi'), ('sürət taksi', 'Transport', 'Taxi'),
         ('tez yemək', 'Food delivery', 'Delivery'), ('kinobox', 'Subscriptions', 'Streaming'), ('melodiya', 'Subscriptions', 'Music'), ('yanacaq', 'Car', 'Fuel'),
         ('dəmlik', 'Cafes & restaurants', 'Coffee'), ('moda evi', 'Clothing & shoes', 'Clothes')]
mapping = [['Keyword (found in merchant or SMS)', 'Category', 'Subcategory', 'Display name', None, 'Unmapped merchants', 'Times', 'Total ₼', None, 'How it works']] + [[k, c, s, None, None, None, None, None, None, None] for k, c, s in RULES]
cards = [['Last 4 digits', 'Card (optional name)', 'Owner', None]] + [[l4, lb, 'Me' if p == 'Ali' else 'Wife', None] for l4, lb, p in CARDS]
json.dump({'Transactions': sheet_tx, 'Mapping': mapping, 'Budget': budget, 'My cards': cards, 'Groceries': groc, 'Skipped': [['Time', 'Source', 'Text received', 'Status']]},
          open(FIX, 'w'), ensure_ascii=False)

# ---------- the sample family (demo.json) ----------
utc = lambda w: (w - dt.timedelta(hours=4)).strftime('%Y-%m-%dT%H:%M:%S.000Z')
out = {k: old[k] for k in ('person', 'members', 'categories', 'subcategories')}
out['now'] = NOW
out['household'] = {'id': 'demo', 'name': 'Sample family', 'currency': 'AZN',
                    'settings': {'pay': 5200, 'bills': [{'id': 'd1', 'name': 'KinoBox Family', 'amount': 4.99, 'day': 9, 'cat': 'Subscriptions', 'match': 'kinobox family', 'trialEnd': '2026-12-09'}]}}
out['budgets'] = [{'id': uid(), 'category_id': CATS[c]['id'], 'amount': f'{a:.2f}'} for c, a in BUDGET.items()]
out['rules'] = [{'id': uid(), 'keyword': k, 'category_id': CATS[c]['id'], 'subcategory_id': sub_id(c, s), 'mine': True, 'sort': str(i), 'tags': [], 'one_off': False, 'learned': False} for i, (k, c, s) in enumerate(RULES)]
out['cards'] = [{'id': uid(), 'last4': l4, 'label': lb, 'person': p} for l4, lb, p in CARDS]
T, R, RI = [], [], []
for i, t in enumerate(tx):
    ts = utc(t['when']); amt = f"{t['amount']:.2f}"
    row = {'id': uid(), 'ts': ts, 'amount': amt, 'type': t['type'], 'merchant': t['merchant'], 'category_id': CATS[t['cat']]['id'], 'subcategory_id': sub_id(t['cat'], t['sub']),
           'category_set_by': 'person', 'card': t['card'], 'source': t['source'], 'paid_by': t['by'], 'one_off': t['one_off'],
           'external_id': f"sheet|{ts}|{amt}|{t['source']}|{t['merchant'].lower()}|1", 'seq': str(i + 5), 'reviewed': True, 'tags': []}
    if t['what']: row['what'] = t['what']
    if t['for_whom']: row['for_whom'] = t['for_whom']
    T.append({k: v for k, v in row.items() if v is not None})
    if t['items']:
        rid = uid(); R.append({'id': rid, 'ts': ts, 'shop': t['merchant'], 'number': str(int(t['receipt'])), 'total': amt, 'transaction_id': row['id']})
        RI += [{'id': uid(), 'receipt_id': rid, 'name': n, 'qty': f'{q:.3f}', 'unit': u, 'price': f'{p:.2f}', 'total': f'{line:.2f}', 'item_type': g} for (n, u, q, p, line, g) in t['items']]
out.update(transactions=T, skipped=[], receipts=R, receipt_items=RI, item_type_rules=[], accounts=[], worth_months=[])
out['goals'] = [{'id': uid(), 'name': 'Summer by the sea', 'target': '2400.00', 'saved': '1350.00', 'due': '2027-06-01T00:00:00.000Z', 'kind': 'Goal', 'every_months': 12},
                {'id': uid(), 'name': 'Rainy-day fund', 'target': '6000.00', 'saved': '3900.00', 'due': '2027-12-01T00:00:00.000Z', 'kind': 'Goal', 'every_months': 12},
                {'id': uid(), 'name': 'New laptop', 'target': '1800.00', 'saved': '1450.00', 'due': '2027-03-01T00:00:00.000Z', 'kind': 'Goal', 'every_months': 12}]
out['wishlist'] = [{'id': uid(), 'name': 'Wireless headphones', 'price': '320.00', 'target': '270.00', 'for_whom': 'Ali', 'added_by': 'Ali'},
                   {'id': uid(), 'name': 'Wooden train set', 'price': '85.00', 'target': '69.00', 'for_whom': 'Kid', 'added_by': 'Leyla'}]
order = ['now', 'person', 'members', 'household', 'categories', 'subcategories', 'budgets', 'rules', 'cards', 'transactions', 'skipped', 'receipts', 'receipt_items',
         'item_type_rules', 'goals', 'accounts', 'worth_months', 'wishlist']
json.dump({k: out[k] for k in order}, open(DEMO, 'w'), ensure_ascii=False, separators=(',', ':'))
print('demo.json:', len(T), 'payments,', len(R), 'receipts,', len(RI), 'receipt lines · fixture:', len(sheet_tx) - 1, 'rows')
