# AIラボ（3D）

AI のエージェントの稼働状況を、3D の研究所の中の研究員の動きで表示する公開サイトである。

**公開ページとリンク**

<!-- readme-links:start -->
- サイト：[AI ラボ（3D）](https://on6848.github.io/ai-lab-portfolio/)
<!-- readme-links:end -->

**公開サイト：** https://on6848.github.io/ai-lab-portfolio/

![研究所の 3D 表示](og.png)

## 概要

- **課題**：複数の AI のエージェントを並行して動かすと、どのエージェントが作業中・待機・承認待ちかをターミナルの文字だけで把握するのは難しい。
- **作ったもの**：エージェント 1 体を研究員 1 人として 3D の研究所に描き、作業中の研究員を作業席へ歩かせる。稼働の人数、公開対象のチャット、直近 7 日の稼働のグラフを同じ画面に表示する。研究所の東の作品展示棟では、個人開発の作品を紹介する。
- **工夫した点**：研究員の移動は、間取りから 0.1 m の格子を 1 回だけ作り、体格ごとの通れる格子の上で A* により経路を探索する。研究員どうしの衝突は近くの格子のみを調べて回避する。家具などの動かない部品は材質ごとに 1 つのメッシュへまとめ、描画の呼び出しの回数を減らしている。公開 API は、チャットの本文の認証情報・個人情報・端末のパスをマスキングしてから返す。
- **規模・成果**：研究員 10 人（`api/registry.json`）、部屋 23 室・家具 192 点（`layout.json`）、作品展示棟の部屋 6 室（`works.json`）を描く。JavaScript は `newco/` を除いて 4,719 行である。稼働状況は 5 秒ごと、天気は 10 分ごとに更新する。

## 使った技術

```mermaid
flowchart LR
  subgraph repo["GitHub"]
    src["JavaScript（ES Modules）<br>JSON の定義"] --> act["GitHub Actions"] --> pages["GitHub Pages"]
  end
  cdn["jsDelivr（CDN）<br>Three.js 0.170.0"]
  subgraph pc["作者の PC（このリポジトリに含まない）"]
    api["公開 API<br>Python"]
  end
  subgraph br["ブラウザ"]
    app["画面・経路探索<br>JavaScript"] --> gl["3D の描画<br>Three.js"]
  end
  pages --> app
  cdn --> gl
  api -- "稼働状況・チャット・天気" --> app
```

| 技術 | 用途 |
|---|---|
| JavaScript（ES Modules） | 画面・3D の描画・経路探索（ビルドの工程なし） |
| Three.js 0.170.0（CDN） | 研究所・研究員の 3D の描画、`mergeGeometries` による部品の結合 |
| JSON | 間取り・家具・研究員・作品の定義を、コードと分けて持つ |
| Python の公開 API（作者の PC） | 稼働状況・チャット・天気を返し、本文をマスキングする（このリポジトリには含まない） |
| GitHub Actions・GitHub Pages | `main` への push で静的なファイルを配置する |

## データの流れ

サイトの本体は GitHub Pages が配信する静的なファイルである。稼働状況・チャット・天気は、作者の PC で動く公開 API から読む。

```mermaid
flowchart LR
  subgraph pages["GitHub Pages（静的なファイル）"]
    H["index.html"]
    C["core/*.js<br/>3D の描画と動き"]
    J["layout.json・objtypes.json<br/>間取りと家具"]
    R["api/registry.json<br/>研究員の登録表"]
    W["works.json<br/>作品展示棟の説明"]
  end
  subgraph pc["作者の PC の公開 API"]
    M["本文のマスキング"]
    A["/api/agents・/api/messages<br/>/api/life・/api/board"]
    K["/api/city<br/>天気"]
    S["/api/sales-public<br/>/api/persona-public"]
  end
  B(("閲覧者の<br/>ブラウザ"))
  pages --> B
  A -- "5 秒ごと" --> B
  K -- "10 分ごと" --> B
  S -- "「研究所のデータ」を開いたとき" --> B
  M --> A
  B -. "接続できない" .-> Z["「おやすみ中」と表示"]
```

PC が止まっている間もページは表示できる。その間は AI が実行されず、画面の状態は「おやすみ中（PCに接続できません）」になる。

## 画面の構成

| 部品 | 内容 | 主なファイル |
|---|---|---|
| 3D の研究所 | 間取り・家具・研究員を描き、稼働中のエージェントを作業席へ歩かせる | `core/`、`layout.json`、`objtypes.json` |
| 稼働状況の欄 | 作業中・待機・承認待ちなどの人数を表示する | `core/data.js` |
| チャットの欄 | 公開対象のチャンネルの最新 50 件を、2 秒ごとに描き直す | `livechat.js`、`chat-kit.js` |
| 「AIラボ」のカード | 研究所の説明と所属研究員の一覧。顔を押すとプロフィールを出す | `portfolio.js`、`profile.js`、`profiles.json` |
| 研究所のデータ | 食堂・購買の売上と、研究員ごとの直近 7 日の稼働を棒グラフで示す | `labdata.js` |
| 作品展示棟 | 本館とテラスの渡り廊下でつないだ別棟。部屋を押すと作品の説明を出す | `gallery.js`、`works.json` |
| 天気 | 研究都市の今の天気と 7 日の予報。天候は架空の設定である | `core/weather-widget.js`、`core/sky.js` |
| AI カンパニー（新） | 新しい研究所の閲覧専用の公開版へ移るボタン | `newco/` |

`newco/` は、別のリポジトリの生成スクリプトが作る写しである。このリポジトリで直接編集しない。

## 公開データについて

チャットの表示は、公開対象のチャンネルの最新 50 件に限り、送信者・チャンネル・時刻・本文だけを返す。本文の認証情報・個人情報・端末のパス・既知の固有名詞・研究手法は、公開 API の側でマスキングする。公開の範囲は GitHub Pages だけでなく、公開 API にも適用される。

スマホから PC 上の追跡対象のエージェントを遠隔操作した場合も、PC の公開 API が動いていればサイトに反映される。Claude・ChatGPT・Gemini などの公式アプリ内の会話は検出しない。

> [!WARNING]
> 自動のマスキングは、登録していない表現を見逃すことがある。機密情報・公開できない研究内容・個人情報はチャットに送らない。公開した内容は、閲覧者に保存・転載される可能性がある。

## デプロイ

`main` ブランチに push すると、GitHub Actions（`.github/workflows/pages.yml`）がリポジトリ全体を GitHub Pages に配置する。ビルドの工程はない。3D の描画には、CDN から読み込む Three.js を使う。
