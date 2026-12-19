from ov import *
import shapely, pickle
bb=(49.1,39.8,50.7,40.8)
def loadi(theme,typ,cols,extra):
    d=ds.dataset(f'{R}/theme={theme}/type={typ}', filesystem=fs, format='parquet')
    f=(ds.field('bbox','xmax')>bb[0])&(ds.field('bbox','xmin')<bb[2])&(ds.field('bbox','ymax')>bb[1])&(ds.field('bbox','ymin')<bb[3])&extra
    return d.to_table(columns=cols, filter=f).to_pylist()
land=loadi('base','land',['subtype','class','geometry'], ds.field('subtype')=='land')
print(len(land), [ (r['class'], round(shapely.from_wkb(r['geometry']).area,2)) for r in land][:20])
pickle.dump(land,open('land2.pkl','wb'))
div=loadi('divisions','division_area',['subtype','names','class','geometry'], (ds.field('country')=='AZ')&((ds.field('subtype')=='region')|(ds.field('subtype')=='neighborhood')))
pickle.dump(div,open('div2.pkl','wb')); print([(r['subtype'],r['names']['primary'],r['class']) for r in div])
