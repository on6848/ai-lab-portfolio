// AI カンパニー（新）の画面の共通の部品（素の JS）。API は server.py の /api/newco/*（newco.py）
export const $ = (s, el = document) => el.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// 読み込み中の札：最初の読み込み（GET）が全部終わるまで出し、以後は出さない（5 秒ごとの更新では出さない）
const LOAD = { n: 0, done: false, el: null };
function loading(d) {
  if (LOAD.done) return;
  LOAD.n += d;
  if (LOAD.n > 0 && !LOAD.el) { LOAD.el = document.createElement('div'); LOAD.el.className = 'nload'; LOAD.el.setAttribute('role', 'status'); LOAD.el.textContent = '読み込み中…'; document.body.appendChild(LOAD.el); }
  if (LOAD.n <= 0 && LOAD.el) { LOAD.el.remove(); LOAD.done = true; }
}
export async function api(path, body) {
  if (!body) loading(1);
  try {
    if (body) return { ok: false, status: 405, error: '公開版は閲覧のみ' };
  const r = await fetch((window.LAB_API_BASE || 'https://ai-lab.tail4c9dd2.ts.net') + '/api/newco-public/' + path, { cache: 'no-store' }).catch(() => null);
  if (!r) { document.body.classList.add('offline'); return { ok: false, status: 0, error: '公開サーバーに接続できない' }; }
    return { ok: r.ok, status: r.status, ...(await r.json().catch(() => ({}))) };
  } finally { if (!body) loading(-1); }
}
let META; export const meta = async () => META ??= await api('meta').then(m => ({ ...m, P: Object.fromEntries(m.people.map(p => [p.id, p])), R: Object.fromEntries(m.rooms.map(r => [r.id, r])) }));
export const hm = t => new Date(t * 1000).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit', hour12: false });
export const md = t => { const d = new Date(t * 1000); return `${d.getMonth() + 1}/${d.getDate()}（${'日月火水木金土'[d.getDay()]}）`; };
// 背景の色に合わせて、文字を墨か白にする（相対輝度）
export const inkOn = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? '#2E3640' : '#fff'; };
// 線のアイコン（自作の SVG。線の太さと色は newco.css の svg.ic でそろえる）
const I = { cal: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>', chat: '<path d="M4 5h16v11H9l-5 4z"/>', lab: '<path d="M3 20h18M5 20V10a7 7 0 0 1 14 0v10M9 20v-5h6v5"/>',
  back: '<path d="M10 6l-6 6 6 6M4 12h16"/>', prev: '<path d="M14 6l-6 6 6 6"/>', next: '<path d="M10 6l6 6-6 6"/>', send: '<path d="M4 12l16-8-6 16-3-6z"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>',
  cloud: '<path d="M7 18a4 4 0 0 1-.5-8A5.5 5.5 0 0 1 17 9.5a4.2 4.2 0 0 1 0 8.5z"/>', person: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>' };
export const ic = n => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
// 画面の下の切り替えタブ（旧研究所のポータルの下の帯と同じ見た目）。?embed=1（チャットの中の予約カレンダー）では出さない
const TABS = [['./', 'home', 'ホーム', '<path d="M4 11l8-7 8 7"/><path d="M6 10v10h12V10M10 20v-6h4v6"/>'], ['./chat.html', 'chat', 'チャット', I.chat], ['./rooms.html', 'rooms', '会議室の予約', I.cal],
  ['./analytics.html', 'analytics', 'データ分析', '<path d="M3 20h18M4 15l5-5 4 3 7-8"/>'], ['./access.html', 'access', '入室の履歴', '<rect x="4" y="3" width="12" height="18" rx="2"/><path d="M8 8h4M8 12h4M19 9v6M22 7v10"/>'], ['./3d/concepts.html?plan=di&live=1', 'lab', '研究所の 3D', I.lab], ['../', 'old', '旧研究所', I.back]];
export function nav(on) {
  if (new URLSearchParams(location.search).has('embed')) return;
  document.body.classList.add('app');
  document.body.insertAdjacentHTML('beforeend', `<nav class="rail" aria-label="画面切替">${TABS.map(([href, id, name, d]) => `<a class="tab${id === on ? ' on' : ''}" href="${href}" data-view="${id}" title="${name}"${id === on ? ' aria-current="page"' : ''}><svg viewBox="0 0 24 24">${d}</svg>${name}</a>`).join('')}</nav>`);
}

// ---- 公開版（tools/build_pages_newco.py が足す）：閲覧のみの印 ----
if (!new URLSearchParams(location.search).has('embed')) document.body.insertAdjacentHTML('beforeend', '<div class="ro-note">公開版は閲覧のみ</div>');
