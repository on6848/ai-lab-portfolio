// lab/core/social.js：生活の会話と生活の見た目（LAB-SPEC-social.md 第 1 段階、LAB-SPEC-citylife.md 10 節）。
// すれ違いの挨拶・立ち話（2 人と 3 人以上の輪）・相手を向く・頷きと手振り・短い吹き出し・タップで会話を読む欄・誘いの吹き出し・持ち物・体の作りの動作・集まりと待ち合わせ。
// 会話の中身はサーバー（social.py、/api/social）が規則で作る。ここでは抽選し直さない（すれ違いの挨拶のみ、日付と担当の id の種で画面が決める）。
// 全て「生活（架空）」の演出であり、研究のチャット・割り振りには触れない。読み込みは life-client.js の動的な import（index.html は変えない）。
import * as THREE from 'three';
import * as NAV from '../nav.js';
import { lab } from './state.js';
import { PUB, NW, ROOMS, RM, esc, hex, BW, BD } from './config.js';
import { DOORS, fyAt } from './building.js';
import { bodyOf, setWant, zoneOf } from './movement.js';
import { chars, team } from './characters.js';
import { state } from './data.js?v=chatfix-1';

const SOC = { active: [], recent: [], hello: {}, off: 0, ok: false, gather: new Map(), greeted: new Map(), invSeen: new Set(), t0: null, acts: {}, who: {}, hinv: null, hlast: null, stats: { gathered: 0, near: 0, door: 0, nospot: 0, noroute: 0, seated: 0 } };
const now = () => Date.now() / 1000 + SOC.off;   // サーバーの時刻（/api/social の now との差で合わせる）
const pt = () => performance.now() / 1000;
const nm = id => team[id]?.role?.label?.split('（')[0] ?? id;
const h32 = s => { let h = 2166136261; for (const k of s) h = Math.imul(h ^ k.charCodeAt(0), 16777619) >>> 0; return h; };
const vis = c => c && !c.hidden && !c.dying && !c.sub && !c.role.decor && c.root.visible;

async function poll() {
  if (PUB) return;   // 公開版には会話の写しを出さない（public.py の許可の一覧に /api/social は無い）
  try { const r = await fetch('/api/social', { cache: 'no-store' }); if (!r.ok) return; const d = await r.json();
    SOC.off = d.now - Date.now() / 1000; SOC.active = d.active || []; SOC.recent = d.recent || []; SOC.hello = d.hello || {}; SOC.hinv = d.human_invite || null; SOC.ok = true; showHumanInvite(); } catch (_) { }
}
if (!PUB) { fetch('persona-voice.json').then(r => r.ok ? r.json() : {}).then(v => SOC.acts = v.acts || {}).catch(() => { }); poll(); setInterval(poll, 4000); }

// ---------- 会話の参加と今の番 ----------
function convOf(id, t = now()) { return SOC.active.find(c => c.members.includes(id) && t >= c.t0 && t < c.t1); }
function turnOf(cv, t = now()) { let cur = null; for (const x of cv.turns) if (x.ts <= t && t < x.ts + x.dur) cur = x; return cur; }
const live = cv => cv.members.map(id => team[id]).filter(c => vis(c) && !c.real);

// ---------- 立ち話の輪：立っている担当を、通路とドアから離れた位置へ寄せる ----------
const DOOR_CLEAR = 1.0;   // m。輪の位置とドアの中心の距離の下限（ドアの前を塞がない）
const doorXZ = DOORS.map(d => d.horiz ? [d.c, d.line] : [d.line, d.c]);
const clearOfDoors = (x, z) => doorXZ.every(([dx, dz]) => Math.hypot(dx - x, dz - z) >= DOOR_CLEAR);
function gather(cv) {
  if (SOC.gather.has(cv.id)) return;
  const ms = live(cv); if (ms.length < cv.members.length || ms.length < 2 || ms.some(c => c.walking || c.steps?.length)) return;   // 全員が着いてから決める（決まるまで毎回やり直す）
  const P = c => c.root.position, far = ms.some(a => ms.some(b => Math.hypot(P(a).x - P(b).x, P(a).z - P(b).z) > 2.6));
  if (!far) { SOC.stats.near++; SOC.gather.set(cv.id, []); return; }   // もう近い：向き合うだけ
  let movers = ms.filter(c => c.mode === 'stand'), stay = ms.filter(c => !movers.includes(c));   // 座っている研究員だけがその場に残る。立って使う利用位置（展示の前など）の研究員も輪へ動く
  if (!movers.length) { SOC.stats.seated++; SOC.gather.set(cv.id, []); return; }
  if (!stay.length) {   // 全員が立っている：全員の重心に最も近い研究員をその場に残し、ほかの研究員が寄る（重心は壁や別の部屋の中にあり得るため使わない）
    const cx = ms.reduce((s, c) => s + P(c).x, 0) / ms.length, cz = ms.reduce((s, c) => s + P(c).z, 0) / ms.length;
    const host = [...ms].sort((a, b) => Math.hypot(P(a).x - cx, P(a).z - cz) - Math.hypot(P(b).x - cx, P(b).z - cz))[0]; stay = [host]; movers = movers.filter(c => c !== host); }
  const ax = stay.reduce((s, c) => s + P(c).x, 0) / stay.length, az = stay.reduce((s, c) => s + P(c).z, 0) / stay.length, room = zoneOf(ax, az);
  const R = 0.7 + 0.12 * ms.length, spots = [], taken = stay.map(c => [P(c).x, P(c).z]);
  for (const c of movers) { const r = bodyOf(c).r, a0 = Math.atan2(P(c).x - ax, P(c).z - az); let got = null;
    for (const da of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8]) {   // 自分の来る側から順に、輪の上の空いた位置を探す
      const q = NAV.nearestFree(NW, ax + Math.sin(a0 + da) * R, az + Math.cos(a0 + da) * R, bodyOf(c), {}, 0.6);
      if (!q) continue; if (!clearOfDoors(q[0], q[1])) { SOC.stats.door++; continue; }
      if (zoneOf(q[0], q[1]) !== room || taken.some(([x, z]) => Math.hypot(x - q[0], z - q[1]) < r * 2 + 0.15)) continue;
      if (!NAV.route(NW, P(c).x, P(c).z, q[0], q[1], bodyOf(c)).ok) { SOC.stats.noroute++; continue; }   // その研究員の体格で経路がある位置だけ（経路が無いと手前で止まり、輪にならない）
      got = q; break; }
    if (!got) { SOC.stats.nospot++; continue; }   // 寄れる位置が無い研究員は、その場で向きだけ変えて話す
    taken.push(got); spots.push({ c, x: got[0], z: got[1] }); }
  for (const s of spots) { setWant(s.c, s.x, s.z, fyAt(s.x, s.z), Math.atan2(ax - s.x, az - s.z), 'stand', 'idle'); s.c.socMoved = cv.id; }
  SOC.gather.set(cv.id, spots.map(s => s.c)); if (spots.length) SOC.stats.gathered++;
}
function release() {   // 終わった・中断した会話の輪：生活の行き先へ戻す（life-client.js の次の写しで歩き出す）
  for (const [id, ms] of SOC.gather) { if (SOC.active.some(c => c.id === id && now() < c.t1)) continue;
    for (const c of ms) if (c.socMoved === id) { c.socMoved = null; if (!c.real) c.lifeKey = null; } SOC.gather.delete(id); }
}

// ---------- すれ違いの挨拶（画面のみ。記録しない）----------
function greetings() {
  const list = chars.filter(c => vis(c) && !c.real && !c.role.recep), T = pt(), dayKey = new Date(now() * 1000 + 9 * 3600e3).toISOString().slice(0, 10), slot = Math.floor(now() / 120);
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j]; if (!a.walking && !b.walking) continue;
    const pa = a.root.position, pb = b.root.position; if (Math.abs(pa.y - pb.y) > 0.5 || Math.hypot(pa.x - pb.x, pa.z - pb.z) > 2.0) continue;
    const k = [a.key, b.key].sort().join('|'); if (T - (SOC.greeted.get(k) ?? -1e9) < 120) continue; SOC.greeted.set(k, T);
    if (convOf(a.key) || convOf(b.key) || h32(`${dayKey}|${k}|${slot}`) % 100 >= 70) continue;
    for (const [x, y] of [[a, b], [b, a]]) { if (x.key === 'human') continue;   // 代表のアバターは挨拶を返す動作をしない（代表が選んでいない返答を作らない）
      const w = SOC.hello[x.key] || 'こんにちは'; x.socGreet = { until: T + 2.2, text: w.length > 7 ? 'どうも' : w, to: y }; }
  }
}

// ---------- 誘いの吹き出し（life.py の invites。読み込みの前の誘いは出さない）----------
function invites() {
  const lf = state.life; if (!lf?.invites) return; SOC.t0 ??= lf.now;
  for (const x of lf.invites) { if (SOC.invSeen.has(x.id)) continue; SOC.invSeen.add(x.id); if (x.t < SOC.t0) continue;
    const ask = (x.lines?.[0] || '').match(/「(.+?)」/)?.[1] || 'いっしょにどう？', T = pt();
    if (team[x.from]) team[x.from].socInv = { until: T + 3, text: ask.slice(0, 10) };
    for (const id of x.asked || []) if (team[id]) team[id].socInv = { from: T + 3, until: T + 5.5, text: (x.accepted || []).includes(id) || x.formed && !(id in (x.declined || {})) ? 'いいね' : 'ごめんね' };
  }
}
setInterval(() => { try { for (const cv of SOC.active) if (now() >= cv.t0 - 1 && now() < cv.t1) gather(cv); release(); greetings(); invites(); } catch (e) { console.warn('social', e); } }, 300);

// ---------- 身振り（pose の後に重ねる。部品の回転を、身振りの重み w で目標へ寄せる）----------
const L = (o, k, v, w) => { if (o) o[k] += (v - o[k]) * w; };
function gesture(ch, g, t, w) {
  const r = ch.r; if (!r || w < 0.01) return;
  const s = Math.sin(t * 7 + ch.ph);
  switch (g) {
    case 'talk': L(r.armR?.rotation, 'x', -0.9 + s * 0.35, w); L(r.armL?.rotation, 'x', -0.35 + Math.sin(t * 5 + 1) * 0.2, w); L(r.head?.rotation, 'x', Math.sin(t * 3) * 0.08, w); break;
    case 'nod': L(r.head?.rotation, 'x', 0.28 * Math.max(0, Math.sin(t * 5 + ch.ph)), w); break;
    case 'laugh': case 'laugh_all': L(r.head?.rotation, 'x', -0.22, w); if (r.body) r.body.position.y += 0.035 * Math.abs(Math.sin(t * 14)) * w; L(r.armL?.rotation, 'x', -0.5, w); L(r.armR?.rotation, 'x', -0.5, w); break;
    case 'surprise': L(r.armL?.rotation, 'x', -2.3, w); L(r.armR?.rotation, 'x', -2.3, w); L(r.head?.rotation, 'x', -0.25, w); break;
    case 'tilt': L(r.head?.rotation, 'z', 0.35, w); break;
    case 'think': L(r.armR?.rotation, 'x', -2.1, w); L(r.head?.rotation, 'x', 0.15, w); L(r.head?.rotation, 'z', 0.15, w); break;
    case 'wave': L(r.armR?.rotation, 'x', -2.7, w); L(r.armR?.rotation, 'z', 0.35 * Math.sin(t * 10), w); break;
    case 'highfive': L(r.armR?.rotation, 'x', -2.95, w); break;
    case 'wait': L(r.head?.rotation, 'y', Math.sin(t * 1.1 + ch.ph) * 0.8, w); break;
  }
}
function face(ch, others, t) { if (ch.walking || !others.length) return; const p = ch.root.position;
  const x = others.reduce((s, o) => s + o.root.position.x, 0) / others.length, z = others.reduce((s, o) => s + o.root.position.z, 0) / others.length;
  if (Math.hypot(x - p.x, z - p.z) > 5) return; ch.faceTo = new THREE.Vector3(x, 0, z); ch.faceUntil = t + 0.5; }
const FLOAT = new Set(['float_rest', 'hover_sit', 'hover_read', 'glide', 'ring_float']);

// 毎フレーム：life-client.js の lifePose から呼ぶ
function pose(ch, t, dt) {
  if (!ch.r || ch.dying) return;
  const T = pt(), id = ch.key, cv = !ch.real && convOf(id), tn = cv && turnOf(cv);
  let g = null, bub = '';
  if (cv) { const others = live(cv).filter(o => o !== ch); face(ch, others, t);
    if (tn) { if (tn.who === id) { g = tn.g === 'laugh_all' ? 'laugh' : tn.g; bub = tn.b; }
      else g = tn.g === 'laugh_all' || tn.g === 'highfive' && tn.to === id ? tn.g : tn.g === 'surprise' && tn.to === id ? 'tilt' : 'nod'; } }
  else if (ch.socGreet && ch.socGreet.until > T) { g = 'wave'; bub = ch.socGreet.text; if (!ch.walking) face(ch, [ch.socGreet.to], t); }
  else if (ch.life && ch.lifeManaged && !ch.real && !ch.walking) {   // 集まり（party）は向き合う。待ち合わせ（meet）で先に着いた担当は待つ動作
    const pty = (ch.life.party || []).filter(i => i !== id).map(i => team[i]).filter(o => vis(o) && !o.walking);
    if (pty.length) face(ch, pty, t);
    if (ch.life.meet && now() < ch.life.meet.at && now() >= (ch.life.arrive_at ?? 0)) g = 'wait';
  }
  const hi = SOC.hinv, hb = !PUB && hi && hi.from === id && !cv ? 'お誘い' : ch.socAns && ch.socAns.until > T ? ch.socAns.text : '';   // 代表への誘い：返答を待つ間と、代表が選んだ後の返事
  if (hi && hi.from === id && !cv && team.human && vis(team.human)) face(ch, [team.human], t);
  const inv = ch.socInv && ch.socInv.until > T && (ch.socInv.from ?? 0) <= T ? ch.socInv.text : '';
  if (hb && !cv) { bub = hb; g = 'talk'; } else if (!bub && inv) { bub = inv; g ??= 'talk'; }   // 代表への誘いと返事は、すれ違いの挨拶より優先
  ch.socW = (ch.socW ?? 0) + ((g ? 1 : 0) - (ch.socW ?? 0)) * Math.min(1, dt * 6); if (g) ch.socG = g;
  gesture(ch, ch.socG, t, ch.socW);
  if (bub) { if (!ch.bubbleText || ch.bubbleText === ch.socBub) { ch.bubbleText = bub; ch.socBub = bub; } }
  else if (ch.socBub) { if (ch.bubbleText === ch.socBub) ch.bubbleText = ''; ch.socBub = null; }
  const an = ch.lifeManaged && ch.life?.anim; if (FLOAT.has(an) && ch.r.body) ch.r.body.position.y += 0.05 * Math.sin(t * 2 + ch.ph);   // 浮遊の体：行動の代わりに体の作りの動作（anim）
  props(ch, t);
}

// ---------- 持ち物（life.py の props。体の寸法に合わせて slot の位置に付ける）----------
// 胴の外接箱（頭と腕を除く、胴の座標）と頭の外接箱から位置を決める。体の大きさが違う研究員でも、胴の表面の外側に付く
const SKIP = new Set(['book', 'racket']);   // 既存の造形（読書の本・卓球のラケット）が出す物は重ねない
const PM = {}, mat = c => PM[c] ??= new THREE.MeshLambertMaterial({ color: c });
function localBox(par, skip) {   // par の座標での、見えているメッシュの外接箱（skip の部品の下は数えない）
  par.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(par.matrixWorld).invert(), b = new THREE.Box3(), tb = new THREE.Box3(), m = new THREE.Matrix4();
  const walk = o => { if (!o.visible || skip.has(o) || o.userData.socProp) return; if (o.isMesh && o.geometry) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); b.union(tb.copy(o.geometry.boundingBox).applyMatrix4(m.multiplyMatrices(inv, o.matrixWorld))); } o.children.forEach(walk); };
  par.children.forEach(walk); return b; }
function dims(ch) {
  if (ch.socDim) return ch.socDim; const r = ch.r; let par = r.body || ch.root, B = localBox(par, new Set([r.head, r.armL, r.armR].filter(Boolean)));
  if (B.isEmpty()) { par = ch.root; B = localBox(par, new Set([r.sh, r.body].filter(Boolean))); }   // 別の担当が作った造形（Copilot・Grok など）は胴の部品が空：模型全体の外接箱を使う
  if (B.isEmpty()) B.set(new THREE.Vector3(-0.25, 0, -0.2), new THREE.Vector3(0.25, 0.6, 0.2));
  const H = r.head && par === r.body ? localBox(r.head, new Set()) : null, h = B.max.y - B.min.y, my = (B.min.y + B.max.y) / 2;
  return ch.socDim = { par, s: Math.max(0.6, Math.min(1.4, h / 0.6)), orbitR: Math.max(B.max.x, B.max.z) + 0.25,
    at: { hand: [0, B.min.y + h * 0.45, B.max.z + 0.08], back: [0, my, B.min.z - 0.07], pocket: [B.max.x * 0.5, B.min.y + h * 0.45, B.max.z + 0.01],
      shoulder: [-B.max.x - 0.05, B.max.y - h * 0.15, 0], neck: [0, B.max.y - 0.03, B.max.z * 0.8], rack: [0, B.max.y + 0.08, B.min.z * 0.5], orbit: [0, my, 0] },
    head: H && !H.isEmpty() ? [0, H.max.y + 0.02, 0] : null };
}
function propMesh(id) {
  const c = new THREE.Color().setHSL((h32(id) % 360) / 360, 0.45, 0.6).getHex(), g = new THREE.Group();
  if (id === 'umbrella') { g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.75), mat(0x555555))); const cn = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.2, 8), mat(0x4a90d9)); cn.position.y = 0.42; g.add(cn); g.userData.dy = 0.2; }
  else if (/cup/.test(id)) g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.1, 10), mat(0xffffff)));
  else if (/bag|backpack/.test(id)) g.add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.12), mat(c)));
  else if (id === 'bottled_drink') { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.22, 8), mat(0x78b7df)); const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.025, 8), mat(0xffffff)); cap.position.y = 0.12; g.add(b, cap); }
  else if (id === 'headphones') g.add(new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.02, 6, 12, Math.PI), mat(0x333333)));
  else if (id === 'sunglasses') g.add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.03), mat(0x222222)));
  else g.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), mat(c)));
  g.userData.socProp = true; return g;
}
// 天候の持ち物（傘）は、研究員が屋外の部屋（テラス・前庭・敷地の外）にいる間だけ見せる。
// life.py の予定は 5 分刻みで、移動中は移動先を居場所とみなすため、屋内を歩く間も傘を持つ記録になる（2026-12-07）。
// 部屋に属さない位置（壁の厚み・戸口・部屋の間の通路）は、建物の外形 [0,0,BW,BD] の中なら屋内とみなす。以前は部屋が無ければ屋外とし、戸口を通る間に屋内で傘を開いていた（2026-12-07）。
// 屋根はある前提で、表示の都合で外しているだけ
const outdoorNow = ch => { const { x, z } = ch.root.position, r = RM[zoneOf(x, z)]; return r ? !!r.outdoor : !(x > 0 && x < BW && z > 0 && z < BD); };
function props(ch, t) {
  const want = ch.lifeManaged && !ch.real && !ch.hidden
    ? (ch.life?.props || []).filter(p => !SKIP.has(p.id) && (p.src !== 'weather' || outdoorNow(ch))) : [];
  const have = ch.socProps ??= new Map(), keys = new Set(want.map(p => p.id + '@' + p.slot));
  for (const [k, m] of have) if (!keys.has(k)) { m.parent?.remove(m); have.delete(k); }
  for (const p of want) { const k = p.id + '@' + p.slot; if (have.has(k)) continue; const d = dims(ch), m = propMesh(p.id);
    const onHead = p.slot === 'head' && d.head, pos = onHead ? d.head : d.at[p.slot] || d.at.hand, par = onHead ? ch.r.head : d.par;
    m.scale.setScalar(d.s); m.position.set(pos[0], pos[1] + (m.userData.dy || 0) * d.s, pos[2]); par.add(m); have.set(k, m); }
  for (const [k, m] of have) { if (k.endsWith('@orbit')) { const R = ch.socDim.orbitR; m.position.x = Math.cos(t * 1.5) * R; m.position.z = Math.sin(t * 1.5) * R; }
    if (k.endsWith('@hand')) m.visible = !ch.r.meal?.visible && !ch.r.doc?.visible; }
}

// ---------- 代表への誘い：代表が選んだ返答（参加・後で・断る）のみを送る ----------
let hEl = null;
function showHumanInvite() {
  const p = SOC.hinv; if (PUB) return;
  if (!p) { if (hEl) { hEl.remove(); hEl = null; } return; }
  if (hEl?.dataset.id === p.id) return; hEl?.remove();
  hEl = Object.assign(document.createElement('div'), { id: 'sinv' }); hEl.dataset.id = p.id;
  Object.assign(hEl.style, { position: 'fixed', left: '10px', bottom: 'calc(var(--sh, 0px) + 64px)', zIndex: 5, maxWidth: '300px', background: '#fffffff5', border: '1px solid #d6dde5', borderRadius: '12px', padding: '8px 10px', fontSize: '12px', boxShadow: '0 4px 14px #1d273322' });
  hEl.innerHTML = `<div style="font-size:10px;color:#5b6878">生活（架空）・${esc(nm(p.from))}からの誘い</div><div style="margin:3px 0 6px"><b>${esc(nm(p.from))}</b>「${esc(p.text)}」</div>`
    + [['join', '参加する'], ['later', '後で'], ['decline', '断る']].map(([c, l]) => `<button type="button" data-c="${c}" style="min-height:36px;margin-right:6px;padding:4px 12px;border:1px solid #cfd8e2;border-radius:10px;background:#fff;font:600 12px inherit;font-family:inherit;cursor:pointer">${l}</button>`).join('');
  hEl.addEventListener('pointerdown', e => e.stopPropagation());
  hEl.onclick = async e => { const c = e.target.closest('button')?.dataset.c; if (!c) return; hEl.querySelectorAll('button').forEach(b => b.disabled = true);
    try { const r = await fetch('/api/social/reply', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: p.id, choice: c }) }), j = await r.json().catch(() => ({}));
      if (r.ok && team[p.from]) team[p.from].socAns = { until: pt() + 4, text: { join: 'やった！', later: 'またあとで', decline: 'また今度' }[c] }; } catch (_) { }   // 吹き出しは短い言葉。返事の全文は記録（human.log の answer）にある
    SOC.hinv = null; showHumanInvite(); };
  document.body.append(hEl);
}

// ---------- 詳細の欄：生活の 4 行・会話を読む欄・交友（ui.js の詳細カードの末尾に足す）----------
const card = document.getElementById('card');
async function loadWho(id, force) {
  const c = SOC.who[id]; if (PUB || !force && c && pt() - c.t < 10) return c?.d;
  SOC.who[id] = { t: pt(), d: c?.d };
  try { const r = await fetch('/api/social?who=' + encodeURIComponent(id), { cache: 'no-store' }); if (r.ok) SOC.who[id].d = await r.json(); } catch (_) { }
  return SOC.who[id].d;
}
const hhmm = t => new Date(t * 1000).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' });
function friendRows(id, d, row) {   // 交友の欄（詳細の欄とプロフィールで共通）。row(見出し, 本文の HTML)
  if (!d?.friends) return '';
  const F = d.friends.filter(f => f.with !== id), N = f => esc(nm(f.with)), list = (fs, x = f => '') => fs.length ? fs.map(f => N(f) + x(f)).join('、') : 'まだいない', out = [];
  out.push(row('仲の良い研究員', list(F.filter(f => ['友達', '仲良し'].includes(f.labels[0])).slice(0, 3))));
  out.push(row('親友', list(F.filter(f => f.labels[0] === '親友'))));
  out.push(row('趣味仲間', list(F.filter(f => f.labels.includes('趣味仲間')), f => '（' + esc(f.hobby.join('・')) + '）')));
  out.push(row('尊敬している相手', list(F.filter(f => f.labels.some(l => l.startsWith('尊敬'))))));
  out.push(row('最近交流した相手', list([...F].sort((a, b) => (b.last || 0) - (a.last || 0)).slice(0, 3), f => f.last ? '（' + hhmm(f.last) + '）' : '')));
  out.push(row('相手に対する印象', F.slice(0, 4).map(f => `${N(f)}：${esc(f.impression)}（${esc(f.labels.join('・'))}）`).join('<br>') || 'まだ無い'));
  out.push(row('今後一緒にやりたいこと', (d.promises || []).filter(p => p.t1 > now()).map(p => `${hhmm(p.t0)} ${p.who.filter(w => w !== id).map(nm).map(esc).join('・')}と${esc(p.label)}（${p.kind === 'later' ? '後で会う約束' : '約束'}）`).join('<br>') || 'まだ無い'));
  return out.join('');
}
function recentRows(id, list, row) {
  return list.length ? row('最近の生活の会話', list.slice(0, 5).map(c => `${hhmm(c.t0)} ${esc(c.topic_label)}：${c.members.filter(m => m !== id).map(nm).map(esc).join('・')}と${c.promise && !c.promise.cancelled ? '（' + esc(c.promise.label) + 'の約束）' : ''}${c.status === 'interrupted' ? '（中断：' + esc(c.reason || '') + '）' : ''}`).join('<br>')) : '';
}
function lifeRows(id, d, row) {   // 段階 3：思い出・贈り物・仲良しグループ（詳細の欄とプロフィールで共通）
  if (!d) return ''; const day = t => new Date(t * 1000).toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' }), g = d.gifts || {}, out = [];
  out.push(row('思い出', (d.memories || []).slice(0, 4).map(m => `${day(m.last)} ${esc(m.text)}`).join('<br>') || 'まだ無い'));
  out.push(row('受け取ったプレゼント', (g.got || []).slice(0, 3).map(x => `${esc(x.name)}（${esc(nm(x.from))}から・${day(x.t)}）`).join('、') || 'まだ無い'));
  if (g.plan?.length) out.push(row('贈る準備中', g.plan.map(x => `${esc(nm(x.to))}に${esc(x.name)}（${x.status === 'buy' ? '買いに行く' : '渡す機会を待つ'}）`).join('、')));
  out.push(row('仲良しグループ', (d.groups || []).map(x => `${esc(x.label)}（${x.members.filter(m => m !== id).map(nm).map(esc).join('・')}）`).join('<br>') || 'まだ無い'));
  return out.join('');
}
function socHtml(ch) {
  const id = ch.key, lf = ch.life, rows = [], row = (k, v) => `<div class="row"><span class="k">${esc(k)}</span> ${v}</div>`;
  if (lf && !PUB && !ch.real) { const room = ROOMS.find(r => r.id === lf.to_room)?.name ?? lf.to_room ?? '不明', act = SOC.acts[lf.activity] || ({ pause: 'ひと休み', hold: '待機', come_in: '出勤', go_home: '退勤', off_site: '館外', at_portal: '端末の前' })[lf.activity] || lf.activity;
    rows.push(`<div class="row k">生活（架空）</div><div class="row"><span class="k">現在地</span> ${esc(room)}　<span class="k">今の行動</span> ${esc(act || '')}</div>`);
    rows.push(`<div class="row"><span class="k">次にやりたいこと</span> ${esc(lf.next_want?.label || 'とくになし')}${lf.plan?.label ? '（' + esc(lf.plan.label) + '）' : ''}</div>`);
    if (lf.favorites?.length) rows.push(`<div class="row"><span class="k">お気に入り</span> ${lf.favorites.slice(0, 2).map(f => esc(SOC.acts[f] || ROOMS.find(r => r.id === f)?.name || f)).join('、')}</div>`);
    if (lf.life_only) rows.push('<div class="row k">未接続（演出として生活中）</div>'); }
  const cv = convOf(id), t = now();
  const line = (x, cur) => `<div class="row"${cur ? ' style="background:#f3f7fb"' : ''}><span style="display:inline-block;width:8px;height:8px;border-radius:4px;margin-right:5px;background:${hex(team[x.who]?.role?.acc ?? 0x888888)}"></span><span class="k">${esc(nm(x.who))}</span> ${cur ? '<b>' + esc(x.text) + '</b>' : esc(x.text)}</div>`;
  if (cv) { const tn = turnOf(cv, t); rows.push(`<div class="row"><span class="tag">生活（架空）</span><span class="k">会話中：${esc(cv.topic_label)}（${cv.members.map(nm).map(esc).join('・')}）</span></div>`);
    rows.push(...cv.turns.filter(x => x.ts <= t).map(x => line(x, x === tn))); }
  if (id !== 'human') { const d = SOC.who[id]?.d; loadWho(id);
    const rec = d?.recent || SOC.recent.filter(c => c.members.includes(id));
    if (d || rec.length) rows.push('<div class="row k">交友（生活・架空。規則で作った会話から。研究の協働・評価とは別）</div>' + friendRows(id, d, row) + lifeRows(id, d, row) + recentRows(id, rec, row)); }
  return rows.join('');
}
function renderSoc() {
  const ch = lab.focus?.ch; if (PUB || !card.classList.contains('on') || !ch || ch.sub || !ch.key) return;
  let el = card.querySelector('.soc'); if (!el) { el = document.createElement('div'); el.className = 'soc'; card.append(el); }
  const h = socHtml(ch); if (el.dataset.h !== h) { el.dataset.h = h; el.innerHTML = h; }
}
if (!PUB) { new MutationObserver(() => { if (!card.querySelector('.soc')) renderSoc(); }).observe(card, { childList: true }); setInterval(renderSoc, 1000); }

// プロフィール（lab/profile.js）の「交友」の節。profile.js が import して呼ぶ
async function profileHtml(id) {
  if (PUB || id === 'human' || id === 'dot' && !team.dot) return '';
  const d = await loadWho(id, true); if (!d) return '';
  const row = (k, v) => `<dt>${esc(k)}</dt><dd>${v}</dd>`;
  return `<dl class="pf-dl">${friendRows(id, d, row)}${lifeRows(id, d, row)}${recentRows(id, d.recent || [], row)}</dl><p class="pf-note">※ 生活の会話は規則で作った架空の会話であり、本人の AI の発言ではない。研究の協働・評価・権限とは関係しない。</p>`;
}

export { SOC, pose, convOf, turnOf, socHtml, profileHtml, dims };
