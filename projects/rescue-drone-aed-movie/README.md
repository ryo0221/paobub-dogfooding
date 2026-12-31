# 85 秒の紹介動画を、PaoBub の中で作った記録

[救命ドローンの開発](../rescue-drone-aed/)の紹介動画「空飛ぶAED」（[release/video.mp4](release/video.mp4)、85 秒）を、PaoBub のひとつの Project で作りました。会社・町・人物・機体・AED の機種は架空で、実機は飛ばしていません。

| 工程 | 作ったもの |
| --- | --- |
| 企画と台本 | `docs/`（伝えること・台本・表現の案） |
| 絵コンテ | `slides/storyboard.slide.json`・`docs/shot-list.json` |
| 素材と音声 | 14 カット・読み上げ・音楽（一覧は `docs/material-list.json`。容量のため本体は置いていません） |
| 編集 | `video/timeline.json`（映像 14 本・字幕 31 枚）と、字幕と絵の重なりの点検 `video/caption-check.png` |
| 書き出しと公開の準備 | `release/`（動画・字幕・公開文・書き出しの記録）・`docs/quality-check.json` |

- 作業役と確かめ役は Codex の GPT-6.3 Astra（xhigh）です。登場人物の指示と承認は Claude が演じました。
- 3D の町・機体の映像と画面の録画は、前の動画の撮影素材です（Claude が用意）。工程の定義とゲート（`scripts/`）も Claude が用意しました。
- 字幕 2 枚の文の終わりは、人の役で PaoBub の動画の Editor から直しました。
- 素材の本体が無いので、このフォルダーだけでは編集と書き出しの検査（`scripts/`）は通りません。
- 作っている間に見つかった不具合は [findings.md](../rescue-drone-aed/findings.md) の 14〜21 です。

---

以下は、作業役に渡した Project の README です。

## 「空飛ぶAED」紹介動画の制作（架空の題材）

登場する会社・町・人・AED の機種は架空です。救命の統計だけは本物の数字を使います。

## 素材（`footage/`、1920×1080・30 fps・音なし）

| ファイル | 秒 | 写っているもの |
|---|---:|---|
| film-aerial | 7 | 3D の町。空から見下ろす |
| film-takeoff | 8 | 3D。基地から機体が飛び立つ |
| film-chase-1 / film-chase-2 | 7 / 8 | 3D。飛ぶ機体を追う |
| film-drop | 11 | 3D。AED をロープで降ろす |
| film-range | 7 | 3D。基地から届く範囲の円 |
| film-studio | 14 | 機体の 3D。前半は一周、後半は腕の開閉 |
| fem-arm | 9 | 腕の強度計算の結果（色） |
| screen-ai-working | 25 | PaoBub の画面。AI が「任務と要求」を作っている |
| screen-cad-editor | 32 | PaoBub の CAD エディターで機体を開いている |
| screen-schematic | 12 | PaoBub の回路図 |
| screen-human-chooses | 30 | 人が AI の問いに答えを選んでいる |
| screen-approve-change | 40 | AED を 1.8 kg に変えた要求を、人が承認する |
| screen-ripple-48 | 28 | 変更が広がり、48 項目に「要確認」の印が付いた画面 |
| screen-ripple-zero | 17 | 作り直しと承認のあと、印が 0 になった画面 |
| screen-slides | 16 | 町への提案のスライド |

`facts/` は、機体を設計した Project「空飛ぶAED」で受け入れた要求・質量・飛行性能・手順です。

## 使える道具

- `ffmpeg` / `ffprobe`（libx264、libvpx-vp9、aac、libopus。`subtitles` フィルターも可）
- `/root/v/venv/bin/python`：`pyopenjtalk`（日本語の読み上げ。`pyopenjtalk.tts(文, speed=…)` が 48 kHz の波形を返す）、`numpy`、`PIL`、`fontTools`（上の ttc から日本語の書体を1つの otf に取り出せる）
- 日本語の字：`/usr/share/fonts/opentype/noto/NotoSansCJK-*.ttc`
- `node`（PaoBub の外への通信はしない）
