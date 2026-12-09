// D 案の材質のテクスチャ（代表の指示 2026-12-08）。正本は ../materials.json（家具の種類 × 部位 → 材質、床の用途 → 床材）
// 作り：画像ファイルを使わず、決まった種の乱数で明暗の模様（1 チャンネル）を計算し、模様の種類ごとに 1 層の配列テクスチャ（DataArrayTexture）にまとめる
//   描画の回数は増えない：頂点の属性 tuv ＝（u, v, 層 + 0.25 + 明暗の幅）。材質（MeshLambertMaterial）は 1 つのまま、頂点色に明暗（1 ± 幅）を掛ける
//   頂点色は変えない。照明の点け消し（頂点色の塗り直し）と配色の置き換え（ad-remap.js）は、頂点色だけを書き換えるので共存する
//   キャラクター（kit.js の doll が M.keep に記録した頂点の範囲）は幅 0 にする
// ?mat=0 で止める（直す前との比較用。属性も付けない）
import * as THREE from 'three';

const OFF = typeof location !== 'undefined' && new URLSearchParams(location.search).get('mat') === '0';
// 表が読めないとき（共有版が materials.json を配っていないときなど）は、模様なしで今までどおり描く
export const MT = OFF ? { materials: {}, furniture: {}, floor: {} } : await fetch(new URL('../materials.json', import.meta.url), { cache: 'no-store' }).then(r => r.json()).catch(() => ({ materials: {}, furniture: {}, floor: {} }));

// ---- 模様（u, v は 0〜1 で繰り返す。戻り値は -1〜1 の明暗）
const h2 = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// 格子 fx × fy の値ノイズ（端でつながる）
const sn = (u, v, fx, fy, s) => { const x = u * fx, y = v * fy, x0 = Math.floor(x), y0 = Math.floor(y), tx = x - x0, ty = y - y0, sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty), g = (i, j) => h2((x0 + i) % fx, (y0 + j) % fy, s);
  return ((g(0, 0) * (1 - sx) + g(1, 0) * sx) * (1 - sy) + (g(0, 1) * (1 - sx) + g(1, 1) * sx) * sy) * 2 - 1; };
const fr = x => x - Math.floor(x), W = Math.PI * 2;
const KIND = {
  wood: (u, v) => 0.6 * sn(u, v, 3, 40, 1) + 0.4 * sn(u, v, 6, 90, 2),                                   // 家具の木：u の向きに流れる木目
  plank: (u, v) => { const r = Math.floor(v * 16), x = fr(u + h2(r, 0, 3)), fv = fr(v * 16);              // フローリング：16 段 × 2 枚、段ごとに継ぎ目をずらす
    return fv < 0.09 || fr(x * 2) < 0.012 ? -1 : 0.55 * (h2(r, Math.floor(x * 2), 4) * 2 - 1) + 0.25 * sn(u, v, 4, 128, 5) + 0.2; },
  deck: (u, v) => { const r = Math.floor(v * 8), fv = fr(v * 8);                                           // デッキ：8 段、板の間に隙間
    return fv < 0.11 ? -1 : fr(u + h2(r, 1, 6)) < 0.008 ? -0.8 : 0.45 * (h2(r, 0, 6) * 2 - 1) + 0.3 * sn(u, v, 3, 96, 7) + 0.25; },
  tilecarpet: (u, v) => { const i = Math.floor(u * 2), j = Math.floor(v * 2), fu = fr(u * 2), fv = fr(v * 2), d = (i + j) % 2;   // 50 cm 角 × 4 枚、市松に 90 度回して敷く
    return Math.min(fu, fv) < 0.03 ? -1 : (d ? 0.3 : -0.3) + 0.3 * Math.sin(W * (d ? fu : fv) * 20) + 0.2 * sn(u, v, 64, 64, 8) + 0.1; },
  carpet: (u, v) => 0.6 * sn(u, v, 24, 24, 9) + 0.4 * sn(u, v, 64, 64, 10),
  terrazzo: (u, v) => { const N = 20, x = u * N, y = v * N, cx = Math.floor(x), cy = Math.floor(y); let p = 0.15 * sn(u, v, 8, 8, 11);   // 石の粒：格子ごとに 1 粒（半分の格子に置く）
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const gx = (cx + i + N) % N, gy = (cy + j + N) % N; if (h2(gx, gy, 12) > 0.5) continue;
      const dx = x - (cx + i + h2(gx, gy, 13)), dy = y - (cy + j + h2(gx, gy, 14)); if (dx * dx + dy * dy < (0.25 + 0.3 * h2(gx, gy, 15)) ** 2) p = (h2(gx, gy, 16) > 0.4 ? -1 : 1) * (0.5 + 0.5 * h2(gx, gy, 17)); }
    return p; },
  vinyl: (u, v) => u < 0.006 ? -1 : 0.5 * sn(u, v, 48, 48, 18) + 0.3 * sn(u, v, 6, 6, 19),                // 長尺シート：薄い斑点と溶接の継ぎ目
  concrete: (u, v) => Math.min(u, v) < 0.004 ? -1 : 0.6 * sn(u, v, 5, 5, 20) + 0.3 * sn(u, v, 16, 16, 21) + 0.1 * sn(u, v, 96, 96, 22),
  tile: (u, v) => { const fu = fr(u * 2), fv = fr(v * 2); return Math.min(fu, fv) < 0.04 ? -1 : 0.3 * (h2(Math.floor(u * 2), Math.floor(v * 2), 23) * 2 - 1) + 0.25; },
  grass: (u, v) => 0.6 * sn(u, v, 32, 32, 24) + 0.4 * sn(u, v, 12, 48, 25),
  weave: (u, v) => { const o = (Math.floor(u * 8) + Math.floor(v * 8)) % 2;                                // 織り目：縦糸と横糸の 8 × 8 の市松
    return 0.45 * Math.cos(W * (o ? v : u) * 8) + (o ? 0.25 : -0.25) + 0.25 * sn(u, v, 32, 32, 26); },
  leather: (u, v) => 0.7 * sn(u, v, 12, 12, 27) + 0.3 * sn(u, v, 40, 40, 28),
  hairline: (u, v) => 0.7 * sn(u, v, 2, 48, 29) + 0.3 * sn(u, v, 4, 128, 30),                              // ヘアライン：u の向きの細い筋
  glass: (u, v) => sn(fr(u + v), 0, 6, 1, 31),                                                             // ガラス：斜めの薄い筋
  speckle: (u, v) => 0.5 * sn(u, v, 32, 32, 32) + 0.5 * sn(u, v, 8, 8, 33),
};
const LAYER = Object.keys(KIND);

// 材質の番号（0＝模様なし）と、番号 → { 層, 1/実寸, 幅 }
const NAMES = Object.keys(MT.materials), ID = Object.fromEntries(NAMES.map((n, i) => [n, i + 1]));
const INFO = [null, ...NAMES.map(n => { const m = MT.materials[n], L = LAYER.indexOf(m.tex); return L < 0 || !m.amp ? null : { z: L + 0.25 + Math.min(0.45, m.amp), s: 1 / m.size }; })];
export const matId = name => ID[name] || 0;

// ---- 床材：部屋（か廊下 corr）→ { id, color（木の床だけ色を持つ） }
export function floorMat(o, f, corr) {
  const F = MT.floor, fit = F.byFit?.[o.fitType];
  const name = F.byRoom?.[o.id] ?? (corr ? F.byKind?.[o.kind] ?? F.byKind?.corridor : ((o.outdoor || f?.outdoor) && F.outdoor?.[o.use]) || (typeof fit === 'object' ? fit[o.use] ?? fit['*'] : fit) || F.byUse?.[o.use]);
  return { name, id: matId(name), color: MT.materials[name]?.floorColor };
}
// ---- 家具：描いた部位（pr＝各部位の最初の頂点の番号、end＝最後の次）に、表の材質の番号を書く
export function paintFurniture(k, pr, end, it) {
  const F = MT.furniture, e = F[it.t + ':' + (it.style || (it.webmeet ? 'webmeet' : ''))] ?? F[it.t] ?? F['*']; if (!e || !pr.length) return;
  const spec = typeof e === 'string' ? { all: e } : e, n = pr.length, ids = new Array(n).fill(matId(spec.all));
  for (const [key, name] of Object.entries(spec.parts || {})) { const [a, b = a] = key.split('..').map(Number), i0 = a < 0 ? n + a : a, i1 = b < 0 ? n + b : b; for (let i = Math.max(0, i0); i <= Math.min(n - 1, i1); i++) ids[i] = matId(name); }
  pr.forEach((v, i) => k.fill(ids[i], v, pr[i + 1] ?? end));
}
// ---- 頂点の属性 tuv。u：頂点ごとの (u, v)（m）、k：頂点ごとの材質の番号、keep：キャラクターの頂点の範囲
export function tuvOf(u, k, n, keep = []) {
  if (OFF || !NAMES.length) return null;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < Math.min(n, k.length); i++) { const m = INFO[k[i]]; if (m) { a[i * 3] = u[i * 2] * m.s; a[i * 3 + 1] = u[i * 2 + 1] * m.s; a[i * 3 + 2] = m.z; } }
  for (const [v0, v1] of keep) a.fill(0, v0 * 3, v1 * 3);
  return new THREE.Float32BufferAttribute(a, 3);
}
// 頂点の位置と法線から (u, v)（m）を決める（箱以外の形と、床の板）：面の向きで世界座標の 2 軸を選ぶ
export const planarUV = (px, py, pz, nx, ny, nz) => { const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz); return ay >= ax && ay >= az ? [px, pz] : ax >= az ? [pz, py] : [px, py]; };

// ---- テクスチャ（最初に使うときに 1 回だけ作る）。スマートフォン（指で操作する画面）は 1 辺 256、ほかは 512。15 層 × 512² ＝ 393 万画素（2048² の 94 %）
let TEX = null;
function tex() {
  if (TEX) return TEX; const t0 = performance.now();
  const N = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches ? 256 : 512, data = new Uint8Array(N * N * LAYER.length), row = new Float32Array(N * N);
  LAYER.forEach((kd, L) => { const f = KIND[kd]; let sum = 0;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) sum += row[y * N + x] = f((x + 0.5) / N, (y + 0.5) / N);
    const mean = sum / (N * N), o = L * N * N;   // 平均を 0 にそろえる：遠くで模様が平均されたとき、面の明るさが元の色のまま変わらない（白が灰色に濁らない）
    for (let i = 0; i < N * N; i++) data[o + i] = Math.max(0, Math.min(255, Math.round(127.5 + (row[i] - mean) * 127.5))); });
  TEX = new THREE.DataArrayTexture(data, N, N, LAYER.length);
  Object.assign(TEX, { format: THREE.RedFormat, type: THREE.UnsignedByteType, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, unpackAlignment: 1, needsUpdate: true });
  if (typeof window !== 'undefined') window.__matTex = { size: N, layers: LAYER.length, ms: Math.round(performance.now() - t0) };   // 作るのにかかった時間（確認用）
  return TEX;
}
// ---- 材質に明暗の掛け算を足す（three.js の標準の Lambert のまま。頂点色を掛けた直後に 1 行だけ足す）
// 材質の型を Lambert の派生に差し替える：配色の置き換え（ad-remap.js）が材質を clone() しても、派生の型のまま複製されて模様が残る（インスタンスに付けた onBeforeCompile は clone() で消える）
class Textured extends THREE.MeshLambertMaterial {
  onBeforeCompile(s) { s.uniforms.mtTex = { value: tex() };
    s.vertexShader = 'attribute vec3 tuv;\nvarying vec3 vTuv;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvTuv = tuv;');
    s.fragmentShader = 'uniform mediump sampler2DArray mtTex;\nvarying vec3 vTuv;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n{ float mtL = floor(vTuv.z); diffuseColor.rgb *= 1.0 + (texture(mtTex, vec3(vTuv.xy, mtL)).r * 2.0 - 1.0) * max(0.0, vTuv.z - mtL - 0.25); }'); }
  customProgramCacheKey() { return 'mt'; }
}
export function patch(m) {
  if (OFF || !NAMES.length || !m || Object.getPrototypeOf(m) !== THREE.MeshLambertMaterial.prototype) return m;
  Object.setPrototypeOf(m, Textured.prototype); m.needsUpdate = true;
  return m;
}
// ---- 都市の側（Batch でまとめた形）：色の表（palette.js の MAT の名前 → 材質）で、その色の頂点に材質を付ける。配色の置き換えの前に呼ぶ
export function texturize(mesh, table) {
  if (OFF || !NAMES.length || !mesh) return mesh;
  const g = mesh.geometry, P = g.attributes.position.array, Nn = g.attributes.normal.array, C = g.attributes.color.array, n = P.length / 3, a = new Float32Array(n * 3), c = new THREE.Color();
  const by = new Map(Object.entries(table).map(([hex, name]) => [c.set(hex).getHex(), INFO[matId(name)]]));
  for (let i = 0, o = 0; i < n; i++, o += 3) { const m = by.get(c.setRGB(C[o], C[o + 1], C[o + 2]).getHex()); if (!m) continue;
    const [u, v] = planarUV(P[o], P[o + 1], P[o + 2], Nn[o], Nn[o + 1], Nn[o + 2]); a[o] = u * m.s; a[o + 1] = v * m.s; a[o + 2] = m.z; }
  g.setAttribute('tuv', new THREE.Float32BufferAttribute(a, 3)); patch(mesh.material);
  return mesh;
}
