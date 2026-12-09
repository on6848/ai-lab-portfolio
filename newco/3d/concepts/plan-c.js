// C 案：運河と水辺を中心とした未来型研究都市（非公開の構想図）。1 単位 = 1 m、x 東・z 南・y 上
// 水は「青い帯」にせず、水深の色の段（浅瀬・中・深み）、岸の 2 段の石段、波紋の動き、水面に映る研究棟で表す
import * as THREE from 'three';
import { Batch, lambert, M, rng } from '../renewal/campus.js';
import { loop, path, ellipse, offset, slab, flat, arcPoly, inside } from './c/geo.js';

const PI = Math.PI, Q = 1.6;               // Q：岸（街の地面）の高さ
const SITE = loop([[-145, -96], [-60, -104], [40, -100], [120, -104], [152, -80], [154, 0], [150, 80], [112, 104], [20, 102], [-60, 106], [-132, 100], [-154, 60], [-152, -20]], 160);
// 水面：湖（中央の手前）と、湖から北西・北へ曲がって延びる 2 本の運河
const WATER = loop([
  [-100, -92], [-93, -86], [-91, -78], [-95, -45], [-86, -18], [-64, 4], [-40, 10], [-20, -1], [0, -5], [22, -4], [42, -5], [51, -7],
  [54, -29], [70, -50], [75, -84], [80, -91], [87, -88], [92, -82], [86, -56], [71, -27], [68, -2], [80, 14], [86, 36], [72, 58],
  [45, 67], [10, 65], [-22, 64], [-42, 54], [-52, 38], [-78, 22], [-103, -6], [-113, -45], [-109, -82], [-106, -89]], 260);
const GROVE = ellipse(-8, 37, 21, 12, 36, -0.25, 0.08, 2);           // 人工樹木の島
const W_ARM = path([[-100, -84], [-104, -45], [-94, -13], [-72, 12], [-46, 24]], 60);   // 北西の運河の中心線
const N_ARM = path([[84, -86], [80, -58], [63, -28], [59, 0]], 40);                       // 北の運河の中心線
const LAKE_C = [12, 36];

export async function build(scene, { night, phone }) {
  const G = new Batch(), R = new Batch(), L = new Batch(), GL = new Batch(), F = new Batch(), roofTrees = [];  // 地面と建物／水面に映る棟／夜の光／ガラス／水底／屋上の木
  const rand = rng(31), mats = [];
  const onLand = (x, z) => inside(SITE, x, z) && (!inside(WATER, x, z) || inside(GROVE, x, z));
  const cyl = (x, z, r0, r1, y0, y1, seg, col, B = G) => B.add(new THREE.CylinderGeometry(r1, r0, y1 - y0, seg), col, M(x, (y0 + y1) / 2, z));
  const box = (x, z, w, d, y0, y1, ry, col, B = G) => B.add(new THREE.BoxGeometry(w, y1 - y0, d), col, M(x, (y0 + y1) / 2, z, ry));

  // ---- 地面の台：敷地の島（水面に穴）、岸の 2 段の石段、水底の 3 段の深さ
  G.add(slab(SITE, [WATER], -4, Q), '#f4f2ee');
  G.add(slab(offset(SITE, 0.6), [offset(SITE, -0.2)], -4.2, -0.8), '#d9dde2');           // 台の側面の帯（模型の台座）
  G.add(slab(WATER, [offset(WATER, -1.3)], -4, 1.05), '#e4ded3');                          // 岸の段 1
  G.add(slab(offset(WATER, -1.3), [offset(WATER, -2.6)], -4, 0.55), '#d6d0c4');            // 岸の段 2
  G.add(slab(offset(WATER, 5), [WATER], Q, Q + 0.06), '#ebe5da');                          // 水辺のプロムナード（幅 5 m）
  for (const [d, y, c] of [[2.4, 1.05, '#e4ded3'], [1.2, 0.55, '#d6d0c4']]) G.add(slab(offset(GROVE, d), [], -4, y), c);
  G.add(slab(GROVE, [], -4, Q), '#eef0e6');
  F.add(flat(offset(WATER, -2.6), [offset(WATER, -6)], -0.5), '#a3e3d6');                 // 浅瀬
  F.add(flat(offset(WATER, -6), [], -2.4), '#3f9fc4');                                     // 中の深さ
  F.add(flat(ellipse(30, 40, 34, 16, 32, 0.1, 0.12, 4), [], -2.35), '#1f5f96');           // 湖の深み
  F.add(flat(ellipse(-60, 24, 10, 7, 20, 0.6), [], -2.35), '#3c86b2');
  // 芝と植栽の島
  for (const [cx, cz, rx, rz, rot] of [[-118, 20, 22, 12, 0.3], [-30, -30, 18, 10, -0.5], [100, -5, 14, 9, 0.2], [-40, 84, 26, 9, 0], [120, 40, 12, 8, 0.4], [10, -40, 12, 7, 0.2], [-130, -60, 12, 20, 0]])
    G.add(flat(ellipse(cx, cz, rx, rz, 24, rot, 0.15, cx), [], Q + 0.05), '#cfe6b7');

  // ---- 研究の円弧群：湖の中心を囲む 3 つの円弧の棟。湖へ下るほど低く、外ほど高い（客席のような段）
  const [lx, lz] = LAKE_C;
  const arcs = [
    { r0: 44, r1: 53, a0: -2.45, a1: -1.0, fl: 3, name: '分析・品質保証・開発' },
    { r0: 70, r1: 79, a0: -2.3, a1: -1.15, fl: 5, name: '学会と会議・統括審査' },
    { r0: 92, r1: 101, a0: -2.15, a1: -1.25, fl: 8, name: 'AI 接続・管制' }];
  for (const [k, A] of arcs.entries()) {
    const h = 4;
    for (let f = 0; f < A.fl; f++) {
      const y = Q + f * h, out = f % 2 ? 1.2 : 0;                 // 1 階おきに外へ張り出す
      const trim = f === A.fl - 1 ? 0.12 : 0;
      // 床と庇（白）とガラスの帯
      R.add(slab(arcPoly(lx, lz, A.r0 - out * 0.5, A.r1 + out, A.a0 + trim, A.a1 - trim, 28), [], y, y + 0.7), '#fbfbfa');
      R.add(slab(arcPoly(lx, lz, A.r0 + 0.6, A.r1 - 0.6, A.a0 + trim + 0.01, A.a1 - trim - 0.01, 28), [], y + 0.7, y + h), f % 3 === 2 ? '#d9e9f0' : '#a9cfe2');
      for (let i = 0; i <= 12; i++) {                                // 縦の白い羽板
        const a = A.a0 + trim + (A.a1 - A.a0 - 2 * trim) * i / 12, r = A.r1 - 0.3;
        R.add(new THREE.BoxGeometry(0.35, h - 0.7, 1.2), '#ffffff', M(lx + r * Math.cos(a), y + 0.7 + (h - 0.7) / 2, lz + r * Math.sin(a), -a));
      }
      if (f % 2 === 1) for (let i = 0; i < 20; i++) { const a = A.a0 + (A.a1 - A.a0) * (i + 0.5) / 20; L.add(new THREE.BoxGeometry(1.4, 1.6, 0.2), '#ffe7a8', M(lx + (A.r0 + 0.5) * Math.cos(a), y + 2.4, lz + (A.r0 + 0.5) * Math.sin(a), -a + PI / 2)); }
    }
    const top = Q + A.fl * h;
    R.add(slab(arcPoly(lx, lz, A.r0, A.r1, A.a0 + 0.12, A.a1 - 0.12, 28), [], top, top + 0.5), '#9ccf7a');   // 屋上庭園
    for (let i = 0; i < 9; i++) { const a = A.a0 + 0.15 + (A.a1 - A.a0 - 0.3) * i / 8; roofTrees.push([lx + (A.r0 + A.r1) / 2 * Math.cos(a), lz + (A.r0 + A.r1) / 2 * Math.sin(a), 0.7, top + 0.5]); }
    // 円弧どうしをつなぐ空中連絡橋（放射方向、各 3 本）
    if (k < 2) for (const t of [0.25, 0.55, 0.85]) { const B = arcs[k + 1], a = Math.max(A.a0, B.a0) + (Math.min(A.a1, B.a1) - Math.max(A.a0, B.a0)) * t, y = Q + (k + 2) * h + 0.7; G.beam(lx + A.r1 * Math.cos(a), lz + A.r1 * Math.sin(a), lx + B.r0 * Math.cos(a), lz + B.r0 * Math.sin(a), y, y + 3, 3, '#ffffff'); GL.beam(lx + A.r1 * Math.cos(a), lz + A.r1 * Math.sin(a), lx + B.r0 * Math.cos(a), lz + B.r0 * Math.sin(a), y + 0.4, y + 2.6, 3.2, '#bfe3f2'); }
  }
  // 内側の円弧の水辺のテラス（水に張り出す木の段）
  for (let i = 0; i < 4; i++) { const a = -2.3 + i * 0.36, r = 49; G.add(slab(arcPoly(lx, lz, r - 7 - (i % 2) * 3, r, a, a + 0.22, 8), [], 0.8, 1.2), '#c99b6b'); }

  // ---- 情報コア：湖の北の水上に立つガラスの塔と、回る 3 つの輪
  const [cx, cz] = [24, 22];
  G.add(slab(ellipse(cx, cz, 13, 13, 40), [], -4, Q), '#f7f7f5');                          // 水上の円形広場
  cyl(cx, cz, 7, 6.2, Q, Q + 6, 24, '#ffffff', R);
  cyl(cx, cz, 4.4, 4.4, Q + 6, Q + 36, 16, '#9fd0e6', R);
  for (let y = Q + 9; y < Q + 36; y += 4.5) cyl(cx, cz, 4.8, 4.8, y, y + 0.45, 16, '#ffffff', R);
  cyl(cx, cz, 6, 8.5, Q + 36, Q + 40, 24, '#ffffff', R);                                   // 中央管制室
  cyl(cx, cz, 8.6, 8.6, Q + 37, Q + 39, 24, '#7fb8d6', R);
  cyl(cx, cz, 2, 0.2, Q + 40, Q + 48, 8, '#ffffff', R);
  L.add(new THREE.CylinderGeometry(4.6, 4.6, 30, 16, 1, true), '#7fe7ff', M(cx, Q + 21, cz));
  G.add(slab(ellipse(cx, cz, 24, 24, 48), [ellipse(cx, cz, 20.5, 20.5, 48)], 0.6, 1.3), '#ffffff');   // 水上の輪の歩道
  G.beam(cx - 3, cz - 13, cx - 6, cz - 26, Q - 0.1, Q, 5, '#ebe5da');                       // 北岸へ
  const rings = new THREE.Group(); rings.position.set(cx, Q + 22, cz);
  const ringMeshes = [0, 1, 2].map(i => { const m = new THREE.Mesh(new THREE.TorusGeometry(11 + i * 3.5, 0.45, 6, 48), new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: night ? '#66d9ff' : '#000000' })); m.rotation.x = PI / 2 + 0.35 * (i - 1); rings.add(m); return m; });
  scene.add(rings);

  // ---- 学術図書館：北西の運河の岸に立つ、上ほど広がる段の塔（逆さの段々）
  const [bx, bz] = [-66, -52];
  for (let i = 0; i < 6; i++) { R.add(slab(ellipse(bx, bz, 9 + i * 1.6, 7 + i * 1.3, 28, 0.5), [], Q + i * 3.6, Q + i * 3.6 + 0.6), '#fbf8f2'); R.add(slab(ellipse(bx, bz, 8.4 + i * 1.6, 6.4 + i * 1.3, 28, 0.5), [], Q + i * 3.6 + 0.6, Q + i * 3.6 + 3.6), i % 2 ? '#d8b88e' : '#b7d6e4'); }
  R.add(slab(ellipse(bx, bz, 17, 13.5, 28, 0.5), [], Q + 21.6, Q + 22.2), '#9ccf7a');
  // ---- 実験センター：ガラスのデータセンター（斜めの箱の列）と量子計算機の球
  for (let i = 0; i < 4; i++) { box(22 + i * 9, -80 + i * 2, 7, 16, Q, Q + 7 + i * 1.5, 0.35, i % 2 ? '#bcdced' : '#9fcbe2', R); box(22 + i * 9, -80 + i * 2, 7.6, 16.6, Q + 7 + i * 1.5, Q + 7.6 + i * 1.5, 0.35, '#ffffff', R); }
  R.add(new THREE.IcosahedronGeometry(9, 2), '#f6f8fb', M(-12, Q + 13, -78));               // 量子計算機館（浮かぶ球）
  cyl(-12, -78, 2, 3, Q, Q + 5, 8, '#cfd6dd', R);
  L.add(new THREE.TorusGeometry(10.5, 0.3, 4, 40), '#b892ff', M(-12, Q + 13, -78).multiply(new THREE.Matrix4().makeRotationX(PI / 2)));
  // ---- 駅：モノレールが中を貫通するガラスの棟
  const st = [-44, -86];
  box(st[0], st[1], 30, 12, Q, Q + 14, 0.12, '#ffffff', G); box(st[0], st[1], 31, 12.6, Q + 6.5, Q + 12, 0.12, '#cfeaf5', GL);

  // ---- 人工樹木の林：島と湖の西岸に立つ高さ 12〜34 m の樹。上の傘は夜に光る
  const trees = [[-17, 33, 30], [-6, 28, 34], [5, 36, 24], [-12, 43, 19], [0, 45, 15], [-24, 40, 16], [-36, 58, 21], [-46, 66, 13], [72, 64, 14], [60, 72, 18]];
  const glowC = ['#ff6fd8', '#b892ff', '#5ce1ff', '#ffd166'];
  trees.forEach(([x, z, h], i) => {
    cyl(x, z, 2.2, 0.9, Q, Q + 3, 7, '#ffffff', R);
    cyl(x, z, 0.9, 1.2, Q + 3, Q + h * 0.82, 7, i % 2 ? '#6d9c6e' : '#7fae73', R);          // 縦庭園の幹
    cyl(x, z, 1.2, h * 0.27, Q + h * 0.82, Q + h, 12, '#eef3f6', R);                        // 傘
    cyl(x, z, h * 0.27 + 0.2, h * 0.27 + 0.2, Q + h - 0.5, Q + h + 0.1, 12, glowC[i % 4], L);
    for (let k = 0; k < 6; k++) { const a = k / 6 * 2 * PI; L.add(new THREE.BoxGeometry(0.25, h * 0.15, 0.25), glowC[(i + 1) % 4], M(x + Math.cos(a) * h * 0.14, Q + h * 0.9, z + Math.sin(a) * h * 0.14)); }
  });
  // 樹と樹を結ぶ空中の散歩道（高さ 16 m）
  const sky = path([[-17, 33], [-11, 26], [-6, 28], [2, 30], [5, 36]], 16);
  for (let i = 0; i < sky.length - 1; i++) { G.beam(...sky[i], ...sky[i + 1], Q + 15.6, Q + 16.2, 2, '#ffffff'); GL.beam(...sky[i], ...sky[i + 1], Q + 16.2, Q + 17.3, 2.1, '#d4f1f9'); }

  // ---- 水族館：南岸の白い曲面の棟、水辺のガラスの遊歩道、湖の下へ延びる水中トンネル、水上レストラン
  for (let i = 0; i < 4; i++) G.add(slab(arcPoly(LAKE_C[0], LAKE_C[1] - 30, 64 + i * 0.8, 76 - i * 2.2, 1.15 + i * 0.06, 1.9 - i * 0.06, 24), [], Q + i * 2.6, Q + i * 2.6 + 2.6), i === 3 ? '#9ccf7a' : i % 2 ? '#ffffff' : '#f1f4f6');
  const prom = path([[-6, 63.5], [14, 62], [34, 63], [52, 60.5]], 16);
  for (let i = 0; i < prom.length - 1; i++) { G.beam(...prom[i], ...prom[i + 1], 1.0, 1.4, 4, '#c99b6b'); GL.beam(prom[i][0], prom[i][1] - 2, prom[i + 1][0], prom[i + 1][1] - 2, 1.4, 2.6, 0.2, '#bfe8f5'); }
  const tun = path([[24, 66], [20, 54], [8, 47], [2, 46]], 18);                                   // 水中トンネル（湖の底近く）
  for (let i = 0; i < tun.length - 1; i++) { GL.add(new THREE.CylinderGeometry(2.2, 2.2, Math.hypot(tun[i + 1][0] - tun[i][0], tun[i + 1][1] - tun[i][1]) + 0.1, 10, 1, true, 0, PI), '#9fe6ff', new THREE.Matrix4().compose(new THREE.Vector3((tun[i][0] + tun[i + 1][0]) / 2, -2.2, (tun[i][1] + tun[i + 1][1]) / 2), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(tun[i + 1][0] - tun[i][0], 0, tun[i + 1][1] - tun[i][1]).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -PI / 2)), new THREE.Vector3(1, 1, 1))); if (i % 2 === 0) G.add(new THREE.TorusGeometry(2.3, 0.12, 4, 12, PI), '#ffffff', new THREE.Matrix4().compose(new THREE.Vector3(...[tun[i][0], -2.2, tun[i][1]]), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(tun[i + 1][0] - tun[i][0], tun[i + 1][1] - tun[i][1])), new THREE.Vector3(1, 1, 1))); }
  const [rx, rz] = [50, 40];                                                                     // 水上レストラン
  for (let k = 0; k < 8; k++) cyl(rx + 8 * Math.cos(k * PI / 4), rz + 8 * Math.sin(k * PI / 4), 0.3, 0.3, -3, 1, 5, '#cfd6dd');
  cyl(rx, rz, 10, 10, 1, 1.4, 24, '#c99b6b'); cyl(rx, rz, 7, 7, 1.4, 4.4, 20, '#cfeaf5', GL); cyl(rx, rz, 11, 9, 4.4, 5.1, 24, '#ffffff'); cyl(rx, rz, 3, 3, 5.1, 6.4, 12, '#9ccf7a');
  G.beam(rx + 6, rz + 7, 54, 62, 1.0, 1.4, 2.4, '#c99b6b');
  L.add(new THREE.CylinderGeometry(7.1, 7.1, 1.2, 20, 1, true), '#ffd88a', M(rx, 3, rz));

  // ---- 橋：形の違う 5 本
  const bridge = (ax, az, bx, bz, kind) => {
    const n = 14, len = Math.hypot(bx - ax, bz - az);
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n, p0 = [ax + (bx - ax) * t0, az + (bz - az) * t0], p1 = [ax + (bx - ax) * t1, az + (bz - az) * t1];
      if (kind === 'arch') { const y0 = Q + Math.sin(t0 * PI) * 3.5, y1 = Q + Math.sin(t1 * PI) * 3.5; G.beam(...p0, ...p1, Math.min(y0, y1) - 0.4, Math.max(y0, y1), 4, '#c99b6b'); const h0 = Q + Math.sin(t0 * PI) * 7, h1 = Q + Math.sin(t1 * PI) * 7; for (const s of [-2.2, 2.2]) { const ox = -(bz - az) / len * s, oz = (bx - ax) / len * s; G.beam(p0[0] + ox, p0[1] + oz, p1[0] + ox, p1[1] + oz, Math.min(h0, h1), Math.max(h0, h1) + 0.4, 0.4, '#ffffff'); } }
      else if (kind === 'steps') { const y = Q + (i < n / 2 ? i : n - 1 - i) * 0.9; G.beam(...p0, ...p1, y - 0.8, y, 4, i % 2 ? '#f4f2ee' : '#e6dccb'); if (i === Math.floor(n / 2)) { box((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, 3, 3, y, y + 5, 0, '#ffffff'); box((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, 3.6, 3.6, y + 5, y + 5.6, 0, '#e98f6b'); } }
      else if (kind === 'glass') { G.beam(...p0, ...p1, Q - 0.3, Q + 0.1, 4.2, '#ffffff'); GL.beam(...p0, ...p1, Q + 0.1, Q + 3, 4.2, '#c6ebf7'); }
      else if (kind === 'pontoon') { const s = (i % 2 ? 1 : -1) * 1.8, ox = -(bz - az) / len * s, oz = (bx - ax) / len * s; G.beam(p0[0] + ox, p0[1] + oz, p1[0] - ox, p1[1] - oz, 0.6, 1.0, 2.2, '#d8b88e'); }
      else { G.beam(...p0, ...p1, Q - 0.4, Q, 3.6, '#ffffff'); }
    }
    if (kind === 'cable') { const mx = (ax + bx) / 2, mz = (az + bz) / 2; cyl(mx, mz, 0.5, 0.3, -2, Q + 16, 6, '#ffffff'); for (let i = 0; i <= 8; i++) { if (i === 4) continue; const t = i / 8; const px = ax + (bx - ax) * t, pz = az + (bz - az) * t, d = Math.hypot(px - mx, pz - mz), g = new THREE.BoxGeometry(0.12, Math.hypot(d, 15), 0.12); g.rotateZ(Math.atan2(d, 15) * (t < 0.5 ? 1 : -1)); G.add(g, '#ffffff', M((px + mx) / 2, Q + 8, (pz + mz) / 2, -Math.atan2(bz - az, bx - ax))); } }
  };
  bridge(-72, -9, -94, 11, 'arch');
  bridge(-120, -45, -88, -45, 'steps');
  bridge(-117, -72, -84, -70, 'glass');
  bridge(74, -19, 49, -36, 'cable');
  bridge(-22, 66, -12, 50, 'pontoon');
  bridge(6, 27, -3, 31, 'flat'); bridge(68, -66, 94, -64, 'glass');

  // ---- 運河沿いの商店街：北西の運河の西岸に、向きと高さの違う店が並ぶ（パン屋・書店・カフェ・花屋・郵便局・購買）
  const bank = path([[-80, 26], [-106, -6], [-118, -45], [-114, -84]], 40), awn = ['#e98f6b', '#f2b230', '#6ccaf2', '#ff8fb1', '#7ee081', '#b892ff'];
  const shopNames = [];
  for (let i = 1, k = 0; i < bank.length - 1; i += 3, k++) {
    const [x, z] = bank[i], [ax, az] = bank[i - 1], [bx2, bz2] = bank[i + 1], ry = -Math.atan2(bz2 - az, bx2 - ax), nx = (bz2 - az), nz = -(bx2 - ax), nl = Math.hypot(nx, nz);
    const ox = nx / nl, oz = nz / nl, sx = x + ox * 7, sz = z + oz * 7, fl = 1 + (k % 3 === 1 ? 1 : 0), w = 5 + (k % 2) * 2;
    box(sx, sz, w, 6, Q, Q + fl * 3.4, ry, k % 4 === 3 ? '#e9dccb' : '#fbfaf7');
    const roof = new THREE.CylinderGeometry(0.01, 4.4, 2.2, 4); roof.rotateY(PI / 4); roof.scale(w / 6.2, 1, 1);
    G.add(roof, k % 2 ? '#d9825d' : '#8a9aa8', M(sx, Q + fl * 3.4 + 1.1, sz, ry));
    box(x + ox * 3.6, z + oz * 3.6, w, 1.2, Q + 2.4, Q + 2.6, ry, awn[k % 6]);                // 店の日よけ
    if (k % 2 === 0) { box(x - ox * 0.6, z - oz * 0.6, w + 1, 3.6, 0.95, 1.25, ry, '#c99b6b'); for (const s of [-1, 1]) { const ux = Math.cos(-ry) * s * 1.6, uz = Math.sin(-ry) * s * 1.6; cyl(x - ox * 0.6 + ux, z - oz * 0.6 + uz, 0.05, 0.05, 1.25, 3.2, 4, '#ffffff'); G.add(new THREE.ConeGeometry(1.3, 0.6, 8), awn[(k + 2) % 6], M(x - ox * 0.6 + ux, 3.4, z - oz * 0.6 + uz)); } }
    box(x + ox * 3.95, z + oz * 3.95, w * 0.7, 0.2, Q + 0.2, Q + 2.2, ry, '#8fbcd0'); box(x + ox * 3.9, z + oz * 3.9, 1.1, 0.2, Q, Q + 2.2, ry, '#8a5a32');
    L.add(new THREE.BoxGeometry(w * 0.8, 1.6, 0.2), '#ffd88a', M(x + ox * 3.9, Q + 1.2, z + oz * 3.9, ry));
    shopNames.push([sx, sz]);
  }
  // 店の裏の曲がりくねった路地
  const alley = path([[-90, 30], [-112, 4], [-120, -20], [-128, -48], [-122, -88]], 50);
  for (let i = 0; i < alley.length - 1; i++) G.beam(...alley[i], ...alley[i + 1], Q, Q + 0.08, 3, '#e6dccb');

  // ---- 暮らしの丘：南西の人工の丘。段ごとに戸建て 10、頂上に代表の家、湖側に曲面の宿舎
  const [hx, hz] = [-104, 64];
  for (let i = 0; i < 4; i++) G.add(slab(ellipse(hx, hz, 40 - i * 9, 28 - i * 6.5, 36, 0.15, 0.06, 3), [], Q, Q + 3 * (i + 1)), i % 2 ? '#d9ebc6' : '#cfe4b8');
  const hcol = ['#fbfaf7', '#f3e6d4', '#e7eef4', '#f6ead8', '#ffffff'], rcol = ['#d9825d', '#5d7b8f', '#c99b6b', '#8fb98b', '#e9b949'];
  let hn = 0;
  for (const [ring, cnt, a0] of [[0, 5, 0.3], [1, 4, 0.6], [2, 1, 2.0]]) for (let j = 0; j < cnt; j++) {
    const a = a0 + j * (2 * PI / (cnt + 1.3)), rx2 = 40 - ring * 9 - 4.5, rz2 = 28 - ring * 6.5 - 3.5, x = hx + Math.cos(a) * rx2, z = hz + Math.sin(a) * rz2, y = Q + 3 * (ring + 1);
    if (!inside(SITE, x, z)) continue;
    const w = 5 + (hn % 3), ry = -a + PI / 2;
    box(x, z, w, 5, y, y + 3 + (hn % 2) * 2.5, ry, hcol[hn % 5]);
    const roof = new THREE.CylinderGeometry(0.01, w * 0.75, 2.4, 4); roof.rotateY(PI / 4); G.add(roof, rcol[hn % 5], M(x, y + 3 + (hn % 2) * 2.5 + 1.2, z, ry));
    L.add(new THREE.BoxGeometry(1.2, 1.2, 0.2), '#ffd88a', M(x + Math.cos(a) * 2.6, y + 1.6, z + Math.sin(a) * 2.6, ry));
    hn++;
  }
  box(hx, hz, 10, 8, Q + 12, Q + 16, 0.2, '#ffffff'); box(hx + 1, hz - 1, 6, 6, Q + 16, Q + 19, 0.2, '#d8b88e'); G.add(slab(ellipse(hx, hz, 7, 6, 20), [], Q + 19, Q + 19.4), '#9ccf7a');  // 代表の家
  for (let f = 0; f < 3; f++) G.add(slab(arcPoly(hx, hz, 42, 49 - f, -0.75 + f * 0.04, 0.05 - f * 0.04, 16), [], Q + f * 3.6, Q + f * 3.6 + 3.6), f === 2 ? '#e9dccb' : '#fbfaf7');  // 研究員宿舎 A
  G.add(slab(arcPoly(hx, hz, 42, 47, -0.67, -0.03, 16), [], Q + 10.8, Q + 11.2), '#9ccf7a');
  for (let i = 0; i < 4; i++) { box(-136 + i * 1.5, 24 - i * 3, 12 - i * 2, 24 - i * 4, Q + i * 3.4, Q + i * 3.4 + 3.4, 0.25, i % 2 ? '#f3e6d4' : '#fbfaf7'); box(-136 + i * 1.5, 24 - i * 3, 12.4 - i * 2, 24.4 - i * 4, Q + i * 3.4 + 3.4, Q + i * 3.4 + 3.8, 0.25, '#9ccf7a'); }   // 集合住宅
  // 公園と遊具
  for (let i = 0; i < 4; i++) cyl(-52 + i * 5, 86, 0.6, 0.6, Q, Q + 1 + i * 0.6, 8, awn[i]);

  // ---- 東の文化街区：流線形の文化ホール、湖へ下る野外シアター、温泉、観覧車、運動広場
  for (let i = 0; i < 7; i++) G.add(slab(ellipse(112 - i * 1.6, 8 + i * 0.8, 26 - i * 2.6, 15 - i * 1.4, 36, 0.35 - i * 0.05, 0.1, 5), [], Q + i * 2.2, Q + i * 2.2 + 2.2), i % 2 ? '#ffffff' : '#eef1f4');
  GL.add(slab(ellipse(112, 8, 26.2, 15.2, 36, 0.35, 0.1, 5), [], Q, Q + 3.2), '#cfeaf5');
  for (let i = 0; i < 6; i++) G.add(slab(arcPoly(84, 40, 7 + i * 2.4, 9 + i * 2.4, -1.3, 1.3, 16), [], Q, Q + 0.8 + i * 0.7), i % 2 ? '#e6dccb' : '#f4f2ee');   // 野外シアターの客席
  G.add(slab(ellipse(78, 40, 6, 7, 20), [], -2, 1.3), '#c99b6b');                                                             // 水上の舞台
  G.add(slab(ellipse(118, 68, 14, 9, 28, 0.4), [], Q, Q + 4), '#e6d3b8'); G.add(slab(ellipse(118, 68, 15, 10, 28, 0.4), [], Q + 4, Q + 4.5), '#c99b6b'); G.add(slab(ellipse(118, 68, 11, 7, 28, 0.4), [], Q + 4.5, Q + 4.9), '#9ccf7a');  // 温泉
  for (const [px, pz, pr] of [[96, 66, 5], [102, 78, 4], [92, 54, 3.5]]) { G.add(slab(ellipse(px, pz, pr + 0.8, pr + 0.8, 18), [], Q, Q + 0.5), '#b9a38a'); G.add(flat(ellipse(px, pz, pr, pr, 18), [], Q + 0.45), '#bfe9e2'); }
  G.add(slab(ellipse(118, -78, 20, 11, 36), [ellipse(118, -78, 15, 7, 36)], Q, Q + 0.12), '#e98f6b'); G.add(flat(ellipse(118, -78, 15, 7, 36), [], Q + 0.1), '#b9e29c');  // 運動広場
  box(132, -52, 12, 8, Q, Q + 0.1, 0, '#6ccaf2'); box(132, -52, 4, 3, Q + 0.1, Q + 3, 0, '#ffffff');
  for (let i = 0; i < 6; i++) L.add(new THREE.TorusGeometry(2.2, 0.25, 4, 16), '#ffd166', M(104 + i * 5, Q + 2 + (i % 3) * 2.5, -56 + (i % 2) * 4).multiply(new THREE.Matrix4().makeRotationY(PI / 4)));
  for (let i = 0; i < 6; i++) G.add(new THREE.TorusGeometry(2.2, 0.25, 4, 16), '#ffd166', M(104 + i * 5, Q + 2 + (i % 3) * 2.5, -56 + (i % 2) * 4).multiply(new THREE.Matrix4().makeRotationY(PI / 4)));   // キャラクター競技場の空中の輪
  const wheel = new THREE.Group(), [fx, fz] = [124, -20]; wheel.position.set(fx, Q + 20, fz); wheel.rotation.y = PI / 4;
  const WB = new Batch(); WB.add(new THREE.TorusGeometry(16, 0.35, 4, 32), '#ffffff'); for (let i = 0; i < 16; i++) WB.add(new THREE.BoxGeometry(0.2, 32, 0.2), '#ffffff', new THREE.Matrix4().makeRotationZ(i * PI / 16));
  const wheelMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: night ? '#ff9fd8' : '#000' }); const spin = new THREE.Group(); spin.add(WB.mesh(wheelMat)); wheel.add(spin); scene.add(wheel);
  for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(0.9, 21, 0.9); g.rotateZ(Math.atan2(6, 20) * s); g.translate(-3 * s, 0, 0); G.add(g, '#ffffff', M(fx, Q + 10, fz, PI / 4)); }
  const gond = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 2.2, 2), new THREE.MeshLambertMaterial({ color: '#ffffff' }), 16);
  awn.concat(awn, awn).slice(0, 16).forEach((c, i) => gond.setColorAt(i, new THREE.Color(c))); scene.add(gond);

  // ---- モノレール：湖の上、運河の上、駅の棟の中を通る輪の路線（高さ 9 m）
  const rail = new THREE.CatmullRomCurve3([[-20, 56], [-58, 34], [-86, 6], [-100, -30], [-102, -66], [-82, -90], [-44, -86], [-8, -96], [40, -98], [70, -78], [66, -44], [58, -10], [70, 20], [62, 52], [26, 58]].map(([x, z]) => new THREE.Vector3(x, Q + 8, z)), true, 'centripetal');
  const rp = rail.getSpacedPoints(160);
  for (let i = 0; i < rp.length - 1; i++) { G.beam(rp[i].x, rp[i].z, rp[i + 1].x, rp[i + 1].z, rp[i].y - 1, rp[i].y, 1.5, '#ffffff'); if (i % 6 === 0) cyl(rp[i].x, rp[i].z, 0.7, 0.45, -3, rp[i].y - 1, 6, '#e9edf1'); }
  const train = new THREE.InstancedMesh(new THREE.CapsuleGeometry(1.4, 7, 2, 8).rotateZ(PI / 2), new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: night ? '#3a6a88' : '#000' }), 4); scene.add(train);
  const stripe = new THREE.InstancedMesh(new THREE.BoxGeometry(8.6, 0.8, 3.0), new THREE.MeshBasicMaterial({ color: '#3fd4f0' }), 4); scene.add(stripe);

  // ---- 浮島と小舟、波紋
  const isle = new Batch(); isle.add(slab(ellipse(0, 0, 4, 4, 14), [], -0.4, 0.5), '#cfe4b8'); isle.add(new THREE.IcosahedronGeometry(1.8, 0), '#8fcf6c', M(0, 2.6, 0)); isle.add(new THREE.CylinderGeometry(0.2, 0.25, 1.6, 5), '#8a5a32', M(0, 1.2, 0));
  const isles = [[34, 26, 1], [42, 52, 1.3], [-28, 22, 0.8], [62, 30, 0.9], [-72, -4, 0.7]], ism = new THREE.InstancedMesh(isle.mesh(lambert()).geometry, lambert(), isles.length); scene.add(ism);
  const boatG = new Batch(); boatG.add(new THREE.CapsuleGeometry(0.9, 3, 2, 6).rotateZ(PI / 2).scale(1, 0.45, 1), '#ffffff'); boatG.box(-0.8, 0.3, -0.5, 0.6, 1.1, 0.5, '#6ccaf2');
  const boats = new THREE.InstancedMesh(boatG.mesh(lambert()).geometry, lambert(), 5); scene.add(boats);
  const wW = new THREE.CatmullRomCurve3(W_ARM.map(([x, z]) => new THREE.Vector3(x, 0.4, z))), wN = new THREE.CatmullRomCurve3(N_ARM.map(([x, z]) => new THREE.Vector3(x, 0.4, z)));
  const inner = offset(WATER, -7), rip = [];
  while (rip.length < 46) { const x = -110 + rand() * 200, z = -90 + rand() * 160; if (inside(inner, x, z) && !inside(offset(GROVE, 3), x, z) && Math.hypot(x - cx, z - cz) > 26) rip.push([x, z, rand()]); }
  const ripple = new THREE.InstancedMesh(new THREE.RingGeometry(0.85, 1, 24).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false }), rip.length); ripple.renderOrder = 2; scene.add(ripple);

  // ---- 街路樹と林（インスタンス描画）
  const tp = [];
  const grove = (x0, z0, r, n) => { for (let i = 0; i < n * 3 && n > 0; i++) { const a = rand() * 2 * PI, d = Math.sqrt(rand()) * r, x = x0 + Math.cos(a) * d, z = z0 + Math.sin(a) * d; if (onLand(x, z) && !inside(offset(WATER, 3.5), x, z)) { tp.push([x, z, 0.7 + rand() * 0.8, Q]); n--; } } };
  for (const [x, z, r, n] of [[-118, 20, 20, 16], [-30, -30, 18, 14], [10, -40, 12, 8], [100, -6, 14, 8], [-40, 84, 24, 16], [120, 40, 12, 8], [-130, -60, 14, 14], [-140, 80, 12, 8], [80, 90, 16, 10], [40, 86, 18, 14], [-10, -96, 14, 8], [-60, -80, 10, 6], [140, -90, 10, 6], [-84, -98, 8, 5], [96, -100, 10, 5], [140, 20, 10, 6]]) grove(x, z, r, n);
  for (let i = 0; i < 260; i++) { const k = Math.floor(rand() * WATER.length), o = offset(WATER, 6.5)[k]; if (i % 4 === 0 && onLand(...o) && !inside(WATER, ...o)) tp.push([o[0], o[1], 0.6 + rand() * 0.3, Q]); }
  for (let i = 0; i < 22; i++) { const a = rand() * 2 * PI, r = rand(); tp.push([hx + Math.cos(a) * (8 + r * 28), hz + Math.sin(a) * (6 + r * 20), 0.5 + rand() * 0.4, Q + 3 * Math.min(3, Math.floor((1 - r) * 4))]); }
  tp.push(...roofTrees);
  const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.2, 0).translate(0, 4.2, 0), lambert({ vertexColors: false, color: '#ffffff' }), tp.length), trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.3, 2.4, 5).translate(0, 1.2, 0), new THREE.MeshLambertMaterial({ color: '#9b7653' }), tp.length);
  const tc = ['#8fcf6c', '#a4d77e', '#7cc06a', '#b8dc8c', '#f2b8c6'];
  tp.forEach(([x, z, s, y], i) => { const m = M(x, y, z, rand() * 3, s, s * (0.9 + rand() * 0.4), s); crown.setMatrixAt(i, m); trunk.setMatrixAt(i, m); crown.setColorAt(i, new THREE.Color(tc[i % 23 === 0 ? 4 : i % 4])); });
  scene.add(crown, trunk);

  // ---- 研究員（約 1.6 m、Good Job! 風の丸い頭）：散歩する人と、ベンチ・立ち話の人
  const shirt = ['#ff6b6b', '#ffd166', '#3fd4f0', '#7ee081', '#b892ff', '#ff9f43', '#ffffff', '#5d7b8f'];
  const walkers = [
    { c: path([[-6, 63], [20, 62], [48, 61]], 30), n: 5 },               // 水族館のガラスの遊歩道
    { c: path(bank.map(([x, z], i) => { const [ax, az] = bank[Math.max(0, i - 1)], [bx2, bz2] = bank[Math.min(bank.length - 1, i + 1)], nl = Math.hypot(bz2 - az, bx2 - ax) || 1; return [x + (bz2 - az) / nl * 2.5, z - (bx2 - ax) / nl * 2.5]; }).filter((_, i) => i % 3 === 0), 60), n: 7 },  // 運河沿いの商店街
    { c: path([[-34, 2], [-12, -9], [14, -11], [40, -12]], 30), n: 5 },        // 研究の円弧の前の水辺
    { c: path([[-18, 36], [-8, 32], [2, 38], [-6, 44]], 20), n: 3 },       // 人工樹木の島
    { c: path([[-120, -48], [-104, -45], [-88, -46]], 16), n: 2, y: 4 }]; // 段の橋
  const still = [[-1.5, 61.4], [-0.3, 61.9], [-90, -8, 2.5], [-89, -9, 2.5], [20, -3], [21.2, -2.4], [-92, 72, 10.66], [-90.8, 72.6, 10.66], [-120, 52, 7.66], [36, 63.4], [37.2, 63.6], [-96, 20], [-14, 40], [-13, 41.4], [98, 62], [99.2, 61.5], [84, 31, 3.5], [86, 34, 4.2], [87, 45, 4.2]];
  const ppl = []; walkers.forEach((w, wi) => { for (let i = 0; i < w.n; i++) ppl.push({ w, u: i / w.n + rand() * 0.1, v: (rand() < 0.5 ? -1 : 1) * (0.006 + rand() * 0.004) / (w.c.length / 30) }); });
  still.forEach(([x, z, y]) => ppl.push({ x, z, y: y ?? Q + 0.06 }));
  const bodyG = new THREE.CapsuleGeometry(0.3, 0.5, 2, 8).translate(0, 0.62, 0), headG = new THREE.SphereGeometry(0.36, 10, 8).translate(0, 1.34, 0);
  const body = new THREE.InstancedMesh(bodyG, new THREE.MeshLambertMaterial(), ppl.length), head = new THREE.InstancedMesh(headG, new THREE.MeshLambertMaterial({ color: '#ffe7d1' }), ppl.length);
  ppl.forEach((p, i) => body.setColorAt(i, new THREE.Color(shirt[i % shirt.length]))); scene.add(body, head);
  // ベンチ（立ち話の人の脇）
  for (const [x, z, ry, y = Q] of [[-1, 60, 0], [36, 61.8, 0.1], [21, -4.5, 0], [-13.5, 43, 0.4], [98.6, 60, 0.3], [-91, 74, 0.5, Q + 9]]) { box(x, z, 2.4, 0.7, y, y + 0.5, ry, '#c99b6b'); }

  // ---- まとめて描く：材質ごとに 1 回
  const mOp = lambert(), mR = lambert(), mGlass = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.45, depthWrite: false }), mL = new THREE.MeshBasicMaterial({ vertexColors: true });
  const mFloor = lambert({ depthWrite: false });
  const mMirror = new THREE.MeshBasicMaterial({ vertexColors: true, color: night ? '#2c3d5e' : '#a9c3d2' }), mMirrorL = new THREE.MeshBasicMaterial({ vertexColors: true, color: '#8a8a8a' });
  const ground = G.mesh(mOp), research = R.mesh(mR), glow = L.mesh(mL), glass = GL.mesh(mGlass), floor = F.mesh(mFloor);
  floor.renderOrder = -3;
  scene.add(ground, research, glass, floor);
  if (night) scene.add(glow);
  // 水面に映る研究棟：水面（y=0.25）で上下を返した写し。水底より後、地面より前に描くので、水の部分にだけ見える
  const WL = 0.25, flip = new THREE.Matrix4().makeTranslation(0, 2 * WL, 0).multiply(new THREE.Matrix4().makeScale(1, -1, 1));
  const mirror = new THREE.Mesh(research.geometry, mMirror); mirror.applyMatrix4(flip); mirror.renderOrder = -2; scene.add(mirror);
  if (night) { const mg = new THREE.Mesh(glow.geometry, mMirrorL); mg.applyMatrix4(flip); mg.renderOrder = -2; scene.add(mg); }
  const surf = new THREE.Mesh(flat(offset(WATER, -2.6), [GROVE], WL), new THREE.MeshLambertMaterial({ color: night ? '#1c3b66' : '#8fd0e4', transparent: true, opacity: night ? 0.5 : 0.3, depthWrite: false }));
  surf.renderOrder = 1; scene.add(surf);
  if (night) { mR.emissive = new THREE.Color('#101a2e'); mOp.emissive = new THREE.Color('#0d1424'); ripple.material.color.set('#9fd8ff'); }

  // ---- 動き
  const tmp = new THREE.Object3D(), up = new THREE.Vector3(0, 1, 0), wc = new THREE.Color(night ? '#1c3b66' : '#8fd0e4'), white = new THREE.Color('#ffffff');
  function tick(t) {
    rings.children.forEach((m, i) => { m.rotation.z = t * (0.15 + i * 0.07) * (i % 2 ? -1 : 1); });
    spin.rotation.z = t * 0.05;
    for (let i = 0; i < 16; i++) { const a = i / 16 * 2 * PI + t * 0.05; tmp.position.set(Math.cos(a) * 16, Math.sin(a) * 16 - 1.6, 0).applyAxisAngle(up, PI / 4).add(wheel.position); tmp.rotation.set(0, PI / 4, 0); tmp.scale.setScalar(1); tmp.updateMatrix(); gond.setMatrixAt(i, tmp.matrix); }
    gond.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < 4; i++) { const u = (t * 0.008 + i * 0.0062) % 1, p = rail.getPointAt(u), d = rail.getTangentAt(u); tmp.position.copy(p).y += 1.3; tmp.rotation.set(0, -Math.atan2(d.z, d.x), 0); tmp.scale.setScalar(1); tmp.updateMatrix(); train.setMatrixAt(i, tmp.matrix); tmp.position.y += 0.05; tmp.updateMatrix(); stripe.setMatrixAt(i, tmp.matrix); }
    train.instanceMatrix.needsUpdate = stripe.instanceMatrix.needsUpdate = true;
    isles.forEach(([x, z, s], i) => { tmp.position.set(x + Math.sin(t * 0.1 + i) * 1.5, Math.sin(t * 0.8 + i * 2) * 0.12, z + Math.cos(t * 0.13 + i) * 1.2); tmp.rotation.set(0, t * 0.03 + i, 0); tmp.scale.setScalar(s); tmp.updateMatrix(); ism.setMatrixAt(i, tmp.matrix); }); ism.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < 5; i++) { const C = i < 3 ? wW : wN, u = ((t * 0.006 + i * 0.37) % 1), p = C.getPointAt(u), d = C.getTangentAt(u); tmp.position.copy(p); tmp.position.x += (i % 2 ? 3 : -3) * d.z; tmp.position.z -= (i % 2 ? 3 : -3) * d.x; tmp.rotation.set(0, -Math.atan2(d.z, d.x), 0); tmp.scale.setScalar(1); tmp.updateMatrix(); boats.setMatrixAt(i, tmp.matrix); }
    boats.instanceMatrix.needsUpdate = true;
    rip.forEach(([x, z, ph], i) => { const f = (t * 0.25 + ph) % 1; tmp.position.set(x, WL + 0.02, z); tmp.rotation.set(0, 0, 0); tmp.scale.setScalar(0.4 + f * 3.6); tmp.updateMatrix(); ripple.setMatrixAt(i, tmp.matrix); ripple.setColorAt(i, white.clone().lerp(wc, f)); });
    ripple.instanceMatrix.needsUpdate = true; ripple.instanceColor.needsUpdate = true;
    ppl.forEach((p, i) => {
      if (p.w) { p.u = (p.u + p.v + 1) % 1; const c = p.w.c, k = p.u * (c.length - 1), j = Math.floor(k), f = k - j, a = c[j], b = c[Math.min(j + 1, c.length - 1)]; tmp.position.set(a[0] + (b[0] - a[0]) * f, (p.w.y ?? Q + 0.06) + Math.abs(Math.sin(t * 8 + i)) * 0.06, a[1] + (b[1] - a[1]) * f); tmp.rotation.set(0, -Math.atan2(b[1] - a[1], b[0] - a[0]) * Math.sign(p.v), 0); }
      else { tmp.position.set(p.x, p.y, p.z); tmp.rotation.set(0, i * 2.1, 0); }
      tmp.scale.setScalar(1); tmp.updateMatrix(); body.setMatrixAt(i, tmp.matrix); head.setMatrixAt(i, tmp.matrix);
    });
    body.instanceMatrix.needsUpdate = head.instanceMatrix.needsUpdate = true;
  }
  tick(0);
  return {
    name: 'C 案：運河と水辺の研究都市',
    bounds: [-152, -104, 152, 104, 30],
    zoom: { lakeside: [-30, 20, 30, 70, 14], canal: [-125, -30, -80, 15, 8], core: [-10, -20, 40, 30, 30], hill: [-140, 35, -70, 95, 16] },
    tick, setNight() {},
  };
}
