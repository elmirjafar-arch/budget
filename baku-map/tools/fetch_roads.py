from ov import *
import pickle
t=load('transportation','segment',['names','class','subtype','geometry'], ds.field('subtype')=='road', bb=(49.25,39.95,50.45,40.65))
rows=[r for r in t.to_pylist() if r['names'] and r['names'].get('primary')]
print(len(rows)); pickle.dump(rows,open('roads.pkl','wb'))
