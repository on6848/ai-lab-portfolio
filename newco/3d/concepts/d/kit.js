// D 案の共通の道具（非公開）。全ての区域の部品は K を受け取り、決まった束（Batch）に形を足す。束は材質ごとに 1 回で描く
// 区域の担当はこのファイルを変えない。足りない道具は自分のファイルの中に作る
import * as THREE from 'three';
import { Batch, M, rng } from '../../renewal/campus.js';
import { slab as slabG, flat as flatG } from '../c/geo.js';
import { VIEWS } from './site.js';

export { Batch, M, rng };

export function makeKit({ night, view, phone }) {
  const box3 = VIEWS[view] || null, all = typeof location !== 'undefined' && new URLSearchParams(location.search).has('dumpall');   // dumpall：spots.js を作るため、全区域の細部を登録する
  const A = [];  // 光のたまり（頂点色つきの形の並び）
  const K = {
    THREE, night, view, phone,
    fine: !!box3 || all,           // ズームした視点か（細部を作るか）
    G: new Batch(),         // 不透明の形（昼夜とも描く）
    R: new Batch(),         // 不透明で水面に映る大きな形（研究棟・コア・人工樹木などの輪郭のみ。三角形は 2 倍になる）
    GC: new Batch(),        // ガラス（研究・公共・データセンター）。夜は淡い青白く光る
    GW: new Batch(),        // ガラス（住宅・商店・カフェ）。夜は電球色に光る
    L: new Batch(),         // 夜だけ描く発光面（窓の明かり・照明器具の光る面・足元灯の帯）。水面にも映る
    rand: rng(7), zone: 'site',
    props: [], people: [], trees: [], spots: [], paths: [], ticks: [], objects: [],
    // ズームした視点の範囲（余白 m を足す）の中か。全景では常に false
    near(x, z, m = 8) { return all || !!box3 && x > box3[0] - m && x < box3[2] + m && z > box3[1] - m && z < box3[3] + m; },
    // ---- 形の道具（B は束）
    box(B, x, z, w, d, y0, y1, ry, col) { return B.add(new THREE.BoxGeometry(w, y1 - y0, d), col, M(x, (y0 + y1) / 2, z, ry || 0)); },
    cyl(B, x, z, r0, r1, y0, y1, seg, col) { return B.add(new THREE.CylinderGeometry(r1, r0, y1 - y0, seg), col, M(x, (y0 + y1) / 2, z)); },
    slab(B, poly, holes, y0, y1, col) { return B.add(slabG(poly, holes || [], y0, y1), col); },
    flat(B, poly, holes, y, col) { return B.add(flatG(poly, holes || [], y), col); },
    beam(B, ax, az, bx, bz, y0, y1, w, col) { return B.beam(ax, az, bx, bz, y0, y1, w, col); },
    // 3 次元の線分 a→b（[x,y,z]）に沿う幅 w・厚さ t の板（斜路・傾いた橋）
    seg(B, a, b, w, t, col) {
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], h = Math.hypot(dx, dz), g = new THREE.BoxGeometry(Math.hypot(h, dy), t, w);
      g.rotateZ(Math.atan2(dy, h)); g.rotateY(-Math.atan2(dz, dx)); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return B.add(g, col);
    },
    // 折れ線 pts（[x,y,z] の並び）に沿う板
    ribbon(B, pts, w, t, col) { for (let i = 1; i < pts.length; i++) K.seg(B, pts[i - 1], pts[i], w, t, col); },
    // a→b の階段（踏面の段の高さ rise）。全景では段を省いて斜めの板 1 枚にする
    stairs(B, a, b, w, col, rise = 0.3) {
      const dy = b[1] - a[1], n = Math.max(1, Math.round(Math.abs(dy) / rise));
      if (!K.near((a[0] + b[0]) / 2, (a[2] + b[2]) / 2, 20)) { K.seg(B, a, b, w, 0.3, col); return; }
      const dx = (b[0] - a[0]) / n, dz = (b[2] - a[2]) / n, L = Math.hypot(dx, dz), ry = -Math.atan2(dz, dx);
      for (let i = 0; i < n; i++) { const y = a[1] + dy * (i + (dy > 0 ? 1 : 0)) / n; K.box(B, a[0] + dx * (i + 0.5), a[2] + dz * (i + 0.5), L + 0.02, w, Math.min(y, a[1] + dy * i / n) - 0.25, y, ry, col); }
    },
    // 手すり（pts は [x,y,z]、y は床の高さ）。ズームの範囲だけ作る
    rail(B, pts, col, h = 1.05) {
      if (!pts.length || !K.near(pts[0][0], pts[0][2], 30)) return;
      K.ribbon(B, pts.map(p => [p[0], p[1] + h, p[2]]), 0.08, 0.08, col);
      let d = 0; for (let i = 0; i < pts.length; i++) { if (i) d += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]); if (i === 0 || i === pts.length - 1 || d > 2.4) { d = 0; K.cyl(B, pts[i][0], pts[i][2], 0.04, 0.04, pts[i][1], pts[i][1] + h, 4, col); } }
    },
    // ---- 夜の光（昼は何もしない）
    // 地面・床の光のたまり：中心が col、縁が 0 の円（加算合成）。k は明るさ 0〜1
    pool(x, y, z, r, col, k = 0.55) { if (!night) return; const g = new THREE.CircleGeometry(r, r > 6 ? 14 : 8).rotateX(-Math.PI / 2).translate(x, y + 0.04, z).toNonIndexed(); A.push([g, new THREE.Color(col).multiplyScalar(k), 'radial', [x, z, r]]); },
    // 縦の光の筋（幹・柱・壁を下から照らす）：下が col、上が 0 の開いた円筒（加算合成）
    uplight(x, y, z, r, h, col, k = 0.5) { if (!night) return; const g = new THREE.CylinderGeometry(r, r, h, 8, 1, true).translate(x, y + h / 2, z).toNonIndexed(); A.push([g, new THREE.Color(col).multiplyScalar(k), 'vertical', [y, h]]); },
    // 壁面を照らす光（中心 x,y,z、幅 w、高さ h、向き ry）：下が明るい平面（加算合成）
    wash(x, y, z, w, h, ry, col, k = 0.4) { if (!night) return; const g = new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0).applyMatrix4(M(x, y, z, ry)).toNonIndexed(); A.push([g, new THREE.Color(col).multiplyScalar(k), 'vertical', [y, h]]); },
    // ---- 小物・人・木の登録（描画は props.js と plan-d.js がまとめて InstancedMesh で行う）
    // type：lamp（街灯 4 m）・bollard（足元灯 0.9 m）・bench・planter（植木鉢）・bike（自転車）・parasol（パラソルと机と椅子 2 脚）・sign（立て看板）・cafeTable（机と椅子 2 脚）・crate（店先の商品の箱）・flowerBox（花の台）
    prop(type, x, y, z, ry = 0, opt = {}) { K.props.push({ type, x, y, z, ry, zone: K.zone, ...opt }); },
    // 研究員（約 1.6 m）。pose：stand・sit・walk。walk は path（[x,y,z] の並び）と speed（m/秒）を持つ。talk：立ち話の向き合いは ry で合わせる
    person(x, y, z, o = {}) { K.people.push({ x, y, z, pose: 'stand', ry: 0, zone: K.zone, ...o }); },
    // 植栽の木。kind：round（丸い木）・tall（細長い木）・blossom（花木）。s は大きさの倍率（1 ≒ 高さ 6 m）
    tree(x, y, z, s = 1, kind = 'round') { K.trees.push({ x, y, z, s, kind }); },
    // 研究員が使う場所（spots.js へ入る）。kind は common-d2.md の一覧。seats：[{x,y,z,rot,pose}]（y は床、rot は体の正面 atan2(dx,dz)）
    spot(kind, seats, o = {}) { K.spots.push({ kind, zone: K.zone, seats, gaze: null, talk: null, hold: null, source: null, ...o }); },
    // 歩ける道（spots.js の PATHS へ入る）。pts：[[x,y,z],...]、type：walk・stairs・ramp・bridge・skywalk・door
    path(pts, type = 'walk') { K.paths.push({ pts, type, zone: K.zone }); },
    tick(fn) { K.ticks.push(fn); },
    add(obj) { K.objects.push(obj); return obj; },
    // 光のたまりの形を 1 つにまとめる
    _glowMesh() {
      if (!A.length || !/[?&]pools=1/.test(globalThis.location?.search || '')) return null;   // 2026-12-08：夜の都市の全景は地面を昼の 8 割で描くため、加算合成の光のたまり・光の筋が白い多角形の破片に見えた。?pools=1 のときだけ出す
      const n = A.reduce((s, [g]) => s + g.attributes.position.count, 0), pos = new Float32Array(n * 3), col = new Float32Array(n * 3); let o = 0;
      for (const [g, c, kind, p] of A) {
        const P = g.attributes.position.array, k = g.attributes.position.count; pos.set(P, o * 3);
        for (let i = 0; i < k; i++) {
          const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
          const f = kind === 'radial' ? Math.max(0, 1 - Math.hypot(x - p[0], z - p[1]) / p[2]) ** 1.6 : Math.max(0, 1 - (y - p[0]) / p[1]) ** 1.4;
          col.set([c.r * f, c.g * f, c.b * f], (o + i) * 3);
        }
        o += k;
      }
      const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); bg.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const m = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      m.renderOrder = 3; return m;
    },
  };
  return K;
}
