// 受付担当 dot のローポリ 3D モデル（演出専用。AI は動いていない）。
// 造形：ChatGPT の dots の意匠（雲形）を参考にした独自の形で、公式のキャラクターではない。参考の雲は白だが、利用者の指定どおり青にした。
// 腕・脚・胴は無い。ふわふわの雲そのものが浮かび、ふんわり上下する。動きは雲だけで表す：浮く高さ、伸び縮み、前へ傾けるお辞儀、
// 左右に揺れる手振り・見送り、ふくらみの小さな揺れ、前面の表示面の目（楽しい弧・眠い線・まばたき・見開き）。
// 持ち物（入館証・書類・受話器・キーボード）は手で持たず、雲の横や前に浮かべて一緒に動かす。
// 単位：高さ = 1（浮いている雲の上端）。原点は床の足元の中心、正面は +Z。研究所では group.scale で実寸に合わせる（copilot.js と同じ形の部品）。
// 使い方：const d = makeDot(THREE); scene.add(d.group); d.setPose('bow', 0.2); 毎フレーム d.update(dt, speed)
// 姿勢：idle・walk（浮いて滑る）・type（PC の操作）・bow（お辞儀）・wave（手振りの代わりに左右に揺れる）・give（入館証を前へ浮かべて渡す）
//       tidy（書類をそろえる）・phone（受話器を横に浮かべる）・doze（居眠り）・surprise（呼び鈴に驚く）・happy（歓迎）
// update(dt, speed)：speed は移動の速さ（m/s）。walk のときは速さに合わせて前に傾き、上下の揺れを速める。足は無いので滑らない。
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function makeDot(THREE, opts = {}) {
  const COL = { cloud: 0x5ea8ef, cloudL: 0x8cc4f7, screen: 0x172033, eye: 0xbff4ff, card: 0xffffff, cardB: 0x2f7de1, paper: 0xfffdf6, phone: 0x2a3441, key: 0xe9eef4, ...opts.colors };
  const mats = {}, GLOW = { eye: 0.9 }, SOFT = { cloud: 1, cloudL: 1 };
  const mat = k => mats[k] ??= new THREE.MeshLambertMaterial({ color: COL[k], flatShading: !SOFT[k], emissive: GLOW[k] ? COL[k] : 0, emissiveIntensity: GLOW[k] || 0 });   // 雲だけ滑らかな陰影（柔らかく見せる）
  const mesh = (par, geo, k, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) => { const m = new THREE.Mesh(geo, mat(k)); m.position.set(...p); m.rotation.set(...r); m.scale.set(...s); m.castShadow = true; par.add(m); return m; };
  const grp = (par, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); par.add(g); return g; };
  const ico = (r, d = 2) => new THREE.IcosahedronGeometry(r, d), bx = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const bake = g => {
    const bag = new Map();
    for (const m of [...g.children]) {
      if (!m.isMesh || m.userData.dyn) continue;
      m.updateMatrix();
      const q = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      q.deleteAttribute('uv'); q.applyMatrix4(m.matrix);
      let e = bag.get(m.material);
      if (!e) bag.set(m.material, e = []);
      e.push(q); g.remove(m);
    }
    for (const [material, geometries] of bag) {
      const merged = new THREE.Mesh(mergeGeometries(geometries), material);
      merged.castShadow = true; g.add(merged);
    }
  };

  const group = new THREE.Group(); group.name = 'dot';
  const inner = grp(group);
  const CY = 0.62;                           // 雲の中心の高さ（浮いている）
  const cloud = grp(inner, 0, CY, 0);        // 傾き・伸び縮みはこのグループで行う
  // ---- 雲：中心のふくらみと、花びら状に並ぶ 7 つのふくらみ（前後は少し薄い）----
  mesh(cloud, ico(0.27), 'cloud', [0, 0, 0], [0, 0, 0], [1, 0.95, 0.74]);
  const lobes = [];
  for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + 0.22, rr = 0.225, m = mesh(cloud, ico(0.13 + (i % 2) * 0.012), i % 3 ? 'cloud' : 'cloudL', [Math.cos(a) * rr, Math.sin(a) * rr * 0.92, -0.01], [0, 0, a], [1, 1, 0.76]); m.userData.dyn = true; lobes.push({ m, ph: i * 0.9 }); }
  mesh(cloud, ico(0.1), 'cloudL', [-0.08, 0.13, 0.06], [0, 0, 0], [1, 0.8, 0.7]);   // 上の明るいふくらみ
  // 表示面（暗い角丸の板）と目
  const scr = grp(cloud, 0, 0, 0.18);
  for (const s of [-1, 1]) mesh(scr, new THREE.CylinderGeometry(0.1, 0.1, 0.04, 16), 'screen', [s * 0.07, 0, 0], [Math.PI / 2, 0, 0], [1, 1, 0.78]);
  mesh(scr, bx(0.14, 0.156, 0.04), 'screen');
  const face = grp(scr, 0, 0.005, 0.022);
  const eyeSet = build => { const g = grp(face); for (const s of [-1, 1]) build(g, s); return g; };
  const FACES = {
    open: eyeSet((g, s) => mesh(g, new THREE.CylinderGeometry(0.026, 0.026, 0.01, 12), 'eye', [s * 0.065, 0, 0], [Math.PI / 2, 0, 0], [1, 1, 1.55])),
    wide: eyeSet((g, s) => mesh(g, new THREE.CylinderGeometry(0.034, 0.034, 0.01, 12), 'eye', [s * 0.07, 0.008, 0], [Math.PI / 2, 0, 0], [1, 1, 1.6])),
    closed: eyeSet((g, s) => mesh(g, bx(0.055, 0.011, 0.01), 'eye', [s * 0.065, -0.012, 0])),
    happy: eyeSet((g, s) => { mesh(g, bx(0.04, 0.012, 0.01), 'eye', [s * 0.065 - 0.015, 0, 0], [0, 0, 0.65]); mesh(g, bx(0.04, 0.012, 0.01), 'eye', [s * 0.065 + 0.015, 0, 0], [0, 0, -0.65]); }),
  };
  const setFace = n => { for (const k in FACES) FACES[k].visible = k === n; };
  // ---- 浮かべる持ち物（雲に付いて動く。手では持たない）----
  const items = grp(inner, 0, CY, 0);
  const card = grp(items, 0, -0.12, 0.34); mesh(card, bx(0.12, 0.085, 0.01), 'card'); mesh(card, bx(0.12, 0.022, 0.012), 'cardB', [0, 0.03, 0.001]);
  const docs = grp(items, 0, -0.26, 0.3); for (let i = 0; i < 3; i++) mesh(docs, bx(0.2, 0.008, 0.15), 'paper', [i * 0.008, i * 0.012, 0], [0, i * 0.08, 0]);
  const phone = grp(items, 0.36, 0.02, 0.04); mesh(phone, bx(0.04, 0.17, 0.05), 'phone', [0, 0, 0], [0, 0, 0.3]);
  const keys = grp(items, 0, -0.33, 0.3); mesh(keys, bx(0.24, 0.015, 0.09), 'key', [0, 0, 0], [0.35, 0, 0]);
  const zz = grp(items, 0.28, 0.32, 0); for (let i = 0; i < 2; i++) mesh(zz, bx(0.05 - i * 0.012, 0.01, 0.01), 'eye', [i * 0.05, i * 0.06, 0]);   // 居眠りの印（小さな横線 2 本）
  for (const g of [card, docs, phone, keys, zz]) g.visible = false;
  for (const g of [cloud, scr, ...Object.values(FACES), card, docs, phone, keys, zz]) bake(g);

  // ---- 姿勢 ----
  let pose = opts.pose || 'idle', time = 0, since = 1e9, blend = 0.25, first = true, spd = 0, wob = 0;
  const cur = { y: 0, rx: 0, ry: 0, rz: 0, sq: 0, cz: 0 };
  function targets(t) {
    const bob = Math.sin(t * 1.9), D = { y: 0.025 * bob, rx: 0, ry: 0, rz: 0.03 * Math.sin(t * 0.8), sq: 0.015 * Math.sin(t * 1.9 + 1), cz: 0, face: (t % 3.3) < 0.12 ? 'closed' : 'open', lw: 1, item: null };
    if (pose === 'walk') { const k = Math.min(1, spd / 1.2); D.rx = 0.18 * k; D.y = 0.03 * Math.sin(wob); D.sq = 0.02 * Math.sin(wob * 2); }
    else if (pose === 'type') { D.rx = 0.16; D.y = 0.01 * bob - 0.02; D.ry = 0.06 * Math.sin(t * 0.9); D.item = 'keys'; D.face = (t % 2.6) < 0.1 ? 'closed' : 'open'; }
    else if (pose === 'bow') { const k = Math.min(1, since / 0.35) * (since < 1.2 ? 1 : Math.max(0, 1 - (since - 1.2) / 0.4)); D.rx = 0.6 * k; D.y = -0.06 * k; D.sq = 0.05 * k; D.face = 'happy'; }
    else if (pose === 'wave') { D.rz = 0.28 * Math.sin(t * 7); D.y = 0.03 * Math.abs(Math.sin(t * 7)); D.face = 'happy'; D.lw = 3; }
    else if (pose === 'give') { D.rx = 0.18; D.cz = 0.04; D.item = 'card'; D.face = 'happy'; }
    else if (pose === 'tidy') { D.rx = 0.2; D.item = 'docs'; D.y = 0.012 * Math.abs(Math.sin(t * 6)); }
    else if (pose === 'phone') { D.rz = -0.12; D.item = 'phone'; D.ry = 0.12 * Math.sin(t * 0.8); D.face = (t % 2.4) < 0.15 ? 'closed' : 'open'; }
    else if (pose === 'doze') { D.y = -0.08 + 0.035 * Math.sin(t * 0.9); D.rz = 0.14; D.rx = 0.1; D.sq = 0.03 * Math.sin(t * 0.9); D.face = 'closed'; D.item = 'zz'; D.lw = 0.4; }
    else if (pose === 'surprise') { const j = since < 0.5 ? Math.sin(since / 0.5 * Math.PI) : 0; D.y = 0.14 * j; D.sq = -0.12 * j; D.face = 'wide'; D.lw = 4; }
    else if (pose === 'happy') { const j = Math.abs(Math.sin(t * 5)); D.y = 0.06 * j; D.sq = 0.06 * (1 - j) - 0.03; D.rz = 0.12 * Math.sin(t * 2.5); D.face = 'happy'; D.lw = 3; }
    return D; }
  function update(dt = 1 / 60, speed = 0) {
    dt = Math.min(dt, 0.1); time += dt; since += dt; spd = speed; wob += dt * (pose === 'walk' ? 3 + speed * 4 : 0);
    const D = targets(time), k = first ? 1 : 1 - Math.exp(-dt * (since < blend ? 3 / Math.max(blend, 1e-3) : 10));
    for (const n in cur) cur[n] += (D[n] - cur[n]) * k;
    cloud.position.set(0, CY + cur.y, cur.cz); cloud.rotation.set(cur.rx, cur.ry, cur.rz); cloud.scale.set(1 + cur.sq, 1 - cur.sq, 1 + cur.sq);   // 伸び縮み（体積を保つように横と縦を逆に）
    lobes.forEach(l => l.m.scale.setScalar(1 + 0.05 * Math.sin(time * 2.2 * D.lw + l.ph)));   // ふくらみの小さな揺れ
    items.position.set(0, CY + cur.y * 0.6, 0); items.rotation.y = cur.ry;
    card.visible = D.item === 'card'; docs.visible = D.item === 'docs'; phone.visible = D.item === 'phone'; keys.visible = D.item === 'keys'; zz.visible = D.item === 'zz';
    if (card.visible) card.position.z = 0.34 + 0.12 * Math.min(1, since / 0.6);   // 入館証を前へ送り出す
    if (docs.visible) docs.position.y = -0.26 + 0.02 * Math.abs(Math.sin(time * 6));
    if (keys.visible) keys.position.y = -0.33 + 0.005 * Math.sin(time * 30);
    if (zz.visible) { zz.position.y = 0.32 + 0.05 * ((time * 0.6) % 1); zz.rotation.z = 0.2 * Math.sin(time); }
    setFace(D.face); first = false; }
  function setPose(name, t = 0.25) { if (name === pose) return; pose = name; since = 0; blend = t; if (t === 0) first = true; }
  update(0);
  inner.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(cloud); inner.scale.setScalar(1 / bb.max.y);   // 雲の上端を高さ 1 に正規化（浮いた隙間を含む）
  return { group, setPose, update, setFace, get pose() { return pose; }, mats, parts: { inner, cloud, lobes: lobes.map(l => l.m), face, items, card, docs, phone, keys } };
}
