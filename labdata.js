// GitHub Pages 版だけの部品：「研究所のデータ」のボタンと画面。
// 売上：旧研究所の食堂・購買の注文（研究員の生活のシミュレーションの記録）を public.py の /api/sales-public から読む。
// 稼働：研究員ごとの直近 7 日の実績（実際の記録）を /api/persona-public の facts から読む。
// 量の比較はすべて共通の軸の棒の長さで示す（Munzner の視覚チャネルの順位で、位置の次に正確に読める）。
import { icon } from './icons.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const API = (window.LAB_API_BASE || '') ;
const yen = n => '¥' + Math.round(n).toLocaleString('ja-JP');
const NAME = { claude: 'Opus（所長）', sonnet: 'Sonnet', haiku: 'Haiku', codex: 'Codex', antigravity: 'Antigravity', copilot: 'Copilot', grok: 'Grok' };

const st = document.createElement('style');
st.textContent = `
#ldb{margin-left:8px;border:1px solid #c7caf0;background:#f3f3fd;color:#4f52b2;border-radius:12px;padding:0 10px;font:600 11px/20px "Segoe UI","Noto Sans JP",sans-serif;cursor:pointer;vertical-align:middle;display:inline-flex;align-items:center;gap:4px;flex:none;white-space:nowrap}#ldb:hover{background:#e8e9fb}
#ldm{position:fixed;inset:0;z-index:70;background:#1d273359;display:grid;place-items:center}#ldm[hidden]{display:none}
#ldm .w{width:min(900px,96vw);max-height:90vh;overflow:auto;background:#fff;border-radius:10px;box-shadow:0 10px 40px #0003;font:13px/1.6 "Segoe UI","Noto Sans JP",sans-serif;color:#242424}
#ldm .hd{position:sticky;top:0;background:#fff;display:flex;align-items:center;gap:8px;padding:14px 18px;border-bottom:1px solid #e0e0e0;z-index:1}#ldm .hd b{font-size:17px}#ldm .hd small{color:#616161}
#ldm .x{margin-left:auto;border:0;border-radius:6px;background:#f5f5f5;width:32px;height:32px;cursor:pointer;font-size:15px;color:#616161}
#ldm .bd{padding:6px 18px 20px}
#ldm h4{display:flex;align-items:center;gap:6px;font-size:14px;margin:18px 0 6px}#ldm h4 .ic{color:#5b5fc7}#ldm h4 small{font-weight:400;color:#616161;font-size:11px}
#ldm .kpi{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}#ldm .kpi div{border:1px solid #e0e0e0;border-radius:8px;padding:8px 12px}#ldm .kpi small{display:block;color:#616161;font-size:11px}#ldm .kpi b{font-size:20px}
#ldm .g2{display:grid;grid-template-columns:1fr 1fr;gap:4px 24px}
#ldm .hb span:first-child,#ldm .hb span:nth-child(3n+1){white-space:nowrap}#ldm .hb{display:grid;grid-template-columns:minmax(7.5em,max-content) 1fr auto;align-items:center;gap:4px 8px;font-size:12px}#ldm .hb i{display:block;height:12px;border-radius:2px;background:#5b5fc7}#ldm .hb span:nth-child(3n){color:#616161;text-align:right;white-space:nowrap}
#ldm .note{color:#616161;font-size:12px;margin:4px 0 0}#ldm .lead{background:#f3f3fd;border-radius:8px;padding:8px 12px;margin-top:12px}
#ldm svg text{font:10px "Segoe UI","Noto Sans JP",sans-serif;fill:#616161}
@media (min-width:761px) and (pointer:fine){#hd{max-width:calc(100vw - 24px)}#hd>span{white-space:nowrap}body:not(.tch) #card{width:400px}#sb{top:auto;bottom:14px}}   /* PC：見出しの説明を 1 行に、ポップアップを広く（2026-12-09 の指示） */
@media (max-width:700px){#ldm .kpi{grid-template-columns:1fr 1fr}#ldm .g2{grid-template-columns:1fr}#ldm .w{width:100vw;max-height:100vh;height:100vh;border-radius:0}}`;
document.head.appendChild(st);

// 横棒（項目名・棒・値）。max を共通にして長さを比べられるようにする
const hbar = (rows, fmt = v => v) => { const mx = Math.max(1e-9, ...rows.map(r => r[1]));
  return `<div class="hb">${rows.map(([l, v, t]) => `<span>${esc(l)}</span><i style="width:${Math.max(1, v / mx * 100).toFixed(1)}%" role="img" aria-label="${esc(l)} ${esc(t ?? fmt(v))}"></i><span>${esc(t ?? fmt(v))}</span>`).join('')}</div>`; };
// 縦棒（日別・時間帯別）。目盛りは最大値だけを示す
function vbar(rows, { h = 120, fmt = v => v, every = 1 } = {}) {
  const W = 640, pad = 52, mx = Math.max(1e-9, ...rows.map(r => r[1])), bw = (W - pad) / rows.length;
  return `<svg viewBox="0 0 ${W} ${h + 22}" width="100%" role="img" aria-label="${esc(rows.map(([l, v]) => `${l} ${fmt(v)}`).join('、'))}">
    <line x1="${pad}" y1="${h}" x2="${W}" y2="${h}" stroke="#d0d0d0"/><text x="${pad - 4}" y="10" text-anchor="end">${esc(fmt(mx))}</text><line x1="${pad}" y1="4" x2="${W}" y2="4" stroke="#eee"/>
    ${rows.map(([l, v], i) => { const bh = v / mx * (h - 6), x = pad + i * bw;
      return `<rect x="${(x + bw * 0.15).toFixed(1)}" y="${(h - bh).toFixed(1)}" width="${(bw * 0.7).toFixed(1)}" height="${bh.toFixed(1)}" fill="#5b5fc7" rx="1.5"><title>${esc(l)}：${esc(fmt(v))}</title></rect>`
        + (i % every === 0 ? `<text x="${(x + bw / 2).toFixed(1)}" y="${h + 14}" text-anchor="middle">${esc(l)}</text>` : ''); }).join('')}</svg>`;
}

function render(s, p) {
  const days = s.daily?.length || 0, items = {};
  for (const [shop, v] of Object.entries(s.shops || {})) for (const it of v.items || []) items[it.item] = (items[it.item] || 0) + it.n;
  const top = Object.entries(items).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const shops = Object.entries(s.shops || {}).filter(([, v]) => v.revenue > 0).sort((a, b) => b[1].revenue - a[1].revenue);
  const ppl = Object.entries(s.by_person || {}).sort((a, b) => b[1].n - a[1].n);
  const f = p?.facts || {}, ids = Object.keys(NAME).filter(k => f[k]);
  const wet = Object.entries(s.wet_lift || {}).filter(([, v]) => v > 1).sort((a, b) => b[1] - a[1]);
  return `<div class="lead">${icon('bulb')} ${esc(s.conclusion || '')}</div>
  <h4>${icon('grow')}売上の概要<small>直近 ${s.days} 日（記録のある日は ${days} 日）</small></h4>
  <div class="kpi"><div><small>売上</small><b>${yen(s.revenue || 0)}</b></div><div><small>注文</small><b>${s.n || 0} 件</b></div>
    <div><small>客単価</small><b>${s.n ? yen(s.revenue / s.n) : '—'}</b></div><div><small>1 日あたりの売上</small><b>${days ? yen(s.revenue / days) : '—'}</b></div></div>
  <div class="g2"><div><h4>${icon('grow')}日別の売上</h4>${vbar((s.daily || []).map(([d, , y]) => [d.slice(5).replace('-', '/'), y]), { fmt: yen })}</div>
    <div><h4>${icon('live')}時間帯別の注文数<small>日本時間</small></h4>${vbar((s.by_hour || []).map((v, h) => [String(h), v]), { fmt: v => `${v} 件`, every: 3 })}</div></div>
  <div class="g2"><div><h4>${icon('room')}店別の売上</h4>${hbar(shops.map(([k, v]) => [k, v.revenue, `${yen(v.revenue)}（${v.total} 件）`]))}</div>
    <div><h4>${icon('target')}よく売れた品<small>上位 ${top.length} 品・件数</small></h4>${hbar(top, v => `${v} 件`)}</div></div>
  <div class="g2"><div><h4>${icon('persona')}研究員別の注文数</h4>${hbar(ppl.map(([k, v]) => [k, v.n, `${v.n} 件・${v.top?.[0] || ''}`]))}</div>
    <div><h4>${icon('info')}雨の日に増える品<small>晴れ・曇りの日と比べた倍率</small></h4>${wet.length ? hbar(wet.map(([k, v]) => [k, v, `${v.toFixed(2)} 倍`])) : '<p class="note">雨の日の記録がまだ少ない</p>'}</div></div>
  <p class="note">売上は、研究員の生活のシミュレーションで食堂・購買を使った記録から数えた値で、実際のお金の動きではない。</p>
  ${ids.length ? `<h4>${icon('gear')}研究員の稼働<small>直近 ${p.facts_days || 7} 日の実際の記録</small></h4>
  <div class="g2"><div><b style="font-size:12px">稼働時間</b>${hbar(ids.map(k => [NAME[k], f[k].work_h, `${f[k].work_h} 時間`]))}</div>
    <div><b style="font-size:12px">チャットの発言</b>${hbar(ids.map(k => [NAME[k], f[k].msgs, `${f[k].msgs} 件`]))}</div></div>
  <p class="note">稼働時間は、作業中の状態の記録が続いた時間の合計。Opus の値には、起動したサブエージェント ${f.claude?.subs ?? 0} 件の作業は含まない。</p>` : ''}`;
}

const m = document.createElement('div'); m.id = 'ldm'; m.hidden = true; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'ldm-h');
m.innerHTML = `<div class="w"><div class="hd">${icon('grow', 20)}<b id="ldm-h">研究所のデータ</b><small>売上と研究員の稼働</small><button type="button" class="x" aria-label="閉じる">✕</button></div><div class="bd"></div></div>`;
document.body.appendChild(m);
for (const t of ['pointerdown', 'pointerup', 'pointermove', 'wheel']) m.addEventListener(t, e => e.stopPropagation());   // 画面の中の操作で 3D を動かさない
let opener = null;
const close = () => { m.hidden = true; opener?.focus?.(); };
m.onclick = e => { if (e.target === m || e.target.closest('.x')) close(); };
addEventListener('keydown', e => { if (e.key === 'Escape' && !m.hidden) { e.stopPropagation(); close(); } }, true);
async function openData() {
  opener = document.activeElement; m.hidden = false; const bd = m.querySelector('.bd'); bd.innerHTML = '<p class="note">読み込んでいます…</p>'; m.querySelector('.x').focus();
  const get = p => fetch(API + p).then(r => r.ok ? r.json() : null).catch(() => null);
  const [s, p] = await Promise.all([get('/api/sales-public'), get('/api/persona-public')]);
  bd.innerHTML = s ? render(s, p) : '<p class="note">いまは取得できない（作者の PC が止まっているときは表示されない）</p>';
}

const b = document.createElement('button'); b.id = 'ldb'; b.type = 'button'; b.innerHTML = `${icon('grow', 13)}研究所のデータ`;
b.onclick = e => { e.stopPropagation(); openData(); };
for (const t of ['pointerdown', 'pointerup', 'keydown']) b.addEventListener(t, e => e.stopPropagation());   // 見出し（#hd）の「とは？」を開かない
document.getElementById('hd')?.appendChild(b);
