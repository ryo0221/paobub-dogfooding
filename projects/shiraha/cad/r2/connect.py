# つながりの確認：1 つの部品の中の体が、すき間 1 mm 以下で全部つながっているか（離れて浮いた体は荷重を渡せない）
#   python3 connect.py <dump のフォルダー>   … 知らない離れが 1 つでもあれば終了コード 1
import sys; from cadmesh import *
A = Asm(sys.argv[1]); EPS = 1.0
# 離れていてよい組：理由を必ず書く。組の数まで合わなければ不合格
OK = {'helmet-arm': (2, '左右の耳の軸に 1 本ずつ付く腕。互いにはつながらない'),
      'wing-arm-l': (2, '根元の輪 wing-cover-foot は、覆いと座のくぼみに挟まれて留まる（遊び 2 mm）'), 'wing-arm-r': (2, '同じ'),
      'torso-fit': (5, '胸の覆いの滑り受け 4 個は、それぞれボルトで胴（別の部品）に留まる')}
bad = 0
for c in A.idx:
    B = {b: A.body(c, b) for b in A.names(c)}; n = list(B); p = {x: x for x in n}
    def f(x):
        while p[x] != x: x = p[x]
        return x
    for i, a in enumerate(n):
        for b in n[i + 1:]:
            if f(a) != f(b) and B[a].min_gap(B[b], EPS + 1) <= EPS: p[f(b)] = f(a)
    g = {}
    for x in n: g.setdefault(f(x), []).append(x)
    want, why = OK.get(c, (1, ''))
    if len(g) != want: bad += 1; print('離れている', c, len(g), '組', [q[:6] for q in sorted(g.values(), key=len)[:-1]])
    elif want > 1: print('離れていてよい', c, want, '組：', why)
print('部品', len(A.idx), '不合格', bad); sys.exit(bad > 0)
