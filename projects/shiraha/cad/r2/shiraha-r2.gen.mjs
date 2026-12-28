// 白羽 改訂版（r2）：膝の 4 案を、元の組立を書き換えずに別の組立として作る生成のコード。
//
// 使い方（projects/shiraha で）：
//   node cad/shiraha.gen.mjs                         … 元の生成（.paobub/cad/shiraha.model.json を書く。元の CAD は書き換えない）
//   node cad/r2/shiraha-r2.gen.mjs <案>               … 案 A・B・C・D の変更分を .paobub/cad/shiraha-r2-<案>.model.json に書く
//   npx tsx cad/r2/shiraha-r2.build.mjs <PaoBub> <案> … 変更した部品を cad/r2/<案>/ に、組立を cad/r2/shiraha-r2-<案>.cad.json に書く
//
// 単位は m（形の点は mm）。z が上、人の形の正面が −y、+x が左（右は sx = −1 で x を反転）。
// 元の膝の軸は (y −0.20, z 9.40) で、ももの下の端とすねの上の端の境にあり、軸を受ける形がない。
// 元の膝の飾り（前後の膝当て・横の円板）は軸から 0.64 m 上（z 10.04）にあり、軸と合っていない。
import {lookHip, lookTorso} from './shiraha-look.mjs';
import {mech, PIVOT, RANGE, FLIGHT, LOCK} from './shiraha-mech.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import * as K from '../../.paobub/cad/kit.mjs';

const read = path => JSON.parse(readFileSync(path, 'utf8'));
const white = '#f4f5f7', pearl = '#e6e2da', gold = '#c9a96a', frame = '#4d535c';
const request = process.argv[2], option = /^H2P?$/.test(request) ? 'H' : request;   // H2 = H 案に関節の機構を入れた版。外観の生成は H と同じ。H2P = 膝の補強案 P（比較用、採用していない）

// 軸の位置（側面 y, z、m）。FRONT = 膝の前の収納の軸、BACK = 膝の後ろの屈曲の軸
const OLD = [-.20, 9.40], FRONT = [-.58, 9.55], BACK = [.05, 8.75];
const OPTIONS = {
  A: {title: '単軸・両方向（元の軸の位置で −140°〜+130°）', axes: [{at: OLD, range: [-140, 130]}]},
  B: {title: '二重関節（前の軸で収納 −150°〜0°、後ろの軸で屈曲 0°〜+130°）',
    axes: [{at: FRONT, range: [-150, 0], role: '収納'}, {at: BACK, range: [0, 130], role: '屈曲'}]},
  C: {title: '連動二軸（前と後ろの軸が 1:1 で回る。屈曲 = 2 × 前の軸）',
    axes: [{at: FRONT, range: [-75, 65], role: '連動・主'}, {at: BACK, range: [-75, 65], role: '連動・従', coupled: true}]},
  D: {title: '変形で配置を変える（屈曲だけの一軸を膝の後ろに置き、飛ぶ形では脚を後ろへたたむ）',
    axes: [{at: [.0, 9.40], range: [0, 135]}]},
  // 尾羽×ももの干渉の対策案：B に、ももの股より上の延長部（z 13.8 m より上、もも・前の板・裏の板）を腰の装甲に分け、胴に固定する。
  // もも（股の軸 z 13.2 m）の芯と装甲は z 18.4 m まで伸びていて、股を前に曲げると軸より上の部分が後ろへ振れ、尾羽の根元に入る
  // 外観比較（Ryo 2026-12-27）：B の輪郭が基準。3 案とも股の軸を見た目の股の付け根（z 16.6 m）へ上げる。look.mjs が胴・もも・装甲の形を作る
  F: {title: '左右分割式サイドアーマー', look: true, axes: [{at: FRONT, range: [-150, 0], role: '収納'}, {at: BACK, range: [0, 130], role: '屈曲'}]},
  G: {title: '白鳥の羽毛を模した多層スライド装甲', look: true, axes: [{at: FRONT, range: [-150, 0], role: '収納'}, {at: BACK, range: [0, 130], role: '屈曲'}]},
  H: {title: '太もも一体型装甲と骨盤側の逃げ', look: true, kneeFork: true, axes: [{at: FRONT, range: [-150, 0], role: '収納'}, {at: BACK, range: [0, 130], role: '屈曲'}]},
  E: {title: 'B ＋ 股の装甲を分ける（ももの股より上の延長部を胴に付ける）',
    axes: [{at: FRONT, range: [-150, 0], role: '収納'}, {at: BACK, range: [0, 130], role: '屈曲'}], hipCut: 13.8, kneeFork: true, fairingClip: Number(process.env.FAIRING_CLIP || 1.39), hipGap: Number(process.env.HIP_GAP || 0.3), clipIds: (process.env.CLIP_IDS || 'thigh,thigh-hi,thigh-guard,thigh-guard-rim,hamstring').split(',')},
};
const spec = OPTIONS[option];
if (!spec) throw new Error('案は A・B・C・D・E のどれか：' + Object.keys(OPTIONS).join(' '));

const base = read('.paobub/cad/shiraha.model.json');
const legX = 1.16;                 // 脚の中心の x（左）
const linkHalf = .22;              // 膝リンクとすねの関節部の半分の幅
const lugIn = linkHalf + .012, lugOut = linkHalf + .11;   // ももの二又の耳（関節部とのすき間 12 mm）
const pinZone = .55;               // 軸の回りで部品が重なってよい球（軸受け・関節部の入れ子）の半径（m）
const thighBottom = 9.70;          // ももの下の端（ここより下は二又の耳と軸受けだけ）
const calfTop = 7.90;              // ふくらはぎの板の上の端
const hamstringBottom = 10.50;     // ももの裏の板の下の端（深く曲げたとき、ふくらはぎが入る所）

// すねの線（元の生成 cad/shiraha.gen.mjs の shin と同じ値）。改訂ではふくらはぎの後ろ B を細くする
const shinLine = {z: [1.88, 2.00, 2.34, 2.91, 3.44, 4.77, 6.03, 7.72, 8.64, 9.39],
  w: [.235, .24, .242, .29, .231, .282, .355, .54, .44, .29],
  F: [-.327, -.30, -.335, -.62, -.54, -.52, -.66, -.84, -.56, -.42],
  B: [.255, .26, .227, .16, .185, .24, .44, .81, .54, .15],
  x: [1.24, 1.24, 1.24, 1.26, 1.28, 1.29, 1.29, 1.24, 1.18, 1.16]};
// ももの線（元の生成の thigh と同じ値）。改訂ではひざの上の裏 B を細くする（深く曲げたとき、ふくらはぎが入る所）
const thighLine = {z: [9.38, 9.96, 11.2, 12.55, 14.1, 15.55, 16.8, 17.85, 18.45],
  w: [.25, .34, .43, .48, .58, .65, .60, .39, .21],
  F: [-.42, -.60, -.77, -1.03, -1.27, -1.42, -1.49, -1.27, -.90],
  B: [.17, .24, .37, .47, .57, .60, .44, .23, -.10],
  x: [1.16, 1.13, 1.11, 1.11, 1.16, 1.18, 1.18, 1.12, 1.06]};
const slimThigh = {...thighLine, B: [.10, .15, .37, .47, .57, .60, .44, .23, -.10]};
const slimCalf = {...shinLine, B: [.255, .26, .227, .16, .185, .24, .40, .58, .42, .15]};

// ---------------------------------------------------------------- 形の道具（m で受ける）
const circle = ([y, z], r, N = 32, from = 0, to = 2 * Math.PI) =>
  Array.from({length: N}, (_, i) => { const t = from + (to - from) * i / N; return [y + r * Math.cos(t), z + r * Math.sin(t)]; });
/** 側面（y, z）の輪郭を、脚の中心からの x の幅 [x0, x1] に押し出す形 */
const prism = (pts, x0, x1, sx) => {
  const a = (legX + x0) * K.mm, b = (legX + x1) * K.mm;
  const mm = pts.map(([y, z]) => [Math.round(y * K.mm * 10) / 10, Math.round(z * K.mm * 10) / 10])
    .filter((p, i, all) => { const q = all[(i + all.length - 1) % all.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1; });
  return {plane: 'yz', pts: mm, span: sx > 0 ? [a, b] : [-b, -a]};
};
/** 2 つの軸を結ぶ長円（両端が半径 r の丸） */
const capsule = (P, Q, r, N = 16) => {
  const a = Math.atan2(Q[1] - P[1], Q[0] - P[0]), h = Math.PI / 2;
  const arc = (C, from) => Array.from({length: N + 1}, (_, i) => { const t = from + Math.PI * i / N; return [C[0] + r * Math.cos(t), C[1] + r * Math.sin(t)]; });
  return [...arc(Q, a - h), ...arc(P, a + h)];
};
const zRange = s => {
  const zs = s.loft ? s.loft.flatMap(sec => sec.plane === 'xy' ? [sec.w] : sec.pts.map(p => p[1])) : s.pts ? s.pts.map(p => p[1]) : [0];
  return [Math.min(...zs) / K.mm, Math.max(...zs) / K.mm];
};
/**
 * 高さ z で形を短くする（keep = 'below' なら z より下を残す）。高さごとの断面（xy）のロフトは z の所に断面を補ってそこで終える。
 * （切り抜きの Boolean は、大きなスプラインのロフトでは核の許容差を超えて失敗した：result-tolerance。だから使わない）
 * ほかの形は、z を越える所があれば外す。
 */
function truncate(shapes, z, keep) {
  const zz = z * K.mm, inside = w => keep === 'below' ? w <= zz : w >= zz;
  return shapes.flatMap(s => {
    const [lo, hi] = zRange(s);
    if (keep === 'below' ? hi <= z : lo >= z) return [s];
    if (!s.loft || s.loft.some(sec => sec.plane !== 'xy')) return [];
    const secs = s.loft, kept = [];
    for (let i = 0; i < secs.length; i++) {
      if (inside(secs[i].w)) kept.push(secs[i]);
      const next = secs[i + 1];
      if (next && inside(secs[i].w) !== inside(next.w) && secs[i].pts.length === next.pts.length) {
        const t = (zz - secs[i].w) / (next.w - secs[i].w);
        kept.push({...secs[i], w: zz, pts: secs[i].pts.map(([u, v], k) => [K.lerp(u, next.pts[k][0], t), K.lerp(v, next.pts[k][1], t)])});
      }
    }
    const ends = kept.filter((sec, i) => i === 0 || Math.abs(sec.w - kept[i - 1].w) > 20);
    return ends.length >= 2 ? [{...s, loft: ends}] : [];
  });
}
/**
 * 内側を切る：高さごとの断面（xy）を、脚の外側（sx·x ≥ xc）だけ残す多角形に切り、点の数をそろえて並べ直す。
 * 胴の腰の殻の中に埋まっていた部分を外すのに使う（Boolean は使わない）
 */
function clipInner(shapes, xc, sx, ids) {
  const XC = typeof xc === 'function' ? xc : () => xc; let X = 0; const keep = ([x]) => sx * x >= X;   // xc は高さ z（m）の関数でもよい
  const cut = (pts, w) => {
    X = XC(w / K.mm) * K.mm;
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      if (keep(p)) out.push(p);
      if (keep(p) !== keep(q)) { const t = (sx * X - p[0]) / (q[0] - p[0]); out.push([sx * X, p[1] + t * (q[1] - p[1])]); }
    }
    return out;
  };
  const resample = (pts, N) => {
    // 向きを元の断面にそろえ（signed area の符号）、y の最も大きい点を始点にし、周長で N 等分する
    let s0 = 0; pts.forEach((p, i) => { if (p[1] > pts[s0][1]) s0 = i; });
    const P = [...pts.slice(s0), ...pts.slice(0, s0)], L = [0];
    for (let i = 1; i <= P.length; i++) L.push(L[i - 1] + Math.hypot(P[i % P.length][0] - P[i - 1][0], P[i % P.length][1] - P[i - 1][1]));
    return Array.from({length: N}, (_, k) => {
      const d = L[P.length] * k / N; let i = 0; while (L[i + 1] < d) i++;
      const t = (d - L[i]) / (L[i + 1] - L[i] || 1), a = P[i], b = P[(i + 1) % P.length];
      return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
    });
  };
  const signed = pts => pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  const area = pts => Math.abs(pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  return shapes.flatMap(s => {
    if (!s.loft || s.loft.some(sec => sec.plane !== 'xy')) return [s];
    if (s.loft.every(sec => { X = XC(sec.w / K.mm) * K.mm; return sec.pts.every(keep); }) || (ids && !ids.includes(s.id))) return [s];
    const N = Math.max(...s.loft.map(sec => sec.pts.length));
    const orient = Math.sign(signed(s.loft[0].pts));
    const secs = s.loft.map(sec => ({...sec, pts: cut(sec.pts, sec.w)})).filter(sec => sec.pts.length >= 3 && area(sec.pts) > 2000)
      .map(sec => ({...sec, pts: resample(signed(sec.pts) * orient < 0 ? [...sec.pts].reverse() : sec.pts, N)}));
    return secs.length >= 2 ? [{...s, loft: secs}] : [];
  });
}
/**
 * 半平面で切る：高さごとの断面（xy）を、axis（0 = x、1 = y）の座標が value（m）以上（dir = 1）か以下（dir = −1）の側だけ残す。
 * 断面の点の数は元の最大にそろえ、始点は y の最も大きい点。全部が外ならその形を外す
 */
function clipHalf(shapes, axis, value, dir) {
  const V = value * K.mm, keep = p => dir * (p[axis] - V) >= 0;
  const cut = pts => {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i], q = pts[(i + 1) % pts.length];
      if (keep(p)) out.push(p);
      if (keep(p) !== keep(q)) { const t = (V - p[axis]) / (q[axis] - p[axis]); out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]); }
    }
    return out;
  };
  const signed = pts => pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
  const resample = (pts, N) => {
    let s0 = 0; pts.forEach((p, i) => { if (p[1] > pts[s0][1]) s0 = i; });
    const P = [...pts.slice(s0), ...pts.slice(0, s0)], L = [0];
    for (let i = 1; i <= P.length; i++) L.push(L[i - 1] + Math.hypot(P[i % P.length][0] - P[i - 1][0], P[i % P.length][1] - P[i - 1][1]));
    return Array.from({length: N}, (_, k) => {
      const d = L[P.length] * k / N; let i = 0; while (L[i + 1] < d) i++;
      const t = (d - L[i]) / (L[i + 1] - L[i] || 1), a = P[i], b = P[(i + 1) % P.length];
      return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
    });
  };
  return shapes.flatMap(s => {
    if (!s.loft || s.loft.some(sec => sec.plane !== 'xy')) return [s];
    if (s.loft.every(sec => sec.pts.every(keep))) return [s];
    const N = Math.max(...s.loft.map(sec => sec.pts.length)), orient = Math.sign(signed(s.loft[0].pts));
    const secs = s.loft.map(sec => ({...sec, pts: cut(sec.pts)})).filter(sec => sec.pts.length >= 3 && Math.abs(signed(sec.pts)) > 2000)
      .map(sec => ({...sec, pts: resample(signed(sec.pts) * orient < 0 ? [...sec.pts].reverse() : sec.pts, N)}));
    return secs.length >= 2 ? [{...s, loft: secs}] : [];
  });
}
/**
 * 溝：高さ z0〜z1 の間で、脚の中心 xc から幅 ±w、y が yb より前（back なら後ろ）の所を空ける（折りたたむ膝リンクが入る溝）。
 * 形を 3 つ（外・内・溝の後ろ）に分けて作る。z0〜z1 の外はそのまま
 */
function frontChannel(shapes, xc, w, yb, z0, z1, back = false) {
  return shapes.flatMap(s => {
    if (!s.loft || s.loft.some(sec => sec.plane !== 'xy')) return [s];
    const [lo, hi] = zRange(s);
    if (hi <= z0 || lo >= z1) return [s];
    const below = lo < z0 ? truncate([s], z0, 'below') : [], above = hi > z1 ? truncate([s], z1, 'above') : [];
    let mid = [s]; if (lo < z0) mid = truncate(mid, z0, 'above'); if (hi > z1) mid = truncate(mid, z1, 'below');
    const pieces = [
      ...clipHalf(mid, 0, xc - w, -1).map(x => ({...x, id: x.id + '-ch1'})),
      ...clipHalf(mid, 0, xc + w, 1).map(x => ({...x, id: x.id + '-ch2'})),
      ...clipHalf(clipHalf(clipHalf(mid, 0, xc - w, 1), 0, xc + w, -1), 1, yb, back ? -1 : 1).map(x => ({...x, id: x.id + '-ch3'})),
    ];
    return [...below.map(x => ({...x, id: x.id + '-lo'})), ...pieces, ...above.map(x => ({...x, id: x.id + '-hi'}))];
  });
}
/** 軸受けの蓋：二又の耳の外側と内側。金の縁と灰の芯 */
const bearing = (id, J, sx, r) => [1, -1].flatMap(side => {
  const x0 = side * lugOut, x1 = x0 + side * .05, x2 = x1 + side * .03;
  const disc = (name, color, a, b, rr) => ({id: `${id}-${name}-${side > 0 ? 'out' : 'in'}`, color, ...prism(circle(J, rr, 32), Math.min(a, b), Math.max(a, b), sx)});
  return [disc('cap', gold, x0, x1, r), disc('hub', frame, x1, x2, r * .55)];
});
/** 二又の耳：軸 J の回りの半径 r の丸と、上へ zTop まで伸びる板 */
const lug = (id, J, r, zTop, sx) => {
  const pts = [...circle(J, r, 20, Math.PI, 2 * Math.PI), [J[0] + r, J[1]], [J[0] + r * .9, zTop], [J[0] - r * .9, zTop], [J[0] - r, J[1]]];
  return [{id: id + '-out', color: frame, ...prism(pts, lugIn, lugOut, sx)}, {id: id + '-in', color: frame, ...prism(pts, -lugOut, -lugIn, sx)}];
};
/** 膝リンク：前の軸と後ろの軸を結ぶ長円の芯、前を覆う白い膝頭、金の筋、下の軸受け */
const kneeLink = (P, Q, sx) => [
  {id: 'link-core', color: pearl, ...prism(capsule(P, Q, .24), -linkHalf, linkHalf, sx)},
  {id: 'kneecap', color: white, ...prism(capsule(P, Q, .31), -.16, .16, sx)},
  {id: 'kneecap-rim', color: gold, ...prism(capsule(P, Q, .325), -.05, .05, sx)},
  ...bearing('j2', Q, sx, .21),
];
/** 二又の膝リンク：前の軸（ももの二又の間に入る舌）から、後ろの軸の手前 .52 m までが芯。後ろの軸は両側の板（耳）で受け、すねの関節部（舌）を挟む */
const kneeLinkFork = (P, Q, sx) => {
  const d = Math.hypot(P[0] - Q[0], P[1] - Q[1]), u = [(P[0] - Q[0]) / d, (P[1] - Q[1]) / d];
  const at = r => [Q[0] + u[0] * r, Q[1] + u[1] * r];
  return [
    {id: 'link-core', color: pearl, ...prism(capsule(P, at(.52), .24), -linkHalf, linkHalf, sx)},
    {id: 'kneecap', color: white, ...prism(capsule(P, at(.59), .31), -.16, .16, sx)},
    {id: 'kneecap-rim', color: gold, ...prism(capsule(P, at(.60), .325), -.05, .05, sx)},
    {id: 'link-cheek-out', color: frame, ...prism(capsule(Q, at(.40), .24), lugIn, lugOut, sx)},
    {id: 'link-cheek-in', color: frame, ...prism(capsule(Q, at(.40), .24), -lugOut, -lugIn, sx)},
  ];
};
/** すねの上の端の関節部（軸 J の回りの丸） */
const knuckle = (J, sx) => ({id: 'knee-knuckle', color: frame, ...prism(circle(J, .27, 32), -linkHalf + .01, linkHalf - .01, sx)});

// ---------------------------------------------------------------- 案ごとの変更
const comp = id => structuredClone(base.components.find(c => c.id === id));
const out = {option, title: spec.title, components: [], joints: [], removeAllow: [], addAllow: [], poses: {}};
const [a1, a2] = spec.axes;

for (const [side, sx] of [['l', 1], ['r', -1]]) {
  const jp = side === 'l' ? '左' : '右';
  const thigh = comp('thigh-' + side), shin = comp('shin-' + side);
  out.removeAllow.push(['thigh-' + side, 'shin-' + side]);
  // もも：元の膝の飾りを外し、下の端を thighBottom で終える。上の軸を二又の耳と軸受けで両側から受ける
  thigh.shapes = thigh.shapes.map(s => s.id === 'thigh' ? K.lines('thigh', pearl, slimThigh, sx, 16) : s);
  thigh.shapes = truncate(thigh.shapes.filter(s => !/^knee-(front|back|side)-/.test(s.id)), thighBottom, 'above');
  thigh.shapes = thigh.shapes.flatMap(s => s.id === 'hamstring' ? truncate([s], hamstringBottom, 'above') : [s]);
  thigh.shapes.push(...lug('knee-lug', a1.at, .27, thighBottom + .30, sx), ...bearing('j1', a1.at, sx, .24));
  // すね：芯をふくらはぎの細い線で作り直し、ふくらはぎの板を calfTop で終える
  shin.shapes = shin.shapes.map(s => s.id === 'shin' ? K.lines('shin', pearl, slimCalf, sx, 16) : s);
  shin.shapes = shin.shapes.flatMap(s => s.id === 'calf' ? truncate([s], calfTop, 'below') : [s]);
  const lower = a2 ? a2.at : a1.at;
  shin.shapes = [...truncate(shin.shapes, lower[1] + .02, 'below'), knuckle(lower, sx)];
  const joint = (id, name, parent, child, axis, extra = {}) => ({id, name, type: 'revolute', parent, child,
    at: [sx * legX, axis.at[0], axis.at[1]], axis: 'x', limits: {angle: axis.range}, ...extra});

  if (a2) {
    out.components.push({id: 'knee-link-' + side, name: jp + 'の膝リンク', shapes: kneeLink(a1.at, a2.at, sx)});
    out.joints.push(joint('j-knee-' + side, `${jp}のひざ・${a1.role}の軸`, 'thigh-' + side, 'knee-link-' + side, a1));
    out.joints.push(joint('j-knee-flex-' + side, `${jp}のひざ・${a2.role}の軸`, 'knee-link-' + side, 'shin-' + side, a2,
      a2.coupled ? {coupling: {from: 'j-knee-' + side, ratio: 1, offset: 0}} : {}));
    // 軸の回りの許容：二又の膝（spec.kneeFork）は置かない（耳と舌のすき間 12 mm、蓋は耳の外。許容を外した検査で 0）。それ以外の案は元の 0.55 m
    if (!spec.kneeFork) out.addAllow.push({a: 'thigh-' + side, b: 'knee-link-' + side, joint: 'j-knee-' + side, radius: pinZone},
      {a: 'knee-link-' + side, b: 'shin-' + side, joint: 'j-knee-flex-' + side, radius: pinZone});
  } else {
    const L = {z: [8.70, 9.0, a1.at[1] - .08], w: [.30, .26, .23], F: [-.54, -.50, -.45], B: [.30, .20, .10], x: [legX, legX, legX]};
    shin.shapes.push({...K.plate('kneecap', white, L, 8.78, a1.at[1] - .12, K.leaf(-90, 34, 14), .005, .07, sx, 7), ruled: true},
      {...K.plate('kneecap-rim', gold, L, 8.76, a1.at[1] - .10, K.leaf(-90, 38, 17), -.004, .05, sx, 7), ruled: true});
    out.joints.push(joint('j-knee-' + side, jp + 'のひざ', 'thigh-' + side, 'shin-' + side, a1));
    out.addAllow.push({a: 'thigh-' + side, b: 'shin-' + side, joint: 'j-knee-' + side, radius: pinZone});
  }
  if (spec.kneeFork && a2) {
    // 膝リンクが折りたたまれて入る溝（すねの前・ももの前）と、膝リンクの屈曲の軸側を二又にする（許容を外した検査で、すね×膝リンク 436 mm・もも×膝リンク 292 mm）
    // 屈曲（すねが後ろへ回る）では、膝リンクはすねに対して後ろへ倒れる（130° でほぼ水平に後ろ）→ すねの上の端の後ろに溝
    // 収納（もも −140°）では、膝リンクはももに対して前へ回る → ももの下の端の前に溝
    const W = lugOut + .012;
    shin.shapes = frontChannel(shin.shapes, sx * legX, W, a2.at[0] - .55, a2.at[1] - .35, a2.at[1] + .10, true);
    thigh.shapes = frontChannel(thigh.shapes, sx * legX, W, a1.at[0] + .35, a1.at[1] - .30, a1.at[1] + .55);
    const link = out.components.find(c => c.id === 'knee-link-' + side);
    link.shapes = kneeLinkFork(a1.at, a2.at, sx).map(s => spec.look && /^link-cheek/.test(s.id) ? {...s, color: white} : s);
    shin.shapes.push(...bearing('j2', a2.at, sx, .21));   // 屈曲の軸の蓋はすね側に付ける（膝リンクの耳の外）
  }
  if (spec.hipCut) {
    // 股の装甲：もも（膝の直しの後）の hipCut より上。胴に固定し、もも・胴との境は股の許容に含める
    const fairing = {id: 'hip-fairing-' + side, name: jp + 'の股の装甲', shapes: truncate(structuredClone(thigh.shapes), spec.hipCut, 'above')};
    if (spec.fairingClip) fairing.shapes = clipInner(fairing.shapes, spec.fairingClip, sx, spec.clipIds);
    thigh.shapes = truncate(thigh.shapes, spec.hipCut - (spec.hipGap ?? 0), 'below');   // 股の装甲との間に隙間（股の軸と装甲の軸がずれているので、継ぎ目で重なる）
    out.components.push(fairing);
    // 上の端（z 18.0 m）の 2 軸で腰から下げる（草摺のように）。人の形の姿勢では股の曲げの ratio 倍・開きと同じだけ振る（build の integrate）。飛ぶ形と元の形態は 0
    out.joints.push({id: 'j-hip-fairing-' + side, name: jp + 'の股の装甲', type: 'universal', parent: 'torso', child: fairing.id,
      at: [sx * legX, -.30, 18.0], limits: {angle: [-100, 60], angle2: [-45, 45]}});
    // 胴とは固定で重なる（静的。胴×ももの許容と同じく Phase 2 で見直す）。ももとは股の軸の回り 1.2 m の球だけ許す
    // 許容は置かない（内側を切り、継ぎ目に隙間を設けたので、胴とも ももとも重ならない。許容を外した検査で確かめる）
    out.fairing = {ratio: .9};
  }
  if (spec.look) lookHip({K, truncate, clipInner, shin, foot: option === 'H' ? comp('foot-' + side) : null, option, side, sx, jp, thigh, thighLine: slimThigh, out, color: {pearl, white, gold, frame}});
  out.components.push(thigh, shin);
}
if (spec.look) lookTorso({K, option, torso: comp('torso'), out, color: {pearl, white, gold, frame}, prism, circle});

// 形態の値（元の 21 の姿勢を残す）。膝の値は案ごとに読み替える：
//   A：そのまま。B：収納は前の軸、後ろの軸は 0。C：前の軸に元の値の半分（後ろの軸が同じだけ回る）。
//   D：元の負の値（収納の向き）は 0。飛ぶ形だけ脚を後ろへたたむ（flight）。
if (option === 'B' || option === 'E' || spec.look) out.poses = {all: {'j-knee-flex-l': 0, 'j-knee-flex-r': 0, ...(spec.hipCut ? {'j-hip-fairing-l': [0, 0], 'j-hip-fairing-r': [0, 0]} : {})}};
if (option === 'C') out.poses = {scaleKnee: .5};
if (option === 'D') out.poses = {clampKnee: 0, flight: {'j-knee-l': 135, 'j-knee-r': 135, 'j-hip-l': [0, -6, -40], 'j-hip-r': [0, 6, -40]}};

// K04（推奨案 B だけ）：股・膝・足首・足を 1 つの脚として組む。
//   足首：元は固定（0〜0°）。背屈 35°・底屈 50° のピッチと、左右 20° のロールの 2 軸（universal）にする。
//   許容：股（胴×もも）と足首（すね×足）は元のまま組ごとの許容（球にすると元の形で通らない。Phase 2 で見直す）。
//   姿勢（ID と名前は依頼の H-00〜H-12 の表に合わせる。H-00〜H-12 の 13 姿勢）：体の傾き lean・股・膝・足首の角度（°）。足が地面に着く高さは組立を書くときに網から求める。
//   H-00 以外は翼を扇に開き（決めのポーズ（扇）の翼）、尾を後ろへ 35° 上げる（尾羽とももの干渉はまだ残る。尾の機構は Phase 3）（股を曲げたももが翼と尾に入らないように）。
//   足の向きの和（体 + 股 + 膝 + 足首 = 足のピッチ）が 0 なら足の裏が平ら。heel はかかとを上げる角度。
if (option === 'B' || option === 'E') {
  out.integrated = {
    ankle: {pitch: [-35, 50], roll: [-20, 20]},
    poses: [
      {id: 'H-00', name: 'H-00 人型自然直立', lean: 0, l: {hip: 0, knee: 0, flex: 0}, r: {hip: 0, knee: 0, flex: 0}},
      {wings: '決めのポーズ（扇）', tail: -35, id: 'H-01', name: 'H-01 軽い膝屈曲（膝 30°）', lean: 3, l: {hip: -20, flex: 30}, r: {hip: -20, flex: 30}},
      {wings: '決めのポーズ（扇）', tail: -35, id: 'H-02', name: 'H-02 歩行開始（左で支え、右を振り出す）', lean: 4, l: {hip: -12, flex: 18}, r: {hip: -38, flex: 62, foot: 22}},
      {wings: '決めのポーズ（扇）', tail: -35, id: 'H-03', name: 'H-03 片脚支持（左で立ち、右の膝を上げる）', lean: 2, l: {hip: -5, flex: 10}, r: {hip: -60, flex: 90, foot: 20}},
      {wings: '決めのポーズ（扇）', tail: -35, id: 'H-04', name: 'H-04 着地直前（両脚を前に、つま先を下げる）', lean: 3, l: {hip: -30, flex: 25, foot: 15}, r: {hip: -30, flex: 25, foot: 15}},
      {wings: '決めのポーズ（扇）', tail: -35, id: 'H-05', name: 'H-05 片脚初回接地（左、膝 75°）', lean: 2, l: {hip: -45, flex: 75}, r: {hip: -75, flex: 105, foot: 35, abd: 6}},
      {wings: '決めのポーズ（扇）', tail: -35, id: 'H-06', name: 'H-06 両脚接地（膝 60°）', lean: 5, l: {hip: -40, flex: 60}, r: {hip: -40, flex: 60}},
      {wings: '決めのポーズ（扇）', tail: -35, id: 'H-07', name: 'H-07 最大衝撃吸収（膝 110°）', lean: 20, l: {hip: -98, flex: 110, heel: 6}, r: {hip: -98, flex: 110, heel: 6}},
      {wings: '決めのポーズ（扇）', tail: -35, id: 'H-08', name: 'H-08 片膝着地（右の膝を地面に）', lean: 0, l: {hip: -85, flex: 90}, r: {hip: 10, flex: 95, ankle: 40, reach: {ids: ['shin'], range: [-10, 40]}}},
      {wings: '決めのポーズ（扇）', tail: -35, id: 'H-09', name: 'H-09 起立途中（膝 90°）', lean: 20, l: {hip: -80, flex: 90, heel: 3}, r: {hip: -80, flex: 90, heel: 3}},
      {wings: '決めのポーズ（扇）', tail: -35, id: 'H-10', name: 'H-10 守護者（脚を開いて構える）', lean: 0, l: {hip: -15, flex: 25, abd: -20}, r: {hip: -15, flex: 25, abd: -20}},
      {wings: '決めのポーズ（扇）', tail: -35, id: 'H-11', name: 'H-11 戦闘準備（左を前に踏み出す）', lean: 8, l: {hip: -52, flex: 72, abd: -6}, r: {hip: 20, flex: 6, heel: 55, abd: 4, reach: true}},
      {wings: '決めのポーズ（扇）', tail: -35, id: 'H-12', name: 'H-12 白鳥の騎士（左を前に、右を伸ばす）', lean: 2, l: {hip: -40, flex: 50, abd: -4}, r: {hip: 20, flex: 0, heel: 30, abd: 4, reach: true}},
    ],
  };
}

// 案 E：股の装甲が股と一緒に振れるので、尾は下げたまま（0°）にする。後ろへ伸ばす脚（H-11・H-12）は膝を 25° 曲げて、ももを尾羽から離す
if (option === 'E') {
  for (const P of out.integrated.poses) {
    if (P.tail != null) P.tail = 0;
    for (const s of ['l', 'r']) {
      // 後ろへ引く脚：股は 0°（後ろへ振らない）で 10° 外へ開き、尾羽の扇の外を通す。足が地面に着く膝の屈曲を探す
      if (P[s].reach === true) Object.assign(P[s], {hip: 0, abd: -10, reach: {key: 'flex', range: [0, 130]}});
      // 小さく曲げる両脚（H-01）は装甲を股の 0.3 倍（0.9 倍ではももの付け根と 265 mm 当たる。スイープで確かめた値）
      if (P.id === 'H-01') P[s].fairing = .3 * P[s].hip;
    }
  }
  out.fairing.roll = 1;
  out.toeContact = true;
  // 足首の背屈を −35° から −55° に広げ（OEP の検査で、足裏を着けたまま沈めるのが膝 約 88° で止まっていた）、H-07 は前傾を 20° から 8° にして、足裏を着けたまま膝 110° まで沈める
  out.integrated.ankle.pitch = [-55, 50];
  for (const P of out.integrated.poses) if (P.id === 'H-07') { P.lean = 8; for (const s of ['l', 'r']) delete P[s].heel; }   // 立つ足の 4 本の指を曲げて地面に着ける（OEP の検査で、中央の指先しか着いていなかった）
  out.fairing.forms = {'f-16': {pitch: -5, roll: -1}};   // 決めのポーズ：スイープで 0 になった値（ピッチ −5°、開きと逆向きのロール）
}
// 案 H（Ryo 2026-12-27 に外観を選んだ案）：股の軸が z 16.6 m なので、もも（股〜膝）が約 7 m、すね（膝〜足首）が約 7 m で、人に近い比になる。
//   両足・片足で立つ姿勢は、前傾 lean と膝 flex を決め、股の角度を「重心（一様な密度とみなした仮の値）が足の中央の上に来る」ように build が探す（balance）。
//   片足で立つ姿勢（balance: 'l'）は、支える脚を内へ寄せ（股の開き）、足首のロールで足裏を平らに保って、重心を足の上へ運ぶ。
if (option === 'H') {
  const W = {wings: '決めのポーズ（扇）', tail: 0};
  out.toeContact = true;
  out.integrated = {ankle: {pitch: [-55, 50], roll: [-20, 20]}, poses: [
    {id: 'H-00', name: 'H-00 人型自然直立', lean: 0, l: {hip: 0, knee: 0, flex: 0}, r: {hip: 0, knee: 0, flex: 0}},
    {...W, id: 'H-01', name: 'H-01 軽い膝屈曲（膝 30°）', balance: 'both', lean: 3, l: {hip: -20, flex: 30}, r: {hip: -20, flex: 30}},
    {...W, id: 'H-02', name: 'H-02 歩行開始（左で支え、右を振り出す）', balance: 'l', lean: 4, l: {hip: -12, flex: 18}, r: {hip: -38, flex: 62, foot: 22}},
    {...W, id: 'H-03', name: 'H-03 片脚支持（左で立ち、右の膝を上げる）', balance: 'l', lean: 2, l: {hip: -5, flex: 10}, r: {hip: -60, flex: 90, foot: 20}},
    {...W, id: 'H-04', name: 'H-04 着地直前（両脚を前に、つま先を下げる）', lean: 3, l: {hip: -30, flex: 25, foot: 15}, r: {hip: -30, flex: 25, foot: 15}},
    {...W, id: 'H-05', name: 'H-05 片脚初回接地（左、膝 75°）', balance: 'l', lean: 6, l: {hip: -45, flex: 75}, r: {hip: -75, flex: 105, foot: 35, abd: 6}},
    {...W, id: 'H-06', name: 'H-06 両脚接地（膝 60°）', balance: 'both', lean: 5, l: {hip: -40, flex: 60}, r: {hip: -40, flex: 60}},
    {...W, id: 'H-07', name: 'H-07 最大衝撃吸収（膝 110°）', balance: 'both', lean: 16, l: {hip: -80, flex: 110}, r: {hip: -80, flex: 110}},
    {...W, id: 'H-08', name: 'H-08 片膝着地（右の膝を地面に）', lean: 15, l: {hip: -90, flex: 126, reach: {range: [-100, -60], otherIds: ['shin', 'knee-link', 'toe-0', 'toe-1', 'toe-2']}}, r: {hip: -17, flex: 94, kneel: true}},
    {...W, id: 'H-09', name: 'H-09 起立途中（膝 90°）', balance: 'both', lean: 12, l: {hip: -65, flex: 90}, r: {hip: -65, flex: 90}},
    {...W, id: 'H-10', name: 'H-10 守護者（脚を開いて構える）', balance: 'both', lean: 0, l: {hip: -15, flex: 25, abd: -10, roll: true}, r: {hip: -15, flex: 25, abd: -10, roll: true}},
    {...W, id: 'H-11', name: 'H-11 戦闘準備（左を前に踏み出す）', lean: 8, l: {hip: -45, flex: 55, abd: -6, roll: true}, r: {hip: 12, flex: 10, heel: 30, abd: -6, reach: {key: 'flex', range: [0, 90]}}},
    {...W, id: 'H-12', name: 'H-12 白鳥の騎士（左を前に、右を伸ばす）', lean: 2, l: {hip: -32, flex: 40, abd: -4, roll: true}, r: {hip: 12, flex: 0, heel: 25, abd: -4, reach: {key: 'flex', range: [0, 90]}}},
  ]};
}
if (/^H2P?$/.test(request)) { mech({K, out, base, truncate, a1, a2, brace: request === 'H2P'}); out.option = request; out.mech = {pivot: PIVOT, range: RANGE, flight: FLIGHT, lockStroke: LOCK.stroke}; }
writeFileSync(`.paobub/cad/shiraha-r2-${request}.model.json`, JSON.stringify(out));
console.log(`.paobub/cad/shiraha-r2-${request}.model.json`, out.components.map(c => c.id).join(' '));
