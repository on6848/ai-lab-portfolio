// 非公開：AI 研究都市の構想図の見せ場（情報コア・光のリング・モニュメント・大画面ほか）。layout-renewal.json の showpieces と ring から組む
import * as THREE from 'three';
import { Batch, M, lambert, basic, glassMat, rng } from './campus.js';

// state：'day1' は初日の物だけ、'future' は近い将来・将来の物も建てた状態
export function buildShowpieces(L, scene, C, state = 'day1') {
  const op = new Batch(), em = new Batch(), gl = new Batch(), anim = [], B = id => C.buildings.find(q => q.id === id);
  const room = (b, id) => b.b.rooms.find(r => r.id === id);
  const center = (b, r) => [b.b.origin[0] + r.x + r.w / 2, b.b.origin[1] + r.z + r.d / 2, b.b.floors.find(f => f.id === r.floor).elev];
  let coreMat, coreMat2, glow, ringGlow;

  for (const s of L.showpieces) {
    if (s.status && s.status !== 'day1' && state !== 'future') continue;
    if (s.kind === 'info_core') {          // 情報コア：台座、光の柱、回る多面の環、頂部の結晶、周りを回る小片
      const [x, z] = s.at, h = s.h, r = s.r, g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
      op.add(new THREE.CylinderGeometry(r, r + 0.8, 0.7, 12), '#ffffff', M(x, 0.35, z));
      em.add(new THREE.CylinderGeometry(0.4, 0.4, h - 2, 8), '#5fd8ff', M(x, h / 2, z));
      coreMat = new THREE.MeshLambertMaterial({ color: '#6cc4ff', emissive: '#1f8fff', emissiveIntensity: 0.7, flatShading: true });
      coreMat2 = new THREE.MeshLambertMaterial({ color: '#7ff2ff', emissive: '#14c8e6', emissiveIntensity: 0.7, flatShading: true });
      for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(new THREE.TorusGeometry(r * (1.2 - i * 0.13), 0.55, 3, 14).rotateX(Math.PI / 2), i % 2 ? coreMat2 : coreMat);
        m.position.y = 2 + i * (h - 5) / 5; m.rotation.x = (i % 2 ? 0.12 : -0.12); g.add(m); anim.push(t => { m.rotation.y = t * (i % 2 ? -0.5 : 0.4) * (1 + i * 0.1); }); }
      const top = new THREE.Mesh(new THREE.OctahedronGeometry(1.6), coreMat2); top.position.y = h + 0.6; top.scale.y = 1.5; g.add(top); anim.push(t => { top.rotation.y = t * 0.8; });
      const n = 40, R = rng(9), bits = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.28), new THREE.MeshBasicMaterial({ color: '#7fe3ff' }), n), seeds = Array.from({ length: n }, () => [R() * 6.3, 2 + R() * (h - 2), r + 1 + R() * 4, 0.2 + R() * 0.4]);
      g.add(bits); anim.push(t => { seeds.forEach(([a, y, rr, v], i) => bits.setMatrixAt(i, M(Math.cos(a + t * v) * rr, y + Math.sin(t + i) * 0.4, Math.sin(a + t * v) * rr))); bits.instanceMatrix.needsUpdate = true; });
      glow = new THREE.Mesh(new THREE.CircleGeometry(r * 3, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#56d2ff', transparent: true, opacity: 0.18, depthWrite: false })); glow.position.set(x, 0.12, z); scene.add(glow);
    }
    else if (s.kind === 'glowing_ring') {   // 光の空中リング：白い床、外側の光の帯、ガラスの手すり、柱、ガラスのエレベーター
      const { center: [x, z], r, w, elev: y, lifts } = L.ring, r0 = r - w / 2, r1 = r + w / 2;
      op.add(new THREE.LatheGeometry([new THREE.Vector2(r0, 0), new THREE.Vector2(r1, 0), new THREE.Vector2(r1, 0.45), new THREE.Vector2(r0, 0.45), new THREE.Vector2(r0, 0)], 56), '#ffffff', M(x, y - 0.45, z));
      em.add(new THREE.CylinderGeometry(r1 + 0.03, r1 + 0.03, 0.4, 56, 1, true), '#ffcc3d', M(x, y - 0.22, z));
      em.add(new THREE.CylinderGeometry(r0 - 0.03, r0 - 0.03, 0.22, 56, 1, true), '#ffd25e', M(x, y - 0.3, z));
      for (const rr of [r0 + 0.1, r1 - 0.1]) gl.add(new THREE.CylinderGeometry(rr, rr, 1.1, 56, 1, true), '#d4f1fb', M(x, y + 0.55, z));
      for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * Math.PI * 2; op.add(new THREE.CylinderGeometry(0.22, 0.22, y - 0.45, 6), '#ffffff', M(x + Math.cos(a) * r, (y - 0.45) / 2, z + Math.sin(a) * r)); }
      for (const [lx, lz] of lifts) { gl.add(new THREE.CylinderGeometry(1.1, 1.1, y + 1.4, 12), '#bfe8f7', M(lx, (y + 1.4) / 2, lz)); op.add(new THREE.CylinderGeometry(1.25, 1.25, 0.3, 12), '#ffffff', M(lx, y + 1.5, lz)); em.add(new THREE.CylinderGeometry(1.27, 1.27, 0.1, 12), '#ffd25e', M(lx, y + 1.3, lz)); }
      ringGlow = new THREE.Mesh(new THREE.RingGeometry(r0 - 0.6, r1 + 0.6, 56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffd25e', transparent: true, opacity: 0.35, depthWrite: false })); ringGlow.position.set(x, 0.11, z); scene.add(ringGlow);
    }
    else if (s.kind === 'mobius_strip') {   // メビウスの輪：低い多角形の帯を立てて回す。色は帯に沿って変える
      const n = 40, R = s.h * 0.36, wd = 1.6, pos = [], col = [], c = new THREE.Color(), pt = (u, v) => new THREE.Vector3((R + v * Math.cos(u / 2)) * Math.cos(u), (R + v * Math.cos(u / 2)) * Math.sin(u), v * Math.sin(u / 2));
      for (let i = 0; i < n; i++) { const u0 = i / n * Math.PI * 2, u1 = (i + 1) / n * Math.PI * 2, q = [pt(u0, -wd / 2), pt(u1, -wd / 2), pt(u1, wd / 2), pt(u0, wd / 2)];
        c.setHSL(i / n, 0.75, 0.62); for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(q[k].x, q[k].y, q[k].z); col.push(c.r, c.g, c.b); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
      const m = new THREE.Mesh(g, lambert({ side: THREE.DoubleSide })); m.position.set(s.at[0], s.h * 0.5 + 0.6, s.at[1]); scene.add(m); anim.push(t => { m.rotation.y = t * 0.3; });
      op.add(new THREE.CylinderGeometry(1.4, 1.7, 0.6, 8), '#ffffff', M(s.at[0], 0.3, s.at[1])); op.box(s.at[0] - 0.15, 0.6, s.at[1] - 0.15, s.at[0] + 0.15, s.h * 0.5 + 0.6 - R + 0.4, s.at[1] + 0.15, '#dfe5ea');
    }
    else if (s.kind === 'floating_cube') {   // 浮遊する立方体：面を細かく分けて淡い色を変える（ボロノイ風）
      const g = new THREE.BoxGeometry(s.size, s.size, s.size, 3, 3, 3).toNonIndexed(), n = g.attributes.position.count, col = new Float32Array(n * 3), R = rng(17), c = new THREE.Color(), pal = ['#bfe9ff', '#d9ccff', '#ffffff', '#c9f5e6', '#ffe1c8', '#9fdcff'];
      for (let i = 0; i < n; i += 6) { c.set(pal[Math.floor(R() * pal.length)]); for (let k = i; k < i + 6; k++) col.set([c.r, c.g, c.b], k * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const m = new THREE.Mesh(g, lambert({ emissive: '#3a6fa0', emissiveIntensity: 0.25 })); m.position.set(s.at[0], s.y, s.at[1]); scene.add(m);
      const sh = new THREE.Mesh(new THREE.CircleGeometry(s.size * 0.6, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#9fb4c8', transparent: true, opacity: 0.25, depthWrite: false })); sh.position.set(s.at[0], 0.1, s.at[1]); scene.add(sh);
      anim.push(t => { m.rotation.set(t * 0.2, t * 0.3, 0.6); m.position.y = s.y + Math.sin(t * 0.8) * 0.5; });
    }
    else if (s.kind === 'sky_pool') {   // 空中透明プール：連絡橋の上の透明な水槽
      const br = L.bridges.find(b => b.id === s.bridge), [[ax, az], [bx, bz]] = br.path, w = br.w + 0.6;
      gl.beam(ax, az + (bz - az) * 0.15, bx, az + (bz - az) * 0.85, 4.1, 5.6, w, '#5fd0f5'); em.beam(ax, az + (bz - az) * 0.15, bx, az + (bz - az) * 0.85, 5.5, 5.55, w - 0.3, '#8fe4ff');
    }
    else if (s.kind === 'underground_ring') {   // 円形の地下実験装置：深さ y の光の環
      const m = new THREE.Mesh(new THREE.TorusGeometry(s.r, 1.4, 4, 64).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#b58cff' })); m.position.set(s.at[0], s.y, s.at[1]); scene.add(m);
      gl.add(new THREE.TorusGeometry(s.r, 2.6, 6, 64).rotateX(Math.PI / 2), '#d9c8ff', M(s.at[0], s.y, s.at[1]));
    }
    else if (s.kind === 'geometric_monument') {   // 幾何学のモニュメント：多面体を積んで回す
      const p = new Batch(), h = s.h;
      p.add(new THREE.CylinderGeometry(1.8, 2, 0.5, 8), '#ffffff', M(0, 0.25, 0));
      p.add(new THREE.OctahedronGeometry(1.6), '#ff8f7e', M(0, 0.5 + h * 0.3, 0, 0, 1, 1.4, 1));
      p.add(new THREE.BoxGeometry(1.7, 1.7, 1.7).rotateX(0.62).rotateZ(0.78), '#ffd166', M(0, h * 0.68, 0));
      p.add(new THREE.IcosahedronGeometry(0.95), '#3fc6c0', M(0, h * 0.93, 0));
      p.add(new THREE.TorusGeometry(2.4, 0.13, 3, 18), '#b892ff', M(0, h * 0.55, 0));
      const m = p.mesh(lambert()); m.position.set(s.at[0], 0, s.at[1]); scene.add(m); anim.push(t => { m.rotation.y = t * 0.3; });
    }
    else if (s.kind === 'giant_screen') {  // 管制塔の大画面：棟の南面（y0 の高さの階の外壁）に暗い面と光る棒グラフ
      const b = B(s.building), F = b.b.floors.find(f => s.y0 >= f.elev && s.y0 < f.elev + 4) || b.b.floors[0], bb = b.floors.find(f => f.id === F.id).bb, z = b.b.origin[1] + bb[3] + 0.35;
      op.box(s.x0 - 0.3, s.y0 - 0.3, z - 0.3, s.x1 + 0.3, s.y1 + 0.3, z + 0.2, '#ffffff'); op.box(s.x0, s.y0, z + 0.2, s.x1, s.y1, z + 0.3, '#121c29');
      em.box(s.x0 + 0.6, s.y1 - 1.1, z + 0.3, s.x0 + 5, s.y1 - 0.7, z + 0.34, '#7fe3ff');
      const n = 9, bw = (s.x1 - s.x0 - 1.2) / n, bars = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.05).translate(0, 0.5, 0), new THREE.MeshBasicMaterial(), n), cols = ['#3fd4f0', '#ffd166', '#ff8f7e', '#7ee081'];
      for (let i = 0; i < n; i++) bars.setColorAt(i, new THREE.Color(cols[i % 4])); scene.add(bars);
      anim.push(t => { for (let i = 0; i < n; i++) bars.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(s.x0 + 0.6 + bw * (i + 0.5), s.y0 + 0.6, z + 0.33), new THREE.Quaternion(), new THREE.Vector3(bw * 0.62, (s.y1 - s.y0 - 2.4) * (0.35 + 0.6 * Math.abs(Math.sin(i * 1.7 + t * 0.6))), 1))); bars.instanceMatrix.needsUpdate = true; });
    }
    else if (s.kind === 'giant_pendulum') {  // 大振り子：部屋の中心から吊る
      const b = B(s.building), [x, z, e] = center(b, room(b, s.room)), g = new THREE.Group(), top = e + s.len + 1; g.position.set(x, top, z); scene.add(g);
      const p = new Batch(); p.box(-0.04, -s.len, -0.04, 0.04, 0, 0.04, '#9aa5b1'); p.add(new THREE.SphereGeometry(0.7, 10, 6), '#d4a537', M(0, -s.len, 0));
      g.add(p.mesh(lambert())); anim.push(t => { g.rotation.z = Math.sin(t * 0.8) * 0.18; g.rotation.y = t * 0.05; });
    }
    else if (s.kind === 'sky_capsule') {     // 空中カプセル：管制塔のデッキから図書館の屋上へ張った索道（path は [x, z, y]）
      const [a, c] = s.path.map(([x, z, y]) => new THREE.Vector3(x, y, z));
      const lineMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, a.distanceTo(c), 4).rotateZ(Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#7c8896' }));
      lineMesh.position.copy(a).add(c).multiplyScalar(0.5); lineMesh.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), c.clone().sub(a).normalize()); scene.add(lineMesh);
      for (const p of [a, c]) op.add(new THREE.CylinderGeometry(0.25, 0.25, 3, 6), '#ffffff', M(p.x, p.y - 1.5, p.z));
      const p = new Batch(); p.box(-0.05, -1.4, -0.05, 0.05, 0, 0.05, '#7c8896'); p.add(new THREE.SphereGeometry(1.2, 12, 8), '#ffffff', M(0, -2.3, 0, 0, 1.5, 1, 1));
      p.add(new THREE.CylinderGeometry(1.22, 1.22, 0.55, 14, 1, true).rotateZ(Math.PI / 2), '#3fd4f0', M(0, -2.2, 0, 0, 1.5, 1, 1));
      const pod = p.mesh(lambert()); scene.add(pod); const dir = Math.atan2(c.z - a.z, c.x - a.x);
      anim.push(t => { const u = (Math.sin(t * 0.15) + 1) / 2; pod.position.lerpVectors(a, c, 0.08 + u * 0.84); pod.rotation.y = -dir; });
    }
    else if (s.kind === 'quantum_computer') {   // 量子計算機：金色の吊り下げ型冷却装置
      const b = B(s.building), [x, z, e] = center(b, room(b, s.room)), p = new Batch(); let y = e + 3.7;
      p.box(-0.08, 0, -0.08, 0.08, 0.35, 0.08, '#e2b54a');
      [1.6, 1.3, 1.05, 0.8, 0.55].forEach((r, i) => { const yy = -0.35 - i * 0.55; p.add(new THREE.CylinderGeometry(r, r, 0.12, 14), '#e8bd4f', M(0, yy, 0));
        if (i < 4) for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2, rr = r * 0.6; p.box(Math.cos(a) * rr - 0.04, yy - 0.55, Math.sin(a) * rr - 0.04, Math.cos(a) * rr + 0.04, yy, Math.sin(a) * rr + 0.04, '#f4d27a'); } });
      p.add(new THREE.CylinderGeometry(0.25, 0.1, 0.5, 8), '#f4d27a', M(0, -3.1, 0));
      const m = p.mesh(lambert({ emissive: '#4a3100', emissiveIntensity: 0.6 })); m.position.set(x, y, z); scene.add(m); anim.push(t => { m.rotation.y = t * 0.25; });
      op.add(new THREE.CylinderGeometry(2, 2.2, 0.3, 14), '#ffffff', M(x, e + 0.55, z));
    }
    else if (s.kind === 'robot_arm') {   // 大型アーム：橙色の 3 関節
      const b = B(s.building), [x, z, e] = center(b, room(b, s.room)), base = new THREE.Group(); base.position.set(x, e + 0.4, z); scene.add(base);
      const mat = lambert(), part = (fn) => { const p = new Batch(); fn(p); return p.mesh(mat); };
      base.add(part(p => { p.add(new THREE.CylinderGeometry(1.1, 1.3, 0.5, 12), '#3a4552', M(0, 0.25, 0)); p.add(new THREE.CylinderGeometry(0.7, 0.8, 0.8, 10), '#ff7a1a', M(0, 0.9, 0)); }));
      const sh = new THREE.Group(); sh.position.y = 1.3; base.add(sh);
      sh.add(part(p => { p.box(-0.3, 0, -0.3, 0.3, 2.3, 0.3, '#ff7a1a'); p.add(new THREE.SphereGeometry(0.42, 8, 6), '#3a4552', M(0, 0, 0)); }));
      const el = new THREE.Group(); el.position.y = 2.3; sh.add(el);
      el.add(part(p => { p.box(-0.22, 0, -0.22, 0.22, 1.9, 0.22, '#ff8f3a'); p.add(new THREE.SphereGeometry(0.34, 8, 6), '#3a4552', M(0, 0, 0)); p.box(-0.35, 1.9, -0.12, 0.35, 2.3, 0.12, '#3a4552'); }));
      anim.push(t => { base.rotation.y = t * 0.4; sh.rotation.z = 0.45 + Math.sin(t * 0.7) * 0.2; el.rotation.z = 1.5 + Math.sin(t * 0.9) * 0.3; });
    }
    else if (s.kind === 'suspended_planets') {   // 吊るされた惑星：ミュージアムの天井から
      const b = B(s.building), r = room(b, s.room), [x, z, e] = center(b, r), n = s.n || 7, R = rng(4), cols = ['#ffb36b', '#ff8f7e', '#6ccaf2', '#7ee081', '#ffd166', '#b892ff', '#e8eef5'];
      const pl = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ flatShading: true }), n); scene.add(pl);
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, rr = Math.min(r.w, r.d) * 0.3, s2 = 0.35 + R() * 0.75, px = x + Math.cos(a) * rr, pz = z + Math.sin(a) * rr, py = e + 2.4 + R() * 1.2;
        pl.setMatrixAt(i, M(px, py, pz, 0, s2)); pl.setColorAt(i, new THREE.Color(cols[i % cols.length])); op.box(px - 0.02, py, pz - 0.02, px + 0.02, e + 4.5, pz + 0.02, '#c8d0d8'); }
      op.add(new THREE.SphereGeometry(1.3, 12, 8), '#ffcf5a', M(x, e + 3, z));
      op.add(new THREE.TorusGeometry(1.9, 0.08, 3, 24).rotateX(1.2), '#ffe7a8', M(x, e + 3, z));
    }
    else if (s.kind === 'kinetic_art') {   // キネティックアート：ねじれて重なる薄い羽根が回る
      const b = B(s.building), [x, z, e] = center(b, room(b, s.room)), p = new Batch();
      for (let i = 0; i < 9; i++) p.add(new THREE.BoxGeometry(2.6, 0.06, 0.35), i % 3 ? '#e8eef5' : '#3fd4f0', M(0, e + 0.9 + i * 0.32, 0, i * 0.35));
      const m = p.mesh(lambert()); m.position.set(x, 0, z); scene.add(m); anim.push(t => { m.rotation.y = t * 0.6; });
    }
    else if (s.kind === 'slide') {   // 階をまたぐ滑り台：棟の東側を巻いて下りる筒
      const b = B(s.building), [ox, oz] = b.b.origin, f0 = b.b.floors.find(f => f.id === s.from).elev, f1 = b.b.floors.find(f => f.id === s.to).elev, bb = b.floors[0].bb;
      const cx = ox + bb[2] + 1.3, cz = oz + (bb[1] + bb[3]) / 2, pts = [];
      for (let i = 0; i <= 60; i++) { const u = i / 60, a = u * Math.PI * 4; pts.push(new THREE.Vector3(cx + Math.cos(a) * 1.3, f0 + 1.2 - u * (f0 - f1 + 0.6), cz + Math.sin(a) * 2.2)); }
      op.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.45, 6), '#ff8a4c');
    }
    else if (s.kind === 'rooftop_track') {   // 屋上ランニングコース：角の丸い周回路と芝
      const b = B(s.building), r = room(b, s.room), e = b.b.floors.find(f => f.id === r.floor).elev, [ox, oz] = b.b.origin;
      const stad = (w, d) => { const sh = new THREE.Shape(), rr = d / 2; sh.absarc(w / 2 - rr, 0, rr, -Math.PI / 2, Math.PI / 2); sh.absarc(-w / 2 + rr, 0, rr, Math.PI / 2, Math.PI * 1.5); return sh; };
      const outer = stad(r.w - 0.6, r.d - 0.6), inner = stad(r.w - 3.6, r.d - 3.6); outer.holes.push(inner);
      const at = M(ox + r.x + r.w / 2, e + 0.12, oz + r.z + r.d / 2);
      op.add(new THREE.ShapeGeometry(outer, 10).rotateX(-Math.PI / 2), '#ec6a50', at.clone());
      op.add(new THREE.ShapeGeometry(inner, 10).rotateX(-Math.PI / 2), '#8fd06c', M(ox + r.x + r.w / 2, e + 0.13, oz + r.z + r.d / 2));
      const mid = stad(r.w - 2.1, r.d - 2.1); mid.holes.push(stad(r.w - 2.3, r.d - 2.3)); op.add(new THREE.ShapeGeometry(mid, 10).rotateX(-Math.PI / 2), '#ffffff', M(ox + r.x + r.w / 2, e + 0.14, oz + r.z + r.d / 2));
    }
  }
  for (const [b, m] of [[op, lambert()], [em, basic()], [gl, glassMat()]]) { const mesh = b.mesh(m); if (mesh) scene.add(mesh); }

  // データセンターのラックの点滅（ガラスの箱の中）
  const dc = C.buildings.find(q => /ラック/.test(q.b.style));
  if (dc) { const r = dc.b.rooms.find(q => q.func === dc.b.func) || dc.b.rooms[0], [ox, oz] = dc.b.origin, rk = new Batch(), leds = [];
    for (let x = r.x + 1.5; x < r.x + r.w - 1; x += 2.2) for (let z = r.z + 1.5; z < r.z + r.d - 1.5; z += 3) { rk.box(ox + x - 0.4, 0.4, oz + z - 1, ox + x + 0.4, 2.6, oz + z + 1, '#2a3444'); for (let k = 0; k < 6; k++) leds.push([ox + x + 0.42, 0.8 + (k % 3) * 0.6, oz + z - 0.6 + Math.floor(k / 3) * 1.2]); }
    scene.add(rk.mesh(lambert()));
    const led = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.12, 0.5), new THREE.MeshBasicMaterial(), leds.length); leds.forEach((p, i) => led.setMatrixAt(i, M(...p))); scene.add(led);
    let last = -1; anim.push(t => { const q = Math.floor(t * 3); if (q === last) return; last = q; const R = rng(q + 1); leds.forEach((_, i) => led.setColorAt(i, new THREE.Color(R() < 0.7 ? (i % 3 ? '#3fe0a0' : '#3fd4f0') : '#14324a'))); led.instanceColor.needsUpdate = true; }); }

  return {
    update: t => anim.forEach(f => f(t)),
    setNight(on) { for (const m of [coreMat, coreMat2]) if (m) m.emissiveIntensity = on ? 1.4 : 0.7; if (glow) glow.material.opacity = on ? 0.4 : 0.18; if (ringGlow) ringGlow.material.opacity = on ? 0.55 : 0.35; },
  };
}
