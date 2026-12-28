// lab/core/courier.js：館内のモノレール（building.js の MONO）で、実際の作業の荷物を運ぶ（2026-12-28）。飾りの荷物は載せない。
//   lab.deliverTool(x, y, z, done)：道具（MCP）を、道具カウンターから使う人へ届ける。届いたら done を呼ぶ。急ぎなので、ほかの荷より先に運ぶ。
//   lab.shipStep(kind)：作業の手順 1 つを荷にする。read＝リポジトリの温室から本、web＝文献資料室から資料、write＝研究統括室からリポジトリの温室へ書類、mcp＝道具カウンターから道具箱。
// 流れ：車両が積む場所の前で停車 → 小型のドローンが荷を持って乗る → 届け先の前で停車 → ドローンが置いて戻る。1 両に 1 つ、3 両まで。次に停車する場所は、進む向きで最も近い所。
// 同じ種類の荷は 25 秒に 1 つまで、待ちは 4 つまで（読む手順は数秒おきに続くため）。使う値は手順の種類だけで、中身は読まない。壁より高い所を通るので、通路・ドア・ゲートの計算には関わらない。
import * as THREE from 'three';
import { S } from './scene.js';
import { RM } from './config.js';
import { lab } from './state.js';
import { EAST, MONO } from './building.js';
import { fuse, sub, bx, cy } from './steps.js';
const { min, max, PI, hypot } = Math, m = RM.emcp, HIGH = 4.1, V = 6, CALM = matchMedia('(prefers-reduced-motion: reduce)').matches, Q4 = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const at = (r, dx, dz, y) => [RM[r].x + dx, (RM[r].floor_h || 0) + y, RM[r].z + dz];
const P = { tool: [m.x + m.w / 2, m.floor_h + 1.4, m.z + 1.9], repo: at('erepo', 1.5, 3.4, 1.3), lit: at('lit', 4.6, 6, 1.3), lead: at('lead', 8.3, 3.2, 1.2), meet: at('emeet', 3.1, 3, 1.2) };   // lead：丸テーブル、meet：会議テーブル
const CARGO = {   // 荷の形（原点は荷の中心）
  mcp: [[bx(0.44, 0.24, 0.28), 0xd14b3d], [bx(0.46, 0.04, 0.3), 0x2a3340, 0, 0.1, 0], [bx(0.09, 0.07, 0.03), 0xe3b23c, 0, 0.04, 0.15]],
  read: [[bx(0.44, 0.08, 0.32), 0x2f7de1, 0, -0.09, 0], [bx(0.4, 0.08, 0.3), 0xf2c230, 0.02, 0, 0, 0, 0.15], [bx(0.42, 0.08, 0.3), 0x2aa38a, -0.01, 0.09, 0, 0, -0.1]],
  web: [[bx(0.46, 0.06, 0.34), 0xe9dcc0, 0, -0.09, 0], [bx(0.42, 0.26, 0.04), 0x5ea8ef, 0, 0.05, -0.08], [bx(0.42, 0.24, 0.04), 0xf6f1e6, 0, 0.04, 0], [bx(0.42, 0.22, 0.04), 0xf08a3c, 0, 0.03, 0.08]],
  write: [[bx(0.4, 0.1, 0.3), 0xffffff, 0, -0.04, 0], [bx(0.42, 0.03, 0.06), 0x8957e5, 0, 0.02, 0], [bx(0.06, 0.03, 0.32), 0x8957e5, 0, 0.02, 0]] };
const cargo = (par, y) => { const o = {}; for (const k in CARGO) { o[k] = sub(par, 0, y, 0); fuse(o[k], ...CARGO[k]); o[k].visible = false; } return o; }, show = (o, k) => { for (const q in o) o[q].visible = q === k; };
function build() { const g = new THREE.Group(); g.visible = false; S.add(g); fuse(g, [bx(0.42, 0.14, 0.42), 0x3d5a80, 0, 0, 0], [bx(0.3, 0.05, 0.3), 0xfbfaf5, 0, 0.09, 0], [bx(0.03, 0.12, 0.03), 0x2a3340, 0, -0.13, 0], ...Q4.flatMap(([a, b]) => [[bx(0.34, 0.04, 0.05), 0x2a3340, a * 0.3, 0.03, b * 0.3, 0, a * b * -PI / 4], [cy(0.03, 0.03, 0.12, 6), 0x2a3340, a * 0.42, 0.08, b * 0.42]]));
  const rot = Q4.map(([a, b]) => { const r = sub(g, a * 0.42, 0.15, b * 0.42); fuse(r, [bx(0.46, 0.012, 0.05), 0x8fc7e8], [bx(0.05, 0.012, 0.46), 0x8fc7e8]); return r; }); return { g, rot, box: cargo(g, -0.34) }; }
const ease = u => u * u * (3 - 2 * u), seat = i => { const p = MONO.cars[i].position; return [p.x, p.y + 0.6, p.z]; };
const path = (a, b) => [a, [a[0], HIGH, a[2]], [b[0], HIGH, b[2]], b];   // 真上へ上がり、横へ飛び、真下へ降りる
const fly = (d, pts, dt) => { d.u += dt; let u = d.u; for (let i = 0; i < 3; i++) { const [a, b] = [pts[i], pts[i + 1]], s = max(0.3, hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / V); if (u <= s) { const k = ease(u / s); d.g.position.set(...a.map((v, j) => v + (b[j] - v) * k)); return false; } u -= s; } d.g.position.set(...pts[3]); return true; };
const wait = [], cars = [null, null, null], drones = [], last = {}, left = [], done = {}; let stop = null, ph = '';   // cars[i]：i 両目の荷。stop：次の停車 { i, job, drop }。ph：'' 走行中、load 積む、out 届ける、back 戻る
// 置いた荷：届け先に 12 秒残して消す（同時に 6 つまで）
const leave = (p, kind) => { let o = left.find(q => !q.t); if (!o) { if (left.length > 5) return; const g = new THREE.Group(); S.add(g); left.push(o = { g, box: cargo(g, 0), t: 0 }); } const n = left.filter(q => q.t && hypot(q.g.position.x - p[0], q.g.position.z - p[2]) < 0.4).length; o.g.position.set(p[0], p[1] - 0.22 + n * 0.28, p[2]); o.t = 12; show(o.box, kind); };
const order = j => { wait.push(j); };
lab.deliverTool = (x, y, z, fin) => { lab.toolAt = Date.now(); if (CALM || !MONO.cars) return setTimeout(fin, 1500); order({ kind: 'mcp', from: P.tool, to: [x, y + 1.75, z], fin, urgent: true }); };
lab.shipStep = kind => { const now = Date.now(), lead = lab.atMeet ? P.meet : P.lead, R = { read: [P.repo, lead], web: [P.lit, lead], write: [lead, P.repo], mcp: [P.tool, lead] }[kind]; if (kind === 'mcp' && now - (lab.toolAt || 0) < 90000) return;   // 所長が使う前に頼んだ道具は、重ねて運ばない
  if (!R || CALM || !MONO.cars || wait.length > 3 || now - (last[kind] || 0) < 25000) return; last[kind] = now; order({ kind, from: R[0], to: R[1] }); };
function next() {   // 次の停車：積む（空きの車両があるとき）か、降ろす。急ぎの荷があれば、急ぎの荷だけを扱う
  const L = MONO.loop.len, urgent = wait.some(j => j.urgent) || cars.some(j => j?.urgent), C = [], free = cars.findIndex((c, i) => !c && MONO.cars[i]);
  cars.forEach((job, i) => { if (job && (!urgent || job.urgent || free < 0)) C.push({ i, job, drop: true }); }); if (free >= 0) for (const job of wait) if (!urgent || job.urgent) C.push({ i: free, job, drop: false });
  for (const c of C) { const p = c.drop ? c.job.to : c.job.from; c.s = (MONO.near(p[0], p[2]) + c.i) % L; const d = ((c.s - MONO.s) % L + L) % L; c.d = d > L - 0.4 ? 0 : d; } return C.sort((a, b) => a.d - b.d)[0] || null; }
MONO.job = dt => { if (lab.paused || lab.alarm) return;
  for (const o of left) if (o.t) { o.t = max(0, o.t - dt); o.g.scale.setScalar(max(0.001, min(1, o.t * 2))); if (!o.t) show(o.box, null); }
  drones.forEach((d, i) => { if (!d?.g.visible) return; const f = stop?.i === i && ph; d.rot.forEach((r, k) => r.rotation.y += dt * (f ? 26 : 5) * (k % 2 ? 1 : -1)); if (!f) d.g.position.set(...seat(i)); });
  if (!ph) { stop = next(); if (!stop) { MONO.goal = null; return; } if (MONO.goal !== stop.s) { MONO.goal = stop.s; MONO.there = false; } if (!MONO.there) return;   // 行き先を変えた直後は、前の停車の判定が残っているので待つ
    const d = drones[stop.i] ??= build(); d.u = 0;
    if (stop.drop) ph = 'out'; else { wait.splice(wait.indexOf(stop.job), 1); cars[stop.i] = stop.job; d.g.visible = true; show(d.box, stop.job.kind); d.g.position.set(...stop.job.from); if (stop.job.kind === 'mcp') { const c = (EAST.clerks || []).find(q => q.row); if (c) c.give = -1; } ph = 'load'; } return; }
  const { i, job } = stop, d = drones[i];
  if (ph === 'load') { if (fly(d, path(job.from, seat(i)), dt)) ph = ''; }
  else if (ph === 'out') { if (fly(d, path(seat(i), job.to), dt)) { show(d.box, null); if (!job.fin) leave(job.to, job.kind); job.fin?.(); done[job.kind] = (done[job.kind] || 0) + 1; d.u = 0; ph = 'back'; } }
  else if (fly(d, path(job.to, seat(i)), dt)) { d.g.visible = false; cars[i] = null; ph = ''; } };   // ドローンは荷台に畳む
export const courierState = () => ({ phase: ph ? ph : MONO.goal === null ? 'idle' : 'go', wait: wait.map(j => j.kind), cars: cars.map(j => j?.kind || null), done: { ...done }, s: +MONO.s.toFixed(1) });
