// lab/core/arcade.js：ゲームセンター（部屋 game）の機械・飾りと、遊ぶ人の動き。
// building.js が、まとめ（材質ごとの結合）の前に buildArcade を呼ぶ。scene.js が毎コマ tickArcade と playPose を呼ぶ。部品の関数は引数で受け取る（循環の読み込みを増やさない）。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const { sin, cos, abs, max, min, floor, PI } = Math, CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const NEON = [0xff4fa3, 0x35d6f5, 0xffd23f, 0x6cf08a, 0xb45cf0, 0xff8a3c], BODY = [0xe5484d, 0x2f7de1, 0xf2c230, 0x7b4fd0, 0x2fae7a, 0xf08a3c, 0xff6fae, 0x22a6c4], PLUSH = [0xffb3cf, 0xfff1c9, 0x9fe0ff, 0xc7f0b0, 0xe07a4f, 0xd9c2ff];
const LOW = [], claws = [], tiles = [], drums = [], glow = [], USE = {}, screens = {};   // USE：席の番号 → 機械の種類
const rnd = i => { const v = sin(i * 127.1 + 11.7) * 43758.5; return v - floor(v); };

// ---- ゲーム画面（64×48 の絵を、絵柄ごとに 1 枚。毎秒 8 回描き直す）----
const px = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x | 0, y | 0, w, h); };
const DRAW = {
  invader(g, n) { px(g, '#0b1030', 0, 0, 64, 48); const dx = abs((n % 24) - 12) - 6; for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) { const x = 8 + i * 9 + dx, y = 5 + r * 8, c = ['#ff4fa3', '#ffd23f', '#6cf08a'][r]; px(g, c, x, y, 6, 4); px(g, c, x + (n % 2 ? 0 : 1), y + 4, 1, 1); px(g, c, x + (n % 2 ? 5 : 4), y + 4, 1, 1); px(g, '#0b1030', x + 1, y + 1, 1, 1); px(g, '#0b1030', x + 4, y + 1, 1, 1); }
    const s = 30 + 20 * sin(n * 0.2); px(g, '#35d6f5', s, 43, 8, 3); px(g, '#fff', s + 3, 38 - (n * 5) % 30, 2, 4); },
  blocks(g, n) { px(g, '#16122e', 0, 0, 64, 48); const C = ['#ff4fa3', '#35d6f5', '#ffd23f', '#6cf08a', '#ff8a3c']; for (let x = 0; x < 8; x++) { const h = 1 + floor(rnd(x + floor(n / 40) * 9) * 4); for (let y = 0; y < h; y++) px(g, C[(x * 3 + y) % 5], x * 8, 42 - y * 6, 7, 5); } const c = floor(n / 10) % 7, y = (n % 10) * 3; px(g, C[c % 5], c * 8, y, 7, 5); px(g, C[c % 5], c * 8 + 8, y, 7, 5); px(g, C[c % 5], c * 8, y - 6, 7, 5); },
  race(g, n) { px(g, '#6ec8ff', 0, 0, 64, 20); px(g, '#ffd23f', 48, 4, 7, 7); for (let y = 20; y < 48; y++) { const w = 6 + (y - 20) * 1.9, m = 32 + 8 * sin(n * 0.12) * (1 - (y - 20) / 28), s = floor(120 / (y - 14) + n * 0.8) % 2; px(g, s ? '#3fae5a' : '#57c872', 0, y, 64, 1); px(g, s ? '#fff' : '#e5484d', m - w / 2 - 2, y, w + 4, 1); px(g, '#4a4f5c', m - w / 2, y, w, 1); } px(g, '#e5484d', 26 + 5 * sin(n * 0.25), 38, 12, 6); px(g, '#111', 25 + 5 * sin(n * 0.25), 43, 14, 2); },
  notes(g, n) { px(g, '#2a1250', 0, 0, 64, 48); for (let c = 0; c < 4; c++) { px(g, '#4a2a80', 6 + c * 14, 0, 10, 48); px(g, '#fff', 6 + c * 14, 41, 10, 2); for (let k = 0; k < 2; k++) px(g, ['#ff4fa3', '#35d6f5', '#ffd23f', '#6cf08a'][c], 7 + c * 14, (n * 2 + c * 17 + k * 29) % 58 - 8, 8, 5); } },
  ddr(g, n) { px(g, '#12082e', 0, 0, 64, 48); px(g, '#3b1f7a', 2 * (n % 32), 0, 6, 48); const A = (x, y, d, c) => { for (let i = 0; i < 4; i++) d % 2 ? px(g, c, x + (d === 1 ? 5 - i : i), y + 3 - i, 1, 1 + i * 2) : px(g, c, x + 3 - i, y + (d ? 5 - i : i), 1 + i * 2, 1); };
    for (let p = 0; p < 2; p++) for (let c = 0; c < 4; c++) { const x = 1 + p * 33 + c * 7.5, d = [3, 2, 0, 1][c]; A(x, 3, d, '#9aa6c8'); for (let k = 0; k < 3; k++) { const y = 52 - (n * 2 + c * 13 + k * 19 + p * 7) % 57; if (y > 2) A(x, y, d, ['#ff4fa3', '#35d6f5', '#ffd23f'][k]); } } px(g, '#6cf08a', 2, 45, 14 + n % 14, 2); px(g, '#6cf08a', 35, 45, 12 + (n * 3) % 16, 2); },
  fight(g, n) { px(g, '#ff9a5a', 0, 0, 64, 30); px(g, '#6a4a8a', 0, 30, 64, 18); px(g, '#ffd23f', 3, 3, 26 - (n % 20), 3); px(g, '#ffd23f', 35, 3, 12 + (n % 14), 3); const a = 14 + 6 * sin(n * 0.5), b = 42 + 5 * sin(n * 0.37); for (const [x, c, d] of [[a, '#2f7de1', 1], [b, '#e5484d', -1]]) { px(g, '#ffe0c0', x + 2, 16, 5, 5); px(g, c, x, 21, 9, 10); px(g, '#222', x, 31, 3, 7); px(g, '#222', x + 6, 31, 3, 7); if (floor(n / 3 + (d > 0 ? 0 : 1)) % 2) px(g, '#ffe0c0', d > 0 ? x + 9 : x - 7, 23, 7, 3); } },
  maze(g, n) { px(g, '#050514', 0, 0, 64, 48); for (let i = 0; i < 4; i++) { px(g, '#3a5cff', 6 + i * 15, 8, 9, 8); px(g, '#3a5cff', 6 + i * 15, 30, 9, 10); } const x = (n * 2) % 74 - 6; for (let i = 0; i < 10; i++) if (i * 7 > x) px(g, '#ffd7b0', i * 7, 22, 2, 2); px(g, '#ffd23f', x, 19, 8, 8); if (n % 2) px(g, '#050514', x + 5, 22, 3, 2); for (const [k, c] of [[14, '#ff4fa3'], [25, '#35d6f5']]) { px(g, c, x - k, 19, 7, 8); px(g, '#fff', x - k + 4, 21, 2, 2); } } };
const KINDS = Object.keys(DRAW);

export function buildArcade(r, { box, cyl, ico, grp, gF, FT, M, mix, S }) {
  const X = r.x, Z = r.z, INK = 0x231f3a, tag = o => { o.traverse(m => { m.userData.dyn = 1; }); return o; };
  NEON.forEach(c => { const m = M(c, 0.75).clone(); m.userData = { sh: 1 }; glow.push(m); });   // 光る部品の材質。色ごとに 1 つを共有し、明るさだけを毎コマ変える
  const lit = i => ({ cast: false, mat: glow[i % 6] });
  const scr = (g, kind, w, h, x, y, z, tilt = 0) => { const o = new THREE.Object3D(); o.position.set(x, y, z); o.rotation.x = tilt; g.add(o); o.updateWorldMatrix(true, false); (screens[kind] ??= []).push(new THREE.PlaneGeometry(w, h).applyMatrix4(o.matrixWorld)); g.remove(o); };
  const plush = (g, x, y, z, s, c) => { ico(0.1 * s, c, x, y, z, g); for (const e of [-1, 1]) ico(0.04 * s, c, x + e * 0.065 * s, y + 0.09 * s, z, g, [1, 1, 1], 0); };
  const slot = (R, kind) => { USE[R.slot0] = kind; };

  FT('game.arcade').forEach((R, i) => { const g = gF(R.id), c = BODY[i % 8]; slot(R, 'arcade');   // ビデオゲームの筐体
    box(0.7, 0.86, 0.56, c, 0, 0, 0, g, { r: 0.04 }); box(0.7, 0.85, 0.26, c, 0, 0.84, -0.16, g, { r: 0.04 });
    for (const s of [-1, 1]) box(0.05, 0.82, 0.46, mix(c, 0x000000, 0.25), s * 0.33, 0.86, -0.04, g); box(0.6, 0.05, 0.28, INK, 0, 0.86, 0.13, g, { cast: false });
    box(0.5, 0.3, 0.02, mix(c, 0xffffff, 0.45), 0, 0.3, 0.285, g, { cast: false }); box(0.16, 0.1, 0.02, INK, 0, 0.12, 0.29, g, { cast: false });
    box(0.7, 0.2, 0.44, 0, 0, 1.62, -0.04, g, lit(i)); box(0.56, 0.48, 0.03, INK, 0, 1.06, 0.0, g, { cast: false });
    cyl(0.012, 0.012, 0.1, 5, 0xdddddd, -0.17, 0.9, 0.15, g); ico(0.032, 0xe5484d, -0.17, 1.02, 0.15, g, [1, 1, 1], 0); for (let k = 0; k < 3; k++) box(0.05, 0.03, 0.05, 0, 0.02 + k * 0.09, 0.905, 0.13 + (k % 2) * 0.05, g, lit(i + k + 1));
    scr(g, ['invader', 'blocks', 'maze', 'fight'][i % 4], 0.52, 0.42, 0, 1.3, 0.022, -0.06);
    if (i % 3 === 1) box(0.34, 0.2, 0.26, BODY[(i + 3) % 8], 0.08, 1.82, -0.04, g).rotation.y = 0.3; if (i % 3 === 2) plush(g, -0.12, 1.92, 0, 1, PLUSH[i % 6]); });   // 筐体の上に積んだ景品

  FT('game.crane').forEach((R, i) => { const g = gF(R.id), c = [0xff6fae, 0x35b6e0][i % 2]; slot(R, 'crane');   // クレーンゲーム
    box(0.95, 0.72, 0.95, c, 0, 0, 0, g, { r: 0.05 }); box(0.95, 0.24, 0.95, c, 0, 1.76, 0, g, { r: 0.05 }); box(0.8, 0.16, 0.02, 0, 0, 1.8, 0.48, g, lit(i + 2)); box(0.02, 0.16, 0.8, 0, 0.48, 1.8, 0, g, lit(i + 2));
    for (const x of [-1, 1]) for (const z of [-1, 1]) box(0.05, 1.06, 0.05, 0xffffff, x * 0.44, 0.71, z * 0.44, g);
    box(0.5, 0.05, 0.16, INK, 0, 0.7, 0.44, g, { cast: false }); box(0.3, 0.2, 0.02, INK, -0.25, 0.26, 0.48, g, { cast: false }); for (const k of [0, 1]) box(0.06, 0.03, 0.06, 0, 0.05 + k * 0.12, 0.75, 0.45, g, lit(k + i));
    for (let k = 0; k < 13; k++) plush(g, (rnd(k + i * 20) - 0.5) * 0.62, 0.8 + (k % 3) * 0.06, (rnd(k + 50 + i * 20) - 0.5) * 0.62, 0.95, PLUSH[(k + i) % 6]);
    const gl = tag(new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.04, 0.86), new THREE.MeshBasicMaterial({ color: 0xcff2ff, transparent: true, opacity: 0.16, depthWrite: false }))); gl.position.y = 1.24; g.add(gl);
    const a = grp(0, 1.74, 0, g), steel = M(0xc9d2dc), wire = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 1, 5).translate(0, -0.5, 0), steel);
    const hand = new THREE.Mesh(mergeGeometries([new THREE.CylinderGeometry(0.07, 0.07, 0.07, 8), ...[0, 1, 2].map(k => new THREE.BoxGeometry(0.02, 0.17, 0.03).rotateZ(0.35).translate(0.08, -0.1, 0).rotateY(k * PI * 2 / 3))]), steel), toy = new THREE.Mesh(new THREE.IcosahedronGeometry(0.085, 1), M(PLUSH[(i + 4) % 6]));
    a.add(wire, hand, toy); tag(a); claws.push({ a, wire, hand, toy, slot: R.slot0, u: i * 0.45 }); });

  FT('game.dance').forEach(R => { const g = gF(R.id); slot(R, 'dance'); USE[R.slot0 + 1] = 'dance';   // DDR 風の 2 人用のダンスゲーム：矢印の床の台、手すり、大きなスピーカー
    const ar = (rr, h, k) => new THREE.CylinderGeometry(rr, rr, h, 3).rotateY([PI, PI / 2, 0, -PI / 2][k]);   // 矢印：奥・右・手前・左
    box(1.5, 0.9, 0.36, 0x2b2550, 0, 0, 0, g, { r: 0.05 }); box(1.36, 1.0, 0.26, 0x7b4fd0, 0, 0.88, -0.05, g, { r: 0.05 }); box(1.12, 0.76, 0.03, INK, 0, 0.98, 0.08, g, { cast: false }); scr(g, 'ddr', 1.04, 0.68, 0, 1.36, 0.1); box(1.5, 0.28, 0.42, 0, 0, 1.86, 0, g, lit(0));
    for (let k = 0; k < 4; k++) { const m = new THREE.Mesh(ar(0.1, 0.03, [3, 2, 0, 1][k]).rotateX(PI / 2), M(0xffffff)); m.position.set(-0.45 + k * 0.3, 2.0, 0.22); g.add(m); }   // 看板の 4 つの矢印
    for (const s of [-1, 1]) { box(0.05, 1.0, 0.03, 0, s * 0.62, 0.86, 0.1, g, lit(1)); const a = cyl(0.27, 0.27, 0.05, 16, 0, s * 0.38, 0.4, 0.17, g, lit(s > 0 ? 0 : 1)), b = cyl(0.21, 0.21, 0.07, 16, INK, s * 0.38, 0.39, 0.175, g), c = cyl(0.08, 0.08, 0.09, 12, 0xc9d2dc, s * 0.38, 0.38, 0.18, g); a.rotation.x = b.rotation.x = c.rotation.x = PI / 2; }
    box(1.52, 0.03, 1.14, 0xaeb8c6, 0, 0, 0.77, g, { r: 0.01, cast: false });
    for (const s of [0, 1]) { const x0 = s ? 0.38 : -0.38; [[0, -0.23], [0.23, 0], [0, 0.23], [-0.23, 0]].forEach(([x, z], k) => { const m = M(NEON[k % 2 ? 0 : 1], 0.3).clone(); m.userData = {}; box(0.22, 0.012, 0.22, 0x2b2550, x0 + x, 0.03, 0.77 + z, g, { cast: false }); const b = new THREE.Mesh(ar(0.105, 0.012, k), m); b.position.set(x0 + x, 0.048, 0.77 + z); g.add(tag(b)); tiles.push({ m, slot: R.slot0 + s, k }); }); box(0.2, 0.013, 0.2, 0xdfe6ee, x0, 0.03, 0.77, g, { cast: false });
      for (const e of [-1, 1]) cyl(0.022, 0.022, 0.86, 6, 0xe5484d, x0 + e * 0.25, 0.02, 1.3, g); cyl(0.028, 0.028, 0.56, 6, 0xe5484d, x0, 0.6, 1.3, g).rotation.z = PI / 2; } });

  FT('game.taiko').forEach(R => { const g = gF(R.id); slot(R, 'taiko');   // 太鼓のゲーム
    box(1.1, 0.62, 0.5, 0xe5484d, 0, 0, -0.04, g, { r: 0.05 }); box(1.1, 1.0, 0.2, 0xf08a3c, 0, 0.6, -0.2, g, { r: 0.04 }); box(0.86, 0.5, 0.03, INK, 0, 1.02, -0.1, g, { cast: false }); scr(g, 'notes', 0.8, 0.44, 0, 1.27, -0.08); box(1.1, 0.16, 0.34, 0, 0, 1.58, -0.14, g, lit(2));
    const d = grp(0, 0.74, 0.1, g); d.rotation.x = 0.75; const b = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.24, 0.26, 16), M(0xc0392b)), f = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.02, 16).translate(0, 0.14, 0), M(0xfff3dc)); d.add(b, f); tag(d); drums.push({ d, slot: R.slot0 }); });

  FT('game.race').forEach((R, i) => { const g = gF(R.id), c = [0xe5484d, 0x2f7de1][i % 2]; slot(R, 'race');   // レースゲーム
    box(0.8, 0.8, 0.4, c, 0, 0, -0.58, g, { r: 0.05 }); box(0.8, 0.75, 0.16, INK, 0, 0.78, -0.7, g, { r: 0.03 }); scr(g, 'race', 0.7, 0.54, 0, 1.17, -0.612, -0.03); box(0.8, 0.16, 0.24, 0, 0, 1.52, -0.68, g, lit(i ? 1 : 5));
    const w = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.025, 6, 14), M(INK)); w.position.set(0, 0.86, -0.33); w.rotation.x = -0.5; w.castShadow = true; g.add(w);
    box(0.8, 0.08, 1.5, mix(c, 0x000000, 0.35), 0, 0, 0, g, { r: 0.02 }); box(0.52, 0.32, 0.5, c, 0, 0.08, 0.35, g, { r: 0.06 }); box(0.52, 0.62, 0.12, c, 0, 0.3, 0.68, g, { r: 0.05 }); box(0.12, 0.56, 0.02, 0xffffff, 0, 0.32, 0.745, g, { cast: false }); });

  { const g = gF('game.change'); box(0.6, 1.5, 0.45, 0xf2c230, 0, 0, 0, g, { r: 0.04 }); box(0.44, 0.3, 0.02, INK, 0, 1.0, 0.23, g, { cast: false }); box(0.3, 0.05, 0.02, 0, 0, 0.8, 0.23, g, lit(3)); cyl(0.14, 0.14, 0.05, 14, 0xffe07a, 0, 1.62, 0, g).rotation.x = PI / 2; }   // 両替機（上に硬貨の飾り）
  { const g = gF('game.gacha'); for (let k = 0; k < 4; k++) for (let y = 0; y < 2; y++) { const x = -0.6 + k * 0.4; box(0.36, 0.28, 0.34, BODY[(k * 2 + y) % 8], x, y * 0.56, 0, g, { r: 0.03 }); box(0.34, 0.27, 0.32, 0xeaf7ff, x, y * 0.56 + 0.28, 0, g, { r: 0.03 }); for (let j = 0; j < 3; j++) ico(0.05, NEON[(k + y + j) % 6], x - 0.1 + j * 0.1, y * 0.56 + 0.56, 0.02, g, [1, 1, 1], 0); } }   // カプセルトイ
  { const g = gF('game.prizes'); for (let k = 0; k < 7; k++) { const b = box(0.3 + rnd(k) * 0.08, 0.24, 0.3, BODY[k % 8], -0.42 + (k % 4) * 0.28, floor(k / 4) * 0.24, 0, g, { r: 0.02 }); b.rotation.y = (rnd(k + 9) - 0.5) * 0.3; } plush(g, -0.3, 0.6, 0, 1.5, PLUSH[0]); plush(g, 0.15, 0.6, 0.02, 1.7, PLUSH[2]); plush(g, 0.45, 0.35, 0, 1.4, PLUSH[4]); }   // 景品の箱
  { const g = gF('game.tv'); box(1.8, 1.1, 0.06, INK, 0, 0.9, 0, g, { r: 0.02 }); scr(g, 'fight', 1.68, 0.96, 0, 1.45, 0.045); box(1.3, 0.35, 0.34, 0x7b4fd0, 0, 0, 0.22, g, { r: 0.05 }); }

  // 壁と天井：北と西の壁の光る管、インベーダーの飾り、ポスター、景品の棚、電球の飾り
  const W = X + 0.24, N = Z + 0.14; for (const [y, i] of [[2.62, 0], [2.52, 1]]) { box(r.w - 0.3, 0.05, 0.05, 0, X + r.w / 2, y, N, S, lit(i)); box(0.05, 0.05, r.d - 0.3, 0, W, y, Z + r.d / 2, S, lit(i)); }
  const INV = ['00100000100', '00010001000', '00111111100', '01101110110', '11111111111', '10111111101', '10100000101', '00011011000'], pix = (x, y, z, along, i, s) => INV.forEach((row, a) => [...row].forEach((v, b) => { if (v === '1') box(along ? 0.03 : s * 0.94, s * 0.94, along ? s * 0.94 : 0.03, 0, along ? x : x + b * s, y - a * s, along ? z - b * s : z, S, lit(i)); }));
  pix(W, 2.4, Z + 5.75, true, 3, 0.07); pix(X + 5.0, 2.35, N, false, 0, 0.065); pix(W, 2.4, Z + 1.9, true, 1, 0.045);
  for (let k = 0; k < 4; k++) { const z = Z + 4.55 + k * 0.56; box(0.02, 0.5, 0.38, BODY[(k * 3 + 1) % 8], W - 0.02, 1.62 - (k % 2) * 0.06, z, S, { cast: false }); box(0.025, 0.2, 0.22, 0xfff3dc, W - 0.02, 1.76 - (k % 2) * 0.06, z, S, { cast: false }); }
  for (const [z0, z1] of [[1.7, 2.3], [4.5, 4.3]]) for (let k = 0; k < 16; k++) { const f = u => new THREE.Vector3(X + 0.2 + 5.8 * u, 2.76 - 0.28 * abs(sin(u * PI * 2)), Z + z0 + (z1 - z0) * u), a = f(k / 16), b = f((k + 1) / 16), m = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, a.distanceTo(b), 4), M(INK)); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize()); S.add(m); }   // 電球の線
  box(3.4, 0.05, 0.24, 0xffffff, X + 2.9, 2.08, Z + 0.24, S); for (let k = 0; k < 11; k++) plush(S, X + 1.35 + k * 0.31, 2.24, Z + 0.26, 1 + rnd(k) * 0.35, PLUSH[(k * 5 + 1) % 6]);
  for (const [x0, z0, x1, z1] of [[0.2, 1.7, 6.0, 2.3], [0.2, 4.5, 6.0, 4.3]]) for (let k = 0; k <= 16; k++) { const u = k / 16; ico(0.045, 0, X + x0 + (x1 - x0) * u, 2.72 - 0.28 * abs(sin(u * PI * 2)), Z + z0 + (z1 - z0) * u, S, [1, 1, 1], 0).material = glow[k % 6]; }
  for (let k = 0; k < 90; k++) { const b = box(0.05 + rnd(k) * 0.14, 0.008, 0.05, NEON[k % 6], X + 0.25 + rnd(k + 100) * (r.w - 0.5), 0.004, Z + 0.25 + rnd(k + 200) * (r.d - 0.5), S, { cast: false }); b.rotation.y = rnd(k + 300) * PI; }   // カーペットの柄

  for (const k in screens) { const c = document.createElement('canvas'); c.width = 64; c.height = 48; const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace; const g = c.getContext('2d'); DRAW[k](g, 5); const m = new THREE.Mesh(mergeGeometries(screens[k]), new THREE.MeshBasicMaterial({ map: t })); m.userData.dyn = 1; S.add(m); LOW.push({ k, g, t }); }
}

// ---- 毎コマ ----
let frameN = -1; const who = new Map();
const slotOf = ch => ch.rest?.spot === 'game' && !ch.walking && !ch.hidden && ch.rest.key?.startsWith('game#') ? +ch.rest.key.slice(5) : null;
export function tickArcade(t, dt, chars) {
  if (!LOW.length) return; who.clear(); for (const c of chars) { const s = slotOf(c); if (s != null) who.set(s, c); } if (CALM) t = 1;
  const n = floor(t * 8); if (n !== frameN) { frameN = n; for (const s of LOW) { DRAW[s.k](s.g, n % 9600); s.t.needsUpdate = true; } }
  glow.forEach((m, i) => { m.emissiveIntensity = 0.62 + 0.3 * sin(t * 2.4 + i * 1.05); });
  for (const c of claws) { if (!CALM) c.u = (c.u + dt * (who.has(c.slot) ? 0.16 : 0.05)) % 1;   // 横へ動く → 下りる → つかんで上がる → 取り出し口へ → 離す
    const u = c.u, ph = (a, b) => max(0, min(1, (u - a) / (b - a))), go = ph(0, 0.25), dn = ph(0.27, 0.42), up = ph(0.5, 0.65), back = ph(0.67, 0.9), L = 0.2 + 0.56 * (dn - up);
    c.a.position.x = -0.26 + 0.46 * (go - back); c.a.position.z = 0.24 - 0.36 * (go - back); c.wire.scale.y = L; c.hand.position.y = -L; c.toy.position.y = -L - 0.15 - 0.6 * ph(0.92, 1); c.toy.visible = u > 0.45 && u < 0.985; }
  tiles.forEach(({ m, slot, k }) => { m.emissiveIntensity = floor(t * (who.has(slot) ? 4 : 1.5)) * 3 % 4 === k ? 1 : 0.15; });
  for (const { d, slot } of drums) d.scale.setScalar(who.has(slot) ? 1 + 0.06 * abs(sin(t * 9)) : 1);
}
// 遊ぶ姿勢：[左腕 x, z, 右腕 x, z, 頭 x, y, 体の高さ, 体の傾き]
const POSE = {
  arcade: t => [-1.2 + 0.12 * sin(t * 7), 0.1 + 0.15 * sin(t * 5), -1.2 + 0.16 * abs(sin(t * 13)), -0.1, 0.05, 0.05 * sin(t * 3), 0.01 * abs(sin(t * 6)), 0.03 * sin(t * 2.5)],
  crane: t => [-1.1, 0.15, -1.25 + 0.1 * sin(t * 4), -0.15, 0.05 + 0.1 * sin(t * 1.1), 0.25 * sin(t * 0.9), 0, 0.05 * sin(t * 0.9)],
  dance: t => [-0.5 * abs(sin(t * 4)), -1.2 + 0.9 * sin(t * 4), -0.5 * abs(cos(t * 4)), 1.2 + 0.9 * sin(t * 4), 0, 0.2 * sin(t * 4), 0.09 * abs(sin(t * 8)), 0.12 * sin(t * 4)],
  taiko: t => [-1.35 + 0.6 * sin(t * 9), 0.05, -1.35 - 0.6 * sin(t * 9), -0.05, 0.08 * abs(sin(t * 9)), 0, 0.02 * abs(sin(t * 9)), 0.03 * sin(t * 4.5)],
  race: t => [-1.25 + 0.15 * sin(t * 2.5), 0.15, -1.25 - 0.15 * sin(t * 2.5), -0.15, 0, 0.12 * sin(t * 2.5), 0, 0.1 * sin(t * 2.5)] };
export function playPose(ch, t) { const f = POSE[USE[slotOf(ch)]], r = ch.r; if (!f || !r?.armL) return; const p = f(CALM ? 1 : t), sit = USE[slotOf(ch)] === 'race';
  [r.armL.rotation.x, r.armL.rotation.z, r.armR.rotation.x, r.armR.rotation.z] = p; if (r.head) { r.head.rotation.x = p[4]; r.head.rotation.y = p[5]; } if (r.body) { if (!sit) r.body.position.y = p[6]; r.body.rotation.z = p[7]; }
  if (USE[slotOf(ch)] === 'dance') r.legs?.forEach((l, i) => { l.rotation.x = -0.7 * max(0, sin(t * 8 + i * PI)); }); }   // 矢印を踏む足
