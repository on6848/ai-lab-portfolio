// 広報 Grok（xAI、未接続）のローポリ 3D モデル。形は agents.json の look（id: grok）に従う。
// 造形は独自：公式のキャラクターは無く、Grok のコンパニオン（Ani・Rudi など）も参考にしない。ロゴは使わない。
// 細身で頭身の高い 2 本足の人型。横長の黒い頭の前面が表示面で、白い目と口が表情を変える（通常・喜び・話す・驚き）。
// 頭の片側に跳ねた白い髪束、首に白いスカーフ（端が後ろへなびく）。右手にスマートフォン、左手は空けて身振り・書類・掲示の紙に使う。
// 単位：高さ = 1（作った後に 1 へ正規化）。原点は足元の中心、正面は +Z。研究所では group.scale で実寸に合わせる（copilot.js・dot.js と同じ形の部品）。
// 使い方：const g = makeGrok(THREE); scene.add(g.group); g.setPose('phone', 0.2); 毎フレーム g.update(dt, speed)
// 姿勢：stand（待機。ときどきスマートフォンを見る）・phone（スマートフォンを確かめる）・joy（情報を見つけて跳ねて喜ぶ）・talk（身振りを付けて話す）
//       post（左手の紙を掲示板に貼る）・walk（弾む大股の歩き）・sit（座ってスマートフォンを見る）・wave（左手を振る）
//       研究所の既存の呼び名も受け付ける：idle→stand、type・work→phone、happy→joy
// update(dt, speed)：speed は移動の速さ（m/s、研究所の実寸）。walk の足の周期は 歩幅 ÷ 速さ で決め、速さ 0 なら足を止める（LAB-SPEC-gait.md）。
// 持ち物の取り付け位置（LAB-SPEC-gait.md「書類・荷物の持ち方」）：parts.handR（スマートフォン、常に持つ）、parts.holdL（書類を持たせる左手の位置。研究所の書類はここへ add する）。
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function makeGrok(THREE, opts = {}) {
  const COL = { body: 0x1a1a1a, dark: 0x2a2a2a, white: 0xf4f4f2, screen: 0x0b0b0c, face: 0xffffff, phone: 0xf4f4f2, pscr: 0x9fb4c8, paper: 0xfffdf6, ...opts.colors };
  const STRIDE = opts.stride ?? 0.5;   // 1 歩の長さ（m、研究所の実寸）。足が床で滑って見えたらここを調整する
  const mats = {}, GLOW = { face: 0.9, pscr: 0.6 };
  const mat = k => mats[k] ??= new THREE.MeshLambertMaterial({ color: COL[k], flatShading: true, emissive: GLOW[k] ? COL[k] : 0, emissiveIntensity: GLOW[k] || 0 });
  const grp = (par, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); par.add(g); return g; };
  const box = (par, k, w, h, d, x = 0, y = 0, z = 0, r = [0, 0, 0]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(k)); m.position.set(x, y, z); m.rotation.set(...r); m.castShadow = true; par.add(m); return m; };
  // 角を落とした箱（3 方向に重ねた箱）。ローポリの丸み
  const cbox = (par, k, w, h, d, x, y, z, c) => { box(par, k, w, h - 2 * c, d - 2 * c, x, y, z); box(par, k, w - 2 * c, h, d - 2 * c, x, y, z); box(par, k, w - 2 * c, h - 2 * c, d, x, y, z); };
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
      const mesh = new THREE.Mesh(mergeGeometries(geometries), material);
      mesh.castShadow = true; g.add(mesh);
    }
  };

  const group = new THREE.Group(); group.name = 'grok';
  const inner = grp(group);
  const HIP = 0.44, TH = 0.22, SH = 0.2;   // 腰の高さ、腿と脛の長さ
  const hips = grp(inner, 0, HIP, 0);
  // ---- 脚：腿・膝・脛・靴（靴だけ白で、歩幅を遠目でも読めるようにする） ----
  const legs = [-1, 1].map(s => {
    const hip = grp(hips, s * 0.065, 0, 0); box(hip, 'body', 0.075, TH, 0.085, 0, -TH / 2, 0);
    const knee = grp(hip, 0, -TH, 0); box(knee, 'body', 0.065, SH, 0.075, 0, -SH / 2, 0);
    const foot = grp(knee, 0, -SH, 0); cbox(foot, 'white', 0.085, 0.045, 0.15, 0, -0.0, 0.03, 0.012);
    return { hip, knee, foot }; });
  // ---- 胴：上が広い台形の上着。スカーフ ----
  const torso = grp(hips, 0, 0, 0);
  box(torso, 'dark', 0.2, 0.07, 0.13, 0, 0.03, 0);                  // 腰
  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.11, 0.26, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.62), mat('body'));
  chest.position.y = 0.19; chest.castShadow = true; torso.add(chest);
  box(torso, 'white', 0.17, 0.05, 0.13, 0, 0.335, 0.0);              // スカーフの首の巻き
  box(torso, 'white', 0.05, 0.1, 0.02, 0.04, 0.27, 0.075, [0, 0, 0.15]);   // 前に垂れる端
  const tail = grp(torso, -0.04, 0.33, -0.06);                       // 後ろへなびく端（揺らす）
  box(tail, 'white', 0.055, 0.025, 0.16, 0, 0, -0.08);
  // ---- 頭：横長の黒い箱、前面の表示面、白い髪束 ----
  const neck = grp(torso, 0, 0.36, 0); box(neck, 'dark', 0.06, 0.05, 0.06, 0, 0.02, 0);
  const head = grp(neck, 0, 0.05, 0);
  cbox(head, 'body', 0.36, 0.25, 0.25, 0, 0.125, 0, 0.03);
  box(head, 'screen', 0.29, 0.17, 0.01, 0, 0.12, 0.126);
  const tuft = grp(head, 0.09, 0.245, -0.02); tuft.rotation.z = -0.5;   // 片側に跳ねた髪束（左右非対称でシルエットを作る）
  for (const [i, h] of [[0, 0.11], [1, 0.08]]) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.035 - i * 0.008, h, 4), mat('white')); c.position.set(i * 0.045, h / 2 - 0.01, 0); c.rotation.z = -0.25 - i * 0.35; c.castShadow = true; tuft.add(c); }
  for (const s of [-1, 1]) box(head, 'dark', 0.02, 0.09, 0.09, s * 0.185, 0.12, 0);   // 側面の小さな突起（耳の位置）
  // 表情：目と口の組を切り替える。全て白く光る細い箱
  const face = grp(head, 0, 0.12, 0.132), F = (fn) => { const g = grp(face); fn(g); g.visible = false; return g; };
  const EYES = {
    open: F(g => { for (const s of [-1, 1]) box(g, 'face', 0.045, 0.06, 0.006, s * 0.07, 0.02, 0); }),
    happy: F(g => { for (const s of [-1, 1]) { box(g, 'face', 0.038, 0.012, 0.006, s * 0.07 - 0.013, 0.022, 0, [0, 0, 0.6]); box(g, 'face', 0.038, 0.012, 0.006, s * 0.07 + 0.013, 0.022, 0, [0, 0, -0.6]); } }),
    wide: F(g => { for (const s of [-1, 1]) box(g, 'face', 0.055, 0.075, 0.006, s * 0.07, 0.025, 0); }),
    down: F(g => { for (const s of [-1, 1]) box(g, 'face', 0.05, 0.022, 0.006, s * 0.07, 0.005, 0); }),   // スマートフォンを見下ろす目
  };
  const MOUTH = {
    line: F(g => box(g, 'face', 0.05, 0.01, 0.006, 0, -0.045, 0)),
    smile: F(g => { box(g, 'face', 0.05, 0.01, 0.006, 0, -0.05, 0); for (const s of [-1, 1]) box(g, 'face', 0.018, 0.01, 0.006, s * 0.03, -0.043, 0, [0, 0, s * 0.6]); }),
    open: F(g => box(g, 'face', 0.06, 0.035, 0.006, 0, -0.045, 0)),
    talk: F(g => box(g, 'face', 0.045, 0.03, 0.006, 0, -0.045, 0)),
  };
  // 見つけた印：頭の上に出る白い星（joy のときだけ）
  const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.04, 0), mat('face')); spark.position.set(-0.12, 0.33, 0.02); spark.visible = false; spark.userData.dyn = true; head.add(spark);
  // ---- 腕：上腕・肘・前腕・手。右手にスマートフォン、左手に掲示の紙 ----
  const UA = 0.16, FA = 0.15;
  const arms = [-1, 1].map(s => {
    const sh = grp(torso, s * 0.165, 0.3, 0); box(sh, 'body', 0.06, UA, 0.065, 0, -UA / 2, 0);
    const el = grp(sh, 0, -UA, 0); box(el, 'body', 0.055, FA, 0.06, 0, -FA / 2, 0);
    const hand = grp(el, 0, -FA, 0); box(hand, 'white', 0.06, 0.055, 0.06, 0, -0.025, 0);   // 白い手袋（手の動きを遠目で読めるようにする）
    return { sh, el, hand }; });
  const [armR, armL] = arms;   // x が負の側が右手（正面 +Z から見て左に見える）
  const phone = grp(armR.hand, 0, -0.06, 0.02);
  box(phone, 'phone', 0.07, 0.13, 0.016); box(phone, 'pscr', 0.056, 0.105, 0.004, 0, 0, 0.009);   // 白い本体と光る画面（黒い体の前で見えるようにする）
  const holdL = grp(armL.hand, 0, -0.06, 0.03);   // 研究所の書類の取り付け位置
  const paper = box(holdL, 'paper', 0.13, 0.17, 0.006, 0, -0.02, 0.01); paper.visible = false;

  for (const g of [torso, tail, head, tuft, ...legs.flatMap(l => [l.hip, l.knee, l.foot]), ...arms.flatMap(a => [a.sh, a.el, a.hand]), phone, ...Object.values(EYES), ...Object.values(MOUTH)]) bake(g);

  // 高さを 1 に正規化（髪束の先まで）
  inner.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(inner), K = 1 / bb.max.y; inner.scale.setScalar(K);

  // ---- 姿勢 ----
  const ALIAS = { idle: 'stand', type: 'phone', work: 'phone', happy: 'joy' };
  let pose = 'stand', time = 0, since = 1e9, blend = 0.25, first = true, ph = 0, expr = null;
  const J = ['hy', 'bz', 'by', 'hx', 'hz', 'nx', 'rSx', 'rSz', 'rE', 'lSx', 'lSz', 'lE', 'gL', 'gR', 'kL', 'kR', 'tail'];
  const cur = Object.fromEntries(J.map(k => [k, 0]));
  function targets(t, spd) {
    const D = Object.fromEntries(J.map(k => [k, 0])); let eyes = 'open', mouth = 'line', sp = false, pap = false;
    D.rSx = -0.55; D.rE = -1.0; D.lSz = 0.08; D.rSz = -0.08; D.tail = 0.15 * Math.sin(t * 2.2);
    const blink = (t % 4.1) < 0.12;
    if (pose === 'stand') { const look = Math.sin(t * 0.45) > 0.55;   // ときどきスマートフォンへ目を落とす
      D.by = 0.004 * Math.sin(t * 2); D.bz = 0.03 * Math.sin(t * 0.7); D.hz = 0.06 * Math.sin(t * 0.9);
      if (look) { D.rSx = -0.7; D.rE = -1.45; D.nx = 0.3; eyes = 'down'; } }
    else if (pose === 'phone') { const tap = (t % 1.3) < 0.15;
      D.rSx = -0.6; D.rSz = 0.25; D.rE = -1.95 + (tap ? 0.06 : 0); D.nx = 0.38; D.lSx = -0.35; D.lE = -1.2; D.lSz = -0.25; D.bz = 0.02 * Math.sin(t);
      eyes = (t % 5) > 4.2 ? 'wide' : 'down'; mouth = (t % 5) > 4.2 ? 'open' : 'line'; }   // 5 秒ごとに何かを見つけて目を見開く
    else if (pose === 'joy') { const h = Math.abs(Math.sin(t * 5.5));
      D.by = 0.09 * h; D.kL = D.kR = 0.5 * (1 - h); D.gL = D.gR = -0.25 * (1 - h);
      D.rSx = -2.6; D.rE = -0.3; D.rSz = -0.35; D.lSx = -2.5; D.lE = -0.3; D.lSz = 0.35 + 0.15 * Math.sin(t * 11); D.nx = -0.2; D.tail = 0.5 + 0.3 * Math.sin(t * 9);
      eyes = 'happy'; mouth = 'open'; sp = true; }
    else if (pose === 'talk') { const g = Math.sin(t * 3.2), g2 = Math.sin(t * 2.1 + 1);
      D.lSx = -0.9 - 0.35 * g; D.lE = -0.9 + 0.3 * g2; D.lSz = 0.35 + 0.2 * g2; D.rSx = -0.5; D.rE = -0.9;
      D.nx = 0.1 * Math.sin(t * 4.5); D.hy = 0.15 * g2; D.bz = 0.04 * g; D.by = 0.006 * Math.abs(Math.sin(t * 4));
      eyes = (t % 3) < 1.4 ? 'happy' : 'open'; mouth = Math.sin(t * 14) > 0 ? 'talk' : 'line'; }
    else if (pose === 'post') { const press = Math.max(0, Math.sin(t * 2.4));
      D.lSx = -2.0 - 0.15 * press; D.lE = -0.35 + 0.15 * press; D.lSz = -0.1; D.rSx = -0.2; D.rE = -0.5; D.nx = -0.15; D.hx = 0.04 * press;
      eyes = 'open'; mouth = 'smile'; pap = true; }
    else if (pose === 'walk') { const w = ph, s1 = Math.sin(w), c1 = Math.cos(w), go = Math.min(1, spd / 0.6);
      D.gL = 0.55 * s1 * go; D.gR = -0.55 * s1 * go; D.kL = Math.max(0, -c1) * 0.75 * go; D.kR = Math.max(0, c1) * 0.75 * go;
      D.by = 0.03 * Math.abs(c1) * go; D.bz = 0.06 * s1 * go; D.hy = 0.05 * s1 * go;   // 弾む大股、体を左右に揺らす
      D.lSx = -0.7 * s1 * go; D.lE = -0.35; D.lSz = 0.12; D.rSx = -0.45 + 0.2 * s1 * go; D.rE = -1.1; D.tail = 0.5 + 0.2 * Math.sin(w * 2);
      if (Math.sin(t * 0.5) > 0.7) { D.rSx = -0.7; D.rE = -1.5; D.nx = 0.3; eyes = 'down'; } else eyes = 'open';   // 歩きながらときどき画面を見る
      mouth = 'smile'; }
    else if (pose === 'sit') { D.gL = D.gR = -1.5; D.kL = D.kR = 1.5; D.by = -0.17; D.rSx = -0.6; D.rE = -1.5; D.nx = 0.35; D.lSx = -0.3; D.lE = -0.9; D.lSz = -0.25; eyes = 'down'; }
    else if (pose === 'wave') { D.lSx = -0.2; D.lSz = 2.5; D.lE = -0.4 + 0.35 * Math.sin(t * 9); D.hz = -0.1; eyes = 'happy'; mouth = 'smile'; }
    if (blink && eyes !== 'happy') eyes = 'down';
    return { D, eyes: expr?.eyes || eyes, mouth: expr?.mouth || mouth, sp, pap };
  }
  function update(dt = 1 / 60, speed = 0) {
    dt = Math.min(dt, 0.1); time += dt; since += dt;
    const spd = pose === 'walk' ? (speed > 0 ? speed : 0) : 0;
    ph += dt * Math.PI * spd / STRIDE;   // 1 周期で 2 歩（左右）。周期 ＝ 歩幅 ÷ 速さ
    const T = targets(time, spd), D = T.D, k = first ? 1 : 1 - Math.exp(-dt * (since < blend ? 3 / Math.max(blend, 1e-3) : 16));
    for (const n of J) cur[n] += (D[n] - cur[n]) * k;
    hips.position.y = HIP + cur.by; hips.rotation.set(0, cur.hy, cur.bz);
    torso.rotation.x = cur.hx; neck.rotation.set(cur.nx, 0, cur.hz);
    legs[1].hip.rotation.x = cur.gL; legs[0].hip.rotation.x = cur.gR; legs[1].knee.rotation.x = cur.kL; legs[0].knee.rotation.x = cur.kR;
    legs.forEach(l => { l.foot.rotation.x = -(l.hip.rotation.x + l.knee.rotation.x) * 0.6; });   // 靴の裏を床に向ける
    armR.sh.rotation.set(cur.rSx, 0, cur.rSz); armR.el.rotation.x = cur.rE; armL.sh.rotation.set(cur.lSx, 0, cur.lSz); armL.el.rotation.x = cur.lE;
    phone.rotation.x = 0; tail.rotation.set(0.25 + 0.2 * cur.tail, 0.4 * cur.tail, 0);
    for (const n in EYES) EYES[n].visible = n === T.eyes; for (const n in MOUTH) MOUTH[n].visible = n === T.mouth;
    spark.visible = T.sp; if (T.sp) { spark.rotation.y = time * 4; spark.scale.setScalar(0.8 + 0.4 * Math.abs(Math.sin(time * 6))); }
    paper.visible = T.pap;
    first = false; }
  function setPose(name, t = 0.25) { name = ALIAS[name] || name; if (name === pose) return; pose = name; since = 0; blend = t; if (t === 0) first = true; }
  // 表情だけを上書きする（null で姿勢の既定に戻す）。eyes：open・happy・wide・down、mouth：line・smile・open・talk
  const setFace = (eyes = null, mouth = null) => { expr = eyes || mouth ? { eyes, mouth } : null; };
  update(0);
  const tris = () => { let n = 0; group.traverse(o => { if (o.isMesh) n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; }); return n; };
  return { group, setPose, update, setFace, tris, mats, get pose() { return pose; },
    parts: { inner, hips, torso, head, face, neck, tail, tuft, spark, legs, armR: armR.sh, armL: armL.sh, handR: armR.hand, handL: armL.hand, phone, holdL, paper } };
}
