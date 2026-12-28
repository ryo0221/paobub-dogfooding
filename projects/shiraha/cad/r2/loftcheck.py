# ロフトの検査：断面の節の間の面積（隣り合う断面を補間）と、核が作った網を同じ高さで切った面積を比べる。核がねじった・つぶしたロフトを見つける
#   python3 cad/r2/loftcheck.py <dump> [モデルの JSON]。集合演算（ops）で削った体は、面積が減って当然なので別に印を付ける
import sys,json,os; from cadmesh import *; from multiprocessing import Pool
A=Asm(sys.argv[1]); H=os.path.dirname(os.path.abspath(__file__)); M=json.load(open(sys.argv[2] if len(sys.argv)>2 else H+'/../../.paobub/cad/shiraha-r2-H2.model.json'))
ar=lambda p:abs(sum(p[i-1][0]*p[i][1]-p[i][0]*p[i-1][1] for i in range(len(p))))/2
AX={'xy':(2,np.eye(3)),'xz':(1,np.array([[1,0,0],[0,0,1],[0,-1,0]],float)),'yz':(0,np.array([[0,1,0],[0,0,1],[1,0,0]],float))}   # 切る向きを z へ回す
def job(q):
  c,s=q; L=sorted(s['loft'],key=lambda x:x['w']); p=L[0].get('plane','xy')
  if p not in AX or not s['id'] in A.names(c): return None
  k,Rm=AX[p]; m=A.body(c,s['id']).transform(np.hstack([Rm,np.zeros((3,1))])); sg=-1 if p=='xz' else 1; worst=(0,)
  for a,b in zip(L,L[1:]):
    if len(a['pts'])!=len(b['pts']) or b['w']-a['w']<1: continue
    for t in(.1,.5,.9):
      w=a['w']+(b['w']-a['w'])*t; P=np.array(a['pts'])*(1-t)+np.array(b['pts'])*t; e=ar(P.tolist()); g=m.slice(sg*w).area(); d=abs(g-e)/max(e,1e3)
      if d>worst[0]: worst=(round(d,2),round(w),round(e/1e6,4),round(g/1e6,4))
  return c,s['id'],bool(s.get('ops')),worst
if __name__=='__main__':
  Q=[(c['id'],s) for c in M['components'] for s in c['shapes'] if s.get('loft') and c['id'] in A.idx]; n=0
  with Pool(4) as p:
    for r in p.imap(job,Q,16):
      if r and r[3][0]>.25: n+=1; print(*r[:2],'削りあり' if r[2] else '','差',*r[3])
  print(len(Q),'個のロフト、25 % を超えて違う',n)
