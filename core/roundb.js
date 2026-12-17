// lab/core/roundb.js：回 B の設備：家具の記録の種類から設備（掲示板・滞留の受け台・休憩の設備）を作る。掲示板と滞留の取得（/api/board・/api/backlog）、滞留のボトムシート。
// 担当と書き換えの規則は lab/core/OWNERS.md。元は lab/index.html の 1 つの <script type="module">（2026-12-07 に分けた）。
import './scene.js';   // 評価の順番を元の 1 ファイルと同じにする（前のモジュールの評価が終わってから、このモジュールを評価する）
import * as THREE from 'three';
import { makeBoard } from '../board.js';
import { makeBacklogTray } from '../backlog.js';
import { makeTreeBench, makeCoffeeStand } from '../facilities-atrium.js';
import { makeChess, makeBoardGame, makeDarts, makeReadingSofa, makeNapBed, makeWorkbench } from '../facilities-rest.js';
import { PUB, EMBED, esc, LAY, NW, RM, apiFetch } from './config.js';
import { FR, gF } from './building.js';
import { chars } from './characters.js';
import { state } from './data.js?v=chatfix-1';
import { cardFn, renderCard, setCard, focusOn } from './ui.js?v=chatfix-1';

// ---------- 回 B の設備：家具の記録の種類から部品を作り、記録の位置・回転のグループに置く（LAB-SPEC-roundb.md 5 節）----------
const MAKE = { tree_bench: makeTreeBench, coffee_stand: makeCoffeeStand, chess: makeChess, board_game: makeBoardGame, darts: makeDarts, reading_sofa: makeReadingSofa, nap_bed: makeNapBed, workbench: makeWorkbench,
  signage_pylon: T => makeBoard(T, { kind: 'pylon' }), signage_wall: T => makeBoard(T, { kind: 'wall' }), backlog_tray: makeBacklogTray };
const FULLY_DYNAMIC = new Set(['signage_pylon', 'signage_wall', 'backlog_tray']);
const FAC = {}, BOARDS = [], TRAYS = [];   // 家具の記録から作った設備。building.js が mountFacilities() で置く（元の 1 ファイルと同じ順番で、静的な部品をまとめる前に置く）
function mountFacilities() { for (const R of LAY.furniture) if (MAKE[R.type]) { const f = MAKE[R.type](THREE); gF(R.id).add(f.group); FAC[R.id] = f; f.group.traverse(m => { if (FULLY_DYNAMIC.has(R.type)) m.userData.dyn = true; m.userData.fac = R.id; }); }
  BOARDS.push(...Object.keys(FAC).filter(id => FR[id].type.startsWith('signage_'))); TRAYS.push(...Object.keys(FAC).filter(id => FR[id].type === 'backlog_tray')); }
// 利用位置に着いた研究員に use、離れたら release を呼ぶ（席の予約は RESV と nav.js の側。ここは演出だけ）
function facTick(t, dt) { const on = {};
  for (const ch of chars) { const u = ch.rest?.use, p = [ch.root.position.x, ch.root.position.z]; if (u && FAC[u.furn] && !ch.hidden && !ch.walking && !ch.cur && !ch.steps.length && Math.hypot(p[0] - u.x, p[1] - u.z) < 0.3) on[u.key] = ch.key; }
  for (const u of Object.values(NW.uses)) { const f = FAC[u.furn]; if (!f) continue; const w = on[u.key] ?? null, c = f.occupied[u.idx]; if (c !== w) { if (c != null) f.release(u.idx); if (w) f.use(u.idx, w); } }
  for (const [id, f] of Object.entries(FAC)) { f.update(dt); if (f.throwDart && f.occupied.some(Boolean) && t > (f.nextDart ?? 0)) { f.nextDart = t + 2.5; f.throwDart(); } } }
async function pollBoard() {   // 掲示板と部門の滞留（API は 60 秒は同じ値を返すため 30 秒ごと）。公開版は数だけの版が返る
  try { const r = await apiFetch('/api/board', { cache: 'no-store' }); if (r.ok) { const d = await r.json(); BOARDS.forEach(id => FAC[id].setData(d)); } } catch (_) { }
  try { const r = await apiFetch('/api/backlog', { cache: 'no-store' }); if (r.ok) { const d = state.backlog = await r.json(); TRAYS.forEach(id => FAC[id].set((d.departments || []).find(q => q.room === FR[id].dept) || { queued: 0 })); if (cardFn?.tray) renderCard(); } } catch (_) { } }
function openLink(link) { const v = link.slice(2); try { if (EMBED && parent !== window && parent.switchView) return parent.switchView(v.split('/')[0]); } catch (_) { } location.href = link; }   // 3D は chat.html の iframe の中。chat.html はハッシュで画面を切り替えないため switchView を呼ぶ
function showBacklog(id) { const dept = FR[id].dept, fn = () => { const d = (state.backlog?.departments || []).find(q => q.room === dept), nm = RM[dept]?.name ?? dept;
    if (!d) return `<h3>${esc(nm)}の滞留</h3><div class="row k">滞留のデータはまだ届いていない。</div>`;
    const tot = d.running + d.waiting + d.approval_wait + d.recovery_wait, o = d.oldest, row = (k, n) => `<div class="row"><span class="k">${k}</span> ${n} 件 / 全 ${tot} 件</div>`;
    return `<h3>${esc(nm)}の滞留</h3><div class="row"><span class="tag">部門</span><span class="k">箱の数 ＝ 実行中を除く件数（上限 8、超えた分は「+n」）</span></div>` + row('実行中', d.running) + row('待機中', d.waiting) + row('承認待ち', d.approval_wait) + row('回復待ち', d.recovery_wait)
      + (PUB ? `<div class="row"><span class="k">最も古い滞留</span> ${d.oldest_age_days == null ? '不明' : d.oldest_age_days + ' 日'}</div>`
        : (o ? `<div class="row"><span class="k">最も古い滞留</span> ${esc(o.name)}（${o.age_days == null ? '日数不明' : o.age_days + ' 日'}）<div class="k">${esc(o.reason || '')}。担当 ${esc(o.who || '未定')}${o.after?.length ? '。after：' + esc(o.after.join('、')) : ''}</div></div>` : '')
        + (d.age_unknown ? `<div class="row k">待ち始めの時刻が不明：${d.age_unknown} 件（tasks.json に作成の時刻が無い）</div>` : '')
        + `<button class="pfo" data-link="${esc(o?.link || '/#schedule')}">📋 ポータルの工程を開く</button>`); };
  fn.tray = true; setCard(fn);
  focusOn(new THREE.Box3().setFromObject(FAC[id].group)); }

export { FAC, BOARDS, TRAYS, mountFacilities, facTick, pollBoard, openLink, showBacklog };
