// Copilot（GitHub Copilot CLI の起動画面のマスコット）のボクセル調 3D モデル。形は agents.json の look（id: copilot）に従う。
// 頭が体を兼ねる横に広い桃紫の形、両側の耳あて、額の水色のゴーグル、黒に近い顔の面、緑の縦 2 本の目。下に短い足と小さな車輪の台。
// 単位：高さ = 1（作った後に 1 へ正規化）。原点は足元の中心、正面は +Z。研究所では group.scale で実寸に合わせる。
// 使い方：const c = makeCopilot(THREE); scene.add(c.group); c.setPose('work'); 毎フレーム c.update(dt)
// 姿勢：stand（まばたき・周りを見る）・walk（車輪で進み、足を小刻みに動かす）・work（ゴーグルを目に下ろし、検査の光を走らせる）・done（目がチェックの形）・wave
// setPose(name, t)：t は切り替えにかける秒数（0 で即座に切り替える）。
export function makeCopilot(THREE, opts = {}) {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const COL = { mag: 0xc86fd0, magD: 0xa557b0, blue: 0x5ab4d8, face: 0x16171d, lens: 0x1c2a3a, eye: 0x5fd27a, base: 0x4a4f5a, tire: 0x272a30, hub: 0xb9c1cc, wht: 0xeaf6fb, ...opts.colors };
  const mats = {}, GLOW = { eye: 0.55, wht: 0.3 };
  const mat = k => mats[k] ??= new THREE.MeshLambertMaterial({ color: COL[k], flatShading: true, emissive: GLOW[k] ? COL[k] : 0, emissiveIntensity: GLOW[k] || 0 });

  // ---- 部品の組み立て：関節ごとのグループに、材質ごとに 1 メッシュへまとめる（human.js と同じ方式） ----
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), EU = new THREE.Euler();
  const part = (par, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); par.add(g); g.userData.bag = new Map(); return g; };
  function put(g, geo, m, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
    EU.set(r[0], r[1], r[2]); Q.setFromEuler(EU); M4.compose(V(...p), Q, V(...s));
    const q = geo.index ? geo.toNonIndexed() : geo.clone(); q.applyMatrix4(M4);
    for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k);
    const b = g.userData.bag; if (!b.has(m)) b.set(m, []); b.get(m).push(q); }
  function seal(g) {
    for (const [m, gs] of g.userData.bag) {
      const n = gs.reduce((a, q) => a + q.attributes.position.count, 0), P = new Float32Array(n * 3), N = new Float32Array(n * 3); let o = 0;
      for (const q of gs) { P.set(q.attributes.position.array, o * 3); N.set(q.attributes.normal.array, o * 3); o += q.attributes.position.count; }
      const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(P, 3)); bg.setAttribute('normal', new THREE.BufferAttribute(N, 3));
      const mesh = new THREE.Mesh(bg, m); mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh); }
    g.userData.bag = null; }
  const box = (g, m, w, h, d, x, y, z, r) => put(g, new THREE.BoxGeometry(w, h, d), mat(m), [x, y, z], r);
  // 角を 1 段だけ落とした箱（ピクセル絵の角の 1 画素の欠けを、3 方向に重ねた箱で作る）
  const vbox = (g, m, w, h, d, x, y, z, c) => { box(g, m, w, h - 2 * c, d - 2 * c, x, y, z); box(g, m, w - 2 * c, h, d - 2 * c, x, y, z); box(g, m, w - 2 * c, h - 2 * c, d, x, y, z); };

  const group = new THREE.Group(); group.name = 'copilot';
  const inner = part(group);   // 高さを 1 に正規化するための入れ物
  // ---- 車輪の台と短い足 ----
  const base = part(inner), wheels = [];
  vbox(base, 'base', 0.52, 0.045, 0.4, 0, 0.058, 0, 0.012);
  for (const [x, z] of [[-0.2, -0.13], [0.2, -0.13], [-0.2, 0.13], [0.2, 0.13]]) { const w = part(base, x, 0.036, z);
    put(w, new THREE.CylinderGeometry(0.036, 0.036, 0.034, 8), mat('tire'), [0, 0, 0], [0, 0, Math.PI / 2]); put(w, new THREE.CylinderGeometry(0.016, 0.016, 0.038, 6), mat('hub'), [0, 0, 0], [0, 0, Math.PI / 2]); seal(w); wheels.push(w); }
  seal(base);
  const feet = [-1, 1].map(s => { const f = part(inner, s * 0.15, 0.08, 0.02); vbox(f, 'magD', 0.15, 0.08, 0.2, 0, 0.04, 0.01, 0.02); seal(f); return f; });

  // ---- 頭（体を兼ねる）：横に広い桃紫の形、耳あて、顔の面 ----
  const body = part(inner, 0, 0.15, 0), Y0 = 0.31;   // 体の中心の高さ（body の座標）
  // 正面の輪郭は 2 段の角落とし（ピクセル絵の丸み）、奥行き方向は 1 段の角落とし
  const rnd = (m, W, H, Dp, x, y, z, a, b, c) => { for (const dd of [[Dp - 2 * c, 0], [Dp, c]]) for (const [w, h] of [[W, H - 2 * a], [W - 2 * b, H - 2 * b], [W - 2 * a, H]]) box(body, m, w - 2 * dd[1], h - 2 * dd[1], dd[0], x, y, z); };
  rnd('mag', 0.82, 0.6, 0.6, 0, Y0, 0, 0.13, 0.045, 0.035);
  box(body, 'mag', 0.62, 0.035, 0.4, 0, Y0 + 0.31, -0.02);   // 頭頂の段（ピクセル絵の上端の帯）
  for (const s of [-1, 1]) { vbox(body, 'mag', 0.1, 0.36, 0.42, s * 0.44, Y0 - 0.06, 0, 0.04); vbox(body, 'mag', 0.05, 0.24, 0.3, s * 0.5, Y0 - 0.06, 0, 0.03); }   // 耳あて
  box(body, 'face', 0.6, 0.32, 0.02, 0, Y0 - 0.06, 0.3);   // 顔の面
  seal(body);
  // 目：緑の縦 2 本。完了の時はチェックの形に替える
  const eyes = part(body, 0, Y0 - 0.06, 0.312);
  for (const s of [-1, 1]) box(eyes, 'eye', 0.05, 0.13, 0.014, s * 0.065, 0, 0);
  seal(eyes);
  const check = part(body, -0.02, Y0 - 0.08, 0.312);
  box(check, 'eye', 0.045, 0.11, 0.014, -0.045, 0.01, 0, [0, 0, 0.75]); box(check, 'eye', 0.045, 0.2, 0.014, 0.045, 0.04, 0, [0, 0, -0.6]);
  seal(check); check.visible = false;
  // 腕：普段はしまってあり、手を振る時だけ耳あてから出す
  const arms = [-1, 1].map(s => { const a = part(body, s * 0.53, Y0 - 0.08, 0.06); vbox(a, 'mag', 0.08, 0.2, 0.1, 0, -0.1, 0, 0.02); vbox(a, 'magD', 0.11, 0.06, 0.12, 0, -0.2, 0, 0.02); seal(a); a.scale.setScalar(0.001); return a; });

  // ---- ゴーグル：水色の枠（角を 1 画素欠いた四角）、暗いレンズ、光の点 ----
  const gog = part(body), LW = 0.33, LH = 0.24, B = 0.042;
  for (const s of [-1, 1]) { const x = s * 0.19;
    box(gog, 'blue', LW - 2 * B, B, 0.06, x, LH / 2 - B / 2, 0); box(gog, 'blue', LW - 2 * B, B, 0.06, x, -LH / 2 + B / 2, 0);
    box(gog, 'blue', B, LH - 2 * B, 0.06, x - LW / 2 + B / 2, 0, 0); box(gog, 'blue', B, LH - 2 * B, 0.06, x + LW / 2 - B / 2, 0, 0);
    for (const [cx, cy] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) box(gog, 'blue', B, B, 0.06, x + cx * (LW / 2 - 1.5 * B), cy * (LH / 2 - 1.5 * B), 0);
    box(gog, 'lens', LW - 2 * B, LH - 2 * B, 0.03, x, 0, -0.005); box(gog, 'wht', 0.035, 0.035, 0.01, x - 0.075, 0.04, 0.012); }
  box(gog, 'blue', 0.07, B, 0.05, 0, 0.025, 0);   // 鼻の上の橋
  for (const s of [-1, 1]) box(gog, 'blue', 0.06, B, 0.05, s * 0.375, 0, -0.01);   // 耳あてへ向かう帯
  seal(gog);
  const GUP = { p: V(0, Y0 + 0.2, 0.33), r: -0.18 }, GDN = { p: V(0, Y0 - 0.06, 0.355), r: 0 };   // 額／目の前
  // 検査の光：下ろしたゴーグルから前へ出る、半透明の水色の四角錐
  const beam = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.32, 4, 1, true).rotateY(Math.PI / 4).translate(0, -0.16, 0).rotateX(-Math.PI / 2).scale(1, 0.18, 1),
    new THREE.MeshBasicMaterial({ color: COL.blue, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide }));
  beam.position.set(0, 0, 0.03); beam.castShadow = false; gog.add(beam);

  // 高さを 1 に正規化
  inner.updateMatrixWorld(true); gog.position.copy(GUP.p); gog.rotation.x = GUP.r; beam.visible = false; inner.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(inner), K = 1 / bb.max.y; inner.scale.setScalar(K); inner.scale.x *= 0.82; // 横幅をもう一段詰め、車輪型の印象と通行余白を両立

  // ---- 姿勢 ----
  let pose = 'stand', time = 0, since = 1e9, blend = 0.25, first = true;
  const cur = { by: 0, bx: 0, ry: 0, rz: 0, g: 0, aR: 0, aL: 0, f0: 0, f1: 0, eyeY: 1 };
  function targets(t) {
    const D = { by: 0, bx: 0, ry: 0, rz: 0, g: 0, aR: 0, aL: 0, f0: 0, f1: 0, eyeY: (t % 3.6) < 0.13 ? 0.15 : 1, spin: 0, beam: false, check: false };
    if (pose === 'stand') { D.by = 0.006 * Math.sin(t * 2); D.ry = 0.35 * Math.sin(t * 0.6) * (Math.sin(t * 0.21) > 0 ? 1 : 0.2); D.g = 0.12 * Math.max(0, Math.sin(t * 0.5)) * 0.5; }
    else if (pose === 'walk') { const w = t * 14; D.by = 0.012 * Math.abs(Math.sin(w)); D.bx = 0.06; D.f0 = 0.025 * Math.max(0, Math.sin(w)); D.f1 = 0.025 * Math.max(0, -Math.sin(w)); D.spin = 9; }
    else if (pose === 'work') { D.g = 1; D.bx = 0.12; D.by = 0.004 * Math.sin(t * 3); D.beam = true; D.ry = 0.05 * Math.sin(t * 1.3); }
    else if (pose === 'done') { D.check = true; D.eyeY = 1; const h = (t % 1.6) < 0.4 ? Math.sin((t % 1.6) / 0.4 * Math.PI) : 0; D.by = 0.05 * h; D.g = 0; }
    else if (pose === 'wave') { D.aR = 2.6 + 0.3 * Math.sin(t * 10); D.rz = -0.08; D.by = 0.01 * Math.abs(Math.sin(t * 5)); }
    return D; }
  function update(dt = 1 / 60) {
    dt = Math.min(dt, 0.1); time += dt; since += dt;
    const D = targets(time), k = first ? 1 : 1 - Math.exp(-dt * (since < blend ? 3 / Math.max(blend, 1e-3) : 18));
    for (const n in cur) cur[n] += (D[n] - cur[n]) * (n === 'eyeY' ? 1 : k);
    body.position.y = 0.15 + cur.by; body.rotation.set(cur.bx, cur.ry, cur.rz);
    gog.position.lerpVectors(GUP.p, GDN.p, cur.g); gog.rotation.x = GUP.r + (GDN.r - GUP.r) * cur.g; beam.visible = D.beam && cur.g > 0.9;
    if (beam.visible) { beam.rotation.set(0.3, 0.35 * Math.sin(time * 2.2), 0); beam.material.opacity = 0.22 + 0.08 * Math.sin(time * 9); }
    mats.lens.emissive.setHex(COL.blue); mats.lens.emissiveIntensity = 0.35 * cur.g;
    eyes.scale.y = cur.eyeY; eyes.visible = !D.check; check.visible = D.check;
    arms[1].rotation.z = cur.aR; arms[0].rotation.z = -cur.aL; arms[1].scale.setScalar(Math.max(0.001, Math.min(1, cur.aR / 1.5))); arms[0].scale.setScalar(Math.max(0.001, Math.min(1, cur.aL / 1.5)));
    feet[0].position.y = 0.08 + cur.f0; feet[1].position.y = 0.08 + cur.f1;
    wheels.forEach(w => w.rotation.x += D.spin * dt);
    first = false; }
  function setPose(name, t = 0.25) { if (name === pose) return; pose = name; since = 0; blend = t; if (t === 0) first = true; }
  update(0);
  const tris = () => { let n = 0; group.traverse(o => { if (o.isMesh && o !== beam) n += o.geometry.attributes.position.count / 3; }); return n; };
  return { group, setPose, update, tris, mats, parts: { inner, base, body, eyes, check, goggles: gog, beam, wheels, feet, armL: arms[1], armR: arms[0] } };
}
