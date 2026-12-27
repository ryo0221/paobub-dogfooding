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

export function lookHip({K, option, side, sx, jp, thigh, thighLine: L, out, color: {pearl, white, gold}}) {
  out.hipPivot = hipPivot;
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
  const T = {z: [15.10, 15.32, 15.85, 16.7, 18.1, 19.5, 20.98], w: [.16, .38, .64, .91, 1.26, .86, 1.21],
    F: [-.62, -.90, -1.28, -1.64, -1.93, -1.20, -1.40], B: [.40, .58, .74, .83, .69, .64, .96]};
  // 飛ぶ形で見える腹の線を変えないように、上の半分（z 16.7 m より上）は元と同じ値
  torso.shapes = torso.shapes.filter(s => !/^hip-support/.test(s.id)).flatMap(s => {
    if (s.id === 'lower-body-shell') return [K.lines('lower-body-shell', pearl, T, 1, 11),
      K.lz('tail-root-keel', pearl, [[13.55, .50, .12, .10], [13.95, .50, .22, .17], [14.6, .46, .28, .22], [15.4, .42, .36, .26], [16.4, .40, .46, .30]]
        .map(([z, y, a, b]) => ({z, x: 0, y, a, b, n: 2.4})))];
    if (option === 'H' && /^hip-shell/.test(s.id)) return [];
    return [s];
  });
  for (const sx of [1, -1]) {
    torso.shapes.push({id: 'hip-shaft-' + sx, color: frame, ...prism(circle([hipPivot[1], hipPivot[2]], .30, 28), -.75, -.05, sx)});
    if (option === 'H') {
      // 骨盤側の逃げ：腰の前の板を、ももの付け根に沿って斜めに切り上げた形にする（ももが前へ上がる所を空ける）
      torso.shapes.push(...edged(K, 'iliac-' + (sx > 0 ? 1 : -1), white, gold, T, 16.55, 18.75, t => K.leaf(K.lerp(-72, -28, t), 15, 2)(t), .03, .08, sx, 2));
    }
  }
  out.components.push(torso);
}
