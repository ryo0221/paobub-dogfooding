// 白羽 改訂版（r2）の組立を書く。PaoBub の tsx で実行する（projects/shiraha で）：
//   npx tsx cad/r2/shiraha-r2.build.mjs <PaoBub のルート> <案>
// 元の組立 cad/shiraha.cad.json と部品 cad/shiraha/ は読むだけで、書き換えない。
// 変更した部品と新しい部品は PaoBub の cad_build と同じ部品の作り方（runner の partDoc）で cad/r2/<案>/ に書き、
// 組立は元の組立を写して、部品・関節・干渉の許容・形態だけを差し替えた cad/r2/shiraha-r2-<案>.cad.json に書く。
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const [runner, request] = process.argv.slice(2), option = request === 'H2' ? 'H' : request;   // H2 = H 案に関節の機構を入れた版。形態と姿勢の作り方は H と同じ
if (!runner || !option) throw new Error('PaoBub のルートと案（A・B・C・D）を指定してください');
const packages = createRequire(resolve(runner, 'package.json'));
const load = path => import(pathToFileURL(path).href);
const {assertCad, cadContentHash, solveJoints, parameterValues} = await load(packages.resolve('@editor-platform/cad-core'));
const {partDoc} = await load(resolve(runner, 'packages/runner/src/cad/kit.ts'));
const {mechDoc} = await import('./solid-ops.mjs');
const read = path => JSON.parse(readFileSync(path, 'utf8'));
const write = (path, value) => writeFileSync(path, JSON.stringify(value, null, 1) + '\n');

const asm = read('cad/shiraha.cad.json');
const spec = read(`.paobub/cad/shiraha-r2-${request}.model.json`);
const baseSpec = read('.paobub/cad/shiraha.model.json');
const kernel = asm.kernelProfile;

// 元の生成と部品の作り方が今の部品と同じ文書になることを先に確かめる（ずれていれば差分が比べられない）
for (const id of ['thigh-l', 'shin-r']) {
  const {doc} = partDoc(baseSpec.components.find(c => c.id === id).shapes, kernel);
  const current = asm.parts.find(p => p.id === 'p-' + id).source.contentHash;
  if (cadContentHash(doc) !== current) throw new Error(`元の生成から作った ${id} が今の部品と違います`);
}

const dir = `cad/r2/${request}`;
mkdirSync(dir, {recursive: true});
const deg = Math.PI / 180;
const doc = structuredClone(asm);
for (const c of spec.components) {
  const {doc: part, bounds} = c.shapes.some(s => s.ops || s.solid) ? mechDoc(partDoc, c.shapes, kernel) : partDoc(c.shapes, kernel);
  const path = `${dir}/${c.id}.cad.json`;
  write(path, part);
  const def = {id: 'p-' + c.id, name: c.name, source: {kind: 'version', artifactId: path, versionId: 'v1', contentHash: cadContentHash(part)},
    hint: {boundsMm: bounds}};
  const at = doc.parts.findIndex(p => p.id === def.id);
  if (at >= 0) doc.parts[at] = def; else doc.parts.push(def);
  if (!doc.components.some(x => x.id === 'c-' + c.id)) {
    doc.components.push({id: 'c-' + c.id, name: c.name, partId: def.id, placement: null, bom: 'include'});
  }
}

const AXIS = {x: [0, Math.SQRT1_2, 0, Math.SQRT1_2]};
const literal = v => ({literalMm: v});
const PITCH_ROLL = [.5, .5, .5, .5];   // universal：接続の z を x（ピッチ）に、回した x を y（ロール）に向ける
const connector = (path, at, rotation = AXIS.x) => ({componentPath: path, ref: {origin: true}, flip: false,
  offset: {translation: at.map(v => literal(v * 1000)), rotation}});
// 斜めの滑り：接続の z を向き d に合わせる
const zTo = ([x, y, z]) => { const n = Math.hypot(x, y, z), w = 1 + z / n, m = Math.hypot(x / n, y / n, w); return [-y / n / m, x / n / m, 0, w / m]; };
for (const j of spec.joints) {
  const joint = j.type === 'slider' ? {id: j.id, name: j.name, type: 'slider', parent: connector(['c-' + j.parent], j.at, zTo(j.dir)), child: {componentId: 'c-' + j.child, connector: connector([], j.at, zTo(j.dir))},
    values: {distance: literal(0)}, limits: Object.entries(j.limits).map(([of, [min, max]]) => ({of, min: min - .5, max: max + .5}))} : {
    id: j.id, name: j.name, type: j.type,
    parent: connector(['c-' + j.parent], j.at, j.type === 'universal' ? PITCH_ROLL : AXIS.x),
    child: {componentId: 'c-' + j.child, connector: connector([], j.at, j.type === 'universal' ? PITCH_ROLL : AXIS.x)},
    values: j.coupling || j.type === 'fastened' ? {} : j.type === 'universal' ? {angle: {literalRad: 0}, angle2: {literalRad: 0}} : {angle: {literalRad: 0}},
    limits: Object.entries(j.limits).map(([of, [min, max]]) => ({of, min: min * deg, max: max * deg})),
    ...(j.coupling ? {couplings: [{of: 'angle', from: {joint: j.coupling.from, of: 'angle'}, ratio: j.coupling.ratio, offset: j.coupling.offset}]} : {}),
  };
  const at = doc.joints.findIndex(x => x.id === j.id);
  if (at >= 0) doc.joints[at] = joint;
  else {
    // 親の関節の直後に置く（関節の並びは親から子へ）
    const after = doc.joints.findIndex(x => x.child.componentId === 'c-' + j.parent);
    doc.joints.splice(after + 1, 0, joint);
  }
}

// 外観比較の案：股の軸の位置を変える（親の胴と子のももの接続を同じ点に置く）
if (spec.hipPivot) for (const s of ['l', 'r']) {
  const j = doc.joints.find(x => x.id === 'j-hip-' + s), [x, y, z] = spec.hipPivot;
  j.parent.offset.translation = [s === 'l' ? x : -x, y, z].map(v => literal(v * 1000));
  j.child.connector.offset.translation = structuredClone(j.parent.offset.translation);
}
// H2：肩とひじの軸を円板の中心へ移し、受けの形で決まる範囲に関節の範囲を合わせる（id は変えない）
if (spec.mech) for (const [s, sx] of [['l', 1], ['r', -1]]) {
  const set = (id, [x, y, z]) => { const j = doc.joints.find(x => x.id === id); j.parent.offset.translation = [sx * x, y, z].map(v => literal(Math.round(v * 1e4) / 10)); j.child.connector.offset.translation = structuredClone(j.parent.offset.translation); return j; };
  const range = (j, r) => { j.limits = Object.entries(r).map(([of, [a, b]]) => ({of, min: (sx > 0 || of === 'angle3' || j.type === 'revolute' ? a : -b) * deg, max: (sx > 0 || of === 'angle3' || j.type === 'revolute' ? b : -a) * deg})); };
  range(set('j-arm-' + s, spec.mech.pivot.shoulder), spec.mech.range.shoulder);
  range(set('j-elbow-' + s, spec.mech.pivot.elbow), spec.mech.range.elbow);
  range(doc.joints.find(x => x.id === 'j-hip-' + s), spec.mech.range.hip);
}
const pair = (a, b) => [a, b].sort().join('/');
const removed = new Set(spec.removeAllow.map(([a, b]) => pair('c-' + a, 'c-' + b)));
doc.interferenceAllowances = doc.interferenceAllowances.filter(x => !removed.has(pair(x.a[0], x.b[0])));
for (const x of spec.addAllow) {
  const [A, B] = x.pair ?? [x.a, x.b];
  doc.interferenceAllowances.push({id: `allow-${A}-${B}`, a: ['c-' + A], b: ['c-' + B],
    region: x.pair ? {kind: 'pair'} : {kind: 'joint-sphere', joint: x.joint, radiusMm: x.radius * 1000}});
}

// H2：関節の合わせ目が重ならない形になったので、干渉の許容は 1 つも置かない
if (spec.mech) delete doc.interferenceAllowances;

// 形態：元の 21 の姿勢を残し、新しい関節の値を足す
const value = (j, v) => Array.isArray(v) ? {angle: {literalRad: v[0] * deg}, angle2: {literalRad: v[1] * deg}} : {angle: {literalRad: v * deg}};
for (const form of doc.configurations) {
  for (const [id, v] of Object.entries(spec.poses.all ?? {})) form.values[id] = value(id, v);
  // 案 E：元の形態のうち股を動かすもの（決めのポーズ、開き 4° で 68 mm 当たっていた）は股の装甲の値を足す。他は 0 のまま
  const F = spec.fairing?.forms?.[form.id];
  if (F) for (const s of ['l', 'r']) {
    const h = form.values['j-hip-' + s];
    form.values['j-hip-fairing-' + s] = {angle: {literalRad: F.pitch * deg}, angle2: {literalRad: F.roll * (h.angle2?.literalRad ?? 0)}};
  }
  if (spec.poses.scaleKnee) {
    for (const s of ['l', 'r']) {
      const k = form.values['j-knee-' + s].angle.literalRad;
      form.values['j-knee-' + s] = {angle: {literalRad: k * spec.poses.scaleKnee}};
    }
  }
  if (spec.poses.flight && form.name.startsWith('FM-01')) {
    for (const [id, v] of Object.entries(spec.poses.flight)) {
      form.values[id] = Array.isArray(v)
        ? {angle: {literalRad: v[0] * deg}, angle2: {literalRad: v[1] * deg}, angle3: {literalRad: v[2] * deg}}
        : value(id, v);
    }
  }
  if (option === 'D') {
    // D の膝は屈曲だけ。元の値（負＝収納の向き）は 0 にそろえ、飛ぶ形だけ上で後ろへたたむ
    for (const s of ['l', 'r']) if (form.values['j-knee-' + s].angle.literalRad < 0) form.values['j-knee-' + s] = value('', 0);
  }
  for (const j of doc.joints) if (j.couplings) delete form.values[j.id];
}
const closure = new Map(doc.parts.map(p => { const d = read(p.source.artifactId); return [cadContentHash(d), d]; }));
const solved = solveJoints(doc, parameterValues(doc), h => closure.get(h), () => undefined, () => true);
 
// H2：飛ぶ形の腕。元の値（24, 16, 33）は上腕を胸の中へ 750 L 入れていた。胸の外に沿わせる値に直す
if (spec.mech) for (const form of doc.configurations) if (form.name.startsWith('FM-01')) for (const s of ['l', 'r']) {
  const m = s === 'l' ? 1 : -1, F = spec.mech.flight[form.name.includes('扇') ? 'fan' : 'plain'], [a, b, c] = F.arm;
  form.values['j-arm-' + s] = {angle: {literalRad: m * a * deg}, angle2: {literalRad: m * b * deg}, angle3: {literalRad: c * deg}}; form.values['j-elbow-' + s] = {angle: {literalRad: F.elbow * deg}}; }
// H2：翼をたたむ途中（25・50・75 %）は、付け根の斜めの軸 (1, 1, −1) のまわりの回転（90・60・30°）に置き換える。球の首が受けの口に当たらない道筋
if (spec.mech) for (const form of doc.configurations) { const m = /^SP-03.* (25|50|75)%/.exec(form.name); if (!m) continue;
  const a = 120 * (1 - m[1] / 100) * deg, c = Math.cos(a), k = (1 - c) / 3, q = Math.sin(a) / Math.sqrt(3);   // Rz(angle)·Ry(angle2)·Rx(angle3) に分ける
  const y = Math.asin(k - q) , z = Math.atan2(k + q, c + k), x = Math.atan2(k + q, c + k);
  for (const s of ['l', 'r']) form.values['j-wing-' + s] = {angle: {literalRad: (s === 'l' ? 1 : -1) * z}, angle2: {literalRad: (s === 'l' ? 1 : -1) * y}, angle3: {literalRad: -x}}; }
// H2：翼をたたむ間（SP-03）は、腕を前へ 20° 上げておく。下ろしたままだと、たたむ終わり（残り約 22〜8°）に翼が前腕と手へ最大 75 mm 当たる（連続動作の検査、5b9dfbbc）
if (spec.mech) for (const form of doc.configurations) if (form.name.startsWith('SP-03')) for (const s of ['l', 'r']) form.values['j-arm-' + s].angle3 = {literalRad: -20 * deg};
// H2：翼のロックは、付け根が飛ぶ形の角度（斜めの軸で 120°）にあるときだけ差す
if (spec.mech) for (const form of doc.configurations) for (const s of ['l', 'r']) { const w = form.values['j-wing-' + s], m = s === 'l' ? 1 : -1; if (!w) continue;
  const on = ['angle', 'angle2', 'angle3'].every((k, i) => Math.abs((w[k]?.literalRad ?? 0) - [m * 90, 0, -90][i] * deg) < 1e-6);
  for (const j of doc.joints) if (new RegExp(`^j-wing-lock-\\d-${s}$`).test(j.id)) form.values[j.id] = {distance: literal(on ? spec.mech.lockStroke : 0)}; }
if (spec.integrated) await integrate(doc, spec.integrated);
doc.solvedPoses = Object.fromEntries(doc.components.map(c => [c.id, solved.poses[c.id]]));
// 範囲の外の値があれば、どの姿勢のどの関節かを示して止める（assertCad はどこが外れたかを言わない）
// 股の軸を上げた案（F・G・H）の飛ぶ形：軸からももまでの腕が長くなるので、同じ角度では B より脚が大きく動く。膝が B とほぼ同じ所に来る角度に直し、開きは B の輪郭との差が一番小さかった 1/4 にし、すねの向きは収納の軸で戻す
if (spec.hipPivot) { const k = (13.2 - 9.55) / (spec.hipPivot[2] - 9.55);
  for (const form of doc.configurations) { const v = form.values, a = v['j-hip-l']?.angle3?.literalRad; if (!form.name.startsWith('FM-01') || !a) continue;
    for (const s of ['l', 'r']) { const h = v['j-hip-' + s]; h.angle3 = {literalRad: a * k}; h.angle2 = {literalRad: h.angle2.literalRad * (option === 'H' ? .5 : .25)};
      if (option === 'H') h.angle = {literalRad: (s === 'l' ? -2.4 : 2.4) * deg};   // 股のひねり。すねと足の点のずれ（2 乗平均）が B から 58 mm・38 mm になる値（ひねりなしでは 142・230 mm）
      v['j-knee-' + s] = {angle: {literalRad: v['j-knee-' + s].angle.literalRad + a * (1 - k)}}; } } }
for (const form of doc.configurations) for (const j of doc.joints) for (const l of j.limits ?? []) {
  const v = form.values[j.id]?.[l.of]; const x = v?.literalRad ?? v?.literalMm;
  if (x != null && (x < l.min - 1e-9 || x > l.max + 1e-9)) throw new Error(`${form.name}：${j.id}.${l.of} = ${x} が ${l.min}〜${l.max} の外`);
}
const path = `cad/r2/shiraha-r2-${request}.cad.json`;
// 1 つの組立に置ける形態は 32 まで（cad-core の cadConfigurationLimits）。元の 21 形態と新しい姿勢 13 は入らないので、
// 新しい姿勢は同じ部品・関節の組立 shiraha-r2-<案>-humanoid.cad.json に、飛ぶ形 FM-01 と人の形 FM-02 と一緒に置く
const LIMIT = 32;
if (doc.configurations.length > LIMIT && spec.integrated) {
  const ids = new Set(spec.integrated.poses.map(P => P.id));
  const keep = c => c.name.startsWith('FM-01') || c.name.startsWith('FM-02');
  const humanoid = {...doc, configurations: doc.configurations.filter(c => keep(c) || ids.has(c.id))};
  doc.configurations = doc.configurations.filter(c => !ids.has(c.id));
  assertCad(humanoid);
  write(`cad/r2/shiraha-r2-${request}-humanoid.cad.json`, humanoid);
}
assertCad(doc);
write(path, doc);
console.log(JSON.stringify({path, parts: spec.components.map(c => c.id), joints: spec.joints.map(j => j.id)}));

// K04：足首を 2 軸にし、股と足首の許容を軸の回りの球にし、H 姿勢を足が地面に着く高さで足す
async function integrate(doc, I) {
  const {existsSync, writeFileSync: wf} = await import('node:fs');
  const {gzipSync, gunzipSync} = await import('node:zlib');
  const {composePoses, identityPose} = await load(packages.resolve('@editor-platform/cad-core'));
  const {evaluateParts} = await load(resolve(runner, 'packages/runner/src/cad/check.ts'));
  for (const s of ['l', 'r']) {
    const j = doc.joints.find(x => x.id === 'j-foot-' + s);
    j.name = (s === 'l' ? '左' : '右') + 'の足首';
    j.type = 'universal';
    j.parent.offset.rotation = PITCH_ROLL; j.child.connector.offset.rotation = PITCH_ROLL;
    j.values = {angle: {literalRad: 0}, angle2: {literalRad: 0}};
    j.limits = [{of: 'angle', min: I.ankle.pitch[0] * deg, max: I.ankle.pitch[1] * deg},
      {of: 'angle2', min: I.ankle.roll[0] * deg, max: I.ankle.roll[1] * deg}];
    // 股（胴×もも）と足首（すね×足）の許容は元のまま（組ごと）にする。軸の回りの球にすると、元の形でも
    // 胴にももが 716 mm、すねに足が 119 mm 入っていて通らない（K04 の未検証の項目。股と足首の形の見直しは Phase 2）
  }
  for (const form of doc.configurations) for (const s of ['l', 'r']) form.values['j-foot-' + s] = {angle: {literalRad: 0}, angle2: {literalRad: 0}};

  // 網（部品の内容の hash ごとに .paobub/cad/evaluated に覚える）
  const cache = '.paobub/cad/evaluated', meshes = new Map(), closure = new Map();
  for (const p of doc.parts) {
    const part = read(p.source.artifactId), h = cadContentHash(part), file = `${cache}/${h}.json.gz`;
    closure.set(h, part);
    if (!existsSync(file)) {
      const ev = await evaluateParts(new Map([[p.source.artifactId, part]]));
      if (ev.failures.length) throw new Error(JSON.stringify(ev.failures));
      wf(file, gzipSync(JSON.stringify(ev.meshes.get(h))));
    }
    meshes.set(p.id, JSON.parse(gunzipSync(readFileSync(file))));
  }
  const {solveJoints: solve, parameterValues: params} = await load(packages.resolve('@editor-platform/cad-core'));
  const byName = new Map(doc.configurations.map(c => [c.name, c]));
  const lowest = (values, ids) => {
    const solved = solve({...doc, joints: doc.joints.map(j => ({...j, values: values[j.id] ?? j.values}))}, params(doc), h => closure.get(h), () => undefined, () => true);
    let low = Infinity, who = '';
    for (const c of doc.components) {
      if (c.id === 'c-ground' || (ids && !ids.some(i => c.id.includes(i)))) continue;
      const pose = solved.poses[c.id];
      for (const m of meshes.get(c.partId)) for (let i = 0; i < m.positions.length; i += 3) {
        const p = composePoses(pose, {...identityPose(), translationMm: [m.positions[i] + m.origin[0], m.positions[i + 1] + m.origin[1], m.positions[i + 2] + m.origin[2]]}).translationMm;
        if (p[2] < low) { low = p[2]; who = c.id; }
      }
    }
    return {low, who};
  };
  // 体を下げる（しゃがむ・着地）ために、体の高さ（j-body の u：下向きが正）の上限を 9 m に広げる。体を運ぶ仮の関節で、機構ではない
  const body = doc.joints.find(j => j.id === 'j-body');
  body.limits = body.limits.map(l => l.of === 'u' ? {...l, max: 9000} : l);
  const ground = 33.5, report = [];
  const footIds = s => [`foot-${s}`, `toe-0-${s}`, `toe-1-${s}`, `toe-2-${s}`, `rear-toe-${s}`];
  const build = (P, strict = true) => {   // strict：足首の範囲を確かめる（二分法の途中では確かめない）
    const values = structuredClone((byName.get(P.wings ?? 'FM-02 人の形') ?? byName.get('FM-02 人の形')).values);
    const ankle = {};
    for (const s of ['l', 'r']) {
      const L = P[s], target = L.foot ?? L.heel ?? 0;
      const a = L.ankle ?? target - P.lean - L.hip - (L.knee ?? 0) - L.flex;   // ankle は足首の角度をそのまま（片膝着地の後ろの足など）
      ankle[s] = a;
      if (strict && (a < I.ankle.pitch[0] || a > I.ankle.pitch[1])) throw new Error(`${P.name}：${s} の足首 ${a.toFixed(1)}° が範囲の外`);
      values['j-hip-' + s] = {angle: {literalRad: 0}, angle2: {literalRad: (s === 'l' ? 1 : -1) * (L.abd ?? 0) * deg}, angle3: {literalRad: L.hip * deg}};
      values['j-knee-' + s] = {angle: {literalRad: (L.knee ?? 0) * deg}};
      values['j-knee-flex-' + s] = {angle: {literalRad: L.flex * deg}};
      values['j-foot-' + s] = {angle: {literalRad: a * deg}, angle2: {literalRad: L.roll ? -(s === 'l' ? 1 : -1) * L.abd * deg : 0}};   // roll：開いた分を足首のロールで戻し、足裏を平らにする
    }
    if (spec.fairing) for (const s of ['l', 'r']) {
      // 股の装甲：股の曲げの ratio 倍のピッチと、股の開きと同じロール（P.fairingRoll で向きを決める）
      const L = P[s];
      values['j-hip-fairing-' + s] = {angle: {literalRad: (L.fairing ?? spec.fairing.ratio * L.hip) * deg}, angle2: {literalRad: (spec.fairing.roll ?? 1) * (s === 'l' ? 1 : -1) * Math.min(L.abd ?? 0, 0) * deg}};   // 外へ開くときだけ追う（内へ寄せるときに追うと腰の殻に当たる：H-05）
    }
    values['j-body'] = {u: {literalMm: 0}, v: {literalMm: 0}, angle: {literalRad: P.lean * deg}};
    if (P.tail != null) values['j-tail'] = {angle: {literalRad: P.tail * deg}};
    return {values, ankle};
  };
  // 重心（一様な密度とみなした仮の値。質量は未定義）と、足の中央（足と指の網の外接の中央）
  const mass = {}; let total = 0;
  const point = (pose, q) => composePoses(pose, {...identityPose(), translationMm: q}).translationMm;
  const at = (m, k) => [0, 1, 2].map(i => m.positions[3 * k + i] + m.origin[i]);
  for (const c of doc.components) { if (c.id === 'c-ground') continue;
    let V = 0; const C = [0, 0, 0];
    for (const m of meshes.get(c.partId)) for (let i = 0; i < m.indices.length; i += 3) {
      const [a, b, d] = [0, 1, 2].map(k => at(m, m.indices[i + k]));
      const v = (a[0] * (b[1] * d[2] - b[2] * d[1]) - a[1] * (b[0] * d[2] - b[2] * d[0]) + a[2] * (b[0] * d[1] - b[1] * d[0])) / 6;
      V += v; for (let k = 0; k < 3; k++) C[k] += v * (a[k] + b[k] + d[k]) / 4; }
    mass[c.id] = {v: V, c: C.map(x => x / V)}; total += V; }
  const solvedAt = values => solve({...doc, joints: doc.joints.map(j => ({...j, values: values[j.id] ?? j.values}))}, params(doc), h => closure.get(h), () => undefined, () => true).poses;
  const offset = (values, sides) => {   // 重心 − 支える足の中央（x, y）
    const poses = solvedAt(values), G = [0, 0];
    for (const [id, x] of Object.entries(mass)) { const w = point(poses[id], x.c); G[0] += w[0] * x.v / total; G[1] += w[1] * x.v / total; }
    const lo = [1e9, 1e9], hi = [-1e9, -1e9];
    for (const c of doc.components) { if (!sides.some(s => footIds(s).some(i => c.id === 'c-' + i))) continue;
      for (const m of meshes.get(c.partId)) for (let k = 0; k < m.positions.length / 3; k += 3) { const w = point(poses[c.id], at(m, k)); for (const i of [0, 1]) { lo[i] = Math.min(lo[i], w[i]); hi[i] = Math.max(hi[i], w[i]); } } }
    return [G[0] - (lo[0] + hi[0]) / 2, G[1] - (lo[1] + hi[1]) / 2];
  };
  const bisect = (f, lo, hi) => { const up = f(hi) > f(lo); for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if ((f(m) > 0) === up) hi = m; else lo = m; } return Math.round((lo + hi) / 2 * 10) / 10; };
  for (const P0 of I.poses) {
    const P = structuredClone(P0);
    if (P.balance) {
      const sides = P.balance === 'both' ? ['l', 'r'] : [P.balance];
      // 足裏を平らに保てる範囲（足首の背屈）の中で、股の角度を探す
      const lead = P[sides[0]], hipMax = -P.lean - lead.flex - I.ankle.pitch[0], hipMin = -98;
      const setHip = a => { for (const s of sides) P[s].hip = a; };
      const fy = a => { setHip(a); return offset(build(P, false).values, sides)[1]; };
      const fx = a => { lead.abd = a; lead.roll = true; return offset(build(P, false).values, sides)[0]; };
      for (let k = 0; k < (sides.length > 1 ? 1 : 3); k++) { setHip(bisect(fy, hipMin, Math.min(hipMax, 40))); if (sides.length === 1) lead.abd = bisect(fx, -5, 18); }
    }
    // kneel：片膝着地の後ろの脚。つま先と膝が同じ高さになる足首の角度を探す（膝とつま先の両方で支える）
    for (const s of ['l', 'r']) if (P[s].kneel) { const f = a => { P[s].ankle = a; const {values} = build(P, false); return lowest(values, ['toe-0', 'toe-1', 'toe-2'].map(t => `${t}-${s}`)).low - lowest(values, [`shin-${s}`, `knee-link-${s}`]).low; };
      let lo = 0, hi = 50; for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (f(m) > 0) hi = m; else lo = m; } P[s].ankle = Math.round(hi * 100) / 100; }
    // reach：後ろの脚の股を伸ばして（ふくらはぎ・足首はそのまま）、足が地面に着く角度を二分法で探す
    const reachSide = ['l', 'r'].find(s => P[s].reach);
    if (reachSide) {
      // reach: true は足を、reach: {ids, range} は ids の部品（片膝着地のすねなど）を、もう一方の足と同じ高さにする
      const other = reachSide === 'l' ? 'r' : 'l', R = P[reachSide].reach;
      const ids = R.ids ? R.ids.map(i => `${i}-${reachSide}`) : footIds(reachSide);
      const key = R.key ?? 'hip';   // 探す角度（既定は股。key: 'flex' なら膝の屈曲）
      const gapAt = a => { P[reachSide][key] = a; const {values} = build(P, false); return lowest(values, ids).low - lowest(values, R.otherIds ? R.otherIds.map(i => `${i}-${other}`) : footIds(other)).low; };
      let [lo, hi] = R.range ?? [-40, 58];
      const up = gapAt(hi) > gapAt(lo);   // 股の角度を増やすと高くなるか
      for (let k = 0; k < 14; k++) {
        const mid = (lo + hi) / 2;
        if ((gapAt(mid) > 0) === up) hi = mid; else lo = mid;
      }
      P[reachSide][key] = Math.round((up ? lo : hi) * (option === 'H' ? 100 : 10)) / (option === 'H' ? 100 : 10);
    }
    const {values, ankle} = build(P);
    const cog = offset(values, P.balance === 'l' ? ['l'] : ['l', 'r']).map(Math.round);
    const {low, who} = lowest(values);
    values['j-body'].u.literalMm = Math.round((low - ground) * 10) / 10;
    const feet = Object.fromEntries(['l', 'r'].map(s => [s, Math.round(lowest(values, footIds(s)).low - ground)]));
    // 指を曲げて地面に着ける（spec.toeContact）：地面に着いた足の 4 本の指それぞれで、指先が地面の高さになる曲げを二分法で探す
    const toes = {};
    if (spec.toeContact) for (const s of ['l', 'r']) {
      if (feet[s] > 5) continue;
      toes[s] = {};
      for (const [t, jid] of [['toe-0', 'bend-0'], ['toe-1', 'bend-1'], ['toe-2', 'bend-2'], ['rear-toe', 'bend-rear']]) {
        const J = doc.joints.find(j => j.id === `${jid}-${s}`), [mn, mx] = [J.limits[0].min, J.limits[0].max];
        const gap = a => { values[J.id] = {angle: {literalRad: a}}; return lowest(values, [`${t}-${s}`]).low - ground; };
        let lo = mn, hi = mx; const gLo = gap(lo), gHi = gap(hi);
        let best;
        if ((gLo > 0) === (gHi > 0)) best = Math.abs(gLo) < Math.abs(gHi) ? lo : hi;   // どちらの端でも同じ側：近い方
        else { const up = gHi > gLo; for (let k = 0; k < 16; k++) { const m = (lo + hi) / 2; if ((gap(m) > 0) === up) hi = m; else lo = m; } best = up ? lo : hi; }
        const g = gap(best);
        toes[s][t] = {deg: Math.round(best / deg * 10) / 10, gapMm: Math.round(g * 10) / 10};
      }
    }
    doc.configurations.push({id: P.id, name: P.name, values});
    report.push({id: P.id, pose: P.name, lowest: who, cogFromFeetCentreMm: cog, abd: {l: P.l.abd ?? 0, r: P.r.abd ?? 0}, lean: P.lean, hip: {l: P.l.hip, r: P.r.hip}, flex: {l: P.l.flex, r: P.r.flex}, ankle, footAboveGroundMm: feet, toes, bodyDownMm: values['j-body'].u.literalMm});
  }
  wf(`cad/r2/shiraha-r2-${request}.poses.json`, JSON.stringify(report, null, 1) + '\n');
}
