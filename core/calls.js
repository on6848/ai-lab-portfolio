// lab/core/calls.js：秘書（Duet・Muse・dots）との音声通話（2026-12-28）。通話中の担当は電話ブースへ移り、受話器を持って話す。終わると元の作業か休憩に戻る。
// 値は permanent[id].call（自己申告か手動の記録）。作業の状態とは別で、作業の状態は変えない。「未確認」（終了の記録が無いまま 60 分）は通話中として扱わない。
// ブースの灯り：緑＝通話中、黄の点滅＝終了が未確認、青＝通話の間も作業が続いている。通話の内容は届かないため、表示しない。公開版（PUB）には状態だけが届く。
import * as THREE from 'three';
import { lab, nextFrame } from './state.js';
import { PUB, SHEET, RM, LAY } from './config.js';
import { S } from './scene.js';
import { EQP } from './building.js';
import { sub, fuse, bx } from './steps.js';
import { D, team } from './characters.js';
import { route } from './movement.js';

const BACK = 0.8, BOOTH = 0.8;   // ブースの縮尺。1 のとき、幅 1.42・高さ 2.42・奥行 0.62。BACK＝立ち位置から背板までの距離（m）
const SP = LAY.calls?.spots || {}, now = {}, CALM = matchMedia('(prefers-reduced-motion: reduce)').matches, NAME = { duet: 'Duet', muse: 'Muse', dot: 'dots' };
export const inCall = k => now[k]?.state === '通話中';
export function applyCalls(perm) { let ch = false; for (const k in SP) { const c = perm?.[k]?.call, was = now[k]?.state; now[k] = c ? { state: c.state, since: c.since, work: perm[k].state === 'working' } : null; if (was !== now[k]?.state) { ch = true; if (k === 'dot') dotGo(inCall('dot')); } } return ch; }
// 秘書の dots（白）は机に座ったままの担当なので、席とブースの間を歩かせる
let home = null;
function dotGo(on) { const c = D.sec; if (!c?.root.visible || !home && !on || !on && lab.dotsRoom) return; const p = c.root.position; home ??= { x: p.x, y: p.y, z: p.z, use: c.seat?.use, rot: c.seat?.use?.rot ?? 0 }; const [x, z, rot] = SP.dot;
  c.kind = 'job'; c.cur = null; c.mode = 'stand'; c.steps = on ? [{ path: route(p.x, p.z, x, z), face: rot }, { fn: q => { q.act = 'idle'; } }] : [{ path: route(p.x, p.z, home.x, home.z), use: home.use, face: home.rot }, { fn: q => { q.mode = 'sit'; q.act = 'idle'; q.root.position.y = home.y; } }]; }

if (!SHEET) {
  const B = {}, lamp = c => new THREE.MeshBasicMaterial({ color: c }), OFF = 0x9aa5b1;
  for (const k in SP) { const [sx, sz, rot] = SP[k], ux = Math.sin(rot), uz = Math.cos(rot), x = sx - ux * BACK, z = sz - uz * BACK, r = Object.values(RM).find(r => x > r.x && x < r.x + r.w && z > r.z && z < r.z + r.d), g = sub(S, x, r?.floor_h ?? 0, z); g.rotation.y = rot; g.scale.setScalar(BOOTH);   // 間仕切り壁より低く、隣の壁と家具に触れない大きさ（calls.test.mjs が確かめる）
    fuse(g, [bx(1.3, 2.3, 0.06), 0x2f4a7a, 0, 1.15, 0], [bx(0.06, 2.3, 0.5), 0x3d5f9a, -0.65, 1.15, 0.22], [bx(0.06, 2.3, 0.5), 0x3d5f9a, 0.65, 1.15, 0.22], [bx(1.42, 0.12, 0.62), 0x24395f, 0, 2.36, 0.22], [bx(0.34, 0.46, 0.08), 0xeef2f7, 0.36, 1.35, 0.06], [bx(0.5, 0.04, 0.24), 0xeef2f7, 0, 0.95, 0.14]);   // 壁に付けた浅い電話ブース：背板・側板・屋根・電話機・小さな棚
    const L = [-0.3, 0.3].map(dx => { const m = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.06), lamp(OFF)); m.position.set(dx, 2.36, 0.56); m.userData.dyn = 1; g.add(m); return m; });
    const wave = [0, 1, 2].map(() => { const m = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.022, 6, 28), new THREE.MeshBasicMaterial({ color: 0x2fae7a, transparent: true })); m.visible = false; m.userData.dyn = 1; g.add(m); return m; });
    B[k] = { g, L, wave };
    EQP.push({ id: 'call-' + k, name: `電話ブース（${NAME[k]}）`, zone: r?.id, box: new THREE.Box3().setFromObject(g), note: () => { const c = now[k]; return (!c ? '通話の記録は無い。' : c.state === '通話中' ? (c.since ? `通話中（${new Date(c.since * 1000).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })} から）。` : '通話中。') + (c.work ? '通話の間も作業が続いている。' : '') : '通話の終了が未確認。' + (PUB ? '' : 'ポータルの「通話」で直せる。')) + '自動検出は取得不可で、自己申告か手動の記録による。'; } }); }
  // Muse のマイク（2026-12-29、Muse の要望）：ローテーブルの上。誰かの通話中は、声を集めるように輪が外からマイクへ縮む。飾りで、音は拾わない・録らない
  const mt = LAY.furniture.find(f => f.id === 'muse.table'), mic = mt && (() => { const g = sub(S, mt.x - 0.14, RM.emuse.floor_h + 0.42, mt.z - 0.06); fuse(g, [new THREE.CylinderGeometry(0.13, 0.15, 0.04, 16), 0x2a3441, 0, 0.02, 0], [new THREE.CylinderGeometry(0.018, 0.018, 0.26, 6), 0x9aa5b1, 0, 0.15, 0], [new THREE.CapsuleGeometry(0.085, 0.11, 4, 12), 0xf2b632, 0, 0.38, 0], [new THREE.CylinderGeometry(0.092, 0.092, 0.03, 14), 0x2a3441, 0, 0.33, 0]);
    const ring = (r, w, y) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, w, 6, 28), new THREE.MeshBasicMaterial({ color: OFF, transparent: true })); m.rotation.x = Math.PI / 2; m.position.y = y; m.userData.dyn = 1; g.add(m); return m; }, lit = ring(0.14, 0.014, 0.045), wave = [0, 1, 2].map(() => ring(0.5, 0.012, 0.38));
    EQP.push({ id: 'muse-mic', name: 'みんなの声のマイク', zone: 'emuse', box: new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(mt.x - 0.14, RM.emuse.floor_h + 0.68, mt.z - 0.06), new THREE.Vector3(0.34, 0.54, 0.34)), note: () => (Object.keys(SP).some(inCall) ? '通話中の秘書がいるため、輪が光っている。' : '通話中の秘書がいると、輪が光る。') + '飾りのマイクで、音は拾わず、録音もしない。' }); return { lit, wave }; })();
  // 受話器：通話中の担当の頭の横。Duet と Muse は右手を耳に当てる
  const phone = k => { const c = k === 'dot' ? D.sec : team[k]; if (!c) return null; const g = B[k].hs ??= (() => { const h = sub(c.root); fuse(h, [bx(0.08, 0.34, 0.09), 0x1d232b, 0, 0, 0], [bx(0.1, 0.1, 0.14), 0x1d232b, 0, 0.15, 0.04], [bx(0.1, 0.1, 0.14), 0x1d232b, 0, -0.15, 0.04]); h.position.set(k === 'dot' ? 0.42 : 0.4, (c.r.top ?? 1.2) * 0.72, 0.12); h.rotation.z = -0.15; return h; })(); return [c, g]; };
  (function loop() { nextFrame(loop); const t = performance.now() / 1000;
    if (mic) { const on = Object.keys(SP).some(inCall); mic.lit.material.color.setHex(on ? 0x2fd08a : OFF); mic.wave.forEach((w, i) => { w.visible = on; if (!on) return; const u = CALM ? (i + 1) / 4 : (t * 0.45 + i / 3) % 1; w.scale.setScalar(1.3 - u * 1.05); w.material.color.setHex(0x2fae7a); w.material.opacity = 0.15 + u * 0.75; }); }
    for (const k in B) { const b = B[k], c = now[k], on = inCall(k), un = c?.state === '未確認', q = (on || b.hs) && phone(k), there = q && on && Math.hypot(q[0].root.position.x - SP[k][0], q[0].root.position.z - SP[k][1]) < 0.7 && !q[0].walking;
      b.L[0].material.color.setHex(on ? 0x2fd08a : un ? (CALM || t % 1.6 < 0.8 ? 0xf2c230 : OFF) : OFF); b.L[1].material.color.setHex((on || un) && c.work ? 0x4a9bff : OFF); if (q) q[1].visible = !!there;
      b.wave.forEach((w, i) => { w.visible = !!there; if (!there) return; const u = CALM ? (i + 1) / 4 : (t * 0.6 + i / 3) % 1; w.position.set(-0.05, 1.72, 0.5); w.scale.setScalar(0.4 + u * 1.5); w.material.opacity = 1 - u; });
      if (there && k !== 'dot' && q[0].r.armR) { q[0].r.armR.rotation.x = -2.3; q[0].r.armR.rotation.z = 0.35; if (!CALM) q[0].r.head.rotation.x = 0.1 * Math.sin(t * 2.6); } if (there && k === 'dot') q[0].dpose = 'phone'; } })();
  globalThis.__call = { now, B, applyCalls, mic };   // 検査用
}
