// core/incident.js：公開版で PC と通信できない間の様子を、3D の中の出来事として控えめに表す（2026-12-27）。
//   sleep（お休み中）：館内を少し暗くし、計算機室の上に抜けた電源プラグを出す。館内の全員の頭の上に Z が浮かぶ。
//   alert（急な停止）：画面を開いている間に応答が止まってから ALERT_MS の間。計算機室に注意の円すいと、ゆっくり回る赤い灯を出し、プラグが火花を散らす。過ぎたら sleep に変わる。
//   back（復旧）：応答が戻ってから 8 秒。プラグが差さり、灯が緑になる。
// 公開版から分かるのは、応答の有無のみである。PC の電源を切ったのか、故障したのかは区別できないため、カードにもそう書く。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { S, M } from './scene.js';
import { RM } from './config.js';
import { EQP } from './building.js';
import { chars } from './characters.js';
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches, ALERT_MS = 600000, NEED = 3, { sin, cos, PI, max, min } = Math;
let kind = null, lost = 0, fails = 0, was = false, backAt = 0, G = null;
const hm = t => new Date(t).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' });
export function report(ok, old) {   // old：応答はあるが値が古い（PC の負荷が高いだけのことが多い）。90 秒続くまで急な停止とみなさない
    // data.js が、/api/agents の取得のたびに呼ぶ
  const t = Date.now(); if (ok) { if (kind && kind !== 'back') { backAt = t; kind = 'back'; } if (kind === 'back' && t - backAt > 8000) kind = null; fails = 0; lost = 0; was = true; }
  else { fails++; if (was && !lost) lost = t; if (!was) { if (fails >= 2) kind = 'sleep'; } else if (fails >= NEED && (!old || t - lost > 90000)) kind = t - lost < ALERT_MS ? 'alert' : 'sleep'; }   // 開いている途中の 1〜2 回の失敗では、まだ出さない
  apply(); }
export const incident = () => kind;
const CARD = { id: 'incident', name: '', zone: 'srv', box: new THREE.Box3(), note: () => kind === 'alert' ? `${hm(lost)} に、研究所の PC からの応答が急に止まった。原因は、この画面からは分からない。10 分たっても戻らなければ、お休み中の表示に変わる。` : kind === 'back' ? '研究所の PC からの応答が戻った。' : '研究所の PC と通信できないため、AI の稼働は表示していない。PC の電源が切れているか、通信が途切れている。戻ると自動で元の表示になる。' };
function build() { const r = RM.srv, x = r.x + r.w / 2, z = r.z + r.d / 2, y = r.floor_h, bx = (w, h, d, a, b, c) => new THREE.BoxGeometry(w, h, d).toNonIndexed().translate(a, b, c), add = (g, geo, m, p = [0, 0, 0]) => { const q = new THREE.Mesh(geo, m); q.position.set(...p); g.add(q); return q; }, grp = (p, a = 0, b = 0, c = 0) => { const g = new THREE.Group(); g.position.set(a, b, c); p.add(g); return g; };
  const g = grp(S, x, y, z), up = grp(g, 0, 4.0, 0); up.scale.setScalar(2); CARD.box.set(new THREE.Vector3(x - 1.1, y + 2.6, z - 0.6), new THREE.Vector3(x + 1.1, y + 4.7, z + 0.6));
  const sock = grp(up, 0.5, 0, 0), plug = grp(up, -0.4, 0, 0); add(sock, bx(0.12, 0.44, 0.36, 0.06, 0, 0), M(0xf4f6f8)); add(sock, mergeGeometries([bx(0.02, 0.05, 0.05, -0.005, 0.07, 0), bx(0.02, 0.05, 0.05, -0.005, -0.07, 0)]), M(0x2a3441));
  add(plug, bx(0.24, 0.26, 0.2, 0, 0, 0), M(0x3d5a80)); add(plug, mergeGeometries([bx(0.14, 0.035, 0.05, 0.18, 0.07, 0), bx(0.14, 0.035, 0.05, 0.18, -0.07, 0)]), M(0xd8b24a)); add(plug, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.1, 0, 0], [-0.35, -0.02, 0], [-0.5, -0.3, 0], [-0.42, -0.75, 0], [-0.55, -1.2, 0]].map(p => new THREE.Vector3(...p))), 18, 0.028, 6), M(0x2a3441));
  const spark = [0, 1, 2, 3].map(() => add(up, new THREE.OctahedronGeometry(0.05), new THREE.MeshBasicMaterial({ color: 0xffd23f })));
  const w = RM.wel, cones = grp(g, w.x + w.w / 2 - x - 0.3, w.floor_h - y, 0), OR = M(0xf08a3c), WH = M(0xffffff); for (const [a, b] of [[0, -0.9], [0, 0.9], [0.5, 0]]) { const c = grp(cones, a, 0, b); add(c, bx(0.34, 0.04, 0.34, 0, 0.02, 0), OR); add(c, new THREE.CylinderGeometry(0.03, 0.14, 0.5, 12), OR, [0, 0.29, 0]); add(c, new THREE.CylinderGeometry(0.075, 0.1, 0.1, 12), WH, [0, 0.32, 0]); }
  const bm = new THREE.MeshLambertMaterial({ color: 0xe5484d, emissive: 0xe5484d, emissiveIntensity: 0.6 }), fan = new THREE.MeshBasicMaterial({ color: 0xe5484d, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }), bc = grp(g, 0, 4.9, 0); add(bc, new THREE.CylinderGeometry(0.17, 0.2, 0.07, 14), M(0x2a3441)); add(bc, new THREE.CylinderGeometry(0.12, 0.14, 0.2, 14), bm, [0, 0.13, 0]); const sweep = add(bc, mergeGeometries([0, PI].map(a => new THREE.ConeGeometry(0.42, 1.7, 14, 1, true).rotateZ(PI / 2).translate(0.85, 0, 0).rotateY(a))), fan, [0, 0.14, 0]);
  const zg = mergeGeometries([bx(0.22, 0.05, 0.05, 0, 0.1, 0), bx(0.22, 0.05, 0.05, 0, -0.1, 0), bx(0.05, 0.27, 0.05, 0, 0, 0).rotateZ(-0.75)]).rotateY(PI / 4), zz = new THREE.InstancedMesh(zg, new THREE.MeshBasicMaterial({ color: 0x5b7fb0 }), 90); zz.frustumCulled = false; S.add(zz);
  return { g, up, plug, spark, cones, bc, bm, fan, sweep, zz, w: 0 }; }
function apply() { const cv = document.querySelector('canvas'), i = EQP.indexOf(CARD); if (cv) { cv.style.transition = CALM ? '' : 'filter 2.5s'; cv.style.filter = kind === 'sleep' ? 'brightness(.78) saturate(.72)' : ''; }
  CARD.name = { sleep: '研究所はお休み中', alert: 'PC からの応答が止まった', back: '復旧した' }[kind]; if (kind && i < 0) EQP.push(CARD); if (!kind && i >= 0) EQP.splice(i, 1);
  if (kind && !G) { G = build(); loop(); } if (G) { G.g.visible = !!kind; G.zz.visible = kind === 'sleep'; G.cones.visible = kind === 'alert'; G.bc.visible = kind === 'alert' || kind === 'back'; const c = kind === 'back' ? 0x3fae6a : 0xe5484d; G.bm.color.set(c); G.bm.emissive.set(c); G.fan.color.set(c); } }
const m4 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3();
function loop() { requestAnimationFrame(loop); if (!kind) return; const t = CALM ? 1 : performance.now() / 1000; G.w += ((kind === 'back' ? 1 : 0) - G.w) * 0.08;
  G.plug.position.set(-0.4 + 0.6 * G.w, kind === 'back' ? 0 : 0.04 * sin(t * 1.3), 0); G.plug.rotation.z = (1 - G.w) * (-0.25 + 0.06 * sin(t * 1.1)); G.sweep.rotation.y = t * 1.6; G.bm.emissiveIntensity = 0.6 + 0.3 * sin(t * PI);   // 灯の明るさの変化は 2 秒に 1 回
  G.spark.forEach((s, i) => { const u = (t * 0.7 + i * 0.27) % 1; s.visible = kind === 'alert' && u < 0.5; s.position.set(0.1 + 0.25 * u * cos(i * 2.4), 0.3 * u * sin(i * 2.4 + 0.6), 0.2 * u); s.scale.setScalar(1 - u * 1.6); });
  if (kind === 'sleep') { let n = 0; for (const c of chars) { if (c.hidden || c.dying || !c.root.visible || n > 87) continue; const p = c.root.position; for (let i = 0; i < 3; i++) { const u = (t * 0.22 + i / 3 + (c.ph || 0)) % 1; v.set(p.x + 0.25 + u * 0.3, p.y + 1.35 + u * 0.75, p.z - 0.1); sc.setScalar((0.45 + u * 0.75) * min(1, (1 - u) * 4, u * 6)); G.zz.setMatrixAt(n++, m4.compose(v, q0, sc)); } } G.zz.count = n; G.zz.instanceMatrix.needsUpdate = true; } }
