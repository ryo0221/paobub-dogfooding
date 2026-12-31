// 機体の3Dモデルの検査：組立の文書から部品を形の核で評価し直し、飛行・格納・引き渡しの形態ごとに干渉を調べる。
// PaoBub の Runner と同じ道具（この PC の PaoBub に入っているもの）を使う。3分で終わらなければ失敗にする。
import { spawnSync } from 'node:child_process';
const paobub = process.env.PAOBUB_SRC ?? '/home/user/paobub', tool = process.env.CAD_GATE ?? '/root/gates/cad-gate.mts';
const r = spawnSync(`${paobub}/node_modules/.bin/tsx`, [tool, process.cwd()], { encoding: 'utf8', timeout: 180_000, killSignal: 'SIGKILL', env: { ...process.env, PAOBUB_CAD_KERNEL_DIR: `${paobub}/.data/cad-kernel` } });
process.stdout.write(r.stdout ?? ''); if (r.status !== 0) { console.log(r.error ? `検査が終わりませんでした：${r.error.message}` : (r.stderr ?? '').slice(-1500)); process.exit(1); }
