// 研究所の物理の共通部品（LAB-SPEC-physics.md）。three.js に依存しないので、ブラウザでも node でも動く。
// 1 つの配置データ（layout.json の rooms・furniture と objtypes.json）から、次を作る。
//   ・衝突の形（家具・壁・ゲートの筐体・部屋の外）と、0.1 m の格子の「最も近い障害物までの距離」
//   ・体格の種類（S・M・L）ごとの通れる格子（1 回だけ作る）と、階段のマス
//   ・利用位置の表（"場所#枠"。サーバー life.py の assign_slots の枠の番号と同じ）
//   ・A*（斜めは角を切らない）、体の半径で確かめた経路の間引き、失敗の理由
//   ・キャラクターどうしの局所の回避（空間の格子のバケットで近くだけを見る）
//   ・配置の検査（13 節）
// 新しい施設（アトリウム・カフェテリア・屋外）も、layout.json に家具を足すだけでこの部品を使える。
export const CS = 0.1;
const D2R = Math.PI / 180;

// ---------- 配置データ → 衝突の形 ----------
const rot2 = (dx, dz, a) => [dx * Math.cos(a) + dz * Math.sin(a), -dx * Math.sin(a) + dz * Math.cos(a)];   // three.js の rotation.y と同じ向き
export function recordRot(R) { return (R.rot || 0) * D2R; }
export function shapesOf(R, T = {}) {   // 家具 1 つの衝突の形（世界の座標）
  if (R.decor) return [];
  const a = recordRot(R), s = R.s ?? 1, k = T.scale_by === 's' ? s : 1, pad = T.pad ?? 0, out = [];
  const add = (p, extra = {}) => { const [ox, oz] = rot2(p.dx || 0, p.dz || 0, a), base = { id: R.id, cx: R.x + ox, cz: R.z + oz, ...extra };
    if (p.r != null) out.push({ ...base, kind: 'circle', r: p.r * k }); else out.push({ ...base, kind: 'rect', hw: p.w / 2, hd: p.d / 2, rot: a }); };
  if (T.shape === 'circle') add({ r: (R.r ?? T.r) });
  else { const w = R.w ?? T.w, d = R.d ?? T.d; if (w == null || d == null) return null; add({ w: w + pad, d: d + pad }); }
  for (const p of T.parts || []) add(p, p.use != null ? { use: p.use } : {});
  if (R.stools) for (const [i, ang] of R.stools.a.entries()) add({ dx: Math.sin(ang) * R.stools.r, dz: Math.cos(ang) * R.stools.r, r: T.stool_r ?? 0.18 }, (R.seats || []).includes(i) ? { use: (R.seats || []).indexOf(i) } : {});
  if (T.chairs) for (const x of T.chairs.x) for (const z of T.chairs.z) add({ dx: x, dz: z, r: T.chairs.r });
  if (T.use_self) out.forEach(o => o.use = 0);
  return out; }
export function usesOf(R, T = {}) {   // 利用位置（世界の座標）。key は "場所#枠"
  const a = recordRot(R), out = []; let list = R.uses || T.uses || [];
  if (R.stools && R.seats) list = R.seats.map(i => { const ang = R.stools.a[i], dx = Math.sin(ang) * R.stools.r, dz = Math.cos(ang) * R.stools.r, l = Math.hypot(dx, dz);
    return { dx, dz, face: Math.atan2(-dx, -dz) / D2R, pose: 'sit', approach: [dx + dx / l * 0.5, dz + dz / l * 0.5] }; });
  list.forEach((u, i) => { const [ox, oz] = rot2(u.dx, u.dz, a), ap = u.approach ? rot2(u.approach[0], u.approach[1], a) : null;
    out.push({ key: R.place ? `${R.place}#${(R.slot0 || 0) + i}` : `${R.id}#${i}`, place: R.place || null, slot: (R.slot0 || 0) + i, idx: i, furn: R.id, room: R.room,
      x: R.x + ox, z: R.z + oz, rot: a + (u.face || 0) * D2R, pose: u.pose || 'stand', static: !!u.static, ax: ap ? R.x + ap[0] : null, az: ap ? R.z + ap[1] : null }); });
  return out; }
export function inShape(o, x, z, grow = 0) {
  if (o.kind === 'circle') return (x - o.cx) ** 2 + (z - o.cz) ** 2 <= (o.r + grow) ** 2;
  const [u, v] = rot2(x - o.cx, z - o.cz, -o.rot); return Math.abs(u) <= o.hw + grow && Math.abs(v) <= o.hd + grow; }
const shapeBox = o => o.kind === 'circle' ? [o.cx - o.r, o.cx + o.r, o.cz - o.r, o.cz + o.r]
  : (() => { const c = Math.abs(Math.cos(o.rot)), s = Math.abs(Math.sin(o.rot)), ex = o.hw * c + o.hd * s, ez = o.hw * s + o.hd * c; return [o.cx - ex, o.cx + ex, o.cz - ez, o.cz + ez]; })();

// ---------- 壁・ドア・段差（lab/index.html の描画と同じ規則で、部屋の矩形とドアから作る）----------
const WSTEP = 0.1, r6 = v => Math.round(v * 1e6) / 1e6;   // 壁の走査の刻み（部屋の寸法は 0.1 m の倍数）
export const doorKey = (a, b, horiz, line, c) => `${[a, b].sort().join('|')}|${horiz ? 'h' : 'v'}${line.toFixed(2)},${c.toFixed(2)}`;
export function buildArch(L) {
  const ROOMS = L.rooms, RM = Object.fromEntries(ROOMS.map(r => [r.id, r])), roomAt = (x, z) => ROOMS.find(r => x >= r.x && x < r.x + r.w && z >= r.z && z < r.z + r.d);
  const DOORS = [], seen = new Set();
  for (const r of ROOMS) for (const d of r.doors || []) {
    const horiz = d.side === 'n' || d.side === 's', line = d.side === 'n' ? r.z : d.side === 's' ? r.z + r.d : d.side === 'w' ? r.x : r.x + r.w;
    const c = (horiz ? r.x : r.z) + d.at, k = doorKey(r.id, d.to, horiz, line, c); if (seen.has(k)) continue; seen.add(k);   // 同じ 2 室の間に、位置の違うドアを複数置ける（両側の部屋が同じ位置で書いたドアは 1 つにまとめる）
    DOORS.push({ id: k, a: r.id, b: d.to, side: d.side, horiz, line, c, w: d.w, x: horiz ? c : line, z: horiz ? line : c, auto: !!d.auto, glass: !!d.glass, conv: !!d.conveyor, stairs: !!d.stairs, ramp: !!d.ramp, gate: !!d.gate, res: d.resident_only ? (RM[d.to]?.circulation ? r.id : d.to) : null }); }   // res：この部屋を出発か到着にする経路のみが通る扉（通り抜けに使わせない）
  const sideInfo = (r, s) => s === 'n' ? { horiz: true, line: r.z, a0: r.x, n: r.w, out: -1 } : s === 's' ? { horiz: true, line: r.z + r.d, a0: r.x, n: r.w, out: 1 } : s === 'w' ? { horiz: false, line: r.x, a0: r.z, n: r.d, out: -1 } : { horiz: false, line: r.x + r.w, a0: r.z, n: r.d, out: 1 };
  const WSEG = [];
  for (const r of ROOMS) { if (r.outdoor) continue;
    for (const s of ['n', 's', 'w', 'e']) { const si = sideInfo(r, s), runs = []; let cur = null;
      for (let k = 0, n = Math.round(si.n / WSTEP); k < n; k++) { const m = si.a0 + (k + 0.5) * WSTEP, nb = si.horiz ? roomAt(m, si.line + si.out * 0.05) : roomAt(si.line + si.out * 0.05, m), id = nb?.id ?? '', u0 = r6(si.a0 + k * WSTEP), u1 = r6(si.a0 + (k + 1) * WSTEP);
        if (cur && cur.id === id) cur.u1 = u1; else runs.push(cur = { id, nb, u0, u1 }); }
      for (const rn of runs) { const ds = DOORS.filter(d => d.horiz === si.horiz && Math.abs(d.line - si.line) < 1e-6 && ((d.a === r.id && d.b === rn.nb?.id) || (d.b === r.id && d.a === rn.nb?.id)) && d.c >= rn.u0 - 1e-6 && d.c <= rn.u1 + 1e-6).sort((a, b) => a.c - b.c);
        let a = rn.u0; const push = (u0, u1) => { if (u1 - u0 >= 0.02) WSEG.push({ horiz: si.horiz, line: si.line, a: u0, b: u1, room: r.id }); };
        for (const d of ds) { push(a, d.c - d.w / 2); a = d.c + d.w / 2; } push(a, rn.u1); } } }
  const RAMPS = [];
  for (const d of DOORS) { const A = RM[d.a], B = RM[d.b], diff = Math.abs(A.floor_h - B.floor_h); if (diff < 0.05) continue;
    const lo = A.floor_h < B.floor_h ? A : B, hi = lo === A ? B : A, Ln = Math.max(1.0, diff * 2.0), dir = d.horiz ? Math.sign(lo.z + lo.d / 2 - d.line) : Math.sign(lo.x + lo.w / 2 - d.line), wd = d.w + (d.stairs ? 0.6 : 0.2);
    const rp = { door: d.id, horiz: d.horiz, line: d.line, c: d.c, wd, dir, Ln, hi: hi.floor_h, lo: lo.floor_h, stairs: !d.ramp, hiRoom: hi.id };   // stairs：段（ステップ）。ドアの ramp が付いた段差はスロープで、車輪の担当も通れる
    if (d.horiz) Object.assign(rp, { x0: d.c - wd / 2, x1: d.c + wd / 2, z0: Math.min(d.line, d.line + dir * Ln), z1: Math.max(d.line, d.line + dir * Ln) });
    else Object.assign(rp, { z0: d.c - wd / 2, z1: d.c + wd / 2, x0: Math.min(d.line, d.line + dir * Ln), x1: Math.max(d.line, d.line + dir * Ln) });
    RAMPS.push(rp); }
  return { ROOMS, RM, roomAt, DOORS, WSEG, RAMPS }; }

// ---------- 世界を作る（配置が変わったときだけ呼ぶ。毎フレームは作らない）----------
export function build(L, OT, o = {}) {
  const A = buildArch(L), { ROOMS, roomAt } = A, T = OT.types || {}, BW = L.size.w, BD = L.size.d, NX = Math.ceil(BW / CS), NZ = Math.ceil(BD / CS);
  const W = { ...A, L, OT, BW, BD, NX, NZ, issues: [], shapes: [], furn: {}, uses: {}, log: [], cls: OT.classes };
  for (const R of L.furniture || []) { const t = T[R.type]; W.furn[R.id] = R; if (!t) { W.issues.push({ kind: 'unknown_type', id: R.id, msg: `種類 ${R.type} が objtypes.json に無い` }); continue; }
    const sh = shapesOf(R, t); if (sh === null) { W.issues.push({ kind: 'no_collision', id: R.id, msg: '衝突の大きさ（w・d か r）が無い' }); continue; }
    W.shapes.push(...sh); for (const u of usesOf(R, t)) { if (W.uses[u.key]) W.issues.push({ kind: 'dup_slot', id: R.id, msg: `利用位置 ${u.key} が重複` }); W.uses[u.key] = u; } }
  const sec = ROOMS.find(r => r.security)?.security;   // 入館ゲートの筐体と通路（layout.json の lob.security）
  W.lanes = [];
  if (sec) { const hx = sec.housings_x, zc = (sec.z0 + sec.z1) / 2;
    hx.forEach((x, i) => W.shapes.push({ id: 'gate.housing' + i, kind: 'rect', cx: x, cz: zc, hw: 0.1, hd: (sec.z1 - sec.z0) / 2, rot: 0 }));
    (sec.lanes || []).forEach((ln, i) => W.lanes.push({ id: ln.id, dir: ln.dir, x0: hx[i] + 0.1, x1: hx[i + 1] - 0.1, z0: sec.z0, z1: sec.z1 })); }
  for (const s of W.shapes) s.box = shapeBox(s);
  // 格子：RAW＝通れない（部屋の外・壁・家具・ゲートの通路・送り台の戸口）。STAIR＝段差。DIST＝最も近い通れないマスまでの距離（m）
  const N = NX * NZ, RAW = new Uint8Array(N), STAIR = new Uint8Array(N), GATE = new Uint8Array(N), idx = (i, j) => j * NX + i, ci = v => Math.floor(v / CS);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) if (!roomAt((i + 0.5) * CS, (j + 0.5) * CS)) RAW[idx(i, j)] = 1;
  const fillBox = (x0, x1, z0, z1, arr, test) => { for (let j = Math.max(0, ci(z0)); j <= Math.min(NZ - 1, ci(z1)); j++) for (let i = Math.max(0, ci(x0)); i <= Math.min(NX - 1, ci(x1)); i++) { const x = (i + 0.5) * CS, z = (j + 0.5) * CS; if (x >= x0 && x <= x1 && z >= z0 && z <= z1 && (!test || test(x, z))) arr[idx(i, j)] = 1; } };
  const WT = 0.125;   // 壁の厚さの半分（描画の間仕切りは 0.25 m）
  for (const w of A.WSEG) if (w.horiz) fillBox(w.a, w.b, w.line - WT, w.line + WT, RAW); else fillBox(w.line - WT, w.line + WT, w.a, w.b, RAW);
  for (const d of A.DOORS) if (d.conv) { if (d.horiz) fillBox(d.c - d.w / 2, d.c + d.w / 2, d.line - WT, d.line + WT, RAW); else fillBox(d.line - WT, d.line + WT, d.c - d.w / 2, d.c + d.w / 2, RAW); }
  for (const s of W.shapes) fillBox(...s.box, RAW, (x, z) => inShape(s, x, z));
  for (const ln of W.lanes) { fillBox(ln.x0, ln.x1, ln.z0, ln.z1, RAW); fillBox(ln.x0, ln.x1, ln.z0, ln.z1, GATE); }
  for (const p of A.RAMPS) if (p.stairs) fillBox(p.x0, p.x1, p.z0, p.z1, STAIR);
  const DIST = edt(RAW, NX, NZ), RAWO = RAW.map((v, n) => GATE[n] ? 0 : v), DISTO = edt(RAWO, NX, NZ);   // DISTO：ゲートを開けたときの距離（ゲートを通る本人の確認と、つながりの検査に使う）
  const CLS = {}; for (const [k, r] of Object.entries(OT.classes || {})) { if (typeof r !== 'number') continue; const g = new Uint8Array(N); for (let n = 0; n < N; n++) g[n] = DIST[n] >= r ? 1 : 0; CLS[k] = g; }   // 体格の種類ごとの通れる格子
  Object.assign(W, { RAW, STAIR, GATE, DIST, DISTO, CLS, idx, ci,
    G: { g: new Float32Array(N), par: new Int32Array(N), seen: new Uint32Array(N), closed: new Uint32Array(N), gen: 0, heap: new Int32Array(N * 4), hf: new Float32Array(N * 4) } });
  // 住人用の扉（layout.json のドアの resident_only）：扉の線の前後 0.3 m のマス。route が、出発も到着もその部屋でない経路から外す
  // RESMAP：マス → 住人用の扉の番号 + 1（0 は扉でない）。扉が多くても、マス 1 つの判定は表を 1 回引くだけにする
  W.RESMAP = new Uint16Array(N);
  W.RES = A.DOORS.filter(d => d.res).map((d, k) => { const cells = new Set(), m = new Uint8Array(N); if (d.horiz) fillBox(d.c - d.w / 2, d.c + d.w / 2, d.line - 0.3, d.line + 0.3, m); else fillBox(d.line - 0.3, d.line + 0.3, d.c - d.w / 2, d.c + d.w / 2, m); m.forEach((v, n) => { if (v) { cells.add(n); W.RESMAP[n] = k + 1; } }); return { room: d.res, cells }; });
  W.fl = (x, z) => roomAt(x, z)?.floor_h ?? 0;
  return W; }

// 距離変換（Felzenszwalb の 2 乗距離の 1 次元の変換を縦横に 2 回）。結果は、マスの中心から最も近い通れないマスの縁までの距離（m）
function edt(RAW, NX, NZ) {
  const INF = 1e12, f = new Float64Array(Math.max(NX, NZ)), d = new Float64Array(Math.max(NX, NZ)), v = new Int32Array(Math.max(NX, NZ)), z = new Float64Array(Math.max(NX, NZ) + 1), G = new Float64Array(NX * NZ);
  const pass = (n) => { let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF; for (let q = 1; q < n; q++) { let s; for (;;) { s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); if (s <= z[k]) { k--; if (k < 0) { k = 0; break; } } else break; } k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
    k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) ** 2 + f[v[k]]; } };
  for (let i = 0; i < NX; i++) { for (let j = 0; j < NZ; j++) f[j] = RAW[j * NX + i] ? 0 : INF; pass(NZ); for (let j = 0; j < NZ; j++) G[j * NX + i] = d[j]; }
  const out = new Float32Array(NX * NZ);
  for (let j = 0; j < NZ; j++) { for (let i = 0; i < NX; i++) f[i] = G[j * NX + i]; pass(NX); for (let i = 0; i < NX; i++) out[j * NX + i] = RAW[j * NX + i] ? 0 : Math.sqrt(d[i]) * CS - CS / 2; }
  return out; }

// ---------- 通れるかの判定 ----------
// body：{ r, cls, wheels }。opt.ignore：衝突から外す家具の id（接触する動作の間だけ）。opt.dyn(i, j)：一時的に塞ぐマス（他のキャラクター）
export function cellOk(W, n, body, opt = {}) {
  if (!Number.isInteger(n) || n < 0 || n >= W.NX * W.NZ) return false;
  if (W.DIST[n] < body.r) return false;
  if (body.wheels && W.STAIR[n]) return false;
  if (opt.dyn && opt.dyn(n)) return false;
  return true; }
export function pointOk(W, x, z, body, opt) { if (!Number.isFinite(x) || !Number.isFinite(z)) return false; const i = W.ci(x), j = W.ci(z); if (i < 0 || j < 0 || i >= W.NX || j >= W.NZ) return false; return cellOk(W, W.idx(i, j), body, opt); }
export function blockedExact(W, x, z, ignore) {   // 中心が障害物の中にあるか（貫通の数え方）。ignore は利用中の家具の id
  const r = W.roomAt(x, z); if (!r) return 'outside';
  for (const w of W.WSEG) if (w.horiz ? Math.abs(z - w.line) < 0.125 && x >= w.a && x <= w.b : Math.abs(x - w.line) < 0.125 && z >= w.a && z <= w.b) return 'wall';
  for (const s of W.shapes) { if (s.id === ignore || x < s.box[0] || x > s.box[1] || z < s.box[2] || z > s.box[3]) continue; if (inShape(s, x, z)) return s.id; }
  return null; }
export function segOk(W, ax, az, bx, bz, body, opt) {   // 線分の全体が、体の半径で通れるか（間引き・補間の後の検査）
  if (![ax, az, bx, bz].every(Number.isFinite)) return false;
  const d = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(d / (CS * 0.5)));
  for (let k = 0; k <= n; k++) { const u = k / n; if (!pointOk(W, ax + (bx - ax) * u, az + (bz - az) * u, body, opt)) return false; } return true; }
// 着席・離席では、利用する家具だけを除外する。壁・別の家具・ゲートの通路は残す。
export function contactSegOk(W, ax, az, bx, bz, body, furn) {
  if (!W.furn[furn] || ![ax, az, bx, bz].every(Number.isFinite)) return false;
  const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / (CS * 0.5))), r = body.r;
  for (let k = 0; k <= n; k++) {
    const t = k / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
    if (!Number.isFinite(x) || !Number.isFinite(z) || !W.roomAt(x, z)) return false;
    if (body.wheels && W.STAIR[W.idx(W.ci(x), W.ci(z))]) return false;
    for (const w of W.WSEG) if (w.horiz
      ? Math.abs(z - w.line) <= 0.125 + r && x >= w.a - r && x <= w.b + r
      : Math.abs(x - w.line) <= 0.125 + r && z >= w.a - r && z <= w.b + r) return false;
    for (const s of W.shapes) if (s.id !== furn && inShape(s, x, z, r)) return false;
    if (W.GATE[W.idx(W.ci(x), W.ci(z))]) return false;
  }
  return true;
}
// 体格に合う接近位置。小柄な担当の位置をそのまま使わず、同じ部屋の近傍で、家具への最後の区間も通れる点を選ぶ。
export function useApproach(W, use, body, opt = {}) {
  const ax = use.ax ?? use.x, az = use.az ?? use.z;
  const ok = (x, z) => W.roomAt(x, z)?.id === use.room && pointOk(W, x, z, body, opt) && contactSegOk(W, x, z, use.x, use.z, body, use.furn);
  if (ok(ax, az)) return [ax, az];
  let best = null, distance = Infinity;
  const radius = 0.6, cells = Math.ceil(radius / CS), i0 = W.ci(ax), j0 = W.ci(az);
  for (let di = -cells; di <= cells; di++) for (let dj = -cells; dj <= cells; dj++) {
    const x = (i0 + di + 0.5) * CS, z = (j0 + dj + 0.5) * CS, d = (x - ax) ** 2 + (z - az) ** 2;
    if (d <= radius * radius && d < distance && ok(x, z)) { best = [x, z]; distance = d; }
  }
  return best;
}
export function nearestFree(W, x, z, body, opt = {}, maxR = 3) {   // 最も近い通れる位置（再読み込みの復元・立つ位置）
  if (pointOk(W, x, z, body, opt)) return [x, z];
  const i0 = W.ci(x), j0 = W.ci(z), R = Math.ceil(maxR / CS); let best = null, bd = 1e9;
  for (let r = 1; r <= R && !best; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue; const i = i0 + di, j = j0 + dj;
    if (i < 0 || j < 0 || i >= W.NX || j >= W.NZ || !cellOk(W, W.idx(i, j), body, opt)) continue; if (opt.room && W.roomAt((i + 0.5) * CS, (j + 0.5) * CS)?.id !== opt.room) continue;
    const dd = di * di + dj * dj; if (dd < bd) { bd = dd; best = [(i + 0.5) * CS, (j + 0.5) * CS]; } }
  return best; }

// ---------- A*（8 方向。斜めは、隣の縦と横の両方が通れるときだけ。角を切らない）----------
function astar(W, s, t, body, opt) {
  const { NX, G } = W, gen = ++G.gen, tI = t % NX, tJ = (t / NX) | 0; let hn = 0;
  const h = n => { const dx = Math.abs((n % NX) - tI), dz = Math.abs(((n / NX) | 0) - tJ); return dx + dz - 0.586 * Math.min(dx, dz); };
  const push = (n, f) => { let k = hn++; G.heap[k] = n; G.hf[k] = f; while (k > 0) { const p = (k - 1) >> 1; if (G.hf[p] <= G.hf[k]) break; [G.heap[p], G.heap[k]] = [G.heap[k], G.heap[p]]; [G.hf[p], G.hf[k]] = [G.hf[k], G.hf[p]]; k = p; } };
  const pop = () => { const top = G.heap[0]; hn--; if (hn > 0) { G.heap[0] = G.heap[hn]; G.hf[0] = G.hf[hn]; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < hn && G.hf[l] < G.hf[m]) m = l; if (r < hn && G.hf[r] < G.hf[m]) m = r; if (m === k) break; [G.heap[m], G.heap[k]] = [G.heap[k], G.heap[m]]; [G.hf[m], G.hf[k]] = [G.hf[k], G.hf[m]]; k = m; } } return top; };
  const ok = n => n === t || n === s || cellOk(W, n, body, opt);
  G.seen[s] = gen; G.g[s] = 0; G.par[s] = -1; push(s, h(s)); let best = s, bh = h(s), it = 0;
  while (hn > 0 && hn < G.heap.length - 8) { const n = pop(); if (G.closed[n] === gen) continue; G.closed[n] = gen; if (n === t) return { found: true, end: t }; if (++it > 400000) break;
    const hv = h(n); if (hv < bh) { bh = hv; best = n; }
    const ni = n % NX, nj = (n / NX) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const a = ni + di, b = nj + dj; if (a < 0 || b < 0 || a >= NX || b >= W.NZ) continue; const m = b * NX + a;
      if (!ok(m) || (di && dj && (!ok(nj * NX + a) || !ok(b * NX + ni)))) continue;
      const c = G.g[n] + (di && dj ? 1.4142 : 1); if (G.seen[m] !== gen || c < G.g[m]) { G.seen[m] = gen; G.g[m] = c; G.par[m] = n; push(m, c + h(m)); } } }
  return { found: false, end: best }; }

// 経路：点の列（出発点を除く）。失敗しても直線やテレポートで代わりにしない。ok=false のときは、行ける中で目的地に最も近い点までの経路と理由を返す（呼び出し側で待つ・別の目的地を選ぶ）
export function route(W, fx, fz, tx, tz, body, opt = {}) {
  if (W.RES?.length) { const rs = W.roomAt(fx, fz)?.id, rt = W.roomAt(tx, tz)?.id, lock = W.RES.filter(q => q.room !== rs && q.room !== rt);   // 住人用の扉を閉じた扱いにする（出発か到着がその部屋なら通れる）
    if (lock.length) { const d0 = opt.dyn, M = W.RESMAP, R = W.RES; opt = { ...opt, dyn: n => !!(d0 && d0(n)) || (M[n] > 0 && R[M[n] - 1].room !== rs && R[M[n] - 1].room !== rt) }; } }
  const b0 = { ...body }, start = pointOk(W, fx, fz, b0, opt) ? [fx, fz] : opt.exitUse ? useApproach(W, opt.exitUse, b0, opt) : nearestFree(W, fx, fz, b0, opt, 1.5);
  if (!start) return { pts: [], ok: false, reason: 'start_blocked' };
  let goal = [tx, tz], contact = null;
  if (opt.use) { const ap = useApproach(W, opt.use, b0, opt); if (!ap) return { pts: [], ok: false, reason: 'goal_blocked' }; goal = ap; contact = [tx, tz]; }
  else if (!pointOk(W, tx, tz, b0, opt)) { const ap = opt.approach || nearestFree(W, tx, tz, b0, opt, 2.5); if (!ap || !pointOk(W, ap[0], ap[1], b0, opt)) return { pts: [], ok: false, reason: 'goal_blocked' }; if (opt.contact) contact = [tx, tz]; goal = ap; }
  const s = W.idx(W.ci(start[0]), W.ci(start[1])), t = W.idx(W.ci(goal[0]), W.ci(goal[1]));
  const res = s === t ? { found: true, end: t } : astar(W, s, t, b0, opt), cells = [];
  for (let n = res.end; n >= 0 && n !== s; n = W.G.par[n]) cells.push([((n % W.NX) + 0.5) * CS, (((n / W.NX) | 0) + 0.5) * CS]);
  cells.reverse(); if (res.found) { if (cells.length) cells[cells.length - 1] = goal; else cells.push(goal); }
  // 間引き：見通せる範囲で最も先の点へ。見通しは体の半径で確かめる（壁の角を横切らない）
  const pts = [], all = [start, ...cells]; let cur = 0;
  while (cur < all.length - 1) { let nx = all.length - 1; while (nx > cur + 1 && !segOk(W, all[cur][0], all[cur][1], all[nx][0], all[nx][1], b0, opt)) nx--; pts.push(all[nx]); cur = nx; }
  if (start !== null && (start[0] !== fx || start[1] !== fz)) pts.unshift(start);   // 出発点が通れない位置（席など）なら、最も近い通れる点へ出てから
  if (contact && res.found) pts.push(contact);   // 接触する動作：接近位置から利用位置まで（この区間だけ、その家具を衝突から外す）
  const ok = res.found;
  return { pts, ok, reason: ok ? null : body.wheels && route(W, fx, fz, tx, tz, { ...body, wheels: false }, opt).ok ? 'stairs' : 'unreachable' }; }

// ---------- キャラクターどうしの局所の回避 ----------
// agents：{ id, x, z, r, moving, prio, wait } の配列。毎フレーム、空間の格子のバケット（1 m）を作り直す（O(n)）。総当たりはしない
export class Crowd {
  constructor(W, cell = 1.0) { this.W = W; this.cell = cell; this.B = new Map(); this.list = []; }
  rebuild(agents) { this.B.clear(); this.list = agents; for (const a of agents) { const k = this.key(a.x, a.z); let b = this.B.get(k); if (!b) this.B.set(k, b = []); b.push(a); } }
  key(x, z) { return Math.floor(x / this.cell) * 4096 + Math.floor(z / this.cell); }
  near(x, z, rad, out = []) { out.length = 0; const c = this.cell, i0 = Math.floor((x - rad) / c), i1 = Math.floor((x + rad) / c), j0 = Math.floor((z - rad) / c), j1 = Math.floor((z + rad) / c);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const b = this.B.get(i * 4096 + j); if (b) for (const a of b) out.push(a); } return out; }
  // 1 歩を決める。目標の点 (tx, tz) へ、速さ sp で dt 秒。他人を押しのけず、体の半径の和より近づかない。結果：{ x, z, moved, blocked, by }
  // opt.door(x0, z0, x1, z1)：閉じたドアを横切るなら true。opt.noGrid：格子を見ない（接触する動作・ゲートの通過）。opt.los：よけた後も目標が見通せること
  step(a, tx, tz, sp, dt, body, opt = {}) {
    const W = this.W, dx = tx - a.x, dz = tz - a.z, dist = Math.hypot(dx, dz); if (dist < 1e-6) return { x: a.x, z: a.z, moved: 0 };
    const want = Math.min(dist, sp * dt), th0 = Math.atan2(dx, dz), gap = 0.04, nb = this.near(a.x, a.z, want + a.r + 2.6, this._nb || (this._nb = []));
    const here = W.idx(W.ci(a.x), W.ci(a.z)), startOk = opt.noGrid || pointOk(W, a.x, a.z, body);
    const narrowAt = (x, z) => {
      if ((W.DIST[W.idx(W.ci(x), W.ci(z))] ?? 0) >= 2 * a.r + 0.1) return false;
      const side = 2 * a.r + 0.08, px = dz / dist * side, pz = -dx / dist * side;
      // 片側が壁でも反対側へよけられる。両側とも体ごと通れない場合だけ狭いと判断する。
      return !segOk(W, x, z, x + px, z + pz, body) && !segOk(W, x, z, x - px, z - pz, body);
    };
    const narrow = narrowAt(a.x, a.z);   // 狭い場所（すれ違う幅が無い）では、横によけず、止まる
    // 狭い通路の優先：自分がまだ入っていないとき、通路の中をこちらへ向かってくる相手がいれば、入口の手前で待つ（先に入った側を通す）
    // 先を 0.5・1.0・1.5 m 見る（通路の入口の手前で止まる。中で鉢合わせてから両方が止まるのを防ぐ）
    if (!narrow && [0.5, 1, 1.5].some(k => k < dist + 0.3 && narrowAt(a.x + dx / dist * k, a.z + dz / dist * k))) for (const o of nb) { if (o === a || o.ghost) continue; const ox = a.x - o.x, oz = a.z - o.z, d0 = Math.hypot(ox, oz);
      if (d0 < 2.5 && narrowAt(o.x, o.z) && (o.vx || 0) * ox + (o.vz || 0) * oz > 0.2 * d0 && dx * -ox + dz * -oz > 0) return { x: a.x, z: a.z, moved: 0, blocked: true, by: o, yield: true }; }
    const cands = narrow || opt.noSide ? [0] : [0, 0.45, -0.45, 0.9, -0.9, Math.PI / 2, -Math.PI / 2];
    let best = null, bs = -1e9, by = null;
    for (const dth of cands) { const th = th0 + dth; let L = want; const ux = Math.sin(th), uz = Math.cos(th);
      for (const o of nb) { if (o === a || o.ghost) continue; const need = a.r + o.r + gap, ox = o.x - a.x, oz = o.z - a.z, d0 = Math.hypot(ox, oz);
        if (d0 > need + L) continue;
        if (d0 < need) { if (ox * ux + oz * uz > 0) { L = 0; by = o; } continue; }   // 既に近すぎる相手：離れる方向だけ動ける
        const pr = ox * ux + oz * uz; if (pr <= 0) continue; const perp2 = d0 * d0 - pr * pr; if (perp2 >= need * need) continue;
        const lim = pr - Math.sqrt(need * need - perp2); if (lim < L) { L = Math.max(0, lim); by = o; } }
      if (L > 1e-4) { // 格子（体の半径）とドアで確かめる。だめなら縮める。通れない位置から出るときは、障害物から遠ざかる向きだけ許す
        let ok = false; for (const f of [1, 0.5, 0.25]) { const nx = a.x + ux * L * f, nz = a.z + uz * L * f;
          const g = opt.contact ? contactSegOk(W, a.x, a.z, nx, nz, body, opt.contact) : opt.noGrid || (startOk ? segOk(W, a.x, a.z, nx, nz, body) : (pointOk(W, nx, nz, body) || (W.DIST[W.idx(W.ci(a.x + ux * Math.max(L * f, CS)), W.ci(a.z + uz * Math.max(L * f, CS)))] ?? 0) >= W.DIST[here] - 1e-3));   // 通れない位置から出る一歩：歩幅が小さいと、同じ升の境目で距離が下がって止まるため、1 升（0.1 m）先の距離で判断する
          if (g && (!opt.door || !opt.door(a.x, a.z, nx, nz))) { L *= f; ok = true; break; } } if (!ok) L = 0; }
      if (dth && L > 0 && opt.los && !segOk(W, a.x + ux * L, a.z + uz * L, tx, tz, body)) continue;   // よけた後も、次の点が見通せること
      const sc = L * (0.25 + 0.75 * Math.cos(dth)) - Math.abs(dth) * 0.002; if (sc > bs) { bs = sc; best = [a.x + ux * L, a.z + uz * L, L]; } }
    // 壁に沿って滑る：どの向きも格子で止められたとき、進む向きの x だけ・z だけの一歩を試す。経路の折れ点からわずかにずれて、通路の角の升に引っかかったまま止まるのを防ぐ（2026-12-06、ドアの枠の前で止まる例）
    if ((!best || best[2] < want * 0.12) && !opt.contact && !opt.noGrid) for (const [sx, sz] of [[Math.sin(th0), 0], [0, Math.cos(th0)]]) {
      const l = Math.hypot(sx, sz) * want, nx = a.x + sx * want, nz = a.z + sz * want; if (l < want * 0.12) continue;
      if (nb.some(o => o !== a && !o.ghost && Math.hypot(o.x - nx, o.z - nz) < a.r + o.r + gap)) continue;
      if (!(startOk ? segOk(W, a.x, a.z, nx, nz, body) : pointOk(W, nx, nz, body)) || (opt.door && opt.door(a.x, a.z, nx, nz))) continue;
      best = [nx, nz, l]; break; }
    const moved = best ? best[2] : 0;
    return moved < want * 0.12 ? { x: a.x, z: a.z, moved: 0, blocked: true, by } : { x: best[0], z: best[1], moved, by }; } }

// ---------- 配置の検査（13 節）。ブラウザでも node でも使う。例外は記録の decor・overlap_ok ----------
export function validate(W, o = {}) {
  const out = [...W.issues], add = (kind, id, msg) => out.push({ kind, id, msg }), F = W.L.furniture || [], T = W.OT.types || {}, cls = W.OT.classes, bodies = W.OT.bodies || {};
    // 1. 家具どうしの意図しない重なり（同じ家具の部品どうしは見ない）
  const sh = W.shapes.filter(s => !s.id.startsWith('gate.'));
  for (let i = 0; i < sh.length; i++) for (let j = i + 1; j < sh.length; j++) { const a = sh[i], b = sh[j]; if (a.id === b.id) continue;
    if (a.box[1] <= b.box[0] + 0.02 || b.box[1] <= a.box[0] + 0.02 || a.box[3] <= b.box[2] + 0.02 || b.box[3] <= a.box[2] + 0.02) continue;
    const fa = W.furn[a.id], fb = W.furn[b.id]; if (fa?.overlap_ok?.includes?.(b.id) || fb?.overlap_ok?.includes?.(a.id) || fa?.overlap_ok === true || fb?.overlap_ok === true) continue;
    let hit = 0; for (let x = Math.max(a.box[0], b.box[0]); x <= Math.min(a.box[1], b.box[1]); x += 0.05) for (let z = Math.max(a.box[2], b.box[2]); z <= Math.min(a.box[3], b.box[3]); z += 0.05) if (inShape(a, x, z, -0.01) && inShape(b, x, z, -0.01)) hit++;
    if (hit > 1) add('overlap', a.id + '×' + b.id, `家具の衝突の形が重なる（約 ${(hit * 0.0025).toFixed(2)} m²）`); }
  // 2. 家具が壁・部屋の外に入っていないか（形の中心）
  for (const s of sh) { const r = W.roomAt(s.cx, s.cz); if (!r) add('outside', s.id, '家具の中心が部屋の外にある'); else if (W.furn[s.id]?.room && r.id !== W.furn[s.id].room && W.furn[s.id].type !== 'conveyor') add('room', s.id, `記録の部屋（${W.furn[s.id].room}）と位置の部屋（${r.id}）が違う`); }
  // 3. 利用位置・接近位置（壁の中・障害物と重なる）
  for (const u of Object.values(W.uses)) { const own = u.furn, b = blockedExact(W, u.x, u.z, own);
    if (b) add('use_blocked', u.key, `利用位置が障害物（${b}）の中にある`);
    const ax = u.ax ?? u.x, az = u.az ?? u.z; if (u.static) continue;
    if (!pointOk(W, ax, az, { r: cls.S }) && !nearestFree(W, ax, az, { r: cls.S }, {}, 0.5)) add('approach_blocked', u.key, '接近位置が障害物と重なり、近くにも通れる位置が無い'); }
  // 4. 体格ごとに、つながった通れる領域。小さく孤立した領域と、たどり着けない利用位置
  const comp = k => { const rk = cls[k], g = W.DISTO.map(v => v >= rk ? 1 : 0), lab = new Int32Array(W.NX * W.NZ).fill(-1), sizes = []; let id = 0;
    for (let n = 0; n < g.length; n++) { if (!g[n] || lab[n] >= 0) continue; const st = [n]; lab[n] = id; let c = 0;
      while (st.length) { const m = st.pop(); c++; const i = m % W.NX, j = (m / W.NX) | 0; for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= W.NX || b >= W.NZ) continue; const q = b * W.NX + a; if (g[q] && lab[q] < 0 && !(W.STAIR[q] && o.noStairsComp)) { lab[q] = id; st.push(q); } } }
      sizes.push(c); id++; } return { lab, sizes }; };
  for (const k of Object.keys(W.CLS)) { const { lab, sizes } = comp(k), main = sizes.indexOf(Math.max(...sizes));
    const tg = [...Object.values(W.uses).filter(u => !u.static).map(u => [u.ax ?? u.x, u.az ?? u.z, u.key]), ...Object.entries(o.points || {}).map(([k, p]) => [p[0], p[1], k])];
    sizes.forEach((c, i) => { if (i === main) return; const hit = tg.filter(([x, z]) => { const p = nearestFree(W, x, z, { r: cls[k] }, {}, 0.6); return p && lab[W.idx(W.ci(p[0]), W.ci(p[1]))] === i; });
      if (hit.length && (k === 'S' || k === 'M')) { const n = lab.indexOf(i), x = (n % W.NX + 0.5) * CS, z = (((n / W.NX) | 0) + 0.5) * CS; add('isolated', `${k}@${x.toFixed(1)},${z.toFixed(1)}`, `体格 ${k} で、ほかとつながらない通れる領域（${(c * CS * CS).toFixed(1)} m²、部屋 ${W.roomAt(x, z)?.id}）に目的地がある：${hit.map(h => h[2]).join('、')}`); } });
    for (const u of Object.values(W.uses)) { if (u.static) continue; const ax = u.ax ?? u.x, az = u.az ?? u.z, p = nearestFree(W, ax, az, { r: cls[k] }, {}, 0.6); if (k === 'S' && (!p || lab[W.idx(W.ci(p[0]), W.ci(p[1]))] !== main)) add('unreachable_use', u.key, `体格 ${k} でたどり着けない利用位置`); }
    if (k === 'S') for (const r of W.ROOMS) { let any = false; for (let z = r.z + 0.05; z < r.z + r.d && !any; z += CS) for (let x = r.x + 0.05; x < r.x + r.w; x += CS) { const n = W.idx(W.ci(x), W.ci(z)); if (lab[n] === main) { any = true; break; } } if (!any) add('room_unreachable', `${r.id}/${k}`, `体格 ${k} では部屋 ${r.id} に入れない（通路かドアの幅が足りない）`); } }
  // 5. ドアの無い部屋、ドアの幅、フロアのつなぎ
  for (const r of W.ROOMS) if (!W.DOORS.some(d => d.a === r.id || d.b === r.id)) add('no_door', r.id, 'ドアの無い部屋');
  for (const d of W.DOORS) { if (!W.RM[d.a] || !W.RM[d.b]) { add('bad_link', d.id, 'ドアの行き先の部屋が無い'); continue; }
    const A = W.RM[d.a], B = W.RM[d.b], touch = d.horiz ? (Math.abs(A.z - B.z - B.d) < 1e-6 || Math.abs(B.z - A.z - A.d) < 1e-6) : (Math.abs(A.x - B.x - B.w) < 1e-6 || Math.abs(B.x - A.x - A.w) < 1e-6);
    const inside = (P, Q) => P.x >= Q.x && P.z >= Q.z && P.x + P.w <= Q.x + Q.w && P.z + P.d <= Q.z + Q.d;   // 部屋の中の一段下がった区画（アトリウムのラウンジ）は、外の部屋と辺で接しない
    if (!touch && !inside(A, B) && !inside(B, A)) add('bad_link', d.id, 'ドアでつないだ 2 室が、その辺で接していない');
    if (Math.abs(A.floor_h - B.floor_h) >= 0.05 && !W.RAMPS.some(p => p.door === d.id)) add('bad_floor', d.id, '床の高さが違うのに、段差（階段）が無い');
    if (!d.conv && !d.gate && d.w < 2 * cls.XL + 0.1) add('narrow_door', d.id, `ドアの幅 ${d.w} m は、体格 XL（半径 ${cls.XL} m）が通るのに足りない`); }
  for (const p of W.RAMPS) if (!(W.RM[p.door.split('|')[0]].floor_h === W.RM[p.door.split('|')[1]].floor_h)) { /* 段差は階段として作る。車輪の担当は通れない（下で確かめる） */ }
  // 6. 使えない担当への設備の割り当て：車輪の担当（Copilot）が段差の上の部屋の席・持ち場を持たないか
  const stairRooms = new Set(W.RAMPS.filter(p => p.stairs).map(p => p.hiRoom)); for (const p of W.RAMPS) if (!p.stairs) stairRooms.delete(p.hiRoom);   // 段でしか上がれない部屋（スロープのある部屋は除く）
  for (const [id, b] of Object.entries(bodies)) { if (!b.wheels) continue;
    for (const u of Object.values(W.uses)) if ((u.place === `desk:${id}`) && stairRooms.has(u.room)) add('wrong_user', u.key, `${id} は階段を使えないが、段差の上の部屋の設備を割り当てている`);
    for (const [aid, pos] of Object.entries(o.stations || {})) if (aid === id) for (const [x, z] of pos) if (stairRooms.has(W.roomAt(x, z)?.id)) add('wrong_user', `${id}@${x},${z}`, `${id} の持ち場が、階段でしか行けない部屋にある`); }
  // 7. 外から渡された目的地（持ち場・列・ゲートの前後など）が通れるか
  for (const [name, [x, z, r]] of Object.entries(o.points || {})) { const b = blockedExact(W, x, z); if (b) add('target_blocked', name, `目的地が障害物（${b}）の中にある`); else if (!nearestFree(W, x, z, { r: r ?? cls.M }, {}, 0.4)) add('target_tight', name, `目的地の 0.4 m 以内に、体の半径 ${r ?? cls.M} m で立てる位置が無い`); }
  // 8. サーバーの定員（rest_spots・wait_spots の cap）と利用位置の数
  for (const g of ['rest_spots', 'wait_spots']) for (const s of W.L[g]?.spots || []) { if (s.room === '*') continue; const n = Object.values(W.uses).filter(u => u.place === s.id).length;
    if (!n) add('missing_facility', s.id, `サーバーの場所（定員 ${s.cap}）に対応する家具・利用位置が 3D に無い`); else if (n < (s.cap || 1)) add('cap_mismatch', s.id, `サーバーの定員 ${s.cap} に対して、利用位置が ${n} か所しか無い`); }
  for (const u of Object.values(W.uses)) for (const v of Object.values(W.uses)) if (u.key < v.key && Math.hypot(u.x - v.x, u.z - v.z) < 2 * cls.S) add('use_close', u.key + '×' + v.key, `利用位置どうしが ${Math.hypot(u.x - v.x, u.z - v.z).toFixed(2)} m しか離れていない（体が重なる）`);
  return out; }
