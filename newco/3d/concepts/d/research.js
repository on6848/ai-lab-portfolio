// D 案の研究棟（担当 research）：広場を囲む 3 つの円弧の棟と、円弧のあいだの地面（半径 38〜100 m）、研究所の正面玄関（site.js の ENTRANCE）
// 交流棟（inner）：広場へ段々に下がる断面。木のデッキの段、ガラスの 1 階、屋上庭園と半リングの橋の着く床
// 実験棟（middle）：白い羽板のリズム、外へ張り出す実験室のカプセル、のこぎり屋根の天窓。view=research-inside のとき北の部分を切断面にする
// 管制棟（outer）：角度で 6〜10 階に変わる波の屋根、二重のガラスの外皮、頂部の管制室の冠、データセンターの連絡橋の入口
// 正面玄関：楕円のガラスの吹き抜けのロビー、正面を包む片持ちの白い曲面の庇、前庭の水盤と銘板。正面は南東（固定の視点の正面）
// 入口は全て、固定の視点（南東から見る）に向く面（南・東・南東）に置く。研究員の利用位置は K.spot、歩ける道は K.path で登録する
import { Q, PLAZA, ARCS, CORE, arcPt, arcPoly, ellipse, STATION, SKY_WEST_END, RAIL, RAIL_Y } from './site.js';
import { MAT, AWNING, ZONE_LIGHT, WATER as WC, STAFF, K as KL } from './palette.js';
import { hqR } from './hq-radius.js';   // 本館の A 案（外周 r70.5 → r83.5）：本館の外の物は hqR で外へ 13 m 移す
const RV = hqR(77) + 2.2;   // 本館の外周の散歩道の中心の半径（r92.2）。軌道（hqR(77) = r90）の外。外壁 r83.5 と軌道のあいだは研究所前駅のホームの柱（r87.25）と連絡橋の柱（r86）が立つため通さない

const [IN, MID, OUT] = ARCS;
const PI = Math.PI, cx = PLAZA.x, cz = PLAZA.z;
const P = (r, a, y) => [cx + r * Math.cos(a), y, cz + r * Math.sin(a)];
const rad = (a, s = 1) => [s * Math.cos(a), 0, s * Math.sin(a)];
const tan = (a, s = 1) => [-s * Math.sin(a), 0, s * Math.cos(a)];
const ryT = a => -(a + PI / 2);            // 箱の幅（x 軸）を円弧の接線へ向ける角度
const face = (dx, dz) => Math.atan2(dx, dz); // 人の正面を (dx, dz) の向きへ向ける角度
const fy = y => (typeof y === 'function' ? y : () => y);
const sector = (r0, r1, a0, a1, n) => arcPoly(cx, cz, r0, r1, a0, a1, n || Math.max(4, Math.ceil((a1 - a0) * r1 / 5)));
const circ = (x, z, r, n = 16) => ellipse(x, z, r, r, n);
const F1 = Q + 0.15;   // 実験棟の 1 階の床

// 三角形を集めて 1 つの形にする。各面は外向きの向き o を渡し、向きが逆なら頂点の順を入れ替える
function mk(THREE) {
  const v = [];
  const tri = (A, B, C, o) => {
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0) v.push(...A, ...C, ...B); else v.push(...A, ...B, ...C);
  };
  return { tri, quad: (A, B, C, D, o) => { tri(A, B, C, o); tri(A, C, D, o); }, geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g; } };
}
// 円弧の立体（半径 r0〜r1、角 a0〜a1、高さ y0〜y1。y は数か角度の関数）。底面は見えないので作らない
function solid(K, B, r0, r1, a0, a1, y0, y1, col, seg = 4) {
  const b = fy(y0), t = fy(y1), n = Math.max(2, Math.ceil((a1 - a0) * r1 / seg)), m = mk(K.THREE);
  for (let i = 0; i < n; i++) {
    const a = a0 + (a1 - a0) * i / n, c = a0 + (a1 - a0) * (i + 1) / n, h = (a + c) / 2;
    m.quad(P(r0, a, t(a)), P(r1, a, t(a)), P(r1, c, t(c)), P(r0, c, t(c)), [0, 1, 0]);
    m.quad(P(r1, a, b(a)), P(r1, c, b(c)), P(r1, c, t(c)), P(r1, a, t(a)), rad(h));
    m.quad(P(r0, a, b(a)), P(r0, c, b(c)), P(r0, c, t(c)), P(r0, a, t(a)), rad(h, -1));
  }
  m.quad(P(r0, a0, b(a0)), P(r1, a0, b(a0)), P(r1, a0, t(a0)), P(r0, a0, t(a0)), tan(a0, -1));
  m.quad(P(r0, a1, b(a1)), P(r1, a1, b(a1)), P(r1, a1, t(a1)), P(r0, a1, t(a1)), tan(a1));
  B.add(m.geo(), col);
}
// 円弧の縦の面 1 枚（s = 1 で外向き、-1 で広場向き）
function wall(K, B, r, a0, a1, y0, y1, col, s = 1, seg = 4) {
  const b = fy(y0), t = fy(y1), n = Math.max(1, Math.ceil((a1 - a0) * r / seg)), m = mk(K.THREE);
  for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * i / n, c = a0 + (a1 - a0) * (i + 1) / n; m.quad(P(r, a, b(a)), P(r, c, b(c)), P(r, c, t(c)), P(r, a, t(a)), rad((a + c) / 2, s)); }
  B.add(m.geo(), col);
}
// 夜の窓の明かり：長さ 3.2 m ごとに 65 % を点け、続く区間を 1 枚にまとめる
function windows(K, r, a0, a1, y0, y1, s, ok = () => true) {
  if (!K.night) return;
  const n = Math.max(1, Math.round((a1 - a0) * r / 3.2)); let run = -1;
  for (let i = 0; i <= n; i++) {
    const a = a0 + (a1 - a0) * i / n, on = i < n && K.rand() < 0.65 && ok(a + (a1 - a0) / n / 2);
    if (on && run < 0) run = i;
    if (!on && run >= 0) { wall(K, K.L, r, a0 + (a1 - a0) * run / n, a, y0, y1, ZONE_LIGHT.research, s, 6); run = -1; }
  }
}
// 円弧の道の点：a0〜a1 を約 step ごとに分け、分かれ道の角 extra を必ず点に含める
function arcPts(r, a0, a1, y, extra = [], step = 0.1) {
  const s = Math.sign(a1 - a0) || 1, n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / step));
  const as = [...Array.from({ length: n + 1 }, (_, i) => a0 + (a1 - a0) * i / n), ...extra.filter(a => (a - a0) * s > 0.004 && (a1 - a) * s > 0.004)].sort((p, q) => (p - q) * s);
  return as.filter((a, i) => i === 0 || Math.abs(a - as[i - 1]) > 0.004).map(a => P(r, a, y));
}

export function build(K) {
  const { G, R, GC, L, THREE } = K, inside = K.view === 'research-inside' || K.view === 'labs';   // 研究室の中を見せる視点
  const small = (type, x, y, z, ry = 0) => { if (K.near(x, z)) K.prop(type, x, y, z, ry); };
  const at = (r, a) => arcPt(r, a);
  const seat = (x, y, z, rot, pose = 'stand') => ({ x, y, z, rot, pose });
  const sp = (r, a, y, rot, pose) => { const [x, z] = at(r, a); return seat(x, y, z, rot, pose); };
  const inward = a => face(-Math.cos(a), -Math.sin(a)), outward = a => face(Math.cos(a), Math.sin(a));
  // 利用位置を登録し、席の先頭 show 人に人形を置く（撮影の確認用。人形は登録した席にだけ置く）
  const use = (kind, seats, o = {}, show = seats.length, looks = []) => {
    K.spot(kind, seats, { access: { scope: 'all', dept: null, room: null }, ...o });   // access：入室できる範囲（3D の生活の約束。実際の権限とは別）
    seats.slice(0, show).forEach((s, i) => K.person(s.x, s.y + (s.pose === 'sit' ? 0.45 : 0), s.z, { pose: s.pose === 'sit' ? 'sit' : 'stand', ry: s.rot, ...(looks[i] || {}) }));
  };
  // 向き合う立ち話：各席を席の中心へ向ける
  const ring = seats => { const mx = seats.reduce((s, p) => s + p.x, 0) / seats.length, mz = seats.reduce((s, p) => s + p.z, 0) / seats.length; return seats.map(s => ({ ...s, rot: face(mx - s.x, mz - s.z) })); };
  const talk = (pts, y, o = {}, show = pts.length) => use('stand', ring(pts.map(([r, a]) => sp(r, a, y, 0))), { talk: 1.0, ...o }, show);
  // ベンチ（2 人掛け）と、その席に座る人
  const bench = (x, y, z, ry, n = 0) => { small('bench', x, y, z, ry); for (let i = 0; i < n; i++) { const lx = [-0.4, 0.4][i]; K.person(x + Math.cos(ry) * lx, y + 0.45, z - Math.sin(ry) * lx, { pose: 'sit', ry }); } };
  // 1 人で座る木の腰掛け（高さ 0.45 m）
  const stool = (x, y, z, w = 0.5) => { if (K.near(x, z)) K.box(G, x, z, w, w, y, y + 0.45, 0, MAT.wood); };
  const canopy = (r0, r1, a, w, y, B = G) => { const da = w / ((r0 + r1) / 2) / 2; solid(K, B, r0, r1, a - da, a + da, y, y + 0.35, MAT.white); solid(K, G, r0 + 0.2, r1 - 0.2, a - da + 0.01, a + da - 0.01, y - 0.06, y, MAT.wood); };
  // 円弧の面（半径 r、s = -1 で広場向き）のガラスの扉：白い枠・扉のガラス・サイン。夜は扉の中が光る
  const portal = (r, a, s, y = Q, w = 3.0) => {
    const ro = r + s * 0.3;
    if (K.near(...at(ro, a))) {
      for (const t of [-1, 1]) K.box(G, ...at(ro, a + t * (w / 2 + 0.2) / r), 0.4, 0.6, y, y + 2.8, ryT(a), MAT.white);
      K.box(G, ...at(ro + s * 1.2, a - (w / 2 + 1.4) / r), 0.9, 0.12, y, y + 2.2, ryT(a), MAT.white);   // 立てたサインの板
      K.box(G, ...at(ro + s * 1.16, a - (w / 2 + 1.4) / r), 0.6, 0.02, y + 1.5, y + 1.9, ryT(a), AWNING[5]);
    }
    K.box(G, ...at(ro, a), w + 0.8, 0.7, y + 2.8, y + 3.2, ryT(a), MAT.white);
    K.box(GC, ...at(r + s * 0.12, a), w, 0.1, y, y + 2.6, ryT(a), MAT.glassDeep);
    if (K.night) K.box(L, ...at(r + s * 0.06, a), w - 0.3, 0.04, y + 0.1, y + 2.4, ryT(a), ZONE_LIGHT.research);
  };
  // 入口の前の小さな広場（濃い縁の石畳の円）
  const apron = (x, z, r, y = Q) => { K.flat(G, circ(x, z, r + 0.4, 18), [], y + 0.09, MAT.pavingDark); if (K.near(x, z)) K.flat(G, circ(x, z, r, 18), [], y + 0.1, MAT.paving); };
  // 外から扉を通って中へ入る道（外の点 o、扉 d、中 i）
  const doorPath = (o, d, i) => { K.path([o, d], 'walk'); K.path([d, i], 'door'); };

  const J1 = [];   // 実験棟 1 階の廊下（半径 63）の分かれ道の角
  const JR = [];   // 中庭の散歩道（半径 55）の分かれ道の角
  const JV = [];   // 本館の外周の散歩道（半径 RV）の分かれ道の角
  const JO = [];   // 管制棟 1 階の廊下（半径 89）の分かれ道の角
  const innerJ = [];   // 交流棟の 2 段目のデッキ（半径 43.8）の分かれ道の角

  // 本館（hq.js、間取りの担当）の周りの外構：正面玄関の前庭・ロビー・受付・警備ロボ、軌道の谷、東の庭。研究棟 3 棟は本館にまとめたため消した（旧版は d/research-3wings.js）
  const eastPlaza = P(hqR(67), -0.55, Q);   // 本館の東の入口 hq-east（hq.js の SHELL.entrances と同じ式）
  // ======================================================================
  // 研究所の正面玄関（site.js の ENTRANCE）：実験棟の西の端に付くガラスの吹き抜けのロビー、片持ちの白い曲面の庇、前庭の水盤と銘板
  // 局所の座標：u は正面（南東）、v は横（北東）。ロビーの中心 EC、横の半径 8 m・奥行の半径 5.5 m の楕円
  // ======================================================================
  const s2 = Math.SQRT1_2, EC = [-48, -31], LA = 8, LB = 5.5;
  const E = (u, v) => [EC[0] + s2 * (u + v), EC[1] + s2 * (u - v)];
  const E3 = (u, v, y = Q) => { const [x, z] = E(u, v); return [x, y, z]; };
  const se = (u, v, y, rot, pose) => { const [x, z] = E(u, v); return seat(x, y, z, rot, pose); };
  const ell = (u, v, a, b, n = 24) => ellipse(...E(u, v), a, b, n, -PI / 4);
  const ROT_F = PI / 4, ROT_B = -3 * PI / 4, RY_V = PI / 4, RY_U = -PI / 4;   // 南東を向く・北西を向く・箱の幅を v・u へ向ける
  const fineE = K.near(EC[0], EC[1], 16);
  const showE = n => (fineE ? n : 0);
  {
    // ---- ロビー：楕円のガラスの筒（高さ 7.2 m の吹き抜け）、白い基壇と屋根の輪、天窓
    const nE = fineE ? 32 : 20;
    const lob = ell(0, 0, LA, LB, nE);
    const gaps = [E(LB, 0), [-42, -34], [-42.35, -36.65]]   /* 正面の扉・hq-main・本館の入口ホールへの扉（間取りの担当の点） */, atGap = (x, z) => gaps.some(([gx, gz]) => Math.hypot(x - gx, z - gz) < 1.6);
    K.flat(G, lob, [], Q + 0.02, MAT.paving);   /* 本館の床（Q）とほぼ同じ高さ */
    if (fineE) { const rg = ell(0, 0, LA + 0.15, LB + 0.15, nE); rg.forEach(([ax, az], i) => { const [bx, bz] = rg[(i + 1) % nE]; if (!atGap((ax + bx) / 2, (az + bz) / 2)) K.beam(G, ax, az, bx, bz, Q, Q + 0.3, 0.3, MAT.white); }); }   /* 白い基壇は扉と hq-main の口で切る */
    { const m = mk(THREE); for (let i = 0; i < nE; i++) { const [ax, az] = lob[i], [bx, bz] = lob[(i + 1) % nE], o = [(ax + bx) / 2 - EC[0], 0, (az + bz) / 2 - EC[1]]; if (atGap((ax + bx) / 2, (az + bz) / 2)) continue;   /* 正面の扉と本館の hq-main への口はガラスを切る */ m.quad([ax, Q + 0.3, az], [bx, Q + 0.3, bz], [bx, Q + 7.2, bz], [ax, Q + 7.2, az], o); } GC.add(m.geo(), MAT.glassPale); }
    K.slab(G, ell(0, 0, LA + 0.4, LB + 0.4, nE), [ell(0, 0, LA - 1.1, LB - 1.1, nE)], Q + 7.2, Q + 7.7, MAT.white);
    K.flat(GC, ell(0, 0, LA - 1.1, LB - 1.1, nE), [], Q + 7.6, MAT.glassPale);
    if (fineE) lob.forEach(([x, z], i) => { if (i % 2 === 0 && Math.abs(i - nE / 4) > 1.5 && !atGap(x, z)) K.box(G, x, z, 0.14, 0.14, Q + 0.3, Q + 7.2, 0, MAT.white); });   // 細い白い方立て（扉の前を除く）

    // ---- 片持ちの白い曲面の庇：ロビーの正面の半分を包む三日月形。根元 Q+5.6 から先端へ反り上がり、先端ほど薄い
    {
      const nT = fineE ? 30 : 16, nR = fineE ? 4 : 2, t0 = 0.3, t1 = PI + 0.35;   /* 本館側（th<0.3）は 2 階の扉の上に掛かるので切る */
      const ptAt = (th, rho) => {
        const c = Math.cos(th), s = Math.sin(th), nl = Math.hypot(c / LA, s / LB), nv = c / LA / nl, nu = s / LB / nl;
        const tau = Math.sin(PI * (th - t0) / (t1 - t0)) ** 0.5, w = (1.4 + 6.6 * Math.max(0, s) ** 1.2) * tau;
        const v = LA * c + nv * w * rho, u = LB * s + nu * w * rho, yT = Q + 5.6 + 1.0 * rho ** 1.6 * (w / 8), th2 = 0.75 - 0.5 * rho;
        return { u, v, yT, yB: yT - th2, nv, nu };
      };
      const m = mk(THREE), ml = K.night && fineE ? mk(THREE) : null;
      for (let i = 0; i < nT; i++) for (let j = 0; j < nR; j++) {
        const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => ptAt(t0 + (t1 - t0) * a / nT, b / nR));
        m.quad(...q.map(p => E3(p.u, p.v, p.yT)), [0, 1, 0]); m.quad(...q.map(p => E3(p.u, p.v, p.yB)), [0, -1, 0]);
        if (ml && j > 0 && j < Math.max(2, nR - 1)) ml.quad(...q.map(p => E3(p.u, p.v, p.yB - 0.03)), [0, -1, 0]);   // 下面の間接照明の帯
        if (j === nR - 1) { const [p, r2] = [q[3], q[2]], o = [s2 * (p.nu + p.nv), 0, s2 * (p.nu - p.nv)]; m.quad(E3(p.u, p.v, p.yB), E3(r2.u, r2.v, r2.yB), E3(r2.u, r2.v, r2.yT), E3(p.u, p.v, p.yT), o); }
      }
      G.add(m.geo(), MAT.white); if (ml) L.add(ml.geo(), KL.k4000);
      // 庇の下面の光が縁の外の床へこぼれる：縁に沿う光のたまり（大きさと強さを不ぞろいにする）
      if (K.night) for (const [th, r, k, c] of [[0.45, 2.6, 0.34, KL.k3500], [1.15, 4.2, 0.46, KL.k4000], [1.7, 3.4, 0.4, KL.k4000], [2.4, 3.9, 0.34, KL.k3500]]) { const p = ptAt(th, 1); K.pool(...E3(p.u + p.nu * 0.4, p.v + p.nv * 0.4, Q + 0.09), r, c, k); }
    }

    // ---- 正面の扉：白い枠とガラスの扉（ロビーの正面の中央）
    if (fineE) for (const t of [-1, 1]) K.box(G, ...E(LB + 0.1, t * 1.7), 0.35, 0.5, Q, Q + 3.1, RY_V, MAT.white);
    K.box(G, ...E(LB + 0.1, 0), 3.8, 0.6, Q + 3.1, Q + 3.5, RY_V, MAT.white);
    for (const t of [-1, 1]) K.box(GC, ...E(LB + 0.05, t * 1.35), 0.7, 0.1, Q, Q + 2.9, RY_V, MAT.glassDeep);   // 自動扉は左右へ開いた形（中央 2.0 m を通れる）

    // ---- 前庭：石畳の楕円、水盤（石の縁と浅い水）、研究所の名前の低い石の銘板、駅の階段からの道、水辺への道
    K.flat(G, ell(9, -2.5, 11, 7, 28), [], Q + 0.07, MAT.paving);
    K.flat(G, ell(10.5, -1, 5.4, 2.9, 24), [], Q + 0.08, MAT.pavingDark);
    if (fineE) K.slab(G, ell(10.5, -1, 4.6, 2.1, 24), [ell(10.5, -1, 4.1, 1.6, 24)], Q, Q + 0.45, MAT.stone); else K.flat(G, ell(10.5, -1, 4.6, 2.1, 16), [], Q + 0.3, MAT.stone);
    K.flat(G, ell(10.5, -1, 4.1, 1.6, fineE ? 24 : 16), [], Q + 0.36, WC.mid);
    K.box(G, ...E(10.5, -8), 4.2, 0.7, Q, Q + 0.8, RY_V, MAT.stone); K.box(G, ...E(10.5, -8), 4.4, 0.8, Q + 0.8, Q + 0.9, RY_V, MAT.concrete);
    if (fineE) for (let i = 0; i < 7; i++) K.box(G, ...E(10.87, -9.5 + i * 0.5), 0.3, 0.04, Q + 0.3, Q + 0.62, RY_V, MAT.metalDark);   // 銘板の文字（金属の切り文字）

    // ---- ロビーの中：受付のカウンター、背の白い壁と木の板、待合いのベンチ、植木鉢
    if (fineE) {
      K.box(G, ...E(-1.4, 0), 3.8, 0.7, Q + 0.02, Q + 1.0, RY_V, MAT.white); K.box(G, ...E(-1.4, 0), 4.0, 0.8, Q + 1.0, Q + 1.08, RY_V, MAT.wood);
      K.box(G, ...E(-3.6, 0), 6.5, 0.3, Q + 0.06, Q + 4.2, RY_V, MAT.white); K.box(G, ...E(-3.43, 0), 4.6, 0.04, Q + 1.2, Q + 3.6, RY_V, MAT.wood);
      for (let i = 0; i < 4; i++) K.box(G, ...E(-3.4, -0.9 + i * 0.6), 0.36, 0.04, Q + 2.5, Q + 2.95, RY_V, MAT.metal);   // 研究所の名前の切り文字
      K.box(G, ...E(0.4, -5.25), 3.0, 0.6, Q + 0.06, Q + 0.4, RY_U, MAT.white); K.box(G, ...E(0.4, -5.25), 3.0, 0.6, Q + 0.4, Q + 0.45, RY_U, MAT.wood);
      for (const t of [-1, 1]) K.prop('planter', ...E3(4.0, t * 4.6), 0);
      // 新人の道の前庭の足元灯（不ぞろいの間隔）
      for (const [u, v] of [[4.5, -9.5], [6.2, -6.6], [12.3, -10.2]]) K.prop('bollard', ...E3(u, v), 0);
    }
    // 駅の階段の下からの道（石畳の帯）と、水辺の遊歩道への道
    const st = stationStairs();
    K.beam(G, st.east.bot[0], st.east.bot[2], ...E(6, -8), Q + 0.05, Q + 0.1, 3.2, MAT.paving);
    const PROM = [-58.3, Q, 4.8];
    K.beam(G, ...E(9, -11.5), PROM[0], PROM[2], Q + 0.04, Q + 0.08, 2.4, MAT.paving);
    // 植栽：前庭の西の花木、ロビーの裏の細長い木
    K.tree(...E3(10, -12.5), 0.8, 'blossom'); K.tree(...E3(-6, -9), 0.9, 'tall');

    // ---- 利用位置
    // 受付：中の人（人事・清掃ロボ・警備ロボのみ）の位置と、来訪者が立つ位置
    use('reception', [se(-2.4, -1.2, Q, ROT_F), se(-2.4, 1.2, Q, ROT_F)], { id: 'entrance-reception-staff', gaze: [...E3(-0.2, 0, Q + 1.4)], talk: 1.6, access: { scope: 'dept', dept: 'hr', room: 'research-lobby' } }, showE(1), [{ shirt: STAFF.hr }]);
    use('reception', [se(-0.4, -1.2, Q, ROT_B), se(-0.4, 1.2, Q, ROT_B)], { id: 'entrance-reception-visitor', gaze: [...E3(-2.4, 0, Q + 1.4)], talk: 1.6, access: { scope: 'visitor', dept: null, room: 'research-lobby' } }, showE(1));
    // 警備ロボの立つ位置：扉の両脇、庇の下
    use('stand', [se(6.7, -3.0, Q, ROT_F)], { id: 'entrance-guard-1', gaze: [...E3(11, -1, Q + 1)], access: { scope: 'personal', dept: 'security', room: 'research-entrance' } }, 0);
    use('stand', [se(6.7, 3.0, Q, ROT_F)], { id: 'entrance-guard-2', gaze: [...E3(11, -1, Q + 1)], access: { scope: 'personal', dept: 'security', room: 'research-entrance' } }, 0);
    // 待ち合わせ：銘板の前（駅から来る人を待つ）
    use('meet', [se(11.7, -7.0, Q, -PI / 4), se(11.75, -8.1, Q, -PI / 4 + 0.6), se(11.4, -9.3, Q, ROT_F + 0.3)], { id: 'entrance-meet', talk: 1.1 }, showE(2));
    // 水盤の前の 4 人掛けのベンチ（石の台に木の座面）。ロビーと水盤を向く
    if (fineE) { K.box(G, ...E(13.55, -1.5), 4.2, 0.55, Q, Q + 0.4, RY_V, MAT.stone); K.box(G, ...E(13.55, -1.5), 4.2, 0.55, Q + 0.4, Q + 0.45, RY_V, MAT.wood); }
    use('bench', [-3.0, -2.0, -1.0, 0.0].map(v => se(13.4, v, Q, ROT_B, 'sit')), { id: 'entrance-pool-bench', gaze: [...E3(0, 0, Q + 3)], talk: 0.9 }, showE(2));
    // ロビーの待合いのベンチ（3 人）
    use('bench', [-0.6, 0.4, 1.4].map(u => se(u, -4.95, Q, 3 * PI / 4, 'sit')), { id: 'entrance-lobby-bench', gaze: [...E3(-1, 0, Q + 1.2)], talk: 0.9, access: { scope: 'visitor', dept: null, room: 'research-lobby' } }, showE(1));
    // 前庭の分かれ道（駅・水辺・中庭・玄関の道が合う点）の溜まり
    use('stand', ring([se(7.6, -4.6, Q, 0), se(8.3, -3.8, Q, 0)]), { id: 'entrance-crossing', talk: 1.0 }, showE(2));

    // ---- 道：駅の階段の下と西の空中回廊の着地点から、前庭・玄関の扉・ロビー・受付・実験棟の 1 階の廊下まで
    const SWL = [SKY_WEST_END[0], STATION.floorY, SKY_WEST_END[1]], A1 = [-52, Q, -22.5], HUB = E3(7, -3.5), DOOR_O = E3(6.6, 0), DOOR_I = E3(4.4, 0);
    K.path([SWL, st.east.top], 'walk'); K.beam(G, SWL[0], SWL[2], st.east.top[0], st.east.top[2], SWL[1] - 0.3, SWL[1], 3.0, MAT.plank);   // 回廊の端から駅の階段の上の端への床   // 駅の階段そのものの道は plan-d.js が登録する
    K.path([st.east.bot, A1, HUB, DOOR_O]);
    K.path([st.west.bot, [-63.5, Q, -25.5], A1]);
    K.path([DOOR_O, DOOR_I], 'door');
    K.path([DOOR_I, E3(1.8, 0), E3(0.35, 0), E3(0.8, 4.4), E3(0.3, 6.6)]);                       // ロビー：扉→受付の前→実験棟への出入口
    // ロビーから本館の hq-main (-42, Q, -34) への道は、本館の中の道（interior-spots.js）が持つ
    K.path([E3(1.8, 0), E3(0.6, -3.9)]);                                                          // 待合いのベンチへ
    K.path([HUB, E3(7, -5.4), E3(7, -7), E3(9, -11.5), PROM]);   // 水盤の縁を避けて回る                                                            // 水辺の遊歩道へ
    K.path([E3(9, -11.5), E3(11.7, -10.8), E3(11.7, -6.2)]);   /* 銘板の南の端を回る */ K.path([DOOR_O, E3(7.5, 4.5), E3(13.5, 4.5), E3(12.6, 2.4)]);   // 水盤の縁を避ける                               // 待ち合わせの位置・水盤のベンチへ
    K.path([P(RV, -2.6, Q), [-73, Q, -50]]); K.beam(G, ...at(RV, -2.6), -73, -50, Q + 0.06, Q + 0.09, 1.6, MAT.paving);   // 外周の散歩道の西の端から、運河の東岸の庭の小道（canal-shops.js の path[3]）へ。前庭へは庭の小道と駅の西の階段の下を通る
    JV.push(-2.6);
    // 新人：駅の階段の下から受付へ歩く研究員
    if (fineE) { K.person(...st.east.bot, { pose: 'walk', path: [st.east.bot, A1, HUB, DOOR_O, DOOR_I, E3(1.8, 0), E3(0.35, -0.9)], speed: 1.0 }); K.person(...SWL, { pose: 'walk', path: [SWL, st.east.top, st.east.bot, A1, HUB, E3(11.7, -6.2)], speed: 1.1, phase: 0.5 }); }

    // ---- 夜：庇の下面の間接照明（上で作った帯）と庇の下の床の光、ロビーの温白色〜白の光、水盤の水中の光、銘板を照らす光
    if (K.night) {
      for (const [u, v, r, k, c] of [[11.6, -7.6, 3.0, 0.38, KL.k3500], [7.0, -1.0, 2.2, 0.5, KL.k4000]]) K.pool(...E3(u, v, Q + 0.09), r, c, k);
      K.pool(...E3(0.6, -1.6, Q + 0.06), 5.6, KL.k4000, 0.55); K.pool(...E3(-1.2, 0.6, Q + 0.06), 2.6, KL.k5000, 0.5); K.pool(...E3(1.2, 4.6, Q + 0.06), 2.0, KL.k3500, 0.35);
      K.wash(...E3(-3.4, 0), 6.0, 4.0, RY_V, KL.k3500, 0.32);
      K.pool(...E3(10.5, -1, Q + 0.37), 4.2, ZONE_LIGHT.researchAccent, 0.32); if (fineE) for (const [u, v, r] of [[10.1, -3.3, 1.3], [11.1, 1.2, 1.0], [10.6, 2.4, 0.8], [9.9, -0.2, 0.7]]) K.pool(...E3(u, v, Q + 0.38), r, ZONE_LIGHT.researchAccent, 0.5);
      K.wash(...E3(10.9, -8), 4.2, 0.9, RY_V, KL.k3500, 0.35);
      if (fineE) for (const [u, v, r, k] of [[4.5, -9.5, 1.4, 0.45], [6.2, -6.6, 1.0, 0.5], [12.3, -10.2, 1.8, 0.35]]) K.pool(...E3(u, v, Q + 0.09), r, ZONE_LIGHT.footlight, k);
    }
  }
  // 駅の両側の階段（統括の plan-d.js の作り方と同じ計算）：上の端と下の端
  function stationStairs() {
    const rail = new THREE.CatmullRomCurve3(RAIL.map(([x, z]) => new THREE.Vector3(x, RAIL_Y, z)), true, 'centripetal');
    let u = 0, bd = 1e9; for (let i = 0; i <= 400; i++) { const p = rail.getPointAt(i / 400), d = (p.x - STATION.x) ** 2 + (p.z - STATION.z) ** 2; if (d < bd) { bd = d; u = i / 400; } }
    const t = rail.getTangentAt(u), f = STATION.floorY, nx = -t.z, nz = t.x, out = {};
    for (const s of [-1, 1]) {
      const ax = STATION.x + nx * s * (STATION.w / 2), az = STATION.z + nz * s * (STATION.w / 2), bx = ax + nx * s * 0.01 + t.x * 15, bz = az + nz * s * 0.01 + t.z * 15;
      out[s * nx > 0 ? 'east' : 'west'] = { top: [ax + nx * s * 1.6 + t.x * 2, f, az + nz * s * 1.6 + t.z * 2], bot: [bx + nx * s * 1.6 + t.x * 1.2, Q, bz + nz * s * 1.6 + t.z * 1.2] };   // 最後の段の 1.2 m 先
    }
    return out;
  }

  // 本館の外周の草地（外壁 r83.5 の外〜r95.6。旧の谷と旧管制棟の跡）：モノレール（軌道 r90）の下。高さのある物を置かず、草地と平らな散歩道のみ
  K.flat(G, sector(hqR(70.6), 95.6, MID.a0, MID.a1), [], Q + 0.05, MAT.meadow);
  const VE = MID.a1 - 0.15;   // 散歩道の東の端の角（-0.70）。その東は軌道が円弧を離れて東へ向かい、橋脚（r91.1、角 -0.62）が立つ
  K.flat(G, sector(RV - 0.8, RV + 0.8, MID.a0 + 0.02, VE), [], Q + 0.08, MAT.paving);
  if (K.night) for (let a = MID.a0 + 0.1; a < VE; a += 0.14 + K.rand() * 0.18) { const [x, z] = at(RV - 0.6 + K.rand() * 1.4, a); K.pool(x, Q + 0.09, z, 1.5 + K.rand() * 1.3, ZONE_LIGHT.footlight, 0.2 + K.rand() * 0.2); }
  // 一人の場所：外周の草地の木の腰掛け（散歩道の外、外の木の列を向く）
  { const a = -2.3, [x, z] = at(RV + 1.8, a); stool(x, Q, z); use('solo', [seat(x, Q, z, outward(a), 'sit')], { id: 'research-valley-solo', gaze: [...P(hqR(84), a, Q + 6)] }, 1); }
  K.path(arcPts(RV, MID.a0 + 0.02, VE, Q, JV));
  // 外周（半径 94〜100）：芝・木の列
  K.flat(G, sector(95.6, 99.6, OUT.a0, OUT.a1 - 0.12), [], Q + 0.05, MAT.lawn);
  for (let a = OUT.a0 + 0.04; a < OUT.a1 - 0.14; a += 0.06) { const [x, z] = at(98.2, a); K.tree(x, Q, z, 0.9, 'tall'); }
  // 円弧の西の端（玄関の前庭のまわり）と東の端の庭（芝・花木・寄り道の小道・一人の腰掛け）
  K.flat(G, sector(49.6, 80, -2.9, IN.a0 + 0.001), [], Q + 0.05, MAT.meadow);
  K.flat(G, sector(60, 92, MID.a1, -0.38), [], Q + 0.05, MAT.meadow);
  for (const [r, a] of [[64, -0.48], [84, -0.42] /* 旧 [74, -0.5] は本館の東の入口（r75.3）の前に当たるため移した */, [80, -0.44], [70, -0.43]]) { const [x, z] = at(r, a); K.tree(x, Q, z, 0.9, r % 4 ? 'blossom' : 'round'); }
  { const [x, z] = at(60, -0.46); bench(x, Q, z, ryT(-0.46)); }
  {
    // 寄り道の小道：中庭の東の端から、花木の下を曲がりながら管制棟の東の広場へ
    const meander = [P(55, -0.45, Q), P(60.5, -0.4, Q), P(66, -0.47, Q), P(71, -0.41, Q), P(77, -0.47, Q), P(hqR(67) + 0.6, -0.5, Q), eastPlaza]   /* 本館の東の角を回って hq-east へ */;
    for (let i = 1; i < meander.length; i++) K.beam(G, meander[i - 1][0], meander[i - 1][2], meander[i][0], meander[i][2], Q + 0.06, Q + 0.09, 1.4, MAT.paving);
    K.path(meander);
    { const link = [P(RV, VE, Q), P(87, -0.62, Q), P(86.5, -0.5, Q), P(77, -0.47, Q)];   // 外周の散歩道の東の端から、軌道の下をくぐり、本館の東の角（r83.5、角 -0.55）を回って寄り道の小道へ
      for (let i = 1; i < link.length; i++) K.beam(G, link[i - 1][0], link[i - 1][2], link[i][0], link[i][2], Q + 0.06, Q + 0.09, 1.4, MAT.paving); K.path(link); }
    const [x, z] = at(68.4, -0.395); stool(x, Q, z); use('solo', [seat(x, Q, z, face(1, -0.2), 'sit')], { id: 'research-garden-solo', gaze: [116, 8, -78] }, 1);
    if (K.night) for (const [r, a, rr, k] of [[60.5, -0.4, 1.6, 0.3], [71, -0.41, 2.2, 0.22], [87, -0.6, 1.3, 0.35]]) { const [px, pz] = at(r, a); K.pool(px, Q + 0.09, pz, rr, ZONE_LIGHT.footlight, k); }
  }
}
