// D 案の研究棟（担当 research）：広場を囲む 3 つの円弧の棟と、円弧のあいだの地面（半径 38〜100 m）、研究所の正面玄関（site.js の ENTRANCE）
// 交流棟（inner）：広場へ段々に下がる断面。木のデッキの段、ガラスの 1 階、屋上庭園と半リングの橋の着く床
// 実験棟（middle）：白い羽板のリズム、外へ張り出す実験室のカプセル、のこぎり屋根の天窓。view=research-inside のとき北の部分を切断面にする
// 管制棟（outer）：角度で 6〜10 階に変わる波の屋根、二重のガラスの外皮、頂部の管制室の冠、データセンターの連絡橋の入口
// 正面玄関：楕円のガラスの吹き抜けのロビー、正面を包む片持ちの白い曲面の庇、前庭の水盤と銘板。正面は南東（固定の視点の正面）
// 入口は全て、固定の視点（南東から見る）に向く面（南・東・南東）に置く。研究員の利用位置は K.spot、歩ける道は K.path で登録する
import { Q, PLAZA, ARCS, CORE, arcPt, arcPoly, ellipse, STATION, SKY_WEST_END, RAIL, RAIL_Y } from './site.js';
import { MAT, AWNING, ZONE_LIGHT, WATER as WC, STAFF, K as KL } from './palette.js';

const [IN, MID, OUT] = ARCS;
const PI = Math.PI, cx = PLAZA.x, cz = PLAZA.z;
const P = (r, a, y) => [cx + r * Math.cos(a), y, cz + r * Math.sin(a)];
const rad = (a, s = 1) => [s * Math.cos(a), 0, s * Math.sin(a)];
const tan = (a, s = 1) => [-s * Math.sin(a), 0, s * Math.cos(a)];
const ryT = a => -(a + PI / 2);            // 箱の幅（x 軸）を円弧の接線へ向ける角度
const face = (dx, dz) => Math.atan2(dx, dz); // 人の正面を (dx, dz) の向きへ向ける角度
const fy = y => (typeof y === 'function' ? y : () => y);
const sector = (r0, r1, a0, a1, n) => arcPoly(cx, cz, r0, r1, a0, a1, n || Math.max(4, Math.ceil((a1 - a0) * r1 / 5)));
const circ = (x, z, r, n = 16) => ellipse(x, z, r, r, n);
const F1 = Q + 0.15;   // 実験棟の 1 階の床

// 三角形を集めて 1 つの形にする。各面は外向きの向き o を渡し、向きが逆なら頂点の順を入れ替える
function mk(THREE) {
  const v = [];
  const tri = (A, B, C, o) => {
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0) v.push(...A, ...C, ...B); else v.push(...A, ...B, ...C);
  };
  return { tri, quad: (A, B, C, D, o) => { tri(A, B, C, o); tri(A, C, D, o); }, geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g; } };
}
// 円弧の立体（半径 r0〜r1、角 a0〜a1、高さ y0〜y1。y は数か角度の関数）。底面は見えないので作らない
function solid(K, B, r0, r1, a0, a1, y0, y1, col, seg = 4) {
  const b = fy(y0), t = fy(y1), n = Math.max(2, Math.ceil((a1 - a0) * r1 / seg)), m = mk(K.THREE);
  for (let i = 0; i < n; i++) {
    const a = a0 + (a1 - a0) * i / n, c = a0 + (a1 - a0) * (i + 1) / n, h = (a + c) / 2;
    m.quad(P(r0, a, t(a)), P(r1, a, t(a)), P(r1, c, t(c)), P(r0, c, t(c)), [0, 1, 0]);
    m.quad(P(r1, a, b(a)), P(r1, c, b(c)), P(r1, c, t(c)), P(r1, a, t(a)), rad(h));
    m.quad(P(r0, a, b(a)), P(r0, c, b(c)), P(r0, c, t(c)), P(r0, a, t(a)), rad(h, -1));
  }
  m.quad(P(r0, a0, b(a0)), P(r1, a0, b(a0)), P(r1, a0, t(a0)), P(r0, a0, t(a0)), tan(a0, -1));
  m.quad(P(r0, a1, b(a1)), P(r1, a1, b(a1)), P(r1, a1, t(a1)), P(r0, a1, t(a1)), tan(a1));
  B.add(m.geo(), col);
}
// 円弧の縦の面 1 枚（s = 1 で外向き、-1 で広場向き）
function wall(K, B, r, a0, a1, y0, y1, col, s = 1, seg = 4) {
  const b = fy(y0), t = fy(y1), n = Math.max(1, Math.ceil((a1 - a0) * r / seg)), m = mk(K.THREE);
  for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * i / n, c = a0 + (a1 - a0) * (i + 1) / n; m.quad(P(r, a, b(a)), P(r, c, b(c)), P(r, c, t(c)), P(r, a, t(a)), rad((a + c) / 2, s)); }
  B.add(m.geo(), col);
}
// 夜の窓の明かり：長さ 3.2 m ごとに 65 % を点け、続く区間を 1 枚にまとめる
function windows(K, r, a0, a1, y0, y1, s, ok = () => true) {
  if (!K.night) return;
  const n = Math.max(1, Math.round((a1 - a0) * r / 3.2)); let run = -1;
  for (let i = 0; i <= n; i++) {
    const a = a0 + (a1 - a0) * i / n, on = i < n && K.rand() < 0.65 && ok(a + (a1 - a0) / n / 2);
    if (on && run < 0) run = i;
    if (!on && run >= 0) { wall(K, K.L, r, a0 + (a1 - a0) * run / n, a, y0, y1, ZONE_LIGHT.research, s, 6); run = -1; }
  }
}
// 円弧の道の点：a0〜a1 を約 step ごとに分け、分かれ道の角 extra を必ず点に含める
function arcPts(r, a0, a1, y, extra = [], step = 0.1) {
  const s = Math.sign(a1 - a0) || 1, n = Math.max(1, Math.ceil(Math.abs(a1 - a0) / step));
  const as = [...Array.from({ length: n + 1 }, (_, i) => a0 + (a1 - a0) * i / n), ...extra.filter(a => (a - a0) * s > 0.004 && (a1 - a) * s > 0.004)].sort((p, q) => (p - q) * s);
  return as.filter((a, i) => i === 0 || Math.abs(a - as[i - 1]) > 0.004).map(a => P(r, a, y));
}

export function build(K) {
  const { G, R, GC, L, THREE } = K, inside = K.view === 'research-inside' || K.view === 'labs';   // 研究室の中を見せる視点
  const small = (type, x, y, z, ry = 0) => { if (K.near(x, z)) K.prop(type, x, y, z, ry); };
  const at = (r, a) => arcPt(r, a);
  const seat = (x, y, z, rot, pose = 'stand') => ({ x, y, z, rot, pose });
  const sp = (r, a, y, rot, pose) => { const [x, z] = at(r, a); return seat(x, y, z, rot, pose); };
  const inward = a => face(-Math.cos(a), -Math.sin(a)), outward = a => face(Math.cos(a), Math.sin(a));
  // 利用位置を登録し、席の先頭 show 人に人形を置く（撮影の確認用。人形は登録した席にだけ置く）
  const use = (kind, seats, o = {}, show = seats.length, looks = []) => {
    K.spot(kind, seats, { access: { scope: 'all', dept: null, room: null }, ...o });   // access：入室できる範囲（3D の生活の約束。実際の権限とは別）
    seats.slice(0, show).forEach((s, i) => K.person(s.x, s.y + (s.pose === 'sit' ? 0.45 : 0), s.z, { pose: s.pose === 'sit' ? 'sit' : 'stand', ry: s.rot, ...(looks[i] || {}) }));
  };
  // 向き合う立ち話：各席を席の中心へ向ける
  const ring = seats => { const mx = seats.reduce((s, p) => s + p.x, 0) / seats.length, mz = seats.reduce((s, p) => s + p.z, 0) / seats.length; return seats.map(s => ({ ...s, rot: face(mx - s.x, mz - s.z) })); };
  const talk = (pts, y, o = {}, show = pts.length) => use('stand', ring(pts.map(([r, a]) => sp(r, a, y, 0))), { talk: 1.0, ...o }, show);
  // ベンチ（2 人掛け）と、その席に座る人
  const bench = (x, y, z, ry, n = 0) => { small('bench', x, y, z, ry); for (let i = 0; i < n; i++) { const lx = [-0.4, 0.4][i]; K.person(x + Math.cos(ry) * lx, y + 0.45, z - Math.sin(ry) * lx, { pose: 'sit', ry }); } };
  // 1 人で座る木の腰掛け（高さ 0.45 m）
  const stool = (x, y, z, w = 0.5) => { if (K.near(x, z)) K.box(G, x, z, w, w, y, y + 0.45, 0, MAT.wood); };
  const canopy = (r0, r1, a, w, y, B = G) => { const da = w / ((r0 + r1) / 2) / 2; solid(K, B, r0, r1, a - da, a + da, y, y + 0.35, MAT.white); solid(K, G, r0 + 0.2, r1 - 0.2, a - da + 0.01, a + da - 0.01, y - 0.06, y, MAT.wood); };
  // 円弧の面（半径 r、s = -1 で広場向き）のガラスの扉：白い枠・扉のガラス・サイン。夜は扉の中が光る
  const portal = (r, a, s, y = Q, w = 3.0) => {
    const ro = r + s * 0.3;
    if (K.near(...at(ro, a))) {
      for (const t of [-1, 1]) K.box(G, ...at(ro, a + t * (w / 2 + 0.2) / r), 0.4, 0.6, y, y + 2.8, ryT(a), MAT.white);
      K.box(G, ...at(ro + s * 1.2, a - (w / 2 + 1.4) / r), 0.9, 0.12, y, y + 2.2, ryT(a), MAT.white);   // 立てたサインの板
      K.box(G, ...at(ro + s * 1.16, a - (w / 2 + 1.4) / r), 0.6, 0.02, y + 1.5, y + 1.9, ryT(a), AWNING[5]);
    }
    K.box(G, ...at(ro, a), w + 0.8, 0.7, y + 2.8, y + 3.2, ryT(a), MAT.white);
    K.box(GC, ...at(r + s * 0.12, a), w, 0.1, y, y + 2.6, ryT(a), MAT.glassDeep);
    if (K.night) K.box(L, ...at(r + s * 0.06, a), w - 0.3, 0.04, y + 0.1, y + 2.4, ryT(a), ZONE_LIGHT.research);
  };
  // 入口の前の小さな広場（濃い縁の石畳の円）
  const apron = (x, z, r, y = Q) => { K.flat(G, circ(x, z, r + 0.4, 18), [], y + 0.09, MAT.pavingDark); if (K.near(x, z)) K.flat(G, circ(x, z, r, 18), [], y + 0.1, MAT.paving); };
  // 外から扉を通って中へ入る道（外の点 o、扉 d、中 i）
  const doorPath = (o, d, i) => { K.path([o, d], 'walk'); K.path([d, i], 'door'); };

  const J1 = [];   // 実験棟 1 階の廊下（半径 63）の分かれ道の角
  const JR = [];   // 中庭の散歩道（半径 55）の分かれ道の角
  const JV = [];   // 谷の散歩道（半径 74）の分かれ道の角
  const JO = [];   // 管制棟 1 階の廊下（半径 89）の分かれ道の角
  const innerJ = [];   // 交流棟の 2 段目のデッキ（半径 43.8）の分かれ道の角

  // ======================================================================
  // 交流棟（inner、3 階、屋上 = Q+12）：広場へ段々に下がる断面
  // ======================================================================
  {
    const { r0, r1, a0, a1 } = IN, LAND = [-2.2, -1.57, -0.9];
    // 1 階：学会ホールとカフェテリアの大きなガラス。2・3 階は外へ下がるほど広場側が低い
    solid(K, R, 40.6, 48.6, a0, a1, Q, Q + 3.4, MAT.glassPale);
    solid(K, R, 42.8, 48.6, a0 + 0.03, a1 - 0.03, Q + 4, Q + 7.4, MAT.glass);
    const W0 = -1.47, W1 = -1.2;   // 3 階の中が見えるガラスのラウンジ（広場側の面は南を向く）
    solid(K, R, 45.2, 48.6, a0 + 0.06, W0, Q + 8, Q + 11.4, MAT.glassDeep); solid(K, R, 45.2, 48.6, W1, a1 - 0.06, Q + 8, Q + 11.4, MAT.glassDeep);
    lounge(W0, W1);
    // 床の板（白、外へ出て庇になる）と木のデッキの段
    solid(K, R, 39.4, 49.6, a0 - 0.01, a1 + 0.01, Q + 3.4, Q + 4, MAT.white);
    solid(K, R, 42.4, 49.6, a0 + 0.02, a1 - 0.02, Q + 7.4, Q + 8, MAT.white);
    solid(K, R, 44.8, 49.6, a0 + 0.05, a1 - 0.05, Q + 11.4, Q + 12, MAT.white);
    K.flat(G, sector(39.7, 42.7, a0 + 0.01, a1 - 0.01), [], Q + 4.03, MAT.plank);
    K.flat(G, sector(42.7, 45.0, a0 + 0.04, a1 - 0.04), [], Q + 8.03, MAT.plank);
    // 屋上：人が歩ける庭園テラス（芝と木の通路）
    K.flat(G, sector(45.1, 49.3, a0 + 0.06, a1 - 0.06), [], Q + 12.03, MAT.lawn2);
    K.flat(G, sector(46.6, 47.8, a0 + 0.07, a1 - 0.07), [], Q + 12.06, MAT.plank);
    for (let a = a0 + 0.12; a < a1 - 0.1; a += 0.19) { const [x, z] = at(48.4, a); K.tree(x, Q + 12, z, 0.45, 'round'); }
    // 1 階の細い白い柱（ガラスの前、広場側）
    for (let a = a0 + 0.05; a < a1; a += 0.19) { const [x, z] = at(40.1, a); K.box(G, x, z, 0.3, 0.3, Q, Q + 3.4, ryT(a), MAT.white); }
    // 広場側の地面の木の段（客席。広場の段へ続く）
    for (const [ra, rb, a, b] of [[38, 39.3, -2.65, -2.3], [38, 39.3, -2.1, -1.7], [38, 39.3, -1.44, -1.02], [38, 39.3, -0.78, -0.5]]) {
      solid(K, G, ra, rb, a, b, Q, Q + 0.45, MAT.plank); solid(K, G, ra + 0.65, rb, a, b, Q + 0.45, Q + 0.9, MAT.plank);
      if (K.night) { wall(K, L, ra - 0.01, a, b, Q + 0.36, Q + 0.42, ZONE_LIGHT.footlight, -1, 8); wall(K, L, ra + 0.64, a, b, Q + 0.81, Q + 0.87, ZONE_LIGHT.footlight, -1, 8); }
    }
    // デッキどうしをつなぐ外階段（円弧に沿う）：地面→1 段目→2 段目
    for (const a of [-2.45, -1.2]) { const b = a + 9 / 38.7; K.stairs(G, P(38.7, a, Q), P(38.7, b, Q + 4), 1.8, MAT.paving, 0.3); K.path([P(37.4, a, Q), P(38.7, a, Q)]); K.path([P(38.7, a, Q), P(38.7, b, Q + 4)], 'stairs'); K.path([P(38.7, b, Q + 4), P(41.2, b, Q + 4)]); }
    for (const a of [-2.0, -0.75]) { const b = a + 9 / 41.6; K.stairs(G, P(41.6, a, Q + 4), P(41.6, b, Q + 8), 1.6, MAT.plank, 0.3); K.path([P(41.2, a, Q + 4), P(41.6, a, Q + 4)]); K.path([P(41.6, a, Q + 4), P(41.6, b, Q + 8)], 'stairs'); K.path([P(41.6, b, Q + 8), P(43.8, b, Q + 8)]); }
    K.path(arcPts(41.2, a0 + 0.04, a1 - 0.04, Q + 4, [-2.45 + 9 / 38.7, -1.2 + 9 / 38.7, -2.0, -0.75, ...LAND.map(a => a + 3.6 / 43 * 0.55)]));   // 1 段目のデッキ
    K.path(arcPts(43.8, a0 + 0.06, a1 - 0.06, Q + 8, [-2.0 + 9 / 41.6, -0.75 + 9 / 41.6, ...innerJ]));                                                  // 2 段目のデッキ
    K.path(arcPts(47.2, a0 + 0.08, a1 - 0.08, Q + 12, [...LAND, -2.35, -0.95]));                                                              // 屋上の木の通路
    // 半リングの橋の着く床（半径 40〜46、床 Q+12）と、下の階へ降りるガラスの階段室
    for (const a of LAND) {
      const da = 3.6 / 43, ac = a + da * 0.55;
      solid(K, R, 39.6, 46.2, a - da, a + da, Q + 11.4, Q + 12, MAT.white);
      K.flat(G, sector(39.9, 46, a - da + 0.01, a + da - 0.01, 6), [], Q + 12.03, MAT.plank);
      const [x, z] = at(41.6, ac);
      K.cyl(GC, x, z, 1.5, 1.5, Q + 4, Q + 11.4, 12, MAT.glassPale); K.cyl(G, x, z, 1.7, 1.7, Q + 11.4, Q + 12.1, 12, MAT.white);
      K.rail(G, [P(39.7, a - da, Q + 12), P(39.7, a - 0.06, Q + 12)], MAT.metal); K.rail(G, [P(39.7, a + 0.06, Q + 12), P(39.7, a + da, Q + 12)], MAT.metal);
      K.uplight(x, Q + 4, z, 1.6, 7, ZONE_LIGHT.research, 0.35); K.pool(...P(43, a, Q + 12).slice(0, 1), Q + 12, at(43, a)[1], 4, ZONE_LIGHT.research, 0.4);
      K.path([P(41.2, ac, Q + 4), P(41.6, ac, Q + 4)]); K.path([P(41.6, ac, Q + 4), P(41.6, ac, Q + 12)], 'stairs'); K.path([P(41.6, ac, Q + 12), P(43, a, Q + 12), P(47.2, a, Q + 12)]);
    }
    // 夜：窓の明かり（広場側と中庭側）と庇の下の間接照明。光のたまりは間隔と大きさを不ぞろいにする
    windows(K, 40.55, a0, a1, Q + 0.4, Q + 3.0, -1); windows(K, 42.75, a0 + 0.03, a1 - 0.03, Q + 4.4, Q + 7.0, -1); windows(K, 45.15, a0 + 0.06, a1 - 0.06, Q + 8.4, Q + 11.0, -1, a => a < W0 || a > W1);
    windows(K, 48.65, a0, a1, Q + 0.4, Q + 3.0, 1); windows(K, 48.65, a0 + 0.03, a1 - 0.03, Q + 4.4, Q + 7.0, 1); windows(K, 48.65, a0 + 0.06, a1 - 0.06, Q + 8.4, Q + 11.0, 1, a => a < W0 || a > W1);
    if (K.night) for (let a = a0 + 0.1; a < a1; a += 0.16 + K.rand() * 0.14) { const [x, z] = at(40.2, a); K.pool(x, Q, z, 2.2 + K.rand() * 1.8, ZONE_LIGHT.research, 0.22 + K.rand() * 0.18); if (K.rand() < 0.45) { const [x2, z2] = at(41, a + 0.08); K.pool(x2, Q + 4, z2, 2 + K.rand() * 1.2, ZONE_LIGHT.cafe, 0.3); } }
    // 入口（広場側 2 か所、南と南東を向く面）：ガラスの扉・白い枠・サイン・足元灯・ベンチ・前の小さな広場
    for (const a of [-2.2, -1.57]) {
      portal(40.6, a, -1); apron(...at(37.6, a), 2.4);
      const [bx0, bz0] = at(38.6, a + 0.085); bench(bx0, Q, bz0, ryT(a), a > -2 ? 1 : 0);
      for (const d of [-0.045, 0.045]) { const [bx, bz] = at(38.9, a + d); small('bollard', bx, Q, bz); K.pool(bx, Q + 0.09, bz, 1.3 + Math.abs(a) * 0.3, ZONE_LIGHT.footlight, 0.45); }
      doorPath(P(37.2, a, Q), P(40.2, a, Q), P(42.6, a, Q)); K.path([P(42.6, a, Q), P(44, a, Q)]);
    }
    K.path(arcPts(37.2, -2.45, -1.2, Q, [-2.2, -1.57]));                         // 交流棟の広場側の前の道（デッキの段の外側）
    K.path(arcPts(44, a0 + 0.05, a1 - 0.05, Q, [-2.2, -1.57]));                  // 1 階のホールの中の通路
    // 人：デッキの立ち話、2 段目のデッキのベンチ、屋上の立ち話と眺める人
    talk([[41, -1.34], [41.6, -1.31], [40.8, -1.29]], Q + 4, { id: 'research-deck-talk' });
    { const a = -1.885, [x, z] = at(43.9, a); bench(x, Q + 8, z, ryT(a), 2); }
    talk([[42.5, -1.58], [43.4, -1.55]], Q + 12);
    use('view', [sp(45.7, -1.3, Q + 12, inward(-1.3)), sp(45.7, -1.278, Q + 12, inward(-1.278))], { gaze: [CORE.x, CORE.y, CORE.z], id: 'research-roof-view' }, 1);
    { const [x, z] = at(48.7, -2.48); stool(x, Q + 12, z); use('solo', [seat(x, Q + 12, z, outward(-2.48), 'sit')], { gaze: [...P(75, -2.48, Q + 16)], id: 'research-roof-solo' }, 1); }
    person(47.2, { pose: 'walk', path: arcPts(47.2, -2.6, -1.7, Q + 12, [-2.35, -2.2]), speed: 0.8 });
    if (K.night) K.pool(...[at(41.2, -1.31)[0]], Q + 4, at(41.2, -1.31)[1], 3.5, ZONE_LIGHT.cafe, 0.4);
  }
  // 交流棟 3 階のガラスのラウンジの殻（広場側の面をガラスにして中を見せる）。中は間取りの担当が作る
  function lounge(w0, w1) {
    const F = Q + 8, Fy = Q + 11.4, sp2 = w1 - w0;
    const A = f => w0 + sp2 * f;
    wall(K, GC, 45.2, w0, w1, F, Fy, MAT.glassPale, -1, 3);
    solid(K, G, 48.9, 49.2, w0, w1, F, Fy, MAT.white);
    K.flat(G, sector(45.2, 48.9, w0, w1, 6), [], F + 0.03, MAT.plank);
    // 中の家具・利用位置・道は間取りの担当（floors.json・d/interior-spots.js）が作る
    if (K.night) { K.pool(...P(47, A(0.3), F + 0.06), 2.6, KL.k4000, 0.5); K.pool(...P(46.4, A(0.75), F + 0.06), 2.2, KL.k3500, 0.45); }
  }
  // 管制棟の東の端の 2 階の殻：端の面（南東を向く）と谷側の面をガラスにし、仕切りの壁と大きな画面を置く。中は間取りの担当が作る
  function opsRoom(aR, a1, fh) {
    const F = Q + fh, Fy = Q + 2 * fh - 0.5, am = (aR + a1) / 2, d = K.near(...at(89, am));
    const m = mk(THREE); m.quad(P(85, a1, F), P(93, a1, F), P(93, a1, Fy), P(85, a1, Fy), tan(a1)); GC.add(m.geo(), MAT.glassPale);
    wall(K, GC, 85, aR, a1, F, Fy, MAT.glassPale, -1, 3); wall(K, GC, 93, aR, a1, F, Fy, MAT.glassPale, 1, 3);
    const pw = mk(THREE); for (const [r0, r1, y0, y1] of [[85, 85.3, F, Fy], [86.9, 93, F, Fy], [85.3, 86.9, F + 2.2, Fy]]) pw.quad(P(r0, aR, y0), P(r1, aR, y0), P(r1, aR, y1), P(r0, aR, y1), tan(aR)); G.add(pw.geo(), MAT.white);
    if (K.night) K.pool(...P(89, am, F + 0.06), 3.4, ZONE_LIGHT.research, 0.45);
    if (d) {
      K.flat(G, sector(85, 93, aR, a1, 3), [], F + 0.03, MAT.paving);
      const [wx, wz] = at(89, aR + 0.003); K.box(G, wx, wz, 3.2, 0.06, F + 1.0, F + 2.5, -aR, MAT.metalDark);   // 仕切りの壁の大きな画面
      if (K.night) K.box(L, ...at(89, aR + 0.0035), 3.0, 0.02, F + 1.08, F + 2.42, -aR, ZONE_LIGHT.researchAccent);
    }
    // 中の家具・利用位置・道は間取りの担当が作る
  }
  function person(r, o) { const p = o.path[0]; K.person(p[0], p[1], p[2], o); }

  // ======================================================================
  // 実験棟（middle、5 階）：白い羽板・実験室のカプセル・のこぎり屋根。research-inside では北の部分を切断面にする
  // ======================================================================
  const CUT = [[-1.84, -1.57, 1], [-1.57, -1.24, 2]];   // [角 a0, a1, 見せる階]
  const inCut = a => inside && a > CUT[0][0] - 0.01 && a < CUT[1][1] + 0.01;
  {
    const { a0, a1 } = MID, top = Q + 20;
    const parts = inside ? [[a0, CUT[0][0], 5], ...CUT, [CUT[1][1], a1, 5]] : [[a0, a1, 5]];
    for (const [b0, b1, k] of parts) {
      if (k === 5) {
        solid(K, R, 60.6, 69.4, b0, b1, Q, top - 0.6, MAT.glass);
        for (let s = 1; s <= 4; s++) solid(K, R, 59.4, 70.6, b0, b1, Q + 4 * s - 0.6, Q + 4 * s, MAT.white);
        solid(K, R, 59.6, 70.4, b0, b1, top - 0.6, top, MAT.white);
      } else {
        // 切断面：見せる階 k の床まで閉じ、その上を取り除く（中は labFloor が作る）
        if (k > 1) { solid(K, R, 60.6, 69.4, b0, b1, Q, Q + 4 * (k - 1) - 0.6, MAT.glass); solid(K, R, 59.4, 70.6, b0, b1, Q + 4 * (k - 1) - 0.6, Q + 4 * (k - 1), MAT.white); }
        else solid(K, G, 59.4, 70.6, b0, b1, Q, Q + 0.15, MAT.white);
      }
    }
    // 白い羽板：1.2・1.2・3.6 m の間隔のリズム（両面）。見える 3 面だけを 1 つの形にまとめる
    const fins = mk(THREE);
    for (const [r, s] of [[70.15, 1], [59.85, -1]]) {
      let d = 0, i = 0;
      while (true) {
        const a = a0 + 0.02 + d / r; if (a > a1 - 0.02) break;
        if (!inCut(a)) {
          const da = 0.15 / r, ro = r + s * 0.4, y1 = top - 0.6;
          fins.quad(P(ro, a - da, Q), P(ro, a + da, Q), P(ro, a + da, y1), P(ro, a - da, y1), rad(a, s));
          for (const t of [-1, 1]) fins.quad(P(r - 0.4, a + t * da, Q), P(r + 0.4, a + t * da, Q), P(r + 0.4, a + t * da, y1), P(r - 0.4, a + t * da, y1), tan(a, t));
        }
        d += i++ % 3 === 2 ? 3.6 : 1.2;
      }
    }
    G.add(fins.geo(), MAT.white);
    // のこぎり屋根の天窓：高い側のガラスが東（角度の増える向き）を向く歯
    const m = mk(THREE), mg = mk(THREE);
    for (let a = a0 + 0.06; a + 0.07 < a1 - 0.04; a += 0.085) {
      if (inCut(a) || inCut(a + 0.07)) continue;
      const c = a + 0.07, h = 2.6, ra = 61.6, rb = 68.4;
      m.quad(P(ra, a, top), P(rb, a, top), P(rb, c, top + h), P(ra, c, top + h), [0, 1, 0]);
      m.tri(P(ra, a, top), P(ra, c, top), P(ra, c, top + h), rad(a, -1)); m.tri(P(rb, a, top), P(rb, c, top), P(rb, c, top + h), rad(a));
      mg.quad(P(ra, c, top), P(rb, c, top), P(rb, c, top + h - 0.2), P(ra, c, top + h - 0.2), tan(c));
      if (K.night && K.rand() < 0.65) { const ml = mk(THREE), c2 = c + 0.0015; ml.quad(P(ra + 0.4, c2, top + 0.3), P(rb - 0.4, c2, top + 0.3), P(rb - 0.4, c2, top + h - 0.5), P(ra + 0.4, c2, top + h - 0.5), tan(c)); L.add(ml.geo(), ZONE_LIGHT.research); }
    }
    G.add(m.geo(), MAT.white); GC.add(mg.geo(), MAT.glassDeep);
    // 実験室のカプセル：中庭側は 3・4 階、谷側は 5 階（高さ 15 m 以上）に張り出す
    const pod = (r, a, y) => {
      const [x, z] = at(r, a), g = new THREE.CapsuleGeometry(1.7, 4.2, 3, 10).rotateZ(PI / 2), gb = new THREE.CylinderGeometry(1.76, 1.76, 2.6, 10, 1, true).rotateZ(PI / 2);
      const mat = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ryT(a), 0)), new THREE.Vector3(1, 1, 1));
      G.add(g, MAT.white, mat); GC.add(gb, MAT.glassDeep, mat);
      const [nx, nz] = at((r + (r < 65 ? 60.6 : 69.4)) / 2, a); K.box(G, nx, nz, 2.4, Math.abs(r - 65) - 3.5, y - 1.1, y + 1.1, ryT(a), MAT.white);
      if (K.night) K.cyl(L, x, z, 0.4, 0.4, y - 0.15, y + 0.15, 6, ZONE_LIGHT.researchAccent);
    };
    for (const [a, y] of [[-2.35, Q + 10], [-2.05, Q + 14], [-1.12, Q + 10], [-0.78, Q + 14]]) if (!inside || a < -2.1 || a > -1.0) pod(58.2, a, y);   // 研究室を見せる視点では切断面の前のカプセルを外す
    for (const a of [-2.3, -1.0, -0.72]) pod(71.9, a, Q + 18);
    // 夜の窓の明かり（切断面の範囲を除く）
    for (let s = 1; s <= 5; s++) { const y0 = Q + 4 * (s - 1) + 0.5, y1 = y0 + 2.6; windows(K, 70.7, a0, a1, y0, y1, 1, a => !inCut(a)); windows(K, 59.3, a0, a1, y0, y1, -1, a => !inCut(a)); }
    // 中庭側の入口 2 か所（課題①）：南東（-2.45）と南（-1.78）を向く面に、庇・白い枠のガラスの扉・サイン・前の小さな広場
    for (const a of [-2.45, -1.78]) {
      if (!inCut(a)) canopy(56.4, 60.4, a, 7, Q + 3.4); portal(60.6, a, -1); apron(...at(56.6, a), 2.6);
      { const [bx, bz] = at(56.6, a - 0.075); bench(bx, Q, bz, ryT(a), a < -2 ? 2 : 0); const [cx2, cz2] = at(56.6, a + 0.075); bench(cx2, Q, cz2, ryT(a)); }
      for (const d of [-0.045, 0.045]) { const [bx, bz] = at(56.1, a + d); small('bollard', bx, Q, bz); }
      for (let j = 0; j < 5; j++) { const [bx, bz] = at(59.2, a + 0.1 + j * 0.016); small('bike', bx, Q, bz, ryT(a) + PI / 2); }
      const [px, pz] = at(58.2, a); K.pool(px, Q + 0.09, pz, a < -2 ? 4.6 : 3.6, ZONE_LIGHT.research, a < -2 ? 0.45 : 0.36); K.wash(...[at(60.3, a)[0], Q, at(60.3, a)[1]], 6, 3, ryT(a) + PI, ZONE_LIGHT.research, 0.3);
      // 入口の前は中庭の散歩道との交差点：立ち話の溜まり
      talk([[57.3, a + 0.03], [57.9, a + 0.044]], Q, { id: a < -2 ? 'research-crossing-lab-west' : 'research-crossing-lab-south' });
      doorPath(P(55, a, Q), P(60.2, a, Q), P(63, a, F1)); JR.push(a); J1.push(a);
    }
    // 上の階へ上がるガラスのエレベーターの塔（西 -2.25・東 -1.02、中庭側の外壁に付く）：1 階の廊下と、交流棟の橋（Q+12）・管制棟の橋（Q+16）の階をつなぐ
    for (const [ac, aIn, aOut] of [[-2.25, -2.35, -2.15], [-1.02, -0.95, -1.1]]) {
      const [tx, tz] = at(58.2, ac);
      K.cyl(GC, tx, tz, 1.2, 1.2, Q, top + 0.6, 10, MAT.glassPale); K.cyl(G, tx, tz, 1.4, 1.4, top + 0.6, top + 1.0, 10, MAT.white);
      if (K.night) K.uplight(tx, Q, tz, 1.25, 6, ZONE_LIGHT.research, 0.22);
      J1.push(ac); JR.push(ac);
      K.path([P(55, ac, Q), P(58.2, ac, Q)]); K.path([P(58.2, ac, Q), P(58.2, ac, Q + 12), P(58.2, ac, Q + 16)], 'stairs');
      for (const [y, y2] of [[Q, F1], [Q + 12, Q + 12], [Q + 16, Q + 16]]) K.path([P(58.2, ac, y), P(63, ac, y2)], 'door');
      K.path([P(59.4, aIn, Q + 12), P(63, ac, Q + 12)]); K.path([P(63, ac, Q + 16), P(70.6, aOut, Q + 16)], 'door');
    }
  }

  // 切断面の 1 階分の内部：中庭側に廊下、外側に部屋。全部の部屋の扉が廊下に面する（通り抜けの部屋を作らない）
  // 利用位置と道はどの視点でも登録し、形と人形は view=research-inside のときだけ作る
  function labFloor(b0, b1, F, k, draw) {
    const rc0 = 60.8, rw = k === 1 ? 64.0 : 63.4, rr = 69.4, H = 3.2, rcC = k === 1 ? 63 : 62.1, show = n => (draw ? n : 0);
    const aDoor = -1.78;   // 1 階の中庭側の入口
    if (draw) {
      K.flat(G, sector(60.6, 69.4, b0, b1, 8), [], F + 0.02, MAT.paving);
      K.flat(G, sector(rc0, rw - 0.1, b0, b1, 8), [], F + 0.04, MAT.pavingDark);
      // 外周の腰壁（窓のガラスは取り除いた）。1 階は入口の扉の幅だけ中庭側をあける
      solid(K, G, 69.4, 69.8, b0, b1, F, F + 1.0, MAT.white);
      if (k === 1) { solid(K, G, 60.2, 60.6, b0, aDoor - 1.6 / 60.4, F, F + 1.0, MAT.white); solid(K, G, 60.2, 60.6, aDoor + 1.6 / 60.4, b1, F, F + 1.0, MAT.white); }
      else solid(K, G, 60.2, 60.6, b0, b1, F, F + 1.0, MAT.white);
    }
    // 部屋の割り付け [角の割合 0〜1, 種類]。扉は廊下側の壁に幅 1.6 m
    const rooms = k === 1 ? [[0.46, 'robot'], [0.76, 'wet'], [1, 'meet']] : [[0.42, 'hr'], [0.72, 'lab'], [1, 'meet']];
    const doors = []; let s0 = b0;
    for (const [f, kind] of rooms) {
      const s1 = b0 + (b1 - b0) * f, glass = kind === 'meet', Bw = glass ? GC : G, cw = glass ? MAT.glassPale : MAT.white;
      const dm = (s0 + s1) / 2, dd = 0.8 / rw;    // 扉は部屋の真ん中
      if (draw) {
        if (s1 < b1 - 1e-6) { const [ax, az] = at(rw, s1), [bx, bz] = at(rr, s1); K.beam(Bw, ax, az, bx, bz, F, F + H, 0.2, cw); }
        solid(K, Bw, rw - 0.1, rw + 0.1, s0, dm - dd, F, F + H, cw); solid(K, Bw, rw - 0.1, rw + 0.1, dm + dd, s1, F, F + H, cw);
        solid(K, G, rw - 0.1, rw + 0.1, dm - dd, dm + dd, F + 2.2, F + H, MAT.white);   // 扉の上の垂れ壁
      }
      doors.push(dm); K.path([P(rcC, dm, F), P(rw - 0.4, dm, F)]); K.path([P(rw - 0.4, dm, F), P(rw + 1.0, dm, F)], 'door');
      furnish(kind, s0, s1, F, rw, draw, show);
      s0 = s1;
    }
    if (k === 1) {
      J1.push(...doors);
      // 2 階へ上がる階段：廊下の中庭側の帯（半径 60.9〜62.1）を、角 -1.68 から 2 階の床の端（-1.575）まで上がる
      if (draw) { K.stairs(G, P(61.5, -1.68, F), P(61.5, -1.575, Q + 4), 1.2, MAT.white, 0.3); K.rail(G, [P(62.15, -1.68, F + 0.1), P(62.15, -1.575, Q + 4)], MAT.metal); }
      J1.push(-1.68); K.path([P(63, -1.68, F), P(61.5, -1.69, F)]); K.path([P(61.5, -1.69, F), P(61.5, -1.575, Q + 4)], 'stairs'); K.path([P(61.5, -1.575, Q + 4), P(62.1, -1.56, Q + 4)]);
      // 廊下の立ち話（入口の近く）
      talk([[63.1, -1.815], [63.1, -1.8]], F, {}, show(2));
    } else {
      K.path(arcPts(rcC, b0 + 0.01, b1 - 0.01, F, [...doors, -1.56, -1.42]));
      // 廊下のコーヒーメーカー：中庭側の腰壁の前の台。汲む位置と、カップを持って立ち話する位置
      const ac = -1.42, [mx, mz] = at(61.0, ac);
      if (draw) { K.box(G, mx, mz, 1.4, 0.5, F, F + 0.9, ryT(ac), MAT.wood); K.box(G, mx, mz, 0.42, 0.36, F + 0.9, F + 1.35, ryT(ac), MAT.metalDark); if (K.night) K.box(L, ...at(61.2, ac), 0.12, 0.02, F + 1.1, F + 1.16, ryT(ac), ZONE_LIGHT.researchAccent); }
      use('stand', [sp(61.75, ac, F, inward(ac))], { id: 'research-coffee-maker', gaze: [mx, F + 1.1, mz] }, show(1));
      use('stand', ring([sp(62.8, ac - 0.017, F, 0), sp(62.8, ac + 0.0, F, 0)]), { id: 'research-corridor-talk', talk: 1.0, hold: 'cup', source: 'research-coffee-maker' }, show(2));
    }
    if (!draw) return;
    // 天井の照明の位置に床の光（間隔を不ぞろいにする）
    if (K.night) for (let a = b0 + 0.03; a < b1; a += 0.06 + K.rand() * 0.05) { const [x, z] = at(66 + K.rand() * 1.5, a); K.pool(x, F, z, 2.0 + K.rand(), ZONE_LIGHT.research, 0.42); }
    // 廊下を歩く人と清掃ロボット（青緑の円柱の胴と車輪）
    K.person(...P(rcC, b0 + 0.02, F), { pose: 'walk', path: arcPts(rcC, b0 + 0.02, b1 - 0.02, F), speed: 0.7, phase: k * 0.4 });
    const ar = b0 + (b1 - b0) * (k === 1 ? 0.7 : 0.55), rR = k === 1 ? 63.4 : 62.6, [x, z] = at(rR, ar);
    K.cyl(G, x, z, 0.32, 0.3, F + 0.12, F + 0.62, 10, STAFF.robot); K.cyl(G, x, z, 0.2, 0.2, F + 0.62, F + 0.7, 8, MAT.white);
    for (const s of [-1, 1]) { const [wx, wz] = at(rR + s * 0.3, ar); K.cyl(G, wx, wz, 0.12, 0.12, F, F + 0.24, 8, MAT.metalDark); }
  }
  // 部屋の家具と利用位置（作業の席は work、会議・面談の席は table）。部屋の中の道は扉から席の近くまで
  function furnish(kind, s0, s1, F, rw, draw, show) {
    const am = (s0 + s1) / 2, span = s1 - s0, dm = am;
    const screen = (r, a) => { if (!draw) return; const [x, z] = at(r, a); K.box(G, x, z, 0.7, 0.06, F + 0.85, F + 1.3, ryT(a), MAT.metalDark); if (K.night) { const [lx, lz] = at(r - 0.05, a); K.box(L, lx, lz, 0.62, 0.02, F + 0.89, F + 1.26, ryT(a), ZONE_LIGHT.researchAccent); } };
    const chair = (x, z) => { if (draw) K.box(G, x, z, 0.44, 0.44, F, F + 0.45, 0, MAT.wood); };
    K.path([P(rw + 1.0, dm, F), P(rw + 1.6, dm, F)]);
    if (kind === 'robot') {
      // ロボットの腕 2 台と作業台。研究員は作業台の手前で腕の動きを見る
      for (const f of [0.3, 0.7]) {
        const a = s0 + span * f, [x, z] = at(66.8, a), [tx, tz] = at(66.8, a + 0.022);
        if (draw) {
          K.box(G, tx, tz, 2.0, 1.4, F, F + 0.9, ryT(a), MAT.metal);
          K.cyl(G, x, z, 0.4, 0.35, F, F + 0.7, 8, MAT.metalDark);
          const j1 = [x, F + 2.1, z], j2 = [(x + tx) / 2, F + 2.5, (z + tz) / 2];
          K.seg(G, [x, F + 0.7, z], j1, 0.3, 0.3, AWNING[1]); K.seg(G, j1, j2, 0.26, 0.26, AWNING[1]); K.seg(G, j2, [tx, F + 1.2, tz], 0.18, 0.18, MAT.metalDark);
        }
        use('work', [sp(65.2, a + 0.012, F, outward(a))], { gaze: [tx, F + 1.0, tz] }, show(1));
        K.path([P(rw + 1.6, dm, F), P(65.2, a + 0.012, F)]);
      }
      screen(68.9, s0 + span * 0.5);
    } else if (kind === 'wet' || kind === 'lab') {
      // 実験台 2 列（白い台と金属の天板、上の棚）
      for (const r of [65.4, 67.8]) {
        if (!draw) break;
        const [x, z] = at(r, am), w = span * r - 2.4;
        K.box(G, x, z, w, 0.9, F, F + 0.88, ryT(am), MAT.white); K.box(G, x, z, w, 0.95, F + 0.88, F + 0.94, ryT(am), MAT.metal);
        K.box(GC, x, z, w - 0.4, 0.3, F + 1.5, F + 1.56, ryT(am), MAT.glassPale);
      }
      use('work', [sp(rw + 0.55, am - span * 0.2, F, outward(am))], { gaze: [...P(65.4, am - span * 0.2, F + 0.95)] }, show(1));
      use('work', [sp(66.6, am + span * 0.2, F, inward(am))], { gaze: [...P(65.4, am + span * 0.2, F + 0.95)] }, show(1));
      if (kind === 'lab') screen(68.9, am);
    } else if (kind === 'hr') {
      // 人事室：研究所の采配（仕事の割り振り・日程・進捗の確認・体制の見直し）を管理する部署。扉は廊下に面する
      // 外側の壁の大きな計画表：白い板に、日程の列（研究員ごとの割り振りの札）を貼る
      const aB0 = s0 + span * 0.08, aB1 = s0 + span * 0.62;
      if (draw) {
        solid(K, G, 69.0, 69.25, aB0, aB1, F + 0.9, F + 2.7, MAT.white);
        for (let row = 0; row < 4; row++) for (let c = 0; c < 9; c++) if ((row * 7 + c * 3) % 5 !== 0) {
          const a = aB0 + (aB1 - aB0) * (c + 0.5) / 9, [x, z] = at(68.95, a);
          K.box(G, x, z, (aB1 - aB0) * 69 / 9 * (0.45 + ((row + c) % 3) * 0.15), 0.03, F + 2.35 - row * 0.4, F + 2.6 - row * 0.4, ryT(a), AWNING[(row + c) % AWNING.length]);
        }
      }
      // 打ち合わせの机：人事 1 人と研究員 2 人
      const am2 = s0 + span * 0.36, [tx, tz] = at(66.2, am2);
      if (draw) { K.box(G, tx, tz, 2.4, 1.1, F + 0.72, F + 0.78, ryT(am2), MAT.wood); K.box(G, tx, tz, 2.0, 0.7, F, F + 0.72, ryT(am2), MAT.shade); }
      const hrSeats = [sp(64.9, am2, F, outward(am2), 'sit'), sp(67.5, am2 - 0.013, F, inward(am2), 'sit'), sp(67.5, am2 + 0.013, F, inward(am2), 'sit')];
      hrSeats.forEach(s => chair(s.x, s.z));
      use('table', hrSeats, { id: 'research-hr-desk', talk: 1.4 }, show(3), [{ shirt: STAFF.hr }]);
      // 計画表の前で日程を確かめる位置（人事のスタッフ）
      use('stand', [sp(68.0, s0 + span * 0.2, F, outward(s0 + span * 0.2))], { id: 'research-hr-board', gaze: [...P(69, s0 + span * 0.2, F + 1.8)] }, show(1), [{ shirt: STAFF.hr }]);
      K.path([P(rw + 1.6, dm, F), P(65.0, am2 - 0.03, F), P(68.0, s0 + span * 0.2, F)]);
      // 面談用の小部屋：部屋の中で、廊下から遠い隅を乳白ガラスと木の壁で仕切る（入口は人事室の中から。行き止まりの部屋）
      const m0 = s0 + span * 0.7, m1 = s1 - 0.004, rIn = 65.6, mm = (m0 + m1) / 2, [cx2, cz2] = at(67.6, mm), ad = m1 - span * 0.05;
      if (draw) {
        solid(K, GC, rIn - 0.06, rIn + 0.06, m0, m1 - span * 0.1, F, F + 2.6, MAT.glassPale);
        solid(K, G, rIn - 0.06, rIn + 0.06, m1 - span * 0.1, m1, F + 2.2, F + 2.6, MAT.wood);
        { const [ax, az] = at(rIn, m0), [bx, bz] = at(69.4, m0); K.beam(G, ax, az, bx, bz, F, F + 2.6, 0.12, MAT.wood); }
        K.cyl(G, cx2, cz2, 0.55, 0.55, F + 0.7, F + 0.75, 12, MAT.wood); K.cyl(G, cx2, cz2, 0.08, 0.08, F, F + 0.7, 6, MAT.metal);
      }
      const iv = [-1, 1].map(d => { const x = cx2 + Math.cos(mm + d * PI / 2) * 0.75, z = cz2 + Math.sin(mm + d * PI / 2) * 0.75; return seat(x, F, z, face(cx2 - x, cz2 - z), 'sit'); });
      iv.forEach(s => chair(s.x, s.z));
      use('table', iv, { id: 'research-hr-interview', talk: 1.5 }, show(2), [{ shirt: STAFF.hr }]);
      K.path([P(rw + 1.6, dm, F), P(64.8, ad, F)]); K.path([P(64.8, ad, F), P(66.4, ad, F)], 'door'); K.path([P(66.4, ad, F), P(66.8, mm, F)]);
      // 部屋の名札（扉の横）
      if (draw) { const [x, z] = at(rw - 0.1, s0 + span * 0.35); K.box(G, x, z, 0.6, 0.04, F + 1.6, F + 1.9, ryT(s0 + span * 0.35), AWNING[5]); }
    } else if (kind === 'meet') {
      // ガラスの会議室：丸い机と椅子 3 脚
      const [x, z] = at(66.6, am);
      if (draw) { K.cyl(G, x, z, 1.1, 1.1, F + 0.7, F + 0.76, 14, MAT.wood); K.cyl(G, x, z, 0.12, 0.12, F, F + 0.7, 6, MAT.metal); }
      const ms = [0, 2.1, 4.2].map(d => { const px = x + Math.cos(am + PI + d) * 1.5, pz = z + Math.sin(am + PI + d) * 1.5; return seat(px, F, pz, face(x - px, z - pz), 'sit'); });
      ms.forEach(s => chair(s.x, s.z));
      use('table', ms, { talk: 1.5 }, show(3));
      screen(68.9, am);
    }
  }
  for (const [b0, b1, k] of CUT) labFloor(b0, b1, k === 1 ? F1 : Q + 4, k, inside);

  // ======================================================================
  // 管制棟（outer）：波の屋根（6〜10 階）・二重のガラスの外皮・管制室の冠
  // ======================================================================
  {
    const { a0, a1 } = OUT, fh = OUT.fh;
    const H = a => fh * (8 + 2 * Math.cos(3 * PI * ((a - a0) / (a1 - a0) - 0.5)));   // 階数 6〜10 の高さ
    const top = a => Q + H(a), aP = (a0 + a1) / 2;
    // 1 階はピロティ（奥に下げたガラス）、2 階から上は本体
    solid(K, R, 86, 92, a0, a1, Q, Q + fh - 0.6, MAT.glass);
    const aR = a1 - 0.065;   // 東の端の 2 階は中が見える運用室
    solid(K, R, 85, 93, a0, aR, Q + fh, a => top(a) - 0.6, MAT.glassDeep, 4);
    solid(K, R, 85, 93, aR, a1, Q + 2 * fh - 0.5, a => top(a) - 0.6, MAT.glassDeep, 4);
    opsRoom(aR, a1, fh);
    solid(K, R, 84, 94, a0 - 0.005, a1 + 0.005, a => top(a) - 0.6, top, MAT.white, 4);   // 波の屋根
    K.flat(G, sector(86, 92, a0 + 0.02, a1 - 0.02), [], Q + 0.03, MAT.pavingDark);
    // 各階の床の板：その階より屋根が高い角度の範囲だけ
    for (let s = 1; s < 10; s++) {
      const y = Q + fh * s; let run = null;
      for (let i = 0; i <= 120; i++) {
        const a = a0 + (a1 - a0) * i / 120, ok = i < 120 && H(a) > fh * s + 1.2;
        if (ok && run === null) run = a;
        if (!ok && run !== null) { solid(K, G, 84.4, 93.6, run, a, y - 0.5, y, MAT.white, 7); run = null; }
      }
    }
    // 二重のガラスの外皮（谷側と北側、2 階から屋根の上まで）と谷側の白い方立て
    wall(K, GC, 82.8, a0, a1, Q + fh, a => top(a) + 0.4, MAT.glassPale, -1, 3);
    wall(K, GC, 95.2, a0, a1, Q + fh, a => top(a) + 0.4, MAT.glassPale, 1, 3);
    for (let a = a0 + 0.02; a < a1; a += 0.072) { const [x, z] = at(82.85, a); K.box(G, x, z, 0.25, 0.4, Q + fh - 0.5, top(a) + 0.4, ryT(a), MAT.white); }
    for (let a = a0 + 0.03; a < a1; a += 0.125) for (const r of [84.9, 93.1]) { const [x, z] = at(r, a); K.box(G, x, z, 0.5, 0.5, Q, Q + fh - 0.5, ryT(a), MAT.white); }
    // 管制室の冠：頂部のガラスの帯と白い庇
    const da = 0.17, cTop = Q + fh * 10 + 2.6;
    solid(K, GC, 85.6, 92.4, aP - da, aP + da, a => top(a) - 0.2, cTop, MAT.glassPale, 3);
    solid(K, R, 84.6, 93.4, aP - da - 0.02, aP + da + 0.02, cTop, cTop + 0.5, MAT.white, 3);
    if (K.night) { wall(K, L, 85.55, aP - da + 0.02, aP + da - 0.02, cTop - 2.2, cTop - 0.4, ZONE_LIGHT.researchAccent, -1, 6); }
    // データセンターの連絡橋の入口（角度 -0.85、外壁 94、床 Q+12.6）：白い枠とガラスの開口
    {
      const a = -0.85, dd = 3.6 / 95, y = Q + fh * 3;
      for (const s of [-1, 1]) solid(K, G, 93.6, 96.4, a + s * dd - 0.006, a + s * dd + 0.006, y - 0.6, y + 3.8, MAT.white);
      solid(K, G, 93.6, 96.4, a - dd - 0.006, a + dd + 0.006, y + 3.4, y + 4.0, MAT.white); solid(K, G, 93.6, 96.4, a - dd, a + dd, y - 0.6, y, MAT.white);
      wall(K, GC, 95.0, a - dd + 0.006, a + dd - 0.006, y, y + 3.4, MAT.glassDeep, 1, 2);
      if (K.night) { wall(K, L, 94.9, a - dd + 0.01, a + dd - 0.01, y + 0.1, y + 3.2, ZONE_LIGHT.research, 1, 2); const [x, z] = at(96, a); K.pool(x, y, z, 3, ZONE_LIGHT.research, 0.5); }
      K.path([P(89, a, y), P(94, a, y)]); K.path([P(94, a, y), P(96.4, a, y)], 'door');
    }
    // 夜の窓の明かり（2 階から屋根の下まで）
    for (let s = 2; s < 10; s++) { const y0 = Q + fh * (s - 1) + 0.6, y1 = y0 + 2.6; windows(K, 84.95, a0, a1, y0, y1, -1, a => H(a) > fh * s); windows(K, 93.05, a0, a1, y0, y1, 1, a => H(a) > fh * s); }
    // 谷側の入口（-1.95、南を向く面）：ガラスの扉・足元灯・庇の下の光
    {
      const a = -1.95; portal(86, a, -1);
      for (const d of [-0.04, 0.04]) { const [bx, bz] = at(83.4, a + d); small('bollard', bx, Q, bz); K.pool(bx, Q + 0.09, bz, 1.5, ZONE_LIGHT.footlight, 0.5); }
      const [px, pz] = at(85.5, a); K.pool(px, Q + 0.09, pz, 4.5, ZONE_LIGHT.research, 0.5); K.wash(...[at(86, a)[0], Q, at(86, a)[1]], 8, 3.4, ryT(a) + PI, ZONE_LIGHT.research, 0.3);
      talk([[84.2, a + 0.05], [84.9, a + 0.062]], Q);
      doorPath(P(74, a, Q), P(85.6, a, Q), P(89, a, Q)); JV.push(a); JO.push(a);
    }
    // 東の端の正面入口（課題①）：端の面は南東を向き、固定の視点の正面に見える。白い枠のガラスの扉・庇・前の広場
    {
      const a = a1, n = tan(a), r = 89, [ex, ez] = at(r, a), ryE = -a;   // ryE：箱の幅を半径の向きへ
      const o = (d, s = 0) => [ex + n[0] * d + Math.cos(a) * s, ez + n[2] * d + Math.sin(a) * s];
      if (K.near(ex, ez)) for (const s of [-1, 1]) K.box(G, ...o(0.5, s * 2.2), 0.6, 0.5, Q, Q + 3.2, ryE, MAT.white);
      K.box(G, ...o(1.4), 6.4, 2.8, Q + 3.2, Q + 3.6, ryE, MAT.white);              // 片持ちの庇
      K.box(GC, ...o(0.15), 3.6, 0.1, Q, Q + 2.8, ryE, MAT.glassDeep);
      if (K.night) { const p2 = o(2.2); K.box(L, ...o(0.1), 3.3, 0.04, Q + 0.1, Q + 2.6, ryE, ZONE_LIGHT.research); K.pool(p2[0], Q + 0.09, p2[1], 4.2, ZONE_LIGHT.research, 0.45); }
      const [qx, qz] = o(6.5); apron(qx, qz, 4.2);
      // 前の広場：データセンターの池を眺める位置と、2 人掛けのベンチ
      use('view', [seat(qx + 3.6, Q, qz + 0.6, face(1, -0.4)), seat(qx + 3.4, Q, qz + 1.8, face(1, -0.2))], { gaze: [116, 14, -78], id: 'research-dc-view' }, 1);
      bench(qx - 1.2, Q, qz + 3.4, PI / 4, 1);
      if (K.night) { small('bollard', qx + 3.9, Q, qz - 1.6); K.pool(qx + 3.9, Q + 0.09, qz - 1.6, 1.6, ZONE_LIGHT.footlight, 0.5); }
      const od = o(0.8); doorPath([qx, Q, qz], [od[0], Q, od[1]], P(89, a - 0.04, Q)); JO.push(a - 0.04);
      K.path([[qx, Q, qz], [89.5, Q, -63]]);   // データセンターの池の水辺の遊歩道へ
      eastPlaza = [qx, Q, qz];
    }
    // 管制棟の上の階：連絡橋（Q+16.8）の着く点。谷側の外皮の外にガラスのエレベーターの塔（-2.15・-1.1・-0.85）
    for (const ac of [-2.15, -1.1]) { K.path([P(70.6, ac, Q + 16), P(84, ac, Q + 16.8)], 'bridge'); K.path([P(84, ac, Q + 16.8), P(89, ac, Q + 16.8)], 'door'); }
    for (const [ac, ys] of [[-2.15, [Q + fh * 4]], [-1.1, [Q + fh * 4]], [-0.85, [Q + fh, Q + fh * 3]]]) {
      const [tx, tz] = at(81.6, ac), yT = ys[ys.length - 1] + 3.2;
      K.cyl(GC, tx, tz, 1.1, 1.1, Q, yT, 10, MAT.glassPale); K.cyl(G, tx, tz, 1.3, 1.3, yT, yT + 0.4, 10, MAT.white);
      JV.push(ac); JO.push(ac);
      K.path([P(74, ac, Q), P(81.6, ac, Q)]); K.path([P(81.6, ac, Q), ...ys.map(y => P(81.6, ac, y))], 'stairs');
      for (const y of [Q, ...ys]) K.path([P(81.6, ac, y), P(89, ac, y)], 'door');
    }
    K.path(arcPts(89, a0 + 0.06, a1 - 0.04, Q, JO));   // 1 階の通路
  }
  var eastPlaza;

  // ======================================================================
  // 空中連絡橋：交流棟→実験棟（床 Q+12）、実験棟→管制棟（床 Q+16→Q+16.8、モノレールの上 15 m 以上）
  // ======================================================================
  const bridge = (a, r0, r1, y0, y1, pause) => {
    const A = P(r0, a, y0), B = P(r1, a, y1), t = tan(a), off = (p, s, dy) => [p[0] + t[0] * s, p[1] + dy, p[2] + t[2] * s];
    K.seg(G, [A[0], y0 - 0.3, A[2]], [B[0], y1 - 0.3, B[2]], 3.6, 0.6, MAT.white);
    K.seg(G, off(A, 0, 0.02), off(B, 0, 0.02), 2.8, 0.06, MAT.plank);
    for (const s of [-1.65, 1.65]) K.seg(GC, off(A, s, 1.4), off(B, s, 1.4), 0.08, 2.6, MAT.glassPale);
    K.seg(G, off(A, 0, 2.85), off(B, 0, 2.85), 4.0, 0.3, MAT.white);
    if (K.night) for (const f of [0.3, 0.7]) { const r = r0 + (r1 - r0) * f, [x, z] = at(r, a); K.pool(x, y0 + (y1 - y0) * f, z, 1.8 + f, ZONE_LIGHT.research, 0.4); }
    if (y0 === Q + 12) K.path([P(r0 - 2.4, a, y0), P(r0, a, y0), P(r1, a, y1)], 'bridge');
    if (pause) {
      // 橋の途中の溜まり：幅 7 m の床、ベンチと植木鉢、立ち話の 2 人
      const rm = (r0 + r1) / 2, ym = (y0 + y1) / 2, da = 3.5 / rm;
      solid(K, G, rm - 3, rm + 3, a - da, a + da, ym - 0.6, ym, MAT.white); K.flat(G, sector(rm - 2.8, rm + 2.8, a - da + 0.005, a + da - 0.005, 4), [], ym + 0.03, MAT.plank);
      wall(K, GC, rm - 3, a - da, a + da, ym, ym + 1.1, MAT.glassPale, -1, 3); wall(K, GC, rm + 3, a - da, a + da, ym, ym + 1.1, MAT.glassPale, 1, 3);
      solid(K, G, rm - 3.4, rm + 3.4, a - da - 0.01, a + da + 0.01, ym + 2.85, ym + 3.15, MAT.white);
      for (const s of [-1, 1]) { const [x, z] = at(rm, a + s * da * 0.75); small('bench', x, ym, z, ryT(a) + PI / 2); const [px, pz] = at(rm + s * 2.2, a - da * 0.7); small('planter', px, ym, pz); }
      talk([[rm - 0.6, a + 0.006], [rm + 0.6, a - 0.004]], ym, { id: `research-bridge-talk-${y0 > Q + 13 ? 'high' : 'low'}` });
      if (K.night) { const [x, z] = at(rm, a); K.pool(x, ym, z, 3.4, ZONE_LIGHT.research, 0.55); }
    }
  };
  bridge(-2.35, 49.6, 59.4, Q + 12, Q + 12, false);
  bridge(-0.95, 49.6, 59.4, Q + 12, Q + 12, true);
  bridge(-2.15, 70.6, 84, Q + 16, Q + 16.8, false);
  bridge(-1.1, 70.6, 84, Q + 16, Q + 16.8, true);

  // ======================================================================
  // 研究所の正面玄関（site.js の ENTRANCE）：実験棟の西の端に付くガラスの吹き抜けのロビー、片持ちの白い曲面の庇、前庭の水盤と銘板
  // 局所の座標：u は正面（南東）、v は横（北東）。ロビーの中心 EC、横の半径 8 m・奥行の半径 5.5 m の楕円
  // ======================================================================
  const s2 = Math.SQRT1_2, EC = [-48, -31], LA = 8, LB = 5.5;
  const E = (u, v) => [EC[0] + s2 * (u + v), EC[1] + s2 * (u - v)];
  const E3 = (u, v, y = Q) => { const [x, z] = E(u, v); return [x, y, z]; };
  const se = (u, v, y, rot, pose) => { const [x, z] = E(u, v); return seat(x, y, z, rot, pose); };
  const ell = (u, v, a, b, n = 24) => ellipse(...E(u, v), a, b, n, -PI / 4);
  const ROT_F = PI / 4, ROT_B = -3 * PI / 4, RY_V = PI / 4, RY_U = -PI / 4;   // 南東を向く・北西を向く・箱の幅を v・u へ向ける
  const fineE = K.near(EC[0], EC[1], 16);
  const showE = n => (fineE ? n : 0);
  {
    // ---- ロビー：楕円のガラスの筒（高さ 7.2 m の吹き抜け）、白い基壇と屋根の輪、天窓
    const nE = fineE ? 32 : 20;
    const lob = ell(0, 0, LA, LB, nE);
    K.flat(G, lob, [], Q + 0.06, MAT.paving);
    if (fineE) K.slab(G, ell(0, 0, LA + 0.3, LB + 0.3, nE), [lob], Q, Q + 0.3, MAT.white);
    { const m = mk(THREE); for (let i = 0; i < nE; i++) { const [ax, az] = lob[i], [bx, bz] = lob[(i + 1) % nE], o = [(ax + bx) / 2 - EC[0], 0, (az + bz) / 2 - EC[1]]; m.quad([ax, Q + 0.3, az], [bx, Q + 0.3, bz], [bx, Q + 7.2, bz], [ax, Q + 7.2, az], o); } GC.add(m.geo(), MAT.glassPale); }
    K.slab(G, ell(0, 0, LA + 0.4, LB + 0.4, nE), [ell(0, 0, LA - 1.1, LB - 1.1, nE)], Q + 7.2, Q + 7.7, MAT.white);
    K.flat(GC, ell(0, 0, LA - 1.1, LB - 1.1, nE), [], Q + 7.6, MAT.glassPale);
    if (fineE) lob.forEach(([x, z], i) => { if (i % 2 === 0 && Math.abs(i - nE / 4) > 1.5) K.box(G, x, z, 0.14, 0.14, Q + 0.3, Q + 7.2, 0, MAT.white); });   // 細い白い方立て（扉の前を除く）

    // ---- 片持ちの白い曲面の庇：ロビーの正面の半分を包む三日月形。根元 Q+5.6 から先端へ反り上がり、先端ほど薄い
    {
      const nT = fineE ? 30 : 16, nR = fineE ? 4 : 2, t0 = -0.35, t1 = PI + 0.35;
      const ptAt = (th, rho) => {
        const c = Math.cos(th), s = Math.sin(th), nl = Math.hypot(c / LA, s / LB), nv = c / LA / nl, nu = s / LB / nl;
        const tau = Math.sin(PI * (th - t0) / (t1 - t0)) ** 0.5, w = (1.4 + 6.6 * Math.max(0, s) ** 1.2) * tau;
        const v = LA * c + nv * w * rho, u = LB * s + nu * w * rho, yT = Q + 5.6 + 1.0 * rho ** 1.6 * (w / 8), th2 = 0.75 - 0.5 * rho;
        return { u, v, yT, yB: yT - th2, nv, nu };
      };
      const m = mk(THREE), ml = K.night && fineE ? mk(THREE) : null;
      for (let i = 0; i < nT; i++) for (let j = 0; j < nR; j++) {
        const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => ptAt(t0 + (t1 - t0) * a / nT, b / nR));
        m.quad(...q.map(p => E3(p.u, p.v, p.yT)), [0, 1, 0]); m.quad(...q.map(p => E3(p.u, p.v, p.yB)), [0, -1, 0]);
        if (ml && j > 0 && j < Math.max(2, nR - 1)) ml.quad(...q.map(p => E3(p.u, p.v, p.yB - 0.03)), [0, -1, 0]);   // 下面の間接照明の帯
        if (j === nR - 1) { const [p, r2] = [q[3], q[2]], o = [s2 * (p.nu + p.nv), 0, s2 * (p.nu - p.nv)]; m.quad(E3(p.u, p.v, p.yB), E3(r2.u, r2.v, r2.yB), E3(r2.u, r2.v, r2.yT), E3(p.u, p.v, p.yT), o); }
      }
      G.add(m.geo(), MAT.white); if (ml) L.add(ml.geo(), KL.k4000);
      // 庇の下面の光が縁の外の床へこぼれる：縁に沿う光のたまり（大きさと強さを不ぞろいにする）
      if (K.night) for (const [th, r, k, c] of [[0.45, 2.6, 0.34, KL.k3500], [1.15, 4.2, 0.46, KL.k4000], [1.7, 3.4, 0.4, KL.k4000], [2.4, 3.9, 0.34, KL.k3500]]) { const p = ptAt(th, 1); K.pool(...E3(p.u + p.nu * 0.4, p.v + p.nv * 0.4, Q + 0.09), r, c, k); }
    }

    // ---- 正面の扉：白い枠とガラスの扉（ロビーの正面の中央）
    if (fineE) for (const t of [-1, 1]) K.box(G, ...E(LB + 0.1, t * 1.7), 0.35, 0.5, Q, Q + 3.1, RY_V, MAT.white);
    K.box(G, ...E(LB + 0.1, 0), 3.8, 0.6, Q + 3.1, Q + 3.5, RY_V, MAT.white);
    K.box(GC, ...E(LB + 0.05, 0), 3.0, 0.1, Q, Q + 2.9, RY_V, MAT.glassDeep);

    // ---- 前庭：石畳の楕円、水盤（石の縁と浅い水）、研究所の名前の低い石の銘板、駅の階段からの道、水辺への道
    K.flat(G, ell(9, -2.5, 11, 7, 28), [], Q + 0.07, MAT.paving);
    K.flat(G, ell(10.5, -1, 5.4, 2.9, 24), [], Q + 0.08, MAT.pavingDark);
    if (fineE) K.slab(G, ell(10.5, -1, 4.6, 2.1, 24), [ell(10.5, -1, 4.1, 1.6, 24)], Q, Q + 0.45, MAT.stone); else K.flat(G, ell(10.5, -1, 4.6, 2.1, 16), [], Q + 0.3, MAT.stone);
    K.flat(G, ell(10.5, -1, 4.1, 1.6, fineE ? 24 : 16), [], Q + 0.36, WC.mid);
    K.box(G, ...E(10.5, -8), 4.2, 0.7, Q, Q + 0.8, RY_V, MAT.stone); K.box(G, ...E(10.5, -8), 4.4, 0.8, Q + 0.8, Q + 0.9, RY_V, MAT.concrete);
    if (fineE) for (let i = 0; i < 7; i++) K.box(G, ...E(10.87, -9.5 + i * 0.5), 0.3, 0.04, Q + 0.3, Q + 0.62, RY_V, MAT.metalDark);   // 銘板の文字（金属の切り文字）

    // ---- ロビーの中：受付のカウンター、背の白い壁と木の板、待合いのベンチ、植木鉢
    if (fineE) {
      K.box(G, ...E(-1, 0), 3.8, 0.7, Q + 0.06, Q + 1.0, RY_V, MAT.white); K.box(G, ...E(-1, 0), 4.0, 0.8, Q + 1.0, Q + 1.08, RY_V, MAT.wood);
      K.box(G, ...E(-3.6, 0), 6.5, 0.3, Q + 0.06, Q + 4.2, RY_V, MAT.white); K.box(G, ...E(-3.43, 0), 4.6, 0.04, Q + 1.2, Q + 3.6, RY_V, MAT.wood);
      for (let i = 0; i < 4; i++) K.box(G, ...E(-3.4, -0.9 + i * 0.6), 0.36, 0.04, Q + 2.5, Q + 2.95, RY_V, MAT.metal);   // 研究所の名前の切り文字
      K.box(G, ...E(0.4, -5.25), 3.0, 0.6, Q + 0.06, Q + 0.4, RY_U, MAT.white); K.box(G, ...E(0.4, -5.25), 3.0, 0.6, Q + 0.4, Q + 0.45, RY_U, MAT.wood);
      for (const t of [-1, 1]) K.prop('planter', ...E3(4.0, t * 4.6), 0);
      // 新人の道の前庭の足元灯（不ぞろいの間隔）
      for (const [u, v] of [[4.5, -9.5], [6.2, -6.6], [12.3, -10.2]]) K.prop('bollard', ...E3(u, v), 0);
    }
    // 駅の階段の下からの道（石畳の帯）と、水辺の遊歩道への道
    const st = stationStairs();
    K.beam(G, st.east.bot[0], st.east.bot[2], ...E(6, -8), Q + 0.05, Q + 0.1, 3.2, MAT.paving);
    const PROM = [-58.3, Q, 4.8];
    K.beam(G, ...E(9, -11.5), PROM[0], PROM[2], Q + 0.04, Q + 0.08, 2.4, MAT.paving);
    // 植栽：前庭の西の花木、ロビーの裏の細長い木
    K.tree(...E3(10, -12.5), 0.8, 'blossom'); K.tree(...E3(-6, -9), 0.9, 'tall');

    // ---- 利用位置
    // 受付：中の人（人事・清掃ロボ・警備ロボのみ）の位置と、来訪者が立つ位置
    use('reception', [se(-1.85, -0.9, Q, ROT_F), se(-1.85, 0.9, Q, ROT_F)], { id: 'entrance-reception-staff', gaze: [...E3(-0.2, 0, Q + 1.4)], talk: 1.6, access: { scope: 'dept', dept: 'hr', room: 'research-lobby' } }, showE(1), [{ shirt: STAFF.hr }]);
    use('reception', [se(-0.25, -0.9, Q, ROT_B), se(-0.25, 0.9, Q, ROT_B)], { id: 'entrance-reception-visitor', gaze: [...E3(-1.85, 0, Q + 1.4)], talk: 1.6, access: { scope: 'visitor', dept: null, room: 'research-lobby' } }, showE(1));
    // 警備ロボの立つ位置：扉の両脇、庇の下
    use('stand', [se(6.7, -3.0, Q, ROT_F)], { id: 'entrance-guard-1', gaze: [...E3(11, -1, Q + 1)], access: { scope: 'personal', dept: 'security', room: 'research-entrance' } }, 0);
    use('stand', [se(6.7, 3.0, Q, ROT_F)], { id: 'entrance-guard-2', gaze: [...E3(11, -1, Q + 1)], access: { scope: 'personal', dept: 'security', room: 'research-entrance' } }, 0);
    // 待ち合わせ：銘板の前（駅から来る人を待つ）
    use('meet', [se(11.7, -7.0, Q, -PI / 4), se(11.75, -8.1, Q, -PI / 4 + 0.6), se(11.4, -9.3, Q, ROT_F + 0.3)], { id: 'entrance-meet', talk: 1.1 }, showE(2));
    // 水盤の前の 4 人掛けのベンチ（石の台に木の座面）。ロビーと水盤を向く
    if (fineE) { K.box(G, ...E(13.55, -1.5), 4.2, 0.55, Q, Q + 0.4, RY_V, MAT.stone); K.box(G, ...E(13.55, -1.5), 4.2, 0.55, Q + 0.4, Q + 0.45, RY_V, MAT.wood); }
    use('bench', [-3.0, -2.0, -1.0, 0.0].map(v => se(13.4, v, Q, ROT_B, 'sit')), { id: 'entrance-pool-bench', gaze: [...E3(0, 0, Q + 3)], talk: 0.9 }, showE(2));
    // ロビーの待合いのベンチ（3 人）
    use('bench', [-0.6, 0.4, 1.4].map(u => se(u, -4.95, Q, 3 * PI / 4, 'sit')), { id: 'entrance-lobby-bench', gaze: [...E3(-1, 0, Q + 1.2)], talk: 0.9, access: { scope: 'visitor', dept: null, room: 'research-lobby' } }, showE(1));
    // 前庭の分かれ道（駅・水辺・中庭・玄関の道が合う点）の溜まり
    use('stand', ring([se(7.6, -4.6, Q, 0), se(8.3, -3.8, Q, 0)]), { id: 'entrance-crossing', talk: 1.0 }, showE(2));

    // ---- 道：駅の階段の下と西の空中回廊の着地点から、前庭・玄関の扉・ロビー・受付・実験棟の 1 階の廊下まで
    const SWL = [SKY_WEST_END[0], STATION.floorY, SKY_WEST_END[1]], A1 = [-52, Q, -22.5], HUB = E3(7, -3.5), DOOR_O = E3(6.6, 0), DOOR_I = E3(4.4, 0);
    K.path([SWL, st.east.top], 'walk'); K.path([st.east.top, st.east.bot], 'stairs');
    K.path([SWL, st.west.top], 'walk'); K.path([st.west.top, st.west.bot], 'stairs');
    K.path([st.east.bot, A1, HUB, DOOR_O]);
    K.path([st.west.bot, [-63.5, Q, -25.5], A1]);
    K.path([DOOR_O, DOOR_I], 'door');
    K.path([DOOR_I, E3(1.8, 0), E3(0.35, 0), E3(0.8, 4.4), E3(0.3, 6.6)]);                       // ロビー：扉→受付の前→実験棟への出入口
    K.path([E3(0.3, 6.6), P(62.5, -2.6, F1)], 'door'); K.path([P(62.5, -2.6, F1), P(63, -2.56, F1)]);
    K.path([E3(1.8, 0), E3(0.6, -3.9)]);                                                          // 待合いのベンチへ
    K.path([HUB, E3(9, -11.5), PROM]);                                                            // 水辺の遊歩道へ
    K.path([DOOR_O, P(55, -2.69, Q)]);                                                            // 中庭の散歩道へ
    K.path([HUB, E3(11.7, -6.2)]); K.path([DOOR_O, E3(12.6, 2.4)]);                               // 待ち合わせの位置・水盤のベンチへ
    K.path([P(74, -2.6, Q), P(74, -2.66, Q), [-56, Q, -28], A1]);                                  // 谷の散歩道の西の端から
    JV.push(-2.6);
    // 新人：駅の階段の下から受付へ歩く研究員
    if (fineE) { K.person(...st.east.bot, { pose: 'walk', path: [st.east.bot, A1, HUB, DOOR_O, DOOR_I, E3(1.8, 0), E3(0.35, -0.9)], speed: 1.0 }); K.person(...SWL, { pose: 'walk', path: [SWL, st.east.top, st.east.bot, A1, HUB, E3(11.7, -6.2)], speed: 1.1, phase: 0.5 }); }

    // ---- 夜：庇の下面の間接照明（上で作った帯）と庇の下の床の光、ロビーの温白色〜白の光、水盤の水中の光、銘板を照らす光
    if (K.night) {
      for (const [u, v, r, k, c] of [[11.6, -7.6, 3.0, 0.38, KL.k3500], [7.0, -1.0, 2.2, 0.5, KL.k4000]]) K.pool(...E3(u, v, Q + 0.09), r, c, k);
      K.pool(...E3(0.6, -1.6, Q + 0.06), 5.6, KL.k4000, 0.55); K.pool(...E3(-1.2, 0.6, Q + 0.06), 2.6, KL.k5000, 0.5); K.pool(...E3(1.2, 4.6, Q + 0.06), 2.0, KL.k3500, 0.35);
      K.wash(...E3(-3.4, 0), 6.0, 4.0, RY_V, KL.k3500, 0.32);
      K.pool(...E3(10.5, -1, Q + 0.37), 4.2, ZONE_LIGHT.researchAccent, 0.32); if (fineE) for (const [u, v, r] of [[10.1, -3.3, 1.3], [11.1, 1.2, 1.0], [10.6, 2.4, 0.8], [9.9, -0.2, 0.7]]) K.pool(...E3(u, v, Q + 0.38), r, ZONE_LIGHT.researchAccent, 0.5);
      K.wash(...E3(10.9, -8), 4.2, 0.9, RY_V, KL.k3500, 0.35);
      if (fineE) for (const [u, v, r, k] of [[4.5, -9.5, 1.4, 0.45], [6.2, -6.6, 1.0, 0.5], [12.3, -10.2, 1.8, 0.35]]) K.pool(...E3(u, v, Q + 0.09), r, ZONE_LIGHT.footlight, k);
    }
  }
  // 駅の両側の階段（統括の plan-d.js の作り方と同じ計算）：上の端と下の端
  function stationStairs() {
    const rail = new THREE.CatmullRomCurve3(RAIL.map(([x, z]) => new THREE.Vector3(x, RAIL_Y, z)), true, 'centripetal');
    let u = 0, bd = 1e9; for (let i = 0; i <= 400; i++) { const p = rail.getPointAt(i / 400), d = (p.x - STATION.x) ** 2 + (p.z - STATION.z) ** 2; if (d < bd) { bd = d; u = i / 400; } }
    const t = rail.getTangentAt(u), f = STATION.floorY, nx = -t.z, nz = t.x, out = {};
    for (const s of [-1, 1]) {
      const ax = STATION.x + nx * s * (STATION.w / 2), az = STATION.z + nz * s * (STATION.w / 2), bx = ax + nx * s * 0.01 + t.x * 15, bz = az + nz * s * 0.01 + t.z * 15;
      out[s * nx > 0 ? 'east' : 'west'] = { top: [ax + nx * s * 1.6 + t.x * 2, f, az + nz * s * 1.6 + t.z * 2], bot: [bx + nx * s * 1.6, Q, bz + nz * s * 1.6] };
    }
    return out;
  }

  // ======================================================================
  // 円弧のあいだの地面
  // ======================================================================
  // 中庭（交流棟と実験棟のあいだ、半径 49〜60）：石畳・芝・水盤・木の列・散歩道（半径 55）・コーヒースタンド
  {
    const a0 = IN.a0, a1 = IN.a1;
    K.flat(G, sector(49.6, 60, a0, a1), [], Q + 0.05, MAT.paving);
    for (const [b0, b1] of [[-2.7, -2.4], [-2.1, -1.65], [-1.5, -1.3], [-0.9, -0.45]]) { K.flat(G, sector(50.2, 53.4, b0, b1), [], Q + 0.08, MAT.lawn); K.flat(G, sector(56, 59.4, b0 + 0.05, b1 - 0.05), [], Q + 0.08, MAT.lawn2); }
    // 水盤：石の縁と浅い水（交流棟の側へ寄せ、散歩道をあける）
    solid(K, G, 50.4, 53.2, -2.02, -1.7, Q, Q + 0.4, MAT.stone);
    K.flat(G, sector(50.8, 52.8, -2.0, -1.72), [], Q + 0.42, WC.mid);
    if (K.night) { const [x, z] = at(51.8, -1.86); K.pool(x, Q + 0.42, z, 4.2, ZONE_LIGHT.research, 0.25); }
    // 木の列（芝の上）。橋・カプセル・水盤・コーヒースタンド・入口を避ける
    for (let a = a0 + 0.05; a < a1; a += 0.075) {
      if (Math.abs(a + 2.35) < 0.05 || Math.abs(a + 0.95) < 0.06 || Math.abs(a + 1.86) < 0.18 || Math.abs(a + 1.25) < 0.08 || inCut(a) || inCut(a + 0.03)) continue;   // 研究室を見せる視点では切断面の前の木を外す
      const [x, z] = at(51.4, a); K.tree(x, Q, z, 0.75, a % 0.3 < 0.15 ? 'round' : 'blossom');
      const a2 = a + 0.03; if ((a * 100 | 0) % 2 && Math.abs(a2 + 2.45) > 0.13 && Math.abs(a2 + 1.78) > 0.13 && Math.abs(a2 + 1.25) > 0.13 && Math.abs(a2 + 2.25) > 0.06 && Math.abs(a2 + 1.02) > 0.06) { const [x2, z2] = at(58.2, a2); K.tree(x2, Q, z2, 0.8, 'tall'); }
    }
    // 水盤のまわりのベンチ（水盤を向く）と座る 1 人
    for (const a of [-1.98, -1.86, -1.74]) { const [x, z] = at(53.9, a); bench(x, Q, z, ryT(a), a === -1.86 ? 1 : 0); }
    // コーヒースタンド（角度 -1.25、交流棟の側）：白い円筒の売店、日よけ、カウンター。前で汲み、散歩道の外でカップを持って立ち話
    {
      const a = -1.25, [x, z] = at(51.6, a);
      K.cyl(G, x, z, 1.6, 1.6, Q, Q + 2.6, 14, MAT.white); K.cyl(G, x, z, 2.2, 2.0, Q + 2.6, Q + 3.0, 16, AWNING[2]); K.cyl(G, x, z, 1.7, 1.7, Q + 0.9, Q + 1.05, 14, MAT.wood);
      use('shop', [sp(53.7, a, Q, inward(a))], { id: 'research-coffee-stand', gaze: [x, Q + 1.1, z] }, 1);
      const [tx, tz] = at(56.9, -1.235); use('stand', ring([0, 2.1, 4.2].map(d => seat(tx + 0.6 * Math.cos(d), Q, tz + 0.6 * Math.sin(d), 0))), { id: 'research-coffee-talk', talk: 1.0, hold: 'cup', source: 'research-coffee-stand' });
      for (const d of [-0.08, 0.08]) { const [px, pz] = at(57.4, a + d); K.prop('parasol', px, Q, pz, 0); K.person(px + 0.75, Q + 0.45, pz, { pose: 'sit', ry: face(-1, 0) }); }
      if (K.night) { K.cyl(L, x, z, 1.65, 1.65, Q + 1.7, Q + 2.3, 14, ZONE_LIGHT.cafe); K.pool(x, Q + 0.09, z, 6, ZONE_LIGHT.cafe, 0.5); }
      JR.push(a, -1.235);
      K.path([P(55, a, Q), P(53.9, a, Q)]);
    }
    // 散歩道（半径 55）とそこを歩く研究員
    const ringPts = arcPts(55, -2.69, -0.45, Q, JR);
    K.path(ringPts);
    for (const ph of [0, 0.5]) K.person(...ringPts[0], { pose: 'walk', path: ringPts, speed: 0.9, phase: ph });
  }
  // 谷（実験棟と管制棟のあいだ、半径 70〜84）：モノレールの下。高さのある物を置かず、草地と平らな散歩道のみ
  K.flat(G, sector(70.6, 83.4, MID.a0, MID.a1), [], Q + 0.05, MAT.meadow);
  K.flat(G, sector(73.2, 74.8, MID.a0 + 0.02, MID.a1 - 0.02), [], Q + 0.08, MAT.paving);
  if (K.night) for (let a = MID.a0 + 0.1; a < MID.a1; a += 0.14 + K.rand() * 0.18) { const [x, z] = at(73.4 + K.rand() * 1.4, a); K.pool(x, Q + 0.09, z, 1.5 + K.rand() * 1.3, ZONE_LIGHT.footlight, 0.2 + K.rand() * 0.2); }
  // 一人の場所：谷の木の腰掛け（管制棟の外壁を向く）
  { const a = -2.3, [x, z] = at(72.2, a); stool(x, Q, z); use('solo', [seat(x, Q, z, outward(a), 'sit')], { id: 'research-valley-solo', gaze: [...P(84, a, Q + 6)] }, 1); }
  K.path(arcPts(74, MID.a0 + 0.02, MID.a1 - 0.02, Q, JV));
  // 外周（管制棟の北、半径 94〜100）：芝・木の列
  K.flat(G, sector(95.6, 99.6, OUT.a0, OUT.a1 - 0.12), [], Q + 0.05, MAT.lawn);
  for (let a = OUT.a0 + 0.04; a < OUT.a1 - 0.14; a += 0.06) { const [x, z] = at(98.2, a); K.tree(x, Q, z, 0.9, 'tall'); }
  // 円弧の西の端（玄関の前庭のまわり）と東の端の庭（芝・花木・寄り道の小道・一人の腰掛け）
  K.flat(G, sector(49.6, 80, -2.9, IN.a0 + 0.001), [], Q + 0.05, MAT.meadow);
  K.flat(G, sector(60, 84, MID.a1, -0.38), [], Q + 0.05, MAT.meadow);
  for (const [r, a] of [[64, -0.48], [74, -0.5], [80, -0.44], [70, -0.43]]) { const [x, z] = at(r, a); K.tree(x, Q, z, 0.9, r % 4 ? 'blossom' : 'round'); }
  { const [x, z] = at(60, -0.46); bench(x, Q, z, ryT(-0.46)); }
  {
    // 寄り道の小道：中庭の東の端から、花木の下を曲がりながら管制棟の東の広場へ
    const meander = [P(55, -0.45, Q), P(60.5, -0.4, Q), P(66, -0.47, Q), P(71, -0.41, Q), P(77, -0.47, Q), P(81, -0.6, Q), eastPlaza];
    for (let i = 1; i < meander.length; i++) K.beam(G, meander[i - 1][0], meander[i - 1][2], meander[i][0], meander[i][2], Q + 0.06, Q + 0.09, 1.4, MAT.paving);
    K.path(meander); K.path([P(74, MID.a1 - 0.02, Q), P(77, -0.47, Q)]);
    const [x, z] = at(68.4, -0.395); stool(x, Q, z); use('solo', [seat(x, Q, z, face(1, -0.2), 'sit')], { id: 'research-garden-solo', gaze: [116, 8, -78] }, 1);
    if (K.night) for (const [r, a, rr, k] of [[60.5, -0.4, 1.6, 0.3], [71, -0.41, 2.2, 0.22], [81, -0.6, 1.3, 0.35]]) { const [px, pz] = at(r, a); K.pool(px, Q + 0.09, pz, rr, ZONE_LIGHT.footlight, k); }
  }
  // 実験棟 1 階の廊下（半径 63）：玄関のロビーから東の端まで。入口・部屋の扉・階段・階段の塔が分かれる
  K.path(arcPts(63, -2.56, MID.a1 - 0.07, F1, J1));
}
