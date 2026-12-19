import pickle, shapely, sys, re
rows=pickle.load(open('places.pkl','rb'))
def en(n):
    c=n.get('common') or []; d=dict(c) if isinstance(c,list) else c; return d.get('en') or ''
for q in sys.argv[1:]:
    rx=re.compile(q, re.I); hits=[]
    for r in rows:
        n=r['names']['primary'] or ''; e=en(r['names'])
        if rx.search(n) or rx.search(e):
            p=shapely.from_wkb(r['geometry']); hits.append((-(r['confidence'] or 0), n, e, round(p.y,5), round(p.x,5), r['basic_category']))
    hits.sort()
    print('==',q); [print('  ',h[1][:45],'|',h[2][:30],h[3],h[4],h[5],round(-h[0],2)) for h in hits[:5]]
