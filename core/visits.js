// lab/core/visits.js：道具カウンター（東棟）への来訪。MCP の呼び出しがあると、呼び出した研究員（会話の記録からは Claude Code の呼び出しとしか分からないため、所長）がカウンターへ歩いて道具を受け取り、
// 持ち場へ戻り、少し後で返しに来る。調べものの道具（虫眼鏡）は、係に尋ねる身振りと「？」の吹き出し。呼び出しが無い時間は、数分に 1 回、手の空いた研究員が返却か質問に来る。
// 立ち位置は layout.json の mcp_visit.spots（3 か所。同じ位置に 2 体は立たない）。作業中・打合せ中の研究員は、実際の呼び出しの本人を除いて動かさない。公開版も同じ動き（使う値は道具の種類と時刻のみ）。
import { LAY, AGS } from './config.js';
import { EAST } from './building.js';
import { lab } from './state.js';
import { setWant } from './movement.js';
import { team, idleSpot, goStage } from './characters.js';

const CFG = LAY.mcp_visit || {}, SPOTS = (CFG.spots || []).map(p => ({ p, by: null })), SKIP = new Set(CFG.exclude || []), seen = {}, queue = [];
const STAY = 3500, BACK = (CFG.return_sec ?? 45) * 1000, LIMIT = 150000;   // カウンターにいる時間、返しに来るまでの時間、あきらめる時間（ms）
let first = true, nextIdle = Date.now() + 60000 + Math.random() * 60000;
const free = ch => ch && !ch.hidden && !ch.dying && !ch.visit && !ch.errand && ch.workRoom !== 'meet';
function start(ch, clerk, kind, ret) {   // kind：take（受け取る）・put（返す）・ask（尋ねる）
  const s = SPOTS.filter(q => !q.by).sort((a, b) => Math.abs(a.p[0] - clerk.x) - Math.abs(b.p[0] - clerk.x))[0]; if (!s || !free(ch)) return false;
  s.by = ch; ch.errand = { s, clerk, kind, ret, ph: 'go', t0: Date.now(), t: 0 }; if (kind === 'put' && ch.r.doc) ch.r.doc.visible = true; return true; }
function finish(ch) { const e = ch.errand; if (!e) return; e.s.by = null; ch.errand = null; if (ch.bubbleText === '？') ch.bubbleText = ''; if (ch.r.doc && e.kind !== 'take') ch.r.doc.visible = false;
  ch.applied = null; ch.lifeKey = null; if (ch.working && ch.stages.length) goStage(ch, ch.si || 0); else if (ch.rest || LAY.stations?.[ch.key]) idleSpot(ch); }
function tick() { const now = Date.now(), clerks = (EAST.clerks || []).filter(c => c.row);
  // 実際の呼び出し：前に見た時刻より新しく、直近 5 分以内のもの。読み込む前の呼び出しは再生しない。手順の欄から先に届けた分（lab.toolAt）は重ねない
  for (const c of clerks) { const k = c.row.name, last = c.row.last; if (!last || seen[k] === last) continue; const age = now - Date.parse(last), isNew = seen[k] !== undefined || !first; seen[k] = last;
    if (isNew && age < 300000 && now - (lab.toolAt || 0) > 90000 && queue.length < 3) queue.push(c); }
  if (EAST.mcp) first = false;
  if (queue.length && free(team.claude) && start(team.claude, queue[0], queue[0].kind === 'lens' ? 'ask' : 'take', true)) queue.shift();
  // 呼び出しが無い時間：手の空いた研究員が 1 人、返却か質問に来る
  if (now > nextIdle) { nextIdle = now + 150000 + Math.random() * 150000;
    const c = AGS.map(a => team[a.id]).filter(ch => free(ch) && !ch.working && !ch.real && !SKIP.has(ch.key) && ch.role.a?.category !== 'staff' && !ch.errandBack);
    if (clerks.length && c.length && !queue.length) start(c[Math.floor(Math.random() * c.length)], clerks[Math.floor(Math.random() * clerks.length)], Math.random() < 0.5 ? 'ask' : 'put', false); }
  for (const a of AGS) { const ch = team[a.id]; if (!ch) continue;
    if (ch.errandBack && now > ch.errandBack.at && free(ch)) { const b = ch.errandBack; if (start(ch, b.clerk, 'put', false)) ch.errandBack = null; else if (now > b.at + 120000) { ch.errandBack = null; if (ch.r.doc) ch.r.doc.visible = false; } }
    const e = ch.errand; if (!e) continue;
    if (ch.workRoom === 'meet' || ch.hidden || now - e.t0 > LIMIT) { finish(ch); continue; }   // 打合せを優先する。着けないときはあきらめる
    const [x, z, rot] = e.s.p, at = Math.hypot(ch.root.position.x - x, ch.root.position.z - z) < 0.45 && !ch.walking;
    if (e.ph === 'go') { setWant(ch, x, z, 0, rot, 'stand', 'idle'); if (at) { e.ph = 'at'; e.t = now; e.clerk.give = -1; if (e.kind === 'ask') ch.bubbleText = '？'; if (e.kind === 'put' && ch.r.doc) ch.r.doc.visible = false; } }
    else if (now - e.t > STAY) { if (e.kind === 'take') { if (ch.r.doc) ch.r.doc.visible = true; if (e.ret) ch.errandBack = { clerk: e.clerk, at: now + BACK }; } finish(ch); } } }
if (SPOTS.length) setInterval(tick, 500);
export { tick as tickVisits };
