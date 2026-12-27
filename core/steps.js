// lab/core/steps.js：いまの作業の手順（概要）を、文字ではなく、所長（Opus）の身振りと道具で表す（2026-12-27）。
//   演技：手順の種類ごとに違う道具を目の前に出し、カメラのほうを向いて使う。次の手順を考えている間は、頭の上で 3 つの玉が回る。
//   棚：終わった手順は、その道具の小さな模型になって後ろの棚（building.js の lead.plan）へ飛び、新しい順に左上から並ぶ。8 個を超えた古い物は消える。
// 値は /api/agents の bg.steps（bg_tasks.py が会話の記録から作る）。使うのは種類と時刻だけなので、公開版も同じ動きになる。文字の説明は、棚を押したときのカードだけに出す。
// 演技は、所長が持ち場（棚の横）か会議室で作業中の間だけ。「動きを減らす」設定では、姿勢と道具だけを示し、動かさない。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PUB } from './config.js';
import { S } from './scene.js';
import { lab, nextFrame } from './state.js';
import { EQP, FR, gF } from './building.js';
const LABEL = { wait: '完了を待つ', command: 'コマンドを実行', read: 'ファイルを読む', write: 'ファイルを書く', web: 'ウェブを調べる', agent: 'サブエージェントに頼む', mcp: 'MCP の道具を使う', say: '説明を書く', other: '道具を使う' };
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches, { sin, cos, abs, min, max, PI, floor } = Math, VM = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const bx = (w, h, d) => new THREE.BoxGeometry(w, h, d), cy = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n), sp = (r, n = 10) => new THREE.SphereGeometry(r, n, n - 2);
function fuse(par, ...parts) {   // [形, 色, x, y, z, 回転 x, y, z] を 1 つのメッシュにまとめる（描画は 1 回）
  const gs = parts.map(([g, c, x = 0, y = 0, z = 0, a = 0, b = 0, d = 0]) => { const q = (g.index ? g.toNonIndexed() : g.clone()).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(a, b, d)), new THREE.Vector3(1, 1, 1))); q.deleteAttribute('uv');
    const k = new THREE.Color(c), n = q.attributes.position.count, A = new Float32Array(n * 3); for (let i = 0; i < n; i++) k.toArray(A, i * 3); q.setAttribute('color', new THREE.BufferAttribute(A, 3)); return q; });
  const m = new THREE.Mesh(mergeGeometries(gs), VM); m.userData.dyn = 1; par.add(m); return m; }
const sub = (par, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); par.add(g); return g; };
const WH = 0xfbfaf5, INK = 0x2a3340, WOOD = 0xb98a55, GOLD = 0xe3b23c;
// ---- 道具：原点は底の中央、高さは約 0.8。戻り値の関数は、時刻 t の動き ----
let TERM = null, termN = -1;   // 端末の画面：全部の模型で 1 枚の絵を共有する。文は書かず、入力の印と、文字の代わりの短い棒で表す
const termMat = () => { if (!TERM) { const c = document.createElement('canvas'); c.width = 192; c.height = 130; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; TERM = { g: c.getContext('2d'), t, m: new THREE.MeshBasicMaterial({ map: t }) }; drawTerm(4.3); } return TERM.m; };
function drawTerm(t) { const n = floor(t * 12); if (!TERM || n === termN) return; termN = n; const g = TERM.g, R = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); }, last = floor(n / 9), part = (n % 9 + 1) / 9;
  R('#0d1420', 0, 0, 192, 130); R('#2b3648', 0, 0, 192, 15); ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(10 + i * 12, 7.5, 3.6, 0, 7); g.fill(); });
  for (let k = 0; k < 7; k++) { const i = last - 6 + k; if (i < 0) continue; const y = 22 + k * 15, q = i % 5, w = k === 6 ? part : 1; let x = 8;
    if (q === 0) { g.strokeStyle = '#4ade80'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(8, y); g.lineTo(14, y + 4.5); g.lineTo(8, y + 9); g.stroke(); x = 21; }   // 入力の行：> の印
    if (q === 3) { R('#34425a', 8, y + 1, 130, 8); R('#4ade80', 8, y + 1, 130 * w, 8); x = 8 + 130 * w; }   // 進み具合の棒
    else { let left = (60 + (i * 47) % 90) * w; for (let j = 0; left > 0; j++) { const l = min(left, 12 + (i * 13 + j * 17) % 24); R(q === 0 ? '#f4f7fb' : q === 4 ? '#4ade80' : ['#8fa3bd', '#5bb8f0', '#f0b35b'][(i + j) % 3], x, y + 1, l, 7); x += l + 5; left -= l; } }
    if (k === 6 && n % 6 < 4) R('#f4f7fb', x + 2, y - 1, 7, 11); }   // カーソル
  TERM.t.needsUpdate = true; }
const TOOL = {
  command(g, mini) {   // パソコン：黒い端末の画面に、入力の行と結果の行が流れる。演技では鍵盤を手前、画面を右に置く（所長を隠さない）。棚の模型では画面の前に鍵盤を置く
    const kb = sub(g, 0, mini ? 0 : 0.3, mini ? 0.3 : 0); kb.rotation.x = 0.22; const cap = (r, c) => [bx(0.066, 0.03, 0.066), r === 3 && c > 2 && c < 8 || (r * 7 + c * 5) % 11 ? 0xe8ecf2 : 0xe07a4f, (c - 5) * 0.08, 0.05, (r - 1.5) * 0.08];
    fuse(kb, [bx(0.94, 0.05, 0.38), INK, 0, 0.01, 0], ...[0, 1, 2, 3].flatMap(r => [...Array(11).keys()].map(c => cap(r, c)))); if (!mini) fuse(g, [bx(0.08, 0.28, 0.08), INK, 0, 0.14, 0], [bx(0.46, 0.04, 0.3), INK, 0, 0.02, 0]);
    const K = [[1, 2], [2, 4], [1, 7], [2, 8]].map(([r, c]) => fuse(kb, [bx(0.07, 0.035, 0.07), GOLD, (c - 5) * 0.08, 0.055, (r - 1.5) * 0.08]));
    const m = mini ? sub(g, 0, 0, -0.05) : sub(g, 0.98, 0, -0.35); fuse(m, [bx(1.0, 0.7, 0.07), INK, 0, 0.62, 0], [bx(0.1, 0.3, 0.06), 0x8a94a0, 0, 0.17, -0.03], [bx(0.44, 0.035, 0.28), 0x8a94a0, 0, 0.018, 0]);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.93, 0.63), termMat()); p.position.set(0, 0.62, 0.037); p.userData.dyn = 1; m.add(p);
    return t => { if (!mini) drawTerm(t); K.forEach((k, i) => k.position.y = -0.025 * max(0, sin(t * 11 + i * 1.7))); }; },
  read(g) { fuse(g, [bx(0.98, 0.05, 0.66), 0x3f6fb0, 0, 0.42, 0, 0.45], [bx(0.45, 0.07, 0.6), WH, -0.235, 0.47, 0.02, 0.45, 0, 0.07], [bx(0.45, 0.07, 0.6), WH, 0.235, 0.47, 0.02, 0.45, 0, -0.07], [cy(0.05, 0.05, 0.4), WOOD, 0, 0.2, 0], [cy(0.24, 0.26, 0.05), WOOD, 0, 0.02, 0]);   // 開いた大きな本：ページがめくれる
    const h = sub(g, 0, 0.51, 0.03); h.rotation.x = 0.45; const p = sub(h); fuse(p, [bx(0.43, 0.012, 0.58), 0xe9eef5, 0.22, 0, 0]); return t => { const u = (t * 0.6) % 1; p.rotation.z = min(1, u / 0.6) * PI * 0.97; p.visible = u < 0.62; }; },
  write(g) { fuse(g, [bx(0.9, 0.05, 0.62), WOOD, 0, 0.36, 0, 0.5], [bx(0.78, 0.03, 0.52), WH, 0, 0.395, 0.01, 0.5], [cy(0.05, 0.05, 0.34), WOOD, 0, 0.17, -0.05], [cy(0.24, 0.26, 0.05), WOOD, 0, 0.02, -0.05]);   // 傾いた画板：大きな鉛筆が線を引く
    const pl = sub(g, 0, 0.42, 0.01); pl.rotation.x = 0.5; const L = [-0.15, 0, 0.15].map(z => { const m = fuse(pl, [bx(0.6, 0.012, 0.045).translate(0.3, 0, 0), 0x2f8a5b, 0, 0, z]); m.position.x = -0.3; return m; }), q = sub(pl); fuse(q, [cy(0.05, 0.05, 0.52, 6), GOLD, 0.16, 0.36, 0, 0, 0, -0.45], [new THREE.ConeGeometry(0.05, 0.12, 6), 0xf0d6ad, 0.03, 0.07, 0, PI, 0, 0.45], [cy(0.052, 0.052, 0.08, 6), 0xe0707a, 0.29, 0.63, 0, 0, 0, -0.45]);
    return t => { const u = (t * 0.45) % 1.15, n = min(2, floor(u * 3)), f = min(1, u * 3 - n); L.forEach((l, i) => l.scale.x = max(0.001, i < n ? 1 : i === n ? f : 0)); q.position.set(-0.3 + 0.6 * f, 0.02 * abs(sin(t * 14)), -0.15 + 0.15 * n); }; },
  web(g) { fuse(g, [cy(0.22, 0.26, 0.06), WOOD, 0, 0.03, 0], [cy(0.035, 0.035, 0.2), WOOD, 0, 0.12, 0], [new THREE.TorusGeometry(0.37, 0.025, 6, 20, PI * 1.1), GOLD, 0, 0.5, 0, 0, 0, -PI * 0.75]);   // 回る地球儀
    const b = sub(g, 0, 0.5, 0); b.rotation.z = -0.3; const s = sub(b); fuse(s, [sp(0.32, 14), 0x4aa3d8], ...[[0.2, 0.12, 0.2, 0.13], [-0.22, 0.1, 0.17, 0.14], [0.05, -0.17, 0.24, 0.1], [-0.1, 0.16, -0.23, 0.15], [0.23, -0.06, -0.19, 0.11]].map(([x, y, z, r]) => [sp(r, 7), 0x67b36b, x, y, z])); return t => { s.rotation.y = t * 1.8; }; },
  agent(g) { const h = sub(g, 0, 0.55, 0); fuse(h, [new THREE.CylinderGeometry(0.28, 0.07, 0.5, 14, 1, false), 0x8b5fd0, 0, 0, 0.1, PI / 2], [cy(0.29, 0.29, 0.05, 14), WH, 0, 0, 0.36, PI / 2], [cy(0.08, 0.08, 0.14), INK, 0, 0, -0.2, PI / 2], [bx(0.07, 0.24, 0.09), INK, 0, -0.17, 0]);   // メガホン：呼び声の輪が広がる
    const R = [0, 1, 2].map(() => fuse(h, [new THREE.TorusGeometry(0.3, 0.028, 5, 18), GOLD])); return t => { h.rotation.x = -0.12 + sin(t * 9) * 0.03; R.forEach((r, i) => { const u = (t * 0.8 + i / 3) % 1; r.position.z = 0.42 + u * 0.55; r.scale.setScalar(0.5 + u * 0.8); r.visible = u < 0.92; }); }; },
  mcp(g) { fuse(g, [cy(0.24, 0.28, 0.06), INK, 0, 0.03, 0], [bx(0.1, 0.4, 0.1), INK, 0, 0.22, -0.1]);   // 大きな歯車を、スパナで回す
    const w = sub(g, 0, 0.5, 0); fuse(w, [cy(0.27, 0.27, 0.12, 20), 0xb0417a, 0, 0, 0, PI / 2], [cy(0.1, 0.1, 0.16, 6), WH, 0, 0, 0.02, PI / 2], ...Array.from({ length: 8 }, (_, i) => [bx(0.12, 0.13, 0.12), 0xb0417a, cos(i * PI / 4) * 0.31, sin(i * PI / 4) * 0.31, 0, 0, 0, i * PI / 4]));
    const s = sub(g, 0, 0.5, 0.13); fuse(s, [bx(0.08, 0.56, 0.05), 0xaab4c0, 0, -0.3, 0], [new THREE.TorusGeometry(0.12, 0.04, 5, 14, PI * 1.5), 0xaab4c0, 0, 0, 0, 0, 0, -PI / 4]); return t => { const u = (t * 0.7) % 1, f = min(1, u / 0.6), a = floor(t * 0.7) * PI / 4; w.rotation.z = a + f * PI / 4; s.rotation.z = 0.5 + (u < 0.6 ? f * PI / 4 : (1 - (u - 0.6) / 0.4) * PI / 4); }; },
  say(g) { const h = sub(g, 0, 0.5, 0); fuse(h, [bx(0.86, 0.46, 0.14), WH], [bx(0.74, 0.58, 0.14), WH], [new THREE.ConeGeometry(0.13, 0.28, 4), WH, -0.2, -0.36, 0, PI, 0, 0.35]);   // 立体の吹き出し：3 つの玉が順に跳ねる
    const D = [-0.22, 0, 0.22].map(x => { const m = fuse(h, [sp(0.08), 0xd9822b, 0, 0, 0.09]); m.position.x = x; return m; }); return t => { D.forEach((d, i) => d.position.y = 0.13 * max(0, sin(t * 6 - i * 0.9))); h.position.y = 0.5 + sin(t * 2) * 0.02; }; },
  wait(g) { const h = sub(g, 0, 0.42, 0); fuse(h, [cy(0.27, 0.27, 0.06), WOOD, 0, 0.39, 0], [cy(0.27, 0.27, 0.06), WOOD, 0, -0.39, 0], ...[0, 1, 2].map(i => [cy(0.022, 0.022, 0.76, 6), WOOD, cos(i * 2.1) * 0.23, 0, sin(i * 2.1) * 0.23]), [cy(0.2, 0.03, 0.34), 0xd6ecf5, 0, 0.18, 0], [cy(0.03, 0.2, 0.34), 0xd6ecf5, 0, -0.18, 0]);   // 砂時計：砂が落ちきると、ひっくり返る
    const a = fuse(h, [cy(0.205, 0.035, 0.3), GOLD, 0, 0.17, 0]), b = fuse(h, [new THREE.ConeGeometry(0.207, 0.24, 12), GOLD, 0, -0.22, 0]); a.position.y = 0; return t => { const u = (t / 5) % 1, f = min(1, u / 0.86), k = max(0, (u - 0.86) / 0.14); a.scale.setScalar(max(0.02, 1 - f)); a.visible = f < 0.97 && !k; b.scale.y = max(0.02, f); b.position.y = -0.34 * (1 - f); h.rotation.z = k * PI; if (k > 0.5) { b.visible = true; } }; },
  other(g) { fuse(g, [bx(0.76, 0.34, 0.42), 0xd14b3d, 0, 0.17, 0], [bx(0.78, 0.05, 0.44), INK, 0, 0.35, 0], [bx(0.12, 0.1, 0.03), GOLD, 0, 0.27, 0.22]); const l = sub(g, 0, 0.38, -0.2); fuse(l, [bx(0.76, 0.12, 0.42), 0xe0685b, 0, 0.06, 0.2], [bx(0.34, 0.05, 0.06), INK, 0, 0.17, 0.2]); const w = fuse(g, [bx(0.07, 0.4, 0.05), 0xaab4c0], [bx(0.18, 0.1, 0.05), 0xaab4c0, 0, 0.2, 0]);   // 道具箱
    return t => { const u = abs(sin(t * 1.5)); l.rotation.x = -1.2 * u; w.position.y = 0.2 + 0.42 * u; }; } };
// ---- 演技：腕（L・R の [前へ, 横へ]）、頭（縦・横）、体（上下・傾き）。道具の位置 at は、所長の足元からの [x, y, z] ----
const ACT = {
  command: { at: [0, 0.02, 0.86], p: t => ({ L: [-1.25 + 0.3 * sin(t * 11), 0.1], R: [-1.25 + 0.3 * sin(t * 11 + 2), -0.1], hx: 0.14, by: 0.025 * abs(sin(t * 5.5)) }) },
  read: { at: [0, 0.02, 0.92], p: t => ({ L: [-1.35, 0.25], R: [-1.35 + 0.35 * max(0, sin(t * 3.77)), -0.25], hx: 0.2, hy: 0.28 * sin(t * 1.6) }) },
  write: { at: [0, 0.02, 0.9], p: t => ({ L: [-1.1, 0.2], R: [-1.4 + 0.15 * sin(t * 14), -0.35 + 0.35 * ((t * 1.35) % 1)], hx: 0.18, hy: -0.2 + 0.4 * ((t * 1.35) % 1) }) },
  web: { at: [0, 0.02, 0.98], p: t => ({ L: [-1.0, 0.1], R: [-1.35, -0.5 + 0.5 * sin(t * 3)], hx: 0.05, hy: 0.2 * sin(t * 1.5), bz: 0.04 * sin(t * 3) }) },
  agent: { at: [0.3, 0.2, 0.62], p: t => ({ L: [0, -2.3 + 0.45 * sin(t * 7)], R: [-1.6, -0.2], hx: -0.12, by: 0.06 * abs(sin(t * 4.5)) }) },   // 左腕を振って呼ぶ
  mcp: { at: [0, 0.02, 0.92], p: t => { const f = (t * 0.7) % 1; return { L: [-1.2, 0.1], R: [-1.5 + 0.5 * (f < 0.6 ? f / 0.6 : 1 - (f - 0.6) / 0.4), -0.15], hx: 0.12, bz: 0.07 * (f < 0.6 ? f : 0.6 - f) }; } },
  say: { at: [0.72, 1.0, 0.1], p: t => ({ L: [-0.9 + 0.5 * sin(t * 2.6), -0.35], R: [-0.9 + 0.5 * sin(t * 2.6 + 1.8), 0.35], hx: 0.06 * sin(t * 5), hy: 0.2 * sin(t * 1.3), by: 0.02 * abs(sin(t * 5)) }) },
  wait: { at: [0, 0.02, 0.86], p: t => ({ L: [-0.5, 0.35], R: [-0.5, -0.35], hx: 0.12, hy: 0.35 * sin(t * 0.8), bz: 0.05 * sin(t * 1.6) }) },
  other: { at: [0, 0.02, 0.9], p: t => ({ L: [-1.1, 0.1], R: [-1.2 - 0.5 * abs(sin(t * 1.5)), -0.1], hx: 0.12 }) },
  think: { at: [0, 1.0, 0], p: t => ({ L: [-0.2, 0], R: [-2.3, -0.5], hx: -0.06, hy: 0.25 * sin(t * 0.9), bz: 0.05 * sin(t * 1.1) }) } };   // 手を頬に当てて考える
TOOL.think = g => { const B = [0xe07a4f, 0x5b8def, GOLD].map((c, i) => fuse(g, [sp(0.1 - i * 0.015), c])); return t => B.forEach((b, i) => b.position.set(cos(t * 2 + i * 2.1) * 0.34, 0.22 + 0.06 * sin(t * 3 + i), sin(t * 2 + i * 2.1) * 0.34)); };
const kindOf = k => TOOL[k] ? k : 'other', HOLD = 2.4;   // HOLD：1 つの演技を見せる最短の秒数。5 秒ごとの応答に複数の手順があれば、順に演じる
let list = [], queue = [], seen = null, cur = null, props = {}, holder = null, J = null, clock = 0, onNow = false;
// ---- 棚 ----
const shelf = FR['lead.plan'] ? gF('lead.plan') : null, minis = [], COLS = 4, cell = i => [-0.75 + (i % COLS) * 0.5, i < COLS ? 1.19 : 0.5, 0.2], M4 = new THREE.Vector3();
function addMini(s, i, fly) { const g = sub(shelf), upd = TOOL[kindOf(s.kind)](g, true); upd(1.1); g.scale.setScalar(0.5); const m = { id: s.id, g, upd, i, t0: performance.now(), from: null }; if (fly && holder) { m.from = shelf.worldToLocal(holder.getWorldPosition(M4).clone()).toArray(); } else g.position.set(...cell(i)); minis.push(m); }
export function applySteps(bg) {
  list = (Array.isArray(bg?.steps) ? bg.steps : []).filter(s => s && typeof s.t0 === 'number').slice(-8).map(s => ({ ...s, id: s.kind + s.t0 })); onNow = !!list.at(-1)?.on;
  if (!seen) seen = new Set(list.slice(0, -1).map(s => s.id));   // 画面を開いた直後は、最新の 1 件だけを演じる
  for (const s of list) if (!seen.has(s.id)) { seen.add(s.id); queue.push(kindOf(s.kind)); if (s.kind !== 'mcp' && Date.now() / 1000 - s.t0 < 90) lab.shipStep?.(s.kind); }   // 資料・Web・書き込みは、モノレールの荷にもなる（courier.js）。mcp は、使う人が自分で頼む
  queue = queue.slice(-4); if (seen.size > 200) seen = new Set(list.map(s => s.id));
  if (!shelf) return; const done = list.filter(s => !s.on).reverse(), first = !minis.length, t = performance.now();
  for (const m of [...minis]) { const i = done.findIndex(s => s.id === m.id); if (i < 0) m.out ??= t; else if (i !== m.i) { m.i = i; m.from = m.g.position.toArray(); m.t0 = t + i * 60; } }
  done.forEach((s, i) => { if (!minis.some(m => m.id === s.id)) addMini(s, i, !first); }); }
if (shelf) (function loop() { const t = performance.now();
  for (const m of [...minis]) { if (m.out) { const u = (t - m.out) / 500; m.g.scale.setScalar(max(0.001, 0.5 * (1 - u))); if (u >= 1) { shelf.remove(m.g); m.g.traverse(o => o.geometry?.dispose()); minis.splice(minis.indexOf(m), 1); } continue; }
    if (m.from) { const u = CALM ? 1 : max(0, min(1, (t - m.t0) / 900)), e = u * u * (3 - 2 * u), c = cell(m.i); m.g.position.set(...c.map((v, k) => m.from[k] + (v - m.from[k]) * e)); m.g.position.y += sin(u * PI) * 0.25; m.g.position.z += sin(u * PI) * 0.25; m.g.rotation.y = e * PI * 2; if (u >= 1) { m.from = null; m.g.rotation.y = 0; } } }   // 弧を描いて次の場所へ移る
  nextFrame(loop); })();
{ const q = EQP.find(e => e.id === 'plan'); if (q) { q.name = '作業の手順の棚'; q.note = () => list.length ? 'Opus が終えた手順の道具が、新しい順に左上から並ぶ。いまの手順（新しい順）：' + [...list].reverse().map((s, i) => `${i + 1}. ${(!PUB && s.desc) || LABEL[s.kind] || LABEL.other}${s.on ? '（実行中）' : ''}`).join('　') : 'Opus が終えた手順の道具が、新しい順に並ぶ。いまは作業をしていない。'; } }
// ---- 毎コマ（scene.js が、所長の姿勢を決めた後に呼ぶ）----
// 道具（MCP）：手元に無ければ、モノレールで届くのを待ってから使う（courier.js）。最後に使ってから 45 秒は手元にある
const KEEP = 45000, tool = { until: 0, asked: 0 };
function toolReady(ch) { const n = performance.now(); if (n < tool.until) return true; if (tool.asked && n - tool.asked < 90000) return false; tool.asked = n;
  const got = () => { tool.until = performance.now() + KEEP; tool.asked = 0; }, p = ch.root.position; if (lab.deliverTool) lab.deliverTool(p.x, p.y, p.z, got); else got(); return n < tool.until; }
const SHOW = 6;   // 会議中は、手順を 1 つ演じるのは 6 秒まで。あとは相談の身振りに戻る
lab.stepPose = (ch, t, dt) => {
  const p0 = ch.root.position, meet = ch.workRoom === 'meet' && (ch.act === 'point' || ch.act === 'meet'); lab.atMeet = ch.workRoom === 'meet'; let on = !lab.split && ch.real && !ch.walking && !ch.hidden && list.length > 0 && !!shelf && (meet || ch.act === 'point' && Math.hypot(p0.x - shelf.position.x, p0.z - shelf.position.z) < 2.3); const tt = CALM ? 1.1 : t; holder ??= sub(ch.root);
  if (on) { if (queue.length && (!cur || t - clock > HOLD)) { if (queue[0] !== 'mcp' || toolReady(ch)) { cur = queue.shift(); clock = t; if (cur === 'mcp') tool.until = performance.now() + KEEP; } else if (cur !== 'wait') { cur = 'wait'; clock = t; } }   // 道具が届くまでは、砂時計を見て待つ
    else if (!queue.length && cur !== 'think' && !onNow && t - clock > HOLD) { cur = 'think'; clock = t; } cur ??= 'think'; }   // 結果を受け取った後、次の手順までは考えている
  if (meet && (cur === 'think' || t - clock > SHOW && !queue.length)) on = false; holder.visible = on; if (!on) { J = null; return; }
  const A = ACT[cur], pr = props[cur] ??= (() => { const g = sub(holder); return { g, upd: TOOL[cur](g) }; })(); for (const k in props) props[k].g.visible = k === cur;
  holder.position.set(...A.at); const pop = CALM ? 1 : min(1, (t - clock) / 0.35); pr.g.scale.setScalar(max(0.01, pop * (1 + 0.25 * sin(pop * PI)))); pr.upd(tt);
  const r = ch.r, w = A.p(tt), T = [w.L[0], w.L[1], w.R[0], w.R[1], w.hx ?? 0, w.hy ?? 0, w.by ?? 0, w.bz ?? 0], k = min(1, dt * 14);
  J ??= [r.armL.rotation.x, r.armL.rotation.z, r.armR.rotation.x, r.armR.rotation.z, r.head.rotation.x, r.head.rotation.y, r.body.position.y, r.body.rotation.z]; T.forEach((v, i) => J[i] += (v - J[i]) * k);
  [r.armL.rotation.x, r.armL.rotation.z, r.armR.rotation.x, r.armR.rotation.z, r.head.rotation.x, r.head.rotation.y, r.body.position.y, r.body.rotation.z] = J; if (r.ptr) r.ptr.visible = false;
  const p = ch.root.position; ch.faceTo = { x: p.x + 1, z: p.z + 1 }; ch.faceUntil = t + 0.5; };   // カメラのほうを向く
export const stepState = () => ({ cur, shown: !!holder?.visible, tool: performance.now() < tool.until, asked: !!tool.asked, queue: [...queue], shelf: minis.map(m => [m.id, m.i, !!m.from]), n: list.length });
export { TOOL, ACT, LABEL, fuse, sub, bx, cy, sp };   // aides.js も同じ部品で道具を作る
