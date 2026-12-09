// D 案：C 案の水辺都市を土台に、B 案の立体感（段々の丘・掘り下げた広場・浮かぶ球と輪）と A 案の半リングを統合した研究都市（非公開の構想図）
// 1 単位 = 1 m、x 東・z 南・y 上。骨格は d/site.js、色は d/palette.js、共通の道具は d/kit.js。区域の細部は d/<区域>.js
// URL：?plan=d &view=<site.js の VIEWS の名前> &time=night &parts=research,plaza（区域を絞って作る。担当の確認用）
import * as THREE from 'three';
import { Batch, lambert, M } from '../renewal/campus.js';
import { makeKit } from './d/kit.js';
import * as S from './d/site.js';
import { MAT, LEAF, BLOSSOM, WATER as WC, K as KL, ZONE_LIGHT, NIGHT } from './d/palette.js';
import { HQ_NEW } from './d/hq-radius.js'; const HQ_R1 = HQ_NEW.r1;   // 本館の外周の半径（A 案 83.5 m。屋内の範囲の判定に使う）
import { buildMonorail } from './d/monorail.js';   // モノレール（通過の線区・駅・車両。代表の指示 2026-12-08）
import { texturize, MT } from './d/interior/textures.js';   // 材質の明暗の模様（木のデッキ・芝・石畳。表は d/materials.json の city）
import { loadPlan, mountSite } from './d/interior/lights-scene.js';   // 照明計画の屋外・住宅・商店・水辺の器具（照明デザイナー。LIGHT:f10 LIGHT:f11 LIGHT:m9）

const PARTS = ['hq', 'research', 'datacenter', 'canal-shops', 'housing', 'plaza', 'waterfront'];

export async function build(scene, { night, phone, cam, renderer }) {
  const q = new URLSearchParams(location.search), view = q.get('view') || 'labs';   // view が無いときは研究棟の内部を見せる（全景は view=city）
  const only = (q.get('parts') ? q.get('parts').split(',') : PARTS).filter(n => PARTS.includes(n));
  const K = makeKit({ night, view, phone }), { G, R, GC, L } = K, { Q, WL, SITE, WATER, PLAZA } = S;
  const circ = (x, z, r, n = 48) => S.ellipse(x, z, r, r, n);

  // ================= 地形：敷地の台・岸の石段・水辺の遊歩道・水底
  K.slab(G, SITE, [WATER, circ(PLAZA.x, PLAZA.z, PLAZA.R)], -4, Q, '#f1ede5');
  K.slab(G, S.offset(SITE, 0.6), [S.offset(SITE, -0.2)], -4.2, -0.8, '#d5dadf');                 // 模型の台の側面の帯
  K.slab(G, WATER, [S.offset(WATER, -1.3)], -4, 1.05, MAT.stone);                                // 岸の段 1
  K.slab(G, S.offset(WATER, -1.3), [S.offset(WATER, -2.6)], -4, 0.55, MAT.concrete);              // 岸の段 2
  K.slab(G, S.offset(WATER, S.PROMENADE_W), [WATER], Q, Q + 0.05, MAT.paving);                    // 水辺の遊歩道（幅 5 m）
  K.slab(G, S.offset(WATER, 0.5), [WATER], Q + 0.05, Q + 0.09, MAT.pavingDark);                  // 水際の縁石
  for (const [d, y, c] of [[2.4, 1.05, MAT.stone], [1.2, 0.55, MAT.concrete]]) K.slab(G, S.offset(S.GROVE, d), [], -4, y, c);
  K.slab(G, S.GROVE, [], -4, Q, MAT.paving);
  const floor = new Batch();
  K.flat(floor, S.offset(WATER, -2.6), [S.offset(WATER, -6)], -0.5, WC.shallow);
  K.flat(floor, S.offset(WATER, -6), [], -2.4, WC.mid);
  K.flat(floor, S.ellipse(28, 60, 44, 20, 32, 0.08, 0.12, 4), [], -2.35, WC.deep);
  K.flat(floor, S.ellipse(116, -78, 18, 15, 24), [], -2.35, WC.deep);

  // 段々の丘の段（擁壁と芝）。家・階段・坂道は housing の担当
  S.TERR.forEach((e, i) => {
    const out = S.ellipse(e.cx, e.cz, e.rx, e.rz, 44, 0.12, 0.05, 3 + i);
    K.slab(G, out, [], Q, e.y, MAT.concrete);
    K.flat(G, S.ellipse(e.cx, e.cz, e.rx - 1.6, e.rz - 1.6, 44, 0.12, 0.05, 3 + i), [], e.y + 0.03, i % 2 ? MAT.lawn : MAT.meadow);
  });

  // ================= 区域の部品
  for (const name of only) {
    const mod = await import(`./d/${name}.js`).catch(e => { console.warn('D 案：' + name + ' を読めない', e.message); return null; });
    K.zone = name; if (mod?.build) await mod.build(K);
  }
  K.zone = 'site';
  const HX = only.includes('hq') && !K.near(1e6, 1e6) ? await import('./d/hq-exterior.js') : null;   // 本館は外観だけ。押すと本館の内部（?plan=di）へ移る（代表の指示 2026-12-08）
  HX?.link({ scene, cam, renderer, K });

  // ================= 増築用地：地上は白い縁石で囲んだ芝の予定地と案内板、屋上は白い枠の線
  for (const pl of S.PLOTS) {
    const c = Math.cos(pl.ry), s = Math.sin(pl.ry), corner = (u, v) => [pl.x + c * u + s * v, pl.z - s * u + c * v];
    const rect = (w, d) => [corner(-w / 2, -d / 2), corner(w / 2, -d / 2), corner(w / 2, d / 2), corner(-w / 2, d / 2)];
    if (pl.level === 'ground') { K.slab(G, rect(pl.w, pl.d), [rect(pl.w - 0.6, pl.d - 0.6)], pl.y, pl.y + 0.18, MAT.white); K.flat(G, rect(pl.w - 0.6, pl.d - 0.6), [], pl.y + 0.06, MAT.meadow); const [bx, bz] = corner(-pl.w / 2 + 1, pl.d / 2 + 0.4); K.box(G, bx, bz, 1.2, 0.08, pl.y + 0.5, pl.y + 1.3, pl.ry, MAT.white); }
    else K.slab(G, rect(pl.w, pl.d), [rect(pl.w - 0.5, pl.d - 0.5)], pl.y + 0.02, pl.y + 0.06, MAT.white);   /* 本館は切り取らない（外観だけ。2026-12-08）ので、屋上の枠は常に描く */   // 屋上は床に描いた白い線（歩く人の障害にしない）
  }

  // ================= 水上バスの浮き桟橋
  for (const [x, z] of S.PIERS) {
    K.box(G, x, z, 10, 3.2, 0.3, 0.75, 0, MAT.plank); K.box(G, x, z, 3, 2.4, 0.75, 3.2, 0, MAT.white);
    K.box(G, x, z, 3.6, 3, 3.2, 3.45, 0, MAT.white); K.box(GC, x, z, 2.8, 2.2, 0.8, 3.1, 0, MAT.glassPale);
    K.prop('bollard', x - 4.4, 0.75, z - 1.2); K.prop('bollard', x + 4.4, 0.75, z - 1.2);
    K.box(L, x, z, 3.2, 2.6, 3.1, 3.18, 0, ZONE_LIGHT.street); K.pool(x, 0.75, z, 5, KL.k3500, 0.45);
  }

  // ================= 水辺の遊歩道の街灯：水際から 4.3 m の線に 12〜22 m の不規則な間隔。光のたまりの大きさ・強さ・色温度を灯ごとに変える
  {
    const segD = (x, z, a, b) => { if (Math.abs(a[1] - Q) > 1 && Math.abs(b[1] - Q) > 1) return 1e9; const dx = b[0] - a[0], dz = b[2] - a[2], L = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / L)); return Math.hypot(x - a[0] - t * dx, z - a[2] - t * dz); };
    const line = S.offset(WATER, 4.3); let d = 0, gap = 16; const warm = [KL.k2700, KL.k3000, KL.k3500];
    for (let i = 0; i < line.length; i++) {
      const [x, z] = line[i], [px, pz] = line[(i - 1 + line.length) % line.length]; d += Math.hypot(x - px, z - pz);
      if (d < gap) continue; d = 0; gap = 12 + K.rand() * 10;
      if (!S.inside(SITE, x, z) || S.inside(WATER, x, z) || Math.hypot(x - PLAZA.x, z - PLAZA.z) < PLAZA.R + 2) continue;
      if (S.PIERS.some(([a, b]) => Math.hypot(x - a, z - b) < 7) || Math.hypot(x - S.STATION.x, z - S.STATION.z) < 16) continue;
      if (K.paths.some(q => q.pts.some((p, j) => j && segD(x, z, q.pts[j - 1], p) < 1.3))) continue;   // 区域の道（地上の高さ）から 1.3 m 以内には立てない
      const y = S.groundY(x, z) ?? Q, u = K.rand();
      K.prop('lamp', x, y, z, 0, { light: { r: 2.6 + u * 2.6, k: 0.12 + u * 0.2, col: warm[Math.floor(K.rand() * 3)] } });
    }
  }
  // 水上バスの乗り場へ下りる階段（遊歩道の高さ Q から桟橋の床 0.75 m へ）
  for (const [x, z] of S.PIERS) {
    // 階段の下の端は、桟橋の床の上で待合いの箱（中心の 3×2.4 m）を避けた東西の端（中心から ±3.4 m）に置く
    let best = null; for (const sx of [-3.4, 3.4]) { let m = null; for (let k = 0; k < 24; k++) { const a = k / 24 * S.TAU; if (Math.cos(a) * Math.sign(sx) < -0.2) continue; for (let r = 2.5; r < 14; r += 0.5) { const tx = x + sx + Math.cos(a) * r, tz = z + 0.6 + Math.sin(a) * r; if (!S.inside(WATER, tx, tz)) { if (!m || r < m.r) m = { r, a, sx }; break; } } }
      if (m && (!best || m.r > best.r)) best = m; }   // 岸壁から遠い側の端を選ぶ（近い側は階段の下の端が岸壁に当たる）
    if (!best) continue;
    const ux = Math.cos(best.a), uz = Math.sin(best.a), a0 = [x + best.sx, 0.75, z + 0.6], a1 = [x + best.sx + ux * (best.r + 2.2), Q, z + 0.6 + uz * (best.r + 2.2)];   // 係船柱（z - 1.2）の反対側
    // 階段は桟橋の端から 2.6 m で遊歩道の高さ Q まで上げ、その先は岸まで同じ高さの板の橋（岸壁の手前で低いまま当たらないように）
    const am = [a0[0] + ux * 2.6, Q, a0[2] + uz * 2.6], bl = Math.hypot(a1[0] - am[0], a1[2] - am[2]);
    K.stairs(G, a0, am, 2.2, MAT.plank, 0.22);
    K.box(G, (am[0] + a1[0]) / 2, (am[2] + a1[2]) / 2, bl, 2.2, Q - 0.25, Q, Math.atan2(-uz, ux), MAT.plank);
    K.path([a0, am], 'stairs'); K.path([am, a1], 'bridge');
  }

  // ================= モノレール：別の都市から来て研究所前駅と丘の町駅を通り、別の都市へ出る線区。軌道・橋脚・駅・車両は d/monorail.js
  const MONO = buildMonorail(K, scene, { night, S });

  // ================= 水上の乗り物：小舟（西の運河）と水上バス（湖と運河を結ぶ）
  const boatG = new Batch();
  boatG.add(new THREE.CapsuleGeometry(0.9, 3, 2, 8).rotateZ(Math.PI / 2).scale(1, 0.42, 1), MAT.white); boatG.add(new THREE.BoxGeometry(3.4, 0.12, 1.3), MAT.plank, M(0, 0.38, 0));
  boatG.add(new THREE.CylinderGeometry(0.03, 0.03, 1.2, 4), MAT.metal, M(0.6, 0.9, 0)); boatG.add(new THREE.ConeGeometry(0.8, 0.35, 8), '#e8d9bf', M(0.6, 1.5, 0));
  const busG = new Batch();
  busG.add(new THREE.CapsuleGeometry(1.6, 9, 2, 10).rotateZ(Math.PI / 2).scale(1, 0.45, 1), MAT.white); busG.add(new THREE.BoxGeometry(7, 1.6, 2.6), MAT.glassPale, M(-0.6, 1.3, 0)); busG.add(new THREE.BoxGeometry(7.6, 0.18, 3.0), MAT.white, M(-0.6, 2.2, 0)); busG.add(new THREE.BoxGeometry(8.6, 0.1, 3.2), MAT.plank, M(0, 0.55, 0));
  const boats = new THREE.InstancedMesh(boatG.mesh(null).geometry, lambert(), 6), buses = new THREE.InstancedMesh(busG.mesh(null).geometry, lambert({ emissive: night ? '#3a3020' : '#000' }), 2);
  scene.add(boats, buses);
  const wCanal = new THREE.CatmullRomCurve3(S.W_CANAL.map(([x, z]) => new THREE.Vector3(x, WL, z)));
  const neCanal = new THREE.CatmullRomCurve3(S.NE_CANAL.map(([x, z]) => new THREE.Vector3(x, WL, z)));
  const busLine = new THREE.CatmullRomCurve3([[-102, -60], [-100, -38], [-88, -12], [-70, 14], [-50, 40], [-30, 40], [0, 36], [30, 34], [60, 40], [82, 58], [62, 78], [40, 80], [10, 78], [-24, 70], [-48, 52], [-66, 22], [-84, -6], [-97, -32]].map(([x, z]) => new THREE.Vector3(x, WL, z)), true, 'centripetal');

  // ================= 水面：透ける面、水面に映る建物、波紋
  const surf = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape(S.offset(WATER, -2.6).map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2).translate(0, WL, 0),
    new THREE.MeshLambertMaterial({ color: night ? WC.surfNight : WC.surfDay, transparent: true, opacity: night ? 0.55 : 0.32, depthWrite: false }));
  surf.renderOrder = 1; scene.add(surf);
  const rip = [], inner = S.offset(WATER, -6);
  while (rip.length < 40) { const x = -110 + K.rand() * 250, z = -105 + K.rand() * 185; if (S.inside(inner, x, z) && !S.inside(S.offset(S.GROVE, 3), x, z)) rip.push([x, z, K.rand()]); }
  const ripple = new THREE.InstancedMesh(new THREE.RingGeometry(0.88, 1, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: night ? 0.18 : 0.45, depthWrite: false }), rip.length);
  ripple.renderOrder = 2; scene.add(ripple);

  // ================= 植栽の木（インスタンス描画）：各区域が K.tree で登録した木
  const tp = K.trees;
  if (tp.length) {
    const crownG = { round: new THREE.IcosahedronGeometry(2.1, 0).translate(0, 4.3, 0), tall: new THREE.ConeGeometry(1.5, 5.2, 6).translate(0, 5, 0), blossom: new THREE.IcosahedronGeometry(2.0, 0).translate(0, 4.1, 0) };
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.26, 2.8, 5).translate(0, 1.4, 0), new THREE.MeshLambertMaterial({ color: '#9b7a5a' }), tp.length);
    tp.forEach((t, i) => trunk.setMatrixAt(i, M(t.x, t.y, t.z, 0, t.s)));
    scene.add(trunk);
    for (const kind of ['round', 'tall', 'blossom']) {
      const list = tp.filter(t => t.kind === kind); if (!list.length) continue;
      const im = new THREE.InstancedMesh(crownG[kind], new THREE.MeshLambertMaterial({ color: '#ffffff', flatShading: true }), list.length);
      list.forEach((t, i) => { im.setMatrixAt(i, M(t.x, t.y, t.z, K.rand() * 3, t.s, t.s * (0.9 + K.rand() * 0.3), t.s)); im.setColorAt(i, new THREE.Color(kind === 'blossom' ? BLOSSOM[i % 3] : LEAF[i % LEAF.length])); });
      scene.add(im);
    }
    if (night) for (const t of tp) if (K.rand() < 0.2) K.pool(t.x, t.y, t.z, 2.2 * t.s, ZONE_LIGHT.tree, 0.08 + K.rand() * 0.1);   // 木の一部の足元を照らす（幹を光らせない）
  }

  // ================= 共通の小物と研究員
  // spots.js を作る台本（scratchpad/d/gen-spots.mjs）が読む：区域が登録した家具・人・道
  window.__dScene = scene;   // gen-spots.mjs が道の辺の壁の検査に使う
  window.__dDump = { props: K.props.map(p => ({ ...p })), people: K.people.map(p => ({ ...p, len: undefined })), spots: K.spots, paths: K.paths };
  if (q.get('people') !== '1') K.people.length = 0;   // 静的な人形は既定で出さない（研究員は動きの担当が spots.js から置く）。確認は &people=1
  const props = await import('./d/props.js');
  props.finish(K, scene);

  // ================= 束を描く（材質ごとに 1 回）
  const mG = lambert(), mR = lambert();
  const mGC = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false, emissive: night ? NIGHT.glassCool : '#000' });
  const mGW = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false, emissive: night ? NIGHT.glassWarm : '#000' });
  const mL = new THREE.MeshBasicMaterial({ vertexColors: true });
  const fl = floor.mesh(lambert({ depthWrite: false })); fl.renderOrder = -3; scene.add(fl);
  const meshes = { G: G.mesh(mG), R: R.mesh(mR), GC: GC.mesh(mGC), GW: K.GW.mesh(mGW), L: night ? L.mesh(mL) : null };
  texturize(meshes.G, Object.fromEntries(Object.entries(MT.city || {}).filter(([k]) => MAT[k]).map(([k, v]) => [MAT[k], v])));   // 都市の床（テラス・桟橋の木、芝、広場と歩道の石畳）に材質の模様を付ける。描画の回数は増えない
  for (const m of Object.values(meshes)) if (m) scene.add(m);
  for (const o of K.objects) scene.add(o);
  // 水面に映る形：水面（y = WL）で上下を返した写し。水底より後、地面より前に描くので、水の部分にだけ見える
  const flip = new THREE.Matrix4().makeTranslation(0, 2 * WL, 0).multiply(new THREE.Matrix4().makeScale(1, -1, 1));
  if (meshes.R) { const m = new THREE.Mesh(meshes.R.geometry, new THREE.MeshBasicMaterial({ vertexColors: true, color: night ? WC.mirrorNight : WC.mirrorDay })); m.applyMatrix4(flip); m.renderOrder = -2; scene.add(m); }
  if (meshes.L) { const m = new THREE.Mesh(meshes.L.geometry, new THREE.MeshBasicMaterial({ vertexColors: true, color: '#7a7a7a' })); m.applyMatrix4(flip); m.renderOrder = -2; scene.add(m); }
  const glow = K._glowMesh(); if (glow) scene.add(glow);
  const LSD = await loadPlan().then(plan => (plan ? mountSite(THREE, scene, { plan, props: K.props, phone, night }) : null));   // 照明計画の屋外の器具（街灯・植栽・水中照明・投光器・回転灯）

  // ================= 夜の光：環境光を中立の弱い光にし、外壁に最低限の明るさを足す（ネオンの色を使わない）
  function setNight(n) {
    if (!n) return;
    scene.background = new THREE.Color(NIGHT.bg);
    scene.traverse(o => {
      if (o.isHemisphereLight) { o.color.set(NIGHT.hemiSky); o.groundColor.set(NIGHT.hemiGround); o.intensity = NIGHT.hemiI; }
      if (o.isDirectionalLight) { o.color.set(NIGHT.moon); o.intensity = NIGHT.moonI; }
    });
    mG.emissive = new THREE.Color(NIGHT.baseEmissive); mR.emissive = new THREE.Color(NIGHT.baseEmissive);
  }

  // ================= 動き
  const tmp = new THREE.Object3D(), wc = new THREE.Color(night ? WC.surfNight : WC.surfDay), white = new THREE.Color('#ffffff');
  const place = (im, i, p, d, lift = 0) => { tmp.position.copy(p); tmp.position.y += lift; tmp.rotation.set(0, -Math.atan2(d.z, d.x), 0); tmp.scale.setScalar(1); tmp.updateMatrix(); im.setMatrixAt(i, tmp.matrix); };
  function tick(t) {
    MONO.tick(t);
    for (let i = 0; i < 6; i++) { const C = i < 4 ? wCanal : neCanal, u = (t * 0.01 + i * 0.27) % 1, uu = i % 2 ? 1 - u : u, p = C.getPointAt(uu).clone(), d = C.getTangentAt(uu); p.x += (i % 2 ? 3 : -3) * d.z; p.z -= (i % 2 ? 3 : -3) * d.x; place(boats, i, p, d); }
    boats.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < 2; i++) { const u = (t * 0.004 + i * 0.5) % 1; place(buses, i, busLine.getPointAt(u), busLine.getTangentAt(u)); }
    buses.instanceMatrix.needsUpdate = true;
    rip.forEach(([x, z, ph], i) => { const f = (t * 0.22 + ph) % 1; tmp.position.set(x, WL + 0.02, z); tmp.rotation.set(0, 0, 0); tmp.scale.setScalar(0.4 + f * 3.4); tmp.updateMatrix(); ripple.setMatrixAt(i, tmp.matrix); ripple.setColorAt(i, white.clone().lerp(wc, f)); });
    ripple.instanceMatrix.needsUpdate = true; ripple.instanceColor.needsUpdate = true;
    for (const f of K.ticks) f(t);
    LSD?.tick(t);
  }
  tick(0);
  // 屋内の範囲（concepts.html が sky.js の skip に渡し、雨と雪を降らせない）：本館（広場の中心から r34〜83.5 m・角 -2.6〜-0.55）・研究棟の 3 つの円弧（ARCS）・データセンター・駅。
  // 手前の屋外（広場など）に降る雨は、斜めの視点では建物の上に重なって見える（雨粒は屋外にある）
  // 屋根はある前提で、表示の都合で外しているだけ（代表の指示 2026-12-07）
  const indoor = (x, z) => { const dx = x - PLAZA.x, dz = z - PLAZA.z, r = Math.hypot(dx, dz), a = Math.atan2(dz, dx);
    return (r > 34 && r < HQ_R1 && a > -2.6 && a < -0.55) || S.ARCS.some(c => r > c.r0 && r < c.r1 && a > c.a0 && a < c.a1) || Math.hypot(x - S.DC.x, z - S.DC.z) < S.DC.rMax || (Math.abs(x - S.STATION.x) < S.STATION.len / 2 && Math.abs(z - S.STATION.z) < S.STATION.w / 2); };
  // view を指定したときも、そのビューの範囲で初期フレームする。従来は
  // view=labs でも全体の BOUNDS を返してしまい、研究室だけに絞れなかった。
  return { name: 'D 案：水辺と丘の研究都市', bounds: S.VIEWS[view] || S.VIEWS.labs, zoom: S.VIEWS, tick, setNight, indoor, hideInside: HX?.inside, stations: MONO.stations };   // hideInside(x, y, z)：本館の外観の中か（室内の人を描かない判定。life-preview.js が使う）
}

