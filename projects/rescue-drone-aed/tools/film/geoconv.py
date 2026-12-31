import json,sys
from shapely.geometry import shape,LineString,box,mapping,Polygon
from shapely.ops import unary_union,split
src=json.load(open(sys.argv[1]))
fs=src.get('features') or [ {'type':'Feature','id':f['id'],'properties':f['values'],'geometry':f['geometry']} for f in src['layers'][0]['features']]
x0=min(c[0] for f in fs for c in [shape(f['geometry']).bounds]);y0=min(shape(f['geometry']).bounds[1] for f in fs);x1=max(shape(f['geometry']).bounds[2] for f in fs);y1=max(shape(f['geometry']).bounds[3] for f in fs)
bb=[x0,y0,x1,y1];out=[]
seaF=[f for f in fs if f['properties']['kind']=='sea'];sea=unary_union([shape(f['geometry']) for f in seaF]);land=box(*bb).difference(sea.buffer(1e-7))
lands=[g for g in getattr(land,'geoms',[land]) if g.area>box(*bb).area*.2]
for g in lands: out.append({'type':'Feature','id':'land','properties':{'kind':'land'},'geometry':mapping(Polygon(g.exterior))})
W={'river-1':56};
for f in fs:
  p=f['properties'];g=shape(f['geometry'])
  if p['kind']=='river':
    b=g.buffer(W.get(f['id'],27)/111000).intersection(lands[0]);
    for q in getattr(b,'geoms',[b]): out.append({'type':'Feature','id':f['id']+'-w','properties':{'kind':'water'},'geometry':mapping(Polygon(q.exterior))})
  i=0
  for q in getattr(g,'geoms',[g]):
    pp=dict(p);
    if p['kind']=='road': pp['class']='major' if f['geometry']['type']=='LineString' else 'minor'
    out.append({'type':'Feature','id':f['id'] if i==0 else f"{f['id']}-{i}",'properties':pp,'geometry':mapping(q)});i+=1
json.dump({'bbox':bb,'features':out},open('/root/v/geo.json','w'),ensure_ascii=False);print(bb,len(out))
