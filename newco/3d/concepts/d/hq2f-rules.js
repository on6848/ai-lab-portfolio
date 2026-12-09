// 本館 2 階の行動の規則（持ち主：動きの担当）。原文：design/VISION-hq2f.md。three.js を使わない。node hq2f-rules.js で自己検査
// 規則だけで動かし、AI は呼ばない。実際の研究の記録に連動する表示はここでは作らない（架空の行動と混ぜない）。
// 組織としての連続した行動（代表の指示 13）を段の列で書く。段の行き先は places() が SPOTS の id・kind・room から選ぶ。
//   新人の流れ   人事室で登録 → 入館証 → 組織図でメンター紹介 → 歓迎キット → 研究開発室の席へ案内
//   開発の流れ   チームの机で作業 → 設計相談 → ペアプログラミング → 共同作業 → 成果物を品質保証室へ届ける
//   検証の流れ   成果物を受け取る → 検証台で試す → 結果を比べる → 小型 3D 空間で動きを確かめる → 開発へ修正を依頼 → 再検証 → 所長へ報告
//   報告の流れ   所長室の入口でノック → 許可を待つ → 円卓で説明 → 資料を渡す → 退室
//   休憩の流れ   仮眠・充電室で身体に合う設備を選ぶ（カプセル・リクライニング・クッション・個室・充電ドック・浮遊ポッド・ソファ・スマートフォン）
const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };

const FALLBACK = {
  lead_desk: s => /lead|chief/.test(s.id) && s.kind === 'work',
  lead_round: s => /lead-round/.test(s.id),
  lead_model: s => /lead-model/.test(s.id),
  lead_window: s => /lead-window/.test(s.id),
  lead_knock: s => /lead-knock/.test(s.id),
  hr_badge: s => /hr-badge/.test(s.id),
  hr_org: s => /hr-org/.test(s.id),
  hr_welcome: s => /hr-welcome/.test(s.id),
  hr_desk: s => /hr-staff/.test(s.id),
  iv_wait: s => /iv-wait/.test(s.id),
  iv_round: s => /iv-round|interview/.test(s.id),
  board_meet: s => /bm-table/.test(s.id),
  bm_present: s => /bm-present/.test(s.id),
  bm_progress: s => /bm-progress/.test(s.id),
  dev_team: s => /dev-team|dev-island|dev-z/.test(s.id),
  dev_hot: s => /dev-hot/.test(s.id),
  dev_pair: s => /dev-pair/.test(s.id),
  dev_booth: s => /dev-booth|booth/.test(s.id) && /lab-2-dev/.test(s.room || ''),
  dev_consult: s => /consult/.test(s.id) && /lab-2-dev/.test(s.room || ''),
  dev_collab: s => /collab/.test(s.id) && /lab-2-dev/.test(s.room || ''),
  dev_tools: s => /dev-tools/.test(s.id),
  qa_tray: s => /qa-tray/.test(s.id),
  qa_verify: s => /qa-devices|verify/.test(s.id),
  qa_compare: s => /compare/.test(s.id) && /lab-2-qa/.test(s.room || ''),
  qa_sandbox: s => /qa-sandbox/.test(s.id),
  qa_log: s => /-log/.test(s.id) && /lab-2-qa/.test(s.room || ''),
  ops_watch: s => /watch/.test(s.id) && /control-2-ops/.test(s.room || ''),
  ops_error: s => /ops-error|ops-sched/.test(s.id),
  pod: s => /pod[A-D]$/.test(s.id) || (/commons-2-pod/.test(s.room || '') && s.kind === 'table'),
  pod_book: s => /pod[A-D]-book/.test(s.id),
  lounge_coffee: s => /lg-coffee/.test(s.id),
  lounge_window: s => /lg-window/.test(s.id),
  lounge_meet: s => /lg-meet/.test(s.id),
  nook: s => /commons-2-nook/.test(s.id),
  glassway: s => /glassway/.test(s.id),
  nap: s => /nap-/.test(s.id),
  studio: s => /ws-train|sprint/.test(s.id),
  webmeet: s => /webmeet/.test(s.id),   // オンライン会議の個室ブース（代表の指示 2026-12-07）
};
export function places(SPOTS) {
  const out = {}, in2 = s => s.building === 'hq' && s.level === 2;
  for (const [k, f] of Object.entries(FALLBACK)) out[k] = SPOTS.filter(s => in2(s) && f(s));
  return out;
}
// 休憩の設備は身体の作りで決まる。who に自分が入る場所を選び、無ければソファへ
export const NAP_FOR = { claude: 'nap-recliner', sonnet: 'nap-capsule', haiku: 'nap-cushion', codex: 'nap-quiet', copilot: 'nap-dock', cleaner: 'nap-dock', guard: 'nap-dock', antigravity: 'nap-float', dot: 'nap-sofa', grok: 'nap-phone' };
export const napSpot = (key, PH) => (PH.nap || []).find(s => s.id.includes(NAP_FOR[key] || 'nap-sofa')) || (PH.nap || [])[0] || null;
// 休憩の段：近づく → 座るか横になる → 眠る → 起きる → 伸びをする → 出る
export const NAP_STAGES = ['approach', 'settle', 'sleep', 'wake', 'stretch', 'leave'];
// 休憩の種類（rest_kind）：身体に合う休憩方法を選ぶ。NAP_FOR が身体の作りと設備の対応を持つ
export const restKind = key => NAP_FOR[key] || 'nap-sofa';
export const NAP_NOTE = '架空の休憩と充電であり、実際のトークンは戻らない';

// 段の列（代表の指示 13 の連続した行動）
export const PLANS = {
  newcomer2: ['hr_badge', 'hr_org', 'hr_welcome', 'walk:dev_team'],       // 新人の登録からメンターの紹介、配属先への案内まで
  mentor: ['dev_team', 'dev_consult'],                                     // teach：先輩による新人指導。隣に立って画面を指差し、業務を教わる
  teach: ['dev_team', 'dev_pair'],                                         // 研究開発室で先輩から業務を教わる（ペアの席で一緒に手を動かす）
  deliver_report: ['lead_knock', 'lead_desk'],                             // Haiku が報告書を所長室へ届ける（ノック → 入室 → 机に置く → 退室）
  interview2: ['iv_wait', 'iv_round'],                                     // 待機 → ノック → 入室 → 着席 → 会話 → 退室
  board_meeting: ['bm_progress', 'board_meet', 'bm_present'],              // 進捗を見る → 円卓に着く → 発表する → hand_paper（資料の受け渡し）→ 退室
  pod_talk: ['pod_book', 'pod'],                                           // 予約 → 集まる → 相談 → 解散
  develop: ['dev_team', 'dev_pair', 'dev_collab', 'dev_consult'],          // 作業 → ペア → 共同作業 → 設計相談
  deliver: ['dev_team', 'walk:qa_tray'],                                   // 成果物を品質保証室へ届ける
  verify: ['qa_tray', 'qa_verify', 'qa_compare', 'qa_sandbox', 'qa_log'],  // 受け取り → 検証 → 比較 → 3D で確認 → 記録
  request_fix: ['qa_compare', 'walk:dev_consult'],                         // 不具合を見つけて開発へ修正を依頼する
  retest: ['qa_tray', 'qa_verify', 'qa_compare'],                          // 再検証
  report_chief: ['lead_knock', 'lead_round', 'lead_desk'],                 // ノック → 許可を待つ → 円卓で説明 → 資料を渡す
  read_report: ['lead_desk', 'lead_window'],                               // 所長が日報を読み、窓の外を見て方針を考える
  policy: ['lead_model', 'lead_round'],                                    // 都市の模型を見て方針を検討し、研究員に説明する
  ops_watch: ['ops_watch', 'ops_error'],                                   // 監視 → 異常の確認
  ops_report: ['ops_error', 'walk:lead_knock', 'lead_desk'],               // 異常を所長へ報告する
  daily_log: ['dev_team', 'walk:lounge_coffee'],                           // 日報を書いてから休憩に行く
  handover: ['dev_team', 'dev_collab'],                                    // 次の担当へ引き継ぐ（画面を一緒に見る）
  chat2: ['lounge_coffee', 'lounge_meet', 'lounge_window'],                // 飲み物を買って立ち話し、窓際で話す
  rest2: ['nap'],                                                          // 身体に合う設備で休む
  stroll2: ['glassway', 'nook'],                                           // ガラス床から下を見て、壁の休憩席で立ち止まる
  training: ['studio'],                                                    // 研修を受ける
  webmeet: ['dev_team', 'webmeet', 'dev_team'],                           // 机を離れてブースでオンライン会議に出て、机に戻る
};
// 連続した業務の流れ（複数人が関わる。開始の時刻は決まった順で、毎日同じ）
export const FLOWS = [
  { id: 'newcomer', at: 13 * 60 + 30, roles: [['hr', 'newcomer2'], ['newcomer', 'newcomer2']], note: '人事が新人を登録し、配属先へ案内する' },
  { id: 'kickoff', at: 10 * 60, roles: [['claude', 'board_meeting'], ['sonnet', 'board_meeting'], ['codex', 'board_meeting']], note: '統括会議室でキックオフ' },
  { id: 'build', at: 11 * 60, roles: [['codex', 'develop'], ['antigravity', 'develop']], note: '研究開発室で共同開発' },
  { id: 'qa', at: 14 * 60, roles: [['codex', 'deliver'], ['sonnet', 'verify']], note: '成果物を品質保証室へ届け、検証する' },
  { id: 'fix', at: 15 * 60, roles: [['sonnet', 'request_fix'], ['codex', 'develop']], note: '不具合を開発へ戻し、直して再検証する' },
  { id: 'report', at: 16 * 60 + 30, roles: [['sonnet', 'report_chief'], ['haiku', 'deliver_report'], ['claude', 'read_report']], note: '所長室で結果を報告し、Haiku が報告書を届ける' },
  { id: 'teach', at: 14 * 60 + 20, roles: [['codex', 'mentor'], ['newcomer', 'teach']], note: '研究開発室で先輩が新人に業務を教える' },
  { id: 'wrap', at: 17 * 60 + 30, roles: [['codex', 'daily_log'], ['antigravity', 'handover']], note: '日報を書き、引き継いでから休憩する' },
];
export const flowAt = min => FLOWS.find(f => min >= f.at && min < f.at + 40) || null;
export const joinFlow = (key, min) => { const f = flowAt(min); if (!f) return null; const r = f.roles.find(([who]) => who === key); return r ? { flow: f, plan: r[1] } : null; };
export const invites2 = prof => prof.social > 0.4 && hash(prof.id + 'hq2') < 0.6;

if (typeof process !== 'undefined' && import.meta.url === `file://${process.argv[1]}`) {
  const assert = (c, m) => { if (!c) { console.error('NG', m); process.exit(1); } };
  const { SPOTS } = await import('./spots.js'); const P = places(SPOTS);
  for (const k of Object.keys(FALLBACK)) assert(P[k].length, '2 階の場所：' + k);
  assert(napSpot('sonnet', P)?.id.includes('capsule'), 'Sonnet は仮眠カプセル');
  assert(napSpot('copilot', P)?.id.includes('dock'), 'Copilot は充電ドック');
  assert(flowAt(10 * 60 + 5)?.id === 'kickoff' && !flowAt(9 * 60), '業務の流れの時刻');
  console.log('OK', Object.fromEntries(Object.entries(P).map(([k, v]) => [k, v.length])));
}
