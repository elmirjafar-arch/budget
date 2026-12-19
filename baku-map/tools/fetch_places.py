from ov import *
import pickle
t=load('places','place',['names','geometry','confidence','basic_category'], bb=(49.3,40.0,50.5,40.7))
rows=t.to_pylist(); print(len(rows)); pickle.dump(rows,open('places.pkl','wb'))
