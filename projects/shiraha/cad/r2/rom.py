# 肩とひじの可動域（左）：重なりの体積（L）を測る。使い方: python3 cad/r2/rom.py <dump（元の 21 形態）>
# 胴・頭は FM-02、翼は「決めのポーズ（扇）」、脚は FM-02 に置いたまま、腕だけを動かす
import sys,os; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from cadmesh import *; import itertools; from multiprocessing import Pool
A=Asm(sys.argv[1]); S=[2020,-320,23870]; E=[2280,-200,19570]
def comp(c,M=None): 
  m=mf.Manifold.batch_boolean([A.body(c,b) for b in A.names(c)],mf.OpType.Add); return m if M is None else m.transform(M)
def obst(f,pre):
  F=A.forms[f]; t=T(F['torso']); return mf.Manifold.batch_boolean([comp(c,rel(t,T(F[c]))) for c in A.idx if c.startswith(pre) and not c.endswith('-r')],mf.OpType.Add)
TO=comp('torso'); U=comp('upper-l'); F0=comp('fore-l'); FO=F0+comp('hand-l')
HD=obst('FM-02 人の形',('neck','helmet','visor')); WG=obst('決めのポーズ（扇）',('wing','carpus','flight','feather','shoulder-covert')); LG=obst('FM-02 人の形',('thigh','shin'))
h=lambda M:np.vstack([M,[0,0,0,1]])
def shoulder(q):
  a,b,c,e=q; M=about(rot('z',a)@rot('y',b)@rot('x',c),S); Mf=(h(M)@h(about(rot('x',e),E)))[:3]; u=U.transform(M); f=FO.transform(Mf)
  return q,[round((x^y).volume()/1e6,2) for x in(u,f) for y in(TO,HD,WG,LG)]
def elbow(e): return e,round((U^F0.transform(about(rot('x',e),E))).volume()/1e6,3)
if __name__=='__main__':
  with Pool(4) as p: print('ひじ（+ が後ろ）°: L',p.map(elbow,[-100,-90,-85,-80,-60,-30,0,30,60,90,120,131,140]))
  Q=[(a,b,c,-15) for b in(0,-15,-30,-45,-60,-75,-90) for c in(45,30,15,0,-30,-60,-90,-120,-150,-180) for a in(0,25,-25)]
  with Pool(4) as p: R=dict((q,sum(v)) for q,v in p.imap_unordered(shoulder,Q,chunksize=3))
  C=(45,30,15,0,-30,-60,-90,-120,-150,-180); print('肩：横に上げる角度（行）× 前（−）・後ろ（+）へ上げる角度（列）。値は [重なり L, 使ったひねり °]（ひねり 0・±25° の最小）'); print('横＼前後',*C)
  for b in(0,-15,-30,-45,-60,-75,-90):
    print(b,*[min((round(R[(a,b,c,-15)],1),abs(a),a) for a in(0,25,-25))[::2] for c in C])
