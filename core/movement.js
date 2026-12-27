// lab/core/movement.js：移動：経路探索（nav.js）への橋渡し、ドアの開閉と一方通行、1 歩の移動と回避、段取りの実行、受付の列と入退館、席の予約（休憩の席）。
// 担当と書き換えの規則は lab/core/OWNERS.md。元は lab/index.html の 1 つの <script type="module">（2026-12-07 に分けた）。
import './building.js';   // 評価の順番を元の 1 ファイルと同じにする（前のモジュールの評価が終わってから、このモジュールを評価する）
import * as THREE from 'three';
import * as NAV from '../nav.js';
import { DEMO, SHEET, LAY, OT, NW, ROOMS, roomAt } from './config.js';
import { C, M, ease, simT, clock } from './scene.js';
import { box, grp, RB, DOORS, fyAt, pile, GATE } from './building.js';
import { chars, team, SP, idleSpot, leaveSub, D, dotCue, subs } from './characters.js';
import { sfx, OUTSIDE } from './ui.js?v=chatfix-1';

// ---------- 経路探索・衝突・回避：lab/nav.js（共通の部品）に任せる。格子は読み込みのときに 1 回だけ作る（毎フレームは作らない）----------
// 体格（objtypes.json の bodies）ごとに半径と通れる格子を分け、斜めは角を切らず、間引いた経路も体の半径で確かめる。経路が無いときは直線やテレポートで代わりにせず、待つか別の目的地にする
const CS = NAV.CS, NX = NW.NX, NZ = NW.NZ, idx = NW.idx, ci = NW.ci, BODY = OT.bodies, DEFB = { r: OT.classes.M };
const bodyOf = ch => ch ? (ch.__body ??= { ...(ch.sub ? BODY.sub : BODY[ch.key] || BODY._) }) : DEFB;
const rawAt = (x, z) => !NAV.pointOk(NW, x, z, { r: 0.001 }), infAt = (x, z) => !NAV.pointOk(NW, x, z, DEFB);
const stats = { pass: 0, samples: 0, noPath: 0, routes: 0, first: [], waits: 0, replans: 0, backoffs: 0, giveups: 0, restored: 0, fail: {} }, NAVLOG = [];
const navLog = (ch, reason, x, z) => { stats.fail[reason] = (stats.fail[reason] || 0) + 1; NAVLOG.unshift({ t: +(simT || 0).toFixed(1), who: ch?.key ?? '-', reason, x: +(+x).toFixed(1), z: +(+z).toFixed(1) }); NAVLOG.length = Math.min(NAVLOG.length, 40); };
const NAVWHY = { unreachable: '経路が無い', arrive_near: '目的地に他の担当が立つので手前で止まる', stairs: '階段を使えない（車輪）', start_blocked: '出発点が障害物の中', goal_blocked: '目的地の近くに立てる位置が無い', door_wait: 'ドアが開くのを待つ', gate_wait: 'ゲートが開くのを待つ', yield: '狭い通路で譲る', replan: '他の担当をよけて経路を引き直す', backoff: '譲るために下がる', giveup: '待ちが長く、目的地を選び直す', restore_moved: '復元の位置が通れないため近くへ移す', seat_taken: '席が埋まっていて別の席へ' };
function freeNear(x, z, body = DEFB) { return NAV.nearestFree(NW, x, z, body, {}, 4) || [x, z]; }
// 経路の段は、歩き始めるときに、その担当の体格で引き直す（runSteps）。ここで ch が無い呼び出しは、目的地だけを持つ
function route(fx, fz, tx, tz, ch, o = {}) { if (!ch) return [[tx, tz]]; stats.routes++;
  const r = NAV.route(NW, fx, fz, tx, tz, bodyOf(ch), o); if (!r.ok) { stats.noPath++; navLog(ch, r.reason, tx, tz); }
  const pts = r.pts.length ? r.pts : [[fx, fz]]; pts.ok = r.ok; return pts; }
const segRaw = (a, b) => NAV.segOk(NW, a[0], a[1], b[0], b[1], { r: 0.001 });
const zoneOf = (x, z) => roomAt(x, z)?.id;
const exactBlocked = (x, z, ign) => !!NAV.blockedExact(NW, x, z, ign);   // 中心が障害物の中にあるかの厳密な判定（貫通の数え方）
const placeFree = (x, z) => freeNear(x, z);
const gateBlocked = (ch, x, z) => GATE.lanes.some(L => x > L.x0 && x < L.x1 && z > L.z0 && z < L.z1 && !(L.user === ch && L.f > 0.85));   // 閉じたゲート（または他人のために開いたゲート）の中にいるか
const crowd = new NAV.Crowd(NW);
// ---- ドア：閉・開きかけ・開・閉じかけの状態と、通過の予約。近づいた担当が予約し、十分に開くまで手前で止まる。通過の途中では閉じない ----
for (const d of DOORS) Object.assign(d, { f: 0, st: 'closed', res: new Set(), queue: [], leafy: !d.conv && !d.gate && !d.open });   // open：扉の板の無い戸口（東棟）は、開くのを待たない
const doorAxis = (d, x, z) => [d.horiz ? z - d.line : x - d.line, d.horiz ? x - d.c : z - d.c];
function tickDoors(dt) { for (const d of DOORS) { if (!d.leafy) continue; d.res.clear(); let inside = false;
    for (const c of crowd.list) { const [a, u] = doorAxis(d, c.x, c.z); if (Math.abs(u) > d.w / 2 + 0.6 || Math.abs(a) > 1.5) continue; if (Math.abs(a) < c.r + 0.15 && Math.abs(u) < d.w / 2) inside = true; if (c.ch.walking || c.ch.waitDoor === d) d.res.add(c.ch); }
    const want = d.res.size > 0 || inside, f0 = d.f; d.f = Math.max(0, Math.min(1, d.f + (want ? dt : -dt) / 0.45));
    d.st = d.f >= 0.95 ? 'open' : d.f <= 0.02 ? 'closed' : d.f > f0 ? 'opening' : 'closing'; if (inside && d.st === 'open') d.st = 'in_use';
    d.queue = [...d.res].filter(c => c.waitDoor === d); if (d.queue.length) d.st += '・通過待ち ' + d.queue.length; } }
function doorBlocks(ch) { return (x0, z0, x1, z1) => { for (const d of DOORS) { if (!d.leafy || d.f >= 0.9) continue; const [a0, u0] = doorAxis(d, x0, z0), [a1, u1] = doorAxis(d, x1, z1), r = bodyOf(ch).r;
    if (Math.abs(u0) < d.w / 2 + 0.05 && Math.abs(u1) < d.w / 2 + 0.05 && ((Math.abs(a1) < r && Math.abs(a1) < Math.abs(a0)) || a0 * a1 < 0)) { ch.waitDoor = d; return true; } } return false; }; }   // waitDoor は moveStep の始めに消す。よける候補を順に調べる途中で消すと、ドアの予約が外れてドアが開かず、前で待ち続ける（2026-12-06）
// ---- 狭いドア（幅 1.6 m 以下）の一方通行：ドアの中（線から 0.6 m 以内）に人がいる間と、最後に通った人から 1 秒間は、同じ向きの人だけが入る。反対の向きの人はドアの手前で待つ（中で鉢合わせて両方が動けなくなるのを防ぐ）。
// 6 秒より長く待った側は「次はこちら」と求め、同じ向きの後続はドアの手前で止まる（片側の列が続いても、反対側が待ち続けない）
const NARROW_DOOR = 1.6;
function doorTurn(ch, p, tx, tz) { for (const d of DOORS) { if (!d.leafy || d.w > NARROW_DOOR) continue;
    const [a, u] = doorAxis(d, p.x, p.z); if (Math.abs(u) > d.w / 2 + 0.6 || Math.abs(a) > 1.6) continue;
    const [ta] = doorAxis(d, tx, tz), inside = Math.abs(a) < 0.6; if (!inside && Math.sign(ta) === Math.sign(a)) continue;   // ドアを通らない
    const dir = Math.sign(ta - a) || 1;
    if (inside) { d.flow = dir; d.flowT = simT; continue; }
    const other = d.flow && d.flow !== dir && simT - d.flowT < 1, asked = d.ask && d.ask !== dir && simT - d.askT < 1.5 && d.flow === dir;
    if (other || asked) { if ((ch.waitT || 0) > 6) { d.ask = dir; d.askT = simT; } return d; }
    d.flow = dir; d.flowT = simT; if (d.ask === dir) d.ask = 0; }
  return null; }
// ---- 1 歩の移動（全ての移動はここを通る）。他の担当を押しのけず、体の半径の和より近づかない。狭い通路では先に入った側を通し、待ちが長くなれば引き直す・下がる・目的地を選び直す ----
function moveStep(ch, s, dt) {
  const p = ch.root.position, b = bodyOf(ch), [tx, tz] = s.path[0], gate = s.gate, contact = s.contactLast && s.path.length === 1 || s.contactFirst;
  if (gate && !(gate.user === ch && gate.f > 0.85)) { ch.waitT = (ch.waitT || 0) + dt; return 0; }
  const ag = ch.__ag; ag.x = p.x; ag.z = p.z; ag.r = b.r;
  if (!gate && (ch.waitT || 0) < 10 && doorTurn(ch, p, tx, tz)) { if (!ch.__dy) navLog(ch, 'yield', p.x, p.z); ch.__dy = 1; ch.waitT = (ch.waitT || 0) + dt; stats.waits += dt; ag.vx = ag.vz = 0; return 0; } ch.__dy = 0;
  const dist = Math.hypot(tx - p.x, tz - p.z), top = ch.speed || 2.7, decel = ch.sty?.decel || 4.5;
  const desired = Math.min(1, Math.sqrt(Math.max(0.04, 2 * decel * dist) / (top * top)));
  const rate = (ch.vf || 0) < desired ? (ch.sty?.accel || 2.2) : (ch.sty?.decelRate || 3.2);
  ch.vf = Math.max(0, Math.min(1, (ch.vf || 0) + (desired - (ch.vf || 0)) * Math.min(1, dt * rate)));
  const sp = top * ch.vf * (ch.sty?.glide ? Math.min(1, 0.2 + dist / 1.4) : 1);
  const contactFurn = contact ? (s.contactFirst ? s.exitFurn : s.use?.furn) : null;
  ch.waitDoor = null; let res = crowd.step(ag, tx, tz, sp, dt, b, { door: gate ? null : doorBlocks(ch), los: !contact && !gate, contact: contactFurn, noGrid: !!gate, noSide: contact || !!gate });
  // 進まない往復の検出：よけ合って小さく動き続けても、1.5 秒の間に次の点へ 5 cm も近づかないなら、近づかない一歩は打ち切って「待ち」として扱う（待ちが続けば、引き直す・下がる・選び直す）。2 人が向かい合ったまま左右に揺れ続けるのを防ぐ
  if (!res.blocked && !gate && !contact) { const d0 = Math.hypot(tx - p.x, tz - p.z), d1 = Math.hypot(tx - res.x, tz - res.z);
    if (s.pk !== s.path[0] || d1 < (s.bd ?? 1e9) - 0.05) { s.pk = s.path[0]; s.bd = d1; s.bt = simT; }
    else if (simT - s.bt > 1.5 && d1 >= d0 - 1e-4) res = { x: p.x, z: p.z, moved: 0, blocked: true, by: res.by }; }
  if (res.blocked) { ch.waitT = (ch.waitT || 0) + dt; stats.waits += dt; ag.vx = ag.vz = 0;
    const o0 = res.by?.ch, end0 = s.path.at(-1);   // 目的地（席でない立つ位置）に止まっている相手がいる：1 m 以内なら、そこで着いたことにする
    if (o0 && !o0.walking && s.path.length === 1 && !s.use && !gate && Math.hypot(end0[0] - p.x, end0[1] - p.z) < 1 && Math.hypot(end0[0] - o0.root.position.x, end0[1] - o0.root.position.z) < b.r + bodyOf(o0).r + 0.1) { navLog(ch, 'arrive_near', p.x, p.z); ch.waitT = 0; s.path.length = 0; return -1; }
    if (s.near && ch.waitT > 0.6 && !gate && !contact && o0 && !o0.walking && Math.hypot(end0[0] - p.x, end0[1] - p.z) < s.near) { navLog(ch, 'arrive_near', p.x, p.z); ch.waitT = 0; s.path.length = 0; return -1; }
    if (ch.waitDoor) { if (!ch.__wd) navLog(ch, 'door_wait', p.x, p.z); ch.__wd = 1; return 0; } ch.__wd = 0;
    const o = res.by?.ch;
    if (ch.waitT > 1.2 && simT >= (s.replanAt || 0) && !gate && !contact) { s.replanAt = simT + 4; const near = crowd.near(p.x, p.z, 3).filter(q => q.ch !== ch && !(q.ch.walking && q.ch.waitT < 0.5));   // 止まっている相手を一時的な障害物にして、引き直す
      const dyn = n => { const x = (n % NX + 0.5) * CS, z = ((n / NX | 0) + 0.5) * CS; for (const q of near) if ((x - q.x) ** 2 + (z - q.z) ** 2 < (q.r + b.r + 0.05) ** 2) return true; return false; };
      const end = s.path.at(-1), r = NAV.route(NW, p.x, p.z, end[0], end[1], b, { dyn, use: s.use }); if (r.ok && r.pts.length) { s.path = r.pts.slice(); s.contactLast = !!s.use; stats.replans++; navLog(ch, 'replan', p.x, p.z); } }
    // 相手が下がれない（最後の接触の区間・ゲートの中にいる、または直前に下がる場所が見つからなかった）ときは、番号に関係なくこちらが下がる
    const oc = o?.cur, oFixed = o && (oc?.contactFirst || oc?.gate || oc?.contactLast && oc?.path?.length === 1 || (o.__bf || 0) > simT - 1.5);
    if (ch.waitT > 3 && simT >= (s.backoffAt || 0) && o && !gate && !contact && (oFixed && (o.waitT || 0) > 0.5 || (o.waitT || 0) >= ch.waitT - 0.01 && (o.waitT > ch.waitT || ch.__ag.n > o.__ag.n))) {   // 待った時間が長い側を通す：短い側が脇へ下がる
      s.backoffAt = simT + 0.75;
      const dx = p.x - o.root.position.x, dz = p.z - o.root.position.z, l = Math.hypot(dx, dz) || 1;
      for (const [ux, uz] of [[-dz / l, dx / l], [dz / l, -dx / l], [dx / l, dz / l]]) {
        const q = [p.x + ux * 0.9, p.z + uz * 0.9];
        if (!NAV.segOk(NW, p.x, p.z, q[0], q[1], b) || crowd.near(q[0], q[1], b.r + 2.6).some(a => a.ch !== ch && Math.hypot(a.x - q[0], a.z - q[1]) < a.r + b.r + 0.04)) continue;
        const goal = s.goal || s.path.at(-1), next = NAV.route(NW, q[0], q[1], goal[0], goal[1], b, { use: s.use });
        if (next.ok) { s.path = [q, ...next.pts]; s.contactLast = !!s.use; s.replanAt = 0; ch.waitT = 0; stats.backoffs++; navLog(ch, 'backoff', p.x, p.z); break; }
      }
      if (ch.waitT) ch.__bf = simT; }
    if (ch.waitT > 12) { stats.giveups++; navLog(ch, 'giveup', p.x, p.z); ch.waitT = 0; s.path.length = 0; return -2; }   // 到着とは区別し、後続の着席や受け渡しを実行しない
    return 0; }
  ch.waitT = 0; ch.__wd = 0; if (s.first) s.first = false; ag.vx = (res.x - p.x) / dt; ag.vz = (res.z - p.z) / dt; p.x = res.x; p.z = res.z; return res.moved; }
function legalSpot(ch, x, z) { const b = bodyOf(ch), others = chars.filter(c => c !== ch && !c.dying && !c.hidden);
  const ok = (qx, qz) => NAV.pointOk(NW, qx, qz, b) && others.every(c => Math.hypot(c.root.position.x - qx, c.root.position.z - qz) >= bodyOf(c).r + b.r + 0.05);
  if (ok(x, z)) return [x, z]; for (let r = 0.1; r < 4; r += 0.1) for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, qx = x + Math.cos(a) * r, qz = z + Math.sin(a) * r; if (ok(qx, qz)) return [qx, qz]; } return [x, z]; }

const ARC = (u => ({ x: u.x, z: u.z, rot: u.rot, use: u }))(NW.uses['archive#0']);   // 成果物の山へ届ける位置（atr.pile の利用位置）
const ENT = { x: LAY.reception.entrance[0], z: LAY.reception.entrance[1] };   // 前庭（正面の入口の外）。臨時研究員はここから入る
function freeSeat(ch) { if (ch.seat && ch.seat.used === ch) ch.seat.used = null; ch.seat = null; }
function claim(ch, seat) { seat.home = ch; seat.used = ch; ch.seat = seat; ch.home = seat; }
const place = (ch, x, z, y, ry, sit = false) => { if (!sit) { const q = legalSpot(ch, x, z); if (Math.hypot(q[0] - x, q[1] - z) > 0.05) { stats.restored++; navLog(ch, 'restore_moved', x, z); [x, z] = q; y = fyAt(x, z); } }   // 座る席以外は、通れる空いた位置に置く
  ch.root.position.set(x, y, z); ch.ry = ry; ch.root.rotation.y = ry; };
function plan(ch) {
  const w = ch.want, p = ch.root.position; ch.applied = w; ch.steps = []; ch.cur = null; ch.kind = 'plan';
  if (Math.hypot(p.x - w.x, p.z - w.z) < 0.12) { ch.mode = w.mode; ch.act = w.act; ch.ry = w.rot; return; }
  const sit = ch.mode === 'sit';
  ch.steps.push({ fn: c => { c.mode = 'stand'; c.act = 'idle'; }, wait: sit ? 0.45 : 0 }, { path: [[w.x, w.z]], use: w.use, face: w.rot, style: true, want: w }, { fn: c => { c.mode = w.mode; c.act = w.act; }, wait: w.mode === 'sit' ? 0.3 : 0 });
}
function setWant(ch, x, z, y, rot, mode, act, use = null) { if (mode === 'stand' && !use) [x, z] = freeNear(x, z, bodyOf(ch)); const key = [x.toFixed(1), z.toFixed(1), mode, act].join('|'); if (!ch.want || ch.want.key !== key) ch.want = { key, x, z, y, rot, mode, act, use, fails: 0 }; }
function styleRoute(ch, path, from) { const r0 = styleRoute0(ch, path, from), b = bodyOf(ch); let pv = from; for (const q of r0) { if (!NAV.segOk(NW, pv[0], pv[1], q[0], q[1], b)) return path; pv = q; } return r0; }   // 歩き方で曲げた経路も、体の半径で確かめる。だめなら元の経路
function styleRoute0(ch, path, from) {   // 担当ごとの歩き方：manh＝直角に曲がる、cham＝角を最短で切る
  const st = ch.sty || {}; let pts = path.map(p => [...p]);
  if (st.manh) { const o = []; let [cx, cz] = from; for (const [x, z] of pts) { if (Math.abs(x - cx) > 0.01 && Math.abs(z - cz) > 0.01) o.push([x, cz]); o.push([x, z]); cx = x; cz = z; } pts = o; }
  if (st.cham) { const o = []; let prev = from; for (let i = 0; i < pts.length; i++) { const cur = pts[i], nx = pts[i + 1]; if (!nx) { o.push(cur); break; } const d1 = [cur[0] - prev[0], cur[1] - prev[1]], d2 = [nx[0] - cur[0], nx[1] - cur[1]], l1 = Math.hypot(...d1), l2 = Math.hypot(...d2), k = Math.min(st.cham, l1 / 2, l2 / 2);
      if (k < 0.05 || l1 < 0.05 || l2 < 0.05) { o.push(cur); prev = cur; continue; } o.push([cur[0] - d1[0] / l1 * k, cur[1] - d1[1] / l1 * k], [cur[0] + d2[0] / l2 * k, cur[1] + d2[1] / l2 * k]); prev = cur; } pts = o; }
  return pts; }
function startPath(ch, s) {   // 経路の段を歩き始めるとき、その担当の体格で経路を引く（ゲートの通過は、開いたゲートの中の直線）
  if (!s.goal && s.path.length) s.goal = [...s.path.at(-1)];
  if (s.routed || s.gate) { s.routed = true; return; } s.routed = true; const p = ch.root.position, end = s.path.at(-1), u = s.use, b = bodyOf(ch);
  const exitUse = Object.values(NW.uses).find(q => Math.hypot(q.x - p.x, q.z - p.z) < 0.15);
  const o = { use: u || undefined, exitUse };
  const startOk = NAV.pointOk(NW, p.x, p.z, b), pts = route(p.x, p.z, end[0], end[1], ch, o);
  s.partial = pts.ok === false; s.contactFirst = !startOk; s.contactLast = !!u && !s.partial;
  s.exitFurn = s.contactFirst ? exitUse?.furn : null;
  s.path = s.style && !s.contactFirst && !s.contactLast ? styleRoute(ch, pts, [p.x, p.z]) : pts.slice();
  if (s.partial && s.want) { s.want.fails = (s.want.fails || 0) + 1; ch.replanAt = simT + (s.want.fails < 3 ? 3 : 10 + Math.random() * 5); } }   // たどり着けない：行ける中で最も近い点まで歩き、3 秒後に探し直す（3 回まで）
function runSteps(ch, dt) {
  if (!ch.cur) { ch.cur = ch.steps.shift(); if (!ch.cur) { ch.walking = false; ch.v = 0; return; } ch.cur.fn && ch.cur.fn(ch); if (!ch.cur) return; }   // fn の中で段取りが差し替えられたとき（入館の途中の退館など）
  const s = ch.cur; let done = false; ch.walking = false; ch.v = 0;
  if (ch.pause > 0) { ch.pause -= dt; return; }   // 止まって首を振る・見回す（copilot、調査のサブエージェント）
  if (s.path) { if (!s.routed) startPath(ch, s);
    if (!s.path.length) done = true;
    else { const [x, z] = s.path[0], p = ch.root.position, d = Math.hypot(x - p.x, z - p.z);
      const m = d < 1e-3 ? d : moveStep(ch, s, dt);
      if (m < 0) { done = true; s.failed = m === -2; }   // 移動の断念と、近くまで着いた場合を区別する
      else if (m > 0) { ch.walking = true; ch.v = m / dt; ch.ry = Math.atan2(ch.__ag.vx, ch.__ag.vz); }   // 止まって待つ間は、歩きの動きも止まる（walking = false、v = 0）
      if (Math.hypot(x - p.x, z - p.z) < 0.02) { s.path.shift(); if (s.contactFirst) s.contactFirst = false;
        if (!s.path.length) { if (s.face != null) ch.ry = s.face; done = true; ch.walking = false; ch.v = 0; ch.vf = 0; } else if (ch.sty?.stop) { ch.pause = ch.sty.stop; ch.walking = false; ch.v = 0; } } } }
  else if (s.until) done = s.until(ch);   // 受付の列・ゲートの順番を待つ
  else { s.wait = (s.wait ?? 0) - dt; done = s.wait <= 0; }
  if (done) {
    ch.cur = null;
    if (s.partial || s.failed) {
      ch.walking = false; ch.v = 0; ch.act = 'idle';
      if (s.want) {
        ch.steps = [];
        if (!s.partial) s.want.fails = (s.want.fails || 0) + 1;
        if (ch.want === s.want) ch.replanAt = simT + (s.want.fails < 3 ? 3 : 10 + Math.random() * 5);   // 3 回失敗した後も、10〜15 秒（ずらした間隔）ごとに探し直す。向かい合った 2 人が同時に諦めて、そのまま止まり続けるのを防ぐ
      } else if ((s.retries || 0) < 2 && s.goal) {
        ch.steps.unshift({ wait: 3 }, { ...s, path: [[...s.goal]], routed: false, partial: false, failed: false, replanAt: 0, retries: (s.retries || 0) + 1 });
      } else {
        ch.steps = []; if (ch.visit) { for (const q of [RQ, XQ]) { const i = q.indexOf(ch); if (i >= 0) q.splice(i, 1); } if (RC.busy === ch) RC.busy = null; for (const L of GATE.lanes) if (L.user === ch) { L.user = null; L.want = false; } ch.visit = null; }
        if (ch.sub) { ch.stage = 'blocked'; if (ch.pendingLeave) leaveSub(ch, ch.pendingLeave); }
      }
      return;
    }
    s.after && s.after(ch);
  }
}
// 受け渡し：dest へ書類を運ぶ。相手がいれば向き合って手渡す。
function deliver(ch, dest, who, then, bubble = '') {
  ch.kind = 'job'; ch.steps = []; ch.cur = null; ch.applied = null; const p0 = ch.root.position, rc = who && who !== ch ? who : null;
  const tx = rc ? rc.root.position.x + 0.85 : dest.x, tz = rc ? rc.root.position.z + 0.15 : dest.z, face = rc ? Math.atan2(-0.85, -0.15) : dest.rot ?? Math.PI;
  ch.steps.push({ fn: c => { c.mode = 'stand'; c.act = 'carry'; c.r.doc.visible = true; c.r.sig.visible = false; c.bubbleText = bubble; }, wait: ch.mode === 'sit' ? 0.45 : 0.1 },
    { path: route(p0.x, p0.z, tx, tz), face, near: 1.3 },
    { fn: c => { c.act = 'give'; if (rc) { rc.faceUntil = clock.elapsedTime + 2.2; rc.faceTo = c.root.position; rc.recvUntil = clock.elapsedTime + 1.6; } }, wait: 0.7 },
    { fn: c => { c.r.doc.visible = false; c.r.sig.visible = true; c.act = 'idle'; c.bubbleText = ''; if (rc) { rc.r.doc.visible = true; setTimeout(() => rc.r.doc.visible = false, 1200); } else if (dest === ARC) addPile(); then && then(c); }, wait: 0.5 });
  ch.walking = false;
}
function addPile() { const n = pile.children.length - 2; if (n >= 0 && n < 14) box(0.9, 0.07, 0.7, 0xffffff, 0, 0.35 + n * 0.08, 0, pile, { mat: M([C.yel, C.org, C.blue, C.cyan][n % 4]), cast: false }); }
// ---------- サブエージェントの移動：経路探索で、前庭 → 受付 → ホール → アトリウムの順にドアを通る ----------
function parentSpot(sv, self) {
  const pc = sv.depth > 1 && subs.get(sv.parent);
  if (pc && pc.seat) return handSpot(pc, [pc.seat.x, pc.seat.z + 1.0], self);
  const c = team[sv.owner] || team.claude, p = c.root.position, home = SP[c.key]?.idle;
  // 親が持ち場の部屋にいない（カフェテリア・テラスなどで休憩中）：親を追いかけず、持ち場の机の前で書類を置く・受け取る（休憩の場所に臨時研究員が集まって詰まるのを防ぐ）
  if (home && zoneOf(p.x, p.z) !== zoneOf(home[0], home[1])) return { ...handSpot(c, [home[0], home[1]], self, home), away: true };
  return handSpot(c, [p.x + 0.85, p.z + 0.15], self); }
// 受け渡しの位置：同時に届けに来るサブエージェントが同じ点を取り合わないよう、相手の周り（0.95 m・1.5 m の円の 8 方向）の通れる点を 1 人 1 つ予約する（self.handAt）。渡し終えたら外す
function handSpot(c, base, self, center) { const p = center ? { x: center[0], z: center[1] } : c.root.position, b = bodyOf(self), room = zoneOf(base[0], base[1]), cands = [base];
  for (const r of [0.95, 1.5]) for (let k = 0; k < 8; k++) cands.push([p.x + Math.sin(k * Math.PI / 4) * r, p.z + Math.cos(k * Math.PI / 4) * r]);
  const q = cands.find(q => zoneOf(q[0], q[1]) === room && NAV.pointOk(NW, q[0], q[1], b) && !chars.some(o => o !== self && !o.dying && o.handAt && Math.hypot(o.handAt[0] - q[0], o.handAt[1] - q[1]) < 0.75)) || base;
  if (self) self.handAt = q; return { x: q[0], z: q[1], ch: c, face: Math.atan2(p.x - q[0], p.z - q[1]) }; }
const hand = (p, c) => { p.faceUntil = clock.elapsedTime + 1.8; p.faceTo = c.root.position; p.recvUntil = clock.elapsedTime + 1.2; p.r.doc.visible = true; setTimeout(() => p.r.doc.visible = false, 1000); };
// ---------- 受付と入退館（3D の演出だけ。研究の処理は演出を待たない）----------
// 入館：前庭 → 受付の列（先着順）→ 受付の前で dot と挨拶 → 入館ゲート（西）でカードをかざす → ホール → 担当の部署。
// 退館：退館ゲート（東）の待ち → カードをかざす → dot が見送る → 前庭。列は受付の前＋3 人まで。あふれた分は演出を省いて直接入る（数だけ数える）
const RQ = [], XQ = [], RLOG = [], RC = { busy: null, direct: 0, skipOut: 0, log: [] };
const RSLOT = LAY.reception.queue, QMAX = RSLOT.length, EXT = LAY.reception.exit, XWAY = LAY.reception.xway;   // 受付の前と列の位置。EXT：退館して見えなくなる位置。XWAY：列を避けて出口へ回る点
const LANE = id => GATE.lanes.find(l => l.id === id), near = (c, x, z, e = 0.15) => Math.hypot(c.root.position.x - x, c.root.position.z - z) < e;
const rcLog = (c, ev) => { RC.log.push([+simT.toFixed(2), c.sv?.id ?? c.key, ev]); if (RC.log.length > 800) RC.log.shift(); };   // 検証用の記録（画面には出さない）
const rlog = (c, kind) => { RLOG.unshift({ t: Date.now(), kind, label: c.role.label }); RLOG.length = Math.min(RLOG.length, 8); };
function go(k, x, z, face) {   // until の段の中から、目的の位置への移動を差し込む。経路は歩き始めるときに引く。たどり着けなくても移さない（待って探し直す）
  if ((k.retryAt ?? 0) > simT) return; k.retryAt = simT + 1;
  k.steps.unshift({ path: [[x, z]], face }, k.cur); k.cur = null; }
function gateTake(L, k) { if (L.user || L.f > 0.05) return L.user === k; L.user = k; return true; }   // 通路は 1 人ずつ。閉じ終わってから次の人
// 列の順番は、先頭の位置に近い順にそろえる。列に入った順のままだと、遅れて着いた前の番の人が、先に立っている後ろの番の人を追い越せずに詰まる（2026-12-06、エントランスホールの退館の列）。先頭で手続き中の人は動かさない
function qSort(Q, front, fixed) { const d = c => Math.hypot(c.root.position.x - front[0], c.root.position.z - front[1]);
  for (let i = 1; i < Q.length; i++) { const a = Q[i - 1], b = Q[i]; if (fixed(a) || fixed(b)) continue; if (d(b) < d(a) - 0.5) { Q[i - 1] = b; Q[i] = a; } } }
function queueStep(k) { if (!RQ.includes(k)) return true; qSort(RQ, RSLOT[0], c => c === RC.head); const i = RQ.indexOf(k), [x, z] = RSLOT[Math.min(i, QMAX - 1)], face = i ? Math.PI / 2 : Math.PI;
  if (!near(k, x, z, i ? 0.45 : 0.15)) { go(k, x, z, face); return false; } k.ry = face; if (i === 0 && !RC.busy) { RC.head = k; return true; } return false; }
function xqStep(k) { if (!XQ.includes(k)) return true; const L = LANE('out'); qSort(XQ, L.front, c => c === L.user); const i = XQ.indexOf(k), x = L.front[0], z = L.front[1] - 0.9 * Math.min(i, 3);   // 列の間隔 0.9 m（体格 XL の 2 人の半径の和 0.84 m より広く）
  if (!near(k, x, z, i ? 0.45 : 0.15)) { go(k, x, z, 0); return false; } k.ry = 0; return i === 0 && gateTake(L, k); }
function abortVisit(k) {   // 入退館の途中で消えるときに、列と通路を空ける
  for (const q of [RQ, XQ]) { const i = q.indexOf(k); if (i >= 0) q.splice(i, 1); } if (RC.busy === k) RC.busy = null;
  for (const L of GATE.lanes) if (L.user === k) { L.user = null; L.want = false; }
  for (const [kk, v] of RESV) if (v === k) RESV.delete(kk); if (k.seat && k.seat.used === k) k.seat.used = null; }   // 消えるときは席の予約も必ず解放する
const CARD_AT = {   // 入館証を持つ位置（キャラクターごと）。[親の部品, 親の中の位置（m）]。持ち方を直すときは、この表だけを直す
  human: r => r.hum ? [r.hum.parts.elbowR, [0, -0.3, 0.05]] : [r.armR, [0, -0.36, 0.06]],
  copilot: r => r.cop ? [r.cop.parts.armL, [0, -0.22, 0.06]] : [r.armR, [0, -0.4, 0.08]],
  grok: r => r.grk ? [r.grk.parts.holdL, [0, 0, 0.02]] : [r.armR, [0, -0.4, 0.08]],   // 左手（右手はスマートフォン）   // 耳あてから出る小さな腕（手を振る姿勢で出る）
  antigravity: r => [r.body, [0.55, 0.95, 0.3]],   // 腕が無いので、体の横に浮かべる
  codex: r => [r.armR, [0, -0.42, 0.06]],
  _: r => [r.armR, [0, -(r.P?.al ?? 0.3) - 0.03, 0.07]] };   // Claw'd 系（所長・Sonnet・Haiku・サブエージェント）は脇の腕の先
function showCardOf(k, on) { const r = k.r; if (!r.icCard && on) { const [par, off] = (CARD_AT[k.key] || CARD_AT._)(r); par.updateWorldMatrix(true, false); const ws = par.getWorldScale(new THREE.Vector3()).x || 1, g = grp(off[0] / ws, off[1] / ws, off[2] / ws, par);
    g.scale.setScalar(1 / ws); RB(0.16, 0.012, 0.11, 0xffffff, 0, 0, 0, g, 0.004); RB(0.16, 0.014, 0.03, C.blue, 0, 0.002, -0.04, g, 0.004); g.rotation.x = -1.1; r.icCard = g; }
  if (r.icCard) r.icCard.visible = on; }
function entrySteps(c, now = true) { const L = LANE('in'); if (now) RQ.push(c);   // 列の席は、作った時点で取る（同時に多く来ても列の上限を守る）
  return [
  { fn: k => { k.mode = 'stand'; k.act = 'idle'; k.visit = 'in'; if (!RQ.includes(k)) RQ.push(k); rcLog(k, 'queue'); if (!D.cur) dotCue([['wave', 1.4]], k); } },
  { until: queueStep },
  { fn: k => { RC.busy = k; rcLog(k, 'greet'); k.act = 'bow'; k.faceUntil = simT + 2.2; k.faceTo = D.ch?.root.position; dotCue(k.badge ? [['bow', 1.5], ['give', 1.5], ['happy', 1.4]] : [['bow', 1.5]], k); }, wait: 1.6 },
  ...(c.badge ? [{ fn: k => { k.act = 'idle'; k.recvUntil = simT + 1.3; k.faceUntil = simT + 2.8; }, wait: 2.8 }] : []),   // 新しい研究員は入館証を受け取る
  { fn: k => { k.act = 'idle'; RC.busy = null; } },
  { until: k => gateTake(L, k) },
  { fn: k => { RQ.splice(RQ.indexOf(k), 1); }, path: route(...RSLOT[0], ...L.front), face: Math.PI },
  { fn: k => { k.act = 'card'; showCardOf(k, true); rcLog(k, 'gate'); }, wait: 0.7 },
  { fn: k => { sfx('beep'); L.want = true; L.ok = simT; setTimeout(() => sfx('slide'), 120); }, wait: 0.45 },
  { fn: k => { showCardOf(k, false); k.act = 'idle'; }, path: [[...L.back]], gate: L, face: Math.PI },
  { fn: k => { L.user = null; L.want = false; rlog(k, '入館'); rcLog(k, 'inside'); k.badge = false; k.visit = null; } }]; }
function exitSteps(walkOut = true) { const L = LANE('out'); return [
  { fn: k => { k.mode = 'stand'; k.act = 'idle'; k.visit = 'out'; XQ.push(k); rcLog(k, 'xqueue'); } },
  { until: xqStep },
  { fn: k => { k.act = 'card'; showCardOf(k, true); }, wait: 0.7 },
  { fn: k => { sfx('beep'); L.want = true; L.ok = simT; setTimeout(() => sfx('slide'), 120); }, wait: 0.45 },
  { fn: k => { XQ.splice(XQ.indexOf(k), 1); showCardOf(k, false); k.act = 'idle'; }, path: [[...L.back]], gate: L, face: 0 },
  { fn: k => { L.user = null; L.want = false; rlog(k, '退館'); rcLog(k, 'outside'); dotCue([['bow', 1.4], ['wave', 1.3]], k); } },
  ...(walkOut ? [{ path: route(...L.back, ...XWAY) }, { path: route(...XWAY, ...EXT) }] : [])]; }
// 入退館を演出するか（再読み込みで入り直さない判定は、ここ 1 か所。将来はサーバーの状態 /api/life の値で置き換える）
const VISIT_MAX = 60;   // 開始から 60 秒より古い入退館は演出しない（もう着いている扱い）
const visitFresh = (first, startedAt) => !first && !(startedAt && Date.now() / 1000 - startedAt > VISIT_MAX);
function startEntry(ch, o = {}) {   // 前庭から入館を始める。o：{ first, startedAt, eventId, then（入館の後の段取り）}。演出しないときは false
  if (!visitFresh(o.first, o.startedAt) || RQ.length >= QMAX) return false;
  const [ex, ez] = freeNear(ENT.x, ENT.z); place(ch, ex, ez, fyAt(ex, ez), Math.PI / 2); ch.mode = 'stand'; ch.kind = 'job'; ch.cur = null; ch.applied = null; ch.visitId = o.eventId ?? null;
  ch.steps = [...entrySteps(ch), ...(o.then || [])]; return true; }
function startExit(ch, o = {}) {   // 退館を始める。o：{ walkOut（前庭まで歩く。既定 true）, then }。退館の待ちがいっぱいなら false
  if (XQ.length >= QMAX) return false; ch.kind = 'job'; ch.cur = null; ch.applied = null; ch.visitId = o.eventId ?? null;
  ch.steps = [{ fn: k => { k.mode = 'stand'; k.act = 'idle'; } }, ...exitSteps(o.walkOut ?? true), ...(o.then || [])]; return true; }
// ---- 入館ゲートの動き：フラップは 0.35 秒で開閉。開けている間は緑、閉じると赤 ----
function tickGates(dt) { for (const L of GATE.lanes) { L.f = Math.max(0, Math.min(1, L.f + (L.want ? dt : -dt) / 0.35)); const k = ease(L.f); for (const fl of L.flaps) fl.g.rotation.y = fl.open * k;
  const c = L.want ? 0x2fbf71 : 0xe5484d; if (L.lampM.color.getHex() !== c) { L.lampM.color.setHex(c); L.lampM.emissive.setHex(c); } } }

// ---------- 休憩（回 A の最小版）：実際の状態が待機のまま 5 分以上（/api/agents の since から計算）なら、layout.json の rest_spots の席へ A* で歩く ----------
const PI = Math.PI, SIT = new Set(['sofa', 'cafe_table', 'window', 'terrace_bench', 'atrium_bench']);
// 休憩の席は、家具の記録の利用位置（"場所#枠"。サーバーの assign_slots の枠の番号と同じ）から作る
const REST = {}; for (const u of Object.values(NW.uses).sort((a, b) => a.slot - b.slot)) if (u.place && (LAY.rest_spots?.spots || []).some(q => q.id === u.place)) (REST[u.place] ??= []).push([u.x, u.z, u.rot, u]);
const RESV = new Map();   // 席の予約：同じ席に 2 体は座らない
function releaseRest(ch) { if (!ch) return; for (const [k, v] of RESV) if (v === ch) RESV.delete(k); ch.rest = null; }
function assignRest(ch, a, kind) {
  const fav = (a.look?.rest?.favorite || []).filter(k => REST[k]), lounge = ['sofa', 'cafe_table', 'atrium_bench', 'terrace_bench', 'window'], order = kind === 'charger' ? ['charger'] : [...fav.sort(() => Math.random() - 0.5), ...lounge.filter(k => !fav.includes(k))];
  const outdoorOnly = a.id === 'antigravity' ? ['terrace_bench', 'sofa', 'cafe_table'] : null;   // 図書館には行かず、テラスかラウンジへ
  const b = bodyOf(ch), q = ch.root.position, h = !ch.restPlaced && (ch.home ? [ch.home.x, ch.home.z] : SP[ch.key]?.idle), p = h ? { x: h[0], z: h[1] } : q;   // 置く前（読み込み直後）は、持ち場から行けるかで確かめる（ゲートの外のロビーで暮らす grok が中の席へ置かれないように）
  for (const sp of (outdoorOnly && kind !== 'charger' ? outdoorOnly : order)) for (let i = 0; i < (REST[sp] || []).length; i++) { const [x, z, rot, u] = REST[sp][i], key = u.key; if (RESV.has(key)) continue;
    if (!ch.hidden && !NAV.route(NW, p.x, p.z, x, z, b, { use: u }).ok) { navLog(ch, b.wheels ? 'stairs' : 'unreachable', x, z); continue; }   // 接近・着席まで体格ごとに確かめ、車輪で行けない席は選ばない
    RESV.set(key, ch);
    ch.rest = { spot: sp, x, z, rot, mode: SIT.has(sp) ? 'sit' : 'stand', use: u, key }; if (!ch.restPlaced) { ch.restPlaced = true; place(ch, x, z, fyAt(x, z), rot, ch.rest.mode === 'sit'); ch.steps = []; ch.cur = null; ch.applied = null; }   // 再読み込みの直後は、歩かず席から始める
    return true; }
  return false; }
// 夜勤さん：実際の勤務表（3:00〜6:40）に合わせる。3:00〜7:00 は宿直室の机で待機、19 時台と 21 時台の最初の 20 分は休憩の席、ほかの時間は寝台で眠る。
// 寝台は宿直室の night_bed。間取りに無い間は、仮眠・充電室の空いたベッド（nap_bed）を使う。生活の演出（/api/life）には従わない
function nightRest(ch, a, d) { if (ch.working || ch.errand) return; const t = new Date((d.now ?? Date.now() / 1000) * 1000 + 9 * 3600000), m = t.getUTCHours() * 60 + t.getUTCMinutes();
  const want = m >= 180 && m < 420 ? 'desk' : (m >= 1140 && m < 1160) || (m >= 1260 && m < 1280) ? 'rest' : 'bed'; if (ch.nightWant === want && (want === 'desk' || ch.rest)) return; ch.nightWant = want; releaseRest(ch);
  if (want === 'bed') { const u = NW.uses['night_bed#0'] || Object.values(NW.uses).filter(u => u.place === 'nap_bed' && !RESV.has(u.key)).sort((p, q) => q.slot - p.slot)[0];
    if (u) { RESV.set(u.key, ch); ch.rest = { spot: u.place, x: u.x, z: u.z, rot: u.rot, mode: 'sit', use: u, key: u.key }; if (!ch.restPlaced) { place(ch, u.x, u.z, fyAt(u.x, u.z), u.rot, true); ch.steps = []; ch.cur = null; ch.applied = null; } } }
  else if (want === 'rest') assignRest(ch, a, 'rest');
  ch.restPlaced = true; idleSpot(ch); }
function updateRest(ch, a, d) { if (!ch || SHEET || DEMO) return; if (a.id === 'night') return nightRest(ch, a, d); const p = d.permanent?.[a.id] ?? d.permanent?.[(a.legacy_ids || [])[0]]; if (!p) return; const age = (d.now ?? 0) - (p.since ?? d.now ?? 0), s = p.state;
  if (ch.lifeManaged || ch.errand) return;
  const want = /quota|rate_limit|recover/.test(s) ? 'charger' : (s === 'idle' || s === 'manual_only') && age >= 300 ? 'rest' : null;
  if (ch.working) return;   // 作業中は apply が持ち場へ戻す（休憩の席は apply が解放する）
  if (!want) { if (ch.rest) { releaseRest(ch); idleSpot(ch); } return; }
  if (ch.rest && (want !== 'charger' || ch.rest.spot === 'charger')) return; releaseRest(ch); if (assignRest(ch, a, want)) idleSpot(ch); }
// 210 の部屋の組（15 室の順序つきの組）が、ゲートを通る手順も含めて行き来できるか（検証用）
function routeCheck() { const b = { r: OT.classes.M }, ok = (a, t) => NAV.route(NW, a[0], a[1], t[0], t[1], b).ok, fail = []; let n = 0;
  for (const A of ROOMS) for (const B of ROOMS) { if (A === B) continue; n++; const a = freeNear(A.x + A.w / 2, A.z + A.d / 2, b), c = freeNear(B.x + B.w / 2, B.z + B.d / 2, b), oa = OUTSIDE.has(A.id), ob = OUTSIDE.has(B.id);
    let good; if (oa === ob) good = ok(a, c); else { const L = LANE(oa ? 'in' : 'out'); good = ok(a, L.front) && ok(L.back, c); }
    if (!good) fail.push(A.id + '→' + B.id); } return { n, ok: n - fail.length, fail }; }
// 試験用：担当を (x, z) へ歩かせる。利用位置なら予約し（埋まっていれば同じ場所の別の枠）、予約は次の移動・退館で解放する
function goTo2(c, x, z, rot = 0, mode = 'stand') {
  for (const [k, v] of RESV) if (v === c && k === c.__gk) RESV.delete(k);
  let u = Object.values(NW.uses).find(q => Math.hypot(q.x - x, q.z - z) < 0.05) || null;
  if (u && RESV.has(u.key) && RESV.get(u.key) !== c) { const alt = Object.values(NW.uses).find(q => q.place && q.place === u.place && !RESV.has(q.key)); navLog(c, 'seat_taken', x, z); u = alt || null; if (!u) mode = 'stand'; }
  if (u) { RESV.set(u.key, c); c.__gk = u.key; x = u.x; z = u.z; rot = u.rot; mode = u.pose === 'sit' ? 'sit' : 'stand'; }
  c.kind = 'job'; c.cur = null; c.applied = null;
  c.steps = [{ fn: k => { k.mode = 'stand'; k.act = 'idle'; }, wait: c.mode === 'sit' ? 0.3 : 0 }, { path: [[x, z]], use: u, face: rot, style: true }, { fn: k => { k.mode = mode; } }]; }

export { CS, NX, NZ, idx, BODY, DEFB, bodyOf, rawAt, infAt, stats, NAVLOG, navLog, NAVWHY, freeNear, route, zoneOf, exactBlocked, gateBlocked, crowd, tickDoors,
  ARC, ENT, freeSeat, claim, place, plan, setWant, runSteps, deliver, parentSpot, hand, RQ, XQ, RLOG, RC, QMAX, rcLog, abortVisit, entrySteps, exitSteps,
  visitFresh, startEntry, startExit, tickGates, RESV, releaseRest, assignRest, updateRest, routeCheck, goTo2 };
