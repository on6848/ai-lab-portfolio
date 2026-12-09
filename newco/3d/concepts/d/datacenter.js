// D 案のデータセンター（非公開）：北東の池の基壇に立つ、水平の帯を重ねた白い楕円の殻
// 殻は 6 段の白い帯で、段ごとにわずかに南西（街の側）へずれ、少しずつ回る。帯の間の細いガラスの切れ目と、南東と西の縦の切れ目からサーバーの列が見える
// 池全体を 1 つの建築にする：黒っぽい石の基壇の 3 段の水盤から冷却水が輪になって落ち、殻の外側 1 m の水の隙間をおいて、水面の上 1.35 m に細い白い輪の回廊が巡る
// 輪は東岸の見学テラスにつながり、西岸からは白い飛び石で渡る。南西には一人で座る石の島。橋は管制棟の東端から 3 階へ 1 本
// 研究員の場所（K.spot）と道（K.path）を形と一緒に登録する。静的な人形（K.person）は登録した席にだけ置く
import { DC, Q, WL, ellipse, arcPoly, arcPt } from './site.js';
import { hqR } from './hq-radius.js';   // 本館の半径の変換（橋の本館側の端を本館の外周に合わせる）
import { MAT, LEAF, WATER as WC, ZONE_LIGHT, SHIRT } from './palette.js';

const TAU = Math.PI * 2;
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export function build(K) {
  const { THREE, G, R, GC, L } = K, night = K.night;
  const cx = DC.x, cz = DC.z;
  const dim = (c, k) => new THREE.Color(c).multiplyScalar(k);
  const look = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
  const seat = (x, y, z, rot, pose = 'stand') => ({ x, y, z, rot, pose });
  const spot = (kind, seats, o, show = seats.length) => { K.spot(kind, seats, o); seats.slice(0, show).forEach((t, i) => K.person(t.x, t.y, t.z, { pose: t.pose === 'sit' ? 'sit' : 'stand', ry: t.rot, talk: kind === 'stand', shirt: SHIRT[(i * 3 + kind.length) % SHIRT.length] })); };
  const pair = (gx, y, gz, b) => [1, -1].map(s => { const x = gx + 0.55 * s * Math.cos(b), z = gz + 0.55 * s * Math.sin(b); return seat(x, y, z, look(x, z, gx, gz)); });

  // ---- 楕円の壁の帯（中心 c、半径 rx・rz、回転 rot、媒介変数 t0〜t1、高さ y0〜y1）。面は外向き
  function ellWall(c, rx, rz, rot, t0, t1, y0, y1, n = 16) {
    const P = (t, y) => { const lx = rx * Math.cos(t), lz = rz * Math.sin(t); return [c[0] + lx * Math.cos(rot) - lz * Math.sin(rot), y, c[1] + lx * Math.sin(rot) + lz * Math.cos(rot)]; };
    const v = [];
    for (let i = 0; i < n; i++) {
      const ta = t0 + (t1 - t0) * i / n, tb = t0 + (t1 - t0) * (i + 1) / n;
      const a = P(ta, y0), b = P(tb, y0), d = P(ta, y1), e = P(tb, y1);
      v.push(...a, ...e, ...b, ...a, ...d, ...e);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g;
  }
  // 楕円の上で世界の方角 phi に向かう点までの距離
  const rAt = (rx, rz, rot, phi) => { const dx = Math.cos(phi - rot), dz = Math.sin(phi - rot); return 1 / Math.hypot(dx / rx, dz / rz); };
  // 切れ目（世界の方角 phi・幅 w m）を除いた楕円の輪の板。切れ目ごとに分かれた C 形の輪郭の並びを返す
  function bandPieces(c, rx, rz, rot, th, gaps, n = 44) {
    const pt = (t, k) => { const lx = (rx - k) * Math.cos(t), lz = (rz - k) * Math.sin(t); return [c[0] + lx * Math.cos(rot) - lz * Math.sin(rot), c[1] + lx * Math.sin(rot) + lz * Math.cos(rot)]; };
    const inGap = t => { const [x, z] = pt(t, 0), phi = Math.atan2(z - c[1], x - c[0]); return gaps.some(([g, w]) => Math.abs(wrap(phi - g)) < w / 2 / rAt(rx, rz, rot, g)); };
    const T = Array.from({ length: n }, (_, i) => i / n * TAU), s0 = T.findIndex(inGap), pieces = [];
    let run = [];
    for (let j = 1; j <= n; j++) {
      const t = T[(s0 + j) % n] + (s0 + j >= n ? TAU : 0);
      if (!inGap(t)) run.push(t); else if (run.length) { pieces.push(run); run = []; }
    }
    if (run.length) pieces.push(run);
    return pieces.filter(r => r.length > 1).map(r => [...r.map(t => pt(t, 0)), ...r.slice().reverse().map(t => pt(t, th))]);
  }

  // ================= 基壇：水底（y = -4）から 3 段で立ち上がる黒っぽい石の円。上面は y = Q + 0.6。各段の上は浅い水盤
  // 冷却水：下の 2 段は縁の全周から水の膜が落ちる（東の入口の階段の前だけ切る）。最上段の黒い石の面には、長さの違う 4 つの水の幕を掛ける
  const TOP = Q + 0.6, STEPS = [[18.8, 0.6], [17.5, 1.35], [16.2, TOP]];
  STEPS.forEach(([r, y], i) => K.cyl(G, cx, cz, r, r, -4, y, 40, i === 2 ? MAT.metalDark : MAT.roofSlate));
  K.flat(G, ellipse(cx, cz, 15.6, 15.6, 40), [], TOP + 0.02, MAT.metalDark);   // 上面も黒っぽい石（白い殻との対比）
  const GA = Math.atan2(0.5, 15.6), F0 = GA + 0.16, F1 = GA - 0.16 + TAU;   // 入口の階段の向きと、水の膜を切る範囲
  for (let i = 0; i < 3; i++) {
    const [r, y] = STEPS[i], yb = i ? STEPS[i - 1][1] : WL;
    const runs = i < 2 ? [[F0, F1]] : [[F0 + 0.1, F0 + 1.0], [F0 + 1.5, F0 + 2.7], [F0 + 3.2, F0 + 3.9], [F0 + 4.5, F1 - 0.2]];
    for (const [a, b] of runs) G.add(ellWall([cx, cz], r + 0.06, r + 0.06, 0, a, b, yb, y, Math.ceil((b - a) * 8)), i % 2 ? WC.mid : WC.shallow);
    if (i) K.flat(G, arcPoly(cx, cz, STEPS[i][0] + 0.05, STEPS[i - 1][0] - 0.05, F0, F1, 36), [], yb + 0.03, WC.surfDay);
  }
  K.flat(G, arcPoly(cx, cz, 15.2, 16.15, F0, F1, 36), [], TOP + 0.04, WC.surfDay);   // 上面の縁の水路

  // ================= 殻：6 段（5 層の機械室＋屋上の手すり壁）。層の床の高さ F = Q + 4.6 + 4k（3 層目 = Q + 12.6 で管制棟の橋が着く）
  const FL = k => TOP + 4 + 4 * k;
  const ST = [0, 1, 2, 3, 4, 5].map(k => {
    const ym = FL(k) + 2, s = 1 + 0.1 * Math.sin(Math.PI * (k + 0.5) / 6);
    return { k, F: FL(k), c: [cx - 0.09 * ym, cz + 0.05 * ym], rx: 12.2 * s, rz: 9.4 * s, rot: 0.5 + 0.07 * k };
  });
  // 管制棟の東端の入口（研究棟の担当が作る）と、橋の向き
  const HQ = arcPt(hqR(70.5), -0.88), A = arcPt(hqR(84.5), -0.88);   /* 本館の作り直し A 案：本館の外周と橋を hq-radius.js の hqR で外へ 13 m 移す（r83.5・r97.5）。モノレールの軌道（r90）の上は床 Q+16 のまま渡る */
  const s2 = ST[2], phiW = Math.atan2(A[1] - s2.c[1], A[0] - s2.c[0]), phiSE = Math.PI / 4;   // HQ：本館の hq-dc-bridge（d/hq.js の SHELL.entrances）と同じ点
  const gapsOf = s => [[Math.atan2(A[1] - s.c[1], A[0] - s.c[0]), 5.6], [phiSE, 3.4]];
  // 1 階のロビー：帯の下に引っ込めたガラス。殻が浮いて見える
  const s0 = ST[0];
  { const lc = [s0.c[0] + 0.4, s0.c[1] - 0.2], phE = Math.atan2(cz + 0.5 - lc[1], cx + 10 - lc[0]);   // 東の入口の開口（幅 2.4 m）
    for (const poly of bandPieces(lc, s0.rx - 2, s0.rz - 2, s0.rot, 0.08, [[phE, 2.4]], 32)) K.slab(GC, poly, [], TOP, FL(0) - 0.3, MAT.glassDeep); }
  for (let i = 0; i < 8; i++) { const t = i / 8 * TAU - 0.11, p = [s0.c[0] + (s0.rx - 2.6) * Math.cos(t) * Math.cos(s0.rot) - (s0.rz - 2.6) * Math.sin(t) * Math.sin(s0.rot), s0.c[1] + (s0.rx - 2.6) * Math.cos(t) * Math.sin(s0.rot) + (s0.rz - 2.6) * Math.sin(t) * Math.cos(s0.rot)]; K.cyl(G, p[0], p[1], 0.35, 0.35, TOP, FL(0) - 0.3, 8, MAT.white); }
  // 各階：床の縁の細い白い帯（厚さ 0.3 m、外へ 0.25 m 出る）と、腰の上の白い帯（1.2 m）の 2 本。その間は濃いガラスと金属のルーバー
  for (const s of ST) {
    const roof = s.k === 5, y0 = roof ? s.F - 0.3 : s.F + 1.7, top = roof ? s.F + 1.2 : s.F + 2.9;
    for (const poly of bandPieces(s.c, s.rx, s.rz, s.rot, roof ? 0.7 : 1.1, roof ? [] : gapsOf(s), 36)) K.slab(R, poly, [], y0, top, MAT.white);
    if (!roof) K.slab(G, ellipse(s.c[0], s.c[1], s.rx + 0.25, s.rz + 0.25, 28, s.rot), [ellipse(s.c[0], s.c[1], s.rx - 0.9, s.rz - 0.9, 28, s.rot)], s.F - 0.3, s.F, MAT.white);
    if (!roof && K.near(s.c[0], s.c[1], 20)) for (let i = 0; i < 40; i++) {   // ルーバー：縦の金属の羽板（ズームの範囲だけ）
      const t = i / 40 * TAU, lx = (s.rx - 0.35) * Math.cos(t), lz = (s.rz - 0.35) * Math.sin(t), x = s.c[0] + lx * Math.cos(s.rot) - lz * Math.sin(s.rot), z = s.c[1] + lx * Math.sin(s.rot) + lz * Math.cos(s.rot);
      if (gapsOf(s).some(([g, w]) => Math.abs(wrap(Math.atan2(z - s.c[1], x - s.c[0]) - g)) < w / 2 / rAt(s.rx, s.rz, s.rot, g) + 0.05)) continue;
      K.box(G, x, z, 0.08, 0.55, s.F + 0.1, s.F + 1.65, -Math.atan2(z - s.c[1], x - s.c[0]), MAT.metalDark);
    }
    if (s.k === 5) { // 屋上：手すり壁の輪（切れ目なし）と床
      K.slab(R, ellipse(s.c[0], s.c[1], s.rx - 0.5, s.rz - 0.5, 36, s.rot), [], s.F - 0.3, s.F, MAT.shade);
      continue;
    }
    // ガラスの胴（帯の内側 0.7 m）・床・サーバーの列
    if (s.k === 2) for (const poly of bandPieces(s.c, s.rx - 0.7, s.rz - 0.7, s.rot, 0.08, [gapsOf(s)[0]], 32)) K.slab(GC, poly, [], s.F - 0.3, s.F + 3.7, MAT.glassDeep);   // 3 層目は橋の口を開ける
    else K.slab(GC, ellipse(s.c[0], s.c[1], s.rx - 0.7, s.rz - 0.7, 32, s.rot), [], s.F - 0.3, s.F + 3.7, MAT.glassDeep);
    K.flat(G, ellipse(s.c[0], s.c[1], s.rx - 0.9, s.rz - 0.9, 24, s.rot), [], s.F + 0.02, MAT.metal);
    for (const lz of [-5, -2.2, 0.6, 3.4]) {
      const hl = (s.rx - 3) * Math.sqrt(Math.max(0, 1 - (lz / (s.rz - 1.6)) ** 2)); if (hl < 2) continue;
      const x = s.c[0] - lz * Math.sin(s.rot), z = s.c[1] + lz * Math.cos(s.rot);
      K.box(G, x, z, 2 * hl, 0.9, s.F, s.F + 2.3, -s.rot, MAT.metalDark);
      if (night && K.near(x, z)) K.box(L, x, z, 2 * hl - 0.6, 0.92, s.F + 1.9, s.F + 2.0, -s.rot, dim(ZONE_LIGHT.researchAccent, 0.8));
    }
    if (night) {
      // 帯の間のガラスの切れ目の内側の光：各層 2 本の弧（周の約 6 割）。昼白色と淡い青を層ごとに入れ替える
      const t0 = s.k * 1.3;
      for (const [a, b] of [[t0, t0 + 2.1], [t0 + 2.8, t0 + 4.6]]) L.add(ellWall(s.c, s.rx - 0.95, s.rz - 0.95, s.rot, a, b, s.F + 3.0, s.F + 3.5, 14), dim(s.k % 2 ? ZONE_LIGHT.researchAccent : ZONE_LIGHT.datacenter, 0.85));
      // 南東の縦の切れ目の奥の通路の光
      const r = rAt(s.rx, s.rz, s.rot, phiSE) - 1.6;
      K.box(L, s.c[0] + r * Math.cos(phiSE), s.c[1] + r * Math.sin(phiSE), 0.2, 2.2, s.F + 0.3, s.F + 2.9, -phiSE, dim(ZONE_LIGHT.researchAccent, 0.7));
    }
  }
  // 屋上：ドローン配送の発着の円・格納庫・冷却塔
  const s5 = ST[5], RY = s5.F;
  const pad = [s5.c[0] + 3.5 * Math.cos(s5.rot), s5.c[1] + 3.5 * Math.sin(s5.rot)];
  K.cyl(G, pad[0], pad[1], 4, 4, RY, RY + 0.25, 28, MAT.pavingDark);
  K.flat(G, arcPoly(pad[0], pad[1], 2.6, 3.2, 0, TAU, 24), [], RY + 0.27, MAT.white);
  K.box(G, pad[0] - 0.1, pad[1], 2.4, 0.35, RY + 0.25, RY + 0.29, 0.6, MAT.white); K.box(G, pad[0] + 0.1, pad[1], 0.35, 2.4, RY + 0.25, RY + 0.29, 0.6, MAT.white);
  const hg = [s5.c[0] - 6 * Math.cos(s5.rot), s5.c[1] - 6 * Math.sin(s5.rot)];
  K.box(G, hg[0], hg[1], 4.2, 3, RY, RY + 2.6, -s5.rot, MAT.white); K.box(GC, hg[0] + 0.2, hg[1] + 1.55, 3.4, 0.1, RY + 0.2, RY + 2.3, -s5.rot, MAT.glassPale);
  for (const d of [-1.5, 0, 1.5]) K.box(G, s5.c[0] - 1.6 * Math.cos(s5.rot) + d * Math.sin(s5.rot), s5.c[1] - 1.6 * Math.sin(s5.rot) - d * Math.cos(s5.rot) - 3.5, 1.3, 1.3, RY, RY + 1.4, -s5.rot, MAT.metal);
  spot('work', [[-3.2, 2.2], [-2.2, 3.1]].map(([dx, dz]) => seat(pad[0] + dx, RY, pad[1] + dz, look(pad[0] + dx, pad[1] + dz, pad[0], pad[1]))), { id: 'dc-roof-drone', gaze: [pad[0], RY + 0.5, pad[1]] });

  // ドローン 2 機：屋上の円と岸の整備工房の屋上を往復する（追加の描画 1 回）
  const WS = [155, -60];   // 整備工房の中心
  {
    const geo = [new THREE.BoxGeometry(0.9, 0.3, 0.9).translate(0, 0.15, 0)];
    for (const [x, z] of [[0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]) geo.push(new THREE.CylinderGeometry(0.38, 0.38, 0.05, 8).translate(x, 0.36, z));
    const pos = [], nor = [];
    for (const g of geo) { const n = g.toNonIndexed(); pos.push(...n.attributes.position.array); nor.push(...n.attributes.normal.array); }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    const dr = K.add(new THREE.InstancedMesh(bg, new THREE.MeshLambertMaterial({ color: MAT.white, emissive: night ? '#151820' : '#000' }), 2));
    const m4 = new THREE.Matrix4(), p0 = new THREE.Vector3(pad[0], RY + 0.3, pad[1]), p1 = new THREE.Vector3(WS[0], Q + 5.2, WS[1]), up = 8;
    K.tick(t => {
      for (let i = 0; i < 2; i++) {
        const u = (t * 0.025 + i * 0.5) % 1, f = u < 0.5 ? u * 2 : 2 - u * 2, e = f * f * (3 - 2 * f);   // 行って帰る
        const p = p0.clone().lerp(p1, e); p.y += up * Math.sin(Math.PI * e) + (u < 0.04 || (u > 0.46 && u < 0.54) ? 0 : 0);
        m4.makeTranslation(p.x, p.y, p.z); dr.setMatrixAt(i, m4);
      }
      dr.instanceMatrix.needsUpdate = true;
    });
  }

  // ================= データタワー：基壇の北東に立つ細い通信塔（高さ 30 m まで）
  const TW = [cx + 8, cz - 12];
  K.cyl(R, TW[0], TW[1], 0.9, 0.32, TOP, 29.2, 8, MAT.white);
  for (const [y, r] of [[15, 1.7], [20, 1.4], [24.5, 1.1]]) K.cyl(R, TW[0], TW[1], r, r, y, y + 0.28, 12, MAT.metal);
  K.cyl(G, TW[0], TW[1], 0.06, 0.06, 29.2, 30, 4, MAT.metal);
  K.box(G, TW[0] + 1.2, TW[1], 0.15, 1.1, 21.2, 22.3, 0, MAT.metal); K.box(G, TW[0] - 0.9, TW[1] + 0.8, 0.15, 0.9, 25.6, 26.5, 0.8, MAT.metal);

  // ================= 空中連絡橋：管制棟の東端（半径 94、角度 -0.85）から 3 層目（床 Q + 12.6）の西の切れ目へ
  const FB = Q + 12.6;
  const rW = rAt(s2.rx, s2.rz, s2.rot, phiW) - 0.8, B = [s2.c[0] + rW * Math.cos(phiW), s2.c[1] + rW * Math.sin(phiW)];
  // 本館の 5 階の端（hq-dc-bridge、床 Q+16、r83.5）から r90.15 まで水平に渡り（軌道 r90 の上 7.1 m）、r90.15〜97.5 は 23 段の階段（蹴上げ約 0.15 m・踏面 0.32 m）で Q+12.6 へ下りる。柱は r86 と r94。下の 77.15・70.5 は設計の半径（比のみに使う）
  const FH = Q + 16, H3 = [HQ[0], FH, HQ[1]], A3 = [A[0], FB, A[1]], um = (77.15 - 70.5) / 14;
  const M3 = [HQ[0] + (A[0] - HQ[0]) * um, FH, HQ[1] + (A[1] - HQ[1]) * um];
  const yAt = u => u <= um ? FH : FH + (FB - FH) * (u - um) / (1 - um);
  K.seg(R, [H3[0], FH - 0.35, H3[2]], [M3[0], FH - 0.35, M3[2]], 4.2, 0.7, MAT.white);
  K.seg(R, [M3[0], FH - 0.35, M3[2]], [A3[0], FB - 0.35, A3[2]], 4.2, 0.7, MAT.white);
  K.seg(G, [H3[0], FH + 0.02, H3[2]], [M3[0], FH + 0.02, M3[2]], 3.6, 0.04, MAT.plank);
  K.stairs(G, M3, A3, 3.6, MAT.plank, 0.15);
  { const dx = A[0] - HQ[0], dz = A[1] - HQ[1], l = Math.hypot(dx, dz), ox = -dz / l * 1.9, oz = dx / l * 1.9;
    for (const s of [-1, 1]) for (const [p, q] of [[H3, M3], [M3, A3]]) K.seg(GC, [p[0] + ox * s, p[1] + 0.55, p[2] + oz * s], [q[0] + ox * s, q[1] + 0.55, q[2] + oz * s], 0.06, 1.1, MAT.glassPale);
    for (const u of [2.5 / 14, 10.5 / 14]) { const x = HQ[0] + dx * u, z = HQ[1] + dz * u;   /* 柱は橋の線の上（軌道の両側） */ K.cyl(G, x, z, 0.5, 0.38, Q, yAt(u) - 0.7, 10, MAT.white); } }
  K.path([H3, M3], 'skywalk'); K.path([M3, A3], 'stairs');
  K.beam(R, A[0], A[1], B[0], B[1], FB - 0.7, FB, 4.2, MAT.white);
  K.beam(R, A[0], A[1], B[0], B[1], FB + 3, FB + 3.35, 4.6, MAT.white);
  K.beam(G, A[0], A[1], B[0], B[1], FB + 0.01, FB + 0.04, 3.6, MAT.plank);
  const lerp2 = u => [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u];
  const bdx = (B[0] - A[0]), bdz = (B[1] - A[1]), bl = Math.hypot(bdx, bdz), nx = -bdz / bl, nz = bdx / bl;   // nx,nz：橋の南側の向き
  // 橋の中ほどの溜まり：南へふくらむガラスの小部屋（ベンチと立ち話の場所）
  // 橋のガラスの側面（北は 1 枚、南は小部屋の口で切る）と、南へふくらむ半楕円のガラスの小部屋
  const mid = lerp2(0.42), bay = [mid[0] + nx * 1.9, mid[1] + nz * 1.9], bry = -Math.atan2(bdz, bdx), BW = 3.9 / bl;
  K.beam(GC, A[0] - nx * 1.9, A[1] - nz * 1.9, B[0] - nx * 1.9, B[1] - nz * 1.9, FB, FB + 3, 0.06, MAT.glassPale);
  for (const [u0, u1] of [[0, 0.42 - BW], [0.42 + BW, 1]]) { const [x0, z0] = lerp2(u0), [x1, z1] = lerp2(u1); K.beam(GC, x0 + nx * 1.9, z0 + nz * 1.9, x1 + nx * 1.9, z1 + nz * 1.9, FB, FB + 3, 0.06, MAT.glassPale); }
  K.slab(R, ellipse(bay[0], bay[1], 4.2, 2.7, 18, -bry), [], FB - 0.7, FB, MAT.white);
  GC.add(ellWall(bay, 3.9, 2.4, -bry, 0, Math.PI, FB, FB + 3, 12), MAT.glassPale);
  K.slab(R, ellipse(bay[0], bay[1], 4.5, 3.0, 18, -bry), [], FB + 3, FB + 3.35, MAT.white);
  K.flat(G, ellipse(bay[0], bay[1], 3.7, 2.2, 18, -bry), [], FB + 0.03, MAT.plank);
  if (K.near(bay[0], bay[1])) K.box(G, bay[0] + nx * 1.95, bay[1] + nz * 1.95, 3, 0.5, FB, FB + 0.45, bry, MAT.wood);
  for (const u of [0.33, 0.56]) { const [x, z] = lerp2(u), wet = x > 89; K.cyl(G, x, z, 0.5, 0.38, wet ? -2.4 : Q, FB - 0.7, 10, MAT.white); }
  spot('stand', pair(bay[0] + nx * 1.1, FB, bay[1] + nz * 1.1, -bry), { id: 'dc-bridge-talk', talk: 1.1 });
  const inB = [s2.c[0] + (rW - 4) * Math.cos(phiW), s2.c[1] + (rW - 4) * Math.sin(phiW)];
  K.path([[A[0], FB, A[1]], [mid[0], FB, mid[1]], [B[0], FB, B[1]], [inB[0], FB, inB[1]]], 'skywalk');
  K.path([[mid[0], FB, mid[1]], [bay[0] + nx * 0.3, FB, bay[1] + nz * 0.3]], 'walk');

  // ================= 白い輪の回廊：殻と基壇を囲む幅 2.4 m の輪（中心の半径 21 m、床 Q = 水面の上 1.35 m）。水面に映る
  const RR = 21, RW = 3.0, YR = Q, ringP = (r, a) => [cx + r * Math.cos(a), cz + r * Math.sin(a)], ring3 = (r, a, y) => [cx + r * Math.cos(a), y, cz + r * Math.sin(a)];
  K.slab(R, ellipse(cx, cz, RR + RW / 2, RR + RW / 2, 56), [ellipse(cx, cz, RR - RW / 2, RR - RW / 2, 56)], YR - 0.45, YR, MAT.white);
  for (let k = 0; k < 10; k++) { const a = k / 10 * TAU + 0.6, [x, z] = ringP(RR, a); K.cyl(G, x, z, 0.22, 0.22, -2.4, YR - 0.45, 6, MAT.white); }
  const TA = Math.atan2(-70 + 78, 142.5 - 116), SOLO_A = 1.9, WEST_A = Math.PI + Math.asin(3.5 / RR);   // テラス・石の島・飛び石の向き
  if (K.near(cx, cz, 30)) {   // 手すり：テラス・入口の階段・飛び石・石の島へ出る口を空ける
    const gapsO = [[TA, 0.22], [SOLO_A, 0.06], [WEST_A, 0.07]], gapsI = [[GA, 0.08]];
    for (const [r, gaps] of [[RR + RW / 2 - 0.1, gapsO], [RR - RW / 2 + 0.1, gapsI]]) {
      let run = [];
      for (let i = 0; i <= 72; i++) { const a = i / 72 * TAU, gap = gaps.some(([g, w]) => Math.abs(wrap(a - g)) < w); if (!gap) { const [x, z] = ringP(r, a); run.push([x, YR, z]); } if ((gap || i === 72) && run.length > 1) { K.rail(G, run, MAT.metal); run = []; } else if (gap) run = []; }
    }
  }
  K.path(Array.from({ length: 73 }, (_, i) => { const [x, z] = ringP(RR, i / 72 * TAU); return [x, YR, z]; }), 'bridge');
  // 入口：輪の内側の縁から基壇の上へ 4 段の階段（幅 3 m）、庇の下の扉、1 階のロビー
  K.stairs(G, [cx + RR - RW / 2, YR, cz + 0.5], [cx + 15.9, TOP, cz + 0.5], 3, MAT.white, 0.15);
  K.path([[cx + RR, YR, cz + 0.5], [cx + RR - RW / 2, YR, cz + 0.5], [cx + 15.9, TOP, cz + 0.5]], 'stairs');
  K.path([[cx + 15.9, TOP, cz + 0.5], [cx + 11, TOP, cz + 0.5]], 'walk');
  K.path([[cx + 11, TOP, cz + 0.5], [cx + 8, TOP, cz + 0.5]], 'door');   // ロビーのガラスの開口（幅 2.4 m）を通る
  K.path([[cx + 8, TOP, cz + 0.5], [cx + 4, TOP, cz + 0.5]], 'walk');
  // 入口の庇と扉（東の縁）
  K.box(G, cx + 13.2, cz + 0.5, 3.2, 4.4, FL(0) - 0.6, FL(0) - 0.3, 0, MAT.white);
  // 西岸からの白い飛び石（直径 1 m、間隔 1.2 m）
  const stones = [89.6, 90.7, 91.8, 92.9, 93.9];
  for (const x of stones) K.cyl(G, x, -81.5, 0.5, 0.55, -2.4, YR - 0.05, 10, MAT.white);
  K.path([[84.5, Q, -81.5], ...stones.map(x => [x, YR - 0.05, -81.5]), [cx + (RR + 0.4) * Math.cos(WEST_A), YR, -81.5]], 'bridge');
  // 南西の石の島：一人で池の外を眺めて座る場所（飛び石 1 つで輪から渡る）
  { const [sx, sz] = ringP(22.8, SOLO_A), [ix, iz] = ringP(24.0, SOLO_A);
    K.cyl(G, sx, sz, 0.45, 0.5, -2.4, YR - 0.05, 10, MAT.white); K.cyl(G, ...ringP(24.4, SOLO_A), 1.3, 1.4, -2.4, YR - 0.05, 16, MAT.white);
    const [qx, qz] = ringP(25.1, SOLO_A); if (K.near(qx, qz)) K.box(G, qx, qz, 1.1, 0.45, YR - 0.05, YR + 0.4, -SOLO_A + Math.PI / 2, MAT.stone);
    const [px, pz] = ringP(25.1, SOLO_A);
    spot('solo', [seat(px, YR - 0.05, pz, Math.atan2(Math.cos(SOLO_A), Math.sin(SOLO_A)), 'sit')], { id: 'dc-solo-stone', gaze: ring3(34, SOLO_A, WL + 1) });
    K.path([ring3(RR, SOLO_A, YR), [sx, YR - 0.05, sz], [ix, YR - 0.05, iz]], 'bridge'); }
  // 北の輪の上：殻を見上げる場所
  { const pts = [-1.3, -1.22].map(a => { const [x, z] = ringP(RR + 1.0, a); return seat(x, YR, z, look(x, z, cx, cz), 'lean'); }); spot('view', pts, { id: 'dc-ring-view-north', gaze: [cx, 16, cz] }, 0); }

  // ================= 東岸：見学のテラス（池へ張り出す木のデッキ）。輪の回廊はここで陸につながる
  const TC = [142.5, -70];
  K.slab(G, ellipse(TC[0], TC[1], 6, 8, 32), [], -4, Q - 0.05, MAT.concrete);
  K.flat(G, ellipse(TC[0], TC[1], 5.8, 7.8, 32), [], Q, MAT.plank);
  for (const [dx, dz] of [[-1.2, -3.4], [-1.2, 3.4]]) K.prop('bench', TC[0] + dx, Q, TC[1] + dz, look(TC[0] + dx, TC[1] + dz, cx, cz));
  K.person(TC[0] - 1.2, Q, TC[1] - 3.4, { pose: 'sit', ry: look(TC[0] - 1.2, TC[1] - 3.4, cx, cz), shirt: SHIRT[1] });
  K.prop('planter', TC[0] + 1.5, Q, TC[1] - 6.5); K.prop('planter', TC[0] + 2, Q, TC[1] + 6.5);
  // 池を眺める場所（北西の縁の手すり）・一人のベンチ（南の先端）・データセンターで働く研究員の待ち合わせ（陸の側）
  spot('view', [[-3.6, -5.2], [-2.8, -5.9]].map(([dx, dz]) => seat(TC[0] + dx, Q, TC[1] + dz, look(TC[0] + dx, TC[1] + dz, cx, cz), 'lean')), { id: 'dc-terrace-view', gaze: [cx, 12, cz] });
  if (K.near(TC[0], TC[1])) K.box(G, TC[0] - 0.6, TC[1] + 6.6, 1.1, 0.45, Q, Q + 0.45, look(TC[0] - 0.6, TC[1] + 6.6, cx, cz), MAT.wood);
  spot('solo', [seat(TC[0] - 0.6, Q, TC[1] + 6.6, look(TC[0] - 0.6, TC[1] + 6.6, cx - 4, cz + 16), 'sit')], { id: 'dc-terrace-solo', gaze: [cx - 4, 2, cz + 16] });
  spot('meet', [[3.4, -0.9], [3.4, 0.3]].map(([dx, dz]) => seat(TC[0] + dx, Q, TC[1] + dz, look(TC[0] + dx, TC[1] + dz, TC[0] - 6, TC[1] - 1.5))), { id: 'dc-meet-terrace', gaze: [cx + RR, Q + 1.5, cz] });
  if (K.near(TC[0], TC[1])) K.rail(G, Array.from({ length: 9 }, (_, i) => { const t = 3.75 + i * 0.1; return [TC[0] + 5.8 * Math.cos(t), Q, TC[1] + 7.8 * Math.sin(t)]; }), MAT.metal);
  K.path([ring3(RR, TA, YR), [TC[0], Q, TC[1]], [TC[0] + 6.5, Q, TC[1]], [150.0, Q, -70]], 'walk');
  // 庭：芝と植栽の木、池を眺めるベンチ
  K.flat(G, ellipse(152, -80, 4, 8.5, 24, 0.1), [], Q + 0.03, MAT.lawn);
  K.flat(G, ellipse(151.5, -69.5, 2.6, 3.2, 16), [], Q + 0.03, MAT.lawn2);
  for (const [x, z, s, k] of [[152, -86, 0.9, 'round'], [153.5, -79, 1.1, 'round'], [151.5, -72.5, 0.8, 'tall'], [152.5, -66.5, 0.9, 'blossom'], [149.5, -92, 0.8, 'tall']]) K.tree(x, Q, z, s, k);
  K.prop('bench', 148.4, Q, -82, -Math.PI / 2); K.prop('bench', 148.4, Q, -76.5, -Math.PI / 2);   // 池（西）を向く
  K.person(148.4, Q, -76.1, { pose: 'sit', ry: -Math.PI / 2, shirt: SHIRT[0] });
  K.path([[150.2, Q, -92], [150.2, Q, -80], [150.0, Q, -70], [150.3, Q, -65.2], [147.5, Q, -65.4]], 'walk');
  // 整備工房：岸の丸い小さな棟。西（池の側）がガラスの作業場、屋上は芝
  K.slab(G, ellipse(WS[0], WS[1], 5.5, 4, 24, 0.3), [], Q, Q + 3.9, MAT.white);
  K.slab(G, ellipse(WS[0], WS[1], 6.3, 4.8, 24, 0.3), [], Q + 3.9, Q + 4.4, MAT.white);
  K.flat(G, ellipse(WS[0], WS[1], 5.9, 4.4, 24, 0.3), [], Q + 4.42, MAT.lawn2);
  K.box(GC, WS[0] - 5.4, WS[1] - 1.2, 0.3, 5, Q + 0.2, Q + 3.6, 0.3, MAT.glass);
  K.box(G, WS[0] - 5.6, WS[1] + 2.0, 0.2, 1.6, Q, Q + 2.2, 0.3, MAT.woodDark);
  K.flat(G, ellipse(WS[0] - 8, WS[1], 3, 4.5, 16, 0.3), [], Q + 0.05, MAT.plank);   // 作業の前庭
  K.cyl(G, WS[0] + 1.5, WS[1], 1.6, 1.6, Q + 4.4, Q + 4.6, 16, MAT.pavingDark);  // ドローンの着く円
  K.prop('sign', WS[0] - 7, Q, WS[1] + 3.6, 1.2);
  K.prop('bike', WS[0] - 4, Q, WS[1] + 4.4, 0.3);
  spot('stand', pair(WS[0] - 10.2, Q, WS[1] + 2.0, 0.5), { id: 'dc-workshop-talk', talk: 1.1 });
  spot('work', [seat(WS[0] - 10.2, Q, WS[1] - 0.5, look(WS[0] - 10.2, WS[1] - 0.5, 120, -70))], { id: 'dc-workshop-work', gaze: [120, Q + 6, -70] });   // 前庭の西の端でドローンの発着を見る
  K.path([[147.5, Q, -65.4], [146.4, Q, -60.4], [WS[0] - 6.4, Q, WS[1] + 2.2]], 'walk');   // 工房の扉の前まで（工房の中は作っていない）
  K.tree(WS[0] + 3, Q, WS[1] + 5, 0.8, 'round'); K.tree(WS[0] + 4.5, Q, WS[1] - 4, 0.7, 'tall');

  // ================= 西岸：空中連絡橋の下の庭（管制棟と池の間）
  K.flat(G, ellipse(79.5, -92, 5, 10, 24, 0.2), [], Q + 0.03, MAT.lawn);
  K.flat(G, ellipse(80.5, -78.5, 3.2, 2.4, 16), [], Q + 0.03, MAT.lawn2);
  for (const [x, z, s, k] of [[78, -99, 0.9, 'round'], [81.5, -91, 1.0, 'round'], [77.5, -86, 0.8, 'tall'], [82.5, -73.5, 0.8, 'blossom'] /* 旧 [80.5, -78.5] は A 案の連絡橋（着地 r97.5）の真下になるため南へ 5 m 移した */]) K.tree(x, Q, z, s, k);
  K.prop('bench', 83.6, Q, -94, Math.PI / 2); K.prop('bench', 83.2, Q, -87, Math.PI / 2);   // 池（東）を向く
  K.person(83.6, Q, -94.4, { pose: 'sit', ry: Math.PI / 2, shirt: SHIRT[5] });
  K.person(83.6, Q, -93.6, { pose: 'sit', ry: Math.PI / 2, shirt: SHIRT[1] });
  K.path([[85.5, Q, -100], [85.8, Q, -90], [84.5, Q, -81.5], [85, Q, -74]], 'walk');

  // ================= 夜の光（研究の色：昼白色と淡い青。岸の生活の場は電球色）。光のたまりの位置・大きさ・強さをばらす
  if (night) {
    // 基壇の下の水際の間接照明と、水中から殻を照らす光（殻の下の 2 層の面を、幅と強さの違う 6 枚の光で下から照らす）
    K.uplight(cx, WL, cz, 19.0, 1.2, ZONE_LIGHT.researchAccent, 0.35);
    for (const [a, k, h, w] of [[0.5, 1.0, 7, 3.5], [1.35, 0.55, 5, 2.5], [2.2, 0.85, 8, 3], [3.3, 0.45, 4, 2.5], [4.1, 0.8, 6, 3.5], [5.3, 0.5, 5, 2.5]]) {
      const r = rAt(s0.rx, s0.rz, s0.rot, a) + 0.5, x = s0.c[0] + r * Math.cos(a), z = s0.c[1] + r * Math.sin(a);
      K.wash(x, TOP, z, w, h, Math.atan2(Math.cos(a), Math.sin(a)), ZONE_LIGHT.researchAccent, 0.13 * k);
    }
    for (const [a, r, rr, k] of [[0.9, 20.2, 3.5, 0.3], [1.8, 19.6, 2.2, 0.2], [2.6, 20.4, 4.5, 0.32], [3.7, 19.8, 2.6, 0.18], [4.6, 20.3, 3.8, 0.26], [5.7, 19.7, 2.0, 0.22]]) { const [x, z] = ringP(r, a); K.pool(x, WL, z, rr, ZONE_LIGHT.researchAccent, k); }
    // 輪の回廊の外の縁の下の光：長さの違う 4 本の弧
    for (const [a, b, k] of [[0.7, 1.6, 0.7], [2.1, 2.5, 0.45], [3.0, 4.3, 0.8], [4.9, 5.5, 0.5]]) L.add(ellWall([cx, cz], RR + RW / 2 + 0.03, RR + RW / 2 + 0.03, 0, a, b, YR - 0.42, YR - 0.32, Math.ceil((b - a) * 10)), dim(ZONE_LIGHT.datacenter, k));
    for (const [a, rr, k] of [[-1.26, 2.2, 0.35], [SOLO_A, 1.6, 0.3], [WEST_A, 2.4, 0.28]]) { const [x, z] = ringP(RR + 0.4, a); K.pool(x, YR, z, rr, ZONE_LIGHT.datacenter, k); }
    // 岸：テラスと工房は足元の電球色
    K.pool(TC[0] - 2, Q, TC[1] - 2, 5.5, ZONE_LIGHT.footlight, 0.4); K.pool(TC[0] + 3, Q, TC[1] + 0.5, 2.6, ZONE_LIGHT.footlight, 0.3); K.pool(TC[0] - 0.6, Q, TC[1] + 6.2, 1.6, ZONE_LIGHT.footlight, 0.35);
    K.pool(WS[0] - 7.5, Q, WS[1], 4.5, ZONE_LIGHT.footlight, 0.35);
    K.pool(80.5, Q, -90, 6, ZONE_LIGHT.footlight, 0.28); K.pool(84.5, Q, -81.5, 2.2, ZONE_LIGHT.footlight, 0.3);
    for (const [x, z, k] of [[152, -86, 0.2], [153.5, -79, 0.12], [81.5, -91, 0.18]]) K.uplight(x, Q, z, 1.1, 4.5, ZONE_LIGHT.tree, k);
  }
  for (const [dx, dz] of [[4.5, -4.5], [4.5, 4.5]]) if (K.near(TC[0] + dx, TC[1] + dz)) K.prop('bollard', TC[0] + dx, Q, TC[1] + dz);
}
