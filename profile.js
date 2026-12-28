// 研究員のプロフィール画面（キャラクター紹介のカード一覧と、1 人分の詳しいシート）。
// 架空のキャラクター設定は lab/profiles.json から読み、実際の記録は ctx.real(id) から読む。両者は見た目を分けて表示する。
// 使い方：const P = await initProfiles(ctx); P.renderList(el); P.openProfile('claude'); P.closeProfile();
// ctx：
//   THREE                    three.js の名前空間（このモジュールは three を import しない）
//   makeFigure(id)           → { root, update(t, dt, motion), dispose? }。motion：idle・blink・breathe・wave・tilt・happy・signature。開くたびに新しく作る。
//                            dispose があれば閉じるときにそれを呼ぶ（研究所と共有の形状・材質を捨てないため）。無ければ root の下を全て破棄する
//   face(id)                 → 顔の画像の URL（無ければ頭文字の丸を出す）。任意
//   focus(id) / follow(id)   研究所のカメラを寄せる・追いかける。任意
//   openChat(id)             チャットを開く（null なら「話しかける」を出さない）
//   showActivity(id)         実際の活動を見せる。任意（無ければ「実際の記録」の節へ移る）
//   real(id)                 → 実際の記録（下の REAL_KEYS）。無い値は未取得と表示し、推測で埋めない
//   pub                      公開の画面（記録の一部を「非公開」にし、話しかける・活動を出さない）
//   canEdit                  代表のプロフィールを編集できる（非公開の画面のみ）
//   profilesUrl              既定 './profiles.json'
// real(id) の形（全て任意）：{ state, since, location, task, tasks_done, asks_done, recent:[{name, done_on}], last_ts,
//   quota_pct, registered_on, service, model, look:{silhouette, gait, origin}, state_source, chat:{can, reason}, chat_label,
//   offsite（館外にいる。会いに行く・追いかけるを無効にする）}

const STATE = { working: ['作業中', '#1a7f4b', '#e3f5ea'], idle: ['待機中', '#4a5568', '#edf0f4'], waiting_approval: ['承認待ち', '#8a5a00', '#fff3d6'],
  waiting_dependency: ['順番待ち', '#6b4fa0', '#efe9fa'], quota_wait: ['回復待ち', '#8a5a00', '#fff3d6'], error: ['異常', '#b42318', '#fde8e6'],
  manual_only: ['手動のみ', '#4a5568', '#edf0f4'], not_configured: ['未設定', '#4a5568', '#edf0f4'], unknown: ['不明', '#4a5568', '#edf0f4'],
  present: ['在室', '#1a7f4b', '#e3f5ea'], away: ['不在', '#4a5568', '#edf0f4'], show: ['演出専用', '#1f5f9e', '#e3effb'] };
const FUN = [['like', '好物', '☕'], ['weak', '弱点', '💦'], ['hobby', '趣味', '🎲'], ['skill', '特技', '⭐'], ['say', '口癖', '💬'], ['place', 'お気に入りの場所', '📍']];
const EDIT = [['nickname', 'ニックネーム', 20], ['catch', 'キャッチコピー', 40], ['title', '所属・役職', 40], ['intro', '自己紹介', 300, 1], ['personality', '性格', 300, 1],
  ['like', '好物', 80], ['weak', '弱点', 80], ['hobby', '趣味', 80], ['skill', '特技', 80], ['say', '口癖', 80], ['place', 'お気に入りの場所', 80]];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const NA = '<span class="pf-na">未取得</span>', PRIV = '<span class="pf-na">非公開</span>';
const jst = (t = Date.now()) => new Date(t + 9 * 3600e3);   // 表示は日本時間（端末の時差に左右されない）

// 今日のひとこと：実際の状態と日本時間の時刻で台詞の束を選び、id と「日付・時」で 1 つに決める（同じ 1 時間は変わらない）
export function pickLine(id, P, r = {}, t = Date.now()) {
  const L = P?.lines || {}, h = jst(t).getUTCHours(), st = r.state;
  const tod = h >= 5 && h < 10 ? 'morning' : h >= 22 || h < 5 ? 'night' : null;
  let key = id === 'dot' ? (tod || ['enter', 'idle', 'leave'][h % 3])
    : st && st !== 'idle' && st !== 'unknown' && st !== 'away' && L[st] ? st
    : r.quota_pct != null && r.quota_pct < 20 && L.low_quota ? 'low_quota'
    : st === 'present' && L.working ? 'working' : tod && L[tod] ? tod : 'idle';
  const pool = L[key] || L.idle || [P?.say].filter(Boolean);
  if (!pool.length) return '';
  const seed = `${id}:${jst(t).toISOString().slice(0, 13)}`;
  let x = 0; for (const c of seed) x = (x * 31 + c.charCodeAt(0)) >>> 0;
  return pool[x % pool.length];
}

const CSS = `
.pf-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px;margin:0;padding:0;list-style:none}
.pf-card{display:flex;gap:10px;align-items:center;width:100%;min-height:72px;padding:10px 12px;border:1px solid #e3e6ea;border-radius:14px;background:var(--bg);color:#1d232b;font:inherit;text-align:left;cursor:pointer}
.pf-card:hover,.pf-card:focus-visible{border-color:var(--ac);outline:none;box-shadow:0 0 0 2px var(--ac)}
.pf-face{flex:none;width:52px;height:52px;border-radius:50%;background:#fff;border:2px solid var(--ac);object-fit:cover;display:grid;place-items:center;font-weight:700;color:var(--ac);font-size:20px}
.pf-cn{min-width:0;flex:1}.pf-cn b{font-size:15px;color:var(--ac)}.pf-cn small{color:#56606b;margin-left:6px;font-size:12px}
.pf-cn p{margin:2px 0 4px;font-size:13px;color:#2b333d;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pf-chip{display:inline-block;padding:1px 8px;border-radius:99px;font-size:12px;font-weight:600;color:var(--fg);background:var(--cb)}
.pf-scrim{position:fixed;inset:0;background:rgba(20,24,30,.28);z-index:60;opacity:0;transition:opacity .2s}
.pf-scrim.on{opacity:1}
.pf-sheet{position:fixed;z-index:61;background:#fff;color:#1d232b;box-shadow:0 8px 40px rgba(0,0,0,.22);display:flex;flex-direction:column;transition:transform .25s ease;
  top:0;right:0;bottom:0;width:min(440px,100vw);transform:translateX(105%);font:14px/1.6 system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif}
.pf-sheet.on{transform:none}
.pf-sheet.mob{top:auto;left:0;width:auto;max-height:90vh;border-radius:18px 18px 0 0;transform:translateY(105%)}
.pf-sheet.mob.on{transform:none}
@media (prefers-reduced-motion:reduce){.pf-sheet,.pf-scrim{transition:none}}
.pf-top{display:flex;align-items:center;gap:8px;padding:8px 10px 6px 14px;border-bottom:1px solid #eef0f3}
.pf-top h2{flex:1;margin:0;font-size:17px;color:var(--ac)}.pf-top h2 small{color:#56606b;font-size:12px;font-weight:500;margin-left:6px}
.pf-x{width:44px;height:44px;border:0;border-radius:50%;background:#f2f4f6;font-size:20px;cursor:pointer;color:#333}
.pf-body{overflow-y:auto;overscroll-behavior:contain;padding:0 16px 24px}
.pf-hero{margin:0 -16px;padding:8px 16px 12px;background:var(--bg)}
.pf-stage{position:relative;height:250px}.pf-sheet.mob .pf-stage{height:200px}
.pf-stage canvas{width:100%;height:100%;display:block;touch-action:pan-y;cursor:grab;border-radius:12px}
.pf-stage .pf-msg{position:absolute;inset:0;display:grid;place-items:center;color:#56606b;font-size:13px}
.pf-rot{display:flex;gap:6px;justify-content:center;flex-wrap:wrap;margin-top:6px}
.pf-btn{min-height:36px;padding:4px 12px;border:1px solid #cfd5dc;border-radius:10px;background:#fff;color:#1d232b;font:inherit;font-size:13px;cursor:pointer}
.pf-btn[aria-pressed=true]{border-color:var(--ac);color:var(--ac);font-weight:700}
.pf-btn:disabled{color:#8a929c;background:#f4f5f7;cursor:not-allowed}
.pf-btn.pri{background:var(--ac);border-color:var(--ac);color:#fff;font-weight:700}
.pf-catch{margin:8px 0 0;font-size:18px;font-weight:700}.pf-title{margin:0;color:#4a535e;font-size:13px}
.pf-bub{position:relative;margin:12px 0 4px;padding:10px 14px;border-radius:14px;background:#fff;border:2px solid var(--ac);font-size:15px}
.pf-bub::before{content:"";position:absolute;left:22px;top:-9px;border:8px solid transparent;border-top:0;border-bottom-color:var(--ac)}
.pf-bub small{display:block;color:#56606b;font-size:11px}
.pf-acts{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:12px 0}
.pf-acts .pf-btn{min-height:44px;font-size:14px}
.pf-why{grid-column:1/-1;margin:-4px 0 0;font-size:12px;color:#56606b}
.pf-sec{margin:18px 0 0}.pf-sec h3{display:flex;align-items:center;gap:6px;margin:0 0 6px;font-size:14px;color:#2b333d}
.pf-tag{margin-left:auto;font-size:11px;font-weight:500;color:#56606b;border:1px solid #d6dbe1;border-radius:99px;padding:0 8px}
.pf-intro{margin:0;padding:10px 12px;background:var(--bg);border-radius:12px}
.pf-dl{display:grid;grid-template-columns:max-content 1fr;gap:4px 10px;margin:8px 0 0}.pf-dl dt{color:#4a535e;font-size:13px}.pf-dl dd{margin:0}
.pf-rel{margin:0;padding-left:1.2em}.pf-rel li{margin:2px 0}
.pf-gs{display:grid;grid-template-columns:max-content 1fr max-content;gap:6px 10px;align-items:center}
.pf-g{display:flex;gap:3px}.pf-g i{flex:1;height:12px;border-radius:3px;background:#e7eaee}.pf-g i.on{background:var(--ac)}
.pf-gs span:last-child{font-size:12px;color:#56606b}
.pf-note{margin:6px 0 0;font-size:12px;color:#56606b}
.pf-real{margin-top:20px;padding:12px;border:1px dashed #9aa5b1;border-radius:12px;background:#f6f8fa}
.pf-real h3{color:#1f4e79}.pf-real .pf-dl dd{font-variant-numeric:tabular-nums}
.pf-na{color:#7b8490}
.pf-tech{margin-top:14px;border:1px solid #e3e6ea;border-radius:12px;padding:0 12px}
.pf-tech summary{min-height:44px;display:flex;align-items:center;cursor:pointer;font-weight:600;color:#2b333d}
.pf-form label{display:block;margin:8px 0 2px;font-size:13px;color:#4a535e}
.pf-form input,.pf-form textarea,.pf-form select{width:100%;box-sizing:border-box;min-height:40px;padding:6px 8px;border:1px solid #cfd5dc;border-radius:8px;font:inherit}
.pf-form .row{display:grid;grid-template-columns:1fr 1fr;gap:6px 10px}
.pf-err{color:#b42318;font-size:13px}
.pf-bar{position:relative;height:10px;border-radius:3px;background:#e7eaee}.pf-bar i{position:absolute;left:0;top:0;bottom:0;border-radius:3px;background:var(--ac)}.pf-bar b{position:absolute;top:-3px;bottom:-3px;width:2px;margin-left:-1px;background:#1d2733}
.pf-hist{list-style:none;margin:6px 0 0;padding:0;font-size:12px;max-height:260px;overflow:auto}.pf-hist li{padding:4px 0 4px 8px;border-left:3px solid var(--sc);margin:2px 0}.pf-src{display:inline-block;min-width:16px;font-weight:700;color:var(--sc)}
.pf-leg{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:12px;margin:4px 0 0}.pf-leg span{color:var(--sc)}
.pf-adm{margin-top:10px;padding-top:8px;border-top:1px dashed #d6dbe1}.pf-adm .pf-btn{margin:4px 4px 0 0}
@media (pointer:coarse){.pf-btn{min-height:44px}}
.pf-sheet.pf-wide:not(.mob){width:min(760px,100vw)}.pf-two{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:start}.pf-sheet.mob .pf-two{grid-template-columns:1fr}.pf-lead{margin-top:12px}
.pf-top h2:has(.pf-face){display:flex;align-items:center;gap:10px}.pf-top h2 .pf-face{width:36px;height:36px;font-size:16px}.pf-nd{cursor:pointer}.pf-nd:hover circle,.pf-nd:focus circle{stroke-width:4}
`;

export async function initProfiles(ctx) {
  const T = ctx.THREE;
  let DATA = await fetch(ctx.profilesUrl || './profiles.json').then(r => r.json()).catch(() => ({ profiles: {} }));
  const P = () => DATA.profiles || {}, keys = () => DATA.stat_keys || ['思考力', '行動力', '慎重さ', '好奇心', 'マイペース度'];
  if (!document.getElementById('pf-css')) document.head.insertAdjacentHTML('beforeend', `<style id="pf-css">${CSS}</style>`);
  const real = id => { try { return ctx.real?.(id) || {}; } catch { return {}; } };
  const mob = () => matchMedia('(max-width:700px), (pointer:coarse)').matches;
  const vars = p => `--ac:${esc(p.accent || '#3b4a5a')};--bg:${esc(p.bg || '#f4f6f8')}`;
  const stateOf = (id, r) => id === 'dot' ? 'show' : r.state || 'unknown';
  const chip = s => { const [l, fg, cb] = STATE[s] || STATE.unknown; return `<span class="pf-chip" style="--fg:${fg};--cb:${cb}">${l}</span>`; };
  const faceHTML = (id, p) => { const u = ctx.face?.(id); return u ? `<img class="pf-face" src="${esc(u)}" alt="">` : `<span class="pf-face" aria-hidden="true">${esc((p.name || id)[0])}</span>`; };
  const days = d => { const t = Date.parse(d + 'T00:00:00+09:00'); return isNaN(t) ? null : Math.floor((Date.now() - t) / 864e5) + 1; };
  const ago = ts => { if (!ts) return null; const s = Math.max(0, Date.now() / 1000 - ts), d = jst(ts * 1000).toISOString();
    return `${d.slice(5, 10).replace('-', '/')} ${d.slice(11, 16)}（${s < 3600 ? Math.round(s / 60) + ' 分前' : s < 86400 ? Math.round(s / 3600) + ' 時間前' : Math.round(s / 86400) + ' 日前'}）`; };

  // ---- カード一覧 ----
  let listEl = null;
  function renderList(el) {
    listEl = el || listEl; if (!listEl) return;
    const h = `<ul class="pf-list">${Object.entries(P()).filter(([id]) => !(ctx.pub && id === 'human')).map(([id, p]) => { const r = real(id);
      return `<li><button type="button" class="pf-card" data-pf="${esc(id)}" style="${vars(p)}" aria-label="${esc(p.name)}のプロフィールを開く">${faceHTML(id, p)}
      <span class="pf-cn"><b>${esc(p.name)}</b><small>${esc(p.nickname || '')}</small><p>${esc(p.catch)}</p>${chip(stateOf(id, r))}</span></button></li>`; }).join('')}</ul>`;
    if (listEl._pf === h && listEl.firstElementChild?.classList.contains('pf-list')) return;   // 同じ中身なら描き直さない（キーボードの位置を保つ）
    listEl.innerHTML = listEl._pf = h;
    listEl.querySelectorAll('[data-pf]').forEach(b => b.onclick = () => openProfile(b.dataset.pf, b));
  }

  // ---- シート ----
  const scrim = document.createElement('div'); scrim.className = 'pf-scrim'; scrim.hidden = true; scrim.onclick = () => closeProfile();
  const sheet = document.createElement('section'); sheet.className = 'pf-sheet'; sheet.hidden = true; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-labelledby', 'pf-h');
  document.body.append(scrim, sheet);
  let cur = null, opener = null, V = null;   // V：肖像の描画（開いている間だけ存在する）
  addEventListener('keydown', e => { if (e.key === 'Escape' && cur) { e.stopPropagation(); closeProfile(); } }, true);   // 捕捉の段階で止め、研究所の Escape（全体表示に戻る）を起こさない

  function realSection(id, p, r) {
    if (id === 'dot') return `<section class="pf-sec pf-real" id="pf-real"><h3>🗂 実際の記録<span class="pf-tag">記録</span></h3>
      <p class="pf-note" style="margin:0">dot は受付の演出専用のキャラクターで、AI としては動いていない。そのため、実際の活動の記録は無い。</p></section>`;
    const pub = ctx.pub, d = r.registered_on ? days(r.registered_on) : null, v = (x, f = y => esc(y)) => x == null || x === '' ? NA : f(x);
    const hm = t => new Date(t * 1000).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }), L = r.shift?.last, cn = L?.counts && Object.entries(L.counts);
    const shift = r.shift === undefined ? [] : [['直近の勤務', L ? `${esc(hm(L.at))} に終了<br>${cn ? cn.map(([n, x]) => `${esc(n)} ${+x} 件`).join('、') || '終えた作業は無い' : '件数は' + NA}` : NA], ['次の勤務', typeof r.shift?.next === 'number' ? esc(hm(r.shift.next)) : NA]];   // 夜勤さん：実測の種類・件数・時刻
    const rows = id === 'human'
      ? [['現在の状態', chip(stateOf(id, r))], ['現在の居場所', v(r.location)], ['最終活動時刻', pub ? PRIV : v(ago(r.last_ts))]]
      : [['現在の状態', chip(stateOf(id, r)) + (r.since ? ` <small class="pf-na">${esc(ago(r.since))}から</small>` : '')],
         ['現在の居場所', v(r.location)], ...shift,
         ['在籍日数', d ? `${d} 日（入社 ${esc(r.registered_on)}）` : NA],
         ['現在の担当タスク', pub ? PRIV : v(r.task)],
         ['完了した仕事', pub ? PRIV : r.tasks_done == null && r.asks_done == null ? NA : `タスク ${r.tasks_done ?? 0} 件・依頼 ${r.asks_done ?? 0} 件`],
         ['最近の成果物', pub ? PRIV : r.recent?.length ? '<ul class="pf-rel">' + r.recent.map(x => `<li>${esc(x.name)}${x.done_on ? ` <small class="pf-na">${esc(x.done_on)}</small>` : ''}</li>`).join('') + '</ul>' : NA],
         ['最終活動時刻', pub ? PRIV : v(ago(r.last_ts))],
         ['利用残量', pub ? PRIV : v(r.quota_pct, x => `${Math.round(x)}%`)],
         ['関連チャット', pub ? PRIV : v(r.chat_label)]];
    return `<section class="pf-sec pf-real" id="pf-real"><h3>🗂 実際の記録<span class="pf-tag">記録</span></h3>
      <dl class="pf-dl">${rows.map(([k, x]) => `<dt>${k}</dt><dd>${x}</dd>`).join('')}</dl>
      <p class="pf-note">登録表（agents.json）とサーバーの記録から表示する。取得できない値は「未取得」と表示し、推測では埋めない。${pub ? '公開の画面では、状態・居場所・在籍日数のみを表示する。' : ''}</p></section>`;
  }

  // ---- 公開版：名前・相関図・性格の 5 角形だけを出す（2026-12-09、自己紹介の文章は出さない） ----
  const TR = [['curiosity', '好奇心'], ['activity', '行動力'], ['caution', '慎重さ'], ['sociability', '社交性'], ['mypace', 'マイペース度']];
  let PUBD = null;
  const pubData = () => PUBD ||= fetch((window.LAB_API_BASE || '') + '/api/persona-public').then(r => r.ok ? r.json() : null).catch(() => null);
  const intro2 = t => (String(t || '').match(/[^。！!？?]+[。！!？?]*/g) || []).slice(0, 2).join('').trim();   // 自己紹介は先頭 2 文だけ
  function pubHtml(id) {
    const p = P()[id] || {};
    return `<div class="pf-top"><h2 id="pf-h">${faceHTML(id, p)}${esc(p.name || id)}</h2><button type="button" class="pf-x" data-a="close" aria-label="閉じる">✕</button></div>
    <div class="pf-body">${intro2(p.intro) ? `<p class="pf-intro pf-lead">${esc(intro2(p.intro))}</p>` : ''}<div class="pf-two"><section class="pf-sec"><h3>🤝 現在の相関図</h3><div id="pf-net"><p class="pf-note">読み込んでいます…</p></div></section>
      <section class="pf-sec"><h3>📊 ステータス</h3><div id="pf-radar"><p class="pf-note">読み込んでいます…</p></div></section></div></div>`;
  }
  function netSvg(id, d) {
    const ac = P()[id]?.accent || '#5b5fc7', m = {};
    for (const [k, v] of Object.entries(d.rel || {})) { const [a, b] = k.split('>'), o = a === id ? b : b === id ? a : null;
      if (o && P()[o]) (m[o] ||= []).push(v.fam); }
    const os = Object.entries(m).map(([o, f]) => [o, f.reduce((a, b) => a + b, 0) / f.length]).sort((a, b) => b[1] - a[1]);
    if (!os.length) return '<p class="pf-note">休憩中の会話の記録がまだない</p>';
    const W = 320, H = 280, cx = W / 2, cy = H / 2 - 4, R = 100, node = (k, x, y, r) => { const u = ctx.face?.(k), n = P()[k]?.name || k;
      return `<g${k === id ? '' : ` class="pf-nd" data-go="${esc(k)}" role="button" tabindex="0" aria-label="${esc(n)}のプロフィールを開く"`}><clipPath id="c-${esc(k)}"><circle cx="${x}" cy="${y}" r="${r}"/></clipPath>
        <circle cx="${x}" cy="${y}" r="${r + 2}" fill="#fff" stroke="${esc(P()[k]?.accent || '#999')}" stroke-width="2"/>
        ${u ? `<image href="${esc(u)}" x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" clip-path="url(#c-${esc(k)})" preserveAspectRatio="xMidYMid slice"/>` : `<text x="${x}" y="${y + 5}" text-anchor="middle" font-size="14">${esc(n[0])}</text>`}
        <text x="${x}" y="${y + r + 14}" text-anchor="middle" font-size="11" fill="#333">${esc(n)}</text></g>`; };
    const pts = os.map(([o, f], i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / os.length; return [o, f, cx + R * Math.cos(a), cy + R * Math.sin(a)]; });
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:360px;display:block;margin:auto" role="img" aria-label="${esc(P()[id]?.name || id)}と研究員の親しさ。線が太いほど親しい">
      ${pts.map(([o, f, x, y]) => `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="${esc(ac)}" stroke-linecap="round" stroke-width="${(1 + 7 * f).toFixed(1)}" stroke-opacity="${(0.35 + 0.6 * f).toFixed(2)}"><title>親しさ ${Math.round(f * 100)}</title></line>`).join('')}
      ${pts.map(([o, , x, y]) => node(o, x, y, 18)).join('')}${node(id, cx, cy, 24)}</svg>
      <p class="pf-leg" style="justify-content:center"><span style="color:#555"><svg width="28" height="8"><line x1="0" y1="4" x2="28" y2="4" stroke="${esc(ac)}" stroke-width="1.5" stroke-opacity=".4"/></svg> 浅い</span>
        <span style="color:#555"><svg width="28" height="8"><line x1="0" y1="4" x2="28" y2="4" stroke="${esc(ac)}" stroke-width="7" stroke-opacity=".95"/></svg> 親しい</span></p>`;
  }
  // 実績の 5 項目（public.py の public_facts：直近 7 日の実際の記録）。外周は研究員のうちの最大。実績の無い人（代表・受付）は性格の値で描く
  const FX = [['work_h', '稼働時間', 'h'], ['days', '稼働日数', '日'], ['msgs', '発言', '件'], ['asks', '依頼の対応', '件'], ['subs', 'サブエージェント', '件']];
  function radarSvg(id, d) {
    const f = d.facts?.[id];
    if (f) { const mx = Object.fromEntries(FX.map(([k]) => [k, Math.max(1e-9, ...Object.values(d.facts).map(x => x[k] || 0))]));
      return radarDraw(id, FX.map(([k, l, u]) => [l, (f[k] || 0) / mx[k], `${f[k] || 0} ${u}`]))
        + `<p class="pf-note" style="text-align:center">直近 ${d.facts_days || 7} 日の実際の記録。外周＝研究員のうちの最大</p>`; }
    const v = d.chars?.[id]; if (!v) return '<p class="pf-note">値がまだない</p>';
    return radarDraw(id, TR.map(([k, l]) => [l, v[k] || 0, Math.round((v[k] || 0) * 100)])) + '<p class="pf-note" style="text-align:center">性格の値（0〜100）</p>';
  }
  function radarDraw(id, ax) {
    const ac = P()[id]?.accent || '#5b5fc7', W = 300, H = 250, cx = W / 2, cy = 128, R = 84, n = ax.length;
    const pt = (i, r) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
    const poly = r => ax.map((_, i) => pt(i, typeof r === 'function' ? r(i) : r).map(x => x.toFixed(1)).join(',')).join(' ');
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:340px;display:block;margin:auto" role="img" aria-label="${ax.map(([l, , t]) => `${l} ${t}`).join('、')}">
      ${[0.25, 0.5, 0.75, 1].map(r => `<polygon points="${poly(R * r)}" fill="none" stroke="#dde1e6"/>`).join('')}
      ${ax.map((_, i) => { const [x, y] = pt(i, R); return `<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="#dde1e6"/>`; }).join('')}
      <polygon points="${poly(i => R * Math.max(0.02, Math.min(1, ax[i][1])))}" fill="${esc(ac)}" fill-opacity=".28" stroke="${esc(ac)}" stroke-width="2"/>
      ${ax.map(([l, , t], i) => { const [x, y] = pt(i, R + 22); return `<text x="${x}" y="${y + 4}" text-anchor="middle" font-size="12" fill="#333">${esc(l)}<tspan x="${x}" dy="14" font-size="11" fill="#666">${esc(t)}</tspan></text>`; }).join('')}</svg>`;
  }
  async function loadPub(id) {
    const d = await pubData(); if (cur !== id) return;
    const net = sheet.querySelector('#pf-net'), rad = sheet.querySelector('#pf-radar');
    if (!d) { net.innerHTML = rad.innerHTML = '<p class="pf-note">いまは取得できない</p>'; PUBD = null; return; }
    net.innerHTML = netSvg(id, d); rad.innerHTML = radarSvg(id, d);
    net.querySelectorAll('[data-go]').forEach(g => { g.onclick = () => openProfile(g.dataset.go, opener); g.onkeydown = e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), g.onclick()); });
  }

  function html(id) {
    if (ctx.pub) return pubHtml(id);
    const p = P()[id] || {}, r = real(id), st = p.stats || {}, line = pickLine(id, p, r), L = r.look || {};
    const d = r.registered_on ? days(r.registered_on) : null, chat = r.chat || {};
    const talk = ctx.pub || !ctx.openChat || id === 'human' ? null
      : id === 'dot' ? [false, '演出専用のため話しかけられない'] : chat.can ? [true] : [false, chat.reason || 'この研究員には直接依頼できない'];
    const acts = [['go', '🚶 会いに行く', !!ctx.focus && !r.offsite], ['follow', '👀 追いかける', !!ctx.follow && !r.offsite]]
      .concat(talk ? [['talk', '💬 話しかける', talk[0]]] : [], !ctx.pub && id !== 'dot' && id !== 'human' ? [['act', '📈 活動を見る', true]] : [], !ctx.pub && ctx.openReport && id !== 'dot' ? [['rep', '📰 日報を見る', true]] : []);
    return `<div class="pf-top"><h2 id="pf-h">${esc(p.name || id)}<small>${esc(p.nickname || '')}</small></h2><button type="button" class="pf-x" data-a="close" aria-label="閉じる">✕</button></div>
    <div class="pf-body">
      <div class="pf-hero"><div class="pf-stage" aria-label="${esc(p.name)}の 3D の模型。左右にドラッグすると回る"><canvas></canvas></div>
        <div class="pf-rot" role="group" aria-label="模型の向き">${[['0', '正面'], ['1', '横'], ['2', '後ろ']].map(([k, l]) => `<button type="button" class="pf-btn" data-rot="${k}" aria-pressed="${k === '0'}">${l}</button>`).join('')}
          <button type="button" class="pf-btn" data-a="motion">✨ モーションを見る</button></div>
        <p class="pf-catch">${esc(p.catch)}</p><p class="pf-title">${esc(p.title || '')}</p>
        <div class="pf-bub"><small>今日のひとこと ・ ${chip(stateOf(id, r))}</small>${esc(line)}</div></div>
      <div class="pf-acts">${acts.map(([a, l, ok]) => `<button type="button" class="pf-btn${a === 'go' ? ' pri' : ''}" data-a="${a}"${ok ? '' : ' disabled'}>${l}</button>`).join('')}
        ${talk && !talk[0] ? `<p class="pf-why">💬 ${esc(talk[1])}</p>` : ''}${r.offsite ? '<p class="pf-why">🚪 いまは館外にいるため、会いに行けない</p>' : ''}</div>
      ${id === 'human' && ctx.canEdit ? '<button type="button" class="pf-btn" data-a="edit" style="width:100%;min-height:44px">✏️ プロフィールを編集する</button><div id="pf-edit"></div>' : ''}
      <section class="pf-sec"><h3>🗨 自己紹介<span class="pf-tag">キャラクター設定（架空）</span></h3><p class="pf-intro">${esc(p.intro)}</p>
        <dl class="pf-dl"><dt>🙂 性格</dt><dd>${esc(p.personality)}</dd>${FUN.filter(([k]) => p[k]).map(([k, l, i]) => `<dt>${i} ${l}</dt><dd>${esc(p[k])}</dd>`).join('')}</dl></section>
      ${p.relations?.length ? `<section class="pf-sec"><h3>🤝 研究所のなかま</h3><ul class="pf-rel">${p.relations.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>` : ''}
      ${id !== 'human' && id !== 'dot' ? `<section class="pf-sec"><h3>🎉 入社日</h3><p style="margin:0">${d ? `${esc(r.registered_on)} 入社・在籍 ${d} 日` : NA}</p></section>` : ''}
      <section class="pf-sec"><h3>📊 ステータス<span class="pf-tag">キャラクター設定（架空）</span></h3>
        <div class="pf-gs">${keys().map(k => { const n = Math.max(0, Math.min(5, st[k] | 0));
          return `<span>${esc(k)}</span><span class="pf-g" role="img" aria-label="${esc(k)} 5 段階中 ${n}">${'<i class="on"></i>'.repeat(n)}${'<i></i>'.repeat(5 - n)}</span><span>${n}/5</span>`; }).join('')}</div>
        <p class="pf-note">※ ${esc(DATA.stat_note || '架空のキャラクター設定。実際の AI の性能評価ではない')}</p></section>
      ${ctx.pub || id === 'human' ? '' : '<section class="pf-sec" id="pf-social"><h3>🤝 交友と最近の会話<span class="pf-tag">生活（架空）</span></h3><p class="pf-note" style="margin:0">読み込んでいます…</p></section>'}
      ${ctx.pub || id !== 'human' ? '' : '<section class="pf-sec" id="pf-req" aria-live="polite"><h3>🏗 施設の申請（増築・フロア拡張・投書箱）</h3><p class="pf-note" style="margin:0">読み込んでいます…</p></section>'}
      ${ctx.pub ? '' : '<section class="pf-sec" id="pf-persona" aria-live="polite"><h3>🎭 キャラクターの設定（架空）</h3><p class="pf-note" style="margin:0">読み込んでいます…</p></section>'}
      ${realSection(id, p, r)}
      <details class="pf-tech"><summary>🔧 技術情報</summary><dl class="pf-dl" style="margin:0 0 12px">${id === 'dot'
        ? '<dt>中身の AI</dt><dd>無し（研究所の受付の演出専用。AI は動いていない）</dd>'
        : id === 'human' ? '<dt>中身</dt><dd>人（研究所の代表）</dd>'
        : [['モデル・サービス', [r.service, r.model].filter(Boolean).join('・')], ['見た目', L.silhouette], ['歩き方', L.gait], ['造形の由来', L.origin], ['状態の判定元', r.state_source]]
          .map(([k, x]) => `<dt>${k}</dt><dd>${x ? esc(x) : NA}</dd>`).join('')}</dl></details>
    </div>`;
  }

  function openProfile(id, from) {
    if (!P()[id]) return;
    if (cur) stopView();
    cur = id; opener = from || document.activeElement;
    const p = P()[id], m = mob();
    sheet.className = 'pf-sheet' + (m ? ' mob' : '') + (ctx.pub ? ' pf-wide' : ''); sheet.setAttribute('style', vars(p)); sheet.setAttribute('aria-modal', m ? 'true' : 'false');
    sheet.innerHTML = html(id); sheet.hidden = false; scrim.hidden = !m;
    requestAnimationFrame(() => { sheet.classList.add('on'); scrim.classList.add('on'); });
    sheet.querySelector('.pf-x').focus({ preventScroll: true });
    sheet.onclick = e => { const b = e.target.closest('button'); if (!b || b.disabled) return;
      if (b.dataset.pa) return personaAct(id, b.dataset.pa);
      if (b.dataset.pq) return reqAct(...b.dataset.pq.split(':'));
      if (b.dataset.rot) { V && (V.yawT = +b.dataset.rot * Math.PI / 2); sheet.querySelectorAll('[data-rot]').forEach(x => x.setAttribute('aria-pressed', x === b)); return; }
      const a = b.dataset.a;
      if (a === 'close') closeProfile();
      else if (a === 'motion') V && (V.sig = V.t + 2.4);
      else if (a === 'go' || a === 'follow') { (a === 'go' ? ctx.focus : ctx.follow)?.(id); if (mob()) closeProfile(); }
      else if (a === 'talk') { ctx.openChat?.(id); closeProfile(); }
      else if (a === 'act') { if (ctx.showActivity) { ctx.showActivity(id); if (mob()) closeProfile(); } else sheet.querySelector('#pf-real')?.scrollIntoView({ behavior: 'smooth' }); }
      else if (a === 'rep') ctx.openReport?.(id);
      else if (a === 'edit') editForm(); };
    if (ctx.pub) return loadPub(id);
    startView(id); { loadPersona(id); loadSocial(id); if (id === 'human') loadReq(); }
  }

  function closeProfile() {
    if (!cur) return;
    stopView(); cur = null;
    sheet.classList.remove('on'); scrim.classList.remove('on');
    setTimeout(() => { if (!cur) { sheet.hidden = scrim.hidden = true; sheet.innerHTML = ''; } }, 260);
    opener?.focus?.({ preventScroll: true });
  }

  // ---- 3D の肖像：シートを開いている間だけ、選んだ 1 人だけを、専用の小さな WebGLRenderer で描く ----
  function startView(id) {
    const cv = sheet.querySelector('.pf-stage canvas'), stage = cv.parentElement, p = P()[id];
    let fig, ren;
    try { fig = ctx.makeFigure(id); ren = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); }
    catch (e) { console.warn('profile figure', e); stage.insertAdjacentHTML('beforeend', '<div class="pf-msg">模型を表示できない</div>'); fig?.root && dispose(fig.root); return; }
    ren.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); ren.outputColorSpace = T.SRGBColorSpace;
    const scene = new T.Scene(), pivot = new T.Group(), cam = new T.PerspectiveCamera(28, 1, 0.01, 100);
    scene.add(new T.HemisphereLight(0xffffff, 0xd9dee5, 2.4));
    const sun = new T.DirectionalLight(0xffffff, 1.8); sun.position.set(2, 4, 3); scene.add(sun);
    pivot.add(fig.root); scene.add(pivot);
    try { fig.update(0, 1, 'idle'); } catch { }   // 姿勢を落ち着かせてから大きさを測る
    const bb = visBox(fig.root), sz = bb.getSize(new T.Vector3()), c = bb.getCenter(new T.Vector3());
    fig.root.position.x -= c.x; fig.root.position.z -= c.z; fig.root.position.y -= bb.min.y;
    const shadow = new T.Mesh(new T.CircleGeometry(Math.max(sz.x, sz.z) * 0.6, 24), new T.MeshBasicMaterial({ color: p.accent || 0x888888, transparent: true, opacity: 0.18 }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.001; scene.add(shadow);
    const H = Math.max(sz.y, sz.x * 0.8), aim = new T.Vector3(0, sz.y * 0.5, 0);
    const fit = () => { const w = stage.clientWidth || 300, h = stage.clientHeight || 240; ren.setSize(w, h, false); cam.aspect = w / h;
      const dist = (H * 0.78) / Math.tan(cam.fov * Math.PI / 360) / Math.min(1, cam.aspect);
      cam.position.set(0, aim.y + H * 0.18, dist); cam.lookAt(aim); cam.updateProjectionMatrix(); };
    const ro = new ResizeObserver(fit); ro.observe(stage); fit();
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    V = { t: 0, yaw: 0, yawT: 0, sig: -1, raf: 0, last: performance.now(), ren, ro, fig, scene };
    let drag = null;
    cv.onpointerdown = e => { drag = { x: e.clientX, y: V.yawT }; cv.setPointerCapture(e.pointerId); cv.style.cursor = 'grabbing'; };
    cv.onpointermove = e => { if (drag) V.yaw = V.yawT = drag.y + (e.clientX - drag.x) * 0.012; };
    cv.onpointerup = cv.onpointercancel = () => { drag = null; cv.style.cursor = ''; };
    const frame = now => {
      V.raf = 0; if (!V || document.hidden) return;
      const dt = Math.min(0.05, (now - V.last) / 1000); V.last = now; V.t += dt;
      V.yaw += (V.yawT - V.yaw) * Math.min(1, dt * 8); pivot.rotation.y = V.yaw;
      const motion = V.t < V.sig ? 'signature' : reduce ? 'idle' : p.idle_motion || 'idle';
      try { fig.update(V.t, dt, motion); } catch (e) { console.warn('profile motion', e); }
      ren.render(scene, cam); V.raf = requestAnimationFrame(frame); };
    V.wake = () => { if (V && !V.raf && !document.hidden) { V.last = performance.now(); V.raf = requestAnimationFrame(frame); } };
    document.addEventListener('visibilitychange', V.wake);
    V.wake();
  }
  function visBox(root) {   // 見えている部品だけの外接箱（隠した小物で写りが小さくならないように）
    root.updateMatrixWorld(true); const bb = new T.Box3(), tmp = new T.Box3();
    root.traverse(m => { if (!m.isMesh) return; for (let o = m; o; o = o.parent) if (!o.visible) return; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); bb.union(tmp.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld)); });
    return bb.isEmpty() ? new T.Box3().setFromObject(root) : bb; }
  function dispose(o) { o.traverse(x => { x.geometry?.dispose(); [].concat(x.material || []).forEach(m => m.dispose()); }); }
  function stopView() {
    if (!V) return;
    const v = V; V = null;
    cancelAnimationFrame(v.raf); document.removeEventListener('visibilitychange', v.wake); v.ro.disconnect();
    if (v.fig.dispose) { v.fig.root.removeFromParent(); try { v.fig.dispose(); } catch (e) { console.warn('profile dispose', e); } }
    dispose(v.scene); v.ren.dispose(); v.ren.forceContextLoss();
  }

  // ---- ペルソナ（LAB-SPEC-persona.md 10.8。非公開の画面のみ）：GET /api/persona?id= を読み、管理の操作は POST /api/persona に送る ----
  const SRC = { initial: ['○', '初期設定', '#6b7785'], rule: ['⚙', '規則による更新', '#1f6fb2'], self: ['★', '本人の振り返り', '#7a4fb0'], editor: ['✎', '代表の編集', '#b45f06'], proposal: ['✓', '承認された提案', '#1a7f4b'] };
  const LISTS = { hobbies: '趣味', fav_food: '好物', fav_places: '好きな場所' }, TXT = { intro: '自己紹介', say: 'ひとこと' };
  let PN = null, PL = null;
  async function placeNames() { if (PL) return PL; PL = {};   // 場所の id → 名前（life-data.json の places、layout.json の休憩の場所）
    const [l, y] = await Promise.all(['./life-data.json', './layout.json'].map(u => fetch(u).then(r => r.json()).catch(() => ({}))));
    for (const s of y.rest_spots?.spots || []) PL[s.id] = s.kind; for (const [k, v] of Object.entries(l.places || {})) if (v.name) PL[k] = v.name; return PL; }
  async function loadSocial(id) { const el = sheet.querySelector('#pf-social'); if (!el) return;   // 交友と最近の生活の会話（lab/core/social.js、LAB-SPEC-social.md）
    try { const h = await (await import('./core/social.js')).profileHtml(id); if (cur !== id) return; if (h) el.querySelector('.pf-note').outerHTML = h; else el.remove(); } catch { el.remove(); } }
  // 施設の申請（city.py の seat_requests と投書箱の facility の提案）。部署 → 施設管理課 → 代表の承認 → 工事 → 開業式。承認は POST /api/persona の approve・reject
  const RQ = { proposed: '審査中（代表の承認待ち）', approved: '工事中', applied: '開業', rejected: '却下' };
  async function loadReq(msg = '') { const el = sheet.querySelector('#pf-req'); if (!el) return;
    try { const d = await (await fetch('/api/persona', { cache: 'no-store' })).json(), rs = (d.proposals || []).filter(r => r.kind === 'facility').slice(-12).reverse(); if (cur !== 'human') return;
      el.innerHTML = `<h3>🏗 施設の申請（増築・フロア拡張・投書箱）</h3><p class="pf-note">席が在籍より少ない部署は、施設管理課へ自動で申請する。工事は代表が承認した後だけ始まる。</p>
        <ul class="pf-hist">${rs.map(r => `<li><small class="pf-na">${esc(r.date || '')}・${esc(r.target?.dept ? `${r.target.dept} → ${r.target.to}` : P()[r.cid]?.name || r.cid)}</small> ${esc(r.text || '')}<br><b>${esc(RQ[r.status] || r.status)}</b>${ctx.canEdit && r.status === 'proposed' ? ` <button type="button" class="pf-btn pri" data-pq="approve:${esc(r.pid)}">✓ 承認する</button><button type="button" class="pf-btn" data-pq="reject:${esc(r.pid)}">✕ 却下する</button>` : ''}</li>`).join('') || '<li>—</li>'}</ul><p class="pf-err" role="alert">${esc(msg)}</p>`; }
    catch { el.remove(); } }
  async function reqAct(op, pid) { try { const r = await fetch('/api/persona', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ op, pid }) }), j = await r.json().catch(() => ({}));
      await loadReq(r.ok ? (op === 'approve' ? '承認した。工事が始まる。' : '却下した。') : `できなかった：${j.error || r.status}`); } catch (x) { await loadReq(`できなかった：${x.message}`); } }
  async function loadPersona(id, msg = '') { const el = sheet.querySelector('#pf-persona'); if (!el) return;
    try { const r = await fetch('/api/persona?id=' + encodeURIComponent(id), { cache: 'no-store' }); if (!r.ok) { el.remove(); return; }
      const d = await r.json(); await placeNames(); if (cur !== id) return; const sel = PN?.id === id ? PN.sel : null; PN = d; PN.sel = sel; el.innerHTML = personaHTML(d, msg); fillEdit(); }
    catch { el.remove(); } }
  const pathLabel = (d, k) => k.startsWith('traits.') ? d.traits[k.slice(7)] || k : k.startsWith('locked.') ? '固定：' + pathLabel(d, k.slice(7)) : LISTS[k] || TXT[k] || ({ auto: '自動の変化', reflection: '本人の振り返り', '*': '全体' })[k] || k;
  const short = v => v == null ? '—' : typeof v === 'number' ? (Math.round(v * 100) / 100).toString() : typeof v === 'boolean' ? (v ? 'オン' : 'オフ')
    : Array.isArray(v) ? v.map(x => x?.name ?? PL?.[x] ?? x).join('、') : typeof v === 'object' ? Object.keys(v).join('・') : String(v).slice(0, 40);
  function personaHTML(d, msg) { const c = d.char, cu = c.current, lk = new Set(c.locked || []), key = k => lk.has(k) ? ' <span title="固定中（規則では変えない）" aria-label="固定中">🔑</span>' : '', who = x => P()[x]?.name || x;
    const tr = Object.entries(d.traits).map(([k, l]) => { const v = cu.traits?.[k] ?? 0, v0 = c.initial?.traits?.[k];
      return `<span>${esc(l)}${key('traits.' + k)}</span><span class="pf-bar" role="img" aria-label="${esc(l)} ${v.toFixed(2)}（初期値 ${v0 == null ? '不明' : v0.toFixed(2)}）"><i style="width:${v * 100}%"></i>${v0 == null ? '' : `<b style="left:${v0 * 100}%"></b>`}</span><span>${v.toFixed(2)}</span>`; }).join('');
    const hob = (cu.hobbies || []).map(h => esc(h.name) + (h.status === 'dormant' ? '<small class="pf-na">（最近は控えめ）</small>' : '')).join('、');
    const hist = (c.history || []).slice(-40).reverse().map(h => { const [sy, lb, col] = SRC[h.src] || ['・', h.src, '#6b7785'];
      return `<li style="--sc:${col}"><span class="pf-src" title="${esc(lb)}" aria-label="${esc(lb)}">${sy}</span><small class="pf-na">${esc(h.date || '')}</small> ${esc(pathLabel(d, h.path))}${h.path === '*' ? '' : `：${esc(short(h.from))} → ${esc(short(h.to))}`}<div class="pf-na">${esc(h.reason || '')}${h.src === 'rule' ? `（${esc(h.note || '本人の振り返りではない')}）` : ''}</div></li>`; }).join('');
    const paths = [...Object.keys(TXT), ...Object.keys(LISTS), ...Object.keys(d.traits).map(k => 'traits.' + k)];
    const adm = ctx.canEdit ? `<div class="pf-adm"><h4 style="margin:0 0 4px;font-size:13px">🛠 管理（代表のみ。変更は履歴に「代表の編集」として残る）</h4>
      <div class="pf-form"><label for="pf-pp">項目</label><select id="pf-pp" data-pe="path">${paths.map(k => `<option value="${k}"${k === PN.sel ? ' selected' : ''}>${esc(pathLabel(d, k))}${lk.has(k) ? '（固定中）' : ''}</option>`).join('')}</select>
        <label for="pf-pv">新しい値（一覧は「、」で区切る。性格の値は 0〜1）</label><input id="pf-pv" data-pe="value"><label for="pf-pr">理由（任意）</label><input id="pf-pr" data-pe="reason" maxlength="80"></div>
      <button type="button" class="pf-btn pri" data-pa="edit">✎ 編集を保存する</button><button type="button" class="pf-btn" data-pa="lock">🔑 この項目を固定・解除する</button>
      <button type="button" class="pf-btn" data-pa="auto" aria-pressed="${!!c.auto}"${c.kind === 'human' || c.id === 'human' ? ' disabled' : ''}>⚙ 自動の変化：${c.auto ? 'オン → オフにする' : 'オフ → オンにする'}</button>
      ${(c.versions || []).length ? `<div class="pf-form"><label for="pf-pver">過去の版</label><select id="pf-pver" data-pe="ver">${c.versions.slice().reverse().map(v => `<option value="${esc(v.id)}">${esc(v.id)}　${esc(v.date || '')}　${esc(v.label || '')}</option>`).join('')}</select></div><button type="button" class="pf-btn" data-pa="revert">↩ この版へ戻す</button>` : '<p class="pf-note">過去の版はまだ無い（編集の前に自動で保存される）。</p>'}
      <p class="pf-err" role="alert">${esc(msg)}</p></div>` : '';
    return `<h3>🎭 キャラクターの設定（架空）<span class="pf-tag">ペルソナ</span></h3>
      <p class="pf-intro">${esc(cu.intro || '')}${key('intro')}</p>
      <div class="pf-gs">${tr}</div><p class="pf-note">棒＝現在の値（0〜1）、黒い線＝初期値。🔑＝固定中（規則では変えない）。</p>
      <dl class="pf-dl"><dt>🎲 趣味${key('hobbies')}</dt><dd>${hob || '—'}</dd><dt>🍙 好物${key('fav_food')}</dt><dd>${esc((cu.fav_food || []).join('、') || '—')}</dd>
        <dt>📍 好きな場所${key('fav_places')}</dt><dd>${esc((cu.fav_places || []).map(x => PL[x] || x).join('、') || '—')}</dd>
        <dt>🤝 関係</dt><dd>${(c.relations || []).length ? c.relations.map(r => `${esc(who(r.with))}：${esc(r.label)}${r.count ? `（${r.count} 回）` : ''}`).join('<br>') : '—'}</dd>
        <dt>💭 振り返り</dt><dd>${esc(c.reflection_status || '—')}</dd><dt>⚙ 自動の変化</dt><dd>${c.auto ? 'オン' : 'オフ'}（全体：${d.config?.auto ? 'オン' : 'オフ'}）</dd></dl>
      <details><summary>🕘 変更の履歴（新しい順、${Math.min(40, (c.history || []).length)} 件）</summary>
        <div class="pf-leg">${Object.values(SRC).map(([sy, lb, col]) => `<span style="--sc:${col}"><b>${sy}</b> ${lb}</span>`).join('')}</div><ul class="pf-hist">${hist || '<li>—</li>'}</ul></details>${adm}`; }
  function fillEdit() { const el = sheet.querySelector('#pf-persona'), s = el?.querySelector('[data-pe=path]'); if (!s) return;
    const put = () => { PN.sel = s.value; const k = s.value, cu = PN.char.current, v = k.startsWith('traits.') ? cu.traits?.[k.slice(7)] : cu[k];
      el.querySelector('[data-pe=value]').value = Array.isArray(v) ? v.map(x => x?.name ?? x).join('、') : v ?? ''; };
    s.onchange = put; put(); }
  async function personaAct(id, a) { const el = sheet.querySelector('#pf-persona'); if (!el || !PN) return; const g = k => el.querySelector(`[data-pe=${k}]`)?.value ?? '', c = PN.char, path = g('path'), err = el.querySelector('.pf-err');
    const val = () => { const v = g('value').trim(); return path.startsWith('traits.') ? Number(v) : LISTS[path] ? v.split(/[、,，]\s*/).map(x => x.trim()).filter(Boolean) : v; };
    const body = a === 'edit' ? { op: 'edit', id, path, value: val(), reason: g('reason') || '代表の編集' } : a === 'lock' ? { op: 'lock', id, path, on: !(c.locked || []).includes(path) }
      : a === 'auto' ? { op: 'auto', id, on: !c.auto } : a === 'revert' && g('ver') ? { op: 'revert', id, version: g('ver') } : null;
    if (!body) return; err.textContent = '送っています…';
    try { const r = await fetch('/api/persona', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), j = await r.json().catch(() => ({}));
      if (!r.ok) { err.textContent = `できなかった：${j.error || r.status}`; return; } await loadPersona(id, '反映した。'); }
    catch (x) { err.textContent = `できなかった：${x.message}`; } }

  // ---- 代表のプロフィールの編集（非公開の画面のみ。サーバーが項目・文字数・能力値を確かめる） ----
  function editForm() {
    const box = sheet.querySelector('#pf-edit'); if (!box) return;
    if (box.innerHTML) { box.innerHTML = ''; return; }
    const h = P().human || {}, st = h.stats || {}, rel = h.relations || [];
    box.innerHTML = `<form class="pf-form pf-sec"><h3>✏️ プロフィールの編集<span class="pf-tag">キャラクター設定（架空）</span></h3>
      ${EDIT.map(([k, l, n, ta]) => `<label for="pf-${k}">${l}（${n} 字まで）</label>${ta ? `<textarea id="pf-${k}" name="${k}" maxlength="${n}" rows="3">${esc(h[k])}</textarea>` : `<input id="pf-${k}" name="${k}" maxlength="${n}" value="${esc(h[k])}">`}`).join('')}
      <label>研究所のなかま（3 行まで、各 60 字まで）</label>${[0, 1, 2].map(i => `<input name="rel" maxlength="60" aria-label="なかま ${i + 1}" value="${esc(rel[i])}" style="margin-bottom:4px">`).join('')}
      <label>ステータス（1〜5）</label><div class="row">${keys().map(k => `<label style="margin:0">${esc(k)}<select name="st:${esc(k)}">${[1, 2, 3, 4, 5].map(n => `<option${(st[k] | 0) === n ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`).join('')}</div>
      <p class="pf-note">公開の画面にも表示されるため、実名と研究の中身は書かない。</p><p class="pf-err" role="alert"></p>
      <div class="pf-acts"><button type="button" class="pf-btn" data-a="edit">やめる</button><button class="pf-btn pri">保存する</button></div></form>`;
    const f = box.querySelector('form');
    f.onsubmit = async e => { e.preventDefault();
      const fd = new FormData(f), body = { relations: fd.getAll('rel').map(String).filter(s => s.trim()), stats: {} };
      for (const [k] of EDIT) body[k] = String(fd.get(k) || '');
      for (const k of keys()) body.stats[k] = +fd.get('st:' + k);
      const err = f.querySelector('.pf-err'); err.textContent = '保存しています…';
      try { const r = await fetch('/api/profile', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), j = await r.json().catch(() => ({}));
        if (!r.ok) { err.textContent = `保存できなかった：${j.error || r.status}`; return; }
        DATA.profiles.human = j.human; renderList(); openProfile('human', opener);
      } catch (x) { err.textContent = `保存できなかった：${x.message}`; } };
  }

  return { openProfile, closeProfile, renderList, refresh: () => { renderList(); }, get profiles() { return P(); }, has: id => !!P()[id], get current() { return cur; }, pickLine: (id, t) => pickLine(id, P()[id], real(id), t) };
}
