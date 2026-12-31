// 機体の組立を CAD の核で評価し直し、形態ごとの干渉を調べる（PaoBub の Runner と同じ道具）
// 呼び出しは cad-check.mjs から。PaoBub のリポジトリの場所は PAOBUB_SRC で受け取る
const { readAssembly, evaluateParts, checkForms } = await import(`${process.env.PAOBUB_SRC}/packages/runner/src/cad/check.ts`);
const t0 = Date.now(); const { assembly, files, closure } = readAssembly(process.argv[2]!, 'cad/airframe-model.cad.json');
const ev = await evaluateParts(files); const t1 = Date.now(); let bad = ev.failures.length;
console.log(`${ev.failures.length ? 'NG' : 'OK'}  部品の評価：${files.size} 部品・失敗 ${ev.failures.length} 件（${((t1 - t0) / 1000).toFixed(1)} 秒）`);
if (!bad) for (const f of await checkForms(assembly, closure, ev)) { const n = f.clashes.length + f.incomplete.length + (f.belowGroundMm === null ? 0 : 1); bad += n; console.log(`${n ? 'NG' : 'OK'}  ${f.name}：意図しない干渉 ${f.clashes.length} 件・許した重なり ${f.allowed.length} 件・調べきれないこと ${f.incomplete.length} 件${f.belowGroundMm === null ? '' : `・地面より ${f.belowGroundMm} mm 下`}`); for (const c of f.clashes.slice(0, 8)) console.log(`    ${c.a} × ${c.b} ${c.depthMm} mm`); }
console.log(`全体 ${((Date.now() - t0) / 1000).toFixed(1)} 秒`); process.exit(bad ? 1 : 0);
