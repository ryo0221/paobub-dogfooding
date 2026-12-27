# 組み立ての確認：部品（または分けた体）を外から決めた向きにまっすぐ動かし、途中で先に組んだ物と重ならないかを体積で見る
#   python3 assemble.py <dump（人の姿勢）> [手順名の正規表現]。左側と中央だけ（右は鏡像、右の翼の羽は形が違うので両方）
#   全関節 0 の置き方（部品の座標のまま）で見る。刻み STEP mm。刻みの間と、骨組・配管・工具の大きさは見ていない
import sys, re, json; from multiprocessing import Pool; from cadmesh import *
A = Asm(sys.argv[1]); RE = sys.argv[2] if len(sys.argv) > 2 else '.'; STEP = 20; TOL = .02   # L
S = []
def sel(spec):   # 'thigh-l:!^hip-ring$' = その体を除く、'thigh-l:^hip-ring$' = その体だけ
    o = []
    for t in spec:
        c, _, q = t.partition(':'); neg = q[:1] == '!'; q = q[neg:]
        o += [(c, b) for b in A.names(c) if (not q) or (bool(re.search(q, b)) != neg)]
    return o
def step(name, move, fixed, frm, screw=None): S.append((name, sel(move), sel(fixed), frm, screw))   # screw = ねじが入る体。ねじ部の重なりだけは数えない
# 股
RB = '^hip-(ring|bolt)'; ST = '^hip-shaft-1$'
step('股1 輪を軸に通す', ['thigh-l:^hip-ring$'], ['torso:' + ST], (-900, 0, 0))
step('股2 軸と輪をももの受けへ', ['torso:' + ST, 'thigh-l:^hip-ring$'], ['thigh-l:!' + RB], (-1300, 0, 0))
step('股3 輪のボルト', ['thigh-l:^hip-bolt'], ['thigh-l:!^hip-bolt', 'torso:' + ST], (-320, 0, 0), 'thigh-hi')
step('股4 軸の付いたももを骨盤へ', ['thigh-l', 'torso:' + ST], ['torso:!^hip-(shaft|nut)-1$'], (600, 0, 0))
# 膝
J1 = '^j1-(pin|cap-out|hub-out|bolt|lock)'; J2 = '^j2-(plug|hub-out|bolt)'
step('膝1 リンクをももの耳の間へ', ['knee-link-l:!^j2-pin$'], ['thigh-l:!' + J1], (0, 0, -1000))
step('膝2 上のピン', ['thigh-l:^j1-pin$'], ['thigh-l:!' + J1, 'knee-link-l:!^j2-pin$'], (900, 0, 0))
step('膝3 上のふた', ['thigh-l:^j1-(cap|hub)-out$'], ['thigh-l:!^j1-(cap-out|hub-out|bolt|lock)', 'knee-link-l'], (400, 0, 0))
step('膝4 上のボルト', ['thigh-l:^j1-(bolt|lock)'], ['thigh-l:!^j1-(bolt|lock)', 'knee-link-l'], (300, 0, 0), 'knee-lug-out|j1-pin')
step('膝5 すねをリンクへ', ['shin-l:!' + J2], ['thigh-l', 'knee-link-l:!^j2-pin$'], (0, 0, -1000))
step('膝6 下のピン', ['knee-link-l:^j2-pin$'], ['thigh-l', 'knee-link-l:!^j2-pin$', 'shin-l:!' + J2], (900, 0, 0))
step('膝7 下の栓', ['shin-l:^j2-(plug|hub-out)'], ['thigh-l', 'knee-link-l', 'shin-l:!' + J2], (400, 0, 0))
step('膝8 栓のボルト', ['shin-l:^j2-bolt'], ['thigh-l', 'knee-link-l', 'shin-l:!^j2-bolt'], (300, 0, 0), 'j2-cap-out')
# 足
CK = '^ankle-(cheek|bolt)'
step('足首1 足を球へ', ['foot-l:!' + CK], ['shin-l'], (0, 0, -700))
for n, d in (('in', -1), ('out', 1)):
    step(f'足首2 頬 {n}', [f'foot-l:^ankle-cheek-{n}$'], ['foot-l:!' + CK, 'shin-l'], (d * 400, 0, 0))
    step(f'足首3 頬のボルト {n}', [f'foot-l:^ankle-bolt-{n}'], ['foot-l:!^ankle-bolt', 'shin-l'], (0, 0, 160), 'ankle-cup')
TP = '^toe-(shaft|nut)'
for i in (1, 0, 2): step(f'指1 指 {i}', [f'toe-{i}-l'], ['foot-l:!' + TP] + ([] if i == 1 else ['toe-1-l']), (0, -900, 0))
step('指2 軸', ['foot-l:^toe-shaft$'], ['foot-l:!' + TP, 'toe-0-l', 'toe-1-l', 'toe-2-l'], (900, 0, 0))
for k, d in ((0, -1), (1, 1)): step(f'指3 軸の輪 {k}', [f'foot-l:^toe-nut-{k}$'], ['foot-l:!^toe-nut', 'toe-0-l', 'toe-1-l', 'toe-2-l'], (d * 400, 0, 0))
step('指4 後ろ指', ['rear-toe-l'], ['foot-l:!^rear-pin'], (0, 700, 0))
step('指5 後ろのピン', ['foot-l:^rear-pin$'], ['foot-l:!^rear-pin', 'rear-toe-l'], (700, 0, 0))
step('指6 後ろの栓', ['foot-l:^rear-pin-cap$'], ['foot-l:!^rear-pin-cap', 'rear-toe-l'], (400, 0, 0))
# 腕
SD = '^shoulder-(cap|side|bolt)'; SS = '^shoulder-shaft-1$'
step('肩1 軸を上腕の受けへ', ['torso:' + SS], ['upper-l:!' + SD], (1100, 0, 0))
step('肩2 栓', ['upper-l:^shoulder-cap$'], ['upper-l:!' + SD, 'torso:' + SS], (600, 0, 0))
step('肩3 円板', ['upper-l:^shoulder-side-base$'], ['upper-l:!^shoulder-(side|bolt)', 'torso:' + SS], (400, 0, 0))
step('肩4 ボルト', ['upper-l:^shoulder-bolt'], ['upper-l:!^shoulder-(bolt|side-(?!base))', 'torso:' + SS], (300, 0, 0), 'shoulder-end|shoulder-front|biceps|triceps')
step('肩5 縁と飾り', ['upper-l:^shoulder-side-(?!base)'], ['upper-l:!^shoulder-side', 'torso:' + SS], (300, 0, 0))
step('肩6 軸の付いた腕を胸へ', ['upper-l', 'torso:' + SS], ['torso:!^shoulder-(shaft|nut)-1$'], (650, 0, 0))
EC = '^elbow-(side-rim|side-inset|bolt)'
step('ひじ1 前腕を軸へ', ['fore-l:!' + EC], ['upper-l:!^elbow-nut$'], (700, 0, 0))
step('ひじ2 抜け止めの輪', ['upper-l:^elbow-nut$'], ['upper-l:!^elbow-nut$', 'fore-l:!' + EC], (500, 0, 0))
step('ひじ3 ふた', ['fore-l:^elbow-side-(rim|inset)$'], ['upper-l', 'fore-l:!' + EC], (400, 0, 0))
step('ひじ4 ふたのボルト', ['fore-l:^elbow-bolt'], ['upper-l', 'fore-l:!^elbow-bolt'], (300, 0, 0), 'elbow-side-seat|elbow-drum|forearm-end')
step('手首1 手を前腕へ', ['hand-l'], ['fore-l:!^wrist'], (0, 0, -600))
step('手首2 キー', ['fore-l:^wrist-key$'], ['fore-l:!^wrist', 'hand-l'], (600, 0, 0))
step('手首3 キーの栓', ['fore-l:^wrist-key-cap$'], ['fore-l:!^wrist-key-cap$', 'hand-l'], (300, 0, 0))
step('首1 頭を内筒の舌へ', ['neck3:!^neck-pin'], ['neck2'], (0, 0, 600))
step('首2 ピン', ['neck3:^neck-pin$'], ['neck3:!^neck-pin', 'neck2'], (1100, 0, 0))
step('首3 栓', ['neck3:^neck-pin-cap$'], ['neck3:!^neck-pin', 'neck2'], (700, 0, 0))
for s in 'lr':
    for i in range(1, 23):
        f, w = f'flight-feather-{i}-{s}', ('wing-' if i < 13 else 'carpus-') + s; prev = [f'flight-feather-{i-1}-{s}'] if i not in (1, 13) else []
        step(f'羽1 {s}{i} 羽', [f + ':!^quill-(cap|bolt)'], [w] + prev, (0, 0, -240)); step(f'羽2 {s}{i} ふた', [f + ':^quill-cap$'], [w, f + ':!^quill-(cap|bolt)'] + prev, (0, 0, 160))
        step(f'羽3 {s}{i} ボルト', [f + ':^quill-bolt'], [w, f + ':!^quill-bolt'] + prev, (0, 0, 120), '^quill$')
BR = '^comb-(bridge|back|bolt)'; R = sorted([(A.body(f'rectrix-{i}-{s}', 'web-root').bounding_box()[1], f'rectrix-{i}-{s}') for s in 'lr' for i in range(1, 7)])
for k, (_, r) in enumerate(R): step(f'尾1 {r}', [r], ['tail-comb:!' + BR] + [q for _, q in R[:k]], (0, 460, 0))
step('尾2 ふた', ['tail-comb:^comb-(bridge|back)$'], ['tail-comb:!' + BR] + [q for _, q in R], (0, 400, 0))
step('尾3 ふたのボルト', ['tail-comb:^comb-bolt'], ['tail-comb:!^comb-bolt'], (0, 0, 200), 'socket|tail-rail')

def run(q):
    name, mv, fx, frm, screw = q; F = [(c, b, A.body(c, b)) for c, b in fx]; F = [(c, b, m, m.bounding_box()) for c, b, m in F]
    n = max(1, int(np.ceil(max(map(abs, frm)) / STEP))); worst = {}
    for k in range(n + 1):
        d = np.array(frm) * k / n; M = np.hstack([np.eye(3), d.reshape(3, 1)])
        for c, b in mv:
            m = A.body(c, b).transform(M); x = m.bounding_box()
            for c2, b2, m2, y in F:
                if (c, b) == (c2, b2) or (screw and re.search(screw, b2)) or any(x[i] > y[i + 3] or y[i] > x[i + 3] for i in range(3)): continue
                v = (m ^ m2).volume() / 1e6
                if v > TOL and v > worst.get((c, b, c2, b2), (0,))[0]: worst[(c, b, c2, b2)] = (round(v, 3), round(1 - k / n, 2), [round(t) for t in (m ^ m2).bounding_box()])
    return name, len(mv), len(fx), worst
if __name__ == '__main__':
    Q = [q for q in S if re.search(RE, q[0])]; bad = 0
    for q in Q:
        if not q[1] or not q[2]: print('体がない', q[0]); bad += 1
    with Pool(4) as p:
        for name, a, b, w in p.imap(run, Q):
            if w: bad += 1; print('当たる', name)
            for k, v in sorted(w.items(), key=lambda t: -t[1][0])[:8]: print('    ', *k, v)
    print(f'{len(Q)} 手順、当たる・体がない {bad}')
