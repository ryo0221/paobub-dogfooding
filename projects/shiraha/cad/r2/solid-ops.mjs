// 部品の文書に、球・円柱・箱と集合演算（削る・足す・共通部分）を足す。runner の partDoc は角柱で削ることしかできないため。
//   形 s.ops = [{op: 'cut' | 'union' | 'common', with: 立体}, …] を順にかける。s.solid = 立体 なら、それ自身を形にする
//   {tube: [{at, dir, r}, …], ruled}（向きの違う円をつないだ管。円錐は 2 枚と ruled）
//   立体（m、部品の座標）：{sphere: r, at, axis（極の向き。核の許容差を避けるとき）}・{cylinder: r, from, to}・{box: [lo, hi]}・{shape: 形（loft・角柱）}・{base: 立体, ops: […]}
const deg90 = Math.SQRT1_2, mm = v => ({literalMm: Math.round(v * 1e6) / 1e3}), pos = p => p.map(mm);
/** z 軸を u に向ける回転（xyzw） */
const zTo = u => { const n = Math.hypot(...u), [x, y, z] = u.map(v => v / n); if (z < -.999999) return [1, 0, 0, 0]; const q = [-y, x, 0, 1 + z], m = Math.hypot(...q); return q.map(v => v / m); };

/** z 軸を u に、x 軸を e × u に向ける回転（xyzw）。管の断面の継ぎ目をそろえ、ロフトがねじれないようにする */
const frame = (u, e) => { const N = v => { const m = Math.hypot(...v); return v.map(q => q / m); }, X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const z = N(u), x = N(X(e, z)), y = X(z, x), t = x[0] + y[1] + z[2];   // 列 x, y, z の行列
  const q = t > 0 ? [y[2] - z[1], z[0] - x[2], x[1] - y[0], 1 + t] : x[0] >= y[1] && x[0] >= z[2] ? [1 + x[0] - y[1] - z[2], x[1] + y[0], z[0] + x[2], y[2] - z[1]]
    : y[1] >= z[2] ? [x[1] + y[0], 1 + y[1] - x[0] - z[2], y[2] + z[1], z[0] - x[2]] : [z[0] + x[2], y[2] + z[1], 1 + z[2] - x[0] - y[1], x[1] - y[0]];
  return N(q); };

export function mechDoc(partDoc, shapes, kernel) {
  const leaves = [], extra = [], sketches = [], final = new Map(); let n = 0;
  const leafFeature = s => ('loft' in s ? `${s.id}-loft` : 'box' in s ? `${s.id}-box` : `${s.id}-extrude`);
  const solid = (v, id) => {
    if (v.shape) { const s = {color: '#4d535c', ...v.shape, id: `${id}-t${n++}`}; leaves.push(s); return leafFeature(s); }
    if (v.base) return apply(solid(v.base, id), v.ops, id);
    const f = {id: `${id}-t${n++}`, inputFeatureIds: []};
    if (v.sphere) Object.assign(f, {type: 'sphere', args: {radius: mm(v.sphere), origin: pos(v.at), orientation: v.axis ? zTo(v.axis) : [0, 0, 0, 1]}});
    else if (v.cylinder) { const d = v.to.map((x, i) => x - v.from[i]); Object.assign(f, {type: 'cylinder', args: {radius: mm(v.cylinder), height: mm(Math.hypot(...d)), origin: pos(v.from), orientation: zTo(d)}}); }
    else if (v.box) { const [a, b] = v.box; Object.assign(f, {type: 'box', args: {size: pos(b.map((x, i) => x - a[i])), origin: pos(a), orientation: [0, 0, 0, 1]}}); }
    else if (v.tube) { const e = [0, 1, 2].map(k => Math.max(...v.tube.map(q => Math.abs(q.dir[k])))), ref = [0, 1, 2].map(k => +(k === e.indexOf(Math.min(...e))));
      v.tube.forEach((q, i) => sketches.push({id: `${f.id}-s${i}`, name: `${f.id} ${i + 1}`, plane: {origin: pos(q.at), orientation: frame(q.dir, ref)},
        entities: [{type: 'point', id: 'o'}, {type: 'circle', id: 'c', center: 'o'}], constraints: [], solved: {o: [0, 0], c: [Math.round(q.r * 1e6) / 1e3, 0]}}));
      Object.assign(f, {type: 'loft', args: {sections: v.tube.map((_, i) => ({sketchId: `${f.id}-s${i}`, region: {outer: ['c'], holes: []}})), ruled: v.ruled ?? false}}); }
    else throw new Error('立体の書き方が違います：' + JSON.stringify(v).slice(0, 100));
    f.name = f.id; extra.push(f); return f.id;
  };
  const apply = (input, ops, id) => { for (const o of ops) { const t = solid(o.with, id), fid = `${id}-b${n++}`;
    extra.push({id: fid, name: fid, type: 'boolean', inputFeatureIds: [input, t], args: {mode: o.op}}); input = fid; } return input; };
  for (const s of shapes) {
    if (s.solid) { final.set(s.id, {color: s.color, from: solid(s.ops?.length ? {base: s.solid, ops: s.ops} : s.solid, s.id)}); continue; }
    const {ops, ...leaf} = s; leaves.push(leaf);
    if (ops?.length) final.set(s.id, {color: s.color, from: apply(leaf.cuts?.length ? `${s.id}-cut${leaf.cuts.length - 1}` : leafFeature(leaf), ops, s.id)});
  }
  const {doc, bounds} = partDoc(leaves, kernel);
  if (!final.size) return {doc, bounds};
  const keep = new Set(shapes.filter(s => !s.solid).map(s => s.id));
  const place = new Set(doc.bodies.map(b => b.resultFeatureId));
  const placements = doc.features.filter(f => place.has(f.id));
  const model = doc.features.filter(f => !place.has(f.id));
  const bodies = [], after = [], template = placements[0];
  for (const s of shapes) {
    const f = final.get(s.id); let b = doc.bodies.find(x => x.id === s.id), p = placements.find(x => x.id === `${s.id}-placement`);
    if (!keep.has(s.id)) { b = {...structuredClone(doc.bodies[0]), id: s.id, name: s.id, resultFeatureId: `${s.id}-placement`, appearance: {color: s.color, opacity: 1}}; p = {...structuredClone(template), id: `${s.id}-placement`, name: `${s.id} placement`}; }
    if (f) { p = {...p, inputFeatureIds: [f.from]}; }
    bodies.push(b); after.push(p);
  }
  return {doc: {...doc, sketches: [...doc.sketches, ...sketches], features: [...model, ...extra, ...after], bodies}, bounds};
}
