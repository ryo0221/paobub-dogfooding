# 翼をたたむ道筋：SP-02（翼 120°）→ SP-03（最初の 30° の間に、腕を前へ 20° 上げる）→ FM-02（最後に腕を下ろす）。3° 刻み、左右、体積の重なり
#   python3 foldpath.py <21 形態の dump のフォルダー>   … 当たりがあれば終了コード 1
import re, sys; from multiprocessing import Pool; from cadmesh import *
A=Asm(sys.argv[1]); f0=[f for f in A.forms if f.startswith('FM-02')][0]; F=A.forms[f0]
def rod(u,d):
  u=np.array(u,float); u/=np.linalg.norm(u); a=np.radians(d); K=np.array([[0,-u[2],u[1]],[u[2],0,-u[0]],[-u[1],u[0],0]]); return np.eye(3)+np.sin(a)*K+(1-np.cos(a))*K@K
def rot(p,Rm): p=np.array(p,float); return np.hstack([Rm,(p-Rm@p).reshape(3,1)])
def mul(a,b): return np.hstack([a[:,:3]@b[:,:3],(a[:,:3]@b[:,3]+a[:,3]).reshape(3,1)])
def job(q):
  phase,s,v=q; k=1 if s=='l' else -1; Tt=T(F['torso']); an=0 if phase=='arm' else v; fw=v if phase=='arm' else min(20,(120-v)/30*20)
  Rw=rot((k*2000,900,24200),rod((k,1,-1),-k*an)); J=[x['literalMm'] for x in A.joints[f'j-arm-{s}']['parent']['offset']['translation']]; Ra=rot(J,rod((1,0,0),-fw))
  mvw=[c for c in A.idx if re.match(rf'(wing|wing-lock-\d|carpus|(?:flight-feather|feather-[a-z]+)-\d+)-{s}$',c)]; arm=[f'{c}-{s}' for c in('upper','fore','hand')]
  P={c:rel(Tt,T(F[c])) for c in F if c!='ground' and c in A.idx}
  for c in mvw: P[c]=mul(Rw,P[c])
  for c in arm: P[c]=mul(Ra,P[c])
  X=dict([(c,[]) for c in arm]+[(c,[(d,b,(m:=A.body(d,b).transform(P[d])),m.bounding_box()) for d in arm for b in A.names(d)]) for c in mvw])
  M=[(c,b) for c in(arm if phase=='arm' else mvw+arm) for b in A.names(c)]; O=[(c,b,(m:=A.body(c,b).transform(P[c])),m.bounding_box()) for c in P if c not in(arm if phase=='arm' else mvw+arm) for b in A.names(c)]
  out={}
  for c,b in M:
    m=A.body(c,b).transform(P[c]); x=m.bounding_box()
    for c2,b2,n,y in O+([] if phase=='arm' else X[c]):
      if any(x[i]>y[i+3] or y[i]>x[i+3] for i in range(3)): continue
      w=(m^n).volume()/1e6
      if w>.005: out[(c,b,c2,b2)]=round(w,3)
  return phase,s,v,out
if __name__=='__main__':
  Q=[('arm',s,v) for s in 'lr' for v in(0,5,10,15,20)]+[('fold',s,a) for a in np.arange(0,120.01,3) for s in 'lr']; bad=0
  with Pool(4) as p:
    for ph,s,v,o in p.imap(job,Q):
      if o: bad+=1; print(ph,s,v,sorted(o.items(),key=lambda t:-t[1])[:4],flush=True)
  print(len(Q),'姿勢、当たる',bad); sys.exit(bool(bad))
