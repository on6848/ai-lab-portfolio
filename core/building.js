// lab/core/building.js：建物：床・壁・ドア・段差・家具を layout.json から作り、動かない部品を材質ごとに 1 つのメッシュへまとめる。
// 担当と書き換えの規則は lab/core/OWNERS.md。元は lab/index.html の 1 つの <script type="module">（2026-12-07 に分けた）。
import './roundb.js';   // 評価の順番を元の 1 ファイルと同じにする（前のモジュールの評価が終わってから、このモジュールを評価する）
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as NAV from '../nav.js';
import { hexOf, AGS, dept, POOL, LAY, OT, NW, ROOMS, RM, roomAt, WALLS, BW, BD, PUB } from './config.js';
import { C, M, mats, mix, S, ease } from './scene.js';
import { mountFacilities } from './roundb.js';
import { buildArcade } from './arcade.js';
import { buildCafe } from './cafeteria.js';

// ---------- 部品 ----------
const rbGeo = {}, bxGeo = {};
const rbg = (w, h, d, r) => rbGeo[[w, h, d, r]] ??= new RoundedBoxGeometry(w, h, d, 1, r);
const bxg = (w, h, d) => bxGeo[[w, h, d]] ??= new THREE.BoxGeometry(w, h, d);
const blobTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 4, 32, 32, 31);
  gr.addColorStop(0, 'rgba(38,58,86,0.5)'); gr.addColorStop(0.6, 'rgba(38,58,86,0.2)'); gr.addColorStop(1, 'rgba(38,58,86,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const blobMat = new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
const blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const blob = (x, y, z, w, d, p = S) => { const m = new THREE.Mesh(blobGeo, blobMat); m.scale.set(w, 1, d); m.position.set(x, y + 0.012, z); m.renderOrder = 1; p.add(m); return m; };
// y は底面。r は面取り半径。薄い板は面取りしない。
const box = (w, h, d, c, x, y, z, p = S, o = {}) => { const th = Math.min(w, h, d), m = new THREE.Mesh(th < 0.07 ? bxg(w, h, d) : rbg(w, h, d, o.r ?? Math.min(0.05, th / 2.6)), o.mat || M(c, o.e || 0));
  m.position.set(x, y + h / 2, z); m.castShadow = o.cast ?? th >= 0.07; m.receiveShadow = true; p.add(m); return m; };
const cyl = (rt, rb, h, seg, c, x, y, z, p = S, o = {}) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), o.mat || M(c)); m.position.set(x, y + h / 2, z); m.castShadow = true; m.receiveShadow = true; p.add(m); return m; };
const ico = (r, c, x, y, z, p, s = [1, 1, 1], det = 1) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, det), M(c)); m.position.set(x, y, z); m.scale.set(...s); m.castShadow = true; p.add(m); return m; };
const grp = (x, y, z, p = S) => { const g = new THREE.Group(); g.position.set(x, y, z); p.add(g); return g; };
const P = (par, g, c, x, y, z, o = {}) => { const m = new THREE.Mesh(g, o.mat || M(c)); m.position.set(x, y, z); if (o.s) m.scale.set(...o.s); m.castShadow = true; par.add(m); return m; };
const RB = (w, h, d, c, x, y, z, par, r = 0.03, mat) => P(par, rbg(w, h, d, r), c, x, y, z, { mat });
function codeMark(par, x, y, z, ry, s, c = 0x7fe3ff) {   // </> の印（細い板 3 本）
  const g = grp(x, y, z, par); g.rotation.y = ry; const k = 0.045 * s, m = new THREE.MeshBasicMaterial({ color: c });
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { const b = P(g, bxg(0.12 * s, k, 0.01), 0, sx * 0.14 * s, sy * 0.05 * s, 0, { mat: m }); b.rotation.z = -sx * sy * 0.8; b.castShadow = false; }
  const sl = P(g, bxg(0.17 * s, k, 0.01), 0, 0, 0, 0, { mat: m }); sl.rotation.z = 1.25; sl.castShadow = false; return g; }
function codeBox(par, s = 1) { const g = grp(0, 0, 0, par); RB(0.36 * s, 0.3 * s, 0.34 * s, 0x2a3441, 0, 0, 0, g, 0.03); for (const [x, z, ry] of [[0, 0.176 * s, 0], [0.186 * s, 0, Math.PI / 2], [-0.186 * s, 0, -Math.PI / 2]]) codeMark(g, x, 0, z, ry, s); g.visible = false; return g; }

const lineXZ = (x1, z1, x2, z2, y, c, w = 0.07) => { const d = Math.hypot(x2 - x1, z2 - z1), m = box(w, 0.025, d, c, (x1 + x2) / 2, y, (z1 + z2) / 2, S, { cast: false }); m.rotation.y = Math.atan2(x2 - x1, z2 - z1); return m; };
const ICON = { lead: '<path d="M4 18v-2a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v2M12 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/>', lit: '<path d="M4 4h6v16H4zM10 4h4v16h-4zM15 5l4-1 2 15-4 1z"/>', dev: '<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 6l-3 12"/>', review: '<path d="M5 4h14v16H5zM9 9l2 2 4-4M9 15h6"/>', qa: '<path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5"/>',
  ana: '<path d="M4 20V10M10 20V4M16 20v-7M3 20h18"/>', srv: '<path d="M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01"/>', mtg: '<path d="M3 5h18v10H8l-5 4z"/>', arc: '<path d="M3 7h18v13H3zM3 7l3-4h12l3 4M9 12h6"/>' };
// 画面：中に線（棒）を持ち、作業中はそれが更新される
const screens = [];
function screen(w, h, par, x, y, z) {
  const s = new THREE.Mesh(bxg(w, h, 0.012), new THREE.MeshLambertMaterial({ color: C.off, flatShading: true })); s.position.set(x, y, z); par.add(s);
  const bars = []; for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(bxg(w * 0.8, h * 0.11, 0.008), new THREE.MeshLambertMaterial({ color: 0xffffff })); b.position.set(0, h * (0.3 - i * 0.2), 0.008); b.visible = false; s.add(b); bars.push(b); }
  const o = { s, bars, w, on: false, c: 0, nextT: 0 }; screens.push(o); return o;
}
function setScreen(o, on, c, t) {
  if (on) { o.s.material.color.setHex(c); o.s.material.emissive.setHex(c); o.s.material.emissiveIntensity = 0.28;
    if (t > o.nextT) { o.nextT = t + 0.45; o.bars.forEach(b => { b.visible = true; const k = 0.25 + Math.random() * 0.75; b.scale.x = k; b.position.x = -o.w * 0.4 * (1 - k); }); } }
  else if (o.on !== on) { o.s.material.color.setHex(C.off); o.s.material.emissive.setHex(0); o.bars.forEach(b => b.visible = false); }
  o.on = on;
}
const cup = (p, x, y, z, c = 0xffffff) => { cyl(0.05, 0.04, 0.09, 8, c, x, y, z, p); box(0.025, 0.05, 0.025, c, x + 0.06, y + 0.02, z, p, { cast: false }); cyl(0.04, 0.04, 0.005, 8, 0x8a6a4a, x, y + 0.085, z, p); };
const plantR = id => { const R = FX(id); plant(R.x, R.z, R.s ?? 1, fl(R.x, R.z)); };
const plant = (x, z, s = 1, fy = 0) => { box(0.34 * s, 0.3 * s, 0.34 * s, 0xf0e9de, x, fy, z); ico(0.24 * s, C.green, x, fy + 0.52 * s, z, S, [1, 1.1, 1]); ico(0.16 * s, 0x7cd0a2, x + 0.1 * s, fy + 0.76 * s, z + 0.05 * s, S); blob(x, fy, z, 0.7 * s, 0.7 * s); };
const chair = (par, x, z, c, fy = 0) => { cyl(0.2, 0.2, 0.05, 8, c, x, 0.2, z, par); cyl(0.025, 0.025, 0.2, 5, C.leg, x, 0, z, par); box(0.4, 0.05, 0.05, C.leg, x, 0, z, par, { cast: false }); box(0.34, 0.26, 0.045, c, x, 0.28, z + 0.2, par); };
// ---------- 建物の骨格：床・壁・ドア・段差を、全て layout.json から作る ----------
const OPP = { n: 's', s: 'n', w: 'e', e: 'w' };
const FLC = { echat: 0xeadbc6, play: 0xdbe9f5, relax: 0xf1ead9, board: 0xe8cfa8, game: 0x4a4390, wel: 0xf3f2ee, lit: 0xdcb583, lead: 0xefbca6, rev: 0xbfcdf7, ana: 0xaee6d8, atr: 0xf5f6f8, dev: 0xf8e08f, srv: 0x707c8f, vlm: 0xb4e8f4, hall: 0xeceff3, qa: 0xdccff6, lob: 0xf2f4f7, cpass: 0xeceff3, cafe: 0xefd3ab, rest: 0xe7dcc6, kit: 0xe4eeea, nap: 0x8fb488, terrace: 0xe0dcd4, plaza: 0xe3e4e6, ecor: 0xeceff3, cnw: 0xeceff3, cne: 0xeceff3, csw: 0xeceff3, cse: 0xeceff3, pit: 0xe9d5b3, ehall: 0xf2f3f4, emcp: 0xf7f8f8, erepo: 0xf4eee0, enight: 0xdfe4f1, eduet: 0xf6e3da, emuse: 0xece4f6, emeet: 0xe6ebf7 };
const FKIND = { echat: 'wood', play: 'resin', relax: 'carpet', board: 'wood', game: 'carpet', wel: 'terrazzo', lit: 'wood', cafe: 'wood', rest: 'carpet', kit: 'tile', terrace: 'deck', lead: 'carpet', rev: 'carpet', nap: 'carpet', ana: 'resin', dev: 'resin', vlm: 'resin', srv: 'tile', qa: 'lattice', atr: 'terrazzo', hall: 'terrazzo', lob: 'terrazzo', cpass: 'terrazzo', plaza: 'stone', ecor: 'terrazzo', cnw: 'terrazzo', cne: 'terrazzo', csw: 'terrazzo', cse: 'terrazzo', pit: 'wood', ehall: 'resin', emcp: 'terrazzo', erepo: 'wood', eduet: 'carpet', emuse: 'carpet', emeet: 'carpet' };
const accOf = r => hexOf(r.accent), floC = r => FLC[r.id] ?? mix(accOf(r), 0xffffff, 0.8), wallC = r => mix(mix(floC(r), accOf(r), 0.3), 0x000000, 0.1);
const fl = (x, z) => roomAt(x, z)?.floor_h ?? 0;
const ZONES = {};
for (const r of ROOMS) ZONES[r.id] = { id: r.id, name: r.place?.length ? dept(r.place[0], r.name) : r.name, x: r.x + r.w / 2, z: r.z + r.d / 2, w: r.w, d: r.d, c: accOf(r), seats: [], stands: [], r };
const tint = c => mix(c, 0xffffff, 0.85);
const hexs = c => '#' + new THREE.Color(c).getHexString();
function ftex(kind, col, w, d) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = hexs(col); g.fillRect(0, 0, 128, 128);
  const dk = hexs(mix(col, 0x000000, 0.1)), lt = hexs(mix(col, 0xffffff, 0.3)); g.strokeStyle = dk; g.fillStyle = dk; g.lineWidth = 2;
  if (kind === 'wood' || kind === 'deck') { for (let y = 0; y < 128; y += kind === 'wood' ? 16 : 21) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); const o = ((y / 16) % 2) * 64; g.beginPath(); g.moveTo(o, y); g.lineTo(o, y + 16); g.stroke(); } }
  else if (kind === 'tile') { for (let i = 0; i <= 128; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(128, i); g.stroke(); } g.fillStyle = hexs(mix(col, 0xffffff, 0.12)); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) g.fillRect(i * 32 + 4, j * 32 + 4, 24, 24); }
  else if (kind === 'lattice') { g.strokeStyle = hexs(mix(col, 0xffffff, 0.55)); g.lineWidth = 3; for (let i = 0; i <= 128; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(128, i); g.stroke(); } }
  else if (kind === 'terrazzo') { for (let i = 0; i < 70; i++) { g.fillStyle = i % 3 ? hexs(mix(col, 0x9aa6b6, 0.35)) : hexs(mix(col, 0xe8c9a8, 0.5)); g.fillRect(Math.random() * 126, Math.random() * 126, 2 + Math.random() * 3, 2 + Math.random() * 2); } }
  else if (kind === 'stone') { g.lineWidth = 3; for (let i = 0; i <= 128; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 128); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(128, i); g.stroke(); } g.fillStyle = lt; g.fillRect(8, 8, 20, 12); g.fillRect(76, 72, 22, 12); }
  else if (kind === 'resin') { g.fillStyle = lt; for (let i = 0; i < 6; i++) g.fillRect((i * 53) % 118, (i * 37) % 118, 14, 3); }
  else { g.fillStyle = lt; for (let i = 0; i < 40; i++) g.fillRect(Math.random() * 126, Math.random() * 126, 2, 2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.repeat.set(Math.max(1, w / (kind === 'wood' ? 3 : 4)), Math.max(1, d / (kind === 'wood' ? 3 : 4))); return t; }
{ // 地面：建物の外は 1 色の鮮やかな色。影だけ別の板で受ける
  const g = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: C.ground })); g.position.y = -0.52; S.add(g);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.3 })); sh.position.set(BW / 2, -0.5, BD / 2); sh.receiveShadow = true; S.add(sh);
  const pad = new THREE.Mesh(mergeGeometries(ROOMS.map(r => new THREE.PlaneGeometry(r.w + 1.6, r.d + 1.6).rotateX(-Math.PI / 2).translate(r.x + r.w / 2, 0, r.z + r.d / 2))), new THREE.MeshBasicMaterial({ color: 0xe9edf1 })); pad.position.set(0, -0.51, 0); S.add(pad); }   // 建物の縁取り（薄い灰色）
const SLABC = 0xbac4d1;
for (const r of ROOMS) {   // 床の板（厚み 0.5。側面は 1 段暗い灰、上面は部屋ごとの素材）
  const top = r.floor_h, h = top + 0.5, kind = FKIND[r.id] || 'carpet', tm = new THREE.MeshLambertMaterial({ map: ftex(kind, floC(r), r.w, r.d) }), sm = new THREE.MeshLambertMaterial({ color: r.outdoor ? 0xc9c3b8 : SLABC });
  const q = ROOMS.find(q => q !== r && q.x >= r.x && q.z >= r.z && q.x + q.w <= r.x + r.w && q.z + q.d <= r.z + r.d);   // この部屋の中にある区画（アトリウムのラウンジ）。その分は床を抜き、まわりの 4 枚で作る
  const parts = q ? [[r.x, r.z, r.w, q.z - r.z], [r.x, q.z + q.d, r.w, r.z + r.d - q.z - q.d], [r.x, q.z, q.x - r.x, q.d], [q.x + q.w, q.z, r.x + r.w - q.x - q.w, q.d]] : [[r.x, r.z, r.w, r.d]];
  for (const [x, z, w, d] of parts) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), [sm, sm, tm, sm, sm, sm]); m.position.set(x + w / 2, (top - 0.5) / 2, z + d / 2); m.receiveShadow = true; m.userData.floor = r.id; S.add(m); } }
// 部屋の中の敷物：作業の範囲を、同じ色相の明るい色で一段下げて縁取る
const rug = (cx, cz, w, d, col, fy) => { fy ??= fl(cx, cz); box(w, 0.025, d, mix(col, 0x000000, 0.08), cx, fy, cz, S, { cast: false, r: 0.012 }); box(w - 0.22, 0.04, d - 0.22, mix(col, 0xffffff, 0.45), cx, fy, cz, S, { cast: false, r: 0.015 }); };

// ---- ドア（隣り合う 2 室の定義は 1 つにまとめる）----
const DOORS = []; { const seen = new Set(); for (const r of ROOMS) for (const d of r.doors || []) {
  const horiz = d.side === 'n' || d.side === 's', line = d.side === 'n' ? r.z : d.side === 's' ? r.z + r.d : d.side === 'w' ? r.x : r.x + r.w;
  const k = NAV.doorKey(r.id, d.to, horiz, line, (horiz ? r.x : r.z) + d.at); if (seen.has(k)) continue; seen.add(k);   // 同じ 2 室の間に、位置の違うドアを複数置ける（nav.js と同じ鍵）
  DOORS.push({ a: r.id, b: d.to, side: d.side, horiz, line, c: (horiz ? r.x : r.z) + d.at, w: d.w, auto: !!d.auto, glass: !!d.glass, conv: !!d.conveyor, stairs: !!d.stairs, ramp: !!d.ramp, main: !!d.main_entrance, gate: !!d.gate, open: !!d.open }); } }   // open：枠も扉の板も無い戸口（東棟）
const doorsOn = (si, ra, rb) => DOORS.filter(d => d.horiz === si.horiz && Math.abs(d.line - si.line) < 1e-6 && ((d.a === ra.id && d.b === rb?.id) || (d.b === ra.id && d.a === rb?.id)));
// ---- 壁 ----
const fmats = {}, fm = c => fmats[c] ??= new THREE.MeshLambertMaterial({ color: c, transparent: true, opacity: 0.2, depthWrite: false, flatShading: true });
const glassMat = new THREE.MeshLambertMaterial({ color: 0xbfe6f4, transparent: true, opacity: 0.3, depthWrite: false, emissive: 0x9fd4e8, emissiveIntensity: 0.15 });
const FADE = [], WSEG = [];   // FADE：キャラクターを隠すとき半透明にする壁・床。WSEG：衝突の元（壁の中心線）
function fadeBox(parts, bb) { FADE.push({ parts, bb, occ: false }); }
function wallMesh(w, h, d, c, x, y, z, fade, parts = []) { const o = M(c), m = new THREE.Mesh(w < 0.2 || d < 0.2 ? rbg(w, h, d, 0.02) : bxg(w, h, d), o); m.position.set(x, y + h / 2, z); m.receiveShadow = true; S.add(m); if (fade) { m.userData.dyn = 1; parts.push({ m, om: o, fm: fm(c) }); } return m; }
function sideInfo(r, s) { return s === 'n' ? { horiz: true, line: r.z, a0: r.x, n: r.w, out: -1 } : s === 's' ? { horiz: true, line: r.z + r.d, a0: r.x, n: r.w, out: 1 } : s === 'w' ? { horiz: false, line: r.x, a0: r.z, n: r.d, out: -1 } : { horiz: false, line: r.x + r.w, a0: r.z, n: r.d, out: 1 }; }
const GLASSG = [], SOL = 1.0;   // GLASSG：ガラスの面を 1 つのメッシュにまとめる元。SOL：間仕切りの下の不透明な部分の高さ（上は透ける）
const frostMat = new THREE.MeshLambertMaterial({ color: 0xe9f5fa, transparent: true, opacity: 0.3, depthWrite: false, emissive: 0xcfe6ee, emissiveIntensity: 0.2 });
function glassBox(w, h, d, x, y, z) { const g = bxg(w, h, d).clone(); g.translate(x, y + h / 2, z); GLASSG.push(g); }
function wallSeg(r, s, nb, si, u0, u1) {   // 軸方向 u0..u1 の壁 1 片
  if (u1 - u0 < 0.02) return; const back = s === 'n' || s === 'w', low = back && !!(r.low_walls?.includes(s) || nb?.low_walls?.includes(OPP[s])), ext = !nb || nb.outdoor || low,   // low：layout.json の low_walls（東棟。奥の部屋を隠さない低い壁）
    glass = !!(r.walls_glass?.includes(s) || nb?.walls_glass?.includes(OPP[s]));
  WSEG.push({ horiz: si.horiz, line: si.line, a: u0, b: u1 });
  let h, y0, th = 0.25, off;
  if (ext) { y0 = r.floor_h; h = !nb && back && !low ? WALLS.back_h - r.floor_h : WALLS.front_h; off = si.line - si.out * th / 2; }
  else if (back) { h = r.id === 'atr' ? WALLS.back_h : WALLS.partition_h; y0 = Math.min(r.floor_h, nb.floor_h); off = si.line; }
  else return;   // 手前側の壁は、向こうの部屋の壁に隠れる。見た目は作らず、衝突だけ残す
  const top = y0 + h, len = u1 - u0, mid = (u0 + u1) / 2, [cx, cz] = si.horiz ? [mid, off] : [off, mid], [bw, bd] = si.horiz ? [len, th] : [th, len], solidAll = ext, wc = wallC(r);
  const bb = new THREE.Box3(new THREE.Vector3(cx - bw / 2, y0, cz - bd / 2), new THREE.Vector3(cx + bw / 2, y0 + SOL, cz + bd / 2)), parts = [];
  if (glass) { wallMesh(bw, 0.35, bd, wc, cx, y0, cz, false); glassBox(bw, h - 0.35, bd * 0.4, cx, y0 + 0.35, cz);
    for (let k = Math.ceil(u0 / 2) * 2; k < u1; k += 2) { const [mx, mz] = si.horiz ? [k, cz] : [cx, k]; wallMesh(0.07, h - 0.35, 0.07, 0xffffff, mx, y0 + 0.35, mz, false); }
    wallMesh(si.horiz ? len : 0.3, 0.07, si.horiz ? 0.3 : len, 0xffffff, cx, top, cz, false); return; }
  if (solidAll) wallMesh(bw, h, bd, wc, cx, y0, cz, false);
  else { wallMesh(bw, SOL, bd, wc, cx, y0, cz, true, parts); glassBox(bw, h - SOL, bd * 0.5, cx, y0 + SOL, cz); fadeBox(parts, bb);
    for (const e of [u0, u1]) { const [mx, mz] = si.horiz ? [e, cz] : [cx, e]; wallMesh(0.07, h - SOL, 0.07, 0xffffff, mx, y0 + SOL, mz, false); } }
  wallMesh(si.horiz ? len : th + 0.05, 0.06, si.horiz ? th + 0.05 : len, 0xffffff, cx, top, cz, false);   // 上端の白い縁取り
  if (h > 1.5) wallMesh(si.horiz ? len : th + 0.012, 0.07, si.horiz ? th + 0.012 : len, accOf(r), cx, y0 + 0.88, cz, false);   // 腰の高さの部門色の線
  if (!nb && back && h > 2.5 && !r.no_windows?.includes(s)) for (let k = Math.ceil((u0 + 1.2) / 4.4) * 4.4 - 2.2; k < u1 - 1; k += 4.4) { if (k < u0 + 1) continue; const wx = si.horiz ? k : cx + th / 2 + 0.01, wz = si.horiz ? cz + th / 2 + 0.01 : k;   // 窓（奥の外壁）
    wallMesh(si.horiz ? 1.7 : 0.03, 1.1, si.horiz ? 0.03 : 1.7, 0xffffff, wx, y0 + 1.35, wz, false); wallMesh(si.horiz ? 1.5 : 0.04, 0.9, si.horiz ? 0.04 : 1.5, C.sky, wx, y0 + 1.45, wz, false); } }
for (const r of ROOMS) { if (r.outdoor) continue;
  for (const s of ['n', 's', 'w', 'e']) { const si = sideInfo(r, s); let runs = [], cur = null;
    for (let k = 0, n = Math.round(si.n / 0.1); k < n; k++) { const m = si.a0 + (k + 0.5) * 0.1, nb = si.horiz ? roomAt(m, si.line + si.out * 0.05) : roomAt(si.line + si.out * 0.05, m); const id = nb?.id ?? '', u0 = Math.round((si.a0 + k * 0.1) * 1e6) / 1e6, u1 = Math.round((si.a0 + (k + 1) * 0.1) * 1e6) / 1e6;   // 0.1 m 刻み（nav.js の buildArch と同じ）
      if (cur && cur.id === id) cur.u1 = u1; else runs.push(cur = { id, nb, u0, u1 }); }
    for (const rn of runs) { const ds = doorsOn(si, r, rn.nb).filter(d => d.c >= rn.u0 - 1e-6 && d.c <= rn.u1 + 1e-6).sort((a, b) => a.c - b.c); let a = rn.u0;
      for (const d of ds) { wallSeg(r, s, rn.nb, si, a, d.c - d.w / 2); a = d.c + d.w / 2; } wallSeg(r, s, rn.nb, si, a, rn.u1);
      if (!(s === 'n' || s === 'w') || !rn.nb || rn.nb.outdoor || r.low_walls?.includes(s) || rn.nb.low_walls?.includes(OPP[s])) continue;   // 戸口の上の壁（奥側の壁だけ。低い壁には無い）
      for (const d of ds) { if (d.open) continue; const hh = r.id === 'atr' ? WALLS.back_h : WALLS.partition_h, y0 = Math.min(r.floor_h, rn.nb.floor_h), base = Math.max(r.floor_h, rn.nb.floor_h) + 2.2, cx = si.horiz ? d.c : si.line, cz = si.horiz ? si.line : d.c, glass = r.walls_glass?.includes(s) || rn.nb.walls_glass?.includes(OPP[s]);
        if (!glass && y0 + hh > base) wallMesh(si.horiz ? d.w : 0.25, y0 + hh - base, si.horiz ? 0.25 : d.w, wallC(r), cx, base, cz, false); } } } }
// ドア枠（部屋の色）と、動くドアの板。自動ドアは両開きのガラスで、上に赤い表示灯
const doorLeaves = [];
for (const d of DOORS) { const A = RM[d.a], B = RM[d.b], base = Math.max(A.floor_h, B.floor_h), both = !A.outdoor && !B.outdoor, hi = both || d.auto || d.glass, col = accOf(A), [cx, cz] = d.horiz ? [d.c, d.line] : [d.line, d.c];
  d.x = cx; d.z = cz;
  if (hi && !d.open) { for (const sg of [-1, 1]) { const [jx, jz] = d.horiz ? [d.c + sg * (d.w / 2 + 0.05), d.line] : [d.line, d.c + sg * (d.w / 2 + 0.05)]; wallMesh(d.horiz ? 0.1 : 0.34, 2.25, d.horiz ? 0.34 : 0.1, col, jx, base, jz, false); }
    wallMesh(d.horiz ? d.w + 0.2 : 0.34, 0.12, d.horiz ? 0.34 : d.w + 0.2, col, cx, base + 2.2, cz, false);
    if (d.auto) { wallMesh(d.horiz ? 0.34 : 0.1, 0.1, d.horiz ? 0.1 : 0.34, 0xe5484d, cx, base + 2.34, cz, false).material = M(0xe5484d, 0.9); } }
  if (d.conv || d.gate || d.open) continue; const gl = d.auto || d.glass, n = gl ? 2 : 1, lw = gl ? d.w / 2 - 0.02 : d.w - 0.04;
  for (let i = 0; i < n; i++) { const m = new THREE.Mesh(bxg(d.horiz ? lw : 0.06, 2.0, d.horiz ? 0.06 : lw), gl ? glassMat : M(mix(col, 0xffffff, 0.55))); m.userData.dyn = 1; m.renderOrder = 2; S.add(m);
    doorLeaves.push({ m, d, i, n, lw, base, f: 0 }); } }
function setLeaves(dt) { for (const L of doorLeaves) { const d = L.d; L.f = ease(d.f);   // 開き具合は、ドアの状態（tickDoors）から
  const sg = L.n === 2 ? (L.i ? 1 : -1) : 1, closed = L.n === 2 ? sg * (d.w / 4) : 0, open = L.n === 2 ? sg * (d.w / 4 + d.w / 2 - 0.05) : d.w * 0.92, p = closed + (open - closed) * L.f;
  L.m.position.set(d.horiz ? d.c + p : d.line, L.base + 1.0, d.horiz ? d.line : d.c + p); } }
// ---- 段差と階段（低い側の部屋に作る）----
const RAMPS = [];
for (const d of DOORS) { const A = RM[d.a], B = RM[d.b], diff = Math.abs(A.floor_h - B.floor_h); if (diff < 0.05) continue; const lo = A.floor_h < B.floor_h ? A : B, hi = lo === A ? B : A, Ln = Math.max(1.0, diff * 2.0),
  dirv = d.horiz ? Math.sign(lo.z + lo.d / 2 - d.line) : Math.sign(lo.x + lo.w / 2 - d.line), wd = d.w + (d.stairs ? 0.6 : 0.2), n = Math.max(2, Math.round(diff / 0.18)), col = accOf(hi);
  const rp = { horiz: d.horiz, line: d.line, c: d.c, wd, dir: dirv, Ln, hi: hi.floor_h, lo: lo.floor_h };
  if (d.horiz) { rp.x0 = d.c - wd / 2; rp.x1 = d.c + wd / 2; rp.z0 = Math.min(d.line, d.line + dirv * Ln); rp.z1 = Math.max(d.line, d.line + dirv * Ln); } else { rp.z0 = d.c - wd / 2; rp.z1 = d.c + wd / 2; rp.x0 = Math.min(d.line, d.line + dirv * Ln); rp.x1 = Math.max(d.line, d.line + dirv * Ln); }
  RAMPS.push(rp);
  if (d.ramp) { const slope = Math.atan2(diff, Ln), mid = d.line + dirv * Ln / 2, len = Math.hypot(Ln, diff), [sx, sz] = d.horiz ? [wd, len] : [len, wd];   // 車いす用のスロープ（1 枚の斜面）
    const m = box(sx, 0.1, sz, 0xfafafa, d.horiz ? d.c : mid, (lo.floor_h + hi.floor_h) / 2 - 0.05, d.horiz ? mid : d.c, S, { r: 0.02 });
    if (d.horiz) m.rotation.x = dirv * slope; else m.rotation.z = -dirv * slope;
    const e = box(d.horiz ? sx : 0.06, 0.03, d.horiz ? 0.06 : sz, col, d.horiz ? d.c : d.line + dirv * Ln, hi.floor_h - diff * 0.999, d.horiz ? d.line + dirv * Ln : d.c, S, { cast: false }); }
  else for (let i = 0; i < n; i++) { const top = hi.floor_h - i * diff / n, a0 = i * Ln / n, a1 = (i + 1) * Ln / n, mid = d.line + dirv * (a0 + a1) / 2; const [sx, sz] = d.horiz ? [wd, a1 - a0] : [a1 - a0, wd];
    box(sx, top - lo.floor_h, sz, 0xfafafa, d.horiz ? d.c : mid, lo.floor_h, d.horiz ? mid : d.c, S, { r: 0.015 }); box(d.horiz ? sx : sx * 0.98, 0.02, d.horiz ? sz * 0.98 : sz, col, d.horiz ? d.c : mid, top, d.horiz ? mid : d.c, S, { cast: false }); }
  if (d.stairs) for (const sg of [-1, 1]) { const px = d.horiz ? d.c + sg * (wd / 2 - 0.04) : d.line + dirv * Ln / 2, pz = d.horiz ? d.line + dirv * Ln / 2 : d.c + sg * (wd / 2 - 0.04);   // 手すり
    const bar = box(d.horiz ? 0.05 : Ln, 0.05, d.horiz ? Ln : 0.05, 0xffffff, px, hi.floor_h + 0.9 - diff / 2, pz, S, { cast: false }); const sl = Math.atan2(diff, Ln) * (d.horiz ? 1 : 1); if (d.horiz) bar.rotation.x = dirv * sl; else bar.rotation.z = -dirv * sl;
    for (const a of [0, Ln]) cyl(0.03, 0.03, 0.9, 6, 0xffffff, d.horiz ? px : d.line + dirv * a, hi.floor_h - diff * a / Ln, d.horiz ? d.line + dirv * a : pz, S); } }
const fyAt = (x, z) => { let y = null; for (const p of RAMPS) if (x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1) { const dd = Math.abs((p.horiz ? z : x) - p.line), v = p.hi - (p.hi - p.lo) * Math.min(1, dd / p.Ln); y = y === null ? v : Math.max(y, v); }   // 2 つの段が重なる角（ラウンジの四隅）は高い方
  return y ?? fl(x, z); };
// ---- 障害物（衝突）と設備の登録 ----
// 家具は layout.json の furniture（種類・位置・回転）が唯一の元データ。描画の原点・衝突の形・利用位置は、同じ記録から作る（LAB-SPEC-physics.md 2 節）。
// 描画では FX(id)・gF(id) で記録を読む。衝突の形は nav.js が同じ記録と objtypes.json の既定値から作るため、描画の側で衝突を手で書かない。
const FR = Object.fromEntries((LAY.furniture || []).map(r => [r.id, r]));
const FX = id => { const R = FR[id]; if (!R) throw new Error('layout.json の furniture に ' + id + ' が無い'); R.drawn = true; return R; };
const gF = (id, p = S) => { const R = FX(id), g = grp(R.x, fl(R.x, R.z), R.z, p); g.rotation.y = NAV.recordRot(R); return g; };   // 記録の位置・回転に置いた部品のグループ（中は記録からの相対の座標）
const FT = pre => (LAY.furniture || []).filter(r => r.id.startsWith(pre)).map(r => FX(r.id));
const EQP = [];
const eq = (id, name, room, x0, x1, y0, y1, z0, z1, note) => EQP.push({ id, name, zone: room, box: new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1)), note });
const eqA = (id, name, fid, hx, hz, y0, y1, note) => { const R = FR[fid], fy = fl(R.x, R.z); eq(id, name, R.room, R.x - hx, R.x + hx, fy + y0, fy + y1, R.z - hz, R.z + hz, note); };   // 家具の記録を中心にした箱（部屋を動かしても付いてくる）

// ---------- 家具：2 色（白＋部屋の差し色）、角の丸い厚い形、小物。位置は部屋の矩形（layout.json）からの相対 ----------
const L = (id, u, v) => [RM[id].x + u, RM[id].z + v], acc = id => accOf(RM[id]);
const leds = [], fans = [], LEDM = [0, 1, 2, 3].map(i => M(i % 2 ? C.yel : C.cyan, 0.8).clone());
const desk = (zk, id, o = {}) => { const ZZ = typeof zk === 'string' ? ZONES[zk] : zk, Rd = FX(id), x = Rd.x, z = Rd.z;                 // 机・画面・椅子。rot＝0 は人が +z 側に座り -z を向く。位置・向き・幅は layout.json の記録
  const rot = NAV.recordRot(Rd), fy = fl(x, z), big = Rd.big, w = Rd.w ?? (big ? 2.2 : 1.5), g = grp(x, fy, z, S); g.rotation.y = rot; const ac = o.acc ?? mix(ZZ.c, 0xffffff, 0.3);
  box(w, 0.08, 0.72, C.desk, 0, 0.44, 0, g, { r: 0.035 }); for (const sx of [-1, 1]) box(0.07, 0.44, 0.64, ac, sx * (w / 2 - 0.07), 0, 0, g); box(w - 0.3, 0.22, 0.02, ac, 0, 0.18, -0.3, g, { cast: false });
  blob(0, 0, 0.1, w + 0.5, 1.9, g, 0.8);
  const scr = [], n = big ? 3 : 1;
  for (let i = 0; i < n; i++) { const a = (i - (n - 1) / 2) * 0.42, mx = (i - (n - 1) / 2) * 0.62; const m = grp(mx, 0.52, -0.2, g); m.rotation.y = -a * 0.7;
    box(0.06, 0.12, 0.05, C.leg, 0, 0, 0, m); box(0.5, 0.32, 0.04, C.ink, 0, 0.11, 0, m, { r: 0.015 }); scr.push(screen(0.44, 0.26, m, 0, 0.27, 0.025)); }
  box(0.34, 0.015, 0.11, 0xffffff, 0, 0.52, 0.14, g, { cast: false }); cup(g, w / 2 - 0.25, 0.52, 0.1, o.cup ?? ZZ.c);   // 小物：キーボード・マグカップ・書類・鉢
  box(0.26, 0.05, 0.19, C.paper, -w / 2 + 0.3, 0.52, 0.1, g); box(0.2, 0.035, 0.15, mix(ZZ.c, 0xffffff, 0.6), -w / 2 + 0.3, 0.57, 0.1, g, { cast: false }); cyl(0.05, 0.04, 0.07, 6, 0xffffff, w / 2 - 0.2, 0.52, -0.22, g); ico(0.07, C.green, w / 2 - 0.2, 0.64, -0.22, g, [1, 1, 1], 0);
  chair(g, 0, 0.58, o.chair ?? mix(ZZ.c, 0xffffff, 0.5));
  const u = Object.values(NW.uses).find(q => q.furn === id);   // 椅子の利用位置（nav.js が記録から作る）
  const seat = { x: u.x, z: u.z, y: fy, rot: u.rot, used: null, home: null, zone: ZZ.id, screens: scr, use: u }; ZZ.seats.push(seat); return seat; };
function shelf(par, x, z, w, h, rows, pal, seed = 0, rot = 0, o = {}) {   // 書架。正面は +z（rot で向きを変える）。白い枠＋色の本の 2 色。par の中の相対の座標
  const g = grp(x, o.fy ?? 0, z, par); g.rotation.y = rot; box(w, h, 0.22, o.body ?? 0xf3efe6, 0, 0, -0.16, g); blob(0, 0, 0.35, w + 0.3, 0.9, g);
  for (let r = 0; r < rows; r++) { box(w - 0.06, 0.04, 0.4, 0xdcd2c0, 0, 0.12 + r * (h - 0.2) / rows, 0.02, g, { cast: false }); let bx = -w / 2 + 0.12;
    for (let b = 0; b < Math.floor((w - 0.2) / 0.19); b++) { const bw = 0.13 + ((b * 7 + r * 3 + seed) % 4) * 0.025, bh = Math.min(0.34 + ((b + r + seed) % 3) * 0.05, (h - 0.2) / rows - 0.08); box(bw, bh, 0.28, pal[(seed + r + b) % pal.length], bx + bw / 2, 0.16 + r * (h - 0.2) / rows, 0.04, g, { cast: false, r: 0.012 }); bx += bw + 0.04; } }
  return g; }
const shelfR = (id, rows, pal, seed) => { const R = FX(id); return shelf(S, R.x, R.z, R.w, R.h, rows, pal, seed, NAV.recordRot(R), { fy: fl(R.x, R.z) }); };
function rack(id) {   // サーバーラック（背が高い）。LED は 4 つの色の組で点滅、ファンは回る
  const g = gF(id); box(1.1, 2.3, 0.85, 0xd3dce7, 0, 0, 0, g); blob(0, 0, 0.5, 1.5, 1.2, g); box(1.0, 0.1, 0.02, 0x8fa0b3, 0, 2.1, 0.43, g, { cast: false });
  for (let r = 0; r < 6; r++) { box(0.9, 0.2, 0.02, r % 2 ? 0xf6f8fa : 0xeaeff4, 0, 0.15 + r * 0.32, 0.43, g, { cast: false });
    for (const [lx, ci] of [[0.34, (r % 2) * 2], [0.22, (r % 2) * 2 + 1]]) { const l = box(0.07, 0.07, 0.02, 0, lx, 0.22 + r * 0.32, 0.44, g, { cast: false, mat: LEDM[ci] }); } }
  const fan = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.03, 3), M(C.cyan)); fan.position.set(0, 2.36, 0); fan.userData.dyn = 1; g.add(fan); fans.push(fan); return g; }

// ===== 文献資料室（lit）：天井までの本棚、中二階、閲覧台 =====
{ const r = RM.lit, pal = [C.blue, C.yel, C.org, C.cyan, 0xe9f0f7], fy = 0, ac = acc('lit');
  const mz = gF('lit.mezz'), mx = FR['lit.mezz'].x, mzz = FR['lit.mezz'].z;   // 中二階・書架・はしごは 1 つの記録（原点からの相対で描く）
  box(r.w - 0.3, 0.16, 3.5, 0xe9d5b3, r.x + r.w / 2 + 0.1 - mx, 2.04, r.z + 1.85 + 0.05 - mzz, mz, { r: 0.03 }); const px = [0.5, 0.36 * r.w, 0.64 * r.w, r.w - 0.5].map(u => r.x + u); for (const x of px) cyl(0.05, 0.05, 2.04, 6, 0xffffff, x - mx, 0, r.z + 3.4 - mzz, mz); for (const x of px) cyl(0.035, 0.035, 0.95, 6, 0xffffff, x - mx, 2.2, r.z + 3.45 - mzz, mz); box(r.w - 0.4, 0.06, 0.07, 0xffffff, r.x + r.w / 2 - mx, 3.1, r.z + 3.45 - mzz, mz, { cast: false });
  for (let i = 0; i < 3; i++) { const sx = r.x + r.w / 2 + (i - 1) * Math.max(1.95, (r.w - 2.2) / 2); shelf(mz, sx - mx, r.z + 0.55 - mzz, 1.9, 2.0, 4, pal, i, 0); shelf(mz, sx - mx, r.z + 0.5 - mzz, 1.9, 1.0, 2, pal, i + 1, 0, { fy: 2.2 }); }
  eq('shelf', '本棚（中二階つき）', 'lit', r.x + 0.3, r.x + r.w - 0.1, 0, 3.2, r.z + 0.2, r.z + 3.6, '文献と資料の保管。奥に中二階がある。');
  const lad = box(0.6, 2.4, 0.06, 0x8a6f3c, -2.5, 0, r.z + 3.75 - mzz, mz, { cast: false }); lad.rotation.x = -0.2;   // はしご（記録の中心から西へ 2.5 m。objtypes.json の「はしごの足元」と同じ位置）
  const lc = gF('lit.lectern'); box(0.7, 0.08, 0.5, C.side, 0, 0, 0, lc); cyl(0.07, 0.1, 0.9, 8, C.leg, 0, 0.08, 0, lc);   // 閲覧台
  const lt = grp(0, 1.0, 0, lc); lt.rotation.x = -0.5; box(0.8, 0.05, 0.55, C.wood, 0, 0, 0, lt); box(0.32, 0.02, 0.4, 0xf4ead8, -0.17, 0.05, 0, lt, { cast: false }); box(0.32, 0.02, 0.4, 0xf4ead8, 0.17, 0.05, 0, lt, { cast: false }); blob(0, 0, 0, 1.2, 1.0, lc, 0.8);
  eqA('stand', '閲覧台', 'lit.lectern', 0.6, 0.6, 0, 1.5, '文献調査の担当が、本を宙に広げてページをめくる。');
  const tb = gF('lit.table'); box(1.5, 0.08, 0.7, C.desk, 0, 0.44, 0, tb, { r: 0.035 }); for (const sx of [-1, 1]) box(0.07, 0.44, 0.6, mix(ac, 0xffffff, 0.35), sx * 0.68, 0, 0, tb); blob(0, 0, 0, 1.9, 1.2, tb, 0.8);
  for (let i = 0; i < 5; i++) box(0.34, 0.03, 0.24, i % 2 ? C.paper : 0xeaf3fb, -0.35 + (i % 3) * 0.08, 0.52 + i * 0.03, 0.02, tb, { cast: false }); box(0.3, 0.05, 0.22, C.yel, 0.35, 0.52, 0, tb, { cast: false }); cup(tb, -0.6, 0.52, 0.2, 0xcfd9f5);
  desk('lit', 'lit.desk');
  { const g = gF('lit.wagon'); box(0.7, 0.5, 0.5, mix(ac, 0xffffff, 0.5), 0, 0, 0, g); for (let i = 0; i < 3; i++) box(0.5, 0.05, 0.35, C.paper, 0, 0.5 + i * 0.05, 0, g, { cast: false }); }   // 本のワゴン
  { const g = gF('lit.boxes'); box(0.38, 0.28, 0.32, 0xcfb08a, 0, 0, 0, g); box(0.38, 0.28, 0.32, 0xd8bc98, 0, 0.28, 0, g); blob(0, 0, 0, 0.7, 0.6, g); } plantR('lit.plant'); rug(r.x + 3.6, r.z + 6.0, 4.6, 3.2, ac); }

// ===== 研究統括室（lead）：大型モニター、所長の机、書類トレイ、研究計画の板。床は 0.8 m の台 =====
const wm = [];
{ const r = RM.lead, fy = r.floor_h, cx = FR['lead.monitor'].x, ac = acc('lead');   // cx：大型モニターの中心（記録の位置。部屋の中央とは限らない）
  FX('lead.monitor'); box(4.4, 1.8, 0.1, C.ink, cx, fy + 0.9, r.z + 0.38, S, { r: 0.03 }); const wsc = box(4.1, 1.5, 0.02, 0xf5f8fb, cx, fy + 1.05, r.z + 0.45, S, { cast: false }); wsc.material = new THREE.MeshLambertMaterial({ color: 0xf5f8fb, emissive: 0xf5f8fb, emissiveIntensity: 0.1 });
  const n = Math.max(1, AGS.length), pitch = 3.6 / n, bw = Math.min(0.44, pitch * 0.62);
  AGS.forEach((a, i) => { const b = box(bw, 1, 0.02, hexOf(a.color), cx - 1.8 + (i + 0.5) * pitch, fy + 1.12, r.z + 0.47, S, { cast: false }); b.geometry = bxg(bw, 1, 0.02).clone().translate(0, 0.5, 0); b.position.y = fy + 1.12; b.scale.y = 0.1; b.userData.k = a.id; b.userData.dyn = 1; wm.push(b); });
  for (let i = 0; i < 4; i++) box(3.6, 0.015, 0.02, 0xe3eaf1, cx, fy + 1.12 + i * 0.32, r.z + 0.48, S, { cast: false }); box(1.4, 0.1, 0.02, ac, cx - 1.2, fy + 2.38, r.z + 0.48, S, { cast: false });
  eq('monitor', '大型モニター', 'lead', cx - 2.2, cx + 2.2, fy + 0.9, fy + 2.7, r.z + 0.2, r.z + 0.7, '担当ごとの並列の作業数を棒の高さで示す。');
  rug(r.x + r.w / 2 - 0.5, r.z + 3.0, Math.min(6.0, r.w - 3.6), 3.2, ac);
  globalThis.dskA = desk('lead', 'lead.desk', { chair: 0xfbe4d6 });   // 人の席。顔がカメラ側に見える向き
  const tb = gF('lead.plan'); for (const sx of [-0.95, 0.95]) box(0.06, 0.45, 0.06, C.leg, sx, 0, 0.12, tb);   // 作業の手順の棚（4 列 2 段）。終えた手順の道具の模型は steps.js が並べる
  box(2.2, 1.55, 0.06, mix(ac, 0xffffff, 0.72), 0, 0.42, -0.03, tb); for (const y of [0.42, 1.11, 1.91]) box(2.2, 0.06, 0.44, 0xffffff, 0, y, 0.18, tb); for (const x of [-1.07, 1.07]) box(0.06, 1.5, 0.44, 0xffffff, x, 0.44, 0.18, tb); box(2.2, 0.08, 0.46, ac, 0, 1.96, 0.18, tb, { cast: false }); blob(0, 0, 0.25, 2.5, 0.9, tb);
  eqA('plan', '研究計画のボード', 'lead.plan', 0.95, 0.95, 0, 2.0, 'タスクの板。');
  const tr = gF('lead.tray'); box(0.9, 0.5, 0.5, mix(ac, 0xffffff, 0.45), 0, 0, 0, tr); box(0.5, 0.04, 0.34, 0xffffff, 0, 0.5, 0, tr); for (let i = 0; i < 3; i++) box(0.38, 0.03, 0.28, i % 2 ? C.paper : 0xfdebd7, 0, 0.54 + i * 0.035, 0, tr, { cast: false }); eqA('tray', '承認待ちの書類トレイ', 'lead.tray', 0.5, 0.3, 0, 0.8, '判断待ちの書類を置く台。');
  const mt = gF('lead.mtable'), Rm = FR['lead.mtable']; cyl(0.55, 0.55, 0.05, 14, 0xffffff, 0, 0.5, 0, mt); cyl(0.08, 0.28, 0.5, 8, ac, 0, 0, 0, mt); blob(0, 0, 0, 2.6, 2.6, mt, 0.9); cup(mt, 0.2, 0.55, 0.1, C.yel); box(0.3, 0.02, 0.22, C.paper, -0.2, 0.55, -0.1, mt, { cast: false });
  for (const a of Rm.stools.a) cyl(0.17, 0.17, 0.05, 8, mix(ac, 0xffffff, 0.5), Math.sin(a) * Rm.stools.r, 0.46, Math.cos(a) * Rm.stools.r, mt);
  plantR('lead.plant1'); plantR('lead.plant2'); plantR('lead.plant3');
  const kx = cx - 3.0, clk = cyl(0.42, 0.42, 0.06, 20, 0xffffff, kx, fy + 2.0, r.z + 0.34, S); clk.rotation.x = Math.PI / 2; globalThis.hH = box(0.04, 0.26, 0.02, C.ink, kx, fy + 2.0, r.z + 0.4, S, { cast: false }); globalThis.hM = box(0.025, 0.36, 0.02, C.ink, kx, fy + 2.0, r.z + 0.41, S, { cast: false });   // 時計（大型モニターの西）
  hH.geometry = bxg(0.04, 0.26, 0.02).translate(0, 0.13, 0); hM.geometry = bxg(0.025, 0.36, 0.02).translate(0, 0.18, 0); hH.position.y = hM.position.y = fy + 2.0; hH.userData.dyn = hM.userData.dyn = 1; }

// ===== 学術審査室（rev）：書類の棚、審査の机、チェックリストの板、比較用のモニター =====
const checklist = { n: 0, ticks: [], rows: [] };
{ const r = RM.rev, ac = acc('rev'), pal = [0x5a7ff0, 0xffffff, 0xcfd9f5, 0xe9f0f7, 0x2a3441];
  ['rev.shelf1', 'rev.shelf2', 'rev.shelf3'].forEach((id, i) => shelfR(id, 4, pal, i)); eq('rshelf', '査読資料の棚', 'rev', FR['rev.shelf1'].x - 0.8, FR['rev.shelf3'].x + 0.8, 0, 2.2, r.z + 0.2, r.z + 0.9, '審査する資料の保管。');
  const bd = gF('rev.check'); for (const sx of [-0.6, 0.6]) box(0.06, 0.4, 0.06, C.leg, sx, 0, 0, bd); box(1.5, 1.05, 0.06, 0xffffff, 0, 0.35, 0, bd, { r: 0.03 }); box(1.5, 0.12, 0.07, 0x5a7ff0, 0, 1.28, 0, bd, { cast: false });
  for (let i = 0; i < 6; i++) { const y = 1.15 - i * 0.13; checklist.rows.push(y); box(0.09, 0.09, 0.012, 0xd5dde6, -0.6, y - 0.05, 0.035, bd, { cast: false }); box(0.5 + (i * 3 % 4) * 0.12, 0.04, 0.012, 0xc9d3de, -0.15 + (i * 3 % 4) * 0.06, y - 0.025, 0.035, bd, { cast: false });
    const t = grp(-0.6, y - 0.01, 0.045, bd); const a = box(0.05, 0.012, 0.012, 0xe5484d, -0.02, 0, 0, t, { cast: false }); a.rotation.z = -0.8; const b = box(0.1, 0.012, 0.012, 0xe5484d, 0.025, 0.012, 0, t, { cast: false }); b.rotation.z = 0.8; t.visible = false; t.traverse(o => o.userData.dyn = 1); checklist.ticks.push(t); }
  blob(0, 0, 0.3, 1.9, 0.9, bd, 0.7); eqA('board', 'チェックリストの板', 'rev.check', 0.8, 0.4, 0, 1.8, '学術審査の担当が、赤ペンで 1 行ずつ確認して印を付ける。印が増えるのは、実データで作業中のときだけ。');
  desk('rev', 'rev.desk1'); desk('rev', 'rev.desk2');
  const cmp = gF('rev.cmp'); box(3.0, 0.08, 0.8, C.desk, 0, 0.44, 0, cmp, { r: 0.035 }); for (const sx of [-1, 1]) box(0.07, 0.44, 0.7, mix(ac, 0xffffff, 0.35), sx * 1.4, 0, 0, cmp); blob(0, 0, 0, 3.5, 1.4, cmp, 0.8);
  for (let i = 0; i < 3; i++) { box(0.5, 0.34, 0.04, C.ink, -0.9 + i * 0.9, 0.55, -0.15, cmp, { r: 0.015 }); screen(0.44, 0.26, cmp, -0.9 + i * 0.9, 0.72, -0.12); }
  { const B = FX('rev.wallboard'); box(1.9, 1.0, 0.05, 0xffffff, B.x, 1.0, B.z, S, { r: 0.02 }); box(1.9, 0.1, 0.06, ac, B.x, 2.0, B.z + 0.01, S, { cast: false }); for (let i = 0; i < 4; i++) box(1.3 - i * 0.2, 0.05, 0.02, i % 2 ? 0x5a7ff0 : 0xc9d3de, B.x - 0.2, 1.2 + i * 0.2, B.z + 0.04, S, { cast: false }); }
  { const g = gF('rev.bench'); box(1.6, 0.4, 0.5, 0xf6f6f4, 0, 0, 0, g, { r: 0.1 }); box(1.6, 0.12, 0.5, ac, 0, 0.4, 0, g, { r: 0.05 }); }   // 窓際のベンチ
  plantR('rev.plant1'); plantR('rev.plant2'); rug(r.x + r.w / 2, r.z + 4.2, r.w - 1.6, 3.0, ac); }

// ===== データ分析・可視化室（ana）：壁一面のグラフ、分析用の机、仮説の板 =====
const graphBars = [];
{ const r = RM.ana, ac = acc('ana'), G = FX('ana.graph'); box(0.1, 2.0, 3.6, 0xe6edf4, G.x, 0.4, G.z, S); box(0.04, 1.7, 3.3, 0xffffff, G.x + 0.08, 0.55, G.z, S, { cast: false });
  for (let i = 0; i < 7; i++) { const b = box(0.03, 1, 0.26, 0, G.x + 0.12, 0.7, G.z - 1.5 + i * 0.4, S, { cast: false, mat: M([C.blue, C.cyan, C.yel, C.org][i % 4]) }); b.geometry = bxg(0.03, 1, 0.26).clone().translate(0, 0.5, 0); b.scale.y = 0.3 + (i * 37 % 10) / 14; b.userData.h = b.scale.y; b.position.y = 0.7; b.userData.dyn = 1; graphBars.push(b); }
  box(0.9, 0.1, 3.6, ac, G.x, 0.4, G.z, S, { cast: false }); eq('graph', '分析の大型ディスプレイ', 'ana', G.x - 0.2, G.x + 0.3, 0.4, 2.4, G.z - 1.9, G.z + 1.9, '分析結果の図を壁一面に出す。');
  for (const id of ['ana.desk1', 'ana.desk2', 'ana.desk3', 'ana.desk4']) desk('ana', id);
  const hb = gF('ana.hyp'); for (const sx of [-0.6, 0.6]) box(0.06, 0.4, 0.06, C.leg, sx, 0, 0, hb); box(1.5, 1.05, 0.06, 0xffffff, 0, 0.35, 0, hb, { r: 0.03 }); box(1.5, 0.12, 0.07, ac, 0, 1.28, 0, hb, { cast: false });
  for (let i = 0; i < 4; i++) box(0.5 + (i * 3 % 4) * 0.2, 0.05, 0.012, i % 2 ? 0xc9d3de : mix(ac, 0xffffff, 0.4), -0.2, 1.0 - i * 0.2, 0.04, hb, { cast: false }); blob(0, 0, 0.3, 1.9, 0.9, hb, 0.7); eqA('hyp', '仮説と考察のボード', 'ana.hyp', 0.8, 0.3, 0, 1.8, '仮説と考察を貼る。');
  { const g = gF('ana.printer'); box(0.7, 0.9, 0.5, mix(ac, 0xffffff, 0.5), 0, 0, 0, g); box(0.6, 0.18, 0.4, 0xf4f6f8, 0, 0.9, 0, g); } globalThis.__paper = box(0.34, 0.01, 0.3, C.paper, FR['ana.printer'].x, 1.0, FR['ana.printer'].z + 0.25, S, { cast: false }); __paper.visible = false; __paper.userData.dyn = 1;
  plantR('ana.plant1'); plantR('ana.plant2'); rug(r.x + r.w / 2, r.z + 4.5, r.w - 1.2, 5.2, ac); }

// ===== 中央アトリウム（atr）：会議テーブル、共有ホワイトボード、案内図、ベンチ。北と西に成果展示の回廊（中二階）=====
const pile = gF('atr.pile'); let pingpongBall = null;
{ const r = RM.atr, ac = acc('atr'), M2 = LAY.rooms.find(q => q.id === 'atr').mezzanine, gh = M2.h, gd = M2.depth, gm = mix(0xf3d9cf, 0xffffff, 0.2);
  // 回廊（高さ gh の床板。キャラクターを隠すとき半透明にする）
  const ED = r.mezzanine_edges || M2.edges || ['n', 'w'], hasN = ED.includes('n'), hasW = ED.includes('w');   // 回廊を掛ける辺。北の辺に掛けると、全体表示で北の通路が隠れる
  const bands = [...(hasN ? [{ x0: r.x, x1: r.x + r.w, z0: r.z, z1: r.z + gd }] : []), ...(hasW ? [{ x0: r.x, x1: r.x + gd, z0: r.z + (hasN ? gd : 0), z1: r.z + r.d }] : [])];
  for (const b of bands) { const parts = [], w = b.x1 - b.x0, d = b.z1 - b.z0; wallMesh(w, 0.16, d, gm, b.x0 + w / 2, gh - 0.16, b.z0 + d / 2, true, parts); fadeBox(parts, new THREE.Box3(new THREE.Vector3(b.x0, gh - 0.16, b.z0), new THREE.Vector3(b.x1, gh, b.z1)));
    box(w, 0.05, d, 0xffffff, b.x0 + w / 2, gh, b.z0 + d / 2, S, { cast: false, r: 0.02 }).scale.set(0.97, 1, 0.97); }
  for (const R of FT('atr.post')) cyl(0.1, 0.1, gh - 0.16, 8, 0xffffff, R.x, 0, R.z, S);
  const rail = (x0, z0, x1, z1) => { const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 1.3)); for (let i = 0; i <= n; i++) cyl(0.03, 0.03, 0.95, 6, 0xffffff, x0 + (x1 - x0) * i / n, gh, z0 + (z1 - z0) * i / n, S); lineXZ(x0, z0, x1, z1, gh + 0.95, 0xffffff, 0.07); lineXZ(x0, z0, x1, z1, gh + 0.5, mix(ac, 0xcfd6de, 0.5), 0.04); };
  const SR = FR['atr.stairs'], sAlongX = Math.abs(Math.sin(NAV.recordRot(SR))) > 0.5;   // 回廊への階段。向きは記録の rot（東西に上がるときは、西の回廊の東の縁へ着く）
  if (hasN) rail(r.x + 3.2, r.z + gd, r.x + r.w - 0.05, r.z + gd);
  if (hasW) { if (hasN) rail(r.x + gd, r.z + 4.4, r.x + gd, r.z + r.d - 0.05); else { if (sAlongX) { rail(r.x + gd, r.z + 0.05, r.x + gd, SR.z - 0.65); rail(r.x + gd, SR.z + 0.65, r.x + gd, r.z + r.d - 0.05); } else rail(r.x + gd, r.z + 0.05, r.x + gd, r.z + r.d - 0.05); } }
  const exh = [[C.blue, 0.9], [C.org, 0.6], [C.green, 1.0], [C.yel, 0.7], [C.cyan, 0.8]];   // 展示台と展示物（完了した実験・図・論文）。北の回廊が無いときは、西の回廊に並べる
  exh.forEach(([c, h], i) => { const [x, z] = hasN ? [r.x + 2.6 + i * (r.w - 4.0) / 4, r.z + 0.9] : [r.x + 1.25, r.z + 3.6 + i * (r.d - 5.0) / 4]; box(0.8, 0.5, 0.6, 0xffffff, x, gh, z, S, { r: 0.05 }); box(0.5, h * 0.6, 0.4, c, x, gh + 0.5, z, S, { r: 0.04 }); });
  for (let i = 0, n = Math.floor((r.d - 3.5) / 2.6); i < n; i++) { const z = r.z + (hasN ? 2.9 : 2.2) + i * 2.6; box(0.06, 0.9, 1.2, 0xffffff, r.x + 0.3, gh + 0.6, z, S, { r: 0.02 }); box(0.07, 0.55, 0.9, [C.blue, C.org, C.cyan][i % 3], r.x + 0.32, gh + 0.78, z, S, { cast: false }); }
  eq('gallery', '成果展示の回廊', 'atr', r.x, r.x + (hasN ? r.w : gd), gh - 0.2, gh + 1.4, r.z, r.z + (hasN ? gd : r.d), '完了した実験・図・論文・マイルストーンを展示する（回廊からアトリウムを見下ろせる）。');
  { const g = gF('atr.stairs'), steps = 6; for (let i = 0; i < steps; i++) { const top = gh - i * gh / steps; box(1.2, top, 0.42, 0xfafafa, 0, 0, 8.2 + i * 0.4 - 9.3, g, { r: 0.02 }); box(1.2, 0.03, 0.42, ac, 0, top, 8.2 + i * 0.4 - 9.3, g, { cast: false }); } }   // 回廊への階段（北西の角。向きは記録の rot）
  const wb = gF('atr.wb'); box(2.0, 1.2, 0.06, 0xffffff, 0, 0.55, 0, wb, { r: 0.02 }); box(2.1, 0.06, 0.1, ac, 0, 0.5, 0.02, wb, { cast: false }); for (const sx of [-0.85, 0.85]) box(0.06, 0.6, 0.06, C.leg, sx, 0, 0, wb);
  [[-0.5, 1.4, C.blue, 0.8], [-0.3, 1.2, C.org, 0.6], [0.5, 1.3, C.cyan, 0.5]].forEach(([x, y, c, w]) => box(w, 0.07, 0.01, c, x, y - 0.35, 0.04, wb, { cast: false })); eqA('wb', '共有ホワイトボード', 'atr.wb', 0.5, 1.1, 0, 1.8, '会議と受け渡しの共有ボード。');
  const mp = gF('atr.map'); for (const sx of [-0.4, 0.4]) box(0.06, 0.9, 0.06, C.leg, sx, 0, 0, mp); box(1.2, 0.9, 0.06, 0xffffff, 0, 0.9, 0, mp, { r: 0.03 }); box(1.2, 0.1, 0.07, ac, 0, 1.8, 0, mp, { cast: false }); for (let i = 0; i < 5; i++) box(0.3, 0.2, 0.02, [C.blue, C.org, C.cyan, C.yel, C.green][i], -0.4 + (i % 3) * 0.4, 1.3 + Math.floor(i / 3) * 0.3, 0.04, mp, { cast: false }); eqA('map', '館内の案内図', 'atr.map', 0.7, 0.2, 0.9, 2.0, '部屋の配置を示す案内図。');
  for (const R of FT('atr.bench')) { const g = gF(R.id); box(0.5, 0.35, 0.5, 0xffffff, 0, 0, 0, g, { r: 0.08 }); box(0.5, 0.1, 0.5, ac, 0, 0.35, 0, g, { r: 0.04 }); }   // ベンチ
  for (const R of FT('atr.wait-')) {
    const g = gF(R.id), color = R.place === 'approval_wait' ? C.yel : C.cyan;
    box(0.5, 0.35, 0.5, 0xffffff, 0, 0, 0, g, { r: 0.08 });
    box(0.5, 0.1, 0.5, color, 0, 0.35, 0, g, { r: 0.04 });
  }
  plantR('atr.plant1'); plantR('atr.plant2');
  box(1.5, 0.35, 1.1, mix(ac, 0xcfd6de, 0.5), 0, 0, 0, pile); blob(0, 0, 0, 2.0, 1.6, pile, 0.9); eqA('pile', '成果物の山', 'atr.pile', 0.8, 0.6, 0, 1.6, '完了した成果物が 1 件ずつ積み上がる。');
  const pt = RM.pit; if (pt) { rug(pt.x + pt.w / 2, pt.z + pt.d / 2, pt.w - 2.6, pt.d - 2.6, acc('pit'));   // ラウンジ（一段下がった区画）の敷物
    eq('pit', pt.name, 'pit', pt.x + 1, pt.x + pt.w - 1, pt.floor_h, pt.floor_h + 0.05, pt.z + 1, pt.z + pt.d - 1, 'アトリウムの中心を 0.3 m 下げたラウンジ。シンボルツリーの円形ベンチとベンチがある。北・西・東は段、南はスロープ。'); } }

// ===== 研究開発室（dev）：開発用 PC、共用の机（サブエージェント 6 席）、コードの棚、部品の棚、集計の板 =====
const sheet = { cells: [], n: 0 }, SUB = { id: 'sub', name: '作業ホール', x: RM.ehall.x + RM.ehall.w / 2, z: RM.ehall.z + RM.ehall.d / 2, w: RM.ehall.w, d: RM.ehall.d, c: 0x789cb7, seats: [], stands: [] };   // サブエージェントの席は東棟の作業ホール（2026-12-25）。机は下の「東棟」で置く
{ const r = RM.dev, ac = acc('dev'), pal = [C.blue, C.yel, C.org, C.cyan, 0xe9f0f7];
  shelfR('dev.shelf1', 5, pal, 3); shelfR('dev.shelf2', 5, pal, 1); eq('code', 'コードの棚', 'dev', FR['dev.shelf1'].x - 0.8, FR['dev.shelf2'].x + 0.9, 0, 2.4, r.z + 0.3, r.z + 1.0, 'コードと資料の棚。');
  const sb = gF('dev.sheet'); for (const sx of [-0.5, 0.5]) box(0.06, 0.1, 0.06, C.leg, sx, 0, 0, sb); box(1.3, 0.95, 0.06, 0xffffff, 0, 0.05, 0, sb, { r: 0.03 }); box(1.3, 0.13, 0.07, ac, 0, 0.9, 0, sb, { cast: false });
  for (let i = 0; i <= 4; i++) box(1.2, 0.012, 0.01, 0xaebbc9, 0, 0.12 + i * 0.16, 0.035, sb, { cast: false }); for (let j = 0; j <= 3; j++) box(0.012, 0.64, 0.01, 0xaebbc9, -0.6 + j * 0.4, 0.12, 0.035, sb, { cast: false });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const c = box(0.3, 0.1, 0.012, [C.green, C.cyan, C.yel][(i + j) % 3], -0.4 + j * 0.4, 0.15 + i * 0.16, 0.045, sb, { cast: false }); c.userData.dyn = 1; c.visible = false; sheet.cells.push(c); } blob(0, 0, 0.3, 1.8, 0.9, sb); eqA('sheetbd', '表計算の板', 'dev.sheet', 0.8, 0.3, 0, 1.2, '集計の担当が、箱を運んでは印を付ける。');
  const clk = cyl(0.36, 0.36, 0.06, 20, 0xffffff, (FR['dev.shelf2'].x + 0.9 + FR['dev.sheet'].x - 0.65) / 2, 2.0, r.z + 0.4, S); clk.rotation.x = Math.PI / 2;   // 時計（コードの棚と表計算の板の間の北の壁）
  desk('dev', 'dev.desk1'); desk('dev', 'dev.desk2');
  for (const R of FT('dev.sub')) desk({ id: 'dev', c: C.cyan, seats: [] }, R.id, { cup: C.cyan });   // 共用の机 6 台（席として登録しない。サブエージェントの席は作業ホールの 24 台）
  { const Q = FT('dev.sub'), xs = Q.map(q => q.x), zs = Q.map(q => q.z); eq('devbench', '共用の机', 'dev', Math.min(...xs) - 0.5, Math.max(...xs) + 0.5, 0, 1.2, Math.min(...zs) - 0.4, Math.max(...zs) + 0.4, '研究開発室の共用の机（6 台）。サブエージェントの席は、作業ホールにある。'); }
  const bn = gF('dev.bench'); box(0.8, 0.08, 1.9, C.desk, 0, 0.44, 0, bn, { r: 0.035 }); for (const sz of [-0.8, 0.8]) box(0.7, 0.44, 0.07, mix(ac, 0xffffff, 0.35), 0, 0, sz, bn); blob(0, 0, 0, 1.5, 2.5, bn, 0.8);
  { const lp = grp(-0.05, 0.52, 0, bn); lp.rotation.y = -Math.PI / 2; box(0.4, 0.02, 0.3, 0xd5dde6, 0, 0, 0, lp); const lid = grp(0, 0.02, -0.14, lp); lid.rotation.x = -0.3; box(0.4, 0.26, 0.02, C.ink, 0, 0, 0, lid, { cast: false }); globalThis.benchScr = { o: screen(0.34, 0.2, lid, 0, 0.14, 0.013) }; }
  for (let i = 0; i < 2; i++) box(0.3, 0.2, 0.3, [0xcfb08a, 0xd8bc98][i], 0, 0.52, 0.5 + i * 0.35, bn);
  const ps = gF('dev.parts'); box(0.5, 2.1, 1.7, 0xf3efe6, 0, 0, 0, ps); for (let q = 0; q < 4; q++) for (let b = 0; b < 3; b++) box(0.3, 0.32, 0.42, [C.blue, C.yel, C.org, C.cyan][(q + b) % 4], 0.14, 0.12 + q * 0.5, -0.55 + b * 0.55, ps, { cast: false }); blob(0.4, 0, 0, 1.0, 2.0, ps); eqA('parts', '部品の棚', 'dev.parts', 0.55, 0.9, 0, 2.1, '実装の担当が、コードの箱（</> の印）を運んで収める。');
  const tl = gF('dev.tools'); box(0.45, 1.6, 1.5, mix(ac, 0xffffff, 0.5), 0, 0, 0, tl, { r: 0.05 }); for (let q = 0; q < 3; q++) box(0.4, 0.06, 1.3, 0xffffff, 0.04, 0.35 + q * 0.45, 0, tl, { cast: false });   // 工具の棚
  const wbd = gF('dev.wb'); box(1.9, 1.15, 0.06, 0xffffff, 0, 0.6, 0, wbd, { r: 0.02 }); box(1.9, 0.1, 0.07, ac, 0, 1.7, 0, wbd, { cast: false }); for (let i = 0; i < 3; i++) box(1.2 - i * 0.3, 0.05, 0.012, [C.blue, C.org, C.cyan][i], -0.2, 1.3 - i * 0.25, 0.04, wbd, { cast: false });
  plantR('dev.plant1'); plantR('dev.plant2'); rug(r.x + r.w / 2, r.z + 3.4, r.w - 1.2, 3.0, ac);
  { const g = gF('dev.boxes'); for (let i = 0; i < 3; i++) box(0.5, 0.4, 0.4, [0xcfb08a, 0xd8bc98, 0xc9a97d][i], -0.5 + i * 0.5, 0, 0.05 - (i === 1 ? 0.1 : 0), g, { r: 0.04 }); }
}

const SRVMEM = { v: null, st: 'wait', apply() { } };   // 計算機室のモニターに出す空きメモリ（下の srv の区間で apply を入れる）
// ===== 計算機室（srv）：背の高いラック、冷却装置、電源、床の太い配線。床は 0.3 m の二重床、照明は暗め =====
{ const r = RM.srv, fy = r.floor_h, ac = acc('srv');
  for (const R of FT('srv.rack')) rack(R.id); eq('rack', 'サーバーラック', 'srv', r.x + 0.2, r.x + r.w - 0.2, fy, fy + 2.6, r.z + 0.5, r.z + 4.4, '実験の実行。作業中は LED とファンが速くなる。');
  const cu = gF('srv.cooler'); box(1.0, 2.5, 1.3, 0xe9eef3, 0, 0, 0, cu, { r: 0.1 }); box(0.9, 0.2, 0.02, ac, 0, 2.0, 0.66, cu, { cast: false }); for (let i = 0; i < 5; i++) box(0.8, 0.04, 0.02, 0xaebbc9, 0, 0.4 + i * 0.25, 0.66, cu, { cast: false }); const cf = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.03, 3), M(C.cyan)); cf.position.set(0, 2.55, 0); cf.userData.dyn = 1; cu.add(cf); fans.push(cf); blob(0, 0, 0.7, 1.4, 1.4, cu); eqA('cooler', '冷却装置', 'srv.cooler', 0.5, 0.7, 0, 2.6, '負荷に応じて回る冷却装置。');
  const pw = gF('srv.power'); box(0.5, 1.8, 0.9, mix(ac, 0xffffff, 0.35), 0, 0, 0, pw, { r: 0.05 }); box(0.12, 0.12, 0.02, 0xe5484d, 0, 1.4, 0.46, pw, { cast: false }).material = M(0xe5484d, 0.8);
  const cb = [C.cyan, C.yel, C.org, C.blue, 0x2a3441], RK = FT('srv.rack'), zN = Math.min(...RK.map(q => q.z)), MO = FR['srv.monitor'], PW = FR['srv.power'];   // 床の配線：北の列のラック → モニターの脇の分電の箱、南の列のラック → 電源
  RK.filter(q => q.z < zN + 0.1).forEach((q, i) => { const zz = MO.z - 0.5 + i * 0.22; lineXZ(q.x, q.z + 0.5, q.x, zz, fy + 0.02, 0x2a3441, 0.14); lineXZ(q.x, zz, MO.x + 0.7, zz, fy + 0.02, 0x2a3441, 0.14); }); box(0.14, 0.1, 0.14, 0xe5484d, MO.x + 0.7, fy, MO.z, S).material = M(0xe5484d, 0.7);
  RK.filter(q => q.z > zN + 0.1).slice(-4).forEach((q, i) => lineXZ(q.x, q.z + 0.5, PW.x - 0.3, PW.z - 0.3 + i * 0.1, fy + 0.02, cb[i], 0.12));
  const mg = gF('srv.monitor'); box(0.9, 0.1, 0.5, C.side, 0, 0.4, 0, mg); box(0.1, 0.4, 0.1, C.leg, 0, 0, 0, mg); screen(0.8, 0.5, mg, 0, 0.78, 0); box(0.9, 0.5, 0.04, C.ink, 0, 0.5, -0.03, mg, { cast: false }); plantR('srv.plant');
  // モニターに WSL の空きメモリとスワップの空きを出す（2026-12-25）。値は 稼働の集計の mem（1 分ごとの記録）。data.js の pollEast が EAST.applyMem を呼ぶ。
  // 棒の長さ＝空き ÷ 全体。下限以下の行は赤、それ以外は青緑。モニターの上のランプも同じ色（遠くからの確認用）。公開版（PUB）は取得しないため、出さない。
  if (!PUB) { const R = FX('srv.monitor'), W = 512, H = 320, cvs = document.createElement('canvas'); cvs.width = W; cvs.height = H; const g2 = cvs.getContext('2d'), tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace;
    box(0.08, 2.2, 0.08, C.leg, 0, 0.5, -0.1, mg); box(1.8, 1.16, 0.06, C.ink, 0, 2.7, -0.1, mg, { cast: false });   // 支柱と板。ラック（高さ 2.6 m）より上に出し、手前のラックに隠れないようにする
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.06), new THREE.MeshBasicMaterial({ map: tex })); pl.position.set(0, 3.28, -0.065); pl.userData.dyn = 1; mg.add(pl);
    const lamp = new THREE.Mesh(bxg(0.16, 0.1, 0.1), new THREE.MeshLambertMaterial({ color: 0xb9c3cc, flatShading: true })); lamp.scale.setScalar(2.2); lamp.position.set(0, 3.98, -0.1); lamp.userData.dyn = 1; mg.add(lamp);
    const F = (px, wt = 600) => `${wt} ${px}px "Hiragino Sans","Noto Sans JP","Yu Gothic",system-ui,sans-serif`, gb = v => (v / 1024).toFixed(1), hm = s => `${Math.floor(s / 3600)}:${String(Math.floor(s % 3600 / 60)).padStart(2, '0')}`;
    const draw = () => { const v = SRVMEM.v, bad = v && (v.badMem || v.badSwap); g2.fillStyle = '#ffffff'; g2.fillRect(0, 0, W, H); g2.textBaseline = 'middle'; g2.textAlign = 'left';
      g2.fillStyle = '#1d232b'; g2.font = F(34, 700); g2.fillText('WSL の空き', 24, 40);
      if (!v) { g2.fillStyle = '#6b7480'; g2.font = F(30); g2.fillText(SRVMEM.st === 'err' ? '取得できない' : '記録なし', 24, 170); }
      else { if (bad) { g2.fillStyle = '#d1495b'; g2.font = F(34, 700); g2.textAlign = 'right'; g2.fillText('危険', W - 24, 40); }
        [['空きメモリ', v.avail, v.memTotal, v.badMem], ['スワップの空き', v.swap, v.swapTotal, v.badSwap]].forEach(([k, a, tot, b], i) => { const y = 98 + i * 114, f = tot > 0 ? Math.max(0, Math.min(1, a / tot)) : 0;
          g2.fillStyle = '#1d232b'; g2.font = F(28); g2.textAlign = 'left'; g2.fillText(k, 24, y); g2.textAlign = 'right'; g2.fillText(`${gb(a)} / ${gb(tot)} GB`, W - 24, y);
          g2.fillStyle = '#e3e6ea'; g2.fillRect(24, y + 26, W - 48, 44); g2.fillStyle = b ? '#d1495b' : '#2a9d8f'; g2.fillRect(24, y + 26, (W - 48) * f, 44); }); }
      tex.needsUpdate = true; lamp.material.color.set(!v ? 0xb9c3cc : bad ? 0xd1495b : 0x2a9d8f);
      const chip = document.getElementById('memchip'); if (chip) { chip.hidden = !v; if (v) { const bar = (a, tot, bd) => `<i class="mb${bd ? ' bad' : ''}"><b style="width:${tot > 0 ? Math.round(100 * Math.max(0, Math.min(1, a / tot))) : 0}%"></b></i>`;
        chip.innerHTML = `${bad ? '<strong>危険</strong>　' : ''}空きメモリ ${bar(v.avail, v.memTotal, v.badMem)} ${gb(v.avail)} GB　スワップ ${bar(v.swap, v.swapTotal, v.badSwap)} ${gb(v.swap)} GB`; chip.title = `${hm(v.sec)} の記録。全体：メモリ ${gb(v.memTotal)} GB、スワップ ${gb(v.swapTotal)} GB`; } } };
    SRVMEM.apply = m => { if (m && typeof m === 'object') { SRVMEM.v = memNow(m) || SRVMEM.v; SRVMEM.st = 'ok'; } else SRVMEM.st = m === null ? 'wait' : 'err'; draw(); }; draw();   // null（今日の記録がまだ無い）と取得の失敗では、前の値を残す
    eq('srvmem', 'メモリの表示', 'srv', R.x - 0.45, R.x + 0.45, fy, fy + 1.2, R.z - 0.3, R.z + 0.3, () => { const v = SRVMEM.v; if (!v) return 'WSL の空きメモリとスワップの空きを表示する。' + (SRVMEM.st === 'err' ? '実データを取得できていない。' : '今日の記録はまだ無い。');
      return `${hm(v.sec)} の記録。空きメモリ ${gb(v.avail)} GB（全体 ${gb(v.memTotal)} GB）、スワップの空き ${gb(v.swap)} GB（全体 ${gb(v.swapTotal)} GB）。` + (v.badMem || v.badSwap ? '危険の状態である。' : '') + `危険の基準：空きメモリ ${v.minFree} MB 以下、またはスワップの空き ${v.swapLow} MB 以下。` + (SRVMEM.st === 'ok' ? '' : '前に取得した値を表示している。'); }); } }

// ===== VLM 読み取り実験室（vlm）：評価対象の席だけを置く個別ブース。研究員の席・正解・採点の設備は置かない =====
{ const r = RM.vlm, ac = acc('vlm');
  for (const R of FT('vlm.booth')) { const g = gF(R.id); box(1.2, 0.08, 0.6, 0xffffff, 0, 0.5, 0, g, { r: 0.035 }); box(0.07, 0.5, 0.5, mix(ac, 0xffffff, 0.3), -0.52, 0, 0, g); box(0.07, 0.5, 0.5, mix(ac, 0xffffff, 0.3), 0.52, 0, 0, g); box(0.06, 1.2, 0.5, mix(ac, 0xffffff, 0.55), -0.65, 0, 0, g); box(0.06, 1.2, 0.5, mix(ac, 0xffffff, 0.55), 0.65, 0, 0, g);
    box(0.7, 0.45, 0.04, C.ink, 0, 0.62, -0.15, g, { r: 0.015 }); screen(0.62, 0.38, g, 0, 0.84, -0.12); const lm = box(0.08, 0.08, 0.08, 0xe5484d, 0.3, 1.2, 0, g, { cast: false }); lm.material = M(0x6a2a2e); cyl(0.2, 0.2, 0.05, 8, mix(ac, 0xffffff, 0.5), 0, 0.2, 0.6, g); }
  eq('booth', '実験ブース（評価対象の席）', 'vlm', FR['vlm.booth1'].x - 0.7, FR['vlm.booth3'].x + 0.8, 0, 1.3, FR['vlm.booth1'].z - 0.5, FR['vlm.booth1'].z + 0.5, '評価対象の VLM の席。正解・採点の設備は置かない。');
  const rc = gF('vlm.rcv'); box(1.0, 1.6, 0.6, 0xf6f6f4, 0, 0, 0, rc, { r: 0.06 }); box(0.8, 0.1, 0.02, ac, 0, 1.2, 0.31, rc, { cast: false }); for (let i = 0; i < 3; i++) box(0.07, 0.07, 0.02, [C.cyan, C.yel, C.green][i], -0.25 + i * 0.25, 0.8, 0.31, rc, { cast: false });
  const sm = gF('vlm.sm'); box(0.8, 0.5, 0.7, 0xf6f6f4, 0, 0, 0, sm, { r: 0.06 }); box(0.9, 0.7, 0.05, 0xffffff, 0, 0.9, 0, sm, { r: 0.02 }); box(0.8, 0.6, 0.02, mix(ac, 0xffffff, 0.5), 0, 0.95, 0.04, sm, { cast: false }); plantR('vlm.plant'); }

// ===== エントランスホール（hall）：誘導ライン、案内の板 =====
{ const r = RM.hall, ac = acc('hall'), gx = RM.lob.security?.housings_x?.[1] ?? r.x + r.w / 2;   // 床の誘導ライン：入館ゲートの中央から北（アトリウム）へ
  lineXZ(gx, r.z + r.d - 0.8, gx, r.z + 0.2, 0.0, 0x8fa4bb, 0.16); lineXZ(gx, r.z + r.d - 0.8, gx, r.z + 0.2, 0.0, 0xf2c230, 0.05).position.x += 0.18;
  const sg = gF('hall.sign'); box(0.06, 1.0, 0.06, C.leg, 0, 0, 0, sg); box(0.7, 0.5, 0.05, 0xffffff, 0, 1.0, 0, sg, { r: 0.02 }); box(0.7, 0.1, 0.06, acc('qa'), 0, 1.5, 0, sg, { cast: false });
  plantR('hall.plant'); }

// ===== 品質保証室（qa）：検査台、スキャナー、コンベア、レビュー待ち・監査済みの棚、警告灯 =====
const conv = (R => ({ items: [], z0: R.z - R.d / 2 + 0.2, z1: R.z + R.d / 2 - 0.25, x: R.x }))(FR['qa.conv']);   // 箱が流れる範囲（送り台の記録 qa.conv から決める。北から南へ流れる）
{ const r = RM.qa, ac = acc('qa');
  const sdx = i => { const x = conv.x + (i % 2 ? 1.05 : -1.05); return x > r.x + 0.4 && x < r.x + r.w - 0.4 ? x : 2 * conv.x - x; };   // 安全線の x。壁の外に出る側は、反対の脇に置く
  for (let i = 0; i < 9; i++) box(0.5, 0.01, 0.6, 0, sdx(i), 0, conv.z0 + 1.0 + i * 0.3, S, { cast: false, mat: M(i % 2 ? 0x2a3441 : C.yel) });   // 黄黒の安全線（ベルトの脇）
  for (let i = 0; i < 9; i++) { box(0.14, 0.01, 0.3, 0, sdx(i), 0, conv.z0 + 1.0 + i * 0.3, S, { cast: false, mat: M(C.yel) }); }
  const cvg = gF('qa.conv'), CL = FR['qa.conv'].d; box(0.7, 0.3, CL, 0xaab3c0, 0, 0.12, 0, cvg); box(0.5, 0.05, CL - 0.2, 0x3a4350, 0, 0.42, 0, cvg, { cast: false }); for (let z = -CL / 2 + 0.25; z <= CL / 2 - 0.24; z += 0.55) box(0.46, 0.03, 0.04, 0x566070, 0, 0.46, z, cvg, { cast: false }); blob(0, 0, 0, 1.4, CL + 0.5, cvg, 0.8);
  for (let i = 0; i < 3; i++) { const g = codeBox(S, 0.8); g.visible = true; g.position.set(conv.x, 0.62, conv.z0 + 0.8 + i * 1.5); g.traverse(o => o.userData.dyn = 1); conv.items.push(g); }
  eq('conv', '送り台（コンベヤ）', 'qa', conv.x - 0.5, conv.x + 0.5, 0, 0.9, conv.z0 - 0.2, conv.z1 + 0.25, '品質保証の担当が検査するコードの箱が流れる。担当の作業中は速く、待機中はゆっくり流れる。');
  const tb = gF('qa.inspect'); box(2.0, 0.08, 0.85, 0xffffff, 0, 0.44, 0, tb, { r: 0.035 }); for (const sx of [-0.9, 0.9]) box(0.07, 0.44, 0.7, mix(ac, 0xffffff, 0.3), sx, 0, 0, tb); blob(0, 0, 0.1, 2.5, 1.5, tb, 0.8);
  const sj = codeBox(tb, 1.0); sj.visible = true; sj.position.set(-0.6, 0.67, -0.1); box(0.5, 0.02, 0.35, 0xffffff, 0.45, 0.53, 0.1, tb, { cast: false }); box(0.3, 0.02, 0.22, 0xcfb4ff, 0.5, 0.55, 0.12, tb, { cast: false });
  box(0.05, 0.9, 0.05, 0x6f7a8a, 0.9, 0.53, -0.3, tb); box(0.5, 0.08, 0.3, ac, 0.9, 1.4, -0.3, tb); eqA('inspect', '検査台とスキャナー', 'qa.inspect', 1.1, 0.5, 0, 1.6, '検査と監査。');
  for (const [id, c] of [['qa.shelf1', ac], ['qa.shelf2', C.green]]) { const g = gF(id); box(0.5, 1.6, 1.8, 0xf6f6f4, 0, 0, 0, g, { r: 0.05 }); for (let q = 0; q < 3; q++) for (let b = 0; b < 3; b++) box(0.3, 0.3, 0.42, q === 1 ? c : 0xe9f0f7, 0.14, 0.12 + q * 0.5, -0.55 + b * 0.55, g, { cast: false }); }
  { const A = FR['qa.shelf1'], B = FR['qa.shelf2']; eq('qshelf', 'レビュー待ち・監査済みの棚', 'qa', Math.min(A.x, B.x) - 0.9, Math.max(A.x, B.x) + 0.9, 0, 1.6, Math.min(A.z, B.z) - 0.9, Math.max(A.z, B.z) + 0.3, '西がレビュー待ち、東が監査済み。'); }
  const wl = gF('qa.warn'); cyl(0.04, 0.04, 1.2, 6, 0x6f7a8a, 0, 0, 0, wl); box(0.3, 0.3, 0.3, 0xe5484d, 0, 1.2, 0, wl, { r: 0.1 }).material = M(0xe5484d, 0.5);
  plantR('qa.plant1'); plantR('qa.plant2'); rug(r.x + 2.9, r.z + 2.6, 2.8, 2.8, ac); }

// ===== 受付・ロビー（lob）：受付のカウンター（dot の PC・椅子・電話・呼び鈴）、ロゴの壁、案内モニター、入館ゲート、待合 =====
const GATE = { lanes: [] }, RCP = {};   // GATE：入館ゲートの通路（layout.json の lob.security）。RCP：受付の部品（画面・モニター）
const gateGlass = new THREE.MeshLambertMaterial({ color: 0xcfeefb, transparent: true, opacity: 0.5, depthWrite: false, emissive: 0xbfe6f4, emissiveIntensity: 0.25 });
{ const r = RM.lob, ac = acc('lob'), SEC = r.security || {}, gz0 = SEC.z0 ?? 22.4, gz1 = SEC.z1 ?? 23.6, gzc = (gz0 + gz1) / 2;
  const LG = FX('lob.logo'); box(2.6, 2.0, 0.06, 0xffffff, LG.x, 0.8, LG.z, S, { r: 0.02 }); const lg = cyl(0.6, 0.6, 0.05, 20, ac, LG.x - 0.7, 1.5, LG.z + 0.06, S); lg.rotation.x = Math.PI / 2; cyl(0.38, 0.38, 0.06, 20, 0xffffff, LG.x - 0.7, 1.5, LG.z + 0.07, S).rotation.x = Math.PI / 2; for (let i = 0; i < 3; i++) box(0.9 - i * 0.2, 0.12, 0.04, i === 1 ? C.org : ac, LG.x + 0.5 + i * 0.1, 1.9 - i * 0.3, LG.z + 0.09, S, { cast: false });
  eq('logo', '研究所のロゴ', 'lob', LG.x - 1.4, LG.x + 1.4, 0.8, 2.8, LG.z - 0.16, LG.z + 0.34, '研究所のロゴ。手前が受付のカウンター。');
  // 受付のカウンター：客の側は高い天板（0.9 m）、内側は dot の低い作業机。正面に部門色の帯
  const cg = gF('lob.counter'); box(2.6, 0.9, 0.5, 0xffffff, 0, 0, 0.17, cg, { r: 0.05 }); box(2.72, 0.05, 0.6, C.wood, 0, 0.9, 0.19, cg, { r: 0.02 }); box(2.62, 0.12, 0.02, ac, 0, 0.5, 0.43, cg, { cast: false });
  box(2.6, 0.66, 0.36, mix(ac, 0xffffff, 0.55), 0, 0, -0.25, cg, { r: 0.03 }); box(2.6, 0.04, 0.38, C.desk, 0, 0.66, -0.25, cg, { cast: false }); blob(0, 0, 0, 3.2, 1.4, cg, 0.8);
  const pc = grp(-0.8, 0.7, -0.27, cg); pc.rotation.y = 2.0; box(0.06, 0.1, 0.05, C.leg, 0, 0, 0, pc); box(0.46, 0.3, 0.035, C.ink, 0, 0.08, 0, pc, { r: 0.015 }); RCP.scr = screen(0.4, 0.24, pc, 0, 0.23, 0.02);   // dot 専用の PC
  box(0.3, 0.015, 0.1, 0xffffff, -0.5, 0.7, -0.15, cg, { cast: false });
  for (let i = 0; i < 3; i++) box(0.3, 0.02, 0.22, i % 2 ? 0xeaf3fb : C.paper, 0.25, 0.7 + i * 0.022, -0.25, cg, { cast: false });   // 書類
  box(0.16, 0.06, 0.1, C.blue, 0.0, 0.7, -0.32, cg, { cast: false });   // 入館証の箱
  box(0.2, 0.05, 0.16, 0x39435a, 0.8, 0.7, -0.25, cg); box(0.2, 0.05, 0.06, 0x2a3441, 0.8, 0.75, -0.3, cg, { cast: false });   // 受付の電話
  cyl(0.07, 0.08, 0.025, 10, 0x8a6f3c, 0.95, 0.95, 0.25, cg); { const bl = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), M(0xd8b24a)); bl.position.set(0.95, 0.975, 0.25); bl.castShadow = true; cg.add(bl); }   // 呼び鈴
  for (const R of FT('lob.dotchair')) { const g = gF(R.id); cyl(0.05, 0.08, 0.14, 8, C.leg, 0, 0, 0, g); cyl(0.26, 0.26, 0.08, 14, mix(ac, 0xffffff, 0.4), 0, 0.14, 0, g); }   // dot 専用の椅子（浮いた雲が上にとどまるクッション）
  const CT = FR['lob.counter']; eq('rcpt', '受付のカウンター', 'lob', CT.x - 1.3, CT.x + 1.3, 0, 1.0, CT.z - 0.43, CT.z + 0.42, '受付（dots・青）の PC・椅子・電話。入館する研究員は、ここで挨拶してから入館ゲートへ進む。');
  eq('bell', '受付の呼び鈴', 'lob', CT.x + 0.75, CT.x + 1.15, 0.9, 1.15, CT.z + 0.05, CT.z + 0.45, 'タップすると鳴る（効果音が ON のとき）。dot が気づいて手を振る。演出だけで、記録はしない。');
  // 館内の案内モニター（canvas に描いた文字。1 秒ごとに描き直す）
  const mg = gF('lob.mon'); box(0.08, 1.05, 0.08, C.leg, 0, 0, 0, mg); box(0.5, 0.05, 0.3, C.leg, 0, 0, 0, mg); box(1.12, 0.72, 0.06, C.ink, 0, 1.05, 0, mg, { r: 0.02 });
  const mc = document.createElement('canvas'); mc.width = 512; mc.height = 320; RCP.mctx = mc.getContext('2d'); RCP.mtex = new THREE.CanvasTexture(mc); RCP.mtex.colorSpace = THREE.SRGBColorSpace;
  const mm = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 0.65), new THREE.MeshBasicMaterial({ map: RCP.mtex })); mm.position.set(0, 1.41, 0.035); mm.userData.dyn = 1; mg.add(mm);
  eqA('infomon', '館内の案内モニター', 'lob.mon', 0.56, 0.1, 1.0, 1.8, '在館人数・稼働中の研究員数・最近の入退館・部門案内・現在の時刻。');
  // 入館ゲート：白と銀の筐体、ガラスのフラップ（開き戸）、IC カードの読み取り部、赤と緑のランプ。西が入館、東が退館
  const HX = SEC.housings_x || [12.4, 14.0, 15.6], silver = 0xe4e9ef;
  for (const hx of HX) { box(0.2, 0.95, gz1 - gz0, silver, hx, 0, gzc, S, { r: 0.04 }); box(0.16, 0.03, gz1 - gz0 - 0.1, 0x2a3441, hx, 0.95, gzc, S, { cast: false }); }   // 衝突の形は nav.js が同じ lob.security から作る
  eq('gate', '入館ゲート（IC カード）', 'lob', HX[0] - 0.1, HX.at(-1) + 0.1, 0, 1.1, gz0, gz1, '西の通路が入館、東の通路が退館。カードをかざすと「ピッ」と鳴り、緑のランプが点いてガラスの扉が開く。閉じている間は通れない（経路探索でも塞ぐ）。');
  (SEC.lanes || [{ id: 'in', dir: 'in' }, { id: 'out', dir: 'out' }]).forEach((ln, i) => { const x0 = HX[i] + 0.1, x1 = HX[i + 1] - 0.1, inn = ln.dir === 'in', half = (x1 - x0) / 2 - 0.01, rz = inn ? gz1 - 0.15 : gz0 + 0.15;
    const L = { id: ln.id, dir: ln.dir, x: (x0 + x1) / 2, x0, x1, z0: gz0, z1: gz1, f: 0, want: false, user: null, flaps: [] };
    L.front = inn ? [L.x, gz1 + 0.55] : [L.x, gz0 - 0.45]; L.back = inn ? [L.x, gz0 - 0.45] : [L.x, gz1 + 0.6];   // 通る前に立つ位置と、通った後の位置
    box(0.12, 0.04, 0.16, 0x2a3441, HX[i + 1], 0.96, rz, S, { cast: false }); box(0.09, 0.012, 0.11, 0, HX[i + 1], 1.0, rz, S, { cast: false, mat: M(0x7fd3ff, 0.6) });   // IC カードの読み取り部
    L.lampM = new THREE.MeshLambertMaterial({ color: 0xe5484d, emissive: 0xe5484d, emissiveIntensity: 0.8 }); const lp = new THREE.Mesh(bxg(0.12, 0.05, 0.1), L.lampM); lp.position.set(HX[i], 1.0, rz); lp.userData.dyn = 1; S.add(lp);
    for (const [px, sg] of [[x0, 1], [x1, -1]]) { const g = grp(px, 0.2, gzc); const m = new THREE.Mesh(bxg(half, 0.72, 0.03), gateGlass); m.position.set(sg * half / 2, 0.36, 0); m.renderOrder = 2; m.userData.dyn = 1; g.add(m);
      const fr = new THREE.Mesh(bxg(half, 0.035, 0.04), M(silver)); fr.position.set(sg * half / 2, 0.73, 0); fr.userData.dyn = 1; g.add(fr); L.flaps.push({ g, open: sg * (inn ? 1 : -1) * Math.PI / 2 }); }
    GATE.lanes.push(L); });
  // 待合のソファ（東の壁沿い）
  { const g = gF('lob.sofa'); box(0.7, 0.4, 1.6, 0xffffff, 0, 0, 0, g, { r: 0.12 }); box(0.2, 0.45, 1.6, ac, 0.25, 0.35, 0, g, { r: 0.08 }); }
  for (const id of ['lob.sofa_b']) {   // lob.sofa_a と lob.wait_table は入口の通路を塞いだため外した（2026-12-07）
  const g = gF(id); box(1.8, 0.4, 0.8, 0xffffff, 0, 0, 0, g, { r: 0.12 }); box(1.8, 0.45, 0.2, ac, 0, 0.35, -0.3, g, { r: 0.08 }); }
  plantR('lob.plant2'); rug(CT.x + 1.7, CT.z + 1.32, 6.4, 2.6, ac); }

// ===== カフェテリア・購買（cafe）、仮眠・充電室（nap）=====
// 厨房・受け取り口・ベーカリー・ドリンクバー・購買（冷蔵ショーケース・棚・24 時間無人購買・セルフレジ）・食器返却口・食事席を 1 室にまとめる（2026-12-07。2026-12-28 に作り込んだ）。
// 休憩の設備（ソファ・コーヒーマシン・自動販売機）は休憩所（rest）へ移した。
const barR = (id, h = 0.95, top = C.wood) => {   // 天板のあるカウンター。記録の w・d から作り、正面（差し色の帯）は +z
  const R = FX(id), g = gF(id), w = R.w ?? 1, dd = R.d ?? 0.6, ac = acc(R.room);
  box(w, h - 0.05, dd, 0xffffff, 0, 0, 0, g, { r: 0.04 }); box(w + 0.06, 0.05, dd + 0.06, top, 0, h - 0.05, 0, g, { r: 0.02 });
  box(w - 0.12, 0.06, 0.02, ac, 0, h * 0.55, dd / 2 + 0.01, g, { cast: false }); blob(0, 0, 0, w + 0.4, dd + 0.6, g, 0.7); return g; };
const stoolsAt = (place, col) => {   // カウンター席のスツール（利用位置ごとに 1 脚）
  for (const u of Object.values(NW.uses)) if (u.place === place) { const fy = fl(u.x, u.z);
    cyl(0.05, 0.08, 0.42, 8, C.leg, u.x, fy, u.z, S); cyl(0.22, 0.22, 0.07, 12, col, u.x, fy + 0.42, u.z, S); } };
const eqF = (id, name, room, note, h = 1.1) => { const R = FR[id], w = R.w ?? 0.6, dd = R.d ?? 0.6;   // 設備の説明の箱（記録の大きさから作る）
  eq(R.place ?? id.split('.')[1], name, room, R.x - w / 2, R.x + w / 2, 0, h, R.z - dd / 2, R.z + dd / 2, note); };
{ const r = RM.cafe, ac = acc('cafe');   // 厨房・受け取り口・ベーカリー・ドリンクバー・購買・食器返却口・客席の設備と動きは cafeteria.js（2026-12-28）
  buildCafe(r, { box, cyl, ico, gF, FT, FR, M, mix, S, C, NW, eq, blob });
  shelfR('cafe.shop_shelf', 3, [C.yel, C.cyan, C.org, 0x9cc96b, 0xffffff], 2);   // 購買の棚：お菓子・飲料・文房具・研究用品
  barR('cafe.window_bar', 1.0); stoolsAt('cafe_window', mix(ac, 0xffffff, 0.4));   // 窓際のおひとり様席（2 席）
  eqF('cafe.window_bar', '窓際のおひとり様席', 'cafe', 'テラスのガラス戸の脇。1 人で食べる席。');
  barR('cafe.counter', 1.0); stoolsAt('cafe_counter_seat', mix(ac, 0xffffff, 0.4));   // カウンター席（3 席）
  eqF('cafe.counter', 'カウンター席', 'cafe', '南の壁沿いの 3 席。隣り合って食べる。');
  plantR('cafe.plant'); rug(r.x + 5.8, r.z + 3.65, 5.6, 2.3, ac); }
const STAT = Object.values(POOL).filter(p => p.p.shared_by?.length > 1).sort((a, b) => b.p.shared_by.length - a.p.shared_by.length)[0] || null, stn = { segs: [], lamp: null, y: 2.1 };
{ const r = RM.nap, ac = acc('nap'), fy = 0, sx = FR['nap.charger'].x, sz = FR['nap.charger'].z;
  { const g = gF('nap.charger'); box(0.9, 0.1, 0.7, C.side, 0, 0, 0, g); box(0.42, 1.4, 0.34, 0xe9eef3, 0, 0.1, 0, g); box(0.3, 1.05, 0.02, C.ink, 0, 0.25, 0.175, g);
    for (let i = 0; i < 5; i++) { const sg = box(0.2, 0.11, 0.02, 0xc9d3de, 0, 0.32 + i * 0.17, 0.19, g, { cast: false }); sg.material = new THREE.MeshLambertMaterial({ color: 0xc9d3de, flatShading: true }); sg.userData.dyn = 1; stn.segs.push(sg); }
    const lamp = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 1), new THREE.MeshLambertMaterial({ color: 0x9aa5b1, emissive: 0x9aa5b1, emissiveIntensity: 0, flatShading: true })); lamp.position.set(0, 1.64, 0); lamp.userData.dyn = 1; g.add(lamp); stn.lamp = lamp;
    const b1 = box(0.05, 0.16, 0.012, 0xf2c230, 0.02, 1.3, 0.175, g, { cast: false }), b2 = box(0.05, 0.14, 0.012, 0xf2c230, -0.02, 1.18, 0.175, g, { cast: false }); b1.rotation.z = -0.4; b2.rotation.z = -0.4;
    box(0.06, 0.04, 0.8, 0x6f7a8a, 0.3, 0.1, 0.5, g, { cast: false }); blob(0, 0, 0.3, 1.3, 1.1, g); stn.pos = new THREE.Vector3(sx, fy + 1.9, sz); if (!STAT) g.userData.publicLabel = '清掃ロボ充電所'; }
  plantR('nap.plant'); rug(r.x + r.w / 2, r.z + r.d / 2 + 0.3, r.w - 2.6, 1.5, ac); }

// ===== 福利厚生棟（共用娯楽施設、2026-12-07）：福利厚生ホール・アクティブプレイルーム・リラックスルーム・ボードゲームラウンジ・ゲームラウンジ =====
// 全研究員が使う娯楽設備は執務室から移した（チェス：学術審査室、ダーツ：品質保証室、読書ソファ：学術審査室、卓球・ボードゲーム・ゲーム機：アトリウム）。
// 内装：ソファ・観葉植物・暖色の間接照明（壁の上端の帯と床の照明）・飲み物・観戦の椅子。夜もネオンにしない（暖色の弱い発光のみ）
const WARM = 0xffd9a0, WARMM = M(WARM, 0.55), warmM = () => WARMM;
const cove = (rid, y = 2.55) => { const r = RM[rid], c = mix(accOf(r), 0xffffff, 0.5);   // 間接照明：奥の 2 面（北・西）の壁の上端に暖色の帯
  box(r.w - 0.3, 0.05, 0.06, c, r.x + r.w / 2, y, r.z + 0.16, S, { cast: false, mat: warmM() }); box(0.06, 0.05, r.d - 0.3, c, r.x + 0.16, y, r.z + r.d / 2, S, { cast: false, mat: warmM() }); };
const sofaR = (id, c) => { const g = gF(id); box(1.8, 0.4, 0.8, 0xffffff, 0, 0, 0, g, { r: 0.12 }); box(1.8, 0.45, 0.2, c, 0, 0.35, -0.3, g, { r: 0.08 }); for (const sx of [-0.84, 0.84]) box(0.14, 0.2, 0.7, c, sx, 0.4, 0.02, g, { r: 0.05 }); box(0.35, 0.12, 0.3, mix(c, 0xffffff, 0.5), -0.55, 0.4, -0.1, g, { r: 0.05 }); return g; };
const lampR = id => { const R = FX(id); cyl(0.03, 0.03, 1.45, 6, C.leg, R.x, 0, R.z, S); cyl(0.18, 0.2, 0.05, 10, 0xffffff, R.x, 0, R.z, S); cyl(0.17, 0.22, 0.3, 10, WARM, R.x, 1.45, R.z, S, { mat: warmM() }); };
const drinks = (id, c) => { const g = gF(id), R = FR[id], w = R.w ?? 1, d = R.d ?? 0.4; box(w, 0.9, d, 0xffffff, 0, 0, 0, g, { r: 0.04 }); box(w + 0.04, 0.04, d + 0.04, C.wood, 0, 0.9, 0, g, { r: 0.015 });
  box(w - 0.1, 0.05, 0.02, c, 0, 0.55, d / 2 + 0.005, g, { cast: false });
  for (let i = 0; i < Math.round(w / 0.16); i++) { const x = -w / 2 + 0.1 + i * 0.16; i % 3 === 2 ? cup(g, x, 0.94, 0, 0xffffff) : cyl(0.035, 0.035, 0.2, 8, [0x8fd0e8, 0xf2c230, 0x9cc96b][i % 3], x, 0.94, 0, g); } };
const stoolR = (id, c) => { const g = gF(id); cyl(0.05, 0.08, 0.42, 8, C.leg, 0, 0, 0, g); cyl(0.24, 0.24, 0.07, 14, c, 0, 0.42, 0, g); };
{ const w = RM.wel, ac = acc('wel'); cove('wel'); plantR('wel.plant');
  lineXZ(w.x + w.w / 2, w.z + 1.0, w.x + w.w / 2, w.z + w.d - 0.6, 0.0, mix(ac, 0xffffff, 0.3), 0.12);   // 床の誘導ライン（南北）
  eq('wel', w.name, 'wel', w.x, w.x + w.w, 0, 0.05, w.z, w.z + w.d, '建物を南北に通る通路。研究の部屋と共用娯楽施設が両側に並ぶ。受付・前庭からは入れない。'); }
{ const r = RM.play, ac = acc('play');   // アクティブプレイルーム：卓球・ビリヤード・ダーツ
  {
    const g = gF('play.pingpong'), rec = FR['play.pingpong'], type = OT.types[rec.type], w = rec.w ?? type.w, d = rec.d ?? type.d;
    for (const x of [-w * 0.35, w * 0.35]) for (const z of [-d * 0.3, d * 0.3]) box(0.07, 0.65, 0.07, C.leg, x, 0, z, g);
    box(w, 0.08, d, C.green, 0, 0.65, 0, g, { r: 0.025 });
    for (const z of [-d / 2 + 0.025, d / 2 - 0.025]) box(w - 0.04, 0.008, 0.025, 0xffffff, 0, 0.732, z, g, { cast: false });
    for (const x of [-w / 2 + 0.025, w / 2 - 0.025]) box(0.025, 0.008, d - 0.04, 0xffffff, x, 0.732, 0, g, { cast: false });
    box(0.025, 0.008, d, 0xffffff, 0, 0.732, 0, g, { cast: false });
    for (const z of [-d / 2, d / 2]) box(0.035, 0.19, 0.035, C.ink, 0, 0.73, z, g);
    for (let z = -d / 2; z <= d / 2; z += 0.1) box(0.018, 0.14, 0.008, 0xffffff, 0, 0.76, z, g, { cast: false });
    box(0.025, 0.018, d + 0.04, 0xffffff, 0, 0.91, 0, g, { cast: false });
    pingpongBall = P(g, new THREE.SphereGeometry(0.035, 8, 6), C.org, 0.35, 0.775, 0.12); pingpongBall.userData.dyn = 1;
    eq('pingpong', '卓球台', 'play', rec.x - w / 2, rec.x + w / 2, 0, 1.0, rec.z - d / 2, rec.z + d / 2, '定員 2 人。両端の利用位置を予約して使う。');
  }
  { const g = gF('play.billiard'), R = FR['play.billiard'], w = R.w, d = R.d;   // ビリヤード台：木の枠・緑の羅紗・6 つのポケット・キュー
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.14, 0.7, 0.14, C.wood, sx * (w / 2 - 0.15), 0, sz * (d / 2 - 0.15), g, { r: 0.03 });
    box(w, 0.12, d, 0x8a5a3a, 0, 0.7, 0, g, { r: 0.04 }); box(w - 0.2, 0.03, d - 0.2, 0x2f8a5a, 0, 0.8, 0, g, { cast: false });
    for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) cyl(0.05, 0.05, 0.02, 8, 0x22262c, sx * (w / 2 - 0.12), 0.81, sz * (d / 2 - 0.12), g);
    [[0.3, 0.1, 0xffffff], [-0.4, 0.05, 0xe5484d], [-0.5, -0.12, 0xf2c230], [-0.55, 0.18, 0x5a7ff0]].forEach(([x, z, c]) => P(g, new THREE.SphereGeometry(0.035, 8, 6), c, x, 0.86, z));
    const cue = box(0.03, 0.03, 1.3, C.wood, 0.1, 0.85, d / 2 + 0.05, g, { cast: false }); cue.rotation.y = 1.35; blob(0, 0, 0, w + 0.6, d + 0.6, g, 0.8);
    eq('billiard', 'ビリヤード台', 'play', R.x - w / 2, R.x + w / 2, 0, 1.0, R.z - d / 2, R.z + d / 2, '2 人で交互に突く。全研究員が使える。'); }
  drinks('play.drinks', ac); stoolR('play.bench', ac); plantR('play.plant'); cove('play');
  rug(r.x + r.w / 2, r.z + r.d / 2, r.w - 0.8, r.d - 1.0, ac); }
{ const r = RM.relax, ac = acc('relax');   // リラックスルーム：読書・仮眠・コーヒー。照明は暖色で暗め
  sofaR('relax.sofa', ac);
  { const g = gF('relax.coffee'), R = FR['relax.coffee']; box(0.9, 0.9, 0.5, 0xffffff, 0, 0, 0, g, { r: 0.05 }); box(0.92, 0.04, 0.52, C.wood, 0, 0.9, 0, g); box(0.34, 0.42, 0.3, 0x39435a, -0.2, 0.94, 0, g, { r: 0.04 }); cup(g, -0.2, 0.94, 0.2); cup(g, 0.2, 0.94, 0.05, 0xcfd9f5); }
  plantR('relax.plant1'); plantR('relax.plant2'); lampR('relax.lamp'); cove('relax', 2.45);
  rug(r.x + r.w / 2, r.z + r.d / 2, r.w - 0.8, r.d - 1.2, ac);
  eq('relax', 'リラックスルーム', 'relax', r.x, r.x + r.w, 0, 2.6, r.z, r.z + r.d, '読書・仮眠・コーヒー。全研究員が使える静かな部屋。'); }
{ const r = RM.board, ac = acc('board');   // ボードゲームラウンジ：チェス（将棋）・ボードゲーム（オセロ・カード）・観戦のソファと椅子・飲み物
  sofaR('board.sofa', ac); stoolR('board.stool1', ac); stoolR('board.stool2', ac); drinks('board.drinks', ac); plantR('board.plant1'); plantR('board.plant2'); cove('board');
  for (const R of [FR['board.chess'], FR['board.boardgame']]) { const x = R.x, z = R.z; cyl(0.22, 0.3, 0.05, 12, 0xffffff, x, 2.45, z, S); cyl(0.2, 0.2, 0.02, 12, WARM, x, 2.43, z, S, { mat: warmM() }); cyl(0.01, 0.01, 0.5, 4, C.leg, x, 2.5, z, S); }   // 卓の上のペンダント照明
  rug(r.x + r.w / 2, r.z + r.d / 2, r.w - 0.8, r.d - 1.2, ac);
  eq('board', 'ボードゲームラウンジ', 'board', r.x, r.x + r.w, 0, 2.6, r.z, r.z + r.d, 'チェス・将棋・オセロ・カードゲーム。2 人が向かい合って指し、0〜2 人が観戦する。'); }
{ const r = RM.game;   // ゲームセンター：機械・飾り・動きは arcade.js
  buildArcade(r, { box, cyl, ico, grp, gF, FT, M, mix, S }); sofaR('game.sofa', 0xff6fae);
  eq('game', 'ゲームセンター', 'game', r.x, r.x + r.w, 0, 2.6, r.z, r.z + r.d, 'アーケードゲーム機・クレーンゲーム・ダンスゲーム・太鼓のゲーム・レースゲーム・テレビゲーム。全研究員が使える。'); }

// ===== テラスと前庭（屋外）、外構の植栽 =====
const tree = (x, z, s = 1) => { const fy = fl(x, z); cyl(0.12 * s, 0.16 * s, 0.9 * s, 6, 0x8a6f3c, x, fy, z, S); ico(0.75 * s, 0x43a874, x, fy + 1.5 * s, z, S, [1, 1.1, 1], 1); ico(0.5 * s, 0x5fbf8a, x + 0.25 * s, fy + 2.0 * s, z + 0.1 * s, S, [1, 1, 1], 1); blob(x, fy, z, 1.6 * s, 1.6 * s); };
{ const t = RM.terrace, p = RM.plaza, fyT = t.floor_h;
  for (const R of FT('ter.bench')) { const g = gF(R.id); box(1.4, 0.4, 0.5, 0xffffff, 0, 0, 0, g, { r: 0.1 }); box(1.4, 0.4, 0.15, 0xb7d77a, 0, 0.3, -0.2, g, { r: 0.06 }); }
  { const g = gF('ter.table'); cyl(0.55, 0.55, 0.05, 14, 0xffffff, 0, 0.5, 0, g); cyl(0.05, 0.05, 1.8, 6, C.leg, 0, 0, 0, g); const pr = cyl(1.2, 0.05, 0.3, 10, 0xb7d77a, 0, 1.75, 0, g); pr.castShadow = false; blob(0, 0, 0, 2.2, 2.2, g, 0.9); }
  const planter = R => { const g = gF(R.id); box(0.5, R.room === 'terrace' ? 0.5 : 0.45, 0.5, 0xffffff, 0, 0, 0, g, { r: 0.08 }); ico(0.3, C.green, 0, R.room === 'terrace' ? 0.75 : 0.7, 0, g); };
  FT('ter.planter').forEach(planter);
  const rl = (x0, z0, x1, z1) => { const len = Math.hypot(x1 - x0, z1 - z0), n = Math.round(len / 1.2); for (let i = 0; i <= n; i++) cyl(0.03, 0.03, 0.9, 6, 0xffffff, x0 + (x1 - x0) * i / n, fyT, z0 + (z1 - z0) * i / n, S); lineXZ(x0, z0, x1, z1, fyT + 0.9, 0xffffff, 0.06); };
  for (const R of FT('ter.rail')) (R.w ?? 0) > (R.d ?? 0) ? rl(R.x - R.w / 2, R.z, R.x + R.w / 2, R.z) : rl(R.x, R.z - R.d / 2, R.x, R.z + R.d / 2);   // 手すり（西：前庭との境、南：建物の縁）。向きは記録の長い辺。衝突は記録の細い矩形
  for (const R of FT('plaza.tree')) tree(R.x, R.z, R.s); { const g = gF('plaza.bench'); box(1.4, 0.4, 0.5, 0xffffff, 0, 0, 0, g, { r: 0.1 }); box(1.4, 0.4, 0.15, 0xb7d77a, 0, 0.3, -0.25, g, { r: 0.06 }); }
  const sg = gF('plaza.sign'); box(0.08, 1.0, 0.08, C.leg, 0, 0, 0, sg); box(1.2, 0.5, 0.06, 0xffffff, 0, 1.0, 0, sg, { r: 0.02 }); box(1.2, 0.1, 0.07, acc('lob'), 0, 1.5, 0, sg, { cast: false });
  FT('plaza.planter').forEach(planter); }

// ===== 休憩所（rest、2026-12-07）：ソファ席・ローテーブル・テラス向きのカウンター席・コーヒーマシン・自動販売機 =====
// カフェテリアから休憩の設備を分けた部屋。北はテラスに面した低い壁とガラスで、外の植栽とテラス席を見られる。照明は暖色の間接照明。
{ const r = RM.rest, ac = acc('rest');
  const vm = gF('rest.vending'); box(0.9, 1.9, 0.6, 0xe5484d, 0, 0, 0, vm, { r: 0.06 }); box(0.6, 1.2, 0.04, 0xcfe9f5, 0, 0.5, 0.31, vm, { cast: false });
  for (let i = 0; i < 3; i++) box(0.5, 0.05, 0.02, [C.yel, C.cyan, C.org][i], 0, 0.7 + i * 0.3, 0.34, vm, { cast: false });
  eqF('rest.vending', '自動販売機', 'rest', '休憩の設備。深夜も使える。', 1.9);
  const cm = gF('rest.coffee'); box(1.8, 0.9, 0.6, 0xffffff, 0, 0, 0, cm, { r: 0.06 }); box(0.4, 0.5, 0.3, 0x39435a, -0.4, 0.9, 0, cm, { r: 0.05 }); cup(cm, -0.4, 0.9, 0.25, 0xffffff);
  for (const x of [0.2, 0.55]) cup(cm, x, 0.9, 0.05, ac);
  eqF('rest.coffee', 'コーヒーマシン', 'rest', '休憩の設備。担当が待機中のときに使う。', 1.5);
  sofaR('rest.sofa', ac); sofaR('rest.sofa2', ac);
  for (const id of ['rest.table1', 'rest.table2']) { const R = FX(id), g = gF(id);   // ソファの前のローテーブル（席は無い）
    cyl(R.r, R.r, 0.06, 16, 0xffffff, 0, 0.36, 0, g); cyl(0.05, 0.16, 0.36, 8, ac, 0, 0, 0, g); blob(0, 0, 0, R.r * 2.6, R.r * 2.6, g, 0.8); cup(g, 0.12, 0.42, 0.08, C.yel);
    box(0.22, 0.03, 0.16, C.paper, -0.14, 0.42, -0.08, g, { cast: false }); }
  barR('rest.bar', 1.0); stoolsAt('rest_window', mix(ac, 0xffffff, 0.4));
  eqF('rest.bar', 'テラス向きのカウンター席', 'rest', 'テラスと植栽を見る 3 席。1 人で過ごす席。');
  plantR('rest.plant1'); plantR('rest.plant2'); lampR('rest.lamp'); cove('rest');
  rug(r.x + r.w - 2.1, r.z + 1.9, 2.6, 1.8, ac); rug(FR['rest.bar'].x, FR['rest.bar'].z - 0.8, 2.2, 1.3, ac);
  eq('rest', '休憩所', 'rest', r.x, r.x + r.w, 0, 2.6, r.z, r.z + r.d, 'カフェテリアから分けた休憩の部屋。ソファ席・ローテーブル・テラス向きのカウンター席・コーヒーマシン・自動販売機。カフェテリアから入り、南のテラスへ出る。'); }

// ===== 北の通路（cpass）：北の列とアトリウムの間を東西に通る（2026-12-27 の作り替えで、食堂への通路から役割を変えた） =====
{ const r = RM.cpass, ac = acc('cpass');
  lineXZ(r.x + 0.7, r.z + r.d - 0.5, r.x + r.w - 0.7, r.z + r.d - 0.5, 0.0, mix(ac, 0xffffff, 0.3), 0.12);   // 床の誘導ライン（東西。大階段とスロープの段の南）
  eq('cpass', r.name, 'cpass', r.x, r.x + r.w, 0, 0.05, r.z, r.z + r.d, '北の列（会議室・研究統括室・秘書室）とアトリウムの間を東西に通る通路。研究統括室の大階段が下りてくる。'); }

// ===== 給湯室（kit、2026-12-07）：流し台・電子レンジ・電気ポット・給茶機・カップ棚 =====
// 食堂への通路（共用の通路）に直接面する。研究棟からカフェテリアへ向かう動線の途中で、飲み物を席へ持ち帰る。
{ const r = RM.kit, ac = acc('kit');
  { const R = FR['kit.sink'], g = barR('kit.sink', 0.9, 0xe8eef2);
    box(0.5, 0.05, 0.36, mix(0xe8eef2, 0x000000, 0.3), -0.55, 0.84, 0, g, { cast: false });   // シンクの窪み
    cyl(0.022, 0.022, 0.28, 6, 0xdfe6ec, -0.55, 0.85, -0.2, g); box(0.18, 0.03, 0.03, 0xdfe6ec, -0.47, 1.11, -0.18, g, { cast: false });   // 蛇口
    box(0.46, 0.28, 0.34, 0xffffff, 0.42, 0.85, 0, g, { r: 0.03 }); box(0.32, 0.17, 0.02, C.ink, 0.42, 0.94, 0.18, g, { cast: false });   // 電子レンジ
    cyl(0.1, 0.11, 0.26, 10, 0xf3f4f6, 0.92, 0.85, 0, g); cyl(0.11, 0.11, 0.03, 10, ac, 0.92, 1.11, 0, g, { cast: false });   // 電気ポット
    eqF('kit.sink', '流し台（電子レンジ・電気ポット）', 'kit', 'カップを洗い、弁当を温め、湯を沸かす。', 1.3); }
  { const R = FR['kit.tea'], g = gF('kit.tea');   // 給茶機：操作面は北（利用位置の側）
    box(R.w, 1.3, R.d, 0xffffff, 0, 0, 0, g, { r: 0.05 }); box(R.w - 0.14, 0.42, 0.03, 0x39435a, 0, 0.6, -R.d / 2 - 0.01, g, { cast: false });
    box(R.w - 0.24, 0.06, 0.02, ac, 0, 1.08, -R.d / 2 - 0.01, g, { cast: false }); cup(g, 0, 0.5, -R.d / 2 - 0.09, 0xffffff);
    eqF('kit.tea', '給茶機（お茶・白湯）', 'kit', '湯のみとカップを置いて注ぐ。研究棟へ持ち帰る。', 1.3); }
  shelfR('kit.cups', 2, [0xffffff, C.cyan, C.yel, 0x9cc96b], 3);
  rug(r.x + r.w / 2, r.z + r.d / 2 + 0.1, r.w - 2.8, 1.0, ac);
  eq('kit', '給湯室', 'kit', r.x, r.x + r.w, 0, 2.6, r.z, r.z + r.d, '流し・電子レンジ・電気ポット・給茶機・カップ棚。東の通路から入る。'); }

// ===== 東棟（2026-12-25）：東棟の通路・作業ホール（サブエージェントの机。台数は layout.json の east.desk*）・道具カウンター（MCP サーバーの係）・リポジトリの温室（木） =====
// 机・カウンター・鉢の位置は layout.json の furniture（east.*）。係と木は 稼働の集計の mcp・repos から作る（data.js の pollEast が EAST.apply を呼ぶ）。
// 公開版（PUB）は /api/east-public（道具の種類・木の高さの割合・札の枚数だけ）から作る。名前・回数・作業時間・件数は届かず、説明にも出さない（2026-12-27）。
// east-calc:begin（この間の関数は DOM と three.js を使わない。tools/check_east.mjs が取り出して検査する）
const EAST_N = { clerks: 10, pots: 18 };   // 置ける数：カウンターの係の位置と、鉢の数
const eastTop = (rows, n, key) => { const a = (Array.isArray(rows) ? rows : []).filter(r => r && r.name).map((r, i) => [r, i]).sort((p, q) => key(q[0]) - key(p[0]) || p[1] - q[1]).map(p => p[0]); return { shown: a.slice(0, n), omitted: a.slice(n) }; };   // 多い順の上位 n と、省いた残り（同じ値は元の順）
const sumH = r => (Array.isArray(r?.hours) ? r.hours : []).reduce((a, b) => a + (+b || 0), 0);   // 過去 7 日の作業時間の合計
const treeH = (hours, max) => 0.35 + 2.6 * (max > 0 ? Math.max(0, Math.min(1, hours / max)) : 0);   // 木の高さの係数：作業時間 0 で 0.35、最も長いリポジトリで 2.95
const tagCount = issues => Math.max(0, Math.min(5, Math.ceil((+issues || 0) / 10)));   // 札の数：開いている issue 10 件ごとに 1 枚、最大 5 枚
const TOOLS = [['book', /doc|drive|paper|alphaxiv|notion|sheet|slide|note/i, '本'], ['mail', /mail|slack|chat|portal|ask/i, '封筒'], ['calendar', /calendar|schedule|zoom/i, 'カレンダー'], ['lens', /chrome|browser|search|web|novelty|ethics|scite|consensus/i, '虫眼鏡'],
  ['palette', /artifact|figure|canva|easel|design|icon/i, 'パレット'], ['box', /git|readme|code|linear|asana|remote/i, '工具箱']];
const toolKind = name => (TOOLS.find(t => t[1].test(String(name))) || ['gear'])[0], toolName = k => (TOOLS.find(t => t[0] === k) || [0, 0, '歯車'])[2];   // 係が持つ道具の種類（名前の語から決める。どれにも当たらなければ歯車）
const gaveNow = (prevLast, last, nowMs, first) => !!last && (first || !prevLast ? nowMs - Date.parse(last) < 15 * 60000 : last > prevLast);   // 道具を渡す動きを始めるか：前の取得より後に呼ばれた。最初の取得と、初めて現れたサーバーでは、直近 15 分以内の呼び出し
const memNow = m => { const n = m && Array.isArray(m.t) ? m.t.length : 0; if (!n) return null; const avail = +m.avail[n - 1], swap = +m.swap[n - 1];   // 計算機室の表示：最新の 1 分の空き（MB）。危険＝下限以下
  return { sec: m.t[n - 1], avail, swap, memTotal: +m.mem_total || 0, swapTotal: +m.swap_total || 0, minFree: +m.min_free, swapLow: +m.swap_low, badMem: avail <= m.min_free, badSwap: swap <= m.swap_low }; };
// east-calc:end
const EAST = { clerks: [], pots: [], mcp: null, repos: null, stM: 'wait', stR: 'wait', first: true, last: {}, apply() { }, tick() { }, applyMem: m => SRVMEM.apply(m), plan() { } };   // stM・stR：wait（まだ取得していない・集計中）、ok、err（取得できない）
{ const hall = RM.ehall, mcp = RM.emcp, rp = RM.erepo, cor = RM.ecor, AD = { wood: 0xd9c5a7, blue: 0xbbcfd9, sage: 0xb8cbb8, accB: 0x789cb7, accG: 0x86a88b, gold: 0xd9bc79, coral: 0xcf9c86, ink: 0x2e3640, white: 0xffffff, lg: 0xf2f3f4 };
  const dynAll = g => { g.traverse(o => { o.userData.dyn = 1; }); return g; };
  const day = iso => { const d = new Date(iso); return isNaN(d) ? String(iso ?? '') : `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const stTxt = st => st === 'err' ? '実データを取得できていない。' : '集計中である（サーバーが 10〜20 分ごとに計算し直す）。';
  // --- 通路：床の誘導ライン
  lineXZ(cor.x + cor.w / 2, cor.z + 0.6, cor.x + cor.w / 2, cor.z + cor.d - 0.6, 0.0, mix(AD.accB, 0xffffff, 0.5), 0.12);
  eq('ecor', cor.name, 'ecor', cor.x, cor.x + cor.w, 0, 0.05, cor.z, cor.z + cor.d, '建物を南北に通る通路。秘書室・研究の部屋・作業ホール・道具カウンター・食事と休憩の部屋が両側に並ぶ。');
  // --- 作業ホール：机（1 人 1 台。台数は layout.json の east.desk*）
  for (const R of FT('east.desk')) desk(SUB, R.id, { cup: AD.gold });
  rug(hall.x + hall.w / 2, hall.z + hall.d / 2 + 0.2, hall.w - 1.4, hall.d - 1.2, AD.blue);
  eq('bench', '作業ホール', 'sub', hall.x, hall.x + hall.w, 0, 0.05, hall.z, hall.z + hall.d, `実行中のサブエージェントが 1 人 1 台で座る（机 ${SUB.seats.length} 台）。`);
  // --- 道具カウンター：天板と、後ろの棚
  { const R = FX('east.counter'), zc = R.z + R.d / 2 - 0.35;   // 天板の中心（記録の南の端から 0.35 m）
    box(R.w, 0.56, 0.7, AD.white, R.x, 0, zc, S, { r: 0.04 }); box(R.w + 0.06, 0.05, 0.78, AD.wood, R.x, 0.56, zc, S, { r: 0.02 }); box(R.w, 0.08, 0.02, AD.gold, R.x, 0.36, zc + 0.36, S, { cast: false });   // 天板の高さ 0.61 m（係の上半身が、南のカメラから見える高さ） blob(R.x, 0, zc + 0.3, R.w + 0.4, 1.3);
    box(R.w, 1.5, 0.34, AD.lg, R.x, 0, mcp.z + 0.45, S, { r: 0.03 }); for (let q = 0; q < 3; q++) box(R.w - 0.1, 0.04, 0.36, AD.wood, R.x, 0.42 + q * 0.42, mcp.z + 0.46, S, { cast: false });
    for (let i = 0, n = Math.floor((R.w - 0.3) / 0.5); i < n; i++) box(0.3, 0.22, 0.24, [AD.blue, AD.sage, AD.lg, AD.gold, AD.coral][i % 5], R.x - R.w / 2 + 0.4 + i * 0.5, 0.46 + (i % 3) * 0.42, mcp.z + 0.46, S, { cast: false, r: 0.02 });
    rug(R.x, mcp.z + mcp.d - 1.5, R.w - 0.6, 1.8, AD.blue);
    // 常時の動き（2026-12-27）：棚の上のベルトに道具の箱が流れ、カウンターの前面の表示灯の色がゆっくり変わる。箱・表示灯・光の輪は、それぞれ 1 回の描画（InstancedMesh）で出す
    { const bw = R.w - 0.2, by = 1.5, bz = mcp.z + 0.45, NB = 16, m4 = new THREE.Matrix4(), col = new THREE.Color(), BC = [AD.blue, AD.sage, AD.gold, AD.coral, AD.accB];
      box(bw, 0.07, 0.4, 0x8fa0b3, R.x, by, bz, S, { cast: false }); for (const sx of [-1, 1]) cyl(0.11, 0.11, 0.42, 10, AD.ink, R.x + sx * bw / 2, by - 0.07, bz, S).rotation.x = Math.PI / 2;
      const inst = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.userData.dyn = 1; m.frustumCulled = false; S.add(m); return m; };
      const bxm = inst(new THREE.BoxGeometry(0.34, 0.26, 0.3), new THREE.MeshLambertMaterial({ flatShading: true }), NB); bxm.castShadow = true; for (let i = 0; i < NB; i++) bxm.setColorAt(i, col.set(BC[i % 5]));
      const lamps = inst(new THREE.BoxGeometry(0.22, 0.1, 0.04), new THREE.MeshBasicMaterial(), EAST_N.clerks), halo = inst(new THREE.CylinderGeometry(0.3, 0.3, 0.02, 16), new THREE.MeshBasicMaterial({ color: 0xffd866, transparent: true, opacity: 0.75, depthWrite: false }), EAST_N.clerks);
      EAST.taken = Array(NB).fill(0); EAST.beltAt = (i, t) => ({ x: R.x - bw / 2 + (t * 0.45 + i * bw / NB) % bw, y: by + 0.2, z: bz, right: R.x + bw / 2, c: BC[i % 5], n: NB });   // counter.js のクレーンが箱をつかむ位置。つかんだ箱は、ベルトの始まりに戻るまで出さない
      EAST.belt = (t, now) => { for (let i = 0; i < NB; i++) { const u = (t * 0.45 + i * bw / NB) % bw; if (u < 0.1) EAST.taken[i] = 0; if (EAST.taken[i]) m4.makeScale(0, 0, 0); else m4.makeTranslation(R.x - bw / 2 + u, by + 0.2 + Math.abs(Math.sin(u * 5)) * 0.015, bz); bxm.setMatrixAt(i, m4); } bxm.instanceMatrix.needsUpdate = true;
        EAST.clerks.forEach((c, i) => { m4.makeTranslation(c.x, 0.2, zc + 0.37); lamps.setMatrixAt(i, m4); const on = !!c.row, ph = 0.5 + 0.5 * Math.sin(t * 0.8 + i * 0.7); lamps.setColorAt(i, on ? col.set(c.hot ? 0xffb020 : 0x789cb7).lerp(new THREE.Color(0xffffff), c.hot ? 0.2 + 0.3 * Math.sin(t * 6) ** 2 : ph * 0.6) : col.set(0xd9dee4));
          const sc = c.hot ? 1 + 0.25 * Math.sin(t * 5) : 0.001; m4.makeScale(sc, 1, sc).setPosition(c.x, 0.625, zc - 0.12); halo.setMatrixAt(i, m4); });
        lamps.instanceMatrix.needsUpdate = halo.instanceMatrix.needsUpdate = true; if (lamps.instanceColor) lamps.instanceColor.needsUpdate = true; }; }
    const eyeG = mergeGeometries([bxg(0.05, 0.06, 0.02).clone().translate(-0.08, 0, 0), bxg(0.05, 0.06, 0.02).clone().translate(0.08, 0, 0)]);
    const tool = (k, g) => {   // 道具（係の前、天板の上）。原点は天板の上の面
      if (k === 'book') { box(0.3, 0.07, 0.22, AD.accB, 0, 0, 0, g, { r: 0.015 }); box(0.27, 0.05, 0.2, AD.white, 0.02, 0.012, 0, g, { cast: false }); box(0.3, 0.07, 0.22, AD.coral, 0.03, 0.075, 0.02, g, { r: 0.015 }); }
      else if (k === 'mail') { box(0.32, 0.03, 0.22, AD.white, 0, 0, 0, g, { r: 0.01 }); box(0.32, 0.012, 0.03, AD.coral, 0, 0.03, -0.04, g, { cast: false }); box(0.08, 0.012, 0.06, AD.accB, 0.09, 0.03, 0.05, g, { cast: false }); }
      else if (k === 'calendar') { const m = box(0.28, 0.26, 0.03, AD.white, 0, 0, 0, g, { r: 0.01 }); m.rotation.x = -0.35; const b = box(0.28, 0.07, 0.035, AD.coral, 0, 0.19, -0.065, g, { cast: false }); b.rotation.x = -0.35; }
      else if (k === 'lens') { const t = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.025, 6, 14), M(AD.ink)); t.position.set(-0.04, 0.03, 0); t.rotation.x = Math.PI / 2; g.add(t); cyl(0.095, 0.095, 0.012, 14, 0xcfeaf4, -0.04, 0.02, 0, g); const h = box(0.16, 0.035, 0.035, AD.wood, 0.13, 0.012, 0.07, g); h.rotation.y = -0.5; }
      else if (k === 'palette') { cyl(0.15, 0.15, 0.025, 14, AD.wood, 0, 0, 0, g); [[AD.coral, -0.07, 0.04], [AD.accB, 0.02, 0.08], [AD.accG, 0.08, 0], [AD.gold, 0.0, -0.07]].forEach(([c, x, z]) => cyl(0.03, 0.03, 0.02, 8, c, x, 0.025, z, g)); }
      else if (k === 'box') { box(0.32, 0.17, 0.18, AD.accB, 0, 0, 0, g, { r: 0.03 }); box(0.32, 0.03, 0.19, AD.ink, 0, 0.1, 0, g, { cast: false }); box(0.14, 0.05, 0.03, AD.ink, 0, 0.17, 0, g, { cast: false }); }
      else { cyl(0.13, 0.13, 0.05, 8, AD.gold, 0, 0, 0, g); cyl(0.05, 0.05, 0.06, 8, AD.ink, 0, 0, 0, g); }
      return dynAll(g); };
    for (let i = 0; i < EAST_N.clerks; i++) { const x = R.x - R.w / 2 + 0.7 + i * (R.w - 1.4) / (EAST_N.clerks - 1), g = grp(x, 0, zc - 0.72), body = grp(0, 0, 0, g);   // 係：カウンターの後ろに立ち、南（カメラの側）を向く
      box(0.3, 0.3, 0.22, 0x9aa5b1, 0, 0, 0, body, { r: 0.04 }); box(0.44, 0.56, 0.3, AD.white, 0, 0.3, 0, body, { r: 0.08 }); const apron = box(0.46, 0.3, 0.03, AD.blue, 0, 0.36, 0.15, body, { cast: false, r: 0.012 });
      box(0.36, 0.3, 0.3, AD.lg, 0, 0.9, 0, body, { r: 0.07 }); const ey = new THREE.Mesh(eyeG, M(AD.ink)); ey.position.set(0, 1.06, 0.155); body.add(ey); box(0.38, 0.07, 0.32, AD.gold, 0, 1.2, 0, body, { r: 0.02 }); box(0.3, 0.025, 0.12, AD.gold, 0, 1.2, 0.2, body, { cast: false });
      const arm = box(0.07, 0.07, 0.34, AD.white, 0.2, 0.6, 0.2, body, { r: 0.03 }), tg = grp(x, 0.62, zc - 0.12); dynAll(g); g.scale.setScalar(1.15); g.visible = false; tg.visible = false;
      const c = { i, x, g, body, arm, apron, tg, kind: null, row: null, give: -9, q: null };
      eq('mcp' + i, '係', 'emcp', x - 0.35, x + 0.35, 0, 1.4, zc - 1.0, zc + 0.35, () => PUB ? (c.row ? `道具を渡す係。持っている道具：${toolName(c.kind)}。` : '係はいない。') : c.row ? `過去 24 時間の呼び出し ${c.row.n} 回。最後の呼び出し ${day(c.row.last)}${c.row.chat ? `（チャット「${c.row.chat}」）` : ""}。持っている道具：${toolName(c.kind)}。` : '係はいない。');
      c.q = EQP.at(-1); c.setKind = k => { if (c.kind === k) return; c.kind = k; c.tg.clear(); tool(k, c.tg); }; EAST.clerks.push(c); }
    eq('emcp', '道具カウンター', 'emcp', mcp.x, mcp.x + mcp.w, 0, 0.05, mcp.z, mcp.z + mcp.d, () => { if (PUB) return 'AI が使う外部の道具（MCP サーバー）1 つに 1 体の係が立つ。道具が呼ばれると、係が道具を差し出す。'; if (!EAST.mcp) return 'MCP サーバー 1 つに 1 体の係が立つ。' + stTxt(EAST.stM);
      const { shown, omitted } = EAST.mcp, tot = [...shown, ...omitted].reduce((a, r) => a + (+r.n || 0), 0);
      return `MCP サーバー 1 つに 1 体の係が立つ。過去 24 時間に呼び出した ${shown.length + omitted.length} 種類のうち、呼び出しの多い ${shown.length} 種類を表示している（呼び出しの合計 ${tot} 回）。`
        + (omitted.length ? `省いた ${omitted.length} 種類：${omitted.map(r => `${r.name}（${r.n} 回）`).join('、')}。` : '') + (EAST.stM === 'ok' ? '' : '前に取得した値を表示している。' + stTxt(EAST.stM)); }); }
  // --- リポジトリの温室：鉢 18 個。木（幹と葉）と札は、データが届いてから出す
  { const folG = mergeGeometries([new THREE.IcosahedronGeometry(1, 1).scale(1, 1.1, 1).toNonIndexed(), new THREE.IcosahedronGeometry(0.62, 1).translate(0.3, 0.75, 0.1).toNonIndexed()]), trG = new THREE.CylinderGeometry(0.05, 0.075, 1, 6).translate(0, 0.5, 0);
    const tag1 = mergeGeometries([bxg(0.03, 0.36, 0.03).clone().translate(0, 0.18, 0), bxg(0.02, 0.15, 0.12).clone().translate(0, 0.33, 0)]), TAGG = [1, 2, 3, 4, 5].map(n => mergeGeometries(Array.from({ length: n }, (_, k) => tag1.clone().translate(0, 0, k * 0.16))));
    const fyR = rp.floor_h;   // 温室の床の高さ（一段低い）
    for (const [i, R] of FT('east.pot').entries()) { const w = R.w ?? 0.5;
      box(w, 0.4, w, AD.white, R.x, fyR, R.z, S, { r: 0.07 }); box(w - 0.12, 0.03, w - 0.12, 0x8a7a66, R.x, fyR + 0.39, R.z, S, { cast: false }); blob(R.x, fyR, R.z, w + 0.5, w + 0.5);
      const tr = new THREE.Mesh(trG, M(0xa98c66)), fol = new THREE.Mesh(folG, M(i % 2 ? AD.accG : 0x9bb89f)), tg = new THREE.Mesh(TAGG[0], M(AD.gold));
      tr.position.set(R.x, fyR + 0.4, R.z); fol.position.set(R.x, fyR + 0.4, R.z); tg.position.set(R.x + w / 2 + 0.14, fyR, R.z - 0.32); for (const m of [tr, fol, tg]) { m.userData.dyn = 1; m.castShadow = true; m.visible = false; S.add(m); }
      const p = { i, tr, fol, tg, row: null, days: 7, t0: null };
      eq('repo' + i, '鉢', 'erepo', R.x - w / 2 - 0.1, R.x + w / 2 + 0.25, fyR, fyR + 2.2, R.z - w / 2 - 0.1, R.z + w / 2 + 0.1, () => { const r = p.row; if (!r) return EAST.repos ? '空きの鉢。' : '苗木。実データが届くと、リポジトリの木に変わる。'; if (PUB) return 'リポジトリ 1 つに 1 本の木。最近の作業が長いほど高い。'; const hs = Array.isArray(r.hours) ? r.hours : [];
        const lbl = (k) => { if (typeof p.t0 !== 'number') return ''; const d = new Date((p.t0 + k * 86400) * 1000); return `${d.getMonth() + 1}/${d.getDate()} `; };
        return `過去 ${hs.length || p.days} 日の作業時間 ${sumH(r).toFixed(1)} 時間（日ごと：${hs.map((h, k) => `${lbl(k)}${(+h || 0).toFixed(1)}`).join('、')}）。開いている issue ${r.issues ?? '不明'} 件（札 ${tagCount(r.issues)} 枚）、PR ${r.prs ?? '不明'} 件。最後の push ${r.push ?? '記録なし'}。`; });
      p.q = EQP.at(-1); EAST.pots.push(p); }
    EAST.TAGG = TAGG;
    // 実データが届くまで（公開ページで PC が止まっているときを含む）は、全部の鉢に小さな苗木を出す。作業時間・issue の値は表さない
    for (const p of EAST.pots) { p.tr.scale.set(0.7, 0.2, 0.7); p.fol.scale.setScalar(0.17); p.fol.position.y = fyR + 0.7; p.tr.visible = p.fol.visible = true; }
    eq('erepo', 'リポジトリの温室', 'erepo', rp.x, rp.x + rp.w, 0, 0.05, rp.z, rp.z + rp.d, () => { if (PUB) return 'リポジトリ 1 つに 1 本の木。木の高さは過去 7 日の作業時間の割合、鉢の横の札は開いている issue の多さを表す。'; const base = 'リポジトリ 1 つに 1 本の木。木の高さは過去 7 日の作業時間、鉢の横の札は開いている issue の数（10 件ごとに 1 枚、最大 5 枚）を表す。'; if (!EAST.repos) return base + stTxt(EAST.stR);
      const { shown, omitted, quiet } = EAST.repos;
      return base + `作業か push のあった ${shown.length + omitted.length} 個のうち、作業時間の長い ${shown.length} 個を表示している。` + (omitted.length ? `省いた ${omitted.length} 個：${omitted.map(r => `${r.name}（${sumH(r).toFixed(1)} 時間）`).join('、')}。` : '')
        + (quiet ? `作業も push も無い ${quiet} 個は数えていない。` : '') + (EAST.stR === 'ok' ? '' : '前に取得した値を表示している。' + stTxt(EAST.stR)); }); }
  // --- データの反映。mcp・repos が配列・オブジェクトでないとき（null＝集計中、undefined＝取得の失敗）は、前の表示を残して状態のみ変える
  EAST.apply = (m, r, now = Date.now()) => {
    if (Array.isArray(m)) { const top = eastTop(m, EAST_N.clerks, q => +q.n || 0); EAST.mcp = top; EAST.stM = 'ok';
      EAST.clerks.forEach((c, i) => { const row = top.shown[i] || null; c.row = row; c.g.visible = c.tg.visible = !!row; c.q.name = row && !PUB ? `${row.name}の係` : '係';
        if (!row) return; c.setKind(row.kind || toolKind(row.name)); c.apron.material = M((+row.n || 0) >= 10 ? 0x789cb7 : 0xbbcfd9); if (gaveNow(EAST.last[row.name], row.last, now, EAST.first)) c.give = -1; });   // give＝-1：次の tick で渡す動きを始める
      EAST.place?.(top.shown.length);
      EAST.last = Object.fromEntries(m.filter(q => q && q.name).map(q => [q.name, q.last])); EAST.first = false; }
    else EAST.stM = m === null ? 'wait' : 'err';
    if (r && Array.isArray(r.rows)) { const top = eastTop(r.rows, EAST_N.pots, sumH), max = Math.max(0, ...top.shown.map(sumH)); EAST.repos = { ...top, quiet: +r.quiet || 0 }; EAST.stR = 'ok';
      EAST.pots.forEach((p, i) => { const row = top.shown[i] || null; p.row = row; p.t0 = r.t0; p.days = r.days || 7; p.q.name = row ? (PUB ? 'リポジトリの木' : row.name) : '鉢'; p.tr.visible = p.fol.visible = !!row; const n = row ? tagCount(row.issues) : 0; p.tg.visible = n > 0;
        if (!row) return; const H = treeH(sumH(row), max), R = 0.22 + 0.16 * H; p.tr.scale.set(0.8 + H * 0.25, H * 0.6, 0.8 + H * 0.25); p.fol.scale.setScalar(R); p.fol.position.y = rp.floor_h + 0.4 + H * 0.6 + R * 0.55; if (n) p.tg.geometry = EAST.TAGG[n - 1]; }); }
    else EAST.stR = r === null ? 'wait' : 'err'; };
  // --- 毎フレーム：待機の係はゆっくり上下し、呼ばれた係は道具を持ち上げて前へ差し出す動きを 2 回行う（約 3 秒）
  // 直近 5 分に呼ばれた道具（row.last）は hot：道具が跳ね、光の輪と表示灯が光る
  EAST.tick = (t) => { const now = Date.now(); for (const c of EAST.clerks) c.hot = !!(c.row?.last && now - Date.parse(c.row.last) < 300000); EAST.belt?.(t, now);
    for (const c of EAST.clerks) { if (!c.row) continue; if (c.give === -1) c.give = t; const u = t - c.give, on = u >= 0 && u < 3.2, k = on ? Math.sin(Math.PI * Math.min(1, (u % 1.6) / 1.2)) ** 2 : 0;
      c.body.position.y = on ? 0 : Math.sin(t * 1.3 + c.i) * 0.012; c.body.rotation.x = k * 0.22; c.arm.position.z = 0.2 + k * 0.16; c.tg.position.set(c.x, 0.62 + k * 0.22 + (c.hot && !on ? Math.abs(Math.sin(t * 5 + c.i)) * 0.16 : 0), c.tg.userData.z0 + k * 0.42); } };
  for (const c of EAST.clerks) c.tg.userData.z0 = c.tg.position.z;
}

// ===== 秘書室（Duet）・秘書室（Muse）・会議室（2026-12-27）：北東の区画に秘書室 2 室、南東の区画に会議室。家具の位置は layout.json の furniture（duet.*・muse.*・meet.*） =====
// 定期タスクの板（北の壁）：Duet・Muse 自身の予約実行（毎日の時刻と名前）。data.js の pollAgents が EAST.plan(担当, 予定) を呼ぶ。予定が無いときは何も書かない
const planBoard = (id, ac) => { const R = FX(id), x = R.x, z = R.z - 0.16, W = 512, H = 320, cvs = document.createElement('canvas'); cvs.width = W; cvs.height = H; const g2 = cvs.getContext('2d'), tex = new THREE.CanvasTexture(cvs); tex.colorSpace = THREE.SRGBColorSpace;
  const kq = (R.w ?? 1.8) / 1.8; box(1.8 * kq, 1.16 * kq, 0.06, mix(ac, 0xffffff, 0.25), x, 1.68 - 0.58 * kq, z + 0.15, S, { cast: false });   // 板の幅は記録の w（高さは同じ比）
  const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.68 * kq, 1.05 * kq), new THREE.MeshBasicMaterial({ map: tex })); pl.position.set(x, 1.68, z + 0.185); pl.userData.dyn = 1; S.add(pl);
  let key = null; const F = (px, wt) => `${wt} ${px}px "Hiragino Sans","Noto Sans JP","Yu Gothic",system-ui,sans-serif`;
  const draw = (p, total) => { p = Array.isArray(p) ? p.slice(0, 4) : []; const more = Math.max(0, (+total || 0) - p.length), k = JSON.stringify([p, more]); if (k === key) return; key = k; g2.fillStyle = '#ffffff'; g2.fillRect(0, 0, W, H); g2.fillStyle = '#1d232b'; g2.textBaseline = 'middle';
    p.forEach((q, i) => { const y = 46 + i * 66; g2.font = F(44, 700); g2.fillText(String(q.time), 24, y, 170); g2.font = F(40, 600); g2.fillText(String(q.name), 208, y, W - 224); }); if (more) { g2.fillStyle = '#5b6878'; g2.font = F(26, 600); g2.textAlign = 'right'; g2.fillText(`ほか ${more} 件`, W - 20, H - 18); g2.textAlign = 'left'; } tex.needsUpdate = true; };
  draw(); return draw; };
const PLANB = {}; EAST.plan = (who, p, total) => PLANB[who]?.(p, total);
{ const r = RM.eduet, ac = acc('eduet'); PLANB.duet = planBoard('duet.board', ac); eqF('duet.board', '定期タスクの板', 'eduet', '秘書（Claude Duet）が自分で予約して実行する作業の、毎日の時刻と名前。', 2.3);
  desk('eduet', 'duet.desk'); shelfR('duet.shelf', 4, [C.org, C.yel, 0xe9f0f7, C.blue], 2); plantR('duet.plant'); rug(r.x + r.w / 2, r.z + r.d / 2 + 0.6, r.w - 2.2, r.d - 4.6, ac);
  // 家具（2026-12-27）：書類のキャビネット（上に、輪を 2 つ持つ線の置物）、郵便の仕分け棚、来客用のソファと小卓、フロアランプ
  { const g = gF('duet.cabinet'); box(0.9, 1.0, 0.5, 0xf6f6f4, 0, 0, 0, g, { r: 0.04 }); for (let q = 0; q < 3; q++) { box(0.8, 0.26, 0.02, mix(ac, 0xffffff, 0.55), 0, 0.08 + q * 0.31, 0.25, g, { cast: false }); box(0.18, 0.03, 0.03, C.leg, 0, 0.2 + q * 0.31, 0.27, g, { cast: false }); }
    for (const sx of [-0.14, 0.14]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 6, 14), M(0x141413)); t.position.set(sx, 1.14, 0); g.add(t); } blob(0, 0, 0.1, 1.3, 0.9, g, 0.8); }
  shelfR('duet.mail', 3, [0xffffff, mix(ac, 0xffffff, 0.4), 0xf4ead8, C.paper], 5); sofaR('duet.sofa', ac); lampR('duet.lamp');
  { const R = FX('duet.ctable'), g = gF('duet.ctable'); cyl(R.r, R.r, 0.05, 12, 0xffffff, 0, 0.4, 0, g); cyl(0.04, 0.12, 0.4, 8, ac, 0, 0, 0, g); cup(g, 0.05, 0.45, 0.03, ac); }
  eqF('duet.desk', '秘書（Duet）の机', 'eduet', 'Claude Duet の机。Duet はクラウドで作業するため、研究所からは呼び出せない。'); }
{ const r = RM.emuse, ac = acc('emuse'); PLANB.muse = planBoard('muse.board', ac); eqF('muse.board', '定期タスクの板', 'emuse', '秘書（Muse）が自分で予約して実行する作業の、毎日の時刻と名前。', 2.3);
  sofaR('muse.sofa', ac); plantR('muse.plant'); rug(r.x + r.w / 2, r.z + r.d / 2 - 0.6, r.w - 2.2, r.d - 4.6, ac);
  const R = FX('muse.table'), g = gF('muse.table'); cyl(R.r, R.r, 0.06, 16, 0xffffff, 0, 0.36, 0, g); cyl(0.05, 0.16, 0.36, 8, ac, 0, 0, 0, g); blob(0, 0, 0, R.r * 2.6, R.r * 2.6, g, 0.8); cup(g, 0.12, 0.42, 0.08, C.yel);
  // 家具（2026-12-27）：机、書類のキャビネット（上に星の置物）、クッションの丸椅子 2 つ、ソファのクッション、フロアランプ
  desk('emuse', 'sec.desk'); eqF('sec.desk', '秘書（dots・白）の机', 'emuse', '白い dots が、メール・予定・就活などの秘書の仕事をする机。');
  desk('emuse', 'muse.desk'); lampR('muse.lamp');
  { const g = gF('muse.cabinet'); box(0.5, 1.0, 0.9, 0xf6f6f4, 0, 0, 0, g, { r: 0.04 }); for (let q = 0; q < 3; q++) box(0.02, 0.26, 0.8, mix(ac, 0xffffff, 0.55), -0.25, 0.08 + q * 0.31, 0, g, { cast: false });
    const st = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, q = i % 2 ? 0.07 : 0.16; st[i ? 'lineTo' : 'moveTo'](Math.sin(a) * q, Math.cos(a) * q); }
    const sm = new THREE.Mesh(new THREE.ExtrudeGeometry(st, { depth: 0.05, bevelEnabled: false }), M(0xf2b632)); sm.position.set(-0.03, 1.2, 0); sm.rotation.y = -Math.PI / 2; g.add(sm); blob(-0.1, 0, 0, 0.9, 1.3, g, 0.8); }
  FT('muse.pouf').forEach((R, i) => { const g = gF(R.id); cyl(0.26, 0.28, 0.34, 12, i ? 0xf1e6d3 : mix(ac, 0xffffff, 0.35), 0, 0, 0, g); cyl(0.22, 0.26, 0.06, 12, 0xffffff, 0, 0.34, 0, g); blob(0, 0, 0, 0.8, 0.8, g, 0.7); });
  { const g = gF('muse.sofa'); for (const [x, c] of [[-0.5, 0xf1e6d3], [0.05, 0xf2b632], [0.55, mix(ac, 0xffffff, 0.5)]]) box(0.34, 0.3, 0.14, c, x, 0.42, -0.12, g, { r: 0.06, cast: false }).rotation.x = -0.25; }
  eqF('muse.sofa', '秘書（Muse）のソファ', 'emuse', '秘書（Muse）の部屋のソファ。');
  // Muse の要望（2026-12-29）：考えごとの小さな机（画面は置かず、開いたノートとお茶）、丸い紙の灯り、壁の豆電球、床の柔らかい光。マイクは calls.js
  { const R = FX('muse.think'), g = gF('muse.think'), WD = 0xd9b98c; box(R.w, 0.06, 0.6, WD, 0, 0.46, 0, g, { r: 0.028 }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(0.03, 0.022, 0.46, 6, WD, sx * (R.w / 2 - 0.08), 0, sz * 0.23, g);
    for (const s of [-1, 1]) box(0.17, 0.015, 0.24, C.paper, s * 0.085 - 0.06, 0.52, 0.06, g, { cast: false }).rotation.z = s * 0.06; box(0.02, 0.02, 0.2, 0xf2b632, 0.17, 0.52, 0.08, g, { cast: false }); cup(g, 0.32, 0.52, 0.08, ac);
    cyl(0.24, 0.26, 0.3, 14, mix(ac, 0xffffff, 0.45), 0, 0, 0.58, g); cyl(0.2, 0.24, 0.06, 14, 0xf1e6d3, 0, 0.3, 0.58, g); blob(0, 0, 0.2, 1.5, 1.6, g, 0.7);
    const L = FX('muse.lantern'), y = fl(L.x, L.z), warm = warmM(); cyl(0.14, 0.17, 0.04, 12, WD, L.x, y, L.z, S); cyl(0.02, 0.02, 0.85, 6, WD, L.x, y, L.z, S); ico(0.27, WARM, L.x, y + 1.02, L.z, S, [1, 0.92, 1], 2).material = warm;
    for (let i = 0; i < 9; i++) ico(0.06, WARM, 43.75 + i * 0.31, 1.95 - 0.16 * Math.sin((i % 4) / 4 * Math.PI), r.z + 0.22, S, [1, 1, 1], 1).material = warm;   // 壁の豆電球
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const q = cv.getContext('2d'), gr = q.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,205,130,0.75)'); gr.addColorStop(1, 'rgba(255,205,130,0)'); q.fillStyle = gr; q.fillRect(0, 0, 64, 64);
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; const lm = new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false });
    for (const [x, z, d] of [[L.x + 0.4, L.z, 2.6], [44.9, 1.3, 2.6]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(d, d), lm); m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.06, z); m.renderOrder = 2; m.userData.dyn = 1; S.add(m); }
    eqF('muse.think', '考えごとの机', 'emuse', '秘書（Muse）の要望で置いた小さな机と柔らかい灯り。Muse は待機中ここに座る。'); } }
// 受付の秘書（dots）：定期タスクの板と、その下の書類のキャビネット（電話と郵便の箱）
{ const ac = acc('lob'); PLANB.dot = planBoard('lob.board', 0x5ea8ef); eqF('lob.board', '定期タスクの板', 'lob', '秘書（dots）が自分で予約して実行する作業の、毎日の時刻と名前。', 2.1);
  const g = gF('lob.files'); box(1.0, 0.85, 0.4, 0xf6f6f4, 0, 0, 0, g, { r: 0.04 }); for (const sx of [-0.25, 0.25]) box(0.44, 0.7, 0.02, mix(0x5ea8ef, 0xffffff, 0.6), sx, 0.08, 0.2, g, { cast: false });
  box(0.22, 0.07, 0.16, C.ink, -0.28, 0.85, 0.02, g, { r: 0.02 }); box(0.2, 0.04, 0.06, 0xffffff, -0.28, 0.92, 0.02, g, { cast: false }); box(0.34, 0.16, 0.24, 0xd9c5a7, 0.22, 0.85, 0, g, { r: 0.02 }); box(0.28, 0.02, 0.2, C.paper, 0.22, 1.0, 0, g, { cast: false }); }
// 会議室：所長が Codex に相談している間、2 体が会議テーブルの両端に立って向き合う（data.js の MEET）
{ const r = RM.emeet, ac = acc('emeet'), R = FX('meet.table'), g = gF('meet.table'), [tw, td] = Math.abs(Math.sin(NAV.recordRot(R))) > 0.5 ? [R.d, R.w] : [R.w, R.d]; rug(R.x, R.z, tw + 1.6, td + 2.6, ac);   // tw・td：記録の rot で回した後の、東西と南北の大きさ
  box(R.w, 0.07, R.d, 0xffffff, 0, 0.5, 0, g, { r: 0.03 }); for (const sx of [-1, 1]) box(0.12, 0.5, R.d - 0.3, mix(ac, 0xffffff, 0.3), sx * (R.w / 2 - 0.35), 0, 0, g); blob(0, 0, 0, R.w + 0.8, R.d + 0.8, g, 0.8);
  box(0.3, 0.02, 0.22, C.paper, -0.5, 0.57, 0.1, g, { cast: false }); box(0.3, 0.02, 0.22, C.paper, 0.6, 0.57, -0.15, g, { cast: false }); cup(g, 0.1, 0.57, 0.2, C.yel);
  const sg = gF('meet.screen'), P2 = FX('meet.screen'); box(P2.w, 1.3, 0.08, C.ink, 0, 0.9, 0, sg, { cast: false }); box(P2.w - 0.16, 1.14, 0.02, mix(ac, 0xffffff, 0.55), 0, 0.98, 0.05, sg, { cast: false });   // 画面（記録の向きに置く）
  plantR('meet.plant1'); plantR('meet.plant2');
  eq('meettable', '会議テーブル', 'emeet', R.x - tw / 2, R.x + tw / 2, r.floor_h, r.floor_h + 0.7, R.z - td / 2, R.z + td / 2, '所長が Codex に相談している間、2 体がここで向き合う。相談の中身は表示しない。'); }

// リポジトリの温室：高原の療養所のサンルーム風（2026-12-27）。南の面（ガラスの壁）に白い木枠の格子、その前に寝椅子と毛布・小机・鉢植え。位置は layout.json の furniture（east.chair*・east.stable*・east.fern*）
{ const r = RM.erepo, z = r.z + r.d - 0.16, WH = 0xffffff, WD = 0xd9c5a7, h = WALLS.partition_h;
  for (let x = r.x + 0.05; x <= r.x + r.w; x += (r.w - 0.1) / Math.round((r.w - 0.1) / 1.19)) box(0.09, h, 0.09, WH, x, r.floor_h, z, S);
  for (const y of [0.85, 1.7, h - 0.09]) box(r.w, 0.07, 0.09, WH, r.x + r.w / 2, r.floor_h + y, z, S, { cast: false });
  FT('east.chair').forEach((R, i) => { const g = gF(R.id), bl = [0xb8cbb8, 0xbbcfd9, 0xe6c9a8, 0xcbbfe0][i % 4];   // 寝椅子：頭が北、足が南（格子窓の側）
    box(0.64, 0.07, 0.95, WD, 0, 0.27, 0.25, g, { r: 0.03 }); const bk = box(0.64, 0.07, 0.72, WD, 0, 0.4, -0.5, g, { r: 0.03 }); bk.rotation.x = 0.6;
    for (const [x, zz] of [[-0.27, -0.2], [0.27, -0.2], [-0.27, 0.66], [0.27, 0.66]]) box(0.06, 0.27, 0.06, WH, x, 0, zz, g);
    box(0.6, 0.06, 0.66, bl, 0, 0.33, 0.36, g, { r: 0.025, cast: false }); const pw = box(0.4, 0.09, 0.2, WH, 0, 0.6, -0.64, g, { r: 0.04, cast: false }); pw.rotation.x = 0.6; blob(0, 0, 0.1, 1.1, 1.9, g, 0.7); });
  for (const R of FT('east.stable')) { const g = gF(R.id); cyl(R.r, R.r, 0.05, 12, WH, 0, 0.42, 0, g); cyl(0.04, 0.12, 0.42, 8, WD, 0, 0, 0, g); cup(g, 0.05, 0.47, 0.03, C.yel); box(0.2, 0.03, 0.14, 0xbbcfd9, -0.1, 0.47, -0.08, g, { cast: false }); }
  for (const R of FT('east.fern')) plant(R.x, R.z, R.s ?? 1, r.floor_h);
  eq('sunroom', '寝椅子', 'erepo', r.x + 1.4, r.x + r.w - 0.5, r.floor_h, r.floor_h + 0.8, r.z + r.d - 1.8, r.z + r.d - 0.3, '南の格子窓に向けて並べた寝椅子と毛布。高原の療養所のサンルームの様式。'); }

// ===== 宿直室（enight、2026-12-27）：夜勤さん（毎日 3:00〜6:40 に自動で働くプログラム）の部屋。机と椅子・書類の棚・壁の時計・ランプ。寝台は種類 nap_bed（roundb.js の MAKE が作る） =====
if (RM.enight) { const r = RM.enight, ac = acc('enight'); desk('enight', 'night.desk'); shelfR('night.shelf', 3, [0xe9f0f7, ac, C.yel, C.paper], 4); lampR('night.lamp');
  { const K = FX('night.clock'), c = cyl(0.3, 0.3, 0.05, 20, 0xffffff, K.x, 1.9, K.z + 0.02, S); c.rotation.x = Math.PI / 2; box(0.03, 0.2, 0.02, C.ink, K.x, 1.9, K.z + 0.06, S, { cast: false }); box(0.16, 0.025, 0.02, C.ink, K.x + 0.08, 1.9, K.z + 0.06, S, { cast: false }); }   // 壁の時計（針は 3 時の形で固定）
  rug(r.x + r.w / 2 - 0.4, r.z + r.d / 2 + 0.3, r.w - 3.6, 1.3, ac);
  eqF('night.desk', '夜勤さんの机', 'enight', '夜勤さんの席。毎日 3:00〜6:40 に自動で働く。');
  eq('enight', r.name, 'enight', r.x, r.x + r.w, 0, 0.05, r.z, r.z + r.d, '夜勤さんの部屋。机・仮眠用の寝台・壁の時計・ランプ・書類の棚。'); }

// ===== 館内のミニモノレール（2026-12-27）：通路の上のレールを、荷物を載せた 3 両が周回し、部屋の戸口の前で減速する =====
// 周回の角の点・レールの高さ・両数・速さは layout.json の monorail。レールは壁（2.6 m）と人の頭より高く、経路・衝突・クリックの判定には関わらない。
// 描画：レールと支えは動かない部品（材質ごとの 1 つのメッシュにまとまる）。車両は 1 両を 1 つのメッシュ（頂点の色）にし、全部で 3 回の描画。
// mono-calc:begin（この間の関数は DOM と three.js を使わない。tools/check_mono.mjs が取り出して検査する）
const monoLoop = (pts, rc = 0.9, step = 0.1) => {   // 角を丸めた周回の点列（step m おき）。rc＝角の手前と先で曲がり始める距離
  const n = pts.length, raw = [];
  for (let i = 0; i < n; i++) { const a = pts[(i + n - 1) % n], b = pts[i], c = pts[(i + 1) % n], u = [b[0] - a[0], b[1] - a[1]], v = [c[0] - b[0], c[1] - b[1]], lu = Math.hypot(...u), lv = Math.hypot(...v);
    const p0 = [b[0] - u[0] / lu * rc, b[1] - u[1] / lu * rc], p1 = [b[0] + v[0] / lv * rc, b[1] + v[1] / lv * rc];
    for (let k = 0; k <= 8; k++) { const t = k / 8, q = 1 - t; raw.push([q * q * p0[0] + 2 * q * t * b[0] + t * t * p1[0], q * q * p0[1] + 2 * q * t * b[1] + t * t * p1[1]]); } }   // 角は 2 次のベジェ曲線
  const P = []; let s = 0;
  for (let i = 0; i < raw.length; i++) { const a = raw[i], b = raw[(i + 1) % raw.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]); for (; s < d; s += step) P.push([a[0] + (b[0] - a[0]) * s / d, a[1] + (b[1] - a[1]) * s / d]); s -= d; }
  return { P, step, len: P.length * step }; };
const monoAt = (L, s) => { const n = L.P.length, f = ((s / L.step) % n + n) % n, i = Math.floor(f), a = L.P[i], b = L.P[(i + 1) % n], t = f - i; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[0] - a[0], b[1] - a[1])]; };   // 周回の距離 s の位置と向き
const monoStops = (L, doors, reach = 1.6) => { const out = []; for (const [x, z] of doors) { let bi = -1, bd = reach; L.P.forEach((p, i) => { const d = Math.hypot(p[0] - x, p[1] - z); if (d < bd) { bd = d; bi = i; } }); if (bi >= 0) out.push(bi * L.step); } return out.sort((a, b) => a - b); };   // 戸口の前（周回の上で最も近い点）
const monoSpeed = (L, stops, s, v, slow = 0.4, win = 1.6) => { let d = 1e9; for (const q of stops) { const e = Math.abs(((s - q) % L.len + L.len * 1.5) % L.len - L.len / 2); if (e < d) d = e; }   // 最も近い戸口までの距離
  const k = Math.min(1, d / win); return v * (slow + (1 - slow) * k * k * (3 - 2 * k)); };   // 戸口の前で slow 倍まで落とし、win m 離れると元の速さ
// mono-calc:end
const MONO = { s: 0, t: null, v: 0, goal: null, tick() { } };   // goal：道具の配達（courier.js）で止まる位置。null なら、いつもの周回
if (LAY.monorail?.loop?.length > 2) { const CF = LAY.monorail, Lp = monoLoop(CF.loop), h = CF.h ?? 3.05, V = CF.speed ?? 2.4, onLoop = new Set(Lp.P.map(p => roomAt(p[0], p[1])?.id));
  const stops = monoStops(Lp, DOORS.filter(d => onLoop.has(d.a) !== onLoop.has(d.b) && !RM[onLoop.has(d.a) ? d.b : d.a].circulation).map(d => [d.x, d.z]));   // 通路に面した部屋の戸口
  const RC = 0x8fa0b3, segs = [];   // レール：0.5 m ごとの短い箱を 1 つの形にまとめる
  for (let i = 0; i < Lp.P.length; i += 5) { const a = Lp.P[i], b = Lp.P[(i + 5) % Lp.P.length], d = Math.hypot(b[0] - a[0], b[1] - a[1]); segs.push(new THREE.BoxGeometry(0.1, 0.1, d + 0.02).rotateY(Math.atan2(b[0] - a[0], b[1] - a[1])).translate((a[0] + b[0]) / 2, h + 0.05, (a[1] + b[1]) / 2)); }
  const rail = new THREE.Mesh(mergeGeometries(segs), M(RC)); rail.castShadow = false; S.add(rail);
  // 支え：通路の両側の壁の線に立つ門形（4.8 m おき）。戸口・開口に当たる側の柱は立てない
  const LKO = [...(LAY.links?.tubes?.lines || []), LAY.links?.conduit, LAY.links?.ropeway, LAY.links?.lane].filter(Boolean).flatMap(l => l.openings || []);   // 部屋どうしをつなぐ仕掛け（links.js）が壁を貫く位置
  const clear = (x, z) => !DOORS.some(d => Math.hypot(d.x - x, d.z - z) < d.w / 2 + 0.35) && !LKO.some(o => Math.hypot(o[0] - x, o[1] - z) < 0.7) && !!roomAt(x, z);
  for (let q = 2.4; q < Lp.len; q += 4.8) { const [x, z, hd] = monoAt(Lp, q), ax = Math.abs(Math.sin(hd)) < 0.02, az = Math.abs(Math.cos(hd)) < 0.02; if (!ax && !az) continue;   // 角の曲線の上には立てない
    const legs = [-1, 1].map(sg => ax ? [x + sg * 1.2, z] : [x, z + sg * 1.2]).filter(([lx, lz]) => clear(lx, lz)); if (!legs.length) continue;
    for (const [lx, lz] of legs) { box(0.08, h + 0.25, 0.08, 0xffffff, lx, 0, lz, S, { cast: false }); const m = box(ax ? 1.2 : 0.07, 0.07, ax ? 0.07 : 1.2, 0xffffff, (lx + x) / 2, h + 0.15, (lz + z) / 2, S, { cast: false }); } }
  // 車両：台車・吊り具・荷台。前は +z。荷物は、実際の作業があるときだけ courier.js が載せる（飾りの荷物は置かない）
  const cb = (w, hh, d, x, y, z, c) => { const g = new THREE.BoxGeometry(w, hh, d).toNonIndexed().translate(x, y, z), col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
  const cmat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }), RIM = [0xd97757, 0x2aa38a, 0x8957e5];
  const cars = Array.from({ length: Math.max(1, Math.min(3, CF.cars ?? 3)) }, (_, i) => { const m = new THREE.Mesh(mergeGeometries([cb(0.18, 0.1, 0.5, 0, 0.05, 0, 0x2e3640), cb(0.04, 0.3, 0.04, 0, -0.15, 0.24, 0x2e3640), cb(0.04, 0.3, 0.04, 0, -0.15, -0.24, 0x2e3640),
      cb(0.5, 0.06, 0.8, 0, -0.33, 0, 0xffffff), cb(0.04, 0.12, 0.8, 0.25, -0.26, 0, RIM[i % 3]), cb(0.04, 0.12, 0.8, -0.25, -0.26, 0, RIM[i % 3]),
      ...(i ? [] : [cb(0.12, 0.06, 0.04, 0, -0.3, 0.42, 0xffd866)])]), cmat); m.userData.dyn = 1; m.castShadow = true; S.add(m); return m; });
  MONO.tick = t => { const dt = MONO.t === null ? 0 : Math.max(0, Math.min(0.1, t - MONO.t)); MONO.t = t; const left = MONO.goal === null ? 0 : ((MONO.goal - MONO.s) % Lp.len + Lp.len) % Lp.len, max = MONO.goal === null ? monoSpeed(Lp, stops, MONO.s, V) : left < 0.03 || left > Lp.len - 0.3 ? 0 : Math.min(8, Math.sqrt(12 * left) + 0.15);   // 配達中は最高 8 m/s。止まる位置の手前で減速する
    MONO.v = Math.min(max, MONO.v + 8 * dt); MONO.s = (MONO.s + (MONO.goal === null ? MONO.v * dt : Math.min(left, MONO.v * dt))) % Lp.len; MONO.there = MONO.goal !== null && max === 0; MONO.job?.(dt);
    cars.forEach((m, i) => { const [x, z, hd] = monoAt(Lp, MONO.s - i * 1.0); m.position.set(x, h, z); m.rotation.y = hd; }); };
  MONO.cars = cars; MONO.near = (x, z) => { let bi = 0, bd = 1e9; Lp.P.forEach((p, i) => { const d = Math.hypot(p[0] - x, p[1] - z); if (d < bd) { bd = d; bi = i; } }); return bi * Lp.step; };
  MONO.tick(0); MONO.loop = Lp; MONO.stops = stops; }

// 担当ごとの書類の山（忙しさ）を置く小さな台。位置は SP.pile と同じ
const PTAB = Object.fromEntries(FT('ptab.').map(R => [R.agent, [R.x, R.z]]));
for (const [id, [x, z]] of Object.entries(PTAB)) { const fy = fl(x, z); box(0.62, 0.05, 0.5, C.desk, x, fy + 0.42, z, S, { r: 0.02 }); for (const sx of [-1, 1]) box(0.05, 0.42, 0.42, mix(accOf(RM[roomAt(x, z).id]), 0xffffff, 0.35), x + sx * 0.25, fy, z, S); }
// 相談室（2026-12-28）：相談役（普通のチャットの Claude）の部屋。机、本棚、来客用のソファと小卓、壁の大きな吹き出し
{ const r = RM.echat, ac = 0xc6613f, IV = 0xf1e7d8, fy = r.floor_h, d = FX('chat.desk'); desk('echat', 'chat.desk', { acc: ac }); rug(r.x + r.w / 2, 4.3, r.w - 1.4, 1.9, ac);
  shelfR('chat.shelf', 3, [ac, IV, C.yel, C.blue], 2); sofaR('chat.sofa', ac); lampR('chat.lamp'); plantR('chat.plant');
  { const R = FX('chat.ctable'), g = gF('chat.ctable'); cyl(R.r, R.r, 0.05, 12, 0xffffff, 0, 0.4, 0, g); cyl(0.04, 0.12, 0.4, 8, ac, 0, 0, 0, g); cup(g, 0.1, 0.45, 0.03, ac); cup(g, -0.1, 0.45, -0.05, IV); }
  const say = (g, w, h, x, y, z, c, dot, k = 1) => { box(w, h, 0.07 * k, c, x, y, z, g, { r: 0.03 * k, cast: false }); box(w * 0.16, h * 0.35, 0.05 * k, c, x - w * 0.25, y - h * 0.22, z, g, { cast: false }); for (let i = -1; i < 2; i++) box(w * 0.11, w * 0.11, 0.02, dot, x + i * w * 0.22, y + h / 2 - w * 0.055, z + 0.04 * k, g, { cast: false }); };
  const wall = grp(r.x + 2.1, fy + 1.55, 0.3, S); say(wall, 1.1, 0.6, -0.25, 0, 0, IV, ac); say(wall, 0.8, 0.45, 0.65, -0.2, 0.09, ac, 0xffffff);
  const g = grp(d.x - 0.42, fy + 0.52, d.z + 0.12, S); say(g, 0.3, 0.2, 0, 0.12, -0.08, IV, ac); say(g, 0.22, 0.15, 0.1, 0.07, 0.08, ac, 0xffffff);
  eqF('chat.desk', '相談役の机', 'echat', '普通のチャットの Claude（claude.ai とアプリ）の机。稼働状況は、Claude が書く開始・終了の自己申告による。'); }
mountFacilities();   // 回 B の設備（roundb.js）を、元の 1 ファイルと同じ位置で置く
// ---------- 動かない部品を、材質ごとに 1 つのメッシュへまとめる（描画回数を減らす）----------
{ S.updateMatrixWorld(true); const bag = new Map(), gone = [], Q1 = new URLSearchParams(location.search), VCOL = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });   // ?nomerge は、まとめる前との見比べ用
  const still = m => m.isMesh && !m.userData.dyn && !Array.isArray(m.material) && (m.material.userData.sh || m.material === blobMat), casts = new Set(); S.traverse(m => { if (still(m) && m.castShadow) casts.add(m.material); });   // 影は材質ごとに決める（同じ色の部品が 1 つでも影を落とせば、全部が落とす）
  S.traverse(m => { if (!still(m)) return; const cast = casts.has(m.material), plain = !Q1.has('nomerge') && m.material.userData.sh && !m.material.emissiveIntensity && mats[m.material.color.getHex() + ':0'] === m.material, key = plain ? 'plain' + cast : m.material.uuid;   // 色だけが違う材質は、色を頂点に持たせて 1 つにまとめる（影の有無で 2 つ）
    let e = bag.get(key); if (!e) bag.set(key, e = { mat: plain ? VCOL : m.material, cast, gs: [] });
    const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()); g.deleteAttribute('uv'); if (plain) { for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) m.material.color.toArray(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); }
    g.applyMatrix4(m.matrixWorld); e.gs.push(g); gone.push(m); });
  gone.forEach(m => m.removeFromParent());
  for (const e of bag.values()) { const mm = new THREE.Mesh(mergeGeometries(e.gs), e.mat); mm.castShadow = e.cast; mm.receiveShadow = e.mat !== blobMat; if (e.mat === blobMat) mm.renderOrder = 1; S.add(mm); }
  const gm = new THREE.Mesh(mergeGeometries(GLASSG), frostMat); gm.renderOrder = 2; S.add(gm); }
const worldKids = S.children.filter(o => !o.isLight);

export { rbGeo, bxGeo, rbg, bxg, blobMat, blobGeo, blob, box, grp, P, RB, codeBox, ICON, setScreen, cup, ZONES, DOORS, FADE, doorLeaves, setLeaves, fyAt, FR,
  gF, EQP, fans, LEDM, wm, checklist, graphBars, pile, pingpongBall, sheet, SUB, conv, GATE, RCP, STAT, stn, worldKids, EAST, MONO };
