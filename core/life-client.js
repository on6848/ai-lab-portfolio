// lab/core/life-client.js：生活の追従：サーバーが決めた生活の状態（/api/life）に合わせて歩かせる（lifeTarget・applyLife・pollLife・lifePose）、人の研究者の在席。
// 担当と書き換えの規則は lab/core/OWNERS.md。元は lab/index.html の 1 つの <script type="module">（2026-12-07 に分けた）。
import './characters.js';   // 評価の順番を元の 1 ファイルと同じにする（前のモジュールの評価が終わってから、このモジュールを評価する）
import * as NAV from '../nav.js';
import { DEMO, SHEET, AGS, NW, ROOMS, LAY } from './config.js';
import { fyAt } from './building.js';
import { DEFB, bodyOf, zoneOf, route, ENT, place, setWant, RQ, QMAX, entrySteps, visitFresh, startEntry, startExit, RESV, releaseRest, assignRest } from './movement.js';
import { E, chars, team, SP } from './characters.js';
import { state, idleWant } from './data.js?v=chatfix-1';
import { OUTSIDE } from './ui.js?v=chatfix-1';
import { lab } from './state.js';
import { apiFetch } from './config.js';
import { linksLife } from './links.js';   // 料理のレーン（食事中の人数）

// 保存された生活の状態を読む。行動・枠・食事の段階はサーバーが決め、画面では抽選し直さない。
const LIFE_LABEL = { clean: 'お掃除', guard: '警備', rounds: '見回り', office: '席で計画表の確認', online_meeting: 'オンライン会議', coffee: 'コーヒー', read: '読書', bench: '休憩', bench_chat: '談笑', pingpong: '卓球', video_game: 'ゲーム', nap: '仮眠', lunch: '昼食', dinner: '夕食', night_snack: '夜食', pause: 'ひと休み', hold: '待機', come_in: '出勤', go_home: '退勤', off_site: '館外', stroll: '散歩', exhibit: '展示を見る', laptop: 'ノートPC', work: '作業', chess: 'チェス', board_game: 'ボードゲーム', darts: 'ダーツ', billiards: 'ビリヤード', watch_game: '観戦', consult: '業務の相談', deliver: '資料の受け渡し' };
// 利用位置の無い場所で、目的の無い位置に立たせないための対応（2026-12-07）。
// USE_AS：サーバーの場所の名前と、家具の利用位置の名前が違うもの（受付の席は家具では reception）。
// FACE：利用位置の無い設備。その家具の正面（部屋の中心の側）に立ち、家具を向く（水やり・展示を見るなど）。
// ROAM：屋外の散歩・遊び。1 か所に立ち続けず、ROAM_S 秒ごとに前庭の別の位置へ歩く。同じ集まりは同じ区切りで動くので、並んで歩く。
const USE_AS = { reception_desk: 'reception' };
const FACE = { reception_plants: ['lob.plant1', 'lob.plant2'], flower_bed: ['plaza.planter1', 'plaza.planter2', 'plaza.planter3'], exp_monitor: ['vlm.booth1', 'vlm.booth2', 'vlm.booth3'] };
const ROAM = new Set(['garden_path', 'garden_lawn', 'ball_field']), ROAM_S = 45;
const FURN = Object.fromEntries((LAY.furniture || []).map(f => [f.id, f]));
function faceFurn(id, room, body = DEFB) { const f = FURN[id], r = ROOMS.find(q => q.id === (room || f?.room)); if (!f || !r) return null;
  const cx = r.x + r.w / 2 - f.x, cz = r.z + r.d / 2 - f.z, l = Math.hypot(cx, cz) || 1;   // 家具から部屋の中心へ 0.7 m 寄った点の近くの空き
  const q = NAV.nearestFree(NW, f.x + cx / l * 0.7, f.z + cz / l * 0.7, body, { room: r.id }, 2); return q && { x: q[0], z: q[1], rot: Math.atan2(f.x - q[0], f.z - q[1]), mode: 'stand', room: r.id }; }
// 部屋の利用規則（2026-12-07、VISION-rooms.md）の場所。部屋の固有の id ではなく、場所の名前の形と家具の種類（type）・place だけで位置を決める。
// visit:<担当>：その担当の机の持ち場の横に立ち、担当を向く（業務の相談・友達を迎えに行く）。tray:<部屋>：その部屋の滞留の受け台（backlog_tray）の正面（資料の受け渡し）。
// 対局の家具の横（side）：利用位置の無い対局（ビリヤード台など）の 2 人と、観戦の 0〜2 人は、家具の長い辺の外側に立ち、家具を向く。
function sidePoint(f, k, off = 0.75, room) { const rot = NAV.recordRot(f), w = f.w ?? OT_W(f), sg = k % 2 ? 1 : -1;
  const lx = (w / 2 + off) * sg, lz = 0, x = f.x + lx * Math.cos(rot) + lz * Math.sin(rot), z = f.z - lx * Math.sin(rot) + lz * Math.cos(rot);
  const q = NAV.nearestFree(NW, x, z, DEFB, { room: room || f.room }, 1.5); return q && { x: q[0], z: q[1], rot: Math.atan2(f.x - q[0], f.z - q[1]), mode: 'stand', room: room || f.room }; }
const OT_W = f => ({ chess: 0.7, board_game: 0.9, pingpong_table: 2.0 })[f.type] ?? 1.0;
const furnOfPlace = pl => (LAY.furniture || []).find(f => f.place === pl);
function ruleTarget(c, place, slot) {
  if (place.startsWith('visit:')) { const h = place.slice(6), a = SP[h]?.idle; if (!a) return null; const q = NAV.nearestFree(NW, a[0] + 0.8, a[1] + 0.5, DEFB, {}, 1.5);
    return q && { x: q[0], z: q[1], rot: Math.atan2(a[0] - q[0], a[1] - q[1]), mode: 'stand', place, slot }; }
  if (place.startsWith('tray:')) { const f = (LAY.furniture || []).find(r => r.type === 'backlog_tray' && r.room === place.slice(5)); const q = f && faceFurn(f.id); return q && { ...q, place, slot }; }
  const g = c.meet?.game; if (!g || place !== c.to) return null;
  const f = furnOfPlace(c.meet.watch ? c.meet.place : place); if (!f) return null;
  if (c.meet.watch) { const q = sidePoint(f, slot, NW.uses[`${f.place}#0`] ? 1.15 : 1.4); return q && { ...q, place, slot }; }   // 観戦：対局者の席を避けて、家具の横に立つ
  if (!NW.uses[`${place}#${slot}`]) { const q = sidePoint(f, slot, 0.55); return q && { ...q, place, slot }; }
  return null; }
function lifeTarget(c, now) {
  const phase = [...(c.phases || [])].reverse().find(p => p[1] <= now);
  const place = phase?.[2] || c.to, slot = phase && place !== c.to ? (phase[3] ?? 0) : (c.slot ?? 0);
  const rt = ruleTarget(c, place, slot); if (rt) return { ...rt, phase: phase?.[0] || c.phase };
  const use = NW.uses[`${place}#${slot}`] || NW.uses[`${USE_AS[place]}#${slot}`];
  if (use) return { use, x: use.x, z: use.z, rot: use.rot, mode: use.pose === 'sit' || use.pose === 'lie' ? 'sit' : 'stand', place, slot, phase: phase?.[0] || c.phase };
  // 問題の場所（error）は、担当の机の前。アトリウムの中に立たせない
  if (place === 'issue_spot') { const u = NW.uses[`desk:${c.id}#0`]; if (u) return { use: u, x: u.x, z: u.z, rot: u.rot, mode: u.pose === 'sit' ? 'sit' : 'stand', place, slot }; return lifeTarget({ ...c, phases: null, to: `desk:${c.id}` }, now); }
  if ((place === `desk:${c.id}` || place === `personal_coffee:${c.id}`) && SP[c.id]) { const a = SP[c.id].idle; return { x: a[0], z: a[1], rot: a[2], mode: 'stand', place, slot }; }   // 自席の小型コーヒーマシンは机の持ち場で使う
  if (FACE[place]) { const ids = FACE[place], q = faceFurn(ids[slot % ids.length]); if (q) return { ...q, place, slot }; }
  if (place === c.to && ROAM.has(place) && now >= (c.arrive_at || 0) && c.to_room) {   // 屋外の散歩・遊び：区切りごとに前庭の別の位置へ
    const leg = Math.floor((now - c.arrive_at) / ROAM_S), q = roomSpot(`${place}:${c.started_at}:${leg}`, slot, c.to_room);
    if (q) return { ...q, place, slot, leg };
  }
  if (place === c.to && c.to_room && ROOMS.some(r => r.id === c.to_room)) return roomSpot(place, slot, c.to_room);
  return null;
}
function lifePlacePoint(c, place, slot = 0) {
  const use = NW.uses[`${place}#${slot}`];
  if (use) return { x: use.x, z: use.z, rot: use.rot, mode: use.pose === 'sit' || use.pose === 'lie' ? 'sit' : 'stand', place, slot, use };
  if (place === `desk:${c.id}` && SP[c.id]) { const a = SP[c.id].idle; return { x: a[0], z: a[1], rot: a[2], mode: 'stand', place, slot }; }
  const room = c.from_room || c.to_room;
  return room && roomSpot(place, slot, room);
}
// 利用位置の無い場所（chess・tree_bench・garden_lawn など、LAB-SPEC-life2.md 19 節 8）：to_room の部屋の中の空いた位置。場所の名前から決まる点の周りに、枠の番号ごとに 0.8 m 間隔で並べる（同じ写しなら、どの端末でも同じ位置）
function roomSpot(place, slot, room, body = DEFB) { const r = ROOMS.find(q => q.id === room); let h = 0; for (const k of place) h = (h * 31 + k.charCodeAt(0)) >>> 0;
  const a = (h % 360) * Math.PI / 180, rad = Math.min(r.w, r.d) * 0.25, x = r.x + r.w / 2 + Math.sin(a) * rad + ((slot % 3) - 1) * 0.8, z = r.z + r.d / 2 + Math.cos(a) * rad + Math.floor(slot / 3) * 0.8;
  const q = NAV.nearestFree(NW, x, z, body, { room }, 3); return q && { x: q[0], z: q[1], rot: Math.atan2(r.x + r.w / 2 - q[0], r.z + r.d / 2 - q[1]), mode: 'stand', place, slot, room }; }
function applyLife(snapshot) { linksLife(snapshot);
  if (!snapshot?.characters || snapshot.snapshot_age > 30) return; const busy = AGS.map(a => team[a.id]).filter(ch => ch && !ch.lifeSeen && (ch.working || ch.real));   // 作業中に読み込んだ人：作業の後は、持ち場から歩いて移る
  state.life = snapshot;
  for (const a of AGS) {
    const ch = team[a.id], c = snapshot.characters[a.id]; if (!ch || !c || ch.working || ch.real || ch.errand || c.real_state === 'working') continue;   // errand：道具カウンターへの来訪の途中（visits.js）
    ch.life = c;
    // コーヒーカップは、マシンの前に着いてから出す。画面の歩きがサーバーの見積もりより遅いとき、歩いている途中にカップが現れない
    if (c.activity === 'coffee' && (ch.walking || !ch.rest || Math.hypot(ch.root.position.x - ch.rest.x, ch.root.position.z - ch.rest.z) > 0.6)) ch.life = { ...c, props: (c.props || []).filter(p => p.id !== 'coffee_cup') };
    const outside = c.activity === 'off_site' || c.to === 'street' && (!ch.lifeSeen || ch.hidden || snapshot.now >= c.arrive_at);   // 読み込んだときに帰る途中だった人は、もう帰った扱いにする（同じ退館を繰り返さない）
    if (outside) {
      if (ch.lifeKey === c.event_id && (ch.hidden || ch.visit)) continue;
      const first = !ch.lifeSeen; ch.lifeSeen = true; ch.lifeManaged = true; ch.lifeKey = c.event_id;
      releaseRest(ch); ch.want = null;
      const hide = k => { k.hidden = true; k.root.visible = false; k.steps = []; k.cur = null; k.visit = null; };
      if (first || ch.hidden) hide(ch); else if (!ch.visit) startExit(ch, { then: [{ fn: hide }] });
      continue;
    }
    let target = lifeTarget(c, snapshot.now);
    if (!target && SP[a.id]) { const p = SP[a.id].idle; target = { x: p[0], z: p[1], rot: p[2], mode: 'stand', place: `pending:${c.to}`, slot: 0, unavailable: true }; }
    // 体格に合う接近位置が無い利用位置（体格 L の Antigravity とカフェテリアのソファなど）：その場所に近づけず元の場所に残るのを避け、同じ部屋の空いた位置で過ごす
    if (target?.use && !NAV.useApproach(NW, target.use, bodyOf(ch)) && c.to_room) { const p0 = ch.root.position, b = bodyOf(ch), t0 = target;
      // 1. 同じ場所の別の枠で、近づけて、誰も使っていない利用位置（ソファの隣の席など）
      const taken = new Set(Object.values(snapshot.characters).filter(o => o.id !== a.id && o.to === t0.place).map(o => o.slot));
      const alt = Object.values(NW.uses).find(u => u.place === t0.place && u !== t0.use && !taken.has(u.slot) && !(RESV.has(u.key) && RESV.get(u.key) !== ch) && NAV.useApproach(NW, u, b));
      if (alt) target = { use: alt, x: alt.x, z: alt.z, rot: alt.rot, mode: alt.pose === 'sit' || alt.pose === 'lie' ? 'sit' : 'stand', place: t0.place, slot: alt.slot, phase: t0.phase };
      else { const q = faceFurn(t0.use.furn, c.to_room, b);   // 2. 家具の脇に立ち、家具を向く（部屋の中心の何も無い位置には立たない）
        if (q && NAV.route(NW, p0.x, p0.z, q.x, q.z, b).ok) target = { ...q, place: t0.place, slot: t0.slot };
        else for (let k = 0; k < 6; k++) { const r = roomSpot(t0.place, t0.slot + k, c.to_room, b); if (r && NAV.route(NW, p0.x, p0.z, r.x, r.z, b).ok) { target = r; break; } } } }
    if (!target) continue;
    if (target.use && snapshot.reservations?.[target.use.key] && snapshot.reservations[target.use.key] !== a.id) continue;
    if (ch.visit) continue;
    const pos = ch.root.position, hereOut = OUTSIDE.has(zoneOf(pos.x, pos.z)), goOut = OUTSIDE.has(target.room || zoneOf(target.x, target.z));
    if (!ch.hidden && ch.lifeSeen && hereOut !== goOut) {   // 最初の写し（再読み込み）では歩かせず、下の復元で置く。ゲートの内と外をまたぐ：退館（ゲートを出たところまで）か、前庭の入口から受付・入館。着いた後の場所は次の写しで決める
      releaseRest(ch); ch.want = null; ch.lifeManaged = true; ch.lifeKey = null;
      if (goOut) startExit(ch, { walkOut: false, then: [{ fn: k => { k.visit = null; } }] });
      else if (RQ.length < QMAX) { ch.kind = 'job'; ch.cur = null; ch.applied = null; ch.visit = 'in'; ch.steps = [{ path: [[ENT.x, ENT.z]] }, ...entrySteps(ch)]; }
      continue; }
    const key = [c.event_id, target.place, target.slot, target.phase, c.activity, target.leg].join('|');
    if (ch.lifeKey === key && !ch.hidden) continue;
    const first = !ch.lifeSeen; ch.lifeSeen = true;
    if (ch.hidden) {
      ch.hidden = false; ch.root.visible = true;
      if (startEntry(ch, { startedAt: Date.now() / 1000, then: [{ fn: k => { k.lifeKey = null; } }] })) continue;
      ch.hidden = true; ch.root.visible = false; continue;
    }
    if (target.use && RESV.has(target.use.key) && RESV.get(target.use.key) !== ch) continue;
    releaseRest(ch);
    if (target.use) RESV.set(target.use.key, ch);
    ch.lifeManaged = true; ch.lifeKey = key; ch.lifeNote = target.unavailable ? '施設の準備待ち' : null;
    const act = target.unavailable ? 'idle' : c.meet?.watch ? 'watch' : c.activity === 'billiards' ? 'cue' : target.phase === 'carry_tray' || target.phase === 'return_tray' ? 'carry'
      : c.activity === 'read' ? 'read' : c.activity === 'pingpong' ? 'pingpong'
      : ['lunch', 'dinner', 'night_snack'].includes(c.activity) ? 'eat'
      : c.activity === 'laptop' || c.activity === 'tinker' ? 'type' : ['bench_chat', 'chess', 'board_game', 'morning_meeting', 'online_meeting'].includes(c.activity) ? 'meet' : c.activity === 'darts' ? 'point' : c.activity === 'clean' ? 'clean' : c.activity === 'guard' ? 'guard' : c.activity === 'office' ? 'type' : 'idle';
    ch.rest = { spot: target.place, key: target.use?.key, ...target, act };
    const b = bodyOf(ch), occupied = chars.some(o => o !== ch && !o.hidden && !o.dying && Math.hypot(o.root.position.x - target.x, o.root.position.z - target.z) < bodyOf(o).r + b.r);
    const safe = target.use ? NAV.contactSegOk(NW, target.x, target.z, target.x, target.z, b, target.use.furn) : NAV.pointOk(NW, target.x, target.z, b);
    // 再読み込み時に移動中なら、出発点から歩き直さない。保存された
    // from/to と時刻から現在の途中位置を復元し、残りだけを歩かせる。
    let resumed = false; const moving = first && c.arrive_at > c.started_at && snapshot.now < c.arrive_at;
    if (moving) {
      const origin = lifePlacePoint(c, c.from, 0);
      const u = origin && Math.max(0, Math.min(1, (snapshot.now - c.started_at) / (c.arrive_at - c.started_at)));
      if (origin && Number.isFinite(u) && OUTSIDE.has(zoneOf(origin.x, origin.z)) === OUTSIDE.has(target.room || zoneOf(target.x, target.z))) {   // ゲートをまたぐ移動は、着いた扱いにする。同じ側なら、経路に沿った途中の位置から残りだけを歩く
        const pts = [[origin.x, origin.z], ...route(origin.x, origin.z, target.x, target.z, ch)], len = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])); let left = u * len.reduce((a, l) => a + l, 0), i = 0; while (i < len.length - 1 && left > len[i]) left -= len[i++];
        const f = len[i] ? Math.min(1, left / len[i]) : 0, x = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, z = pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f;
        if (NAV.pointOk(NW, x, z, b)) { place(ch, x, z, fyAt(x, z), origin.rot, false); resumed = true; }
      }
    }
    const restored = first && !resumed && !occupied && safe;
    if (first && !resumed && !restored) { const q = NAV.nearestFree(NW, target.x, target.z, b, { room: target.room || zoneOf(target.x, target.z) }, 3); if (q) place(ch, q[0], q[1], fyAt(q[0], q[1]), target.rot, false); }   // 席がふさがっている：同じ部屋の空いた所に置く（持ち場から歩き直さない）
    if (restored) {
      place(ch, target.x, target.z, fyAt(target.x, target.z), target.rot, target.mode === 'sit');
      ch.mode = target.mode; ch.act = act; ch.cur = null; ch.steps = []; ch.kind = 'plan';
    }
    setWant(ch, target.x, target.z, fyAt(target.x, target.z), target.rot, target.mode, act, target.use);
    if (restored) ch.applied = ch.want;
  }
  for (const ch of busy) ch.lifeSeen = true;
}
async function pollLife() {
  try { const r = await apiFetch('/api/life', { cache: 'no-store' }); if (r.ok) { const d = await r.json(); d._recv = Date.now() / 1000; applyLife(d); } } catch (_) { }
}
// 対局の一連の動作（2026-12-07）：誘い（サーバーの _invite）→ 向かい合って座る（家具の 2 つの利用位置）→ 交互に指す（1 手 6〜15 秒。種から決まるので、どの端末でも同じ順番）
// → 観戦（0〜2 人が横に立つ）→ 終局の 25 秒前から勝敗の反応（勝ち：両手を上げる、負け：うつむいて頭に手、観戦：拍手）。勝敗はサーバーの決定的な乱数。
// 将棋・オセロ・カードゲーム・ビリヤードは、同じ仕組みで名前（game.name）だけが違う。
const MOVES = new Map();
function moveAt(g, now) { let m = MOVES.get(g.seed); if (!m) { m = []; let s = g.seed >>> 0, t = g.t0; const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let x = Math.imul(s ^ (s >>> 15), 1 | s); x ^= x + Math.imul(x ^ (x >>> 7), 61 | x); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
    while (t < g.react_at) { t += 6 + 9 * rnd(); m.push(t); } if (MOVES.size > 64) MOVES.clear(); MOVES.set(g.seed, m); }
  let k = 0; while (k < m.length && m[k] <= now) k++; return { k, since: now - (k ? m[k - 1] : g.t0) }; }
const B = (o, k, v, w) => { o[k] += (v - o[k]) * w; };   // 基本の姿勢と対局の姿勢を w の割合で混ぜる
function gamePose(ch, t, dt) {
  const g = ch.life?.meet?.game, L = state.life, off = () => { ch.gb = 0; return false; };
  if (!g || !ch.lifeManaged || ch.hidden || ch.walking || !L) return off();
  const now = L.now + (Date.now() / 1000 - (L._recv ?? Date.now() / 1000)), r = ch.r;
  if (now < g.t0 || now > g.end + 10) return off();
  ch.gb = Math.min(1, (ch.gb || 0) + dt * 2.5); const k8 = ch.gb;   // 基本の姿勢（characters.js の pose が毎フレーム置く）から、対局の姿勢へ 0.4 秒で移す
  if (now >= g.react_at) {   // 終局：勝敗の反応
    if (ch.life.meet.watch) { const c = Math.sin(t * 14) * 0.35; B(r.armL.rotation, 'x', -1.2, k8); B(r.armR.rotation, 'x', -1.2, k8); B(r.armL.rotation, 'z', -0.35 - c, k8); B(r.armR.rotation, 'z', 0.35 + c, k8); }
    else if (ch.key === g.winner) { const b = Math.sin(t * 6) * 0.25; B(r.armL.rotation, 'x', -2.8 + b, k8); B(r.armR.rotation, 'x', -2.8 - b, k8); }
    else { B(r.head.rotation, 'x', 0.45, k8); B(r.armR.rotation, 'x', -2.4, k8); B(r.armR.rotation, 'z', -0.5, k8); B(r.armL.rotation, 'x', 0, k8); }
    return true; }
  if (ch.life.meet.watch) { B(r.head.rotation, 'x', 0.25, k8); return true; }   // 観戦：盤を見下ろす
  const { k, since } = moveAt(g, now), mover = g.players[k % 2];
  if (ch.key === mover) { const reach = since < 1.6 ? Math.sin(Math.min(1, since / 1.6) * Math.PI) : 0;   // 自分の手番：考えてから、手を盤へ伸ばして駒を動かす
    B(r.armR.rotation, 'x', ch.act === 'cue' ? -1.3 - 0.4 * Math.sin(t * 5) : -0.35 - 0.85 * reach, k8); B(r.head.rotation, 'x', 0.3, k8);
    if (since > 2.5 && ch.act !== 'cue') B(r.armL.rotation, 'x', -1.6, k8); else B(r.armL.rotation, 'x', 0, k8); }   // 考える間は頬杖
  else { B(r.armR.rotation, 'x', 0, k8); B(r.armL.rotation, 'x', -0.2, k8); B(r.head.rotation, 'x', 0.15, k8); }   // 相手の手番：盤を見て待つ
  return true; }
function lifePose(ch, t, dt) {
  lab.social?.pose(ch, t, dt);   // 生活の会話・身振り・持ち物（social.js）
  gamePose(ch, t, dt);
  if (!ch.r.paddle) return;
  const partner = ch.life?.partner && team[ch.life.partner], playing = ch.lifeManaged && !ch.hidden && ch.act === 'pingpong' && !ch.walking && partner?.lifeManaged && !partner.hidden && partner.act === 'pingpong' && !partner.walking;
  ch.r.paddle.visible = !!playing;
  if (playing) { ch.r.paddle.rotation.y = Math.sin(t * 4 + ch.ph) * 0.8; E(ch.r.armR.rotation, 'x', -0.5 + Math.sin(t * 4 + ch.ph) * 0.35, Math.min(1, dt * 8)); }
  const meal = ch.lifeManaged && (ch.act === 'eat' || ['carry_tray', 'return_tray'].includes(ch.rest?.phase));
  ch.r.meal.visible = !!meal;
  if (meal) { ch.r.doc.visible = false; E(ch.r.armL.rotation, 'x', -1.05, Math.min(1, dt * 8)); E(ch.r.armR.rotation, 'x', -1.05, Math.min(1, dt * 8)); }
  if (ch.lifeManaged && ch.act === 'read' && !ch.walking) ch.r.book.visible = true;
}

// 人の研究者：/api/agents の human（present・away・since・view）に従う。無ければ、ラウンジの席に座ったままにする
const HV = { view: undefined, since: 0 };
function updateHuman(d) { const ch = team.human; if (!ch || SHEET || DEMO || ch.visit) return;   // 入退館の途中は、終わってから次の状態に合わせる
  const h = d.human, ph = { id: 'human', look: { rest: { favorite: ['sofa', 'cafe_table'] } } }; let mode;
  if (!h) mode = 'rest';
  else if (h.state === 'away') mode = d.now - h.since >= 120 ? 'out' : (ch.hmode || 'desk');
  else { if (HV.view === undefined) HV.since = h.since; if (h.view !== HV.view) { if (HV.view !== undefined) HV.since = d.now; HV.view = h.view; } mode = d.now - Math.max(h.since, HV.since) >= 300 ? 'rest' : 'desk'; }
  if (mode === ch.hmode) return; const first = !ch.hmode; ch.hmode = mode; releaseRest(ch);
  const hide = k => { k.hidden = true; k.root.visible = false; k.want = null; k.visit = null; k.steps = []; k.cur = null; };
  if (mode === 'out') { if (!(visitFresh(first) && startExit(ch, { then: [{ fn: hide }] }))) hide(ch); return; }   // 再読み込みの直後や退館の待ちが満員なら、歩かずに隠す
  if (ch.hidden) { ch.hidden = false; ch.root.visible = true; ch.restPlaced = true; if (!startEntry(ch, { first })) { const s = ch.home; place(ch, s.x, s.z, s.y, s.rot, true); ch.mode = 'sit'; ch.kind = 'plan'; ch.steps = []; ch.cur = null; } }
  else if (first) ch.restPlaced = mode === 'rest' ? false : true;
  if (mode === 'rest') assignRest(ch, ph, 'rest'); idleWant(ch); }

import('./social.js').then(m => { lab.social = m; }).catch(e => console.warn('social.js', e));   // 生活の会話（LAB-SPEC-social.md）。評価の後に読むので順番に影響しない

export { lifeTarget, applyLife, pollLife, lifePose, updateHuman };
