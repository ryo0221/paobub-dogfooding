// 案 H2：外観を採用した H 案（shiraha-r2-H）に、組み立てられる関節の形を入れる。H の部品と組立は書き換えない。
//   考え方：(1) 回る関節は、軸と同じ中心の球・円柱の面だけで向き合わせる。(2) 立った姿勢で見える面は動かさず、内側と合わせ目だけを変える。
//   値は m。x は左側で書き、右は sx = −1 で反転する。すき間（clear）は部品の網の誤差（約 3 mm）より大きく取る。
//   軸受の内張り（ライナー）は形にせず、すき間に含める：半径のすき間 = ライナー厚 + 走りすき間（FITS を参照）
export const FITS = {   // 軸 = 半径、gap = 形の上の半径のすき間（mm）。liner = 自己潤滑のライナー厚、run = 走りすき間（直径）。仮定値
  hip: {ball: 420, gap: 20, liner: 19.5, run: 1.0}, ankle: {ball: 270, gap: 8, liner: 7.6, run: .8}, shoulder: {ball: 270, gap: 10, liner: 9.6, run: .8}, wing: {ball: 265, gap: 5, liner: 4.6, run: .8},
  knee: {pin: 130, gap: 8, liner: 7.7, run: .6}, elbow: {pin: 110, gap: 8, liner: 7.7, run: .6}, neck: {pin: 45, gap: 8, liner: 7.8, run: .4},
  toe: {pin: 55, gap: 4, liner: 3.8, run: .4}, rearToe: {pin: 65, gap: 4, liner: 3.8, run: .4}, tailFeather: {pin: 8, gap: 4, liner: 3.9, run: .2}, wingFeather: {pin: 26, gap: 5, liner: 4.9, run: .2},
};
export const PIVOT = {hip: [1.05, -.40, 16.6], ankle: [1.24, -.30, 1.65],
  shoulder: [2.02, -.32, 23.87],   // 元は (2.35, −.20, 23.70) で、肩の円板の中心からずれ、上腕の外の面の近くにあった。円板（前・横）の中心へ移す
  elbow: [2.28, -.20, 19.57],      // 元は z 19.40。ひじの円板（前・後ろ・横）の中心 z 19.57 へ移す
  neck: [0, .20, 24.50], wing: [2.0, .90, 24.2]};
/** 翼の付け根の球：dir = 球から胴へ向かう首の向き（胴の座標）、cone = 首が振れる円錐の中心（翼の座標）。飛ぶ形と人の形は軸 (1, 1, −1) のまわりの 120° で行き来する */
export const WING = {ball: .265, neck: .17, dir: [-.67, -.66, .34], cone: [-.42, -.64, .64], swing: 23.5, seat: [1.18, .22, 24.194], normal: [Math.sin(44 * Math.PI / 180) * Math.cos(10 * Math.PI / 180), Math.sin(44 * Math.PI / 180) * Math.sin(10 * Math.PI / 180), Math.cos(44 * Math.PI / 180)]};
/** 受けと口の形で決まる範囲（°、左側の符号）。干渉の実測は README の可動域の表 */
export const RANGE = {hip: {angle: [-15, 15], angle2: [-15, 15], angle3: [-100, 60]},
  shoulder: {angle: [-25, 25], angle2: [-90, 0], angle3: [-180, process.env.FLIGHT_ARM === 'folded' ? 25 : 15]}, elbow: {angle: [-80, 131]}};
// 飛ぶ形の腕。side = 体の横に沿わせる（扇に開いた羽が背の後ろを通るときも当たらない）。folded = 元の見た目のように背へ折りたたみ、重ならない所まで外へ開く
export const FLIGHT_ARMS = {side: {arm: [0, -3, 10], elbow: 0}, folded: {arm: [12, -12, 25], elbow: 130}};
/** 飛ぶ形のロック：ピンの向き（左の翼の座標・直立の姿勢）、半径、引き込みから差し込みまで（mm）、穴を開ける翼の形 */
export const LOCK = {dirs: [[.367, .42, -.83], [.9597, .1467, -.2397], [.6214, -.2677, -.7363]], r: .075, stroke: 80,
  hit: [/^(wing-root-seat|humerus|wing-ball-seat)$/, /^(leading-edge-upper-cover-tip|front-covert-upper|wing-root-seat|wing-root-rim|wing-root-inset|humerus|wing-ball-seat)$/, /^(leading-edge-upper-cover-tip|covert-1|covert-2|humerus|wing-ball-seat)$/]};
export const FLIGHT = {plain: FLIGHT_ARMS[process.env.FLIGHT_ARM ?? 'side'], fan: FLIGHT_ARMS.side};
const C = '#4d535c', G = '#c9a96a', W = '#f4f5f7', P = '#e6e2da';

export function mech({K, out, base, truncate, a1, a2, brace = false}) {
  const comp = id => { let c = out.components.find(x => x.id === id); if (!c) out.components.push(c = structuredClone(base.components.find(x => x.id === id))); return c; };
  const cut = (c, re, ...withs) => { for (const s of c.shapes) if (re.test(s.id)) (s.ops ??= []).push(...withs.map(w => ({op: 'cut', with: w}))); };
  const ring = ([y, z], r, N = 32) => Array.from({length: N}, (_, i) => [y + r * Math.cos(2 * Math.PI * i / N), z + r * Math.sin(2 * Math.PI * i / N)]);
  /** 高さ z0〜z1 の一部を、断面を step ごとに補って（Catmull-Rom）平らな面でつないだ形にする */
  const fine = (s, z0, z1, step = .06) => { const Z = s.loft.map(q => q.w / K.mm), n = Math.ceil((z1 - z0) / step);
    return {id: s.id, color: s.color, ruled: true, loft: Array.from({length: n + 1}, (_, i) => { const z = K.lerp(z0, z1, i / n);
      return {plane: 'xy', w: Math.round(z * 1e4) / 10, pts: s.loft[0].pts.map((_, k) => [0, 1].map(d => K.cr(Z, s.loft.map(q => q.pts[k][d]), z)))}; })}; };
  const mm = v => Math.round(v * 1e4) / 10, fail = m => { throw new Error('形が見つからない：' + m); };
  // 胴の殻のうち軸の穴が通る高さだけ、断面を補った帯に分ける（滑らかな大きいロフトのままでは集合演算が許容差で失敗する）
  const band = (c, id, z0, z1) => { const i = c.shapes.findIndex(s => s.id === id), s = c.shapes[i];
    c.shapes.splice(i, 1, truncate([s], z0, 'below')[0], {...fine(s, z0, z1), id: id + '-band'}, {...truncate([s], z1, 'above')[0], id: id + '-top'}); };
  // chest-shell-0 は、点の始まりを 3 つずらす（そのままでは核がねじれたロフトを作り、体積が 1/3 減って首の筒に入る）
  { const q = comp('torso').shapes.find(s => s.id === 'chest-shell-0'); q.loft = q.loft.map(w => ({...w, pts: [...w.pts.slice(3), ...w.pts.slice(0, 3)]})); }
  band(comp('torso'), 'lower-body-shell', 16.28, 16.92); for (const a of [0, 180]) band(comp('torso'), 'chest-shell-' + a, 23.62, 24.12);
  for (const [side, sx] of [['l', 1], ['r', -1]]) {
    const at = ([x, y, z]) => [sx * x, y, z];
    const yz = (pts, x0, x1) => ({plane: 'yz', pts: pts.map(p => p.map(mm)), span: sx > 0 ? [mm(x0), mm(x1)] : [mm(-x1), mm(-x0)]});   // 側面の輪郭を x0〜x1 に押し出す
    const xz = (pts, y0, y1) => ({plane: 'xz', pts: (sx > 0 ? pts : pts.map(([x, z]) => [-x, z]).reverse()).map(p => p.map(mm)), span: [mm(y0), mm(y1)]});
    const rod = (r, x0, x1, [, y, z]) => ({cylinder: r, from: [sx * x0, y, z], to: [sx * x1, y, z]});
    const box = (lo, hi) => ({box: sx > 0 ? [lo, hi] : [[-hi[0], lo[1], lo[2]], [-lo[0], hi[1], hi[2]]]});
    const solid = (c, id, color, s) => c.shapes.push({id, color, solid: s});
    // 分割：形 id のうち tool の中を、別の体 name に分ける。合わせた外側の形は変わらない（inner = はめあいのすき間を見込んだ、分ける側の少し小さい型）
    const split = (c, id, name, tool, inner = tool) => { const s = c.shapes.find(x => x.id === id), {ops = [], ...rest} = s;
      c.shapes.push({id: name, color: s.color, solid: {base: rest.solid ?? {shape: structuredClone(rest)}, ops: [...structuredClone(ops), {op: 'common', with: inner}]}}); (s.ops = [...ops]).push({op: 'cut', with: tool}); };
    // ボルト：p = 座面の中心、u = 頭の向き。留める側（re）にはすき間の穴と頭の沈みを開ける。ねじの入る側は穴を形にしない（同じ部品の中の重なり）
    const bolt = (c, id, re, p, u, {r, len, h = r * 1.3, R = r * 1.6, thru}) => { const q = t => at(p.map((v, i) => v + u[i] * t));
      if (thru) cut(c, thru, {cylinder: r + .001, from: q(-len), to: q(.001)});
      cut(c, re, {cylinder: r + .001, from: q(-len), to: q(.001)}, {cylinder: R + .002, from: q(0), to: q(.25)});
      solid(c, id, C, {base: {cylinder: r, from: q(-len), to: q(.002)}, ops: [{op: 'union', with: {cylinder: R, from: q(0), to: q(h)}}]}); };
    const polar = ([, y, z], d, deg) => [y + d * Math.cos(deg * Math.PI / 180), z + d * Math.sin(deg * Math.PI / 180)];

    // ---- 股：骨盤側の軸の先を球にし、ももに球の受けと口を開ける。口の広さで、開き・ひねりは ±12° まで
    { const H = PIVOT.hip, torso = comp('torso'), thigh = comp('thigh-' + side), n = sx > 0 ? '1' : '-1';
      torso.shapes = torso.shapes.filter(s => s.id !== 'hip-shaft-' + n);
      // 球付きの軸は胴と別の部品。先にももの受けへ組み、骨盤の座の穴へ差し込んで、内側のナットで留める
      cut(torso, new RegExp(`^(lower-body-shell-band|hip-boss-${n}|hip-boss-trim-${n}|hip-boss-cap-${n})$`), rod(.194, .30, .78, H)); cut(torso, /^lower-body-shell-band$/, rod(.272, .24, .31, H), {sphere: .43, at: at(H)}); cut(torso, new RegExp(`^hip-boss-cap-${n}$`), {sphere: .43, at: at(H)});
      solid(torso, 'hip-nut-' + n, C, {base: rod(.27, .25, .31, H), ops: [{op: 'cut', with: rod(.19, .2, .4, H)}]});
      solid(torso, 'hip-shaft-' + n, P, {base: {cylinder: .19, from: at([.255, H[1], H[2]]), to: at([.95, H[1], H[2]])}, ops: [{op: 'union', with: {sphere: .42, at: at(H)}}]});
      cut(thigh, /^thigh-hi$/, {sphere: .44, at: at(H)});
      // 腰の殻の側の逃げ：曲げたまま内へ寄せる途中（H-09→H-11）で当たるので、内側の面を x 0.845 m の平らな面にする
      cut(thigh, /^thigh-hi$/, {shape: xz([[.30, 15.65], [.775, 15.65], [.845, 16.10], [.845, 17.00], [.30, 17.00]], -1.8, .6)});
      // 受けの内側（骨盤の側）を輪に分け、軸を通してから球の上にかぶせて M48 × 12 で留める。口は半径 .389 m で、球（.42）は抜けない
      split(thigh, 'thigh-hi', 'hip-ring', {base: rod(.47, .60, 1.05, H), ops: [{op: 'union', with: rod(.58, .60, .97, H)}]}, {base: rod(.466, .60, 1.05, H), ops: [{op: 'union', with: rod(.576, .60, .969, H)}]});
      const face = {60: .873, 90: .890, 120: .875};
      for (let k = 0; k < 12; k++) { const [y, z] = polar(H, .525, k * 30); bolt(thigh, `hip-bolt-${k}`, /^hip-ring$/, [(face[k * 30] ?? .845) + .045, y, z], [-1, 0, 0], {r: .024, len: .26, h: .035}); } }

    // ---- 足首：球を足の受けが下から 45 mm 厚で包み、赤道より上は左右の頬だけが残って抜けを止める。首が通る所は V に開ける（ロール ±20°）
    { const A = PIVOT.ankle, shin = comp('shin-' + side), foot = comp('foot-' + side), t = Math.tan(20 * Math.PI / 180);
      shin.shapes = shin.shapes.map(s => s.id !== 'ankle-neck' ? s : {...s, loft: s.loft.map((q, i) => ({...q, pts: q.pts.map(([x, y]) => [0, 1].map(k => { const c = [sx * A[0], A[1]][k] * K.mm, f = [.15, .155, .22][i] / [.20, .20, .22][i]; return c + ([x, y][k] - c) * f; }))}))});
      cut(foot, /^foot-core$/, {sphere: .278, at: at(A)});
      solid(foot, 'ankle-cup', P, {base: {sphere: .325, at: at(A)}, ops: [{op: 'cut', with: {sphere: .278, at: at(A)}},
        {op: 'cut', with: {shape: xz([[A[0] - .172, A[2] - .004], [A[0] + .172, A[2] - .004], [A[0] + .172 + .4 * t, A[2] + .4], [A[0] - .172 - .4 * t, A[2] + .4]], A[1] - .5, A[1] + .5)}}]});
      // 左右の頬を球の中心の高さで分ける。球を上から入れてから、頬を横からかぶせて M20 × 3 ずつで留める
      for (const [name, d] of [['in', -1], ['out', 1]]) { const xs = [A[0] + d * .1, A[0] + d * .5].sort((p, q) => p - q);
        split(foot, 'ankle-cup', 'ankle-cheek-' + name, box([xs[0], A[1] - .5, A[2]], [xs[1], A[1] + .5, A[2] + .4]));
        [-32, 0, 32].forEach((deg, k) => bolt(foot, `ankle-bolt-${name}-${k}`, new RegExp(`^ankle-cheek-${name}$`), [A[0] + d * .3015 * Math.cos(deg * Math.PI / 180), A[1] + .3015 * Math.sin(deg * Math.PI / 180), A[2] + .035], [0, 0, 1], {r: .010, len: .10})); } }

    // ---- 膝：2 本の軸に通しのピンを入れる。上のピンはももの耳、下のピンは膝リンクの耳に固定し、間の舌に穴を開ける
    { const thigh = comp('thigh-' + side), shin = comp('shin-' + side), link = comp('knee-link-' + side);
      const J1 = [0, ...a1.at], J2 = [0, ...a2.at];
      // 軸受：関節部の幅を片側 6 mm ずつ広げる（耳とのすき間 12 → 6 mm）。ピンは半径 150 mm、内側の端から半径 85 mm の穴で中空にし、回り止めのねじが入る外側の 160 mm は中実
      for (const [c, id] of [[link, 'link-core'], [shin, 'knee-knuckle']]) { const q = c.shapes.find(x => x.id === id); q.span ? 0 : fail(id); q.span = sx > 0 ? [mm(.934), mm(1.386)] : [mm(-1.386), mm(-.934)]; }
      const pin = J => ({base: rod(.150, .84, 1.48, J), ops: [{op: 'cut', with: rod(.085, .80, 1.32, J)}]});
      solid(thigh, 'j1-pin', C, pin(J1)); solid(link, 'j2-pin', C, pin(J2));
      // 荷重の通り道：耳・頬・関節部を本体につなぐ（以前は、ももの耳が 100 mm、すねの関節部が 90 mm、膝リンクの頬が 12 mm、本体から離れていた）
      const F = '#4d535c', block = (pts, x0, x1) => ({shape: yz(pts, x0, x1)}), d = Math.hypot(J1[1] - J2[1], J1[2] - J2[2]), u = [(J1[1] - J2[1]) / d, (J1[2] - J2[2]) / d], on = (s, n) => [J2[1] + u[0] * s - u[1] * n, J2[2] + u[1] * s + u[0] * n];
      // ももの殻の中に隠れる差し込み：殻の断面（高さ 10.1〜10.6 m）の共通部分より 14 mm 内側の輪郭
      const inner = [[.791, -.19], [.794, -.267], [.821, -.369], [.847, -.429], [.883, -.483], [.938, -.537], [1.002, -.576], [1.076, -.6], [1.139, -.604], [1.195, -.596], [1.25, -.577], [1.3, -.549], [1.344, -.513], [1.382, -.47], [1.415, -.418], [1.438, -.365], [1.454, -.309], [1.463, -.231], [1.458, -.143], [1.438, -.058], [1.399, .021], [1.349, .08], [1.295, .119], [1.246, .141], [1.191, .154], [1.134, .159], [1.081, .157], [1.033, .148], [.972, .126], [.914, .088], [.889, .06], [.84, -.013], [.802, -.113]].map(([x, y]) => [sx * x, y]);
      solid(thigh, 'knee-lug-web', F, block([[-.60, 9.95], [-.32, 9.84], [-.10, 10.0], [-.10, 10.098], [-.60, 10.098]], .832, 1.488));
      solid(thigh, 'knee-lug-web-top', F, {shape: {plane: 'xy', pts: (sx > 0 ? inner : inner.reverse()).map(p => p.map(mm)), span: [mm(10.06), mm(10.59)]}});
      // 補強案 P（H2P、外観の比較用。採用していない）：耳とつなぎを後ろへ広げ、もも裏の覆いの内側 14 mm に収める（fem/README.md の 2）
      if (brace) { const cover = [[.830, -.90], [1.490, -.90], [1.490, -.330], [1.434, -.236], [1.4309, -.1415], [1.4154, -.0772], [1.3803, -.0063], [1.3545, .0261], [1.3095, .0654], [1.2511, .0957], [1.1891, .1119], [1.1398, .1162], [1.0732, .1088], [1.0199, .0923], [.9574, .056], [.9203, .0208], [.8786, -.0398], [.8629, -.0844], [.8509, -.1661], [.850, -.236], [.830, -.330]].map(([x, y]) => [sx * x, y]);
        const inside = {op: 'common', with: {shape: {plane: 'xy', pts: (sx > 0 ? cover : cover.reverse()).map(p => p.map(mm)), span: [mm(9.40), mm(10.30)]}}};
        for (const [n, a, b] of [['in', .831, .929], ['out', 1.391, 1.489]]) solid(thigh, 'knee-lug-brace-' + n, F, {base: block([[-.45, 9.76], [-.33, 9.545], [-.318, 9.57], [-.24, 9.69], [-.15, 9.83], [-.095, 9.96], [-.095, 10.085], [-.45, 10.085]], a, b), ops: [inside]});
        solid(thigh, 'knee-lug-web-rear', F, {base: block([[-.34, 9.847], [-.32, 9.84], [-.16, 9.89], [.06, 9.99], [.06, 10.092], [-.34, 10.092]], .835, 1.485), ops: [inside]}); }
      solid(shin, 'knee-knuckle-neck', P, {base: block([[-.17, 8.02], [.27, 8.02], [.27, 8.56], [-.17, 8.56]], .934, 1.386), ops: [{op: 'union', with: block([[-.30, 8.00], [.34, 8.00], [.34, 8.385], [-.30, 8.385]], .83, 1.49)}]});
      solid(shin, 'knee-knuckle-front', P, block([[-.645, 8.28], [-.52, 8.28], [-.52, 8.47], [-.645, 8.47]], 1.10, 1.26));   // 溝の前の板を下の殻へ
      for (const [n, a, b] of [['in', .775, .817], ['out', 1.503, 1.560]]) solid(shin, 'knee-knuckle-side-' + n, P, block([[-.15, 8.20], [.20, 8.20], [.20, 8.55], [-.15, 8.55]], a, b));   // 溝の左右の板（下のピンのふたを支える）を下の殻へ
      solid(shin, 'calf-boss', F, block([[.12, 4.40], [.42, 4.40], [.46, 5.40], [.12, 5.40]], 1.17, 1.31));   // ふくらはぎの板を芯へ
      solid(link, 'link-core-yoke', link.shapes.find(x => x.id === 'link-core').color, block([on(.32, -.2), on(.32, .2), on(.70, .2), on(.70, -.2)], .831, 1.489));
      // ピンは外側から差し込む。上は外のふた（M30 × 6）で抜けを止め、ふたとピンを M30 × 2 で留めて回り止めにする
      cut(thigh, /^knee-lug-(in|out)$/, rod(.151, .84, 1.6, J1));
      for (let k = 0; k < 6; k++) { const [y, z] = polar(J1, .19, 30 + k * 60); bolt(thigh, `j1-bolt-${k}`, /^j1-cap-out$/, [1.515, y, z], [1, 0, 0], {r: .015, len: .09, h: .02}); }
      for (const k of [0, 1]) { const [y, z] = polar(J1, .07, k * 180); bolt(thigh, `j1-lock-${k}`, /^j1-hub-out$/, [1.545, y, z], [1, 0, 0], {r: .015, len: .15, h: .02, thru: /^j1-cap-out$/}); }
      // 下のピンは膝リンクの耳に入り、両端をすねのふたが押さえる（全浮動）。外のふたの穴から入れて、栓（M16 × 4）でふさぐ
      cut(link, /^link-cheek-(in|out)$/, rod(.151, .84, 1.6, J2));
      { const plug = {base: rod(.158, 1.48, 1.80, J2), ops: [{op: 'union', with: rod(.19, 1.515, 1.80, J2)}]};
        split(shin, 'j2-cap-out', 'j2-plug', plug, {base: rod(.156, 1.492, 1.80, J2), ops: [{op: 'union', with: rod(.187, 1.516, 1.80, J2)}]}); split(shin, sx > 0 ? 'shin-ch2' : 'shin-ch1', 'j2-plug-skin', rod(sx > 0 ? .1915 : .1935, 1.40, 1.80, J2), rod(.189, 1.541, 1.80, J2));
        [20, 60, 120, 160].forEach((deg, k) => { const [y, z] = polar(J2, .173, deg); bolt(shin, `j2-bolt-${k}`, /^j2-plug$/, [1.525, y, z], [1, 0, 0], {r: .008, len: .032, h: .012}); }); }
      cut(link, /^(link-core|kneecap|kneecap-rim)$/, rod(.158, .70, 1.62, J1)); cut(shin, /^knee-knuckle$/, rod(.158, .70, 1.62, J2)); }

    // ---- 肩：軸を肩の円板の中心へ移す。胸から出る軸の先を球にし、上腕に受けと、上から内側へ抜ける溝（腕を横へ上げるとき軸が通る）を開ける
    { const S = PIVOT.shoulder, torso = comp('torso'), up = comp('upper-' + side), n = sx > 0 ? '1' : '-1';
      // 球付きの軸は胸と別の部品。先に上腕へ組み、胸の穴へ差し込んで、内側のナットで留める
      cut(torso, sx > 0 ? /^chest-shell-0-band$/ : /^chest-shell-180-band$/, rod(.129, 1.0, 1.8, S), rod(.20, 1.27, 1.35, S));
      solid(torso, 'shoulder-nut-' + n, C, {base: rod(.19, 1.28, 1.35, S), ops: [{op: 'cut', with: rod(.125, 1.2, 1.4, S)}]});
      solid(torso, 'shoulder-shaft-' + n, C, {base: {cylinder: .125, from: at([1.285, S[1], S[2]]), to: at([S[0] - .05, S[1], S[2]])}, ops: [{op: 'union', with: {sphere: .27, at: at(S)}}]});
      // 上腕の内側の面：胸の面（最大 x 1.777 m）から 25 mm 離す。立った姿勢では胸と向き合っていて見えない
      const X = [[21.9, 1.0], [22.2, 1.675], [22.5, 1.73], [22.75, 1.772], [23.0, 1.80], [23.3, 1.80], [23.55, 1.80], [23.75, 1.745], [24.0, 1.54], [24.3, 1.2]];
      const lim = z => { let i = 0; while (i < X.length - 2 && X[i + 1][0] < z) i++; const [p, q] = [X[i], X[i + 1]]; return K.lerp(p[1], q[1], Math.min(1, Math.max(0, (z - p[0]) / (q[0] - p[0])))); };
      up.shapes = up.shapes.map(s => !/^(upper-arm|biceps|triceps)$/.test(s.id) ? s : {...s, loft: s.loft.map(q => ({...q, pts: q.pts.map(([x, y]) => [sx * Math.max(sx * x, lim(q.w / K.mm) * K.mm), y])}))});
      // 肩の受けの近くも、断面を 60 mm ごとに補った形に分ける
      const u = up.shapes.findIndex(s => s.id === 'upper-arm'), ua = up.shapes[u], top = ua.loft.at(-1).w / K.mm;
      up.shapes.splice(u, 1, truncate([ua], 22.95, 'below')[0], {...fine(ua, 22.95, top, sx > 0 ? .06 : .075), id: 'shoulder-end'});
      const slot = [[S[0] - .17, S[2] - .17], [S[0], S[2] - .02], [S[0] + .17, S[2] + .02], [S[0] + .17, S[2] + .6], [S[0] - .9, S[2] + .6], [S[0] - .9, S[2] - .17]];
      cut(up, /^(shoulder-front-fairing|biceps)$/, {sphere: .28, at: at(S)}); cut(up, /^shoulder-end$/, {sphere: .28, at: at(S)}, {shape: xz(slot, S[1] - .20, S[1] + .20)});
      // 受けの外側の半分を栓にする。球を外から入れて栓をし、肩の横の円板（栓のつば）を M30 × 6 で留める。頭は銀の縁の下に隠れる
      cut(up, /^(shoulder-end|shoulder-front-fairing|shoulder-front-base|biceps)$/, rod(.287, S[0], 2.70, S)); cut(up, /^(shoulder-end|shoulder-front-(fairing|base)|biceps)$/, rod(.366, 2.33, 2.70, S));
      solid(up, 'shoulder-cap', C, {base: rod(.283, S[0], 2.329, S), ops: [{op: 'cut', with: {sphere: .28, at: at(S)}}]});
      [20, 240, 262, 288, 315, 340].forEach((deg, k) => { const [y, z] = polar(S, .322, deg); bolt(up, `shoulder-bolt-${k}`, /^shoulder-side-base$/, [2.40, y, z], [1, 0, 0], {r: .015, len: .22, h: .03, R: .022}); }); }

    // ---- ひじ：軸を円板の中心へ移す。上腕の下の端のうち軸から半径 .455 m の中を前腕の側へ移し（立った形は変わらない）、上腕は .49 m の円筒面で終える。
    //      軸は内側（胴の側）の片持ちの耳とピン。前へ −90°、後ろへ +131°（元は後ろへ 0〜140° だけ）
    { const E = PIVOT.elbow, up = comp('upper-' + side), fore = comp('fore-' + side), i = up.shapes.findIndex(s => s.id === 'upper-arm');
      // ひじの近くだけ、断面を 60 mm ごとに補って平らな面でつなぐ（滑らかな大きいロフトは、集合演算が許容差で失敗する）
      const {ops, ...arm} = up.shapes[i], plain = {...fine(arm, 19.40, 20.55), id: 'elbow-end'};
      up.shapes.splice(i, 1, {...truncate([arm], 20.55, 'above')[0], ops}, plain);
      const fi = fore.shapes.findIndex(s => s.id === 'forearm'), fa = fore.shapes[fi];
      fore.shapes.splice(fi, 1, truncate([fa], 18.75, 'below')[0], {...fine(fa, 18.75, 19.835), id: 'forearm-end'});
      const drum = {base: {shape: structuredClone(plain)}, ops: [{op: 'common', with: rod(.455, 1.5, 3, E)}, {op: 'cut', with: box([1.6, -1.2, 19], [2.125, .8, 20.4])}, {op: 'cut', with: rod(.118, 1.8, 2.50, E)}]};
      cut(up, /^elbow-end$/, rod(.49, 1.5, 3, E));
      // 後ろへ深く曲げたとき（132°）に前腕の後ろの面が入る所を、上腕の後ろの下の端から斜めに落とす
      cut(up, /^elbow-end$/, {shape: yz([[E[1] + .02, E[2] + .425], [E[1] + .9, E[2] + 1.33], [E[1] + .9, E[2] + .27]], 1.5, 3)});
      cut(up, /^elbow-end$/, {shape: yz([[E[1] - .20, E[2] + .42], [E[1] - .9, E[2] + .96], [E[1] - .9, E[2] + .30]], 1.5, 3)});
      cut(up, /^elbow-end$/, box([1.95, -.65, 19.88], [2.65, -.44, 19.99]));   // 前の下の端に離れて残る小片を落とす
      const ear = [...ring([E[1], E[2]], .20).slice(17, 32), [E[1] + .20, E[2]], [E[1] + .15, E[2] + .66], [E[1] - .17, E[2] + .66], [E[1] - .20, E[2]]];
      solid(up, 'elbow-ear', C, {base: {shape: yz(ear, 2.005, 2.105)}, ops: [{op: 'union', with: rod(.11, 2.05, 2.49, E)}]});
      // 前腕：耳が回る所（x 2.125 m より内側、軸から .69 m まで）を空け、ピンの穴を開ける
      cut(fore, /^(forearm-end|elbow-(front|back)-(fairing|rim))$/, {shape: yz(ring([E[1], E[2]], .50, 48), 1.8, 2.125)});
      cut(fore, /^forearm-end$/, rod(.118, 1.8, 2.50, E));
      cut(fore, /^elbow-side-seat$/, rod(.118, 1.8, 2.50, E));
      solid(fore, 'elbow-drum', P, drum);
      // 抜け止め：ピンの先に輪（半径 .15 m）を付ける。前腕の側は輪が入る穴を外まで開け、横の円板をふた（M16 × 4）にする
      cut(fore, /^(forearm-end|elbow-side-seat|elbow-drum)$/, rod(.16, 2.458, 2.75, E), rod(.226, 2.546, 2.75, E));
      solid(up, 'elbow-nut', C, {base: rod(.15, 2.466, 2.51, E), ops: [{op: 'cut', with: rod(.11, 2.4, 2.6, E)}]});
      for (let k = 0; k < 4; k++) { const [y, z] = polar(E, .20, 45 + k * 90); bolt(fore, `elbow-bolt-${k}`, /^elbow-side-rim$/, [2.598, y, z], [1, 0, 0], {r: .008, len: .11, h: .012}); } }

    // ---- 手首：前腕の下の端 0.28 m を手の側へ移し、z 17.22 m の平らな面で突き合わせて、手の側のほぞ（半径 .11 m）を前腕の穴へ入れて留める
    { const fore = comp('fore-' + side), hand = comp('hand-' + side), z = 17.225, re = /^(forearm|forearm-front)$/;
      const cuffs = truncate(fore.shapes.filter(s => re.test(s.id)).map(({ops, ...s}) => s), z, 'below').map(s => ({...s, id: 'cuff-' + s.id}));
      fore.shapes = fore.shapes.flatMap(s => re.test(s.id) ? truncate([s], z + .006, 'above') : [s]);
      hand.shapes.push(...cuffs);
      solid(hand, 'wrist-tenon', C, {cylinder: .11, from: at([2.48, -.33, 17.05]), to: at([2.48, -.33, 17.46])});
      cut(fore, /^forearm$/, {cylinder: .118, from: at([2.48, -.33, 17.0]), to: at([2.48, -.33, 17.475])});
      // 抜け止め：外側から横にさすキー（半径 30 mm）と栓
      const W = [0, -.33, 17.35]; cut(fore, /^forearm$/, rod(.0305, 2.306, 2.75, W)); cut(hand, /^wrist-tenon$/, rod(.034, 2.2, 2.8, W));
      solid(fore, 'wrist-key', C, rod(.030, 2.307, 2.60, W)); solid(fore, 'wrist-key-cap', C, rod(.030, 2.601, 2.625, W)); }

    // ---- 足の指：足に指の付け根が入る溝を開け、溝の両側の壁に通すピンで留める（つかむ形 35° まで）
    { const foot = comp('foot-' + side), ax = PIVOT.ankle[0];
      const k = foot.shapes.findIndex(s => s.id === 'foot-core'), {ops, ...core} = foot.shapes[k];   // 指の溝が入る下の部分だけ、断面を補った形に分ける
      foot.shapes.splice(k, 1, {...truncate([core], .99, 'above')[0], ops}, {...fine(core, .29, .99), id: 'foot-sole'});
      const F = /^(foot-sole|foot-trim|foot-upper)$/;
      for (let i = 0; i < 3; i++) { const s = i - 1, mid = s === 0, toe = comp(`toe-${i}-${side}`), g = .014;
        const row = (y, spread, z0, z1, a) => ({y, x: ax + s * spread, z: (z0 + z1) / 2, a: (mid ? Math.max(a, .092) : a) + g, b: (z1 - z0) / 2 + g});
        const tool = K.ly('t', C, [row(mid ? -1.16 : -1.10, .492, .05, .66, .125), row(-.87, .34, .15, .73, mid ? .122 : .162), row(mid ? -.60 : -.57, .14, .34, .76, .068), row(mid ? -.575 : -.545, .13, .34, .76, .068)], sx);
        cut(foot, mid ? F : /^(foot-sole|foot-trim)$/, {shape: tool});
        // 指の付け根：軸のまわり（半径 .135 m）を空けて、幅 .10 m の舌と目（半径 .12 m）を付ける。軸より上に残した後ろの端が、反り返りを足の壁で止める
        const J = [0, -.70, .39], c = ax + s * .255;
        cut(toe, /body$/, rod(.135, ax - .7, ax + .7, J), box([ax - .7, -.70, .02], [ax + .7, -.40, mid ? .529 : .525]));
        if (!mid) toe.shapes = toe.shapes.map(t => { if (!/armor$/.test(t.id)) return t; const [p, q] = t.loft.slice(-2), f = (-665 - p.w) / (q.w - p.w);
          return {...t, loft: [...t.loft.slice(0, -1), {...q, w: -665, pts: q.pts.map((v, k) => [0, 1].map(d => K.lerp(p.pts[k][d], v[d], f)))}]}; });
        if (!mid) cut(toe, /body$/, box([Math.min(ax + s * .166, ax), -.80, .50], [Math.max(ax + s * .166, ax), -.40, .76]));   // 前からまっすぐ入れるとき、足の甲の縁に触れる内側の後ろの角
        cut(foot, /^foot-sole$/, rod(.130, c - .056, c + .056, J));
        solid(toe, 'toe-hub', W, {base: rod(.12, c - .05, c + .05, J), ops: [{op: 'union', with: box([c - .05, -.90, .30], [c + .05, -.70, .49])}, {op: 'cut', with: rod(.064, c - .2, c + .2, J)}]}); }
      // 足の側：指の間と外側に、軸を両側から支える耳 4 枚。3 本の指に 1 本の軸（半径 .060 m）を横から通し、両端のふたで留める（ふたは足と同じ白）
      { const J = [0, -.70, .39];
        [[-.356, -.311], [-.199, -.056], [.056, .199], [.311, .356]].forEach(([a, b], k) => solid(foot, `toe-lug-${k}`, W, {base: rod(.12, ax + a, ax + b, J), ops: [{op: 'union', with: box([ax + a, -.70, .345], [ax + b, -.44, .505])}, {op: 'cut', with: rod(.061, ax - .5, ax + .5, J)}]}));
        solid(foot, 'toe-shaft', C, rod(.060, ax - .3555, ax + .3555, J));
        for (const [k, d] of [[0, -1], [1, 1]]) solid(foot, `toe-nut-${k}`, W, rod(.072, ax + d * .3615 - .005, ax + d * .3615 + .005, J)); }
      cut(foot, /^foot-sole$/, rod(.062, ax - .40, ax + .40, [0, -.70, .39]));
      const rear = comp('rear-toe-' + side), b = rear.shapes.find(s => s.id === 'rear-body');
      const squeeze = (q, f) => { const X = q.pts.map(p => p[0]), m = (Math.min(...X) + Math.max(...X)) / 2; return {...q, pts: q.pts.map(([x, z]) => [m + (x - m) * f, z])}; };
      const i0 = b.loft.map((q, i) => [Math.abs(q.w), i]).sort((p, q) => p[0] - q[0]).map(p => p[1]);
      b.loft[i0[0]] = squeeze(b.loft[i0[0]], .09 / .13); b.loft[i0[1]] = squeeze(b.loft[i0[1]], .105 / .125);
      // 後ろ指：目（半径 .115 m）を付け、軸を太くする。溝の前の壁は、軸より上だけ指の背に近づけて反り返りを止める
      cut(foot, /^(shin-rear-plate|heel-rim|heel-plate)$/, box([ax - .12, .068, .02], [ax + .12, .42, .675]));
      cut(foot, /^foot-sole$/, box([ax - .12, .020, .02], [ax + .12, .42, .47]), box([ax - .12, .106, .46], [ax + .12, .42, .675]));
      const R = [0, .15, .34]; cut(rear, /^rear-body$/, rod(.079, ax - .3, ax + .3, R));
      solid(rear, 'rear-hub', W, {base: rod(.115, ax - .108, ax + .108, R), ops: [{op: 'union', with: box([ax - .06, .15, .25], [ax + .06, .32, .43])}, {op: 'cut', with: rod(.079, ax - .3, ax + .3, R)}]});
      cut(foot, /^foot-sole$/, rod(.076, ax - .180, ax + .5, R)); solid(foot, 'rear-pin', C, rod(.075, ax - .178, ax + .164, R)); solid(foot, 'rear-pin-cap', W, rod(.075, ax + .165, ax + .180, R)); }
  }
  // ---- 翼・首の外筒・胸の覆いを胴につなぐ（2026-12-28 の決定：白い覆いを付けた腕）
  { const torso = comp('torso'), n1 = comp('neck1'), c0 = [0, .20];
    const oval = (a, b, z0, z1) => ({shape: {ruled: true, loft: [z0, z1].map(z => ({plane: 'xy', w: mm(z), pts: Array.from({length: 24}, (_, i) => [mm(c0[0] + a * Math.cos(Math.PI * i / 12)), mm(c0[1] + b * Math.sin(Math.PI * i / 12))])}))}});
    const vert = (r, z0, z1) => ({cylinder: r, from: [...c0, z0], to: [...c0, z1]});
    // 首の外筒：下に足を延ばし、だ円の輪 2 つで胸の穴（断面では半径 .719 × .619 のだ円だが、滑らかなロフトの面は断面の間で 5 % 内へ膨らむ）を滑る。だ円なので回らない。伸ばし切っても .67 m が胴の中に残る
    n1.shapes.push({id: 'neck-foot', color: C, solid: {base: vert(.40, 20.50, 21.02), ops: [{op: 'union', with: oval(.668, .574, 20.50, 20.60)}, {op: 'union', with: oval(.668, .574, 20.90, 21.00)}, {op: 'cut', with: vert(.335, 20.4, 21.1)}]}});
    { const i = torso.shapes.findIndex(s => s.id === 'lower-body-shell-top'), q = torso.shapes[i], top = q.loft.at(-1).w / K.mm;
      torso.shapes.splice(i, 1, truncate([q], 20.40, 'below')[0], {...fine(q, 20.40, top), id: 'lower-body-shell-mouth', ops: [{op: 'cut', with: oval(.725, .625, 20.47, 21.2)}]}); }
    // 胴の口を一段下げる：4 枚の殻の上の端（z 24.326 から上）を別の体に分け、断面の内側の点をだ円の外まで動かす
    { const lip = (id, name) => { const i = torso.shapes.findIndex(s => s.id === id), q = torso.shapes[i], up = truncate([q], 24.326, 'above')[0];
        torso.shapes.splice(i, 1, {...truncate([q], 24.326, 'below')[0], id: name ?? id}, {...up, id: id.replace(/-top$/, '') + '-lip', ruled: true, loft: fine(up, 24.326, up.loft.at(-1).w / K.mm, .03).loft.map(l => ({...l, pts: l.pts.map(([x, y]) => { const u = x / 775, v = (y - 200) / 675, m = Math.hypot(u, v); return m >= 1 ? [x, y] : [Math.round(x / m * 10) / 10, Math.round((200 + (y - 200) / m) * 10) / 10]; })}))}); };
      for (const id of ['chest-shell-0-top', 'chest-shell-90', 'chest-shell-180-top', 'chest-shell-270']) lip(id); }
    // 胴の口の輪：伸びた首の抜け止め。胴の口を一段下げて座らせ、M20 × 8 で留める
    const fit = {id: 'torso-fit', name: '胴の口の輪と、胸の覆いの滑り受け', shapes: []}; out.components.push(fit); out.joints.push({id: 'j-torso-fit', name: '胴の口の輪と滑り受け（固定）', type: 'fastened', parent: 'torso', child: 'torso-fit', at: [0, .20, 24.33], limits: {}});
    const tops = {'chest-shell-0-top': [7, 0], 'chest-shell-90': [1, 2], 'chest-shell-180-top': [3, 4], 'chest-shell-270': [5, 6]};
    const spot = k => [.742 * Math.cos((k + .5) * Math.PI / 4), .20 + .642 * Math.sin((k + .5) * Math.PI / 4)];
    const lip = {id: 'mouth-ring', color: C, solid: {base: oval(.766, .666, 24.33, 24.42), ops: [{op: 'cut', with: vert(.492, 24.2, 24.6)}]}}; fit.shapes.push(lip);
    for (const [id, ks] of Object.entries(tops)) { cut(torso, new RegExp(`^${id}$`), ...ks.map(k => ({cylinder: .0115, from: [...spot(k), 24.20], to: [...spot(k), 24.34]}))); }
    for (let k = 0; k < 8; k++) { const [x, y] = spot(k); lip.solid.ops.push({op: 'cut', with: {cylinder: .011, from: [x, y, 24.2], to: [x, y, 24.5]}}, {op: 'cut', with: {cylinder: .0185, from: [x, y, 24.40], to: [x, y, 24.5]}});
      fit.shapes.push({id: 'mouth-bolt-' + k, color: C, solid: {base: {cylinder: .010, from: [x, y, 24.21], to: [x, y, 24.402]}, ops: [{op: 'union', with: {cylinder: .016, from: [x, y, 24.40], to: [x, y, 24.418]}}]}}); }
    // 胸の覆い：裏に T 形の棒を 2 本ずつ付け、胸の殻の受けを滑る。左右の棒は高さをずらして交わす。胸板の真ん中の板には棒の通る窓を開ける
    for (const [side, sx, rails] of [['l', 1, [[23.65, -.960, 1.30], [23.05, -.918, .85]]], ['r', -1, [[23.40, -.940, 1.15], [22.80, -.902, .70]]]]) {
      const B = (x0, x1, y0, y1, z0, z1) => ({box: sx > 0 ? [[x0, y0, z0], [x1, y1, z1]] : [[-x1, y0, z0], [-x0, y1, z1]]}), cov = comp('shoulder-covert-' + side);
      rails.forEach(([z, y, e], i) => {
        cov.shapes.push({id: 'rail-' + i, color: P, solid: {base: B(-.85, e, y - .015, y + .015, z - .07, z + .07), ops: [{op: 'union', with: B(-.85, e, y - .075, y - .01, z - .035, z + .035)}, {op: 'union', with: B(.33, .45, y - .19, y - .06, z - .035, z + .035)}, {op: 'union', with: B(e - .22, e - .10, y - .19, y - .06, z - .035, z + .035)}]}});
        const g = {id: `guide-${side}-${i}`, color: P, solid: {base: B(.62, 1.10, y - .035, y + .035, z - .13, z + .13), ops: [...[.66, .98].flatMap(x => [-.102, .102].map(dz => ({op: 'union', with: {cylinder: .027, from: [sx * x, y, z + dz], to: [sx * x, -.77, z + dz]}}))), {op: 'cut', with: B(.4, 1.2, y - .019, y + .019, z - .074, z + .074)}, {op: 'cut', with: B(.4, 1.2, y - .08, y - .01, z - .039, z + .039)}]}}; fit.shapes.push(g);
                cut(torso, /^breastplate-spine$/, {box: [[-.03, y - .085, z - .08], [.03, y + .025, z + .08]]});
        [.66, .98].forEach((x, a) => [-.102, .102].forEach((dz, b) => { const at = v => [sx * x, v, z + dz];
          g.solid.ops.push({op: 'cut', with: {cylinder: .011, from: at(y - .05), to: at(-.70)}}, {op: 'cut', with: {cylinder: .0185, from: at(y - .05), to: at(y - .013)}});
          for (const s of torso.shapes) if (s.id === 'chest-shell-270') (s.ops ??= []).push({op: 'cut', with: {cylinder: ({'0.98/23.548': .0317, '0.98/23.752': .0317, '-0.66/23.502': .0303, '-0.98/23.298': .0317, '-0.98/22.698': .0317, '-0.98/22.902': .0317})[`${sx * x}/${(z + dz).toFixed(3)}`] ?? .031, from: at(-1.0), to: at(-.768)}}, {op: 'cut', with: {cylinder: .0115, from: at(-.78), to: at(-.61)}});
          fit.shapes.push({id: `guide-bolt-${side}-${i}${a}${b}`, color: C, solid: {base: {cylinder: .010, from: at(x > .9 ? -.71 : -.62), to: at(y - .014)}, ops: [{op: 'union', with: {cylinder: .016, from: at(y - .013), to: at(y - .031)}}]}}); }));
      }); }
    // 翼：球付きの腕（別の部品）を胸の上の座に留め、翼の付け根の受けで球を包む
    const V3 = (p, u, t) => p.map((v, i) => v + u[i] * t), unit = u => { const m = Math.hypot(...u); return u.map(v => v / m); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const O = PIVOT.wing, D = unit(WING.dir), E = unit(WING.cone), S = WING.seat, N = WING.normal, X = unit(cross(N, [0, 1, 0])), Y = cross(N, X);
    const half = WING.swing * Math.PI / 180 + Math.asin(WING.neck / (WING.ball + .005));
    // 腕の中心線：座から法線の向きに出て、球の首の向きへなめらかにつなぐ（エルミート）
    const A0 = V3(S, N, .08), A1 = V3(O, D, .62), m = .62, path = t => { const h = [2 * t ** 3 - 3 * t ** 2 + 1, t ** 3 - 2 * t ** 2 + t, -2 * t ** 3 + 3 * t ** 2, t ** 3 - t ** 2], g = [6 * t * t - 6 * t, 3 * t * t - 4 * t + 1, -6 * t * t + 6 * t, 3 * t * t - 2 * t];
      const f = k => [0, 1, 2].map(i => k[0] * A0[i] + k[1] * m * N[i] + k[2] * A1[i] - k[3] * m * D[i]); return {at: f(h), dir: unit(f(g))}; };
    const T = [0, .2, .4, .6, .8, 1].map(path), back = D.map(v => -v);
    for (const [side, sx] of [['l', 1], ['r', -1]]) {
      const at = ([x, y, z]) => [sx * x, y, z], cyl = (r, p, q) => ({cylinder: r, from: at(p), to: at(q)}), pipe = (Q, ruled) => ({tube: Q.map(q => ({at: at(q.at), dir: at(q.dir), r: q.r})), ruled}), n = sx > 0 ? '0' : '180';
      const arm = {id: 'wing-arm-' + side, name: (sx > 0 ? '左' : '右') + 'の翼を支える腕', shapes: []}; out.components.push(arm);
      out.joints.push({id: 'j-wing-arm-' + side, name: arm.name + '（固定）', type: 'fastened', parent: 'torso', child: arm.id, at: at(S), limits: {}});
      const add = (id, color, solid) => arm.shapes.push({id, color, solid}), bolts = Array.from({length: 8}, (_, k) => { const a = k * Math.PI / 4; return V3(V3(S, X, .207 * Math.cos(a)), Y, .207 * Math.sin(a)); });
      add('wing-shaft', C, {base: cyl(.175, V3(S, N, -.45), V3(S, N, -.03)), ops: [{op: 'union', with: cyl(.236, V3(S, N, -.05), V3(S, N, 0))}, {op: 'union', with: pipe([{at: V3(S, N, -.02), dir: N, r: .178}, {at: A0, dir: N, r: .178}, ...T.slice(1, 5).map((q, i) => ({...q, r: [.180, .184, .184, .178][i]})), ...[.62, .45, .28, .10].map(t => ({at: V3(O, D, t), dir: back, r: WING.neck}))])},   // 面が重なって接すると網が閉じないので、つばと球の中から始めて終える
        {op: 'union', with: {sphere: WING.ball, at: at(O)}}, ...bolts.map(q => ({op: 'cut', with: cyl(.0165, V3(q, N, -.1), V3(q, N, .1))}))]});
      const seat = cyl(.290, V3(S, N, -.054), V3(S, N, .25)), bore = cyl(.178, V3(S, N, -.456), V3(S, N, 0));
      cut(torso, new RegExp(`^chest-shell-${n}-(band|top)$`), seat, bore); cut(torso, new RegExp(`^chest-shell-${n}-lip$`), seat);
      bolts.forEach((q, k) => { const z0 = V3(q, N, -.215)[2] - .012, z1 = q[2] - .05; for (const [b, hit] of [['band', z0 < 24.118], ['top', z1 > 24.122]]) if (hit) cut(torso, new RegExp(`^chest-shell-${n}-${b}$`), cyl(.0165, V3(q, N, -.215), V3(q, N, 0)));
        add('wing-arm-bolt-' + k, C, {base: cyl(.015, V3(q, N, -.19), V3(q, N, .002)), ops: [{op: 'union', with: cyl(.023, q, V3(q, N, .02))}]}); });
      // 白い覆い：腕の中心線に沿った筒を、縦の面で前後 2 つに割る。くぼみに入る根元は輪に分け、球を翼に入れる前に腕へ通しておく（割った覆いは胸と腕に挟まれて、くぼみへ入らない）
      const O2 = {at: V3(S, N, .047), dir: N, r: .272}, tip = {at: V3(O, D, .56), dir: back, r: .206}, rs = [.262, .252, .242, .230];
      const shell = pipe([O2, ...T.slice(1, 5).map((q, i) => ({...q, r: rs[i]})), {at: A1, dir: back, r: .216}, tip]), hollow = [pipe([{at: V3(S, N, .02), dir: N, r: .190}, {at: A0, dir: N, r: .190}, ...T.slice(1, 5).map(q => ({...q, r: .193})), {at: A1, dir: back, r: .180}, {at: V3(O, D, .54), dir: back, r: .180}])];
      add('wing-cover-foot', P, {base: cyl(.272, V3(S, N, -.046), V3(S, N, .045)), ops: [{op: 'cut', with: cyl(.241, V3(S, N, -.2), V3(S, N, .2))}]});
      const w = unit([tip.at[0] - S[0], tip.at[1] - S[1], 0]), q = [w[1], -w[0], 0], M = V3([0, 1, 2].map(i => (S[i] + tip.at[i]) / 2), q, -.012), slab = (a, b) => { const P4 = [[-1, a], [1, a], [1, b], [-1, b]].map(([u, v]) => [sx * (M[0] + w[0] * u + q[0] * v), M[1] + w[1] * u + q[1] * v]); return {shape: {plane: 'xy', pts: (sx > 0 ? P4 : P4.reverse()).map(p => p.map(mm)), span: [mm(23.6), mm(25.2)]}}; };
      const pins = [[T[1], 1, .222], [T[3], 1, .215], [T[2], -1, .219], [T[4], -1, .206]].map(([t, d, h]) => V3(V3(t.at, unit(cross(t.dir, q)), -d * h), q, 0)).map(p => V3(p, q, -((p[0] - M[0]) * q[0] + (p[1] - M[1]) * q[1])));
      for (const [name, a, b] of [['front', .001, 1], ['back', -1, -.001]]) add('wing-cover-' + name, P, {base: shell, ops: [...hollow.map(h => ({op: 'cut', with: h})), {op: 'common', with: slab(a, b)}, ...pins.map(p => name === 'front' ? {op: 'cut', with: cyl(.0065, V3(p, q, -.01), V3(p, q, .3))} : {op: 'cut', with: cyl(.0065, V3(p, q, -.045), V3(p, q, .01))}), ...(name === 'front' ? pins.map(p => ({op: 'cut', with: cyl(.011, V3(p, q, .035), V3(p, q, .3))})) : [])]});
      pins.forEach((p, k) => add('wing-cover-bolt-' + k, C, {base: cyl(.006, V3(p, q, -.043), V3(p, q, .037)), ops: [{op: 'union', with: cyl(.0095, V3(p, q, .036), V3(p, q, .046))}]}));
      // 覆いを腕に留める止めねじ（覆いの面より 3 mm 沈める）
      [[T[2], 1, .252], [T[3], -1, .242]].forEach(([t, d, R], k) => add('wing-cover-set-' + k, C, cyl(.008, V3(t.at, q, d * .160), V3(t.at, q, d * (R - .003)))));
      // 翼の側：球の受け。胴の側の口は輪にして、球を入れてから M32 × 3 で留める。口の半径は .236 m で、球（.265）は抜けない
      const wing = comp('wing-' + side), hole = {sphere: WING.ball + .005, at: at(O), axis: [sx, 1, -1]}, cone = pipe([.05, .75].map(t => ({at: V3(O, E, t), dir: E, r: t * Math.tan(half)})), true), mouth = cyl(.356, V3(O, E, .018), V3(O, E, .19)), deep = cyl(.362, V3(O, E, .017), V3(O, E, .60));
      // 前縁と上の当て板は、滑らかなロフトのまま削ると核がつぶす（loftcheck.py で見つかる）。断面を細かく補った、直線でつなぐロフトにする。上の当て板は、削る上の端だけ別の体に分ける
        { const i = wing.shapes.findIndex(s => s.id === 'leading-edge'), q = wing.shapes[i], a = q.loft[0].w / K.mm, b = q.loft.at(-1).w / K.mm, c = 23.60;
          const lo = fine(q, a, c, (c - a) / 21), hi = fine(q, c, b, (b - c) / 10); wing.shapes[i] = {...lo, loft: [...lo.loft, ...hi.loft.slice(1)]}; }   // 断面は 1 体に 32 枚まで
        { const i = wing.shapes.findIndex(s => s.id === 'leading-edge-upper-cover'), q = wing.shapes[i];
          wing.shapes.splice(i, 1, truncate([q], 23.60, 'below')[0], {...fine(q, 23.60, q.loft.at(-1).w / K.mm, .06), id: 'leading-edge-upper-cover-tip'}); }
        { if (sx < 0) { const k = wing.shapes.findIndex(s => s.id === 'covert-1'), v = wing.shapes[k]; wing.shapes[k] = fine(v, v.loft[0].w / K.mm, v.loft.at(-1).w / K.mm, .10); } }   // 右の 1 枚は、滑らかなロフトのままでは球で削れない
        { const i = wing.shapes.findIndex(s => s.id === 'humerus'), q = wing.shapes[i], z = 23.60;   // 骨も、球とピンの穴を開ける上の端だけ分ける
          wing.shapes.splice(i, 1, {...truncate([q], z, 'below')[0], id: 'humerus-lower'}, fine(q, z, q.loft.at(-1).w / K.mm, .04)); }
      cut(wing, /^leading-edge$/, {...hole, sphere: .30}, deep);   // 受けの厚みの中まで広く抜く（網の弦が球に触れないように）
      cut(wing, /^leading-edge-upper-cover-tip$/, hole); cut(wing, /^(covert-1|humerus|wing-root-seat)$/, hole, mouth); cut(wing, /^(front-covert-upper|wing-root-rim)$/, hole); cut(wing, /^(leading-edge-upper-cover-tip|covert-1|wing-root-seat)$/, cone);
      const ball = {base: {sphere: .35, at: at(O)}, ops: [{op: 'cut', with: hole}]}, Z = unit(cross(E, [0, 0, 1])), Zz = cross(E, Z), ring4 = [90, 210, 330].map(a => V3(V3(O, Z, .309 * Math.cos(a * Math.PI / 180)), Zz, .309 * Math.sin(a * Math.PI / 180)));
      wing.shapes.push({id: 'wing-ball-seat', color: P, solid: {base: {sphere: .35, at: at(O)}, ops: [{op: 'union', with: pipe([{at: V3(O, E, -.23), dir: E.map(v => -v), r: .250}, {at: V3(O, E, -.39), dir: E.map(v => -v), r: .19}], true)}, {op: 'cut', with: hole}, {op: 'cut', with: cyl(.40, V3(O, E, .02), V3(O, E, .5))}]}},
        {id: 'wing-ball-ring', color: P, solid: {...ball, ops: [...ball.ops, {op: 'common', with: cyl(.40, V3(O, E, .021), V3(O, E, .5))}, {op: 'cut', with: cone}, ...ring4.flatMap(p => [{op: 'cut', with: cyl(.017, V3(p, E, 0), V3(p, E, .3))}, {op: 'cut', with: cyl(.026, V3(p, E, .10), V3(p, E, .3))}])]}},
        ...ring4.map((p, k) => ({id: 'wing-ball-bolt-' + k, color: C, solid: {base: cyl(.016, V3(p, E, -.16), V3(p, E, .102)), ops: [{op: 'union', with: cyl(.024, V3(p, E, .10), V3(p, E, .12))}]}})));
      // 翼をたたむ途中で前縁の先が触れる、背中の板の角を、付け根を中心とする球で落とす
      // 飛ぶ形のロック：翼の側の鋼のピン 3 本を、球の穴へ差す。口の縁は揚力の向き（首が縁から離れる向き）を止められないので、角度そのものを固定する
      { const turn = (v, a) => { const n = unit([1, 1, -1]), c = Math.cos(a), k = (v[0] * n[0] + v[1] * n[1] + v[2] * n[2]) * (1 - c), x = cross(n, v); return v.map((e, i) => e * c + x[i] * Math.sin(a) + n[i] * k); };
        const yz = (pts, x0, x1) => ({plane: 'yz', pts: pts.map(p => p.map(mm)), span: sx > 0 ? [mm(x0), mm(x1)] : [mm(-x1), mm(-x0)]});
        LOCK.dirs.forEach((v, i) => { const d = unit(v), h = turn(d, -120 * Math.PI / 180), R = LOCK.r, id = `wing-lock-${i}-${side}`;
          arm.shapes.find(s => s.id === 'wing-shaft').solid.ops.push({op: 'cut', with: cyl(R + .0015, V3(O, h, .189), V3(O, h, .30))});
          cut(wing, LOCK.hit[i], cyl(R + .0015, V3(O, d, .24), V3(O, d, .535))); cut(wing, /^leading-edge$/, cyl(R + .006, V3(O, d, .24), V3(O, d, .540)));   // 前縁の網に薄いひれが残らないように、少し広く抜く
          wing.shapes.push({id: 'wing-lock-sleeve-' + i, color: C, solid: {base: cyl(R + .030, V3(O, d, .273), V3(O, d, .425)), ops: [{op: 'cut', with: cyl(R + .001, V3(O, d, .20), V3(O, d, .60))}]}});
          out.components.push({id, name: `${sx > 0 ? '左' : '右'}の翼のロックのピン ${i + 1}`, shapes: [{id: 'lock-pin', color: C, solid: {base: pipe([.275, .515].map(t => ({at: V3(O, d, t), dir: d, r: R})), true), ops: [{op: 'cut', with: cyl(.030, V3(O, d, .40), V3(O, d, .60))}, {op: 'cut', with: {shape: yz([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [O[1] + d[1] * .50 + a * .028, O[2] + d[2] * .50 + b * .028]), O[0] + d[0] * .50 - .028, O[0] + d[0] * .50 + .028)}}]}}]});
          out.joints.push({id: 'j-' + id, name: `${sx > 0 ? '左' : '右'}の翼のロック ${i + 1}`, type: 'slider', parent: 'wing-' + side, child: id, at: at(O), dir: at(d).map(e => -e), limits: {distance: [0, LOCK.stroke]}}); }); }
      { const q = torso.shapes.find(s => s.id === (sx > 0 ? 'back-1' : 'back--1')); q.ruled = false; (q.ops ??= []).push({op: 'cut', with: {sphere: .818, at: at(O), axis: [sx, 1, -1]}}); } } }
  // ---- 首：上の筒（neck2）の上の端の後ろ半分を、頭の付け根が倒れて入る形に落とす。真ん中の舌とピンで受ける。えり（neck-collar）の内側は筒の穴にそろえる
  { const N = PIVOT.neck, n1 = comp('neck1'), n2 = comp('neck2'), n3 = comp('neck3');
    const yz = (pts, x0, x1) => ({plane: 'yz', pts: pts.map(p => p.map(mm)), span: [mm(x0), mm(x1)]});
    // えりの板は葉の形で、端の点が断面ごとに円周に沿って大きく動く。間を直線でつなぐと弦が内筒に入るので、筒の中心の回りの角度と半径で補う
    n1.shapes = n1.shapes.map(s => { if (s.id !== 'neck-collar') return s; const L = s.loft, pol = ([x, y]) => [Math.hypot(x, y - 200), Math.atan2(x, 200 - y)], n = 5;
      return {...s, ruled: true, loft: L.flatMap((q, i) => i === L.length - 1 ? [q] : Array.from({length: n}, (_, k) => ({...q, w: K.lerp(q.w, L[i + 1].w, k / n), pts: q.pts.map((p, j) => { const [r0, t0] = pol(p), [r1, t1] = pol(L[i + 1].pts[j]), r = K.lerp(r0, r1, k / n), t = K.lerp(t0, t1, k / n); return [r * Math.sin(t), 200 - r * Math.cos(t)]; })})))}; });
    n2.shapes = n2.shapes.filter(s => s.id !== 'inner-collar');
    cut(n2, /^inner-tube$/, {shape: yz([[-.6, 24.452], [.135, 24.452], [.245, 23.86], [1.0, 23.86], [1.0, 24.9], [-.6, 24.9]], -.8, .8)});
    n2.shapes.push({id: 'neck-tongue', color: C, ...yz([[-.10, 24.05], [.10, 24.05], [.10, 24.30], ...ring([N[1], N[2]], .09).slice(26, 32), ...ring([N[1], N[2]], .09).slice(0, 18), [.095, 24.44], [-.10, 24.30]], -.10, .10)});
    n2.shapes.at(-1).ops = [{op: 'cut', with: {cylinder: .053, from: [-.4, N[1], N[2]], to: [.4, N[1], N[2]]}}];
    cut(n3, /^neck$/, {shape: yz(ring([N[1], N[2]], .125, 40), -.112, .112)});
    // 離れていた飾りを本体につなぐ（目の灯り 4 mm、うなじの板 10 mm）
    for (const d of [-1, 1]) n3.shapes.push({id: `eye-light-post-${d}`, color: C, solid: {cylinder: .005, from: [d * .101, -.809, 26.548], to: [d * .1115, -.8195, 26.548]}});
    n3.shapes.push({id: 'neck-nape-post', color: C, solid: {cylinder: .010, from: [0, .640, 25.722], to: [0, .600, 25.762]}});
    n3.shapes.push({id: 'neck-pin', color: C, solid: {cylinder: .045, from: [-.26, N[1], N[2]], to: [.26, N[1], N[2]]}});
    cut(n3, /^neck$/, {cylinder: .046, from: [-.261, N[1], N[2]], to: [.75, N[1], N[2]]});   // ピンは左の横から入れ、栓でふさぐ
    n3.shapes.push({id: 'neck-pin-cap', color: C, solid: {cylinder: .045, from: [.262, N[1], N[2]], to: [.60, N[1], N[2]]}}); }

  /** 羽の付け根（軸の高さで終わっていた）を軸の上まで伸ばして、穴の回りに肉を付ける：top 上の断面は半幅 half、軸の高さの半幅は root */
  const crown = (s, z, top, half, root, axis, c) => { const w = z * K.mm, end = s.loft.at(-1).w > s.loft[0].w ? s.loft.length - 1 : 0, q = s.loft[end], v = q.pts.map(p => p[axis]), m = c * K.mm;
    const fit = f => q.pts.map(p => { const r = [...p]; r[axis] = Math.round((m + (p[axis] - (Math.min(...v) + Math.max(...v)) / 2) * 2 * f * K.mm / (Math.max(...v) - Math.min(...v))) * 100) / 100; return r; });
    const a = {...q, pts: root ? fit(root) : q.pts}, b = {...q, w: Math.round((w + top * K.mm) * 10) / 10, pts: fit(half)};
    s.loft = end ? [...s.loft.slice(0, -1), a, b] : [b, a, ...s.loft.slice(1)]; };
  // ---- 風切羽（片側 22 枚）：羽の付け根に目（穴のある丸）を付け、翼と手首側の受けを二又にして、両側の頬で軸を支える（元は受けと軸が羽の中に埋まっていた）
  { // 右の翼の付け根の裏の円板は、元の形が左の鏡像より 0.35 m 内側に大きく作られていて、胴と腕に当たっていた。左の鏡像にそろえる
    const L = base.components.find(c => c.id === 'wing-l'), R = comp('wing-r');
    R.shapes = R.shapes.map(s => { if (!/^wing-root-back-/.test(s.id)) return s; const l = L.shapes.find(x => x.id === s.id);
      return {...l, loft: l.loft.map(q => q.plane === 'yz' ? {...q, w: -q.w} : {...q, pts: q.pts.map(([x, v]) => [-x, v]).reverse()})}; }); }
  for (const [side, sx] of [['l', 1], ['r', -1]]) {
    const box = (lo, hi) => ({box: sx > 0 ? [lo, hi] : [[-hi[0], lo[1], lo[2]], [-lo[0], hi[1], hi[2]]]});
    cut(comp('wing-' + side), /^axillary-covert-3$/, box([3.150, 1.55, 22.83], [3.225, 1.72, 22.98]));   // 風切羽 1 が扇に開くときに通る切り欠き
    for (const [host, first, n] of [['wing-' + side, 1, 12], ['carpus-' + side, 13, 10]]) { const c = comp(host);
      for (let i = 0; i < n; i++) {
        const j = base.joints.find(j => j.id === `j-flight-feather-${first + i}-${side}`), [x, y, z] = [Math.abs(j.at[0]), j.at[1], j.at[2]], id = i + 1;
        c.shapes = c.shapes.flatMap(s => {
          if (s.id === 'socket-' + id) { const U = [[-.026, -.112], [.026, -.112], [.026, .027], [.0175, .027], [.0175, -.066], [-.0175, -.066], [-.0175, .027], [-.026, .027]].map(([u, v]) => [sx * (x + u), y + v]);
            const [a, b] = s.loft, t = ((y - .10) * K.mm - a.w) / (b.w - a.w);
            return [{...s, loft: [a, {...b, w: Math.round((y - .10) * 1e4) / 10, pts: a.pts.map((p, k) => [0, 1].map(d => K.lerp(p[d], b.pts[k][d], t)))}]},
              {id: 'yoke-' + id, color: G, plane: 'xy', span: [mm(z - .018), mm(z + .018)], pts: (sx > 0 ? U : U.reverse()).map(p => p.map(mm)),
              ops: [{op: 'union', with: {cylinder: .026, from: [sx * (x - .032), y, z], to: [sx * (x + .032), y, z]}}]}]; }
          if (s.id === 'axle-' + id) return [];   // 軸は二又と一体（1 つの部品に置ける体は 64 まで）
          return [s]; });
        const f = comp(`flight-feather-${first + i}-${side}`), q = f.shapes.find(s => s.id === 'quill');
        if (host[0] === 'w' && id > 10) { const k = f.shapes.findIndex(s => s.id === 'covert-row-1'); f.shapes.splice(k, 1, ...truncate([f.shapes[k]], z - .034, 'below')); }   // 雨覆いの上の端が二又に触れる 2 枚
        crown(q, z, .050, .030, ({'15-r': .0535, '19-r': .0535})[`${first + i}-${side}`] ?? .052, 1, y);   // 2 枚は核の許容差を避けるため 1.5 mm 広い
        // 目を軸の高さで上下に分け、上半分をふたにする（連接棒の大端と同じ）。羽を下から当て、ふたを上からかぶせて M8 × 2 で留める
        const eye = {op: 'cut', with: {cylinder: .031, from: [sx * (x - .05), y, z], to: [sx * (x + .05), y, z]}}, up = q.loft.at(-1).w > q.loft[0].w, {ops: _, ...qs} = q;
        const cap = {...structuredClone(qs), id: 'quill-cap', loft: structuredClone(up ? q.loft.slice(-2) : q.loft.slice(0, 2)), ops: [eye]}; q.loft = up ? q.loft.slice(0, -1) : q.loft.slice(1); q.ops = [structuredClone(eye)];
        const w = q.loft[up ? q.loft.length - 1 : 0], ys = w.pts.map(p => p[1] / K.mm), xs = w.pts.map(p => p[0] / K.mm), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2, hw = (Math.max(...ys) - Math.min(...ys)) / 2;
        for (const [k, d] of [[0, -1], [1, 1]]) { const by = cy + d * (hw - .0095);
          cap.ops.push({op: 'cut', with: {cylinder: .0045, from: [cx, by, z - .01], to: [cx, by, z + .013]}}, {op: 'cut', with: {cylinder: .0075, from: [cx, by, z + .012], to: [cx, by, z + .07]}});
          f.shapes.push({id: 'quill-bolt-' + k, color: C, solid: {base: {cylinder: .004, from: [cx, by, z - .05], to: [cx, by, z + .013]}, ops: [{op: 'union', with: {cylinder: .0065, from: [cx, by, z + .012], to: [cx, by, z + .018]}}]}}); }
        f.shapes.push(cap);
      } }
  }
  // ---- 尾：受け金の前の壁（y 1.172 m まで）と後ろの板のあいだに舵羽 12 枚を重ね、前後の壁に両端を留めたピンを 1 本ずつ通す。ほかの羽のピンが通る所は、開く角度の分だけ長い穴にする
  { const comb = comp('tail-comb'), B3 = (lo, hi) => ({box: [lo, hi]});
    const plate = (id, x, y0, y1, z0, z1) => ({id, color: G, plane: 'xy', span: [mm(z0), mm(z1)], pts: [[-x, y0], [x, y0], [x, y1], [-x, y1]].map(p => p.map(mm))});
    cut(comb, /^tail-rail$/, B3([-.4, 1.172, 13.8], [.4, 1.7, 19.40]), B3([-.4, .5, 13.8], [.4, 1.068, 14.615]));   // 尾の芯には y 1.068 m の平らな座で合わせてボルトで留める（元は芯に 100 mm 埋まっていた）
    cut(comb, /^socket$/, B3([-.4, 1.172, 18.9], [.4, 1.7, 19.405]), B3([-.21, 1.09, 19.408], [.21, 1.7, 19.6]));   // 上の橋と後ろの板は 1 つのふた。羽を後ろからピンへ通してから付ける
    comb.shapes.push(plate('comb-bridge', .20, 1.10, 1.545, 19.408, 19.47), plate('comb-back', .22, 1.513, 1.545, 19.12, 19.44));
    for (const [k, x] of [-.15, -.05, .05, .15].entries()) { const b = comb.shapes.find(s => s.id === 'comb-bridge'), y = 1.135; (b.ops ??= []).push({op: 'cut', with: {cylinder: .0085, from: [x, y, 19.40], to: [x, y, 19.48]}}, {op: 'cut', with: {cylinder: .0145, from: [x, y, 19.45], to: [x, y, 19.50]}});
      comb.shapes.push({id: `comb-bolt-${k}`, color: C, solid: {base: {cylinder: .008, from: [x, y, 19.34], to: [x, y, 19.452]}, ops: [{op: 'union', with: {cylinder: .013, from: [x, y, 19.45], to: [x, y, 19.462]}}]}}); }
    const pins = ['l', 'r'].flatMap(s => [1, 2, 3, 4, 5, 6].map(i => ({s, i, j: base.joints.find(j => j.id === `j-rectrix-${i}-${s}`)}))).map(p => ({...p, at: p.j.at, end: p.j.limits.angle.find(v => v) * Math.PI / 180}));
    const xzRing = ([x, z], r, N = 24) => Array.from({length: N}, (_, k) => [x + r * Math.cos(2 * Math.PI * k / N), z + r * Math.sin(2 * Math.PI * k / N)]);
    for (const p of pins) {
      comb.shapes.push({id: `rectrix-pin-${p.i}-${p.s}`, color: C, plane: 'xz', span: [mm(1.16), mm(1.53)], pts: xzRing([p.at[0], p.at[2]], .008, 16).map(q => q.map(mm))});
      const f = comp(`rectrix-${p.i}-${p.s}`), web = f.shapes[0], y = p.at[1];
      const [X0, Z0] = [p.at[0], p.at[2]];
      // 付け根の 0.3 m は厚さ 18 mm の平らな板にする（ピンの穴が 1〜7 個あく所。羽の曲面のロフトのままでは集合演算が許容差で失敗する）
      const root = {id: 'web-root', color: web.color, plane: 'xz', span: [mm(y - .009), mm(y + .009)], pts: [[-.020, .018], [.020, .018], [.070, .002], [.085, -.03], [.115, -.32], [-.115, -.32], [-.085, -.03], [-.070, .002]].map(([u, v]) => [mm(X0 + u), mm(Z0 + v)]), ops: []};
      f.shapes = [...truncate([web], Z0 - .30, 'below'), root];
      const hole = [];
      for (const o of pins) { const d = [o.at[0] - p.at[0], o.at[2] - p.at[2]], turn = a => [p.at[0] + d[0] * Math.cos(a) + d[1] * Math.sin(a), p.at[2] - d[0] * Math.sin(a) + d[1] * Math.cos(a)];
        if (o === p) { hole.push([turn(0), turn(0)]); continue; }
        const e = [turn(0), turn(-p.end)], depth = p.at[2] - Math.min(e[0][1], e[1][1]);
        if (depth < -.02) continue;   // 羽の付け根より上のピンは、この羽を通らない
        const half = .085 + Math.max(0, depth) * .9; if (Math.min(...e.map(q => Math.abs(q[0] - p.at[0]))) > half + .03) continue;
        hole.push(e); }
      for (const [a, b] of hole) { const L = Math.hypot(b[0] - a[0], b[1] - a[1]), r = L ? .0125 : .012, t = Math.atan2(b[1] - a[1], b[0] - a[0]), arc = (c, from) => Array.from({length: 9}, (_, k) => [c[0] + r * Math.cos(from + Math.PI * k / 8), c[1] + r * Math.sin(from + Math.PI * k / 8)]);
        const inside = ([x, z]) => { const u = Math.abs(x - X0), v = z - Z0; return v < .017 && v > -.319 && u < (v > .002 ? .070 - (v - .002) * 3.1 : v > -.03 ? .070 + (.002 - v) * .46 : .085 + (-.03 - v) * .10) - .001; };
        if (![...arc(b, t - Math.PI / 2), ...arc(a, t + Math.PI / 2)].some(inside)) continue;
        root.ops.push({op: 'cut', with: L > .002 ? {shape: {plane: 'xz', span: [mm(y - .03), mm(y + .03)], pts: [...arc(b, t - Math.PI / 2), ...arc(a, t + Math.PI / 2)].map(q => q.map(mm))}} : {cylinder: r + L / 2, from: [(a[0] + b[0]) / 2, y - .03, (a[1] + b[1]) / 2], to: [(a[0] + b[0]) / 2, y + .03, (a[1] + b[1]) / 2]}}); }
    } }
}
