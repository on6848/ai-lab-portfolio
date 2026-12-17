// 分散した休憩施設（LAB-SPEC-life2.md 7 節、回 B）。lab/life-data.json の places の chess・board_game・darts・reading_sofa・nap_bed・workbench に対応する。
// 参考：design/refs/layout-refs/05_rest（代表が作った配置図。静かな休憩（読書ソファ・チェス席・仮眠席）と、遊び（卓球台・ゲーム機）を分ける）。
// 静かな設備（chess・reading_sofa・nap_bed）と活動的な設備（darts・board_game・workbench）を別の部屋に置く前提で、床の面積を小さくする。
// 複数人の設備（chess・board_game）は reserve: 'pair' とし、双方が待機中のときだけ 2 席をまとめて予約する（LAB-SPEC-life2.md 11 節、LAB-SPEC-physics.md 9 節）。
// 仕事が入ったら release(slot) を呼ぶ。部品は片付けの動き（駒を戻す、本を閉じる、灯りを消す）をするが、実際の処理はこの動きを待たない。
import { kit, facility } from './facilities-kit.js';

const seat2 = (dz, anim, ax = 0.55) => [{ dx: 0, dz: -dz, face: 0, pose: 'sit', anim, approach: [ax, -dz] }, { dx: 0, dz, face: 180, pose: 'sit', anim, approach: [-ax, dz] }];

export const REST_TYPES = {
  chess: { shape: 'rect', w: 0.7, d: 0.6, cap: 2, reserve: 'pair', parts: [{ dx: 0, dz: -0.62, r: 0.2, use: 0 }, { dx: 0, dz: 0.62, r: 0.2, use: 1 }], uses: seat2(0.62, 'play_chess') },
  board_game: { shape: 'rect', w: 0.9, d: 0.7, cap: 2, reserve: 'pair', parts: [{ dx: 0, dz: -0.68, r: 0.2, use: 0 }, { dx: 0, dz: 0.68, r: 0.2, use: 1 }], uses: seat2(0.68, 'play_board', 0.65) },
  // ダーツ：壁際の的と、2.0 m 前の投げる線。投げる人は 1 人（darts の cap 1）。的と線の間は通路にしない（lane は経路探索で避けたいときの参考の範囲）
  darts: { shape: 'rect', w: 0.7, d: 0.3, cap: 1, reserve: 'slot', lane: { dz0: 0.2, dz1: 2.0, w: 0.7 },
    uses: [{ dx: 0, dz: 2.0, face: 180, pose: 'stand', anim: 'throw_dart', approach: [0.6, 2.2] }] },
  // 読書ラウンジ：2 人掛けのソファ、読書灯、本棚。2 席（reading_sofa の cap 2）
  reading_sofa: { shape: 'rect', w: 1.9, d: 0.85, cap: 2, reserve: 'seat', parts: [{ dx: 0, dz: -0.36, w: 1.9, d: 0.2, note: '背もたれ' }],
    uses: [{ dx: -0.33, dz: 0.1, face: 0, pose: 'sit', anim: 'read', approach: [-0.33, 0.85] }, { dx: 0.33, dz: 0.1, face: 0, pose: 'sit', anim: 'read', approach: [0.33, 0.85] }] },
  // 仮眠のベッド 2 台（nap_bed の cap 2）。横になる姿勢 lie は index.html に新しく要る
  nap_bed: { shape: 'rect', w: 1.9, d: 1.9, cap: 2, reserve: 'seat',
    uses: [{ dx: -0.5, dz: 0, face: 0, pose: 'lie', anim: 'nap', approach: [-0.5, 1.3] }, { dx: 0.5, dz: 0, face: 0, pose: 'lie', anim: 'nap', approach: [0.5, 1.3] }] },
  // 機械いじりの作業台（workbench の cap 1。Copilot の好み）。車輪の担当でも使えるよう、立ち位置は段差の無い床に置く
  workbench: { shape: 'rect', w: 1.3, d: 0.6, cap: 1, reserve: 'slot', uses: [{ dx: 0, dz: 0.75, face: 180, pose: 'stand', anim: 'tinker', approach: [0, 1.05] }] },
};

const stool = (K, par, z) => { K.cyl(par, 'white', 0.17, 0.15, 0.26, 0, 0, z, 8); K.cyl(par, 'red', 0.18, 0.18, 0.04, 0, 0.26, z, 8); };

export function makeChess(THREE, opts = {}) {
  const K = kit(THREE, opts.colors), group = new THREE.Group(); group.name = 'chess';
  K.blob(group, 1.0, 1.6); K.cbox(group, 'white', 0.7, 0.06, 0.6, 0, 0.44, 0, 0.02); K.cyl(group, 'grey', 0.05, 0.05, 0.44, 0, 0, 0, 6); K.cyl(group, 'grey', 0.22, 0.24, 0.03, 0, 0, 0, 8);
  stool(K, group, -0.62); stool(K, group, 0.62);
  const board = K.grp(group, 0, 0.5, 0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) K.box(board, (i + j) % 2 ? 'dark' : 'off', 0.1, 0.012, 0.1, (i - 1.5) * 0.1, 0, (j - 1.5) * 0.1);
  const pieces = [...Array(6)].map((_, i) => { const k = i < 3 ? 'white' : 'dark', z = i < 3 ? -0.15 : 0.15; return K.cyl(board, k, 0.02, 0.03, 0.07, (i % 3 - 1) * 0.1, 0.012, z, 6); });
  pieces.forEach(p => { p.userData.dyn = true; });
  let t = 0, turn = 0;
  const fac = facility(group, 'chess', REST_TYPES.chess, {
    release() { pieces.forEach((p, i) => p.position.set((i % 3 - 1) * 0.1, 0.012 + 0.035, i < 3 ? -0.15 : 0.15)); },   // 駒を戻す
    update(dt) { if (fac.occupied.filter(Boolean).length < 2) return; t += dt; if (t > 4) { t = 0; const p = pieces[turn * 3 + Math.floor(Math.random() * 3)]; p.position.z += turn ? -0.1 : 0.1; p.position.z = Math.max(-0.15, Math.min(0.15, p.position.z)); turn ^= 1; } } });
  return fac;
}

export function makeBoardGame(THREE, opts = {}) {
  const K = kit(THREE, opts.colors), group = new THREE.Group(); group.name = 'board_game';
  K.blob(group, 1.2, 1.8); K.cbox(group, 'wood', 0.9, 0.06, 0.7, 0, 0.44, 0, 0.02); for (const x of [-0.38, 0.38]) for (const z of [-0.28, 0.28]) K.box(group, 'white', 0.05, 0.44, 0.05, x, 0, z);
  stool(K, group, -0.68); stool(K, group, 0.68);
  K.box(group, 'off', 0.5, 0.01, 0.4, 0, 0.5, 0); const tokens = ['red', 'yellow', 'green'].map((k, i) => K.cyl(group, k, 0.025, 0.025, 0.05, -0.15 + i * 0.15, 0.51, 0, 6));
  const die = K.box(group, 'white', 0.04, 0.04, 0.04, 0.3, 0.5, 0.2);
  [...tokens, die].forEach(m => { m.userData.dyn = true; });
  let t = 0;
  const fac = facility(group, 'board_game', REST_TYPES.board_game, {
    update(dt) { t += dt; const both = fac.occupied.filter(Boolean).length === 2; die.rotation.set(both ? t * 6 : 0, both ? t * 4 : 0, 0); if (both && Math.floor(t) % 5 === 0) tokens[Math.floor(t / 5) % 3].position.x = -0.2 + ((t * 0.07) % 0.4); },
    release() { tokens.forEach((m, i) => m.position.x = -0.15 + i * 0.15); } });
  return fac;
}

export function makeDarts(THREE, opts = {}) {
  const K = kit(THREE, opts.colors), group = new THREE.Group(); group.name = 'darts';
  K.cbox(group, 'white', 0.7, 1.7, 0.3, 0, 0, 0, 0.03);   // 的を掛ける縦長の箱（背を壁に付ける）
  const face = K.grp(group, 0, 1.3, 0.16); face.rotation.x = Math.PI / 2;
  [[0.24, 'dark'], [0.19, 'red'], [0.13, 'off'], [0.07, 'green'], [0.025, 'red']].forEach(([r, k], i) => { const m = K.cyl(face, k, r, r, 0.02 + i * 0.004, 0, 0, 0, 16); m.position.y = 0; });
  // 投げる線（床の印。衝突は無い）
  const line = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.04).rotateX(-Math.PI / 2), K.mat('yellow')); line.position.set(0, 0.005, 1.85); group.add(line);
  const darts = [];
  const fac = facility(group, 'darts', REST_TYPES.darts, {
    update(dt) { for (const d of darts) { if (d.k >= 1) continue; d.k = Math.min(1, d.k + dt / 0.45); const k = d.k; d.m.position.set(d.tx * k, 1.15 + (d.ty - 1.15) * k + Math.sin(k * Math.PI) * 0.15, 1.8 + (0.2 - 1.8) * k); } },
    release() { darts.splice(0).forEach(d => group.remove(d.m)); } });
  // 投げる：use の後に index.html が腕の振りに合わせて呼ぶ。3 本までで、4 本目で的から抜く
  fac.throwDart = () => { if (darts.length >= 3) darts.splice(0).forEach(d => group.remove(d.m));
    const m = K.box(group, 'red', 0.015, 0.015, 0.12, 0, 0, 0); m.userData.dyn = true; darts.push({ m, k: 0, tx: (Math.random() - 0.5) * 0.25, ty: 1.3 + (Math.random() - 0.5) * 0.25 }); };
  return fac;
}

export function makeReadingSofa(THREE, opts = {}) {
  const K = kit(THREE, opts.colors), group = new THREE.Group(); group.name = 'reading_sofa';
  K.blob(group, 2.4, 1.2);
  K.cbox(group, 'green', 1.5, 0.28, 0.8, -0.0, 0, 0, 0.06); K.cbox(group, 'green', 1.5, 0.42, 0.2, 0, 0.2, -0.33, 0.05);   // 座面と背もたれ
  for (const x of [-0.8, 0.8]) K.cbox(group, 'white', 0.14, 0.42, 0.8, x, 0, 0, 0.04);   // 肘掛け
  K.cbox(group, 'yellow', 0.3, 0.12, 0.08, -0.4, 0.3, -0.18, 0.03);   // クッション
  // 本棚（低い 2 段）を右に、読書灯を左に
  const shelf = K.grp(group, 0, 0, -0.32); K.box(shelf, 'white', 1.9, 0.02, 0.18, 0, 0.62, 0); // 背もたれの上の細い棚
  [...Array(9)].forEach((_, i) => K.box(shelf, ['red', 'navy', 'yellow', 'green', 'grey'][i % 5], 0.05, 0.14 + (i % 3) * 0.02, 0.13, -0.85 + i * 0.07, 0.64, 0));
  const lamp = K.grp(group, -0.88, 0, 0.28); K.cyl(lamp, 'grey', 0.012, 0.012, 1.1, 0, 0, 0, 6); const shade = K.cyl(lamp, 'off', 0.08, 0.13, 0.14, 0, 1.08, 0, 8); shade.userData.dyn = true;
  const light = new THREE.PointLight(0xfff2d0, 0, 2.2); light.position.set(0, 1.0, 0); lamp.add(light);
  const fac = facility(group, 'reading_sofa', REST_TYPES.reading_sofa, {
    use() { light.intensity = 1.2; shade.material = K.mat('paper', { e: 0.6 }); },   // 座ったら読書灯をつける
    release() { if (!fac.occupied.some(Boolean)) { light.intensity = 0; shade.material = K.mat('off'); } } });
  fac.makeBook = () => { const g = new THREE.Group(); K.box(g, 'navy', 0.12, 0.02, 0.16, 0, 0, 0); return g; };   // 手に持たせる本
  return fac;
}

export function makeNapBed(THREE, opts = {}) {
  const K = kit(THREE, opts.colors), group = new THREE.Group(); group.name = 'nap_bed';
  K.blob(group, 2.2, 2.2, 0.1);
  const hoods = [-0.5, 0.5].map(x => { const g = K.grp(group, x, 0, 0); K.cbox(g, 'white', 0.8, 0.3, 1.9, 0, 0, 0, 0.05); K.cbox(g, 'off', 0.72, 0.08, 1.8, 0, 0.3, 0, 0.03); K.cbox(g, 'paper', 0.5, 0.08, 0.3, 0, 0.36, -0.7, 0.03);
    const hood = K.grp(g, 0, 0.3, -0.95); K.box(hood, 'glass', 0.8, 0.02, 0.6, 0, 0.45, 0.3); K.box(hood, 'white', 0.8, 0.47, 0.04, 0, 0, 0); hood.userData.k = 0; hood.traverse(o => { if (o.isMesh) o.userData.dyn = true; }); return hood; });
  let target = [0, 0];
  const fac = facility(group, 'nap_bed', REST_TYPES.nap_bed, {
    use(slot) { target[slot] = 1; }, release(slot) { target[slot] = 0; },   // 寝ている間だけ、頭側の覆いを前へ下ろす
    update(dt) { hoods.forEach((h, i) => { h.userData.k += (target[i] - h.userData.k) * Math.min(1, dt * 3); h.position.z = -0.95 + h.userData.k * 0.35; }); } });
  return fac;
}

export function makeWorkbench(THREE, opts = {}) {
  const K = kit(THREE, opts.colors), group = new THREE.Group(); group.name = 'workbench';
  K.blob(group, 1.6, 0.9); K.cbox(group, 'wood', 1.3, 0.07, 0.6, 0, 0.5, 0, 0.02); for (const x of [-0.58, 0.58]) K.cbox(group, 'grey', 0.1, 0.5, 0.55, x, 0, 0, 0.02);
  K.box(group, 'white', 1.3, 0.6, 0.04, 0, 0.57, -0.28); [...Array(4)].forEach((_, i) => K.box(group, ['red', 'yellow', 'dark', 'green'][i], 0.04, 0.2, 0.02, -0.45 + i * 0.3, 0.8, -0.25));   // 工具の壁
  const gizmo = K.grp(group, 0, 0.57, 0.05); K.cbox(gizmo, 'dark', 0.22, 0.12, 0.16, 0, 0, 0, 0.02); const led = K.box(gizmo, 'green', 0.03, 0.03, 0.01, 0.06, 0.07, 0.085); gizmo.traverse(o => { if (o.isMesh) o.userData.dyn = true; });
  let t = 0;
  return facility(group, 'workbench', REST_TYPES.workbench, { update(dt) { t += dt; led.visible = Math.floor(t * 2) % 2 === 0; }, use() { gizmo.rotation.y = 0.4; }, release() { gizmo.rotation.y = 0; } });
}
