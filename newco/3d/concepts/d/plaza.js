// D 案：中央の掘り下げた円形広場・情報コア（浮かぶ球と回る輪）・半リングの空中回廊と東西の枝（非公開）
// 担当：plaza。範囲は広場の中心から半径 38 m 以内（交流棟を除く）と、半リングの西の枝（駅まで）・東の枝（北東の運河の西岸まで）
// 角度 a は x 軸から z 軸へ測る（site.js の arcPt と同じ。負＝北、+π/2＝南の湖の側）
// 研究員の場所（K.spot）と道（K.path）を形と一緒に登録する。静的な人形（K.person）は登録した席にだけ置く
import * as THREE from 'three';
import { M, rng } from './kit.js';
import * as S from './site.js';
import { MAT, WATER as WC, K as KL, ZONE_LIGHT } from './palette.js';

const { Q, TAU, PLAZA, CORE, SKYRING } = S;
const PI = Math.PI;
const P = (r, a) => [PLAZA.x + r * Math.cos(a), PLAZA.z + r * Math.sin(a)];
const face = (dx, dz) => Math.atan2(dx, dz);                    // (dx,dz) の向きを向く ry（= 体の正面の向き rot）
const look = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);      // (x,z) から (tx,tz) を向く rot

// 段：外の半径 22 から 2 m ずつ 6 段、底まで 7 回に分けて 6.4 m 下がる
const STEP = (Q - PLAZA.floorY) / 7;
const yT = i => (i < 6 ? Q - STEP * (i + 1) : PLAZA.floorY);   // 段 i の上面（i = 6 は底）
const surf = r => (r >= 22 ? Q : r < 10 ? PLAZA.floorY : yT(Math.floor((22 - r) / 2)));
// 南の開口（湖の側）：階段 2 本と中央の段々の滝。段の座席はそれ以外の 300°
const SA0 = PI / 2 - 0.5, SA1 = PI / 2 + 0.5, CW = 0.14;
const TA0 = SA1, TA1 = SA0 + TAU;
const AISLES = [PI, 3.6, TAU];                                  // 段を下りる通路（西・北西・東）。北は螺旋の斜路の下の低い所を避ける

export function build(K) {
  const { G, R, GC, L } = K, cx = PLAZA.x, cz = PLAZA.z, yF = PLAZA.floorY, night = K.night, rnd = rng(23);
  const arc = (r0, r1, a0, a1, n) => S.arcPoly(cx, cz, r0, r1, a0, a1, n || Math.max(2, Math.ceil((a1 - a0) * 12)));
  const circ = (x, z, r, n = 32) => S.ellipse(x, z, r, r, n);
  const dim = (c, k) => new THREE.Color(c).multiplyScalar(k);
  const dot = (x, y, z, s, col) => K.flat(L, [[x - s, z - s], [x + s, z - s], [x + s, z + s], [x - s, z + s]], [], y, col);
  const wall = (B, r, y0, y1, a0, a1, col) => B.add(new THREE.CylinderGeometry(r, r, y1 - y0, Math.max(3, Math.ceil((a1 - a0) * 14)), 1, true, PI / 2 - a1, a1 - a0), col, M(cx, (y0 + y1) / 2, cz));
  // 角の範囲 [a0,a1] から gaps の角の前後 g を除いた区間
  const split = (a0, a1, gaps, g) => { const o = []; let s = a0; for (const c of gaps.filter(c => c > a0 && c < a1).sort((p, q) => p - q)) { o.push([s, c - g]); s = c + g; } o.push([s, a1]); return o; };
  // 席と場所の登録。show 人だけ確認用の人形を席に置く（座る人の y は床の高さ）
  const seat = (x, y, z, rot, pose = 'stand') => ({ x, y, z, rot, pose });
  const spot = (kind, seats, o, show = seats.length) => { K.spot(kind, seats, o); seats.slice(0, show).forEach(s => K.person(s.x, s.y, s.z, { pose: s.pose === 'sit' ? 'sit' : 'stand', ry: s.rot, talk: kind === 'stand' })); };
  // 立ち話の輪：中心 (gx,gz) のまわりに n 人、互いの距離 0.95〜1.1 m
  const ring = (gx, y, gz, n, a0 = 0) => Array.from({ length: n }, (_, k) => { const b = a0 + k / n * TAU, x = gx + 0.55 * Math.cos(b), z = gz + 0.55 * Math.sin(b); return seat(x, y, z, look(x, z, gx, gz)); });
  const pt = (r, a, y) => { const [x, z] = P(r, a); return [x, y, z]; };
  const arcPts = (r, a0, a1, y, n) => Array.from({ length: n + 1 }, (_, i) => { const [x, z] = P(r, a0 + (a1 - a0) * i / n); return [x, y, z]; });

  // ================= 掘り下げた円形広場：同心の段（客席）
  for (let i = 0; i < 6; i++) {
    const r0 = 20 - 2 * i, r1 = 22 - 2 * i, y = yT(i);
    K.slab(G, arc(r0, r1, TA0, TA1, 40), [], -8, y, MAT.white);
    if (i === 1 || i === 3) K.flat(G, arc(r0 + 0.15, r1 - 0.75, TA0, TA1, 40), [], y + 0.03, MAT.lawn);   // 芝の段（寝転べる客席）
    K.slab(G, arc(r1 - 0.7, r1, TA0, TA1, 40), [], y, y + 0.42, i % 2 ? MAT.stone : MAT.plank);          // 段の奥の腰掛け（木と石を交互）
  }
  // 段鼻の足元灯：通路と客席の塊の近くは短く明るく密に、それ以外は長さと間隔をばらし暗くする（規則的な点の列にしない）
  const BLOCKS = [3.3, 3.76, 6.1];                            // 客席の塊の中心の角
  if (night) for (let i = 0; i < 6; i++) {
    const r0 = 20 - 2 * i, y = yT(i);
    for (let a = TA0 + 0.05 + rnd() * 0.25; a < TA1 - 0.12;) {
      const busy = AISLES.some(c => Math.abs(a - c) < 0.2) || (i < 4 && BLOCKS.some(c => Math.abs(a - c) < 0.18));
      const len = busy ? 0.04 + rnd() * 0.07 : 0.1 + rnd() * 0.28, k = busy ? 0.75 + rnd() * 0.25 : 0.25 + rnd() * 0.4;
      K.flat(L, arc(r0, r0 + 0.14, a, Math.min(a + len, TA1 - 0.08), 2), [], y + 0.03, dim(ZONE_LIGHT.footlight, k));
      a += len + (busy ? 0.05 + rnd() * 0.08 : 0.3 + rnd() * 0.8);
    }
  }
  // 通路の中間の段（1 段 0.91 m を 2 つに割る）。夜は通路の足元に大きさの違う光のたまり
  for (const a of AISLES) for (let i = 0; i <= 6; i++) {
    const dr = i === 6 ? 0.4 : 0.9, rO = 22 - 2 * i, [x, z] = P(rO - dr / 2, a);   // 底の 1 段は壁際へ寄せて浅くする（底の歩道の幅を残す）
    K.box(G, x, z, dr, 1.6, yT(i) - 0.1, yT(i) + STEP / 2, -a, MAT.stone);
    if (night && i % 2 === (a === PI ? 0 : 1)) K.pool(x, yT(i), z, 1.2 + rnd() * 1.4, ZONE_LIGHT.footlight, 0.22 + rnd() * 0.25);
  }
  // 南の大階段（2 本）と段々の滝：半径 22 から 10 へ 0.8 m ごとに 0.4 m 下がる。段鼻の灯は不規則に間引く
  for (let j = 0; j < 15; j++) {
    const r1 = 22 - 0.8 * j, r0 = r1 - 0.8, y = Q - 0.4 * (j + 1);
    for (const [a0, a1] of [[SA0, PI / 2 - CW], [PI / 2 + CW, SA1]]) K.slab(G, arc(r0, r1, a0, a1, 3), [], -8, y, MAT.stone);
    if (night) for (const a of [SA0 + 0.04, SA1 - 0.08]) if (rnd() < 0.45) K.flat(L, arc(r0, r0 + 0.12, a, a + 0.03 + rnd() * 0.05, 1), [], y + 0.03, dim(ZONE_LIGHT.footlight, 0.4 + rnd() * 0.6));
  }
  for (let i = 0; i < 6; i++) {
    const r0 = 20 - 2 * i, r1 = 22 - 2 * i, y = yT(i);
    K.slab(G, arc(r0, r1, PI / 2 - CW, PI / 2 + CW, 2), [], -8, y - 0.2, MAT.concrete);
    K.flat(G, arc(r0 - 0.05, r1 - 0.1, PI / 2 - CW + 0.02, PI / 2 + CW - 0.02, 2), [], y - 0.12, i % 2 ? WC.shallow : WC.surfDay);
    if (night && i % 2 === 0) { const [x, z] = P(r0 + 0.3, PI / 2); K.pool(x, y - 0.1, z, 1.2 + i * 0.25, ZONE_LIGHT.core, 0.25 + i * 0.04); }
  }
  // 広場の縁：腰掛けの高さの石の縁（通路と南の開口で切る）、縁の外の石畳の輪
  for (const [a0, a1] of split(TA0, TA1, AISLES, 0.04)) K.slab(G, arc(22, 22.7, a0, a1), [], Q - 0.2, Q + 0.45, MAT.stone);
  K.flat(G, circ(cx, cz, 27, 48), [circ(cx, cz, 22, 48)], Q + 0.02, MAT.paving);
  K.flat(G, circ(cx, cz, 26.6, 48), [circ(cx, cz, 26.2, 48)], Q + 0.03, MAT.pavingDark);
  if (K.fine) {
    for (const [a0, a1] of split(TA0, TA1, AISLES, 0.05)) { const pts = []; for (let a = a0; a <= a1 + 1e-6; a += (a1 - a0) / Math.ceil((a1 - a0) * 8)) { const [x, z] = P(22.35, a); pts.push([x, Q + 0.45, z]); } K.rail(G, pts, MAT.metal, 0.6); }
    // 縁の足元の光のたまり：間隔 0.25〜0.7 rad でばらし、大きさと強さも変える（足元灯の柱は縁の歩道の幅を狭めるので置かない）
    for (let a = TA0 + 0.2; a < TA1; a += 0.25 + rnd() * 0.45) { const [x, z] = P(22.9, a); if (night) K.pool(x, Q, z, 1.0 + rnd() * 1.2, ZONE_LIGHT.footlight, 0.12 + rnd() * 0.16); }
  }

  // ================= 底：石畳、水盤と噴水、南の舞台、西のカフェのカウンター
  K.slab(G, circ(cx, cz, 10.05, 40), [], -8, yF, MAT.paving);
  K.flat(G, circ(cx, cz, 9, 40), [circ(cx, cz, 8.6, 40)], yF + 0.01, MAT.pavingDark);
  // メイン広場の視認性改善：白い一面の床にならないよう、中心を囲む落ち着いた舗装帯を追加。
  K.flat(G, circ(cx, cz, 7.65, 40), [circ(cx, cz, 7.25, 40)], yF + 0.025, MAT.stone);
  const BX = (x, y, z, w, h, d, ry, col) => K.box(G, x, z, w, d, y, y + h, ry, col);   // (x, 下端の高さ, z, 幅, 高さ, 奥行き)。K.box の引数の順（x, z, w, d, y0, y1）を取り違えて広場が描けなかった（2026-12-08 の監査で直した）
  for (const a of [0.35, 1.92, 3.49, 5.06]) {
    const [x, z] = P(7.95, a);
    BX(x, yF + 0.04, z, 1.45, 0.12, 0.42, a + PI / 2, MAT.wood);
    BX(x, yF + 0.46, z, 1.15, 0.08, 0.38, a + PI / 2, MAT.plank);
    for (const s of [-0.48, 0.48]) BX(x + Math.cos(a) * s, yF + 0.05, z + Math.sin(a) * s, 0.07, 0.42, 0.07, a + PI / 2, MAT.metalDark);
  }
  // ベンチの近くに小さな植栽を置き、中央の滞在エリアを「通過するだけ」にしない。
  for (const a of [0.78, 2.35, 3.92, 5.49]) {
    const [x, z] = P(8.75, a);
    K.cyl(G, x, z, 0.36, 0.3, yF + 0.03, yF + 0.42, 12, MAT.woodDark);
    K.cyl(G, x, z, 0.5, 0.2, yF + 0.42, yF + 1.05, 8, MAT.lawn2);   // 低木（K.ball は無いため円錐台で描く）
  }
  K.slab(G, circ(cx, cz, 5, 32), [circ(cx, cz, 4.5, 32)], yF, yF + 0.45, MAT.stone);
  K.flat(G, circ(cx, cz, 4.5, 32), [], yF + 0.3, WC.surfDay);
  K.cyl(GC, cx, cz, 0.35, 0.12, yF + 0.3, yF + 4.2, 8, MAT.glassPale);                       // 中央の噴き上げ
  K.cyl(GC, cx, cz, 1.4, 0.4, yF + 0.3, yF + 1.0, 12, MAT.glassPale);                        // 噴水の裾の水の膜
  if (K.fine) for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, [x0, z0] = [cx + 3.6 * Math.cos(a), cz + 3.6 * Math.sin(a)], [x1, z1] = [cx + 2.2 * Math.cos(a), cz + 2.2 * Math.sin(a)]; K.seg(GC, [x0, yF + 0.4, z0], [(x0 + x1) / 2, yF + 1.6, (z0 + z1) / 2], 0.12, 0.12, MAT.glassPale); K.seg(GC, [(x0 + x1) / 2, yF + 1.6, (z0 + z1) / 2], [x1, yF + 0.4, z1], 0.12, 0.12, MAT.glassPale); }
  // 演奏会の舞台・常設のグランドピアノ・告知ポスター・メイン研究員とコントラバス・客席は、本館 1 階の研究の谷（interior/1f-atrium.js の 5）へ移した（代表の依頼 2026-12-08「メイン広場じゃなくて社内に移して」。M66）
  // カフェ：底の西のカウンター（白い曲面の腰壁と木の天板）、上に白い庇。カウンターはコーヒーの出どころ（cup の source）
  const CA0 = 2.35, CA1 = 2.95;
  K.slab(G, arc(7.3, 8.0, CA0, CA1, 6), [], yF, yF + 1.0, MAT.white);
  K.slab(G, arc(7.2, 8.1, CA0, CA1, 6), [], yF + 1.0, yF + 1.08, MAT.plank);
  K.slab(G, arc(9.0, 9.9, CA0 - 0.05, CA1 + 0.05, 6), [], yF, yF + 2.2, MAT.wood);          // 背の棚（段の蹴上げに沿う）
  K.slab(G, arc(6.6, 9.95, CA0 - 0.08, CA1 + 0.08, 6), [], yF + 2.75, yF + 2.95, MAT.white);
  for (const a of [CA0 - 0.04, CA1 + 0.04]) { const [x, z] = P(9.7, a); K.cyl(G, x, z, 0.07, 0.07, yF, yF + 2.75, 5, MAT.metal); }   // 庇の柱は背の棚の側（前の歩道を空ける）
  if (night) { K.flat(L, arc(7.0, 9.6, CA0, CA1, 6), [], yF + 2.73, ZONE_LIGHT.cafe); const [x, z] = P(7.5, (CA0 + CA1) / 2); K.pool(x, yF, z, 5, ZONE_LIGHT.cafe, 0.5); }
  spot('shop', [2.52, 2.78].map(a => { const [x, z] = P(6.45, a); return seat(x, yF, z, face(Math.cos(a), Math.sin(a))); }), { id: 'plaza-cafe-counter', gaze: pt(7.6, 2.65, yF + 1.1) }, 0);
  { const [x, z] = P(8.55, 2.65); spot('work', [seat(x, yF, z, face(-Math.cos(2.65), -Math.sin(2.65)))], { id: 'plaza-cafe-barista' }); }
  // 晴天時のメイン研究員の定位置。生活シミュレーションが weather=clear のとき優先する屋外テラス席。コントラバスは本館の研究の谷の舞台に置くため、この席では持たない（M66）
  { const [x, z] = P(7.15, 3.18); spot('solo', [seat(x, yF, z, look(x, z, cx, cz))], { id: 'plaza-main-researcher-sunny-terrace', weather: ['clear'], preferredFor: 'main-researcher' }, 0); }
  // カフェの前：向かい合うテーブル（パラソル）2 卓と、カップを持つ立ち話
  for (const a of [3.55, 3.95]) { const [x, z] = P(6.6, a); K.prop('parasol', x, yF, z, a); }
  { const [gx, gz] = P(7.0, 3.22); spot('stand', ring(gx, yF, gz, 2, 0.4), { id: 'plaza-cafe-talk', talk: 1.1, hold: 'cup', source: 'plaza-cafe-counter' }, 0); }
  // 底の立ち話（北東）と、浮かぶ球の真下の待ち合わせ（北の通路の下り口の前）
  { const [gx, gz] = P(6.3, 0.35); spot('stand', ring(gx, yF, gz, 3, 0.3), { id: 'plaza-floor-talk', talk: 1.0 }); }
  { const ms = [-1.5, -1.36].map(a => { const [x, z] = P(6.3, a); return seat(x, yF, z, look(x, z, cx, cz)); }); spot('meet', ms, { id: 'plaza-meet-core', gaze: [CORE.x, CORE.y, CORE.z] }); }
  if (night) { K.pool(cx, yF + 0.3, cz, 9, ZONE_LIGHT.core, 0.3); K.uplight(cx, yF + 0.3, cz, 0.45, 26, ZONE_LIGHT.core, 0.16); }   // 水盤の光と細い光の柱

  // ================= 情報コア：浮かぶ白い球（支えは見せない）と回る輪 3 本
  if (!night) R.add(new THREE.SphereGeometry(CORE.r, 24, 14), MAT.white, M(CORE.x, CORE.y, CORE.z));
  else K.add(new THREE.Mesh(new THREE.SphereGeometry(CORE.r, 24, 14), new THREE.MeshLambertMaterial({ color: MAT.white, emissive: new THREE.Color(ZONE_LIGHT.core).multiplyScalar(0.5), flatShading: true }))).position.set(CORE.x, CORE.y, CORE.z);
  K.cyl(GC, CORE.x, CORE.z, CORE.r + 0.06, CORE.r + 0.06, CORE.y - 0.7, CORE.y + 0.7, 24, MAT.glassDeep);   // 赤道のガラスの帯
  const ringMat = new THREE.MeshLambertMaterial({ color: MAT.white, emissive: night ? new THREE.Color(ZONE_LIGHT.core).multiplyScalar(0.6) : 0x000000 });
  // 輪 2 本は 1 つの形にまとめ、縦の軸のまわりに回す（傾いた輪がゆっくり首を振って見える）
  const g2 = mergeGeoms([new THREE.TorusGeometry(15, 0.32, 4, 64).rotateX(PI / 2 + 0.42), new THREE.TorusGeometry(17.5, 0.26, 4, 64).rotateX(PI / 2 - 0.75).rotateY(1.1)]);
  const ring2 = K.add(new THREE.Mesh(g2, ringMat)); ring2.position.set(CORE.x, CORE.y, CORE.z);
  const ring1 = K.add(new THREE.Mesh(new THREE.TorusGeometry(12.6, 0.22, 4, 56), ringMat)); ring1.position.set(CORE.x, CORE.y, CORE.z);
  K.tick(t => { ring2.rotation.y = t * 0.12; ring1.rotation.set(PI / 2 + Math.sin(t * 0.15) * 0.35, 0, t * 0.2); });

  // ================= 半リングの空中回廊（北半分、床 Q+12、歩ける床の幅 4.0 m）
  const SR = SKYRING, yD = SR.y, rI = SR.r - SR.w / 2, rO = SR.r + SR.w / 2;
  K.slab(R, arc(rI, rO, -PI, 0, 40), [], yD - 0.6, yD - 0.06, MAT.white);                  // 白い床の板（水面に映る外形）
  K.slab(G, arc(rI + 0.9, rO - 0.9, -PI, 0, 40), [], yD - 1.15, yD - 0.6, MAT.white);         // 下面のふくらみ（曲面の段 1）
  K.slab(G, arc(SR.r - 0.8, SR.r + 0.8, -PI, 0, 40), [], yD - 1.5, yD - 1.15, MAT.white);    // 下面のふくらみ（段 2）
  K.flat(G, arc(rI + 0.25, rO - 0.25, -PI, 0, 40), [], yD, MAT.plank);
  const BR = [-2.35, -0.95], HA = -2.0;                                                        // 本館の屋上テラスへの橋の角度、螺旋の斜路の出入口の角度
  for (const [a0, a1] of split(-PI, 0, BR, 0.07)) wall(GC, rO - 0.15, yD, yD + 2.8, a0, a1, MAT.glassPale);
  for (const [a0, a1] of split(-PI, 0, [HA], 0.08)) wall(GC, rI + 0.15, yD, yD + 2.8, a0, a1, MAT.glassPale);
  K.slab(G, arc(rI, rI + 0.7, -PI, 0, 40), [], yD + 2.8, yD + 3.1, MAT.white);
  K.slab(G, arc(rO - 0.7, rO, -PI, 0, 40), [], yD + 2.8, yD + 3.1, MAT.white);
  K.flat(GC, arc(rI + 0.7, rO - 0.7, -PI, 0, 40), [], yD + 3.0, MAT.glassPale);
  for (let a = -PI + 0.1; a < 0; a += 0.2) { const [x, z] = P(SR.r, a); K.box(G, x, z, SR.w, 0.22, yD + 2.8, yD + 3.15, -a, MAT.white); }   // 屋根の白い肋
  // V 字の細い柱。夜は柱ごとに光の強さとたまりの大きさを変える
  for (let k = 0; k < 9; k++) {
    const a = -PI + (k + 0.5) * PI / 9, [gx, gz] = P(SR.r, a);
    for (const s of [-1, 1]) { const [tx, tz] = P(SR.r, a + s * 0.07); K.seg(G, [gx, Q, gz], [tx, yD - 1.5, tz], 0.4, 0.4, MAT.white); }
    K.cyl(G, gx, gz, 0.7, 0.7, Q, Q + 0.3, 8, MAT.concrete);
    if (night) { if (k % 3 === 0) K.uplight(gx, Q, gz, 1.0, 4 + rnd() * 3, ZONE_LIGHT.core, 0.06 + rnd() * 0.06); K.pool(gx, Q, gz, 2 + rnd() * 2.5, ZONE_LIGHT.core, 0.1 + rnd() * 0.12); }
  }
  // 回廊の床の光：溜まり・橋・斜路の口の前は小さな点を密に明るく、その間は間隔 4〜12 m で暗い点をまばらに。中心線から左右へずらす
  const HOT = [-2.75, -2.35, HA, -1.25, -0.95, -0.45];
  if (night) for (let a = -PI + 0.04; a < -0.03;) {
    const hot = HOT.some(c => Math.abs(a - c) < 0.06), off = (rnd() - 0.5) * 2.4, [x, z] = P(SR.r + off, a);
    dot(x, yD + 0.02, z, hot ? 0.1 + rnd() * 0.08 : 0.12 + rnd() * 0.1, dim(ZONE_LIGHT.core, hot ? 0.8 + rnd() * 0.2 : 0.3 + rnd() * 0.35));
    a += hot ? 0.02 + rnd() * 0.025 : 0.13 + rnd() * 0.25;
  }
  if (night) for (const a of [-2.75, -1.25, -0.45]) { const [x, z] = P(SR.r - 0.6, a); K.pool(x, yD, z, 2 + rnd() * 1.6, KL.k4000, 0.3 + rnd() * 0.15); }
  // 交流棟の屋上への橋 3 本（半径 33 → 40、床の幅 2.8 m）
  for (const a of BR) {
    const [ax, az] = P(rO - 0.3, a), [bx, bz] = P(40.5, a), nx = -Math.sin(a), nz = Math.cos(a);
    K.beam(G, ax, az, bx, bz, yD - 0.6, yD - 0.06, 3.2, MAT.white); K.beam(G, ax, az, bx, bz, yD - 0.06, yD, 2.8, MAT.plank);
    for (const s of [-1, 1]) K.beam(GC, ax + nx * s * 1.5, az + nz * s * 1.5, bx + nx * s * 1.5, bz + nz * s * 1.5, yD, yD + 1.1, 0.06, MAT.glassPale);
    if (night) { const [mx, mz] = P(36.8, a); dot(mx, yD + 0.02, mz, 0.12, dim(ZONE_LIGHT.core, 0.7)); }
    K.path([pt(SR.r, a, yD), pt(40.5, a, yD)], 'skywalk');   // 終点は本館の屋上テラスの着地点（hq-skyring-w・hq-skyring-e と同じ座標）
  }
  // 回廊の途中の溜まり：内側の縁のベンチ（2 脚ずつ）。座る人はベンチの席に置く
  for (const a of [-2.75, -1.25, -0.45]) {
    for (const s of [-1, 1]) { const [x, z] = P(rI + 0.9, a + s * 0.05); K.prop('bench', x, yD, z, -a - PI / 2); }
    if (a !== -2.75) { const [x1, z1] = P(rI + 0.9, a - 0.05); K.person(x1, yD, z1, { pose: 'sit', ry: -a - PI / 2 }); }
  }
  // 回廊の立ち話：外側のガラス沿い（通る人の幅 2.4 m を残す）。斜路の口と橋の間は偶然出会う合流点
  { const [gx, gz] = P(SR.r + 1.45, -1.25); spot('stand', ring(gx, yD, gz, 2, -1.25 + PI / 2), { id: 'plaza-sky-talk', talk: 1.1 }); }
  { const [gx, gz] = P(SR.r + 1.45, -2.1); spot('stand', ring(gx, yD, gz, 2, -2.1 + PI / 2), { id: 'plaza-sky-junction', talk: 1.1 }); }
  { const [gx, gz] = P(SR.r + 1.45, -1.1); spot('stand', ring(gx, yD, gz, 2, -1.1 + PI / 2), { id: 'plaza-sky-bridge-talk', talk: 1.1 }); }
  if (night) { const [x, z] = P(SR.r + 0.6, -2.1); K.pool(x, yD, z, 2.6, KL.k4000, 0.35); }
  if (K.fine) for (const r of [rI + 0.2, rO - 0.2]) for (const [a0, a1] of split(-PI, 0, r < SR.r ? [HA] : BR, 0.08)) for (let a = a0; a < a1; a += 0.09) { const [x, z] = P(r, a); K.cyl(G, x, z, 0.05, 0.05, yD, yD + 2.8, 4, MAT.metal); }   // ガラスの方立

  // ================= 回廊から広場の底へ下りる螺旋の斜路（1.25 周、半径 27 → 8.4、床の幅 2.6 m）と踊り場 2 つ
  const N = 56, hel = Array.from({ length: N + 1 }, (_, i) => { const t = i / N, a = HA + t * 1.25 * TAU, r = 27 - 18.6 * t; return [cx + r * Math.cos(a), yD - (yD - yF) * t, cz + r * Math.sin(a)]; });
  K.ribbon(G, hel, 3.0, 0.45, MAT.white);
  K.ribbon(G, hel.map(p => [p[0], p[1] + 0.25, p[2]]), 2.6, 0.06, MAT.plank);
  { const [x, z] = P(rI - 0.6, HA); K.box(G, x, z, 2.2, 3.0, yD - 0.45, yD, -HA, MAT.white); }        // 回廊の内の縁と斜路のつなぎ
  hel.forEach((p, i) => { if (i % 4 !== 2) return; const r = Math.hypot(p[0] - cx, p[2] - cz); K.cyl(G, p[0], p[2], 0.22, 0.22, surf(r), p[1] - 0.2, 6, MAT.white); });
  // 手すり：上の口（回廊との合流）と踊り場への口を空ける
  const LI = [0.3, 0.62].map(t => Math.round(t * N));
  if (K.fine) for (const d of [-1.4, 1.4]) { let run = []; hel.forEach((p, i) => { const open = i < 2 || (d > 0 && LI.some(c => Math.abs(i - c) <= 1)); if (!open) { const r = Math.hypot(p[0] - cx, p[2] - cz), k = (r + d) / r; run.push([cx + (p[0] - cx) * k, p[1] + 0.25, cz + (p[2] - cz) * k]); } if ((open || i === N) && run.length > 1) { K.rail(G, run, MAT.metal); run = []; } else if (open) run = []; }); }
  // 斜路の足元灯：内と外の縁へ交互に寄せ、間引きと強さをばらす
  if (night) hel.forEach((p, i) => { if (i % 2 || rnd() < 0.4) return; const r = Math.hypot(p[0] - cx, p[2] - cz), k = (r + (i % 4 ? 1.1 : -1.1)) / r; dot(cx + (p[0] - cx) * k, p[1] + 0.33, cz + (p[2] - cz) * k, 0.1 + rnd() * 0.06, dim(KL.k4000, 0.35 + rnd() * 0.6)); });
  K.path([pt(SR.r, HA, yD), pt(rI - 0.6, HA, yD), ...hel.slice(1).map(p => [p[0], p[1] + 0.31, p[2]]), pt(8.4, HA + 1.25 * TAU, yF)], 'ramp');
  for (const [n, t] of [[1, 0.3], [2, 0.62]]) {
    const i = Math.round(t * N), p = hel[i], a = HA + (i / N) * 1.25 * TAU, rr = Math.hypot(p[0] - cx, p[2] - cz), [ox, oz] = P(rr + 2.4, a), yL = p[1] + 0.31;
    K.cyl(G, ox, oz, 3.4, 3.2, p[1] - 0.2, p[1] + 0.25, 16, MAT.white); K.cyl(G, ox, oz, 3.1, 3.1, p[1] + 0.25, yL, 16, MAT.plank);
    K.cyl(G, ox, oz, 0.3, 0.3, surf(rr + 2.4), p[1] - 0.2, 6, MAT.white);
    const [bx, bz] = P(rr + 4.2, a); K.prop('bench', bx, yL, bz, -a - PI / 2);
    if (n === 1) K.person(...pt(rr + 4.2, a - 0.4 / (rr + 4.2), yL), { pose: 'sit', ry: -a - PI / 2 });
    // 踊り場の縁から広場を眺める場所（1 人）
    if (n === 2) { const [sx, sz] = P(rr + 2.4, a + 1.6 / (rr + 2.4)); const [wx, wz] = P(6.4, PI / 2); spot('view', [seat(sx, yL, sz, look(sx, sz, wx, wz))], { id: 'plaza-ramp-view', gaze: [wx, yF + 1.6, wz] }); }   // 南の滝の前を眺める（M66 で舞台を移す前と同じ向き）
    K.path([[p[0], yL, p[2]], [ox, yL, oz]], 'walk');
    if (night) K.pool(ox, yL, oz, 2.4 + n * 0.9, KL.k4000, n === 1 ? 0.45 : 0.28);
  }

  // ================= 東西の枝：緩く下る空中の歩道橋（床の幅 3.6 m）
  // A・B は着地点の中心。手すりは着地点の縁（中心から ra・rb）から始める。道は A から PB まで
  function branch(A, B, cols, ra = 0, rb = 0, PB = B) {
    const dx = B[0] - A[0], dz = B[2] - A[2], len = Math.hypot(dx, dz), nx = -dz / len, nz = dx / len;
    const at = d => [A[0] + dx * d / len, A[1] + (B[1] - A[1]) * d / len, A[2] + dz * d / len], A1 = at(ra), B1 = at(len - rb);
    K.seg(G, [A[0], A[1] - 0.35, A[2]], [B[0], B[1] - 0.35, B[2]], 4.0, 0.6, MAT.white);
    K.seg(G, [A[0], A[1] - 0.95, A[2]], [B[0], B[1] - 0.95, B[2]], 2.0, 0.6, MAT.white);     // 下面のふくらみ
    K.seg(G, A, B, 3.6, 0.08, MAT.plank);
    for (const s of [-1, 1]) K.seg(GC, [A1[0] + nx * s * 1.9, A1[1] + 0.55, A1[2] + nz * s * 1.9], [B1[0] + nx * s * 1.9, B1[1] + 0.55, B1[2] + nz * s * 1.9], 0.06, 1.1, MAT.glassPale);
    const n = Math.floor(len / cols);
    for (let k = 1; k < n; k++) {
      const f = k / n, x = A[0] + dx * f, z = A[2] + dz * f, y = A[1] + (B[1] - A[1]) * f, gy = S.groundY(x, z); if (gy == null) continue;
      for (const s of [-1, 1]) K.seg(G, [x, gy, z], [x + dx / len * s * 1.6, y - 1.25, z + dz / len * s * 1.6], 0.4, 0.4, MAT.white);
      if (night) { if (k % 3 === 1) K.uplight(x, gy, z, 0.8, 4 + rnd() * 2, ZONE_LIGHT.core, 0.06 + rnd() * 0.05); K.pool(x, gy, z, 2 + rnd() * 2, ZONE_LIGHT.core, 0.1 + rnd() * 0.12); }
    }
    // 床の光：間隔 3〜11 m、左右の縁へ寄せ、強さをばらす
    if (night) for (let d = 2 + rnd() * 3; d < len - 1; d += 3 + rnd() * 8) { const f = d / len, s = rnd() < 0.5 ? -1 : 1; dot(A[0] + dx * f + nx * s * 1.3, A[1] + (B[1] - A[1]) * f + 0.06, A[2] + dz * f + nz * s * 1.3, 0.1 + rnd() * 0.08, dim(ZONE_LIGHT.core, 0.35 + rnd() * 0.55)); }
    K.path([A, PB], 'skywalk');
  }
  const landing = (x, z) => { K.cyl(G, x, z, 3.6, 3.4, yD - 0.6, yD - 0.06, 20, MAT.white); K.cyl(G, x, z, 3.3, 3.3, yD - 0.06, yD, 20, MAT.plank); };
  const WE = [PLAZA.x - SR.r, yD, PLAZA.z + 2.5], EE = [PLAZA.x + SR.r, yD, PLAZA.z + 2.5];
  landing(WE[0], WE[2]); landing(EE[0], EE[2]);
  // 回廊の中心線（西の着地点 → 北の半円 → 東の着地点）
  K.path([WE, ...arcPts(SR.r, -PI, 0, yD, 36), EE], 'skywalk');
  const SW = [S.SKY_WEST_END[0], S.STATION.floorY, S.SKY_WEST_END[1]];
  branch(WE, SW, 11, 3.0, 0);
  // 西の着地点：北側は待ち合わせ（駅から来る人と回廊から来る人が合う）、南の縁は湖と人工樹木の島を眺める場所
  spot('meet', [-0.5, 0.6].map(d => seat(WE[0] + 2.0, yD, WE[2] + d, look(WE[0] + 2.0, WE[2] + d, WE[0] - 6, WE[2] - 1))), { id: 'plaza-meet-west', gaze: [SW[0], SW[1] + 1.5, SW[2]] });
  spot('view', [-0.8, 0.2, 1.2].map(d => seat(WE[0] + d, yD, WE[2] + 2.5, look(WE[0] + d, WE[2] + 2.5, -6, 52), 'lean')), { id: 'plaza-sky-view-south', gaze: [-6, 20, 52] }, 2);
  if (K.fine) K.rail(G, [-2.2, -1.4, -0.5, 0.5, 1.4, 2.2].map(d => [WE[0] + d, yD, WE[2] + Math.sqrt(3.25 ** 2 - d * d)]), MAT.metal);
  if (night) { K.pool(WE[0], yD, WE[2] + 1.6, 2.8, KL.k4000, 0.38); K.pool(WE[0] + 2, yD, WE[2], 1.8, KL.k4000, 0.26); }
  // 東の着地点：南の縁で一人で湖を眺める場所
  spot('solo', [seat(EE[0] + 0.6, yD, EE[2] + 2.6, look(EE[0] + 0.6, EE[2] + 2.6, 25, 52), 'lean')], { id: 'plaza-sky-solo-east', gaze: [25, 6, 52] });
  if (night) K.pool(EE[0] + 0.6, yD, EE[2] + 2.2, 1.6, KL.k4000, 0.3);
  // 東の枝：北東の運河の西岸の展望の踊り場、昇降の塔と螺旋の斜路（幅 2.6 m）
  const OB = [86, yD, 4];
  const OBw = [OB[0] - 3.2, yD, OB[2] - 0.4];
  branch(EE, OB, 12, 3.0, 5.2, OBw);
  K.cyl(R, OB[0], OB[2], 5.6, 5.2, yD - 0.6, yD - 0.06, 24, MAT.white); K.cyl(G, OB[0], OB[2], 5.3, 5.3, yD - 0.06, yD, 24, MAT.plank);
  K.box(G, OB[0] + 6.5, OB[2], 4.5, 5, yD - 0.6, yD - 0.06, 0, MAT.white); K.box(G, OB[0] + 6.5, OB[2], 4.3, 4.8, yD - 0.06, yD, 0, MAT.plank);   // 運河へ張り出す展望の床
  K.box(GC, OB[0] + 8.7, OB[2], 0.06, 4.8, yD, yD + 1.1, 0, MAT.glassPale);
  K.cyl(GC, OB[0], OB[2], 1.6, 1.6, Q, yD + 3, 12, MAT.glassPale); K.cyl(G, OB[0], OB[2], 1.9, 1.9, yD + 3, yD + 3.4, 12, MAT.white);   // 昇降の塔
  K.cyl(G, OB[0], OB[2], 0.5, 0.5, Q, yD - 0.6, 8, MAT.white);
  const sp = Array.from({ length: 33 }, (_, i) => { const t = i / 32, a = -TAU + t * 3 * PI; return [OB[0] + 7.3 * Math.cos(a), yD - (yD - Q) * t, OB[2] + 7.3 * Math.sin(a)]; });
  K.ribbon(G, sp, 2.6, 0.3, MAT.white);
  sp.forEach((p, i) => { if (i % 6 !== 3) return; const k = 5.7 / 7.3, x = OB[0] + (p[0] - OB[0]) * k, z = OB[2] + (p[2] - OB[2]) * k; K.cyl(G, x, z, 0.15, 0.15, Q, p[1] - 0.15, 5, MAT.white); });   // 柱は内の縁の内側（下の周の床を貫かない）
  // 道：枝の端 → 昇降の塔の北を回る → 展望の床 → 螺旋の斜路の上の口 → 地上（斜路の下の口から北へ出る）
  K.path([OBw, [OB[0] - 1, yD, OB[2] - 3.4], [OB[0] + 4.5, yD, OB[2] - 1.4], [sp[0][0], yD, sp[0][2]]], 'walk');
  K.path(sp.map(p => [p[0], p[1] + 0.15, p[2]]).concat([[sp[32][0] - 0.2, Q, sp[32][2] - 3.5]]), 'ramp');
  K.prop('bench', OB[0] + 5.4, yD, OB[2] + 1.9, PI / 2);
  K.person(OB[0] + 5.4, yD, OB[2] + 1.5, { pose: 'sit', ry: PI / 2 });
  spot('view', [[8.2, -1.4], [8.2, -2.1]].map(([dx, dz]) => seat(OB[0] + dx, yD, OB[2] + dz, face(1, 0.1), 'lean')), { id: 'plaza-east-deck-view', gaze: [100, 3, 4] });
  if (night) { K.pool(OB[0] + 3, yD, OB[2], 6, ZONE_LIGHT.core, 0.4); K.uplight(OB[0], Q, OB[2], 1.7, yD + 3 - Q, ZONE_LIGHT.core, 0.25); }

  // ================= 広場のまわり（半径 22〜38）：芝の島と木、ベンチ、研究員の溜まり、寄り道の小道
  const keep = S.offset(S.WATER, S.PROMENADE_W + 1);
  for (let a = -PI; a < PI - 0.1; a += 0.4) {
    const a0 = a + 0.04, a1 = a + 0.36, pts = [[28, a0], [37, a0], [28, a1], [37, a1], [32.5, a + 0.2]];
    if (pts.some(([r, b]) => S.inside(keep, ...P(r, b)))) continue;
    K.slab(G, arc(28, 33.2, a0, a1, 4), [], Q, Q + 0.35, MAT.lawn);
    const [tx, tz] = P(31.6, a + 0.2); K.tree(tx, Q + 0.35, tz, 0.8 + K.rand() * 0.3, Math.round(a / 0.4) % 3 ? 'round' : 'tall');
    if (Math.round(a / 0.4) % 2 === 0) { const [t2x, t2z] = P(30, a + 0.12); K.tree(t2x, Q + 0.35, t2z, 0.6, 'blossom'); }
    // 北東の芝の島の内側の縁：木陰で一人で座る場所（小道から 3 m 外れる）
    if (Math.abs(a + 0.74) < 0.01) { const [x, z] = P(29.2, a + 0.3); spot('solo', [seat(x, Q + 0.35, z, face(Math.cos(a + 0.3), Math.sin(a + 0.3)), 'sit')], { id: 'plaza-lawn-solo', gaze: pt(40, a + 0.3, Q + 1) }); }
  }
  // 寄り道の小道：縁の東の歩道から芝の島の間を抜け、交流棟の前を回って戻る
  K.path([[24.4, -0.34], [32, -0.34], [33, -0.45], [33, -0.65], [32, -0.74], [24.4, -0.74]].map(([r, a]) => pt(r, a, Q)), 'walk');
  for (let a = TA0 + 0.3; a < TA1 - 0.2; a += 0.55) { const [x, z] = P(25.9, a); K.prop('bench', x, Q, z, -a - PI / 2); }
  for (const a of [TA0 + 0.3 + 0.55 * 2, TA0 + 0.3 + 0.55 * 6]) { const [x, z] = P(25.9, a - 0.4 / 25.9); K.person(x, Q, z, { pose: 'sit', ry: -a - PI / 2 }); }
  // 縁の立ち話 3 組（ベンチとベンチの間、縁の歩道の外側）
  [[-1.85, 3], [-0.3, 2], [2.7, 2]].forEach(([a, n], j) => { const [gx, gz] = P(26.3, a); spot('stand', ring(gx, Q, gz, n, a), { id: 'plaza-rim-talk-' + (j + 1), talk: n === 3 ? 1.0 : 1.1 }); });
  // 縁の歩道（半径 24.4 の輪）・通路の階段 3 本・南の大階段 2 本・底の歩道
  K.path(arcPts(24.4, -PI, PI, Q, 72), 'walk');
  // 通路の階段は段の上（中間の段 → 段の踏み面）を 1 段ずつたどる。南の大階段は 0.8 m ごとの段をたどる
  for (const a of AISLES) K.path([pt(24.4, a, Q), pt(22.4, a, Q), ...Array.from({ length: 7 }, (_, i) => [pt(22 - 2 * i - (i === 6 ? 0.3 : 0.45), a, yT(i) + STEP / 2), pt(22 - 2 * i - (i === 6 ? 0.9 : 1.45), a, i === 6 ? yF : yT(i))]).flat(), pt(8.5, a, yF)], 'stairs');
  for (const a of [PI / 2 - 0.32, PI / 2 + 0.32]) K.path([pt(24.4, a, Q), pt(22.4, a, Q), ...Array.from({ length: 15 }, (_, j) => pt(21.6 - 0.8 * j, a, Q - 0.4 * (j + 1))), pt(9.0, a, yF), pt(8.5, a, yF)], 'stairs');
  K.path([...arcPts(8.5, HA + 1.25 * TAU - TAU, 2.2, yF, 30), ...arcPts(6.1, 2.2, 2.98, yF, 3), ...arcPts(8.5, 3.15, 4.85, yF, 14)], 'walk');   // 底の歩道（舞台の裏とカフェの前を通る輪）

  // ================= 南：湖へ張り出す木のデッキ（遊歩道の先）
  const deck = [[-3, 27.5], [17, 27.5], [16, 32.5], [-2, 32.5]], yK = 1.35;
  K.slab(G, deck, [], 0.6, yK, MAT.plank);
  for (const [x, z] of [[-2, 32], [16, 32], [7, 32.4]]) K.cyl(G, x, z, 0.2, 0.2, -2, 0.6, 5, MAT.woodDark);
  K.prop('bench', 2, yK, 31.6, 0); K.prop('bench', 12, yK, 31.6, 0);
  K.person(1.6, yK, 31.6, { pose: 'sit', ry: 0 });
  spot('stand', ring(7.6, yK, 30.1, 2, 0.2), { id: 'plaza-deck-talk', talk: 1.1 });
  K.path([pt(24.4, PI / 2, Q), [7, Q, 24.5], [7, yK, 28.2], [7, yK, 31]], 'walk');
  if (K.fine) K.rail(G, [[-2, yK, 32.4], [16, yK, 32.4]], MAT.metal);
  if (night) { K.pool(7, yK, 30, 6, KL.k3000, 0.35); }
}

// 複数の形を 1 つの形にまとめる（輪 2 本を 1 回で描く）
function mergeGeoms(gs) {
  const ps = gs.map(g => (g.index ? g.toNonIndexed() : g)), n = ps.reduce((s, g) => s + g.attributes.position.count, 0);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3); let o = 0;
  for (const g of ps) { pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); bg.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); return bg;
}
