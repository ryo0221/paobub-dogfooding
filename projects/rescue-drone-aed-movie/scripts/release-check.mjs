// 完成動画の検査：今の編集から書き出したものか、規格と長さが合うか
import { createHash } from 'node:crypto'; import { readFileSync } from 'node:fs'; import { execFileSync, spawnSync } from 'node:child_process';
const bad = [], sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex'); const r = JSON.parse(readFileSync('release/render.json', 'utf8')); const t = JSON.parse(readFileSync('video/timeline.json', 'utf8'));
if (r.timelineSha256 !== sha('video/timeline.json')) bad.push('編集を直したあと、書き出し直していない'); if (r.videoSha256 !== sha('release/video.mp4')) bad.push('書き出しの記録と動画が違う');
const p = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', 'release/video.mp4'])); const v = p.streams.find((x) => x.codec_type === 'video'), a = p.streams.find((x) => x.codec_type === 'audio'); const want = t.sequence.duration.value / t.sequence.duration.timescale;
if (!v || v.width !== 1920 || v.height !== 1080 || v.codec_name !== 'h264') bad.push('映像が H.264 の 1920×1080 でない'); if (!a) bad.push('音がない'); if (Math.abs(Number(p.format.duration) - want) > 0.2) bad.push(`長さが違う：動画 ${p.format.duration} 秒、編集 ${want} 秒`);
const frames = Number(JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=nb_read_packets', '-of', 'json', 'release/video.mp4'])).streams[0].nb_read_packets);
if (v?.r_frame_rate !== '30/1') bad.push(`30 fps でない：${v?.r_frame_rate}`); if (frames !== Math.round(want * 30)) bad.push(`コマ数が違う：動画 ${frames}、編集 ${Math.round(want * 30)}`); if (a && a.codec_name !== 'aac') bad.push(`音が AAC でない：${a.codec_name}`);
// 音の大きさ：声が主役（統合 −16 LUFS 前後・最大 −1.5 dBTP 以下）
const loud = JSON.parse(/\{[^{}]*\}\s*$/.exec(spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', 'release/video.mp4', '-vn', '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], { encoding: 'utf8' }).stderr.trim())?.[0] ?? '{}'), lufs = Number(loud.input_i), peak = Number(loud.input_tp);
if (!(Math.abs(lufs + 16) <= 1)) bad.push(`音の大きさが −16±1 LUFS でない：${loud.input_i}`); if (!(peak <= -1.5)) bad.push(`音の最大が −1.5 dBTP を超える：${loud.input_tp}`);
console.log(bad.length ? bad.join('\n') : `よし：${p.format.duration} 秒、${v.r_frame_rate.split('/')[0]} fps・${frames} コマ、${a.codec_name}、${lufs} LUFS・最大 ${peak} dBTP`); process.exit(bad.length ? 1 : 0);
