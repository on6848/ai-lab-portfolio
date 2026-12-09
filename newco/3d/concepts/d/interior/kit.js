// D 案の内部の 3D プレビューの部品（間取りの担当）：頂点色で 1 つにまとめる形の束、家具、研究員の人形
// 人形の寸法は floors.json の body（lab/core/characters.js の拡大の式から実測した値）に合わせ、形は characters.js の造形を簡略化した
import * as THREE from 'three';
import { paintFurniture, tuvOf, planarUV, patch } from './textures.js';   // 材質のテクスチャ（表は ../materials.json）
import { AD } from '../palette.js';   // 新しく足す造形（水・駅・吊り布・会議ブース）の色は AD だけを使う（design/ART-DIRECTION.md）

// ---- 形の束：箱・円柱・多角形の床を、頂点色つきの 1 つの形にまとめる（描画 1 回）
export class Mesh {
  constructor() { this.p = []; this.n = []; this.c = []; this.u = []; this.k = []; this.mat = 0; }   // u：材質の UV（m）、k：頂点ごとの材質の番号、mat：これから足す形の材質の番号（0＝模様なし）
  addGeo(g, color, m, dims) {   // dims：箱の寸法 [w, h, d]（箱の各面の UV を面の向きに合わせる。長い辺を u にする）
    const q = g.index ? g.toNonIndexed() : g; if (m) q.applyMatrix4(m); q.computeVertexNormals();
    const P = q.attributes.position.array, N = q.attributes.normal.array, col = new THREE.Color(color);
    for (let i = 0; i < P.length; i++) { this.p.push(P[i]); this.n.push(N[i]); }
    for (let i = 0; i < P.length / 3; i++) this.c.push(col.r, col.g, col.b);
    { const U = dims && q.attributes.uv?.array, off = dims ? m.elements[12] * 0.37 + m.elements[14] * 0.71 : 0; this.pr?.push(this.k.length);   // 材質の UV と番号。off：箱ごとに模様の位置をずらす
      for (let i = 0; i < P.length / 3; i++) { if (U) { const f = (i / 6 | 0) >> 1, du = f === 0 ? dims[2] : dims[0], dv = f === 1 ? dims[2] : dims[1], a = U[i * 2] * du, b = U[i * 2 + 1] * dv; if (dv > du) this.u.push(b + off, a); else this.u.push(a + off, b); }
        else this.u.push(...planarUV(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], N[i * 3], N[i * 3 + 1], N[i * 3 + 2])); this.k.push(this.mat); } }
    g.dispose(); if (q !== g) q.dispose();
  }
  box(x, y, z, w, h, d, ry, color) {   // y は底面
    if (w <= 0 || h <= 0 || d <= 0) return;
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y + h / 2, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry || 0), new THREE.Vector3(w, h, d));
    this.addGeo(new THREE.BoxGeometry(1, 1, 1), color, m, [w, h, d]);
  }
  cyl(x, y, z, r0, r1, h, n, color, sx = 1, sz = 1) { const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y + h / 2, z), new THREE.Quaternion(), new THREE.Vector3(sx, 1, sz)); this.addGeo(new THREE.CylinderGeometry(r1, r0, h, n), color, m); }
  ball(x, y, z, r, color, sy = 1) { const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(1, sy, 1)); this.addGeo(new THREE.SphereGeometry(r, 8, 5), color, m); }
  // 多角形の板（[x,z] の点列、穴あり）。上面の高さ y・厚さ t
  slab(poly, holes, y, t, color) {
    const sh = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)));
    for (const h of holes || []) sh.holes.push(new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x, -z))));
    const g = t > 0.001 ? new THREE.ExtrudeGeometry(sh, { depth: t, bevelEnabled: false }) : new THREE.ShapeGeometry(sh);
    g.rotateX(-Math.PI / 2); g.translate(0, y - (t > 0.001 ? t : 0), 0);
    this.addGeo(g, color);
  }
  // 点列の各辺に沿う壁（高さ h・厚さ t）。skip(a, b) が真の辺は作らない。gaps：扉の位置 [{x,z,w}]
  walls(poly, y, h, t, color, gaps = [], closed = true) {
    const n = poly.length;
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const a = poly[i], b = poly[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) continue;
      const ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L; let segs = [[0, L]];
      for (const g of gaps) { const s = (g.x - a[0]) * ux + (g.z - a[1]) * uz, off = Math.abs((g.x - a[0]) * uz - (g.z - a[1]) * ux); if (off > 0.5 || s < -g.w / 2 || s > L + g.w / 2) continue; segs = segs.flatMap(([s0, s1]) => [[s0, Math.min(s1, s - g.w / 2)], [Math.max(s0, s + g.w / 2), s1]]).filter(([s0, s1]) => s1 - s0 > 0.05); }
      for (const [s0, s1] of segs) { const mx = a[0] + ux * (s0 + s1) / 2, mz = a[1] + uz * (s0 + s1) / 2; this.box(mx, y, mz, s1 - s0, h, t, -Math.atan2(uz, ux), color); }
    }
  }
  build(mat) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.userData.keep = this.keep || [];   // キャラクターの頂点の範囲（doll が記録する）
    { const t = mat?.isMeshLambertMaterial && tuvOf(this.u, this.k, this.p.length / 3, this.keep); if (t) { g.setAttribute('tuv', t); patch(mat); } }   // 材質の明暗の模様（キャラクターの範囲は付けない）
    return new THREE.Mesh(g, mat);
  }
}

// ---- 階段（M65、代表の指摘 2026-12-08「階段が階段に見えない」）。寸法の根拠は建築基準法施行令 23 条・24 条・25 条
// 段数：蹴上げ 0.15 m（floors.json の units.stair_riser）を目標に、令 23 条 1 項の表 (3)（直上階の居室の床面積の合計が 200 m² を超える地上階）の
//   蹴上げ 0.20 m 以下・踏面 0.24 m 以上を守る最も多い段数にする。直階段で踏面が 0.24 m を下回るときは折り返し階段（2 本の段と中間の踊り場）にする。
// 踊り場：令 24 条は高さ 4 m を超える階段に 4 m 以内ごとの踊り場を求める。階高 4 m の直階段は不要。折り返し階段は中間（高さ h/2）に置く
// 手すり：令 25 条 1 項は手すりを、2 項は手すりの無い側に側壁を求める。ここでは両側に手すりを描く（高さ 0.85 m は国土交通省「高齢者、障害者等の円滑な移動等に配慮した建築設計標準」の 0.75〜0.85 m の上端。置き値）
// 色：踏面＝白、蹴上げと側面＝シルバー（俯瞰で段の縁が明暗の差で分かる）、段鼻の線と手すり＝アクセントの青の細い線（幅 6 cm・5 cm）。AD の値のまま描き、ad-remap の置き換えから外す（M.keep）
export const STAIR = { riser: 0.15, riserMax: 0.20, treadMin: 0.24, railH: 0.85, cap: 0.03 };
// (cx,cz)：中心、(ux,uz)：上る向きの単位ベクトル、L：長さ、W：幅、y0：下の床、h：高さ、land：下の端の床の踊り場の長さ（階段室）。戻り値：{ fold, n, R, T, Wf }
export function stairGeo(M, cx, cz, ux, uz, L, W, y0, h, { land = 0, tread = AD.base.white, fold = false } = {}) {
  const v0 = M.p.length / 3, ry = -Math.atan2(uz, ux), px = -uz, pz = ux, S = STAIR, side = AD.base.silver;
  const P = (u, v) => [cx + ux * u + px * v, cz + uz * u + pz * v];
  const step = (u, v, top, a, b, dir = 0) => { const [x, z] = P(u, v); M.box(x, y0, z, a, top - S.cap - y0, b, ry, side); M.box(x, top - S.cap, z, a + 0.02, S.cap, b, ry, tread);   // 床から段の上面までの塊（蹴上げと側面）＋踏面の板
    if (dir) { const [nx, nz] = P(u - dir * (a / 2 - 0.03), v); M.box(nx, top, nz, 0.06, 0.004, b - 0.1, ry, AD.accent.blue); } };   // 段鼻の線（どの向きから見ても段の縁が分かる。設計標準の「段鼻を周囲と明度差のある色にする」）
  const bar = (a, b) => { const A = new THREE.Vector3(...a), dir = new THREE.Vector3(...b).sub(A), len = dir.length(); if (len < 0.05) return;
    M.addGeo(new THREE.BoxGeometry(1, 1, 1), AD.accent.blue, new THREE.Matrix4().compose(A.addScaledVector(dir, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), dir.normalize()), new THREE.Vector3(len, 0.05, 0.05))); };
  const rail = (u0, ya, u1, yb, v) => { const [ax, az] = P(u0, v), [bx, bz] = P(u1, v); bar([ax, ya + S.railH, az], [bx, yb + S.railH, bz]); bar([ax, ya, az], [ax, ya + S.railH, az]); bar([bx, yb, bz], [bx, yb + S.railH, bz]); };   // 笠木と両端の支柱
  const u0 = -L / 2 + land, need = (Math.ceil(h / 2 / S.riserMax) - 1) * S.treadMin; let n = Math.min(Math.ceil(h / S.riser), Math.floor((L - land) / S.treadMin + 1e-6) + 1), out;
  if (!fold && h / n <= S.riserMax + 1e-6) {   // 直階段：n 段の蹴上げ、n-1 枚の踏面
    const R = h / n, T = (L - land) / (n - 1), e = W / 2 - 0.05;
    for (let i = 0; i < n - 1; i++) step(u0 + (i + 0.5) * T, 0, y0 + (i + 1) * R, T, W, 1);
    for (const v of [-e, e]) rail(u0, y0 + R, L / 2, y0 + h, v);
    out = { fold: false, n, R, T, Wf: W };
  } else {   // 折り返し階段：2 本の段（幅 Wf）を並べ、奥に中間の踊り場（奥行き＝段の幅）。段の幅は 23 条の表 (3) の 1.2 m 以上で、段の長さ need を残せる幅
    const Wf = Math.min(W / 2, Math.max(1.2, L - land - need)), Ld = Wf, run = L - land - Ld; n = Math.max(2, Math.min(Math.ceil(h / 2 / S.riser), Math.floor(run / S.treadMin + 1e-6) + 1));
    const R = h / 2 / n, T = run / (n - 1), e = Wf - 0.05;
    for (let i = 0; i < n - 1; i++) { step(u0 + (i + 0.5) * T, -Wf / 2, y0 + (i + 1) * R, T, Wf, 1); step(u0 + run - (i + 0.5) * T, Wf / 2, y0 + h / 2 + (i + 1) * R, T, Wf, -1); }
    step(L / 2 - Ld / 2, 0, y0 + h / 2, Ld, 2 * Wf);   // 中間の踊り場
    rail(u0, y0 + R, u0 + run, y0 + h / 2, -e); rail(u0 + run, y0 + h / 2 + R, u0, y0 + h, e); rail(u0, y0 + R, u0 + run, y0 + h / 2, 0);   // 外側の 2 本と、2 本の段の間の 1 本
    out = { fold: true, n: 2 * n, R, T, Wf };
  }
  (M.keep ??= []).push([v0, M.p.length / 3]);
  return out;
}
// 階段室（floors.json の vertical の fire・stair と、stairType を持つコア）の 1 階分の折り返し階段。v.poly を囲む最小の長方形に入れる。
// コアはエレベーター（v.at の周り）から 3.2 m 離した奥の 7.5 m に置く。床の踊り場（1.2 m）は乗り場の空間（v.land）か v.at に近い端。h：次の階までの高さ（最上階は 0：段を描かない）
export function stairwell(M, v, y, h, f) {
  const p = v.poly; if (!h || !p || p.length < 3) return null;
  let best = null;
  for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.3) continue;
    const ex = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], ez = [-ex[1], ex[0]], S = p.map(q => q[0] * ex[0] + q[1] * ex[1]), T = p.map(q => q[0] * ez[0] + q[1] * ez[1]);
    const r = { ex, ez, s0: Math.min(...S), s1: Math.max(...S), t0: Math.min(...T), t1: Math.max(...T) }; r.A = (r.s1 - r.s0) * (r.t1 - r.t0);
    if (r.t1 - r.t0 > r.s1 - r.s0) Object.assign(r, { ex: ez, ez: ex, s0: r.t0, s1: r.t1, t0: r.s0, t1: r.s1 });   // 長い辺を ex にそろえる
    if (!best || r.A < best.A) best = r; }
  if (!best) return null;
  const { ex, ez } = best, pr = q => q[0] * ex[0] + q[1] * ex[1], W = best.t1 - best.t0 - 0.3;
  let s0 = best.s0, s1 = best.s1;
  const sp = f && [...f.rooms, ...f.corridors].find(r => r.id === v.land)?.poly, ref = sp ? sp.reduce((a, q) => [a[0] + q[0] / sp.length, a[1] + q[1] / sp.length], [0, 0]) : v.at;
  let fromLow = pr(ref) - s0 < s1 - pr(ref);   // 床の踊り場を s0 の端に置くか
  if (v.kind === 'core') { const a = pr(v.at); fromLow = a - s0 > s1 - a ? false : true; if (fromLow) s0 = Math.max(s0, a + 3.2); else s1 = Math.min(s1, a - 3.2); if (s1 - s0 > 7.5) { if (fromLow) s0 = s1 - 7.5; else s1 = s0 + 7.5; } }
  const cap = 1.2 + Math.min(W / 2, 1.8) + 13 * 0.30 + 0.3; if (s1 - s0 > cap) { if (fromLow) s0 = s1 - cap; else s1 = s0 + cap; }   // 長い階段室は、床の踊り場 1.2 m・中間の踊り場・踏面 0.30 m × 13 の長さだけ奥に置く
  const L = s1 - s0 - 0.3; if (W < 2.4 || L < 3) return null;
  const sm = (s0 + s1) / 2, tm = (best.t0 + best.t1) / 2, cx = ex[0] * sm + ez[0] * tm, cz = ex[1] * sm + ez[1] * tm, d = fromLow ? 1 : -1;
  return stairGeo(M, cx, cz, ex[0] * d, ex[1] * d, L, W, y, h, { fold: true, land: Math.min(1.2, Math.max(0, L - 1.2 - (Math.ceil(h / 2 / STAIR.riserMax) - 1) * STAIR.treadMin)) });   // 床の踊り場は、段が 23 条の寸法で収まる残りの長さだけ（足りなければ 0：廊下を踊り場にする）
}

// ---- 家具：floors.json の item（t・x・z・w・d・h・ry・y0・c）を形にする
// 家具の既定の色（Good Job! の配色：白い本体＋はっきりした差し色。中間色を減らし、木・金属・機械を色で分ける）
const DEF = { desk: '#fbf7ef', table: '#cfa577', round: '#cfa577', chair: '#4a86c8', sofa: '#4a86c8', booth: '#f7f6f2', board: '#fbfbfb', screen: '#1e2733', shelf: '#f7f6f2', plant: '#4fb859', tree: '#3fa84e', counter: '#fbf7ef', coffee: '#5a3a2a', rack: '#5f6b7a', bed: '#f7f6f2', lab: '#eef0f2', robot: '#dfe8f0', game: '#f2c35b', art: '#eef0f2', plinth: '#fbf7ef', partition: '#f7f6f2', stage: '#cfa577', step: '#cfa577', ramp: '#f4f1ea', pool: '#5fb7d4', green: '#3fa84e', dock: '#3fb3a6', bench: '#cfa577', stairs: '#f7f6f2' };
// カフェの共通色（スターバックスを参考）：濃い木・黒い金属・緑の差し色
const WD = '#5a3a2a', K = '#2b2f36', GREEN = '#1e7a55', Q4 = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
// 商品の 3D の目録（tools/gen_product_3d.mjs が作る lab/product-3d.json。Codex 2026-12-08「各商品の 3D データを作成」）。購買・無人購買の棚に、分類ごとの商品を形と色で並べる。
// 読めないとき（node の検査など）は空で、棚は空のまま描く。季節限定は今の季節（購買）の分だけ並べる
const PROD = await (async () => { try { const r = await fetch(new URL('../../../product-3d.json', import.meta.url)); return r.ok ? Object.values((await r.json()).products || {}) : []; } catch { return []; } })();
const SEASON = ['冬', '冬', '春', '春', '春', '夏', '夏', '夏', '秋', '秋', '秋', '冬'][new Date().getMonth()];
const SHELF_GOODS = { 'commons-shop-snack': ['お菓子', `季節限定（購買・${SEASON}）`], 'commons-shop-fridge': ['飲料'], 'commons-shop-stationery': ['文房具'], 'commons-shop-lab': ['研究用品'], 'commons-24h-fridge': ['食品', '飲料'] };
// 形ごとの実寸（棚の奥行きの向き・高さ・棚の幅の向き、m）。目録の size は全商品で同じ値（28×34 cm）のため使わない
const GOODS_SIZE = { bag: [0.06, 0.17, 0.13], bottle: [0.07, 0.21, 0.07], box: [0.08, 0.12, 0.1], tool: [0.04, 0.12, 0.1], pouch: [0.04, 0.13, 0.09], tray: [0.15, 0.06, 0.12], bowl: [0.11, 0.09, 0.11], cup: [0.08, 0.1, 0.08] };
// 家具を描き、部位ごとに材質の番号を付ける（表は ../materials.json の furniture。部位＝形を足した順）
// M67：便器（台・鉢・便座・背のタンク）。v0：鉢の中心の v、s：正面の向き（+1＝+v）
const wcBowl = (B, C, y0, v0, s) => { B(0, v0 - s * 0.27, y0 + 0.38, 0.38, 0.42, 0.16, AD.base.white); B(0, v0, y0, 0.24, 0.36, 0.38, AD.base.white);
  C(0, v0 + s * 0.04, y0 + 0.3, 0.19, 0.16, 0.1, 12, AD.base.white); C(0, v0 + s * 0.04, y0 + 0.4, 0.2, 0.2, 0.03, 12, AD.base.lightGrey); };
export function furniture(M, it, y, opt) { const pr = M.pr; M.pr = []; try { return furnDraw(M, it, y, opt); } finally { paintFurniture(M.k, M.pr, M.k.length, it); M.pr = pr; } }
function furnDraw(M, it, y, opt = {}) {
  const c = it.c || DEF[it.t] || '#dddddd', y0 = y + (it.y0 || 0), { x, z, w, d, h, ry } = it;
  // 向きつきの部品：u＝幅の方向、v＝奥行きの方向（+v が正面）。B＝箱、C＝円柱。flip＝幅と奥行きを入れ替えて長い辺を幅にそろえる
  const sn = Math.sin(ry || 0), co = Math.cos(ry || 0), P = (u, v) => [x + co * u + sn * v, z - sn * u + co * v];
  const B = (u, v, yy, bw, bh, bd, col, r = 0) => { const [px, pz] = P(u, v); M.box(px, yy, pz, bw, bh, bd, (ry || 0) + r, col); };
  const C = (u, v, yy, r0, r1, hh, n, col) => { const [px, pz] = P(u, v); M.cyl(px, yy, pz, r0, r1, hh, n, col); };
  const flip = () => furniture(M, { ...it, w: d, d: w, ry: (ry || 0) + Math.PI / 2 }, y, opt);
  const pend = (u, v, top, low) => { B(u, v, y0 + low + 0.16, 0.015, top - low - 0.16, 0.015, K); C(u, v, y0 + low, 0.17, 0.05, 0.16, 8, GREEN); C(u, v, y0 + low - 0.03, 0.05, 0.05, 0.04, 6, '#ffd27a'); };   // 吊り下げの照明：線・緑の笠・電球
  switch (it.t) {
    case 'table': {   // テーブル：厚い天板・濃い木の幕板・黒い金属の脚（長い共有テーブルは脚 2 組と足かけの貫、小さい卓は 1 本脚と円い台）
      if (d > w) return flip();
      B(0, 0, y0 + h - 0.08, w, 0.08, d, c); B(0, 0, y0 + h - 0.13, w - 0.14, 0.05, d - 0.14, WD);
      if (w > 1.9) { for (const u of [-w / 2 + 0.3, w / 2 - 0.3]) { B(u, 0, y0 + 0.05, 0.07, h - 0.18, 0.07, K); B(u, 0, y0, 0.09, 0.05, d * 0.8, K); } B(0, 0, y0 + 0.22, w - 0.6, 0.05, 0.05, K); }
      else if (w <= 0.95) { B(0, 0, y0 + 0.04, 0.07, h - 0.17, 0.07, K); C(0, 0, y0, 0.24, 0.2, 0.04, 8, K); }
      else for (const [u, v] of Q4) B(u * (w / 2 - 0.1), v * (d / 2 - 0.1), y0, 0.05, h - 0.13, 0.05, K);
      break; }
    case 'counter': {   // カウンター：黒い台輪・本体・緑の帯・張り出した濃い木の天板・黄の呼び鈴
      if (d > w && !/register/.test(it.id || '')) return flip();   // 会計機は +v（客側）を正面のまま描く（回すと客側の決済端末が横を向く。tools/check_facing.mjs）
      if (/register/.test(it.id || '')) {   // レジ台と POS レジ（M62。コンビニの対面式レジ）：+v＝客側、-v＝店員側。白と灰を基調にし、会社のロゴや帯の色は使わない
        // 部品は俯瞰で見分けられるよう実物より 1〜2 割大きく描く。並び（u）：スキャナ → POS 本体（店員の画面・客の表示画面）→ レシートと支払い端末、客側の手前に釣銭機。右側は袋詰めの台
        const T = y0 + h, k = Math.min(1, (w - 0.1) / 1.2), pu = w >= 1.5 ? -w / 2 + 0.7 : 0, U = du => pu + du * k, dv = Math.min(1, d / 0.7);
        B(0, 0, y0, w - 0.06, 0.08, d - 0.06, '#9aa3ad');                 // 0 台輪（灰）
        B(0, 0, y0 + 0.08, w, h - 0.12, d * 0.94, c);                      // 1 本体（白）
        B(0, 0, T - 0.04, w + 0.04, 0.04, d + 0.04, '#bfc6ce');            // 2 天板（灰。白い本体と床から見分ける）
        B(0, d * 0.47 + 0.01, y0 + 0.22, w * 0.96, 0.46, 0.02, '#c9ced4');  // 3 客側の前板（灰）
        B(0, -d * 0.47 - 0.01, y0 + 0.3, w * 0.9, 0.04, 0.02, '#9aa3ad');   // 4 店員側の引き出しの線
        // POS 本体と、店員側に傾いたタッチ画面（4 枚の薄板を段にして約 65° の傾きを表す）
        B(U(0), -0.1 * dv, T, 0.44, 0.1, 0.34 * dv, '#e6e9ed');           // 5 本体
        B(U(0), -0.02 * dv, T + 0.1, 0.07, 0.12, 0.07, '#9aa3ad');         // 6 支柱
        for (let i = 0; i < 4; i++) B(U(0), (-0.16 + i * 0.04) * dv, T + 0.14 + i * 0.07, 0.46, 0.07, 0.05, '#1f3a56');   // 7〜10 画面：段にした 4 枚で、上と店員側の面がどちらも画面の色に見える
        B(U(0), -0.015 * dv, T + 0.13, 0.52, 0.31, 0.025, '#eef0f2');   // 11 画面の白い背板（客側から見える）
        // 客用の表示画面：客側（+v）を向く
        for (let i = 0; i < 3; i++) B(U(0), (0.075 - i * 0.03) * dv, T + 0.12 + i * 0.07, 0.34, 0.07, 0.045, '#2f6f8f');   // 12〜14 客用の表示画面（客側へ傾ける）
        // バーコードスキャナ：店員側の平置きの読み取り窓と、台に立てたハンディスキャナ
        B(U(-0.45), -0.08 * dv, T, 0.34, 0.012, 0.3 * dv, '#3b4a5a'); B(U(-0.45), -0.08 * dv, T + 0.012, 0.22, 0.004, 0.04, '#d9483b');   // 15 読み取り窓・16 赤い走査線
        B(U(-0.45), -0.27 * dv, T, 0.1, 0.13, 0.08, '#3a4350'); B(U(-0.45), -0.25 * dv, T + 0.13, 0.11, 0.06, 0.16, '#3a4350');   // 17 ハンディの台・18 ハンディの頭
        // レシートの出口（POS の横、店員と客の間）と、出ている紙
        B(U(0.36), -0.06 * dv, T, 0.2, 0.13, 0.2 * dv, '#f4f6f8'); B(U(0.36), 0.04 * dv, T + 0.13, 0.08, 0.09, 0.006, '#ffffff');   // 19 印字機・20 レシート
        // 客側の支払い端末（カード・電子マネー・QR）：傾いた台と画面、読み取り面
        B(U(0.36), 0.24 * dv, T, 0.18, 0.05, 0.16, '#3a4350'); B(U(0.36), 0.26 * dv, T + 0.05, 0.14, 0.1, 0.03, '#1f3a56'); B(U(0.36), 0.2 * dv, T + 0.05, 0.12, 0.01, 0.08, '#8fb8d8');   // 21 台・22 画面・23 読み取り面
        // 釣銭機：客側の手前。硬貨の投入口と受け皿、紙幣の差込口
        B(U(0), 0.24 * dv, T, 0.4, 0.2, 0.18 * dv, '#c9ced4'); B(U(-0.1), 0.33 * dv + 0.005, T + 0.04, 0.12, 0.04, 0.02, '#2b2f36'); B(U(0.09), 0.33 * dv + 0.005, T + 0.15, 0.16, 0.015, 0.02, '#2b2f36');   // 24 本体・25 硬貨・26 紙幣
        if (w >= 1.5) { B(w / 2 - 0.42, 0, T, 0.6, 0.01, d * 0.7, '#eef0f2'); B(w / 2 - 0.2, -d * 0.3, T, 0.26, 0.16, 0.18, '#e6e9ed'); }   // 27 袋詰めの台の敷き板・28 レジ袋の箱（店員側）
        break; }
      B(0, 0, y0, w - 0.08, 0.1, d * 0.72, K); B(0, 0, y0 + 0.1, w, h - 0.18, d * 0.9, c); B(0, 0, y0 + h - 0.22, w + 0.02, 0.06, d * 0.9 + 0.02, GREEN);
      B(0, 0, y0 + h - 0.08, w + 0.06, 0.08, d + 0.06, WD); C(w / 2 - 0.2, 0, y0 + h, 0.05, 0.03, 0.04, 6, '#e8b84a');
      if (it.id === 'commons-bakery') { // 焼き菓子を見せるガラスのショーケース
        B(0, 0, y0 + h + 0.22, w * 0.86, 0.42, d * 0.72, '#dfe8f0');
        B(0, -d * 0.37, y0 + h + 0.08, w * 0.72, 0.12, 0.04, '#e8b45a');
        for (const u of [-0.2, 0, 0.2]) B(u, -d * 0.38, y0 + h + 0.2, 0.1, 0.06, 0.05, '#c97b4b');
      }
      break; }
    case 'coffee': {   // コーヒースタンド：濃い木の台・明るい木の天板・緑の帯。上にエスプレッソマシン・豆の袋・カップ・黒板のメニュー、頭上に吊り下げの照明
      if (d > w) return flip();
      const T = y0 + h, mu = -w / 2 + 0.42, ru = w / 2 - 0.2;
      B(0, 0, y0, w - 0.1, 0.1, d * 0.7, K); B(0, 0, y0 + 0.1, w, h - 0.18, d * 0.88, c); B(0, 0, T - 0.08, w + 0.06, 0.08, d + 0.06, '#c98f52');
      B(0, d * 0.44, T - 0.34, w * 0.94, 0.16, 0.03, GREEN);
      // エスプレッソマシン：本体・上のカップ置きとカップ・抽出口・取っ手 2 本・受け皿・3 色のボタン・蒸気の管
      B(mu, -0.03, T, 0.5, 0.34, 0.3, '#e9edf1'); B(mu, -0.03, T + 0.34, 0.44, 0.03, 0.24, K); C(mu - 0.1, -0.03, T + 0.37, 0.035, 0.045, 0.07, 6, '#ffffff');
      B(mu, 0.14, T + 0.2, 0.42, 0.1, 0.06, K); for (const u of [-0.1, 0.1]) B(mu + u, 0.2, T + 0.17, 0.03, 0.03, 0.12, K);
      B(mu, 0.16, T, 0.44, 0.03, 0.12, K);
      ['#d9483b', '#e8b84a', '#3fa84e'].forEach((col, i) => B(mu - 0.12 + i * 0.12, 0.14, T + 0.3, 0.06, 0.03, 0.04, col));
      B(mu + 0.28, 0.08, T, 0.02, 0.24, 0.02, '#9aa1aa');
      // 豆の袋 2 つ・カップの山・小さな黒板・ガラスの菓子ケース（幅 2 m 以上）
      B(ru, 0.04, T, 0.14, 0.22, 0.1, GREEN); B(ru - 0.18, 0.04, T, 0.14, 0.2, 0.1, '#8a5a36'); if (w >= 1.4) C(ru - 0.38, 0.06, T, 0.04, 0.05, 0.16, 6, '#ffffff');
      B(ru - 0.1, -d / 2 + 0.08, T, 0.36, 0.3, 0.03, K); B(ru - 0.1, -d / 2 + 0.1, T + 0.2, 0.22, 0.03, 0.01, '#f4efe4');
      if (w >= 2) { B(0.2, 0, T, 0.6, 0.24, d * 0.6, '#dfe8f0'); B(0.2, 0, T + 0.02, 0.5, 0.06, d * 0.4, '#e8b45a'); }
      for (const u of w >= 2 ? [-w / 4, w / 4] : [0]) pend(u, 0, 2.8, 2.05);
      break; }
    case 'desk': case 'lab': {
      // 天板は厚みを出し、脚は 4 本（大きい机は側板）。机には引き出しと取っ手を付ける
      M.box(x, y0 + h - 0.09, z, w, 0.09, d, ry, c);
      const legC = it.t === 'lab' ? '#8e99a6' : '#b9c3cc';
      if (w > 1.9) { for (const u of [-w / 2 + 0.09, w / 2 - 0.09]) M.box(x + Math.cos(ry) * u, y0, z - Math.sin(ry) * u, 0.1, h - 0.09, d * 0.86, ry, legC); }
      else for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) M.box(x + Math.cos(ry) * u * (w / 2 - 0.1) + Math.sin(ry) * v * (d / 2 - 0.1), y0, z - Math.sin(ry) * u * (w / 2 - 0.1) + Math.cos(ry) * v * (d / 2 - 0.1), 0.08, h - 0.09, 0.08, ry, legC);
      if (it.t === 'desk' && w >= 1.1) {   // 引き出し 2 段と取っ手
        const du = w / 2 - 0.26;
        M.box(x + Math.cos(ry) * du, y0 + h - 0.5, z - Math.sin(ry) * du, 0.44, 0.38, d * 0.8, ry, '#eef1f4');
        for (const dy of [0.06, 0.26]) M.box(x + Math.cos(ry) * du + (d / 2 * 0.8 + 0.02) * Math.sin(ry), y0 + h - 0.5 + dy, z - Math.sin(ry) * du + (d / 2 * 0.8 + 0.02) * Math.cos(ry), 0.2, 0.035, 0.03, ry, '#5f6b7a'); }
      if (it.t === 'lab') { M.box(x, y0 + h, z, w * 0.9, 0.05, 0.06, ry, '#8e99a6'); for (const u of [-w * 0.3, w * 0.3]) M.cyl(x + Math.cos(ry) * u, y0 + h + 0.05, z - Math.sin(ry) * u, 0.035, 0.035, 0.1, 6, '#e8b84a'); }
      break; }
    case 'whiteboard': {   // 白い板・脚 2 本・ペンの受け
      M.box(x, y0 + h - w * 0.55, z, w, w * 0.55, 0.05, ry, '#ffffff');
      for (const u of [-w / 2 + 0.1, w / 2 - 0.1]) { const [lx, lz] = [x + Math.cos(ry) * u, z - Math.sin(ry) * u]; M.box(lx, y0, lz, 0.06, h - w * 0.55, 0.06, ry, '#9aa1aa'); }
      M.box(x, y0 + h - w * 0.55, z, w * 0.8, 0.04, 0.1, ry, '#c3cad2'); break; }
    case 'booth': {   // 集中ブース：3 方の壁と張り出した屋根・青い吸音の板・座面と橙のクッション・小さな机・緑の表示灯（正面が開く）
      if (it.webmeet) {   // オンライン会議の個室ブース（代表の指示 2026-12-07）：防音の壁 3 面・正面は淡い青のガラス面と扉・机・椅子・ノート PC・ヘッドセット・照明・換気の口・使用中の表示灯（消灯の色。点灯は busyLamp）
        for (const [u, v, bw, bd] of [[0, d / 2, w, 0.1], [-w / 2, 0, 0.1, d], [w / 2, 0, 0.1, d]]) B(u, v, y0, bw, h, bd, c);
        B(0, d / 2 - 0.07, y0 + 0.9, w * 0.8, 1.1, 0.04, AD.sub.paleBlue);                                  // 吸音の板
        B(-w * 0.22, -d / 2, y0, w * 0.56, h, 0.06, AD.base.silver); B(w * 0.28, -d / 2, y0, w * 0.44, h, 0.06, AD.sub.paleBlue);   // ガラス面と扉（不透明の淡い青）
        for (const u of [-w / 2, 0.06, w / 2]) B(u, -d / 2, y0, 0.06, h, 0.08, AD.base.silver);                 // 方立て
        B(0.13, -d / 2 - 0.05, y0 + 1.0, 0.04, 0.3, 0.04, AD.ink);                                              // 扉の取っ手
        B(0, 0, y0 + h, w + 0.1, 0.08, d + 0.1, AD.base.lightGrey); B(0, d * 0.2, y0 + h + 0.08, w * 0.4, 0.04, 0.16, AD.base.silver);   // 屋根と換気の口
        B(0, d / 2 - 0.3, y0 + 0.7, w - 0.3, 0.05, 0.45, AD.sub.wood); B(0, d / 2 - 0.3, y0, 0.06, 0.7, 0.06, AD.base.silver);   // 机
        B(0, d / 2 - 0.4, y0 + 0.75, 0.34, 0.02, 0.24, AD.base.silver); B(0, d / 2 - 0.27, y0 + 0.75, 0.34, 0.22, 0.02, AD.ink);   // ノート PC
        C(0.38, d / 2 - 0.35, y0 + 0.75, 0.08, 0.08, 0.06, 10, AD.ink); B(0.38, d / 2 - 0.35, y0 + 0.81, 0.17, 0.03, 0.03, AD.ink);   // ヘッドセット（机の上）
        B(0, -0.05, y0, 0.44, 0.45, 0.44, AD.accent.blue); B(0, -0.25, y0 + 0.45, 0.44, 0.45, 0.06, AD.accent.blue);   // 椅子（背もたれは扉側の -v。座る人は奥の机 +v を向く）
        C(0, d * 0.1, y0 + h - 0.3, 0.12, 0.06, 0.12, 8, AD.base.white); C(0, d * 0.1, y0 + h - 0.32, 0.05, 0.05, 0.03, 6, AD.accent.gold);   // 照明
        B(0, -d / 2 - 0.02, y0 + h - 0.22, 0.26, 0.1, 0.04, AD.ink);                                   // 使用中の表示灯（消灯）
        break; }
      for (const [u, v, bw, bd] of [[0, d / 2, w, 0.08], [-w / 2, 0, 0.08, d], [w / 2, 0, 0.08, d]]) B(u, v, y0, bw, h, bd, c);
      B(0, 0, y0 + h, w + 0.08, 0.07, d + 0.08, '#d9cdb8'); B(0, d / 2 - 0.06, y0 + 0.5, w * 0.8, h - 0.7, 0.04, '#5aa0d8');
      B(0, 0, y0, w * 0.5, 0.36, d * 0.4, '#c98f52'); B(0, 0, y0 + 0.36, w * 0.46, 0.06, d * 0.36, '#f08a6a');
      B(w / 2 - 0.2, -d * 0.2, y0 + 0.72, 0.3, 0.04, d * 0.3, '#fbf7ef'); B(0, -d / 2, y0 + h + 0.07, 0.2, 0.05, 0.08, '#3fa84e');
      break; }
    case 'case': {   // ガラスの展示ケース：台と淡い色の箱
      M.box(x, y0, z, w, 0.75, d, ry, '#e9e4da'); M.box(x, y0 + 0.75, z, w * 0.96, h - 0.75, d * 0.96, ry, '#dfe8f0');
      for (const u of [-w / 2 + 0.03, w / 2 - 0.03]) { const [px, pz] = [x + Math.cos(ry) * u, z - Math.sin(ry) * u]; M.box(px, y0 + 0.75, pz, 0.04, h - 0.75, 0.04, ry, '#b9c3cc'); } break; }
    case 'rack': {   // サーバーと機材のラック（旧研究所と同じ作り）：白い箱・前面の通気の筋・4 色の表示灯・上の換気ファンの台
      M.box(x, y0, z, w, h, d, ry, c || '#e9eef3');
      const rn = Math.max(4, Math.round(h / 0.34));
      for (let i = 0; i < rn; i++) { const yy = y0 + 0.14 + i * (h - 0.26) / rn;
        M.box(x + (d / 2 + 0.01) * Math.sin(ry), yy, z + (d / 2 + 0.01) * Math.cos(ry), w * 0.86, 0.035, 0.02, ry, '#aebbc9');            // 前面の通気の筋
        const led = ['#4fb3c9', '#e8b84a', '#4fb3c9', '#6fae5e'][i % 4];                                    // 4 色の表示灯の組
        M.box(x + Math.cos(ry) * (w / 2 - 0.09) + (d / 2 + 0.012) * Math.sin(ry), yy, z - Math.sin(ry) * (w / 2 - 0.09) + (d / 2 + 0.012) * Math.cos(ry), 0.05, 0.05, 0.02, ry, i % 3 === 0 ? led : '#3a4a5c'); }
      M.box(x, y0 + h, z, w * 0.9, 0.05, d * 0.9, ry, '#dfe3e8');                                           // 上の天板（換気ファンの台。ファンは addMotion が回す）
      break; }
    case 'cart': {   // ワゴン：天板・棚板・車輪
      M.box(x, y0 + h - 0.05, z, w, 0.05, d, ry, c || '#c3cad2'); M.box(x, y0 + h * 0.45, z, w * 0.9, 0.04, d * 0.9, ry, '#dfe3e8');
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [px, pz] = [x + Math.cos(ry) * u * (w / 2 - 0.06) + Math.sin(ry) * v * (d / 2 - 0.06), z - Math.sin(ry) * u * (w / 2 - 0.06) + Math.cos(ry) * v * (d / 2 - 0.06)]; M.box(px, y0 + 0.06, pz, 0.04, h - 0.11, 0.04, ry, '#9aa1aa'); M.cyl(px, y0, pz, 0.05, 0.05, 0.06, 6, '#5f6b7a'); } break; }
    case 'instrument': case 'terminal': {   // 実験装置・端末：筐体と画面、つまみ
      M.box(x, y0, z, w, h, d, ry, c || '#dfe6ea'); M.box(x, y0 + h * 0.55, z, w * 0.7, h * 0.3, 0.04, ry, '#26303f');
      for (const u of [-w * 0.25, 0, w * 0.25]) { const [px, pz] = [x + Math.cos(ry) * u + Math.sin(ry) * (d / 2 + 0.02), z - Math.sin(ry) * u + Math.cos(ry) * (d / 2 + 0.02)]; M.cyl(px, y0 + h * 0.3, pz, 0.035, 0.035, 0.03, 6, '#9aa1aa'); } break; }
    case 'printer': {   // 印刷機：本体・紙の受け・用紙
      M.box(x, y0, z, w, h * 0.8, d, ry, c || '#e9edf1'); M.box(x, y0 + h * 0.8, z, w * 0.9, h * 0.2, d * 0.8, ry, '#dfe3e8');
      M.box(x, y0 + h * 0.55, z, w * 0.8, 0.03, d * 0.7, ry, '#ffffff'); break; }
    case 'bags': { M.box(x, y0, z, w, h * 0.6, d, ry, c || '#c9a46a'); M.ball(x, y0 + h * 0.6, z, Math.min(w, d) * 0.35, '#b08a5a', 0.7); break; }
    case 'model': { M.box(x, y0, z, w * 0.9, h * 0.5, d * 0.9, ry, c || '#c9a46a'); M.box(x, y0 + h * 0.5, z, w * 0.5, h * 0.5, d * 0.5, ry, '#dfe8f0'); break; }
    case 'floorlamp': { M.cyl(x, y0, z, 0.16, 0.08, h * 0.85, 8, '#9aa1aa'); M.cyl(x, y0 + h * 0.85, z, 0.2, 0.13, h * 0.15, 10, c || '#f2efe8'); break; }
    case 'bigrack': {   // 物流の大型棚：3 段の枠と荷物のパレット
      for (const u of [-w / 2 + 0.06, w / 2 - 0.06]) for (const v of [-d / 2 + 0.06, d / 2 - 0.06])
        M.box(x + Math.cos(ry) * u + Math.sin(ry) * v, y0, z - Math.sin(ry) * u + Math.cos(ry) * v, 0.09, h, 0.09, ry, '#9aa1aa');
      for (let i = 0; i < 3; i++) { const yy = y0 + 0.25 + i * (h - 0.4) / 3;
        M.box(x, yy, z, w, 0.06, d, ry, '#b0bac4');
        if ((i + Math.round(x)) % 2 === 0) M.box(x, yy + 0.06, z, w * 0.8, 0.5, d * 0.75, ry, i % 2 ? '#c9a46a' : '#b89b6e'); } break; }
    case 'conveyor': {   // ベルトコンベア：枠・ローラー・流れる荷物
      M.box(x, y0 + h - 0.1, z, w, 0.1, d, ry, c || '#5f6b7a');
      for (let i = 0; i < Math.round(w / 0.4); i++) { const u = -w / 2 + 0.2 + i * 0.4;
        M.cyl(x + Math.cos(ry) * u, y0 + h, z - Math.sin(ry) * u, 0.05, 0.05, d * 0.9, 6, '#9aa1aa'); }
      for (const u of [-w / 2 + 0.06, w / 2 - 0.06]) M.box(x + Math.cos(ry) * u, y0, z - Math.sin(ry) * u, 0.08, h - 0.1, 0.08, ry, '#8e979f');
      for (const u of [-w * 0.3, w * 0.1]) M.box(x + Math.cos(ry) * u, y0 + h, z - Math.sin(ry) * u, 0.4, 0.3, 0.35, ry, '#c9a46a'); break; }
    case 'agv': { M.box(x, y0 + 0.07, z, w, h - 0.07, d, ry, c || '#e8b84a'); for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) M.cyl(x + u * (w / 2 - 0.08), y0, z + v * (d / 2 - 0.08), 0.06, 0.06, 0.07, 6, '#3a3f47'); M.box(x, y0 + h, z, w * 0.7, 0.3, d * 0.7, ry, '#c9a46a'); break; }
    case 'container': { M.box(x, y0, z, w, h, d, ry, c || '#4a7fa8'); for (let i = 0; i < 4; i++) M.box(x + (d / 2 + 0.01) * Math.sin(ry), y0 + 0.1 + i * (h - 0.2) / 4, z + (d / 2 + 0.01) * Math.cos(ry), w * 0.92, 0.04, 0.02, ry, '#2f5a7a'); break; }
    case 'genset': {   // 非常用の発電機：本体・排気の筒・操作盤
      M.box(x, y0, z, w, h * 0.8, d, ry, c || '#9aa1aa'); M.box(x, y0 + h * 0.8, z, w * 0.9, h * 0.2, d * 0.8, ry, '#b0bac4');
      M.cyl(x + Math.cos(ry) * (w * 0.35), y0 + h, z - Math.sin(ry) * (w * 0.35), 0.11, 0.11, 0.9, 8, '#8e979f');
      M.box(x - Math.cos(ry) * (w * 0.3), y0 + h * 0.45, z + Math.sin(ry) * (w * 0.3), 0.4, 0.3, 0.04, ry, '#26303f'); break; }
    case 'battery': { M.box(x, y0, z, w, h, d, ry, c || '#5f6b7a'); for (let i = 0; i < 3; i++) M.box(x + (d / 2 + 0.01) * Math.sin(ry), y0 + h * (0.25 + i * 0.25), z + (d / 2 + 0.01) * Math.cos(ry), w * 0.7, 0.05, 0.02, ry, i === 0 ? '#6fae5e' : '#9aa1aa'); break; }
    case 'catwalk': {   // 点検の足場：格子の床と手すり
      M.box(x, y0, z, w, 0.08, d, ry, c || '#9aa1aa');
      for (const v of [-d / 2 + 0.05, d / 2 - 0.05]) { M.box(x + Math.sin(ry) * v, y0 + 1.0, z + Math.cos(ry) * v, w, 0.05, 0.05, ry, '#b0bac4');
        for (const u of [-w / 2 + 0.1, 0, w / 2 - 0.1]) M.box(x + Math.cos(ry) * u + Math.sin(ry) * v, y0, z - Math.sin(ry) * u + Math.cos(ry) * v, 0.05, 1.0, 0.05, ry, '#b0bac4'); } break; }
    case 'gauge': { M.cyl(x, y0 + h * 0.5, z, 0.16, 0.16, 0.05, 12, '#f6f4ef'); M.box(x, y0 + h * 0.5, z, 0.02, 0.1, 0.03, ry, '#c0603f'); M.box(x, y0, z, 0.06, h * 0.5, 0.06, ry, c || '#9aa1aa'); break; }
    case 'shaftdoor': {   // エレベーターの扉：両開きの扉と枠
      M.box(x, y0, z, w + 0.2, h + 0.12, d + 0.04, ry, '#cfd6dd');
      for (const u of [-w / 4, w / 4]) M.box(x + Math.cos(ry) * u, y0, z - Math.sin(ry) * u, w / 2 - 0.03, h, d, ry, c || '#dfe8f0'); break; }
    case 'callpad': { M.box(x, y0, z, w, h, d, ry, c || '#26303f'); M.cyl(x, y0 + h * 0.6, z, 0.025, 0.025, d + 0.01, 6, '#e8b84a'); break; }
    case 'floorind': { M.box(x, y0, z, w, h, d, ry, c || '#1f3b57'); for (let i = 0; i < 4; i++) M.box(x + Math.cos(ry) * (-w / 2 + 0.12 + i * w / 4.5), y0 + h * 0.3, z - Math.sin(ry) * (-w / 2 + 0.12 + i * w / 4.5), 0.05, h * 0.4, 0.02, ry, i === 1 ? '#e8b84a' : '#3a4a5c'); break; }
    case 'stairrun': stairGeo(M, x, z, Math.sin(ry), Math.cos(ry), d, w, y0, h); break;   // 階段室の階段（d の向きに上る。M65）
    case 'handrail': { M.box(x, y0 + h, z, w, 0.06, 0.06, ry, c || '#b9c3cc'); for (const u of [-w / 2 + 0.1, 0, w / 2 - 0.1]) M.box(x + Math.cos(ry) * u, y0, z - Math.sin(ry) * u, 0.04, h, 0.04, ry, '#c3cad2'); break; }
    case 'stall': {   // 洗面所の個室：3 方の仕切りと扉
      for (const [u, v, bw, bd] of [[0, d / 2, w, 0.06], [-w / 2, 0, 0.06, d], [w / 2, 0, 0.06, d]]) M.box(x + Math.cos(ry) * u + Math.sin(ry) * v, y0 + 0.12, z - Math.sin(ry) * u + Math.cos(ry) * v, bw, h - 0.12, bd, ry, c || '#e4e8ec');
      M.box(x - (d / 2) * Math.sin(ry), y0 + 0.12, z - (d / 2) * Math.cos(ry), w * 0.9, h - 0.3, 0.04, ry, '#eef1f4');
      wcBowl(B, C, y0, d / 2 - 0.42, -1); break; }   // M67：個室の中の便器（奥の壁に付け、扉の側を向く）
    case 'toilet': wcBowl(B, C, y0, 0.05, 1); break;   // M67：便器（多機能トイレと独立した個室。正面＝+v）
    case 'urinal': {   // M67：壁掛けの小便器（背＝-v の壁、正面＝+v）。白い器・内側の灰の窪み・洗浄の管
      B(0, -d / 2 + 0.17, y0, w * 0.8, h, 0.34, AD.base.white); B(0, -d / 2 + 0.345, y0 + h * 0.15, w * 0.5, h * 0.6, 0.01, AD.base.silver);
      C(0, -d / 2 + 0.06, y0 + h, 0.02, 0.02, 0.35, 6, AD.base.silver); break; }
    case 'basin': {   // M67：壁掛けの洗面器（背＝-v）。白い台・灰の鉢・蛇口
      B(0, 0, y0, w, 0.12, d, AD.base.white); B(0, 0.03, y0 + 0.11, w * 0.6, 0.02, d * 0.55, AD.base.silver);
      B(0, -d * 0.36, y0 + 0.12, 0.04, 0.16, 0.04, AD.base.silver); B(0, -d * 0.36 + 0.06, y0 + 0.26, 0.04, 0.03, 0.12, AD.base.silver); break; }
    case 'dryer': B(0, 0, y0, w, h, d, AD.base.white); B(0, d / 2, y0 + 0.04, w * 0.7, 0.03, 0.01, AD.sub.paleBlue); break;   // M67：手を乾かす機器（壁付け）
    case 'wcsign': {   // M67：トイレの区分の表示（白い板と人の形。男性用＝青、女性用＝珊瑚、多機能＝緑）
      const col = { m: AD.accent.blue, f: AD.accent.coral, u: AD.accent.green }[it.kind] || AD.accent.blue;
      B(0, 0, y0, w, h, d, AD.base.white); B(0, d / 2, y0 + h * 0.62, w * 0.2, w * 0.2, 0.01, col);
      B(0, d / 2, y0 + h * 0.14, it.kind === 'f' ? w * 0.42 : w * 0.3, h * 0.42, 0.01, col); break; }
    // 消防用設備と避難の表示（法規の照合 design/CODE-CHECK.md、2026-12-07）。消火器・消火栓・非常用の表示灯の赤と誘導灯の緑は意味のある色として残す（design/ART-DIRECTION.md 5b）。ほかは AD
    case 'extinguisher': B(0, 0, y0, w, 0.06, d, AD.base.silver); C(0, 0, y0 + 0.06, w * 0.32, w * 0.32, h * 0.72, 10, '#e0101e'); C(0, 0, y0 + 0.06 + h * 0.72, w * 0.2, w * 0.12, h * 0.12, 8, AD.ink); B(w * 0.3, 0, y0 + h * 0.4, 0.03, h * 0.42, 0.03, AD.ink); B(0, -d / 2 + 0.01, y0 + h + 0.35, w * 0.9, 0.18, 0.02, '#e0101e'); break;   // 消火器：台・赤い胴・黒い口とホース・上の「消火器」の札
    case 'hydrant': B(0, 0, y0, w, h, d, '#e0101e'); B(0, d / 2, y0 + 0.06, w - 0.08, h - 0.12, 0.01, '#ec1c2a'); B(0, d / 2 + 0.005, y0 + h * 0.45, w * 0.6, 0.04, 0.01, AD.base.white); C(0, 0, y0 + h + 0.05, 0.06, 0.06, 0.06, 8, '#ff4a4a'); break;   // 屋内消火栓：赤い箱・扉・白い帯・上の赤い表示灯
    case 'detector': C(0, 0, y0, w / 2, w / 2 * 0.8, h, 10, AD.base.white); C(w * 0.18, 0, y0 - 0.005, 0.012, 0.012, 0.01, 6, '#e0101e'); break;   // 感知器：天井の白い円盤と赤い作動灯
    case 'exit_sign': B(0, 0, y0, w, h, d, '#1f9a55'); B(-w * 0.18, d / 2, y0 + h * 0.18, w * 0.16, h * 0.64, 0.01, AD.base.white); B(w * 0.16, d / 2, y0 + h * 0.4, w * 0.4, h * 0.18, 0.01, AD.base.white); break;   // 誘導灯：緑の箱・白い人と矢印（簡略）
    case 'emlight': B(0, 0, y0, w, h, d, AD.base.white); B(0, 0, y0 - 0.005, w * 0.7, 0.01, d * 0.5, AD.base.ivory); break;   // 非常用の照明：天井の白い箱
    case 'smokevent': B(0, 0, y0, w, h, d, AD.base.silver); for (let k = 1; k < 5; k++) B(0, d / 2, y0 + k * h / 5, w * 0.9, 0.012, 0.01, AD.ink); break;   // 排煙口：壁の上部のガラリ
    case 'smokehandle': B(0, 0, y0, w, h, d, AD.base.white); B(0, d / 2, y0 + h * 0.3, w * 0.5, h * 0.4, 0.01, '#e0101e'); break;   // 排煙口の手動開放装置：白い箱・赤い引き手
    case 'fireshutter': B(0, 0, y0, w, h, d, AD.base.silver); B(0, 0, y0 - 0.02, w, 0.02, d * 0.5, AD.base.lightGrey); break;   // 防火シャッターの巻き取りの箱（天井）。降りた形は描かない
    case 'deptsign': B(0, 0, y0, w, h, d, AD.base.white); B(-w / 2 + 0.03, d / 2, y0 + 0.04, 0.025, h - 0.08, 0.01, it.c2 || AD.accent.blue); B(0.04, d / 2, y0 + h * 0.55, w * 0.6, 0.02, 0.01, AD.ink); break;   // 部署の案内板（入口の横の壁）：白い板・部署の色の細い縦線・名前の線
    case 'safe': B(0, 0, y0, w, h, d, AD.sub.greige); B(0, d / 2, y0 + 0.05, w - 0.06, h - 0.1, 0.01, AD.base.silver); C(w * 0.22, d / 2 + 0.02, y0 + h * 0.55, 0.06, 0.06, 0.03, 10, AD.ink); B(-w * 0.2, d / 2 + 0.015, y0 + h * 0.5, 0.03, 0.14, 0.02, AD.ink); break;   // 鍵付きの保管庫：灰の箱・扉・ダイヤルと取っ手
    case 'verdictboard': B(0, 0, y0, w, h, d, AD.base.white); for (let k = 0; k < 4; k++) { B(-w * 0.15, d / 2, y0 + h * (0.15 + k * 0.2), w * 0.55, 0.05, 0.01, AD.base.silver); B(w * 0.33, d / 2, y0 + h * (0.13 + k * 0.2), 0.12, 0.1, 0.01, k === 2 ? AD.accent.coral : AD.accent.green); } break;   // 検証の判定の掲示：行ごとの札と一致（緑）・不一致（珊瑚）の印（架空の表示）
    case 'mirror': { M.box(x, y0, z, w, h, 0.03, ry, c || '#dfe8f0'); M.box(x, y0, z, w + 0.06, h + 0.06, 0.015, ry, '#c3cad2'); break; }
    case 'ahu': {   // 空調の機械：箱・点検の扉・送風のダクト
      M.box(x, y0, z, w, h, d, ry, c || '#c3cad2'); M.box(x + (d / 2) * Math.sin(ry), y0 + h * 0.3, z + (d / 2) * Math.cos(ry), w * 0.7, h * 0.4, 0.04, ry, '#dfe3e8');
      M.cyl(x, y0 + h, z, 0.28, 0.28, 0.5, 10, '#b0bac4'); break; }
    case 'tank': { M.cyl(x, y0, z, w * 0.42, w * 0.42, h, 12, c || '#9aa1aa'); M.cyl(x, y0 + h, z, w * 0.2, w * 0.2, 0.3, 8, '#b0bac4'); break; }
    case 'pipe': { for (let i = 0; i < 3; i++) M.cyl(x + (i - 1) * 0.22, y0, z, 0.07, 0.07, h, 7, i % 2 ? '#b0bac4' : '#c9a46a'); break; }
    case 'panel': { M.box(x, y0, z, w, h, d, ry, c || '#e4e8ec'); for (let i = 0; i < 5; i++) M.box(x + (d / 2 + 0.01) * Math.sin(ry), y0 + 0.25 + i * (h - 0.4) / 5, z + (d / 2 + 0.01) * Math.cos(ry), w * 0.8, 0.1, 0.02, ry, '#9aa1aa'); break; }
    case 'speaker': { M.box(x, y0, z, w, h, d, ry, c || '#3a3f47'); M.cyl(x + (d / 2) * Math.sin(ry), y0 + h * 0.7, z + (d / 2) * Math.cos(ry), 0.09, 0.09, 0.02, 8, '#5f6b7a'); break; }
    case 'sink': {   // 流し台：黒い台輪・本体・天板・シンクの窪み・蛇口・赤と青の栓・扉 2 枚と取っ手
      B(0, 0, y0, w * 0.94, 0.08, d * 0.86, K); B(0, 0, y0 + 0.08, w, h - 0.12, d, it.c || '#f4f6f8'); B(0, 0, y0 + h - 0.04, w + 0.04, 0.04, d + 0.04, '#c2c8ce');
      B(-w * 0.2, 0.03, y0 + h - 0.02, w * 0.42, 0.025, d * 0.6, '#5f6b7a');
      B(-w * 0.2, -d * 0.38, y0 + h, 0.04, 0.24, 0.04, '#9aa1aa'); B(-w * 0.2, -d * 0.38 + 0.08, y0 + h + 0.2, 0.04, 0.04, 0.2, '#9aa1aa');
      B(-w * 0.2 - 0.1, -d * 0.38, y0 + h, 0.05, 0.05, 0.05, '#d9483b'); B(-w * 0.2 + 0.1, -d * 0.38, y0 + h, 0.05, 0.05, 0.05, '#3f6ea8');
      for (const u of [-w * 0.24, w * 0.24]) { B(u, d / 2, y0 + 0.14, w * 0.44, h - 0.26, 0.02, '#e4e8ec'); B(u - Math.sign(u) * w * 0.16, d / 2 + 0.02, y0 + h * 0.6, 0.03, 0.16, 0.03, '#5f6b7a'); }
      break; }
    case 'microwave': {   // 電子レンジ：本体・暗い窓の扉・取っ手・黄のつまみ・緑のボタン
      B(0, 0, y0, w, h, d, it.c || '#f4f6f8'); B(-w * 0.14, d / 2, y0 + h * 0.18, w * 0.6, h * 0.64, 0.02, '#26303f'); B(w * 0.2, d / 2 + 0.02, y0 + h * 0.2, 0.025, h * 0.6, 0.03, '#9aa1aa');
      B(w * 0.36, d / 2, y0 + h * 0.55, w * 0.14, w * 0.14, 0.03, '#e8b84a'); B(w * 0.36, d / 2, y0 + h * 0.2, w * 0.14, h * 0.16, 0.03, '#3fa84e');
      break; }
    case 'fridge': {   // 冷蔵庫：黒い台輪・本体・上下の扉の段差・縦の取っ手 2 本・黄と赤の磁石
      B(0, 0, y0, w * 0.92, 0.08, d * 0.9, K); B(0, 0, y0 + 0.08, w, h - 0.08, d, it.c || '#f4f6f8');
      B(0, d / 2, y0 + 0.12, w * 0.94, h * 0.34, 0.03, '#e4e8ec'); B(0, d / 2, y0 + h * 0.34 + 0.16, w * 0.94, h * 0.66 - 0.2, 0.03, '#e4e8ec');
      for (const [yy, hh] of [[y0 + h * 0.2, h * 0.16], [y0 + h * 0.48, h * 0.3]]) B(w * 0.36, d / 2 + 0.04, yy, 0.04, hh, 0.04, '#5f6b7a');
      B(-w * 0.2, d / 2 + 0.02, y0 + h * 0.75, 0.08, 0.08, 0.02, '#e8b84a'); B(-w * 0.05, d / 2 + 0.02, y0 + h * 0.68, 0.08, 0.06, 0.02, '#d9483b');
      break; }
    case 'kettle': { const r = w * 0.45, kc = it.c || '#c3cad2';   // 電気ケトル：黒い台・胴・ふたのつまみ・取っ手・注ぎ口
      B(0, 0, y0, w, 0.03, w, '#3a3f47'); C(0, 0, y0 + 0.03, r, r * 0.8, h - 0.03, 8, kc); B(0, 0, y0 + h, r * 0.5, 0.03, r * 0.5, K);
      B(r + 0.02, 0, y0 + h * 0.3, 0.03, h * 0.5, 0.04, K); B(-r * 0.95, 0, y0 + h * 0.6, r * 0.5, h * 0.2, 0.04, kc); break; }
    case 'mfp': {   // 複合機：本体・給紙の段・排紙の受け・操作パネル
      M.box(x, y0, z, w, h * 0.7, d, ry, c || '#e9edf1');
      for (let i = 0; i < 3; i++) M.box(x, y0 + 0.06 + i * 0.16, z + (ry ? 0 : 0.01), w * 0.9, 0.04, d * 0.9, ry, '#c9cdd3');
      M.box(x, y0 + h * 0.7, z, w * 0.95, h * 0.3, d * 0.8, ry, '#dfe3e8');
      M.box(x, y0 + h * 0.72, z, w * 0.75, 0.02, d * 0.6, ry, '#ffffff');
      M.box(x - Math.cos(ry) * w * 0.3, y0 + h, z + Math.sin(ry) * w * 0.3, w * 0.3, 0.03, 0.12, ry, '#26303f'); break; }
    case 'cutter': { M.box(x, y0, z, w, h * 0.85, d, ry, c || '#c3cad2'); M.box(x, y0 + h * 0.85, z, w, 0.04, d, ry, '#dfe3e8'); M.box(x + w * 0.3, y0 + h * 0.9, z, 0.04, 0.22, d * 0.8, ry + 0.2, '#8e979f'); break; }
    case 'cleanrack': {   // 清掃用具の棚：枠とモップ・洗剤の列
      M.box(x, y0, z, w, h, d, ry, c || '#c9ad7f');
      for (let i = 0; i < 3; i++) M.cyl(x - w * 0.3 + i * w * 0.3, y0 + h * 0.2, z + d * 0.2, 0.025, 0.025, h * 0.75, 5, ['#5f6b7a', '#e8b84a', '#4a7fa8'][i]);
      for (let i = 0; i < 3; i++) M.box(x - w * 0.25 + i * w * 0.25, y0 + h * 0.12, z - d * 0.2, 0.12, 0.2, 0.12, ry, ['#c0603f', '#5f9e57', '#dfe3e8'][i]); break; }
    case 'cleancart': {   // 清掃の台車：バケツと袋、車輪
      M.box(x, y0 + 0.12, z, w, h * 0.5, d, ry, c || '#e8b84a');
      M.cyl(x - w * 0.2, y0 + h * 0.62, z, 0.16, 0.14, 0.26, 8, '#f0c96a'); M.ball(x + w * 0.22, y0 + h * 0.7, z, 0.16, '#dfe3e8', 0.8);
      for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) M.cyl(x + u * (w / 2 - 0.06), y0, z + v * (d / 2 - 0.06), 0.05, 0.05, 0.06, 6, '#5f6b7a'); break; }
    case 'lockers': {   // ロッカー：扉 2 段と取っ手
      M.box(x, y0, z, w, h, d, ry, c || '#e4e8ec');
      for (const dy of [0.05, h * 0.52]) { M.box(x + (d / 2 + 0.01) * Math.sin(ry), y0 + dy, z + (d / 2 + 0.01) * Math.cos(ry), w * 0.88, h * 0.44, 0.02, ry, '#eceff2');
        M.box(x + w * 0.3 * Math.cos(ry) + (d / 2 + 0.02) * Math.sin(ry), y0 + dy + h * 0.2, z - w * 0.3 * Math.sin(ry) + (d / 2 + 0.02) * Math.cos(ry), 0.03, 0.08, 0.02, ry, '#9aa1aa'); } break; }
    case 'holo': {   // 立体データ表示装置：台と、浮かぶ淡い色の層
      M.cyl(x, y0, z, w * 0.3, w * 0.22, 0.12, 10, '#dfe3e8');
      for (let i = 0; i < 4; i++) M.cyl(x, y0 + 0.2 + i * (h - 0.3) / 4, z, w * (0.42 - i * 0.07), w * (0.42 - i * 0.07), 0.035, 14, i % 2 ? '#bcd8ea' : '#cfe4f5');
      M.ball(x, y0 + h - 0.08, z, 0.07, '#9fc8e8'); break; }
    case 'capsule': {   // 仮眠カプセル：横長の殻と、開いた入口
      M.addGeo(new THREE.CapsuleGeometry(Math.min(w, d) / 2, Math.max(0.1, w - d), 4, 10), c || '#eef1f4',
        new THREE.Matrix4().compose(new THREE.Vector3(x, y0 + h * 0.5, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -ry, Math.PI / 2)), new THREE.Vector3(1, 1, 1)));
      M.box(x, y0, z, w * 0.9, 0.12, d * 0.8, ry, '#dfe3e8'); M.box(x, y0 + 0.12, z, w * 0.8, 0.1, d * 0.6, ry, '#d9cdb8'); break; }
    case 'recliner': {   // リクライニングチェア：座面と倒れた背、足のせ
      M.box(x, y0 + 0.3, z, w, 0.14, d * 0.6, ry, c || '#d9cdb8');
      M.box(x, y0 + 0.36, z - 0.01, w * 0.95, 0.5, 0.14, ry + 0.25, '#cfc1a8');
      M.box(x, y0 + 0.22, z, w * 0.8, 0.1, d * 0.3, ry, '#cfc1a8');
      for (const u of [-w / 2 + 0.08, w / 2 - 0.08]) M.box(x + Math.cos(ry) * u, y0, z - Math.sin(ry) * u, 0.07, 0.3, 0.07, ry, '#9aa1aa'); break; }
    case 'cushion': { M.ball(x, y0 + h * 0.5, z, Math.min(w, d) * 0.5, c || '#e8b84a', 0.55); M.ball(x + w * 0.2, y0 + h * 0.4, z + d * 0.2, Math.min(w, d) * 0.3, '#f0c96a', 0.6); break; }
    case 'floatpod': {   // 浮遊型の休憩ポッド：浮いた殻と、下の光の輪
      M.ball(x, y0 + h * 0.62, z, Math.min(w, d) * 0.5, c || '#dfe8f0', 0.8);
      M.cyl(x, y0 + 0.02, z, Math.min(w, d) * 0.42, Math.min(w, d) * 0.42, 0.03, 16, '#cfe4f5'); break; }
    case 'quietroom': {   // 静かな防音個室：3 方の壁と屋根、中に椅子
      for (const [u, v, bw, bd] of [[0, d / 2, w, 0.12], [-w / 2, 0, 0.12, d], [w / 2, 0, 0.12, d]]) M.box(x + Math.cos(ry) * u + Math.sin(ry) * v, y0, z - Math.sin(ry) * u + Math.cos(ry) * v, bw, h, bd, ry, c || '#e4e8ec');
      M.box(x, y0 + h, z, w, 0.1, d, ry, '#dfe3e8'); M.box(x, y0, z, w * 0.5, 0.42, d * 0.4, ry, '#d9cdb8'); break; }
    case 'glassfloor': { M.box(x, y0, z, w, 0.04, d, ry, '#dfe8f0'); for (const u of [-w / 2 + 0.06, w / 2 - 0.06]) M.box(x + Math.cos(ry) * u, y0, z - Math.sin(ry) * u, 0.06, 0.06, d, ry, '#b9c3cc'); break; }
    case 'window': { M.box(x, y0, z, w, h, 0.06, ry, c || '#dceefa'); for (const u of [-w / 3, w / 3]) M.box(x + Math.cos(ry) * u, y0, z - Math.sin(ry) * u, 0.05, h, 0.08, ry, '#eef1f4'); break; }
    case 'laptop': { M.box(x, y0, z, w, 0.025, d, ry, '#c3cad2'); M.box(x, y0, z - 0.0, w, h, 0.02, ry + 0.0, '#26303f'); break; }
    case 'phone': { M.box(x, y0, z, w, 0.015, d, ry, '#26303f'); break; }
    case 'tablet': { M.box(x, y0, z, w, 0.02, d, ry, '#26303f'); break; }
    case 'cards': { for (let i = 0; i < 4; i++) M.box(x + i * 0.012, y0 + i * 0.012, z, w, 0.01, d, ry + i * 0.05, i % 2 ? '#dfe8f0' : '#eef1f4'); break; }
    case 'pen': { M.cyl(x, y0, z, 0.008, 0.008, d, 5, c || '#2d2d2d'); break; }
    case 'bm-mon': { M.box(x, y0 + 0.03, z, w, h, 0.03, ry, '#26303f'); M.box(x, y0, z, w * 0.3, 0.03, 0.08, ry, '#9aa1aa'); break; }
    case 'coatrack': { M.cyl(x, y0, z, 0.22, 0.06, h, 7, c || '#9aa1aa'); for (const t of [0, 2.1, 4.2]) M.box(x + 0.2 * Math.cos(t), y0 + h - 0.08, z + 0.2 * Math.sin(t), 0.16, 0.05, 0.05, -t, '#9aa1aa'); break; }
    case 'water': { M.box(x, y0, z, w, h * 0.75, d, ry, c || '#e4e8ec'); M.cyl(x, y0 + h * 0.75, z, w * 0.3, w * 0.3, h * 0.25, 8, '#bcd8ea'); break; }
    case 'figure': { M.cyl(x, y0, z, w * 0.4, w * 0.3, h * 0.55, 6, c); M.ball(x, y0 + h * 0.72, z, w * 0.3, c); break; }
    case 'plantS': { M.cyl(x, y0, z, w * 0.35, w * 0.4, h * 0.45, 7, '#d9d4c9'); M.ball(x, y0 + h * 0.7, z, w * 0.42, c, 1.1); break; }
    case 'books3': { for (let i = 0; i < 3; i++) M.box(x, y0 + i * h * 0.3, z, w, h * 0.28, d, ry + i * 0.12, i === 1 ? '#f4f1ea' : c); break; }
    case 'mug': { M.cyl(x, y0, z, w * 0.4, w * 0.45, h, 8, c); M.cyl(x, y0 + h, z, w * 0.36, w * 0.36, 0.005, 6, WD); B(w * 0.52, 0, y0 + h * 0.25, 0.03, h * 0.5, 0.03, c); break; }   // マグ：胴・コーヒーの面・取っ手
    case 'headphone': { M.cyl(x, y0 + h * 0.6, z, w * 0.45, w * 0.45, 0.04, 10, c); for (const u of [-w * 0.4, w * 0.4]) M.box(x + Math.cos(ry) * u, y0, z - Math.sin(ry) * u, 0.07, h * 0.6, 0.07, ry, c); break; }
    case 'monitor': {   // 画面と台（机の上の小物）
      M.box(x, y0 + 0.06, z, w, h, Math.min(d, 0.05), ry, '#26303f'); M.box(x, y0, z, w * 0.3, 0.06, 0.12, ry, '#9aa1aa'); break; }
    case 'books': case 'files': case 'tools': case 'boxes': {   // 棚の中身：色違いの背表紙・箱の列
      const n = Math.max(3, Math.round(w / 0.08)), cs = ['#c0603f', '#4a7fa8', '#d9b45a', '#5f9e57', '#9aa1aa', '#c9a46a'];
      for (let i = 0; i < n; i++) { const u = -w / 2 + 0.03 + i * (w - 0.06) / (n - 1), [bx, bz] = [x + Math.cos(ry) * u, z - Math.sin(ry) * u];
        const hh = it.t === 'books' ? h * (0.78 + 0.22 * ((i * 7 % 5) / 4)) : h * 0.9;
        M.box(bx, y0, bz, (w - 0.06) / n * 0.85, hh, Math.min(d, 0.26), ry, it.t === 'tools' ? ['#5f6b7a', '#c94f4f', '#f0a35a'][i % 3] : cs[(i * 3) % cs.length]); }
      break; }
    case 'cup': M.cyl(x, y0, z, w / 2 * 0.78, w / 2, h * 0.85, 8, c); M.cyl(x, y0 + h * 0.85, z, w / 2 * 1.08, w / 2, h * 0.15, 8, '#ffffff'); break;   // 紙のカップ：下がすぼまる胴・白いふた
    case 'bottle': M.cyl(x, y0, z, w / 2, w / 2 * 0.8, h * 0.8, 8, c); M.cyl(x, y0 + h * 0.8, z, w / 4, w / 4, h * 0.2, 6, '#dfe3e8'); break;
    case 'bin': M.cyl(x, y0, z, w / 2 * 0.8, w / 2, h, 10, c); break;
    case 'clock': M.cyl(x, y0 + h / 2, z, h / 2, h / 2, 0.05, 14, '#f6f4ef'); M.box(x, y0 + h / 2, z, 0.03, h * 0.32, 0.06, ry, '#3a3f47'); break;
    case 'lamp': M.cyl(x, y0, z, 0.05, 0.05, h * 0.8, 6, '#9aa1aa'); M.cyl(x, y0 + h * 0.8, z, 0.11, 0.06, h * 0.2, 8, c); break;
    case 'kitchen': {   // 厨房の台：黒い台輪・本体・天板・コンロ 2 口と赤いつまみ・シンクの窪みと蛇口・扉の取っ手
      B(0, 0, y0, w * 0.94, 0.08, d * 0.86, K); B(0, 0, y0 + 0.08, w, h - 0.08, d, c); B(0, 0, y0 + h, w + 0.04, 0.04, d + 0.04, '#c2c8ce');
      for (const u of [-w * 0.32, -w * 0.1]) { C(u, 0, y0 + h + 0.04, 0.13, 0.13, 0.025, 6, K); B(u, d / 2 + 0.01, y0 + h - 0.14, 0.06, 0.06, 0.04, '#d9483b'); }
      B(w * 0.25, 0, y0 + h + 0.02, w * 0.3, 0.025, d * 0.55, '#5f6b7a'); B(w * 0.25, -d * 0.36, y0 + h + 0.04, 0.04, 0.2, 0.04, '#9aa1aa');
      B(0, d / 2 + 0.02, y0 + h * 0.45, w * 0.5, 0.035, 0.03, '#5f6b7a');
      break; }
    case 'hood': M.box(x, y0, z, w, h, d, ry, c); M.box(x, y0 - 0.04, z, w * 0.9, 0.04, d * 0.9, ry, '#9aa1aa'); break;
    case 'basket': {   // 買い物かごの山：黒い台・かご 3 段と縁（色を交互に）・一番上の黒い持ち手
      B(0, 0, y0 + 0.05, w * 0.9, 0.05, d * 0.9, K);
      for (let i = 0; i < 3; i++) { const col = i % 2 ? GREEN : c, yy = y0 + 0.1 + i * 0.26; B(0, 0, yy, w * 0.86, 0.2, d * 0.84, col); B(0, 0, yy + 0.2, w, 0.04, d, col); }
      B(0, 0, y0 + 0.98, w * 0.5, 0.03, 0.03, K); for (const u of [-w * 0.25, w * 0.25]) B(u, 0, y0 + 0.86, 0.03, 0.14, 0.03, K);
      break; }
    case 'round': C(0, 0, y0 + h - 0.07, w / 2 - 0.04, w / 2, 0.07, 12, c); B(0, 0, y0 + 0.04, 0.09, h - 0.11, 0.09, K); C(0, 0, y0, Math.min(0.3, w * 0.3), Math.min(0.24, w * 0.24), 0.04, 8, K); break;   // 丸テーブル：下の縁を面取りした天板・黒い金属の 1 本脚・円い台
    case 'chair': {   // 椅子の 10 様式（代表の指示 2026-12-08）。style で描き分ける
      const st = it.style || 'task', sh = h * 0.95, sn = Math.sin(ry), co = Math.cos(ry);
      const leg4 = (lw, lc, hgt) => { for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) M.box(x + co * u * 0.17 + sn * v * 0.17, y0, z - sn * u * 0.17 + co * v * 0.17, lw, hgt, lw, ry, lc); };
      if (st === 'task') {   // 執務：座面・背もたれ・5 本足のキャスター
        M.box(x, y0 + sh - 0.07, z, 0.44, 0.08, 0.44, ry, c); M.box(x - sn * 0.19, y0 + sh, z - co * 0.19, 0.42, 0.42, 0.07, ry, c);
        M.cyl(x, y0 + 0.08, z, 0.05, 0.05, sh - 0.15, 6, '#8e99a6');
        for (let k = 0; k < 5; k++) { const t = k / 5 * Math.PI * 2; M.box(x + Math.cos(t) * 0.14, y0 + 0.04, z + Math.sin(t) * 0.14, 0.2, 0.05, 0.06, -t, '#5f6b7a'); }
      } else if (st === 'meet') {   // 会議：木の座面・細い背もたれ・4 本脚
        M.box(x, y0 + sh - 0.06, z, 0.44, 0.07, 0.42, ry, '#cfa577');
        for (const dy of [0.12, 0.3]) M.box(x - sn * 0.2, y0 + sh + dy, z - co * 0.2, 0.4, 0.07, 0.05, ry, c);
        leg4(0.045, '#9aa1aa', sh - 0.06);
      } else if (st === 'wood') {   // 読む部屋：木の座面と縦桟の背
        M.box(x, y0 + sh - 0.06, z, 0.44, 0.07, 0.44, ry, '#cfa577');
        for (const u of [-0.14, 0, 0.14]) M.box(x + co * u - sn * 0.2, y0 + sh, z - sn * u - co * 0.2, 0.05, 0.42, 0.05, ry, '#b88a5c');
        M.box(x - sn * 0.2, y0 + sh + 0.42, z - co * 0.2, 0.42, 0.06, 0.06, ry, '#b88a5c');
        leg4(0.05, '#b88a5c', sh - 0.06);
      } else if (st === 'exec') {   // 所長：高い背・肘掛け・脚の台
        M.box(x, y0 + sh - 0.08, z, 0.5, 0.1, 0.5, ry, '#3f5a7a');
        M.box(x - sn * 0.22, y0 + sh, z - co * 0.22, 0.48, 0.62, 0.1, ry, '#3f5a7a');
        for (const u of [-0.26, 0.26]) M.box(x + co * u, y0 + sh + 0.1, z - sn * u, 0.07, 0.07, 0.4, ry, '#8e99a6');
        M.cyl(x, y0 + 0.1, z, 0.06, 0.06, sh - 0.18, 6, '#5f6b7a'); M.cyl(x, y0, z, 0.26, 0.26, 0.08, 10, '#5f6b7a');
      } else if (st === 'arm') {   // 面談：厚い座面と肘掛けの一体型
        M.box(x, y0 + 0.18, z, 0.56, sh - 0.18, 0.56, ry, c);
        M.box(x, y0 + sh, z, 0.44, 0.1, 0.44, ry, '#ffffff');
        M.box(x - sn * 0.24, y0 + sh, z - co * 0.24, 0.56, 0.4, 0.1, ry, c);
        leg4(0.05, '#b88a5c', 0.18);
      } else if (st === 'lounge') {   // ラウンジ：低く幅広・斜めの脚
        M.box(x, y0 + 0.22, z, 0.62, 0.14, 0.6, ry, c);
        M.box(x - sn * 0.26, y0 + 0.36, z - co * 0.26, 0.6, 0.34, 0.1, ry, c);
        for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) M.box(x + co * u * 0.24 + sn * v * 0.22, y0, z - sn * u * 0.24 + co * v * 0.22, 0.05, 0.24, 0.05, ry + u * v * 0.18, '#b88a5c');
      } else if (st === 'cafe') {   // カフェ（スターバックス風）：縁を面取りした濃い木の丸い座面・細い黒い金属の脚・後ろ脚から伸びる低い背もたれ
        M.cyl(x, y0 + sh - 0.07, z, 0.18, 0.23, 0.07, 10, it.c3 || WD);
        for (const u of [-0.15, 0.15]) { B(u, 0.15, y0, 0.03, sh - 0.07, 0.03, K); B(u, -0.18, y0, 0.03, sh + 0.2, 0.03, K); }
        B(0, -0.18, y0 + sh + 0.14, 0.4, 0.12, 0.04, it.c || GREEN);
      } else if (st === 'stool') {   // スツール：丸い座面と 3 本脚
        M.cyl(x, y0 + sh - 0.06, z, 0.2, 0.2, 0.07, 10, c);
        for (let k = 0; k < 3; k++) { const t = k / 3 * Math.PI * 2 + 0.4; M.box(x + Math.cos(t) * 0.14, y0, z + Math.sin(t) * 0.14, 0.05, sh - 0.06, 0.05, -t, '#8e99a6'); }
      } else if (st === 'hstool') {   // ハイスツール：高い座面と足かけの輪
        const hh = Math.max(sh, 0.72);
        M.cyl(x, y0 + hh - 0.06, z, 0.19, 0.19, 0.07, 10, c);
        M.cyl(x, y0 + 0.06, z, 0.05, 0.05, hh - 0.12, 6, '#8e99a6');
        M.addGeo(new THREE.TorusGeometry(0.17, 0.018, 5, 12), '#8e99a6', new THREE.Matrix4().compose(new THREE.Vector3(x, y0 + 0.24, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), new THREE.Vector3(1, 1, 1)));
        M.cyl(x, y0, z, 0.22, 0.22, 0.05, 10, '#5f6b7a');
      } else {   // bean：丸いクッション
        M.ball(x, y0 + sh * 0.42, z, 0.32, c, 0.72); M.ball(x - sn * 0.12, y0 + sh * 0.62, z - co * 0.12, 0.24, c, 0.7);
      }
      break; }
    case 'sofa': {   // 低いソファ席：黒い金属の脚 2 組・本体・席ごとのクッション・低い背もたれ・肘掛け・緑のクッション
      const n = Math.max(1, Math.round((w - 0.3) / 0.8)), cw = (w - 0.34) / n;
      B(0, 0, y0 + 0.1, w, h - 0.1, d, c);
      for (let i = 0; i < n; i++) B(-w / 2 + 0.17 + cw * (i + 0.5), 0.05, y0 + h, cw - 0.04, 0.08, d - 0.22, '#f7f6f2');
      B(0, -d * 0.42, y0 + h, w, 0.36, d * 0.22, c);
      for (const u of [-w / 2 + 0.08, w / 2 - 0.08]) B(u, 0, y0 + h - 0.06, 0.16, 0.24, d * 0.9, c);
      for (const u of [-w / 2 + 0.14, w / 2 - 0.14]) B(u, 0, y0, 0.06, 0.1, d * 0.8, K);
      B(w / 2 - 0.34, -d * 0.2, y0 + h + 0.08, 0.3, 0.26, 0.1, it.c2 || '#f2c35b', 0.25);
      break; }
    case 'bench': {   // ベンチシート：木の座板・緑の座面クッション・黒い金属の脚 2 組と貫
      if (d > w) return flip();
      B(0, 0, y0 + h - 0.12, w, 0.08, d, c); B(0, 0, y0 + h - 0.04, w - 0.08, 0.04, d - 0.08, it.c2 || '#4a86c8');
      for (const u of [-w / 2 + 0.2, w / 2 - 0.2]) B(u, 0, y0, 0.06, h - 0.12, d * 0.8, K);
      B(0, 0, y0 + 0.14, w - 0.4, 0.04, 0.04, K);
      break; }
    case 'lowtable': {   // 低いテーブル：厚い天板・下の棚板・黒い金属の脚 2 組
      if (d > w) return flip();
      B(0, 0, y0 + h - 0.07, w, 0.07, d, c); B(0, 0, y0 + h * 0.3, w - 0.2, 0.03, d - 0.12, '#b88a5c');
      for (const u of [-w / 2 + 0.1, w / 2 - 0.1]) B(u, 0, y0, 0.05, h - 0.07, d * 0.82, K);
      break; }
    case 'magazines': { [c, '#f4efe4', '#4a86c8'].forEach((col, i) => B(i * 0.015, 0, y0 + i * h / 3, w, h / 3, d, col, i * 0.22)); break; }   // 雑誌：3 冊を少しずつ回して重ねる
    case 'tray2': {   // 配線のトレー：底板・両側の縁・白い電源タップ・赤いスイッチ
      const tw = Math.min(0.5, w * 0.6);
      B(0, 0, y0, w, 0.02, d, c); for (const v of [-d / 2 + 0.01, d / 2 - 0.01]) B(0, v, y0, w, h, 0.02, c);
      B(0, 0, y0 + 0.02, tw, 0.05, 0.08, '#fbfbfb'); B(tw / 2 - 0.05, 0, y0 + 0.07, 0.05, 0.015, 0.04, '#d9483b');
      break; }
    case 'pendant': pend(0, 0, h || 2.8, Math.max(1.9, (h || 2.8) - 0.8)); break;   // 吊り下げの照明（h＝吊り元の高さ）
    case 'menuboard': {   // 黒板のメニュー：濃い木の枠・黒い板・緑の見出し・チョークの線 3 本（正面は +v）
      B(0, 0, y0, w, h, 0.04, WD); B(0, 0.012, y0 + 0.05, w - 0.1, h - 0.1, 0.04, K);
      B(0, 0.035, y0 + h - 0.2, w * 0.5, 0.08, 0.01, GREEN);
      for (let i = 0; i < 3; i++) B(-w * 0.08, 0.035, y0 + h * (0.2 + i * 0.17), w * 0.6, 0.03, 0.01, '#f4efe4');
      break; }
    case 'beanshelf': {   // 豆の袋とカップの陳列棚：黒い金属の側枠・木の棚板・緑と茶の袋と札・白いカップの山・黄の缶
      for (const u of [-w / 2 + 0.02, w / 2 - 0.02]) B(u, 0, y0, 0.04, h, d, K);
      for (let k = 0; k * 0.42 < h - 0.3; k++) { const yy = y0 + 0.12 + k * 0.42; B(0, 0, yy, w - 0.08, 0.05, d, '#c98f52');
        B(-w * 0.22, 0, yy + 0.05, w * 0.3, 0.26, d * 0.6, k % 2 ? WD : GREEN); B(-w * 0.22, d * 0.3, yy + 0.12, w * 0.16, 0.1, 0.012, '#f4efe4');
        if (k % 2) C(w * 0.22, 0, yy + 0.05, 0.07, 0.09, 0.22, 6, '#ffffff'); else B(w * 0.22, 0, yy + 0.05, w * 0.28, 0.2, d * 0.6, '#e8b84a'); }
      break; }
    case 'board': case 'screen': M.box(x, y0, z, w, h, d, ry, c); break;
    case 'shelf': { if (it.id === 'commons-cafeteria-beans') return furnDraw(M, { ...it, t: 'beanshelf', ...(d > w ? { w: d, d: w, ry: (ry || 0) + Math.PI / 2 } : {}) }, y, opt);   // コーヒー豆売り場（産地別の袋）
      // 棚：側板・背板・黒い台輪・棚板・張り出した濃い木の天板（中身は shelfFill が入れる）
      if (d > w && (SHELF_GOODS[it.id] || it.id === 'commons-dining-trays')) return flip();   // 購買の島の棚（幅 0.5・奥行き 2 m）は、長い辺を幅にして両面を開ける（回さないと長い面が側板でふさがり、商品が見えなかった）
      for (const u of [-w / 2 + 0.03, w / 2 - 0.03]) B(u, 0, y0, 0.06, h, d, c);
      B(0, 0, y0, w, h, 0.04, '#eef0f2'); B(0, 0, y0, w - 0.1, 0.1, d * 0.9, K);
      for (let k = 1; k < h / 0.45; k++) B(0, 0, y0 + k * 0.45, w - 0.08, 0.05, d - 0.04, '#f7f6f2');
      B(0, 0, y0 + h, w + 0.06, 0.05, d + 0.06, '#b88a5c');
      if (it.id === 'commons-dining-trays') for (let k = 0; k * 0.45 < h - 0.3; k++) { const yy = y0 + (k ? k * 0.45 + 0.05 : 0.1);   // 食堂のトレーと食器の棚：段ごとにトレーの山（木）と白い器の列
        for (const sv of [-1, 1]) { B(-w / 4, sv * 0.12, yy, 0.42, 0.12, 0.3, '#cfa577'); for (let u = 0.12; u < w / 2 - 0.05; u += 0.14) C(u, sv * 0.1, yy, 0.06, 0.045, 0.07, 6, '#ffffff'); } }
      if (SHELF_GOODS[it.id]) {   // 購買・無人購買の棚：両面に、段ごと 15 cm 間隔で目録の商品を順に並べる（品目の数より枠が多い棚は先頭から繰り返す）
        const goods = PROD.filter(g => SHELF_GOODS[it.id].includes(g.category)); let n = 0;
        if (goods.length) for (let k = 0; k * 0.45 < h - 0.3; k++) { const yy = y0 + (k ? k * 0.45 + 0.05 : 0.1);
          for (const sv of [-1, 1]) for (let u = -w / 2 + 0.12; u <= w / 2 - 0.1; u += 0.15) {   // 中央の背板（v = 0）の両面
            const g = goods[n++ % goods.length], [gd, gh, gw] = GOODS_SIZE[g.shape] || GOODS_SIZE.box, v = sv * (d / 2 - 0.04 - gd / 2);
            if (g.shape === 'bottle' || g.shape === 'cup' || g.shape === 'bowl') C(u, v, yy, gd / 2, gd / 2 * (g.shape === 'bottle' ? 0.9 : 1.15), gh, 6, g.color); else B(u, v, yy, gw, gh, gd, g.color); } }
      }
      break; }
    case 'plant': M.cyl(x, y0, z, 0.22, 0.26, 0.4, 8, '#d9d4c9'); M.ball(x, y0 + 0.4 + h * 0.35, z, w * 0.45, c, 1.3); break;
    case 'tree': M.cyl(x, y0, z, 0.12, 0.16, h * 0.5, 6, '#8a6f52'); M.ball(x, y0 + h * 0.65, z, w * 0.6, c, 1.2); break;
    case 'rack': M.box(x, y0, z, w, h, d, ry, c); M.box(x, y0 + h * 0.3, z, w * 0.98, 0.05, d * 1.02, ry, '#7fb6e8'); break;
    case 'bed': {   // ベッド：黒い脚・木の枠・ヘッドボード・マットレス・白い枕・青い掛け布団
      if (d > w) return flip();
      for (const u of [-w / 2 + 0.15, w / 2 - 0.15]) B(u, 0, y0, 0.06, 0.1, d * 0.85, K);
      B(0, 0, y0 + 0.1, w, h - 0.26, d, '#cfa577'); B(-w / 2 + 0.04, 0, y0 + 0.1, 0.08, h + 0.25, d, '#cfa577');
      B(0.03, 0, y0 + h - 0.16, w - 0.1, 0.16, d - 0.08, c);
      B(-w / 2 + 0.32, 0, y0 + h, 0.3, 0.07, d * 0.6, '#ffffff'); B(w * 0.16, 0, y0 + h, w * 0.6, 0.04, d - 0.04, '#5a8fd0');
      break; }
    case 'robot': {   // ロボットアーム：台座・黄の旋回台・柱・橙の関節・腕・手首・つかむ指 2 本・赤い非常停止ボタン
      C(0, 0, y0, 0.45, 0.4, 0.3, 10, '#c9d3da'); C(0, 0, y0 + 0.3, 0.3, 0.3, 0.1, 8, '#e8b84a');
      B(0, 0, y0 + 0.4, 0.2, h * 0.5, 0.2, c); B(0, 0, y0 + 0.4 + h * 0.5, 0.3, 0.26, 0.3, '#f0a35a');
      B(0.36, 0, y0 + 0.46 + h * 0.5, 0.6, 0.14, 0.14, c); B(0.7, 0, y0 + 0.3 + h * 0.5, 0.12, 0.34, 0.12, '#5f6b7a');
      for (const v of [-0.07, 0.07]) B(0.7, v, y0 + 0.12 + h * 0.5, 0.05, 0.18, 0.04, K);
      B(-0.25, 0.25, y0 + 0.3, 0.12, 0.06, 0.12, '#d9483b');
      break; }
    case 'game': {   // 遊戯台：厚い天板・濃い木の幕板・脚。it.game ごとに盤と駒・網・球・操作レバーを載せる
      if (d > w) return flip();
      const g = it.game, T = y0 + h;
      B(0, 0, T - 0.08, w, 0.08, d, c); B(0, 0, T - 0.16, w - 0.12, 0.08, d - 0.12, WD);
      if (w > 1.9) for (const [u, v] of Q4) B(u * (w / 2 - 0.2), v * (d / 2 - 0.16), y0, 0.1, h - 0.16, 0.1, WD);
      else { B(0, 0, y0 + 0.04, 0.1, h - 0.2, 0.1, K); C(0, 0, y0, 0.28, 0.24, 0.04, 8, K); }
      if (g === 'pingpong') { B(0, 0, T, w, 0.004, 0.03, '#ffffff'); B(0, 0, T, 0.02, 0.15, d + 0.1, '#ffffff'); for (const v of [-d / 2 - 0.05, d / 2 + 0.05]) B(0, v, T - 0.06, 0.04, 0.22, 0.04, K); }
      else if (g === 'billiards') { for (const v of [-d / 2 + 0.05, d / 2 - 0.05]) B(0, v, T, w, 0.05, 0.1, WD); for (const u of [-w / 2 + 0.05, w / 2 - 0.05]) B(u, 0, T, 0.1, 0.05, d - 0.2, WD);
        [['#d9483b', 0.3, 0.1], ['#e8b84a', 0.45, -0.12], ['#ffffff', -0.6, 0]].forEach(([col, u, v]) => C(u, v, T, 0.05, 0.03, 0.07, 6, col)); }
      else if (g === 'versus') { for (const s of [-1, 1]) { B(s * w * 0.28, 0, T, w * 0.3, 0.06, d * 0.6, '#3a3f47'); B(s * w * 0.33, -0.06, T + 0.06, 0.025, 0.1, 0.025, '#9aa1aa'); B(s * w * 0.33, -0.06, T + 0.16, 0.07, 0.07, 0.07, '#d9483b'); B(s * w * 0.22, 0.08, T + 0.06, 0.06, 0.025, 0.06, s > 0 ? '#e8b84a' : '#3f6ea8'); } }
      else if (g) {   // chess・shogi・othello：盤と 2 色の駒
        const bw = Math.min(w, d) * 0.62, [bc, p1, p2] = g === 'othello' ? ['#2f7d4f', '#26303f', '#ffffff'] : g === 'shogi' ? ['#e8c08a', '#c98f52', '#c98f52'] : ['#f4efe4', '#26303f', '#ffffff'];
        B(0, 0, T, bw + 0.06, 0.03, bw + 0.06, WD); B(0, 0, T + 0.03, bw, 0.012, bw, bc);
        if (g === 'chess') for (const s of [-1, 1]) B(s * bw / 4, s * bw / 4, T + 0.042, bw / 2, 0.004, bw / 2, '#8a5a36');
        for (const [u, v, col] of [[-0.3, -0.3, p1], [0.1, -0.25, p1], [0.28, 0.3, p2], [-0.12, 0.22, p2]]) C(u * bw, v * bw, T + 0.046, 0.035, g === 'othello' ? 0.035 : 0.02, g === 'othello' ? 0.02 : 0.07, 6, col);
      }
      break; }
    case 'art': for (let k = 0; k < 7; k++) {   // 吊り下げの作品：球・立方体・円錐を、細い線で段違いに吊る
      const a = k * 0.9, ax = x + Math.cos(a) * w * 0.5, az = z + Math.sin(a) * w * 0.5, ay = y0 - k * 0.6, r = 0.35 + (k % 3) * 0.12, col = ['#f2f5f8', '#e8b84a', '#7fb2e5', '#d9483b', '#3fa84e'][k % 5];
      if (k % 3 === 0) M.ball(ax, ay, az, r, col); else if (k % 3 === 1) M.box(ax, ay - r * 0.7, az, r * 1.4, r * 1.4, r * 1.4, a, col); else M.cyl(ax, ay - r, az, r, 0, r * 2, 6, col);
      M.box(ax, ay + r * 0.9, az, 0.02, k * 0.6 + 1, 0.02, 0, '#c0c6cc'); } break;
    case 'plinth': {   // 展示台：広い台座・本体・張り出した天板・正面の札・台ごとに色と形が違う展示物
      const k = Math.abs(Math.round(x * 7 + z * 13)) % 3, T = y0 + h + 0.04, r = Math.min(w, d) * 0.25;
      B(0, 0, y0, w, 0.08, d, '#c3cad2'); B(0, 0, y0 + 0.08, w * 0.88, h - 0.08, d * 0.88, c); B(0, 0, y0 + h, w, 0.04, d, '#ffffff');
      B(0, d * 0.44 + 0.01, y0 + h * 0.6, w * 0.4, 0.12, 0.02, '#26303f');
      if (k === 0) B(0, 0, T, r * 1.6, r * 1.6, r * 1.6, '#7fb2e5', 0.4); else if (k === 1) C(0, 0, T, r, 0, r * 2.2, 6, '#e8b84a'); else M.ball(x, T + r, z, r, '#d9483b');
      break; }
    case 'partition': {   // 仕切り：床から浮かせた板・アルミの上枠・黒い脚 2 つ
      if (d > w) return flip();
      if (it.wall) { B(0, 0, y0, w, h, d, c); B(0, 0, y0 + h - 0.03, w + 0.01, 0.03, d + 0.02, AD.base.silver); break; }   // M67：トイレの区画の壁（床から立つ板）
      B(0, 0, y0 + 0.08, w, h - 0.12, d, c); B(0, 0, y0 + h - 0.04, w + 0.02, 0.04, d + 0.03, '#b9c3cc');
      for (const u of [-w * 0.36, w * 0.36]) B(u, 0, y0, 0.07, 0.08, Math.max(0.3, d * 3), K);
      break; }
    case 'stage': {   // 舞台：張り出した床板・黒い蹴込み・両側の黄の縁・両端の返しのスピーカー
      if (d > w) return flip();
      B(0, 0, y0, w - 0.1, h - 0.06, d - 0.1, K); B(0, 0, y0 + h - 0.06, w, 0.06, d, c);
      for (const v of [-d / 2 + 0.04, d / 2 - 0.04]) B(0, v, y0 + h, w, 0.01, 0.08, '#e8b84a');
      for (const u of [-w / 2 + 0.3, w / 2 - 0.3]) B(u, 0, y0 + h, 0.3, 0.2, 0.36, '#3a3f47');
      break; }
    case 'step': M.box(x, y0, z, w, h, d, ry, c); break;
    case 'ramp': M.box(x, y0 - 0.9, z, w, 0.05, d, ry, c); break;
    case 'pool': M.box(x, y0, z, w, 0.05, d, ry, c); break;
    case 'basin': {   // 水盤・水路（代表の指示 2026-12-07）：石の縁・不透明の水面（palette の水の色）・淡い波の線 3 本。h は縁の高さ
      const rim = 0.16, wy = y0 + Math.max(0.03, h - 0.06);
      for (const [u, v, bw, bd] of [[0, d / 2 - rim / 2, w, rim], [0, -d / 2 + rim / 2, w, rim], [w / 2 - rim / 2, 0, rim, d], [-w / 2 + rim / 2, 0, rim, d]]) B(u, v, y0, bw, h, bd, c || AD.base.ivory);
      B(0, 0, y0, w - rim * 2, wy - y0, d - rim * 2, AD.sub.paleBlue);
      for (const k of [-1, 0, 1]) B(k * w * 0.12, k * (d - rim * 2) * 0.28, wy, (w - rim * 2) * (0.5 - Math.abs(k) * 0.12), 0.012, 0.035, AD.base.white);
      break; }
    case 'waterwall': {   // 水の壁：石の背板・上の吐水口・流れ落ちる水の面（不透明）と縦の白い筋・下の受け皿
      B(0, d / 2 - 0.05, y0, w, h, 0.1, AD.base.silver); B(0, d / 2 - 0.15, y0 + h - 0.12, w + 0.1, 0.12, 0.3, AD.sub.greige);
      B(0, d / 2 - 0.13, y0 + 0.25, w - 0.2, h - 0.37, 0.03, AD.sub.paleBlue);
      for (let i = 0; i < 7; i++) { const u = -w / 2 + 0.25 + i * (w - 0.5) / 6; B(u, d / 2 - 0.15, y0 + 0.3 + (i % 3) * 0.4, 0.03, h - 0.7 - (i % 3) * 0.4, 0.01, AD.base.white); }
      for (const [u, v, bw, bd] of [[0, -d / 2 + 0.05, w, 0.1], [-w / 2 + 0.05, 0, 0.1, d], [w / 2 - 0.05, 0, 0.1, d]]) B(u, v, y0, bw, 0.25, bd, AD.base.ivory);
      B(0, 0, y0, w - 0.2, 0.19, d - 0.2, AD.sub.paleBlue); break; }
    case 'faregate': {   // 入館ゲート（代表の指示 2026-12-08「旧研究所のような入館ゲートをつけて」）。旧研究所（lab/core/building.js の lob）の部品と寸法に合わせる
      // 1 つの item が筐体 1 本。w：通る向き（u）の長さ、d：筐体の厚み、h：高さ（0.95 m）。筐体はシルバー、上面に黒い帯、入る側（-u）の天板に IC カードの読み取り部（水色に光る面）
      // 動く部材（M.extra の Group。userData.tick）：通路側（it.flaps：+v・-v）のガラスのフラップ（開き戸、淡い青の半透明）と、天板の赤と緑のランプ。
      //   近くの人（globalThis.__life.people）が通路の中心から 1.1 m に入ると、ランプが緑になり、フラップが人の進む向きへ 90° 開く（0.35 秒）。離れると閉じて赤に戻る。旧研究所の tickGates と同じ動き
      const lane = it.lane || 1.4, half = lane / 2 - 0.01, hh = h || 0.95;
      B(0, 0, y0, w, hh, d, c || '#e4e9ef'); B(0, 0, y0 + hh, w - 0.1, 0.03, d * 0.8, '#2a3441');
      B(-w / 2 + 0.2, 0, y0 + hh + 0.01, 0.16, 0.04, d * 0.75, '#2a3441'); B(-w / 2 + 0.2, 0, y0 + hh + 0.05, 0.11, 0.012, d * 0.5, '#7fd3ff');
      if (typeof document !== 'undefined') {
        const glass = furnDraw.gateGlass ??= Object.assign(new THREE.MeshLambertMaterial({ color: '#cfeefb', transparent: true, opacity: 0.5, depthWrite: false, emissive: '#bfe6f4', emissiveIntensity: 0.25 }), { userData: { ad: true } });
        const frame = furnDraw.gateFrame ??= Object.assign(new THREE.MeshLambertMaterial({ color: '#e4e9ef' }), { userData: { ad: true } });
        const lampM = new THREE.MeshLambertMaterial({ color: '#e5484d', emissive: '#e5484d', emissiveIntensity: 0.8 }), RED = new THREE.Color('#e5484d'), GRN = new THREE.Color('#2fbf71');
        const g = new THREE.Group(); g.position.set(x, y0, z); g.rotation.y = ry || 0; g.userData.dynamic = true; (M.extra ??= []).push(g);
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.05, 0.12), lampM); lamp.position.set(-w / 2 + 0.06, hh + 0.025, 0); g.add(lamp);
        const fl = (it.flaps || [-1, 1]).map(sv => { const hg = new THREE.Group(); hg.position.set(0, 0.2, sv * d / 2); g.add(hg);
          const m = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.72, half), glass); m.position.set(0, 0.36, sv * half / 2); m.renderOrder = 2; hg.add(m);
          const fr = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.035, half), frame); fr.position.set(0, 0.73, sv * half / 2); hg.add(fr);
          return { hg, sv, f: 0, dir: 1, c: P(0, sv * (d / 2 + lane / 2)) }; });
        let t = 0;
        g.userData.tick = dt => { t += dt; const ppl = globalThis.__life?.people || [], co = Math.cos(ry || 0), sn = Math.sin(ry || 0); let any = false;
          for (const F of fl) { let who = null;
            for (const p of ppl) if (!p.hidden && Math.abs((p.y ?? y0) - y0) < 1.5 && Math.hypot(p.x - F.c[0], p.z - F.c[1]) < 1.1) { who = p; break; }
            if (who && F.f < 0.05) F.dir = ((who.x - F.c[0]) * co - (who.z - F.c[1]) * sn) < 0 ? 1 : -1;   // 人のいる側の反対（進む向き）へ開く
            F.f = Math.max(0, Math.min(1, F.f + (who ? dt : -dt) / 0.35)); const k = F.f * F.f * (3 - 2 * F.f);
            F.hg.rotation.y = F.dir * F.sv * Math.PI / 2 * k; any ||= F.f > 0.05; }
          const c = any ? GRN : RED; if (!lampM.color.equals(c)) { lampM.color.copy(c); lampM.emissive.copy(c); } };
      }
      if (it.sign !== false && typeof document !== 'undefined') {   // 案内板「入館ゲート／社員証をかざしてください」：天板から立つ支柱の上。表と裏の 2 枚で、どちらから来ても読める
        const sv = it.signV || 0, sw = it.signW || 1.3, top = y0 + hh + 1.25;
        for (const v of it.signV ? [0, 2 * sv] : [0]) B(0, v, y0 + hh, 0.04, 1.25 - sw * 0.16, 0.04, AD.base.silver);
        const tex = furnDraw.gateTex ??= (() => { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 160; const g2 = cv.getContext('2d');
          g2.fillStyle = '#1F4E79'; g2.fillRect(0, 0, 512, 160); g2.fillStyle = '#ffffff'; g2.textAlign = 'center'; g2.font = 'bold 66px system-ui,sans-serif'; g2.fillText('入館ゲート', 256, 80);
          g2.font = '36px system-ui,sans-serif'; g2.fillText('社員証をかざしてください', 256, 136); const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; return tx; })();
        const sm = furnDraw.gateMat ??= Object.assign(new THREE.MeshBasicMaterial({ map: tex }), { userData: { ad: true } });
        const [px, pz] = P(0, sv);
        for (const r of [Math.PI / 2, -Math.PI / 2]) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(sw, sw * 160 / 512), sm); pl.position.set(px, top, pz); pl.rotation.y = (ry || 0) + r; (M.extra ??= []).push(pl); }
      }
      break; }
    case 'footbridge': {   // 水路を渡る小さな木の橋：3 枚の板で反りを付け、両側に低い手すり
      for (const [u, hh] of [[-w / 3, 0.12], [0, 0.2], [w / 3, 0.12]]) B(u, 0, y0 + hh, w / 3 + 0.02, 0.06, d, AD.sub.wood);
      for (const v of [-d / 2, d / 2]) { B(0, v, y0 + 0.62, w, 0.05, 0.05, AD.sub.greige); for (const u of [-w / 2 + 0.05, 0, w / 2 - 0.05]) B(u, v, y0 + 0.12, 0.05, 0.5 + (u ? 0 : 0.08), 0.05, AD.sub.greige); }
      break; }
    case 'drape': {   // 吹き抜けの吊り布（代表の指示 2026-12-07）：両端を天井から吊る布の帯。w＝吊り元の間隔、d＝布の幅、h＝垂れの深さ、y0＝吊り元の高さ。懸垂曲線を 14 枚の薄い板で近似する
      const n = 14, k = 2.4 / w, ch = u => (Math.cosh(k * u) - 1) / (Math.cosh(k * w / 2) - 1), yy = u => y0 - h * (1 - ch(u));
      for (let i = 0; i < n; i++) { const ua = -w / 2 + w * i / n, ub = ua + w / n, ya = yy(ua), yb = yy(ub), L = Math.hypot(ub - ua, yb - ya), [px, pz] = P((ua + ub) / 2, 0);
        const m = new THREE.Matrix4().compose(new THREE.Vector3(px, (ya + yb) / 2, pz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry || 0, Math.atan2(yb - ya, ub - ua), 'YXZ')), new THREE.Vector3(L + 0.02, 0.025, d));
        M.addGeo(new THREE.BoxGeometry(1, 1, 1), i % 2 ? c : (it.c2 || c), m); }
      for (const u of [-w / 2, w / 2]) B(u, 0, y0, 0.02, 0.6, 0.02, AD.base.silver);   // 吊り元の線
      break; }
    case 'green': M.box(x, y0, z, w, Math.min(h, opt.greenH ?? h), d, ry, c); break;
    case 'vending': {   // 自動販売機：本体・上の色の帯・商品の窓と 3 段の飲み物・大きなボタン 2 つ・取り出し口
      const f = d / 2 + 0.01;
      B(0, 0, y0, w, h, d, '#f4f6f8'); B(0, 0, y0 + h, w * 1.02, 0.08, d * 1.02, it.c || GREEN);
      B(-w * 0.12, f, y0 + h * 0.36, w * 0.66, h * 0.54, 0.02, '#26303f');
      ['#d9483b', '#e8b84a', '#3f6ea8'].forEach((col, i) => B(-w * 0.12, f + 0.012, y0 + h * (0.4 + i * 0.17), w * 0.56, h * 0.1, 0.02, col));
      B(w * 0.36, f, y0 + h * 0.62, w * 0.14, w * 0.14, 0.04, '#3fa84e'); B(w * 0.36, f, y0 + h * 0.46, w * 0.14, w * 0.14, 0.04, '#e8b84a');
      B(0, f, y0 + h * 0.1, w * 0.6, h * 0.14, 0.03, '#3a3f47');
      break; }
    case 'dock': {   // ロボットの充電台：灰色の台・色の床板・黄の接点 2 本・充電の柱・緑の表示灯
      B(0, 0, y0, w, h * 0.5, d, '#aeb7c1'); B(0, 0.04, y0 + h * 0.5, w * 0.84, h * 0.5, d * 0.78, c);
      for (const u of [-w * 0.2, w * 0.2]) B(u, 0.05, y0 + h, 0.08, 0.015, d * 0.5, '#e8b84a');
      B(0, -d / 2 + 0.09, y0 + h * 0.5, w * 0.5, 0.5, 0.14, '#f4f6f8'); B(0, -d / 2 + 0.17, y0 + h * 0.5 + 0.34, 0.1, 0.08, 0.02, '#3fa84e');
      break; }
    case 'stairs': { const hc = new THREE.Color(c).getHSL({}); stairGeo(M, x, z, Math.cos(ry), -Math.sin(ry), w, d, y0, h, { tread: hc.s > 0.25 && hc.l < 0.8 ? AD.sub.wood : AD.base.white }); } break;   // 階の間の階段（w の向きに上る。木の色の指定は木の踏面。M65）
    // ---- 会議室の備品（M18、代表の指示 2026-12-07）。色は AD だけ。動く部品（スクリーンの布・ブラインドの羽根・カメラの首・スライド・表示灯）は plan-di.js の addMotion が描く
    //      top：吊り元の高さ（床から、梁の下）。y0：床からの下端の高さ
    case 'projector': {   // 天井のプロジェクター：白い箱・正面の墨のレンズ・天井へ伸びる吊り金具
      B(0, 0, y0, w, h, d, AD.base.white); B(0, d / 2 + 0.01, y0 + h * 0.2, 0.11, h * 0.6, 0.03, AD.ink); B(0, -d / 2, y0 + h * 0.3, w * 0.6, 0.03, 0.01, AD.base.silver);
      B(0, 0, y0 + h, 0.05, Math.max(0.1, (it.top || 3.6) - (it.y0 || 0) - h), 0.05, AD.base.silver); B(0, 0, y0 + h, 0.2, 0.025, 0.2, AD.base.silver); break; }
    case 'rollscreen': {   // 電動スクリーンの巻き取りの箱（上端）と吊り金具。布は addMotion が昇降させる
      B(0, 0, y0 + h, w + 0.12, 0.12, d, AD.base.lightGrey); for (const s of [-1, 1]) B(s * (w / 2 + 0.07), 0, y0 + h - 0.02, 0.04, 0.16, d + 0.02, AD.base.silver); break; }
    case 'webcam': B(0, 0, y0, w * 0.7, 0.025, d, AD.ink); break;   // Web カメラの台座（首と本体は addMotion が首振りで描く）
    case 'micpod': {   // 会議用のマイク（スピーカーフォン）：平たい円盤・上面の網・表示の輪。hang のときは天井から吊る
      if (it.hang) B(0, 0, y0 + h, 0.012, Math.max(0.1, (it.top || 3.6) - (it.y0 || 0) - h), 0.012, AD.ink);
      C(0, 0, y0, w / 2, w / 2 * 0.86, h, 14, AD.base.silver); C(0, 0, y0 + h, w / 2 * 0.62, w / 2 * 0.62, 0.008, 12, AD.ink); C(0, 0, y0 + h * 0.45, w / 2 + 0.004, w / 2 + 0.004, 0.01, 14, AD.accent.blue); break; }
    case 'mic': {   // マイク：丸い台・細い首・頭（台の上のマイクとスタンドマイク）
      const br = Math.min(0.14, w / 2); C(0, 0, y0, br, br, 0.025, 10, AD.ink); B(0, 0, y0 + 0.025, 0.014, h - 0.08, 0.014, AD.ink); C(0, 0, y0 + h - 0.06, 0.022, 0.026, 0.06, 8, AD.ink); break; }
    case 'aircon': {   // 壁掛けの空調：白い箱・下の吹き出し口・運転の小さな表示
      B(0, 0, y0, w, h, d, AD.base.white); B(0, d / 2 - 0.02, y0 + 0.03, w * 0.86, 0.05, 0.04, AD.base.silver); B(0, d / 2, y0 + h * 0.62, w * 0.9, 0.01, 0.01, AD.base.lightGrey);
      B(w * 0.38, d / 2 + 0.005, y0 + h * 0.6, 0.03, 0.03, 0.01, AD.accent.blue); break; }
    case 'blind': B(0, 0, y0 + h, w + 0.06, 0.07, d, AD.base.silver); break;   // ブラインドの上の箱（羽根は addMotion が開閉する）
    case 'powerstrip': {   // 机の電源タップ：白い箱・差し込み口 3 つ・スイッチ
      B(0, 0, y0, w, h, d, AD.base.white); for (const u of [-w / 3, 0, w / 3]) B(u - 0.03, 0, y0 + h, 0.035, 0.004, 0.025, AD.ink); B(w / 2 - 0.035, 0, y0 + h, 0.025, 0.006, 0.02, AD.accent.coral); break; }
    case 'grommet': C(0, 0, y0, w / 2, w / 2, 0.006, 10, AD.ink); break;   // 机の配線穴
    case 'cablecover': B(0, 0, y0, w, h, d, AD.base.silver); B(0, 0, y0 + h, w, 0.004, d * 0.35, AD.base.lightGrey); break;   // 床の配線カバー（机から壁のコンセントへ）
    case 'remote': B(0, 0, y0, w, h, d, AD.ink); C(0, -d * 0.3, y0 + h, 0.008, 0.008, 0.004, 6, AD.accent.coral); break;
    case 'postit': {   // 付箋：正方形の紙の並び（色はアクセントとサブ）。抜けを入れて貼った感じにする
      const PC = [AD.accent.gold, AD.sub.paleBlue, AD.accent.coral, AD.sub.sage, AD.base.ivory], nc = Math.max(2, Math.round(w / 0.14)), nr = Math.max(1, Math.round(h / 0.14));
      for (let i = 0; i < nc; i++) for (let j = 0; j < nr; j++) { if ((i * 7 + j * 3) % 5 === 0) continue; const u = -w / 2 + (i + 0.5) * w / nc;
        if (h < 0.05) B(u, -d / 2 + (j + 0.5) * d / nr, y0 + 0.004 * ((i + j) % 3), Math.min(0.08, w / nc * 0.8), 0.004, Math.min(0.08, d / nr * 0.8), PC[(i + 2 * j) % 5]);   // 机の上の束
        else B(u, 0, y0 + (j + 0.5) * h / nr - 0.05, 0.1, 0.1, Math.max(0.012, d), PC[(i + 2 * j) % 5]); }
      break; }
    case 'pens': { C(0, 0, y0, w / 2 * 0.85, w / 2, h * 0.6, 8, AD.sub.greige); [AD.accent.blue, AD.ink, AD.accent.coral].forEach((col, i) => C((i - 1) * 0.018, (i % 2) * 0.012, y0 + 0.02, 0.006, 0.006, h, 5, col)); break; }   // 筆記用具の立て
    case 'papercup': C(0, 0, y0, w / 2 * 0.72, w / 2, h, 10, AD.base.white); C(0, 0, y0 + h * 0.35, w / 2 * 0.86, w / 2 * 0.93, h * 0.3, 10, AD.sub.greige); break;   // 紙コップとグレージュの帯（木の色は木の家具だけ）
    case 'tissue': B(0, 0, y0, w, h, d, AD.base.white); B(0, 0, y0 + h * 0.35, w + 0.006, h * 0.3, d + 0.006, AD.sub.paleBlue); B(0, 0, y0 + h, w * 0.28, 0.03, d * 0.4, AD.base.white); break;
    case 'chairstack': {   // 予備の椅子の積み重ね（4 脚）：銀の脚・淡い青の座面・白の背
      for (const [u, v] of Q4) B(u * 0.2, v * 0.2, y0, 0.03, 0.42, 0.03, AD.base.silver);
      for (let i = 0; i < 4; i++) { B(0, 0.015 * i, y0 + 0.42 + i * 0.07, 0.44, 0.04, 0.42, AD.sub.paleBlue); B(0, -0.2 + 0.015 * i, y0 + 0.46 + i * 0.07, 0.42, Math.min(0.38, h - 0.46 - i * 0.07), 0.03, AD.base.lightGrey); }
      break; }
    case 'cardreader': B(0, 0, y0, w, h, d, AD.base.silver); B(0, d / 2, y0 + h * 0.12, w * 0.72, h * 0.5, 0.006, AD.ink); for (const [u, col] of [[-w * 0.2, READER_LAMP.ok], [w * 0.2, READER_LAMP.ng]]) B(u, d / 2, y0 + h * 0.74, w * 0.22, h * 0.1, 0.008, col); break;   // 入室管理のカード読み取り機（代表の指示 2026-12-08）：銀の筐体・黒い読み取り面・緑と赤の表示灯（+v が廊下側の正面。点灯は readerLamps）
    case 'roomsign': B(0, 0, y0, w, h, d, AD.base.white); B(0, 0, y0 + 0.03, w - 0.05, h * 0.55, d + 0.01, AD.ink); B(0, 0, y0 + h * 0.74, w * 0.7, 0.02, d + 0.01, AD.base.silver); break;   // 予約状況表示（空き・使用中の色は addMotion）
    case 'busylamp': B(0, 0, y0 - 0.02, w + 0.04, h + 0.04, d, AD.base.silver); break;   // 使用中ランプの枠（灯は addMotion）
    case 'meetlight': {   // 机の上の吊り照明：白い薄い箱・下の拡散板・2 本の吊り線
      B(0, 0, y0, w, 0.05, d, AD.base.white); B(0, 0, y0 - 0.006, w * 0.94, 0.006, d * 0.7, AD.base.ivory);
      for (const u of [-w * 0.35, w * 0.35]) B(u, 0, y0 + 0.05, 0.01, Math.max(0.1, (it.top || 3.6) - (it.y0 || 0) - 0.05), 0.01, AD.base.silver); break; }
    case 'acoustic': { B(0, 0, y0, w, h, d, AD.sub.paleBlue); for (let k = 0; k < 5; k++) B(-w / 2 + (k + 0.5) * w / 5, 0, y0 + 0.05, 0.02, h - 0.1, d + 0.01, AD.base.lightGrey); break; }   // 吸音の壁の板
    default: M.box(x, y0, z, w, h, d, ry, c);
  }
}

// ---- オンライン会議ブースの「使用中」の表示灯（点灯・消灯は plan-di.js の照明の担当が userData.busyLamp の印で探して切り替える）
export function busyLamp(it, y) {
  const y0 = y + (it.y0 || 0), sn = Math.sin(it.ry || 0), co = Math.cos(it.ry || 0), v = -it.d / 2 - 0.05;
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.1, 0.03), new THREE.MeshLambertMaterial({ color: AD.ink }));
  m.position.set(it.x + sn * v, y0 + it.h - 0.17, it.z + co * v); m.rotation.y = it.ry || 0;
  m.userData = { busyLamp: true, booth: it.id, on: '#e5534b', off: AD.ink };   // 点灯の赤は意味のある色（使用中）のまま
  return m;
}

// ---- 入室管理のカード読み取り機の表示灯（照明の担当が userData.readerLamp の印で探して点灯・消灯する）。静止の形（case 'cardreader'）の灯の上に重ねる
//   userData：readerLamp＝'ok'（緑・認証成功）か 'ng'（赤・認証失敗）、reader＝読み取り機の id、room＝部屋の id、on・off＝点灯と消灯の色
const READER_LAMP = { ok: '#1f9a55', ng: '#e0101e', off: '#3a4048' };   // 緑と赤は意味のある色（配色の置き換えの対象外）
export function readerLamps(it, y) {
  const y0 = y + (it.y0 || 0), sn = Math.sin(it.ry || 0), co = Math.cos(it.ry || 0), v = it.d / 2 + 0.006;
  return [['ok', -it.w * 0.2], ['ng', it.w * 0.2]].map(([k, u]) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(it.w * 0.22, it.h * 0.1, 0.01), new THREE.MeshLambertMaterial({ color: READER_LAMP.off }));
    m.position.set(it.x + co * u + sn * v, y0 + it.h * 0.79, it.z - sn * u + co * v); m.rotation.y = it.ry || 0;
    m.userData = { readerLamp: k, reader: it.id, room: it.room, on: READER_LAMP[k], off: READER_LAMP.off }; return m; });
}

// ---- 研究員の人形：floors.json の body の寸法。rot は体の正面（+z が 0）
export const LOOK = {
  claude: { c: '#d97757', f: 'opus' }, sonnet: { c: '#e8b84a', f: 'sonnet' }, haiku: { c: '#4fb3c9', f: 'haiku' }, codex: { c: '#f7f6f0', f: 'codex' },
  antigravity: { c: '#f8f8fb', f: 'anti' }, copilot: { c: '#b58ad6', f: 'copilot' }, grok: { c: '#2b2b2b', f: 'grok' }, hr: { c: '#7b4fb0', f: 'human' }, human: { c: '#3b5e8c', f: 'human' },
  guard: { c: '#1f2f5a', f: 'guard' }, cleaner: { c: '#3fb3a0', f: 'cleaner' }, subagent: { c: '#e9a07f', f: 'opus' }, dot: { c: '#5ea8ef', f: 'dot' },
};
function dollDraw(M, who, body, x, y, z, rot, pose) {
  const chef = /^dot-chef-/.test(who), L = chef ? LOOK.dot : (LOOK[who] || LOOK.subagent), b = body[who] || (chef ? body.dot : null) || body.subagent, s = Math.sin(rot), c = Math.cos(rot), sit = pose === 'sit', lie = pose === 'lie';
  const fx = (u, v) => [x + c * u + s * v, z - s * u + c * v];   // u 横・v 前
  const col = L.c, dk = new THREE.Color(col).multiplyScalar(0.75).getHex();
  if (lie) { M.box(x, y + 0.5, z, b.w, 0.35, Math.max(b.h * 0.8, 0.6), rot, col); return; }
  const y0 = y + (sit ? Math.max(0, (b.sh ?? 0.45) - 0.2) : 0) + (L.f === 'anti' ? 0.35 : 0);
  const H = b.h * (sit ? 0.82 : 1);
  switch (L.f) {
    case 'opus': case 'sonnet': case 'haiku': {
      const legH = H * (L.f === 'sonnet' ? 0.45 : L.f === 'haiku' ? 0.2 : 0.3), bh = H - legH;
      M.box(x, y0 + legH, z, b.w * (L.f === 'opus' ? 0.72 : 0.78), bh, b.d, rot, col);
      for (const u of L.f === 'haiku' ? [-0.2, 0.2] : [-0.3, 0.3]) { const [lx, lz] = fx(u * b.w, 0); M.box(lx, y0, lz, 0.1 * b.w + 0.04, legH, 0.12, rot, dk); }
      for (const u of [-0.16, 0.16]) { const [ex, ez] = fx(u * b.w, b.d / 2 + 0.01); M.box(ex, y0 + legH + bh * 0.55, ez, 0.07, 0.11, 0.02, rot, '#111111'); }
      for (const u of [-1, 1]) { const [ax, az] = fx(u * (b.w * 0.36 + 0.07), 0); M.box(ax, y0 + legH + bh * 0.3, az, 0.12, bh * 0.4, 0.14, rot, col); }
      if (who === 'subagent') M.cyl(x, y0 + H, z, 0.22, 0.02, 0.28, 6, '#2f7de1');
      break; }
    case 'codex': M.box(x, y0, z, 0.36, H * 0.6, 0.28, rot, '#f7f6f0'); M.ball(x, y0 + H * 0.78, z, b.w * 0.42, '#5a7ff0', 0.8); { const [ex, ez] = fx(0, 0.25); M.box(ex, y0 + H * 0.75, ez, 0.5, 0.28, 0.04, rot, '#1e2552'); } break;
    case 'anti': M.cyl(x, y0, z, 0.36, 0.06, H * 0.75, 8, '#f8f8fb'); for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + 0.4; M.box(x + Math.cos(a) * 0.8, y0 + H * 0.4, z + Math.sin(a) * 0.8, 0.26, 0.02, 0.34, a, '#fffdf6'); } M.ball(x, y0 + H * 0.95, z, 0.1, '#4285f4'); break;
    case 'copilot': M.ball(x, y0 + H * 0.6, z, b.w * 0.45, col, 0.75); for (const u of [-1, 1]) { const [ex, ez] = fx(u * b.w * 0.45, 0); M.ball(ex, y0 + H * 0.6, ez, 0.16, '#9a6cc0'); } { const [gx, gz] = fx(0, 0.4); M.box(gx, y0 + H * 0.78, gz, 0.6, 0.12, 0.1, rot, '#7fe0f0'); M.box(gx, y0 + H * 0.45, gz, 0.56, 0.3, 0.06, rot, '#1c1c24'); } M.box(x, y0, z, 0.7, 0.18, 0.5, rot, '#5d5d6b'); break;
    case 'grok': M.box(x, y0, z, 0.22, H * 0.45, 0.2, rot, '#2b2b2b'); M.box(x, y0 + H * 0.45, z, 0.34, H * 0.28, 0.24, rot, '#e9e9e9'); M.box(x, y0 + H * 0.74, z, 0.46, H * 0.26, 0.4, rot, '#1a1a1a'); break;
    case 'human': M.box(x, y0, z, 0.3, H * 0.45, 0.22, rot, '#3a3a48'); M.box(x, y0 + H * 0.45, z, b.w * 0.75, H * 0.33, 0.3, rot, col); M.ball(x, y0 + H * 0.88, z, 0.15, '#f1d2b6'); break;
    case 'guard': M.box(x, y0, z, 0.36, H * 0.5, 0.28, rot, '#1f2f5a'); M.box(x, y0 + H * 0.5, z, 0.5, H * 0.3, 0.34, rot, '#f2f4f8'); M.box(x, y0 + H * 0.8, z, 0.42, H * 0.2, 0.36, rot, '#1f2f5a'); break;
    case 'cleaner': M.cyl(x, y0, z, 0.36, 0.34, H * 0.7, 10, '#3fb3a0'); M.ball(x, y0 + H * 0.78, z, 0.26, '#f4f4f4'); break;
    case 'dot':
      M.ball(x, y0 + H * 0.5, z, 0.35, '#5ea8ef');
      // カフェ店員らしい深緑のエプロン（dots の受付でも統一感を保つ）
      { const [ax, az] = fx(0, 0.27), [bx, bz] = fx(0, 0.29), ap = chef ? '#ffffff' : '#86a88b'; M.box(ax, y0 + H * 0.48, az, 0.42, H * 0.42, 0.035, rot, ap); M.box(bx, y0 + H * 0.71, bz, 0.07, H * 0.18, 0.025, rot, '#cfa577'); if (chef) M.cyl(x, y0 + H * 0.5 + 0.33, z, 0.13, 0.16, 0.2, 8, '#ffffff'); }   // エプロン（調理担当は白とコック帽）。向き rot に合わせる
      break;
  }
}
// キャラクター（研究員・AI）を描く。描いた頂点の範囲を M.keep に記録する。キャラクターの色は決まっているため、配色の置き換え（ad-remap.js）はこの範囲を変えない（代表の指示 2026-12-07）
export function doll(M, ...a) { const v0 = M.p.length / 3; dollDraw(M, ...a); (M.keep ??= []).push([v0, M.p.length / 3]); }
