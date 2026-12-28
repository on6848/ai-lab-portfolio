// lab/core/counter.js：道具カウンター（東棟）の荷物の流れと、係の動き（2026-12-28）。
//   流れ：棚の上のベルト → 天井クレーンが箱をつかむ → 係の前に置く → 係が確かめて、床の搬送車へ放る → 搬送車が搬出口まで運ぶ。
//   係：自分の道具を使う・引き出しから部品を取ってくる・天板を拭く、を順に行う。来訪者がいる間は手を振る。
//   普段の荷物は演出で、淡い色でゆっくり動く。実際の呼び出し（係の give が始まったとき）だけ、赤い道具箱をクレーンが速く運び、係が両手を上げる。
//   使う値は、道具の種類と呼び出しの時刻のみ（公開版も同じ動き）。「動きを減らす」設定では動かさない。
import * as THREE from 'three';
import { RM, LAY } from './config.js';
import { S } from './scene.js';
import { EAST, EQP } from './building.js';
import { chars } from './characters.js';
import { fuse, sub, bx, cy, sp } from './steps.js';
const { sin, cos, abs, min, max, PI, hypot, floor, random } = Math, CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const m = RM.emcp, R = LAY.furniture.find(f => f.id === 'east.counter'), WH = 0xffffff, INK = 0x2e3640, GOLD = 0xd9bc79, BLUE = 0x789cb7, RED = 0xd14b3d;
const ZC = R.z + R.d / 2 - 0.35, TOP = 0.61, X0 = R.x - R.w / 2, HOME = ZC - 0.72, HY = 2.25;   // 天板の中心の奥行き、天板の高さ、左端、係の立つ奥行き、クレーンの高さ
const ease = u => { u = max(0, min(1, u)); return u * u * (3 - 2 * u); }, bump = (u, a, b) => ease((u - a) / 0.12) * (1 - ease((u - b) / 0.12)), pick = a => a[floor(random() * a.length)];
const parcel = () => { const g = new THREE.Group(); g.visible = false; S.add(g); const body = new THREE.Mesh(bx(0.32, 0.24, 0.28), new THREE.MeshLambertMaterial({ flatShading: true })); body.userData.dyn = 1; body.castShadow = true; g.add(body);
  const red = fuse(g, [bx(0.44, 0.24, 0.28), RED], [bx(0.46, 0.04, 0.3), INK, 0, 0.1, 0], [bx(0.09, 0.07, 0.03), 0xe3b23c, 0, 0.04, 0.15], [bx(0.2, 0.04, 0.04), INK, 0, 0.17, 0]); return { g, body, red, st: '', clerk: null, set(c) { body.visible = c !== RED; red.visible = c === RED; if (c !== RED) body.material.color.set(c); g.visible = true; g.scale.setScalar(1); g.rotation.set(0, 0, 0); } }; };

// ---- 係：頭と両腕を別々に動かせる形に作り直す（前掛けは、呼び出しの多さで色が変わる元の部品を使う） ----
const ARM = [[bx(0.09, 0.36, 0.1), WH, 0, -0.16, 0], [bx(0.1, 0.09, 0.11), 0x9aa5b1, 0, -0.35, 0]];
const K = EAST.clerks.map((c, i) => { c.body.clear(); const b = sub(c.body), torso = fuse(b, [bx(0.3, 0.3, 0.22), 0x9aa5b1, 0, 0.15, 0], [bx(0.44, 0.56, 0.3), WH, 0, 0.58, 0]); b.add(c.apron);
  const head = sub(b, 0, 0.9, 0); fuse(head, [bx(0.36, 0.3, 0.3), 0xf2f3f4, 0, 0.15, 0], [bx(0.05, 0.07, 0.02), INK, -0.08, 0.17, 0.155], [bx(0.05, 0.07, 0.02), INK, 0.08, 0.17, 0.155], [bx(0.38, 0.07, 0.32), GOLD, 0, 0.33, 0], [bx(0.3, 0.025, 0.12), GOLD, 0, 0.31, 0.2]);
  const aL = sub(b, -0.27, 0.8, 0), aR = sub(b, 0.27, 0.8, 0); fuse(aL, ...ARM); fuse(aR, ...ARM); const part = fuse(b, [bx(0.24, 0.18, 0.2), [0xbbcfd9, 0xb8cbb8, GOLD, 0xcf9c86][i % 4], 0, 0.62, 0.36]); part.visible = false;
  const cloth = fuse(aR, [bx(0.2, 0.03, 0.16), 0xf3c6b8, 0, -0.4, 0.02]); cloth.visible = false; torso.castShadow = true; return { c, b, head, aL, aR, part, cloth, act: 'tool', t0: -i * 2.3, dur: 7, box: null, gave: c.give, cheer: -9, dr: 0 }; });
// 係の間隔：いる人数で天板の幅を等分する（以前は 10 人分の間隔のまま左に寄っていた）
EAST.place = n => { n = max(1, min(n, K.length)); K.forEach((k, i) => { const c = k.c, x = X0 + R.w * (min(i, n - 1) + 0.5) / n; if (i >= n) return; c.x = x; c.g.position.x = x; if (c.q?.box) { c.q.box.min.x = x - 0.35; c.q.box.max.x = x + 0.35; } }); };
if (EAST.mcp) EAST.place(EAST.mcp.shown.length);

// ---- 棚の引き出し：3 段 × 12 列。ときどき順に開き、係が取りに来た列は大きく開く（1 回の描画） ----
const DN = 36, dw = (R.w - 0.3) / 12, drawers = new THREE.InstancedMesh(bx(dw - 0.06, 0.32, 0.3), new THREE.MeshLambertMaterial({ flatShading: true }), DN), m4 = new THREE.Matrix4(), dcol = new THREE.Color(), dx = i => X0 + 0.15 + dw * (i % 12 + 0.5);
drawers.userData.dyn = 1; drawers.frustumCulled = false; for (let i = 0; i < DN; i++) drawers.setColorAt(i, dcol.set([0xbbcfd9, 0xb8cbb8, 0xf2e6c8, 0xe3c0b1, 0x9db9cc][(i * 7 + floor(i / 12)) % 5])); S.add(drawers);
const knobs = new THREE.InstancedMesh(bx(0.14, 0.04, 0.04), new THREE.MeshLambertMaterial({ color: INK }), DN); knobs.userData.dyn = 1; knobs.frustumCulled = false; S.add(knobs); const open = new Float32Array(DN);

// ---- 天井クレーン：2 本のレールの上を橋げたが左右に、つかみ手が前後と上下に動く ----
const ZB = m.z + 0.45, ZF = ZC + 0.42, crane = new THREE.Group(); S.add(crane);
{ const g = sub(crane); fuse(g, ...[ZB - 0.2, ZF].map(z => [bx(R.w + 0.1, 0.07, 0.07), 0x6b7c90, R.x, HY, z]), ...[-1, 1].flatMap(s => [ZB - 0.2, ZF].map(z => [bx(0.07, HY, 0.07), 0x8fa0b3, R.x + s * (R.w / 2 + 0.02), HY / 2, z]))); }
const bridge = sub(crane, R.x, HY, 0); fuse(bridge, [bx(0.2, 0.12, ZF - ZB + 0.36), 0xf0b429, 0, 0.09, (ZF + ZB - 0.2) / 2], ...[0, 1, 2, 3].map(i => [bx(0.205, 0.125, 0.12), INK, 0, 0.09, ZB + 0.35 + i * 0.6]));
const trol = sub(bridge, 0, 0, ZB), claw = sub(trol), rope = fuse(trol, [bx(0.025, 1, 0.025), INK, 0, -0.5, 0]); fuse(trol, [bx(0.3, 0.14, 0.26), 0x3d5a80, 0, -0.02, 0]); fuse(claw, [bx(0.2, 0.08, 0.2), 0x3d5a80]);
const jaw = [-1, 1].map(s => { const j = sub(claw, s * 0.09, 0, 0); fuse(j, [bx(0.03, 0.22, 0.14), 0x8fa0b3, 0, -0.13, 0]); return j; }), lamp = new THREE.Mesh(sp(0.07, 8), new THREE.MeshBasicMaterial({ color: 0x9fd8b0 })); lamp.userData.dyn = 1; lamp.position.set(0, 0.2, 0); bridge.add(lamp);
const CR = { x: R.x, z: ZB, y: 0.35, st: 'rest', w: 2, p: null, k: null, red: false };

// ---- 床の搬送車 2 台：カウンターの前を 1 周する。人が近くにいる間は止まる。右奥の搬出口で荷を下ろす ----
const L = { x0: X0 + 0.1, x1: X0 + R.w - 0.15, z0: ZC + 1.72, z1: m.z + m.d - 0.75 }, LW = L.x1 - L.x0, LD = L.z1 - L.z0, LEN = 2 * (LW + LD), DOCK = LW + LD * 0.72;
const at = s => { s = (s % LEN + LEN) % LEN; return s < LW ? [L.x0 + s, L.z0, PI / 2] : s < LW + LD ? [L.x1, L.z0 + s - LW, 0] : s < 2 * LW + LD ? [L.x1 - (s - LW - LD), L.z1, -PI / 2] : [L.x0, L.z1 - (s - 2 * LW - LD), PI]; };
fuse(sub(S), ...[L.z0, L.z1].map(z => [bx(LW + 0.09, 0.012, 0.09), GOLD, (L.x0 + L.x1) / 2, 0.012, z]), ...[L.x0, L.x1].map(x => [bx(0.09, 0.012, LD), GOLD, x, 0.012, (L.z0 + L.z1) / 2]));   // 床の案内線
const [DX, DZ] = [L.x1 - 0.72, at(DOCK)[1]], hatch = sub(S, DX, 0, DZ); fuse(hatch, [cy(0.44, 0.44, 0.03, 20), INK, 0, 0.015, 0], [cy(0.34, 0.34, 0.034, 20), BLUE, 0, 0.018, 0]);   // 搬出口
const ring = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.03, 6, 24).rotateX(PI / 2), new THREE.MeshBasicMaterial({ color: 0x7fd1a0 })); ring.userData.dyn = 1; hatch.add(ring);
const CARS = [0, 1].map(i => { const g = sub(S); fuse(g, [bx(0.46, 0.13, 0.62), i ? 0x86a88b : 0x5f86a8, 0, 0.13, 0], [bx(0.4, 0.03, 0.54), WH, 0, 0.21, 0], [bx(0.3, 0.06, 0.03), 0x20303f, 0, 0.14, 0.31], ...[-0.08, 0.08].map(x => [bx(0.05, 0.035, 0.02), 0x9ff3ff, x, 0.14, 0.33]), ...[-1, 1].flatMap(a => [-0.2, 0.2].map(z => [cy(0.07, 0.07, 0.05, 10), INK, a * 0.22, 0.07, z, 0, 0, PI / 2])));
  const [x, z, r] = at(i * LEN / 2); g.position.set(x, 0, z); g.rotation.y = r; return { g, s: i * LEN / 2, v: 0, p: null, want: null, wait: 0 }; });
const near = (x, z, r) => chars.some(c => !c.hidden && !c.dying && hypot(c.root.position.x - x, c.root.position.z - z) < r);

const pool = [0, 1, 2, 3, 4, 5].map(parcel), go = (a, b, d) => a + max(-d, min(d, b - a));
// 道具ごとの使い方：[道具の x, y, z, 回転 x, y, z, 左腕, 右腕, 頭の上下, 頭の左右]
const USE = {
  book: t => [0, 0.3, -0.1, 0.7 + 0.08 * sin(t * 2), 0, 0.05 * sin(t * 1.4), -1.25, -1.25 + 0.5 * max(0, sin(t * 1.6)) ** 6, 0.25, 0.22 * sin(t * 2.4)],                      // 持ち上げて読み、ページをめくる
  mail: t => { const h = max(0, sin(t * 4)); return [0, 0, 0, 0, 0.1 * sin(t), 0, -0.9, -0.8 - 1.1 * h, 0.2, 0]; },                                                             // 封筒に判を押す
  calendar: t => [0, 0.05 * abs(sin(t * 2)), 0, 0, 0.35 * sin(t), 0, -1.0, -1.35 + 0.25 * sin(t * 5), 0.12, 0.2 * sin(t)],                                                    // 日付を指す
  lens: t => [0.2 * sin(t * 1.3), 0.32 + 0.06 * sin(t * 2.6), 0.05 * cos(t * 1.3), 1.1, 0, 0, -0.4, -1.5 + 0.12 * sin(t * 2.6), 0.2, 0.4 * sin(t * 1.3)],                      // 虫眼鏡で天板の上を調べる
  palette: t => [-0.05, 0.22, 0, 0.5, 0, 0.12 * sin(t * 2), -1.2, -1.4 + 0.35 * sin(t * 6), 0.12, 0.15 * sin(t * 3)],                                                           // 絵筆を動かす
  box: t => { const h = max(0, sin(t * 3.2)); return [0, 0.16 * h, 0, 0, 0.2 * sin(t * 1.6), 0.12 * sin(t * 6.4) * h, -1.1 - 0.3 * h, -1.1 - 0.3 * h, 0.15, 0]; },              // 工具箱を持ち上げて振る
  gear: t => [0, 0.26, 0, 1.2, 0, t * 2.4, -1.15, -1.15 + 0.3 * sin(t * 4.8), 0.18, 0] };                                                                                   // 歯車を回す
const NEXT = { tool: ['fetch', 'wipe', 'fetch'], fetch: ['tool'], wipe: ['tool', 'fetch'] }, DUR = { tool: 7, fetch: 5.4, wipe: 4 };

function clerk(k, t, dt) { const c = k.c, on = !!c.row; if (!on) { if (k.box) { k.box.st = ''; k.box.g.visible = false; k.box = null; } return; }
  if (c.give !== k.gave && c.give > 0) { k.gave = c.give; k.cheer = t; if (CR.want !== k) CR.want = k; }   // 実際の呼び出し
  if (t - k.t0 > k.dur) { k.act = pick(NEXT[k.act] || ['tool']); k.t0 = t; k.dur = DUR[k.act] * (0.85 + random() * 0.4); k.dr = 12 * floor(random() * 3) + max(0, min(11, floor((c.x - X0 - 0.15) / dw))); }
  const u = (t - k.t0) / k.dur, ch = t - k.cheer, tk = t + c.i * 1.7; let bz = 0, bxx = 0, ry = 0, aL = -0.2, aR = -0.2, zL = 0, zR = 0, hx = 0.05, hy = 0.35 * sin(tk * 0.7), by = 0.012 * sin(tk * 1.6), q = [0, 0, 0, 0, 0, 0]; k.part.visible = k.cloth.visible = false;
  const guest = CR.guest?.[c.i];
  if (ch >= 0 && ch < 3.4) { by = 0.16 * abs(sin(ch * 7)); aL = aR = -2.7 + 0.25 * sin(ch * 14); hx = -0.15; hy = 0; q = [0, 0.3 + 0.1 * sin(ch * 7), 0, 0, ch * 5, 0]; }                    // 呼ばれた：両手を上げて跳ぶ
  else if (guest) { aL = -0.9; aR = -2.6; zR = 0.35 * sin(t * 9); hy = 0; }                                                                                                          // 来訪者に手を振る
  else if (k.box?.st === 'desk') { const w = t - k.box.t0; hx = 0.3; hy = -0.3 + 0.2 * sin(w * 4); aL = -1.25 + 0.2 * sin(w * 9); aR = -1.25 - 0.2 * sin(w * 9); if (k.box.car) { const h = ease((t - k.box.t1) / 0.35); aL = aR = -1.2 - 1.1 * h; hx = -0.1; } }   // 届いた箱を確かめ、搬送車へ放る
  else if (k.act === 'tool') { const f = (USE[c.kind] || USE.gear)(tk), e = bump(u, 0, 0.88); q = f.slice(0, 6).map((v, i) => c.kind === 'gear' && i === 5 ? v : v * e); aL = f[6] * e - 0.2 * (1 - e); aR = f[7] * e - 0.2 * (1 - e); hx = f[8]; hy = f[9]; }
  else if (k.act === 'fetch') { const back = bump(u, 0.02, 0.62), turn = ease((u - 0.02) / 0.1) - ease((u - 0.52) / 0.1); ry = PI * turn; bz = -0.62 * back; bxx = max(-0.3, min(0.3, dx(k.dr) - c.x)) * back; by = 0.03 * abs(sin(t * 11)) * (back > 0.02 && back < 0.98 ? 1 : 0);
    const reach = bump(u, 0.2, 0.42), hold = u > 0.4 && u < 0.86; const up = -(0.7 + 0.5 * floor(k.dr / 12)); aL = aR = hold ? -1.2 : up * reach * 1.1 - 0.15; k.part.visible = hold; hx = hold ? 0.15 : -0.1 * reach; hy = 0; if (reach > 0.3) open[k.dr] = max(open[k.dr], reach); }   // 棚の引き出しから部品を取ってくる
  else { bxx = 0.22 * sin(tk * 1.8) * bump(u, 0, 0.88); aR = -1.15; zR = 0.5 * sin(tk * 5); aL = -0.4; hx = 0.25; hy = 0.3 * sin(tk * 1.8); k.cloth.visible = true; }                                    // 天板を拭く
  const e = min(1, dt * 10), S2 = (o, p, v) => { o[p] += (v - o[p]) * e; }; k.b.position.set(k.b.position.x + (bxx / 1.15 - k.b.position.x) * e, by, k.b.position.z + (bz / 1.15 - k.b.position.z) * e); S2(k.b.rotation, 'y', ry); S2(k.aL.rotation, 'x', aL); S2(k.aR.rotation, 'x', aR); S2(k.aL.rotation, 'z', zL); S2(k.aR.rotation, 'z', zR); S2(k.head.rotation, 'x', hx); S2(k.head.rotation, 'y', hy);
  c.body.position.y = 0; c.body.rotation.x = 0; c.tg.position.set(c.x - 0.12 + q[0], 0.62 + q[1], c.tg.userData.z0 + q[2]); c.tg.rotation.set(q[3], q[4], q[5]); }

function runCrane(t, dt) { const live = K.filter(k => k.c.row); if (!live.length) return; const v = dt * (CR.red ? 4.2 : 1.5), to = (x, z, y) => { const far = abs(CR.x - x) + abs(CR.z - z) > 0.03; if (far && CR.y > 0.38) { CR.y = go(CR.y, 0.35, v); return false; } CR.x = go(CR.x, x, v); CR.z = go(CR.z, z, v); if (far) return false; CR.y = go(CR.y, y, v); return abs(CR.y - y) < 0.01; };
  if (CR.want && (CR.st === 'rest' || CR.st === 'seek')) { CR.st = 'seek'; CR.red = true; CR.k = CR.want; CR.want = null; CR.i = -1; }
  if (CR.st === 'rest') { CR.w -= dt; CR.y = go(CR.y, 0.35, v); const F = live.filter(k => !k.box && k.act !== 'fetch'); if (CR.w < 0 && F.length && pool.filter(p => p.st).length < 3) { CR.st = 'seek'; CR.k = pick(F); CR.i = -1; } }
  else if (CR.st === 'seek') { if (CR.i < 0) { let best = 9; for (let i = 0; i < EAST.taken.length; i++) { const b = EAST.beltAt(i, t); if (EAST.taken[i] || b.right - b.x < 2.4) continue; const d = abs(b.x + 0.7 - CR.x); if (d < best) { best = d; CR.i = i; } } if (CR.i < 0) return; }   // ベルトの箱に追いついてつかむ
    const b = EAST.beltAt(CR.i, t); if (b.right - b.x < 0.3 || EAST.taken[CR.i]) { CR.i = -1; return; } const over = abs(CR.x - b.x) < 0.06 && abs(CR.z - b.z) < 0.04; CR.x = go(CR.x, b.x, v + dt * 0.45); CR.z = go(CR.z, b.z, v); CR.y = go(CR.y, over ? HY - b.y - 0.2 : 0.35, v);
    if (over && abs(CR.y - (HY - b.y - 0.2)) < 0.02) { const p = pool.find(p => !p.st); if (!p) return; EAST.taken[CR.i] = 1; p.st = 'crane'; p.set(CR.red ? RED : b.c); CR.p = p; CR.st = 'carry'; } }
  else if (CR.st === 'carry') { if (CR.k.box && CR.k.box !== CR.p) { const f = live.find(k => !k.box); if (f) CR.k = f; else return void to(CR.x, ZC - 0.1, 0.35); }
    if (to(CR.k.c.x + 0.27, ZC - 0.05, HY - TOP - 0.36)) { const p = CR.p; p.st = 'desk'; p.isRed = CR.red; p.t0 = t; p.car = null; CR.k.box = p; p.k = CR.k; CR.p = null; CR.red = false; CR.st = 'up'; } }
  else if (to(CR.x, CR.z, 0.35)) { CR.st = 'rest'; CR.w = 0.6 + random() * 1.6; }
  if (CR.p) CR.p.g.position.set(CR.x, HY - CR.y - 0.2, CR.z);
  bridge.position.x = CR.x; trol.position.z = CR.z; claw.position.y = -CR.y; rope.scale.y = max(0.05, CR.y); const gr = CR.p ? 0.08 : 0.42; jaw.forEach((j, i) => j.rotation.z += ((i ? 1 : -1) * gr - j.rotation.z) * min(1, dt * 9)); lamp.material.color.set(CR.red ? (sin(t * 16) > 0 ? 0xff5a3c : 0xffd2a8) : 0x9fd8b0); }

function runCars(t, dt) {
  for (const p of pool) { if (p.st === 'desk') { p.g.position.set(p.k.c.x + 0.27, TOP + 0.13, ZC - 0.05); if (p.isRed) { const w = t - p.t0; p.g.position.y += 0.12 * abs(sin(w * 5)); if (w > 6) { p.g.scale.setScalar(max(0.01, 1 - (w - 6) * 2)); if (w > 6.5) { p.g.visible = false; p.st = ''; p.k.box = null; } } }   // 赤い道具箱は、モノレールが引き取るまでの間だけ置く
      else if (!p.car && t - p.t0 > 2.6) { const c = CARS.find(c => !c.p && !c.want) ; if (c) { c.want = p; p.wantX = p.k.c.x + 0.27; } } }
    if (p.st === 'toss') { const u = min(1, (t - p.t1 - 0.25) / 0.7), g = p.car.g.position; if (u < 0) continue; p.g.position.set(p.wantX + (g.x - p.wantX) * u, TOP + 0.13 + (0.35 - TOP - 0.13) * u + 0.55 * sin(PI * u), ZC - 0.05 + (g.z - ZC + 0.05) * u); p.g.rotation.x = u * PI * 2; if (u >= 1) { p.st = 'car'; p.g.rotation.x = 0; p.k.box = null; p.car.p = p; p.car.want = null; } }
    if (p.st === 'dock') { const u = (t - p.t1) / 1.1, g = p.from; p.g.position.set(g[0] + (DX - g[0]) * min(1, u * 1.8), 0.35 + 0.3 * sin(PI * min(1, u * 1.8)) - max(0, u - 0.55) * 0.7, g[1] + (DZ - g[1]) * min(1, u * 1.8)); p.g.scale.setScalar(max(0.01, 1 - max(0, u - 0.55) * 2.1)); if (u >= 1) { p.st = ''; p.g.visible = false; } } }
  CARS.forEach((c, i) => { const o = CARS[1 - i], ahead = at(c.s + 0.75), gap = ((o.s - c.s) % LEN + LEN) % LEN; let v = c.p ? 1.15 : 0.8, tgt = null;
    if (c.p) tgt = DOCK; else if (c.want) tgt = c.want.wantX - L.x0; if (c.want && !c.p) v = 1.35;
    if (tgt !== null) { const d = ((tgt - c.s) % LEN + LEN) % LEN; if (d < 0.04 || d > LEN - 0.06) { v = 0; if (c.p) { const p = c.p; p.st = 'dock'; p.t1 = t; p.from = [c.g.position.x, c.g.position.z]; c.p = null; ring.userData.t = t; } else if (c.want.st === 'desk') { c.want.st = 'toss'; c.want.t1 = t; c.want.car = c; } } else v = min(v, d * 2.2 + 0.12); }
    if (c.want?.st === 'toss') v = 0; if (gap < 1.0 || near(ahead[0], ahead[1], 0.62)) v = 0; c.v += (v - c.v) * min(1, dt * 6); if (v === 0) c.v = min(c.v, 0.02) * 0; c.s = (c.s + c.v * dt) % LEN;
    const [x, z, r] = at(c.s); c.g.position.set(x, 0, z); c.g.rotation.y += Math.atan2(sin(r - c.g.rotation.y), cos(r - c.g.rotation.y)) * min(1, dt * 7); if (c.p) { c.p.g.position.set(x, 0.36, z); c.p.g.rotation.y = c.g.rotation.y; } });
  const w = t - (ring.userData.t ?? -9); ring.scale.setScalar(w < 1.2 ? 1 + 0.5 * sin(PI * w / 1.2) : 1 + 0.04 * sin(t * 2)); ring.position.y = 0.05; }

function runDrawers(t, dt) { for (let i = 0; i < DN; i++) { const wave = max(0, sin(t * 0.55 - (i % 12) * 0.52 - floor(i / 12) * 2.1)) ** 14 * 0.45; open[i] = max(wave, open[i] - dt * 1.6); const x = dx(i), y = 0.27 + floor(i / 12) * 0.42, z = m.z + 0.5 + open[i] * 0.3; drawers.setMatrixAt(i, m4.makeTranslation(x, y, z)); knobs.setMatrixAt(i, m4.makeTranslation(x, y + 0.03, z + 0.165)); } drawers.instanceMatrix.needsUpdate = knobs.instanceMatrix.needsUpdate = true; }

const base = EAST.tick; let last = null;
EAST.tick = t => { base(t); const dt = last === null ? 0 : max(0, min(0.1, t - last)); if (CALM && last !== null) return; last = t;
  CR.guest = {}; for (const c of chars) if (c.errand?.ph === 'at') CR.guest[c.errand.clerk.i] = 1;
  for (const k of K) clerk(k, t, dt); if (EAST.taken) { runCrane(t, dt); runCars(t, dt); } runDrawers(t, dt); };
export { K, clerk };   // キャラクター紹介（tools/export_cast.mjs）が、係の動きを書き出すのに使う
export const counterState = () => ({ crane: CR.st, red: CR.red, parcels: pool.map(p => p.st).filter(Boolean), cars: CARS.map(c => [+c.s.toFixed(1), c.p ? '荷' : c.want ? '迎え' : '空']), acts: K.filter(k => k.c.row).map(k => k.act), moved: ring.userData.t ?? null });
