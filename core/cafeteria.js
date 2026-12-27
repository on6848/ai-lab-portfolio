// lab/core/cafeteria.js：カフェテリア（部屋 cafe）の厨房・受け取り口・ベーカリー・ドリンクバー・購買・食器返却口・客席の設備と、人の利用に合わせた動き。
// building.js が、まとめ（材質ごとの結合）の前に buildCafe を呼ぶ。scene.js が毎コマ tickCafe と eatPose を呼ぶ。部品の関数は引数で受け取る（循環の読み込みを増やさない）。
// 動く部品は、箱・円柱・光る箱・湯気の 4 つのインスタンスにまとめる（描画は 4 回）。画面は 1 枚の絵を区画に分けて使い、毎秒 8 回まで描き直す。
// 献立の名前は life-data.json の menu（サーバーが食事を選ぶ元の一覧）から読む。読めないときは絵だけを出す。値段・注文の番号などの架空の数字は出さない。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
const { sin, cos, abs, max, min, floor, PI } = Math, CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;

// cafe-calc:begin（この間の関数は DOM と three.js を使わない。tools/check_cafe.mjs が取り出して検査する）
const SEATS = ['cafe_table', 'cafe_window', 'cafe_counter_seat'];
const FOOD = { 'カレーライス': 'curry', 'オムライス': 'omu', 'サンドイッチ': 'sand', 'パスタ': 'pasta', 'ラーメン': 'ramen', 'カップ麺': 'ramen', '定食': 'set', 'サラダ': 'salad', 'おにぎり': 'onigiri', 'クッキー': 'cookie', '軽食': 'sand' };   // 料理の名前 → 絵の種類
const stationOf = food => /カレー/.test(food || '') ? 2 : /ラーメン|麺|パスタ/.test(food || '') ? 1 : 0;   // 料理 → 厨房の持ち場（0 鉄板、1 麺の釜、2 カレーの鍋）
const specialOf = (hex, n) => n ? Number(BigInt('0x' + hex) % BigInt(n)) : -1;   // 日替わり：life.py の _meal と同じ（日本時間の日付の SHA-1 を、昼の品数で割った余り）
const jstDate = ms => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
// いま設備を使っている人：利用位置に着いて止まっている人だけ。戻り値：利用位置の鍵（場所#枠）→ 人
const cafeUse = chars => { const U = {}; for (const c of chars) { const k = c.rest?.key, p = c.root?.position; if (!k || !p || c.walking || c.hidden || c.dying || Math.hypot(p.x - c.rest.x, p.z - c.rest.z) > 0.6) continue; U[k] = c; } return U; };
// 設備ごとの動かし方。cook＝厨房の 3 つの持ち場（料理の口の前の人と、受け取りの列の人が頼んだ料理）、serve＝受け取りの先頭の人の料理、hot・cold＝列の人の飲み物、eat＝食事中の席 → 料理
const cafeState = (U, hot = ['コーヒー', '紅茶']) => { const A = { cook: [0, 1, 2].map(i => !!U['meal_counter#' + i]), serve: null, hot: false, cold: false, bake: [!!U['snack_corner#0'], !!U['snack_corner#1']], vend: !!U['shop_24h#0'], check: !!U['self_checkout#0'], ret: !!U['tray_return#0'], eat: {} };
  for (const k of ['serve_counter#0', 'serve_counter#1', 'snack_corner#0', 'snack_corner#1']) { const c = U[k], m = c?.life?.menu; if (!c) continue; if (k.startsWith('serve')) { A.cook[stationOf(m?.food)] = true; if (A.serve == null) A.serve = m?.food || ''; } if (m?.drink) hot.includes(m.drink) ? A.hot = true : A.cold = true; }
  for (const k in U) if (SEATS.includes(k.split('#')[0]) && U[k].act === 'eat') A.eat[k] = U[k].life?.menu?.food || '';
  A.sig = [A.cook, A.serve, A.hot, A.cold, A.bake, A.vend, A.check, A.ret].join(); return A; };
// cafe-calc:end

const STEEL = 0xc9d2dc, INK = 0x2a3441, DARK = 0x39435a, TAN = 0xc9a26b, CRUST = 0xe3b579, BUN = 0xe8c48c, BROWN = 0x8a5a3a, RED = 0xe5484d, LEAF = 0x9cc96b, YEL = 0xf2c230, ORG = 0xf08a3c, CREAM = 0xfffaf0, WARM = 0xffd9a0;
const FOODC = { curry: BROWN, omu: YEL, sand: 0xf0d4a9, pasta: ORG, ramen: 0xe8c66a, set: 0xc98a5a, salad: LEAF, onigiri: 0xffffff, cookie: TAN, plate: 0xf0d4a9 };
const anim = [], puffs = [], LV = {}, D = new THREE.Object3D(), COL = new THREE.Color(), W0 = { x: 0, z: 0, rot: 0, c: 1, s: 0 }, FIRE = new THREE.Color(0xffa040), GLOW = new THREE.Color(0xfff0c0); D.rotation.order = 'YXZ';
let BX, CY, GL, ST, TEX, G2, MENU = null, SPECIAL = -1, day = '', HOT, last = '';
const lv = (k, on, dt, up = 3, dn = 1.2) => { const v = LV[k] ?? 0, g = +on; return LV[k] = CALM ? g : v + (g - v) * min(1, dt * (g > v ? up : dn)); };   // 0〜1 へなめらかに近づく値（機械の立ち上がりと止まり）
// インスタンス 1 個を、家具の枠 F（位置と向き）の中の座標に置く。大きさ 0 で隠す
const put = (m, i, F, x, y, z, sx, sy = sx, sz = sx, ry = 0, rx = 0, rz = 0) => { D.position.set(F.x + x * F.c + z * F.s, y, F.z - x * F.s + z * F.c); D.rotation.set(rx, F.rot + ry, rz); D.scale.set(sx, sy, sz); D.updateMatrix(); m.setMatrixAt(i, D.matrix); };
const add = (m, c) => { const i = m.count++; m.setColorAt(i, COL.set(c)); put(m, i, W0, 0, 0, 0, 0); return i; };

// ---- 画面の絵（256×128 の区画。実際の画素は 2 倍）----
const REG = { menu0: [0, 0, 84, 60], menu1: [84, 0, 84, 60], menu2: [168, 0, 84, 60], order: [0, 64, 64, 48], vend: [64, 64, 48, 48], check: [112, 64, 48, 48], drink: [160, 64, 64, 48] };
const px = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const PIC = {   // 料理の絵（32×22）
  plate(g) { px(g, '#fff', 3, 14, 26, 5); px(g, '#fff', 6, 12, 20, 2); px(g, '#d5dde6', 6, 19, 20, 1); },
  curry(g) { PIC.plate(g); px(g, '#fff3dc', 6, 7, 10, 8); px(g, '#8a5a3a', 15, 8, 12, 7); px(g, '#e5484d', 20, 10, 2, 2); px(g, '#f08a3c', 24, 12, 2, 2); },
  omu(g) { PIC.plate(g); px(g, '#f2c230', 7, 7, 18, 8); px(g, '#f2c230', 9, 5, 14, 2); px(g, '#e5484d', 11, 8, 10, 2); px(g, '#9cc96b', 25, 11, 3, 3); },
  sand(g) { PIC.plate(g); px(g, '#f0d4a9', 6, 5, 20, 3); px(g, '#9cc96b', 5, 8, 22, 2); px(g, '#ffb3cf', 6, 10, 20, 2); px(g, '#f0d4a9', 6, 12, 20, 3); },
  pasta(g) { PIC.plate(g); px(g, '#f2c230', 8, 7, 16, 8); px(g, '#f08a3c', 10, 9, 12, 4); px(g, '#e5484d', 13, 7, 3, 2); px(g, '#9cc96b', 18, 6, 3, 2); },
  ramen(g) { px(g, '#e5484d', 3, 10, 26, 5); px(g, '#e5484d', 6, 15, 20, 4); px(g, '#c0392b', 9, 19, 14, 1); px(g, '#e8c66a', 5, 8, 22, 3); px(g, '#ffb3cf', 8, 6, 5, 4); px(g, '#9cc96b', 16, 7, 6, 2); px(g, '#fff', 23, 6, 3, 3); },
  set(g) { px(g, '#c9a26b', 1, 17, 30, 3); px(g, '#fff', 3, 9, 9, 8); px(g, '#fff3dc', 4, 7, 7, 3); px(g, '#8a2f2a', 14, 11, 7, 6); px(g, '#fff', 22, 12, 9, 5); px(g, '#8a5a3a', 23, 9, 6, 4); px(g, '#9cc96b', 28, 10, 3, 3); },
  salad(g) { px(g, '#fff', 4, 12, 24, 5); px(g, '#fff', 7, 17, 18, 2); px(g, '#9cc96b', 6, 6, 20, 7); px(g, '#62c08f', 9, 5, 6, 3); px(g, '#e5484d', 12, 8, 3, 3); px(g, '#f2c230', 19, 7, 3, 3); },
  onigiri(g) { PIC.plate(g); px(g, '#fff', 12, 4, 8, 3); px(g, '#fff', 10, 7, 12, 4); px(g, '#fff', 8, 11, 16, 3); px(g, '#2a3441', 12, 10, 8, 5); },
  cookie(g) { PIC.plate(g); px(g, '#c9a26b', 9, 5, 14, 9); px(g, '#c9a26b', 11, 3, 10, 13); px(g, '#5b3a2a', 12, 6, 2, 2); px(g, '#5b3a2a', 17, 5, 2, 2); px(g, '#5b3a2a', 15, 10, 2, 2); px(g, '#5b3a2a', 19, 11, 2, 2); } };
const pic = (g, k, x, y, s = 1) => { g.save(); g.translate(x, y); g.scale(s, s); (PIC[k] || PIC.plate)(g); g.restore(); };
const tick = (g, x, y) => { px(g, '#6cf08a', x, y + 5, 3, 3); px(g, '#6cf08a', x + 3, y + 8, 3, 3); px(g, '#6cf08a', x + 6, y + 5, 3, 3); px(g, '#6cf08a', x + 9, y + 2, 3, 3); px(g, '#6cf08a', x + 12, y - 1, 3, 3); };   // 済みの印
function draw(t, n, A) { const g = G2, lunch = MENU?.lunch || [], sp = lunch[SPECIAL], rest = lunch.filter(m => m !== sp), k = CALM ? 0 : floor(t / 6) * 2;   // 献立は 6 秒ごとに 2 品ずつ入れ替える
  const items = MENU ? [[sp ? '日替わり' : 'ランチ', sp ?? rest.shift()], ['ランチ', rest[k % rest.length]], ['ランチ', rest[(k + 1) % rest.length]]] : [['', '定食'], ['', 'ラーメン'], ['', 'カレーライス']];
  g.textAlign = 'center'; g.textBaseline = 'middle';
  items.forEach(([label, name], i) => { const x = i * 84, hi = label === '日替わり'; px(g, '#16241c', x, 0, 84, 60); px(g, hi ? '#f2c230' : '#9cc96b', x + 3, 3, 78, label ? 12 : 3); pic(g, FOOD[name], x + 21, label ? 17 : 12, 1.3);
    if (label) { g.fillStyle = '#16241c'; g.font = '700 9px sans-serif'; g.fillText(label, x + 42, 9.5); g.fillStyle = '#fff'; g.font = '700 10px sans-serif'; g.fillText(name, x + 42, 52, 78); } });
  // 受け取り口：先頭の人の料理と、でき上がりまでの棒。人がいない間は 3 つの点
  px(g, '#101820', 0, 64, 64, 48); if (A.serve != null) { const p = LV.serve ?? 0; pic(g, FOOD[A.serve], 12, 68, 1.25); px(g, '#34425a', 6, 101, 52, 5); px(g, '#6cf08a', 6, 101, 52 * p, 5); if (p > 0.95) tick(g, 46, 70); } else for (let i = 0; i < 3; i++) px(g, i === n % 3 ? '#9cc96b' : '#34425a', 20 + i * 10, 85, 5, 5);
  // 無人購買：商品の並びと、買うときの下向きの矢印
  px(g, '#eaf7ff', 64, 64, 48, 48); for (let i = 0; i < 9; i++) px(g, ['#f2c230', '#33b8d6', '#f08a3c', '#9cc96b', '#e5484d'][i % 5], 68 + (i % 3) * 14, 68 + floor(i / 3) * 14, 12, 12);
  if (A.vend) { const y = 70 + (n % 4) * 5; px(g, '#2a3441', 84, y, 8, 12); px(g, '#2a3441', 80, y + 12, 16, 4); px(g, '#2a3441', 84, y + 16, 8, 4); }
  // セルフレジ：待ちの間は縞、支払いの間は読み取りの線と済みの印
  px(g, '#101820', 112, 64, 48, 48); for (let i = 0; i < 9; i++) px(g, A.check ? '#34425a' : '#dfe6ee', 120 + i * 4 - (i % 3 ? 0 : 1), 74, i % 3 ? 2 : 3, 22);
  if (A.check) { px(g, '#e5484d', 116, 76 + (n % 6) * 3, 40, 2); if (n % 12 > 6) tick(g, 128, 82); }
  // ドリンクバー：温かい飲み物と冷たい飲み物。作っている側が光る
  px(g, '#f4ead8', 160, 64, 64, 48); px(g, A.hot ? '#e5484d' : '#c9a26b', 170, 86, 16, 14); px(g, A.hot ? '#e5484d' : '#c9a26b', 186, 89, 4, 7); px(g, '#5b3a2a', 172, 88, 12, 3); if (A.hot) for (let i = 0; i < 2; i++) px(g, '#8a5a3a', 173 + i * 6 + (n + i) % 2, 76 - (n % 3), 2, 6);
  px(g, A.cold ? '#33b8d6' : '#b4c2d0', 198, 82, 14, 18); px(g, A.cold ? '#f08a3c' : '#d9b382', 200, 88, 10, 10); px(g, '#e5484d', 207, 74, 2, 12); if (A.cold) for (let i = 0; i < 2; i++) px(g, '#fff', 201 + i * 5, 95 - (n * 2 + i * 4) % 7, 2, 2);
  TEX.needsUpdate = true; }

export function buildCafe(r, { box, cyl, ico, gF, FT, FR, M, mix, S, C, NW, eq, blob }) {
  const X = r.x, Z = r.z, ac = LEAF, planes = [], panes = [], warm = M(WARM, 0.55);
  const F = id => { const R = FR[id], a = (R.rot || 0) * PI / 180; return { x: R.x, z: R.z, rot: a, c: cos(a), s: sin(a) }; };
  const geoAt = (g, geo, x, y, z, ry = 0, tilt = 0) => { const o = new THREE.Object3D(); o.rotation.order = 'YXZ'; o.position.set(x, y, z); o.rotation.set(tilt, ry, 0); g.add(o); o.updateWorldMatrix(true, false); geo.applyMatrix4(o.matrixWorld); g.remove(o); return geo; };
  const scr = (g, kind, w, h, x, y, z, ry = 0, tilt = 0) => { const p = new THREE.PlaneGeometry(w, h), [u0, v0, uw, vh] = REG[kind], uv = p.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (u0 + uv.getX(i) * uw) / 256, 1 - (v0 + (1 - uv.getY(i)) * vh) / 128); planes.push(geoAt(g, p, x, y, z, ry, tilt)); };
  const pane = (g, w, h, d, x, y, z) => panes.push(geoAt(g, new THREE.BoxGeometry(w, h, d), x, y, z));   // ガラス（最後に 1 つのメッシュへまとめる）
  const inst = (geo, mat, n, cast) => { const m = new THREE.InstancedMesh(geo, mat, n); m.userData.dyn = 1; m.frustumCulled = false; m.castShadow = cast; m.count = 0; S.add(m); return m; };
  BX = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ flatShading: true }), 64, true); CY = inst(new THREE.CylinderGeometry(0.5, 0.5, 1, 12), new THREE.MeshLambertMaterial({ flatShading: true }), 84, true);
  GL = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 24, false); ST = inst(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.4, depthWrite: false }), 72, false); ST.renderOrder = 3;
  // 湯気：n 個の玉が、下から上へ大きくなって消える。lvl は 0〜1 の強さ
  const steam = (Fr, x, y, z, n, h, s, lvl) => { const ids = Array.from({ length: n }, () => add(ST, 0xffffff)); puffs.push({ Fr, x, y, z, h, s, lvl, ids, v: 0 }); };
  const eqU = (fid, id, name, note, h = 1.2) => { const R = FR[fid], q = (R.rot || 0) % 180 !== 0, w = (q ? R.d : R.w) ?? 0.6, d = (q ? R.w : R.d) ?? 0.6; eq(id, name, 'cafe', R.x - w / 2, R.x + w / 2, 0, h, R.z - d / 2, R.z + d / 2, note); };
  const base = (id, h, top = C.wood) => { const R = FR[id], g = gF(id); box(R.w, h, R.d, 0xffffff, 0, 0, 0, g, { r: 0.04 }); box(R.w + 0.06, 0.05, R.d + 0.06, top, 0, h, 0, g, { r: 0.02 }); box(R.w - 0.12, 0.06, 0.02, ac, 0, h * 0.55, R.d / 2 + 0.01, g, { cast: false }); blob(0, 0, 0, R.w + 0.4, R.d + 0.6, g); return g; };   // 天板のあるカウンター（正面の差し色の帯は +z）
  const loaf = (g, x, y, z, c, s = 1, ry = 0) => { const m = ico(0.07 * s, c, x, y + 0.04 * s, z, g, [1.5, 0.75, 1], 0); m.rotation.y = ry; m.castShadow = false; return m; };

  // ===== 厨房（北の壁の中央）：奥が調理台（鉄板・麺の釜・カレーの鍋・炊飯器）、手前がガラス越しの受け渡しの棚と食品サンプル、上が換気フードと献立の電光板 =====
  { const g = gF('cafe.meal_counter'), K = F('cafe.meal_counter');
    box(3.0, 0.84, 1.1, 0xffffff, 0, 0, 0, g, { r: 0.04 }); box(2.9, 0.06, 0.02, ac, 0, 0.48, 0.56, g, { cast: false }); box(3.0, 0.05, 0.64, STEEL, 0, 0.84, -0.23, g, { cast: false }); box(3.06, 0.06, 0.46, C.wood, 0, 0.86, 0.33, g, { r: 0.02 }); blob(0, 0, 0, 3.4, 1.7, g);
    box(3.0, 1.08, 0.04, 0xe8eef2, 0, 0.89, -0.53, g, { cast: false }); for (let i = 1; i < 4; i++) box(3.0, 0.012, 0.045, STEEL, 0, 0.89 + i * 0.27, -0.53, g, { cast: false });   // 奥の白いタイルの壁
    box(3.0, 0.46, 0.62, STEEL, 0, 1.95, -0.24, g, { r: 0.04 }); box(3.04, 0.04, 0.66, 0x8fa0b3, 0, 1.92, -0.24, g, { cast: false }); box(2.8, 0.02, 0.08, WARM, 0, 1.9, -0.05, g, { cast: false, mat: warm });   // 換気フードと手元の灯り
    box(2.96, 0.42, 0.02, INK, 0, 1.97, 0.07, g, { cast: false }); [-0.98, 0, 0.98].forEach((x, i) => scr(g, 'menu' + i, 0.94, 0.38, x, 2.18, 0.083));   // 献立の電光板（3 枚）
    for (const x of [-0.9, 0.9]) { cyl(0.12, 0.12, 0.46, 10, STEEL, x, 2.41, -0.3, g); cyl(0.15, 0.15, 0.03, 10, 0x8fa0b3, x, 2.87, -0.3, g); const h = add(CY, DARK), b = [add(BX, STEEL), add(BX, STEEL)]; let a = x;   // 排気の筒と、回る換気扇（調理中は速い）
      anim.push((t, dt) => { a += dt * (1.5 + 6 * max(LV.c0 ?? 0, LV.c1 ?? 0, LV.c2 ?? 0)); put(CY, h, K, x, 2.93, -0.3, 0.08, 0.06, 0.08); b.forEach((i, k) => put(BX, i, K, x, 2.95, -0.3, 0.3, 0.012, 0.06, a + k * PI / 2)); }); }
    // 鉄板（定食）：焼ける 3 枚が順に返り、へらが動く
    box(0.84, 0.05, 0.5, DARK, -0.95, 0.89, -0.24, g, { cast: false }); for (let i = 0; i < 3; i++) box(0.05, 0.03, 0.05, [LEAF, ORG, LEAF][i], -1.25 + i * 0.3, 0.94, -0.42, g, { cast: false });
    { const pt = [0, 1, 2].map(() => add(CY, BROWN)), sb = add(BX, STEEL), sh = add(BX, INK), heat = add(GL, 0xff8a3c);
      anim.push((t, dt, A) => { const v = lv('c0', A.cook[0], dt), u = (t * 0.6) % 1, k = floor(u * 3), w = (u * 3) % 1, hop = v > 0.3 && w < 0.5 ? sin(w * 2 * PI) : 0;
        pt.forEach((i, j) => put(CY, i, K, -1.17 + j * 0.22, 0.955 + (j === k ? max(0, hop) * 0.12 : 0), -0.2, 0.14, 0.03, 0.14, 0, j === k && hop ? w * 2 * PI : 0));
        const sx = v > 0.3 ? -1.17 + k * 0.22 : -0.62; put(BX, sb, K, sx, 0.975 + (v > 0.3 ? max(0, hop) * 0.1 : 0), -0.06, 0.1, 0.01, 0.12); put(BX, sh, K, sx, 1.02, 0.08, 0.02, 0.02, 0.2, 0, -0.5);
        put(GL, heat, K, -0.95, 0.9, 0.035, 0.8, 0.02 * v * (1 + 0.3 * sin(t * 23)), 0.03); });
      steam(K, -0.95, 1.0, -0.22, 6, 0.8, 0.3, () => LV.c0 ?? 0); }
    // 麺の釜：湯が沸き、2 つのてぼ（麺のざる）が交互に上がる
    cyl(0.27, 0.27, 0.32, 14, STEEL, 0, 0.89, -0.24, g); cyl(0.25, 0.25, 0.012, 14, 0xcfe9f5, 0, 1.2, -0.24, g, { cast: false });
    { const bk = [-1, 1].map(() => [add(CY, 0xaeb8c6), add(CY, 0xe8c66a), add(BX, INK)]), fl = [-1, 0, 1].map(() => add(GL, 0xff8a3c));
      anim.push((t, dt, A) => { const v = lv('c1', A.cook[1], dt); bk.forEach(([b, n, h], j) => { const x = (j ? 1 : -1) * 0.11, y = 1.17 + 0.13 * v * max(0, sin(t * 2.4 + j * PI)); put(CY, b, K, x, y, -0.24, 0.15, 0.14, 0.15); put(CY, n, K, x, y + 0.075, -0.24, 0.12, 0.02, 0.12); put(BX, h, K, x, y + 0.1, -0.05, 0.02, 0.02, 0.26, 0, -0.35); });
        fl.forEach((i, j) => put(GL, i, K, (j - 1) * 0.14, 0.91, 0.045, 0.07, 0.06 * v * (1 + 0.4 * sin(t * 19 + j * 2)), 0.03)); });
      steam(K, 0, 1.25, -0.24, 7, 0.85, 0.34, () => max(0.3, LV.c1 ?? 0)); }
    // カレーの鍋：おたまが鍋の中を回る。隣は炊飯器
    cyl(0.25, 0.22, 0.28, 14, 0xc0392b, 0.82, 0.89, -0.24, g); cyl(0.23, 0.23, 0.012, 14, BROWN, 0.82, 1.16, -0.24, g, { cast: false }); for (const s of [-1, 1]) box(0.07, 0.03, 0.05, INK, 0.82 + s * 0.28, 1.1, -0.24, g, { cast: false });
    box(0.3, 0.24, 0.3, 0xffffff, 1.27, 0.89, -0.26, g, { r: 0.08 }); box(0.2, 0.03, 0.2, STEEL, 1.27, 1.13, -0.26, g, { cast: false }); box(0.1, 0.04, 0.02, ORG, 1.27, 0.97, -0.1, g, { cast: false });
    { const ld = add(BX, STEEL), cp = add(CY, STEEL), fl = [-1, 0, 1].map(() => add(GL, 0xff8a3c));
      anim.push((t, dt, A) => { const v = lv('c2', A.cook[2], dt), a = (LV.stir = (LV.stir ?? 0.6) + dt * 2.4 * v), x = 0.82 + 0.1 * cos(a), z = -0.24 + 0.1 * sin(a); put(CY, cp, K, x, 1.18, z, 0.09, 0.03, 0.09); put(BX, ld, K, x + 0.06 * cos(a), 1.36, z + 0.06 * sin(a), 0.02, 0.36, 0.02, -a, 0, -0.33);
        fl.forEach((i, j) => put(GL, i, K, 0.82 + (j - 1) * 0.13, 0.91, 0.02, 0.07, 0.06 * v * (1 + 0.4 * sin(t * 17 + j * 2)), 0.03)); });
      steam(K, 0.82, 1.2, -0.24, 6, 0.8, 0.3, () => max(0.2, LV.c2 ?? 0)); steam(K, 1.27, 1.18, -0.26, 2, 0.45, 0.12, () => 0.5 * max(LV.c0 ?? 0, LV.c2 ?? 0)); }
    // ガラスの仕切りと、受け渡しの棚の食品サンプル（定食・ラーメン・カレー）
    pane(g, 2.9, 0.42, 0.02, 0, 1.13, 0.11); box(2.94, 0.025, 0.04, STEEL, 0, 1.34, 0.11, g, { cast: false }); for (const x of [-1.45, 1.45]) box(0.03, 0.44, 0.03, STEEL, x, 0.92, 0.11, g, { cast: false });
    { const y = 0.92, z = 0.34; box(0.4, 0.02, 0.28, TAN, -0.95, y, z, g, { cast: false }); cyl(0.065, 0.045, 0.055, 10, 0xffffff, -1.06, y + 0.02, z + 0.04, g); cyl(0.055, 0.055, 0.012, 10, 0xfff3dc, -1.06, y + 0.07, z + 0.04, g, { cast: false }); cyl(0.055, 0.04, 0.05, 10, 0x5b3a2a, -0.92, y + 0.02, z + 0.06, g);
      cyl(0.1, 0.1, 0.012, 12, 0xffffff, -0.9, y + 0.02, z - 0.06, g); box(0.11, 0.03, 0.06, BROWN, -0.92, y + 0.03, z - 0.06, g, { cast: false }); box(0.04, 0.03, 0.04, LEAF, -0.83, y + 0.03, z - 0.08, g, { cast: false });
      cyl(0.14, 0.09, 0.1, 12, RED, 0, y, z, g); cyl(0.125, 0.125, 0.012, 12, 0xe8c66a, 0, y + 0.095, z, g, { cast: false }); cyl(0.035, 0.035, 0.012, 8, 0xffb3cf, -0.05, y + 0.105, z + 0.03, g, { cast: false }); box(0.07, 0.012, 0.03, LEAF, 0.04, y + 0.105, z - 0.04, g, { cast: false }); cyl(0.03, 0.03, 0.014, 8, YEL, 0.05, y + 0.105, z + 0.05, g, { cast: false });
      cyl(0.16, 0.16, 0.015, 14, 0xffffff, 0.95, y, z, g); ico(0.075, 0xfff3dc, 0.9, y + 0.035, z, g, [1, 0.55, 1.2], 0); ico(0.085, BROWN, 1.01, y + 0.025, z, g, [1, 0.4, 1.3], 0);
      for (const x of [-0.5, 0.45, 1.38]) box(0.1, 0.07, 0.012, 0xffffff, x, y, z + 0.14, g, { cast: false }); }   // 札（文字は書かない）
    for (const z of [0.63, 0.73]) box(3.0, 0.025, 0.025, STEEL, 0, 0.76, z, g, { cast: false }); for (const x of [-1.3, 0, 1.3]) box(0.03, 0.03, 0.2, STEEL, x, 0.735, 0.64, g, { cast: false });   // トレーを滑らせるレール
    eqU('cafe.meal_counter', 'meal_counter', '開放型の厨房（定食・麺・カレー）', '鉄板・麺の釜・カレーの鍋が並ぶ。料理の口の前に人が立つか、受け取りの列の人が頼んだ料理に合わせて、その持ち場の火が点き、湯気が強くなる。上の電光板は、昼の献立と日替わり（日付から決まる 1 品）。', 2.9); }

  // ===== 受け取り口（厨房の西隣）：保温の灯り、トレーの山、でき上がりの表示 =====
  { const g = base('cafe.serve', 0.86), P = F('cafe.serve');
    for (const x of [-0.5, 0.5]) box(0.04, 0.72, 0.04, STEEL, x, 0.91, -0.2, g); box(1.08, 0.06, 0.26, STEEL, 0, 1.6, -0.14, g, { r: 0.02 }); box(0.5, 0.36, 0.05, INK, 0, 1.68, -0.2, g, { r: 0.015 }); scr(g, 'order', 0.44, 0.3, 0, 1.86, -0.172);
    for (let i = 0; i < 5; i++) box(0.36, 0.022, 0.26, i % 2 ? C.cyan : 0x8fd0e8, -0.32, 0.91 + i * 0.024, 0.12, g, { cast: false, r: 0.01 }); cyl(0.045, 0.04, 0.1, 8, STEEL, 0.42, 0.91, 0.18, g); for (let i = 0; i < 3; i++) box(0.012, 0.1, 0.012, 0xffffff, 0.4 + i * 0.02, 0.97, 0.18, g, { cast: false });
    cyl(0.05, 0.06, 0.02, 10, 0x8a6f3c, 0.42, 0.91, -0.02, g); ico(0.045, 0xd8b24a, 0.42, 0.95, -0.02, g, [1, 0.8, 1], 1);   // 呼び鈴
    { const lamp = [-0.3, 0, 0.3].map(() => add(GL, 0x7a3a20)), pl = add(CY, 0xffffff), fd = add(CY, BROWN), cu = add(CY, 0xffffff);
      anim.push((t, dt, A) => { const v = lv('serve', A.serve != null, dt, 0.5, 2), s = min(1, v * 3), z = -0.2 + 0.2 * min(1, v * 1.4); if (A.serve != null) CY.setColorAt(fd, COL.set(FOODC[FOOD[A.serve]] ?? FOODC.plate));
        lamp.forEach((i, j) => { put(GL, i, P, (j - 1) * 0.3, 1.585, -0.14, 0.14, 0.03, 0.14); GL.setColorAt(i, COL.set(0x7a3a20).lerp(FIRE, min(1, v * 2) * (0.85 + 0.15 * sin(t * 5 + j)))); });
        put(CY, pl, P, 0.08, 0.92, z, 0.26 * s, 0.015, 0.26 * s); put(CY, fd, P, 0.08, 0.95, z, 0.17 * s, 0.045 * s, 0.17 * s); put(CY, cu, P, 0.26, 0.955, z + 0.08, 0.07 * s, 0.09 * s, 0.07 * s); });
      steam(P, 0.08, 1.0, 0, 2, 0.4, 0.12, () => (LV.serve ?? 0) > 0.6 ? 0.8 : 0); }
    for (const u of Object.values(NW.uses).filter(u => u.place === 'serve_counter')) { box(0.5, 0.008, 0.04, mix(ac, 0xffffff, 0.3), u.x, 0.013, u.z + 0.3, S, { cast: false }); for (const s of [-1, 1]) box(0.09, 0.008, 0.2, mix(ac, 0xffffff, 0.3), u.x + s * 0.1, 0.013, u.z, S, { cast: false }); }   // 列の床の印（足の形）
    eq('serve', '受け取り口（配膳・トレー）', 'cafe', P.x - 0.55, P.x + 0.55, 0, 2.1, P.z - 0.3, P.z + 0.3, '列に並んでトレーを受け取り、予約した食事席へ向かう。先頭に人が立つと保温の灯りが点き、表示にその人の料理の絵と、でき上がりまでの棒が出る。'); }

  // ===== ベーカリー（軽食コーナー。厨房の東隣）：パンのガラスケース、回るケーキ台、オーブン、壁のパンの棚 =====
  { const g = base('cafe.snack', 0.86), B = F('cafe.snack'), BR = [CRUST, BUN, 0xd9b382, 0xcfb08a];
    box(0.76, 0.03, 0.44, TAN, -0.34, 0.91, 0.02, g, { cast: false }); box(0.74, 0.02, 0.2, TAN, -0.34, 1.08, -0.1, g, { cast: false }); pane(g, 0.78, 0.38, 0.48, -0.34, 1.11, 0.02); box(0.8, 0.03, 0.5, TAN, -0.34, 1.3, 0.02, g, { cast: false }); for (const x of [-0.73, 0.05]) for (const z of [-0.21, 0.25]) box(0.025, 0.39, 0.025, TAN, x, 0.91, z, g, { cast: false });
    for (let i = 0; i < 4; i++) { loaf(g, -0.61 + i * 0.18, 0.94, 0.12, BR[i % 4], 1, 0.4); loaf(g, -0.61 + i * 0.18, 1.1, -0.1, BR[(i + 2) % 4], 0.9, -0.3); } for (let i = 0; i < 3; i++) cyl(0.045, 0.045, 0.025, 8, [0xffb3cf, 0x5b3a2a, 0xfff1c9][i], -0.55 + i * 0.2, 0.94, -0.08, g).castShadow = false;
    cyl(0.03, 0.07, 0.1, 8, 0xffffff, 0.24, 0.91, 0.04, g); box(0.3, 0.3, 0.34, DARK, 0.56, 0.91, -0.08, g, { r: 0.03 }); box(0.3, 0.03, 0.34, STEEL, 0.56, 1.21, -0.08, g, { cast: false });   // ケーキ台の脚と、オーブン
    { const tt = add(CY, 0xffffff), ck = add(CY, CREAM), sl = add(BX, 0x5b3a2a), bs = [0, 1, 2, 3].map(() => add(BX, RED)), cl = add(GL, WARM), ow = add(GL, 0x4a2a1a);
      anim.push((t, dt, A) => { const v0 = lv('b0', A.bake[0], dt), v1 = lv('b1', A.bake[1], dt), a = (LV.cake = (LV.cake ?? 0) + dt * (0.5 + 2.2 * v1));
        put(CY, tt, B, 0.24, 1.015, 0.04, 0.26, 0.012, 0.26); put(CY, ck, B, 0.24, 1.065, 0.04, 0.2, 0.09, 0.2, a); put(BX, sl, B, 0.24 + 0.06 * sin(a), 1.066, 0.04 + 0.06 * cos(a), 0.05, 0.092, 0.09, a);
        bs.forEach((i, k) => { const b = a + k * PI / 2 + 0.8; put(BX, i, B, 0.24 + 0.065 * sin(b), 1.125, 0.04 + 0.065 * cos(b), 0.03, 0.03, 0.03, b); });
        put(GL, cl, B, -0.34, 1.285, 0.2, 0.7, 0.015, 0.03); GL.setColorAt(cl, COL.set(0x8a7350).lerp(GLOW, 0.35 + 0.65 * v0));
        put(GL, ow, B, 0.56, 1.06, 0.095, 0.2, 0.14, 0.01); GL.setColorAt(ow, COL.set(0x4a2a1a).lerp(FIRE, v1 * (0.8 + 0.2 * sin(t * 6)))); });
      steam(B, 0.56, 1.26, -0.08, 2, 0.45, 0.13, () => LV.b1 ?? 0); }
    for (const x of [-0.73, 0.73]) box(0.04, 1.3, 0.2, TAN, x, 0.91, -0.2, g); for (let k = 0; k < 2; k++) { const y = 1.6 + k * 0.38; box(1.44, 0.035, 0.22, TAN, 0, y, -0.2, g, { cast: false }); for (let i = 0; i < 7; i++) loaf(g, -0.6 + i * 0.2, y + 0.035, -0.2, BR[(i + k) % 4], 1.15 + 0.2 * ((i + k) % 2), i % 2 ? 0.2 : 1.5); }   // 壁のパンの棚
    eqU('cafe.snack', 'snack_corner', 'ベーカリー（パンと軽食）', 'パンと軽食を売る。深夜の軽食はここで受け取る。ケースの前に人が立つと中の灯りが明るくなり、ケーキ台の前に人が立つとケーキ台が速く回ってオーブンが光る。', 2.3); }

  // ===== ドリンクバー（北の壁の東の端）：エスプレッソの機械、ジュースの機械、ソフトクリームの機械 =====
  { const g = base('cafe.drinkbar', 0.86, STEEL), Q = F('cafe.drinkbar');
    box(0.42, 0.32, 0.34, RED, -0.4, 0.91, -0.04, g, { r: 0.04 }); box(0.44, 0.03, 0.36, STEEL, -0.4, 1.23, -0.04, g, { cast: false }); box(0.34, 0.02, 0.14, STEEL, -0.4, 0.91, 0.17, g, { cast: false }); box(0.34, 0.08, 0.12, STEEL, -0.4, 1.13, 0.16, g, { cast: false }); for (const s of [-1, 1]) { cyl(0.025, 0.025, 0.06, 8, STEEL, -0.4 + s * 0.09, 1.07, 0.17, g); cyl(0.035, 0.03, 0.06, 8, 0xffffff, -0.4 + s * 0.09, 0.93, 0.17, g); } for (let i = 0; i < 3; i++) cyl(0.035, 0.03, 0.06, 8, 0xffffff, -0.52 + i * 0.12, 1.26, -0.06, g);
    [[ORG, -0.04], [LEAF, 0.18]].forEach(([c, x]) => { box(0.2, 0.12, 0.26, DARK, x, 0.91, -0.02, g, { r: 0.02 }); box(0.17, 0.3, 0.2, c, x, 1.03, -0.04, g, { r: 0.02 }); box(0.19, 0.03, 0.22, 0xffffff, x, 1.33, -0.04, g, { cast: false }); box(0.03, 0.05, 0.04, STEEL, x, 1.03, 0.1, g, { cast: false }); });
    box(0.3, 0.56, 0.36, 0xffffff, 0.47, 0.91, -0.04, g, { r: 0.04 }); box(0.2, 0.18, 0.02, DARK, 0.47, 1.1, 0.145, g, { cast: false }); cyl(0.02, 0.02, 0.05, 6, STEEL, 0.47, 1.05, 0.17, g); cyl(0.07, 0.025, 0.14, 8, CRUST, 0.47, 1.47, -0.04, g);
    box(0.5, 0.36, 0.04, INK, 0, 1.62, -0.24, g, { r: 0.015 }); scr(g, 'drink', 0.44, 0.3, 0, 1.8, -0.215); for (const x of [-0.2, 0.2]) box(0.03, 0.72, 0.03, STEEL, x, 0.91, -0.24, g, { cast: false });
    { const drip = [-1, 1].map(() => add(BX, 0x5b3a2a)), lp = add(GL, 0x3a4350), bub = [0, 1].flatMap(j => [0, 1, 2].map(k => [j, k, add(BX, 0xfff3dc)])), sw = [0, 1, 2].map(() => add(BX, CREAM));
      anim.push((t, dt, A) => { const h = lv('hot', A.hot, dt), c = lv('cold', A.cold, dt), a = t * 0.9; drip.forEach((i, j) => put(BX, i, Q, -0.4 + (j ? 1 : -1) * 0.09, 1.03, 0.17, 0.012 * (h > 0.3), 0.08, 0.012));
        put(GL, lp, Q, -0.4, 1.17, 0.135, 0.06, 0.03, 0.01); GL.setColorAt(lp, COL.set(h > 0.3 ? 0x6cf08a : 0x3a4350)); LV.bub = (LV.bub ?? 0) + dt * (0.15 + 0.9 * c);
        for (const [j, k, i] of bub) { const u = (LV.bub + k / 3 + j * 0.17) % 1; put(BX, i, Q, [-0.04, 0.18][j] + (k - 1) * 0.045, 1.06 + u * 0.24, 0.062, 0.022); }
        sw.forEach((i, k) => put(BX, i, Q, 0.47, 1.63 + k * 0.055, -0.04, 0.13 - k * 0.035, 0.055, 0.13 - k * 0.035, a + k * 0.5)); });
      steam(Q, -0.3, 1.0, 0.18, 3, 0.5, 0.12, () => LV.hot ?? 0); }
    eqU('cafe.drinkbar', 'drinkbar', 'ドリンクバー', 'エスプレッソの機械・ジュースの機械・ソフトクリームの機械。受け取りかベーカリーの列にいる人の飲み物が温かければエスプレッソの機械が湯気を出し、冷たければジュースの泡が速くなる。', 2.0); }

  // ===== 給水とカトラリーの台（東の壁沿い）：食事中の人がいる間、給水機の泡が速くなる =====
  { const g = base('cafe.water', 0.86, STEEL), Wt = F('cafe.water'); box(0.26, 0.1, 0.3, DARK, -0.28, 0.91, -0.02, g, { r: 0.02 }); box(0.22, 0.34, 0.24, 0x8fd0e8, -0.28, 1.01, -0.04, g, { r: 0.03 }); box(0.24, 0.03, 0.26, 0xffffff, -0.28, 1.35, -0.04, g, { cast: false }); box(0.03, 0.04, 0.05, STEEL, -0.28, 1.01, 0.11, g, { cast: false });
    for (let i = 0; i < 3; i++) for (let k = 0; k < 2 + i % 2; k++) cyl(0.035, 0.03, 0.07, 8, 0xffffff, 0.0 + (i % 2) * 0.09, 0.91 + k * 0.04, -0.12 + i * 0.1, g).castShadow = false; box(0.32, 0.05, 0.26, TAN, 0.32, 0.91, 0, g, { cast: false }); for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) box(0.015, 0.012, 0.18, STEEL, 0.22 + i * 0.1 + k * 0.02, 0.96, 0, g, { cast: false });
    { const bub = [0, 1, 2].map(() => add(BX, 0xffffff)); let b = 0; anim.push((t, dt, A) => { b += dt * (0.12 + 0.6 * lv('water', Object.keys(A.eat).length > 0, dt)); bub.forEach((i, k) => { const u = (b + k / 3) % 1; put(BX, i, Wt, -0.28 + (k - 1) * 0.05, 1.04 + u * 0.27, 0.082, 0.022); }); }); }
    eqU('cafe.water', 'water', '給水機とカトラリーの台', 'セルフの水・コップ・箸とスプーン。食事中の人がいる間は、給水機の泡が速く上がる。', 1.4); }

  // ===== 購買（西の壁沿い）：飲み物の冷蔵ショーケース、棚（building.js）、24 時間無人購買、セルフレジ =====
  { const g = gF('cafe.fridge'); box(0.8, 1.9, 0.1, DARK, 0, 0, -0.2, g); for (const s of [-1, 1]) box(0.05, 1.9, 0.5, DARK, s * 0.375, 0, 0, g); box(0.8, 0.22, 0.5, DARK, 0, 0, 0, g, { r: 0.03 }); box(0.8, 0.24, 0.5, DARK, 0, 1.66, 0, g, { r: 0.03 }); box(0.7, 1.44, 0.02, 0xeaf7ff, 0, 0.22, -0.14, g, { cast: false, mat: M(0xeaf7ff, 0.5) });
    for (let k = 0; k < 4; k++) { box(0.7, 0.02, 0.3, 0xffffff, 0, 0.22 + k * 0.36, 0, g, { cast: false }); for (let j = 0; j < 6; j++) cyl(0.04, 0.04, 0.2, 6, [YEL, C.cyan, ORG, LEAF, RED, 0xffffff][(j + k * 2) % 6], -0.29 + j * 0.116, 0.24 + k * 0.36, 0.06, g).castShadow = false; }
    pane(g, 0.7, 1.44, 0.02, 0, 0.94, 0.24); box(0.6, 0.1, 0.02, C.cyan, 0, 1.73, 0.255, g, { cast: false, mat: M(C.cyan, 0.8) }); blob(0, 0, 0.2, 1.1, 1.0, g);
    eqU('cafe.fridge', 'fridge', '飲み物の冷蔵ショーケース', '購買の飲み物を冷やす。', 1.9); }
  eqU('cafe.shop_shelf', 'shop_snack', '購買の棚（お菓子・飲料・文房具・研究用品）', '研究所の購買。カフェテリアと同じ部屋にあり、買い物だけでも使える。', 1.7);
  { const g = gF('cafe.shop_24h'), V = F('cafe.shop_24h'); box(0.6, 1.8, 0.5, 0xffffff, 0, 0, 0, g, { r: 0.05 }); box(0.46, 0.74, 0.02, 0xcfe9f5, 0, 0.56, 0.255, g, { cast: false }); box(0.42, 0.16, 0.02, INK, 0, 0.26, 0.255, g, { cast: false });
    for (let k = 0; k < 3; k++) { box(0.44, 0.015, 0.03, STEEL, 0, 0.58 + k * 0.24, 0.265, g, { cast: false }); for (let j = 0; j < 4; j++) box(0.08, 0.15, 0.03, [YEL, C.cyan, ORG, LEAF, RED][(j + k) % 5], -0.16 + j * 0.107, 0.6 + k * 0.24, 0.27, g, { cast: false }); }
    box(0.34, 0.34, 0.02, INK, 0, 1.38, 0.255, g, { cast: false }); scr(g, 'vend', 0.3, 0.3, 0, 1.55, 0.268); blob(0, 0, 0.2, 0.9, 1.0, g);
    { const it = add(BX, YEL), lp = add(GL, 0x3a4350); anim.push((t, dt, A) => { const v = lv('vend', A.vend, dt), u = (t * 0.45) % 1; put(BX, it, V, 0.05, v > 0.3 ? 1.2 - min(1, u * 3) * 0.86 : 0.34, 0.285, 0.09 * (v > 0.3), 0.13, 0.05, 0, 0, u * 4); put(GL, lp, V, 0, 0.47, 0.262, 0.4, 0.03, 0.01); GL.setColorAt(lp, COL.set(v > 0.3 && floor(t * 4) % 2 ? 0x6cf08a : 0x3a4350)); }); }
    eqU('cafe.shop_24h', 'shop_24h', '24 時間無人購買', 'カフェテリアの営業時間外でも使える。人が前に立つと、商品が取り出し口へ落ちる。', 1.8); }
  { const g = base('cafe.checkout', 0.9), Kc = F('cafe.checkout'); box(0.3, 0.012, 0.24, INK, -0.04, 0.95, 0.1, g, { cast: false }); box(0.04, 0.3, 0.04, C.leg, 0, 0.95, -0.2, g); box(0.34, 0.34, 0.04, INK, 0, 1.2, -0.2, g, { r: 0.015 }).rotation.x = -0.25; scr(g, 'check', 0.28, 0.28, 0, 1.37, -0.172, 0, -0.25);
    box(0.14, 0.2, 0.1, 0xcfb08a, 0.16, 0.95, -0.05, g, { cast: false }); { const ln = add(GL, RED); anim.push((t, dt, A) => { const v = lv('check', A.check, dt); put(GL, ln, Kc, -0.04, 0.965, 0.1 + 0.09 * sin(t * 7), 0.26 * (v > 0.3), 0.008, 0.015); }); }
    eqU('cafe.checkout', 'self_checkout', 'セルフレジ', '購買の支払い。人が前に立つと、読み取りの赤い線が動き、画面に済みの印が出る。', 1.6); }

  // ===== 食器返却口（西の壁の南の端）：ベルトコンベアがトレーを食器洗浄機へ運ぶ =====
  { const R = FR['cafe.return'], g = gF('cafe.return'), T = F('cafe.return'); box(1.35, 0.8, 0.7, 0xffffff, 0, 0, 0, g, { r: 0.04 }); box(1.35, 0.05, 0.7, STEEL, 0, 0.8, 0, g, { cast: false }); box(1.3, 0.02, 0.44, DARK, 0, 0.85, 0.02, g, { cast: false }); box(1.2, 0.06, 0.02, ac, 0, 0.44, 0.36, g, { cast: false }); blob(0, 0, 0.1, 1.7, 1.2, g);
    box(0.5, 0.62, 0.68, STEEL, 0.42, 0.85, 0, g, { r: 0.03 }); box(0.02, 0.3, 0.46, INK, 0.165, 0.87, 0.02, g, { cast: false }); box(0.3, 0.03, 0.4, 0x8fa0b3, 0.42, 1.47, 0, g, { cast: false }); for (const z of [-0.28, 0.32]) box(0.84, 0.05, 0.03, STEEL, -0.25, 0.87, z, g, { cast: false });   // 洗浄機と、ベルトの縁
    { const tr = [0, 1, 2].map(() => [add(BX, C.cyan), add(CY, 0xffffff), add(CY, 0xfff3dc)]), bar = [0, 1, 2, 3, 4].map(() => add(BX, 0x55627a)), cur = [0, 1, 2, 3].map(() => add(BX, 0x8fd0e8)), lp = add(GL, 0x3a4350);
      anim.push((t, dt, A) => { const v = lv('ret', A.ret, dt, 3, 0.25), b = (LV.belt = (LV.belt ?? 0.3) + dt * 0.3 * v); let near = 0;
        tr.forEach(([a, p, q], k) => { const x = -0.62 + (b + k * 0.42) % 1.26, s = +(x < 0.3); near = max(near, 1 - min(1, abs(x - 0.12) / 0.2)); put(BX, a, T, x, 0.885, 0.02, 0.3 * s, 0.025, 0.36); put(CY, p, T, x - 0.04, 0.905, 0.05, 0.16 * s, 0.015, 0.16); put(CY, q, T, x + 0.08, 0.92, -0.06, 0.08 * s, 0.05, 0.08); });
        bar.forEach((i, k) => { const x = -0.64 + (b + k * 0.17) % 0.85; put(BX, i, T, x, 0.872, 0.02, 0.02, 0.006, 0.42); });
        cur.forEach((i, k) => { const a = 0.6 * near * v + 0.1 * v * sin(t * 5 + k); put(BX, i, T, 0.15 + 0.13 * sin(a), 1.17 - 0.13 * cos(a), -0.15 + k * 0.115, 0.012, 0.26, 0.1, 0, 0, a); });
        put(GL, lp, T, 0.3, 1.32, 0.345, 0.1, 0.05, 0.01); GL.setColorAt(lp, COL.set(v > 0.3 ? 0x6cf08a : 0x3a4350)); });
      steam(T, 0.42, 1.5, 0, 3, 0.6, 0.18, () => LV.ret ?? 0); }
    eq('tray_return', '食器返却口（ベルトコンベア）', 'cafe', R.x - 0.35, R.x + 0.35, 0, 1.5, R.z - 0.68, R.z + 0.68, '食事の後にトレーと食器を返す。人が前に立つとベルトが動き、トレーが食器洗浄機へ入って、洗浄機から湯気が出る。'); }

  // ===== 客席：丸テーブル 2 卓（小物と吊り照明）、窓際とカウンターの席（building.js）。食事中の席にだけ、料理と湯気が出る =====
  for (const R of FT('cafe.table')) { const g = gF(R.id), st = mix(ac, 0xffffff, 0.45); cyl(0.5, 0.5, 0.05, 16, 0xffffff, 0, 0.5, 0, g); cyl(0.06, 0.06, 0.5, 8, STEEL, 0, 0, 0, g); cyl(0.24, 0.26, 0.03, 12, DARK, 0, 0, 0, g); blob(0, 0, 0, 2.4, 2.4, g);
    for (const a of R.stools.a) { const x = sin(a) * R.stools.r, z = cos(a) * R.stools.r; cyl(0.17, 0.17, 0.06, 10, st, x, 0.4, z, g); cyl(0.03, 0.05, 0.4, 6, STEEL, x, 0, z, g); }
    box(0.07, 0.07, 0.05, STEEL, 0, 0.55, 0.05, g, { cast: false }); box(0.05, 0.085, 0.012, 0xffffff, 0, 0.55, 0.05, g, { cast: false }); for (const s of [-1, 1]) cyl(0.015, 0.015, 0.06, 6, s > 0 ? 0xffffff : DARK, s * 0.03, 0.55, -0.05, g).castShadow = false; cyl(0.025, 0.03, 0.07, 6, 0xcfe9f5, 0.09, 0.55, -0.02, g); ico(0.035, RED, 0.09, 0.66, -0.02, g, [1, 1, 1], 0);   // ナプキン立て・調味料・一輪挿し
    cyl(0.008, 0.008, 0.8, 4, INK, 0, 2.2, 0, g); cyl(0.09, 0.25, 0.2, 12, ac, 0, 2.0, 0, g); cyl(0.1, 0.1, 0.02, 10, WARM, 0, 1.985, 0, g, { mat: warm }); }   // 吊り照明（ほかの部屋と同じく、天井から下がる）
  for (const id of ['cafe.window_bar', 'cafe.counter']) { const R = FR[id]; for (let i = 0; i < 3; i++) { const x = R.x + (i - 1) * 0.55; cyl(0.02, 0.025, 0.06, 6, [0xffffff, DARK, RED][i], x, 1.0, R.z + 0.08, S).castShadow = false; } cyl(0.05, 0.04, 0.07, 8, 0xffffff, R.x + R.w / 2 - 0.15, 1.0, R.z + 0.05, S); ico(0.07, LEAF, R.x + R.w / 2 - 0.15, 1.12, R.z + 0.05, S, [1, 1, 1], 0); }
  for (const u of Object.values(NW.uses).filter(u => SEATS.includes(u.place))) { const d = u.place === 'cafe_table' ? 0.48 : 0.58, y = u.place === 'cafe_table' ? 0.56 : 1.01, Fu = { x: u.x + sin(u.rot) * d, z: u.z + cos(u.rot) * d, rot: u.rot, c: cos(u.rot), s: sin(u.rot) }, pl = add(CY, 0xffffff), fd = add(CY, BROWN), cu = add(CY, ORG);
    anim.push((t, dt, A) => { const f = A.eat[u.key], v = lv(u.key, f != null, dt, 4, 4); if (f != null) CY.setColorAt(fd, COL.set(FOODC[FOOD[f]] ?? FOODC.plate)); put(CY, pl, Fu, 0, y, 0, 0.24 * v, 0.015, 0.24 * v); put(CY, fd, Fu, 0, y + 0.03, 0, 0.16 * v, 0.045, 0.16 * v); put(CY, cu, Fu, -0.17, y + 0.04, 0.02, 0.065 * v, 0.085 * v, 0.065 * v); });
    steam(Fu, 0, y + 0.08, 0, 2, 0.32, 0.09, () => (LV[u.key] ?? 0) > 0.5 ? 0.9 : 0); }

  // ===== 壁と床：旗の飾り、ドリンクバーの上の光るカップの印、配膳の通路のタイル =====
  const flags = (x0, z0, x1, z1, n) => { for (let k = 0; k <= n; k++) { const u = k / n, x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * u, y = 2.56 - 0.16 * sin(u * PI); if (k < n) { const u2 = (k + 1) / n, a = new THREE.Vector3(x, y, z), b = new THREE.Vector3(x0 + (x1 - x0) * u2, 2.56 - 0.16 * sin(u2 * PI), z0 + (z1 - z0) * u2), m = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, a.distanceTo(b), 4), M(INK)); m.position.copy(a).add(b).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize()); S.add(m); }
    if (k && k < n) { const f = box(x0 === x1 ? 0.012 : 0.13, 0.13, x0 === x1 ? 0.13 : 0.012, [ac, YEL, 0xffffff, ORG, C.cyan][k % 5], x, y - 0.16, z, S, { cast: false }); f.rotation[x0 === x1 ? 'x' : 'z'] = PI / 4; } } };
  flags(X + 0.16, Z + 0.8, X + 0.16, Z + 4.5, 14); flags(X + 7.4, Z + 0.16, X + 9.25, Z + 0.16, 8);   // 西の壁（購買の上）と、北の壁の東（ベーカリーとドリンクバーの上）
  ['0011100', '0100010', '0011100', '1111111', '1111101', '1111110', '0111100', '0111100'].forEach((row, a) => [...row].forEach((v, b) => { if (v === '1') box(0.045, 0.045, 0.02, 0, X + 9.38 + b * 0.05, 2.5 - a * 0.05, Z + 0.15, S, { cast: false, mat: M(YEL, 0.8) }); }));   // 湯気の立つカップの印
  for (let i = 0; i < 18; i++) for (let j = 0; j < 3; j++) box(0.4, 0.008, 0.4, (i + j) % 2 ? 0xe8eef2 : 0xf6f8fa, X + 3.0 + i * 0.4, 0.006, Z + 1.0 + j * 0.4, S, { cast: false });   // 配膳の通路の市松のタイル

  // 画面とガラスを、それぞれ 1 つのメッシュにまとめる
  { const c = document.createElement('canvas'); c.width = 512; c.height = 256; TEX = new THREE.CanvasTexture(c); TEX.generateMipmaps = false; TEX.minFilter = THREE.LinearFilter; TEX.colorSpace = THREE.SRGBColorSpace; G2 = c.getContext('2d'); G2.setTransform(2, 0, 0, 2, 0, 0);
    const m = new THREE.Mesh(mergeGeometries(planes), new THREE.MeshBasicMaterial({ map: TEX })); m.userData.dyn = 1; S.add(m);
    const gm = new THREE.Mesh(mergeGeometries(panes), new THREE.MeshBasicMaterial({ color: 0xcff2ff, transparent: true, opacity: 0.26, depthWrite: false })); gm.userData.dyn = 1; gm.renderOrder = 2; S.add(gm); }
  fetch('life-data.json').then(q => q.json()).then(d => { if (Array.isArray(d.menu?.lunch)) { MENU = d.menu; HOT = Object.keys(d.menu.drink_temp || {}).filter(k => d.menu.drink_temp[k] === 'hot'); last = ''; } }).catch(() => { });   // 献立（読めないときは絵だけ）
}

// ---- 毎コマ ----
function special() { const d = jstDate(Date.now()); if (d === day || !MENU) return; day = d; SPECIAL = -1;   // 日替わり：日付が変わったときだけ計算する。SHA-1 を使えない環境では、日替わりの札を出さない
  crypto.subtle?.digest('SHA-1', new TextEncoder().encode(d)).then(b => { SPECIAL = specialOf([...new Uint8Array(b)].map(v => v.toString(16).padStart(2, '0')).join(''), MENU.lunch.length); last = ''; }).catch(() => { }); }
export function tickCafe(t, dt, chars) {
  if (!BX) return; const A = cafeState(cafeUse(chars), HOT || undefined); if (CALM) { t = 1; dt = 0; }
  for (const f of anim) f(t, dt, A);
  for (const p of puffs) { const g = p.lvl(A); p.v = CALM ? g : p.v + (g - p.v) * min(1, dt * 2); p.ids.forEach((i, j) => { const u = (t * 0.45 + j / p.ids.length + abs(p.x)) % 1, s = p.v > 0.03 ? p.s * p.v * sin(u * PI) * (0.6 + 0.8 * u) : 0; put(ST, i, p.Fr, p.x + 0.05 * sin(u * 7 + j), p.y + u * p.h, p.z + 0.04 * cos(u * 5 + j), s); }); }
  for (const m of [BX, CY, GL, ST]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  const n = floor(t * (A.serve != null || A.vend || A.check || A.hot || A.cold ? 8 : 2)), key = n + A.sig + SPECIAL; if (key !== last) { last = key; special(); draw(t, n, A); }   // 画面：動きのある間は毎秒 8 回、無い間は毎秒 2 回
}
// 食事の姿勢：席に着いた人は、手のトレーを消して（料理は卓の上に出る）、右手を口へ運ぶ
export function eatPose(ch, t) { const r = ch.r; if (ch.act !== 'eat' || ch.walking || !r?.armR || !SEATS.includes(ch.rest?.spot)) return; const u = CALM ? 0.5 : max(0, sin(t * 2.1 + (ch.ph || 0)));
  if (r.meal) r.meal.visible = false; r.armR.rotation.x = -0.75 - 0.95 * u; r.armR.rotation.z = -0.25 * u; r.armL.rotation.x = -0.6; if (r.head) r.head.rotation.x = 0.12 + 0.12 * u; }
