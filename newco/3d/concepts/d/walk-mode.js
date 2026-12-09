// D 案の没入の視点（歩く）。代表の指示 2026-12-08「カメラワーク、今みたいに固定と、google ストリートビューみたいに没入で実際に中を歩けるモードの 2 つ欲しい」
// concepts.html が createWalk(THREE, { scene, renderer, P, id, q, cam, help }) を 1 回呼ぶ。戻り値 { on, cam, tick() }。on のとき、描画に cam（透視投影）を使う
// URL：&view=walk（最初から歩く） &at=<x>,<z> &floor=<階>（開始位置） &yaw=<度>（向き） &back=<俯瞰の view>（都市で俯瞰へ戻る先）
// 歩ける範囲：読み込み時に階ごとの 2 次元の格子を作る（毎フレームの多角形の判定はしない）
//   屋内（本館）：floors.json の部屋と廊下の輪郭の中。境界は、扉の幅の中・廊下の links・ロビーの扉・輪郭の重なり（2.5 m² 以上）でだけ通れる。
//     床に立つ solid の家具（椅子と平たい物を除く）の底面から体の半径 0.3 m の中は通れない。壁から 1 区画（0.25 m）の帯も通れない。昇降路と吹き抜けは通れない
//   屋外（都市）：道の網（spots.js の外の点と辺。空中回廊を除く）から幅 4 m の帯と、掘り下げた広場の床。水の上は橋の辺から 1 m の中だけ。
//     区画の床の高さは近い辺の高さの最小（地面の道を優先）。隣の区画との高さの差が 0.6 m を超える所は通れない（段差・崖）
// 格子と経路（下の「格子」の節）は three に依存しない。自己検査：node lab/concepts/d/walk-mode.js
// 置き値：目の高さ 1.5 m、視野角 70°、描画距離 120 m、霧 35〜120 m、歩く速さ 1.4 m/s・押した先へ 2.8 m/s・Shift と仮想スティックの最大 3.5 m/s、区画 0.25 m（屋内）・0.5 m（屋外）、道幅 4 m
export const WALK = { eye: 1.5, fov: 70, far: 120, fog0: 35, walk: 1.4, tap: 2.8, run: 3.5, body: 0.3, cellIn: 0.25, cellOut: 0.5, road: 4, step: 0.6, stepIn: 0.35 };
const NOSOLID = new Set(['chair', 'shaftdoor', 'floorind', 'callpad', 'dock', 'glassfloor', 'pool', 'plate', 'partition', 'step', 'stage', 'green', 'rug', 'mat']);

// ================= 格子（three に依存しない）
const grid0 = (x0, z0, x1, z1, c) => ({ x0, z0, c, nx: Math.ceil((x1 - x0) / c), nz: Math.ceil((z1 - z0) / c) });
export const cellOf = (G, x, z) => { const i = Math.floor((x - G.x0) / G.c), j = Math.floor((z - G.z0) / G.c); return i < 0 || j < 0 || i >= G.nx || j >= G.nz ? -1 : j * G.nx + i; };
export const center = (G, k) => [G.x0 + (k % G.nx + 0.5) * G.c, G.z0 + (Math.floor(k / G.nx) + 0.5) * G.c];
// 多角形の中の区画（中心が中）を走査線で塗る
function fill(G, poly, cb) {
  let z0 = Infinity, z1 = -Infinity; for (const p of poly) { z0 = Math.min(z0, p[1]); z1 = Math.max(z1, p[1]); }
  const j0 = Math.max(0, Math.ceil((z0 - G.z0) / G.c - 0.5)), j1 = Math.min(G.nz - 1, Math.floor((z1 - G.z0) / G.c - 0.5));
  for (let j = j0; j <= j1; j++) {
    const zc = G.z0 + (j + 0.5) * G.c, xs = [];
    for (let k = 0, n = poly.length; k < n; k++) { const a = poly[k], b = poly[(k + 1) % n]; if ((a[1] > zc) !== (b[1] > zc)) xs.push(a[0] + (zc - a[1]) * (b[0] - a[0]) / (b[1] - a[1])); }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) { const i0 = Math.max(0, Math.ceil((xs[k] - G.x0) / G.c - 0.5)), i1 = Math.min(G.nx - 1, Math.floor((xs[k + 1] - G.x0) / G.c - 0.5)); for (let i = i0; i <= i1; i++) cb(j * G.nx + i); }
  }
}
// 中心 (x,z) から距離 r の中の区画。f(k, cx, cz) が距離を返すときは、その値が r 未満の区画
function near(G, x0, z0, x1, z1, cb) {
  const i0 = Math.max(0, Math.floor((x0 - G.x0) / G.c)), i1 = Math.min(G.nx - 1, Math.floor((x1 - G.x0) / G.c)), j0 = Math.max(0, Math.floor((z0 - G.z0) / G.c)), j1 = Math.min(G.nz - 1, Math.floor((z1 - G.z0) / G.c));
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) cb(j * G.nx + i, G.x0 + (i + 0.5) * G.c, G.z0 + (j + 0.5) * G.c);
}
// 回転した長方形と点の符号つきの距離（tools/check_clipping.mjs の sdRect と同じ）
const sdRect = (it, x, z) => { const c = Math.cos(it.ry || 0), s = Math.sin(it.ry || 0), dx = x - it.x, dz = z - it.z, u = dx * c - dz * s, v = dx * s + dz * c, qx = Math.abs(u) - it.w / 2, qz = Math.abs(v) - it.d / 2; return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0); };
const segT = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az; return Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1e-9))); };
const inPoly = ([x, z], P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
// 上を歩ける直階段（interior/kit.js の stairGeo と同じ判定：蹴上げ 0.20 m 以下・踏面 0.24 m 以上で 1 本に収まる）。折り返し階段は描画だけで、上り下りは乗り場のボタン
export const straightStair = it => it.t === 'stairs' && !(it.y0 > 0.1) && it.h / Math.min(Math.ceil(it.h / 0.15), Math.floor(it.w / 0.24) + 1) <= 0.2 + 1e-6;
export const solidItem = it => !(it.y0 > 0.1) && it.w > 0.15 && it.d > 0.15 && it.h > 0.12 && it.solid !== false && !NOSOLID.has(it.t);

// 本館の 1 つの階の格子。sp：区画の空間の番号（-1：歩けない）、gate：扉の幅の中、free：体の中心を置ける区画
export function interiorGrid(D, level, b = 'hq') {
  const B = D.buildings.find(x => x.id === b), f = B.floors.find(x => x.level === level), c = WALK.cellIn;
  const spaces = [...f.rooms, ...f.corridors], pts = [...f.outline, ...spaces.flatMap(s => s.poly || [])];
  const G = grid0(Math.min(...pts.map(p => p[0])) - 1, Math.min(...pts.map(p => p[1])) - 1, Math.max(...pts.map(p => p[0])) + 1, Math.max(...pts.map(p => p[1])) + 1, c);
  const N = G.nx * G.nz, sp = new Int16Array(N).fill(-1), gate = new Uint8Array(N), item = new Uint8Array(N), free = new Uint8Array(N), rise = new Float32Array(N), stairs = [];
  const idx = new Map(spaces.map((s, i) => [s.id, i])), key = (a, b) => (a < b ? a * 4096 + b : b * 4096 + a), over = new Map(), linked = new Set(), doored = new Set();
  spaces.forEach((s, k) => s.poly?.length > 2 && fill(G, s.poly, i => { if (sp[i] < 0) sp[i] = k; else if (sp[i] !== k) { const kk = key(sp[i], k); over.set(kk, (over.get(kk) || 0) + 1); } }));
  for (const [kk, n] of over) if (n * c * c >= 2.5) linked.add(kk);   // ponytail: 輪郭が 2.5 m² 以上重なれば続きの空間とみなす。生成の誤差で壁を挟む部屋が重なるなら、重なりの形で判定する
  for (const h of [...f.voids, ...f.vertical.map(v => v.poly).filter(Boolean)]) if (h.length > 2) fill(G, h, i => { sp[i] = -1; });
  spaces.forEach((s, k) => {
    for (const l of s.links || []) if (idx.has(l)) linked.add(key(k, idx.get(l)));
    for (const d of s.doors || []) { if (!idx.has(d.to)) continue; const o = idx.get(d.to), r = (d.w || 1.8) / 2;
      (s.circulation || spaces[o].circulation ? linked : doored).add(key(k, o));
      near(G, d.x - r, d.z - r, d.x + r, d.z + r, (i, x, z) => { if (Math.hypot(x - d.x, z - d.z) <= r) gate[i] = 1; }); }
    for (const it of s.items || []) { const run = straightStair(it);   // 段（学会ホールの段床など）と直階段は上を歩く。床からの高さを rise に入れる（M65）
      if (run || it.t === 'step' && !(it.y0 > 0.1)) { const R = Math.hypot(it.w, it.d) / 2, c = Math.cos(it.ry || 0), sn = Math.sin(it.ry || 0);
        near(G, it.x - R, it.z - R, it.x + R, it.z + R, (i, x, z) => { if (sdRect(it, x, z) >= 0) return; const u = (x - it.x) * c - (z - it.z) * sn; rise[i] = Math.max(rise[i], run ? it.h * Math.min(1, Math.max(0, (u + it.w / 2) / it.w)) : it.h); });
        if (run) { const P = u => [it.x + c * u, it.z - sn * u]; stairs.push({ it, top: P(it.w / 2 + 0.6), inner: P(it.w / 2 - 0.8) }); continue; } }
      if (!solidItem(it)) continue; const R = Math.hypot(it.w, it.d) / 2 + WALK.body;
      near(G, it.x - R, it.z - R, it.x + R, it.z + R, (i, x, z) => { if (sdRect(it, x, z) < WALK.body) item[i] = 1; }); }
  });
  Object.assign(G, { level, y: f.y, h: f.h, spaces, sp, gate, item, free, linked, doored, key, rise, stairs, dy: spaces.map(s => s.floor_dy || 0) });
  const pass = (a, b) => Math.abs(rise[a] - rise[b]) <= WALK.stepIn && (sp[a] === sp[b] || linked.has(key(sp[a], sp[b])) || (doored.has(key(sp[a], sp[b])) && (gate[a] || gate[b])));
  G.pass = pass;
  for (let k = 0; k < N; k++) { if (sp[k] < 0 || item[k]) continue; const i = k % G.nx, j = (k - i) / G.nx;
    free[k] = [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([di, dj]) => { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= G.nx || jj >= G.nz) return false; const n = jj * G.nx + ii; return sp[n] >= 0 && pass(k, n); }) ? 1 : 0; }
  G.floorY = k => f.y + (G.dy[sp[k]] || 0) + rise[k];
  G.inSpace = id => { const s = spaces[idx.get(id)]; return s?.poly ? k => k >= 0 && inPoly(center(G, k), s.poly) : () => true; };   // 輪郭が重なる空間（研究の谷の底など）もあるので、区画の番号でなく輪郭で判定する
  G.name = k => (k >= 0 && sp[k] >= 0 ? spaces[sp[k]].name : '');
  return G;
}

// 都市の屋外の格子。paths：{ nodes, edges }（spots.js の PATHS）、N0：外の点の数、site：site.js
export function outdoorGrid(paths, N0, site) {
  const [x0, z0, x1, z1] = site.BOUNDS, G = grid0(x0, z0, x1, z1, WALK.cellOut), N = G.nx * G.nz, h = new Float32Array(N).fill(Infinity), water = new Uint8Array(N), free = new Uint8Array(N);
  fill(G, site.WATER, i => { water[i] = 1; }); fill(G, site.GROVE, i => { water[i] = 0; });
  const hw = WALK.road / 2;
  for (const [a, b, kind] of paths.edges) {
    if (a >= N0 || b >= N0 || kind === 'skywalk') continue;
    const A = paths.nodes[a], B = paths.nodes[b];
    near(G, Math.min(A[0], B[0]) - hw, Math.min(A[2], B[2]) - hw, Math.max(A[0], B[0]) + hw, Math.max(A[2], B[2]) + hw, (i, x, z) => {
      const t = segT(x, z, A[0], A[2], B[0], B[2]), d = Math.hypot(x - A[0] - t * (B[0] - A[0]), z - A[2] - t * (B[2] - A[2]));
      if (d < (water[i] ? 1 : hw)) h[i] = Math.min(h[i], A[1] + t * (B[1] - A[1])); });
  }
  const PL = site.PLAZA; fill(G, Array.from({ length: 48 }, (_, k) => [PL.x + (PL.R - 0.8) * Math.cos(k / 48 * 6.283), PL.z + (PL.R - 0.8) * Math.sin(k / 48 * 6.283)]), i => { if (h[i] === Infinity) h[i] = PL.floorY; });   // 掘り下げた広場の床
  for (let k = 0; k < N; k++) free[k] = h[k] < Infinity ? 1 : 0;
  Object.assign(G, { h, water, free, pass: (a, b) => Math.abs(h[a] - h[b]) <= WALK.step, floorY: k => h[k], name: k => (k >= 0 && h[k] < Q0(site) - 3 ? '中央の広場' : '屋外') });
  return G;
}
const Q0 = site => site.Q;

export const canStep = (G, a, b) => b >= 0 && G.free[b] === 1 && (a === b || G.pass(a, b));
// (x,z) に最も近い free の区画（半径 r m まで）
export function nearestFree(G, x, z, r = 6, want = null) {   // want：区画の条件（例：乗り場の空間の中）
  const k0 = cellOf(G, x, z); if (k0 >= 0 && G.free[k0] && (!want || want(k0))) return k0;
  let best = -1, bd = Infinity; near(G, x - r, z - r, x + r, z + r, (k, cx, cz) => { const d = Math.hypot(cx - x, cz - z); if (G.free[k] && d < bd && d <= r && (!want || want(k))) { bd = d; best = k; } }); return best;
}
// 2 点を結ぶ線分の上を半区画ごとに歩き、通れるか
export function clear(G, ax, az, bx, bz) {
  const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(L / (G.c * 0.5))); let p = cellOf(G, ax, az);
  for (let s = 1; s <= n; s++) { const k = cellOf(G, ax + (bx - ax) * s / n, az + (bz - az) * s / n); if (k !== p) { if (!canStep(G, p, k)) return false; p = k; } }
  return true;
}
// 格子の A*（8 方向。斜めは両隣の直交の区画も通れるときだけ）。戻り値：[x,z] の並び（始点を含まない）か null
export function findPath(G, ax, az, bx, bz, max = 400000) {
  const s = cellOf(G, ax, az), t = nearestFree(G, bx, bz, 1.5); if (s < 0 || t < 0) return null;
  const N = G.nx * G.nz, g = new Float32Array(N).fill(Infinity), from = new Int32Array(N).fill(-1), done = new Uint8Array(N), hk = [], hf = [];
  const [tx, tz] = center(G, t), hh = k => { const [x, z] = center(G, k), dx = Math.abs(x - tx), dz = Math.abs(z - tz); return Math.max(dx, dz) + 0.4142 * Math.min(dx, dz); };
  const push = (k, f) => { let i = hk.length; hk.push(k); hf.push(f); while (i) { const p = (i - 1) >> 1; if (hf[p] <= f) break; hk[i] = hk[p]; hf[i] = hf[p]; i = p; } hk[i] = k; hf[i] = f; };
  const pop = () => { const top = hk[0], lk = hk.pop(), lf = hf.pop(), n = hk.length; if (n) { let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i, fm = lf;
    if (l < n && hf[l] < fm) { m = l; fm = hf[l]; } if (r < n && hf[r] < fm) m = r; if (m === i) break; hk[i] = hk[m]; hf[i] = hf[m]; i = m; } hk[i] = lk; hf[i] = lf; } return top; };
  g[s] = 0; push(s, hh(s)); let n = 0;
  const D8 = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.4142], [1, -1, 1.4142], [-1, 1, 1.4142], [-1, -1, 1.4142]];
  while (hk.length && n++ < max) {
    const k = pop(); if (done[k]) continue; done[k] = 1; if (k === t) break;
    const i = k % G.nx, j = (k - i) / G.nx;
    for (const [di, dj, w] of D8) { const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= G.nx || jj >= G.nz) continue; const m = jj * G.nx + ii;
      if (done[m] || !canStep(G, k, m)) continue;
      if (di && dj && !(canStep(G, k, j * G.nx + ii) && canStep(G, k, jj * G.nx + i))) continue;
      const ng = g[k] + w * G.c; if (ng < g[m]) { g[m] = ng; from[m] = k; push(m, ng + hh(m)); } }
  }
  if (!done[t]) return null;
  const cells = []; for (let k = t; k !== s && k >= 0; k = from[k]) cells.push(k); cells.reverse();
  // 見通しのきく点を飛ばして、折れ点の少ない道にする
  const out = []; let cx = ax, cz = az, i = 0;
  while (i < cells.length) { let j = cells.length - 1; while (j > i && !clear(G, cx, cz, ...center(G, cells[j]))) j--; const p = center(G, cells[j]); out.push(p); [cx, cz] = p; i = j + 1; }
  return out;
}

// ================= 画面（three を使う）
// 歩くモードの天井と、天井の照明器具の本体（代表の指示 2026-12-08「歩くときは天井つけて」）。plan-di.js の draw() が S.walk のとき window.__walkCeil(root, 表示中の階) を呼ぶ
// 天井：階の外周の形を、階高から梁（0.34 m、plan-di.js の FR.beamH）を引いた高さに白い板で張る。1 つ上の階の吹き抜け（voids）だけを穴にし（自分の階の吹き抜けの上は、上の階の床があれば塞がっている。2026-12-08 交点の吹き抜けで天井に穴が出たため）、上の階が見えるようにする
// 器具：lighting-plan.json の天井の器具（ceiling・line・downlight・emergency・highbay）の本体だけを、天井の 3 cm 下に白い面で描く（光の面は描かない）
const CEIL_T = /^(ceiling|line|downlight|emergency|highbay)$/, BEAM = 0.34;
function ceilings(THREE, root, D, levels, plan) {
  const pip = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < (p[j][0] - p[i][0]) * (z - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) c = !c; return c; };
  const holeAt = (f, x, z) => (F.find(g => g.level === f.level + 1)?.voids || []).some(v => pip(v, x, z)) || !pip(f.outline, x, z);
  const F = D.buildings[0].floors, out = new THREE.Group(), V = p => p.map(([x, z]) => new THREE.Vector2(x, z)); out.name = 'walk-ceiling';
  const mat = new THREE.MeshBasicMaterial({ color: '#E6E9EB', side: THREE.DoubleSide });   // 天井は光を受けない色で描く（Lambert では半球光の地面の色を受けて空と同じ青灰色になり、器具が宙に浮いて見えた。2026-12-08 代表の指摘）。器具（#fbfcfd）より 1 段暗い無彩色の灰 mat.userData.ad = true;   // 下面は半球光の地面の色（青み）しか受けないため、自己発光 0.15 で白に寄せる（置き値）
  for (const L of levels) { const f = F.find(g => g.level === L), up = F.find(g => g.level === L + 1); if (!f) continue;
    const sh = new THREE.Shape(V(f.outline)); sh.holes = (up?.voids || []).map(v => new THREE.Path(V(v)));
    const g = new THREE.ShapeGeometry(sh); g.rotateX(Math.PI / 2); g.translate(0, f.y + f.h - BEAM, 0); out.add(new THREE.Mesh(g, mat)); }
  if (plan) {
    const lv = new Map(plan.spaces.map(s => [s.id, s.level])), pan = [], dl = [];
    for (const x of plan.fixtures) { const L = lv.get(x.space), f = levels.includes(L) && CEIL_T.test(x.type) && F.find(g => g.level === L); if (f && !holeAt(f, x.x, x.z)) (x.type === 'downlight' ? dl : pan).push([x, f.y + f.h - BEAM - 0.03]); }   // 天井の穴（吹き抜け）の中の器具は付ける板が無く宙に浮くため描かない
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), lm = new THREE.MeshBasicMaterial({ color: '#fbfcfd' }); lm.userData.ad = true;
    for (const [list, geo] of [[pan, new THREE.BoxGeometry(1, 0.04, 1)], [dl, new THREE.CylinderGeometry(0.09, 0.09, 0.03, 12)]]) { if (!list.length) continue;
      const im = new THREE.InstancedMesh(geo, lm, list.length);
      list.forEach(([x, y], i) => { const line = x.type === 'line'; sc.set(line ? x.len || 1.2 : x.type === 'downlight' ? 1 : 0.6, 1, line ? 0.08 : x.type === 'downlight' ? 1 : 0.6); im.setMatrixAt(i, m4.compose(v.set(x.x, y, x.z), q.setFromEuler(e.set(0, x.ry || 0, 0)), sc)); });
      out.add(im); }
  }
  root.add(out);
}

export async function createWalk(THREE, { scene, renderer, P, id, q, cam, help }) {
  const city = id === 'd', canvas = renderer.domElement, coarse = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
  const pcam = new THREE.PerspectiveCamera(+(q.get('fov') || WALK.fov), innerWidth / innerHeight, 0.1, WALK.far); pcam.rotation.order = 'YXZ';
  const st = { on: false, x: 0, z: 0, y: 0, yaw: 0, pitch: -0.08, level: 1, G: null, path: null, keys: new Set(), stick: [0, 0], drag: null, ptr: new Map(), pinch: 0, busy: false, started: false };
  const grids = {}; window.__walkScene = scene;   // 確認用（描画の回数の内訳を数える）
  let D = null, OUT = null, site = null, PLAN = null;
  if (city) { const [sp, isp] = await Promise.all([import('./spots.js'), import('./interior-spots.js')]); site = await import('./site.js'); OUT = { paths: sp.PATHS, N0: sp.PATHS.nodes.length - isp.PATHS.nodes.length, shells: sp.SHELLS }; }
  const gridFor = L => (grids[L] ??= city ? outdoorGrid(OUT.paths, OUT.N0, site) : interiorGrid(D, L));

  // ---- 部品（白基調。押す所は 44 px 以上）
  const css = (el, s) => (el.style.cssText = s, el), btn = 'min-height:44px;min-width:44px;padding:0 14px;border-radius:22px;border:1px solid #9ab;background:#fff;color:#1F4E79;font:14px system-ui,sans-serif;cursor:pointer';
  // 階を選ぶボタンは実物のエレベーターの押しボタンに合わせる。丸い 48 px、階の表示だけを入れ、今いる階は橙色に点灯させる
  const fbtn = 'width:48px;height:48px;padding:0;border-radius:50%;border:2px solid #c3ccd8;background:radial-gradient(circle at 50% 32%,#fff,#e6ebf1);color:#1F4E79;font:600 15px system-ui,sans-serif;cursor:pointer;box-shadow:0 1px 2px #0002,inset 0 -1px 2px #00000014';
  const flit = 'border-color:#e8a33d;background:radial-gradient(circle at 50% 32%,#ffdc96,#e59b2c);color:#fff;box-shadow:0 0 0 4px #e8a33d44';
  const fname = L => L === 0 ? 'B1' : String(L);
  const ui = css(document.createElement('div'), 'position:fixed;right:12px;top:88px;z-index:4;display:flex;gap:0;box-shadow:0 1px 4px #0002;border-radius:22px');
  ui.innerHTML = `<button data-v="fixed" style="${btn};border-radius:22px 0 0 22px">俯瞰</button><button data-v="walk" style="${btn};border-radius:0 22px 22px 0;border-left:0">歩く</button>`;
  document.body.appendChild(ui);
  const paint = () => ui.querySelectorAll('button').forEach(b => { const on = (b.dataset.v === 'walk') === st.on; b.style.background = on ? '#1F4E79' : '#fff'; b.style.color = on ? '#fff' : '#1F4E79'; });
  ui.addEventListener('click', e => { const v = e.target.closest('button')?.dataset.v; if (v === 'walk' && !st.on) enter(); if (v === 'fixed' && st.on) exit(); });
  const act = css(document.createElement('div'), 'position:fixed;left:50%;top:140px;transform:translateX(-50%);z-index:4;display:none;flex-wrap:wrap;justify-content:center;gap:6px;max-width:92vw;background:#fffffff2;padding:8px 10px;border-radius:12px;box-shadow:0 1px 6px #0003;font:13px system-ui,sans-serif;color:#223');
  document.body.appendChild(act); let actKey = '';
  act.addEventListener('click', e => { const a = e.target.closest('button')?.dataset; if (!a) return; if (a.lv) goLevel(+a.lv, a.core); if (a.sd) stairGo(st.level - 1, gridFor(st.level - 1).stairs[+a.sd].inner); if (a.go) location.href = a.go; });
  const MS = coarse ? 120 : 160, mapBox = css(document.createElement('div'), `position:fixed;right:12px;bottom:12px;z-index:4;display:none;flex-direction:column;align-items:stretch;gap:4px;width:${MS}px;cursor:pointer`);
  mapBox.title = '押すと俯瞰へ戻る';
  mapBox.innerHTML = `<div style="background:#fffffff0;border-radius:6px;padding:3px 6px;font:12px system-ui,sans-serif;color:#223;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></div><canvas width="${MS * 2}" height="${MS * 2}" style="width:${MS}px;height:${MS}px;background:#fffffff0;border:1px solid #b9c3ce;border-radius:8px"></canvas>`;
  document.body.appendChild(mapBox); mapBox.addEventListener('click', () => exit());
  const roomEl = mapBox.firstChild, mc = mapBox.lastChild.getContext('2d');
  const stick = css(document.createElement('div'), 'position:fixed;left:16px;bottom:calc(16px + env(safe-area-inset-bottom));width:130px;height:130px;border-radius:50%;background:#ffffffc0;border:1px solid #9ab;z-index:4;display:none;touch-action:none');
  const knob = css(document.createElement('div'), 'position:absolute;left:40px;top:40px;width:50px;height:50px;border-radius:50%;background:#1F4E79;opacity:.85'); stick.appendChild(knob); document.body.appendChild(stick);
  const stickAt = e => { const r = stick.getBoundingClientRect(); let dx = (e.clientX - r.left - 65) / 50, dy = (e.clientY - r.top - 65) / 50; const m = Math.hypot(dx, dy); if (m > 1) { dx /= m; dy /= m; } st.stick = [dx, dy]; knob.style.left = 40 + dx * 40 + 'px'; knob.style.top = 40 + dy * 40 + 'px'; };
  stick.addEventListener('pointerdown', e => { stick.setPointerCapture(e.pointerId); stickAt(e); st.path = null; });
  stick.addEventListener('pointermove', e => { if (stick.hasPointerCapture(e.pointerId)) stickAt(e); });
  for (const t of ['pointerup', 'pointercancel']) stick.addEventListener(t, () => { st.stick = [0, 0]; knob.style.left = knob.style.top = '40px'; });
  const veil = css(document.createElement('div'), 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:5;transition:opacity .25s'); document.body.appendChild(veil);
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.48, 32), new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false, transparent: true, opacity: 0.95 }));
  ring.rotation.x = -Math.PI / 2; ring.renderOrder = 10; ring.visible = false; scene.add(ring);
  const helpText = help?.textContent;

  // ---- 位置
  const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
  function place(x, z, L, face, land) {   // face：向く点 [x,z]。無ければ、要求した点から格子の中へ寄せた向き。land：寄せる先の空間の id（昇降設備の乗り場）
    st.level = L; st.G = gridFor(L); let k = land ? nearestFree(st.G, x, z, 8, st.G.inSpace(land)) : -1; if (k < 0) k = nearestFree(st.G, x, z, 12); if (k < 0) throw new Error(`歩ける場所が無い：${x},${z}`);
    [st.x, st.z] = center(st.G, k); st.y = st.G.floorY(k) + WALK.eye;
    if (face) st.yaw = yawTo(face[0] - st.x, face[1] - st.z); else if (Math.hypot(st.x - x, st.z - z) > 0.5) st.yaw = yawTo(st.x - x, st.z - z);
    st.path = null; ring.visible = false; mapImg = null;
  }
  function startPos() {
    const at = q.get('at')?.split(',').map(Number), yq = q.get('yaw');
    if (city) { if (at?.length === 2 && at.every(isFinite)) place(at[0], at[1], 0); else place(-38, -21, 0, [-42, -34]); }   // 既定：本館の正面玄関（hq-main）の南東の前庭から玄関を向く
    else { const L = +(q.get('floor') || 1), e = D.entrances.find(e => e.kind === 'main' && e.level === 1);
      if (at?.length === 2 && at.every(isFinite)) place(at[0], at[1], L); else place(e.x, e.z, 1, D.buildings[0].floors[1].rooms.find(r => r.id === e.to)?.poly.reduce((a, p, _, A) => [a[0] + p[0] / A.length, a[1] + p[1] / A.length], [0, 0])); }   // 既定：1 階の正面玄関から受付・ロビーを向く
    if (yq) st.yaw = -yq * Math.PI / 180;
    st.started = true;
  }

  // ---- 切り替え
  let saved = null, bg0 = null;
  const di = () => window.__di;
  async function enter() {
    if (city && q.get('view') !== 'walk') { const u = new URLSearchParams(location.search); u.set('back', q.get('view') || 'labs'); u.set('view', 'walk'); location.search = u; return; }   // 都市の俯瞰は optimize.js が画面の外を削っているので、読み込み直す
    if (!city) { D = di().D; const S = di().S; saved = { floor: S.floor, cut: S.cut, zoom: S.zoom };
      PLAN ??= await fetch(new URL('./lighting-plan.json', import.meta.url)).then(r => (r.ok ? r.json() : null)).catch(() => null);   // 天井の照明器具の位置（1.4 MB。最初に歩くときに 1 回だけ読む）
      window.__walkCeil = (root, lv) => ceilings(THREE, root, D, lv, PLAN); }
    if (!st.started) startPos();
    st.on = true; if (!city) await redraw();
    scene.fog = new THREE.Fog('#ffffff', WALK.fog0, WALK.far);
    if (!city && !window.__sky) { bg0 = scene.background; scene.background = new THREE.Color('#ffffff'); }   // 本館の内部は、空の表示が無いとき背景が夜の紺。歩くときは白にする（天井を描かないため）
    for (const el of [di()?.bar, di()?.lab]) if (el) { el.dataset.d0 ??= el.style.display; el.style.display = 'none'; }
    mapBox.style.display = 'flex'; if (coarse) stick.style.display = 'block';
    if (help) { help.textContent = 'ドラッグ：見回す　床を押す：そこへ歩く　WASD・矢印：歩く（Shift で速く）　ホイール：拡大縮小'; help.style.display = coarse ? 'none' : ''; }
    url(); paint();
  }
  function exit() {
    if (city) { const u = new URLSearchParams(location.search); u.set('view', q.get('back') || 'labs'); u.delete('back'); u.delete('at'); u.delete('yaw'); location.search = u; return; }
    st.on = false; if (window.__walk) window.__walk.on = false; st.path = null; ring.visible = false; scene.fog = null; if (bg0) { scene.background = bg0; bg0 = null; }
    Object.assign(di().S, saved, { walk: false }); di().draw();   // 俯瞰の階と見せ方に戻す。カメラ（正射影）は歩く間に動かしていないので、元の位置のまま
    for (const el of [di()?.bar, di()?.lab]) if (el) el.style.display = el.dataset.d0 || '';   // 操作の帯は display:flex に戻す
    mapBox.style.display = stick.style.display = act.style.display = 'none'; actKey = '';
    if (help) { help.textContent = helpText; help.style.display = ''; }
    const u = new URLSearchParams(location.search); u.delete('view'); u.delete('at'); u.delete('yaw'); history.replaceState(null, '', '?' + u); paint();
  }
  async function redraw() { Object.assign(di().S, { walk: true, cut: 'floor', floor: st.level }); di().draw(); }
  function url() { const u = new URLSearchParams(location.search); u.set('view', 'walk'); u.set('at', `${st.x.toFixed(1)},${st.z.toFixed(1)}`); if (!city) u.set('floor', st.level); u.set('yaw', Math.round(-st.yaw * 180 / Math.PI)); history.replaceState(null, '', '?' + u); }
  async function stairGo(L, [x, z]) {   // 直階段で隣の階へ（上の端に着いたとき・下りるボタン）
    if (st.busy) return; st.busy = true; place(x, z, L); await redraw(); url(); actKey = ''; st.busy = false; }
  async function goLevel(L, core) {
    if (st.busy) return; st.busy = true; veil.style.opacity = 1; await new Promise(r => setTimeout(r, 260));
    const v = D.buildings[0].floors.find(f => f.level === L).vertical.find(v => (v.core || v.id) === core);
    place(v.at[0], v.at[1], L, null, v.land); await redraw(); url(); actKey = '';
    setTimeout(() => { veil.style.opacity = 0; st.busy = false; }, 120);
  }

  // ---- 操作（没入の視点のときだけ、画面の操作を先に受け取り、俯瞰の操作へ渡さない）
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
  function tapAt(cx, cy) {
    ndc.set(cx / innerWidth * 2 - 1, -(cy / innerHeight) * 2 + 1); ray.setFromCamera(ndc, pcam);
    plane.constant = -(st.y - WALK.eye);   // ponytail: 今の床の高さの水平面と交わる点を行き先にする（壁の向こうを押しても、回り道で行く）。段の上を押すなら物体との交差に替える
    if (!ray.ray.intersectPlane(plane, hit) || Math.hypot(hit.x - st.x, hit.z - st.z) > 80) return;
    const p = findPath(st.G, st.x, st.z, hit.x, hit.z); st.path = p?.length ? p : null;
    if (st.path) { const [x, z] = st.path.at(-1); ring.position.set(x, st.y - WALK.eye + 0.06, z); ring.visible = true; }
  }
  const mine = e => st.on && e.target === canvas;
  const H = {
    pointerdown(e) { canvas.setPointerCapture?.(e.pointerId); st.ptr.set(e.pointerId, [e.clientX, e.clientY]);
      if (st.ptr.size === 2) { const [a, b] = [...st.ptr.values()]; st.pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); st.drag = null; }
      else st.drag = { x: e.clientX, y: e.clientY, t: performance.now(), moved: false }; },
    pointermove(e) { if (!st.ptr.has(e.pointerId)) return; st.ptr.set(e.pointerId, [e.clientX, e.clientY]);
      if (st.ptr.size === 2 && st.pinch) { const [a, b] = [...st.ptr.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); zoom(st.pinch / d); st.pinch = d; return; }
      const d = st.drag; if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (!d.moved && Math.hypot(dx, dy) < 6) return; d.moved = true;
      const k = THREE.MathUtils.degToRad(pcam.fov) / innerHeight; st.yaw += dx * k; st.pitch = Math.max(-1.047, Math.min(1.047, st.pitch + dy * k)); d.x = e.clientX; d.y = e.clientY; },
    pointerup(e) { const d = st.drag; st.ptr.delete(e.pointerId); if (st.ptr.size < 2) st.pinch = 0;
      if (d && !d.moved && performance.now() - d.t < 600 && st.ptr.size === 0) tapAt(e.clientX, e.clientY); st.drag = null; },
    pointercancel(e) { st.ptr.delete(e.pointerId); st.drag = null; st.pinch = 0; },
    wheel(e) { e.preventDefault(); zoom(Math.exp(e.deltaY * 0.001)); },
  };
  const zoom = f => { pcam.fov = Math.max(25, Math.min(95, pcam.fov * f)); pcam.updateProjectionMatrix(); };
  for (const [t, f] of Object.entries(H)) addEventListener(t, e => { if (!mine(e)) return; e.stopPropagation(); f(e); }, { capture: true, passive: t !== 'wheel' });
  for (const t of ['touchstart', 'touchmove', 'touchend']) addEventListener(t, e => { if (mine(e)) e.stopPropagation(); }, { capture: true, passive: true });   // 俯瞰のピンチの操作を止める
  const KEY = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', KeyD: 'r', ArrowLeft: 'tl', ArrowRight: 'tr' };
  addEventListener('keydown', e => { if (!st.on || !KEY[e.code] || /input|textarea/i.test(e.target.tagName)) return; st.keys.add(KEY[e.code]); st.path = null; ring.visible = false; e.preventDefault(); });
  addEventListener('keyup', e => { st.keys.delete(KEY[e.code]); });
  addEventListener('blur', () => st.keys.clear());

  // ---- 動き。1 歩を半区画以下に分け、通れない所は軸ごとに滑らせる
  function ok(nx, nz) { const a = cellOf(st.G, st.x, st.z), b = cellOf(st.G, nx, nz); return b >= 0 && (a === b ? st.G.free[b] === 1 : canStep(st.G, a, b)); }
  function move(dx, dz) {
    const L = Math.hypot(dx, dz), n = Math.ceil(L / (st.G.c * 0.4)); let moved = 0;
    for (let i = 0; i < n; i++) { const sx = dx / n, sz = dz / n;
      if (ok(st.x + sx, st.z + sz)) { st.x += sx; st.z += sz; moved += L / n; } else if (ok(st.x + sx, st.z)) st.x += sx; else if (ok(st.x, st.z + sz)) st.z += sz; else break; }
    return moved;
  }
  let last = performance.now(), mapImg = null, urlT = 0;
  function tick() {
    const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
    if (!st.on) return;
    if (pcam.aspect !== innerWidth / innerHeight) { pcam.aspect = innerWidth / innerHeight; pcam.updateProjectionMatrix(); }
    const K = st.keys, fw = [-Math.sin(st.yaw), -Math.cos(st.yaw)], rt = [Math.cos(st.yaw), -Math.sin(st.yaw)];
    if (K.has('tl')) st.yaw += 1.8 * dt; if (K.has('tr')) st.yaw -= 1.8 * dt;
    let f = (K.has('f') ? 1 : 0) - (K.has('b') ? 1 : 0), s = (K.has('r') ? 1 : 0) - (K.has('l') ? 1 : 0), v = K.has('shift') || st.shift ? WALK.run : WALK.walk;
    if (!f && !s && (st.stick[0] || st.stick[1])) { f = -st.stick[1]; s = st.stick[0]; v = WALK.run; }
    if ((f || s) && !st.busy) { const m = Math.hypot(f, s) > 1 ? Math.hypot(f, s) : 1; move((fw[0] * f + rt[0] * s) / m * v * dt, (fw[1] * f + rt[1] * s) / m * v * dt); }
    else if (st.path && !st.busy) {
      const [tx, tz] = st.path[0], dx = tx - st.x, dz = tz - st.z, d = Math.hypot(dx, dz), stp = Math.min(d, WALK.tap * dt);
      if (!st.drag?.moved) { let a = yawTo(dx, dz) - st.yaw; a = Math.atan2(Math.sin(a), Math.cos(a)); st.yaw += a * Math.min(1, dt * 4); }
      const got = d > 1e-4 ? move(dx / d * stp, dz / d * stp) : 0;
      if (d - got < 0.05) { st.path.shift(); if (!st.path.length) { st.path = null; ring.visible = false; } }
      else if (got < stp * 0.3) { st.path = null; ring.visible = false; }   // 止まったら道をやめる
    }
    const k = cellOf(st.G, st.x, st.z), fy = (k >= 0 ? st.G.floorY(k) : st.y - WALK.eye) + WALK.eye;
    if (!city && k >= 0 && !st.busy) { const s = st.G.stairs?.find(s => st.G.rise[k] > s.it.h - 0.35 && sdRect(s.it, st.x, st.z) < 0.3); if (s) stairGo(st.level + 1, s.top); }   // 直階段の上の端で上の階へ移る
    st.y += (fy - st.y) * Math.min(1, dt * 8);
    pcam.position.set(st.x, st.y, st.z); pcam.rotation.set(st.pitch, st.yaw, 0); pcam.updateMatrixWorld();
    if (scene.fog && scene.background?.isColor && city) scene.fog.color.copy(scene.background);
    if (city) { const t = document.getElementById('hq-go'); if (t) t.style.display = 'none'; }   // 俯瞰の案内「本館の内部を見る」（hq-exterior.js が正射影のカメラで毎フレーム置く）を歩く間は隠す
    actions(k); minimap(k);
    if (now - urlT > 1500) { urlT = now; url(); }
    window.__walk = { on: st.on, x: +st.x.toFixed(2), z: +st.z.toFixed(2), y: +st.y.toFixed(2), floor: city ? null : st.level, room: st.G.name(k), yaw: +st.yaw.toFixed(3), pitch: +st.pitch.toFixed(3), fov: +pcam.fov.toFixed(1), walking: !!st.path, free: k >= 0 ? st.G.free[k] : 0 };
  }
  // 階段・エレベーター（乗り場の空間の中で vertical の at から 3.5 m）で階を選ぶボタン。本館の入口（3 m）で都市へ出る。都市では本館の入口（4 m）で中へ入る
  function actions() {
    let key = '', html = '';
    if (city) { const e = OUT.shells[0].entrances.find(e => e.y < 3 && Math.hypot(e.x - st.x, e.z - st.z) < 4);
      if (e) { const u = new URLSearchParams(location.search); u.set('plan', 'di'); u.set('view', 'walk'); u.set('floor', 1); u.set('at', `${e.x},${e.z}`); u.delete('back'); u.delete('yaw');
        key = e.id; html = `<span>本館の入口（${e.note.split('（')[0]}）</span><button data-go="?${u}" style="${btn};background:#1F4E79;color:#fff">中へ入る</button>`; } }
    else {
      const F = D.buildings[0].floors, f = F.find(f => f.level === st.level), v = f.vertical.find(v => v.at && Math.hypot(v.at[0] - st.x, v.at[1] - st.z) < 3.5 && (!(v._land ??= nearestFree(st.G, ...v.at, 8, st.G.inSpace(v.land)) >= 0) || st.G.inSpace(v.land)(cellOf(st.G, st.x, st.z))));   // 乗り場の空間の中で、at から 3.5 m（乗り場が 8 m の中に無い設備は、at からの距離だけで決める）
      if (v) { const core = v.core || v.id, Ls = F.filter(g => g.vertical.some(w => (w.core || w.id) === core)).map(g => g.level), lift = /core|elevator|freight/.test(v.kind);
        key = core + st.level; html = `<span>${lift ? 'エレベーター' : '階段'}：</span>` + Ls.map(L => `<button data-lv="${L}" data-core="${core}" ${L === st.level ? 'disabled' : ''} aria-label="${fname(L)} 階${L === st.level ? '（今いる階）' : 'へ行く'}" style="${fbtn};${L === st.level ? flit : ''}">${fname(L)}</button>`).join(''); }
      const e = D.entrances.find(e => e.level === st.level && /main|side|join/.test(e.kind) && Math.hypot(e.x - st.x, e.z - st.z) < 3);
      if (e) { const u = new URLSearchParams(location.search); u.set('plan', 'd'); u.set('view', 'walk'); u.set('at', `${e.x},${e.z}`); ['floor', 'cut', 'zoom', 'yaw', 'b'].forEach(k => u.delete(k));
        key += e.to + e.x; html += `<span>${e.note.split('（')[0]}</span><button data-go="?${u}" style="${btn};background:#1F4E79;color:#fff">外へ出る</button>`; }
    }
    if (!city && st.level > 0) gridFor(st.level - 1).stairs.forEach((s, i) => { if (Math.hypot(s.top[0] - st.x, s.top[1] - st.z) < 2.5) { key += 'sd' + i; html += `<span>階段：</span><button data-sd="${i}" aria-label="${fname(st.level - 1)} 階へ下りる" style="${fbtn}">${fname(st.level - 1)}</button>`; } });   // 直階段の上の端
    if (key !== actKey) { actKey = key; act.innerHTML = html; act.style.display = html ? 'flex' : 'none'; }
  }
  // 小さい地図：今の階の格子を 1 区画 1 画素の絵にし、自分を中心に 50 m 四方を切り出す。北が上
  function minimap(k) {
    const G = st.G;
    if (!mapImg) { mapImg = document.createElement('canvas'); mapImg.width = G.nx; mapImg.height = G.nz; const c = mapImg.getContext('2d'), im = c.createImageData(G.nx, G.nz);
      for (let i = 0; i < G.nx * G.nz; i++) { const col = G.free[i] ? [233, 237, 242] : (G.sp ? G.sp[i] >= 0 : G.h[i] < Infinity) ? [196, 204, 214] : G.water?.[i] ? [191, 224, 242] : null;
        if (col) { im.data.set(col, i * 4); im.data[i * 4 + 3] = 255; } }
      c.putImageData(im, 0, 0); }
    const W = mc.canvas.width, span = 50 / G.c, px = (st.x - G.x0) / G.c, pz = (st.z - G.z0) / G.c;
    mc.clearRect(0, 0, W, W); mc.imageSmoothingEnabled = false; mc.drawImage(mapImg, px - span / 2, pz - span / 2, span, span, 0, 0, W, W);
    if (st.path) { mc.strokeStyle = '#2f9bd6'; mc.lineWidth = 3; mc.beginPath(); mc.moveTo(W / 2, W / 2); for (const [x, z] of st.path) mc.lineTo(W / 2 + (x - st.x) / G.c * W / span, W / 2 + (z - st.z) / G.c * W / span); mc.stroke(); }
    mc.save(); mc.translate(W / 2, W / 2); mc.rotate(-st.yaw); mc.fillStyle = '#e8573f'; mc.beginPath(); mc.moveTo(0, -16); mc.lineTo(10, 10); mc.lineTo(0, 4); mc.lineTo(-10, 10); mc.closePath(); mc.fill(); mc.restore();
    const nm = (city ? '' : (st.level === 0 ? 'B1' : st.level + ' 階') + '・') + (G.name(k) || '—'); if (roomEl.textContent !== nm) roomEl.textContent = nm;
  }
  addEventListener('keydown', e => { if (e.key === 'Shift') st.shift = true; }); addEventListener('keyup', e => { if (e.key === 'Shift') st.shift = false; });

  paint();
  if (city) window.__walkSelf = async () => { const r = []; await cityCheck(site, (c, m) => r.push((c ? '合格' : '不合格') + '：' + m)); return r; };
  if (q.get('view') === 'walk' || q.get('walk') === '1') await enter();
  return { get on() { return st.on; }, cam: pcam, tick, enter, exit };
}

// ================= 自己検査：node lab/concepts/d/walk-mode.js
if (typeof process !== 'undefined' && process.argv?.[1]?.endsWith('walk-mode.js')) {
  const fs = await import('fs'), ok = (c, m) => { console.log((c ? '合格' : '不合格') + '：' + m); if (!c) process.exitCode = 1; };
  const D = JSON.parse(fs.readFileSync(new URL('./floors.json', import.meta.url), 'utf8'));
  let t = performance.now(); const G = interiorGrid(D, 1), F = D.buildings[0].floors[1], cen = p => p.reduce((a, q) => [a[0] + q[0] / p.length, a[1] + q[1] / p.length], [0, 0]);
  console.log(`1 階の格子：${G.nx}×${G.nz} 区画・歩ける ${G.free.reduce((a, b) => a + b, 0)} 区画・${(performance.now() - t).toFixed(0)} ms`);
  const e = D.entrances.find(e => e.kind === 'main' && e.level === 1), s = nearestFree(G, e.x, e.z), [vx, vz] = cen(F.corridors.find(c => c.id === 'lab-1-valley').poly);
  t = performance.now(); const p = findPath(G, ...center(G, s), vx, vz);
  ok(p && Math.hypot(p.at(-1)[0] - vx, p.at(-1)[1] - vz) < 2, `1 階の受付（正面玄関）から研究の谷まで道が見つかる（折れ点 ${p?.length} 個・${(performance.now() - t).toFixed(0)} ms）`);
  ok(G.name(s) === '受付・ロビー', `開始点は受付・ロビーの中（${G.name(s)}）`);
  // 壁：扉から 2 m 以上離れた部屋の輪郭の辺の中点
  const r = F.rooms.find(r => r.id === 'lab-1-vlm'), wall = r.poly.map((a, i) => { const b = r.poly[(i + 1) % r.poly.length]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }).find(m => r.doors.every(d => Math.hypot(d.x - m[0], d.z - m[1]) > 2));
  ok(!G.free[cellOf(G, ...wall)], `壁の上の点（${wall.map(v => v.toFixed(1))}）は歩けない`);
  const it = F.rooms.flatMap(r => r.items).find(i => solidItem(i) && i.w >= 0.8 && i.d >= 0.8 && (i.t === 'desk' || i.t === 'shelf' || i.t === 'cabinet' || i.t === 'table'));
  ok(!G.free[cellOf(G, it.x, it.z)], `家具の底面の点（${it.t}、${it.x},${it.z}）は歩けない`);
  const d = r.doors[0]; ok(clear(G, d.x - (cen(r.poly)[0] - d.x) * 0.3, d.z - (cen(r.poly)[1] - d.z) * 0.3, d.x + (cen(r.poly)[0] - d.x) * 0.15, d.z + (cen(r.poly)[1] - d.z) * 0.15) || !!findPath(G, d.x - (cen(r.poly)[0] - d.x) * 0.3, d.z - (cen(r.poly)[1] - d.z) * 0.3, ...cen(r.poly)), `VLM 読み取り実験室へ扉から入れる`);
  const site = await import('./site.js').catch(() => null);   // site.js は c/geo.js から three を読むため、three の無い Node では都市の検査を省く（ブラウザの確認で行う）
  if (!site) console.log('省略：都市の格子の検査（site.js が three を読むため。ブラウザで window.__walkSelf() を呼ぶ）');
  else await cityCheck(site, ok);
}
export async function cityCheck(site, ok) {
  const [sp, isp] = await Promise.all([import('./spots.js'), import('./interior-spots.js')]);
  let t = performance.now(); const O = outdoorGrid(sp.PATHS, sp.PATHS.nodes.length - isp.PATHS.nodes.length, site);
  console.log(`都市の格子：${O.nx}×${O.nz} 区画・歩ける ${O.free.reduce((a, b) => a + b, 0)} 区画・${(performance.now() - t).toFixed(0)} ms`);
  ok(!O.free[cellOf(O, ...site.LAKE_C)], '湖の上は歩けない');
  const o = nearestFree(O, -38, -21); t = performance.now(); const q2 = findPath(O, ...center(O, o), -42, -34);
  ok(!!q2, `都市の開始点から本館の正面玄関まで道が見つかる（${(performance.now() - t).toFixed(0)} ms）`);
  const pz = findPath(O, ...center(O, o), site.PLAZA.x, site.PLAZA.z); ok(!!pz, '都市の開始点から中央の広場の底まで道が見つかる');
}
