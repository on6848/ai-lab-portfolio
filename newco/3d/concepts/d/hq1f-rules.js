// 本館 1 階の行動の規則（持ち主：動きの担当）。原文：design/VISION-hq1f.md。three.js を使わない。node hq1f-rules.js で自己検査
// 規則だけで動かし、AI は呼ばない。実際の研究の記録（接続の記録・実験の結果）に連動する表示はここでは作らない（架空の行動と混ぜない）。
// 行動は「段（行き先の種類）の列」で書く。段の行き先は places() が SPOTS の kind・room・id から選ぶ。部屋の担当が新しい kind
// （gate・badge・board・podium・foyer・exhibit など）を足せば、そちらが優先される。無い段は飛ばす。
//   出勤・退勤      gate → 自分の机 ／ 机 → gate → 帰る
//   来訪者          entrance → reception（受付で人事があいさつ）→ lobby_wait（待つ）→ 案内役が来て showcase → gallery を一緒に回り、指差して説明 → 帰る
//   面接候補者      reception → lobby_wait → 人事が迎えに来て interview（応接の机）→ 帰る
//   新人の案内      人事が先に立ち、board → garden → dining → 新人の机
//   掲示板          board で立ち止まって見る → 催し（学会ホール）に参加を決め、近くの友達を誘う
//   学会ホール      催しの前後に foyer で立ち話 → hall の席で発表を聞く（発表者は podium）
//   VLM 実験室      関係者（access.scope project の members）が並んで画像を比較し、隣に説明する
//   庭園            友達と garden で待ち合わせ（先に来た人は待つ）→ 立ち話 → 一緒に食堂かラウンジへ
// 研究室（部署・関係者の部屋）は娯楽の行き先にしない（life-preview.js の mayUse が access で判定する）

const hash = s => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };

const FALLBACK = {
  gate: s => s.kind === 'gate' || /gate/.test(s.id),
  entrance: s => s.kind === 'gate' || /lobby-entry|entrance/.test(s.id),
  reception: s => /reception-visitor/.test(s.id),
  lobby_wait: s => /lobby-wait/.test(s.id),
  showcase: s => s.kind === 'exhibit' || /showcase/.test(s.room || ''),
  gallery: s => /gallery/.test(s.room || ''),
  interview: s => /guest-table|lab-1-meet-table/.test(s.id),
  board: s => s.kind === 'board' || /board/.test(s.room || '') && s.kind !== 'shop',
  hall: s => /commons-1-hall|hall/.test(s.room || '') && s.kind !== 'podium' && s.kind !== 'foyer',
  podium: s => s.kind === 'podium',
  foyer: s => s.kind === 'foyer' || /commons-1-(lounge|garden)/.test(s.room || '') && s.kind === 'bench',
  garden: s => /garden/.test(s.room || '') && s.kind === 'bench',
  dining: s => /commons-1-dining/.test(s.room || '') && s.kind === 'table',
  lounge: s => /lounge/.test(s.room || '') && s.kind === 'bench',
  vlm: s => /lab-1-vlm/.test(s.room || ''),
  // 代表の第 2 版（design/VISION-hq1f2.md）で足した設備の段
  umbrella: s => /umbrella/.test(s.id),                      // 傘立て（入館の前）
  locker: s => /locker/.test(s.id),                          // ロッカー（出勤の前に荷物を置く）
  demo: s => /showcase-demo/.test(s.id),                     // デモブース（来訪者が自分で動かす）
  charge: s => s.kind === 'charge' || /rob-dock/.test(s.id), // 充電の台（車輪の研究員）
  solo: s => s.kind === 'solo',                              // 一人用の静かな休憩席
  photo: s => /board-photo/.test(s.id),                      // 集合写真の展示
  coffee_hall: s => /hall-coffee/.test(s.id),                // 学会ホールのコーヒーコーナー
  graph3d: s => /ana-graph/.test(s.id),                      // ネットワークの立体表示装置
  compare: s => /ana-compare|vlm-compare/.test(s.id),        // 結果の比較
  result: s => /vlm-result/.test(s.id),                      // 実験結果の確認端末
  facility: s => /fm-monitor|fm-tools/.test(s.id),           // 施設管理の設備
  farewell: s => /guest-farewell/.test(s.id),                // 来訪者の見送り
  desk1: s => s.kind === 'work' && /^lab-1-(ana|vlm|proto|robotlab|robots)$/.test(s.room),   // 1 階の執務の机
  webmeet: s => /webmeet/.test(s.id),                        // オンライン会議の個室ブース（代表の指示 2026-12-07）
};
export function places(SPOTS) {
  const out = {}, in1 = s => s.building === 'hq' && s.level === 1;
  for (const [k, f] of Object.entries(FALLBACK)) { const own = SPOTS.filter(s => in1(s) && s.kind === k); out[k] = own.length ? own : SPOTS.filter(s => in1(s) && f(s)); }
  return out;
}
// 学会ホールの催し：毎時 0 分から 25 分（9〜18 時）。前の 10 分と後の 10 分は foyer で立ち話
export const EVENTS = Array.from({ length: 10 }, (_, i) => ({ at: (9 + i) * 60, len: 25, name: ['成果報告会', 'LT 大会', '学会発表の練習', '研究所の集会'][i % 4] }));
export const eventAt = min => EVENTS.find(e => min >= e.at - 10 && min < e.at + e.len + 10) || null;
export const phase = (e, min) => min < e.at ? 'before' : min < e.at + e.len ? 'talk' : 'after';
// 来訪者・面接候補者・新人が来る時刻（分）。決まった並び（毎日同じ）
export const ARRIVALS = [[10 * 60 + 5, 'visitor'], [10 * 60 + 40, 'candidate'], [11 * 60 + 20, 'visitor'], [13 * 60 + 30, 'newcomer'], [14 * 60 + 10, 'visitor'], [15 * 60, 'candidate'], [16 * 60 + 20, 'visitor']];

// 段の列
export const PLANS = {
  commuteIn: ['locker', 'gate'], commuteOut: ['gate', 'home'],
  visitor: ['umbrella', 'reception', 'lobby_wait', 'tour:showcase', 'tour:demo', 'tour:gallery', 'farewell', 'home'],
  candidate: ['reception', 'lobby_wait', 'interview', 'farewell', 'home'],
  newcomer: ['reception', 'lobby_wait', 'tour:board', 'tour:photo', 'tour:garden', 'tour:dining', 'desk'],
  board: ['board', 'photo'], event: ['foyer', 'hall', 'coffee_hall', 'foyer'], meetup: ['garden', 'walk:dining'],
  rest_alone: ['solo'],                     // 一人で庭園の静かな席へ行く
  charge: ['charge'],                       // 車輪の研究員が充電の台へ戻る
  analyze: ['graph3d', 'compare'],          // 分析室で立体の図を回し、条件違いを比べる
  review: ['result', 'compare'],            // VLM の結果を確かめ、2 枚の図を比べる
  inspect: ['facility'],                    // 施設管理の点検
  webmeet: ['desk1', 'webmeet', 'desk1'],   // 机を離れてブースでオンライン会議に出て、机に戻る
};
// 掲示板を見た人が催しに参加するか、友達を誘うか（社交性で決まる）
export const joinEvent = (prof, min) => { const e = EVENTS.find(e => e.at > min && e.at - min < 60); return e && hash(prof.id + e.at) < 0.3 + prof.social * 0.5 ? e : null; };
export const invites = prof => prof.social > 0.45;
// 勤務の始めと終わり（cafe-rules の profile の start を使う）
export const commute = (prof, min) => { const m = ((min - prof.start) % 1440 + 1440) % 1440; return m < 1 ? 'in' : Math.abs(m - 9 * 60) < 1 ? 'out' : null; };

if (typeof process !== 'undefined' && import.meta.url === `file://${process.argv[1]}`) {
  const assert = (c, m) => { if (!c) { console.error('NG', m); process.exit(1); } };
  const { SPOTS } = await import('./spots.js'); const P = places(SPOTS);   // 部屋の担当の利用位置も含めて数える
  assert(P.reception.length && P.lobby_wait.length && P.showcase.length && P.garden.length, '1 階の場所がある');
  for (const k of ['umbrella', 'locker', 'demo', 'charge', 'solo', 'photo', 'coffee_hall', 'graph3d', 'compare', 'result', 'facility', 'farewell', 'desk1', 'webmeet']) assert(P[k].length, '第 2 版の場所：' + k);
  assert(eventAt(10 * 60 + 5)?.at === 600 && phase(eventAt(9 * 60 + 55), 9 * 60 + 55) === 'before' && !eventAt(8 * 60), '催しの時刻');
  assert(commute({ start: 540 }, 540) === 'in' && commute({ start: 540 }, 1080) === 'out', '出勤・退勤');
  console.log('OK', Object.fromEntries(Object.entries(P).map(([k, v]) => [k, v.length])));
}
