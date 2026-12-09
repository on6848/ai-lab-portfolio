// D 案・本館 1 階の「顔の部屋」（担当 front）の配置データ。three を読まない純粋なデータ（node の検査 1f-front-check.mjs と 1f-front.js が共有する）
// 部屋：受付・ロビー lab-1-lobby／東のロビー control-1-lobby／応接室 control-1-guest／展示 lab-1-showcase・lab-1-gallery・commons-1-gallery・control-1-exhibit／学会ホール commons-1-hall／掲示板ラウンジ control-1-board
// 座標は floors.json（hq 棟 level 1、床 y=1.6）と同じ世界座標。円弧の部屋は本館の中心 C0=(10,-4) からの半径 r と角 a で置く
// ITEMS：家具・設備の部品（y は床からの高さ）。solid=true は衝突の対象。SCREENS：記録を表示する面（feed ごとに 1f-front.js が描く）
// SPOTS：common-d2.md の SPOTS の形＋approach（接近位置 [x,z]）・steps（行動の段階）・modes（学会ホールの用途）・act（指差しなど）

// A 案（design/CONCEPT-depth-corridor.md、2026-12-08）：pol(r, a) の r は「設計の半径」（改修前の寸法 r34〜70.5）。hq-radius.js の hqR で世界の半径（r34〜83.5）へ移す。polw は世界の半径をそのまま使う。
// 机と椅子・家具と利用位置のように実寸の距離で意味を持つ組は、基準の点を hqR で移してから差を実寸で足す（rw、arcF の t）。管制ゾーンの外壁（窓）の側の物は外壁からの距離を保つ（ow、arcO）
import { hqR } from '../hq-radius.js';
export const FLOOR_Y = 1.6;
const C0 = [10, -4], PI = Math.PI, r2 = v => Math.round(v * 100) / 100;
export const polw = (R, a) => [r2(C0[0] + R * Math.cos(a)), r2(C0[1] + R * Math.sin(a))];
export const pol = (r, a) => polw(hqR(r, a), a);
export const rw = (r, a, dr = 0, t = 0) => { const R = hqR(r, a) + dr; return polw(R, a + t / R); };
const owR = (r, a) => hqR(70.5, a) - (70.5 - r), ow = (r, a) => polw(owR(r, a), a);   // 外壁（設計 r70.5）からの距離を保つ
const ryT = a => -a - PI / 2;                 // 箱の幅を円弧の接線に沿わせる
const ryR = a => -a;                          // 箱の幅を半径の向きに沿わせる
const faceIn = a => Math.atan2(-Math.cos(a), -Math.sin(a));    // 体の正面を中心 C0 へ向ける（rot：+z が 0）
const faceOut = a => Math.atan2(Math.cos(a), Math.sin(a));
export const faceTo = ([x, z], [tx, tz]) => r2(Math.atan2(tx - x, tz - z));
// 円弧の部屋の局所座標：r（半径）と t（中心の角 am からの接線の距離 m、角が増える向きが +）
const arcF = am => (r, t) => { const R = hqR(r, am); return polw(R, am + t / R); };
const angF = am => (r, t) => am + t / hqR(r, am);
const arcO = am => (r, t) => { const R = owR(r, am); return polw(R, am + t / R); }, angO = am => (r, t) => am + t / owR(r, am);   // 外壁からの距離を保つ版
const arcW = am => (R, t) => polw(R, am + t / R), angW = am => (R, t) => am + t / R;                                             // 世界の半径の版
const faceE = a => Math.atan2(-Math.sin(a), Math.cos(a)), faceW = a => Math.atan2(Math.sin(a), -Math.cos(a));                    // 角が増える向き（東）・減る向き（西）を向く
// 学会ホールの段と席（tools/gen_interior.mjs の HALL と同じ値）。列の半径（世界）・列ごとの席の数・蹴上げ・席の間隔
export const HALL_ROWS = Array.from({ length: 10 }, (_, k) => r2(43.6 - 0.9 * k)), HALL_N = [12, 12, 11, 11, 10, 10, 9, 9, 8, 8], HALL_RISE = 0.15, HALL_PITCH = 0.62;
export const HALL_STEPS = HALL_ROWS.slice(1).map((r, k) => [r, r2(HALL_RISE * (k + 1))]);
export const HALL_MODES = { conference: '学会発表', report: '成果報告会', lt: 'LT 大会', ceremony: '入社式', assembly: '全体集会' };
// 受付ロビーの楕円の局所座標：u＝正面玄関の向き（短軸 5.5 m）、v＝入口ホールへの扉の向き（長軸 8 m）
const L = (u, v) => [r2(-48 + 0.7071 * (u + v)), r2(-31 + 0.7071 * (u - v))];
const RY_U = -PI / 4, RY_V = PI / 4, F_U = PI / 4, F_V = 3 * PI / 4, F_NU = -3 * PI / 4, F_NV = -PI / 4;

export const ITEMS = [], SCREENS = [], SPOTS = [], CAST = {};
const box = (room, [x, z], y, w, h, d, ry, c, o = {}) => ITEMS.push({ k: 'box', room, x, z, y, w, h, d, ry: r2(ry), c, solid: true, ...o });
const cyl = (room, [x, z], y, r0, r1, h, c, o = {}) => ITEMS.push({ k: 'cyl', room, x, z, y, r0, r1, h, c, solid: true, ...o });
const ball = (room, [x, z], y, r, c, o = {}) => ITEMS.push({ k: 'ball', room, x, z, y, r, c, solid: false, ...o });
const Y = FLOOR_Y;
// 利用位置：seats は [x,z,rot,pose,{approach,act,role,y}]
function spot(id, kind, room, seats, o = {}) {
  SPOTS.push({ id: 'front-' + id, kind, zone: 'interior:hq', building: 'hq', level: 1, room,
    seats: seats.map(([p, rot, pose, e = {}]) => ({ x: p[0], y: r2(Y + (e.dy || 0)), z: p[1], rot: r2(rot), pose, ...(e.approach ? { approach: e.approach } : {}), ...(e.act ? { act: e.act } : {}), ...(e.role ? { role: e.role } : {}) })),
    gaze: o.gaze || null, talk: o.talk ?? 1.1, hold: o.hold || null, source: o.source || null, steps: o.steps || [], ...(o.modes ? { modes: o.modes } : {}), ...(o.mark ? { mark: o.mark } : {}), ...(o.replaces ? { replaces: o.replaces } : {}),
    access: { scope: o.scope || 'visitor', room } });
  if (o.cast) CAST['front-' + id] = o.cast;
}
const ap = (p, q) => [r2(p[0] + q[0]), r2(p[1] + q[1])];
const toward = (p, q, d) => { const L0 = Math.hypot(q[0] - p[0], q[1] - p[1]); return [r2(p[0] + (q[0] - p[0]) / L0 * d), r2(p[1] + (q[1] - p[1]) / L0 * d)]; };
const WOOD = '#c9a46a', WOODL = '#e2c9a0', WHITE = '#f6f4ef', NAVY = '#1F4E79', GLASS = '#dceefa';

// ==== 1. 受付・ロビー（lab-1-lobby） ====
{
  const R = 'lab-1-lobby';
  // 曲線の受付カウンター：中心 L(-3.9,0)、半径 2.9 の円弧（正面玄関へ向けて ±48 度）。天板は木、前面の足元に暖色の間接照明
  const cc = L(-3.9, 0), n = 10;
  for (let i = 0; i < n; i++) {
    const f = -48 + 96 * (i + 0.5) / n, th = PI / 4 - f * PI / 180, seg = 2.9 * (96 / n) * PI / 180 + 0.04;
    const p = [r2(cc[0] + 2.9 * Math.cos(th)), r2(cc[1] + 2.9 * Math.sin(th))], ry = -th - PI / 2;
    box(R, p, 0, seg, 1.0, 0.55, ry, WHITE);
    box(R, p, 1.0, seg, 0.05, 0.62, ry, WOOD, { solid: false });
    const q = [r2(cc[0] + 3.19 * Math.cos(th)), r2(cc[1] + 3.19 * Math.sin(th))];
    box(R, q, 0.04, seg, 0.04, 0.02, ry, '#ffd9a0', { mat: 'glowW', solid: false });
    const k = [r2(cc[0] + 2.3 * Math.cos(th)), r2(cc[1] + 2.3 * Math.sin(th))];   // 内側の作業面（dot の机）
    if (Math.abs(f) < 30) box(R, k, 0, seg, 0.72, 0.5, ry, '#eef0f2');
  }
  // dot の専用席：白い卵形の椅子と、来訪者の予定を映すモニター
  const dp = L(-2.4, 0);
  cyl(R, dp, 0, 0.42, 0.38, 0.45, '#ffffff');
  box(R, L(-2.85, 0), 0.45, 0.9, 0.75, 0.12, RY_V, '#ffffff');
  box(R, L(-1.95, 0.5), 0.72, 0.5, 0.32, 0.03, RY_V + 0.3, '#26303f', { solid: false });
  CAST['front-dot'] = { who: 'dot', x: dp[0], z: dp[1], rot: F_U, pose: 'sit', dy: 0 };
  // 入館証の発行端末（カウンターの脇）
  const kp = L(-0.6, -2.8);
  box(R, kp, 0, 0.45, 1.0, 0.35, RY_V, '#e9edf1');
  box(R, L(-0.5, -2.8), 1.0, 0.5, 0.36, 0.05, RY_V, '#26303f', { solid: false, mat: 'glowC' });
  box(R, L(-0.42, -2.8), 0.62, 0.16, 0.03, 0.1, RY_V, '#2f7de1', { solid: false });
  // 来訪者用ソファ（面接候補者の待機）と低い丸テーブル
  box(R, L(1.3, -6.0), 0, 2.7, 0.42, 0.8, RY_U, '#d9cdb8');
  box(R, L(1.3, -6.35), 0.42, 2.7, 0.4, 0.16, RY_U, '#cfc1a8', { solid: false });
  cyl(R, L(1.3, -4.95), 0, 0.42, 0.42, 0.4, WOODL);
  ITEMS.push({ k: 'pot', room: R, x: L(3.1, -5.4)[0], z: L(3.1, -5.4)[1], y: 0, solid: true, r0: 0.25, r1: 0.25, h: 0.4, k2: 'plant' });
  // デジタル案内板（正面玄関の内側、通行帯の脇）
  box(R, L(2.4, -1.9), 0, 0.7, 0.1, 0.4, RY_V, '#dfe3e8');
  box(R, L(2.4, -1.9), 0.1, 0.7, 1.8, 0.1, RY_V, '#26303f');
  SCREENS.push({ id: 'lobby-guide', feed: 'guide', room: R, x: L(2.47, -1.9)[0], z: L(2.47, -1.9)[1], y: 0.3, w: 0.62, h: 1.5, face: F_U });
  // 自動入退館ゲート：v=6.3 に柱 4 本、通路 3 本（幅 1.58 m ≥ Opus の 1.45 m）。左（u<0）は来訪者・車いす兼用の広い通路。floors.json では、この列がロビーとエントランスホール（lab-1-entry）の境で、レーンごとに扉がある（道の網が 3 本のレーンを通る）
  // 筐体は kit.js の faregate（フラッパーゲート：読み取り面・緑と赤の表示灯・フラップ）で描く。案内板は u=0.9 の筐体から通路の中央（u=0）の上に 1 枚（2026-12-08）
  for (const u of [-2.7, -0.9, 0.9, 2.7]) { const [x, z] = L(u, 6.3);
    ITEMS.push({ k: 'faregate', room: R, x, z, y: 0, w: 1.2, h: 0.95, d: 0.22, lane: 1.58, ry: RY_V, flaps: u === -2.7 ? [1] : u === 2.7 ? [-1] : [-1, 1], sign: u === 0.9 ? true : false, signV: -0.9, signW: 2.4, solid: true }); }
  // 研究所のロゴ（受付の奥の木の縦格子の壁の上）と吊り下げの巨大アート（吹き抜け 7.2 m）
  for (let t = PI - 0.78; t <= PI + 0.78; t += 0.055) {
    const p = L(5.5 * 0.985 * Math.cos(t), 8 * 0.985 * Math.sin(t)), nx = 5.5 * -Math.sin(t), nz = 8 * Math.cos(t);
    const tu = [0.7071 * (nx + nz), 0.7071 * (nx - nz)];
    box(R, p, 0, 0.07, 6.8, 0.12, Math.atan2(-tu[1], tu[0]) + PI / 2, '#b98a56', { solid: false });
  }
  ITEMS.push({ k: 'logo', room: R, x: L(-5.25, 0)[0], z: L(-5.25, 0)[1], y: 5.0, face: F_U, solid: false });
  ITEMS.push({ k: 'knot', room: R, x: L(0.8, 1.6)[0], z: L(0.8, 1.6)[1], y: 5.0, solid: false });
  ITEMS.push({ k: 'disc', room: R, x: L(0.8, 1.6)[0], z: L(0.8, 1.6)[1], y: 0.012, r: 2.0, c: '#eadcc2', solid: false });

  // 傘立て（正面玄関の内側、通行帯の脇）：木の枠に金属の仕切り。傘を差して中へ入る
  box(R, L(4.45, 0.4), 0, 0.8, 0.6, 0.36, RY_V, WOODL);
  for (const e of [-0.22, 0, 0.22]) cyl(R, L(4.45 + 0.7071 * e, 0.4 + 0.7071 * e), 0.6, 0.03, 0.03, 0.28, '#9aa1aa', { solid: false });
  spot('lobby-umbrella', 'kiosk', R, [[L(3.6, 0.4), F_U, 'stand', { approach: L(4.3, -0.6), act: 'put' }]],
    { gaze: [L(4.45, 0.4)[0], Y + 0.6, L(4.45, 0.4)[1]], scope: 'all', steps: ['stop', 'put_umbrella', 'go_gate'] });
  // ロッカー（ゲートの手前の壁際、研究員が荷物を置く）：扉 6 枚の 2 段
  for (const [k, e] of [[0, -0.95], [1, 0], [2, 0.95]]) {
    box(R, L(-4.15 + 0.7071 * e, 3.5 + 0.7071 * e), 0, 0.9, 1.8, 0.45, RY_V, '#e4e8ec');
    for (const dy of [0.05, 0.93]) box(R, L(-3.93 + 0.7071 * e, 3.5 + 0.7071 * e), dy, 0.82, 0.82, 0.03, RY_V, k === 1 ? '#d7dde3' : '#eceff2', { solid: false });
  }
  spot('lobby-locker', 'kiosk', R, [[L(-3.1, 3.5), faceTo(L(-3.1, 3.5), L(-4.15, 3.5)), 'stand', { approach: L(-2.0, 3.5), act: 'open' }]],
    { gaze: [L(-4.15, 3.5)[0], Y + 1.0, L(-4.15, 3.5)[1]], scope: 'all', steps: ['open_locker', 'put_bag', 'close', 'go_gate'], cast: ['haiku'] });
  // 受付：floors.json の s247（dot）・s248（来訪者）と同じ位置。曲線のカウンターに合わせて来訪者を 0.2 m 前へ出し、行動の段階を足した（replaces の 2 席を置き換える）
  spot('lobby-reception', 'reception', R, [[dp, F_U, 'sit', { role: 'dot' }], [L(-0.2, 0), F_NU, 'stand', { approach: L(1.2, 0), role: 'visitor' }]],
    { gaze: [dp[0], Y + 1.0, dp[1]], talk: 2.2, steps: ['greet', 'confirm_visit', 'issue_badge', 'call_host', 'guide'], replaces: ['lab-1-lobby-reception', 'lab-1-lobby-reception-visitor'], cast: [null, 'human'] });
  spot('lobby-kiosk', 'kiosk', R, [[L(0.15, -2.8), F_NU, 'stand', { approach: L(1.4, -1.6), act: 'tap' }]],
    { gaze: [L(-0.5, -2.8)[0], Y + 1.2, L(-0.5, -2.8)[1]], hold: 'badge', source: 'front-lobby-kiosk', steps: ['tap', 'print_badge', 'take_badge'], cast: ['subagent'] });
  spot('lobby-wait', 'wait', R, [[L(0.6, -5.85), F_V, 'sit', { approach: L(0.6, -4.3) }], [L(2.0, -5.85), F_V, 'sit', { approach: L(2.0, -4.3) }]],
    { gaze: [dp[0], Y + 1.0, dp[1]], steps: ['sit_wait', 'called', 'stand', 'follow_guide'], cast: ['human', 'subagent'] });
  spot('lobby-guideboard', 'view', R, [[L(3.25, -1.9), F_NU, 'stand', { approach: L(4.2, -0.8) }]], { gaze: [L(2.47, -1.9)[0], Y + 1.1, L(2.47, -1.9)[1]], steps: ['stop', 'look', 'go'] });
  [-1.8, 0, 1.8].forEach((u, i) => spot('lobby-gate-' + i, 'gate', R, [[L(u, 6.0), F_V, 'stand', { approach: u > 1 ? L(3.2, 5.3) : L(u, 5.0), role: u < 0 ? 'visitor' : 'staff' }]],
    { scope: u < 0 ? 'visitor' : 'all', steps: ['queue', 'tap_card', 'pass'], cast: i === 1 ? ['sonnet'] : i === 2 ? ['codex'] : ['human'] }));
  spot('lobby-newhire', 'guide', R, [[L(-0.1, 2.1), faceTo(L(-0.1, 2.1), L(1.0, 1.7)), 'stand', { act: 'point', role: 'guide' }], [L(1.0, 1.7), faceTo(L(1.0, 1.7), L(-0.1, 2.1)), 'stand', { role: 'newcomer' }]],
    { gaze: [L(0.8, 1.6)[0], Y + 4.5, L(0.8, 1.6)[1]], talk: 1.17, scope: 'all', steps: ['meet_at_lobby', 'point_art', 'issue_card', 'walk_to_gate'], cast: ['claude', 'haiku'] });
}

// ==== 1b. エントランスホール（lab-1-entry。floors.json では廊下の種類 hall。代表の指示 2026-12-08） ====
// 入館ゲートの列（ロビーの長軸 v = 6.3）の先の広間。ロビーの局所座標 L(u, v) をそのまま延ばして使う（v が軸、u は広場の側が +）。
// 軸の正面（v 約 19.3）にガラスのショーケース、右（u > 5.3）にガラスの展示室、右奥（世界 r50〜58、角 -2.47〜-2.30）は学会ホールのホワイエと研究の大通りとの辻
{
  const R = 'lab-1-entry';
  for (let v = 8.4; v <= 18.9; v += 1.5) box(R, L(0, v), 0.02, 0.9, 0.012, 0.16, RY_V, '#c9a46a', { solid: false });   // 軸を示す床の線
  // 案内の掲示（ゲートの先の左手、ゲートに向く）：館内の案内と行き先の矢印
  box(R, L(-2.4, 10.0), 0, 1.0, 0.1, 0.4, RY_U, '#dfe3e8');
  box(R, L(-2.4, 10.0), 0.1, 1.0, 2.0, 0.1, RY_U, '#26303f');
  SCREENS.push({ id: 'entry-guide', feed: 'guide', room: R, x: L(-2.4, 9.93)[0], z: L(-2.4, 9.93)[1], y: 0.35, w: 0.9, h: 1.7, face: F_NV });
  spot('entry-guideboard', 'view', R, [[L(-2.4, 8.9), F_V, 'stand', { approach: L(-1.2, 8.3) }]], { gaze: [L(-2.4, 9.93)[0], Y + 1.2, L(-2.4, 9.93)[1]], scope: 'visitor', steps: ['stop', 'look', 'go'] });
  // 待ち合わせのベンチ 2 台（展示室のガラスの前、軸に向く）と植栽
  for (const [k, v] of [['a', 11.4], ['b', 14.6]]) {
    box(R, L(3.7, v), 0, 1.8, 0.45, 0.5, RY_V, WOODL, { id: 'entry-bench-' + k });
    spot('entry-bench-' + k, 'bench', R, [[L(3.7, v - 0.45), F_NU, 'sit'], [L(3.7, v + 0.45), F_NU, 'sit']],
      { gaze: [L(0, v)[0], Y + 1.2, L(0, v)[1]], talk: 0.9, scope: 'visitor', steps: ['sit_wait', 'meet', 'stand', 'go_together'], cast: k === 'a' ? ['human', null] : null });
  }
  for (const p of [L(3.7, 13.0), L(4.5, 9.4), polw(56.6, -2.262)]) ITEMS.push({ k: 'pot', room: R, x: p[0], z: p[1], y: 0, solid: true, r0: 0.25, r1: 0.25, h: 0.4, k2: 'plant' });
  // 軸の正面の印：ショーケースのガラスの上に研究所のロゴ
  ITEMS.push({ k: 'logo', room: R, x: L(0, 19.15)[0], z: L(0, 19.15)[1], y: 2.7, face: F_NV, solid: false });

  // ---- 学会ホールのホワイエ（ホールの主な出入口＝辻の手前）：学会受付・ポスター展示・コーヒーコーナー ----
  const ALL = Object.keys(HALL_MODES);
  const ar = -2.445;   // 学会受付（ホールの北の壁の前）
  box(R, polw(51.2, ar), 0, 1.7, 1.0, 0.6, ryT(ar), WHITE);
  box(R, polw(51.2, ar), 1.0, 1.7, 0.04, 0.64, ryT(ar), WOOD, { solid: false });
  for (const t of [-0.25, 0.2]) box(R, polw(51.3, ar + t / 51.3), 1.04, 0.3, 0.03, 0.22, ryT(ar), '#ffffff', { solid: false });
  spot('hall-reception', 'reception', R, [[polw(50.5, ar), faceOut(ar), 'stand', { role: 'staff' }], [polw(52.15, ar), faceIn(ar), 'stand', { role: 'visitor', approach: polw(53.3, -2.425) }]],
    { talk: 1.4, modes: ['conference', 'report'], scope: 'all', steps: ['line_up', 'check_in', 'take_program', 'enter'], cast: ['hr', 'human'] });
  // ポスター展示 2 面（ショーケースの南の壁の前）
  const PA = [-2.375, -2.335];
  for (const a of PA) { box(R, polw(57.6, a), 0.4, 1.2, 1.5, 0.05, ryT(a), '#fbfbfb', { solid: false }); for (const e of [-0.55, 0.55]) box(R, polw(57.6, a + e / 57.6), 0, 0.05, 1.9, 0.3, ryT(a), '#9aa1aa'); }
  SCREENS.push({ id: 'hall-poster-a', feed: 'poster', room: R, x: polw(57.56, PA[0])[0], z: polw(57.56, PA[0])[1], y: 0.45, w: 1.1, h: 1.4, face: faceIn(PA[0]) });
  SCREENS.push({ id: 'hall-poster-b', feed: 'poster', room: R, x: polw(57.56, PA[1])[0], z: polw(57.56, PA[1])[1], y: 0.45, w: 1.1, h: 1.4, face: faceIn(PA[1]) });
  spot('hall-poster-b', 'poster', R, [[polw(57.0, PA[1] + 1.0 / 57), faceTo(polw(57.0, PA[1] + 1.0 / 57), polw(56.4, PA[1])), 'stand', { role: 'presenter', act: 'point' }], [polw(56.4, PA[1]), faceOut(PA[1]), 'stand', { role: 'listener', approach: polw(55.2, PA[1] - 0.012) }]],
    { gaze: [polw(57.6, PA[1])[0], Y + 1.2, polw(57.6, PA[1])[1]], talk: 1.2, modes: ['conference'], scope: 'all', steps: ['browse', 'stop', 'ask', 'discuss', 'exchange_card'], cast: ['grok', 'copilot'] });
  spot('hall-poster-a', 'poster', R, [[polw(56.4, PA[0]), faceOut(PA[0]), 'stand', { approach: polw(55.2, PA[0]) }]], { gaze: [polw(57.6, PA[0])[0], Y + 1.2, polw(57.6, PA[0])[1]], modes: ['conference'], scope: 'all', steps: ['browse', 'read'] });
  // コーヒーコーナー（代表の項目 7）：展示室の東の壁の前。発表の前後に飲み物を取る
  const ac = -2.461;
  box(R, polw(53.0, ac), 0, 1.2, 0.95, 0.55, ryR(ac), WHITE, { id: 'hall-coffee' });
  box(R, polw(53.0, ac), 0.95, 1.2, 0.05, 0.6, ryR(ac), WOOD, { solid: false });
  box(R, polw(53.3, ac - 0.001), 1.0, 0.34, 0.42, 0.3, ryR(ac), '#2d2d2d', { solid: false });
  for (const dr of [-0.35, -0.2]) cyl(R, polw(53.0 + dr, ac), 1.0, 0.05, 0.045, 0.1, '#ffffff', { solid: false });
  spot('hall-coffee', 'shop', R, [[polw(53.0, ac + 0.95 / 53), faceW(ac), 'stand', { act: 'take', approach: polw(53.9, -2.432) }]],
    { gaze: [polw(53.0, ac)[0], Y + 1.0, polw(53.0, ac)[1]], talk: 1.1, modes: ALL, scope: 'all', hold: 'cup', source: 'front-hall-coffee', steps: ['pour', 'take_cup', 'turn', 'chat'], cast: ['sonnet'] });
  spot('hall-foyer-chat', 'stand', R, [[polw(55.3, -2.355), faceTo(polw(55.3, -2.355), polw(55.3, -2.335)), 'stand'], [polw(55.3, -2.335), faceTo(polw(55.3, -2.335), polw(55.3, -2.355)), 'stand']],
    { talk: 1.1, modes: ALL, scope: 'all', steps: ['meet_before', 'chat', 'enter_together', 'chat_after', 'invite_coffee'] });
}

// ==== 2. 展示：ショーケース（lab-1-showcase。エントランスホールの軸の正面のガラスの部屋、世界 r58〜66・角 -2.40〜-2.24） ====
// 局所座標 T(d, l)：d＝西の壁（ホールの側）からの奥行き m、l＝部屋の中心（世界 r62）から外向きの距離 m。曲面スクリーンは東の壁にあり、入館ゲートから見える
{
  const R = 'lab-1-showcase', SA = -2.40, RC = 62, T = (d, l = 0) => polw(RC + l, SA + d / RC), A = d => SA + d / RC;
  // 巨大曲面スクリーン：曲率の半径 8.3、幅 ±2.65 m、高さ 0.4〜3.4 m
  const c = T(1.2), s0 = T(9.5);
  SCREENS.push({ id: 'showcase-curve', feed: 'ideas', room: R, x: c[0], z: c[1], y: 0.4, h: 3.0, curve: { R: 8.3, mid: Math.atan2(s0[0] - c[0], s0[1] - c[1]), half: 0.32 } });
  for (const s of [-1, 1]) box(R, T(9.1, s * 2.8), 0, 0.3, 3.5, 0.12, ryT(A(9.1)), WHITE);   // 曲面スクリーンの両端の白い枠
  box(R, T(9.62), 0.0, 5.4, 0.04, 0.3, ryR(A(9.62)), '#dbe9f7', { mat: 'glowC', solid: false });
  // インタラクティブ展示テーブル：楕円の光る天板（研究の図を指で動かす）
  ITEMS.push({ k: 'oval', room: R, x: T(5.4)[0], z: T(5.4)[1], y: 0, w: 2.4, d: 1.0, h: 0.9, ry: ryR(A(5.4)), c: WHITE, solid: true });
  SCREENS.push({ id: 'showcase-table', feed: '研究', room: R, x: T(5.4)[0], z: T(5.4)[1], y: 0.905, w: 2.2, h: 0.85, ry: ryR(A(5.4)), flat: true });
  // デモブース 2 台（代表の項目 2）：来訪者が自分で動かせる小さな台。左は 研究 の図、右は実験の再生
  for (const [k, l] of [[0, -2.6], [1, 2.6]]) {
    const ad = A(2.6);
    box(R, T(2.6, l), 0, 1.1, 0.95, 0.6, ryR(ad), WHITE, { id: 'demo-' + k });
    box(R, T(2.6, l), 0.95, 1.1, 0.06, 0.6, ryR(ad), WOOD, { solid: false });
    box(R, T(2.85, l), 1.01, 0.8, 0.5, 0.04, ryR(ad), '#26303f', { solid: false, mat: 'glowC' });
    SCREENS.push({ id: 'demo-' + k, feed: k ? 'done' : '研究', room: R, x: T(2.8, l)[0], z: T(2.8, l)[1], y: 1.06, w: 0.76, h: 0.46, ry: ryR(ad), flat: false, face: faceW(ad) });
    spot('showcase-demo-' + k, 'touch', R, [[T(1.6, l), faceE(A(1.6)), 'stand', { act: 'tap', approach: T(0.9, l * 0.55) }]],
      { gaze: [T(2.8, l)[0], Y + 1.25, T(2.8, l)[1]], talk: 1.2, scope: 'all', steps: ['approach', 'tap_demo', 'watch', 'ask'], cast: k ? ['human'] : null });
  }
  spot('showcase-guide', 'guide', R, [[T(7.6, -2.0), faceTo(T(7.6, -2.0), T(7.2, -0.3)), 'stand', { act: 'point', role: 'guide' }],
    [T(7.2, -0.65), faceTo(T(7.2, -0.65), T(9.4)), 'stand', { role: 'visitor', approach: T(3.9, -0.9) }], [T(7.2, 0.65), faceTo(T(7.2, 0.65), T(9.4)), 'stand', { role: 'visitor', approach: T(3.9, 0.9) }]],
    { gaze: [T(9.4)[0], Y + 1.9, T(9.4)[1]], talk: 1.3, steps: ['lead_in', 'point_screen', 'explain', 'answer', 'move_next'], cast: ['sonnet', 'human', 'subagent'] });
  spot('showcase-table', 'touch', R, [[T(5.4, -1.85), faceTo(T(5.4, -1.85), T(5.4)), 'stand', { act: 'tap', approach: T(4.0, -1.5) }], [T(5.4, 1.85), faceTo(T(5.4, 1.85), T(5.4)), 'stand', { act: 'tap', approach: T(4.0, 1.5) }]],
    { gaze: [T(5.4)[0], Y + 0.9, T(5.4)[1]], talk: 1.4, steps: ['approach', 'tap', 'look', 'talk'], cast: ['antigravity', 'human'] });
}

// ==== 3. 展示：論文と成果物・研究都市の立体模型（lab-1-gallery。エントランスホールの中のガラスの展示室、世界 r50〜55.5・角 -2.60〜-2.47） ====
// S(R, t)：世界の半径 R と、部屋の中心の角からの接線の距離 t。論文の壁は内側（学会ホールの側）の壁、扉は外側（ホールの側）
{
  const R = 'lab-1-gallery', am = -2.535, S = arcW(am);
  // 研究都市の立体模型：白い台（2.6×1.4、高さ 0.8）の上に本館の円弧・水辺・木・塔
  ITEMS.push({ k: 'citymodel', room: R, x: S(53.2, 0)[0], z: S(53.2, 0)[1], y: 0, ry: ryT(am), am, solid: true, w: 2.6, d: 1.4, h: 0.8 });
  SCREENS.push({ id: 'gallery-wall', feed: 'done', room: R, x: S(50.25, 0)[0], z: S(50.25, 0)[1], y: 0.55, w: 5.9, h: 2.1, face: faceOut(am) });
  spot('gallery-model-guide', 'guide', R, [[S(53.2, -1.9), faceTo(S(53.2, -1.9), S(53.2, 0)), 'stand', { act: 'point', role: 'guide' }],
    [S(52.6, 1.9), faceTo(S(52.6, 1.9), S(53.2, 0)), 'stand', { role: 'visitor', approach: S(54.75, 0.5) }], [S(54.0, 1.9), faceTo(S(54.0, 1.9), S(53.2, 0)), 'stand', { role: 'visitor', approach: S(54.75, 0.5) }]],
    { gaze: [S(53.2, 0)[0], Y + 1.0, S(53.2, 0)[1]], talk: 1.4, steps: ['lead_in', 'point_model', 'explain', 'answer', 'move_next'], cast: ['codex', 'human', 'subagent'] });
  spot('gallery-wall', 'view', R, [[S(51.6, -1.3), faceIn(am), 'stand', { approach: S(51.7, -2.5) }], [S(51.6, 1.3), faceIn(am), 'stand', { approach: S(51.7, 2.5) }]],
    { gaze: [S(50.25, 0)[0], Y + 1.6, S(50.25, 0)[1]], talk: 1.2, scope: 'visitor', steps: ['stop', 'read', 'talk'], cast: ['copilot', 'human'] });
}

// ==== 4. 研究所の歩みの展示・研究員の紹介（commons-1-gallery） ====
{
  const R = 'commons-1-gallery', am = -0.635, S = arcF(am);
  SCREENS.push({ id: 'commons-intro', feed: 'intro', room: R, x: S(34.45, 0)[0], z: S(34.45, 0)[1], y: 0.6, w: 5.2, h: 2.2, face: faceOut(am) });
  box(R, S(34.3, 0), 0, 5.6, 3.0, 0.12, ryT(am), WOODL, { solid: false });
  spot('commons-intro', 'view', R, [[S(35.9, -1.3), faceIn(am), 'stand', { approach: S(37.6, -1.3) }], [S(35.9, 1.3), faceIn(am), 'stand', { approach: S(37.6, 1.3) }]],
    { gaze: [S(34.5, 0)[0], Y + 1.6, S(34.5, 0)[1]], talk: 1.2, scope: 'all', steps: ['stop', 'find_self', 'talk'], cast: ['haiku', 'grok'] });
}

// ==== 5. 研究の年表の展示（control-1-exhibit） ====
// A 案：年表の壁（外壁）の側の物は外壁からの距離を保つ（arcO）。広がった廊下の側（世界 r71.5〜78）には floors.json の展示ケース 7 台・展示台 3 台がある
{
  const R = 'control-1-exhibit', am = -1.775, S = arcO(am), AO = angO(am);
  SCREENS.push({ id: 'exhibit-timeline', feed: 'timeline', room: R, x: S(69.55, 0)[0], z: S(69.55, 0)[1], y: 0.45, w: 11.9, h: 2.5, face: faceIn(am) });
  for (let t = -6; t <= 6.01; t += 0.5) box(R, S(68.9, t), 0.03, 0.52, 0.01, 0.14, ryT(AO(68.9, t)), WOOD, { solid: false });   // 床の年表の線
  for (let t = -5; t <= 5.01; t += 2.5) cyl(R, S(68.9, t), 0.03, 0.14, 0.14, 0.012, '#e3f1ff', { mat: 'glowC', solid: false });
  box(R, S(69.5, 0), 0.0, 12, 0.04, 0.12, ryT(am), '#dbe9f7', { mat: 'glowC', solid: false });
  for (const t of [2.0, -3.6]) box(R, S(66.6, t), 0, 2.0, 0.45, 0.5, ryT(AO(66.6, t)), WOODL);
  spot('exhibit-bench-a', 'bench', R, [[S(66.6, 1.5), faceOut(AO(66.6, 1.5)), 'sit'], [S(66.6, 2.5), faceOut(AO(66.6, 2.5)), 'sit']],
    { gaze: [S(69.5, 2)[0], Y + 1.6, S(69.5, 2)[1]], talk: 1.0, scope: 'all', steps: ['sit', 'look', 'talk'], cast: ['sonnet', 'haiku'] });
  spot('exhibit-bench-b', 'bench', R, [[S(66.6, -4.1), faceOut(AO(66.6, -4.1)), 'sit'], [S(66.6, -3.1), faceOut(AO(66.6, -3.1)), 'sit']], { gaze: [S(69.5, -3.6)[0], Y + 1.6, S(69.5, -3.6)[1]], talk: 1.0, scope: 'all', steps: ['sit', 'look', 'talk'] });
  spot('exhibit-guide', 'guide', R, [[S(68.4, -2.2), faceTo(S(68.4, -2.2), S(67.5, -2.45)), 'stand', { act: 'point', role: 'guide' }],
    [S(67.4, -3.05), faceTo(S(67.4, -3.05), S(69.5, -2.5)), 'stand', { role: 'visitor' }], [S(67.4, -1.85), faceTo(S(67.4, -1.85), S(69.5, -2.5)), 'stand', { role: 'visitor' }]],
    { gaze: [S(69.5, -2.5)[0], Y + 1.7, S(69.5, -2.5)[1]], talk: 1.2, steps: ['lead_in', 'point_timeline', 'explain', 'move_next'], cast: ['claude', 'human', 'subagent'] });
}

// ==== 6. 来訪者の応接室（control-1-guest） ====
// A 案：窓際の物（給茶のカウンター・ソファ・照明）は外壁からの距離を保つ（arcO）。扉の側の見送りは廊下の壁からの距離を保つ（arcF）
{
  const R = 'control-1-guest', am = -2.04, S = arcO(am), AO = angO(am), D = arcF(am);
  box(R, S(70.0, 0), 0, 3.0, 0.8, 0.45, ryT(am), WOOD);
  for (const t of [-0.6, -0.3, 0.3]) cyl(R, S(70.0, t), 0.8, 0.05, 0.04, 0.09, '#ffffff', { solid: false });
  cyl(R, S(70.0, 0.75), 0.8, 0.09, 0.08, 0.2, '#f2efe8', { solid: false });
  ITEMS.push({ k: 'pot', room: R, x: S(69.9, -2.0)[0], z: S(69.9, -2.0)[1], y: 0, solid: true, r0: 0.25, r1: 0.25, h: 0.4, k2: 'plant' });
  box(R, S(68.6, 2.4), 0, 1.9, 0.42, 0.8, ryT(AO(68.6, 2.4)), '#d9cdb8');
  box(R, S(68.95, 2.4), 0.42, 1.9, 0.38, 0.14, ryT(AO(68.6, 2.4)), '#cfc1a8', { solid: false });
  cyl(R, S(68.8, -3.0), 0, 0.2, 0.2, 0.55, WOODL);
  cyl(R, S(68.8, -3.0), 0.55, 0.02, 0.02, 1.0, '#9aa1aa', { solid: false });
  ball(R, S(68.8, -3.0), 1.65, 0.2, '#ffe2b8', { mat: 'glowW' });
  spot('guest-sofa', 'bench', R, [[S(68.55, 1.75), faceIn(AO(68.55, 1.75)), 'sit'], [S(68.55, 3.05), faceIn(AO(68.55, 3.05)), 'sit']],
    { gaze: [S(65.6, 0)[0], Y + 0.9, S(65.6, 0)[1]], talk: 1.3, steps: ['sit', 'talk', 'drink'], cast: ['human', 'claude'] });
  // 見送り（代表の項目 12）：面談の後、担当者が来訪者と並んで扉まで歩き、向き合って礼をする
  spot('guest-farewell', 'meet', R, [[D(64.6, 2.6), faceTo(D(64.6, 2.6), D(64.6, 3.7)), 'stand', { role: 'host' }], [D(64.6, 3.7), faceTo(D(64.6, 3.7), D(64.6, 2.6)), 'stand', { role: 'visitor', approach: D(65.6, 3.0) }]],
    { talk: 1.1, scope: 'all', steps: ['stand_up', 'walk_to_door', 'thanks', 'bow', 'see_off'], cast: ['claude', 'human'] });
  spot('guest-serve', 'serve', R, [[S(69.3, 0), faceOut(am), 'stand', { approach: S(68.3, -0.9) }]], { gaze: [S(70, 0)[0], Y + 0.85, S(70, 0)[1]], hold: 'cup', source: 'front-guest-tea', scope: 'all', steps: ['pour', 'carry', 'serve'] });
}

// ==== 7. 東のロビー（control-1-lobby）：東の入口の入退館ゲート ====
// A 案：筐体 4 台は世界 r72.9〜78.3（間隔 1.8 m）。レーンの中心は r73.8・75.6・77.4。東の入口の扉（世界 r75.3）から部屋の中心へ向かう経路は中央のレーン（r75.6）を通る
{
  const R = 'control-1-lobby', ag = -0.587, G = r => polw(r, ag), CAB = [72.9, 74.7, 76.5, 78.3];
  for (const r of CAB) { const [x, z] = G(r);   // kit.js の faregate（入る側は +角の向き）。案内板は r=76.5 の筐体から列の中央の上に 1 枚
    ITEMS.push({ k: 'faregate', room: R, x, z, y: 0, w: 1.2, h: 0.95, d: 0.22, lane: 1.58, ry: -ag + PI / 2, flaps: r === CAB[0] ? [1] : r === CAB[3] ? [-1] : [-1, 1], sign: r === CAB[2], signV: -0.9, signW: 2.4, solid: true }); }
  box(R, G(72.15), 0, 1.1, 1.0, 0.04, ryR(ag), GLASS, { mat: 'glass' });           // 列の両脇のガラスの腰壁（壁まで）
  box(R, G(80.9), 0, 4.9, 1.0, 0.04, ryR(ag), GLASS, { mat: 'glass' });
  const kp = pol(69.95, -0.567);
  box(R, kp, 0, 0.45, 1.0, 0.35, ryT(-0.567), '#e9edf1');
  box(R, pol(69.85, -0.567), 1.0, 0.5, 0.36, 0.05, ryT(-0.567), '#26303f', { mat: 'glowC', solid: false });
  box(R, pol(63.65, -0.572), 0, 0.7, 0.1, 0.4, ryT(-0.572), '#dfe3e8');
  box(R, pol(63.65, -0.572), 0.1, 0.7, 1.8, 0.1, ryT(-0.572), '#26303f');
  SCREENS.push({ id: 'elobby-guide', feed: 'guide', room: R, x: pol(63.72, -0.572)[0], z: pol(63.72, -0.572)[1], y: 0.3, w: 0.62, h: 1.5, face: faceOut(-0.572) });
  [73.8, 75.6, 77.4].forEach((r, i) => spot('elobby-gate-' + i, 'gate', R, [[polw(r, ag + 0.3 / r), faceTo(G(r), polw(r, ag - 0.05)), 'stand', { approach: polw(r, ag + 1.4 / r) }]], { scope: 'all', steps: ['queue', 'tap_card', 'pass'], cast: i === 1 ? ['copilot'] : null }));
  spot('elobby-kiosk', 'kiosk', R, [[rw(69.95, -0.567, -0.75), faceOut(-0.567), 'stand', { act: 'tap' }]], { hold: 'badge', source: 'front-elobby-kiosk', steps: ['tap', 'print_badge', 'take_badge'] });
}

// ==== 8. 学会ホール（commons-1-hall。代表の指示 2026-12-08「100 席程度にしたい」） ====
// 部屋：交流ゾーンの西の端（r34〜44）＋研究の通りの西の端（世界 r44〜50、角 -2.60〜-2.42）。舞台は外側（世界 r46.9〜49.6、床 +0.3 m）、客席は広場の側へ上がる 10 列・100 席。
// 段の高さは floors.json の step と同じ（HALL_STEPS。検査は floors.json と照合する）。最後列（10 列目の 8 席）の利用位置は floors.json の席（interior-spots.js）にあるため、椅子だけ置く。
// ホワイエ（学会受付・ポスター展示・コーヒーコーナー）はホールの主な出入口の前＝エントランスホール（1b）に置いた
{
  const R = 'commons-1-hall', am = -2.49, sm = -2.505, S = arcW(am), A = angW(am), ALL = Object.keys(HALL_MODES);
  const St = (r, t) => polw(r, sm + t / r), stage = polw(48.25, sm), mid = S(40, 0);
  // 大型スクリーン（舞台の奥の壁、幅 6.0 m・高さ 2.8 m）と背景の壁
  SCREENS.push({ id: 'hall-screen', feed: 'hall', room: R, x: polw(49.7, sm)[0], z: polw(49.7, sm)[1], y: 1.0, w: 6.0, h: 2.8, face: faceIn(sm) });
  box(R, polw(49.77, sm), 0, 7.2, 3.6, 0.08, ryT(sm), '#eef0f3', { solid: false });
  // 演台（発表者用 PC つき）・司会者席・舞台袖の仕切り。舞台の上（床 +0.3 m）
  const la = sm - 2.3 / 47.6, lp = polw(47.6, la);
  box(R, lp, 0.3, 0.6, 1.08, 0.45, ryT(la), WOOD);
  box(R, polw(47.68, la), 1.38, 0.34, 0.02, 0.24, ryT(la), '#2d2d2d', { solid: false, id: 'hall-pc' });
  box(R, polw(47.5, la), 1.40, 0.34, 0.22, 0.02, ryT(la), '#26303f', { mat: 'glowC', solid: false });
  ITEMS.push({ k: 'mic', room: R, x: polw(47.45, la + 0.25 / 47.5)[0], z: polw(47.45, la + 0.25 / 47.5)[1], y: 1.38, h: 0.3, solid: false });
  const ca = sm + 2.4 / 47.5;
  box(R, polw(47.5, ca), 0.3, 1.0, 0.72, 0.5, ryT(ca), WHITE);
  box(R, polw(48.15, ca), 0.3, 0.45, 0.45, 0.45, ryT(ca), '#5f6b7a', { seat: true });
  box(R, polw(47.48, ca - 0.15 / 47.5), 1.02, 0.32, 0.02, 0.22, ryT(ca), '#2d2d2d', { solid: false });
  for (const s of [-1, 1]) box(R, St(48.4, s * 3.3), 0, 2.0, 2.4, 0.12, ryR(sm + s * 3.3 / 48.4), WOOD);
  // 質疑応答のマイク（左右の通路、4 列目の段の上）
  const QR = HALL_ROWS[3], QH = HALL_RISE * 3;
  for (const s of [-1, 1]) ITEMS.push({ k: 'mic', room: R, x: S(QR + 0.3, s * 3.95)[0], z: S(QR + 0.3, s * 3.95)[1], y: QH, h: 1.4, solid: false });
  // 観客席：10 列（列の間隔 0.9 m、席の間隔 0.62 m、蹴上げ 0.15 m）。1〜9 列目の 92 席が利用位置、10 列目の 8 席は floors.json
  HALL_ROWS.forEach((r, k) => {
    const n = HALL_N[k], h = HALL_RISE * k, seats = [];
    for (let i = 0; i < n; i++) {
      const t = (i - (n - 1) / 2) * HALL_PITCH, p = S(r, t), a = A(r, t);
      const f = faceTo(p, stage);   // 座面と背もたれは座る人と同じく舞台を向ける（tools/check_facing.mjs。列の円弧の接線に沿わせると端の席が 45° ずれた）
      box(R, p, h, 0.46, 0.45, 0.46, f, '#5f7d9a', { solid: false, seat: true });
      box(R, [r2(p[0] - 0.24 * Math.sin(f)), r2(p[1] - 0.24 * Math.cos(f))], h + 0.45, 0.46, 0.42, 0.06, f, '#4d6884', { solid: false });
      seats.push([p, f, 'sit', { dy: h }]);
    }
    if (k < HALL_ROWS.length - 1) spot(`hall-r${k + 1}`, 'audience', R, seats, { gaze: [stage[0], Y + 1.5, stage[1]], talk: 1.6, modes: ALL, scope: 'all', steps: ['enter', 'sit', 'listen', 'clap', 'leave'],
      cast: k === 0 ? seats.map((_, i) => (i === 4 || i === 6 ? 'subagent' : null)) : k === 1 ? seats.map((_, i) => (i === 7 ? 'haiku' : null)) : null });
  });
  spot('hall-lectern', 'present', R, [[polw(48.2, la), faceIn(la), 'stand', { dy: 0.3, act: 'point', approach: St(46.2, -3.7) }]],
    { gaze: [mid[0], Y + 1.2, mid[1]], modes: ALL, scope: 'all', steps: ['wait_wing', 'walk_on', 'present', 'qa', 'bow', 'walk_off'], cast: ['claude'] });
  spot('hall-chair', 'chair', R, [[polw(48.15, ca), faceTo(polw(48.15, ca), lp), 'sit', { dy: 0.3 }]], { gaze: [lp[0], Y + 1.4, lp[1]], modes: ['conference', 'report', 'lt', 'ceremony'], scope: 'all', steps: ['open', 'introduce', 'time_keep', 'take_question', 'close'], cast: ['codex'] });
  for (const s of [-1, 1]) { const p = St(48.6, s < 0 ? -4.0 : 3.72); spot('hall-wing-' + (s < 0 ? 'l' : 'r'), 'wing', R, [[p, faceTo(p, stage), 'stand']], { modes: ['conference', 'lt', 'ceremony'], scope: 'all', steps: ['wait', 'walk_on'], cast: s > 0 ? ['sonnet'] : null }); }
  for (const s of [-1, 1]) { const p = S(QR - 0.1, s * 3.95); spot('hall-qa-' + (s < 0 ? 'l' : 'r'), 'qa', R, [[p, faceTo(p, stage), 'stand', { dy: QH, approach: S(44.9, s * 3.95) }]], { gaze: [lp[0], Y + 1.4, lp[1]], modes: ['conference', 'report'], scope: 'all', steps: ['raise_hand', 'walk_to_mic', 'ask', 'return'], cast: s < 0 ? ['antigravity'] : null }); }
  // 音響と映写の調整室（庭園の側の奥、世界 r34〜40.8・角 -2.38〜-2.30）：ガラスの仕切り、音響の卓、映写機
  const ba = -2.342;
  box(R, polw(37.0, -2.379), 0, 5.4, 2.4, 0.06, ryR(-2.379), GLASS, { mat: 'glass', id: 'hall-av-wall' });
  box(R, polw(38.6, ba), 0, 2.0, 0.72, 0.7, ryR(ba), '#e9edf1', { id: 'hall-av-desk' });
  box(R, polw(38.6, ba - 0.2 / 38.6), 0.72, 1.6, 0.12, 0.4, ryR(ba), '#2d2d2d', { solid: false });
  for (const dr of [-0.5, 0.5]) box(R, polw(38.6 + dr, ba - 0.28 / 38.6), 0.84, 0.5, 0.32, 0.03, ryR(ba), '#26303f', { mat: 'glowC', solid: false });
  box(R, polw(36.2, ba - 0.6 / 36.2), 1.5, 0.5, 0.3, 0.6, ryR(ba), '#3a3f47', { solid: false, id: 'hall-projector' });
  box(R, polw(35.0, ba + 0.5 / 35), 0, 1.0, 1.9, 0.6, ryT(ba), '#5f6b7a', { id: 'hall-av-rack' });
  spot('hall-av', 'work', R, [[polw(38.6, ba + 0.75 / 38.6), faceW(ba), 'stand', { role: 'staff', act: 'tap' }]], { gaze: [stage[0], Y + 1.5, stage[1]], modes: ALL, scope: 'all', steps: ['check_sound', 'start_slide', 'watch', 'close'], cast: ['copilot'] });
}

// ==== 9. 掲示板ラウンジ（control-1-board） ====
// 実記録（●）：日報・新着論文・研究の進捗・研究員の提案・新人紹介。演出（◇）：サークル・イベント
// 2026-12-08（M52、design/ORG-STAFFING.md 表 5）：ラウンジの西を広報部（control-1-pr）と科学コミュニケーション室（control-1-scicomm）に分け、ラウンジは角 -1.19〜-1.00 に縮めた。
// 面は外壁に 4 面（実記録）、西の壁に 2 面、東の壁に 1 面と集合写真。BOARD_PANELS：[壁（'o' 外壁＝角、'w' 西の壁・'e' 東の壁＝世界の半径）, 位置, feed]
export const BOARD_A = [-1.19, -1.00];
export const BOARD_PANELS = [['o', -1.165, 'reports'], ['o', -1.1185, 'papers'], ['o', -1.072, 'progress'], ['o', -1.0255, 'proposals'], ['w', 79.3, 'newcomers'], ['w', 75.2, 'circle'], ['e', 79.3, 'event']];
{
  const R = 'control-1-board';
  // 東西の壁（半径の向きの壁）の前の点：壁から d m。sd＝'w' は西の壁（角が増える向きが室内）、'e' は東の壁
  const side = (sd, Rw, d) => polw(Rw, sd === 'w' ? BOARD_A[0] + d / Rw : BOARD_A[1] - d / Rw), sideFace = sd => (sd === 'w' ? faceW : faceE)(sd === 'w' ? BOARD_A[0] : BOARD_A[1]), sideRy = sd => ryR(sd === 'w' ? BOARD_A[0] : BOARD_A[1]);
  for (const [wall, q, feed] of BOARD_PANELS) {
    const cast = feed === 'progress' ? ['sonnet'] : feed === 'event' ? ['haiku'] : feed === 'reports' ? ['claude'] : null, steps = feed === 'event' ? ['stop', 'look', 'interest', 'tap_join'] : ['stop', 'look', 'go'], mark = ['circle', 'event'].includes(feed) ? 'show' : 'real';
    if (wall === 'o') { const a = q;
      box(R, pol(70.36, a), 0.55, 3.5, 2.2, 0.08, ryT(a), '#dfe3e8', { solid: false });
      SCREENS.push({ id: 'board-' + feed, feed, room: R, x: pol(70.28, a)[0], z: pol(70.28, a)[1], y: 0.65, w: 3.4, h: 2.0, face: faceIn(a) });
      box(R, pol(70.3, a), 0.45, 3.4, 0.03, 0.06, ryT(a), '#ffe2b8', { mat: 'glowW', solid: false });
      for (const r of [75.0, 76.5, 78.0, 79.5]) ITEMS.push({ k: 'keep', room: R, x: polw(r, a)[0], z: polw(r, a)[1], solid: false });   // 描かない目印：gen_interior.mjs が自動のソファをこの線の上に置かない（面の前までの通り道を空ける）
      spot('board-view-' + feed, 'view', R, [[ow(68.5, a), faceOut(a), 'stand', { approach: pol(66.4, a) }]], { gaze: [pol(70.2, a)[0], Y + 1.6, pol(70.2, a)[1]], scope: 'all', mark, steps, cast });
    } else { const Rw = q, g = side(wall, Rw, 0.1);
      box(R, side(wall, Rw, 0.06), 0.55, 3.5, 2.2, 0.08, sideRy(wall), '#dfe3e8', { solid: false });
      SCREENS.push({ id: 'board-' + feed, feed, room: R, x: side(wall, Rw, 0.14)[0], z: side(wall, Rw, 0.14)[1], y: 0.65, w: 3.4, h: 2.0, face: wall === 'w' ? faceE(BOARD_A[0]) : faceW(BOARD_A[1]) });
      box(R, side(wall, Rw, 0.12), 0.45, 3.4, 0.03, 0.06, sideRy(wall), '#ffe2b8', { mat: 'glowW', solid: false });
      for (const d of [1.0, 2.0, 3.0]) ITEMS.push({ k: 'keep', room: R, x: side(wall, Rw, d)[0], z: side(wall, Rw, d)[1], solid: false });
      spot('board-view-' + feed, 'view', R, [[side(wall, Rw, 2.0), sideFace(wall), 'stand', { approach: side(wall, Rw, 3.4) }]], { gaze: [g[0], Y + 1.6, g[1]], scope: 'all', mark, steps, cast });
    }
  }
  // 参加の受付端末（イベントの面の脇、東の壁）と立ち話の高い丸テーブル（友達を誘う）
  box(R, side('e', 76.9, 0.25), 0, 0.4, 1.0, 0.3, sideRy('e'), '#e9edf1');
  box(R, side('e', 76.9, 0.42), 1.0, 0.42, 0.3, 0.04, sideRy('e'), '#26303f', { mat: 'glowC', solid: false });
  spot('board-join', 'kiosk', R, [[side('e', 76.9, 1.1), sideFace('e'), 'stand', { act: 'tap' }]], { scope: 'all', mark: 'show', steps: ['tap_join', 'turn_to_friend'] });
  for (const a of [-1.14, -1.05]) {
    cyl(R, pol(65.4, a), 0, 0.35, 0.35, 1.05, WOODL);
    spot('board-invite' + (a < -1.1 ? '-w' : '-e'), 'stand', R, [[rw(65.4, a, 0, -0.62), faceTo(rw(65.4, a, 0, -0.62), pol(65.4, a)), 'stand'], [rw(65.4, a, 0, 0.62), faceTo(rw(65.4, a, 0, 0.62), pol(65.4, a)), 'stand']],
      { gaze: [pol(65.4, a)[0], Y + 1.05, pol(65.4, a)[1]], talk: 1.25, scope: 'all', mark: 'show', steps: ['see_board', 'invite', 'agree', 'go_together'], cast: a < -1.1 ? ['codex', 'antigravity'] : null });
  }
  // 集合写真の展示（代表の項目 11）：木の額 2 枚（入社式・学会の後）。東の壁。記念写真の記録ができたらこの面に出す
  for (const [k, Rw] of [[0, 74.9], [1, 73.2]]) {
    box(R, side('e', Rw, 0.06), 0.95, 1.5, 1.1, 0.06, sideRy('e'), WOOD, { solid: false });
    SCREENS.push({ id: 'board-photo-' + k, feed: 'photos', room: R, x: side('e', Rw, 0.12)[0], z: side('e', Rw, 0.12)[1], y: 1.03, w: 1.36, h: 0.96, face: faceW(BOARD_A[1]) });
  }
  spot('board-photo', 'view', R, [[side('e', 74.9, 1.8), sideFace('e'), 'stand', { approach: side('e', 74.9, 3.2) }], [side('e', 73.2, 1.8), sideFace('e'), 'stand', { approach: side('e', 73.2, 3.2), act: 'point' }]],
    { gaze: [side('e', 74.05, 0.1)[0], Y + 1.5, side('e', 74.05, 0.1)[1]], talk: 1.95, scope: 'all', mark: 'show', steps: ['stop', 'look_photo', 'point', 'talk_memory'], cast: ['grok', 'haiku'] });
  ITEMS.push({ k: 'pot', room: R, x: pol(69.9, -1.655)[0], z: pol(69.9, -1.655)[1], y: 0, solid: true, r0: 0.25, r1: 0.25, h: 0.4, k2: 'plant' });
  ITEMS.push({ k: 'pot', room: R, x: pol(69.9, -0.99)[0], z: pol(69.9, -0.99)[1], y: 0, solid: true, r0: 0.25, r1: 0.25, h: 0.4, k2: 'plant' });
}

// ==== 来訪者の見学経路と研究員の執務の動線（座標の列。d-1f-front.md の図の元） ====
export const ROUTES = {
  visitor: [['正面玄関', [-44.11, -27.11]], ['受付', L(-0.2, 0)], ['発行端末', L(0.15, -2.8)], ['待合', L(1.3, -4.6)], ['来訪者のゲート', L(-1.8, 6.3)], ['エントランスホール', L(0, 13)],
    ['ショーケース', polw(62, -2.36)], ['論文と模型', polw(53.2, -2.535)], ['ホワイエ', polw(54.5, -2.41)], ['学会ホール', polw(45.6, -2.44)]],
  visitor_ext: [['エントランスホール', L(-2, 13)], ['管制の廊下（西）', pol(61.6, -2.165)], ['応接室', pol(65.6, -2.04)], ['研究の谷', pol(61.6, -1.78)], ['年表の展示', ow(67.5, -1.775)]],
  staff: [['正面玄関', [-44.11, -27.11]], ['職員のゲート', L(1.8, 6.3)], ['エントランスホール', L(0, 13)], ['辻', polw(48.4, -2.36)], ['研究の大通り（西）', pol(45.6, -2.2)], ['横の通路（西）', pol(53, -2.145)], ['研究の谷', pol(53.5, -1.57)]],
  staff_east: [['東の入口', pol(67, -0.55)], ['東のゲート', polw(75.6, -0.587)], ['管制の廊下（東）', pol(61.6, -0.762)], ['研究の谷', pol(56, -1.3)], ['掲示板ラウンジ', pol(66.0, -1.095)]],
};
