// lab/core/ui.js：画面の操作：詳細カード・ボトムシート、プロフィール（profile.js）、受付の案内、効果音、経路の確認表示（?debug=nav）、選択と入力、ボタンとメニュー。
// 担当と書き換えの規則は lab/core/OWNERS.md。元は lab/index.html の 1 つの <script type="module">（2026-12-07 に分けた）。
import './data.js?v=chatfix-1';   // 評価の順番を元の 1 ファイルと同じにする（前のモジュールの評価が終わってから、このモジュールを評価する）
import * as THREE from 'three';
import './links.js';   // 部屋どうしをつなぐ仕掛け。説明の箱（EQP）を、下の EQ を作る前に足す
import { lab } from './state.js';
import { Q, PUB, DEMO, EMBED, $, esc, REG, AGS, AGB, SUBREG, READY, POOL, NW, ROOMS } from './config.js';
import { mats, cv, ov, R, S, cam, HALF, view, FIT, LAB_BOX, AXI, corners, focusView, goTo, ppuNow, zoomed, panBy, zoomAt, resize, clock, COSP, MOB } from './scene.js';
import { FAC, BOARDS, TRAYS, openLink, showBacklog } from './roundb.js';
import { rbGeo, bxGeo, blobMat, blobGeo, ZONES, DOORS, EQP, FR, checklist, sheet, SUB, RCP, STAT } from './building.js';
import { CS, NX, NZ, idx, bodyOf, stats, NAVLOG, NAVWHY, zoneOf, RQ, XQ, RLOG, RC, RESV } from './movement.js';
import { ROLES, DOTREG, FAM, buildFam, buildHuman, addProps, STY, chars, team, D, dotCue, buildDot, updDot, subs, overflow, MODEL, TYPELBL } from './characters.js';
import { state, actOf, WHO, apply, LASTSB, renderSB, PSTAT } from './data.js?v=chatfix-1';

// ---- 効果音（WebAudio の合成。音のファイルは使わない）。初期は OFF。ON のときは、最初の操作で AudioContext を起こす ----
const SFX = { on: localStorage['lab.sfx'] === '1', vol: Math.max(0, Math.min(1, +(localStorage['lab.sfxVol'] ?? 0.5))), ctx: null, last: {}, noise: null };
function sfxCtx() { if (!SFX.on) return null; try { SFX.ctx ??= new (window.AudioContext || window.webkitAudioContext)(); if (SFX.ctx.state === 'suspended') SFX.ctx.resume(); } catch (e) { return null; } return SFX.ctx; }
addEventListener('pointerdown', () => { if (SFX.on) sfxCtx(); }, true);
function tone(c, f, t0, d, type, g) { const o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.value = f; a.gain.setValueAtTime(0.0001, t0); a.gain.exponentialRampToValueAtTime(g * SFX.vol + 1e-4, t0 + 0.008); a.gain.exponentialRampToValueAtTime(0.0001, t0 + d); o.connect(a).connect(c.destination); o.start(t0); o.stop(t0 + d + 0.02); }
function sfx(kind) { const c = sfxCtx(); if (!c || c.state !== 'running' || lab.paused) return; const n = c.currentTime; if (SFX.last[kind] > n - 0.25) return; SFX.last[kind] = n;
  if (kind === 'beep') tone(c, 2050, n, 0.09, 'square', 0.05);   // ピッ
  else if (kind === 'bell') { tone(c, 1760, n, 1.3, 'sine', 0.2); tone(c, 2640, n, 0.8, 'sine', 0.07); tone(c, 4400, n, 0.3, 'sine', 0.03); }   // 呼び鈴
  else if (kind === 'chime') { tone(c, 784, n, 0.7, 'sine', 0.12); tone(c, 988, n + 0.28, 0.9, 'sine', 0.12); }   // 歓迎の柔らかい音
  else if (kind === 'slide') { if (!SFX.noise) { SFX.noise = c.createBuffer(1, c.sampleRate * 0.4, c.sampleRate); const d = SFX.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }   // ガラスの扉が動く音（帯域を動かした雑音）
    const src = c.createBufferSource(), bp = c.createBiquadFilter(), a = c.createGain(); src.buffer = SFX.noise; bp.type = 'bandpass'; bp.Q.value = 1.2; bp.frequency.setValueAtTime(500, n); bp.frequency.linearRampToValueAtTime(1600, n + 0.3);
    a.gain.setValueAtTime(0.0001, n); a.gain.exponentialRampToValueAtTime(0.05 * SFX.vol + 1e-4, n + 0.05); a.gain.exponentialRampToValueAtTime(0.0001, n + 0.35); src.connect(bp).connect(a).connect(c.destination); src.start(n); src.stop(n + 0.4); } }
// ---- 受付の案内（モニターと dot のパネルで同じ値を使う）----
const isPend = x => x.type === 'decision' && x.status !== 'done' && !(x.decided && x.decided.status !== 'deferred');   // chat.html の判断待ちと同じ条件
const OUTSIDE = new Set(['lob', 'plaza']), hhmm = d => d.toTimeString().slice(0, 5);
function recepInfo() { const inside = chars.filter(c => !c.dying && !c.hidden && !c.role.decor && !c.role.recep && !OUTSIDE.has(zoneOf(c.root.position.x, c.root.position.z))).length;
  let w = 0; if (LASTSB) { for (const a of AGS) if ((LASTSB.permanent?.[a.id] ?? LASTSB.permanent?.[(a.legacy_ids || [])[0]])?.state === 'working') w++; } else for (const a of AGS) if (team[a.id]?.real) w++;
  const run = LASTSB ? (LASTSB.agents || []).filter(a => a.state === 'starting' || a.state === 'running').length : [...subs.values()].filter(c => c.real).length;
  return { inside, w, run, pend: PUB ? null : state.tasks.filter(isPend).length, queue: RQ.length, direct: RC.direct, skip: RC.skipOut, log: RLOG.slice(0, 5),
    depts: ROOMS.filter(r => !r.outdoor && !OUTSIDE.has(r.id) && r.id !== 'hall').map(r => ZONES[r.id].name), now: hhmm(new Date()) }; }
function drawMon() { const g = RCP.mctx; if (!g) return; const I = recepInfo(), F = s => `${s}px system-ui,"Hiragino Sans","Noto Sans JP",sans-serif`;
  g.fillStyle = '#12263f'; g.fillRect(0, 0, 512, 320); g.fillStyle = '#5ea8ef'; g.fillRect(0, 0, 512, 46);
  g.fillStyle = '#fff'; g.font = F('bold 26'); g.fillText('受付のご案内', 16, 33); g.textAlign = 'right'; g.fillText(I.now, 496, 33); g.textAlign = 'left';
  g.font = F('bold 30'); g.fillText(`在館 ${I.inside} 人`, 16, 92); g.fillText(`稼働中 ${I.w} 人`, 262, 92);
  g.font = F('20'); g.fillStyle = '#cfe3f7'; g.fillText(`サブエージェント実行中 ${I.run} 件` + (I.pend != null ? `　判断待ち ${I.pend} 件` : ''), 16, 124);
  g.fillStyle = '#fff'; g.font = F('bold 18'); g.fillText('最近の入退館', 16, 158); g.font = F('17');
  I.log.slice(0, 4).forEach((e, i) => { g.fillStyle = e.kind === '入館' ? '#7fe0a8' : e.kind === '退館' ? '#ffd27f' : '#ffb3d1'; g.fillText(`${hhmm(new Date(e.t))} ${e.kind}　${e.label}`.slice(0, 30), 16, 184 + i * 24); });
  if (!I.log.length) { g.fillStyle = '#9fb3c8'; g.fillText('まだない', 16, 184); }
  g.fillStyle = '#9fb3c8'; g.font = F('15'); g.fillText(('部門：' + I.depts.join('・')).slice(0, 36), 16, 302); RCP.mtex.needsUpdate = true; }
function recepCard() { const I = recepInfo(), pf = PROF?.dot || {}, o = DOTREG?.look?.origin;
  return `<h3>受付（dots・青）</h3><div class="row"><span class="tag">自動の演出</span><span class="k">来訪の案内・各部署への電話・予定の確認</span></div>`
    + (pf.catch ? `<div class="row">${esc(pf.catch)}</div>` : '') + (pf.say ? `<div class="row"><span class="k">口ぐせ</span> ${esc(pf.say)}</div>` : '')
    + `<div class="row"><span class="k">在館人数</span> ${I.inside} 人（入館ゲートの内側にいるキャラクター）</div><div class="row"><span class="k">稼働中の研究員</span> ${I.w} 人<span class="k">　サブエージェント実行中</span> ${I.run} 件</div>`
    + (I.pend != null ? `<div class="row"><span class="k">判断待ち</span> ${I.pend} 件</div>` : '')
    + `<div class="row"><span class="k">受付の列</span> ${I.queue} 人` + (I.direct ? `　<span class="k">列が満員で受付を省いた入館</span> ${I.direct} 件` : '') + (I.skip ? `　<span class="k">演出を省いた退館</span> ${I.skip} 件` : '') + `</div>`
    + `<div class="row"><span class="k">最近の入退館</span><br>${I.log.length ? I.log.map(e => `${hhmm(new Date(e.t))} ${esc(e.kind)}　${esc(e.label)}`).join('<br>') : 'まだない'}</div>`
    + `<div class="row"><span class="k">部門案内</span> ${esc(I.depts.join('・'))}</div><div class="row"><span class="k">現在の時刻</span> ${I.now}</div>`
    + (o ? `<div class="row"><span class="k">由来</span> ${esc(o)}</div>` : ''); }
function secCard() { const pd = LASTSB?.permanent?.dot, tp = pd?.topic, st = pd?.state === 'working' ? '作業中' + (tp ? `（${esc(tp)}）` : '') : '待機';   // 稼働状況は dots の自己申告（スプレッドシート）
  return `<h3>秘書（dots・白）</h3><div class="row"><span class="tag">${st}</span><span class="k">メール・予定・就活などの秘書の仕事</span></div>` + planRow('dot'); }
function showRecep(box) { setCard(recepCard, 'dot'); focusOn(box || new THREE.Box3().setFromObject(D.ch.root), box ? undefined : D.ch, MOB() && box ? 2.4 : undefined); }
function ringBell() { sfx('bell'); dotCue([['surprise', 0.8], ['wave', 1.6]], null); }
// 所属研究員の顔写真：3D の模型を正面から 1 回だけ描いて画像にする（模型を直せば写真も変わる。画像のファイルは持たない）
const PORT = {}; let portS = null, portRT = null;
function portrait(key) {
  if (PORT[key]) return PORT[key];
  try {
    if (!portS) { portS = new THREE.Scene(); portS.add(new THREE.HemisphereLight(0xffffff, 0xd8e0e8, 1.6)); const d = new THREE.DirectionalLight(0xfffdf8, 1.5); d.position.set(1.5, 3, 4); portS.add(d); portRT = new THREE.WebGLRenderTarget(192, 192); portRT.texture.colorSpace = THREE.SRGBColorSpace; }
    const role = ROLES[key], sty = STY[key] || {};
    const r = key === 'dot' ? buildDot() : sty.build ? sty.build(role.a) : key === 'human' ? buildHuman() : buildFam(role.a?.color ?? '#d97757', FAM.opus);
    r.root.scale.setScalar(1 / (r.top || 1)); portS.add(r.root); r.root.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(r.root), c = bb.getCenter(new THREE.Vector3()), sz = bb.getSize(new THREE.Vector3());
    const h = Math.max(sz.y, sz.x * 0.75) * 1.12, cam = new THREE.PerspectiveCamera(24, 1, 0.1, 50), dist = h / 2 / Math.tan(12 * Math.PI / 180);
    cam.position.set(c.x, c.y + dist * 0.18, c.z + dist); cam.lookAt(c);   // 正面のやや上から（研究所のカメラと同じく少し見下ろす）
    const bg = S.background; portS.background = new THREE.Color(0xf4f7fa);
    R.setRenderTarget(portRT); R.render(portS, cam); const px = new Uint8Array(192 * 192 * 4); R.readRenderTargetPixels(portRT, 0, 0, 192, 192, px); R.setRenderTarget(null);
    portS.remove(r.root); void bg;
    const cv = document.createElement('canvas'); cv.width = cv.height = 192; const cx = cv.getContext('2d'), im = cx.createImageData(192, 192);
    for (let y = 0; y < 192; y++) im.data.set(px.subarray((191 - y) * 768, (192 - y) * 768), y * 768);   // WebGL は下から上の順なので上下を返す
    cx.putImageData(im, 0, 0); return PORT[key] = cv.toDataURL('image/png');
  } catch (e) { console.warn('portrait', key, e); return PORT[key] = ''; }
}
// ---------- 研究員のプロフィール（lab/profile.js）。架空のキャラクター設定は profiles.json、実際の記録は realOf(id) から ----------
let PROF = {}, PF = null, pfWant = Q.get('profile');   // PROF：受付のパネル（recepCard）も読む。pfWant：開く前に頼まれた id（?profile=id・親の画面から）
const SIGACT = { claude: { act: 'point' }, sonnet: { act: 'type' }, haiku: { walking: true }, codex: { act: 'tick' }, antigravity: { act: 'read' }, copilot: { act: 'scan', real: true }, grok: { act: 'joy' }, human: { act: 'bow' } };
const DOTPOSE = { signature: 'happy', wave: 'wave', happy: 'happy', tilt: 'surprise' };
function makeFigure(id) {   // プロフィールの肖像用に、研究所と同じ作り方で新しい模型を作る（研究所の模型は使い回さない）
  const role = ROLES[id], sty = id === 'dot' ? { upd: updDot } : STY[id] || {};
  const r = id === 'dot' ? buildDot() : sty.build ? sty.build(role.a) : id === 'human' ? buildHuman() : buildFam(role?.a?.color ?? '#d97757', FAM.opus);
  addProps(r, id); r.sh.visible = false; r.root.scale.setScalar(1 / (r.top || 1));
  const upd = sty.upd || r.upd, ch = { key: id, r, role, root: r.root, ph: 0, mode: 'stand', act: 'idle', walking: false, real: false, working: false, fat: 0, v: 0, pause: 0, stArr: 0, items: [], dpose: 'idle' };
  return { root: r.root,
    update(t, dt, motion) { if (!upd) return; const sig = motion === 'signature' ? SIGACT[id] || {} : {}, n0 = sheet.n, c0 = checklist.n;
      Object.assign(ch, { act: sig.act || ((motion === 'wave') && (id === 'human' || id === 'copilot') ? 'bow' : 'idle'), walking: !!sig.walking || (motion === 'happy' && id !== 'dot' && id !== 'human'), real: !!sig.real, stArr: motion === 'signature' ? ch.stArr : t, dpose: DOTPOSE[motion] || 'idle' });
      upd(ch, t, dt); sheet.n = n0; checklist.n = c0; },   // Haiku・Codex の作業の動きが研究所の表示（集計表・チェックリスト）を書き換えないよう、元に戻す
    dispose() { const sg = new Set([...Object.values(rbGeo), ...Object.values(bxGeo), blobGeo]), sm = new Set([...Object.values(mats), blobMat]);   // 研究所と共有の形状・材質は捨てない
      r.root.traverse(o => { if (o.geometry && !sg.has(o.geometry)) o.geometry.dispose(); for (const m of [].concat(o.material || [])) if (!sm.has(m) && !m.userData?.sh) m.dispose(); }); } };
}
const chOf = id => id === 'dot' ? D.ch : team[id];
function realOf(id) {   // 実際の記録。値が無い項目は入れない（画面が「未取得」と出す）。公開の画面では研究の中身を入れない
  const a = AGB[id], d = LASTSB, c = chOf(id), p = d?.permanent?.[id] ?? d?.permanent?.[(a?.legacy_ids || [])[0]], s = PSTAT?.agents?.[id], z = c && !c.hidden ? zoneOf(c.root.position.x, c.root.position.z) : null;
  const loc = c?.hidden ? '館外' : z ? ZONES[z]?.name : undefined;
  if (id === 'human') { const h = d?.human; return { state: h?.state, since: h?.since, location: loc, offsite: !!c?.hidden }; }
  if (id === 'dot') return { location: loc };
  const ask = /^ask\.py\s+\w+/.test(a?.invoke || '') && ['invokable', 'assigned'].includes(a?.readiness);
  const base = { state: p?.state, since: p?.since, location: loc, offsite: !!c?.hidden, registered_on: a?.registered_on, service: a?.service, model: a?.model, look: a?.look, ...(id === 'night' ? { shift: p?.shift ?? null } : {}) };   // shift：夜勤さんの直近の勤務と次の勤務（種類・件数・時刻のみ。公開版にも出す）
  if (PUB) return base;
  const q = d?.quota?.[id];
  return { ...base, task: c?.task || p?.next_task?.name, tasks_done: s?.tasks_done, asks_done: s?.asks_done, recent: s?.recent_done, last_ts: s?.last_event_ts,
    quota_pct: q?.ok ? q.remaining_pct : undefined, state_source: p?.source ? `${p.basis || ''}：${p.source}` : undefined, chat_label: ask ? `@${id}（チャットのメンションで依頼）` : undefined,
    chat: ask ? { can: true } : { can: false, reason: id === 'claude' ? '所長は代表との会話で動くため、チャットからは依頼できない' : a?.readiness === 'not_configured' ? '未接続（xAI の接続は未設定）のため、依頼できない' : a?.readiness === 'verified' ? '手動のみの研究員で、チャットからは依頼できない' : 'この研究員には直接依頼できない' } };
}
function openReportOf(id) {   // 研究員の日報（ポータルの日報の画面を、その研究員で絞って開く。非公開のみ）
  const u = '/reports?embed=1&who=' + encodeURIComponent(id);
  try { if (EMBED && parent !== window && parent.switchView) { parent.switchView('reports'); const f = parent.document.querySelector('#reportsView iframe'); if (f) f.src = u; return; } } catch (_) { }
  location.href = '/reports?who=' + encodeURIComponent(id); }
function openChatOf(id) { if (EMBED && parent !== window) { try { parent.postMessage({ type: 'lab-chat', to: id }, location.origin); return; } catch (_) { } } location.href = '/#chat?to=' + encodeURIComponent(id); }
const pfOpen = id => { if (!PF) { pfWant = id; return; } if (PF.has(id)) PF.openProfile(id); };
import('../profile.js').then(m => m.initProfiles({ THREE, makeFigure, real: realOf, pub: PUB, canEdit: !PUB, face: id => portrait(id),
    focus: id => { const c = chOf(id); if (!c || c.hidden) return; focusOn(new THREE.Box3().setFromObject(c.root)); $('back').classList.add('on'); },   // 会いに行く：その場所へ寄る（追いかけない）
    follow: id => { const c = chOf(id); if (c && !c.hidden) showCard(c); },   // 追いかける：今の詳細カードを出して追従する
    openChat: PUB ? null : openChatOf, openReport: PUB ? null : openReportOf, showActivity: PUB ? null : id => { const c = chOf(id); if (c && !c.hidden) showCard(c); } }))
  .then(p => { PF = p; PROF = p.profiles; panel(); if (pfWant) { const w = pfWant; pfWant = null; pfOpen(w); } }).catch(e => console.warn('profile.js', e));
addEventListener('message', e => { if (e.origin === location.origin && e.source === parent && e.data?.type === 'lab-profile') pfOpen(String(e.data.id)); });   // 親の画面（ポータル）から「この研究員のプロフィールを開く」
function panel() {
  const pnOn = $('pn').classList.contains('on');
  if (pnOn) { if (!PF) $('ags').innerHTML = '<div class="ev">プロフィールを読み込んでいる</div>'; else { if (!$('pfl')) $('ags').innerHTML = '<div id="pfl"></div><p class="nt" id="pfn"></p>'; PF.renderList($('pfl'));
    $('pfn').textContent = 'カードを選ぶとプロフィールが開く。性格・ステータス・セリフは架空のキャラクター設定で、実際の AI の性能評価ではない。dot は受付の演出専用で、研究員の数に入れない。'; } }
  $('evs').innerHTML = state.ev.map(m => `<div class="ev"><b>${esc(m.from)}</b>→ ${esc(m.channel)}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(String(m.text).replace(/\s+/g, ' ').slice(0, 40))}</span></div>`).join('') || '<div class="ev">まだない</div>';
  if (DEMO) renderSB(null);
}
// ---------- 経路の確認表示（?debug=nav、LAB-SPEC-physics.md 12 節）。公開版では作らない ----------
// 赤＝通れない、緑＝体格 M で通れる、青＝歩いている経路、黄＝利用位置（予約済みは橙）。右上の表に、ドアの状態・予約・ゲートの列・直近の失敗の理由
const NAVDBG = Q.get('debug') === 'nav' && !PUB ? (() => { const q = 4, cv = document.createElement('canvas'); cv.width = NX * q; cv.height = NZ * q; const g = cv.getContext('2d'), base = document.createElement('canvas'); base.width = cv.width; base.height = cv.height;
  const bg = base.getContext('2d'), G = NW.CLS.M; for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const n = idx(i, j); if (!NW.RAW[n] && !G[n]) continue; bg.fillStyle = NW.RAW[n] ? 'rgba(220,40,40,.55)' : 'rgba(40,190,80,.22)'; bg.fillRect(i * q, j * q, q, q); }
  const tex = new THREE.CanvasTexture(cv), m = new THREE.Mesh(new THREE.PlaneGeometry(NX * CS, NZ * CS), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(NX * CS / 2, 0.06, NZ * CS / 2); m.renderOrder = 5; S.add(m);
  const pan = document.createElement('pre'); pan.style.cssText = 'position:fixed;left:8px;bottom:8px;z-index:50;max-width:46vw;max-height:40vh;overflow:auto;margin:0;padding:6px 8px;font:11px/1.35 monospace;white-space:pre-wrap;background:rgba(255,255,255,.92);border:1px solid #9aa;color:#123'; document.body.appendChild(pan);
  let t = 0; const P = (x, z) => [x / CS * q, z / CS * q];
  return dt => { if ((t -= dt) > 0) return; t = 0.25; g.clearRect(0, 0, cv.width, cv.height); g.drawImage(base, 0, 0);
    for (const u of Object.values(NW.uses)) { g.fillStyle = RESV.has(u.key) ? '#f80' : '#ec0'; const [x, z] = P(u.x, u.z); g.fillRect(x - 4, z - 4, 8, 8); }
    g.lineWidth = 3; g.strokeStyle = '#2255ee'; for (const c of chars) { if (c.hidden || !c.cur?.path?.length) continue; const p = c.root.position; g.beginPath(); g.moveTo(...P(p.x, p.z)); for (const [x, z] of c.cur.path) g.lineTo(...P(x, z)); g.stroke(); }
    for (const c of chars) { if (c.hidden) continue; const p = c.root.position, [x, z] = P(p.x, p.z); g.strokeStyle = c.waitT > 0.5 ? '#d00' : '#124'; g.beginPath(); g.arc(x, z, bodyOf(c).r / CS * q, 0, 7); g.stroke(); }
    for (const d of DOORS) if (d.leafy) { const [x, z] = P(d.x, d.z); g.fillStyle = { closed: '#c22', opening: '#e90', open: '#2a2', closing: '#e90', in_use: '#26c' }[d.st] || '#888'; g.fillRect(x - 6, z - 6, 12, 12); }
    tex.needsUpdate = true;
    const ds = DOORS.filter(d => d.leafy).map(d => `${d.a}-${d.b}:${d.st}${d.res.size ? '(' + d.res.size + ')' : ''}`).join(' '), rv = [...RESV].map(([k, c]) => `${k}=${c.key}`).join(' ');
    pan.textContent = `ドア ${ds}\n予約 ${RESV.size}：${rv}\n受付の列 ${RQ.length}・退館の列 ${XQ.length}\n待ち ${stats.waits.toFixed(0)} 秒・引き直し ${stats.replans}・譲る ${stats.backoffs}・断念 ${stats.giveups}\n` + NAVLOG.slice(0, 8).map(e => `${e.t} ${e.who} ${NAVWHY[e.reason] || e.reason}`).join('\n'); }; })() : null;

// ---------- 寄る対象・ボタン・詳細・入力 ----------
const BX = (x0, x1, y0, y1, z0, z1) => new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1));
const ZCH = { lit: '文献', lead: '一般', srv: '定型作業', dev: '実装', rev: '研究設計', atr: '進捗' };
const EQ = [...EQP]; if (STAT) EQ.push({ id: 'quota', name: '充電場（共有の利用枠）', zone: 'nap', box: BX(FR['nap.charger'].x - 0.6, FR['nap.charger'].x + 0.6, 0, 2.0, FR['nap.charger'].z - 0.5, FR['nap.charger'].z + 0.5), note: () => `${STAT.p.service ?? '共有の利用枠'}。共有：${STAT.p.shared_by.map(id => (REG.agents.find(a => a.id === id) || {}).name ?? id).join('・')}。残量：${STAT.pct == null ? '不明（' + (STAT.p.remaining_note || '取得手段が未確認') + '）。ランプは灰色のまま、水位は描かない' : Math.round(STAT.pct) + '%'}。` });
const proxies = EQ.map(q => { const sz = q.box.getSize(new THREE.Vector3()), m = new THREE.Mesh(new THREE.BoxGeometry(sz.x, sz.y, sz.z), new THREE.MeshBasicMaterial({ visible: false })); q.box.getCenter(m.position); m.userData.eq = q; S.add(m); return m; });
const zoneName = zk => zk === 'sub' ? SUB.name : ZONES[zk].name, zoneOfCh = c => c.sub ? 'sub' : zoneOf(c.root.position.x, c.root.position.z);
const ST = { starting: '起動', running: '実行中', done: '完了', failed: '異常終了', unknown: '不明' }, mmss = s => `${Math.floor(s / 60)} 分 ${Math.floor(s % 60)} 秒`;
const card = $('card'); let cardPf = null, cardFn = null, shStage = 0, lastPT = (matchMedia('(pointer:coarse)').matches || innerWidth <= 560) ? 'touch' : 'mouse';
document.body.classList.toggle('tch', lastPT === 'touch');
const setPT = t => { const touch = t === 'touch'; if ((lastPT === 'touch') !== touch) { lastPT = t; document.body.classList.toggle('tch', touch); syncSh(); resize(); } };
const syncSh = () => document.documentElement.style.setProperty('--sh', (MOB() && card.classList.contains('on') ? card.offsetHeight : 0) + 'px');
lab.rectFn = () => { const W = innerWidth, H = innerHeight; if (!card.classList.contains('on')) return { x: 0, y: 0, w: W, h: H }; return MOB() ? { x: 0, y: 0, w: W, h: H - card.offsetHeight } : { x: 0, y: 0, w: W - 320, h: H }; };
const refocus = () => { if (lab.focus && lab.focus.rect) goTo(focusView(lab.focus.box, lab.rectFn(), null, view.zoom)); };
function setSheet(n) { shStage = n; if (!MOB()) return; card.classList.toggle('on', n > 0); card.classList.toggle('sm', n === 1); card.classList.toggle('lg', n === 2); syncSh(); refocus(); }   // 0 閉・1 小・2 大。閉じても、ズームと追従は解除しない
function renderCard() { const h = cardFn(); card.innerHTML = `<i class="grab"></i><button class="x" id="cx" aria-label="閉じる">×</button>` + (cardPf && PF?.has(cardPf) ? h.replace('</h3>', `</h3><button class="pfo" data-pf="${esc(cardPf)}">👤 プロフィールを見る</button>`) : h); $('cx').onclick = () => MOB() ? setSheet(0) : backAll(); }
function setCard(fn, pf = null) { cardFn = fn; cardPf = pf; closePanels(); renderCard(); card.classList.add('on'); $('back').classList.add('on'); document.body.classList.add('foc'); if (MOB()) setSheet(1); else syncSh(); }
function backAll() { clearTimeout(G.pend); lab.focus = null; cardFn = null; shStage = 0; card.classList.remove('on', 'sm', 'lg'); $('back').classList.remove('on'); document.body.classList.remove('foc'); syncSh(); goTo(FIT); }
$('back').onclick = backAll; addEventListener('keydown', e => e.key === 'Escape' && backAll());
function focusOn(box, ch, zm) { zm ??= MOB() ? (ch ? 3.0 : undefined) : undefined; lab.focus = { box, rect: true, ch, zm, at: clock.elapsedTime }; goTo(focusView(box, lab.rectFn(), zm)); }
const stopFollow = () => { if (lab.focus) lab.focus.ch = null; };
const msgRows = zk => { const ms = state.msgs.filter(m => m.channel === ZCH[zk]).slice(-4).reverse();
  return `<div class="row k">関連する発言（${esc(ZCH[zk] || '')}）</div>` + (ms.length ? ms.map(m => `<div class="row"><span class="k">${esc(m.from)}</span> ${esc(String(m.text).replace(/\s+/g, ' ').slice(0, 90))}</div>`).join('') : '<div class="row k">発言はない。</div>'); };
function placeInfo(title, tag, note, zk) {
  const here = chars.filter(c => !c.dying && !c.hidden && !c.role.decor && !c.role.recep && zoneOfCh(c) === zk), asg = Object.values(ROLES).filter(r => r.home === zk && !r.off).map(r => r.label.split('（')[0]);
  return () => `<h3>${esc(title)}</h3><div class="row"><span class="tag">${esc(tag)}</span><span class="k">${esc(typeof note === 'function' ? note() : note)}</span></div>`
    + (zk === 'sub' ? `<div class="row"><span class="k">実行中</span> ${(state.agents || []).filter(a => a.state === 'starting' || a.state === 'running').length} 件（席 ${SUB.seats.filter(s => s.used).length} / ${SUB.seats.length}${overflow ? `、+${overflow} は席に入りきらない` : ''}）</div>`
      : `<div class="row"><span class="k">担当</span> ${esc(asg.join('、') || '常駐の担当はいない')}</div>`)
    + `<div class="row"><span class="k">いま</span> ${here.length ? here.map(c => `${esc(c.role.label.split('（')[0])}${c.sub && !PUB ? '（' + esc(c.sv.description || '') + '）' : ''}：${c.real ? '作業中' : c.rest ? '休憩' : '待機'}`).join('<br>') : 'だれもいない'}</div>` + (zk === 'sub' || PUB || !ZCH[zk] ? '' : msgRows(zk)); }
const planRow = k => { const p = LASTSB?.permanent?.[k]?.plan, more = (+LASTSB?.permanent?.[k]?.plan_total || 0) - (p?.length || 0); return Array.isArray(p) && p.length ? `<div class="row"><span class="k">定期タスク</span> ${p.map(q => `${esc(q.time)} ${esc(q.name)}`).join('、')}${more > 0 ? `（次の ${p.length} 件。ほか ${more} 件）` : ''}</div>` : ''; };   // 秘書（Duet・Muse）が自分で予約して実行する作業
// 夜勤さんの直近の勤務（終了時刻と、種類ごとの件数）。読めない項目は「不明」と出す
const hm = t => new Date(t * 1000).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' });
const shiftRow = k => { const p = LASTSB?.permanent?.[k]; if (k !== 'night' || !p) return ''; const L = p.shift?.last, c = L?.counts && Object.entries(L.counts);
  return `<div class="row"><span class="k">直近の勤務</span> ${L ? `${hm(L.at)} に終了<br>${c ? c.map(([n, v]) => `${esc(n)} ${+v} 件`).join('、') || '終えた作業は無い' : '件数は不明'}` : '不明'}</div>`; };   // 次の勤務は、定期タスクの行（planRow）に出す
// バックグラウンドのタスクと、使用中のツール（所長のカード）。公開版は件数・種類・経過時間と、ツールの種類のみ
const BGK = { shell: 'シェル', monitor: '監視' }, TLK = { wait: '待つ（タスクの完了待ち）', command: 'コマンド', read: '読む・探す', write: '書く・直す', web: 'ウェブ', agent: 'サブエージェントの起動', mcp: 'MCP', other: 'その他' };
const bgRow = k => { if (k !== 'claude') return ''; const b = LASTSB?.bg, ts = b?.tasks || [], now = LASTSB?.now ?? Date.now() / 1000, el = t => { const m = Math.max(0, Math.round((now - t.t0) / 60)); return m < 60 ? `${m} 分` : `${Math.floor(m / 60)} 時間 ${m % 60} 分`; };
  return (b?.tool ? `<div class="row"><span class="k">使用中のツール</span> ${esc(TLK[b.tool.kind] || TLK.other)}${!PUB && b.tool.name ? `（${esc(b.tool.name)}）` : ''}</div>` : '')
    + (ts.length ? `<div class="row"><span class="k">バックグラウンド</span> ${ts.length} 件<br>${ts.slice(0, 8).map(t => `${BGK[t.kind] || ''} ${el(t)}${!PUB && t.desc ? '：' + esc(t.desc) : ''}`).join('<br>')}</div>` : ''); };
function showCard(c) {
  const k = c.key; if (k === 'dotsec') { setCard(secCard, k); return focusOn(new THREE.Box3().setFromObject(c.root), c); } if (c.role.recep) return showRecep();
  if (PUB) { const a = c.sub ? SUBREG : c.role.a, tp = c.sub ? null : actOf(k)?.items?.[0]?.topic, st = LASTSB?.permanent?.[k]?.state === 'unknown' && k === 'night' ? '不明' : c.real ? '作業中' + (tp ? `（${tp}）` : '') : a?.readiness === 'not_configured' && a?.life?.while_offline ? '未接続（演出として生活中）' : c.rest ? '休憩' : '待機', o = a?.look?.origin;   // 公開版：名前・部署・状態・由来だけ
    setCard(() => `<h3>${esc(c.role.label)}</h3><div class="row"><span class="tag">${st}</span></div>` + (a?.dept ? `<div class="row"><span class="k">部署</span> ${esc(a.dept)}</div>` : '') + (c.sub ? '' : shiftRow(k) + planRow(k) + bgRow(k)) + (o ? `<div class="row"><span class="k">由来</span> ${esc(o)}</div>` : ''), c.key); return focusOn(new THREE.Box3().setFromObject(c.root), c); }
  if (c.sub) { setCard(() => { const sv = c.sv, par = sv.depth > 1 && subs.get(sv.parent) ? `サブエージェント「${subs.get(sv.parent).sv.description}」` : sv.owner === 'codex' ? 'Codex' : 'Claude（所長）', now = Date.now() / 1000;
      return `<h3>${esc(c.role.label)}</h3><div class="row"><span class="tag">${esc(ST[sv.state])}</span><span class="k">${esc(sv.basis)}</span></div><div class="row"><span class="k">依頼</span> ${esc(sv.description)}</div>`
        + `<div class="row"><span class="k">親</span> ${esc(par)}（深さ ${sv.depth}）</div><div class="row"><span class="k">モデル</span> ${esc(MODEL(sv.model))}</div><div class="row"><span class="k">経過時間</span> ${mmss(Math.max(0, (sv.t1 || now) - sv.t0))}</div>`
        + `<div class="row"><span class="k">仕事の種類</span> ${TYPELBL[c.subType]}（帽子と道具で区別）</div><div class="row"><span class="k">由来</span> ${esc(SUBREG?.look?.origin ?? '未記載')}</div><div class="row k" style="font-size:10px">出典：${esc(sv.source)}</div>`; }); return focusOn(new THREE.Box3().setFromObject(c.root), c); }
  setCard(() => { const a = c.role.a, act = actOf(k), items = act && act.working ? (act.items || []).filter(i => !i.sub) : [], st = LASTSB?.permanent?.[k]?.state === 'unknown' && k === 'night' ? '不明（稼働状況を読めない）' : c.real ? '作業中' : a?.readiness === 'not_configured' && a?.life?.while_offline ? '未接続（演出として生活中）' : a?.readiness === 'not_configured' ? '未接続' : '待機中', mine = state.msgs.filter(m => WHO(m.from) === k).slice(-3).reverse(), b = c.busy || { doing: 0, n: 0, sb: 0 }, pl = a && POOL[a.quota_pool];
    return `<h3>${esc(c.role.label)}</h3><div class="row"><span class="tag">${esc(st)}</span>${a?.readiness === 'verified' ? '<span class="tag">手動のみ</span>' : ''}<span class="k">${esc(c.role.job)}</span></div>`
    + (a ? `<div class="row"><span class="k">部署</span> ${esc(a.dept)}　<span class="k">モデル</span> ${esc(a.model ?? '不明')}<div class="k">${esc((READY[a.readiness] || a.readiness).split('（')[0])}${a.readiness_note ? '：' + esc(a.readiness_note) : ''}</div></div>` : '')
    + (items.length ? items.map(it => `<div class="row"><span class="tag">${esc(it.kind)}</span>${it.ask ? `<div><span class="k">依頼</span> ${esc(it.ask)}</div>` : ''}${it.doing ? `<div><span class="k">今の作業</span> ${esc(it.doing)}</div>` : ''}</div>`).join('') : '<div class="row k">今のタスクはない。</div>')
    + (a ? `<div class="row"><span class="k">忙しさ</span> 割り当て ${b.doing} 件、実行中 ${b.n} 件${b.sb ? `、サブエージェント ${b.sb} 体` : ''}（机の書類の山の高さ。疲れとは別）</div>` : '')
    + (pl ? `<div class="row"><span class="k">利用枠</span> ${esc(pl.p.service ?? '')}：残量 ${pl.pct == null ? '不明（計測なし）' : Math.round(pl.pct) + '%'}${c.fat > 0 ? '。疲れの表示中' : ''}</div>` : '')
    + `<div class="row k">直近の発言</div>` + (mine.length ? mine.map(m => `<div class="row"><span class="k">${esc(m.channel)}</span> ${esc(String(m.text).replace(/\s+/g, ' ').slice(0, 90))}</div>`).join('') : '<div class="row k">発言はない。</div>')
    + (a?.look ? `<div class="row"><span class="k">造形</span> ${esc(a.look.silhouette)}</div><div class="row"><span class="k">由来</span> ${esc(a.look.origin ?? '未記載')}</div>` : ''); }, k);
  const p = c.root.position; c.faceUntil = clock.elapsedTime + 8; c.faceTo = new THREE.Vector3(p.x + 10, 0, p.z + 10); focusOn(new THREE.Box3().setFromObject(c.root), c); }
function showPlace(zk, q) { const z = zk === 'sub' ? SUB : ZONES[zk]; setCard(q ? placeInfo(q.name, '設備（' + zoneName(zk) + '）', q.note, zk) : placeInfo(zoneName(zk), '部屋', '', zk));
  focusOn(q ? q.box : BX(z.x - z.w / 2, z.x + z.w / 2, 0, 2.2, z.z - z.d / 2, z.z + z.d / 2), undefined, MOB() ? (q ? 2.4 : 'room') : undefined); }

// ---------- 対象の選択：キャラクター ＞ 設備 ＞ 部屋 の順。スマホは判定の範囲を広げる（キャラクター半径 28 px 以上、設備は 44 × 44 px 以上）----------
const ray = new THREE.Raycaster(), PLN = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), ROOMS_BY_H = [...ROOMS].sort((a, b) => b.floor_h - a.floor_h), tmpV = new THREE.Vector3();
const scr = (p) => { tmpV.copy(p).project(cam); return [(tmpV.x + 1) / 2 * innerWidth, (1 - tmpV.y) / 2 * innerHeight]; };
function pickAt(cx, cy, touch) {
  const r = cv.getBoundingClientRect(); ray.setFromCamera({ x: (cx - r.left) / r.width * 2 - 1, y: -(cy - r.top) / r.height * 2 + 1 }, cam);
  const bh = ray.intersectObjects(BOARDS.flatMap(id => FAC[id].screens), false)[0]; if (bh) { const l = FAC[BOARDS.find(id => FAC[id].screens.includes(bh.object))].pick(bh)?.link; if (l && !PUB) return { link: l }; }   // 掲示板の項目：ポータルの画面を開く（公開版は link が無い）
  const live = chars.filter(c => !c.dying && !c.role.decor && !c.hidden), hit = ray.intersectObjects(live.map(c => c.root), true)[0]; if (hit && hit.object.userData.chRoot) return { ch: hit.object.userData.chRoot };
  { const th = ray.intersectObjects(TRAYS.map(id => FAC[id].group), true)[0]; if (th) return { tray: th.object.userData.fac }; }   // 部門の受け台：滞留のボトムシート
  if (touch) { let best = null, bd = 1e9; for (const c of live) { const [x, y] = scr(c.root.position.clone().setY(c.root.position.y + c.r.top * c.root.scale.y * 0.5)), d = Math.hypot(x - cx, y - cy), rad = Math.max(28, c.r.top * c.root.scale.y * ppuNow() * COSP * 0.6); if (d <= rad && d < bd) { bd = d; best = c; } } if (best) return { ch: best };
    let be = null, ba = 1e9; for (const q of EQ) { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const c of corners(q.box)) { const [x, y] = scr(c); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, hw = Math.max(22, (x1 - x0) / 2), hh = Math.max(22, (y1 - y0) / 2); if (Math.abs(cx - mx) <= hw && Math.abs(cy - my) <= hh) { const a = hw * hh; if (a < ba) { ba = a; be = q; } } } if (be) return { eq: be }; }
  else { const eh = ray.intersectObjects(proxies, false)[0]; if (eh) return { eq: eh.object.userData.eq }; }
  const p = new THREE.Vector3(); for (const rm of ROOMS_BY_H) { PLN.constant = -rm.floor_h; if (ray.ray.intersectPlane(PLN, p) && p.x >= rm.x && p.x < rm.x + rm.w && p.z >= rm.z && p.z < rm.z + rm.d) return { zone: rm.id }; }
  return {}; }
function act(h) { if (h.link) return openLink(h.link); if (h.tray) return showBacklog(h.tray); if (h.eq?.id === 'bell') ringBell(); if (h.eq?.id === 'infomon') return showRecep(h.eq.box); if (h.ch) { if (!h.ch.sub && PF?.has(h.ch.key)) pfOpen(h.ch.key); else showCard(h.ch); } else if (h.eq) showPlace(h.eq.zone, h.eq); else if (h.zone) showPlace(h.zone); else if (MOB() && card.classList.contains('on')) setSheet(0); else if (lab.focus) backAll(); }
// ---------- 入力。PC（マウス）とスマホ（タッチ）は pointerType で分け、共通のカメラ操作（panBy・zoomAt・goTo・focusOn）を呼ぶ ----------
const G = { s: 'idle', pend: 0, long: 0, last: null, noTap: false, pinch: null, log: [] }, TP = new Map(), tip = $('tip');
let mdown = null, mdrag = false, mpend = 0, active = false;
cv.addEventListener('pointerdown', e => { setPT(e.pointerType === 'pen' ? 'mouse' : e.pointerType); if (e.pointerType === 'touch') return touchDown(e); mdown = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY }; mdrag = false; if (EMBED) { active = true; document.body.classList.add('act'); } try { cv.setPointerCapture(e.pointerId); } catch (_) { } });
cv.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return touchMove(e);
  if (mdown && (e.buttons & 1)) { if (!mdrag && Math.hypot(e.clientX - mdown.x, e.clientY - mdown.y) > 6) { mdrag = true; stopFollow(); tip.style.display = 'none'; } if (mdrag) { panBy(e.clientX - mdown.lx, e.clientY - mdown.ly); mdown.lx = e.clientX; mdown.ly = e.clientY; cv.style.cursor = 'grabbing'; return; } }
  const h = pickAt(e.clientX, e.clientY, false), c = h.ch; cv.style.cursor = c || h.eq || h.zone ? 'pointer' : 'default'; if (!c) { tip.style.display = 'none'; return; }
  tip.innerHTML = `<b>${esc(c.role.label)}</b><br><span style="color:#5b6878">${esc(PUB ? (c.real ? '作業中' : c.rest ? '休憩' : '待機') : String(c.sub ? c.sv.description : c.task || (c.role.off ? '未導入' : '待機')).slice(0, 60))}</span>`; Object.assign(tip.style, { display: 'block', left: e.clientX + 14 + 'px', top: e.clientY + 10 + 'px' }); });
cv.addEventListener('pointerup', e => { if (e.pointerType === 'touch') return touchUp(e, false); const was = mdown, drag = mdrag; mdown = null; mdrag = false; if (!was || drag) return;
  clearTimeout(mpend); const x = e.clientX, y = e.clientY; mpend = setTimeout(() => act(pickAt(x, y, false)), 300); });   // 1 回目のクリックは 300 ms 保留し、ダブルクリックなら取り消す
cv.addEventListener('dblclick', e => { clearTimeout(mpend); backAll(); });
cv.addEventListener('pointercancel', e => { if (e.pointerType === 'touch') touchUp(e, true); mdown = null; });
cv.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') { tip.style.display = 'none'; } });
cv.addEventListener('wheel', e => { if (EMBED && !(e.ctrlKey || e.metaKey) && !active) return; e.preventDefault(); zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0015) * (e.ctrlKey ? 3 : 1))); stopFollowIfMoved(); }, { passive: false });
const stopFollowIfMoved = () => { };
addEventListener('blur', () => { active = false; document.body.classList.remove('act'); }); document.addEventListener('pointerdown', e => { if (EMBED && e.target !== cv) { active = false; document.body.classList.remove('act'); } }, true);
// タッチ：状態は idle（待機）・down（押下中）・long（長押し）・pan（1 本指の平行移動）・pinch・after（ピンチの後に残った指）・ign（全体表示中のスワイプ。ページのスクロールに渡す）
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), mid2 = () => { const [a, b] = [...TP.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: dist(a, b) }; };
function touchDown(e) { try { cv.setPointerCapture(e.pointerId); } catch (_) { } TP.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now() });
  if (TP.size === 2) { clearTimeout(G.long); clearTimeout(G.pend); G.last = null; G.s = 'pinch'; G.noTap = true; G.pinch = mid2(); return; }
  if (TP.size === 1) { G.s = 'down'; G.noTap = false; clearTimeout(G.long); const x = e.clientX, y = e.clientY;
    G.long = setTimeout(() => { if (G.s !== 'down') return; const p = [...TP.values()][0]; if (!p || Math.hypot(p.x - p.x0, p.y - p.y0) >= 10) return; const h = pickAt(x, y, true); if (h.ch) { G.s = 'long'; G.noTap = true; clearTimeout(G.pend); G.last = null; showCard(h.ch); ring(h.ch); } }, 500); } }
function touchMove(e) { const p = TP.get(e.pointerId); if (!p) return; const ox = p.x, oy = p.y; p.x = e.clientX; p.y = e.clientY;
  if (G.s === 'pinch' && TP.size === 2) { const m = mid2(), q = G.pinch; if (q.d > 0 && m.d > 0) { if (lab.focus?.ch) zoomAt(innerWidth / 2, innerHeight / 2, m.d / q.d); else { zoomAt(m.x, m.y, m.d / q.d); panBy(m.x - q.x, m.y - q.y); } } G.pinch = m; return; }
  if (TP.size !== 1) return; const mv = Math.hypot(p.x - p.x0, p.y - p.y0);
  if (G.s === 'down' && mv >= 10) { clearTimeout(G.long); G.noTap = true; if (zoomed()) { G.s = 'pan'; stopFollow(); } else G.s = 'ign'; }
  if (G.s === 'pan') panBy(p.x - ox, p.y - oy); }
function touchUp(e, cancel) { const p = TP.get(e.pointerId); TP.delete(e.pointerId); if (!p) return;
  if (G.s === 'pinch') { if (TP.size === 1) G.s = 'after'; else if (TP.size === 0) G.s = 'idle'; return; }
  if (TP.size > 0) return; clearTimeout(G.long); const st = G.s; G.s = 'idle'; if (cancel || st !== 'down' || G.noTap) return;
  const now = performance.now(), mv = Math.hypot(p.x - p.x0, p.y - p.y0); if (mv >= 10 || now - p.t0 >= 500) return; const pt = { t: now, x: p.x, y: p.y };
  if (G.last && now - G.last.t <= 300 && dist(G.last, pt) <= 24) { clearTimeout(G.pend); G.last = null; backAll(); }   // ダブルタップ：1 回目の処理は取り消し、全体表示へ戻る
  else { G.last = pt; clearTimeout(G.pend); G.pend = setTimeout(() => { G.last = null; act(pickAt(pt.x, pt.y, true)); }, 300); } }   // 1 回目のタップは 300 ms 保留
function ring(ch) { const [x, y] = scr(ch.root.position), d = document.createElement('div'); d.className = 'ring'; d.style.left = x + 'px'; d.style.top = y + 'px'; ov.append(d); setTimeout(() => d.remove(), 800); }   // 長押しが成立したことを、足元の輪で一度だけ示す
// ボトムシート：上にスワイプで広がり、下にスワイプで縮む・閉じる。シートの上の操作は背後の 3D に伝えない
let sw = null;
card.addEventListener('pointerdown', e => { e.stopPropagation(); if (!MOB()) return; if (shStage === 2 && !e.target.closest('.grab') || e.target.closest('button')) return; sw = { y: e.clientY }; try { card.setPointerCapture(e.pointerId); } catch (_) { } });
card.addEventListener('pointerup', e => { e.stopPropagation(); if (!sw) return; const dy = e.clientY - sw.y; sw = null; if (dy < -40) setSheet(Math.min(2, shStage + 1)); else if (dy > 40) setSheet(shStage - 1); });
card.addEventListener('pointermove', e => e.stopPropagation()); card.addEventListener('click', e => { e.stopPropagation(); const b = e.target.closest('[data-pf]'); if (b) pfOpen(b.dataset.pf); const l = e.target.closest('[data-link]'); if (l) openLink(l.dataset.link); });
// ---------- 常に出す 4 つのボタン（全体表示・再生/一時停止・全画面・メニュー）----------
const closePanels = () => { for (const p of ['pn', 'menu']) $(p).classList.remove('on'); };
const ICN = { play: '<path d="M7 5l12 7-12 7z"/>', pause: '<path d="M8 5v14M16 5v14"/>' };
$('bReset').onclick = backAll;
$('bPlay').onclick = () => { lab.paused = !lab.paused; $('bPlay').classList.toggle('on', lab.paused); $('bPlay').querySelector('svg').innerHTML = lab.paused ? ICN.play : ICN.pause; $('bPlay').title = lab.paused ? '再生' : '一時停止'; if (!lab.paused) { lab.firstApply = false; apply(); } };   // 3D の動きだけを止める。実際の処理は止めない
let fsFallback = false;
const fsOn = () => document.fullscreenElement || fsFallback;
function setFs(on) { if (on) { const t = document.documentElement; if (document.fullscreenEnabled && t.requestFullscreen) t.requestFullscreen().catch(() => fbFs(true)); else fbFs(true); } else { if (document.fullscreenElement) document.exitFullscreen(); if (fsFallback) fbFs(false); } }
function fbFs(on) { fsFallback = on; document.body.classList.toggle('fsfb', on); try { parent !== window && parent.postMessage({ type: 'lab-maximize', on }, location.origin); } catch (_) { } if (on) history.pushState({ labfs: 1 }, ''); $('bFs').classList.toggle('on', on); resize(); }
document.addEventListener('fullscreenchange', () => { $('bFs').classList.toggle('on', !!document.fullscreenElement); resize(); });
addEventListener('popstate', () => { if (fsFallback) fbFs(false); });
$('bFs').onclick = () => setFs(!fsOn());
const MENU = [['所属研究員', () => { backAll(); $('pn').classList.add('on'); panel(); }], ['部屋の選択', 'rooms'], ['アニメーションの速度'], ['おまかせ観察'], ['リアルタイムと履歴の再生'], ['撮影'], ['昼夜'], ['効果音', 'sfx'], ['館内放送'], ['混雑の表示'], ['ラベル'], ['描画の品質と軽量モード'], ['そのほかの設定']];
$('menu').innerHTML = MENU.map(([n, f], i) => f ? `<button data-i="${i}">${n}</button>` : `<button disabled class="soon">${n}<small>準備中</small></button>`).join('');
$('menu').onclick = e => { const b = e.target.closest('button[data-i]'); if (!b) return; const f = MENU[+b.dataset.i][1]; if (f === 'sfx') return sfxMenu(); if (f === 'rooms') { $('menu').innerHTML = `<button data-back="1">‹ 戻る</button>` + ROOMS.map(r => `<button data-r="${r.id}">${esc(ZONES[r.id].name)}</button>`).join(''); return; } closePanels(); f(); };
$('menu').addEventListener('click', e => { const b = e.target.closest('button[data-r],button[data-back]'); if (!b) return; if (b.dataset.back) { $('menu').innerHTML = MENU.map(([n, f], i) => f ? `<button data-i="${i}">${n}</button>` : `<button disabled class="soon">${n}<small>準備中</small></button>`).join(''); return; } closePanels(); showPlace(b.dataset.r); });
function sfxMenu() { $('menu').innerHTML = `<button data-back="1">‹ 戻る</button><button data-sfx="t" style="min-height:44px">効果音<small>${SFX.on ? 'ON' : 'OFF'}</small></button>`
  + `<label style="display:flex;align-items:center;gap:8px;min-height:44px;padding:0 10px;font-size:13px">音量<input id="sfxv" type="range" min="0" max="1" step="0.05" value="${SFX.vol}" style="flex:1;height:44px"></label><button data-sfx="p" style="min-height:44px">試しに鳴らす（呼び鈴）</button>`;
  $('sfxv').oninput = e => { SFX.vol = +e.target.value; localStorage['lab.sfxVol'] = SFX.vol; }; }
$('menu').addEventListener('click', e => { const b = e.target.closest('button[data-sfx]'); if (!b) return; if (b.dataset.sfx === 't') { SFX.on = !SFX.on; localStorage['lab.sfx'] = SFX.on ? '1' : '0'; sfxCtx(); sfxMenu(); } else sfx('bell'); });
$('bMenu').onclick = () => { const on = !$('menu').classList.contains('on'); closePanels(); $('menu').classList.toggle('on', on); };
for (const el of [$('btns'), $('menu'), $('pn')]) for (const t of ['pointerdown', 'pointerup', 'pointermove', 'wheel']) el.addEventListener(t, e => e.stopPropagation());
// 4 つのボタンは、建物の外接箱（画面上）と重ならない角へ置く：縦 → 横 → 2×2 の順に試す
function placeBtns() { const bt = $('btns'), W = innerWidth, H = innerHeight, f = FIT; if (!f.bw) return; const sh = MOB() && card.classList.contains('on') ? card.offsetHeight : 0, THREE_ = THREE.Vector3;
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const sv = { t: view.t.clone(), z: view.zoom }; for (const c of corners(LAB_BOX)) { const p = c.clone().sub(view.t).applyMatrix4(AXI), k = innerHeight / (2 * HALF) * view.zoom, x = W / 2 + p.x * k, y = H / 2 - p.y * k; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const opts = [['', 44, 188], ['row', 188, 44], ['grid', 88, 88]]; let best = null, ba = 1e12; for (const [cl, w, h] of opts) { const bx = W - 6 - w, by = H - 6 - sh - h, ox = Math.max(0, Math.min(bx + w, x1) - Math.max(bx, x0)), oy = Math.max(0, Math.min(by + h, y1) - Math.max(by, y0)), a = ox * oy; if (a < ba) { ba = a; best = cl; } if (a === 0) break; }
  bt.className = best; }

export { SFX, sfx, OUTSIDE, recepInfo, drawMon, panel, NAVDBG, EQ, cardFn, shStage, setPT, renderCard, setCard, backAll, focusOn, showCard, showPlace, scr,
  pickAt, G, active, fsOn, placeBtns };
