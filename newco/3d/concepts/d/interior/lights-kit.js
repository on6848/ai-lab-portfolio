// D 案の照明器具の部品（照明デザイナー、2026-12-07）。器具の 3D の造形と、実光源を使わない疑似照明
// 正本の計画：lab/concepts/d/lighting-plan.json（tools/gen_lighting.mjs が作る）。設計書：design/LIGHTING-DESIGN.md
// three.js は引数で受け取る（このファイルは 'three' を読まない）。kit.js の家具と同じく、白とマットな淡いグレーの本体に差し色を入れ、低ポリの箱と円柱で作る
//
// 器具 1 つ = 3 つの部分
//   body  ：器具の本体（頂点色の 1 つの形。消灯でも形が見える。材質は全器具で 1 つを共有）
//   emit  ：発光面（点灯で明るい色、消灯で灰色。材質は色と明るさごとに共有のプールから選ぶ）
//   beam  ：照射の効果（床・壁・机に落ちる光の面と光の筋。加算合成の薄い面。中心が明るく縁が 0 の頂点色）
// 原点：器具の取り付け点（天井の器具は天井の面、床置きの器具は床、机の器具は天板の上面）。opts.drop＝原点から光を受ける面までの下向きの距離（m）
// 向き：壁付けの器具は +z が正面（壁は -z 側）。group.rotation.y で向きを変える
//
// API
//   makeLight(THREE, type, opts) → { group, set(state), update(t), type }
//     state = { on: bool, level: 0〜1, color: '#hex', day: 0〜1 }。day＝周囲の昼の度合い（sky.js の skyAt().day）。昼は照射の面を弱め（最大 92 % 減）、白い床が白く飛ばないようにする。set は材質の差し替えと表示の切り替えのみ（毎フレーム呼べる）
//     update(t)：回転灯とキネティックアートの動き（t は秒）。動かない器具では何もしない
//   makeLightInstanced(THREE, type, items, opts) → { group, set(i, state), setAll(state), count }
//     数が多い器具（ダウンライト・足元灯など）を InstancedMesh 3 本（本体・発光面・照射）で描く。items = [{ x, y, z, ry, drop?, r? }]
//   LIGHT_TYPES：種類の一覧（名前・6 分類・既定の色と高さ）
import { K as KL0, AD } from '../palette.js';

// ---- 配色：design/ART-DIRECTION.md（代表 2026-12-07）に従い palette.js の AD のみを使う
// 本体＝白系（ホワイト・シルバー・アイボリー）、上品な金属＝シルバーとゴールド（アクセント）、明るい木材。差し色は AD のアクセント 4 色を小さい部品にだけ使う
// 意味のある色（非常灯の充電表示の赤・誘導灯の緑・回転灯の橙）は ART-DIRECTION.md の規則 5 により変えない
const W = AD.base.white, IV = AD.base.ivory, G = AD.base.silver, G2 = AD.base.silver, DK = AD.ink, WD = AD.sub.wood,
  YL = AD.accent.gold, BL = AD.accent.blue, GN = AD.accent.green, OR = AD.accent.coral, RD = '#d9483b', OFF = '#a7abb0';   // 消灯の発光面：無彩色の灰色
// 光の色：palette.js の K（色温度）の色相を保ち、彩度（HSV）を 15 % 以下に抑えた白に近い色にする（ART-DIRECTION.md「照明」。15 % は同書の置き値）
// 白い壁と家具が黄・青・紫に染まらず、夜も点灯した室内が白基調と分かる
export function soft(hex, smax = 0.15) {
  const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255], mx = Math.max(...c), mn = Math.min(...c), s = mx ? (mx - mn) / mx : 0;
  if (s <= smax) return hex;
  const k = smax / s, o = c.map(v => Math.round(mx - (mx - v) * k));   // 明度（最大値）を保ち、最大値との差を縮める
  return '#' + o.map(v => v.toString(16).padStart(2, '0')).join('');
}
// 色温度の順を保つため、上限の彩度を段階に分ける（2700 K 15 %・3000 K 12 %・3500 K 9 %・4000 K 6 %・寒色 6 %。いずれも置き値）
const SMAX = { k2700: 0.15, k3000: 0.12, k3500: 0.09, k4000: 0.06, k5000: 0.05, k6500: 0.06, paleBlue: 0.08, champagne: 0.12 };
export const KL = Object.fromEntries(Object.entries(KL0).map(([k, v]) => [k, soft(v, SMAX[k] ?? 0.15)]));
// 安全・警告の色（意味のある色）：誘導灯の緑・回転灯の橙。彩度を抑えない
export const SAFE = { exit: '#4fbf7a', beacon: '#f2a03a', alarm: RD };

// ---- 種類の一覧。cat＝代表の原文の 6 分類（arch 建築照明・work 執務照明・mood 空間演出照明・show 展示照明・mech 機械設備照明・out 屋外・景観照明）
// color＝既定の光の色（palette.js の K）、drop＝原点から照らす面までの既定の距離（確認ページと計画の既定値）、mount＝取り付け（ceil 天井・wall 壁・floor 床・desk 机・item 家具）
export const LIGHT_TYPES = {
  ceiling:    { name: '天井照明（面）',           cat: 'work', color: KL.k5000, drop: 2.8, mount: 'ceil' },
  downlight:  { name: 'ダウンライト',             cat: 'arch', color: KL.k4000, drop: 2.8, mount: 'ceil' },
  line:       { name: 'ライン照明',               cat: 'work', color: KL.k5000, drop: 2.6, mount: 'ceil' },
  pendant:    { name: 'ペンダントライト',         cat: 'mood', color: KL.k3000, drop: 2.0, mount: 'ceil' },
  chandelier: { name: 'シャンデリア',             cat: 'mood', color: KL.k3000, drop: 2.6, mount: 'ceil' },
  desk:       { name: 'デスクライト',             cat: 'work', color: KL.k4000, drop: 0,   mount: 'desk' },
  reading:    { name: '読書灯',                   cat: 'work', color: KL.k3000, drop: 0,   mount: 'floor' },
  floor:      { name: 'フロアランプ',             cat: 'mood', color: KL.k2700, drop: 0,   mount: 'floor' },
  bracket:    { name: '壁面照明（ブラケット）',   cat: 'arch', color: KL.k3000, drop: 1.8, mount: 'wall' },
  cove:       { name: '間接照明（コーブ）',       cat: 'arch', color: KL.k3000, drop: 2.6, mount: 'wall' },
  foot:       { name: '足元灯',                   cat: 'arch', color: KL.k2700, drop: 0.3, mount: 'wall' },
  shelf:      { name: '棚の中の照明',             cat: 'arch', color: KL.k3500, drop: 0.35, mount: 'item' },
  showcase:   { name: 'ショーケース照明',         cat: 'show', color: KL.k4000, drop: 0.5, mount: 'item' },
  spot:       { name: 'スポットライト',           cat: 'show', color: KL.k4000, drop: 2.6, mount: 'ceil' },
  track:      { name: '展示用のレール照明',       cat: 'show', color: KL.k4000, drop: 2.6, mount: 'ceil' },
  highbay:    { name: '工業用の照明（高天井用）', cat: 'mech', color: KL.k5000, drop: 3.4, mount: 'ceil' },
  task:       { name: '実験用の作業灯',           cat: 'mech', color: KL.k6500, drop: 0,   mount: 'desk' },
  elevator:   { name: 'エレベーターの中の照明',   cat: 'arch', color: KL.k4000, drop: 2.4, mount: 'ceil' },
  emergency:  { name: '非常灯',                   cat: 'arch', color: '#ffffff', drop: 2.8, mount: 'ceil' },
  exit:       { name: '誘導灯',                   cat: 'arch', color: SAFE.exit, drop: 2.2, mount: 'wall' },
  beacon:     { name: '警告灯（回転灯）',         cat: 'mech', color: SAFE.beacon, drop: 0.9, mount: 'item' },
  street:     { name: '街灯',                     cat: 'out',  color: KL.k3500, drop: 0,   mount: 'floor' },
  garden:     { name: '植栽の照明',               cat: 'out',  color: KL.k3500, drop: 0,   mount: 'floor' },
  underwater: { name: '水中照明',                 cat: 'out',  color: '#cfeaf2', drop: 0,  mount: 'floor' },
  flood:      { name: '建築のライトアップ用の投光器', cat: 'out', color: KL.k4000, drop: 0, mount: 'floor' },
  kinetic:    { name: '発光するキネティックアート', cat: 'mood', color: KL.paleBlue, drop: 6, mount: 'ceil' },
};

// ---- 形の集め役：箱・角を落とした箱・円柱・球を頂点色つきで 1 つの形にまとめる（y は部品の中心）
function Parts(THREE) {
  const p = [], n = [], c = [], col = new THREE.Color(), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const add = (g, color, x, y, z, rx = 0, ry = 0, rz = 0, s) => {
    const h = g.index ? g.toNonIndexed() : g; m4.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s || new THREE.Vector3(1, 1, 1)); h.applyMatrix4(m4); h.computeVertexNormals();
    const P = h.attributes.position.array, N = h.attributes.normal.array; col.set(color);
    for (let i = 0; i < P.length; i++) { p.push(P[i]); n.push(N[i]); } for (let i = 0; i < P.length / 3; i++) c.push(col.r, col.g, col.b);
    g.dispose(); if (h !== g) h.dispose();
  };
  return {
    box: (x, y, z, w, h, d, color, rx, ry, rz) => add(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz),
    // 角を少し落とした箱（面取り b）。Good Job! の柔らかい箱の輪郭
    rbox: (x, y, z, w, h, d, color, b = 0.02, ry = 0) => {
      const s = new THREE.Shape(); const hw = w / 2 - b, hd = d / 2 - b; s.moveTo(-hw, -hd); s.lineTo(hw, -hd); s.lineTo(hw, hd); s.lineTo(-hw, hd); s.lineTo(-hw, -hd);
      const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, h - 2 * b), bevelEnabled: true, bevelSegments: 1, bevelSize: b, bevelThickness: b, curveSegments: 1 });
      g.translate(0, 0, -(h - 2 * b) / 2); g.rotateX(-Math.PI / 2); add(g, color, x, y, z, 0, ry, 0);
    },
    cyl: (x, y, z, rt, rb, h, seg, color, rx, ry, rz) => add(new THREE.CylinderGeometry(rt, rb, h, seg || 10), color, x, y, z, rx, ry, rz),
    ball: (x, y, z, r, color, sy = 1) => add(new THREE.SphereGeometry(r, 10, 6), color, x, y, z, 0, 0, 0, new THREE.Vector3(1, sy, 1)),
    torus: (x, y, z, r, t, color, rx = Math.PI / 2) => add(new THREE.TorusGeometry(r, t, 5, 16), color, x, y, z, rx),
    empty: () => p.length === 0,
    build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; },
  };
}

// ---- 照射の面の形（単位の大きさ。中心 1・縁 0 の頂点色。加算合成で「中心が明るく縁が暗い光のたまり」になる）
function beamGeo(THREE, kind, arg) {
  let g;
  const shade = (f) => { const P = g.attributes.position, c = new Float32Array(P.count * 4); for (let i = 0; i < P.count; i++) { const v = Math.max(0, f(P.getX(i), P.getY(i), P.getZ(i))); c[i * 4] = c[i * 4 + 1] = c[i * 4 + 2] = 1; c[i * 4 + 3] = v; } g.setAttribute('color', new THREE.BufferAttribute(c, 4)); };   // 2026-12-08：明暗を不透明度（RGBA の A）に持たせる。加算合成の器具（makeLight）は SrcAlpha×色で以前と同じ見え方、画面への組み込み（makeLightBatch）は通常の合成で白く飛ばない
  switch (kind) {
    case 'disc': g = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2); shade((x, y, z) => 1 - Math.hypot(x, z)); break;                    // 床の円（楕円は scale）
    case 'ring': g = new THREE.RingGeometry(0.55, 1, 20, 2).rotateX(-Math.PI / 2); shade((x, y, z) => { const r = Math.hypot(x, z); return 1 - Math.abs(r - 0.78) / 0.23; }); break;   // 水面の輪
    case 'fan': { const a = arg || Math.PI; g = new THREE.CircleGeometry(1, 12, -Math.PI / 2 - a / 2, a).rotateX(-Math.PI / 2); shade((x, y, z) => 1 - Math.hypot(x, z)); break; }   // +z へ開く扇形
    case 'strip': g = new THREE.PlaneGeometry(1, 1, 2, 2).rotateX(-Math.PI / 2); shade((x, y, z) => (1 - 2 * Math.abs(z)) * (1 - Math.max(0, 2 * Math.abs(x) - 0.8) / 0.2 * 0.6)); break;   // 長い帯（x が長さ）
    case 'wallup': g = new THREE.PlaneGeometry(1, 1, 2, 2).translate(0, 0.5, 0); shade((x, y) => (1 - y) * (1 - Math.abs(2 * x) * 0.7)); break;       // 下が明るい壁の面（+z を向く）
    case 'walldown': g = new THREE.PlaneGeometry(1, 1, 2, 2).translate(0, -0.5, 0); shade((x, y) => (1 + y) * (1 - Math.abs(2 * x) * 0.7)); break;   // 上が明るく下へ消える壁の面
    case 'wallmid': g = new THREE.PlaneGeometry(1, 1, 2, 2); shade((x, y) => (1 - 2 * Math.abs(y)) * (1 - 2 * Math.abs(x))); break;                    // 中心が明るい壁の面
    case 'cone': g = new THREE.CylinderGeometry(0.08, 1, 1, 14, 1, true).translate(0, -0.5, 0); shade((x, y) => 0.15 + 0.85 * (1 + y)); break;        // 上の器具から下へ広がる光の筋
    case 'tube': g = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true).translate(0, 0.5, 0); shade((x, y) => 1 - y); break;                             // 下から照らす幹・柱の筋
  }
  return g;
}

// 共通パレットへの色の寄せ（lab/concepts/d/ad-remap.js）の対象から外す印。器具の色は AD と光の色で決めてあるため、寄せると発光面と光の面の色が変わる
const adSkip = m => { m.userData.ad = true; return m; };

// ---- 共有の置き場（THREE ごと）：形・材質のプール
const STORE = new WeakMap();
function store(THREE) {
  let s = STORE.get(THREE); if (s) return s;
  s = { body: new Map(), emit: new Map(), beam: new Map(), mat: new Map(),
    bodyMat: adSkip(new THREE.MeshLambertMaterial({ vertexColors: true })),
    offMat: adSkip(new THREE.MeshLambertMaterial({ color: OFF })) };
  STORE.set(THREE, s); return s;
}
// 照射の面の明るさの係数（置き値）。加算合成の重なりで白く飛ぶのを防ぎ、ART-DIRECTION.md の「過剰な発光を使わない」を守る
export const BEAM_GAIN = 0.55;
// 画面への組み込み（makeLightBatch）の光量（代表の指示 2026-12-08「最初の案は眩しすぎるので光量を調節して採用」。すべて置き値）
//   光の面：加算合成をやめ、通常の合成の淡い白。不透明度＝強さ a × BEAM_ALPHA、上限 BEAM_ALPHA_MAX。重なっても白へ近づくだけで白く飛ばない
//   発光面：明るさ（level）に EMIT_GAIN を掛ける
export const BEAM_ALPHA = 0.25, BEAM_ALPHA_MAX = 0.2, EMIT_GAIN = 0.7;
const FLAT = f => ['disc', 'fan', 'strip', 'ring'].includes(f.k) && !f.rx && (f.y || 0) <= 0.05;   // 床・机に落ちる水平の面。壁の面と天井の高さの面は、屋根と手前の壁を外した俯瞰では宙に浮くため描かない
// 床・壁に落ちる光の面の色：代表の指示（2026-12-07「白基調。白ベース。黄味は不要」）により、白い面に黄みを乗せないよう彩度を 2700 K で 6 %、3000 K 以上で 4 % に抑える（置き値）。
// 暖かさは器具の発光面（KL の色）で表す。意味のある色（SAFE）はそのまま
export function beamTint(color) {
  if (Object.values(SAFE).includes(color)) return color;
  return soft(color, color === KL.k2700 ? 0.06 : 0.04);
}
const q20 = v => Math.round(Math.max(0, Math.min(1, v)) * 20) / 20;   // 明るさを 0.05 刻みにして材質を共有する
function emitMat(THREE, color, level) {
  const S = store(THREE), key = 'e' + color + q20(level);
  let m = S.mat.get(key); if (!m) { const c = new THREE.Color(OFF).lerp(new THREE.Color(color), 0.35 + 0.65 * q20(level)); m = adSkip(new THREE.MeshBasicMaterial({ color: c })); S.mat.set(key, m); }
  return m;
}
function beamMat(THREE, color, k) {
  const S = store(THREE), key = 'b' + color + q20(k);
  let m = S.mat.get(key); if (!m) { m = new THREE.MeshBasicMaterial({ color: new THREE.Color(beamTint(color)).multiplyScalar(q20(k) * BEAM_GAIN), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); adSkip(m); S.mat.set(key, m); }
  return m;
}
function sharedBeam(THREE, kind, arg) { const S = store(THREE), key = kind + (arg || ''); let g = S.beam.get(key); if (!g) { g = beamGeo(THREE, kind, arg); S.beam.set(key, g); } return g; }

// ---- 器具ごとの造形（B＝本体、E＝発光面）と照射（o＝opts）。寸法は m
// fx は照射の面の並び：{ k 形, x, y, z 位置, s [sx, sy, sz] 大きさ, ry/rx 回転, a 強さ（0〜1）, arg 形の引数 }
const len = o => Math.max(0.6, Math.round((o.len || 2.4) * 2) / 2);
const SHAPE = {
  ceiling: {   // 面の天井照明：白い枠・乳白の発光面・吊りの細い線 2 本
    build(B, E) { B.rbox(0, -0.05, 0, 1.24, 0.08, 0.64, W, 0.02); B.box(0, -0.095, 0, 1.28, 0.012, 0.68, G); for (const x of [-0.45, 0.45]) B.cyl(x, 0.12, 0, 0.008, 0.008, 0.26, 4, DK); E.box(0, -0.104, 0, 1.12, 0.01, 0.52); },
    fx: o => [{ k: 'disc', y: -o.drop, s: [2.4 * o.r, 1, 1.7 * o.r], a: 0.55 }],
  },
  downlight: {   // ダウンライト：天井の白い縁・円い筒・発光の円
    build(B, E) { B.cyl(0, -0.01, 0, 0.17, 0.17, 0.02, 14, W); B.cyl(0, 0.06, 0, 0.12, 0.12, 0.12, 10, G); E.cyl(0, -0.022, 0, 0.11, 0.11, 0.006, 12); },
    fx: o => [{ k: 'disc', y: -o.drop, s: [1.2 * o.r, 1, 1.2 * o.r], a: 0.65 }, { k: 'cone', y: -0.03, s: [0.9 * o.r, o.drop - 0.05, 0.9 * o.r], a: 0.08 }],
  },
  line: {   // ライン照明：長い黒い枠の中に白い発光の帯・吊りの線 2 本・端の差し色の蓋
    build(B, E, o) { const L = len(o); B.rbox(0, -0.04, 0, L, 0.08, 0.12, DK, 0.015); for (const x of [-L / 2 + 0.01, L / 2 - 0.01]) B.box(x, -0.04, 0, 0.03, 0.085, 0.125, YL); for (const x of [-L * 0.35, L * 0.35]) B.cyl(x, 0.3, 0, 0.007, 0.007, 0.6, 4, DK); E.box(0, -0.083, 0, L - 0.08, 0.012, 0.07); },
    fx: o => [{ k: 'strip', y: -o.drop, s: [len(o) + 1.2, 1, 2.2 * o.r], a: 0.6 }],
  },
  pendant: {   // ペンダント：線・天井の丸い受け・差し色の円すいの笠・下に見える電球
    build(B, E, o) { const c = o.accent || GN; B.cyl(0, -0.02, 0, 0.07, 0.07, 0.03, 8, W); B.cyl(0, -0.48, 0, 0.008, 0.008, 0.9, 4, DK); B.cyl(0, -1.03, 0, 0.06, 0.3, 0.2, 12, c); B.cyl(0, -0.92, 0, 0.05, 0.05, 0.04, 8, W); E.ball(0, -1.14, 0, 0.075); E.cyl(0, -1.13, 0, 0.27, 0.27, 0.006, 12); },
    fx: o => [{ k: 'disc', y: -o.drop, s: [1.3 * o.r, 1, 1.3 * o.r], a: 0.75 }, { k: 'cone', y: -1.14, s: [0.75 * o.r, o.drop - 1.14, 0.75 * o.r], a: 0.1 }],
  },
  chandelier: {   // シャンデリア：中心の柱・2 段の輪・6 本の腕と白い小さな笠・金色の受け
    build(B, E) {
      B.cyl(0, -0.02, 0, 0.12, 0.12, 0.04, 10, W); B.cyl(0, -0.45, 0, 0.015, 0.015, 0.86, 5, DK); B.ball(0, -0.95, 0, 0.1, YL);
      for (const [y, r, n] of [[-0.95, 0.62, 6], [-0.62, 0.36, 4]]) { B.torus(0, y, 0, r, 0.018, YL);
        for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + (n === 4 ? 0.4 : 0), x = Math.cos(a) * r, z = Math.sin(a) * r; B.box(x / 2, y, z / 2, 0.02, 0.02, r, YL, 0, -a + Math.PI / 2); B.cyl(x, y + 0.05, z, 0.05, 0.08, 0.1, 8, W); E.cyl(x, y + 0.14, z, 0.035, 0.035, 0.1, 6); } }
      E.ball(0, -1.07, 0, 0.06);
    },
    fx: o => [{ k: 'disc', y: -o.drop, s: [3.2 * o.r, 1, 3.2 * o.r], a: 0.6 }, { k: 'disc', y: 0.0, s: [2.2 * o.r, 1, 2.2 * o.r], a: 0.35, rx: Math.PI }],
  },
  desk: {   // デスクライト：円い台・関節 2 つ（黄）・2 本の腕・青い笠。光は机の前方の楕円
    build(B, E) { B.cyl(0, 0.015, 0, 0.1, 0.11, 0.03, 12, W); B.ball(0, 0.04, 0, 0.03, YL); B.box(0, 0.22, -0.04, 0.025, 0.38, 0.025, W, -0.25); B.ball(0, 0.4, -0.09, 0.03, YL); B.box(0, 0.42, 0.05, 0.025, 0.025, 0.3, W, -0.15); B.cyl(0, 0.38, 0.2, 0.03, 0.09, 0.1, 10, BL); E.cyl(0, 0.33, 0.2, 0.08, 0.08, 0.005, 10); },
    fx: o => [{ k: 'disc', y: 0.005, z: 0.24, s: [0.45 * o.r, 1, 0.34 * o.r], a: 0.85 }],
  },
  reading: {   // 読書灯：重い円い台・細い柱・前へ張り出す腕・小さな円筒の頭（橙の差し色）
    build(B, E) { B.cyl(0, 0.02, 0, 0.16, 0.18, 0.04, 12, DK); B.cyl(0, 0.68, 0, 0.015, 0.015, 1.3, 6, W); B.box(0, 1.32, 0.22, 0.02, 0.02, 0.46, W); B.cyl(0, 1.27, 0.44, 0.05, 0.07, 0.12, 10, OR); E.cyl(0, 1.207, 0.44, 0.06, 0.06, 0.005, 10); },
    fx: o => [{ k: 'disc', y: 0.01 + (o.ty || 0), z: 0.6, s: [0.6 * o.r, 1, 0.5 * o.r], a: 0.8 }, { k: 'cone', y: 1.2, z: 0.44, s: [0.4 * o.r, 1.19 - (o.ty || 0), 0.4 * o.r], a: 0.08 }],
  },
  floor: {   // フロアランプ：木の 3 本脚・円筒の布の笠（光る）・上の縁
    build(B, E) { for (let i = 0; i < 3; i++) { const a = i * 2.094; B.box(Math.cos(a) * 0.1, 0.62, Math.sin(a) * 0.1, 0.03, 1.26, 0.03, WD, Math.sin(a) * 0.14, 0, -Math.cos(a) * 0.14); } B.cyl(0, 1.24, 0, 0.012, 0.012, 0.2, 4, DK); E.cyl(0, 1.42, 0, 0.22, 0.25, 0.32, 14); B.torus(0, 1.58, 0, 0.22, 0.012, W); },
    fx: o => [{ k: 'disc', y: 0.01, s: [1.3 * o.r, 1, 1.3 * o.r], a: 0.6 }, { k: 'tube', y: 1.58, s: [0.24, 0.9, 0.24], a: 0.12 }],
  },
  bracket: {   // 壁面照明：壁の板・上下に開いた半円筒の笠（光は上下の壁へ）
    build(B, E) { B.rbox(0, 0, 0.02, 0.16, 0.26, 0.04, G, 0.01); B.cyl(0, 0, 0.12, 0.1, 0.1, 0.24, 12, W); E.cyl(0, 0.121, 0.12, 0.085, 0.085, 0.005, 12); E.cyl(0, -0.121, 0.12, 0.085, 0.085, 0.005, 12); },
    fx: o => [{ k: 'wallup', y: 0.12, z: 0.005, s: [1.0 * o.r, 1.3, 1], a: 0.55 }, { k: 'walldown', y: -0.12, z: 0.005, s: [0.9 * o.r, Math.min(1.4, o.drop), 1], a: 0.45 }, { k: 'fan', y: -o.drop, z: 0.02, s: [1.0 * o.r, 1, 1.0 * o.r], a: 0.35 }],
  },
  cove: {   // 間接照明（コーブ）：壁・梁に付く白い受け皿（L 形）。光源は受け皿の中で見えず、天井と壁を照らす
    build(B, E, o) { const L = len(o); B.box(0, -0.08, 0.14, L, 0.03, 0.28, W); B.box(0, 0.0, 0.27, L, 0.14, 0.03, W); B.box(0, -0.1, 0.0, L, 0.06, 0.03, G); E.box(0, -0.05, 0.12, L - 0.1, 0.03, 0.05); },
    fx: o => [{ k: 'walldown', y: 0.3, z: 0.003, s: [len(o) + 0.6, 0.9, 1], a: 0.3, rx: Math.PI }, { k: 'strip', y: 0.32, z: 0.6, s: [len(o) + 0.6, 1, 1.2], a: 0.45 }, { k: 'walldown', y: -0.12, z: 0.003, s: [len(o) + 0.6, 1.6, 1], a: 0.35 }],
  },
  foot: {   // 足元灯：壁に埋めた小さな箱・下向きの庇・発光の帯（巾木・階段の蹴込みにも使う）
    build(B, E) { B.rbox(0, 0, 0.015, 0.24, 0.1, 0.03, G, 0.008); B.box(0, 0.035, 0.04, 0.22, 0.015, 0.05, W); E.box(0, -0.005, 0.032, 0.18, 0.035, 0.004); },
    fx: o => [{ k: 'fan', y: -o.drop + 0.005, z: 0.02, s: [0.9 * o.r, 1, 0.9 * o.r], a: 0.7 }, { k: 'walldown', y: -0.02, z: 0.003, s: [0.6, o.drop, 1], a: 0.3 }],
  },
  shelf: {   // 棚の中の照明：棚板の下の細い棒の器具（光は下の段と棚の正面へ）
    build(B, E, o) { const L = len(o) - 0.1; B.rbox(0, -0.015, 0, L, 0.03, 0.05, G, 0.008); E.box(0, -0.032, 0.005, L - 0.06, 0.004, 0.025); },
    fx: o => [{ k: 'strip', y: -o.drop, s: [len(o), 1, 0.5], a: 0.75 }, { k: 'walldown', y: -0.03, z: -0.02, s: [len(o), o.drop, 1], a: 0.35 }],
  },
  showcase: {   // ショーケース照明：ケースの上の白い庇・内側のライン器具 2 本・前の差し色の銘板
    build(B, E, o) { const L = len(o); B.rbox(0, 0.03, 0, L + 0.06, 0.06, 0.5, W, 0.015); B.box(0, 0.03, 0.26, L * 0.4, 0.04, 0.012, BL); E.box(0, -0.003, -0.12, L - 0.1, 0.006, 0.05); E.box(0, -0.003, 0.12, L - 0.1, 0.006, 0.05); },
    fx: o => [{ k: 'strip', y: -o.drop, s: [len(o), 1, 0.6], a: 0.9 }, { k: 'wallmid', y: -o.drop / 2, z: -0.25, s: [len(o), o.drop, 1], a: 0.25 }],
  },
  spot: {   // スポットライト：天井の台・U 字の腕・円筒の頭（opts.tilt で傾ける）。光は展示物に落ちる楕円と光の筋
    build(B, E, o) { const t = o.tilt || 0; B.cyl(0, -0.02, 0, 0.07, 0.07, 0.04, 10, W); B.box(0, -0.09, 0, 0.16, 0.02, 0.03, DK); for (const x of [-0.08, 0.08]) B.box(x, -0.14, 0, 0.015, 0.1, 0.03, DK);
      B.cyl(0, -0.2, 0, 0.065, 0.06, 0.2, 10, W, t); B.cyl(0, -0.2 + 0.08 * Math.cos(t), 0.08 * Math.sin(t) * -1, 0.068, 0.068, 0.03, 10, YL, t); E.cyl(0, -0.2 - 0.101 * Math.cos(t), 0.101 * Math.sin(t), 0.055, 0.055, 0.004, 10, t); },
    fx: o => { const t = o.tilt || 0, dz = Math.tan(t) * o.drop; return [{ k: 'disc', y: -o.drop, z: dz, s: [0.8 * o.r, 1, 0.8 * o.r / Math.max(0.5, Math.cos(t))], a: 0.95 }, { k: 'cone', y: -0.3, z: 0, s: [0.6 * o.r, o.drop - 0.3, 0.6 * o.r], rx: t, a: 0.12 }]; },
  },
  track: {   // レール照明：黒いレール・吊り具・小さなスポット 3 灯
    build(B, E, o) { const L = len(o); B.rbox(0, -0.02, 0, L, 0.04, 0.05, DK, 0.01); for (const x of [-L / 2 + 0.2, L / 2 - 0.2]) B.cyl(x, 0.15, 0, 0.006, 0.006, 0.3, 4, DK);
      for (const x of [-L / 3, 0, L / 3]) { B.box(x, -0.07, 0, 0.03, 0.06, 0.03, DK); B.cyl(x, -0.15, 0.03, 0.05, 0.045, 0.14, 10, W, 0.4); B.cyl(x, -0.09, 0.0, 0.052, 0.052, 0.02, 10, YL, 0.4); E.cyl(x, -0.215, 0.058, 0.042, 0.042, 0.004, 10, 0.4); } },
    fx: o => { const L = len(o), dz = Math.tan(0.4) * o.drop; return [-L / 3, 0, L / 3].map(x => ({ k: 'disc', x, y: -o.drop, z: dz, s: [0.65 * o.r, 1, 0.8 * o.r], a: 0.85 })); },
  },
  highbay: {   // 工業用の照明：鎖・黄の吊り具・濃いグレーの大きな釣鐘の笠・下の発光面・保護の格子
    build(B, E) { B.cyl(0, 0.2, 0, 0.012, 0.012, 0.4, 4, G2); B.box(0, 0.0, 0, 0.14, 0.06, 0.14, YL); B.cyl(0, -0.12, 0, 0.12, 0.14, 0.18, 12, DK); B.cyl(0, -0.33, 0, 0.16, 0.42, 0.26, 14, G); B.torus(0, -0.46, 0, 0.42, 0.02, G2);
      for (const a of [0, Math.PI / 2]) B.box(0, -0.47, 0, 0.82, 0.012, 0.012, G2, 0, a); E.cyl(0, -0.455, 0, 0.38, 0.38, 0.006, 14); },
    fx: o => [{ k: 'disc', y: -o.drop, s: [3.2 * o.r, 1, 3.2 * o.r], a: 0.6 }, { k: 'cone', y: -0.46, s: [2.2 * o.r, o.drop - 0.46, 2.2 * o.r], a: 0.07 }],
  },
  task: {   // 実験用の作業灯：作業台の縁に付ける黄のクランプ・太い腕 2 本・横長の箱形の LED の頭
    build(B, E) { B.box(0, 0.03, -0.02, 0.08, 0.1, 0.08, YL); B.box(0, 0.3, -0.02, 0.035, 0.5, 0.035, G2); B.ball(0, 0.56, -0.02, 0.035, YL); B.box(0, 0.58, 0.16, 0.035, 0.035, 0.36, G2); B.rbox(0, 0.56, 0.36, 0.34, 0.05, 0.14, W, 0.012); E.box(0, 0.533, 0.36, 0.3, 0.004, 0.1); },
    fx: o => [{ k: 'disc', y: 0.005, z: 0.38, s: [0.55 * o.r, 1, 0.4 * o.r], a: 0.95 }],
  },
  elevator: {   // エレベーターの中の照明：かごの天井の枠・4 枚の発光の板・壁の手すり（かごの寸法 2.2 × 2.6 m に合わせる）
    build(B, E) { B.box(0, -0.03, 0, 2.0, 0.05, 2.4, G); for (const [x, z] of [[-0.48, -0.58], [0.48, -0.58], [-0.48, 0.58], [0.48, 0.58]]) E.box(x, -0.058, z, 0.84, 0.006, 1.04); for (const x of [-0.98, 0.98]) B.cyl(x, -1.45, 0, 0.02, 0.02, 2.0, 6, G2, Math.PI / 2); },
    fx: o => [{ k: 'disc', y: -o.drop, s: [1.3 * o.r, 1, 1.5 * o.r], a: 0.7 }, { k: 'wallmid', y: -o.drop / 2, z: -1.2, s: [2.0, o.drop, 1], a: 0.3 }],
  },
  emergency: {   // 非常灯：天井の白い丸い台・赤い充電の点・円いレンズ（停電で点く）
    build(B, E) { B.cyl(0, -0.02, 0, 0.11, 0.12, 0.04, 12, W); B.cyl(0.08, -0.045, 0, 0.012, 0.012, 0.01, 6, RD); E.ball(0, -0.05, 0, 0.06, 0.6); },
    fx: o => [{ k: 'disc', y: -o.drop, s: [2.0 * o.r, 1, 2.0 * o.r], a: 0.5 }],
  },
  exit: {   // 誘導灯：白い枠の箱・緑の表示面（人の形の白い印）・壁から出る腕
    build(B, E) { B.rbox(0, 0, 0.06, 0.44, 0.2, 0.06, W, 0.012); B.box(0, 0.12, 0.02, 0.06, 0.04, 0.04, G); B.box(-0.08, 0, 0.0915, 0.04, 0.1, 0.004, W); B.box(0.08, 0, 0.0915, 0.12, 0.03, 0.004, W); E.box(0, 0, 0.091, 0.4, 0.16, 0.002); },
    fx: o => [{ k: 'wallmid', y: 0, z: 0.004, s: [1.1, 0.9, 1], a: 0.4 }, { k: 'fan', y: -o.drop, z: 0.05, s: [0.9, 1, 0.9], a: 0.25 }],
  },
  beacon: {   // 回転灯：黒い台・橙のドーム（中で回る反射板）。光は回る扇形
    build(B, E) { B.cyl(0, 0.03, 0, 0.09, 0.1, 0.06, 12, DK); E.cyl(0, 0.13, 0, 0.065, 0.075, 0.14, 12); E.ball(0, 0.2, 0, 0.065, 0.5); B.cyl(0, 0.13, 0, 0.012, 0.012, 0.16, 4, '#ffffff'); },
    fx: o => [{ k: 'fan', y: -o.drop, s: [2.6 * o.r, 1, 2.6 * o.r], arg: 0.7, a: 0.6, spin: 1 }, { k: 'fan', y: -o.drop, s: [2.6 * o.r, 1, 2.6 * o.r], arg: 0.7, a: 0.6, ry: Math.PI, spin: 1 }],
    spin: 3.2,
  },
  street: {   // 街灯：円い基礎・白い柱・差し色の帯・前へ出る腕・平たい灯具（高さ 4 m。props.js の街灯と同じ高さ）
    build(B, E) { B.cyl(0, 0.1, 0, 0.16, 0.2, 0.2, 10, G); B.cyl(0, 2.0, 0, 0.055, 0.07, 3.8, 8, W); B.cyl(0, 1.0, 0, 0.075, 0.075, 0.12, 8, BL); B.box(0, 3.88, 0.25, 0.06, 0.06, 0.6, W); B.rbox(0, 3.86, 0.6, 0.42, 0.1, 0.3, W, 0.02); E.box(0, 3.808, 0.6, 0.34, 0.006, 0.22); },
    fx: o => [{ k: 'disc', y: 0.02, z: 0.6, s: [4.2 * o.r, 1, 4.2 * o.r], a: 0.5 }, { k: 'cone', y: 3.8, z: 0.6, s: [2.4 * o.r, 3.78, 2.4 * o.r], a: 0.06 }],
  },
  garden: {   // 植栽の照明：地面に刺す濃い緑の小さな投光器（上向き）。光は幹と葉を下から照らす筋と足元の円
    build(B, E) { B.box(0, 0.08, 0, 0.02, 0.16, 0.02, DK); B.cyl(0, 0.2, 0.02, 0.06, 0.05, 0.12, 10, GN, -0.35); E.cyl(0, 0.26, 0.04, 0.05, 0.05, 0.004, 10, -0.35); },
    fx: o => [{ k: 'tube', y: 0.05, z: 0.6, s: [0.45 * o.r, 3.2 * o.r, 0.45 * o.r], a: 0.4 }, { k: 'disc', y: 0.01, z: 0.4, s: [0.9 * o.r, 1, 0.9 * o.r], a: 0.4 }],
  },
  underwater: {   // 水中照明：水底の白い円い器具・格子・発光のレンズ（opts.ty＝水面までの高さ）。光は水面の円と輪
    build(B, E) { B.cyl(0, 0.04, 0, 0.18, 0.2, 0.08, 12, W); for (const a of [0, Math.PI / 2]) B.box(0, 0.085, 0, 0.32, 0.01, 0.015, G2, 0, a); E.cyl(0, 0.081, 0, 0.15, 0.15, 0.004, 12); },
    fx: o => [{ k: 'disc', y: (o.ty || 0.4) + 0.01, s: [1.6 * o.r, 1, 1.6 * o.r], a: 0.45 }, { k: 'ring', y: (o.ty || 0.4) + 0.015, s: [2.4 * o.r, 1, 2.4 * o.r], a: 0.3 }, { k: 'cone', y: (o.ty || 0.4), s: [1.2 * o.r, (o.ty || 0.4) - 0.08, 1.2 * o.r], a: 0.1, rx: Math.PI }],
  },
  flood: {   // 投光器：グレーの台・黄の腕・上を向いた白い箱の灯具（光は前方 opts.dist m の壁を下から照らす）
    build(B, E) { B.rbox(0, 0.05, 0, 0.36, 0.1, 0.3, G, 0.02); for (const x of [-0.17, 0.17]) B.box(x, 0.2, 0, 0.03, 0.24, 0.05, YL); B.rbox(0, 0.3, 0.02, 0.32, 0.22, 0.12, W, 0.02); B.box(0, 0.3, 0.02, 0.34, 0.24, 0.02, W, -0.9); E.box(0, 0.34, 0.08, 0.26, 0.16, 0.004, -0.9); },
    fx: o => [{ k: 'wallup', y: 0.02, z: o.dist || 1.2, s: [2.6 * o.r, 7 * o.r, 1], a: 0.55, ry: Math.PI }, { k: 'fan', y: 0.02, z: 0.1, s: [(o.dist || 1.2) + 0.4, 1, (o.dist || 1.2) + 0.4], arg: 1.2, a: 0.3 }],
  },
  kinetic: {   // キネティックアート：天井の白い輪・細い線で吊った 12 枚の発光の円盤（高さが波のように変わる。update で回る）
    build(B, E) { B.torus(0, 0, 0, 1.5, 0.05, W); B.cyl(0, 0.0, 0, 0.18, 0.18, 0.08, 12, G);
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, x = Math.cos(a) * 1.5, z = Math.sin(a) * 1.5, h = 1.0 + 0.8 * Math.sin(i * 1.3); B.cyl(x, -h / 2, z, 0.005, 0.005, h, 3, DK); E.cyl(x, -h - 0.03, z, 0.2, 0.2, 0.04, 10); B.cyl(x, -h, z, 0.21, 0.21, 0.015, 10, W); }
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.26, x = Math.cos(a) * 0.8, z = Math.sin(a) * 0.8, h = 2.2 + 0.4 * Math.cos(i * 2); B.cyl(x, -h / 2, z, 0.005, 0.005, h, 3, DK); E.ball(x, -h - 0.1, z, 0.12); } },
    fx: o => [{ k: 'disc', y: -o.drop, s: [3.5 * o.r, 1, 3.5 * o.r], a: 0.45 }, { k: 'ring', y: -o.drop + 0.01, s: [2.6 * o.r, 1, 2.6 * o.r], a: 0.35, spin: 1 }],
    spin: 0.25, sway: 1,
  },
};

// 種類ごとの本体と発光面の形（共有）。line などの長さのある器具は長さ 0.5 m 刻みで共有する
function geos(THREE, type, o) {
  const S = store(THREE), key = type + '|' + (['line', 'cove', 'shelf', 'showcase', 'track'].includes(type) ? len(o) : '') + '|' + (o.tilt || 0) + '|' + (o.accent || '');
  let g = S.body.get(key);
  if (!g) { const B = Parts(THREE), E = Parts(THREE); SHAPE[type].build(B, E, o); g = { body: B.build(), emit: E.build() }; S.body.set(key, g); }
  return g;
}
function opts(type, o = {}) { const T = LIGHT_TYPES[type]; return { r: 1, ...o, drop: o.drop ?? T.drop, color: o.color || T.color }; }

export function makeLight(THREE, type, o0 = {}) {
  if (!SHAPE[type]) throw new Error('照明器具の種類が無い：' + type);
  const o = opts(type, o0), S = store(THREE), g = geos(THREE, type, o), group = new THREE.Group();
  group.name = 'light:' + type; group.userData.light = { type, ...o0 };
  const body = new THREE.Mesh(g.body, S.bodyMat), emit = new THREE.Mesh(g.emit, S.offMat);
  group.add(body, emit);
  const spinner = new THREE.Group(); group.add(spinner);
  const beams = SHAPE[type].fx(o).map(f => {
    const m = new THREE.Mesh(sharedBeam(THREE, f.k, f.arg), beamMat(THREE, o.color, f.a)); m.position.set(f.x || 0, f.y || 0, f.z || 0); m.scale.set(...(f.s || [1, 1, 1]));
    if (f.rx) m.rotation.x = f.rx; if (f.ry) m.rotation.y = f.ry; m.renderOrder = 2; m.userData.a = f.a; m.visible = false; m.frustumCulled = false;
    (f.spin ? spinner : group).add(m); return m;
  });
  let state = { on: false, level: 1, color: o.color, day: 0 };
  const set = (st = {}) => {
    state = { ...state, ...st }; const on = state.on && state.level > 0.02;
    emit.material = on ? emitMat(THREE, state.color, state.level) : S.offMat;
    for (const m of beams) { m.visible = on && m.userData.a > 0; if (m.visible) m.material = beamMat(THREE, state.color, m.userData.a * state.level * (1 - 0.92 * state.day)); }
  };
  const sp = SHAPE[type].spin || 0, sway = SHAPE[type].sway;
  const update = sp ? (t) => { if (!state.on) return; spinner.rotation.y = t * sp; if (sway) { emit.rotation.y = body.rotation.y = t * sp; emit.position.y = body.position.y = 0.08 * Math.sin(t * 0.9); } } : () => {};
  set(state);
  return { group, set, update, type, get state() { return state; } };
}

// ---- 数の多い器具を InstancedMesh で描く（本体・発光面・照射の面を各 1 回の描画）。照射の面は種類の 1 つ目の形のみ使う
export function makeLightInstanced(THREE, type, items, o0 = {}) {
  const o = opts(type, o0), S = store(THREE), g = geos(THREE, type, o), n = items.length, group = new THREE.Group();
  const f = SHAPE[type].fx(o)[0];
  const body = new THREE.InstancedMesh(g.body, S.bodyMat, n);
  const emit = new THREE.InstancedMesh(g.emit, adSkip(new THREE.MeshBasicMaterial({ color: '#ffffff' })), n);
  const beam = new THREE.InstancedMesh(sharedBeam(THREE, f.k, f.arg), adSkip(new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })), n);
  beam.renderOrder = 2; body.frustumCulled = emit.frustumCulled = beam.frustumCulled = false;
  const m4 = new THREE.Matrix4(), m5 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), c = new THREE.Color(), off = new THREE.Color(OFF);
  items.forEach((it, i) => {
    q.setFromAxisAngle(up, it.ry || 0); m4.compose(new THREE.Vector3(it.x, it.y, it.z), q, one); body.setMatrixAt(i, m4); emit.setMatrixAt(i, m4);
    const dr = it.drop ?? o.drop, r = it.r ?? o.r, fi = SHAPE[type].fx({ ...o, drop: dr, r })[0];
    m5.compose(new THREE.Vector3(fi.x || 0, fi.y || 0, fi.z || 0), new THREE.Quaternion(), new THREE.Vector3(...fi.s)); beam.setMatrixAt(i, m4.clone().multiply(m5));
  });
  const st = items.map(() => ({ on: false, level: 1, color: o.color, day: 0 }));
  const paint = (i) => { const s = st[i], on = s.on && s.level > 0.02;
    emit.setColorAt(i, on ? c.copy(off).lerp(new THREE.Color(s.color), 0.35 + 0.65 * s.level) : off);
    beam.setColorAt(i, on ? c.set(beamTint(s.color)).multiplyScalar(f.a * s.level * (1 - 0.92 * s.day) * BEAM_GAIN) : c.setRGB(0, 0, 0)); };
  const flush = () => { emit.instanceColor.needsUpdate = true; beam.instanceColor.needsUpdate = true; };
  items.forEach((_, i) => paint(i)); flush();
  group.add(body, emit, beam); group.name = 'lights:' + type;
  return { group, count: n,
    set(i, s) { Object.assign(st[i], s); paint(i); flush(); },
    setAll(s) { for (let i = 0; i < n; i++) { Object.assign(st[i], s); paint(i); } flush(); } };
}

// ---- 計画の全器具を、形の種類ごとの InstancedMesh にまとめて描く（画面への組み込み用）
// list = [{ type, x, y, z, ry, o: opts, body: false（本体と発光面を描かない）, bodyAt: { x, y, z, ry }（本体と発光面だけ別の位置・向きに置く。光の面は x,y,z のまま） }]
// 描画の回数＝形の種類の数 ×（本体 1＋発光面 1＋光の面の数）。noCone：光の筋（cone・tube）を省く（性能）
// 戻り値：{ group, set(i, state), count }。state は makeLight と同じ { on, level, color, day }
export function makeLightBatch(THREE, list, { noCone = false, flatOnly = false } = {}) {
  const S = store(THREE), group = new THREE.Group(), groups = new Map();
  group.name = 'lights:batch';
  list.forEach((it, i) => { const o = opts(it.type, it.o), g = geos(THREE, it.type, o), key = it.type + '|' + [...S.body.entries()].find(([, v]) => v === g)[0];
    if (!groups.has(key)) groups.set(key, { type: it.type, g, idx: [] }); groups.get(key).idx.push(i); });
  const m4 = new THREE.Matrix4(), m5 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1, 1, 1), zero = new THREE.Matrix4().makeScale(0, 0, 0), c = new THREE.Color(), off = new THREE.Color(OFF);
  const ref = list.map(() => ({ emit: null, ei: 0, beams: [] })), st = list.map(it => ({ on: false, level: 1, color: opts(it.type, it.o).color, day: 0 }));
  const addMat = a => { const m = adSkip(new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true, transparent: true, opacity: Math.min(BEAM_ALPHA_MAX, a * BEAM_ALPHA), depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.userData.op = m.opacity; return m; };
  for (const { type, g, idx } of groups.values()) {
    const n = idx.length, body = new THREE.InstancedMesh(g.body, S.bodyMat, n), emit = new THREE.InstancedMesh(g.emit, adSkip(new THREE.MeshBasicMaterial({ color: '#ffffff' })), n);
    const fx0 = SHAPE[type].fx(opts(type, list[idx[0]].o)), beams = fx0.map((f, b) => (noCone && (f.k === 'cone' || f.k === 'tube')) || (flatOnly && !FLAT(f)) ? null : new THREE.InstancedMesh(sharedBeam(THREE, f.k, f.arg), addMat(f.a), n));
    idx.forEach((li, j) => { const it = list[li], o = opts(type, it.o), A = it.bodyAt || it;
      m4.compose(new THREE.Vector3(A.x, A.y, A.z), q.setFromEuler(e.set(0, A.ry || 0, 0)), one); body.setMatrixAt(j, it.body === false ? zero : m4); emit.setMatrixAt(j, it.body === false ? zero : m4); emit.setColorAt(j, off);
      m4.compose(new THREE.Vector3(it.x, it.y, it.z), q.setFromEuler(e.set(0, it.ry || 0, 0)), one);
      SHAPE[type].fx(o).forEach((f, b) => { const B = beams[b]; if (!B) return; m5.compose(new THREE.Vector3(f.x || 0, f.y || 0, f.z || 0), new THREE.Quaternion().setFromEuler(new THREE.Euler(f.rx || 0, f.ry || 0, 0)), new THREE.Vector3(...(f.s || [1, 1, 1])));
        const mm = m4.clone().multiply(m5); B.setMatrixAt(j, zero); B.setColorAt(j, c.setRGB(1, 1, 1)); if (it.beam !== false) ref[li].beams.push([B, j, f.a, mm]); else B.setMatrixAt(j, zero); });
      ref[li].emit = emit; ref[li].ei = j; });
    for (const m of [body, emit, ...beams.filter(Boolean)]) { m.frustumCulled = false; group.add(m); }
    beams.forEach(B => { if (B) B.renderOrder = 2; });
  }
  const dirty = new Set();
  return { group, count: list.length,
    set(i, s) { const t = Object.assign(st[i], s), r = ref[i], on = t.on && t.level > 0.02;
      r.emit.setColorAt(r.ei, on ? c.copy(off).lerp(new THREE.Color(t.color), 0.35 + 0.65 * t.level * EMIT_GAIN) : off); dirty.add(r.emit);
      for (const [B, j, a, mm] of r.beams) { const bv = on && t.beam !== false; B.setMatrixAt(j, bv ? mm : zero); if (bv) B.setColorAt(j, c.set(beamTint(t.color))); dirty.add(B); } },   // 光の面：点灯（かつ beam が false でない）ときだけ置く。色は白に近い光の色、強さは材質の不透明度
    flush() { for (const m of dirty) { if (m.instanceColor) m.instanceColor.needsUpdate = true; m.instanceMatrix.needsUpdate = true; } dirty.clear(); },
    // 昼（光の面がほぼ見えない）は光の面の描画を止める（加算合成の面の塗りを省く）
    showBeams(v, day = 0) { for (const m of group.children) if (m.renderOrder === 2) { m.visible = v; if (m.material.userData.op != null) m.material.opacity = m.material.userData.op * Math.max(0, 1 - day); } },   // day：昼の度合い。夕方は光の面を薄くする
    get draws() { return group.children.filter(m => m.visible).length; } };
}

// 三角形の数（性能の見積もりに使う）：種類ごとの本体・発光面・照射の面の合計
export function triangles(THREE, type, o0 = {}) {
  const o = opts(type, o0), g = geos(THREE, type, o), t = x => (x.index ? x.index.count : x.attributes.position.count) / 3;
  return Math.round(t(g.body) + t(g.emit) + SHAPE[type].fx(o).reduce((a, f) => a + t(sharedBeam(THREE, f.k, f.arg)), 0));
}
