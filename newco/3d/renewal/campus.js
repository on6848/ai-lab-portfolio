// 非公開：AI 研究都市の構想図の敷地・棟・人・乗り物。layout-renewal.json から組む。1 単位 = 1 m、x 東・z 南・y 上
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const M = (x, y, z, ry = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), V(sx, sy, sz));
// 決まった乱数（毎回同じ図にする）
export const rng = seed => { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };
const hash = str => [...str].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

// 色つきの形を集め、1 つの形にまとめる（材質ごとに描画 1 回）
export class Batch {
  constructor() { this.parts = []; }
  add(g, color, m) { if (m) g.applyMatrix4(m); this.parts.push([g, new THREE.Color(color)]); return this; }
  box(x0, y0, z0, x1, y1, z1, color) { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return this.add(g, color); }
  // (ax,az)→(bx,bz) に沿う幅 w の箱
  beam(ax, az, bx, bz, y0, y1, w, color) { const L = Math.hypot(bx - ax, bz - az), g = new THREE.BoxGeometry(L, y1 - y0, w); g.rotateY(-Math.atan2(bz - az, bx - ax)); g.translate((ax + bx) / 2, (y0 + y1) / 2, (az + bz) / 2); return this.add(g, color); }
  mesh(mat) {
    if (!this.parts.length) return null;
    const gs = this.parts.map(([g, c]) => [g.index ? g.toNonIndexed() : g, c]), n = gs.reduce((s, [g]) => s + g.attributes.position.count, 0);
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3); let o = 0;
    for (const [g, c] of gs) { const k = g.attributes.position.count; pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); for (let i = o; i < o + k; i++) col.set([c.r, c.g, c.b], i * 3); o += k; }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); bg.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); bg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return new THREE.Mesh(bg, mat);
  }
}
export const lambert = (o = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, ...o });
export const basic = (o = {}) => new THREE.MeshBasicMaterial({ vertexColors: true, ...o });
export const glassMat = (o = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.38, depthWrite: false, ...o });

// 部屋の床の色（用途ごと）
export function funcColor(f = '') {
  if (f.startsWith('outdoor')) return '#d3efc2';
  if (f === 'vertical') return '#cfd5dc';
  if (f.startsWith('research')) return '#c4e2ff';
  if (/^(academic|exhibit|meeting)/.test(f)) return '#ffd9c0';
  if (f.startsWith('rest')) return '#d5f2c6';
  if (f.startsWith('home')) return '#ffe9cc';
  return '#eceff2';
}

// 棟の見た目：style の文に含まれる語で決める（上から順に照合）
const STYLES = [
  [/テラコッタ/, { kind: 'solid', body: '#d9825d' }],
  [/青緑/, { kind: 'solid', body: '#f1f5f6', fin: '#22b3a6' }],
  [/紫/, { kind: 'solid', body: '#f3f0fa', grid: '#8b6fd8' }],
  [/黄の木/, { kind: 'solid', body: '#fff7e2', fin: '#f2b230' }],
  [/木の段々/, { kind: 'solid', body: '#d6a06a', roof: '#9fd27a' }],
  [/白い塔/, { kind: 'tower', body: '#f8fafc' }],
  [/白い球/, { kind: 'dome', body: '#ffffff' }],
  [/色の帯/, { kind: 'bands', bands: ['#ff8f7e', '#ffd166', '#6ccaf2'] }],
  [/扇形/, { kind: 'fan', body: '#f6f7f9' }],
  [/白い石/, { kind: 'gate', body: '#f4f0e8', glass: '#cfeaf5' }],
  [/バルコニー/, { kind: 'solid', body: '#f7f1e8', balcony: '#c98f58' }],
  [/大きな窓/, { kind: 'solid', body: '#ffffff', roof: '#9fd27a' }],
  [/湯気/, { kind: 'solid', body: '#d3a06c', fin: '#8a5a32' }],
  [/緑と木/, { kind: 'solid', body: '#cf9a62', roof: '#8fcf6c' }],
  [/円形/, { kind: 'drum', glass: '#bfe8f7' }],
  [/水色/, { kind: 'glass', glass: '#8fdcf5' }],
  [/ガラス/, { kind: 'glass', glass: '#b6dcec' }],
];
const styleOf = s => ({ trim: '#ffffff', ...(STYLES.find(([re]) => re.test(s))?.[1] || { kind: 'solid', body: '#f2f4f6' }) });
const bbox = rs => rs.length ? rs.reduce((a, r) => [Math.min(a[0], r.x), Math.min(a[1], r.z), Math.max(a[2], r.x + r.w), Math.max(a[3], r.z + r.d)], [1e9, 1e9, -1e9, -1e9]) : null;
const isApron = r => r.id === 'apron' || r.id === 'inner';
// 部屋の辺 side のうち、同じ階の他の屋内の部屋に接していない区間（外壁）。[[始め, 終わり], ...]（辺の始点からの距離）
function exposed(r, side, rs) {
  const hz = side === 'n' || side === 's', len = hz ? r.w : r.d, out = [];
  for (let t = 0; t < len - 1e-6; t += 0.5) {
    const m = Math.min(t + 0.25, len), e = Math.min(t + 0.5, len);
    const px = hz ? r.x + m : side === 'e' ? r.x + r.w + 0.2 : r.x - 0.2, pz = hz ? (side === 's' ? r.z + r.d + 0.2 : r.z - 0.2) : r.z + m;
    if (rs.some(q => q !== r && px > q.x && px < q.x + q.w && pz > q.z && pz < q.z + q.d)) continue;
    const last = out.at(-1); if (last && Math.abs(last[1] - t) < 1e-6) last[1] = e; else out.push([t, e]);
  }
  return out;
}
const minus = (segs, gaps) => segs.flatMap(([a, c]) => { const o = []; let t = a; for (const [g0, g1] of [...gaps].sort((p, q) => p[0] - q[0])) { if (g1 <= t || g0 >= c) continue; if (g0 > t) o.push([t, g0]); t = Math.max(t, g1); } if (t < c) o.push([t, c]); return o; });
const comp = (segs, len) => minus([[0, len]], segs);
// 辺上の区間 [a, c] の端点を局所座標へ
const edgePt = (r, side, t) => side === 'n' ? [r.x + t, r.z] : side === 's' ? [r.x + t, r.z + r.d] : side === 'w' ? [r.x, r.z + t] : [r.x + r.w, r.z + t];
const NRM = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
// 外壁 4 面：始点・向き・外向き
const faces = ([x0, z0, x1, z1]) => [['s', x0, z1, 1, 0, 0, 1, x1 - x0], ['e', x1, z1, 0, -1, 1, 0, z1 - z0], ['n', x1, z0, -1, 0, 0, -1, x1 - x0], ['w', x0, z0, 0, 1, -1, 0, z1 - z0]];

// state：'day1' は stage のある棟を建てない（工事前）。'future' は全部建てる
export function buildCampus(L, scene, state = 'day1') {
  const S = { op: new Batch(), em: new Batch(), water: new Batch(), glass: new Batch() }, trees = [], wins = [], buildings = [];
  const matOp = lambert(), matEm = basic(), mats = { op: matOp, em: matEm };
  const screens = L.showpieces.filter(s => s.kind === 'giant_screen'), trackRooms = new Set(L.showpieces.filter(s => s.kind === 'rooftop_track').map(s => s.building));

  // ---- 地面
  const g = L.ground, W = g.size.w, D = g.size.d;
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  outside.position.set(W / 2, -0.12, D / 2); scene.add(outside);
  S.op.box(0, -0.4, 0, W, 0, D, '#eef1f3');
  S.em.box(-0.3, -0.39, -0.3, W + 0.3, -0.02, D + 0.3, '#bfeaf5');                       // 敷地の縁の光
  const TOP = { vehicle: 0.03, linear_park: 0.05, promenade: 0.07 };
  // parts を持つ道（戸建ての前の小径など）は長方形ごとに分ける
  const streets = g.streets.flatMap(s => s.parts ? s.parts.map(q => ({ ...s, ...q })) : [s]);
  for (const s of streets) {
    const y = TOP[s.type] ?? 0.03, long = s.w > s.d;
    if (s.type === 'vehicle') {
      S.op.box(s.x, -0.1, s.z, s.x + s.w, y, s.z + s.d, '#dfe4ea');
      for (let t = 2; t < (long ? s.w : s.d) - 2; t += 6) long ? S.op.box(s.x + t, y, s.z + s.d / 2 - 0.08, s.x + t + 3, y + 0.01, s.z + s.d / 2 + 0.08, '#ffffff') : S.op.box(s.x + s.w / 2 - 0.08, y, s.z + t, s.x + s.w / 2 + 0.08, y + 0.01, s.z + t + 3, '#ffffff');
    } else if (s.type === 'promenade') {
      S.op.box(s.x, -0.1, s.z, s.x + s.w, y, s.z + s.d, '#f8f5ef');
      S.op.box(s.x, y, s.z + s.d / 2 - 1.5, s.x + s.w, y + 0.01, s.z + s.d / 2 + 1.5, '#e8edf2');     // シャトルの車線
      for (const z of [s.z + 0.7, s.z + s.d - 0.7]) S.em.box(s.x, y, z - 0.13, s.x + s.w, y + 0.03, z + 0.13, '#3fd4f0');
    } else if (s.type === 'home_lane') {
      S.op.box(s.x, -0.1, s.z, s.x + s.w, 0.05, s.z + s.d, '#f1e9dc'); S.em.box(s.x, 0.05, s.z + s.d / 2 - 0.06, s.x + s.w, 0.07, s.z + s.d / 2 + 0.06, '#ffd88a');
    } else {
      S.op.box(s.x, -0.1, s.z, s.x + s.w, y, s.z + s.d, '#b9e29c');
      for (const x of [s.x + 1.2, s.x + s.w - 1.2]) S.op.box(x - 0.6, y, s.z, x + 0.6, y + 0.01, s.z + s.d, '#f4f1e8');   // 歩く小道
      for (const x of [s.x + 0.4, s.x + s.w - 0.4]) S.em.box(x - 0.1, y, s.z, x + 0.1, y + 0.03, s.z + s.d, '#b6f04a');
    }
  }
  // 街区（通りに囲まれた区画）は淡い芝
  const inner = streets.filter(s => s.type === 'vehicle').reduce((m, s) => Math.min(m, Math.min(s.w, s.d)), Infinity), cut = (lo, hi, sts) => { let t = lo, o = []; for (const [a, c] of sts.sort((p, q) => p[0] - q[0])) { if (a > t) o.push([t, a]); t = Math.max(t, c); } if (t < hi) o.push([t, hi]); return o; };
  const xs = cut(inner, W - inner, streets.filter(s => s.type !== 'vehicle' && s.type !== 'home_lane' && s.d > s.w).map(s => [s.x, s.x + s.w])), zs = cut(inner, D - inner, streets.filter(s => s.type !== 'vehicle' && s.type !== 'home_lane' && s.w > s.d).map(s => [s.z, s.z + s.d]));
  for (const [x0, x1] of xs) for (const [z0, z1] of zs) S.op.box(x0, -0.1, z0, x1, 0.015, z1, '#e6f1dc');
  const fc = g.forecourt; S.op.box(fc.x, -0.1, fc.z, fc.x + fc.w, 0.06, fc.z + fc.d, '#f4efe6');
  const pl = g.plaza, [pcx, pcz] = pl.core;
  S.op.box(pl.x, -0.1, pl.z, pl.x + pl.w, 0.06, pl.z + pl.d, '#fbfbfc');
  for (const r of [10.5, 13.5, 16.4]) S.op.add(new THREE.RingGeometry(r - 0.12, r + 0.12, 64).rotateX(-Math.PI / 2), '#dfe5ec', M(pcx, 0.07, pcz));
  for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; S.op.beam(pcx + Math.cos(a) * 7, pcz + Math.sin(a) * 7, pcx + Math.cos(a) * 16.4, pcz + Math.sin(a) * 16.4, 0.06, 0.075, 0.12, '#e4e9ef'); }
  for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2, x = pcx + Math.cos(a) * 12, z = pcz + Math.sin(a) * 12; S.op.beam(x - Math.sin(a) * 1.3, z + Math.cos(a) * 1.3, x + Math.sin(a) * 1.3, z - Math.cos(a) * 1.3, 0.06, 0.5, 0.6, '#ffffff'); }  // 腰掛け
  for (const c of g.courtyards) {
    if (/コート/.test(c.note || '')) { S.op.box(c.x, -0.1, c.z, c.x + c.w, 0.06, c.z + c.d, '#4d9de3'); S.op.box(c.x + c.w / 2 - 0.06, 0.06, c.z, c.x + c.w / 2 + 0.06, 0.07, c.z + c.d, '#ffffff'); }
    else S.op.box(c.x, -0.1, c.z, c.x + c.w, 0.06, c.z + c.d, '#c4e6a8');
  }
  for (const w of g.water) {
    if (w.ring) { const [x, z, r0, r1] = w.ring; S.water.add(new THREE.RingGeometry(r0, r1, 48).rotateX(-Math.PI / 2), '#86d3f2', M(x, 0.09, z)); S.op.add(new THREE.RingGeometry(r1, r1 + 0.35, 48).rotateX(-Math.PI / 2), '#ffffff', M(x, 0.1, z)); }
    else { S.water.box(w.x, -0.1, w.z, w.x + w.w, 0.09, w.z + w.d, '#86d3f2'); if (w.w > 2) S.op.box(w.x - 0.3, -0.1, w.z - 0.3, w.x + w.w + 0.3, 0.07, w.z + w.d + 0.3, '#ffffff'); }
  }
  for (const [x, z] of g.trees) trees.push([x, 0.05, z, Math.hypot(x - pcx, z - pcz) < 20 ? 0.6 : 0.85]);   // 広場の近くは低い木（コアを隠さない）

  // ---- 棟
  for (const b of L.buildings) if (!b.stage || state === 'future') buildings.push(building(b));
  function building(b) {
    const st = styleOf(b.style), [ox, oz] = b.origin, root = new THREE.Group(), R = rng(hash(b.id)); root.position.set(ox, 0, oz); scene.add(root);
    const gmat = glassMat(), lines = new Batch();
    const fls = b.floors.map((f, k) => ({ ...f, k, group: new THREE.Group(), op: new Batch(), gl: new Batch(), em: new Batch(), ins: b.rooms.filter(r => r.floor === f.id && !r.outdoor), bb: bbox(b.rooms.filter(r => r.floor === f.id && !r.outdoor)) }));
    const win = (F, x, y, z, ry, sx, sy) => wins.push({ b: b.id, k: F.k, m: M(ox + x, y, oz + z, ry, sx, sy, 0.12) });
    const fins = (F, bb, color, step, which = 'se') => { for (const [f, sx, sz, dx, dz, nx, nz, len] of faces(bb)) { if (!which.includes(f)) continue;
      for (let t = step / 2; t < len; t += step) { const x = sx + dx * t + nx * 0.3, z = sz + dz * t + nz * 0.3; F.op.box(x - (dx ? 0.09 : 0.3), F.elev + 0.5, z - (dz ? 0.09 : 0.3), x + (dx ? 0.09 : 0.3), F.elev + 3.75, z + (dz ? 0.09 : 0.3), color); } } };
    const grid = (F, bb, color) => { const [x0, z0, x1, z1] = bb, e = F.elev, p = 0.18;
      for (const y of [e + 0.75, e + 3.45]) { F.op.box(x0 - p, y - 0.1, z1, x1 + p, y + 0.1, z1 + p * 2, color); F.op.box(x1, y - 0.1, z0 - p, x1 + p * 2, y + 0.1, z1 + p, color); }
      for (const [f, sx, sz, dx, dz, nx, nz, len] of faces(bb)) { if (f !== 's' && f !== 'e') continue; const n = Math.max(1, Math.floor(len / 2.6));
        for (let i = 0; i <= n; i++) { const t = i * len / n, x = sx + dx * t + nx * 0.18, z = sz + dz * t + nz * 0.18; F.op.box(x - 0.1, e + 0.5, z - 0.1, x + 0.1, e + 3.75, z + 0.1, color); } } };
    // 屋内の部屋ごとに床の帯・壁・天井の帯・屋根面を置き、外に面した辺だけに窓を付ける（テラスや段々が形に出る）
    const slabs = (F, body) => { const e = F.elev, t = st.trim;
      for (const r of F.ins) {
        const x0 = r.x, z0 = r.z, x1 = r.x + r.w, z1 = r.z + r.d, ex = Object.fromEntries(['n', 's', 'e', 'w'].map(s => [s, exposed(r, s, F.ins)])), o = s => ex[s].length ? 0.25 : 0, i = s => ex[s].length ? 0.35 : 0;
        F.op.box(x0 - o('w'), e, z0 - o('n'), x1 + o('e'), e + 0.5, z1 + o('s'), t);
        F.op.box(x0, e + 0.5, z0, x1, e + 3.75, z1, body);
        F.op.box(x0 - o('w'), e + 3.75, z0 - o('n'), x1 + o('e'), e + 4.05, z1 + o('s'), t);
        F.op.box(x0 + i('w'), e + 4.05, z0 + i('n'), x1 - i('e'), e + 4.1, z1 - i('s'), st.roof || '#e9edf1');
        for (const s of ['n', 's', 'e', 'w']) for (const [a, c] of ex[s]) { const len = c - a, n = Math.floor(len / 2.6); if (n < 1) continue; const [nx, nz] = NRM[s];
          for (let k = 0; k < n; k++) { const [x, z] = edgePt(r, s, a + (k + 0.5) * len / n), y0 = e + 0.9, h = 2.3;
            if (screens.some(q => q.building === b.id && s === q.face && ox + x > q.x0 - 1 && ox + x < q.x1 + 1 && y0 + h > q.y0 - 1)) continue;
            win(F, x + nx * 0.06, y0 + h / 2, z + nz * 0.06, nz ? 0 : Math.PI / 2, Math.min(1.8, len / n - 0.7), h); } }
      } };
    const glassBox = (F, bb, tint, h = 3.8) => { const [x0, z0, x1, z1] = bb, e = F.elev;
      F.op.box(x0 - 0.25, e, z0 - 0.25, x1 + 0.25, e + 0.4, z1 + 0.25, '#ffffff');
      F.gl.box(x0, e + 0.4, z0, x1, e + h, z1, tint);
      for (const [f, sx, sz, dx, dz, nx, nz, len] of faces(bb)) for (let t = 0; t < len - 0.1; t += len / Math.max(1, Math.round(len / 3))) { const x = sx + dx * t, z = sz + dz * t; F.op.box(x - 0.1, e + 0.4, z - 0.1, x + 0.1, e + h, z + 0.1, '#ffffff'); }
      F.op.box(x0 - 0.15, e + h, z0 - 0.15, x1 + 0.15, e + h + 0.3, z0 + 0.25, '#ffffff'); F.op.box(x0 - 0.15, e + h, z1 - 0.25, x1 + 0.15, e + h + 0.3, z1 + 0.15, '#ffffff');
      F.op.box(x0 - 0.15, e + h, z0, x0 + 0.25, e + h + 0.3, z1, '#ffffff'); F.op.box(x1 - 0.25, e + h, z0, x1 + 0.15, e + h + 0.3, z1, '#ffffff');
      for (let x = x0 + 3; x < x1 - 1; x += 3) F.op.box(x - 0.08, e + h + 0.05, z0, x + 0.08, e + h + 0.2, z1, '#ffffff'); };

    for (const F of fls) {
      const bb = F.bb, e = F.elev;
      if (bb) {
        if (st.kind === 'glass') glassBox(F, bb, st.glass);
        else if (st.kind === 'gate') {
          glassBox(F, bb, st.glass, 4.6); F.op.box(bb[0] - 1, e - 0.05, bb[1] - 1, bb[2] + 1, e + 0.35, bb[3] + 1, st.body);
          const ent = b.rooms.filter(r => r.func === 'entrance' || isApron(r) && r.id === 'apron'), z0 = Math.min(...ent.map(r => r.z)) - 3, z1 = Math.max(...ent.map(r => r.z + r.d)) + 1;
          F.op.box(-4, 6.2, z0, b.size.w + 4, 6.9, z1, st.body); F.em.box(-4.05, 6.15, z1 - 0.05, b.size.w + 4.05, 6.3, z1 + 0.05, '#ffe7a8');   // 大屋根と縁の光
          for (let x = -3; x <= b.size.w + 3.1; x += (b.size.w + 6) / 4) F.op.add(new THREE.CylinderGeometry(0.3, 0.3, 6.2, 8), '#ffffff', M(x, 3.1, z1 - 1));
        } else if (st.kind === 'drum') {
          const cx = (bb[0] + bb[2]) / 2, cz = (bb[1] + bb[3]) / 2, r = Math.min(bb[2] - bb[0], bb[3] - bb[1]) / 2 - 0.2;
          F.op.add(new THREE.CylinderGeometry(r + 0.5, r + 0.6, 0.4, 20), '#ffffff', M(cx, e + 0.2, cz));
          F.gl.add(new THREE.CylinderGeometry(r, r, 3.6, 20), st.glass, M(cx, e + 2.2, cz));
          F.op.add(new THREE.CylinderGeometry(r + 0.25, r + 0.25, 0.35, 20, 1, true), '#ffffff', M(cx, e + 4.05, cz));
          for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2; F.op.box(cx + Math.cos(a) * r - 0.08, e + 0.4, cz + Math.sin(a) * r - 0.08, cx + Math.cos(a) * r + 0.08, e + 4, cz + Math.sin(a) * r + 0.08, '#ffffff'); }
        } else if (st.kind === 'dome') {
          const cx = (bb[0] + bb[2]) / 2, cz = (bb[1] + bb[3]) / 2, r = Math.min(bb[2] - bb[0], bb[3] - bb[1]) / 2;
          F.op.add(new THREE.CylinderGeometry(r + 0.6, r + 0.8, 0.5, 20), '#eef2f5', M(cx, e + 0.25, cz));
          F.op.add(new THREE.SphereGeometry(r, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2), st.body, M(cx, e + 0.5, cz));
          F.em.add(new THREE.CylinderGeometry(r + 0.03, r + 0.03, 0.25, 32, 1, true), '#48d6ff', M(cx, e + 0.9, cz));
          F.gl.box(cx - 1.6, e + 0.5, cz + r - 1, cx + 1.6, e + 3, cz + r + 1.2, '#bfe6f5');
        } else {
          const body = st.kind === 'bands' ? st.bands[F.k % st.bands.length] : st.body;
          if (st.kind === 'tower' && F.k === fls.length - 1) {      // 塔の上部：最上階の屋内（コア）から高さ height まで
            const t = [Math.min(bb[0], bb[2] - 7), bb[1], bb[2], bb[3]], H = b.height;
            F.op.box(t[0], e, t[1], t[2], H - 1.2, t[3], body);
            for (let y = e + 4; y < H - 1; y += 4) F.op.box(t[0] - 0.2, y - 0.15, t[1] - 0.2, t[2] + 0.2, y + 0.15, t[3] + 0.2, '#e3e9ef');
            for (const [f, sx, sz, dx, dz, nx, nz, len] of faces(t)) for (let q = 1.2; q < len - 0.5; q += 1.6) win(F, sx + dx * q + nx * 0.06, (e + H - 1.2) / 2, sz + dz * q + nz * 0.06, -Math.atan2(dz, dx), 0.7, H - 1.2 - e - 1);
            F.op.box(t[0] - 0.8, H - 1.2, t[1] - 0.8, t[2] + 0.8, H - 0.4, t[3] + 0.8, '#ffffff');
            F.em.box(t[0] - 0.85, H - 1.0, t[1] - 0.85, t[2] + 0.85, H - 0.7, t[3] + 0.85, '#55d8ff');
            F.op.box((t[0] + t[2]) / 2 - 0.15, H - 0.4, (t[1] + t[3]) / 2 - 0.15, (t[0] + t[2]) / 2 + 0.15, H + 5, (t[1] + t[3]) / 2 + 0.15, '#dfe5ea');
            F.em.add(new THREE.OctahedronGeometry(0.45), '#ff6b6b', M((t[0] + t[2]) / 2, H + 5.2, (t[1] + t[3]) / 2));
          } else {
            slabs(F, body);
            if (st.fin) fins(F, bb, st.fin, st.kind === 'solid' && /木/.test(b.style) ? 0.9 : 1.2);
            if (st.grid) grid(F, bb, st.grid);
            if (st.balcony && F.k > 0) { const [x0, , x1, z1] = bb;     // 南面の木のバルコニーとガラスの手すり
              F.op.box(x0 + 0.5, F.elev + 0.3, z1, x1 - 0.5, F.elev + 0.55, z1 + 1.4, st.balcony); F.gl.box(x0 + 0.5, F.elev + 0.55, z1 + 1.32, x1 - 0.5, F.elev + 1.6, z1 + 1.4, '#cfeefa');
              for (let x = x0 + 0.5; x <= x1 - 0.4; x += (x1 - x0 - 1) / 6) F.op.box(x - 0.06, F.elev + 0.55, z1 + 0.1, x + 0.06, F.elev + 3.6, z1 + 0.2, st.balcony); }
          }
          if (st.kind === 'fan' && F.k === fls.length - 1) {        // 扇形の屋根
            const cx = (bb[0] + bb[2]) / 2, r = (bb[2] - bb[0]) / 2 + 1, n = 9;
            for (let i = 0; i < n; i++) F.op.add(new THREE.CylinderGeometry(r, r, 0.3, 3, 1, false, -Math.PI / 2 + i * Math.PI / n, Math.PI / n), i % 2 ? '#ffd0b0' : '#ffffff', M(cx, e + 4.4 + (i % 2) * 0.35 + Math.sin(i / (n - 1) * Math.PI) * 1.2, bb[1] + 0.3));
          }
        }
        // 屋上の機械と太陽光の板（屋根が露出する最上階のみ）
        if (F.k === fls.length - 1 && ['solid', 'bands'].includes(st.kind) && !st.roof) {
          const [x0, z0, x1, z1] = bb, y = e + 4.1;
          for (let x = x0 + 1.2; x < x1 - 2.5; x += 2.4) F.op.add(new THREE.BoxGeometry(1.9, 0.12, (z1 - z0) * 0.4).rotateX(-0.3), '#2f5b9a', M(x + 1, y + 0.4, z0 + (z1 - z0) * 0.3));
          F.op.box(x1 - 4, y, z1 - 4, x1 - 1.2, y + 1.2, z1 - 1.6, '#d9dee4');
        }
        lines.add(new THREE.BoxGeometry(bb[2] - bb[0] + 0.5, 4.05, bb[3] - bb[1] + 0.5), '#fff', M((bb[0] + bb[2]) / 2, e + 2.03, (bb[1] + bb[3]) / 2));
      }
      // 上の階の屋外：庭園・デッキ・ランニングコース（コースは見せ場で描く）
      for (const r of b.rooms.filter(r => r.floor === F.id && r.outdoor && !isApron(r))) {
        const x0 = r.x, z0 = r.z, x1 = r.x + r.w, z1 = r.z + r.d;
        if (F.k === 0) {                    // 1 階のテラス：日よけとテーブル（敷地に置く。断面表示でも残す）
          for (let x = x0 + 2.5; x < x1 - 1; x += 4.5) for (let z = z0 + 1.8; z < z1 - 0.5; z += 3.2) { const c = ['#ff8f7e', '#ffd166', '#6ccaf2', '#ffffff'][Math.floor(R() * 4)];
            S.op.add(new THREE.ConeGeometry(1.5, 0.6, 8), c, M(ox + x, 2.4, oz + z)); S.op.box(ox + x - 0.05, 0, oz + z - 0.05, ox + x + 0.05, 2.2, oz + z + 0.05, '#ffffff'); S.op.add(new THREE.CylinderGeometry(0.6, 0.6, 0.08, 10), '#ffffff', M(ox + x, 0.75, oz + z)); }
          continue;
        }
        if (/コース/.test(r.name) && trackRooms.has(b.id)) { F.op.box(x0, e - 0.05, z0, x1, e + 0.1, z1, '#e9edf1'); continue; }
        if (/デッキ/.test(r.name)) { F.op.box(x0, e - 0.05, z0, x1, e + 0.15, z1, '#dcb689');
          for (const [f, sx, sz, dx, dz, nx, nz, len] of faces([x0, z0, x1, z1])) F.gl.beam(sx, sz, sx + dx * len, sz + dz * len, e + 0.15, e + 1.2, 0.08, '#cfeefa'); continue; }
        F.op.box(x0 + 0.2, e - 0.05, z0 + 0.2, x1 - 0.2, e + 0.3, z1 - 0.2, '#93cf6e');
        F.op.box(x0 + 0.6, e + 0.3, z0 + 0.6, x1 - 0.6, e + 0.33, z1 - 0.6, '#a9db84');
        for (let x = x0 + 2; x < x1 - 1; x += 4.5) for (let z = z0 + 1.6; z < z1 - 0.8; z += 4) trees.push([ox + x + (R() - 0.5), e + 0.3, oz + z, 0.55 + R() * 0.25]);
      }
      F.ops = [F.op.mesh(matOp), F.gl.mesh(gmat), F.em.mesh(matEm)].filter(Boolean);
      for (const m of F.ops) F.group.add(m);
      root.add(F.group);
    }
    const outline = new THREE.LineSegments(new THREE.EdgesGeometry(lines.mesh(matOp).geometry, 30), new THREE.LineBasicMaterial({ color: '#6fc3ff', transparent: true, opacity: 0.55 }));
    outline.visible = false; root.add(outline);
    return { id: b.id, b, st, root, floors: fls, gmat, outline };
  }

  // ---- 空中連絡橋：白い床、ガラスの手すり、側面の光の線
  for (const br of L.bridges) for (let i = 0; i + 1 < br.path.length; i++) {
    const [[ax, az], [bx, bz]] = [br.path[i], br.path[i + 1]], y = 4, w = br.w, L2 = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / L2 * w / 2, nz = (bx - ax) / L2 * w / 2;
    S.op.beam(ax, az, bx, bz, y - 0.45, y + 0.1, w, '#ffffff');
    for (const s of [1, -1]) { S.em.beam(ax + nx * s * 1.02, az + nz * s * 1.02, bx + nx * s * 1.02, bz + nz * s * 1.02, y - 0.4, y - 0.25, 0.08, '#8fe9ff'); S.glass.beam(ax + nx * s * 0.95, az + nz * s * 0.95, bx + nx * s * 0.95, bz + nz * s * 0.95, y + 0.1, y + 1.2, 0.06, '#d4f1fb'); }
    if (L2 > 18) { const n = Math.floor(L2 / 14); for (let k = 1; k <= n; k++) { const t = k / (n + 1); S.op.add(new THREE.CylinderGeometry(0.35, 0.35, y - 0.4, 8), '#ffffff', M(ax + (bx - ax) * t, (y - 0.4) / 2, az + (bz - az) * t)); } }
  }
  // ---- シャトルの停留所と物流の昇降口
  const sh = L.shuttle;
  for (const st of sh.stops) { const [x, z] = st.at, dx = Math.sign(66 - x) * (Math.abs(66 - x) > 50 ? 2.6 : 0), dz = dx ? 0 : 2.6, px = x + dx, pz = z + dz;
    S.op.box(px - 1.6, 2.4, pz - 0.8, px + 1.6, 2.6, pz + 0.8, '#ffffff'); S.op.box(px - 1.5, 0, pz - 0.05, px - 1.35, 2.4, pz + 0.05, '#ffffff'); S.op.box(px + 1.35, 0, pz - 0.05, px + 1.5, 2.4, pz + 0.05, '#ffffff'); S.em.box(px - 1.6, 2.6, pz - 0.1, px + 1.6, 2.7, pz + 0.1, '#3fd4f0'); }
  for (const l of L.logistics.lifts) { const [x, z] = l.at; S.op.box(x - 0.6, 0, z - 0.6, x + 0.6, 2, z + 0.6, '#ffffff'); S.em.box(x - 0.62, 2, z - 0.62, x + 0.62, 2.15, z + 0.62, '#ffb347'); }

  for (const [k, b] of Object.entries(S)) { const m = b.mesh(k === 'em' ? matEm : k === 'water' ? new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#2b86b0', emissiveIntensity: 0.35 }) : k === 'glass' ? glassMat() : matOp); if (m) scene.add(m); }

  // ---- 木（幹と樹冠）：インスタンスで 2 回の描画
  const tR = rng(11), trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.15, 0.22, 1.6, 5).translate(0, 0.8, 0), new THREE.MeshLambertMaterial({ color: '#a77b55', flatShading: true }), trees.length);
  const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ flatShading: true }), trees.length);
  const greens = ['#7cc46a', '#5fb35a', '#9bd57a', '#6fbf7f', '#f6a7c1'];
  trees.forEach(([x, y, z, s], i) => { const k = 1.4 + tR() * 0.6; trunk.setMatrixAt(i, M(x, y, z, 0, s)); crown.setMatrixAt(i, M(x, y + (1.6 + k * 0.8) * s, z, tR() * 3, k * s, k * 1.25 * s, k * s));
    crown.setColorAt(i, new THREE.Color(greens[tR() < 0.08 ? 4 : Math.floor(tR() * 4)])); });
  scene.add(trunk, crown);

  // ---- 窓：インスタンスで 1 回。昼は Lambert、夜は発光
  const winMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), wins.length), wDay = new THREE.MeshLambertMaterial(), wNight = new THREE.MeshBasicMaterial();
  winMesh.material = wDay; const Z = new THREE.Matrix4().makeScale(0, 0, 0);
  wins.forEach((w, i) => { winMesh.setMatrixAt(i, w.m); winMesh.setColorAt(i, new THREE.Color(i % 5 ? '#9cc4df' : '#b5d6ea')); });
  scene.add(winMesh);

  // ---- 研究員（黒い体と色の帽子）：プロムナード・緑道・広場を歩く
  const pR = rng(5), people = [], caps = ['#ff6b6b', '#ffd166', '#3fd4f0', '#7ee081', '#b892ff', '#ff9f43'];
  for (const s of streets.filter(s => s.type !== 'vehicle' && s.type !== 'home_lane')) for (let i = 0; i < 9; i++) { const along = s.w > s.d; people.push({ along, x: s.x + pR() * s.w, z: s.z + 1.5 + pR() * (s.d - 3), lo: along ? s.x : s.z, hi: along ? s.x + s.w : s.z + s.d, v: (pR() < 0.5 ? -1 : 1) * (1 + pR() * 0.5), y: TOP[s.type] }); if (!along) { people.at(-1).x = s.x + 1.2 + (pR() < 0.5 ? 0 : s.w - 2.4); people.at(-1).z = s.z + pR() * s.d; } }
  for (let i = 0; i < 14; i++) people.push({ ring: 11 + pR() * 5, a: pR() * 6.3, v: (pR() < 0.5 ? -1 : 1) * 0.08, y: 0.07 });
  const body = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.32, 0.8, 2, 6).translate(0, 0.72, 0), new THREE.MeshLambertMaterial({ color: '#2b3443' }), people.length);
  const cap = new THREE.InstancedMesh(new THREE.SphereGeometry(0.3, 6, 4).translate(0, 1.55, 0), new THREE.MeshLambertMaterial(), people.length);
  people.forEach((p, i) => cap.setColorAt(i, new THREE.Color(caps[i % caps.length])));
  scene.add(body, cap);

  // ---- シャトル（白い丸い車両）2 台が周回
  const route = sh.route.concat(sh.loop ? [sh.route[0]] : []), segs = []; let total = 0;
  for (let i = 0; i + 1 < route.length; i++) { const l = Math.hypot(route[i + 1][0] - route[i][0], route[i + 1][1] - route[i][1]); segs.push([route[i], route[i + 1], total, l]); total += l; }
  const pods = Array.from({ length: sh.vehicles }, () => { const p = new Batch();
    p.add(new THREE.CapsuleGeometry(1.1, 2.4, 4, 10).rotateZ(Math.PI / 2), '#ffffff', M(0, 1.3, 0)); p.box(-1.5, 1.45, -1.12, 1.5, 2.0, 1.12, '#28405e'); p.box(-1.9, 0.62, -1.13, 1.9, 0.75, 1.13, '#3fd4f0');
    const m = p.mesh(lambert()); scene.add(m); return m; });
  const at = s => { s = ((s % total) + total) % total; const [a, b, s0, l] = segs.find(q => s < q[2] + q[3]) || segs.at(-1), t = (s - s0) / l; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[1] - a[1], b[0] - a[0])]; };

  // ---- 配送ロボット：昇降口の前を往復
  const lifts = L.logistics.lifts, bots = new THREE.InstancedMesh(new THREE.BoxGeometry(0.8, 0.55, 1, 1, 1, 1).translate(0, 0.35, 0), new THREE.MeshLambertMaterial({ flatShading: true }), lifts.length);
  lifts.forEach((l, i) => bots.setColorAt(i, new THREE.Color(i % 2 ? '#ff9f43' : '#3fc6c0'))); scene.add(bots);

  const mm = new THREE.Matrix4();
  function update(t) {
    people.forEach((p, i) => { let x, z, ry;
      if (p.ring) { const a = p.a + t * p.v; x = pcx + Math.cos(a) * p.ring; z = pcz + Math.sin(a) * p.ring; ry = -a; }
      else { const span = p.hi - p.lo, u = (((p.along ? p.x : p.z) - p.lo + t * p.v) % span + span) % span + p.lo; x = p.along ? u : p.x; z = p.along ? p.z : u; ry = 0; }
      mm.copy(M(x, p.y, z, ry, 1.15)); body.setMatrixAt(i, mm); cap.setMatrixAt(i, mm); });
    body.instanceMatrix.needsUpdate = cap.instanceMatrix.needsUpdate = true;
    pods.forEach((m, i) => { const [x, z, a] = at(t * sh.speed_mps * 3 + i * total / pods.length); m.position.set(x, 0, z); m.rotation.y = -a; });
    lifts.forEach((l, i) => bots.setMatrixAt(i, M(l.at[0] + 1.6 + Math.sin(t * 0.5 + i) * 1.2, 0.05, l.at[1] + 1.2, 0)));
    bots.instanceMatrix.needsUpdate = true;
  }

  // ---- 夜：窓の発光を棟ごとの作業中の数 active（{棟 id: 数}）で決める。0 の棟は輪郭の光の線だけ
  function setNight(on, active = {}) {
    outside.material.color.set(on ? '#0c1630' : '#ffffff');
    winMesh.material = on ? wNight : wDay; const wr = rng(3);
    wins.forEach((w, i) => { const n = active[w.b] || 0, lit = wr() < (n ? Math.min(0.95, 0.3 + 0.17 * n) : 0);
      winMesh.setColorAt(i, new THREE.Color(!on ? (i % 5 ? '#9cc4df' : '#b5d6ea') : lit ? (wr() < 0.2 ? '#bfe8ff' : '#ffd88a') : '#1a2440')); });
    winMesh.instanceColor.needsUpdate = true;
    for (const B of buildings) { const n = active[B.id] || 0; B.outline.visible = on && !n;
      B.gmat.emissive.set(on && n ? '#2f8fc0' : '#000000'); B.gmat.emissiveIntensity = Math.min(1, 0.3 + n * 0.18); }
  }

  // ---- 断面表示：棟 id の level 階より上を消し、level 階は屋根と外壁を切って中を見せる。他の棟は外観のまま
  let interior = null, ghosts = null;
  function setFocus(id, level) {
    if (interior) { scene.remove(interior, ghosts); interior = ghosts = null; }
    const B = buildings.find(q => q.id === id), k = B ? B.floors.findIndex(f => f.id === level) : -1;
    for (const q of buildings) q.floors.forEach((F, i) => F.group.visible = q !== B || i < k);
    wins.forEach((w, i) => winMesh.setMatrixAt(i, B && w.b === id && w.k >= k ? Z : w.m)); winMesh.instanceMatrix.needsUpdate = true;
    if (!B || k < 0) return;
    interior = rooms(B, B.floors[k]); interior.position.copy(B.root.position); scene.add(interior);
    ghosts = new THREE.Group(); ghosts.position.copy(B.root.position);
    for (const F of B.floors.slice(k + 1)) if (F.bb) { const [x0, z0, x1, z1] = F.bb, gb = new THREE.BoxGeometry(x1 - x0, 4, z1 - z0).translate((x0 + x1) / 2, F.elev + 2, (z0 + z1) / 2);
      ghosts.add(new THREE.LineSegments(new THREE.EdgesGeometry(gb), new THREE.LineBasicMaterial({ color: '#4f86b8' }))); }
    scene.add(ghosts);
  }
  // 1 つの階の中：用途で色分けした床、低い間仕切り（ドアは空ける）、机、研究員
  function rooms(B, F) {
    const b = B.b, e = F.elev, P = new Batch(), R = rng(hash(b.id + F.id)), [bx0, bz0, bx1, bz1] = F.bb, sect = '#3a4656';
    P.box(bx0 - 0.25, e, bz0 - 0.25, bx1 + 0.25, e + 0.4, bz1 + 0.25, '#ffffff');
    // 辺 side の区間 segs に壁を立てる（ドアの幅は空ける）。上面は断面の色
    const wall = (r, side, segs, h, th, color) => { const hz = side === 'n' || side === 's', gaps = r.doors.filter(d => d.side === side).map(d => [d.at - d.w / 2, d.at + d.w / 2]);
      for (const [a, c] of minus(segs, gaps)) { if (c - a < 0.05) continue; const fx = side === 'e' ? r.x + r.w : r.x, fz = side === 's' ? r.z + r.d : r.z;
        if (hz) { P.box(r.x + a, e + 0.4, fz - th / 2, r.x + c, e + 0.4 + h, fz + th / 2, color); P.box(r.x + a, e + 0.4 + h, fz - th / 2, r.x + c, e + 0.45 + h, fz + th / 2, sect); }
        else { P.box(fx - th / 2, e + 0.4, r.z + a, fx + th / 2, e + 0.4 + h, r.z + c, color); P.box(fx - th / 2, e + 0.4 + h, r.z + a, fx + th / 2, e + 0.45 + h, r.z + c, sect); } } };
    const ins = F.ins;
    const person = (x, z) => { P.add(new THREE.CapsuleGeometry(0.3, 0.75, 2, 6), '#2b3443', M(x, e + 0.4 + 0.7, z)); P.add(new THREE.SphereGeometry(0.28, 6, 4), ['#ff6b6b', '#ffd166', '#3fd4f0', '#7ee081', '#b892ff'][Math.floor(R() * 5)], M(x, e + 0.4 + 1.5, z)); };
    for (const r of b.rooms.filter(r => r.floor === F.id)) {
      const x0 = r.x, z0 = r.z, x1 = r.x + r.w, z1 = r.z + r.d, f = r.func || '';
      P.box(x0 + 0.06, e + 0.4, z0 + 0.06, x1 - 0.06, e + 0.48, z1 - 0.06, funcColor(f));
      if (r.outdoor) continue;
      for (const s of ['n', 's', 'e', 'w']) { const ex = exposed(r, s, ins), len = s === 'n' || s === 's' ? r.w : r.d;
        wall(r, s, ex, 1.6, 0.3, B.st.body || '#f4f6f8');                         // 外壁の切り口
        if (!r.circulation) wall(r, s, comp(ex, len), 1.1, 0.14, '#ffffff'); }     // 低い間仕切り
      if (f === 'vertical') { for (let i = 0; i < 6; i++) P.box(x0 + 0.3, e + 0.4, z0 + 0.4 + i * 0.6, x0 + r.w / 2, e + 0.6 + i * 0.25, z0 + 1 + i * 0.6, '#c3cad2'); P.box(x0 + r.w / 2 + 0.2, e + 0.4, z1 - 2.6, x1 - 0.3, e + 2.8, z1 - 0.4, '#bfe3f2'); continue; }
      if (r.circulation) { for (let i = 0; i < r.w * r.d / 30; i++) person(x0 + 0.8 + R() * (r.w - 1.6), z0 + 0.8 + R() * (r.d - 1.6)); continue; }
      if (/^rest\.(cafe|lounge)/.test(f)) { for (let x = x0 + 1.8; x < x1 - 1; x += 3) for (let z = z0 + 1.8; z < z1 - 1; z += 3) { P.add(new THREE.CylinderGeometry(0.65, 0.65, 0.08, 10), '#d9b07c', M(x, e + 1.2, z)); P.box(x - 0.06, e + 0.4, z - 0.06, x + 0.06, e + 1.2, z + 0.06, '#ffffff');
          for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1]]) P.box(x + dx * 1 - 0.25, e + 0.4, z + dz * 1 - 0.25, x + dx * 1 + 0.25, e + 0.85, z + dz * 1 + 0.25, '#ff9f7e'); if (R() < 0.6) person(x + 1, z - 0.4); } continue; }
      if (/^rest\.shop/.test(f)) { for (let z = z0 + 1.5; z < z1 - 1; z += 2.4) { P.box(x0 + 1, e + 0.4, z, x1 - 1, e + 1.8, z + 0.6, '#ffffff'); for (let x = x0 + 1.2; x < x1 - 1.2; x += 0.8) P.box(x, e + 1.8, z + 0.05, x + 0.6, e + 2.0, z + 0.55, ['#ff8f7e', '#ffd166', '#6ccaf2', '#7ee081'][Math.floor(R() * 4)]); } continue; }
      // 研究・学術などの部屋：机と画面
      for (let x = x0 + 1.4; x < x1 - 1.4; x += 2.6) for (let z = z0 + 1.5; z < z1 - 1.2; z += 2.6) { P.box(x - 0.8, e + 1.1, z - 0.4, x + 0.8, e + 1.18, z + 0.4, '#ffffff'); P.box(x - 0.7, e + 0.4, z - 0.35, x + 0.7, e + 1.1, z + 0.35, '#e4e8ec');
        P.box(x - 0.35, e + 1.18, z - 0.35, x + 0.35, e + 1.65, z - 0.3, '#22303f'); if (R() < 0.5) person(x, z + 0.9); }
    }
    const g2 = new THREE.Group(), m = P.mesh(matOp); g2.add(m); return g2;
  }

  return { buildings, update, setNight, setFocus, mats, glass: glassMat };
}
