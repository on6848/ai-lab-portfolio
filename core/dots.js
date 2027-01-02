// lab/core/dots.js：秘書（dots・白）の机の周りの機械と、作業の区分ごとの移動（2027-01-02、dots の要望）。秘書室（Muse・dots）の今ある家具は動かさず、空いている所に足す。位置は layout.json の furniture（dots.*）。
//   移動：メール確認＝仕分け機、研究＝地図テーブル、通話＝電話ブース（calls.js）、それ以外（情報収集・就活・予定確認・待機）＝自分の机。
//   機械は、その区分の作業中と、終えた直後だけ動く。届いたメールや見つけた論文の記録は無いため、件数や中身は出さない。
//   モニター：終えた作業（最大 24 件）の区分の内訳と、次の定期タスク。配達ロボット：作業が終わると、入口から成果物の箱を運ぶ。
// 値は /api/agents の permanent.dot（state・did・plan・weave・call）だけを使う。
import * as THREE from 'three';
import { lab, nextFrame } from './state.js';
import { SHEET, RM, NW } from './config.js';
import { S } from './scene.js';
import { EQP, FR, gF } from './building.js';
import { sub, fuse, bx, cy } from './steps.js';
import { D } from './characters.js';
import { route } from './movement.js';
import { topicNow } from './aides.js';
import { inCall } from './calls.js';

// do-calc:begin（node lab/core/dots.test.mjs が取り出して検査する）
const COLOR = { 就活: '#e5687f', 研究: '#2f7de1', 予定確認: '#2aa38a', メール確認: '#e8a92c', 情報収集: '#8957e5' };
const stationOf = (topic, call) => call ? 'booth' : { メール確認: 'mail', 研究: 'map' }[topic] || 'desk';   // topic：aides.js の topicNow（区分なしの作業は「なし」、待機は null）
const tally = w => Object.fromEntries(Object.keys(COLOR).map(k => [k, (w || []).filter(t => t === k).length]));
const along = (pts, u) => { const L = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])), T = L.reduce((a, b) => a + b, 0); let s = Math.max(0, Math.min(1, u)) * T; for (let i = 0; i < L.length; i++) { if (s <= L[i] || i === L.length - 1) { const k = Math.min(1, s / L[i]); return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k, Math.atan2(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1])]; } s -= L[i]; } };
// do-calc:end
const st = { at: 'desk', d: null, did: undefined, run: -1, key: null }; let draw = () => { };
export function applyDots(perm, now = Date.now() / 1000) { const d = perm?.dot, T = performance.now() / 1000; st.d = d || null; if (!d) return;
  const at = d.did?.at ?? null; if (at !== null && at !== st.did) { if (st.did !== undefined && now - at < 60) st.run = T; st.did = at; } else if (st.did === undefined) st.did = at;
  const k = JSON.stringify([d.weave, d.plan, d.state, d.topic]); if (k !== st.key) { st.key = k; draw(); } }

if (!SHEET && FR['dots.sorter'] && D.sec) {
  lab.dotsRoom = true;   // calls.js：通話の後に戻る場所は、ここで決める
  const r = RM.emuse, WH = 0xf7f6fa, LAV = 0xcfcbdc, INK = 0x3a3d4c, MINT = 0x5fe0bd, CALM = matchMedia('(prefers-reduced-motion: reduce)').matches, { sin, cos, PI, floor, max, min } = Math;
  const dyn = (geo, mat, x, y, z, p) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.userData.dyn = 1; p.add(m); return m; }, basic = (c, o) => new THREE.MeshBasicMaterial({ color: c, ...(o == null ? {} : { transparent: true, opacity: o, depthWrite: false }) });
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return { g: c.getContext('2d'), t }; }, F = (px, w = 700) => `${w} ${px}px "Hiragino Sans","Noto Sans JP","Yu Gothic",system-ui,sans-serif`, num = c => +('0x' + c.slice(1));
  const on = k => topicNow('dot') === k;
  // --- dots の側だけの内装：ミント色の光（北の壁ぎわと机の下）、観劇のポスター（実在の作品ではない。電話ブースの横の板に貼る）
  const mint = basic(MINT), dk = FR['sec.desk']; dyn(new THREE.BoxGeometry(2.3, 0.03, 0.05), mint, r.x + 1.3, 0.03, r.z + 0.2, S); dyn(new THREE.BoxGeometry(1.2, 0.03, 0.04), mint, dk.x, 0.05, dk.z + 0.33, S);
  { const { g, t } = canvas(160, 224); g.fillStyle = '#7b2036'; g.fillRect(0, 0, 160, 224); g.fillStyle = '#f6d9a8'; for (const q of [0, 1]) { g.beginPath(); g.moveTo(q * 160, 0); g.quadraticCurveTo(80, 60, q ? 132 : 28, 176); g.lineTo(q * 160, 176); g.fill(); } g.beginPath(); g.arc(80, 120, 20, 0, 7); g.fill(); g.fillRect(32, 196, 96, 8); g.fillRect(52, 210, 56, 5); t.needsUpdate = true; dyn(new THREE.PlaneGeometry(0.36, 0.5), new THREE.MeshBasicMaterial({ map: t }), r.x + 0.42, 1.45, 1.72, S); }
  // --- カーブした大型モニター
  const mon = gF('dots.monitor'), W = 640, H = 400, scr = canvas(W, H), R = 1.5, A = 0.86; scr.t.wrapS = THREE.RepeatWrapping; scr.t.repeat.x = -1;
  const arc = (rad, a, h, mat) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, h, 24, 1, true, PI - a / 2, a), mat); m.userData.dyn = 1; m.position.set(0, 1.7, 1.42); mon.add(m); return m; }; arc(R, A, 0.84, new THREE.MeshBasicMaterial({ map: scr.t, side: THREE.BackSide })); arc(R + 0.03, A + 0.04, 0.92, new THREE.MeshLambertMaterial({ color: INK, side: THREE.DoubleSide }));
  fuse(mon, [bx(0.07, 1.35, 0.06), INK, 0, 0.67, -0.08], [bx(0.5, 0.04, 0.2), INK, 0, 0.02, 0]);
  draw = () => { const { g, t } = scr, d = st.d, n = tally(d?.weave), cur = topicNow('dot'); g.fillStyle = '#171a2b'; g.fillRect(0, 0, W, H); g.textBaseline = 'middle';
    ['就活', '研究'].forEach((k, i) => { const x = 16 + i * 308, c = COLOR[k]; g.fillStyle = cur === k ? '#2c3354' : '#20243a'; g.fillRect(x, 16, 300, 196); g.fillStyle = c; g.fillRect(x, 16, 300, 10); g.font = F(48); g.fillText(k, x + 20, 66); g.fillStyle = '#ffffff'; if (!d?.weave) { g.font = F(56); g.fillText('未記録', x + 20, 150); return; } g.font = F(110, 800); g.fillText(String(n[k]), x + 20, 152); const nw = g.measureText(String(n[k])).width; g.font = F(42); g.fillText('件', x + 30 + nw, 174); });
    g.fillStyle = cur === '予定確認' ? '#2c3354' : '#20243a'; g.fillRect(16, 228, 608, 84); g.fillStyle = COLOR.予定確認; g.fillRect(16, 228, 10, 84); const p = d?.plan?.[0]; g.fillStyle = '#ffffff'; g.font = F(46); g.fillText(p ? `次 ${p.time} ${p.name}` : '予定は未記録', 42, 272);
    (d?.weave || []).forEach((k, i) => { g.fillStyle = COLOR[k] || '#6b7190'; g.fillRect(16 + i * 25.4, 328, 21, 56); }); t.needsUpdate = true; }; draw();   // 下の帯：終えた作業を古い順に 1 枚ずつ
  // --- メール仕分けマシン：封筒が上の口から出て、色別のトレーへ滑る
  const so = gF('dots.sorter'); so.scale.set(0.56, 0.68, 0.66); const TR = Object.values(COLOR); fuse(so, [bx(1.6, 0.5, 0.6), WH, 0, 0.25, 0], [bx(1.6, 0.62, 0.26), LAV, 0, 0.81, -0.17], [bx(0.5, 0.34, 0.34), WH, 0, 1.28, -0.13], [bx(0.36, 0.04, 0.02), INK, 0, 1.24, 0.05], ...TR.map((c, i) => [bx(0.27, 0.07, 0.3), num(c), -0.62 + i * 0.31, 0.535, 0.13]), ...TR.map((c, i) => [bx(0.2, 0.05, 0.02), num(c), -0.62 + i * 0.31, 1.0, -0.03]));
  const slot = dyn(new THREE.BoxGeometry(0.34, 0.05, 0.02), basic(LAV), 0, 1.36, 0.05, so), env = [0, 1, 2].map(() => { const g = sub(so); fuse(g, [bx(0.2, 0.02, 0.14), 0xffffff], [bx(0.05, 0.022, 0.05), 0xe5687f, 0, 0.002, 0]); g.visible = false; return g; });
  // --- 情報収集レーダー
  const ra = gF('dots.radar'); ra.scale.set(0.56, 1.15, 0.56); fuse(ra, [cy(0.16, 0.34, 0.6, 16), WH, 0, 0.3, 0], [cy(0.5, 0.46, 0.1, 28), INK, 0, 0.66, 0], [cy(0.03, 0.03, 0.5, 6), LAV, 0, 1.0, -0.38], [new THREE.SphereGeometry(0.2, 14, 8, 0, 7, 0, 1.2), WH, 0, 1.34, -0.42, PI / 2 + 0.5]);
  const disc = dyn(new THREE.CircleGeometry(0.46, 32), basic(0x1d4a45), 0, 0.715, 0, ra); disc.rotation.x = -PI / 2; const rings = [0.15, 0.3, 0.44].map(q => { const m = dyn(new THREE.TorusGeometry(q, 0.006, 4, 32), basic(MINT), 0, 0.72, 0, ra); m.rotation.x = PI / 2; return m; });
  const sweep = sub(ra, 0, 0.725, 0), wedge = dyn(new THREE.CircleGeometry(0.45, 12, 0, 0.9), basic(MINT, 0.55), 0, 0, 0, sweep); wedge.rotation.x = -PI / 2; const blip = [[0.2, 0.12], [-0.28, 0.1], [0.05, -0.31], [-0.1, 0.27], [0.33, -0.12]].map(([x, z]) => dyn(new THREE.SphereGeometry(0.032, 8, 6), basic(0xffe066), x, 0.74, z, ra));
  // --- 地図テーブル：研究の作業中に路線が光り、光の点が走る
  const mp = gF('dots.map'); mp.scale.set(0.42, 1.35, 0.5); const MW = 1.9, MD = 1.0, K = 320; fuse(mp, [bx(MW, 0.08, MD), WH, 0, 0.56, 0], [bx(MW - 0.5, 0.52, MD - 0.4), LAV, 0, 0.26, 0]);
  const LN = [['#e5687f', [[-0.85, -0.3], [-0.35, -0.3], [0, 0.05], [0.8, 0.05]]], ['#2f7de1', [[-0.8, 0.32], [-0.2, 0.32], [0.25, -0.15], [0.25, -0.42]]], ['#2aa38a', [[-0.55, -0.42], [-0.55, 0.1], [-0.3, 0.1], [0.45, 0.1], [0.45, 0.4]]], ['#e8a92c', [[0.85, -0.3], [0.5, -0.3], [0.1, 0.35], [0.1, 0.42]]]];
  const mapT = [0, 1].map(lit => { const { g, t } = canvas(MW * K, MD * K), P = ([x, z]) => [(x + MW / 2) * K, (z + MD / 2) * K]; g.fillStyle = lit ? '#1f2440' : '#e4e2ec'; g.fillRect(0, 0, MW * K, MD * K); g.strokeStyle = lit ? '#2f4f7a' : '#c6dfe8'; g.lineWidth = 34; g.lineJoin = g.lineCap = 'round'; g.beginPath(); g.moveTo(...P([-0.95, 0.1])); g.bezierCurveTo(...P([-0.3, -0.25]), ...P([0.2, 0.45]), ...P([0.95, 0.2])); g.stroke();
    for (const [c, pts] of LN) { g.strokeStyle = lit ? c : '#a9a8b8'; g.lineWidth = lit ? 13 : 8; g.beginPath(); pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...P(p))); g.stroke(); for (const p of pts) { g.beginPath(); g.arc(...P(p), 11, 0, 7); g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = 5; g.stroke(); } } t.needsUpdate = true; return t; });
  const mm = new THREE.MeshBasicMaterial({ map: mapT[0] }), top = dyn(new THREE.PlaneGeometry(MW - 0.08, MD - 0.08), mm, 0, 0.605, 0, mp); top.rotation.x = -PI / 2; const train = LN.map(([c]) => dyn(new THREE.SphereGeometry(0.045, 10, 8), basic(0xffffff), 0, 0.64, 0, mp));
  // --- コーヒーマシン（机の横の小さな台）
  const cf = gF('dots.coffee'); fuse(cf, [bx(0.38, 0.5, 0.46), WH, 0, 0.25, 0], [bx(0.4, 0.03, 0.48), LAV, 0, 0.515, 0], [bx(0.26, 0.36, 0.22), INK, 0, 0.71, -0.1], [bx(0.18, 0.1, 0.1), LAV, 0, 0.82, 0.05], [cy(0.05, 0.04, 0.09, 10), MINT, 0, 0.575, 0.1]);
  const steam = [0, 1].map(() => dyn(new THREE.SphereGeometry(0.035, 8, 6), basic(0xffffff, 0.5), 0, 0.7, 0.1, cf));
  // --- 配達ロボット：ふだんは入口の脇にいる。作業が終わると入口まで行き、箱を載せて戻る
  const BT = FR['dots.bot'], PATH = [[BT.x, BT.z], [BT.x, 3.55], [r.x - 0.4, 3.55]], bot = sub(S, BT.x, 0, BT.z); bot.scale.setScalar(0.8); fuse(bot, [bx(0.42, 0.26, 0.5), WH, 0, 0.24, 0], [bx(0.44, 0.05, 0.52), MINT, 0, 0.35, 0], [bx(0.34, 0.24, 0.06), INK, 0, 0.5, 0.2], ...[[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([a, b]) => [cy(0.08, 0.08, 0.06, 12), INK, a * 0.2, 0.08, b * 0.17, 0, 0, PI / 2]));
  const eye = [-0.07, 0.07].map(x => dyn(new THREE.SphereGeometry(0.028, 8, 6), basic(MINT), x, 0.52, 0.235, bot)), parcel = p => { const g = sub(p); fuse(g, [bx(0.28, 0.2, 0.28), 0xe0c39a], [bx(0.05, 0.205, 0.285), 0xe5687f], [bx(0.285, 0.205, 0.05), 0xe5687f]); g.visible = false; return g; }, load = parcel(bot); load.position.set(0, 0.48, -0.06);
  // --- 移動：区分が変わったときだけ歩く
  const at = id => FR[id], use = k => NW.uses[k], GO = { mail: [at('dots.sorter').x, at('dots.sorter').z + 0.68, 0.45], map: [at('dots.map').x - 0.1, at('dots.map').z - 0.64, 0.3], desk: use('secretary_desk#0') };
  function go(k) { const c = D.sec, p = c.root.position, g = GO[k]; if (!g || !c.root.visible) return; st.at = k; const seat = !Array.isArray(g); c.kind = 'job'; c.cur = null; c.mode = 'stand'; p.y = 0; c.seat = seat ? { use: g } : null;
    c.steps = seat ? [{ path: route(p.x, p.z, g.x, g.z), use: g, face: g.rot }, { fn: q => { q.mode = 'sit'; q.act = 'idle'; q.root.position.y = 0; } }] : [{ path: route(p.x, p.z, g[0], g[1]), face: g[2] }, { fn: q => { q.mode = 'stand'; q.act = 'idle'; } }]; }
  const box3 = g => new THREE.Box3().setFromObject(g), info = (id, name, g, note) => EQP.push({ id, name, zone: 'emuse', box: box3(g), note }), act = (k, a, b) => () => on(k) ? a : b;
  info('dots.monitor', 'dots のモニター', mon, () => '終えた作業の記録（最大 24 件）の内訳と、次の定期タスク。' + (st.d?.weave ? `就活 ${tally(st.d.weave).就活} 件、研究 ${tally(st.d.weave).研究} 件。` : '記録はまだ取得できていない。')); info('dots.sorter', 'メール仕分けマシン', so, act('メール確認', 'dots がメールを確認している。', 'dots がメールを確認している間だけ動く。')); info('dots.radar', '情報収集レーダー', ra, act('情報収集', 'dots が情報を集めている。', 'dots が情報を集めている間だけ回る。'));
  info('dots.map', '地図テーブル', mp, act('研究', 'dots が研究の作業をしている。路線が光っている。', 'dots が研究の作業をしている間、路線が光る。')); info('dots.coffee', 'コーヒーマシン', cf, () => 'dots が待機している間、湯気が出る。'); info('dots.bot', '配達ロボット', bot, () => 'dots の作業が終わると、入口から箱を運んでくる。箱の中身は記録に無い。');
  let chk = 0, lastTopic; (function loop() { nextFrame(loop); const t = performance.now() / 1000, T = CALM ? 0.4 : t;
    if (t > chk) { chk = t + 0.5; const tp = topicNow('dot'), k = stationOf(tp, inCall('dot')); if (tp !== lastTopic) { lastTopic = tp; draw(); } if (k === 'booth') st.at = null; else if (k !== st.at) go(k); }
    const m = on('メール確認'), rd = on('情報収集'), mv = on('研究');
    slot.material.color.setHex(m ? MINT : LAV); env.forEach((e, i) => { e.visible = m; if (!m) return; const u = (T * 0.55 + i / 3) % 1, n = floor(T * 0.55 + i / 3) * 2 + i, x = -0.62 + (n % 5) * 0.31, q = min(1, u * 1.35); e.position.set(x * q, 1.24 - 0.62 * q * q, 0.06 + 0.1 * q); e.rotation.x = 0.5 * (1 - q); });
    disc.material.color.setHex(rd ? 0x123c36 : 0x3d4a55); rings.forEach(q => q.material.color.setHex(rd ? MINT : 0x6f7f8c)); wedge.visible = rd; sweep.rotation.y = -T * 1.8; blip.forEach((b, i) => { b.visible = rd; b.scale.setScalar(0.7 + 0.7 * max(0, sin(T * 1.8 + i * 1.7))); });
    const mt = mapT[+mv]; if (mm.map !== mt) { mm.map = mt; mm.needsUpdate = true; } train.forEach((b, i) => { b.visible = mv; if (!mv) return; const q = along(LN[i][1], 0.5 - 0.5 * cos(T * 0.8 + i)); b.position.x = q[0]; b.position.z = q[1]; });
    steam.forEach((s, i) => { const u = (T * 0.4 + i / 2) % 1; s.visible = !topicNow('dot') && st.at === 'desk'; s.position.y = 0.64 + u * 0.3; s.material.opacity = 0.5 * (1 - u); });
    const u = st.run < 0 ? 9 : (t - st.run) / 6, back = u > 1 && u < 2, q = along(PATH, u >= 2 ? 0 : back ? 2 - u : u); bot.position.set(q[0], 0, q[1]); bot.rotation.y = u >= 2 ? 0.6 : q[2] + (back ? PI : 0); load.visible = st.run >= 0 && u >= 1 && t - st.run < 129;
    eye.forEach(e => e.scale.y = !CALM && t % 4 < 0.12 ? 0.15 : 1); })();
  globalThis.__dots = { st, go, GO, bot, applyDots };   // 検査用
}
