# 119番から、AEDが空を飛んでくる（救命ドローンの開発）

AED を運ぶ救命ドローンを、要求から町への提案まで、PaoBub のひとつの Project で開発した記録です。
工程の状態と成果物のファイルは `workflow.json` にあります。工程の定義は、この Project のために作った「救命ドローンの開発」（`definition.json`）です。

会社（そらAED開発室）・町（みさき町）・人物・AED の機種は、すべて架空です（実在の会社・製品・自治体とは関係ありません）。
性能は計算上の値で、実機では飛ばしていません。この記録は、航空や医療機器の安全評価の代わりではありません。

![重い AED に変えると、48 項目が要確認になる](assets/04-48-items.jpg)

## 何をしたか

作業役と確かめ役は Codex の GPT-6.3 Astra（xhigh）です。3 人の登場人物（責任者・救急医・消防）の発言と承認は、Claude が演じました。

| 工程 | 成果物 | 中身 |
| --- | --- | --- |
| 任務と要求 | `docs/requirement-list.json` | 119 番から 4 分以内に 3 km 先へ、など要求 12 |
| 機体 | `cad/airframe-model.cad.json`・`docs/mass-budget.json` | 54 部品・53 関節の 3D モデル。飛行・格納・引き渡しの 3 つの形で干渉 0。腕の強度は安全率 5.93（仮の許容 120 MPa） |
| 電装と飛行性能 | `schematic/power-circuit.json`・`docs/flight-calc.json` | 30 部品・61 配線の回路図と、時間・電力・残量の計算 |
| 運用 | `geo/coverage-map.geo.json`・`docs/operation-plan.json` | 町の地図（12 集落のうち 10 が圏内）と、中止の条件つきの 16 の手順 |
| 導入の提案 | `slides/pitch-deck.slide.json`・`docs/claim-list.json` | 町長と議会に見せる 6 枚と、主張ごとの根拠（[PDF](assets/proposal-slides.pdf)） |

見どころは 2 つです。

- 最初の計算は 249 秒で、4 分に約 9 秒足りませんでした。作業役はそのまま報告し、人が準備の時間と上昇・降下の速さを決め直して 231 秒になりました。
- 全工程を受け入れた後、AED を 1.1 kg から 1.8 kg に変えました。PaoBub が 48 項目を「要確認」にし、直して承認し直すたびに 40 → 21 → 6 → 0 と減りました。電池の電流が上限を超えたので、巡航の電力を約 13% 下げることを「試作で確かめる目標」として承認しています。

## 置いたもの

- `workflow.json`・`definition.json`・`docs/`・`cad/`・`schematic/`・`geo/`・`slides/`・`trace/`・`scripts/`・`analysis/`：Project の main の中身です。
- 機体のゲート（`scripts/cad-check.mjs`）を別の PC で流すときは、環境変数 `PAOBUB_SRC` に PaoBub のリポジトリ（`npm ci` と形の核の取得まで済んだもの）の場所を渡します。
- `assets/`：静止画と、提案スライドの PDF です。
- `promo/`：[デモ動画](promo/demo.mp4)（4 分 31 秒。容量を抑えた 1080p）と、説明文・日本語の字幕です。
- `tools/`：画面の録画、町を飛ぶ 3D 映像、動画の組み立てのスクリプトです。中のパスは撮影に使った作業場所のままです。
- [findings.md](findings.md)：見つかった不具合と使いにくさ 21 件です（14〜21 は動画作りで見つかったもの）。

デモ動画の構成・語り・字幕・図・編集と、町を飛ぶ映像は、PaoBub の外で Claude が作りました。
