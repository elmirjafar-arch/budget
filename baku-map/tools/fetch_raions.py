from ov import *
import shapely, pickle
t=load('divisions','division_area',['id','subtype','names','class','geometry','country','division_id'], (ds.field('country')=='AZ')&(ds.field('subtype')=='locality'), bb=(48.9,39.6,51.0,41.0))
rows=[r for r in t.to_pylist() if 'rayon' in r['names']['primary'].lower() or 'İçərişəhər' in r['names']['primary'] or 'Qaradağ' in r['names']['primary']]
for r in rows: print(r['names']['primary'], r['class'], round(shapely.from_wkb(r['geometry']).area*1e4,1))
pickle.dump(rows,open('raions.pkl','wb'))
land=load('base','land',['id','class','subtype','geometry','names'], bb=(48.9,39.6,51.0,41.0))
print(land.num_rows); pickle.dump(land.to_pylist(),open('land.pkl','wb'))
