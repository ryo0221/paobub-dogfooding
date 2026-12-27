# cl.py <dump> [形態の正規表現] [部品の正規表現]：許容なし・全部品の重なりの体積（manifold）。関節を持つ部品の組ごと、体ごと
import sys,re,itertools,json; from multiprocessing import Pool; from cadmesh import *
D=sys.argv[1]; FR=sys.argv[2] if len(sys.argv)>2 else '.'; CR=sys.argv[3] if len(sys.argv)>3 else '.'
A=Asm(D); comps=[c for c in A.idx if c!='ground']; bb={}
def cbb(c):
  if c not in bb:
    b=np.array([A.body(c,x).bounding_box() for x in A.names(c)]); bb[c]=np.concatenate([b[:,:3].min(0),b[:,3:].max(0)])
  return bb[c]
def corners(b): return np.array(list(itertools.product((b[0],b[3]),(b[1],b[4]),(b[2],b[5]))))
def job(k):
  out={}
  for a,b,f,M in k:
    # b の箱を a の座標へ
    q=corners(cbb(b))@M[:,:3].T+M[:,3]; A0=cbb(a)
    if (q.min(0)>A0[3:]).any() or (q.max(0)<A0[:3]).any(): continue
    r=over(A,a,b,M)
    if r: out[(a,b,f)]=r
  return out
if __name__=='__main__':
  seen={}; 
  for f,F in A.forms.items():
    if not re.search(FR,f): continue
    t={c:T(F[c]) for c in comps}; w={}
    for c in comps:
      q=corners(cbb(c))@t[c][:,:3].T+t[c][:,3]; w[c]=(q.min(0),q.max(0))
    for a,b in itertools.combinations(comps,2):
      if not(re.search(CR,a) or re.search(CR,b)): continue
      if (w[a][0]>w[b][1]).any() or (w[b][0]>w[a][1]).any(): continue
      M=rel(t[a],t[b]); seen.setdefault((a,b,str((M+0.0).round(2))),(a,b,f,M))
  J=list(seen.values()); print('組×姿勢',len(J))
  with Pool(4) as p: R=p.map(job,[J[i::24] for i in range(24)],chunksize=1)
  P={}
  for r in R:
    for (a,b,f),v in r.items(): P.setdefault((a,b),[]).append((sum(x[2] for x in v),f,v))
  for k,v in sorted(P.items(),key=lambda x:-max(y[0] for y in x[1])):
    m=max(v,key=lambda y:y[0]); print(k,'最大',round(m[0],2),'L',m[1][:14],'姿勢',len(v)); 
    for x in sorted(m[2],key=lambda x:-x[2])[:6]: print('     ',x)
