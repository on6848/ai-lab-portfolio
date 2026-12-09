// D 案の本館の内部の簡易 3D プレビュー（間取りの担当、非公開）。concepts.html?plan=di で開く
// 正本は d/floors.json（tools/gen_interior.mjs が作る）。部品は d/interior/kit.js
// URL：&public=1（共有版の表示） &b=hq（棟） &floor=<階> &cut=floor|explode|roof|above|section（見せ方） &from=<分解表示の下の階> &zoom=near|all
//   既定：本館の 2 階まで（1 階は研究の谷の吹き抜け越しに見える）を、研究開発室と研究の谷の境目を中心に、研究員（Sonnet 1.42 m）が画面の高さのちょうど 1/10 に写る距離で見る。指 1 本のドラッグで動かす
//   explode：from〜floor の階を上下に離して並べる。本館は研究の谷と研究開発室の範囲（角 -1.95〜-0.74）だけを切り出し、階の間隔は床の奥行きの投影から重ならない値にする
//   roof：全階を重ね、屋根を外す ／ floor：選んだ階だけ ／ above：選んだ階より上を隠す ／ section：全階を斜めの鉛直面で切る
// 壁は「奥の壁（視点から遠い面）は天井まで、手前と中の壁は高さ 1.0 m で切る」に統一した。透明な壁と床は使わない
import * as THREE from 'three';
import { Mesh, furniture, doll, busyLamp, stairwell } from './d/interior/kit.js';
import { AD } from './d/palette.js';
import { floorMat } from './d/interior/textures.js';   // 床材（表は d/materials.json。用途・fitType・部屋ごとの例外 → 材質の番号）
import { loadPlan, mountLights } from './d/interior/lights-scene.js';   // 照明計画の器具（照明デザイナー。LIGHT:f1 LIGHT:f2 LIGHT:f3 LIGHT:f4 LIGHT:f5 LIGHT:f6 LIGHT:f7 LIGHT:f8 LIGHT:f9 LIGHT:f12 LIGHT:r1 LIGHT:r2 LIGHT:r3 LIGHT:r4 LIGHT:r5 LIGHT:r6 LIGHT:r7 LIGHT:c4）

const MODES = [['explode', '分解'], ['floor', 'この階'], ['above', 'この階まで'], ['roof', '屋根なし'], ['section', '断面']];
const BNAME = { hq: '本館' };   // 福利厚生棟は 2026-12-07 に本館 4 階へ移した
const WALL = 1.0, STD_H = 1.42;
let WALK_H = false;   // 没入の視点（d/walk-mode.js、S.walk）のとき、部屋と外周の壁を天井の梁の下まで描く（目の高さ 1.5 m より高くする）
// 天井に付く設備（煙感知器・非常用の照明）は、天井を外した俯瞰では宙に浮いて見えるので描かない。データ（法規の照合）には残す。没入の視点で天井を描くときに描く（2026-12-08）
const CEIL_ONLY = new Set(['detector', 'emlight', 'smokevent', 'fireshutter']);   // 防火シャッターは吹き抜けの縁の天井（3.55 m）に収まり、俯瞰では壁の無い所に浮くため歩く画面だけ   // 排煙口も天井・壁の上部（3.1 m）にあり、低い壁の上に浮くため   // 研究員の基準の高さ（Sonnet、floors.json の body）
// 部屋の床の色（Good Job! の配色に合わせ、彩度の高い単色の面にする。壁と梁は白のまま。発光させない）
const USEC = { office: '#ffd166', meeting: '#7cc4f2', rec: '#ff9f5a', cafe: '#a8e063', lobby: '#e8ecf2', library: '#e0a95f', lab: '#4fd1bb', garden: '#7fd16b', gallery: '#c3a0ee', private: '#ff9eab', service: '#aab6c4', plot: '#fbfbf7' };

// 建築の骨格（代表の指示 2026-12-07）：壁・梁・柱・ドア枠・窓枠を立体で描く。見た目だけで、衝突判定と経路探索は変えない
const FR = { wallT: 0.15, beamH: 0.34, beamT: 0.24, colW: 0.28, backH: 1.65, frontH: 0.8, glassH: 0.42, mullion: 0.1 };
const fseg = (a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); return { L, ux: dx / L, uz: dz / L, ry: -Math.atan2(dz, dx) }; };
// 輪郭に沿って、壁（下）と梁（天井の下）と柱とドア枠を描く。hor：カメラの水平の向き
function frameOutline(M, poly, y, fh, o = {}) {
  const n = poly.length, hor = o.hor || [0.7, 0.7], doors = o.doors || [];
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n], S = fseg(a, b);
    if (!(S.L >= 0.12)) continue;
    const face = S.uz * hor[0] - S.ux * hor[1];                     // 正：カメラの側（手前の面）
    const wh = o.wallH ?? (WALK_H ? fh - FR.beamH : face > 0.2 ? FR.frontH : FR.backH);      // 手前の壁は低く、奥の壁は高く
    const open = doors.filter(d => Math.abs((d.x - a[0]) * S.uz - (d.z - a[1]) * S.ux) < 0.6).map(d => ({ x: d.x, z: d.z, w: (d.w || 1.8) + 0.2 }));
    if (wh > 0.02) M.walls([a, b], y, wh, o.wallT || FR.wallT, o.wallC || '#f4f3ef', open, false);
    if (o.beam !== false && face < 0.72) M.walls([a, b], y + fh - FR.beamH, FR.beamH, FR.beamT, o.beamC || '#f0ece4', [], false);
    if (o.glass && wh > 0.02 && face < 0.72) {                      // ガラス壁：方立てと上の窓枠（手前の面は省いて中を見せる）
      const m = Math.max(1, Math.round(S.L / 2.2));
      for (let k = 0; k <= m; k++) { const t = k / m, x = a[0] + S.ux * S.L * t, z = a[1] + S.uz * S.L * t;
        if (open.some(d => Math.hypot(d.x - x, d.z - z) < d.w / 2)) continue;
        M.box(x, y + wh, z, FR.mullion, Math.max(0.3, fh - FR.beamH - wh), FR.mullion, S.ry, '#b9c7d4'); }
      M.walls([a, b], y + fh - FR.beamH - 0.1, 0.1, FR.beamT * 0.7, '#cfd8e0', [], false);
    }
  }
  for (let i = 0; i < n; i++) {                                     // 柱：向きが 20 度以上変わる頂点（部屋の角）
    const p = poly[i], A = fseg(poly[(i - 1 + n) % n], p), B2 = fseg(p, poly[(i + 1) % n]);
    if (!(A.L >= 0.12) || !(B2.L >= 0.12)) continue;
    if (Math.abs(Math.atan2(A.ux * B2.uz - A.uz * B2.ux, A.ux * B2.ux + A.uz * B2.uz)) < 0.34) continue;
    M.box(p[0], y, p[1], FR.colW, fh - FR.beamH + 0.02, FR.colW, 0, o.colC || '#f7f4ee');
  }
  for (const d of doors) {                                          // ドア枠：両脇の柱と上の横木
    let best = null, bd = 9;
    for (let i = 0; i < n; i++) { const a = poly[i], S = fseg(a, poly[(i + 1) % n]); if (!(S.L >= 0.12)) continue;
      const t = ((d.x - a[0]) * S.ux + (d.z - a[1]) * S.uz) / S.L, off = Math.abs((d.x - a[0]) * S.uz - (d.z - a[1]) * S.ux);
      if (t < -0.1 || t > 1.1 || off > bd) continue; bd = off; best = S; }
    if (!best || bd > 0.6) continue;
    const w = (d.w || 1.8) / 2 + 0.08;
    for (const s2 of [-1, 1]) M.box(d.x + best.ux * s2 * w, y, d.z + best.uz * s2 * w, 0.16, 2.1, FR.wallT + 0.06, best.ry, '#f0eee8');
    M.box(d.x, y + 2.1, d.z, w * 2, 0.22, FR.wallT + 0.06, best.ry, '#ffffff');
  }
}
// 設備の動き（代表の指示 2026-12-08）。3 段階に分ける。見た目だけで、衝突判定と経路探索は変えない
//   calm  ：常時の穏やかな動き（換気ファン・水面・植物・時計・回るアート・画面の明滅）
//   cycle ：時々の動き（配送ロボ・清掃ロボ・搬送カプセル・ロボットアーム・3D プリンター・ベルトコンベア）
//   react ：何かに反応して起きる動き（コーヒーの抽出・自動販売機・ゲート・カプセルの開閉）。今は決まった間隔で起こす
const MOT = { calm: [], cycle: [], react: [] };
const MOT_MAT = {};   // 動く部材の材質（色ごとに 1 つだけ作り、共有する）
let GLOW_K = 0.5;   // 動く部材の発光の強さ。夜は 1.0（画面・表示灯・自販機の光を強める）
function motMat(THREE, c, glow) { const k = c + (glow ? 'g' : ''); return MOT_MAT[k] ??= new THREE.MeshLambertMaterial({ color: c, ...(glow ? { emissive: c, emissiveIntensity: GLOW_K } : {}) }); }
// ---- エレベーターバンク（代表の指示 2026-12-07）。見た目と動きだけで、floors.json・経路探索・衝突判定は変えない
// 系統（core）ごとに 1 回だけ作る。かごは cars の数だけ接線方向に 2.5 m 間隔で並び、それぞれ独立に階を移動する
// かごの状態：idle（待機）→ move（移動）→ open（扉を開く）→ dwell（乗降の待ち）→ close（扉を閉じる）→ idle
const BANKS = {};   // 系統名 → { at, ang, n, kind, stops: [{ level, y, shown }], cars, queue }
const EV = { pitch: 2.5, speed: 0.65 /* 階/秒 */, door: 1.1, dwell: 3.2, accent: ['#f2b632', '#e8573f', '#2f9bd6', '#3fc0a8'] };
const EV_GEO = {};
function evBox(THREE, g, c, w, h, d, x, y, z, glow) {   // y は中心
  const m = new THREE.Mesh(EV_GEO[`${w},${h},${d}`] ??= new THREE.BoxGeometry(w, h, d), motMat(THREE, c, glow)); m.position.set(x, y, z); g.add(m); return m; }
// かご（Good Job! のテイスト：白い箱・差し色の帯・単純な立体）。原点は床の中心、+z が乗り場の側。前面はかごの扉（窓つき）で、着いた階で開く
function evCar(THREE, freight, k) {
  const g = new THREE.Group(), W = freight ? 2.2 : 1.6, H = freight ? 2.4 : 2.3, Dp = freight ? 2.6 : 1.5, ac = freight ? '#f2b632' : EV.accent[k % 4];
  const body = freight ? '#c9a46a' : '#f8f6f1', rim = freight ? '#a8834f' : '#e3e7ec', b = (...a) => evBox(THREE, g, ...a);
  b(freight ? '#8a6f48' : ac, W + 0.08, 0.1, Dp + 0.08, 0, 0.05, 0);                       // 床の縁
  b(rim, W + 0.08, 0.1, Dp + 0.08, 0, H - 0.05, 0);                                        // 天井の縁
  b(body, W, H - 0.2, 0.06, 0, H / 2, -Dp / 2 + 0.03);                                     // 奥の壁
  for (const y of freight ? [0.4, 1.7] : [0.95]) b(freight ? rim : ac, W + 0.04, 0.14, 0.03, 0, y, -Dp / 2 - 0.005);   // 差し色の帯（奥）
  for (const s of [-1, 1]) {
    b(body, 0.06, H - 0.2, Dp, s * (W / 2 - 0.03), H / 2, 0);                              // 側面の壁
    for (const y of freight ? [0.4, 1.7] : [0.95]) b(freight ? rim : ac, 0.03, 0.14, Dp, s * (W / 2 + 0.005), y, 0);   // 差し色の帯（側面）
    if (freight) for (const f of [-1, 1]) b(ac, 0.1, H - 0.2, 0.1, s * (W / 2 + 0.02), H / 2, f * (Dp / 2 + 0.02));    // 角の当て木（黄）
    else b('#bfe3f2', 0.02, 0.8, Dp * 0.5, s * (W / 2 + 0.005), 1.55, 0);                  // 側面の窓
  }
  b('#c9d2da', W - 0.3, 0.05, 0.05, 0, 0.95, -Dp / 2 + 0.1);                               // 中の手すり
  b('#2b3442', 0.04, 0.45, 0.22, W / 2 - 0.08, 1.25, Dp / 2 - 0.28);                       // 操作パネルとボタン
  for (let i = 0; i < 3; i++) b(i ? '#f8f6f1' : ac, 0.02, 0.06, 0.06, W / 2 - 0.105, 1.12 + i * 0.13, Dp / 2 - 0.28, true);
  const dw = W / 2 - 0.02, mk = s => { const m = b(freight ? '#d9bd8c' : '#ffffff', dw, H - 0.2, 0.05, s * W / 4, H / 2, Dp / 2 - 0.03);
    evBox(THREE, m, freight ? rim : '#bfe3f2', dw * 0.5, freight ? 0.14 : 0.7, 0.06, 0, freight ? 0 : 0.3, 0); return m; };   // かごの扉（前面の窓）
  const L = mk(-1), R = mk(1);
  b(rim, 0.5, 0.16, 0.4, -W / 4, H + 0.08, 0);                                             // 屋根の機器と滑車
  const pul = new THREE.Mesh(EV_GEO.pul ??= new THREE.CylinderGeometry(0.15, 0.15, 0.08, 12), motMat(THREE, ac)); pul.rotation.z = Math.PI / 2; pul.position.set(W / 4, H + 0.15, 0); g.add(pul);
  for (let i = 0; i <= k; i++) b(ac, 0.1, 0.04, 0.1, (i - k / 2) * 0.16, H + 0.02, Dp / 2 - 0.15);   // 号機の数だけ屋根に印を置く
  return { g, L, R, W, co: Dp / 2 - 1.3 };   // co：かごを乗り場の側へ寄せる量（扉は at から 1.5 m。かごの前面と扉のすき間を 0.2 m にして、開いた扉から中が見えるようにする）
}
// 系統のかごを作る。b.ang：建物の中心から見た昇降路の方位（扉の並びの接線方向を決める）。seed：決まった乱数の種
function evBank(THREE, root, b, seed) {
  let s = seed; b.rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const ns = b.stops.length, tx = -Math.sin(b.ang), tz = Math.cos(b.ang);
  b.shown = b.stops.flatMap((t, i) => (t.shown ? [i] : [])); b.ylo = b.stops[b.shown[0]].y; b.yhi = b.stops[b.shown.at(-1)].y;
  b.queue = []; b.callT = 1.5; b.cars = [];
  for (let k = 0; k < b.n; k++) { const c = evCar(THREE, b.kind === 'freight', k), off = (k - (b.n - 1) / 2) * EV.pitch;
    c.x = b.at[0] + tx * off + Math.cos(b.ang) * c.co; c.z = b.at[1] + tz * off + Math.sin(b.ang) * c.co; c.g.position.set(c.x, 0, c.z); c.g.rotation.y = -(b.ang + Math.PI / 2); root.add(c.g);
    Object.assign(c, { p: k ? Math.floor(b.rnd() * ns) : b.shown[0], to: -1, st: 'idle', tm: 0, door: 0, dir: 0, open: 0 }); c.at = c.p; b.cars.push(c); }
  evStep(b, 0);
}
// 配車と昇降を dt 秒だけ進める。呼び出し（階）を決まった乱数で発生させ、待機中のかごのうち最も近いものが応答する
function evStep(b, dt) {
  const ns = b.stops.length;
  if ((b.callT -= dt) <= 0) { b.callT = (5 + b.rnd() * 5) / b.cars.length;
    // ponytail: 呼び出しの半分を表示中の階に寄せる（見ている階で乗降が起きるように）。実際の利用の分布に合わせるなら、人の動き（live）の乗降から呼び出しを作る
    const s = b.rnd() < 0.5 ? b.shown[Math.floor(b.rnd() * b.shown.length)] : Math.floor(b.rnd() * ns);
    if (!b.queue.includes(s) && !b.cars.some(c => c.to === s) && b.queue.length < 4) b.queue.push(s); }   // 同じ階に 2 基が向かわない
  b.queue = b.queue.filter(s => { const idle = b.cars.filter(c => c.st === 'idle'); if (!idle.length) return true;
    const c = idle.reduce((a, x) => (Math.abs(x.p - s) < Math.abs(a.p - s) ? x : a)); c.to = s; c.dir = Math.sign(s - c.p); c.st = c.dir ? 'move' : 'open'; return false; });
  for (const c of b.cars) {
    if (c.st === 'move') { const d = c.to - c.p, v = EV.speed * dt; if (Math.abs(d) <= v) { c.p = c.to; c.st = 'open'; c.dir = 0; } else c.p += Math.sign(d) * v; }
    else if (c.st === 'open') { if ((c.door += dt / EV.door) >= 1) { c.door = 1; c.st = 'dwell'; c.tm = EV.dwell; } }
    else if (c.st === 'dwell') { if ((c.tm -= dt) <= 0) c.st = 'close'; }
    else if (c.st === 'close') { if ((c.door -= dt / EV.door) <= 0) { c.door = 0; c.st = 'idle'; c.to = -1; } }
    const i = Math.min(ns - 1, Math.floor(c.p)), j = Math.min(ns - 1, i + 1), y = b.stops[i].y + (b.stops[j].y - b.stops[i].y) * (c.p - i);
    c.g.position.y = y; c.g.visible = y >= b.ylo - 0.05 && y <= b.yhi + 1.7;   // 表示中の階の範囲の外では描かない
    c.at = Math.round(c.p); c.open = c.door * c.door * (3 - 2 * c.door);
    const sx = 1 - 0.92 * c.open; c.L.scale.x = c.R.scale.x = sx; c.L.position.x = -c.W / 2 + c.W / 4 * sx; c.R.position.x = c.W / 2 - c.W / 4 * sx;
  }
}
// ガラス張りの昇降路（2 基以上のバンク）：白い枠と淡い青の薄い板。透明の材質は使わず、カメラの側を向く面には板を張らない
function evShaft(M, b, y, h, hor) {
  const a = b.ang, t = [-Math.sin(a), Math.cos(a)], o = [Math.cos(a), Math.sin(a)], ry = -(a + Math.PI / 2), hw = (b.n - 1) * EV.pitch / 2 + 1.1, zd = 1.0;
  const co = b.cars[0].co, P = (lx, lo) => [b.at[0] + t[0] * lx + o[0] * (lo + co), b.at[1] + t[1] * lx + o[1] * (lo + co)];   // lx：接線方向、lo：外向き（かごの中心から）
  for (let k = 0; k <= b.n; k++) { const lx = k === 0 ? -hw : k === b.n ? hw : (k - b.n / 2) * EV.pitch;
    for (const lo of [-zd, zd]) { const [x, z] = P(lx, lo); M.box(x, y, z, 0.12, h, 0.12, ry, '#ffffff'); } }
  for (const lo of [-zd, zd]) { const [x, z] = P(0, lo); M.box(x, y + h - 0.1, z, hw * 2 + 0.12, 0.1, 0.12, ry, '#ffffff'); }
  for (const s of [-1, 1]) { const [x, z] = P(s * hw, 0); M.box(x, y + h - 0.1, z, 0.12, 0.1, zd * 2, ry, '#ffffff'); }
  for (const [[x, z], w, r, n] of [[P(0, zd), hw * 2, ry, o], [P(-hw, 0), zd * 2, ry + Math.PI / 2, [-t[0], -t[1]]], [P(hw, 0), zd * 2, ry + Math.PI / 2, t]])
    if (n[0] * hor[0] + n[1] * hor[1] < 0.2) M.box(x, y + 0.1, z, w, h - 0.2, 0.04, r, '#d3e9f5');
}
// ---- 会議室の動き（M18、代表の原文 design/VISION-meeting-ad.md）。部屋の在室の人数（window.__occupancy）の変化で、会議の始まり（0→1 人以上）と終わり（→0 人）を決める
//   電動スクリーンの昇降・ブラインドの開閉・カメラの首振り・スライドの切り替え・使用中ランプ・予約状況表示：在室の間
//   ホワイトボードへの書き込み・資料配布・椅子の移動と回転：始まりから順に。会議終了後の片付け：終わりの 3 秒後に資料と紙コップが消え、椅子が戻る
const MEET = {};
function meetSt(id, t) { const o = window.__occupancy?.[id], n = o ? (o.n ?? o) : 0, s = MEET[id] ??= { n: 0, t0: -1e9, t1: -1e9 };
  if (n && !s.n) s.t0 = t; if (!n && s.n) s.t1 = t; s.n = n; return s; }
const SLIDE = [AD.accent.blue, AD.accent.green, AD.accent.gold, AD.accent.coral, AD.sub.paleBlue];
let ANIM_MAT = null;
function animMesh(THREE, it, yb) { const M2 = new Mesh(); furniture(M2, { ...it, x: 0, z: 0 }, yb); return M2.build(ANIM_MAT ??= new THREE.MeshLambertMaterial({ vertexColors: true })); }
const isAnim = it => !!it.anim || (it.t === 'drape' && it.sway);   // 静止の形にまとめず、addMotion が 1 つの形として動かす家具
// スライド：白い地・色の見出しの帯・図の箱 2 つ。i 枚目ごとに色と位置を変える（板の厚みより厚くして両面から見える）
function slideSet(THREE, root, x, yc, z, ry, w, h, th) {
  const g = new THREE.Group(); g.position.set(x, yc, z); g.rotation.y = ry; root.add(g);
  const bx = (c, bw, bh, px, py, t2 = th + 0.008) => { const m = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, t2), motMat(THREE, c)); m.position.set(px, py, 0); g.add(m); return m; };
  bx(AD.base.white, w, h, 0, 0, th); const head = bx(SLIDE[0], w * 0.8, h * 0.12, 0, h * 0.36), a = bx(SLIDE[1], w * 0.36, h * 0.42, -w * 0.2, -h * 0.08), b = bx(AD.base.silver, w * 0.3, h * 0.08, w * 0.22, -h * 0.02);
  let cur = -1; return { g, set(i) { if (i === cur) return; cur = i; head.material = motMat(THREE, SLIDE[i % 5]); a.material = motMat(THREE, SLIDE[(i + 2) % 5]);
    a.position.x = (i % 2 ? 0.2 : -0.2) * w; a.scale.y = 0.6 + 0.4 * ((i * 3) % 4) / 3; b.position.x = -a.position.x; b.scale.y = 1 + (i % 3) * 2; } };
}
function meetMotion(THREE, root, it, y, rid, ph) {
  const y0 = y + (it.y0 || 0), ry = it.ry || 0, sn = Math.sin(ry), co = Math.cos(ry);
  if (it.t === 'drape' && it.sway) {   // 吹き抜けの吊り布：吊り元を軸に rotation.z を ±0.02 rad、周期 8〜12 秒で揺らす
    const m = animMesh(THREE, { ...it, y0: 0 }, 0), per = 8 + 4 * (ph / 6.28); m.position.set(it.x, y0, it.z); root.add(m);
    MOT.calm.push({ m, f: t => { m.rotation.z = 0.02 * Math.sin(t * 2 * Math.PI / per + ph); } }); return true; }
  if (it.anim === 'chair') {   // 椅子の移動と回転：会議中は机から 0.3 m 引いて左右に回り、終わると机へ戻る
    const m = animMesh(THREE, it, 0), [ux, uz] = it.pull || [0, 0]; let k = 0; m.position.set(it.x, y, it.z); root.add(m);
    MOT.cycle.push({ m, f: (t, dt) => { const s = meetSt(rid, t); k += ((s.n ? 1 : 0) - k) * Math.min(1, dt * 1.2);
      m.position.set(it.x + ux * 0.3 * k, y, it.z + uz * 0.3 * k); m.rotation.y = k * 0.35 * Math.sin(t * 0.45 + ph); } }); return true; }
  if (it.anim === 'hand' || it.anim === 'tidy') {   // 資料配布（始まりから 1.2 秒ごとに 1 部ずつ机に現れる）と片付け（終わりの 3 秒後に資料と紙コップが消える）
    const m = animMesh(THREE, it, 0), d0 = it.anim === 'hand' ? 1.5 + (it.k || 0) * 1.2 : 2.5; m.position.set(it.x, y, it.z); m.visible = false; root.add(m);
    MOT.react.push({ m, f: t => { const s = meetSt(rid, t); m.visible = s.n ? t - s.t0 > d0 : t - s.t1 < 3; } }); return true; }
  const on = t => meetSt(rid, t).n > 0;
  switch (it.t) {
    case 'rollscreen': {   // 電動スクリーンの昇降：在室のとき布が下り、下り切るとスライドを映して切り替える
      const geo = new THREE.BoxGeometry(it.w, 1, 0.02); geo.translate(0, -0.5, 0);
      const cloth = new THREE.Mesh(geo, motMat(THREE, AD.base.white)); cloth.position.set(it.x, y0 + it.h, it.z); cloth.rotation.y = ry; root.add(cloth);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(it.w + 0.04, 0.04, 0.04), motMat(THREE, AD.base.silver)); bar.rotation.y = ry; root.add(bar);
      const sl = slideSet(THREE, root, it.x, y0 + it.h * 0.5, it.z, ry, it.w * 0.86, it.h * 0.78, 0.03); let L = 0.05;
      MOT.cycle.push({ m: cloth, f: (t, dt) => { const s = meetSt(rid, t); L += ((s.n ? it.h : 0.05) - L) * Math.min(1, dt * 0.8); cloth.scale.y = L; bar.position.set(it.x, y0 + it.h - L, it.z);
        sl.g.visible = s.n > 0 && L > it.h * 0.95; if (sl.g.visible) sl.set(Math.floor((t - s.t0) / 6)); } }); return true; }
    case 'screen': {   // 壁の画面のスライドの切り替え（会議中だけ映す。6 秒ごと）
      if (!it.slides) return false;
      const sl = slideSet(THREE, root, it.x, y0 + it.h * 0.5, it.z, ry, it.w * 0.9, it.h * 0.84, (it.d || 0.07) + 0.012);
      MOT.react.push({ m: sl.g, f: t => { const s = meetSt(rid, t); sl.g.visible = s.n > 0; if (s.n) sl.set(Math.floor((t - s.t0) / 6) + (ph > 3 ? 2 : 0)); } }); return true; }
    case 'projector': {   // プロジェクターのレンズ：会議中に光る
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 5), motMat(THREE, AD.base.white, true)); lens.position.set(it.x + sn * (it.d / 2 + 0.03), y0 + it.h * 0.5, it.z + co * (it.d / 2 + 0.03)); root.add(lens);
      MOT.react.push({ m: lens, f: t => { lens.visible = on(t); } }); return false; }
    case 'webcam': {   // Web カメラの首振り：会議中は話す人を追って左右に振る。録画の小さな灯
      const g = new THREE.Group(); g.position.set(it.x, y0 + 0.025, it.z); root.add(g);
      const hd = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.06, 0.07), motMat(THREE, AD.ink)); hd.position.y = 0.04; g.add(hd);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.02, 8), motMat(THREE, AD.base.silver)); lens.rotation.x = Math.PI / 2; lens.position.set(0, 0.04, 0.04); g.add(lens);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.015, 0.01), motMat(THREE, '#e5534b', true)); led.position.set(0.05, 0.06, 0.036); g.add(led);
      MOT.cycle.push({ m: g, f: t => { const o = on(t); g.rotation.y = ry + (o ? 0.6 * Math.sin(t * 0.5 + ph) : 0); led.visible = o; } }); return true; }
    case 'blind': {   // ブラインドの開閉：会議中は下りて閉じ、終わると上がって開く
      const geo = new THREE.BoxGeometry(it.w, 1, 0.025); geo.translate(0, -0.5, 0);
      const sl = new THREE.Mesh(geo, motMat(THREE, AD.base.lightGrey)); sl.position.set(it.x, y0 + it.h, it.z); sl.rotation.y = ry; root.add(sl);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(it.w, 0.03, 0.05), motMat(THREE, AD.base.silver)); rail.rotation.y = ry; root.add(rail); let L = 0.15;
      MOT.cycle.push({ m: sl, f: (t, dt) => { L += ((on(t) ? it.h : 0.15) - L) * Math.min(1, dt * 0.6); sl.scale.y = L; rail.position.set(it.x, y0 + it.h - L, it.z); } }); return true; }
    case 'busylamp': {   // 使用中ランプ：在室で赤（意味のある色）、空室で消灯
      const m = new THREE.Mesh(new THREE.BoxGeometry(it.w * 0.86, it.h * 0.8, (it.d || 0.06) + 0.012), motMat(THREE, AD.base.lightGrey)); m.position.set(it.x, y0 + it.h / 2 - 0.02, it.z); m.rotation.y = ry; root.add(m);
      MOT.react.push({ m, f: t => { m.material = on(t) ? motMat(THREE, '#e5534b', true) : motMat(THREE, AD.base.lightGrey); } }); return true; }
    case 'roomsign': {   // 予約状況表示：画面の右の札が、空きは緑・使用中は赤。左の帯は次の予約までの残り（会議中は経過で縮む）
      const m = new THREE.Mesh(new THREE.BoxGeometry(it.w * 0.22, it.h * 0.4, (it.d || 0.04) + 0.02), motMat(THREE, AD.accent.green, true)); m.rotation.y = ry; m.position.set(it.x + co * it.w * 0.3, y0 + 0.03 + it.h * 0.28, it.z - sn * it.w * 0.3); root.add(m);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(it.w * 0.5, 0.025, (it.d || 0.04) + 0.02), motMat(THREE, AD.base.silver, true)); bar.rotation.y = ry; bar.position.set(it.x - co * it.w * 0.1, y0 + 0.03 + it.h * 0.2, it.z + sn * it.w * 0.1); root.add(bar);
      MOT.react.push({ m, f: t => { const s = meetSt(rid, t); m.material = s.n ? motMat(THREE, '#e5534b', true) : motMat(THREE, AD.accent.green, true); bar.scale.x = s.n ? Math.max(0.05, 1 - ((t - s.t0) % 120) / 120) : 1; } }); return true; }
    case 'whiteboard': {   // ホワイトボードへの書き込み：会議中は 3 秒ごとに 1 行ずつ線が増え、終わりの 4 秒後に消す
      if (!it.write) return false;
      const bh = it.w * 0.55, top = y0 + it.h, lines = [];
      for (let i = 0; i < 6; i++) { const lw = it.w * (0.3 + 0.4 * ((i * 5 + 3) % 7) / 6), u = -it.w / 2 + 0.1 + lw / 2;
        const m = new THREE.Mesh(new THREE.BoxGeometry(lw, 0.025, 0.08), motMat(THREE, i % 3 === 2 ? AD.accent.coral : i % 2 ? AD.ink : AD.accent.blue)); m.rotation.y = ry;
        m.position.set(it.x + co * u, top - 0.1 - i * (bh - 0.2) / 6, it.z - sn * u); m.visible = false; root.add(m); lines.push(m); }
      MOT.react.push({ m: lines[0], f: t => { const s = meetSt(rid, t), k = s.n ? Math.min(6, Math.max(0, Math.floor((t - s.t0 - 1) / 3) + 1)) : t - s.t1 < 4 ? 6 : 0; lines.forEach((m, i) => { m.visible = i < k; }); } }); return false; }
    case 'booth': {   // オンライン会議ブースの使用中の表示灯（kit.js の busyLamp）：ブースの席に人がいるとき赤
      if (!it.webmeet) return false;
      const m = busyLamp(it, y); if (!m) return false; m.material.userData.ad = true; root.add(m); const r = Math.max(it.w, it.d) / 2;   // 使用中の赤は意味のある色：配色の置き換えの対象から外す
      MOT.react.push({ m, f: () => { const P = globalThis.__life?.people?.length ? globalThis.__life.people : globalThis.__dolls || [];
        const u = P.some(p => !p.hidden && Math.abs((p.y ?? y) - y) < 2.5 && Math.abs(p.x - it.x) < r && Math.abs(p.z - it.z) < r); m.material.color.set(u ? m.userData.on : m.userData.off); } }); return true; }
  }
  return false;
}
// 家具から動く部材を作る。root：その階の Group、it：家具、y：床の高さ、rid：部屋か廊下の id（会議室の在室で動かす）
function addMotion(THREE, root, it, y, rnd, rid) {
  const y0 = y + (it.y0 || 0), ry = it.ry || 0, add = (geo, c, px, py, pz, glow) => {
    const m = new THREE.Mesh(geo, motMat(THREE, c, glow)); m.position.set(px, py, pz); root.add(m); return m; };
  const ph = rnd() * 6.28;                                        // 設備ごとに位相をずらし、同じ周期で揃わないようにする
  if (meetMotion(THREE, root, it, y, rid, ph)) return;
  switch (it.t) {
    case 'rack': {   // サーバーと機材のラック：上の換気ファンが回り、前面の表示灯が点滅する（旧研究所と同じ作り）
      const fan = add(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 3), '#8fc3e0', it.x, y0 + it.h + 0.02, it.z);
      MOT.calm.push({ m: fan, f: (t, dt) => { fan.rotation.y += dt * (1.6 + (ph % 1) * 1.2); } });
      const led = add(new THREE.BoxGeometry(0.06, 0.06, 0.03), '#4fb3c9', it.x + Math.cos(ry) * (it.w / 2 - 0.1), y0 + it.h * 0.72, it.z - Math.sin(ry) * (it.w / 2 - 0.1), true);
      MOT.calm.push({ m: led, f: t => { led.material = motMat(THREE, Math.sin(t * 2.4 + ph) > 0.1 ? '#4fb3c9' : '#1d3a46', true); } });
      break; }
    case 'instrument': case 'terminal': case 'printer': {   // 実験装置・端末・3D プリンター：表示灯とヘッドの動き
      const lamp = add(new THREE.SphereGeometry(0.05, 6, 4), '#6fae5e', it.x, y0 + it.h + 0.04, it.z, true);
      MOT.calm.push({ m: lamp, f: t => { lamp.material = motMat(THREE, Math.sin(t * 1.3 + ph) > -0.3 ? '#6fae5e' : '#2f5a2c', true); } });
      if (it.t === 'printer') { const head = add(new THREE.BoxGeometry(0.1, 0.08, 0.1), '#5f6b7a', it.x, y0 + it.h * 0.55, it.z);
        MOT.cycle.push({ m: head, f: t => { const u = Math.sin(t * 1.1 + ph) * (it.w / 2 - 0.12), v = Math.cos(t * 0.7 + ph) * (it.d / 2 - 0.12);
          head.position.set(it.x + Math.cos(ry) * u + Math.sin(ry) * v, y0 + it.h * 0.55 + 0.05 * Math.sin(t * 0.5), it.z - Math.sin(ry) * u + Math.cos(ry) * v); } }); }
      break; }
    case 'arm': {   // ロボットアーム：腕が旋回し、ときどき止まる
      const g = new THREE.Group(); g.position.set(it.x, y0 + it.h * 0.55, it.z); root.add(g);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, it.h * 0.55), motMat(THREE, '#e9a13b')); upper.position.set(0, 0, it.h * 0.27); g.add(upper);
      MOT.cycle.push({ m: g, f: t => { const c = (t * 0.25 + ph) % 1; g.rotation.y = c < 0.6 ? Math.sin((t + ph) * 0.9) * 1.1 : g.rotation.y; g.rotation.x = c < 0.6 ? 0.3 + 0.35 * Math.sin((t + ph) * 1.4) : g.rotation.x; } });
      break; }
    case 'coffee': {   // コーヒーメーカー：抽出のとき、注ぎ口から細い流れが落ちる
      const jet = add(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 5), '#6b4a3a', it.x, y0 + it.h + 0.1, it.z);
      MOT.react.push({ m: jet, f: t => { const on = ((t * 0.08 + ph) % 1) < 0.18; jet.visible = on; if (on) jet.position.y = y0 + it.h + 0.1 - 0.02 * Math.sin(t * 9); } });
      break; }
    case 'pool': {   // 水盤：水面が静かに上下して波紋に見せる
      const w = add(new THREE.BoxGeometry(it.w * 0.92, 0.02, it.d * 0.92), '#9ccbe0', it.x, y0 + 0.05, it.z);
      w.rotation.y = ry; MOT.calm.push({ m: w, f: t => { w.position.y = y0 + 0.05 + 0.012 * Math.sin(t * 0.8 + ph); w.scale.x = 1 + 0.004 * Math.sin(t * 0.6 + ph); } });
      break; }
    case 'tree': case 'plant': {   // 木と植栽：風でゆっくり揺れる
      const leaf = add(new THREE.SphereGeometry(Math.min(it.w, it.d) * 0.42, 6, 4), it.t === 'tree' ? '#6fae5e' : '#7cb86a', it.x, y0 + it.h * 0.78, it.z);
      MOT.calm.push({ m: leaf, f: t => { leaf.position.x = it.x + 0.035 * Math.sin(t * 0.55 + ph); leaf.position.z = it.z + 0.03 * Math.cos(t * 0.42 + ph); } });
      break; }
    case 'clock': {   // 時計：実際の時刻で針が動く
      const hh = add(new THREE.BoxGeometry(0.03, it.h * 0.26, 0.02), '#3a3f47', it.x, y0 + it.h / 2, it.z);
      const mm = add(new THREE.BoxGeometry(0.02, it.h * 0.38, 0.02), '#5f6b7a', it.x, y0 + it.h / 2, it.z);
      for (const h2 of [hh, mm]) { h2.rotation.y = ry; h2.geometry.translate(0, h2.geometry.parameters.height / 2, 0); }
      MOT.calm.push({ m: hh, f: () => { const d = new Date();
        hh.rotation.z = -((d.getHours() % 12) + d.getMinutes() / 60) / 12 * Math.PI * 2; mm.rotation.z = -d.getMinutes() / 60 * Math.PI * 2; } });
      break; }
    case 'holo': {   // 立体データ表示装置：層がゆっくり回り、上下する
      const g = new THREE.Group(); g.position.set(it.x, y0 + it.h * 0.55, it.z); root.add(g);
      for (let i = 0; i < 3; i++) { const r2 = it.w * (0.34 - i * 0.07);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r2, 0.012, 6, 18), motMat(THREE, i % 2 ? '#bcd8ea' : '#9fc8e8', true));
        ring.rotation.x = Math.PI / 2 + i * 0.3; ring.position.y = i * 0.12; g.add(ring); }
      MOT.calm.push({ m: g, f: (t, dt) => { g.rotation.y += dt * 0.35; g.position.y = y0 + it.h * 0.55 + 0.04 * Math.sin(t * 0.7 + ph); } });
      break; }
    case 'capsule': {   // AI 接続カプセル・仮眠カプセル：ときどき扉が開く
      const door = add(new THREE.BoxGeometry(it.w * 0.5, it.h * 0.8, 0.05), '#dfe8f0', it.x, y0 + it.h * 0.5, it.z + it.d / 2);
      door.rotation.y = ry; MOT.react.push({ m: door, f: t => { const c = (t * 0.06 + ph) % 1; door.visible = !(c > 0.5 && c < 0.62); } });
      break; }
    case 'vending': {   // 自動販売機：ときどき取り出し口が光る
      const slot = add(new THREE.BoxGeometry(it.w * 0.5, 0.08, 0.04), '#e8b84a', it.x, y0 + 0.35, it.z + it.d / 2, true);
      slot.rotation.y = ry; MOT.react.push({ m: slot, f: t => { slot.visible = ((t * 0.07 + ph) % 1) < 0.12; } });
      break; }
    case 'shaftdoor': {   // エレベーターの扉：対応するかご（系統・号機・階）が着いているときだけ開く。扉の上に階の位置の点の列と上下の三角を付ける
      const mm = /^(.+)-door-.+-(\d+)$/.exec(it.id || ''), b = mm && BANKS[mm[1]], car = b?.cars[+mm[2]], w = it.w, h = it.h, d = it.d;
      const si = b ? b.stops.reduce((a, s, i) => (Math.abs(s.y - y) < Math.abs(b.stops[a].y - y) ? i : a), 0) : -1;
      const g = new THREE.Group(); g.position.set(it.x, y0, it.z); g.rotation.y = ry; root.add(g);
      const fz = car && (car.x - it.x) * Math.sin(ry) + (car.z - it.z) * Math.cos(ry) > 0 ? -1 : 1, bx = (...a) => evBox(THREE, g, ...a);   // fz：乗り場の側
      const ac = b?.kind === 'freight' ? '#f2b632' : EV.accent[(mm ? +mm[2] : 0) % 4];
      for (const s of [-1, 1]) bx('#cfd6dd', 0.1, h + 0.12, d + 0.04, s * (w / 2 + 0.05), (h + 0.12) / 2, 0);   // 枠
      bx('#cfd6dd', w + 0.2, 0.12, d + 0.04, 0, h + 0.06, 0);
      bx('#fff1cf', w, 0.04, 0.06, 0, h - 0.02, fz * (d / 2 + 0.05), true);                                  // 扉の上の照明
      const mk = s => { const m = bx(it.c || '#dfe8f0', w / 2 - 0.02, h, d, s * w / 4, h / 2, 0); evBox(THREE, m, ac, 0.06, h * 0.45, d + 0.02, -s * (w / 4 - 0.1), 0, 0); return m; };
      const L = mk(-1), R2 = mk(1);
      if (!car) break;
      const ns = b.stops.length, pw = ns * 0.085 + 0.55, yi = h + 0.29, on = motMat(THREE, '#ffd24a', true), off = motMat(THREE, '#4a5666'), onT = motMat(THREE, ac, true);
      bx('#26303f', pw, 0.3, 0.06, 0, yi, fz * 0.03);                                                         // 表示の板
      const dots = b.stops.map((_, j) => bx('#4a5666', 0.05, j === si ? 0.1 : 0.05, 0.03, (j - (ns - 1) / 2) * 0.085, yi, fz * 0.07));   // 階の位置の点（この階の点は縦に長い）
      const tri = (x, flip) => { const m = new THREE.Mesh(EV_GEO.tri ??= new THREE.ConeGeometry(0.06, 0.11, 3), off); m.position.set(x, yi, fz * 0.07); m.rotation.x = flip ? Math.PI : 0; g.add(m); return m; };
      const up = tri(-(pw / 2 - 0.11), false), dn = tri(pw / 2 - 0.11, true), btn = bx('#4a5666', 0.07, 0.07, 0.05, 1.15, 1.18, fz * 0.07);   // 上下の三角と呼び出しボタン
      let key = '';
      MOT.calm.push({ m: g, f: () => { const o = car.to === si && car.st !== 'move' ? car.open : 0, sx = 1 - 0.92 * o;
        if (L.scale.x !== sx) { L.scale.x = R2.scale.x = sx; L.position.x = -w / 2 + w / 4 * sx; R2.position.x = w / 2 - w / 4 * sx; }
        const called = b.queue.includes(si) || b.cars.some(c => c.to === si && c.st === 'move'), k2 = `${car.at},${car.dir},${called}`;
        if (k2 !== key) { key = k2; dots.forEach((m, j) => { m.material = j === car.at ? on : off; }); up.material = car.dir > 0 ? onT : off; dn.material = car.dir < 0 ? onT : off; btn.material = called ? on : off; } } });
      break; }
    case 'conveyor': {   // ベルトコンベア：荷物が端から端へ流れる
      const n = 3, boxes = [];
      for (let i = 0; i < n; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.32, 0.38), motMat(THREE, i % 2 ? '#c9a46a' : '#b89b6e'));
        m.rotation.y = ry; root.add(m); boxes.push(m); }
      MOT.cycle.push({ m: boxes[0], f: t => { boxes.forEach((m, i) => { const u = ((t * 0.5 + i / n + ph / 6.28) % 1 - 0.5) * it.w;
        m.position.set(it.x + Math.cos(ry) * u, y0 + it.h + 0.16, it.z - Math.sin(ry) * u); }); } });
      break; }
    case 'cardreader': {   // 入室管理のカード読み取り機（kit.js の cardreader）：人がかざす（globalThis.__readerTap = { id, t }）と表示灯が 1 秒だけ緑に光る。待機は暗い灰色
      const fx = Math.sin(ry) * ((it.d || 0.06) / 2 + 0.012), fz = Math.cos(ry) * ((it.d || 0.06) / 2 + 0.012);
      const led = add(new THREE.BoxGeometry(0.05, 0.05, 0.02), '#3a4048', it.x + fx, y0 + (it.h || 0.14) * 0.85, it.z + fz); led.rotation.y = ry; let seen = null, until = -1;
      MOT.calm.push({ m: led, f: T => { const tp = globalThis.__readerTap; if (tp && tp !== seen) { seen = tp; if (tp.id === it.id) until = T + 1; }
        const g = T < until; if (led.userData.g !== g) { led.userData.g = g; led.material = g ? motMat(THREE, '#3fbf6a', true) : motMat(THREE, '#3a4048'); } } });
      break; }
    case 'gate': case 'fence': {   // 入退館ゲート：ときどき開く
      if (it.t === 'fence') break;
      const bar = add(new THREE.BoxGeometry(0.06, 0.5, 0.7), '#bfe0ff', it.x, y0 + 0.5, it.z, true);
      bar.rotation.y = ry; MOT.react.push({ m: bar, f: t => { bar.visible = ((t * 0.09 + ph) % 1) > 0.18; } });
      break; }
    case 'screen': case 'board': {   // 画面と掲示板：内容が切り替わる（帯が流れる）
      if (it.w < 1.2 || it.slides) break;
      const bar = add(new THREE.BoxGeometry(it.w * 0.8, 0.05, 0.02), '#4fb3c9', it.x, y0 + it.h * 0.5, it.z, true);
      bar.rotation.y = ry; MOT.calm.push({ m: bar, f: t => { bar.position.y = y0 + it.h * (0.2 + 0.6 * ((t * 0.12 + ph / 6.28) % 1)); } });
      break; }
  }
}
// ---- 照明（代表の指示 2026-12-07「使ってる部屋の電気はつける！そうじゃないなら消す！」。design/VISION-org-night.md の末尾）
// 実光源は足さない（ソフトウェア描画で点光源が多いと遅い）。部屋ごとの明るさと色は、結合したメッシュの頂点色に掛ける係数で表す。
// 屋内の環境光は sky.js の indoorK で夜も昼の明るさを残し（concepts.html）、ここで部屋ごとに level 倍にする。屋外（テラス・屋外の階）だけを青く暗くする。
// 灯具（床の光だまり・天井の灯具・デスクライト・画面・自販機・掲示・廊下と階段の足元灯）と夜の窓は、MeshBasicMaterial の InstancedMesh 2 つで描く。
// 状態：人がいる部屋は on。夜に 1 人だけなら desk（その人の机のデスクライトと画面だけ）。0 人なら off（家具と間取りが読める暗さ）。共用部（廊下・吹き抜け・ロビー）は建物に人がいる間 on
// 既定値。d/lighting.json（意匠デザイナーの照明計画：byType・byRoom・corridor）があれば上書きする
const LKIND = {
  work: { color: '#fff4e6', level: 0.78, per20m2: 1, desk: true },        // 執務室・研究室：白寄り
  warm: { color: '#fff0dc', level: 0.72, per20m2: 1 },                    // ラウンジ・休憩室・カフェ：白に近い暖色
  cool: { color: '#eef4ff', level: 0.55, per20m2: 0.6, accent: '#7fd0ff' }, // サーバー室・機械室：控えめな寒色（機器のランプは MOT の発光を夜に強める）
  meet: { color: '#fff8f0', level: 0.75, per20m2: 1, screenGlow: true },  // 会議室：天井照明と画面の光
  show: { color: '#fff1dc', level: 0.74, per20m2: 1 },                    // 展示・図書
  common: { color: '#fff3e2', level: 0.76, per20m2: 0.5 } };              // 廊下・吹き抜け・ロビー
const LTYPE = { cafe: 'warm', lounge: 'warm', rest: 'warm', game: 'warm', garden: 'warm', server: 'cool', mech: 'cool', power: 'cool', utility: 'cool', facility: 'cool', store: 'cool', warehouse: 'cool', cleanbase: 'cool', handoff: 'cool',
  meeting: 'meet', bigmeet: 'meet', smallmeet: 'meet', seminar: 'meet', projmeet: 'meet', rehearsal: 'meet', gallery: 'show', library: 'show' };
const LUSE = { cafe: 'warm', rec: 'warm', garden: 'warm', meeting: 'meet', service: 'cool', gallery: 'show', library: 'show', lobby: 'common' };
// 光る物（色・常時点灯か）。画面は在室で点き、自販機は常時点く
const GLOW = { monitor: '#d4e7ff', 'bm-mon': '#d4e7ff', terminal: '#d4e7ff', laptop: '#d4e7ff', tablet: '#d4e7ff', screen: '#c4dcff', holo: '#cfe8ff', vending: '#f3f7ff', sign: '#f6f2ea', board: '#e6eef8', whiteboard: '#ffffff',
  lamp: '#fff0dc', floorlamp: '#fff0dc', shelflight: '#fff0d8' };
const LJSON = () => fetch(new URL('./d/lighting.json', import.meta.url), { cache: 'no-store' }).then(r => (r.ok ? r.json() : {})).catch(() => ({}));   // 無いあいだは 404 が 1 件出る（既定値で動く）
const inPoly = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
const bbox = P => P.reduce((b, [x, z]) => [Math.min(b[0], x), Math.min(b[1], z), Math.max(b[2], x), Math.max(b[3], z)], [1e9, 1e9, -1e9, -1e9]);

export async function build(scene, ctx) {
  const { cam, renderer, phone } = ctx; if (ctx.night) GLOW_K = 1.0;
  const LJ = ctx.lights ? await LJSON() : null;
  const LPLAN = LJ ? await loadPlan() : null; let LS = null;   // 照明計画（lighting-plan.json）。在室の点け消しをするときだけ器具を描く（LIGHT:f1）   // 照明の計画（在室の点け消しは、空の表示が動くとき＝ctx.lights のときだけ。自動の試験の昼の画像は変えない）
  const D = await (await fetch(new URL('./d/floors.json', import.meta.url), { cache: 'no-store' })).json();
  const q = new URLSearchParams(location.search);
  // 内部確認では部屋の色と形を優先し、器具の細かい発光は既定で省く。
  // 必要なときだけ ?lights=1 で戻せる。
  const detailLights = q.get('lights') !== '0';   // 照明デザイナーの器具（光量を抑えた版、2026-12-08 採用）を既定で出す。?lights=0 で止める
  const OCC = q.get('occ') !== '0';   // 在室の点け消し（on / desk / off）。代表の決定（2026-12-08「在室による点け消しは採用」）で既定は有効、?occ=0 で止める（夜も全室を昼と同じに描く）
  // 共有版（public.py）の印：?public=1 か window.LAB_PUBLIC。部屋の担当の build へ ctx.public で渡し、共有版では実記録の表示を読み込まない（common-d2.md「載せ先の切り分け」）
  const PUBLIC = q.has('public') || !!window.LAB_PUBLIC;
  // 動くキャラクター（life-preview.js）を出すか。concepts.html と同じ規則：既定で出し、?live=0 で止める。自動の試験（webdriver）は ?live=1 のときだけ。出すときは静止の代用品（doll）を描かない（代表の指示 2026-12-08）
  const LIVE = (q.get('live') ?? (navigator.webdriver ? '0' : '1')) !== '0';
  // 1 階の部屋の担当（front・labs・atrium）の家具と設備。無いファイルは飛ばす
  const MODS = (await Promise.all(['1f-front', '1f-labs', '1f-atrium'].map(n => import(`./d/interior/${n}.js`).catch(() => null)))).filter(m => m?.build);
  const OWNED = new Set(MODS.flatMap(m => m.ROOMS || []));   // 部屋の担当が家具と席を描く部屋
  const S = { b: q.get('b') || 'hq' };
  const def = b => ({ floor: b === 'hq' ? 2 : 1, cut: b === 'welfare' ? 'floor' : 'above', from: 1, zoom: b === 'hq' ? 'near' : 'all' });
  Object.assign(S, def(S.b), Object.fromEntries(['floor', 'from'].filter(k => q.get(k)).map(k => [k, +q.get(k)])), q.get('cut') ? { cut: q.get('cut') } : {}, q.get('zoom') ? { zoom: q.get('zoom') } : {});
  let pan = [0, 0];
  const AT = q.get('at') ? q.get('at').split(',').map(Number) : null;   // ?at=x,z：見る場所を世界座標で指定する（撮影と確認に使う）
  const root = new THREE.Group(); scene.add(root);
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  renderer.localClippingEnabled = true;
  const pA = THREE.MathUtils.degToRad(phone ? 50 : 35.264), aA = THREE.MathUtils.degToRad(phone ? 35 : 45);
  const dir = new THREE.Vector3(Math.cos(pA) * Math.sin(aA), Math.sin(pA), Math.cos(pA) * Math.cos(aA)), hor = [Math.sin(aA), Math.cos(aA)];
  const P = { name: 'D 案の内部', bounds: [0, 0, 1, 1, 10], zoom: {}, tick: null };
  let rseed = 20261208; const rnd = () => (rseed = (rseed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;   // 決まった乱数（再読み込みで同じ配置になる）
  const DYN = [];   // 動く部材（userData.dynamic と tick を持つ Group。研究の谷のキネティックアートなど）。P.tick が毎フレーム進める
  let labels = [], labelDirty = true;
  const lab = document.createElement('div'); lab.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2;font:11px system-ui,sans-serif;color:#223';
  document.body.appendChild(lab);

  function shownLevels(B) {
    const L = B.floors.map(f => f.level), top = Math.min(S.floor, Math.max(...L));
    if (S.cut === 'floor' && S.walk) return [top];   // 歩くモード（walk-mode.js）：今の階だけ。上の階も描くと描画が 1,000 回を超えた（2026-12-08 の測定）
    if (S.cut === 'floor') return L.filter(l => l === top || (S.b === 'hq' && l === 1 && top > 1));   // 下の階は、吹き抜けから見える 1 階の吹き抜けの部材だけ（609 行で絞る）。2〜(top-1) 階まで描くと外周から下の階が見え、「この階まで」と同じ表示になっていた（2026-12-09 の指摘）   // 下の階も描く：吹き抜けの穴から下の階が見える（代表の指示 2026-12-08）。上の階の床が隠すので、見えるのは穴と外周の部分だけ
    if (S.cut === 'explode') return L.filter(l => l >= Math.min(S.from, top) && l <= top);
    if (S.cut === 'above') return L.filter(l => l <= top);
    return L;
  }
  const centroid = p => p.reduce((a, [x, z]) => [a[0] + x / p.length, a[1] + z / p.length], [0, 0]);
  const tint = (c, k = 0.55) => '#' + new THREE.Color(c).lerp(new THREE.Color('#ffffff'), k).getHexString();
  const hash = s => { let h = 2166136261; for (const ch of s) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return ((h >>> 0) % 1000) / 1000; };

  // 奥の壁（外向きの法線が視点と反対を向く辺）は天井まで、手前は 1.0 m
  function shell(M, poly, y, h) {
    const [cx, cz] = centroid(poly), n = poly.length;
    for (let i = 0; i < n; i++) {
      const a = poly[i], b = poly[(i + 1) % n], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
      let nx = b[1] - a[1], nz = -(b[0] - a[0]); if (nx * (mx - cx) + nz * (mz - cz) < 0) { nx = -nx; nz = -nz; }
      const back = nx * hor[0] + nz * hor[1] < 0;
      M.walls([a, b], y, back || WALK_H ? h - 0.35 : 0.5, 0.2, back ? '#f7f7f5' : '#e9ecef', [], false);
    }
  }

  const C0 = [10, -4], ang = ([x, z]) => Math.atan2(z - C0[1], x - C0[0]);
  const sector = (r0, r1, a0, a1) => { const n = Math.max(2, Math.ceil((a1 - a0) * r1 / 2.5)), o = []; for (let i = 0; i <= n; i++) o.push([C0[0] + r1 * Math.cos(a0 + (a1 - a0) * i / n), C0[1] + r1 * Math.sin(a0 + (a1 - a0) * i / n)]); for (let i = n; i >= 0; i--) o.push([C0[0] + r0 * Math.cos(a0 + (a1 - a0) * i / n), C0[1] + r0 * Math.sin(a0 + (a1 - a0) * i / n)]); return o; };
  const CLIP = [-1.95, -0.74];   // 本館の分解表示で切り出す角（研究の谷と研究開発室）
  // 分解表示の階の間隔：床の奥行きを画面の縦へ投影した長さ ÷ cos(仰角) ＋ 階高 ＋ 2 m。これで上下の階の絵が重ならない
  const gapFor = pts => { const d = pts.map(([x, z]) => x * hor[0] + z * hor[1]); return (Math.max(...d) - Math.min(...d)) * Math.tan(pA) + 4 + 2; };
  let GAP = 11;
  // ---- 照明（上の LKIND の説明を参照）。ZN：表示中の部屋と廊下の範囲、DOLLS：静止の人の位置
  const ZN = [], DOLLS = []; let LT = null; globalThis.__dolls = DOLLS;   // 会議ブースの使用中の表示灯が、?live=1 が無いときの人の位置として読む
  const night = !!ctx.night, C3 = c => new THREE.Color(c);
  // 光の色は白に近い色にとどめる（design/ART-DIRECTION.md「材質と照明」：彩度 15 % 以下。置き値）。lighting.json の色が濃いときも、白へ寄せて彩度（HSV）を 0.15 にする
  const soft = c => { const x = C3(c), mx = Math.max(x.r, x.g, x.b), sat = mx ? (mx - Math.min(x.r, x.g, x.b)) / mx : 0; const SM = 0.04; return sat <= SM ? x : C3('#ffffff').multiplyScalar(mx).lerp(x, SM / sat); };   // 照明デザイナー（2026-12-07）：代表の指示「白基調。黄味は不要」により、部屋と廊下の明るさの係数の彩度の上限を 15 % から 4 %（置き値）へ下げた。白い床・壁にクリームの色が乗らない
  const spec = z => z.corr ? Object.assign({}, LKIND.common, LJ.corridor) : Object.assign({}, LKIND[LTYPE[z.r.fitType] || LUSE[z.r.use] || 'work'], LJ.byType?.[z.r.fitType], LJ.byRoom?.[z.id]);
  function lightsSetup(mesh, B, lv, yOff) {
    const pos = mesh.geometry.attributes.position.array, colA = mesh.geometry.attributes.color, base = colA.array.slice(), nt = pos.length / 9;
    for (const z of ZN) { z.bb = bbox(z.poly); z.L = spec(z); z.lc = soft(z.L.color); z.cool = !z.corr && (LTYPE[z.r?.fitType] || LUSE[z.r?.use]) === 'cool'; if (z.r?.use === 'lobby') z.common = true; }   // 受付・ロビー・交流ラウンジ（use: lobby）は共用部として、建物に人がいる間は点灯
    // 三角形ごとに、重心が入る部屋（slot）を決める。0：共用部、1：屋外、2〜：部屋（ZN の番号 + 2）
    const TOP = Math.max(...lv), BS = ZN.length + 2;
    const fl = B.floors.filter(f => lv.includes(f.level)).map(f => ({ f, yb: f.y + yOff(f.level) })).sort((a, b) => b.yb - a.yb), slot = new Uint16Array(nt);
    for (let t = 0; t < nt; t++) {
      const o = t * 9, cx = (pos[o] + pos[o + 3] + pos[o + 6]) / 3, cy = (pos[o + 1] + pos[o + 4] + pos[o + 7]) / 3, cz = (pos[o + 2] + pos[o + 5] + pos[o + 8]) / 3;
      const F = fl.find(a => cy >= a.yb - 0.35); if (!F) { slot[t] = S.cut === 'floor' && fl.length > 1 ? BS : 0; continue; }   /* 最下階より低い面（1 階の谷の沈んだ床など）も下の階として扱う */
      let k = -1; for (let i = 0; i < ZN.length; i++) { const z = ZN[i]; if (z.level !== F.f.level || cx < z.bb[0] || cx > z.bb[2] || cz < z.bb[1] || cz > z.bb[3] || !inPoly(cx, cz, z.poly)) continue; if (!z.corr) { k = i; break; } if (k < 0) k = i; }
      const below = S.cut === 'floor' && F.f.level < TOP;   // 吹き抜けから見える下の階（共用部・部屋外の面は BS の slot に分ける）
      slot[t] = k < 0 ? (F.f.outdoor ? 1 : below ? BS : 0) : ZN[k].outdoor ? 1 : ZN[k].corr ? (below ? BS : 0) : k + 2;
    }
    // 灯具の面：box（板・画面・帯・窓）と pool（床の光だまり）。各要素 { z（部屋の番号）, m（行列）, c（色）, when：'on'|'always', near（画面：机からの距離の判定に使う位置） }
    const BOX = [], POOL = [], q4 = new THREE.Quaternion(), e3 = new THREE.Euler(), add = (L, zi, x, y, z, sx, sy, sz, ry, c, when = 'on', near) => L.push({ zi, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q4.clone().setFromEuler(e3.set(0, ry || 0, 0)), new THREE.Vector3(sx, sy, sz)), c: C3(c), when, near });
    ZN.forEach((z, zi) => {
      if (z.outdoor) return;
      for (const it of z.items || []) { const g = GLOW[it.t]; if (!g || it.t === 'whiteboard' && !z.L.screenGlow) continue;
        const y0 = z.y + (it.y0 || 0), lampish = /lamp|light/.test(it.t), w = it.w || 0.5, d = it.d || 0.1, h = it.h || 0.5;
        if (lampish) { if (night) add(BOX, zi, it.x, y0 + h, it.z, w * 1.3, 0.07, d * 1.3, it.ry, g); continue; }
        const vend = it.t === 'vending';
        add(BOX, zi, it.x, y0 + h * (vend ? 0.6 : 0.5), it.z, w * (vend ? 0.8 : 0.9), h * (vend ? 0.55 : 0.8), d + 0.014, it.ry, g, vend ? 'always' : 'on', [it.x, it.z]); }
      if (!night) return;
      // 床の光だまり（天井の灯具の真下）：部屋の外接の長方形に、面積 20 m² あたり per20m2 灯の格子を置き、部屋の中の点だけを使う（1 部屋 12 灯まで）
      const [x0, z0, x1, z1] = z.bb, A = Math.max(1, (x1 - x0) * (z1 - z0)), n = Math.min(12, Math.max(1, Math.round(A / 20 * (z.L.per20m2 ?? 1)))), sp = Math.sqrt(A / n);
      const pool = C3('#f7f8fa'); let k = 12;   /* 部屋の床の光だまりは出さない（2026-12-08 の方針。点灯の部屋は昼と同じ白で表す）。k を 0 にすると戻る */   // 2026-12-08：床の色を写したクリーム色をやめ、白に近い色にする   /* 照明計画の器具があるときは、器具の光の面を使い、この光だまりは置かない */   // 光だまり：点灯の床の見え方（床の色×光の色×level）より 1 割ほど明るい不透明の面（実反射は使わない）
      for (let gx = x0 + sp / 2; gx < x1 && k < 12; gx += sp) for (let gz = z0 + sp / 2; gz < z1 && k < 12; gz += sp) { if (!inPoly(gx, gz, z.poly)) continue; k++;
        add(POOL, zi, gx, z.y + 0.153, gz, Math.min(1.2, sp * 0.3), 1, Math.min(1.2, sp * 0.3), 0, '#' + pool.getHexString()); }
      // ponytail: 天井の灯具の板は、屋根を外した俯瞰では宙に浮いた白い棒に見えたため描かない。灯具は床の光だまりで表す。天井を描く表示を作るときに足す
      if (z.corr) { const c = z.poly.reduce((a, [x, zz]) => [a[0] + x / z.poly.length, a[1] + zz / z.poly.length], [0, 0]);   // 廊下の足元の間接照明：縁に沿った細い光の帯
        for (let i = 0; i < z.poly.length; i++) { const a = z.poly[i], b = z.poly[(i + 1) % z.poly.length], S2 = fseg(a, b); if (!(S2.L >= 0.8)) continue;
          let nx = -S2.uz, nz = S2.ux; const mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2; if (nx * (c[0] - mx) + nz * (c[1] - mz) < 0) { nx = -nx; nz = -nz; }
          add(BOX, zi, mx + nx * 0.14, z.y + 0.06, mz + nz * 0.14, S2.L * 0.9, 0.04, 0.09, S2.ry, '#fff0d6', 'always'); } }
    });
    if (night) for (const F of fl) { const f = F.f;
      for (const v of f.vertical) if ((v.kind === 'stair' || v.kind === 'fire') && v.draw !== false) for (let i = 0; i < v.poly.length; i++) {   // 階段の足元灯
        const a = v.poly[i], b = v.poly[(i + 1) % v.poly.length], S2 = fseg(a, b); if (S2.L >= 0.8) add(BOX, -1, (a[0] + b[0]) / 2, F.yb + 0.08, (a[1] + b[1]) / 2, S2.L * 0.7, 0.05, 0.08, S2.ry, '#fff0d6', 'always'); }
      // 窓：外周の奥の壁（視点から遠い面）に、夜の外の色の面を置く。屋内は「窓の外の色が変わる」で夜を表す
      const ol = f.outline, [ox, oz] = ol.reduce((a, [x, z]) => [a[0] + x / ol.length, a[1] + z / ol.length], [0, 0]), wc = new URLSearchParams(location.search).get('wx') === 'rain' ? '#33415e' : '#1f2e52';
      for (let i = 0; i < ol.length; i++) { const a = ol[i], b = ol[(i + 1) % ol.length], S2 = fseg(a, b), mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2; if (!(S2.L >= 1.2)) continue;
        let nx = b[1] - a[1], nz = -(b[0] - a[0]); if (nx * (mx - ox) + nz * (mz - oz) < 0) { nx = -nx; nz = -nz; } if (nx * hor[0] + nz * hor[1] >= 0) continue;
        const k = 0.14 / Math.hypot(nx, nz); add(BOX, -1, mx - nx * k, F.yb + 1.0 + (f.h - 1.75) / 2, mz - nz * k, S2.L - 0.5, f.h - 1.75, 0.03, S2.ry, wc, 'always'); }
    }
    const DESK = LS ? 0 : 48;   // デスクライトの予備（1 人で残業している部屋の机）
    for (let i = 0; i < DESK; i++) { add(POOL, -2, 0, 0, 0, 1.15, 1, 1.15, 0, '#f7f8fa'); add(BOX, -2, 0, 0, 0, 0.22, 0.12, 0.22, 0, '#fffaf2'); }
    const mk = (L, geo) => { const im = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color: '#ffffff' }), Math.max(1, L.length)); im.frustumCulled = false; L.forEach((e, i) => im.setColorAt(i, e.c)); im.name = 'di-lights'; root.add(im); return im; };
    const tris = Array.from({ length: ZN.length + 3 }, () => []); slot.forEach((k, t) => tris[k].push(t));
    LT = { top: TOP, mesh, colA, base, tris, BOX, POOL, ib: mk(BOX, new THREE.BoxGeometry(1, 1, 1)), ip: mk(POOL, new THREE.CylinderGeometry(1, 1, 0.004, 20)), key: '' };
    lightsUpdate(true);
  }
  // 在室を数える：?live=1 の人（globalThis.__life.people）か、静止の人（DOLLS）。人の y で階を決め、部屋の多角形で部屋を決める
  function occupancy() {
    const P = globalThis.__life?.people?.length ? globalThis.__life.people : DOLLS, occ = new Map();
    for (const p of P) { if (p.hidden) continue;
      for (let i = 0; i < ZN.length; i++) { const z = ZN[i]; z.bb ??= bbox(z.poly); if (z.corr || p.y < z.fy - 0.6 || p.y >= z.fy + z.h - 0.6 || p.x < z.bb[0] || p.x > z.bb[2] || p.z < z.bb[1] || p.z > z.bb[3] || !inPoly(p.x, p.z, z.poly)) continue;
        const o = occ.get(i) || occ.set(i, { n: 0, at: null }).get(i); o.n++; o.at = p.desk?.p && p.seat === p.desk ? [p.desk.p.x, p.desk.p.z] : [p.x, p.z]; break; } }
    return occ;
  }
  const Z0 = new THREE.Matrix4().makeScale(0, 0, 0), tmpC = new THREE.Color();
  function lightsUpdate(force) {
    if (!LT) return; const t0 = performance.now();
    const occ = occupancy(), anyone = [...occ.values()].some(o => o.n) || DOLLS.length > 0;
    const wait = !globalThis.__life?.people?.length && !DOLLS.length;   // 人の位置がまだ読めない間（live の読み込み中）は全室を点灯として扱い、最初に暗い画面を見せない
    const st = ZN.map((z, i) => z.outdoor ? 'out' : wait || !OCC ? 'on' : z.corr || z.common ? (anyone ? 'on' : 'off') : !occ.get(i)?.n ? 'off' : occ.get(i).n === 1 && night ? 'desk' : 'on');
    const key = st.join(); if (!force && key === LT.key) return; LT.key = key;
    window.__lights = Object.fromEntries(ZN.filter(z => !z.corr).map(z => [z.id, st[ZN.indexOf(z)]]));
    window.__occupancy = Object.fromEntries([...occ].map(([i, o]) => [ZN[i].id, o.n === 1 ? { n: 1, desk: o.at } : o.n]));
    // 頂点色の係数（代表の指示 2026-12-08「点いている照明は昼と同じ。外が暗いのでワントーンだけ下がる」。値はすべて置き値）
    //   夜：点灯＝白に近い光の色 × LN.on（2026-12-08 の決定で昼と同じ 1）。lighting.json の level は使わない。消灯とデスクライトだけ＝無彩色に近い LN.off（0.58）。屋外＝青い 0.36
    //   昼：点灯 1、消灯 0.88（窓の光があるので差は小さい）
    const LN = { on: 1, cool: 1, off: 0.58, below: 0.55 };   // 2026-12-08 の決定：人がいる部屋は昼と同じ（1）。0.9・0.8 の段差は代表の細部の指定を待つ
    const OFF = night ? C3('#eef0f5').multiplyScalar(LN.off) : C3('#ffffff').multiplyScalar(0.88), OUT = night ? C3('#93a8d4').multiplyScalar(0.36) : C3('#ffffff');
    const com = night && OCC ? C3('#ffffff').multiplyScalar(LN.on) : C3('#ffffff');
    const mul = [com, OUT, ...ZN.map((z, i) => st[i] === 'on' ? (night && OCC ? C3('#ffffff').multiplyScalar(z.cool ? LN.cool : LN.on) : C3('#ffffff')) : st[i] === 'out' ? OUT : OFF)];
    // 吹き抜けから見える下の階（表示が「この階」のとき）：夜は昼の LN.below（0.55。置き値）倍。無彩色のまま掛ける
    const dimB = night && S.cut === 'floor' ? LN.below : 1; ZN.forEach((z, i) => { if (S.cut === 'floor' && z.level < LT.top && !z.outdoor) mul[i + 2] = mul[i + 2].clone().multiplyScalar(dimB); }); mul.push(com.clone().multiplyScalar(dimB)); window.__lightsBelow = { dimB, top: LT.top, tris: LT.tris.at(-1).length, zones: ZN.filter(z => z.level < LT.top).length };
    const { tris, base, colA } = LT, c = colA.array, ms = mul.map(m => m.getHex()); let dirty = false;
    for (let s = 0; s < tris.length; s++) { if (LT.ms?.[s] === ms[s]) continue; dirty = true; const m = mul[s];   // 係数が変わった部屋の三角形だけ塗り直す
      for (const t of tris[s]) { const o = t * 9; for (let v = 0; v < 9; v += 3) { c[o + v] = base[o + v] * m.r; c[o + v + 1] = base[o + v + 1] * m.g; c[o + v + 2] = base[o + v + 2] * m.b; } } }
    LT.ms = ms; if (dirty) colA.needsUpdate = true;
    // 灯具：on の部屋は全部、desk の部屋は机の近くの画面だけ、always は常時。デスクライトは予備（zi = -2）を desk の部屋の机へ置く
    const desks = ZN.map((z, i) => st[i] === 'desk' ? [occ.get(i).at, z.y] : null).filter(Boolean);
    for (const [L, im, top] of [[LT.BOX, LT.ib, 0.98], [LT.POOL, LT.ip, 0.162]]) { let d = 0;
      L.forEach((e, i) => { let show = e.when === 'always' || (e.zi >= 0 && st[e.zi] === 'on');
        if (!show && e.zi >= 0 && st[e.zi] === 'desk' && e.near) { const [dx, dz] = occ.get(e.zi).at; show = Math.hypot(e.near[0] - dx, e.near[1] - dz) < 1.6; }
        if (e.zi === -2) { const k = desks[d++]; if (k) { const [[x, z], y] = k; e.m.setPosition(x, y + top, z); show = true; } }
        im.setMatrixAt(i, show ? e.m : Z0); });
      im.instanceMatrix.needsUpdate = true; }
    window.__lightsMs = +(performance.now() - t0).toFixed(1);   // 塗り直しにかかった時間（ms）
  }
  function draw() {
    WALK_H = !!S.walk; DYN.length = 0; root.clear(); labels = []; ZN.length = DOLLS.length = 0;
    const B = D.buildings.find(b => b.id === S.b), lv = shownLevels(B), M = new Mesh(), lo = Math.min(...lv);
    const MODG = [];   // 1 階の部屋の担当の Group（下の階として暗くするため）
    const clip = S.cut === 'explode' && S.b === 'hq', keep = p => !clip || (a => a >= CLIP[0] && a <= CLIP[1])(ang(p));
    const cp = o => (clip && o.arc ? sector(o.arc.r0, o.arc.r1, Math.max(o.arc.a0, CLIP[0]), Math.min(o.arc.a1, CLIP[1])) : o.poly);
    const outl = f => (clip ? sector(f.level <= 3 ? [34, 37, 40][f.level - 1] : 44, 70.5, CLIP[0], CLIP[1]) : f.outline);
    GAP = gapFor(clip ? sector(34, 70.5, CLIP[0], CLIP[1]) : B.floors[0].outline);
    const yOff = l => (S.cut === 'explode' ? (l - lo) * GAP : 0);
    P.view = { lv, yOff, keep, floors: B.floors };   // 動くキャラクター（life-preview.js）が、表示中の階の人だけを描き、分解表示の階のずれを足すために読む
    let ymax = 0;
    MOT.calm.length = MOT.cycle.length = MOT.react.length = 0;   // 描き直しのたびに動きの一覧を作り直す（前の描画の部材を残さない）
    for (const k in BANKS) delete BANKS[k];
    for (const f of B.floors) for (const v of f.vertical) {      // エレベーターバンク：系統ごとに止まる階を集め、かごを 1 回だけ作る
      if ((v.kind !== 'core' && v.kind !== 'freight') || v.draw === false || !keep(v.at)) continue;
      (BANKS[v.core || v.id] ??= { at: v.at, ang: v.out ? Math.atan2(-v.out[1], -v.out[0]) : ang(v.at) /* M63：v.out＝昇降路から乗り場への向き。かごの扉を乗り場へ向ける */, n: v.cars || 1, kind: v.kind, stops: [] }).stops.push({ level: f.level, y: f.y + yOff(f.level), shown: lv.includes(f.level) }); }
    for (const [id, b] of Object.entries(BANKS)) { if (!b.stops.some(s => s.shown)) { delete BANKS[id]; continue; }
      evBank(THREE, root, b, Math.floor(hash(id) * 1e9) + 1);
      MOT.calm.push({ m: null, f: t => { evStep(b, Math.min(0.5, b.t0 ? t - b.t0 : 0)); b.t0 = t; } }); }   // 実時間の差で進める（フレームレートに依存しない）
    for (const f of B.floors) {
      if (!lv.includes(f.level)) continue;
      const y = f.y + yOff(f.level); ymax = Math.max(ymax, y + f.h);
      const sunk = f.corridors.filter(c => c.floor_dy);
      M.slab(outl(f), [...f.voids, ...sunk.map(c => c.poly)].filter(h => !clip || h.every(keep)), y, 0.3, '#dfe3e8');
      if (f.outdoor) M.slab(f.outline, [], y + 0.02, 0, '#cfe3bf');
      for (const c of f.corridors) {
        if (clip && c.arc && (c.arc.a1 < CLIP[0] || c.arc.a0 > CLIP[1])) continue;
        if (clip && !c.arc && !keep(centroid(c.poly))) continue;
        const yc = y + (c.floor_dy || 0);
        ZN.push({ id: c.id, poly: cp(c), y, fy: f.y, h: f.h, level: f.level, common: true, outdoor: !!(c.outdoor || f.outdoor || c.kind === 'terrace'), col: '#f6f6f3', items: c.items, corr: true });
        const fm = floorMat(c, f, true); M.mat = fm.id; M.slab(cp(c), c.ring && !c.floor_dy ? [...f.voids, ...sunk.map(s => s.poly)] : [], yc + 0.015, c.floor_dy ? 0.3 : 0, fm.color ? fm.color : c.kind === 'terrace' ? '#dcc7a4' : c.kind === 'garden' ? '#cfe3bf' : c.kind === 'atrium' ? '#efe9df' : c.kind === 'skywalk' ? '#f1ede6' : '#f6f6f3'); M.mat = 0;   // fm：廊下の床材
        if (c.floor_dy) M.walls(c.poly, yc, -c.floor_dy, 0.15, '#d7d2c8');
        for (const it of c.items) if ((S.cut !== 'explode' || it.t !== 'art') && keep([it.x, it.z])) {
          if (it.t !== 'shaftdoor' && it.t !== 'floorind' && it.t !== 'stairrun' && it.note !== '階段の手すり' && !isAnim(it) && (S.walk || !CEIL_ONLY.has(it.t))) furniture(M, it, yc, { greenH: S.cut === 'explode' ? f.h : (ymax - f.y) });
          addMotion(THREE, root, it, yc, rnd, c.id); }   // エレベーターの扉・吊り布・ブースの表示灯など、廊下の家具の動く部材（エレベーターの扉と階の表示は静止の絵を描かない）
      }
      // 配送ロボットと清掃ロボット：円弧の廊下に沿って行き来する（代表の指示 2026-12-08）。見た目だけで、経路探索は変えない
      for (const c of f.corridors) {
        if (!c.arc || !keep(centroid(c.poly))) continue;
        const span = Math.abs(c.arc.a1 - c.arc.a0) * ((c.arc.r0 + c.arc.r1) / 2);
        if (span < 12) continue;
        const rr = (c.arc.r0 + c.arc.r1) / 2, isClean = (Math.round(rr) + f.level) % 2 === 0;
        const bot = new THREE.Group(); root.add(bot);
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, isClean ? 0.3 : 0.75, 0.52), new THREE.MeshLambertMaterial({ color: isClean ? '#3fc0a8' : '#e8b84a' }));
        body.position.y = isClean ? 0.15 : 0.38; bot.add(body);
        if (!isClean) { const load = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.36), new THREE.MeshLambertMaterial({ color: '#c9a46a' })); load.position.y = 0.9; bot.add(load); }
        for (const sx of [-1, 1]) { const wl = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 6), new THREE.MeshLambertMaterial({ color: '#3a3f47' }));
          wl.rotation.z = Math.PI / 2; wl.position.set(sx * 0.3, 0.08, 0); bot.add(wl); }
        const ph3 = (Math.abs(rr) * 7 + f.level) % 6.28, C0b = [10, -4];
        MOT.cycle.push({ m: bot, f: t => { const u = (Math.sin(t * 0.07 + ph3) + 1) / 2, a = c.arc.a0 + (c.arc.a1 - c.arc.a0) * u;
          bot.position.set(C0b[0] + rr * Math.cos(a), y + 0.02, C0b[1] + rr * Math.sin(a));
          bot.rotation.y = -(a + Math.PI / 2) + (Math.cos(t * 0.07 + ph3) >= 0 ? 0 : Math.PI); } });
      }
      const gaps = (D.rail_gaps || []).filter(g => g.building === B.id && g.levels.includes(f.level));   // 吹き抜けの手すりの切れ目（エレベーターの乗り場）
      for (const v of f.voids) if (keep(centroid(v))) M.walls(v, y, 1.05, 0.06, '#c9d2da', gaps);
      for (const v of f.vertical.filter(v => keep(v.at) && v.draw !== false)) {
        const bk = BANKS[v.core || v.id], [x, z] = v.at;
        M.slab(v.poly, [], y + 0.02, 0, '#c3c9d1');
        if (bk && bk.n > 1) evShaft(M, bk, y, f.level === Math.max(...lv) ? WALL + 0.4 : f.h, hor);   // 2 基以上のバンクはガラス張りの昇降路
        else M.walls(v.poly, y, WALL + 0.4, 0.15, '#aab2bd', v.doors || []);   // M63：乗り場の扉（v.doors）の所は壁を開ける。これまでは輪郭の全周に壁が立ち、エレベーターの扉の前を塞いでいた
        if (v.kind === 'fire' || v.kind === 'stair' || v.stairType) { const up = B.floors.some(g => g.level > f.level && g.vertical.some(w => (w.core || w.id) === (v.core || v.id))); stairwell(M, v, y, up ? f.h : 0, f); }   // 階段室の折り返し階段（M65）
        else if (v.kind !== 'core' && v.kind !== 'freight') M.box(x, y, z, 1.6, 2.4, 1.6, 0, '#8d96a3');   // かごは系統ごとに evBank が作る
      }
      shell(M, outl(f), y, f.h);
      for (const r of f.rooms) {
        if (!keep(r.round ? [r.round.x, r.round.z] : centroid(r.poly))) continue;
        const fm = floorMat(r, f), col = fm.color || (r.use === 'office' && r.color ? tint(r.color, 0.72) : r.outdoor && r.use === 'cafe' ? '#dcc7a4' : USEC[r.use] || '#eeeeee');   // 屋外テラスは木の床の色。fm：床材（木のフローリングとデッキは木の色を持つ）
        M.mat = fm.id; M.slab(r.poly, [], y + 0.03, 0.12, col); M.mat = 0;                 // 床に厚みを持たせる（部屋の境界を色だけで表さない）
        ZN.push({ id: r.id, poly: r.poly, y, fy: f.y, h: f.h, level: f.level, r, common: r.use === 'lobby', outdoor: !!(r.outdoor || f.outdoor), col, items: r.items });
        { const out = (r.outdoor || f.outdoor) && (r.use === 'garden' || r.use === 'cafe');
          if (r.use !== 'plot' || r.items.length) frameOutline(M, r.poly, y, f.h, { hor, doors: r.doors, glass: !!r.glass,
            wallH: r.glass ? FR.glassH : out ? 0.45 : undefined, wallC: r.glass ? '#e6eef6' : '#f4f3ef', beam: !out }); }
        if (r.use === 'plot') M.walls(r.poly, y + 0.04, 0.04, 0.25, '#e0a040', r.doors);   // 増床区画の縁（橙の線）
        for (const it of r.items) if (!OWNED.has(r.id) || /-staff-(desk|chair|screen)-\d+$/.test(it.id || '')) {   // 部屋の担当の部屋でも、常駐人数に合わせて足した机・椅子・画面（M52、gen_interior.mjs の staffSeats）は描く
          if (it.t !== 'shaftdoor' && it.t !== 'floorind' && it.t !== 'stairrun' && it.note !== '階段の手すり' && !isAnim(it) && (S.walk || !CEIL_ONLY.has(it.t))) furniture(M, it, y);   // 1 階の担当が描く部屋（ROOMS）の家具は描かない。扉と階の表示は addMotion が描く
          if (!(it.y0 > 0.1) && it.w * it.d >= 0.8 && it.h >= 0.4) M.box(it.x, y + 0.045, it.z, it.w + 0.12, 0.008, it.d + 0.12, it.ry || 0, '#d8d4cc');   // 接地の陰影
          addMotion(THREE, root, it, y, rnd, r.id);   // 動く部材（ファン・表示灯・腕・水面・葉・針など）
        }
        const [lx, lz] = r.round ? [r.round.x, r.round.z] : centroid(r.poly);
        if (S.cut === 'explode' || f.level === Math.max(...lv)) labels.push({ p: new THREE.Vector3(lx, y + 1.2, lz), t: r.name, big: r.use === 'office' });   // 分解以外は表示中の最上階の部屋名だけ
      }
      // 研究員：専用の机は持ち主、ほかの席は臨時研究員を一部に置く（決まった乱数）
      if (!LIVE) for (const s of [...f.rooms.filter(r => !OWNED.has(r.id)), ...f.corridors].flatMap(r => r.seats.map(t => [r, t]))) {   // live のときは席に座る本物のキャラクター（life-preview.js）が代わりに出る
        const [r, t] = s; if (!keep([t.x, t.z])) continue; const rate = { hotdesk: 0.7, desk_team: 0.6, booth: 0.75, bigscreen: 0.75, whiteboard: 0.75, meeting: 0.45, lounge: 0.3, game: 0.6, stand: 0.35, reception: 1, subject: 0 }[t.kind] ?? 0.3;
        if (!t.owner && hash(t.id) > rate) continue;
        const who = t.owner && !['server', 'groq', 'openrouter'].includes(t.owner) ? t.owner : t.owner ? null : 'subagent';
        if (!who) continue;
        { const v0 = M.p.length / 3; doll(M, who, D.body, t.x, y + (r.floor_dy || 0) + 0.03, t.z, t.rot, t.pose === 'float' ? 'stand' : t.pose); (M.keep ??= []).push([v0, M.p.length / 3]); }   // キャラクターの頂点の範囲を記録する（配色の変更の対象から外すため。キャラクターの色は変えない）
        DOLLS.push({ x: t.x, z: t.z, y: f.y });   // 在室の判定に使う（?live=1 が無いときの人の位置）
      }
    }
    const mesh = M.build(mat); for (const o of M.extra || []) { root.add(o); if (o.userData.tick) DYN.push(o); }   /* 家具の別の形（入館ゲートのフラップ・ランプ・案内板） */ mesh.geometry.userData.keep = M.keep || []; root.add(mesh); ctx.recolor?.(root);   // 共通パレットへの配色（承認済みの第 2 版）。照明が元の色を写し取る前に行う
    LS = detailLights && LJ && LPLAN ? mountLights(THREE, root, { plan: LPLAN, D, levels: lv, yOff, keep, hor, banks: BANKS, phone }) : null;   // 必要時だけ表示中の階の器具を出す（LIGHT:c7 LIGHT:f1：照明計画の器具は表示中の階のみ）
    if (LJ) lightsSetup(mesh, B, lv, yOff);
    // 1 階の部屋の担当の家具と設備（build(scene, ctx, D)、世界座標）。1 階が床の高さのまま見えるときだけ
    // maxLevel：表示中の最上階（吹き抜けを貫く部材をそこで止める）。分解表示では吹き抜けの部材を作らない
    if (S.b === 'hq' && lv.includes(1)) for (const m of MODS) { if (S.cut === 'explode' && m.SPANS_VOID) continue; if (S.cut === 'floor' && S.floor > 1 && !m.SPANS_VOID) continue;   /* 上の階を「この階」で見るとき、1 階は吹き抜けの担当（1f-atrium）だけ描く。穴から見えない部屋の担当まで描くと三角形が約 5 倍（105 万）になった */ const g = new THREE.Group(); g.position.y = yOff(1); root.add(g); MODG.push(g); try { const o = m.build(g, { THREE, public: PUBLIC, night: ctx.night, phone, dolls: !LIVE, keep,maxLevel: Math.max(...lv) }, D); for (const x of o || []) { if (x?.isObject3D && !x.parent) g.add(x); if (x?.userData?.dynamic && x.userData.tick) DYN.push(x); } } catch (e) { console.warn('1f build', e); } }
    // 夜の食堂・カフェの暖色は、以前は点光源（最大 15 個）で描いていた。今は lightsSetup の頂点色と灯具の面で描く（実光源を増やさない、2026-12-07）
    // 断面：視点の水平の向きに垂直な鉛直面で、手前の半分を切る
    // 全体表示では、建物の外形の外に張り出す部屋（屋外テラスなど）も画面に入れる
    const pts = S.b === 'hq' && (clip || S.zoom === 'near') ? FOCUS : B.floors.filter(f => lv.includes(f.level)).flatMap(f => [...f.outline, ...f.rooms.filter(r => r.outdoor).flatMap(r => r.poly)]);
    const [cx, cz] = centroid(pts);
    mat.clippingPlanes = S.cut === 'section' ? [new THREE.Plane(new THREE.Vector3(-hor[0], 0, -hor[1]), hor[0] * cx + hor[1] * cz)] : [];
    mat.needsUpdate = true;
    const ylo = Math.min(...B.floors.filter(f => lv.includes(f.level)).map(f => f.y + yOff(f.level))) - 1;
    FR = pts.flatMap(([x, z]) => [new THREE.Vector3(x, ylo, z), new THREE.Vector3(x, ymax, z)]);
    const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]);
    P.bounds = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs), ymax + 1];
    P.name = `D 案の内部：${B.name} ${S.zoom === 'near' && S.cut !== 'explode' ? '（近く）' : ''}${S.cut === 'explode' ? `${Math.min(S.from, Math.max(...lv))}〜${Math.max(...lv)} 階を分解` : S.cut === 'floor' ? `${Math.max(...lv)} 階` : S.cut === 'above' ? `${Math.max(...lv)} 階まで` : S.cut === 'roof' ? '屋根なし' : '断面'}`;
    ctx.recolor?.(root);   // 後から足した床・1 階の家具・動く部材にも配色を適用する
    // 夜に上の階を「この階」で見るとき、吹き抜けから見える 1 階の部屋の担当の部材も下の階として暗くする（材質を複製して 0.55 倍。置き値。複製するので他の階の描画に影響しない）
    // 夜の 1 階の吹き抜けの点光源（1f-atrium.js。淡い青 40・暖色 12）は消す：2026-12-08 の方針で夜の室内は昼と同じ白にするため。点けると吹き抜けまわりが青白く明るくなり、下の階を暗くした分も打ち消した
    if (ctx.night) for (const g of MODG) g.traverse(o => { if (o.isPointLight) o.visible = false; });
    if (ctx.night && S.cut === 'floor' && Math.max(...lv) > 1) { const cl = new Map(); for (const g of MODG) g.traverse(o => { if (!o.material) return; const f = m => { if (!m?.color) return m; if (!cl.has(m)) { const c = m.clone(); c.color.multiplyScalar(0.55); cl.set(m, c); } return cl.get(m); }; o.material = Array.isArray(o.material) ? o.material.map(f) : f(o.material); }); }
    if (S.walk) window.__walkCeil?.(root, lv);   // 歩くモードの天井と天井の照明器具（walk-mode.js）
    labelDirty = true; ui();
  }
  // 研究開発室と研究の谷（本館の角 -1.95〜-0.74）。近くの視点の中心は研究開発室と研究の谷の境目（r53・角 -1.24）
  const FOCUS = []; for (let a = -1.95; a <= -0.74; a += 0.05) for (const r of [34, 70.5]) FOCUS.push([C0[0] + r * Math.cos(a), C0[1] + r * Math.sin(a)]);
  const NEAR = { hq: [C0[0] + 53 * Math.cos(-1.24), C0[1] + 53 * Math.sin(-1.24)] };
  // &at=<部屋の id>：近くの視点の中心をその部屋にし、その階を開く（例：&at=commons-1-dining）
  { const at = q.get('at'); if (at) for (const f of D.buildings.find(b => b.id === S.b).floors) { const r = f.rooms.find(r => r.id === at); if (r) { NEAR[S.b] = centroid(r.poly); if (!q.get('floor')) S.floor = f.level; } } }

  // 枠決め：表示する範囲の点（床の高さと天井の高さ）を画面へ投影し、その外接の長方形に合わせる。下の操作の帯の分を空ける
  let FR = [];
  function frame() {
    const near = S.zoom === 'near' && S.cut !== 'explode';
    let c = FR.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / FR.length);
    if (near) { const B = D.buildings.find(b => b.id === S.b), f = B.floors.find(f => f.level === Math.min(S.floor, B.floors.length)), nc = NEAR[S.b] || centroid(f.outline); c = new THREE.Vector3(nc[0], f.y + 1, nc[1]); }
    if (AT) { c.x = AT[0] + pan[0]; c.z = AT[1] + pan[1]; } else { c.x += pan[0]; c.z += pan[1]; }
    cam.position.copy(c).addScaledVector(dir, 1200); cam.lookAt(c); cam.updateMatrixWorld();
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (const p of FR) { const v = p.clone().applyMatrix4(cam.matrixWorldInverse); a0 = Math.min(a0, v.x); a1 = Math.max(a1, v.x); b0 = Math.min(b0, v.y); b1 = Math.max(b1, v.y); }
    const top = 44, bot = bar.offsetHeight || 140, H = innerHeight, Wd = innerWidth, k = H / Math.max(1, H - top - bot);
    let w = (a1 - a0) * 1.04, h = (b1 - b0) * 1.04 * k; const asp = Wd / H; if (w / h > asp) h = w / asp; else w = h * asp;
    // 近くの視点：研究員（Sonnet 1.42 m）の画面の高さ = 1.42 × cos(仰角) × 画素/m ≥ 画面の高さ / 10 になる縮尺
    if (near) { const ppm = (H - top - bot) / 10 / (STD_H * Math.cos(pA)); h = H / ppm; w = h * asp; a0 = a1 = 0; b0 = b1 = 0; }
    const cx = near ? 0 : (a0 + a1) / 2, cy = (near ? 0 : (b0 + b1) / 2) - h * ((bot - top) / 2 / H); Object.assign(cam, { left: cx - w / 2, right: cx + w / 2, top: cy + h / 2, bottom: cy - h / 2 }); cam.updateProjectionMatrix(); labelDirty = true;
  }
  function placeLabels() {
    if (!labelDirty) return; labelDirty = false; cam.updateMatrixWorld();
    const W = innerWidth, H = innerHeight, used = [];
    lab.innerHTML = labels.map(l => { const v = l.p.clone().project(cam), x = (v.x + 1) / 2 * W, y = (1 - v.y) / 2 * H;
      if (x < 0 || x > W || y < 40 || y > H - 120 || used.some(([ux, uy]) => Math.abs(ux - x) < 70 && Math.abs(uy - y) < 14)) return ''; used.push([x, y]);
      return `<span style="position:absolute;left:${x}px;top:${y}px;transform:translate(-50%,-50%);background:#ffffffd9;padding:0 3px;border-radius:3px;white-space:nowrap;${l.big ? 'font-weight:600' : ''}">${l.t}</span>`; }).join('');
  }
  let first = true, lastT = 0, motFrame = 0;
  P.tick = (now = 0) => { if (first) { first = false; frame(); } placeLabels();
    const dt = Math.min(0.05, lastT ? now - lastT : 0.016); if (now) lastT = now;   // now は秒（concepts.html が clock.getElapsedTime() を渡す）。以前はミリ秒として 1000 で割っていたため、設備の動きが 1/1000 の速さになっていた
    for (const g of DYN) g.userData.tick(dt);
    LS?.tick(now || performance.now() / 1000);   // 回転灯・キネティックアート・かごの到着の明るさ（LIGHT:f12 LIGHT:m7）
    // 設備の動き。常時（calm）は毎フレーム、時々（cycle）は 2 フレームに 1 回、反応（react）は 4 フレームに 1 回進める
    const T = now || performance.now() / 1000; motFrame++;
    if (!LT && T - (P.occT || 0) > 1) { P.occT = T; const o = occupancy(); window.__occupancy = Object.fromEntries([...o].map(([i, v]) => [ZN[i].id, v.n])); }   // 照明の計画が無い表示でも、会議室の動きのために在室を数える
    if (LT && T - (LT.t || 0) > 1) { LT.t = T; lightsUpdate();
      // 照明計画の器具の点け消し（LIGHT:m1 LIGHT:m2 LIGHT:m3 LIGHT:m4 LIGHT:m5 LIGHT:m6）：在室・席の人・時刻（sky.js の昼の度合い）・会議・装置
      LS?.update({ lights: window.__lights, occupancy: window.__occupancy, anyone: Object.values(window.__lights || {}).some(v => v === 'on' || v === 'desk') || DOLLS.length > 0, day: window.__sky?.state?.day ?? (night ? 0 : 1), persons: globalThis.__life?.people?.length ? globalThis.__life.people.filter(p => !p.hidden) : DOLLS }); }   // 在室の点け消し：1 秒ごとに数え直し、変わったときだけ色を塗り直す
    for (const a of MOT.calm) a.f(T, dt);
    if (motFrame % 2 === 0) for (const a of MOT.cycle) a.f(T, dt * 2);
    if (motFrame % 4 === 0) for (const a of MOT.react) a.f(T, dt * 4);
  };   // concepts.html の枠決めの後に、下の操作の帯を避けて枠を決め直す

  // ---- 操作の帯（画面の下）。スマホは指 1 本で、階の丸いボタンを押すか、画面を上下にはらって階を変える
  const bar = document.createElement('div');
  bar.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:3;background:#fffffff0;border-top:1px solid #d5dbe2;padding:6px 8px calc(6px + env(safe-area-inset-bottom));font:13px system-ui,sans-serif;display:flex;flex-direction:column;gap:5px';
  document.body.appendChild(bar);
  const chip = (on, label, act, wide) => `<button data-a="${act}" style="min-width:${wide ? 64 : 44}px;min-height:40px;margin:0 3px 0 0;border-radius:20px;border:1px solid ${on ? '#1F4E79' : '#b9c3ce'};background:${on ? '#1F4E79' : '#fff'};color:${on ? '#fff' : '#1F4E79'};font:inherit">${label}</button>`;
  function ui() {
    const B = D.buildings.find(b => b.id === S.b), L = B.floors.map(f => f.level);
    bar.innerHTML = `<div style="overflow-x:auto;white-space:nowrap">${Object.entries(BNAME).map(([k, n]) => chip(k === S.b, n, 'b:' + k, 1)).join('')}</div>`
      + `<div style="overflow-x:auto;white-space:nowrap">${L.map(l => chip(l === S.floor, l === 0 ? 'B1' : l, 'f:' + l)).join('')}<span style="color:#667;margin-left:6px">階（指 1 本で押す。画面のドラッグで見る場所を動かす）</span></div>`
      + `<div style="overflow-x:auto;white-space:nowrap">${MODES.map(([k, n]) => chip(k === S.cut, n, 'c:' + k, 1)).join('')}<span style="display:inline-block;width:10px"></span>${chip(S.zoom === 'near', '近く', 'z:near', 1)}${chip(S.zoom === 'all', '全体', 'z:all', 1)}</div>`;
    const u = new URLSearchParams(location.search); u.set('plan', 'di'); u.set('b', S.b); u.set('floor', S.floor); u.set('cut', S.cut); u.set('zoom', S.zoom); history.replaceState(null, '', '?' + u);
  }
  bar.addEventListener('click', e => { const a = e.target.closest('button')?.dataset.a; if (!a) return; const [k, v] = a.split(':');
    if (k === 'b') Object.assign(S, { b: v }, def(v)); if (k === 'f') S.floor = +v; if (k === 'c') S.cut = v; if (k === 'z') S.zoom = v;
    pan = [0, 0]; draw(); frame(); });
  // 指 1 本（マウス）のドラッグで見る場所を水平に動かす。画面の 1 画素 = 視野の幅 / 画面の幅
  let drag = null; const el = renderer.domElement; el.style.touchAction = 'none';
  el.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', e => { if (!drag) return; const k = (cam.right - cam.left) / innerWidth, dx = (e.clientX - drag[0]) * k, dy = (e.clientY - drag[1]) * k / Math.sin(pA); drag = [e.clientX, e.clientY];
    // 画面の右 = (cos aA, 0, -sin aA)、画面の奥 = (-sin aA, 0, -cos aA)
    pan[0] -= dx * Math.cos(aA) + dy * Math.sin(aA); pan[1] -= -dx * Math.sin(aA) + dy * Math.cos(aA); frame(); });
  el.addEventListener('pointerup', () => { drag = null; });
  addEventListener('resize', () => { labelDirty = true; });

  draw();
  window.__di = { S, D, banks: BANKS, draw: () => draw(), bar, lab, frame: () => frame(), relabel: () => { labelDirty = true; }, gap: () => GAP, set: o => { Object.assign(S, o); pan = [0, 0]; draw(); frame(); } };
  return P;
}
