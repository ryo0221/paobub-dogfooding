// 膝の 4 案を同じ条件で比べる確認用の組立を書く（projects/shiraha で）：node cad/r2/shiraha-r2.checks.mjs <案> <出力>
// 姿勢：人の形で屈曲 0〜130°、収納 −70〜−150°（B は後ろの軸を 0・20・40° 開く組み合わせも）、決めのポーズで屈曲 60〜130°、飛ぶ形 2 つと決めのポーズ
import {readFileSync, writeFileSync} from 'node:fs';
const [opt, out] = process.argv.slice(2);
const d = JSON.parse(readFileSync(`cad/r2/shiraha-r2-${opt}.cad.json`, 'utf8'));
const byName = new Map(d.configurations.map(c => [c.name, c]));
const rad = x => ({angle: {literalRad: x * Math.PI / 180}});
const forms = [];
const mk = (name, from, knee, flex) => {
  const c = structuredClone(byName.get(from)); c.id = name; c.name = name;
  for (const s of ['l', 'r']) { c.values['j-knee-' + s] = rad(knee); if (flex != null) c.values['j-knee-flex-' + s] = rad(flex); }
  forms.push(c);
};
const flexed = (name, from, t) => opt === 'B' ? mk(name, from, 0, t) : opt === 'C' ? mk(name, from, t / 2) : mk(name, from, t);
for (const t of [0, 30, 60, 90, 120, 130]) flexed('flex' + t, 'FM-02 人の形', t);
for (const p of [-70, -105, -140, -150]) {
  if (opt === 'A') mk('stow' + p, 'FM-02 人の形', p);
  if (opt === 'B') for (const q of [0, 20, 40]) mk(`stow${p}+${q}`, 'FM-02 人の形', p, q);
  if (opt === 'C') mk('stow' + p, 'FM-02 人の形', p / 2);
}
for (const t of [60, 90, 120, 130]) flexed('kime-flex' + t, '決めのポーズ', t);
for (const n of ['FM-01 飛ぶ形', 'FM-01 飛ぶ形（扇）', '決めのポーズ']) forms.push(byName.get(n));
writeFileSync(out, JSON.stringify({...d, configurations: forms}));
