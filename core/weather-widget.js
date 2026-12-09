// 研究都市の天気の部品（旧研究所と D 案で共用）。city.py の /api/city を 10 分ごとに読み、今の天気・気温と 7 日の予報を出す。天候は架空の演出で、実際の天気ではない
// 使い方：import { mountWeather } from './core/weather-widget.js'; mountWeather({ css: 'left:10px;bottom:10px', up: true });
//   css：置く位置（position:fixed の left・right・top・bottom）。up：予報の表を部品の上に開く（画面の下に置くとき）
// 確認用の URL：?wx=clear|cloudy|rain|snow（天気を固定）・?time=HH:MM（時刻を固定。最低・最高気温があれば気温を計算し直す）。sky.js と同じ指定
// 自動の試験（webdriver）では、画像の比較を変えないため ?wx= か ?time= か ?weather=1 を付けたときだけ出す
const Q = new URLSearchParams(globalThis.location?.search || ''), esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const JA = { clear: '晴れ', cloudy: 'くもり', rain: '雨', snow: '雪' }, FEEL_JA = { cold: '寒い', mild: '穏やか', hot: '暑い' };
const FEEL = [12, 25];   // 置き値：city.py の FEEL と同じ（12 ℃ 未満 cold、25 ℃ 以上 hot）
const CLOUD = '<path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 11 3.5 3.5 0 0 0 7 18z"/>';
const ICON = {
  clear: '<g stroke="#d99a00"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></g>',
  cloudy: `<g stroke="#6b7a8c">${CLOUD}</g>`,
  rain: `<g stroke="#6b7a8c" transform="translate(0 -3)">${CLOUD}</g><path stroke="#2f7de1" d="M8 19l-1 3M12 19l-1 3M16 19l-1 3"/>`,
  snow: `<g stroke="#6b7a8c" transform="translate(0 -3)">${CLOUD}</g><path stroke="#3aa6c9" d="M8 20h.01M12 21h.01M16 20h.01M10 23h.01M14 23h.01" stroke-width="2.6"/>`,
};
const svg = (k, s = 20) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k] || ICON.cloudy}</svg>`;

// 時刻の気温：日の出（東京の目安 4.4〜6.8 時）に最低、14 時に最高。city.py の temp_at と同じ式
export function tempAt(w, d) {
  const doy = Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5), rise = 5.6 - 1.2 * Math.cos(2 * Math.PI * (doy - 172) / 365);
  let h = d.getHours() + d.getMinutes() / 60; if (h < rise) h += 24;
  const k = h <= 14 ? (1 - Math.cos(Math.PI * (h - rise) / (14 - rise))) / 2 : (1 + Math.cos(Math.PI * (h - 14) / (24 + rise - 14))) / 2;
  return Math.round((w.tmin + (w.tmax - w.tmin) * k) * 10) / 10;
}

// 今の表示：/api/city の now_weather を基に、?wx= と ?time= の指定を反映する。項目が無いときは今ある項目だけ
export function current(a, q = Q) {
  const tm = (q.get('time') || '').match(/^(\d{1,2}):(\d{2})$/), d = new Date();
  if (tm) d.setHours(+tm[1], +tm[2], 0, 0);
  const w = a.weather || {}, nw = { ...(a.now_weather || {}) };
  if (tm || !nw.wx) nw.wx = (d.getHours() < 12 ? w.am : w.pm) || nw.wx;
  if (tm && w.tmin != null && w.tmax != null) nw.temp = tempAt(w, d);
  if (tm && nw.temp != null) nw.feel = nw.temp < FEEL[0] ? 'cold' : nw.temp >= FEEL[1] ? 'hot' : 'mild';
  if (q.get('wx') && JA[q.get('wx')]) nw.wx = q.get('wx');
  return nw;
}

// 予報の行：今日（weather）＋ forecast。古いサーバーの forecast は明日からの 2 日なので、今日を先に足す
export function days(a) {
  const f = (a.forecast || []).filter(x => x?.weather);
  return (f[0]?.date === a.date || !a.weather ? f : [{ date: a.date, weather: a.weather }, ...f]).slice(0, 7);
}

export function mountWeather({ css = 'left:10px;bottom:10px', up = false } = {}) {
  if (navigator.webdriver && !Q.get('wx') && !Q.get('time') && !Q.get('weather')) return null;
  const el = document.createElement('div'); el.id = 'wxw';
  el.style.cssText = `position:fixed;${css};z-index:3;display:none;flex-direction:${up ? 'column-reverse' : 'column'};align-items:${/right/.test(css) ? 'flex-end' : 'flex-start'};gap:6px;font:12px system-ui,"Hiragino Sans","Noto Sans JP",sans-serif;color:#1d2733`;
  const box = 'background:#fffffff2;border:1px solid #dde3ea;border-radius:12px;box-shadow:0 1px 3px #1d273314';
  el.innerHTML = `<button type="button" aria-expanded="false" style="${box};display:flex;align-items:center;gap:6px;min-height:36px;padding:4px 12px 4px 8px;font:inherit;color:inherit;cursor:pointer"></button>
    <div role="region" aria-label="週間予報" style="${box};display:none;padding:8px 10px;width:max-content;max-width:calc(100vw - 72px);overflow-x:auto"></div>`;
  const [btn, pn] = el.children;
  btn.onclick = () => { const on = pn.style.display === 'none'; pn.style.display = on ? 'block' : 'none'; btn.setAttribute('aria-expanded', on); };
  for (const ev of ['pointerdown', 'wheel', 'touchstart']) el.addEventListener(ev, e => e.stopPropagation(), { passive: true });
  document.body.appendChild(el);
  const draw = a => {
    const nw = current(a), t = nw.temp != null ? `${Math.round(nw.temp)} ℃` : '';
    btn.innerHTML = `${svg(nw.wx, 22)}<b>${JA[nw.wx] || ''}</b>${t ? `<span style="font-size:14px;font-weight:700">${t}</span>` : ''}${nw.feel ? `<span style="color:#5b6878">${FEEL_JA[nw.feel]}</span>` : ''}`;
    btn.title = `研究都市の今の天気：${JA[nw.wx] || ''} ${t}。押すと週間予報`;
    const wd = '日月火水木金土', rows = days(a).map(x => { const w = x.weather, d = new Date(x.date + 'T00:00:00+09:00');
      return `<tr><td style="padding:3px 8px 3px 0;white-space:nowrap">${esc(x.date.slice(5).replace('-', '/'))}（${wd[d.getDay()]}）</td><td style="padding:0 4px">${svg(w.am)}${w.pm !== w.am ? svg(w.pm, 14) : ''}</td>`
        + `<td style="padding:0 8px 0 2px;white-space:nowrap">${esc(w.label || JA[w.am] || '')}</td><td style="text-align:right;color:#b5462a;font-weight:700">${w.tmax != null ? Math.round(w.tmax) + ' ℃' : '—'}</td>`
        + `<td style="text-align:right;padding-left:8px;color:#2f6fbd;font-weight:700">${w.tmin != null ? Math.round(w.tmin) + ' ℃' : '—'}</td></tr>`; }).join('');
    pn.innerHTML = `<div style="font-weight:700;margin-bottom:4px">研究都市の週間予報</div><table style="border-collapse:collapse;font-size:12px"><thead><tr style="color:#5b6878;font-size:11px"><th style="text-align:left;font-weight:600">日付</th><th></th><th style="text-align:left;font-weight:600">天気</th><th style="font-weight:600">最高</th><th style="font-weight:600;padding-left:8px">最低</th></tr></thead><tbody>${rows}</tbody></table>`
      + (Q.get('wx') || Q.get('time') ? '<div style="margin-top:6px;color:#5b6878;font-size:11px">確認用の指定を反映した予報</div>' : '');
    el.style.display = 'flex';
  };
  const pull = async () => { try { const r = await fetch((window.LAB_API_BASE || '') + '/api/city', { cache: 'no-store' }); if (!r.ok) throw r.status; draw(await r.json()); } catch (_) { el.style.display = 'none'; } };
  pull(); setInterval(pull, 600000);
  return el;
}

// 自己検査：node lab/core/weather-widget.js
if (typeof process !== 'undefined' && import.meta.url === `file://${process.argv[1]}`) {
  const ok = (c, m) => { if (!c) { console.error('NG', m); process.exit(1); } };
  const w = { am: 'rain', pm: 'clear', tmax: 10, tmin: 2 }, d = new Date(2026, 11, 7, 14, 0);
  ok(tempAt(w, d) === 10 && tempAt(w, new Date(2026, 11, 7, 6, 48)) <= 2.1, '14 時に最高、日の出に最低');
  const q = s => new URLSearchParams(s);
  ok(current({ weather: w }, q('time=09:00')).wx === 'rain' && current({ weather: w }, q('time=15:00')).wx === 'clear', '?time= で午前・午後');
  ok(current({ weather: w, now_weather: { wx: 'clear', temp: 5 } }, q('wx=snow')).wx === 'snow', '?wx= で天気を固定');
  ok(current({ weather: w }, q('time=14:00')).feel === 'cold' && current({ weather: { am: 'clear' } }, q('')).temp === undefined, '項目が無いときは気温を出さない');
  ok(days({ date: '2026-12-07', weather: w, forecast: [{ date: '2026-12-08', weather: w }] }).length === 2 && days({ date: '2026-12-07', forecast: [{ date: '2026-12-07', weather: w }] }).length === 1, '今日を足す');
  console.log('weather-widget selftest ok');
}
