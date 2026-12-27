// lab/core/clones.js：所長（Opus）が 2 件以上の会話を同時に進めている間、会話ごとに 1 体の分身を出す（2026-12-28）。
//   分身の印：所長より小さい体、煙とともに現れて消える、足元の輪。会話の見分け：身に着けたアイテム（赤い鉢巻・青いヘッドホン・緑のマフラー）。輪も同じ色。
//   動き：その会話のいまの手順を、steps.js と同じ道具と身振りで演じる。その間、所長は手順の棚を指し棒で示す（lab.split）。
//   値は /api/agents の bg.sessions（bg_tasks.py）。slot＝アイテムの番号。会話が続く間は変わらない。4 件目からは「+N」の札だけを出す。
import * as THREE from 'three';
import { RM } from './config.js';
import { S } from './scene.js';
import { lab } from './state.js';
import { EQP } from './building.js';
import { FAM, buildFam, team } from './characters.js';
import { TOOL, ACT, LABEL, fuse, sub, bx, cy, sp } from './steps.js';
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches, { sin, cos, min, max, PI } = Math, r0 = RM.lead, SPOT = [[23.7, 0.6], [27.5, 1.0], [25.9, 0.5]], SC = 0.72;
// アイテム：頭（体の箱）の座標で作る。体の箱は幅 0.98・高さ 0.5・奥行き 0.7、目は高さ 0.31、腕の付け根は高さ 0.36
const ITEM = [
  { name: '赤い鉢巻', c: 0xd8343a, make(h) { fuse(h, [bx(1.14, 0.11, 0.76), 0xd8343a, 0, 0.47, 0], [cy(0.085, 0.085, 0.03, 14), 0xfbfaf5, 0, 0.47, 0.39, PI / 2], [sp(0.1), 0xb3242a, 0.6, 0.47, -0.12]);
    const T = [0, 1].map(i => { const g = sub(h, 0.64, 0.47, -0.12); fuse(g, [bx(0.5, 0.1, 0.025).translate(0.25, 0, 0), 0xd8343a]); g.rotation.y = 0.35 - i * 0.5; return g; }); return t => T.forEach((g, i) => g.rotation.z = -0.35 - i * 0.3 + 0.16 * sin(t * 4 + i * 1.3)); } },
  { name: '青いヘッドホン', c: 0x2f6fde, make(h) { const g = sub(h, 0, 0.5, 0); fuse(g, [new THREE.TorusGeometry(0.6, 0.05, 8, 26, PI), 0x2f6fde, 0, 0, 0], ...[-1, 1].flatMap(s => [[cy(0.2, 0.2, 0.13, 18), 0x2f6fde, s * 0.62, 0.03, 0, 0, 0, PI / 2], [cy(0.13, 0.13, 0.03, 16), 0xfbfaf5, s * 0.7, 0.03, 0, 0, 0, PI / 2]]), [cy(0.02, 0.02, 0.42, 6), 0x2a3340, -0.5, -0.2, 0.36, 0, 0, 0.9], [sp(0.05), 0x2a3340, -0.32, -0.34, 0.4]); return t => { g.scale.y = 1 + 0.02 * sin(t * 6); }; } },
  { name: '緑のマフラー', c: 0x2e9e5b, make(h) { fuse(h, [bx(1.08, 0.15, 0.82), 0x2e9e5b, 0, 0.12, 0], [bx(1.09, 0.035, 0.83), 0xf4e7b0, 0, 0.12, 0]); const g = sub(h, 0.27, 0.12, 0.44); fuse(g, [bx(0.22, 0.4, 0.05).translate(0, -0.18, 0), 0x2e9e5b], [bx(0.225, 0.05, 0.055), 0xf4e7b0, 0, -0.28, 0], [bx(0.26, 0.17, 0.09), 0x25834b]); return t => { g.rotation.x = -0.12 + 0.1 * sin(t * 2.3); g.rotation.z = 0.08 * sin(t * 1.7); }; } }];
const C = [];   // slot → 分身
function build(i) { const it = ITEM[i], [x, z] = SPOT[i], g = new THREE.Group(); g.position.set(x, r0.floor_h, z); g.rotation.y = PI / 4; S.add(g); const col = '#' + (team.claude.role.acc ?? 0xd97757).toString(16).padStart(6, '0'), r = buildFam(col, FAM.opus); r.root.scale.setScalar(SC * team.claude.bs); g.add(r.root); r.sh.visible = false;
  const wear = it.make(r.head), ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.6, 36).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: it.c, transparent: true, opacity: 0.85, depthWrite: false })); ring.position.y = 0.02; g.add(ring);
  const smoke = [...Array(7)].map((_, k) => { const m = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, depthWrite: false })); m.userData.a = k / 7 * PI * 2; g.add(m); return m; });
  const box = new THREE.Box3(new THREE.Vector3(x - 0.55, r0.floor_h, z - 0.55), new THREE.Vector3(x + 0.55, r0.floor_h + 1.1, z + 0.55)), c = { g, r, wear, ring, smoke, holder: sub(r.root), props: {}, row: null, t0: 0, on: false, J: null, asked: -99 };
  c.card = { id: 'clone' + i, name: `所長の分身（${it.name}）`, zone: 'lead', box, note: () => `所長が同時に進めている会話の 1 つ。${c.row?.chat ? `会話：${c.row.chat}。` : ''}いまの手順：${c.row?.desc || LABEL[c.row?.kind] || '次の手順を考えている'}${c.row?.on ? '（実行中）' : ''}。` }; return c; }
let plus = null, more = 0;
function setMore(n) { if (n === more) return; more = n; if (!plus) { const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64; plus = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthTest: false })); plus.cv = cv; plus.scale.set(0.8, 0.4, 1); plus.position.set(29.5, r0.floor_h + 1.5, 1.2); S.add(plus); }
  plus.visible = n > 0; const g = plus.cv.getContext('2d'); g.clearRect(0, 0, 128, 64); g.fillStyle = '#2a3340'; g.beginPath(); g.roundRect(4, 4, 120, 56, 28); g.fill(); g.fillStyle = '#fff'; g.font = 'bold 38px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('+' + n, 64, 34); plus.material.map.needsUpdate = true; }
export function applyClones(rows) {   // rows が無い（古い値・公開版の未対応）か 1 件以下なら、分身は出さない
  const L = Array.isArray(rows) && rows.length > 1 ? rows : [], now = performance.now() / 1000, shown = L.filter(s => ITEM[s.slot]);
  ITEM.forEach((_, i) => { const row = shown.find(s => s.slot === i), c = C[i] ??= row && build(i); if (!c) return; if (row) { if (row.kind === 'mcp' && row.t0 !== c.mcpAt) { c.mcpAt = row.t0; c.due = true; } c.row = row; } if (!!row === c.on) return; c.on = !!row; c.t0 = now; const k = EQP.indexOf(c.card); if (row && k < 0) EQP.push(c.card); if (!row && k >= 0) EQP.splice(k, 1); });
  lab.split = shown.length > 0; setMore(L.length - shown.length); if (C.some(Boolean) && !looping) { looping = true; loop(); } }
let looping = false, last = performance.now() / 1000;
function loop() { requestAnimationFrame(loop); const now = performance.now() / 1000, dt = min(0.1, now - last), t = CALM ? 1.1 : now; last = now; if (lab.paused || lab.alarm) return;
  for (const c of C) { if (!c) continue; const u = min(1, (now - c.t0) / 0.7), vis = c.on || u < 0.45; c.g.visible = c.on || u < 1; if (!c.g.visible) continue; const pop = c.on ? max(0.01, min(1, (u - 0.25) / 0.45)) : 1; c.r.root.visible = c.ring.visible = vis && (!c.on || u > 0.25); c.r.root.scale.setScalar(SC * team.claude.bs * pop);
    c.smoke.forEach((m, k) => { m.visible = u < 1; const a = m.userData.a, q = 0.15 + u * 0.6; m.position.set(cos(a) * q, 0.35 + (k % 3) * 0.2 + u * 0.35, sin(a) * q); m.scale.setScalar(0.7 + u * 1.6); m.material.opacity = 0.95 * (1 - u); });   // 分身の煙
    if (c.due && now > (c.tool || 0) && !(now - c.asked < 90)) { c.asked = now; const q = c.g.position, got = () => { c.tool = performance.now() / 1000 + 45; c.asked = -99; }; if (lab.deliverTool) lab.deliverTool(q.x, q.y, q.z, got); else got(); }   // 道具（MCP）は、モノレールで届いてから使う
    if (c.due && now < c.tool) { c.due = false; c.use = now + 5; c.tool = now + 45; } const using = now < (c.use || 0);
    const kind = using ? 'mcp' : c.due ? 'wait' : c.row.kind === 'mcp' ? (c.row.on ? 'mcp' : 'think') : c.row.on || Date.now() / 1000 - c.row.t0 < 12 ? (TOOL[c.row.kind] ? c.row.kind : 'other') : 'think', A = ACT[kind]; if (c.kind !== kind) { c.kind = kind; c.k0 = now; }   // 手順が終わって 12 秒たったら、次を考えている姿にする
    const pr = c.props[kind] ??= (() => { const g = sub(c.holder); return { g, upd: TOOL[kind](g) }; })(); for (const k in c.props) c.props[k].g.visible = k === kind; c.holder.position.set(...A.at); pr.g.scale.setScalar(max(0.01, min(1, (now - c.k0) / 0.35))); pr.upd(t + c.r.root.id % 7); c.wear(t);
    const r = c.r, w = A.p(t + c.r.root.id % 7), T = [w.L[0], w.L[1], w.R[0], w.R[1], w.hx ?? 0, w.hy ?? 0, w.by ?? 0, w.bz ?? 0], f = min(1, dt * 14); c.J ??= [...T]; T.forEach((v, i) => c.J[i] += (v - c.J[i]) * f);
    [r.armL.rotation.x, r.armL.rotation.z, r.armR.rotation.x, r.armR.rotation.z, r.head.rotation.x, r.head.rotation.y, r.body.position.y, r.body.rotation.z] = c.J; } }
export const cloneState = () => ({ on: C.map(c => c?.on ? c.kind : null), more, tool: C.map(c => c?.due ? '待ち' : c?.tool > performance.now() / 1000 ? 'あり' : null), split: !!lab.split });
