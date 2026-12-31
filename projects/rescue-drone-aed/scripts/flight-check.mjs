// 飛行計算の再計算：質量の表と計算の前提から、離陸質量・ホバリング出力・電池の余裕・到着時間を独立に計算し直し、要求と照らす。
import { readFileSync } from 'node:fs';
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const fail = []; const ok = (name, pass, detail) => { console.log(`${pass ? 'OK' : 'NG'}  ${name}：${detail}`); if (!pass) fail.push(name); };
const req = read('docs/requirement-list.json').requirement, mass = read('docs/mass-budget.json').mass, calc = read('docs/flight-calc.json');
const m = calc.model;
const need = ['aedMassG', 'rotorCount', 'rotorDiameterM', 'figureOfMerit', 'driveEfficiency', 'airDensity', 'batteryWh', 'usableFraction', 'cruiseSpeedMs', 'cruisePowerRatio', 'avionicsW', 'launchDelayS', 'climbM', 'climbMs', 'descentMs', 'routeKm'];
for (const k of need) if (typeof m?.[k] !== 'number') { console.log(`NG  前提 ${k} が docs/flight-calc.json の model にありません`); process.exit(1); }
const target = (key) => { const r = req.find((x) => x.key === key); if (!r) { console.log(`NG  要求 key=${key} がありません`); process.exit(1); } return { id: r.id, v: Number(r.target) }; };
const total = mass.reduce((s, x) => s + x.massG * x.qty, 0) / 1000;
const aed = mass.find((x) => x.key === 'aed');
const g = 9.80665, area = m.rotorCount * Math.PI * (m.rotorDiameterM / 2) ** 2;
const hover = (total * g) ** 1.5 / Math.sqrt(2 * m.airDensity * area) / m.figureOfMerit / m.driveEfficiency + m.avionicsW;
const cruise = (hover - m.avionicsW) * m.cruisePowerRatio + m.avionicsW;
const climb = m.climbM / m.climbMs, descent = m.climbM / m.descentMs, fly = (m.routeKm * 1000) / m.cruiseSpeedMs;
const arrive = m.launchDelayS + climb + fly + descent;
const out = (hover * (climb + descent) * 2 + cruise * fly * 2) / 3600;
const spare = (m.batteryWh * m.usableFraction - out) / (m.batteryWh * m.usableFraction) * 100;
const R = { payload: target('payload'), takeoff: target('takeoff'), arrival: target('arrival'), route: target('route'), reserve: target('reserve') };
ok('運ぶ AED の質量', aed && aed.massG * aed.qty === R.payload.v && m.aedMassG === R.payload.v, `${R.payload.id} ${R.payload.v} g ／ 質量の表 ${aed?.massG} g ／ 計算の前提 ${m.aedMassG} g`);
ok('離陸質量', total <= R.takeoff.v, `${total.toFixed(2)} kg（${R.takeoff.id} ${R.takeoff.v} kg 以下）`);
ok('片道の距離', m.routeKm >= R.route.v, `${m.routeKm} km（${R.route.id} ${R.route.v} km 以上）`);
ok('到着時間', arrive <= R.arrival.v, `${arrive.toFixed(0)} 秒（${R.arrival.id} ${R.arrival.v} 秒以内）`);
ok('往復後の電池の余裕', spare >= R.reserve.v, `${spare.toFixed(1)} %（${R.reserve.id} ${R.reserve.v} % 以上）`);
const said = { takeoff: total, hover, arrival: arrive, reserve: spare };
for (const [k, v] of Object.entries(said)) { const p = calc.performance.find((x) => x.key === k); ok(`書かれた値 ${k}`, p && Math.abs(Number(p.value) - v) <= Math.max(0.02 * Math.abs(v), 0.05), `表 ${p?.value} ／ 再計算 ${v.toFixed(2)}`); }
if (fail.length) { console.log(`\n合わないもの：${fail.join('、')}`); process.exit(1); }
console.log('\n要求と計算が合っています');
