// 本館 1 階の研究室（labs の担当）：家具・設備の配置と SPOTS。three.js を使わない純粋なデータ（node の検査からも読む）
// 座標は floors.json と同じ世界座標。本館の円の中心 C0 = (10, -4)、1 階の床 Y = 1.6（floors.json の hq level 1 の y。build で照合する）
// 部屋は円環の扇形：半径 r と角 a で置く。P(r, a) → [x, z]。TY(a)：箱の幅 w を接線方向、奥行き d を半径方向に向ける回転
import { hqR, hqW } from '../hq-radius.js';
export const C0 = [10, -4], Y = 1.6;
// A 案（2026-12-08、design/CONCEPT-depth-corridor.md）：この台本の r は全て「設計の半径」（改修前の寸法。研究ゾーンの部屋 r47.2〜60、管制ゾーンの部屋 r63.2〜70.5）。
// RW が hq-radius.js の hqR で世界の半径（研究 r50〜66、管制 r71.5〜83.5）へ変える。hqR は帯の中ほどを伸ばす（研究 1.33 倍、管制 3.24 倍）ため、
// 机と椅子・家具と利用位置のように実寸の距離で意味を持つ組は r を [基準の r, 差 m] と書く。基準を hqR で移した後に、差を実寸で足す
export const RW = (r, a) => Array.isArray(r) ? hqR(r[0], a) + r[1] : hqR(r, a);
export const P = (r, a) => { const R = RW(r, a); return [C0[0] + R * Math.cos(a), C0[1] + R * Math.sin(a)]; };
const T = (m, r) => m / RW(r);                    // 接線の向きの長さ m（実寸）を、半径 r の位置の角の差にする
const K = r => RW(r) / r;                         // 接線の向きの長さの倍率（角を保つため、半径の比で伸びる）
const SPAN = (r0, r1) => [r0, hqW(r0, r1) / 2];   // 設計の半径 r0〜r1 にわたる壁・板の中心。長さは hqW(r0, r1)
export const TY = a => -a - Math.PI / 2;
const SIDE = a => -a;   // 低い角の側の壁に沿う（w を半径方向）。面は角の増える向き（部屋の内側）を向く
const face = ([x, z], [tx, tz]) => Math.atan2(tx - x, tz - z);   // 体の正面の向き（+z が 0）

// 自分が作る部屋。plan-di.js はこの部屋の floors.json の items・seats を描かない（間取りの担当に依頼）
export const ROOMS = ['control-1-aicenter', 'lab-1-vlm', 'lab-1-ana', 'lab-1-proto', 'lab-1-robotlab'];   // 見学の溜まり lab-1-proto-view・lab-1-robotlab-view は floors.json の corridors（家具なし）

// ---- 家具・設備。t：描き方の種類。solid：研究員が入れない（検査の当たり）。seat：座る家具（座る人は当たらない）
// canvas：画面の中身の名前（1f-labs.js が描く）。real：実記録に連動する画面、fx：演出の画面・設備
export const ITEMS = [];
function put(room, t, r, a, w, d, h, o = {}) {
  const [x, z] = P(r, a);
  const it = { room, t, x: +x.toFixed(3), z: +z.toFixed(3), w, d, h, ry: o.ry ?? TY(a), y0: o.y0 || 0, solid: o.solid ?? true, ...o };
  ITEMS.push(it); return it;
}
const SPOTS_ = [];
// 利用位置：seats の各点に接近位置 approach を付ける。stages は行動の段階（動きの担当が台本にする）
function spot(id, kind, room, seats, o = {}) {
  SPOTS_.push({ id, kind, zone: 'hq-1-labs', room, seats: seats.map(s => ({ x: +s.p[0].toFixed(3), y: Y, z: +s.p[1].toFixed(3), rot: +s.rot.toFixed(3), pose: s.pose, approach: s.ap.map(v => +v.toFixed(3)), ...(s.role ? { role: s.role } : {}) })),
    gaze: o.gaze || null, talk: o.talk ?? null, hold: o.hold ?? null, source: o.source ?? null, stages: o.stages || [], who: o.who || null, access: o.access || 'room', note: o.note || '' });
}
// 座る・立つ位置を (r, a) で作る。to：顔を向ける点 [x,z]、ap：接近位置の (r, a)
const S = (r, a, to, pose, ap, role) => { const p = P(r, a); return { p, rot: face(p, to), pose, ap: P(...ap), role }; };
const G = (r, a, h) => { const [x, z] = P(r, a); return [+x.toFixed(3), Y + h, +z.toFixed(3)]; };
const XZ = (r, a) => P(r, a);

// ============ 1. AI 接続センター control-1-aicenter（設計 r 63.2〜70.5 ＝ 世界 r71.5〜83.5、角 -2.52〜-2.10。扉は r63.2・角 -2.31）
// 帯（世界の半径）：r71.5〜73.3 通行帯／r73.3〜75.5 端末・待機／r75.5〜79.3 中継ラック・接続の流れの立体表示・見学／r79.9 見学の手すり／r80.5〜83.3 カプセル。カプセルの列は奥の壁（r70.5）からの実寸で置く。中央の角 -2.31 は扉 → 接続ゲート → データ伝送の柱
{
  const R = 'control-1-aicenter';
  for (const [k, id] of ['groq', 'openrouter', 'codex', 'antigravity', 'grok', 'copilot'].entries()) {
    const a = [-2.47, -2.42, -2.37, -2.25, -2.20, -2.15][k];
    put(R, 'capsule', [70.5, -1.7], a, 1.7, 1.7, 2.7, { id: 'aic-cap-' + id, who: id, real: 'calls' });
    put(R, 'plate', [70.5, -2.95], a, 0.9, 0.12, 0.9, { id: 'aic-plate-' + id, canvas: 'cap:' + id, real: 'calls', solid: true });   // 接続先の名札と最後の呼び出しの時刻
  }
  put(R, 'line', 69.9, -2.31, 0.001, 0.001, 0, { id: 'aic-lines', solid: false, a0: -2.47, a1: -2.15, r: 69.9 });    // 床のデータ伝送の線（カプセル→中央の柱）
  put(R, 'core', [70.5, -2.9], -2.31, 1.4, 1.4, 3.1, { id: 'aic-core', fx: true });                                            // データ伝送の柱（回る輪は演出）
  put(R, 'gate', 64.6, -2.31, 2.6, 0.5, 2.7, { id: 'aic-gate', solid: false, posts: 2 });                              // 接続ゲート（通り抜ける門。柱だけ当たる）
  for (const s of [-1, 1]) put(R, 'post', 64.6, -2.31 + s * T(1.4, 64.6), 0.3, 0.5, 2.7, { id: 'aic-gate-post' + s });
  put(R, 'screen', 70.25, -2.31, 4.6, 0.12, 1.5, { y0: 1.9, id: 'aic-status', canvas: 'aic-status', real: 'calls' }); // 奥の壁：接続の記録の一覧
  for (const [n, a] of [['w', -2.365], ['e', -2.255]]) {                                                               // 管制端末（曲面の机＋画面 2 枚）
    put(R, 'desk', 66.0, a, 2.2, 0.75, 0.72, { id: 'aic-console-' + n, c: '#f4f6f8' });
    for (const s of [-1, 1]) put(R, 'monitor', 66.25, a + s * T(0.5, 66), 0.8, 0.06, 0.5, { y0: 0.72, solid: false, canvas: 'aic-mon', fx: true });
    put(R, 'chair', 65.3, a, 0.5, 0.5, 0.45, { seat: true, solid: false });
  }
  put(R, 'sofa', 66.6, -2.476, 3.6, 0.85, 0.42, { id: 'aic-wait-sofa', seat: true, solid: false, c: '#e7ecf2' });       // 外部研究員の待機（曲面のソファ）
  put(R, 'round', 65.6, -2.476, 0.6, 0.6, 0.45, { id: 'aic-wait-table' });
  put(R, 'plant', 66.2, -2.507, 0.6, 0.6, 1.1);
  put(R, 'rail', [70.5, -3.55], -2.19, 3.2, 0.08, 1.0, { id: 'aic-view-rail', c: '#cfe6f2', glass: true });            // 見学の手すり（ガラス）。名札の 0.6 m 手前
  // A 案で広がった帯（世界 r75.5〜79.3）：接続の中継ラック（両側の壁沿い 3 台ずつ）と、接続の流れの立体表示（中央の軸の上、ゲートと柱の間）
  for (const k of [0, 1, 2]) {
    put(R, 'rack', [67.2, 2.2 + k * 1.1], -2.52 + T(0.5, [67.2, 3.3]), 1.0, 0.7, 1.9, { ry: SIDE(-2.52), id: 'aic-relay-w' + (k + 1), c: '#5f6b7a', fx: true, note: '接続の中継ラック' });
    put(R, 'rack', [67.2, 2.2 + k * 1.1], -2.10 - T(0.5, [67.2, 3.3]), 1.0, 0.7, 1.9, { ry: SIDE(-2.10) + Math.PI, id: 'aic-relay-e' + (k + 1), c: '#6b7682', fx: true, note: '接続の中継ラック' });
  }
  put(R, 'bench', [67.2, 0.9], -2.19, 2.4, 0.5, 0.45, { id: 'aic-view-bench', seat: true, solid: false, note: '見学の来訪者の腰掛け（手すりの 3.5 m 手前）' });
  for (const a of [-2.50, -2.12]) put(R, 'plant', [70.5, -0.7], a, 0.6, 0.6, 1.3);   // 奥の両隅の植栽
  put(R, 'holo', [67.2, 2.0], -2.31, 1.6, 1.2, 1.3, { id: 'aic-holo', fx: true, c: '#a8cfe0', note: '接続の流れの立体表示（演出）' });
  spot('aic-holo', 'view', R, [-1, 1].map(s => S([67.2, 2.0], -2.31 + s * T(1.6, [67.2, 2.0]), XZ([67.2, 2.0], -2.31), 'stand', [[67.2, 0.8], -2.31 + s * T(1.6, [67.2, 2.0])])),
    { gaze: G([67.2, 2.0], -2.31, 1.2), talk: 1.6, stages: ['walk_in', 'look_flow', 'point', 'discuss'], note: '接続の流れの立体表示を 2 人で見る（演出）' });
  spot('aic-console-w', 'console', R, [S(65.3, -2.365, XZ([70.5, -1.7], -2.37), 'sit', [64.5, -2.365])], { gaze: G(66.25, -2.365, 1.0), stages: ['sit_down', 'watch_link', 'type', 'look_capsule'], note: '管制端末。接続の状態を見る' });
  spot('aic-console-e', 'console', R, [S(65.3, -2.255, XZ([70.5, -1.7], -2.25), 'sit', [64.5, -2.255])], { gaze: G(66.25, -2.255, 1.0), stages: ['sit_down', 'watch_link', 'type', 'look_capsule'] });
  spot('aic-wait', 'wait', R, [-1, 0, 1].map(k => -2.476 + k * T(1.6, 66.6)).map(a => S(66.6, a, XZ([70.5, -1.7], -2.44), 'sit', [65.0, a])), { gaze: G([70.5, -1.7], -2.44, 1.2), talk: 1.6, who: ['groq', 'openrouter', 'subagent'], stages: ['arrive_gate', 'wait_sofa', 'called', 'enter_capsule'], note: '外部研究員（Groq・OpenRouter の担当）の待機。呼ばれたらカプセルへ' });
  spot('aic-view', 'view', R, [S([70.5, -4.2], -2.205, XZ([70.5, -1.7], -2.2), 'stand', [[70.5, -5.5], -2.205]), S([70.5, -4.2], -2.178, XZ([70.5, -1.7], -2.18), 'stand', [[70.5, -5.5], -2.178]), S([70.5, -4.8], -2.232, XZ([70.5, -4.2], -2.19), 'stand', [[70.5, -5.7], -2.232], 'guide')],
    { gaze: G([70.5, -1.7], -2.2, 1.3), talk: 1.2, access: 'visitor', stages: ['guide_point', 'visitor_look', 'read_plate'], note: '来訪者が手すりの手前でカプセルを見る。研究員が指して説明する' });
}

// ============ 2. VLM 読み取り実験室 lab-1-vlm（設計 r 47.2〜60 ＝ 世界 r50〜66、角 -2.11〜-1.99。扉は r47.2・角 -2.05）
// 低い角の壁（-2.11、視点から奥）に資料棚・条件の掲示板・進捗の表示、奥の壁 r60 に大型の画像の画面
{
  const R = 'lab-1-vlm', W = -2.11;
  put(R, 'wall', SPAN(47.3, 59.9), W + 0.08 / 53.6, hqW(47.3, 59.9), 0.12, 3.2, { ry: SIDE(W), c: '#f7f7f5' });               // 掲示用の壁（低い角の側）
  put(R, 'wall', 59.95, -2.05, 7.0 * K(60), 0.12, 3.2, { c: '#f7f7f5' });                                          // 奥の壁
  put(R, 'shelf', 48.5, W + 0.3 / 48.5, 1.8, 0.45, 1.8, { ry: SIDE(W), id: 'vlm-shelf' });               // 資料棚（論文・印刷した図）
  put(R, 'screen', 50.9, W + 0.12 / 50.9, 2.0, 0.06, 1.2, { ry: SIDE(W), y0: 0.8, id: 'vlm-cond', canvas: 'vlm-cond', real: 'vlm', c: '#fbfbfb' });   // 実験条件の掲示板
  put(R, 'screen', 56.3, W + 0.12 / 56.3, 2.4, 0.06, 1.3, { ry: SIDE(W), y0: 0.9, id: 'vlm-prog', canvas: 'vlm-prog', real: 'tasks' });              // 実験進捗の表示
  put(R, 'screen', 59.85, -2.05, 5.4, 0.1, 2.5, { y0: 0.55, id: 'vlm-big', canvas: 'vlm-big', real: 'figs' });                                       // 大型の画像の画面
  for (const [n, a] of [['1', -2.088], ['2', -2.012]]) {                                                      // 評価ブース（評価対象の VLM が座る）
    put(R, 'booth', 53.7, a, 1.6, 1.8, 1.5, { id: 'vlm-booth-' + n, c: '#d9c2a0', solid: false });   // 囲いの中は座る場所。当たりは机で取る
    put(R, 'desk', [53.7, 0.5], a, 1.2, 0.6, 0.72, { solid: true });
    put(R, 'monitor', [53.7, 0.7], a, 0.7, 0.05, 0.45, { y0: 0.72, solid: false, canvas: 'vlm-booth', real: 'figs' });
    put(R, 'chair', [53.7, -0.25], a, 0.5, 0.5, 0.45, { seat: true, solid: false });
  }
  put(R, 'stand2', 56.3, -2.05, 2.0, 0.4, 1.0, { id: 'vlm-compare' });                                         // 比較用モニター 2 枚の台
  for (const s of [-1, 1]) put(R, 'monitor', [56.3, -0.15], -2.05 + s * T(0.5, 56.3), 0.9, 0.06, 0.6, { y0: 1.0, solid: false, canvas: s < 0 ? 'vlm-cmp-a' : 'vlm-cmp-b', real: 'figs' });
  // 実験結果確認用端末（代表の項目 4）：評価の当たり外れと所要時間を研究員が確かめる席
  put(R, 'desk', 51.4, -2.007, 1.6, 0.7, 0.72, { id: 'vlm-result' });
  for (const s of [-1, 1]) put(R, 'monitor', 51.4, -2.007 + s * T(0.4, 51.4), 0.62, 0.05, 0.44, { y0: 0.72, solid: false, canvas: 'vlm-result', real: 'vlm' });
  put(R, 'chair', [51.4, -0.75], -2.007, 0.5, 0.5, 0.45, { seat: true, solid: false });
  // A 案で広がった奥（世界 r62〜64.5、高い角の壁沿い）：評価用の推論サーバーのラック 2 台
  for (const k of [0, 1]) put(R, 'rack', [56.3, 1.2 + k * 1.1], -1.99 - T(0.5, [56.3, 1.7]), 1.0, 0.7, 1.9, { ry: SIDE(-1.99) + Math.PI, id: 'vlm-gpu-' + (k + 1), c: k ? '#6b7682' : '#5f6b7a', fx: true, note: '評価用の推論サーバーのラック' });
  spot('vlm-result', 'work', R, [S([51.4, -0.75], -2.007, XZ(51.4, -2.007), 'sit', [[51.4, -1.5], -2.007])], { gaze: G(51.4, -2.007, 0.95), stages: ['sit_down', 'open_result', 'check_score', 'mark'], note: '評価の結果を確かめ、記録に印を付ける' });
  spot('vlm-eval-1', 'eval', R, [S([53.7, -0.25], -2.088, XZ([53.7, 0.7], -2.088), 'sit', [[53.7, -1.4], -2.088])], { gaze: G([53.7, 0.7], -2.088, 1.0), who: ['groq', 'openrouter'], stages: ['sit_down', 'read_figure', 'answer'], note: '評価対象の VLM の席（研究員の席として数えない）' });
  spot('vlm-eval-2', 'eval', R, [S([53.7, -0.25], -2.012, XZ([53.7, 0.7], -2.012), 'sit', [[53.7, -1.4], -2.012])], { gaze: G([53.7, 0.7], -2.012, 1.0), who: ['groq', 'openrouter'], stages: ['sit_down', 'read_figure', 'answer'] });
  spot('vlm-compare', 'compare', R, [S([56.3, -1.1], -2.061, XZ([56.3, -0.1], -2.059), 'stand', [[56.3, -1.4], -2.07]), S([56.3, -1.1], -2.039, XZ([56.3, -0.1], -2.041), 'stand', [[56.3, -1.4], -2.03])], { gaze: G([56.3, -0.15], -2.05, 1.3), talk: 1.2, stages: ['look_a', 'look_b', 'point', 'discuss'], note: '2 枚の図（条件違い）を並べて比べる' });
  spot('vlm-docs', 'reference', R, [S(48.5, -2.089, XZ(48.5, -2.11), 'stand', [48.5, -2.07])], { gaze: G(48.5, -2.11, 1.2), hold: 'book', source: 'vlm-shelf', stages: ['walk_shelf', 'pick_book', 'read', 'return_book'], note: '資料棚で論文・前の実験の記録を確かめる' });
  spot('vlm-board', 'board', R, [S(50.9, -2.093, XZ(50.9, -2.11), 'stand', [50.9, -2.07])], { gaze: G(50.9, -2.11, 1.4), stages: ['read_conditions', 'nod'] });
  spot('vlm-progress', 'board', R, [S(56.3, -2.094, XZ(56.3, -2.11), 'stand', [56.3, -2.075])], { gaze: G(56.3, -2.11, 1.5), stages: ['read_progress'] });
  spot('vlm-explain', 'explain', R, [S([60, -1.7], -2.085, XZ([60, -2.5], -2.05), 'stand', [[60, -2.4], -2.085], 'explainer'), S([60, -2.6], -2.058, XZ(59.85, -2.06), 'stand', [[60, -3.1], -2.06]), S([60, -2.6], -2.034, XZ(59.85, -2.04), 'stand', [[60, -3.1], -2.03])],
    { gaze: G(59.85, -2.05, 1.8), talk: 1.2, stages: ['point_screen', 'explain', 'listen', 'question'], note: '大型の画面の図を指して他の研究員に説明する' });
}

// ============ 3. データ分析・可視化室 lab-1-ana（設計 r 47.2〜60 ＝ 世界 r50〜66、角 -1.22〜-1.04。扉は r47.2・角 -1.13）
{
  const R = 'lab-1-ana', W = -1.22;
  put(R, 'wall', SPAN(47.3, 59.9), W + 0.08 / 53.6, hqW(47.3, 59.9), 0.12, 3.2, { ry: SIDE(W), c: '#f7f7f5' });
  put(R, 'wall', 59.9, -1.13, 9.8 * K(60), 0.12, 3.4, { c: '#f7f7f5' });
  // 視点（南東の斜め上）から正面に見えるのは低い角の側の壁。大きい可視化はこの壁に置き、奥の壁 r60（視点から斜め）には小さい方を置く
  put(R, 'screen', 54.8, W + 0.12 / 54.8, 7.4, 0.1, 2.6, { ry: SIDE(W), y0: 0.5, id: 'ana-wall', canvas: 'ana-wall', real: 'tasks' });   // 壁面の可視化：作業の群ごとの進み具合
  put(R, 'screen', 59.85, -1.13, 4.6, 0.08, 2.0, { y0: 0.7, id: 'ana-side', canvas: 'ana-side', real: 'tasks' });                         // 壁面：担当ごとの完了・残り
  put(R, 'screen', 49.1, W + 0.12 / 49.1, 2.2, 0.06, 1.2, { ry: SIDE(W), y0: 0.8, id: 'ana-wb', canvas: 'ana-wb', fx: true, c: '#ffffff' }); // ホワイトボード
  put(R, 'itable', 56.0, -1.13, 3.2, 1.4, 0.9, { id: 'ana-itable', canvas: 'ana-table', fx: true });                         // 大型インタラクティブテーブル（天板が画面）
  put(R, 'round', 52.2, -1.178, 1.8, 1.8, 0.72, { id: 'ana-round', c: '#e9dcc6' });                                            // 円形の共同作業デスク
  const rs = [0, 1, 2, 3].map(k => { const t = k * Math.PI / 2 + Math.PI / 4, [cx, cz] = P(52.2, -1.178); return [cx + Math.cos(t) * 1.3, cz + Math.sin(t) * 1.3]; });
  for (const [x, z] of rs) ITEMS.push({ room: R, t: 'chair', x, z, w: 0.5, d: 0.5, h: 0.45, ry: 0, y0: 0, seat: true, solid: false });
  for (const [k, r] of [49.6, 51.6, 53.6, 55.6].entries()) {                                                                        // 個別の分析端末（画面 2 枚）
    put(R, 'desk', r, -1.078, 1.4, 0.7, 0.72, { ry: SIDE(-1.078), id: 'ana-term-' + (k + 1) });
    for (const s of [-1, 1]) put(R, 'monitor', [r, s * 0.33], -1.078 - T(0.3, r), 0.6, 0.05, 0.4, { ry: SIDE(-1.084), y0: 0.72, solid: false, canvas: 'ana-mon', fx: true });
    put(R, 'chair', r, -1.078 + T(0.72, r), 0.5, 0.5, 0.45, { seat: true, solid: false });
  }
  put(R, 'plant', 48.2, -1.055, 0.6, 0.6, 1.2);
  const [tx, tz] = P(56.0, -1.13);
  // ネットワークの立体表示装置（代表の項目 5）：台の上に球（点）と線（つながり）を浮かべ、手で回す
  put(R, 'graph3d', 57.6, -1.192, 1.6, 1.6, 1.9, { id: 'ana-graph3d', fx: true });
  // 実験結果の比較パネル（代表の項目 5）：条件 A と条件 B を並べて出す 2 枚
  for (const [k, a] of [[0, -1.0757], [1, -1.0543]]) put(R, 'screen', 59.85, a, 1.25, 0.08, 1.1, { y0: 1.0, id: 'ana-panel-' + k, canvas: k ? 'ana-cmp-b' : 'ana-cmp-a', real: 'tasks' });
  spot('ana-graph', 'view', R, [S([57.6, -1.1], -1.192, XZ(57.6, -1.192), 'stand', [[57.6, -1.7], -1.192]), S([57.6, 1.1], -1.192, XZ(57.6, -1.192), 'stand', [[57.6, 1.6], -1.192], 'explainer')],
    { gaze: G(57.6, -1.192, 1.3), talk: 2.2, stages: ['walk_in', 'rotate_graph', 'point', 'explain'], note: '立体のつながりの図を回しながら説明する' });
  spot('ana-compare', 'compare', R, [S([60, -1.25], -1.076, XZ(59.85, -1.076), 'stand', [[60, -2.0], -1.076]), S([60, -1.25], -1.054, XZ(59.85, -1.054), 'stand', [[60, -2.0], -1.054])],
    { gaze: G(59.85, -1.065, 1.6), talk: 1.3, stages: ['look_a', 'look_b', 'compare', 'hand_paper'], note: '条件違いの結果を 2 枚で比べ、紙の資料を渡す' });
  spot('ana-table', 'table_interactive', R, [S([56.0, -1.05], -1.142, [tx, tz], 'stand', [[56.0, -1.7], -1.142]), S([56.0, -1.05], -1.118, [tx, tz], 'stand', [[56.0, -1.7], -1.118]), S([56.0, 1.05], -1.142, [tx, tz], 'stand', [[56.0, 1.6], -1.142]), S([56.0, 1.05], -1.118, [tx, tz], 'stand', [[56.0, 1.6], -1.118])],
    { gaze: [tx, Y + 0.9, tz], talk: 1.4, stages: ['gather', 'swipe_table', 'point', 'discuss'], note: 'テーブルの天板の図を指で動かしながら 4 人で議論する' });
  spot('ana-round', 'round', R, rs.map(([x, z]) => { const [cx, cz] = P(52.2, -1.178), ux = (x - cx) / 1.3, uz = (z - cz) / 1.3; return { p: [x, z], rot: face([x, z], [cx, cz]), pose: 'sit', ap: [cx + ux * 1.75, cz + uz * 1.75] }; }),
    { gaze: G(52.2, -1.178, 0.72), talk: 1.4, stages: ['sit_down', 'open_laptop', 'discuss'], note: '円形の机で図の案を出し合う' });
  for (const [k, r] of [49.6, 51.6, 53.6, 55.6].entries()) spot('ana-term-' + (k + 1), 'work', R, [S(r, -1.078 + T(0.72, r), XZ(r, -1.09), 'sit', [r, -1.078 + T(1.34, r)])], { gaze: G(r, -1.084, 0.95), stages: ['sit_down', 'analyze', 'look_wall'] });
  spot('ana-whiteboard', 'whiteboard', R, [S(48.5, -1.200, XZ(48.5, -1.22), 'stand', [48.5, -1.18], 'writer'), S(49.75, -1.196, XZ(49.1, -1.22), 'stand', [49.75, -1.175])], { gaze: G(49.1, -1.22, 1.4), talk: 1.2, hold: null, stages: ['write', 'point', 'discuss'] });
  spot('ana-wall', 'view', R, [S([60, -1.25], -1.150, XZ(59.85, -1.15), 'stand', [[60, -2.0], -1.15]), S([60, -1.25], -1.110, XZ(59.85, -1.11), 'stand', [[60, -2.0], -1.11])], { gaze: G(59.85, -1.13, 1.7), talk: null, stages: ['look_wall', 'compare', 'note'] });
}

// ============ 4. 試作工房 lab-1-proto（設計 r 47.2〜60 ＝ 世界 r50〜66、角 -0.92〜-0.82。扉は r47.2・角 -0.87）。設備は演出
// 扉側の設計 r47.2〜50.4（世界 r50〜53.76）は間取りの担当が分けた見学の溜まり lab-1-proto-view（access visitor、lab-1-corr-e に開く）。境に設計 r50.4 のガラス
{
  const R = 'lab-1-proto', W = -0.92;
  put(R, 'glass', 50.4, -0.87, 5.0 * K(50.4), 0.06, 2.4, { id: 'proto-glass', door: 1.2 });   // 見学のガラス（中央に研究員用のガラス扉 1.2 m）
  put(R, 'sign', [50.4, -0.05], -0.905, 0.7, 0.03, 0.35, { y0: 1.3, canvas: 'fx-sign', fx: true, solid: false });
  put(R, 'wall', SPAN(49.8, 60), W + 0.08 / 54.9, hqW(49.8, 60), 0.12, 3.0, { ry: SIDE(W), c: '#f7f7f5' });
  put(R, 'toolwall', 53.0, W + 0.1 / 53.0, 3.0, 0.15, 2.0, { ry: SIDE(W), y0: 0.4, id: 'proto-toolwall' });            // 工具棚（壁の有孔ボードと工具）
  put(R, 'counter', 53.0, W + 0.35 / 53.0, 3.0, 0.5, 0.9, { ry: SIDE(W), solid: true });
  put(R, 'bench', 54.0, -0.862, 1.1, 2.4, 0.9, { id: 'proto-bench', c: '#c9a46a' });                                     // 工作台（木、高さ 0.9 m）
  put(R, 'proto', [54.0, 0.4], -0.862, 0.5, 0.4, 0.3, { y0: 0.9, solid: false });                                              // 試作品（小型ロボットの骨組み）
  put(R, 'proto', [54.0, -0.6], -0.862, 0.3, 0.3, 0.2, { y0: 0.9, solid: false, k: 1 });
  for (const s of [-1, 1]) put(R, 'chair', [54.0, s * 0.6], -0.862 + T(0.85, 54), 0.45, 0.45, 0.62, { seat: true, solid: false, c: '#7a8794' });
  for (const [k, a] of [-0.902, -0.874, -0.846].entries()) put(R, 'printer', 59.3, a, 0.8, 0.8, 1.5, { id: 'proto-printer-' + (k + 1), fx: true });   // 3D プリンター 3 台
  put(R, 'wall', 59.95, -0.87, 6.2 * K(60), 0.12, 3.0, { c: '#f7f7f5' });
  put(R, 'shelf', 56.6, -0.826, 0.45, 2.0, 1.2, { id: 'proto-shelf', c: '#d8c29a', ry: TY(-0.826) });                   // 試作品の棚（低い。手前の壁）
  // A 案で広がった奥（世界 r61〜63、低い角の壁沿い）：仕上げと検査の台（測定器と試作品を載せる）
  put(R, 'table', 56.6, W + T(0.75, 56.6), 1.8, 0.8, 0.9, { ry: SIDE(W), id: 'proto-inspect', c: '#e9dcc6', fx: true, note: '仕上げと検査の台' });
  put(R, 'instrument', [56.6, 0.45], W + T(0.7, 56.6), 0.5, 0.4, 0.4, { ry: SIDE(W), y0: 0.9, solid: false, fx: true });
  put(R, 'proto', [56.6, -0.4], W + T(0.8, 56.6), 0.3, 0.3, 0.2, { y0: 0.9, solid: false, k: 1 });
  spot('proto-inspect', 'inspect', R, [S(56.6, W + T(1.6, 56.6), XZ(56.6, W), 'stand', [56.6, W + T(2.4, 56.6)])], { gaze: G(56.6, W + T(0.75, 56.6), 1.0), hold: 'tool', source: 'proto-toolwall', stages: ['walk_table', 'measure', 'note'], note: '刷り上がった部品を測り、仕上げる（演出）' });
  spot('proto-bench', 'workbench', R, [-1, 1].map(s => S([54.0, s * 0.6], -0.862 + T(0.85, 54), XZ([54.0, s * 0.6], -0.862), 'sit', [[54.0, s * 0.6], -0.862 + T(1.6, 54)])),
    { gaze: G(54.0, -0.862, 1.0), talk: 1.2, stages: ['sit_down', 'assemble', 'measure', 'show_partner'], note: '工作台で試作品を組み立てる（演出）' });
  spot('proto-tools', 'tools', R, [S(53.0, -0.902, XZ(53.0, -0.92), 'stand', [53.0, -0.885])], { gaze: G(53.0, -0.92, 1.3), hold: 'tool', source: 'proto-toolwall', stages: ['walk_toolwall', 'pick_tool', 'walk_bench'] });
  spot('proto-print', 'printer', R, [S([59.3, -1.05], -0.874, XZ(59.3, -0.874), 'stand', [[59.3, -1.7], -0.874])], { gaze: G(59.3, -0.874, 1.2), stages: ['check_print', 'take_part', 'walk_bench'] });
  spot('proto-view', 'view', R + '-view', [S([50.4, -0.7], -0.893, XZ(54.0, -0.87), 'stand', [48.4, -0.893]), S([50.4, -0.7], -0.851, XZ(54.0, -0.87), 'stand', [48.4, -0.851])], { gaze: G(54.0, -0.862, 1.0), talk: 1.2, access: 'visitor', stages: ['stop_glass', 'watch', 'leave'], note: '見学の溜まり。来訪者はガラスの外から見る' });
}

// ============ 5. ロボット実験室 lab-1-robotlab（設計 r 47.2〜60 ＝ 世界 r50〜66、角 -0.69〜-0.55。扉は r47.2・角 -0.62）。設備は演出
{
  const R = 'lab-1-robotlab', W = -0.69;
  put(R, 'glass', 50.4, -0.62, 7.0 * K(50.4), 0.06, 2.4, { id: 'rob-glass', door: 1.2 });
  put(R, 'sign', [50.4, -0.05], -0.66, 0.7, 0.03, 0.35, { y0: 1.3, canvas: 'fx-sign', fx: true, solid: false });
  put(R, 'wall', SPAN(50, 60), W + 0.08 / 55, hqW(50, 60), 0.12, 3.0, { ry: SIDE(W), c: '#f7f7f5' });
  put(R, 'track', 53.6, -0.642, 3.4, 6.4, 0.02, { id: 'rob-track', solid: false, fx: true });                        // 小型ロボットの試験走行コース（床の線）
  for (const k of [0, 1]) put(R, 'minibot', 53.6, -0.642, 0.4, 0.4, 0.3, { solid: false, fx: true, phase: k * 0.5 }); // コースを走る小型ロボット（演出）
  for (const [n, a] of [['1', -0.665], ['2', -0.625]]) {                                                               // ロボットアーム 2 台（柵で囲む作業区画）
    put(R, 'arm', 57.9, a, 0.8, 0.8, 1.9, { id: 'rob-arm-' + n, fx: true });
    put(R, 'fence', 57.9, a, 1.9, 1.9, 1.0, { solid: true });
  }
  put(R, 'desk', 52.6, -0.589, 1.6, 0.7, 0.72, { ry: SIDE(-0.589), id: 'rob-console' });                                // 制御端末
  for (const s of [-1, 1]) put(R, 'monitor', [52.6, s * 0.4], -0.589 - T(0.16, 52.6), 0.6, 0.05, 0.42, { ry: SIDE(-0.592), y0: 0.72, solid: false, canvas: 'rob-mon', fx: true });
  put(R, 'chair', 52.6, -0.589 + T(0.79, 52.6), 0.5, 0.5, 0.45, { seat: true, solid: false });
  put(R, 'lift', 57.6, -0.574, 1.0, 1.4, 0.7, { id: 'rob-maint', fx: true });                                           // 整備台（リフトの上のロボット）
  put(R, 'cart', [57.6, -1.3], -0.566, 0.5, 0.7, 0.9);
  // 機械型キャラクター（Copilot・清掃ロボ・警備ロボ）の充電設備（代表の項目 6）
  for (const [k, a] of [[1, -0.60], [2, -0.573]]) {
    put(R, 'plate', 51.5, a, 0.9, 0.9, 0.06, { id: 'rob-dock-' + k, solid: false, fx: true, c: '#cfd8df' });
    put(R, 'post', [51.5, 0.8], a, 0.22, 0.22, 1.05, { solid: true, fx: true });
  }
  put(R, 'shelf', [60, -0.3], -0.60, 2.4, 0.45, 1.8, { id: 'rob-parts', fx: true, note: '交換部品の棚（A 案で広がった奥の壁）' });
  spot('rob-dock', 'charge', R, [S(51.5, -0.60, XZ([51.5, 0.8], -0.60), 'stand', [[51.5, -0.6], -0.60]), S(51.5, -0.573, XZ([51.5, 0.8], -0.573), 'stand', [[51.5, -0.6], -0.573])],
    { gaze: G([51.5, 0.8], -0.60, 0.8), talk: null, who: ['copilot', 'cleaner', 'guard'], stages: ['walk_dock', 'connect', 'charge', 'disconnect'], note: '車輪の研究員が板の上に乗って充電する。充電中は動かない' });
  spot('rob-console', 'console', R, [S(52.6, -0.589 + T(0.79, 52.6), XZ(52.6, -0.62), 'sit', [52.6, -0.589 + T(1.5, 52.6)])], { gaze: G(53.6, -0.642, 0.3), stages: ['sit_down', 'start_run', 'watch_track', 'log'], note: '制御端末で走行試験を動かす（演出）' });
  spot('rob-maint', 'maintenance', R, [S(57.6, -0.574 - T(1.38, 57.6), XZ(57.6, -0.574), 'stand', [[57.6, -0.8], -0.574 - T(1.38, 57.6)])], { gaze: G(57.6, -0.574, 0.9), hold: 'tool', source: 'rob-maint', stages: ['inspect', 'fix', 'test'] });
  spot('rob-arm', 'observe', R, [S([57.9, -1.6], -0.645, XZ(57.9, -0.645), 'stand', [[57.9, -2.3], -0.645])], { gaze: G(57.9, -0.645, 1.2), hold: 'tablet', stages: ['watch_arm', 'note'] });
  spot('rob-view', 'view', R + '-view', [S([50.4, -0.7], -0.655, XZ(53.6, -0.642), 'stand', [48.4, -0.655]), S([50.4, -0.7], -0.628, XZ(53.6, -0.642), 'stand', [48.4, -0.628]), S([50.4, -0.7], -0.585, XZ([50.4, -0.7], -0.628), 'stand', [48.4, -0.585], 'guide')],
    { gaze: G(53.6, -0.642, 0.5), talk: 1.4, access: 'visitor', stages: ['stop_glass', 'guide_point', 'watch', 'leave'], note: '見学の溜まり。研究員がガラス越しに指して説明する' });
}

// 座る家具の向きの規則（tools/check_facing.mjs の orient と同じ。2026-12-08 代表の指示「家具の向きが使う人の向きを向いてないものが多い」）：
// 椅子の正面（kit.js の +v）は座る人の向き。ソファは座る人の向きと 90° を超えてずれていれば 180° 回す。put の既定の向き TY は人の向きと関係なく正面を中心へ向けていた
for (const it of ITEMS) if (it.t === 'chair' || it.t === 'sofa') {
  const s = SPOTS_.flatMap(p => p.room === it.room ? p.seats : []).find(s => s.pose === 'sit' && Math.hypot(s.x - it.x, s.z - it.z) < (it.t === 'chair' ? 0.3 : it.w / 2));
  if (!s) continue;
  if (it.t === 'chair') it.ry = s.rot; else if (Math.cos(s.rot - it.ry) < 0) it.ry += Math.PI;
}
export const SPOTS = SPOTS_;
