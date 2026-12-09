// 非公開：A 案「曲線的なリング型研究都市」の構想図。1 単位 = 1 m、x 東・z 南・y 上。殻は lab/concepts.html
// 骨格：研究街区は 1 本の環状の建築（一部が持ち上がり、南東で地面に潜る）。中央に情報コア。外側に段々の丘・路地の商店街・運河。
import { Batch, lambert, M, rng } from '../renewal/campus.js';

export async function build(scene, { THREE }) {
  const D = Math.PI / 180, V3 = (x, y, z) => new THREE.Vector3(x, y, z), side = THREE.DoubleSide;
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), bump = (t, c, s) => Math.exp(-((wrap(t - c * D) / (s * D)) ** 2));
  const pol = (th, r) => ({ x: r * Math.cos(th * D), z: r * Math.sin(th * D) });

  // ---- 材質（描画の回数を抑えるため、色は頂点に持たせて材質ごとに 1 つにまとめる）
  const mOp = lambert({ side }), mBand = lambert({ side }), mLit = new THREE.MeshBasicMaterial({ vertexColors: true, side });
  const mGlass = lambert({ side, transparent: true, opacity: 0.42, depthWrite: false, flatShading: false });
  const mWater = lambert({ transparent: true, opacity: 0.74, depthWrite: false, flatShading: false });
  const op = new Batch(), band = new Batch(), glass = new Batch(), water = new Batch(), lit = new Batch(), lamps = [];
  const C = { white: '#fbfbf9', stone: '#e9e4da', wall: '#d8d2c6', path: '#e7dfd2', lawn: '#e0eed2', roof: '#b3d78f', wood: '#cf9f6e', glass: '#a9d8ec', metal: '#c9d0d6', water: '#8fd0e2' };

  // 中心線 cs に沿って断面 profs（[u 外向き, v 上向き] の並び）を掃引する。closed：環、loop：断面を閉じる、cap：両端をふさぐ
  function sweep(cs, profs, { closed = false, loop = true, cap = false } = {}) {
    if (typeof profs[0][0] === 'number') profs = cs.map(() => profs);
    const N0 = cs.length;
    let ns = cs.map((c, i) => { const a = cs[closed ? (i - 1 + N0) % N0 : Math.max(i - 1, 0)], b = cs[closed ? (i + 1) % N0 : Math.min(i + 1, N0 - 1)]; const tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz) || 1; return [tz / l, -tx / l]; });
    if (cap && !closed) { const z = p => p.map(() => [0, 0]); cs = [cs[0], ...cs, cs[N0 - 1]]; ns = [ns[0], ...ns, ns[N0 - 1]]; profs = [z(profs[0]), ...profs, z(profs[N0 - 1])]; }
    const N = cs.length, K = profs[0].length, pos = new Float32Array(N * K * 3), idx = [];
    cs.forEach((c, i) => profs[i].forEach(([u, v], k) => pos.set([c.x + ns[i][0] * u, c.y + v, c.z + ns[i][1] * u], (i * K + k) * 3)));
    for (let i = 0; i < (closed ? N : N - 1); i++) for (let k = 0; k < (loop ? K : K - 1); k++) { const i2 = (i + 1) % N, k2 = (k + 1) % K; idx.push(i * K + k, i2 * K + k, i2 * K + k2, i * K + k, i2 * K + k2, i * K + k2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  // 2 点を結ぶ柱
  const strut = (b, a, c, r0, r1, color, seg = 6) => { const d = V3(c.x - a.x, c.y - a.y, c.z - a.z), L = d.length(), g = new THREE.CylinderGeometry(r1, r0, L, seg); g.translate(0, L / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V3(0, 1, 0), d.normalize())); g.translate(a.x, a.y, a.z); return b.add(g, color); };
  const flat = (shape, y) => new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2).translate(0, y, 0);
  const toShape = (pts, Cls = THREE.Shape) => new Cls(pts.map(p => new THREE.Vector2(p.x, -p.z)));
  const disc = (b, x, y, z, r, color, seg = 32) => b.add(new THREE.CircleGeometry(r, seg).rotateX(-Math.PI / 2), color, M(x, y, z));
  const cyl = (b, x, y, z, r, h, color, seg = 16, r2 = r) => b.add(new THREE.CylinderGeometry(r2, r, h, seg).translate(0, h / 2, 0), color, M(x, y, z));
  const ribbon = (pts, w, color = C.path, y = 0.06) => op.add(sweep(pts.map(p => ({ x: p.x, y: p.y ?? y, z: p.z })), [[-w / 2, 0], [w / 2, 0]], { loop: false }), color);

  // ================= 研究リング：半径・高さ・幅・厚さが角度で変わる 1 本の建築
  const RING = th => {
    const R = 75 + 8 * Math.cos(th - 200 * D) + 4 * Math.cos(3 * th);
    return { th, R, x: R * Math.cos(th), z: R * Math.sin(th), yc: 13 + 21 * Math.cos(th - 225 * D),
      w: 14 + 12 * bump(th, 180, 14) + 6 * bump(th, 275, 10) + 5 * bump(th, 0, 12) + 4 * bump(th, 110, 10),
      h: 10.5 + 4 * bump(th, 180, 14) + 2 * bump(th, 275, 10) + 2 * bump(th, 0, 12) };
  };
  const SH = 0.35; // 断面を中心側へ傾ける（外壁が斜めに立つ）
  const se = (r, a) => { const c = Math.cos(a), s = Math.sin(a), v = r.h / 2 * Math.sign(s) * Math.abs(s) ** 0.55; return [r.w / 2 * Math.sign(c) * Math.abs(c) ** 0.55 - v * SH, v]; };
  const NR = 192, rs = Array.from({ length: NR }, (_, i) => RING(i / NR * 2 * Math.PI)), rc = rs.map(r => ({ x: r.x, y: r.yc, z: r.z }));
  op.add(sweep(rc, rs.map(r => Array.from({ length: 16 }, (_, k) => se(r, k / 16 * 2 * Math.PI))), { closed: true }), C.white);
  { const sub = rs.filter(r => r.th > 125 * D && r.th < 325 * D); // 屋上庭園は持ち上がった区間のみ。残りは白い屋根に木の遊歩道
    op.add(sweep(sub.map(r => ({ x: r.x, y: r.yc, z: r.z })), sub.map(r => [[-r.w * 0.3 - r.h * SH / 2, r.h / 2 + 0.06], [r.w * 0.3 - r.h * SH / 2, r.h / 2 + 0.06]]), { loop: false }), C.roof);
    op.add(sweep(rc, rs.map(r => [[-1.2 - r.h * SH / 2, r.h / 2 + 0.1], [1.2 - r.h * SH / 2, r.h / 2 + 0.1]]), { closed: true, loop: false }), C.wood); }
  const off = (p, d) => [p[0] + d, p[1]];
  band.add(sweep(rc, rs.map(r => [off(se(r, -0.32), 0.12), off(se(r, 0.3), 0.12)]), { closed: true, loop: false }), C.glass);              // 外周の窓の帯
  band.add(sweep(rc, rs.map(r => [off(se(r, Math.PI - 0.3), -0.12), off(se(r, Math.PI + 0.32), -0.12)]), { closed: true, loop: false }), C.glass); // 中庭側の窓の帯
  op.add(sweep(rc, rs.map(r => [off(se(r, -0.5), 0.14), off(se(r, -0.42), 0.14)]), { closed: true, loop: false }), C.wood); // 床の木の帯
  // 持ち上がった区間を支える V 字の柱
  for (let a = 0; a < 360; a += 11) { const r = RING(a * D), bot = r.yc - r.h / 2; if (bot < 4) continue; const n = [Math.cos(a * D), Math.sin(a * D)];
    for (const s of [-1, 1]) strut(op, V3(r.x + n[0] * s * 1.2, 0, r.z + n[1] * s * 1.2), V3(r.x + n[0] * s * r.w * 0.28 + n[0] * bot * SH * 0.2, bot + 0.6, r.z + n[1] * s * r.w * 0.28), 0.55, 0.9, '#f0f0ed'); }
  // 昇降塔（ガラスの円筒）
  for (const a of [160, 250, 300]) { const r = RING(a * D), bot = r.yc - r.h / 2; cyl(glass, r.x, 0, r.z, 2.6, bot + 0.5, '#bfe6f3'); cyl(op, r.x, 0, r.z, 2.9, 0.4, C.metal); }
  // 没入型可視化ドーム：リングが貫く白い多面体の球
  const SP = RING(200 * D); op.add(new THREE.IcosahedronGeometry(11, 1), '#f6f6f3', M(SP.x, SP.yc + 1, SP.z)); lit.add(new THREE.TorusGeometry(11.2, 0.3, 4, 40).rotateX(Math.PI / 2), '#9ff0ff', M(SP.x, SP.yc + 1, SP.z));
  // せり出した空中研究室（柱なしで外へ 14 m 張り出す）
  const PD = RING(245 * D); { const g = new THREE.CapsuleGeometry(3.6, 12, 4, 12).rotateZ(Math.PI / 2).rotateY(-245 * D), n = [Math.cos(245 * D), Math.sin(245 * D)], k = PD.w / 2 + 6;
    op.add(g, '#ffffff', M(PD.x + n[0] * k, PD.yc + 1.5, PD.z + n[1] * k)); band.add(new THREE.CylinderGeometry(3.7, 3.7, 9, 14, 1, true).rotateZ(Math.PI / 2).rotateY(-245 * D), C.glass, M(PD.x + n[0] * (k + 1), PD.yc + 2, PD.z + n[1] * (k + 1))); }
  // 図書館の屋上テラス（リングの幅が 26 m に膨らむ区間）
  const LB = RING(180 * D);

  // ================= 地面：運河と掘り下げた広場は穴にする
  const canalC = th => 155 + 10 * Math.sin(3 * th), canalW = th => 7 + 18 * bump(th, 115, 14);
  const canalIn = [], canalOut = [];
  for (let a = 5; a <= 175; a += 2.5) { const t = a * D, c = canalC(t), w = canalW(t); canalOut.push(pol(a, c + w)); canalIn.push(pol(a, c - w)); }
  const canalPoly = [...canalOut, ...canalIn.reverse()];
  const PL = RING(45 * D), PR = 30; // 掘り下げた広場（リングが潜る場所）
  const circ = (x, z, r, n = 48) => Array.from({ length: n }, (_, i) => ({ x: x + r * Math.cos(i / n * 2 * Math.PI), z: z + r * Math.sin(i / n * 2 * Math.PI) }));
  const ground = toShape([{ x: -1500, z: -1500 }, { x: 1500, z: -1500 }, { x: 1500, z: 1500 }, { x: -1500, z: 1500 }]);
  ground.holes.push(toShape(circ(PL.x, PL.z, PR), THREE.Path), toShape(canalPoly, THREE.Path));
  op.add(flat(ground, 0), '#f3f2ee');
  disc(op, 0, 0.03, 0, 52, C.lawn, 64); // リングの中庭の芝
  // 運河：水面・底・護岸
  const canalShape = toShape(canalPoly); water.add(flat(canalShape, -1), C.water); op.add(flat(canalShape, -3.4), '#b9ddd8');
  const wall = (poly, y0, y1, color) => { const p = []; poly.forEach((a, i) => { const b = poly[(i + 1) % poly.length]; p.push(a.x, y0, a.z, b.x, y0, b.z, b.x, y1, b.z, a.x, y0, a.z, b.x, y1, b.z, a.x, y1, a.z); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); op.add(g, color); };
  wall(canalPoly, -3.4, 0.5, C.wall); // 護岸は地面より 0.5 m 高い縁
  // 掘り下げた広場：4 段の客席（空中リングの下の段々の座席）
  for (let k = 1; k <= 5; k++) { const r0 = PR - 4 * (k - 1), r1 = k < 5 ? PR - 4 * k : 0, y = -2 * k;
    op.add(new THREE.CylinderGeometry(r0, r0, 2, 48, 1, true).translate(0, y + 1, 0), C.wall, M(PL.x, 0, PL.z));
    op.add(new THREE.RingGeometry(r1, r0, 48).rotateX(-Math.PI / 2), k < 5 ? C.stone : '#ece6da', M(PL.x, y, PL.z)); }
  lit.add(new THREE.TorusGeometry(PR - 0.3, 0.12, 3, 48).rotateX(Math.PI / 2), '#ffe3a3', M(PL.x, 0.1, PL.z));

  // ================= 情報コア：光の柱・回転する 5 本の環・浮遊カプセル・空中庭園
  cyl(op, 0, 0, 0, 24, 0.6, '#efeee8', 40); water.add(new THREE.CircleGeometry(21, 40).rotateX(-Math.PI / 2), '#86cfe4', M(0, 0.65, 0));
  cyl(op, 0, 0, 0, 5, 3, '#ffffff', 16, 4); // 柱の台座
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 90, 12, 1, true).translate(0, 45, 0), new THREE.MeshBasicMaterial({ color: '#c9f6ff' }));
  const glow = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 4.6, 90, 16, 1, true).translate(0, 45, 0), new THREE.MeshBasicMaterial({ color: '#7fe8ff', transparent: true, opacity: 0.18, depthWrite: false, blending: THREE.AdditiveBlending, side }));
  scene.add(pillar, glow);
  const mRing = new THREE.MeshLambertMaterial({ color: '#ece6d6' });
  const rings = [[9, 0.7, 14, 0.35, 0.25], [13, 0.6, 22, -0.5, -0.18], [18, 0.8, 31, 0.7, 0.12], [24, 1.0, 25, 0.22, -0.08], [11, 0.5, 44, -0.4, 0.3]].map(([r, tb, y, tilt, sp]) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(r, tb, 6, 72).rotateX(Math.PI / 2), mRing); m.position.y = y; m.rotation.order = 'YXZ'; m.rotation.x = tilt; m.userData.sp = sp; scene.add(m); return m; });
  const caps = Array.from({ length: 14 }, (_, i) => ({ r: 17 + (i * 7) % 15, y: 12 + (i * 11) % 40, a: i * 0.9, v: 0.05 + (i % 3) * 0.025 }));
  const capMesh = new THREE.InstancedMesh(new THREE.CapsuleGeometry(1.2, 2.2, 3, 10), new THREE.MeshLambertMaterial({ color: '#ffffff' }), caps.length); scene.add(capMesh);
  const gb = new Batch(), gardens = [[8, -10, 18, 7], [-12, -5, 30, 8], [4, 10, 42, 6]];
  for (const [x, z, y, r] of gardens) { gb.add(new THREE.CylinderGeometry(r, r * 0.25, r * 0.9, 9).translate(0, -r * 0.45, 0), '#f4f1ea', M(x, y, z)); gb.add(new THREE.CircleGeometry(r * 0.98, 9).rotateX(-Math.PI / 2), C.roof, M(x, y + 0.02, z));
    for (let i = 0; i < 5; i++) gb.add(new THREE.IcosahedronGeometry(1.3, 0), ['#7fbf6a', '#9fd27a', '#6aae63'][i % 3], M(x + Math.cos(i * 1.3) * r * 0.55, y + 1.4, z + Math.sin(i * 1.3) * r * 0.55)); }
  const gardenMesh = gb.mesh(lambert()); scene.add(gardenMesh);
  // 空中連絡橋：リングの中庭側から空中庭園へ
  const bridge = (a, b, sag) => { const cs = Array.from({ length: 25 }, (_, i) => { const t = i / 24; return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t), z: a.z + (b.z - a.z) * t }; });
    op.add(sweep(cs, [[-1.6, 0], [1.6, 0], [1.6, -0.6], [-1.6, -0.6]], { cap: true }), '#f5f5f2'); glass.add(sweep(cs, [[1.5, 0], [1.5, 1.1]], { loop: false }), '#cfeaf5'); glass.add(sweep(cs, [[-1.5, 0], [-1.5, 1.1]], { loop: false }), '#cfeaf5'); return cs; };
  const inner = (a, dy = 0) => { const r = RING(a * D), k = r.R - r.w / 2 + 1; return { x: k * Math.cos(a * D), y: r.yc + dy, z: k * Math.sin(a * D) }; };
  const br1 = bridge(inner(250), { x: -12 - 7, y: 30, z: -5 }, 2), br2 = bridge(inner(292), { x: 8 + 3, y: 18, z: -10 - 6 }, 1.5); bridge(inner(165), { x: -12 - 7, y: 30, z: -5 + 3 }, 2.5);
  // 中庭の曲がった小道（核から 4 方向へ渦を巻いてリングへ）
  for (const a0 of [30, 120, 210, 300]) ribbon(Array.from({ length: 30 }, (_, i) => pol(a0 + 70 * i / 29, 24 + 30 * i / 29)), 3.2);

  // ================= モノレール：リングを 2 か所で貫通し、核の脇と運河の上を通る
  const cr = (a, R) => { const r = RING(a * D); return V3(r.x, r.yc, r.z); };
  const mpts = [cr(135), V3(-100, 9, 95), ...[150, 120, 90, 60, 30].map(a => { const p = pol(a, canalC(a * D)); return V3(p.x, 8, p.z); }), V3(186, 9, 0), V3(192, 10, -95), V3(140, 10, -185), V3(55, 10, -140), cr(315), V3(16, 11, 16)];
  const curve = new THREE.CatmullRomCurve3(mpts, true, 'centripetal'), tp = curve.getSpacedPoints(420).slice(0, 420);
  op.add(sweep(tp, [[-0.9, -0.6], [0.9, -0.6], [0.9, 0.25], [-0.9, 0.25]], { closed: true }), '#e2e6ea');
  lit.add(sweep(tp.map(p => ({ x: p.x, y: p.y + 0.27, z: p.z })), [[-0.25, 0], [0.25, 0]], { closed: true, loop: false }), '#7fe8ff');
  const ringBand = (x, z) => { const th = Math.atan2(z, x), r = RING(th); return Math.abs(Math.hypot(x, z) - r.R) - r.w / 2; };
  let wasIn = ringBand(tp[0].x, tp[0].z) < 0;
  tp.forEach((p, i) => { const isIn = ringBand(p.x, p.z) < 0, q = tp[(i + 1) % tp.length];
    if (isIn !== wasIn) op.add(new THREE.BoxGeometry(0.8, 5.5, 6.5), '#2a3a4c', M(p.x, p.y + 1, p.z, -Math.atan2(q.z - p.z, q.x - p.x))); // 貫通口
    else if (!isIn && i % 9 === 0 && Math.hypot(p.x, p.z) > 26) strut(op, V3(p.x, -1, p.z), V3(p.x, p.y - 0.6, p.z), 0.7, 0.5, '#eef0f2', 8);
    wasIn = isIn; });
  const train = new THREE.InstancedMesh(new THREE.CapsuleGeometry(1.35, 6, 3, 10).rotateX(Math.PI / 2).translate(0, 1.6, 0), new THREE.MeshLambertMaterial({ color: '#ffffff' }), 4); scene.add(train);
  const nearTrack = (x, z, d = 5) => tp.some(p => Math.abs(p.x - x) < d && Math.abs(p.z - z) < d);

  // ================= 住宅の段々の丘（北東）：中心をずらした楕円の段を 6 段重ねる
  const HX = 112, HZ = -112, lv = i => ({ cx: HX + i * 3, cz: HZ - i * 2, rx: 62 - i * 8.5, rz: 52 - i * 7, y: (i + 1) * 3.2 });
  for (let i = 0; i < 6; i++) { const L = lv(i); op.add(new THREE.CylinderGeometry(1, 1, 3.2, 44, 1, true).translate(0, L.y - 1.6, 0), i % 2 ? '#e4dccd' : '#dcd2c0', new THREE.Matrix4().makeScale(L.rx, 1, L.rz).premultiply(M(L.cx, 0, L.cz)));
    op.add(new THREE.CircleGeometry(1, 44).rotateX(-Math.PI / 2), i === 5 ? '#cfe6b5' : '#d6ebc0', new THREE.Matrix4().makeScale(L.rx, 1, L.rz).premultiply(M(L.cx, L.y, L.cz))); }
  const hillY = (x, z) => { for (let i = 5; i >= 0; i--) { const L = lv(i); if (((x - L.cx) / L.rx) ** 2 + ((z - L.cz) / L.rz) ** 2 < 1) return L.y; } return 0; };
  const onLv = (i, t, inset) => { const L = lv(i); return { x: L.cx + (L.rx - inset) * Math.cos(t * D), z: L.cz + (L.rz - inset) * Math.sin(t * D), y: L.y }; };
  // 宿舎：丘の南西の段に沿って曲がる、3 段に後退する建物
  const dorm = Array.from({ length: 24 }, (_, i) => onLv(0, 102 + 70 * i / 23, 7));
  op.add(sweep(dorm, [[-5, 0], [4.5, 0], [4.5, 3.4], [1.5, 3.4], [1.5, 6.8], [-1.5, 6.8], [-1.5, 10.2], [-5, 10.2]], { cap: true }), '#f6f1e8');
  for (const [u, v] of [[4.6, 1.2], [1.6, 4.6], [-1.4, 8]]) { op.add(sweep(dorm.slice(1, -1), [[u, v - 0.9], [u + 0.9, v - 0.9]], { loop: false }), C.wood); band.add(sweep(dorm.slice(1, -1), [[u, v], [u, v + 1.4]], { loop: false }), C.glass); }
  // 戸建て 10 棟：屋根の形と色を棟ごとに変える
  const houseAt = [[0, -30], [0, 10], [1, -20], [1, 25], [1, 65], [2, -5], [2, 40], [2, 85], [3, 15], [3, 60]];
  const hcol = ['#ffffff', '#f3d9b8', '#d9e8f2', '#f2d4d4', '#e2efd6', '#fff3c9', '#e7defa', '#f5e6d6', '#d7efe9', '#ffffff'];
  houseAt.forEach(([i, t], k) => { const p = onLv(i, t, 4.6), ry = -Math.atan2(Math.sin(t * D) * lv(i).rx, Math.cos(t * D) * lv(i).rz) + Math.PI / 2, m = M(p.x, p.y, p.z, ry), st = k % 5;
    const add = (g, c) => op.add(g, c, m.clone());
    add(new THREE.BoxGeometry(6, 3.2, 5).translate(0, 1.6, 0), hcol[k]);
    if (st === 0) add(new THREE.CylinderGeometry(2.6, 2.6, 6.2, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).translate(0, 3.2, 0).scale(1, 0.7, 1), '#9aa9b6'); // かまぼこ屋根
    if (st === 1) add(new THREE.BoxGeometry(6.4, 0.35, 5.6).rotateX(0.32).translate(0, 4.0, 0), C.wood); // 片流れ屋根
    if (st === 2) add(new THREE.BoxGeometry(6.2, 0.4, 5.2).translate(0, 3.4, 0), C.roof); // 屋上庭園
    if (st === 3) add(new THREE.SphereGeometry(2.6, 10, 5, 0, 2 * Math.PI, 0, Math.PI / 2).translate(0, 3.2, 0), '#ffffff'); // ドーム
    if (st === 4) add(new THREE.CylinderGeometry(0.01, 4.3, 2.4, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.82).translate(0, 4.4, 0), '#d98f6a'); // 寄棟
    lit.add(new THREE.BoxGeometry(3.4, 1.1, 0.1).translate(0, 1.7, 2.56), '#ffd58a', m.clone()); });
  // 代表の家：頂上の円い木の家と庭
  const TOP = lv(5); cyl(op, TOP.cx - 3, TOP.y, TOP.cz + 2, 5, 3.6, C.wood, 14); cyl(op, TOP.cx - 3, TOP.y + 3.6, TOP.cz + 2, 7, 0.5, '#ffffff', 14); band.add(new THREE.CylinderGeometry(5.05, 5.05, 1.6, 14, 1, true).translate(0, 1.9, 0), C.glass, M(TOP.cx - 3, TOP.y, TOP.cz + 2));
  // 丘を上る階段
  { const a = onLv(0, 60, -1), b = { x: TOP.cx + 4, z: TOP.cz + 8 }; for (let s = 0; s < 40; s++) { const t = s / 40, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = hillY(x, z); op.add(new THREE.BoxGeometry(3, 0.4, 1.6), C.stone, M(x, y + 0.2, z, -Math.atan2(b.z - a.z, b.x - a.x) + Math.PI / 2)); } }

  // ================= 路地の商店街（東）：蛇行する歩行者路と小広場
  const AL = s => { const t = (-25 + 80 * s) * D, r = 112 + 8 * Math.sin(s * 2 * Math.PI * 2.5); return { x: r * Math.cos(t), z: r * Math.sin(t) }; };
  const alley = Array.from({ length: 80 }, (_, i) => AL(i / 79)); ribbon(alley, 5, '#e8dccb');
  const AP = AL(0.5); disc(op, AP.x, 0.08, AP.z, 10, '#ece2d2', 28); cyl(op, AP.x, 0, AP.z, 2.4, 0.7, C.stone, 14); water.add(new THREE.CircleGeometry(2.1, 14).rotateX(-Math.PI / 2), C.water, M(AP.x, 0.72, AP.z));
  const named = { 0.1: ['パン屋', '#f2b84b'], 0.2: ['書店', '#7c9fd6'], 0.3: ['カフェ', '#9a6a4a'], 0.62: ['花屋', '#e98aa8'], 0.7: ['コンビニ', '#3fb7a8'], 0.8: ['郵便局', '#e05a4f'], 0.9: ['ラジオ局', '#8b6fd8'] };
  const R = rng(17);
  for (let s = 0.03; s < 0.99; s += 0.034) { if (Math.abs(s - 0.5) < 0.07) continue;
    const a = AL(s), b = AL(s + 0.005), tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz), n = [tz / l, -tx / l], ry = -Math.atan2(tz, tx);
    for (const sd of [-1, 1]) { if (R() < 0.18) continue; const w = 5 + R() * 2.5, d = 5 + R() * 1.5, h = 3.6 + R() * 3.4, x = a.x + n[0] * sd * (2.5 + 0.8 + d / 2), z = a.z + n[1] * sd * (2.5 + 0.8 + d / 2), m = M(x, 0, z, ry);
      const key = Object.keys(named).find(k => Math.abs(k - s) < 0.017 && sd === 1), col = key ? '#ffffff' : ['#f6efe4', '#ffffff', '#eadbc8', '#f1e4d7', '#e3ecef'][Math.floor(R() * 5)];
      op.add(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), col, m.clone());
      const roof = Math.floor(R() * 3);
      if (roof === 0) { const rr = d / Math.sqrt(3) * 1.05; op.add(new THREE.CylinderGeometry(rr, rr, w + 0.4, 3).rotateY(Math.PI / 2).rotateZ(Math.PI / 2).scale(1, 0.7, 1).translate(0, h + rr * 0.35, 0), '#c97b5a', m.clone()); }
      if (roof === 1) op.add(new THREE.BoxGeometry(w + 0.3, 0.3, d + 0.3).translate(0, h + 0.15, 0), C.roof, m.clone());
      op.add(new THREE.BoxGeometry(w * 0.8, 0.15, 1.3).rotateX(-sd * 0.25).translate(0, 2.7, -sd * (d / 2 + 0.6)), key ? named[key][1] : ['#ff8f7e', '#ffd166', '#6ccaf2', '#9fd27a'][Math.floor(R() * 4)], m.clone()); // 日よけ
      lit.add(new THREE.BoxGeometry(w * 0.7, 1.6, 0.1).translate(0, 1.2, -sd * (d / 2 + 0.06)), '#ffd58a', m.clone());
      if (key === '0.9') cyl(op, x, h, z, 0.25, 14, '#e05a4f', 6, 0.1); } }
  // 路地の小広場のベンチと木
  for (let i = 0; i < 4; i++) op.add(new THREE.BoxGeometry(2.4, 0.45, 0.7).translate(0, 0.45, 0), C.wood, M(AP.x + Math.cos(i * 1.57 + 0.4) * 6.5, 0, AP.z + Math.sin(i * 1.57 + 0.4) * 6.5, -(i * 1.57 + 0.4) + Math.PI / 2));

  // ================= 運河と水族館（南）：ガラスの半球・水中トンネル・浮島・水上レストラン
  const LG = pol(115, canalC(115 * D));
  glass.add(new THREE.SphereGeometry(14, 20, 10, 0, 2 * Math.PI, 0, Math.PI / 2), '#6fc3e3', M(LG.x, -3.4, LG.z)); op.add(new THREE.TorusGeometry(13.9, 0.5, 4, 32).rotateX(Math.PI / 2), '#ffffff', M(LG.x, -0.6, LG.z)); cyl(op, LG.x, 10.2, LG.z, 2.2, 0.8, '#ffffff', 12); // 水面下から立ち上がるガラスの半球
  for (let i = 0; i < 6; i++) op.add(new THREE.TorusGeometry(14.05, 0.18, 3, 20, Math.PI).rotateY(i * Math.PI / 6), '#ffffff', M(LG.x, -3.4, LG.z));
  { const a = pol(115, 118), b = pol(115, canalC(115 * D) - 13); glass.add(sweep([{ x: a.x, y: -2.2, z: a.z }, { x: b.x, y: -2.2, z: b.z }], Array.from({ length: 10 }, (_, k) => [1.7 * Math.cos(k / 10 * 2 * Math.PI), 1.7 * Math.sin(k / 10 * 2 * Math.PI)])), '#bdeaf7');
    const c = pol(115, canalC(115 * D) + 13), d = pol(140, canalC(140 * D)); glass.add(sweep([{ x: c.x, y: -2.2, z: c.z }, { x: (c.x + d.x) / 2 - 6, y: -2.2, z: (c.z + d.z) / 2 + 8 }, { x: d.x, y: -2.2, z: d.z }], Array.from({ length: 10 }, (_, k) => [1.7 * Math.cos(k / 10 * 2 * Math.PI), 1.7 * Math.sin(k / 10 * 2 * Math.PI)])), '#bdeaf7'); }
  for (const [a, r, s] of [[128, 168, 6], [104, 170, 4.5], [121, 140, 3.5]]) { const p = pol(a, r); cyl(op, p.x, -1.6, p.z, s, 1.9, '#efe8da', 14); disc(op, p.x, 0.32, p.z, s - 0.4, '#cfe8b4', 14); }
  // 水上レストラン：運河の内岸から張り出す木の床と曲面の屋根
  const RS = pol(100, canalC(100 * D) - canalW(100 * D) + 2), rsr = -100 * D + Math.PI / 2;
  op.add(new THREE.BoxGeometry(16, 0.5, 10).translate(0, 0.25, 0), C.wood, M(RS.x, 0, RS.z, rsr));
  op.add(new THREE.BoxGeometry(3.4, 0.3, 9).translate(7, 3.6, 0), '#ffffff', M(RS.x, 0, RS.z, rsr)); for (const [u, v] of [[5.5, -4], [5.5, 4], [8.5, -4], [8.5, 4]]) op.add(new THREE.CylinderGeometry(0.15, 0.15, 3.2, 5).translate(u, 2.1, v), '#ffffff', M(RS.x, 0, RS.z, rsr)); // 片側だけの白い屋根
  const tables = [[-4, -2], [0, -2], [4, -2], [-2, 2], [2, 2]].map(([u, v]) => { const c = Math.cos(rsr), s = Math.sin(rsr); return { x: RS.x + u * c + v * s, z: RS.z - u * s + v * c }; });
  for (const t of tables) cyl(op, t.x, 0.5, t.z, 0.6, 0.75, '#ffffff', 8);
  // 運河の橋（2 本、弧を描く）
  for (const a of [75, 140]) { const p0 = pol(a, canalC(a * D) - canalW(a * D) - 4), p1 = pol(a, canalC(a * D) + canalW(a * D) + 4);
    op.add(sweep(Array.from({ length: 13 }, (_, i) => { const t = i / 12; return { x: p0.x + (p1.x - p0.x) * t, y: 0.1 + 2.2 * Math.sin(Math.PI * t), z: p0.z + (p1.z - p0.z) * t }; }), [[-1.6, 0], [1.6, 0], [1.6, -0.5], [-1.6, -0.5]], { cap: true }), '#ffffff'); }
  // 温泉：運河の北岸の木の湯屋と露天の湯
  const ON = pol(75, 127); op.add(new THREE.BoxGeometry(18, 4, 10).translate(0, 2, 0), '#d7a670', M(ON.x - 4, 0, ON.z - 4, -0.3));
  op.add(new THREE.CylinderGeometry(7, 7, 20, 12, 1, true, -0.9, 1.8).rotateZ(Math.PI / 2).scale(1, 0.4, 1).translate(0, 2.6, 0), '#8a5a32', M(ON.x - 4, 0, ON.z - 4, -0.3));
  for (const [dx, dz, r] of [[8, 4, 4], [2, 8, 3]]) { cyl(op, ON.x + dx, 0, ON.z + dz, r + 0.6, 0.5, '#bdb6aa', 12); water.add(new THREE.CircleGeometry(r, 12).rotateX(-Math.PI / 2), '#a9e3ea', M(ON.x + dx, 0.52, ON.z + dz)); }
  // 観覧車：運河の南岸、回転軸を視点の方向へ向ける
  const FW = { x: 95, z: 182 }, wb = new Batch();
  wb.add(new THREE.TorusGeometry(16, 0.45, 4, 40), '#ffffff'); wb.add(new THREE.TorusGeometry(4, 0.4, 4, 16), '#ffffff');
  for (let i = 0; i < 16; i++) { const a = i / 16 * 2 * Math.PI; strut(wb, V3(0, 0, 0), V3(16 * Math.cos(a), 16 * Math.sin(a), 0), 0.12, 0.12, '#dfe5ea', 4); wb.add(new THREE.BoxGeometry(1.8, 1.8, 1.8), ['#ff8f7e', '#ffd166', '#6ccaf2', '#9fd27a', '#b892ff'][i % 5], M(16 * Math.cos(a), 16 * Math.sin(a), 0)); }
  const wheel = wb.mesh(lambert()); wheel.position.set(FW.x, 19, FW.z); wheel.rotation.y = Math.PI / 4; scene.add(wheel);
  for (const s of [-1, 1]) strut(op, V3(FW.x + s * 6 * 0.707, 0, FW.z - s * 6 * 0.707), V3(FW.x, 19, FW.z), 0.7, 0.45, '#ffffff');
  // 運河の内岸の遊歩道
  ribbon(Array.from({ length: 60 }, (_, i) => { const a = 8 + 164 * i / 59; return pol(a, canalC(a * D) - canalW(a * D) - 4); }), 3.4);

  // ================= 文化と運動の街区（西・北、持ち上がったリングの外）
  const occ = [];
  // 文化ホール：大きさの違う 3 枚の貝殻形の屋根
  const CH = pol(192, 138); occ.push([CH.x, CH.z, 26]);
  for (const [dx, dz, sx, sy, sz, r] of [[0, 0, 22, 13, 15, 0.3], [-14, 10, 14, 9, 10, 1.2], [10, -12, 12, 7, 9, -0.6]]) op.add(new THREE.SphereGeometry(1, 18, 8, 0, 2 * Math.PI, 0, Math.PI / 2).scale(sx, sy, sz), '#ffffff', M(CH.x + dx, 0, CH.z + dz, r));
  band.add(new THREE.CylinderGeometry(21, 21, 2.2, 18, 1, true, 0.6, 1.6).scale(1, 1, 15 / 21), C.glass, M(CH.x, 1.1, CH.z, 0.3));
  // 野外シアター：半円の段の客席と舞台
  const TH = pol(165, 118); occ.push([TH.x, TH.z, 22]);
  for (let k = 0; k < 6; k++) op.add(new THREE.CylinderGeometry(18 - k * 2.2, 18 - k * 2.2, 0.6 * (6 - k), 20, 1, false, 0, Math.PI).translate(0, 0.3 * (6 - k), 0), k % 2 ? '#e6dfd2' : '#efe9de', M(TH.x, 0, TH.z, 165 * D - Math.PI / 2));
  op.add(new THREE.BoxGeometry(10, 1, 6).translate(0, 0.5, 0), C.wood, M(TH.x - Math.cos(165 * D) * 3, 0, TH.z - Math.sin(165 * D) * 3, -165 * D));
  // 天文台とプラネタリウム
  const OB = pol(214, 142); occ.push([OB.x, OB.z, 14]); cyl(op, OB.x, 0, OB.z, 10, 5, '#f0efea', 20); op.add(new THREE.SphereGeometry(10, 18, 8, 0, 2 * Math.PI, 0, Math.PI / 2), '#ffffff', M(OB.x, 5, OB.z)); op.add(new THREE.BoxGeometry(1.4, 0.3, 10).translate(0, 0, 0).rotateX(-0.6), '#3a4a5c', M(OB.x + 3, 12.5, OB.z, 0.8));
  // 植物ドーム：ガラスの半球の中に木
  const PD2 = pol(238, 118); occ.push([PD2.x, PD2.z, 18]); glass.add(new THREE.SphereGeometry(15, 18, 9, 0, 2 * Math.PI, 0, Math.PI / 2).scale(1, 0.85, 1), '#c6ecd8', M(PD2.x, 0, PD2.z));
  for (let i = 0; i < 4; i++) op.add(new THREE.TorusGeometry(15, 0.15, 3, 18, Math.PI).scale(1, 0.85, 1).rotateY(i * Math.PI / 4), '#ffffff', M(PD2.x, 0, PD2.z));
  // データタワー：ねじれながら積み上がる 12 段の箱
  const DT = pol(228, 182); occ.push([DT.x, DT.z, 10]);
  for (let i = 0; i < 12; i++) { op.add(new THREE.BoxGeometry(8 - i * 0.25, 3.2, 8 - i * 0.25).translate(0, 1.6, 0), i % 2 ? '#f5f6f7' : '#e6ebef', M(DT.x, i * 3.4, DT.z, i * 0.16)); lit.add(new THREE.BoxGeometry(8.1 - i * 0.25, 0.25, 8.1 - i * 0.25), '#7fe8ff', M(DT.x, i * 3.4 + 3.3, DT.z, i * 0.16)); }
  // ドローン配送基地：塔から高さの違う 3 枚の発着台
  const DB = pol(200, 186); occ.push([DB.x, DB.z, 12]); cyl(op, DB.x, 0, DB.z, 3.2, 20, '#ffffff', 10);
  for (const [a, y] of [[0, 8], [2.1, 13], [4.2, 18]]) { cyl(op, DB.x + Math.cos(a) * 6, y, DB.z + Math.sin(a) * 6, 4, 0.5, '#e8edf0', 14); lit.add(new THREE.TorusGeometry(3, 0.12, 3, 16).rotateX(Math.PI / 2), '#ffe3a3', M(DB.x + Math.cos(a) * 6, y + 0.55, DB.z + Math.sin(a) * 6)); }
  // 研究都市歴史博物館：低く弧を描く建物
  { const cs = Array.from({ length: 16 }, (_, i) => { const p = pol(168 + 14 * i / 15, 182); return { x: p.x, y: 0, z: p.z }; }); occ.push([pol(175, 182).x, pol(175, 182).z, 22]);
    op.add(sweep(cs, [[-5, 0], [5, 0], [4, 4], [0, 6], [-5, 5]], { cap: true }), '#f4efe7'); }
  // 運動広場：楕円のトラックと卓球の東屋
  const SPT = pol(262, 150); occ.push([SPT.x, SPT.z, 34]);
  op.add(new THREE.CylinderGeometry(1, 1, 0.2, 40).scale(34, 1, 21), '#e3a08a', M(SPT.x, 0, SPT.z, 0.3)); op.add(new THREE.CylinderGeometry(1, 1, 0.3, 40).scale(28, 1, 15), '#bfe0a4', M(SPT.x, 0, SPT.z, 0.3));
  cyl(op, SPT.x + 30, 0, SPT.z - 20, 5, 0.3, C.stone, 6); op.add(new THREE.ConeGeometry(6, 2.2, 6).translate(0, 4.2, 0), C.wood, M(SPT.x + 30, 0, SPT.z - 20)); for (let i = 0; i < 3; i++) strut(op, V3(SPT.x + 30 + 4 * Math.cos(i * 2.1), 0, SPT.z - 20 + 4 * Math.sin(i * 2.1)), V3(SPT.x + 30 + 4 * Math.cos(i * 2.1), 3.2, SPT.z - 20 + 4 * Math.sin(i * 2.1)), 0.2, 0.2, C.wood, 4);
  // キャラクター競技場：空中の輪と障害物
  const CO = pol(290, 128); occ.push([CO.x, CO.z, 16]);
  for (let i = 0; i < 6; i++) { const x = CO.x - 12 + i * 5, z = CO.z + Math.sin(i) * 5; op.add(new THREE.TorusGeometry(2.4, 0.3, 4, 16), ['#ff8f7e', '#ffd166', '#6ccaf2', '#9fd27a', '#b892ff', '#ff9f43'][i], M(x, 3 + (i % 3) * 2.5, z, 0.5)); op.add(new THREE.BoxGeometry(2, 0.8 + (i % 2), 2).translate(0, 0.5, 0), '#f1f1ee', M(x + 2, 0, z + 4)); }
  // 公園と遊具（丘と路地の間）
  const PK = pol(-12, 150); occ.push([PK.x, PK.z, 12]); disc(op, PK.x, 0.05, PK.z, 12, '#d5ecc0', 20);
  op.add(new THREE.SphereGeometry(3, 8, 4, 0, 2 * Math.PI, 0, Math.PI / 2), '#ffd166', M(PK.x - 3, 0, PK.z)); op.add(new THREE.BoxGeometry(1.2, 0.2, 6).rotateX(0.5), '#ff8f7e', M(PK.x + 4, 1.6, PK.z + 2));
  // 外側の道：中心をずらした曲線の環と、渦を巻く放射の道
  ribbon(Array.from({ length: 140 }, (_, i) => { const a = i / 139 * 2 * Math.PI; return { x: 8 + (100 + 9 * Math.sin(2 * a + 1)) * Math.cos(a), z: -8 + (100 + 9 * Math.sin(2 * a + 1)) * Math.sin(a) }; }), 4);
  for (const [a0, span, r1] of [[160, 20, 175], [215, 18, 170], [255, -14, 150], [300, 25, 150], [335, -20, 150]]) ribbon(Array.from({ length: 30 }, (_, i) => pol(a0 + span * i / 29, 86 + (r1 - 86) * i / 29)), 3.4);
  ribbon(Array.from({ length: 12 }, (_, i) => { const t = i / 11, q = { x: PL.x + PL.x / PL.R * PR, z: PL.z + PL.z / PL.R * PR }, e = AL(0.86); return { x: q.x + (e.x - q.x) * t, z: q.z + (e.z - q.z) * t }; }), 3.4);

  // ================= 人工の巨木（7 本）：鉄骨の幹と光る傘
  const giants = [[19, 33, 26], [-36, -14, 22], [36, -22, 18], [-40, 112, 24], [168, 14, 20], [-150, 60, 22], [60, -175, 20]];
  const gT = new THREE.InstancedMesh(new THREE.CylinderGeometry(5, 0.9, 1, 8, 4, true).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: '#8f9ea8', side, flatShading: true }), giants.length);
  const mCanopy = new THREE.MeshLambertMaterial({ flatShading: true }), gC = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 0.55, 0.12, 12), mCanopy, giants.length);
  giants.forEach(([x, z, h], i) => { gT.setMatrixAt(i, new THREE.Matrix4().makeScale(1, h, 1).premultiply(M(x, 0, z))); gC.setMatrixAt(i, M(x, h + 0.4, z, 0, 9, 9, 9)); gC.setColorAt(i, new THREE.Color(['#9ad3c0', '#c7b3ee', '#f2b8c6'][i % 3])); occ.push([x, z, 10]); });
  scene.add(gT, gC);

  // ================= 木：空き地・丘の段・リングの屋上・運河の岸に散らす（1 つの InstancedMesh）
  const tb = new Batch(); tb.add(new THREE.CylinderGeometry(0.22, 0.32, 2, 5).translate(0, 1, 0), '#b49a7a'); tb.add(new THREE.IcosahedronGeometry(1.6, 0).translate(0, 3.1, 0), '#ffffff');
  const trees = [], TR = rng(3);
  const free = (x, z) => { const th = Math.atan2(z, x), d = Math.hypot(x, z), r = RING(th); if (Math.abs(d - r.R) < r.w / 2 + 3 || d < 27) return false;
    if (th > 3 * D && th < 177 * D && Math.abs(d - canalC(th)) < canalW(th) + 6) return false; if (Math.hypot(x - PL.x, z - PL.z) < PR + 3) return false;
    if (Math.abs(Math.hypot(x - AP.x, z - AP.z)) < 12 || alley.some(p => Math.hypot(p.x - x, p.z - z) < 15)) return false;
    if (Math.hypot(x - FW.x, z - FW.z) < 12 || Math.hypot(x - ON.x, z - ON.z) < 16 || Math.hypot(x - LG.x, z - LG.z) < 30) return false;
    return !occ.some(([a, b, rr]) => Math.hypot(x - a, z - b) < rr) && !nearTrack(x, z, 6) && !dorm.some(p => Math.hypot(p.x - x, p.z - z) < 9); };
  // 林：40 か所の中心のまわりに固めて植える（一様に散らすと点描に見えるため）
  const groves = Array.from({ length: 40 }, () => [(TR() - 0.5) * 360 + 10, (TR() - 0.5) * 360]);
  for (let i = 0; i < 3000 && trees.length < 380; i++) { const g = groves[i % groves.length], rr = Math.sqrt(TR()) * 16, ga = TR() * 6.3, x = g[0] + rr * Math.cos(ga), z = g[1] + rr * Math.sin(ga), hy = hillY(x, z);
    if (!free(x, z) || Math.hypot(x - 10, z) > 185) continue; if (hy > 0 && houseAt.some(([l, t]) => { const p = onLv(l, t, 4.6); return Math.hypot(p.x - x, p.z - z) < 6; })) continue;
    trees.push([x, hy, z, 0.8 + TR() * 0.9]); }
  for (let a = 150; a <= 300; a += 9) { const r = RING(a * D); trees.push([r.x - Math.cos(a * D) * r.h * SH / 2, r.yc + r.h / 2, r.z - Math.sin(a * D) * r.h * SH / 2, 0.7]); } // リングの屋上庭園
  for (const [a, r] of [[128, 168], [104, 170], [121, 140]]) { const p = pol(a, r); trees.push([p.x, 0.3, p.z, 1.1], [p.x + 1.8, 0.3, p.z - 1.2, 0.8]); } // 浮島の木
  for (let i = 0; i < 8; i++) trees.push([PD2.x + Math.cos(i) * (4 + i % 3 * 3), 0, PD2.z + Math.sin(i) * (4 + i % 3 * 3), 1.2]);
  const treeMesh = new THREE.InstancedMesh(tb.mesh(null).geometry, lambert(), trees.length);
  trees.forEach(([x, y, z, s], i) => { treeMesh.setMatrixAt(i, M(x, y, z, i, s)); treeMesh.setColorAt(i, new THREE.Color(['#8cc97a', '#a9d98a', '#76b86b', '#b7dd8f', '#9fd0a0'][i % 5])); });
  scene.add(treeMesh);

  // ================= 研究員（約 1.6 m、Good Job! 風の丸い頭と色の服）
  const people = [], P = (x, y, z, ry = 0, sit = false, walk = null) => people.push({ x, y, z, ry, sit, walk });
  const face = (a, b) => -Math.atan2(b.z - a.z, b.x - a.x) + Math.PI / 2;
  // 掘り下げた広場：段に座る 5 人、底で立ち話の 2 人、潜るリングの屋上を歩く 2 人
  for (const [k, la] of [[1, 20], [1, 62], [2, 38], [2, 215], [1, 240]]) { const r = PR - 4 * k + 1.8, x = PL.x + r * Math.cos(la * D), z = PL.z + r * Math.sin(la * D); P(x, -2 * k, z, face({ x, z }, PL), true); }
  { const a = { x: PL.x + 8 * Math.cos(45 * D) + 0.6, z: PL.z + 8 * Math.sin(45 * D) - 0.6 }, b = { x: a.x - 1.1, z: a.z + 1.1 }; P(a.x, -10, a.z, face(a, b)); P(b.x, -10, b.z, face(b, a)); }
  const ringWalk = (a0, a1, sp, ph) => t => { const a = (a0 + (a1 - a0) * (0.5 + 0.5 * Math.sin(t * sp + ph))) * D, r = RING(a), dir = Math.cos(t * sp + ph) > 0 ? 1 : -1; return [r.x - Math.cos(a) * r.h * SH / 2, r.yc + r.h / 2 + 0.1, r.z - Math.sin(a) * r.h * SH / 2, -a + (dir > 0 ? 0 : Math.PI)]; };
  P(0, 0, 0, 0, false, ringWalk(38, 52, 0.05, 0)); P(0, 0, 0, 0, false, ringWalk(36, 50, 0.04, 2));
  // 空中の屋上庭園と図書館の屋上を歩く 4 人
  P(0, 0, 0, 0, false, ringWalk(170, 250, 0.012, 0.5)); P(0, 0, 0, 0, false, ringWalk(175, 240, 0.015, 2.5)); P(0, 0, 0, 0, false, ringWalk(190, 280, 0.01, 4));
  { const x = LB.x - LB.h * SH / 2 + 2, z = LB.z + 1.5; P(x, LB.yc + LB.h / 2 + 0.1, z, 0.4); P(x + 0.9, LB.yc + LB.h / 2 + 0.1, z + 0.6, 0.4 + Math.PI); }
  // 空中連絡橋を渡る 2 人
  const along = (cs, sp, ph) => t => { const u = 0.5 + 0.48 * Math.sin(t * sp + ph), i = Math.min(Math.floor(u * (cs.length - 1)), cs.length - 2), f = u * (cs.length - 1) - i, a = cs[i], b = cs[i + 1]; return [a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f + 0.05, a.z + (b.z - a.z) * f, face(a, b) + (Math.cos(t * sp + ph) > 0 ? 0 : Math.PI)]; };
  P(0, 0, 0, 0, false, along(br1, 0.08, 0)); P(0, 0, 0, 0, false, along(br2, 0.07, 1.5));
  // 情報コアの水盤のまわり 3 人
  for (const a of [40, 52, 160]) { const x = 23.5 * Math.cos(a * D), z = 23.5 * Math.sin(a * D); P(x, 0.6, z, face({ x, z }, { x: 0, z: 0 })); }
  // 商店街：小広場で立ち話 3 人、ベンチ 1 人、路地を歩く 3 人、店先 1 人
  for (const a of [0, 2.1, 4.2]) { const x = AP.x + 4.2 * Math.cos(a), z = AP.z + 4.2 * Math.sin(a); P(x, 0.08, z, face({ x, z }, AP)); }
  { const a = 0.4, x = AP.x + 6.5 * Math.cos(a), z = AP.z + 6.5 * Math.sin(a); P(x, 0, z, face({ x, z }, AP), true); }
  const alleyWalk = (s0, s1, sp, ph, lane) => t => { const s = s0 + (s1 - s0) * (0.5 + 0.5 * Math.sin(t * sp + ph)), a = AL(s), b = AL(s + 0.004), l = Math.hypot(b.x - a.x, b.z - a.z), n = [(b.z - a.z) / l, -(b.x - a.x) / l]; return [a.x + n[0] * lane, 0.08, a.z + n[1] * lane, face(a, b) + (Math.cos(t * sp + ph) > 0 ? 0 : Math.PI)]; };
  P(0, 0, 0, 0, false, alleyWalk(0.3, 0.7, 0.03, 0, 1)); P(0, 0, 0, 0, false, alleyWalk(0.35, 0.65, 0.035, 2, -1)); P(0, 0, 0, 0, false, alleyWalk(0.05, 0.4, 0.025, 4, 0.6));
  // 水上レストランで食事 4 人、運河の岸を歩く 2 人
  for (const [i, dx] of [[0, 0.9], [0, -0.9], [2, 0.9], [3, -0.9]]) P(tables[i].x + dx, 0.5, tables[i].z, dx > 0 ? -Math.PI / 2 : Math.PI / 2, true);
  const bankWalk = (a0, a1, sp, ph) => t => { const a = a0 + (a1 - a0) * (0.5 + 0.5 * Math.sin(t * sp + ph)), p = pol(a, canalC(a * D) - canalW(a * D) - 4); return [p.x, 0.08, p.z, a * -D + (Math.cos(t * sp + ph) > 0 ? 0 : Math.PI)]; };
  P(0, 0, 0, 0, false, bankWalk(105, 135, 0.02, 0)); P(0, 0, 0, 0, false, bankWalk(108, 128, 0.025, 1.4));
  // 丘の階段を上る 2 人
  { const a = onLv(0, 60, -1), b = { x: TOP.cx + 4, z: TOP.cz + 8 }; for (const t0 of [0.3, 0.62]) { const x = a.x + (b.x - a.x) * t0, z = a.z + (b.z - a.z) * t0; P(x + 0.5, hillY(x, z) + 0.4, z, face(a, b)); } }
  const body = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.3, 0.5, 3, 8).translate(0, 0.62, 0), new THREE.MeshLambertMaterial(), people.length);
  const head = new THREE.InstancedMesh(new THREE.SphereGeometry(0.34, 10, 8).translate(0, 1.3, 0), new THREE.MeshLambertMaterial({ color: '#ffe4cc' }), people.length);
  const outfits = ['#ff6b6b', '#ffd166', '#3fd4f0', '#7ee081', '#b892ff', '#ff9f43', '#4a6fe3'];
  people.forEach((p, i) => body.setColorAt(i, new THREE.Color(outfits[i % outfits.length])));
  scene.add(body, head);
  const dm = new THREE.Object3D();
  const placePeople = t => { people.forEach((p, i) => { const [x, y, z, ry] = p.walk ? p.walk(t) : [p.x, p.y, p.z, p.ry]; dm.position.set(x, y - (p.sit ? 0.4 : 0) + (p.walk ? Math.abs(Math.sin(t * 9 + i)) * 0.06 : 0), z); dm.rotation.set(0, ry, 0); dm.updateMatrix(); body.setMatrixAt(i, dm.matrix); head.setMatrixAt(i, dm.matrix); }); body.instanceMatrix.needsUpdate = head.instanceMatrix.needsUpdate = true; };

  // ================= 夜の照明：道の街灯（夜だけ表示）
  for (const pts of [alley, tp.filter((_, i) => i % 3 === 0).map(p => ({ x: p.x, z: p.z, y: p.y - 1 }))]) pts.forEach((p, i) => { if (i % 3 === 0) lamps.push([p.x, (p.y ?? 0) + 3, p.z]); });
  for (let a = 0; a < 360; a += 15) { const p = pol(a, 40); lamps.push([p.x, 2.5, p.z]); }
  const lampMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.45, 6, 4), new THREE.MeshBasicMaterial({ color: '#ffe0a0' }), lamps.length);
  lamps.forEach(([x, y, z], i) => lampMesh.setMatrixAt(i, M(x, y, z))); scene.add(lampMesh);

  // ---- 結合して場面へ
  const meshes = [[op, mOp], [band, mBand], [glass, mGlass], [water, mWater], [lit, mLit]].map(([b, m]) => { const o = b.mesh(m); scene.add(o); return o; });
  const litMesh = meshes[4];

  const q = new THREE.Vector3(), tan = new THREE.Vector3();
  function tick(t) {
    rings.forEach(m => { m.rotation.y = t * m.userData.sp; });
    caps.forEach((c, i) => { const a = c.a + t * c.v; capMesh.setMatrixAt(i, M(Math.cos(a) * c.r, c.y + Math.sin(t * 0.6 + i) * 1.2, Math.sin(a) * c.r, -a)); }); capMesh.instanceMatrix.needsUpdate = true;
    gardenMesh.position.y = Math.sin(t * 0.5) * 0.6;
    wheel.rotation.z = t * 0.05;
    for (let k = 0; k < 4; k++) { const u = ((t * 0.006 - k * 0.0068) % 1 + 1) % 1; curve.getPointAt(u, q); curve.getTangentAt(u, tan); dm.position.copy(q); dm.lookAt(q.x + tan.x, q.y + tan.y, q.z + tan.z); dm.updateMatrix(); train.setMatrixAt(k, dm.matrix); }
    train.instanceMatrix.needsUpdate = true;
    placePeople(t);
  }
  tick(0);

  function setNight(n) {
    mBand.emissive = new THREE.Color(n ? '#ffcf8a' : '#000000'); mBand.emissiveIntensity = n ? 0.85 : 0;
    mCanopy.emissive = new THREE.Color(n ? '#a98cff' : '#000000'); mCanopy.emissiveIntensity = n ? 0.7 : 0;
    mRing.emissive = new THREE.Color(n ? '#5fdcff' : '#000000'); mRing.emissiveIntensity = n ? 0.6 : 0;
    mWater.emissive = new THREE.Color(n ? '#16486a' : '#000000');
    litMesh.visible = lampMesh.visible = n; glow.material.opacity = n ? 0.32 : 0.16;
    [mBand, mCanopy, mRing, mWater].forEach(m => { m.needsUpdate = true; });
  }

  return {
    name: 'A 案 曲線的なリング型研究都市',
    bounds: [-185, -185, 205, 190, 24],
    zoom: {
      plaza: [PL.x - 26, PL.z - 26, PL.x + 26, PL.z + 26, 2],
      alley: [AP.x - 18, AP.z - 18, AP.x + 18, AP.z + 18, 4],
      canal: [LG.x - 8, LG.z - 26, LG.x + 50, LG.z + 22, 4],
      sky: [SP.x - 34, SP.z - 40, LB.x + 20, PD.z + 30, 40],
      core: [-34, -34, 34, 34, 60],
      hill: [HX - 60, HZ - 50, HX + 60, HZ + 55, 22],
    },
    tick, setNight,
  };
}
