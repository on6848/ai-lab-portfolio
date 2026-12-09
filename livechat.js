// AI カンパニーのチャット（公開 API がマスキングした最新 50 件）を、GitHub Pages 版の画面に常に出す欄。
// 本館の data.js が 5 秒ごとに読む state.msgs をそのまま使い、サーバーへの読み込みは増やさない。
import { state } from './core/data.js?v=chatfix-1';
import { esc } from './core/config.js';

const PHONE = matchMedia('(pointer:coarse)').matches || innerWidth <= 760;
const st = document.createElement('style');
st.textContent = `
#lchat{position:fixed;left:10px;top:92px;bottom:60px;width:300px;z-index:4;display:flex;flex-direction:column;background:#fffffff2;border:1px solid #dde3ea;border-radius:12px;box-shadow:0 1px 3px #1d273314;font:12px system-ui,"Hiragino Sans","Noto Sans JP",sans-serif;color:#1d2733}
#lchat.min{bottom:auto}#lchat.min #lcl{display:none}
#lchat>button{all:unset;cursor:pointer;display:flex;align-items:center;gap:6px;padding:8px 12px;font-weight:700;border-bottom:1px solid #eef1f4}
#lchat>button small{font-weight:400;color:#5b6878}#lchat>button i{margin-left:auto;font-style:normal;color:#5b6878}
#lcl{overflow-y:auto;padding:4px 12px 8px;flex:1}
#lcl .m{padding:6px 0;border-bottom:1px solid #f1f3f5;line-height:1.55}
#lcl .h{display:flex;gap:6px;align-items:baseline}#lcl .h b{font-size:12px}#lcl .h span{color:#5b6878;font-size:11px}#lcl .h time{margin-left:auto;color:#8a96a3;font-size:11px}
#lcl .t{white-space:pre-wrap;overflow-wrap:anywhere;display:-webkit-box;-webkit-line-clamp:6;-webkit-box-orient:vertical;overflow:hidden}
#lcl .m.open .t{display:block}
#lcb{display:none}
@media (max-width:760px),(pointer:coarse){#lchat{top:auto;bottom:calc(100px + var(--sh,0px));left:10px;right:62px;width:auto;height:50vh}#lchat.min{display:none}
 #lcb{display:block;position:fixed;left:10px;bottom:calc(56px + var(--sh,0px));z-index:4;min-height:36px;padding:4px 12px;background:#fff;border:1px solid #dde3ea;border-radius:12px;font:600 12px system-ui,sans-serif;color:#1d2733}}`;
document.head.appendChild(st);

const el = document.createElement('section'); el.id = 'lchat'; el.setAttribute('aria-label', 'AI カンパニーのチャット');
el.innerHTML = '<button type="button" aria-expanded="true">チャット<small>個人情報などを伏せて公開</small><i>－</i></button><div id="lcl" aria-live="polite"></div>';
const cb = document.createElement('button'); cb.id = 'lcb'; cb.type = 'button'; cb.textContent = 'チャット';
document.body.append(el, cb);
for (const t of ['pointerdown', 'pointerup', 'pointermove', 'wheel']) el.addEventListener(t, e => e.stopPropagation());   // 欄の中の操作で 3D の画面を動かさない
const head = el.firstElementChild, list = el.lastElementChild;
const setMin = on => { el.classList.toggle('min', on); head.setAttribute('aria-expanded', String(!on)); head.querySelector('i').textContent = on ? '＋' : '－'; };
head.onclick = () => setMin(!el.classList.contains('min'));
cb.onclick = () => { setMin(!el.classList.contains('min')); list.scrollTop = list.scrollHeight; };   // 開いたら最新の発言を見せる
list.onclick = e => e.target.closest('.m')?.classList.toggle('open');   // 長い発言は 6 行で切り、押すと全文
if (PHONE) setMin(true);

const hm = ts => { const d = new Date(ts * 1000); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
let last = '';
function draw() {
  const ms = state.msgs || [], key = ms.length + ':' + (ms.at(-1)?.ts || 0); if (key === last) return; last = key;
  const atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 40;
  list.innerHTML = ms.length ? ms.map(m => `<div class="m"><div class="h"><b>${esc(m.from)}</b><span>${esc(m.channel)}</span><time>${hm(m.ts)}</time></div><div class="t">${esc(m.text)}</div></div>`).join('')
    : '<div class="m">チャットを読み込んでいる（PC が止まっているときは表示されない）</div>';
  if (atEnd || !draw.done) { list.scrollTop = list.scrollHeight; draw.done = true; }   // 新しい発言は下。読み返し中は位置を保つ
}
draw(); setInterval(draw, 2000);
