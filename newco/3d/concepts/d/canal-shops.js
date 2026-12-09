// D 案の運河の商店街（担当：canal-shops）。西の運河（site.js の W_CANAL）の両岸（x < -55、z < 25）
// 位置は西岸の水際からの座標 (z = 水際の点の z、d = 水際から陸側への距離) で決める。d 0〜5 は遊歩道（統括）
// 西岸：運河に面した店の列 10 軒（d 7.8〜16）、曲がりくねった路地（d 約 19）、2 列目の小さな店 7 軒（d 21.8〜28）、
//       市場の小広場（屋台 3・待ち合わせの時計の柱・石のベンチ）、噴水の小広場、裏の通り（d 30.5）、西の縁までの公園
// 店の正面：固定の視点（南東から北西を見る）に向けて、正面のガラスを南へ 17° 振ったのこぎり形の出窓にし、南の面にショーウィンドウと壁の看板を置く。
//       角の店（南の隣が空いている店）と路地の店は、南の面にも入口と日よけを付ける。ズームでは 1 階を壁の板にして中を歩けるようにする
// 水辺：親水階段 3 か所（幅 6 m、座る段 1.15 m）、小さな桟橋、水辺の休憩所（日陰の木とベンチ）。水上カフェ、橋 4 本、東岸の庭と学術図書館
// 研究員が使う場所は K.spot、歩ける道は K.path で登録する（spots.js へ入る）。人形は登録した場所の席にだけ置く
import * as THREE from 'three';
import { M, rng } from './kit.js';
import * as S from './site.js';
import { MAT, LEAF, BLOSSOM, AWNING, SHIRT, ZONE_LIGHT, WATER as WC, K as KL } from './palette.js';

const Q = S.Q, PI = Math.PI;

export function build(K) {
  const { G, GW, GC, R, L } = K, night = K.night, rnd = rng(53);
  const lit = (p = 0.65) => night && rnd() < p;
  const person = (x, y, z, o = {}) => K.person(x, y, z, { shirt: SHIRT[Math.floor(rnd() * SHIRT.length)], ...o });
  const faceRy = (fx, fz) => Math.atan2(fx, fz);                 // 人の正面を (fx, fz) へ向ける角度
  // ベンチ：座る人が (fx, fz) を向く。背もたれは反対側。sit は座らせる人数（統括の台本が席を ±0.4 m に作る）
  const benchAt = (x, y, z, fx, fz, sit = 0, o = {}) => {
    const ry = Math.atan2(fx, fz); K.prop('bench', x, y, z, ry);
    for (let i = 0; i < sit; i++) { const lx = i ? 0.4 : -0.4; person(x + Math.cos(ry) * lx, y, z - Math.sin(ry) * lx, { pose: 'sit', ry, ...o }); }
  };
  // 利用位置：y は床の高さ、rot は体の正面の向き atan2(dx, dz)
  const seat = (x, y, z, rot, pose = 'stand') => ({ x, y, z, rot, pose });
  // 場所を登録し、先頭の n 席にだけ確認用の人形を置く。人形は全景の三角形を増やさないよう、far が無ければズームの範囲だけに置く
  const use = (kind, seats, o = {}, n = 0, far = false) => {
    K.spot(kind, seats, o);
    if (far || K.near(seats[0].x, seats[0].z, 4)) seats.slice(0, n).forEach((s, i) => person(s.x, s.y, s.z, { pose: s.pose === 'sit' ? 'sit' : 'stand', ry: s.rot, talk: n > 1 && i % 2 === 0 }));
  };
  // 立ち話の輪：中心 (x, z) を n 人が向く。半径 0.55 m で 2 人の距離 1.1 m、3 人の距離 0.95 m
  const ring = (x, y, z, n, a0 = 0, r = 0.55) => Array.from({ length: n }, (_, i) => { const a = a0 + i * 2 * PI / n, sx = x + Math.sin(a) * r, sz = z + Math.cos(a) * r; return seat(sx, y, sz, Math.atan2(x - sx, z - sz)); });
  // 歩ける道。点は [x, z]（床 Q）か [x, y, z]
  const way = (pts, type = 'walk') => K.path(pts.map(p => p.length === 2 ? [p[0], Q, p[1]] : p), type);

  // ================= 西岸の水際の線（2 m おき）と、水際からの座標
  const bank = [];
  for (let z = -100; z <= 24; z += 2) { let x = -126; while (x < -40 && !S.inside(S.WATER, x, z)) x += 0.25; bank.push([x, z]); }
  const B = z => {
    const f = Math.min(bank.length - 1.001, Math.max(0, (z + 100) / 2)), i = Math.floor(f), u = f - i, a = bank[i], b = bank[i + 1];
    const i0 = Math.max(0, i - 1), i1 = Math.min(bank.length - 1, i + 2), tx = bank[i1][0] - bank[i0][0], tz = bank[i1][1] - bank[i0][1], l = Math.hypot(tx, tz);
    return { x: a[0] + (b[0] - a[0]) * u, z: a[1] + (b[1] - a[1]) * u, nx: -tz / l, nz: tx / l };   // n：陸側（西）の向き
  };
  const at = (z, d) => { const b = B(z); return { x: b.x + b.nx * d, z: b.z + b.nz * d, nx: b.nx, nz: b.nz, ry: Math.atan2(-b.nx, -b.nz) }; };
  const A = (z, d, y = Q) => { const p = at(z, d); return [p.x, y, p.z]; };   // 道の点
  // 敷地の中・南の境界（z 24.5）の手前に収まるまで d を縮める
  const atC = (z, d) => { let p = at(z, d); while (d > 0 && (p.z > 24.5 || !S.inside(S.SITE, p.x + p.nx * 1.5, p.z + p.nz * 1.5))) { d -= 0.5; p = at(z, d); } return p; };
  const strip = (z0, z1, d0, d1, step = 2) => { const a = [], b = []; for (let z = z0; z <= z1 + 1e-6; z += step) { const p = atC(z, d0), q = atC(z, d1); a.push([p.x, p.z]); b.push([q.x, q.z]); } return a.concat(b.reverse()); };
  const distBank = (x, z) => { let m = 1e9; for (const [bx, bz] of bank) m = Math.min(m, Math.hypot(x - bx, z - bz)); return m; };
  const westX = z => { let x = -175; while (x < -100 && !S.inside(S.SITE, x, z)) x += 0.5; return x + 1.5; };

  // 局所の座標系（x：水際に沿う、z：運河の向き、y：床から上）
  const F = (x, y, z, ry) => {
    const c = Math.cos(ry), s = Math.sin(ry), w = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    return {
      x, y, z, ry, w,
      box(Bt, lx, lz, bw, bd, y0, y1, col) { const [X, Z] = w(lx, lz); K.box(Bt, X, Z, bw, bd, y + y0, y + y1, ry, col); },
      geo(Bt, g, col, lx, ly, lz) { g.translate(lx, ly, lz); Bt.add(g, col, M(x, y, z, ry)); },
      pt(lx, ly, lz) { const [X, Z] = w(lx, lz); return [X, y + ly, Z]; },
      rot(fx, fz) { return Math.atan2(fx * c + fz * s, -fx * s + fz * c); },   // 局所の向き (fx, fz) を体の向きにする
      seat(lx, lz, fx, fz, pose = 'stand', ly = 0) { const [X, Z] = w(lx, lz); return seat(X, y + ly, Z, this.rot(fx, fz), pose); },
    };
  };
  const prism = (len, span, h) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-span / 2, 0), new THREE.Vector2(span / 2, 0), new THREE.Vector2(0, h)]), { depth: len, bevelEnabled: false }); g.translate(0, 0, -len / 2); g.rotateY(PI / 2); return g; };
  const bollard = (x, y, z, k = 0.4) => { if (K.near(x, z, 2)) K.prop('bollard', x, y, z); K.pool(x, y, z, 2.4, ZONE_LIGHT.footlight, k); };
  // 路地の低い街灯（高さ 2.6 m）：柱はズームのみ、夜の光る頭と足元の光のたまりは全景でも
  const lowLamp = (x, z) => {
    if (K.near(x, z, 4)) { K.cyl(G, x, z, 0.06, 0.05, Q, Q + 2.5, 5, MAT.metalDark); K.cyl(G, x, z, 0.2, 0.16, Q + 2.5, Q + 2.62, 8, MAT.white); }
    if (night) { K.box(L, x, z, 0.24, 0.24, Q + 2.42, Q + 2.5, 0, ZONE_LIGHT.street); K.pool(x, Q, z, 2.6 + rnd() * 1.4, KL.k2700, 0.28 + rnd() * 0.25); }   // 光のたまりの大きさと強さを灯ごとに変える
  };

  // ================= 地面：西の陸（遊歩道の外）を芝、店の帯（d 5〜31）を石畳、路地と裏の通りを濃い石畳
  {
    const edge = [], west = [];
    for (let z = -100; z <= 22; z += 2) { const p = atC(z, 5); edge.push([p.x, p.z]); }
    for (let z = 24; z >= -100; z -= 4) west.push([westX(z), Math.min(z, 24.4)]);
    const nw = atC(-100, 5);
    K.flat(G, [...edge, [-100, 24.4], ...west, [westX(-100) + 4, -103], [nw.x - 4, nw.z - 1.5]], [], Q + 0.02, MAT.meadow);
    K.flat(G, strip(-100, 20, 5, 31), [], Q + 0.04, MAT.paving);
  }
  const alleyD = z => 19 + 0.9 * Math.sin(z / 7), aW = z => alleyD(z) - 0.4;   // aW：路地の歩く線（2 列目の店先の商品から 0.9 m 以上離す）
  {
    const a = [], b = [];
    for (let z = -98; z <= 4; z += 2) { const p = at(z, alleyD(z) - 1.5), q = at(z, alleyD(z) + 1.5); a.push([p.x, p.z]); b.push([q.x, q.z]); }
    K.flat(G, a.concat(b.reverse()), [], Q + 0.06, MAT.pavingDark);
    K.flat(G, strip(-100, -6, 29.3, 31.7), [], Q + 0.06, MAT.pavingDark);   // 裏の通り
  }
  // 南の通り：路地の南端から西の縁へ（住宅街の北の草地に沿う）
  const southSt = [[at(4, 19).x, at(4, 19).z], [-112, 17.5], [-136, 16.5], [westX(16) + 2, 16]];
  for (let i = 1; i < southSt.length; i++) K.beam(G, ...southSt[i - 1], ...southSt[i], Q, Q + 0.06, 3, MAT.pavingDark);
  for (let i = 1; i < southSt.length; i++) for (let t = 0.25; t < 1; t += 0.5) { const [ax, az] = southSt[i - 1], [bx, bz] = southSt[i]; lowLamp(ax + (bx - ax) * t, az + (bz - az) * t - 2); }

  // ================= 店：運河に面した正面、南の面、2 階のバルコニーと植木、屋根の形を店ごとに変える
  // 正面：扉は南の端（固定の視点に近い側）。窓は南へ TILT 振ったのこぎり形の出窓（窓の面が東を向き、視点から見える）
  // 南の面：ショーウィンドウと壁の看板。corner（南の隣が空いている店・路地の店）は入口と日よけも付ける
  const shops = [], TILT = 0.3;
  function shop(s) {
    const p = at(s.z, s.d0), f = F(p.x, Q, p.z, p.ry), w = s.w, D = s.D, wall = s.wall || MAT.whiteWarm, awn = AWNING[s.awn % 6], near = K.near(p.x, p.z, 6);
    const SB = 1.3, top = s.fl * 3.65 - 0.45, dx = -w / 2 + 1.0, wl = -w / 2 + 1.85, wr = w / 2 - 0.4;
    const nP = wr - wl > 3.4 ? 2 : 1, Lp = (wr - wl) / nP, e = Lp * Math.tan(TILT);
    // 1 階：全景は箱 1 つ。ズームは壁の板（奥・北・南と正面の柱）にして、中の床を歩けるようにする
    if (!near) f.box(G, 0, -D / 2, w, D, 0, 3.2, wall);
    else {
      f.box(G, 0, -D + 0.1, w, 0.2, 0, 3.2, wall); f.box(G, w / 2 - 0.1, -D / 2, 0.2, D, 0, 3.2, wall);
      if (s.corner) {   // 南の壁は入口（局所 z -0.5〜-1.7）の所で切る
        f.box(G, -w / 2 + 0.1, (-1.7 - D) / 2, 0.2, D - 1.7, 0, 3.2, wall); f.box(G, -w / 2 + 0.1, -0.25, 0.2, 0.5, 0, 3.2, wall); f.box(G, -w / 2 + 0.1, -1.1, 0.2, 1.2, 2.2, 3.2, wall);
        f.box(G, -w / 2 - 0.55, -1.73, 1.1, 0.06, 0, 2.2, s.door || MAT.woodDark);   // 外へ開いた南の扉（中の道を塞がない）
      } else f.box(G, -w / 2 + 0.1, -D / 2, 0.2, D, 0, 3.2, wall);
      f.box(G, dx + 0.55, -0.6, 0.06, 1.1, 0, 2.2, s.door || MAT.woodDark);   // 内へ開いた正面の扉
      f.box(G, -w / 2 + 0.2, -0.1, 0.4, 0.2, 0, 3.2, wall); f.box(G, dx, -0.1, 1.2, 0.2, 2.2, 3.2, wall);
      f.box(G, (dx + 0.6 + wl) / 2, -0.1, wl - dx - 0.6, 0.2, 0, 3.2, wall); f.box(G, (wl + wr) / 2, -0.1, wr - wl, 0.2, 2.85, 3.2, wall);
      f.box(G, (wr + w / 2) / 2, -0.1, w / 2 - wr, 0.2, 0, 3.2, wall);
      f.box(G, 0, -D / 2, w - 0.4, D - 0.2, 3.0, 3.2, MAT.shade);   // 1 階の天井
    }
    // 正面の出窓：南の端が壁に付き、北の端が e だけ前へ出る
    for (let k = 0; k < nP; k++) {
      const cx = wl + (k + 0.5) * Lp;
      f.geo(GW, new THREE.BoxGeometry(Lp / Math.cos(TILT), 2.3, 0.1).rotateY(-TILT), MAT.glassWarm, cx, 1.6, e / 2);
      if (night && near) f.geo(L, new THREE.BoxGeometry(Lp / Math.cos(TILT) - 0.3, 2.0, 0.02).rotateY(-TILT), ZONE_LIGHT.shops, cx + 0.12 * Math.sin(TILT), 1.6, e / 2 - 0.12 * Math.cos(TILT));   // 店の中の明かり（ズームのみ）
      if (near) {
        f.box(G, cx + Lp / 2 - 0.05, e / 2, 0.1, e, 0, 2.95, MAT.white);                                                   // 北の端の白い袖
        f.geo(G, new THREE.BoxGeometry(Lp / Math.cos(TILT), 0.1, 0.5).rotateY(-TILT), MAT.white, cx, 2.9, e / 2 - 0.2);   // 出窓の上の縁
        f.geo(G, new THREE.BoxGeometry(Lp / Math.cos(TILT), 0.45, 0.4).rotateY(-TILT), MAT.wood, cx, 0.22, e / 2 - 0.2);  // 出窓の下の木の台
      }
    }
    if (!near) f.box(G, dx, 0.03, 1.2, 0.12, 0, 2.2, s.door || MAT.woodDark);
    // 日よけ：奥行き 2.4 m。テラスの店は前の端を細い柱で支える
    f.geo(G, new THREE.BoxGeometry(w - 0.3, 0.08, 2.4).rotateX(0.3), awn, 0, 2.95, 1.2);
    if (near) {
      f.box(G, 0, 2.38, w - 0.3, 0.04, 2.3, 2.6, awn);
      if (s.terrace) for (const sx of [-1, 1]) { const [x, , z] = f.pt(sx * (w / 2 - 0.3), 0, 2.3); K.cyl(G, x, z, 0.04, 0.04, Q, Q + 2.55, 5, MAT.metal); }
    }
    // 南の面：ショーウィンドウ（角の店は入口の奥）と壁の看板
    const ws = s.corner ? -2.0 : -0.5, sl = Math.min(3, D - 1 + ws), sc = ws - sl / 2;
    f.box(GW, -w / 2 - 0.08, sc, 0.1, sl, 0.5, 2.6, MAT.glassWarm);
    f.box(G, -w / 2 - 0.05, sc, 0.08, sl + 0.4, 2.72, 3.12, MAT.wood);
    if (near) f.box(G, -w / 2 - 0.1, sc, 0.03, sl * 0.4, 2.8, 3.04, awn);
    if (night && near) f.box(L, -w / 2 + 0.25, sc, 0.02, sl - 0.3, 0.6, 2.5, ZONE_LIGHT.shops);   // 南の窓の奥の明かり（ズームのみ。壁の板の内側）
    if (s.corner) {
      if (!near) f.box(G, -w / 2 - 0.04, -1.1, 0.12, 1.2, 0, 2.2, s.door || MAT.woodDark);
      f.geo(G, new THREE.BoxGeometry(1.5, 0.08, sl + 2.0).rotateZ(0.3), awn, -w / 2 - 0.7, 2.6, (sc - 1.1 + 0.2) / 2 + 0.1);
      if (night) { f.box(L, -w / 2 - 0.2, (sc - 1.1) / 2, 0.06, sl + 1.4, 2.3, 2.34, ZONE_LIGHT.shops); K.pool(...f.pt(-w / 2 - 2.0, 0, -1.6), 2.4 + rnd(), ZONE_LIGHT.shops, 0.32 + rnd() * 0.2); }
    }
    // 床の板（2 階建て以上は前へ 0.7 m 出て庇・バルコニーの床になる）と正面の看板の板
    if (s.fl > 1) f.box(G, 0, -D / 2 + 0.35, w + 0.3, D + 0.7, 3.2, 3.65, MAT.white);
    f.box(G, 0, s.fl > 1 ? 0.72 : 0.08, w * 0.5, 0.08, 3.22, 3.6, MAT.wood);
    if (near) f.box(G, 0, s.fl > 1 ? 0.77 : 0.13, w * 0.16, 0.03, 3.28, 3.54, awn);   // 看板の印
    // 2 階より上：1.3 m 下げた壁、窓の帯、バルコニーの木の腰壁と花の箱
    for (let k = 1; k < s.fl; k++) {
      const y0 = k * 3.65;
      if (k > 1) f.box(G, 0, -(D + SB) / 2 + 0.3, w + 0.2, D - SB + 0.6, y0 - 0.45, y0, MAT.white);
      f.box(G, 0, -(D + SB) / 2, w, D - SB, y0, y0 + 3.2, wall);
      f.box(GW, 0, -SB + 0.02, w - 1.4, 0.12, y0 + 0.5, y0 + 2.7, MAT.glassWarm);
      if (k === 1) {
        f.box(G, 0, 0.62, w + 0.2, 0.1, y0, y0 + 0.55, MAT.wood);
        f.box(G, -w * 0.18, 0.45, w * 0.45, 0.3, y0 + 0.55, y0 + 0.85, LEAF[(s.awn + k) % LEAF.length]);   // 腰壁の上の花の箱
        if (near) {
          K.rail(G, [f.pt(-w / 2, y0, 0.62), f.pt(w / 2, y0, 0.62)], MAT.metal);
          K.prop('planter', ...f.pt(w / 2 - 0.6, y0, -0.1)); K.prop('planter', ...f.pt(-w / 2 + 0.6, y0, -0.3));
        }
      }
      if (lit()) f.box(L, 0, -SB - 0.2, w - 1.8, 0.04, y0 + 0.6, y0 + 2.6, ZONE_LIGHT.housing);
    }
    // 屋根
    const Dr = s.fl > 1 ? D - SB : D, cr = -(D + (s.fl > 1 ? SB : 0)) / 2, rc = s.rc || MAT.roofSlate;
    if (s.roof === 'gable') f.geo(G, prism(w + 0.6, Dr + 0.6, 2.2), rc, 0, top, cr);
    if (s.roof === 'gableX') f.geo(G, prism(Dr + 0.6, w + 0.6, 2.6).rotateY(PI / 2), rc, 0, top, cr);
    if (s.roof === 'curve') f.geo(G, new THREE.CylinderGeometry(Dr / 2 + 0.3, Dr / 2 + 0.3, w + 0.4, 10, 1, false, 0, PI).rotateZ(PI / 2).scale(1, 0.55, 1), s.rc || MAT.white, 0, top, cr);
    if (s.roof === 'mono') { f.box(G, 0, cr, w, Dr, top, top + 0.6, wall); f.geo(G, new THREE.BoxGeometry(w + 0.5, 0.22, Dr + 0.9).rotateX(-0.2), rc, 0, top + 0.8, cr); }
    if (s.roof === 'glass') { f.box(G, 0, cr, w, Dr, top, top + 0.55, LEAF[1]); f.geo(GW, prism(w + 0.2, Dr + 0.2, 1.9), MAT.glassWarm, 0, top, cr); f.box(G, 0, cr, w + 0.3, 0.12, top + 1.8, top + 1.95, MAT.white); }
    if (s.roof === 'flat') {   // 屋上テラス：白い縁、芝、パラソル
      f.box(G, 0, cr, w + 0.3, Dr + 0.3, top, top + 0.3, MAT.white);
      f.box(G, -w * 0.22, cr - 0.3, w * 0.45, Dr - 1.4, top + 0.3, top + 0.4, MAT.lawn2);
      f.box(G, w / 2 - 0.15, cr, 0.15, Dr + 0.3, top + 0.3, top + 1.0, MAT.wood);
      K.prop('parasol', ...f.pt(w * 0.22, top + 0.3, cr + 0.4), p.ry, { color: awn });
      if (near) { K.rail(G, [f.pt(-w / 2, top + 0.3, cr + Dr / 2), f.pt(w / 2, top + 0.3, cr + Dr / 2)], MAT.metal); K.prop('planter', ...f.pt(-w / 2 + 0.6, top + 0.3, cr + Dr / 2 - 0.6)); }
      if (night) K.pool(...f.pt(w * 0.22, top + 0.3, cr + 0.4), 2.6, ZONE_LIGHT.cafe, 0.45);
    }
    // 店の中（ズームのみ）：カウンターと奥の棚。購買とカフェは下で専用の家具を置く
    if (near && !s.own) { f.box(G, w * 0.1, -D * 0.6, w * 0.5, 0.6, 0, 1.0, MAT.wood); f.box(G, 0, -D + 0.45, w - 0.8, 0.5, 0, 2.2, MAT.woodDark); }
    // 夜（窓は GW のガラスが電球色に光る）：日よけの下の帯、店先の光のたまり（大きさと強さを店ごとに変える）、看板の下の控えめな帯、扉の光
    if (night) {
      f.box(L, 0, 2.2, w - 0.9, 0.06, 2.5, 2.56, ZONE_LIGHT.shops);
      f.box(L, 0, s.fl > 1 ? 0.78 : 0.14, w * 0.46, 0.03, 3.17, 3.21, KL.k3500);
      K.pool(...f.pt(0.6, 0, 2.3), 2.8 + rnd() * 1.4, ZONE_LIGHT.shops, 0.35 + rnd() * 0.25);
      f.box(L, dx, 0.12, 0.9, 0.03, 0.2, 2.0, ZONE_LIGHT.cafe);
    }
    // 道：扉の中 → 扉 → 店先 → 遊歩道（1 列目）／路地（2 列目）。角の店は南の入口からも
    const out = s.d0 - (s.row === 1 ? 2.6 : aW(s.z));   // 局所の z で、出た先の道の位置
    way([f.pt(dx, 0, -1.6), f.pt(dx, 0, 0.12)], 'door'); way([f.pt(dx, 0, 0.12), f.pt(dx, 0, Math.min(1.6, out)), f.pt(dx - (s.lampShift || 0), 0, out)]);   // lampShift：遊歩道の街灯（水際から 4.3 m）を避けて南へ寄せる
    if (s.corner) { way([f.pt(-w / 2 + 1.2, 0, -1.1), f.pt(-w / 2 - 0.12, 0, -1.1)], 'door'); way([f.pt(-w / 2 - 0.12, 0, -1.1), f.pt(-w / 2 - 1.1, 0, -1.1), f.pt(-w / 2 - 1.1, 0, out)]); }   // 扉の点は壁の面の延長の上に置かない
    const rec = { ...s, p, f, dx }; shops.push(rec);
    return rec;
  }
  const front = (f, lx, lz) => f.pt(lx, 0, lz);
  // 店先の棚（ズームのみ）：木の枠に商品の色の段 3 つ
  const shelf = (f, lx, lz, cols) => { f.box(G, lx, lz, 1.4, 0.42, 0, 1.35, MAT.wood); for (let i = 0; i < 3; i++) f.box(G, lx, lz + 0.06, 1.25, 0.34, 0.3 + i * 0.4, 0.5 + i * 0.4, cols[i % cols.length]); };
  // 店先の商品・看板・自転車（ズームのみ）。扉の前（局所 x -w/2+0.4〜1.6）は空ける。商品の箱の前 1.0 m が客の位置になる
  function goods(sh) {
    const { f, w, kind, p } = sh; if (!K.near(p.x, p.z, 10)) return;
    const lz = sh.row === 1 ? 1.35 : 1.15, xs = -w / 2 + 2.4;
    const c = { bakery: BLOSSOM[1], bakery2: BLOSSOM[1], books: AWNING[5], oldbooks: AWNING[0], kombini: LEAF[0], zakka: AWNING[1], tea: LEAF[3], stationery: AWNING[2], workshop: MAT.wood }[kind];
    if (c) { K.prop('crate', ...front(f, xs, lz), p.ry, { color: c }); K.prop('crate', ...front(f, xs + 0.95, lz), p.ry, { color: kind === 'kombini' ? AWNING[0] : c }); }
    if (['books', 'oldbooks', 'stationery', 'zakka', 'bakery', 'bakery2', 'tea'].includes(kind) && w > 5.8) shelf(f, w / 2 - 0.9, lz - 0.1, [c, AWNING[(sh.awn + 2) % 6], BLOSSOM[0]]);
    if (kind === 'flowers') { K.prop('flowerBox', ...front(f, xs, lz), p.ry); K.prop('flowerBox', ...front(f, xs + 1.15, lz), p.ry); K.prop('planter', ...front(f, w / 2 - 0.4, lz)); }
    if (kind === 'tea' || kind === 'hideaway') K.prop('cafeTable', ...front(f, w / 2 - 1.1, lz + 0.35), p.ry);
    if (kind === 'bakery') K.prop('cafeTable', ...front(f, w / 2 - 1.1, 1.75), p.ry);
    if (kind === 'bikes') for (let i = 0; i < 3; i++) K.prop('bike', ...front(f, -w / 2 + 2.2 + i * 0.8, 1.1), p.ry + PI / 2, { color: AWNING[i] });
    K.prop('sign', ...front(f, -w / 2 + 0.1, lz + 0.4), p.ry);
  }

  // ================= 1 列目：運河に面した店 10 軒（北から南）。正面 d 7.8（店先 2.8 m を席と商品に使う）
  const ROW1 = [
    { z: -84.5, w: 8, D: 8, fl: 2, roof: 'flat', awn: 5, kind: 'post' },                                         // 郵便局（屋上テラス）
    { z: -76, w: 7, D: 8, fl: 2, roof: 'gable', rc: MAT.roofSlate, awn: 2, kind: 'books', corner: 1 },           // 書店
    { z: -61.5, w: 6.5, D: 8, fl: 3, roof: 'curve', awn: 4, kind: 'radio', corner: 1 },                          // ラジオ局（南の面が市場の小広場に面する）
    { z: -44.5, w: 6, D: 6.5, fl: 1, roof: 'mono', rc: MAT.wood, awn: 1, kind: 'watercafe', wall: MAT.white, corner: 1 }, // 水上カフェの厨房
    { z: -32, w: 7, D: 8, fl: 2, roof: 'gableX', rc: MAT.roofClay, awn: 0, kind: 'bakery', terrace: 1 },         // パン屋
    { z: -24, w: 6.5, D: 7, fl: 1, roof: 'glass', awn: 3, kind: 'flowers' },                                     // 花屋（ガラスの温室の屋根）
    { z: -16, w: 8, D: 8, fl: 2, roof: 'curve', rc: MAT.roofSlate, awn: 2, kind: 'cafe', terrace: 1, own: 1 },   // カフェ（テラス席とコーヒーメーカー）
    { z: -7, w: 9, D: 8.2, fl: 1, roof: 'flat', awn: 3, kind: 'kombini', wall: MAT.white, own: 1 },              // 購買（コンビニ、店番は dot）
    { z: 2, w: 7, D: 8, fl: 2, roof: 'mono', rc: MAT.roofSlate, awn: 4, kind: 'zakka', lampShift: -2.2 },                         // 雑貨店
    { z: 10, w: 6, D: 7, fl: 2, roof: 'gable', rc: MAT.roofClay, awn: 0, kind: 'bikes', wall: MAT.wood, corner: 1 }, // 自転車店
  ];
  // 2 列目：路地に面した小さな店 7 軒。全て南の面にも入口と看板を置く
  const ROW2 = [
    { z: -90, w: 6, D: 6, fl: 2, roof: 'gable', rc: MAT.roofClay, awn: 1, kind: 'stationery' },   // 画材と文具
    { z: -79, w: 5, D: 5.5, fl: 1, roof: 'curve', awn: 5, kind: 'clock' },                       // 時計の修理
    { z: -68, w: 6, D: 6, fl: 2, roof: 'mono', rc: MAT.roofSlate, awn: 2, kind: 'oldbooks' },     // 古本屋
    { z: -59, w: 5.5, D: 6, fl: 1, roof: 'gableX', rc: MAT.roofClay, awn: 0, kind: 'bakery2' },   // 路地裏のパン屋
    { z: -31, w: 6, D: 6, fl: 2, roof: 'flat', awn: 4, kind: 'hideaway', wall: MAT.wood },        // 隠れ家のカフェ（屋上テラス）
    { z: -21, w: 5.5, D: 6, fl: 2, roof: 'gable', rc: MAT.roofSlate, awn: 3, kind: 'workshop' },  // 工房（木工と修理）
    { z: -11, w: 6, D: 6, fl: 1, roof: 'curve', awn: 1, kind: 'tea' },                           // 茶葉と菓子
  ];
  ROW1.forEach(s => goods(shop({ ...s, d0: 7.8, row: 1 })));
  ROW2.forEach(s => goods(shop({ ...s, d0: 21.8, row: 2, corner: 1 })));
  const SH = Object.fromEntries(shops.map(s => [s.kind, s]));
  // ラジオ局の屋上のアンテナ（夜は頂部に小さな温白色の灯）
  { const { f } = SH.radio, [x, , z] = f.pt(-1.5, 0, -5); K.cyl(G, x, z, 0.14, 0.05, Q + 10.5, Q + 19, 4, MAT.metal); K.box(G, x, z, 1.2, 0.08, Q + 15, Q + 15.08, f.ry, MAT.metal); if (night) K.box(L, x, z, 0.2, 0.2, Q + 19, Q + 19.2, 0, KL.k3500); }

  // ================= 購買（コンビニ）：扉の脇のレジのカウンター、店番（dot）、商品の棚 3 列。買った客は bottle を持つ
  {
    const { f, D } = SH.kombini;
    if (K.near(f.x, f.z, 6)) {
      f.box(G, -1.6, -2.4, 0.6, 2.0, 0, 1.0, MAT.wood); f.box(G, -1.6, -2.0, 0.4, 0.35, 1.0, 1.3, MAT.metalDark);   // カウンターとレジ
      [0.6, 2.1, 3.5].forEach((lx, i) => { f.box(G, lx, -4.4, 0.6, 3.4, 0, 1.5, MAT.white); f.box(G, lx, -4.4, 0.66, 3.2, 1.5, 1.56, [LEAF[0], AWNING[1], AWNING[2]][i]); });
      f.box(GW, 0.5, -D + 0.45, 6, 0.5, 0, 2.0, MAT.glassPale);   // 奥の冷蔵の棚（飲み物）
    }
    use('shop', [f.seat(-2.35, -2.4, 1, 0), f.seat(-2.35, -1.4, 1, -0.4)], { id: 'shop-conbini-counter', gaze: f.pt(-1.6, 1.1, -2.4), hold: 'bottle', source: 'shop-conbini-counter', talk: 1.0 }, 1);
    use('work', [f.seat(-0.85, -2.4, -1, 0)], { id: 'shop-conbini-clerk', staff: 'dot', gaze: f.pt(-2.35, 1.3, -2.4) }, 1);
    use('shop', [f.seat(1.35, -3.2, -1, 0)], { gaze: f.pt(0.6, 1.0, -3.2) });   // 棚の前で選ぶ
  }
  // ================= カフェ：奥のカウンターにコーヒーメーカー（cup の source）、店先の木のテラス（机 2・パラソル 1）
  {
    const { f, w, D } = SH.cafe;
    f.box(G, 0, 1.4, w - 0.2, 2.6, 0, 0.08, MAT.plank);   // テラスの床（全景でも）
    if (K.near(f.x, f.z, 6)) {
      f.box(G, 0.6, -3.4, 4.2, 0.6, 0, 1.0, MAT.wood); f.box(G, 0.6, -3.4, 4.3, 0.66, 1.0, 1.05, MAT.white);
      f.box(G, -0.8, -3.45, 0.5, 0.45, 1.05, 1.6, MAT.metalDark); f.box(G, -0.8, -3.3, 0.3, 0.2, 1.6, 1.68, MAT.metal);   // コーヒーメーカー（id: cafe-coffee-maker）
      f.box(G, 0, -D + 0.45, w - 0.8, 0.5, 0, 2.2, MAT.woodDark);
    }
    use('shop', [f.seat(-0.8, -2.5, 0, -1)], { id: 'cafe-coffee-maker', gaze: f.pt(-0.8, 1.3, -3.45), hold: 'cup', source: 'cafe-coffee-maker' }, 1);
    use('work', [f.seat(-0.8, -4.2, 0, 1)], { id: 'cafe-barista', gaze: f.pt(-0.8, 1.3, -2.5) }, 1);
    // テラスの席：統括の台本が机の両側の席を作る。hold と source は台本へ渡す希望（cup はコーヒーメーカーで汲んだ後）
    const cup = { hold: 'cup', source: 'cafe-coffee-maker' };
    K.prop('cafeTable', ...front(f, 0.1, 1.75), f.ry, cup); K.prop('parasol', ...front(f, 2.6, 1.75), f.ry, { color: AWNING[1], ...cup });
    person(...front(f, 0.8, 1.75), { pose: 'sit', ry: f.ry - PI / 2 }); person(...front(f, -0.6, 1.75), { pose: 'sit', ry: f.ry + PI / 2, talk: true });
    person(...front(f, 1.85, 1.75), { pose: 'sit', ry: f.ry + PI / 2 });
    if (night) { K.pool(...front(f, 1.3, 1.6), 3.0, ZONE_LIGHT.cafe, 0.5); f.box(L, 0, 2.35, w - 1, 0.05, 2.45, 2.5, ZONE_LIGHT.cafe); }
  }
  // 店先の買い物の研究員：商品の箱・花の台の前 1.0 m（統括の台本が作る客の位置）に立つ
  for (const k of ['bakery', 'books', 'flowers', 'zakka', 'oldbooks', 'tea']) {
    const { f, w } = SH[k], lz = SH[k].row === 1 ? 1.35 : 1.15;
    person(...front(f, -w / 2 + 2.4, lz + 1.0), { ry: f.ry + PI });
    if (k === 'bakery' || k === 'flowers') person(...front(f, -w / 2 + 3.35, lz + 1.0), { ry: f.ry + PI, talk: true });
  }
  { const { f, w } = SH.bakery; person(...front(f, w / 2 - 1.1 - 0.7, 1.75), { pose: 'sit', ry: f.ry + PI / 2 }); }
  // 店先のベンチ（店と店のあいだの前、運河を向く）
  for (const z of [-79.6, -27.9, -11.0, 6.3]) { const p = at(z, 6.0); benchAt(p.x, Q, p.z, -p.nx, -p.nz, z === -27.9 ? 2 : 0); }   // 扉から遊歩道への道を 0.8 m 以上空ける

  // ================= 2 列目の店のあいだ：小さな庭（芝と木）
  for (const z of [-84.5, -73.5, -63.5, -26, -16]) { const p = at(z, 25); K.flat(G, S.ellipse(p.x, p.z, 2.2, 2.6, 10, -p.ry), [], Q + 0.07, MAT.lawn2); K.tree(p.x, Q, p.z, 0.55, z % 2 ? 'round' : 'blossom'); }

  // ================= 路地：低い街灯（間隔を 9〜14 m で変える）、植木鉢
  for (let z = -94; z <= 0; z += 9 + rnd() * 5) { const p = at(z, alleyD(z) + 1.7); lowLamp(p.x, p.z); }
  for (const z of [-88, -75, -62, -36, -23, -10]) { const p = at(z, alleyD(z) - 1.75); K.prop('planter', p.x, Q, p.z); }

  // ================= 道の骨格：西岸の遊歩道（d 2.6）、路地、南の通り、裏の通り、遊歩道と路地をつなぐ横道 5 本
  const zs = (z0, z1, st) => { const o = []; for (let z = z0; z <= z1 + 1e-6; z += st) o.push(z); return o; };
  way(zs(-98, 22, 4).map(z => A(z, 2.6)));
  way(zs(-98, 2, 4).map(z => A(z, aW(z))).concat([A(4, 19)]));
  way([A(4, 19), ...southSt.slice(1)]);
  way(zs(-98, -8, 6).map(z => A(z, z >= -50 && z <= -38 ? 34 : 30.5)));   // 噴水の小広場の所は外側（d 34）を回る
  way([A(-91, 2.6), A(-91, 10), A(-91, aW(-91))]);                     // 郵便局の北（ガラスの橋の西の端）
  way([A(-68.5, 2.6), A(-68.5, 7.8), A(-68.6, aW(-68.6))]);           // 書店とラジオ局のあいだ（アーチの橋の西の端）
  way([A(-52.6, 2.6), A(-52.6, 7.4), A(-52.6, 15), A(-52.6, aW(-52.6))]);   // 市場の小広場
  way([A(-38.5, 2.6), A(-38.5, 6), A(-42, 19)]);                          // 水上カフェとパン屋のあいだ（段の橋から噴水の小広場へ）
  way([A(15.5, 2.6), [-84, Q, 19.6], [-89.5, Q, 23.4], [-97, Q, 19], A(4, 19)]);   // 自転車店の南を回って路地の南の端へ（木の低い橋の西の端）
  // 裏の通りと路地・公園をつなぐ道（2 列目の店のあいだの庭を避ける）
  way([A(-98, aW(-98)), A(-98, 30.5)]); way([A(-5, aW(-5)), A(-5, 26), A(-8, 30.5)]);
  const parkPts = []; for (let z = -98; z <= 16; z += 6) parkPts.push([westX(z) + 6, z]);
  const links = [-64, -36].map(z => { const a = A(z, 30.5), e = parkPts.reduce((u, v) => Math.abs(v[1] - a[2]) < Math.abs(u[1] - a[2]) ? v : u); way([a, e]); return [a[0], a[2], e[0], e[1]]; });
  const nearLink = (x, z) => links.some(([ax, az, bx, bz]) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz))); return Math.hypot(x - ax - dx * t, z - az - dz * t) < 3; });

  // ================= 路地の小広場：噴水・花木・ベンチ（乗り場の広場と段の橋から路地を抜けた先）
  {
    const c = at(-46, 26), x = c.x, z = c.z;
    K.flat(G, S.ellipse(x, z, 8.5, 7.5, 24, -c.ry), [], Q + 0.08, MAT.pavingDark);
    K.cyl(G, x, z, 2.6, 2.6, Q, Q + 0.5, 16, MAT.stone); K.flat(G, S.ellipse(x, z, 2.3, 2.3, 14), [], Q + 0.45, WC.mid);
    K.cyl(G, x, z, 0.35, 0.3, Q, Q + 1.5, 8, MAT.white); K.cyl(G, x, z, 0.3, 1.0, Q + 1.5, Q + 1.75, 10, MAT.white); K.cyl(G, x, z, 0.12, 0.05, Q + 1.75, Q + 2.5, 6, MAT.glassPale);
    for (let k = 0; k < 4; k++) { const a = k * PI / 2 + 0.4; K.tree(x + Math.cos(a) * 6.5, Q, z + Math.sin(a) * 5.8, 0.7, k % 2 ? 'blossom' : 'round'); }
    for (const k of [2, 3]) { const a = k * PI / 2 + 1.2, bx = x + Math.cos(a) * 4.6, bz = z + Math.sin(a) * 4.2; benchAt(bx, Q, bz, -Math.cos(a), -Math.sin(a), k === 2 ? 2 : 0); }   // 北東と西のベンチは裏の通りと噴水への道に掛かるので置かない
    // 待ち合わせ：噴水の縁（半径 2.6 m）の南東側。外を向いて相手を探す
    use('meet', [0.55, 0.95].map(a => { const sx = x + Math.cos(a) * 3.1, sz = z + Math.sin(a) * 3.1; return seat(sx, Q, sz, Math.atan2(sx - x, sz - z)); }), { id: 'canal-meet-fountain', gaze: null }, 1);
    // 立ち話の溜まり：噴水の西
    { const a = 3.45, sx = x + Math.cos(a) * 3.4, sz = z + Math.sin(a) * 3.4; use('stand', ring(sx, Q, sz, 3, 0.3), { id: 'canal-fountain-chat', talk: 1.0 }, 3, true); }
    K.pool(x, Q + 0.45, z, 3, KL.k3000, 0.55); K.uplight(x, Q + 0.45, z, 0.4, 2.2, KL.k3500, 0.2);
    for (let k = 0; k < 4; k++) { const a2 = k * PI / 2 + 0.4; K.pool(x + Math.cos(a2) * 6.5, Q, z + Math.sin(a2) * 5.8, 1.8 + k * 0.5, ZONE_LIGHT.footlight, 0.22 + (k % 2) * 0.15); }
    // 小広場から路地・段の橋の通りへの道
    const s = at(-38.5, 6), e = at(-42, 19); K.beam(G, s.x, s.z, e.x, e.z, Q + 0.04, Q + 0.07, 3, MAT.pavingDark);
    way([A(-42, 19), A(-41.5, 26), A(-39.5, 30.5)]);   // 路地 → 噴水の東 → 裏の通り
    // 偶然出会う動線：路地と段の橋からの道が合わさる角（小広場の北東の縁）に立ち話の溜まり
    { const q = at(-40.2, 21.4); use('stand', ring(q.x, Q, q.z, 2, 0.6), { id: 'canal-cross-alley', talk: 1.1 }, 2); }
  }

  // ================= 市場の小広場（乗り場の前。水際から 6 m は乗り場のために空ける）
  // 屋台 3（正面を南東＝固定の視点へ向ける）、待ち合わせの時計の柱、立ち話の溜まり、石の長いベンチ、木
  {
    K.flat(G, strip(-58, -48, 6.0, 18), [], Q + 0.07, MAT.pavingDark);
    const stall = (z, d, i, cols) => {
      const c = at(z, d), f = F(c.x, Q, c.z, PI / 4), awn = AWNING[(i * 2 + 1) % 6];
      f.geo(G, new THREE.BoxGeometry(2.9, 0.08, 2.1).rotateX(0.18), awn, 0, 2.55, 0.15);   // 日よけの屋根（全景でも）
      if (K.near(c.x, c.z, 6)) {
        f.box(G, 0, 0.3, 2.2, 0.7, 0, 0.95, MAT.wood); f.box(G, 0, 0.3, 2.35, 0.8, 0.95, 1.0, MAT.plank);   // 売り台
        for (const lx of [-1.2, 1.2]) for (const lz of [-0.75, 0.95]) { const [x, , z2] = f.pt(lx, 0, lz); K.cyl(G, x, z2, 0.04, 0.04, Q, Q + 2.5, 4, MAT.woodDark); }
        cols.forEach((col, k) => f.box(G, -0.75 + k * 0.5, 0.35, 0.4, 0.42, 1.0, 1.2, col));             // 台の上の商品
        f.box(G, 0, 1.0, 1.7, 0.04, 2.05, 2.4, MAT.white); f.box(G, 0, 1.03, 0.9, 0.02, 2.12, 2.33, awn); // 屋台の名前の板
      }
      if (night) { f.box(L, 0, 0.2, 2.2, 0.8, 2.36, 2.4, ZONE_LIGHT.shops); K.pool(...f.pt(0, 0, 0.9), 2.4 + i * 0.6, ZONE_LIGHT.shops, 0.3 + i * 0.08); }
      // 店番は台の奥で正面を向く。客は台の前 0.4 m に 2 人まで
      use('stall', [f.seat(0, -0.45, 0, 1), f.seat(-0.45, 1.05, 0, -1), f.seat(0.55, 1.15, -0.2, -1)], { id: `canal-stall-${i + 1}`, gaze: f.pt(0, 1.1, 0.3), talk: 1.1 }, 2, true);
    };
    stall(-54.4, 9.6, 0, [BLOSSOM[1], AWNING[1], LEAF[1], BLOSSOM[2]]);   // 焼き菓子
    stall(-54.4, 13.9, 1, [LEAF[0], LEAF[3], AWNING[0], LEAF[2]]);        // 野菜と果物
    stall(-50.3, 15.4, 2, [AWNING[5], AWNING[2], BLOSSOM[0], AWNING[1]]);   // 古道具と本
    // 待ち合わせの時計の柱（高さ 3.4 m）：柱のまわりに 3 人。外を向いて相手を探す
    {
      const c = at(-51.4, 11.2);
      K.cyl(G, c.x, c.z, 0.12, 0.1, Q, Q + 3.0, 5, MAT.metalDark); K.cyl(G, c.x, c.z, 0.38, 0.38, Q + 3.0, Q + 3.4, 8, MAT.white);
      if (night) { K.cyl(L, c.x, c.z, 0.33, 0.33, Q + 3.05, Q + 3.35, 8, KL.k3500); K.pool(c.x, Q, c.z, 3.2, KL.k3000, 0.4); }
      use('meet', [0.6, 2.6, 4.6].map(a => { const sx = c.x + Math.sin(a) * 0.8, sz = c.z + Math.cos(a) * 0.8; return seat(sx, Q, sz, Math.atan2(sx - c.x, sz - c.z)); }), { id: 'canal-meet-clock' }, 2, true);
    }
    // 立ち話の溜まり（広場の南、屋台の客の流れの合流点）
    { const c = at(-49.4, 12.6); use('stand', ring(c.x, Q, c.z, 3, 1.0), { id: 'canal-market-chat', talk: 1.0 }, 3, true); }
    // 石の長いベンチ（長さ 3.2 m・4 人）：運河を向く。乗り場で水上バスを待つ人も座る
    { const c = at(-50.2, 7.0), f = F(c.x, Q, c.z, c.ry);
      f.box(G, 0, 0, 3.2, 0.5, 0, 0.45, MAT.stone);
      use('bench', [-1.2, -0.4, 0.4, 1.2].map(lx => f.seat(lx, 0.05, 0, 1, 'sit')), { id: 'canal-market-bench', gaze: f.pt(0, 1.2, 10), talk: 0.8 }, 2, true);
      if (night) f.box(L, 0, 0.26, 3.0, 0.02, 0.06, 0.1, ZONE_LIGHT.footlight); }
    for (const [z, d] of [[-57.6, 17.2], [-48.6, 9.8]]) { const p = at(z, d); K.tree(p.x, Q, p.z, 0.7, 'round'); }
    { const p = at(-57.6, 17.2); K.pool(p.x, Q, p.z, 2.2, ZONE_LIGHT.footlight, 0.25); }
  }

  // ================= 水上カフェ：厨房の店の前から運河へ張り出す木のデッキ（パラソル 2・机 2・お茶の研究員）
  {
    const b = at(-44.8, 0), f = F(b.x, Q, b.z, b.ry);
    f.box(G, 0, 2.3, 6.4, 6.0, -0.4, 0, MAT.plank);   // デッキ（水際の石段の上から 5.3 m 張り出す）
    f.box(G, 0, 2.3, 6.0, 5.6, -0.75, -0.4, MAT.wood);
    for (const lx of [-2.9, 2.9]) for (const lz of [2.2, 5.0]) { const [x, , z] = f.pt(lx, 0, lz); K.cyl(G, x, z, 0.14, 0.14, -2.4, Q - 0.75, 6, MAT.woodDark); }
    if (K.near(b.x, b.z)) { K.rail(G, [f.pt(-3.1, 0, 0.4), f.pt(-3.1, 0, 5.2), f.pt(3.1, 0, 5.2), f.pt(3.1, 0, 0.4)], MAT.wood); K.prop('flowerBox', ...f.pt(-2.4, 0, 0.0), f.ry); }
    const seats = [[-1.5, 1.7, 'parasol'], [1.5, 3.9, 'parasol'], [1.5, 1.6, 'cafeTable'], [-1.5, 4.1, 'cafeTable']];
    seats.forEach(([lx, lz, t], i) => {
      K.prop(t, ...f.pt(lx, 0, lz), f.ry, { color: AWNING[(i * 3 + 1) % 6] });
      const r = t === 'parasol' ? 0.75 : 0.7;
      if (i !== 3) person(...f.pt(lx + r, 0, lz), { pose: 'sit', ry: f.ry - PI / 2 });
      person(...f.pt(lx - r, 0, lz), { pose: 'sit', ry: f.ry + PI / 2, talk: i % 2 === 0 });
      K.pool(...f.pt(lx, 0, lz), 1.8 + (i % 2) * 0.8, ZONE_LIGHT.cafe, 0.4 + (i % 3) * 0.08);
    });
    use('work', [f.seat(0.2, 0.4, 0, 1)], { id: 'canal-watercafe-staff', gaze: f.pt(0, 1.2, 3) }, 1);   // 注文を運ぶ店の人
    way([A(-44.8, 2.6), f.pt(0, 0, 0.3), f.pt(0, 0, 2.8), f.pt(0, 0, 4.8)]);
    // 夜：デッキの縁の低い帯（水面に映る）
    if (night) for (const [a, c] of [[[-3.1, 5.25], [3.1, 5.25]], [[-3.1, 0.5], [-3.1, 5.25]], [[3.1, 0.5], [3.1, 5.25]]]) K.seg(L, f.pt(a[0], 0.08, a[1]), f.pt(c[0], 0.08, c[1]), 0.05, 0.05, ZONE_LIGHT.cafe);
  }

  // ================= 乗り場で水上バスを待つ研究員（乗り場の床 0.75 m）
  // 乗り場（統括が作る）には岸から下りる斜路が無いので、待つ場所と道は登録しない

  // ================= 親水階段 3 か所：岸の段を水面の 0.15 m 上まで 3 段で下げる石段（幅 6 m、段の上面 1.15・0.7・0.4 m）
  // 1 段目の縁に座り、足を 2 段目に置く（座面の高さ 0.45 m）。中央 1 m は下りる道。いちばん下の段は水を眺める場所
  const steps = (b, W, id, nSit) => {   // b：水際の点（x, z, ry：水の向き）
    const f = F(b.x, 0, b.z, b.ry);
    f.box(G, 0, 0.65, W, 1.3, -0.6, 1.15, MAT.stone); f.box(G, 0, 1.95, W, 1.3, -0.6, 0.7, MAT.stone); f.box(G, 0, 3.0, W, 0.8, -0.6, 0.4, MAT.concrete);
    if (K.near(b.x, b.z, 10)) for (const sx of [-1, 1]) f.box(G, sx * (W / 2 + 0.2), 1.4, 0.4, 2.8, -0.6, 1.25, MAT.concrete);   // 袖の低い壁
    const gaze = f.pt(0, 1.2, 12);
    use('bench', [-2.4, -1.6, -0.8].map(lx => f.seat(lx, 1.15, 0, 1, 'sit', 0.7)), { id: `${id}-a`, gaze, talk: 0.8 }, nSit[0], true);
    use('bench', [0.8, 1.6, 2.4].map(lx => f.seat(lx, 1.15, 0, 1, 'sit', 0.7)), { id: `${id}-b`, gaze, talk: 0.8 }, nSit[1], true);
    use('view', [f.seat(-1.2, 3.0, 0.2, 1, 'stand', 0.4)], { id: `${id}-edge`, gaze: f.pt(0, 0.6, 8) }, nSit[2]);
    way([f.pt(0, Q, -2.6), f.pt(0, Q, -0.5), f.pt(0, 1.15, 0.6), f.pt(0, 0.7, 1.9), f.pt(0, 0.4, 3.0)], 'stairs');
    if (night) { f.box(L, 0, 1.31, W - 0.6, 0.02, 1.02, 1.08, ZONE_LIGHT.footlight); K.pool(...f.pt(-1.4, 0.7, 1.9), 2.2, ZONE_LIGHT.footlight, 0.28); K.pool(...f.pt(1.8, 0.4, 3.0), 1.6, KL.k3000, 0.2); }
  };
  const bankE = z => { let x = B(z).x + 2; while (x < -30 && S.inside(S.WATER, x, z)) x += 0.25; return x; };
  const atE = z => { const x = bankE(z), tx = bankE(z + 2) - bankE(z - 2), l = Math.hypot(tx, 4), nx = 4 / l, nz = -tx / l; return { x, z, nx, nz, ry: Math.atan2(-nx, -nz) }; };   // 東岸の水際（n は陸側＝東）
  const E = (z, d) => { const b = atE(z); return [b.x + b.nx * d, Q, b.z + b.nz * d]; };
  steps(at(-20, 0), 6, 'canal-steps-1', [3, 2, 0]);    // 花屋とカフェの前（座る研究員が固定の視点を向く）
  steps(at(3, 0), 6, 'canal-steps-2', [0, 2, 1]);      // 雑貨店の前
  steps(atE(-31), 6, 'canal-steps-3', [2, 0, 0]);      // 東岸（駅の階段への道の途中）

  // ================= 小さな桟橋（購買の前）：岸の段から 6 m 張り出す木の床、係留の小舟、先端は運河を眺める場所
  {
    const b = at(-9.6, 0), f = F(b.x, 0, b.z, b.ry);
    f.box(G, 0, 0.3, 2.2, 0.6, 1.05, 1.33, MAT.stone);   // 遊歩道 1.6 m と桟橋 1.08 m のあいだの段
    f.box(G, 0, 2.6, 2.0, 3.8, 0.88, 1.08, MAT.plank);   // 長さ 4.5 m（小舟の通る線から 2 m 離す）
    if (K.near(b.x, b.z, 10)) {
      for (const lx of [-0.9, 0.9]) for (const lz of [1.8, 4.3]) { const [x, , z] = f.pt(lx, 0, lz); K.cyl(G, x, z, 0.1, 0.1, -1.5, 0.88, 5, MAT.woodDark); }   // 杭は床の下まで
      f.box(G, 1.9, 3.0, 1.2, 3.0, 0.15, 0.55, MAT.white); f.box(G, 1.9, 3.0, 1.0, 0.3, 0.55, 0.62, MAT.plank);   // 係留の小舟
    }
    use('view', [f.seat(-0.45, 4.0, 0, 1, 'stand', 1.08), f.seat(0.5, 3.8, -0.4, 1, 'stand', 1.08)], { id: 'canal-pier-end', gaze: f.pt(0, 1.2, 14), talk: 1.0, hold: 'bottle', source: 'shop-conbini-counter' }, 2);
    way([A(-9.6, 2.6), f.pt(0, Q, -0.8)]); way([f.pt(0, Q, -0.8), f.pt(0, 1.33, 0.25), f.pt(0, 1.08, 0.9)], 'stairs'); way([f.pt(0, 1.08, 0.9), f.pt(0, 1.08, 3.6)]);
    if (night) { K.pool(...f.pt(0, 1.08, 4), 1.9, KL.k2700, 0.3); f.box(L, 0, 4.52, 1.8, 0.04, 1.0, 1.04, ZONE_LIGHT.footlight); }
  }

  // ================= 橋 4 本
  const railFoot = (pts, k = 0.5) => { if (night) for (let i = 1; i < pts.length; i++) K.seg(L, pts[i - 1], pts[i], 0.05, 0.05, ZONE_LIGHT.footlight); };
  // (1) ガラスの橋（北、図書館の前）：ゆるい弓形の白い床とガラスの手すり
  {
    const z = -92, xa = B(z).x - 1.5, xb = bankE(z) + 1.5, n = 6, Y = t => Q + Math.sin(t * PI) * 1.5;
    const P = (t, o = 0, dy = 0) => [xa + (xb - xa) * t, Y(t) + dy, z + o];
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n;
      K.seg(G, P(t0, 0, -0.25), P(t1, 0, -0.25), 3.8, 0.5, MAT.white);
      for (const o of [-1.75, 1.75]) K.seg(GC, P(t0, o, 0.6), P(t1, o, 0.6), 0.06, 1.1, MAT.glassPale);
    }
    for (const o of [-1.7, 1.7]) railFoot([0, 0.25, 0.5, 0.75, 1].map(t => P(t, o * 0.95, 0.15)));
    if (K.near(xa, z, 20)) for (let i = 1; i < n; i++) K.box(G, ...[P(i / n)].map(q => [q[0], q[2]])[0], 0.7, 3.6, Y(i / n) - 0.12, Y(i / n) + 0.01, 0, MAT.white);   // 板の継ぎ目の隙間をふさぐ（ズームのみ）
    K.pool(...P(0.5), 3, KL.k3500, 0.4);
    way([A(-92, 2.6), P(0), ...[1, 3, 5, 7, 9, 11].map(k => P(k / 12)), P(1), E(-92, 2.6)], 'bridge');   // 点は板の中央（板の継ぎ目を避ける）
  }
  // (2) アーチの橋（z -68）：木の床が弓形に上がり、両側に白いアーチの肋と細い吊り材。中央は手すりにもたれて下流を眺める場所
  {
    const z = -68, xa = B(z).x - 1.5, xb = bankE(z) + 1.5, n = 8, Y = t => Q + Math.sin(t * PI) * 2.4, H = t => Q + Math.sin(t * PI) * 8;
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n, x0 = xa + (xb - xa) * t0, x1 = xa + (xb - xa) * t1;
      K.seg(G, [x0, Y(t0) - 0.2, z], [x1, Y(t1) - 0.2, z], 4, 0.4, MAT.plank);
      K.seg(G, [x0, Y(t0) - 0.55, z], [x1, Y(t1) - 0.55, z], 3.6, 0.3, MAT.white);
      for (const o of [-2.25, 2.25]) {
        K.seg(R, [x0, H(t0), z + o], [x1, H(t1), z + o], 0.35, 0.55, MAT.white);
        if (i > 0 && K.near(x0, z, 10)) K.cyl(G, x0, z + o, 0.03, 0.03, Y(t0), H(t0), 4, MAT.metal);
      }
    }
    for (const o of [-1.9, 1.9]) { K.rail(G, [0, 0.25, 0.5, 0.75, 1].map(t => [xa + (xb - xa) * t, Y(t), z + o]), MAT.metal); railFoot([0, 0.25, 0.5, 0.75, 1].map(t => [xa + (xb - xa) * t, Y(t) + 0.15, z + o * 0.95])); }
    K.pool((xa + xb) / 2, Q + 2.4, z, 3.6, KL.k3000, 0.4);
    const m = (xa + xb) / 2;
    use('view', [seat(m - 0.5, Y(0.5), z + 1.45, 0, 'lean'), seat(m + 0.5, Y(0.48), z + 1.45, -0.3, 'lean')], { id: 'canal-arch-view', gaze: [m, Q + 2, z + 30], talk: 1.0 }, 2, true);
    way([A(-68, 2.6), ...[0, 1 / 16, 3 / 16, 5 / 16, 7 / 16, 9 / 16, 11 / 16, 13 / 16, 15 / 16, 1].map(t => [xa + (xb - xa) * t, Y(t), z - 0.6]), E(-68, 2.6)], 'bridge');
    // 偶然出会う動線：橋の西の端・遊歩道・路地への横道が交わる所（書店とラジオ局のあいだの店先）
    { const q = at(-66.2, 6.2); use('stand', ring(q.x, Q, q.z, 2, 0.9), { id: 'canal-cross-arch', talk: 1.1 }, 2, true); }
  }
  // (3) 段の橋（z -40、life の範囲）：両岸から石の段を上がり、中央に 8 × 7 m の踊り場（ベンチ・植木・立ち話の溜まり）
  {
    const z = -40, xa = B(z).x - 1.0, xb = bankE(z) + 1.0, yL = Q + 2.4, l0 = -101.2, l1 = -93.0, lc = (l0 + l1) / 2;
    K.stairs(G, [xa, Q, z], [l0, yL, z], 3.2, MAT.stone, 0.3);
    K.stairs(G, [l1, yL, z], [xb, Q, z], 3.2, MAT.stone, 0.3);
    for (const o of [-1.75, 1.75]) { K.seg(G, [xa, Q - 0.3, z + o], [l0, yL - 0.3, z + o], 0.3, 0.8, MAT.white); K.seg(G, [l1, yL - 0.3, z + o], [xb, Q - 0.3, z + o], 0.3, 0.8, MAT.white); }
    K.box(G, lc, z, l1 - l0, 7, yL - 0.4, yL, 0, MAT.plank);
    K.box(G, lc, z, l1 - l0 + 0.4, 7.4, yL - 0.85, yL - 0.4, 0, MAT.white);
    for (const o of [-2.6, 2.6]) K.cyl(G, lc, z + o, 0.5, 0.45, -2.4, yL - 0.85, 10, MAT.white);
    // 手すり（踊り場の運河側の縁）と段の手すり
    K.rail(G, [[l0, yL, z - 1.75], [l0, yL, z - 3.5], [l1, yL, z - 3.5], [l1, yL, z - 1.75]], MAT.metal);
    K.rail(G, [[l0, yL, z + 1.75], [l0, yL, z + 3.5], [l1, yL, z + 3.5], [l1, yL, z + 1.75]], MAT.metal);
    for (const o of [-1.6, 1.6]) { K.rail(G, [[xa, Q, z + o], [l0, yL, z + o]], MAT.metal); K.rail(G, [[l1, yL, z + o], [xb, Q, z + o]], MAT.metal); }
    // 踊り場の家具：植木鉢 4（全景でも）、ベンチ 2（運河の上流・下流を向く）
    for (const [dx, dz] of [[-3.4, -2.9], [3.4, -2.9], [-3.4, 2.9], [3.4, 2.9]]) K.prop('planter', lc + dx, yL, z + dz);
    benchAt(lc - 1.2, yL, z - 2.9, 0, -1, 1); benchAt(lc + 1.2, yL, z + 2.9, 0, 1, 2, { shirt: SHIRT[4] });
    // 溜まり：3 人の立ち話、手すりにもたれて上流と下流を眺める場所
    use('stand', ring(lc, yL, z - 0.1, 3, 0.4), { id: 'canal-landing-chat', talk: 1.0 }, 3, true);
    use('view', [seat(lc + 2.6, yL, z - 3.1, PI, 'lean')], { id: 'canal-landing-north', gaze: [lc, Q + 2, z - 30] }, 1);
    use('view', [seat(lc - 2.4, yL, z + 3.1, 0, 'lean'), seat(lc - 1.5, yL, z + 3.1, 0.3, 'lean')], { id: 'canal-landing-south', gaze: [lc, Q + 2, z + 30], talk: 0.9 }, 2, true);
    way([A(-40, 2.6), [xa, Q, z]]); way([[xa, Q, z], [l0 + 0.4, yL, z]], 'stairs'); way([[l0 + 0.4, yL, z], [lc, yL, z], [l1 - 0.4, yL, z]], 'bridge'); way([[l1 - 0.4, yL, z], [xb, Q, z]], 'stairs'); way([[xb, Q, z], E(-40, 2.6)]);
    // 夜：段鼻の低い帯、踊り場のベンチの下の帯、踊り場の床の光
    railFoot([[xa, Q + 0.3, z - 1.5], [l0, yL + 0.3, z - 1.5]]); railFoot([[l1, yL + 0.3, z + 1.5], [xb, Q + 0.3, z + 1.5]]);
    if (night) { K.box(L, lc - 1.2, z - 2.9, 1.5, 0.3, yL + 0.06, yL + 0.1, 0, KL.k3000); K.box(L, lc + 1.2, z + 2.9, 1.5, 0.3, yL + 0.06, yL + 0.1, 0, KL.k3000); }
    K.pool(lc, yL, z, 4.6, KL.k3000, 0.45);
  }
  // (4) 木の低い橋（z 18、モノレールの下。最も高い所の手すりで 4.5 m）：植木の並ぶ弓形の木の床、中央にベンチ
  {
    const z = 18, xa = B(z).x - 1.2, xb = Math.min(-53.5, bankE(z) + 1.2), n = 6, Y = t => Q + Math.sin(t * PI) * 1.8;
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n, x0 = xa + (xb - xa) * t0, x1 = xa + (xb - xa) * t1;
      K.seg(G, [x0, Y(t0) - 0.2, z], [x1, Y(t1) - 0.2, z], 3.6, 0.4, MAT.plank);
      for (const o of [-1.85, 1.85]) K.seg(G, [x0, Y(t0) + 0.1, z + o], [x1, Y(t1) + 0.1, z + o], 0.3, 0.9, MAT.wood);
    }
    for (const t of [0.3, 0.7]) K.prop('planter', xa + (xb - xa) * t, Y(t), z - 1.2);
    const m = (xa + xb) / 2; benchAt(m, Y(0.5), z + 1.25, 0, -1, 1);
    use('stand', [seat(m + 1.4, Y(0.5), z - 0.3, -PI / 2 - 0.3), seat(m + 0.3, Y(0.5), z - 0.65, PI / 2 + 0.3)], { id: 'canal-lowbridge-chat', talk: 1.1 }, 2, true);
    railFoot([0.1, 0.5, 0.9].map(t => [xa + (xb - xa) * t, Y(t) + 0.3, z - 1.65]));
    K.pool(m, Y(0.5), z, 3.2, KL.k3000, 0.4);
    way([A(18, 2.6), ...[0, 1, 3, 5, 7, 9, 11, 12].map(k => [xa + (xb - xa) * k / 12, Y(k / 12), z - 0.4])], 'bridge');
  }

  // ================= 東岸：遊歩道（d 2.6）とベンチ（運河を向く）
  way(zs(-98, -26, 4).map(z => E(z, 2.6)));
  for (const z of [-80, -72, -56, -48, -34]) { const [x, , zz] = E(z, 5.4); benchAt(x, Q, zz, -1, 0, z === -34 ? 2 : 0); }   // ベンチは遊歩道の歩く線（d 2.6）と街灯の線（d 4.3）の外

  // ================= 東岸の庭：図書館から管制棟の西端・駅の南まで（芝・曲がる小道・木・キオスク 2・読書の芝生・水辺の休憩所）
  {
    const poly = [[bankE(-76) + 5, -76], [bankE(-66) + 5, -66], [bankE(-56) + 5, -56], [bankE(-46) + 5, -46], [bankE(-38) + 5, -38], [bankE(-31) + 5, -31],
      [-71, -29.5], [-66, -31.5], [-63, -40], [-62.6, -48], [-62.2, -56], [-61.8, -63], [-64, -70], [-68, -75.5], [-75, -77]];
    K.flat(G, poly, [], Q + 0.03, MAT.lawn);
    const path = [[-80, -76], [-81.5, -66], [-78, -58], [-73, -50], [-74, -42], [-72, -34], [-74, -29]];
    for (let i = 1; i < path.length; i++) K.beam(G, ...path[i - 1], ...path[i], Q + 0.03, Q + 0.07, 2.4, MAT.paving);
    for (let i = 1; i < path.length; i++) { const [x, z] = path[i]; if (i % 2) bollard(x + 1.6, Q, z, 0.25 + i * 0.05); }
    for (const [x, z, s, k] of [[-86, -70, 0.8, 'round'], [-68, -72, 0.9, 'tall'], [-66, -60, 0.85, 'round'], [-70, -54, 0.7, 'blossom'], [-76, -47, 0.8, 'tall'] /* 旧 [-66, -44] は本館の A 案で研究所前駅のホームの内側の縁（半径 86 m）に当たるため西へ移した */, [-80, -42, 0.75, 'round'], [-68, -36, 0.7, 'blossom'], [-76, -64, 0.6, 'blossom']]) K.tree(x, Q, z, s, k);
    for (const [x, z] of [[-68, -72], [-76, -47]]) K.uplight(x, Q, z, 0.8, 4.5, ZONE_LIGHT.tree, 0.22);
    // 寄り道の小道：遊歩道から庭の曲がる小道へ入り、駅の西の階段の下へ抜ける
    way(path); way([E(-76, 2.6), path[0]]); way([E(-66, 2.6), path[1]]); way([E(-42, 2.6), [-79, -44.5], path[4]]);
    way([path[6], [-70.5, -31], [-67.73, -29.55]]);   // 駅の西の階段（統括が作る）の下の端から 1.2 m 先。階段の道は統括が登録する
    // 待ち合わせ：駅の西の階段の下
    use('meet', ring(-65.9, Q, -31.4, 3, 0.6), { id: 'canal-meet-station', talk: 1.0 }, 2, true);
    if (night) K.pool(-68, Q, -30, 3.4, KL.k3500, 0.38);
    // 一人の場所：読書の芝生（木の下の低い腰掛け 2、離して置く）
    for (const [x, z, fx, fz, id] of [[-70.8, -55.2, -1, 0.4, 'canal-solo-reading'], [-68.6, -52.6, -0.4, -1, 'canal-solo-reading-2']]) {
      if (K.near(x, z, 4)) K.cyl(G, x, z, 0.25, 0.25, Q, Q + 0.45, 6, MAT.wood);
      use('solo', [seat(x, Q, z, faceRy(fx, fz), 'sit')], { id, gaze: [x + fx * 6, Q + 1, z + fz * 6], hold: 'book' }, 1);
    }
    // 水辺の休憩所：日陰の木（大きめ）と、木を背にして運河を向くベンチ 2・石の長いベンチ 1
    {
      const [tx, , tz] = E(-52, 8.6); K.tree(tx, Q, tz, 1.1, 'round'); K.uplight(tx, Q, tz, 1.0, 5, ZONE_LIGHT.tree, 0.15);
      for (const dz of [-1.9, 1.9]) { const [x, , z] = E(-52 + dz, 6.2); benchAt(x, Q, z, -1, 0, dz < 0 ? 2 : 0, { hold: 'bottle' }); }
      const [sx, , sz] = E(-52, 10.6), f = F(sx, Q, sz, -PI / 2);
      f.box(G, 0, 0, 3.2, 0.5, 0, 0.45, MAT.stone);
      use('bench', [-1.2, -0.4, 0.4, 1.2].map(lx => f.seat(lx, 0.05, 0, 1, 'sit')), { id: 'canal-rest-bench', gaze: [tx - 10, Q + 1, tz], talk: 0.8 }, 0);
      way([E(-52, 2.6), E(-52, 5), [sx, Q, sz + 2.4], [-73, Q, -50]]);
      if (night) K.pool(tx, Q, tz, 4.2, ZONE_LIGHT.footlight, 0.22);
    }
    // キオスク：白い円筒の売店、日よけの輪、パラソルの席。客は売り口の前に立つ
    const kiosk = (x, z, awn, id, n, pz) => {
      K.cyl(G, x, z, 1.7, 1.7, Q, Q + 2.6, 14, MAT.white); K.cyl(G, x, z, 1.8, 1.8, Q + 0.95, Q + 1.1, 14, MAT.wood);
      K.cyl(G, x, z, 2.8, 2.5, Q + 2.6, Q + 3.0, 16, AWNING[awn]); K.cyl(GW, x, z, 1.72, 1.72, Q + 1.2, Q + 2.4, 14, MAT.glassWarm);
      for (const [dx, dz] of pz) K.prop('parasol', x + dx, Q, z + dz, 0.3, { color: AWNING[(awn + 2) % 6] });
      if (night) { K.cyl(L, x, z, 1.6, 1.6, Q + 1.25, Q + 2.35, 14, ZONE_LIGHT.cafe); K.pool(x, Q, z, 5.5 + n, ZONE_LIGHT.cafe, 0.42 + n * 0.06); }
      use('shop', [seat(x - 2.3, Q, z - 0.3, PI / 2), seat(x - 2.6, Q, z + 0.8, PI / 2 - 0.5)], { id, gaze: [x, Q + 1.2, z], talk: 1.0 }, n);
      way([[x - 2.4, Q, z], path.reduce((a, b) => Math.hypot(b[0] - x, b[1] - z) < Math.hypot(a[0] - x, a[1] - z) ? b : a)]);
    };
    kiosk(-74.5, -61.5, 1, 'canal-kiosk-north', 1, [[3.4, 2.6], [-0.5, 4.2]]);
    kiosk(-67.8, -40, 4, 'canal-kiosk-south', 2, [[3.8, 1.5], [-3.6, -3.0]]);
    person(-75.72, Q, -57.08, { pose: 'sit', ry: 0.3 + PI / 2 });   // 北のキオスクのパラソルの席
  }

  // ================= 学術図書館（東岸の北端）：上ほど広がる白い床の板とガラスの帯の段の塔。屋上は庭
  {
    const cx = -76, cz = -90, n = 5, fh = 4.2, rot = 0.4, ell = (i, d = 0) => S.ellipse(cx, cz, 8 + i * 1.3 + d, 6.4 + i * 1.05 + d, 16, rot);
    for (let i = 0; i <= n; i++) {
      const y = Q + i * fh;
      K.slab(R, ell(i), [], y, y + 0.6, MAT.white);
      if (i < n) {
        K.slab(GC, ell(i, -0.6), [], y + 0.6, y + fh, MAT.glassPale);
        if (i !== 2 && night) K.slab(L, ell(i, -1.6), [], y + 0.9, y + fh - 0.3, ZONE_LIGHT.culture);
      }
    }
    K.cyl(G, cx, cz, 2.6, 2.6, Q, Q + n * fh + 0.6, 12, MAT.whiteWarm);   // 中の階段の芯
    K.slab(G, ell(n, -1.0), [], Q + n * fh + 0.6, Q + n * fh + 0.8, MAT.lawn2);
    const yr = Q + n * fh + 0.8;
    for (const [dx, dz, k] of [[-5, -2, 'round'], [4, 3, 'blossom'], [6, -4, 'round']]) K.tree(cx + dx, yr, cz + dz, 0.45, k);
    K.prop('parasol', cx - 2, yr, cz + 5, 0, { color: AWNING[2] }); person(cx - 1.25, yr, cz + 5, { pose: 'sit', ry: -PI / 2 });
    person(cx + 1.5, yr, cz - 5.5, { ry: 0.4 });   // 屋上は眺めのみ（中の階段の道は図書館の中を作るときに足す）
    // 入口（ガラスの橋の側、西）：白い庇・扉・足元の光
    K.box(G, cx - 9, cz - 1, 3.2, 4.4, Q + 2.8, Q + 3.1, 0, MAT.white); K.box(G, cx - 7.9, cz - 1, 0.15, 2.2, Q, Q + 2.3, 0, MAT.woodDark);
    K.pool(cx - 9.5, Q, cz - 1, 3.6, KL.k3500, 0.5);
    for (let k = 0; k < 6; k += 2) { const a = k / 6 * PI * 2 + 0.3; K.pool(cx + Math.cos(a) * 9, Q, cz + Math.sin(a) * 7.4, 1.8 + k * 0.4, KL.k3500, 0.25 + k * 0.04); }
    // 図書館の前の舗装と、本を抱えて出入りする人
    K.flat(G, S.ellipse(cx - 6, cz + 2, 7, 11, 18, rot), [], Q + 0.02, MAT.paving);
    use('stand', [seat(cx - 10.5, Q, cz - 2, PI / 2 + 0.5), seat(cx - 10.5, Q, cz - 0.9, PI / 2 + 2.2)], { id: 'canal-library-door-chat', talk: 1.1, hold: 'book' }, 2, true);
    way([E(-91, 2.6), [cx - 9.6, Q, cz - 1]]);   // 入口の庇の下まで
  }

  // ================= 裏の通り：低い街灯
  for (let z = -92; z <= -10; z += 11 + rnd() * 6) { const p = at(z, 32.2); lowLamp(p.x, p.z); }

  // ================= 西の公園（裏の通りの外から敷地の西の縁まで）
  // 縁の並木道（縁から 3 m）と散歩道（寄り道の小道）
  for (let z = -96; z <= 14; z += 8) { const x = westX(z) + 2.5; K.tree(x, Q, z, 0.8, 'tall'); }
  { const pts = []; for (let z = -98; z <= 16; z += 6) pts.push([westX(z) + 6, z]); for (let i = 1; i < pts.length; i++) K.beam(G, ...pts[i - 1], ...pts[i], Q + 0.03, Q + 0.06, 2.2, MAT.paving);
    for (let i = 2; i < pts.length; i += 3) bollard(pts[i][0] + 1.5, Q, pts[i][1], 0.2 + (i % 4) * 0.08);
    way(pts); way([pts[pts.length - 1], southSt[southSt.length - 1]]); }
  // 市民菜園：畝 12 と道具小屋、作業する研究員 2
  {
    const x0 = westX(-80) + 11;
    for (let r = 0; r < 6; r++) for (let c = 0; c < 2; c++) {
      const x = x0 + c * 3.4, z = -92 + r * 4.4;
      K.box(G, x, z, 2.2, 3.4, Q, Q + 0.3, 0, MAT.soil); K.box(G, x, z, 1.8, 2.9, Q + 0.3, Q + 0.6, 0, LEAF[(r + c) % LEAF.length]);
    }
    K.box(G, x0 + 8, -88, 3, 2.6, Q, Q + 2.4, 0, MAT.wood);
    G.add(prism(3.4, 3.0, 1.2), MAT.roofClay, M(x0 + 8, Q + 2.4, -88));
    use('work', [seat(x0 + 1.7, Q, -85.4, PI / 2), seat(x0 + 1.7, Q, -81, -PI / 2 + 0.5)], { id: 'canal-garden-work', talk: 1.4 }, 2, true);
    way([[x0 + 1.7, Q, -98], [x0 + 1.7, Q, -67.6], [westX(-67.6) + 6, Q, -67.6]]);
  }
  // 温室（植物の研究と花屋の苗）
  {
    const x = westX(-52) + 12, z = -52;
    K.box(G, x, z, 6.4, 10.4, Q, Q + 0.6, 0, MAT.white); K.box(GW, x, z, 6, 10, Q + 0.6, Q + 2.8, 0, MAT.glassWarm);
    G.add(prism(6.4, 10.2, 2.2).rotateY(PI / 2), MAT.white, M(x, Q + 2.8, z)); K.box(G, x, z, 5, 9, Q + 0.6, Q + 1.4, 0, LEAF[0]);
    if (night) K.box(L, x, z, 5.6, 9.6, Q + 1.5, Q + 2.6, 0, ZONE_LIGHT.housing);
    use('work', [seat(x + 4, Q, z + 2, -PI / 2)], { id: 'canal-greenhouse' }, 1);
    way([[x + 4.2, Q, z + 2.3], [x + 4.2, Q, z + 9.1], [westX(-43) + 6, Q, -43]]);
  }
  // 果樹の芝生（南西）：花木の列、ピクニックのパラソルと研究員
  for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const x = -156 + i * 8 + (j % 2) * 3, z = -6 + j * 7; if (distBank(x, z) > 33) K.tree(x, Q, z, 0.65, 'blossom'); }
  { K.prop('parasol', -128, Q, 4, 0, { color: AWNING[0] }); person(-128.75, Q, 4, { pose: 'sit', ry: PI / 2 }); person(-127.25, Q, 4, { pose: 'sit', ry: -PI / 2, talk: true }); K.pool(-128, Q, 4, 2.4, ZONE_LIGHT.cafe, 0.35); way([[-128, Q, 5.5], [-128, Q, 16.8], [-136, Q, 16.5]]); way([[-128, Q, 16.8], [-112, Q, 17.5]]); }
  // 芝生の木：裏の通りの外の空いた所に、間隔 9 m 以上で散らす。最初の 3 本の木陰にベンチ、4 本目の木陰は一人の場所
  {
    const used = [], skip = (x, z) => used.some(([a, b]) => Math.hypot(x - a, z - b) < 9);
    for (let k = 0; k < 400 && used.length < 24; k++) {
      const x = -164 + rnd() * 70, z = -100 + rnd() * 118;
      if (!S.inside(S.SITE, x - 3, z) || distBank(x, z) < 35 || z > 13 || x < westX(z) + 8) continue;
      if ((z < -68 && x < westX(z) + 26) || (Math.abs(z + 52) < 8 && x < westX(z) + 18) || (z > -10 && x < -120)) continue;   // 菜園・温室・果樹の芝生
      if (skip(x, z) || nearLink(x, z)) continue;
      used.push([x, z]); K.tree(x, Q, z, 0.7 + rnd() * 0.4, rnd() < 0.7 ? 'round' : 'tall');
    }
    for (const [x, z] of used.slice(0, 3)) benchAt(x + 2.2, Q, z + 1, 1, 0, 0);
    { const [x, z] = used[3]; if (K.near(x, z, 4)) K.cyl(G, x + 1.6, z + 1.2, 0.25, 0.25, Q, Q + 0.45, 6, MAT.wood);
      use('solo', [seat(x + 1.6, Q, z + 1.2, faceRy(1, 0.3), 'sit')], { id: 'canal-solo-park', gaze: [x + 8, Q + 1, z + 3], hold: 'book' }, 1); }
  }
  // 北の端（水際の z -100 より北）：木と花壇
  { const p = at(-98, 12); K.tree(p.x, Q, p.z, 0.8, 'round'); const q = at(-97, 22); K.tree(q.x, Q, q.z, 0.7, 'blossom'); }

  if (typeof window !== 'undefined') window.__canalShops = { shops: shops.length, people: K.people.length, spots: K.spots.filter(s => s.zone === K.zone).length, paths: K.paths.filter(s => s.zone === K.zone).length };
}
