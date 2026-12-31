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
def step(name, move, fixed, frm, screw=None, pre=()): S.append((name, sel(move), sel(fixed), frm, screw, pre))   # pre = 先に別の所へ寄せておく体（正規表現と置き方）
#   # screw = ねじが入る体。ねじ部の重なりだけは数えない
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
# 首の外筒・胸の口・胸の覆い
step('首01 外筒を胸へ上から', ['neck1'], ['torso'], (0, 0, 4200))
step('首02 口の輪を外筒に通して座へ', ['torso-fit:^mouth-ring$'], ['torso', 'neck1'], (0, 0, 700))
step('首03 口の輪のボルト', ['torso-fit:^mouth-bolt'], ['torso', 'neck1', 'torso-fit:^mouth-ring$'], (0, 0, 300))
step('首04 内筒を外筒へ上から', ['neck2'], ['neck1', 'torso', 'torso-fit:^mouth-'], (0, 0, 3600))
def side(y, x): T = lambda *d: np.hstack([np.eye(3), np.array(d, float).reshape(3, 1)]); return [T(x * k / 80, -y, 0) for k in range(80, 0, -1)] + [T(0, -h, 0) for h in range(y, -1, -20)]   # 胸板の裏へ横から入れて、前から後ろへ差す
for s, k in (('l', 1), ('r', -1)):
    step(f'胸1 {s} 滑り受けを胸板の裏へ', [f'torso-fit:^guide-{s}-.$'], ['torso', 'torso-fit:^mouth-'], side(180, k * 1600))
    step(f'胸2 {s} 受けのボルト', [f'torso-fit:^guide-bolt-{s}'], ['torso', 'torso-fit:!^guide-bolt'], side(380, k * 1600))
step('胸4 左の覆いを横から', ['shoulder-covert-l'], ['torso', 'torso-fit'], (2300, 0, 0))
step('胸5 右の覆いを横から', ['shoulder-covert-r'], ['torso', 'torso-fit', 'shoulder-covert-l'], (-2300, 0, 0))
# 翼を支える腕。座と球の向きは shiraha-mech.mjs の WING と同じ（m → mm）
unit = lambda v: np.array(v, float) / np.linalg.norm(v)
WS, WO, WD, WE = np.array([1180, 220, 24194.]), np.array([2000, 900, 24200.]), unit([-.67, -.66, .34]), unit([-.42, -.64, .64]); a, b = np.radians([44, 10]); WN = np.array([np.sin(a) * np.cos(b), np.sin(a) * np.sin(b), np.cos(a)])
def turn(u, v):   # 向き u を v へ回す回転
    c, w = u @ v, np.cross(u, v); K = np.array([[0, -w[2], w[1]], [w[2], 0, -w[0]], [-w[1], w[0], 0]]); return np.eye(3) + K + K @ K / (1 + c)
def about(Rm, p, d): return np.hstack([Rm, (p - Rm @ p + d).reshape(3, 1)])
def center():   # 輪を腕の根元の側から通す：いちばん狭い口の真ん中を腕の中心線に、軸を中心線の向きに合わせて送る
    A0, A1, m, t0 = WS + WN * 80, WO + WD * 620, 620, .27 * 1000 * np.cos(np.radians(23.5) + np.arcsin(170 / 270)); out = []
    c = [(WS + WN * h, WN) for h in np.arange(-900, 80, 20)]
    for t in np.linspace(0, 1, 40): c.append(((2*t**3-3*t*t+1)*A0+(t**3-2*t*t+t)*m*WN+(3*t*t-2*t**3)*A1-(t**3-t*t)*m*WD, (6*t*t-6*t)*(A0-A1)+(3*t*t-4*t+1)*m*WN-(3*t*t-2*t)*m*WD))
    c += [(WO + WD * h, -WD) for h in np.arange(600, t0, -20)] + [(WO + WD * t0, -WD)]; q = WO + WE * t0
    for p, v in c: Rm = turn(WE, -unit(v)); out.append(np.hstack([Rm, (p - Rm @ q).reshape(3, 1)]))
    foot = [np.hstack([Rm, (p - Rm @ WS).reshape(3, 1)]) for p, v in c for Rm in [turn(WN, unit(v))]]
    return out, foot[:49 + PARK + 1], foot[45:49 + PARK + 1][::-1]
LOCKD = [unit(np.array(d)) for d in ((.367, .42, -.83), (.9597, .1467, -.2397), (.6214, -.2677, -.7363))]   # shiraha-mech.mjs の LOCK.dirs
PARK = 24   # 根元の輪を待たせる所（中心線の 40 分割の番号）
RP, FOOT_ON, FOOT_DOWN = center()
for s, k in (('l', 1), ('r', -1)):
    F = np.diag([k, 1, 1]); fl = lambda M: np.hstack([F @ M[:, :3] @ F, (F @ M[:, 3]).reshape(3, 1)]); v = lambda u, t: tuple(F @ u * t); tip = turn(WD, WE); W = f'wing-{s}'; AR = f'wing-arm-{s}'; LK = [f'wing-lock-{i}-{s}' for i in range(3)]; RG = '^wing-ball-(ring|bolt)'
    step(f'翼1 {s} 口の輪を腕の根元から球まで', [W + ':^wing-ball-ring$'], [AR + ':^wing-shaft$'], [fl(M) for M in RP])
    AB = '^wing-arm-bolt'; FT = '^wing-cover-foot$'; up = np.hstack([np.eye(3), (WN * 170).reshape(3, 1)]); pf = (FT, fl(FOOT_ON[-1])); pb = (AB, fl(up))
    for i, d in enumerate(LOCKD):   # ロックのピン：球を入れる前に、受けの口から向きを保って入れ、引き込みの穴へ外向きに送る（全部品の座標は引き込んだ状態）
        step(f'翼1a {s}{i} ロックのピンを受けの内側から穴へ', [f'wing-lock-{i}-{s}'], [W + ':!' + RG], [fl(np.hstack([np.eye(3), (WE * h - d * 395).reshape(3, 1)])) for h in range(900, 0, -20)] + [fl(np.hstack([np.eye(3), (-d * t).reshape(3, 1)])) for t in range(395, -1, -10)])
    ux = unit(np.cross(WN, [0, 1, 0])); uy = np.cross(WN, ux)
    for b in range(8): rad = ux * np.cos(b * np.pi / 4) + uy * np.sin(b * np.pi / 4); step(f'翼1b {s}{b} 腕のボルトをつばの穴へ（横から寄せて差す）', [AR + f':^wing-arm-bolt-{b}$'], [AR + ':^wing-shaft$'], [np.hstack([np.eye(3), (F @ (WN * h + rad * r)).reshape(3, 1)]) for h, r in [(193, r) for r in range(300, 0, -20)] + [(h, 0) for h in (193, *range(180, -1, -20))]])
    step(f'翼1c {s} 覆いの根元の輪を腕の途中まで', [AR + ':' + FT], [AR + ':^wing-(shaft|arm-bolt)'], [fl(M) for M in FOOT_ON])
    step(f'翼2 {s} 腕の球を翼の受けへ（首を受けの真ん中へ向けて）', [AR + ':^wing-(shaft|arm-bolt|cover-foot)'], [W + ':!' + RG, *LK], [fl(about(tip, WO, WE * h)) for h in range(1600, -1, -20)], None, [pf])
    step(f'翼3 {s} 口の輪を座へ', [W + ':^wing-ball-ring$'], [W + ':!' + RG], [fl(about(np.eye(3), WO, WE * h)) for h in range(300, -1, -20)])
    step(f'翼4 {s} 口の輪のボルト', [W + ':^wing-ball-bolt'], [W + ':!^wing-ball-bolt', AR + ':^wing-shaft$'], v(WE, 200), '^(wing-ball-seat|humerus|wing-root-seat|leading-edge)$')
    q = unit([*(WO + WD * 560 - WS)[:2], 0]); q = np.array([q[1], -q[0], 0]); tilt = lambda t, d: tuple(F @ (np.cos(np.radians(t)) * WN + np.sin(np.radians(t)) * q * d) * 600)
    step(f'翼5 {s} 腕の付いた翼を胸へ（ボルトは 170 mm 引いておく）', [W, *LK, AR + ':^wing-(shaft|arm-bolt|cover-foot)'], ['torso', 'torso-fit'], v(WN, 700), None, [pf, pb])
    step(f'翼6 {s} 腕のボルトを締める', [AR + ':' + AB], ['torso', 'torso-fit', W, AR + ':^wing-(shaft|cover-foot)$'], v(WN, 170), None, [pf])
    step(f'翼7 {s} 根元の輪を座へ下ろす', [AR + ':' + FT], ['torso', W, AR + ':^wing-(shaft|arm-bolt)'], [fl(M) for M in FOOT_DOWN])
    step(f'翼7a {s} 白い覆いの前', [AR + ':^wing-cover-front$'], ['torso', 'torso-fit', W, AR + ':^wing-(shaft|arm-bolt|cover-foot)'], tilt(70, 1))
    step(f'翼7b {s} 白い覆いの後ろ', [AR + ':^wing-cover-back$'], ['torso', 'torso-fit', W, AR + ':^wing-(shaft|arm-bolt|cover-foot|cover-front$)'], tilt(60, -1))
    step(f'翼8 {s} 覆いのボルト', [AR + ':^wing-cover-bolt'], ['torso', W, AR + ':^wing-(shaft|cover-(front|back))$'], v(q, 200), '^wing-cover-back$')
    for i, (h, d) in enumerate(((.4, 1), (.6, -1))): step(f'翼9 {s}{i} 覆いの止めねじ', [AR + f':^wing-cover-set-{i}$'], ['torso', W, AR + ':^wing-(shaft|cover-(front|back))$'], v(q * d, 200), '^(wing-shaft|wing-cover-(front|back))$')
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
    name, mv, fx, frm, screw, pre = q
    def place(b, m):
        for x, M in pre:
            if re.search(x, b): return m.transform(M)
        return m
    F = [(c, b, place(b, A.body(c, b))) for c, b in fx]; F = [(c, b, m, m.bounding_box()) for c, b, m in F]
    if isinstance(frm, list): Ms = frm[::-1]   # 置き方の列（外から順）
    else: n = max(1, int(np.ceil(max(map(abs, frm)) / STEP))); Ms = [np.hstack([np.eye(3), (np.array(frm) * k / n).reshape(3, 1)]) for k in range(n + 1)]
    worst = {}; n = max(1, len(Ms) - 1)
    for k, M in enumerate(Ms):
        for c, b in mv:
            m = place(b, A.body(c, b)).transform(M); x = m.bounding_box()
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
