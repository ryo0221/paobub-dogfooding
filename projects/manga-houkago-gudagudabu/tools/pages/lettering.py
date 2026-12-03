#!/usr/bin/env python3
"""写植の記録（docs/lettering-record.json）を、仕上げの吹き出し（compose.py の balloons.json）に合わせて書き直す。
台詞の引用・話す人物・書体・組み方とその理由は今の行を引き継ぎ、文字の組み・大きさ・図形の ID・置き方だけを新しくする。
usage: lettering.py BALLOONS_JSON
"""
import json, os, sys

VERTICAL = os.environ.get('WRITING', 'vertical') == 'vertical'  # compose.py と同じ
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
bl = json.load(open(sys.argv[1]))
p = f'{ROOT}/docs/lettering-record.json'
doc = json.load(open(p))
by_dl = {r['台詞']: r for r in doc['rows']}
mine = {r['page'] for r in bl}
keep = [r for r in doc['rows'] if r['ページ'] not in mine]  # ほかの話の行はそのまま残す
TEMPLATE = {k: doc['rows'][0][k] for k in ('書体', '組み方', '組み方の理由', '台詞の版')} if doc['rows'] else {}
NAMES = {'CH-01': 'ねむ', 'CH-02': 'すず', 'CH-03': 'たけし', 'CH-04': 'れいか', 'CH-05': '棚橋先生'}
FACE_NOTE = {  # 3D の頭の丸に掛かると出たが、線画で見て顔は隠していない所（作者が確かめる）
}
rows, n = [], max([int(r['id'][3:]) for r in keep if r['ページ'] < min(mine)] or [0])
for r in bl:
    for b in r['balloons']:
        n += 1
        old = by_dl.get(b['dl'], {})
        gid = f"{r['panel']}-LY07-{b['dl']}"
        row = dict(old) if old else {**TEMPLATE, '話す人物': NAMES.get(b['who'], b['who']), '台詞の全文': ''.join(b['lines'])}
        row.update({
            '台詞の全文': b['text'],  # 脚本の台詞（compose.py が script-doc.md から読む）
            'id': f'BL-{n:03d}', 'ページ': r['page'], 'コマ': r['panel'], '台詞': b['dl'],
            '組み方': '縦書き（行は右から左へ）' if VERTICAL else '横書き',
            '組み方の理由': ('画作りガイドと作者の依頼のとおり。Design の文字の writingMode: vertical-rl で組む（2026-11-22、作者が「Design に縦書きを足す」を選び、Editor Platform に縦書きが既にあった）。看板・名札など絵の中の字は横書きのまま'
                        if VERTICAL else row.get('組み方の理由', '')),
            '書体': '源暎アンチック v6（GenEi Antique v6、通常版 GenEiAntiqueNv6-M.ttf、Ver 6.0a。配布元 okoneya.jp、SIL Open Font License 1.1。assets/fonts/）。作者が決めた（2026-11-22）',
            '文字の大きさ': '34（全ページ同じ）', '文字の組み': '／'.join(b['lines']),
            '吹き出しの形': ('雲形（心の声）、話す人物へ向けた小さな丸2つ' if b.get('thought') else 'なめらかな楕円形、話す人物へ向けたしっぽ（吹き出しの縁から短く出し、頭の手前で止める）') if b.get('tail') else ('雲形（心の声）、しっぽ無し' if b.get('thought') else 'なめらかな楕円形、しっぽ無し（話す人物がコマに写らないか、同じ人物の前の吹き出しに続く）'),
            '図形': [f'{gid}-shape', f'{gid}-text'],
            '置き方': ('人物の頭（3D の舞台で写る位置）と線画の人物の線を避けて置いた（tools/pages/compose.py）。'
                    + ('3D の頭の丸には掛かるが、寄りのコマで顔ではなく胸元に置いた。作者が確かめる' if b.get('overlap') else '')),
        })
        row['name'] = f"BL-{n:03d} {row.get('話す人物', b['who'])}の吹き出し（{b['dl']}）"
        rows.append(row)
missing = [d for d in by_dl if d not in {r['台詞'] for r in rows} and by_dl[d]['ページ'] in mine]
doc['rows'] = sorted(keep + rows, key=lambda r: (r['ページ'], int(r['id'][3:])))
# 照合（確かめ役が全部の台詞・全部の吹き出しを読み直さなくてよいように、道具で数えた結果を置く）
import re
script_dl = sorted(set(re.findall(r'DL-\d{3}', open(f'{ROOT}/docs/script-doc.md').read())))
in_balloon = {r['台詞'] for r in doc['rows']}
terms = json.load(open(f'{ROOT}/docs/term-dictionary.json'))['rows']
bad = [{'吹き出し': r['id'], '用語': t['id'], '使わない表記': w} for r in doc['rows'] for t in terms for w in t.get('使わない表記', []) if w and w in (r.get('台詞の全文', '') + r.get('文字の組み', '').replace('／', ''))]
doc['照合'] = {
    '脚本の台詞': len(script_dl), '吹き出しに入れた台詞': len(in_balloon & set(script_dl)),
    '吹き出しに入れていない台詞': [d for d in script_dl if d not in in_balloon],
    '吹き出しの文字にある、辞書で使わないと決めた表記': bad,
    '照合の仕方': 'tools/pages/lettering.py：脚本（docs/script-doc.md）の DL の ID を全部拾い、写植の記録の行の「台詞」と突き合わせた。用語の辞書（docs/term-dictionary.json）の全部の「使わない表記」を、全部の吹き出しの「台詞の全文」と「文字の組み」から探した。',
}
json.dump(doc, open(p, 'w'), ensure_ascii=False, indent=1)
print('balloons', len(rows), 'dialogue lines without a balloon:', missing)
