// lab/core/characters.js：キャラクター：造形（担当ごと・サブエージェント・dot）、生成と配置、姿勢と動き（settle・lie を含む）、新しい研究員の歓迎、見本の並べ表示（?sheet）。
// 担当と書き換えの規則は lab/core/OWNERS.md。元は lab/index.html の 1 つの <script type="module">（2026-12-07 に分けた）。
import './movement.js';   // 評価の順番を元の 1 ファイルと同じにする（前のモジュールの評価が終わってから、このモジュールを評価する）
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Q, PUB, DEMO, SHEET, hexOf, AGS, AGB, DECOR, SUBREG, LAY, NW, PLACE_ROOM } from './config.js';
import { C, mats, M, S, HALF, goTo, simT, markers } from './scene.js';
import { lab } from './state.js';
import { rbg, bxg, blob, box, grp, P, RB, codeBox, setScreen, cup, fyAt, checklist, sheet, SUB, RCP, worldKids } from './building.js';
import { BODY, bodyOf, freeNear, route, freeSeat, claim, place, setWant, parentSpot, hand, RQ, XQ, RLOG, RC, QMAX, rcLog, abortVisit, entrySteps, exitSteps,
  startEntry } from './movement.js';
import { state, refreshChip } from './data.js?v=chatfix-1';
import { sfx } from './ui.js?v=chatfix-1';

// 置く（再読み込みの復元・入口・席）。座る席以外で通れない位置や他の担当と重なる位置なら、最も近い通れる空いた位置へ移す
let AGN = 0;   // 回避の相手の通し番号（待ち時間が同じときの順番。同じ種類のサブエージェントどうしでも決まる）
const CSCALE = 1.2;                // キャラクターの基準の拡大（読みやすさ優先の様式化。建物の実寸には合わせない）
let HM = null; try { HM = await import('../human.js'); } catch (e) { HM = null; }   // 人の造形（別担当）。無ければ従来の形
let CM = null; try { CM = await import('../copilot.js'); } catch (e) { CM = null; }   // Copilot の造形（別担当）。無ければ従来の形
let DM = null; try { DM = await import('../dot.js'); } catch (e) { DM = null; }   // 受付の dot の造形。無ければ簡単な雲形
let GM = null; try { GM = await import('../grok.js'); } catch (e) { GM = null; }   // 広報 Grok の造形（LAB-SPEC-grok.md）。無ければ従来の形

// ---------- キャラクター：担当は登録表（agents.json）の look から作る。シルエットと動きで見分ける ----------
const NAVY = 0x141a3a, DOT = 0x5a7ff0;
const shade = (c, k) => new THREE.Color(c).multiplyScalar(k).getHex();
const MP = c => mats['p' + c] ??= Object.assign(new THREE.MeshPhongMaterial({ color: c, shininess: 80, specular: 0x666666, flatShading: true }), { userData: { sh: 1 } });   // 少しつや（実装）
const E = (o, k, v, kk) => { o[k] += (v - o[k]) * kk; };
const ROLES = {};
for (const a of AGS) ROLES[a.id] = { label: `${a.name}${a.service ? '（' + a.service.split('（')[0] + '）' : ''}`, job: a.role, home: PLACE_ROOM[a.place] ?? a.place, acc: hexOf(a.color), sc: a.look?.size ?? 1, a };
ROLES.human = { label: PUB ? '研究者' : '研究者（人）', job: '判断・方針', home: 'lead', sc: 0.98 };
const DOTREG = DECOR.find(d => d.id === 'dot'); if (DOTREG) { ROLES.dot = { label: '受付（dots・青）', job: '来訪の案内', sc: 1, acc: 0x5ea8ef, recep: true }; ROLES.dotsec = { label: '秘書（dots・白）', job: 'メール・予定・就活の秘書', sc: 1, acc: 0xc3ccd8, recep: true }; }   // 青：受付（自動の演出）。白：秘書。白の稼働状況は data.js が /api/agents の permanent.dot（dots の自己申告）から入れる

function rig() { const root = new THREE.Group(), body = grp(0, 0, 0, root), head = grp(0, 0.5, 0, body), armL = grp(-0.3, 0.6, 0, body), armR = grp(0.3, 0.6, 0, body), hold = grp(0, 0.5, 0.42, body);
  const sh = blob(0, 0, 0, 0.9, 0.9, root); return { root, body, head, armL, armR, legs: [], hold, sh, sig: grp(0, 0, 0, body) }; }
const leg = (r, x, y, z, s) => { const g = grp(x, y, z, r.body); g.userData.s = s; r.legs.push(g); return g; };
function bake(g) {   // 動かない部品を、材質ごとに 1 メッシュへ（描画回数を減らす）
  const bag = new Map(); for (const m of [...g.children]) { if (!m.isMesh) continue; m.updateMatrix(); let e = bag.get(m.material.uuid); if (!e) bag.set(m.material.uuid, e = { mat: m.material, gs: [] });
    const q = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); q.deleteAttribute('uv'); q.applyMatrix4(m.matrix); e.gs.push(q); g.remove(m); }
  for (const e of bag.values()) { const mm = new THREE.Mesh(mergeGeometries(e.gs), e.mat); mm.castShadow = true; g.add(mm); } }
// 同じ会社（anthropic）の 3 体は、Claw'd の基本の形（横長の箱、四角い黒目、脇の腕、脚）を共通にし、体型で分ける。
const FAM = {
  opus: { w: 0.98, h: 0.5, d: 0.7, r: 0.12, ll: 0.26, lw: 0.26, legs: [[-0.34, -0.17], [0.34, -0.17], [-0.34, 0.17], [0.34, 0.17]], ew: 0.12, eh: 0.17, eg: 0.23, ey: 0.62, aw: 0.18, al: 0.3, ay: 0.72, plate: 1 },
  sonnet: { w: 0.5, h: 0.6, d: 0.36, r: 0.06, ll: 0.55, lw: 0.08, legs: [[-0.15, -0.1], [0.15, -0.1], [-0.15, 0.1], [0.15, 0.1]], ew: 0.07, eh: 0.14, eg: 0.11, ey: 0.66, aw: 0.08, al: 0.34, ay: 0.78, sheen: 1 },
  haiku: { w: 0.96, h: 0.82, d: 0.76, r: 0.32, ll: 0.2, lw: 0.22, legs: [[-0.23, 0], [0.23, 0]], ew: 0.23, eh: 0.3, eg: 0.23, ey: 0.56, aw: 0.12, al: 0.18, ay: 0.55, glint: 1 } };
for (const f of Object.values(FAM)) f.H = f.ll + f.h + (f.plate ? 0.1 : 0);
function buildFam(c, Pm) {
  const r = rig(), dk = shade(c, 0.78), mt = Pm.sheen ? MP(c) : M(c), st = grp(0, 0, 0, r.head); r.head.position.set(0, Pm.ll, 0);
  P(st, rbg(Pm.w, Pm.h, Pm.d, Pm.r), 0, 0, Pm.h / 2, 0, { mat: mt });
  if (Pm.plate) { RB(Pm.w * 0.8, 0.1, Pm.d * 0.78, dk, 0, Pm.h + 0.03, 0, st, 0.05); for (const s of [-1, 1]) RB(0.14, Pm.h * 0.62, Pm.d * 0.7, dk, s * (Pm.w / 2 - 0.02), Pm.h * 0.45, 0, st, 0.05); }
  for (const s of [-1, 1]) { if (!Pm.ownEyes) P(st, bxg(Pm.ew, Pm.eh, 0.03), 0x111111, s * Pm.eg, Pm.h * Pm.ey, Pm.d / 2 + 0.005); if (Pm.glint) P(st, bxg(0.06, 0.07, 0.03), 0xffffff, s * Pm.eg + 0.04, Pm.h * Pm.ey + 0.06, Pm.d / 2 + 0.02); }
  bake(st);
  [[r.armL, -1], [r.armR, 1]].forEach(([a, s]) => { a.position.set(s * (Pm.w / 2 + Pm.aw / 2 + 0.02), Pm.ll + Pm.h * Pm.ay, 0); RB(Pm.aw, Pm.al, Pm.aw * 1.1, c, 0, -Pm.al / 2 + 0.04, 0, a, Pm.aw * 0.3, mt); });
  Pm.legs.forEach(([x, z]) => { const l = leg(r, x, Pm.ll, z, (x > 0) === (z > 0) ? 1 : -1); RB(Pm.lw, Pm.ll, Pm.lw * 1.05, c, 0, -Pm.ll / 2, 0, l, Pm.lw * 0.3, mt); });
  r.top = Pm.H; r.P = Pm; r.fw = Pm.w + 2 * (Pm.aw + 0.02); return r; }
function buildOpus(c) { const r = buildFam(c, FAM.opus), a = r.armR, g = grp(0, -0.3, 0.02, a);   // 指し棒
  P(g, new THREE.CylinderGeometry(0.02, 0.02, 1.0, 5), 0x8a6f3c, 0, -0.5, 0); P(g, new THREE.SphereGeometry(0.045, 6, 4), 0xe5484d, 0, -1.02, 0); g.visible = false; r.ptr = g; return r; }
function buildSonnet(c) { const r = buildFam(c, FAM.sonnet); r.codeBox = codeBox(r.hold); return r; }
function buildHaiku(c) { return buildFam(c, FAM.haiku); }

// Duet：clawd の体型に、アプリアイコンの「輪を 2 つ持つ線」を頭に載せる。作業中は声の波形のように伸び縮みする
function buildDuet(c) {
  const r = buildFam(c, FAM.opus), k = 0.0058, v = (x, y) => new THREE.Vector3(x * k, (8 - y) * k, 0), path = new THREE.CurvePath();
  let from = v(-100, 8);
  for (const [a, b, d, e, f, g] of [[-70, 30, -20, 10, -18, -30], [-16, -62, -52, -52, -50, -14], [-48, 26, 0, 26, 26, -8], [52, -44, 34, -70, 14, -48], [-6, -22, 14, 24, 56, 16], [74, 12, 86, 2, 100, -10]]) {
    path.add(new THREE.CubicBezierCurve3(from, v(a, b), v(d, e), from = v(f, g))); }
  const top = r.P.h + 0.08; P(r.head, bxg(0.05, 0.2, 0.05), 0x141413, -0.3, top + 0.08, 0);
  r.wave = grp(0, top + 0.22, 0, r.head); P(r.wave, new THREE.TubeGeometry(path, 90, 0.033, 6), 0x141413, 0, 0, 0);
  r.ptr = new THREE.Group();   // updOpus が指し棒の表示を切り替えるので、空の入れ物を置く
  return r; }
// 相談役（claude.ai とアプリの普通のチャット）：clawd の体型に象牙色の体。頭の上の放射状の星が、作業中は回りながら脈打つ
function buildClaudeAi(c) {
  const r = buildFam('#f1e7d8', FAM.opus), top = r.P.h; P(r.head, bxg(0.05, 0.16, 0.05), c, 0, top + 0.06, 0); r.star = grp(0, top + 0.36, 0, r.head);
  for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2, l = 0.23 + (i * 5 % 3) * 0.03; P(r.star, new THREE.CylinderGeometry(0.034, 0.018, l, 6).translate(0, l / 2, 0).rotateZ(a), c, 0, 0, 0); }
  bake(r.star); r.ptr = new THREE.Group(); return r; }
function updClaudeAi(ch, t, dt) { updOpus(ch, t, dt); const s = ch.r.star, on = ch.real; s.rotation.z -= dt * (on ? 1.6 : 0.12); s.scale.setScalar(on ? 1.1 + 0.14 * Math.sin(t * 5) : 1); }
// 夜勤さん：Haiku と同じ体型の Claw'd（眠そうな細い目）に、先が横へ垂れたナイトキャップ（先に三日月）と、右手のランタン。ランタンは作業中のみ灯る
const NIGHT = { ...FAM.haiku, glint: 0, eh: 0.09, ey: 0.5, ownEyes: 1 };   // ownEyes：目を buildNight が別の部品で作る（睡眠中に閉じるため。藍色の体では黒い目が見えないので、淡い黄色）
function buildNight(c) {
  const r = buildFam(c, NIGHT), cap = r.cap = grp(0, NIGHT.h - 0.08, 0, r.head), CAPC = 0xe4e8f7, rad = y => 0.28 - (y - 0.14) / 0.26 * 0.14, moon = mats.nightMoon ??= new THREE.MeshLambertMaterial({ color: 0xf2c94c, emissive: 0xf2c94c, emissiveIntensity: 0.4 });
  r.eyes = [-1, 1].map(s => P(r.head, bxg(NIGHT.ew, NIGHT.eh, 0.03), 0xfff0c0, s * NIGHT.eg, NIGHT.h * NIGHT.ey, NIGHT.d / 2 + 0.005));
  cap.scale.z = 0.82;                                                                                // 頭は前後が薄く、角が丸い。縁が浮かないよう前後を縮め、角に沈める
  P(cap, new THREE.CylinderGeometry(0.3, 0.33, 0.14, 14), 0xffffff, 0, 0.07, 0);                     // 縁
  P(cap, new THREE.CylinderGeometry(rad(0.4), rad(0.14), 0.26, 12), CAPC, 0, 0.27, 0);
  for (const y of [0.22, 0.34]) P(cap, new THREE.CylinderGeometry(rad(y + 0.025) + 0.008, rad(y - 0.025) + 0.008, 0.05, 12), c, 0, y, 0);   // 体と同じ色の縞
  r.tip = grp(0, 0.4, 0, cap); r.tip.rotation.z = -1.75;                                             // 帽子の先：右へ垂れる
  P(r.tip, new THREE.ConeGeometry(0.14, 0.42, 12), CAPC, 0, 0.21, 0); P(r.tip, new THREE.SphereGeometry(0.14, 12, 8), CAPC, 0, 0, 0);
  const m = P(r.tip, new THREE.TorusGeometry(0.1, 0.04, 6, 14, Math.PI * 1.25), 0, 0, 0.5, 0, { mat: moon }); m.rotation.z = 2.6;   // 三日月
  r.lan = grp(0, -NIGHT.al - 0.02, 0.05, r.armR); r.lanMat = new THREE.MeshLambertMaterial({ color: 0x8e96b4, emissive: 0xffb44a, emissiveIntensity: 0 });
  const ring = P(r.lan, new THREE.TorusGeometry(0.055, 0.014, 5, 12), 0x3a3f4d, 0, 0.0, 0); ring.rotation.y = Math.PI / 2;
  P(r.lan, new THREE.CylinderGeometry(0.04, 0.09, 0.05, 8), 0x3a3f4d, 0, -0.07, 0); P(r.lan, new THREE.CylinderGeometry(0.075, 0.075, 0.15, 8), 0, 0, -0.17, 0, { mat: r.lanMat }); P(r.lan, new THREE.CylinderGeometry(0.09, 0.09, 0.03, 8), 0x3a3f4d, 0, -0.26, 0);
  return r; }
function updNight(ch, t, dt) { const r = ch.r, k = Math.min(1, dt * 8), wk = ch.walking, act = ch.act, ph = ch.ph, s = Math.sin(t * 7 + ph), lit = !!ch.real, zz = !!ch.lie, lamp = act === 'lamp' && !wk, type = act === 'type' && !wk, carry = (act === 'carry' || act === 'give') && !wk, sit = ch.mode === 'sit' && !wk && !zz;
  r.legs.forEach(l => E(l.rotation, 'x', wk ? l.userData.s * s * 0.45 : sit ? -1.1 : 0, Math.min(1, dt * 14)));   // 小さい歩幅でゆっくり歩く。座るときは脚を前へ出す
  E(r.body.position, 'y', wk ? Math.abs(s) * 0.04 : sit ? 0.3 : 0, k);                                // 座るときは体を座面の高さへ上げる（椅子が体の中に入らない） E(r.body.rotation, 'z', wk ? s * 0.05 : 0, k);
  E(r.body.scale, 'y', zz ? 1 + 0.035 * Math.sin(t * 1.6 + ph) : 1, k);                              // 寝息
  E(r.head.rotation, 'x', zz ? 0 : type ? 0.16 : 0.04 + Math.sin(t * 0.9 + ph) * 0.05, k);
  E(r.armR.rotation, 'x', zz ? 0 : lamp ? -1.45 + Math.sin(t * 1.2) * 0.12 : carry ? -1.2 : type ? -0.75 : wk ? (lit ? -1.1 : -s * 0.3) : 0, k);   // 作業中の移動と見回り：ランタンを前に掲げる。机の作業：右手でランタンを持ち、左手で書く
  E(r.armL.rotation, 'x', zz ? 0 : carry ? -1.2 : type ? -0.9 + Math.sin(t * 12 + ph + 2) * 0.15 : wk ? s * 0.3 : 0, k);
  E(r.cap.scale, 'y', zz ? 0.55 : 1, k); r.tip.scale.setScalar(r.tip.scale.x + ((zz ? 0.6 : 1) - r.tip.scale.x) * k);   // 寝ている間は帽子をつぶし、先を縮める（寝台の頭側の覆いの奥の板と横幅から出ない長さにする）
  r.eyes.forEach(e => E(e.scale, 'y', zz ? 0.2 : 1, k)); E(r.body.position, 'z', zz ? -0.09 : sit ? -0.12 : 0, k);    // 寝ている間は目を閉じ（細い線）、体を寝台の側へ 0.09 下げて、顔が覆いのガラスより下に収まるようにする。夜勤さんのみの処理
  r.tip.rotation.z = -1.75 + (wk ? s * 0.12 : Math.sin(t * 1.3 + ph) * 0.04);
  r.lan.visible = !zz && !carry; r.lan.rotation.x = -r.armR.rotation.x;                              // ランタンは腕を上げても鉛直に下がる。睡眠と受け渡しの間は持たない
  r.lanMat.emissiveIntensity += ((lit ? 1.5 + 0.3 * Math.sin(t * 5) : 0) - r.lanMat.emissiveIntensity) * k; r.lanMat.color.set(lit ? 0xfff0c0 : 0x8e96b4);
  r.hold.position.set(0, 0.55, 0.6);
  const say = (ch.sayUntil || 0) > Date.now() ? ch.sayText : zz ? 'zzz' : ''; if (!ch.bubbleText || ch.bubbleText === ch.nbub) ch.bubbleText = ch.nbub = say; }   // 吹き出し：勤務を終えた直後の件数、睡眠中の zzz。ほかの吹き出しは上書きしない
function updDuet(ch, t, dt) { updOpus(ch, t, dt); E(ch.r.wave.scale, 'y', ch.real ? 1.1 + 0.4 * Math.sin(t * 7) : 0.35, Math.min(1, dt * 12)); }

function buildCodex() {                     // 縦長の直立。雲形の頭（青い点の意匠）、前面が表示面。左右対称
  const r = rig(), cloud = [[40, 22, 14], [26, 30, 13], [54, 30, 13], [20, 44, 12], [60, 44, 12], [30, 54, 12], [50, 54, 12], [40, 36, 18]], k = 0.0138, st = grp(0, 0, 0, r.head), oc = new THREE.MeshBasicMaterial({ color: NAVY, side: THREE.BackSide });
  r.head.position.set(0, 1.02, 0);
  for (const [sx, sy, rr] of cloud) { P(st, new THREE.IcosahedronGeometry(rr * k * 1.1, 1), 0, (sx - 40) * k, (36 - sy) * k, 0, { mat: oc }); P(st, new THREE.IcosahedronGeometry(rr * k, 1), DOT, (sx - 40) * k, (36 - sy) * k, 0); }
  RB(0.56, 0.34, 0.06, 0x1e2552, 0, -0.07, 0.25, st, 0.03); bake(st);
  r.eyes = grp(0, -0.07, 0.29, r.head); r.eyeMat = new THREE.MeshLambertMaterial({ color: 0x5fe3f0, emissive: 0x5fe3f0, emissiveIntensity: 0.3 });
  for (const s of [-1, 1]) P(r.eyes, bxg(0.09, 0.12, 0.02), 0, s * 0.13, 0, 0, { mat: r.eyeMat });
  const tr = grp(0, 0, 0, r.body); RB(0.4, 0.46, 0.3, 0xf7f6f0, 0, 0.56, 0, tr, 0.07); RB(0.42, 0.06, 0.32, NAVY, 0, 0.8, 0, tr, 0.02); RB(0.42, 0.05, 0.32, NAVY, 0, 0.34, 0, tr, 0.02);
  const dot = P(tr, new THREE.CylinderGeometry(0.09, 0.09, 0.02, 12), DOT, 0, 0.58, 0.155); dot.rotation.x = Math.PI / 2; bake(tr);
  r.armL.position.set(-0.28, 0.74, 0); r.armR.position.set(0.28, 0.74, 0);
  for (const a of [r.armL, r.armR]) { RB(0.09, 0.32, 0.1, NAVY, 0, -0.16, 0, a, 0.03); P(a, new THREE.IcosahedronGeometry(0.07, 1), DOT, 0, -0.35, 0); }
  const pen = grp(0, -0.35, 0.05, r.armR); RB(0.03, 0.2, 0.03, 0xe5484d, 0, -0.04, 0, pen, 0.01); pen.visible = false; r.pen = pen;
  [-1, 1].forEach(s => { const l = leg(r, s * 0.1, 0.32, 0, s); RB(0.12, 0.3, 0.14, NAVY, 0, -0.15, 0, l, 0.03); RB(0.14, 0.05, 0.2, 0xf7f6f0, 0, -0.29, 0.03, l, 0.02); });
  r.top = 1.45; return r; }

function buildAnti(c) {                     // 脚が無く浮く。上が細い雫形の体。周りを紙が回る。星は差し色だけ
  const r = rig(), st = grp(0, 0, 0, r.body), G = [0x4285f4, 0xea4335, 0xfbbc05, 0x34a853];
  const pts = [[0.001, 0], [0.26, 0.04], [0.4, 0.22], [0.36, 0.46], [0.24, 0.72], [0.13, 0.95], [0.001, 1.08]].map(([x, y]) => new THREE.Vector2(x, y));
  P(st, new THREE.LatheGeometry(pts, 8), 0, 0, 0, 0, { mat: MP(0xf8f8fb) });
  for (const s of [-1, 1]) P(st, bxg(0.07, 0.11, 0.02), 0x1d1d3a, s * 0.1, 0.62, 0.29);
  G.forEach((g, i) => { const a = i * Math.PI / 2 + Math.PI / 4; P(st, new THREE.IcosahedronGeometry(0.05, 0), g, Math.sin(a) * 0.395, 0.22, Math.cos(a) * 0.395); });
  bake(st); r.body.position.y = 0.45;
  const sh = new THREE.Shape(), R0 = 0.17, r0 = 0.05, tip = i => [Math.cos(Math.PI / 2 + i * Math.PI / 2) * R0, Math.sin(Math.PI / 2 + i * Math.PI / 2) * R0]; sh.moveTo(...tip(0));
  for (let i = 0; i < 4; i++) { const m = Math.PI / 4 + Math.PI / 2 + i * Math.PI / 2; sh.quadraticCurveTo(Math.cos(m) * r0, Math.sin(m) * r0, ...tip(i + 1)); }
  r.star = grp(0, 1.32, 0, r.body); P(r.star, new THREE.ExtrudeGeometry(sh, { depth: 0.04, bevelEnabled: false }).translate(0, 0, -0.02), 0x4285f4, 0, 0, 0);
  r.orb = grp(0, 0.6, 0, r.body); r.papers = [];
  G.forEach((g, i) => { const pg = grp(0, 0, 0, r.orb), a = i * Math.PI / 2; pg.position.set(Math.sin(a) * 0.78, 0, Math.cos(a) * 0.78); pg.rotation.set(0.3, a, 0.2); RB(0.26, 0.02, 0.34, 0xfffdf6, 0, 0, 0, pg, 0.008); box(0.07, 0.025, 0.07, g, 0.1, 0.01, 0.13, pg, { cast: false }); r.papers.push(pg); });
  r.hold.position.set(0, 0.9, 0.62); r.top = 1.55; return r; }

function buildCopilot(c) {                  // ゴーグルの箱形の頭、角ばった胴、車輪。ねじと継ぎ目を見せる。独自の造形
  const r = rig(), MG = 0xaab3c0, MD = 0x6f7a8a, PU = hexOf(c), PD = shade(c, 0.66), st = grp(0, 0, 0, r.body), hs = grp(0, 0, 0, r.head);
  RB(0.84, 0.12, 0.6, MG, 0, 0.14, 0, st, 0.03); r.wheels = [];
  for (const [x, z] of [[-0.36, -0.2], [0.36, -0.2], [-0.36, 0.2], [0.36, 0.2]]) { const w = P(r.body, new THREE.CylinderGeometry(0.15, 0.15, 0.1, 10), PD, x, 0.15, z); w.rotation.z = Math.PI / 2; r.wheels.push(w); }
  const tor = P(st, new THREE.CylinderGeometry(0.33, 0.43, 0.46, 4).rotateY(Math.PI / 4), PU, 0, 0.45, 0, {}); tor.scale.z = 0.72;
  RB(0.34, 0.2, 0.03, MG, 0, 0.45, 0.22, st, 0.01); for (const [x, y] of [[-0.14, 0.38], [0.14, 0.38], [-0.14, 0.52], [0.14, 0.52]]) { const b = P(st, new THREE.CylinderGeometry(0.025, 0.025, 0.02, 6), MD, x, y, 0.24); b.rotation.x = Math.PI / 2; }
  box(0.34, 0.012, 0.03, 0x444c5a, 0, 0.45, 0.235, st, { cast: false }); box(0.012, 0.2, 0.03, 0x444c5a, 0, 0.45, 0.235, st, { cast: false });
  r.head.position.set(0, 0.74, 0);
  RB(0.76, 0.5, 0.6, MG, 0, 0.25, 0, hs, 0.07); RB(0.6, 0.06, 0.46, PU, 0, 0.52, 0, hs, 0.02); RB(0.8, 0.12, 0.64, PU, 0, 0.27, 0, hs, 0.03);   // 上板と、ゴーグルの帯
  const glass = new THREE.MeshLambertMaterial({ color: 0xe9f3ff, emissive: 0xbfe2ff, emissiveIntensity: 0.35 });
  for (const s of [-1, 1]) { const rim = P(hs, new THREE.CylinderGeometry(0.17, 0.17, 0.08, 12), PD, s * 0.2, 0.27, 0.32); rim.rotation.x = Math.PI / 2; const gl = P(hs, new THREE.CylinderGeometry(0.12, 0.12, 0.09, 12), 0, s * 0.2, 0.27, 0.325, { mat: glass }); gl.rotation.x = Math.PI / 2; }
  RB(0.1, 0.05, 0.05, PD, 0, 0.27, 0.32, hs, 0.01);
  for (const [x, y] of [[-0.33, 0.45], [0.33, 0.45], [-0.33, 0.07], [0.33, 0.07]]) { const b = P(hs, new THREE.CylinderGeometry(0.028, 0.028, 0.02, 6), MD, x, y, 0.305); b.rotation.x = Math.PI / 2; }
  box(0.5, 0.012, 0.03, 0x444c5a, 0, 0.08, 0.3, hs, { cast: false }); box(0.012, 0.1, 0.02, 0x444c5a, -0.3, 0.52, 0.0, hs, { cast: false });
  P(hs, new THREE.CylinderGeometry(0.015, 0.015, 0.22, 5), MD, 0.26, 0.63, -0.1);
  bake(st); bake(hs); r.ledMat = new THREE.MeshLambertMaterial({ color: 0xff5db1, emissive: 0xff5db1, emissiveIntensity: 0.1 }); P(r.head, new THREE.IcosahedronGeometry(0.05, 1), 0, 0.26, 0.76, -0.1, { mat: r.ledMat });
  r.armL.position.set(-0.5, 0.62, 0); r.armR.position.set(0.5, 0.62, 0);
  for (const a of [r.armL, r.armR]) { RB(0.12, 0.34, 0.14, MG, 0, -0.17, 0, a, 0.02); RB(0.16, 0.08, 0.12, PD, 0, -0.36, 0, a, 0.02); }
  const cl = grp(0, -0.42, 0.06, r.armL); RB(0.28, 0.02, 0.34, 0x9a6b3a, 0, 0, 0, cl, 0.008); RB(0.24, 0.015, 0.29, 0xffffff, 0, 0.012, 0, cl, 0.004); RB(0.1, 0.03, 0.04, MD, 0, 0.02, -0.15, cl, 0.008); cl.visible = false; r.clip = cl;
  const wd = grp(0, -0.4, 0.05, r.armR); RB(0.04, 0.3, 0.04, MD, 0, -0.1, 0, wd, 0.01); RB(0.12, 0.07, 0.12, PU, 0, -0.27, 0, wd, 0.02);
  r.beam = P(wd, bxg(0.4, 0.015, 0.05), 0, 0, -0.34, 0, { mat: new THREE.MeshBasicMaterial({ color: 0x9ff0ff, transparent: true, opacity: 0.75 }) }); r.beam.castShadow = false; wd.visible = false; r.wand = wd;
  r.hold.position.set(0, 0.8, 0.5); r.top = 1.45; return r; }
function buildHumanOld() {                     // 研究者（人）：利用者が用意した設計図（design/refs/ の設定画）に合わせた、ローポリの頭身の低い形
  const r = rig(), skin = 0xf2c79a, hair = 0x2b2a30, grn = 0x4caf3f, grd = 0x3f9a34, pants = 0x38373d, wht = 0xf6f6f2; r.head.position.set(0, 0.78, 0);
  const H = r.head, ico = (rad, c, x, y, z, s, det = 0) => P(H, new THREE.IcosahedronGeometry(rad, det), c, x, y, z, { s });
  ico(0.25, skin, 0, 0.2, 0, [1.12, 1, 1], 1); for (const s of [-1, 1]) ico(0.06, skin, s * 0.27, 0.17, 0, [0.6, 1, 0.8]);   // 顔と耳
  ico(0.3, hair, 0, 0.32, -0.02, [1.15, 0.78, 1.1]); ico(0.32, hair, 0, 0.1, -0.12, [1.3, 1.45, 1.05]); for (const s of [-1, 1]) { ico(0.17, hair, s * 0.3, 0.02, -0.03, [0.7, 1.9, 1.1]); ico(0.15, hair, s * 0.31, -0.22, -0.08, [0.8, 1.5, 1.0]); }   // 長く波打つ髪（面の見える形）
  ico(0.3, hair, 0, -0.3, -0.24, [1.1, 1.5, 0.55]); for (const [x, y] of [[-0.12, 0.33], [0.04, 0.37], [0.17, 0.31]]) ico(0.1, hair, x, y, 0.17, [1.3, 0.8, 0.7]);   // 背中の髪と前髪
  for (const s of [-1, 1]) { RB(0.17, 0.13, 0.03, 0x15151a, s * 0.1, 0.2, 0.235, H, 0.03); P(H, bxg(0.115, 0.08, 0.032), 0xfffaf2, s * 0.1, 0.2, 0.238); P(H, bxg(0.045, 0.06, 0.034), 0x15151a, s * 0.1, 0.2, 0.242); }   // 四角い黒縁の眼鏡
  P(H, bxg(0.06, 0.025, 0.03), 0x15151a, 0, 0.215, 0.235); P(H, bxg(0.075, 0.03, 0.03), 0xb8453d, 0, 0.09, 0.24);   // 眼鏡の橋・口
  RB(0.5, 0.4, 0.34, grn, 0, 0.5, 0, r.body, 0.07); RB(0.54, 0.09, 0.37, grd, 0, 0.33, 0, r.body, 0.04); RB(0.32, 0.12, 0.04, grd, 0, 0.42, 0.18, r.body, 0.02);   // パーカー・裾・前ポケット
  const hd = P(r.body, new THREE.IcosahedronGeometry(0.2, 0), grn, 0, 0.76, -0.12, { s: [1.5, 0.8, 0.9] });   // フード
  for (const s of [-1, 1]) RB(0.025, 0.14, 0.025, wht, s * 0.07, 0.65, 0.19, r.body, 0.01);   // 白いひも
  r.armL.position.set(-0.3, 0.7, 0); r.armR.position.set(0.3, 0.7, 0); for (const a of [r.armL, r.armR]) { RB(0.15, 0.3, 0.16, grn, 0, -0.15, 0, a, 0.04); RB(0.16, 0.05, 0.17, grd, 0, -0.3, 0, a, 0.02); P(a, new THREE.IcosahedronGeometry(0.065, 0), skin, 0, -0.35, 0.02); }
  const tb = grp(0, 0.55, 0.27, r.body); tb.rotation.x = -0.3; RB(0.34, 0.24, 0.03, 0x6b6b70, 0, 0, 0, tb, 0.02); P(tb, new THREE.CylinderGeometry(0.012, 0.045, 0.065, 6), wht, 0, -0.01, 0.02); P(tb, bxg(0.03, 0.04, 0.012), wht, 0, 0.04, 0.02); for (const [x, y] of [[0.03, 0.065], [0.055, 0.08]]) P(tb, new THREE.SphereGeometry(0.01, 5, 4), wht, x, y, 0.02);   // 灰色のタブレットと白いフラスコ
  [-1, 1].forEach(s => { const l = leg(r, s * 0.1, 0.3, 0, s); RB(0.15, 0.3, 0.17, pants, 0, -0.15, 0, l, 0.04); RB(0.15, 0.07, 0.24, grn, 0, -0.26, 0.04, l, 0.03); RB(0.16, 0.03, 0.26, wht, 0, -0.3, 0.04, l, 0.01); RB(0.1, 0.02, 0.025, wht, 0, -0.23, 0.1, l, 0.005); });   // 緑の靴・白い底とひも
  r.top = 1.42; r.fw = 0.75; return r; }
function buildStaffRobot(a) {   // 清掃はロボット（2026-12-07、代表の案。秘書・事務は廃止）。研究員のロボット（Copilot・Codex・Grok）と形が重ならないよう、丸い胴と帯状の目にする
  const id = a?.id, r = rig(), wht = 0xf4f5f2, gry = 0x9aa2ab, ink = 0x1d2128, eye = 0xbfe6f2;
  const col = 0x3f8f88, H = r.head;
  if (id === 'guard') {   // 警備（2026-12-07）：背の高い紺と白の 2 足ロボット。頭頂に帽子のつば、帯状の目、肩の白い表示灯、胸の盾の記章。入口まわりを巡回し、止まると見回す
    const nv = 0x24345a; H.position.set(0, 0.86, 0);
    P(H, new THREE.IcosahedronGeometry(0.21, 1), wht, 0, 0.17, 0, { s: [1, 1.05, 1] }); P(H, new THREE.CylinderGeometry(0.22, 0.19, 0.1, 12), nv, 0, 0.35, 0); RB(0.26, 0.02, 0.1, ink, 0, 0.31, 0.2, H, 0.01); P(H, new THREE.CylinderGeometry(0.035, 0.035, 0.01, 8).rotateX(Math.PI / 2), 0xe8c66a, 0, 0.35, 0.2);   // 頭と帽子
    RB(0.34, 0.08, 0.05, ink, 0, 0.17, 0.18, H, 0.03); RB(0.26, 0.025, 0.01, eye, 0, 0.17, 0.21, H, 0.01);   // 帯状の目
    RB(0.46, 0.44, 0.3, nv, 0, 0.56, 0, r.body, 0.09); RB(0.3, 0.12, 0.02, wht, 0, 0.66, 0.155, r.body, 0.02);   // 胴と胸の白い帯
    P(r.body, new THREE.CylinderGeometry(0.07, 0.06, 0.03, 6).rotateX(Math.PI / 2), 0xe8c66a, 0, 0.52, 0.16);   // 盾の記章（金）
    for (const s of [-1, 1]) { RB(0.14, 0.08, 0.2, wht, s * 0.27, 0.76, 0, r.body, 0.03); P(r.body, new THREE.SphereGeometry(0.03, 6, 4), 0xf4f1e6, s * 0.27, 0.81, 0.08); }   // 肩当てと白い表示灯
    P(r.body, new THREE.CylinderGeometry(0.07, 0.07, 0.08, 8), gry, 0, 0.82, 0);   // 首
    r.armL.position.set(-0.3, 0.72, 0); r.armR.position.set(0.3, 0.72, 0);
    for (const arm of [r.armL, r.armR]) { RB(0.1, 0.3, 0.1, gry, 0, -0.15, 0, arm, 0.04); P(arm, new THREE.SphereGeometry(0.06, 8, 6), nv, 0, -0.33, 0.02); }
    [-1, 1].forEach(s => { const l = leg(r, s * 0.11, 0.34, 0, s); RB(0.11, 0.32, 0.11, gry, 0, -0.16, 0, l, 0.04); RB(0.16, 0.06, 0.22, nv, 0, -0.31, 0.03, l, 0.02); });
    r.upd = (ch, t, dt) => { const w = ch.walking, st = !w; for (const [i, l] of r.legs.entries()) l.rotation.x = w ? Math.sin(t * 7 + i * Math.PI) * 0.45 : 0;
      r.armL.rotation.x = w ? -Math.sin(t * 7) * 0.3 : 0; r.armR.rotation.x = w ? Math.sin(t * 7) * 0.3 : 0;
      H.rotation.y = st ? Math.sin(t * 0.5) * 0.7 : 0; };   // 止まっている間は首を左右に振って見回す
    r.top = 1.42; r.fw = 0.62; return r;
  }
  {   // 清掃：背の低い円柱の胴、車輪で走る。胴の上にバケツ、片腕でモップを持つ
    H.position.set(0, 0.62, 0);
    P(r.body, new THREE.CylinderGeometry(0.3, 0.34, 0.42, 10), col, 0, 0.3, 0); P(r.body, new THREE.CylinderGeometry(0.35, 0.35, 0.06, 10), wht, 0, 0.09, 0);   // 胴と下の帯
    P(H, new THREE.SphereGeometry(0.22, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), wht, 0, 0, 0); RB(0.3, 0.06, 0.04, ink, 0, 0.1, 0.19, H, 0.02); for (const s of [-1, 1]) RB(0.06, 0.03, 0.01, eye, s * 0.07, 0.1, 0.212, H, 0.01);   // 半球の頭と帯状の目
    const bk = grp(-0.12, 0.52, -0.1, r.body); P(bk, new THREE.CylinderGeometry(0.11, 0.09, 0.14, 8), 0xf2c94c, 0, 0, 0); P(bk, new THREE.CylinderGeometry(0.1, 0.1, 0.01, 8), 0x8fd0e0, 0, 0.065, 0);   // バケツと水
    r.armL.position.set(-0.3, 0.42, 0); r.armR.position.set(0.32, 0.42, 0.04);
    RB(0.08, 0.2, 0.08, gry, 0, -0.08, 0, r.armL, 0.03);
    RB(0.08, 0.22, 0.08, gry, 0, -0.09, 0, r.armR, 0.03); const m = grp(0, -0.2, 0.08, r.armR); RB(0.025, 0.75, 0.025, 0xc9a26b, 0, 0, 0.02, m, 0.008); RB(0.26, 0.05, 0.08, 0xdfe9ec, 0, -0.38, 0.06, m, 0.02);   // モップ
    [-1, 1].forEach(s => { const l = leg(r, s * 0.2, 0.08, 0, s); P(l, new THREE.CylinderGeometry(0.08, 0.08, 0.06, 10).rotateZ(Math.PI / 2), ink, 0, -0.02, 0); });   // 車輪（脚の代わり）
    // 動き：走る間は車輪が回り、掃除中はモップの腕を前後に振り、頭で左右を見回す
    r.upd = (ch, t, dt) => { const w = ch.walking, cl = ch.act === 'clean' && !w;
      r.armR.rotation.x = cl ? Math.sin(t * 5) * 0.55 : w ? 0.25 : 0; r.armR.rotation.z = cl ? Math.sin(t * 2.5) * 0.2 : 0;
      for (const l of r.legs) l.rotation.x += w ? dt * 9 : 0;
      r.body.rotation.z = cl ? Math.sin(t * 5) * 0.03 : 0; H.rotation.y = cl ? Math.sin(t * 0.9) * 0.5 : w ? 0 : Math.sin(t * 0.4) * 0.3; };
    r.top = 0.84; r.fw = 0.72; return r;
  }
}function buildStaffHuman(a) {   // 運営スタッフ 4 名（2026-12-07 作り直し）：代表の人型を流用せず、役割ごとに髪・服・持ち物を変える。顔と肌は塗りつぶさない
  if (a?.id === 'cleaner' || a?.id === 'guard') return buildStaffRobot(a);
  const id = a?.id, r = rig(), skin = 0xf0c8a0, wht = 0xf7f5ef, ink = 0x1d1d22;
  const D = {
              cleaner: { top: 0x3f8f88, trim: 0x2f706b, low: 0x3f8f88, hair: 0x2b2a30, cut: 'cap' },
              hr: { top: 0x7b5a92, trim: 0xf1ecf5, low: 0x3c3747, hair: 0x5b3a2a, cut: 'tail' } }[id] || { top: 0x777777, trim: wht, low: 0x444444, hair: 0x333333, cut: 'short' };
  const H = r.head; H.position.set(0, 0.78, 0);
  const ico = (par, rad, c, x, y, z, sc, det = 0) => P(par, new THREE.IcosahedronGeometry(rad, det), c, x, y, z, { s: sc });
  ico(H, 0.24, skin, 0, 0.2, 0, [1.08, 1, 1], 1); for (const s of [-1, 1]) ico(H, 0.055, skin, s * 0.26, 0.17, 0, [0.6, 1, 0.8]);   // 顔と耳
  for (const s of [-1, 1]) P(H, bxg(0.05, 0.07, 0.02), ink, s * 0.09, 0.2, 0.235); P(H, bxg(0.07, 0.02, 0.02), 0xb8574d, 0, 0.1, 0.235);   // 目と口
  if (D.cut !== 'cap') ico(H, 0.27, D.hair, 0, 0.33, -0.03, [1.1, 0.7, 1.08]);   // 頭頂の髪（帽子の時は帽子で隠れる）
  if (D.cut === 'bob') { for (const s of [-1, 1]) ico(H, 0.15, D.hair, s * 0.24, 0.12, -0.03, [0.75, 1.5, 1.1]); ico(H, 0.26, D.hair, 0, 0.12, -0.13, [1.15, 1.1, 0.8]); }   // 肩までのボブ
  if (D.cut === 'short') { ico(H, 0.25, D.hair, 0, 0.22, -0.1, [1.1, 0.9, 0.9]); for (const s of [-1, 1]) { RB(0.09, 0.06, 0.02, ink, s * 0.09, 0.2, 0.245, H, 0.015); P(H, bxg(0.07, 0.045, 0.022), 0xeaf2f7, s * 0.09, 0.2, 0.248); } }   // 刈り上げと細い眼鏡
  if (D.cut === 'tail') { ico(H, 0.25, D.hair, 0, 0.2, -0.12, [1.1, 1, 0.9]); ico(H, 0.11, D.hair, 0, 0.18, -0.34, [0.8, 1.6, 0.8]); }   // 後ろで結んだ髪
  if (D.cut === 'cap') { RB(0.52, 0.2, 0.52, D.top, 0, 0.38, -0.01, H, 0.06); RB(0.36, 0.03, 0.2, D.trim, 0, 0.31, 0.24, H, 0.01); ico(H, 0.24, D.hair, 0, 0.18, -0.14, [1.05, 0.8, 0.8]); }   // 作業帽とつば
  RB(0.46, 0.38, 0.32, D.top, 0, 0.5, 0, r.body, 0.07);   // 胴（制服）
  if (id === 'hr') { RB(0.15, 0.24, 0.02, D.trim, 0, 0.55, 0.165, r.body, 0.01); for (const s of [-1, 1]) RB(0.018, 0.2, 0.018, 0x3a6fb0, s * 0.06, 0.6, 0.175, r.body, 0.005); RB(0.08, 0.1, 0.012, wht, 0, 0.45, 0.185, r.body, 0.01); RB(0.05, 0.02, 0.014, 0x3a6fb0, 0, 0.48, 0.19, r.body, 0.004); }   // カーディガンの内側・青いネックストラップ・社員証
  if (id === 'cleaner') { RB(0.36, 0.26, 0.02, D.trim, 0, 0.45, 0.165, r.body, 0.01); RB(0.16, 0.05, 0.03, wht, 0.1, 0.58, 0.17, r.body, 0.005); }   // 前掛けと胸ポケット
  r.armL.position.set(-0.29, 0.68, 0); r.armR.position.set(0.29, 0.68, 0);
  for (const arm of [r.armL, r.armR]) { RB(0.13, 0.3, 0.14, D.top, 0, -0.15, 0, arm, 0.04); P(arm, new THREE.IcosahedronGeometry(0.06, 0), skin, 0, -0.33, 0.02); }
  const hand = (arm) => grp(0, -0.34, 0.06, arm);
  if (id === 'hr') { const t = hand(r.armR); t.rotation.x = -1.0; RB(0.24, 0.18, 0.02, 0x30363f, 0, 0.02, 0.07, t, 0.015); RB(0.2, 0.14, 0.004, 0xf4f1f7, 0, 0.02, 0.082, t, 0.004); [[0x6c8fc7, -0.03, 0.05], [0xe0a458, 0.02, 0.0], [0x7bb58a, -0.01, -0.05]].forEach(([c, x, y]) => RB(0.1, 0.022, 0.003, c, x, 0.02 + y, 0.086, t, 0.003)); }   // 日程と割り振りを表示したタブレット
  if (id === 'cleaner') {
    const m = hand(r.armR); RB(0.025, 0.95, 0.025, 0xc9a26b, 0, -0.05, 0.04, m, 0.008); RB(0.26, 0.05, 0.08, 0xdfe9ec, 0, -0.52, 0.06, m, 0.02);   // モップ
    const cart = grp(-0.5, 0, 0.2, r.root); RB(0.32, 0.36, 0.26, 0x3f8f88, 0, 0.3, 0, cart, 0.03); RB(0.34, 0.03, 0.28, wht, 0, 0.5, 0, cart, 0.01); RB(0.12, 0.14, 0.12, 0xf2c94c, 0.07, 0.6, 0, cart, 0.02); RB(0.03, 0.22, 0.03, 0x8c8f96, -0.15, 0.62, 0, cart, 0.01);
    for (const [x, z] of [[-0.12, -0.1], [0.12, -0.1], [-0.12, 0.1], [0.12, 0.1]]) P(cart, new THREE.CylinderGeometry(0.04, 0.04, 0.03, 8).rotateZ(Math.PI / 2), ink, x, 0.04, z);   // 清掃カート（バケツ・柄）
  }
  [-1, 1].forEach(s => { const l = leg(r, s * 0.1, 0.3, 0, s); RB(0.14, 0.3, 0.16, D.low, 0, -0.15, 0, l, 0.04); RB(0.15, 0.06, 0.22, id === 'cleaner' ? 0x2b2f36 : ink, 0, -0.28, 0.03, l, 0.025); });   // 脚と靴
  r.top = 1.4; r.fw = id === 'cleaner' ? 1.2 : 0.72; return r; }
function buildHuman() {   // ./human.js（別担当が作る）が読めたときだけ、その造形を使う。読めなければ従来の人型
  if (!HM?.makeHuman) return buildHumanOld(); const r = rig(), h = HM.makeHuman(THREE, {}); r.root.add(h.group); r.hum = h; const bb = new THREE.Box3().setFromObject(h.group), sz = bb.getSize(new THREE.Vector3()); r.top = sz.y; r.fw = sz.x;
  r.upd = (ch, t, dt) => { const pz = ch.walking ? 'walk' : (ch.act === 'bow' || ch.act === 'card') ? 'wave' : ch.mode === 'sit' ? 'sit' : 'stand'; if (r.hum.pz !== pz) { r.hum.pz = pz; r.hum.setPose(pz, 0.2); } r.hum.update?.(dt); }; return r; }
let MUSE_TEX = null;   // 毛の点の模様（抜きに使う）
function buildMuse() {                      // 秘書（Muse）：代表の Muse のキャラクターを参考にした独自の造形。フードと胴が一体のもふもふの丸いぬいぐるみ（顔は前面の楕円）、横に長く垂れる腕、短く太い脚。達成したときだけ、紫のマントと金色の星を一瞬羽織る
  const r = rig(), CR = 0xf1e6d3, PU = 0x6b3fb5, INK = 0x1c1a1d, sp = (rr, d = 2) => new THREE.IcosahedronGeometry(rr, d); r.head.position.set(0, 1.0, 0);
  // 毛：なめらかな陰影の素体に、少しずつ大きくした抜きの層を重ねる（shell 法）。外の層ほど毛の点が小さく白くなり、輪郭が毛羽立って見える。顔の楕円の所には層を置かない
  MUSE_TEX ??= (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1500; i++) { const x = Math.random() * 256, y = Math.random() * 256, q = 3.4 + Math.random() * 3.6, gr = g.createRadialGradient(x, y, 0, x, y, q); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#000'); g.fillStyle = gr; g.globalCompositeOperation = 'lighten'; g.fillRect(x - q, y - q, q * 2, q * 2); }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(5, 3); return t; })();
  const fmat = i => mats['museFur' + i] ??= Object.assign(new THREE.MeshLambertMaterial(i ? { color: new THREE.Color(CR).lerp(new THREE.Color(0xffffff), i * 0.1), alphaMap: MUSE_TEX, alphaTest: 0.22 + i * 0.14, side: THREE.DoubleSide } : { color: CR }), { userData: { sh: 1 } });
  const ball = (rad, sc, c, k, hole) => { let g = new THREE.IcosahedronGeometry(1, 3); g.setAttribute('normal', g.attributes.position.clone());   // 単位の球（法線＝位置。面を立てない）
    if (hole) { const P0 = g.attributes.position.array, U0 = g.attributes.uv.array, ps = [], us = []; for (let t = 0; t < P0.length / 9; t++) { const a = t * 9, cx = (P0[a] + P0[a + 3] + P0[a + 6]) / 3, cy = (P0[a + 1] + P0[a + 4] + P0[a + 7]) / 3, cz = (P0[a + 2] + P0[a + 5] + P0[a + 8]) / 3;
        if (cz > 0.45 && cy > -0.5 && cy < 0.78 && Math.abs(cx) < 0.86) continue; ps.push(...P0.slice(a, a + 9)); us.push(...U0.slice(t * 6, t * 6 + 6)); }
      g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(ps, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(ps, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(us, 2)); }
    return g.scale(rad * sc[0] * k, rad * sc[1] * k, rad * sc[2] * k).translate(...c); };
  const furOn = (par, list, steps, cast) => steps.forEach(([i, k]) => { const m = new THREE.Mesh(mergeGeometries(list.map(([rad, sc, c, face]) => ball(rad, sc, c, k, face && i > 0))), fmat(i)); m.castShadow = cast && !i; par.add(m); });
  furOn(r.body, [[0.42, [1, 1.06, 0.96], [0, 0.5, 0]], [0.35, [1, 1, 0.95], [0, 0.69, -0.01]], [0.35, [1.02, 1.05, 0.98], [0, 1.0, 0], true]], [[0, 1], [1, 1.04], [2, 1.08], [3, 1.12], [4, 1.16]], true);   // 胴・肩・フード状の頭（頭も胴と一緒に動く）
  r.head.add(new THREE.Mesh(ball(0.27, [1.05, 0.86, 0.64], [0, 0.05, 0.215], 1), mats.museSkin ??= Object.assign(new THREE.MeshLambertMaterial({ color: 0xf6d9c4 }), { userData: { sh: 1 } })));                       // 顔
  for (const s of [-1, 1]) { P(r.head, sp(0.034, 1), INK, s * 0.115, 0.08, 0.368); P(r.head, sp(0.055, 1), 0xf2a5a8, s * 0.185, 0.0, 0.337, { s: [1, 0.7, 0.4] }); }   // 目と頬
  P(r.head, new THREE.TorusGeometry(0.035, 0.01, 4, 8, Math.PI), INK, 0, 0.02, 0.382).rotation.z = Math.PI;   // 笑み
  // 達成の衣装：マント（背と両脇。前は開く）・襟・胸の星。ふだんは出さない（updMuse が達成のときだけ出す）
  const cape = grp(0, 0, 0, r.body), cm = mats.museCape ??= Object.assign(M(PU).clone(), { side: THREE.DoubleSide }), sm = mats.museStar ??= new THREE.MeshLambertMaterial({ color: 0xf2b632, emissive: 0xf2b632, emissiveIntensity: 0.2, flatShading: true });
  P(cape, new THREE.CylinderGeometry(0.38, 0.62, 0.72, 14, 1, true, 0.36 * Math.PI, 1.28 * Math.PI), 0, 0, 0.4, -0.02, { mat: cm });
  P(cape, new THREE.TorusGeometry(0.36, 0.08, 6, 16), PU, 0, 0.72, -0.03, { s: [1, 1.12, 1] }).rotation.x = Math.PI / 2;
  const st = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5, q = i % 2 ? 0.065 : 0.14; st[i ? 'lineTo' : 'moveTo'](Math.sin(a) * q, Math.cos(a) * q); }
  r.star = P(cape, new THREE.ExtrudeGeometry(st, { depth: 0.05, bevelEnabled: false }), 0, 0, 0.6, 0.41, { mat: sm }); cape.scale.setScalar(0.01); cape.visible = false; r.cape = cape;
  r.armL.position.set(-0.4, 0.74, 0.02); r.armR.position.set(0.4, 0.74, 0.02); for (const a of [r.armL, r.armR]) furOn(a, [[0.1, [1, 2.5, 1], [0, -0.23, 0]]], [[0, 1], [1, 1.1], [2, 1.2], [3, 1.3]], true);   // 横に長く垂れる腕
  [-1, 1].forEach(s => { const l = leg(r, s * 0.17, 0.2, 0.01, s); furOn(l, [[0.14, [1, 0.95, 1.08], [0, -0.08, 0.01]]], [[0, 1], [1, 1.08], [3, 1.18]], true); });
  r.top = 1.37; r.fw = 1.1; return r; }
// 秘書（Muse）の動き：歩きはゆっくりで、体を左右に揺らすよちよち歩き。止まるときと歩くときにわずかに弾む。作業中は両腕を上げて振る。座るときは脚を前に出す。
// 達成（ch.cheerUntil。data.js が /api/agents の done_at から入れる）の間は、マントがふわっと現れて星が光り、跳ねて両腕を上げる。約 5 秒で消える
function updMuse(ch, t, dt) { const r = ch.r, k = Math.min(1, dt * 6), wk = ch.walking, ph = ch.ph, s = Math.sin(t * 5.2 + ph), sit = ch.mode === 'sit' && !wk, cheer = (ch.cheerUntil || 0) > Date.now(), work = ch.real && !wk && !sit, w = Math.sin(t * 5 + ph);
  E(r.body.rotation, 'z', wk ? s * 0.13 : work || cheer || sit ? 0 : Math.sin(t * 0.9 + ph) * 0.04, k); E(r.body.position, 'y', sit ? -0.12 : cheer && !wk ? Math.abs(Math.sin(t * 6)) * 0.22 : wk ? Math.abs(s) * 0.045 : work ? Math.abs(w) * 0.05 : Math.sin(t * 1.6 + ph) * 0.012, Math.min(1, dt * 12));
  E(r.body.scale, 'y', wk ? 1 - Math.abs(s) * 0.03 : 1 + Math.sin(t * 1.6 + ph) * 0.012, k);   // わずかに弾む（もふもふ）
  r.legs.forEach((l, i) => E(l.rotation, 'x', sit ? -1.4 : wk ? (i ? -s : s) * 0.5 : 0, k));
  E(r.armL.rotation, 'x', wk ? s * 0.45 : 0, k); E(r.armR.rotation, 'x', wk ? -s * 0.45 : 0, k);
  const up = cheer ? 2.2 + Math.sin(t * 9) * 0.3 : work ? 1.9 + w * 0.28 : sit ? 0.45 : 0.14; E(r.armL.rotation, 'z', -up, k); E(r.armR.rotation, 'z', up, k);
  E(r.cape.scale, 'x', cheer ? 1 : 0.01, Math.min(1, dt * (cheer ? 5 : 3))); r.cape.scale.y = r.cape.scale.z = r.cape.scale.x; r.cape.visible = r.cape.scale.x > 0.03; r.star.material.emissiveIntensity = cheer ? 0.55 + 0.45 * Math.sin(t * 10) : 0.2;
  r.hold.position.set(0, 0.6, 0.5); }
function addProps(r, key) {                 // 書類（受け渡し）・本（読書）・箱の持ち物
  const doc = grp(0, 0, 0, r.hold); for (let i = 0; i < 3; i++) RB(0.32, 0.03, 0.4, i === 2 ? 0xfdebd7 : C.paper, 0, i * 0.035, 0, doc, 0.008); box(0.34, 0.02, 0.08, C.org, 0, 0.1, 0.12, doc, { cast: false }); doc.visible = false;
  const crate = grp(0, 0, 0, r.hold); RB(0.34, 0.24, 0.3, 0xe5b94c, 0, 0.02, 0, crate, 0.02); RB(0.36, 0.06, 0.32, 0xc99a2e, 0, 0.14, 0, crate, 0.01); crate.visible = false;
  const book = grp(0, 0, 0, r.hold); book.rotation.x = -0.5; const pgL = grp(0, 0, 0, book), pgR = grp(0, 0, 0, book); pgL.rotation.z = 0.28; pgR.rotation.z = -0.28;
  RB(0.24, 0.025, 0.32, 0xf4ead8, -0.12, 0, 0, pgL, 0.006); RB(0.24, 0.025, 0.32, 0xf4ead8, 0.12, 0, 0, pgR, 0.006); RB(0.26, 0.015, 0.34, 0x8a6f3c, -0.12, -0.02, 0, pgL, 0.004); RB(0.26, 0.015, 0.34, 0x8a6f3c, 0.12, -0.02, 0, pgR, 0.004);
  const page = RB(0.2, 0.012, 0.28, 0xfffaf0, 0.1, 0.02, 0, pgR, 0.004); book.visible = false;
  const paddle = grp(0.15, 0.04, 0.1, r.hold);
  const face = P(paddle, new THREE.CylinderGeometry(0.11, 0.11, 0.025, 10), C.org, 0, 0.16, 0); face.rotation.x = Math.PI / 2;
  box(0.035, 0.16, 0.03, C.wood, 0, 0.01, 0, paddle, { r: 0.01 }); paddle.visible = false;
  const meal = grp(0, 0, 0.08, r.hold); RB(0.46, 0.035, 0.34, C.cyan, 0, 0, 0, meal, 0.025);
  P(meal, new THREE.CylinderGeometry(0.12, 0.12, 0.025, 12), 0xffffff, -0.07, 0.035, 0);
  P(meal, new THREE.SphereGeometry(0.09, 8, 6), C.yel, -0.07, 0.075, 0, { s: [1, 0.45, 1] }); cup(meal, 0.13, 0.025, 0.04, C.org); meal.visible = false;
  r.paddle = paddle; r.meal = meal;
  r.doc = doc; r.crate = crate; r.book = book; r.page = page; r.sig ??= grp(0, 0, 0, r.body); }

// ---------- 担当ごとの動き（姿勢の更新）。act は ch.act（idle / 担当ごとの作業名 / carry / give）----------
function updOpus(ch, t, dt) { const r = ch.r, k = Math.min(1, dt * 8), wk = ch.walking, act = ch.act, ph = ch.ph, s = Math.sin(t * 4.2 + ph), idle = act === 'idle' && !wk, work = act === 'point' && !wk, carry = (act === 'carry' || act === 'give') && !wk;
  r.legs.forEach(l => E(l.rotation, 'x', wk ? l.userData.s * s * 0.5 : 0, Math.min(1, dt * 14)));   // 歩幅が大きく、ゆっくり
  E(r.body.position, 'y', wk ? Math.abs(s) * 0.05 : 0, k); E(r.body.rotation, 'z', wk ? s * 0.035 : 0, k);
  E(r.head.rotation, 'x', idle ? 0.05 + Math.sin(t * 1.1 + ph) * 0.1 : 0.03, Math.min(1, dt * 5)); E(r.head.rotation, 'y', work ? 0.45 : 0, k);   // 待機：ゆっくりうなずく
  r.ptr.visible = work; E(r.armR.rotation, 'z', work ? 1.45 + Math.sin(t * 0.8) * 0.08 : 0, k); E(r.armR.rotation, 'x', work ? -0.2 + Math.sin(t * 2.2) * 0.12 : carry ? -1.2 : wk ? -s * 0.25 : 0, k);
  E(r.armL.rotation, 'x', carry ? -1.2 : wk ? s * 0.25 : 0, k); r.hold.position.set(0, 0.7, 0.6); }
function updSonnet(ch, t, dt) { const r = ch.r, k = Math.min(1, dt * 10), wk = ch.walking, act = ch.act, ph = ch.ph, s = Math.sin(t * 15 + ph), idle = act === 'idle' && !wk, type = act === 'type' && !wk, put = act === 'put' && !wk, carry = (act === 'carry' || act === 'give') && !wk;
  const box = !!(ch.working && ch.stg?.carry && (wk || put && t - ch.stArr < 0.9)); r.codeBox.visible = box;
  r.legs.forEach((l, i) => E(l.rotation, 'x', wk ? l.userData.s * s * 0.55 : idle && i === 0 ? -Math.max(0, Math.sin(t * 8 + ph)) * 0.5 : 0, Math.min(1, dt * 20)));   // 速く小刻み／足踏み
  E(r.head.rotation, 'x', 0.3 + (type ? 0.15 : 0) + (wk ? 0.12 : 0), k); E(r.body.position, 'y', wk ? Math.abs(s) * 0.03 : 0, k);
  const fw = box || put || carry; E(r.armL.rotation, 'x', type ? -1.2 + Math.sin(t * 24 + ph) * 0.2 : fw ? -1.1 : wk ? -s * 0.5 : 0, k); E(r.armR.rotation, 'x', type ? -1.2 + Math.sin(t * 24 + ph + 2) * 0.2 : fw ? -1.1 : wk ? s * 0.5 : 0, k);
  r.hold.position.set(0, 0.95, 0.5); }
function updHaiku(ch, t, dt) { const r = ch.r, k = Math.min(1, dt * 10), wk = ch.walking, act = ch.act, ph = ch.ph, h = Math.abs(Math.sin(t * 11 + ph)), idle = act === 'idle' && !wk, mark = act === 'mark' && !wk, grab = act === 'grab' && !wk;
  const cr = !!(ch.working && ch.stg?.carry && (wk || grab)); r.crate.visible = cr;
  E(r.body.position, 'y', wk ? h * 0.26 : 0, Math.min(1, dt * 24)); E(r.body.scale, 'y', wk ? 0.92 + 0.1 * h : 1, Math.min(1, dt * 24));   // 跳ねて進む
  r.legs.forEach(l => E(l.rotation, 'x', wk ? -h * 0.6 : 0, Math.min(1, dt * 20)));
  E(r.body.rotation, 'z', idle ? Math.sin(t * 1.8 + ph) * 0.12 : 0, k); E(r.body.position, 'x', idle ? Math.sin(t * 1.8 + ph) * 0.04 : 0, k);   // 待機：小さく左右に揺れる
  E(r.armL.rotation, 'x', cr ? -1.2 : wk ? Math.sin(t * 11 + ph) * 0.9 : mark ? -0.4 : 0, k); E(r.armR.rotation, 'x', cr ? -1.2 : wk ? -Math.sin(t * 11 + ph) * 0.9 : mark ? -1.35 + Math.sin(t * 8) * 0.3 : 0, k);
  if (mark) sheet.n = Math.floor((t - ch.stArr) / 0.55) % (sheet.cells.length + 2);
  r.hold.position.set(0, 0.55, 0.42); }
function updCodex(ch, t, dt) { const r = ch.r, k = Math.min(1, dt * 9), wk = ch.walking, act = ch.act, ph = ch.ph, idle = act === 'idle' && !wk, tick = act === 'tick' && !wk, carry = (act === 'carry' || act === 'give') && !wk, s = Math.sin(t * 6);
  r.legs.forEach(l => E(l.rotation, 'x', wk ? l.userData.s * s * 0.45 : 0, Math.min(1, dt * 20)));   // 一定の歩幅
  E(r.armL.rotation, 'x', carry ? -1.15 : wk ? -s * 0.3 : 0, k); r.pen.visible = tick;
  const NL = checklist.rows.length, li = tick ? Math.floor((t - ch.stArr) / 1.25) % (NL + 2) : 0, row = Math.min(NL - 1, li), n = tick ? Math.min(NL, li) : 0; if (!ch.sub) checklist.n = tick ? n : 0;
  const yw = checklist.rows[row] / (ROLES.codex?.sc ?? 1.1), phi = Math.acos(Math.max(-1, Math.min(1, (0.74 - yw) / 0.5)));   // 赤ペンの高さを、いま確認している行に合わせる
  E(r.armR.rotation, 'z', tick ? phi + Math.sin(t * 9) * 0.04 : 0, k); E(r.armR.rotation, 'x', carry ? -1.15 : wk ? s * 0.3 : tick ? -0.05 : 0, k);
  const blink = ((t * 0.27 + ph) % 1) < 0.025 ? 0.1 : 1; r.eyes.scale.y += (blink - r.eyes.scale.y) * 0.6;
  r.eyes.position.x += ((idle ? Math.sin(t * 1.1 + ph) * 0.11 : tick ? 0.1 : 0) - r.eyes.position.x) * k; r.eyes.position.y += (-0.07 + (idle ? Math.sin(t * 0.7 + ph) * 0.03 : tick ? -0.1 + row * -0.012 : 0) - r.eyes.position.y) * k;
  if (!wk && ['type', 'scan', 'read'].includes(act)) {
    E(r.armL.rotation, 'x', -0.9 + Math.sin(t * 9 + ph) * 0.08, k);
    E(r.armR.rotation, 'x', -0.9 + Math.sin(t * 9 + ph + 2) * 0.08, k);
  }
  r.book.visible = !wk && act === 'read';
  r.eyeMat.emissiveIntensity = ch.real ? 0.9 : 0.3; r.hold.position.set(0, 0.75, 0.38); }
function updAnti(ch, t, dt) { const r = ch.r, k = Math.min(1, dt * 4), wk = ch.walking, act = ch.act, ph = ch.ph, read = act === 'read' && !wk, bob = Math.sin(t * 1.3 + ph);
  const lo = ch.fat * 0.16; E(r.body.position, 'y', 0.45 - lo + bob * (0.06 - ch.fat * 0.03), Math.min(1, dt * 6)); E(r.body.rotation, 'x', wk ? 0.2 : 0, k); E(r.body.rotation, 'z', wk ? 0 : Math.sin(t * 0.9 + ph) * 0.05, k);   // 浮いて滑る／ゆっくり上下
  r.orb.visible = !read; r.orb.rotation.y += dt * (wk ? 1.6 : 0.7); r.papers.forEach((p, i) => p.position.y = Math.sin(t * 1.2 + i * 1.6) * 0.08);
  r.star.rotation.y += dt * 1.4; r.star.position.y = 1.32 + Math.sin(t * 1.3 + ph + 1) * 0.04;
  r.book.visible = read; if (read) { r.hold.position.set(0, 0.95 + bob * 0.03, 0.66); r.book.rotation.x = -0.35; const f = ((t * 0.55 + ph) % 1); r.page.rotation.z = -Math.min(1, f / 0.5) * 2.4 * (f < 0.5 ? 1 : 0); }
  else r.hold.position.set(0, 0.95, 0.6);
  r.sh.scale.set(0.9 * (1 - bob * 0.04), 1, 0.9); }
function updCopilot(ch, t, dt) { const r = ch.r, k = Math.min(1, dt * 8), wk = ch.walking, act = ch.act, ph = ch.ph, idle = act === 'idle' && !wk, scan = act === 'scan' && !wk && ch.real, carry = (act === 'carry' || act === 'give') && !wk, stop = ch.pause > 0;
  r.wheels.forEach(w => w.rotation.x += (ch.v || 0) * dt / 0.15);   // 車輪で直線的に進む
  E(r.head.rotation, 'y', stop ? Math.sin(t * 7) * 0.8 : idle ? Math.sin(t * 0.9 + ph) * 0.8 : 0, Math.min(1, dt * 10)); E(r.head.rotation, 'x', scan ? 0.3 : 0, k);   // 止まるたびに首を振る／待機は首を回して周りを見る
  r.ledMat.emissiveIntensity = Math.sin(t * 3.2 + ph) > 0.2 ? 1 : 0.08;
  r.wand.visible = scan; r.clip.visible = scan || (idle && false); E(r.armR.rotation, 'x', scan ? -1.05 : carry ? -1.2 : 0, k); E(r.armL.rotation, 'x', scan ? -0.95 + Math.sin(t * 10) * 0.06 : carry ? -1.2 : 0, k);
  r.beam.position.x = scan ? Math.sin(t * 2.4) * 0.18 : 0; r.hold.position.set(0, 0.8, 0.5); }
function buildCopNew(a) {   // ./copilot.js（別担当が作る）が読めたときだけ使う。読めないときは従来の形
  const r = rig(), h = CM.makeCopilot(THREE, { color: a.color }); r.root.add(h.group); r.cop = h; const sz = new THREE.Box3().setFromObject(h.group).getSize(new THREE.Vector3()); r.top = sz.y; r.fw = sz.x; return r; }
function updCopNew(ch, t, dt) { const r = ch.r, pz = ch.walking ? 'walk' : (ch.act === 'bow' || ch.act === 'card') ? 'wave' : ch.mode === 'sit' ? 'sit' : (ch.act === 'scan' && ch.real) ? 'type' : 'stand'; if (r.cop.pz !== pz) { r.cop.pz = pz; r.cop.setPose(pz, 0.2); } r.cop.update?.(dt); r.hold.position.set(0, 0.8, 0.5); }
function buildGrok(a) {   // ./grok.js が読めたときだけ使う。読めないときは従来の形
  if (!GM?.makeGrok) return buildFam(a.color, FAM.opus);
  const r = rig(), h = GM.makeGrok(THREE); r.root.add(h.group); r.grk = h; const sz = new THREE.Box3().setFromObject(h.group).getSize(new THREE.Vector3()); r.top = sz.y; r.fw = sz.x; return r; }
function updGrok(ch, t, dt) { const r = ch.r; if (!r.grk) return;
  const pz = ch.walking ? 'walk' : (ch.act === 'bow' || ch.act === 'card') ? 'wave' : ['joy', 'talk', 'post'].includes(ch.act) ? ch.act : ch.mode === 'sit' ? 'sit' : ch.real ? 'phone' : 'stand';
  if (r.grk.pz !== pz) { r.grk.pz = pz; r.grk.setPose(pz, 0.2); } r.grk.update(dt, ch.walking ? (ch.v || 0) : 0); r.hold.position.set(0, 0.8, 0.5);
  const nc = AGB.grok?.readiness === 'not_configured' && !AGB.grok?.life?.while_offline;   // 未接続は薄く表示する。ただし未接続のまま生活する担当（life.while_offline、LAB-SPEC-life.md 1.1・LAB-SPEC-grok.md 7.1）は普通に表示する
  if (r.grk.nc !== nc) { r.grk.nc = nc; for (const m of Object.values(r.grk.mats)) { m.transparent = nc; m.opacity = nc ? 0.5 : 1; } } }
const STY = { night: { build: a => buildNight(a.color), upd: updNight, speed: 1.3, accel: 1.2, decel: 3 }, muse: { build: () => buildMuse(), upd: updMuse, speed: 1.0, accel: 0.9, decel: 1.6, turn: 2.6, calm: 1 }, duet: { build: a => buildDuet(a.color), upd: updDuet, speed: 1.9, accel: 1.6 }, claudeai: { build: a => buildClaudeAi(a.color), upd: updClaudeAi, speed: 1.7, accel: 1.4 }, grok: { build: a => buildGrok(a), upd: updGrok, speed: 2.2, accel: 1.8 }, claude: { build: a => buildOpus(a.color), upd: updOpus, speed: 1.5, accel: 1.25, decel: 3.2 }, sonnet: { build: a => buildSonnet(a.color), upd: updSonnet, speed: 3.8, accel: 3.4, decel: 6, cham: 0.7 }, haiku: { build: a => buildHaiku(a.color), upd: updHaiku, speed: 1.7, accel: 2.8, decel: 4.5 },
  codex: { build: () => buildCodex(), upd: updCodex, speed: 2.4, accel: 1.5, decel: 4, manh: 1, snap: 1 }, antigravity: { build: a => buildAnti(a.color), upd: updAnti, speed: 2.2, accel: 1.2, decel: 2.5, cham: 1.3, glide: 1 }, copilot: { build: a => CM?.makeCopilot ? buildCopNew(a) : buildCopilot(a.color), upd: (ch, t, dt) => ch.r.cop ? updCopNew(ch, t, dt) : updCopilot(ch, t, dt), speed: 2.6, accel: 2.4, decel: 5, manh: 1, stop: 0.55 } };
const chars = [], team = {};
const STAFF = new Set(AGS.filter(a => a.category === 'staff').map(a => a.id));
function makeChar(key, o = {}) {
  const role = o.role || ROLES[key], sty = o.sty || STY[key] || {}, r = o.build ? o.build() : sty.build ? sty.build(role.a) : (key === 'human' ? buildHuman : STAFF.has(key) ? () => buildStaffHuman(role.a) : () => buildFam(role.a?.color ?? '#d97757', FAM.opus))();
  addProps(r, key); const rawScale = o.scale != null ? o.scale : Math.min(1.18 * CSCALE * role.sc / r.top, 1.45 / (r.fw || 1.0)); const bs0 = rawScale; r.root.scale.setScalar(bs0); S.add(r.root); r.upd = sty.upd || r.upd;   // 人の造形（human.js）が自分で持つ姿勢の切り替えを、空の値で上書きしない
  r.root.rotation.order = 'YXZ'; const ch = { bs: bs0, boost: 1, key, role, r, root: r.root, sty, speed: sty.speed, stArr: 0, mode: 'stand', act: 'idle', steps: [], cur: null, kind: 'plan', ph: Math.random() * 6, j: { by: 0, bx: 0, aL: 0, aR: 0, aLz: 0, aRz: 0, hx: 0, hy: 0, lg: 0, lf: 0 }, T: {}, ry: 0, waitT: 0, seat: null, want: null, applied: null, real: false, task: '', items: [], bubbleText: '', faceUntil: 0, recvUntil: 0, marker: null, spawnT: 0, v: 0, pause: 0, fat: 0, busy: 0, stages: [] };
  ch.__ag = { ch, n: ++AGN, x: 0, z: 0, r: 0.3, vx: 0, vz: 0 };   // 回避の計算に使う、位置と半径の写し
  r.root.userData.ch = ch; r.root.traverse(o => o.userData.chRoot = ch); chars.push(ch); return ch; }
// ---------- 置き場 [x, z, 向き]。向きは +z が 0、+x が π/2。部屋の家具に合わせる（床の位置は freeNear で通れるマスに寄せる）。st は作業の段取り ----------
const SP = Object.fromEntries(Object.entries(LAY.stations || {}).filter(([k]) => k !== 'note').map(([k, v]) => [k, { ...v, pile: v.pile ? [v.pile[0], fyAt(v.pile[0], v.pile[1]) + v.pile[2], v.pile[1]] : undefined }]));   // 書類の山の位置（見た目）は stations の pile [x, z, 床からの高さ]   // 持ち場（待機の位置と作業の段取り）は layout.json の stations
// 夜勤さんの持ち場：stations に記録が無い間は、机（desk:night の利用位置）→ 宿直室の中央 → 仮眠・充電室の中央の順に作る（宿直室が間取りに無くても動く）
if (AGB.night && !SP.night) { const u = NW.uses['desk:night#0'], rm = LAY.rooms.find(r => r.id === PLACE_ROOM.night_room) || LAY.rooms.find(r => r.id === 'nap') || LAY.rooms[0], q = u ? [u.x, u.z, u.rot] : [...freeNear(rm.x + rm.w / 2, rm.z + rm.d / 2), Math.PI];
  SP.night = { idle: q, st: [{ at: q, act: 'type', dur: 1e9 }] }; }
if (SP.night && NW.uses['desk:night#0']) { const u = NW.uses['desk:night#0']; SP.night.use = u; SP.night.st = [{ ...SP.night.st[0], use: u }]; }   // 夜勤さんは、待機も机の作業も、机の椅子（利用位置 desk:night#0）に座って行う。持ち場（stations）は椅子の南の立つ位置
for (const a of AGS) { const sp = SP[a.id], ch = makeChar(a.id); team[a.id] = ch; ch.stages = sp ? sp.st : []; if (sp) { const [x, z] = freeNear(sp.idle[0], sp.idle[1]); place(ch, x, z, fyAt(x, z), sp.idle[2]); } }
for (const [k, seat] of Object.entries({ human: dskA })) { if (!ROLES[k]) continue; const c = makeChar(k); claim(c, seat); place(c, seat.x, seat.z, seat.y, seat.rot, true); c.mode = 'sit'; team[k] = c; }

// 忙しさ（実データ）＝机の書類の山の高さ＋作業の印の数。疲れ（計測できた利用枠だけ）＝姿勢が下がり、止まる時間が延びる。別の見た目で出す
const piles = {};
for (const a of AGS) { const sp = SP[a.id]; if (!sp?.pile) continue; const [x, y, z] = sp.pile, g = grp(x, y, z); if (y < 0.4) box(0.56, 0.05, 0.44, C.side, 0, 0, 0, g);
  const m = new THREE.Mesh(bxg(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: new THREE.Color(a.color).lerp(new THREE.Color(0xffffff), 0.8).getHex(), flatShading: true })); m.position.y = y < 0.4 ? 0.05 : 0; m.scale.set(0.42, 0.001, 0.32); m.castShadow = true; g.add(m); m.visible = false; piles[a.id] = m; }
function busyOf(id) { const doing = state.tasks.filter(t => t.status === 'doing' && t.assigned === id).length, n = team[id]?.items?.length || 0,
    sb = id === 'claude' ? [...subs.values()].filter(c => c.stage !== 'leaving' && c.sv.state !== 'unknown').length : 0; return { doing, n, sb, v: doing + n + sb }; }
const idleSpot = ch => { if (ch.rest) { const r = ch.rest; setWant(ch, r.x, r.z, 0, r.rot, r.mode, 'idle', r.use); return; } const u = SP[ch.key].use; if (u) return setWant(ch, u.x, u.z, 0, u.rot, 'sit', 'idle', u); const s = SP[ch.key].idle; setWant(ch, s[0], s[1], 0, s[2], 'stand', 'idle'); };
function goStage(ch, i) { const g = ch.stages[i]; ch.stg = g; ch.si = i; ch.stT = null; if (g.use) return setWant(ch, g.use.x, g.use.z, 0, g.use.rot, 'sit', g.act, g.use);   // use：椅子に座って行う作業（夜勤さんの机）
  setWant(ch, g.at[0], g.at[1], 0, g.at[2], 'stand', g.act); }
function spawnSub(sv, seated) {   // seated：再読み込みの直後の復元。ほかは必ず前庭から受付・ゲートを通る。列が満員なら null を返し、次の応答で入り直す（席に突然現れない）
  if (!seated && RQ.length >= QMAX) return null;
  const seat = SUB.seats.find(s => !s.used && !chars.some(c => !c.dying && !c.hidden && Math.hypot(c.root.position.x - s.x, c.root.position.z - s.z) < bodyOf(c).r + BODY.sub.r + 0.05)); if (!seat) return null;
  const ch = subChar(sv);
  Object.assign(ch, { seat, kind: 'job', stage: 'work', real: sv.state !== 'unknown', mark: sv.state === 'unknown' ? 'unk' : null }); seat.used = ch; subs.set(sv.id, ch);
  if (seated) { place(ch, seat.x, seat.z, seat.y, seat.rot, true); ch.mode = 'sit'; ch.act = sv.state === 'unknown' ? 'idle' : workAct(sv); return ch; }
  let sp; const then = [{ fn: c => { sp = parentSpot(c.sv, c); c.steps.unshift({ path: route(c.root.position.x, c.root.position.z, sp.x, sp.z), face: sp.face, near: 1.3 }); } },
    { fn: c => { c.act = 'carry'; c.r.doc.visible = true; c.handAt = null; if (!sp.away) hand(sp.ch, c); }, wait: 0.9 },
    { fn: c => { c.steps.unshift({ path: [[seat.x, seat.z]], use: seat.use, face: seat.rot }); } },
    { fn: c => { c.mode = 'sit'; c.act = c.sv.state === 'unknown' ? 'idle' : workAct(c.sv); c.r.doc.visible = false; c.stage = 'work'; if (c.pendingLeave) leaveSub(c, c.pendingLeave); }, wait: 0.2 }];   // 前庭 → 受付 → ゲート → 親の席 → 書類を受け取る → 作業台
  if (startEntry(ch, { eventId: sv.id, then })) ch.stage = 'enter';
  else { RC.direct++; place(ch, seat.x, seat.z, seat.y, seat.rot, true); ch.mode = 'sit'; ch.act = sv.state === 'unknown' ? 'idle' : workAct(sv); ch.steps = []; }
  return ch; }
function leaveSub(ch, how) {   // done：書類を親に届けて退館。fail：赤い印を出して退館。quiet：席を譲る。入館の途中なら、席に着いてから退館する
  if (ch.stage === 'enter') { ch.pendingLeave = how; ch.real = false; return; }
  let sp; const gone = { fn: c => { abortVisit(c); c.dying = true; S.remove(c.root); chars.splice(chars.indexOf(c), 1); subs.delete(c.sv.id); markers.get(c)?.remove(); markers.delete(c); } };
  const out = [{ until: () => XQ.length < QMAX }, ...exitSteps()];   // 退館の列がいっぱいなら、空くまで待ってからゲートへ向かう（突然消えない）
  ch.stage = 'leaving'; ch.real = false; ch.mark = how === 'fail' ? 'fail' : null; ch.cur = null; ch.kind = 'job'; ch.departingSeat = ch.seat;
  ch.steps = how === 'done' ? [{ fn: c => { c.mode = 'stand'; c.act = 'carry'; c.r.doc.visible = true; sp = parentSpot(c.sv, c); c.steps.unshift({ path: route(c.root.position.x, c.root.position.z, sp.x, sp.z), face: sp.face, near: 1.3 }); } }, { fn: c => { c.act = 'give'; c.handAt = null; if (!sp.away) hand(sp.ch, c); }, wait: 0.7 },
      { fn: c => { c.r.doc.visible = false; c.act = 'idle'; } }, ...out, gone]
    : [{ fn: c => { c.mode = 'stand'; c.act = 'idle'; }, wait: how === 'fail' ? 2.2 : 0.2 }, ...out, gone]; }
// ---- dot（受付・演出専用）：来館者への挨拶・見送り・呼び鈴への反応を優先し、それ以外は PC・書類・電話・居眠りを繰り返す ----
const D = { ch: null, cues: [], cur: null, idle: null, last: 0 };
function dotCue(list, tgt) { if (!D.ch) return; D.cues = list.map(([p, d]) => ({ p, d, tgt })); D.cur = null; D.last = simT; }
const DOT_PC = -1.13;   // 受付の席から PC を向く角度
function tickDot(t) { const c = D.ch; if (!c) return;
  if (!D.cur || t > D.cur.until) { D.cur = null; const n = D.cues.shift(); if (n) D.cur = { ...n, until: t + n.d }; }
  let p, face = 0;
  if (D.cur) { p = D.cur.p; const q = D.cur.tgt?.root?.position; if (q) face = Math.atan2(q.x - c.root.position.x, q.z - c.root.position.z); D.last = t; }
  else if (t - D.last > 90 && (h => h >= 23 || h < 7)(new Date().getHours())) p = 'doze';   // 夜に、来館者が 90 秒いないと居眠りする
  else { if (!D.idle || t > D.idle.until) D.idle = { p: ['type', 'phone', 'plan', 'type', 'phone', 'tidy'][Math.floor(Math.random() * 6)], until: t + 8 + Math.random() * 8 }; p = D.idle.p; if (p === 'type') face = DOT_PC; }   // 受付の仕事：PC・各部署への電話・予定の確認・書類（演出）
  lab.deskAct = p === 'phone' ? '電話' : p === 'plan' ? '予定確認' : null; c.dpose = p === 'plan' ? 'idle' : p; c.ry = face; setScreen(RCP.scr, p === 'type', 0x5ea8ef, t);
  const s = D.sec; if (s) { const q = lab.dotTopic?.(); if (!q && (!D.sidle || t > D.sidle.until)) D.sidle = { p: ['type', 'tidy', 'idle'][Math.floor(Math.random() * 3)], until: t + 8 + Math.random() * 10 }; s.dpose = q || D.sidle.p; s.ry = 0; } }   // 秘書（白）：作業の区分ごとの動き（aides.js）。待機中は PC と書類
function buildDot(colors) { const r = rig();
  if (DM?.makeDot) { const h = DM.makeDot(THREE, colors ? { colors } : undefined); r.root.add(h.group); r.dot = h; } else { P(r.head, new THREE.IcosahedronGeometry(0.3, 1), 0x5ea8ef, 0, 0.35, 0); RB(0.3, 0.3, 0.25, 0xeef5fc, 0, 0.15, 0, r.body); }
  r.top = 1; r.fw = 0.62; return r; }
function updDot(ch, t, dt) { const d = ch.r.dot; if (d) { d.setPose(ch.walking ? 'walk' : ch.dpose || 'idle', 0.2); d.update(dt, ch.v || 0); } }
if (ROLES.dot) { const c = makeChar('dot', { role: ROLES.dot, build: buildDot, scale: 1.15, sty: { upd: updDot } }); { const u = NW.uses['reception#0']; place(c, u.x, u.z, 0, u.rot, true); c.mode = 'sit'; c.seat = { use: u }; } c.task = '受付'; D.ch = c; if (SHEET) c.root.visible = false; }
if (ROLES.dotsec) { const c = makeChar('dotsec', { role: ROLES.dotsec, build: () => buildDot({ cloud: 0xeef1f6, cloudL: 0xffffff }), scale: 1.15, sty: { upd: updDot } }), u = NW.uses['secretary_desk#0']; if (u) { place(c, u.x, u.z, 0, u.rot, true); c.mode = 'sit'; c.seat = { use: u }; } else c.root.visible = false; c.task = '秘書'; D.sec = c; if (SHEET) c.root.visible = false; }   // 秘書（白）
// ---- 新しい研究員の歓迎：agents.json の registered_on が今日で、この端末でまだ見ていない担当。入館証を受け取って入り直す ----
const WKEY = 'lab.welcomed', today = () => new Date().toLocaleDateString('sv-SE');
function welcome(id) { const c = team[id], a = AGB[id]; if (!a) return false; let seen = []; try { seen = JSON.parse(localStorage[WKEY] || '[]'); } catch (e) { } if (!seen.includes(id)) { seen.push(id); try { localStorage[WKEY] = JSON.stringify(seen); } catch (e) { } }
  RLOG.unshift({ t: Date.now(), kind: '歓迎', label: a.name }); sfx('chime'); dotCue([['happy', 2.4], ['wave', 1.4]]);
  if (!c || c.hidden || c.working || c.rest || c.visit || c.kind === 'job' || RQ.length >= QMAX - 1) return false;   // 作業中・休憩中・移動中の担当は動かさない（dot だけが歓迎する）
  c.kind = 'job'; c.cur = null; c.applied = null; c.badge = true; c.restPlaced = true; c.steps = [...exitSteps(false), ...entrySteps(c, false)]; rcLog(c, 'welcome'); return true; }
function welcomeCheck() { if (SHEET || DEMO) return; let seen = []; try { seen = JSON.parse(localStorage[WKEY] || '[]'); } catch (e) { }
  AGS.filter(a => a.registered_on === today() && !seen.includes(a.id)).forEach((a, i) => setTimeout(() => welcome(a.id), 4000 + i * 30000)); }
const subs = new Map(); let firstSubs = true, overflow = 0;
const HAT = m => /sonnet/.test(m) ? C.yel : /haiku/.test(m) ? C.cyan : C.blue, MODEL = m => /sonnet/.test(m) ? 'Sonnet' : /haiku/.test(m) ? 'Haiku' : /fable/.test(m) ? 'Fable' : /opus/.test(m) ? 'Opus' : (m || '既定');
const workAct = sv => /文献|論文|読|調査|read|survey|literature/i.test(sv.description || '') ? 'read' : 'type';
const TYPELBL = { impl: '実装', research: '調査', agg: '集計', plain: '一般' };
const taskType = sv => { const t = `${sv.description || ''} ${sv.type || ''}`;   // 仕事の種類を、説明文とモデルから単純な語で判定する。判定できなければ plain
  return /文献|論文|調査|探索|読|literature|paper|survey|research|search|explore|read|review|investigat/i.test(t) ? 'research' : /実装|コード|スクリプト|修正|テスト|ビルド|描画|implement|fix|refactor|code|script|build|test|edit|write/i.test(t) ? 'impl'
    : /集計|形式|転記|整理|表|aggregate|count|tally|format|transcri|summar|table/i.test(t) || /haiku/.test(sv.model || '') ? 'agg' : 'plain'; };
function buildSub(sv) {   // 親の体型を小さくして残し（モデルで決める）、仕事の種類で帽子・道具・動きを変える
  const m = sv.model || '', isCodex = sv.owner === 'codex', Pm = isCodex ? { H: 1.45, h: 0.46, w: 0.6 } : /sonnet/.test(m) ? FAM.sonnet : /haiku/.test(m) ? FAM.haiku : FAM.opus, ty = taskType(sv), col = new THREE.Color(AGB.claude?.color ?? '#d97757').lerp(new THREE.Color(0xffffff), 0.3).getHex(), r = isCodex ? buildCodex() : buildFam(col, Pm), y0 = Pm.h + (Pm.plate ? 0.08 : 0), sx = Math.max(0.6, Pm.w);
  if (isCodex) { r.upd = updCodex; r.P = Pm; }
  if (ty === 'impl') { P(r.head, new THREE.SphereGeometry(0.3, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0xf2c230, 0, y0, 0, { s: [sx, 1, 1] }); P(r.head, new THREE.CylinderGeometry(0.34 * sx, 0.34 * sx, 0.04, 8), 0xe0a800, 0, y0, 0);
    r.sig.position.set(Pm.w / 2 + 0.32, 0.12, 0.08); RB(0.32, 0.2, 0.2, 0xe5484d, 0, 0.1, 0, r.sig, 0.03); RB(0.18, 0.04, 0.04, 0x8a6f3c, 0, 0.24, 0, r.sig, 0.01); }
  else if (ty === 'research') { P(r.head, new THREE.CylinderGeometry(0.28, 0.3, 0.1, 8), 0x2f7de1, 0, y0 + 0.05, 0); RB(0.32, 0.03, 0.2, 0x2f7de1, 0, y0 + 0.03, 0.28, r.head, 0.01);
    r.sig.position.set(Pm.w / 2 + 0.3, 0.2, 0.1); P(r.sig, new THREE.TorusGeometry(0.12, 0.03, 5, 10), 0x8a6f3c, 0, 0.28, 0); P(r.sig, new THREE.CylinderGeometry(0.02, 0.02, 0.26, 5), 0x8a6f3c, 0, 0.05, 0); P(r.sig, new THREE.CircleGeometry(0.11, 10), 0xcfeeff, 0, 0.28, 0.005); }
  else if (ty === 'plain') { P(r.head, new THREE.ConeGeometry(0.28, 0.4, 6), HAT(m), 0, y0 + 0.2, 0); P(r.head, new THREE.CylinderGeometry(0.34, 0.34, 0.05, 6), HAT(m), 0, y0, 0); }
  r.top = Pm.H + 0.45; return r; }
function subChar(sv) { const ty = taskType(sv), rb = buildSub(sv), ch = makeChar('sub', { role: { label: `${sv.owner === 'codex' ? 'Codex ' : ''}サブエージェント（${MODEL(sv.model)}・${TYPELBL[ty]}）`, job: '親から受けた仕事', sc: 1, acc: HAT(sv.model) }, build: () => rb, scale: (SUBREG?.look?.size ?? 0.5) * 1.17 / rb.P.H, sty: { stop: ty === 'research' ? 0.7 : 0 } });
  Object.assign(ch, { sub: true, sv, subType: ty, crateOn: ty === 'agg', speed: { impl: 5.4, research: 3.0, agg: 3.6, plain: 4.4 }[ty] }); return ch; }
function reconcileSubs(list) {   // 実際の状態から、表示を計算し直す。再読み込みの直後は、歩かず席に座った状態から始める
  state.agents = list; const byId = new Map(list.map(a => [a.id, a])), now = Date.now() / 1000;
  for (const [id, ch] of subs) { if (ch.stage === 'leaving') continue; const sv = byId.get(id) || { ...ch.sv, state: 'done' }; ch.sv = sv;
    if (sv.state === 'done') leaveSub(ch, 'done'); else if (sv.state === 'failed') leaveSub(ch, 'fail');
    else if (sv.state === 'unknown') { ch.real = false; ch.mark = 'unk'; if (ch.stage === 'work') ch.act = 'idle'; }
    else { if (ch.mark === 'unk') { ch.mark = null; if (ch.stage === 'work') ch.act = workAct(sv); } ch.real = true; ch.pendingLeave = null; } }
  const live = list.filter(a => a.state === 'starting' || a.state === 'running'), unk = list.filter(a => a.state === 'unknown' && now - a.updated < 3600);
  for (const a of [...live, ...unk]) { if (subs.has(a.id)) continue;
    if (!SUB.seats.some(s => !s.used) && a.state !== 'unknown') { const ev = [...subs.values()].find(c => c.sv.state === 'unknown' && c.stage === 'work'); if (ev) leaveSub(ev, 'quiet'); }
    spawnSub(a, firstSubs); }
  overflow = live.filter(a => !subs.has(a.id)).length; firstSubs = false; refreshChip(); }
// ---------- 姿勢（ボーンなし。部品のグループを回す） ----------
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
function settle(ch, t, dt) {   // 向きと床の高さ（共通）。snap：90 度ずつ向きを変える。fat：疲れで前かがみ
  let tgt = ch.ry; if (ch.faceUntil > t && ch.faceTo && !ch.walking) tgt = Math.atan2(ch.faceTo.x - ch.root.position.x, ch.faceTo.z - ch.root.position.z);
  if (ch.sty?.snap) ch.root.rotation.y = Math.round(tgt / (Math.PI / 2)) * Math.PI / 2; else ch.root.rotation.y += wrap(tgt - ch.root.rotation.y) * Math.min(1, dt * (ch.sty?.turn ?? 10));   // turn：向きを変える速さ（Muse はゆっくり）
  const ly = lie(ch), r = ch.root; r.rotation.x = ly ? 0 : ch.fat * 0.14; const fy = fyAt(r.position.x, r.position.z); r.position.y += (fy - r.position.y) * Math.min(1, dt * 12);
  r.matrixAutoUpdate = !ly; if (ly) { r.updateMatrix(); r.matrix.multiply(LIEM); r.matrixWorldNeedsUpdate = true; } }
// 姿勢 lie（仮眠のベッド。利用位置の pose が lie）：着いたら仰向けに寝る。位置（root.position）は利用位置のまま動かさず、描画の行列だけを、足元から 0.53 m 上の点を軸に 90 度倒す
// （足元は前へ 0.53 m・上へ 0.53 m、頭は枕の側へ。衝突・回避・貫通の判定は利用位置のまま行う）
const LIEM = new THREE.Matrix4().makeTranslation(0, 0.53, 0).multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)).multiply(new THREE.Matrix4().makeTranslation(0, -0.53, 0));
function lie(ch) { const u = ch.rest?.use, p = ch.root.position;
  ch.lie = !!(u && u.pose === 'lie' && ch.mode === 'sit' && !ch.walking && !ch.cur && !ch.steps.length && Math.hypot(p.x - u.x, p.z - u.z) < 0.3); return ch.lie; }
function pose(ch, t, dt) {
  if (ch.r.upd) { ch.r.upd(ch, t, dt); settle(ch, t, dt); return; }
  const T = ch.T, ph = ch.ph; T.by = 0; T.bx = 0; T.aL = 0; T.aR = 0; T.aLz = 0; T.aRz = 0; T.hx = 0; T.hy = 0; T.lg = 0; T.lf = 0;
  let book = false, doc = false, crate = false;
  if (ch.mode === 'sit' && !ch.walking && !ch.lie) { T.by = -0.13; T.lf = -1.2; }
  const act = ch.walking ? 'walk' : ch.act;
  if (act === 'walk') { const s = Math.sin(t * 10 + ph); T.lg = s * 0.75; T.aL = -s * 0.6; T.aR = s * 0.6; T.by = Math.abs(s) * 0.05; if (ch.r.doc.visible) { T.aL = T.aR = -1.1; T.lg = s * 0.75; } T.hy = 0; T.lf = 0; }
  else if (act === 'type') { T.aL = -1.0 + Math.sin(t * 13 + ph) * 0.14; T.aR = -1.0 + Math.sin(t * 13 + ph + 2) * 0.14; T.hx = 0.14; T.bx = 0.05; }
  else if (act === 'read') { T.aL = T.aR = -1.05; T.hx = 0.35; book = true; ch.r.page.rotation.z = Math.max(0, Math.sin(t * 1.3 + ph)) * -1.2; }
  else if (act === 'server') { T.aR = -1.35 + Math.sin(t * 3 + ph) * 0.22; T.aL = -0.35; T.hx = -0.08; T.bx = 0.08; T.hy = Math.sin(t * 1.4) * 0.1; }
  else if (act === 'meet') { T.hx = 0.13 * Math.sin(t * 2.6 + ph) + 0.05; T.aR = Math.sin(t * 0.9 + ph) > 0.7 ? -1.2 : -0.35; T.aL = -0.35; T.hy = Math.sin(t * 0.7) * 0.25; }
  else if (act === 'point') { T.aR = -2.5 + Math.sin(t * 2) * 0.12; T.aL = -0.2; T.hy = -0.25; T.hx = -0.05; }
  else if (act === 'carry') { T.aL = T.aR = -1.15; doc = true; }
  else if (act === 'give') { T.aL = T.aR = -1.45; T.hx = 0.1; doc = true; }
  else if (act === 'bow') { T.bx = 0.45; T.hx = 0.25; T.aL = T.aR = 0.1; }
  else if (act === 'card') { T.aR = -1.35; T.aL = -0.1; T.hx = 0.15; }
  else { T.hy = Math.sin(t * 0.6 + ph) * 0.55; T.hx = Math.sin(t * 0.35 + ph * 2) * 0.06; T.aL = Math.sin(t * 1.5 + ph) * 0.04; T.aR = -T.aL; if (ch.mode === 'sit') { T.aL = -0.35; T.aR = -0.35; } if (ch.key === 'human') { T.aL = T.aR = -1.0; T.hy = Math.sin(t * 0.4 + ph) * 0.2; T.hx = 0.1 + 0.4 * Math.max(0, Math.sin(t * 0.5 + ph)); } }   // 人：タブレットを両手で持ち、ときどき画面を見る
  if (ch.recvUntil > t) { T.aL = T.aR = -1.35; T.hx = 0.05; T.hy = 0; }
  if (ch.pause > 0) { T.hy = Math.sin(t * 6) * 0.7; T.hx = 0.1; }
  ch.r.book.visible = book; ch.r.crate.visible = !!ch.crateOn;
  const j = ch.j, k = Math.min(1, dt * (act === 'walk' ? 22 : 9)); for (const n in T) j[n] += (T[n] - j[n]) * k;
  const r = ch.r; r.body.position.y = j.by; r.body.rotation.x = j.bx; r.armL.rotation.x = j.aL; r.armR.rotation.x = j.aR; r.armL.rotation.z = j.aLz; r.armR.rotation.z = j.aRz; r.head.rotation.x = j.hx; r.head.rotation.y = j.hy;
  r.legs.forEach(l => l.rotation.x = j.lf + l.userData.s * j.lg);
  r.hold.position.set(0, 0.55 + (ch.mode === 'sit' && !ch.walking ? -0.1 : 0), 0.42);
  r.body.scale.y = 1 + 0.012 * Math.sin(t * 2.2 + ph);
  settle(ch, t, dt);
}
if (SHEET) { const sil = Q.get('sheet') === 'sil', pz = Q.get('pose') || 'idle';   // 開発用：全員を横に並べる。?sheet=sil で黒一色（シルエット）、&pose=walk|work
  worldKids.forEach(o => o.visible = false); S.background = new THREE.Color(0xffffff); if (sil) { S.overrideMaterial = new THREE.MeshBasicMaterial({ color: 0x000000 }); chars.forEach(c => c.r.sh.visible = false); }
  const rv = new THREE.Vector3(1, 0, -1).normalize(), fw = new THREE.Vector3(1, 0, 1).normalize(), ais = AGS.map(a => team[a.id]), subsL = [{ description: '実装：スクリプトを直す', model: 'claude-sonnet-5' }, { description: '文献を調べる', model: 'claude-opus-5-5' }, { description: '集計と形式チェック', model: 'claude-haiku-5' }, { description: '設計の確認', model: 'claude-opus-5-5' }].map(sv => subChar(sv));
  [ais, subsL].forEach((row, ri) => row.forEach((c, i) => { const u = (i - (row.length - 1) / 2) * 1.9, pos = rv.clone().multiplyScalar(u).addScaledVector(fw, ri * 2.6 - 1.0); c.root.position.set(pos.x, 0, pos.z); c.ry = Math.PI / 4; c.root.rotation.y = c.ry; c.mode = 'stand'; c.act = 'idle'; freeSeat(c);
    if (pz === 'walk') { c.walking = true; c.v = c.speed; } if (pz === 'work' && c.stages?.length) { c.working = true; c.stg = c.stages[0]; c.act = c.stg.act; c.real = true; if (c.key === 'codex') c.stArr = 0; } }));
  if (team.human) team.human.root.visible = false; if (sil) chars.forEach(c => c.r.sh.visible = false);
  goTo({ t: fw.clone().multiplyScalar(0.8).setY(0.6), zoom: innerWidth / (ais.length * 1.9 + 1) / (innerHeight / (2 * HALF)) }, true); }

export { E, ROLES, DOTREG, FAM, buildFam, buildHuman, addProps, STY, chars, team, SP, piles, busyOf, idleSpot, goStage, leaveSub, D, dotCue, tickDot, buildDot,
  updDot, welcome, welcomeCheck, subs, overflow, MODEL, TYPELBL, reconcileSubs, pose };
