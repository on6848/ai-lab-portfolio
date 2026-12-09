// D 案・本館 1 階の「顔の部屋」（担当 front）：受付・ロビー、展示・ショールーム、学会ホール、掲示板ラウンジ、東のロビー、応接室の家具・設備・表示面
// 使い方：import { build, SPOTS } from './d/interior/1f-front.js'; const meshes = build(scene, ctx, D)   （D は floors.json）
// 配置の正本は 1f-front-data.js（three を読まない。node の検査 1f-front-check.mjs と共有）
// 表示面（SCREENS）：私用（既定）は /api/ の記録を読み、● 実記録＋取得の時刻を付ける。共有版（?public=1・window.LAB_PUBLIC・ctx.public）は記録を取りに行かず、◇ 演出の絵だけを出す
// ctx.cast が真のとき、SPOTS の CAST の研究員を人形で置く（撮影・確認用。本番の動きは動きの担当の life-preview が置く）
import * as THREE from 'three';
import { Mesh, doll, LOOK, furniture } from './kit.js';
import { ITEMS, SCREENS, SPOTS, CAST, FLOOR_Y, HALL_MODES } from './1f-front-data.js';
export { SPOTS, ROUTES } from './1f-front-data.js';

const MINE = ['lab-1-lobby', 'control-1-lobby', 'control-1-guest', 'lab-1-showcase', 'lab-1-gallery', 'commons-1-gallery', 'control-1-exhibit', 'commons-1-hall', 'control-1-board'];
const SHOW = new Set(['guide', '研究', 'hall', 'poster', 'circle', 'event', 'photos']);   // 記録を読まない面（案内と演出）
const SECRET = /非公開の語/i;              // 非公開の研究は表示しない
const NAME = { claude: '所長（Opus）', sonnet: 'Sonnet', haiku: 'Haiku', codex: 'Codex', antigravity: 'Antigravity', copilot: 'Copilot', grok: 'Grok', hr: '人事', dot: 'dot（受付）', human: '代表', researcher: '代表' };
const clean = s => String(s ?? '').replace(/研究者[^\s、。]*/g, '代表');

export function build(scene, ctx = {}, D) {
  const f = D.buildings.find(b => b.id === 'hq').floors.find(l => l.level === 1), Y = f.y ?? FLOOR_Y;
  const pub = !!(ctx.public || globalThis.LAB_PUBLIC || new URLSearchParams(globalThis.location?.search || '').get('public') === '1');
  const M = new Mesh(), Gw = new Mesh(), Gc = new Mesh(), Gl = new Mesh(), out = [];
  const pick = m => (m === 'glowW' ? Gw : m === 'glowC' ? Gc : m === 'glass' ? Gl : M);
  const rotY = (x, y, z, ry, sx = 1, sy = 1, sz = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry || 0), new THREE.Vector3(sx, sy, sz));

  for (const it of ITEMS) {
    const T = pick(it.mat), y = Y + it.y;
    switch (it.k) {
      case 'box': T.box(it.x, y, it.z, it.w, it.h, it.d, it.ry, it.c); break;
      case 'faregate': furniture(M, { ...it, t: 'faregate', y0: it.y }, Y); break;   // 入館ゲート（kit.js のフラッパーゲートと案内板）
      case 'cyl': T.cyl(it.x, y, it.z, it.r0, it.r1, it.h, 14, it.c); break;
      case 'ball': T.ball(it.x, y, it.z, it.r, it.c); break;
      case 'disc': M.cyl(it.x, y, it.z, it.r, it.r, 0.01, 32, it.c); break;
      case 'pot': M.cyl(it.x, y, it.z, it.r0, it.r1 + 0.04, it.h, 10, '#d9d4c9'); M.ball(it.x, y + it.h + 0.45, it.z, 0.42, '#6fae5e', 1.4); break;
      case 'mic': M.cyl(it.x, y, it.z, 0.12, 0.12, 0.02, 8, '#3a3f47'); M.cyl(it.x, y, it.z, 0.012, 0.012, it.h, 4, '#3a3f47'); M.ball(it.x, y + it.h + 0.04, it.z, 0.045, '#2d2d2d'); break;
      case 'oval': M.addGeo(new THREE.CylinderGeometry(0.5, 0.5, 0.06, 28), '#f4f6f8', rotY(it.x, y + it.h - 0.03, it.z, it.ry, it.w, 1, it.d)); M.addGeo(new THREE.CylinderGeometry(0.32, 0.38, it.h - 0.06, 20), '#e4e8ec', rotY(it.x, y + (it.h - 0.06) / 2, it.z, it.ry, it.w * 0.8, 1, it.d * 0.8)); break;
      case 'logo': {   // 研究所のロゴ：紺の輪と、交わりながら進む 3 本の線（研究 の図）
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), it.face);
        M.addGeo(new THREE.TorusGeometry(0.85, 0.07, 8, 40), '#1F4E79', new THREE.Matrix4().compose(new THREE.Vector3(it.x, y, it.z), q, new THREE.Vector3(1, 1, 1)));
        const ex = new THREE.Vector3(1, 0, 0).applyQuaternion(q);
        ['#d97757', '#e8b84a', '#4fb3c9'].forEach((c, k) => { for (let i = 0; i < 12; i++) { const s = -0.66 + i * 0.12, yy = (k - 1) * 0.26 * Math.cos(s * 3.2 + k) ; M.addGeo(new THREE.BoxGeometry(0.13, 0.06, 0.05), c, new THREE.Matrix4().compose(new THREE.Vector3(it.x + ex.x * s, y + yy, it.z + ex.z * s), q, new THREE.Vector3(1, 1, 1))); } });
        break; }
      case 'knot': {   // 吹き抜けの吊り下げアート：(2,3) のトーラス結び目と木の輪、吊りケーブル
        M.addGeo(new THREE.TorusKnotGeometry(1.35, 0.1, 180, 8, 2, 3), '#f2f5f8', new THREE.Matrix4().compose(new THREE.Vector3(it.x, y, it.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0.4)), new THREE.Vector3(1, 1, 1.3)));
        M.addGeo(new THREE.TorusGeometry(2.0, 0.05, 6, 48), '#c9a46a', new THREE.Matrix4().compose(new THREE.Vector3(it.x, y + 0.2, it.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 + 0.25, 0.3, 0)), new THREE.Vector3(1, 1, 1)));
        for (let k = 0; k < 3; k++) { const a = k * 2.094; M.box(it.x + Math.cos(a) * 1.3, y + 1.4, it.z + Math.sin(a) * 1.3, 0.015, 7.2 - (y - Y) - 1.4, 0.015, 0, '#b8c0c8'); }
        Gc.ball(it.x, y - 1.0, it.z, 0.16, '#e3f1ff');
        break; }
      case 'citymodel': {   // 研究都市の立体模型（本館の円弧・水辺・木・データセンターの塔）
        M.box(it.x, y, it.z, it.w, it.h, it.d, it.ry, '#f4f1ea'); const top = y + it.h, s = Math.sin(it.ry), c = Math.cos(it.ry);
        const at = (u, v) => [it.x + c * u + s * v, it.z - s * u + c * v];   // u：台の長辺、v：短辺
        M.box(it.x, top, it.z, it.w - 0.1, 0.02, it.d - 0.1, it.ry, '#e3ead9');
        for (let i = 0; i < 11; i++) { const th = Math.PI * (0.15 + 0.7 * i / 10), [px, pz] = at(Math.cos(th) * 0.95, 0.42 - Math.sin(th) * 0.55); M.box(px, top, pz, 0.16, 0.1 + 0.04 * (i % 3), 0.1, it.ry - th + Math.PI / 2, i % 4 === 0 ? '#cfe3f3' : '#ffffff'); }
        { const [px, pz] = at(0, 0.15); M.box(px, top + 0.02, pz, 0.9, 0.006, 0.16, it.ry, '#9ccbe0'); }
        for (const [u, v] of [[-0.9, -0.45], [-0.5, -0.5], [0.6, -0.48], [1.0, -0.3], [0.1, -0.15]]) { const [px, pz] = at(u, v); M.cyl(px, top, pz, 0.01, 0.01, 0.04, 4, '#8a6f52'); M.ball(px, top + 0.07, pz, 0.045, '#6fae5e'); }
        { const [px, pz] = at(1.1, 0.5); M.box(px, top, pz, 0.16, 0.35, 0.16, it.ry, '#3b4456'); }
        break; }
    }
  }

  // ガラスの展示ケース：自分の部屋の展示台（floors.json の plinth）の上に被せる。研究員の紹介の部屋では中に小さな像
  const looks = ['claude', 'sonnet', 'haiku', 'codex', 'antigravity', 'copilot'];
  let li = 0;
  for (const r of f.rooms.filter(r => MINE.includes(r.id))) for (const it of r.items.filter(i => i.t === 'plinth')) {
    Gl.box(it.x, Y + it.h, it.z, it.w * 0.92, 0.75, it.d * 0.92, it.ry, '#dceefa');
    Gc.box(it.x, Y + it.h + 0.75, it.z, it.w * 0.92, 0.03, it.d * 0.92, it.ry, '#eaf4ff');
    if (r.id === 'commons-1-gallery') { const L0 = LOOK[looks[li++ % looks.length]]; M.box(it.x + 0.28, Y + it.h, it.z + 0.28, 0.22, 0.28, 0.16, it.ry, L0.c); M.ball(it.x + 0.28, Y + it.h + 0.36, it.z + 0.28, 0.1, L0.c); }
    else { M.box(it.x - 0.25, Y + it.h, it.z + 0.2, 0.3, 0.02, 0.21, it.ry + 0.2, '#fffdf6'); M.box(it.x - 0.25, Y + it.h + 0.02, it.z + 0.2, 0.3, 0.02, 0.21, it.ry + 0.25, '#fbfaf4'); }   // 論文の冊子
  }

  // 研究員（確認用）：CAST の人形。指差しの姿勢は腕の棒を視線の先へ向ける
  if (ctx.cast) {
    for (const s of SPOTS) (CAST[s.id] || []).forEach((who, i) => {
      const t = s.seats[i]; if (!who || !t) return;
      doll(M, who, D.body, t.x, t.y, t.z, t.rot, t.pose);
      if (t.act === 'point' || t.act === 'tap') {
        const b = D.body[who] || D.body.subagent, h = b.h * (t.act === 'tap' ? 0.55 : 0.7), g = s.gaze || [t.x + Math.sin(t.rot), t.y + 1.5, t.z + Math.cos(t.rot)];
        const p0 = new THREE.Vector3(t.x + Math.sin(t.rot) * b.d * 0.5 + Math.cos(t.rot) * b.w * 0.3, t.y + h, t.z + Math.cos(t.rot) * b.d * 0.5 - Math.sin(t.rot) * b.w * 0.3);
        const dir = new THREE.Vector3(g[0], t.act === 'tap' ? t.y + h - 0.25 : g[1], g[2]).sub(p0).normalize(), len = 0.45;
        const m = new THREE.Matrix4().compose(p0.clone().addScaledVector(dir, len / 2), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir), new THREE.Vector3(1, 1, 1));
        M.addGeo(new THREE.BoxGeometry(0.11, len, 0.11), (LOOK[who] || LOOK.subagent).c, m);
      }
    });
    const d = CAST['front-dot'];   // dot：青い雲の体と、目の映る黒い画面の顔（lab/dot.js の造形を簡略化）
    const y0 = Y + 0.45, fx = Math.sin(d.rot), fz = Math.cos(d.rot);
    for (const [u, v, w, r] of [[0, 0.45, 0, 0.3], [-0.2, 0.35, 0, 0.2], [0.2, 0.35, 0, 0.2], [0, 0.65, -0.05, 0.22], [0, 0.18, 0, 0.24]]) M.ball(d.x + Math.cos(d.rot) * u + fx * w, y0 + v, d.z - Math.sin(d.rot) * u + fz * w, r, '#5ea8ef');
    M.box(d.x + fx * 0.27, y0 + 0.36, d.z + fz * 0.27, 0.34, 0.22, 0.04, d.rot, '#172033');
    for (const u of [-0.07, 0.07]) Gc.box(d.x + fx * 0.3 + Math.cos(d.rot) * u, y0 + 0.43, d.z + fz * 0.3 - Math.sin(d.rot) * u, 0.04, 0.06, 0.01, d.rot, '#bff4ff');
  }

  out.push(M.build(new THREE.MeshLambertMaterial({ vertexColors: true })));
  out.push(...(M.extra || []));   // 入館ゲートの案内板（kit.js の faregate が作る別の形）
  out.push(Gw.build(new THREE.MeshBasicMaterial({ vertexColors: true })), Gc.build(new THREE.MeshBasicMaterial({ vertexColors: true })));
  out.push(Gl.build(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.28, depthWrite: false })));

  // ---- 表示面 ----
  const panes = SCREENS.map(s => {
    const w = s.curve ? s.curve.R * s.curve.half * 2 : s.w, px = 1024, cv = document.createElement('canvas');
    cv.width = px; cv.height = Math.max(256, Math.round(px * s.h / w));
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    let mesh;
    if (s.curve) {
      tex.wrapS = THREE.RepeatWrapping; tex.repeat.x = -1;   // 円筒の内側から見るため左右を戻す
      mesh = new THREE.Mesh(new THREE.CylinderGeometry(s.curve.R, s.curve.R, s.h, 48, 1, true, s.curve.mid - s.curve.half, s.curve.half * 2), new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide }));
      mesh.position.set(s.x, Y + s.y + s.h / 2, s.z);
    } else if (s.flat) {
      mesh = new THREE.Group(); const pl = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), new THREE.MeshBasicMaterial({ map: tex })); pl.rotation.x = -Math.PI / 2; mesh.add(pl);
      mesh.position.set(s.x, Y + s.y, s.z); mesh.rotation.y = s.ry;
    } else {
      mesh = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), new THREE.MeshBasicMaterial({ map: tex }));
      mesh.position.set(s.x, Y + s.y + s.h / 2, s.z); mesh.rotation.y = s.face;
    }
    out.push(mesh);
    return { s, cv, tex };
  });
  const paintAll = (data, at) => panes.forEach(p => { paint(p.cv, p.s, data, pub, at, ctx.hallMode); p.tex.needsUpdate = true; });
  paintAll(null, null);
  if (!pub) {   // 私用のときだけ記録を読む（共有版ではデータを取りに行かない）
    const get = u => fetch(u, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).catch(() => null);
    Promise.all(['/api/tasks', '/api/ideas', '/api/persona', '/api/reports', '/api/news'].map(get)).then(([tasks, ideas, persona, reports, news]) => paintAll({ tasks, ideas, persona, reports, news }, new Date()));
  }
  for (const m of out) scene.add(m);
  return out;
}

// ---- 表示面の中身 ----
const hm = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
function paint(cv, s, data, pub, at, hallMode) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, feed = s.feed, show = SHOW.has(feed);
  const dark = !['poster', 'guide', 'circle', 'event'].includes(feed);
  g.fillStyle = dark ? '#14283c' : '#fbfaf6'; g.fillRect(0, 0, W, H);
  const ink = dark ? '#f2f6fa' : '#1c2a3a', sub = dark ? '#9fb6cc' : '#6b7785', F = n => `${n}px "WenQuanYi Zen Hei","Noto Sans CJK JP",sans-serif`;
  const fs = Math.round(Math.min(W / 16, H / 7));
  // 印：● 実記録（取得の時刻と出典）／◇ 演出
  const real = !show && !pub && data;
  g.font = F(Math.round(fs * 0.55)); g.textAlign = 'right'; g.fillStyle = real ? '#8fe3a8' : '#f2c46d';
  const SRC = { ideas: '/api/ideas', done: 'tasks.json', timeline: 'tasks.json・ideas・persona', intro: '/api/persona', reports: '日報 /api/reports', papers: '研究所新聞 /api/news', progress: 'tasks.json', proposals: 'persona の提案', newcomers: '/api/persona' };
  const mark = real ? `● 実記録 ${hm(at)} 取得（${SRC[feed]}）` : show ? (feed === 'guide' ? '' : '◇ 演出') : pub ? '◇ 演出（共有版は記録を読み込まない）' : '… 記録を読み込み中';
  if (feed !== '研究') g.fillText(mark, W - 16, fs * 0.8);
  g.textAlign = 'left'; g.fillStyle = ink;
  const TITLE = { guide: '館内の案内', ideas: '研究の問い', done: '完了した成果物', timeline: '研究所の歩み', intro: '研究員の紹介', reports: '日報（今日）', papers: '新着論文', progress: '研究の進捗', proposals: '研究員からの提案', newcomers: '新人紹介', circle: 'サークル', event: 'イベント', poster: 'ポスター発表', hall: HALL_MODES[hallMode] || HALL_MODES.conference };
  if (feed !== '研究') { g.font = F(fs); g.fillText(TITLE[feed] || '', 16, fs * 1.15); }
  const rows = (list, y0 = fs * 1.9) => { const lh = fs * 0.78; g.font = F(Math.round(fs * 0.6)); list.slice(0, Math.floor((H - y0) / lh)).forEach((r, i) => { g.fillStyle = r[2] || (real ? '#8fe3a8' : sub); g.fillText(r[0], 16, y0 + i * lh + lh * 0.7); g.fillStyle = ink; g.fillText(clean(r[1]).slice(0, Math.floor((W - 260) / (fs * 0.6))), 16 + fs * 4.2, y0 + i * lh + lh * 0.7); }); };
  const placeholder = () => { g.fillStyle = sub; for (let i = 0; i < 5; i++) { g.globalAlpha = 0.35; g.fillRect(16, fs * 2 + i * fs * 0.8, (W - 40) * (0.4 + 0.5 * ((i * 37) % 10) / 10), fs * 0.35); } g.globalAlpha = 1; };
  const story = (x0, y0, w, h) => { ['#d97757', '#e8b84a', '#4fb3c9', '#b58ad6', '#6fae5e'].forEach((c, k) => { g.strokeStyle = c; g.lineWidth = Math.max(3, h / 40); g.beginPath(); for (let i = 0; i <= 40; i++) { const x = x0 + w * i / 40, y = y0 + h * (0.2 + 0.15 * k + 0.12 * Math.sin(i / 6 + k * 1.7) * (i > 15 && i < 30 ? 0.3 : 1)); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }); };
  const pubNames = () => rows(Object.keys(NAME).filter(k => !['human', 'researcher'].includes(k)).map(k => ['◇', NAME[k], (LOOK[k] || {}).c]));

  switch (feed) {
    case 'guide': rows([['→', '受付・入館証'], ['→', '研究成果の展示'], ['→', '学会ホール'], ['→', '掲示板ラウンジ'], ['→', '研究の谷・研究室']].map(r => [...r, '#4fb3c9'])); return;
    case '研究': g.fillStyle = '#eaf4ff'; g.fillRect(0, 0, W, H); story(20, 20, W - 40, H - 40); g.font = F(28); g.fillStyle = '#b07a2a'; g.fillText('◇ 演出', 20, H - 20); return;
    case 'hall': story(W * 0.08, H * 0.35, W * 0.84, H * 0.55); return;
    case 'poster': g.fillStyle = '#dfe9f3'; for (let i = 0; i < 4; i++) g.fillRect(20 + (i % 2) * W / 2, fs * 2 + Math.floor(i / 2) * (H - fs * 2) / 2, W / 2 - 40, (H - fs * 2) / 2 - 20); story(30, fs * 2.2, W / 2 - 60, (H - fs * 2) / 2 - 40); return;
    case 'circle': rows([['◇', '朝の散歩の会（庭園・毎朝）'], ['◇', 'チェスの同好会（4 階）'], ['◇', '論文の輪読会（金曜）'], ['◇', '写真部（屋上テラス）']].map(r => [...r, '#b07a2a'])); return;
    case 'event': rows([['◇', '金曜 17:00 LT 大会（学会ホール）'], ['◇', '月2回程度　昼休みの室内楽ミニコンサート（社内広場）'], ['◇', '月2回程度　夕方の少人数ジャズセッション（社内広場）'], ['◇', '新人の歓迎会（屋内庭園）'], ['◇', '夜の星空観察（屋上）']].map(r => [...r, '#b07a2a'])); return;
  }
  if (pub) { if (['intro', 'newcomers'].includes(feed)) pubNames(); else placeholder(); return; }
  if (!data) { placeholder(); return; }
  const tasks = (data.tasks?.tasks || []).filter(t => !SECRET.test(`${t.name} ${t.group} ${t.research}`));
  const ideas = (data.ideas || []).filter(i => !i.confidential && !SECRET.test(`${i.title} ${(i.related || []).join(' ')}`));
  const chars = data.persona?.chars || {};
  switch (feed) {
    case 'ideas': rows(ideas.map(i => [`● ${(i.origin?.[0]?.date || '').slice(5)}`, `${i.title}（${i.field || ''}）`])); break;
    case 'done': rows(tasks.filter(t => t.status === 'done').sort((a, b) => String(b.done_on).localeCompare(String(a.done_on))).map(t => [`● ${t.done_on ? t.done_on.slice(5) : '日付なし'}`, `${t.name}（${t.group}・${NAME[t.assigned] || t.assigned || ''}）`])); break;
    case 'papers': { const p = data.news?.issue?.papers_new || []; rows(p.length ? p.map(x => ['●', x.title || x.name || String(x)]) : [['●', `今週（${data.news?.issue?.issue || '—'}）の新着論文：0 件`]]); break; }
    case 'reports': rows((data.reports?.researchers || []).filter(r => !SECRET.test(JSON.stringify(r.projects || []))).map(r => { const w = r.worked || [], t1 = Math.max(0, ...w.map(x => x.t1 || x.t0 || 0)); return [`● ${t1 ? hm(new Date(t1 * 1000)) : '--:--'}`, `${NAME[r.id] || r.name}：作業 ${w.length} 件`]; })); break;
    case 'proposals': rows((data.persona?.proposals || []).slice(-8).reverse().map(p => [`● ${(p.date || '').slice(5)}`, `${NAME[p.cid] || p.cid}：${p.text}（${p.status}）`])); break;
    case 'intro': case 'newcomers': rows(Object.entries(chars).filter(([k]) => k !== 'human').map(([k, c]) => [`● ${(c.joined || '').slice(5)}`, `${NAME[k] || k}　入所 ${c.joined || '—'}${c.connected ? '' : '（未接続）'}`, (LOOK[k] || {}).c])); break;
    case 'progress': {
      const G = {}; tasks.forEach(t => { const k = t.group || 'その他'; (G[k] ||= [0, 0])[1]++; if (t.status === 'done') G[k][0]++; });
      Object.entries(G).slice(0, 6).forEach(([k, [d, n]], i) => { const y = fs * 2 + i * fs * 0.8, bw = W - fs * 9; g.font = F(Math.round(fs * 0.5)); g.fillStyle = ink; g.fillText(clean(k).slice(0, 9), 16, y + fs * 0.45); g.fillStyle = '#2b4560'; g.fillRect(fs * 6, y + fs * 0.1, bw, fs * 0.42); g.fillStyle = '#8fe3a8'; g.fillRect(fs * 6, y + fs * 0.1, bw * d / n, fs * 0.42); g.fillStyle = ink; g.fillText(`${d}/${n}`, fs * 6 + bw + 8, y + fs * 0.45); });
      break; }
    case 'timeline': {
      const ev = [...ideas.map(i => [i.origin?.[0]?.date, '問い：' + i.title]), ...tasks.filter(t => t.status === 'done' && t.done_on).map(t => [t.done_on, '完了：' + t.name]), ...Object.entries(chars).map(([k, c]) => [c.joined, '入所：' + (NAME[k] || k)])].filter(e => e[0]).sort((a, b) => a[0].localeCompare(b[0]));
      const days = [...new Set(ev.map(e => e[0]))], y0 = H * 0.42, x0 = 40, x1 = W - 40;
      g.strokeStyle = '#9fb6cc'; g.lineWidth = 4; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y0); g.stroke();
      days.forEach((d, i) => { const x = x0 + (x1 - x0) * (days.length > 1 ? i / (days.length - 1) : 0.5), list = ev.filter(e => e[0] === d);
        g.fillStyle = '#8fe3a8'; g.beginPath(); g.arc(x, y0, 9, 0, 7); g.fill(); g.font = F(Math.round(fs * 0.5)); g.fillText('● ' + d.slice(5), x - 40, y0 - 16);
        g.fillStyle = ink; g.font = F(Math.round(fs * 0.36)); list.slice(0, 7).forEach((e, j) => g.fillText(clean(e[1]).slice(0, 16), x - 40, y0 + 36 + j * fs * 0.45)); if (list.length > 7) g.fillText(`ほか ${list.length - 7} 件`, x - 40, y0 + 36 + 7 * fs * 0.45); });
      break; }
  }
}
