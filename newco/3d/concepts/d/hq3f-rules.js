// 本館 3 階の行動の規則（持ち主：動きの担当）。原文：design/VISION-hq3f.md。three.js を使わない。node hq3f-rules.js で自己検査
// 規則だけで動かし、AI は呼ばない（追加の AI 呼び出しはゼロ）。段の行き先は places() が SPOTS の id・room から選ぶ。
// 架空の演出と実際の研究を区別する：画面の real が付いた表示（rd-compare の experiments など）は取得できた記録だけを出し、取得できない研究結果は作らない。
//   審査の流れ（代表の原文 14）  開発担当が結果をまとめる → 受け渡し室から送る → 審査担当が書庫から関連資料 → 比較・検討 → 審査会議で発表と質疑
//                                → 開発担当へ修正を依頼 → プロジェクト室で方針 → 発表練習室で練習 → 印刷室で資料 → 交流ラウンジで休憩
const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
const id = re => s => re.test(s.id);
const inRoom = (room, re) => s => s.room === room && (!re || re.test(s.id));

const FALLBACK = {
  // 1. 学術審査室
  rev_desk: s => s.room === 'control-3-rev' && s.owner === 'codex',
  rev_guest: s => s.room === 'control-3-rev' && s.kind === 'work' && !s.owner && !/review/.test(s.id),   // 審査を受ける研究員（開発担当）の席
  rev_read: id(/control-3-rev-review/),
  rev_compare: id(/in-rv-compare$/), rev_wb: id(/in-rv-wb$/), rev_criteria: id(/in-rv-criteria$/), rev_booth: id(/in-rv-booth$/),
  rev_collab: id(/control-3-rev-quiet/),
  // 2. 審査会議室
  rm_judge: id(/in-rm-judge$/), rm_presenter: id(/in-rm-presenter$/), rm_present: id(/in-rm-present$/), rm_book: id(/in-rm-book$/),
  // 3. 審査記録の書庫
  ar_ctrl: id(/in-ar-ctrl$/), ar_search: id(/in-ar-search$|control-3-archive-search/), ar_aisle: id(/in-ar-aisle$/), ar_wagon: id(/in-ar-wagon$/), ar_sort: id(/in-ar-sort$/),
  ar_read: inRoom('control-3-archive', /read|desk/),
  // 4. 資料の受け渡し室
  po_counter: id(/in-lab-post$|lab-3-post-hand/), po_dept: id(/in-po-dept$/), po_sort: id(/in-po-sort$/), po_scan: id(/in-po-scan$/),
  po_capsule: id(/in-po-capsule$/), po_wagon: id(/in-po-wagon$/), po_robot: id(/in-po-robot$/),
  // 5. 発表練習室
  ps_present: id(/lab-3-practice-present/), ps_listen: id(/in-lab-practice$|lab-3-practice-listen/), ps_qmic: id(/in-ps-qmic$/), ps_wait: id(/in-ps-wait$/), ps_cam: id(/in-ps-cam$/),
  // 6. 研究開発室（3 階：学術研究・実験・可視化）
  rd_team: inRoom('lab-3-dev', /lab-3-dev-team/), rd_algo: id(/in-rd-algo$/), rd_formula: id(/in-rd-formula$/), rd_compare: id(/in-rd-compare$/), rd_viz: id(/in-lab-dev-big$/),
  rd_vtable: id(/in-rd-vtable$/), rd_holo: id(/in-rd-holo$/), rd_booth: inRoom('lab-3-dev', /lab-dev-booth/), rd_reading: id(/in-rd-reading$/), rd_exp: id(/in-rd-exp$/),
  // 7. プロジェクト室 3
  pj_desk: id(/in-lab-proj3$|lab-3-project-sprint/), pj_table: id(/in-pj-table$/), pj_roadmap: id(/in-pj-roadmap$/), pj_wall: id(/in-pj-wall$/), pj_compare: id(/in-pj-compare$/),
  pj_model: id(/in-pj-model$/), pj_focus: id(/in-pj-focus$/), pj_coffee: id(/in-pj-coffee$/),
  // 8. 一般会議室・小会議室・ガラスの相談ポッド
  mt_book: id(/control-3-meet-[abs]-book|lab-3-pod-[we]-book/),
  mt_table: s => /^(control-3-meet-[abs]|lab-3-pod-[we])$/.test(s.room) && s.kind === 'table',
  // 9. 研究の谷を見る交流ラウンジ
  lg_counter: id(/lab-3-counter/), lg_coffee: id(/lab-3-lounge-coffee/), lg_sofa: id(/lab-3-lounge-sofa|lab-3-lounge-lchair|in-lg3-curve$|in-lg3-tier$/),
  lg_books: id(/in-lg3-books$/), lg_binoc: id(/in-lg3-binoc$/), lg_model: id(/in-lg3-model$/),
  // 10. 窓際の休憩スペース
  wb_bench: id(/in-wb-bench[WE]$/), wb_solo: id(/in-wb-solo-\d$/), wb_vending: id(/wb-vending/),
  // 12. 印刷室・裏方設備（給湯・清掃・ロッカーは廊下の共通設備を使う）
  pt_print: id(/in-pt3-print$/), pt_paper: id(/in-pt3-paper$/), pt_bind: id(/in-pt3-bind$/), pt_supply: id(/in-pt3-supply$/),
  tea: id(/(-3-corr-[we]|pantry-3-[we])-tea$/), /* 給湯は 2026-12-08 から給湯室（pantry-3-w・pantry-3-e）の中 */ locker: id(/-3-corr-[we]-locker$/),
  // 13. 廊下・吹き抜け
  hall_bridge: id(/in-hall3-bridge$/), hall_bench: id(/in-hall3-bench$/), hall_meet: id(/in-hall3-meet$/),
  webmeet: id(/webmeet/),   // オンライン会議の個室ブース（代表の指示 2026-12-07）
};
export function places(SPOTS) {
  const out = {}, in3 = s => s.building === 'hq' && s.level === 3;
  for (const [k, f] of Object.entries(FALLBACK)) out[k] = SPOTS.filter(s => in3(s) && f(s));
  return out;
}

// 段の列（代表の原文 1〜13 の行動）。'walk:' は歩いて行くだけの段
export const PLANS = {
  // 1. 学術審査室
  read_paper: ['rev_read'], compare_papers: ['rev_compare'], write_memo: ['rev_read'], method_review: ['rev_wb'],
  ask_developer: ['rev_desk', 'walk:rev_guest'],          // 審査担当が開発担当を呼んで質問する（審査を受ける研究員の席で答える）
  summarize_review: ['rev_criteria', 'rev_desk'], focus_read: ['rev_booth'], collab_review: ['rev_collab'],
  // 2. 審査会議室（REACT で視線・頷き・考え込む・手を挙げるを連動）
  review_meeting: ['rm_book', 'rm_judge'], present_research: ['rm_presenter', 'rm_present'], qa_session: ['rm_judge'], rebuttal: ['rm_present'],
  compare_methods: ['rm_judge'], judges_discuss: ['rm_judge'], report_result: ['rm_judge'],
  // 3. 審査記録の書庫
  archive_search: ['ar_search'], shelf_move: ['ar_ctrl'], take_out: ['ar_aisle'], load_wagon: ['ar_wagon'], read_archive: ['ar_read'], return_doc: ['ar_wagon', 'ar_aisle'], scan_doc: ['ar_sort'],
  // 4. 資料の受け渡し室
  deposit: ['po_scan', 'po_counter'], sort_docs: ['po_sort'], capsule_send: ['po_capsule'], dispatch: ['po_wagon'], receive_doc: ['po_dept'], robot_wait: ['po_robot'],
  // 5. 発表練習室
  go_on_stage: ['ps_wait', 'ps_present'], switch_slide: ['ps_present'], point_explain: ['ps_present'], ask_question: ['ps_qmic'],
  applaud: ['ps_listen'], feedback: ['ps_listen'], review_recording: ['ps_cam'],
  // 6. 研究開発室
  compare_results: ['rd_compare'], algo_discuss: ['rd_algo'], write_paper: ['rd_booth'], make_figure: ['rd_vtable'], explain_wb: ['rd_formula'],
  pair_work: ['rd_algo'], joint_review: ['rd_viz'], run_experiment: ['rd_exp'], read_prior: ['rd_reading'], inspect_graph: ['rd_holo'],
  // 7. プロジェクト室 3
  assign_task: ['pj_wall'], cowork: ['pj_desk'], solve_problem: ['pj_compare'], policy_talk: ['pj_roadmap', 'pj_table'],
  hand_deliverable: ['pj_model'], handover3: ['pj_table'], focus_work: ['pj_focus'], coffee_break3: ['pj_coffee'],
  // 8. 会議室（MEETING_STAGES の順に進む）
  meeting3: ['mt_book', 'mt_table'],
  // 9. 交流ラウンジ
  chat3: ['lg_coffee', 'lg_sofa'], consult3: ['lg_sofa'], coffee3: ['lg_coffee'], read_magazine: ['lg_books'], valley_view: ['lg_counter'],
  binoculars: ['lg_binoc'], model_point: ['lg_model'],
  // 10. 窓際の休憩
  think_alone: ['wb_solo'], read_book: ['wb_solo'], drink: ['wb_vending', 'wb_bench'], look_out: ['wb_bench'], sit_with_friend: ['wb_bench'],
  // 12. 印刷室・裏方
  print_docs: ['pt_print'], refill_paper: ['pt_paper'], bind_docs: ['pt_bind'], organize_docs: ['pt_bind'], make_tea: ['tea'], get_supplies: ['pt_supply'], to_locker: ['locker'],
  // 13. 廊下
  webmeet: ['rd_team', 'webmeet', 'rd_team'],   // 机を離れてブースでオンライン会議に出て、机に戻る
  greet: ['hall_meet'], chat_stand: ['hall_meet'], meet_wait: ['hall_bench'], walk_together: ['walk:hall_bridge', 'walk:hall_meet'], bridge_view: ['hall_bridge'],
};
// 清掃は清掃ロボの巡回（廊下の -clean の棚に戻る）が持つ。ここでは段を作らない

// 8. 会議室の段：予約 → 待ち合わせ → 集合 → 着席 → 会話 → 資料共有 → 退室 → 片付け
export const MEETING_STAGES = ['reserve', 'wait', 'gather', 'sit', 'talk', 'share_doc', 'leave', 'tidy'];

// 2. 審査会議の反応：発表者を見る（look）・頷く（nod）・考え込む（think）・手を挙げる（raise_hand）を、発表の段に合わせて連動させる
export const REACT = { present: ['look', 'nod', 'look', 'think'], qa: ['raise_hand', 'look', 'think', 'nod'], rebuttal: ['look', 'think', 'nod', 'look'], discuss: ['look', 'nod', 'think', 'look'] };
// 席の番号と経過の秒から反応を選ぶ。同じ瞬間に全員が同じ動きをしないよう席ごとにずらし、8 秒ごとに切り替える
export const reactAt = (phase, seat, sec) => { const L = REACT[phase] || REACT.present; return L[(Math.floor(sec / 8) + seat * 3 + Math.floor(hash(phase + seat) * 4)) % L.length]; };
// 質疑の段では、手を挙げた席の 1 人だけが質問マイクを持つ（同時に 2 人は質問しない）
export const asker = (sec, nSeats) => Math.floor(sec / 24) % Math.max(1, nSeats);

// 3. 可動式書架：通路を開ける書架の番号 open を選ぶと、それより後ろの書架が接線方向へ gap m ずれる。開く通路は常に 1 本
export const mobileOffsets = (n, open, gap = 0.9) => Array.from({ length: n }, (_, i) => (i >= open ? gap : 0));
export const SHELF_SPEED = 0.25;   // 書架の移動の速さ（m/秒）。0.9 m の通路を約 3.6 秒で開ける
export const ARCHIVE_STAGES = ['search', 'shelf_move', 'enter_aisle', 'take_out', 'load_wagon', 'read', 'return'];

// 4. 自動搬送カプセル：発着台 → 透明なチューブ → 地下の物流倉庫（b1-ware）。経路の点を一定の速さで進み、消えたり瞬間移動したりしない
export const CAPSULE_SPEED = 1.5;   // m/秒
export function capsulePath(floors) {
  const fl = floors.buildings.find(b => b.id === 'hq').floors, f3 = fl.find(f => f.level === 3), f0 = fl.find(f => f.level === 0);
  const items = f3.rooms.flatMap(r => r.items), st = items.find(i => i.id === 'po-capsule'), tb = items.find(i => i.id === 'po-tube');
  const ware = f0?.rooms.find(r => r.id === 'b1-ware'); if (!st || !tb || !ware) return null;
  const [wx, wz] = ware.poly.reduce((a, [x, z]) => [a[0] + x / ware.poly.length, a[1] + z / ware.poly.length], [0, 0]);
  const y3 = f3.y + 1.1, y0 = f0.y + 1.1;
  return [[st.x, y3, st.z], [tb.x, y3, tb.z], [tb.x, y3 + 2.6, tb.z], [tb.x, y0, tb.z], [wx, y0, wz]];   // 天井の高さまで上げてからチューブの中を下る
}
export function capsuleAt(path, sec) {   // 経路の上の位置。終点に着いたら終点に留まる
  let d = sec * CAPSULE_SPEED;
  for (let i = 1; i < path.length; i++) { const a = path[i - 1], b = path[i], L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (d <= L) { const t = L ? d / L : 0; return a.map((v, k) => v + (b[k] - v) * t); } d -= L; }
  return path[path.length - 1].slice();
}
export const POST_STAGES = ['deposit', 'scan', 'sort', 'capsule_in', 'travel', 'deliver', 'receive'];

// 5. 発表練習の段
export const PRACTICE_STAGES = ['wait', 'go_on_stage', 'switch_slide', 'point_explain', 'question', 'applaud', 'feedback', 'review_recording'];

// 14. 研究活動の連続した演出：開始の時刻から段ごとに続けて進む（途切れない）。dev は開発担当、rev は審査担当
export const DEV = 'antigravity', REV = 'codex';
export const REVIEW_CYCLE = [
  { n: '開発担当者が実験結果をまとめる', who: [DEV], plan: 'compare_results', min: 25 },
  { n: '受け渡し室から審査担当者へ送る', who: [DEV], plan: 'capsule_send', min: 10 },
  { n: '審査担当者が書庫から関連資料を取り出す', who: [REV], plan: 'take_out', min: 15 },
  { n: '比較・検討する', who: [REV], plan: 'compare_papers', min: 25 },
  { n: '審査会議室で発表と質疑応答', who: [DEV, REV, 'claude'], plan: 'present_research', min: 30 },
  { n: '開発担当者へ修正を依頼する', who: [REV, DEV], plan: 'ask_developer', min: 10 },
  { n: 'プロジェクト室で方針を議論する', who: [DEV, 'sonnet'], plan: 'policy_talk', min: 25 },
  { n: '発表練習室で練習する', who: [DEV, 'sonnet', 'haiku'], plan: 'go_on_stage', min: 25 },
  { n: '印刷室で資料を準備する', who: [DEV], plan: 'print_docs', min: 10 },
  { n: '交流ラウンジで雑談・休憩する', who: [DEV, REV], plan: 'chat3', min: 20 },
];
export const CYCLE_START = 9 * 60 + 30;
export function cycleAt(min) {   // その時刻の段と、段の中の経過（0〜1）
  let t = CYCLE_START; for (const [i, s] of REVIEW_CYCLE.entries()) { if (min >= t && min < t + s.min) return { i, step: s, f: (min - t) / s.min }; t += s.min; } return null;
}
export const joinCycle = (key, min) => { const c = cycleAt(min); return c && c.step.who.includes(key) ? c.step.plan : null; };

// 部署をまたぐ日々の流れ（複数人。開始の時刻は決まった順で毎日同じ）
export const FLOWS = [
  { id: 'archive', at: 13 * 60, roles: [[REV, 'archive_search'], ['haiku', 'return_doc']], note: '書庫で審査記録を探し、可動式書架を動かして取り出す' },
  { id: 'post', at: 14 * 60, roles: [['copilot', 'robot_wait'], ['haiku', 'sort_docs'], ['sonnet', 'deposit']], note: '受け渡し室で資料を預け、仕分けて他部署へ配送する' },
  { id: 'algo', at: 15 * 60, roles: [[DEV, 'algo_discuss'], ['sonnet', 'pair_work'], ['claude', 'explain_wb']], note: '研究開発室でアルゴリズムを議論し、ホワイトボードで説明する' },
  { id: 'meet3', at: 16 * 60, roles: [['sonnet', 'meeting3'], ['haiku', 'meeting3']], note: '一般会議室を予約して打ち合わせる' },
  { id: 'window', at: 16 * 60 + 40, roles: [['dot', 'sit_with_friend'], ['grok', 'sit_with_friend']], note: '窓際のベンチに並んで座る' },
];
export const flowAt = min => FLOWS.find(f => min >= f.at && min < f.at + 40) || null;
export const joinFlow = (key, min) => { const p = joinCycle(key, min); if (p) return { flow: { id: 'review_cycle' }, plan: p }; const f = flowAt(min); if (!f) return null; const r = f.roles.find(([who]) => who === key); return r ? { flow: f, plan: r[1] } : null; };
export const NOTE3 = '3 階の行動は架空の演出であり、実際の研究の審査結果や実験結果を表さない。実際の記録を映す画面（real の付いた画面）は取得できた値だけを表示する';

if (typeof process !== 'undefined' && import.meta.url === `file://${process.argv[1]}`) {
  const assert = (c, m) => { if (!c) { console.error('NG', m); process.exit(1); } };
  const { SPOTS } = await import('./spots.js'); const P = places(SPOTS);
  for (const k of Object.keys(FALLBACK)) assert(P[k].length, '3 階の場所：' + k);
  for (const [k, st] of Object.entries(PLANS)) for (const s of st) assert(P[s.replace('walk:', '')], `段の行き先 ${k}：${s}`);
  for (const s of REVIEW_CYCLE) assert(PLANS[s.plan], '連続した演出の段：' + s.n);
  assert(REVIEW_CYCLE.length === 10 && REVIEW_CYCLE[0].plan === 'compare_results' && REVIEW_CYCLE.at(-1).plan === 'chat3', '連続した演出の順（代表の原文 14）');
  { let prev = null; for (let m = CYCLE_START; m < CYCLE_START + REVIEW_CYCLE.reduce((a, s) => a + s.min, 0); m++) { const c = cycleAt(m); assert(c, '連続した演出の途切れ ' + m); assert(!prev || c.i === prev.i || c.i === prev.i + 1, '段の飛び'); prev = c; } }
  assert(joinCycle(DEV, CYCLE_START + 1) === 'compare_results' && joinCycle(REV, CYCLE_START + 40) === 'take_out', '担当ごとの段');
  { const o = mobileOffsets(6, 2); assert(o.join() === '0,0,0.9,0.9,0.9,0.9', '可動式書架の通路は 1 本'); }
  { const fs = await import('fs'); const D = JSON.parse(fs.readFileSync(new URL('./floors.json', import.meta.url), 'utf8')), path = capsulePath(D);
    assert(path && path.length >= 3, 'カプセルの経路');
    let last = capsuleAt(path, 0); for (let t = 0.1; t < 120; t += 0.1) { const p = capsuleAt(path, t); assert(Math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]) <= CAPSULE_SPEED * 0.1 + 1e-6, 'カプセルの瞬間移動'); last = p; }
    const end = path.at(-1); assert(Math.hypot(last[0] - end[0], last[2] - end[2]) < 1e-6, 'カプセルが地下の物流倉庫に着く');
    const R3 = D.buildings[0].floors.find(f => f.level === 3).rooms, rm = R3.find(r => r.id === 'control-3-review-meet');
    assert(rm && !rm.glass && rm.soundproof, '審査会議室は壁と扉の独立した部屋（全面ガラスにしない）'); }
  { const seen = new Set(); for (let s = 0; s < 64; s += 8) seen.add(reactAt('qa', 0, s)); assert(seen.has('raise_hand') && seen.has('nod'), '質疑の反応（手を挙げる・頷く）'); }
  assert(flowAt(13 * 60 + 5)?.id === 'archive' && !flowAt(8 * 60), '業務の流れの時刻');
  console.log('OK', Object.fromEntries(Object.entries(P).map(([k, v]) => [k, v.length])));
}
