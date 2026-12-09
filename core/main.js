// lab/core/main.js：起動：検証用の globalThis.__lab を作り、画面の大きさを合わせて描画を始める（index.html から読み込む唯一のモジュール）。
// 担当と書き換えの規則は lab/core/OWNERS.md。元は lab/index.html の 1 つの <script type="module">（2026-12-07 に分けた）。
import './ui.js?v=chatfix-1';   // 評価の順番を元の 1 ファイルと同じにする（前のモジュールの評価が終わってから、このモジュールを評価する）
import * as NAV from '../nav.js';
import { lab } from './state.js';
import { EMBED, POOL, NW, ROOMS } from './config.js';
import { R, cam, CAMANGLE, CAMDIR, view, FIT, setCam, focusView, goTo, panBy, zoomAt, resize, simT, frame } from './scene.js';
import { FAC, pollBoard, openLink, showBacklog } from './roundb.js';
import { ZONES, DOORS, FADE, doorLeaves, checklist, sheet, SUB, GATE, STAT } from './building.js';
import { CS, NX, NZ, idx, bodyOf, rawAt, infAt, stats, NAVLOG, freeNear, route, gateBlocked, crowd, ARC, deliver, RQ, XQ, RLOG, RC, entrySteps, exitSteps, RESV,
  routeCheck, goTo2 } from './movement.js';
import { chars, team, SP, piles, D, welcome, subs, reconcileSubs } from './characters.js';
import { lifeTarget, applyLife, updateHuman } from './life-client.js';
import { state, apply, handoff, demoPhase } from './data.js?v=chatfix-1';
import { SFX, sfx, OUTSIDE, recepInfo, EQ, shStage, setPT, backAll, showCard, showPlace, scr, pickAt, G, active, fsOn, placeBtns } from './ui.js?v=chatfix-1';

// ---------- 起動 ----------
globalThis.__lab = { RQ, XQ, RC, RLOG, GATE, D, welcome, updateHuman, recepInfo, SFX, sfx, entrySteps, exitSteps, routeCheck, gateBlocked, goTo, focusView, setCam, zoomAt, panBy, POOL, SP, STAT, checklist, sheet, piles, R, demoPhase, handoff, team, chars, state, apply, deliver, ARC, cam, view, subs, reconcileSubs, SUB, stats, G, CAMDIR, CAMANGLE, route, freeNear, rawAt, infAt, ZONES, ROOMS, DOORS, EQ, FADE, doorLeaves, setPT, backAll, showCard, showPlace, pickAt, scr, get focus() { return lab.focus; }, get FIT() { return FIT; }, get paused() { return lab.paused; }, get shStage() { return shStage; }, get active() { return active; }, get fs() { return fsOn(); },
  navPng(k = 'M') { const c = document.createElement('canvas'), q = 3; c.width = NX * q; c.height = NZ * q; const g = c.getContext('2d'), G = NW.CLS[k]; for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const n = idx(i, j); g.fillStyle = NW.RAW[n] ? '#c33' : G[n] ? '#cfc' : '#e9b'; g.fillRect(i * q, j * q, q, q); }
    g.fillStyle = '#00f'; for (const ch of chars) g.fillRect(ch.root.position.x / CS * q - 3, ch.root.position.z / CS * q - 3, 6, 6); for (const d of DOORS) { g.fillStyle = '#fa0'; g.fillRect(d.x / CS * q - 4, d.z / CS * q - 4, 8, 8); } return c.toDataURL(); },
  NW, NAV, crowd, NAVLOG, RESV, FAC, pollBoard, showBacklog, openLink, goTo2, bodyOf, applyLife, lifeTarget, get simT() { return simT; },
  walkTest(n = 40) { const out = []; const rnd = a => a[Math.floor(Math.random() * a.length)], list = chars.filter(c => !c.sub && !c.role.decor && !c.role.recep && c.key !== 'human'); for (let i = 0; i < n; i++) setTimeout(() => { const c = rnd(list), r = rnd(ROOMS.filter(q => !OUTSIDE.has(q.id))), [x, z] = freeNear(r.x + 1 + Math.random() * (r.w - 2), r.z + 1 + Math.random() * (r.d - 2)); goTo2(c, x, z); }, i * 1500); } };
if (EMBED) { const post = () => { try { parent !== window && parent.postMessage({ type: 'lab-aspect', ratio: FIT.bw / FIT.bh }, location.origin); } catch (_) { } }; addEventListener('resize', post); setTimeout(post, 500); }
addEventListener('resize', placeBtns); const rs0 = resize; resize(); placeBtns(); setInterval(placeBtns, 1500); frame();
