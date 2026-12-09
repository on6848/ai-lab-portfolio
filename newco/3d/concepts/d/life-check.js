// D 案の生活の下見の検査（持ち主：動きの担当）。life-preview.js の check() から呼ぶ。
// 1. 利用位置・道の節点・道の辺（0.5 m おき）が、壁・家具・手すり・水の中に入っていないか
// 2. 道の網が全部つながっているか（席から道への接続を含む）
// 3. 研究員どうしの間隔が 0.6 m 以上あるか（席どうし・動いている人どうし）
// 場面の三角形を 4 m の格子に分けて持ち、点の周りの三角形だけを調べる（Raycaster は街全体に対して遅いため）。
import * as THREE from 'three';
import * as SITE from './site.js';

const CELL = 4;
function triGrid(scene, skip) {
  const T = [], m = new Map(), v = new THREE.Vector3(), M = new THREE.Matrix4(), MI = new THREE.Matrix4();
  scene.updateMatrixWorld(true);
  scene.traverse(o => {
    if (!o.isMesh || !o.visible || skip(o)) return; const mat = Array.isArray(o.material) ? o.material[0] : o.material;
    if (!mat || mat.blending === THREE.AdditiveBlending || (mat.transparent && mat.depthWrite === false && mat.opacity < 0.5)) return;   // 夜の光だまり（加算の板）は除く
    const g = o.geometry, pos = g.attributes.position; if (!pos) return; const idx = g.index, n = idx ? idx.count : pos.count;
    const insts = o.isInstancedMesh ? o.count : 1;
    for (let k = 0; k < insts; k++) {
      if (o.isInstancedMesh) { o.getMatrixAt(k, MI); M.multiplyMatrices(o.matrixWorld, MI); } else M.copy(o.matrixWorld);
      for (let i = 0; i + 2 < n; i += 3) { const base = T.length / 9;
        for (let c = 0; c < 3; c++) { v.fromBufferAttribute(pos, idx ? idx.getX(i + c) : i + c).applyMatrix4(M); T.push(v.x, v.y, v.z); }
        const j = T.length - 9, x0 = Math.min(T[j], T[j + 3], T[j + 6]), x1 = Math.max(T[j], T[j + 3], T[j + 6]), z0 = Math.min(T[j + 2], T[j + 5], T[j + 8]), z1 = Math.max(T[j + 2], T[j + 5], T[j + 8]);
        for (let a = Math.floor(x0 / CELL); a <= Math.floor(x1 / CELL); a++) for (let b = Math.floor(z0 / CELL); b <= Math.floor(z1 / CELL); b++) { const key = a * 100000 + b; let l = m.get(key); if (!l) m.set(key, l = []); l.push(base); } } } });
  return { T, m, at(x, z) { return m.get(Math.floor(x / CELL) * 100000 + Math.floor(z / CELL)) || []; } };
}
// 点 (x, z) と三角形の xz の投影の距離
function d2tri(px, pz, ax, az, bx, bz, cx, cz) {
  const s = (x1, z1, x2, z2, x3, z3) => (x1 - x3) * (z2 - z3) - (x2 - x3) * (z1 - z3), d1 = s(px, pz, ax, az, bx, bz), d2 = s(px, pz, bx, bz, cx, cz), d3 = s(px, pz, cx, cz, ax, az);
  if (!((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))) return 0;
  const seg = (x1, z1, x2, z2) => { const dx = x2 - x1, dz = z2 - z1, L = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((px - x1) * dx + (pz - z1) * dz) / L)); return Math.hypot(px - x1 - t * dx, pz - z1 - t * dz); };
  return Math.min(seg(ax, az, bx, bz), seg(bx, bz, cx, cz), seg(cx, cz, ax, az));
}
// 体の高さ [y+lo, y+hi] に、半径 r 以内の三角形があるか（壁・家具・手すり）。床の三角形の高さ（y±0.4）があるか
function probe(G, x, y, z, r, lo, hi) {
  let hit = false, floor = null; const T = G.T;
  for (const i of G.at(x, z)) { const j = i * 9, ya = Math.min(T[j + 1], T[j + 4], T[j + 7]), yb = Math.max(T[j + 1], T[j + 4], T[j + 7]);
    if (yb < y - 0.45 || ya > y + hi) continue; const d = d2tri(x, z, T[j], T[j + 2], T[j + 3], T[j + 5], T[j + 6], T[j + 8]);
    if (d === 0 && yb - ya < 0.05 && Math.abs(ya - y) < 0.4) floor = ya;   // ほぼ水平で、足元の高さにある面＝床
    else if (d === 0 && yb - ya >= 0.05) { const h = planeY(T, j, x, z); if (h != null && Math.abs(h - y) < 0.4 && slope(T, j) < 0.7) floor = h; }
    if (!hit && d < r && yb > y + lo && ya < y + hi) { const h = planeY(T, j, x, z); if (!(h != null && slope(T, j) < 0.7 && h < y + lo)) hit = true; } }
  return { hit, floor };
}
const slope = (T, j) => { const ux = T[j + 3] - T[j], uy = T[j + 4] - T[j + 1], uz = T[j + 5] - T[j + 2], vx = T[j + 6] - T[j], vy = T[j + 7] - T[j + 1], vz = T[j + 8] - T[j + 2]; const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; return Math.hypot(nx, nz) / (Math.abs(ny) || 1e-9); };
function planeY(T, j, x, z) { const ux = T[j + 3] - T[j], uy = T[j + 4] - T[j + 1], uz = T[j + 5] - T[j + 2], vx = T[j + 6] - T[j], vy = T[j + 7] - T[j + 1], vz = T[j + 8] - T[j + 2]; const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (Math.abs(ny) < 1e-6) return null; return T[j + 1] - (nx * (x - T[j]) + nz * (z - T[j + 2])) / ny; }

export function runChecks(scene, SPOTS, PATHS, G, live) {
  const t0 = performance.now(), TG = triGrid(scene, o => { let p = o; while (p) { if (p === live.root) return true; p = p.parent; } return false; });
  const r2 = v => Math.round(v * 100) / 100, out = { tris: TG.T.length / 9, ms: 0, seat: { n: 0, wall: [], water: [], nofloor: [] }, node: { n: 0, wall: [], water: [], nofloor: [] }, edge: { n: 0, wall: [], water: [], nofloor: [] } };
  const classify = (bag, id, x, y, z, r, lo, hi) => { const q = probe(TG, x, y, z, r, lo, hi), inW = SITE.inside(SITE.WATER, x, z) && !SITE.inside(SITE.GROVE, x, z);
    if (q.floor == null && inW) bag.water.push([id, r2(x), r2(y), r2(z)]); else if (q.floor == null) bag.nofloor.push([id, r2(x), r2(y), r2(z)]); if (q.hit) bag.wall.push([id, r2(x), r2(y), r2(z)]); return q; };
  // 1. 席（座る席は膝より上の 0.15 m、立つ位置は胴の 0.25 m）
  for (const s of SPOTS) s.seats.forEach((p, i) => { out.seat.n++; const sit = p.pose === 'sit'; classify(out.seat, `${s.id}#${i}`, p.x, p.y, p.z, sit ? 0.15 : 0.25, sit ? 0.65 : 0.4, 1.5); });
  const N = PATHS.nodes; N.forEach((p, i) => { out.node.n++; classify(out.node, `n${i}`, p[0], p[1], p[2], 0.25, 0.4, 1.6); });
  for (const [a, b, kind] of PATHS.edges) { out.edge.n++; const A = N[a], B = N[b], L = Math.hypot(B[0] - A[0], B[2] - A[2]), k = Math.max(1, Math.ceil(L / 0.5)); const bad = { wall: null, water: null, nofloor: null };
    for (let s = 1; s < k; s++) { const u = s / k, x = A[0] + (B[0] - A[0]) * u, y = A[1] + (B[1] - A[1]) * u, z = A[2] + (B[2] - A[2]) * u, q = probe(TG, x, y, z, 0.25, kind === 'stairs' ? 0.55 : 0.4, 1.6), inW = SITE.inside(SITE.WATER, x, z) && !SITE.inside(SITE.GROVE, x, z);
      if (q.hit && !bad.wall) bad.wall = [x, y, z]; if (q.floor == null && inW && !bad.water) bad.water = [x, y, z]; if (q.floor == null && !inW && !bad.nofloor) bad.nofloor = [x, y, z]; }
    for (const c of ['wall', 'water', 'nofloor']) if (bad[c]) out.edge[c].push([`${a}-${b}:${kind}:${r2(L)}m`, ...bad[c].map(r2)]); }
  // 2. つながり（Union-Find）と、席から最も近い節点までの距離
  const par = N.map((_, i) => i), f = i => par[i] === i ? i : (par[i] = f(par[i])); for (const [a, b] of PATHS.edges) par[f(a)] = f(b);
  const comp = new Map(); N.forEach((_, i) => comp.set(f(i), (comp.get(f(i)) || 0) + 1)); const sizes = [...comp.values()].sort((a, b) => b - a), main = [...comp.entries()].sort((a, b) => b[1] - a[1])[0][0];
  const far = []; for (const s of SPOTS) s.seats.forEach((p, i) => { const n = G.near(p.x, p.y, p.z), d = Math.hypot(N[n][0] - p.x, N[n][2] - p.z), dy = Math.abs(N[n][1] - p.y); if (d > 6 || dy > 0.6 || f(n) !== main) far.push([`${s.id}#${i}`, r2(p.x), r2(p.y), r2(p.z), r2(d), r2(dy), f(n) === main ? '' : '別の塊']); });
  const isolatedNodes = N.map((p, i) => [i, p]).filter(([i]) => f(i) !== main).map(([i, p]) => [`n${i}`, ...p.map(r2)]);
  // 3. 席どうしの間隔（同じ高さ ±0.5 m で 0.6 m 未満）
  const all = []; for (const s of SPOTS) s.seats.forEach((p, i) => all.push([`${s.id}#${i}`, p])); const close = [];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i][1], b = all[j][1]; if (Math.abs(a.y - b.y) > 0.5) continue; const d = Math.hypot(a.x - b.x, a.z - b.z); if (d < 0.6) close.push([all[i][0], all[j][0], r2(d), r2(a.x), r2(a.y), r2(a.z)]); }
  out.connect = { components: sizes.length, sizes: sizes.slice(0, 8), isolatedNodes, seatFar: far };
  out.gap = { seatPairs: close, run: { ...live.stats } };
  // rot の検査：視線の先（gaze）がある席で、体の正面と視線の向きの差が 90 度を超えるもの
  out.rot = []; for (const s of SPOTS) if (s.gaze) s.seats.forEach((p, i) => { const g = Math.atan2(s.gaze[0] - p.x, s.gaze[2] - p.z), d = Math.abs(((g - p.rot + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI); if (d > Math.PI / 2 && s.kind !== 'table') out.rot.push([`${s.id}#${i}`, r2(p.x), r2(p.y), r2(p.z), Math.round(d * 180 / Math.PI)]); });
  out.ms = Math.round(performance.now() - t0); return out;
}
