import pickle, shapely, json
from shapely.ops import unary_union
land=unary_union([shapely.from_wkb(r['geometry']) for r in pickle.load(open('land2.pkl','rb'))])
print('land bounds', land.bounds, 'area', round(land.area,3))
ra=pickle.load(open('raions.pkl','rb')); d2=pickle.load(open('div2.pkl','rb'))
EN={'Səbail rayonu':('sabail','Sabail'),'Yasamal rayonu':('yasamal','Yasamal'),'Nəsimi rayonu':('nasimi','Nasimi'),'Nərimanov rayonu':('narimanov','Narimanov'),
'Xətai rayonu':('khatai','Khatai'),'Binəqədi rayonu':('binagadi','Binagadi'),'Sabunçu rayonu':('sabunchu','Sabunchu'),'Suraxanı rayonu':('surakhani','Surakhani'),
'Qaradağ rayonu':('garadagh','Garadagh'),'Nizami rayonu':('nizami','Nizami'),'Xəzər rayonu':('khazar','Khazar'),'İçəri Şəhər':('icherisheher','Icherisheher')}
feats=[]
src=[r for r in ra]+[r for r in d2 if r['names']['primary'] in ('Qaradağ rayonu','İçəri Şəhər') and r['class']=='land']
bbox=shapely.box(49.1,39.8,50.7,40.8)
for r in src:
    n=r['names']['primary']; k,en=EN[n]
    g=shapely.from_wkb(r['geometry']).intersection(land).intersection(bbox)
    if g.is_empty: print('EMPTY',n); continue
    # drop tiny islands far away (keep parts > 0.5% of total or big)
    parts=list(getattr(g,'geoms',[g])); parts=[p for p in parts if p.area>g.area*0.004]
    g=unary_union(parts).simplify(0.0006, preserve_topology=True)
    lp=g.representative_point()
    print(f'{en:14s} area={g.area*1e4:7.1f} label=({lp.y:.4f},{lp.x:.4f}) bounds={tuple(round(b,3) for b in g.bounds)} parts={len(parts)}')
    feats.append({'type':'Feature','properties':{'id':k,'name':en,'az':n.replace(' rayonu','')},'geometry':json.loads(shapely.to_geojson(shapely.set_precision(g,0.00001)))})
json.dump({'type':'FeatureCollection','features':feats},open('districts.geojson','w'),separators=(',',':'))
pickle.dump(land,open('land_union.pkl','wb'))
import os; print(os.path.getsize('districts.geojson'))
