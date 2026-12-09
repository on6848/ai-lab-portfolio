// 本館 1 階の研究室（labs の担当）：AI 接続センター・VLM 読み取り実験室・データ分析・可視化室・試作工房・ロボット実験室
// 配置と SPOTS は 1f-labs-plan.js（three.js を使わない）。ここは形・画面・動きを作る
// 実記録と演出の区別：画面の隅に「● 実記録 ＋ 出典 ＋ 時刻」か「◌ 演出」を必ず描く
//   実記録の元：1f-labs-calls.json（log/events.jsonl の外部 AI の呼び出し、gen_1f_labs_data.py が作る）、1f-labs-vlm.json（pilot の結果）、/api/tasks、/api/figs・/figs/（予備実験の図）
//   共有版（?public=1 か window.LAB_PUBLIC）：上のどれも取りに行かない。画面は演出だけにし、カプセルは光らせない
import * as THREE from 'three';
import { Mesh, furniture, doll } from './kit.js';
import { ITEMS, SPOTS, ROOMS, Y, P, C0, RW } from './1f-labs-plan.js';   // P・RW の r は設計の半径（A 案：hq-radius.js の hqR で世界の半径へ変わる）
export { SPOTS, ROOMS };

const EXT = { groq: ['Groq', '#f55036'], openrouter: ['OpenRouter', '#6467f2'], codex: ['Codex（OpenAI）', '#5a7ff0'], antigravity: ['Antigravity（Google）', '#4285f4'], grok: ['Grok（xAI）', '#6b6b6b'], copilot: ['Copilot（GitHub）', '#b58ad6'] };
const LIT_DAYS = 7;   // この日数の間に呼び出しの記録がある接続先だけ光らせる
// 研究員の配置（プレビューの静止画用。動きの担当の生活の見本が動かすときは ctx.dolls = false）
const WHO = {
  'aic-console-w': ['haiku'], 'aic-console-e': ['sonnet'], 'aic-wait': ['subagent', null, 'subagent'], 'aic-view': ['human', 'human', 'codex'],
  'vlm-eval-1': ['subagent'], 'vlm-eval-2': ['subagent'], 'vlm-compare': ['sonnet', 'haiku'], 'vlm-docs': ['subagent'], 'vlm-explain': ['claude', 'subagent', 'subagent'],
  'ana-table': ['sonnet', 'codex', 'grok', 'haiku'], 'ana-round': ['subagent', null, 'subagent', null], 'ana-term-1': ['subagent'], 'ana-term-3': ['subagent'], 'ana-whiteboard': ['copilot', 'subagent'],
  'proto-bench': ['subagent', 'sonnet'], 'proto-tools': ['haiku'], 'proto-view': ['human', 'human'],
  'rob-console': ['haiku'], 'rob-maint': ['sonnet'], 'rob-arm': ['subagent'], 'rob-view': ['human', 'human', 'copilot'],
};

export function build(scene, ctx = {}, D) {
  const pub = !!ctx.public || new URLSearchParams(location.search).get('public') === '1' || !!window.LAB_PUBLIC;
  if (D) { const f = D.buildings.find(b => b.id === 'hq').floors.find(f => f.level === 1); if (Math.abs(f.y - Y) > 1e-6) console.warn('1f-labs：floors.json の床の高さが plan の Y と違う', f.y, Y); }
  const out = [], M = new Mesh(), here = new URL('.', import.meta.url);
  const lam = new THREE.MeshLambertMaterial({ vertexColors: true });
  const glass = new THREE.MeshLambertMaterial({ color: '#cfe6f2', transparent: true, opacity: 0.28, depthWrite: false });
  const glow = c => new THREE.MeshBasicMaterial({ color: c });
  const add = (o, list = out) => { scene.add(o); list.push(o); return o; };
  const ticks = [];
  const tickHost = new THREE.Object3D();   // 動き（演出）は描画の直前に 1 回だけ進める

  // ---- 画面（canvas の絵を貼る板）
  const screens = {};
  function plane(it, w, h, cy, flat) {
    const cv = document.createElement('canvas'); cv.width = Math.round(Math.min(1024, 256 * w / Math.max(0.3, Math.min(w, h)))); cv.height = Math.round(cv.width * h / w);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex }));
    const nx = Math.sin(it.ry), nz = Math.cos(it.ry), off = (it.d || 0) / 2 + 0.012;
    if (flat) { m.rotation.order = 'YXZ'; m.rotation.set(-Math.PI / 2, it.ry, 0); m.position.set(it.x, cy, it.z); }
    else { m.rotation.y = it.ry; m.position.set(it.x + nx * off, cy, it.z + nz * off); }
    add(m); (screens[it.canvas] ||= []).push({ cv, tex });
    return m;
  }
  const paint = (key, fn) => { for (const s of screens[key] || []) { const g = s.cv.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); fn(g, s.cv.width, s.cv.height); s.tex.needsUpdate = true; } };

  // ---- 形
  const rot = (it, u, v) => { const c = Math.cos(it.ry), s = Math.sin(it.ry); return [it.x + c * u + s * v, it.z - s * u + c * v]; };   // 箱の局所 (u 横, v 前) → 世界
  const caps = {};
  for (const it of ITEMS) {
    const y0 = Y + (it.y0 || 0);
    switch (it.t) {
      case 'capsule': {
        M.cyl(it.x, Y, it.z, 0.85, 0.85, 0.22, 20, '#f4f6f8'); M.cyl(it.x, Y + 2.5, it.z, 0.85, 0.85, 0.2, 20, '#f4f6f8');
        M.cyl(it.x, Y + 0.22, it.z, 0.22, 0.18, 0.85, 10, '#dfe5ea');
        const g = add(new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 2.28, 24, 1, true), glass)); g.position.set(it.x, Y + 1.36, it.z);
        const orb = add(new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 10), glow('#b9c2cc'))); orb.position.set(it.x, Y + 1.45, it.z);
        const ring = add(new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.035, 6, 32), glow('#c3cad2'))); ring.rotation.x = Math.PI / 2; ring.position.set(it.x, Y + 0.24, it.z);
        caps[it.who] = { it, orb, ring };
        break; }
      case 'plate': M.box(it.x, Y, it.z, 0.12, 0.7, 0.12, it.ry, '#c9d0d8'); M.box(it.x, Y + 0.7, it.z, it.w + 0.04, it.h + 0.04, it.d, it.ry, '#e9edf1'); plane({ ...it, d: it.d }, it.w, it.h, Y + 0.7 + (it.h + 0.04) / 2, false); break;
      case 'line': {   // 床のデータ伝送の線（灰色の地。光る線は記録のある接続先だけ）
        const n = 40; for (let k = 0; k < n; k++) { const a = it.a0 + (it.a1 - it.a0) * (k + 0.5) / n, [x, z] = P(it.r, a); M.box(x, Y + 0.03, z, (it.a1 - it.a0) * RW(it.r) / n + 0.02, 0.02, 0.16, -a - Math.PI / 2, '#d3d9df'); }
        break; }
      case 'core': {
        M.cyl(it.x, Y, it.z, 0.75, 0.75, 0.3, 20, '#f4f6f8'); M.cyl(it.x, Y + 0.3, it.z, 0.16, 0.16, 2.8, 10, '#e9eef2'); M.cyl(it.x, Y + 2.9, it.z, 0.5, 0.3, 0.2, 16, '#f4f6f8');
        const rings = [0.65, 0.5, 0.36].map((r, k) => { const m = add(new THREE.Mesh(new THREE.TorusGeometry(r, 0.03, 6, 40), glow('#bfe0f5'))); m.position.set(it.x, Y + 1.0 + k * 0.6, it.z); return m; });
        ticks.push(t => rings.forEach((m, k) => { m.rotation.x = Math.PI / 2 + Math.sin(t * 0.4 + k) * 0.5; m.rotation.y = t * (0.3 + k * 0.15); }));
        plane({ ...it, canvas: 'fx-core', ry: -Math.atan2(it.z - C0[1], it.x - C0[0]) - Math.PI / 2, d: 1.55 }, 0.8, 0.2, Y + 0.15, false);
        break; }
      case 'gate': {
        M.box(it.x, Y + 2.45, it.z, it.w + 0.3, 0.25, it.d, it.ry, '#f4f6f8');
        const s = add(new THREE.Mesh(new THREE.BoxGeometry(it.w - 0.1, 0.04, 0.1), glow('#d6ecfa'))); s.position.set(it.x, Y + 2.43, it.z); s.rotation.y = it.ry;
        break; }
      case 'post': M.box(it.x, Y, it.z, it.w, it.h, it.d, it.ry, '#eef2f5'); break;
      case 'screen': M.box(it.x, y0 - 0.04, it.z, it.w + 0.1, it.h + 0.08, it.d, it.ry, it.c === '#ffffff' || it.c === '#fbfbfb' ? '#dfe3e8' : '#2b3442'); if (it.y0 > 0.3) M.box(it.x, Y, it.z, 0.12, it.y0 - 0.04, 0.12, it.ry, '#c9d0d8'); plane(it, it.w, it.h, y0 + it.h / 2, false); break;
      case 'monitor': M.box(it.x, y0, it.z, 0.08, 0.12, 0.08, it.ry, '#9aa1aa'); M.box(it.x, y0 + 0.1, it.z, it.w, it.h, it.d, it.ry, '#2b3442'); plane(it, it.w - 0.04, it.h - 0.04, y0 + 0.1 + it.h / 2, false); break;
      case 'rail': { for (let k = -2; k <= 2; k++) { const [x, z] = rot(it, k * it.w / 4, 0); M.box(x, Y, z, 0.05, it.h, 0.05, it.ry, '#c3cbd3'); } M.box(it.x, Y + it.h, it.z, it.w, 0.05, 0.08, it.ry, '#d8c29a');
        const g = add(new THREE.Mesh(new THREE.BoxGeometry(it.w, it.h - 0.1, 0.03), glass)); g.position.set(it.x, Y + it.h / 2, it.z); g.rotation.y = it.ry; break; }
      case 'wall': M.box(it.x, Y, it.z, it.w, it.h, it.d, it.ry, it.c); break;
      case 'glass': {   // 見学のガラス：上の枠・縦の桟・ガラス 2 枚（中央は研究員用の扉）
        M.box(it.x, Y + it.h, it.z, it.w, 0.08, 0.1, it.ry, '#c3cbd3');
        const h = (it.w - it.door) / 2;
        for (const k of [-1, 1]) {
          const [x, z] = rot(it, k * (it.door / 2 + h / 2), 0), g = add(new THREE.Mesh(new THREE.BoxGeometry(h, it.h, it.d), glass)); g.position.set(x, Y + it.h / 2, z); g.rotation.y = it.ry;
          for (const u of [it.door / 2, it.door / 2 + h]) { const [px, pz] = rot(it, k * u, 0); M.box(px, Y, pz, 0.06, it.h, 0.08, it.ry, '#c3cbd3'); }
          const [bx, bz] = rot(it, k * (it.door / 2 + h / 2), 0); M.box(bx, Y, bz, h, 0.12, 0.08, it.ry, '#c3cbd3');
        }
        break; }
      case 'sign': plane(it, it.w, it.h, y0 + it.h / 2, false); break;
      case 'booth': furniture(M, it, Y); break;
      case 'stand2': M.box(it.x, Y, it.z, it.w, 0.6, it.d, it.ry, '#eef1f4'); M.box(it.x, Y + 0.6, it.z, 0.1, 0.45, 0.1, it.ry, '#9aa1aa'); break;
      case 'itable': M.cyl(it.x, Y, it.z, 0.5, 0.4, it.h - 0.1, 12, '#eef1f4', it.w / 1.2, it.d / 1.2); M.box(it.x, Y + it.h - 0.1, it.z, it.w, 0.1, it.d, it.ry, '#2b3442'); plane(it, it.w - 0.1, it.d - 0.1, Y + it.h + 0.012, true); break;
      case 'graph3d': {   // ネットワークの立体表示装置：白い台の上に、点（球）と つながり（細い線）を浮かべる
        M.cyl(it.x, Y, it.z, 0.42, 0.34, 0.74, 14, '#eef1f4');                         // 台
        M.cyl(it.x, Y + 0.74, it.z, it.w / 2 - 0.1, it.w / 2 - 0.1, 0.05, 20, '#dfe4ea');
        const NB = 11, pts = [];
        for (let i = 0; i < NB; i++) {   // 点の位置は決まった式で散らす（毎回同じ形になる）
          const t = i * 2.3999, rr = (0.18 + 0.52 * ((i * 7 % 5) / 4)) * (it.w / 2 - 0.2);
          pts.push([it.x + rr * Math.cos(t), Y + 0.95 + ((i * 3 % 7) / 7) * (it.h - 1.15), it.z + rr * Math.sin(t)]);
        }
        const gc = ['#1F4E79', '#d97757', '#4fb3c9'];
        pts.forEach((p, i) => M.ball(p[0], p[1], p[2], 0.055 + (i % 3) * 0.015, gc[i % 3]));
        for (let i = 0; i < NB; i++) {   // つながり：近い点どうしを細い棒で結ぶ
          const a = pts[i], b = pts[(i * 4 + 3) % NB], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz);
          if (L > 1.3 || L < 0.05) continue;
          const m = new THREE.Matrix4().compose(new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2),
            new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx / L, dy / L, dz / L)), new THREE.Vector3(1, L, 1));
          M.addGeo(new THREE.CylinderGeometry(0.012, 0.012, 1, 5), '#9aa7b4', m);
        }
        break; }
      case 'toolwall': {
        M.box(it.x, y0, it.z, it.w, it.h, it.d, it.ry, '#e9dcc6');
        const tc = ['#5f6b7a', '#f0a35a', '#7fb2e5', '#c94f4f', '#5f9e57'];
        for (let i = 0; i < 18; i++) { const u = -it.w / 2 + 0.2 + (i % 6) * (it.w - 0.4) / 5, v = 0.3 + Math.floor(i / 6) * 0.55, [x, z] = rot(it, u, it.d / 2 + 0.03); M.box(x, y0 + v, z, 0.06 + (i % 3) * 0.05, 0.28 + (i % 2) * 0.12, 0.05, it.ry, tc[i % 5]); }
        break; }
      case 'bench': M.box(it.x, Y + it.h - 0.07, it.z, it.w, 0.07, it.d, it.ry, it.c); for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [x, z] = rot(it, u * (it.w / 2 - 0.08), v * (it.d / 2 - 0.08)); M.box(x, Y, z, 0.07, it.h - 0.07, 0.07, it.ry, '#8a6f52'); } M.box(it.x, Y + 0.15, it.z, it.w - 0.2, 0.04, it.d - 0.2, it.ry, '#b8935a'); break;
      case 'proto': if (it.k) { M.box(it.x, y0, it.z, it.w, 0.1, it.d, it.ry, '#7fb2e5'); M.ball(it.x, y0 + 0.16, it.z, 0.08, '#f0a35a'); }
        else { M.box(it.x, y0 + 0.06, it.z, it.w, 0.14, it.d, it.ry, '#e6eef2'); for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [x, z] = rot(it, u * it.w / 2, v * it.d / 3); M.cyl(x, y0, z, 0.06, 0.06, 0.06, 8, '#3b4456'); } M.box(it.x, y0 + 0.2, it.z, 0.12, 0.12, 0.12, it.ry, '#f0a35a'); }
        break;
      case 'printer': {
        M.box(it.x, Y, it.z, it.w, 0.7, it.d, it.ry, '#eef1f4');                                     // 台
        for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [x, z] = rot(it, u * (it.w / 2 - 0.03), v * (it.d / 2 - 0.03)); M.box(x, Y + 0.7, z, 0.05, 0.75, 0.05, it.ry, '#d6dbe0'); }
        M.box(it.x, Y + 1.45, it.z, it.w, 0.08, it.d, it.ry, '#f4f6f8'); M.box(it.x, Y + 0.72, it.z, it.w - 0.1, 0.03, it.d - 0.1, it.ry, '#9aa1aa');
        M.cyl(it.x, Y + 0.75, it.z, 0.14, 0.1, 0.18 + 0.08 * ((it.id || '').slice(-1) % 3), 10, ['#f0a35a', '#7fb2e5', '#e8b84a'][(it.id || '').slice(-1) % 3]);   // 印刷中の部品
        const g = add(new THREE.Mesh(new THREE.BoxGeometry(it.w - 0.06, 0.72, it.d - 0.06), glass)); g.position.set(it.x, Y + 1.08, it.z); g.rotation.y = it.ry;
        const head = add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.12), glow('#f4f6f8'))); const ph = +(it.id || '0').slice(-1);
        ticks.push(t => { const [x, z] = rot(it, Math.sin(t * 1.3 + ph) * 0.2, Math.cos(t * 0.9 + ph) * 0.2); head.position.set(x, Y + 1.15, z); });
        break; }
      case 'track': {   // 楕円の走路（帯）：外周と内周の点列を床に描く
        const L = (rx, rz) => Array.from({ length: 32 }, (_, k) => { const t = k / 32 * Math.PI * 2; return rot(it, Math.cos(t) * rx, Math.sin(t) * rz); });
        M.slab(L(it.w / 2, it.d / 2), [L(it.w / 2 - 0.45, it.d / 2 - 0.45)], Y + 0.045, 0, '#56606c');
        M.slab(L(it.w / 2 - 0.2, it.d / 2 - 0.2), [L(it.w / 2 - 0.25, it.d / 2 - 0.25)], Y + 0.05, 0, '#f4f6f8');
        for (let k = 0; k < 4; k++) { const [x, z] = rot(it, (k - 1.5) * 0.5, 0); M.box(x, Y, z, 0.25, 0.25, 0.25, it.ry, ['#e8b84a', '#7fb2e5'][k % 2]); }   // 障害物の箱
        break; }
      case 'minibot': {
        const tr = ITEMS.find(o => o.t === 'track'), m = new Mesh();
        m.box(0, 0.04, 0, 0.34, 0.16, 0.42, 0, '#f4f6f8'); m.box(0, 0.2, -0.06, 0.2, 0.1, 0.16, 0, '#7fb2e5'); for (const u of [-1, 1]) m.cyl(u * 0.19, 0, 0.12, 0.06, 0.06, 0.08, 8, '#3b4456');
        const bot = add(m.build(lam));
        ticks.push(t => { const s = t * 0.25 + it.phase * Math.PI * 2, rx = tr.w / 2 - 0.22, rz = tr.d / 2 - 0.22, [x, z] = rot(tr, Math.cos(s) * rx, Math.sin(s) * rz), [x2, z2] = rot(tr, Math.cos(s + 0.05) * rx, Math.sin(s + 0.05) * rz); bot.position.set(x, Y, z); bot.rotation.y = Math.atan2(x2 - x, z2 - z); });
        break; }
      case 'arm': {
        M.cyl(it.x, Y, it.z, 0.4, 0.45, 0.25, 14, '#c9d3da');
        const m = new Mesh(); m.cyl(0, 0, 0, 0.22, 0.22, 0.3, 12, '#e6eef2'); m.box(0, 0.25, 0, 0.18, 0.9, 0.18, 0.35, '#e6eef2'); m.ball(0, 1.15, 0, 0.13, '#f0a35a'); m.box(0.32, 1.1, 0, 0.7, 0.14, 0.14, 0, '#e6eef2'); m.box(0.68, 0.95, 0, 0.08, 0.2, 0.2, 0, '#3b4456');
        const arm = add(m.build(lam)); arm.position.set(it.x, Y + 0.25, it.z); const ph = +it.id.slice(-1);
        ticks.push(t => { arm.rotation.y = Math.sin(t * 0.5 + ph * 2) * 1.2; });
        break; }
      case 'fence': for (const [u, v, w, d] of [[0, -1, it.w, 0.04], [0, 1, it.w, 0.04], [-1, 0, 0.04, it.d], [1, 0, 0.04, it.d]]) { const [x, z] = rot(it, u * it.w / 2, v * it.d / 2); M.box(x, Y, z, w, 0.06, d, it.ry, '#e0c36a'); M.box(x, Y + 0.95, z, w, 0.05, d, it.ry, '#e0c36a'); M.box(x, Y, z, 0.05, 1.0, 0.05, it.ry, '#c9b060'); } break;
      case 'lift': M.box(it.x, Y, it.z, it.w, 0.1, it.d, it.ry, '#9aa1aa'); M.box(it.x, Y + 0.1, it.z, 0.2, it.h - 0.15, 0.2, it.ry, '#c9d0d8'); M.box(it.x, Y + it.h - 0.05, it.z, it.w, 0.06, it.d, it.ry, '#eef1f4'); M.cyl(it.x, Y + it.h, it.z, 0.34, 0.32, 0.5, 12, '#3fb3a0'); M.ball(it.x, Y + it.h + 0.6, it.z, 0.22, '#f4f4f4'); break;
      case 'cart': M.box(it.x, Y + 0.1, it.z, it.w, 0.8, it.d, it.ry, '#c94f4f'); for (const v of [0.35, 0.6, 0.9]) M.box(it.x, Y + v, it.z, it.w + 0.02, 0.03, it.d + 0.02, it.ry, '#e9edf1'); break;
      case 'counter': M.box(it.x, Y, it.z, it.w, it.h, it.d, it.ry, '#eef1f4'); break;
      default: furniture(M, it, Y);
    }
  }
  // 床の上の印は部屋の床（plan-di が y+0.03 に描く）より上に置く。ここは AI 接続センターの扉からゲートまでの帯
  for (const [r0, r1, a] of [[63.25, 64.9, -2.31]]) { const [x, z] = P((r0 + r1) / 2, a); M.box(x, Y + 0.031, z, 1.8, 0.01, RW(r1) - RW(r0), -a - Math.PI / 2, '#e3ebf3'); }

  // 研究員（静止画用）
  if (ctx.dolls !== false && D) for (const s of SPOTS) (WHO[s.id] || []).forEach((who, i) => { const q = s.seats[i]; if (who && q) doll(M, who, D.body, q.x, Y + 0.03, q.z, q.rot, q.pose === 'sit' && (D.body[who]?.seat ?? 0.45) === null ? 'stand' : q.pose); });

  add(M.build(lam));
  tickHost.onBeforeRender = () => { const t = performance.now() / 1000; for (const f of ticks) f(t); };
  // onBeforeRender は描かれる物にしか呼ばれないので、見えない小さな点に付ける
  const tickMesh = add(new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3)), new THREE.MeshBasicMaterial({ visible: true, colorWrite: false, depthWrite: false })));
  tickMesh.frustumCulled = false; tickMesh.onBeforeRender = tickHost.onBeforeRender;

  // ================= 画面の中身
  const FONT = 'system-ui, "Noto Sans JP", sans-serif';
  const JST = new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  const fmt = ts => JST.format(new Date(ts * 1000));   // 日本時間 MM/DD HH:MM
  // 隅の印：実記録は ● と出典と時刻、演出は ◌
  const mark = (g, W, H, real, text, dark) => { const s = Math.max(11, H * 0.055); g.font = `${s}px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'bottom';
    const t = (real ? '● 実記録　' : '◌ 演出　') + (text || ''); const w = g.measureText(t).width + s; g.fillStyle = dark ? '#ffffffe6' : '#1f2a37e6'; g.fillRect(s * 0.4, H - s * 1.7, w, s * 1.45);
    g.fillStyle = real ? '#0f7a5a' : '#8a6d1f'; g.fillText(real ? '●' : '◌', s * 0.9, H - s * 0.45); g.fillStyle = dark ? '#1f2a37' : '#ffffff'; g.fillText(t.slice(1), s * 0.9 + g.measureText('●').width, H - s * 0.45); };
  const bg = (g, W, H, c = '#14202e') => { g.fillStyle = c; g.fillRect(0, 0, W, H); };
  const title = (g, W, H, t, c = '#e9f2fb') => { g.fillStyle = c; g.font = `600 ${Math.max(12, H * 0.075)}px ${FONT}`; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText(t, W * 0.03, H * 0.04); };
  // 演出の絵：線の束（研究風の曲線）。研究の中身ではない決まった乱数の絵
  function fxLines(g, W, H, seed = 1, light) {
    bg(g, W, H, light ? '#ffffff' : '#14202e'); let s = seed * 9301; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
    for (let k = 0; k < 6; k++) { g.strokeStyle = ['#7fb2e5', '#e8b84a', '#5fbfa8', '#c79be0', '#f08a6a', '#9fb0c2'][k]; g.lineWidth = Math.max(2, H * 0.015); g.beginPath();
      let y = H * (0.15 + rnd() * 0.65); g.moveTo(W * 0.05, y); for (let x = 0.05; x < 0.95; x += 0.15) { const y2 = H * (0.15 + rnd() * 0.65); g.bezierCurveTo(W * (x + 0.07), y, W * (x + 0.08), y2, W * (x + 0.15), y2); y = y2; } g.stroke(); }
  }
  function fxSign(g, W, H) { bg(g, W, H, '#fff8e6'); g.fillStyle = '#8a6d1f'; g.font = `600 ${H * 0.3}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('◌ 演出の設備', W / 2, H * 0.36); g.font = `${H * 0.18}px ${FONT}`; g.fillStyle = '#5b4a1c'; g.fillText('実際の研究活動ではない', W / 2, H * 0.74); }
  paint('fx-sign', fxSign);
  paint('fx-core', (g, W, H) => { bg(g, W, H, '#fff8e6'); g.fillStyle = '#8a6d1f'; g.font = `${H * 0.55}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('◌ 演出：回る輪', W / 2, H / 2); });
  for (const k of ['aic-mon', 'ana-mon', 'rob-mon']) paint(k, (g, W, H) => { fxLines(g, W, H, k.length); mark(g, W, H, false, ''); });
  paint('ana-table', (g, W, H) => { bg(g, W, H, '#16283a'); let s = 7; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280; const n = Array.from({ length: 26 }, () => [W * (0.06 + rnd() * 0.88), H * (0.1 + rnd() * 0.75)]);
    g.strokeStyle = '#7fb2e580'; g.lineWidth = 2; n.forEach((a, i) => { const b = n[(i * 7 + 3) % n.length]; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }); n.forEach(([x, y], i) => { g.fillStyle = ['#e8b84a', '#5fbfa8', '#c79be0'][i % 3]; g.beginPath(); g.arc(x, y, 6 + (i % 4) * 3, 0, 7); g.fill(); }); mark(g, W, H, false, 'ネットワーク図の操作の見本'); });
  paint('ana-wb', (g, W, H) => { bg(g, W, H, '#ffffff'); g.strokeStyle = '#2f5d8a'; g.lineWidth = 3; g.strokeRect(W * 0.08, H * 0.18, W * 0.3, H * 0.3); g.beginPath(); g.moveTo(W * 0.38, H * 0.33); g.lineTo(W * 0.55, H * 0.33); g.stroke(); g.strokeStyle = '#c94f4f'; g.beginPath(); g.arc(W * 0.7, H * 0.36, H * 0.16, 0, 7); g.stroke();
    g.strokeStyle = '#3a8a5a'; g.beginPath(); g.moveTo(W * 0.1, H * 0.8); for (let k = 0; k < 8; k++) g.lineTo(W * (0.1 + k * 0.1), H * (0.8 - (k % 3) * 0.06 - k * 0.02)); g.stroke(); mark(g, W, H, false, 'ホワイトボード', true); });

  // ---- 共有版：研究の中身を取りに行かない
  const CAPCOL = id => EXT[id][1];
  function capPlate(id, rec) {
    paint('cap:' + id, (g, W, H) => { bg(g, W, H, '#ffffff'); g.fillStyle = CAPCOL(id); g.fillRect(0, 0, W, H * 0.06);
      g.fillStyle = '#1f2a37'; g.font = `600 ${H * 0.12}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'top'; g.fillText(EXT[id][0].replace(/（.*/, ''), W / 2, H * 0.12);
      g.font = `${H * 0.085}px ${FONT}`; g.fillStyle = '#5b6673'; g.fillText(EXT[id][0].match(/（(.*)）/)?.[1] || '外部 AI', W / 2, H * 0.27);
      if (pub) { g.fillStyle = '#8a6d1f'; g.font = `600 ${H * 0.1}px ${FONT}`; g.fillText('◌ 演出', W / 2, H * 0.48); g.font = `${H * 0.075}px ${FONT}`; g.fillStyle = '#5b4a1c'; g.fillText('共有版は記録を読まない', W / 2, H * 0.64); return; }
      if (!rec) { g.fillStyle = '#5b6673'; g.font = `${H * 0.085}px ${FONT}`; g.fillText('記録を読み込み中', W / 2, H * 0.5); return; }
      if (rec.n) { g.fillStyle = '#0f7a5a'; g.font = `600 ${H * 0.1}px ${FONT}`; g.fillText('● 実記録', W / 2, H * 0.44); g.fillStyle = '#1f2a37'; g.font = `${H * 0.09}px ${FONT}`; g.fillText('最後 ' + fmt(rec.last), W / 2, H * 0.58); g.fillText(`呼び出し ${rec.n} 回・失敗 ${rec.fail}`, W / 2, H * 0.72); }
      else { g.fillStyle = '#5b6673'; g.font = `600 ${H * 0.1}px ${FONT}`; g.fillText('○ 記録なし', W / 2, H * 0.44); g.font = `${H * 0.08}px ${FONT}`; g.fillText('呼び出しの記録 0 件', W / 2, H * 0.6); g.fillText('（消灯）', W / 2, H * 0.73); }
    });
  }
  const lines = [];
  function lightCaps(calls, genAt) {
    const now = Date.now() / 1000;
    for (const [id, c] of Object.entries(caps)) {
      const rec = calls?.[id], lit = !!(rec?.last && now - rec.last < LIT_DAYS * 86400);
      c.orb.material.color.set(lit ? CAPCOL(id) : '#b9c2cc'); c.ring.material.color.set(lit ? '#bfe0f5' : '#c3cad2'); capPlate(id, rec);
      if (!lit) continue;
      // 光る線：カプセル → 奥の線 → 中央の柱。線の上を進む点はデータ伝送の演出（記録のある接続先だけに出す）
      const a = Math.atan2(c.it.z - C0[1], c.it.x - C0[0]), core = ITEMS.find(o => o.t === 'core'), ac = Math.atan2(core.z - C0[1], core.x - C0[0]);
      const pts = [P([70.5, -0.85], a), P(69.9, a), ...Array.from({ length: 13 }, (_, k) => P(69.9, a + (ac - a) * k / 12)), P([70.5, -2.2], ac)];   // カプセルの奥の面 → 床の線（設計 r69.9）→ 柱の奥の面。カプセルと柱は奥の壁（設計 r70.5）からの実寸
      const L = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.map(([x, z]) => new THREE.Vector3(x, Y + 0.06, z))), new THREE.LineBasicMaterial({ color: CAPCOL(id) })); add(L); lines.push(L);
      const dot = add(new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), glow('#e9f5ff'))); const seg = pts.map((p, i) => i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), tot = seg.reduce((s, v) => s + v, 0);
      ticks.push(t => { let d = (t * 1.5) % tot, i = 1; while (i < pts.length - 1 && d > seg[i]) d -= seg[i++]; const u = Math.min(1, d / seg[i]); dot.position.set(pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * u, Y + 0.08, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * u); });
    }
    paint('aic-status', (g, W, H) => { bg(g, W, H); title(g, W, H, '外部 AI の接続の記録（直近 ' + LIT_DAYS + ' 日に呼び出しがあれば光る）');
      const ids = Object.keys(EXT), max = Math.max(1, ...ids.map(i => calls?.[i]?.n || 0)), rh = H * 0.105;
      ids.forEach((id, k) => { const y = H * 0.2 + k * rh, r = calls?.[id]; g.fillStyle = r?.n ? CAPCOL(id) : '#4a5664'; g.beginPath(); g.arc(W * 0.04, y + rh * 0.45, rh * 0.22, 0, 7); g.fill();
        g.fillStyle = '#e9f2fb'; g.font = `${rh * 0.55}px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(EXT[id][0], W * 0.07, y + rh * 0.45);
        g.fillStyle = '#2b3a4c'; g.fillRect(W * 0.38, y + rh * 0.2, W * 0.38, rh * 0.5); if (r?.n) { g.fillStyle = CAPCOL(id); g.fillRect(W * 0.38, y + rh * 0.2, W * 0.38 * r.n / max, rh * 0.5); }
        g.fillStyle = '#c9d6e3'; g.fillText(r?.n ? `${r.n} 回　最後 ${fmt(r.last)}` : '記録なし', W * 0.78, y + rh * 0.45); });
      mark(g, W, H, true, `log/events.jsonl の外部 AI の呼び出し（写しの作成 ${fmt(genAt)}）`, true); });
  }
  const get = async (u, kind) => { const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) throw new Error(u + ' ' + r.status); return kind === 'img' ? r.blob() : r.json(); };
  const img = async u => { const b = await get(u, 'img'); return await createImageBitmap(b); };

  if (pub) {
    for (const id of Object.keys(caps)) capPlate(id, null);
    paint('aic-status', (g, W, H) => { fxLines(g, W, H, 3); title(g, W, H, '外部 AI の接続'); mark(g, W, H, false, '共有版は接続の記録を読まない'); });
    for (const k of ['vlm-big', 'vlm-cmp-a', 'vlm-cmp-b', 'vlm-booth']) paint(k, (g, W, H) => { fxLines(g, W, H, k.length, true); mark(g, W, H, false, '共有版は研究の図を出さない', true); });
    for (const k of ['vlm-cond', 'vlm-prog', 'ana-wall', 'ana-side']) paint(k, (g, W, H) => { fxLines(g, W, H, k.length + 2); mark(g, W, H, false, '共有版は研究の記録を出さない'); });
  } else {
    for (const id of Object.keys(caps)) capPlate(id, null);
    get(new URL('1f-labs-calls.json', here)).then(d => lightCaps(d.calls, d.generated_at)).catch(e => { console.warn('1f-labs：呼び出しの写しが読めない', e); for (const id of Object.keys(caps)) capPlate(id, { n: 0 }); });
    // VLM：予備実験の図（/api/figs）。同じ図の 2 条件（-flat と -depth）を比較用モニターに並べる
    get('/api/figs?dir=images').then(async d => {
      const fs = d.files.map(f => f.path), a = fs.find(p => p.endsWith('-flat.png')), b = a && a.replace('-flat', '-depth');
      const [A, B] = await Promise.all([img('/figs/' + a), img('/figs/' + b)]);
      const fit = (g, W, H, im, cap) => { bg(g, W, H, '#ffffff'); const k = Math.min(W * 0.96 / im.width, H * 0.8 / im.height); g.drawImage(im, (W - im.width * k) / 2, H * 0.03, im.width * k, im.height * k); mark(g, W, H, true, cap, true); };
      paint('vlm-big', (g, W, H) => fit(g, W, H, B, '研究-calib/' + b));
      paint('vlm-cmp-a', (g, W, H) => fit(g, W, H, A, a.split('/').pop()));
      paint('vlm-cmp-b', (g, W, H) => fit(g, W, H, B, b.split('/').pop()));
      paint('vlm-booth', (g, W, H) => fit(g, W, H, B, '評価中の図'));
    }).catch(e => console.warn('1f-labs：図が読めない', e));
    get(new URL('1f-labs-vlm.json', here)).then(d => paint('vlm-cond', (g, W, H) => {
      bg(g, W, H, '#ffffff'); title(g, W, H, '実験条件と結果（pilot、各小問 1 回）', '#1f2a37');
      const rows = [['Q', '条件 Q'], ['S', '条件 S']], p = d.pilot;
      g.font = `${H * 0.06}px ${FONT}`; g.textBaseline = 'middle';
      rows.forEach(([k, t], i) => { const y = H * (0.25 + i * 0.27); g.fillStyle = '#1f2a37'; g.textAlign = 'left'; g.fillText(`${k}：${t}`, W * 0.04, y);
        // 位置（共通の軸 0〜100%）で正答率と誤警報率を比べる
        for (const [j, [lab, v, c]] of [['正答', p[k].hit, '#2f7d5a'], ['誤警報', p[k].fa, '#c94f4f']].entries()) { const yy = y + H * (0.08 + j * 0.08), x0 = W * 0.3, w = W * 0.55; g.fillStyle = '#e3e8ee'; g.fillRect(x0, yy - 2, w, 4); g.fillStyle = c; g.beginPath(); g.arc(x0 + w * v[0] / v[1], yy, H * 0.025, 0, 7); g.fill(); g.fillStyle = '#3b4652'; g.textAlign = 'right'; g.fillText(lab, x0 - W * 0.02, yy); g.textAlign = 'left'; g.fillText(`${v[0]}/${v[1]}`, x0 + w + W * 0.015, yy); }
      });
      mark(g, W, H, true, `pilot の採点（写し ${fmt(d.generated_at)}）`, true);
    })).catch(e => console.warn('1f-labs：VLM の結果が読めない', e));
    get('/api/tasks').then(d => {
      const at = Date.now() / 1000, T = d.tasks.filter(t => t.research === '研究-vlm');
      const groups = [...new Set(T.map(t => t.group))].map(gname => { const ts = T.filter(t => t.group === gname); return [gname, ts.filter(t => t.status === 'done').length, ts.filter(t => t.status !== 'done').length]; });
      const bars = (g, W, H, list, head) => { bg(g, W, H); title(g, W, H, head); const n = list.length, rh = H * 0.72 / Math.max(1, n), max = Math.max(...list.map(r => r[1] + r[2]));
        list.forEach(([nm, dn, td], k) => { const y = H * 0.17 + k * rh, x0 = W * 0.3, w = W * 0.6; g.fillStyle = '#e9f2fb'; g.font = `${Math.min(rh * 0.55, H * 0.06)}px ${FONT}`; g.textAlign = 'right'; g.textBaseline = 'middle'; g.fillText(nm, x0 - W * 0.015, y + rh * 0.45);
          g.fillStyle = '#5fbfa8'; g.fillRect(x0, y + rh * 0.15, w * dn / max, rh * 0.6); g.fillStyle = '#3a4a5c'; g.fillRect(x0 + w * dn / max, y + rh * 0.15, w * td / max, rh * 0.6);
          g.fillStyle = '#c9d6e3'; g.textAlign = 'left'; g.fillText(`${dn}/${dn + td}`, x0 + w * (dn + td) / max + W * 0.01, y + rh * 0.45); });
        g.fillStyle = '#5fbfa8'; g.fillRect(W * 0.62, H * 0.05, H * 0.04, H * 0.04); g.fillStyle = '#3a4a5c'; g.fillRect(W * 0.76, H * 0.05, H * 0.04, H * 0.04); g.fillStyle = '#e9f2fb'; g.textAlign = 'left'; g.font = `${H * 0.045}px ${FONT}`; g.fillText('完了', W * 0.62 + H * 0.06, H * 0.07); g.fillText('残り', W * 0.76 + H * 0.06, H * 0.07);
        mark(g, W, H, true, `/api/tasks（tasks.json）取得 ${fmt(at)}`); };
      paint('ana-wall', (g, W, H) => bars(g, W, H, groups, '研究：作業の群ごとの進み具合（件数）'));
      paint('vlm-prog', (g, W, H) => bars(g, W, H, groups.slice(0, 6), '実験の進み具合'));
      const who = [...new Set(T.map(t => t.assigned || Object.keys(t.who || {})[0] || '未定'))].map(w => { const ts = T.filter(t => (t.assigned || Object.keys(t.who || {})[0] || '未定') === w); return [d.agents?.[w]?.label?.replace(/（.*/, '') || w, ts.filter(t => t.status === 'done').length, ts.filter(t => t.status !== 'done').length]; });
      paint('ana-side', (g, W, H) => bars(g, W, H, who, '担当ごとの作業（件数）'));
    }).catch(e => console.warn('1f-labs：/api/tasks が読めない', e));
  }
  return out;
}
