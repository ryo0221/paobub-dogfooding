// 股まわりの外観比較（F・G・H）。機構の詳細設計の前の、見た目を比べるための形。干渉の検査はまだ
//   3 案とも：股の軸を z 13.2 m から見た目の股の付け根 z 16.6 m へ上げ、腰の殻の下の端（z 13.05 m まで垂れていた所）を
//   z 15.1 m の丸い股にする。尾の付け根は後ろの細い部品で残す。立った形と飛ぶ形では股の角度が 0 なので、ももの線は B と同じ
export const hipPivot = [1.05, -.40, 16.6];
const armorPivot = [1.05, -.38, 17.05];
const sweep = (K, c0, c1, half, end) => t => K.leaf(K.lerp(c0, c1, t), half, end)(t);

/** 縁取りのある板（金の縁の上に白い板） */
const edged = (K, id, color, rim, L, z0, z1, range, lift, thick, sx, border = 2.2, rimThick = thick * .7, step = .035) => [
  {...K.plate(id + '-rim', rim, L, z0 - .04, z1 + .04, t => { const [a, b] = range(t); return [a - border, b + border]; }, lift, rimThick, sx, 9), ruled: true},
  {...K.plate(id, color, L, z0, z1, range, lift + step, thick, sx, 9), ruled: true},
];

// ---- 案 H の合わせ目（機構の詳細設計）
// ももの内側の面：股の軸より下は x 0.78 m、上は外へ 11°（脚を 10° 開いたときに上の端が内へ入る分）。z 14.2 m より下は元の形
const thighInner = z => z > 16.6 ? .78 + .20 * (z - 16.6) : z > 15.4 ? .78 : .50 + .28 * Math.max(0, z - 14.2) / 1.2;
// ももの上の端は、股の軸を中心にした半径 1.36 m の円に沿わせる（曲げても上の端の高さが変わらない）。骨盤はその外 0.08 m から上
const thighR = 1.36, thighPlates = 17.60;
const ankleAt = [1.24, -.30, 1.65];
/** 高さごとの円で作る球（下の端・上の端は小さい円） */
const ball = (K, id, color, [x, y, z], r, sx, z0 = -.97, z1 = .97) => ({id, color, loft: Array.from({length: 11}, (_, i) => {
  const h = K.lerp(z0, z1, i / 10), q = r * Math.sqrt(1 - h * h);
  let pts = Array.from({length: 24}, (_, k) => [(x + q * Math.cos(2 * Math.PI * k / 24)) * sx * K.mm, (y + q * Math.sin(2 * Math.PI * k / 24)) * K.mm]);
  if (sx < 0) pts = pts.reverse();
  return {plane: 'xy', w: (z + r * h) * K.mm, pts}; })});
/** 高さ z の断面（隣の 2 つの断面から） */
const sectionAt = (K, secs, z) => { const w = z * K.mm; let i = 0; while (i < secs.length - 2 && secs[i + 1].w < w) i++; const a = secs[i], b = secs[i + 1], t = (w - a.w) / (b.w - a.w);
  return {...a, w, pts: a.pts.map((p, k) => [0, 1].map(d => K.lerp(p[d], b.pts[k][d], t)))}; };
/** ももの芯の上の端を、股の軸（x 軸まわり）を中心にした円に沿わせる */
const roundTop = (K, s) => { const [, y0, z0] = hipPivot, low = s.loft.filter(q => q.w <= z0 * K.mm);
  return {...s, loft: [...low, ...[16.95, 17.25, 17.50, 17.68, 17.80, 17.88, 17.93].map(z => { const q = sectionAt(K, s.loft, z), a = Math.sqrt(thighR ** 2 - (z - z0) ** 2);
    const Y = q.pts.map(p => p[1]), lo = Math.min(...Y), hi = Math.max(...Y), lo2 = Math.max(lo, (y0 - a) * K.mm), hi2 = Math.min(hi, (y0 + a) * K.mm);
    return {...q, pts: q.pts.map(([x, y]) => [x, K.lerp(lo2, hi2, (y - lo) / (hi - lo))])}; })]}; };

/** 深い曲げ（股 -91°、片膝着地）で腰骨の板に当たらないように、ももの前の面を股の軸の下で最大 0.17 m だけなだらかに引く */
const smooth = t => { const u = Math.min(1, Math.max(0, t)); return u * u * (3 - 2 * u); };
const slimFront = s => !s.loft ? s : {...s, loft: s.loft.map(q => { const z = q.w / 1000, d = 175 * Math.max(0, 1 - ((z - 15.65) / 1.7) ** 2) ** 2;
  return {...q, pts: q.pts.map(([x, y]) => [x, y + d * smooth((-650 - y) / 900)])}; })};

function hipH({K, truncate, clipInner, thigh, shin, foot, sx, out, frame, gold, pearl}) {
  thigh.shapes = clipInner(thigh.shapes.filter(s => s.id !== 'thigh-guard-rim'), thighInner, sx).map(slimFront).flatMap(s => s.id === 'thigh-hi' ? [roundTop(K, s)] : truncate([s], thighPlates, 'below'));
  // 足首：すねと足の間を空け、すねの球を足の受けに入れる（元は、すねの芯と足の芯が 114〜135 mm 重なっていた）
  shin.shapes = [...truncate(shin.shapes, 2.02, 'above'), ball(K, 'ankle-ball', pearl, ankleAt, .27, sx),
    {id: 'ankle-neck', color: pearl, loft: [[1.72, .20], [1.90, .20], [2.08, .22]].map(([z, r]) => K.lz('n', frame, [{z, x: sx * ankleAt[0], y: ankleAt[1], a: r, b: r}, {z: z + .01, x: sx * ankleAt[0], y: ankleAt[1], a: r, b: r}]).loft[0])}];
  foot.shapes = truncate(foot.shapes, 1.54, 'below');
  out.components.push(foot);
  // 許容は組全体にせず、軸の球の中だけにする（意図した接触：股の軸と受け、足首の球と受け）
  const side = sx > 0 ? 'l' : 'r';
  out.removeAllow.push(['torso', 'thigh-' + side], ['shin-' + side, 'foot-' + side]);
  out.addAllow.push({a: 'torso', b: 'thigh-' + side, joint: 'j-hip-' + side, radius: .50}, {a: 'shin-' + side, b: 'foot-' + side, joint: 'j-foot-' + side, radius: .30});
}

export function lookHip({K, truncate, clipInner, shin, foot, option, side, sx, jp, thigh, thighLine: L, out, color: {pearl, white, gold, frame}}) {
  out.hipPivot = hipPivot;
  if (option === 'H') hipH({K, truncate, clipInner, thigh, shin, foot, sx, out, frame, gold, pearl});
  const add = (id, name, shapes) => {
    out.components.push({id: `${id}-${side}`, name: jp + name, shapes});
    out.joints.push({id: `j-${id}-${side}`, name: jp + name, type: 'revolute', parent: 'torso', child: `${id}-${side}`,
      at: [sx * armorPivot[0], armorPivot[1], armorPivot[2]], axis: 'x', limits: {angle: [-110, 60]}});
    (out.look ??= []).push(`j-${id}`);
  };
  if (option === 'F') {
    // 前と後ろの 2 枚。前の板は股に少しだけ追い、後ろの板はほぼ腰に残る。どちらも腰の横に沿い、前へは突き出さない
    thigh.shapes = thigh.shapes.filter(s => !/^thigh-guard/.test(s.id));
    add('side-rear', 'のサイドアーマー（後ろ）', edged(K, 'side-rear', pearl, gold, L, 14.55, 18.30, sweep(K, 40, 30, 27, 3), .05, .08, sx));
    add('side-front', 'のサイドアーマー（前）', edged(K, 'side-front', white, gold, L, 13.95, 18.38, sweep(K, -26, -14, 33, 3), .13, .09, sx));
  }
  if (option === 'G') {
    // 長い羽 4 枚を後ろから前へ重ね、股を曲げると扇のようにずれて開く。上の短い羽 2 枚は腰に付く
    thigh.shapes = thigh.shapes.filter(s => !/^thigh-guard/.test(s.id));
    const feather = (c, half) => K.leaf(c, half, 3);
    for (let i = 0; i < 4; i++) {
      const c = 44 - 33 * i, tip = [14.75, 14.45, 14.05, 14.35][i], color = i % 2 ? pearl : white;
      add('plume-' + i, `の羽の装甲 ${i + 1}`, edged(K, 'plume', color, gold, L, tip, 18.10, feather(c, 19.3), .05 + .10 * i, .055, sx, 1.8, .056, .055));
    }
    add('covert', 'の羽の装甲（上の短い羽）', [22, -26].flatMap((c, i) =>
      edged(K, 'covert-' + i, i % 2 ? pearl : white, gold, L, 16.55, 18.36, K.leaf(c, 19, 3), .42 + .10 * i, .07, sx, 2, .065, .05)));
  }
}

export function lookTorso({K, option, torso, out, color: {pearl, white, gold, frame}, prism, circle}) {
  const wide = {z: [15.10, 15.32, 15.85, 16.7, 18.1, 19.5, 20.98], w: [.16, .38, .64, .91, 1.26, .86, 1.21],
    F: [-.62, -.90, -1.28, -1.64, -1.93, -1.20, -1.40], B: [.40, .58, .74, .83, .69, .64, .96]};   // 絞る前の腰の線（腰骨の板が沿う面）
  const T = {z: [15.10, 15.32, 15.85, 16.7, 18.1, 19.5, 20.98], w: [.16, .38, .64, .91, 1.26, .86, 1.21],
    F: [-.62, -.90, -1.28, -1.64, -1.93, -1.20, -1.40], B: [.40, .58, .74, .83, .69, .64, .96]};
  // 案 H の骨盤の逃げ：ももが回る範囲（z 18.05 m まで）は半幅 0.72 m 以下に絞り、その上で腰骨のように張り出す
  if (option === 'H') { T.z = [15.10, 15.32, 15.85, 16.7, 17.6, 18.02, 18.16, 18.40, 18.75, 19.5, 20.98]; T.w = [.16, .38, .56, .72, .72, .78, 1.10, 1.25, 1.12, .86, 1.21];
    T.F = [-.62, -.90, -1.28, -1.64, -1.86, -1.93, -1.92, -1.80, -1.56, -1.20, -1.40]; T.B = [.40, .58, .74, .83, .76, .70, .68, .67, .65, .64, .96]; }
  // 飛ぶ形で見える腹の線を変えないように、上の半分（z 16.7 m より上）は元と同じ値
  torso.shapes = torso.shapes.filter(s => !/^hip-support/.test(s.id)).flatMap(s => {
    if (s.id === 'lower-body-shell') return [K.lines('lower-body-shell', pearl, T, 1, option === 'H' ? 22 : 11),
      K.lz('tail-root-keel', pearl, [[13.55, .50, .12, .10], [13.95, .50, .22, .17], [14.6, .46, .28, .22], [15.4, .42, .36, .26], [16.4, .40, .46, .30]]
        .map(([z, y, a, b]) => ({z, x: 0, y, a, b, n: 2.4})))];
    if (option === 'H' && /^hip-shell/.test(s.id)) return [];
    return [s];
  });
  for (const sx of [1, -1]) {
    const round = (id, color, r, x0, x1) => torso.shapes.push({id: id + sx, color, ...prism(circle([hipPivot[1], hipPivot[2]], r, 36), x0, x1, sx)});   // x は股の軸の中心（脚の中心の線 1.16 m）から
    round('hip-shaft-', option === 'H' ? pearl : frame, .30, -.75, -.05);
    // 案 H：骨盤側の丸い座。股の軸と同じ中心の円板なので、曲げても ももに当たらない。正面の骨盤とももの間のすき間をふさぐ
    if (option === 'H') { round('hip-boss-', pearl, .80, -.85, -.53); round('hip-boss-trim-', gold, .56, -.53, -.50); round('hip-boss-cap-', pearl, .42, -.50, -.47); }
    if (option === 'H') {
      // 骨盤側の逃げ：腰の前の板を、ももの付け根に沿って斜めに切り上げた形にする（ももが前へ上がる所を空ける）
      // 板の外側の端（高さ z と角度）は、ももが回る円（半径 reliefR = 1.45 m）の外にある所まで。値は腰の線 wide の上で円と交わる角度から 2° 余裕を取ったもの
      const E = [[17.22, -72], [17.58, -54], [17.78, -47], [17.97, -26], [18.12, -13], [18.5, -11], [18.75, -20], [18.95, -36]], z0 = 17.22, z1 = 18.95;
      const end = z => { let i = 0; while (i < E.length - 2 && E[i + 1][0] < z) i++; const [a, b] = [E[i], E[i + 1]]; return K.lerp(a[1], b[1], (z - a[0]) / (b[0] - a[0])); };
      torso.shapes.push(...edged(K, 'iliac-' + (sx > 0 ? 1 : -1), white, gold, wide, z0, z1, t => { const b = end(K.lerp(z0, z1, t)); return [K.lerp(-82, -52, t), b]; }, .035, .08, sx, 2.4));
    }
  }
  out.components.push(torso);
}
