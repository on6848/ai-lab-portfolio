// D 案の俯瞰（concepts.html?plan=di・plan=d）のスマートフォン専用の操作（M48。原文 design/VISION-mobile-controls.md、項目の管理 design/concepts/MOBILE-CHECK.json）
// concepts.html が、スマートフォン（?device=phone か pointer: coarse）のときだけ読み込む。PC の操作（concepts.html と plan-di.js のドラッグ・ホイール）は変えない。
// 操作：1 回タップ＝対象へ寄って詳細を出す（研究員は追従）／2 回タップ＝全体表示へ戻す／長押し＝研究員を追従／1 本指＝拡大中だけ平行移動／2 本指＝拡大縮小。回転と傾斜は行わない
// カメラ：正射影カメラの向きと位置は変えず、視野の範囲（left・right・top・bottom）だけを動かす。そのため回転・傾斜は起きない
// 確認：node tools/check_mobile_controls.mjs（Playwright と CDP のタッチで全操作を試す）。確認用の窓口は window.__mobile
const HMIN = 6, HPERSON = 12;   // 置き値：最も寄ったときの視野の高さ 6 m、研究員に寄ったときの視野の高さ 12 m（身長 1.42 m が画面の高さの約 1/10。plan-di.js の「近く」と同じ基準）
const TAP_MOVE = 10, TAP_MS = 250, LONG_MS = 500, PINCH_GUARD = 350;   // 置き値：10 px 以上動いたらスワイプ、250 ms 以内の 2 回目で 2 回タップ、500 ms で長押し（Android の既定と同じ）、ピンチの後 350 ms はタップを捨てる
const USE = { service: '設備・サービス', gallery: '展示', lab: '研究室', office: '執務室', meeting: '会議室', lobby: 'ロビー・共用部', garden: '庭園', cafe: '飲食', rec: '休憩・娯楽', plot: '増築用地', private: '個室', library: '図書' };
const ITEM = { vending: '自動販売機', coffee: 'コーヒーメーカー', whiteboard: 'ホワイトボード', screen: '大型画面', monitor: 'モニター', rack: 'サーバーラック', counter: 'カウンター', game: 'ゲーム台', plinth: '展示台', board: '掲示板', sofa: 'ソファ', table: '机', desk: '机', bench: 'ベンチ', shelf: '棚', books: '本棚' };
const AREA = { plaza: '中央広場', shops: '運河沿いの商店', housing: '住宅', 'research-inside': '研究棟の内部', promenade: '遊歩道', skywalk: '空中歩廊', datacenter: 'データセンター', life: '生活の場面', labs: '研究棟', entrance: '正面玄関と受付', island: '人工樹木の島', canal: '運河の親水階段' };
const SEAT = { work: '机で作業', table: '打ち合わせ・談話', bench: '談話', meet: '打ち合わせ', solo: '一人で読書・作業', shop: '店を利用', stall: '店を利用', view: '展示を見ている', event: '催しに参加', reception: '受付の対応' };
const TRIP = { commute: '出勤', meetup: '待ち合わせ', event: '催し', guide: '案内' }, STATE = { working: '作業中', idle: '待機中' };
const ROLE = { hr: '人事', guard: '警備ロボ', dot: '店員（dot）', subagent: '臨時研究員', human: '代表' };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const inPoly = (x, z, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
const svg = d => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
  home: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><rect x="9" y="9" width="6" height="6"/>',
  pause: '<path d="M9 5v14M15 5v14"/>', play: '<path d="M8 5l11 7-11 7z"/>',
  full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', unfull: '<path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  person: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c0-4 3-6.5 7-6.5s7 2.5 7 6.5"/>', room: '<path d="M4 20V5h11v15M15 9h5v11M2 20h20M8 9h3M8 13h3"/>', item: '<rect x="4" y="5" width="16" height="11" rx="1.5"/><path d="M9 20h6M12 16v4"/>',
};

export async function mount({ THREE, P, cam, renderer, id, q, walk }) {
  const canvas = renderer.domElement, di = id === 'di' ? window.__di : null, life = () => globalThis.__life, V3 = THREE.Vector3;
  const ORG = await fetch(new URL('../../org-chart.json', import.meta.url)).then(r => (r.ok ? r.json() : null)).catch(() => null);
  const DEPT = new Map((ORG?.depts || []).map(d => [d.id, d.name])), TITLE = new Map((ORG?.people || []).map(p => [p.id, p.title]));
  const st = { home: null, goal: null, follow: null, followH: HPERSON, sel: null, paused: false, menu: false, full: false, sig: null, taps: 0, last: '' };

  // ---- カメラ：向き（R：画面の右、U：画面の上、D：視線）は固定。視野は「画面の面の上の中心 X・Y と高さ h」で表す
  const R = new V3(), U = new V3(), D = new V3();
  const axes = () => { cam.updateMatrixWorld(); R.setFromMatrixColumn(cam.matrixWorld, 0); U.setFromMatrixColumn(cam.matrixWorld, 1); D.setFromMatrixColumn(cam.matrixWorld, 2).negate(); };
  const asp = () => innerWidth / innerHeight, sigNow = () => [cam.position.x, cam.position.y, cam.position.z, cam.left, cam.right, cam.top, cam.bottom].map(v => v.toFixed(3)).join();
  const read = () => { axes(); return { X: cam.position.dot(R) + (cam.left + cam.right) / 2, Y: cam.position.dot(U) + (cam.top + cam.bottom) / 2, h: cam.top - cam.bottom, w: cam.right - cam.left }; };
  function apply(v) { const w = v.h * asp(), ox = cam.position.dot(R), oy = cam.position.dot(U);
    Object.assign(cam, { left: v.X - ox - w / 2, right: v.X - ox + w / 2, top: v.Y - oy + v.h / 2, bottom: v.Y - oy - v.h / 2 }); cam.updateProjectionMatrix();
    di?.relabel?.(); st.sig = sigNow(); canvas.style.touchAction = zoomed() ? 'none' : 'pan-y'; }   // 全体表示中は縦のスクロールをブラウザーに任せる（カメラは動かさない）
  // 全体表示の視野。本館の内部は plan-di.js の枠決めを借りて求め、今の視野へ戻す（plan-di.js の zoom は、スマートフォンでは常に all にしておく。near の枠の点は描き直しのときに決まるため）。都市は開いたときの視野（optimize.js が開いたときの画面の外の三角形を除いているので、それより外は見せない）
  let home0 = null;
  function calcHome() { const c = read(); if (!di) { home0 ??= c; const h = Math.max(home0.h, home0.w / asp()); st.home = { X: home0.X, Y: home0.Y, h, w: h * asp() }; apply(c); return st.home; }
    di.frame(); st.home = read(); apply(c); return st.home; }
  const zoomed = () => !!st.home && cam.top - cam.bottom < st.home.h * 0.97;
  // 見せてよい範囲に収める。本館の内部は、端の対象を詳細パネルの上に出せるように視野の 4 割まで外へ出す
  function clamp(v) { const H = st.home, o = di ? 0.4 : 0; v.h = Math.min(Math.max(v.h, Math.min(HMIN, H.h)), H.h); const w = v.h * asp(), mx = Math.max(0, (H.w - w) / 2) + w * o, my = Math.max(0, (H.h - v.h) / 2) + v.h * o;
    if (v.h >= H.h) { v.X = H.X; v.Y = H.Y; } else { v.X = Math.min(Math.max(v.X, H.X - mx), H.X + mx); v.Y = Math.min(Math.max(v.Y, H.Y - my), H.Y + my); } return v; }
  const toScreen = (p, c = read()) => [((p.dot(R) - c.X) / c.w + 0.5) * innerWidth, (0.5 - (p.dot(U) - c.Y) / c.h) * innerHeight];
  // 画面の点を通る視線と、高さ y の水平面の交点
  function ground(px, py, y, c = read()) { const a = c.X + (px / innerWidth - 0.5) * c.w, b = c.Y + (0.5 - py / innerHeight) * c.h, t = (y - R.y * a - U.y * b) / D.y; return new V3().addScaledVector(R, a).addScaledVector(U, b).addScaledVector(D, t); }
  // 対象 T を、上の表示と下の詳細パネル・メニューを除いた範囲の中央に置く視野
  const inset = () => [st.full ? 8 : 44, menuH() + (st.sel ? panel.offsetHeight : 0)];
  function focus(T, h) { axes(); const [top, bot] = inset(), py = (top + innerHeight - bot) / 2; return clamp({ X: T.dot(R), Y: T.dot(U) - (0.5 - py / innerHeight) * h, h }); }

  // ---- 対象の判定
  const view = () => P.view, pos = p => { const y = life()?.shownY(p); return y == null ? null : new V3(p.x, y + 0.7, p.z); };
  // 上の階の床（部屋か廊下）に隠れている点か。点からカメラへ向かう線が、表示中の上の階の床の高さを通る点で調べる（吹き抜けは部屋でも廊下でもないので隠さない）
  const slab = (f, x, z) => f.rooms.some(r => r.poly && inPoly(x, z, r.poly)) || (f.corridors || []).some(c => c.poly && inPoly(x, z, c.poly));
  function hidden(w) { const v = view(); if (!v) return false; axes();
    return v.floors.some(f => { const y = f.y + v.yOff(f.level); if (!v.lv.includes(f.level) || y <= w.y + 0.3) return false; const t = (y - w.y) / -D.y; return slab(f, w.x - D.x * t, w.z - D.z * t); }); }
  function pickPerson(px, py) { const L = life(); if (!L) return null; const c = read(), r = Math.max(16, 1.42 * Math.abs(U.y) / c.h * innerHeight * 0.7)   /* 置き値：全体表示では 16 px 以内（部屋のタップを研究員が横取りしない）、拡大中は体の大きさの 7 割 */; let best = null, bd = r;
    for (const p of L.people) { const w = pos(p); if (!w) continue; const [x, y] = toScreen(w, c), d = Math.hypot(x - px, y - py); if (d < bd && !hidden(w)) { bd = d; best = p; } } return best; }
  // 部屋：表示中の階を上から順に、床の高さの面と視線の交点が入る部屋を探す
  // ponytail: 壁や家具の高さは見ない（壁を押すと奥の部屋になることがある）。必要になったら描画物への Raycaster に替える
  function pickRoom(px, py) { const v = view(); if (!v) return null;
    for (const f of v.floors.filter(f => v.lv.includes(f.level)).sort((a, b) => b.level - a.level)) { const y = f.y + v.yOff(f.level), g = ground(px, py, y), r = f.rooms.find(r => r.poly && inPoly(g.x, g.z, r.poly));
      if (r) { const it = (r.items || []).filter(i => i.note || ITEM[i.t]).map(i => [Math.hypot(i.x - g.x, i.z - g.z), i]).sort((a, b) => a[0] - b[0])[0]; return { type: it && it[0] < 1.2 ? 'item' : 'room', r, f, y, item: it?.[1] }; }
      if (slab(f, g.x, g.z)) return null; }   // 廊下の床に当たった：下の階は見えていない
    return null; }
  function pickArea(px, py) { const g = ground(px, py, 0), k = Object.entries(P.zoom || {}).filter(([, b]) => g.x >= b[0] && g.x <= b[2] && g.z >= b[1] && g.z <= b[3]).sort((a, b) => (a[1][2] - a[1][0]) * (a[1][3] - a[1][1]) - (b[1][2] - b[1][0]) * (b[1][3] - b[1][1]))[0];
    return { type: 'area', key: k?.[0], box: k?.[1], at: g }; }
  const inRoom = (p, r, f) => !p.gone && p.y >= f.y - 0.6 && p.y < f.y + f.h - 0.6 && inPoly(p.x, p.z, r.poly);
  const roomOf = p => { for (const f of view()?.floors || []) { if (p.y < f.y - 0.6 || p.y >= f.y + f.h - 0.6) continue; const r = f.rooms.find(r => r.poly && inPoly(p.x, p.z, r.poly)); if (r) return r.name; } return null; };

  // ---- 詳細パネル（画面の下からせり上がる。高さは画面の 32 % まで）と常時の 4 ボタン（右下、押す所は 44 px）
  const el = (css, html = '') => { const e = document.createElement('div'); e.style.cssText = css; e.innerHTML = html; document.body.appendChild(e); return e; };
  const panel = el('position:fixed;left:0;right:0;bottom:0;z-index:5;max-height:32vh;overflow-y:auto;box-sizing:border-box;background:#fffffff5;border-top:1px solid #d5dbe2;border-radius:14px 14px 0 0;box-shadow:0 -2px 10px #0002;padding:10px 12px calc(10px + env(safe-area-inset-bottom));font:13px/1.5 system-ui,sans-serif;color:#223;transform:translateY(110%);transition:transform .25s ease-out');
  const btn = (k, label) => `<button data-m="${k}" aria-label="${label}" title="${label}" style="width:44px;height:44px;border:0;background:none;color:#1F4E79;display:flex;align-items:center;justify-content:center;padding:0">${svg(IC[k])}</button>`;
  const btns = el('position:fixed;right:10px;z-index:6;display:flex;background:#fffffff0;border:1px solid #b9c3ce;border-radius:24px;box-shadow:0 1px 5px #0003;transition:bottom .25s ease-out',
    btn('home', '全体表示に戻る') + btn('pause', '再生・一時停止') + btn('full', '全画面表示・解除') + btn('menu', 'メニュー'));
  const chip = 'display:inline-block;min-height:40px;line-height:40px;padding:0 14px;margin:0 6px 6px 0;border:1px solid #b9c3ce;border-radius:20px;color:#1F4E79;text-decoration:none;background:#fff';
  const link = (o, label) => { const u = new URLSearchParams(location.search); for (const [k, v] of Object.entries(o)) u.set(k, v); return `<a href="?${esc(u)}" style="${chip}">${esc(label)}</a>`; };
  // メニュー：本館の内部は plan-di.js の操作の帯（建物・階・見せ方）を開閉する。都市は見る場所の一覧（読み込み直す）
  const sheet = di ? di.bar : el('position:fixed;left:0;right:0;bottom:0;z-index:4;background:#fffffff5;border-top:1px solid #d5dbe2;padding:10px 12px calc(6px + env(safe-area-inset-bottom));font:13px system-ui,sans-serif;color:#223',
    `<div style="color:#667;margin-bottom:6px">見る場所</div>${Object.keys(P.zoom || {}).filter(k => AREA[k]).map(k => link({ view: k }, AREA[k])).join('')}${link({ plan: 'di' }, '本館の内部')}`);
  const pad0 = sheet.style.padding;
  const menuH = () => (st.menu ? sheet.offsetHeight : 0);
  function layout() { Object.assign(sheet.style, st.menu ? { maxHeight: '', padding: pad0, overflow: '', borderTopWidth: '' } : { maxHeight: '1px', padding: '0', overflow: 'hidden', borderTopWidth: '1px' });   // 閉じても高さ 2 px を残す（plan-di.js の枠決めが、帯の高さ 0 を 140 px とみなすため）
    panel.style.bottom = menuH() + 'px'; panel.style.transform = st.sel ? 'none' : 'translateY(110%)'; panel.style.visibility = st.sel ? 'visible' : 'hidden';   // 閉じた詳細パネルがメニューの帯に重ならないように隠す
    btns.style.bottom = `calc(${menuH() + (st.sel ? panel.offsetHeight : 0) + 10}px + ${st.menu || st.sel ? '0px' : 'env(safe-area-inset-bottom)'})`;
    btns.querySelector('[data-m=pause]').innerHTML = svg(st.paused ? IC.play : IC.pause); btns.querySelector('[data-m=full]').innerHTML = svg(st.full ? IC.unfull : IC.full);
    btns.querySelector('[data-m=menu]').style.background = st.menu ? '#dfe8f1' : 'none'; btns.querySelector('[data-m=menu]').style.borderRadius = '22px';
    for (const k of ['hud', 'tabs']) { const e = document.getElementById(k); if (e) e.style.visibility = st.full ? 'hidden' : ''; } }

  function info() { const s = st.sel; if (!s) return '';
    const row = (k, v) => (v ? `<div style="display:flex;gap:8px"><span style="flex:0 0 5em;color:#667">${k}</span><span>${esc(v)}</span></div>` : '');
    const head = (ic, name, extra = '') => `<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px;color:#1F4E79">${svg(IC[ic])}<b style="flex:1;font-size:15px;color:#123">${esc(name)}</b>${extra}<button data-m="close" aria-label="閉じる" style="width:40px;height:40px;border:0;background:none;font-size:20px;color:#667">×</button></div>`;
    if (s.type === 'person') { const p = s.p, g = p.group, name = (p.key || '').replace(/^./, c => c.toUpperCase()), post = p.post ? (/-post-manager$/.test(p.post.id || '') ? '店長' : ROLE[p.key] || '持ち場の担当') : null, f = st.follow === p;
      const act = p.gone ? '不在（帰宅・出勤前）' : p.tapping ? '社員証をかざしている' : p.walking ? `移動中${TRIP[p.cafe?.kind] ? `（${TRIP[p.cafe.kind]}）` : ''}` : p.talk ? '会話中' : SEAT[p.seat?.s.kind] || (p.mode === 'sit' ? '着席中' : '立っている');
      return head('person', post ? `${post} ${p.id}` : p.self ? name : `${name} の同僚 ${p.id}`, `<button data-m="follow" style="min-height:36px;padding:0 12px;border-radius:18px;border:1px solid #1F4E79;background:${f ? '#1F4E79' : '#fff'};color:${f ? '#fff' : '#1F4E79'};font:inherit">${f ? '追従中' : '追従する'}</button>`)
        + row('所属', DEPT.get(p.dept) || (p.dept === 'shop' ? '店舗' : p.dept === 'security' ? '警備' : p.dept) || (g?.sub ? '臨時（所属なし）' : ''))
        + row('役職', post || (g?.sub ? ROLE.subagent : p.self ? TITLE.get(p.key) || '担当' : `研究員（${name} の担当の同僚）`))
        + row('行動', act + (roomOf(p) ? `｜${roomOf(p)}` : '')) + row('作業', p.say || (p.seat === p.desk && !p.walking ? (p.deskAct === 'type' ? '机で入力' : '画面の確認') : ''))
        + row('稼働', post ? '持ち場で稼働中' : g?.sub ? '待機中' : `${STATE[g?.state] || '不明'}（担当 ${name} の状態）`); }
    const ppl = life()?.people || [];
    if (s.type === 'area') return head('room', AREA[s.key] || P.name || '研究都市') + row('用途', s.key ? '研究都市の区画' : '') + row('利用', s.box ? `${ppl.filter(p => !p.gone && p.x >= s.box[0] && p.x <= s.box[2] && p.z >= s.box[1] && p.z <= s.box[3]).length} 人がいる` : '');
    const r = s.r, n = ppl.filter(p => inRoom(p, r, s.f)).length, seats = (r.seats || []).length, lvl = s.f.level === 0 ? 'B1' : s.f.level + ' 階';
    if (s.type === 'item') { const i = s.item, near = ppl.filter(p => inRoom(p, r, s.f) && Math.hypot(p.x - i.x, p.z - i.z) < 1.5).length;
      return head('item', i.note || ITEM[i.t]) + row('種類', i.note ? ITEM[i.t] : '') + row('用途', USE[r.use] ? `${USE[r.use]}の設備` : '') + row('場所', `${lvl}｜${r.name}`) + row('利用', near ? `使用中（${near} 人）` : '今は使われていない'); }
    return head('room', r.name) + row('用途', [USE[r.use] || r.use, r.meetUseName, r.deptName].filter(Boolean).join('｜')) + row('場所', lvl) + row('利用', `在室 ${n} 人${seats ? `／席 ${seats}` : ''}`) + row('説明', r.note); }
  function render() { const h = info(); if (h !== st.last) { st.last = h; if (h) panel.innerHTML = h; } layout(); }
  function select(s) { st.sel = s; if (s) st.menu = false; render(); }
  function followP(p) { if (!pos(p)) return; st.follow = p; st.followH = Math.min(read().h, HPERSON); select({ type: 'person', p }); }
  function goHome() { st.follow = null; select(null); st.goal = { ...calcHome() }; }

  // ---- 操作の実行
  function tap(px, py) { st.taps++; const p = pickPerson(px, py); if (p) return followP(p);
    const s = di ? pickRoom(px, py) : pickArea(px, py); if (!s) return; st.follow = null; select(s); const c = read(), [top, bot] = inset(), free = (innerHeight - top - bot) / innerHeight;
    if (s.type === 'area') { st.goal = focus(s.at, Math.max(HMIN, Math.min(c.h, st.home.h * 0.4))); return; }
    if (s.type === 'item') { st.goal = focus(new V3(s.item.x, s.y + 0.8, s.item.z), Math.min(c.h, HPERSON)); return; }
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9, cx = 0, cz = 0; for (const [x, z] of s.r.poly) for (const y of [s.y, s.y + s.f.h]) { const v = new V3(x, y, z), a = v.dot(R), b = v.dot(U); a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, b); b1 = Math.max(b1, b); }
    for (const [x, z] of s.r.poly) { cx += x / s.r.poly.length; cz += z / s.r.poly.length; }
    st.goal = focus(new V3(cx, s.y + s.f.h / 2, cz), Math.min(st.home.h * 0.9, Math.max(HPERSON, (b1 - b0) * 1.2 / free, (a1 - a0) * 1.2 / asp()))); }
  function longPress(px, py) { const p = pickPerson(px, py); if (p) { navigator.vibrate?.(15); followP(p); } }
  function pan(dx, dy) { if (!zoomed()) return; const c = read(); st.follow = null; st.goal = null; apply(clamp({ X: c.X - dx / innerWidth * c.w, Y: c.Y + dy / innerHeight * c.h, h: c.h })); }
  function pinch(f, mx, my) { const c = read(), h = Math.min(Math.max((st.follow ? st.followH : c.h) * f, Math.min(HMIN, st.home.h)), st.home.h), a = c.X + (mx / innerWidth - 0.5) * c.w, b = c.Y + (0.5 - my / innerHeight) * c.h;
    st.goal = null; if (st.follow) { st.followH = h; return; }   // 追従中のピンチは、研究員を中央に置いたまま拡大縮小する
    apply(clamp({ X: a - (mx / innerWidth - 0.5) * h * asp(), Y: b - (0.5 - my / innerHeight) * h, h })); }

  // ---- タッチの区別。canvas に付いている PC 用の処理（concepts.html・plan-di.js の pointer と touch）へは、指の操作を渡さない。マウスの操作はそのまま渡す
  const mine = e => e.target === canvas && !walk?.on;
  for (const t of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) addEventListener(t, e => { if (mine(e) && e.pointerType === 'touch') e.stopPropagation(); }, true);
  // 時刻は発生時刻（timeStamp）で比べる。描画が重くて処理が遅れても、2 回タップとピンチの直後を取り違えない。
  // 待ってから実行する。処理を待っている入力がある間（isInputPending。Chromium のみ）は実行を延ばし、先に「指を動かした・離した・2 回目のタップ」を受け取る
  const later = (fn, ms) => { const h = { id: 0 }, f = () => { if (navigator.scheduling?.isInputPending?.({ includeContinuous: true })) h.id = setTimeout(f, 30); else fn(); }; h.id = setTimeout(f, ms); return h; }, cancel = h => clearTimeout(h?.id);
  let g = null, lastTap = null, tapTimer = null, longTimer = null, pinchEnd = -1e9;
  const two = e => { const [a, b] = e.touches; return { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2 }; };
  addEventListener('touchstart', e => { if (!mine(e)) return; e.stopPropagation(); cancel(longTimer);
    if (e.touches.length >= 2) { g = { ...(g || {}), multi: true, p: two(e) }; cancel(tapTimer); return; }
    const t = e.touches[0]; g = { x: t.clientX, y: t.clientY, lx: t.clientX, ly: t.clientY, t: e.timeStamp };
    const g0 = g; longTimer = later(() => { if (g === g0 && !g.moved && !g.multi) { g.long = true; cancel(tapTimer); lastTap = null; longPress(g.x, g.y); } }, LONG_MS); }, { capture: true, passive: true });
  addEventListener('touchmove', e => { if (!mine(e) || !g) return; e.stopPropagation();
    if (e.touches.length >= 2) { const p = two(e); if (g.p) { pinch(g.p.d / p.d, p.x, p.y); if (!st.follow) pan(p.x - g.p.x, p.y - g.p.y); } g.p = p; g.multi = true; if (e.cancelable) e.preventDefault(); return; }
    if (g.multi || g.long) return;   // ピンチの残りの 1 本と、長押しの後の指では動かさない
    const t = e.touches[0]; if (!g.moved && Math.hypot(t.clientX - g.x, t.clientY - g.y) < TAP_MOVE) return; g.moved = true; cancel(longTimer);
    if (zoomed()) { pan(t.clientX - g.lx, t.clientY - g.ly); if (e.cancelable) e.preventDefault(); } g.lx = t.clientX; g.ly = t.clientY; }, { capture: true, passive: false });
  addEventListener('touchend', e => { if (!mine(e) || !g) return; e.stopPropagation(); if (e.touches.length) { g.p = null; return; } cancel(longTimer);
    const o = g, now = e.timeStamp; g = null;
    if (o.multi) { pinchEnd = now; if (!zoomed() && !st.follow) st.goal = { ...st.home }; return; }
    if (o.moved || o.long || now - pinchEnd < PINCH_GUARD) return;
    if (lastTap && now - lastTap.t < TAP_MS + 50 && Math.hypot(o.x - lastTap.x, o.y - lastTap.y) < 30) { cancel(tapTimer); lastTap = null; goHome(); return; }
    lastTap = { x: o.x, y: o.y, t: now }; tapTimer = later(() => { lastTap = null; tap(o.x, o.y); }, TAP_MS); }, { capture: true, passive: true });
  addEventListener('touchcancel', e => { if (!mine(e)) return; cancel(longTimer); if (g?.multi) pinchEnd = e.timeStamp; g = null; }, { capture: true, passive: true });   // ブラウザーが縦のスクロールを始めたとき：何も選ばない
  canvas.addEventListener('contextmenu', e => e.preventDefault());   // 長押しでブラウザーのメニューを出さない

  const act = { home: goHome, close: () => { st.follow = null; select(null); },
    pause: () => { st.paused = !st.paused; layout(); },
    follow: () => { const p = st.sel?.p; if (st.follow === p) st.follow = null; else followP(p); st.last = ''; render(); },
    menu: () => { st.menu = !st.menu; if (st.menu) { st.follow = null; st.sel = null; } render(); if (!zoomed()) st.goal = { ...calcHome() }; else calcHome(); },
    full: () => { st.full = !st.full; if (st.full) document.documentElement.requestFullscreen?.()?.catch(() => {}); else if (document.fullscreenElement) document.exitFullscreen(); layout(); } };   // iPhone の Safari は requestFullscreen が無いので、上の表示（案の名前・切り替え）を隠すだけになる
  for (const e of [btns, panel]) e.addEventListener('click', ev => { const k = ev.target.closest('[data-m]')?.dataset.m; if (k) act[k]?.(); });
  // 階・見せ方を変えたら選択を解く（視野は plan-di.js が決め直す）。「近く」「全体」は plan-di.js に渡さず、ここで視野を滑らかに動かす
  di?.bar.addEventListener('click', e => { const a = e.target.closest('button')?.dataset.a; st.follow = null; select(null); if (!/^z:/.test(a || '')) return; e.stopPropagation();
    if (a === 'z:all') goHome(); else st.goal = clamp({ ...read(), h: HPERSON }); }, true);
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && st.full) { st.full = false; layout(); } });
  addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); if (st.home) { const was = zoomed(); calcHome(); if (!was) apply({ ...st.home }); } layout(); });   // 全画面・端末の回転。拡大中は見ている場所を保つ

  const help = document.getElementById('help'); if (help) { help.textContent = 'タップ：寄る　2 回タップ：全体　長押し：追従　2 本指：拡大縮小'; Object.assign(help.style, { bottom: '64px', maxWidth: '92vw' }); setTimeout(() => { help.style.display = 'none'; }, 8000); }
  const hud = document.getElementById('hud'); if (hud) Object.assign(hud.style, { fontSize: '11px', maxWidth: 'calc(100vw - 240px)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', boxSizing: 'border-box' });
  if (di && di.S.zoom !== 'all') di.set({ zoom: 'all' });   // スマートフォンは全体表示から始め、タップで寄る
  layout();

  let tPrev = 0, tInfo = 0;
  const M = { get paused() { return st.paused; },
    tick() { const now = performance.now(), dt = Math.min(0.1, (now - tPrev) / 1000); tPrev = now;
      const hide = walk?.on ? 'none' : ''; if (btns.style.display !== (hide || 'flex')) { btns.style.display = hide || 'flex'; panel.style.display = hide; }
      if (walk?.on) return;
      if (sigNow() !== st.sig) { st.goal = null; calcHome(); }   // 他の処理（plan-di.js の枠決め）が視野を変えた：全体表示の視野を求め直す
      if (st.follow) { const w = pos(st.follow); if (!w) { st.follow = null; st.last = ''; } else st.goal = focus(w.setY(w.y + 0.2), st.followH); }   // 表示中の階から出たら追従を止める
      if (st.goal) { const c = read(), k = 1 - Math.exp(-dt * 9), n = { X: c.X + (st.goal.X - c.X) * k, Y: c.Y + (st.goal.Y - c.Y) * k, h: c.h + (st.goal.h - c.h) * k };
        if (Math.abs(st.goal.h - n.h) < n.h * 0.002 && Math.hypot(st.goal.X - n.X, st.goal.Y - n.Y) < n.h * 0.002) { Object.assign(n, st.goal); if (!st.follow) st.goal = null; } apply(n); }
      if (st.sel && now - tInfo > 500) { tInfo = now; render(); } },
    // 確認用（tools/check_mobile_controls.mjs）
    state: () => ({ zoomed: zoomed(), h: +(cam.top - cam.bottom).toFixed(2), homeH: +st.home?.h.toFixed(2), X: +read().X.toFixed(2), Y: +read().Y.toFixed(2), follow: st.follow?.id ?? null, sel: st.sel?.type ?? null, name: panel.querySelector('b')?.textContent ?? null, paused: st.paused, menu: st.menu, full: st.full, moving: !!st.goal, taps: st.taps,
      quat: cam.quaternion.toArray().map(v => +v.toFixed(5)).join(), panelH: st.sel ? panel.offsetHeight : 0, touchAction: canvas.style.touchAction }),
    screenOf: p => { const w = pos(p); return w ? toScreen(w).map(Math.round) : null; }, personAt: (px, py) => pickPerson(px, py)?.id ?? null, pickAt: (px, py) => { const s = pickRoom(px, py); return s ? [s.type, s.r.id] : null; }, selPos: () => (st.sel?.p ? M.screenOf(st.sel.p) : null) };
  return (window.__mobile = M);
}
