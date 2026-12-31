# 支持の安定（H-00〜H-12）と着地荷重（H2）。質量は mass.py の結果を使う。
#   python3 cad/r2/loads.py <dump（人の姿勢）> <mass.json> <書き出す先頭の名前>
# 剛体の釣り合いと、上下 1 自由度 + 足先の質量の 2 質点の着地。床は剛、足裏はばねと減衰。仮定は下の ASM と mass-spec.json。
# 応力は棒・殻の曲げの手計算で、FEM ではない。座屈・疲労・衝突の局所破壊は見ていない
import sys,json,os,re; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from cadmesh import *; from scipy.spatial import ConvexHull; from scipy.optimize import nnls
D,MJ,OUT=sys.argv[1:4]; A=Asm(D); MS=json.load(open(MJ)); M=MS['mass']; G=9.80665; GROUND=33.5
ASM={'footStiffness':5e7,'footDamping':.3,'strokeUse':.8,'rampS':.08,'actuatorLever':.40,'designSpeed':3.0,'designSpeedOneLeg':1.5,'margin':1.25,'safety':1.5,'linerLimitMPa':140,'linerEdgeMPa':210,'fatigueSafety':1.3}
verts={c:np.vstack([np.fromfile(f'{D}/{f}.v','f4').reshape(-1,3) for _,f in A.idx[c]]) for c in A.idx if re.match('foot|toe|rear-toe|shin|knee-link',c)}
def X(t,p): return t[:,:3]@np.asarray(p,float)+t[:,3]
def state(f):
  t={c:T(p) for c,p in A.forms[f].items()}; m=np.array([M[c]['m'] for c in M]); g=np.array([X(t[c],np.array(M[c]['g'])*1000) for c in M])/1000
  J={}
  for j in ('j-hip','j-knee','j-knee-flex','j-foot','j-arm','j-elbow'):
    for s in 'lr':
      q=A.joints[f'{j}-{s}']; J[f'{j}-{s}']=X(t[q['parent']['componentPath'][0][2:]],[v['literalMm'] for v in q['parent']['offset']['translation']])/1000
  return t,list(M),m,g,J
def contacts(t,tol):
  r={}
  for c,v in verts.items():
    w=v@t[c][:,:3].T+t[c][:,3]; k=w[:,2]<GROUND+tol
    if k.any(): r[c]=w[k]/1000
  return r
def margin(P,c):
  if len(P)<3: return None
  h=ConvexHull(P[:,:2]); return float(-(h.equations[:,:2]@c+h.equations[:,2]).max())
DIST={'j-hip':['thigh','knee-link','shin','foot','toe-0','toe-1','toe-2','rear-toe'],'j-knee':['knee-link','shin','foot','toe-0','toe-1','toe-2','rear-toe'],'j-knee-flex':['shin','foot','toe-0','toe-1','toe-2','rear-toe'],'j-foot':['foot','toe-0','toe-1','toe-2','rear-toe'],'j-arm':['upper','fore','hand'],'j-elbow':['fore','hand']}
def torques(st,F): # F = [(脚, 作用点, 力 N)]。関節の先の側の重さと床反力のつり合い。x 軸まわり（前後）と大きさ
  t,cs,m,g,J=st; r={}
  for j in DIST:
    for s in 'lr':
      p=J[f'{j}-{s}']; q=np.zeros(3)
      for c in DIST[j]: k=cs.index(f'{c}-{s}'); q+=np.cross(g[k]-p,[0,0,-m[k]*G])
      if j not in('j-arm','j-elbow'):
        for a,x,f in F:
          if a[0]==s and (a[1]=='foot' or j in('j-hip','j-knee')): q+=np.cross(x-p,[0,0,f])   # 膝で支えるときは股と収納の軸だけに掛かる
      r[f'{j}-{s}']=(float(q[0]),float(np.linalg.norm(q)))
  return r
res={'assumptions':ASM,'support':[]}; W=MS['total']*G; path=[]
print('支持の安定（重心から支持の領域の縁までの余裕 mm。+ が内側）  床から 10 mm 以内 / 40 mm 以内を接地とみなす')
order=[f for f in A.forms if f.startswith('H-')]
for f in order:
  st=state(f); t,cs,m,g,J=st; c=(m[:,None]*g).sum(0)/m.sum(); row={'form':f,'cog':[round(v*1000) for v in c]}
  for tol,k in((10,'margin10'),(40,'margin40')):
    K=contacts(t,tol); P=np.vstack(list(K.values())) if K else np.zeros((0,3)); q=margin(P,c[:2]) if len(P)>=3 else None; row[k]=None if q is None else round(q*1000)
    if tol==40 and K:
      # 接地の組（足ごと・膝）へ重さを分ける：組の中で重心に最も近い点を作用点に取り、力とモーメントのつり合いを負でない力で解く
      cl={}
      for a,v in K.items(): cl.setdefault((a[-1],'knee' if re.match('shin|knee',a) else 'foot'),[]).append(v)
      pts=[]
      for a,v in cl.items():
        v=np.vstack(v); h=v[ConvexHull(v[:,:2]).vertices] if len(v)>3 else v; pts+=[(a,x) for x in h]
      Am=np.array([[1]*len(pts),[p[1][0]-c[0] for p in pts],[p[1][1]-c[1] for p in pts]]); reg=1e-5*np.eye(len(pts))
      fz,_=nnls(np.vstack([Am,reg]),np.concatenate([[W/1e5,0,0],np.zeros(len(pts))])); fz*=1e5
      FF=[(p[0],p[1],v) for p,v in zip(pts,fz) if v>1]; row['load']={}
      for a,_,v in FF: row['load']['-'.join(a)]=float(row['load'].get('-'.join(a),0)+v/W)
      row['load']={k:round(v,3) for k,v in row['load'].items()}
      row['torque']={k:round(v[1]/1e3) for k,v in torques(st,FF).items()}; row['residual']=round(abs(fz.sum()/W-1),3)
      row['tipG']=None if row[k] is None else round(row[k]/1000/c[2],3)
  res['support'].append(row)
  print(f"  {f[:24]:26s} 重心 {row['cog']} 余裕 {row['margin10']} / {row['margin40']}  倒れる横加速度 {row.get('tipG')} g  荷重 {row.get('load')}")
# 着地の経路：左右同じ姿勢から、膝の角度 → 重心の高さ・関節の腕（重心の鉛直線から関節までの前後の距離）
for f in order:
  if f[:4] not in('H-01','H-06','H-09','H-07'): continue
  t,cs,m,g,J=state(f); c=(m[:,None]*g).sum(0)/m.sum(); fl=[v for k,v in A.values[f]['j-knee-flex-l'].items()][0]['literalRad']*57.29578
  path.append((fl,c[2],*[J[f'{j}-l'][1]-c[1] for j in('j-hip','j-knee-flex','j-foot','j-knee')]))
path=sorted(path); path=np.array([[0,*(2*np.array(path[0][1:])-np.array([np.interp(60,[p[0] for p in path],[p[i] for p in path]) for i in range(1,6)])+0)]]+path) if path[0][0]>1 else np.array(path); path[0,1]=path[1,1]+.306   # 0° は外挿（H-00 は翼の形が違い重心を比べられない）。高さは胴が下がる量 306 mm
print('着地の経路（膝°, 重心の高さ m, 股・膝・足首・収納の軸の腕 m）'); print(path.round(3))
feet=sum(M[f'{c}-l']['m'] for c in('foot','toe-0','toe-1','toe-2','rear-toe')); MU=feet+.3*M['shin-l']['m']
zf=lambda x:np.interp(x,path[:,0],path[:,1]); inv=lambda z:np.interp(z,path[::-1,1],path[::-1,0])
def run(v0,Fd,Mb,mu,K,C,dt=1e-4):   # 力 Fd（立ち上がり rampS）で胴を止めるまで。胴の沈み・床反力の最大・時間
  xb=xf=0.; vb=vf=v0; t=0.; pk=0.; tr=ASM['rampS']; h=[]
  while vb>0 and t<8:
    N=K*xf+C*vf if xf>0 else 0.; N=N if N>0 else 0.; F=Fd*(t/tr if t<tr else 1)
    vb+=(G-F/Mb)*dt; vf+=(G+(F-N)/mu)*dt; xb+=vb*dt; xf+=vf*dt; t+=dt; pk=N if N>pk else pk; h.append((xb-xf,F))
  return xb,pk,t,np.array(h[::20])
def land(v0,legs,flex0,flexMax,k=None):
  k=k or ASM['footStiffness']; mu=MU*legs; Mb=MS['total']-mu; K=k*legs; C=2*ASM['footDamping']*np.sqrt(K*mu); z0=zf(flex0); s=z0-zf(flexMax)
  # 減速は 0.5 g を基本にし、それで深さが足りない速さでは、使える深さの strokeUse 倍で止まる力まで上げる
  goal=min(ASM['strokeUse']*s,v0*v0/(2*.5*G)+v0*ASM['rampS']); lo,hi=Mb*G*1.01,Mb*G*60
  for _ in range(22):
    m=(lo*hi)**.5
    if run(v0,m,Mb,mu,K,C)[0]>goal: lo=m
    else: hi=m
  xb,pk,t,h=run(v0,hi,Mb,mu,K,C); q=inv(z0-np.clip(h[:,0],0,s)); f=h[:,1]/legs; arm=[np.abs(np.interp(q,path[:,0],path[:,i])) for i in(2,3,4,5)]
  return dict(v=v0,legs=legs,grf=float(pk),g=float(pk/W),leg=float(f.max()),decel=float(hi/Mb/G-1),hip=float((f*arm[0]).max()),knee=float((f*arm[1]).max()),ankle=float((f*arm[2]).max()),fold=float((f*arm[3]).max()),stroke=float(xb),avail=float(s),flex=float(q.max()),time=float(t),k=k)
cases=[land(v,2,25,110) for v in(1,2,3,4,6,8,10)]+[land(v,1,10,75) for v in(.5,1,1.5,2,3,4)]
des={}
for c in cases:
  if (c['legs'],c['v']) in((2,ASM['designSpeed']),(1,ASM['designSpeedOneLeg'])):
    for a,b in(('j-hip','hip'),('j-knee-flex','knee'),('j-foot','ankle'),('j-knee','fold')): des[a]=max(des.get(a,0),c[b]*ASM['margin'])
for r in res['support']:
  for k,v in r.get('torque',{}).items(): des[k[:-2]]=max(des.get(k[:-2],0),v*1e3*ASM['margin'])
print('着地（脚の数, 速度 m/s, 床反力の最大 MN（体重の倍）, 1 脚の力 MN, 股・膝・足首・収納の軸のトルク MN·m, 使った深さ m, 膝の最大 °）')
for c in cases:
  over=[n for j,n,b in(('j-hip','股','hip'),('j-knee-flex','膝','knee'),('j-foot','足首','ankle')) if c[b]>des[j]*1.001]; c['over']=over
  print(f"  {c['legs']} 脚 {c['v']:4.1f}  {c['grf']/1e6:6.2f} ({c['g']:4.1f})  {c['leg']/1e6:5.2f}  {c['hip']/1e6:5.2f} {c['knee']/1e6:5.2f} {c['ankle']/1e6:5.2f} {c['fold']/1e6:5.2f}  {c['stroke']:.2f}  {c['flex']:.0f}  減速 {c['decel']:.2f} g {'設計トルクを超える：'+'・'.join(over) if over else ''}")
print('足裏の硬さの感度（2 脚 3 m/s）',[(k,round(land(3,2,25,110,k)['grf']/1e6,2)) for k in(2.5e7,5e7,1e8,2e8)])
res['landing']=cases; res['design']=des; print('設計トルク（余裕 %.2f 倍込み）MN·m'%ASM['margin'],{k:round(v/1e6,2) for k,v in des.items()})
# 強度の手計算：設計ケース（2 脚 3 m/s・1 脚 1.5 m/s）の大きい方
SP=json.load(open(os.environ.get('MASS_SPEC') or os.path.join(os.path.dirname(os.path.abspath(__file__)),'mass-spec.json'))); Y={k:v['yield']/1e6 for k,v in SP['materials'].items()}
dc=[c for c in cases if (c['legs'],c['v']) in((2,3.0),(1,1.5))]; F=max(c['leg'] for c in dc)*ASM['margin']; L=ASM['actuatorLever']
tube=lambda ro,ri:np.pi*(ro**4-ri**4)/(4*ro); area=lambda ro,ri:np.pi*(ro*ro-ri*ri); S=[]
def chk(name,sig,lim,note): S.append(dict(item=name,MPa=round(sig/1e6),limit=round(lim),use=round(sig/1e6*ASM['safety']/lim,2),note=note))
chk('股の軸の首（半径 190・肉厚 45 mm）曲げ',F*.36/tube(.19,.145),Y['steel'],'力 %.2f MN × 座からの張り出し 0.36 m'%(F/1e6))
Fh=F+des['j-hip']/L; chk('股の球（半径 420 mm）の面圧',Fh/(np.pi*.42**2),ASM['linerLimitMPa'],'駆動部の反力（腕 0.4 m）込み %.1f MN'%(Fh/1e6))
BW,PR,PB=.45,.150,.085   # 膝の軸受の幅・ピンの半径・中空の半径（shiraha-mech.mjs と同じ）。中空は外側の 160 mm を除く
for j,n in(('j-knee-flex','屈曲（下）'),('j-knee','収納（上）')):
  Fk=F+des[j]/L; chk(f'膝の{n}のピン（半径 150・中空 85 mm・両側支持）曲げ',Fk/2*(BW/4+.055)/tube(PR,PB),Y['steel'],'駆動部の反力込み %.1f MN、舌の荷重は等分布'%(Fk/1e6)); chk(f'膝の{n}のピンのせん断',Fk/2/area(PR,PB)*2,Y['steel']*.577,'中空の円の最大'); chk(f'膝の{n}の軸受の面圧（幅 {BW} m）',Fk/(2*PR*BW),ASM['linerLimitMPa'],'')
# 膝の荷重の通り道（耳・首・つなぎ）。力の全部が横向きに掛かるとした曲げ。箱は Ti の肉厚 95 mm、板は鋼の厚さ 98 mm・肉厚 30 mm の箱 × 2 枚
boxZ=lambda b,h,t:(b*h**3-(b-2*t)*(h-2*t)**3)/(6*h); Fk=F+max(des['j-knee-flex'],des['j-knee'])/L
for n,z,e in(('ももの耳の板（鋼）',2*boxZ(.098,.49,.030),.30),('ももの耳のつなぎの箱',boxZ(.656,.50,.095),.70),('膝リンクの頬の板（鋼）',2*boxZ(.098,.48,.030),.30),('膝リンクのつなぎの箱',boxZ(.658,.40,.095),.52),('すねの関節部の首',boxZ(.452,.44,.095),.36)): chk(n+('' if '鋼' in n else '（Ti）')+'曲げ',Fk*e/z,Y['steel' if '鋼' in n else 'ti'],'腕 %.2f m'%e)
Fa=F+des['j-foot']/L; chk('足首の首（半径 150・肉厚 45 mm）圧縮+曲げ',F/area(.15,.105)+F*np.tan(np.radians(20))*.15/tube(.15,.105),Y['steel'],'ロール 20° の横の分'); chk('足首の球（半径 270 mm）の面圧',Fa/(np.pi*.27**2),ASM['linerLimitMPa'],'駆動部の反力込み %.1f MN'%(Fa/1e6))
# 殻：高さ・位置ごとに断面を取り、肉厚は mass-spec.json の表から。疲労は、歩行の代わりに 1 脚 1.0 m/s の着地（段差 5 cm 相当）を 100 万回、設計の着地と飛行を 1 万回と仮定
def wallOf(c,b,z):
  for q in SP['rules']:
    if re.search(q['part'],c) and re.search(q['body'],b): return (float(np.interp(z,*zip(*q['wallZ']))) if 'wallZ' in q else q['wall']),q['material']
MODE={'al':7.1e10,'ti':1.14e11,'steel':2.05e11}; FT={k:v['fatigueRange'] for k,v in SP['materials'].items() if 'fatigueRange' in v}; RIB=lambda b:next((q.get('rib',.30) for q in SP['rules'] if re.search(q['body'],b)),.30)
def ring(P): Q=np.roll(P,-1,0); d=np.linalg.norm(Q-P,axis=1); y=(P[:,1]+Q[:,1])/2; y0=(y*d).sum()/d.sum(); return (d*(y-y0)**2).sum()/abs(P[:,1]-y0).max(),d.sum()   # 単位の肉厚の断面係数（上下・前後の曲げ）と周
cw=[c for c in cases if (c['legs'],c['v'])==(1,1.0)][0]; shells=[]
def shell(n,c,b,z,P,Md,Nd,Mw_,Nw,cyc):
  w,p=ring(P); t,m=wallOf(c,b,z); sd=Md/(w*t)+Nd/(p*t); sf=Mw_/(w*t)+Nw/(p*t); cr=3.62*MODE[m]*(t/RIB(b))**2   # 骨の間の板の座屈（周の 4 辺単純支持、曲率の助けは数えない）
  shells.append(dict(name=n,z=z,t=t,mat=m,MPa=sd/1e6,yieldUse=sd*ASM['safety']/(Y[m]*1e6),buckUse=sd*ASM['safety']/cr,fatUse=sf*ASM['fatigueSafety']/FT[m][cyc]))
for n,c,b,Z,(z0,a0,b0),(z1,a1,b1) in(('ももの殻','thigh-l','thigh-hi',np.arange(10.2,16.4,.3),(9.55,'j-knee','fold'),(16.6,'j-hip','hip')),('すねの殻','shin-l','shin-lo',np.arange(2.2,8.35,.3),(1.65,'j-foot','ankle'),(8.75,'j-knee-flex','knee'))):
  for z in Z: k=(z-z0)/(z1-z0); P=max(A.body(c,b).slice(z*1000).to_polygons(),key=len)/1000; shell(n,c,b,float(z),P,des[a0]*(1-k)+des[a1]*k,F,cw[b0]*(1-k)+cw[b1]*k,cw['leg'],'1e6')
# 足の指の付け根：体重は 4 本の爪の先に掛かる（足裏は床から 0.26 m 浮く）。軸まわりのモーメントを、軸と、軸より上の止まり（腕 e）の組で受ける
#   作用点は、前へ寄る場合 = 設計の足首トルク ÷ 1 脚の力だけ前、後ろへ寄る場合 = 足首の真下。前の 3 本は等分と仮定
ya,yf,yr=-.30,-2.15,.85; zmp=ya-des['j-foot']/F; Ff=F*(yr-zmp)/(yr-yf)/3; Fr=F*(ya-yf)/(yr-yf)
for n,f,arm,e,rp,span,b in(('前の指',Ff,1.45,.20,.060,.006+.045/2,.10),('後ろ指',Fr,.70,.22,.075,.010+.055/2,.216)):
  R=f*arm/e; chk(f'{n}の軸（半径 {rp*1000:.0f} mm・両側支持）曲げ',R/2*(span+b/4)/tube(rp,0),Y['steel'],'爪の力 %.2f MN、腕 %.2f m、軸の力 %.1f MN'%(f/1e6,arm,R/1e6)); chk(f'{n}の軸のせん断',R/2/area(rp,0)*4/3,Y['steel']*.577,''); chk(f'{n}の目の面圧（金属の座）',R/(2*rp*b),Y['ti'],'荷重が掛かる間は動かないので、樹脂の内張りの上限は使わない')
# 抜け止め：関節から先の重さの 3 倍で引き抜く力（仮定）。膝の軸方向は 1 脚の力の 0.2 倍
mm_=lambda *c:sum(M[f'{k}-l']['m'] for k in c); leg_=mm_('thigh','knee-link','shin','foot','toe-0','toe-1','toe-2','rear-toe'); arm_=mm_('upper','fore','hand'); foot_=mm_('foot','toe-0','toe-1','toe-2','rear-toe')
As=lambda r:np.pi*(r*.89)**2   # ねじの有効断面
for n,p,k,r in(('股の輪のボルト M48×12',leg_*3*G,12,.024),('足首の頬のボルト M20×6',foot_*3*G,6,.010),('膝の上のふた M30×6',.2*F,6,.015),('膝の下の栓 M16×4',.2*F,4,.008),('肩の栓 M30×6',arm_*3*G,6,.015),('手首のキー（半径 30 mm、せん断 2 面）',mm_('hand')*3*G,2,.03/.89)):
  chk(n,p/(k*As(r)),Y['steel']*(.577 if 'キー' in n else .6),'引き抜く力 %.0f kN（ボルトは降伏の 6 割まで）'%(p/1e3))
# 翼の付け根：翼（羽を含む）の重さと揚力を、球の首・腕・座のつばとボルトで受ける。曲げは断面の中心までの腕、向きは問わず大きさで見る。関節の駆動は球の中で受けると仮定
WC=[c for c in M if re.match('(wing|wing-lock-\\d|carpus|(flight-feather|feather-[a-z]+)-\\d+)-l$',c)]; mw=sum(M[c]['m'] for c in WC); u_=lambda v:np.array(v)/np.linalg.norm(v)
WO_,WD_,WS_=np.array([2.0,.90,24.2]),u_([-.67,-.66,.34]),np.array([1.18,.22,24.194])   # shiraha-mech.mjs の WING と同じ
def wingArm(B,f): # 翼の重心から、首が球から出る所・座のつばまでの水平の距離 m
  t={c:T(p) for c,p in B.forms[f].items()}; g=sum(M[c]['m']*X(t[c],np.array(M[c]['g'])*1000) for c in WC)/1000/mw
  return [float(np.linalg.norm((g-X(t['torso'],p*1000)/1000)[:2])) for p in(WO_+WD_*.27,WS_)]
flt=[]; Fd=D.rstrip('/').removesuffix('-humanoid')
if os.path.exists(Fd+'/index.json') and Fd!=D: B=Asm(Fd); flt=[(wingArm(B,f),f) for f in B.forms if f.startswith('FM-01')]
far=max((wingArm(A,f),f) for f in order); dg=max(c['decel'] for c in dc)
wing=[('人の形で立つ（'+far[1][:4]+'）',mw*G,far[0]),('設計の着地（減速 %.2f g）'%dg,mw*G*(1+dg),far[0])]+([('水平飛行（揚力はすべて翼、左右半分ずつ、作用点は翼の重心と仮定）',W/2-mw*G,max(flt)[0])] if flt else [])
res['wing']=dict(mass=mw,cases=[dict(name=n,N=f,neckArm=a[0],seatArm=a[1]) for n,f,a in wing]); print('翼 1 枚 %.1f t'%(mw/1e3),[(n,round(f/1e3),'kN',np.round(a,2)) for n,f,a in wing])
for n,f,a in wing:
  chk('翼の球の首（半径 170・肉厚 100 mm）：'+n,f*a[0]/tube(.17,.07)+f/area(.17,.07),Y['steel'],'力 %.0f kN、腕 %.2f m'%(f/1e3,a[0]))
  chk('翼の腕の根元（半径 178・肉厚 100 mm）：'+n,f*a[1]/tube(.178,.078)+f/area(.178,.078),Y['steel'],'腕 %.2f m'%a[1])
  chk('翼の腕の差し込み（半径 175 mm、深さ 0.40 m）の面圧：'+n,6*f*a[1]/(.35*.40**2),Y['ti'],'曲げは差し込みだけで受けるとする（つばとボルトの助けは数えない）')
  chk('翼の腕のボルト M30×8 の引き抜き：'+n,f/(8*As(.015)),Y['steel']*.6,'力の全部が引き抜きに向くとして')
# 翼の骨：飛ぶ形で、付け根から先へ、付け根のモーメント（揚力 − 重さが重心に集中）から先端の 0 へ 3 乗で減るとする（三角形の分布の形）。骨だけで受け、前縁と外皮の助けは数えない
if flt:
  t={c:T(p) for c,p in B.forms[flt[0][1]].items()}; x0=X(t['torso'],WO_*1000)[0]/1000; x1=max(float(B.body(c,b).transform(t[c]).bounding_box()[3]) for c in WC for b in B.names(c))/1000; g0=sum(M[c]['m']*X(t[c],np.array(M[c]['g'])*1000) for c in WC)/1000/mw; M0=(W/2-mw*G)*np.linalg.norm((g0-X(t['torso'],WO_*1000)/1000)[:2])
  for b in('humerus','humerus-lower','ulna'):
    V=B.body('wing-l',b).transform(t['wing-l']); q=V.bounding_box(); RT=np.array([[0,1,0,0],[0,0,1,0],[1,0,0,0]],float); Rinv=t['wing-l'][:,:3].T
    for x in np.linspace(q[0]+(300 if b=='humerus' else 60),q[3]-60,4 if b=='humerus' else 9):
      P=max(V.transform(RT).slice(float(x)).to_polygons(),key=len)/1000; zw=float((Rinv@(np.array([x,P[:,0].mean()*1000,P[:,1].mean()*1000])-t['wing-l'][:,3]))[2])/1000; Mx_=M0*max(0,(x1-x/1000)/(x1-x0))**3; shell('翼の骨','wing-l',b,zw,P,Mx_,0,Mx_,0,'1e4')
for n in dict.fromkeys(q['name'] for q in shells):
  for k,l in(('yieldUse','降伏'),('buckUse','骨の間の板の座屈'),('fatUse','疲労')):
    q=max((q for q in shells if q['name']==n),key=lambda q:q[k]); S.append(dict(item=f"{n}（{q['mat']}、高さごとの肉厚）{l}",MPa=round(q['MPa']/ (1 if k!='fatUse' else 1)),limit=round(Y[q['mat']]),use=round(q[k],2),note='いちばん厳しいのは z %.1f m（肉厚 %.0f mm）'%(q['z'],q['t']*1000)))
res['shells']=shells
# 衝撃：足裏が硬い床（硬さ 4 倍）に当たる最初の山。脚が縮む前なので、足から下だけが受ける
hard=max(land(ASM['designSpeed'],2,25,110,2e8)['grf']/2,land(ASM['designSpeedOneLeg'],1,10,75,2e8)['grf']); res['hardImpact']=hard; ka=hard/F
for n in('前の指の軸（半径 60 mm・両側支持）曲げ','前の指の軸のせん断','後ろ指の軸（半径 75 mm・両側支持）曲げ','後ろ指の軸のせん断','後ろ指の目の面圧（金属の座）'):
  q=[q for q in S if q['item']==n][0]; chk('硬い床の衝撃（1 脚 %.1f MN）：'%(hard/1e6)+n,q['MPa']*1e6*ka,q['limit'],'設計の着地の %.2f 倍'%ka)
chk('硬い床の衝撃：足首の球の面圧',hard/(np.pi*.27**2),ASM['linerLimitMPa'],'衝撃の間、駆動部の反力は増えないとする')
# 片脚で静かに立つ：体を足の真上へ寄せる。股の中心は脚の中心から 1.16 m ずれるので、脚が傾き、膝の軸受に横の曲げが掛かる
hs=state(order[0])[4]; hip=hs['j-hip-l']; kn=hs['j-knee-flex-l']; an=hs['j-foot-l']; Ms=W*abs(hip[0])*(kn[2]-an[2])/(hip[2]-an[2])
stand=W/(2*PR*BW)+6*Ms/(2*PR*BW**2); chk('片脚で立つ：膝の軸受の縁の面圧',stand,ASM['linerEdgeMPa'],'横の曲げ %.2f MN·m。駆動部の反力は、脚を伸ばして立つので小さいとする'%(Ms/1e6))
res['oneLegStand']=dict(lateral=float(Ms),hipRoll=float(W*abs(hip[0])),hipDesign=des['j-hip']); print('片脚で立つ：体を寄せないとき、股が受ける横倒れのトルク %.2f MN·m（設計トルク %.2f）'%(W*abs(hip[0])/1e6,des['j-hip']/1e6))
# 繰り返し：歩行の代わりの 1 脚 1.0 m/s を 100 万回。膝の力は 1 脚の力 + 駆動部の反力、指は 1 脚の力と足首のトルクの比で縮める
kw=(cw['leg']+max(cw['knee'],cw['fold'])/L)/Fk; aw=max(cw['leg']/F,cw['ankle']/des['j-foot'])
for q in list(S):
  k,m=(kw,'steel') if q['item'].startswith('膝の') and 'ピン（' in q['item'] else (kw,'ti') if '（Ti）' in q['item'] else (kw,'steel') if '板（鋼）' in q['item'] else (aw,'steel') if re.match('(前の|後ろ)指の軸（',q['item']) else (0,'')
  if k: chk('疲労：'+q['item'],q['MPa']*1e6*k*ASM['fatigueSafety']/ASM['safety'],FT[m]['1e6']/1e6,'設計の着地の %.2f 倍を 100 万回（安全率 %.1f）'%(k,ASM['fatigueSafety']))
# 飛ぶ形の翼のロック：球の中心まわりのモーメントを、球へ差した鋼のピン 3 本のせん断で受ける（剛体の球、同じばね）。口の縁と摩擦の助けは数えない
if flt:
  LD=[u_(v) for v in((.367,.42,-.83),(.9597,.1467,-.2397),(.6214,-.2677,-.7363))]; LR,LA,LB,LG0,LG1=.075,.195,.263,.273,.425   # 半径、球側のかかり、受けの筒（半径の向きの位置 m）
  t={c:T(p) for c,p in B.forms[flt[0][1]].items()}; Rw=t['wing-l'][:,:3]; gw=sum(M[c]['m']*X(t[c],np.array(M[c]['g'])*1000) for c in WC)/1000/mw; O_=X(t['torso'],WO_*1000)/1000
  Mw=Rw.T@np.cross(gw-O_,[0,0,W/2-mw*G]); Rb=(LA+LB)/2; Kt=Rb**2*sum(np.eye(3)-np.outer(d,d) for d in LD); FP=lambda m:max(np.linalg.norm(np.cross(np.linalg.solve(Kt,m),d))*Rb for d in LD)
  x=np.r_[np.linspace(LA,LB,400),np.linspace(LG0,LG1,800)]; bl=x<(LB+LG0)/2; w_=np.where(bl,(LB-LA)/400,(LG1-LG0)/800); a_,b_=np.linalg.solve([[w_.sum(),(w_*x).sum()],[(w_*x).sum(),(w_*x*x).sum()]],[(w_*bl).sum(),(w_*x*bl).sum()]); q=a_+b_*x-bl; q/=abs((q*w_)[bl].sum()); Vx=np.cumsum(q*w_); Mx=np.cumsum(Vx*np.gradient(x))
  f=FP(Mw); res['wingLock']=dict(moment=float(np.linalg.norm(Mw)),pin=float(f),worstDirectionPin=float(max(FP(np.linalg.norm(Mw)*u_(v)) for v in np.random.default_rng(0).normal(size=(4000,3)))))
  note='球の中心のモーメント %.2f MN·m、いちばん重いピン %.2f MN'%(np.linalg.norm(Mw)/1e6,f/1e6)
  chk('翼のロックのピン（半径 75 mm）せん断：水平飛行',f*4/3/area(LR,0),Y['steel']*.577,note); chk('翼のロックのピンの曲げ：水平飛行',f*abs(Mx).max()/tube(LR,0),Y['steel'],'ピンは剛体、両側の座は同じ硬さ')
  chk('翼のロックの座の面圧（縁の最大・鋼どうし）：水平飛行',f*abs(q).max()/(2*LR),Y['steel'],'片当たりの最大。止まったままの荷重なので降伏で見る')
# 離着陸ごとの繰り返し（1 万回、0 → 水平飛行）。首と腕は穴のないなめらかな所なので、応力集中を 1.2 倍とした値を使う
SM=SP['materials']['steel']['fatigueSmooth1e4']/1e6
for q in list(S):
  if '水平飛行' in q['item'] and re.match('翼の(球の首|腕の根元|ロックのピンの曲げ)',q['item']): lim=FT['steel']['1e4']/1e6 if 'ロック' in q['item'] else SM; chk('疲労：'+q['item'].split('（揚力')[0],q['MPa']*1e6*ASM['fatigueSafety']/ASM['safety'],lim,'1 万回（安全率 %.1f）'%ASM['fatigueSafety'])
res['strength']=S; print('強度の手計算（安全率 %.1f。使用率 1 以下で成り立つ）'%ASM['safety'])
for s in S: print(f"  {s['item']:40s} {s['MPa']:5d} MPa / {s['limit']}  使用率 {s['use']:.2f}  {s['note']}")
js=lambda o:float(o)
json.dump(des,open(OUT+'.torque.json','w')); json.dump(res,open(OUT+'.loads.json','w'),default=js,ensure_ascii=False,indent=1)
