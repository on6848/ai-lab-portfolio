// D 案の段々の住宅街（担当：housing）。南西の人工の丘（site.js の TERR の 5 段）とふもと（x < -50、z > 25）
// 段 i の帯 = 楕円 i（外の縁）と楕円 i+1（内の擁壁）のあいだ。位置は (段 i, 角 a, 内の擁壁からの距離 d) で決める
// 第 2 版（2026-12-07）：同心円の規則を崩す
// - 家：戸ごとに位置・向き・奥行き・大きさ・形・屋根・色・窓・玄関・郵便受け・庭を変える。玄関は南〜東（固定の視点から見える向き）へ向ける
// - 宿舎：幅・奥行き・階数・屋根を戸ごとに変え、2 か所で路地を通す。段をまたぐ家 1 戸、下の段へ張り出す木のデッキ 2 か所
// - 段の上：家のあいだを曲がって抜ける路地、小さな広場 2 か所（路地の角）。段の縁は生垣・白い塀・切れ目・植え込みの塊を不規則に並べ、擁壁の前に植え込みの塊を置く
// - 研究員の場所（K.spot）と歩ける道（K.path）：ふもとの輪・各段の小道の輪・丘を巻く斜路（散歩道）、路地とデッキ（寄り道）、階段・橋、湖の遊歩道と運河の商店街へ
// - 夜：窓の明かりは家ごとに灯る割合と明るさを変える。玄関灯・庭の低い光・道の光は間隔と強さを不規則にする
import * as THREE from 'three';
import { M, rng } from './kit.js';
import * as S from './site.js';
import { MAT, LEAF, BLOSSOM, AWNING, SHIRT, ZONE_LIGHT, K as KL } from './palette.js';

const T = S.TERR, Q = S.Q, TAU = Math.PI * 2;
const yb = i => (i < 0 ? Q : T[i].y);   // 段 i の床の高さ（-1 はふもと）
// 段の輪郭（plan-d.js の S.ellipse(e.cx, e.cz, e.rx, e.rz, 44, 0.12, 0.05, 3 + i) と同じ式の連続版）
function ep(i, a) {
  const e = T[i], s = 3 + i, r = 1 + 0.05 * Math.sin(a * 3 + s) * Math.cos(a * 2 + s * 2), x = Math.cos(a) * e.rx * r, z = Math.sin(a) * e.rz * r, c = Math.cos(0.12), n = Math.sin(0.12);
  return [e.cx + x * c - z * n, e.cz + x * n + z * c];
}
// 帯 i の点：内の擁壁（楕円 i+1、ふもとは楕円 0）から外向きに d
function P(i, a, d) {
  const o = ep(Math.max(i, 0), a), b = ep(Math.max(i, 0) + 1, a), l = Math.hypot(o[0] - b[0], o[1] - b[1]), nx = (o[0] - b[0]) / l, nz = (o[1] - b[1]) / l, base = i < 0 ? o : b;
  return { x: base[0] + nx * d, z: base[1] + nz * d, nx, nz, ry: Math.atan2(nx, nz), w: l };
}
const W = (i, a) => P(i, a, 0).w;
// 帯 i の d の線に沿って dist m 進んだ角
function walkA(i, a, d, dist) {
  const st = Math.sign(dist) * 0.002; let s = 0, p = P(i, a, d);
  while (s < Math.abs(dist)) { a += st; const q = P(i, a, d); s += Math.hypot(q.x - p.x, q.z - p.z); p = q; }
  return a;
}
const angNear = (a, b, m) => Math.abs(((a - b) % TAU + TAU * 1.5) % TAU - Math.PI) < m;
const inArc = (a, a0, a1) => [-TAU, 0, TAU].some(o => a + o >= a0 && a + o <= a1);
// 段の小道の中心線：外の縁から 1.6〜2.5 m 内（2 つの周期で揺らし、同心円の線に見せない）。ふもとは楕円 0 から 3.35 m 外
const ringD = (i, a) => (i < 0 ? 3.35 : Math.max(LANDS.some(l => l[0] === i && inArc(a, l[1], l[2])) ? 3.1 + LANDS.find(l => l[0] === i && inArc(a, l[1], l[2]))[3] : 2.75, W(i, a) - 1.6 - 0.45 * (1 + 0.7 * Math.sin(3 * a + i * 1.7) + 0.3 * Math.sin(7 * a + i))));   // 2.75 m 以上：擁壁ぎわの斜路・階段（d 0.1〜1.9、手すり 1.85）から離す
// 階段 [段, 角, 踊り場の立ち話（0 なし・1 場所・2 人も）, 入口の角]。帯 3 は斜路の下端と階段の下端のあいだを入口にする（両方の手すりの外）
const RAMP3 = walkA(3, -5.6, 1.1, 0.7);
const STAIRS = [[-1, 1.25, 0], [-1, 2.55, 0], [-1, -1.5, 0], [0, 0.35, 2], [0, 2.5, 0], [1, 0.3, 1], [1, -1.2, 0], [2, 0.4, 2], [2, -2.4, 0], [3, 1.25, 1, RAMP3], [3, 2.45, 0]];
const landEx = (i, a) => (i < 0 || W(i, a) < 5.5 ? 0 : 1.4);   // 踊り場を外へ広げる幅（狭い段では広げない）
const LANDS = STAIRS.filter(([i]) => i >= 0).map(([i, a]) => [i, walkA(i, a, 1.1, -1.3) - 0.04, walkA(i, a, 1.1, 1.3) + 0.04, landEx(i, a)]);
// 家の形の寸法 [半分の間口, 半分の奥行き, 高さ]（形 t ごと。大きさ s を掛ける）
const DIM = [[3.1, 2.5, 5.4], [2.8, 2.5, 8.2], [3.0, 2.4, 6.6], [3.0, 2.3, 5.1], [2.9, 2.3, 5.1], [3.3, 2.4, 9.5], [2.9, 2.6, 5.6], [2.9, 2.3, 3.8], [2.9, 2.4, 4.2], [3.4, 3.0, 3.0], [2.7, 2.3, 7.0]];

export function build(K) {
  const { G, GW, L } = K, night = K.night, rnd = rng(31), lr = rng(77);   // lr：夜の光だけが使う乱数（昼と夜で形を同じにする）
  const gaps = [[], [], [], [], []];       // 段の縁の生垣を切る角（階段の上端・斜路の乗り継ぎ・橋・デッキ・テラス）
  const RES = [];                          // 擁壁ぎわ（d < 2）を使う物の角の範囲 [段, a0, a1]（階段・斜路）
  const FOOT = [];                         // 家の床の範囲（道・場所・植え込みの検査に使う）
  const joins = [[], [], [], [], []];      // 段の小道の輪へつなぐ角（添字は段 + 1）
  const pts = (i, a, d, dy = 0) => { const p = P(i, a, d); return [p.x, yb(i) + dy, p.z]; };
  const ringPt = (i, a) => { joins[i + 1].push(a); return pts(i, a, ringD(i, a)); };
  const dA = (i, a, len) => len * 0.01 / Math.hypot(P(i, a + 0.01, 2).x - P(i, a, 2).x, P(i, a + 0.01, 2).z - P(i, a, 2).z);
  const face = (a, b) => Math.atan2(b[0] - a[0], b[2] - a[2]);
  const seat = (p, rot, pose = 'stand') => ({ x: p[0], y: p[1], z: p[2], rot, pose });
  // 道の線から m 以内（道の高さが物の足元の -1.8〜+1.5 m）に入るか。人・小物・木・植え込みを道に置かないために使う
  function nearPath(x, y, z, m) {
    for (const q of K.paths) {
      if (q.zone !== K.zone) continue;
      for (let k = 1; k < q.pts.length; k++) {
        const A = q.pts[k - 1], B = q.pts[k], dx = B[0] - A[0], dz = B[2] - A[2], L = dx * dx + dz * dz, t = L ? Math.max(0, Math.min(1, ((x - A[0]) * dx + (z - A[2]) * dz) / L)) : 0, py = A[1] + (B[1] - A[1]) * t;
        if (py > y - 1.8 && py < y + 1.5 && Math.hypot(x - A[0] - dx * t, z - A[2] - dz * t) < m) return true;
      }
    }
    return false;
  }
  const nearSeat = (x, y, z, m) => K.spots.some(q => q.zone === K.zone && q.seats.some(t => Math.abs(t.y - y) < 1.5 && Math.hypot(t.x - x, t.z - z) < m));
  const clear = (x, y, z, m) => !nearPath(x, y, z, m) && !nearSeat(x, y, z, m);
  const later = [];   // 道がすべて決まってから置く物（道に掛かる物は置かない）
  const man = (s, o = {}) => { const sh = SHIRT[Math.floor(rnd() * SHIRT.length)]; later.push(() => { if (!nearPath(s.x, s.y, s.z, 0.55)) K.person(s.x, s.y, s.z, { pose: s.pose === 'sit' ? 'sit' : 'stand', ry: s.rot, shirt: sh, ...o }); }); };
  // ベンチ（K.prop）の席 j（-1 か 1）に座る人。席の位置は gen-spots と同じ（局所 x = ±0.4）
  const sitBench = (x, y, z, ry, j) => K.person(x + Math.cos(ry) * 0.4 * j, y, z - Math.sin(ry) * 0.4 * j, { pose: 'sit', ry, shirt: SHIRT[Math.floor(rnd() * SHIRT.length)] });
  // 立ち話：中心 c、向き r の線上に距離 dist で向き合う 2 人（n = 3 は横から 1 人）
  function talk(c, r, dist = 1.05, n = 2, id) {
    const ux = Math.sin(r) * dist / 2, uz = Math.cos(r) * dist / 2, s = [[c[0] - ux, c[1], c[2] - uz], [c[0] + ux, c[1], c[2] + uz]];
    if (n === 3) s.push([c[0] + Math.cos(r) * dist * 0.8, c[1], c[2] - Math.sin(r) * dist * 0.8]);
    const seats = s.map(p => seat(p, face(p, c)));
    K.spot('stand', seats, { talk: dist, id });
    return seats;
  }
  const warm = (k, c = ZONE_LIGHT.housing) => new THREE.Color(c).multiplyScalar(k);
  // 家ごとの夜の明かり：灯る窓の割合 r、明るさ k、色（電球色 2700 K か 3000 K）、玄関灯の有無と強さ、庭の低い光の有無
  const lightProf = () => ({ r: 0.2 + lr() * 0.7, k: 0.5 + lr() * 0.5, c: lr() < 0.3 ? KL.k3000 : ZONE_LIGHT.housing, porch: lr() < 0.7, pk: 0.18 + lr() * 0.4, pr: 1.1 + lr() * 1.5, yard: lr() < 0.45 });

  // 局所の座標系（x：間口、z：前、y：床から上）。s は水平の大きさの倍率
  const F = (x, y, z, ry, s = 1) => {
    const c = Math.cos(ry), sn = Math.sin(ry), w = (lx, lz) => [x + (lx * c + lz * sn) * s, z + (-lx * sn + lz * c) * s];
    return {
      x, y, z, ry, s, w,
      box(B, lx, lz, bw, bd, y0, y1, col) { const [X, Z] = w(lx, lz); K.box(B, X, Z, bw * s, bd * s, y + y0, y + y1, ry, col); },
      geo(B, g, col, lx, ly, lz) { g.scale(s, 1, s); g.translate(lx * s, ly, lz * s); B.add(g, col, M(x, y, z, ry)); },
      pt(lx, ly, lz) { const [X, Z] = w(lx, lz); return [X, y + ly, Z]; },
    };
  };
  // 窓：ガラス（GW）と、夜は家ごとの割合で電球色の明かり（L）
  const win = (f, lx, lz, bw, y0, y1, lp) => { f.box(GW, lx, lz, bw, 0.12, y0, y1, MAT.glassWarm); if (night && lr() < lp.r) f.box(L, lx, lz + 0.05, bw - 0.2, 0.04, y0 + 0.1, y1 - 0.1, warm(lp.k * (0.75 + lr() * 0.25), lp.c)); };
  // 玄関：扉・庇・玄関灯（家ごとに有無と強さ）。近い視点では表札と郵便受け（mail：0 柱・1 壁・2 木の柱と箱）
  const door = (f, lx, lz, col, lp, mail = 0) => {
    f.box(G, lx, lz, 1.0, 0.14, 0, 2.2, col); f.box(G, lx, lz + 0.45, 1.6, 0.9, 2.4, 2.55, MAT.white);
    if (night && lp.porch) { f.box(L, lx, lz + 0.45, 0.5, 0.3, 2.36, 2.4, warm(lp.k, lp.c)); const [X, Z] = f.w(lx, lz + 1.2); K.pool(X, f.y, Z, lp.pr, lp.c, lp.pk); }
    if (!K.near(f.x, f.z)) return;
    later.push(() => { const q = f.pt(lx + (mail === 1 ? -0.85 : 1.4), 0, lz + 0.4); if (clear(...q, 0.7)) mbox(f, lx, lz, mail); });
  };
  const mbox = (f, lx, lz, mail) => {
    f.box(G, lx + 0.95, lz + 0.05, 0.42, 0.04, 1.35, 1.55, MAT.wood);
    if (mail === 0) { f.box(G, lx + 1.4, lz + 0.35, 0.08, 0.08, 0, 1.0, MAT.metal); f.box(G, lx + 1.4, lz + 0.35, 0.4, 0.28, 1.0, 1.3, MAT.metalDark); }
    else if (mail === 1) f.box(G, lx - 0.85, lz + 0.1, 0.35, 0.12, 1.1, 1.45, AWNING[2]);
    else { f.box(G, lx + 1.4, lz + 0.4, 0.12, 0.12, 0, 1.05, MAT.wood); f.box(G, lx + 1.4, lz + 0.4, 0.5, 0.36, 1.05, 1.4, AWNING[0]); }
  };
  const prism = (len, span, h, ax = 0) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-span / 2, 0), new THREE.Vector2(span / 2, 0), new THREE.Vector2(ax, h)]), { depth: len, bevelEnabled: false }); g.translate(0, 0, -len / 2); g.rotateY(Math.PI / 2); return g; };
  // 植え込みの塊（高さ約 1〜1.6 m の丸い低木）
  const clump = (x, y, z, r, col) => G.add(new THREE.IcosahedronGeometry(r, 0), col || LEAF[Math.floor(rnd() * LEAF.length)], M(x, y + r * 0.6, z, rnd() * 3, 1.25, 0.8, 1.1));
  // 足元の光のたまり（夜のみ）。r と k は呼ぶ側が不規則に決める
  const glow = (p, r, k, c = ZONE_LIGHT.footlight) => K.pool(p[0], p[1], p[2], r, c, k);

  // 路地：帯 i の (a0,d0)→(a1,d1)。角に bend の膨らみを足して曲げる。幅 w の舗装と歩ける道（walk）を登録する。fromRing は始点を段の小道につなぐ
  function alley(i, a0, d0, a1, d1, bend, w = 1.6, fromRing = true, n = 8) {
    if (fromRing) { d0 = ringD(i, a0); joins[i + 1].push(a0); }
    const y = yb(i), mid = [], Lf = [], Rt = [];
    for (let k = 0; k <= n; k++) { const t = k / n; mid.push(pts(i, a0 + (a1 - a0) * t + bend * Math.sin(Math.PI * t), d0 + (d1 - d0) * t)); }
    mid.forEach((p, k) => { const q0 = mid[Math.max(0, k - 1)], q1 = mid[Math.min(n, k + 1)], tx = q1[0] - q0[0], tz = q1[2] - q0[2], l = Math.hypot(tx, tz) || 1, nx = -tz / l * w / 2, nz = tx / l * w / 2; Lf.push([p[0] + nx, p[2] + nz]); Rt.push([p[0] - nx, p[2] - nz]); });
    K.flat(G, Lf.concat(Rt.reverse()), [], y + 0.06, MAT.pavingDark);
    K.path(mid, 'walk');
    return mid;
  }
  const ring = (i, d0, d1, n = 64) => { const o = [], h = []; for (let k = 0; k < n; k++) { const a = k / n * TAU; const p = P(i, a, d0(a)), q = P(i, a, d1(a)); o.push([q.x, q.z]); h.push([p.x, p.z]); } return [o, h]; };

  // ================= ふもと：丘を囲む道（散歩の輪）、草地、湖の遊歩道・運河の商店街・公園への道
  {
    const [o, h] = ring(-1, () => 2.3, () => 4.4); K.flat(G, o, [h], Q + 0.04, MAT.paving);
    const ok = (x, z) => S.inside(S.SITE, x, z) && !S.inside(S.offset(S.WATER, 5.5), x, z) && z > 25;
    const dOut = a => { let d = 13; while (d > 4.6) { const p = P(-1, a, d); if (ok(p.x, p.z)) break; d -= 0.5; } return d; };
    const [mo, mi] = ring(-1, () => 4.45, dOut); K.flat(G, mo, [mi], Q + 0.02, MAT.meadow);
    // 道の外の木：間隔と大きさを不規則に
    for (let a = 0, s = 0; a < TAU; a += 0.18 + rnd() * 0.32) {
      if (dOut(a) < 10 || angNear(a, 0.55, 0.25) || angNear(a, -1.1, 0.14) || angNear(a, 0.1, 0.14)) continue;
      const t = P(-1, a, 7.5 + rnd() * 2.5); K.tree(t.x, Q, t.z, 0.65 + rnd() * 0.45, (s++) % 3 ? 'round' : 'blossom');
    }
    // 道の光：足元灯のたまりを不規則な間隔・大きさ・強さで（1〜3 か所ずつ寄せる）
    for (let a = -1.6; a < 2.9; a += 0.35 + lr() * 0.6) { const n = 1 + Math.floor(lr() * 2.5); for (let j = 0; j < n; j++) glow(pts(-1, a + j * 0.035, 4.6), 1.1 + lr() * 1.3, 0.12 + lr() * 0.2); }
    // 湖の西岸の遊歩道へ（東、待ち合わせの街灯）と、運河の商店街の南端へ（北東）
    const shore = S.offset(S.WATER, 3);
    for (const a of [0.1, -1.1]) {
      const p = P(-1, a, 3.4); let best = null, bd = 1e9;
      for (const [x, z] of shore) { const dd = Math.hypot(x - p.x, z - p.z); if (dd < bd && z > 20) { bd = dd; best = [x, z]; } }
      K.beam(G, p.x, p.z, best[0], best[1], Q, Q + 0.06, 2.6, MAT.paving);
      K.path([ringPt(-1, a), [best[0], Q, best[1]]], 'walk');
    }
    { // 待ち合わせ：湖への道の付け根の街灯
      const lp = pts(-1, 0.16, 6.2), ry = P(-1, 0.1, 0).ry; K.prop('lamp', ...lp, 0);
      const s1 = seat(pts(-1, 0.06, 5.3), ry + Math.PI), s2 = seat(pts(-1, 0.14, 5.3), ry + Math.PI * 0.9);
      K.spot('meet', [s1, s2], { gaze: pts(-1, 0.1, -2, 3), id: 'housing-meet-lake' }); man(s1);
    }
  }

  // ================= 公園（南東のふもと）：草地・砂場・滑り台・ぶらんこ・登る半球・シーソー・ベンチの溜まり
  {
    const cx = -57, cz = 100, y = Q;
    { const p = P(-1, 0.55, 3.4); K.beam(G, p.x, p.z, cx - 6, cz - 4, Q, Q + 0.06, 2.4, MAT.paving); K.path([ringPt(-1, 0.55), [cx - 6, y, cz - 4]], 'walk'); }
    K.flat(G, S.ellipse(cx, cz, 11, 7.5, 24, 0.1), [], y + 0.05, MAT.lawn);
    K.slab(G, S.ellipse(cx + 3, cz + 1, 3.6, 2.6, 16), [S.ellipse(cx + 3, cz + 1, 3.2, 2.2, 16)], y, y + 0.3, MAT.wood);
    K.flat(G, S.ellipse(cx + 3, cz + 1, 3.2, 2.2, 16), [], y + 0.2, MAT.sand);
    // 滑り台：台・梯子・滑る板
    K.box(G, cx - 5, cz - 1, 1.4, 1.4, y + 1.6, y + 1.8, 0, MAT.plank);
    for (const [dx, dz] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]]) K.cyl(G, cx - 5 + dx, cz - 1 + dz, 0.07, 0.07, y, y + 3.6, 4, MAT.metal);
    K.box(G, cx - 5, cz - 1, 1.6, 1.6, y + 3.6, y + 3.75, 0, AWNING[1]);
    K.seg(G, [cx - 4.3, y + 1.7, cz - 1], [cx - 1.6, y + 0.3, cz - 1], 0.7, 0.1, AWNING[2]);
    K.seg(G, [cx - 5.7, y + 1.7, cz - 1], [cx - 6.6, y, cz - 1], 0.6, 0.08, MAT.metal);
    // ぶらんこ：A 字の脚と横木、座面
    for (const dx of [-1.8, 1.8]) { K.seg(G, [cx - 2 + dx, y, cz + 4.3], [cx - 2 + dx, y + 2.4, cz + 3.5], 0.1, 0.1, AWNING[0]); K.seg(G, [cx - 2 + dx, y, cz + 2.7], [cx - 2 + dx, y + 2.4, cz + 3.5], 0.1, 0.1, AWNING[0]); }
    K.beam(G, cx - 3.9, cz + 3.5, cx - 0.1, cz + 3.5, y + 2.35, y + 2.5, 0.12, AWNING[0]);
    if (K.near(cx, cz)) for (const dx of [-0.9, 0.9]) { K.box(G, cx - 2 + dx, cz + 3.5, 0.5, 0.25, y + 0.45, y + 0.5, 0, MAT.wood); for (const s of [-0.22, 0.22]) K.box(G, cx - 2 + dx + s, cz + 3.5, 0.03, 0.03, y + 0.5, y + 2.35, 0, MAT.metal); }
    // 登る半球とシーソー
    G.add(new THREE.SphereGeometry(1.6, 6, 3, 0, TAU, 0, Math.PI / 2), AWNING[3], M(cx + 4, y, cz - 4));
    K.box(G, cx + 7, cz + 3, 0.3, 0.3, y, y + 0.5, 0, MAT.metal); K.beam(G, cx + 5.4, cz + 3, cx + 8.6, cz + 3, y + 0.5, y + 0.62, 0.3, AWNING[5]);
    // 遊具の利用位置（event）：滑り台の台の上、ぶらんこ 2 席、シーソーの両端、半球の前
    K.spot('event', [seat([cx - 5, y + 1.8, cz - 1], Math.PI / 2)], { gaze: [cx - 1.6, y, cz - 1], id: 'housing-park-slide' });
    const sw = [-0.9, 0.9].map(dx => seat([cx - 2 + dx, y, cz + 3.5], 0, 'sit'));
    K.spot('event', sw, { gaze: [cx - 2, y + 1, cz + 9], id: 'housing-park-swing' }); man(sw[0]);
    K.spot('event', [seat([cx + 5.6, y, cz + 3], Math.PI / 2, 'sit'), seat([cx + 8.4, y, cz + 3], -Math.PI / 2, 'sit')], { talk: 2.8, id: 'housing-park-seesaw' });
    K.spot('event', [seat([cx + 4, y, cz - 2], Math.PI, 'lean')], { gaze: [cx + 4, y + 1, cz - 4], id: 'housing-park-dome' });
    // 木とベンチの溜まり（親どうしが話す場所）。ベンチは公園の中を向く
    for (let k = 0; k < 9; k++) { const a = k / 9 * TAU + 0.3 + rnd() * 0.25; K.tree(cx + Math.cos(a) * (12 + rnd()), y, cz + Math.sin(a) * (8.2 + rnd()), 0.6 + rnd() * 0.4, k % 3 ? 'round' : 'blossom'); }
    for (const [dx, dz] of [[-7.5, 4.5], [-4.5, 6.2]]) { const ry = Math.atan2(-dx, -dz); K.prop('bench', cx + dx, y, cz + dz, ry); if (dx === -7.5) sitBench(cx + dx, y, cz + dz, ry, 1); }
    const pt = talk([cx + 1.5, y, cz - 2.6], Math.PI / 2, 1.1, 2, 'housing-park-parents'); man(pt[0]); man(pt[1]);
    K.spot('meet', [seat([cx - 7.2, y, cz - 5.2], face([cx - 7.2, 0, cz - 5.2], [cx, 0, cz]))], { gaze: [cx, y + 1, cz], id: 'housing-meet-park' });
    // 公園の中の散歩の輪（遊具とベンチのあいだを通す）
    K.path([[cx - 6, cz - 4], [cx - 8, cz + 1], [cx - 5, cz + 5.2], [cx + 1, cz + 5.8], [cx + 4.5, cz + 5.6], [cx + 9.8, cz + 3.5], [cx + 8, cz - 4.8], [cx + 1, cz - 7], [cx - 6, cz - 4]].map(([x, z]) => [x, y, z]), 'walk');
    glow([cx - 6, y, cz + 5.4], 3.4, 0.45); glow([cx + 7, y, cz - 2], 2.2, 0.25); glow([cx - 9, y, cz - 2], 1.5, 0.3);
  }

  // ================= 階段：帯 i の内の擁壁に沿って 2 つの段（1.8 m ずつ、蹴上げ 0.18）と踊り場（ベンチ）
  function stairs(i, a, talkN, fa) {
    const y0 = yb(i), y1 = yb(i + 1), d = 1.1, aF = fa ?? walkA(i, a, d, -6.9), aS = walkA(i, a, d, -4.9), a0 = walkA(i, a, d, -1.3), a1 = walkA(i, a, d, 1.3), aE = walkA(i, a, d, 4.9);
    const p = (an, dd = d) => P(i, an, dd), pS = p(aS), pL0 = p(a0), pL1 = p(a1), pE = p(aE), ym = (y0 + y1) / 2;
    RES.push([i, (fa == null ? aF : aS) - 0.04, aE + 0.04]);
    for (const [A, B, ya, yc] of [[pS, pL0, y0, ym], [pL1, pE, ym, y1]]) {
      K.stairs(G, [A.x, ya, A.z], [B.x, yc, B.z], 1.8, MAT.stone, 0.18);
      for (let j = 1; j < 3; j++) { const t = j / 3; K.beam(G, A.x + (B.x - A.x) * t, A.z + (B.z - A.z) * t, B.x, B.z, ya, ya + (yc - ya) * t - 0.2, 1.7, MAT.concrete); }
      // 段鼻の足元灯：擁壁の側の低い細い帯（明るさを階段ごとに変える）
      if (night) { const o = 0.85; K.seg(L, [A.x - A.nx * o, ya + 0.32, A.z - A.nz * o], [B.x - B.nx * o, yc + 0.32, B.z - B.nz * o], 0.05, 0.05, warm(0.6 + lr() * 0.4, ZONE_LIGHT.footlight)); }
      K.rail(G, [[A.x + A.nx * 0.85, ya, A.z + A.nz * 0.85], [B.x + B.nx * 0.85, yc, B.z + B.nz * 0.85]], MAT.metal);
    }
    // 踊り場（外へ広げてベンチを置く）と上端の渡り
    const ex = landEx(i, a), pm = P(i, a, d + ex / 2);
    K.beam(G, pL0.x + pL0.nx * ex / 2, pL0.z + pL0.nz * ex / 2, pL1.x + pL1.nx * ex / 2, pL1.z + pL1.nz * ex / 2, y0, ym, 1.8 + ex, MAT.stone);
    K.beam(G, pE.x, pE.z, P(i, aE, -1.8).x, P(i, aE, -1.8).z, y0, y1 + 0.02, 1.8, MAT.stone);
    const bp = P(i, a, d + ex + 0.2), bx = bp.x, bz = bp.z;
    if (ex > 0) { K.prop('bench', bx, ym, bz, bp.ry); if (lr() < 0.75) glow([pm.x, ym, pm.z], 1.6 + lr() * 1.2, 0.3 + lr() * 0.3); }
    if (i + 1 <= 4) gaps[i + 1].push(aE);
    // 道：下の段 → 踊り場 → 上の段の小道（頂上は頂上の広場へ別につなぐ）
    const S0 = [pS.x, y0, pS.z], L0 = [pL0.x, ym, pL0.z], L1 = [pL1.x, ym, pL1.z], E = [pE.x, y1, pE.z];
    const pF = p(aF), F0 = [pF.x, y0, pF.z];
    K.path([F0, S0], 'walk'); K.path([S0, L0], 'stairs'); K.path([L0, L1], 'walk'); K.path([L1, E], 'stairs');
    const top = i + 1 < 4 ? ringPt(i + 1, aE) : [P(i, aE, -2.5).x, y1, P(i, aE, -2.5).z];
    K.path([E, top], 'walk');
    if (i < 0) K.path([ringPt(-1, aF), F0], 'walk');
    // 踊り場の立ち話（ベンチの前、0.55 m ずつ離れて向き合う）
    if (talkN) { const c = [pm.x, ym, pm.z], s = talk(c, Math.atan2(-pm.nz, pm.nx), 1.1, 2, `housing-landing-${i}-${a}`); if (talkN === 2) { man(s[0]); man(s[1]); sitBench(bx, ym, bz, bp.ry, -1); } }
    return { i, a, aF, aS, aE, top };
  }
  const sp = STAIRS.map(([i, a, t, fa]) => stairs(i, a, t, fa));
  const summitIn = [];   // 頂上へ着く点
  sp.filter(s => s.i === 3).forEach(s => summitIn.push(s.top));

  // ================= 斜路：ふもとから頂上まで丘を巻く（帯 k-1 の内の擁壁に沿って y を上げる）。幅 1.8 m。散歩道として登録する
  {
    const RA = [0.35, -0.75, -2.0, -3.6, -5.6, -8.18];
    const a0 = walkA(-1, RA[0], 1.1, 1.0); let prev = [ringPt(-1, a0), pts(-1, a0, 1.1)];
    for (let k = 0; k < 5; k++) {
      const i = k - 1, ya = yb(i), yc = yb(k), d = 1.0, as = [];
      RES.push([i, RA[k + 1] - 0.05, RA[k] + 0.05]);
      for (let a = RA[k]; a > RA[k + 1]; a -= 0.02) as.push(a);
      as.push(RA[k + 1]);
      const P3 = as.map(a => P(i, a, d)); let len = 0; const cum = [0]; for (let j = 1; j < P3.length; j++) cum.push(len += Math.hypot(P3[j].x - P3[j - 1].x, P3[j].z - P3[j - 1].z));
      const seg = [];
      for (let j = 0; j < P3.length; j += 6) seg.push(j);
      if (seg[seg.length - 1] !== P3.length - 1) seg.push(P3.length - 1);
      const line = [];
      for (let s = 1; s < seg.length; s++) {
        const A = P3[seg[s - 1]], B = P3[seg[s]], yA = ya + (yc - ya) * cum[seg[s - 1]] / len, yB = ya + (yc - ya) * cum[seg[s]] / len;
        K.beam(G, A.x, A.z, B.x, B.z, ya, yA - 0.05, 1.8, MAT.concrete);
        K.seg(G, [A.x, yA, A.z], [B.x, yB, B.z], 1.85, 0.2, MAT.paving);
        line.push([A.x, yA + 0.1, A.z]);
        if (lr() < 0.22) { if (night) K.box(L, A.x - A.nx * 0.88, A.z - A.nz * 0.88, 0.4, 0.05, yA + 0.3, yA + 0.42, A.ry, ZONE_LIGHT.footlight); glow([A.x, yA + 0.1, A.z], 1.5 + lr() * 1.3, 0.22 + lr() * 0.25); }
      }
      { const B = P3[P3.length - 1]; line.push([B.x, yc + 0.1, B.z]); const u = P(i, RA[k + 1], -1.4), v = P(i, RA[k + 1], 1.9); K.beam(G, u.x, u.z, v.x, v.z, yc - 0.3, yc + 0.07, 1.8, MAT.paving); }   // 上端の踊り場（斜路から上の段へ渡る床）
      K.rail(G, seg.map(j => { const p = P(i, as[j], d + 0.85); return [p.x, ya + (yc - ya) * cum[j] / len + 0.1, p.z]; }), MAT.metal);
      K.path([...prev, line[0]], 'walk'); K.path(line, 'ramp');
      // 乗り継ぎ：上の段の縁から内の擁壁まで帯を横切る舗装（上の段の小道と交わる）
      if (k < 4) {
        const aT = k === 3 ? RAMP3 : walkA(k, RA[k + 1], 1.1, 1.0), o = P(k, aT, W(k, aT)), n = P(k, aT, 0.1); K.beam(G, o.x, o.z, n.x, n.z, yc, yc + 0.07, 1.8, MAT.paving); gaps[k].push(RA[k + 1], aT);
        RES.push([k, RA[k + 1] - 0.05, aT + 0.05]);
        K.path([line[line.length - 1], pts(k, RA[k + 1], W(k, RA[k + 1]) - 0.3), ringPt(k, aT)], 'walk'); prev = [ringPt(k, aT), pts(k, aT, 1.1)];
      } else { gaps[4].push(RA[5]); const t = pts(3, RA[5], -1.2, yb(4) - yb(3) + 0.1); K.path([line[line.length - 1], t], 'walk'); summitIn.push(t); }
    }
  }

  // ================= 研究員宿舎：最下段（帯 0）の南。上の段の擁壁を背にした 10 戸。戸ごとに幅・奥行き・階数・屋根・色を変え、2 か所で路地を通す
  const dormAlleys = [];
  {
    const y = yb(0), A1 = 1.95, roofAt = 1.12;   // 屋上庭園の戸の角（間口 4.4 m の 2 階建て。橋とベンチを載せる）
    const KINDS = ['g', 'p', 'f', 'w', 'p', 'g', 'f', 'w', 'g', 'p', 'w', 'g'];
    let a = 0.72, k = 0, RU = null;
    while (a < A1 - 0.04) {
      if (k === 3 || k === 7) { const a2 = walkA(0, a, 2, 2.8); dormAlleys.push((a + a2) / 2); a = a2; }
      let a1 = Math.min(A1, walkA(0, a, 2, 2.9 + rnd() * 1.4)); const roof = !RU && a1 >= roofAt; if (roof) a1 = walkA(0, a, 2, 4.4);
      const am = (a + a1) / 2, c = P(0, am, 0);
      const wr = Math.hypot(P(0, a1, 2).x - P(0, a, 2).x, P(0, a1, 2).z - P(0, a, 2).z) + 0.05;
      const kind = roof ? (k % 2 ? 'w' : 'g') : KINDS[k % KINDS.length];
      const D1 = Math.max(2.8, Math.min(Math.min(ringD(0, a), ringD(0, am), ringD(0, a1)) - 1.4, 3.3 + rnd() * 1.3)), D2 = D1 - Math.min(0.8 + rnd() * 0.8, roof ? D1 - 2.2 : 9);
      if (roof) RU = { a, wr: 4.45 };
      const f = F(c.x, y, c.z, c.ry), wall = [MAT.whiteWarm, MAT.white, MAT.shade, MAT.whiteWarm][Math.floor(rnd() * 4)], lp = lightProf();
      const [fx, , fz] = f.pt(0, 0, D1 / 2); FOOT.push({ x: fx, z: fz, ry: c.ry, hw: wr / 2, hd: D1 / 2, y0: y, y1: y + 6.8, tag: 'dorm' + k });
      f.box(G, 0, D1 / 2, wr, D1, 0, 3.2, wall);                                        // 1 階
      if (kind === 'f') {                                                                 // 平屋：屋上の木のデッキとパーゴラ
        f.box(G, 0, D1 / 2, wr + 0.1, D1 + 0.4, 3.2, 3.5, MAT.white); f.box(G, 0, D1 / 2, wr - 0.5, D1 - 0.6, 3.5, 3.58, MAT.plank);
        if (K.near(c.x, c.z)) { for (const s of [-1, 1]) f.box(G, s * (wr / 2 - 0.5), D1 - 0.6, 0.1, 0.1, 3.58, 5.6, MAT.wood); f.box(G, 0, D1 / 2, wr - 0.8, D1 - 0.6, 5.6, 5.7, MAT.wood); K.prop('planter', ...f.pt(-wr / 2 + 0.7, 3.58, 0.8)); }
      } else {
        f.box(G, 0, (D1 + 0.6) / 2, wr + 0.1, D1 + 0.6, 3.2, 3.7, MAT.white);           // 床の板（張り出して庇）
        f.box(G, 0, D2 / 2, wr, D2, 3.7, 6.4, kind === 'w' ? MAT.wood : wall);          // 2 階（下がる量は戸ごと）
        if (kind === 'p') f.geo(G, prism(wr + 0.3, D2 + 0.6, 1.5), k % 2 ? MAT.roofClay : MAT.roofSlate, 0, 6.4, D2 / 2);
        else { f.box(G, 0, D2 / 2, wr + 0.1, D2 + 0.5, 6.4, 6.8, MAT.white); f.box(G, 0, D2 / 2 - 0.1, wr - 0.4, D2 - 0.5, 6.8, 6.95, MAT.lawn2); if (k % 3 === 1) K.tree(...f.pt(0, 6.95, D2 / 2), 0.38, 'round'); }
        win(f, 0, D2 + 0.01, Math.max(0.9, wr - 1.2 - rnd() * 1.0), 4.0, 6.1, lp);
        f.box(G, 0, D1 + 0.25, wr - 0.6, 0.35, 3.7, 4.2, k % 4 === 2 ? MAT.white : MAT.wood); // バルコニーの腰壁
        if (K.near(c.x, c.z) && k % 2) K.prop('planter', ...f.pt(wr / 2 - 0.8, 3.7, D1 - 0.2));
      }
      f.box(G, wr / 2, D1 / 2 + 0.2, 0.25, D1 + 0.8, 0, kind === 'f' ? 3.5 : 6.8, MAT.white);   // 戸の間の袖壁
      win(f, -0.6, D1 + 0.01, Math.max(0.8, wr - 2.3 - rnd() * 0.5), 0.4 + (k % 3) * 0.2, 2.8, lp);
      door(f, wr / 2 - 0.9, D1 + 0.02, AWNING[(k * 5 + 1) % 6], lp, 1);
      K.path([f.pt(wr / 2 - 0.9, 0, D1 + 0.4), f.pt(wr / 2 - 0.9, 0, D1 + 1.3)], 'door');
      if (K.near(c.x, c.z)) { const q = f.pt(-wr / 2 + 0.6, 0, D1 + 0.65), kk = k % 3, ry = c.ry; later.push(() => { if (!clear(...q, 1.1)) return; if (kk === 0) K.prop('bike', ...q, ry + Math.PI / 2); else if (kk === 1) K.prop('planter', ...q); }); }
      a = a1; k++;
    }
    // 宿舎の路地：段の小道から擁壁の足元の溜まりへ（1 本目は一人のベンチ、2 本目は自転車置き場と立ち話）
    dormAlleys.forEach((ag, j) => {
      const m = alley(0, ag, 0, ag + 0.012, 1.5, 0.01, 1.4), end = m[m.length - 1], ry = P(0, ag, 0).ry, sp0 = pts(0, ag + 0.012, 0.55);
      if (j === 0) {
        const s = seat(sp0, ry, 'sit'); K.spot('solo', [s], { gaze: pts(0, ag, 12, 1.2), id: 'housing-solo-alley' }); man(s);
        if (K.near(end[0], end[2])) K.box(G, sp0[0], sp0[2], 0.8, 0.45, y + 0.38, y + 0.45, ry, MAT.wood);
        glow(end, 1.2, 0.35, KL.k3000);
      } else {
        talk(pts(0, ag + 0.006, 2.4), ry + Math.PI / 2, 1.0, 2, 'housing-stand-alley');
        if (K.near(end[0], end[2])) for (const o of [-1, 1]) K.prop('bike', ...pts(0, ag + 0.012 + o * dA(0, ag, 0.85), 0.8), ry);
      }
    });
    // 屋上庭園の溜まり：ベンチと立ち話
    // 屋上の戸の一方の端にベンチ（擁壁を背に外を向く）、他方の端に橋が着く。あいだの前寄りで立ち話
    const aBe = walkA(0, RU.a, 2, 1.1), aBr = walkA(0, RU.a, 2, RU.wr - 1.1), aMi = walkA(0, RU.a, 2, RU.wr / 2);
    const r = P(0, aBe, 1.0), ry = r.ry, ry2 = y + 6.95;
    K.prop('bench', r.x, ry2, r.z, ry);
    const rt = talk(pts(0, aMi, 2.05, 6.95), ry + Math.PI / 2, 1.0, 2, 'housing-stand-roof'); man(rt[0]); man(rt[1]);
    glow([r.x, ry2, r.z], 2.6, 0.35, ZONE_LIGHT.housing);
    // 帯 1 の上の段の縁から屋上庭園へ渡る橋 2 本（帯 1 の小道の上をまたぐ）
    for (const a of [aBr]) {
      const s = P(1, a, -0.6), e = P(0, a, 1.2), ys = yb(2) + 0.05, ye = y + 6.95;
      K.seg(G, [s.x, ys - 0.15, s.z], [e.x, ye - 0.15, e.z], 1.6, 0.3, MAT.plank);
      for (const o of [-0.85, 0.85]) { K.seg(G, [s.x + s.nz * o, ys - 0.25, s.z - s.nx * o], [e.x + e.nz * o, ye - 0.25, e.z - e.nx * o], 0.15, 0.5, MAT.white); K.rail(G, [[s.x + s.nz * o, ys, s.z - s.nx * o], [e.x + e.nz * o, ye, e.z - e.nx * o]], MAT.metal); }
      gaps[2].push(a);
      if (lr() < 0.7) glow([(s.x + e.x) / 2, yb(1), (s.z + e.z) / 2], 1.8 + lr(), 0.3);   // 橋の下の小道を照らす
      K.path([ringPt(2, a), [s.x, ys, s.z]], 'walk'); K.path([[s.x, ys, s.z], [e.x, ye, e.z]], 'bridge');
      K.path([[e.x, ye, e.z], pts(0, a, 1.9, 6.95), pts(0, aBe, 1.9, 6.95)], 'walk');
    }
    // 帯 1 の宿舎の裏：花壇（上の擁壁ぎわ）。長さと間隔を不規則に
    for (let a = 0.9; a < 1.95; a += 0.1 + rnd() * 0.18) {
      if (rnd() < 0.25) continue;
      const p = P(1, a, 0.8), l = 1.6 + rnd() * 1.8;
      K.box(G, p.x, p.z, l, 1.0, yb(1), yb(1) + 0.35, p.ry, MAT.soil); K.box(G, p.x, p.z, l - 0.2, 0.8, yb(1) + 0.35, yb(1) + 0.55, p.ry, BLOSSOM[Math.floor(rnd() * 3)]);
    }
  }

  // ================= 坂の途中の小さな広場（帯 0、宿舎の東端と階段のあいだ）
  {
    const p = P(0, 0.6, 3.6), y = yb(0), c = [p.x, y, p.z];
    K.flat(G, S.ellipse(p.x, p.z, 3.4, 2.6, 14, p.ry), [], y + 0.07, MAT.pavingDark);
    K.tree(p.x - p.nx * 1.6, y, p.z - p.nz * 1.6, 0.7, 'blossom');
    const bx = p.x - p.nz * 1.8 + p.nx * 0.3, bz = p.z + p.nx * 1.8 + p.nz * 0.3; K.prop('bench', bx, y, bz, p.ry); sitBench(bx, y, bz, p.ry, 1);
    talk([p.x + p.nz * 2.0, y, p.z - p.nx * 2.0], p.ry, 1.0, 2, 'housing-cross-p0');
    glow(c, 3.0, 0.38, ZONE_LIGHT.housing);
    K.path([ringPt(0, 0.6), c], 'walk');
  }

  // ================= 戸建て：家ごとに位置・向き・大きさ・形・屋根・色・郵便受け・庭を変える
  // [段, 角, 形, 大きさ, 向きのずれ, 外壁, 屋根, 戸の色, 郵便受け, 庭]。向きは外向きにずれを足し、南（0）〜東（π/2）の近くに収める
  const HOUSES = [
    [0, -0.6, 0, 0.85, 0.15, MAT.whiteWarm, MAT.roofClay, 0, 0, 'veg laundry bike'],
    [0, -0.27, 10, 1.0, 0, MAT.white, MAT.roofSlate, 4, 1, 'bike flower'],
    [0, 0.03, 2, 0.95, -0.2, MAT.whiteWarm, MAT.roofClay, 2, 2, 'table flower laundry'],
    [0, 2.15, 5, 0.85, 0.25, MAT.whiteWarm, MAT.roofClay, 5, 0, 'veg swing'],
    [1, -0.56, 3, 1.05, 0.1, MAT.shade, MAT.white, 1, 2, 'bike laundry veg'],
    [1, -0.15, 4, 0.9, -0.15, MAT.whiteWarm, MAT.roofSlate, 3, 1, 'flower table'],
    [1, 0.72, 6, 1.1, 0.2, MAT.wood, MAT.roofSlate, 0, 0, 'swing veg bike'],
    [2, -0.5, 8, 1.0, 0, MAT.white, MAT.roofSlate, 5, 2, 'laundry bike'],
    [2, -0.18, 7, 0.75, 0.1, MAT.white, MAT.roofClay, 2, 1, 'table flower'],
    [2, 0.98, 1, 0.92, -0.1, MAT.whiteWarm, MAT.roofClay, 4, 0, 'veg bench laundry'],
    [3, 0.32, 0, 0.75, 0.1, MAT.shade, MAT.roofSlate, 1, 2, 'flower bike'],
  ];
  HOUSES.forEach(([i, a, t, s, j, wc, rc, dci, mail, kinds], n) => {
    const ry0 = P(i, a, 0).ry, ry = t === 10 ? ry0 : Math.min(1.75, Math.max(-0.35, ry0 + j)), dl = ry - ry0, [hw0, hd0, top] = DIM[t], e1 = hd0 * Math.abs(Math.cos(dl)) + hw0 * Math.abs(Math.sin(dl));
    const half = dA(i, a, hw0 * s + 0.6), dmin = t === 10 ? 0.25 : RES.some(([b, a0, a1]) => b === i && (inArc(a - half, a0, a1) || inArc(a + half, a0, a1) || inArc(a, a0, a1))) ? 2.15 : 0.3;
    let rmin = 1e9; for (let q = a - half * 1.3; q <= a + half * 1.3; q += 0.01) rmin = Math.min(rmin, ringD(i, q));
    s = Math.min(s, (rmin - 1.1 - dmin) / (2 * e1));   // 家の幅の範囲で最も狭い所でも、段の小道（中心から 0.75 m＋余白）に掛からない大きさに縮める
    const hw = hw0 * s, hd = hd0 * s, ext = e1 * s;
    const dc = dmin + ext, c = P(i, a, dc), y = yb(i), f = F(c.x, y, c.z, ry, s), lp = lightProf(), dcol = AWNING[dci];
    FOOT.push({ x: c.x, z: c.z, ry, hw, hd, y0: y, y1: y + top, tag: 'h' + n });
    let dr = [1.6, 2.21];   // 玄関の位置（局所）
    if (t === 0) { f.box(G, 0, 0, 5.6, 4.4, 0, 3.2, wc); f.geo(G, prism(6.2, 5.0, 2.0), rc, 0, 3.2, 0); win(f, -1.4, 2.21, 2.2, 0.9, 2.5, lp); }
    if (t === 1) { f.box(G, 0, 0, 5.0, 4.4, 0, 5.6, wc); f.geo(G, prism(5.6, 5.0, 2.4), rc, 0, 5.6, 0); win(f, -1.2, 2.21, 1.8, 0.9, 2.5, lp); win(f, -0.4, 2.21, 1.4, 3.6, 5.0, lp); win(f, 1.4, 2.21, 0.8, 3.6, 5.0, lp); }
    if (t === 2) { f.box(G, 0, 0, 5.6, 4.4, 0, 3.2, wc); f.box(G, 0, 0, 5.9, 4.7, 3.2, 3.5, MAT.white); f.box(G, 0.8, -0.5, 3.8, 3.2, 3.5, 6.3, MAT.wood); f.box(G, 0.8, -0.5, 4.1, 3.5, 6.3, 6.55, MAT.white); f.box(G, -1.8, 1.2, 1.8, 1.8, 3.5, 3.75, MAT.lawn2); win(f, -1.3, 2.21, 2.4, 0.9, 2.6, lp); win(f, 0.8, 1.11, 2.6, 4.0, 5.8, lp); }
    if (t === 3) { f.box(G, 0, 0, 5.6, 4.4, 0, 2.8, wc); f.geo(G, new THREE.CylinderGeometry(2.25, 2.25, 6.0, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), rc, 0, 2.8, 0); win(f, -1.3, 2.21, 2.4, 0.8, 2.4, lp); win(f, 0.2, 2.21, 0.6, 0.8, 2.4, lp); }
    if (t === 4) { f.box(G, 0, 0, 5.6, 4.4, 0, 3.4, wc); f.geo(G, prism(6.0, 4.8, 1.7, -2.4), rc, 0, 3.4, 0); win(f, -1.3, 2.21, 2.6, 0.9, 3.0, lp); }
    if (t === 5) { f.geo(G, new THREE.CylinderGeometry(2.3, 2.3, 6.2, 12), wc, -0.8, 3.1, -0.2); f.geo(G, new THREE.ConeGeometry(2.7, 2.2, 12), rc, -0.8, 7.3, -0.2); f.box(G, 1.8, 0, 3.0, 3.6, 0, 3.0, MAT.wood); f.box(G, 1.8, 0, 3.3, 3.9, 3.0, 3.25, MAT.white); win(f, -0.8, 2.12, 1.1, 1.0, 5.4, lp); dr = [1.8, 1.81]; }
    if (t === 6) { f.box(G, 0, 0, 5.4, 4.4, 0, 3.0, wc); f.geo(G, prism(5.8, 5.2, 2.6), rc, 0, 3.0, 0); win(f, -1.6, 2.21, 1.4, 0.5, 2.6, lp); win(f, -0.1, 2.21, 0.7, 1.2, 2.6, lp); }
    if (t === 7) { f.box(G, 0.6, 0.9, 4.4, 2.6, 0, 3.2, wc); f.box(G, -1.8, 0, 2.2, 4.4, 0, 3.2, wc); f.box(G, 0, 0, 5.8, 4.6, 3.2, 3.55, MAT.white); f.box(G, 0.8, -1.1, 3.6, 1.6, 3.55, 3.75, MAT.lawn2);
      for (const dx of [-0.4, 2.6]) f.box(G, dx, -1.2, 0.12, 0.12, 0, 2.6, MAT.wood); f.box(G, 1.1, -1.2, 3.4, 1.4, 2.5, 2.62, MAT.wood); win(f, 1.4, 2.21, 2.4, 0.7, 2.7, lp); dr = [-1.8, 2.21]; }
    if (t === 8) { f.box(G, 0, 0, 5.6, 4.4, 0, 3.4, wc); for (const sd of [-1, 1]) f.geo(G, new THREE.BoxGeometry(3.1, 0.18, 4.8).rotateZ(-sd * 0.2), rc, sd * 1.45, 3.7, 0); win(f, -1.2, 2.21, 2.8, 0.8, 3.0, lp); }
    if (t === 9) { f.geo(G, new THREE.SphereGeometry(3.0, 12, 5, 0, TAU, 0, Math.PI / 2), wc, -0.4, 0, -0.4); f.box(G, 2.1, 0.2, 2.0, 2.6, 0, 2.6, MAT.wood); f.geo(GW, new THREE.CylinderGeometry(0.9, 0.9, 0.12, 12).rotateX(Math.PI / 2), MAT.glassWarm, -0.4, 1.7, 2.62); if (night && lr() < 0.8) f.geo(L, new THREE.CylinderGeometry(0.8, 0.8, 0.05, 12).rotateX(Math.PI / 2), warm(lp.k, lp.c), -0.4, 1.7, 2.7); dr = [2.1, 1.51]; }
    if (t === 10) {   // 段をまたぐ家：下の段に建ち、上の段の高さまで 2 層＋上の段から入る 1 層。屋上は庭
      const up = yb(i + 1) - y;
      f.box(G, 0, 0, 5.4, 4.4, 0, up, wc); f.box(G, 0, 0.1, 5.7, 4.7, up - 0.3, up, MAT.white); f.box(G, 0.3, -0.3, 4.6, 3.8, up, up + 3.1, MAT.wood); f.box(G, 0.3, -0.3, 4.9, 4.1, up + 3.1, up + 3.4, MAT.white); f.box(G, 0.3, -0.4, 4.2, 3.2, up + 3.4, up + 3.5, MAT.lawn2);
      win(f, -1.2, 2.21, 2.4, 0.8, 2.6, lp); win(f, -0.6, 2.21, 3.6, up - 2.6, up - 0.9, lp); win(f, 0.3, 1.61, 3.2, up + 0.6, up + 2.6, lp); f.box(G, -0.6, 2.4, 3.8, 0.4, up - 2.9, up - 2.6, MAT.wood);
      // 上の段からの入口：擁壁の上から家の上の層の裏へ渡る板（上の段の小道につなぐ）
      const b0 = P(i, a, -0.6), b1 = P(i, a, 0.35); K.beam(G, b0.x, b0.z, b1.x, b1.z, yb(i + 1) - 0.2, yb(i + 1) + 0.05, 1.4, MAT.plank); gaps[i + 1].push(a);
      f.box(G, 0.3, -2.21, 1.0, 0.14, up, up + 2.2, MAT.woodDark);
      K.path([ringPt(i + 1, a), [b0.x, yb(i + 1), b0.z]], 'walk'); K.path([[b0.x, yb(i + 1), b0.z], [P(i, a, 0).x, yb(i + 1), P(i, a, 0).z]], 'door');
      dr = [1.7, 2.21];
    }
    if (t !== 5 && t !== 9) win(f, 2.81, 0, 0.12, 1.0, 2.4, lp);   // 側面の窓
    door(f, dr[0], dr[1], dcol, lp, mail);
    // 玄関から段の小道へ（玄関の前 0.8 m の踏み段から）
    const step = f.pt(dr[0], 0, dr[1] + 1.3 / s); let aw = a, bd = 1e9;
    for (let q = a - 0.3; q < a + 0.3; q += 0.005) { const r = P(i, q, ringD(i, q)), dd = Math.hypot(r.x - step[0], r.z - step[2]); if (dd < bd) { bd = dd; aw = q; } }   // 踏み段から最も近い小道の点
    K.path([f.pt(dr[0], 0, dr[1] + 0.1 + 0.3 / s), step], 'door'); K.path([step, ringPt(i, aw)], 'walk');
    // 前庭の芝と庭木（小道までの奥行きがある家のみ）
    const gd = rmin - 0.85 - (dc + ext);
    if (gd > 1.2 && Math.abs(dl) < 0.3) { const gl = gd / s - 0.2; f.box(G, -1.0, hd0 + 0.1 + gl / 2, 3.2, gl, 0, 0.08, MAT.lawn2); const tp = f.pt(-2.0, 0, hd0 + gl / 2); later.push(() => { if (clear(...tp, 2.0)) K.tree(...tp, 0.5 + (n % 3) * 0.08, n % 2 ? 'round' : 'blossom'); }); }
    yard(f, kinds, hw0, hd0, lp, n);
  });

  // 庭：家の横（左右）と裏の角に、家ごとに違う物を置く。1 m 未満の物は近い視点のみ。場所（table・solo）は常に登録する
  function yard(f, kinds, hw, hd, lp, n) {
    const slots = [[-(hw + 1.3), 0.6], [hw + 1.3, 0.2], [-(hw + 1.2), -1.4], [hw + 1.2, -1.6]], near = K.near(f.x, f.z);
    if (night && lp.yard) { const p = f.pt(-(hw + 1.0), 0, 1.2); glow(p, 0.9 + lr() * 0.9, 0.12 + lr() * 0.22, KL.k2700); if (lr() < 0.5) K.uplight(p[0], p[1], p[2], 0.5, 1.6, KL.k3000, 0.12); }
    kinds.split(' ').forEach((k, j) => {
      const [lx, lz] = slots[j], p = f.pt(lx, 0, lz), ry = f.ry;
      if (k === 'swing') K.spot('solo', [seat(p, ry, 'sit')], { gaze: f.pt(lx, 1.2, lz + 6), id: `housing-solo-swing-${n}` });
      if (k === 'bench') K.spot('solo', [seat(p, ry, 'sit')], { gaze: f.pt(lx, 1.2, lz + 6), id: `housing-solo-garden-${n}` });
      later.push(() => { if (!nearPath(p[0], p[1], p[2], k === 'bench' ? 0.7 : 1.3)) item(k, lx, lz, p, ry); });
    });
    function item(k, lx, lz, p, ry) {
      if (k === 'table') K.prop('cafeTable', p[0], p[1], p[2], ry);    // 向かい合う 2 席（自動で table の場所になる）
      if (k === 'bike' && near) K.prop('bike', p[0], p[1], p[2], ry + Math.PI / 2, { color: AWNING[n % 6] });
      if (k === 'swing') {   // 庭のぶらんこ：一人で座る場所
        if (near) { for (const sx of [-0.7, 0.7]) { K.seg(G, f.pt(lx + sx, 0, lz - 0.6), f.pt(lx + sx, 2.0, lz), 0.07, 0.07, AWNING[(n + 3) % 6]); K.seg(G, f.pt(lx + sx, 0, lz + 0.6), f.pt(lx + sx, 2.0, lz), 0.07, 0.07, AWNING[(n + 3) % 6]); } f.box(G, lx, lz, 1.6, 0.08, 1.96, 2.04, AWNING[(n + 3) % 6]); f.box(G, lx, lz, 0.5, 0.25, 0.42, 0.47, MAT.wood); }
      }
      if (k === 'bench' && near) f.box(G, lx, lz - 0.1, 0.9, 0.42, 0.38, 0.45, MAT.wood);
      if (!near) return;
      if (k === 'veg') { f.box(G, lx, lz, 1.2, 2.0, 0, 0.3, MAT.soil); for (const o of [-0.6, 0, 0.6]) f.box(G, lx, lz + o, 1.0, 0.3, 0.3, 0.55, LEAF[(n + 2) % LEAF.length]); }
      if (k === 'flower') { f.box(G, lx, lz, 1.0, 1.8, 0, 0.3, MAT.soil); f.box(G, lx, lz, 0.8, 1.6, 0.3, 0.5, BLOSSOM[n % 3]); }
      if (k === 'laundry') { for (const o of [-1.0, 1.0]) f.box(G, lx, lz + o, 0.06, 0.06, 0, 1.8, MAT.metal); f.box(G, lx, lz, 0.04, 2.1, 1.75, 1.8, MAT.metal); for (let q = 0; q < 3; q++) f.box(G, lx, lz - 0.7 + q * 0.7, 0.03, 0.5, 1.15, 1.75, SHIRT[(n + q) % SHIRT.length]); }
    }
  }

  // ================= 小さな広場 2 か所（路地の角）と、階段の足元から段の小道への路地
  const footOf = (i, a) => sp.find(s => s.i === i && s.a === a);
  // 広場 P1（帯 2 の東、階段の足元の前）：木・机・路地の角の立ち話（3 人）・街灯
  {
    const i = 2, p = P(i, 0.45, 5.2), y = yb(i), c = [p.x, y, p.z];
    K.flat(G, S.ellipse(p.x, p.z, 3.3, 2.5, 14, Math.atan2(p.nz, p.nx)), [], y + 0.07, MAT.pavingDark);
    K.tree(p.x + p.nz * 2.2, y, p.z - p.nx * 2.2, 0.75, 'round');
    const tk = talk([p.x + p.nx * 0.2, y, p.z + p.nz * 0.2], p.ry + 0.4, 1.05, 3, 'housing-cross-p1'); tk.forEach(s => man(s));
    K.prop('lamp', p.x - p.nx * 2.2, y, p.z - p.nz * 2.2, 0);
    K.path([ringPt(i, 0.36), c, ringPt(i, 0.54)], 'walk');
  }
  // 広場 P2（帯 1 の北東）：大きな花木、外を向くベンチ、待ち合わせの掲示板
  {
    const i = 1, p = P(i, -0.85, 5.4), y = yb(i), c = [p.x, y, p.z], tx = -p.nz, tz = p.nx;
    K.flat(G, S.ellipse(p.x, p.z, 3.4, 2.8, 14, Math.atan2(p.nz, p.nx)), [], y + 0.07, MAT.pavingDark);
    K.tree(p.x - p.nx * 1.8, y, p.z - p.nz * 1.8, 0.95, 'blossom');
    const b1 = [p.x - tx * 2.2 - p.nx * 0.8, y, p.z - tz * 2.2 - p.nz * 0.8];   // 道（広場の中心から外の小道へ）の内側
    K.prop('bench', b1[0], y, b1[2], p.ry); sitBench(b1[0], y, b1[2], p.ry, -1);
    const mp = [p.x + tx * 2.4, y, p.z + tz * 2.4];
    if (K.near(p.x, p.z)) { K.box(G, mp[0] + tx * 1.0, mp[2] + tz * 1.0, 0.1, 0.1, y, y + 1.9, 0, MAT.wood); K.box(G, mp[0] + tx * 1.0, mp[2] + tz * 1.0, 1.1, 0.06, y + 1.1, y + 1.85, Math.atan2(tx, tz), AWNING[4]); }
    const ms = seat(mp, Math.atan2(-tx, -tz)); K.spot('meet', [ms, seat([mp[0] - p.nx * 0.9, y, mp[2] - p.nz * 0.9], Math.atan2(-tx, -tz))], { gaze: c, id: 'housing-meet-p2' }); man(ms);
    glow(c, 3.4, 0.4, KL.k3000);
    K.path([ringPt(i, -0.92), c, ringPt(i, -0.78)], 'walk');
  }
  // 階段の足元から段の小道への路地（階段の手すりの外を通らず、段の手前の側から入る）
  for (const [i, a, da, bend] of [[0, 0.35, 0.04, 0.01], [0, 2.5, 0.04, -0.01], [1, 0.3, 0.04, 0.01], [1, -1.2, 0.04, -0.01], [2, 0.4, 0.04, 0.01], [2, -2.4, 0.04, -0.01], [3, 2.45, 0.04, -0.01]]) {
    const st = footOf(i, a); alley(i, st.aF - da, 0, st.aF, 1.1, bend, 1.5);
  }
  // 路地の合流点の溜まり（偶然出会う場所）：階段の上端が段の小道と交わる点
  for (const [n, s] of sp.filter(s => s.i >= 0 && s.i < 3).entries()) if (n % 2 === 0) { const j = s.i + 1, a = s.aE + dA(j, s.aE, 1.6); talk(pts(j, a, ringD(j, a) - 1.5), P(j, a, 0).ry + Math.PI / 2, 1.1, 2, `housing-cross-top-${s.i}-${n}`); }

  // ================= 上の段の庭から下の段へ張り出す木のデッキ 2 か所（D1：机、D2：眺めるベンチ。D2 の下の路地の奥に一人の席）
  function deck(i, a, len, wid, tipD = 1.0) {
    const r = P(i, a, W(i, a) - 0.3), t = P(i, a, W(i, a) + len), y = yb(i), tx = -r.nz, tz = r.nx, h = wid / 2;
    K.beam(G, r.x, r.z, t.x, t.z, y - 0.25, y + 0.06, wid, MAT.plank);
    K.beam(G, r.x, r.z, t.x, t.z, y - 0.55, y - 0.25, wid - 0.6, MAT.white);
    for (const o of [-1, 1]) K.cyl(G, t.x - t.nx * 0.4 + tx * o * (h - 0.3), t.z - t.nz * 0.4 + tz * o * (h - 0.3), 0.09, 0.09, yb(i - 1), y - 0.55, 5, MAT.wood);
    K.rail(G, [[r.x + tx * h + r.nx * 0.4, y, r.z + tz * h + r.nz * 0.4], [t.x + tx * h, y, t.z + tz * h], [t.x - tx * h, y, t.z - tz * h], [r.x - tx * h + r.nx * 0.4, y, r.z - tz * h + r.nz * 0.4]], MAT.wood);
    gaps[i].push(a);
    const tip = [t.x - t.nx * tipD, y + 0.06, t.z - t.nz * tipD];
    K.path([ringPt(i, a), [r.x, y + 0.06, r.z], tip], 'walk');
    K.spot('view', [seat(tip, r.ry)], { gaze: pts(i, a, W(i, a) + 30, 1.2), id: `housing-view-deck-${i}` });
    glow([t.x - t.nx * 1.5, y + 0.06, t.z - t.nz * 1.5], 2.0 + lr() * 0.8, 0.3 + lr() * 0.15, KL.k3000);
    return { r, t, y, tx, tz };
  }
  { // D1：帯 1 から帯 0 の上へ。向かい合う机（2 人）
    const d0 = deck(1, -0.4, 2.8, 3.6), d = d0, ry = d.r.ry + Math.PI / 2, c = [(d.r.x + d.t.x) / 2 - d.tx * 1.0, d.y + 0.06, (d.r.z + d.t.z) / 2 - d.tz * 1.0];
    K.prop('cafeTable', ...c, ry);
    for (const j of [-1, 1]) K.person(c[0] + Math.cos(ry) * 0.75 * j, c[1], c[2] - Math.sin(ry) * 0.75 * j, { pose: 'sit', ry: ry - j * Math.PI / 2, shirt: SHIRT[(j + 3) % SHIRT.length] });
  }
  { // D2：帯 2 から帯 1 の上へ。外を向くベンチ。デッキの下（帯 1 の擁壁ぎわ）に路地の奥の一人の席
    const d = deck(2, -0.3, 2.6, 3.4, 2.4), c = [d.t.x - d.t.nx * 1.0, d.y + 0.06, d.t.z - d.t.nz * 1.0];
    K.prop('bench', c[0], c[1], c[2], d.r.ry); sitBench(c[0], c[1], c[2], d.r.ry, 1);
    const m = alley(1, -0.33, 0, -0.31, 1.5, -0.01, 1.3), end = m[m.length - 1], sp0 = pts(1, -0.31, 0.55), s = seat(sp0, P(1, -0.31, 0).ry, 'sit');
    K.spot('solo', [s], { gaze: pts(1, -0.31, 12, 1.2), id: 'housing-solo-under-deck' });
    if (K.near(end[0], end[2])) K.box(G, sp0[0], sp0[2], 0.8, 0.45, yb(1) + 0.38, yb(1) + 0.45, s.rot, MAT.wood);
    glow(end, 1.0, 0.3, KL.k2700);
  }

  // ================= 菜園（帯 2 の北西・帯 3 の西）と庭仕事の場所
  // 畝は擁壁ぎわ（d 1.2〜3.6）。中ほどの 1 か所は畝を抜いて、庭仕事の 2 人がそこに立って隣の畝を向く
  for (const [i, a0, a1] of [[2, -2.15, -1.45], [3, 2.7, 3.6]]) {
    const am = (a0 + a1) / 2, gap = dA(i, am, 1.4), beds = [];
    for (let a = a0; a < a1; a += 0.11 + rnd() * 0.08) {
      const dp = Math.min(2.4, ringD(i, a) - 1.3), p = P(i, a, 0.2 + dp / 2); if (dp < 1.2 || RES.some(([b, x0, x1]) => b === i && inArc(a, x0, x1)) || Math.abs(a - am) < gap) continue;
      K.box(G, p.x, p.z, 1.2, dp, yb(i), yb(i) + 0.3, p.ry, MAT.soil);
      K.box(G, p.x, p.z, 1.0, dp - 0.4, yb(i) + 0.3, yb(i) + 0.6, p.ry, LEAF[Math.floor(a * 10 + 20) % LEAF.length]);
      beds.push([p.x, yb(i) + 0.4, p.z]);
    }
    if (!beds.length) continue;   // 畝が置けない狭い区画では庭仕事の場所を作らない
    const s = [-0.4, 0.4].map(o => { const q = pts(i, am, 1.8 + o * 1.2), g = beds.reduce((b, c) => Math.hypot(c[0] - q[0], c[2] - q[2]) < Math.hypot(b[0] - q[0], b[2] - q[2]) ? c : b); return seat(q, face(q, g)); });
    K.spot('work', s, { gaze: beds.reduce((b, c) => Math.hypot(c[0] - s[0].x, c[2] - s[0].z) < Math.hypot(b[0] - s[0].x, b[2] - s[0].z) ? c : b), id: `housing-garden-${i}` });
    if (i === 3) man(s[0]);
  }

  // ================= 頂上の段：代表の家（2 層の曲線の家、屋上庭園）と共同の小広場、東へ張り出す展望テラス、西の一人の席
  {
    const e = T[4], y = e.y, hx = e.cx - 4, hz = e.cz - 1.5, ctr = [e.cx + 3, y, e.cz + 0.5];
    K.flat(G, S.ellipse(e.cx + 3, e.cz + 0.5, 8, 6, 20, 0.12), [], y + 0.05, MAT.paving);
    K.slab(GW, S.ellipse(hx, hz, 5.6, 3.8, 18, 0.12), [], y, y + 3.2, MAT.glassWarm);
    K.box(G, hx - 1.2, hz - 0.8, 6, 4, y, y + 3.2, 0.12, MAT.whiteWarm);
    K.slab(G, S.ellipse(hx, hz, 6.4, 4.6, 20, 0.12), [], y + 3.2, y + 3.7, MAT.white);
    K.slab(G, S.ellipse(hx + 1.2, hz - 0.6, 4.4, 3.2, 18, 0.12), [], y + 3.7, y + 6.6, MAT.wood);
    K.slab(GW, S.ellipse(hx + 1.2, hz - 0.6, 4.5, 3.3, 18, 0.12), [], y + 4.3, y + 6.0, MAT.glassWarm);
    K.slab(G, S.ellipse(hx + 1.2, hz - 0.6, 5.0, 3.8, 18, 0.12), [], y + 6.6, y + 7.0, MAT.white);
    K.slab(G, S.ellipse(hx + 1.2, hz - 0.6, 4.4, 3.2, 18, 0.12), [], y + 7.0, y + 7.25, MAT.lawn2);
    K.tree(hx + 2.4, y + 7.25, hz - 1.4, 0.35, 'round'); K.tree(hx - 0.2, y + 7.25, hz + 0.6, 0.3, 'blossom');
    for (const dx of [-1.2, 0.8]) K.box(G, hx + 3 + dx, hz + 0.6, 0.1, 0.1, y + 7.25, y + 9.4, 0, MAT.wood);
    K.box(G, hx + 3, hz + 1.3, 2.6, 1.8, y + 9.4, y + 9.55, 0.12, MAT.wood);
    FOOT.push({ x: hx, z: hz, ry: -0.12, hw: 4.8, hd: 3.2, y0: y, y1: y + 7.2, tag: 'top' });
    const lp = lightProf();
    if (night) { K.box(L, hx, hz + 3.4, 5.6, 0.05, y + 0.4, y + 2.8, 0.12, warm(0.85)); K.box(L, hx + 1.4, hz + 2.6, 4.0, 0.05, y + 4.4, y + 5.8, 0.12, warm(0.55, KL.k3000)); glow([hx, y, hz + 4.6], 2.6, 0.4, ZONE_LIGHT.housing); }
    { const f = F(hx + 1.5, y, hz + 3.75, 0.12); door(f, 0, 0, MAT.woodDark, lp, 2); K.path([f.pt(0, 0, 0.4), f.pt(0, 0, 1.3)], 'door'); K.path([f.pt(0, 0, 1.3), [ctr[0], y, hz + 6], ctr], 'walk'); }
    const roofS = seat([hx + 2.2, y + 7.25, hz + 0.8], 0.6); K.spot('view', [roofS], { gaze: [hx + 10, y + 8, hz + 12], id: 'housing-view-roof' }); man(roofS);
    // 小広場：花木と、外を向く円いベンチ 3 台、木の下の待ち合わせ
    const tc = [e.cx + 8.5, y, e.cz + 3.5];   // 道（家の前・東のテラス・南の階段から）の線から 2 m 以上離す
    K.tree(tc[0], y, tc[2], 0.8, 'blossom'); for (const r of [0.3, 1.9, 3.5]) K.prop('bench', tc[0] + Math.cos(r) * 2.4, y, tc[2] + Math.sin(r) * 2.4, -r + Math.PI / 2);
    const ms = [2.6, 2.95].map(r => [tc[0] + Math.cos(r) * 2.6, y, tc[2] + Math.sin(r) * 2.6]);
    K.spot('meet', ms.map(q => seat(q, face(q, tc))), { gaze: [tc[0], y + 1, tc[2]], id: 'housing-meet-summit' });
    glow([tc[0], y, tc[2]], 3.2, 0.32, KL.k3000);
    summitIn.forEach(p => K.path([p, ...(p[0] < hx - 2 ? [[hx - 5, y, hz + 7], [ctr[0], y, hz + 6]] : p[2] < hz - 2 ? [[ctr[0] + 4, y, hz - 4.5]] : []), ctr], 'walk'));   // 代表の家を回り込む
    // 展望テラス：頂上の東の縁から帯 3 の上へ 7 m 張り出す木の床。帯 3 の斜路が下をくぐる
    const a = -0.12, b = P(3, a, 0), n = [b.nx, b.nz], tx = -n[1], tz = n[0], ty = y + 0.3;
    const s0 = [b.x - n[0] * 2, b.z - n[1] * 2], s1 = [b.x + n[0] * 7, b.z + n[1] * 7];
    K.beam(G, s0[0], s0[1], s1[0], s1[1], ty - 0.35, ty, 7, MAT.plank);
    K.beam(G, s0[0], s0[1], s1[0], s1[1], ty - 0.7, ty - 0.35, 6.4, MAT.white);
    for (const o of [-3, 3]) K.cyl(G, s1[0] - n[0] * 0.6 + tx * o, s1[1] - n[1] * 0.6 + tz * o, 0.14, 0.14, yb(3), ty - 0.7, 6, MAT.metal);
    K.rail(G, [[s1[0] + tx * 3.5, ty, s1[1] + tz * 3.5], [s1[0] - tx * 3.5, ty, s1[1] - tz * 3.5]], MAT.metal);
    for (const o of [-3.5, 3.5]) K.rail(G, [[s0[0] + tx * o + n[0] * 2, ty, s0[1] + tz * o + n[1] * 2], [s1[0] + tx * o, ty, s1[1] + tz * o]], MAT.metal);
    gaps[4].push(a);
    const ry = Math.atan2(n[0], n[1]);
    for (const o of [-1.8, 1.8]) K.prop('bench', s1[0] - n[0] * 2.2 + tx * o, ty, s1[1] - n[1] * 2.2 + tz * o, ry);
    sitBench(s1[0] - n[0] * 2.2 + tx * 1.8, ty, s1[1] - n[1] * 2.2 + tz * 1.8, ry, 1);
    const vs = [seat([s1[0] - n[0] * 0.6 - tx * 0.5, ty, s1[1] - n[1] * 0.6 - tz * 0.5], ry), seat([s1[0] - n[0] * 0.6 - tx * 1.3, ty, s1[1] - n[1] * 0.6 - tz * 1.3], ry + 0.3)];
    K.spot('view', vs, { gaze: [s1[0] + n[0] * 40, ty, s1[1] + n[1] * 40], talk: 0.8, id: 'housing-view-terrace' }); man(vs[0]); man(vs[1]);
    K.path([ctr, [s0[0], ty, s0[1]], [s1[0] - n[0] * 1.2, ty, s1[1] - n[1] * 1.2]], 'walk');
    // 夜：床の柔らかな光、ベンチの下の低い帯、床の裏から下の斜路を照らす光
    glow([s1[0] - n[0] * 2, ty, s1[1] - n[1] * 2], 4.2, 0.42, KL.k3000);
    if (night) K.box(L, s1[0] - n[0] * 2.2 + tx * 1.8, s1[1] - n[1] * 2.2 + tz * 1.8, 1.5, 0.3, ty + 0.06, ty + 0.1, ry, warm(0.8, KL.k3000));
    glow([s1[0] - n[0] * 3, yb(3), s1[1] - n[1] * 3], 3.4, 0.26);
    // 西の縁の一人の席：家の陰で運河の方を向く
    const wp = P(3, Math.PI - 0.1, -1.8), ws = seat([wp.x, y, wp.z], wp.ry, 'sit');
    K.spot('solo', [ws], { gaze: [wp.x + wp.nx * 30, y, wp.z + wp.nz * 30], id: 'housing-solo-summit' }); man(ws);
    if (K.near(wp.x, wp.z)) { K.box(G, wp.x, wp.z, 0.9, 0.45, y + 0.38, y + 0.45, wp.ry, MAT.wood); K.box(G, wp.x - wp.nx * 0.24, wp.z - wp.nz * 0.24, 0.9, 0.05, y + 0.45, y + 0.8, wp.ry, MAT.wood); }
    glow([wp.x, y, wp.z], 1.1, 0.25, KL.k2700);
    K.path([ctr, [ctr[0], y, hz + 6], [hx - 5, y, hz + 7], [wp.x - wp.nx * 1.2, y, wp.z - wp.nz * 1.2]], 'walk');
  }

  // ================= 段の小道：外の縁に沿う幅 1.5〜2.1 m の舗装（散歩の輪）。中心線を揺らし、幅を変え、ところどころ芝の上を歩く区間にして舗装を切る
  for (let i = 0; i < 4; i++) {
    const n = 64, d0 = a => ringD(i, a) - 0.75 - 0.15 * (1 + Math.sin(5 * a + 2 * i)), d1 = a => ringD(i, a) + 0.75;
    for (let k = 0; k < n;) {
      const run = 3 + Math.floor(rnd() * 6), o = [], h = [];
      for (let j = k; j <= Math.min(n, k + run); j++) { const a = j / n * TAU, p = P(i, a, d0(a)), q = P(i, a, d1(a)); o.push([q.x, q.z]); h.push([p.x, p.z]); }
      K.flat(G, o.concat(h.reverse()), [], yb(i) + 0.05, MAT.paving);
      k += run + 1 + Math.floor(rnd() * 2);
    }
  }
  for (let i = -1; i < 4; i++) {   // 輪の道：等分の角と、路地・階段・斜路のつなぎの角
    const A = new Set(); for (let k = 0; k < 56; k++) A.add(k / 56 * TAU);
    for (const a of joins[i + 1]) A.add(((a % TAU) + TAU) % TAU);
    const as = [...A].sort((p, q) => p - q), line = as.map(a => pts(i, a, ringD(i, a))); line.push(line[0]);
    K.path(line, 'walk');
    // 段の小道の光：見える側（東〜南）に、2〜3 個の寄せと長い暗がりを交互に
    if (i >= 0) for (let a = -1.4; a < 2.6; a += 0.55 + lr() * 0.9) { const n = 1 + Math.floor(lr() * 2.2); for (let j = 0; j < n; j++) glow(pts(i, a + j * 0.05, ringD(i, a)), 0.9 + lr() * 1.3, 0.1 + lr() * 0.18); }
  }
  later.forEach(fn => fn());   // 道が決まったので、後回しにした人・庭の物・庭木を置く

  // ================= 段の縁：生垣・白い塀・切れ目・植え込みの塊を不規則な長さで並べる（頂上は i = 4）
  for (let i = 0; i < 5; i++) {
    const y = yb(i), n = i < 4 ? 48 : 28; let kind = 'hedge', left = 0, h = 0.55, off = 0.45;
    for (let k = 0; k < n; k++) {
      const a = k / n * TAU, b = (k + 1) / n * TAU, m = (a + b) / 2;
      if (left-- <= 0) { const r = rnd(); kind = r < 0.5 ? 'hedge' : r < 0.68 ? 'wall' : r < 0.84 ? 'gap' : 'clump'; left = Math.floor(rnd() * 3); h = 0.45 + rnd() * 0.4; off = 0.35 + rnd() * 0.3; }
      if (kind === 'gap' || gaps[i].some(g => angNear(m, g, i < 4 ? 0.1 : 0.22))) continue;
      const p = P(i - 1, a, -off), q = P(i - 1, b, -off);
      if (kind !== 'clump' && [[p.x, p.z], [q.x, q.z], [(p.x + q.x) / 2, (p.z + q.z) / 2]].some(([x, z]) => nearPath(x, y, z, 0.6))) continue;   // 狭い段では小道に掛かる生垣・塀を抜く
      if (kind === 'hedge') K.beam(G, p.x, p.z, q.x, q.z, y, y + h, 0.55, LEAF[(i + k) % 3 ? 0 : 2]);
      else if (kind === 'wall') K.beam(G, p.x, p.z, q.x, q.z, y, y + 0.95, 0.22, MAT.whiteWarm);
      else { const c = P(i - 1, m, -0.5), rr = 0.45 + rnd() * 0.15; if (!nearPath(c.x, y, c.z, rr * 1.25 + 0.3)) clump(c.x, y, c.z, rr); }
    }
  }

  // ================= 擁壁の前の植え込みの塊（見える側の足元。階段・斜路・家を避け、1〜3 個ずつ寄せる）
  const inFoot = (x, y, z, m) => FOOT.find(f => { if (y < f.y0 - 0.3 || y > f.y1) return false; const dx = x - f.x, dz = z - f.z, c = Math.cos(f.ry), s = Math.sin(f.ry), lx = dx * c - dz * s, lz = dx * s + dz * c; return Math.abs(lx) < f.hw + m && Math.abs(lz) < f.hd + m; });
  for (let i = -1; i < 4; i++) {
    for (let a = -1.4 + rnd() * 0.2; a < 2.4; a += 0.22 + rnd() * 0.4) {
      if (RES.some(([b, a0, a1]) => b === i && inArc(a, a0, a1))) continue;
      const p = P(i, a, 0.75), y = yb(i); if (inFoot(p.x, y, p.z, 0.6) || (i === 0 && a > 0.68 && a < 2.0) || (i === 1 && a > 0.75 && a < 2.0)) continue;
      const n = 1 + Math.floor(rnd() * 3);
      for (let j = 0; j < n; j++) { const q = P(i, a + (j - 1) * 0.025, 0.6 + rnd() * 0.5), rr = 0.55 + rnd() * 0.45, col = j === 1 && rnd() < 0.4 ? BLOSSOM[Math.floor(rnd() * 3)] : null; if (!nearPath(q.x, y, q.z, rr * 1.25 + 0.3)) clump(q.x, y, q.z, rr, col); }
    }
  }

  // ================= 段の上の木（庭と小道の脇、背の低い木）
  for (const [i, a] of [[0, -1.3], [0, 2.9], [1, 0.95], [1, 2.2], [1, -2.6], [2, -0.8], [2, -2.9], [3, -0.7], [3, 3.2]]) { const p = P(i, a, 1.6 + rnd() * 1.5), sc = 0.45 + rnd() * 0.2; if (clear(p.x, yb(i), p.z, 2.0)) K.tree(p.x, yb(i), p.z, sc, i % 2 ? 'round' : 'tall'); }

  // ================= 検査：歩ける道と場所が家の床に入らないか（入ると console.warn）
  {
    let bad = 0, ex = '';
    for (const q of K.paths) { if (q.zone !== K.zone || q.type === 'door') continue; for (let k = 1; k < q.pts.length; k++) { const A = q.pts[k - 1], B = q.pts[k], n = Math.ceil(Math.hypot(B[0] - A[0], B[2] - A[2]) / 0.5); for (let j = 0; j <= n; j++) { const t = j / n, x = A[0] + (B[0] - A[0]) * t, y = A[1] + (B[1] - A[1]) * t, z = A[2] + (B[2] - A[2]) * t; const hit = inFoot(x, y, z, 0.3); if (hit) { bad++; const e = `${q.type}>${hit.tag} ${x.toFixed(0)},${y.toFixed(0)},${z.toFixed(0)}`; if (!ex.includes(e) && ex.length < 400) ex += e + ' / '; } } } }
    for (const s of K.spots) if (s.zone === K.zone) for (const t of s.seats) if (inFoot(t.x, t.y, t.z, 0.2)) { bad++; ex += `${s.kind}>${inFoot(t.x, t.y, t.z, 0.2).tag} ${t.x.toFixed(0)},${t.y.toFixed(0)},${t.z.toFixed(0)} / `; }
    if (bad) console.warn(`D 住宅：道・場所が家に入る ${bad} 点（例 ${ex}）`);
  }
}
