// AI カンパニーのチャット（公開 API がマスキングした最新 50 件）を、GitHub Pages 版の画面に常に出す欄。
// 見た目は AI カンパニーのチャット（chat.html）と同じ。アイコン・Markdown と数式・カードの CSS は chat-kit.js（tools/gen_portfolio_chat.py が生成）を使う。
// 本館の data.js が 5 秒ごとに読む state.msgs をそのまま使い、サーバーへの読み込みは増やさない。
import { state } from './core/data.js?v=chatfix-1';
import { REG } from './core/config.js';
import { CDN_TAGS, CSS, SENDERS, CHANNELS, ICONS, md } from './chat-kit.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const PHONE = matchMedia('(pointer:coarse)').matches || innerWidth <= 760;

// Markdown・数式のライブラリ（chat.html と同じ版と integrity）。読み終えたら描き直す
for (const t of CDN_TAGS) { const d = new DOMParser().parseFromString(t, 'text/html').head.firstChild, el = document.createElement(d.tagName);
  for (const a of d.attributes) el.setAttribute(a.name, a.value); if (el.tagName === 'SCRIPT') { el.async = false; el.onload = () => { last = ''; }; } document.head.appendChild(el); }

const st = document.createElement('style');
st.textContent = `
#lchat{--bg:#f5f5f5;--pn:#ffffff;--hv:#ebebeb;--bd:#e0e0e0;--tx:#242424;--mu:#616161;--ac:#5b5fc7;position:fixed;left:10px;top:92px;bottom:60px;width:470px;z-index:4;display:flex;flex-direction:column;background:var(--bg);border:1px solid var(--bd);border-radius:8px;overflow:hidden;box-shadow:0 2px 8px #1d27331f;font:14px/1.6 "Segoe UI","Noto Sans JP",sans-serif;color:var(--tx)}
#lchat .top{height:48px;flex:none;display:flex;align-items:center;border-bottom:1px solid var(--bd);background:var(--pn)}
#lchat .tt{flex:1;height:100%;display:flex;align-items:center;gap:8px;padding:0 16px;border:0;background:none;font:600 15px "Segoe UI","Noto Sans JP",sans-serif;color:var(--tx);cursor:pointer;text-align:left}
#lchat .mb{display:none;width:40px;height:100%;border:0;background:none;font-size:18px;color:var(--mu);cursor:pointer}
#lchat .tt small{font-weight:400;font-size:12px;color:var(--mu)}#lchat .tt i{margin-left:auto;font-style:normal;color:var(--mu)}
#lchat .bdy{flex:1;min-height:0;display:grid;grid-template-columns:128px minmax(0,1fr);position:relative}
#lchat .list{overflow-y:auto;padding:12px;min-height:0}
#lchat .side{background:var(--pn);border-right:1px solid var(--bd);padding:8px 0;overflow-y:auto;min-height:0}
#lchat .sec{font-size:12px;color:var(--mu);margin:4px 12px 4px;font-weight:600}
#lchat .sch{display:flex;align-items:center;gap:6px;width:calc(100% - 12px);margin:0 6px;padding:6px 8px;border:0;border-radius:6px;background:none;font:14px "Segoe UI","Noto Sans JP",sans-serif;color:var(--tx);cursor:pointer;text-align:left}
#lchat .sch:hover{background:var(--hv)}#lchat .sch.on{background:#e8e9fb;font-weight:600}#lchat .sch i{font-style:normal;color:var(--mu);width:12px;text-align:center}
#lchat .sch .n{margin-left:auto;color:var(--mu);font-size:11px;font-weight:400}
#lchat .ch{margin-left:6px;color:var(--mu);font-size:11px;border:1px solid var(--bd);border-radius:8px;padding:0 6px}
#lchat.min{bottom:auto}#lchat.min .bdy{display:none}
${CSS}
#lcb{display:none}
@media (max-width:760px),(pointer:coarse){#lchat{top:auto;bottom:calc(100px + var(--sh,0px));left:10px;right:62px;width:auto;height:50vh}#lchat.min{display:none}
 #lchat .mb{display:block}#lchat .bdy{grid-template-columns:minmax(0,1fr)}#lchat .side{position:absolute;left:0;top:0;bottom:0;width:170px;z-index:2;box-shadow:2px 0 8px #1d27332e;display:none}#lchat.drw .side{display:block}
 #lchat .sch{min-height:40px}
 #lcb{display:block;position:fixed;left:10px;bottom:calc(56px + var(--sh,0px));z-index:4;min-height:36px;padding:4px 12px;background:#fff;border:1px solid #e0e0e0;border-radius:8px;font:600 12px "Segoe UI","Noto Sans JP",sans-serif;color:#242424}}`;
document.head.appendChild(st);

const el = document.createElement('section'); el.id = 'lchat'; el.setAttribute('aria-label', 'AI カンパニーのチャット');
el.innerHTML = '<div class="top"><button type="button" class="mb" aria-label="チャンネルの一覧" aria-expanded="false">☰</button><button type="button" class="tt" aria-expanded="true">チャット<small>個人情報などを伏せて公開</small><i>－</i></button></div>'
  + '<div class="bdy"><nav class="side" aria-label="チャンネル"><div class="sec">チャンネル</div><div class="chs"></div></nav><div class="list" aria-live="polite"></div></div>';
const cb = document.createElement('button'); cb.id = 'lcb'; cb.type = 'button'; cb.textContent = 'チャット';
document.body.append(el, cb);
for (const t of ['pointerdown', 'pointerup', 'pointermove', 'wheel']) el.addEventListener(t, e => e.stopPropagation());   // 欄の中の操作で 3D の画面を動かさない
const head = el.querySelector('.tt'), mb = el.querySelector('.mb'), chs = el.querySelector('.chs'), list = el.querySelector('.list');
const setDrw = on => { el.classList.toggle('drw', on); mb.setAttribute('aria-expanded', String(on)); };
mb.onclick = () => setDrw(!el.classList.contains('drw'));
let cur = '';   // 選んでいるチャンネル（'' はすべて）
chs.onclick = e => { const b = e.target.closest('button'); if (!b) return; cur = b.dataset.c; setDrw(false); last = ''; draw.done = false; draw(); };
const setMin = on => { el.classList.toggle('min', on); head.setAttribute('aria-expanded', String(!on)); head.querySelector('i').textContent = on ? '＋' : '－'; };
head.onclick = () => setMin(!el.classList.contains('min'));
cb.onclick = () => { setMin(!el.classList.contains('min')); list.scrollTop = list.scrollHeight; };   // 開いたら最新の発言を見せる
if (PHONE) setMin(true);

// 担当のアイコン：chat.html の av() と同じ。公開名（所長など）を担当の id に戻し、登録表の色とキャラクターで描く
const AG = Object.fromEntries((REG?.agents || []).map(a => [a.id, a]));
function av(from) {
  const id = SENDERS[from];
  if (id === 'human') return '<div class="av" style="background:#5b5fc7">代</div>';
  const a = AG[id], [ch, c] = a ? [a.character, a.color] : id === 'dot' ? ['dot', '#4a90d9'] : ['subject', '#9aa5b1'];
  return `<span class="ico-av" style="width:32px;height:32px;background:${esc(c)}22"><svg viewBox="0 0 32 32" aria-hidden="true">${(ICONS[ch] || ICONS.subject)(esc(c))}</svg></span>`;
}
const CDN = () => !!(window.marked && window.DOMPurify && window.katex);
const plain = t => `<div class="plain">${esc(t).replace(/`([^`\n]+)`/g, '<code>$1</code>')}</div>`;
const tfmt = ts => new Date(Number(ts) * 1000).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const open = new Set();
function msgHtml(m, i) {
  if (SENDERS[m.from] === 'sys' || SENDERS[m.from] === 'server') return `<div class="th"><div class="sysm">${esc(m.text)}</div></div>`;
  const text = String(m.text ?? ''), long = text.length > 1200, o = open.has(i), body = (CDN() && md(text)) || plain(text);
  return `<div class="th"><div class="msg">${av(m.from)}<div class="bd"><div class="who"><b>${esc(m.from)}</b>${esc(tfmt(m.ts))}<span class="ch">${esc(m.channel)}</span></div>`
    + `<div class="txt md${long && !o ? ' fold' : ''}">${body}</div>${long ? `<button class="more" data-f="${i}">${o ? 'たたむ' : `続きを読む（${text.length} 字）`}</button>` : ''}</div></div></div>`;
}
list.onclick = e => { const b = e.target.closest('[data-f]'); if (!b) return; const i = +b.dataset.f; open.has(i) ? open.delete(i) : open.add(i); last = ''; draw(); };

let last = '';
function draw() {
  const all = state.msgs || [], ms = cur ? all.filter(m => m.channel === cur) : all, key = all.length + ':' + (all.at(-1)?.ts || 0) + ':' + CDN() + ':' + cur; if (key === last) return; last = key;
  const n = {}; for (const m of all) n[m.channel] = (n[m.channel] || 0) + 1;   // チャンネルの切替：chat.html と同じ左のサイドバー（スマホは ☰ で開く引き出し）。公開チャンネルの順に件数つき
  chs.innerHTML = [['', 'すべて', all.length, '≡'], ...CHANNELS.map(c => [c, c, n[c] || 0, '#'])].map(([c, l, k, ic]) => `<button type="button" data-c="${esc(c)}" aria-current="${c === cur}" class="sch${c === cur ? ' on' : ''}"><i>${ic}</i>${esc(l)}<span class="n">${k}</span></button>`).join('');
  const atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 40, top = list.scrollTop;
  list.innerHTML = ms.length ? ms.map((m, i) => msgHtml(m, m.ts + i / 1000)).join('') : `<div class="th"><div class="msg">${all.length ? 'このチャンネルの最近の発言はない' : 'チャットを読み込んでいる（PC が止まっているときは表示されない）'}</div></div>`;
  if (atEnd || !draw.done) { list.scrollTop = list.scrollHeight; draw.done = ms.length > 0; } else list.scrollTop = top;   // 新しい発言は下。読み返し中は位置を保つ
}
draw(); setInterval(draw, 2000);
