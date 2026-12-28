# 翼のロックの出し入れ：飛ぶ形（ロックの向き）で、ピンを引き込みから差し込みまで 5 mm 刻みで動かし、翼・腕・胴と重ならないかを体積で見る
#   python3 lockstroke.py <dump（飛ぶ形を含む方）>
import sys; from cadmesh import *
A = Asm(sys.argv[1]); f = [f for f in A.forms if f.startswith('FM-01')][0]; F = A.forms[f]; bad = n = 0
for s in 'lr':
    for i in range(3):
        c = f'wing-lock-{i}-{s}'; P = A.body(c, 'lock-pin'); on = T(F[c]); w = T(F[f'wing-{s}'])
        O = [(o, b, A.body(o, b).transform(rel(on, T(F[o])))) for o in [f'wing-{s}', f'wing-arm-{s}', 'torso'] + [f'wing-lock-{k}-{s}' for k in range(3) if k != i] for b in A.names(o)]
        d = np.linalg.inv(on[:, :3]) @ (w[:, 3] - on[:, 3]); L = np.linalg.norm(d); u = d / L   # 差し込んだ位置から引き込みへの向き（部品の座標）
        for t in np.arange(0, L + 1, 5):
            M = P.translate((u * min(t, L)).tolist()); x = M.bounding_box(); n += 1
            for o, b, m in O:
                y = m.bounding_box()
                if any(x[k] > y[k + 3] or y[k] > x[k + 3] for k in range(3)): continue
                v = (M ^ m).volume() / 1e6
                if v > .002: bad += 1; print(c, '引き込みから', round(L - t), 'mm', o, b, round(v, 3))
        print(c, '行程', round(L), 'mm')
print(n, '位置、当たる', bad); sys.exit(bad > 0)
