// D 案の都市の全景で、本館を完成した建物の外観として描く（代表の指示 2026-12-08：都市全体では断面を見せない。原文 design/VISION-characters-camera.md）
// 中の床・部屋・家具・室内の人は描かない。中は本館の内部（?plan=di）で見る。形の正本は hq.js の SHELL（各階の外形）と HQ・TOWER
// 作り：各階 = 窓の帯（淡い青みの白のガラス）+ 床の縁の白い帯。方立 3 m おき。屋根は白、テラスは木と芝、屋上庭園は芝、研究の谷の上はガラスの天窓、塔の頂部はガラスの冠。入口は扉と庇
import * as THREE from 'three';
import { Batch, lambert } from '../../renewal/campus.js';
import { HQ, TOWER, SHELL, P, sector } from './hq.js';
import { AD, NIGHT } from './palette.js';
import { texturize } from './interior/textures.js';   // 屋上テラスの木のデッキと芝の模様（表は materials.json）

const Q = 1.6, PI = Math.PI, BAND = 0.7, IN = 0.25;   // 床の縁の帯の高さ（m）、ガラスの面の奥行き（帯から引っ込める m）
const C = { wall: AD.base.white, band: AD.base.lightGrey, mull: AD.base.white, plank: AD.sub.wood, lawn: AD.sub.sage, door: AD.accent.blue };
// 窓の色：昼は淡い青みの白のガラス、夜は室内の明かりが見える白に近い暖色（彩度 15 % 以下。ART-DIRECTION.md の照明の規則）
export const WINDOW = { day: { color: '#D6E2EA', emissive: '#1E2429' }, night: { color: '#F2F0EC', emissive: '#9C9486' } };
// 窓の面の材質（userData.window）の昼夜の色を切り替える。照明の担当が色を変えるときはこの関数と WINDOW だけを直す
export function setWindows(scene, night) {
  const w = night ? WINDOW.night : WINDOW.day;
  scene.traverse(o => { const m = o.material; if (m?.userData?.window) { m.color.set(w.color); m.emissive.set(w.emissive); } });
}
// 各階の角と半径の範囲（SHELL.floors の outline と同じ値）
const span = f => f.level <= 5 ? { r0: f.level <= 3 ? HQ.commons.steps[f.level - 1] : HQ.research.r0, r1: HQ.r1, a0: HQ.a0, a1: HQ.a1 } : { r0: HQ.control.r0, r1: HQ.r1, a0: TOWER[f.level][0], a1: TOWER[f.level][1] };
// 建物の中か（x, y, z）。y の階の外形の中なら true。屋上テラス・屋上庭園・広場は false（life-preview.js が室内の人を描かないために使う）
export function inside(x, y, z) {
  const f = SHELL.floors.find(f => y >= f.y - 0.3 && y < f.y + f.h - 0.3); if (!f) return false;
  const s = span(f), r = Math.hypot(x - 10, z + 4), a = Math.atan2(z + 4, x - 10);   // 10, -4 は hq.js の中心 C
  return r > s.r0 && r < s.r1 && a > s.a0 && a < s.a1;
}

export function build(K) {
  const S = new Batch(), W = new Batch(), sk = (B, r0, r1, a0, a1, y0, y1, col) => K.slab(B, sector(r0, r1, a0, a1), [], y0, y1, col);
  const top = Q + 20, ry = a => -(a + PI / 2);   // ry：箱の幅を円弧の接線に向ける
  for (const f of SHELL.floors) {
    const { r0, r1, a0, a1 } = span(f), y = f.y, h = f.h;
    sk(W, r0 + IN, r1 - IN, a0, a1, y, y + h - BAND, '#ffffff');   // 窓の帯（色は材質で決める）
    sk(S, r0, r1, a0, a1, y + h - BAND, y + h, f.level === 5 || f.level === 10 ? C.wall : C.band);   // 床の縁の帯。上の面は下の階の屋根・テラスになる
    const mull = r => { const n = Math.max(1, Math.round((a1 - a0) * r / 3)); for (let i = 1; i < n; i++) { const a = a0 + (a1 - a0) * i / n, [x, z] = P(r, a); K.box(S, x, z, 0.22, 0.3, y, y + h - BAND, ry(a), C.mull); } };
    mull(r0 + IN); if (f.level > 5) mull(r1 - IN);   // 1〜5 階の外周（HQ.r1 = r83.5）の方立は下でまとめて立てる
  }
  { const n = Math.round((HQ.a1 - HQ.a0) * HQ.r1 / 3); for (let i = 1; i < n; i++) { const a = HQ.a0 + (HQ.a1 - HQ.a0) * i / n, [x, z] = P(HQ.r1 - IN, a); K.box(S, x, z, 0.22, 0.3, Q, top - BAND, ry(a), C.mull); } }
  // 研究ゾーンの広場側（r44、4・5 階）の白い縦の羽板（1.2 m おき）
  for (let a = HQ.a0 + 0.012; a < HQ.a1; a += 1.2 / 44) { const [x, z] = P(HQ.r0 + 10 - 0.05, a); K.box(S, x, z, 0.12, 0.6, Q + 12, top + 0.6, ry(a), C.wall); }
  // テラス（交流ゾーンの段：1 階の屋根は木、2 階の屋根は木、3 階の屋根は芝の屋上テラス）と半リングの空中回廊の着地の床
  sk(S, 34.15, 36.85, HQ.a0 + 0.01, HQ.a1 - 0.01, Q + 4 + 0.01, Q + 4 + 0.05, C.plank);
  sk(S, 37.15, 39.85, HQ.a0 + 0.01, HQ.a1 - 0.01, Q + 8 + 0.01, Q + 8 + 0.05, C.plank);
  sk(S, 40.15, 43.6, HQ.a0 + 0.01, HQ.a1 - 0.01, Q + 12 + 0.01, Q + 12 + 0.05, C.lawn);
  for (const al of [-2.35, -0.95]) { const d = 1.5 / 40.5; sk(S, 33.25, 44, al - d, al + d, Q + 11.7, Q + 12.06, C.plank); }
  // 屋上庭園（研究ゾーンの屋根。内と外の縁から 2 m 引いた r46〜64。研究の谷の天窓の区間を除く）と、研究の谷（吹き抜け）の上の楕円のガラスの天窓
  for (const [b0, b1] of [[HQ.a0 + 0.04, -1.9], [-1.24, HQ.a1 - 0.04]]) sk(S, HQ.research.r0 + 2, HQ.research.r1 - 2, b0, b1, top + 0.01, top + 0.05, C.lawn);
  const V = HQ.valley, ell = Array.from({ length: 32 }, (_, i) => { const t = i / 32 * 2 * PI; return P(V.r + V.dv * Math.sin(t), V.a + V.du * Math.cos(t) / V.ur); });
  K.slab(W, ell, [], top, top + 0.5, '#ffffff');
  for (let k = -3; k <= 3; k++) { const a = V.a + k * 0.12 * V.du / V.ur; K.beam(S, ...P(V.r - V.dv * 0.97, a), ...P(V.r + V.dv * 0.97, a), top + 0.5, top + 0.7, 0.3, C.wall); }   // 天窓の白い骨
  // 塔の頂部のガラスの冠（10 階の上）と白い屋根の板
  sk(W, HQ.control.r0 + 1.2, HQ.r1 - 1.2, TOWER[10][0] + 0.02, TOWER[10][1] - 0.02, Q + 40, Q + 42.6, '#ffffff');
  sk(S, HQ.control.r0 + 0.8, HQ.r1 - 0.8, TOWER[10][0] + 0.01, TOWER[10][1] - 0.01, Q + 42.6, Q + 43, C.wall);
  // 入口：扉（濃い目のガラスの板）と庇（白い板）。正面玄関（hq-main）は research.js の楕円のガラスのロビー、空中回廊の着地は上の床
  const door = (r, a, y, w = 2.4, canopy = true) => { const [x, z] = P(r, a); K.box(S, x, z, w, 0.12, y, y + 2.6, ry(a), C.door);
    if (canopy) { const out = r < 50 ? -1 : 1, [cx, cz] = P(r + out * 1.3, a); K.box(S, cx, cz, w + 1.6, 2.6, y + 3.0, y + 3.25, ry(a), C.wall); } };
  const E = Object.fromEntries(SHELL.entrances.map(e => [e.id, e]));
  door(34 + IN - 0.08, -2.02, Q); door(34 + IN - 0.08, -1.17, Q);   // 広場側の入口（西・東）
  door(HQ.r1 - IN + 0.08, -2.574, E['hq-monorail'].y, 2.4, false); door(HQ.r1 - IN + 0.08, -0.88, E['hq-dc-bridge'].y, 2.4, false);   // モノレールの連絡口（3 階）とデータセンターへの橋（5 階）
  { const a = HQ.a1, { x, z } = E['hq-east'], tx = -Math.sin(a), tz = Math.cos(a);   // 東の入口：東の妻面（角 a1）に扉、接線の向きに庇
    K.box(S, x + tx * 0.06, z + tz * 0.06, 2.4, 0.12, Q, Q + 2.6, -a, C.door); K.box(S, x + tx * 1.3, z + tz * 1.3, 4.0, 2.6, Q + 3.0, Q + 3.25, -a, C.wall); }

  const shell = S.mesh(lambert(K.night ? { emissive: NIGHT.baseEmissive } : {})); shell.userData.zone = 'hq-shell'; texturize(shell, { [C.plank]: 'deck', [C.lawn]: 'grass' });
  const wm = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }); wm.userData.window = true; wm.userData.ad = true;   // ad：配色の置き換え（ad-remap.js）で色を変えない
  const win = W.mesh(wm); win.userData.zone = 'hq-windows';
  K.add(shell); K.add(win);
  const sc = { traverse: f => [shell, win].forEach(f) }; setWindows(sc, K.night);
  return [shell, win];
}

// 本館を押す（クリック・タップ）と本館の内部（?plan=di）へ移る。本館の上に案内「本館の内部を見る」を出す（位置は毎フレーム、塔の上の点を画面へ写す）
export function link({ scene, cam, renderer, K }) {
  if (typeof document === 'undefined' || !cam || !renderer) return;
  const meshes = K.objects.filter(o => /^hq-(shell|windows)$/.test(o.userData.zone));
  const go = () => { const u = new URLSearchParams(location.search); u.set('plan', 'di'); u.delete('view'); location.href = '?' + u; };
  const tag = document.createElement('a'); tag.id = 'hq-go'; tag.textContent = '本館の内部を見る'; tag.href = '#';
  tag.style.cssText = `position:fixed;z-index:5;transform:translate(-50%,-100%);padding:4px 10px;font:13px sans-serif;color:#2E3640;background:${AD.base.white};border:1px solid ${AD.sub.paleBlue};border-radius:12px;text-decoration:none;white-space:nowrap;box-shadow:0 1px 3px rgba(0,0,0,.12)`;
  tag.addEventListener('click', e => { e.preventDefault(); go(); }); document.body.appendChild(tag);
  const anchor = new THREE.Vector3(...[P((HQ.control.r0 + HQ.r1) / 2, -1.57)].map(([x, z]) => [x, Q + 46, z])[0]), v = new THREE.Vector3();
  K.tick(() => { v.copy(anchor).project(cam); const on = Math.abs(v.x) < 0.95 && v.y < 0.9 && v.y > -0.95; tag.style.display = on ? '' : 'none';
    if (on) { tag.style.left = ((v.x + 1) / 2 * innerWidth) + 'px'; tag.style.top = ((1 - v.y) / 2 * innerHeight) + 'px'; } });
  const el = renderer.domElement, rc = new THREE.Raycaster(); let d0 = null;
  el.addEventListener('pointerdown', e => { d0 = e.isPrimary ? [e.clientX, e.clientY, performance.now()] : null; });
  el.addEventListener('pointerup', e => {
    if (!d0 || Math.hypot(e.clientX - d0[0], e.clientY - d0[1]) > 6 || performance.now() - d0[2] > 600) return;   // ドラッグ・長押しは移らない
    const r = el.getBoundingClientRect(); rc.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), cam);
    const hit = rc.intersectObjects(scene.children, true).find(h => h.object.isMesh && h.object.visible && !h.object.material?.transparent);   // 手前の不透明な物（研究棟・回廊・木）に当たったときは移らない
    if (hit && meshes.includes(hit.object)) go();
  });
}
