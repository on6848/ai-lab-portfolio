// 研究者（人）のローポリ 3D モデル。設定画 design/refs/ の設定画 の形・配色に合わせる。
// 単位：身長 = 1。原点は足元の中心、正面は +Z（研究所の席の向き seat.rot と同じ）。研究所では group.scale で実寸に合わせる。
// 使い方：const h = makeHuman(THREE); scene.add(h.group); h.setPose('walk'); 毎フレーム h.update(dt)
// 姿勢：stand（タブレットのようにノートパソコンを持ち、呼吸し、ときどき画面を見る）・walk・sit・type・wave
// setPose(name, t)：t は切り替えにかける秒数（0 で即座に切り替える）。
// opts.seatY・deskY・deskZ は、椅子の座面・机の天板の高さと、机の上のノートパソコンの位置（いずれも身長 = 1 の単位）。
// 既定値は研究所の机（天板 0.52 m、座面 0.25 m）を、研究所の拡大率 1.388（= 1.18 × 1.2 × 0.98）で割った値。
export function makeHuman(THREE, opts = {}) {
  const O = { seatY: 0.18, deskY: 0.375, deskZ: 0.2, ...opts };
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const COL = { skin: 0xf2c79a, hair: 0x3a3741, grn: 0x4caf3f, grnD: 0x3b9431, pants: 0x3a3a42, wht: 0xf4f4ef, ink: 0x1b1a20,
    mouth: 0x8e3438, tongue: 0xe27b78, blush: 0xf4a28f, coat: 0xf8f9fb, coatD: 0xd9dee5, pen: 0x2f6fd6, lap: 0x8e9097, lapD: 0x5f6168, scr: 0x2f3747 };
  const mats = {};
  // 肌は少し自己発光を足し、上からの研究所のカメラでも顔が暗く沈まないようにする
  const mat = (k, smooth = false) => mats[k] ??= new THREE.MeshLambertMaterial({ color: COL[k], flatShading: !smooth, side: k === 'hair' || k === 'coat' ? THREE.DoubleSide : THREE.FrontSide, emissive: k === 'skin' || k === 'blush' ? COL[k] : 0, emissiveIntensity: 0.18 });

  // ---- 部品の組み立て：関節ごとのグループに、材質ごとに 1 メッシュへまとめる ----
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), EU = new THREE.Euler();
  const part = (par, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); par.add(g); g.userData.bag = new Map(); return g; };
  function put(g, geo, m, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], pre) {
    EU.set(r[0], r[1], r[2]); Q.setFromEuler(EU); M4.compose(V(...p), Q, V(...s)); if (pre) M4.premultiply(pre);
    const q = geo.index ? geo.toNonIndexed() : geo.clone(); q.applyMatrix4(M4);
    for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k);
    if (!q.attributes.normal) q.computeVertexNormals();
    const b = g.userData.bag; if (!b.has(m)) b.set(m, []); b.get(m).push(q); }
  function seal(g) {
    for (const [m, gs] of g.userData.bag) {
      const n = gs.reduce((a, q) => a + q.attributes.position.count, 0), P = new Float32Array(n * 3), N = new Float32Array(n * 3); let o = 0;
      for (const q of gs) { P.set(q.attributes.position.array, o * 3); N.set(q.attributes.normal.array, o * 3); o += q.attributes.position.count; }
      const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(P, 3)); bg.setAttribute('normal', new THREE.BufferAttribute(N, 3));
      const mesh = new THREE.Mesh(bg, m); mesh.castShadow = true; mesh.receiveShadow = true; g.add(mesh); }
    g.userData.bag = null; }
  const sph = (r, w = 8, h = 6, ...a) => new THREE.SphereGeometry(r, w, h, ...a);
  const cyl = (rt, rb, h, seg = 8, open = false, t0 = 0, tl = Math.PI * 2) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open, t0, tl);
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const lathe = (pts, seg, p0 = 0) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg, p0);
  // 髪の房：上端から先端までまっすぐ落ちる、サラサラしたローポリの束
  function lock(L, w, amp = 0, seg = 5) {
    const g = lathe([[0, -L], [0.5 * w, -0.86 * L], [0.92 * w, -0.62 * L], [0.78 * w, -0.44 * L], [w, -0.24 * L], [0.8 * w, -0.06 * L], [0.3 * w, 0]], seg, Math.PI / seg);
    g.computeVertexNormals(); return g; }

  const group = new THREE.Group(); group.name = 'human';
  const hips = part(group, 0, 0.325, 0), torso = part(hips), head = part(torso, 0, 0.322, 0); head.scale.setScalar(1.1);   // 設定画に合わせて頭を大きく（約 2.7 頭身）

  // ---- 脚：濃い灰色のズボン、緑の靴（白い底とひも） ----
  const legs = [-1, 1].map(s => {
    const hip = part(hips, s * 0.062, 0, 0), knee = part(hip, 0, -0.14, 0), foot = part(knee, 0, -0.13, 0); foot.scale.set(1.25, 1, 1.2);
    put(hip, cyl(0.058, 0.055, 0.145, 7), mat('pants'), [0, -0.07, 0]);
    put(knee, sph(0.055, 7, 5), mat('pants')); put(knee, cyl(0.055, 0.059, 0.135, 7), mat('pants'), [0, -0.064, 0]);
    put(foot, cyl(0.05, 0.05, 0.028, 9), mat('wht'), [0, -0.041, 0.022], [0, 0, 0], [0.82, 1, 1.38]);
    put(foot, sph(0.05, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2), mat('grn'), [0, -0.033, 0.02], [0, 0, 0], [0.8, 0.95, 1.32]);
    put(foot, box(0.046, 0.007, 0.011), mat('wht'), [0, 0.012, 0.045], [0.5, 0, 0]); put(foot, box(0.04, 0.007, 0.011), mat('wht'), [0, 0.0, 0.064], [0.8, 0, 0]);
    [hip, knee, foot].forEach(seal); return { hip, knee, foot }; });
  put(hips, lathe([[0, -0.055], [0.1, -0.05], [0.124, -0.02], [0.13, 0.02], [0, 0.03]], 10, Math.PI / 10), mat('pants'), [0, 0, 0], [0, 0, 0], [1, 1, 0.8]); seal(hips);

  // ---- 上半身：緑のパーカー（上に白衣を羽織る）（フード・白いひも・前ポケット・裾） ----
  const TP = [[0, -0.005], [0.138, -0.005], [0.146, 0.04], [0.148, 0.12], [0.142, 0.19], [0.128, 0.235], [0.098, 0.262], [0.06, 0.277], [0, 0.283]];
  put(torso, lathe(TP, 10, Math.PI / 10), mat('grn'), [0, 0, 0], [0, 0, 0], [1, 1, 0.8]);
  put(torso, cyl(0.151, 0.151, 0.034, 10, true, Math.PI / 10), mat('grnD'), [0, 0.013, 0], [0, 0, 0], [1, 1, 0.8]);
  put(torso, cyl(0.1505, 0.152, 0.08, 6, true, -0.62, 1.24), mat('grnD'), [0, 0.078, 0], [0, 0, 0], [1, 1, 0.8]);   // 前ポケット（胴の曲面に沿う帯）
  put(torso, cyl(0.036, 0.036, 0.07, 7), mat('skin', true), [0, 0.29, 0]);   // 首
  put(torso, new THREE.TorusGeometry(0.058, 0.022, 5, 10), mat('grn'), [0, 0.27, -0.008], [Math.PI / 2, 0, 0], [1.12, 0.95, 1]);   // 首まわりのフードの縁
  put(torso, sph(0.085, 8, 6), mat('grn'), [0, 0.262, -0.085], [0, 0, 0], [1.3, 0.75, 0.68]);   // 首の後ろのフード
  for (const s of [-1, 1]) { put(torso, cyl(0.0055, 0.0055, 0.085, 4), mat('wht'), [s * 0.03, 0.222, 0.1], [-0.48, 0, s * 0.06]); put(torso, sph(0.011, 5, 4), mat('wht'), [s * 0.033, 0.182, 0.12]); }
  // ---- 白衣：前を開けて羽織る（中の緑のパーカーとフードが見える）。裾は腰の下まで、歩く脚に当たらないよう広げる ----
  const GAP = 0.36;   // 前の開き（片側の角度、rad）。lathe の角度 0 が正面（+Z）
  const CP = [[0.172, -0.115], [0.162, -0.04], [0.156, 0.04], [0.157, 0.12], [0.151, 0.19], [0.136, 0.238], [0.104, 0.266], [0.07, 0.279]];
  put(torso, new THREE.LatheGeometry(CP.map(([r, y]) => new THREE.Vector2(r, y)), 14, GAP, Math.PI * 2 - 2 * GAP), mat('coat'), [0, 0, 0], [0, 0, 0], [1, 1, 0.82]);
  for (const s of [-1, 1]) {
    put(torso, box(0.03, 0.15, 0.008), mat('coat'), [s * 0.068, 0.17, 0.127], [-0.08, s * 0.35, s * 0.32]);   // 襟（ラペル）
    put(torso, box(0.006, 0.36, 0.006), mat('coatD'), [s * 0.054, 0.06, 0.132], [-0.04, s * 0.36, 0]);         // 前の合わせの縫い目
    put(torso, box(0.06, 0.055, 0.008), mat('coatD'), [s * 0.1, -0.045, 0.112], [0, s * 0.62, 0]);           // 腰のポケット
  }
  put(torso, box(0.04, 0.035, 0.007), mat('coatD'), [-0.088, 0.17, 0.118], [0, -0.6, 0]);   // 胸ポケット
  put(torso, cyl(0.005, 0.005, 0.05, 5), mat('pen'), [-0.08, 0.19, 0.124], [0, 0, 0.1]);     // 胸ポケットのペン
  seal(torso);

  // ---- 腕：肩・肘の 2 関節。袖口は少し広がる。小さな手 ----
  const ARM_A = 0.105, ARM_B = 0.125;
  const arms = [-1, 1].map(s => {
    const up = part(torso, s * 0.165, 0.25, 0), el = part(up, 0, -ARM_A, 0);
    put(up, sph(0.053, 8, 6), mat('coat'), [0, -0.004, 0]); put(up, cyl(0.049, 0.047, 0.105, 8), mat('coat'), [0, -0.05, 0]);   // 白衣の袖
    put(el, sph(0.048, 8, 5), mat('coat')); put(el, cyl(0.048, 0.053, 0.088, 8), mat('coat'), [0, -0.046, 0]);
    put(el, cyl(0.044, 0.044, 0.022, 8), mat('grnD'), [0, -0.095, 0]); put(el, sph(0.034, 8, 6), mat('skin', true), [0, -0.124, 0], [0, 0, 0], [0.86, 1.05, 0.8]);
    put(el, sph(0.014, 5, 4), mat('skin', true), [-s * 0.026, -0.115, 0.012]);   // 親指
    seal(up); seal(el); return { up, el, s, S: V(s * 0.165, 0.25, 0) }; });

  // ---- 頭：顔・目・眼鏡・口・頬 ----
  const F = V(0, 0.135, 0.005), FR = 0.13, FS = [1.06, 0.97, 0.98];
  const surf = (x, y) => F.z + FS[2] * FR * Math.sqrt(Math.max(0, 1 - (x / (FR * FS[0])) ** 2 - ((y - F.y) / (FR * FS[1])) ** 2));
  put(head, sph(FR, 14, 10), mat('skin', true), [F.x, F.y, F.z], [0, 0, 0], FS);
  for (const s of [-1, 1]) {
    put(head, sph(0.03, 7, 5), mat('skin', true), [s * 0.136, 0.125, -0.004], [0, 0, 0], [0.55, 1, 0.8]);   // 耳
    put(head, sph(0.025, 7, 5), mat('blush', true), [s * 0.083, 0.088, surf(0.083, 0.088) - 0.004], [0, s * 0.6, 0], [1.4, 0.7, 0.35]);   // 頬
    // 四角い黒縁の眼鏡（上の高い視点からも読めるように、設定画より少し大きい）
    const ex = s * 0.05, ey = 0.122, lm = new THREE.Matrix4().compose(V(ex, ey, surf(ex, ey) + 0.013), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.08, s * 0.3, 0)), V(1, 1, 1));
    const W = 0.09, Hh = 0.07, t = 0.012;
    put(head, box(W, t, 0.008), mat('ink'), [0, Hh / 2 - t / 2, 0], [0, 0, 0], [1, 1, 1], lm); put(head, box(W, t, 0.008), mat('ink'), [0, -Hh / 2 + t / 2, 0], [0, 0, 0], [1, 1, 1], lm);
    put(head, box(t, Hh, 0.008), mat('ink'), [W / 2 - t / 2, 0, 0], [0, 0, 0], [1, 1, 1], lm); put(head, box(t, Hh, 0.008), mat('ink'), [-W / 2 + t / 2, 0, 0], [0, 0, 0], [1, 1, 1], lm);
    const a = V(s * 0.087, 0.13, surf(0.087, 0.13) + 0.004), b = V(s * 0.136, 0.125, -0.02), mid = a.clone().add(b).multiplyScalar(0.5), d = b.clone().sub(a);
    put(head, box(0.008, 0.009, d.length()), mat('ink'), [mid.x, mid.y, mid.z], [0, Math.atan2(d.x, d.z), 0]);   // つる
    put(head, box(0.032, 0.007, 0.006), mat('hair'), [s * 0.05, 0.178, surf(0.05, 0.178) + 0.002], [-0.3, s * 0.25, -s * 0.12]);   // 眉
  }
  put(head, box(0.03, 0.009, 0.008), mat('ink'), [0, 0.133, surf(0, 0.133) + 0.011]);   // 眼鏡の橋
  const eyes = part(head, 0, 0.12, 0);
  for (const s of [-1, 1]) { const x = s * 0.05, z = surf(x, 0.12);
    put(eyes, sph(0.024, 8, 6), mat('ink'), [x, 0, z - 0.004], [0, s * 0.35, 0], [0.8, 1.15, 0.45]); put(eyes, sph(0.0085, 5, 4), mat('wht'), [x + 0.008, 0.011, z + 0.005]); }
  const mouth = part(head, 0, 0.074, surf(0, 0.074) + 0.001); mouth.rotation.x = 0.45;
  put(mouth, new THREE.CircleGeometry(0.024, 8, Math.PI, Math.PI), mat('mouth')); put(mouth, new THREE.CircleGeometry(0.012, 6, Math.PI, Math.PI), mat('tongue'), [0, -0.01, 0.0008]);
  seal(eyes); seal(mouth);

  // ---- 髪：頭頂の帽子形・前髪の房・横の房・後ろの量感（頭に付く部分） ----
  const hm = mat('hair');
  put(head, sph(0.152, 12, 8, 0, Math.PI * 2, 0, 0.52 * Math.PI), hm, [0, 0.15, -0.012], [-0.42, 0, 0], [1.1, 1.06, 1.06]);
  put(head, sph(0.165, 10, 7), hm, [0, 0.135, -0.072], [0, 0, 0], [1.1, 1.08, 0.9]);   // 後頭部
    const capZ = (x, y) => -0.012 + 0.161 * Math.sqrt(Math.max(0, 1 - (x / 0.167) ** 2 - ((y - 0.15) / 0.16) ** 2));
  // 前髪：設定画のように、向かって左の分け目から右へ流す
  // 前髪：向かって左の分け目から、大きな房を右へ流し、額の中央を見せる
  for (const [x, y, L, w, rz] of [[-0.02, 0.255, 0.14, 0.05, 0.9], [0.035, 0.25, 0.12, 0.046, 0.72], [-0.045, 0.25, 0.11, 0.045, -0.55], [-0.1, 0.23, 0.09, 0.04, -0.2], [0.112, 0.222, 0.08, 0.036, 0.15]])
    put(head, lock(L, w, 0.006), hm, [x, y, capZ(x, y) - 0.008], [-0.38, Math.asin(x / 0.17) * 0.8, rz], [1, 1, 0.55]);
  for (const s of [-1, 1]) {
    put(head, lock(0.17, 0.038, s * 0.007), hm, [s * 0.128, 0.205, -0.02], [0.05, 0, s * 0.14], [1, 1, 0.7]);   // 耳の後ろの横の房
    put(head, lock(0.2, 0.05, -s * 0.008), hm, [s * 0.122, 0.175, -0.07], [0.1, 0, s * 0.26], [1, 1, 0.7]); }   // 横から後ろへの房（肩の上で止める）
  seal(head);

  // ---- 背中の長い髪：胴に付け、頭を下げても体に刺さらないようにする。歩くと遅れて揺れる ----
  const hairBack = part(torso, 0, 0.375, -0.12);
  // 背中に沿ってまっすぐ落ちる一枚の髪。下端を波打たせず、静かなストレートの輪郭にする
  { const g = sph(1, 9, 8, Math.PI, Math.PI), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      p.setXYZ(i, x * 0.22, y * 0.25, z * 0.15); }
    g.computeVertexNormals(); put(hairBack, g, hm, [0, -0.07, -0.018]); }
  seal(hairBack);

  // ---- ノートパソコン（灰色。ふたに白いフラスコの印） ----
  const LW = 0.23, LD = 0.135, laptop = part(group), lid = part(laptop, 0, 0.006, LD / 2);
  put(laptop, box(LW, 0.012, LD), mat('lap')); put(laptop, box(LW * 0.86, 0.002, LD * 0.45), mat('lapD'), [0, 0.0065, LD * 0.12]);
  put(lid, box(LW, 0.008, LD), mat('lap'), [0, 0.004, -LD / 2]); put(lid, box(LW * 0.9, 0.001, LD * 0.85), mat('scr'), [0, -0.0004, -LD / 2]);
  const fl = new THREE.Shape([[-0.006, 0.026], [0.006, 0.026], [0.006, 0.01], [0.019, -0.016], [-0.019, -0.016], [-0.006, 0.01]].map(([x, y]) => new THREE.Vector2(x, y)));
  fl.holes.push(new THREE.Path([[-0.0032, 0.022], [-0.0032, 0.0085], [-0.0135, -0.0125], [0.0135, -0.0125], [0.0032, 0.0085], [0.0032, 0.022]].map(([x, y]) => new THREE.Vector2(x, y))));
  const liq = new THREE.Shape([[-0.0135, -0.0125], [0.0135, -0.0125], [0.0085, -0.002], [-0.0085, -0.002]].map(([x, y]) => new THREE.Vector2(x, y)));
  const icon = new THREE.Matrix4().compose(V(0, 0.0087, -LD / 2), new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0)), V(1.25, 1.25, 1.25));
  put(lid, new THREE.ShapeGeometry(fl, 1), mat('wht'), [0, 0, 0], [0, 0, 0], [1, 1, 1], icon); put(lid, new THREE.ShapeGeometry(liq, 1), mat('wht'), [0, 0, 0], [0, 0, 0], [1, 1, 1], icon);
  put(lid, new THREE.CircleGeometry(0.0042, 6), mat('wht'), [0.008, 0.032, 0], [0, 0, 0], [1, 1, 1], icon); put(lid, new THREE.CircleGeometry(0.003, 6), mat('wht'), [0.015, 0.041, 0], [0, 0, 0], [1, 1, 1], icon);
  seal(laptop); seal(lid);

  // ---- 腕の逆運動学（2 関節）：手の目標位置（胴の座標）と肘を向ける方向から、肩と肘の回転を決める ----
  const tmp = { m: new THREE.Matrix4(), X: V(), Y: V(), Z: V() };
  function ik(arm, T, pole) {
    const S = arm.S, d0 = T.clone().sub(S), dir = d0.clone().normalize(); let d = d0.length();
    d = Math.min(Math.max(d, Math.abs(ARM_A - ARM_B) + 1e-3), ARM_A + ARM_B - 1e-3);
    const A = Math.acos(Math.min(1, Math.max(-1, (ARM_A * ARM_A + d * d - ARM_B * ARM_B) / (2 * ARM_A * d))));
    const perp = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
    const u = dir.clone().multiplyScalar(Math.cos(A)).add(perp.multiplyScalar(Math.sin(A)));
    const f = S.clone().addScaledVector(dir, d).sub(S.clone().addScaledVector(u, ARM_A)).normalize();
    tmp.Y.copy(u).negate(); tmp.Z.copy(f).addScaledVector(u, -f.dot(u)); if (tmp.Z.lengthSq() < 1e-8) tmp.Z.set(0, 0, 1); tmp.Z.normalize(); tmp.X.crossVectors(tmp.Y, tmp.Z);
    arm.up.quaternion.setFromRotationMatrix(tmp.m.makeBasis(tmp.X, tmp.Y, tmp.Z)); arm.el.rotation.set(-Math.acos(Math.min(1, Math.max(-1, u.dot(f)))), 0, 0); }

  // ---- 姿勢：毎フレーム目標値を作り、指数的に近づける ----
  const [armR, armL] = arms;   // armR は -x（本人の右手）、armL は +x（本人の左手。研究所のカメラ側）
  const cur = { hy: 0.325, hz: 0, tx: 0, ty: 0, tz: 0, ttz: 0, hx: 0, hyaw: 0, hz2: 0, lh: [0, 0], lk: [0, 0], lf: [0, 0], bx: 0, bz: 0, smile: 1, lidA: 0, hb: 1,
    lp: V(), lq: new THREE.Quaternion(), hand: [V(-0.2, 0.03, 0.02), V(0.2, 0.03, 0.02)], pole: [V(-0.4, -0.2, -1), V(0.4, -0.2, -1)] };
  let pose = 'stand', time = 0, since = 1e9, blend = 0.25, first = true;
  const HOLD = { tablet: { p: V(0, 0.17, 0.165), r: [Math.PI / 2 - 0.36, 0, 0] }, tuck: { p: V(-0.045, 0.17, 0.155), r: [Math.PI / 2 - 0.1, 0.12, 0] } };
  const grip = { tabR: V(-0.104, 0.004, 0.025), tabL: V(0.104, 0.004, 0.025), tuck: V(-0.104, 0.004, -0.005), deskR: V(-0.05, 0.009, -0.033), deskL: V(0.05, 0.009, -0.033) };
  const toTorso = (lapPoint) => torso.worldToLocal(laptop.localToWorld(lapPoint.clone()));
  function targets(t) {
    const D = { hy: 0.325, hz: 0, tx: 0, ty: 0, tz: 0, ttz: 0, hx: -0.07, hyaw: 0, hz2: 0, lh: [0, 0], lk: [0, 0], lf: [0, 0], bx: 0.05, bz: 0, smile: 1, lidA: 0, hb: 1, hold: 'tablet', hands: ['tabR', 'tabL'], free: [null, null], pole: [V(-0.5, -0.3, -1), V(0.5, -0.3, -1)] };
    const br = Math.sin(t * 1.6);   // 呼吸
    if (pose === 'stand') {
      const g = ((t % 7) > 4.6 && (t % 7) < 6.4) ? 1 : 0;   // 7 秒に 1 回、約 2 秒だけ画面を見る
      D.ty = 0.003 * br; D.tx = 0.012 * br; D.hx = g ? 0.3 : -0.07 + 0.03 * Math.sin(t * 0.7); D.hyaw = g ? 0 : 0.12 * Math.sin(t * 0.37); D.hz2 = 0.04 * Math.sin(t * 0.45);
      D.hold = 'tablet'; D.tiltExtra = g ? -0.25 : 0;
    } else if (pose === 'walk') {
      const w = t * Math.PI * 2 * 1.7, sw = Math.sin(w);
      D.hy = 0.325 - 0.024 * Math.abs(sw) + 0.006; D.tz = 0.05 * Math.sin(w) * 0; D.tx = 0.03; D.ttz = 0.025 * Math.cos(w); D.hyaw = 0; D.hx = -0.06 + 0.02 * Math.cos(2 * w);
      [1, -1].forEach((k, i) => { const f = k * sw; D.lh[i] = -0.42 * f; D.lk[i] = 0.75 * Math.max(0, k * Math.cos(w)) + 0.05; D.lf[i] = 0.42 * f * 0.6 - D.lk[i] * 0.5; });
      const ang = -sw * 0.45, a = ang > 0 ? ang : ang * 0.55;   // 左腕（+x）だけ振る。後ろへは小さく振り、背中の髪に当てない
      D.hold = 'tuck'; D.hands = ['tuck', null]; D.free[1] = V(0.205, 0.25 - 0.205 * Math.cos(a), 0.205 * Math.sin(a) + 0.01);
      D.bx = 0.09 + 0.04 * (1 - Math.cos(2 * w - 0.9)); D.bz = 0.035 * Math.sin(w - 0.9);
    } else if (pose === 'sit' || pose === 'type') {
      D.hy = O.seatY + 0.056; D.tx = pose === 'type' ? 0.1 : 0.04; D.tx += 0.008 * br; D.hx = pose === 'type' ? 0.1 + 0.03 * Math.sin(t * 2.1) : 0.03 + 0.06 * Math.max(0, Math.sin(t * 0.5));
      D.hyaw = pose === 'sit' ? 0.1 * Math.sin(t * 0.3) : 0; D.lh = [-1.5, -1.5]; D.lk = [1.42, 1.42]; D.lf = [0.08, 0.08]; D.hold = 'desk'; D.lidA = 1.85; D.hands = ['deskR', 'deskL'];
      D.tap = pose === 'type'; D.bx = 0.0; D.hb = 0.62;
    } else if (pose === 'wave') {
      D.hold = 'tuck'; D.hands = ['tuck', null]; D.free[1] = V(0.26 + 0.035 * Math.sin(t * 9), 0.43, 0.06); D.pole[1] = V(1, -0.5, -0.4);
      D.hz2 = -0.1; D.hyaw = 0.12; D.hx = -0.1; D.smile = 1.45; D.ty = 0.003 * br; D.tx = 0.01 * br;
    }
    return D; }

  function update(dt = 1 / 60) {
    dt = Math.min(dt, 0.1); time += dt; since += dt;
    const D = targets(time), k = first ? 1 : 1 - Math.exp(-dt * (since < blend ? 3 / Math.max(blend, 1e-3) : 18));
    for (const n of ['hy', 'hz', 'tx', 'ty', 'tz', 'ttz', 'hx', 'hyaw', 'hz2', 'bx', 'bz', 'smile', 'lidA', 'hb']) cur[n] += (D[n] - cur[n]) * k;
    for (const n of ['lh', 'lk', 'lf']) for (let i = 0; i < 2; i++) cur[n][i] += (D[n][i] - cur[n][i]) * k;
    hips.position.set(0, cur.hy, cur.hz); torso.position.y = cur.ty; torso.rotation.set(cur.tx, 0, cur.ttz);
    head.rotation.set(cur.hx, cur.hyaw, cur.hz2); hairBack.rotation.set(cur.bx + Math.max(0, cur.hx) * 0.3, cur.hyaw * 0.3, cur.bz); hairBack.scale.y = cur.hb;   // 座ると背もたれ（上端 0.54 m）に当たらないよう、背中の髪を縦に縮める
    legs.forEach((l, i) => { l.hip.rotation.x = cur.lh[i]; l.knee.rotation.x = cur.lk[i]; l.foot.rotation.x = cur.lf[i]; });
    mouth.scale.set(cur.smile, cur.smile * 1.1 - 0.1, 1);
    eyes.scale.y = (time % 4.3) < 0.12 ? 0.15 : 1;   // まばたき
    group.updateMatrixWorld(true);
    // ノートパソコン：持つ姿勢では胴の座標で、机では足元の座標で置く
    let lp, lq;
    if (D.hold === 'desk') { lp = V(0, O.deskY + 0.006, O.deskZ); lq = new THREE.Quaternion(); }
    else { const h = HOLD[D.hold], m = new THREE.Matrix4().compose(h.p, new THREE.Quaternion().setFromEuler(new THREE.Euler(h.r[0] + (D.tiltExtra || 0), h.r[1], h.r[2])), V(1, 1, 1));
      m.premultiply(torso.matrixWorld).premultiply(new THREE.Matrix4().copy(group.matrixWorld).invert()); lp = V(); lq = new THREE.Quaternion(); m.decompose(lp, lq, V()); }
    if (first) { cur.lp.copy(lp); cur.lq.copy(lq); } else { cur.lp.lerp(lp, k); cur.lq.slerp(lq, k); }
    laptop.position.copy(cur.lp); laptop.quaternion.copy(cur.lq); lid.rotation.x = cur.lidA; group.updateMatrixWorld(true);
    arms.forEach((a, i) => {
      let T = D.free[i] || (D.hands[i] ? toTorso(grip[D.hands[i]]) : V(a.S.x + a.s * 0.03, 0.03, 0.02));
      if (D.tap && D.hands[i]) T.y += 0.012 * Math.max(0, Math.sin(time * 15 + i * 2.1));
      if (first) { cur.hand[i].copy(T); cur.pole[i].copy(D.pole[i]); } else { cur.hand[i].lerp(T, Math.min(1, k * 1.6)); cur.pole[i].lerp(D.pole[i], k); }
      ik(a, cur.hand[i], cur.pole[i]); });
    first = false; }

  function setPose(name, t = 0.25) { if (name === pose) return; pose = name; since = 0; blend = t; if (t === 0) first = true; }
  update(0);
  const tris = () => { let n = 0; group.traverse(o => { if (o.isMesh) n += o.geometry.attributes.position.count / 3; }); return n; };
  return { group, setPose, update, tris, mats,
    parts: { hips, torso, head, hairBack, eyes, mouth, laptop, lid, armR: armR.up, elbowR: armR.el, armL: armL.up, elbowL: armL.el, legR: legs[0].hip, kneeR: legs[0].knee, legL: legs[1].hip, kneeL: legs[1].knee } };
}
