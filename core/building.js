// lab/core/building.js：建物：床・壁・ドア・段差・家具を layout.json から作り、動かない部品を材質ごとに 1 つのメッシュへまとめる。
// 担当と書き換えの規則は lab/core/OWNERS.md。元は lab/index.html の 1 つの <script type="module">（2026-12-07 に分けた）。
import './roundb.js';   // 評価の順番を元の 1 ファイルと同じにする（前のモジュールの評価が終わってから、このモジュールを評価する）
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as NAV from '../nav.js';
import { hexOf, AGS, dept, POOL, LAY, OT, NW, ROOMS, RM, roomAt, WALLS, BW, BD } from './config.js';
import { C, M, mix, S, ease } from './scene.js';
import { mountFacilities } from './roundb.js';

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
const FLC = { play: 0xdbe9f5, relax: 0xf1ead9, board: 0xe8cfa8, game: 0xe2e5ef, wel: 0xf3f2ee, lit: 0xdcb583, lead: 0xefbca6, rev: 0xbfcdf7, ana: 0xaee6d8, atr: 0xf5f6f8, dev: 0xf8e08f, srv: 0x707c8f, vlm: 0xb4e8f4, hall: 0xeceff3, qa: 0xdccff6, lob: 0xf2f4f7, cpass: 0xeceff3, cafe: 0xefd3ab, rest: 0xe7dcc6, kit: 0xe4eeea, nap: 0x8fb488, terrace: 0xe0dcd4, plaza: 0xe3e4e6 };
const FKIND = { play: 'resin', relax: 'carpet', board: 'wood', game: 'carpet', wel: 'terrazzo', lit: 'wood', cafe: 'wood', rest: 'carpet', kit: 'tile', terrace: 'deck', lead: 'carpet', rev: 'carpet', nap: 'carpet', ana: 'resin', dev: 'resin', vlm: 'resin', srv: 'tile', qa: 'lattice', atr: 'terrazzo', hall: 'terrazzo', lob: 'terrazzo', cpass: 'terrazzo', plaza: 'stone' };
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
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(BW + 1.6, BD + 1.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe9edf1 })); pad.position.set(BW / 2, -0.51, BD / 2); S.add(pad); }   // 建物の縁取り（薄い灰色）
const SLABC = 0xbac4d1;
for (const r of ROOMS) {   // 床の板（厚み 0.5。側面は 1 段暗い灰、上面は部屋ごとの素材）
  const top = r.floor_h, h = top + 0.5, kind = FKIND[r.id] || 'carpet', tm = new THREE.MeshLambertMaterial({ map: ftex(kind, floC(r), r.w, r.d) }), sm = new THREE.MeshLambertMaterial({ color: r.outdoor ? 0xc9c3b8 : SLABC });
  const m = new THREE.Mesh(new THREE.BoxGeometry(r.w, h, r.d), [sm, sm, tm, sm, sm, sm]); m.position.set(r.x + r.w / 2, (top - 0.5) / 2, r.z + r.d / 2); m.receiveShadow = true; S.add(m); }
// 部屋の中の敷物：作業の範囲を、同じ色相の明るい色で一段下げて縁取る
const rug = (cx, cz, w, d, col, fy) => { fy ??= fl(cx, cz); box(w, 0.025, d, mix(col, 0x000000, 0.08), cx, fy, cz, S, { cast: false, r: 0.012 }); box(w - 0.22, 0.04, d - 0.22, mix(col, 0xffffff, 0.45), cx, fy, cz, S, { cast: false, r: 0.015 }); };

// ---- ドア（隣り合う 2 室の定義は 1 つにまとめる）----
const DOORS = []; { const seen = new Set(); for (const r of ROOMS) for (const d of r.doors || []) { const k = [r.id, d.to].sort().join('|'); if (seen.has(k)) continue; seen.add(k);
  const horiz = d.side === 'n' || d.side === 's', line = d.side === 'n' ? r.z : d.side === 's' ? r.z + r.d : d.side === 'w' ? r.x : r.x + r.w;
  DOORS.push({ a: r.id, b: d.to, side: d.side, horiz, line, c: (horiz ? r.x : r.z) + d.at, w: d.w, auto: !!d.auto, glass: !!d.glass, conv: !!d.conveyor, stairs: !!d.stairs, ramp: !!d.ramp, main: !!d.main_entrance, gate: !!d.gate }); } }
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
  if (u1 - u0 < 0.02) return; const back = s === 'n' || s === 'w', ext = !nb || nb.outdoor, glass = !!(r.walls_glass?.includes(s) || nb?.walls_glass?.includes(OPP[s]));
  WSEG.push({ horiz: si.horiz, line: si.line, a: u0, b: u1 });
  let h, y0, th = 0.25, off;
  if (ext) { y0 = r.floor_h; h = !nb && back ? WALLS.back_h - r.floor_h : WALLS.front_h; off = si.line - si.out * th / 2; }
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
  if (!nb && back && h > 2.5) for (let k = Math.ceil((u0 + 1.2) / 4.4) * 4.4 - 2.2; k < u1 - 1; k += 4.4) { if (k < u0 + 1) continue; const wx = si.horiz ? k : cx + th / 2 + 0.01, wz = si.horiz ? cz + th / 2 + 0.01 : k;   // 窓（奥の外壁）
    wallMesh(si.horiz ? 1.7 : 0.03, 1.1, si.horiz ? 0.03 : 1.7, 0xffffff, wx, y0 + 1.35, wz, false); wallMesh(si.horiz ? 1.5 : 0.04, 0.9, si.horiz ? 0.04 : 1.5, C.sky, wx, y0 + 1.45, wz, false); } }
for (const r of ROOMS) { if (r.outdoor) continue;
  for (const s of ['n', 's', 'w', 'e']) { const si = sideInfo(r, s); let runs = [], cur = null;
    for (let k = 0; k < si.n; k++) { const m = si.a0 + k + 0.5, nb = si.horiz ? roomAt(m, si.line + si.out * 0.5) : roomAt(si.line + si.out * 0.5, m); const id = nb?.id ?? '';
      if (cur && cur.id === id) cur.u1 = si.a0 + k + 1; else runs.push(cur = { id, nb, u0: si.a0 + k, u1: si.a0 + k + 1 }); }
    for (const rn of runs) { const ds = doorsOn(si, r, rn.nb).filter(d => d.c >= rn.u0 - 1e-6 && d.c <= rn.u1 + 1e-6).sort((a, b) => a.c - b.c); let a = rn.u0;
      for (const d of ds) { wallSeg(r, s, rn.nb, si, a, d.c - d.w / 2); a = d.c + d.w / 2; } wallSeg(r, s, rn.nb, si, a, rn.u1);
      if (!(s === 'n' || s === 'w') || !rn.nb || rn.nb.outdoor) continue;   // 戸口の上の壁（奥側の壁だけ）
      for (const d of ds) { const hh = r.id === 'atr' ? WALLS.back_h : WALLS.partition_h, y0 = Math.min(r.floor_h, rn.nb.floor_h), base = Math.max(r.floor_h, rn.nb.floor_h) + 2.2, cx = si.horiz ? d.c : si.line, cz = si.horiz ? si.line : d.c, glass = r.walls_glass?.includes(s) || rn.nb.walls_glass?.includes(OPP[s]);
        if (!glass && y0 + hh > base) wallMesh(si.horiz ? d.w : 0.25, y0 + hh - base, si.horiz ? 0.25 : d.w, wallC(r), cx, base, cz, false); } } } }
// ドア枠（部屋の色）と、動くドアの板。自動ドアは両開きのガラスで、上に赤い表示灯
const doorLeaves = [];
for (const d of DOORS) { const A = RM[d.a], B = RM[d.b], base = Math.max(A.floor_h, B.floor_h), both = !A.outdoor && !B.outdoor, hi = both || d.auto || d.glass, col = accOf(A), [cx, cz] = d.horiz ? [d.c, d.line] : [d.line, d.c];
  d.x = cx; d.z = cz;
  if (hi) { for (const sg of [-1, 1]) { const [jx, jz] = d.horiz ? [d.c + sg * (d.w / 2 + 0.05), d.line] : [d.line, d.c + sg * (d.w / 2 + 0.05)]; wallMesh(d.horiz ? 0.1 : 0.34, 2.25, d.horiz ? 0.34 : 0.1, col, jx, base, jz, false); }
    wallMesh(d.horiz ? d.w + 0.2 : 0.34, 0.12, d.horiz ? 0.34 : d.w + 0.2, col, cx, base + 2.2, cz, false);
    if (d.auto) { wallMesh(d.horiz ? 0.34 : 0.1, 0.1, d.horiz ? 0.1 : 0.34, 0xe5484d, cx, base + 2.34, cz, false).material = M(0xe5484d, 0.9); } }
  if (d.conv || d.gate) continue; const gl = d.auto || d.glass, n = gl ? 2 : 1, lw = gl ? d.w / 2 - 0.02 : d.w - 0.04;
  for (let i = 0; i < n; i++) { const m = new THREE.Mesh(bxg(d.horiz ? lw : 0.06, 2.0, d.horiz ? 0.06 : lw), gl ? glassMat : M(mix(col, 0xffffff, 0.55))); m.userData.dyn = 1; m.renderOrder = 2; S.add(m);
    doorLeaves.push({ m, d, i, n, lw, base, f: 0 }); } }
function setLeaves(dt) { for (const L of doorLeaves) { const d = L.d; L.f = ease(d.f);   // 開き具合は、ドアの状態（tickDoors）から
  const sg = L.n === 2 ? (L.i ? 1 : -1) : 1, closed = L.n === 2 ? sg * (d.w / 4) : 0, open = L.n === 2 ? sg * (d.w / 4 + d.w / 2 - 0.05) : d.w * 0.92, p = closed + (open - closed) * L.f;
  L.m.position.set(d.horiz ? d.c + p : d.line, L.base + 1.0, d.horiz ? d.line : d.c + p); } }
// ---- 段差と階段（低い側の部屋に作る）----
const RAMPS = [];
for (const d of DOORS) { const A = RM[d.a], B = RM[d.b], diff = Math.abs(A.floor_h - B.floor_h); if (diff < 0.05 || A.outdoor || B.outdoor) continue; const lo = A.floor_h < B.floor_h ? A : B, hi = lo === A ? B : A, Ln = Math.max(1.0, diff * 2.0),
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
const fyAt = (x, z) => { for (const p of RAMPS) if (x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1) { const dd = Math.abs((p.horiz ? z : x) - p.line); return p.hi - (p.hi - p.lo) * Math.min(1, dd / p.Ln); } return fl(x, z); };
// ---- 障害物（衝突）と設備の登録 ----
// 家具は layout.json の furniture（種類・位置・回転）が唯一の元データ。描画の原点・衝突の形・利用位置は、同じ記録から作る（LAB-SPEC-physics.md 2 節）。
// 描画では FX(id)・gF(id) で記録を読む。衝突の形は nav.js が同じ記録と objtypes.json の既定値から作るため、描画の側で衝突を手で書かない。
const FR = Object.fromEntries((LAY.furniture || []).map(r => [r.id, r]));
const FX = id => { const R = FR[id]; if (!R) throw new Error('layout.json の furniture に ' + id + ' が無い'); R.drawn = true; return R; };
const gF = (id, p = S) => { const R = FX(id), g = grp(R.x, fl(R.x, R.z), R.z, p); g.rotation.y = NAV.recordRot(R); return g; };   // 記録の位置・回転に置いた部品のグループ（中は記録からの相対の座標）
const FT = pre => (LAY.furniture || []).filter(r => r.id.startsWith(pre)).map(r => FX(r.id));
const EQP = [];
const eq = (id, name, room, x0, x1, y0, y1, z0, z1, note) => EQP.push({ id, name, zone: room, box: new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1)), note });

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
  box(r.w - 0.3, 0.16, 3.5, 0xe9d5b3, r.x + r.w / 2 + 0.1 - mx, 2.04, 1.85 + 0.05 - mzz, mz, { r: 0.03 }); for (const x of [0.5, 2.4, 4.4, 6.6]) cyl(0.05, 0.05, 2.04, 6, 0xffffff, x - mx, 0, 3.4 - mzz, mz); for (const x of [0.5, 2.4, 4.4, 6.6]) cyl(0.035, 0.035, 0.95, 6, 0xffffff, x - mx, 2.2, 3.45 - mzz, mz); box(r.w - 0.4, 0.06, 0.07, 0xffffff, 3.5 - mx, 3.1, 3.45 - mzz, mz, { cast: false });
  for (let i = 0; i < 3; i++) { shelf(mz, 1.2 + i * 2.2 - mx, 0.55 - mzz, 1.9, 2.0, 4, pal, i, 0); shelf(mz, 1.2 + i * 2.2 - mx, 0.5 - mzz, 1.9, 1.0, 2, pal, i + 1, 0, { fy: 2.2 }); }
  eq('shelf', '本棚（中二階つき）', 'lit', 0.3, 6.9, 0, 3.2, 0.2, 3.6, '文献と資料の保管。奥に中二階がある。');
  const lad = box(0.6, 2.4, 0.06, 0x8a6f3c, 1.0 - mx, 0, 3.75 - mzz, mz, { cast: false }); lad.rotation.x = -0.2;
  const lc = gF('lit.lectern'); box(0.7, 0.08, 0.5, C.side, 0, 0, 0, lc); cyl(0.07, 0.1, 0.9, 8, C.leg, 0, 0.08, 0, lc);   // 閲覧台
  const lt = grp(0, 1.0, 0, lc); lt.rotation.x = -0.5; box(0.8, 0.05, 0.55, C.wood, 0, 0, 0, lt); box(0.32, 0.02, 0.4, 0xf4ead8, -0.17, 0.05, 0, lt, { cast: false }); box(0.32, 0.02, 0.4, 0xf4ead8, 0.17, 0.05, 0, lt, { cast: false }); blob(0, 0, 0, 1.2, 1.0, lc, 0.8);
  eq('stand', '閲覧台', 'lit', 2.0, 3.2, 0, 1.5, 4.4, 5.6, '文献調査の担当が、本を宙に広げてページをめくる。');
  const tb = gF('lit.table'); box(1.5, 0.08, 0.7, C.desk, 0, 0.44, 0, tb, { r: 0.035 }); for (const sx of [-1, 1]) box(0.07, 0.44, 0.6, mix(ac, 0xffffff, 0.35), sx * 0.68, 0, 0, tb); blob(0, 0, 0, 1.9, 1.2, tb, 0.8);
  for (let i = 0; i < 5; i++) box(0.34, 0.03, 0.24, i % 2 ? C.paper : 0xeaf3fb, -0.35 + (i % 3) * 0.08, 0.52 + i * 0.03, 0.02, tb, { cast: false }); box(0.3, 0.05, 0.22, C.yel, 0.35, 0.52, 0, tb, { cast: false }); cup(tb, -0.6, 0.52, 0.2, 0xcfd9f5);
  desk('lit', 'lit.desk');
  { const g = gF('lit.wagon'); box(0.7, 0.5, 0.5, mix(ac, 0xffffff, 0.5), 0, 0, 0, g); for (let i = 0; i < 3; i++) box(0.5, 0.05, 0.35, C.paper, 0, 0.5 + i * 0.05, 0, g, { cast: false }); }   // 本のワゴン
  { const g = gF('lit.boxes'); box(0.38, 0.28, 0.32, 0xcfb08a, 0, 0, 0, g); box(0.38, 0.28, 0.32, 0xd8bc98, 0, 0.28, 0, g); blob(0, 0, 0, 0.7, 0.6, g); } plantR('lit.plant'); rug(3.6, 6.0, 4.6, 3.2, ac); }

// ===== 研究統括室（lead）：大型モニター、所長の机、書類トレイ、研究計画の板。床は 0.8 m の台 =====
const wm = [];
{ const r = RM.lead, fy = r.floor_h, cx = r.x + r.w / 2, ac = acc('lead');
  FX('lead.monitor'); box(4.4, 1.8, 0.1, C.ink, cx, fy + 0.9, 0.38, S, { r: 0.03 }); const wsc = box(4.1, 1.5, 0.02, 0xf5f8fb, cx, fy + 1.05, 0.45, S, { cast: false }); wsc.material = new THREE.MeshLambertMaterial({ color: 0xf5f8fb, emissive: 0xf5f8fb, emissiveIntensity: 0.1 });
  const n = Math.max(1, AGS.length), pitch = 3.6 / n, bw = Math.min(0.44, pitch * 0.62);
  AGS.forEach((a, i) => { const b = box(bw, 1, 0.02, hexOf(a.color), cx - 1.8 + (i + 0.5) * pitch, fy + 0.5, 0.47, S, { cast: false }); b.geometry = bxg(bw, 1, 0.02).translate(0, 0.5, 0); b.position.y = fy + 0.5; b.scale.y = 0.1; b.userData.k = a.id; b.userData.dyn = 1; wm.push(b); });
  for (let i = 0; i < 4; i++) box(3.6, 0.015, 0.02, 0xe3eaf1, cx, fy + 0.6 + i * 0.32, 0.48, S, { cast: false }); box(1.4, 0.1, 0.02, ac, cx - 1.2, fy + 1.75, 0.48, S, { cast: false });
  eq('monitor', '大型モニター', 'lead', cx - 2.2, cx + 2.2, fy + 0.9, fy + 2.7, 0.2, 0.7, '担当ごとの並列の作業数を棒の高さで示す。');
  rug(11.0, 3.0, 6.0, 3.4, ac);
  globalThis.dskA = desk('lead', 'lead.desk', { chair: 0xfbe4d6 });   // 人の席。顔がカメラ側に見える向き
  const tb = gF('lead.plan'); tb.position.y += 0.26; for (const sx of [-0.65, 0.65]) box(0.06, 0.5, 0.06, C.leg, sx, 0, 0, tb);   // 所長が指し棒で指すタスクの板
  box(1.7, 1.15, 0.06, 0xffffff, 0, 0.4, 0, tb, { r: 0.03 }); box(1.7, 0.14, 0.07, ac, 0, 1.41, 0, tb, { cast: false });
  [0xdbe7f5, 0xfbe4d6, 0xe3f3ea, 0xfdf0c9, 0xe8e3f6].forEach((c, i) => { box(1.5, 0.12, 0.02, c, 0, 0.5 + i * 0.17, 0.04, tb, { cast: false }); box(0.3 + (i * 37 % 5) * 0.12, 0.06, 0.025, 0xb9c7d6, -0.5 + (i * 37 % 5) * 0.06, 0.53 + i * 0.17, 0.05, tb, { cast: false }); }); blob(0, 0, 0.25, 2.0, 0.9, tb);
  eq('plan', '研究計画のボード', 'lead', 8.8, 10.4, fy, fy + 1.7, 1.2, 2.8, 'タスクの板。');
  const tr = gF('lead.tray'); box(0.9, 0.5, 0.5, mix(ac, 0xffffff, 0.45), 0, 0, 0, tr); box(0.5, 0.04, 0.34, 0xffffff, 0, 0.5, 0, tr); for (let i = 0; i < 3; i++) box(0.38, 0.03, 0.28, i % 2 ? C.paper : 0xfdebd7, 0, 0.54 + i * 0.035, 0, tr, { cast: false }); eq('tray', '承認待ちの書類トレイ', 'lead', 7.9, 8.9, fy, fy + 0.8, 4.0, 4.6, '判断待ちの書類を置く台。');
  const mt = gF('lead.mtable'), Rm = FR['lead.mtable']; cyl(0.55, 0.55, 0.05, 14, 0xffffff, 0, 0.5, 0, mt); cyl(0.08, 0.28, 0.5, 8, ac, 0, 0, 0, mt); blob(0, 0, 0, 2.6, 2.6, mt, 0.9); cup(mt, 0.2, 0.55, 0.1, C.yel); box(0.3, 0.02, 0.22, C.paper, -0.2, 0.55, -0.1, mt, { cast: false });
  for (const a of Rm.stools.a) cyl(0.17, 0.17, 0.05, 8, mix(ac, 0xffffff, 0.5), Math.sin(a) * Rm.stools.r, 0.46, Math.cos(a) * Rm.stools.r, mt);
  plantR('lead.plant1'); plantR('lead.plant2'); plantR('lead.plant3');
  const clk = cyl(0.42, 0.42, 0.06, 20, 0xffffff, 8.6, fy + 2.0, 0.34, S); clk.rotation.x = Math.PI / 2; globalThis.hH = box(0.04, 0.26, 0.02, C.ink, 8.6, fy + 2.0, 0.4, S, { cast: false }); globalThis.hM = box(0.025, 0.36, 0.02, C.ink, 8.6, fy + 2.0, 0.41, S, { cast: false });
  hH.geometry = bxg(0.04, 0.26, 0.02).translate(0, 0.13, 0); hM.geometry = bxg(0.025, 0.36, 0.02).translate(0, 0.18, 0); hH.position.y = hM.position.y = fy + 2.0; hH.userData.dyn = hM.userData.dyn = 1; }

// ===== 学術審査室（rev）：書類の棚、審査の机、チェックリストの板、比較用のモニター =====
const checklist = { n: 0, ticks: [], rows: [] };
{ const r = RM.rev, ac = acc('rev'), pal = [0x5a7ff0, 0xffffff, 0xcfd9f5, 0xe9f0f7, 0x2a3441];
  ['rev.shelf1', 'rev.shelf2', 'rev.shelf3'].forEach((id, i) => shelfR(id, 4, pal, i)); eq('rshelf', '査読資料の棚', 'rev', 16.5, 21.8, 0, 2.2, 0.2, 0.9, '審査する資料の保管。');
  const bd = gF('rev.check'); for (const sx of [-0.6, 0.6]) box(0.06, 0.4, 0.06, C.leg, sx, 0, 0, bd); box(1.5, 1.05, 0.06, 0xffffff, 0, 0.35, 0, bd, { r: 0.03 }); box(1.5, 0.12, 0.07, 0x5a7ff0, 0, 1.28, 0, bd, { cast: false });
  for (let i = 0; i < 6; i++) { const y = 1.15 - i * 0.13; checklist.rows.push(y); box(0.09, 0.09, 0.012, 0xd5dde6, -0.6, y - 0.05, 0.035, bd, { cast: false }); box(0.5 + (i * 3 % 4) * 0.12, 0.04, 0.012, 0xc9d3de, -0.15 + (i * 3 % 4) * 0.06, y - 0.025, 0.035, bd, { cast: false });
    const t = grp(-0.6, y - 0.01, 0.045, bd); const a = box(0.05, 0.012, 0.012, 0xe5484d, -0.02, 0, 0, t, { cast: false }); a.rotation.z = -0.8; const b = box(0.1, 0.012, 0.012, 0xe5484d, 0.025, 0.012, 0, t, { cast: false }); b.rotation.z = 0.8; t.visible = false; t.traverse(o => o.userData.dyn = 1); checklist.ticks.push(t); }
  blob(0, 0, 0.3, 1.9, 0.9, bd, 0.7); eq('board', 'チェックリストの板', 'rev', 23.0, 24.6, 0, 1.8, 1.0, 1.8, '学術審査の担当が、赤ペンで 1 行ずつ確認して印を付ける。印が増えるのは、実データで作業中のときだけ。');
  desk('rev', 'rev.desk1'); desk('rev', 'rev.desk2');
  const cmp = gF('rev.cmp'); box(3.0, 0.08, 0.8, C.desk, 0, 0.44, 0, cmp, { r: 0.035 }); for (const sx of [-1, 1]) box(0.07, 0.44, 0.7, mix(ac, 0xffffff, 0.35), sx * 1.4, 0, 0, cmp); blob(0, 0, 0, 3.5, 1.4, cmp, 0.8);
  for (let i = 0; i < 3; i++) { box(0.5, 0.34, 0.04, C.ink, -0.9 + i * 0.9, 0.55, -0.15, cmp, { r: 0.015 }); screen(0.44, 0.26, cmp, -0.9 + i * 0.9, 0.72, -0.12); }
  FX('rev.wallboard'); box(1.9, 1.0, 0.05, 0xffffff, 25.2, 1.0, 0.36, S, { r: 0.02 }); box(1.9, 0.1, 0.06, ac, 25.2, 2.0, 0.37, S, { cast: false }); for (let i = 0; i < 4; i++) box(1.3 - i * 0.2, 0.05, 0.02, i % 2 ? 0x5a7ff0 : 0xc9d3de, 25.0, 1.2 + i * 0.2, 0.4, S, { cast: false });
  { const g = gF('rev.bench'); box(1.6, 0.4, 0.5, 0xf6f6f4, 0, 0, 0, g, { r: 0.1 }); box(1.6, 0.12, 0.5, ac, 0, 0.4, 0, g, { r: 0.05 }); }   // 窓際のベンチ
  plantR('rev.plant1'); plantR('rev.plant2'); rug(22.0, 4.2, 6.2, 3.2, ac); }

// ===== データ分析・可視化室（ana）：壁一面のグラフ、分析用の机、仮説の板 =====
const graphBars = [];
{ const r = RM.ana, ac = acc('ana'); FX('ana.graph'); box(0.1, 2.0, 3.6, 0xe6edf4, 0.4, 0.4, 11.8, S); box(0.04, 1.7, 3.3, 0xffffff, 0.48, 0.55, 11.8, S, { cast: false });
  for (let i = 0; i < 7; i++) { const b = box(0.03, 1, 0.26, 0, 0.52, 0.7, 10.3 + i * 0.4, S, { cast: false, mat: M([C.blue, C.cyan, C.yel, C.org][i % 4]) }); b.geometry = bxg(0.03, 1, 0.26).translate(0, 0.5, 0); b.scale.y = 0.3 + (i * 37 % 10) / 14; b.userData.h = b.scale.y; b.position.y = 0.7; b.userData.dyn = 1; graphBars.push(b); }
  box(0.9, 0.1, 3.6, ac, 0.4, 0.4, 11.8, S, { cast: false }); eq('graph', '分析の大型ディスプレイ', 'ana', 0.2, 0.7, 0.4, 2.4, 9.9, 13.7, '分析結果の図を壁一面に出す。');
  for (const id of ['ana.desk1', 'ana.desk2', 'ana.desk3', 'ana.desk4']) desk('ana', id);
  const hb = gF('ana.hyp'); for (const sx of [-0.6, 0.6]) box(0.06, 0.4, 0.06, C.leg, sx, 0, 0, hb); box(1.5, 1.05, 0.06, 0xffffff, 0, 0.35, 0, hb, { r: 0.03 }); box(1.5, 0.12, 0.07, ac, 0, 1.28, 0, hb, { cast: false });
  for (let i = 0; i < 4; i++) box(0.5 + (i * 3 % 4) * 0.2, 0.05, 0.012, i % 2 ? 0xc9d3de : mix(ac, 0xffffff, 0.4), -0.2, 1.0 - i * 0.2, 0.04, hb, { cast: false }); blob(0, 0, 0.3, 1.9, 0.9, hb, 0.7); eq('hyp', '仮説と考察のボード', 'ana', 1.1, 2.7, 0, 1.8, 8.5, 9.1, '仮説と考察を貼る。');
  { const g = gF('ana.printer'); box(0.7, 0.9, 0.5, mix(ac, 0xffffff, 0.5), 0, 0, 0, g); box(0.6, 0.18, 0.4, 0xf4f6f8, 0, 0.9, 0, g); } globalThis.__paper = box(0.34, 0.01, 0.3, C.paper, 6.3, 1.0, 9.25, S, { cast: false }); __paper.visible = false; __paper.userData.dyn = 1;
  plantR('ana.plant1'); plantR('ana.plant2'); rug(3.5, 12.5, 6.0, 5.2, ac); }

// ===== 中央アトリウム（atr）：会議テーブル、共有ホワイトボード、案内図、ベンチ。北と西に成果展示の回廊（中二階）=====
const pile = gF('atr.pile'); let pingpongBall = null;
{ const r = RM.atr, ac = acc('atr'), M2 = LAY.rooms.find(q => q.id === 'atr').mezzanine, gh = M2.h, gd = M2.depth, gm = mix(0xf3d9cf, 0xffffff, 0.2);
  // 回廊（高さ gh の床板。キャラクターを隠すとき半透明にする）
  const bands = [{ x0: r.x, x1: r.x + r.w, z0: r.z, z1: r.z + gd }, { x0: r.x, x1: r.x + gd, z0: r.z + gd, z1: r.z + r.d }];
  for (const b of bands) { const parts = [], w = b.x1 - b.x0, d = b.z1 - b.z0; wallMesh(w, 0.16, d, gm, b.x0 + w / 2, gh - 0.16, b.z0 + d / 2, true, parts); fadeBox(parts, new THREE.Box3(new THREE.Vector3(b.x0, gh - 0.16, b.z0), new THREE.Vector3(b.x1, gh, b.z1)));
    box(w, 0.05, d, 0xffffff, b.x0 + w / 2, gh, b.z0 + d / 2, S, { cast: false, r: 0.02 }).scale.set(0.97, 1, 0.97); }
  for (const R of FT('atr.post')) cyl(0.1, 0.1, gh - 0.16, 8, 0xffffff, R.x, 0, R.z, S);
  const rail = (x0, z0, x1, z1) => { const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 1.3)); for (let i = 0; i <= n; i++) cyl(0.03, 0.03, 0.95, 6, 0xffffff, x0 + (x1 - x0) * i / n, gh, z0 + (z1 - z0) * i / n, S); lineXZ(x0, z0, x1, z1, gh + 0.95, 0xffffff, 0.07); lineXZ(x0, z0, x1, z1, gh + 0.5, mix(ac, 0xcfd6de, 0.5), 0.04); };
  rail(10.2, 8.0, 15.95, 8.0); rail(9.0, 10.4, 9.0, 15.95); const exh = [[C.blue, 0.9], [C.org, 0.6], [C.green, 1.0], [C.yel, 0.7], [C.cyan, 0.8]];   // 展示台と展示物（完了した実験・図・論文）
  exh.forEach(([c, h], i) => { const x = 9.6 + i * 1.3; box(0.8, 0.5, 0.6, 0xffffff, x, gh, 6.9, S, { r: 0.05 }); box(0.5, h * 0.6, 0.4, c, x, gh + 0.5, 6.9, S, { r: 0.04 }); });
  for (let i = 0; i < 3; i++) { box(0.06, 0.9, 1.2, 0xffffff, 7.3, gh + 0.6, 8.9 + i * 2.4, S, { r: 0.02 }); box(0.07, 0.55, 0.9, [C.blue, C.org, C.cyan][i], 7.32, gh + 0.78, 8.9 + i * 2.4, S, { cast: false }); }
  eq('gallery', '成果展示の回廊', 'atr', 7.0, 16.0, gh - 0.2, gh + 1.4, 6.0, 8.0, '完了した実験・図・論文・マイルストーンを展示する（回廊からアトリウムを見下ろせる）。');
  { const g = gF('atr.stairs'), steps = 6; for (let i = 0; i < steps; i++) { const top = gh - i * gh / steps; box(1.2, top, 0.42, 0xfafafa, 0, 0, 8.2 + i * 0.4 - 9.3, g, { r: 0.02 }); box(1.2, 0.03, 0.42, ac, 0, top, 8.2 + i * 0.4 - 9.3, g, { cast: false }); } }   // 回廊への階段（北西の角）
  const wb = gF('atr.wb'); box(2.0, 1.2, 0.06, 0xffffff, 0, 0.55, 0, wb, { r: 0.02 }); box(2.1, 0.06, 0.1, ac, 0, 0.5, 0.02, wb, { cast: false }); for (const sx of [-0.85, 0.85]) box(0.06, 0.6, 0.06, C.leg, sx, 0, 0, wb);
  [[-0.5, 1.4, C.blue, 0.8], [-0.3, 1.2, C.org, 0.6], [0.5, 1.3, C.cyan, 0.5]].forEach(([x, y, c, w]) => box(w, 0.07, 0.01, c, x, y - 0.35, 0.04, wb, { cast: false })); eq('wb', '共有ホワイトボード', 'atr', 7.0, 8.0, 0, 1.8, 13.5, 15.7, '会議と受け渡しの共有ボード。');
  const mp = gF('atr.map'); for (const sx of [-0.4, 0.4]) box(0.06, 0.9, 0.06, C.leg, sx, 0, 0, mp); box(1.2, 0.9, 0.06, 0xffffff, 0, 0.9, 0, mp, { r: 0.03 }); box(1.2, 0.1, 0.07, ac, 0, 1.8, 0, mp, { cast: false }); for (let i = 0; i < 5; i++) box(0.3, 0.2, 0.02, [C.blue, C.org, C.cyan, C.yel, C.green][i], -0.4 + (i % 3) * 0.4, 1.3 + Math.floor(i / 3) * 0.3, 0.04, mp, { cast: false }); eq('map', '館内の案内図', 'atr', 9.7, 11.1, 0.9, 2.0, 15.0, 15.4, '部屋の配置を示す案内図。');
  for (const R of FT('atr.bench')) { const g = gF(R.id); box(0.5, 0.35, 0.5, 0xffffff, 0, 0, 0, g, { r: 0.08 }); box(0.5, 0.1, 0.5, ac, 0, 0.35, 0, g, { r: 0.04 }); }   // ベンチ
  for (const R of FT('atr.wait-')) {
    const g = gF(R.id), color = R.place === 'approval_wait' ? C.yel : C.cyan;
    box(0.5, 0.35, 0.5, 0xffffff, 0, 0, 0, g, { r: 0.08 });
    box(0.5, 0.1, 0.5, color, 0, 0.35, 0, g, { r: 0.04 });
  }
  plantR('atr.plant1'); plantR('atr.plant2');
  box(1.5, 0.35, 1.1, mix(ac, 0xcfd6de, 0.5), 0, 0, 0, pile); blob(0, 0, 0, 2.0, 1.6, pile, 0.9); eq('pile', '成果物の山', 'atr', 8.1, 9.7, 0, 1.6, 13.8, 15.0, '完了した成果物が 1 件ずつ積み上がる。');
  rug(12.0, 11.6, 6.0, 3.8, ac); }

// ===== 研究開発室（dev）：開発用 PC、共用の机（サブエージェント 6 席）、コードの棚、部品の棚、集計の板 =====
const sheet = { cells: [], n: 0 }, SUB = { id: 'sub', name: 'サブエージェント作業台', x: 20.6, z: 13.5, w: 6.6, d: 1.8, c: C.cyan, seats: [], stands: [] };
{ const r = RM.dev, ac = acc('dev'), pal = [C.blue, C.yel, C.org, C.cyan, 0xe9f0f7];
  shelfR('dev.shelf1', 5, pal, 3); shelfR('dev.shelf2', 5, pal, 1); eq('code', 'コードの棚', 'dev', 16.4, 21.9, 0, 2.4, 8.3, 9.0, 'コードと資料の棚。');
  const sb = gF('dev.sheet'); for (const sx of [-0.5, 0.5]) box(0.06, 0.1, 0.06, C.leg, sx, 0, 0, sb); box(1.3, 0.95, 0.06, 0xffffff, 0, 0.05, 0, sb, { r: 0.03 }); box(1.3, 0.13, 0.07, ac, 0, 0.9, 0, sb, { cast: false });
  for (let i = 0; i <= 4; i++) box(1.2, 0.012, 0.01, 0xaebbc9, 0, 0.12 + i * 0.16, 0.035, sb, { cast: false }); for (let j = 0; j <= 3; j++) box(0.012, 0.64, 0.01, 0xaebbc9, -0.6 + j * 0.4, 0.12, 0.035, sb, { cast: false });
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const c = box(0.3, 0.1, 0.012, [C.green, C.cyan, C.yel][(i + j) % 3], -0.4 + j * 0.4, 0.15 + i * 0.16, 0.045, sb, { cast: false }); c.userData.dyn = 1; c.visible = false; sheet.cells.push(c); } blob(0, 0, 0.3, 1.8, 0.9, sb); eq('sheetbd', '表計算の板', 'dev', 23.5, 25.1, 0, 1.2, 8.6, 9.2, '集計の担当が、箱を運んでは印を付ける。');
  const clk = cyl(0.36, 0.36, 0.06, 20, 0xffffff, 19.0, 2.0, 8.4, S); clk.rotation.x = Math.PI / 2;
  desk('dev', 'dev.desk1'); desk('dev', 'dev.desk2');
  for (const R of FT('dev.sub')) desk(SUB, R.id, { cup: C.cyan }); eq('bench', 'サブエージェント作業台', 'sub', 17.3, 23.7, 0, 1.2, 12.9, 14.2, '実行中のサブエージェントが 1 件 1 席で座る（6 席）。');
  const bn = gF('dev.bench'); box(0.8, 0.08, 1.9, C.desk, 0, 0.44, 0, bn, { r: 0.035 }); for (const sz of [-0.8, 0.8]) box(0.7, 0.44, 0.07, mix(ac, 0xffffff, 0.35), 0, 0, sz, bn); blob(0, 0, 0, 1.5, 2.5, bn, 0.8);
  { const lp = grp(-0.05, 0.52, 0, bn); lp.rotation.y = -Math.PI / 2; box(0.4, 0.02, 0.3, 0xd5dde6, 0, 0, 0, lp); const lid = grp(0, 0.02, -0.14, lp); lid.rotation.x = -0.3; box(0.4, 0.26, 0.02, C.ink, 0, 0, 0, lid, { cast: false }); globalThis.benchScr = { o: screen(0.34, 0.2, lid, 0, 0.14, 0.013) }; }
  for (let i = 0; i < 2; i++) box(0.3, 0.2, 0.3, [0xcfb08a, 0xd8bc98][i], 0, 0.52, 0.5 + i * 0.35, bn);
  const ps = gF('dev.parts'); box(0.5, 2.1, 1.7, 0xf3efe6, 0, 0, 0, ps); for (let q = 0; q < 4; q++) for (let b = 0; b < 3; b++) box(0.3, 0.32, 0.42, [C.blue, C.yel, C.org, C.cyan][(q + b) % 4], 0.14, 0.12 + q * 0.5, -0.55 + b * 0.55, ps, { cast: false }); blob(0.4, 0, 0, 1.0, 2.0, ps); eq('parts', '部品の棚', 'dev', 24.9, 26.0, 0, 2.1, 13.7, 15.5, '実装の担当が、コードの箱（</> の印）を運んで収める。');
  const tl = gF('dev.tools'); box(0.45, 1.6, 1.5, mix(ac, 0xffffff, 0.5), 0, 0, 0, tl, { r: 0.05 }); for (let q = 0; q < 3; q++) box(0.4, 0.06, 1.3, 0xffffff, 0.04, 0.35 + q * 0.45, 0, tl, { cast: false });   // 工具の棚
  const wbd = gF('dev.wb'); box(1.9, 1.15, 0.06, 0xffffff, 0, 0.6, 0, wbd, { r: 0.02 }); box(1.9, 0.1, 0.07, ac, 0, 1.7, 0, wbd, { cast: false }); for (let i = 0; i < 3; i++) box(1.2 - i * 0.3, 0.05, 0.012, [C.blue, C.org, C.cyan][i], -0.2, 1.3 - i * 0.25, 0.04, wbd, { cast: false });
  plantR('dev.plant1'); plantR('dev.plant2'); rug(21.2, 11.4, 7.0, 3.4, ac);
  { const g = gF('dev.boxes'); for (let i = 0; i < 3; i++) box(0.5, 0.4, 0.4, [0xcfb08a, 0xd8bc98, 0xc9a97d][i], -0.5 + i * 0.5, 0, 0.05 - (i === 1 ? 0.1 : 0), g, { r: 0.04 }); }
}

// ===== 計算機室（srv）：背の高いラック、冷却装置、電源、床の太い配線。床は 0.3 m の二重床、照明は暗め =====
{ const r = RM.srv, fy = r.floor_h, ac = acc('srv');
  for (const R of FT('srv.rack')) rack(R.id); eq('rack', 'サーバーラック', 'srv', 0.4, 6.8, fy, fy + 2.6, 16.6, 22.0, '実験の実行。作業中は LED とファンが速くなる。');
  const cu = gF('srv.cooler'); box(1.0, 2.5, 1.3, 0xe9eef3, 0, 0, 0, cu, { r: 0.1 }); box(0.9, 0.2, 0.02, ac, 0, 2.0, 0.66, cu, { cast: false }); for (let i = 0; i < 5; i++) box(0.8, 0.04, 0.02, 0xaebbc9, 0, 0.4 + i * 0.25, 0.66, cu, { cast: false }); const cf = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.03, 3), M(C.cyan)); cf.position.set(0, 2.55, 0); cf.userData.dyn = 1; cu.add(cf); fans.push(cf); blob(0, 0, 0.7, 1.4, 1.4, cu); eq('cooler', '冷却装置', 'srv', 0.4, 1.4, fy, fy + 2.6, 18.5, 19.9, '負荷に応じて回る冷却装置。');
  const pw = gF('srv.power'); box(0.5, 1.8, 0.9, mix(ac, 0xffffff, 0.35), 0, 0, 0, pw, { r: 0.05 }); box(0.12, 0.12, 0.02, 0xe5484d, 0, 1.4, 0.46, pw, { cast: false }).material = M(0xe5484d, 0.8);
  const cb = [C.cyan, C.yel, C.org, C.blue, 0x2a3441]; for (let i = 0; i < 5; i++) { const zz = 18.0 + i * 0.35; lineXZ(1.0 + i * 1.3, 17.9, 1.0 + i * 1.3, zz, fy + 0.02, 0x2a3441, 0.14); lineXZ(1.0 + i * 1.3, zz, 1.5, zz, fy + 0.02, 0x2a3441, 0.14); } box(0.14, 0.1, 0.14, 0xe5484d, 1.5, fy, 19.0, S).material = M(0xe5484d, 0.7);
  for (let i = 0; i < 4; i++) lineXZ(4.9 + i * 0.4, 20.8, 6.5, 19.9 + i * 0.1, fy + 0.02, cb[i], 0.12);
  const mg = gF('srv.monitor'); box(0.9, 0.1, 0.5, C.side, 0, 0.4, 0, mg); box(0.1, 0.4, 0.1, C.leg, 0, 0, 0, mg); screen(0.8, 0.5, mg, 0, 0.78, 0); box(0.9, 0.5, 0.04, C.ink, 0, 0.5, -0.03, mg, { cast: false }); plantR('srv.plant'); }

// ===== VLM 読み取り実験室（vlm）：評価対象の席だけを置く個別ブース。研究員の席・正解・採点の設備は置かない =====
{ const r = RM.vlm, ac = acc('vlm');
  for (const R of FT('vlm.booth')) { const g = gF(R.id); box(1.2, 0.08, 0.6, 0xffffff, 0, 0.5, 0, g, { r: 0.035 }); box(0.07, 0.5, 0.5, mix(ac, 0xffffff, 0.3), -0.52, 0, 0, g); box(0.07, 0.5, 0.5, mix(ac, 0xffffff, 0.3), 0.52, 0, 0, g); box(0.06, 1.2, 0.5, mix(ac, 0xffffff, 0.55), -0.65, 0, 0, g); box(0.06, 1.2, 0.5, mix(ac, 0xffffff, 0.55), 0.65, 0, 0, g);
    box(0.7, 0.45, 0.04, C.ink, 0, 0.62, -0.15, g, { r: 0.015 }); screen(0.62, 0.38, g, 0, 0.84, -0.12); const lm = box(0.08, 0.08, 0.08, 0xe5484d, 0.3, 1.2, 0, g, { cast: false }); lm.material = M(0x6a2a2e); cyl(0.2, 0.2, 0.05, 8, mix(ac, 0xffffff, 0.5), 0, 0.2, 0.6, g); }
  eq('booth', '実験ブース（評価対象の席）', 'vlm', 7.4, 11.9, 0, 1.3, 20.9, 21.9, '評価対象の VLM の席。正解・採点の設備は置かない。');
  const rc = gF('vlm.rcv'); box(1.0, 1.6, 0.6, 0xf6f6f4, 0, 0, 0, rc, { r: 0.06 }); box(0.8, 0.1, 0.02, ac, 0, 1.2, 0.31, rc, { cast: false }); for (let i = 0; i < 3; i++) box(0.07, 0.07, 0.02, [C.cyan, C.yel, C.green][i], -0.25 + i * 0.25, 0.8, 0.31, rc, { cast: false });
  const sm = gF('vlm.sm'); box(0.8, 0.5, 0.7, 0xf6f6f4, 0, 0, 0, sm, { r: 0.06 }); box(0.9, 0.7, 0.05, 0xffffff, 0, 0.9, 0, sm, { r: 0.02 }); box(0.8, 0.6, 0.02, mix(ac, 0xffffff, 0.5), 0, 0.95, 0.04, sm, { cast: false }); plantR('vlm.plant'); }

// ===== エントランスホール（hall）：誘導ライン、案内の板 =====
{ const r = RM.hall, ac = acc('hall'); lineXZ(14, 21.6, 14, 16.6, 0.0, 0x8fa4bb, 0.16); lineXZ(14, 21.6, 14, 16.6, 0.0, 0xf2c230, 0.05).position.x += 0.18;
  const sg = gF('hall.sign'); box(0.06, 1.0, 0.06, C.leg, 0, 0, 0, sg); box(0.7, 0.5, 0.05, 0xffffff, 0, 1.0, 0, sg, { r: 0.02 }); box(0.7, 0.1, 0.06, acc('qa'), 0, 1.5, 0, sg, { cast: false });
  plantR('hall.plant'); }

// ===== 品質保証室（qa）：検査台、スキャナー、コンベア、レビュー待ち・監査済みの棚、警告灯 =====
const conv = { items: [], z0: 15.4, z1: 19.0, x: 21 };   // 箱が流れる範囲。送り台の記録（qa.conv）の北の端 z 15.2 に合わせた
{ const r = RM.qa, ac = acc('qa');
  for (let i = 0; i < 9; i++) box(0.5, 0.01, 0.6, 0, 21 + (i % 2 ? 1.05 : -1.05), 0, 16.4 + i * 0.3, S, { cast: false, mat: M(i % 2 ? 0x2a3441 : C.yel) });   // 黄黒の安全線（ベルトの両脇）
  for (let i = 0; i < 9; i++) { box(0.14, 0.01, 0.3, 0, 21 + (i % 2 ? 1.05 : -1.05), 0, 16.4 + i * 0.3, S, { cast: false, mat: M(C.yel) }); }
  const cvg = gF('qa.conv'), CL = FR['qa.conv'].d; box(0.7, 0.3, CL, 0xaab3c0, 0, 0.12, 0, cvg); box(0.5, 0.05, CL - 0.2, 0x3a4350, 0, 0.42, 0, cvg, { cast: false }); for (let z = -CL / 2 + 0.25; z <= CL / 2 - 0.24; z += 0.55) box(0.46, 0.03, 0.04, 0x566070, 0, 0.46, z, cvg, { cast: false }); blob(0, 0, 0, 1.4, CL + 0.5, cvg, 0.8);
  for (let i = 0; i < 3; i++) { const g = codeBox(S, 0.8); g.visible = true; g.position.set(21, 0.62, conv.z0 + 0.8 + i * 1.5); g.traverse(o => o.userData.dyn = 1); conv.items.push(g); }
  eq('conv', '送り台（コンベヤ）', 'qa', 20.5, 21.5, 0, 0.9, 14.4, 19.3, '品質保証の担当が検査するコードの箱が流れる。動くのは、実データで作業中のときだけ。');
  const tb = gF('qa.inspect'); box(2.0, 0.08, 0.85, 0xffffff, 0, 0.44, 0, tb, { r: 0.035 }); for (const sx of [-0.9, 0.9]) box(0.07, 0.44, 0.7, mix(ac, 0xffffff, 0.3), sx, 0, 0, tb); blob(0, 0, 0.1, 2.5, 1.5, tb, 0.8);
  const sj = codeBox(tb, 1.0); sj.visible = true; sj.position.set(-0.6, 0.67, -0.1); box(0.5, 0.02, 0.35, 0xffffff, 0.45, 0.53, 0.1, tb, { cast: false }); box(0.3, 0.02, 0.22, 0xcfb4ff, 0.5, 0.55, 0.12, tb, { cast: false });
  box(0.05, 0.9, 0.05, 0x6f7a8a, 0.9, 0.53, -0.3, tb); box(0.5, 0.08, 0.3, ac, 0.9, 1.4, -0.3, tb); eq('inspect', '検査台とスキャナー', 'qa', 21.8, 24.0, 0, 1.6, 19.2, 20.2, '検査と監査。');
  for (const [id, c] of [['qa.shelf1', ac], ['qa.shelf2', C.green]]) { const g = gF(id); box(0.5, 1.6, 1.8, 0xf6f6f4, 0, 0, 0, g, { r: 0.05 }); for (let q = 0; q < 3; q++) for (let b = 0; b < 3; b++) box(0.3, 0.3, 0.42, q === 1 ? c : 0xe9f0f7, 0.14, 0.12 + q * 0.5, -0.55 + b * 0.55, g, { cast: false }); }
  eq('qshelf', 'レビュー待ち・監査済みの棚', 'qa', 24.9, 26.0, 0, 1.6, 16.6, 21.8, '左がレビュー待ち、右が監査済み。');
  const wl = gF('qa.warn'); cyl(0.04, 0.04, 1.2, 6, 0x6f7a8a, 0, 0, 0, wl); box(0.3, 0.3, 0.3, 0xe5484d, 0, 1.2, 0, wl, { r: 0.1 }).material = M(0xe5484d, 0.5);
  plantR('qa.plant1'); plantR('qa.plant2'); rug(18.9, 18.6, 2.8, 2.8, ac); }

// ===== 受付・ロビー（lob）：受付のカウンター（dot の PC・椅子・電話・呼び鈴）、ロゴの壁、案内モニター、入館ゲート、待合 =====
const GATE = { lanes: [] }, RCP = {};   // GATE：入館ゲートの通路（layout.json の lob.security）。RCP：受付の部品（画面・モニター・Muse の席）
const gateGlass = new THREE.MeshLambertMaterial({ color: 0xcfeefb, transparent: true, opacity: 0.5, depthWrite: false, emissive: 0xbfe6f4, emissiveIntensity: 0.25 });
{ const r = RM.lob, ac = acc('lob'), SEC = r.security || {}, gz0 = SEC.z0 ?? 22.4, gz1 = SEC.z1 ?? 23.6, gzc = (gz0 + gz1) / 2;
  FX('lob.logo'); box(2.6, 2.0, 0.06, 0xffffff, 9.6, 0.8, 23.36, S, { r: 0.02 }); const lg = cyl(0.6, 0.6, 0.05, 20, ac, 8.9, 1.5, 23.42, S); lg.rotation.x = Math.PI / 2; cyl(0.38, 0.38, 0.06, 20, 0xffffff, 8.9, 1.5, 23.43, S).rotation.x = Math.PI / 2; for (let i = 0; i < 3; i++) box(0.9 - i * 0.2, 0.12, 0.04, i === 1 ? C.org : ac, 10.1 + i * 0.1, 1.9 - i * 0.3, 23.45, S, { cast: false });
  eq('logo', '研究所のロゴ', 'lob', 7.5, 10.9, 0.8, 2.8, 23.2, 23.7, '研究所のロゴ。手前が受付のカウンター。');
  // 受付のカウンター：客の側は高い天板（0.9 m）、内側は dot の低い作業机。正面に部門色の帯
  const cg = gF('lob.counter'); box(2.6, 0.9, 0.5, 0xffffff, 0, 0, 0.17, cg, { r: 0.05 }); box(2.72, 0.05, 0.6, C.wood, 0, 0.9, 0.19, cg, { r: 0.02 }); box(2.62, 0.12, 0.02, ac, 0, 0.5, 0.43, cg, { cast: false });
  box(2.6, 0.66, 0.36, mix(ac, 0xffffff, 0.55), 0, 0, -0.25, cg, { r: 0.03 }); box(2.6, 0.04, 0.38, C.desk, 0, 0.66, -0.25, cg, { cast: false }); blob(0, 0, 0, 3.2, 1.4, cg, 0.8);
  const pc = grp(-0.8, 0.7, -0.27, cg); pc.rotation.y = 2.0; box(0.06, 0.1, 0.05, C.leg, 0, 0, 0, pc); box(0.46, 0.3, 0.035, C.ink, 0, 0.08, 0, pc, { r: 0.015 }); RCP.scr = screen(0.4, 0.24, pc, 0, 0.23, 0.02);   // dot 専用の PC
  box(0.3, 0.015, 0.1, 0xffffff, -0.5, 0.7, -0.15, cg, { cast: false });
  for (let i = 0; i < 3; i++) box(0.3, 0.02, 0.22, i % 2 ? 0xeaf3fb : C.paper, 0.2, 0.7 + i * 0.022, -0.25, cg, { cast: false });   // 書類
  box(0.16, 0.06, 0.1, C.blue, -0.15, 0.7, -0.32, cg, { cast: false });   // 入館証の箱
  box(0.2, 0.05, 0.16, 0x39435a, 0.8, 0.7, -0.25, cg); box(0.2, 0.05, 0.06, 0x2a3441, 0.8, 0.75, -0.3, cg, { cast: false });   // 受付の電話
  cyl(0.07, 0.08, 0.025, 10, 0x8a6f3c, 0.95, 0.95, 0.25, cg); { const bl = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2), M(0xd8b24a)); bl.position.set(0.95, 0.975, 0.25); bl.castShadow = true; cg.add(bl); }   // 呼び鈴
  { const g = gF('lob.dotchair'); cyl(0.05, 0.08, 0.14, 8, C.leg, 0, 0, 0, g); cyl(0.26, 0.26, 0.08, 14, mix(ac, 0xffffff, 0.4), 0, 0.14, 0, g); }   // dot 専用の椅子（浮いた雲が上にとどまるクッション）
  eq('rcpt', '受付のカウンター', 'lob', 8.3, 10.9, 0, 1.0, 23.85, 24.7, '受付担当 dot（演出専用）の PC・椅子・電話。入館する研究員は、ここで挨拶してから入館ゲートへ進む。');
  eq('bell', '受付の呼び鈴', 'lob', 10.35, 10.75, 0.9, 1.15, 24.33, 24.73, 'タップすると鳴る（効果音が ON のとき）。dot が気づいて手を振る。演出だけで、記録はしない。');
  // 館内の案内モニター（canvas に描いた文字。1 秒ごとに描き直す）
  const mg = gF('lob.mon'); box(0.08, 1.05, 0.08, C.leg, 0, 0, 0, mg); box(0.5, 0.05, 0.3, C.leg, 0, 0, 0, mg); box(1.12, 0.72, 0.06, C.ink, 0, 1.05, 0, mg, { r: 0.02 });
  const mc = document.createElement('canvas'); mc.width = 512; mc.height = 320; RCP.mctx = mc.getContext('2d'); RCP.mtex = new THREE.CanvasTexture(mc); RCP.mtex.colorSpace = THREE.SRGBColorSpace;
  const mm = new THREE.Mesh(new THREE.PlaneGeometry(1.04, 0.65), new THREE.MeshBasicMaterial({ map: RCP.mtex })); mm.position.set(0, 1.41, 0.035); mm.userData.dyn = 1; mg.add(mm);
  eq('infomon', '館内の案内モニター', 'lob', 11.19, 12.31, 1.0, 1.8, 23.3, 23.5, '在館人数・稼働中の研究員数・最近の入退館・部門案内・現在の時刻。');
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
  // 待合のソファ（東の壁沿い）。Muse（飾り）が座る
  { const g = gF('lob.sofa'); box(0.7, 0.4, 1.6, 0xffffff, 0, 0, 0, g, { r: 0.12 }); box(0.2, 0.45, 1.6, ac, 0.25, 0.35, 0, g, { r: 0.08 }); }
  for (const id of ['lob.sofa_b']) {   // lob.sofa_a と lob.wait_table は入口の通路を塞いだため外した（2026-12-07）
  const g = gF(id); box(1.8, 0.4, 0.8, 0xffffff, 0, 0, 0, g, { r: 0.12 }); box(1.8, 0.45, 0.2, ac, 0, 0.35, -0.3, g, { r: 0.08 }); }
  { const u = NW.uses['lobby_sofa#0']; RCP.museSeat = { x: u.x, z: u.z, y: 0, rot: u.rot, used: null, home: null, zone: 'lob', screens: [], use: u }; }
  plantR('lob.plant2'); rug(11.3, 25.6, 6.4, 2.6, ac); }

// ===== カフェテリア・購買（cafe）、仮眠・充電室（nap）=====
// 料理カウンター・配膳・食器返却・軽食コーナー・購買（棚・24 時間無人購買・セルフレジ）・食事席を 1 室にまとめる（2026-12-07）。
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
{ const r = RM.cafe, ac = acc('cafe');
  { const R = FR['cafe.meal_counter'], g = barR('cafe.meal_counter');   // 料理カウンター：3 つの口（定食・麺・カレー）と日替わりの札
    for (let i = 0; i < 3; i++) { const x = (i - 1) * 0.85; cyl(0.21, 0.21, 0.12, 12, [C.yel, C.org, 0xd1495b][i], x, 0.9, 0.02, g); cyl(0.19, 0.19, 0.03, 12, 0xffffff, x, 1.02, 0.02, g, { cast: false }); }
    box(R.w - 0.3, 0.34, 0.04, 0xffffff, 0, 1.5, -0.22, g, { cast: false }); box(R.w - 0.6, 0.2, 0.012, C.cyan, 0, 1.56, -0.19, g, { cast: false });
    eqF('cafe.meal_counter', '料理カウンター（定食・麺・カレー）', 'cafe', '日替わりの札が出る。配膳の列に並んで受け取る。', 1.9); }
  for (const id of ['cafe.serve', 'cafe.return']) {
    const rec = FR[id], g = gF(id), serving = id === 'cafe.serve';
    box(rec.w, 0.72, rec.d, 0xffffff, 0, 0, 0, g, { r: 0.04 });
    box(rec.w, 0.045, rec.d, serving ? C.green : C.cyan, 0, 0.72, 0, g, { r: 0.02 });
    for (let i = 0; i < 3; i++) box(rec.w * 0.7, 0.025, rec.d * 0.55, serving ? C.cyan : C.side, 0, 0.77 + i * 0.027, 0.06, g, { r: 0.015 });
    if (serving) P(g, new THREE.SphereGeometry(0.09, 8, 6), C.yel, 0, 0.86, -0.12, { s: [1, 0.5, 1] });
    else for (let i = 0; i < 3; i++) cyl(0.12, 0.12, 0.02, 12, 0xffffff, 0, 0.77 + i * 0.025, -0.15, g);
    eq(serving ? 'serve' : 'tray_return', serving ? '配膳・トレー受け取り' : '食器返却口', 'cafe', rec.x - rec.w / 2, rec.x + rec.w / 2, 0, 0.95, rec.z - rec.d / 2, rec.z + rec.d / 2,
      serving ? '列に並んでトレーを受け取り、予約した食事席へ向かう。' : '食事の後にトレーと食器を返す。出口の脇にある。');
  }
  for (const u of Object.values(NW.uses).filter(u => u.place === 'serve_counter')) box(0.45, 0.007, 0.035, mix(C.green, 0xffffff, 0.4), u.x, 0.015, u.z + 0.28, S, { cast: false });
  { const R = FR['cafe.snack'], g = barR('cafe.snack', 0.9);   // 軽食コーナー：パンのトレー
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) box(0.3, 0.05, 0.14, [C.wood, 0xd9b382][j], -0.26 + i * 0.52, 0.85, -0.1 + j * 0.2, g, { cast: false, r: 0.02 });
    for (let i = 0; i < 2; i++) { const bx = -0.26 + i * 0.52; P(g, new THREE.SphereGeometry(0.07, 8, 6), 0xe3b579, bx, 0.92, -0.1, { s: [1.3, 0.7, 1] }); P(g, new THREE.SphereGeometry(0.06, 8, 6), 0xe8c48c, bx, 0.91, 0.1, { s: [1.5, 0.6, 1] }); }
    box(0.5, 0.16, 0.012, 0xffffff, 0, 1.2, -R.d / 2, g, { cast: false });
    eqF('cafe.snack', '軽食コーナー（パンと軽食）', 'cafe', 'パンと軽食を売る。深夜の軽食はここで受け取る。', 1.3); }
  shelfR('cafe.shop_shelf', 3, [C.yel, C.cyan, C.org, 0x9cc96b, 0xffffff], 2);   // 購買の棚：お菓子・飲料・文房具・研究用品
  eqF('cafe.shop_shelf', '購買の棚（お菓子・飲料・文房具・研究用品）', 'cafe', '研究所の購買。カフェテリアと同じ部屋にあり、買い物だけでも使える。', 1.7);
  { const R = FR['cafe.shop_24h'], g = gF('cafe.shop_24h');   // 24 時間無人購買：ガラス面の自動販売機型
    box(R.w, 1.8, R.d, 0xffffff, 0, 0, 0, g, { r: 0.05 }); box(R.w - 0.12, 1.05, 0.03, 0xcfe9f5, 0, 0.45, R.d / 2 + 0.01, g, { cast: false });
    for (let i = 0; i < 3; i++) box(R.w - 0.22, 0.06, 0.02, [C.yel, C.cyan, C.org][i], 0, 0.6 + i * 0.3, R.d / 2 + 0.03, g, { cast: false });
    box(0.34, 0.16, 0.02, C.ink, 0, 1.58, R.d / 2 + 0.02, g, { cast: false }); box(0.26, 0.09, 0.012, C.yel, 0, 1.6, R.d / 2 + 0.03, g, { cast: false });
    eqF('cafe.shop_24h', '24 時間無人購買', 'cafe', 'カフェテリアの営業時間外でも使える。深夜に働く担当が買う。', 1.8); }
  { const g = barR('cafe.checkout', 0.9), p = grp(0, 0.9, 0, g); p.rotation.y = -0.4;   // セルフレジ：画面と緑のランプ
    box(0.34, 0.26, 0.03, C.ink, 0, 0.2, 0, p, { r: 0.015 }); screen(0.3, 0.2, p, 0, 0.2, 0.02); cyl(0.045, 0.045, 0.05, 8, C.green, 0, 0.44, 0, p);
    eqF('cafe.checkout', 'セルフレジ', 'cafe', '購買の支払い。食事の列とは別の動線にしてある。', 1.3); }
  barR('cafe.window_bar', 1.0); stoolsAt('cafe_window', mix(ac, 0xffffff, 0.4));   // 窓際のおひとり様席（2 席）
  eqF('cafe.window_bar', '窓際のおひとり様席', 'cafe', 'テラスのガラス戸の脇。1 人で食べる席。');
  barR('cafe.counter', 1.0); stoolsAt('cafe_counter_seat', mix(ac, 0xffffff, 0.4));   // カウンター席（3 席）
  eqF('cafe.counter', 'カウンター席', 'cafe', '南の壁沿いの 3 席。隣り合って食べる。');
  for (const R of FT('cafe.table')) { const g = gF(R.id); cyl(0.5, 0.5, 0.05, 14, 0xffffff, 0, 0.5, 0, g); cyl(0.06, 0.2, 0.5, 8, ac, 0, 0, 0, g); blob(0, 0, 0, 2.4, 2.4, g, 0.9); cup(g, 0.15, 0.55, 0.1, C.yel);
    for (const a of R.stools.a) cyl(0.17, 0.17, 0.05, 8, mix(ac, 0xffffff, 0.5), Math.sin(a) * R.stools.r, 0.44, Math.cos(a) * R.stools.r, g); }
  plantR('cafe.plant'); rug(19.3, 26.4, 5.4, 2.4, ac); }
const STAT = Object.values(POOL).filter(p => p.p.shared_by?.length > 1).sort((a, b) => b.p.shared_by.length - a.p.shared_by.length)[0] || null, stn = { segs: [], lamp: null, y: 2.1 };
{ const r = RM.nap, ac = acc('nap'), fy = 0, sx = FR['nap.charger'].x, sz = FR['nap.charger'].z;
  { const g = gF('nap.charger'); box(0.9, 0.1, 0.7, C.side, 0, 0, 0, g); box(0.42, 1.4, 0.34, 0xe9eef3, 0, 0.1, 0, g); box(0.3, 1.05, 0.02, C.ink, 0, 0.25, 0.175, g);
    for (let i = 0; i < 5; i++) { const sg = box(0.2, 0.11, 0.02, 0xc9d3de, 0, 0.32 + i * 0.17, 0.19, g, { cast: false }); sg.material = new THREE.MeshLambertMaterial({ color: 0xc9d3de, flatShading: true }); sg.userData.dyn = 1; stn.segs.push(sg); }
    const lamp = new THREE.Mesh(new THREE.IcosahedronGeometry(0.13, 1), new THREE.MeshLambertMaterial({ color: 0x9aa5b1, emissive: 0x9aa5b1, emissiveIntensity: 0, flatShading: true })); lamp.position.set(0, 1.64, 0); lamp.userData.dyn = 1; g.add(lamp); stn.lamp = lamp;
    const b1 = box(0.05, 0.16, 0.012, 0xf2c230, 0.02, 1.3, 0.175, g, { cast: false }), b2 = box(0.05, 0.14, 0.012, 0xf2c230, -0.02, 1.18, 0.175, g, { cast: false }); b1.rotation.z = -0.4; b2.rotation.z = -0.4;
    box(0.06, 0.04, 0.8, 0x6f7a8a, 0.3, 0.1, 0.5, g, { cast: false }); blob(0, 0, 0.3, 1.3, 1.1, g); stn.pos = new THREE.Vector3(sx, fy + 1.9, sz); if (!STAT) g.userData.publicLabel = '清掃ロボ充電所'; }
  plantR('nap.plant'); rug(24.5, 25.4, 2.2, 3.4, ac); }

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
  lineXZ(w.x + w.w - 0.4, w.z + w.d / 2, w.x + 0.8, w.z + w.d / 2, 0.0, mix(ac, 0xffffff, 0.3), 0.12);   // 床の誘導ライン（テラスの入口から西へ）
  eq('wel', '福利厚生の廊下', 'wel', w.x, w.x + w.w, 0, 2.6, w.z, w.z + w.d, 'カフェテリアからテラスを通って入る研究員の側の廊下。4 つの共用娯楽施設が南側に並ぶ。受付・前庭からは入れない。'); }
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
{ const r = RM.game, ac = acc('game');   // ゲームラウンジ：大型テレビとソファ（対戦ゲーム）、アーケードゲーム機
  for (const R of FT('game.arcade')) { const g = gF(R.id); box(0.7, 1.7, 0.6, 0x39435a, 0, 0, 0, g, { r: 0.06 }); box(0.55, 0.4, 0.04, C.cyan, 0, 1.15, 0.3, g, { cast: false }).material = M(C.cyan, 0.6); box(0.5, 0.1, 0.3, C.org, 0, 0.8, 0.3, g, { cast: false }); }   // アーケードゲーム機
  { const g = gF('game.tv'), w = FR['game.tv'].w; box(w, 1.1, 0.06, C.ink, 0, 0.9, 0, g, { r: 0.02 }); const tv = box(w - 0.12, 0.96, 0.02, 0x5a7ff0, 0, 0.97, 0.04, g, { cast: false }); tv.material = M(0x7a96f0, 0.35);
    box(w * 0.7, 0.35, 0.36, 0xffffff, 0, 0, 0.25, g, { r: 0.05 }); }   // 壁掛けの大型テレビと台（記録の向きで置く）
  sofaR('game.sofa', ac); plantR('game.plant'); lampR('game.lamp'); cove('game');
  rug(r.x + r.w / 2, r.z + r.d / 2, r.w - 0.8, r.d - 1.2, ac);
  eq('game', 'ゲームラウンジ', 'game', r.x, r.x + r.w, 0, 2.6, r.z, r.z + r.d, 'テレビゲームと対戦ゲーム。全研究員が使える。'); }

// ===== テラスと前庭（屋外）、外構の植栽 =====
const tree = (x, z, s = 1) => { cyl(0.12 * s, 0.16 * s, 0.9 * s, 6, 0x8a6f3c, x, 0, z, S); ico(0.75 * s, 0x43a874, x, 1.5 * s, z, S, [1, 1.1, 1], 1); ico(0.5 * s, 0x5fbf8a, x + 0.25 * s, 2.0 * s, z + 0.1 * s, S, [1, 1, 1], 1); blob(x, 0, z, 1.6 * s, 1.6 * s); };
{ const t = RM.terrace, p = RM.plaza, fyT = t.floor_h;
  for (const R of FT('ter.bench')) { const g = gF(R.id); box(1.4, 0.4, 0.5, 0xffffff, 0, 0, 0, g, { r: 0.1 }); box(1.4, 0.4, 0.15, 0xb7d77a, 0, 0.3, -0.2, g, { r: 0.06 }); }
  { const g = gF('ter.table'); cyl(0.55, 0.55, 0.05, 14, 0xffffff, 0, 0.5, 0, g); cyl(0.05, 0.05, 1.8, 6, C.leg, 0, 0, 0, g); const pr = cyl(1.2, 0.05, 0.3, 10, 0xb7d77a, 0, 1.75, 0, g); pr.castShadow = false; blob(0, 0, 0, 2.2, 2.2, g, 0.9); }
  const planter = R => { const g = gF(R.id); box(0.5, R.room === 'terrace' ? 0.5 : 0.45, 0.5, 0xffffff, 0, 0, 0, g, { r: 0.08 }); ico(0.3, C.green, 0, R.room === 'terrace' ? 0.75 : 0.7, 0, g); };
  FT('ter.planter').forEach(planter);
  const rl = (x0, z0, x1, z1) => { const len = Math.hypot(x1 - x0, z1 - z0), n = Math.round(len / 1.2); for (let i = 0; i <= n; i++) cyl(0.03, 0.03, 0.9, 6, 0xffffff, x0 + (x1 - x0) * i / n, fyT, z0 + (z1 - z0) * i / n, S); lineXZ(x0, z0, x1, z1, fyT + 0.9, 0xffffff, 0.06); };
  { const w = FX('ter.railW'), e = FX('ter.railE'); rl(w.x, w.z - w.d / 2, w.x, 31); rl(e.x, 28.2, e.x, 31); }   // 手すり（南の辺は休憩所の壁になったため無い）。衝突は記録の細い矩形
  for (const R of FT('plaza.tree')) tree(R.x, R.z, R.s); { const g = gF('plaza.bench'); box(1.4, 0.4, 0.5, 0xffffff, 0, 0, 0, g, { r: 0.1 }); box(1.4, 0.4, 0.15, 0xb7d77a, 0, 0.3, -0.25, g, { r: 0.06 }); }
  const sg = gF('plaza.sign'); box(0.08, 1.0, 0.08, C.leg, 0, 0, 0, sg); box(1.2, 0.5, 0.06, 0xffffff, 0, 1.0, 0, sg, { r: 0.02 }); box(1.2, 0.1, 0.07, acc('lob'), 0, 1.5, 0, sg, { cast: false });
  FT('plaza.planter').forEach(planter);
  for (let x = 0.5; x < 16; x += 0.9) { box(0.8, 0.55, 0.5, 0x43a874, x, -0.5, 28.6, S, { r: 0.15 }); }   // 外構の植栽（前面の生け垣）
  for (const [x, z, s] of [[2, 30, 1.0], [6.5, 30, 0.9], [10.5, 30, 0.8]]) tree(x, z, s); }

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
  rug(19.4, 34.4, 5.8, 2.0, ac); rug(23.9, 33.4, 3.4, 2.4, ac);
  eq('rest', '休憩所', 'rest', r.x, r.x + r.w, 0, 2.6, r.z, r.z + r.d, 'カフェテリアから分けた休憩の部屋。ソファ席・ローテーブル・テラス向きのカウンター席・コーヒーマシン・自動販売機。テラスから入る。'); }

// ===== 食堂への通路（cpass、2026-12-07）：エントランスホールからカフェテリアへ入る通路。東に給湯室が面する =====
{ const r = RM.cpass, ac = acc('cpass');
  lineXZ(r.x + 0.7, r.z + r.d / 2, r.x + r.w - 0.7, r.z + r.d / 2, 0.0, mix(ac, 0xffffff, 0.3), 0.12);   // 床の誘導ライン（ホールからカフェテリアへ）
  eq('cpass', '食堂への通路', 'cpass', r.x, r.x + r.w, 0, 2.6, r.z, r.z + r.d, 'エントランスホールからカフェテリアへ入る通路。入館ゲートの内側にあり、東に給湯室が面する。'); }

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
  rug(24.4, 21.85, 2.2, 1.0, ac);
  eq('kit', '給湯室', 'kit', r.x, r.x + r.w, 0, 2.6, r.z, r.z + r.d, '流し・電子レンジ・電気ポット・給茶機・カップ棚。食堂への通路から入る。'); }

// 担当ごとの書類の山（忙しさ）を置く小さな台。位置は SP.pile と同じ
const PTAB = Object.fromEntries(FT('ptab.').map(R => [R.agent, [R.x, R.z]]));
for (const [id, [x, z]] of Object.entries(PTAB)) { const fy = fl(x, z); box(0.62, 0.05, 0.5, C.desk, x, fy + 0.42, z, S, { r: 0.02 }); for (const sx of [-1, 1]) box(0.05, 0.42, 0.42, mix(accOf(RM[roomAt(x, z).id]), 0xffffff, 0.35), x + sx * 0.25, fy, z, S); }
mountFacilities();   // 回 B の設備（roundb.js）を、元の 1 ファイルと同じ位置で置く
// ---------- 動かない部品を、材質ごとに 1 つのメッシュへまとめる（描画回数を減らす）----------
{ S.updateMatrixWorld(true); const bag = new Map(), gone = [];
  S.traverse(m => { if (!m.isMesh || m.userData.dyn || Array.isArray(m.material) || !(m.material.userData.sh || m.material === blobMat)) return; const key = m.material.uuid; let e = bag.get(key); if (!e) bag.set(key, e = { mat: m.material, cast: false, gs: [] }); e.cast ||= m.castShadow;
    const g = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()); g.deleteAttribute('uv'); g.applyMatrix4(m.matrixWorld); e.gs.push(g); gone.push(m); });
  gone.forEach(m => m.removeFromParent());
  for (const e of bag.values()) { const mm = new THREE.Mesh(mergeGeometries(e.gs), e.mat); mm.castShadow = e.cast; mm.receiveShadow = e.mat !== blobMat; if (e.mat === blobMat) mm.renderOrder = 1; S.add(mm); }
  const gm = new THREE.Mesh(mergeGeometries(GLASSG), frostMat); gm.renderOrder = 2; S.add(gm); }
const worldKids = S.children.filter(o => !o.isLight);

export { rbGeo, bxGeo, rbg, bxg, blobMat, blobGeo, blob, box, grp, P, RB, codeBox, ICON, setScreen, cup, ZONES, DOORS, FADE, doorLeaves, setLeaves, fyAt, FR,
  gF, EQP, fans, LEDM, wm, checklist, graphBars, pile, pingpongBall, sheet, SUB, conv, GATE, RCP, STAT, stn, worldKids };
