// 空の表示（旧研究所と D 案で共用）：日の出・日の入り・天気に合わせて、背景・環境光・太陽の向きを変え、雨と雪を降らせる。
// 日の出・日の入りは東京（北緯 35.68°・東経 139.77°）の日付から計算する実際の値。天気は city.py の架空の天候（/api/city の weather）。
// 確認用の URL：?time=HH:MM（時刻を固定）・?wx=clear|cloudy|rain|snow（天気を固定）。node lab/core/sky.js で自己検査
const rad = Math.PI / 180, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), sm = t => t * t * (3 - 2 * t);
// 日の出・日の入り（その地の時刻、分）。大気差を含めた高度 -0.833° で判定する（NOAA の略算式。誤差は数分）
export function sunTimes(date = new Date(), lat = 35.68, lon = 139.77, tz = 9) {
  const N = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(date.getFullYear(), 0, 0)) / 864e5);
  const B = 2 * Math.PI * (N - 81) / 364, eot = 9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B);
  const dec = 23.44 * rad * Math.sin(2 * Math.PI * (284 + N) / 365);
  const w = Math.acos(clamp((Math.sin(-0.833 * rad) - Math.sin(lat * rad) * Math.sin(dec)) / (Math.cos(lat * rad) * Math.cos(dec)), -1, 1)) / rad;
  const noon = 720 - 4 * (lon - 15 * tz) - eot;
  return { rise: noon - 4 * w, set: noon + 4 * w, noon };
}
const DIM = { clear: 1, cloudy: 0.86, rain: 0.74, snow: 0.88 };
// ある時刻（分）の空：day＝昼の度合い 0〜1（日の出・日の入りの前後 40 分でなめらかに変わる）、warm＝朝焼け・夕焼けの度合い、
// arc＝太陽が東から西へ動く割合 0〜1、dim＝天気による明るさの係数
export function skyAt(min, sun, wx = 'clear') {
  const T = 40, day = sm(clamp((min - (sun.rise - T / 2)) / T)) * sm(clamp(((sun.set + T / 2) - min) / T));
  const warm = Math.max(0, 1 - Math.min(Math.abs(min - sun.rise), Math.abs(min - sun.set)) / 55) * (wx === 'clear' ? 1 : 0.35);
  return { day, warm, arc: clamp((min - sun.rise) / (sun.set - sun.rise)), dim: DIM[wx] ?? 1, night: day < 0.5 };
}
const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : new Map();
export const nowMin = () => { const m = /^(\d{1,2}):(\d{2})$/.exec(q.get('time') || ''); if (m) return +m[1] * 60 + +m[2];
  const d = new Date(Date.now() + (new Date().getTimezoneOffset() + 540) * 6e4); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; };   // 日本の時刻
// 画面に付ける。o：scene・hemi・sun（DirectionalLight）・center [x,y,z]・dist（太陽までの距離）・area [x0,z0,x1,z1]（雨と雪の範囲）・top（降り始めの高さ）
//   skip [x0,z0,x1,z1]（屋内。降らせない範囲）・bgMats（背景と同じ色にする材質を返す関数）
//   skip は [x0,z0,x1,z1] か (x, z) => bool（D 案の都市の本館など、形が四角でない建物）。屋根はある前提で、表示の都合で外しているだけ
//   nightBg（夜の背景色）・nightK（夜の屋外の明るさの係数。背景と地面の板 bgMats に効く）
//   indoorK（夜の屋内の明るさ。昼の何割か。代表の指示 2026-12-07「夜でも研究所の内部が主役」）：与えると、環境光 hemi は屋内の照明として扱い、
//     太陽が沈んで減る分を hemi で補って、昼の indoorK 倍の明るさを残す。色も月の青に寄せない。与えないときは従来どおり nightK で全体を暗くする
//   返り値の tick(dt 秒) を毎フレーム呼ぶ
export function attachSky(THREE, o) {
  const C = s => new THREE.Color(s), base = { bg: o.scene.background.clone(), hemi: o.hemi.intensity, hs: o.hemi.color.clone(), hg: o.hemi.groundColor.clone(), sun: o.sun.intensity, sc: o.sun.color.clone() };
  const NB = C(o.nightBg || '#1b2740'), WARM = C('#ffd9b0'), MOON = C('#b9c8ff'), GREY = C('#dfe4ea'), nk = o.nightK ?? 0.5, [cx, cy, cz] = o.center, D = o.dist;
  let wx = q.get('wx') || 'clear', sunT = sunTimes(), last = -1, acc = 0, st = skyAt(nowMin(), sunT, wx);
  const [x0, z0, x1, z1] = o.area, top = o.top, n = o.drops ?? 900, pos = new Float32Array(n * 6), sp = new Float32Array(n);
  const K = o.skip, inK = typeof K === 'function' ? K : (x, z) => K && x > K[0] && x < K[2] && z > K[1] && z < K[3];   // skip：屋内の範囲。雨と雪を降らせない
  for (let i = 0; i < n; i++) { let x, z, c = 0; do { x = x0 + Math.random() * (x1 - x0); z = z0 + Math.random() * (z1 - z0); } while (inK(x, z) && ++c < 20); pos[i * 6] = pos[i * 6 + 3] = x; pos[i * 6 + 2] = pos[i * 6 + 5] = z; pos[i * 6 + 1] = Math.random() * top; sp[i] = 0.7 + Math.random() * 0.6; }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const rain = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#8fb4d8', transparent: true, opacity: 0.35 }));
  const snow = new THREE.Points(geo, new THREE.PointsMaterial({ color: '#ffffff', size: o.flake ?? 3, sizeAttenuation: false, transparent: true, opacity: 0.9 }));
  rain.frustumCulled = snow.frustumCulled = false; rain.visible = snow.visible = false; rain.name = 'sky-rain'; snow.name = 'sky-snow'; o.scene.add(rain, snow);
  const pull = async () => { if (q.get('wx')) return; try { const r = await fetch((window.LAB_API_BASE || '') + '/api/city', { cache: 'no-store' }); if (!r.ok) return; const w = (await r.json()).weather; wx = (nowMin() < 720 ? w.am : w.pm) || 'clear'; } catch (_) { } };
  pull(); setInterval(pull, 600e3);
  function tick(dt = 0.016) {
    const min = nowMin();
    if (Math.abs(min - last) > 0.25 || performance.now() - acc > 2000) { last = min; acc = performance.now(); sunT = sunTimes(); st = skyAt(min, sunT, wx);
      const k = st.day, L = (nk + (1 - nk) * k) * (0.6 + 0.4 * st.dim);
      o.scene.background.copy(NB).lerp(wx === 'clear' ? base.bg : base.bg.clone().lerp(GREY, 0.6), k).lerp(WARM, st.warm * 0.35);
      for (const m of o.bgMats?.() || []) m.color.copy(o.scene.background);   // 地面の板など、背景と同じ色にする材質
      o.sun.intensity = base.sun * (0.18 + 0.82 * k) * st.dim * (wx === 'clear' ? 1 : 0.6); o.sun.color.copy(MOON).lerp(base.sc, k).lerp(WARM, st.warm * 0.7);
      if (o.indoorK == null) { o.hemi.intensity = base.hemi * L; o.hemi.color.copy(MOON).lerp(base.hs, k).lerp(WARM, st.warm * 0.4); }
      else { const hn = Math.max(base.hemi * 0.5, o.indoorK * (base.hemi + 0.6 * base.sun) - 0.6 * o.sun.intensity);   // 屋内：太陽の減った分を補う（上向きの面の太陽の寄与を約 0.6 とみなす）
        o.hemi.intensity = hn + (base.hemi - hn) * k; o.hemi.color.copy(base.hs).lerp(MOON, 0.04 * (1 - k)).lerp(WARM, st.warm * 0.2); }
      // 太陽は東（+x）から南（+z）の空を通って西（-x）へ。影が長くなりすぎないよう高度は 22° 以上にする。夜は月として同じ道を使う
      const a = (st.night ? clamp((min < sunT.rise ? min + 1440 - sunT.set : min - sunT.set) / (1440 - (sunT.set - sunT.rise))) : st.arc) * Math.PI, el = (22 + 43 * Math.sin(a)) * rad;
      o.sun.position.set(cx + D * Math.cos(el) * Math.cos(a), cy + D * Math.sin(el), cz + D * Math.cos(el) * (0.35 + 0.65 * Math.sin(a)));
      rain.visible = wx === 'rain'; snow.visible = wx === 'snow';
      geo.setDrawRange(0, rain.visible ? n : Infinity); }   // 雨は粒の半分だけを描く（1 粒＝2 頂点）。弱い雨にする（2026-12-27 の指示）
    if (rain.visible || snow.visible) { const v = rain.visible ? top * 1.1 : top * 0.12, len = rain.visible ? top * 0.022 : 0;
      for (let i = 0; i < n; i++) { let y = pos[i * 6 + 1] - v * sp[i] * dt; if (y < 0) y += top; pos[i * 6 + 1] = y; pos[i * 6 + 4] = y + len;  }
      geo.attributes.position.needsUpdate = true; }
    return st;
  }
  tick(); return { tick, get state() { return { ...st, wx, rise: sunT.rise, set: sunT.set }; } };
}
if (typeof process !== 'undefined' && process.argv[1]?.endsWith('sky.js')) {
  const hm = m => `${Math.floor(m / 60)}:${String(Math.round(m % 60)).padStart(2, '0')}`, ok = (c, m) => { if (!c) { console.error('NG', m); process.exit(1); } };
  // 国立天文台の暦（東京）：冬至 2026-12-22 日の出 6:47・日の入り 16:32、夏至 2026-06-21 日の出 4:26・日の入り 19:00。略算式の許容差 6 分
  const w = sunTimes(new Date(2026, 11, 22)), s = sunTimes(new Date(2026, 5, 21));
  ok(Math.abs(w.rise - 407) < 6 && Math.abs(w.set - 992) < 6, '冬至 ' + hm(w.rise) + ' ' + hm(w.set)); ok(Math.abs(s.rise - 266) < 6 && Math.abs(s.set - 1140) < 6, '夏至 ' + hm(s.rise) + ' ' + hm(s.set));
  { function C() { return { copy() { return this; }, lerp() { return this; }, clone() { return C(); }, set() { return this; } }; }   // three の代わりの最小の部品（光の強さだけを確かめる）
    const T = { Color: C, BufferGeometry: class { setAttribute() { } setDrawRange() { } }, BufferAttribute: class { }, LineSegments: class { constructor() { this.material = {}; } }, Points: class { constructor() { this.material = {}; } }, LineBasicMaterial: class { }, PointsMaterial: class { } };
    const L = () => ({ intensity: 2, color: C(), groundColor: C(), position: { set() { } } }), sc = { background: C(), add() { } }, mk = ik => { const h = L(), s = L(); globalThis.fetch = async () => ({ ok: false }); attachSky(T, { scene: sc, hemi: h, sun: s, center: [0, 0, 0], dist: 1, area: [0, 0, 1, 1], top: 1, drops: 0, nightK: 0.45, indoorK: ik }); return h.intensity + 0.6 * s.intensity; };
    q.set?.('time', '22:00'); const day = 2 + 0.6 * 2; ok(Math.abs(mk(1) / day - 1) < 0.05, '屋内の夜の明るさ ' + (mk(1) / day).toFixed(2)); ok(mk(undefined) / day < 0.5, '屋外の夜は暗い'); }   // 2026-12-08 の方針：夜の屋内は昼と同じ（indoorK 1）
  ok(skyAt(720, w).day === 1 && skyAt(0, w).day === 0 && skyAt(w.set, w).warm === 1 && skyAt(720, w, 'rain').dim < 1, '昼夜と夕焼け');
  console.log('OK 冬至', hm(w.rise), hm(w.set), '夏至', hm(s.rise), hm(s.set)); process.exit(0);   // attachSky の天気の取得（setInterval）を待たずに終える
}
