// 非公開：AI 研究都市の構想図の「育つ部分」。区画（工事中・予定地・完成後の建物）、交通（モノレール・動く歩道・東のシャトルの車線・ドローン）、地下の断面
import * as THREE from 'three';
import { Batch, M, lambert, basic, glassMat, rng } from './campus.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const built = (status, state) => !status || status === 'day1' || state === 'future';
// a から c へ向く太さ w の角柱
function beam3(b, a, c, w, color) { const d = c.clone().sub(a), len = d.length(), g = new THREE.BoxGeometry(w, len, w).translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); g.translate(a.x, a.y, a.z); b.add(g, color); }
// 折れ線の上の距離 s の点と向き
function polyline(pts, loop) { const P = loop ? pts.concat([pts[0]]) : pts, segs = []; let total = 0;
  for (let i = 0; i + 1 < P.length; i++) { const l = P[i].distanceTo(P[i + 1]); segs.push([P[i], P[i + 1], total, l]); total += l; }
  return { total, at(s) { s = loop ? ((s % total) + total) % total : Math.max(0, Math.min(total - 1e-6, s)); const [a, b, s0, l] = segs.find(q => s < q[2] + q[3]) || segs.at(-1); return [a.clone().lerp(b, (s - s0) / l), Math.atan2(b.z - a.z, b.x - a.x)]; } }; }

export function buildGrowth(L, scene, C, { state = 'day1', section = false } = {}) {
  const op = new Batch(), em = new Batch(), gl = new Batch(), win = new Batch(), anim = [], R = rng(21);
  const winDay = lambert(), winNight = new THREE.MeshBasicMaterial({ color: '#ffd88a' });

  // ---- 窓の並び（完成後の建物用。夜は全部灯す）
  const windows = (x0, z0, x1, z1, y0, floors) => { for (let k = 0; k < floors; k++) { const y = y0 + k * 4 + 0.9;
    for (let x = x0 + 1.4; x < x1 - 1; x += 2.6) { win.box(x - 0.8, y, z1, x + 0.8, y + 2.2, z1 + 0.1, '#9cc4df'); win.box(x - 0.8, y, z0 - 0.1, x + 0.8, y + 2.2, z0, '#9cc4df'); }
    for (let z = z0 + 1.4; z < z1 - 1; z += 2.6) win.box(x1, y, z - 0.8, x1 + 0.1, y + 2.2, z + 0.8, '#9cc4df'); } };
  const block = (x0, z0, x1, z1, floors, body, trim = '#ffffff', roof = '#e9edf1') => { for (let k = 0; k < floors; k++) { const e = k * 4;
      op.box(x0 - 0.25, e, z0 - 0.25, x1 + 0.25, e + 0.5, z1 + 0.25, trim); op.box(x0, e + 0.5, z0, x1, e + 3.75, z1, body); }
    op.box(x0 - 0.25, floors * 4 - 0.25, z0 - 0.25, x1 + 0.25, floors * 4 + 0.05, z1 + 0.25, trim); op.box(x0 + 0.35, floors * 4 + 0.05, z0 + 0.35, x1 - 0.35, floors * 4 + 0.1, z1 - 0.35, roof);
    windows(x0, z0, x1, z1, 0, floors); };
  const tree = (x, z, s = 1) => { op.add(new THREE.CylinderGeometry(0.15 * s, 0.2 * s, 1.6 * s, 5), '#a77b55', M(x, 0.8 * s, z)); op.add(new THREE.IcosahedronGeometry(1.5 * s, 0), ['#7cc46a', '#5fb35a', '#9bd57a'][Math.floor(R() * 3)], M(x, 2.6 * s, z, R() * 3, 1, 1.2, 1)); };
  const lawn = (p, stripes = true) => { for (let x = p.x, i = 0; x < p.x + p.w - 1e-6; x += 2, i++) op.box(x, -0.05, p.z, Math.min(x + 2, p.x + p.w), 0.04, p.z + p.d, stripes && i % 2 ? '#b3dc93' : '#c2e5a6'); };

  // ---- 区画
  const cranes = [];
  // 区画に棟（buildings[].plot）がある場合、完成後は棟の側で描く。stage のある棟で区画の無いもの（代表の家など）は、初日は棟の敷地を工事中にする
  const onPlot = new Set(L.buildings.filter(b => b.plot).map(b => b.plot));
  const extra = state === 'future' ? [] : L.buildings.filter(b => b.stage && !b.plot).map(b => ({ id: b.id, x: b.origin[0], z: b.origin[1], w: b.size.w, d: b.size.d, status: 'near', construction: { hoarding: { inset: 0.5, gate_side: 's', h: 2.4 } } }));
  for (const p of (L.plots || []).concat(extra)) {
    if (built(p.status, state)) { if (!onPlot.has(p.id)) finished(p); continue; }
    if (p.status !== 'near') {          // 将来の区画：刈った芝と予定地の標識
      lawn(p); const sx = p.x + 1.5, sz = p.z + p.d - 1.5;
      op.box(sx - 0.06, 0, sz - 0.06, sx + 0.06, 1.7, sz + 0.06, '#ffffff'); op.box(sx - 0.7, 1.1, sz - 0.05, sx + 0.7, 1.9, sz + 0.05, '#ffffff'); em.box(sx - 0.7, 1.85, sz + 0.05, sx + 0.7, 1.95, sz + 0.08, '#3fd4f0');
      continue;
    }
    site(p);
  }
  // 工事中の区画：土、仮囲い（門の側は空ける）、資材置き場、クレーン。sample_state が「骨組み」なら鉄骨を立てる
  function site(p) {
    const c = p.construction || {}, hd = c.hoarding || {}, h = hd.h ?? 2.4, ins = hd.inset ?? 0.5, gs = hd.gate_side || p.gate || 's';
    const x0 = p.x + ins, z0 = p.z + ins, x1 = p.x + p.w - ins, z1 = p.z + p.d - ins;
    op.box(p.x, -0.05, p.z, p.x + p.w, 0.05, p.z + p.d, '#dcc8a4');
    for (const [s, ax, az, bx, bz] of [['n', x0, z0, x1, z0], ['s', x0, z1, x1, z1], ['w', x0, z0, x0, z1], ['e', x1, z0, x1, z1]]) {
      const len = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(len / 3)), step = len / n;
      for (let i = 0; i < n; i++) { const m = (i + 0.5) * step; if (s === gs && Math.abs(m - len / 2) < 2.6) continue;
        const t0 = i * step + 0.05, t1 = (i + 1) * step - 0.05, P = t => [ax + (bx - ax) * t / len, az + (bz - az) * t / len], [px, pz] = P(t0), [qx, qz] = P(t1);
        op.beam(px, pz, qx, qz, 0, h, 0.12, '#fbfbfb'); op.beam(px, pz, qx, qz, h - 0.5, h - 0.3, 0.14, '#3fc6c0'); }
      if (s === gs) { const [mx, mz] = [(ax + bx) / 2, (az + bz) / 2], dx = (bx - ax) / len, dz = (bz - az) / len; for (const k of [-2.6, 2.6]) op.box(mx + dx * k - 0.2, 0, mz + dz * k - 0.2, mx + dx * k + 0.2, h + 0.5, mz + dz * k + 0.2, '#ffffff'); }
    }
    // 資材置き場（区画の南の 3 m）
    for (let x = x0 + 1; x < x1 - 2; x += 3.5) { const r = R(); if (r < 0.4) op.box(x, 0.05, z1 - 2.6, x + 2.6, 0.5 + r, z1 - 0.8, '#b8c0c8'); else if (r < 0.7) op.box(x, 0.05, z1 - 2.6, x + 1.6, 0.6, z1 - 1, '#c9a36b'); else for (let k = 0; k < 3; k++) op.add(new THREE.CylinderGeometry(0.25, 0.25, 2.4, 6).rotateZ(Math.PI / 2), '#8e99a6', M(x + 1.2, 0.3 + k * 0.45, z1 - 1.6)); }
    if (p.sample_state === '骨組み') {     // 鉄骨の骨組み：計画の高さの半分まで
      const H = (L.showpieces.find(s => s.plot === p.id)?.h || 20) * 0.55, cx0 = x0 + 0.8, cx1 = x1 - 0.8, cz0 = z0 + 0.8, cz1 = z1 - 3.5, nx = Math.max(1, Math.round((cx1 - cx0) / 4)), nz = Math.max(1, Math.round((cz1 - cz0) / 4));
      op.box(cx0 - 0.4, 0.05, cz0 - 0.4, cx1 + 0.4, 0.5, cz1 + 0.4, '#c8ccd0');
      for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++) { const x = cx0 + (cx1 - cx0) * i / nx, z = cz0 + (cz1 - cz0) * k / nz; op.box(x - 0.15, 0.5, z - 0.15, x + 0.15, H, z + 0.15, '#e0703a'); }
      for (let y = 4; y <= H; y += 4) { for (let i = 0; i <= nx; i++) { const x = cx0 + (cx1 - cx0) * i / nx; op.box(x - 0.1, y - 0.25, cz0, x + 0.1, y, cz1, '#e0703a'); } for (let k = 0; k <= nz; k++) { const z = cz0 + (cz1 - cz0) * k / nz; op.box(cx0, y - 0.25, z - 0.1, cx1, y, z + 0.1, '#e0703a'); } }
    } else if (R() < 0.35) op.box(x0 + 2, 0.05, z0 + 2, x1 - 2, 0.35, z1 - 4, '#dde1e5');     // 基礎
    if (p.tall) towerCrane(x0 + 1.5, z0 + 1.5, (L.showpieces.find(s => s.plot === p.id)?.h || 20) + 10);
    else if (R() < 0.6) { const x = (x0 + x1) / 2, z = (z0 + z1) / 2; op.box(x - 3.5, 0.3, z - 1.2, x + 3.5, 1.6, z + 1.2, '#f6b800'); op.box(x + 2.2, 1.6, z - 1.1, x + 3.5, 3, z + 1.1, '#ffffff');
      beam3(op, V(x - 1.5, 1.6, z), V(x - 1.5 + 9, 1.6 + 11, z - 2), 0.5, '#f6b800'); op.box(x + 7.4, 3.5, z - 2.05, x + 7.5, 12.6, z - 1.95, '#4a5562'); }
  }
  // タワークレーン：黄色の柱と、ゆっくり回る腕
  function towerCrane(x, z, H) {
    op.box(x - 0.7, 0, z - 0.7, x + 0.7, H, z + 0.7, '#f6b800'); for (let y = 3; y < H; y += 3) op.box(x - 0.78, y, z - 0.78, x + 0.78, y + 0.18, z + 0.78, '#d99a00');
    const top = new Batch(); top.box(-7, 0, -0.45, 24, 0.9, 0.45, '#f6b800'); top.box(-7.5, -1.2, -1, -4.5, 0, 1, '#9aa5b1'); top.box(-0.9, -1.6, -0.9, 0.9, 0, 0.9, '#ffffff');
    beam3(top, V(-6.5, 0.9, 0), V(0, 4, 0), 0.25, '#f6b800'); beam3(top, V(0, 4, 0), V(20, 0.9, 0), 0.15, '#c8ccd0'); top.box(15.95, -9, -0.05, 16.05, 0, 0.05, '#4a5562'); top.box(15.6, -9.6, -0.4, 16.4, -9, 0.4, '#ff8f3a');
    const m = top.mesh(lambert()); m.position.set(x, H, z); scene.add(m); cranes.push(m); const ph = R() * 6; anim.push(t => { m.rotation.y = ph + Math.sin(t * 0.12) * 1.2; });
  }

  // 完成後の建物（planned の用途ごと）
  function finished(p) {
    const { x, z, w, d } = p, cx = x + w / 2, cz = z + d / 2, kind = p.planned || '';
    if (/dorm|apartment/.test(kind)) { block(x + 1, z + 1, x + w - 1, z + d - 3, 3, '#f7f1e8'); for (let k = 1; k < 3; k++) { op.box(x + 1.5, k * 4 + 0.3, z + d - 3, x + w - 1.5, k * 4 + 0.55, z + d - 1.6, '#c98f58'); gl.box(x + 1.5, k * 4 + 0.55, z + d - 1.7, x + w - 1.5, k * 4 + 1.6, z + d - 1.6, '#cfeefa'); } }
    else if (/shop/.test(kind)) { const R2 = rng(p.x * 7 + p.z), body = ['#ffe3d6', '#e3f4ff', '#fff3c9', '#e6f7e0', '#f0e6ff'][Math.floor(R2() * 5)], aw = ['#ff8f7e', '#3fc6c0', '#ffd166', '#b892ff'][Math.floor(R2() * 4)], east = (p.gate || 's') === 'e';
      block(x + 1, z + 1, x + w - 1, z + d - 1, 2, body);
      const fx = east ? x + w - 1 : x + 1, sgn = east ? 1 : -1; op.add(new THREE.BoxGeometry(1.6, 0.12, d - 3).rotateZ(sgn * -0.35), aw, M(fx + sgn * 0.75, 3.3, cz));
      op.add(new THREE.CylinderGeometry(2.6, 2.6, d - 2, 3).rotateX(Math.PI / 2), aw, M(cx, 8.1 + 1.3, cz, 0, (w - 2) / 5.2, 1, 1)); }
    else if (/botanical/.test(kind)) { const r = Math.min(w, d) / 2 - 1.5;
      op.add(new THREE.CylinderGeometry(r + 0.8, r + 1, 0.6, 24), '#ffffff', M(cx, 0.3, cz)); gl.add(new THREE.SphereGeometry(r, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), '#c9f0e0', M(cx, 0.6, cz));
      const e = new THREE.EdgesGeometry(new THREE.SphereGeometry(r + 0.05, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2), 1), lm = new THREE.LineSegments(e, new THREE.LineBasicMaterial({ color: '#ffffff' })); lm.position.set(cx, 0.6, cz); scene.add(lm);
      for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28, rr = r * (0.3 + R() * 0.45); tree(cx + Math.cos(a) * rr, cz + Math.sin(a) * rr, 1.2 + R() * 0.8); } tree(cx, cz, 3.2); }
    else if (/observatory/.test(kind)) { const r1 = Math.min(5, d / 2 - 2), r2 = Math.min(8.5, d / 2 - 1.2), ox = x + r1 + 3, px = x + w - r2 - 2;
      op.box(x + 1, 0, z + 1, x + w - 1, 0.3, z + d - 1, '#f2f4f6');
      op.add(new THREE.CylinderGeometry(r1, r1, 7, 20), '#ffffff', M(ox, 3.5, cz)); op.add(new THREE.SphereGeometry(r1 + 0.3, 16, 6, 0, Math.PI * 2, 0, Math.PI / 2), '#e6ebf0', M(ox, 7, cz));
      op.add(new THREE.BoxGeometry(1.4, 0.4, r1 + 0.6).rotateX(0.2), '#2a3444', M(ox, 7 + r1 * 0.82, cz - 0.4)); beam3(op, V(ox, 9, cz), V(ox + 1.5, 12, cz - 2.5), 0.8, '#4a5562');
      op.add(new THREE.CylinderGeometry(r2, r2, 3, 24), '#ffffff', M(px, 1.5, cz)); op.add(new THREE.SphereGeometry(r2, 20, 7, 0, Math.PI * 2, 0, Math.PI / 2), '#d8e0e8', M(px, 3, cz)); em.add(new THREE.CylinderGeometry(r2 + 0.05, r2 + 0.05, 0.25, 32, 1, true), '#b58cff', M(px, 3.1, cz)); }
    else if (/theater/.test(kind)) { const r0 = 5, cz2 = z + d * 0.62;    // 段々の客席（北側の半円）と舞台、床のガラスの窓
      for (let i = 0; i < 7; i++) { const sh = new THREE.Shape(), a = r0 + i * 1.6, b = a + 1.6; sh.absarc(0, 0, b, 0, Math.PI, false); sh.absarc(0, 0, a, Math.PI, 0, true);
        op.add(new THREE.ExtrudeGeometry(sh, { depth: 0.5 + i * 0.55, bevelEnabled: false, curveSegments: 12 }).rotateX(Math.PI / 2).translate(0, 0.5 + i * 0.55, 0), i % 2 ? '#ff9f7e' : '#ffffff', M(cx, 0, cz2, Math.PI)); }
      op.add(new THREE.CylinderGeometry(r0 - 0.5, r0 - 0.5, 0.6, 24, 1, false, Math.PI / 2, Math.PI), '#e9edf1', M(cx, 0.3, cz2));
      op.box(cx - 6, 0, cz2 + 0.5, cx + 6, 0.7, z + d + 9, '#e9edf1'); em.box(cx - 6.05, 0.55, cz2 + 0.5, cx + 6.05, 0.7, z + d + 9.05, '#ffd166');   // 湖に張り出す舞台
      em.add(new THREE.CircleGeometry(2.4, 24).rotateX(-Math.PI / 2), '#a98bff', M(cx, 0.72, cz2 + 1.5)); beam3(op, V(cx - 5, 0, cz2 + 3.5), V(cx - 5, 6, cz2 + 3.5), 0.4, '#ffffff'); beam3(op, V(cx + 5, 0, cz2 + 3.5), V(cx + 5, 6, cz2 + 3.5), 0.4, '#ffffff'); op.box(cx - 5.4, 6, cz2 + 3.1, cx + 5.4, 6.5, cz2 + 3.9, '#ffffff'); }
    else if (/sports\.ground/.test(kind)) {   // 運動広場：周回路、コート、卓球の東屋
      const sh = (ww, dd) => { const q = new THREE.Shape(), r = dd / 2; q.absarc(ww / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2); q.absarc(-ww / 2 + r, 0, r, Math.PI / 2, Math.PI * 1.5); return q; };
      const o = sh(w - 2, d * 0.55), i2 = sh(w - 6, d * 0.55 - 4); o.holes.push(i2); const tz = z + 1 + d * 0.28;
      op.add(new THREE.ShapeGeometry(o, 10).rotateX(-Math.PI / 2), '#ec6a50', M(cx, 0.06, tz)); op.add(new THREE.ShapeGeometry(sh(w - 6, d * 0.55 - 4), 10).rotateX(-Math.PI / 2), '#8fd06c', M(cx, 0.07, tz));
      op.box(x + 1.5, -0.05, z + d * 0.62, x + w * 0.55, 0.08, z + d - 1.5, '#4d9de3'); op.box(x + w * 0.3 - 0.06, 0.08, z + d * 0.62, x + w * 0.3 + 0.06, 0.09, z + d - 1.5, '#ffffff');
      const gx = x + w * 0.78, gz = z + d * 0.8; op.box(gx - 4, 3.2, gz - 3, gx + 4, 3.5, gz + 3, '#ffffff'); for (const [dx, dz] of [[-3.6, -2.6], [3.6, -2.6], [-3.6, 2.6], [3.6, 2.6]]) op.box(gx + dx - 0.12, 0, gz + dz - 0.12, gx + dx + 0.12, 3.2, gz + dz + 0.12, '#ffffff');
      for (const dx of [-1.8, 1.8]) { op.box(gx + dx - 0.7, 0.7, gz - 1.2, gx + dx + 0.7, 0.78, gz + 1.2, '#2f8f5a'); op.box(gx + dx - 0.7, 0.78, gz - 0.02, gx + dx + 0.7, 0.95, gz + 0.02, '#ffffff'); } }
    else if (/aquarium/.test(kind)) {   // 水族館：低い建物と、湖の下へ延びるガラスの水中トンネル
      block(x + 2, z + 2, x + w - 2, z + d - 6, 1, '#e3f4ff', '#ffffff', '#bfe6f5'); em.box(x + 2, 3.9, z + d - 6.1, x + w - 2, 4.05, z + d - 5.9, '#3fd4f0');
      gl.add(new THREE.CylinderGeometry(1.8, 1.8, 20, 10, 1, true).rotateX(Math.PI / 2), '#7fd6f5', M(cx, 0.4, z + d + 6)); op.box(cx - 1.2, -0.6, z + d - 6, cx + 1.2, -0.4, z + d + 16, '#2a5a7a');
      op.add(new THREE.SphereGeometry(2.4, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), '#bfe6f5', M(cx, 0.2, z + d + 16)); }
    else if (/ferris/.test(kind)) wheel(p);
    else if (/character_course/.test(kind)) {   // 障害物の列と空中の輪（高さ 2〜8 m）
      lawn(p, false); const cols = ['#ff8f7e', '#ffd166', '#3fc6c0', '#b892ff', '#6ccaf2'];
      for (let i = 0; i < 6; i++) { const px = x + 3 + i * (w - 6) / 5; op.box(px - 0.8, 0, z + 4, px + 0.8, 0.6 + (i % 3) * 0.4, z + 6, cols[i % 5]); op.box(px - 1.2, 0, z + 10, px - 1.1, 1, z + 10.1, '#ffffff'); op.box(px + 1.1, 0, z + 10, px + 1.2, 1, z + 10.1, '#ffffff'); op.box(px - 1.2, 0.9, z + 10, px + 1.2, 1, z + 10.1, cols[(i + 2) % 5]); }
      for (let i = 0; i < 5; i++) { const px = x + 4 + i * (w - 8) / 4, y = 2 + i * 1.5, pz = z + d * 0.65; em.add(new THREE.TorusGeometry(1.4, 0.18, 4, 16), cols[i], M(px, y, pz, Math.PI / 2)); op.box(px - 0.08, 0, pz - 0.08, px + 0.08, y - 1.4, pz + 0.08, '#dfe5ea'); } }
    else if (/drone/.test(kind)) { block(x + 1, z + 1, x + w - 1, z + d - 1, 1, '#eef2f6');
      for (let i = 0; i < 4; i++) { const px = x + 5 + i * 6.8, pz = cz; op.add(new THREE.CylinderGeometry(2.4, 2.4, 0.15, 16), '#3a4656', M(px, 4.2, pz)); em.add(new THREE.CylinderGeometry(2.45, 2.45, 0.08, 24, 1, true), '#ffd166', M(px, 4.3, pz)); op.box(px - 0.9, 4.3, pz - 0.15, px + 0.9, 4.32, pz + 0.15, '#ffffff'); } }
    else if (/history/.test(kind)) { op.box(x + 1, 0, z + 1, x + w - 1, 0.6, z + d - 1, '#f4f0e8'); op.box(x + 3, 0.6, z + 3, x + w - 3, 5, z + d - 6, '#ffffff'); op.box(x + 7, 5, z + 6, x + w - 7, 9, z + d - 9, '#f4f0e8');
      gl.box(x + 3.2, 0.6, z + d - 6, x + w - 3.2, 4.5, z + d - 5.8, '#cfeaf5'); for (let k = 0; k < 9; k++) op.add(new THREE.CylinderGeometry(0.3, 0.3, 4.4, 8), '#ffffff', M(x + 4 + k * (w - 8) / 8, 2.8, z + d - 4.2)); op.box(x + 2, 5, z + d - 6.5, x + w - 2, 5.4, z + d - 3.5, '#ffffff');
      ['#ff8f7e', '#ffd166', '#6ccaf2', '#7ee081', '#b892ff'].forEach((c, k) => op.box(x + 8 + k * 3, 5, z + d - 9.05, x + 10.5 + k * 3, 8.5, z + d - 8.9, c)); }
    else if (/data_tower/.test(kind)) dataTower(p);
    else if (/kinetic_garden/.test(kind)) kineticGarden(p);
    else if (/study_booths/.test(kind)) { lawn(p, false); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28, px = cx + Math.cos(a) * 3.8, pz = cz + Math.sin(a) * 3.8;
      op.add(new THREE.CapsuleGeometry(1.1, 1.2, 3, 8), '#ffffff', M(px, 1.7, pz)); gl.add(new THREE.SphereGeometry(0.9, 8, 6), '#bfe6f5', M(px + Math.cos(a) * 0.6, 1.8, pz + Math.sin(a) * 0.6)); } tree(cx, cz, 1); }
    else if (/radio/.test(kind)) { op.box(x + 0.8, 0, z + 0.8, x + w - 0.8, 3.2, z + d - 0.8, '#ffe3d6'); op.box(x + 0.6, 3.2, z + 0.6, x + w - 0.6, 3.5, z + d - 0.6, '#ffffff');
      for (const [dx, dz] of [[-0.6, -0.6], [0.6, -0.6], [0, 0.6]]) beam3(op, V(cx + dx, 3.5, cz + dz), V(cx, 14, cz), 0.12, '#dfe5ea'); em.add(new THREE.OctahedronGeometry(0.35), '#ff6b6b', M(cx, 14.3, cz)); }
    else if (/maintenance/.test(kind)) { op.box(x + 1, 0, z + 1, x + w - 1, 4, z + d - 1, '#eef2f6'); for (let xx = x + 1; xx < x + w - 2; xx += 4) { const g = new THREE.CylinderGeometry(2.3, 2.3, d - 2, 3, 1, false, 0, Math.PI * 2).rotateX(Math.PI / 2).rotateZ(Math.PI / 6); op.add(g, '#dfe5ea', M(xx + 2, 4.2, cz, 0, 0.85, 0.6, 1)); }
      for (let k = 0; k < 3; k++) op.box(x + 3 + k * 8, 0, z + d - 1.05, x + 8 + k * 8, 3, z + d - 0.95, '#ff9f43'); }
    else if (/park/.test(kind)) { lawn(p, false); for (let i = 0; i < 2; i++) { const px = x + 5 + i * 5; for (const k of [-1.2, 1.2]) { beam3(op, V(px - 1.2, 0, cz + k), V(px, 2.6, cz + k), 0.12, '#ff8f7e'); beam3(op, V(px + 1.2, 0, cz + k), V(px, 2.6, cz + k), 0.12, '#ff8f7e'); } op.box(px - 0.06, 2.55, cz - 1.2, px + 0.06, 2.65, cz + 1.2, '#ff8f7e'); op.box(px - 0.3, 0.6, cz - 0.3, px + 0.3, 0.7, cz + 0.3, '#ffd166'); }
      beam3(op, V(x + 18, 2.4, cz), V(x + 22, 0.3, cz), 0.9, '#3fc6c0'); op.box(x + 17, 0, cz - 0.5, x + 18, 2.4, cz + 0.5, '#ffffff'); op.box(x + 24, 0.04, cz - 1.5, x + 27, 0.25, cz + 1.5, '#f2e0b8'); tree(x + 2.5, z + 2.5, 0.9); tree(x + w - 2.5, z + 2.5, 0.9); }
    else lawn(p);
  }
  // データタワー：フラクタルの枝の形。光の粒が下から上へ流れる
  function dataTower(p) {
    const cx = p.x + p.w / 2, cz = p.z + p.d / 2, H = L.showpieces.find(s => s.plot === p.id)?.h || 28, tips = [], flows = [];
    op.add(new THREE.CylinderGeometry(3, 3.4, 0.6, 8), '#ffffff', M(cx, 0.3, cz));
    const branch = (a, dir, len, depth) => { const b = a.clone().addScaledVector(dir, len); beam3(op, a, b, 0.25 + depth * 0.25, '#f4f7fa'); beam3(em, a.clone().add(V(0, 0, 0.01)), b, 0.08 + depth * 0.04, '#5fd8ff'); flows.push([a, b]);
      if (!depth) { tips.push(b); return; } for (let k = 0; k < 3; k++) { const yaw = k / 3 * 6.28 + depth, nd = dir.clone().applyAxisAngle(V(Math.cos(yaw), 0, Math.sin(yaw)), 0.55).normalize(); branch(b, nd, len * 0.62, depth - 1); } };
    branch(V(cx, 0.6, cz), V(0, 1, 0), H * 0.45, 2);
    for (const t of tips) em.add(new THREE.OctahedronGeometry(0.45), '#bff3ff', M(t.x, t.y, t.z));
    const n = 60, dots = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.22), new THREE.MeshBasicMaterial({ color: '#ffffff' }), n); scene.add(dots);
    anim.push(t => { for (let i = 0; i < n; i++) { const [a, b] = flows[i % flows.length], u = (t * 0.4 + i * 0.137) % 1; dots.setMatrixAt(i, M(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, a.z + (b.z - a.z) * u)); } dots.instanceMatrix.needsUpdate = true; });
  }
  // 動く彫刻庭園：芝の上の風車のような彫刻が回る（インスタンス 1 回の描画）
  function kineticGarden(p) {
    lawn(p, false); const k = new Batch(); k.box(-0.08, 0, -0.08, 0.08, 3, 0.08, '#dfe5ea'); for (let i = 0; i < 4; i++) k.add(new THREE.BoxGeometry(2.2, 0.06, 0.5).translate(1.1, 0, 0).rotateY(i * Math.PI / 2), i % 2 ? '#ffffff' : '#3fd4f0', M(0, 3 - i * 0.12, 0));
    const pos = []; for (let x = p.x + 3; x < p.x + p.w - 2; x += 5) pos.push([x, p.z + p.d / 2 + (pos.length % 2 ? 1.5 : -1.5)]);
    const im = new THREE.InstancedMesh(k.mesh(lambert()).geometry, lambert(), pos.length); scene.add(im);
    anim.push(t => { pos.forEach(([x, z], i) => im.setMatrixAt(i, M(x, 0.05, z, t * (0.5 + i * 0.13) * (i % 2 ? -1 : 1)))); im.instanceMatrix.needsUpdate = true; });
  }

  // 観覧車：直径 32 m の輪（光る）、16 のゴンドラ、支柱、展望台
  function wheel(p) {
    const cx = p.x + p.w / 2, cz = p.z + p.d * 0.55, r = 16, hub = r + 2.5, n = 16;
    for (const dz of [-1.6, 1.6]) { beam3(op, V(cx - 7, 0, cz + dz), V(cx, hub, cz + dz), 0.6, '#ffffff'); beam3(op, V(cx + 7, 0, cz + dz), V(cx, hub, cz + dz), 0.6, '#ffffff'); }
    op.box(cx - 0.4, hub - 0.4, cz - 1.8, cx + 0.4, hub + 0.4, cz + 1.8, '#dfe5ea');
    const g = new THREE.Group(); g.position.set(cx, hub, cz); scene.add(g); const rim = new Batch();
    for (const dz of [-1.2, 1.2]) rim.add(new THREE.TorusGeometry(r, 0.22, 4, 48), '#ffffff', M(0, 0, dz));
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; for (const dz of [-1.2, 1.2]) beam3(rim, V(0, 0, dz), V(Math.cos(a) * r, Math.sin(a) * r, dz), 0.08, '#e6ebf0'); }
    g.add(rim.mesh(lambert())); const glow = new THREE.Mesh(new THREE.TorusGeometry(r + 0.3, 0.14, 4, 64), new THREE.MeshBasicMaterial({ color: '#ffb3d1' })); g.add(glow);
    const cols = ['#ff8f7e', '#ffd166', '#3fc6c0', '#b892ff', '#6ccaf2', '#ffffff'], gb = new Batch(); gb.add(new THREE.CapsuleGeometry(0.9, 0.6, 3, 8), '#ffffff', M(0, -1.3, 0)); gb.box(-0.06, -0.6, -0.06, 0.06, 0, 0.06, '#9aa5b1');
    const gm = new THREE.InstancedMesh(gb.mesh(lambert()).geometry, lambert(), n); for (let i = 0; i < n; i++) gm.setColorAt(i, new THREE.Color(cols[i % cols.length])); scene.add(gm);
    anim.push(t => { const a0 = t * 0.05; g.rotation.z = a0; for (let i = 0; i < n; i++) { const a = a0 + i / n * Math.PI * 2; gm.setMatrixAt(i, M(cx + Math.cos(a) * r, hub + Math.sin(a) * r, cz)); } gm.instanceMatrix.needsUpdate = true; });
    const tx = p.x + 3.5, tz = p.z + 4; op.box(tx - 0.6, 0, tz - 0.6, tx + 0.6, 12, tz + 0.6, '#ffffff'); op.box(tx - 3, 12, tz - 3, tx + 3, 12.4, tz + 3, '#ffffff'); gl.box(tx - 3, 12.4, tz - 3, tx + 3, 13.6, tz + 3, '#cfeefa');
  }

  // ---- 戸建ての区画：初日は空き地と分譲予定の看板、完成後は型（houseTemplates）の外観の家
  for (const h of L.houseLots || []) {
    const tp = (L.houseTemplates || []).find(t => t.id === h.type) || { size: { w: h.w, d: h.d } }, { x, z, w, d } = h, front = h.front || 's', fz = front === 's' ? z + d : z;
    if (state !== 'future') { op.box(x, -0.05, z, x + w, 0.04, z + d, '#e3ecd6'); const sx = x + 1, sz = front === 's' ? z + d - 1 : z + 1;
      op.box(sx - 0.05, 0, sz - 0.05, sx + 0.05, 1.3, sz + 0.05, '#ffffff'); op.box(sx - 0.55, 0.8, sz - 0.04, sx + 0.55, 1.5, sz + 0.04, '#ffffff'); op.box(sx - 0.55, 1.4, sz - 0.05, sx + 0.55, 1.5, sz + 0.05, '#ff8f7e'); continue; }
    const hw = Math.min(w, tp.size.w) - 1.6, hd = Math.min(d, tp.size.d) * (h.garden ? 0.72 : 0.85), hx = x + (w - hw) / 2, hz = front === 's' ? z + 0.4 : z + d - hd - 0.4;
    op.box(x, -0.05, z, x + w, 0.04, z + d, h.garden ? '#bfe3a0' : '#eef1f3'); op.box(hx, 0, hz, hx + hw, 3.4, hz + hd, '#ffffff');
    op.add(new THREE.BoxGeometry(hw + 0.6, 0.22, hd + 0.8).rotateX(front === 's' ? -0.14 : 0.14), '#8a96a4', M(hx + hw / 2, 3.9, hz + hd / 2));
    const wz = front === 's' ? hz + hd : hz; win.box(hx + 0.8, 0.6, wz - 0.06, hx + hw * 0.6, 2.9, wz + 0.06, '#9cc4df'); win.box(hx + hw * 0.68, 1.4, wz - 0.06, hx + hw - 0.8, 2.6, wz + 0.06, '#9cc4df');
    op.box(hx + hw * 0.62, 0, wz - (front === 's' ? 0 : 1.2), hx + hw * 0.62 + 1.4, 0.15, wz + (front === 's' ? 1.2 : 0), '#d9b07c');
    if (h.garden) tree(x + w - 1.5, front === 's' ? z + d - 1.6 : z + 1.6, 0.7);
  }

  // ---- 商店街の歩行者路
  const ss = L.shopStreet; if (ss) { op.box(ss.x, -0.05, ss.z, ss.x + ss.w, 0.08, ss.z + ss.d, '#f3e6d4'); for (let z = ss.z + 1; z < ss.z + ss.d; z += 2) op.box(ss.x + 0.3, 0.08, z, ss.x + ss.w - 0.3, 0.09, z + 0.12, '#e2d2bd'); for (const x of [ss.x + 0.3, ss.x + ss.w - 0.3]) em.box(x - 0.08, 0.08, ss.z, x + 0.08, 0.1, ss.z + ss.d, '#ffd166'); }

  // ---- モノレール：高さ elev の軌道、細い柱、駅、2 本の列車
  const T = L.transport || {}, mr = T.monorail;
  if (mr) { const y = mr.elev, pts = mr.route.map(([x, z]) => V(x, y, z)), path = polyline(pts, mr.loop);
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; if (!mr.loop && i === pts.length - 1) break;
      op.beam(a.x, a.z, b.x, b.z, y - 1.1, y - 0.2, 1.1, '#ffffff'); for (const s of [-1, 1]) { const L2 = a.distanceTo(b), nx = -(b.z - a.z) / L2 * 0.58 * s, nz = (b.x - a.x) / L2 * 0.58 * s; em.beam(a.x + nx, a.z + nz, b.x + nx, b.z + nz, y - 0.75, y - 0.55, 0.05, '#3fd4f0'); } }
    for (let s = 0; s < path.total; s += 16) { const [q] = path.at(s); op.add(new THREE.CylinderGeometry(0.35, 0.45, y - 1.1, 8), '#ffffff', M(q.x, (y - 1.1) / 2, q.z)); op.box(q.x - 0.9, y - 1.4, q.z - 0.9, q.x + 0.9, y - 1.1, q.z + 0.9, '#ffffff'); }
    for (const st of mr.stations) { const [x, z] = st.at, alongX = Math.abs(z - 3.5) < 1 || Math.abs(z - 128.5) < 1, inX = alongX ? 0 : (x < 132 ? 2.6 : -2.6), inZ = alongX ? (z < 66 ? 2.6 : -2.6) : 0, px = x + inX, pz = z + inZ, hx = alongX ? 8 : 2, hz = alongX ? 2 : 8;
      op.box(px - hx, y - 1.4, pz - hz, px + hx, y - 0.9, pz + hz, '#ffffff'); op.box(px - hx, y + 2.6, pz - hz, px + hx, y + 2.85, pz + hz, '#ffffff'); em.box(px - hx, y - 1.4, pz - hz - 0.02, px + hx, y - 1.25, pz + hz + 0.02, '#ffd166');
      gl.box(px - hx, y - 0.9, pz - hz, px + hx, y + 2.6, pz + hz, '#cfeefa'); gl.box(px + inX * 0.9 - 1, 0, pz + inZ * 0.9 - 1, px + inX * 0.9 + 1, y - 1.4, pz + inZ * 0.9 + 1, '#bfe8f7'); }
    const trains = Array.from({ length: Math.max(1, Math.round(mr.cars / 1)) }, () => { const b = new Batch();
      for (const c of [-3.4, 3.4]) { b.add(new THREE.CapsuleGeometry(1.15, 4.6, 4, 10).rotateZ(Math.PI / 2), '#ffffff', M(c, 0.9, 0)); b.box(c - 2.6, 1.05, -1.17, c + 2.6, 1.6, 1.17, '#28405e'); b.box(c - 3, 0.25, -1.18, c + 3, 0.4, 1.18, '#3fd4f0'); }
      const m = b.mesh(lambert()); scene.add(m); return m; });
    // 南の環（stage 5）：完成後の表示だけ。軌道・柱・駅
    const sl = mr.south_loop; if (sl && state === 'future') { const sp = sl.route.map(([x, z]) => V(x, y, z));
      for (let i = 1; i < sp.length; i++) { const a = sp[i - 1], b = sp[i]; op.beam(a.x, a.z, b.x, b.z, y - 1.1, y - 0.2, 1.1, '#ffffff'); em.beam(a.x, a.z, b.x, b.z, y - 0.75, y - 0.55, 1.18, '#3fd4f0');
        const L2 = a.distanceTo(b); for (let s2 = 16; s2 < L2; s2 += 16) { const q = a.clone().lerp(b, s2 / L2); op.add(new THREE.CylinderGeometry(0.35, 0.45, y - 1.1, 8), '#ffffff', M(q.x, (y - 1.1) / 2, q.z)); } }
      for (const st of sl.stations) { const [x, z] = st.at; op.box(x - 6, y - 1.4, z - 2.5, x + 6, y - 0.9, z + 2.5, '#ffffff'); op.box(x - 6, y + 2.6, z - 2.5, x + 6, y + 2.85, z + 2.5, '#ffffff'); gl.box(x - 6, y - 0.9, z - 2.5, x + 6, y + 2.6, z + 2.5, '#cfeefa'); } }
    anim.push(t => trains.forEach((m, i) => { const [q, a] = path.at(t * mr.speed_mps * 2 + i * path.total / trains.length); m.position.set(q.x, y - 0.2, q.z); m.rotation.y = -a; })); }

  // ---- 動く歩道：プロムナードの帯。光る横線が流れる
  const ww = T.walkway; if (ww) { const [[ax, az], [bx, bz]] = ww.path, w = ww.w;
    op.beam(ax, az, bx, bz, 0.07, 0.16, w, '#aab6c3'); for (const s of [-1, 1]) gl.beam(ax, az + s * w / 2, bx, bz + s * w / 2, 0.16, 1.1, 0.06, '#d4f1fb');
    const n = Math.floor(Math.hypot(bx - ax, bz - az) / 2), bars = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.03, w - 0.3), new THREE.MeshBasicMaterial({ color: '#e8fbff' }), n); scene.add(bars);
    anim.push(t => { for (let i = 0; i < n; i++) { const u = ((i + t * 0.6) % n) / n; bars.setMatrixAt(i, M(ax + (bx - ax) * u, 0.17, az + (bz - az) * u)); } bars.instanceMatrix.needsUpdate = true; }); }

  // ---- 東のシャトル（近い将来）：車線の破線だけ
  const se = T.shuttle_east; if (se) { const path = polyline(se.route.map(([x, z]) => V(x, 0, z)), se.loop);
    for (let s = 0; s < path.total; s += 4) { const [q, a] = path.at(s); em.add(new THREE.BoxGeometry(2, 0.03, 0.22), '#8fe4ff', M(q.x, 0.1, q.z, -a)); } }

  // ---- 水辺のシャトル（stage 4）：車線の破線だけ。横断歩道：縞と信号の柱
  const ssh = T.shuttle_south; if (ssh) { const [[ax, az], [bx, bz]] = ssh.route; for (let x = ax; x < bx; x += 4) em.box(x, 0.1, az - 0.11, x + 2, 0.13, az + 0.11, '#8fe4ff'); }
  for (const [x, z] of T.crossings?.at || []) { const st = L.ground.streets.find(s => s.type === 'vehicle' && x >= s.x && x <= s.x + s.w && z >= s.z && z <= s.z + s.d); if (!st) continue;
    const vert = st.d > st.w, a0 = vert ? st.x : st.z, a1 = vert ? st.x + st.w : st.z + st.d;   // 縞は道の幅いっぱい
    for (let k = -2; k <= 2; k++) vert ? op.box(a0, 0.04, z + k * 0.9 - 0.3, a1, 0.06, z + k * 0.9 + 0.3, '#ffffff') : op.box(x + k * 0.9 - 0.3, 0.04, a0, x + k * 0.9 + 0.3, 0.06, a1, '#ffffff');
    for (const e of [a0 - 0.6, a1 + 0.6]) { const px = vert ? e : x + 3.2, pz = vert ? z + 3.2 : e; op.box(px - 0.08, 0, pz - 0.08, px + 0.08, 3, pz + 0.08, '#dfe5ea'); em.box(px - 0.18, 2.6, pz - 0.18, px + 0.18, 3, pz + 0.18, '#3fe0a0'); } }

  // ---- ドローン：棟の屋上の間を高さ elev で往復
  const dr = T.drones; let drones = null;
  if (dr) { const roofs = L.buildings.filter(b => !b.stage || state === 'future').map(b => V(b.origin[0] + b.size.w / 2, b.height, b.origin[1] + b.size.d / 2)), n = 6, routes = Array.from({ length: n }, (_, i) => [roofs[(i * 5) % roofs.length], roofs[(i * 5 + 7) % roofs.length]]);
    const q = new Batch(); q.box(-0.4, -0.15, -0.4, 0.4, 0.15, 0.4, '#ffffff'); for (const [dx, dz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { q.box(dx * 0.35 - 0.05, 0, dz * 0.35 - 0.05, dx * 0.8 + 0.05, 0.08, dz * 0.8 + 0.05, '#dfe5ea'); q.add(new THREE.CylinderGeometry(0.45, 0.45, 0.04, 10), '#3fd4f0', M(dx * 0.8, 0.12, dz * 0.8)); }
    drones = new THREE.InstancedMesh(q.mesh(lambert()).geometry, lambert(), n); scene.add(drones);
    anim.push(t => { routes.forEach(([a, b], i) => { const u = (Math.sin(t * 0.08 + i * 1.3) + 1) / 2, x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u, y = dr.elev + Math.sin(t * 2 + i) * 0.3; drones.setMatrixAt(i, M(x, y, z, Math.atan2(b.x - a.x, b.z - a.z), 1.6)); }); drones.instanceMatrix.needsUpdate = true; }); }

  // ---- 地下の断面（?view=section のときだけ）：地層、B1 の物流の通路と配送ロボット、昇降口の縦穴、B2 のデータセンター、情報コアの根、光の粒
  if (section) underground();
  function underground() {
    const W = L.ground.size.w, Z = 66, lay = Object.fromEntries((L.layers || []).map(l => [l.id, l])), dep = L.logistics.depth ?? -3;
    // 地層：奥の壁・左右の壁・底だけを描き、手前（断面）は開けて中を見せる。層の境に白い線
    const strata = [['b1', '#f4ecdf'], ['b2', '#ece0cc'], ['deep', '#e2d3b9']];
    for (const [id, c] of strata) { const [y0, y1] = lay[id]?.y || [0, 0];
      op.box(0, y0, -0.6, W, y1, 0, c); op.box(-0.6, y0, -0.6, 0, y1, Z, c); op.box(W, y0, -0.6, W + 0.6, y1, Z, c);
      em.box(0, y1 - 0.1, 0.01, W, y1 + 0.1, 0.05, '#ffffff'); em.box(-0.65, y0 - 0.1, Z - 0.3, W + 0.65, y0 + 0.1, Z, '#ffffff'); }
    op.box(-0.6, (lay.deep?.y[0] ?? -30) - 0.6, -0.6, W + 0.6, lay.deep?.y[0] ?? -30, Z, '#dccbae');
    // B1：物流の通路（ガラスの管）と案内の光の線
    const tun = L.logistics.tunnels, robots = [];
    for (const [[ax, az], [bx, bz]] of tun) { const z0 = Math.min(az, bz), z1 = Math.min(Math.max(az, bz), Z); if (z0 > Z) continue; const ex = ax === bx;
      if (ex) { gl.box(ax - 1.6, dep - 1.5, z0, ax + 1.6, dep + 1.5, z1, '#9fdcff'); op.box(ax - 1.6, dep - 1.6, z0, ax + 1.6, dep - 1.5, z1, '#8e99a6'); em.box(ax - 0.1, dep - 1.5, z0, ax + 0.1, dep - 1.45, z1, '#3fd4f0'); robots.push(polyline([V(ax - 0.6, dep - 1.5, z0), V(ax - 0.6, dep - 1.5, z1)], false)); }
      else { gl.box(ax, dep - 1.5, az - 1.6, bx, dep + 1.5, az + 1.6, '#9fdcff'); op.box(ax, dep - 1.6, az - 1.6, bx, dep - 1.5, az + 1.6, '#8e99a6'); em.box(ax, dep - 1.5, az - 0.1, bx, dep - 1.45, az + 0.1, '#3fd4f0'); robots.push(polyline([V(ax, dep - 1.5, az + 0.6), V(bx, dep - 1.5, az + 0.6)], false)); } }
    const lifts = L.logistics.lifts.filter(l => l.at[1] <= Z); for (const l of lifts) gl.box(l.at[0] - 0.7, dep - 1.5, l.at[1] - 0.7, l.at[0] + 0.7, 2, l.at[1] + 0.7, '#bfe8f7');
    const nb = 60, bots = new THREE.InstancedMesh(new THREE.BoxGeometry(1.2, 0.9, 1.5).translate(0, 0.28, 0), lambert(), nb); for (let i = 0; i < nb; i++) bots.setColorAt(i, new THREE.Color(i % 2 ? '#ff9f43' : '#3fc6c0')); scene.add(bots);
    anim.push(t => { for (let i = 0; i < nb; i++) { const p = robots[i % robots.length], [q, a] = p.at(((t * 3 + i * 37) % p.total)); bots.setMatrixAt(i, M(q.x, q.y, q.z, -a)); } bots.instanceMatrix.needsUpdate = true; });
    // B2：データセンター（中央の街区の下）
    const [b0, b1] = lay.b2?.y || [-14, -6], hx0 = 50, hx1 = 82, hz0 = 40, hz1 = Z - 0.5;
    op.box(hx0, b0 + 0.6, hz0, hx1, b0 + 1, hz1, '#dfe5ea'); gl.box(hx0, b0 + 1, hz0, hx1, b1 - 0.6, hz1, '#d8f0ff');
    for (let x = hx0 + 2; x < hx1 - 1; x += 3) for (let z = hz0 + 3; z < hz1 - 3; z += 6) { op.box(x - 0.5, b0 + 1, z - 2, x + 0.5, b0 + 4.2, z + 2, '#2a3444'); em.box(x + 0.5, b0 + 1.6, z - 1.6, x + 0.53, b0 + 3.8, z + 1.6, x % 2 ? '#3fe0a0' : '#3fd4f0'); }
    // 最深部：情報コアの根（光の柱と根の枝、底の結晶）
    const [cx, cz] = L.ground.plaza.core, d0 = lay.deep?.y[0] ?? -30, root = [];
    beam3(em, V(cx, d0 + 2, cz - 0.5), V(cx, 0, cz - 0.5), 2.2, '#5fd8ff');
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2, top = V(cx, d0 + 9 + (i % 3) * 3, cz - 0.5), end = V(cx + Math.cos(a) * (10 + i), d0 + 3 + (i % 2) * 2, cz - 0.5 - Math.abs(Math.sin(a)) * 8); beam3(em, top, end, 0.8, '#8fe4ff'); root.push(end); }
    em.add(new THREE.OctahedronGeometry(3), '#bff3ff', M(cx, d0 + 2.5, cz - 0.5, 0, 1, 1.4, 1));
    // 光の粒：根から B2・B1 の通路を通り、昇降口から棟へ上がる（1 粒 ＝ イベント 1 件の想定）
    const paths = lifts.map(l => polyline([V(cx, d0 + 3, cz - 1.2), V(cx, b0 + 2.5, cz - 1.2), V(cx, dep, cz - 1.2), V(cx, dep, 45), V(l.at[0], dep, 45), V(l.at[0], dep, l.at[1]), V(l.at[0], 4, l.at[1])], false))
      .concat(root.map(e => polyline([e, V(cx, d0 + 10, cz - 0.5), V(cx, 20, cz - 0.5)], false)));
    const np = 320, parts = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.75), new THREE.MeshBasicMaterial(), np), speed = Array.from({ length: np }, () => 6 + R() * 6);
    for (let i = 0; i < np; i++) parts.setColorAt(i, new THREE.Color(i % 4 ? '#7fe9ff' : '#ffe08a')); scene.add(parts);
    anim.push(t => { for (let i = 0; i < np; i++) { const p = paths[i % paths.length], [q] = p.at((t * speed[i] + i * 13.7) % p.total); parts.setMatrixAt(i, M(q.x, q.y, q.z)); } parts.instanceMatrix.needsUpdate = true; });
  }

  for (const [b, m] of [[op, lambert()], [em, basic()], [gl, glassMat()]]) { const mesh = b.mesh(m); if (mesh) scene.add(mesh); }
  const winMesh = win.mesh(winDay); if (winMesh) scene.add(winMesh);
  return { update: t => anim.forEach(f => f(t)), setNight(on) { if (winMesh) winMesh.material = on ? winNight : winDay; } };
}
