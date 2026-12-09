// D 案の研究所の本館（1 棟）の殻と中（間取りの担当、非公開）。交流・研究・管制の 3 ゾーンを半径の向きに並べた、広場側を開いた太い円弧
// 構想：design/concepts/d-interior.md。中の正本は d/floors.json（tools/gen_interior.mjs が作る）
// SHELL：外周・各階の床・入口（site.js の SHELLS が読む）。build(K)：plan-d.js が K.zone = 'hq' にして呼ぶ
import { HQ_NEW as RN, hqR } from './hq-radius.js';   // A 案の世界の半径（帯の境界）と、設計の半径 → 世界の半径。この P・sector は世界の半径を受け取る（floors.json の arc が世界の半径のため、P に hqR を入れない）
const Q = 1.6, C = [10, -4], PI = Math.PI;
const r2 = v => Math.round(v * 100) / 100;
export const P = (r, a) => [r2(C[0] + r * Math.cos(a)), r2(C[1] + r * Math.sin(a))];
export function sector(r0, r1, a0, a1) {
  const n = Math.max(2, Math.ceil((a1 - a0) * r1 / 2.5)), o = [];
  for (let i = 0; i <= n; i++) o.push(P(r1, a0 + (a1 - a0) * i / n));
  for (let i = n; i >= 0; i--) o.push(P(r0, a0 + (a1 - a0) * i / n));
  return o;
}
// 半径の向きのゾーン（A 案 2026-12-08：値は hq-radius.js の HQ_NEW。内側の r34 は半リングの空中回廊 r31 の外、外側の r83.5 はモノレールの軌道 r90（monorail.js の LAB.rRail）から 6.5 m）
export const HQ = {
  r0: RN.r0, r1: RN.r1, a0: -2.6, a1: -0.55, fh: 4,
  commons: { r0: 34, r1: 44, steps: [34, 37, 40] },   // 交流ゾーン：1 階 r34〜、2 階 r37〜、3 階 r40〜（屋根は広場へ段々に下がるテラス）
  street: [RN.s0, RN.s1],                              // 研究の通り（1〜5 階）
  research: { r0: RN.s0, r1: RN.rr1, floors: 5 },           // 研究ゾーン：白い羽板、屋根 Q+20
  ctrlCorr: [RN.rr1, RN.rc1],                           // 管制の廊下
  control: { r0: RN.rr1, r1: RN.r1 },                       // 管制ゾーン：6〜10 階は波形の屋根
  valley: { r: (hqR(47, -1.57) + RN.rr1) / 2, a: -1.57, du: 15, dv: (RN.rr1 - hqR(47, -1.57)) / 2, ur: 53.5 },   // 研究の谷：楕円の吹き抜け（中心 r57、半径の向き 9 m。接線の向きは角を保つ：du / ur rad。ur は改修前の中心の半径）
};
// 管制ゾーンの 6〜10 階は中央の塔（上ほど小さい。塔の外は研究ゾーンの屋上庭園）。tools/gen_interior.mjs の TOWER と同じ値
export const TOWER = { 6: [-1.95, -1.19], 7: [-1.88, -1.26], 8: [-1.80, -1.34], 9: [-1.72, -1.42], 10: [-1.66, -1.42] };
export const ctrlFloors = a => { let n = 5; for (const l of [6, 7, 8, 9, 10]) if (a >= TOWER[l][0] && a <= TOWER[l][1]) n = l; return n; };
const levels = [];
for (let l = 1; l <= 10; l++) {
  const y = Q + HQ.fh * (l - 1);
  if (l <= 5) { const r0 = l <= 3 ? HQ.commons.steps[l - 1] : HQ.research.r0; levels.push({ level: l, y, h: HQ.fh, outline: sector(r0, HQ.r1, HQ.a0, HQ.a1) }); }
  else levels.push({ level: l, y, h: HQ.fh, outline: sector(HQ.control.r0, HQ.r1, ...TOWER[l]), zone: 'control' });
}
const LOBBY = { c: [-48, -31], a: 5.5, b: 8, rot: -PI / 4, h: 7.2 };   // 正面玄関の楕円のガラスのロビー（西の端の外）
export const SHELL = {
  outline: sector(HQ.r0, HQ.r1, HQ.a0, HQ.a1),
  lobby: LOBBY,
  floors: levels,
  roof: { commons: [{ r0: 34, r1: 37, y: Q + 4 }, { r0: 37, r1: 40, y: Q + 8 }, { r0: 40, r1: 44, y: Q + 12, note: '屋上テラス。半リングの空中回廊が着く' }], research: Q + 20, control: '1〜5 階は Q+20、塔（TOWER）は ctrlFloors(a) 階の上に波形の屋根' },
  entrances: [
    { id: 'hq-main', x: -42, y: Q, z: -34, face: 'se', note: '正面玄関（来館者）。楕円のロビーの入口。外の道の点と同じ座標' },
    { id: 'hq-plaza-w', ...xyz(P(33.6, -2.02), Q), face: 'plaza', note: '広場側の入口（研究員、西）' },
    { id: 'hq-plaza-e', ...xyz(P(33.6, -1.17), Q), face: 'plaza', note: '広場側の入口（研究員、東）' },
    { id: 'hq-east', ...xyz(P(hqR(67), -0.55), Q), face: 'e', note: '東の入口（管制ゾーンの東の端、東岸への道）' },
    { id: 'hq-skyring-w', ...xyz(P(40.5, -2.35), Q + 12), face: 'plaza', note: '半リングの空中回廊の着地点（交流ゾーンの屋上テラス）' },
    { id: 'hq-skyring-e', ...xyz(P(40.5, -0.95), Q + 12), face: 'plaza', note: '半リングの空中回廊の着地点（交流ゾーンの屋上テラス）' },
    { id: 'hq-monorail', ...xyz(P(HQ.r1, -2.574), Q + 8), face: 'w', note: 'モノレールの研究所前駅の連絡口（3 階、西の端）。外壁沿いの斜路でホーム（Q+8.9）へ上る。正本は tools/gen_interior.mjs の MONO' },
    { id: 'hq-dc-bridge', ...xyz(P(HQ.r1, -0.88), Q + 16), face: 'ne', note: 'データセンターへの橋（管制ゾーンの 5 階）。軌道の上面 Q+8.9 との間を 7 m 以上空ける' },
  ],
};
function xyz([x, z], y) { return { x, y: r2(y), z }; }

// ---------------- 3D（plan-d.js の区域の形）
// 全景：3 ゾーンの外形（交流＝段々のガラスと木のテラス、研究＝白い羽板、管制＝ガラスと濃い金属の帯、塔の波形の屋根と頂部の管制室）
// ズームの視点（K.near）：視点の範囲に入る角の区間だけ、1・2 階の中（床・部屋・家具、壁は 1.0 m で切る）を見せ、3 階より上を外す
// 研究員の利用位置と道は d/interior-spots.js にあり、spots.js が読む（ここでは K.spot・K.path に登録しない）
const USEC = { office: '#f4d58d', meeting: '#a9cdee', rec: '#f2b27e', cafe: '#c7e39b', lobby: '#e6e9ee', library: '#dcb98f', lab: '#97d6ca', garden: '#a6d891', gallery: '#cdbbe8', private: '#eaa9b0', service: '#bcc2cc', plot: '#fbfbf7' };
const ang = ([x, z]) => Math.atan2(z - C[1], x - C[0]);
const cen = p => p.reduce((a, [x, z]) => [a[0] + x / p.length, a[1] + z / p.length], [0, 0]);
const ellP = (du, dv, n = 32) => Array.from({ length: n }, (_, i) => { const t = i / n * 2 * PI, a = HQ.valley.a + du * Math.cos(t) / HQ.valley.ur; return P(HQ.valley.r + dv * Math.sin(t), a); });
export async function build(K) {
  // 都市の全景（plan=d）では外観だけを描く（代表の指示 2026-12-08。hq-exterior.js）。下の中空の殻と中の床・1・2 階の切り取りは、spots.js を作る dumpall（全区域が近い）でだけ使う
  if (!K.near(1e6, 1e6)) return (await import('./hq-exterior.js')).build(K);
  const { Mesh, furniture } = await import('./interior/kit.js?v=register-m62b');   // レジ形状更新後（M62 対面式レジ台）のキャッシュを使う
  const { G, GC, L } = K, MAT = { white: '#f7f6f2', shade: '#e6e3dc', plank: '#cfa577', meadow: '#d7e8bd', glass: '#a8cfe0', glassDeep: '#7fb1cb', metal: '#5d6670', floor: '#dfe3e8' };
  const D = await (await fetch(new URL('./floors.json', import.meta.url), { cache: 'no-store' })).json().catch(() => null);
  const SEG = 0.05, segs = [], ALL = K.near(1e6, 1e6);   // dumpall（全区域が近い）では切り取らず、全階を描く
  for (let a = HQ.a0; a < HQ.a1 - 1e-6; a += SEG) { const b = Math.min(a + SEG, HQ.a1); segs.push([a, b, !ALL && K.near(...P((HQ.research.r0 + HQ.research.r1) / 2, (a + b) / 2), 3)]); }
  const cutA = segs.filter(s => s[2]); const cut = cutA.length ? [cutA[0][0], cutA.at(-1)[1]] : null;
  const inCut = a => cut && a >= cut[0] - 1e-6 && a <= cut[1] + 1e-6;
  const sk = (r0, r1, a0, a1, y0, y1, B, col) => K.slab(B, sector(r0, r1, a0, a1), [], y0, y1, col);
  const top = Q + 20;
  // 外装は中空にする（面と屋根だけ）。中の床は floors.json の部屋と廊下の形で全階に置く（研究員の利用位置と道の点の高さに合わせる）
  const GAPS = { 1: [[-2.02, 0.04], [-1.17, 0.04]], 2: [[-1.775, 0.04]] };   // 広場側のガラスの面の入口（1 階：広場側の入口、2 階：屋外テラス席の扉。角、半幅 rad）
  const minus = ([a, b], [c, d]) => [[a, Math.min(b, c)], [Math.max(a, d), b]].filter(([x, y]) => y - x > 1e-6);   // 角の範囲 [a,b] から [c,d] を除く
  const face = (r, a, b, y0, y1, B, col, gaps = []) => { let s0 = a; for (const [g, w] of gaps.filter(([g, w]) => g + w > a && g - w < b).sort()) { if (g - w > s0) sk(r, r + 0.15, s0, g - w, y0, y1, B, col); s0 = Math.max(s0, g + w); } if (s0 < b) sk(r, r + 0.15, s0, b, y0, y1, B, col); };
  for (const [a, b, near] of segs) {
    const yCut = near ? Q + 4 + 1.0 : null;   // ズームの区間は 2 階の床 + 1.0 m で切る（中は下で描く）
    const am = (a + b) / 2, n = ctrlFloors(am);
    if (!near) {
      // 交流ゾーン：段ごとの広場側のガラスの面、屋根（上の階の床）、木のテラス
      for (let k = 0; k < 3; k++) { const r0 = HQ.commons.steps[k], y0 = Q + 4 * k; face(r0, a, b, y0, y0 + 3.6, GC, MAT.glass, GAPS[k + 1] || []); sk(r0 - 0.2, HQ.commons.r1, a, b, y0 + 3.6, y0 + 3.98, G, MAT.white); if (k < 2) K.flat(G, sector(r0, HQ.commons.steps[k + 1], a, b), [], y0 + 4, MAT.plank); }
      K.flat(G, sector(40, 44, a, b), [], Q + 12, MAT.meadow);
      // 研究ゾーン：4・5 階の広場側の面（ガラスと白い羽板）、屋根（研究の谷の区間は天窓）
      const valley = b > -1.86 && a < -1.28;
      face(44, a, b, Q + 16, top, GC, MAT.glass);   // 4 階は屋上テラスへ開く（ガラスと羽板は 5 階だけ）
      if (!valley) sk(44, HQ.research.r1, a, b, top - 0.4, top, G, MAT.white);
      for (let f = a + 0.012; f < b; f += 1.2 / 44) { const [x, z] = P(43.7, f); K.box(G, x, z, 0.12, 0.7, Q + 16, top + 0.6, -(f + PI / 2), MAT.white); }
      // 管制ゾーン（1〜5 階）：外側のガラスの面と濃い金属の帯、屋根（塔の区間は 6 階の床になる）
      face(HQ.r1 - 0.15, a, b, Q, Q + 16, GC, MAT.glassDeep); face(HQ.r1 - 0.15, a, b, Q + 16, top, GC, MAT.glassDeep, [[-0.88, 0.035]]);   // 5 階はデータセンターへの橋の出口を開ける
      for (let l = 1; l <= 5; l++) sk(HQ.r1 - 0.15, HQ.r1 + 0.2, a, b, Q + 4 * l - 0.5, Q + 4 * l, G, MAT.metal);
      for (const [c0, c1] of minus([a, b], TOWER[6])) sk(HQ.control.r0, HQ.r1, c0, c1, top - 0.4, top, G, MAT.white);   // 塔の外だけ屋根（塔の下は 6 階の床）
      if (K.night) for (let l = 1; l <= 5; l++) { const [x, z] = P(HQ.r1 + 0.25, am); K.box(L, x, z, (b - a) * HQ.r1 * 0.8, 0.05, Q + 4 * l - 3, Q + 4 * l - 1.2, -(am + PI / 2), '#dfe8f2'); }
    } else {
      // ズームの区間：外壁は 1・2 階だけ
      sk(HQ.r1 - 0.3, HQ.r1, a, b, Q, yCut, G, MAT.white);
    }
  }
  // 塔（6〜10 階）：各階の角の範囲（TOWER）どおりに、外と内のガラスの面、金属の帯、波形の屋根（上の階の外の部分）。ズームの区間は外す
  for (const l of [6, 7, 8, 9, 10]) for (const [t0, t1] of minus(TOWER[l], cut || [9, 9])) {
    const y0 = Q + 4 * (l - 1), y1 = Q + 4 * l;
    face(HQ.r1 - 0.15, t0, t1, y0, y1, GC, MAT.glassDeep); if (l > 6) face(HQ.control.r0, t0, t1, y0, y1, GC, MAT.glassDeep);   // 6 階の内側は屋上庭園へ開く
    sk(HQ.r1 - 0.15, HQ.r1 + 0.2, t0, t1, y1 - 0.5, y1, G, MAT.metal);
    for (const [w0, w1] of l < 10 ? minus([t0, t1], TOWER[l + 1]) : [[t0, t1]]) for (let a = w0; a < w1 - 1e-6; a += SEG / 2) { const b = Math.min(a + SEG / 2, w1), wave = 1.2 * Math.sin(((a + b) / 2 + 1.57) * 18); sk(HQ.control.r0 - 0.6, HQ.r1 + 0.6, a, b, y1, y1 + 1.4 + wave, G, MAT.white); }
  }
  // 両端の妻壁（薄い面）。1 階は受付ロビー（西、設計の半径 r56〜68）と東の入口（設計の半径 r62〜外周）を開ける
  const endWall = (al, d, open) => { const a0 = Math.min(al, al + d), a1 = Math.max(al, al + d);
    for (let k = 0; k < 3; k++) sk(HQ.commons.steps[k], 44, a0, a1, Q + 4 * k, Q + 4 * k + 3.6, GC, MAT.glass);
    sk(44, open[0], a0, a1, Q, Q + 4, G, MAT.white); sk(open[1], HQ.r1, a0, a1, Q, Q + 4, G, MAT.white); sk(44, HQ.r1, a0, a1, Q + 4, top, G, MAT.white); };
  if (!inCut(HQ.a0)) endWall(HQ.a0, 0.004, [hqR(56), hqR(68)]);
  if (!inCut(HQ.a1)) endWall(HQ.a1, -0.004, [hqR(62), HQ.r1]);
  for (const l of [6, 7, 8, 9, 10]) for (const al of TOWER[l]) if (!inCut(al)) sk(HQ.control.r0, HQ.r1, al - 0.002, al + 0.002, Q + 4 * (l - 1), Q + 4 * l, GC, MAT.glassDeep);
  // 中の床（floors.json の部屋と廊下）。ズームの区間は下の「中」で描くので外す
  if (D) for (const f of D.buildings.find(x => x.id === 'hq').floors) {
    const sunk = f.corridors.filter(c => c.floor_dy).map(c => c.poly);
    if (!cut) K.flat(G, f.outline, f.voids, f.y, MAT.floor);   // 切り取りの無いときは階の外周の床も置く（部屋の境の扉の点も床に乗る）
    for (const r of [...f.rooms, ...f.corridors]) {
      const cc = r.round ? [r.round.x, r.round.z] : cen(r.poly); if (inCut(ang(cc)) || r.id === 'lab-1-lobby') continue;
      K.flat(G, r.poly, r.ring && !r.floor_dy ? [...f.voids, ...sunk] : [], f.y + (r.floor_dy || 0), MAT.floor);   // 床の面は floors.json の y にそろえる
    }
    for (const v of f.vertical) if (!inCut(ang(v.at))) K.flat(G, v.poly, [], f.y, MAT.floor);   // コア（階段・エレベーター）の床
  }
  // 半リングの空中回廊の着地の床（幅 3 m、回廊の外縁 r33.25 から屋上テラス r44 まで、Q+12）。ズームの区間でも描く
  for (const al of [-2.35, -0.95]) { const d = 1.5 / 40.5; sk(33.25, 44, al - d, al + d, Q + 11.7, Q + 11.98, G, MAT.plank); }
  // 研究の谷の楕円の天窓と、頂部の管制室の冠
  if (!inCut(-1.57)) { K.slab(G, sector(44, HQ.research.r1 + 0.2, -1.86, -1.28), [ellP(HQ.valley.du, HQ.valley.dv)], top - 0.3, top, MAT.white); K.flat(GC, ellP(HQ.valley.du, HQ.valley.dv), [], top + 0.2, MAT.glass); }
  for (let k = 0; k < 6; k++) { const a = TOWER[10][0] + (TOWER[10][1] - TOWER[10][0]) * (k + 0.5) / 6, [x, z] = P(HQ.r1 + 0.4, a); K.box(G, x, z, 0.3, 0.3, Q + 40, Q + 43.5, 0, MAT.white); }
  if (!D || !cut) return;
  // ---- ズームの区間の中（floors.json の 1・2 階）
  const M = new Mesh(), hq = D.buildings.find(b => b.id === 'hq');
  for (const f of hq.floors.filter(f => f.level <= 2)) {
    const y = f.y, r0 = f.level === 1 ? 34 : 37;
    const sunk = f.corridors.filter(c => c.floor_dy), holes = [...f.voids, ...sunk.map(c => c.poly)].filter(h => h.every(p => inCut(ang(p))));
    M.slab(sector(r0, HQ.r1, cut[0], cut[1]), holes, y, 0.3, MAT.floor);
    for (const c of f.corridors) {
      const cc = c.round ? [c.round.x, c.round.z] : c.arc ? P((c.arc.r0 + c.arc.r1) / 2, (c.arc.a0 + c.arc.a1) / 2) : cen(c.poly);
      if (!inCut(ang(cc)) && !(c.arc && c.arc.a1 > cut[0] && c.arc.a0 < cut[1])) continue;
      const poly = c.arc ? sector(c.arc.r0, c.arc.r1, Math.max(c.arc.a0, cut[0]), Math.min(c.arc.a1, cut[1])) : c.poly, yc = y + (c.floor_dy || 0);
      M.slab(poly, c.ring && !c.floor_dy ? holes : [], yc + 0.015, c.floor_dy ? 0.3 : 0, c.kind === 'atrium' ? '#efe9df' : c.kind === 'garden' ? '#cfe3bf' : '#f6f6f3');
      if (c.floor_dy) M.walls(c.poly, yc, -c.floor_dy, 0.15, '#d7d2c8');
      for (const it of c.items) if (inCut(ang([it.x, it.z])) && it.t !== 'art' && it.t !== 'green') furniture(M, it, yc);
    }
    for (const v of holes) M.walls(v, y, 1.05, 0.06, '#c9d2da');
    for (const r of f.rooms) {
      if (!inCut(ang(r.round ? [r.round.x, r.round.z] : cen(r.poly))) || r.id === 'lab-1-lobby') continue;
      M.slab(r.poly, [], y + 0.03, 0, r.use === 'office' && r.color ? '#' + new K.THREE.Color(r.color).lerp(new K.THREE.Color('#ffffff'), 0.45).getHexString() : USEC[r.use] || '#eeeeee');
      if (r.glass) M.walls(r.poly, y, 0.4, 0.08, '#dfe8f0', r.doors); else M.walls(r.poly, y, 1.0, 0.12, '#ffffff', r.doors);
      for (const it of r.items) furniture(M, it, y);
      if (K.night && r.use === 'cafe') for (const it of r.items) if (['counter', 'coffee', 'round'].includes(it.t)) K.pool(it.x, y, it.z, 2.4, '#ffbe7a', 0.5);   // 食堂の暖色の間接照明（夜）
    }
  }
  const mesh = M.build(new K.THREE.MeshLambertMaterial({ vertexColors: true })); mesh.userData.zone = 'hq-inside'; K.add(mesh);
}
