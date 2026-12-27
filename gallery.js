// 作品展示棟（GitHub Pages 版だけ）。本館の東に別棟を建て、本館の東の壁（道具カウンターの外側）から渡り廊下でつなぐ。部屋を押すと works.json の作品の説明を出す。
// core/ は旧研究所と同じ中身のまま保つため、展示棟の描画・当たり判定・カードはこのファイルだけで行う。
import * as THREE from 'three';
import { S, cam, cv, LAB_BOX, ROOM_PTS, corners, resize } from './core/scene.js';
import { box, grp, blob } from './core/building.js';
import { esc } from './core/config.js';
import { setCard, focusOn } from './core/ui.js?v=chatfix-1';
import { icon, section } from './icons.js';

const W = 0xffffff, LG = 0xf2f3f4, SV = 0xe2e6e8, WOOD = 0xd9c5a7, BLUE = 0xbbcfd9, INK = 0x2e3640;   // design/ART-DIRECTION.md の AD パレット
const AC = { g_research: 0x789cb7, g_taguri: 0xcf9c86, g_viz: 0x86a88b, g_lab: 0x789cb7, g_dev: 0xd9bc79, g_about: 0x86a88b };
const X0 = 48.2, RW = 4, NZ0 = 18, CZ0 = 23, CZ1 = 26, SZ1 = 31;   // 棟の範囲：x 48.2〜60.2（本館は x 46.6 まで）。北の部屋 z 18〜23、通路 z 23〜26、南の部屋 z 26〜31
const ROOMS = [['g_research', 0, 'n'], ['g_taguri', 1, 'n'], ['g_viz', 2, 'n'], ['g_lab', 0, 's'], ['g_dev', 1, 's'], ['g_about', 2, 's']]
  .map(([id, i, side]) => ({ id, side, x: X0 + i * RW, z: side === 'n' ? NZ0 : CZ1, w: RW, d: CZ0 - NZ0 }));
const X1 = X0 + RW * 3;

// 文字の板（canvas の文字を張った面）
function textTex(lines, w = 512, h = 128, o = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.fillStyle = o.bg || '#ffffff'; g.fillRect(0, 0, w, h); g.fillStyle = o.fg || '#2e3640'; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((t, i) => { g.font = `${i ? 500 : 700} ${i ? h * 0.2 : h * 0.3}px system-ui,"Hiragino Sans","Noto Sans JP",sans-serif`; g.fillText(t, w / 2, h * (lines.length === 1 ? 0.5 : 0.36 + i * 0.34)); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// Storyline 可視化の見本の絵（水平の線を短い S 字でつなぐ）
function storyTex(dark) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 288; const g = c.getContext('2d');
  g.fillStyle = dark ? '#2e3640' : '#ffffff'; g.fillRect(0, 0, 512, 288); g.fillStyle = dark ? '#3a4552' : '#eef1f4';
  g.beginPath(); g.roundRect(30, 40, 452, 110, 14); g.fill(); g.beginPath(); g.roundRect(30, 170, 452, 90, 14); g.fill();
  const ys = [[70, 70, 200, 200], [100, 190, 190, 110], [125, 125, 230, 230], [215, 95, 95, 80], [240, 240, 130, 130]], cols = ['#789cb7', '#cf9c86', '#86a88b', '#d9bc79', '#9a8fc0'];
  g.lineWidth = 6; g.lineCap = 'round';
  ys.forEach((y, i) => { g.strokeStyle = cols[i]; g.beginPath(); g.moveTo(40, y[0]);
    for (let k = 1; k < y.length; k++) { const x0 = 40 + (k - 1) * 145, x1 = x0 + 145; g.lineTo(x1 - 40, y[k - 1]); g.bezierCurveTo(x1 - 15, y[k - 1], x1 - 25, y[k], x1, y[k]); }
    g.lineTo(472, y[y.length - 1]); g.stroke(); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const plate = (tex, w, h, x, y, z, ry = 0, p = S) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); m.position.set(x, y, z); m.rotation.y = ry; p.add(m); return m; };
const glassMat = new THREE.MeshLambertMaterial({ color: 0xe9f5fa, transparent: true, opacity: 0.3, depthWrite: false });

// ---------- 建物 ----------
const B = grp(0, 0, 0);
box(X1 - X0, 0.1, SZ1 - NZ0, LG, (X0 + X1) / 2, -0.1, (NZ0 + SZ1) / 2, B);   // 床
box(X1 - X0, 0.012, CZ1 - CZ0, W, (X0 + X1) / 2, 0, (CZ0 + CZ1) / 2, B);      // 通路の床
// 渡り廊下：本館の東の壁（x 46.6。道具カウンターの南の空いた床の外側、z 23.9〜26.1）から展示棟の通路（z 23〜26）まで。床・腰壁・ガラス・屋根の梁を付け、2 つの棟がつながって見えるようにする
{ const bx0 = 46.72, bx1 = X0 + 0.15, bl = bx1 - bx0, bc = (bx0 + bx1) / 2, z0 = CZ0 + 0.9, z1 = CZ1 + 0.1;
  box(bl, 0.12, z1 - z0, W, bc, -0.1, (z0 + z1) / 2, B);
  for (const z of [z0, z1]) { box(bl, 0.9, 0.12, W, bc, 0, z, B); box(bl, 1.5, 0.05, W, bc, 0.9, z, B, { mat: glassMat }); box(bl, 0.12, 0.2, W, bc, 2.4, z, B); }
  for (const x of [bx0 + 0.1, bc, bx1 - 0.1]) box(0.1, 0.08, z1 - z0, W, x, 2.44, (z0 + z1) / 2, B); }
// 奥の 2 面（北・西）は高い壁、手前の 2 面（南・東）は低い壁（本館と同じカットアウェイ）。西の壁は通路の幅だけ開ける
box(X1 - X0, 3.4, 0.25, W, (X0 + X1) / 2, 0, NZ0, B);
box(0.25, 3.4, CZ0 - NZ0, W, X0, 0, (NZ0 + CZ0) / 2, B); box(0.25, 3.4, SZ1 - CZ1, W, X0, 0, (CZ1 + SZ1) / 2, B);
box(X1 - X0, 0.6, 0.25, W, (X0 + X1) / 2, 0, SZ1, B); box(0.25, 0.6, SZ1 - NZ0, W, X1, 0, (NZ0 + SZ1) / 2, B);
box(0.25, 0.6, CZ1 - CZ0, W, X1, 0, (CZ0 + CZ1) / 2, B);
// 部屋と通路の間の壁：腰の高さまで白、その上はガラス。入口（幅 1.4 m）を部屋の中央に開ける
for (const r of ROOMS) { const zl = r.side === 'n' ? CZ0 : CZ1, cx = r.x + r.w / 2, seg = (r.w - 1.4) / 2;
  for (const sx of [r.x + seg / 2, r.x + r.w - seg / 2]) { box(seg, 1.0, 0.12, W, sx, 0, zl, B); box(seg, 1.6, 0.05, W, sx, 1.0, zl, B, { mat: glassMat }); }
  box(r.w - 0.2, 0.012, r.d - 0.2, mix(AC[r.id]), cx, 0.001, r.z + r.d / 2, B);   }   // 部屋の床：部屋の色を白に 85 % 混ぜた淡い色
for (const i of [1, 2]) for (const [z0, z1] of [[NZ0, CZ0], [CZ1, SZ1]]) { box(0.12, 1.0, z1 - z0, W, X0 + i * RW, 0, (z0 + z1) / 2, B); box(0.05, 1.6, z1 - z0, W, X0 + i * RW, 1.0, (z0 + z1) / 2, B, { mat: glassMat }); }
function mix(c) { return new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.85).getHex(); }

// ---------- 部屋ごとの展示 ----------
const at = id => { const r = ROOMS.find(q => q.id === id); return grp(r.x + r.w / 2, 0, r.z + r.d / 2, B); };
{ const g = at('g_research');   // 研究：Storyline の画面と、VLM の読み取りを試す机
  box(2.4, 1.5, 0.1, INK, 0, 0.9, -2.2, g); plate(storyTex(true), 2.2, 1.24, 0, 1.65, -2.14, 0, g);
  box(1.8, 0.06, 0.8, WOOD, 0, 0.72, -0.4, g); for (const sx of [-0.8, 0.8]) box(0.06, 0.72, 0.7, SV, sx, 0, -0.4, g);
  box(0.6, 0.38, 0.04, INK, -0.3, 0.78, -0.6, g); box(0.5, 0.03, 0.35, LG, 0.4, 0.78, -0.35, g); blob(0, 0, -0.4, 2.2, 1.2, g); }
{ const g = at('g_taguri');     // たぐり：小さな舞台と幕、客席
  box(3.2, 0.3, 1.6, WOOD, 0, 0, -1.5, g); box(3.4, 2.6, 0.1, W, 0, 0, -2.3, g);
  for (const sx of [-1, 1]) box(0.7, 2.2, 0.12, AC.g_taguri, sx * 1.3, 0.3, -2.1, g); box(3.3, 0.35, 0.14, AC.g_taguri, 0, 2.35, -2.1, g);
  box(0.35, 0.9, 0.35, BLUE, -0.3, 0.3, -1.6, g); box(0.35, 0.9, 0.35, 0xd0c9c0, 0.4, 0.3, -1.4, g);   // 舞台の上の人物の見立て
  for (let i = -1; i <= 1; i++) for (const z of [0.6, 1.4]) { box(0.6, 0.45, 0.5, BLUE, i * 0.9, 0, z, g); box(0.6, 0.45, 0.1, BLUE, i * 0.9, 0.45, z + 0.22, g); } blob(0, 0, 1, 3.2, 1.9, g); }
{ const g = at('g_viz');        // 可視化：大きな Storyline の掲示と作業台
  box(3.4, 2.0, 0.08, W, 0, 0.5, -2.25, g); plate(storyTex(false), 3.2, 1.8, 0, 1.5, -2.2, 0, g);
  box(2.0, 0.06, 0.9, WOOD, 0, 0.72, 0.4, g); for (const sx of [-0.9, 0.9]) box(0.06, 0.72, 0.8, SV, sx, 0, 0.4, g);
  for (let i = 0; i < 4; i++) box(0.5, 0.01, 0.35, [0xd9bc79, 0x86a88b, 0xcf9c86, 0x789cb7][i], -0.7 + i * 0.47, 0.78, 0.4, g); blob(0, 0, 0.4, 2.4, 1.3, g); }
{ const g = at('g_lab');        // AI 研究所：本館の模型と計算機のラック
  box(1.8, 0.7, 1.4, W, -0.5, 0, 0.5, g); const md = grp(-0.5, 0.7, 0.5, g);
  [[-0.5, -0.4, 0.5, 0.4, 0.25], [0.1, -0.4, 0.6, 0.35, 0.3], [-0.5, 0.1, 0.45, 0.4, 0.2], [0.15, 0.15, 0.5, 0.45, 0.22]].forEach(([x, z, w, d, h]) => box(w, h, d, SV, x, 0, z, md));
  for (const sx of [1.1, 1.6]) { box(0.45, 1.9, 0.7, LG, sx, 0, -1.9, g); for (let k = 0; k < 6; k++) box(0.04, 0.04, 0.02, k % 2 ? 0x86a88b : 0x789cb7, sx - 0.12, 0.3 + k * 0.25, -1.54, g); } blob(0, 0, 0, 3, 2.6, g); }
{ const g = at('g_dev');        // 個人開発：机とノート PC、本棚
  box(1.6, 0.06, 0.8, WOOD, 0, 0.72, 0.6, g); for (const sx of [-0.7, 0.7]) box(0.06, 0.72, 0.7, SV, sx, 0, 0.6, g);
  box(0.5, 0.02, 0.35, SV, 0, 0.78, 0.6, g); const lid = box(0.5, 0.32, 0.02, INK, 0, 0.8, 0.43, g); lid.rotation.x = -0.25;
  box(2.6, 2.0, 0.4, W, 0, 0, 2.2, g); for (let r = 0; r < 3; r++) for (let k = 0; k < 7; k++) box(0.14, 0.42, 0.28, [WOOD, BLUE, 0xd0c9c0, 0xb8cbb8][(r + k) % 4], -1.05 + k * 0.33, 0.15 + r * 0.62, 2.15, g); blob(0, 0, 1.2, 2.8, 2.6, g); }
{ const g = at('g_about');      // 作者紹介：受付台と紹介の板
  box(2.0, 1.0, 0.6, W, 0, 0, 0.2, g); box(2.1, 0.05, 0.7, WOOD, 0, 1.0, 0.2, g);
  box(1.6, 2.0, 0.08, W, 0, 0.3, 2.2, g); plate(textTex(['on6848', '作品と研究の紹介'], 512, 256), 1.4, 0.7, 0, 1.6, 2.15, Math.PI, g); blob(0, 0, 0.2, 2.4, 1.1, g); }

// ---------- 部屋の札：HTML の文字を部屋の上に置く（3D の板の文字は縮小するとぼやけるため）。押すとその部屋のカードを開く ----------
const tagBox = document.createElement('div'); tagBox.id = 'gtags'; document.body.appendChild(tagBox);
const tst = document.createElement('style'); tst.textContent = `#gtags{position:fixed;inset:0;pointer-events:none;z-index:2}
#gtags button{position:absolute;transform:translate(-50%,-100%);pointer-events:auto;cursor:pointer;background:#ffffffee;border:1px solid #dde3ea;border-radius:8px;padding:2px 8px;font:700 12px/1.35 system-ui,"Hiragino Sans","Noto Sans JP",sans-serif;color:#1d2733;white-space:nowrap;box-shadow:0 1px 3px #1d273314}
#gtags button small{display:block;font-weight:500;font-size:10px;color:#5b6878}`; document.head.appendChild(tst);
const TAGS = [], tv = new THREE.Vector3();
fetch('works.json', { cache: 'no-store' }).then(r => r.json()).then(({ rooms: WK }) => {
  GALLERY.works = WK;
  for (const r of ROOMS) { const w = WK[r.id]; if (!w) continue; const b = document.createElement('button'); b.type = 'button';
    b.innerHTML = `${esc(w.room)}<small>${esc(w.title)}</small>`; b.onclick = () => openRoom(r); tagBox.appendChild(b); TAGS.push([b, r]); }
}).catch(() => { });
(function placeTags() {   // 画面の外の札と、先に置いた札に重なる札は隠す（縮小した全体表示で札が重ならないように）
  const put = [];
  for (const [b, r] of TAGS) { tv.set(r.x + r.w / 2, 2.6, r.z + r.d / 2).project(cam); let on = Math.abs(tv.x) < 1 && Math.abs(tv.y) < 1;
    const x = (tv.x + 1) / 2 * innerWidth, y = (1 - tv.y) / 2 * innerHeight, w = b.offsetWidth || 90, h = b.offsetHeight || 32, R = [x - w / 2, y - h, x + w / 2, y];
    if (on && put.some(q => R[0] < q[2] && q[0] < R[2] && R[1] < q[3] && q[1] < R[3])) on = false;
    b.style.visibility = on ? '' : 'hidden'; if (on) { b.style.left = x + 'px'; b.style.top = y + 'px'; put.push(R); } }
  requestAnimationFrame(placeTags); })();

// ---------- 全体表示の範囲に展示棟を入れる ----------
LAB_BOX.max.x = X1 + 0.5; ROOM_PTS.push(...corners(new THREE.Box3(new THREE.Vector3(X0, -0.5, NZ0), new THREE.Vector3(X1, 3.4, SZ1)))); resize();

// ---------- 部屋を押す：作品の説明のカード ----------
const GALLERY = { rooms: ROOMS, works: null };
globalThis.__gallery = GALLERY;
const ray = new THREE.Raycaster(), PL = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hp = new THREE.Vector3();
function roomAt(cx, cy) {
  const b = cv.getBoundingClientRect(); ray.setFromCamera({ x: (cx - b.left) / b.width * 2 - 1, y: -(cy - b.top) / b.height * 2 + 1 }, cam);
  if (!ray.ray.intersectPlane(PL, hp)) return null; return ROOMS.find(r => hp.x >= r.x && hp.x < r.x + r.w && hp.z >= r.z && hp.z < r.z + r.d) || null;
}
function cardHtml(w) {   // アイコン付きの見出しと箇条書き（works.json の sections）
  const tags = w.tags.length ? `<div class="row"><span class="tag">${esc(w.room)}</span>${w.tags.map(t => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : `<div class="row"><span class="tag">${esc(w.room)}</span></div>`;
  const links = w.links.length ? section('link', 'リンク', w.links.map(([t, u]) => `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(t)}</a>`), true) : '';
  return `<h3>${esc(w.title)}</h3>${tags}<div class="lead">${esc(w.lead)}</div>${w.sections.map(([k, h, items]) => section(k, h, items)).join('')}${links}`;
}
function openRoom(r) { const w = GALLERY.works?.[r.id]; if (!w) return;
  setCard(() => cardHtml(w)); focusOn(new THREE.Box3(new THREE.Vector3(r.x, 0, r.z), new THREE.Vector3(r.x + r.w, 2.2, r.z + r.d)), undefined, matchMedia('(pointer:coarse)').matches ? 'room' : undefined); }
let down = null;
cv.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; });
cv.addEventListener('pointerup', e => { const d = down; down = null; if (!d || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) return;
  const r = roomAt(e.clientX, e.clientY); if (r) setTimeout(() => openRoom(r), 350); });   // 本館の処理（300 ms 保留）が終わってから開く
cv.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && !down && roomAt(e.clientX, e.clientY)) cv.style.cursor = 'pointer'; });
