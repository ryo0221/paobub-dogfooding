#!/usr/bin/env python3
"""漫画ページ（ラフ・線画・仕上げ）の記録を、成果物の見出しの順に書く：assets/{EP}/{kind}-record.json。
Design 原稿の「記録」のフレームに入る（build-design.py）。中身は assets/{EP}/{kind}/{kind}.json（道具・参照・sha256）から作る。
usage: records.py {rough|ink|finish}
"""
import hashlib, json, os, sys
EP = os.environ.get('EP', 'ep01'); EPN = int(EP[2:])  # 話（ep01・ep02…）。ページは 1 話 8 ページずつ

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
kind = sys.argv[1]
sb = json.load(open(f'{ROOT}/docs/storyboard-pages.json'))
cs = {r['id']: r['name'] for r in json.load(open(f'{ROOT}/docs/character-sheet.json'))['rows']}
rec = json.load(open(f'{ROOT}/assets/{EP}/{kind}/{kind}.json'))
sha = lambda p: hashlib.sha256(open(f'{ROOT}/{p}', 'rb').read()).hexdigest()[:12]
pages = sb['page'][(EPN - 1) * 8:EPN * 8]
pan = {pg['id']: [p for p in sb['panel'] if p['in'] == pg['id']] for pg in pages}
figs = {}
for f in sb['figure']: figs.setdefault(f['in'], []).append(f)
SHEET = {'CH-01': 'nemu', 'CH-02': 'suzu', 'CH-03': 'takeshi', 'CH-04': 'reika', 'CH-05': 'tanahashi'}
TOOL = rec['tool']
NP = len(rec['panels'])
SCN = sorted({p['描くシーン'] for pg in pages for p in pan[pg['id']] if p.get('描くシーン')})
RETAKE = [p for p, v in sorted(rec['panels'].items()) if v.get('retakes')]
NOTE_FIX = {'ep01': '生徒会室の8コマ（部室の家具が入った）、PN-010（すずの髪型）を描き直した（記録の retakes）'}
LIC = '出典：自作（このプロジェクトの 3D の舞台・設定画・前の段階の絵だけを渡した。外部の作品・写真は渡していない）。利用条件：このプロジェクトの作品に使う'


def per_page(fn):
    return '\n'.join(f"{pg['id']}（{pg['name'].split('：')[-1]}）：" + fn(pg) for pg in pages)


def ids(pg): return '・'.join(p['id'] for p in pan[pg['id']])


def who_in(pg):
    s = []
    for p in pan[pg['id']]:
        for f in figs.get(p['id'], []):
            if f['who'] not in s: s.append(f['who'])
    return s


# 生成に渡した 3D のカメラの絵（下絵）の固定した版：コマごとの sha256（RV-121。道筋だけでは版が決まらない）
def underlays(pg): return '・'.join(f"{p['id']} sha256 {sha(f'assets/{EP}/stage/underlay/' + p['id'] + '.jpg')}…" for p in pan[pg['id']])


sheets = '、'.join(f"{cs[c]}（assets/character/{SHEET[c]}.png sha256 {sha(f'assets/character/{SHEET[c]}.png')}…）" for c in SHEET)
if kind == 'rough':
    title = f'第{EPN}話 ラフの記録'
    sections = [
        ('ページごとのラフ', per_page(lambda pg: f"{ids(pg)}。コマの ID と枠はネームのまま。人物の配置（FG）ごとに、3D の舞台で決めたアングル・ポーズで描いた。同じ絵を別のコマで使ったところは無い。仮の吹き出しは、3D で写る頭の位置と線画の人物の線を避けて置いた（tools/pages/compose.py）")),
        ('使う資料', per_page(lambda pg: '設定画：' + '、'.join(cs[c] for c in who_in(pg)) + f"。3D の舞台のカメラの絵（assets/{EP}/stage/underlay/<コマ>.jpg）の固定した版：{underlays(pg)}。作画の方法：3D の下絵をもとに AI（Codex）で描く") + f"\n設定画の固定した版：{sheets}"),
        ('レイヤー', f"どのページも LY-01 下描き（3D のカメラの絵を薄く、その上に AI のラフ）と、仮の LY-07 吹き出し・LY-08 文字。\nAI の提案を採ったレイヤー：LY-01 のラフの絵（全{NP}コマ）。人が描いた・直したレイヤーは無い。作者の確認で直した所：{NOTE_FIX.get(EP) or ('、'.join(RETAKE) + 'を描き直した（記録の retakes）' if RETAKE else 'なし')}。\n道具と版：{TOOL}。渡した参照：1枚目に 3D のカメラの絵、続けてそのコマの人物の設定画（上の固定した版）。コマごとの生の出力の sha256・プロンプト：assets/{EP}/rough/rough.json と prompts/。\n{LIC}"),
    ]
elif kind == 'ink':
    nobg = [p for p, v in sorted(rec['panels'].items()) if not v['layers'].get('bg')]
    fx = [p for p, v in sorted(rec['panels'].items()) if v['layers'].get('fx')]
    title = f'第{EPN}話 線画の記録'
    sections = [
        ('ページごとの線画', per_page(lambda pg: f"{ids(pg)}。ラフをなぞり、3D のカメラの絵で部屋の遠近と家具の比率を合わせた")),
        ('レイヤー', f"どのページも LY-01 下描き（ラフと 3D の絵。非表示で残す）・LY-02 背景・LY-05 線画。LY-06 効果は効果の線のあるコマだけ（{'・'.join(fx)}）。\n分け方：AI に三色のペン（黒＝人物、青＝背景、赤＝効果）で描かせ、色で分けた（tools/art/panel-assets.py）。\n人物の後ろに隠れる背景の線は残っていない（画作りガイドの「隠れる部分はマスクで隠し、消さない」と違う）。理由：AI は1枚の絵として描くので、人物の後ろの背景の線ははじめから描かれず、色で分けても残る線が無い。背景を動かすときは、LY-01 に残した 3D のカメラの絵から描き足す。\n線画の段階では、黒い髪・黒い持ち物（本の表紙など）の塗りつぶし（ベタ）を LY-05 線画に含めたまま置く（LY-03 ベタにまとめている）。理由：AI は黒のペンで人物と塗りを1枚に描くので、線画の段階では分けられない。仕上げの段階で、塗りつぶしの面を LY-03 ベタへ移す（tools/art/panel-assets.py の finish）。\nAI の提案を採ったレイヤー：LY-02・LY-05・LY-06（全{NP}コマ）。人が描いた・直したレイヤーは無い。\n道具と版：{TOOL}。渡した参照：1枚目にそのコマのラフ（assets/{EP}/rough/panels、rough.json の sha256）、2枚目に 3D のカメラの絵（固定した版はラフの記録の「使う資料」のコマごとの sha256）、続けて設定画（{sheets}）。生の出力の sha256・プロンプト：assets/{EP}/ink/ink.json と prompts/。\n{LIC}"),
        ('背景の線の無いコマ', ('\n'.join(f'{p}：理由を書く' for p in nobg) if nobg else f'なし。{NP}コマすべてに背景の線がある（寄りのコマも、部屋の窓・棚・廊下の線を残した）。') + f'\n続く状態：脚本の「続く状態」（{SCN[0]}〜{SCN[-1]}：' + ('れいかの腕章、入部届の判子の有無、こたつの席順、湯のみの数、光の向きなど' if EP == 'ep01' else 'れいかの腕章とバインダー、こたつの席順、名札・ベル・看板の出入り、湯のみの数、光の向きなど') + '）を、コマごとの説明に入れて描かせた（assets/' + EP + '/continuity.json）。'),
    ]
else:
    title = f'第{EPN}話 仕上げの記録'
    sections = [
        ('ページごとの仕上げ', per_page(lambda pg: f"{ids(pg)}。白黒。ベタは黒髪（ねむ・すず・れいか・棚橋先生）、トーンは網点1種類を制服と影に。たけしは黒を使わず薄いトーン（AR-08）")),
        ('レイヤー', f"どのページも LY-02 背景・LY-03 ベタ・LY-04 トーン・LY-05 線画・LY-06 効果（効果の線のあるコマ）・LY-07 吹き出し・LY-08 文字。LY-01 下描きは非表示で残す。\n分け方：AI の仕上げの絵と線画の差から、増えた濃い所をベタ、中間をトーンに分けた（tools/art/panel-assets.py）。\nLY-02 背景は線画の LY-02 をそのまま使う（人物の後ろに隠れる線が無い理由は線画の記録）。\n原稿（docs/finished-pages.json）では、コマごとに LY-01〜LY-08 を別のグループ（ID は「PN-xxx-LY0n」）として残している。ページの絵は、それを重ねて描いたもの。\nまとめているところとその理由：LY-04 トーンには、仕上げの絵の線が線画の線からずれた所の線が少し混じる（線画との差で分けるので、ずれた線は差に残る）。効果の線を AI が黒のペンで描いたコマ（PN-015 の驚きの印など）では、その線が LY-05 線画に入っている（色で分けたため）。どちらも重ねた絵は同じなので、出力には影響しない。\nAI の提案を採ったレイヤー：LY-02〜LY-06。人が置いたレイヤー：LY-07 吹き出し・LY-08 文字（台詞は脚本の DL から引用、写植の記録は lettering-record）。\n道具と版：{TOOL}。渡した参照：そのコマの線画（assets/{EP}/ink/panels、ink.json の sha256）だけ。生の出力の sha256・プロンプト：assets/{EP}/finish/finish.json と prompts/。\n{LIC}"),
    ]
json.dump({'title': title, 'sections': sections}, open(f'{ROOT}/assets/{EP}/{kind}-record.json', 'w'), ensure_ascii=False, indent=1)
print(kind, [s[0] for s in sections])
