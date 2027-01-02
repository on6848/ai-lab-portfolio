// lab/core/data.js：実データの取得：/api/messages・/api/agents・/api/tasks を定期的に読み、作業中・待機・受け渡しを決める。状態の欄、接続の表示、見本（?demo）。
// 担当と書き換えの規則は lab/core/OWNERS.md。元は lab/index.html の 1 つの <script type="module">（2026-12-07 に分けた）。
import './life-client.js';   // 評価の順番を元の 1 ファイルと同じにする（前のモジュールの評価が終わってから、このモジュールを評価する）
import * as NAV from '../nav.js';
import { lab } from './state.js';
import { Q, PUB, STATIC, DEMO, SHEET, $, REG, AGS, AGID, AGB, PLACE, fatigueOf, NW, ROOMS, PLACE_ROOM, LAY, apiFetch } from './config.js';
import { simT, printerKick } from './scene.js';
import { pollBoard } from './roundb.js';
import { ZONES, EAST } from './building.js';
import { applyCalls, inCall } from './calls.js';   // 秘書との通話（電話ブース）
import { applyDots } from './dots.js';   // dots の机の周りの機械と移動
import { applyDuet } from './duet.js';   // Duet の部屋（進行卓・織り機・黒電話・照明）
import './improve.js';                      // 改善提案の札
import './ghflow.js';                       // GitHub の仕事の流れ（依頼票・書類・判・木の実）
import { report } from './incident.js';   // 通信できない間の、3D の中の出来事
import { applyTopics } from './aides.js';   // 秘書（Duet・Muse）と dots の、作業の区分ごとの動き
import { applyBg } from './machines.js';   // バックグラウンドのタスクの機械と、使用中のツールの札
import './courier.js';                      // 道具を届けるドローン
import { applyClones } from './clones.js';   // 同時に進めている会話ごとの、所長の分身（bg.sessions が無い間は出ない）
import { applySteps } from './steps.js';   // いまの作業の手順（概要）の欄
import { linksAgents } from './links.js';   // 部屋どうしをつなぐ仕掛け（気送管・光の導管）
import './counter.js';                      // 道具カウンターの荷物の流れと、係の動き
import './visits.js';                       // 道具カウンターへの来訪
import { bodyOf, ARC, setWant, deliver, RC, startEntry, releaseRest, updateRest } from './movement.js';
import { team, SP, busyOf, idleSpot, goStage, welcomeCheck, subs, overflow, reconcileSubs, D } from './characters.js';
import { pollLife, updateHuman } from './life-client.js';
import { panel, cardFn, renderCard } from './ui.js?v=chatfix-1';

const state = { act: {}, msgs: [], ev: [], agents: [], tasks: [] }, prevN = {};
const actOf = id => { const k = [id, ...(AGB[id]?.legacy_ids || [])].find(k => state.act[k]); return k ? state.act[k] : null; };   // gemini は antigravity の旧 id
const WHO = k => AGID[k] && team[AGID[k]] ? AGID[k] : null;
// 打合せ：Claude が Codex に相談している間（codex の work_room が meet）は、所長と Codex が東棟の会議室の会議テーブル（meet.table）の両端に立って向き合う。
// 相談は 1〜2 分で終わることがあるため、判定が消えても 60 秒は残す（行き来を繰り返さない）。相談の中身は持たず、「打合せ中」とだけ出す
const MEET = { until: 0, at: LAY.meeting?.spots || {}, hold: (LAY.meeting?.hold_sec ?? 60) * 1000 };   // 立ち位置 [x, z, 向き, 動作] は layout.json の meeting
function setWorkRoom(ch, items) {
  const booth = LAY.calls?.spots?.[ch.key]; if (!MEET.at[ch.key] && !booth) return;
  const room = items.find(i => i.work_room === 'call' || i.work_room === 'meet' || ROOMS.some(r => r.id === i.work_room))?.work_room || null;
  if (ch.workRoom === room) return;
  ch.workRoom = room;
  if (room === 'call' || room === 'meet' || ch.key !== 'codex') { const m = MEET.at[ch.key]; ch.stages = room === 'call' ? [{ at: booth, act: 'idle', dur: 1e9 }] : room === 'meet' && m ? [{ at: m.slice(0, 3), act: m[3], dur: 1e9 }] : SP[ch.key].st; if (ch.working) { ch.cur = null; ch.steps = []; ch.applied = null; goStage(ch, 0); } return; }
  const r = ROOMS.find(r => r.id === room), actions = { dev: 'type', rev: 'tick', lit: 'read', ana: 'type', qa: 'scan', vlm: 'scan', srv: 'type' };
  const target = r && NAV.nearestFree(NW, r.x + r.w / 2, r.z + r.d / 2, bodyOf(ch), { room }, 4);
  ch.stages = target ? [{ at: [...target, Math.PI], act: actions[room] || 'type', dur: 1e9 }] : SP.codex.st;
  if (ch.working) { ch.cur = null; ch.steps = []; ch.applied = null; goStage(ch, 0); }
}
// 夜勤さんの作業の場所：種類が分かる作業（まとめ・提案・候補・判断の用意・DX・消化）は宿直室の机。種類が分からない作業（不具合の修正・研究の一歩・修正のマージを含む）は、ランタンを持って研究開発室へ行く
function nightStage(ch, items) { const room = items.length && !items[0].topic ? 'dev' : null; if (ch.workRoom === room) return; ch.workRoom = room;
  const r = room && ROOMS.find(r => r.id === room), far = q => Math.min(...Object.entries(SP).filter(([k]) => k !== 'night').flatMap(([, s]) => [s.idle, ...s.st.map(g => g.at)]).map(a => Math.hypot(a[0] - q[0], a[1] - q[1])));
  const q = r && [[0.5, 0.5], [0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]].map(([a, b]) => NAV.nearestFree(NW, r.x + r.w * a, r.z + r.d * b, bodyOf(ch), { room }, 2)).filter(Boolean).sort((a, b) => far(b) - far(a))[0];   // 部屋の中の 5 点から、ほかの担当の持ち場に最も遠い点に立つ
  ch.stages = q ? [{ at: [...q, Math.PI], act: 'lamp', dur: 1e9 }] : SP.night.st; if (ch.working) { ch.cur = null; ch.steps = []; ch.applied = null; goStage(ch, 0); } }
function apply() {
  if (SHEET) return;
  const cx = actOf('codex'); if (cx?.working && (cx.items || []).some(i => i.work_room === 'meet')) MEET.until = Date.now() + MEET.hold; const meet = Date.now() < MEET.until;
  for (const a of AGS) { const ch = team[a.id], act = actOf(a.id), items0 = act && act.working ? (act.items || []).filter(i => !i.sub) : [], items1 = meet && MEET.at[a.id] ? [{ kind: '打合せ中', work_room: 'meet' }, ...items0] : items0, items = inCall(a.id) ? [{ kind: items0.length ? '通話中（作業も続いている）' : '通話中', work_room: 'call' }, ...items1] : items1, n = items.length, prev = prevN[a.id] ?? 0;
    if (n > 0 && ch.lifeManaged) {
      releaseRest(ch); ch.lifeManaged = false; ch.lifeKey = null; ch.lifeNote = null;
      if (!ch.visit) { ch.cur = null; ch.steps = []; ch.applied = null; }
    }
    if (n > 0 && ch.hidden && !ch.visit) {
      ch.hidden = false; ch.root.visible = true;
      startEntry(ch, { startedAt: Date.now() / 1000 });
    }
    setWorkRoom(ch, items); if (a.id === 'night') nightStage(ch, items);
    ch.on = n > 0; ch.real = ch.on; ch.items = items; ch.task = n ? (items[0].ask || items[0].doing || items[0].kind || '作業中') : '';   // copilot も、実データが実行中と示したときだけ作業する
    if (!lab.firstApply && prev > 0 && n === 0 && ch.kind !== 'job' && team.claude) deliver(ch, ARC, a.id === 'claude' ? null : team.claude, null);
    prevN[a.id] = n; ch.busy = busyOf(a.id); ch.fat = fatigueOf(a.id);
    if (n > 0 && ch.stages.length) { if (!ch.working) { ch.working = true; if (ch.rest) { releaseRest(ch); ch.snapAt = ch.sty?.calm ? null : simT + 20; } goStage(ch, 0); } } else { ch.working = false; ch.stg = null; if (SP[a.id] && !ch.lifeManaged && !ch.errand) idleSpot(ch); } }
  if (team.human) idleWant(team.human);
  lab.firstApply = false; panel();
}
function idleWant(ch) { if (ch.hidden) return; if (ch.rest) { const r = ch.rest; setWant(ch, r.x, r.z, 0, r.rot, r.mode, 'idle', r.use); return; } const s = ch.home; if (ch.seat && ch.seat !== s && ch.seat.used === ch) ch.seat.used = null; ch.seat = s; setWant(ch, s.x, s.z, s.y, s.rot, 'sit', 'idle', s.use); }
function handoff(m) {
  if (SHEET) return; const k = WHO(m.from), src = k && team[k]; if (!src || src.role.off || src.kind === 'job' && src.cur) return;
  state.ev.unshift(m); state.ev.length = Math.min(state.ev.length, 6); panel(); if (lab.paused) return;   // 一時停止中は動きを起こさず、再開のときに今の状態へ合わせる
  const DEST = { 研究設計: 'review', 文献: 'lit', 実装: 'dev', 定型作業: 'srv', 進捗: 'arc', 一般: 'lead' }, dz = DEST[m.channel] || 'lead', rcv = PLACE[dz], who = rcv && team[rcv] !== src ? team[rcv] : null, z = ZONES[PLACE_ROOM[dz]] || ZONES.lead;
  deliver(src, dz === 'arc' ? ARC : { x: z.x + (Math.random() - 0.5), z: z.z + (Math.random() - 0.5), rot: Math.PI }, dz === 'arc' ? null : who, () => { }, `${m.channel}へ`); printerKick();
}
// 状態の欄（画面上端の 1 行）。実際の /api/agents の状態から数える。古い応答（stale）のときは、最新ではないと明示する
let LASTSB = null;
function renderSB(d) { const e = $('sb'); if (!e) return; let w = 0, id = 0, ap = 0, dp = 0, rc = 0, nc = 0;
  if (d) { LASTSB = d; for (const a of AGS) { const p = d.permanent?.[a.id] ?? d.permanent?.[(a.legacy_ids || [])[0]], s = p?.state; if (s === 'working') w++; else if (s === 'waiting_approval') ap++; else if (s === 'waiting_dependency') dp++; else if (s === 'quota_wait' || s === 'rate_limited' || s === 'recovering') rc++; else if (s === 'not_configured' || (s === 'manual_only' && a.readiness === 'not_configured')) nc++; else id++; } }
  else for (const a of AGS) { const c = team[a.id]; if (c?.real) w++; else if (a.readiness === 'not_configured') nc++; else id++; }
  const cl = ['duet', 'muse', 'dot'].filter(inCall).length; e.textContent = (cl ? `通話中 ${cl}・` : '') + `作業中 ${w}・待機 ${id}・承認待ち ${ap}` + (dp ? `・依存待ち ${dp}` : '') + (rc ? `・回復待ち ${rc}` : '') + (nc ? `・未接続 ${nc}` : '') + (d?.stale ? `　状態は ${Math.round(d.snapshot_age ?? 0)} 秒前の値` : ''); e.classList.toggle('old', !!d?.stale); }
// ---------- データ：本番は /api/messages と /api/agents。つながらないときは見本に切り替えず、接続できないと表示する ----------
const setMode = (cls, txt) => { const e = $('mode'); e.className = 'chip ' + cls; e.textContent = txt; };
let msgOk = null; const CHIP = { run: 0, unk: 0 }; let agentsAvailable = STATIC ? null : true;
function refreshChip() {
  if (STATIC) {
    if (agentsAvailable === null) return setMode('loading', '接続確認中…');
    if (!agentsAvailable) return setMode('demo', 'おやすみ中（PCに接続できません）');
    return setMode('live', `実データ（サブエージェント実行中 ${CHIP.run}${overflow ? `、うち表示 ${[...subs.values()].filter(c => c.stage !== 'leaving' && c.sv.state !== 'unknown').length}` : ''}${CHIP.unk ? `、不明 ${CHIP.unk}` : ''}）`);
  }
  if (!REG && !DEMO && !SHEET) return setMode('err', '担当の登録表を取得できない（担当は描かない）'); if (msgOk == null || DEMO || SHEET) return; if (!msgOk) return setMode('err', '接続できない（実データを取得できていない）');
  const sh = [...subs.values()].filter(c => c.stage !== 'leaving' && c.sv.state !== 'unknown').length; setMode('live', `実データ（サブエージェント実行中 ${CHIP.run}${overflow ? `、うち表示 ${sh}` : ''}${CHIP.unk ? `、不明 ${CHIP.unk}` : ''}）`); }
function markSleeping(old) {
  report(false, old); applyCalls(null);
  const wasAvailable = agentsAvailable !== false; applySteps(null); applyTopics(null); applyDuet(null); applyDots(null);
  agentsAvailable = false; CHIP.run = 0; CHIP.unk = 0;
  if (wasAvailable) {
    state.act = {};
    if (LASTSB) { LASTSB = null; reconcileSubs([]); }   // 最後の応答を破棄し、サブエージェントを退館させる。一度も応答を受けていないときは、再読み込みの直後の扱いを保つため呼ばない
    for (const a of AGS) {
      const ch = team[a.id];
      if (ch?.lifeManaged) { releaseRest(ch); ch.lifeManaged = false; ch.lifeKey = null; ch.lifeNote = null; }
      prevN[a.id] = 0;
    }
    apply();
    if (cardFn) renderCard();
  }
  const e = $('sb'); e.textContent = 'AIの稼働はおやすみ中（PCに接続できません）'; e.classList.remove('old');
  refreshChip();
}
let lastTs = 0, firstPoll = true, pt;
async function poll() {
  try { const r = await apiFetch('/api/messages', { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); const d = await r.json(); if (!PUB) state.act = d.activity || {}; state.msgs = d.messages || [];
    const fresh = state.msgs.filter(m => m.ts > lastTs); if (fresh.length) lastTs = fresh.at(-1).ts;
    apply(); if (PUB) { state.ev = state.msgs.slice(-50).reverse(); panel(); firstPoll = false; }
    else if (firstPoll) { state.ev = state.msgs.slice(-6).reverse(); panel(); firstPoll = false; }
    else fresh.slice(-4).forEach((m, i) => setTimeout(() => handoff(m), i * 1200));
    msgOk = true; refreshChip();
  } catch (e) { msgOk = false; refreshChip(); }
}
async function pollAgents() {
  try { const r = await apiFetch('/api/agents', { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); const d = await r.json();
    if (STATIC && d.stale) { markSleeping(true); return; }
    if (STATIC) { agentsAvailable = true; refreshChip(); report(true); }
    if (applyCalls(d.stale ? null : d.permanent)) apply();   // 通話：始まりと終わりをすぐに反映する
    renderSB(d);
    applyBg(d.bg, team.claude); applySteps(d.stale ? null : d.bg, d.now); applyClones(d.stale ? null : d.bg?.sessions); linksAgents(d);
    applyTopics(d.stale ? null : d.permanent, d.now);   // 秘書と dots：作業の区分ごとの動き
    applyDuet(d.stale ? null : d.permanent, d.now);
    applyDots(d.stale ? null : d.permanent, d.now);
    if (D.sec) D.sec.real = d.permanent?.dot?.state === 'working';   // 受付の秘書（dots）の作業中の印
    for (const k of ['duet', 'muse', 'dot']) EAST.plan(k, d.permanent?.[k]?.plan, d.permanent?.[k]?.plan_total);   // 定期タスクの板（秘書室）
    { const da = d.permanent?.muse?.done_at, ch = team.muse; if (ch && da !== ch.doneSeen) { const was = ch.doneSeen; ch.doneSeen = da ?? null; if (was !== undefined && typeof da === 'number' && (d.now ?? Date.now() / 1000) - da < 60) ch.cheerUntil = Date.now() + 5000; } }   // 達成（状態「終了」）：60 秒以内のものを 1 回だけ演出する
    { const L = d.permanent?.night?.shift?.last, ch = team.night; if (ch && (L?.at ?? null) !== ch.doneSeen) { const was = ch.doneSeen; ch.doneSeen = L?.at ?? null; if (was !== undefined && typeof L?.at === 'number' && (d.now ?? Date.now() / 1000) - L.at < 120) { ch.sayText = `${L.n} 件、終えました`; ch.sayUntil = Date.now() + 20000; } } }   // 夜勤さん：勤務を終えた直後（120 秒以内）に、終えた件数（実測）を 1 回だけ話す
    if (d.stale) return;   // 古い値のときは、新しい作業や待機への切り替えを始めない。次の新しい応答で通常に戻る
    if (PUB) { state.act = Object.fromEntries(AGS.filter(a => (d.permanent?.[a.id] ?? d.permanent?.[(a.legacy_ids || [])[0]])?.state === 'working').map(a => [a.id, { working: true, items: [{ kind: '作業中', work_room: d.permanent?.[a.id]?.work_room, topic: d.permanent?.[a.id]?.topic }] }])); apply(); }   // 公開版は、/api/agents の状態だけで作業中を決める
    for (const a of AGS) updateRest(team[a.id], a, d);
    updateHuman(d); if (!RC.wc) { RC.wc = 1; welcomeCheck(); }
    CHIP.run = d.running; CHIP.unk = d.agents.filter(a => a.state === 'unknown' && Date.now() / 1000 - a.updated < 3600).length; reconcileSubs(d.agents); if (cardFn) renderCard(); if (STATIC) refreshChip(); }
  catch (e) { if (STATIC) { markSleeping(); return; } msgOk = false; refreshChip(); } }

let PSTAT = null;   // プロフィールの完了件数・最近の成果物（pollTasks が書く）
// 東棟の係と木：/api/east-public（道具の種類・木の高さの割合・札の枚数だけ）。取得の失敗では、前の表示を残す
async function pollEast() { try { const r = await apiFetch('/api/east-public', { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); const d = await r.json(); EAST.apply(d.mcp ?? null, d.repos ?? null); } catch (e) { EAST.apply(undefined, undefined); } if (cardFn) renderCard(); }
async function pollTasks() { try { const r = await apiFetch('/api/tasks', { cache: 'no-store' }); if (r.ok) state.tasks = (await r.json()).tasks || []; } catch (e) { }
  if (!PUB) try { const r = await fetch('/api/profile-stats', { cache: 'no-store' }); PSTAT = r.ok ? await r.json() : null; } catch (e) { PSTAT = null; } }   // プロフィールの完了件数・最近の成果物（無ければ「未取得」）   // 忙しさ：割り当て中のタスク数
let demoT = 0; const HOLD = Q.get('hold');
function demoPhase(ph) { const it = (n, o = 0, ask) => Array.from({ length: n }, (_, i) => ({ kind: 'サブエージェント', sub: true, ask: ask || ['図の一覧を直す', '刺激を生成', 'Z 順の再解析', '文献の基準値を調べる', '形式チェック'][(i + o) % 5], doing: null }));
  state.act = [{ claude: { working: true, items: [{ kind: '会話', ask: '設計を確認', doing: 'Bash：実行' }] }, sonnet: { working: true, items: it(3, 0) } },
    { claude: { working: true, items: it(2, 3) }, sonnet: { working: true, items: it(2, 3, '文献の基準値を調べる') }, haiku: { working: true, items: it(2, 4) } },
    { claude: { working: true, items: [{ kind: '会話', ask: '審査の結果を読む', doing: 'Read：codex の回答' }] }, codex: { working: true, items: [{ kind: 'codex exec', ask: 'Z 順の設計を審査', doing: null }] }, sonnet: { working: true, items: it(1, 1) } },
    { haiku: { working: true, items: it(1, 4) }, sonnet: { working: false, items: [] } }][ph % 4]; apply();
  reconcileSubs(Object.entries(state.act).flatMap(([k, a]) => (a.items || []).filter(i => i.sub).map((i, n) => ({ id: k + n + i.ask, state: 'running', description: i.ask, model: k, parent: 'demo', depth: 1, t0: Date.now() / 1000, updated: Date.now() / 1000 })))); }
function demoTick() { const ph = Math.floor(demoT++ / 5) % 4; if (HOLD == null) { demoPhase(ph); if (demoT % 3 === 0) handoff({ from: ['claude', 'sonnet', 'haiku'][demoT % 3 || 0] || 'claude', channel: ['研究設計', '実装', '進捗', '定型作業', '文献'][demoT % 5], text: '見本の発言', ts: Date.now() / 1000 }); } }
if (SHEET) { setMode('demo', '見本（並べて確認）'); }
else if (DEMO) { setMode('demo', '見本（実データではない）'); if (HOLD != null) demoPhase(+HOLD); else { setInterval(demoTick, 3000); demoTick(); } }
else if (STATIC) {
  refreshChip(); $('sb').textContent = 'AIの稼働状況を確認しています…';
  let syncing = false, boardAt = 0;
  const syncLive = async () => {
    if (syncing) return; syncing = true;
    try { await pollAgents(); if (agentsAvailable) { await poll(); await pollLife(); if (Date.now() - boardAt > 30000) { boardAt = Date.now(); await pollBoard(); } } }
    finally { syncing = false; }
  };
  syncLive(); pt = setInterval(syncLive, 5000); pollEast(); setInterval(pollEast, 60000);
}
else { pollBoard(); setInterval(pollBoard, 30000); poll(); pollAgents(); pollTasks(); pollLife(); pt = setInterval(() => { poll(); pollAgents(); pollTasks(); pollLife(); }, 5000); }

export { state, actOf, WHO, apply, idleWant, handoff, LASTSB, renderSB, refreshChip, PSTAT, demoPhase };
