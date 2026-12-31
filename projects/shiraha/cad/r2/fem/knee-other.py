# 研究課題（Issue #16）：膝リンク（頬・つなぎ）とすねの関節部の首を、knee-lug.py と同じ荷重・同じ解き方（CalculiX、2 次の四面体）で調べる
#   python3 knee-other.py <link|shin> <要素 mm> <力の向き n（横）|a（縦）> <鋼の肉厚 mm、49 以上は中実> <Ti の肉厚 mm>   結果は fem/README.md の 3
import gmsh,sys,os,numpy as np,subprocess,json
PT,h,D,TS,TB=sys.argv[1],float(sys.argv[2]),sys.argv[3],float(sys.argv[4]),float(sys.argv[5]); here=os.path.dirname(os.path.abspath(__file__)); S=json.load(open(here+'/../shiraha-r2-H2.loads.json')); tag=f'{PT}{int(h)}{D}s{int(TS)}b{int(TB)}'
z_=lambda b,H,t:(b*H**3-(b-2*t)*(H-2*t)**3)/(6*H); Fk=[q['MPa'] for q in S['strength'] if q['item'].startswith('ももの耳のつなぎの箱')][0]*1e6*z_(.656,.5,.095)/.70
J1=np.array([-580.,9550.]); J2=np.array([50.,8750.]); L=np.linalg.norm(J1-J2)
# 座標：u＝部品の軸の向き、v＝横、x＝左右。膝リンクは u＝J2 → J1、すねは u＝下向き
gmsh.initialize(); gmsh.option.setNumber('General.Terminal',0); o=gmsh.model.occ
box=lambda x0,x1,u0,u1,v0,v1:[(3,o.addBox(x0,v0,u0,x1-x0,v1-v0,u1-u0))]; cyl=lambda x0,x1,u,r:[(3,o.addCylinder(x0,0,u,x1-x0,0,0,r))]
fuse=lambda *a:o.fuse(a[0],[e for q in a[1:] for e in q])[0]; cut=lambda a,*b:o.cut(a,[e for q in b for e in q])[0]
cap=lambda x0,x1,a,b,r:fuse(box(x0,x1,a,b,-r,r),cyl(x0,x1,a,r),cyl(x0,x1,b,r))
if PT=='link':
  core=cap(934,1386,520,L,240); yoke=box(831,1489,320,700,-200,200); B=fuse(core,yoke)
  hc=cut(cap(934+TB,1386-TB,520,L,240-TB),cyl(0,3000,L,158+TB)); hy=box(831+98,1489-98,320+TB,700-TB,-200+TB,200-TB); B=cut(B,hc,hy,cyl(0,3000,L,158)); K=[]
  for x0,x1 in((830,928),(1392,1490)):
    c=cap(x0,x1,0,400,240)
    if TS<49: c=cut(c,cut(cap(x0+TS,x1-TS,0,400,240-TS),cyl(0,3000,0,191)))
    K+=cut(c,cyl(0,3000,0,151))
  B=o.cut(B,K,removeTool=False)[0]; o.fragment(B,K); R0,U0=151,0; fixed=lambda x:abs(np.hypot(x[1],x[2]-L)-158)<1; steel=lambda b:b[2]<-200
  reg=[('ST','穴のまわり r<215',lambda C:np.hypot(C[:,1],C[:,2])<215),('ST','頬の腕 u 215〜310',lambda C:(C[:,2]>215)&(C[:,2]<310)),('ST','つなぎ目 u 310〜380',lambda C:(C[:,2]>310)&(C[:,2]<380)),('ST','つなぎの中 u>380',lambda C:C[:,2]>380),('TI','つなぎの箱 u 320〜720',lambda C:C[:,2]<720),('TI','芯 u 720〜840',lambda C:(C[:,2]>720)&(C[:,2]<L-178))]
else:  # v＝y − 50
  neck=box(934,1386,190,730,-220,220); base=box(830,1490,365,750,-350,290); kn=cyl(934,1386,0,270); B=fuse(kn,neck,base,box(934,1386,0,200,-220,220))
  B=cut(B,cut(box(934+TB,1386-TB,0,751,-220+TB,220-TB),cyl(0,3000,0,158+TB)),box(830+TB,1490-TB,365+TB,751,-350+TB,290-TB),cyl(0,3000,0,158)); R0,U0=158,0; fixed=lambda x:x[2]>(749.5 if True else 0); steel=lambda b:False
  reg=[('TI','穴のまわり r<222',lambda C:np.hypot(C[:,1],C[:,2])<222),('TI','首 u 230〜350',lambda C:(C[:,2]>230)&(C[:,2]<350)),('TI','首の付け根 u 350〜420',lambda C:(C[:,2]>350)&(C[:,2]<420)),('TI','土台 u 420〜700',lambda C:(C[:,2]>420)&(C[:,2]<700))]
o.synchronize(); st=[];ti=[]
for _,v in gmsh.model.getEntities(3): (st if steel(o.getBoundingBox(3,v)) else ti).append(v)
for k,v in(('MeshSizeMax',h),('MeshSizeMin',h*.5),('MeshSizeFromCurvature',14),('ElementOrder',2),('Algorithm3D',10),('HighOrderOptimize',1)): gmsh.option.setNumber('Mesh.'+k,v)
gmsh.model.mesh.generate(3); nt,xc,_=gmsh.model.mesh.getNodes(); X=dict(zip(nt.tolist(),xc.reshape(-1,3))); el={}
for g,vs in(('ST',st),('TI',ti)):
  el[g]=[(int(a),b) for v in vs for t,e,n in zip(*gmsh.model.mesh.getElements(3,v)) if t==11 for a,b in zip(e,n.reshape(-1,10)[:,[0,1,2,3,4,5,6,7,9,8]])]
el={g:v for g,v in el.items() if v}; d=np.array({'n':(1,0),'a':(0,1)}[D]) ; f={}; tot=0
for _,s in gmsh.model.getEntities(2):
  for t,e,n in zip(*gmsh.model.mesh.getElements(2,s)):
    if t!=9: continue
    for q in n.reshape(-1,6):
      P=np.array([X[int(k)] for k in q])
      if abs(np.hypot(P[:,1],P[:,2]-U0)-R0).max()>1.5: continue
      a=np.linalg.norm(np.cross(P[1]-P[0],P[2]-P[0]))/2; c=P[3:].mean(0); n1=c[1:]/R0; p=max(0,n1@d)
      if p: tot+=a*p*(n1@d); [f.__setitem__(int(k),f.get(int(k),0)+a*p/3*n1) for k in q[3:]]
used={int(k) for g in el for _,b in el[g] for k in b}; fix=[k for k in used if fixed(X[k])]; sc=Fk/tot; assert fix and tot
with open(tag+'.inp','w') as w:
  w.write('*NODE,NSET=NALL\n'); [w.write('%d,%.5f,%.5f,%.5f\n'%(k,*X[k])) for k in used]
  for m in el: w.write(f'*ELEMENT,TYPE=C3D10,ELSET={m}\n'); [w.write(','.join(map(str,[a]+[int(i) for i in b]))+'\n') for a,b in el[m]]
  w.write('*NSET,NSET=FX\n'); [w.write(f'{k}\n') for k in fix]
  w.write('*MATERIAL,NAME=ST\n*ELASTIC\n205000,.29\n*MATERIAL,NAME=TI\n*ELASTIC\n114000,.33\n'+''.join(f'*SOLID SECTION,ELSET={m},MATERIAL={m}\n' for m in el)+'*BOUNDARY\nFX,1,3\n*STEP\n*STATIC\n*CLOAD\n')
  for k,v in f.items(): w.write(f'{k},2,{v[0]*sc:.6g}\n{k},3,{v[1]*sc:.6g}\n')
  w.write(''.join(f'*EL PRINT,ELSET={m}\nS\n' for m in el)+'*NODE PRINT,NSET=FX,TOTALS=ONLY\nRF\n*END STEP\n')
gmsh.finalize(); r=subprocess.run(['ccx',tag],capture_output=True,text=True,env={**os.environ,'OMP_NUM_THREADS':'2'}); assert 'Job finished' in r.stdout,r.stdout[-500:]
cen={a:np.mean([X[int(i)] for i in b[:4]],0) for g in el for a,b in el[g]}; R={}; sect=None
for l in open(tag+'.dat'):
  if 'stresses' in l: sect='ST' if ' ST' in l.split('set')[1] else 'TI'; R[sect]=[]; continue
  if 'force' in l: sect='RF'; continue
  q=l.split()
  if sect in R and len(q)==8: a,b,c,ab,ac,bc=map(float,q[2:]); R[sect].append((int(q[0]),np.sqrt(((a-b)**2+(b-c)**2+(c-a)**2)/2+3*(ab*ab+ac*ac+bc*bc))))
  elif sect=='RF' and len(q)==3: print('反力 MN',[round(float(v)/1e6,3) for v in q],'荷重 %.3f'%(Fk/1e6),tag,'要素',{m:len(v) for m,v in el.items()})
K={m:(np.array([cen[a] for a,_ in R[m]]),np.array([v for _,v in R[m]])) for m in R}
for m,n,fn in reg:
  C,v=K[m]; k=fn(C); C,v=C[k],v[k]; lim={'ST':1060,'TI':587}[m]; print('%-22s 最大 %5.0f  99%% %5.0f  95%% %5.0f  中央 %4.0f MPa（許容 %d、超え %.1f%%） 最大の所 x,v,u %s'%(m+' '+n,v.max(),*np.percentile(v,[99,95,50]),lim,100*np.mean(v>lim),C[v.argmax()].round().tolist()))
