// 非公開：研究都市の B 案「人工の丘と空中回廊による立体研究都市」。1 単位 = 1 m、x 東・z 南・y 上。
// 骨格：西の研究の丘（研究棟が斜面から張り出す）／北東の段々の住宅の丘／中心の掘り下げた円形広場と浮かぶ情報コア球／
// 南東の湖（水族館の水中トンネル・浮島・温泉）。屋上と屋上を空中回廊でつなぎ、宙に浮く輪の回廊から螺旋の斜路で地下の広場へ下りる。
import * as THREE from 'three';
import { Batch, lambert, M, rng } from '../renewal/campus.js';

const TAU = Math.PI * 2, deg = d => d * Math.PI / 180;
// 研究の丘：楕円の錐台（頂部の比 0.4）
const RH = { cx: -85, cz: -35, rx: 60, rz: 46, H: 24, top: 0.4 };
const rhS = (x, z) => Math.hypot((x - RH.cx) / RH.rx, (z - RH.cz) / RH.rz);
const rhH = (x, z) => { const s = rhS(x, z); return s <= RH.top ? RH.H : s >= 1 ? 0 : RH.H * (1 - s) / (1 - RH.top); };
// 住宅の丘：5 段の段々。段 i は高さ 4i〜4i+4
const TER = [0, 1, 2, 3, 4].map(i => ({ cx: 62 + 2 * i, cz: -66 - 1.5 * i, rx: 64 - 11 * i, rz: 40 - 7 * i, y: 4 * i + 4 }));
const inEll = (e, x, z, k = 1) => ((x - e.cx) / (e.rx * k)) ** 2 + ((z - e.cz) / (e.rz * k)) ** 2 < 1;
const terH = (x, z) => TER.reduce((h, e) => inEll(e, x, z) ? e.y : h, 0);
// 掘り下げた広場：半径 40、段 7 列（各 4 m・1.3 m 下がる）、底は y = -9.1
const BOWL = { cx: 0, cz: 0, R: 40, r0: 12, step: 1.3 };
const bowlH = (x, z) => { const r = Math.hypot(x - BOWL.cx, z - BOWL.cz); return r >= BOWL.R ? 0 : -Math.min(7, Math.ceil((BOWL.R - r) / 4)) * BOWL.step; };
// 湖：南東のゆがんだ楕円
const LAKE = { cx: 48, cz: 58, rx: 56, rz: 30 };
const lakePt = a => { const k = 1 + 0.12 * Math.sin(3 * a) + 0.07 * Math.cos(5 * a); return [LAKE.cx + LAKE.rx * k * Math.cos(a), LAKE.cz + LAKE.rz * k * Math.sin(a)]; };
const inLake = (x, z) => { const a = Math.atan2((z - LAKE.cz) / LAKE.rz, (x - LAKE.cx) / LAKE.rx), k = 1 + 0.12 * Math.sin(3 * a) + 0.07 * Math.cos(5 * a); return Math.hypot((x - LAKE.cx) / LAKE.rx, (z - LAKE.cz) / LAKE.rz) < k; };
const groundH = (x, z) => Math.max(rhH(x, z), terH(x, z)) || bowlH(x, z);

export async function build(scene, { night }) {
  const op = new Batch(), em = new Batch(), gl = new Batch(), R = rng(22);
  const matOp = lambert({ side: THREE.DoubleSide }), matEm = new THREE.MeshBasicMaterial({ vertexColors: true });
  const matGl = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide, emissive: '#000000' });
  const P = (g, x, y, z, ry = 0) => { g.rotateY(ry); g.translate(x, y, z); return g; };
  // 3 次元の線分 a→b に沿う幅 w・厚さ t の板（橋・斜路・線路）
  const seg = (B, a, b, w, t, c) => { const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], h = Math.hypot(dx, dz), g = new THREE.BoxGeometry(Math.hypot(h, dy), t, w);
    g.rotateZ(Math.atan2(dy, h)); g.rotateY(-Math.atan2(dz, dx)); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); B.add(g, c); };
  const path = (B, pts, w, t, c) => { for (let i = 1; i < pts.length; i++) seg(B, pts[i - 1], pts[i], w, t, c); };
  const ellCyl = (B, cx, cz, rx, rz, y0, y1, c, n = 40, top = 1) => B.add(new THREE.CylinderGeometry(top, 1, 1, n), c, M(cx, (y0 + y1) / 2, cz, 0, rx, y1 - y0, rz));
  const prism = (w, h, d) => new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, h)]), { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
  const people = [], movers = [], trees = [];
  const person = (x, y, z, c, sit = false) => people.push({ x, y: y - (sit ? 0.45 : 0), z, c });
  const mover = (f, c) => { movers.push({ f, i: people.length }); person(0, 0, 0, c); };
  const CAP = ['#ff6b6b', '#ffd166', '#3fd4f0', '#7ee081', '#b892ff', '#ff9f43', '#f78fb3', '#5b8def'];
  const bench = (x, y, z, ry) => { op.add(new THREE.BoxGeometry(2.2, 0.15, 0.6), '#b07a4a', M(x, y + 0.45, z, ry)); op.add(new THREE.BoxGeometry(2.0, 0.45, 0.1), '#8a5a32', M(x, y + 0.22, z, ry)); };
  const tree = (x, z, s = 1, c) => { const y = groundH(x, z); trees.push({ x, y, z, s, c: c || ['#8fcf6c', '#7cc35e', '#a6d97f', '#6db45a'][trees.length % 4] }); };

  // ---- 地面：広場と湖に穴をあけた敷地
  const sh = new THREE.Shape([[-150, -125], [150, -125], [150, 112], [-150, 112]].map(([x, z]) => new THREE.Vector2(x, -z)));
  sh.holes.push(new THREE.Path().absarc(BOWL.cx, -BOWL.cz, BOWL.R, 0, TAU, true));
  sh.holes.push(new THREE.Path(Array.from({ length: 64 }, (_, i) => { const [x, z] = lakePt(-i / 64 * TAU); return new THREE.Vector2(x, -z); })));
  const ground = new THREE.Mesh(new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#e6efdc' }));
  scene.add(ground);
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: night ? '#0c1630' : '#ffffff' }));
  outside.position.y = -14; scene.add(outside);
  op.box(-150, -6, -125, 150, -0.02, -124.6, '#dfe5e8'); op.box(-150, -6, 111.6, 150, -0.02, 112, '#dfe5e8');   // 敷地の縁の断面
  em.box(-150, -0.05, 111.9, 150, 0.08, 112.1, '#bfeaf5');

  // ---- 掘り下げた円形広場：段の列は座席（野外シアター）を兼ねる
  const prof = [new THREE.Vector2(BOWL.R, 0.02)];
  for (let k = 1; k <= 7; k++) { const r = BOWL.R - (k - 1) * 4, y = -k * BOWL.step; prof.push(new THREE.Vector2(r, y), new THREE.Vector2(r - 4, y)); }
  prof.push(new THREE.Vector2(0, -7 * BOWL.step));
  op.add(new THREE.LatheGeometry(prof.reverse(), 56), '#f3efe8', M(BOWL.cx, 0, BOWL.cz));
  for (const k of [2, 4, 6]) op.add(new THREE.RingGeometry(BOWL.R - k * 4 + 0.6, BOWL.R - (k - 1) * 4 - 0.6, 48).rotateX(-Math.PI / 2), '#b5dc96', M(BOWL.cx, -k * BOWL.step + 0.03, BOWL.cz));
  op.add(new THREE.CylinderGeometry(7, 7.4, 0.6, 32), '#d6a06a', M(BOWL.cx + 2, -9.1 + 0.3, BOWL.cz - 3));   // 底の舞台
  em.add(new THREE.TorusGeometry(BOWL.R, 0.15, 4, 64).rotateX(Math.PI / 2), '#48d6ff', M(BOWL.cx, 0.1, BOWL.cz));
  for (let i = 0; i < 10; i++) { const a = deg(200 + i * 14), r = 34 - (i % 3) * 4, k = Math.ceil((BOWL.R - r) / 4); person(Math.cos(a) * r, -k * BOWL.step + 0.5, Math.sin(a) * r, CAP[i % 8], true); }
  for (let i = 0; i < 4; i++) person(-3 + i * 2.2, -8.5, 6 + (i % 2), CAP[(i + 3) % 8]);

  // ---- 情報コア：宙に浮く白い球、回る 2 本の輪、光の柱、球の下の輪の回廊（y = 14）
  const CORE = [0, 31, 0];
  op.add(new THREE.IcosahedronGeometry(10, 2), '#fbfcfd', M(...CORE));
  gl.add(new THREE.CylinderGeometry(10.15, 10.15, 2.2, 32, 1, true), '#7fd4f0', M(CORE[0], CORE[1] + 1, CORE[2]));
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.2, 40, 16, 1, true), new THREE.MeshBasicMaterial({ color: '#7fe3ff', transparent: true, opacity: 0.32, depthWrite: false }));
  beam.position.set(0, 11, 0); scene.add(beam);
  const ringMat = new THREE.MeshLambertMaterial({ color: '#e9eef3', emissive: '#000000' }), rings = [];
  for (const [r, tilt] of [[15, 0.5], [17.5, -0.9]]) { const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.45, 6, 64), ringMat); m.position.set(...CORE); m.rotation.x = Math.PI / 2 + tilt; scene.add(m); rings.push(m); }
  const HALO = { r0: 19, r1: 23.5, y: 14 };
  op.add(new THREE.RingGeometry(HALO.r0, HALO.r1, 64).rotateX(-Math.PI / 2), '#ffffff', M(0, HALO.y, 0));
  op.add(new THREE.CylinderGeometry(HALO.r1, HALO.r1, 0.8, 64, 1, true), '#e6ebf0', M(0, HALO.y - 0.4, 0));
  for (const r of [HALO.r0, HALO.r1]) em.add(new THREE.TorusGeometry(r, 0.1, 3, 64).rotateX(Math.PI / 2), '#48d6ff', M(0, HALO.y + 1, 0));
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.3; op.add(new THREE.CylinderGeometry(0.35, 0.35, HALO.y + 9.1, 6), '#ffffff', M(Math.cos(a) * 21, (HALO.y - 9.1) / 2, Math.sin(a) * 21)); }
  // 輪の回廊から広場の底へ下りる螺旋の斜路（1.4 周）
  const helix = Array.from({ length: 57 }, (_, i) => { const t = i / 56, a = deg(90) + t * 1.4 * TAU, r = 21.3 - t * 7.5; return [Math.cos(a) * r, HALO.y - t * (HALO.y + 8.8), Math.sin(a) * r]; });
  path(op, helix, 3.2, 0.5, '#ffffff');
  for (let i = 1; i < helix.length; i++) { const [a, b] = [helix[i - 1], helix[i]]; seg(em, [a[0] * 1.07, a[1] + 1, a[2] * 1.07], [b[0] * 1.07, b[1] + 1, b[2] * 1.07], 0.12, 0.12, '#ffd88a'); }
  for (let i = 4; i < helix.length; i += 8) op.add(new THREE.CylinderGeometry(0.3, 0.3, helix[i][1] - bowlH(helix[i][0], helix[i][2]), 6), '#ffffff', M(helix[i][0], (helix[i][1] + bowlH(helix[i][0], helix[i][2])) / 2, helix[i][2]));
  const along = (pts, t) => { const u = ((t % 1) + 1) % 1 * (pts.length - 1), i = Math.floor(u), f = u - i, a = pts[i], b = pts[Math.min(i + 1, pts.length - 1)]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f + 0.25, a[2] + (b[2] - a[2]) * f]; };
  mover(t => along(helix, t * 0.012), '#ffd166'); mover(t => along(helix, 0.4 + t * 0.012), '#3fd4f0');
  for (let i = 0; i < 6; i++) { const a0 = i / 6 * TAU; mover(t => { const a = a0 + t * 0.03 * (i % 2 ? 1 : -1), r = i % 2 ? 20.2 : 22.5; return [Math.cos(a) * r, HALO.y + 0.4, Math.sin(a) * r]; }, CAP[i]); }
  bench(-3, HALO.y + 0.4, 21.2, 0); person(-3.7, HALO.y + 0.4, 21.3, '#ff6b6b', true); person(-2.3, HALO.y + 0.4, 21.3, '#7ee081', true);

  // ---- 研究の丘：緑の錐台、張り出す研究棟、頂部の屋上トラック、天文台、植物ドーム、空中研究室
  ellCyl(op, RH.cx, RH.cz, RH.rx, RH.rz, 0, RH.H, '#9fd27a', 48, RH.top);
  ellCyl(op, RH.cx, RH.cz, RH.rx * RH.top, RH.rz * RH.top, RH.H, RH.H + 0.3, '#c9ad8f', 48);
  ellCyl(op, RH.cx + 3, RH.cz + 2, 17, 11, RH.H + 0.3, RH.H + 0.4, '#b5dc96', 40);
  em.add(new THREE.TorusGeometry(1, 0.012, 3, 48).rotateX(Math.PI / 2), '#ffffff', M(RH.cx + 3, RH.H + 0.42, RH.cz + 2, 0, 19.5, 1, 13.5));
  const wings = [[-35, 0.5, 1.16, 9, 16], [8, 0.48, 1.2, 12, 20], [45, 0.5, 1.18, 10, 18], [88, 0.5, 1.22, 13, 22], [128, 0.52, 1.15, 9, 16]];
  for (const [ad, s0, s1, Hf, W] of wings) {
    const a = deg(ad), p0 = [RH.cx + RH.rx * s0 * Math.cos(a), RH.cz + RH.rz * s0 * Math.sin(a)], p1 = [RH.cx + RH.rx * s1 * Math.cos(a), RH.cz + RH.rz * s1 * Math.sin(a)];
    const L = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), yaw = -Math.atan2(p1[1] - p0[1], p1[0] - p0[0]), Hi = rhH(...p0) + 0.6;
    const shp = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(L, 0), new THREE.Vector2(L, Hf), new THREE.Vector2(0, Hi)]);
    const ex = (s, d) => new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2);
    op.add(P(ex(shp, W), p0[0], 0, p0[1], yaw), '#f7f8fa');
    op.add(P(ex(new THREE.Shape([new THREE.Vector2(0, Hi), new THREE.Vector2(L + 0.6, Hf), new THREE.Vector2(L + 0.6, Hf + 0.6), new THREE.Vector2(0, Hi + 0.6)]), W + 0.6), p0[0], 0, p0[1], yaw), '#a6d97f');
    gl.add(P(new THREE.BoxGeometry(0.3, Hf - 1.2, W - 1.2).translate(L + 0.2, Hf / 2, 0), p0[0], 0, p0[1], yaw), '#9fd6ec');
    for (let y = 4; y < Hf - 0.5; y += 4) op.add(P(new THREE.BoxGeometry(0.8, 0.35, W).translate(L + 0.3, y, 0), p0[0], 0, p0[1], yaw), '#ffffff');
    for (let v = -W / 2 + 3; v < W / 2 - 1; v += 3) op.add(P(new THREE.BoxGeometry(0.5, Hf, 0.18).translate(L + 0.35, Hf / 2, v), p0[0], 0, p0[1], yaw), '#ffffff');
    em.add(P(new THREE.BoxGeometry(0.2, 0.15, W).translate(L + 0.7, Hf + 0.65, 0), p0[0], 0, p0[1], yaw), '#ffe7a8');
    // 屋上の斜面を歩く小道
    seg(op, [p0[0] + (p1[0] - p0[0]) * 0.1, Hi + 0.65 - (Hi - Hf) * 0.1, p0[1] + (p1[1] - p0[1]) * 0.1], [p1[0], Hf + 0.65, p1[1]], 1.6, 0.1, '#f4efe6');
  }
  // 空中研究室：丘の頂部から東へ 30 m せり出す箱。下は何もない
  op.box(-66, RH.H, -39, -30, RH.H + 1.2, -27, '#ffffff'); gl.box(-60, RH.H + 1.2, -38.6, -30.5, RH.H + 6.6, -27.4, '#a8ddf0'); op.box(-66, RH.H + 6.6, -39.3, -29.6, RH.H + 7.6, -26.7, '#ffffff');
  op.box(-31.5, RH.H - 3, -39, -29.8, RH.H + 7.6, -27, '#ffffff'); em.box(-29.7, RH.H - 2.8, -38.6, -29.6, RH.H - 2.6, -27.4, '#48d6ff');
  for (let x = -58; x < -31; x += 3) op.box(x - 0.1, RH.H + 1.2, -27.5, x + 0.1, RH.H + 6.6, -27.3, '#ffffff');
  person(-40, RH.H + 1.2, -32, '#5b8def'); person(-38.8, RH.H + 1.2, -31.6, '#ffd166');
  op.add(new THREE.SphereGeometry(7, 20, 8, 0, TAU, 0, Math.PI / 2), '#ffffff', M(RH.cx - 6, RH.H + 0.3, RH.cz - 11));      // 天文台とプラネタリウム
  em.add(new THREE.BoxGeometry(1.4, 0.3, 14.2), '#48d6ff', M(RH.cx - 6, RH.H + 6.6, RH.cz - 11, 0.5));
  gl.add(new THREE.IcosahedronGeometry(9, 1), '#bfe8f7', M(RH.cx - 40, 2, RH.cz - 10, 0.3, 1, 0.8, 1));           // 植物ドーム（西の裾）
  for (let i = 0; i < 4; i++) mover(t => { const a = t * 0.09 + i * 1.6; return [RH.cx + 3 + 18.2 * Math.cos(a), RH.H + 0.4, RH.cz + 2 + 12.2 * Math.sin(a)]; }, CAP[i + 2]);
  // 博物館の入口：南の斜面に刻んだガラスのアーチ
  gl.add(new THREE.CylinderGeometry(5, 5, 8, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), '#a8ddf0', M(RH.cx - 20, 0, RH.cz + 44, Math.PI / 2));
  // 丘の斜面を上がるジグザグの遊歩道（商店街の端から頂部へ）
  const zig = [[-62, 14], [-48, 4], [-70, -6], [-56, -14], [-70, -22]].map(([x, z]) => [x, rhH(x, z) + 0.35, z]);
  path(op, zig, 2, 0.25, '#f4efe6'); mover(t => along(zig, t * 0.02), '#f78fb3');

  // ---- 住宅の丘：5 段の段々。擁壁は白い石、段の上は芝と小道
  TER.forEach((e, i) => { ellCyl(op, e.cx, e.cz, e.rx, e.rz, e.y - 4, e.y, '#efe8dc', 40); ellCyl(op, e.cx, e.cz, e.rx - 0.4, e.rz - 0.4, e.y, e.y + 0.15, '#a8d98a', 40);
    if (i < 4) { const n = TER[i + 1]; ellCyl(op, (e.cx + n.cx) / 2, (e.cz + n.cz) / 2, (e.rx + n.rx) / 2 + 2, (e.rz + n.rz) / 2 + 2, e.y + 0.15, e.y + 0.2, '#f4efe6', 40); ellCyl(op, (e.cx + n.cx) / 2, (e.cz + n.cz) / 2, (e.rx + n.rx) / 2 - 0.5, (e.rz + n.rz) / 2 - 0.5, e.y + 0.15, e.y + 0.21, '#a8d98a', 40); }
    em.add(new THREE.TorusGeometry(1, 0.008, 3, 48).rotateX(Math.PI / 2), '#ffd88a', M(e.cx, e.y + 0.3, e.cz, 0, e.rx + 0.1, 1, e.rz + 0.1)); });
  const terPt = (i, ad, f = 0.5) => { const e = TER[i], n = TER[i + 1] || { ...e, rx: e.rx * 0.6, rz: e.rz * 0.6 }, a = deg(ad), rx = e.rx * (1 - f) + n.rx * f, rz = e.rz * (1 - f) + n.rz * f;
    return { x: e.cx * (1 - f) + n.cx * f + rx * Math.cos(a), z: e.cz * (1 - f) + n.cz * f + rz * Math.sin(a), y: e.y, ry: Math.atan2(rx * Math.cos(a), rz * Math.sin(a)) }; };
  // 段の間の階段：段ごとに色を変える
  const STC = ['#f7a8b8', '#7fd4c8', '#ffd166', '#b8a6f0'];
  for (let i = 0; i < 4; i++) for (const ad of [75 + i * 18, 150 - i * 12]) { const e = TER[i + 1], a = deg(ad), x = e.cx + e.rx * Math.cos(a), z = e.cz + e.rz * Math.sin(a), ux = Math.cos(a) * e.rx, uz = Math.sin(a) * e.rz, ul = Math.hypot(ux, uz);
    for (let k = 0; k < 8; k++) op.add(new THREE.BoxGeometry(2.4, 0.5 * (k + 1), 0.75), STC[i], M(x + ux / ul * (5.6 - k * 0.75), TER[i].y + 0.25 * (k + 1), z + uz / ul * (5.6 - k * 0.75), Math.atan2(ux, uz))); }
  person(...(p => [p.x, p.y, p.z])(terPt(0, 75, 0.05)), '#ff9f43');
  // 宿舎：最下段の斜面に沿う段状の集合住宅（12 戸）。戸ごとに色を変える
  const DC = ['#ffffff', '#f6e7d6', '#e9f3f6', '#fbe3e1', '#eef4e4', '#f2ecfa'];
  for (let k = 0; k < 12; k++) { const p = terPt(0, 30 + k * 10.5, 0.25), h = 3.4 + (k % 3) * 1.4;
    op.add(new THREE.BoxGeometry(6.4, h, 5), DC[k % 6], M(p.x, p.y + h / 2, p.z, p.ry)); op.add(new THREE.BoxGeometry(6.8, 0.3, 5.4), '#ffffff', M(p.x, p.y + h + 0.15, p.z, p.ry));
    gl.add(new THREE.BoxGeometry(4.6, h - 1.4, 0.2).translate(0, 0, 2.55), '#a8ddf0', M(p.x, p.y + h / 2, p.z, p.ry)); op.add(new THREE.BoxGeometry(5.2, 0.15, 1.2).translate(0, 0, 3.1), '#c98f58', M(p.x, p.y + 1.6, p.z, p.ry));
    if (k % 3 === 0) op.add(new THREE.BoxGeometry(6, 0.4, 4.6), '#9fd27a', M(p.x, p.y + h + 0.5, p.z, p.ry)); }
  // 戸建て 10 戸：形と色を家ごとに変える
  const HS = [[1, 40, 'gable', '#ff8f7e'], [1, 68, 'barrel', '#ffd166'], [1, 100, 'tower', '#7fd4c8'], [1, 130, 'stack', '#b8a6f0'], [2, 30, 'aframe', '#f2b230'], [2, 62, 'dome', '#ffffff'], [2, 95, 'cube', '#6ccaf2'], [2, 128, 'gable', '#9fd27a'], [3, 55, 'stack', '#f7a8b8'], [3, 105, 'barrel', '#d9825d']];
  const house = (p, type, c) => { const at = (g, y = 0) => op.add(g, c, M(p.x, p.y + y, p.z, p.ry)), wood = '#c98f58';
    const win = (w, h, y, z = 2.05) => gl.add(new THREE.BoxGeometry(w, h, 0.15).translate(0, y, z), '#a8ddf0', M(p.x, p.y, p.z, p.ry));
    if (type === 'gable') { at(new THREE.BoxGeometry(5, 3.4, 4).translate(0, 1.7, 0)); op.add(prism(5.8, 2.4, 4.6).translate(0, 3.4, 0), '#ffffff', M(p.x, p.y, p.z, p.ry)); win(2.2, 1.6, 1.6); }
    if (type === 'barrel') { at(new THREE.BoxGeometry(5.6, 3, 4.2).translate(0, 1.5, 0)); op.add(new THREE.CylinderGeometry(2.1, 2.1, 5.8, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(0, 3, 0), '#f4f6f8', M(p.x, p.y, p.z, p.ry)); win(3.6, 1.6, 1.5, 2.15); }
    if (type === 'tower') { at(new THREE.CylinderGeometry(2.4, 2.4, 7, 12).translate(0, 3.5, 0)); op.add(new THREE.ConeGeometry(2.9, 3, 12).translate(0, 8.5, 0), '#ffffff', M(p.x, p.y, p.z)); win(1.2, 4.5, 3.5, 2.4); }
    if (type === 'stack') { at(new THREE.BoxGeometry(4.6, 3, 4.2).translate(-0.6, 1.5, 0)); op.add(new THREE.BoxGeometry(5.2, 2.8, 4).translate(1.2, 4.4, 0.8).rotateY(0.35), wood, M(p.x, p.y, p.z, p.ry)); op.add(new THREE.BoxGeometry(4, 0.4, 3.4).translate(-0.8, 3.2, -0.4), '#9fd27a', M(p.x, p.y, p.z, p.ry)); win(2.4, 1.4, 1.4); }
    if (type === 'aframe') { at(prism(6.4, 7, 5)); gl.add(prism(4.6, 5, 0.2).translate(0, 0.3, 2.55), '#a8ddf0', M(p.x, p.y, p.z, p.ry)); }
    if (type === 'dome') { at(new THREE.SphereGeometry(3.4, 12, 6, 0, TAU, 0, Math.PI / 2)); op.add(new THREE.CylinderGeometry(1, 1, 0.3, 12).rotateX(Math.PI / 2).translate(0, 1.6, 3.3), '#ffd166', M(p.x, p.y, p.z, p.ry)); op.add(new THREE.BoxGeometry(2, 2.4, 2).translate(2.8, 1.2, 1.2), wood, M(p.x, p.y, p.z, p.ry)); }
    if (type === 'cube') { at(new THREE.BoxGeometry(4.6, 4.6, 4.6).translate(0, 2.3, 0)); em.add(new THREE.CircleGeometry(1.2, 12).translate(0, 2.6, 2.32), '#fff3c4', M(p.x, p.y, p.z, p.ry)); op.add(new THREE.BoxGeometry(4.2, 0.5, 4.2).translate(0, 4.85, 0), '#9fd27a', M(p.x, p.y, p.z, p.ry)); }
    op.add(new THREE.BoxGeometry(1.2, 0.1, 2).translate(0, 0.05, 3.4), '#f4efe6', M(p.x, p.y, p.z, p.ry)); };
  HS.forEach(([i, ad, type, c]) => house(terPt(i, ad, 0.45), type, c));
  // 代表の家：頂部の段。木と白の 2 層、屋上庭園と東屋
  { const e = TER[4]; op.box(e.cx - 7, e.y, e.cz - 4, e.cx + 6, e.y + 3.6, e.cz + 5, '#ffffff'); op.box(e.cx - 4, e.y + 3.6, e.cz - 6, e.cx + 9, e.y + 6.8, e.cz + 3, '#c98f58'); op.box(e.cx - 3.6, e.y + 6.8, e.cz - 5.6, e.cx + 8.6, e.y + 7.2, e.cz + 2.6, '#9fd27a');
    gl.box(e.cx - 6.6, e.y + 0.4, e.cz + 5, e.cx + 5.6, e.y + 3.2, e.cz + 5.2, '#a8ddf0'); gl.box(e.cx - 3.6, e.y + 4, e.cz + 3, e.cx + 8.6, e.y + 6.4, e.cz + 3.2, '#a8ddf0');
    bench(e.cx + 3, e.y + 0.15, e.cz + 9, 0); person(e.cx + 2.3, e.y + 0.15, e.cz + 9.1, '#1F4E79', true); person(e.cx + 3.7, e.y + 0.15, e.cz + 9.1, '#ff6b6b', true); }
  for (const [i, ad] of [[1, 54], [2, 80], [3, 80]]) { const p = terPt(i, ad, 0.5); bench(p.x, p.y + 0.15, p.z, p.ry); }
  { const p = terPt(2, 80, 0.5); person(p.x - 0.6, p.y + 0.15, p.z, '#7ee081', true); person(p.x + 0.6, p.y + 0.15, p.z, '#ffd166', true); }
  for (let i = 0; i < 3; i++) mover(t => { const p = terPt(i, 40 + ((t * (6 + i * 2) + i * 40) % 110), 0.12); return [p.x, p.y + 0.15, p.z]; }, CAP[i + 4]);

  // ---- 不思議な階段の塔（中心と住宅の丘の間）：四角い螺旋の外階段、上下逆さの階段
  const TW = { x: 40, z: -16, s: 7, H: 30 };
  op.box(TW.x - TW.s / 2, 0, TW.z - TW.s / 2, TW.x + TW.s / 2, TW.H, TW.z + TW.s / 2, '#f3e6dc');
  for (let y = 5; y < TW.H; y += 7.5) gl.box(TW.x - 1, y, TW.z + TW.s / 2, TW.x + 1, y + 2.4, TW.z + TW.s / 2 + 0.1, '#a8ddf0');
  { const h = TW.s / 2 + 1.4, cs = [[-h, -h], [h, -h], [h, h], [-h, h]];
    for (let f = 0; f < 8; f++) { const [a, b] = [cs[f % 4], cs[(f + 1) % 4]], y0 = f * 3.75;
      for (let k = 0; k < 10; k++) { const t = (k + 0.5) / 10; op.add(new THREE.BoxGeometry(1.6, 0.4, 1.6), STC[f % 4], M(TW.x + a[0] + (b[0] - a[0]) * t, y0 + 3.75 * t, TW.z + a[1] + (b[1] - a[1]) * t)); } } }
  op.box(TW.x - 6, TW.H, TW.z - 6, TW.x + 6, TW.H + 0.6, TW.z + 6, '#ffffff');
  for (const [dx, dz] of [[-4.5, -4.5], [4.5, -4.5], [4.5, 4.5], [-4.5, 4.5]]) op.box(TW.x + dx - 0.4, TW.H + 0.6, TW.z + dz - 0.4, TW.x + dx + 0.4, TW.H + 4.6, TW.z + dz + 0.4, '#f7a8b8');
  op.add(new THREE.SphereGeometry(4.2, 12, 5, 0, TAU, 0, Math.PI / 2), '#7fd4c8', M(TW.x, TW.H + 4.6, TW.z));
  person(TW.x + 2, TW.H + 0.6, TW.z + 3, '#ff6b6b'); person(TW.x + 3.2, TW.H + 0.6, TW.z + 2.6, '#3fd4f0');

  // ---- 空中回廊：屋上と屋上をつなぐ橋。曲線は 2 次ベジエ
  const bez = (a, c, b, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [0, 1, 2].map(k => u * u * a[k] + 2 * u * t * c[k] + t * t * b[k]); });
  const bridge = (pts, w = 3.4) => { path(op, pts, w, 0.6, '#ffffff'); for (const s of [-1, 1]) { const off = pts.map((p, i) => { const q = pts[Math.min(i + 1, pts.length - 1)], r = pts[Math.max(i - 1, 0)], dx = q[0] - r[0], dz = q[2] - r[2], l = Math.hypot(dx, dz) || 1; return [p[0] - dz / l * s * w / 2, p[1] + 1.05, p[2] + dx / l * s * w / 2]; }); path(em, off, 0.1, 0.1, '#7fe3ff'); path(gl, off.map(p => [p[0], p[1] - 0.5, p[2]]), 0.06, 1, '#cfeaf5'); } return pts; };
  const BR = [
    bridge(bez([-30, RH.H + 0.6, -33], [-22, 20, -14], [-21.5, HALO.y + 0.4, -3])),                 // 空中研究室 → 輪の回廊
    bridge(bez([21.5, HALO.y + 0.4, -6], [30, 14.5, -12], [TW.x - 4.9, 15, TW.z])),                   // 輪の回廊 → 塔
    bridge(bez([TW.x + 1, TW.H + 0.3, TW.z - 6], [48, 28, -40], [TER[3].cx - 6, TER[3].y + 0.3, TER[3].cz + TER[3].rz - 3])),  // 塔の頂部 → 住宅の丘
    bridge(bez([-41, rhH(-41, -2) + 0.4, -2], [-30, 9, 14], [-21, HALO.y + 0.4, 8.5])),                // 研究棟の屋上 → 輪の回廊
  ];
  // 上下逆さの階段：塔への橋の下にぶら下がる
  for (let k = 0; k < 9; k++) { const p = along(BR[1], 0.35 + k * 0.03); op.add(new THREE.BoxGeometry(1.4, 0.35, 2.4), '#7fd4c8', M(p[0], p[1] - 1.3 - k * 0.4, p[2], -0.6)); }
  mover(t => along(BR[0], t * 0.03), '#ff9f43'); mover(t => along(BR[0], 1 - t * 0.025), '#b892ff'); mover(t => along(BR[2], t * 0.02), '#5b8def'); mover(t => along(BR[3], 0.5 + t * 0.03), '#7ee081');
  { const p = along(BR[2], 0.5); person(p[0] - 0.6, p[1], p[2], '#f78fb3'); person(p[0] + 0.6, p[1], p[2] + 0.3, '#ffd166'); }

  // ---- 商店街：広場の南西の縁から西へ曲がる路地。店は路地に面し、途中に小広場
  const alley = bez([-30, 0, 26], [-55, 0, 24], [-72, 0, 48], 16).concat(bez([-72, 0, 48], [-86, 0, 70], [-118, 0, 68], 12).slice(1));
  path(op, alley.map(p => [p[0], 0.06, p[2]]), 6, 0.12, '#f6efe2');
  for (let i = 1; i < alley.length; i += 2) { const [a, b] = [alley[i - 1], alley[i]]; seg(em, [a[0], 4.2, a[2]], [b[0], 4.4, b[2]], 0.05, 0.05, '#ffcf7a'); em.add(new THREE.SphereGeometry(0.25, 6, 4), '#ffd88a', M(b[0], 4.2, b[2])); }
  const SHOPS = [['パン屋', '#f6e3c6', '#d9825d'], ['書店', '#ffffff', '#1F4E79'], ['カフェ', '#e9d4bd', '#7cc35e'], ['花屋', '#fbe3e1', '#f78fb3'], ['購買（コンビニ）', '#eef6fb', '#3fd4f0'], ['郵便局', '#ffffff', '#ff6b6b'], ['ラジオ局', '#f2ecfa', '#8b6fd8'], ['図書館の集中個室', '#ffffff', '#ffd166'], ['ゲームセンター', '#f6f2e8', '#ff9f43'], ['サークル室', '#e9f3f6', '#22b3a6']];
  SHOPS.forEach(([, body, acc], k) => { const i = 2 + k * 2.3 | 0, a = alley[i], b = alley[i + 1], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz), s = k % 2 ? 1 : -1;
    const nx = -dz / l * s, nz = dx / l * s, x = a[0] + nx * 7.2, z = a[2] + nz * 7.2, ry = Math.atan2(-nx, -nz), h = 4 + (k % 3) * 1.6, w = 5.5 + (k % 2);
    op.add(new THREE.BoxGeometry(w, h, 6), body, M(x, h / 2, z, ry)); op.add(new THREE.BoxGeometry(w + 0.4, 0.5, 6.4).translate(0, h + 0.25, 0), k % 3 ? '#ffffff' : '#c98f58', M(x, 0, z, ry));
    gl.add(new THREE.BoxGeometry(w - 1.6, 2.4, 0.15).translate(0, 1.5, 3.05), '#bfe6f5', M(x, 0, z, ry));
    op.add(new THREE.BoxGeometry(w, 0.12, 1.6).rotateX(0.35).translate(0, 3.1, 3.7), acc, M(x, 0, z, ry)); em.add(new THREE.BoxGeometry(2, 0.5, 0.1).translate(0, h - 0.6, 3.06), acc, M(x, 0, z, ry));
    if (k === 2) for (const o of [-1.5, 1.5]) { op.add(new THREE.CylinderGeometry(0.6, 0.6, 0.08, 10).translate(o, 0.9, 5.2), '#ffffff', M(x, 0, z, ry)); person(x + Math.cos(ry) * o + Math.sin(ry) * 6, 0.06, z - Math.sin(ry) * o + Math.cos(ry) * 6, CAP[k + (o > 0 ? 1 : 3)], true); }
    if (k === 3) for (let j = 0; j < 4; j++) op.add(new THREE.BoxGeometry(0.8, 0.6, 0.8).translate(-1.8 + j * 1.2, 0.3, 3.9), ['#ff6b6b', '#ffd166', '#f78fb3', '#b892ff'][j], M(x, 0, z, ry));
    if (k === 6) op.add(new THREE.CylinderGeometry(0.08, 0.12, 7, 4).translate(1.5, h + 3.5, -1), '#dfe5ea', M(x, 0, z, ry)); });
  { const c = alley[16]; op.add(new THREE.CylinderGeometry(7, 7, 0.14, 24), '#f1e6d4', M(c[0], 0.07, c[2])); op.add(new THREE.CylinderGeometry(1.6, 1.8, 0.6, 12), '#dfe5ea', M(c[0], 0.3, c[2])); em.add(new THREE.CylinderGeometry(1.3, 1.3, 0.1, 12), '#8fdcf5', M(c[0], 0.62, c[2]));
    tree(c[0] + 4, c[2] - 3, 1.4); bench(c[0] - 3, 0.07, c[2] + 3.5, 0.6); person(c[0] - 3.6, 0.07, c[2] + 3.2, '#ff6b6b', true); person(c[0] - 2.4, 0.07, c[2] + 3.9, '#3fd4f0', true); person(c[0] + 2, 0.07, c[2] + 2, '#ffd166'); person(c[0] + 2.7, 0.07, c[2] + 2.8, '#7ee081'); }
  for (let i = 0; i < 6; i++) mover(t => { const p = along(alley, (i * 0.17 + t * 0.012 * (i % 2 ? 1 : -1))); return [p[0] + (i % 2 ? 1.2 : -1.2), 0.06, p[2]]; }, CAP[(i + 5) % 8]);

  // ---- 文化ホール：広場の南、片側が持ち上がった貝殻の屋根
  op.add(new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 1.25, 0, Math.PI / 2), '#ffffff', M(-18, 0, 66, 2.2, 24, 13, 16));
  gl.box(-34, 0, 64, -2, 7, 66, '#bfe6f5'); op.box(-36, 0, 50, 0, 0.3, 84, '#f4efe6');

  // ---- 湖：水面・底・岸の壁、水族館の水中トンネル、浮島、水上レストラン、温泉、観覧車
  const lake = Array.from({ length: 65 }, (_, i) => lakePt(i / 64 * TAU));
  for (let i = 1; i < lake.length; i++) seg(op, [lake[i - 1][0], -2.5, lake[i - 1][1]], [lake[i][0], -2.5, lake[i][1]], 0.6, 5, '#e6ebe8');
  const lshape = new THREE.Shape(lake.slice(0, 64).map(([x, z]) => new THREE.Vector2(x, -z)));
  op.add(new THREE.ShapeGeometry(lshape).rotateX(-Math.PI / 2), '#5fb8c8', M(0, -5, 0));
  const water = new THREE.Mesh(new THREE.ShapeGeometry(lshape).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#8fd8e8', transparent: true, opacity: 0.62, depthWrite: false }));
  water.position.y = -0.8; scene.add(water);
  const tun = [[12, -4.2, 80], [44, -4.2, 62], [70, -4.2, 46]];
  for (let i = 1; i < tun.length; i++) { const [a, b] = [tun[i - 1], tun[i]], L = Math.hypot(b[0] - a[0], b[2] - a[2]); gl.add(new THREE.CylinderGeometry(2.6, 2.6, L, 12, 1, true, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(-Math.atan2(b[2] - a[2], b[0] - a[0])), '#bff0ff', M((a[0] + b[0]) / 2, -4.6, (a[2] + b[2]) / 2)); em.add(new THREE.BoxGeometry(L, 0.1, 0.3).rotateY(-Math.atan2(b[2] - a[2], b[0] - a[0])), '#7fe3ff', M((a[0] + b[0]) / 2, -4.5, (a[2] + b[2]) / 2)); }
  for (let i = 0; i < 3; i++) { const p = along(tun, 0.2 + i * 0.25); person(p[0], -4.85, p[2] + i * 0.4, CAP[i + 1]); }
  op.add(new THREE.CylinderGeometry(9, 10, 5, 7, 1, false), '#ffffff', M(8, 2.5, 86, 0.2)); gl.add(new THREE.CylinderGeometry(9.2, 9.2, 2.8, 7, 1, true, -0.6, 2.2), '#a8ddf0', M(8, 2, 86, 0.2));   // 水族館の入口
  em.add(new THREE.BoxGeometry(6, 0.6, 0.1), '#3fd4f0', M(8, 4.2, 95.3));
  const isl = [[70, 46, 9, 7], [46, 40, 6, 5], [88, 70, 5, 4]];
  for (const [x, z, rx, rz] of isl) { ellCyl(op, x, z, rx, rz, -1.2, -0.3, '#e9e2d4', 16); ellCyl(op, x, z, rx - 0.4, rz - 0.4, -0.3, -0.15, '#a8d98a', 16); }
  op.add(new THREE.CylinderGeometry(6, 6, 0.4, 16), '#c98f58', M(70, 0, 46)); op.add(new THREE.CylinderGeometry(4, 4, 0.3, 16), '#ffffff', M(70, 4, 46)); gl.add(new THREE.CylinderGeometry(3.9, 3.9, 3.6, 16, 1, true), '#bfe6f5', M(70, 2.1, 46));   // 水上レストラン
  person(66, 0.2, 50, '#ff6b6b'); person(67, 0.2, 50.6, '#ffd166', true); person(73.5, 0.2, 49, '#b892ff');
  path(op, [[46, 0.1, 40], [58, 0.3, 43], [64, 0.1, 45]], 1.8, 0.3, '#c98f58'); path(op, [[30, 0.2, 26], [38, 0.2, 33], [43, 0.1, 38]], 1.8, 0.3, '#c98f58');
  tree(46, 40, 1.3); tree(88, 70, 1.1); tree(89, 69, 0.8);
  // 温泉：東の岸の木の段状屋根と露天の湯（湯気）
  for (let k = 0; k < 3; k++) op.box(100 + k * 3, 0, 32 + k * 2, 122 - k * 2, 3 + k * 2.2, 50 - k * 2, k ? '#c98f58' : '#d3a06c');
  op.box(96, 0, 52, 116, 0.5, 62, '#ab7a4e'); em.box(98, 0.5, 54, 114, 0.6, 60, '#7fe3e0');
  for (let i = 0; i < 6; i++) em.add(new THREE.IcosahedronGeometry(1 + i % 3 * 0.4, 0), '#ffffff', M(100 + i * 2.5, 1.6 + (i % 2) * 1.4, 56 + (i % 3)));
  person(104, 0.1, 57, '#ff9f43', true); person(108, 0.1, 58, '#7ee081', true);
  // 観覧車：南東の岬
  const wheel = new THREE.Group(); wheel.position.set(118, 24, 86); wheel.rotation.y = deg(45); scene.add(wheel);
  { const W = new Batch(); W.add(new THREE.TorusGeometry(19, 0.4, 4, 48), '#ffffff'); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; W.add(new THREE.BoxGeometry(19, 0.3, 0.3).translate(9.5, 0, 0).rotateZ(a), '#e6ebf0'); W.add(new THREE.BoxGeometry(2, 2.2, 2), CAP[i % 8], M(19 * Math.cos(a), 19 * Math.sin(a) - 1.4, 0)); }
    wheel.add(W.mesh(matOp)); }
  for (const s of [-1, 1]) seg(op, [118 + s * 6, 0, 86 + s * 6], [118, 24, 86], 1, 1, '#ffffff');

  // ---- 人工樹木：湖の西の岸と広場の東
  for (const [x, z, h, c] of [[10, 100, 24, '#b892ff'], [28, 103, 18, '#7fd4c8'], [-6, 96, 28, '#f7a8b8'], [86, 18, 22, '#ffd166']]) {
    op.add(new THREE.CylinderGeometry(0.8, 2.2, h, 6), '#e9eef3', M(x, h / 2, z)); op.add(new THREE.CylinderGeometry(7.5, 1.6, 3, 10, 1, true), c, M(x, h + 1.5, z));
    em.add(new THREE.TorusGeometry(7.3, 0.18, 3, 20).rotateX(Math.PI / 2), '#ffe7a8', M(x, h + 3.4, z)); }
  // 数学の彫刻の庭：広場の東の縁
  op.add(new THREE.TorusKnotGeometry(3.4, 0.7, 64, 6, 2, 3), '#f7a8b8', M(56, 6, 30)); op.add(new THREE.BoxGeometry(3, 3, 3), '#7fd4c8', M(48, 1.5, 38, 0.4)); op.add(new THREE.BoxGeometry(3, 3, 3).rotateX(0.6).rotateZ(0.6), '#ffd166', M(48, 7, 38));
  op.add(new THREE.OctahedronGeometry(2.4), '#b8a6f0', M(60, 9, 40)); person(52, 0, 34, '#5b8def'); person(53, 0, 35, '#ff6b6b');
  // 公園と遊具：湖の西
  op.add(new THREE.CylinderGeometry(5, 5, 0.2, 20), '#f2c094', M(-6, 0.1, 42)); op.add(new THREE.SphereGeometry(2, 10, 6, 0, TAU, 0, Math.PI / 2), '#ff8f7e', M(-6, 0.2, 42)); seg(op, [-10, 3, 38], [-14, 0.3, 34], 1.2, 0.3, '#ffd166'); person(-9, 0.2, 44, '#7ee081');

  // ---- 北の裾の施設：データタワー、ドローン基地、整備工房、競技場（空中の輪）、運動のコート
  op.add(new THREE.CylinderGeometry(4, 5.5, 42, 6), '#f4f7fa', M(-16, 21, -66)); gl.add(new THREE.CylinderGeometry(4.3, 5.8, 40, 6, 1, true), '#9fd6ec', M(-16, 21, -66)); em.add(new THREE.CylinderGeometry(4.2, 4.2, 0.6, 6), '#48d6ff', M(-16, 42.3, -66));
  op.add(new THREE.CylinderGeometry(1.5, 1.5, 14, 8), '#ffffff', M(-2, 7, -76)); op.add(new THREE.CylinderGeometry(9, 7, 1, 8), '#e6ebf0', M(-2, 14.5, -76)); for (let i = 0; i < 4; i++) em.add(new THREE.BoxGeometry(1, 0.3, 1), '#ffd166', M(-2 + 5 * Math.cos(i * 1.57), 15.4, -76 + 5 * Math.sin(i * 1.57)));
  op.box(-40, 0, -84, -22, 4.5, -72, '#dfe5ea'); op.box(-41, 4.5, -85, -21, 5, -71, '#ffffff'); gl.box(-39, 0.5, -72.1, -23, 3.6, -71.9, '#a8ddf0');
  for (let i = 0; i < 4; i++) em.add(new THREE.TorusGeometry(3, 0.3, 4, 20), CAP[i * 2], M(10 + i * 9, 6 + (i % 2) * 4, -52, 0.4));
  for (let i = 0; i < 5; i++) op.box(8 + i * 8, 0, -45, 11 + i * 8, 1 + i % 3, -42, STC[i % 4]);
  op.box(-10, 0, -100, 30, 0.1, -84, '#9fd27a'); op.box(-8, 0.1, -98, 28, 0.12, -86, '#d9825d'); op.box(-6, 0.12, -96, 26, 0.14, -88, '#9fd27a');
  person(4, 0.14, -92, '#ff6b6b'); person(12, 0.14, -90, '#3fd4f0');

  // ---- モノレール：研究の丘を貫き、宿舎の下をくぐり、湖の上を走る環状線（高さ 10 m）
  const mono = new THREE.CatmullRomCurve3([[-128, 18], [-92, -12], [-40, -56], [10, -34], [52, -28], [112, -6], [96, 60], [42, 82], [-12, 98], [-62, 84], [-126, 58]].map(([x, z]) => new THREE.Vector3(x, 10, z)), true);
  const MP = mono.getSpacedPoints(120).map(v => [v.x, v.y, v.z]);
  for (let i = 1; i < MP.length; i++) { const a = MP[i - 1], b = MP[i], ia = rhH(a[0], a[2]) > 10.5, ib = rhH(b[0], b[2]) > 10.5;
    if (!ia || !ib) { seg(op, a, b, 2.2, 0.8, '#ffffff'); seg(em, [a[0], 9.55, a[2]], [b[0], 9.55, b[2]], 2.3, 0.08, '#7fe3ff'); }
    if (ia !== ib) op.add(new THREE.TorusGeometry(4.6, 0.9, 4, 12, Math.PI), '#ffffff', M(b[0], 8.6, b[2], -Math.atan2(b[2] - a[2], b[0] - a[0]) + Math.PI / 2)); }   // トンネルの入口
  for (let i = 0; i < MP.length; i += 5) { const [x, , z] = MP[i], g = Math.max(groundH(x, z), inLake(x, z) ? -5 : 0); if (rhH(x, z) < 9) op.add(new THREE.CylinderGeometry(0.5, 0.7, 9.6 - g, 6), '#e6ebf0', M(x, (9.6 + g) / 2, z)); }
  const train = new THREE.InstancedMesh(new THREE.CapsuleGeometry(1.4, 7, 2, 8).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#000000' }), 3); scene.add(train);
  const trainStripe = new THREE.InstancedMesh(new THREE.BoxGeometry(9.6, 0.5, 3), new THREE.MeshBasicMaterial({ color: '#3fd4f0' }), 3); scene.add(trainStripe);

  // ---- 木：丘・段・岸。重ならない場所だけ
  for (let i = 0; i < 260; i++) { const x = -145 + R() * 290, z = -120 + R() * 228;
    if (Math.hypot(x, z) < 44 || inLake(x, z) || Math.hypot(x - 118, z - 86) < 8 || (x > 95 && z > 28 && z < 66)) continue;
    if (alley.some(p => Math.hypot(p[0] - x, p[2] - z) < 13) || Math.hypot(x - TW.x, z - TW.z) < 9) continue;
    const s = rhS(x, z), onTer = terH(x, z) > 0;
    if (s < 1 && (s > 0.42 ? R() < 0.25 : R() < 0.15)) tree(x, z, 0.8 + R() * 0.5);
    else if (onTer && R() < 0.35) tree(x, z, 0.7 + R() * 0.4);
    else if (s >= 1.05 && !onTer && R() < 0.45 && !(x > -45 && x < 0 && z > 45)) tree(x, z, 0.9 + R() * 0.7); }
  const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2.4, 0).translate(0, 4.4, 0), new THREE.MeshLambertMaterial({ flatShading: true }), trees.length);
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.25, 0.35, 2.6, 5).translate(0, 1.3, 0), new THREE.MeshLambertMaterial({ color: '#a07850' }), trees.length);
  trees.forEach((t, i) => { const m = M(t.x, t.y, t.z, R() * 3, t.s, t.s * (0.9 + R() * 0.4), t.s); crown.setMatrixAt(i, m); trunk.setMatrixAt(i, m); crown.setColorAt(i, new THREE.Color(t.c)); });
  scene.add(crown, trunk);

  // ---- 研究員：胴（カプセル）と大きな頭（球）を InstancedMesh で 2 回の描画にまとめる
  const body = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.34, 0.45, 2, 8).translate(0, 0.6, 0), new THREE.MeshLambertMaterial(), people.length);
  const head = new THREE.InstancedMesh(new THREE.SphereGeometry(0.4, 10, 6).translate(0, 1.5, 0), new THREE.MeshLambertMaterial({ color: '#fff6ec' }), people.length);
  people.forEach((p, i) => { body.setColorAt(i, new THREE.Color(p.c)); const m = M(p.x, p.y, p.z); body.setMatrixAt(i, m); head.setMatrixAt(i, m); });
  scene.add(body, head);

  // ---- 夜の光：窓の内側の暖色
  const glassMesh = gl.mesh(matGl), opMesh = op.mesh(matOp), emMesh = em.mesh(matEm);
  scene.add(opMesh, emMesh, glassMesh);

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  return {
    name: 'B 案：人工の丘と空中回廊の立体研究都市',
    bounds: [-150, -125, 150, 112, 40],
    zoom: { plaza: [-18, -10, 14, 18, 16], hill: [50, -80, 90, -40, 22], alley: [-80, 18, -40, 54, 6], bridge: [-44, -40, -14, -6, 26] },
    stats: () => ({ trees: trees.length, people: people.length }),
    tick(t) {
      rings[0].rotation.z = t * 0.25; rings[1].rotation.z = -t * 0.18; rings[1].rotation.y = Math.sin(t * 0.2) * 0.2;
      wheel.rotation.z = t * 0.05;
      for (let k = 0; k < 3; k++) { const u = ((t * 0.012 - k * 0.0085) % 1 + 1) % 1, p = mono.getPointAt(u), d = mono.getTangentAt(u);
        q.setFromAxisAngle(up, -Math.atan2(d.z, d.x)); m4.compose(v.set(p.x, p.y + 1.8, p.z), q, one); train.setMatrixAt(k, m4); m4.compose(v.set(p.x, p.y + 1.5, p.z), q, one); trainStripe.setMatrixAt(k, m4); }
      train.instanceMatrix.needsUpdate = trainStripe.instanceMatrix.needsUpdate = true;
      for (const mv of movers) { const [x, y, z] = mv.f(t); m4.makeTranslation(x, y + Math.abs(Math.sin(t * 6 + mv.i)) * 0.08, z); body.setMatrixAt(mv.i, m4); head.setMatrixAt(mv.i, m4); }
      body.instanceMatrix.needsUpdate = head.instanceMatrix.needsUpdate = true;
    },
    setNight(n) {
      matGl.emissive.set(n ? '#ffb85c' : '#000000'); matGl.opacity = n ? 0.8 : 0.45; ringMat.emissive.set(n ? '#2a6f8f' : '#000000');
      train.material.emissive.set(n ? '#556677' : '#000000'); water.material.color.set(n ? '#2b5f86' : '#8fd8e8'); ground.material.color.set(n ? '#9aa6b8' : '#e6efdc');
    },
  };
}
