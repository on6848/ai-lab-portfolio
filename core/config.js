// lab/core/config.js：起動時の設定（URL の指定・公開版の判定）、登録表（/api/registry）、間取り（layout.json）と家具の種類（objtypes.json）の読み込み、経路の格子（nav.js）。
// 担当と書き換えの規則は lab/core/OWNERS.md。元は lab/index.html の 1 つの <script type="module">（2026-12-07 に分けた）。
import './state.js';   // 評価の順番を元の 1 ファイルと同じにする（前のモジュールの評価が終わってから、このモジュールを評価する）
import * as THREE from 'three';
import * as NAV from '../nav.js';

const Q = new URLSearchParams(location.search), DTMAX = +new URLSearchParams(location.search).get('dtmax') || 0.1,  // 検証用：描画が遅い環境で実時間に近づける
   PUB = !!window.LAB_PUBLIC, STATIC = !!window.LAB_STATIC, DEMO = Q.has('demo') && !PUB, SHEET = Q.has('sheet') && !PUB, EMBED = Q.has('embed');   // sheet：シルエット並べ（?sheet=sil で黒一色、&pose=walk|work）
const API_BASE = String(window.LAB_API_BASE || '').replace(/\/+$/, ''), apiUrl = path => `${API_BASE}${path}`;
const apiFetch = (path, options = {}) => fetch(apiUrl(path), {
  ...options, ...(API_BASE && !options.signal && typeof AbortSignal.timeout === 'function' ? { signal: AbortSignal.timeout(6000) } : {})
});
if (EMBED) document.body.classList.add('embed'); if (PUB) document.body.classList.add('pub');
const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const hex = c => '#' + new THREE.Color(c).getHexString(), hexOf = c => new THREE.Color(c).getHex();
// ---------- 登録表（agents.json）が唯一の元データ。担当はここから作る。取得できなければ担当は描かない（見本は出さない）----------
let REG = null; try { const r = await fetch(STATIC ? new URL('../api/registry.json', import.meta.url) : '/api/registry', { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); REG = await r.json(); } catch (e) { REG = null; }
const AGS = (REG?.agents || []).filter(a => a.id !== 'hr').filter(a => a.category === 'lead' || a.category === 'member' || a.category === 'staff');   // 研究員と、研究所を運営する常駐スタッフを描く。人の姿の人事は 3D に出さない（2026-12-28、利用者の指示）
const AGID = {}; for (const a of REG?.agents || []) { AGID[a.id] = a.id; for (const l of a.legacy_ids || []) AGID[l] = a.id; }   // 旧 id（gemini）→ 登録の id（antigravity）
const AGB = Object.fromEntries(AGS.map(a => [a.id, a])), PLACE = {}; AGS.forEach(a => PLACE[a.place] ??= a.id);
const DECOR = REG?.decor || [], SUBREG = (REG?.agents || []).find(a => a.category === 'subagent');
const dept = (pl, d) => (REG?.agents || []).find(a => a.place === pl && a.dept)?.dept ?? d, colOf = (pl, d) => AGB[PLACE[pl]] ? hexOf(AGB[PLACE[pl]].color) : d;
const READY = REG?.readiness_levels || {};
// 利用枠（quota_pools）。残量が実測できる枠（remaining_pct が数値）だけ、ランプ・目盛り・疲れに反映する。未計測は「不明」のまま。偽の水位は描かない
const POOL = {}; for (const [id, p] of Object.entries(REG?.quota_pools || {})) POOL[id] = { id, p, pct: typeof p.remaining_pct === 'number' ? p.remaining_pct : null };
const fatigueOf = id => { const pl = POOL[AGB[id]?.quota_pool]; return pl && pl.pct != null ? Math.max(0, Math.min(1, (60 - pl.pct) / 60)) : 0; };   // 残り 60% を下回ると疲れ始め、0% で最大

// ---------- 間取り：design/layout.json の生成コピー（lab/layout.json）が唯一の元データ。描画・衝突・経路・選択は全てここから作る ----------
let LAY = null; try { const r = await fetch('layout.json', { cache: 'no-store' }); if (!r.ok) throw new Error(r.status); LAY = await r.json(); } catch (e) { LAY = null; }
if (!LAY) { document.body.insertAdjacentHTML('beforeend', '<div style="position:fixed;inset:0;display:grid;place-items:center;font:600 14px system-ui">間取り（layout.json）を取得できない</div>'); throw new Error('layout.json'); }
let OT = null; try { const r = await fetch('objtypes.json', { cache: 'no-store' }); if (r.ok) OT = await r.json(); } catch (e) { OT = null; }   // 家具の種類の既定値とキャラクターの物理の設定
if (!OT) { document.body.insertAdjacentHTML('beforeend', '<div style="position:fixed;inset:0;display:grid;place-items:center;font:600 14px system-ui">家具の種類（objtypes.json）を取得できない</div>'); throw new Error('objtypes.json'); }
const NW = NAV.build(LAY, OT);   // 衝突の形・格子・利用位置を 1 回だけ作る
const ROOMS = LAY.rooms, RM = Object.fromEntries(ROOMS.map(r => [r.id, r])), roomAt = (x, z) => ROOMS.find(r => x >= r.x && x < r.x + r.w && z >= r.z && z < r.z + r.d);
const PLACE_ROOM = {}; for (const r of ROOMS) for (const p of r.place || []) PLACE_ROOM[p] ??= r.id;   // agents.json の place → 部屋 id
const WALLS = LAY.walls, BW = LAY.size.w, BD = LAY.size.d;

export { Q, DTMAX, PUB, STATIC, DEMO, SHEET, EMBED, $, esc, hex, hexOf, REG, AGS, AGID, AGB, PLACE, DECOR, SUBREG, dept, READY, POOL, fatigueOf, LAY, OT, NW, ROOMS, RM,
  roomAt, PLACE_ROOM, WALLS, BW, BD, API_BASE, apiUrl, apiFetch };
