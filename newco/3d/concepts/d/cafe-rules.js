// 購買＋カフェテリアの行動の規則（持ち主：動きの担当）。原文：design/VISION-cafeteria.md
// three.js を使わない純粋な規則。life-preview.js が読み込み、node でも自己検査できる（node cafe-rules.js）。AI は呼ばない。
// 一連の行動：
//   食事   ＝ 券売機で食券を買う → トレーを取る → 厨房の受け渡し口で料理を受け取る → 席を探す（友達がいれば合流）→ 食べて会話 → 食器を返却（M61 2026-12-08。会計は券売機で済むため、食堂のレジの段階は無い）
//   購買   ＝ 商品を選ぶ → レジ → 持ち帰る（bottle・bag）
//   コーヒー＝ カップを受け取り、隣の共用ラウンジへテイクアウトして作業する人も多い
//   深夜   ＝ 食堂の営業時間外は、カフェテリアの 24 時間の冷蔵ケースで選び、有人のレジ台で会計して、軽食スペースで食べるか持ち帰る
// 個人差：社交性（social）、好み（taste）、交友（fam：social.py の親密度と同じ部署）、空腹（最後の食事からの分）、勤務（day・late・night と集中）

// 営業時間（分）。食堂は昼と夜、購買は日中、カフェテリアの冷蔵ケース（unmanned は旧い名前。会計は有人のレジ台）と軽食スペースは 24 時間
export const HOURS = { dining: [[11 * 60, 14 * 60], [17 * 60 + 30, 20 * 60 + 30]], shop: [[8 * 60, 20 * 60]], coffee: [[7 * 60, 21 * 60]], bakery: [[7 * 60, 19 * 60]], unmanned: [[0, 1440]], snack: [[0, 1440]] };
export const isOpen = (fac, min) => HOURS[fac].some(([a, b]) => { const m = ((min % 1440) + 1440) % 1440; return m >= a && m < b; });
export const TASTES = ['定食', '麺', 'カレー', 'パン'];
// 各段の所要（秒）。食べる時間は社交性で伸びる（会話しながら食べる）。食堂の席は 15〜20 分×(0.9〜1.1)＝平均 17.5 分（代表の依頼 2026-12-08「注文したら平均 15〜20 分は滞在する」。旧研究所の life.py と同じ値）
export const DWELL = { ticket: [12, 25], creg: [12, 25], tray: [6, 12], counter: [30, 70], bakery: [25, 50], register: [12, 25], dreg: [12, 25], unmanned: [20, 40], seat: [900, 1200], takeaway_lounge: [900, 1500], return: [6, 12], shelf: [30, 90], coffee: [50, 80], takeaway: [0, 0] };

// 決まった乱数（同じ id なら同じ個人差）
const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
const rnd = (id, k) => hash(id + ':' + k);

// 個人差。勤務：day 9〜18 時、late 11〜21 時、night 20〜翌 6 時（全体の 1 割）
export function profile(id, key, dept) {
  const s = rnd(id, 'shift'), shift = s < 0.1 ? 'night' : s < 0.35 ? 'late' : 'day';
  const start = { day: 9 * 60, late: 11 * 60, night: 20 * 60 }[shift] + Math.round((rnd(id, 'start') - 0.5) * 60);
  return { id, key, dept, shift, start, social: rnd(id, 'social'), taste: TASTES[Math.floor(rnd(id, 'taste') * TASTES.length)],
    period: 270 + rnd(id, 'period') * 120,               // 空腹になるまでの分（4.5〜6.5 時間）
    lastMeal: start - 60 - rnd(id, 'last') * 90,          // 出勤前の食事
    coffee: rnd(id, 'coffee') < 0.55, focus: rnd(id, 'focus') * 50 };   // 集中しているときに食事を遅らせる最大の分
}
export const onDuty = (p, min) => { const m = ((min - p.start) % 1440 + 1440) % 1440; return m < 9 * 60; };
export const hunger = (p, min) => (min - p.lastMeal) / p.period;

// 行き先の種類を、今ある SPOTS の場所に当てる。間取りの担当の新しい kind（tray・counter など）が無いときは、今の場所で代える
const FALLBACK = {
  ticket: s => /ticket/.test(s.id),
  tray: s => /dining-queue/.test(s.id), counter: s => /dining-queue/.test(s.id), bakery: s => /bakery/.test(s.id),
  register: s => s.kind !== 'table' && /register/.test(s.source || '') && /shop/.test(s.room || '') && !/unmanned/.test(s.id), dreg: s => s.kind !== 'table' && /register/.test(s.source || '') && /dining/.test(s.room || ''), return: s => /return/.test(s.id),
  shelf: s => /shop-browse|shelf/.test(s.id), coffee: s => /coffee/.test(s.source || '') && /commons|cafe/.test(s.room || ''),
  table_group: s => s.kind === 'table' && /dining/.test(s.room || '') && s.seats.length >= 4, table_pair: s => s.kind === 'table' && /dining/.test(s.room || '') && s.seats.length === 2,
  solo_window: s => s.kind === 'table' && /window/.test(s.id), sofa: s => /sofa|lounge/.test(s.id), terrace: s => /terrace/.test(s.id) && /commons|canal/.test(s.room || s.zone || ''),
  creg: s => s.kind === 'register' && /cafeteria/.test(s.room || ''),   // カフェテリアのレジ台（コーヒーの注文と会計。M62）
  unmanned: s => /unmanned|24h/.test(s.id + (s.source || '')), snack: s => /eatin|snack/.test(s.id) && s.kind !== 'shelf',   // 購買の「お菓子の棚」（commons-shop-snack）を軽食の席と取り違えない（M62）

};
export const inCafe = s => /commons-1-(dining|shop|cafeteria)|commons-\d-terrace|canal-terrace/.test(s.room || '')   // 本館のテラス席（commons-1-terrace-e など）も含める。含めないと晴れの日もテラスの候補が 0 だった（2026-12-08 監査） || /^in-commons-(dining|shop|cafeteria|eatin)/.test(s.id);
export function places(SPOTS) {
  const out = {};
  for (const k of Object.keys(FALLBACK)) { const own = SPOTS.filter(s => (s.kind === k || k === 'dreg' && s.kind === 'register' && /dining/.test(s.room || '')) && inCafe(s) && (k !== 'register' || !/dining/.test(s.room || ''))); out[k] = own.length ? own : SPOTS.filter(s => inCafe(s) && FALLBACK[k](s)); }
  if (!out.unmanned.length) out.unmanned = out.register;      // 24 時間の冷蔵ケースがまだ無いときは購買のレジで代える（下見の間だけ）
  // カフェテリア隣の共用ラウンジ。テイクアウト後の滞在先としてカフェの席とは別に扱う
  out.takeaway_lounge = SPOTS.filter(s => /commons-1-lounge/.test(s.room || '') && (s.kind === 'sofa' || s.kind === 'bench' || s.kind === 'table'));
  return out;
}

// 友達：social.py の親密度（fam、key の組）が上位か、同じ部署
// 友達：組ごとに決まった確率で友達になる。同じ部署は 25%、social.py の親密度（fam、key の組）があれば上乗せ、ほかは 5%
export const friendly = (a, b, fam) => { const [x, y] = [a.id, b.id].sort(); return hash(x + '~' + y) < 0.05 + (a.dept && a.dept === b.dept ? 0.2 : 0) + (fam[a.key + '>' + b.key] || 0) * 2; };

// その時刻に何をしに行くか。null は行かない
export function decide(p, min, rng = Math.random) {
  const duty = onDuty(p, min), h = hunger(p, min), night = !isOpen('dining', min);
  const noon = min % 1440 >= 720 && min % 1440 < 780 && h >= 0.75 && rng() < 0.03;   // 昼休み（12:00〜13:00）は、空腹が 75 % を超えた人が 1 分に 3 % の確率で食事に行く（置き値。昼の利用を 12 時台に寄せる）
  if (h >= 1 + (duty ? p.focus / p.period : 0) || noon) {   // 空腹。作業中は集中の分だけ遅らせる
    if (!night) return { kind: 'meal', steps: ['ticket', 'tray', p.taste === 'パン' ? 'bakery' : 'counter', 'seat', 'return'] };   // 券売機（ticket、所要 12〜25 秒は旧セルフレジと同じ置き値）で先に会計する。購買のレジは通らず、買い物客と食事客の動線を交えない
    return { kind: 'snack', steps: ['unmanned', 'register', rng() < 0.5 + p.social * 0.4 ? 'snack' : 'takeaway'] };   // 深夜：24 時間の冷蔵ケースで選び、有人のレジ台で会計して（M62、代表の依頼 2026-12-08「会計は有人」）、軽食スペースで食べるか持ち帰る
  }
  if (p.coffee && isOpen('coffee', min) && duty && rng() < 0.004) return { kind: 'coffee', steps: ['creg', 'coffee', rng() < 0.7 ? 'takeaway_lounge' : 'takeaway'] };   // レジ台で注文と会計 → 受け取りカウンターで店員から受け取る（coffee）→ 席へ（M62、代表の依頼 2026-12-08「コーヒーマシンは店員が操作する」）
  if (isOpen('shop', min) && duty && rng() < 0.0025) return { kind: 'shop', steps: ['shelf', 'register', 'takeaway'] };
  return null;
}

// 天候と気温（/api/city の now_weather。取れなければ晴れ・mild）で、屋外の席・テラス席を選ぶ重みを変える（代表の指示 2026-12-07）。倍率は置き値
// out：屋外を選ぶ確率の倍率（晴れの日は全員が屋外候補を残し、雨・雪や寒さで下がる）。tea：晴れ・くもりで寒くない日は全員がテラス席を最初に探す
export function weatherMood(nw, month) {
  const wx = nw?.wx || 'clear', feel = nw?.feel || 'mild', season = [3, 4, 5, 9, 10, 11].includes(month);
  return { wx, feel, out: (wx === 'rain' || wx === 'snow' ? 0.25 : 1) * (feel === 'cold' ? 0.4 : 1), tea: (wx === 'clear' || wx === 'cloudy') && feel !== 'cold' };
}
// 屋外の場所：テラス・庭・屋上と、建物の外の区域（部屋を持たない街の場所）。ponytail: id と区域の名前による判定。spots.js に屋外の印ができたらそれを読む
export const isOutdoor = s => s.kind !== 'work' && s.kind !== 'reception' && (/terrace|garden|roof/.test(s.id + ' ' + (s.room || '')) || (!s.room && !/^interior|hq-1-labs|commons/.test(s.zone || '')));
// 屋外へ行くか（同じ人・同じ回なら同じ答え）。u は 0〜1 の決まった乱数
export const goOutside = (mood, u) => u < (mood?.out ?? 1);

// 席を探す。友達が座っている机に空きがあれば合流。無ければ、社交性で 大人数の机 → 2 人席 → 窓際のおひとり様席 → ソファ の順に好む
// tables: [{ spot, kind, occ: [p|null...] }]
export function chooseSeat(p, tables, fam, companion, mood = null) {
  const free = t => t.occ.filter(o => !o).length, need = companion ? 2 : 1;
  const withFriend = p.social < 0.2 && !companion ? [] : tables.filter(t => free(t) >= need && t.occ.some(o => o && friendly(p, o, fam)));   // 社交性がとても低い人は、友達がいても一人で座る
  if (withFriend.length) return { t: withFriend[0], join: true };
  let order = companion ? ['table_pair', 'table_group', 'terrace', 'sofa'] : p.social > 0.66 ? ['table_group', 'terrace', 'table_pair', 'sofa', 'solo_window'] : p.social > 0.33 ? ['table_pair', 'table_group', 'terrace', 'sofa', 'solo_window'] : ['solo_window', 'sofa', 'table_pair', 'table_group'];
  if (mood?.tea) order = ['terrace', ...order.filter(k => k !== 'terrace')];   // 春秋の穏やかな日はテラスでお茶
  else if (mood && !goOutside(mood, hash(p.id + ':wx'))) order = order.filter(k => k !== 'terrace');   // 寒い・雨の日は屋内の席へ
  for (const k of order) {
    let c = tables.filter(t => t.kind === k && free(t) >= need && (k !== 'table_group' || t.occ.every(o => !o) || p.social > 0.5));
    if (c.length) {
      // 晴天のテラス集中時も、同じ席・同じ進入路へ全員が寄らないよう候補を人ごとに回転させる。
      if (k === 'terrace' && c.length > 1) { const n = Math.floor(hash(p.id + ':terrace-spread') * c.length); c = c.slice(n).concat(c.slice(0, n)); }
      return { t: c[Math.floor(hash(p.id + k) * c.length)], join: false };
    }
  }
  return null;   // 満席：持ち帰る
}

// 1 日の模擬（規則だけ）。people: profile の配列、P: places() の結果、pos(spot) → [x, z]
// 返り値：食事の記録と、指標（同じ時刻に食事した割合・部署をまたいだ同席・購買と食事の動線の交差）
export function simulateDay(people, P, fam, pos, { step = 1, from = 0, to = 1440, mood = null, onStep = null } = {}) {   // mood：weatherMood の値（晴れの日のテラス）。開いたときの配置にも天候を効かせる
  const tables = [...['table_group', 'table_pair', 'solo_window', 'sofa', 'terrace', 'takeaway_lounge'].flatMap(k => (P[k] || []).map(s => ({ spot: s, kind: k, occ: s.seats.map(() => null) })))];
  const seen = new Set(), uniq = tables.filter(t => !seen.has(t.spot) && seen.add(t.spot));
  const st = new Map(people.map(p => [p, { plan: null, i: 0, until: 0, table: null, seat: -1, t0: 0 }])), log = [], segs = [], seated = [];
  let rng = (() => { let s = 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  for (let m = from; m < to; m += step) {
    for (const p of people) { const s = st.get(p);
      if (!s.plan) { const d = decide(p, m, rng); if (!d) continue; s.plan = d; s.i = 0; s.until = m; s.t0 = m; s.prev = 'desk';
        const buddy = d.kind === 'meal' && people.find(o => o !== p && !st.get(o).plan && friendly(p, o, fam) && hunger(o, m) > 0.8 && rng() < 0.5 + p.social * 0.4);
        if (buddy) { const b = st.get(buddy); b.plan = { ...d, buddy: p }; b.i = 0; b.until = m; b.t0 = m; b.prev = 'desk'; s.buddy = buddy; } }
      if (m < s.until) continue;
      const k = s.plan.steps[s.i];
      if (k === undefined) { if (s.table) { s.table.occ[s.seat] = null; s.table = null; } if (s.plan.kind === 'meal' || s.plan.kind === 'snack') p.lastMeal = m; s.plan = null; continue; }
      if (!['seat', 'takeaway', 'snack'].includes(k) && !P[k]?.length) { s.i++; continue; }   // その設備がまだ無い（間取りの担当の版による）：飛ばす
      let where = k;
      if (k === 'seat' || k === 'takeaway_lounge') { const pool = k === 'takeaway_lounge' ? uniq.filter(t => t.kind === 'takeaway_lounge') : uniq; const c = k === 'takeaway_lounge' ? (pool.find(t => t.occ.includes(null)) ? { t: pool.find(t => t.occ.includes(null)), join: false } : null) :   // ラウンジの席は種類を選ばず空いた席へ（chooseSeat の候補に takeaway_lounge が無く、常に持ち帰りになっていた）
         chooseSeat(p, pool, fam, s.plan.buddy && st.get(s.plan.buddy).table ? null : s.buddy, mood);
        if (!c) { s.plan.steps.splice(s.i, 2, 'takeaway'); continue; }
        const j = c.t.occ.indexOf(null); c.t.occ[j] = p; s.table = c.t; s.seat = j; where = c.t.kind;
        seated.push({ p, t: c.t, m, others: c.t.occ.filter(o => o && o !== p) }); log.push({ p, m: s.t0, kind: s.plan.kind, seat: c.t.kind, join: c.join }); }
      if (k === 'snack') { const t = uniq.find(t => P.snack.includes(t.spot) && t.occ.includes(null)) || null; if (t) { const j = t.occ.indexOf(null); t.occ[j] = p; s.table = t; s.seat = j; } }
      const d = DWELL[k === 'snack' ? 'seat' : k] || [0, 0]; s.until = m + (d[0] + rng() * (d[1] - d[0])) * (k === 'seat' ? 0.9 + p.social * 0.2 : 1) / 60; onStep?.(p, k, m, s.until, s.plan.kind);   // 段の開始と終了（分）。orders.py の販売データの模擬が会計の時点に使う（M64）
      const a = s.prev === 'desk' ? null : s.prev, b = k === 'takeaway' ? null : (k === 'seat' ? s.table?.spot : P[where]?.[Math.floor(hash(p.id + where) * (P[where]?.length || 1))]);
      if (a && b) segs.push({ m, kind: s.plan.kind, sa: a, sb: b, a: pos(a), b: pos(b) });
      s.prev = b || s.prev; s.i++; } }
  // 指標 1：昼の食事の開始を 15 分ごとに数え、最も混む 15 分に入る人の割合
  const lunch = log.filter(r => r.kind === 'meal' && r.m < 16 * 60), bins = new Map(); for (const r of lunch) { const b = Math.floor(r.m / 15); bins.set(b, (bins.get(b) || 0) + 1); }
  const peak = lunch.length ? Math.max(...bins.values()) / lunch.length : 0;
  // 指標 2：部署をまたいだ同席（座ったとき、同じ机に違う部署の人がいた件数）
  const cross = seated.filter(r => r.others.some(o => o.dept !== r.p.dept)).length;
  // 指標 3：購買の動線と食事の動線の交差（同じ 5 分の中の、直線で結んだ移動どうし）
  const X = (p1, p2, p3, p4) => { const d = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); return d(p1, p2, p3) * d(p1, p2, p4) < 0 && d(p3, p4, p1) * d(p3, p4, p2) < 0; };
  const shopS = segs.filter(s => s.kind === 'shop'), mealS = segs.filter(s => s.kind === 'meal'); let crossings = 0;
  for (const a of shopS) for (const b of mealS) if (Math.abs(a.m - b.m) < 5 && X(a.a, a.b, b.a, b.b)) crossings++;
  const seatKinds = {}; for (const r of log) seatKinds[r.seat] = (seatKinds[r.seat] || 0) + 1;
  return { log, seated, segs, state: st, crossOf: X, metrics: { meals: lunch.length, peak15: +peak.toFixed(3), bins: [...bins.entries()].sort((a, b) => a[0] - b[0]).map(([b, n]) => [`${String(Math.floor(b / 4)).padStart(2, '0')}:${String(b % 4 * 15).padStart(2, '0')}`, n]),
    seatings: seated.length, crossDept: cross, joins: log.filter(r => r.join).length, crossings, shopTrips: shopS.length, seatKinds, nightSnacks: log.filter(r => r.kind === 'snack').length + segs.filter(s => s.kind === 'snack').length } };
}

// 自己検査：node cafe-rules.js
if (typeof process !== 'undefined' && import.meta.url === `file://${process.argv[1]}`) {
  const assert = (c, m) => { if (!c) { console.error('NG', m); process.exit(1); } };
  assert(isOpen('dining', 12 * 60) && !isOpen('dining', 2 * 60) && isOpen('unmanned', 2 * 60), '営業時間');
  const p = profile('t1', 'sonnet', '研究開発室'); p.lastMeal = 0; p.focus = 0;
  assert(decide(p, 12 * 60, () => 0.9).kind === 'meal', '昼に空腹なら食事'); assert(decide({ ...p, taste: '定食' }, 12 * 60, () => 0.9).steps.join('>') === 'ticket>tray>counter>seat>return', '食事の順は 券売機 → トレー → 受け渡し口 → 席 → 返却'); p.lastMeal = -600; assert(decide(p, 2 * 60, () => 0.9)?.kind === 'snack' && decide(p, 2 * 60, () => 0.9).steps.join() === 'unmanned,register,takeaway', '深夜は冷蔵ケース → 有人のレジ');
  { const c = { ...p, coffee: true, lastMeal: p.start + 60 }; assert(decide(c, p.start + 60, () => 0.001)?.steps.slice(0, 2).join() === 'creg,coffee', 'コーヒーはレジ台で注文 → 受け取りカウンター'); } p.lastMeal = 0;
  const q = { ...p, id: 't2', dept: '研究開発室' }, T = [{ kind: 'table_group', occ: [q, null, null] }, { kind: 'solo_window', occ: [null] }];
  assert(chooseSeat({ ...p, social: 0.5 }, T, { 'sonnet>sonnet': 1 }).join, '友達がいれば合流'); assert(chooseSeat({ ...p, social: 0.1 }, T, {}).t.kind === 'solo_window', '社交性が低い人は窓際');
  const fake = k => [{ id: 'f-' + k, kind: k, room: 'commons-1-dining', seats: Array.from({ length: k === 'table_group' ? 6 : k === 'table_pair' ? 2 : 1 }, () => ({ x: 0, z: 0 })) }];
  const P = Object.fromEntries(Object.keys(FALLBACK).map(k => [k, fake(k).concat(k.startsWith('table') ? [...fake(k), ...fake(k), ...fake(k)] : [])]));
  const D = ['研究開発室', '品質保証室', '計算機室', '文献資料室'], ppl = Array.from({ length: 120 }, (_, i) => profile('p' + i, 'k', D[i % 4]));
  const r = simulateDay(ppl, P, {}, s => [hash(s.id) * 20, hash(s.id + 'z') * 20]);
  console.log(JSON.stringify(r.metrics)); assert(r.metrics.meals > 60, '昼の食事がある'); assert(r.metrics.peak15 < 0.5, '全員が同じ時刻に行かない'); assert(Object.keys(r.metrics.seatKinds).length >= 3, '席の種類が分かれる');
  // 天候：春秋の穏やかな日はテラス席が増え、雨・寒い日は減る。0 にはならない（机は埋まっている状態で、テラスか屋内のソファ・窓際かを比べる）
  const TT = [{ kind: 'table_pair', occ: [q, q] }, { kind: 'table_group', occ: [q, q, q, q] }, { kind: 'terrace', occ: [null, null] }, { kind: 'solo_window', occ: [null] }, { kind: 'sofa', occ: [null] }];
  const nTer = mood => ppl.filter(x => chooseSeat({ ...x, social: 0.3 + 0.7 * x.social }, TT, {}, null, mood)?.t.kind === 'terrace').length;
  const spring = weatherMood({ wx: 'clear', feel: 'mild' }, 4), rain = weatherMood({ wx: 'rain', feel: 'cold' }, 12), base = nTer(null);
  assert(spring.tea && !rain.tea && rain.out > 0 && weatherMood(null, 7).out === 1, '天候の倍率');
  assert(nTer(spring) > base && nTer(rain) < base && nTer(rain) > 0, 'テラス席の人数：春秋の穏やかな日 > 既定 > 雨の寒い日 > 0');
  assert(isOutdoor({ id: 'plaza-bench-1', zone: 'plaza', kind: 'bench' }) && isOutdoor({ id: 'in-commons-1-terrace-e-t0', room: 'commons-1-terrace-e', zone: 'interior:hq', kind: 'terrace' }) && !isOutdoor({ id: 'lounge-ring', room: 'commons-1-lounge', zone: 'commons', kind: 'bench' }), '屋外の判定');
  console.log('テラス席', { 既定: base, 春秋: nTer(spring), 雨で寒い: nTer(rain) });
  console.log('OK', JSON.stringify(r.metrics));
}
