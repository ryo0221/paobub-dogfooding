// 白羽 改訂版の膝のスイープの干渉確認（cad/shiraha.verify.mjs をもとに、失敗で止めず姿勢ごとの干渉を JSON 行で出す）。
// PaoBub の tsx で：npx tsx cad/r2/shiraha-r2.sweep.mjs <PaoBub> <組立> <確認用の組立>
// 環境変数：FOCUS（部品の id の一部、カンマ区切り。含む組だけ調べる）、NOGROUND（地面との組を外す）、OVERRIDE（許容の差し替え JSON）
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {gzipSync, gunzipSync} from 'node:zlib';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const [runner, asmPath, ...paths] = process.argv.slice(2);
const FOCUS = (process.env.FOCUS || '').split(',').filter(Boolean);
if (!runner || !paths.length) throw new Error('PaoBub のルートと検査する組立を指定してください');
const packages = createRequire(resolve(runner, 'package.json'));
const load = path => import(pathToFileURL(path).href);
const {checkInterference} = await load(packages.resolve('@editor-platform/geometry-core/interference'));
const {assertCad, cadContentHash, composePoses, identityPose, invertPose, parameterValues, solveJoints} =
  await load(packages.resolve('@editor-platform/cad-core'));
const {readAssembly, evaluateParts} = await load(resolve(runner, 'packages/runner/src/cad/check.ts'));
const {assembly, closure, files} = readAssembly(process.cwd(), asmPath);
assertCad(assembly);
const cache = process.env.EVAL_CACHE || '.paobub/cad/evaluated';
mkdirSync(cache, {recursive:true});
for (const [path, part] of files) {
  const hash = cadContentHash(part), file = cache + '/' + hash + '.json.gz';
  if (existsSync(file)) continue;
  const evaluated = await evaluateParts(new Map([[path, part]]));
  if (evaluated.failures.length) throw new Error(JSON.stringify(evaluated.failures));
  writeFileSync(file, gzipSync(JSON.stringify(evaluated.meshes.get(hash))));
}

function bounds(points) {
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (const p of points) for (let i = 0; i < 3; i++) {
    low[i] = Math.min(low[i], p[i]);
    high[i] = Math.max(high[i], p[i]);
  }
  return [low, high];
}

function corners([a, b]) {
  return [a[0], b[0]].flatMap(x => [a[1], b[1]].flatMap(y => [a[2], b[2]].map(z => [x, y, z])));
}

const origin = identityPose();
const transform = (pose, point) => composePoses(pose, {...origin, translationMm: point}).translationMm;
const parts = assembly.components.map(component => {
  const {source} = assembly.parts.find(p => p.id === component.partId);
  const doc = files.get(source.artifactId), hash = cadContentHash(doc);
  if (hash !== source.contentHash) throw new Error(source.artifactId);
  const raw = JSON.parse(gunzipSync(readFileSync(cache + '/' + hash + '.json.gz')));
  if (doc.bodies.some(b => !raw.some(m => m.bodyId === b.id))) throw new Error('曲面がありません: ' + component.name);
  const boxes = [];
  const bodies = doc.bodies.map(body => {
    const meshes = raw.filter(m => m.bodyId === body.id).map(m => {
      const positions = Float64Array.from(m.positions, (v, i) => v + m.origin[i % 3]);
      const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
      for (let i = 0; i < positions.length; i++) {
        low[i % 3] = Math.min(low[i % 3], positions[i]);
        high[i % 3] = Math.max(high[i % 3], positions[i]);
      }
      boxes.push(low, high);
      return {positions, indices: Uint32Array.from(m.indices)};
    });
    return {id: component.id + '/' + body.id, group: component.id, meshes};
  });
  return {id: component.id, bodies, corners: corners(bounds(boxes))};
});
const pairKey = (a,b) => [a,b].sort().join('/');
const regions = new Map((assembly.interferenceAllowances ?? []).map(r => [pairKey(r.a[0], r.b[0]), r.region]));
if (process.env.NOALLOW) regions.clear();   // 許容を全部外した全件検査
for (const [k,v] of Object.entries(JSON.parse(process.env.OVERRIDE||'{}'))) { const [x,y]=k.split('|'); if (v) regions.set(pairKey(x,y), v); else regions.delete(pairKey(x,y)); }
const pairs = [];
for (const [i, a] of parts.entries()) for (const b of parts.slice(i+1)) {
  if (process.env.NOGROUND && (a.id === 'c-ground' || b.id === 'c-ground')) continue;
  if (FOCUS.length && !FOCUS.some(f => a.id.includes(f) || b.id.includes(f))) continue;
  const region = regions.get(pairKey(a.id, b.id));
  if (region?.kind === 'pair') continue;
  let mount;
  if (region) {
    if (region.kind !== 'joint-sphere') throw new Error(region.kind);
    const j = assembly.joints.find(j => j.id === region.joint);
    mount = {parent: j.parent.componentPath[0], pivot: j.parent.offset.translation.map(v => v.literalMm),
      radiusMm: region.radiusMm};
  }
  pairs.push({a,b,mount,memo:new Set()});
}

// 部品対に分けても、交差・包含・判定不能と許容球の判定は CAD 本体と共通。
const setup = d => JSON.stringify({...d, configurations: []});
const base = setup(assembly);
for (const path of paths) {
  const doc = JSON.parse(readFileSync(path,'utf8'));

  if (!doc.configurations?.length) throw new Error(path + ': 検査する姿勢がありません');
  let minHeightMm = Infinity;
  for (const form of doc.configurations) {
    const outOfRange = [], clashes = []; let formMin = Infinity;
    const joints = doc.joints.map(j => {
      const values = form.values[j.id] ?? (Object.keys(j.values).length ? undefined : {});
      if (!values || Object.keys(j.values).some(axis => !(axis in values))) {
        throw new Error(form.name + ': 関節値がありません: ' + j.id);
      }
      for (const {of, min, max} of j.limits) {
        if (!values[of]) continue;
        const [value] = Object.values(values[of]);
        if (!Number.isFinite(value) || value < min - 1e-8 || value > max + 1e-8) {
          outOfRange.push(j.id + '/' + of + '=' + value.toFixed(3));
        }
      }
      return {...j, values};
    });
    const solved = solveJoints({...doc, joints}, parameterValues(doc), h => closure.get(h), () => undefined, () => true);
    if (Object.keys(solved.poses).length !== parts.length ||
        Object.values(solved.joints).some(j => !['solved','ok'].includes(j.status))) { console.log(JSON.stringify({form:form.name, unsolved:Object.entries(solved.joints).filter(([k,j])=>!['solved','ok'].includes(j.status)).map(([k,j])=>k+':'+j.status)})); continue; }
    const boxes = new Map();
    for (const p of parts) {
      const pose = solved.poses[p.id];
      const box = bounds(p.corners.map(v => transform(pose,v)));
      boxes.set(p.id, box);
      if (p.id === 'c-ground' || box[0][2] >= formMin) continue;
      const [x,y,z,w] = pose.rotation;
      const nx = 2*(x*z-w*y), ny = 2*(y*z+w*x), nz = 1-2*(x*x+y*y);
      for (const body of p.bodies) for (const {positions:v} of body.meshes) {
        for (let i=0; i<v.length; i+=3) {
          const h = nx*v[i] + ny*v[i+1] + nz*v[i+2] + pose.translationMm[2];
          minHeightMm = Math.min(minHeightMm, h); formMin = Math.min(formMin, h);
        }
      }
    }
    for (const {a,b,mount,memo} of pairs) {
      const [al,ah] = boxes.get(a.id), [bl,bh] = boxes.get(b.id);
      if (al.some((v,k) => v > bh[k] || bl[k] > ah[k])) continue;
      const relative = composePoses(invertPose(solved.poses[a.id]), solved.poses[b.id]);
      // 許容の球の中心：関節の親の座標で書かれた軸を、a の座標へ移す（親が a でも b でもないときは親の姿勢から。以前は b と一緒に動いていた）
      const toParent = mount && mount.parent !== a.id ? composePoses(invertPose(solved.poses[a.id]), solved.poses[mount.parent]) : null;
      const key = [...relative.rotation,...relative.translationMm,...(toParent ? [...toParent.rotation,...toParent.translationMm] : [])].map(n => n.toFixed(11)).join(',');
      if (memo.has(key)) continue;
      const room = mount ? [{a:a.id, b:b.id, region:{kind:'sphere', radiusMm:mount.radiusMm,
        centerMm:toParent ? transform(toParent,mount.pivot) : mount.pivot}}] : [];
      const result = checkInterference([
        ...a.bodies.map(s => ({...s,pose:origin})), ...b.bodies.map(s => ({...s,pose:relative})),
      ], room);
      if (result.status !== 'ok') clashes.push({a:a.id,b:b.id,status:result.status});
      else if (result.findings.length) clashes.push({a:a.id,b:b.id,depthMm:Math.max(...result.findings.map(f=>f.depthMm)),
        crossings:result.findings.reduce((n,f)=>n+f.crossings,0), kinds:[...new Set(result.findings.map(f=>f.kind))],
        bodies:[...new Set(result.findings.flatMap(f=>[f.a,f.b]))],
        detail:result.findings.map(f=>[f.a.split('/').pop(),f.b.split('/').pop(),Math.round(f.depthMm),f.penetrationMm!=null?Math.round(f.penetrationMm):null])});
      else memo.add(key);
    }
    console.log(JSON.stringify({form:form.name, outOfRange, clashes, minHeightMm: formMin}));
  }

}
