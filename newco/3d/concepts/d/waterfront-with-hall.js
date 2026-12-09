// D 案：湖と東の水辺（文化・観光）（担当 waterfront）
// 範囲：湖の人工樹木の島と湖の中、湖の南岸（z > 80）、北東の運河の東岸（x > 106）、広場の東のテラス（x 50〜100、z -30〜28）
// 作る物：人工樹木 7 本と高さ 16 m の空中の散歩道（螺旋階段）、島へ渡る歩道橋、島の売店とテーブル・ベンチ、
// 福利厚生棟（文化ホールの 1 階、4 部屋）、水族館（白い 3 段の曲面の棟・水辺のガラスの遊歩道・湖の底の水中トンネル）、水上レストラン、文化ホール（床の板をずらして重ねた楕円の棟）、
// 湖へ下る野外シアター、観覧車、温泉とサウナ・足湯、運動広場とキャラクター競技場（空中の輪）、広場の東のテラス（屋台・芝の段・木陰のベンチ）、南岸と南東の公園
// 研究員が使う場所：施設ごとに 立ち話・複数人のベンチ・向かい合うテーブル・待ち合わせ・寄り道の小道・眺める場所・一人の場所・偶然出会う交差の溜まり を K.spot と K.path で登録する。
// 静的な研究員の人形（K.person）は登録した席にだけ置く
import * as THREE from 'three';
import { M, Batch } from './kit.js';
import * as S from './site.js';
import { MAT, LEAF, BLOSSOM, AWNING, SHIRT, WATER as WC, K as KL, ZONE_LIGHT } from './palette.js';

const { Q, TAU } = S;
const PI = Math.PI;
const face = (dx, dz) => Math.atan2(dx, dz);   // 研究員の正面を (dx, dz) へ向ける ry

export function build(K) {
  const { G, R, GC, GW, L } = K, night = K.night;
  const circ = (x, z, r, n = 24) => S.ellipse(x, z, r, r, n);
  const dim = (c, k) => new THREE.Color(c).multiplyScalar(k);
  let sh = 0; const shirt = () => SHIRT[(sh++ * 5) % SHIRT.length];
  const P = (x, y, z, o = {}) => K.person(x, y, z, { shirt: shirt(), ...o });
  // 道の登録：4 m より長い区間は点を足して分ける（席から最も近い道の点を 6 m 以内にする）。地上の道は木を散らす範囲から外す
  const Kp = (pts, type = 'walk') => {
    const o = [pts[0]];
    for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 4); for (let k = 1; k <= n; k++) o.push(a.map((v, j) => v + (b[j] - v) * k / n)); }
    for (const q of o) { q[0] += 0.013; q[2] += 0.007; }   // 床の板の継ぎ目（三角形の辺の上）に点が乗らないようにわずかにずらす
    K.path(o, type); if (type === 'walk' || type === 'door') for (const q of o) EX.push([q[0], q[2], 2.5]);
  };
  const walk = (pts, speed = 0.9, phase = 0) => P(pts[0][0], pts[0][1], pts[0][2], { pose: 'walk', path: pts, speed, phase });
  // 地面の帯（石畳の道）：区間ごとに水平の四角 1 枚（三角形 2 枚）
  const band = (ax, az, bx, bz, y, w, col) => { const l = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / l * w / 2, nz = (bx - ax) / l * w / 2; K.flat(G, [[ax + nx, az + nz], [bx + nx, bz + nz], [bx - nx, bz - nz], [ax - nx, az - nz]], [], y, col); };
  const path2 = (pts, y, w, col) => { for (let i = 1; i < pts.length; i++) band(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], y + 0.03, w, col); };
  // 利用位置の登録。seats は [x, y(床), z, rot, pose]。先頭の who 席にだけ研究員の人形を置く
  const use = (kind, id, seats, o = {}, who = 0) => {
    const s = seats.map(([x, y, z, rot, pose = 'stand']) => ({ x, y, z, rot, pose }));
    K.spot(kind, s, { id: 'lake-' + id, access: { scope: 'all', dept: null, room: null }, ...o });   // 水辺の場所はすべて全研究員の共用
    s.slice(0, who).forEach((t, k) => P(t.x, t.y, t.z, { pose: t.pose === 'sit' ? 'sit' : 'stand', ry: t.rot, talk: !!o.talk && kind !== 'bench' && k % 2 === 0 }));
  };
  // 立ち話：n 人が中心を向く（隣との距離 1.0〜1.1 m）
  const talkAt = (id, x, y, z, n, who = n, a0 = 0.3) => {
    const r = n === 2 ? 0.55 : 0.62;
    use('stand', id, Array.from({ length: n }, (_, k) => { const a = a0 + k / n * TAU; return [x + r * Math.cos(a), y, z + r * Math.sin(a), face(-Math.cos(a), -Math.sin(a))]; }), { talk: 1.1 }, who);
  };
  // ベンチ（統括の台本が座面の ±0.4 m を利用位置にする）。座る人は ry と同じ向き
  const bench = (x, y, z, ry, who = 0) => { K.prop('bench', x, y, z, ry); for (let k = 0; k < who; k++) { const lx = k ? 0.4 : -0.4; P(x + Math.cos(ry) * lx, y, z - Math.sin(ry) * lx, { pose: 'sit', ry }); } };
  // パラソルの机（向かい合う 2 席、席は机の中心から ±0.75 m）
  const parasol = (x, y, z, ry, who, color) => { K.prop('parasol', x, y, z, ry, { color }); for (let k = 0; k < who; k++) { const lx = k ? -0.75 : 0.75; P(x + Math.cos(ry) * lx, y, z - Math.sin(ry) * lx, { pose: 'sit', ry: ry + (k ? PI / 2 : -PI / 2) }); } };
  // 道：石畳を描いて登録する。pts は [x, z]
  const walkway = (pts, w, col = MAT.paving, y = Q) => { path2(pts, y + 0.05, w, col); Kp(pts.map(([x, z]) => [x, y, z]), 'walk'); };
  // 細い光の帯（縦の薄い面、1 区間 2 枚の三角形）。pts は [x, y, z]、h は高さ
  const strip = (B, pts, h, col) => {
    const v = []; for (let i = 1; i < pts.length; i++) { const a = pts[i - 1], b = pts[i]; const f = (b[2] - a[2]) - (b[0] - a[0]) > 0; const [p, q] = f ? [b, a] : [a, b]; v.push(...p, ...q, q[0], q[1] + h, q[2], ...p, q[0], q[1] + h, q[2], p[0], p[1] + h, p[2]); }   // 面の表を画面の手前（南東）へ向ける
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); B.add(g, col);
  };
  // 寄り道の飛び石（幅 1 m の石を 1.2 m おき）。全景では細い帯 1 本
  const stones = (pts, y = Q) => {
    Kp(pts.map(([x, z]) => [x, y, z]), 'walk');
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1], [bx, bz] = pts[i], l = Math.hypot(bx - ax, bz - az);
      if (!K.near(ax, az, 20)) { band(ax, az, bx, bz, y + 0.07, 0.5, MAT.pavingDark); continue; }
      for (let d = 0.6; d < l; d += 1.2) K.box(G, ax + (bx - ax) * d / l, az + (bz - az) * d / l, 0.9, 0.6, y + 0.03, y + 0.08, -Math.atan2(bz - az, bx - ax), MAT.pavingDark);
    }
  };
  // 木を散らす：範囲 [x0,z0,x1,z1] に n 本。水辺の遊歩道・建物の周り（EX）を避ける
  const EX = [];
  const keepOut = S.offset(S.WATER, S.PROMENADE_W + 1.5);
  const free = (x, z) => S.inside(S.offset(S.SITE, -3), x, z) && !S.inside(keepOut, x, z) && !EX.some(([a, b, r]) => Math.hypot(x - a, z - b) < r);
  const scatter = (x0, z0, x1, z1, n, kinds = ['round', 'round', 'tall', 'blossom']) => {
    for (let i = 0, k = 0; i < n * 6 && k < n; i++) { const x = x0 + K.rand() * (x1 - x0), z = z0 + K.rand() * (z1 - z0); if (!free(x, z)) continue; K.tree(x, Q, z, 0.7 + K.rand() * 0.45, kinds[k % kinds.length]); EX.push([x, z, 4]); k++; }
  };

  // ======================================================================
  // 地面：区域の草地（意図のない空き地を残さない）。道・広場・庭はこの上に重ねる
  // ======================================================================
  const EAST = [[124.5, -44], [163, -44], [166.5, 0], [166, 40], [162, 86], [150, 101], [132, 110], [100, 112.5], [64, 113], [61, 96],
    [66, 93], [74, 89], [83, 83], [91, 75.5], [97, 66], [101, 58], [104, 49], [107, 41], [110, 32], [113, 24], [116, 13], [118.5, 0], [121, -14], [122, -24], [124, -36]];
  K.flat(G, EAST, [], Q + 0.02, MAT.meadow);
  const SOUTH = [[-43, 79], [-36, 83.5], [-28, 87.5], [-20, 90], [-10, 93], [0, 95], [10, 96.5], [30, 97], [50, 95.5], [61, 96], [64, 113], [-44, 113.5]];
  K.flat(G, SOUTH, [], Q + 0.02, MAT.meadow);

  // ======================================================================
  // 人工樹木の林：島に 5 本、南西の岸に 2 本。高さ 14〜34 m。幹は縦庭園、白い枝、白い傘
  // モノレール（島の南 z ≈ 62〜70、高さ 10.5〜14 m）の上と横へ枝と傘を出さない（島の木の傘は z ≤ 62）
  // 夜：幹は光らせない。足元は根元の台の縁の低い光の帯と地面の光のたまり、樹冠は枝の付け根の器具から傘の裏を暖かい白で弱く照らす（縁は光らせない）
  // ======================================================================
  const TREES = [[-15, 51, 30], [-4, 45, 34], [6, 48, 24], [-10, 56.5, 17], [4.5, 55, 14], [-30, 97, 26], [-14, 104, 19]];
  TREES.forEach(([x, z, h], ti) => {
    const RB = ti < 5 ? R : G;   // 水面に映すのは島の木のみ（岸の木の写しは敷地の縁の外に出る）
    const y0 = Q, Ru = h * 0.28, yb = y0 + h * 0.6, yu = y0 + h * 0.88, yt = y0 + h;
    K.cyl(RB, x, z, 2.6, 1.45, y0, y0 + 2.4, 8, MAT.white);                       // 根元の白い台（中に昇降機の入口）
    K.cyl(RB, x, z, 1.3, 0.95, y0 + 2.4, yb + 1, 7, LEAF[4]);                     // 縦庭園の幹
    const yE = r => yu + (r / Ru - 0.3) / 0.7 * (yt - 0.5 - yu);                 // 傘の下面の高さ（中心からの距離 r）
    for (let k = 0; k < 5; k++) {                                                // 枝 5 本：幹の上から傘の下面へ
      const a = k / 5 * TAU + h, r = Ru * (k % 2 ? 0.8 : 0.62);
      K.seg(G, [x, yb, z], [x + r * Math.cos(a), yE(r), z + r * Math.sin(a)], 0.42, 0.42, MAT.white);
    }
    K.cyl(RB, x, z, Ru * 0.3, Ru, yu, yt - 0.5, 10, MAT.white);                    // 白い傘（下は逆さの円錐）
    K.cyl(G, x, z, Ru, Ru * 0.55, yt - 0.5, yt, 10, MAT.white);                   // 傘の上面のふくらみ
    K.flat(G, circ(x, z, 4.4, 8), [circ(x, z, 2.6, 6)], y0 + 0.05, MAT.lawn2);  // 根元の植え込み
    EX.push([x, z, 6]);
    if (night) {
      const v = [0.34, 0.24, 0.3, 0.2, 0.26, 0.3, 0.22][ti];                    // 木ごとに強さを変える
      L.add(new THREE.CylinderGeometry(2.56, 2.56, 0.07, 8, 1, true), dim(ZONE_LIGHT.tree, 0.75), M(x, y0 + 0.24, z));   // 根元の台の縁の低い光の帯
      K.pool(x, y0, z, 4.2 + (ti % 3) * 0.8, ZONE_LIGHT.tree, v);                                                        // 地面の柔らかい光のたまり
      L.add(new THREE.CylinderGeometry(1.1, 1.1, 0.14, 6, 1, true), dim(ZONE_LIGHT.tree, 0.8), M(x, yb + 0.25, z));       // 枝の付け根の器具
      // 傘の裏：内側（0.31〜0.84 Ru）の面を暖かい白で淡く上げる。縁（0.84 Ru より外）は照らさない
      const ya = yE(Ru * 0.31) - 0.07, yc = yE(Ru * 0.84) - 0.07;
      L.add(new THREE.CylinderGeometry(Ru * 0.84, Ru * 0.31, yc - ya, 8, 1, true), dim(ZONE_LIGHT.tree, 0.34), M(x, (ya + yc) / 2, z));
    }
  });
  // 空中の散歩道（高さ 16 m）：3 本の木（30・34・24 m）を幹の踊り場で結ぶ。白い桁と木の床、両側のガラスの手すり
  const YS = Q + 16;
  const sky = S.path([[-15, 51], [-10.5, 46.5], [-4, 45], [1.5, 45.2], [6, 48]], 6);
  for (let i = 1; i < sky.length; i++) {
    const [ax, az] = sky[i - 1], [bx, bz] = sky[i], l = Math.hypot(bx - ax, bz - az), nx = (bz - az) / l * 1.35, nz = -(bx - ax) / l * 1.35;   // 手すりの間 2.7 m
    K.beam(G, ax, az, bx, bz, YS - 0.55, YS - 0.05, 2.9, MAT.white); K.beam(G, ax, az, bx, bz, YS - 0.05, YS, 2.6, MAT.plank);
    for (const s of [-1, 1]) {   // 手すりは幹の踊り場（半径 3.4 m）の中に入れない
      let p0 = [ax + s * nx, az + s * nz], p1 = [bx + s * nx, bz + s * nz];
      for (const [tx, tz] of [[-15, 51], [-4, 45], [6, 48]]) {
        const ins = q => Math.hypot(q[0] - tx, q[1] - tz) < 3.4, i0 = ins(p0), i1 = ins(p1);
        if (i0 && i1) { p0 = null; break; }
        if (i0 || i1) { const [pi, po] = i0 ? [p0, p1] : [p1, p0]; let lo = 0, hi = 1; for (let k = 0; k < 20; k++) { const m = (lo + hi) / 2; if (ins([pi[0] + (po[0] - pi[0]) * m, pi[1] + (po[1] - pi[1]) * m])) lo = m; else hi = m; } const q = [pi[0] + (po[0] - pi[0]) * hi, pi[1] + (po[1] - pi[1]) * hi]; if (i0) p0 = q; else p1 = q; }
      }
      if (p0) K.beam(GC, p0[0], p0[1], p1[0], p1[1], YS, YS + 1.1, 0.06, MAT.glassPale);
    }
    if (night && i % 3 === 1) K.pool((ax + bx) / 2, YS, (az + bz) / 2, 2.0 + i * 0.12, KL.k3000, 0.2);
  }
  // 幹の踊り場（半径 3.4 m）：ガラスの手すりは散歩道と階段の取り付く向きを空ける（gaps は x 軸から z 軸への角度）
  const HX = { x: -15, z: 51, r: 4.2, a0: -0.49, turn: -8.3 };   // 上端は散歩道の床の下を外れた向き（-2.5 rad）   // 木 0 の幹を巻く螺旋階段（地上 → 踊り場）
  const aEnd = HX.a0 + HX.turn;
  const deckRing = (x, z, gaps) => {
    const g = gaps.map(a => ((a % TAU) + TAU) % TAU).sort((p, q) => p - q);
    g.forEach((a, k) => {
      const a1 = a + 0.42, a2 = (k + 1 < g.length ? g[k + 1] : g[0] + TAU) - 0.42;
      if (a2 > a1) GC.add(new THREE.CylinderGeometry(3.4, 3.4, 1.1, Math.max(2, Math.round((a2 - a1) * 2)), 1, true, PI / 2 - a2, a2 - a1), MAT.glassPale, M(x, YS + 0.55, z));
    });
  };
  for (const [x, z, gaps] of [[-15, 51, [-0.785, aEnd]], [-4, 45, [2.915, 0.036]], [6, 48, [-2.584]]]) {
    K.cyl(G, x, z, 3.4, 3.4, YS - 0.55, YS, 10, MAT.white); K.flat(G, circ(x, z, 3.2, 10), [], YS + 0.01, MAT.plank);
    deckRing(x, z, gaps);
  }
  // 螺旋階段：幹 0 のまわりを 1.2 周して 16 m 上がる（段の高さ 0.2 m、踏面 約 0.33 m）。白い外側の桁、幹から出る白い腕で支える
  const hp = Array.from({ length: 17 }, (_, i) => { const a = HX.a0 + HX.turn * i / 16; return [HX.x + HX.r * Math.cos(a), Q + (YS - Q) * i / 16, HX.z + HX.r * Math.sin(a)]; });
  const hNear = K.near(HX.x, HX.z, 20);
  for (let i = hNear ? 1 : 2; i < hp.length; i += hNear ? 1 : 2) K.stairs(G, hp[i - (hNear ? 1 : 2)], hp[i], 1.3, MAT.plank, 0.2);   // 全景は 2 区間を 1 枚にする
  if (hNear) K.ribbon(G, hp.map((p, i) => { const a = HX.a0 + HX.turn * i / 16; return [HX.x + 4.9 * Math.cos(a), p[1] - 0.15, HX.z + 4.9 * Math.sin(a)]; }), 0.1, 0.45, MAT.white);
  for (let i = 2; i < 16; i += 4) { const a = HX.a0 + HX.turn * i / 16; K.seg(G, [HX.x + Math.cos(a), hp[i][1] - 0.55, HX.z + Math.sin(a)], [HX.x + 3.55 * Math.cos(a), hp[i][1] - 0.5, HX.z + 3.55 * Math.sin(a)], 0.2, 0.2, MAT.white); }
  if (K.near(HX.x, HX.z)) K.rail(G, hp.map((p, i) => { const a = HX.a0 + HX.turn * i / 16; return [HX.x + 4.8 * Math.cos(a), p[1], HX.z + 4.8 * Math.sin(a)]; }), MAT.wood);
  Kp(hp, 'stairs');
  // 螺旋の上端と幹 0 の踊り場（半径 3.4 m）をつなぐ木の床（幅 1.6 m）
  const hl = r => [HX.x + r * Math.cos(aEnd), YS, HX.z + r * Math.sin(aEnd)];
  { const [x0, , z0] = hl(3.1), [x1, , z1] = hl(4.9); K.beam(G, x0, z0, x1, z1, YS - 0.3, YS, 1.6, MAT.plank); }
  // 散歩道の道：螺旋の上端 → 幹 0 の踊り場 → 幹 1 の南（幹を避ける）→ 幹 2 の踊り場
  const skyWay = [hp[16], hl(2.8), [-14.43, YS, 48.46], [-12.6, YS, 48.6], [-10.5, YS, 46.5], [-7.31, YS, 45.77], [-4, YS, 47.3], [-0.6, YS, 45.12], [1.5, YS, 45.2], [3.11, YS, 46.2]];   // 散歩道の床の中心線と、幹を避けた踊り場の上
  Kp(skyWay, 'skywalk');
  walk(skyWay, 0.7); walk(skyWay.slice().reverse(), 0.6, 0.45);
  {  // 幹 1 の踊り場の立ち話（散歩道の途中で立ち止まる 2 人、間 1.1 m）
    const c = [-4 + 2.6 * Math.cos(0.8), 45 + 2.6 * Math.sin(0.8)], t = [-Math.sin(0.8) * 0.55, Math.cos(0.8) * 0.55];
    use('stand', 'sky-landing', [[c[0] + t[0], YS, c[1] + t[1], face(-t[0], -t[1])], [c[0] - t[0], YS, c[1] - t[1], face(t[0], t[1])]], { talk: 1.1 }, 2);
  }

  // ======================================================================
  // 島の地面：芝、島の中の道（石畳 幅 1.8 m）、寄り道の飛び石、水中トンネルの出口の小さなガラスの棟、売店と向かい合うテーブル、木陰のベンチ
  // 道の網：橋の端 BE → 南の芝の縁（木 3 の南）→ 交差の溜まり C → 北東の眺めの場所。C から売店・螺旋階段の下・トンネルの入口へ枝が出る
  // ======================================================================
  K.flat(G, S.offset(S.GROVE, -2.5), [], Q + 0.03, MAT.lawn);
  const BE = [-21, 58.2], Cj = [-4, 52.2];
  const isl = [BE, [-15.5, 59.6], [-10, 60.6], [-5.6, 57.9], Cj, [2, 47.6], [2.5, 44.6]];
  walkway(isl, 1.8);
  walkway([Cj, [-8.5, 51], [-10, 49.3], [hp[0][0], hp[0][2]]], 1.6);              // 売店の前を通って螺旋階段の下へ
  walkway([Cj, [-2.6, 55]], 1.6); Kp([[-2.6, Q, 55], [-2, Q, 56.2], [-2, Q, 58.2]], 'door');  // 水中トンネルの棟の入口
  stones([[-18.2, 58.9], [-20, 55.5], [-19.5, 53.9]]);                             // 寄り道：橋の端から西の芝の一人の場所へ
  K.flat(G, circ(Cj[0], Cj[1], 2.4, 14), [], Q + 0.085, MAT.pavingDark);           // 偶然出会う交差の溜まり
  walk(isl.map(([x, z]) => [x, Q, z]), 0.8, 0.2);
  GC.add(new THREE.CylinderGeometry(2.3, 2.3, 2.7, 12, 1, true, PI + 0.42, TAU - 0.84), MAT.glassPale, M(-2, Q + 1.35, 58.5));   // 北の入口（幅 1.9 m）を空けたガラスの筒 K.cyl(G, -2, 58.5, 2.9, 2.9, Q + 2.7, Q + 3.0, 14, MAT.white);
  // 売店（コーヒーと軽食）：白い円筒、木のカウンター、差し色の日よけ。カウンターは南を向く
  K.cyl(G, -10, 47.2, 1.4, 1.4, Q, Q + 2.5, 12, MAT.whiteWarm); K.cyl(G, -10, 47.2, 1.9, 1.9, Q + 2.5, Q + 2.75, 12, MAT.white);
  K.box(G, -10, 48.55, 2.0, 0.5, Q, Q + 1.0, 0, MAT.wood); K.seg(G, [-10, Q + 2.45, 48.9], [-10, Q + 2.1, 49.8], 2.6, 0.08, AWNING[2]);
  K.spot('shop', [{ x: -10, y: Q, z: 49.4, rot: PI, pose: 'stand' }], { id: 'island-kiosk', gaze: [-10, Q + 1.1, 48.55], access: { scope: 'all', dept: null, room: null } });
  // 向かい合うテーブル（長さ 1.6 m、高さ 0.72 m、間 1.4 m）。売店で汲んだコーヒーを持つ
  const T4 = [-6.8, 48.6];
  if (K.fine) { K.box(G, T4[0], T4[1], 1.6, 0.8, Q + 0.68, Q + 0.72, 0, MAT.wood); K.box(G, T4[0], T4[1], 0.2, 0.2, Q, Q + 0.68, 0, MAT.metal); for (const s of [-1, 1]) K.box(G, T4[0], T4[1] + s * 0.7, 1.6, 0.35, Q + 0.4, Q + 0.45, 0, MAT.wood); }
  use('table', 'island-table', [[T4[0] - 0.4, Q, T4[1] - 0.7, 0, 'sit'], [T4[0] + 0.4, Q, T4[1] + 0.7, PI, 'sit'], [T4[0] + 0.4, Q, T4[1] - 0.7, 0, 'sit'], [T4[0] - 0.4, Q, T4[1] + 0.7, PI, 'sit']], { talk: 1.4, hold: 'cup', source: 'island-kiosk' }, K.fine ? 2 : 0);
  if (K.fine) K.prop('cafeTable', -1.3, Q, 48.2, 0);
  // 木陰の複数人のベンチ（木 3 の傘の下）
  bench(-13.6, Q, 57.4, 0, 2); bench(-7.6, Q, 53.4, face(1, -0.2), 1);
  // 芝の上で一人で座る場所（西の端、湖と橋を見る）
  use('solo', 'island-lawn', [[-19.5, Q + 0.03, 53.6, face(-1, 0.1), 'sit']], { gaze: [-35, Q + 1, 52] }, 1);
  // 水を眺める場所（北東の縁、広場と研究棟を見る）：木の床の小さな台と手すり
  K.flat(G, S.ellipse(2.5, 43.4, 2.6, 1.4, 12), [], Q + 0.09, MAT.plank);
  if (K.fine) K.rail(G, [[0, Q, 42.6], [2.5, Q, 42.1], [5, Q, 42.6]], MAT.wood);
  use('view', 'island-north', [[1.9, Q, 43.2, PI, 'lean'], [3.1, Q, 43.3, PI, 'lean']], { gaze: [10, Q + 1.2, 30] }, 1);
  // 偶然出会う交差の溜まり C の立ち話、橋の島側の待ち合わせ
  use('stand', 'island-junction', [[-1.5, Q, 52.3, face(-0.4, 1)], [-1.9, Q, 53.3, face(0.4, -1)]], { talk: 1.1 }, 2);
  use('meet', 'island-bridgehead', [[-18.8, Q, 57.0, face(-1, 0.3)], [-18.1, Q, 56.5, face(-1, 0.3)]], { gaze: [-30, Q + 2, 63] }, 1);
  K.tree(8, Q, 51.5, 0.55, 'blossom');
  if (night) {   // 島の地面の光：売店は電球色で強め、交差の溜まりと橋の端は弱く小さく、北東の眺めの場所は暗いまま（湖を見るため）
    K.pool(-10, Q, 49.6, 3.4, ZONE_LIGHT.cafe, 0.42); L.add(new THREE.CylinderGeometry(1.92, 1.92, 0.08, 12, 1, true, -0.9, 1.8), ZONE_LIGHT.cafe, M(-10, Q + 2.45, 47.2));
    K.pool(Cj[0], Q, Cj[1], 2.2, ZONE_LIGHT.street, 0.22); K.pool(-19.4, Q, 57.6, 1.7, ZONE_LIGHT.footlight, 0.3); K.pool(T4[0], Q, T4[1], 1.8, ZONE_LIGHT.cafe, 0.26);
  }

  // ======================================================================
  // 人工樹木の島へ渡る歩道橋：西岸の遊歩道 (-46.5, 70.5) から島の西の端 BE (-21, 58.2) へ、長さ約 28.5 m
  // 平面は南へふくらむ曲線、断面は中央が高い弧（床の上面の最高 4.3 m）。木の床、白い細い桁、両側に白い細い曲線のアーチ（最高 5.9 m）
  // 水上バスの道と交わる中央（x ≈ -33）で床の下面は水面から 3.7 m。モノレールの下（x ≈ -27）で床は 3.6 m、アーチは 4.7 m（軌道の下面 8.4 m）
  // 途中（約 0.4 の位置）の南側に、水面近く（0.95 m）へ下りる階段と踊り場、湖を眺めるベンチ。夜は手すりの下の足元の光の帯
  // ======================================================================
  {
    const A = [-46.5, 70.5], C = [-32.5, 67.2], N = 10, H = 2.7, iL = 5;   // iL：踊り場の取り付く点
    const bz = (t, i) => (1 - t) ** 2 * A[i] + 2 * (1 - t) * t * C[i] + t * t * BE[i];
    const bp = Array.from({ length: N + 1 }, (_, i) => [bz(i / N, 0), bz(i / N, 1)]);
    const bs = [0]; for (let i = 1; i <= N; i++) bs.push(bs[i - 1] + Math.hypot(bp[i][0] - bp[i - 1][0], bp[i][1] - bp[i - 1][1]));
    const BL = bs[N], dY = s => Q + H * Math.sin(PI * s / BL);
    const deck = bp.map(([x, z], i) => [x, dY(bs[i]), z]);                                   // 床の上面
    const nS = i => { const a = bp[Math.max(0, i - 1)], b = bp[Math.min(N, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };   // 南側の法線
    const off = (p, n, d, dy = 0) => [p[0] + n[0] * d, p[1] + dy, p[2] + n[1] * d];
    const at = u => { const s = u * BL; let i = 1; while (i < N && bs[i] < s) i++; const f = (s - bs[i - 1]) / (bs[i] - bs[i - 1]), p = [0, 1, 2].map(k => deck[i - 1][k] + (deck[i][k] - deck[i - 1][k]) * f); return [p, nS(i)]; };
    K.ribbon(G, deck.map(p => [p[0], p[1] - 0.04, p[2]]), 2.8, 0.08, MAT.plank);                       // 木の床
    K.ribbon(G, deck.map(p => [p[0], p[1] - 0.36, p[2]]), 3.1, 0.56, MAT.white);                       // 白い細い桁（床の下の薄い箱）
    const arch = Array.from({ length: 9 }, (_, k) => { const u = 0.1 + 0.8 * k / 8, [p, n] = at(u); return [p, n, 2.4 * Math.sin(PI * k / 8)]; });   // 踊り場への階段の口で床から 2.2 m 上
    for (const s of [-1, 1]) K.ribbon(G, arch.map(([p, n, h]) => off(p, n, s * 1.8, h)), 0.14, 0.14, MAT.white);   // 弓は桁の外（1.8 m）に出し、階段の口の上を空ける
    if (K.near(-34, 66)) {   // 吊り材と手すり（ズームのみ）。南側の手すりは踊り場への階段の口を空ける
      for (const [p, n, h] of arch.slice(1, -1)) for (const s of [-1, 1]) { if (s > 0 && Math.hypot(p[0] - deck[iL][0], p[2] - deck[iL][2]) < 1.6) continue;   // 階段の口の吊り材は省く
      const q = off(p, n, s * 1.8); K.cyl(G, q[0], q[2], 0.03, 0.03, q[1], q[1] + h, 4, MAT.white); }
      K.rail(G, deck.map((p, i) => off(p, nS(i), -1.3)), MAT.wood);
      K.rail(G, deck.slice(0, iL).map((p, i) => off(p, nS(i), 1.3)), MAT.wood); K.rail(G, deck.slice(iL + 1).map((p, i) => off(p, nS(i + iL + 1), 1.3)), MAT.wood);
    }
    Kp(deck, 'bridge');
    walk(deck, 0.8, 0.3);
    // 水面へ下りる踊り場：階段（17 段）と木の床の台、湖を眺めるベンチ
    const d6 = deck[iL], n6 = nS(iL), YL = 0.95, top = off([d6[0] - n6[1] * 0.4, d6[1], d6[2] + n6[0] * 0.4], n6, 1.5), bot = off(d6, n6, 6.6, YL - d6[1]);
    K.stairs(G, top, bot, 1.4, MAT.plank, 0.2);
    for (const s of [-1, 1]) { const t = [n6[1] * s * 0.75, -n6[0] * s * 0.75]; K.seg(G, [top[0] + t[0], top[1] - 0.3, top[2] + t[1]], [bot[0] + t[0], bot[1] - 0.3, bot[2] + t[1]], 0.1, 0.45, MAT.white); }
    const pc = off(d6, n6, 8.35, YL - d6[1]), tg = [n6[1], -n6[0]];   // 踊り場の中心と、橋に沿う向き
    K.box(G, pc[0], pc[2], 4.2, 3.5, YL - 0.3, YL, Math.atan2(n6[0], n6[1]), MAT.plank);
    for (const [a, b] of [[-1.7, 1.4], [1.7, 1.4], [-1.7, -1.4], [1.7, -1.4]]) { const q = off(off(pc, tg, a), n6, b); K.cyl(G, q[0], q[2], 0.16, 0.16, -2.4, YL - 0.3, 5, MAT.woodDark); }
    if (K.near(pc[0], pc[2])) K.rail(G, [off(off(pc, tg, -2), n6, -1.6, 0), off(off(pc, tg, -2), n6, 1.65, 0), off(off(pc, tg, 2), n6, 1.65, 0), off(off(pc, tg, 2), n6, -1.6, 0)], MAT.wood);
    const bc = off(pc, n6, 1.0);
    bench(bc[0], YL, bc[2], face(n6[0], n6[1]), 1);
    const vq = off(off(pc, tg, 1.6), n6, 1.2);
    use('view', 'bridge-landing', [[vq[0], YL, vq[2], face(n6[0], n6[1]), 'lean']], { gaze: [pc[0] + n6[0] * 20, 1.2, pc[2] + n6[1] * 20] }, 0);
    Kp([d6, top, bot, off(pc, n6, 0.2)], 'stairs');
    if (night) {
      for (const s of [-1, 1]) strip(L, deck.filter((p, i) => i % 2 === 0).map((p, k) => off(p, nS(k * 2), s * 1.22, 0.2)), 0.09, ZONE_LIGHT.footlight);   // 手すりの下の足元の光
      const [m1] = at(0.27), [m2] = at(0.7), [m0] = at(0.5);
      K.pool(m1[0], m1[1], m1[2], 2.3, ZONE_LIGHT.footlight, 0.26); K.pool(m2[0], m2[1], m2[2], 1.6, ZONE_LIGHT.footlight, 0.18);
      K.pool(m0[0], S.WL, m0[2], 4.5, ZONE_LIGHT.footlight, 0.06);                                    // 水面に落ちる弱い光
      K.pool(pc[0], YL, pc[2], 3.0, KL.k2700, 0.36);
    }
  }

  // ======================================================================
  // 水族館：南岸の白い 3 段の曲面の棟（各段の床の板が庇、間にガラスの帯、屋上は芝）。文化施設なので夜は温白色
  // ======================================================================
  const AQ = [25, 20], arcA = (r0, r1, a0, a1, n = 9) => S.arcPoly(AQ[0], AQ[1], r0, r1, a0, a1, n);
  for (let i = 0; i < 3; i++) {
    const r0 = 78.5 + i * 2.8, r1 = 91.5 - i * 0.8, a0 = 1.40 + i * 0.05, a1 = 1.83 - i * 0.045, y = Q + i * 3.8;
    K.slab(GC, arcA(r0 + 0.7, r1 - 0.7, a0 + 0.008, a1 - 0.008), [], y, y + 3.2, MAT.glassPale);   // ガラスの帯
    K.slab(G, arcA(r1 - 3.2, r1 - 0.6, a0 + 0.008, a1 - 0.008), [], y, y + 3.2, MAT.white);       // 陸側の白い壁（水槽の裏）
    K.slab(G, arcA(r0, r1, a0, a1), [], y + 3.2, y + 3.8, MAT.white);                             // 床の板（庇）
    K.flat(G, arcA(r0 + 0.4, i === 2 ? r1 - 0.4 : r0 + 3.3, a0 + 0.01, a1 - 0.01), [], y + 3.82, MAT.lawn2);   // 屋上の芝
    if (night) for (let k = 0; k < 5; k++) if ((k + i) % 3 !== 2) {   // ガラスの内側の明かり（6〜7 割）
      const b0 = a0 + (a1 - a0) * k / 5, b1 = b0 + (a1 - a0) / 5 - 0.006;
      K.slab(L, arcA(r0 + 1.1, r0 + 1.3, b0, b1, 4), [], y + 0.3, y + 2.9, ZONE_LIGHT.culture);
    }
  }
  K.slab(G, arcA(81, 86.5, 1.46, 1.77), [], Q + 0.3, Q + 2.9, WC.mid);            // 1 階の大水槽（ガラス越しに見える水）
  // 入口（東の端）：丸い庇と 2 本の柱、扉
  K.cyl(G, 43.5, 103, 3.8, 3.8, Q + 3.3, Q + 3.7, 18, MAT.white); K.cyl(G, 43.5, 103, 3.4, 3.4, Q + 3.25, Q + 3.3, 18, MAT.wood);
  for (const dz of [-2.4, 2.4]) K.cyl(G, 45.5, 103 + dz, 0.15, 0.15, Q, Q + 3.3, 6, MAT.metal);
  K.box(G, 41.4, 103, 0.2, 1.8, Q, Q + 2.2, 1.4, MAT.woodDark);
  if (night) { K.pool(43.5, Q, 103, 5, ZONE_LIGHT.culture, 0.46); K.box(L, 43.5, 103, 3.2, 3.2, Q + 3.2, Q + 3.24, 0, ZONE_LIGHT.culture); }
  // 水族館の前の広場：石畳、丸い水盤。立ち話・ベンチ・パラソルの机・入口の待ち合わせ・水盤の縁の一人の席・南の公園への交差の溜まり・裏の寄り道
  K.flat(G, S.ellipse(53, 103, 9.5, 7.5, 28), [], Q + 0.04, MAT.paving);
  K.flat(G, S.ellipse(53, 103, 9.5, 7.5, 28), [S.ellipse(53, 103, 9.0, 7.0, 28)], Q + 0.05, MAT.pavingDark);
  K.slab(G, circ(55, 104, 2.8, 12), [circ(55, 104, 2.4, 12)], Q, Q + 0.45, MAT.stone); K.flat(G, circ(55, 104, 2.4, 12), [], Q + 0.3, WC.shallow);
  bench(50, Q, 108.5, PI, 1); bench(57, Q, 108.8, PI, 1); bench(61.5, Q, 98.4, -PI / 2, 0);
  talkAt('aquarium-front', 48.5, Q, 100.5, 3);
  parasol(64.5, Q, 109.5, 0.4, 0, AWNING[4]);
  use('meet', 'aquarium-door', [[47.6, Q, 104.4, face(-1, 0)], [47.9, Q, 105.4, face(-1, -0.2)]], { gaze: [43.5, Q + 2, 103] }, 0);
  use('solo', 'aquarium-fountain', [[55, Q, 101.0, PI, 'sit']], { gaze: [55, Q + 1.2, 92] }, 1);
  K.flat(G, circ(62.8, 103.4, 2.2, 12), [], Q + 0.06, MAT.pavingDark);
  use('stand', 'aquarium-junction', [[62.3, Q, 103.9, face(0.9, -0.8)], [63.2, Q, 103.1, face(-0.9, 0.8)]], { talk: 1.1 }, 0);
  Kp([[42.9, Q, 103], [45.5, Q, 103]], 'door'); Kp([[45.5, Q, 103], [50, Q, 103.5], [56, Q, 99.8], [62.8, Q, 103.4]], 'walk'); Kp([[50, Q, 103.5], [52, Q, 96.5]], 'walk');
  stones([[52.5, 110.6], [58, 111.3], [62, 108.6], [62.8, 105.6]]);
  K.prop('lamp', 47, Q, 109); K.prop('lamp', 61, Q, 106);
  if (night) K.pool(55, Q, 104, 3.2, ZONE_LIGHT.culture, 0.3);
  EX.push([28, 104, 22], [10, 103, 14], [53, 103, 10], [64.5, 109.5, 3]);
  // 水辺のガラスの遊歩道：岸から湖へ張り出す木の床、ガラスの屋根と湖側のガラスの手すり。東の端は水上バスの乗り場へつながる
  const gp = S.path([[2, 87.4], [10, 88.6], [20, 89], [30, 89], [38, 88.2]], 7);
  for (let i = 1; i < gp.length; i++) {
    const [ax, az] = gp[i - 1], [bx, bz] = gp[i], l = Math.hypot(bx - ax, bz - az), nx = (bz - az) / l, nz = -(bx - ax) / l;   // n：湖の側（北）
    K.beam(G, ax, az, bx, bz, 0.85, 1.25, 3.4, MAT.plank);
    K.beam(GC, ax, az, bx, bz, 3.6, 3.72, 4.0, MAT.glassPale);
    K.beam(GC, ax + nx * 1.65, az + nz * 1.65, bx + nx * 1.65, bz + nz * 1.65, 1.25, 2.3, 0.05, MAT.glassPale);
    if (i % 2) { for (const s of [-1, 1]) K.cyl(G, ax + nx * s * 1.75, az + nz * s * 1.75, 0.08, 0.08, 1.25, 3.6, 4, MAT.metal); K.cyl(G, ax, az, 0.22, 0.22, -2.4, 0.85, 5, MAT.woodDark); }
    if (night) {
      K.box(L, (ax + bx) / 2 + nx * 1.5, (az + bz) / 2 + nz * 1.5, l * 0.5, 0.08, 1.27, 1.33, -Math.atan2(bz - az, bx - ax), ZONE_LIGHT.footlight);
      if (i === 2) K.pool((ax + bx) / 2, 1.25, (az + bz) / 2, 2.6, ZONE_LIGHT.footlight, 0.3);
      if (i === 5) K.pool((ax + bx) / 2, 1.25, (az + bz) / 2, 3.8, ZONE_LIGHT.street, 0.18);
    }
  }
  Kp(gp.map(([x, z], i) => i === gp.length - 1 ? [x - 0.3, 1.25, z] : [x, 1.25, z]), 'walk');   // 東の端は床の端の手前で止める
  walk(gp.map(([x, z]) => [x, 1.25, z]), 0.7, 0.1);
  talkAt('glass-promenade', 20, 1.25, 89.2, 2, 2, 0.2);
  use('view', 'glass-promenade', [[30, 1.25, 88.1, PI, 'lean'], [31.2, 1.25, 88.0, PI, 'lean']], { gaze: [30, 2.4, 70] }, 0);
  // 水中トンネル：水族館の地下から湖の底を通って島へ。ガラスの半円の筒と白い輪
  const tun = S.path([[23, 90], [18, 82], [10, 73], [3, 65.5], [-1.5, 60]], 8);
  for (let i = 1; i < tun.length; i++) {
    const [ax, az] = tun[i - 1], [bx, bz] = tun[i], dx = bx - ax, dz = bz - az, l = Math.hypot(dx, dz);
    const g = new THREE.CylinderGeometry(1.9, 1.9, l + 0.05, 8, 1, true, 0, PI); g.rotateZ(PI / 2); g.rotateY(-Math.atan2(dz, dx)); g.translate((ax + bx) / 2, -2.4, (az + bz) / 2);
    GC.add(g, MAT.glassDeep);
    if (i % 2) G.add(new THREE.TorusGeometry(2.0, 0.13, 3, 8, PI), MAT.white, M(ax, -2.4, az, Math.atan2(dx, dz)));
    if (night && (i === 2 || i === 7)) K.pool((ax + bx) / 2, -2.4, (az + bz) / 2, i === 2 ? 2.6 : 1.8, ZONE_LIGHT.culture, 0.16);
  }

  // ======================================================================
  // 水上レストラン：湖の中の円形の棟。木のデッキ、電球色のガラス、深い庇の縁にシャンパンゴールドの間接照明
  // ======================================================================
  {
    const [x, z] = [52, 54];
    for (let k = 0; k < 10; k++) { const a = k / 10 * TAU; K.cyl(G, x + 8.8 * Math.cos(a), z + 8.8 * Math.sin(a), 0.25, 0.25, -2.4, 0.75, 5, MAT.woodDark); }
    K.slab(G, circ(x, z, 9.6, 24), [], 0.7, 1.15, MAT.plank);
    K.slab(GW, circ(x, z, 6.2, 24), [], 1.15, 4.2, MAT.glassWarm);
    K.slab(G, circ(x, z, 2.4, 12), [], 1.15, 4.2, MAT.whiteWarm);              // 中央の厨房
    K.slab(R, circ(x, z, 8.4, 24), [], 4.2, 4.75, MAT.white);                  // 屋根の板（深い庇）
    K.flat(G, circ(x, z, 6.5, 24), [], 4.77, MAT.lawn2);
    K.box(G, x - 11.2, z + 1, 4.2, 2.4, 0.45, 0.85, 0.2, MAT.plank);           // 小舟の着く桟橋
    for (let k = 0; k < 5; k++) { const a = 0.5 + k * 1.15; parasol(x + 7.9 * Math.cos(a), 1.15, z + 7.9 * Math.sin(a), a, k < 3 ? 1 : 0, AWNING[k % 2 ? 1 : 0]); }
    use('stand', 'restaurant-deck', [[x - 7.6, 1.15, z - 2.5, face(-0.6, 0.9)], [x - 8.2, 1.15, z - 1.6, face(0.6, -0.9)]], { talk: 1.1 }, 2);
    if (night) {
      L.add(new THREE.CylinderGeometry(8.3, 8.3, 0.16, 32, 1, true), KL.champagne, M(x, 4.13, z));
      K.pool(x, 1.15, z, 11, KL.k3000, 0.45);
    }
  }

  // ======================================================================
  // 文化ホールと福利厚生棟（東岸）：床の板を西へずらしながら 5 段に重ねた流線形。2 階より上は文化ホール（白い客席の胴）
  // 1 階（階高 3.6 m、床から庇の下まで 3.0 m）は全研究員が使う福利厚生棟の外の殻。中（ロビーと 4 部屋）は間取りの担当が作る
  // 床の内側は楕円 約 19.5 × 9.5 m（半径）、約 580 m²。入口は西の端（長軸の上）
  // 拡大の視点（welfare）では 2 階より上と 1 階の天井を外し、ガラスの外壁を輪にして中を見せる
  // ======================================================================
  const HC = [141, 6], HR = 0.35, hc = Math.cos(HR), hs = Math.sin(HR);
  const hallE = (i, d = 0) => S.ellipse(HC[0] - i * 2.2, HC[1] + i * 1.0, 22 - i * 3 + d, 12 - i * 1.8 + d, 18, HR - i * 0.06, 0.05, 5);
  const cut = K.near(HC[0], HC[1], 0);                                             // 福利厚生棟の中を見せる視点か
  // 棟の中の座標：u は長軸（東南東が +）、v は短軸（南南西が +）。中心 HC
  const hw = (u, v) => [HC[0] + u * hc - v * hs, HC[1] + u * hs + v * hc];
  const hp3 = (u, v, y = Q) => { const [x, z] = hw(u, v); return [x, y, z]; };
  const hface = (du, dv) => face(du * hc - dv * hs, du * hs + dv * hc);
  const hseat = (u, v, du, dv, pose = 'sit', y = Q) => [...hp3(u, v, y), hface(du, dv), pose];
  K.flat(G, S.offset(hallE(0), 5), [], Q + 0.04, MAT.paving);                    // 前庭
  if (!cut) K.slab(G, S.ellipse(HC[0] - 3, HC[1] + 1.5, 10, 5.5, 24, 0.3), [], Q + 3.6, Q + 15.5, MAT.shade);   // 客席の胴（2 階より上）
  for (let i = 0; i < (cut ? 1 : 5); i++) {
    const y = Q + i * 3.6;
    if (!cut) K.slab(GW, hallE(i, -1.3), [], y, y + 3.0, MAT.glassPale);
    else {   // ガラスの外壁を輪にし、西の入口（幅 約 2 m）を空ける
      const e = hallE(0, -1.45), [ex, ez] = hw(-20.55, 0);
      e.forEach((a, k) => { const b = e[(k + 1) % e.length]; const t = Math.max(0, Math.min(1, ((ex - a[0]) * (b[0] - a[0]) + (ez - a[1]) * (b[1] - a[1])) / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2))); if (Math.hypot(a[0] + (b[0] - a[0]) * t - ex, a[1] + (b[1] - a[1]) * t - ez) > 1.2) K.beam(GW, a[0], a[1], b[0], b[1], y, y + 3.0, 0.3, MAT.glassPale); });
    }
    if (!cut) K.slab(G, hallE(i), [], y + 3.0, y + 3.6, i % 2 ? MAT.shade : MAT.white);
    if (night && i < 4) K.slab(L, hallE(i, -1.15), [hallE(i, -1.45)], y + 2.75, y + 2.98, ZONE_LIGHT.culture);   // 庇の下の間接照明の帯
  }
  if (cut) K.slab(G, hallE(0), [hallE(0, -0.9)], Q + 3.0, Q + 3.6, MAT.white);   // 1 階の庇の縁だけを残す
  else K.flat(G, hallE(4, -1.2), [], Q + 18.02, MAT.lawn2);
    // 入口（西の端、廊下の軸の上）：庇と扉
  { const [x, z] = hw(-21.6, 0); K.box(G, x, z, 4, 6, Q + 3.0, Q + 3.4, -HR, MAT.white); if (!cut) { const [dx, dz] = hw(-20.3, 0); K.box(G, dx, dz, 0.2, 1.8, Q, Q + 2.2, -HR, MAT.woodDark); } }   // 中を見せる視点では扉を開けておく
  if (night) { const [x, z] = hw(-23, 0); K.pool(x, Q, z, 6, ZONE_LIGHT.culture, 0.46); if (!cut) K.wash(141, Q, 19, 18, 6, -0.35, ZONE_LIGHT.culture, 0.25); }
  talkAt('hall-front', 118.5, Q, 6.5, 3); walk([[116, Q, 18], [120, Q, 8], hp3(-24, 0)], 0.8, 0.3);
  // 道：入口 → ロビー → 廊下。廊下の 2 か所から 4 部屋の扉（幅 1.6 m）
  // 入口の前の広場（石畳の楕円、ベンチ 2 脚、待ち合わせ）と外の道：湖岸の遊歩道 → 広場 → 入口の扉 → ロビーの入口の点（中は間取りの担当が作る）
  { const [x, z] = hw(-23.5, 0); K.flat(G, S.ellipse(x, z, 3.6, 4.2, 18, HR), [], Q + 0.06, MAT.pavingDark); }
  { const [x, z] = hw(-23.5, 3.3); bench(x, Q, z, hface(0, -1), 0); const [x2, z2] = hw(-23.5, -3.3); bench(x2, Q, z2, hface(0, 1), 0); }
  use('meet', 'welfare-entrance', [hseat(-22.6, 1.8, 1, 0, 'stand'), hseat(-22.6, 2.7, 1, 0, 'stand')], { gaze: hp3(-20.3, 0, Q + 1.5) }, 0);
  Kp([[116, Q, 18], [120, Q, 8], hp3(-24, 0)], 'walk'); Kp([hp3(-24, 0), [122.5, Q, -6]], 'walk');
  Kp([hp3(-24, 0), hp3(-20.3, 0), hp3(-18, 0)], 'door');
  if (cut) K.flat(G, hallE(0, -1.6), [], Q + 0.06, MAT.plank);                    // 1 階の床（内装・部屋の仕切りは間取りの担当）
  EX.push([141, 6, 25]);

  // ======================================================================
  // 野外シアター：湖へ下る 6 段の客席（白と石の段）、水上の舞台と白い曲面の背板。夜の足元灯は通路の 2 列の段鼻のみ
  // ======================================================================
  const ST = [93, 53];
  for (let i = 0; i < 6; i++) {
    const r0 = 13 + i * 2, y = Q + 0.42 * (i + 1);
    K.slab(G, S.arcPoly(ST[0], ST[1], r0, r0 + 2, -0.55, 1.15, 8), [], Q - 0.1, y, i % 2 ? MAT.stone : MAT.white);
    if (i % 2 === 0) K.flat(G, S.arcPoly(ST[0], ST[1], r0 + 0.6, r0 + 2, -0.53, 1.13, 8), [], y + 0.02, MAT.lawn);
    if (night) for (const a of [-0.12, 0.62]) K.flat(L, S.arcPoly(ST[0], ST[1], r0 + 0.02, r0 + 0.14, a, a + 0.07, 1), [], y + 0.03, ZONE_LIGHT.footlight);
  }
  for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; K.cyl(G, ST[0] + 5 * Math.cos(a), ST[1] + 5 * Math.sin(a), 0.25, 0.25, -2.4, 1.0, 5, MAT.woodDark); }
  K.slab(G, circ(ST[0], ST[1], 6.2, 24), [], 0.9, 1.45, MAT.plank);
  K.slab(R, S.arcPoly(ST[0], ST[1], 6.0, 6.6, PI - 1.2, PI + 1.2, 14), [], 1.45, 7.2, MAT.white);    // 背板
  K.slab(R, S.arcPoly(ST[0], ST[1], 2.2, 7.2, PI - 1.25, PI + 1.25, 14), [], 7.2, 7.7, MAT.white);   // 庇
  K.beam(G, 98.5, 50.5, 103.5, 48.5, 1.25, 1.45, 2, MAT.plank);                 // 舞台の渡り板
  {  // 客席：段 i に座り、足は段 i-1 に置く（床の高さ Q + 0.42 i）
    const seat = (i, a) => [ST[0] + (12.7 + 2 * i) * Math.cos(a), Q + 0.42 * i, ST[1] + (12.7 + 2 * i) * Math.sin(a), face(-Math.cos(a), -Math.sin(a)), 'sit'];   // 足は段 i-1 の上（i ≥ 1）
    use('event', 'theater-seats', [seat(1, 0.1), seat(2, 0.45), seat(3, 0.8), seat(4, 0.3), seat(2, 0.55), seat(3, 0.2), seat(1, -0.3), seat(4, 0.9)], { gaze: [ST[0], 2.5, ST[1]] }, 4);
    use('event', 'theater-stage', [[ST[0] - 1, 1.45, ST[1] - 1, face(1, 0.2)], [ST[0] + 0.5, 1.45, ST[1] + 1.2, face(1, -0.3)]], { talk: 1.1 }, 2);
    { // 客席の南の端から入り、最前列の前を通って通路（-0.12 rad）の段を上がる。舞台へは最前列の前から
      const ap = (r, a, y = Q) => [ST[0] + r * Math.cos(a), y, ST[1] + r * Math.sin(a)];
      Kp([ap(26.5, -0.66), ap(12.4, -0.66), ap(12.4, -0.15)], 'walk');
      Kp([ap(12.4, -0.15), ...[1, 2, 3, 4, 5, 6].map(i => ap(12 + 2 * i, -0.15, Q + 0.42 * i))], 'stairs');
      Kp([ap(12.4, -0.15), [ST[0] + 7, 1.45, ST[1] - 3.5], [ST[0] + 2, 1.45, ST[1] - 1.5]], 'stairs');
      for (let i = 1; i <= 4; i++) Kp(Array.from({ length: 7 }, (_, k) => k ? ap(12.1 + 2 * i, -0.15 + k * 0.18, Q + 0.42 * i) : ap(12 + 2 * i, -0.15, Q + 0.42 * i)), 'stairs');   // 各列の段の上を横に歩く
    }
  }
  if (night) { K.pool(ST[0], 1.45, ST[1], 7, ZONE_LIGHT.culture, 0.55); K.wash(ST[0] - 6.2, 1.45, ST[1], 9, 5.5, -PI / 2, ZONE_LIGHT.culture, 0.3); }
  EX.push([ST[0], ST[1], 27]);

  // ======================================================================
  // 観覧車：直径 30 m。昼は白、夜はシャンパンゴールド。K.add と K.tick で回す（追加の描画 2 回）
  // 乗り場の前の広場：待ち列・立ち話の交差の溜まり・ベンチ・パラソルの机・待ち合わせ・眺める場所・一人の席・東の芝への寄り道
  // ======================================================================
  const WH = { x: 142, z: 44, y: Q + 18.4, r: 15 }, u = [Math.SQRT1_2, -Math.SQRT1_2], nrm = [Math.SQRT1_2, Math.SQRT1_2];   // u：輪の面の横の向き、nrm：輪の面の法線（カメラの側）
  {
    const wb = new Batch();
    wb.add(new THREE.TorusGeometry(WH.r, 0.34, 4, 28), MAT.white); wb.add(new THREE.TorusGeometry(WH.r - 1.4, 0.16, 3, 28), MAT.white);
    for (let i = 0; i < 10; i++) { const g = new THREE.BoxGeometry(0.16, WH.r * 2, 0.16); g.rotateZ(i * PI / 10); wb.add(g, MAT.white); }
    wb.add(new THREE.CylinderGeometry(1.3, 1.3, 2.6, 12).rotateX(PI / 2), MAT.champagne);
    const wMat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: night ? dim(ZONE_LIGHT.wheel, 0.6) : new THREE.Color(0) });
    const wheel = K.add(new THREE.Group()); wheel.position.set(WH.x, WH.y, WH.z); wheel.rotation.y = PI / 4;
    const spin = new THREE.Mesh(wb.mesh(null).geometry, wMat); wheel.add(spin);
    const gb = new Batch();
    gb.add(new THREE.CylinderGeometry(1.1, 0.95, 1.2, 7, 1, true), MAT.white, M(0, -0.6, 0)); gb.add(new THREE.CylinderGeometry(1.1, 1.1, 1.0, 7, 1, true), MAT.glassPale, M(0, 0.5, 0));
    gb.add(new THREE.ConeGeometry(1.2, 0.5, 7), MAT.white, M(0, 1.25, 0));
    const gond = K.add(new THREE.InstancedMesh(gb.mesh(null).geometry, new THREE.MeshLambertMaterial({ vertexColors: true, emissive: night ? dim(KL.k3000, 0.45) : new THREE.Color(0) }), 12)); gond.frustumCulled = false;
    const up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), tmp = new THREE.Object3D();
    K.tick(t => {
      const a0 = t * 0.035; spin.rotation.z = a0;
      for (let i = 0; i < 12; i++) { const a = a0 + i / 12 * TAU; v.set(Math.cos(a) * WH.r, Math.sin(a) * WH.r - 1.6, 0).applyAxisAngle(up, PI / 4); tmp.position.set(WH.x + v.x, WH.y + v.y, WH.z + v.z); tmp.rotation.set(0, PI / 4, 0); tmp.updateMatrix(); gond.setMatrixAt(i, tmp.matrix); }
      gond.instanceMatrix.needsUpdate = true;
    });
    // 支柱：輪の両側に A 字の脚 2 組
    for (const s of [-1, 1]) for (const e of [-1, 1]) K.seg(G, [WH.x + u[0] * s * 8 + nrm[0] * e * 2.2, Q, WH.z + u[1] * s * 8 + nrm[1] * e * 2.2], [WH.x + nrm[0] * e * 1.3, WH.y, WH.z + nrm[1] * e * 1.3], 0.7, 0.7, MAT.white);
    // 乗り場：白い円の床と木のデッキ、軽い庇
    const bx = WH.x, bz = WH.z, wl = (d, e, y = Q) => [bx + nrm[0] * d + u[0] * e, y, bz + nrm[1] * d + u[1] * e];   // 輪の前の座標（d：手前へ、e：横へ）
    const hub = [WH.x, WH.y, WH.z], toHub = face(-nrm[0], -nrm[1]);
    K.slab(G, S.ellipse(bx + nrm[0] * 4, bz + nrm[1] * 4, 9, 6, 28, PI / 4), [], Q, Q + 0.5, MAT.white);
    K.flat(G, S.ellipse(bx + nrm[0] * 4, bz + nrm[1] * 4, 8.3, 5.3, 28, PI / 4), [], Q + 0.52, MAT.plank);
    K.box(G, bx + nrm[0] * 3, bz + nrm[1] * 3, 7, 3.4, Q + 3.3, Q + 3.6, -PI / 4, MAT.white);
    for (const s of [-1, 1]) K.cyl(G, bx + nrm[0] * 4.4 + u[0] * s * 3, bz + nrm[1] * 4.4 + u[1] * s * 3, 0.1, 0.1, Q + 0.5, Q + 3.3, 5, MAT.metal);
    K.flat(G, S.ellipse(bx + nrm[0] * 12, bz + nrm[1] * 12, 10, 6, 24, PI / 4), [], Q + 0.04, MAT.paving);   // 待ち列の広場
    // 待ち列（間 1.3 m）：3 人目は後ろを向いて 4 人目と話す
    use('stand', 'wheel-queue', [0, 1, 2, 3, 4].map(k => { const d = 6.5 + k * 1.3, p = wl(d, 2.5, Q + 0.52); return [...p, toHub + (k === 2 ? 1.4 : 0)]; }), { talk: 1.1, gaze: hub }, 5);
    Kp([wl(14.5, 1.2), wl(12.3, 1.2, Q + 0.52)], 'stairs'); Kp([wl(12.3, 1.2, Q + 0.52), wl(5.5, 1.2, Q + 0.52)], 'walk');   // 待ち列の横を通る
    // 交差の溜まり（南西からの道と広場の入口）の立ち話、広場の奥のベンチ 2 脚、パラソルの机、待ち合わせ、デッキの西の眺める場所、芝の縁の一人の席
    const J = wl(8.5, -7.5), So = wl(18, -8);
    K.flat(G, circ(J[0], J[2], 2.4, 14), [], Q + 0.06, MAT.pavingDark);
    talkAt('wheel-junction', J[0], Q, J[2], 3, 2);
    for (const e of [-2.5, 2.5]) { const p = wl(20, e); bench(p[0], Q, p[2], toHub, e < 0 ? 2 : 0); }
    { const p = wl(15, 5); parasol(p[0], Q, p[2], 0, 0, AWNING[1]); }
    use('meet', 'wheel-plaza', [[...wl(16, -0.5), toHub], [...wl(16, 0.5), toHub]], { gaze: hub }, 1);
    use('view', 'wheel-deck', [[...wl(2.6, -4.4, Q + 0.52), face(-1, 0), 'lean'], [...wl(3.2, -3.6, Q + 0.52), face(-1, 0), 'lean']], { gaze: [110, Q + 2, 44] }, 0);
    use('solo', 'wheel-lawn', [[So[0], Q, So[2], toHub, 'sit']], { gaze: hub }, 1);
    Kp([[134, Q, 50], wl(8.5, -9), wl(14.5, -2), wl(14.5, 1.2)], 'walk'); Kp([wl(20, 0), [157, Q, 61.5], [158.5, Q, 70], [156.5, Q, 78]], 'walk');
    stones([[157, 61.5], [158.5, 70], [156.5, 78]]); Kp([[157, Q, 61.5], [151, Q, 62.4]], 'walk');
    if (K.fine) for (const d of [7.4, 9.7, 11.2]) { const p = wl(d, 1.6); K.prop('bollard', p[0], Q, p[2]); }   // 待ち列の足元灯（間隔を変える）
    if (night) { K.pool(bx + nrm[0] * 5, Q + 0.5, bz + nrm[1] * 5, 9, ZONE_LIGHT.wheel, 0.42); { const p = wl(13, -1); K.pool(p[0], Q, p[2], 6, KL.k3000, 0.24); } K.pool(J[0], Q, J[2], 2.6, ZONE_LIGHT.street, 0.26); }
    EX.push([WH.x + 3, WH.z + 3, 18], [So[0], So[2], 3]);
  }

  // ======================================================================
  // 温泉とサウナ：楕円の湯屋（木の壁と電球色のガラス、屋上は芝）、木のデッキの露天の湯 3 つ、木のサウナ小屋、道沿いの足湯
  // ======================================================================
  {
    const onE = d => S.ellipse(139, 93, 13 + d, 6.5 + d, 24, -0.45);
    K.slab(G, onE(0.8), [], Q, Q + 0.4, MAT.stone);
    K.slab(GW, onE(-0.6), [], Q + 0.4, Q + 3.4, MAT.glassWarm);
    K.slab(G, onE(-2.6), [], Q + 0.4, Q + 3.4, MAT.wood);
    K.slab(G, onE(0.9), [], Q + 3.4, Q + 3.9, MAT.white); K.flat(G, onE(0.3), [], Q + 3.92, MAT.lawn2);
    K.flat(G, S.ellipse(123, 84, 13, 9.5, 32, -0.3), [], Q + 0.04, MAT.plank);              // 露天のデッキ
    [[121, 83, 4.4, 0.45], [129, 78.5, 3.2, 0.34], [117, 90, 2.8, 0.26]].forEach(([x, z, r, k]) => {
      K.slab(G, circ(x, z, r + 0.7, 14), [circ(x, z, r, 14)], Q, Q + 0.5, MAT.stone); K.flat(G, circ(x, z, r, 14), [], Q + 0.32, WC.shallow);
      if (night) K.pool(x, Q + 0.32, z, r + 1.5, KL.k2700, k);
    });
    K.slab(G, S.arcPoly(123, 84, 12.6, 12.9, 2.3, 3.7, 10), [], Q, Q + 1.9, MAT.wood);       // 目隠しの木の塀（西）
    // 湯に浸かる席（床は湯の底 Q - 0.13）：大きい湯は複数人、中の湯は一人
    use('bench', 'onsen-bath', [[121, Q - 0.13, 81.5, face(0, 1), 'sit'], [122.8, Q - 0.13, 82.4, face(-1, 0.3), 'sit'], [119.4, Q - 0.13, 84.6, face(1, -1), 'sit']], { talk: 1.4 }, 2);
    use('solo', 'onsen-bath-small', [[129, Q - 0.13, 79.6, face(0, -1), 'sit']], { gaze: [129, Q + 0.5, 74] }, 1);
    parasol(116.5, Q, 77.8, 0.3, 0, AWNING[0]);                                            // デッキの向かい合う机
    // サウナ小屋（木の箱、白い屋根、金属の煙突）と水風呂の前のベンチ
    K.box(G, 148, 80, 5.2, 4, Q, Q + 3, -0.45, MAT.wood); K.box(G, 148, 80, 6, 4.8, Q + 3, Q + 3.35, -0.45, MAT.white);
    K.cyl(G, 149.5, 79, 0.25, 0.25, Q + 3.35, Q + 5.2, 6, MAT.metal); K.flat(G, circ(144, 76, 2, 14), [], Q + 0.3, WC.shallow); K.slab(G, circ(144, 76, 2.5, 14), [circ(144, 76, 2, 14)], Q, Q + 0.5, MAT.stone);
    bench(146.5, Q, 75, -0.45, 1);
    if (night) { K.box(L, 145.6, 81, 0.2, 1.2, Q + 0.8, Q + 1.8, -0.45, KL.k2700); K.pool(148, Q, 77, 3.0, KL.k2700, 0.34); }
    // 足湯：道沿いの細長い湯船（長さ 14.7 m）。木の縁（湯船の軸から 1.05 m）に座り、足を湯に入れて軸を向く
    const F0 = [112, 72.5], F1 = [126, 68], fn = [0.306, 0.952];
    K.beam(G, F0[0], F0[1], F1[0], F1[1], Q, Q + 0.45, 2.4, MAT.wood); K.beam(G, F0[0], F0[1], F1[0], F1[1], Q + 0.3, Q + 0.47, 1.4, WC.shallow);
    const fs = [];
    for (let k = 0; k < 6; k++) for (const s of [1, -1]) { const f = (k + 0.5) / 6; fs.push([F0[0] + (F1[0] - F0[0]) * f + fn[0] * s * 1.05, Q, F0[1] + (F1[1] - F0[1]) * f + fn[1] * s * 1.05, face(-fn[0] * s, -fn[1] * s), 'sit']); }
    use('bench', 'footbath', [0, 3, 4, 7, 9, 1, 2, 5, 6, 8, 10, 11].map(i => fs[i]), { talk: 1.1 }, 5);
    // 足湯の北の通り道、西の端の眺める場所、東の端の交差の溜まり（南北の道と合流）、西の道沿いの待ち合わせ、サウナへの寄り道
    walkway([[112.2, 70.6], [125.1, 65.2], [127.6, 67.6]], 1.6);
    Kp([[94, Q, 92], [104, Q, 81], [110.3, Q, 74.2], [109.8, Q, 72.6], [111.6, Q, 70.3], [112.2, Q, 70.6]], 'walk');
    use('view', 'footbath-west', [[106.4, Q, 75.6, face(-1, -0.4), 'stand']], { gaze: [85, Q + 1.2, 64] }, 0);
    K.flat(G, circ(128.6, 69.8, 2.2, 14), [], Q + 0.06, MAT.pavingDark);
    talkAt('onsen-junction', 128.6, Q, 69.8, 2);
    use('meet', 'onsen-path', [[107.8, Q, 80.6, face(-1, -0.6)], [108.5, Q, 81.2, face(-1, -0.6)]], { gaze: [100, Q + 1.5, 86] }, 1);
    stones([[127.6, 67.6], [133, 71.4], [141, 72.6], [145.5, 73.3]]);
    Kp([[127.6, Q, 67.6], [126.5, Q, 73.6], [125, Q, 77.2], [119.5, Q, 76.3], [114.5, Q, 82.5]], 'walk');   // 足湯の東の端から露天のデッキへ
    if (night) { K.pool(117.5, Q, 70.9, 5.2, KL.k2700, 0.42); K.pool(128.6, Q, 69.8, 2.4, ZONE_LIGHT.street, 0.24); }
    for (const [x, z] of [[110, 76.5], [127.5, 64.6]]) K.prop('lamp', x, Q, z);
    EX.push([139, 93, 15], [123, 84, 13], [148, 79, 6], [119, 70, 8], [128.6, 69.8, 3], [108, 81, 3]);
  }

  // ======================================================================
  // 運動広場（トラックと芝）と小さな屋根の観覧席、キャラクター競技場（円い台の上の空中の輪）
  // ======================================================================
  {
    const F = [148, -32];
    K.flat(G, S.ellipse(F[0], F[1], 14.5, 9.5, 24, 0.08), [], Q + 0.04, AWNING[0]);
    K.flat(G, S.ellipse(F[0], F[1], 11.8, 6.8, 24, 0.08), [], Q + 0.06, MAT.lawn2);
    for (let i = 0; i < 3; i++) K.box(G, 133.7 - i * 1.1, -32, 1.1, 14, Q, Q + 0.45 * (i + 1), 0, MAT.white);   // 観覧席の段（後ろほど高い）
    K.box(G, 132.5, -32, 4.6, 15, Q + 3.6, Q + 3.9, 0, MAT.white);
    for (const dz of [-6.5, 6.5]) K.cyl(G, 130.6, -32 + dz, 0.12, 0.12, Q, Q + 3.6, 5, MAT.metal);
    walk(Array.from({ length: 17 }, (_, i) => { const a = i / 16 * TAU; return [F[0] + 13.1 * Math.cos(a), Q + 0.05, F[1] + 8.1 * Math.sin(a)]; }), 2.0);
    walk(Array.from({ length: 17 }, (_, i) => { const a = i / 16 * TAU + 1; return [F[0] + 13.1 * Math.cos(a), Q + 0.05, F[1] + 8.1 * Math.sin(a)]; }), 1.7, 0.5);
    use('bench', 'field-stand', [[133.45, Q + 0.45, -34, PI / 2, 'sit'], [133.45, Q + 0.45, -31, PI / 2, 'sit'], [133.45, Q + 0.45, -33.2, PI / 2, 'sit'], [133.45, Q + 0.45, -30.2, PI / 2, 'sit']], { gaze: [148, Q + 1, -32] }, 2);
    for (const [x, z] of [[134, -43], [162, -21]]) K.prop('lamp', x, Q, z);
    // キャラクター競技場：白い円の台と芝、空中の輪 6 つ（金属の細い柱）。研究員のキャラクターが輪をくぐる競技を見る
    const A = [136, -14.5];
    K.slab(G, circ(A[0], A[1], 7.4, 28), [], Q, Q + 0.3, MAT.white); K.flat(G, circ(A[0], A[1], 6.6, 28), [], Q + 0.32, MAT.lawn);
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * TAU + 0.4, x = A[0] + 4.6 * Math.cos(a), z = A[1] + 4.6 * Math.sin(a), y = Q + 3 + (k % 3) * 2.4;
      G.add(new THREE.TorusGeometry(1.7, 0.2, 3, 10), k % 2 ? MAT.champagne : MAT.white, M(x, y, z, a + PI / 2));
      K.cyl(G, x, z, 0.07, 0.07, Q + 0.3, y - 1.7, 4, MAT.metal);
    }
    use('event', 'arena-ring', [0, 1, 2].map(k => { const a = k / 3 * TAU + 0.2; return [A[0] + 8.6 * Math.cos(a), Q, A[1] + 8.6 * Math.sin(a), face(-Math.cos(a), -Math.sin(a))]; }), { gaze: [A[0], Q + 4, A[1]] }, 3);
    walk([[A[0] - 3, Q + 0.32, A[1]], [A[0] + 3, Q + 0.32, A[1] - 1]], 1.2);
    Kp([[126, Q, -22], [129.5, Q, -23.6], [135.6, Q, -24.2], [135.4, Q, -38]], 'walk'); Kp([[135.6, Q, -24.2], [144, Q, -21], [145.5, Q, -15.5]], 'walk');   // 観覧席の前と競技場の東
    if (night) { K.pool(F[0], Q, F[1], 13, KL.k4000, 0.22); K.pool(A[0], Q + 0.3, A[1], 7.5, KL.k3500, 0.36); }
    EX.push([F[0], F[1], 16], [131.5, -32, 9], [A[0], A[1], 10]);
  }

  // ======================================================================
  // 広場の東のテラス：湖へ向く芝の段（3 段）、屋台 4 軒の通り、パラソル、木陰のベンチの列
  // 場所：屋台の前の立ち話、屋台の間の通り抜けとの交差の溜まり、木陰のベンチ、パラソルの机、東の端の街灯の待ち合わせ、段の上の眺める場所、段の一人の席、芝の寄り道
  // ======================================================================
  {
    K.flat(G, [[50, -15.5], [92, -24.5], [99, -15], [95, -7.5], [77, -5.5], [72, 4], [50, 8]], [], Q + 0.04, MAT.paving);
    const TC = [68, 26];
    for (let i = 0; i < 3; i++) {
      const r0 = 10 + i * 3, y = Q + 0.4 * (i + 1);
      K.slab(G, S.arcPoly(TC[0], TC[1], r0, r0 + 3, -2.55, -1.0, 10), [], Q, y, MAT.stone);
      K.flat(G, S.arcPoly(TC[0], TC[1], r0 + 0.35, r0 + 3, -2.53, -1.02, 10), [], y + 0.02, i % 2 ? MAT.lawn2 : MAT.lawn);
      if (night) for (const a of [-2.2, -1.5]) K.flat(L, S.arcPoly(TC[0], TC[1], r0 + 0.02, r0 + 0.12, a, a + 0.05, 1), [], y + 0.03, ZONE_LIGHT.footlight);   // 通路の段鼻のみ
    }
    const stepSeat = (i, a, pose = 'sit') => [TC[0] + (10.35 + 3 * i) * Math.cos(a), Q + 0.4 * i, TC[1] + (10.35 + 3 * i) * Math.sin(a), face(-Math.cos(a), -Math.sin(a)), pose];   // 段 i の内側の縁に座り、湖を向く
    use('bench', 'terrace-steps', [stepSeat(0, -2.12), stepSeat(0, -2.03), stepSeat(0, -1.94)], { gaze: [68, Q + 1, 30] }, 2);
    use('solo', 'terrace-steps-top', [stepSeat(2, -1.2)], { gaze: [80, Q + 1, 40] }, 1);
    use('view', 'terrace-top', [[67.4, Q + 1.2, 8.3, 0], [68.6, Q + 1.2, 8.4, 0]], { gaze: [68, Q + 1.2, 40] }, 0);
    Kp([[68, Q, 21], [68, Q, 17.5], [68, Q + 0.4, 14.5], [68, Q + 0.8, 11.5], [68, Q + 1.2, 8.5]], 'stairs');
    // 屋台：白い小さな箱、木のカウンター、差し色の日よけ。南（芝の段）を向く。店番の研究員と客の位置を登録する
    const stalls = [56, 61.5, 67, 72.5];
    stalls.forEach((x, i) => {
      const z = -4 - (x - 56) * 0.1;
      K.box(G, x, z, 3.2, 2.2, Q, Q + 2.5, 0, MAT.whiteWarm); K.box(G, x, z + 0.3, 3.8, 3.0, Q + 2.5, Q + 2.75, 0, MAT.white);
      K.box(G, x, z + 1.25, 3.0, 0.5, Q, Q + 1.0, 0, MAT.wood);
      K.seg(G, [x, Q + 2.45, z + 1.6], [x, Q + 2.05, z + 2.6], 3.2, 0.08, AWNING[i % AWNING.length]);
      if (K.fine) { K.prop('crate', x - 0.8, Q, z + 1.9, 0, { color: [LEAF[0], BLOSSOM[1], AWNING[0], LEAF[3]][i] }); K.prop('sign', x + 2.2, Q, z + 2.2, 0.3); }
      use('stall', 'terrace-stall-' + (i + 1), [[x, Q, z + 0.5, 0], [x + 0.6, Q, z + 2.4, PI]], { gaze: [x, Q + 1.1, z + 1.25] }, 1);
      if (night) K.box(L, x, z + 1.6, 2.8, 0.1, Q + 2.0, Q + 2.08, 0, ZONE_LIGHT.shops);
    });
    if (night) { K.pool(58.8, Q, -1.6, 5.2, ZONE_LIGHT.shops, 0.4); K.pool(70.5, Q, -2.6, 3.4, ZONE_LIGHT.shops, 0.3); }
    talkAt('terrace-stalls', 58.6, Q, 1.2, 3);
    K.flat(G, circ(64.3, -0.4, 2, 12), [], Q + 0.06, MAT.pavingDark);
    talkAt('terrace-junction', 64.3, Q, -0.4, 2, 2, 0);
    for (const [x, z, c, n] of [[60, 5, 2, 1], [66.5, 6.5, 3, 0], [51.5, 4.5, 5, 1]]) parasol(x, Q, z, 0.3, n, AWNING[c]);
    use('meet', 'terrace-east', [[79.2, Q, -2.4, face(-1, 0.3)], [79.6, Q, -3.3, face(-1, 0.3)]], { gaze: [70, Q + 1.5, -1] }, 0);
    // 木陰のベンチ：北の列（研究棟の側）。間隔を少しずつ変え、南（テラスと湖）を向く
    [0, 0.8, -0.5, 0.6, 0, -0.7, 0.4].forEach((dx, k) => {
      const x = 55 + k * 6 + dx, z = -11 - k * 1.3;
      K.tree(x, Q, z - 1.6, 0.85 + (k % 3) * 0.12, k % 3 === 1 ? 'blossom' : 'round');
      bench(x + 2.4, Q, z, 0, k === 1 || k === 4 ? 1 : 0);
    });
    walk([[52, Q, -8], [76, Q, -10.5], [94, Q, -14]], 0.9); walk([[94, Q, -12], [52, Q, -6]], 0.8, 0.5);
    Kp([[53, Q, -1.2], [64.3, Q, -1.4], [70, Q, -0.6], [75.5, Q, -1.2]], 'walk'); Kp([[64.25, Q, -9.5], [64.3, Q, -1.4]], 'walk');
    Kp([[57, Q, -9.3], [64.25, Q, -9.5], [69, Q, -11.8], [76, Q, -13.1], [81.4, Q, -14.4], [86.7, Q, -15.7], [93.8, Q, -17]], 'walk');   // 木陰のベンチの前
    stones([[53, -1.2], [55.5, 6.6], [56, 10], [51, 14.5], [54.5, 19.8]]); Kp([[55.5, Q, 6.6], [60, Q, 2.3], [66.2, Q, 4.3]], 'walk');
    K.prop('lamp', 64, Q, 1.5); K.prop('lamp', 78, Q, -3);
  }

  // ======================================================================
  // 公園と道：南西の岸（人工樹木の下の芝の広場・花壇・ピクニック）、南東（遊具・ピクニック・花壇）、東岸の芝と木
  // ======================================================================
  const flower = (x, z, rx, rz, rot, k) => { K.flat(G, S.ellipse(x, z, rx + 0.4, rz + 0.4, 18, rot), [], Q + 0.05, MAT.soil); K.flat(G, S.ellipse(x, z, rx, rz, 18, rot, 0.15, k), [], Q + 0.07, BLOSSOM[k % 3]); };
  // ピクニック：敷物を囲んで地面に座る（腰の高さ Q + 0.08、床 y はその 0.45 m 下）
  const picnic = (id, x, z, c, n) => { K.box(G, x, z, 2.2, 1.6, Q + 0.05, Q + 0.08, 0.3, AWNING[c]); use('bench', id, Array.from({ length: n }, (_, k) => { const a = k / n * TAU; return [x + 1.0 * Math.cos(a), Q + 0.08 - 0.45, z + 0.8 * Math.sin(a), face(-Math.cos(a), -Math.sin(a)), 'sit']; }), { talk: 1.6 }, n); };
  // 道（石畳 幅 3 m）
  walkway([[-44, 103], [-30, 104.5], [-14, 108], [0, 106], [4, 110]], 3); Kp([[-26.8, Q, 105.2], [-25, Q, 95], [-20, Q, 93.6], [-10, Q, 94.6]], 'walk');   // 南西の岸のピクニックとベンチへ
  walkway([[60, 101], [78, 97], [94, 92], [108, 92], [122, 98], [128, 104]], 3);
  path2([[94, 92], [104, 81], [112, 72.5]], Q + 0.06, 3, MAT.paving);
  walkway([[127.6, 67.6], [130, 58], [134, 50]], 3);
  walkway([[152.5, 52.5], [156, 40], [158, 24]], 3);
  walkway([[118, 30], [128, 36], [134, 41]], 3); Kp([[118, Q, 30], [123.5, Q, 24.2]], 'walk');
  walkway([[126, -22], [127, -8], [122.5, -6]], 3);
  walkway([[160, -10], [158, -20]], 3);
  // 南西の岸：芝の広場（人工樹木 2 本の下）、花壇、ピクニック、ベンチ
  K.flat(G, S.ellipse(-24, 99, 15, 8, 28, 0.25), [], Q + 0.04, MAT.lawn);
  flower(-38, 108, 3.2, 1.6, 0.2, 0); flower(-6, 99, 3, 1.5, -0.2, 1); flower(-22, 109, 2.6, 1.3, 0, 2);
  picnic('sw-picnic', -20, 96, 3, 3);
  bench(-26, Q, 92.2, PI, 1); bench(-10, Q, 96.5, PI, 1);
  walk([[-44, Q, 103], [-30, Q, 104.5], [-14, Q, 108], [0, Q, 106]], 0.8, 0.6);
  for (const [x, z, k] of [[-40, 96, 'round'], [-42, 109, 'tall'], [-4, 106, 'blossom'], [-26, 111, 'round'], [-9, 112, 'tall'], [-36, 88, 'blossom']]) K.tree(x, Q, z, 0.85, k);
  if (night) { K.pool(-31, Q, 104.8, 2.2, ZONE_LIGHT.footlight, 0.28); K.pool(-17, Q, 107.4, 3.0, ZONE_LIGHT.street, 0.18); K.pool(-10, Q, 95.6, 1.8, ZONE_LIGHT.footlight, 0.24); }
  // 南東の公園：芝の広場、遊具（登る半球・滑り台・円い砂場）、ピクニック、花壇
  // 場所：遊具を見守る立ち話、ベンチ、パラソルの机、街灯の下の待ち合わせ、岸の眺める場所、砂場の縁の一人の席、3 本の道の交差の溜まり、芝の飛び石の寄り道
  K.flat(G, S.ellipse(86, 104, 20, 7, 28, -0.12), [], Q + 0.04, MAT.lawn);
  K.flat(G, S.ellipse(104, 84, 7, 5, 20, 0.5), [], Q + 0.04, MAT.lawn2);
  {
    const pg = [78, 104];
    K.slab(G, circ(pg[0], pg[1], 3.6, 20), [circ(pg[0], pg[1], 3.2, 20)], Q, Q + 0.3, MAT.wood); K.flat(G, circ(pg[0], pg[1], 3.2, 20), [], Q + 0.2, MAT.sand);
    G.add(new THREE.SphereGeometry(2.2, 8, 4, 0, TAU, 0, PI / 2), AWNING[2], M(pg[0] + 7, Q, pg[1] - 1));
    K.box(G, pg[0] + 13, pg[1], 1.4, 1.4, Q + 1.6, Q + 1.8, 0, MAT.plank); K.seg(G, [pg[0] + 13.7, Q + 1.7, pg[1]], [pg[0] + 16.5, Q + 0.3, pg[1]], 0.7, 0.1, AWNING[1]);
    for (const [dx, dz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) K.cyl(G, pg[0] + 13 + dx, pg[1] + dz, 0.07, 0.07, Q, Q + 1.6, 4, MAT.metal);
    use('solo', 'park-sandbox', [[pg[0] + 3.7, Q, pg[1], face(-1, 0), 'sit']], { gaze: [pg[0], Q + 0.5, pg[1]] }, 1);
    talkAt('park-play', pg[0] + 5, Q, pg[1] + 3.5, 2);
    picnic('park-picnic', 94, 103, 4, 2);
    flower(68, 107, 3.5, 1.5, -0.1, 1); flower(108, 102, 2.6, 1.4, 0.3, 0); flower(88, 96.5, 3, 1.2, -0.15, 2);
    bench(70, Q, 101.4, PI, 1); bench(102, Q, 95.5, PI, 0);
    parasol(111, Q, 98.5, 0.2, 0, AWNING[5]);
    use('meet', 'park-lamp', [[98.4, Q, 95.0, face(0.5, -1)], [99.2, Q, 95.6, face(0.3, -1)]], { gaze: [96, Q + 1.5, 90] }, 0);
    use('view', 'park-shore', [[76.5, Q, 90.5, face(-0.7, -0.7)], [77.4, Q, 90.0, face(-0.7, -0.7)]], { gaze: [60, Q + 1.2, 75] }, 0);
    K.flat(G, circ(94, 92, 2.6, 14), [], Q + 0.095, MAT.pavingDark);
    use('stand', 'park-junction', [[95.6, Q, 94.3, face(1, -0.5)], [96.6, Q, 93.8, face(-1, 0.5)]], { talk: 1.1 }, 0);
    stones([[72, 99.8], [80, 100.2], [88, 99.8], [93.5, 97.5]]); Kp([[80, Q, 100.2], [82.5, Q, 103], [82.3, Q, 105.5]], 'walk'); Kp([[78, Q, 97], [77.2, Q, 92.2]], 'walk');
    walk([[60, Q, 101], [78, Q, 97], [94, Q, 92], [108, Q, 92], [122, Q, 98]], 0.9, 0.2);
    for (const [x, z] of [[73.5, 100.6], [100, 93], [116, 94]]) K.prop('lamp', x, Q, z);
    if (night) { K.pool(pg[0] + 4, Q, pg[1] + 1, 4.6, ZONE_LIGHT.street, 0.2); K.pool(94, Q, 103, 2.0, ZONE_LIGHT.footlight, 0.3); }
    EX.push([86, 104, 12], [104, 84, 6], [111, 98.5, 3], [98.8, 95.3, 2], [77, 90.2, 2]);
  }
  // 東岸のすき間の庭：芝の島と木、ベンチ
  K.flat(G, S.ellipse(125, 26, 6, 4, 18, 0.5), [], Q + 0.04, MAT.lawn);
  K.flat(G, S.ellipse(158, 66, 5, 9, 18, 0.1), [], Q + 0.04, MAT.lawn);
  K.flat(G, S.ellipse(156, -10, 6, 4, 18, -0.2), [], Q + 0.04, MAT.lawn);
  bench(125, Q, 22.5, 0.5, 0); bench(156, Q, 64, -PI / 2, 1);
  walk([[118, Q, 30], [128, Q, 36], [134, Q, 41], [150, Q, 54], [156, Q, 40], [158, Q, 24]], 0.8, 0.1);
  scatter(-44, 84, -2, 113, 3); scatter(60, 92, 128, 113, 5);
  scatter(108, 20, 166, 70, 7); scatter(126, -44, 166, 20, 5); scatter(140, 60, 166, 100, 3); scatter(98, 56, 112, 80, 2);
}
