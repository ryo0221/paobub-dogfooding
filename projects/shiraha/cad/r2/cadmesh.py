# 書き出した網（shiraha-r2.dump.mjs）を読み、manifold3d の立体にする道具。over() = 2 部品の重なりの体積（体の組ごと、L）
import json,numpy as np,manifold3d as mf,functools
class Asm:
  def __init__(s,d):
    s.d=d; J=json.load(open(d+'/index.json')); s.idx=J['idx']; s.forms=J['forms']; s.joints={j['id']:j for j in J['joints']}; s.colors=J.get('colors',{}); s.values=J.get('values',{})
  @functools.lru_cache(None)
  def body(s,c,b):
    f=dict(s.idx[c])[b]; v=np.fromfile(f'{s.d}/{f}.v','f4').reshape(-1,3); t=np.fromfile(f'{s.d}/{f}.f','u4').reshape(-1,3)
    for dg in(2,3,1):   # 同じ点をまとめる細かさを変えて、閉じた立体になるものを使う
      u,i=np.unique(np.round(v,dg),axis=0,return_inverse=True); g=i.reshape(-1)[t]; g=g[(g[:,0]!=g[:,1])&(g[:,1]!=g[:,2])&(g[:,0]!=g[:,2])]
      try: m=mf.Manifold(mf.Mesh(u.astype('f4'),g.astype('u4')))
      except Exception: continue
      if m.status()==mf.Error.NoError: break
    else: raise RuntimeError(f'閉じた立体にならない {c}/{b}')
    return m
  def names(s,c): return [b for b,_ in s.idx[c]]
def R(q):
  x,y,z,w=q; return np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]])
def T(p): return np.hstack([R(p[1]),np.array(p[0]).reshape(3,1)])
def rel(Ta,Tb): Ra,ta=Ta[:,:3],Ta[:,3]; return np.hstack([Ra.T@Tb[:,:3],(Ra.T@(Tb[:,3]-ta)).reshape(3,1)])
def rot(ax,deg):
  a=np.radians(deg);c,s=np.cos(a),np.sin(a); return {'x':np.array([[1,0,0],[0,c,-s],[0,s,c]]),'y':np.array([[c,0,s],[0,1,0],[-s,0,c]]),'z':np.array([[c,-s,0],[s,c,0],[0,0,1]])}[ax]
def about(Rm,p): p=np.array(p,float); return np.hstack([Rm,(p-Rm@p).reshape(3,1)])
def over(A,a,b,M):  # b を a の座標へ M で置いた重なり：体の組ごとの体積（リットル）と範囲
  r=[]
  for x in A.names(a):
    X=A.body(a,x); bx=X.bounding_box()
    for y in A.names(b):
      Y=A.body(b,y).transform(M); by=Y.bounding_box()
      if any(bx[k]>by[k+3] or by[k]>bx[k+3] for k in range(3)): continue
      I=X^Y; v=I.volume()/1e6
      if v>1e-4: r.append((x,y,round(v,2),[round(q) for q in I.bounding_box()]))
  return r
