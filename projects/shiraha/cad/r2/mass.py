# 質量・重心・慣性テンソル（H2）。仮定は mass-spec.json。
#   python3 cad/r2/mass.py <dump のフォルダー（人の姿勢）> <書き出す先頭の名前> [設計トルクの JSON]
# 数え方：部品ごとに体を 1 つに合わせ（部品の中で重なる体を二重に数えない）、外に出た面の面積 × 肉厚 × 密度を外殻の質量とする。
#   面がどの体のものかで材料と肉厚を選ぶ。体の質量は、その体を中実にした質量を超えない。軸・ピンは中実。
#   内部の骨は外殻（al・ti）の一定割合を部品の中に一様に、駆動部は関節の設計トルクから、電源などは点（半径 r の球）で足す。
import sys,re,json,csv,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from cadmesh import *
D,OUT=sys.argv[1:3]; TQ=json.load(open(sys.argv[3])) if len(sys.argv)>3 else {}
SP=json.load(open(os.environ.get('MASS_SPEC') or os.path.join(os.path.dirname(os.path.abspath(__file__)),'mass-spec.json'))); A=Asm(D); MAT=SP['materials']
def rule(c,b):
  for r in SP['rules']:
    if re.search(r['part'],c) and re.search(r['body'],b): return r
def pt(m,c): c=np.array(c); return m,m*c,m*np.outer(c,c)      # 質量、1 次、2 次の積率（部品の座標、m）
def ball(m,c,r): a=pt(m,c); return a[0],a[1],a[2]+m*r*r/5*np.eye(3)
def tris(P,F,w): # 面ごとの質量 w。中点 3 点で 2 次まで正確
  a,b,c=P[F[:,0]],P[F[:,1]],P[F[:,2]]; M=w.sum(); s1=((a+b+c)/3*w[:,None]).sum(0); s2=sum(np.einsum('i,ij,ik->jk',w/3,q,q) for q in((a+b)/2,(b+c)/2,(c+a)/2)); return M,s1,s2
def vol(P,F): # 中身の詰まった立体（密度 1）
  a,b,c=P[F[:,0]],P[F[:,1]],P[F[:,2]]; v=np.einsum('ij,ij->i',a,np.cross(b,c))/6; s=a+b+c
  return v.sum(),(v[:,None]*s/4).sum(0),np.einsum('i,ij,ik->jk',v/20,s,s)+sum(np.einsum('i,ij,ik->jk',v/20,q,q) for q in(a,b,c))
def add(*x): return tuple(sum(q[k] for q in x) for k in range(3))
def scale(x,k): return tuple(q*k for q in x)
MASS={}; rows=[]; bodies=[]
for c in A.idx:
  if c=='ground': continue
  names=A.names(c); org=[A.body(c,b).as_original() for b in names]; ids={m.original_id():b for m,b in zip(org,names)}
  U=mf.Manifold.batch_boolean(org,mf.OpType.Add); me=U.to_mesh(); P=me.vert_properties[:,:3].astype(float)/1000; F=me.tri_verts.astype(int)
  V=sum(m.volume() for m in org)/1e9; VU=U.volume()/1e9; full=vol(P,F); shell=[]; fr=0; solid=0; kinds={}
  ri=me.run_index; ro=me.run_original_id; face={}
  for k in range(len(ro)): face.setdefault(ids[ro[k]],[]).append(F[ri[k]//3:ri[k+1]//3])
  for m,b in zip(org,names):
    r=rule(c,b); q=MAT[r['material']]; rho=q['rho']; vb=m.volume()/1e9
    if b not in face: continue
    f=np.vstack(face[b]); ar=np.linalg.norm(np.cross(P[f[:,1]]-P[f[:,0]],P[f[:,2]]-P[f[:,0]]),axis=1)/2
    if r['wall'] is None: me2=m.to_mesh(); x=scale(vol(me2.vert_properties[:,:3].astype(float)/1000,me2.tri_verts.astype(int)),rho)
    else:
      t_=r['wall'] if 'wallZ' not in r else np.interp(P[f,2].mean(1),*zip(*r['wallZ'])); w=ar*t_*rho; lim=vb*rho   # wallZ = 部品の座標の高さ z（m）ごとの肉厚
      if w.sum()>lim: w*=lim/w.sum()
      x=tris(P,f,w)
      if 'core' in q: x=add(x,tris(P,f,ar/ar.sum()*vb*q['core']))
    shell.append(x); kinds[r['material']]=kinds.get(r['material'],0)+x[0]
    if r['material'] in('al','ti') and r['wall']: fr+=x[0]*SP['frame']['ratio']
    bodies.append([c,b,r['material'],'中実' if r['wall'] is None else '高さで変化' if 'wallZ' in r else r['wall']*1000,round(vb*1000,2),round(ar.sum(),3),round(x[0],1)])
  s=add(*shell); f=scale(full,fr/full[0]); MASS[c]={'shell':s,'frame':f,'eq':(0.,np.zeros(3),np.zeros((3,3))),'V':V,'VU':VU,'kinds':kinds}
lump=[]
def put(c,m,at,r,name): MASS[c]['eq']=add(MASS[c]['eq'],ball(m,at,r)); lump.append([c,name,round(m),*[round(v,3) for v in at]])
for l in SP['lumps']: put(l['part'],l['kg'],l['at'],l['r'],l['id'])
AC=SP['actuators']
for j,q in AC['joints'].items():
  for s in 'lr':
    J=A.joints[f'{j}-{s}']; at=[v['literalMm']/1000 for v in J['parent']['offset']['translation']]; m=max(AC['minKg'],TQ.get(j,0)/AC['torquePerKg'])
    for p in q['split']:
      c=p if p=='torso' else f'{p}-{s}'; cm=MASS[c]['shell'][1]/MASS[c]['shell'][0]; d=cm-np.array(at); d/=np.linalg.norm(d); put(c,m/2,np.array(at)+d*.6*(p!='torso'),.25,f'駆動部 {j}')
TOT=add(*[add(x['shell'],x['frame'],x['eq']) for x in MASS.values()])[0]
def prop(x): m,s,q=x; g=s/m; C=q-m*np.outer(g,g); return m,g,np.trace(C)*np.eye(3)-C
os.makedirs(os.path.dirname(OUT) or '.',exist_ok=True)
with open(OUT+'.parts.csv','w',newline='') as f:
  w=csv.writer(f); w.writerow('部品,質量 kg,外殻 kg,内部の骨 kg,駆動部・機器 kg,体の体積の合計 L,重なりを除いた体積 L,重心 x mm,y,z,Ixx kg·m²,Iyy,Izz,Ixy,Ixz,Iyz（重心まわり・部品の座標）'.split(','))
  for c,x in MASS.items():
    m,g,I=prop(add(x['shell'],x['frame'],x['eq'])); x['prop']=(m,g,I)
    w.writerow([c,*[round(v,1) for v in(m,x['shell'][0],x['frame'][0],x['eq'][0],x['V']*1000,x['VU']*1000)],*[round(v*1000) for v in g],*[f'{v:.4g}' for v in(I[0,0],I[1,1],I[2,2],I[0,1],I[0,2],I[1,2])]])
with open(OUT+'.bodies.csv','w',newline='') as f: w=csv.writer(f); w.writerow('部品,体,材料,肉厚 mm,体積 L,外に出た面 m²,質量 kg'.split(',')); w.writerows(bodies)
json.dump({'total':TOT,'mass':{c:{'m':x['prop'][0],'g':x['prop'][1].tolist(),'I':x['prop'][2].tolist()} for c,x in MASS.items()},'lumps':lump},open(OUT+'.json','w'),ensure_ascii=False,indent=1)
grp=lambda c:re.sub(r'-?\d*-?[lr]$|\d+$','',c)
G={}
for c,x in MASS.items():
  g=G.setdefault(grp(c),[0]*5); 
  for i,v in enumerate((x['prop'][0],x['shell'][0],x['frame'][0],x['eq'][0],(x['V']-x['VU'])*1000)): g[i]+=v
print('全体',round(TOT),'kg  外殻',round(sum(x['shell'][0] for x in MASS.values())),'骨',round(sum(x['frame'][0] for x in MASS.values())),'駆動部・機器',round(sum(x['eq'][0] for x in MASS.values())))
for k,v in sorted(G.items(),key=lambda x:-x[1][0]): print(f'  {k:18s}',*[f'{q:9.0f}' for q in v])
