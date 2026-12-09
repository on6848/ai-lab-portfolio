// 照明計画（lighting-plan.json）を本館の内部の画面（plan-di.js）に組み込む部品（照明デザイナー、2026-12-07 第 2 段階）
// plan-di.js からは 4 か所で呼ぶ：build（計画の読み込み）・draw（mountLights）・P.tick の 1 秒ごとの点け消し（LS.update）・毎フレーム（LS.tick）
// 方針（design/LIGHTING-DESIGN.md）
//   - 表示している階の器具だけを作る。器具は形の種類ごとの InstancedMesh（makeLightBatch）にまとめ、回転灯・キネティックアート・かごの照明のみ個別に作る
//   - 点け消しは window.__lights（部屋 id → on / desk / off）に従う。desk の部屋は、その人の席のデスクライトだけ点く。共用部は建物に人がいる間は点灯
//   - 天井の器具：屋根を外した俯瞰で宙に浮かないよう、奥の壁（天井まで立つ壁）の梁から 3 m 以内の器具は本体を梁の下へ寄せ、それ以外は本体を描かず光の面だけを描く。
//     ペンダントとシャンデリアは吊り元の線ごと描く
//   - 光の色：発光面は器具の色、床・壁の光の面は lights-kit.js の beamTint（白に近い色）。昼は day で光の面を弱める
import { makeLight, makeLightBatch } from './lights-kit.js';

const hideBeams = g => g.traverse(m => { if (m.renderOrder === 2) m.visible = false; });
export const loadPlan = () => fetch(new URL('../lighting-plan.json', import.meta.url), { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).catch(() => null);
const CEIL = new Set(['ceiling', 'line', 'downlight', 'emergency', 'spot', 'track', 'highbay']);
const SOLO = new Set(['beacon', 'kinetic']);
const pip = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, zi] = p[i], [xj, zj] = p[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
// 光の筋（cone・tube）を省く器具の数の上限（置き値）。tools/perf_probe.mjs の 1 階分の測定（LIGHTING-DESIGN.md「性能」）で決めた
export const CONE_MAX = 400;
const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new URLSearchParams();

// 時間帯（lighting-plan.json の timeOfDay）：sky.js の昼の度合い day と時刻から決める
function period(day) {
  const t = q.get('time'), h = /:/.test(t || '') ? +t.split(':')[0] + +t.split(':')[1] / 60 : new Date().getHours() + new Date().getMinutes() / 60;
  if (day > 0.95) return h < 10 ? 'morning' : 'day';
  if (day > 0.05) return h < 12 ? 'morning' : 'dusk';
  return h >= 23 || h < 5 ? 'late' : 'night';
}

// THREE・root：描く先。plan：lighting-plan.json。D：floors.json。levels：表示中の階。yOff(level)：分解表示の高さのずれ。keep([x,z])：切り出しの範囲。hor：視点の水平の向き。banks：エレベーターのかご（plan-di.js の BANKS）
export function mountLights(THREE, root, { plan, D, levels, yOff, keep = () => true, hor, banks = {}, phone, skipKinetic = /valley|^void-/ }) {
  const hq = D.buildings.find(b => b.id === 'hq'), poly = new Map(), lvOf = new Map();
  const outl = new Map(hq.floors.map(f => [f.level, f.outline])), item = new Map();
  for (const f of hq.floors) for (const o of [...f.rooms, ...f.corridors, ...f.vertical]) { poly.set(o.id, o.poly); lvOf.set(o.id, f.level); (o.items || []).forEach((it, i) => item.set(it.id || `${o.id}#${i}`, it)); }
  const SP = new Map(plan.spaces.map(s => [s.id, s]));
  const T = Object.fromEntries((plan.timeOfDay || []).map(t => [t.id, t]));
  // 奥の壁の辺（外向きの法線が視点と反対を向く辺）。shell と同じ判定
  const backEdges = new Map();
  // 天井まで立つ壁は建物の外周の奥の辺のみ（部屋の間の壁は 1.0 m で切る）。そのため階の外周（outline）の奥の辺に寄せる
  const back = id0 => { const id = lvOf.get(id0); if (backEdges.has(id)) return backEdges.get(id); const p = outl.get(id) || [], n = p.length, cx = p.reduce((a, q) => a + q[0] / n, 0), cz = p.reduce((a, q) => a + q[1] / n, 0), o = [];
    for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2; let nx = b[1] - a[1], nz = -(b[0] - a[0]); { const L0 = Math.hypot(nx, nz) || 1; if (pip(p, mx + nx / L0 * 0.3, mz + nz / L0 * 0.3)) { nx = -nx; nz = -nz; } }
      if (nx * hor[0] + nz * hor[1] < 0 && Math.hypot(b[0] - a[0], b[1] - a[1]) > 1) { const L = Math.hypot(nx, nz); o.push({ a, b, nx: nx / L, nz: nz / L }); } }
    backEdges.set(id, o); return o; };
  const KITLAMP = new Set(['lamp', 'floorlamp', 'shelflight']);   // kit.js が本体を描く照明の家具。計画の器具は光の面のみ足す
  const snap = (f) => { let best = null, bd = 3; for (const e of back(f.space)) { const dx = e.b[0] - e.a[0], dz = e.b[1] - e.a[1], L2 = dx * dx + dz * dz, t = Math.max(0.1, Math.min(0.9, ((f.x - e.a[0]) * dx + (f.z - e.a[1]) * dz) / L2)), px = e.a[0] + dx * t, pz = e.a[1] + dz * t, d = Math.hypot(f.x - px, f.z - pz);
    if (d < bd) { bd = d; best = { x: px - e.nx * 0.3, z: pz - e.nz * 0.3, ry: -Math.atan2(dz, dx) }; } } return best; };

  const list = [], meta = [], solo = [], BN = new Map(), FY = new Map(hq.floors.map(f => [f.level, f.y]));
  // 光の面の数の上限（部屋・廊下ごと。置き値 2026-12-08）：PC 8・スマートフォン 3。デスクライトと作業灯は人がいる席だけ点くため数えない
  const CAP = phone ? 3 : 8, LIFT = 0.17;   // LIFT：床と同じ高さの光の面を床の上面（床の板 0.15 m）より上げ、床との重なりのちらつきを防ぐ
  for (const f of plan.fixtures) {
    const s = SP.get(f.space); if (!s || s.building !== 'hq' || !levels.includes(s.level) || !keep([f.x, f.z])) continue;
    if (f.type === 'elevator' && banks[f.space.replace(/-\d+$/, '')]) continue;   // かごの照明はかごに付ける（下）
    if (f.type === 'kinetic' && skipKinetic.test(f.space)) continue;              // 研究の谷には 1f-atrium.js のキネティックアートがある
    const dy = yOff(s.level), o = { drop: Math.max(0, f.y - f.beam.surfaceY), len: f.len, tilt: f.tilt, r: f.r || 1, ty: f.beam.surfaceY - f.y, dist: f.dist, color: f.color };
    const it = { type: f.type, x: f.x, y: f.y + dy, z: f.z, ry: f.ry, o }, fy = FY.get(s.level) ?? 0;
    if (Math.abs(f.beam.surfaceY - fy) < 0.05 && Math.abs(f.y - fy) >= 0.05) { o.drop = Math.max(0, o.drop - LIFT); o.ty += LIFT; }   // 床に落ちる面を床の上へ
    if (Math.abs(f.y - fy) < 0.05) it.y += 0.15;                                                       // 床置きの器具（フロアランプ・読書灯）を床の上面に載せる
    if (!['desk', 'task'].includes(f.type)) { const nb = (BN.get(f.space) || 0) + 1; BN.set(f.space, nb); if (nb > CAP) it.beam = false; }
    if (f.host && KITLAMP.has(item.get(f.host)?.t)) it.body = false;
    else if (CEIL.has(f.type)) { const b = snap(f); if (b) it.bodyAt = { x: b.x, y: f.y + dy, z: b.z, ry: f.type === 'line' || f.type === 'ceiling' || f.type === 'track' ? b.ry : f.ry }; else it.body = false; }
    if (SOLO.has(f.type)) { const L = makeLight(THREE, f.type, o); L.group.position.set(it.x, it.y, it.z); L.group.rotation.y = f.ry || 0; root.add(L.group); solo.push({ L, f, s }); continue; }
    list.push(it); meta.push({ f, s });
  }
  const noCone = !q.has('cone');   // 光の筋（cone・tube）は、屋根を外した俯瞰では床の上の白い三角の面に見えたため描かない（地下 1 階の比較画像で確認）。?cone=1 で描く   // ?cone=1：光の筋を必ず描く（測定用）
  const B = makeLightBatch(THREE, list, { noCone, flatOnly: true }); root.add(B.group);   // flatOnly：床・机に落ちる面だけ（壁の面と天井の高さの面は宙に浮くため）
  // かごの照明：エレベーターのかご（evCar の Group）の天井に付ける。かごが着いて扉が開いている間は 0.9、移動中は 0.5
  const cars = [];
  for (const [id, b] of Object.entries(banks)) for (const c of b.cars || []) { const fr = b.kind === 'freight', L = makeLight(THREE, 'elevator', { drop: fr ? 2.3 : 2.2, color: fr ? '#f7f7f3' : '#fff8f0' });
    L.group.position.set(0, fr ? 2.3 : 2.2, 0); L.group.scale.set(fr ? 1 : 0.72, 1, fr ? 1 : 0.6); c.g.add(L.group); cars.push({ L, c, id }); }

  let last = new Map(), people = [];
  const near = (x, z, m, y) => people.some(p => Math.hypot(p.x - x, p.z - z) < m && (p.y == null || Math.abs(p.y - y) < 2));   // y：器具の階の床の高さの目安
  // 1 秒ごと：部屋の状態・人の位置・時刻から各器具の on・level・day を決め、変わった器具だけ set する
  function update({ lights = {}, occupancy = {}, anyone = true, day = 1, persons = [] } = {}) {
    people = persons; const P = T[period(day)] || { indoorBase: 1 }, kBase = P.indoorBase ?? 1, ev = q.has('emergency'), evt = q.has('event');
    const dark = day < 0.5, dusk = day < 0.85;
    const decide = (f, s) => {
      const room = s.kind === 'room' || s.kind === 'terrace', rs = room ? (lights[s.id] || 'off') : (anyone ? 'on' : 'off'), n = typeof occupancy[s.id] === 'object' ? occupancy[s.id].n : (occupancy[s.id] || 0);
      const machineRoom = ['server', 'mech', 'industrial'].includes(s.klass), meeting = ['meeting', 'present'].includes(s.klass) && n >= 2;   // 会議中：会議・発表の部屋に 2 人以上（置き値の規則）
      const w = f.when; let on = false, k = 1;
      if (f.type === 'exit') on = true;                                   // 誘導灯は常時（消防法施行令 26 条）
      else if (w === 'emergency') on = ev;
      else if (w === 'event') on = evt;
      else if (w.startsWith('desk:')) on = (rs === 'on' || rs === 'desk') && near(f.x, f.z, 1.4, f.y - 0.8);   // その席に人がいるデスクライトのみ
      else if (rs === 'desk') on = false;                                 // 1 人の部屋：その人のデスクライトだけ（代表の指示）
      else if (w === 'always') on = room ? (rs === 'on' || machineRoom) : true;
      else if (w === 'occupied') on = rs === 'on';
      else if (w === 'night') on = rs === 'on' && dark;
      else if (w === 'dusk-night') on = rs === 'on' && dusk;
      else if (w === 'meeting') on = rs === 'on' && meeting;
      else if (w.startsWith('machine:')) on = rs === 'on' || machineRoom;  // 装置は人がいる間と、機械室・サーバー室では常時稼働
      if (f.dim === 'meeting' && meeting) k = 0.3;
      return { on, level: Math.min(1, f.level * k * (f.when === 'emergency' || f.type === 'exit' ? 1 : kBase)), day, beam: room ? rs === 'on' || rs === 'desk' : anyone };   // beam：光の面は人がいる部屋（と建物に人がいる間の共用部）だけ
    };
    meta.forEach(({ f, s }, i) => { const st = decide(f, s), key = `${st.on}|${st.level.toFixed(2)}|${day.toFixed(2)}`; if (last.get(i) === key) return; last.set(i, key); B.set(i, { ...st, color: f.color }); });
    B.flush(); B.showBeams(day < 0.6, day);   // 昼は光の面を出さない（外光で十分）。器具の本体と発光面だけ
    for (const o of solo) { const st = decide(o.f, o.s); o.on = st.on; o.L.set({ ...st, color: o.f.color }); hideBeams(o.L.group); }   // 回転灯・キネティックアートの加算合成の面は室内では出さない
    for (const c of cars) c.L.set({ on: true, level: ['open', 'dwell', 'close'].includes(c.c.st) ? 0.9 : 0.5, day });
    return { lit: [...last.values()].filter(v => v.startsWith('true')).length, total: meta.length };
  }
  // 毎フレーム：回転灯とキネティックアートの動き、かごの到着での明るさ
  let ct = 0;
  function tick(t) { for (const o of solo) if (o.on) o.L.update(t); if (t - ct > 0.25) { ct = t; for (const c of cars) { const lv = ['open', 'dwell', 'close'].includes(c.c.st) ? 0.9 : 0.5; if (c.lv !== lv) { c.lv = lv; c.L.set({ on: true, level: lv }); } } } }
  const stats = { fixtures: list.length + solo.length + cars.length, batch: list.length, solo: solo.length, cars: cars.length, draws: B.draws + solo.length * 4 + cars.length * 4, noCone };
  window.__lightsPlan = stats;
  return { update, tick, stats };
}

// ---- 都市（plan-d.js）：lighting-plan.json の site: の空間（本館の外・住宅・商店・水辺・データセンター・広場・駅）の器具
// props.js（統括）の街灯 lamp と 3 m 以内で重なる街灯は、props.js が本体と光だまりを描くため作らない（LIGHT:f10）
export function mountSite(THREE, scene, { plan, props = [], phone, night }) {
  const SP = new Map(plan.spaces.map(s => [s.id, s])), lamps = props.filter(p => p.type === 'lamp');
  const list = [], meta = [], solo = [];
  for (const f of plan.fixtures) {
    const s = SP.get(f.space); if (!s || s.kind !== 'site') continue;
    if (f.type === 'street' && lamps.some(p => Math.hypot(p.x - f.x, p.z - f.z) < 3)) continue;
    const o = { drop: Math.max(0, f.y - f.beam.surfaceY), len: f.len, tilt: f.tilt, r: f.r || 1, ty: f.beam.surfaceY - f.y, dist: f.dist, color: f.color };
    if (SOLO.has(f.type)) { const L = makeLight(THREE, f.type, o); L.group.position.set(f.x, f.y, f.z); L.group.rotation.y = f.ry || 0; scene.add(L.group); solo.push({ L, f }); continue; }
    list.push({ type: f.type, x: f.x, y: f.y, z: f.z, ry: f.ry, o }); meta.push(f);
  }
  const B = makeLightBatch(THREE, list, { noCone: true }); scene.add(B.group);   // 都市の全景では光の筋を省く（性能）
  // 光の面（床の円・水面の輪・投光器の壁の面・扇形）は ?lights=1 のときだけ出す。既定では器具の本体と発光面だけ（2026-12-08：スマートフォンの夜の全景で、白い破片・大きな三角に見えたため）
  const SB = q.get('lights') === '1';
  let lastDay = -1;
  function update(day) {
    if (Math.abs(day - lastDay) < 0.02) return; lastDay = day;
    const on = f => f.when === 'always' || f.type === 'exit' || (f.when === 'dusk-night' && day < 0.85) || (f.when === 'night' && day < 0.5) || (f.when === 'event' && q.has('event')) || (f.when === 'emergency' && q.has('emergency')) || (f.when.startsWith('machine:') && day < 0.85);
    meta.forEach((f, i) => B.set(i, { on: on(f), level: f.level, color: f.color, day })); B.flush(); B.showBeams(SB && day < 0.95);
    for (const o of solo) { o.on = on(o.f); o.L.set({ on: o.on, level: o.f.level, color: o.f.color, day }); if (!SB) hideBeams(o.L.group); }
  }
  update(night ? 0 : 1);
  let t1 = 0;
  function tick(t) { if (t - t1 > 1) { t1 = t; update(window.__sky?.state?.day ?? (night ? 0 : 1)); } for (const o of solo) if (o.on) o.L.update(t); }   // LIGHT:m1（時刻で点け消し）
  window.__lightsSite = { fixtures: list.length + solo.length, draws: B.draws + solo.length * 4 };
  return { update, tick };
}
