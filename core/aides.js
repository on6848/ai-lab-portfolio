// lab/core/aides.js：秘書（Duet・Muse・白い dots）と相談役（普通のチャットの Claude）が、作業の区分（duet_activity.py の TOPICS）ごとに違う道具と動きで演じる（2026-12-27）。
// 値は /api/agents の permanent[id]。作業中は topic、作業を終えた直後は did（区分と、終えたのを見つけた時刻）を使う。1 件の作業は 1 分前後で終わるため、終えた後も SHOW 秒は演じる。
import * as THREE from 'three';
import { lab } from './state.js';
import { S } from './scene.js';
import { RM } from './config.js';
import { TOOL, fuse, sub, bx, cy, sp } from './steps.js';
const { sin, cos, abs, min, max, PI, floor } = Math, CALM = matchMedia('(prefers-reduced-motion: reduce)').matches, SHOW = 45, IDS = ['duet', 'claudeai', 'muse', 'dot'];
const WH = 0xfbfaf5, INK = 0x2a3340, GOLD = 0xe3b23c, RED = 0xe5484d, BLUE = 0x5b8def;
const arc = (m, u, x0, z0) => { m.position.set(x0 * (1 - u), 0.55 + sin(u * PI) * 0.55 + (1 - u) * 0.5, z0 * (1 - u)); m.rotation.set(0.2, u * PI * 2, sin(u * 9) * 0.3); m.scale.setScalar(max(0.01, min(1, (1 - u) * 5, u * 8))); };
const PROP = {
  研究(g) { fuse(g, [bx(0.7, 0.06, 0.44), 0xb98a55, 0, 0.3, 0], [bx(0.06, 0.28, 0.06), INK, -0.28, 0.14, 0], [bx(0.06, 0.28, 0.06), INK, 0.28, 0.14, 0], [cy(0.055, 0.055, 0.2), 0xdff3fb, -0.12, 0.78, 0], [cy(0.055, 0.21, 0.32, 14), 0x8e6bd8, -0.12, 0.5, 0], [cy(0.08, 0.08, 0.03), WH, -0.12, 0.88, 0], [cy(0.05, 0.05, 0.3), 0x6cd0a0, 0.2, 0.48, 0.03], [cy(0.06, 0.06, 0.02), WH, 0.2, 0.64, 0.03]);   // 三角フラスコと試験管：泡が立ち上る
    const B = [0, 1, 2, 3, 4].map(i => fuse(g, [sp(0.05 + (i % 3) * 0.015, 8), [0xb79bf0, 0xf2a7d0, 0x8fe0c0][i % 3]])); return t => B.forEach((b, i) => { const u = (t * 0.45 + i / 5) % 1; b.position.set(-0.12 + 0.1 * sin(u * 8 + i * 2), 0.88 + u * 0.55, 0.05 * cos(i * 3)); b.scale.setScalar(max(0.01, sin(u * PI))); }); },
  就活(g) { fuse(g, [bx(0.78, 0.2, 0.46), 0x6b4a32, 0, 0.3, 0], [bx(0.7, 0.02, 0.38), 0xd9b98a, 0, 0.41, 0], [bx(0.1, 0.06, 0.02), GOLD, 0, 0.36, 0.24]); const lid = sub(g, 0, 0.41, -0.22); fuse(lid, [bx(0.78, 0.08, 0.46), 0x7d5a3e, 0, 0.04, 0.23], [bx(0.24, 0.03, 0.05), 0x4a3222, 0, 0.1, 0.36]); lid.rotation.x = -1.75;   // 書類かばん：履歴書が出てきて、判が押される
    const cv = fuse(g, [bx(0.42, 0.56, 0.02), WH], [bx(0.12, 0.15, 0.025), BLUE, 0.11, 0.17, 0.002], [bx(0.05, 0.05, 0.03), 0xffe0c0, 0.11, 0.19, 0.004], ...[0.2, 0.13].map(y => [bx(0.16, 0.022, 0.025), INK, -0.08, y, 0.002]), ...[0.02, -0.05, -0.12, -0.19].map((y, i) => [bx(0.32 - i * 0.04, 0.018, 0.025), 0x9aa6b6, -0.02 * i, y, 0.002])), st = fuse(g, [cy(0.045, 0.045, 0.2), RED, 0, 0.1, 0, PI / 2]), mk = fuse(cv, [cy(0.05, 0.05, 0.01, 14), RED, 0.12, -0.19, 0.016, PI / 2]);
    return t => { const u = (t * 0.32) % 1, up = min(1, u / 0.25), hit = max(0, 1 - abs(u - 0.6) / 0.12), y = 0.42 + 0.42 * up * up * (3 - 2 * up); cv.position.set(0, y, 0.02); cv.rotation.x = -0.12; cv.scale.setScalar(u > 0.94 ? max(0.01, (1 - u) / 0.06) : 1); st.position.set(0.12, y - 0.19, 0.3 - 0.26 * hit); st.visible = u > 0.4 && u < 0.8; mk.visible = u > 0.6; }; },
  メール確認(g) { fuse(g, [bx(0.72, 0.46, 0.05), 0xf4e6c8, 0, 0.6, 0], [bx(0.5, 0.025, 0.06), 0xd8c08e, -0.17, 0.52, 0.005, 0, 0, 0.6], [bx(0.5, 0.025, 0.06), 0xd8c08e, 0.17, 0.52, 0.005, 0, 0, -0.6], [bx(0.05, 0.36, 0.05), INK, 0, 0.19, 0], [bx(0.4, 0.04, 0.26), INK, 0, 0.02, 0]);   // 大きな封筒：便箋が出入りし、小さな封筒が次々に届く
    const L = fuse(g, [bx(0.56, 0.4, 0.015), WH], ...[0.12, 0.05, -0.02].map((y, i) => [bx(0.42 - i * 0.08, 0.02, 0.02), BLUE, -0.03 * i, y, 0]), [sp(0.04, 8), RED, 0.2, 0.13, 0.01]), F = sub(g, 0, 0.83, 0); fuse(F, [new THREE.CylinderGeometry(0.42, 0.42, 0.03, 3).rotateX(PI / 2).rotateZ(PI).scale(0.99, 0.42, 1).translate(0, -0.088, 0), 0xe6cf9c]);
    const E = [0, 1, 2].map(i => fuse(g, [bx(0.24, 0.16, 0.03), [WH, 0xffd9e6, 0xd8ecff][i]], [bx(0.13, 0.015, 0.035), 0x9aa6b6, -0.045, 0.02, 0.002, 0, 0, -0.6], [bx(0.13, 0.015, 0.035), 0x9aa6b6, 0.045, 0.02, 0.002, 0, 0, 0.6], [sp(0.025, 6), RED, 0, -0.02, 0.016]));
    return t => { const o = 0.5 + 0.5 * sin(t * 1.5); L.position.set(0, 0.62 + 0.36 * o, -0.03); F.rotation.x = -PI * min(1, o * 1.6) * 0.92; E.forEach((e, i) => arc(e, (t * 0.35 + i / 3) % 1, [-0.95, 0.95, 0.5][i], [0.2, 0.1, 0.5][i])); }; },
  予定確認(g) { const cell = (i, c, z = 0.03) => [bx(0.095, 0.075, 0.015), c, -0.24 + (i % 5) * 0.12, 0.7 - floor(i / 5) * 0.105, z]; fuse(g, [bx(0.74, 0.62, 0.04), WH, 0, 0.6, 0], [bx(0.74, 0.14, 0.05), RED, 0, 0.86, 0], [bx(0.05, 0.3, 0.05), INK, 0, 0.15, -0.03], [bx(0.42, 0.04, 0.28), INK, 0, 0.02, 0], ...[-0.2, 0.2].map(x => [cy(0.02, 0.02, 0.14), INK, x, 0.94, 0]), ...[...Array(15).keys()].map(i => cell(i, i % 5 === 4 ? 0xffc9c9 : 0xdfe6ee)));   // 卓上の暦：日付の印が進み、ページがめくれる
    const M = fuse(g, [bx(0.11, 0.09, 0.03), GOLD]), D = [2, 6, 13].map(i => fuse(g, [sp(0.028, 8), BLUE, -0.24 + (i % 5) * 0.12, 0.7 - floor(i / 5) * 0.105, 0.05])), pg = sub(g, 0, 0.8, 0.035); fuse(pg, [bx(0.72, 0.46, 0.008), 0xfffdf6, 0, -0.23, 0], [bx(0.5, 0.03, 0.012), 0xc9d2dc, 0, -0.12, 0], [bx(0.4, 0.03, 0.012), 0xc9d2dc, -0.05, -0.22, 0]);
    return t => { const u = (t * 0.2) % 1, i = min(14, floor(u * 18)); M.position.set(-0.24 + (i % 5) * 0.12, 0.7 - floor(i / 5) * 0.105, 0.04); D.forEach((d, k) => d.scale.setScalar(i === [2, 6, 13][k] ? 1.7 + 0.4 * sin(t * 12) : 1)); pg.visible = u > 0.84; pg.rotation.x = -PI * 0.95 * max(0, 1 - (u - 0.84) / 0.13); }; },
  情報収集(g) { const w = TOOL.web(g), l = sub(g); fuse(l, [new THREE.TorusGeometry(0.17, 0.03, 8, 18), INK], [new THREE.CylinderGeometry(0.15, 0.15, 0.015, 18).rotateX(PI / 2), 0xcdeffb], [cy(0.03, 0.035, 0.26), 0xb98a55, 0.2, -0.2, 0, 0, 0, 0.785]); const N = [0, 1, 2].map(i => fuse(g, [bx(0.2, 0.26, 0.02), WH], [bx(0.14, 0.07, 0.025), [BLUE, GOLD, 0x6cd0a0][i], 0, 0.06, 0], [bx(0.14, 0.018, 0.025), 0x9aa6b6, 0, -0.02, 0], [bx(0.1, 0.018, 0.025), 0x9aa6b6, -0.02, -0.07, 0]));   // 地球儀と虫眼鏡：記事のカードが浮かび上がる
    return t => { w(t); l.position.set(0.24 * sin(t * 1.3), 0.6 + 0.14 * sin(t * 2.1), 0.42); N.forEach((n, i) => { const u = (t * 0.28 + i / 3) % 1, a = -0.9 + i * 0.9; n.position.set(sin(a) * (0.35 + u * 0.35), 0.6 + u * 0.65, 0.05); n.rotation.y = a * 0.3; n.scale.setScalar(max(0.01, min(1, u * 5, (1 - u) * 5))); }); }; },
  電話(g, far) {   // 受付から各部署への電話：受話器が揺れ、音の輪が広がる。far は、かけた先の部屋で鳴る電話
    fuse(g, [bx(0.5, 0.12, 0.38), 0x2f4a7a, 0, 0.06, 0], [bx(0.3, 0.03, 0.22), WH, 0, 0.13, 0.04], ...[...Array(9).keys()].map(i => [bx(0.05, 0.03, 0.04), 0x9aa6b6, -0.08 + (i % 3) * 0.08, 0.15, -0.03 + floor(i / 3) * 0.065]));
    const h = sub(g, 0, 0.34, 0); fuse(h, [bx(0.44, 0.08, 0.1), 0x5ea8ef, 0, 0.05, 0], [bx(0.13, 0.13, 0.14), 0x5ea8ef, -0.18, -0.02, 0], [bx(0.13, 0.13, 0.14), 0x5ea8ef, 0.18, -0.02, 0]); const W = [0, 1, 2].map(() => fuse(g, [new THREE.TorusGeometry(0.3, 0.018, 6, 24), GOLD]));
    return t => { const ring = far ? 1 : max(0, sin(t * 2.2)); h.rotation.z = 0.16 * sin(t * 34) * ring; h.position.y = 0.34 + 0.03 * ring; W.forEach((w, i) => { const u = (t * 0.9 + i / 3) % 1; w.position.set(0, 0.36, 0); w.scale.setScalar(0.5 + u * 1.3); w.visible = u < 0.85; }); }; },
  なし(g) { return TOOL.command(g, true); } };   // 区分の無い作業：パソコン
// 両手の動き：[左腕 x, z, 右腕 x, z, 頭 x, y, 体の高さ, 体の傾き]
const HAND = {
  研究: t => [-1.2, 0.1, -1.5 + 0.12 * sin(t * 6), -0.25 + 0.2 * sin(t * 6), 0.12, 0.12 * sin(t * 1.4), 0, 0.03 * sin(t * 3)],                                             // フラスコを振る
  就活: t => { const u = (t * 0.32) % 1, h = max(0, 1 - abs(u - 0.6) / 0.12); return [-1.15, 0.2, -1.0 - 0.6 * h, -0.1, u > 0.85 ? 0.5 : 0.08, 0, 0, 0]; },                     // 判を押し、最後にお辞儀する
  メール確認: t => [-1.3 + 0.35 * sin(t * 1.5), 0.3, -1.3 + 0.35 * sin(t * 1.5), -0.3, 0.12, 0.3 * sin(t * 2.2), 0, 0],                                                       // 便箋を引き出して目で追う
  予定確認: t => { const i = floor(((t * 0.2) % 1) * 18); return [-0.4, 0.2, -1.45 + 0.06 * (floor(i / 5) % 3), -0.45 + 0.13 * (i % 5), 0.1, -0.2 + 0.1 * (i % 5), 0, 0]; },   // 日付を 1 つずつ指す
  情報収集: t => [-0.7, 0.35, -1.5 + 0.15 * sin(t * 2.1), -0.25 + 0.3 * sin(t * 1.3), 0.05, 0.3 * sin(t * 1.3), 0, 0.05 * sin(t * 1.3)],                                        // 虫眼鏡を動かして調べる
  なし: t => [-1.25 + 0.25 * sin(t * 11), 0.1, -1.25 + 0.25 * sin(t * 11 + 2), -0.1, 0.12, 0, 0, 0] };
export const DOTPOSE = { 研究: 'type', 就活: 'tidy', メール確認: 'happy', 予定確認: 'phone', 情報収集: 'wave', なし: 'type' };   // dots は手が無いので、雲の体の動きで表す
lab.dotTopic = () => { const p = topicNow('dot'); return p && DOTPOSE[p]; };
const AT = { duet: [0, 0.02, 0.98, 1.2], claudeai: [0, 0.02, 0.98, 1.2], muse: [0, 0.02, 0.92, 1.1], dot: [0.74, 0.62, 0.12, 0.95], dotsec: [-0.78, 0.55, 0.15, 1] };   // 道具の位置（体から見た x, y, z）と大きさ。dots の 2 人は、自分の横の空中に浮かべる
const CALL = { rooms: ['lead', 'rev', 'dev', 'lit', 'ana', 'qa', 'vlm'], n: 0 };   // 受付の電話の相手の部署。演出であり、実際の連絡ではない
const now = {}, seen = {}, st = {};
export function applyTopics(perm, t = Date.now() / 1000) { const T = Date.now();
  for (const k of IDS) { const v = perm?.[k], d = v?.did; if (d && typeof d.at === 'number' && d.at !== seen[k]) { seen[k] = d.at; if (t - d.at < SHOW) now[k] = { p: PROP[d.topic] ? d.topic : 'なし', until: T + SHOW * 1000 }; }
    if (v?.state === 'working') now[k] = { p: PROP[v.topic] ? v.topic : 'なし', until: T + 15000 }; if (!perm) delete now[k]; } }
export { PROP, HAND, AT };   // キャラクター紹介（tools/export_cast.mjs）も同じ道具と動きを使う
export const topicNow = k => now[k] && now[k].until > Date.now() ? now[k].p : null;
lab.topicPose = (ch, t, dt) => {
  const k = ch.key; if (!AT[k]) return; const dot = k === 'dot' || k === 'dotsec', p = k === 'dot' ? lab.deskAct : topicNow(k === 'dotsec' ? 'dot' : k), s = st[k] ??= { props: {}, w: 0, J: null }, r = ch.r, on = !!p && ch.workRoom !== 'meet' && ch.workRoom !== 'call' && !ch.walking && !ch.hidden && !ch.lie && !((ch.cheerUntil || 0) > Date.now()) && !r.doc?.visible;
  if (p && p !== s.p) { s.p = p; s.t0 = t; } if (!s.p) return; if (!on) { s.w = max(0, s.w - dt * 4); if (s.h) s.h.visible = s.w > 0; s.J = null; if (k === 'dot' && CALL.g) { CALL.g.visible = false; CALL.on = false; } if (!s.w) { s.t0 = t; return; } } else s.w = min(1, s.w + dt * 3);
  s.h ??= sub(ch.root); s.h.visible = true; const A = AT[k], P = s.props[s.p] ??= (() => { const g = sub(s.h); return { g, upd: PROP[s.p](g) }; })(); for (const q in s.props) s.props[q].g.visible = q === s.p;
  const slow = k === 'muse' ? 0.75 : 1, tt = CALM ? 1.3 : (t - s.t0) * slow; s.h.position.set(A[0], A[1] + (dot ? 0.06 * sin(t * 1.8) : 0), A[2]); s.h.scale.setScalar(max(0.01, A[3] * s.w * (1 + 0.2 * sin(s.w * PI)))); P.upd(tt);
  if (k === 'dot') { const c = on && s.p === '電話'; if (c && !CALL.on) { const m = RM[CALL.rooms[CALL.n++ % CALL.rooms.length]]; CALL.g ??= (() => { const g = sub(S); CALL.upd = PROP.電話(g, true); g.scale.setScalar(1.3); return g; })(); CALL.g.position.set(m.x + m.w / 2, m.floor_h + 1.5, m.z + m.d / 2); } CALL.on = c; lab.callAt = c ? CALL.g.position : null; if (CALL.g) { CALL.g.visible = c; if (c) CALL.upd(tt); } }   // かけた先の部屋で電話が鳴る
  if (!on || dot || !r.armL) return; const w = HAND[s.p](tt), sit = ch.mode === 'sit'; if (k === 'muse') { w[6] = 0.05 * abs(sin(t * 3)); w[7] += 0.05 * sin(t * 1.5); }   // Muse：ゆっくり、弾みながら
  const R = [[r.armL.rotation, 'x'], [r.armL.rotation, 'z'], [r.armR.rotation, 'x'], [r.armR.rotation, 'z'], [r.head.rotation, 'x'], [r.head.rotation, 'y'], [r.body.position, 'y'], [r.body.rotation, 'z']], q = min(1, dt * 12);
  s.J ??= R.map(([o, a]) => o[a]); R.forEach(([o, a], i) => { s.J[i] += (w[i] - s.J[i]) * q; if (!(sit && i === 6)) o[a] = s.J[i]; }); if (r.ptr) r.ptr.visible = false;
  if (!sit) { const c = ch.root.position; ch.faceTo = { x: c.x + 1, z: c.z + 1 }; ch.faceUntil = t + 0.5; } };   // カメラのほうを向く
