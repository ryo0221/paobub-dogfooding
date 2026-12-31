// 組立の部品の網（体ごと）と、全形態の部品の姿勢を書き出す。質量の計算と、重なりの体積の計算（Python・manifold3d）が読む
//   npx tsx cad/r2/shiraha-r2.dump.mjs <PaoBub のルート> <組立.cad.json> <書き出すフォルダー>
// 網は build が .paobub/cad/evaluated に覚えたものを読む（部品の内容の hash ごと）
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const [runner, path, out] = process.argv.slice(2);
const {cadContentHash, solveJoints, parameterValues} = await import(pathToFileURL(createRequire(resolve(runner, 'package.json')).resolve('@editor-platform/cad-core')).href);
const read = p => JSON.parse(readFileSync(p, 'utf8')), doc = read(path), closure = new Map(), idx = {}, hash = {};
mkdirSync(out, {recursive: true});
for (const p of doc.parts) { const d = read(p.source.artifactId), h = cadContentHash(d); closure.set(h, d); hash[p.id] = h; }
for (const c of doc.components) { const id = c.id.slice(2);
  idx[id] = JSON.parse(gunzipSync(readFileSync(`.paobub/cad/evaluated/${hash[c.partId]}.json.gz`))).map((m, i) => { const f = `${id}.${i}`, v = new Float32Array(m.positions.length);
    for (let k = 0; k < v.length; k++) v[k] = m.positions[k] + m.origin[k % 3];
    writeFileSync(`${out}/${f}.v`, v); writeFileSync(`${out}/${f}.f`, Uint32Array.from(m.indices)); return [m.bodyId, f]; }); }
const forms = {};
for (const c of doc.configurations) { const joints = doc.joints.map(j => ({...j, values: c.values[j.id] ?? j.values}));
  const s = solveJoints({...doc, joints}, parameterValues(doc), h => closure.get(h), () => undefined, () => true);
  if (Object.values(s.joints).some(j => !['solved', 'ok'].includes(j.status))) throw new Error('解けない関節：' + c.name);
  forms[c.name] = Object.fromEntries(Object.entries(s.poses).map(([k, p]) => [k.slice(2), [p.translationMm, p.rotation]])); }
const colors = Object.fromEntries(doc.parts.map(p => [p.id.slice(2), Object.fromEntries(closure.get(hash[p.id]).bodies.map(b => [b.id, b.appearance?.color ?? null]))]));
const values = Object.fromEntries(doc.configurations.map(c => [c.name, c.values]));
writeFileSync(`${out}/index.json`, JSON.stringify({assembly: path, idx, forms, colors, joints: doc.joints, values}));
console.log(out, Object.keys(idx).length, '部品', Object.keys(forms).length, '形態');
