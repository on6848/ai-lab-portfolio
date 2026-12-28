// lab/core/scene.js：描画の器：配色と材質、レンダラー、場面、カメラ（CAMANGLE）、全体表示と寄り、画面の大きさの変更、毎フレームの更新（frame）。
// 担当と書き換えの規則は lab/core/OWNERS.md。元は lab/index.html の 1 つの <script type="module">（2026-12-07 に分けた）。
import './config.js';   // 評価の順番を元の 1 ファイルと同じにする（前のモジュールの評価が終わってから、このモジュールを評価する）
import * as THREE from 'three';
import { lab, nextFrame } from './state.js';
import { attachSky } from './sky.js';
import { Q, DTMAX, SHEET, $, hex, AGS, BW, BD, PUB, ROOMS, RM } from './config.js';
import { facTick } from './roundb.js';
import { ICON, setScreen, ZONES, FADE, setLeaves, fans, LEDM, wm, checklist, graphBars, pingpongBall, sheet, SUB, conv, RCP, STAT, stn, EAST, MONO } from './building.js';
import { BODY, bodyOf, stats, navLog, exactBlocked, gateBlocked, crowd, tickDoors, plan, runSteps, tickGates, zoneOf } from './movement.js';
import { chars, team, piles, goStage, tickDot, overflow, pose } from './characters.js';
import { lifePose } from './life-client.js';
import { tickArcade, playPose } from './arcade.js';
import { tickCafe, eatPose } from './cafeteria.js';
import { actOf } from './data.js?v=chatfix-1';
import { drawMon, NAVDBG } from './ui.js?v=chatfix-1';

// ---------- 配色：白基調＋アクセント。建物の外は 1 色の鮮やかな地面 ----------
const C = { floor: 0xfdfdfc, slab: 0xe9eef4, wall: 0xe3e9f0, trim: 0xd5dde6, desk: 0xf6f6f4, side: 0xbfccda, leg: 0xb4bfcc, paper: 0xfffdf6,
  blue: 0x2f7de1, cyan: 0x33b8d6, yel: 0xf2c230, org: 0xf08a3c, green: 0x62c08f, ink: 0x2a3441, off: 0xb4c2d0, wood: 0xeadfce, sky: 0xcfeaf4, ground: 0xffffff };
const mats = {};
const M = (c, e = 0) => mats[c + ':' + e] ??= Object.assign(new THREE.MeshLambertMaterial({ color: c, emissive: e ? c : 0, emissiveIntensity: e, flatShading: true }), { userData: { sh: 1 } });
const mix = (a, b, k) => new THREE.Color(a).lerp(new THREE.Color(b), k).getHex();

// ---------- 場面・カメラ・光 ----------
const cv = $('cv'), ov = $('ov');
const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
R.setPixelRatio(+Q.get('px') || Math.min(devicePixelRatio, matchMedia('(pointer:coarse)').matches ? 1.5 : 2));   // スマートフォンは 1.5 倍まで（2 倍に比べて塗る画素が 44% 少ない）
   // ?px=0.35 は、遅い環境での動作確認用（描画の解像度だけを下げる）
R.shadowMap.enabled = Q.has('shadow') ? Q.get('shadow') !== '0' : !(matchMedia('(pointer:coarse)').matches || innerWidth <= 700); R.shadowMap.type = THREE.PCFSoftShadowMap;   // 影は PC だけ。スマホ（390 px）では影の描画で fps が約 3 割下がったため切る（2026-12-06 の計測）。?shadow=0|1 で切り替えて比べられる
const S = new THREE.Scene(); S.background = new THREE.Color(C.ground);
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 300);
// 固定カメラの角度は、ここ 1 か所だけで決める（度）。端末の種類で 2 通り。?pitch=&az= の指定が優先（確認用）
const PHONE = matchMedia('(pointer:coarse)').matches;   // 読み込み時に 1 回だけ決める。幅では決めない（PC のポータルは約 374 px の iframe でも PC の角度）
const CAMANGLE = { pitch: +Q.get('pitch') || (PHONE ? 50 : 35.264), az: +Q.get('az') || (PHONE ? 35 : 45) };   // スマホ：俯角 50°・方位 35°（建物の占有 14.5%→18.6%、床が見やすい）。PC：アイソメトリック（建物が大きい）
const CD = 41.57, rad = Math.PI / 180, CAMDIR = new THREE.Vector3(Math.cos(CAMANGLE.pitch * rad) * Math.sin(CAMANGLE.az * rad), Math.sin(CAMANGLE.pitch * rad), Math.cos(CAMANGLE.pitch * rad) * Math.cos(CAMANGLE.az * rad)).multiplyScalar(CD);
const CDN = CAMDIR.clone().normalize();
const hemi = new THREE.HemisphereLight(0xffffff, 0xd8e0e8, 1.45); S.add(hemi);
const CX = BW / 2, CZ = Math.round(BD * 0.42), sun = new THREE.DirectionalLight(0xfffdf8, 1.7); sun.position.set(CX + 14, 30, CZ + 9); sun.target.position.set(CX, 0, CZ); S.add(sun.target); sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -36, right: 36, top: 36, bottom: -36, near: 1, far: 110 }); sun.shadow.mapSize.set(+Q.get('sm') || 2048, +Q.get('sm') || 2048); sun.shadow.radius = 4; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; S.add(sun);
// 日の出・日の入りと天気（sky.js）。自動の試験（webdriver）は ?time= か ?wx= を付けたときだけ動かし、画像の比較を昼の表示に固定する
const sky = !navigator.webdriver || Q.get('time') || Q.get('wx') ? attachSky(THREE, { scene: S, hemi, sun, center: [CX, 0, CZ], dist: 36, area: [-6, -6, BW + 6, BD + 12], top: 14, skip: [0, 0, BW, BD], bgMats: () => S.children.filter(m => m.geometry?.parameters?.width === 400).map(m => m.material), nightBg: '#2a3852', nightK: 0.65, indoorK: 1 }) : null; window.__sky = sky;   // indoorK：夜も屋内は昼と同じ明るさ。暗くなるのは背景と地面（屋外）だけ（代表の方針 2026-12-08「中は明るい外は暗い」）
// 在室の照明（代表の指示 2026-12-07「使ってる部屋の電気はつける！そうじゃないなら消す！」）。空の表示が動くときだけ（自動の試験の昼の画像は変えない）
//   光の色は白に近い色（彩度 15 % 以下、design/ART-DIRECTION.md）。人がいる部屋は on、0 人は off（床の色を落とす。家具が読める暗さ）。廊下・ホール・ロビーは常に on。屋外（テラス・前庭）は対象外
//   ponytail: 消灯で暗くするのは床の板だけ。家具の材質は色ごとに全部屋で共有しているため部屋ごとに落とせない。部屋ごとに暗くするなら building.js で部屋ごとの材質か頂点色にする
const LCOMMON = new Set(['atr', 'hall', 'lob', 'cpass', 'wel', 'ecor', 'emcp', 'erepo', ...ROOMS.filter(r => r.circulation).map(r => r.id)]);   // 東棟の通路と、係・木のいる 2 部屋（研究員がいなくても点灯）
const LT = sky && Q.get('occ') !== '0' ? {   /* 在室の点け消し（代表の決定 2026-12-08「在室による点け消しは採用」）。?occ=0 で止める */ t: -9, key: '', floors: null } : null;
function lightsTick(t) {
  if (!LT || t - LT.t < 1) return; LT.t = t; const night = !!sky.state.night;
  if (!LT.floors) {   // 部屋の床の板（building.js の BoxGeometry(r.w, …, r.d)、上面の材質に模様の map）を位置で探す
    LT.floors = Object.fromEntries(ROOMS.map(r => [r.id, S.children.find(m => m.userData.floor === r.id && Array.isArray(m.material))?.material[2]]));   // building.js が床の板に userData.floor（部屋 id）を付ける
  }
  const n = {};
  for (const c of chars) { if (c.dying || c.hidden || c.role?.decor) continue; const id = zoneOf(c.root.position.x, c.root.position.z); if (!id) continue; n[id] = (n[id] || 0) + 1; }
  const any = Object.keys(n).length > 0, st = Object.fromEntries(ROOMS.filter(r => !r.outdoor).map(r => [r.id, LCOMMON.has(r.id) ? (any ? 'on' : 'off') : n[r.id] ? 'on' : 'off']));   // 人がいる部屋は点灯。デスクライトだけの状態と床の光だまりは廃止（代表の指示 2026-12-09「作業を始めると電気が消えて円が出る。やめて」）
  const key = JSON.stringify(st) + night; if (key === LT.key) return; LT.key = key; window.__lights = st;
  for (const [id, s2] of Object.entries(st)) LT.floors[id]?.color.set(s2 === 'on' ? '#ffffff' : night ? '#c6c7ca' : '#e1e1e1');   // 消灯の床：夜は無彩色の約 0.56（線形。置き値）、昼は 9 割
}
const HALF = 10, Y0 = 1.0;
const view = { t: new THREE.Vector3(CX, Y0, CZ), zoom: 1 }, ease = u => u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
let tween = null, FIT = { t: new THREE.Vector3(), zoom: 1 };
const LAB_BOX = new THREE.Box3(new THREE.Vector3(0, -0.5, 0), new THREE.Vector3(BW, 3.4, BD));   // 建物の外接箱（壁・床・テラスを含む）。注視点はこの中に限る
const AXM = new THREE.Matrix4().lookAt(CAMDIR, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)), AXI = AXM.clone().invert();
const AXR = new THREE.Vector3().setFromMatrixColumn(AXM, 0), AXU = new THREE.Vector3().setFromMatrixColumn(AXM, 1);
function setCam() { cam.position.copy(view.t).add(CAMDIR); cam.zoom = view.zoom; cam.lookAt(view.t); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); }
const corners = b => { const o = []; for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) o.push(new THREE.Vector3(x, y, z)); return o; };
function extentIn(box, pts = corners(box)) {
  const ex = [1e9, -1e9, 1e9, -1e9];
  for (const c of pts) { const p = c.applyMatrix4(AXI); ex[0] = Math.min(ex[0], p.x); ex[1] = Math.max(ex[1], p.x); ex[2] = Math.min(ex[2], p.y); ex[3] = Math.max(ex[3], p.y); }
  return { w: ex[1] - ex[0], h: ex[3] - ex[2], r: AXR, u: AXU, cx: (ex[0] + ex[1]) / 2, cy: (ex[2] + ex[3]) / 2 }; }
const toPlane = p => p.clone().addScaledVector(CDN, -(p.y - Y0) / CDN.y);      // 画面上の位置を変えずに、注視点を高さ Y0 の面へ移す
const clampT = t => { const p = toPlane(t); t.set(Math.max(LAB_BOX.min.x, Math.min(LAB_BOX.max.x, p.x)), Y0, Math.max(LAB_BOX.min.z, Math.min(LAB_BOX.max.z, p.z))); return t; };
// 全体表示に収める範囲：部屋の外接箱の角（壁の高さ 3.4 m まで）。東棟を足して L 字になった建物の、部屋の無い角（北東・南東）は範囲に入れない
const ROOM_PTS = ROOMS.flatMap(r => corners(new THREE.Box3(new THREE.Vector3(r.x, -0.5, r.z), new THREE.Vector3(r.x + r.w, 3.4, r.z + r.d))));
function fitView() {   // 縦横が収まる拡大率。建物が画面の中央に来る。margin は上下左右の余白（外接箱に対する比）
  const a = innerWidth / innerHeight, e = extentIn(null, ROOM_PTS.map(q => q.clone())), m = 1.03, zw = 2 * HALF * a / (e.w * m), zh = 2 * HALF / (e.h * m);
  // スマホの縦長の画面でも、左右の端まで収める（東の端に作業ホールの席があるため、2026-12-25）
  return { t: toPlane(e.r.clone().multiplyScalar(e.cx).add(e.u.clone().multiplyScalar(e.cy))), zoom: Math.min(zw, zh), bw: e.w, bh: e.h }; }
function focusView(box, rect, zm, zfix) {   // 対象の外接箱が、見えている領域（rect）の中央 60% に収まる。zm があれば、全体表示の倍率の zm 倍（'room' は部屋が収まる倍率、上限 2）
  const W = innerWidth, H = innerHeight, e = extentIn(box), ppuK = H / (2 * HALF);
  let z = Math.min(0.6 * rect.w / (e.w * ppuK), 0.6 * rect.h / (e.h * ppuK));
  if (zm === 'room') z = Math.min(z, FIT.zoom * 2); else if (zm) z = FIT.zoom * zm;
  z = zfix ?? Math.max(FIT.zoom, Math.min(z, FIT.zoom * 3.5));
  const ppu = ppuK * z, ctr = e.r.clone().multiplyScalar(e.cx).add(e.u.clone().multiplyScalar(e.cy)), dx = rect.x + rect.w / 2 - W / 2, dy = H / 2 - (rect.y + rect.h / 2);
  return { t: clampT(ctr.sub(e.r.clone().multiplyScalar(dx / ppu)).sub(e.u.clone().multiplyScalar(dy / ppu))), zoom: z }; }
function goTo(v, instant) {
  if (instant) { tween = null; view.t.copy(v.t); view.zoom = v.zoom; setCam(); return; }
  tween = { a: { t: view.t.clone(), z: view.zoom }, b: v, t0: performance.now() }; }
function stepTween(now) { if (!tween) return; const u = Math.min(1, (now - tween.t0) / 600), k = ease(u);
  view.t.copy(tween.a.t).lerp(tween.b.t, k); view.zoom = tween.a.z + (tween.b.zoom - tween.a.z) * k; setCam(); if (u >= 1) tween = null; }
// 共通のカメラ操作（PC もスマホも、入力の処理はこれらを呼ぶ）
const ppuNow = () => innerHeight / (2 * HALF) * view.zoom;
const zoomed = () => view.zoom > FIT.zoom * 1.03;
function panBy(dx, dy) { tween = null; const k = 1 / ppuNow(); view.t.addScaledVector(AXR, -dx * k).addScaledVector(AXU, dy * k); clampT(view.t); setCam(); }
function zoomAt(sx, sy, f) { const z1 = Math.max(FIT.zoom, Math.min(FIT.zoom * 3.5, view.zoom * f)); if (z1 === view.zoom) return; tween = null;
  const k = innerHeight / (2 * HALF), a = 1 / (k * view.zoom) - 1 / (k * z1), ox = sx - innerWidth / 2, oy = sy - innerHeight / 2;
  view.t.addScaledVector(AXR, ox * a).addScaledVector(AXU, -oy * a); view.zoom = z1; clampT(view.t); setCam(); }

function resize() { const w = innerWidth, h = innerHeight, a = w / h, rel = view.zoom / (FIT.zoom || 1); R.setSize(w, h, false);
  Object.assign(cam, { left: -HALF * a, right: HALF * a, top: HALF, bottom: -HALF }); FIT = fitView();
  if (lab.focus && lab.focus.rect) goTo(focusView(lab.focus.box, lab.rectFn(), lab.focus.zm), true); else { goTo(FIT, true); } }
addEventListener('resize', () => resize());
let simT = 0;
let paperT = -1; const printerKick = () => { paperT = 0; __paper.visible = true; };

// ---------- アニメーション ----------
const clock = { last: performance.now(), get elapsedTime() { return simT; }, getDelta() { const n = performance.now(), d = (n - this.last) / 1000; this.last = n; return d; } }, v = new THREE.Vector3();
const bubbles = new Map(), markers = new Map(), tags = new Map(), wmH = [], COSP = Math.cos(CAMANGLE.pitch * rad);
let moreEl = null;
const MOB = () => document.body.classList.contains('tch');
const rayHit = (o, bb) => { let t0 = 0, t1 = 1e9; for (const a of ['x', 'y', 'z']) { const d = CDN[a]; if (Math.abs(d) < 1e-6) { if (o[a] < bb.min[a] || o[a] > bb.max[a]) return false; } else { let a0 = (bb.min[a] - o[a]) / d, a1 = (bb.max[a] - o[a]) / d; if (a0 > a1) [a0, a1] = [a1, a0]; t0 = Math.max(t0, a0); t1 = Math.min(t1, a1); if (t0 > t1) return false; } } return t1 > 0.05; };
function fadeWalls() { const o = new THREE.Vector3(); const pts = []; for (const c of chars) { if (c.dying || c.role.decor) continue; const p = c.root.position, h = c.r.top * c.root.scale.y; pts.push([p.x, p.y + 0.3, p.z], [p.x, p.y + h * 0.9, p.z]); }
  for (const f of FADE) { let occ = false; for (const q of pts) { o.set(q[0], q[1], q[2]); if (rayHit(o, f.bb)) { occ = true; break; } } if (occ !== f.occ) { f.occ = occ; for (const p of f.parts) p.m.material = occ ? p.fm : p.om; } } }
// 危険モード（lab.alarm）：WSL から応答がない間、赤い回転灯と赤い光を出し、担当の動きを止め、画面を赤にする。点滅は 2 秒に 1 回（光の刺激を避けるため、毎秒 3 回より十分遅くする）
const redL = new THREE.AmbientLight(0xff2020, 0); S.add(redL);
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const beacons = ['lead', 'dev', 'srv', 'atr', 'lob', 'ehall', 'qa', 'lit'].map(id => ROOMS.find(r => r.id === id)).filter(Boolean).map(r => {
  const g = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: 0xff3030 }), b = new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false });
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.4, 12), m), arm = new THREE.Group(); g.add(lamp, arm);
  for (const s of [0, Math.PI]) { const c = new THREE.Mesh(new THREE.ConeGeometry(0.85, 3.4, 14, 1, true).translate(0, -1.7, 0).rotateZ(Math.PI / 2), b), h = new THREE.Group(); h.rotation.y = s; h.add(c); arm.add(h); }
  g.position.set(r.x + r.w / 2, 3.1, r.z + r.d / 2); g.visible = false; S.add(g); return { g, arm }; });
function alarmTick() { const on = !!lab.alarm, s = performance.now() / 1000; redL.intensity = on ? (CALM ? 1.6 : 1.5 + 0.9 * Math.sin(s * Math.PI)) : 0;
  for (const b of beacons) { b.g.visible = on; if (on && !CALM) b.arm.rotation.y = s * 1.8; } }
function frame() {
  alarmTick();
  const rdt = Math.min(clock.getDelta(), DTMAX), dt = lab.paused || lab.alarm ? 0 : rdt; simT += dt; const t = simT; sky?.tick(rdt); lightsTick(performance.now() / 1000);
  const W = innerWidth, H = innerHeight, px = o => { v.copy(o).project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; }, ppu = ppuNow();
  sheet.n = 0; const minPx = MOB() ? 24 : 30;
  if (!SHEET) { const ags = []; for (const c of chars) { if (c.dying || c.hidden) continue; const a = c.__ag; a.x = c.root.position.x; a.z = c.root.position.z; a.r = bodyOf(c).r; if (!c.walking) { a.vx = 0; a.vz = 0; } ags.push(a); } crowd.rebuild(ags); tickDoors(dt); NAVDBG && NAVDBG(dt); }   // 回避のバケット（O(n)）とドアの状態
  for (const ch of chars) {   // 概観のとき小さくなりすぎないよう、画面上の高さの下限を保つ（寄ると基準の大きさに戻る）
    ch.root.scale.setScalar(ch.bs);   // 体は拡大しない（建物との比率を保つ）。小さすぎる担当は、足元の輪に画面上の最小の大きさを持たせる
    if (SHEET) { pose(ch, t, dt); continue; }
    if (ch.replanAt && t > ch.replanAt && ch.kind === 'plan' && !ch.cur && !ch.steps.length) { ch.replanAt = 0; ch.applied = null; }   // たどり着けなかった目的地を、時間をおいて探し直す
    if (ch.want && ch.want !== ch.applied && (!ch.cur && !ch.steps.length || ch.kind === 'plan')) plan(ch);
    runSteps(ch, dt); pose(ch, t, dt); lifePose(ch, t, dt); playPose(ch, t); eatPose(ch, t); if (ch.key === 'claude') lab.stepPose?.(ch, t, dt); lab.topicPose?.(ch, t, dt);   // 所長：いまの作業の手順を演じる（steps.js）
    if (ch.departingSeat && Math.hypot(ch.root.position.x - ch.departingSeat.x, ch.root.position.z - ch.departingSeat.z) >= bodyOf(ch).r + BODY.sub.r + 0.05) {
      if (ch.departingSeat.used === ch) ch.departingSeat.used = null;
      if (ch.seat === ch.departingSeat) ch.seat = null;
      ch.departingSeat = null;
    }
    if (ch.snapAt && t > ch.snapAt) { ch.snapAt = null; if (ch.working && ch.stg && (ch.cur || ch.steps.length)) { navLog(ch, 'giveup', ch.root.position.x, ch.root.position.z); ch.applied = null; ch.kind = 'plan'; } }   // 作業に戻るとき、20 秒以内に着かなければ経路を引き直す（持ち場へ移すことはしない）
    if (ch.working && ch.stages.length && ch.stg) { const g = ch.stg, arr = ch.kind === 'plan' && ch.applied === ch.want && !ch.cur && !ch.steps.length && ch.act === g.act;   // 段取りの巡回（到着したら所定の時間だけ作業し、次の場所へ）
      if (arr && ch.stT == null) { ch.stT = t + g.dur * (1 + ch.fat); ch.stArr = t; } if (arr && ch.stages.length > 1 && t > ch.stT) goStage(ch, (ch.si + 1) % ch.stages.length); }
    if (!ch.steps.length && !ch.cur && ch.kind === 'job') { ch.kind = 'plan'; ch.applied = null; }
    if (!ch.dying && !ch.hidden && !ch.role.off) { stats.samples++; const p = ch.root.position, ign = ch.mode === 'sit' || ch.cur?.use ? (ch.rest?.use || ch.seat?.use || ch.cur?.use)?.furn : null; if (exactBlocked(p.x, p.z, ign) || gateBlocked(ch, p.x, p.z)) { stats.pass++; if (gateBlocked(ch, p.x, p.z)) stats.gate = (stats.gate ?? 0) + 1; if (stats.first.length < 6) stats.first.push([ch.key, +p.x.toFixed(2), +p.z.toFixed(2)]); } }   // 通れないマスにいた回数（0 であること）
  }
  facTick(t, dt); EAST.tick(t); MONO.tick(t); setLeaves(dt); fadeWalls(); tickGates(dt); tickDot(t); if (!(t - (RCP.mt ?? -9) < 1) || lab.paused && Date.now() - (RCP.mw ?? 0) > 1000) { RCP.mt = t; RCP.mw = Date.now(); drawMon(); }
  tickArcade(t, dt, chars); tickCafe(t, dt, chars);
  if (pingpongBall) { const playing = chars.filter(c => c.r.paddle?.visible && c.rest?.spot === 'pingpong').length >= 2; pingpongBall.position.set(playing ? Math.sin(t * 4) * 0.8 : 0.35, playing ? 0.78 + Math.abs(Math.cos(t * 4)) * 0.2 : 0.775, playing ? Math.sin(t * 2) * 0.12 : 0.12); }
  // 席の画面：実作業のときだけ担当の色で点灯
  for (const z of [...Object.values(ZONES), SUB]) for (const s of z.seats) { const o = s.used, on = !!(o && o.real && o.mode === 'sit' && !o.walking && (o.act === 'type' || o.act === 'read')); const c = on ? o.role.acc : 0; s.screens.forEach(sc => setScreen(sc, on || !!lab.alarm, lab.alarm ? 0xd62f2f : c, t)); }
  if (benchScr.o) { const sn = team.sonnet; setScreen(benchScr.o, !!(sn && sn.real && sn.act === 'type' && !sn.walking), sn?.role.acc ?? C.org, t); }
  const nJobs = chars.filter(c => c.real && !c.dying).length;
  LEDM.forEach((m, i) => { m.emissiveIntensity = Math.sin(t * (2 + nJobs * 2) + i * 1.7) > 0.4 - nJobs * 0.12 ? 0.9 : 0.12; });
  fans.forEach((f, i) => f.rotation.y += dt * (2 + nJobs * 3 + i * 0.1));
  wm.forEach((b, i) => { const a = actOf(b.userData.k), n = a && a.working ? (a.items || []).length : 0; wmH[i] ??= 0.1; wmH[i] += (Math.max(0.08, n * 0.28) - wmH[i]) * Math.min(1, dt * 3); b.scale.y = wmH[i]; });
  const ana1 = !!team.sonnet?.real; graphBars.forEach((b, i) => { if (ana1) b.scale.y = Math.max(0.12, b.userData.h * (0.7 + 0.5 * Math.sin(t * 1.5 + i))); else b.scale.y = b.userData.h; b.scale.y *= 1 + (b.userData.pop || 0); });
  const d = new Date(); hH.rotation.z = -((d.getHours() % 12) + d.getMinutes() / 60) / 12 * Math.PI * 2; hM.rotation.z = -d.getMinutes() / 60 * Math.PI * 2;
  if (paperT >= 0) { paperT += dt; __paper.position.z = 9.25 + Math.min(paperT, 0.8) * 0.3; __paper.position.y = 1.0 - Math.max(0, paperT - 1.2) * 0.8; if (paperT > 2.2) { paperT = -1; __paper.visible = false; } }
  sheet.cells.forEach((c, i) => c.visible = i < sheet.n); checklist.ticks.forEach((tk, i) => tk.visible = i < checklist.n);
  if (!CALM) conv.items.forEach(g => { g.position.z += dt * (team.copilot?.real ? 0.35 : 0.08); if (g.position.z > conv.z1) g.position.z = conv.z0; });
  for (const a of AGS) { const m = piles[a.id]; if (!m) continue; const h = Math.min(8, team[a.id].busy?.v || 0) * 0.06; m.scale.y += (Math.max(0.001, h) - m.scale.y) * Math.min(1, dt * 4); m.visible = m.scale.y > 0.012; }
  if (STAT && stn.lamp) { const pct = STAT.pct, col = pct == null ? 0x9aa5b1 : pct < 20 ? 0xd64545 : pct < 50 ? 0xf2c230 : 0x2fb3a0, lit = pct == null ? 0 : Math.ceil(pct / 20);
    const lm = stn.lamp.material; lm.color.setHex(col); lm.emissive.setHex(col); lm.emissiveIntensity = pct == null ? 0 : 0.5 + 0.4 * Math.sin(t * (pct < 20 ? 6 : 2));
    stn.segs.forEach((sg, i) => { const on = i < lit || (pct != null && pct < 100 && i === lit && Math.sin(t * 4) > 0); sg.material.color.setHex(on ? col : 0xc9d3de); sg.material.emissive.setHex(on ? col : 0); sg.material.emissiveIntensity = on ? 0.5 : 0; });
    if (!stn.el) { stn.el = Object.assign(document.createElement('div'), { className: 'wk unk' }); stn.el.innerHTML = '<b>?</b>'; ov.append(stn.el); }   // 常時の吹き出しは出さない。未計測のときだけ、ランプの上に小さな「?」の印
    stn.el.style.display = SHEET || pct != null ? 'none' : ''; stn.el.style.setProperty('--s', '16px'); const [qx, qy] = px(stn.pos.clone().setY(stn.pos.y + 0.3)); stn.el.style.left = qx + 'px'; stn.el.style.top = qy + 'px'; }
  stepTween(performance.now()); if (Q.has('norender')) S.updateMatrixWorld(); else { R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = (frame.n = (frame.n || 0) + 1) % 2 === 1; R.render(S, cam); }   // ?norender は、描画を止めて操作の動作だけを確かめる試験用
  // 2D の重ね表示
  const tagR = [];   // 出した名札の範囲。重なる名札は出さない（拡大すると出る）
  for (const ch of chars) {
    const txt = ch.bubbleText || '';
    let el = bubbles.get(ch); if (!txt || ch.dying && !ch.bubbleText) { if (el) { el.remove(); bubbles.delete(ch); } } else { if (!el) { el = Object.assign(document.createElement('div'), { className: 'bub' }); ov.append(el); bubbles.set(ch, el); } el.textContent = txt; const [x, y] = px(ch.root.position.clone().setY(ch.root.position.y + ch.r.top * ch.root.scale.y + 0.55)); el.style.left = x + 'px'; el.style.top = y + 'px'; }
    let mk = markers.get(ch); const mkind = ch.dying || SHEET ? null : lab.alarm ? 'fail' : ch.mark || (ch.real ? 'work' : null);
    if (!mkind) { if (mk) { mk.remove(); markers.delete(ch); } } else { if (!mk) { mk = Object.assign(document.createElement('div'), { className: 'wk' }); ov.append(mk); markers.set(ch, mk); }
      // 数字は、1 体が抱える作業の件数。所長には出さない（同時に進む会話は、分身の数で見せる）。打合せは作業の件数に入れない
      mk.style.setProperty('--c', hex(ch.role.acc ?? C.blue)); const ia = mkind !== 'work' ? mkind : ({ type: 'type', read: 'read', server: 'server', point: 'mtg', meet: 'mtg', tick: 'mtg', mark: 'server', grab: 'server', put: 'type', scan: 'type' }[ch.act] || ''), cnt = mkind === 'work' && ch.key !== 'claude' ? ch.items.filter(i => i.kind !== '打合せ中').length : 0, key = mkind + ia + cnt;
      if (mk.dataset.a !== key) { mk.dataset.a = key; mk.className = 'wk' + (mkind === 'fail' ? ' fail' : mkind === 'unk' ? ' unk' : ''); mk.innerHTML = mkind === 'fail' ? '<b>!</b>' : mkind === 'unk' ? '<b>?</b>' : '<i></i>' + (ia ? `<svg viewBox="0 0 24 24">${{ type: '<path d="M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 6l-3 12"/>', read: ICON.lit, server: ICON.srv, mtg: ICON.mtg }[ia]}</svg>` : '') + (cnt > 1 ? `<em class="wn">${cnt}</em>` : ''); }
      const hpx = ch.r.top * ch.root.scale.y * ppu * COSP, sz = Math.round(Math.max(ch.sub ? 9 : 14, Math.min(MOB() ? 20 : 26, hpx * 0.5))); mk.style.setProperty('--s', sz + 'px');   // 画面上の大きさは、キャラクターの大きさに合わせて上下限の間で変える。常に頭の上。サブエージェントの下限は 9 px（作業ホールの 24 席の印が、スマホの全体表示で重ならないように）
      const [x, y0] = px(ch.root.position.clone().setY(ch.root.position.y + ch.r.top * ch.root.scale.y)), y = y0 - sz / 2 - 3;
      const cr = $('card').classList.contains('on') && !MOB() ? $('card').getBoundingClientRect() : null; mk.style.opacity = cr && x > cr.left - 16 && x < cr.right + 16 && y > cr.top - 16 && y < cr.bottom + 16 ? 0 : 1; mk.style.left = x + 'px'; mk.style.top = y + 'px'; }
    const nm = !PUB && !SHEET && ch.sub && !ch.dying && ch.sv.chat; let tg = tags.get(ch);   // 名札：サブエージェントを呼び出したチャットの名前
    if (!nm) { if (tg) { tg.remove(); tags.delete(ch); } } else { if (!tg) { tg = Object.assign(document.createElement('div'), { className: 'cht' }); ov.append(tg); tags.set(ch, tg); }
      if (tg.textContent !== nm) { tg.textContent = nm; tg.w = tg.offsetWidth; } const [x, y0] = px(ch.root.position.clone().setY(ch.root.position.y + ch.r.top * ch.root.scale.y)), y = y0 - 30, hit = tagR.some(r => Math.abs(r[0] - x) < (r[2] + tg.w) / 2 + 3 && Math.abs(r[1] - y) < 18);
      if (!hit) tagR.push([x, y, tg.w]); tg.style.visibility = hit || markers.get(ch)?.style.opacity === '0' ? 'hidden' : ''; tg.style.left = x + 'px'; tg.style.top = y + 'px'; }
  }
  for (const [ch, tg] of tags) if (!chars.includes(ch)) { tg.remove(); tags.delete(ch); }
  if (overflow && !moreEl) { moreEl = Object.assign(document.createElement('div'), { className: 'more' }); ov.append(moreEl); }
  if (moreEl) { if (!overflow) { moreEl.remove(); moreEl = null; } else { moreEl.textContent = '+' + overflow; const [x, y] = px(new THREE.Vector3(34.4, 1.0, 17.5)); moreEl.style.left = x + 'px'; moreEl.style.top = y + 'px'; } }
  if (lab.focus && lab.focus.ch && !tween && t - (lab.focus.at || 0) > 0.3) { lab.focus.at = t; lab.focus.box = new THREE.Box3().setFromObject(lab.focus.ch.root); const nv = focusView(lab.focus.box, lab.rectFn(), null, view.zoom); if (nv.t.distanceTo(view.t) > 0.35) goTo(nv); }
  const z0 = zoomed(); if (z0 !== frame.z) { frame.z = z0; cv.style.touchAction = z0 ? 'none' : 'pan-y'; }
  // 実機の描画性能を 1 回だけ記録する（開いて 15〜20 秒の平均。非公開の画面だけ、自動の試験では送らない。log/perf-real.jsonl）
  if (!PUB && !navigator.webdriver && !frame.sent) { const n = performance.now(); frame.n0 ??= n; frame.k = (frame.k || 0) + (n - frame.n0 > 15000 ? 1 : 0);
    if (n - frame.n0 > 20000) { frame.sent = 1; const gl = R.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'), gpu = e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?', ri = R.info.render;
      fetch('/api/perf', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ plan: 'lab', gpu, soft: /swiftshader|llvmpipe|software/i.test(gpu), fps: +(frame.k / 5).toFixed(1), calls: ri.calls, tris: ri.triangles, dpr: R.getPixelRatio(), w: innerWidth, h: innerHeight, ua: navigator.userAgent.slice(0, 160) }) }).catch(() => {}); } }
  nextFrame(frame);
}

export { C, mats, M, mix, cv, ov, R, S, cam, CAMANGLE, CAMDIR, HALF, view, ease, FIT, LAB_BOX, ROOM_PTS, AXI, setCam, corners, focusView, goTo, ppuNow, zoomed, panBy,
  zoomAt, resize, simT, printerKick, clock, markers, COSP, MOB, frame };
