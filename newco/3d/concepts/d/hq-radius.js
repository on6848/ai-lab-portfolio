// 本館の半径の変換（A 案：外側へ広げる。design/CONCEPT-depth-corridor.md、採用 2026-12-08）
// 設計の半径（改修前の寸法。r34〜70.5）→ 世界の半径（r34〜83.5）の、帯ごとの区分線形の関数。
// tools/gen_interior.mjs の P・1 階の専用モジュール 3 つの pol/P・hq.js・hq-exterior.js が同じ関数を使う。
// 規則：壁の近くは壁からの距離を保つ（壁沿いの家具が壁から離れない）。帯の中ほどだけを伸ばす。
//   交流ゾーン r34〜44：動かさない
//   研究の通り r44〜47.2 → r44〜50（6.0 m）。旧の廊下の r45〜47.2 は通行帯（r47.8〜50）、新しい r44.6〜47.8 は滞在帯
//   研究ゾーンの部屋 r47.2〜60 → r50〜66（16 m）。壁から 1.5 m と、部屋の中央の 5.8 m（r50.7〜56.5）は実寸を保ち、その間の 2 つの帯（各 2.0 m）を 1.8 倍に伸ばす
//   管制の廊下 r60〜63.2 → r66〜71.5（5.5 m）。旧の廊下の r60〜62.2 は通行帯（r66〜68.2）、新しい r68.2〜70.9 は滞在帯
//   管制ゾーンの部屋 r63.2〜70.5 → r71.5〜83.5（12 m）。壁から 1.2 m と、部屋の中央の 3.1 m（r65.3〜68.4）は実寸を保ち、その間の 2 つの帯（各 0.9 m）を 3.6 倍に伸ばす
//   （部屋の中央を固定する理由：机と椅子のように「部屋の中央の半径 ± 1 m 以内」で置く家具の組が離れないようにするため）
//   外（r70.5 より外：連絡口・連絡橋）：+13 m
// 研究の谷（角 -1.57±0.29）の中は別の表：吹き抜けの縁 r47→48、r60→66（楕円 30×18 m）。角 ±0.29〜±0.35 で 2 つの表を混ぜる
export const HQ_OLD = { r0: 34, s0: 44, s1: 47.2, rr1: 60, rc1: 63.2, r1: 70.5 };
export const HQ_NEW = { r0: 34, s0: 44, s1: 50, rr1: 66, rc1: 71.5, r1: 83.5 };
export const HQ_SHIFT = HQ_NEW.r1 - HQ_OLD.r1;   // 13 m
const TAIL = [[60, 66], [62.2, 68.2], [62.6, 70.9], [63.2, 71.5], [64.4, 72.7], [65.3, 75.95], [68.4, 79.05], [69.3, 82.3], [70.5, 83.5]];
const KN = [[0, 0], [44, 44], [44.6, 44.6], [45.0, 47.8], [47.2, 50], [48.7, 51.5], [50.7, 55.1], [56.5, 60.9], [58.5, 64.5], ...TAIL];
const KV = [[0, 0], [44, 44], [44.6, 44.6], [45.8, 46.8], [47, 48], ...TAIL];
const VALLEY_A = -1.57, V_IN = 0.29, V_OUT = 0.35;
function pw(K, r, i0, i1) {
  if (r >= K[K.length - 1][i0]) return r + (K[K.length - 1][i1] - K[K.length - 1][i0]);
  for (let i = 1; i < K.length; i++) if (r <= K[i][i0]) { const a = K[i - 1], b = K[i]; return a[i1] + (r - a[i0]) * (b[i1] - a[i1]) / (b[i0] - a[i0]); }
  return r;
}
const vw = a => a === undefined ? 0 : Math.min(1, Math.max(0, (V_OUT - Math.abs(a - VALLEY_A)) / (V_OUT - V_IN)));
// 設計の半径 → 世界の半径。a（角）を渡すと研究の谷の中の表を使う
export function hqR(r, a) { const w = vw(a), g = pw(KN, r, 0, 1); return w ? g + (pw(KV, r, 0, 1) - g) * w : g; }
// 世界の半径 → 設計の半径（hqR の逆）
export function hqRInv(R, a) { const w = vw(a), g = pw(KN, R, 1, 0); if (!w) return g; let lo = 0, hi = R; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (hqR(m, a) < R) lo = m; else hi = m; } return (lo + hi) / 2; }
// 幅・奥行き（設計の半径 r0〜r1 の差）を世界の長さにする
export const hqW = (r0, r1, a) => hqR(r1, a) - hqR(r0, a);

// 自己検査：node lab/concepts/d/hq-radius.js
if (typeof process !== 'undefined' && process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const eq = (x, y, m) => { if (Math.abs(x - y) > 1e-6) { console.error('NG', m, x, y); process.exitCode = 1; } };
  for (const k of Object.keys(HQ_OLD)) { eq(hqR(HQ_OLD[k]), HQ_NEW[k], k); if (k !== 's1') eq(hqR(HQ_OLD[k], -1.57), HQ_NEW[k], k + '（谷）'); }
  eq(hqR(47, -1.57), 48, '谷の内の縁'); eq(hqR(60, -1.57), 66, '谷の外の縁'); eq(hqR(77), 90, '軌道'); eq(hqR(45.6), 48.4, '通行帯の中心'); eq(hqR(61.6), 67.6, '管制の通行帯の中心');
  let prev = -1; for (let r = 0; r < 100; r += 0.01) for (const a of [undefined, -1.57, -1.9]) { const R = hqR(r, a); eq(hqRInv(R, a), r, '逆 ' + r); if (a === undefined) { if (R < prev) { console.error('単調でない', r); process.exitCode = 1; } prev = R; } }
  console.log(process.exitCode ? '不適' : 'hq-radius：適合（帯の境界・逆変換・単調）');
}
