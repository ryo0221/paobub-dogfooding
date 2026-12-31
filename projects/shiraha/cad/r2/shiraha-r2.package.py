"""OEP のモーション制作へ渡す一式を作る。使い方: python3 shiraha-r2.package.py <案> [<出力フォルダ>]
1. shiraha-r2-<案>.joints.json：全関節の定義・可動域、新旧の部品と関節の対応、形態別の拘束（組立から計算する）
2. 出力フォルダを渡したとき：組立・全部品・表をコピーし、manifest.json に sha256 を書く"""
import hashlib, json, math, os, shutil, sys

os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'))
opt = sys.argv[1]
load = lambda p: json.load(open(p, encoding='utf-8'))
paths = [f'cad/r2/shiraha-r2-{opt}.cad.json', f'cad/r2/shiraha-r2-{opt}-humanoid.cad.json']
N, NH, O = load(paths[0]), load(paths[1]), load('cad/shiraha.cad.json')
deg = lambda r: round(math.degrees(r), 3) + 0.0

def lim(j):
    return {l['of']: ([deg(l['min']), deg(l['max'])] if l['of'].startswith('angle') else [l['min'], l['max']]) for l in j.get('limits', [])}
def vals(v):
    return {k: (deg(x['literalRad']) if 'literalRad' in x else x['literalMm']) for k, x in v.items()}
def side(e):
    return ''.join(e.get('componentPath', [])) or e.get('componentId')
def origin(j):
    return [round(x['literalMm'], 3) for x in j['parent']['offset']['translation']]
def rot(j):
    return [round(x, 6) for x in j['parent']['offset']['rotation']]

old = {j['id']: j for j in O['joints']}
joints = []
for j in N['joints']:
    o = old.get(j['id'])
    ch = []
    if not o:
        ch = ['新しい関節']
    else:
        if o['type'] != j['type']: ch.append(f"種類 {o['type']} → {j['type']}")
        if side(o['child']) != side(j['child']): ch.append(f"子 {side(o['child'])} → {side(j['child'])}")
        if side(o['parent']) != side(j['parent']): ch.append(f"親 {side(o['parent'])} → {side(j['parent'])}")
        if origin(o) != origin(j): ch.append(f'中心 {origin(o)} → {origin(j)} mm')
        if lim(o) != lim(j): ch.append(f'可動域 {lim(o)} → {lim(j)}')
        if vals(o.get('values', {})) != vals(j.get('values', {})) and not ch: ch.append('基準の値だけ変更')
    joints.append(dict(id=j['id'], name=j['name'], old=j['id'] if o else None, change='、'.join(ch) or None, type=j['type'],
                       parent=side(j['parent']), child=side(j['child']), originMm=origin(j), frameRotationXyzw=rot(j), range=lim(j)))
src = lambda d: {c['id']: next(p for p in d['parts'] if p['id'] == c['partId'])['source'] for c in d['components']}
so, sn = src(O), src(N)
nm = {c['id']: c.get('name') for c in N['components']}
parts = [dict(id=c, name=nm[c], new=s['artifactId'], old=so.get(c, {}).get('artifactId'), contentHash=s['contentHash'],
              change='新規' if c not in so else ('形を変更' if so[c]['contentHash'] != s['contentHash'] else None)) for c, s in sn.items()]

# 形態別の拘束：段階ごとに全形態の値を見て、値が 1 つしかない軸を固定、動く軸を経路として書く
phase = {'Flight': [c for c in N['configurations'] if c['name'].startswith('FM-01')],
         'Transformation': [c for c in N['configurations'] if c['name'].startswith(('SP-', 'FM-02'))]}
LEG = ('j-hip-', 'j-knee-', 'j-foot-')
def axes(cs):
    out = {}
    for c in cs:
        for k, v in c['values'].items():
            if k.startswith(LEG):
                for a, x in v.items(): out.setdefault((k, a), []).append(round(x['literalRad'], 9))
    return out
fixed = {}
for p, cs in phase.items():
    fixed[p] = [dict(joint=k, axis=a, rad=x[0], deg=deg(x[0])) for (k, a), x in sorted(axes(cs).items()) if len(set(x)) == 1 and (p == 'Flight' or k.startswith('j-knee-flex') or k.startswith('j-foot'))]
for p in ('Humanoid', 'Landing', 'Standing/Walking'):
    fixed[p] = [dict(joint=f'j-knee-{s}', axis='angle', rad=0.0, deg=0.0) for s in 'lr']
stow = {c['id']: {k: vals(c['values'][k]) for k in c['values'] if k.startswith(LEG)} for c in N['configurations'] if c['name'].startswith(('FM-01', 'SP-', 'FM-02'))}
ids = [c['id'] for c in N['configurations']] + [c['id'] for c in NH['configurations'] if c['id'] not in {x['id'] for x in N['configurations']}]
doc = dict(
    schema='shiraha-r2-joint-map/0.2', assembly=paths, base='cad/shiraha.cad.json',
    status='外観は採用（Ryo 2026-12-27）。機械設計の正式受け入れは保留。元の組立には統合しない',
    units=dict(length='mm', angle='deg（CAD の値と fixedAxesByForm.rad は rad）'),
    notes=['人の形の座標：z が上、正面が −y、+x が左。',
           '収納 j-knee は負（−150〜0°）、人の膝の屈曲 j-knee-flex は正（0〜130°）。人の形の動きでは j-knee を 0° に固定する。',
           '股 j-hip の angle3 は負で ももが前へ上がる。angle2 が開き、angle がひねり。',
           '尾 j-tail は人の形では 0° の近くに保つ。+5° で尾の櫛が胴に、−48° で尾羽がももに当たる。',
           '可動域は関節単体の範囲。組み合わせた姿勢での干渉は別に検査する。'] + ([
               '腕 j-arm：angle がひねり、angle2 が横へ上げる（左は負）、angle3 は負で前へ上げる。横に 30° より大きく上げたまま前へ 60° より大きく上げると胸に当たる（README の表）。',
               'ひじ j-elbow は負が前、正が後ろ。'] if opt == 'H2' else []),
    forms=dict(assembliesTotal=len(N['configurations']) + len(NH['configurations']), distinct=len(ids),
               note='37 は 2 つの組立の形態の数。FM-01・FM-01（扇）・FM-02 は両方に入っているので、別々の形態は 34'),
    joints=joints, parts=parts, fixedAxesByForm=fixed, transformationPath=stow,
    freeRanges={'Landing': {'j-knee-flex-l/r': [30, 126], 'j-hip-l/r.angle3': [-92, 13], 'j-foot-l/r.angle': [-55, 50]},
                'Standing/Walking': {'j-knee-flex-l/r': [0, 90]}, 'note': '静止の形態で確かめた値の範囲。範囲の中のすべての組み合わせを検査したものではない'})
json.dump(doc, open(f'cad/r2/shiraha-r2-{opt}.joints.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(joints), '関節', sum(1 for j in joints if j['change']), '変更;', len(parts), '部品', [p['id'] for p in parts if p['change']], '形態', len(ids), {k: len(v) for k, v in fixed.items()})

if len(sys.argv) > 2:
    out = sys.argv[2]
    extra = [f'cad/r2/shiraha-r2-{opt}.{x}' for x in ('joints.json', 'poses.json', 'audit.csv', 'mass.csv', 'loads.json')] + ['cad/r2/README.md', 'cad/r2/mass-spec.json']
    extra = [f for f in extra if os.path.exists(f)]
    files = sorted(set(paths + extra + [p['source']['artifactId'] for d in (N, NH) for p in d['parts']]))
    man = {}
    for f in files:
        os.makedirs(os.path.dirname(f'{out}/{f}'), exist_ok=True)
        shutil.copyfile(f, f'{out}/{f}')
        man[f] = hashlib.sha256(open(f, 'rb').read()).hexdigest()
    json.dump(dict(commit=os.popen('git rev-parse HEAD').read().strip(), repository='ryo0221/paobub-dogfooding', root='projects/shiraha', files=man), open(f'{out}/manifest.json', 'w'), indent=1)
    print(len(files), 'ファイル →', out)
