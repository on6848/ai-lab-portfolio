// D 案の色の表（非公開）。全ての部品はここから色を取る。区域ごとに色を足さない。足りないときは統括に相談する
// 材質は白基調。彩度を上げるのは日よけ・植栽・人の服など人の大きさの小物のみ

// ---- 昼の材質の色
export const MAT = {
  white: '#f7f6f2',      // 研究棟・公共建築の外壁（白い GRC）
  whiteWarm: '#f2ede4',  // 住宅・商店の外壁（漆喰）
  shade: '#e6e3dc',      // 白い外壁の影側・庇の裏
  concrete: '#dedad2',   // 擁壁・基壇
  stone: '#d6cfc2',      // 石段・岸の石
  paving: '#ece6db',     // 歩道の石畳
  pavingDark: '#d9cfbf', // 歩道の縁・目地・広場の模様
  plank: '#cfa577',      // 木の床（デッキ・桟橋・テラス）
  wood: '#b88a5c',       // 木の外装・ベンチ・手すり
  woodDark: '#8a6444',   // 木の柱・扉
  glass: '#a8cfe0',      // ガラス（研究・公共）
  glassDeep: '#7fb1cb',  // 濃いガラス（研究の主要な面）
  glassPale: '#d2e8f0',  // 乳白ガラス・連絡橋の覆い
  glassWarm: '#c9dde3',  // 住宅・商店の窓
  metal: '#c4cbd2',      // 金属の柱・手すり・フレーム
  metalDark: '#7e8891',  // 濃い金属（モノレールの車輪・設備）
  champagne: '#d9c39a',  // 観覧車・象徴的な金物の差し色
  roofSlate: '#7d8e9a',  // 住宅の勾配屋根（灰青）
  roofClay: '#c98d6e',   // 住宅の勾配屋根（素焼き）
  lawn: '#c9e2aa',       // 芝
  lawn2: '#b8d897',      // 濃い芝（屋上庭園・斜面）
  meadow: '#d7e8bd',     // 草地・公園
  soil: '#bfa98a',       // 花壇の土・植木鉢
  stoneDark: '#5d646b',  // 黒っぽい石（データセンターの基壇。白い殻との対比）
  sand: '#eadfc8',       // 砂場・浜
};
// 植栽の葉の色（樹木・植木鉢・屋上の低木）
export const LEAF = ['#8cc56d', '#a1d27f', '#79b862', '#b4d98c', '#6fa95e'];
export const BLOSSOM = ['#f1c0c8', '#f6d98c', '#e9a9a0', '#ffffff'];   // 花・花木（使う量は少なく）
// 日よけ・パラソル・看板の差し色（彩度を抑えた 6 色）
export const AWNING = ['#d98c6a', '#e0b35c', '#7fa9b8', '#9bbf8a', '#c99a9a', '#8c9bb5'];
// 研究員の服（かわいさのための差し色。人の大きさの小物なので彩度を許す）
export const SHIRT = ['#ef7b6f', '#f2c35b', '#5fb7d4', '#79c47f', '#a58fd6', '#f09a55', '#ffffff', '#5d7b8f', '#e88fb0'];
export const SKIN = '#ffe3cc';
export const HAIR = ['#3b2f2a', '#6b4a35', '#2b2b33', '#a8743f'];

// ---- 水
export const WATER = {
  shallow: '#a7dccf', mid: '#4ea3c2', deep: '#2a6f9c',  // 水底の 3 段（昼）
  surfDay: '#8fcfe2', surfNight: '#1a2c44',             // 水面
  mirrorDay: '#b4c9d4', mirrorNight: '#3a4a60',         // 水面に映る建物の色（掛け合わせ）
};

// ---- 夜の照明の色温度（ネオン色を使わない。全ての発光はここから取る）
// 黒体放射の色を、白い外壁に当たったときの見えに合わせて彩度を抑えた値
export const K = {
  k2700: '#ffcf96',  // 電球色：住宅の窓・足元灯・店の照明・街灯
  k3000: '#ffdcae',  // 電球色（明るめ）：カフェ・テラス・水上の店
  k3500: '#ffe7c8',  // 温白色：商店の看板の下・人工樹木の幹
  k4000: '#fff1df',  // 自然な白（暖）：広場・遊歩道の柱灯
  k5000: '#f7f7f3',  // 自然な白：研究棟の室内
  k6500: '#eef4ff',  // 昼白色：研究棟・データセンター
  paleBlue: '#d6e6ff', // 淡い青：情報コア・半リング・データセンターの帯（使う面積は小さく）
  champagne: '#f0d6a2', // シャンパンゴールド：観覧車・水上レストランの縁
};
// 区域ごとの照明の割り当て（色温度を区域で変える規則）
export const ZONE_LIGHT = {
  research: K.k6500, researchAccent: K.paleBlue, datacenter: K.k6500, core: K.paleBlue,
  housing: K.k2700, shops: K.k3000, cafe: K.k2700, culture: K.k3500, street: K.k3500,
  footlight: K.k2700, tree: K.k3500, wheel: K.champagne,
};
// 夜の空と環境光（建物の形と生活が見える明るさを残す）
export const NIGHT = {
  bg: '#141b28',
  hemiSky: '#6a7690', hemiGround: '#2a2520', hemiI: 1.35,
  moon: '#cdd8ea', moonI: 0.5,
  baseEmissive: '#151820',      // 全ての外壁に足す最低限の明るさ
  glassCool: '#6f87a6',         // 研究のガラスの夜の発光（淡い青白）
  glassWarm: '#9c7a52',         // 住宅・商店のガラスの夜の発光（電球色）
};

// ---- 運営スタッフ（2 種類のみ。秘書と事務は廃止）
export const STAFF = {
  hr: '#8a63b8',        // 人事：紫のカーディガン
  robot: '#3fb3a6',     // 清掃ロボット：青緑の円柱の胴
};

// ---- 内装の色（意匠デザイナー 2026-12-07。体系は design/concepts/DESIGN-REVIEW.md の 2 章）
// 本館の家具・小物・床はここから取る。tools/check_palette.mjs がこの表との色差（CIE76）で検査する
// 面積の目安：基調色 60 %・素材色 25 %・床 10 %・差し色 5 %（DESIGN-REVIEW.md の色の階層）
export const INTERIOR = {
  // 基調色：白とグレーの段階（明るい順）
  base: { pure: '#ffffff', white: MAT.white, paper: '#f4f1ea', pale: '#eef0f2', light: '#dfe3e8', glass: '#dfe8f0', glassBlue: MAT.glass },
  // 素材色：木 2 種・金属 2 種・ラックの 3 段（計算機室の列の区切り）・機器の黒
  wood: { light: MAT.plank, mid: MAT.wood },
  metal: { metal: MAT.metal, dark: MAT.metalDark, rack: ['#5f6b7a', '#6b7682', '#7a8591'], device: '#3a3f47' },
  ink: '#1e2733',   // 画面・モニターの面のみ。正面の面積 2 m² を超える板には使わない
  // 張り地（ソファ・椅子・クッション）。床の色相から決める（gen_interior.mjs の張り地の後処理）
  uph: { blue: '#4a86c8', yellow: '#f2c35b', white: MAT.white, leather: MAT.woodDark, green: '#1e7a55' },
  // 差し色 6 色（1 室で床を含め有彩色の色相は 3 つまで）。赤は 1 個 0.1 m² 未満の小物のみ
  accent: { blue: '#4a86c8', yellow: '#f2c35b', green: '#79c47f', aqua: '#5fb7d4', purple: '#a58fd6', red: '#e5484d' },
  // 小物（本の背・箱・ファイル・カップ）。1 個 0.3 m² 未満のため色相の数に数えない
  prop: ['#d9b45a', '#4a7fa8', '#c0603f', '#5f9e57', '#d97757', '#2d2d2d'],
  sign: STAFF.robot,   // 清掃ロボットの充電台と案内の札（ロボットの胴と同じ青緑）
  leaf: [...LEAF, '#6fae5e', '#7cb86a', '#4fb859', '#3fa84e'],
  // カフェ（スターバックス風）の 3 色。型が cafe の部屋（社員食堂を除く）のみで使う
  cafe: { wood: '#5a3a2a', black: '#2b2f36', green: '#1e7a55' },
};
// 床の色の決め方（正本は lab/concepts/plan-di.js の USEC と tint。ここは検査と説明のための写し）
//   用途が office で部署の色 color を持つ部屋：color を白に k（0.72）だけ寄せた色。それ以外：USEC[use]
export const floorOf = (room, USEC, k = 0.72) => {
  if (room.use === 'office' && room.color) { const c = parseInt(room.color.slice(1), 16), m = v => Math.round(v + (255 - v) * k);
    return '#' + [m(c >> 16), m((c >> 8) & 255), m(c & 255)].map(v => v.toString(16).padStart(2, '0')).join(''); }
  return USEC[room.use] || '#eeeeee';
};
// 研究員の体の色（張り地に同じ色相を使わない）：サブエージェント #e9a07f（19°）・所長 #d97757（15°）
export const BODY = ['#e9a07f', '#d97757'];

// ---- アートディレクションの共通パレット（代表の指定 2026-12-07。原文：design/VISION-meeting-ad.md、仕様：design/ART-DIRECTION.md）----
// 白を主役にする：面積の目安はベース 70 %・サブ 25 %・アクセント 5 %。全デザイン担当はこの値だけを使い、独自の色を足さない。
export const AD = {
  base: { white: '#FFFFFF', lightGrey: '#F2F3F4', silver: '#E2E6E8', ivory: '#F7F8F8' },   // 黄みは不要（代表の指示 2026-12-07：比較画像がクリームがかって見えた）。白は無彩色にし、アイボリーは無彩色の明るいグレーに置き換えた      // 壁・梁・柱・天井の枠・大型家具・設備の筐体・床
  sub: { wood: '#D9C5A7', paleBlue: '#BBCFD9', sage: '#B8CBB8', greige: '#D0C9C0' },          // 床の一部・家具の面・張り地・カウンター
  accent: { blue: '#789CB7', green: '#86A88B', gold: '#D9BC79', coral: '#CF9C86' },           // 小物・クッション・案内板・細い線
  ink: '#2E3640',                                                                              // 画面・機器の黒（小さい面だけ）
  ratio: { base: 0.70, sub: 0.25, accent: 0.05 },
};
