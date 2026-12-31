# 研究課題（Issue #16）：膝の耳とつなぎの直し案の比較。解き方と荷重は knee-lug.py と同じ。結果は fem/README.md の 2
#   python3 knee-lug-variants.py <要素 mm> <力の向き y|-y|z> <耳の肉厚 mm> <案 G|F|K|M|N|O|P|Q>
#   P・Q＝N・O の角を直した形。N＝後ろへ広げ、もも裏の覆いの内側 14 mm に収め、上を殻の中へ延ばす。O＝N＋前も箱につなぐ。G・F は覆いに収めない試し、K・M は N の前の試し
import gmsh,sys,numpy as np,subprocess,re,json
h=float(sys.argv[1]); D=sys.argv[2]; TW=float(sys.argv[3]) if len(sys.argv)>3 else 30; S=json.load(open(__import__('os').path.join(__import__('os').path.dirname(__import__('os').path.abspath(__file__)),'../shiraha-r2-H2.loads.json'))); V=sys.argv[4]; tag=f'v{V}_{int(h)}{D}t{int(TW)}'
z_=lambda b,H,t:(b*H**3-(b-2*t)*(H-2*t)**3)/(6*H); Fk=[q['MPa'] for q in S['strength'] if q['item'].startswith('ももの耳のつなぎの箱')][0]*1e6*z_(.656,.5,.095)/.70
gmsh.initialize(); gmsh.option.setNumber('General.Terminal',0); o=gmsh.model.occ
def prism(P,x0,x1):  # yz の多角形を x へ
  p=[o.addPoint(x0,y,z) for y,z in P]; l=[o.addLine(p[i],p[(i+1)%len(p)]) for i in range(len(p))]; s=o.addPlaneSurface([o.addCurveLoop(l)]); return [e for e in o.extrude([(2,s)],x1-x0,0,0) if e[0]==3]
def slab(P,z0,z1):
  p=[o.addPoint(x,y,z0) for x,y in P]; l=[o.addLine(p[i],p[(i+1)%len(p)]) for i in range(len(p))]; s=o.addPlaneSurface([o.addCurveLoop(l)]); return [e for e in o.extrude([(2,s)],0,0,z1-z0) if e[0]==3]
cyl=lambda x0,x1,r:[(3,o.addCylinder(x0,-580,9550,x1-x0,0,0,r))]; box=lambda a,b:[(3,o.addBox(*a,*(np.array(b)-np.array(a))))]
def off(P,d):
  import manifold3d as mf; q=mf.CrossSection([np.array(P,float)]); q=q if q.area()>0 else mf.CrossSection([np.array(P[::-1],float)]); return max(q.offset(-d,mf.JoinType.Miter).simplify(2).to_polygons(),key=len).tolist()

# 案ごとの耳の外形（yz）。G＝後ろへ広げる、上へ殻の下まで延ばす、F＝前も箱につなぐ
G=[[-850,9550],[-826,9990],[-790,10000],[-600,10000],[-600,10098],[-100,10098],[-100,9990],[-150,9880],[-240,9730],[-318,9580],[-318,9550]]
if V=='F': G=[[-850,9550],[-835,10098],[-100,10098],[-100,9990],[-150,9880],[-240,9730],[-318,9580],[-318,9550]]
SK=[[830, -900], [1490, -900], [1490, -330], [1434, -236], [1430.9, -141.5], [1415.4, -77.2], [1380.3, -6.3], [1354.5, 26.1], [1309.5, 65.4], [1251.1, 95.7], [1189.1, 111.9], [1139.8, 116.2], [1073.2, 108.8], [1019.9, 92.3], [957.4, 56.0], [920.3, 20.8], [878.6, -39.8], [862.9, -84.4], [850.9, -166.1], [850, -236], [830, -330]]
if V in 'KM':
  G=[[-850,9550],[-826,9990],[-790,10000],[-600,10000],[-600,10098],[-10,10098],[-10,10010],[-60,9920],[-140,9810],[-240,9690],[-318,9570],[-318,9550]]
  if V=='M': G=[[-850,9550],[-835,10098]]+G[5:]
if V in 'NOPQ':   # N＝後ろ −95 まで、上は殻の中 z 10300 まで。O＝さらに前もつなぐ
  G=[[-850,9550],[-826,9990],[-790,10000],[-600,10000],[-600,10098],[-480,10098],[-400,10300],[-160,10300],[-95,10180],[-95,9960],[-150,9830],[-240,9690],[-318,9570],[-318,9550]]
  if V in 'OQ': G=[[-850,9550],[-835,10098]]+G[5:]
def lug(x0,x1):
  O,_=o.fuse(prism(G,x0,x1),cyl(x0,x1,270))
  if TW<49:
    C,_=o.fuse(prism(off(G,TW),x0+TW,x1-TW),cyl(x0+TW,x1-TW,270-TW)); C,_=o.cut(C,cyl(x0,x1,191));
    if V in 'PQ': C,_=o.intersect(C,slab(off(SK,TW),9200,10400))
    O,_=o.cut(O,C)
  if V in 'KMNOPQ':   # 後ろは、もも裏の覆いの内側 14 mm に収める
    if V in "NOPQ": S_,_=o.fuse(slab([p for p in SK],9200,10099),slab(T,10060,10400)); O,_=o.intersect(O,S_)
    else: O,_=o.intersect(O,slab(SK,9200,10200))
  O,_=o.cut(O,cyl(x0-9,x1+9,151)); return O
W=[[-830,9945],[-600,9945],[-320,9840],[-100,10000],[-100,10098],[-830,10098]] if V in 'FMOQ' else [[-600,9950],[-320,9840],[-100,10000],[-100,10098],[-600,10098]]
T=[[.791,-.19],[.794,-.267],[.821,-.369],[.847,-.429],[.883,-.483],[.938,-.537],[1.002,-.576],[1.076,-.6],[1.139,-.604],[1.195,-.596],[1.25,-.577],[1.3,-.549],[1.344,-.513],[1.382,-.47],[1.415,-.418],[1.438,-.365],[1.454,-.309],[1.463,-.231],[1.458,-.143],[1.438,-.058],[1.399,.021],[1.349,.08],[1.295,.119],[1.246,.141],[1.191,.154],[1.134,.159],[1.081,.157],[1.033,.148],[.972,.126],[.914,.088],[.889,.06],[.84,-.013],[.802,-.113]]; T=[[1000*a,1000*b] for a,b in T][::2]
if V in 'PQ': W=W[:-4]+[[-320,9840],[-160,9890],[60,9990],[60,10098]]+W[-1:]
Wo=prism(W,832,1488);
if V in 'PQ': Wo,_=o.intersect(Wo,slab(SK,9200,10200))
To=slab(T,10060,10590); B,_=o.fuse(Wo,To)
Ci=slab(off(T,95),10155,10591); Wc=prism(off([[-600,9950],[-320,9840],[-100,10000],[-100,10300],[-600,10300]],95)[:],927,1393); C,_=o.fuse(Ci,o.intersect(Wc,slab(off(T,95),9800,10200))[0]); B,_=o.cut(B,C)
L=lug(830,928)+lug(1392,1490); B,_=o.cut(B,L,removeTool=False); o.fragment(B,L); o.synchronize()
VV=gmsh.model.getEntities(3); st=[];ti=[]
for _,v in VV: (st if gmsh.model.occ.getBoundingBox(3,v)[2]<9400 else ti).append(v)
gmsh.model.addPhysicalGroup(3,st,1); gmsh.model.addPhysicalGroup(3,ti,2)
gmsh.option.setNumber('Mesh.MeshSizeMax',h); gmsh.option.setNumber('Mesh.MeshSizeMin',h*.5); gmsh.option.setNumber('Mesh.MeshSizeFromCurvature',14); gmsh.option.setNumber('Mesh.ElementOrder',2); gmsh.option.setNumber('Mesh.Algorithm3D',10); gmsh.option.setNumber('Mesh.HighOrderOptimize',1); gmsh.option.setNumber('General.NumThreads',4); gmsh.model.mesh.generate(3)
nt,xc,_=gmsh.model.mesh.getNodes(); X=dict(zip(nt.tolist(),xc.reshape(-1,3)))
el={}
for g,vs in((1,st),(2,ti)):
  el[g]=[]
  for v in vs:
    et,en,nn=gmsh.model.mesh.getElements(3,v)
    for t,e,n in zip(et,en,nn):
      if t==11: el[g]+=[(int(a),b) for a,b in zip(e,n.reshape(-1,10)[:,[0,1,2,3,4,5,6,7,9,8]])]
# 荷重：穴の面へ、向きの側の半分に cos 分布
d={'y':(1,0),'-y':(-1,0),'z':(0,1)}[D]; f={}; tot=0
for _,s in gmsh.model.getEntities(2):
  et,en,nn=gmsh.model.mesh.getElements(2,s)
  for t,e,n in zip(et,en,nn):
    if t!=9: continue
    for q in n.reshape(-1,6):
      P=np.array([X[int(k)] for k in q]); r=np.hypot(P[:,1]+580,P[:,2]-9550)
      if abs(r-151).max()>1.5: continue
      a=np.linalg.norm(np.cross(P[1]-P[0],P[2]-P[0]))/2; c=P[3:].mean(0); n1=np.array([c[1]+580,c[2]-9550])/151; p=max(0,n1@np.array(d))
      if p:
        for k in q[3:]: f[int(k)]=f.get(int(k),0)+a*p/3*n1
        tot+=a*p*(n1@np.array(d))
sc=Fk/tot
fix=[k for k,x in X.items() if x[2]>10589.5]; used=set(int(k) for g in el for _,b in el[g] for k in b); print(tag,'節点',len(used),'要素',{g:len(v) for g,v in el.items()},'Fk %.2f MN'%(Fk/1e6),'固定',len(fix))
with open(tag+'.inp','w') as w:
  w.write('*NODE,NSET=NALL\n'); [w.write('%d,%.5f,%.5f,%.5f\n'%(k,*X[k])) for k in used]
  for g,m in((1,'ST'),(2,'TI')):
    w.write(f'*ELEMENT,TYPE=C3D10,ELSET={m}\n'); [w.write(','.join(map(str,[a]+[int(i) for i in b]))+'\n') for a,b in el[g]]
  w.write('*NSET,NSET=FX\n'); [w.write(f'{k}\n') for k in fix if k in used]
  w.write('*MATERIAL,NAME=S\n*ELASTIC\n205000,.29\n*MATERIAL,NAME=T\n*ELASTIC\n114000,.33\n*SOLID SECTION,ELSET=ST,MATERIAL=S\n*SOLID SECTION,ELSET=TI,MATERIAL=T\n*BOUNDARY\nFX,1,3\n*STEP\n*STATIC\n*CLOAD\n')
  for k,v in f.items(): w.write(f'{k},2,{v[0]*sc:.6g}\n{k},3,{v[1]*sc:.6g}\n')
  w.write('*EL PRINT,ELSET=ST\nS\n*EL PRINT,ELSET=TI\nS\n*NODE FILE\nU\n*NODE PRINT,NSET=FX,TOTALS=ONLY\nRF\n*END STEP\n')
gmsh.finalize(); print(subprocess.run(['ccx',tag],capture_output=True,text=True,env={**__import__('os').environ,'OMP_NUM_THREADS':'2'}).stdout[-200:])
cen={a:np.mean([X[int(i)] for i in b[:4]],0) for g in el for a,b in el[g]}
sect=None; R={}
for l in open(tag+'.dat'):
  if 'stresses' in l: sect='ST' if 'ST ' in l or ' ST' in l.split('set')[1] else 'TI'; R[sect]=[]; continue
  if 'force' in l: sect='RF'; continue
  q=l.split()
  if sect in('ST','TI') and len(q)==8: s=list(map(float,q[2:])); a,b,c,ab,ac,bc=s; R[sect].append((int(q[0]),np.sqrt(((a-b)**2+(b-c)**2+(c-a)**2)/2+3*(ab*ab+ac*ac+bc*bc))))
  elif sect=='RF' and len(q)==3: print('反力 MN',[round(float(v)/1e6,3) for v in q])
for m in R:
  v=np.array([x[1] for x in R[m]]); e=np.array([x[0] for x in R[m]]); i=np.argsort(-v)[:1]; C=np.array([cen[k] for k in e]); print(m,'最大 %.0f'%v.max(),'99.9%% %.0f'%np.percentile(v,99.9),'99%% %.0f'%np.percentile(v,99),'最大の所',C[i[0]].round().tolist())
  far=~((abs(C[:,2]-10000)<60)&(m=='ST')|(m=='TI')&((C[:,2]<10010)&((C[:,0]<960)|(C[:,0]>1360)))|(C[:,2]>10540)); w=np.where(far)[0]; j=w[np.argmax(v[w])]; print('   つなぎ目の角と固定の端を除く 最大 %.0f'%v[j],C[j].round().tolist())
reg=[('ST','穴のまわり r<215',lambda C:np.hypot(C[:,1]+580,C[:,2]-9550)<215),('ST','耳の腕 z 9750〜9820',lambda C:(C[:,2]>9750)&(C[:,2]<9820)&(np.hypot(C[:,1]+580,C[:,2]-9550)>215)),('ST','つなぎ目 z 9820〜9880',lambda C:(C[:,2]>9820)&(C[:,2]<9880)),('ST','つなぎの中 z>9880',lambda C:C[:,2]>9880),('TI','箱の下 z<10000',lambda C:C[:,2]<10000),('TI','箱と殻内の境 z 10000〜10160',lambda C:(C[:,2]>10000)&(C[:,2]<10160)),('TI','殻の中 z 10160〜10500',lambda C:(C[:,2]>10160)&(C[:,2]<10500))]
for m,n,fn in reg:
  v=np.array([x[1] for x in R[m]]); C=np.array([cen[x[0]] for x in R[m]]); k=fn(C); v=v[k]; print('%-28s 最大 %5.0f  99%% %5.0f  95%% %5.0f  中央 %5.0f MPa  最大の所 %s'%(n,v.max(),np.percentile(v,99),np.percentile(v,95),np.median(v),C[k][v.argmax()].round().tolist()))

import math; vol={1:0,2:0}
for g in el:
  for _,b in el[g]: p=[X[int(i)] for i in b[:4]]; vol[g]+=abs(np.dot(p[1]-p[0],np.cross(p[2]-p[0],p[3]-p[0])))/6e9
k=np.array([[*cen[a],v] for a,v in R['ST']]); i=np.argsort(-k[:,3])[:400]; print('鋼の上位（xyz,MPa）',k[i[::80]].round().tolist()); print('許容 1060 を超える鋼の体積の割合 %.2f%%'%(100*np.mean(k[:,3]>1060)))
q=np.array([[*cen[a],v] for a,v in R['TI']]); q=q[q[:,2]<10530]; i=np.argsort(-q[:,3])[:400]; print('Tiの上位',q[i[::80]].round().tolist(),'587 超え %.2f%%'%(100*np.mean(q[:,3]>587)))
print('質量 kg 鋼 %.0f チタン %.0f'%(vol[1]*7850,vol[2]*4430))
