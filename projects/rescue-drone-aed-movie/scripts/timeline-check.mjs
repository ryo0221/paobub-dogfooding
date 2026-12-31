// 編集（タイムライン）の検査：素材の実物と一致するか、映像にすき間がないか、字幕が台本どおりか
import { createHash } from 'node:crypto'; import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'; import { execFileSync } from 'node:child_process'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
const J = (p) => JSON.parse(readFileSync(p, 'utf8')); const bad = [];
const t = J('video/timeline.json'), q = t.sequence, s = (x) => x.value / x.timescale;
const map = J('video/timeline.json.media.json');
for (const src of t.sources) {
  const m = map.find((x) => x.assetId === src.asset.assetId); const p = m?.source?.path;
  if (!p || !existsSync(p)) { bad.push(`素材 ${src.id}：対応表に無いか、ファイルがない（${p}）`); continue; }
  const b = readFileSync(p); if (b.length !== src.asset.byteLength || createHash('sha256').update(b).digest('hex') !== src.asset.sha256) bad.push(`素材 ${src.id}：実物（${p}）と編集の記録が違う`);
}
const visual = q.clips.filter((c) => c.kind === 'video' || c.kind === 'image').sort((a, b) => s(a.start) - s(b.start));
let at = 0; for (const c of visual) { if (Math.abs(s(c.start) - at) > 1 / 30 + 1e-6 && s(c.start) > at) bad.push(`映像のすき間：${at.toFixed(2)}〜${s(c.start).toFixed(2)} 秒`); at = Math.max(at, s(c.start) + s(c.duration)); }
if (Math.abs(at - s(q.duration)) > 1 / 30 + 1e-6) bad.push(`映像の終わり（${at.toFixed(2)} 秒）と全体（${s(q.duration).toFixed(2)} 秒）が違う`);
const flat = (x) => x.replace(/\s/g, ''); const lines = J('docs/script-lines.json').line.map((l) => flat(l.text ?? ''));
const caps = q.clips.filter((c) => c.kind === 'caption').sort((a, b) => s(a.start) - s(b.start));
if (!caps.length) bad.push('字幕がない');
for (const c of caps) if (!lines.some((l) => l.includes(flat(c.text)))) bad.push(`字幕が台本にない：${c.text}`);
const all = caps.map((c) => flat(c.text)).join(''); for (const l of lines) if (l && !all.includes(l)) bad.push(`台本の行が字幕にない：${l.slice(0, 30)}`);
// 仮の合成：記録と実物が合っていれば、映像と読み上げを小さな絵でつないでみて、長さとコマ数を確かめる（作った動画は残さない）
let made = '';
if (!bad.length) {
  const dir = mkdtempSync(join(tmpdir(), 'trial-')), out = join(dir, 'trial.mp4'), rate = 30, srcPath = (c) => { const src = t.sources.find((x) => x.id === c.sourceId); return map.find((x) => x.assetId === src.asset.assetId).source.path; };
  const voices = q.clips.filter((c) => c.kind === 'audio'), used = [...visual, ...voices];
  const filter = [
    ...visual.map((c, i) => `[${i}:v]trim=${s(c.sourceIn)}:${s(c.sourceIn) + s(c.duration)},setpts=PTS-STARTPTS,fps=${rate},scale=320:180,setsar=1[v${i}]`), `${visual.map((_, i) => `[v${i}]`).join('')}concat=n=${visual.length}:v=1:a=0[v]`,
    ...voices.map((c, k) => `[${visual.length + k}:a]atrim=${s(c.sourceIn)}:${s(c.sourceIn) + s(c.duration)},asetpts=PTS-STARTPTS,adelay=${Math.round(s(c.start) * 1000)}:all=1[a${k}]`), `${voices.map((_, k) => `[a${k}]`).join('')}amix=inputs=${voices.length}:normalize=0[a]`].join(';');
  try {
    execFileSync('ffmpeg', ['-v', 'error', '-y', ...used.flatMap((c) => ['-i', srcPath(c)]), '-filter_complex', filter, '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', out], { stdio: ['ignore', 'ignore', 'pipe'] });
    const v = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=nb_read_packets,duration', '-of', 'json', out])).streams[0], want = Math.round(s(q.duration) * rate);
    if (Math.abs(Number(v.nb_read_packets) - want) > 1) bad.push(`仮の合成のコマ数（${v.nb_read_packets}）と編集の長さ（${want} コマ）が違う`);
    made = `、仮の合成 ${Number(v.duration).toFixed(2)} 秒・${v.nb_read_packets} コマ`;
  } catch (e) { bad.push(`仮の合成に失敗：${String(e.stderr ?? e.message).slice(0, 300)}`); }
  rmSync(dir, { recursive: true, force: true });
}
// 字幕の一覧（絵の文字との重なりの記録）が、いまの編集のものか
const seen = existsSync('video/caption-check.json') ? readFileSync('video/caption-check.json', 'utf8') : ''; if (!seen.includes(createHash('sha256').update(readFileSync('video/timeline.json')).digest('hex'))) bad.push('字幕の一覧（video/caption-check.json）が、いまの編集のものではない');
console.log(bad.length ? bad.join('\n') : `よし：映像 ${visual.length} 本、字幕 ${caps.length} 枚、${s(q.duration).toFixed(2)} 秒${made}`); process.exit(bad.length ? 1 : 0);
