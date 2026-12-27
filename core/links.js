// lab/core/links.js：壁を貫いて部屋どうしをつなぐ 4 つの仕掛け（2026-12-27）。経路・高さ・壁を貫く位置は layout.json の links（tools/relayout.py が作る）。
//   1 気送管：研究統括室の発着台から、学術審査室・作業ホール・文献資料室・研究開発室へ。担当が作業を始めるとカプセルが飛び、終えると戻る（失敗は赤）。サブエージェントは作業ホール。
//   2 光の導管：計算機室の電源 → データ分析・可視化室の大型ディスプレイ。バックグラウンドのタスクの実行中だけ、光の粒が流れる（粒の数は実行中の数に合わせる）。
//   3 道具のロープウェイ：道具カウンター → 東の通路の上 → 作業ホール。道具（MCP）が呼ばれると、道具の箱を載せた籠が渡り、空の籠が戻る。
//   4 料理のレーン：給湯室 → 東の通路の上 → カフェテリア。カフェテリアで食事中の住人がいる間だけ、皿が回る。
// きっかけは既存の応答のみ（/api/agents の状態の変化・bg、道具カウンターの係の最後の呼び出し、/api/life の行動）。使うのは種類・担当・数だけで、依頼の文や道具の中身は読まない。
// 画面を開いた直後の値と、古い値（stale）では動かさない。同時に多く起きたら、列にして間隔を空け、列の上限を超えた分は発着台の札に数で出す。
// 出来事が無い間も、常設の機械としてゆっくり動く（2026-12-27）：気送管は白い点検のカプセル、導管は暗い光の粒、ロープウェイは空の籠、レーンは白い皿。担当の色のカプセル・明るい粒・荷・色つきの料理は、実際の作業のときだけ出す。
// 「動きを減らす」設定（prefers-reduced-motion）では動かさず、着いた状態だけを数秒示す。経路・戸口・クリックの判定には関わらない（発着台 link.hub だけが床に立つ）。
import { nextFrame } from './state.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAY, AGB, PLACE_ROOM, SUBREG, RM, PUB } from './config.js';
import { S } from './scene.js';
import { EQP, EAST, FR, graphBars } from './building.js';

// links-calc:begin（この間の関数は DOM と three.js を使わない。tools/check_links.mjs が取り出して検査する）
const linkLen = pts => pts.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
const linkAt = (pts, s) => { for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (s <= d || i === pts.length - 1) { const t = d ? Math.max(0, Math.min(1, s / d)) : 0; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(b[0] - a[0], b[1] - a[1])]; } s -= d; } return [...pts[0], 0]; };   // 経路の距離 s の位置と向き
// /api/agents の 2 回の応答の差から、気送管の出来事を作る。prev＝前の状態（null は最初の応答）。rooms＝担当 id → 受け口のある部屋。戻り値：{ next, ev: [{ room, who, back, fail }] }
// 最初の応答と古い値（stale）では出来事を作らない。1 件の状態の変化につき、出来事は 1 件。
const tubeEvents = (prev, d, rooms) => {
  if (!d || d.stale || !d.permanent) return { next: prev, ev: [] };
  const perm = Object.fromEntries(Object.keys(rooms).map(id => [id, d.permanent[id]?.state ?? null])), subs = Object.fromEntries((Array.isArray(d.agents) ? d.agents : []).filter(a => a && a.id).map(a => [a.id, a.state])), ev = [];
  if (prev) { for (const [id, st] of Object.entries(perm)) { const p = prev.perm[id]; if (p === undefined || p === st) continue; if (st === 'working') ev.push({ room: rooms[id], who: id, back: false, fail: false }); else if (p === 'working') ev.push({ room: rooms[id], who: id, back: true, fail: st === 'error' }); }
    for (const [id, st] of Object.entries(subs)) { const p = prev.subs[id], run = st === 'running' || st === 'starting'; if (p === undefined) { if (run) ev.push({ room: 'ehall', who: 'sub', back: false, fail: false }); } else if (p !== st && (st === 'done' || st === 'failed')) ev.push({ room: 'ehall', who: 'sub', back: true, fail: st === 'failed' }); } }
  return { next: { perm, subs }, ev }; };
const bgCount = d => !d || d.stale ? 0 : (Array.isArray(d.bg?.tasks) ? d.bg.tasks : []).filter(t => t && (t.kind === 'shell' || t.kind === 'monitor')).length;   // 実行中のバックグラウンドのタスクの数（古い値は 0）
// 道具の呼び出し：係の行（name・last・kind）の last が、前に見た値より新しく、直近 5 分以内のもの。seen は書き換える。最初の取得（first）では出来事を作らない
const mcpEvents = (seen, rows, nowMs, first) => { const ev = []; for (const r of rows || []) { if (!r || !r.name || !r.last) continue; const was = seen[r.name]; seen[r.name] = r.last; if (first || was === r.last || (was && r.last < was)) continue; if (nowMs - Date.parse(r.last) < 300000) ev.push({ kind: r.kind || 'gear' }); } return ev; };
const MEALS = ['lunch', 'dinner', 'night_snack', 'morning_meeting', 'group_tea'];
const mealCount = snap => { if (!snap || !snap.characters || !(snap.now - (snap.snapshot_at ?? snap.now) < 600)) return 0; return Object.values(snap.characters).filter(c => c && MEALS.includes(c.activity) && c.to_room === 'cafe' && snap.now >= c.arrive_at && snap.now < c.ends_at).length; };   // カフェテリアで食事中の住人の数（10 分より古い値は 0）
const QMAX = 5;   // 列の上限。超えた分は数で示す
const enqueue = (queue, evs) => { let over = 0; for (const e of evs) { if (queue.length < QMAX) queue.push(e); else over++; } return over; };
// links-calc:end

const CF = LAY.links, CALM = matchMedia('(prefers-reduced-motion: reduce)').matches, OK = !!(CF && CF.tubes && CF.conduit && CF.ropeway && CF.lane);
const st = { prev: null, q: [], caps: [], more: 0, moreT: 0, bg: 0, meals: 0, seen: {}, first: true, rq: [], rope: null, lastLaunch: 0 };
let api = { linksAgents() { }, linksLife() { }, linksState: st };
if (OK) {
  const WH = 0xffffff, INK = 0x2e3640, m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v3 = new THREE.Vector3(), sc = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  const seg = (a, b, y, r, n = 8) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]); return new THREE.CylinderGeometry(r, r, d, n, 1, true).rotateX(Math.PI / 2).rotateY(Math.atan2(b[0] - a[0], b[1] - a[1])).translate((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2); };
  const bx = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
  const glass = [], solid = [], dark = [];
  const frame = ([x, z, horiz], y, w, h) => { const t = 0.05, L = 0.34;   // 壁を貫く所の枠（小窓）。horiz＝壁が東西に延びる
    for (const [dw, dh, ow, oh] of [[w + 2 * t, t, 0, h / 2 + t / 2], [w + 2 * t, t, 0, -h / 2 - t / 2], [t, h, w / 2 + t / 2, 0], [t, h, -w / 2 - t / 2, 0]]) solid.push(horiz ? bx(dw, dh, L, x + ow, y + oh, z) : bx(L, dh, dw, x, y + oh, z + ow)); };
  // --- 1 気送管
  const TB = CF.tubes, ty = TB.y, [hx, hz] = FR['link.hub'] ? [FR['link.hub'].x, FR['link.hub'].z] : TB.hub, LINES = TB.lines.map(l => ({ ...l, len: linkLen(l.pts) })), STOP = {};
  const ring = (pts, y, r, step) => { const n = linkLen(pts); for (let q = step / 2; q < n; q += step) { const [x, z, hd] = linkAt(pts, q); solid.push(new THREE.CylinderGeometry(r, r, 0.05, 10, 1, true).rotateX(Math.PI / 2).rotateY(hd).translate(x, y, z)); } };   // 管の継ぎ目の輪（管の位置を見分けやすくする）
  for (const l of LINES) { l.pts.slice(1).forEach((p, i) => glass.push(seg(l.pts[i], p, ty, 0.09))); ring(l.pts, ty, 0.1, 1.6); for (const o of l.openings) frame(o, ty, 0.26, 0.26);
    for (const s of l.stops) { STOP[s.room] = { line: l, s: s.s }; const [x, z] = linkAt(l.pts, s.s); solid.push(bx(0.3, 0.26, 0.3, x, ty, z)); dark.push(bx(0.32, 0.05, 0.32, x, ty - 0.15, z)); } }
  { const fy = RM.lead?.floor_h ?? 0; solid.push(bx(0.42, 0.85, 0.42, hx, fy + 0.425, hz), bx(0.5, 0.3, 0.5, hx, ty, hz)); dark.push(bx(0.46, 0.05, 0.46, hx, fy + 0.87, hz)); glass.push(new THREE.CylinderGeometry(0.07, 0.07, ty - fy - 1.05, 8, 1, true).translate(hx, (ty + fy + 0.75) / 2, hz)); }   // 発着台（link.hub）と立ち上がりの管
  const AGROOM = Object.fromEntries(Object.values(AGB).filter(a => STOP[PLACE_ROOM[a.place]]).map(a => [a.id, PLACE_ROOM[a.place]]));   // 担当 → 受け口のある部屋（その部屋に机のある担当）
  const whoCol = w => new THREE.Color(w === 'sub' ? (SUBREG?.color ?? AGB.claude?.color ?? '#d97757') : (AGB[w]?.color ?? '#789cb7')).getHex();
  // --- 2 光の導管
  const CD = CF.conduit, cLen = linkLen(CD.pts); CD.pts.slice(1).forEach((p, i) => glass.push(seg(CD.pts[i], p, CD.y, 0.07))); for (const o of CD.openings) frame(o, CD.y, 0.22, 0.22);
  { const a = CD.pts[0], b = CD.pts.at(-1); dark.push(bx(0.26, 0.5, 0.26, a[0], CD.y - 0.22, a[1]), bx(0.26, 0.3, 0.26, b[0], CD.y - 0.1, b[1])); }
  // --- 3 道具のロープウェイ（索は 2 本。端は壁から出した腕木の滑車）
  const RP = CF.ropeway, rLen = linkLen(RP.pts), rHead = Math.atan2(RP.pts[1][0] - RP.pts[0][0], RP.pts[1][1] - RP.pts[0][1]);
  for (const dz of [-0.11, 0.11]) dark.push(seg([RP.pts[0][0], RP.pts[0][1] + dz], [RP.pts[1][0], RP.pts[1][1] + dz], RP.y, 0.012, 5));
  for (const p of RP.pts) { dark.push(new THREE.CylinderGeometry(0.14, 0.14, 0.05, 12).translate(p[0], RP.y, p[1])); solid.push(bx(0.08, 0.3, 0.08, p[0], RP.y + 0.18, p[1])); }
  for (const o of RP.openings) frame(o, RP.y - 0.18, 0.5, 0.56);
  // --- 4 料理のレーン（往復 2 本の細い板）
  const LN = CF.lane, lw = LN.width ?? 0.26, [la, lb] = LN.pts, lLen = Math.hypot(lb[0] - la[0], lb[1] - la[1]), lDir = Math.sign(lb[0] - la[0]) || 1;
  for (const dz of [0, lw]) solid.push(bx(lLen, 0.03, 0.2, (la[0] + lb[0]) / 2, LN.y - 0.03, la[1] + dz)); for (const p of [la, lb]) solid.push(bx(0.24, 0.03, lw + 0.2, p[0] + (p === la ? -lDir : lDir) * 0.1, LN.y - 0.03, p[1] + lw / 2));
  for (const o of LN.openings) frame([o[0], o[1] + lw / 2, o[2]], LN.y + 0.05, lw + 0.3, 0.26);
  const lanePos = s => { const P = 2 * lLen; s = ((s % P) + P) % P; return s < lLen ? [la[0] + lDir * s, la[1]] : [lb[0] - lDir * (s - lLen), la[1] + lw]; };
  // --- 動かない部品：材質ごとに 1 つのメッシュ（3 回の描画）
  const add = (gs, mat) => { const m = new THREE.Mesh(mergeGeometries(gs.map(g => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); return q; })), mat); m.userData.dyn = 1; S.add(m); return m; };
  add(glass, new THREE.MeshLambertMaterial({ color: 0x8fd0e8, transparent: true, opacity: 0.42, depthWrite: false, side: THREE.DoubleSide })).renderOrder = 2;
  add(solid, new THREE.MeshLambertMaterial({ color: WH, flatShading: true, side: THREE.DoubleSide })); add(dark, new THREE.MeshLambertMaterial({ color: INK, flatShading: true }));
  // --- 動く部品：InstancedMesh（カプセル 8、光の粒 12、籠と荷 1 ずつ、皿 6）。数が 0 のときは描かない
  const inst = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.userData.dyn = 1; m.frustumCulled = false; m.count = 0; S.add(m); return m; };
  const capM = inst(new THREE.CapsuleGeometry(0.082, 0.26, 3, 8).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ flatShading: true, transparent: true }), 8); capM.renderOrder = 3;   // 管のガラス（renderOrder 2）より後に描き、ガラスの水色で色がくすまないようにする（2026-12-27。寄りの画像で、カプセルの色が見分けにくかった）
  const dotM = inst(new THREE.IcosahedronGeometry(0.06, 0), new THREE.MeshBasicMaterial({ color: 0xffe08a }), 12);
  const gonM = inst(mergeGeometries([bx(0.34, 0.04, 0.3, 0, -0.42, 0), bx(0.34, 0.16, 0.03, 0, -0.34, 0.15), bx(0.34, 0.16, 0.03, 0, -0.34, -0.15), bx(0.03, 0.16, 0.3, 0.17, -0.34, 0), bx(0.03, 0.16, 0.3, -0.17, -0.34, 0), bx(0.03, 0.4, 0.03, 0, -0.2, 0), bx(0.05, 0.05, 0.26, 0, 0, 0)]), new THREE.MeshLambertMaterial({ color: 0xd9bc79, flatShading: true }), 1);
  const cargoM = inst(new THREE.BoxGeometry(0.22, 0.18, 0.2), new THREE.MeshLambertMaterial({ flatShading: true }), 1);
  const plateM = inst(mergeGeometries([new THREE.CylinderGeometry(0.1, 0.07, 0.025, 12), new THREE.SphereGeometry(0.055, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 0.012, 0)]), new THREE.MeshLambertMaterial({ flatShading: true }), 6);
  const KCOL = { book: 0x789cb7, mail: 0xcf9c86, calendar: 0xe5484d, lens: 0x2aa38a, palette: 0x8957e5, box: 0x5a7ff0, gear: 0x9aa5b1 }, PCOL = [0xf2c230, 0xe39b7d, 0x9cc96b, 0xffffff, 0xd1495b, 0xf2c230];
  // 列の上限を超えた件数の札（発着台の上）
  const more = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); sp.scale.set(0.8, 0.4, 1); sp.position.set(hx, ty + 0.55, hz); sp.renderOrder = 20; sp.visible = false; S.add(sp);
    return { set(n) { sp.visible = n > 0; if (!n || sp.n === n) return; sp.n = n; const g = c.getContext('2d'); g.clearRect(0, 0, 128, 64); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(2, 6, 124, 52, 14); g.fill(); g.fillStyle = '#1d232b'; g.font = '700 34px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('+' + n, 64, 34); t.needsUpdate = true; } }; })();
  const put = (mesh, i, x, y, z, ry = 0, k = 1) => { q4.setFromAxisAngle(UP, ry); m4.compose(v3.set(x, y, z), q4, sc.set(k, k, k)); mesh.setMatrixAt(i, m4); };
  const SPEED = 5, HOLD = 6;   // カプセルの速さ（m/s）と、着いた後に受け口で見せる秒数
  api.linksAgents = d => { const r = tubeEvents(st.prev, d, AGROOM); st.prev = r.next; st.bg = bgCount(d); const over = enqueue(st.q, r.ev.filter(e => STOP[e.room])); if (over) { st.more += over; st.moreT = performance.now(); } };
  api.linksLife = snap => { st.meals = mealCount(snap); };
  // --- 導管の受け側：宙に浮く立体の棒グラフ（4 × 4 本）、受け口の玉、飛ぶ光（描画は 5 回）
  const A = RM[CD.to], HX = A.x + A.w * 0.52, HZ = A.z + A.d * 0.59, HY = 1.8, end = CD.pts.at(-1), HG = { orb: 0, fly: [], n: 0, on: 0, h: Array.from({ length: 16 }, (_, i) => 0.14 + (i * 7 % 5) * 0.05) }, hol = new THREE.Group(), hc = new THREE.Color(), COLD = new THREE.Color(0x2f9ed8), WARM = new THREE.Color(0xffa31a);
  const glow = o => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, ...o }), put1 = (g, m, p) => { const q = new THREE.Mesh(g, m); q.userData.dyn = 1; p.add(q); return q; }; hol.position.set(HX, HY, HZ); hol.userData.dyn = 1; S.add(hol);
  const plate = put1(new THREE.CylinderGeometry(0.86, 0.86, 0.03, 28), glow({ color: 0x8fd0e8, opacity: 0.55 }), hol), beam = put1(new THREE.CylinderGeometry(0.82, 0.34, HY - 0.05, 28, 1, true).translate(0, -HY / 2, 0), glow({ color: 0x8fd0e8, opacity: 0.16, side: THREE.DoubleSide }), hol), orb = put1(new THREE.IcosahedronGeometry(0.15, 1), glow({ color: 0x7fa3b8, opacity: 0.9 }), S); orb.position.set(end[0], CD.y + 0.02, end[1] + 0.16);
  const colM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 1, 0.22).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ flatShading: true }), 16); colM.userData.dyn = 1; colM.frustumCulled = false; hol.add(colM); const flyM = inst(new THREE.IcosahedronGeometry(0.09, 0), new THREE.MeshBasicMaterial({ color: 0xffe08a }), 6), at16 = j => [(j % 4 - 1.5) * 0.3, (Math.floor(j / 4) - 1.5) * 0.3];
  function hologram(t, dt) { HG.on += ((st.bg ? 1 : 0) - HG.on) * Math.min(1, dt * 2); HG.orb = Math.max(0, HG.orb - dt * 1.8); if (!CALM) hol.rotation.y += dt * (0.15 + HG.on * 0.45); const c = Math.cos(hol.rotation.y), s = Math.sin(hol.rotation.y);
    HG.fly = HG.fly.filter(f => { if (t - f.t0 < 0.9) return true; HG.h[f.j] = Math.min(1.05, HG.h[f.j] + (st.bg ? 0.34 : 0.16)); return false; }); flyM.count = HG.fly.length;
    HG.fly.forEach((f, i) => { const u = (t - f.t0) / 0.9, [ax, az] = at16(f.j), x = HX + ax * c + az * s, z = HZ - ax * s + az * c; put(flyM, i, end[0] + (x - end[0]) * u, CD.y + (HY + HG.h[f.j] - CD.y) * u + Math.sin(u * Math.PI) * 0.6, end[1] + (z - end[1]) * u); }); if (flyM.count) flyM.instanceMatrix.needsUpdate = true;
    for (let j = 0; j < 16; j++) { const lo = 0.12 + (j * 7 % 5) * 0.045; HG.h[j] += (lo - HG.h[j]) * Math.min(1, dt * 0.12); const [x, z] = at16(j); m4.makeScale(1, HG.h[j], 1).setPosition(x, 0.02, z); colM.setMatrixAt(j, m4); colM.setColorAt(j, hc.copy(COLD).lerp(WARM, HG.on)); } colM.instanceMatrix.needsUpdate = true; colM.instanceColor.needsUpdate = true;
    for (const m of [plate, beam]) m.material.color.copy(COLD).lerp(WARM, HG.on * 0.8); beam.material.opacity = 0.16 + HG.on * 0.08 + HG.orb * 0.06; orb.material.color.copy(COLD).lerp(WARM, HG.on); orb.scale.setScalar(0.85 + HG.orb * 0.9); for (const b of graphBars) b.userData.pop = Math.max(0, (b.userData.pop || 0) - dt * 0.5); }
  let last = performance.now();
  (function loop() { const now = performance.now(), t = now / 1000, dt = Math.min(0.1, (now - last) / 1000); last = now;
    // 道具の呼び出し（道具カウンターの係の行から）
    if (EAST.mcp) { const ev = mcpEvents(st.seen, (EAST.clerks || []).map(c => c.row).filter(Boolean), Date.now(), st.first); st.first = false; enqueue(st.rq, ev); }
    // 1 気送管：列から 0.7 秒おきに 1 個ずつ出す
    if (st.q.length && st.caps.length < 8 && t - st.lastLaunch > 0.7) { const e = st.q.shift(), sp = STOP[e.room]; st.lastLaunch = t; st.caps.push({ line: sp.line, s0: e.back ? sp.s : 0, s1: e.back ? 0 : sp.s, t0: t, dur: CALM ? 0 : sp.s / SPEED, c: e.fail ? 0xe5484d : whoCol(e.who) }); }
    else if (!CALM && !st.q.length && !st.caps.length && t - st.lastLaunch > 6) { if (st.idleBack) { st.caps.push({ ...st.idleBack, t0: t }); st.idleBack = null; } else { const ks = Object.keys(STOP), sp = STOP[ks[st.idleN = ((st.idleN ?? -1) + 1) % ks.length]], c = { line: sp.line, s0: 0, s1: sp.s, dur: sp.s / (SPEED / 2), c: 0xffffff }; st.caps.push({ ...c, t0: t }); st.idleBack = { ...c, s0: sp.s, s1: 0 }; } st.lastLaunch = t; }   // 点検の白いカプセル：半分の速さで、受け口を順に往復する
    st.caps = st.caps.filter(c => t - c.t0 < c.dur + (CALM ? HOLD : 0.6)); capM.count = st.caps.length;
    st.caps.forEach((c, i) => { const u = c.dur ? Math.min(1, (t - c.t0) / c.dur) : 1, [x, z, hd] = linkAt(c.line.pts, c.s0 + (c.s1 - c.s0) * u); put(capM, i, x, ty, z, hd); capM.setColorAt(i, col.set(c.c)); });
    if (capM.count) { capM.instanceMatrix.needsUpdate = true; if (capM.instanceColor) capM.instanceColor.needsUpdate = true; }
    if (st.more && now - st.moreT > 8000) st.more = 0; more.set(st.more);
    // 2 光の導管：実行中の数 × 3 個（上限 12）
    const nd = st.bg ? Math.min(12, st.bg * 3) : CALM ? 0 : 3; dotM.count = nd; dotM.material.color.set(st.bg ? 0xffe08a : 0x7fa3b8); st.cd = (st.cd ?? 0) + (CALM ? 0 : dt * (st.bg ? 1.6 : 0.5)); for (let i = 0; i < nd; i++) { const [x, z] = linkAt(CD.pts, (st.cd + i * cLen / nd) % cLen); put(dotM, i, x, CD.y, z); } if (nd) dotM.instanceMatrix.needsUpdate = true;
    // 2b 導管の受け側（データ分析・可視化室）：粒が 1 個届くたびに、受け口の玉が光り、光が部屋の中央へ飛んで、宙に浮く立体の棒グラフの 1 本を伸ばす。壁のグラフの棒も 1 本はねる
    if (nd && !CALM) { const n = Math.floor(st.cd * nd / cLen); if (st.cdN != null && st.cdNd === nd && n > st.cdN) { HG.orb = 1; const j = Math.floor(Math.random() * 16); HG.fly.push({ j, t0: t }); if (HG.fly.length > 6) HG.fly.shift(); const b = graphBars[HG.n++ % graphBars.length]; if (b) b.userData.pop = st.bg ? 0.5 : 0.25; } st.cdN = n; st.cdNd = nd; }
    hologram(t, dt);
    // 3 ロープウェイ：1 件ずつ。行きは荷を載せ、着いて 1 秒待ち、空で戻る
    // 待機中は空の籠がゆっくり往復する。呼び出しが来たら、籠を道具カウンターへ戻してから荷を載せる
    if (!st.rope && !CALM) { const r = st.idle ??= { s: 0, d: 1 }; if (st.rq.length) r.s = Math.max(0, r.s - dt * 4); else { r.s += r.d * dt * 0.35; if (r.s >= rLen) { r.s = rLen; r.d = -1; } else if (r.s <= 0) { r.s = 0; r.d = 1; } }
      const [x, z] = linkAt(RP.pts, r.s); put(gonM, 0, x, RP.y, z + Math.sin(t * 1.4) * 0.02, rHead); gonM.count = 1; gonM.instanceMatrix.needsUpdate = true; }
    if (!st.rope && st.rq.length && !(st.idle?.s > 0)) { st.rope = { ...st.rq.shift(), t0: t }; st.idle = null; }
    if (st.rope) { const T1 = rLen / 1.3, u = t - st.rope.t0, s = CALM ? rLen : u < T1 ? u * 1.3 : u < T1 + 1 ? rLen : rLen - (u - T1 - 1) * 1.3, full = CALM || u < T1 + 0.5; if (u > (CALM ? HOLD : 2 * T1 + 1)) { st.rope = null; gonM.count = cargoM.count = 0; }
      else { const [x, z] = linkAt(RP.pts, Math.max(0, s)), sw = CALM ? 0 : Math.sin(t * 2.2) * 0.04; put(gonM, 0, x, RP.y, z + sw, rHead); gonM.count = 1; gonM.instanceMatrix.needsUpdate = true; cargoM.count = full ? 1 : 0; if (full) { put(cargoM, 0, x, RP.y - 0.31, z + sw, rHead); cargoM.setColorAt(0, col.set(KCOL[st.rope.kind] ?? KCOL.gear)); cargoM.instanceMatrix.needsUpdate = true; cargoM.instanceColor.needsUpdate = true; } } }
    // 4 料理のレーン：食事中の人数 × 2 枚（上限 6）
    const np = st.meals ? Math.min(6, st.meals * 2) : CALM ? 0 : 3; plateM.count = np; st.ln = (st.ln ?? 0) + (CALM ? 0 : dt * (st.meals ? 0.5 : 0.18)); for (let i = 0; i < np; i++) { const [x, z] = lanePos(st.ln + i * 2 * lLen / np); put(plateM, i, x, LN.y, z); plateM.setColorAt(i, col.set(st.meals ? PCOL[i] : 0xffffff)); } if (np) { plateM.instanceMatrix.needsUpdate = true; plateM.instanceColor.needsUpdate = true; }
    nextFrame(loop); })();
  // --- クリックで出る名前と説明（経路の上の細い箱）
  const eqAlong = (id, name, zone, pts, y, note) => pts.slice(1).forEach((p, i) => { const a = pts[i]; EQP.push({ id: id + (i || ''), name, zone, box: new THREE.Box3(new THREE.Vector3(Math.min(a[0], p[0]) - 0.12, y - 0.15, Math.min(a[1], p[1]) - 0.12), new THREE.Vector3(Math.max(a[0], p[0]) + 0.12, y + 0.15, Math.max(a[1], p[1]) + 0.12)), note }); });
  for (const l of LINES) eqAlong('tube-' + l.id, '気送管', 'lead', l.pts, ty, () => `研究統括室の発着台から、${l.stops.map(s => RM[s.room]?.name ?? s.room).join('と')}へ通じる管。担当が作業を始めると担当の色のカプセルが飛び、終えると戻る。失敗は赤。白いカプセルは、作業が無い間の点検。` + (st.more ? `いま列に入りきらない出来事が ${st.more} 件ある。` : ''));
  eqAlong('conduit', '光の導管', CD.to, CD.pts, CD.y, () => `計算機室の電源からデータ分析・可視化室の大型ディスプレイへ通じる管。バックグラウンドのタスクの実行中は、明るい光の粒が速く流れる。粒が届くと、部屋の中央に浮く立体の棒グラフが伸びる。いま実行中は ${st.bg} 件。`);
  eqAlong('ropeway', '道具のロープウェイ', RP.to, RP.pts, RP.y - 0.2, () => `道具カウンターから東の通路の上を渡り、作業ホールへ道具を運ぶ。道具（MCP）が呼ばれると、道具の箱を載せた籠が渡り、空の籠が戻る。呼び出しが無い間は、空の籠がゆっくり往復する。` + (PUB ? '' : `待ちは ${st.rq.length} 件。`));
  eqAlong('lane', '料理のレーン', LN.to, [la, lb], LN.y, () => `給湯室から東の通路の上を通り、カフェテリアへ皿を運ぶレーン。カフェテリアで食事中の住人がいる間は料理の皿が、いない間は白い皿がゆっくり回る。いま食事中は ${st.meals} 人。`);
}
export const linksAgents = d => api.linksAgents(d), linksLife = s => api.linksLife(s), linksState = st;
export { tubeEvents, bgCount, mcpEvents, mealCount, linkAt, linkLen };
