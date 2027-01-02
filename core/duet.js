// lab/core/duet.js：秘書（Claude Duet）の部屋の、小さな劇場の舞台裏の仕掛け（2027-01-02、Duet の要望）。位置は layout.json の furniture（duet.*）。
//   進行卓：作業中（開始〜終了の自己申告）と、終えた直後の 60 秒だけ「本番中」のランプが点く。
//   織り機：終えた作業を 1 つずつ、区分の色の糸の上に織る。黒い糸が Duet。区分の糸の並びは、交差が最も少ない順を全部の並び（5 本で 120 通り）から選ぶ。
//   気送管：相手が Claude Code の作業のとき、郵便の棚から研究統括室へ筒が 1 つ飛ぶ。黒電話：音声通話が始まると 6 秒鳴り、通話の間は緑の輪が残る。
//   客席：赤いビロードの席が 1 脚。誰も座らない（予約席）。照明：7〜9 時は明るく、18〜6 時は卓上ランプ 1 つ。
// 値は /api/agents の permanent.duet（state・did・weave・call）だけを使う。
import * as THREE from 'three';
import { nextFrame } from './state.js';
import { Q, SHEET, RM } from './config.js';
import { S } from './scene.js';
import { EQP, FR, gF } from './building.js';
import { sub, fuse, bx, cy } from './steps.js';
import { inCall } from './calls.js';

// du-calc:begin（node lab/core/duet.test.mjs が取り出して検査する）
const TOPIC = { 研究: '#2f7de1', 就活: '#e5484d', メール確認: '#f2b632', 予定確認: '#2aa38a', 情報収集: '#8957e5' };
const perms = a => a.length < 2 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [x, ...p]));
const crossings = (order, jobs) => { const at = jobs.filter(t => t).map(t => order.indexOf(t)); let n = 0; for (let i = 1; i < at.length; i++) n += Math.max(0, Math.abs(at[i] - at[i - 1]) - 1); return n; };   // 黒い糸が、間にある糸を横切る回数
const bestOrder = jobs => perms(Object.keys(TOPIC)).reduce((b, p) => { const c = crossings(p, jobs); return !b || c < b.c ? { p, c } : b; }, null);
const lightOf = h => h >= 7 && h < 9 ? 'morning' : h >= 18 || h < 6 ? 'night' : 'day';
// 相手が Claude Code の作業 1 件につき、筒を 1 つ出す。作業中に見つけたら終了では重ねない。最初の応答では出さない
const asks = (prev, working, did) => { const at = did?.with === 'claude' ? did.at : null, next = { at: at ?? prev?.at ?? null, on: working || (!at || at === prev?.at ? !!prev?.on : false) }; return { next, fire: !!prev && (working && !prev.on || !!at && at !== prev.at && !prev.on && !working) }; };
// du-calc:end
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches, st = { on: false, ask: null, fly: -1, ring: -1, call: false, key: null, n: 0, jobs: [] };
let draw = () => { };
export function applyDuet(perm, now = Date.now() / 1000, withClaude = false) { const d = perm?.duet, T = performance.now() / 1000; if (!d) { st.on = false; return; }
  st.on = d.state === 'working' || !!d.did && now - d.did.at < 60; const a = asks(st.ask, withClaude, d.did); st.ask = a.next; if (a.fire) st.fly = T;
  const c = inCall('duet'); if (c && !st.call) st.ring = T; st.call = c; const k = JSON.stringify(d.weave || []); if (k !== st.key) { st.key = k; st.jobs = d.weave || []; draw(); } }

if (!SHEET && RM.eduet && FR['duet.loom']) {
  const r = RM.eduet, INK = 0x1d232b, WOOD = 0x8a5a36, RED = 0xa3182c, BRASS = 0xd9a441, dyn = (geo, mat, x, y, z, p) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.userData.dyn = 1; p.add(m); return m; };
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { g: c.getContext('2d'), t }; };
  // --- 進行卓：机（building.js の desk）に黒い胴と、キューのランプの盤、「本番中」の表示灯を足す。机の rot は 180 なので、-z が南（カメラの側）
  const desk = gF('duet.desk'); fuse(desk, [bx(1.56, 0.5, 0.06), INK, 0, 0.27, -0.38], [bx(0.06, 0.5, 0.7), INK, -0.77, 0.27, -0.02], [bx(0.06, 0.5, 0.7), INK, 0.77, 0.27, -0.02], [bx(1.6, 0.05, 0.05), BRASS, 0, 0.53, -0.4],
    [bx(1.2, 0.36, 0.1), INK, 0, 1.2, -0.3], [bx(0.05, 0.56, 0.05), INK, -0.45, 0.78, -0.3], [bx(0.05, 0.56, 0.05), INK, 0.45, 0.78, -0.3], [cy(0.02, 0.02, 0.4, 6), BRASS, 0.62, 0.72, 0.1], [cy(0.05, 0.13, 0.12, 12), 0x2f6b4f, 0.62, 0.95, 0.1]);   // 右奥は卓上ランプ
  const sign = [0, 1].map(on => { const { g, t } = canvas(384, 104); g.fillStyle = on ? '#e3262f' : '#3a2226'; g.fillRect(0, 0, 384, 104); g.fillStyle = on ? '#fff6e0' : '#8d6a6c'; g.font = '800 78px "Hiragino Sans","Noto Sans JP","Yu Gothic",system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('本番中', 192, 56); return t; });
  const sm = new THREE.MeshBasicMaterial({ map: sign[0] }), sp = dyn(new THREE.PlaneGeometry(1.12, 0.3), sm, 0, 1.2, -0.355, desk); sp.rotation.y = Math.PI;
  const cue = [0, 1, 2, 3, 4, 5].map(i => dyn(new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshBasicMaterial({ color: 0x4a5560 }), -0.5 + i * 0.2, 0.38, -0.42, desk));
  const bulb = new THREE.MeshBasicMaterial({ color: 0xffe2a0 }); dyn(new THREE.SphereGeometry(0.055, 10, 8), bulb, 0.62, 0.88, 0.1, desk);
  // --- 織り機：木の枠、上の横木に 5 色の糸巻き、布（1 枚の絵）、杼
  const loom = gF('duet.loom'), LW = 1.5; fuse(loom, [bx(0.09, 2.0, 0.12), WOOD, -LW / 2, 1.0, 0], [bx(0.09, 2.0, 0.12), WOOD, LW / 2, 1.0, 0], [bx(LW + 0.2, 0.1, 0.16), WOOD, 0, 1.96, 0], [bx(LW + 0.1, 0.09, 0.2), WOOD, 0, 0.62, 0.02], [bx(0.1, 0.08, 0.56), WOOD, -LW / 2, 0.04, 0], [bx(0.1, 0.08, 0.56), WOOD, LW / 2, 0.04, 0], [bx(LW, 0.08, 0.28), WOOD, 0, 0.3, 0.14],
    ...Object.values(TOPIC).map((c, i) => [cy(0.07, 0.07, 0.17, 12), +('0x' + c.slice(1)), -0.52 + i * 0.26, 2.08, 0, 0, 0, Math.PI / 2]));
  const cloth = canvas(640, 560); dyn(new THREE.PlaneGeometry(1.38, 1.2), new THREE.MeshBasicMaterial({ map: cloth.t, side: THREE.DoubleSide }), 0, 1.28, 0.07, loom);
  const shut = sub(loom, 0, 0.72, 0.2); fuse(shut, [new THREE.CapsuleGeometry(0.045, 0.2, 4, 10), 0xe8c48e, 0, 0, 0, 0, 0, Math.PI / 2]);
  draw = () => { const { g, t } = cloth, W = 640, H = 560, jobs = st.jobs, b = bestOrder(jobs), L = b.p, y = i => 70 + i * 105, x = i => 46 + i * ((W - 92) / Math.max(11, jobs.length - 1)); st.c = b.c; st.order = L;
    g.fillStyle = '#f7efdd'; g.fillRect(0, 0, W, H); const end = jobs.length ? x(jobs.length - 1) + 18 : 0; g.fillStyle = '#ecd9b4'; g.fillRect(0, 0, end, H); g.strokeStyle = 'rgba(120,85,45,.22)'; g.lineWidth = 2; for (let q = 6; q < end; q += 9) { g.beginPath(); g.moveTo(q, 0); g.lineTo(q, H); g.stroke(); }   // 織れた所だけ、横糸の目が詰まる
    L.forEach((k, i) => { g.strokeStyle = TOPIC[k]; g.lineWidth = 15; g.beginPath(); g.moveTo(0, y(i)); g.lineTo(W, y(i)); g.stroke(); });
    let row = null; const P = []; for (const k of jobs) { if (k) row = L.indexOf(k); P.push(row); } const first = P.find(v => v !== null) ?? 2; g.strokeStyle = '#141413'; g.lineWidth = 9; g.lineJoin = 'round'; g.beginPath();
    P.forEach((v, i) => { const q = y(v ?? first); if (!i) g.moveTo(0, q), g.lineTo(x(0), q); else { const p = y(P[i - 1] ?? first), m = (x(i) + x(i - 1)) / 2; g.bezierCurveTo(m, p, m, q, x(i), q); } }); g.stroke();
    P.forEach((v, i) => { g.beginPath(); g.arc(x(i), y(v ?? first), 15, 0, 7); g.fillStyle = jobs[i] ? TOPIC[jobs[i]] : '#ffffff'; g.fill(); g.lineWidth = 6; g.stroke(); }); t.needsUpdate = true; }; draw();
  // --- 気送管：郵便の棚の上から、壁の上を越えて、研究統括室の発着台へ
  const ML = FR['duet.mail'], HB = FR['link.hub'], V = (x, y, z) => new THREE.Vector3(x, y, z), line = new THREE.CatmullRomCurve3([V(ML.x, 1.3, ML.z), V(ML.x, 2.2, ML.z), V(ML.x, 2.75, ML.z), V(ML.x - 0.5, 2.95, ML.z), V(HB.x + 0.6, 2.95, ML.z), V(HB.x, 2.95, ML.z + 0.6), V(HB.x, 2.95, HB.z - 0.5), V(HB.x, 2.7, HB.z), V(HB.x, 2.35, HB.z)], false, 'catmullrom', 0.15);
  dyn(new THREE.TubeGeometry(line, 70, 0.1, 8), new THREE.MeshLambertMaterial({ color: 0xbfe0ee, transparent: true, opacity: 0.38, depthWrite: false }), 0, 0, 0, S); fuse(S, [cy(0.15, 0.17, 0.16, 12), BRASS, ML.x, 1.36, ML.z], [cy(0.13, 0.13, 0.06, 12), BRASS, ML.x, 2.5, ML.z]);
  const cap = sub(S); fuse(cap, [new THREE.CapsuleGeometry(0.085, 0.2, 4, 10), 0xd97757, 0, 0, 0, Math.PI / 2], [cy(0.09, 0.09, 0.04, 12), BRASS, 0, 0, 0.1, Math.PI / 2], [cy(0.09, 0.09, 0.04, 12), BRASS, 0, 0, -0.1, Math.PI / 2]); cap.visible = false;
  // --- 黒電話（小卓の上）
  const ph = sub(gF('duet.ctable'), 0, 0.45, 0); fuse(ph, [cy(0.13, 0.19, 0.13, 4), INK, 0, 0.065, 0, 0, Math.PI / 4], [cy(0.075, 0.075, 0.02, 16), 0xf3ead8, 0, 0.12, 0.09, 0.9]); const hs = sub(ph, 0, 0.19, 0); fuse(hs, [bx(0.36, 0.045, 0.06), INK], [cy(0.055, 0.065, 0.07, 10), INK, -0.16, -0.03, 0], [cy(0.055, 0.065, 0.07, 10), INK, 0.16, -0.03, 0]);
  const waves = [0, 1, 2].map(() => { const m = dyn(new THREE.TorusGeometry(0.24, 0.014, 6, 28), new THREE.MeshBasicMaterial({ color: 0x2fae7a, transparent: true }), 0, 0.16, 0, ph); m.rotation.x = Math.PI / 2; return m; });
  // --- 客席と幕
  fuse(gF('duet.seat'), [bx(0.62, 0.16, 0.56), RED, 0, 0.42, 0.06], [bx(0.62, 0.66, 0.14), RED, 0, 0.78, -0.25, -0.12], [cy(0.31, 0.31, 0.13, 20), RED, 0, 1.08, -0.285, Math.PI / 2 - 0.12], [bx(0.09, 0.1, 0.6), BRASS, -0.37, 0.64, 0.02], [bx(0.09, 0.1, 0.6), BRASS, 0.37, 0.64, 0.02], [bx(0.07, 0.6, 0.5), INK, -0.37, 0.3, 0], [bx(0.07, 0.6, 0.5), INK, 0.37, 0.3, 0], [bx(0.24, 0.09, 0.02), 0xfbfaf5, 0, 0.9, -0.14, -0.12]);   // 背の白い札は「予約席」
  const fold = (x0, x1, y0, y1, z, n) => Array.from({ length: n }, (_, i) => [cy((x1 - x0) / n * 0.56, (x1 - x0) / n * 0.62, y1 - y0, 8), i % 2 ? RED : 0x8a1225, x0 + (i + 0.5) * (x1 - x0) / n, (y0 + y1) / 2, z]);
  fuse(S, ...fold(32.8, 36.95, 2.32, 2.62, r.z + 0.24, 22), ...fold(36.78, 37.02, 0.02, 2.4, r.z + 0.26, 2), [bx(4.2, 0.05, 0.05), BRASS, 34.87, 2.33, r.z + 0.36]);
  // --- 照明：床の上の光と、夜の暗がり
  const gl = canvas(64, 64), gr = gl.g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,214,140,1)'); gr.addColorStop(1, 'rgba(255,214,140,0)'); gl.g.fillStyle = gr; gl.g.fillRect(0, 0, 64, 64);
  const flat = (w, d, mat, x, y, z) => { const m = dyn(new THREE.PlaneGeometry(w, d), mat, x, y, z, S); m.rotation.x = -Math.PI / 2; return m; }, glow = o => new THREE.MeshBasicMaterial({ map: gl.t, transparent: true, opacity: o, depthWrite: false });
  const dark = flat(r.w - 0.2, r.d - 0.2, new THREE.MeshBasicMaterial({ color: 0x0c1020, transparent: true, opacity: 0.42, depthWrite: false }), r.x + r.w / 2, 0.06, r.z + r.d / 2), wide = flat(r.w - 0.3, r.d - 0.3, glow(0.8), r.x + r.w / 2, 0.07, r.z + r.d / 2), DK = FR['duet.desk'], pool = flat(2.8, 2.6, glow(0.85), DK.x - 0.4, 0.08, DK.z + 0.2); dark.renderOrder = 2; wide.renderOrder = pool.renderOrder = 3;
  const hour = () => { const q = parseFloat(Q.get('time')); return Number.isFinite(q) ? q : (Date.now() / 36e5 + 9) % 24; };
  const box3 = g => new THREE.Box3().setFromObject(g), info = (id, name, g, note) => EQP.push({ id, name, zone: 'eduet', box: box3(g), note });
  const old = EQP.find(e => e.id === 'duet.desk'); if (old) EQP.splice(EQP.indexOf(old), 1);
  info('duet.desk', '進行卓', desk, () => (st.on ? '「本番中」が点灯している。Duet が作業中か、終えた直後。' : '「本番中」は消えている。Duet は待機中。') + 'Duet 自身の開始・終了の記録による。');
  info('duet.loom', 'Storyline の織り機', loom, () => st.jobs.length ? `終えた作業 ${st.jobs.length} 件を、古い順に左から織ってある。色の糸は作業の区分（上から ${st.order.join('・')}）、黒い糸が Duet。糸の交差は ${st.c} か所で、この並びが最も少ない。` : '終えた作業の記録が、まだ届いていない。');
  info('duet.phone', '黒電話', ph, () => st.call ? '音声通話中。' : '音声通話が始まると鳴る。'); info('duet.seat', '赤いビロードの客席', gF('duet.seat'), () => '1 脚だけの予約席。ほかの担当は座らない。');
  (function loop() { nextFrame(loop); const t = performance.now() / 1000, L = lightOf(hour());
    if (st.L !== L) { st.L = L; dark.visible = L === 'night'; wide.material.opacity = L === 'morning' ? 0.85 : 0.25; wide.visible = L !== 'night'; pool.visible = L === 'night'; bulb.color.setHex(L === 'day' ? 0xa8946a : 0xffe2a0); }
    const map = sign[+st.on]; if (sm.map !== map) { sm.map = map; sm.needsUpdate = true; } cue.forEach((c, i) => c.material.color.setHex(st.on && (CALM ? i < 3 : Math.floor(t * 2.5) % 6 >= i) ? (i < 3 ? 0xff5a4f : 0x3ddc84) : 0x4a5560));
    shut.position.x = st.on && !CALM ? 0.5 * Math.sin(t * 2.4) : 0.5;
    const u = (t - st.fly) / 3.2; cap.visible = st.fly >= 0 && u >= 0 && u < 1; if (cap.visible) { const e = u * u * (3 - 2 * u), p = line.getPointAt(e), q = line.getTangentAt(e); cap.position.copy(p); cap.lookAt(p.add(q)); }
    const ring = st.ring >= 0 && t - st.ring < 6, k = ring && !CALM && (t - st.ring) % 2 < 1.2 ? Math.sin(t * 45) : 0; hs.rotation.z = 0.14 * k; hs.position.y = 0.19 + 0.03 * Math.abs(k); waves.forEach((w, i) => { w.visible = ring || st.call && !i; if (!w.visible) return; const v = ring && !CALM ? (t * 0.9 + i / 3) % 1 : 0; w.scale.setScalar(0.8 + v * 1.8); w.material.opacity = 1 - v; }); })();
  globalThis.__duet = { st, cap, applyDuet };   // 検査用
}
