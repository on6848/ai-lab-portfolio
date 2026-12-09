// D 案・本館 1 階の「庭園と吹き抜け」（担当 atrium、非公開のプレビュー用）
// 範囲：屋内庭園 commons-1-garden・共用ラウンジ commons-1-lounge・研究の通り lab-1-corr-w/e の展示と腰掛け・
//       研究の谷（1〜5 階の楕円の吹き抜け）のアート（メビウスの帯）・吊り照明（黄金角の配置）・ガラスのエレベーター・3 階の橋と 4 階の空中会議室の構造と照明・演奏会の舞台（グランドピアノ・客席・告知ポスター。M66）
// 正本の部屋の範囲は d/floors.json（間取りの担当）。この部品は floors.json の items（木・腰掛け・階段・ソファ・水盤など）に足すだけで、消さない
// 約束：build(scene, ctx, D) は作った Mesh の配列を返す。SPOTS は common-d2.md の形＋room・level・approach・stages・on
// エレベーターのかご：返す配列の中の name 'atrium-lift-car'。userData.goTo(level) で目標の階を決め、userData.tick(dt) で動く（動きの担当が乗り降りに合わせて呼ぶ）
import * as THREE from 'three';
import { Mesh } from './kit.js';
import { hqR } from '../hq-radius.js';

const C0 = [10, -4], Y1 = 1.6, FH = 4, LY = l => Y1 + (l - 1) * FH;   // 本館の中心と 1 階の床の高さ（floors.json）
// A 案（2026-12-08、design/CONCEPT-depth-corridor.md）：pol の r は「設計の半径」（改修前の寸法 r34〜70.5）。hqR が世界の半径（r34〜83.5）へ変える
// polW は世界の半径をそのまま使う（動かない r44 の壁からの距離を実寸で書くとき）
const pol = (r, a) => { const R = hqR(r, a); return [C0[0] + R * Math.cos(a), C0[1] + R * Math.sin(a)]; };
const polW = (R, a) => [C0[0] + R * Math.cos(a), C0[1] + R * Math.sin(a)];
// 部屋の局所座標：u＝円弧に沿う向き（角が増える向き、m）、v＝半径の外向き（m）
function frame(ac, rc) {
  const at = (u, v = 0) => { const a = ac + u / rc; return { a, x: C0[0] + (rc + v) * Math.cos(a), z: C0[1] + (rc + v) * Math.sin(a) }; };
  const vec = (u, du, dv) => { const a = ac + u / rc; return [-Math.sin(a) * du + Math.cos(a) * dv, Math.cos(a) * du + Math.sin(a) * dv]; };
  return {
    xz: (u, v) => { const p = at(u, v); return [p.x, p.z]; },
    rot: (u, du, dv) => { const [wx, wz] = vec(u, du, dv); return Math.atan2(wx, wz); },     // 体の正面（+z が 0）
    ry: (u, du, dv) => { const [wx, wz] = vec(u, du, dv); return Math.atan2(-wz, wx); },     // 箱の幅の向き
  };
}
const r2 = v => Math.round(v * 100) / 100;
const p3 = ([x, z], y) => [r2(x), r2(y), r2(z)];
const rect = (x, z, w, d, ry) => { const c = Math.cos(ry), s = Math.sin(ry); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, k]) => [r2(x + c * i * w / 2 + s * k * d / 2), r2(z - s * i * w / 2 + c * k * d / 2)]); };
// 改修前の世界座標 (x, z) を A 案の世界座標へ移す（角を保ち、半径のみ hqR で変える）。基準の点に使い、そこからの相対の位置は実寸で足す
const mv = (x, z) => pol(Math.hypot(x - C0[0], z - C0[1]), Math.atan2(z - C0[1], x - C0[0])).map(r2);
const circ = (x, z, r, n = 12) => Array.from({ length: n }, (_, i) => [r2(x + r * Math.cos(i * 2 * Math.PI / n)), r2(z + r * Math.sin(i * 2 * Math.PI / n))]);

// ---- 寸法の決まり（floors.json の units と body）
const SEAT = 0.45, RAIL = 1.05;

// =====================================================================
// 1. 屋内庭園（角 -2.3〜-2.07、r34〜44）：既存の木 3 本・腰掛け 2 台・2 階への階段の間に、水盤・小さな橋・飛び石の散歩道・吊り下げ式チェア
const G = frame(-2.185, 39);
const POND = [];   // 曲線の水盤（u -3.9〜3.9、v -1.95〜-0.75 を波形にした）
for (let i = 0; i <= 16; i++) { const u = -3.9 + 7.8 * i / 16; POND.push(G.xz(u, -0.8 - 0.12 * Math.sin(u * 1.3))); }
for (let i = 16; i >= 0; i--) { const u = -3.9 + 7.8 * i / 16; POND.push(G.xz(u, -1.9 + 0.1 * Math.cos(u * 1.1))); }
const G_BRIDGE = { u: -0.2, v0: -0.45, v1: -2.35, w: 0.8 };            // 水盤を渡る木の橋（中央の高さ 0.25 m）
const G_STONES = [];                                                       // 飛び石の散歩道：木の列の外（v -3.9）と西の端（u -3.9）
for (let u = -3.6; u <= 3.7; u += 0.75) G_STONES.push([u, -3.9]);
for (let v = -3.15; v <= 1.0; v += 0.75) G_STONES.push([-3.9, v]);
const G_SWING = { v: 3.0, us: [-3.9, -3.0] };
const G_SOLO = { v: 1.1, us: [0.9] };                                    // 一人用の静かな休憩席（木の列と階段の間、庭を眺める）                                // 一人用の静かな休憩席 2 脚（木の列の裏、互いに背を向ける）                             // 吊り下げ式チェア 2 脚（水盤の方を向く）

// 2. 共用ラウンジ（角 -1.12〜-0.88）：既存のソファ 2 台・掲示板・自販機に、円形ソファと座れる段（交流用の階段）
const L = frame(-1.0, 39);
const L_RING = { u: 3.05, v: -3.1, R: 1.15 };                             // 円形ソファ（中心に植栽）
const L_TIER = { u0: -4.0, u1: 0.4, steps: [[-2.2, -3.0, 0.45], [-3.0, -3.8, 0.9], [-3.8, -4.6, 1.35]] };   // 座れる段 3 段（v の範囲と上面の高さ）
const L_TSTAIR = { u0: 0.45, u1: 1.05 };                                  // 段の東の脇の上り段（蹴上げ 0.225 m × 6）

// 3. 研究の通りの展示と腰掛け（r44 の壁際、奥行き 0.5 m）。A 案の通行帯は世界の半径 r47.8〜50（幅 3.2 m）、r44.6〜47.8 は滞在帯（間取りの担当が家具を置く）
const CORR = [
  { id: 'corr-w-case', kind: 'case', a: -2.125, len: 2.4 },   // A 案：角 -2.37 は学会ホールの前の辻（lab-1-entry）になったため、庭園の扉（-2.19）と広場側の入口（-2.07〜）の間へ移した     // 学会ホールの壁：ガラスの展示ケース（研究の模型）
  { id: 'corr-w-bench', kind: 'bench', a: -2.285, len: 1.6 },  // 庭園の壁：腰掛け
  { id: 'corr-w-plinth', kind: 'plinth', a: -2.235, len: 0.9 },// 庭園の壁：小さな展示台
  { id: 'corr-e-bench', kind: 'bench', a: -1.075, len: 1.6 },  // ラウンジの壁：腰掛け
  { id: 'corr-e-case', kind: 'case', a: -0.93, len: 2.4 },     // ラウンジと会議室の壁：展示ケース
  { id: 'corr-e-plinth', kind: 'plinth', a: -0.69, len: 0.9 }, // 歩みの展示の壁：展示台
];
const CORR_R = 44.25;

// 4. 研究の谷（A 案：楕円の中心 (10.04, -61)、x 方向の半径 15.9・z 方向 9。2〜5 階は同じ形の吹き抜け）。mv の引数は改修前の世界座標
const VC = mv(10.04, -57.5);
const ART = { y: 6.2, Rx: 5.0, Rz: 4.2, W: 1.6, tilt: 0.33, N: 120 };      // メビウスの帯：1〜2 階の高さ（3 階の橋の下）
const ART_HANG = [Math.PI / 2, 4.0, 5.3];                                  // 吊り線を付ける帯の上の角（橋・空中会議室・エレベーターを避けた）
const HANG = { x: mv(-0.2, -57.5)[0], z: mv(-0.2, -57.5)[1], R: 2.3, n: 18, top: 21.4 };              // 吊り照明：黄金角（137.5°）のらせんに18本。遠景で線が過密にならないよう整理
const LIFT = { x: mv(15.2, -61.6)[0], z: mv(15.2, -61.6)[1], w: 2.0, d: 2.0, top: 21.6, door: -1 };   // ガラスのエレベーター（A 案の中心 (15.66, -66.75)。4 階の小さな吹き抜け 14.0〜18.1 × -69.3〜-65.1 を通る）。扉は南（-z）
// 5. 演奏会の舞台（代表の依頼 2026-12-08「メイン広場じゃなくて社内に移して」。M66）。研究の谷の底の食堂側の帯（谷の縁 z≒-52.2 と周回路 z≒-56.9 の間、幅 4.5 m）に置く
//    座標は A 案の世界座標をそのまま書く（floors.json の lab-1-valley と道の節点が世界座標のため）。2・3 階の回廊と 3 階の橋から見下ろせる
const STAGE = { x0: 13.9, x1: 17.1, z0: -56.2, z1: -53.3, h: 0.3 };      // 低い台（高さ 0.3 m）。周回路から 0.95 m 以上離す
const PIANO = { x: 16.0, z: -54.15 };                                     // グランドピアノ（常設）。鍵盤は -z（奏者の側）、奏者は +z を向き客席に横顔を見せる
const TIER = { xs: [12.4, 11.2, 10.0, 8.8, 7.6], z: -54.8, len: 2.2, n: [3, 3, 3, 3, 2] };   // 客席：背のない長椅子 5 台（計 14 席）。舞台（+x）を向く
const POSTER = { x: 4.2, z: -54.6, to: [4.75, -57.38] };                  // 告知ポスターの掲示板。正面を周回路の西の節点へ向ける
// 研究の谷の底の周回路（gen_interior.mjs の谷の輪の道。中心 (10.05, -61)、半径 9.55 × 4.15）。検査用の通行帯
const VALLEY_LOOP = Array.from({ length: 25 }, (_, i) => [r2(10.05 + 9.55 * Math.cos(i * Math.PI / 12)), r2(-61 + 4.15 * Math.sin(i * Math.PI / 12))]);

// ---- 衝突の型（検査と描画で同じ値を使う）：{id, poly, y0, y1, kind}
export const SPANS_VOID = true;   // 吹き抜けを 1〜5 階で貫く部材を持つ（plan-di の分解表示では呼ばれない）
export const FOOT = [];
const foot = (id, poly, y0, y1, kind = 'furniture') => FOOT.push({ id, poly, y0, y1, kind });
foot('garden-pond', POND, Y1, Y1 + 0.12, 'water');
{ const [x, z] = G.xz(G_BRIDGE.u, (G_BRIDGE.v0 + G_BRIDGE.v1) / 2); foot('garden-bridge', rect(x, z, G_BRIDGE.w, Math.abs(G_BRIDGE.v1 - G_BRIDGE.v0), G.ry(G_BRIDGE.u, 1, 0)), Y1, Y1 + 0.3, 'walkable'); }
for (const u of G_SWING.us) { const [x, z] = G.xz(u, G_SWING.v); foot('garden-swing' + u, circ(x, z, 0.5), Y1, Y1 + 1.9); }
{ const ry = G.ry(0, 1, 0); for (const u of [-4.05, -0.95]) { const [x, z] = G.xz(u, G_SWING.v); foot('garden-swing-post' + u, rect(x, z, 0.12, 0.12, ry), Y1, Y1 + 2.4); } }
{ const [x, z] = L.xz(L_RING.u, L_RING.v); foot('lounge-ring', circ(x, z, L_RING.R, 16), Y1, Y1 + 0.85); }
for (const [v0, v1, h] of L_TIER.steps) { const [x, z] = L.xz((L_TIER.u0 + L_TIER.u1) / 2, (v0 + v1) / 2); foot('lounge-tier' + h, rect(x, z, L_TIER.u1 - L_TIER.u0, Math.abs(v1 - v0), L.ry((L_TIER.u0 + L_TIER.u1) / 2, 1, 0)), Y1, Y1 + h, 'seat'); }
{ const [x, z] = L.xz((L_TSTAIR.u0 + L_TSTAIR.u1) / 2, -3.4); foot('lounge-tier-stair', rect(x, z, L_TSTAIR.u1 - L_TSTAIR.u0, 2.4, L.ry(0.75, 1, 0)), Y1, Y1 + 1.35, 'walkable'); }
for (const c of CORR) { const [x, z] = pol(CORR_R, c.a), ry = Math.atan2(-Math.cos(c.a), -Math.sin(c.a)); foot(c.id, rect(x, z, c.len, 0.5, ry), Y1, Y1 + (c.kind === 'bench' ? SEAT : 1.2), c.kind === 'bench' ? 'seat' : 'furniture'); }
foot('lift-shaft', rect(LIFT.x, LIFT.z, LIFT.w + 0.1, LIFT.d + 0.1, 0), Y1, LIFT.top);
foot('atrium-stage', rect((STAGE.x0 + STAGE.x1) / 2, (STAGE.z0 + STAGE.z1) / 2, STAGE.x1 - STAGE.x0, STAGE.z1 - STAGE.z0, 0), Y1, Y1 + STAGE.h, 'walkable');   // 舞台の席の on。台より先に置く（席の高さの検査が台を拾う）
foot('atrium-stage-piano', rect(PIANO.x + 0.05, PIANO.z + 0.15, 1.45, 1.25, 0), Y1 + STAGE.h, Y1 + STAGE.h + 1.0);
foot('atrium-stage-piano-bench', rect(PIANO.x, PIANO.z - 0.82, 0.6, 0.32, 0), Y1 + STAGE.h, Y1 + STAGE.h + 0.48);
TIER.xs.forEach((x, k) => foot('atrium-tier-' + (k + 1), rect(x, TIER.z, 0.45, TIER.len, 0), Y1, Y1 + SEAT, 'seat'));
foot('atrium-poster', rect(POSTER.x, POSTER.z, 1.25, 0.12, Math.atan2(POSTER.to[0] - POSTER.x, POSTER.to[1] - POSTER.z)), Y1, Y1 + 2.6);

// =====================================================================
// SPOTS：研究員が使う場所。stages＝行動の段階、on＝座る家具の id（その家具との当たりは数えない）
const S = [];
const seat = (x, y, z, rot, pose) => ({ x: r2(x), y: r2(y), z: r2(z), rot: r2(rot), pose });
// 庭園
{ const ss = G_SWING.us.map(u => { const [x, z] = G.xz(u, G_SWING.v - 0.12); return seat(x, Y1, z, G.rot(u, 0, -1), 'sit'); });
  const [ax, az] = G.xz(-3.45, 1.6);
  S.push({ id: 'garden-swing', kind: 'hangchair', zone: 'commons', room: 'commons-1-garden', level: 1, seats: ss, approach: [r2(ax), r2(az)], gaze: p3(G.xz(0, -1.3), Y1 + 0.3), talk: 1.4, hold: null, source: null, on: 'garden-swing', stages: ['walk_in', 'sit_swing', 'sway', 'chat', 'leave'] }); }
{ const ss = G_SOLO.us.map((u, k) => { const [x, z] = G.xz(u, G_SOLO.v); return seat(x, Y1, z, G.rot(u, 0, k ? 1 : -1), 'sit'); });   // 1 脚目は庭（gaze の v -1.3）を向く（tools/check_facing.mjs）
  S.push({ id: 'garden-solo', kind: 'solo', zone: 'commons', room: 'commons-1-garden', level: 1, seats: ss, approach: [...G.xz(0.9, 0.1)].map(r2), gaze: p3(G.xz(0, -1.3), Y1 + 0.3), talk: null, hold: 'cup', source: 'commons-cafeteria-pickup', stages: ['walk_in', 'sit_alone', 'read', 'look_garden', 'leave'], note: '一人で過ごす席。会話の相手を呼ばない（talk なし）' }); }
{ const ps = [[1.4, 4.1], [2.5, 4.1]].map(([u, v], i) => { const [x, z] = G.xz(u, v); return seat(x, Y1, z, G.rot(u, i ? -1 : 1, 0), 'stand'); });
  S.push({ id: 'garden-meet', kind: 'meet', zone: 'commons', room: 'commons-1-garden', level: 1, seats: ps, approach: [...G.xz(0.2, 4.3)].map(r2), gaze: null, talk: 1.1, hold: null, source: null, stages: ['arrive', 'wait', 'greet', 'invite', 'walk_together'] }); }
{ const [x, z] = G.xz(3.65, 0.35); const [gx, gz] = G.xz(1.5, -1.4);
  S.push({ id: 'garden-pond-view', kind: 'view', zone: 'commons', room: 'commons-1-garden', level: 1, seats: [seat(x, Y1, z, G.rot(3.65, -0.6, -1), 'stand')], approach: [...G.xz(3.6, 1.0)].map(r2), gaze: [r2(gx), Y1, r2(gz)], talk: null, hold: null, source: null, stages: ['walk_in', 'look_water', 'leave'] }); }
{ const [x, z] = G.xz(-0.2, -1.4);   // 橋の上で立ち止まる（橋の幅 0.8 m の中央。通る人が来たら退く）
  S.push({ id: 'garden-bridge-pause', kind: 'view', zone: 'commons', room: 'commons-1-garden', level: 1, seats: [seat(x, Y1 + 0.25, z, G.rot(-0.2, 1, 0), 'stand')], approach: [...G.xz(-0.2, 0.4)].map(r2), gaze: p3(G.xz(2, -1.4), Y1), talk: null, hold: null, source: null, on: 'garden-bridge', yield: true, stages: ['cross', 'pause', 'look_water', 'cross'] }); }
// ラウンジ
{ const angs = [-90, -25, -155, 150], ss = angs.map(d => { const t = d * Math.PI / 180, u = L_RING.u + 0.92 * Math.cos(t), v = L_RING.v + 0.92 * Math.sin(t), [x, z] = L.xz(u, v); return seat(x, Y1, z, L.rot(u, Math.cos(t), Math.sin(t)), 'sit'); });
  S.push({ id: 'lounge-ring', kind: 'bench', zone: 'commons', room: 'commons-1-lounge', level: 1, seats: ss, approach: [...L.xz(1.45, -2.0)].map(r2), gaze: null, talk: 1.6, hold: null, source: null, on: 'lounge-ring', stages: ['walk_in', 'sit', 'chat', 'invite', 'leave'] }); }
{ const ss = [[-3.0, 0], [-1.0, 0], [-2.0, 1], [0.0, 1], [-3.0, 2], [-1.0, 2]].map(([u, k]) => { const [v0, v1, h] = L_TIER.steps[k], [x, z] = L.xz(u, (v0 + v1) / 2 + 0.12); return seat(x, Y1 + h - SEAT, z, L.rot(u, 0, 1), 'sit'); });
  S.push({ id: 'lounge-steps', kind: 'bench', zone: 'commons', room: 'commons-1-lounge', level: 1, seats: ss, approach: [...L.xz(0.75, -1.6)].map(r2), gaze: p3(L.xz(-0.4, 4.6), Y1 + 1.7), talk: 1.0, hold: null, source: null, on: 'lounge-tier', seat_note: 'y は座面の高さ − 0.45 m（段の上面に座る）', stages: ['walk_in', 'climb', 'sit', 'chat', 'look_board', 'leave'] }); }
{ const ps = [[2.9, 3.4], [3.95, 3.4]].map(([u, v], i) => { const [x, z] = L.xz(u, v); return seat(x, Y1, z, L.rot(u, i ? -1 : 1, 0), 'stand'); });
  S.push({ id: 'lounge-meet', kind: 'meet', zone: 'commons', room: 'commons-1-lounge', level: 1, seats: ps, approach: [...L.xz(1.0, 4.3)].map(r2), gaze: null, talk: 1.05, hold: null, source: null, stages: ['arrive', 'wait', 'greet', 'invite', 'walk_together'] }); }
// 研究の通り：展示を見る（立つ）・腰掛ける。いずれも世界の半径 r44.9 以内（r44 の壁から実寸で 0.9 m。通行帯 r47.8〜50 の外）
for (const c of CORR) {
  const n = c.kind === 'bench' ? 2 : c.kind === 'case' ? 2 : 1, ss = [];
  for (let i = 0; i < n; i++) { const off = n === 1 ? 0 : (i - 0.5) * (c.kind === 'bench' ? 0.75 : 1.1), a = c.a + off / 44.9;
    const [x, z] = polW(c.kind === 'bench' ? 44.35 : 44.9, a); ss.push(seat(x, Y1, z, Math.atan2(c.kind === 'bench' ? Math.cos(a) : -Math.cos(a), c.kind === 'bench' ? Math.sin(a) : -Math.sin(a)), c.kind === 'bench' ? 'sit' : 'stand')); }
  const [gx, gz] = polW(44.1, c.a), [ax, az] = polW(45.7, c.a);   // 接近位置は壁から実寸で 1.7 m（滞在帯の中。間取りの担当の家具は利用位置と接近位置を 1 m 避ける）
  S.push({ id: c.id, kind: c.kind === 'bench' ? 'bench' : 'exhibit', zone: 'research', room: c.a < -1.92 ? 'lab-1-corr-w' : 'lab-1-corr-e', level: 1, seats: ss, approach: [r2(ax), r2(az)], gaze: c.kind === 'bench' ? null : [r2(gx), Y1 + 1.1, r2(gz)], talk: c.kind === 'bench' ? 0.75 : 1.1, hold: null, source: null, on: c.kind === 'bench' ? c.id : null, stages: c.kind === 'bench' ? ['step_aside', 'sit', 'chat', 'leave'] : ['step_aside', 'look', 'point', 'talk', 'leave'] });
}
// 研究の谷：エレベーターの待ち（各階）・かごの中・3 階の橋・2 階の回廊の眺め
const LIFT_LANDING_Z = mv(15.2, -63.75)[1];   // 2〜5 階の乗り場の床の南の端（回廊の床の縁の上。A 案で -69.72）
const LIFT_S = r2(LIFT.z - LIFT.d / 2);        // かごの扉の面（南）
for (let l = 1; l <= 5; l++) {
  const y = LY(l), wx = r2(LIFT.x + 1.55), wz = r2(l === 1 ? LIFT_S - 0.35 : LIFT_LANDING_Z - 0.5);   // 待つ位置は扉の面・乗り場の端からの実寸で決める
  S.push({ id: 'lift-wait-' + l, kind: 'wait', zone: 'research', room: l === 1 ? 'lab-1-valley' : `lab-${l}-sky`, level: l, seats: [seat(wx, y, wz, Math.atan2(LIFT.x - wx, LIFT_S - wz), 'stand')], approach: [LIFT.x, r2(l === 1 ? LIFT_S - 0.5 : LIFT_LANDING_Z - 0.65)], gaze: [LIFT.x, y + 1.2, LIFT.z - 1], talk: null, hold: null, source: null, lift: 'atrium-lift', stages: ['call', 'wait', 'board', 'ride', 'exit'] });
}
S.push({ id: 'lift-ride', kind: 'ride', zone: 'research', room: 'atrium-lift', level: 1, seats: [seat(LIFT.x - 0.45, Y1, LIFT.z, Math.PI, 'stand'), seat(LIFT.x + 0.45, Y1, LIFT.z, Math.PI, 'stand')], approach: [LIFT.x, r2(LIFT_S - 0.5)], gaze: [VC[0], ART.y, VC[1]], talk: 0.9, hold: null, source: null, lift: 'atrium-lift', y_note: 'y はかごの床。かごが動く間は car.position.y を足す', stages: ['board', 'turn_to_door', 'ride', 'exit'] });
const B3 = mv(6.12, -57.5);   // 3 階の橋の中央の東寄り。2 人の間隔 1.1 m は実寸で足す
S.push({ id: 'bridge3-view', kind: 'view', zone: 'research', room: 'lab-3-bridge', level: 3, seats: [seat(B3[0], LY(3), B3[1] + 0.55, Math.PI / 2, 'stand'), seat(B3[0], LY(3), B3[1] - 0.55, Math.PI / 2, 'stand')], approach: mv(4.9, -57.5), gaze: [VC[0], ART.y, VC[1]], talk: 1.1, hold: null, source: null, stages: ['cross', 'stop', 'look_down', 'talk', 'cross'] });
S.push({ id: 'sky2-view', kind: 'view', zone: 'research', room: 'lab-2-sky', level: 2, seats: [seat(...p3(mv(9.45, -50.45), LY(2)), Math.PI, 'stand'), seat(...p3(mv(10.55, -50.45), LY(2)), Math.PI, 'stand')], approach: mv(10, -49.3), gaze: [VC[0], ART.y, VC[1]], talk: 1.1, hold: null, source: null, stages: ['walk', 'stop', 'lean_rail', 'talk', 'walk'] });
// 演奏会（life-preview.js の MUS）：舞台の席 0＝ピアノ、1＝メイン研究員（コントラバス）、2＝もう 1 人の奏者。gaze は置かない（奏者は席の rot を向く。ピアノの奏者は横顔）
{ const yS = Y1 + STAGE.h;
  S.push({ id: 'atrium-stage', kind: 'event', zone: 'research', room: 'lab-1-valley', level: 1, seats: [seat(PIANO.x, yS, PIANO.z - 0.82, 0, 'sit'), seat(14.75, yS, -54.5, -Math.PI / 2, 'stand'), seat(14.75, yS, -55.6, -Math.PI / 2, 'stand')], approach: [15.3, -56.9], gaze: null, talk: null, hold: null, source: null, on: 'atrium-stage', stages: ['walk_in', 'step_up', 'tune', 'play', 'bow', 'leave'] }); }
TIER.xs.forEach((x, k) => { const ss = Array.from({ length: TIER.n[k] }, (_, i) => seat(x + 0.05, Y1, TIER.z + (i - (TIER.n[k] - 1) / 2) * 0.65, Math.PI / 2, 'sit'));
  S.push({ id: 'atrium-tier-' + (k + 1), kind: 'event', zone: 'research', room: 'lab-1-valley', level: 1, seats: ss, approach: [r2(x + 0.6), -56.3], gaze: [r2((STAGE.x0 + STAGE.x1) / 2), Y1 + 1.4, r2((STAGE.z0 + STAGE.z1) / 2)], talk: null, hold: null, source: null, on: 'atrium-tier-' + (k + 1), stages: ['walk_in', 'sit', 'listen', 'clap', 'leave'] }); });
{ const L = Math.hypot(POSTER.to[0] - POSTER.x, POSTER.to[1] - POSTER.z), fx = (POSTER.to[0] - POSTER.x) / L, fz = (POSTER.to[1] - POSTER.z) / L, x = POSTER.x + fx * 0.9, z = POSTER.z + fz * 0.9;
  S.push({ id: 'atrium-poster', kind: 'exhibit', zone: 'research', room: 'lab-1-valley', level: 1, seats: [seat(x, Y1, z, Math.atan2(-fx, -fz), 'stand')], approach: [r2(POSTER.x + fx * 1.5), r2(POSTER.z + fz * 1.5)], gaze: [POSTER.x, Y1 + 1.8, POSTER.z], talk: null, hold: null, source: null, stages: ['walk', 'stop', 'look', 'leave'] }); }
export const SPOTS = S;

// 通行帯（検査用）：中心線と幅。利用位置はこの帯の外、接近位置は帯の中でよい
export const LANES = [
  { id: 'corr-w', level: 1, arc: { r0: hqR(45), r1: hqR(47.2), a0: -2.6, a1: -1.92 } },   // arc の r は世界の半径（r47.8〜50）。検査は世界座標から半径を求めて比べる
  { id: 'corr-e', level: 1, arc: { r0: hqR(45), r1: hqR(47.2), a0: -1.22, a1: -0.55 } },
  { id: 'garden-path', level: 1, line: [G.xz(0, 4.9), G.xz(0, 1.0), G.xz(-0.2, 0.6), G.xz(-3.9, 1.0), G.xz(-3.9, -3.9), G.xz(3.7, -3.9)], w: 0.9 },
  { id: 'garden-bridge', level: 1, line: [G.xz(-0.2, 0.6), G.xz(-0.2, -3.9)], w: 0.8 },
  { id: 'lounge-path', level: 1, line: [L.xz(0.9, 4.6), L.xz(1.3, 0.5), L.xz(1.45, -1.6)], w: 1.0 },
  { id: 'atrium-south-1', level: 1, line: [[0, -65.6], [10, -66.0], [20, -65.6]].map(p => mv(...p)), w: 1.5 },
  ...[2, 3, 4, 5].map(l => ({ id: 'sky-south-' + l, level: l, line: [[0, -65.6], [10, -66.0], [20, -65.6]].map(p => mv(...p)), w: 1.5 })),
  { id: 'sky-north-2', level: 2, line: [[0, -48.9], [10, -49.0], [20, -48.9]].map(p => mv(...p)), w: 1.5 },
  { id: 'bridge-3', level: 3, line: [[5.2, -50.6], [4.4, -64.0]].map(p => mv(...p)), w: 1.5 },
  { id: 'valley-loop', level: 1, line: VALLEY_LOOP, w: 1.2 },   // M66：舞台・客席・掲示板がこの道を塞がないことを確かめる
];

// =====================================================================
// 描画
const segBox = (M, p, q, t, color) => {   // 3D の 2 点を結ぶ細い角材（吊り線・梁）
  const d = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]), Ln = d.length(); if (Ln < 1e-3) return;
  const m = new THREE.Matrix4().compose(new THREE.Vector3((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize()), new THREE.Vector3(t, t, Ln));
  M.addGeo(new THREE.BoxGeometry(1, 1, 1), color, m);
};
const strip = (M, p, q, h, color) => tri(M, [[p[0], p[1], p[2]], [q[0], q[1], q[2]], [q[0], q[1] + h, q[2]], [p[0], p[1], p[2]], [q[0], q[1] + h, q[2]], [p[0], p[1] + h, p[2]]], color);   // 縦の細い帯（2 三角形）。光る線に使う
const tri = (M, pts, color) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3)); M.addGeo(g, color); };
// メビウスの帯の点：t は 0〜2π、s は -1〜1（幅の位置）
function mob(t, s) {
  const { Rx, Rz, W, tilt, y } = ART, rx = Math.cos(t), rz = Math.sin(t), h = t / 2;
  const dx = Math.cos(h) * rx, dy = Math.sin(h), dz = Math.cos(h) * rz;   // 幅の向き：半径の向きと上を t/2 で回す
  const lx = Rx * rx + s * W / 2 * dx, ly = s * W / 2 * dy, lz = Rz * rz + s * W / 2 * dz;
  const c = Math.cos(tilt), sn = Math.sin(tilt);                         // x 軸まわりに傾ける
  return [VC[0] + lx, y + ly * c - lz * sn, VC[1] + ly * sn + lz * c];
}
const ellipse = (cx, cz, rx, rz, n) => Array.from({ length: n }, (_, i) => [cx + rx * Math.cos(i * 2 * Math.PI / n), cz + rz * Math.sin(i * 2 * Math.PI / n)]);

export function build(scene, ctx = {}, D) {
  const night = !!ctx.night, top5 = ctx.maxLevel ?? 5;   // maxLevel：この階より上の部材を作らない（plan-di の「この階まで」に合わせる）
  const M = new Mesh(), Lt = new Mesh(), Art = new Mesh();   // 家具と構造／光る部材（照らされない色）／アート（三角形を別に数える）
  const lightC = night ? '#e6f2ff' : '#f2f7fb', warmC = night ? '#ffe2b8' : '#f7efe2';
  const WOOD = '#c8a77c', WOODL = '#e2cfb0', WHITE = '#f6f6f3', STEEL = '#c3cad2', GLASS = '#dfe8f0', STONE = '#e9e4da', CUSH = '#d9cdb8';

  // ---- 1. 屋内庭園
  { const [cx, cz] = G.xz(0, -1.35), W = POND.map(([x, z]) => [cx + (x - cx) * 0.97, cz + (z - cz) * 0.86]);
    M.slab(POND, [W], Y1 + 0.12, 0.12, STONE); M.slab(W, [], Y1 + 0.06, 0, '#5fa9c1');
    // 水面の反射と波紋を追加し、橋の下にも連続した水面が見えるようにする。
    for (const [rx, rz, col] of [[2.7, 0.43, '#a8d7df'], [1.65, 0.26, '#d0e9e5'], [0.8, 0.14, '#8bcbd6']]) {
      const ring = ellipse(cx, cz, rx, rz, 20); M.slab(ring, [], Y1 + 0.071, 0.006, col);
    }
    for (const [u, v] of [[-2.8, -1.0], [-1.15, -1.48], [1.15, -1.05], [2.8, -1.55]]) {
      const [x, z] = G.xz(u, v); M.slab(ellipse(x, z, 0.26, 0.07, 12), [], Y1 + 0.078, 0.004, '#d7eff0');
    }
  }   // 水盤：石の縁・濃い水面・反射の波紋
  { const b = G_BRIDGE, ry = G.ry(b.u, 1, 0), n = 5;                        // 木の橋：5 枚の板で中央を 0.25 m 上げた弓形。両側に低い手すり
    for (let i = 0; i < n; i++) { const v = b.v0 + (b.v1 - b.v0) * (i + 0.5) / n, h = 0.12 + 0.13 * Math.sin(Math.PI * (i + 0.5) / n), [x, z] = G.xz(b.u, v); M.box(x, Y1, z, b.w, h, Math.abs(b.v1 - b.v0) / n + 0.02, ry, WOOD); }
    for (const k of [-1, 1]) { const p = [], u = b.u + k * (b.w / 2 - 0.04); for (let i = 0; i <= 6; i++) { const v = b.v0 + (b.v1 - b.v0) * i / 6, [x, z] = G.xz(u, v); p.push([x, Y1 + 0.12 + 0.13 * Math.sin(Math.PI * i / 6) + 0.6, z]); }
      for (let i = 0; i < 6; i++) segBox(M, p[i], p[i + 1], 0.05, WOODL); for (const i of [0, 3, 6]) segBox(M, p[i], [p[i][0], Y1 + 0.1, p[i][2]], 0.05, WOODL); }
  }
  for (const [u, v] of G_STONES) { const [x, z] = G.xz(u, v); M.cyl(x, Y1, z, 0.3, 0.3, 0.05, 8, '#d8d2c6'); }   // 飛び石
  for (let u = -3.8; u <= 3.9; u += 0.95) { const [x, z] = G.xz(u, -4.65); M.ball(x, Y1 + 0.3, z, 0.42, u % 2 > 0 ? '#7cb86a' : '#5f9e57', 0.8); }   // ガラスの外壁際の低い植栽
  for (const [u, v] of [[-0.9, -0.55], [1.0, -0.6], [3.0, -2.2], [-2.0, -2.25]]) { const [x, z] = G.xz(u, v); M.ball(x, Y1 + 0.15, z, 0.3, '#8cc477', 0.7); }   // 水辺の草
  { const ry = G.ry(0, 1, 0), [x0, z0] = G.xz(-4.45, G_SWING.v), [x1, z1] = G.xz(-2.45, G_SWING.v), [xm, zm] = G.xz(-3.45, G_SWING.v);   // 吊り下げ式チェアの木の門形
    M.box(x0, Y1, z0, 0.12, 2.4, 0.12, ry, WOOD); M.box(x1, Y1, z1, 0.12, 2.4, 0.12, ry, WOOD); M.box(xm, Y1 + 2.4, zm, 2.15, 0.14, 0.16, ry, WOOD);
    for (const u of G_SWING.us) { const [x, z] = G.xz(u, G_SWING.v), [bx, bz] = G.xz(u, G_SWING.v + 0.3);
      segBox(M, [x, Y1 + 2.4, z], [x, Y1 + 1.55, z], 0.03, STEEL);
      M.ball(bx, Y1 + 0.95, bz, 0.5, '#f1ede4', 1.25);                       // 卵形の殻（背が水盤と反対側）
      M.cyl(x, Y1 + 0.38, z, 0.42, 0.42, 0.08, 10, CUSH); M.box(bx, Y1 + 0.45, bz, 0.6, 0.6, 0.12, G.ry(u, 1, 0), '#e8b84a'); } }
  // 一人用の静かな休憩席（代表の項目 10）：背の高い一人掛けの椅子と小さな脇机。間に植栽を立てて視線を切る
  for (const [k, u] of G_SOLO.us.entries()) {
    const [x, z] = G.xz(u, G_SOLO.v), ry = G.ry(u, 1, 0), [bx, bz] = G.xz(u, G_SOLO.v + (k ? -0.34 : 0.34));
    M.cyl(x, Y1, z, 0.34, 0.3, 0.42, 10, WOODL);                            // 座面
    M.ball(bx, Y1 + 0.52, bz, 0.46, '#f1ede4', 1.15);                       // 背の高い殻（音と視線を切る）
    M.cyl(x, Y1 + 0.42, z, 0.3, 0.3, 0.07, 10, CUSH);
    const [tx, tz] = G.xz(u + 0.6, G_SOLO.v); M.cyl(tx, Y1, tz, 0.16, 0.14, 0.52, 8, WOOD); M.cyl(tx, Y1 + 0.52, tz, 0.3, 0.3, 0.04, 10, WOODL);
  }
  { const [px, pz] = G.xz(G_SOLO.us[0] - 0.75, G_SOLO.v + 0.2); M.cyl(px, Y1, pz, 0.3, 0.26, 0.5, 8, '#d9d4c9'); M.ball(px, Y1 + 1.1, pz, 0.6, '#6fae5e', 1.3); }   // 視線を切る植栽
  // ---- 2. 共用ラウンジ
  { const { u, v, R } = L_RING, [x, z] = L.xz(u, v);
    M.cyl(x, Y1, z, R, R, SEAT, 20, '#d7c7ae'); M.cyl(x, Y1 + SEAT, z, R - 0.02, R - 0.02, 0.06, 20, '#efe6d6');   // 座面
    M.cyl(x, Y1, z, 0.55, 0.55, 0.9, 16, '#cdb99a');                       // 背もたれの輪
    M.cyl(x, Y1 + 0.9, z, 0.4, 0.45, 0.3, 12, '#e9e4da'); M.ball(x, Y1 + 1.6, z, 0.65, '#6fae5e', 1.3); M.ball(x, Y1 + 2.1, z, 0.45, '#7cbf6a', 1.2);   // 中心の植栽
    for (let i = 0; i < 3; i++) { const a = i * 2.1 + 0.4; Lt.cyl(x + Math.cos(a) * 0.7, Y1 + 2.6 + i * 0.25, z + Math.sin(a) * 0.7, 0.14, 0.18, 0.2, 10, warmC); segBox(M, [x + Math.cos(a) * 0.7, Y1 + 2.8 + i * 0.25, z + Math.sin(a) * 0.7], [x + Math.cos(a) * 0.7, Y1 + 3.95, z + Math.sin(a) * 0.7], 0.015, STEEL); } }
  { const uc = (L_TIER.u0 + L_TIER.u1) / 2, ry = L.ry(uc, 1, 0);
    for (const [v0, v1, h] of L_TIER.steps) { const [x, z] = L.xz(uc, (v0 + v1) / 2); M.box(x, Y1, z, L_TIER.u1 - L_TIER.u0, h, Math.abs(v1 - v0), ry, WOODL); M.box(x, Y1 + h, z, L_TIER.u1 - L_TIER.u0 - 0.02, 0.02, Math.abs(v1 - v0) - 0.02, ry, WOOD); }
    for (const [u, k] of [[-3.0, 0], [-1.0, 0], [-2.0, 1], [0.0, 1], [-3.0, 2], [-1.0, 2]]) { const [v0, v1, h] = L_TIER.steps[k], [x, z] = L.xz(u, (v0 + v1) / 2); M.box(x, Y1 + h, z, 0.55, 0.06, 0.5, ry, ['#a9cdee', '#e8b84a', '#d97757'][k]); }   // 座布団
    for (let i = 0; i < 6; i++) { const v = -2.2 - 0.4 * (i + 0.5), [x, z] = L.xz((L_TSTAIR.u0 + L_TSTAIR.u1) / 2, v); M.box(x, Y1, z, L_TSTAIR.u1 - L_TSTAIR.u0, 0.225 * (i + 1), 0.4, ry, WOODL); }
    const [lx, lz] = L.xz(uc, -2.21); Lt.box(lx, Y1 + 0.05, lz, L_TIER.u1 - L_TIER.u0, 0.03, 0.03, ry, warmC);   // 段の足元の間接照明
    for (const [u, v] of [[-4.0, -1.6], [4.1, -0.9]]) { const [x, z] = L.xz(u, v); M.cyl(x, Y1, z, 0.3, 0.35, 0.6, 10, '#e9e4da'); M.ball(x, Y1 + 1.2, z, 0.5, '#5f9e57', 1.4); } }
  // ---- 3. 研究の通りの展示と腰掛け
  for (const c of CORR) {
    const [x, z] = pol(CORR_R, c.a), ry = Math.atan2(-Math.cos(c.a), -Math.sin(c.a)), [ix, iz] = pol(44.05, c.a);
    if (c.kind === 'bench') { M.box(x, Y1, z, c.len, SEAT, 0.5, ry, WOOD); M.box(ix, Y1 + SEAT, iz, c.len, 0.45, 0.08, ry, WOODL); Lt.box(x, Y1 + 0.02, z, c.len - 0.1, 0.02, 0.4, ry, lightC); }
    if (c.kind === 'case') {   // 壁のくぼみ：白い枠の中に低い台と研究の模型。天板の下に間接照明
      M.box(ix, Y1, iz, c.len + 0.3, 2.4, 0.1, ry, '#ffffff'); M.box(x, Y1, z, c.len, 0.9, 0.5, ry, WHITE);
      M.box(x, Y1 + 0.9, z, c.len, 0.7, 0.46, ry, GLASS);   // ガラスのケース（不透明の淡い色で表す）
      for (let i = 0; i < 3; i++) { const [mx, mz] = pol(CORR_R, c.a + (i - 1) * 0.7 / 44.25); M.box(mx, Y1 + 0.9, mz, 0.3, 0.2 + 0.15 * i, 0.25, ry + i, ['#7fb2e5', '#e8b84a', '#97d6ca'][i]); }
      Lt.box(ix, Y1 + 2.3, iz, c.len, 0.04, 0.12, ry, lightC); }
    if (c.kind === 'plinth') { M.cyl(x, Y1, z, 0.35, 0.4, 1.0, 12, WHITE); M.ball(x, Y1 + 1.25, z, 0.22, '#7fb2e5'); Lt.cyl(x, Y1 + 1.0, z, 0.36, 0.36, 0.03, 12, lightC); }
  }
  // ---- 4. 研究の谷
  // 4a. メビウスの帯（白の帯に 10 本おきの木の桟。片側の縁に淡い青の光の線）
  { const N = ART.N;
    for (let i = 0; i < N; i++) { const t0 = i / N * 2 * Math.PI, t1 = (i + 1) / N * 2 * Math.PI, a = mob(t0, -1), b = mob(t0, 1), c = mob(t1, 1), d = mob(t1, -1);
      tri(Art, [a, b, c, a, c, d], i % 10 === 0 ? WOOD : '#f4f6f8');
      if (i % 5 === 0) segBox(Art, mob(t0, -1.05), mob(t0, 1.05), 0.07, WOOD); }
    for (let i = 0; i < 2 * N; i++) strip(Lt, mob(i / N * 2 * Math.PI, 1.02), mob((i + 1) / N * 2 * Math.PI, 1.02), 0.07, lightC);   // 1 本の縁を 2 周
    for (const t of ART_HANG) { const p = mob(t, 0); segBox(Art, p, [p[0], top5 >= 5 ? 21.4 : LY(top5 + 1) - 0.4, p[2]], 0.025, STEEL); }
    // 水盤の縁の光（floors.json の水盤 7 × 3.4 m の外周。水盤の中心は mv で移し、縁までの距離は実寸）
    const [wx, wz] = mv(10.04, -58.1);
    for (const [x, z, w, d] of [[wx, wz - 1.72, 7.1, 0.05], [wx, wz + 1.72, 7.1, 0.05], [wx - 3.52, wz, 0.05, 3.4], [wx + 3.52, wz, 0.05, 3.4]]) Lt.box(x, Y1 + 0.06, z, w, 0.03, d, 0, lightC); }
  // 4b. 吊り照明：黄金角のらせん（フィボナッチ配置）。中心ほど長く、先端が放物面に並ぶ
  if (top5 >= 5) for (let k = 0; k < HANG.n; k++) { const rr = HANG.R * Math.sqrt((k + 0.5) / HANG.n), th = k * 2.39996, x = HANG.x + rr * Math.cos(th), z = HANG.z + rr * Math.sin(th) * 0.85, yb = 11.4 + 3.2 * (rr / HANG.R) ** 2;
    segBox(Art, [x, yb + 0.5, z], [x, HANG.top, z], 0.012, STEEL); Lt.cyl(x, yb, z, 0.05, 0.05, 0.5, 6, lightC); }
  // 4c. 2〜5 階の吹き抜けの縁：床の端の下に間接照明の線（研究の谷の吹き抜けのみ。庭園の吹き抜けは除く）
  if (D) { const B = D.buildings.find(b => b.id === 'hq');
    for (const f of B.floors.filter(f => f.level >= 2 && f.level <= top5)) for (const v of f.voids) { if (Math.max(...v.map(p => p[0])) < -6) continue;
      for (let i = 0; i < v.length; i++) { const a = v[i], b = v[(i + 1) % v.length]; strip(Lt, [a[0], f.y - 0.36, a[1]], [b[0], f.y - 0.36, b[1]], 0.06, lightC); } } }
  // 4d. 3 階の橋：ガラスの手すり・木の笠木・下の弓形の梁・橋の裏の光
  if (top5 >= 3) { const W0 = mv(4.3, -50.4), W1 = mv(2.6, -63.9), E0 = mv(7.1, -50.6), E1 = mv(6.2, -64.2), y = LY(3), n = 10, lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    { const mW = lerp(W0, W1, 0.5), mE = lerp(E0, E1, 0.5), ry = Math.atan2(-((W1[1] + E1[1]) - (W0[1] + E0[1])), (W1[0] + E1[0]) - (W0[0] + E0[0])), Ln = (Math.hypot(W1[0] - W0[0], W1[1] - W0[1]) + Math.hypot(E1[0] - E0[0], E1[1] - E0[1])) / 2;
      M.box((mW[0] + mE[0]) / 2, y - 0.13, (mW[1] + mE[1]) / 2, Ln, 0.12, Math.hypot(mE[0] - mW[0], mE[1] - mW[1]), ry, WOODL); }   // 橋の床板：西と東の手すりの間に 1 枚（Codex 2026-12-08 の追加は手すりごとに幅 1.5 m の板を中心に置き、外へはみ出し中央が空いていたため直した）。上面は階の床より 1 cm 下げ、床と重ならない
    for (const [p, q] of [[W0, W1], [E0, E1]]) { const ry = Math.atan2(-(q[1] - p[1]), q[0] - p[0]), Ln = Math.hypot(q[0] - p[0], q[1] - p[1]), m = lerp(p, q, 0.5);
      M.box(m[0], y, m[1], Ln, RAIL - 0.06, 0.03, ry, GLASS); M.box(m[0], y + RAIL - 0.06, m[1], Ln, 0.06, 0.1, ry, WOOD);
      for (let i = 0; i < n; i++) { const a = lerp(p, q, i / n), b = lerp(p, q, (i + 1) / n), da = 0.35 + 0.9 * (1 - Math.sin(Math.PI * i / n)), db = 0.35 + 0.9 * (1 - Math.sin(Math.PI * (i + 1) / n)); segBox(M, [a[0], y - 0.3 - da * 0.6, a[1]], [b[0], y - 0.3 - db * 0.6, b[1]], 0.16, '#eef0f2'); } }
    const c0 = lerp(W0, E0, 0.5), c1 = lerp(W1, E1, 0.5); segBox(Lt, [c0[0], y - 0.32, c0[1]], [c1[0], y - 0.32, c1[1]], 0.08, lightC); }
  // 4e. 4 階の空中会議室（A 案の中心 (15.37, -60.89)、半径 3 m）：天窓から吊る 6 本の線と床の下の光の輪
  if (top5 >= 4) { const [px, pz] = mv(15.04, -57.36), y = LY(4);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + 0.3; segBox(M, [px + 2.75 * Math.cos(a), y + 3.0, pz + 2.75 * Math.sin(a)], [px + 2.2 * Math.cos(a), 21.4, pz + 2.2 * Math.sin(a)], 0.035, STEEL); }
    M.cyl(px, y - 0.45, pz, 3.0, 2.3, 0.45, 24, '#f4f4f2');                 // 床の下の丸い底
    const ring = ellipse(px, pz, 2.4, 2.4, 24); for (let i = 0; i < 24; i++) { const a = ring[i], b = ring[(i + 1) % 24]; strip(Lt, [a[0], y - 0.5, a[1]], [b[0], y - 0.5, b[1]], 0.07, lightC); } }
  // 4f. ガラスのエレベーター：白い柱 4 本と各階の枠。扉の側（南）に各階の乗り場の床と手すり
  const { x: ex, z: ez, w: ew, d: ed } = LIFT, top = top5 >= 5 ? LIFT.top : LY(top5 + 1) - 0.4;
  for (const [i, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) M.box(ex + i * ew / 2, Y1, ez + k * ed / 2, 0.12, top - Y1, 0.12, 0, '#f4f4f2');
  for (let l = 1; l <= top5; l++) { const y = LY(l); for (const [x, z, w, d] of [[ex, ez - ed / 2, ew, 0.08], [ex, ez + ed / 2, ew, 0.08], [ex - ew / 2, ez, 0.08, ed], [ex + ew / 2, ez, 0.08, ed]]) { M.box(x, y - 0.15, z, w, 0.15, d, 0, '#f4f4f2'); M.box(x, y + 2.6, z, w, 0.06, d, 0, STEEL); }
    if (l > 1) { M.box(ex, y - 0.2, (ez - ed / 2 + LIFT_LANDING_Z) / 2, 1.8, 0.2, ez - ed / 2 - LIFT_LANDING_Z, 0, '#efe9df');
      for (const s of [-1, 1]) M.box(ex + s * 0.92, y, (ez - ed / 2 + LIFT_LANDING_Z) / 2, 0.03, RAIL, ez - ed / 2 - LIFT_LANDING_Z, 0, GLASS); } }
  if (top5 >= 5) M.box(ex, top, ez, ew + 0.2, 0.3, ed + 0.2, 0, '#f4f4f2');                // 機械の箱（天窓の下）
  for (let i = 0; i < top5 - 1; i++) Lt.box(ex, Y1 + 0.3 + i * 5, ez + ed / 2 + 0.07, 0.05, 4.4, 0.03, 0, lightC);   // 背面の縦の光の線

  // ---- 5. 演奏会の舞台・グランドピアノ・客席・告知ポスター（M66。屋外のメイン広場 plaza.js から移した）
  { const { x0, x1, z0, z1, h } = STAGE, sx = (x0 + x1) / 2, sz = (z0 + z1) / 2, yS = Y1 + h;
    M.box(sx, Y1, sz, x1 - x0, h - 0.03, z1 - z0, 0, WHITE); M.box(sx, yS - 0.03, sz, x1 - x0 + 0.04, 0.03, z1 - z0 + 0.04, 0, WOODL);   // 白い台と木の床板
    Lt.box(x0 - 0.01, Y1 + 0.1, sz, 0.02, 0.04, z1 - z0 - 0.2, 0, warmC);                                                                // 客席側の縁の足元灯
    const { x: px, z: pz } = PIANO, py = yS, black = '#171b21', blackTop = '#252b33', ivory = '#f4f0e5';
    // 本体（側板 0.3 m、奥行き 1.4 m の小型のグランド）は脚 0.62 m の上。尾の側を細くするため 2 つの箱に分ける。鍵盤は -z（奏者の側）
    M.box(px, py + 0.62, pz + 0.05, 1.4, 0.3, 0.9, 0, black); M.box(px + 0.2, py + 0.62, pz + 0.6, 0.9, 0.3, 0.3, 0, black);
    M.box(px, py + 0.92, pz + 0.05, 1.34, 0.02, 0.84, 0, blackTop); M.box(px - 0.3, py + 0.94, pz + 0.25, 0.02, 0.6, 0.9, 0, blackTop);   // 天板と開いた屋根の突き上げ
    M.box(px, py + 0.72, pz - 0.48, 1.2, 0.06, 0.18, 0, ivory); for (let i = 0; i < 7; i++) M.box(px - 0.45 + i * 0.15, py + 0.78, pz - 0.44, 0.05, 0.03, 0.09, 0, black);   // 白鍵の帯と黒鍵
    M.box(px, py + 0.92, pz - 0.34, 0.7, 0.22, 0.03, 0, black);                                                                       // 譜面台
    for (const [dx, dz] of [[-0.58, -0.3], [0.58, -0.3], [0.25, 0.62]]) M.cyl(px + dx, py, pz + dz, 0.05, 0.06, 0.62, 8, black);     // 3 本脚
    M.box(px, py + 0.04, pz - 0.36, 0.3, 0.04, 0.1, 0, '#c7a46b'); M.box(px, py, pz - 0.82, 0.6, 0.48, 0.32, 0, black);              // ペダルと椅子
    // 客席：背のない木の長椅子と座布団
    TIER.xs.forEach((x, k) => { M.box(x, Y1, TIER.z, 0.45, SEAT - 0.05, TIER.len, 0, WOOD); M.box(x, Y1 + SEAT - 0.05, TIER.z, 0.45, 0.05, TIER.len, 0, CUSH); });
    // 告知ポスター：木の枠の掲示板に「近日開催」の見出し・演目・日時の行・ピアノとベースの印
    const ry = Math.atan2(POSTER.to[0] - POSTER.x, POSTER.to[1] - POSTER.z), fx = Math.sin(ry), fz = Math.cos(ry), ux = Math.cos(ry), uz = -Math.sin(ry), bx = POSTER.x, bz = POSTER.z;
    const F = (u, y, hh, w, t, col) => M.box(bx + ux * u + fx * t, Y1 + y, bz + uz * u + fz * t, w, hh, 0.02, ry, col);
    for (const u of [-0.5, 0.5]) M.box(bx + ux * u, Y1, bz + uz * u, 0.06, 1.0, 0.06, ry, '#2b2f36');
    M.box(bx, Y1 + 1.0, bz, 1.22, 1.6, 0.06, ry, '#6e4d3a'); F(0, 1.08, 1.44, 1.04, 0.04, '#f7f1e6');
    F(0, 2.26, 0.16, 0.86, 0.055, '#1e7a55'); F(-0.16, 1.98, 0.055, 0.62, 0.055, '#c0603f');
    F(0.09, 1.82, 0.045, 0.42, 0.055, '#5f6b7a'); F(-0.06, 1.66, 0.045, 0.78, 0.055, '#5f6b7a'); F(0.02, 1.5, 0.045, 0.62, 0.055, '#5f6b7a');
    F(-0.25, 1.18, 0.2, 0.3, 0.055, '#171b21'); F(0.25, 1.16, 0.26, 0.1, 0.055, '#7a4b2b'); }

  // ---- かご（別の Mesh で上下に動かす）
  const K = new Mesh(), cw = ew - 0.25, cd = ed - 0.25;
  K.box(0, 0, 0, cw, 0.12, cd, 0, '#e9e4da'); K.box(0, 2.35, 0, cw, 0.1, cd, 0, '#f4f4f2');
  for (const [i, k] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) K.box(i * cw / 2, 0.12, k * cd / 2, 0.06, 2.23, 0.06, 0, STEEL);
  for (const [x, z, w, d] of [[0, cd / 2, cw, 0.04], [-cw / 2, 0, 0.04, cd], [cw / 2, 0, 0.04, cd]]) K.box(x, 0.95, z, w, 0.05, d, 0, WOOD);   // 腰の手すり（扉の側はなし）
  const lightMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const car = K.build(mat); car.name = 'atrium-lift-car'; car.position.set(ex, Y1, ez);
  const cl = new Mesh(); cl.box(0, 2.3, 0, cw * 0.7, 0.04, cd * 0.7, 0, lightC); car.add(cl.build(lightMat));
  car.userData = { kind: 'elevator', id: 'atrium-lift', levels: { 1: LY(1), 2: LY(2), 3: LY(3), 4: LY(4), 5: LY(5) }, target: Y1, speed: 1.6,
    goTo(l) { this.target = this.levels[l] ?? this.target; },
    tick(dt) { const d = this.target - car.position.y; car.position.y += Math.sign(d) * Math.min(Math.abs(d), this.speed * dt); return Math.abs(d) < 1e-3; },   // 着いたら true
    level() { return Math.round((car.position.y - Y1) / FH) + 1; } };

  // キネティックアート（代表の項目 14）：研究の谷の上（3〜4 階の高さ）で、球 7 個がゆっくり上下する
  const kin = new THREE.Group(); kin.name = 'atrium-kinetic'; kin.userData.dynamic = true;
  if (top5 >= 4) {
    const kb = [], kmat = [new THREE.MeshLambertMaterial({ color: '#eceae4' }), new THREE.MeshLambertMaterial({ color: '#1F4E79' }), new THREE.MeshLambertMaterial({ color: '#c8b6a0' })];
    const kgeo = new THREE.SphereGeometry(0.27, 10, 7);
    for (let i = 0; i < 7; i++) {
      const t = i * 2.3999, rr = 1.5 + 2.1 * ((i * 3 % 5) / 4), m = new THREE.Mesh(kgeo, kmat[i % 3]);
      const base = 12.2 + (i % 4) * 0.6;
      m.position.set(VC[0] + rr * Math.cos(t), base, VC[1] + rr * Math.sin(t) * 0.84);
      kin.add(m); kb.push({ m, base, amp: 0.65 + 0.3 * (i % 3), ph: i * 0.9 });
    }
    let kt = 0;
    kin.userData.tick = (dt = 0.016) => { kt += dt; for (const b of kb) b.m.position.y = b.base + b.amp * Math.sin(kt * 0.35 + b.ph); };
  }
  const out = [M.build(mat), Lt.build(lightMat), Art.build(mat), car, kin];
  out[0].name = 'atrium-furniture'; out[1].name = 'atrium-lights'; out[2].name = 'atrium-art';
  // 夜：吹き抜けに白〜淡い青の点光源 1 つ、庭園とラウンジに暖色の点光源 1 つずつ（間接照明の明るさの代わり）
  if (night) for (const [c, p, i, dist] of [['#cfe4ff', [VC[0], 12, VC[1]], 40, 34], ['#ffd9a8', p3(G.xz(0, 0), Y1 + 3.2), 12, 12], ['#ffd9a8', p3(L.xz(0, -1), Y1 + 3.2), 12, 12], ['#ffe2b8', [15.5, Y1 + 3.6, -54.75], 10, 11]]) {   // 最後は演奏会の舞台（夜のジャズ 18:00〜でも舞台と客席を明るく保つ）
    const pl = new THREE.PointLight(c, i, dist, 1.6); pl.position.set(...p); out.push(pl); }
  for (const o of out) scene?.add(o);
  return out;
}

// 三角形の数（アート・光・家具の内訳）：build の後に呼ぶ
export const countTris = out => Object.fromEntries(out.filter(o => o.isMesh).map(o => [o.name, (o.geometry.attributes.position.count / 3) + (o.children[0]?.geometry ? o.children[0].geometry.attributes.position.count / 3 : 0)]));
