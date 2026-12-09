// D 案のモノレール（非公開）。代表の指示 2026-12-08：別の都市から来て、この都市を通り、別の都市へ出ていく通過の線区。車両は 1 両ずつ軌道に載せる
// plan-d.js が buildMonorail(K, scene, { night, S }) を 1 回呼ぶ。戻り値 { tick(t), stations }。形は自分の束（Batch）に入れ、mesh.userData.monorail = true を付ける（tools/check_monorail.mjs が交差の検査から除く）
// 線区（南 → 東）：南の敷地の端（-42, 114）→ 丘の町駅（-42, 96.5）→ 湖の南西の岸と西の運河の西岸の上 → 運河口の棟（-70, -12）の西 → 研究所前駅（本館の外周の外、軌道の半径 90 m の内側のホーム）→ 本館の北の円弧（半径 90 m。旧の管制棟の跡地の草地）→ データセンターの池の南 → 東の敷地の端（167, -49.5）
// 軌道：丘の町駅から南は複線（軌道の中心の間隔 4.2 m）、丘の町駅の北西の分岐（湖の南西の岸の上、長さ 30 m）から東は単線。上り（南 → 東）と下り（東 → 南）は丘の町駅で行き違う。左側通行
// 置き値（出典なし。見た目で決めた値）：最高速度 14 m/s、加減速 1.0 m/s²、停車 25 秒、2 編成、橋脚の間隔 18 m、曲線半径の下限 28 m（運河口の棟の南西の曲線が 30 m。旧の環状線は同じ場所で 12 m）、勾配の上限 6 %、敷地の外の延長 約 60 m
// 自己検査：node lab/concepts/d/monorail.js（経路・駅・勾配・曲線半径・時刻表・車両の載り方。tools/monorail-obstacles.json があれば建物・木・橋との交差も数える。表は node tools/check_monorail.mjs が作る）
import { K as KL, NIGHT, AD } from './palette.js';

// ================= three に依存しない部分
// site.js は three を読むので node から読めない。Q・広場の中心・軌道の高さ・駅の棟は site.js と同じ値をここに持ち、buildMonorail が一致を確かめる
const Q = 1.6, PZ = [10, -4];
export const RAIL_Y = Q + 8.9;                                      // 軌道の上面（全線で同じ高さ。勾配 0 %）
const arcPt = (r, a) => [PZ[0] + r * Math.cos(a), PZ[1] + r * Math.sin(a)];
// ★ 研究所前駅の位置を決める 1 か所の定数（本館の作り直し A 案：design/CONCEPT-depth-corridor.md）。本館の担当はここだけを変える
//   a：連絡口の角（広場の中心から見た角。hq.js の入口 hq-monorail）、rDoor：連絡口のある本館の外周の半径、rRail：軌道の円弧の半径
//   ホーム（rRail-4〜rRail-1.5 = 86〜88.5 m）・屋根・斜路（rDoor+1.3）・駅名の表示・軌道の円弧・前後の曲線は全て LAB から決まる。連絡口の床は Q+8（本館 3 階）
export const LAB = { a: -2.574, rDoor: 83.5, rRail: 90 };
LAB.stopX = PZ[0] + LAB.rRail * Math.cos(LAB.a); LAB.stopZ = PZ[1] + LAB.rRail * Math.sin(LAB.a);   // 停止位置（軌道の上）
const LAB_A = LAB.a, RH = LAB.rDoor, RR = LAB.rRail;
const ARC = { a0: -2.88, a1: -0.70 };                                // 軌道が半径 rRail の円弧に乗る角の範囲（西の端・東の端）
const HALL = { x: -70, z: -12, len: 28, w: 11, t: [0.4278, -0.9039] };   // 研究所前駅の運河口（旧の駅の棟。site.js の STATION）。t は棟の軸の向き（旧の環状線の接線。research.js の階段の道と合わせるため変えない）
const S2 = { x: -42, z: 96.5, len: 28, name: '丘の町', en: 'Oka-no-machi' };   // 新しい駅：段々の住宅街（丘）の東のふもと、湖の南岸の公園
const EDGE = { southZ: 114, eastX: 166.5 };                          // 軌道が敷地の端を横切る位置（自己検査が SITE と照らす）
const FADE = { gap: 8, len: 45 };                                    // 敷地の端の 8 m 先から 45 m で霞んで消える
const W2 = 2.1, VMAX = 14, ACC = 1.0, DWELL = 25, PITCH = 7.6, BOGIE = 2.4, CAR = 7.0, NOSE = 1.2, HALF = PITCH + CAR / 2 + NOSE;   // HALF：編成の中心から先頭まで 12.3 m
const PIER_GAP = 18, PIER_SHIFT = { 82: 4, 100: 2.5, 172: -4 };   // 木と地上の道を避ける                                // 橋脚をずらす量（m）。キーはずらす前の位置（軌道の中心線の距離）

// 軌道の中心線の制御点（南 → 東）。南の直線 → 半径 32 m の曲線 → 北西への直線（湖の南西の岸と西の運河の西岸の上）→ 半径 30 m の曲線 → 運河口の棟の西を通る直線（円弧の西の端の接線）→ 本館の北の円弧 → 半径 35 m の曲線 → 東の直線
// 折れ線の角 V を、入る向き a・出る向き b に接する半径 R の円弧（n 分割）にする
function fillet(V, a, b, R, n) {
  const sg = Math.sign(a[0] * b[1] - a[1] * b[0]), th = Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1])), tl = R * Math.tan(th / 2), s = [V[0] - a[0] * tl, V[1] - a[1] * tl], c = [s[0] - sg * a[1] * R, s[1] + sg * a[0] * R];
  return Array.from({ length: n + 1 }, (_, i) => { const w = sg * th * i / n, rx = s[0] - c[0], rz = s[1] - c[1]; return [c[0] + rx * Math.cos(w) - rz * Math.sin(w), c[1] + rx * Math.sin(w) + rz * Math.cos(w)]; });
}
const CTRL = (() => {
  const tan = a => [-Math.sin(a), Math.cos(a)], add = (p, d, k) => [p[0] + d[0] * k, p[1] + d[1] * k], ang = (a, b) => Math.acos(a[0] * b[0] + a[1] * b[1]);
  const As = arcPt(RR, ARC.a0), dH = tan(ARC.a0), Ae = arcPt(RR, ARC.a1), dE = tan(ARC.a1);
  const b = -48 * Math.PI / 180, dN = [0, -1], dM = [Math.sin(b), -Math.cos(b)], dX = [1, 0];                    // 北、北西（北から西へ 48°）、東
  const R2 = 30, V2 = add(As, dH, -(28 + R2 * Math.tan(ang(dM, dH) / 2))), V1 = [S2.x, V2[1] - dM[1] * (V2[0] - S2.x) / dM[0]];   // 半径 30 m の曲線は円弧の西の端の 28 m 手前（運河口の棟の南西の角を過ぎた所）で終わる
  const R3 = 35, V3 = add(Ae, dE, R3 * Math.tan(ang(dE, dX) / 2));
  const c1 = fillet(V1, dN, dM, 32, 6), c2 = fillet(V2, dM, dH, R2, 8), c3 = fillet(V3, dE, dX, R3, 8);
  const n = Math.ceil((ARC.a1 - ARC.a0) / 0.18), zE = V3[1];
  const lead = (c, a, b2) => [add(c[0], a, -5), ...c, add(c.at(-1), b2, 5)];   // 曲線の前後 5 m に直線の上の点を置き、直線の区間のふくらみを抑える
  return [[-42, 176], [-42, 150], [-42, 125], [-42, 104], ...lead(c1, dN, dM), ...lead(c2, dM, dH), add(As, dH, -14),
    ...Array.from({ length: n + 1 }, (_, i) => arcPt(RR, ARC.a0 + (ARC.a1 - ARC.a0) * i / n)), ...c3.slice(1), add(c3.at(-1), dX, 5),
    [c3.at(-1)[0] + 20, zE], [140, zE], [166, zE], [196, zE], [226, zE]];
})();

// 向心 Catmull-Rom（three の CatmullRomCurve3 'centripetal' と同じ式）で 0.5 m おきの点列にする
function spline(P, step = 0.5) {
  const pt = i => i < 0 ? [2 * P[0][0] - P[1][0], 2 * P[0][1] - P[1][1]] : i >= P.length ? [2 * P.at(-1)[0] - P.at(-2)[0], 2 * P.at(-1)[1] - P.at(-2)[1]] : P[i];
  const raw = [];
  for (let i = 0; i < P.length - 1; i++) {
    const p = [pt(i - 1), pt(i), pt(i + 1), pt(i + 2)], d = k => Math.pow((p[k + 1][0] - p[k][0]) ** 2 + (p[k + 1][1] - p[k][1]) ** 2, 0.25) || 1, d0 = d(0), d1 = d(1), d2 = d(2);
    const co = [0, 1].map(a => { const [x0, x1, x2, x3] = p.map(v => v[a]), t1 = ((x1 - x0) / d0 - (x2 - x0) / (d0 + d1) + (x2 - x1) / d1) * d1, t2 = ((x2 - x1) / d1 - (x3 - x1) / (d1 + d2) + (x3 - x2) / d2) * d1; return [x1, t1, -3 * x1 + 3 * x2 - 2 * t1 - t2, 2 * x1 - 2 * x2 + t1 + t2]; });
    for (let j = 0; j < 64; j++) { const t = j / 64; raw.push(co.map(c => c[0] + c[1] * t + c[2] * t * t + c[3] * t * t * t)); }
  }
  raw.push(P.at(-1));
  const out = [raw[0]]; let need = step;
  for (let i = 1; i < raw.length; i++) { let a = raw[i - 1]; const b = raw[i]; let L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (L >= need) { const k = need / L; a = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; out.push(a); L -= need; need = step; } need -= L; }
  return out;
}
const CL = spline(CTRL), STEP = 0.5, N = CL.length;
const tanAt = i => { const a = CL[Math.max(0, i - 1)], b = CL[Math.min(N - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
const nearI = (x, z) => { let bi = 0, bd = 1e9; CL.forEach((p, i) => { const d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < bd) { bd = d; bi = i; } }); return bi; };
const yAt = () => RAIL_Y;   // ponytail: 全線で同じ高さ。勾配を付けるときは中心線の距離の関数にする（車両の向き・梁・検査は高さの変化に対応済み）
const iS2 = nearI(S2.x, S2.z), iLab = nearI(...arcPt(RR, LAB_A)), iHall = nearI(HALL.x, HALL.z);
const iT0 = iS2 + 48 / STEP, iT1 = iT0 + 30 / STEP;                  // 分岐：丘の町駅の中心の 48 m 先（半径 32 m の曲線を抜けた直線）から 30 m で 2 本が 1 本になる
const off = i => { const u = Math.min(1, Math.max(0, (i - iT0) / (iT1 - iT0))); return W2 * (1 - u * u * (3 - 2 * u)); };
// 軌道：side +1 = 上り（進む向きの左 = 丘の町駅では西側）、-1 = 下り。pts は進む向きの順の [x, y, z]、s は始点からの距離
function track(side) {
  const pts = CL.map(([x, z], i) => { const [tx, tz] = tanAt(i), o = off(i) * side; return [x + tz * o, yAt(i), z - tx * o]; });
  if (side < 0) pts.reverse();
  const s = [0]; for (let i = 1; i < N; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]));
  const ix = i => side < 0 ? N - 1 - i : i;
  return { side, pts, s, L: s[N - 1], sOf: i => s[ix(i)], stops: (side > 0 ? [iS2, iLab] : [iLab, iS2]).map(i => s[ix(i)]) };
}
export const TRACKS = [track(1), track(-1)];
// 軌道の上の距離 s の点（端の外は端の向きへまっすぐ延ばす）
export function at(T, s) {
  let lo = 0, hi = N - 1; if (s <= 0) hi = 1; else if (s >= T.L) lo = N - 2; else { while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T.s[m] <= s) lo = m; else hi = m; } }
  const a = T.pts[lo], b = T.pts[lo + 1], k = (s - T.s[lo]) / (T.s[lo + 1] - T.s[lo]); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

// ---- 運行。編成の中心の位置 σ（軌道の上の距離）を時刻から決める。加速・一定の速さ・減速の 3 段
function leg(d, v0, v1) {
  const vp = Math.min(VMAX, Math.sqrt(ACC * d + (v0 * v0 + v1 * v1) / 2)), t1 = (vp - v0) / ACC, d1 = (vp * vp - v0 * v0) / (2 * ACC), t3 = (vp - v1) / ACC, d3 = (vp * vp - v1 * v1) / (2 * ACC), t2 = (d - d1 - d3) / vp, T = t1 + t2 + t3;
  return { T, pos: t => t < t1 ? v0 * t + ACC * t * t / 2 : t < t1 + t2 ? d1 + vp * (t - t1) : d - v1 * (T - t) - ACC * (T - t) ** 2 / 2 };
}
function makeRun(T) {
  const b = [-HALF, ...T.stops, T.L + HALF], ev = []; let t = 0;
  b.slice(1).forEach((e, k) => { const d = e - b[k], first = k === 0, last = k === b.length - 2, vEdge = Math.min(VMAX, Math.sqrt(2 * ACC * d));
    const g = leg(d, first ? vEdge : 0, last ? vEdge : 0); ev.push({ t0: t, T: g.T, f: u => b[k] + g.pos(u) }); t += g.T;
    if (!last) { ev.push({ t0: t, T: DWELL, f: () => e, stop: k }); t += DWELL; } });
  const pos = u => { const e = ev.find(e => u < e.t0 + e.T) || ev.at(-1); return e.f(Math.min(u - e.t0, e.T)); };
  const timeAt = sg => { let lo = 0, hi = t; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (pos(m) < sg) lo = m; else hi = m; } return hi; };
  return { T: t, ev, pos, timeAt, stopAt: u => ev.find(e => u >= e.t0 && u < e.t0 + e.T)?.stop };
}
// 時刻表：上りは周期 H ごとに南から入る。下りは「上りが丘の町駅を出る 10 秒前に丘の町駅へ着く」時刻に東から入る（単線の区間は 1 編成ずつ）
export const TIME = (() => {
  const [U, D] = TRACKS, rU = makeRun(U), rD = makeRun(D);
  const uDep = rU.ev[1].t0 + DWELL, dArr = rD.ev[3].t0, phi = uDep - 10 - dArr;
  const uIn = rU.timeAt(U.sOf(iT0) - HALF), dOut = rD.timeAt(D.sOf(iT0) + HALF);   // 上りの先頭が分岐に入る時刻・下りの最後尾が分岐を抜ける時刻
  const H = Math.ceil((rU.T + 12 - phi) / 5) * 5;                                    // 上りが東へ出て 12 秒以上あとに、次の下りが東から入る
  return { runs: [rU, rD], phase: [0, phi], H, uIn, dOut, meet: [phi + dArr, uDep] };
})();
// 時刻 t（秒）の編成 d（0 上り・1 下り）の各車両。敷地の外で待つあいだは null。c：車両の中心、x：車体の前の向き（単位ベクトル）、nose：先頭の形を付ける車両
export function trainAt(d, t) {
  const u = (((t - TIME.phase[d]) % TIME.H) + TIME.H) % TIME.H, run = TIME.runs[d]; if (u >= run.T) return null;
  const T = TRACKS[d], sg = run.pos(u);
  return { s: sg, stop: run.stopAt(u), cars: [1, 0, -1].map(k => { const a = at(T, sg + k * PITCH + BOGIE), b = at(T, sg + k * PITCH - BOGIE), f = k < 0 ? -1 : 1, l = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    return { c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], x: [f * (a[0] - b[0]) / l, f * (a[1] - b[1]) / l, f * (a[2] - b[2]) / l], nose: k !== 0, bogies: [a, b] }; }) };
}

// ---- 橋脚：中心線の 18 m おき。分岐と複線の区間は 2 本の梁を 1 本の橋脚の幅の広い頭で受ける
export const PIERS = (() => { const out = [];
  for (let c = 10; c < (N - 1) * STEP - 4; c += PIER_GAP) { const i = Math.round((c + (PIER_SHIFT[c] || 0)) / STEP); const [tx, tz] = tanAt(i); out.push({ c, x: CL[i][0], z: CL[i][1], tx, tz, off: off(i), y: yAt(i) }); }
  return out; })();

// ---- 丘の町駅：相対式ホーム 2 面（長さ 28 m・幅 2.8 m）。u は上りの進む向き（北）、v は左（西）。階段は各ホームの外側から北へ下りる
const S2T = tanAt(iS2), s2at = (u, v) => [S2.x + S2T[0] * u + S2T[1] * v, S2.z + S2T[1] * u - S2T[0] * v];
const rect = (u0, u1, v0, v1) => [s2at(u0, v0), s2at(u1, v0), s2at(u1, v1), s2at(u0, v1)];
const RUN = 13.5;   // 階段の水平の長さ（高さ 8.9 m、蹴上げ 0.4 m・踏面 0.6 m）
// 階段の上の端の位置 uT と柱の位置は、公園の木（waterfront.js が植えた木）を避けて側ごとに決めた（交差の検査で 0 件）
export const S2L = { sides: [[1, 3.9, [-10, 0, 10]], [-1, -10.3, [-11, -1, 5]]].map(([s, uT, cu]) => ({ s, uT, name: s > 0 ? '上りホーム（西）' : '下りホーム（東）', plat: rect(-14, 14, s * 3.6, s * 6.4), stair: rect(uT + 1.3, uT + 1.3 + RUN, s * 6.4, s * 8.8), landing: rect(uT - 1.3, uT + 1.3, s * 6.4, s * 8.8), cols: cu.map(u => s2at(u, s * 5)) })) };

// 駅（没入の視点・人の動きの担当が読む）：ホームの多角形 [x, z]・床の高さ・道（[x, y, z] の並びと種類）。道は buildMonorail が足す
export const STATIONS = [
  { id: 'lab-mae', name: '研究所前', en: 'Lab-mae', y: RAIL_Y, stop: arcPt(RR, LAB_A), platforms: [], paths: [], access: '本館 3 階の連絡口から斜路（11 m）。運河口のガラスの棟（軌道の東、列車は通らない）は地上から階段 2 本と、半リングの空中回廊の西の枝。棟とホームは連絡の通路でつながる' },
  { id: 'oka-no-machi', name: S2.name, en: S2.en, y: RAIL_Y, stop: [S2.x, S2.z], platforms: S2L.sides.map(o => ({ name: o.name, poly: o.plat })), paths: [], access: '各ホームの外側の階段（幅 2.4 m、地上 Q から 10.5 m へ）' },
];

// ================= three を使う部分
export function buildMonorail(K, scene, { night, S }) {
  const THREE = K.THREE, Batch = K.G.constructor, B = new Batch(), BG = new Batch(), f = RAIL_Y, zone0 = K.zone;
  if (S.Q !== Q || S.RAIL_Y !== RAIL_Y || S.PLAZA.x !== PZ[0] || S.PLAZA.z !== PZ[1] || S.STATION.x !== HALL.x || S.STATION.z !== HALL.z) console.warn('monorail.js：site.js の値と一致しない');
  K.zone = 'monorail';
  const C = { white: AD.base.white, light: AD.base.lightGrey, silver: AD.base.silver, edge: AD.sub.greige, glass: AD.sub.paleBlue, blue: AD.accent.blue, ink: AD.ink };
  const M4 = (x, y, z, ry = 0) => new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z);
  const path = (st, pts, type) => { K.path(pts, type); st.paths.push({ pts, type }); };
  const p3 = ([x, z], y) => [x, y, z], [LAB_ST, OKA] = STATIONS; LAB_ST.platforms.length = LAB_ST.paths.length = OKA.paths.length = 0;

  // ---- 梁（幅 1.1 m・高さ 1.3 m）。下りの梁は上りと分かれている区間だけ
  for (const T of TRACKS) for (let i = 0; i + 6 < N; i += 6) { const j = T.side < 0 ? N - 1 - i : i, k = T.side < 0 ? j - 6 : j + 6; if (T.side < 0 && off(j) < 0.02 && off(k) < 0.02) continue;
    const a = T.pts[i], b = T.pts[i + 6]; K.seg(B, [a[0], a[1] - 0.65, a[2]], [b[0], b[1] - 0.65, b[2]], 1.1, 1.3, C.white); }
  // ---- 橋脚：地面に立つ。水の上は水底（-2.4 m）、敷地の外は模型の台の下面（-4.2 m）まで
  PIERS.forEach((p, n) => { const out = !S.inside(S.SITE, p.x, p.z), wet = S.inside(S.WATER, p.x, p.z) && !S.inside(S.GROVE, p.x, p.z), gy = out ? -4.2 : wet ? -2.4 : (S.groundY(p.x, p.z) ?? Q);
    K.cyl(B, p.x, p.z, 0.75, 0.5, gy, p.y - 1.3, 8, C.white); K.box(B, p.x, p.z, 1.0, 2.2 + 2 * p.off, p.y - 2.1, p.y - 1.3, -Math.atan2(p.tz, p.tx), C.white);
    if (!out && n % 3 === 0) K.pool(p.x, wet ? S.WL : gy, p.z, 2.6, KL.k3500, 0.14); });

  { // ---- 研究所前駅の運河口：ガラスの棟（旧の駅の棟）。白い屋根の曲面、両側の階段、半リングの西の枝が東側に着く。軌道は棟の西の外を通り、列車は北の連絡口のホームに止まる
    const st = S.STATION, [tx, tz] = HALL.t, ry = -Math.atan2(tz, tx), ca = Math.cos(-ry), sa = Math.sin(-ry), nx = -sa, nz = ca;
    K.box(B, st.x, st.z, st.len, st.w, f - 0.6, f, ry, C.white);
    const L0 = -(st.len - 1) / 2, L1 = (st.len - 1) / 2, W2g = (st.w - 0.6) / 2, pt = (u, v) => [st.x + ca * u + nx * v, st.z + sa * u + nz * v];
    for (const v of [-W2g, W2g]) for (const [u0, u1] of [[L0, 0.5], [3.5, L1]]) { const [cx, cz] = pt((u0 + u1) / 2, v); K.box(BG, cx, cz, u1 - u0, 0.12, f, f + 4.6, ry, C.glass); }   // 長い辺の 2 面（出入口は開口）
    K.box(BG, ...pt(L0, 0), 0.12, 2 * W2g, f, f + 4.6, ry, C.glass);                                                    // 南の端の面
    const side = Math.sign((LAB.stopX - st.x) * nx + (LAB.stopZ - st.z) * nz), vL = side * 3;                           // 連絡の通路の側（ホームに近い側）
    for (const [v0, v1] of [[-W2g, vL - 1.5], [vL + 1.5, W2g]]) if (v1 - v0 > 0.2) K.box(BG, ...pt(L1, (v0 + v1) / 2), 0.12, v1 - v0, f, f + 4.6, ry, C.glass);   // 北の端の面（連絡の通路の口は開口）
    B.add(new THREE.CylinderGeometry(st.w * 0.62, st.w * 0.62, st.len + 2, 20, 1, false, -Math.PI / 2 - 0.9, 1.8).rotateZ(Math.PI / 2), C.white, M4(st.x, f + 4.6 - st.w * 0.62 * Math.cos(0.9) + 0.3, st.z, ry));
    for (const s of [-1, 1]) K.cyl(B, st.x + ca * s * (st.len / 2 - 3), st.z + sa * s * (st.len / 2 - 3), 1.2, 1.2, Q, f - 0.6, 10, C.white);
    for (const s of [-1, 1]) { const ax = st.x + nx * s * (st.w / 2), az = st.z + nz * s * (st.w / 2), bx = ax + ca * 15, bz = az + sa * 15;
      const top = [ax + nx * s * 1.6 + ca * 2, f, az + nz * s * 1.6 + sa * 2], bot = [bx + nx * s * 1.6, Q, bz + nz * s * 1.6], foot = [bot[0] + ca * 1.2, Q, bot[2] + sa * 1.2];
      const ns = Math.max(1, Math.round((f - Q) / 0.4)), s1 = [bot[0] + (top[0] - bot[0]) * 0.5 / ns, Q + (f - Q) / ns, bot[2] + (top[2] - bot[2]) * 0.5 / ns];
      K.stairs(B, top, bot, 3, C.light, 0.4); path(LAB_ST, [foot, s1, top], 'stairs');
      const hp = u => [st.x + nx * s * 3.5 + ca * u, f, st.z + nz * s * 3.5 + sa * u];
      path(LAB_ST, [top, hp(2)], 'door'); path(LAB_ST, [hp(-12), hp(2), hp(12)], 'walk'); }
    LAB_ST.platforms.push({ name: '運河口の棟の床', poly: [pt(L0, -W2g), pt(L1, -W2g), pt(L1, W2g), pt(L0, W2g)] });
    K.box(K.L, st.x, st.z, st.len - 1.4, st.w - 1, f + 4.2, f + 4.4, ry, KL.k4000); K.pool(st.x, Q, st.z, 7, KL.k4000, 0.18);
    // 連絡の通路（幅 2.5 m、ガラスの手すり）：棟の北の端から、連絡口のホームの南の端まで
    const a = p3(pt(L1 - 0.3, vL), f - 0.15), e = p3(arcPt(RR - 2.75, LAB_A - 0.19), f - 0.15), dl = Math.hypot(e[0] - a[0], e[2] - a[2]), ox = -(e[2] - a[2]) / dl * 1.2, oz = (e[0] - a[0]) / dl * 1.2;
    K.seg(B, a, e, 2.5, 0.3, C.light); for (const k of [-1, 1]) K.seg(BG, [a[0] + ox * k, f + 0.52, a[2] + oz * k], [e[0] + ox * k, f + 0.52, e[2] + oz * k], 0.08, 1.05, C.glass);
    path(LAB_ST, [p3(pt(12, side * 3.5), f), p3(pt(L1 - 0.3, vL), f), [e[0], f, e[2]]], 'walk');
  }
  { // ---- 研究所前駅の連絡口のホーム（代表の指示 2026-12-07）：軌道（半径 rRail）の内側に片面のホーム（rRail-4〜rRail-1.5）と白い屋根。本館 3 階の連絡口（Q+8、半径 rDoor）から外壁沿いの斜路（11 m・勾配 1/12）で上る
    const a0 = LAB_A, pa = arcPt, ryT = a => -(a + Math.PI / 2);
    for (const k of [-1, 0, 1]) { const a = a0 + k * 0.13, [x, z] = pa(RR - 2.75, a), [rx, rz] = pa(RR - 2.1, a), [cx, cz] = pa(RR - 3.8, a), [ex, ez] = pa(RR - 1.65, a);
      K.box(B, x, z, 9.9, 2.5, f - 0.5, f, ryT(a), C.white); K.box(B, ex, ez, 9.9, 0.3, f, f + 0.02, ryT(a), C.edge);   // ホームと縁の帯
      K.cyl(B, x, z, 0.6, 0.45, Q, f - 0.5, 8, C.white); K.box(B, rx, rz, 10.2, 4.6, f + 3.4, f + 3.6, ryT(a), C.white);   // 柱と屋根
      for (const u of [-4, 4]) { const [px, pz] = pa(RR - 3.8, a + u / (RR - 3.8)); K.cyl(B, px, pz, 0.12, 0.12, f, f + 3.4, 6, C.silver); }
      K.box(BG, cx, cz, 9.9, 0.08, f, f + 1.05, ryT(a), C.glass); }   // ホームの内側の手すり
    const ar = 11 / (RH + 1.3), am = a0 + ar / 2, [x, z] = pa(RH + 1.3, am), [bx, bz] = pa(RH + 0.65, a0);   // 外壁沿いの斜路（長さ 11 m）と、外壁から斜路の下の端への橋
    B.add(new THREE.BoxGeometry(11, 0.3, 2.4).rotateZ(Math.atan2(f - (Q + 8), 11)), C.light, M4(x, (Q + 8 + f) / 2 - 0.15, z, ryT(am)));
    K.box(B, bx, bz, 2.4, 1.3, Q + 7.7, Q + 8, ryT(a0), C.light); K.box(B, x, z, 11.4, 2.9, f + 2.9, f + 3.05, ryT(am), C.white);   // 橋と斜路の屋根
    const [tx, tz] = pa(RH + 2.1, a0 + ar); K.box(B, tx, tz, 1.6, 2.6, f - 0.3, f, ryT(a0 + ar), C.light);
    const n = 12, arc = (r, a, b) => Array.from({ length: n + 1 }, (_, i) => pa(r, a + (b - a) * i / n));
    LAB_ST.platforms.unshift({ name: '連絡口のホーム（列車が止まる）', poly: [...arc(RR - 4, a0 - 0.197, a0 + 0.197), ...arc(RR - 1.5, a0 + 0.197, a0 - 0.197)] });
    path(LAB_ST, [-0.19, -0.1, 0, 0.1, 0.19].map(d => { const [px, pz] = pa(RR - 2.75, a0 + d); return [px, f, pz]; }), 'walk');
    K.spot('stand', [-0.1, 0, 0.1].map(d => { const [x, z] = pa(RR - 3, a0 + d), [qx, qz] = pa(RR, a0 + d); return { x, y: f, z, rot: Math.atan2(qx - x, qz - z), pose: 'stand' }; }), { id: 'mono-lab-mae' });   // 列車を待って立つ位置（軌道を向く）
    path(LAB_ST, [p3(pa(RH, a0), Q + 8), [bx, Q + 8, bz], [tx, f, tz], p3(pa(RR - 2.75, a0 + ar), f)], 'ramp');
  }
  { // ---- 丘の町駅：相対式ホーム 2 面。屋根はホームの上だけ（軌道の上は開けて、上から列車が見える）
    const ry = -Math.atan2(S2T[1], S2T[0]);
    for (const o of S2L.sides) { const s = o.s, c = (u, v) => s2at(u, s * v), gy = S.groundY(...c(0, 5)) ?? Q;
      K.box(B, ...c(0, 5), S2.len, 2.8, f - 0.5, f, ry, C.white); K.box(B, ...c(0, 3.75), S2.len, 0.3, f, f + 0.02, ry, C.edge);   // ホームと縁の帯
      for (const [x, z] of o.cols) K.cyl(B, x, z, 0.6, 0.45, gy, f - 0.5, 8, C.white);
      K.box(B, ...c(0, 5.2), S2.len + 0.6, 3.6, f + 3.4, f + 3.6, ry, C.white);   // 屋根
      for (const u of [-12, -4, 4, 12]) K.cyl(B, ...c(u, 6.2), 0.12, 0.12, f, f + 3.4, 6, C.silver);
      for (const [u0, u1] of [[-14, o.uT - 1.2], [o.uT + 1.2, 14]]) K.box(BG, ...c((u0 + u1) / 2, 6.36), u1 - u0, 0.08, f, f + 1.05, ry, C.glass);   // 外側の手すり（階段の口は開ける）
      K.box(B, ...c(o.uT, 7.6), 2.6, 2.4, f - 0.3, f, ry, C.light);   // 階段の上の踊り場（ホームから張り出す）
      const top = p3(c(o.uT + 1.3, 7.6), f), bot = p3(c(o.uT + 1.3 + RUN, 7.6), gy), foot = p3(c(o.uT + 2.5 + RUN, 7.6), gy), ns = Math.round((f - gy) / 0.4), s1 = top.map((v, i) => bot[i] + (v - bot[i]) * 0.5 / ns);
      K.stairs(B, top, bot, 2.4, C.light, 0.4);
      path(OKA, [foot, s1, top], 'stairs'); path(OKA, [top, p3(c(o.uT, 5), f)], 'door'); path(OKA, [p3(c(-12, 5), f), p3(c(o.uT, 5), f), p3(c(12, 5), f)], 'walk');
      K.spot('stand', [-8, 0, 8].map(u => { const [x, z] = c(u, 5.2), [qx, qz] = c(u, 0); return { x, y: f, z, rot: Math.atan2(qx - x, qz - z), pose: 'stand' }; }), { id: 'mono-oka-' + (s > 0 ? 'up' : 'down') });   // 列車を待って立つ位置（軌道を向く）
      K.box(K.L, ...c(0, 5.2), S2.len - 2, 0.4, f + 3.3, f + 3.38, ry, KL.k4000); K.pool(...foot, 4, KL.k3500, 0.2); }
  }

  // ---- 敷地の外で霞んで消える（網点で間引く。不透明のまま描くので、ガラスや水面との前後が崩れない）
  const fade = m => { m.userData.ad = true; m.customProgramCacheKey = () => 'mono-fade';
    m.onBeforeCompile = sh => {
      sh.vertexShader = 'varying float vMf;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 mw = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          mw = instanceMatrix * mw;
        #endif
        mw = modelMatrix * mw;
        vMf = 1.0 - max(clamp((mw.z - ${(EDGE.southZ + FADE.gap).toFixed(1)}) / ${FADE.len.toFixed(1)}, 0.0, 1.0), clamp((mw.x - ${(EDGE.eastX + FADE.gap).toFixed(1)}) / ${FADE.len.toFixed(1)}, 0.0, 1.0));`);
      sh.fragmentShader = 'varying float vMf;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n  if (vMf < 0.999 && vMf <= fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;');
    }; return m; };
  const own = m => { if (!m) return m; m.userData.monorail = true; m.geometry.userData.keep = [[0, m.geometry.attributes.position.count]]; scene.add(m); return m; };   // keep：色は AD の値で作ってあるので ad-remap.js に変えさせない
  own(B.mesh(fade(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: night ? NIGHT.baseEmissive : '#000' }))));
  const mg = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false, emissive: night ? NIGHT.glassCool : '#000' }); mg.userData.ad = true; own(BG.mesh(mg));

  // ---- 駅名の表示：屋根の下の白い板に墨の文字。2 駅分を 1 枚の画像にまとめ、1 回で描く
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const g = cv.getContext('2d'); g.fillStyle = C.white; g.fillRect(0, 0, 512, 256); g.fillStyle = C.ink; g.textAlign = 'center'; g.textBaseline = 'middle';
    STATIONS.forEach((st, r) => { g.font = 'bold 72px sans-serif'; g.fillText(st.name, 256, r * 128 + 60); g.font = '24px sans-serif'; g.fillText(st.en + '  モノレール', 256, r * 128 + 108); });
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const pos = [], uv = [], quad = (x, y, z, ry, row) => { const rx = Math.cos(ry) * 1.6, rz = -Math.sin(ry) * 1.6, v0 = row ? 0 : 0.5;
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { pos.push(x + rx * a, y + 0.4 * b, z + rz * a); uv.push((a + 1) / 2, v0 + (b + 1) / 4); } };
    const both = (x, z, ry, row) => { quad(x, f + 2.9, z, ry, row); quad(x, f + 2.9, z, ry + Math.PI, row); };
    for (const [r, a] of [[RR - 1.4, LAB_A - 0.05], [RR - 4, LAB_A + 0.06]]) both(...arcPt(r, a), -(a + Math.PI / 2), 0);
    for (const s of [1, -1]) for (const u of [-7, 7]) both(...s2at(u, s * 6.1), -Math.atan2(S2T[1], S2T[0]), 1);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); sg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    const sm = new THREE.Mesh(sg, new THREE.MeshBasicMaterial({ map: tex })); sm.material.userData.ad = true; sm.userData.monorail = true; scene.add(sm);
  }

  // ---- 車両：1 両 7.0 m（台車の間隔 4.8 m、連結の間 0.6 m に幌）。白い車体、シルバーの裾、青の帯、淡い青みの白の窓。先頭と最後尾に斜めの前面
  const bx = (b, w, h, d, x, y, col) => b.add(new THREE.BoxGeometry(w, h, d).translate(x, y, 0), col), body = new Batch(), nose = new Batch();
  bx(body, 6.9, 1.25, 2.75, 0, -0.125, C.silver); bx(body, CAR, 2.2, 2.7, 0, 1.6, C.white); bx(body, CAR + 0.02, 0.24, 2.74, 0, 0.74, C.blue); bx(body, 5.2, 0.28, 1.7, 0, 2.84, C.light);
  for (const s of [-1, 1]) bx(body, 0.3, 2.0, 2.0, s * (CAR / 2 + 0.15), 1.55, C.ink);   // 幌（半分ずつ）
  const slant = g => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getX(i) > 0) p.setX(i, p.getX(i) - Math.max(0, p.getY(i) - 0.9) * 0.42); g.computeVertexNormals(); return g; };   // 前面を上へ行くほど後ろへ倒す
  const nx0 = CAR / 2 + NOSE / 2;
  nose.add(slant(new THREE.BoxGeometry(NOSE, 2.2, 2.7).translate(0, 1.6, 0)).translate(nx0, 0, 0), C.white); nose.add(new THREE.BoxGeometry(NOSE, 1.25, 2.75).translate(nx0, -0.125, 0), C.silver);
  nose.add(new THREE.BoxGeometry(NOSE + 0.02, 0.24, 2.74).translate(nx0, 0.74, 0), C.blue); nose.add(slant(new THREE.BoxGeometry(0.5, 0.85, 2.3).translate(NOSE / 2 - 0.2, 1.75, 0)).translate(nx0, 0, 0), C.ink);
  const inst = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, fade(mat), n); m.frustumCulled = false; m.userData.monorail = true; scene.add(m); return m; };
  const carMat = () => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, emissive: night ? '#2a2f38' : '#000' });
  const cars = inst(body.mesh(null).geometry, carMat(), 6), noses = inst(nose.mesh(null).geometry, carMat(), 4);
  const wins = inst(new THREE.BoxGeometry(5.6, 0.85, 2.76).translate(0, 1.78, 0), night ? new THREE.MeshBasicMaterial({ color: KL.k4000 }) : new THREE.MeshLambertMaterial({ color: '#D6E2EA' }), 6);   // 窓：昼は淡い青みの白、夜は自然な白（暖）に光る

  const m4 = new THREE.Matrix4(), zero = new THREE.Matrix4().makeScale(0, 0, 0), st = { t: 0, trains: [] };
  const mono = (typeof window !== 'undefined' ? window : {}).__mono = { off: 0, freeze: null, state: () => st, TIME, STATIONS };   // 確認用：off（秒）で時刻をずらす、freeze（秒）で時刻を固定する
  function tick(t) {
    const tt = mono.freeze ?? t + mono.off; st.t = +tt.toFixed(1); st.trains = [];
    for (let d = 0; d < 2; d++) { const tr = trainAt(d, tt); let k = 0;
      st.trains.push(tr ? { dir: d ? '下り' : '上り', s: +tr.s.toFixed(1), stop: tr.stop == null ? null : STATIONS[(d ? 1 - tr.stop : tr.stop) ? 0 : 1].name, x: +tr.cars[1].c[0].toFixed(1), z: +tr.cars[1].c[2].toFixed(1) } : null);
      for (let i = 0; i < 3; i++) { const c = tr?.cars[i];
        if (c) { const [xx, xy, xz] = c.x, l = Math.hypot(xx, xz), yx = -xx * xy / l, yy = l, yz = -xz * xy / l;   // 上の向き：鉛直を車体の前の向きに直交させる（勾配で前後に傾く。左右には傾けない）
          m4.set(xx, yx, xy * yz - xz * yy, c.c[0], xy, yy, xz * yx - xx * yz, c.c[1], xz, yz, xx * yy - xy * yx, c.c[2], 0, 0, 0, 1); }
        cars.setMatrixAt(d * 3 + i, c ? m4 : zero); wins.setMatrixAt(d * 3 + i, c ? m4 : zero); if (i !== 1) noses.setMatrixAt(d * 2 + k++, c ? m4 : zero); } }
    cars.instanceMatrix.needsUpdate = wins.instanceMatrix.needsUpdate = noses.instanceMatrix.needsUpdate = true;
  }
  K.zone = zone0;
  return { tick, stations: STATIONS };
}

// 図と検査のための点（scratchpad の viz.mjs が読む）
export const vizData = () => ({ tracks: TRACKS.map(T => T.pts.filter((_, i) => i % 4 === 0)), piers: PIERS.map(p => [p.x, p.z]), polys: S2L.sides.flatMap(o => [o.plat, o.stair, o.landing]) });

// ================= 自己検査（node lab/concepts/d/monorail.js）
if (typeof process !== 'undefined' && process.argv[1]?.endsWith('monorail.js')) {
  const fs = await import('node:fs'), bad = [], ok = (c, m) => { console.log((c ? 'OK   ' : 'NG   ') + m); if (!c) bad.push(m); };
  const inPoly = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
  const [U, D] = TRACKS, len = (N - 1) * STEP;
  console.log(`線区：中心線 ${len.toFixed(0)} m（敷地の外を含む）、上りの軌道 ${U.L.toFixed(1)} m、下りの軌道 ${D.L.toFixed(1)} m、橋脚 ${PIERS.length} 本`);
  // 1. 勾配と曲線半径
  let grad = 0, rmin = 1e9, rAt = null;
  for (const T of TRACKS) for (let i = 8; i + 8 < N; i++) { const a = T.pts[i - 8], b = T.pts[i], c = T.pts[i + 8]; grad = Math.max(grad, Math.abs(c[1] - b[1]) / Math.hypot(c[0] - b[0], c[2] - b[2]));
    const A = Math.hypot(b[0] - a[0], b[2] - a[2]), Bl = Math.hypot(c[0] - b[0], c[2] - b[2]), Cl = Math.hypot(c[0] - a[0], c[2] - a[2]), ar = Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0])) / 2, R = ar < 1e-9 ? 1e9 : A * Bl * Cl / (4 * ar); if (R < rmin) { rmin = R; rAt = b; } }
  ok(grad <= 0.06, `勾配の最大 ${(grad * 100).toFixed(1)} %（上限 6 %）`);
  ok(rmin >= 28, `曲線半径の最小 ${rmin.toFixed(0)} m（下限 28 m）、位置 (${rAt[0].toFixed(0)}, ${rAt[2].toFixed(0)})`);
  // 2. 駅
  const dLab = Math.hypot(CL[iLab][0] - arcPt(RR, LAB_A)[0], CL[iLab][1] - arcPt(RR, LAB_A)[1]), rLab = Math.hypot(CL[iLab][0] - PZ[0], CL[iLab][1] - PZ[1]);
  ok(dLab < 0.4 && Math.abs(rLab - RR) < 0.35, `研究所前駅：連絡口の角 ${LAB_A.toFixed(3)}・本館の外周 ${RH.toFixed(1)} m・軌道の半径 ${RR.toFixed(1)} m・ホーム ${RR - 4}〜${RR - 1.5} m。停止位置との差 ${dLab.toFixed(2)} m（ホームの縁と車体の側面の間 ${(rLab - 1.35 - (RR - 1.5)).toFixed(2)} m）`);
  { const [tx, tz] = HALL.t; let dm = 1e9; for (const T of TRACKS) for (const p of T.pts) { const dx = p[0] - HALL.x, dz = p[2] - HALL.z, u = Math.abs(dx * tx + dz * tz) - (HALL.len + 2) / 2, v = Math.abs(dz * tx - dx * tz) - HALL.w / 2; dm = Math.min(dm, Math.hypot(Math.max(u, 0), Math.max(v, 0))); }
    ok(dm >= 2.05, `運河口の棟（屋根を含む 30 × 11 m）と軌道の中心の間 ${dm.toFixed(2)} m（車体の半幅 1.375 m ＋余裕で 2.05 m 以上）`); }
  { let dv = 0; CL.forEach((p, i) => { if (Math.abs(i - iS2) * STEP <= S2.len / 2) dv = Math.max(dv, Math.abs(p[0] - S2.x)); }); ok(dv < 0.03, `丘の町駅のホーム（長さ ${S2.len} m）の範囲で、軌道の中心線と直線の差 最大 ${dv.toFixed(3)} m`); }
  ok(Math.abs(off(iS2) - W2) < 1e-9 && off(iLab) === 0, `丘の町駅は複線（軌道の中心の間隔 ${2 * W2} m）、研究所前駅は単線`);
  ok(2 * HALF <= 28 && 2 * HALF <= 29.7, `編成の長さ ${(2 * HALF).toFixed(1)} m ≦ ホームの長さ（丘の町 28 m、研究所前 29.7 m）`);
  console.log(`     駅の間の距離（上りの軌道）：${(U.stops[1] - U.stops[0]).toFixed(0)} m。運河口の棟に最も近い軌道の点は研究所前の停止位置の ${((iLab - iHall) * STEP).toFixed(0)} m 手前`);
  // 3. 時刻表：単線の区間（分岐の南の端から東）に同時に 2 編成が入らない
  const { runs: [rU, rD], phase, H, uIn, dOut, meet } = TIME;
  ok(rU.T <= H && rD.T <= H, `1 回の運行：上り ${rU.T.toFixed(0)} 秒・下り ${rD.T.toFixed(0)} 秒、周期 ${H} 秒（各向き 1 周期に 1 本、2 編成）`);
  ok(phase[1] + dOut + 3 <= uIn, `丘の町駅の行き違い：下りの最後尾が分岐を抜ける ${(phase[1] + dOut).toFixed(1)} 秒 → 上りの先頭が分岐に入る ${uIn.toFixed(1)} 秒`);
  ok(phase[1] + H >= rU.T + 12 && phase[1] + rD.T <= H + uIn, `東の端：上りが出る ${rU.T.toFixed(0)} 秒 → 次の下りが入る ${(phase[1] + H).toFixed(0)} 秒`);
  ok(meet[1] - meet[0] >= 9.9, `丘の町駅に 2 編成が同時に止まる時間 ${(meet[1] - meet[0]).toFixed(0)} 秒（下りの到着 ${meet[0].toFixed(0)} 秒〜上りの発車 ${meet[1].toFixed(0)} 秒）`);
  let clash = 0, stopErr = 0, dev = 0, gapMin = 9, gapMax = 0, seen = [0, 0];
  for (let t = 0; t < 2 * H; t += 0.25) { const a = trainAt(0, t), b = trainAt(1, t);
    if (a && b && a.s + HALF > U.sOf(iT0) && b.s - HALF < D.sOf(iT0)) clash++;
    [a, b].forEach((tr, d) => { if (!tr) return; seen[d]++; if (tr.stop != null) stopErr = Math.max(stopErr, Math.abs(tr.s - TRACKS[d].stops[tr.stop]));
      tr.cars.forEach((c, i) => { const q = at(TRACKS[d], tr.s + (1 - i) * PITCH); dev = Math.max(dev, Math.hypot(c.c[0] - q[0], c.c[1] - q[1], c.c[2] - q[2]));
        if (i) { const p = tr.cars[i - 1], e0 = [0, 2].map(k => p.c[k] - (i - 1 === 0 ? 1 : (p.nose ? -1 : 1)) * p.x[k] * CAR / 2 * (i - 1 === 2 ? -1 : 1)), e1 = [0, 2].map(k => c.c[k] + (i === 2 ? -1 : 1) * c.x[k] * CAR / 2), g = Math.hypot(e0[0] - e1[0], e0[1] - e1[1]); gapMin = Math.min(gapMin, g); gapMax = Math.max(gapMax, g); } }); }); }
  ok(clash === 0, `単線の区間に 2 編成が同時にいる時刻 ${clash} 件（0.25 秒おき、2 周期）`);
  ok(stopErr < 0.01, `停車中の位置と駅の停止位置の差 最大 ${stopErr.toFixed(3)} m。停車 ${DWELL} 秒`);
  ok(dev < 0.15, `車両の中心と軌道の差 最大 ${dev.toFixed(3)} m（前後の台車を軌道に載せ、中心は 2 点の中点。半径 30 m の曲線では弦の中点が 0.10 m 内側に寄る）`);
  ok(gapMin > 0.45 && gapMax < 0.75, `連結の間（隣の車体の端の中心どうし）${gapMin.toFixed(2)}〜${gapMax.toFixed(2)} m（幌 0.6 m）`);
  console.log(`     敷地の中と延長にいる時間：上り ${(seen[0] / 8 / H * 100).toFixed(0)} %・下り ${(seen[1] / 8 / H * 100).toFixed(0)} %`);
  // 4. 建物・木・橋・観覧車・塔との交差（tools/check_monorail.mjs が作る表）
  const file = new URL('../../../tools/monorail-obstacles.json', import.meta.url);
  if (!fs.existsSync(file)) console.log('     交差の検査：tools/monorail-obstacles.json が無い。node tools/check_monorail.mjs で作る');
  else {
    const O = JSON.parse(fs.readFileSync(file, 'utf8')), g = Buffer.from(O.b64, 'base64'), cell = (x, z) => { const i = Math.floor((x - O.x0) / O.c), j = Math.floor((z - O.z0) / O.c); return i < 0 || j < 0 || i >= O.nx || j >= O.nz ? 0 : g[j * O.nx + i]; };
    const key = (x, z) => Math.floor(x / O.c) + ',' + Math.floor(z / O.c), hits = new Map(), hit = (x, z, bit, what) => { if (cell(x, z) & bit) hits.set(what + key(x, z), [x, z, what]); };
    const edge = (axis, v) => { const P = O.site.SITE; let best = 1e9, r = null; P.forEach((p, i) => { const q = P[(i + 1) % P.length]; const a = axis ? [p[1], p[0]] : p, b = axis ? [q[1], q[0]] : q; if ((a[1] - v) * (b[1] - v) <= 0 && a[1] !== b[1]) { const x = a[0] + (b[0] - a[0]) * (v - a[1]) / (b[1] - a[1]); if (Math.abs(x) < best || x > 0) { best = Math.abs(x); r = x; } } }); return r; };
    const eS = Math.max(...O.site.SITE.filter(p => Math.abs(p[0] - S2.x) < 4).map(p => p[1])), eE = Math.max(...O.site.SITE.filter(p => Math.abs(p[1] - CL[N - 1][1]) < 4).map(p => p[0]));
    ok(Math.abs(eS - EDGE.southZ) < 1.5 && Math.abs(eE - EDGE.eastX) < 1.5, `敷地の端：南 z = ${eS.toFixed(1)}（置いた値 ${EDGE.southZ}）、東 x = ${eE.toFixed(1)}（置いた値 ${EDGE.eastX}）。その先へ 南 ${(CL[0][1] - eS).toFixed(0)} m・東 ${(CL[N - 1][0] - eE).toFixed(0)} m 延ばす`);
    // 軌道と車両の通る範囲：軌道の中心の左右 1.75 m（車体の半幅 1.375 m ＋余裕）、高さ 9.0〜13.7 m（梁の下面 9.2 m〜車両の上面 13.5 m）
    for (const T of TRACKS) T.pts.forEach((p, i) => { const q = T.pts[Math.min(N - 1, i + 1)], r = T.pts[Math.max(0, i - 1)], l = Math.hypot(q[0] - r[0], q[2] - r[2]), nx = (q[2] - r[2]) / l, nz = -(q[0] - r[0]) / l; for (let v = -1.75; v <= 1.751; v += 0.25) hit(p[0] + nx * v, p[2] + nz * v, 2, '軌道'); });
    // 橋脚：半径 1.0 m の中に高さ 2.2〜9.0 m の形が無い。地上の道（高さ 3.5 m 未満）から 1.5 m 以上
    const segD = (x, z, a, b) => { const dx = b[0] - a[0], dz = b[2] - a[2], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1e-9))); return Math.hypot(x - a[0] - t * dx, z - a[2] - t * dz); };
    let onPath = 0; const wet = (x, z) => inPoly(O.site.WATER, x, z) && !inPoly(O.site.GROVE, x, z);
    for (const p of PIERS) { if (!inPoly(O.site.SITE, p.x, p.z)) continue; for (let a = 0; a < 6.28; a += 0.4) for (const r of [0, 0.5, 1.0]) hit(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r, 1, '橋脚');
      if (!wet(p.x, p.z) && O.paths.some(P => P.some((b, j) => j && Math.min(P[j - 1][1], b[1]) < 3.5 && segD(p.x, p.z, [P[j - 1][0], 0, P[j - 1][2]], [b[0], 0, b[2]]) < 1.5))) { onPath++; console.log(`     道の上の橋脚：位置 ${p.c}（${p.x.toFixed(1)}, ${p.z.toFixed(1)}）`); } }
    // 丘の町駅：ホームと屋根（高さ 9.0〜14.6 m）、柱（高さ 2.2〜9.0 m）、階段（高さ 2.2〜14.6 m）
    const fill = (P, bit, what) => { const xs = P.map(p => p[0]), zs = P.map(p => p[1]); for (let x = Math.min(...xs); x <= Math.max(...xs); x += 0.25) for (let z = Math.min(...zs); z <= Math.max(...zs); z += 0.25) if (inPoly(P, x, z)) hit(x, z, bit, what); };
    for (const o of S2L.sides) { fill(o.plat, 6, '丘の町駅のホーム'); fill(o.stair, 7, '丘の町駅の階段'); fill(o.landing, 6, '丘の町駅の踊り場'); for (const [x, z] of o.cols) for (let a = 0; a < 6.28; a += 0.5) hit(x + Math.cos(a) * 0.7, z + Math.sin(a) * 0.7, 1, '丘の町駅の柱'); }
    const by = {}; for (const [, , w] of hits.values()) by[w] = (by[w] || 0) + 1;
    ok(hits.size === 0, `建物・木・橋・観覧車・塔との交差 ${hits.size} 区画（0.5 m の区画）${hits.size ? ' ' + JSON.stringify(by) + ' 例 ' + [...hits.values()].slice(0, 12).map(h => `(${h[0].toFixed(1)}, ${h[1].toFixed(1)})`).join(' ') : ''}`);
    ok(onPath === 0, `地上の道から 1.5 m 以内に立つ橋脚 ${onPath} 本`);
    fs.writeFileSync(new URL('../../../tools/monorail-hits.json', import.meta.url), JSON.stringify([...hits.values()]));
    const nw = PIERS.filter(p => inPoly(O.site.SITE, p.x, p.z) && wet(p.x, p.z)).length, no = PIERS.filter(p => !inPoly(O.site.SITE, p.x, p.z)).length;
    console.log(`     橋脚：地面 ${PIERS.length - nw - no} 本、水の中 ${nw} 本（水底 -2.4 m から立てる）、敷地の外 ${no} 本`);
  }
  console.log(bad.length ? `NG ${bad.length} 件` : '全て OK'); process.exit(bad.length ? 1 : 0);
}
