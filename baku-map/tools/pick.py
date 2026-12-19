import pickle, shapely, json, math, re
R=pickle.load(open('places.pkl','rb')); land=pickle.load(open('land_union.pkl','rb'))
from shapely.prepared import prep; L=prep(land)
D=json.load(open('districts.geojson')); DP=[(f['properties']['name'],prep(shapely.geometry.shape(f['geometry']))) for f in D['features'] if f['properties']['id']!='icherisheher']
def district(p):
    for n,g in DP:
        if g.contains(p): return n
    return 'Absheron'
def en(n):
    c=n.get('common') or []; d=dict(c) if isinstance(c,list) else c; return d.get('en')
CAT={'hospital':(['hospital'],9,1500),'police':(['police_station'],9,1500),'dealership':(['auto_dealer','vehicle_dealer'],8,1200),
'clothing':(['fashion_and_apparel_store'],9,900),'restaurant':(['restaurant'],12,900),'bar':(['bar','dance_club','nightlife_venue'],11,700),'garage':(['automotive_service'],7,1800)}
bad=re.compile(r'[\u0400-\u04FF]|EXPARGO|\bMMC\b|ASC\b|LLC|^\W|\d{5,}|\.az\b|http', re.I)
def dist(a,b): return math.hypot((a[0]-b[0])*111000, (a[1]-b[1])*85000)
out={}
for cat,(bcs,n,mind) in CAT.items():
    cand=[]
    for r in R:
        if r['basic_category'] not in bcs: continue
        nm=en(r['names']) or r['names']['primary'] or ''
        if not nm or bad.search(nm) or len(nm)>34 or len(nm)<4: continue
        p=shapely.from_wkb(r['geometry'])
        if not (49.70<p.x<50.20 and 40.29<p.y<40.60) or not L.contains(p): continue
        cand.append(((r['confidence'] or 0), nm.strip(), p))
    cand.sort(key=lambda c:-c[0]); sel=[]
    # spread: central city first allowed denser, but enforce min distance
    for conf,nm,p in cand:
        if conf<0.6: break
        if any(dist((p.y,p.x),(s[2].y,s[2].x))<mind for s in sel): continue
        if any(nm.lower()==s[1].lower() for s in sel): continue
        sel.append((conf,nm,p))
        if len(sel)>=n: break
    out[cat]=[{'name':nm,'lat':round(p.y,5),'lng':round(p.x,5),'district':district(p),'conf':round(c,2)} for c,nm,p in sel]
    print('==',cat); [print('   ',x) for x in out[cat]]
json.dump(out,open('picked.json','w'),ensure_ascii=False,indent=1)
