// D 案の骨格（非公開）：地形・運河・街区の境界・主要な建物の位置と高さ・道の網・視点。1 単位 = 1 m、x 東・z 南・y 上
// 区域の担当はこのファイルを変えない。数値を変えたいときは統括に相談する
import { loop, path, ellipse, arcPoly, inside, offset } from '../c/geo.js';
export { loop, path, ellipse, arcPoly, inside, offset };

export const Q = 1.6;    // 街の地面の高さ（岸の上面）
export const WL = 0.25;  // 水面の高さ
export const TAU = Math.PI * 2;

// ---- 敷地（模型の台の輪郭）。北（-z）と西（-x）が画面の奥
export const SITE = loop([[-160, -104], [-80, -112], [20, -110], [100, -114], [150, -104], [166, -60], [166, 20], [162, 90], [130, 112], [40, 114], [-60, 114], [-140, 110], [-166, 80], [-168, 0], [-166, -70]], 200);

// ---- 水面：湖（中央の手前）、西の運河（湖から北西へ）、北東の運河とデータセンターの池（湖から北へ）。1 つの輪郭
export const WATER = loop([
  [-108, -102], [-113, -72], [-105, -35], [-88, -1], [-70, 26], [-54, 48],                       // 西の運河の西岸（商店街の側）
  [-48, 62], [-36, 78], [-8, 88], [28, 92], [62, 87], [88, 70], [100, 46],                       // 湖の南岸
  [107, 24], [114, 0], [118, -24], [122, -46],                                                    // 北東の運河の東岸
  [138, -58], [144, -78], [134, -100], [112, -106], [93, -96], [89, -76], [98, -52],             // データセンターの池
  [104, -26], [100, -2], [92, 18], [78, 28],                                                      // 北東の運河の西岸
  [55, 25], [32, 24], [10, 27], [-12, 26], [-28, 30], [-40, 34],                                  // 湖の北岸（広場の前）
  [-55, 17], [-72, -9], [-87, -37], [-95, -69], [-92, -102], [-100, -108]], 280);                 // 西の運河の東岸
export const W_CANAL = path([[-100, -100], [-104, -70], [-96, -35], [-80, -5], [-62, 22], [-46, 42]], 60);   // 西の運河の中心線（北→南）
export const NE_CANAL = path([[84, 46], [96, 22], [107, 0], [111, -25], [112, -50]], 40);                    // 北東の運河の中心線（南→北）
export const LAKE_C = [25, 52];
export const GROVE = ellipse(-6, 52, 17, 10, 36, -0.2, 0.08, 2);   // 人工樹木の島（湖の西）

// ---- 中央の掘り下げた円形広場と情報コア（浮かぶ球）
export const PLAZA = { x: 10, z: -4, R: 22, floorY: Q - 6.4 };   // 地面に半径 R の穴をあける。中は広場の担当が作る
export const CORE = { x: 10, y: 36, z: -4, r: 10 };              // 浮かぶ球の中心と半径
export const SKYRING = { r: 31, w: 4.5, y: Q + 12, a0: -Math.PI, a1: 0 };  // 半リングの空中回廊（北半分、床の高さ = 交流棟の屋上）

// ---- 研究の円弧の棟：広場の中心を囲む 3 つの円弧。角度は x 軸から z 軸へ（負＝北側）
export const ARCS = [
  { id: 'inner', role: '交流棟（学会ホール・カフェテリア・会議室）', r0: 40, r1: 49, a0: -2.75, a1: -0.4, floors: 3, fh: 4 },
  { id: 'middle', role: '実験棟（研究開発の各部署・ロボット実験・分析）', r0: 60, r1: 70, a0: -2.6, a1: -0.55, floors: 5, fh: 4 },
  { id: 'outer', role: '管制棟（AI 接続センター・中央管制・統括と審査）', r0: 84, r1: 94, a0: -2.42, a1: -0.78, floors: 8, fh: 4.2 },
];
export const arcPt = (r, a) => [PLAZA.x + r * Math.cos(a), PLAZA.z + r * Math.sin(a)];

// ---- モノレール：今の軌道の正本は d/monorail.js（本館の北は半径 90 m。LAB.rRail）。下の RAIL は旧の環状線（半径 77 m）の中心線で、描かない。
// RAIL は運河口の駅の棟（STATION）の階段の向きを決める計算（research.js の stationStairs、monorail.js の HALL.t）のみが使うため、本館の A 案（外周 83.5 m）でも値を変えない
export const RAIL_Y = Q + 8.9;   // 軌道の上面
export const RAIL = (() => {
  const pts = [];
  for (let a = -2.85; a <= -0.5 + 1e-6; a += 0.18) pts.push(arcPt(77, a));
  pts.push([88, -22], [102, -6], [104, 12], [97, 28], [85, 48], [60, 66], [30, 70], [0, 70], [-28, 62], [-46, 46], [-62, 24], [-77, 2]);
  return pts;
})();
export const STATION = { x: -70, z: -12, len: 28, w: 11, floorY: Q + 8.9 };   // floorY = RAIL_Y（ホームの床）   // 駅：軌道が中を通るガラスの棟（統括が作る）
export const SKY_WEST_END = [-62, -8];   // 半リングの西の枝が駅に着く点（床の高さ STATION.floorY）
// 水上バスの乗り場（統括が作る浮き桟橋。各担当は乗り場の陸側 6 m を空け、遊歩道につなぐ）
export const PIERS = [[-104, -50], [32, 28], [44, 86], [107, -30]];
// 水辺の遊歩道：水際から陸側へ幅 5 m は建物を置かない（水へ張り出すデッキ・カフェ・桟橋は除く）。街灯は統括が水際から 4.3 m の線に 16 m おきに置く
export const PROMENADE_W = 5;

// ---- 段々の住宅街：南西の人工の丘。段 i は楕円 i の内側で高さ TERR[i].y
export const TERR = [0, 1, 2, 3, 4].map(i => ({ cx: -108 - 2 * i, cz: 68 - 1.5 * i, rx: 48 - 8.5 * i, rz: 34 - 6 * i, y: Q + 3.6 * (i + 1) }));
export const inEll = (e, x, z, k = 1) => ((x - e.cx) / (e.rx * k)) ** 2 + ((z - e.cz) / (e.rz * k)) ** 2 < 1;

// ---- データセンター：北東の池の中の基壇（池の水際から 4 m 以上離す）
export const DC = { x: 116, z: -78, rMax: 19, hMax: 30 };
// 研究所の正面玄関：駅と西の空中回廊から来る人を受ける。玄関の正面は南東（固定の視点から見える向き）
export const ENTRANCE = { x: -42, z: -34, box: [-62, -52, -25, -18] };

// ---- 地面の高さ（木と人を置くため）。広場の中と水の上は null
export function groundY(x, z) {
  if (Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.R) return null;
  if (inside(WATER, x, z) && !inside(GROVE, x, z)) return null;
  let y = Q; for (const e of TERR) if (inEll(e, x, z)) y = e.y;
  return y;
}

// ---- 区域の担当（だいたいの範囲。[x0,z0,x1,z1]）。境界の上の物は両担当で相談せず、統括が直す
export const ZONES = {
  plaza: '広場の中心から半径 38 m 以内（交流棟を除く）と、半リングの西の枝（駅まで）・東の枝（北東の運河の西岸まで）',
  research: '3 つの円弧の棟と、円弧のあいだの地面（半径 38〜100 m、角度 -2.9〜-0.3）',
  shops: '西の運河の両岸（x < -55、z < 25）。駅（STATION）の周り 16 m を除く',
  housing: '南西の丘とそのまわり（x < -50、z > 25）',
  datacenter: '北東の池（中心 116,-78）とその岸、管制棟の東端への連絡橋',
  waterfront: '湖の島・湖の南岸（z > 80）・北東の運河の東岸（x > 106）・広場の東のテラス（x 50〜100、z -30〜28）',
};

// ---- 視点（concepts.html?plan=d&view=<名前>）。[x0, z0, x1, z1, 高さ]
export const VIEWS = {
  plaza: [-26, -42, 46, 26, 48],
  shops: [-128, -66, -82, -22, 10],
  housing: [-150, 32, -72, 100, 22],
  'research-inside': [-2, -77, 28, -58, 10],
  promenade: [-52, 18, 2, 64, 10],
  skywalk: [-72, -32, 8, 14, 18],
  datacenter: [82, -112, 150, -46, 32],
  life: [-112, -52, -92, -36, 4],
  labs: [-6, -72, 48, -38, 16],          // 初期表示：研究棟の内部（研究室を優先して見せる。代表の方針 VISION-rooms.md）
  entrance: [-66, -56, -20, -14, 14],     // 研究所の正面玄関と受付
  island: [-50, 30, 14, 76, 22],          // 人工樹木の島と徒歩の橋
  canal: [-112, -34, -70, 12, 8],         // 運河の親水階段・ベンチ・桟橋
};
export const BOUNDS = [-168, -114, 166, 114, 42];

// ---- 増築用地 plot:1〜8（施設管理課への申請が承認された後に工事する。LAB-SPEC-city.md の末尾）
// level：ground（地上）・upper（研究棟の屋上に増床）。size：S（約 100 m²）・M（約 190 m²）・L（約 300 m²）。仮囲いとクレーンを置ける広さ
export const PLOTS = (() => {
  const up = (id, a, size, near) => { const [x, z] = arcPt((HQ_ZONE.research.r0 + HQ_ZONE.research.r1) / 2, a), w = size === 'L' ? 24 : 18; return { id, x, z, w, d: 15, ry: -a - Math.PI / 2, y: Q + 20, level: 'upper', size, near }; };   // 本館の研究ゾーンの屋上（r44〜66 の中央、Q+20、管制の塔の外）
  return [
    { id: 'plot:1', x: -58, z: -86, w: 16, d: 12, ry: 0, y: Q, level: 'ground', size: 'M', near: 'outer' },
    { id: 'plot:2', x: 141, z: 6, w: 16, d: 12, ry: -0.35, y: Q, level: 'ground', size: 'M', near: 'east-green（旧文化ホールの跡）' },
    { id: 'plot:3', x: 148, z: -38, w: 12, d: 9, ry: 0, y: Q, level: 'ground', size: 'S', near: 'datacenter' },
    { id: 'plot:4', x: -72, z: -50, w: 16, d: 12, ry: 0.5, y: Q, level: 'ground', size: 'M', near: 'entrance' },
    up('plot:5', -2.42, 'M', 'hq-west'),
    up('plot:6', -0.72, 'M', 'hq-east'),
    up('plot:7', -2.0, 'L', 'hq-west'),
    up('plot:8', -1.15, 'L', 'hq-east'),
  ];
})();

// ---- 建物の外の殻。研究所の本館（1 棟、福利厚生棟は 4 階）は間取りの担当の d/hq.js の SHELL が正本
import { SHELL as HQ_SHELL, HQ as HQ_ZONE } from './hq.js';
export const SHELLS = [
  { id: 'hq', name: '本館', note: '交流・研究・管制の 3 ゾーン。正本は d/hq.js', floors: HQ_SHELL.floors, entrances: HQ_SHELL.entrances, lobby: HQ_SHELL.lobby },
  // 福利厚生棟は本館 4 階へ統合した（2026-12-07）。東岸の文化ホールの跡は緑地
];
