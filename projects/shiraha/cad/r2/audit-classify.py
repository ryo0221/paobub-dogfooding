"""OEP の全件監査（scripts/cad-interference-audit）の pairs.csv を読み、組ごとの分類と根拠を書き足す。
使い方: python3 audit-classify.py <出力.csv> <pairs.csv>...
分類の決まりに当てはまらない組は「未分類」と書き、終了コード 1 で終わる（新しい重なりを見落とさないため）。"""
import csv, re, sys

SIDE = r'(-[lr])?$'
# (部品A, 部品B, 分類, 出どころ, 根拠, 意図した接触の深さの上限 mm)
RULES = [
    (r'torso', r'thigh' + SIDE, '意図した接触', 'r2', '股の軸（半径 300 mm の円柱）がももの芯に入る。もも側の軸穴はまだ形にしていない。差し込みは 373 mm（軸の端 x 1.110 m − ももの内側の面 x 0.737 m）、脚を 6° 開くと円柱の縁で約 31 mm 増える', 420),
    (r'shin' + SIDE, r'foot' + SIDE, '意図した接触', 'r2', '足首の球（半径 270 mm）が足の受けに入る。受けのくぼみはまだ形にしていない。球の下の端 z 1.38 m と足の上の面 z 1.54 m の差が 160 mm', 170),
    (r'neck1', r'neck2', '意図した接触', '元', '首の伸び縮み。外筒の中を内筒が動く。筒の中空は形にしていない', None),
    (r'neck2', r'neck3', '意図した接触', '元', '首の内筒が首の根元に入る。受けの穴は形にしていない', None),
    (r'tail', r'tail-comb', '意図した接触', '元', '尾の芯に尾羽の櫛の軸が付く取り付け部', None),
    (r'rectrix-\d+-[lr]', r'tail-comb', '不具合', '元', '尾羽の根元は受けに入る設計だが、羽の面が櫛の棒も横切る。棒に羽の溝が要る', None),
    (r'flight-feather-1-[lr]', r'wing-[lr]', '不具合', '元', '風切羽 1 番の軸が、受けのほかに脇の雨覆いにも入る', None),
    (r'flight-feather-\d+-[lr]', r'(wing|carpus)-[lr]', '意図した接触', '元', '風切羽の軸が受けと回転の軸に入る', None),
    (r'fore-[lr]', r'upper-[lr]', '不具合', '元', '前腕の外装と肘の後ろの覆いが上腕に入る。肘の逃げが要る', None),
    (r'fore-[lr]', r'hand-[lr]', '不具合', '元', '手首の継手のほかに、手のひらと手の甲の板も前腕に入る', None),
    (r'torso', r'upper-[lr]', '不具合', '元', '上腕の外装が胸の殻に入る。肩の逃げが要る', None),
    (r'torso', r'wing-[lr]', '不具合', '元', '翼を外套にする途中（SP-03）で、翼の付け根が胸と背の板に入る', None),
    (r'foot-[lr]', r'rear-toe-[lr]', '不具合', '元', '後ろの指の付け根が足の芯のほかに、かかとの縁と板にも入る', None),
    (r'foot-[lr]', r'toe-\d-[lr]', '意図した接触', '元', '前の指の付け根が足の芯に入る軸の部分', None),
]

def classify(a, b, depth):
    a, b = a.removeprefix('c-'), b.removeprefix('c-')
    for ra, rb, kind, src, why, limit in RULES:
        if (re.fullmatch(ra, a) and re.fullmatch(rb, b)) or (re.fullmatch(ra, b) and re.fullmatch(rb, a)):
            if limit is not None and depth > limit:
                return '不具合', src, f'意図した深さ {limit} mm を超えた（{why}）'
            return kind, src, why
    return '未分類', '', ''

def main(out, paths):
    worst = {}
    for p in paths:
        with open(p, encoding='utf-8-sig') as f:
            for r in csv.DictReader(f):
                k, d = (r['部品A'], r['部品B']), float(r['最大の深さmm'] or 0)
                v = float(r['最大の体積cm3'] or 0)
                n = int(r['重なる形態の数'])
                o = worst.setdefault(k, dict(a=r['名前A'], b=r['名前B'], d=-1, v=0, n=0, form=''))
                o['n'] += n
                o['v'] = max(o['v'], v)
                if d > o['d']:
                    o['d'], o['form'] = d, r['最大になる形態']
    bad = 0
    with open(out, 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.writer(f)
        w.writerow(['部品A', '部品B', '名前A', '名前B', '重なる形態の数', '最大の深さmm', '最大になる形態', '最大の体積cm3', '出どころ', '分類', '設計上の根拠'])
        for (a, b), o in sorted(worst.items(), key=lambda x: -x[1]['d']):
            kind, src, why = classify(a, b, o['d'])
            bad += kind == '未分類'
            w.writerow([a, b, o['a'], o['b'], o['n'], o['d'], o['form'], o['v'], src, kind, why])
            if kind == '未分類':
                print('未分類', a, b, o)
    print(len(worst), '組、未分類', bad)
    return bad

sys.exit(1 if main(sys.argv[1], sys.argv[2:]) else 0)
