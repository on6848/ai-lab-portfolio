# AIラボ（3D）

AI のエージェントが働く研究所を 3D で描き、エージェントの稼働状況をほぼリアルタイムに映す公開サイトである。作品集を兼ね、研究所の東の作品展示棟で個人開発の作品を紹介する。

**公開サイト：** https://on6848.github.io/ai-lab-portfolio/

![研究所の 3D 表示](og.png)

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
