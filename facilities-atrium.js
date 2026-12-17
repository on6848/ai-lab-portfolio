// 中央アトリウムの未建設の設備（LAB-SPEC-life2.md 6 節、回 B）。lab/life-data.json の places の tree_bench・coffee_stand・exhibit に対応する。
// 参考：design/refs/layout-refs/01_atrium（代表が作った配置図。中央の樹木と円形ベンチ、成果展示、カフェ、談話席。樹木の周りに回遊の通路を残す）。
// 吹き抜けと開放感を保つため、どの設備も床の面積を小さくし、背の高いものは樹木だけにする。
// 部品の形：{ group, type, phys, occupied, use(slot, who), release(slot), update(dt) } と、設備ごとの演出の関数。phys は lab/objtypes.json の types に足す 1 件。
import { kit, facility } from './facilities-kit.js';
import { makeBoard } from './board.js';

const ring = (n, r, rA, a0 = 0) => [...Array(n)].map((_, i) => { const a = a0 + i * 2 * Math.PI / n, d = Math.round(a * 180 / Math.PI);
  return { dx: +(Math.sin(a) * r).toFixed(3), dz: +(Math.cos(a) * r).toFixed(3), face: d, pose: 'sit', anim: 'sit_bench', approach: [+(Math.sin(a) * rA).toFixed(3), +(Math.cos(a) * rA).toFixed(3)] }; });

export const ATRIUM_TYPES = {
  // シンボルツリーと円形ベンチ。外向きに 4 席（life-data の tree_bench の cap 4）。席は斜め 4 方向にし、通路の正面をふさがない
  tree_bench: { shape: 'circle', r: 1.2, cap: 4, reserve: 'seat', uses: ring(4, 1.05, 1.65, Math.PI / 4),
    anims: ['sit_bench', 'chat', 'look_plant', 'wave', 'drink_coffee'] },
  // コーヒースタンド：小さなカウンターとマシン。前に 2 人（life-data の coffee_stand の cap 2）
  coffee_stand: { shape: 'rect', w: 1.2, d: 0.6, cap: 2, reserve: 'slot',
    uses: [{ dx: -0.3, dz: 0.75, face: 180, pose: 'stand', anim: 'get_coffee', approach: [-0.3, 1.05] }, { dx: 0.35, dz: 0.75, face: 180, pose: 'stand', anim: 'get_coffee', approach: [0.35, 1.05] }] },
  // 研究成果の展示：/api/board の「成果」の面だけを出す自立の展示板。前に 3 人（exhibit の cap 3）
  exhibit: { shape: 'rect', w: 2.0, d: 0.4, cap: 3, reserve: 'none',
    uses: [-0.7, 0, 0.7].map(x => ({ dx: x, dz: 0.95, face: 180, pose: 'stand', anim: 'look_board' })) },
};

export function makeTreeBench(THREE, opts = {}) {
  const K = kit(THREE, opts.colors), group = new THREE.Group(); group.name = 'tree_bench';
  K.blob(group, 2.6, 2.6, 0.1);
  // 八角形の円形ベンチ（座面 0.28 m）。内側は植え込みの縁と土
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.2, 0.08, 8, 1, false), K.mat('wood')); seat.position.y = 0.26; seat.castShadow = true; group.add(seat);
  K.cyl(group, 'white', 1.12, 1.15, 0.22, 0, 0.04, 0, 8); K.cyl(group, 'grey', 1.2, 1.2, 0.04, 0, 0, 0, 8);
  K.cyl(group, 'white', 0.72, 0.75, 0.42, 0, 0, 0, 8); K.cyl(group, 'woodD', 0.66, 0.66, 0.43, 0, 0, 0, 8);   // 植え込みの縁と土
  // 樹木：幹と、3 段の葉の塊（ローポリの 20 面体）。高さ約 3.3 m（2 層の吹き抜けに収まる）
  K.cyl(group, 'woodD', 0.11, 0.16, 1.7, 0, 0.4, 0, 6);
  const crown = K.grp(group, 0, 0, 0);
  [[0, 2.35, 0, 0.8, 'leaf'], [0.45, 2.0, 0.2, 0.55, 'leafD'], [-0.4, 2.1, -0.25, 0.6, 'leafD'], [0.1, 2.85, -0.1, 0.55, 'leaf'], [-0.2, 2.6, 0.4, 0.45, 'leaf']]
    .forEach(([x, y, z, r, k]) => K.ico(crown, k, r, x, y, z));
  crown.traverse(o => { if (o.isMesh) o.userData.dyn = true; });
  let t = Math.random() * 10;
  return { ...facility(group, 'tree_bench', ATRIUM_TYPES.tree_bench, { update(dt) { t += dt; crown.rotation.z = Math.sin(t * 0.7) * 0.012; crown.rotation.x = Math.cos(t * 0.55) * 0.01; } }) };
}

export function makeCoffeeStand(THREE, opts = {}) {
  const K = kit(THREE, opts.colors), group = new THREE.Group(); group.name = 'coffee_stand';
  K.blob(group, 1.5, 0.9); K.cbox(group, 'white', 1.2, 0.5, 0.6, 0, 0, 0, 0.04); K.box(group, 'green', 1.2, 0.04, 0.61, 0, 0.42, 0);   // カウンター（差し色の緑の帯）
  K.cbox(group, 'wood', 1.24, 0.05, 0.64, 0, 0.5, 0, 0.015);
  const mach = K.grp(group, 0.3, 0.55, -0.08); K.cbox(mach, 'dark', 0.32, 0.36, 0.3, 0, 0, 0, 0.03); K.box(mach, 'red', 0.06, 0.06, 0.02, 0.08, 0.26, 0.16);   // マシン（赤の表示灯）
  for (let i = 0; i < 3; i++) K.cyl(group, 'white', 0.035, 0.03, 0.08, -0.45 + i * 0.09, 0.55, 0.12, 8);   // カップ
  K.cyl(group, 'yellow', 0.1, 0.12, 0.08, -0.15, 0.55, -0.1, 8);   // お菓子の器
  // 湯気：use のときだけ 3 秒出す
  const steam = [...Array(3)].map((_, i) => { const m = K.ico(group, 'white', 0.035, 0.36, 0.95, 0.05); m.material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 }); m.userData.p = i / 3; m.userData.dyn = true; return m; });
  let left = 0;
  const fac = facility(group, 'coffee_stand', ATRIUM_TYPES.coffee_stand, {
    use() { left = 3; },
    update(dt) { left = Math.max(0, left - dt); for (const m of steam) { m.userData.p = (m.userData.p + dt * 0.6) % 1; m.position.y = 0.95 + m.userData.p * 0.35; m.material.opacity = left > 0 ? 0.55 * (1 - m.userData.p) : 0; } } });
  // 持ち物の取り付け：研究員の手へ渡すカップ（LAB-SPEC-gait.md の持ち方）。index.html が手の位置へ add する
  fac.makeCup = () => { const g = new THREE.Group(); K.cyl(g, 'white', 0.035, 0.03, 0.08, 0, 0, 0, 8); K.box(g, 'woodD', 0.05, 0.004, 0.05, 0, 0.078, 0); return g; };
  return fac;
}

export function makeExhibit(THREE, opts = {}) {
  // 成果の展示：反証・矛盾・失敗を、支持された結果と同じ大きさで出す（board.js の drawFace の規則のまま）
  const b = makeBoard(THREE, { ...opts, kind: 'wall', faceId: 'results' });
  const K = kit(THREE, opts.colors), stand = new THREE.Group();
  K.blob(stand, 2.3, 0.7); K.cbox(stand, 'grey', 2.0, 0.08, 0.4, 0, 0, 0, 0.02); K.box(stand, 'white', 0.08, 0.95, 0.08, -0.9, 0.08, 0); K.box(stand, 'white', 0.08, 0.95, 0.08, 0.9, 0.08, 0);
  b.group.scale.setScalar(2.0 / 2.4); b.group.position.y = -0.2; stand.add(b.group);
  const fac = facility(stand, 'exhibit', ATRIUM_TYPES.exhibit, { update: dt => b.update(dt) });
  return { ...fac, setData: b.setData, pick: b.pick, screens: b.screens, flash: b.flash };
}
