// lab/core/machines.js：バックグラウンドのタスク（Claude Code の run_in_background のシェルと Monitor）を、機構を内蔵した機械で表す。所長の頭上には、いま使っているツールの札を出す。
// 1 件＝1 台。実行中は速く動いて灯りがつき、完了すると遅くなる。上の段の 3 台は常設で、タスクが無い間も灯りを消してゆっくり空回りする（2026-12-27）。4 台目からは実行中だけ現れ、完了すると止まって片付く。上限（layout.json の machines.max）を超える分は数字で出す。
// シェル＝噛み合う歯車（歯数 12 と 8。回る速さは歯数の逆比）とクランクで動くプレス機。監視＝回る走査の腕と振り子を持つ計測機。筐体は前を開け、中の機構を見せる。
// 小さな文字盤の針は経過時間（1 時間で 1 周）。進み具合の割合は分からないため、割合に見える表示はしない。
// 置き場所は layout.json の machines（at＝壁の位置 [x, z]、y＝高さ）。壁に掛けるため、経路・戸口・クリックの判定には関わらない。data.js の pollAgents が applyBg(/api/agents の bg, 所長) を呼ぶ。
import { nextFrame } from './state.js';
import * as THREE from 'three';
import { LAY } from './config.js';
import { S, M } from './scene.js';

const PLAN = LAY.furniture?.find(f => f.id === 'lead.plan');   // 作業の手順の棚。所長がこの前にいる間は、身振りと道具（steps.js）が同じ内容を表すので、頭上の札を出さない
const CFG = LAY.machines || {}, MAX = CFG.max ?? 6, COLS = CFG.cols ?? 3, ROWS = Math.ceil(MAX / COLS), CW = 0.66, CH = 0.7, [BX, BZ] = CFG.at || [0, 0];
const COL = { plate: 0x2e3640, frame: 0xf2f3f4, gold: 0xd9bc79, steel: 0x9aa5b1, blue: 0x789cb7, coral: 0xcf9c86, ink: 0x1d232b, white: 0xffffff, lamp: 0xffd866 };
const mesh = (g, c, x = 0, y = 0, z = 0, par) => { const m = new THREE.Mesh(g, typeof c === 'number' ? M(c) : c); m.position.set(x, y, z); par?.add(m); return m; };
const bx = (w, h, d) => new THREE.BoxGeometry(w, h, d);
function gearGeo(n, r) {   // 歯車：歯数 n、ピッチ円の半径 r。歯の間隔（2πr / n）を全部の歯車でそろえると噛み合う
  const s = new THREE.Shape(), a = Math.PI * 2 / n, ro = r + 0.013, ri = r - 0.013;
  for (let i = 0; i < n; i++) [[-0.15, ro], [0.15, ro], [0.35, ri], [0.65, ri]].forEach(([k, q], j) => { const u = (i + k) * a, p = [Math.cos(u) * q, Math.sin(u) * q]; (i || j) ? s.lineTo(...p) : s.moveTo(...p); });   // 歯の中心は i × a、谷の中心は (i + 0.5) × a
  const h = new THREE.Path(); h.absarc(0, 0, r * 0.22, 0, Math.PI * 2, true); s.holes.push(h); return new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false }); }
const G = { g12: gearGeo(12, 0.12), g8: gearGeo(8, 0.08), disc: new THREE.CylinderGeometry(0.17, 0.17, 0.015, 24).rotateX(Math.PI / 2), dial: new THREE.CylinderGeometry(0.07, 0.07, 0.012, 16).rotateX(Math.PI / 2) };

const board = new THREE.Group(); board.position.set(BX, CFG.y ?? 2.6, BZ); S.add(board); board.scale.setScalar(CFG.scale ?? 1);   // scale：盤の拡大率（全体表示でも機構の動きが分かる大きさにする）
const BWID = COLS * CW + 0.16, BHGT = ROWS * CH + 0.16;
mesh(bx(BWID, BHGT, 0.05), COL.frame, 0, 0, 0, board); mesh(bx(BWID - 0.08, BHGT - 0.08, 0.02), COL.plate, 0, 0, 0.03, board);
const lamp = mesh(bx(0.1, 0.06, 0.04), new THREE.MeshBasicMaterial({ color: 0x8a94a0 }), BWID / 2 - 0.12, BHGT / 2 + 0.05, 0.02, board);   // 所長がタスクを待っている間（Yield）に点滅する
// 上限を超えた件数の札
const more = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 64; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = mesh(new THREE.PlaneGeometry(0.4, 0.2), new THREE.MeshBasicMaterial({ map: t, transparent: true }), -BWID / 2 + 0.24, BHGT / 2 + 0.1, 0.03, board); m.visible = false;
  return { set(n) { if (m.n === n) return; m.n = n; m.visible = n > 0; const g = c.getContext('2d'); g.clearRect(0, 0, 128, 64); g.fillStyle = '#fff'; g.beginPath(); g.roundRect(2, 6, 124, 52, 14); g.fill(); g.fillStyle = '#1d232b'; g.font = '700 34px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('+' + n, 64, 34); t.needsUpdate = true; } }; })();

function build(kind) {   // 1 台。原点は枠の中心。戻り値の upd(a, sec) は、a＝機構の角度（ラジアン）、sec＝経過時間
  const g = new THREE.Group(), z = 0.06;
  mesh(bx(CW - 0.08, CH - 0.1, 0.02), 0xf6f1e6, 0, 0, 0.045, g);                                              // 筐体の背板
  for (const sx of [-1, 1]) mesh(bx(0.04, CH - 0.1, 0.12), kind === 'shell' ? COL.blue : COL.coral, sx * (CW / 2 - 0.06), 0, 0.1, g);   // 側板（前は開く）
  mesh(bx(CW - 0.08, 0.04, 0.12), COL.frame, 0, CH / 2 - 0.07, 0.1, g); mesh(bx(CW - 0.08, 0.05, 0.14), COL.steel, 0, -CH / 2 + 0.075, 0.1, g);
  const dial = mesh(G.dial, COL.white, CW / 2 - 0.15, CH / 2 - 0.16, z + 0.05, g), hand = new THREE.Group(); hand.position.copy(dial.position).z += 0.012; g.add(hand); mesh(bx(0.012, 0.06, 0.006), COL.ink, 0, 0.03, 0, hand);
  const led = mesh(bx(0.07, 0.045, 0.03), new THREE.MeshBasicMaterial({ color: 0x8a94a0 }), -CW / 2 + 0.14, CH / 2 - 0.13, z + 0.05, g);   // 実行中の灯り
  let upd;
  if (kind === 'shell') {   // 歯車 2 枚とクランクで上下するプレス
    const ax = -0.13, bxx = 0.07, gy = 0.06, A = mesh(G.g12, COL.gold, ax, gy, z, g), B = mesh(G.g8, COL.steel, bxx, gy, z, g), pin = mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.03, 8).rotateX(Math.PI / 2), COL.ink, 0, 0, z + 0.045, g);
    const rod = mesh(bx(0.016, 1, 0.012), COL.ink, 0, 0, z + 0.05, g), ram = mesh(bx(0.16, 0.07, 0.07), COL.blue, bxx, 0, z + 0.03, g); mesh(bx(0.2, 0.04, 0.08), COL.ink, bxx, -CH / 2 + 0.12, z + 0.03, g);
    upd = (a) => { A.rotation.z = a; const b = -a * 12 / 8 + Math.PI / 8; B.rotation.z = b; const px = bxx + Math.cos(b) * 0.05, py = gy + Math.sin(b) * 0.05, ry = py - 0.17; pin.position.set(px, py, z + 0.045);
      ram.position.y = ry; const dx = bxx - px, dy = ry + 0.035 - py, len = Math.hypot(dx, dy); rod.position.set((px + bxx) / 2, (py + ry + 0.035) / 2, z + 0.05); rod.scale.y = len; rod.rotation.z = Math.atan2(-dx, dy); }; }
  else {   // 回る走査の腕と、振り子
    mesh(G.disc, 0xdfe7ee, -0.04, 0.07, z, g); const arm = new THREE.Group(); arm.position.set(-0.04, 0.07, z + 0.02); g.add(arm); mesh(bx(0.02, 0.16, 0.01), COL.coral, 0, 0.08, 0, arm); mesh(bx(0.05, 0.05, 0.012), COL.ink, 0, 0, 0, arm);
    const pen = new THREE.Group(); pen.position.set(0.17, 0.02, z + 0.02); g.add(pen); mesh(bx(0.012, 0.2, 0.01), COL.ink, 0, -0.1, 0, pen); mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 12).rotateX(Math.PI / 2), COL.gold, 0, -0.21, 0, pen);
    upd = (a) => { arm.rotation.z = -a; pen.rotation.z = Math.sin(a * 1.5) * 0.5; }; }
  return { g, kind, led, upd: (a, sec) => { upd(a); hand.rotation.z = -(sec / 3600) * Math.PI * 2; } }; }

const slots = Array.from({ length: MAX }, () => null), BASE = ['shell', 'monitor', 'shell'], CALM = matchMedia('(prefers-reduced-motion: reduce)').matches, IDLE = CALM ? 0 : 0.25; let waiting = false, last = performance.now();   // BASE：常設の機械。IDLE：待機中の速さ（実行中を 1 とする）
const place = (i, kind) => { const m = build(kind); m.g.position.set((i % COLS - (COLS - 1) / 2) * CW, ((ROWS - 1) / 2 - Math.floor(i / COLS)) * CH, 0); board.add(m.g); return slots[i] = { ...m, key: null, t0: 0, a: Math.random() * 6, v: 0, done: 0, base: i < BASE.length }; };
BASE.slice(0, MAX).forEach((k, i) => { const s = place(i, k); s.upd(s.a, 0); });
function applyBg(bg, ch) {
  const tasks = Array.isArray(bg?.tasks) ? bg.tasks.filter(t => t && (t.kind === 'shell' || t.kind === 'monitor') && typeof t.t0 === 'number') : [], keys = new Set(tasks.map(t => t.kind + t.t0));
  for (const s of slots) if (s?.key && !s.done && !keys.has(s.key)) { if (s.base) s.key = null; else s.done = performance.now(); }   // 一覧から消えた＝完了：常設は待機の速さへ戻り、ほかは減速して止まる
  let over = 0;
  for (const t of tasks) { const key = t.kind + t.t0; const ex = slots.find(s => s?.key === key); if (ex) { ex.done = 0; continue; }   // 一覧へ戻ってきたタスクは、また動かす
    let i = slots.findIndex(s => s && s.base && !s.key && s.kind === t.kind); if (i < 0) i = slots.findIndex(s => !s); if (i < 0) i = slots.findIndex(s => s.base && !s.key); if (i < 0) { over++; continue; }
    let s = slots[i]; if (s && s.kind !== t.kind) { board.remove(s.g); s = null; } s ||= place(i, t.kind); s.key = key; s.t0 = t.t0; s.upd(s.a, 0); }
  more.set(over); waiting = bg?.tool?.kind === 'wait' && tasks.length > 0; tag.set(bg?.tool?.kind || null, ch); }

// ---- 所長の頭上の札：道具かばん（待つときは砂時計）と種類と「使用中」 ----
const LABEL = { wait: '待つ', command: 'コマンド', read: '読む', write: '書く', web: 'ウェブ', agent: '起動', mcp: 'MCP', other: '道具' };
const tag = (() => { const c = document.createElement('canvas'); c.width = 320; c.height = 96; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); sp.scale.set(2.0, 0.6, 1); sp.renderOrder = 20; sp.visible = false; S.add(sp); let kind = null, who = null;
  const draw = k => { const g = c.getContext('2d'); g.clearRect(0, 0, 320, 96); g.fillStyle = '#ffffff'; g.strokeStyle = '#c9d2dc'; g.lineWidth = 3; g.beginPath(); g.roundRect(3, 3, 314, 90, 24); g.fill(); g.stroke();
    g.strokeStyle = g.fillStyle = k === 'wait' ? '#b8742a' : '#3d5a80'; g.lineWidth = 6; g.lineJoin = 'round';
    if (k === 'wait') { g.beginPath(); g.moveTo(26, 20); g.lineTo(70, 20); g.lineTo(48, 48); g.closePath(); g.fill(); g.beginPath(); g.moveTo(26, 76); g.lineTo(70, 76); g.lineTo(48, 48); g.closePath(); g.stroke(); g.fillRect(22, 14, 52, 6); g.fillRect(22, 76, 52, 6); }   // 砂時計
    else { g.beginPath(); g.roundRect(22, 36, 56, 40, 8); g.fill(); g.beginPath(); g.roundRect(38, 22, 24, 18, 6); g.stroke(); g.fillStyle = '#fff'; g.fillRect(44, 50, 12, 8); }   // 道具かばん
    g.fillStyle = '#1d232b'; g.textBaseline = 'middle'; g.font = '700 30px "Hiragino Sans","Noto Sans JP","Yu Gothic",system-ui,sans-serif'; g.fillText(LABEL[k] || LABEL.other, 92, 34, 210);
    g.fillStyle = '#5b6878'; g.font = '600 24px "Hiragino Sans","Noto Sans JP","Yu Gothic",system-ui,sans-serif'; g.fillText(k === 'wait' ? 'タスクの完了待ち' : '使用中', 92, 68, 210); t.needsUpdate = true; };
  return { set(k, ch) { who = ch || who; if (k !== kind) { kind = k; if (k) draw(k); } }, place() { const on = !!(kind && who && !who.hidden && who.root.visible && !(PLAN && Math.hypot(who.root.position.x - PLAN.x, who.root.position.z - PLAN.z) < 2.3)); sp.visible = on; if (on) { const p = who.root.position; sp.position.set(p.x, p.y + who.r.top * who.root.scale.y + 1.25, p.z); } } }; })();

(function loop() { const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now; let run = 0;
  slots.forEach((s, i) => { if (!s) return; const on = s.key && !s.done, tgt = on ? 1 : s.done ? 0 : IDLE; s.v += (tgt - s.v) * Math.min(1, dt * (on ? 3 : 1.6)); if (s.v > 0.01) { s.a += dt * s.v * 2.4; s.upd(s.a, s.key ? Date.now() / 1000 - s.t0 : 0); } s.led.material.color.set(on ? 0x35c46a : 0x8a94a0); if (on) run++;
    if (s.done && now - s.done > 5000) { board.remove(s.g); slots[i] = null; } });   // 止まってから片付ける
  lamp.material.color.set(waiting && run ? (Math.floor(now / 500) % 2 ? COL.lamp : 0xb8742a) : 0x8a94a0); tag.place(); nextFrame(loop); })();

export { applyBg };
