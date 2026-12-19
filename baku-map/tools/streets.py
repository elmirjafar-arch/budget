import pickle, shapely, shapely.ops, json, collections, math
rows=pickle.load(open('roads.pkl','rb'))
RANK={'motorway':0,'trunk':1,'primary':2,'secondary':3,'tertiary':4,'residential':5,'unclassified':6,'living_street':6,'service':7,'pedestrian':7,'footway':8}
def en(n):
    c=n.get('common') or []; d=dict(c) if isinstance(c,list) else c; return d.get('en')
groups=collections.defaultdict(list)
for r in rows:
    nm=r['names']['primary'].strip()
    if len(nm)<3: continue
    g=shapely.from_wkb(r['geometry'])
    groups[nm].append((g, r['class'], en(r['names'])))
out=[]
for nm,segs in groups.items():
    # split same-named streets in different places: cluster by ~2.5 km
    clusters=[]
    for g,c,e in segs:
        p=g.interpolate(0.5,normalized=True)
        for cl in clusters:
            if math.hypot((cl['p'].x-p.x)*85,(cl['p'].y-p.y)*111)<2.5:
                cl['segs'].append((g,c,e)); break
        else: clusters.append({'p':p,'segs':[(g,c,e)]})
    for cl in clusters:
        geoms=[s[0] for s in cl['segs']]; L=sum(x.length for x in geoms)*100  # ~km
        cls=min((s[1] or 'x' for s in cl['segs']), key=lambda c: RANK.get(c,9))
        if RANK.get(cls,9)>=7 and L<0.3: continue
        u=shapely.ops.linemerge(shapely.MultiLineString([x for x in geoms if x.geom_type=='LineString'])) if len(geoms)>1 else geoms[0]
        longest=max(getattr(u,'geoms',[u]), key=lambda x:x.length)
        mid=longest.interpolate(0.5,normalized=True)
        e=next((s[2] for s in cl['segs'] if s[2]), None)
        out.append([nm, e if e and e!=nm else 0, round(mid.x,5), round(mid.y,5), RANK.get(cls,9), round(L,1)])
import shapely.ops
out.sort(key=lambda x:(x[4], -x[5]))
print(len(out)); print(out[:8])
json.dump(out,open('../src/data/streets.json','w'),ensure_ascii=False,separators=(',',':'))
import os; print(os.path.getsize('../src/data/streets.json'))
