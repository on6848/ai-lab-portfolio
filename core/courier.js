// lab/core/courier.js：道具カウンターの道具を、館内のモノレール（building.js の MONO）に載せて、使う人のところへ届ける（2026-12-28）。
//   lab.deliverTool(x, y, z, done)：届いたら done を呼ぶ。流れ：車両がカウンターの前へ → 小型のドローンが道具箱を持って車両に乗る → 届け先に最も近いレールで停車 → ドローンが降りて手渡し、車両へ戻る。
//   1 両に 1 つ、まとめて 3 つまで。超えた分は次の便。壁より高い所を通るので、通路・ドア・ゲートの計算には関わらない。
import * as THREE from 'three';
import { S } from './scene.js';
import { RM } from './config.js';
import { lab } from './state.js';
import { EAST, MONO } from './building.js';
import { fuse, sub, bx, cy } from './steps.js';
const { min, max, PI, hypot } = Math, m = RM.emcp, HOME = [m.x + m.w / 2, m.floor_h + 1.4, m.z + 1.9], HIGH = 4.1, V = 6, CALM = matchMedia('(prefers-reduced-motion: reduce)').matches, wait = [], drones = [], Q4 = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
function build() { const g = new THREE.Group(); g.visible = false; S.add(g); fuse(g, [bx(0.42, 0.14, 0.42), 0x3d5a80, 0, 0, 0], [bx(0.3, 0.05, 0.3), 0xfbfaf5, 0, 0.09, 0], ...Q4.flatMap(([a, b]) => [[bx(0.34, 0.04, 0.05), 0x2a3340, a * 0.3, 0.03, b * 0.3, 0, a * b * -PI / 4], [cy(0.03, 0.03, 0.12, 6), 0x2a3340, a * 0.42, 0.08, b * 0.42]]));
  const rot = Q4.map(([a, b]) => { const r = sub(g, a * 0.42, 0.15, b * 0.42); fuse(r, [bx(0.46, 0.012, 0.05), 0x8fc7e8], [bx(0.05, 0.012, 0.46), 0x8fc7e8]); return r; });
  const box = sub(g, 0, -0.36, 0); fuse(box, [bx(0.44, 0.24, 0.28), 0xd14b3d], [bx(0.46, 0.04, 0.3), 0x2a3340, 0, 0.1, 0], [bx(0.09, 0.07, 0.03), 0xe3b23c, 0, 0.04, 0.15], [bx(0.03, 0.14, 0.03), 0x2a3340, 0, 0.2, 0]); return { g, rot, box }; }
const ease = u => u * u * (3 - 2 * u), seat = i => { const p = MONO.cars[i].position; return [p.x, p.y + 0.62, p.z]; };
const path = (a, b) => [a, [a[0], HIGH, a[2]], [b[0], HIGH, b[2]], b];   // 真上へ上がり、横へ飛び、真下へ降りる
const fly = (d, pts, dt) => { d.u += dt; let u = d.u; for (let i = 0; i < 3; i++) { const [a, b] = [pts[i], pts[i + 1]], s = max(0.35, hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / V); if (u <= s) { const k = ease(u / s); d.g.position.set(...a.map((v, j) => v + (b[j] - v) * k)); return false; } u -= s; } d.g.position.set(...pts[3]); return true; };
let phase = 'idle', trip = [], at = 0, hold = 0;   // idle → call（カウンターへ）→ load（積む）→ go（届け先へ）→ out（手渡し）→ back（車両へ戻る）→ 次の届け先か idle
lab.deliverTool = (x, y, z, done) => { lab.toolAt = Date.now(); if (CALM || !MONO.cars) return setTimeout(done, 1500); wait.push({ x, y, z, done }); };
const nextStop = () => { const j = trip[at], L = MONO.loop.len; MONO.goal = (MONO.near(j.x, j.z) + at) % L; phase = 'go'; };   // at 両目の車両が、届け先の真横に来る位置
MONO.job = dt => { if (lab.paused || lab.alarm) return;
  drones.forEach((d, i) => { if (d.g.visible) d.rot.forEach((r, k) => r.rotation.y += dt * (phase === 'load' || i === at && (phase === 'out' || phase === 'back') ? 26 : 5) * (k % 2 ? 1 : -1)); });
  if (phase === 'idle') { if (!wait.length) return; MONO.goal = MONO.near(HOME[0], HOME[2]); phase = 'call'; }
  else if (phase === 'call') { if (!MONO.there) return; trip = wait.splice(0, 3); trip.forEach((_, i) => { const d = drones[i] ??= build(); d.u = -0.4 * i; d.g.visible = d.box.visible = true; d.g.position.set(...HOME); }); const c = (EAST.clerks || []).find(q => q.row); if (c) c.give = -1; phase = 'load'; }
  else if (phase === 'load') { if (trip.map((_, i) => drones[i].u < 0 ? (drones[i].u += dt, false) : fly(drones[i], path(HOME, seat(i)), dt)).every(Boolean)) { at = 0; nextStop(); } }
  else if (phase === 'go') { trip.forEach((_, i) => drones[i].g.position.set(...seat(i))); if (MONO.there) { drones[at].u = 0; phase = 'out'; hold = 0; } }
  else { const d = drones[at], j = trip[at], T = [j.x, j.y + 1.75, j.z];
    if (phase === 'out') { if (fly(d, path(seat(at), T), dt) && (hold += dt) > 0.4) { d.box.visible = false; j.done(); d.u = 0; phase = 'back'; } }
    else if (fly(d, path(T, seat(at)), dt)) { d.g.visible = false; if (++at < trip.length) nextStop(); else { trip = []; at = 0; MONO.goal = null; phase = 'idle'; } } } };   // ドローンは荷台に畳む
export const courierState = () => ({ phase, wait: wait.length, s: +MONO.s.toFixed(1) });
