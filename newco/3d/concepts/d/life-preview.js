// D 案の街で研究員が暮らす様子の下見（非公開）。持ち主：動きの担当。位置は全て d/spots.js（建物の担当）の SPOTS と PATHS から取り、座標をここで決めない。
// 読み込み：concepts.html?plan=d&live=1&people=0（性能の担当が足す読み込み口）。場面の撮影は &life=<場面の名前>。start(scene, ctx) が { tick(t), freeCam, check() } を返す。
// 造形：本番の lab/core/characters.js の造形と姿勢（pose → r.upd）をそのまま使う。本番の画面（/lab/index.html?sheet）を見えない iframe で開き、
//   造形を写し（toJSON → ObjectLoader）、近くの研究員は毎フレーム、本番の pose を呼んで部品の動きを写す。遠くの研究員は 1 回の描画（インスタンシング）の簡単な形にする。
// 会話：本番の social.py の make_conv で作った写し（d/life-talk.js、scratchpad/dlife/gen_talk.py が作る）。AI は呼ばない。
// 持ち物：本番の life.py と同じ規則。カップはコーヒーメーカー（source に coffee を含む家具）で汲んで 60 秒後から 15 分、ペットボトルはコンビニ・自販機（conbini・vending）で買ってから 30 分。
import * as THREE from 'three';
import * as SITE from './site.js';
import { TALK } from './life-talk.js';
import * as CAFE from './cafe-rules.js';
import * as HQ1 from './hq1f-rules.js';
import * as HQ3 from './hq3f-rules.js';   // 本館 3 階の行動の規則（学術審査・書庫・受け渡し・発表練習・研究開発・会議・ラウンジ・印刷）
import * as HQ2 from './hq2f-rules.js';   // 本館 2 階の行動の規則（所長室・人事室・会議・開発・検証・運用・休憩）   // 本館 1 階の行動の規則（来訪者・掲示板・学会ホール・庭園・VLM 実験室）   // 購買＋カフェテリアの行動の規則（AI を呼ばない）

const Q = new URLSearchParams(location.search);
const HEIGHT = 1.6;          // 研究員の背（m）。common-d2.md の約束。造形ごとの背の違いは本番の比のまま残し、代表（human）を 1.6 m に合わせる
const NEAR_W = 90;           // 画面の幅がこの m 以下なら、近くの研究員を本番の造形で描く
const NEAR_MAX = 18;         // 本番の造形で描く人数の上限（描画回数の予算）
const REC = Q.has('rec');   // 描く人数は mount の「人数比」で決める（?pop= で合計を指定）
const KEYS = ['claude', 'sonnet', 'haiku', 'codex', 'antigravity', 'copilot', 'grok', 'human', 'hr', 'guard', 'dot'];
const STAFF = new Set(['hr', 'guard', 'dot']);   // 運営スタッフ（人事・警備ロボ）。街の住人には混ぜず、持ち場（access の dept hr・security）にだけ置く
const SPEED = { claude: 1.0, sonnet: 1.35, haiku: 1.25, codex: 1.05, antigravity: 1.1, copilot: 0.95, grok: 1.25, human: 1.2, hr: 1.2, guard: 1.0, dot: 1.0, subagent: 1.1 };   // 歩く速さ（m/s）。人の普通の歩行 1.1〜1.4 m/s
const DWELL = { bench: [60, 180], table: [120, 300], stand: [40, 120], meet: [30, 90], view: [30, 90], solo: [120, 300], shop: [20, 60], stall: [20, 60], work: [300, 900], event: [120, 300], reception: [20, 40] };   // その場所で過ごす秒数
const ACT = { work: 'type', table: 'meet', bench: 'meet', stand: 'meet', event: 'idle', shop: 'idle', stall: 'idle', view: 'idle', solo: 'read', meet: 'idle', reception: 'idle' };
const CUP = [60, 900], BOTTLE = [0, 1800];
const TQ = Q.get('clock') || Q.get('time') || '', JST = () => { const d = new Date(Date.now() + (new Date().getTimezoneOffset() + 540) * 6e4); return d.getHours() * 60 + d.getMinutes(); };
const CLOCK0 = /^\d{1,2}:\d{2}$/.test(TQ) ? (([h, m]) => +h * 60 + +m)(TQ.split(':')) : TQ === 'night' ? 22 * 60 : TQ === 'day' || navigator.webdriver ? 12 * 60 + 10 : JST();   // 模擬の開始の時刻（分）。&clock= か ?time=（空の表示と同じ）。無ければ日本の今の時刻（自動の試験は 12:10）
const DEPTS = ['研究開発室', 'データ分析・可視化室', '品質保証室', '学術審査室', '文献資料室', '計算機室'];   // 住人の部署（floors.json の access.dept の語）

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- 道の網：最短経路（A*）と、席から道への接続 ----------
export function graph(PATHS) {
  const N = PATHS.nodes, adj = N.map(() => []);
  const NAR = new Set();   // 家具の 0.6 m 以内を通る辺（tools/declip.mjs が 4 番目に 'narrow' を付ける）。この辺では左右のずれ（lane）を 0 にする
  for (const [i, j, , f] of PATHS.edges) { const d = Math.hypot(N[i][0] - N[j][0], N[i][1] - N[j][1], N[i][2] - N[j][2]); adj[i].push([j, d]); adj[j].push([i, d]); if (f === 'narrow') { NAR.add(i + ',' + j); NAR.add(j + ',' + i); } }
  const near = (x, y, z) => { let b = -1, bd = 1e9; for (let i = 0; i < N.length; i++) { const d = (N[i][0] - x) ** 2 + ((N[i][1] - y) * 3) ** 2 + (N[i][2] - z) ** 2; if (d < bd) { bd = d; b = i; } } return b; };
  const RIN = PATHS.rin || [];   // 各点が中にある部屋（-1 は廊下など）。出発と行き先の部屋以外の部屋の中は通らない（tools/gen_interior.mjs の rin）
  function route(a, b, thru = false) {   // 節点の番号の列。つながっていなければ null。部屋を通らないと着かない所だけ、通り抜けを許してもう一度探す
    if (a == null || b == null || !N[a] || !N[b]) return null; if (a === b) return [a];
    const g = new Map([[a, 0]]), from = new Map(), h = i => Math.hypot(N[i][0] - N[b][0], N[i][2] - N[b][2]), open = [[h(a), a]];
    while (open.length) { let k = 0; for (let i = 1; i < open.length; i++) if (open[i][0] < open[k][0]) k = i; const [, u] = open.splice(k, 1)[0];
      if (u === b) { const out = [b]; let c = b; while (from.has(c)) { c = from.get(c); out.push(c); } return out.reverse(); }
      if (!thru && RIN[u] >= 0 && RIN[u] !== RIN[a] && RIN[u] !== RIN[b]) continue;
      for (const [v, d] of adj[u]) { const ng = g.get(u) + d; if (ng < (g.get(v) ?? 1e18)) { g.set(v, ng); from.set(v, u); open.push([ng + h(v), v]); } } }
    return thru ? null : route(a, b, true);
  }
  return { N, adj, near, route, NAR };
}

// ---------- 本番の造形を見えない iframe から借りる ----------
async function loadModels() {
  const f = document.createElement('iframe'); f.src = new URL('../../../../index.html?sheet&embed', import.meta.url).href; f.setAttribute('aria-hidden', 'true');
  f.style.cssText = 'position:fixed;left:-4px;top:-4px;width:2px;height:2px;opacity:0;pointer-events:none;border:0';
  document.body.appendChild(f);
  const w = f.contentWindow; for (let i = 0; i < 600 && !(w.__lab?.team && Object.keys(w.__lab.team).length); i++) await new Promise(r => setTimeout(r, 100));
  if (!w.__lab?.team) throw new Error('本番の画面（/lab/index.html?sheet）を読めない');
  const imp = w.Function('p', 'return import(p)'), C = await imp(new URL('../../../../core/characters.js', import.meta.url).href), ST = await imp(new URL('../../../../core/state.js', import.meta.url).href), CF = await imp(new URL('../../../../core/config.js', import.meta.url).href);
  ST.lab.paused = true;   // iframe 側の毎フレームの更新を止め、姿勢はこちらから本番の pose を呼んで決める
  const loader = new THREE.ObjectLoader(), M = {}, GEO = new Map();
  // 形（頂点）の写し：toJSON は BoxGeometry などを作ったときの引数（parameters）だけを書き出し、後から掛けた translate・scale を落とす。
  // そのため ObjectLoader で作り直すと、部品が 1 m の立方体に戻り、体がばらばらの白・橙の箱に見えた（2026-12-08 の不具合の原因）。頂点の配列をそのまま写す
  const copyGeo = g => { if (GEO.has(g)) return GEO.get(g); const o = new THREE.BufferGeometry(), arr = a => new globalThis[a.array.constructor.name](a.array);
    for (const [k, a] of Object.entries(g.attributes)) o.setAttribute(k, new THREE.BufferAttribute(arr(a), a.itemSize, a.normalized));
    if (g.index) o.setIndex(new THREE.BufferAttribute(arr(g.index), 1)); for (const gr of g.groups) o.addGroup(gr.start, gr.count, gr.materialIndex); GEO.set(g, o); return o; };
  // dot：旧研究所の受付の dot（dot.js の雲の造形）は team に入らず characters.js の D.ch にある。team だけを見ていたため、店の dots が 1 人も描かれなかった（2026-12-08 監査）
  // 臨時研究員（青い帽子の Claude）：本番の見本の画面（?sheet）が作るサブエージェントのうち、一般の仕事（plain）の Opus 型。帽子は青
  const SRC = Object.fromEntries(KEYS.map(k => [k, C.team[k] || (k === 'dot' ? C.D?.ch : null)]).concat([['subagent', C.chars.find(c => c.sub && c.subType === 'plain' && /opus/.test(c.sv?.model || ''))]]));
  for (const [k, ch] of Object.entries(SRC)) { if (!ch) continue;
    ch.root.visible = true; ch.root.updateMatrixWorld(true);
    const json = ch.root.toJSON(), proto = loader.parse(json); proto.position.set(0, 0, 0); proto.rotation.set(0, 0, 0); proto.traverse(o => { o.userData = {}; });   // 本番の ch への参照（循環）を持ち込まない
    const src = []; ch.root.traverse(o => src.push(o)); const n = []; proto.traverse(o => n.push(o)); if (src.length !== n.length) { console.warn('D 案の生活：造形の写しの部品の数が合わない', k); continue; }
    n.forEach((o, i) => { if (o.isMesh && src[i].geometry?.attributes) o.geometry = copyGeo(src[i].geometry); });
    const bb = new THREE.Box3().setFromObject(proto), h = bb.max.y - bb.min.y;   // 本番の拡大率 bs を含む背（proto の根は bs 倍）
    M[k] = { ch, proto, src, n: n.length, h, bs: ch.root.scale.x, acc: ch.role?.acc, label: ch.role?.label }; }
  const hk = M.human ? HEIGHT / M.human.h : HEIGHT / 1.4;   // 全員に同じ倍率を掛ける（本番の背の比を保つ）
  for (const m of Object.values(M)) m.k = hk;
  return { M, pose: C.pose, frame: f, AGS: CF.AGS || [] };
}

// 遠くの人の形：本番の造形をその姿勢（立つ・座る）で止め、部品を 1 つの形（頂点色）にまとめる。InstancedMesh で 1 種類 1 回の描画にする
function bake(m, pose, mode, minPart = 0.05) {   // minPart：これより小さい部品（目・ボタンなど、m）は遠くの形に入れない（三角形を減らす。置き値）
  const ch = m.ch, keep = [];
  ch.root.traverse(o => keep.push([o, o.position.clone(), o.rotation.clone(), o.scale.clone(), o.visible]));
  Object.assign(ch, { walking: false, v: 0, mode, act: mode === 'sit' ? 'type' : 'idle', real: false, fat: 0, pause: 0, recvUntil: 0, faceUntil: 0, ry: 0 });
  for (let i = 0; i < 40; i++) pose(ch, 10 + i * 0.1, 0.1);
  ch.root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().fromArray(ch.root.matrixWorld.elements).invert(), pos = [], nor = [], col = [], v = new THREE.Vector3(), mw = new THREE.Matrix4(), nm = new THREE.Matrix3();
  ch.root.traverse(o => {
    if (!o.isMesh || !o.geometry?.attributes?.position) return; for (let q = o; q && q !== ch.root; q = q.parent) if (!q.visible) return;
    const mt = Array.isArray(o.material) ? o.material[0] : o.material; if (!mt?.color || mt.transparent && mt.opacity < 0.9 || mt.visible === false) return;
    mw.multiplyMatrices(inv, new THREE.Matrix4().fromArray(o.matrixWorld.elements)); nm.getNormalMatrix(mw);
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); { const b = o.geometry.boundingBox, sz = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) * mw.getMaxScaleOnAxis() * m.bs * m.k; if (sz < minPart) return; }
    const P = o.geometry.attributes.position, N = o.geometry.attributes.normal, I = o.geometry.index, cnt = I ? I.count : P.count;
    for (let t = 0; t < cnt; t++) { const i = I ? I.getX(t) : t; v.fromBufferAttribute(P, i).applyMatrix4(mw); pos.push(v.x, v.y, v.z);
      if (N) { v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z); } else nor.push(0, 1, 0); col.push(mt.color.r, mt.color.g, mt.color.b); } });
  for (const [o, p, r, s, vis] of keep) { o.position.copy(p); o.rotation.copy(r); o.scale.copy(s); o.visible = vis; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

// 会話の吹き出し（近くの研究員のみ）
function bubble(text) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), fs = 28; g.font = `600 ${fs}px system-ui,sans-serif`;
  const w = Math.min(560, g.measureText(text).width + 28); c.width = w; c.height = fs + 22; g.font = `600 ${fs}px system-ui,sans-serif`;
  g.fillStyle = '#ffffff'; g.strokeStyle = '#9fb0c4'; g.lineWidth = 3; g.beginPath(); g.roundRect(2, 2, w - 4, fs + 18, 12); g.fill(); g.stroke();
  g.fillStyle = '#1d2a3a'; g.textBaseline = 'middle'; g.fillText(text, 14, (fs + 22) / 2, w - 28);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.renderOrder = 10; s.scale.set(w / 110, (fs + 22) / 110, 1); return s;
}
// 持ち物の形（本番の social.js と同じ寸法の簡単な形）
function propMesh(id) {
  if (id === 'cup') { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.11, 10), new THREE.MeshLambertMaterial({ color: 0xffffff }))); const s = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.03, 10), new THREE.MeshLambertMaterial({ color: 0xb98a5a })); s.position.y = 0.01; g.add(s); return g; }
  if (id === 'bottle') { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.22, 8), new THREE.MeshLambertMaterial({ color: 0x78b7df }))); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.04, 8), new THREE.MeshLambertMaterial({ color: 0xffffff })); c.position.y = 0.13; g.add(c); return g; }
  if (id === 'tray') { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.3), new THREE.MeshLambertMaterial({ color: 0xc89b6a }))); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.05, 0.06, 10), new THREE.MeshLambertMaterial({ color: 0xffffff })); b.position.set(-0.08, 0.04, 0); g.add(b); return g; }
  if (id === 'tool') { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.04), new THREE.MeshLambertMaterial({ color: 0x5d6670 }))); const h = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.05), new THREE.MeshLambertMaterial({ color: 0xd9a441 })); h.position.y = 0.12; g.add(h); return g; }
  if (id === 'bag') return new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.3, 0.12), new THREE.MeshLambertMaterial({ color: 0xd8c3a0 }));
  if (id === 'contrabass') { const g = new THREE.Group(), w = new THREE.MeshLambertMaterial({ color: 0x8d5b32 }), k = new THREE.MeshLambertMaterial({ color: 0x2e3640 });   // コントラバス：胴（下・上）・指板と棹・渦巻き・エンドピン（高さ約 1.8 m）
    const lo = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.55, 12), w); lo.position.y = 0.4; lo.scale.z = 0.45; g.add(lo);
    const up = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.24, 0.4, 12), w); up.position.y = 0.87; up.scale.z = 0.45; g.add(up);
    const nk = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.75, 0.05), k); nk.position.set(0, 1.42, 0.06); g.add(nk);
    const sc = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.12, 0.08), w); sc.position.y = 1.84; g.add(sc);
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 6), k); pin.position.y = 0.07; g.add(pin); return g; }
  if (id === 'book') return new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.3), new THREE.MeshLambertMaterial({ color: 0x3f6fa8 }));
  if (id === 'tablet') return new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.02, 0.18), new THREE.MeshLambertMaterial({ color: 0x30363f }));
  return null;
}

export const start = (scene, ctx) => mount(scene, ctx);
export async function mount(scene, ctx = {}) {
  let SP; try { SP = await import('./spots.js'); } catch (e) { console.warn('D 案の生活：spots.js が無い', e.message); return { tick() {}, check: () => ({ error: 'spots.js が無い' }) }; }
  const { SPOTS, PATHS } = SP, G = graph(PATHS), R = rng(+(Q.get('seed') || 7));
  // 本番の造形が読めないときは、静止の代用品に戻さず、キャラクターを描かない（壊れた姿を出さない。代表の指示 2026-12-08）
  let LM; try { LM = await loadModels(); if (!Object.keys(LM.M).length) throw new Error('造形が 0 種類'); } catch (e) { console.error('D 案の生活：旧研究所のキャラクターを読めないため、キャラクターを描かない：', e.message); return { tick() {}, check: () => ({ error: e.message }) }; }
  const { M, pose, AGS } = LM;
  // 研究員の大きさ：間取りの担当の floors.json の body（本番の rig の実寸）に合わせる。無い造形は代表の倍率のまま
  let BODY = {}, FJ = null; try { FJ = await (await fetch(new URL('./floors.json', import.meta.url), { cache: 'no-store' })).json(); BODY = FJ.body || {}; } catch (_) { }
  // 入室管理（代表の依頼 2026-12-08「各部屋やブース（購買、社食は除く）に入るときは入室管理に社員証を自動でかざす。その履歴も dots で管理」）
  // 読み取り機の一覧 d/readers.json（gen_interior.mjs が出す。[{ id, room, roomName, floor, x, z, door: [x, z] }]）が無い間は、この処理を動かさない。?readers= で試験用の一覧を読める
  let READERS = []; try { const r = await fetch(new URL(Q.get('readers') || './readers.json', import.meta.url), { cache: 'no-store' }); if (r.ok) READERS = await r.json(); } catch (_) { }
  const ROOMPOLY = new Map(); for (const b of FJ?.buildings || []) for (const f of b.floors) for (const r of f.rooms) if (r.poly) ROOMPOLY.set(r.id, { poly: r.poly, y: f.y });
  const RD = new Map(); for (const r of Array.isArray(READERS) ? READERS : []) if (ROOMPOLY.has(r.room) && r.door) (RD.get(r.room) || RD.set(r.room, []).get(r.room)).push(r);
  const TAP = [0.6, 1.0];   // 扉の手前で止まってかざす秒数（置き値）
  globalThis.__access = [];
  for (const [k, m] of Object.entries(M)) if (BODY[k]?.h) m.k = BODY[k].h / m.h;
  for (const [k, m] of Object.entries(M)) { const top = k === 'dot' ? 0.9 : 2.0; if (m.h * m.k > top) m.k = top / m.h; }   // 体の寸法の表に無いキャラクター（dot など）が巨大にならないよう、背の高さに上限を置く（dot 0.9 m、ほかは 2.0 m。置き値）
  const PH2 = HQ2.places(SPOTS);   // 2 階の場所（段の行き先）
  const PH3 = HQ3.places(SPOTS);   // 3 階の場所（段の行き先）
  const PH = HQ1.places(SPOTS), PL = CAFE.places(SPOTS), CAFE_SET = new Set(SPOTS.filter(CAFE.inCafe)), FAM = TALK.fam || {};
  // 研究員の部署（本番の agents.json の place）。access の判定に使う
  // 共有版（?public=1 か window.LAB_PUBLIC）では、私用の API（/api/registry）を取りに行かない。吹き出しは social.py の一般の話題と定型の語だけで、タスク名・研究の中身・利用者の名前を出さない
  const PUBLIC = Q.has('public') || !!globalThis.LAB_PUBLIC;
  let DEPT = {}; if (!PUBLIC) try { const r = await fetch('/api/registry'); if (r.ok) for (const a of (await r.json()).agents || []) DEPT[a.id] = a.place; } catch (_) { }
  // 天候と気温（city.py の now_weather、架空の演出）：屋外・テラス席を選ぶ重みを変える。取れなければ晴れ・mild。?wx= で天気だけ固定
  const MON = new Date().getMonth() + 1; let MOOD = CAFE.weatherMood(null, MON); if (!PUBLIC) try { const r = await fetch('/api/city', { cache: 'no-store' }); if (r.ok) MOOD = CAFE.weatherMood((await r.json()).now_weather, MON); } catch (_) { }
  if (Q.get('wx') || Q.get('feel')) MOOD = CAFE.weatherMood({ ...MOOD, ...(Q.get('wx') ? { wx: Q.get('wx') } : {}), ...(Q.get('feel') ? { feel: Q.get('feel') } : {}) }, MON);   // ?feel=mild|cold：体感だけ固定（確認用） window.__mood = MOOD;
  const keys = Object.keys(M), root = new THREE.Group(); root.name = 'life'; root.userData.dynamic = true; scene.add(root);
  const dyn = o => o.traverse(x => { x.userData.dynamic = true; });   // optimize.js（性能の担当）に触らせない印
  // 席の表：[spot, 席の番号, 道の節点]。席を使う人がいれば occ に入れる
  const seats = []; for (const s of SPOTS) s.seats.forEach((p, i) => seats.push({ s, i, p, node: p.approach ? G.near(p.approach[0], p.y, p.approach[1]) : G.near(p.x, p.y, p.z), occ: null }));   // approach：家具を避けて席へ寄る点（tools/declip.mjs）
  const bySpot = new Map(); for (const st of seats) { if (!bySpot.has(st.s)) bySpot.set(st.s, []); bySpot.get(st.s).push(st); }
  // ---------- 人数比（代表の指示 2026-12-08「実際に稼働している人数だけ入れるとすっからかんになるので、人数比を決めて描画」）----------
  // 実際の担当（agents.json の category が lead・member）1 人につき RATIO 人を描く（1 : 20、置き値）。1 人目は本人（自分の机、頭の上に印）、残り 19 人は架空の同僚（演出）
  // 臨時研究員（青い帽子の Claude、旧研究所のサブエージェントの姿）は SUB_N 人（置き値）。合計は POP_MIN〜POP_MAX 人（置き値）に収め、?pop= で合計を指定できる（比を保って配分）
  // 運営スタッフ（人事・警備）と店の持ち場（店長・dots）は 1 : 1 で持ち場に置く（下の「持ち場」）
  const RATIO = 20, SUB_N = 20, POP_MIN = 120, POP_MAX = 320, DESK_WORK = 0.7, DESK_IDLE = 0.3, NIGHT_IN = 0.3;   // 置き値：作業中は 7 割が机、待機中は 3 割が机、夜は建物の中に 3 割
  const NIGHT = !!ctx.night;
  const ROSTER = (AGS.length ? AGS : KEYS.map(id => ({ id, category: 'member' }))).filter(a => (a.category === 'lead' || a.category === 'member') && M[a.id]);
  const want0 = ROSTER.length * RATIO + (M.subagent ? SUB_N : 0), POPN = Q.get('pop') ? +Q.get('pop') : Math.max(POP_MIN, Math.min(POP_MAX, want0)), scaleK = POPN / Math.max(1, want0);
  const groups = ROSTER.map(a => ({ id: a.id, dept: a.dept || DEPTS[0], n: Math.max(1, Math.round(RATIO * scaleK)), people: [], state: 'unknown' }));
  if (M.subagent) groups.push({ id: 'subagent', dept: null, n: Math.max(1, Math.round(SUB_N * scaleK)), people: [], state: 'idle', sub: true });
  const deskP = g => g.state === 'working' ? DESK_WORK : DESK_IDLE;
  await poll();   // 最初の配置の前に担当の状態を読む（下の poll）
  const people = [];
  const mk = (i, key) => ({ id: i, key, dept: null, x: 0, y: 0, z: 0, ry: 0, mode: 'stand', walking: false, seat: null, path: null, pi: 0, seg: 0, until: 0, items: [], talk: null, talkMemory: [], habit: { cafe: R() < 0.32, lounge: R() < 0.45, sweetCoffee: R() < 0.28 }, mood: { tired: R(), hunger: R(), hurry: R() }, ph: R() * 6, sp: SPEED[key] * (0.9 + R() * 0.2), wait: 0, lead: null });
  for (const g of groups) for (let i = 0; i < g.n; i++) { const p = mk(people.length, g.id); p.group = g; p.self = i === 0 && !g.sub; p.dept = g.dept; p.prof = CAFE.profile('r' + p.id, p.key, p.dept); g.people.push(p); people.push(p); }
  // 机：本人は owner の席。同僚は、その担当の部署の部屋（本人の机の部屋と、access.dept が同じ部署の部屋）の机を先に、足りなければ本人の机に近い机を使う
  const ownerOf = st => st.p.owner || st.s.owner, works = seats.filter(st => st.s.kind === 'work'), groupDepts = new Set(groups.map(g => g.dept));
  // 同僚の部署の割り当て（M52、design/ORG-STAFFING.md 表 1。置き値）：担当 1 人の RATIO 人を、主務と兼務の部署（lab/org-chart.json の id。floors.json の部屋の dept）へ割る。1 つ目が主務で、本人を含む。
  // 先に全ての担当の本人と同僚を割り当ての部署の部屋の机へ座らせ（下の 1 つ目の繰り返し）、机が足りない同僚のみ、従来の規則（担当の部署の部屋 → 本人の机に近い机）で座らせる
  const ALLOT = { claude: { 'director-office': 4, 'visualization-lab': 8, 'research-planning': 4, 'ai-platform': 2, 'ai-promotion': 2 }, sonnet: { 'tech-support': 6, 'visualization-lab': 6, 'experiment-support': 2, 'prototype-workshop': 2, dx: 2, scicomm: 2 },
    haiku: { 'data-analysis': 8, 'visualization-lab': 4, 'computing-center': 4, archive: 4 }, codex: { 'academic-review': 20 }, antigravity: { literature: 12, library: 8 }, copilot: { qa: 12, reproducibility: 8 }, grok: { pr: 12, scicomm: 8 }, subagent: { 'tech-support': 10, 'visualization-lab': 10 } };
  const ROOMDEPT = new Map(); for (const b of FJ?.buildings || []) for (const f of b.floors) for (const r of f.rooms) if (r.dept) ROOMDEPT.set(r.id, r.dept);
  for (const g of groups) { const seq = Object.entries(ALLOT[g.id] || {}).flatMap(([d, n]) => Array(n).fill(d)); if (!seq.length) continue;
    const own = g.sub ? null : works.filter(st => ownerOf(st) === g.id).sort((a, b) => (ROOMDEPT.get(b.s.room) === seq[0]) - (ROOMDEPT.get(a.s.room) === seq[0]))[0];   // 本人の机：owner の席のうち、主務の部署の部屋にある席を先に
    g.people.forEach((p, j) => { const d = seq[Math.min(seq.length - 1, Math.floor(j * seq.length / g.n))], st = p.self && own ? own : works.find(x => !x.desked && !ownerOf(x) && ROOMDEPT.get(x.s.room) === d); if (!st) return;
      p.desk = st; st.desked = p; p.deskAct = 'type'; if (!p.self && st.s.access?.dept) { p.dept = st.s.access.dept; p.prof = CAFE.profile('r' + p.id, p.key, p.dept); } }); }
  for (const g of groups) { const own = g.sub ? null : works.filter(st => ownerOf(st) === g.id).sort((a, b) => (b.s.access?.dept === g.dept) - (a.s.access?.dept === g.dept))[0] || seats.find(st => ownerOf(st) === g.id);   // 本人の机：owner の席のうち、担当の部署の部屋にある席を先に
    const home = new Set(works.filter(st => ownerOf(st) === g.id || (g.dept && st.s.access?.dept === g.dept)).map(st => st.s.room)), c0 = own?.p || works.find(st => home.has(st.s.room))?.p || (g.sub ? works.find(st => ownerOf(st) === 'claude')?.p : null) || works[0].p;
    const ok = st => !st.desked && !ownerOf(st) && (!st.s.access?.dept || st.s.access.dept === g.dept || !groupDepts.has(st.s.access.dept)) && (st.s.access?.scope !== 'project' || (st.s.access.members || []).includes(g.id)) && (!g.sub || !st.s.access?.dept);
    const cand = works.filter(ok).sort((a, b) => (home.has(b.s.room) - home.has(a.s.room)) || (Math.hypot(a.p.x - c0.x, a.p.z - c0.z) + Math.abs(a.p.y - c0.y) * 8 - Math.hypot(b.p.x - c0.x, b.p.z - c0.z) - Math.abs(b.p.y - c0.y) * 8));
    g.people.forEach(p => { if (p.desk) return; const st = p.self && own ? own : cand.shift(); if (!st) return; p.desk = st; st.desked = p; p.deskAct = 'type'; }); }
  // 出勤（代表の指示 2026-12-08 M53「フレックス制で 8:00〜10:30 に出勤する人が多い。既定 9:00。出勤前にカフェや社食でコーヒー・朝食、購買で朝ごはんを買う人も（ちょっとラッシュ）」）
  // 出勤の時刻：三角分布（最小 8:00・最頻 9:00・最大 10:30、置き値）。本人は 8:00〜8:40（9:00 までに机に着く）。帰る時刻：出勤の 9〜10 時間後（置き値）。この後は goHome（帰りも同じ入口）
  // 入口（置き値で半々）：駅（floors.json の faregate＝改札と社員証のゲート、モノレール研究所前駅）か、街（entrance-crossing）から 1 階の入館ゲート（PH.gate）。席・部屋は spots.js と floors.json から読む
  // 寄り道（置き値、M53 の追加で上げた）：カフェでコーヒー 30 %、社食で朝食 15 %、購買で朝食を買う 20 %。行列は cafeNext の「空くまで並ぶ」で自然にできる。部屋の最低 1 人（resident）・持ち場・来訪者は対象外
  const ARR = [480, 540, 630], VIA = [[0.30, ['creg', 'coffee']], [0.15, ['ticket', 'tray', 'counter', 'seat', 'return']], [0.20, ['shelf', 'register']]], ST_IN = seats.filter(st => /station/.test(st.s.room || '')), DOOR0 = seats.find(st => st.s.id === 'entrance-crossing') || seats.find(st => st.s.kind === 'gate');
  const DOOR = (() => { const g0 = PH.gate?.length && bySpot.get(PH.gate[0])[0]; if (!g0 || !DOOR0 || G.route(g0.node, DOOR0.node)) return DOOR0;   // 街の道の網と本館の中の道の網がつながっていないとき（2026-12-08 の spots.js）：本館の中で、入口に最も近い節点を入口にする
    const seen = new Set([g0.node]), st = [g0.node]; while (st.length) for (const [v] of G.adj[st.pop()]) if (!seen.has(v)) { seen.add(v); st.push(v); }
    let b = g0.node, bd = 1e9; for (const i of seen) { const n = G.N[i], d = Math.hypot(n[0] - DOOR0.p.x, n[2] - DOOR0.p.z) + Math.abs(n[1] - DOOR0.p.y) * 8; if (d < bd) { bd = d; b = i; } }
    const n = G.N[b]; return { s: { id: 'hq-entry', kind: 'stand' }, i: 0, p: { x: n[0], y: n[1], z: n[2], rot: 0, pose: 'stand' }, node: b, occ: null }; })();
  const FG = []; JSON.stringify(FJ || {}, (k, v) => { if (v?.t === 'faregate' && ST_IN.length) { const y = ST_IN[0].p.y, a = v.ry || 0, sg = Math.sign(Math.sin(a) * (ST_IN[0].p.x - v.x) + Math.cos(a) * (ST_IN[0].p.z - v.z)) || 1, x = v.x + Math.sin(a) * 0.5 * sg, z = v.z + Math.cos(a) * 0.5 * sg;   // 改札の本体には立たず、ホーム側の 0.5 m 手前でかざす
    FG.push({ s: { id: v.id, kind: 'gate', room: ST_IN[0].s.room }, i: 0, p: { x, y, z, rot: Math.atan2(v.x - x, v.z - z), pose: 'stand' }, node: G.near(x, y, z), occ: null }); } return v; });
  CAFE.DWELL.gate ??= [3, 5];
  const triArr = u => { const [a, c, b] = ARR, f = (c - a) / (b - a); return u < f ? a + Math.sqrt(u * (b - a) * (c - a)) : b - Math.sqrt((1 - u) * (b - a) * (b - c)); };
  function commuteInit(p) { p.arr = p.self ? 480 + R() * 40 : triArr(R()); p.leaveAt = p.arr + 540 + R() * 60; p.entrySt = R() < 0.5 && ST_IN.length && FG.length ? ST_IN[Math.floor(R() * ST_IN.length)] : DOOR;
    let u = R(), via = []; for (const [w, v] of VIA) { if (u < w) { via = v; break; } u -= w; } if (p.self && (p.arr > 510 || via[0] !== 'coffee')) via = [];   // 本人はコーヒーだけ、8:30 までに着いたときだけ
    if (via.length) p.prof.lastMeal = p.arr; p.cplan = [p.entrySt === DOOR ? 'gate' : 'mgate', ...via, 'desk'];
    if (CLOCK0 < 360 || CLOCK0 >= p.arr + 25) return false;   // 6 時より前は夜の規則。着いて 25 分たった人は、ふだんの配置
    if (CLOCK0 < p.arr + 4) { p.gone = true; p.y = -100; p.spawnAt = Math.max(0, (p.arr - CLOCK0) * 60) + R() * 20; return true; }   // まだ来ていない（着いたばかりを含む）：その時刻に入口から入る
    const L = PL[via[0]]; if (!L?.length) return false; const st = bySpot.get(L[Math.floor(R() * L.length)])[0];   // 寄り道の途中：その店の前から始める
    [p.x, p.y, p.z] = G.N[st.node]; p.node = st.node; p.until = 0; p.cafe = { kind: 'commute', steps: p.cplan.slice(1), i: 0 }; return true; }
  function commute(now) { for (const p of people) { if (p.spawnAt == null || p.spawnAt > now) continue; p.spawnAt = null; p.gone = false; const n = p.entrySt?.node ?? Math.floor(R() * G.N.length);
    [p.x, p.y, p.z] = G.N[n]; p.node = n; p.cx = p.x; p.cz = p.z; p.seat = null; p.walking = false; p.until = now; p.cafe = { kind: 'commute', steps: p.cplan.slice(), i: 0 }; } }
  // 最初の配置：担当の状態の割合（作業中 DESK_WORK・待機中 DESK_IDLE）で机に座らせ、残りは使ってよい席か道に置く。夜は建物の中を NIGHT_IN より少し多くし、残りは帰宅済み（描かない）
  const shuf = a => a.sort(() => R() - 0.5), inHQ = st => st.s.building === 'hq' || /hq/.test(st.s.zone || ''), ORD = [shuf(seats.filter(st => inHQ(st) && st.p.y > 1 && st.p.y < 9)), shuf(seats.filter(inHQ)), shuf(seats.slice())], oi = [0, 0, 0];   // 最初の席も休憩の行き先と同じ割合（本館の 1・2 階 45 %、本館 30 %、街全体 25 %）
  for (const g of groups) g.people.forEach(p => {
    if (commuteInit(p)) return;
    if (NIGHT && !p.self && R() > NIGHT_IN + 0.15) { p.gone = true; p.y = -100; return; }
    if (p.desk && (p.self || R() < deskP(g))) { sitAt(p, p.desk, 0, R() * 0.8); return; }
    const u = R(), w = u < 0.45 ? 0 : u < 0.75 ? 1 : 2, L = ORD[w]; while (oi[w] < L.length) { const st = L[oi[w]++]; if (!st.occ && !st.desked && mayUse(p, st.s) && (w === 2 || !CAFE.isOutdoor(st.s))) { sitAt(p, st, 0, R() * 0.9); return; } }
    const n = Math.floor(R() * G.N.length); [p.x, p.y, p.z] = G.N[n]; p.node = n; p.until = 0; });
  // 持ち場：受付の中（access.dept hr）に人事、警備の立ち位置（access.dept security）に警備ロボを、ずっと置く
  // 店の持ち場（代表の指示 2026-12-07）：食堂・購買・カフェテリアに、店員の dots と店長を 1 人ずつ、ずっと置く。店長は架空の役で、体は研究員の型を借りる
  // dots は旧研究所のモデル（C.team.dot）が無いときは置かない（別の造形で代用しない。代表の指示 2026-12-08「見たことない未確認生物」）
  const MGR = ['haiku', 'copilot', 'grok'].filter(k => M[k]); let nMgr = 0;
  for (const sp of SPOTS) { const key = /-post-dot$/.test(sp.id) ? 'dot' : /-post-manager$/.test(sp.id) ? MGR[nMgr++ % MGR.length] : sp.access?.dept === 'hr' && sp.kind === 'reception' ? 'hr' : sp.access?.dept === 'security' ? 'guard' : null; if (!key || !M[key]) continue;
    const st = bySpot.get(sp)[0]; if (st.occ) { const o = st.occ; o.seat = null; st.occ = null; [o.x, o.y, o.z] = G.N[st.node]; o.node = st.node; o.until = 0; }
    const p = mk(people.length, key); p.post = sp; p.dept = key === 'hr' ? 'hr' : /-post-/.test(sp.id) ? 'shop' : 'security'; sitAt(p, st, 0); p.until = 1e12; people.push(p); }
  // 店の dots の持ち場（代表の依頼 2026-12-08「会計担当に dots」「カフェ店員ぽいエプロンをした dots」「調理担当の dots を 5 人」）：席の owner が dot・dot-chef-N の席に 1 人ずつ置く
  // 服：調理担当は白いエプロンとコック帽、カフェ店員は緑、購買・食堂の会計は青のエプロン（色は AD パレット）。nearObj が近くの描画で付ける
  if (M.dot) for (const st of seats) { const o = st.s.seats[st.i].owner || ''; if (!/^dot(-chef-\d+)?$/.test(o) || st.occ?.post) continue;
    if (st.occ) { const q = st.occ; q.seat = null; st.occ = null; [q.x, q.y, q.z] = G.N[st.node]; q.node = st.node; q.until = 0; }
    const p = mk(people.length, 'dot'); p.post = st.s; p.dept = 'shop'; p.wear = /chef/.test(o) ? 'chef' : /cafeteria|control-5-cafe/.test(st.s.room || '') ? 'cafe' : /^commons-1-(shop|dining)/.test(st.s.room || '') ? 'clerk' : null; sitAt(p, st, 0); p.until = 1e12; people.push(p); }   // 受付の dot はエプロンを付けない
  // 各研究室に研究員を最低 1 人置く（代表の指示 2026-12-07）：机の席（work）がある部屋で、机を持つ人が 0 人なら、その部屋の机に 1 人を足す（人数比の外。__pop.residents に数える）
  { const rooms = new Map(); for (const st of seats) if (st.s.kind === 'work' && st.s.room) (rooms.get(st.s.room) || rooms.set(st.s.room, []).get(st.s.room)).push(st);
    let nRes = 0;
    for (const [room, list] of rooms) { if (people.some(q => q.desk && q.desk.s.room === room)) continue;
      const st = list.find(x => !x.occ) || list[0], own = ownerOf(st), g = groups.find(x => x.id === own) || groups[people.length % groups.length], p = mk(people.length, g.id);
      p.group = g; p.dept = st.s.access?.dept || g.dept; p.prof = CAFE.profile('r' + p.id, p.key, p.dept); p.resident = room;
      if (st.occ) { const o = st.occ; o.seat = null; st.occ = null; [o.x, o.y, o.z] = G.N[st.node]; o.node = st.node; o.until = 0; }
      p.desk = st; st.desked = p; sitAt(p, st, 0, R() * 0.8); p.deskAct = 'type'; people.push(p); nRes++; }
    window.__residents = { added: nRes, rooms: rooms.size, empty: [...rooms.keys()].filter(r => !people.some(q => q.desk && q.desk.s.room === r)) }; }
  // 実際の稼働：担当の状態（working・idle などの種類だけ）を 30 秒ごとに読む。共有版は public.py の /api/agents（状態の種類だけの公開の形）
  async function poll() { try { const r = await fetch('/api/agents', { cache: 'no-store' }); if (!r.ok) return; const a = (await r.json()).permanent || {};
    for (const g of groups) if (!g.sub) g.state = a[g.id]?.state || 'unknown'; } catch (_) { } }
  setInterval(poll, 30000);
  function popStats() { window.__pop = { ratio: '1 : ' + RATIO, rule: '実際の担当 1 人につき ' + RATIO + ' 人（1 人目が本人、ほかは同僚）。作業中は ' + DESK_WORK * 100 + ' % が机、待機中は ' + DESK_IDLE * 100 + ' %。夜は建物の中に ' + NIGHT_IN * 100 + ' %（置き値）',
    desks: people.reduce((o, p) => { if (p.desk && p.group) { const k = ROOMDEPT.get(p.desk.s.room) || 'その他'; o[k] = (o[k] || 0) + 1; } return o; }, {}),   // 机のある部屋の部署ごとの人数（M52：表 2 の常駐人数と比べる）
    total: people.filter(p => !p.gone).length, all: people.length, night: NIGHT, residents: people.filter(p => p.resident).length, staff: people.filter(p => p.post).length,
    groups: groups.map(g => { const ps = g.people.filter(p => !p.gone), s = g.people.find(p => p.self); return { id: g.id, state: g.state, n: g.n, inside: ps.length, atDesk: +(ps.filter(p => p.desk && p.seat === p.desk).length / Math.max(1, ps.length)).toFixed(2), target: g.sub ? null : deskP(g), self: s ? { x: +s.x.toFixed(1), y: +s.y.toFixed(1), z: +s.z.toFixed(1), desk: s.desk?.s.room || null, atDesk: s.seat === s.desk } : null }; }) }; }
  let nextMeet = 60;
  function meetSched(now) { if (now < nextMeet) return; nextMeet = now + 180 + R() * 180;
    const tables = SPOTS.filter(s => s.kind === 'table' && s.zone === 'research' && !s.game && !globalThis.__rsvRooms?.has(s.room) && bySpot.get(s).every(st => !st.occ));   // 予約制の部屋の机は、予約（reservations-life.js）でだけ使う
    for (const tb of tables) { const c = tb.seats[0], mem = people.filter(p => p.desk && p.seat === p.desk && !p.consult && Math.abs(p.desk.p.y - c.y) < 0.8 && Math.hypot(p.desk.p.x - c.x, p.desk.p.z - c.z) < 30).slice(0, Math.min(4, tb.seats.length));
      if (mem.length >= 3) { meeting(now, mem, tb); return; } } }
  // 一緒に歩く組：本番の social.py の親密度が高い組から（TALK.fam）
  const famPairs = Object.entries(TALK.fam || {}).filter(([k]) => { const [a, b] = k.split('>'); return a < b; }).sort((a, b) => b[1] - a[1]).map(([k]) => k.split('>'));

  function sitAt(p, st, now, frac = 0) {
    p.seat = st; st.occ = p; p.walking = false; p.path = null; p.vf = 0; [p.x, p.y, p.z] = [st.p.x, st.p.y, st.p.z]; p.cx = p.x; p.cz = p.z; p.lane = 0; p.ry = st.p.rot; p.mode = st.p.pose === 'sit' && BODY[p.key]?.seat !== null ? 'sit' : 'stand';   // 椅子を使わない造形（浮く・車輪）は立ったまま
    if (st.p.pose === 'sit' && p.mode === 'stand') { p.x -= Math.sin(p.ry) * 0.25; p.z -= Math.cos(p.ry) * 0.25; p.cx = p.x; p.cz = p.z; }   // 立ったままの造形は、机に差し込んだ椅子の位置から 0.25 m 下がる（机にめり込まない）
    const d = st === p.desk ? [60, 180] : p.consult && st.s.kind === 'stand' ? [40, 80] : /coffee/.test(st.s.source || '') ? [60, 90] : p.meet === st.s ? [180, 300] : DWELL[st.s.kind] || [40, 120], dur = d[0] + R() * (d[1] - d[0]); p.until = now + dur * (1 - frac); p.arrived = now - dur * frac;
    if (st !== p.desk && !(p.consult && st.s.kind === 'stand')) p.consult = null;
    if (p.cafe && (p.cafe.kind in HQ1.PLANS || p.cafe.kind === 'guide')) { const k = p.cafeStep, c = p.cafe, m = CLOCK0 + now / 60, e = c.ev;
      const D = { reception: [20, 40], lobby_wait: [40, 80], board: [20, 45], garden: c.partner ? [600, 600] : [60, 120], interview: [480, 720], showcase: [45, 70], gallery: [40, 60], foyer: [60, 150], lounge: [120, 300], dining: [120, 300], gate: [3, 5] }[k] || [20, 60];
      let dur = D[0] + R() * (D[1] - D[0]); if (k === 'hall' && e) dur = Math.max(30, (e.at + e.len - m) * 60); if (k === 'foyer' && e && m < e.at) dur = Math.max(20, (e.at - m) * 60 - 30);   // 催しの始まりまで foyer で立ち話、終わりまで席で聞く
      p.until = now + dur * (1 - frac); p.arrived = now - dur * frac;
      if (k === 'board') boardStep(p, now); if (k === 'hall') stats1.events++; if ((k === 'showcase' || k === 'gallery') && c.kind === 'guide') stats1.tours++;
      if (k === 'garden' && c.partner?.cafe?.kind === 'meetup' && c.partner.seat?.s === st.s) { p.until = now + 60 + R() * 40; c.partner.until = p.until; stats1.meetups++; p.say = BUB.hello; } }   // 待ち合わせ：後から来た人が着いたら 1〜2 分話してから一緒に移動
    else if (p.cafeStep) { const k = p.cafeStep, c = CAFE.DWELL[k === 'snack' ? 'seat' : k] || [20, 40], dur = (c[0] + R() * (c[1] - c[0])) * (k === 'seat' || k === 'snack' ? 0.9 + p.prof.social * 0.2 : 1); p.until = now + dur * (1 - frac); p.arrived = now - dur * frac;
      if (k === 'tray') p.items = [...p.items.filter(x => x.id !== 'tray'), { id: 'tray', t0: now, t1: 1e12 }];
      if (k === 'return') p.items = p.items.filter(x => x.id !== 'tray');
      if (k === 'register' || k === 'unmanned') p.items = [...p.items.filter(x => x.id !== 'bottle' && x.id !== 'bag'), { id: (p.prof?.social ?? 0.5) > 0.5 || k === 'unmanned' ? 'bag' : 'bottle', t0: p.until, t1: p.until + BOTTLE[1] }]; }   // 買った物はレジの後から持つ
    const src = st.s.source || '';
    if (/coffee/.test(src)) p.items = [...p.items.filter(x => x.id !== 'cup'), { id: 'cup', t0: p.arrived + CUP[0], t1: p.arrived + CUP[0] + CUP[1] }];
    if (/conbini|vending/.test(src)) p.items = [...p.items.filter(x => x.id !== 'bottle'), { id: 'bottle', t0: p.arrived + BOTTLE[0], t1: p.arrived + BOTTLE[1] }];
  }
  // 部屋の利用ルール（代表の VISION-rooms.md、本番の部屋の利用ルールと同じ）：娯楽・休憩の行き先に、他部署の執務室・招待制・個人専用の場所を選ばない。机（work）は自分の部署の席だけ
  function LEISURE_OK(s) { return !s.access || s.access.scope === 'all' || s.access.scope == null; }
  // 使ってよい席：持ち場（personal・受付の中）は持ち場の人だけ、visitor は来訪者だけ、work は同じ部署の人だけ。娯楽・休憩は全員（all）の場所と自部署の場所（会議の机・ゲームは除く）
  function mayUse(p, s) { if (globalThis.__rsvRooms?.has(s.room) && p.rsv?.room !== s.room) return false;   // 代表の指示 2026-12-08「会議室使ってる人は絶対予約書いて」：予約の無い人は予約制の部屋の席を使わない（使う人は必ずカレンダーに載る）
    const a = s.access; if (p.post) return p.post === s; if (typeof a === 'string') return a === 'visitor' || !!(p.desk && p.desk.s.room === s.room);   // 部屋の担当の案（access: 'room'）は、その部屋に机がある人だけ
    if (CAFE_SET.has(s)) return false;   // 購買・食堂の場所は、cafeNext の一連の行動でだけ使う
    if (a?.scope === 'personal' || (a?.dept === 'hr' && s.kind === 'reception')) return false; if (a?.scope === 'visitor' && s.kind === 'reception') return !!p.visitor; if (a?.scope === 'project') return (a.members || []).includes(p.key); if (a?.scope === 'invite') return false;   // visitor は来訪者も入れる共用の場所（gen_interior.mjs の定義）。受付の席だけは来訪者用。project は関係者だけ
    return s.kind === 'work' ? (a?.dept ? a.dept === p.dept : false) : LEISURE_OK(s) || a.scope === 'visitor' || (a.scope === 'dept' && a.dept === p.dept && s.kind !== 'table' && !s.game); }
  // ---------- 購買＋カフェテリア（cafe-rules.js の規則で、1 段ずつ進める）----------
  const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const tablesNow = kinds => { const seen = new Set(), out = []; for (const k of kinds) for (const sp of PL[k] || []) if (!seen.has(sp)) { seen.add(sp); out.push({ spot: sp, kind: k, occ: bySpot.get(sp).map(st => st.occ?.prof || null) }); } return out; };
  function cafeNext(p, now) {
    const m = CLOCK0 + now / 60;
    if (!p.cafe) { if (p.post || p.visitor || p.star || !p.prof || (p.cafeCheck || 0) > now) return false; p.cafeCheck = now + 60;   // 1 分に 1 回、行くかを決める
      const d = CAFE.decide(p.prof, m, R) || hqDecide(p, m); if (!d) return false; p.cafe = { kind: d.kind, steps: d.steps.slice(), i: 0, ...d.extra }; }
    const c = p.cafe, k = c.steps[c.i++];
    if (c.kind in HQ1.PLANS || c.kind === 'guide') return hqStep(p, c, k, now);
    if (k === undefined || k === 'takeaway') { if (c.kind === 'meal' || c.kind === 'snack') p.prof.lastMeal = m; if (k === 'takeaway' && c.kind === 'meal') p.items = [...p.items.filter(x => x.id !== 'tray' && x.id !== 'bag'), { id: 'bag', t0: now, t1: now + 1800 }];   // 満席：弁当にして持ち帰る
      else p.items = p.items.filter(x => x.id !== 'tray'); p.cafe = null; p.cafeStep = null; return false; }
    if (k === 'desk' || k === 'exit' || k === 'mgate') { const t = k === 'desk' ? p.desk : k === 'exit' ? p.entrySt || DOOR : FG.slice().sort((a, b) => dist2(a.p, p) - dist2(b.p, p))[0];   // 出勤・退勤（上の「出勤」）
      if (k !== 'mgate') { p.cafe = null; p.cafeStep = null; } else p.cafeStep = 'gate';
      if (t && (k !== 'desk' || !t.occ) && goTo(p, t, now)) { if (k !== 'desk') t.occ = null; if (k === 'exit') p.homeBound = true; return true; } return k === 'mgate' ? cafeNext(p, now) : false; }
    let st = null;
    if (k === 'seat' || k === 'takeaway_lounge' || k === 'snack') { const T = tablesNow(k === 'seat' ? ['table_group', 'table_pair', 'solo_window', 'sofa', 'terrace'] : k === 'takeaway_lounge' ? ['takeaway_lounge'] : ['snack']);
      const ch = k === 'seat' ? CAFE.chooseSeat(p.prof, T, FAM, null, MOOD) : (T.find(t => t.occ.includes(null)) ? { t: T.find(t => t.occ.includes(null)) } : null);
      st = ch && bySpot.get(ch.t.spot).find(x => !x.occ);
      if (!st) { c.steps.splice(c.i, c.steps.length, 'takeaway'); return cafeNext(p, now); } p.joined = !!ch.join; p.terraceTarget = ch.t.kind === 'terrace'; }
    else { const L = PL[k] || PH[k]; if (!L?.length) return cafeNext(p, now);   // その設備がまだ無い：飛ばす
      st = L.flatMap(sp => bySpot.get(sp)).filter(x => !x.occ).sort((a, b) => dist2(a.p, p) - dist2(b.p, p))[0];
      if (!st) { c.i--; return queueUp(p, p.qs || L.flatMap(sp => bySpot.get(sp)).sort((a, b) => dist2(a.p, p) - dist2(b.p, p))[0], now) || (c.i++, cafeNext(p, now)); } }   // 空くまで並んで待つ。列は近い方の店のレジ台に作る（M62：購買とカフェテリアのレジが同じ register の候補にあり、先頭の店に並んでいた）
    // 晴天のテラス利用開始を数秒ずつずらし、全員が同じフレームに出発して通路を塞がないようにする。
    if (k === 'seat' && p.terraceTarget) {
      p.terraceWaitUntil ??= now + (p.id * 0.6180339 % 1) * 8;   // 人ごとに決まった 0〜8 秒（以前は未定義の hash を呼び、晴れの日に模擬が止まった。2026-12-08 監査）
      if (now < p.terraceWaitUntil) { p.until = p.terraceWaitUntil; return true; }
    }
    unqueue(p); p.cafeStep = k; if (!goTo(p, st, now)) { st.occ = null; return cafeNext(p, now); } return true;
  }
  // 列（M53 の追加 2026-12-08「8:30〜9:30 にレジ前に列が見えるように」）：店の席が埋まっていたら、先頭の席の節点から入口（DOOR）へ向かう道の網の経路に沿って並ぶ
  // 道の辺は家具を避けて作られている（tools/declip.mjs）。家具の 0.6 m 以内を通る辺（narrow）には並ばない。前が空けば詰める。QMAX 人か、経路が階段・坂に入る所で列を切り、あふれた人はその段を飛ばす（置き値）
  // 間隔：前後の人の体の幅（floors.json の body.w）の半分ずつ＋QGAP m（幅の広い造形が重ならないように）。扉の中心から QDOOR m 以内には並ばない（戸口をふさがない）。値は置き値
  const QS = new Map(), QP = new Map(), QGAP = 0.12, QMAX = 8, QDOOR = 1.0; CAFE.DWELL.queue ??= [3, 6];
  const QDOORS = []; for (const b of FJ?.buildings || []) for (const f of b.floors || []) for (const r of [...(f.rooms || []), ...(f.corridors || [])]) for (const d of r.doors || []) QDOORS.push([d.x, f.y, d.z]);
  const bw = p => BODY[p.key]?.w ?? 0.8;
  function qPath(st0) { let L = QP.get(st0); if (L) return L; const r = G.route(st0.node, DOOR?.node) || []; L = []; let acc = 0;
    for (let i = 1; i < r.length; i++) { const a = G.N[r[i - 1]], b = G.N[r[i]], d = Math.hypot(b[0] - a[0], b[2] - a[2]); if (Math.abs(b[1] - a[1]) > 0.3) break; L.push({ a, b, n: r[i - 1], s0: acc, d, nar: G.NAR.has(r[i - 1] + ',' + r[i]) }); acc += d; }
    QP.set(st0, L); return L; }
  function qAt(st0, s) {   // 経路の上の距離 s の点。並べない所は null、経路の先は undefined
    for (const e of qPath(st0)) { if (s > e.s0 + e.d) continue; if (e.nar) return null; const t = e.d ? (s - e.s0) / e.d : 0, x = e.a[0] + (e.b[0] - e.a[0]) * t, y = e.a[1], z = e.a[2] + (e.b[2] - e.a[2]) * t;
      if (QDOORS.some(d => Math.abs(d[1] - y) < 2 && Math.hypot(d[0] - x, d[2] - z) < QDOOR)) return null;
      return { s: st0.s, i: 0, p: { x, y, z, rot: Math.atan2(e.a[0] - e.b[0], e.a[2] - e.b[2]), pose: 'stand' }, node: e.n, occ: null }; } }
  function qSlots(st0, q) { const out = []; let s = 0, prev = null;   // 他の列の人（並ぶ位置 qt）と、店の席にいる人とも、体の幅の分だけ離す
    const near = [...QS].filter(([k]) => k !== st0).flatMap(([, v]) => v.filter(x => x.qt).map(x => [x.qt.p, bw(x)])).concat((bySpot.get(st0.s) || []).filter(x => x.occ).map(x => [x.occ, bw(x.occ)]));
    const clash = (t, o) => near.some(([c, w]) => Math.hypot(c.x - t.p.x, c.z - t.p.z) < (w + bw(o)) / 2 + QGAP);
    for (const o of q) { s += prev ? (bw(prev) + bw(o)) / 2 + QGAP : 0.3 + bw(o) / 2; let t; while ((t = qAt(st0, s)) === null || t && clash(t, o)) s += 0.25; if (!t) break; out.push(t); prev = o; }
    return out; }
  function queueUp(p, st0, now) { const q = QS.get(st0) || QS.set(st0, []).get(st0); if (!q.includes(p)) { if (q.length >= QMAX) return false; q.push(p); }
    const L = qSlots(st0, q), k = q.indexOf(p), t = L[k]; if (!t) { unqueue(p, st0); return false; }
    p.cafeStep = 'queue'; p.qs = st0; p.qk = k + 1; if (p.qt && Math.hypot(p.qt.p.x - t.p.x, p.qt.p.z - t.p.z) < 0.2) { p.until = now + 3 + R() * 3; return true; } p.qt = t;
    if (goTo(p, t, now)) t.occ = null; else p.until = now + 3 + R() * 3; return true; }
  function unqueue(p, st0 = p.qs) { const q = st0 && QS.get(st0); if (!q) return; const k = q.indexOf(p); if (k >= 0) q.splice(k, 1); p.qs = null; p.qk = 0; p.qt = null; }
  // ---------- 本館 1 階（hq1f-rules.js）----------
  const nearFree = (L, p) => (L || []).flatMap(sp => bySpot.get(sp)).filter(x => !x.occ && mayUseHQ(p, x.s)).sort((a, b) => dist2(a.p, p) - dist2(b.p, p))[0];
  const mayUseHQ = (p, s) => !s.access || s.access.scope !== 'project' || (s.access.members || []).includes(p.key);
  const idle = o => !o.gone && !o.cafe && !o.post && !o.star && !o.visitor && !o.lead && !o.walking && o.prof;
  function hqDecide(p, m) {   // 食事・コーヒー・購買が無いときに、1 階の行動を選ぶ
    const e = HQ1.eventAt(m);
    if (p.event && e && e.at === p.event.at && HQ1.phase(e, m) === 'before') { p.event = null; return { kind: 'event', steps: HQ1.PLANS.event.slice(), extra: { ev: e } }; }
    if (e && HQ1.phase(e, m) === 'before' && R() < 0.12 && PH.hall.length && dist2(p, PH.hall[0].seats[0]) < 90) return { kind: 'event', steps: HQ1.PLANS.event.slice(), extra: { ev: e } };   // 近くにいる人の一部は、掲示板を見なくても催しに来る
    const u = R();
    if (u < 0.03 && PH.board.length) return { kind: 'board', steps: ['board'] };
    if (u < 0.045 && p.prof.social > 0.5 && PH.garden.length) { const f = people.find(o => o !== p && idle(o) && CAFE.friendly(p.prof, o.prof, FAM) && dist2(o, p) < 60);
      if (f) { f.cafe = { kind: 'meetup', steps: ['garden', 'walk:lounge'], i: 0, partner: p, follower: true }; f.until = simT + 40 + R() * 80; f.cafeCheck = f.until; return { kind: 'meetup', steps: ['garden', 'walk:lounge'], extra: { partner: f } }; } }   // 友達とは 40〜120 秒ずらして庭園で落ち合う
    return null;
  }
  function hqStep(p, c, k, now) {
    if (k === undefined) { p.cafe = null; p.cafeStep = null; if (p.visitor) { p.visitor = false; p.lead = null; p.stick = false; } return false; }
    if (k === 'home') { p.cafe = null; p.cafeStep = null; p.visitor = false; p.lead = null; p.stick = false; return false; }   // 来訪者は街へ帰る（以後は街の人として動く）
    if (k === 'desk') { if (c.kind === 'guide') c.done = true; if (p.desk && !p.desk.occ && goTo(p, p.desk, now)) { p.cafeStep = k; return true; } return hqStep(p, c, c.steps[c.i++], now); }
    if (k.startsWith('tour:')) {   // 案内：案内役（guide）に、残りの tour: の段をまとめて渡し、自分はその横についていく
      const stops = []; c.i--; while (c.steps[c.i]?.startsWith('tour:')) stops.push(c.steps[c.i++].slice(5));
      const g = c.guide; if (!g) return hqStep(p, c, c.steps[c.i++], now);
      g.cafe = { kind: 'guide', steps: [...stops, g.post ? 'post' : 'desk'], i: 0, guest: p }; g.plan = g.cafe; g.until = now; p.lead = g; p.stick = true; p.cafeStep = 'tour'; return true; }
    if (k === 'post') { const st = bySpot.get(p.post)?.[0]; if (st && goTo(p, st, now)) { p.cafeStep = k; c.done = true; return true; } return false; }
    const key = k.startsWith('walk:') ? k.slice(5) : k, L = PH[key] || PL[key];
    if (k.startsWith('walk:') && c.partner && !c.follower && c.partner.cafe?.kind === 'meetup' && !c.partner.walking) { c.partner.lead = p; c.partner.stick = false; }   // 待ち合わせの後は、誘った人が先に立って一緒に歩く
    if (k.startsWith('walk:') && c.follower && p.lead) { c.i--; return true; }
    if (c.kind === 'guide' && c.i > c.steps.length - 1) c.done = true;
    const st = nearFree(L, p); if (!st) return hqStep(p, c, c.steps[c.i++], now);
    p.cafeStep = key; if (!goTo(p, st, now)) { st.occ = null; return hqStep(p, c, c.steps[c.i++], now); } return true;
  }
  // 来訪者・面接候補者・新人：決まった時刻に正面から入る（HQ1.ARRIVALS）。受付・待合いの後、案内役（来訪者＝社交的な机の研究員、候補者と新人＝人事）が迎えに来る
  let arrivedUpTo = CLOCK0;
  function arrivals(now) { const m = CLOCK0 + now / 60;
    for (const [at, kind] of HQ1.ARRIVALS) { if (!(at > arrivedUpTo && at <= m) || !M.human) continue;
      const st0 = nearFree(PH.reception, { x: 0, z: 0 }) || nearFree(PH.lobby_wait, { x: 0, z: 0 }); if (!st0) continue;
      const v = mk(people.length, 'human'); v.visitor = kind; v.prof = CAFE.profile('v' + at, 'human', null); const n = G.near(st0.p.x, st0.p.y, st0.p.z);
      let far = n; for (let i = 0; i < 6; i++) { const nb = G.adj[far].map(([j]) => j).sort((a, b) => dist2({ x: G.N[b][0], z: G.N[b][2] }, st0.p) - dist2({ x: G.N[a][0], z: G.N[a][2] }, st0.p))[0]; if (nb != null) far = nb; }   // 受付から 6 点離れた道の点から歩いて入る
      [v.x, v.y, v.z] = G.N[far]; v.node = far; v.until = now; v.cafe = { kind, steps: HQ1.PLANS[kind].slice(), i: 0 }; people.push(v); }
    arrivedUpTo = m; }
  // 待合いの来訪者に案内役を付ける。案内役は待合いまで来て、そこから一緒に回る
  function guides(now) {
    for (const v of people) { if (!v.visitor || !v.cafe || v.cafe.guide || v.cafeStep !== 'lobby_wait' || v.walking) continue;
      const hr = people.find(o => o.post && o.key === 'hr'), g = v.visitor === 'visitor' ? people.filter(o => o.desk && idle(o) && o.prof.social > 0.5).sort((a, b) => dist2(a, v) - dist2(b, v))[0] : hr;
      if (!g || g.cafe) continue; v.cafe.guide = g; v.until = now + 1e6;   // 案内役が来るまで待つ
      if (v.visitor === 'candidate') { g.cafe = { kind: 'guide', steps: ['lobby_wait', 'interview', 'post'], i: 0, guest: v }; v.cafe.steps.splice(v.cafe.i, 1, 'tour:interview'); }
      else g.cafe = { kind: 'guide', steps: ['lobby_wait'], i: 0, guest: v };
      g.plan = g.cafe; g.until = now; }
    for (const g of people) { const c = g.cafe; if (c?.kind !== 'guide' || g.walking || !c.guest || c.met) continue;
      if (g.cafeStep === 'lobby_wait' && dist2(g, c.guest) < 4) { c.met = true; c.guest.until = now + 3; g.until = now + 1e6; g.say = BUB.hello; } }   // 合流したら、来訪者の次の段（tour:）が案内役に道順を渡す
  }
  // 掲示板を見たら：催しに参加を決め、近くの友達を誘う（誘う・受ける の吹き出しは social-talk.json の語）
  function boardStep(p, now) { const e = HQ1.joinEvent(p.prof, CLOCK0 + now / 60); if (!e) return; p.event = e; p.say = inv('ask', e.name);
    if (HQ1.invites(p.prof)) { const f = people.find(o => o !== p && idle(o) && dist2(o, p) < 15 && CAFE.friendly(p.prof, o.prof, FAM)); if (f) { f.event = e; f.say = inv('accept'); stats1.invites++; } } stats1.boards++; }
  const stats1 = { boards: 0, invites: 0, events: 0, tours: 0, meetups: 0 };
  function goTo(p, st, now) { const from = p.seat ? p.seat.node : p.node; const r = G.route(from, st.node); if (!r) return false; p.fromSeat = p.seat; if (p.seat) { p.seat.occ = null; p.seat = null; }
    st.occ = p; p.target = st; p.path = r; p.pi = -1; p.walking = true; p.mode = 'stand'; p.node = from; p.cx = p.x; p.cz = p.z; p.lane = 0; return true; }   // pi = -1：席を立ったら、まず最初の節点（席の寄りの点）へ戻る
  // 帰宅（夜）：建物の出口の外（entrance-crossing、無ければ入館ゲート）まで道の網を歩き、着いたら描かない（p.gone。y を -100 にして在室の数から外す）
  const LOW_LEISURE = 0.45, NEAR_LEISURE = 0.75, hqSeats = seats.filter(st => st.s.building === 'hq' || /hq/.test(st.s.zone || '')), hqLv = new Map();   // 置き値
  for (const st of hqSeats) for (const d of [-1, 0, 1]) { const k = Math.round(st.p.y / 4) + d; (hqLv.get(k) || hqLv.set(k, []).get(k)).push(st); }
  const hqLow = hqSeats.filter(st => st.p.y > 1 && st.p.y < 9);
  const EXIT = seats.find(st => st.s.id === 'entrance-crossing') || seats.find(st => st.s.kind === 'gate');
  function goHome(p, now) { const g = p.group, inside = g.people.filter(q => !q.gone && !q.homeBound).length; if (!EXIT || inside <= Math.ceil(g.people.length * NIGHT_IN)) return false;
    p.cafe = { kind: 'commute', steps: [p.entrySt && p.entrySt !== DOOR ? 'mgate' : 'gate', 'exit'], i: 0 }; return cafeNext(p, now); }   // 帰り：来たときと同じ入口へ、ゲートを通って出る
  function leave(p, now) {
    if (p.gone) return;
    if ((NIGHT || CLOCK0 + now / 60 >= p.leaveAt) && p.group && !p.self && !p.visitor && !p.post && R() < 0.5 && goHome(p, now)) return;
    if (cafeNext(p, now)) return;
    if (p.desk && (p.self || p.resident || !p.group || R() < deskP(p.group)) && officeNext(p, now)) return;   // 担当が作業中なら 7 割、待機中なら 3 割の確率で机へ（本人と部屋の最低 1 人は机が中心）
    const from = p.seat ? p.seat.node : p.node; p.fromSeat = p.seat; if (p.seat) { p.seat.occ = null; p.seat = null; }
    const L = hqLv.get(Math.round(p.y / 4)), u = R(), afterTalk = p.socialAfterTalk > now && p.prof?.social > 0.55;
    const pool = afterTalk && p.habit.lounge ? hqLow : u < LOW_LEISURE ? hqLow : u < NEAR_LEISURE && L ? L : seats;   // 会話後は、社交的な人ほどラウンジに残る
    for (let k = 0; k < 12; k++) { const st = pool[Math.floor(R() * pool.length)]; if (st.occ || st.desked && st.desked !== p || !mayUse(p, st.s) || CAFE.isOutdoor(st.s) && !CAFE.goOutside(MOOD, R())) continue; const r = G.route(from, st.node); if (!r) continue;
      st.occ = p; p.target = st; p.path = r; p.pi = -1; p.walking = true; p.mode = 'stand'; p.node = from; p.cx = p.x; p.cz = p.z; p.lane = 0; return; }
    p.until = now + 10;   // 行き先が無い：10 秒後にもう一度
  }
  // かざす：読み取り機の方を向き、旧研究所の社員証の姿勢（act 'card'：右腕を前へ）で TAP 秒止まる。記録は __access（直近 200 件）に積む
  const sendQ = [];
  function tap(p, now) { const r = p.tapR; p.tapUntil = now + TAP[0] + R() * (TAP[1] - TAP[0]); p.tapping = true; p.vf = 0; globalThis.__readerTap = { id: r.id, t: Date.now() };
    const ev = { t: Date.now() / 1000, who: p.key, person: p.id, real: !!p.self, reader: r.id, room: r.room, floor: r.floor }; globalThis.__access.push(ev); if (globalThis.__access.length > 200) globalThis.__access.shift(); if (!PUBLIC) sendQ.push(ev); }
  // 私用の画面だけ、30 秒ごとにまとめて新サイトへ送る（POST /api/newco/access、本文 { events }）。無い・失敗するときは捨てる。共有版では送らない。同僚 19 人も 1 件ずつ送る
  globalThis.__accessByTap = RD.size > 0;   // 読み取り機があるときは、この画面のかざす動きが入室の記録を送る（reservations-life.js の席に着いたときの数え方と二重にしないための印）
  if (!PUBLIC && RD.size) setInterval(() => { if (!sendQ.length) return; const events = sendQ.splice(0); fetch('/api/newco/access', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ events }) }).catch(() => { }); }, 30000);
  // 1 人ずつの更新。歩く人は道の節点を順にたどり、最後に席へ寄る。前 0.6 m に人がいれば待つ
  function step(p, now, dt) {
    if (p.gone) return;
    if (p.lead) { const L = p.lead; if (!L.walking) { if (p.stick && L.plan && !L.plan.done) { if (p.walking) { p.walking = false; p.mode = 'stand'; } p.face = Math.atan2(L.x - p.x, L.z - p.z); return; } p.lead = null; p.stick = false; leave(p, now); return; } }   // 案内される人は、案内役が止まっている間はその横で待つ。案内役が歩く間は、自分の経路（道の網）を歩く（横へ直線で寄せない：家具・壁を通り抜けるため）
    if (p.walking && p.cafeStep === 'queue' && p.qs && QS.get(p.qs)?.[0] === p && !p.qs.occ && p.cafe && cafeNext(p, now)) return;   // 列の先頭が並ぶ位置へ歩いている間に店の席（レジ台など）が空いたら、そのまま席へ向かう（M62：遠くから列に入った人が歩き終えるまでレジが空いていた）
    if (!p.walking) { if (now >= p.until) leave(p, now); return; }
    // 道の中心（cx, cz）を進み、表示の位置は進む向きの右へ lane だけずらす（すれ違う人が同じ線の上で重ならないように、左右に分かれて歩く）
    // 経路の点：道の節点の列と、着く席。席の寄りの点（approach）を経路に足す案は、2 階の 20 回の読み取りで歩く人の交差が 1.1 % から 2.1 % に増えたため使わない（寄りの点から最寄りの節点への線が家具を横切る所がある）
    if (p.ptsFor !== p.path) { const a0 = null, a1 = null;
      p.pts = [...(a0 ? [a0] : []), ...p.path.map(i => G.N[i]), ...(a1 ? [a1] : []), [p.target.p.x, p.target.p.y, p.target.p.z]]; p.ptsNode = [...(a0 ? [-1] : []), ...p.path, ...(a1 ? [-1] : []), -1];
      if (a0 && p.pi >= 0) p.pi++; p.ptsFor = p.path; p.tapIdx = -1;
      const room = p.target.s.room, rd = RD.get(room), from = p.fromSeat?.s.room;
      if (rd && from !== room) { const R0 = ROOMPOLY.get(room), k = p.pts.findIndex((q, i) => i > Math.max(0, p.pi) && Math.abs(q[1] - R0.y) < 1 && inPolyXZ(q[0], q[2], R0.poly));
        if (k > 0) { const o = p.pts[k - 1], r = rd.slice().sort((a, b) => Math.hypot(a.door[0] - p.pts[k][0], a.door[1] - p.pts[k][2]) - Math.hypot(b.door[0] - p.pts[k][0], b.door[1] - p.pts[k][2]))[0], L = Math.hypot(o[0] - r.door[0], o[2] - r.door[1]) || 1, u = Math.min(0.6, L) / L;
          p.pts.splice(k, 0, [r.door[0] + (o[0] - r.door[0]) * u, R0.y, r.door[1] + (o[2] - r.door[1]) * u]); p.ptsNode.splice(k, 0, -1); p.tapIdx = k; p.tapR = r; } }   // 扉から 0.6 m 手前（通路の側）で止まる
      p.fromSeat = null; }
    if (p.tapUntil) { if (now < p.tapUntil) { p.tapping = true; p.face = Math.atan2(p.tapR.x - p.x, p.tapR.z - p.z); return; } p.tapUntil = 0; p.tapping = false; }
    const pts = p.pts, last = p.pi + 1 >= pts.length - 1;
    const q = pts[Math.min(p.pi + 1, pts.length - 1)], dx = q[0] - p.cx, dy = q[1] - p.y, dz = q[2] - p.cz, d = Math.hypot(dx, dz);
    // 前（進む向き ±0.45 m の幅、0.9 m 以内）に人がいれば止まる。横に 0.45 m 以上離れたすれ違いでは止まらない
    let v = p.sp; for (const o of grid.near(p.x, p.z)) { if (o === p || o.lead === p || p.lead === o || d < 1e-6) continue; const ox = o.x - p.x, oz = o.z - p.z, ahead = (ox * dx + oz * dz) / d, lat = Math.abs(ox * dz - oz * dx) / d; if (ahead > 0.1 && ahead < 0.9 && lat < 0.45 && Math.abs(o.y - p.y) < 1) { v = 0; break; } }
    if (v === 0) { p.wait += dt; if (p.wait < 3) return; v = p.sp * 0.5; } else p.wait = 0;   // 3 秒待っても前が空かなければ、ゆっくり進む（行き詰まりを避ける）
    { const sty = M[p.key].ch.sty || {}, want = last ? Math.min(1, Math.sqrt(Math.max(0.04, 2 * (sty.decel || 4.5) * d)) / p.sp) : 1;   // 加速と減速：旧研究所の movement.js と同じ式（歩き出しは accel、席の手前は decel で速さを落とす）
      p.vf = (p.vf || 0) + Math.max(-dt * (sty.decelRate || 3.2), Math.min(dt * (sty.accel || 2.2), want - (p.vf || 0))); v *= Math.max(0.15, p.vf); }
    const na = p.ptsNode[p.pi], nb = p.ptsNode[p.pi + 1], nar = p.pi < 0 || na < 0 || nb < 0 || G.NAR.has(na + ',' + nb);   // 席から寄りの点への線と、家具の近くの辺では lane を 0 へ（速く戻す）
    p.lane += Math.max(-dt * (nar ? 1.5 : 0.6), Math.min(dt * 0.6, (last || nar ? 0 : 0.3) - p.lane));
    const put = () => { const ry = p.ry; p.x = p.cx + Math.cos(ry) * p.lane; p.z = p.cz - Math.sin(ry) * p.lane; };
    const mv = v * dt; if (d < 1e-6 || mv >= Math.hypot(d, dy)) { p.cx = q[0]; p.y = q[1]; p.cz = q[2]; p.pi++; put(); if (p.pi === p.tapIdx) { tap(p, now); return; } if (p.pi >= pts.length - 1) { sitAt(p, p.target, now); p.node = p.target.node; if (p.homeBound) { p.seat.occ = null; p.seat = null; p.gone = true; p.y = -100; } } return; }
    const k = mv / Math.hypot(d, dy); p.cx += dx * k; p.y += dy * k; p.cz += dz * k; if (d > 0.05) p.ry = Math.atan2(dx, dz); put();
  }
  // ---------- 研究棟の執務（机で作業・画面を見る・隣と相談・会議・コーヒー）----------
  // 机の席を持つ人（p.desk）は、席に戻るたびに次を選ぶ：作業を続ける 55%、隣の席の人に相談 25%、コーヒーを汲みに行く 20%（カップを持っていないとき）。会議は会議の机に同じ部署の 3〜4 人を集める
  const near3 = (a, b, r) => Math.abs(a.y - b.y) < 0.8 && Math.hypot(a.x - b.x, a.z - b.z) < r;
  function officeNext(p, now, force) {
    const back = () => { if (p.seat === p.desk) return false; return goTo(p, p.desk, now); };
    if (p.seat && p.seat !== p.desk) { p.meet = null; return back(); }   // 相談・コーヒー・会議の後は机に戻る
    const u = force === 'consult' ? 0 : force === 'coffee' ? 0.3 : R(), hasCup = p.items.some(x => x.id === 'cup' && x.t1 > now);
    if (u < 0.25) { const mate = seats.find(st => st !== p.desk && st.s.kind === 'work' && st.occ && st.occ.seat === st && near3(st.p, p.desk.p, 6));
      const spot = mate && seats.filter(st => !st.occ && st.s.kind === 'stand' && near3(st.p, mate.p, 4)).sort((x, y) => Math.hypot(x.p.x - mate.p.x, x.p.z - mate.p.z) - Math.hypot(y.p.x - mate.p.x, y.p.z - mate.p.z))[0];
      if (spot && goTo(p, spot, now)) { p.consult = mate.occ; return true; } }
    if (u >= 0.25 && u < 0.45 && !hasCup) { const cf = seats.filter(st => !st.occ && /coffee/.test(st.s.source || '') && near3(st.p, p.desk.p, 40)).sort((a, b) => Math.hypot(a.p.x - p.x, a.p.z - p.z) - Math.hypot(b.p.x - p.x, b.p.z - p.z))[0];
      if (cf && goTo(p, cf, now)) return true; }
    const d = DWELL.work; p.until = now + d[0] / 4 + R() * (d[1] - d[0]) / 4; p.deskAct = R() < 0.6 ? 'type' : 'idle'; return true;   // 作業を続ける（1.25〜5 分ごとに、打つ・画面を見るを切り替える）
  }
  function meeting(now, members, table) {   // 会議：机の人を会議の机へ
    const ts = bySpot.get(table).filter(st => !st.occ); members.slice(0, ts.length).forEach((p, i) => { if (goTo(p, ts[i], now)) p.meet = table; });
  }
  // 近い人を探すための 2 m の格子
  const grid = { m: new Map(), key: (x, z) => (Math.floor(x / 2) + 500) * 1000 + Math.floor(z / 2) + 500,
    build() { this.m.clear(); for (const p of people) { const k = this.key(p.x, p.z); if (!this.m.has(k)) this.m.set(k, []); this.m.get(k).push(p); } },
    near(x, z) { const out = [], i0 = Math.floor(x / 2), j0 = Math.floor(z / 2); for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) { const a = this.m.get((i + 500) * 1000 + j + 500); if (a) out.push(...a); } return out; } };

  // ---------- 描画 ----------
  // 遠くの人：造形ごと・姿勢（立つ・座る）ごとに、本番の造形を止めた形（bake）の InstancedMesh を 1 つずつ。色と比率は旧研究所のまま
  const mat4 = new THREE.Matrix4(), zero = new THREE.Matrix4().makeScale(0, 0, 0), farMat = new THREE.MeshLambertMaterial({ vertexColors: true }), FAR = {};
  for (const k of Object.keys(M)) { const n = people.filter(p => p.key === k).length + (k === 'human' ? 40 : 4); FAR[k] = {};   // 後から来る来訪者（human）の分を 40 人空けておく（置き値）
    for (const mode of ['stand', 'sit']) { const im = new THREE.InstancedMesh(bake(M[k], pose, mode), farMat, n); im.frustumCulled = false; im.name = 'life-far-' + k + '-' + mode; dyn(im); root.add(im); FAR[k][mode] = im; } }
  for (const k in FAR) for (const md in FAR[k]) FAR[k][md].userData.cap = FAR[k][md].count;   // 毎フレーム、描く人だけを前から詰めて count を合わせる（描かない人の三角形を描画に回さない）
  // 表示する高さ：plan-di の表示中の階（P.view）に入る人だけを描き、分解表示の階のずれを足す。都市の全景（plan-d）は P.hideInside で建物の中の人を描かない。表示しない人は null
  const inPolyXZ = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
  function shownY(p) {
    if (p.gone) return null; if (ctx.P?.hideInside?.(p.x, p.y, p.z)) return null;
    const v = ctx.P?.view; if (!v) return p.y;
    const f = v.floors.find(f => p.y >= f.y - 0.5 && p.y < f.y + f.h - 0.5); if (!f || !v.lv.includes(f.level)) return null;
    if (!inPolyXZ(p.x, p.z, f.outline) && !f.rooms.some(r => r.poly && inPolyXZ(p.x, p.z, r.poly))) return null;   // 建物の外（街の道）は本館の内部の画面では描かない
    if (v.keep && !v.keep([p.x, p.z])) return null;
    return p.y + v.yOff(f.level);
  }
  // 本人の印：旧研究所の作業の印（白い丸を担当の色の輪で囲む .wk）と同じ形。作業中は輪の中に打鍵の記号を描く。架空の同僚には付けない
  const markTex = (acc, on) => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(32, 32, 26, 0, 7); g.fill(); g.lineWidth = 6; g.strokeStyle = '#' + new THREE.Color(acc ?? 0x8ea0b4).getHexString(); g.stroke();
    if (on) { g.strokeStyle = '#1d2733'; g.lineWidth = 4.5; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(24, 22); g.lineTo(15, 32); g.lineTo(24, 42); g.moveTo(40, 22); g.lineTo(49, 32); g.lineTo(40, 42); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
  const marks = new Map(); for (const p of people.filter(q => q.self)) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: markTex(M[p.key].acc, false), depthTest: false, transparent: true })); s.renderOrder = 11; s.userData.on = false; dyn(s); root.add(s); marks.set(p, s); }
  if (marks.size) { const d = document.createElement('div'); d.id = 'life-note'; d.style.cssText = 'position:fixed;left:12px;top:46px;z-index:2;max-width:min(330px,70vw);background:#fffe;color:#223;padding:4px 8px;border-radius:6px;font:11px/1.45 system-ui,sans-serif;box-shadow:0 1px 4px #0002;pointer-events:none';
    d.innerHTML = '<span style="display:inline-block;width:11px;height:11px;border-radius:50%;border:2.5px solid #d97757;background:#fff;vertical-align:-2px"></span> 実際の担当の本人（' + marks.size + ' 人）<br>ほかの研究員は同僚（担当 1 人につき 20 人）'; document.body.appendChild(d); }
  const ryOf = p => (!p.walking || p.tapping) && p.face != null ? p.face : !p.walking && p.seat?.s.gaze && p.seat.s.kind !== 'bench' && p.seat.s.kind !== 'table' ? Math.atan2(p.seat.s.gaze[0] - p.x, p.seat.s.gaze[2] - p.z) : p.ry;
  const near = new Map();   // 人 → 本番の造形の写し { obj, nodes, st, props, bub }
  function nearObj(p) {
    let e = near.get(p); if (e) return e; const m = M[p.key], obj = m.proto.clone(true), nodes = []; obj.traverse(o => nodes.push(o)); obj.scale.setScalar(m.bs * m.k);
    const hold = nodes.find(o => o.name === 'hold') || null; dyn(obj); root.add(obj);
    if (p.wear) { const mt = c => new THREE.MeshLambertMaterial({ color: c }), col = { chef: 0xffffff, cafe: 0x86a88b, clerk: 0x789cb7 }[p.wear];
      const ap = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.3, 0.02), mt(col)); ap.position.set(0, 0.46, 0.22); obj.add(ap);   // エプロンの胸当てと前掛け
      const tie = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.02), mt(0xd9c5a7)); tie.position.set(0, 0.68, 0.21); obj.add(tie);
      if (p.wear === 'chef') { const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.2, 10), mt(0xffffff)); hat.position.set(0, 1.0, 0); obj.add(hat); }   // コック帽
      dyn(obj); }
    e = { obj, nodes, st: { j: { ...m.ch.j }, T: { ...m.ch.T }, tr: null }, props: {}, hold }; near.set(p, e); return e;
  }
  function drive(p, e, t, dt) {   // 本番の pose を、この人の状態で呼び、部品の動きを写す
    const m = M[p.key], ch = m.ch, src = m.src, dst = e.nodes; if (src.length !== dst.length) return;
    if (e.st.tr) for (let i = 1; i < src.length; i++) { const a = e.st.tr[i]; src[i].position.copy(a.p); src[i].rotation.copy(a.r); src[i].scale.copy(a.s); src[i].visible = a.v; }
    Object.assign(ch, { walking: p.walking && !p.tapping, v: p.walking && !p.tapping ? p.sp : 0, mode: p.mode, act: p.tapping ? 'card' : p.walking ? 'walk' : (p.talkAct || ACT[p.seat?.s.kind] || 'idle'), ph: p.ph, j: e.st.j, T: e.st.T, real: !!(p.self && p.group?.state === 'working'), fat: 0, pause: 0, recvUntil: 0, faceUntil: 0, ry: 0 });
    pose(ch, t, dt);
    e.st.tr = src.map(o => ({ p: o.position.clone(), r: o.rotation.clone(), s: o.scale.clone(), v: o.visible }));
    for (let i = 1; i < src.length; i++) { dst[i].position.copy(src[i].position); dst[i].rotation.copy(src[i].rotation); dst[i].scale.copy(src[i].scale); dst[i].visible = src[i].visible; }
  }
  // 会話：同じ場所（席の組）に 2 人以上いれば、本番の会話の写しを順に吹き出しで出す
  const convs = (TALK.convs || []).filter(c => !c.turns.some(u => /None|undefined/.test(u.text)));   // 話題の値が欠けた会話（social.py の写しに None が入ったもの）は使わない
  // 会話の台本（Codex 作 lab/conversation-scripts.json、M64）：部屋（location）と時間帯（hours）が合う台本を social.py の会話より先に使う。台本の {変数} は販売データ（/api/newco/analytics の今日の品の数）で埋め、埋められない台本は使わない（公開版など）
  const SCR = await fetch('/lab/conversation-scripts.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
  const SOLD = PUBLIC ? null : await fetch('/api/newco/analytics', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(a => a?.orders?.today_items || null).catch(() => null);
  const CROISSANT = 12;   // 置き値：カフェテリアのハムチーズクロワッサンの 1 日の仕込みの数
  const VARS = SOLD ? { croissant_remaining: Math.max(0, CROISSANT - (SOLD['ハムチーズクロワッサン'] || 0)) } : {};
  const SCRIPTS = (SCR?.scripts || []).map(sc => { let ok = true; const turns = sc.turns.map(u => ({ who: u.who, text: u.text.replace(/\{(\w+)\}/g, (_, k) => VARS[k] ?? (ok = false, '')) })); return ok ? { ...sc, turns, members: sc.personas.map(x => x.id ?? x) } : null; }).filter(Boolean);
  globalThis.__scripts = { n: SCRIPTS.length, of: (SCR?.scripts || []).length, vars: VARS, used: 0 };
  const BUB = TALK.bubble || {}, inv = (k, p) => { const x = (TALK.invite || {})[k]; return x ? (x.c || x.p || [''])[0].replace('{label}', p) : ''; };
  // 台本は骨格だけを借り、親愛度とペルソナで少し崩す。
  const affinity = (a, b) => Math.max(FAM[`${a.key}>${b.key}`] || 0, FAM[`${b.key}>${a.key}`] || 0);
  function personaTalk(text, speaker, other, fam) {
    let s = text, social = speaker.prof?.social ?? 0.5;
    if (fam < 0.13) s = s.replace(/だよね|だな|だよ。/g, 'ですね。').replace(/お前|俺/g, 'あなた');
    else if (fam > 0.34 && social > 0.55) s = s.replace(/ですね。$/g, 'だよね。').replace(/です。$/g, 'だな。');
    if (speaker.key === 'codex' && fam > 0.3 && R() < 0.22) s = `まあ、${s}`;
    if (other?.key === 'haiku' && fam > 0.25 && R() < 0.2) s = s.replace(/。$/, '、たぶん。');
    return s;
  }
  const chess = new Map();   // チェス盤 → 対局の状態 { t0, moves, win }
  function officeTalk(t) {
    for (const p of people) { if (p.walking || !p.seat) continue;
      if (p.visitor && (p.seat.s.kind === 'reception' || PH.reception.includes(p.seat.s))) { const m = people.find(o => o.post && o.post.kind === 'reception' && !o.walking && near3(o, p, 4)); if (m) { const k = Math.floor((t - p.arrived) / 2.5) % 4;   // 受付：人事があいさつし、来訪者がうなずき、用件を話す
        m.say = [BUB.hello, null, BUB.talk, null][k]; p.say = [null, BUB.nod, null, BUB.talk][k]; m.talkAct = k % 2 ? 'idle' : 'meet'; p.talkAct = k % 2 ? 'meet' : 'idle'; m.face = Math.atan2(p.x - m.x, p.z - m.z); p.face = Math.atan2(m.x - p.x, m.z - p.z); continue; } }
      if (p.consult && p.seat.s.kind === 'stand') { const m = p.consult, k = Math.floor((t - p.arrived) / 3) % 4; p.face = Math.atan2(m.x - p.x, m.z - p.z);
        p.say = ['相談いいですか', null, BUB.think, null][k]; p.talkAct = k % 2 ? 'idle' : 'point'; m.say = [null, BUB.tilt, null, BUB.nod][k]; m.talkAct = k % 2 ? 'meet' : 'type'; m.face = Math.atan2(p.x - m.x, p.z - m.z); }
      else if (p.seat === p.desk && !people.some(o => o.consult === p && !o.walking && o.seat?.s.kind === 'stand')) { p.talkAct = p.deskAct || 'type'; p.say = null; } }
  }
  function chessStep(t) {   // 誘う → 向かい合って座る → 交互に指す → 観戦 → 勝敗の反応（本番の部屋の利用ルールの担当と同じ順番）
    for (const [s, list] of bySpot) { if (s.game !== 'chess') continue; const ps = list.map(x => x.occ).filter(p => p && p.seat?.s === s && !p.walking);
      if (ps.length < 2) { chess.delete(s); continue; } let g = chess.get(s); if (!g) chess.set(s, g = { t0: t, n: 10 + Math.floor(R() * 8), win: R() < 0.5 ? 0 : 1 });
      const e = t - g.t0, mv = Math.floor((e - 4) / 5);
      ps.forEach((p, i) => { p.until = Math.max(p.until, t + 5); p.face = Math.atan2(ps[1 - i].x - p.x, ps[1 - i].z - p.z); p.say = null; p.talkAct = 'idle'; });
      if (e < 4) { ps[0].say = inv('ask', (TALK.invite_label || {}).chess || 'チェス'); ps[1].say = e > 2 ? inv('accept') : null; }
      else if (mv < g.n) { const who = ps[mv % 2]; who.talkAct = (e - 4) % 5 < 1.5 ? 'give' : 'idle'; if ((e - 4) % 5 < 1.5) who.say = BUB.think; }
      else if (mv < g.n + 2) { ps[g.win].say = BUB.highfive; ps[g.win].talkAct = 'point'; ps[1 - g.win].say = BUB.think; }
      else { ps.forEach(p => { p.until = t; }); chess.delete(s); }
      // 観戦：チェス盤の視線の先を見る立ち位置にいる人は、盤を向く
      for (const st of seats) if (st.occ && st.s.kind === 'stand' && st.s.gaze && Math.hypot(st.s.gaze[0] - ps[0].x, st.s.gaze[2] - ps[0].z) < 2.5 && !st.occ.walking) st.occ.face = Math.atan2(st.s.gaze[0] - st.occ.x, st.s.gaze[2] - st.occ.z); }
  }
  function meetStep(t) {   // 会議の机：座っている人が順に話す
    for (const [s, list] of bySpot) { if (s.kind !== 'table' || s.zone !== 'research' || s.game) continue; const ps = list.map(x => x.occ).filter(p => p && p.seat?.s === s && !p.walking && (p.desk || p.meet === s)); if (ps.length < 2) continue;
      const k = Math.floor(t / 4) % ps.length; const cx = ps.reduce((a, p) => a + p.x, 0) / ps.length, cz = ps.reduce((a, p) => a + p.z, 0) / ps.length;
      ps.forEach((p, i) => { p.talkAct = i === k ? 'meet' : 'idle'; p.say = i === k ? (Math.floor(t / 4) % 3 === 2 ? BUB.think : BUB.talk) : (i === (k + 1) % ps.length && Math.floor(t / 2) % 2 ? BUB.nod : null); p.face = Math.atan2(cx - p.x, cz - p.z); }); }
  }
  // 部屋の担当の台本（spot.stages）：その場所にいる間、段を 4 秒ずつ順に演じる。段の名前から動作・吹き出し・持ち物を決める（AI は呼ばない）
  // 実記録に連動する段（enter_capsule：実際の接続で光っているときだけ）は、記録を読まないので演じない
  const STAGE = n => /^(point|guide_point|point_screen|swipe_table)/.test(n) ? ['point', null] : /^(discuss|explain|answer|show_partner)/.test(n) ? ['meet', BUB.talk] : /^question/.test(n) ? ['meet', BUB.tilt] : /^(nod|listen)/.test(n) ? ['idle', /nod/.test(n) ? BUB.nod : null]
    : /^(type|analyze|assemble|log|note|write|measure|fix|start_run|open_laptop)/.test(n) ? ['type', null] : /^(walk_|arrive|leave|sit_down|gather|enter_capsule|called)/.test(n) ? null : ['idle', /compare|look_b/.test(n) ? BUB.think : null];
  function stageStep(t) {
    for (const p of people) { const s = p.seat?.s; if (!s?.stages || p.walking || p.seat.s !== s) continue; const L = s.stages.filter(n => STAGE(n)); if (!L.length) continue;
      const n = L[Math.floor((t - (p.arrived || 0)) / 4) % L.length], a = STAGE(n); p.talkAct = a[0]; if (!p.say || a[1]) p.say = a[1];
      if (/^pick_/.test(n) && s.hold && !p.items.some(x => x.id === s.hold && x.t1 > t)) p.items = [...p.items, { id: s.hold, t0: t, t1: t + 600 }];   // 本・工具を取ったら持つ（return_book で返す）
      if (/^return_/.test(n)) p.items = p.items.filter(x => x.id !== s.hold);
      if (s.gaze && /look|watch|read|check|inspect|stop_glass|point/.test(n)) p.face = Math.atan2(s.gaze[0] - p.x, s.gaze[2] - p.z); } }
  function hqTalk(t) {
    stageStep(t);
    for (const p of people) { const c = p.cafe; if (!c || p.walking) continue;
      if (c.kind === 'guide' && (p.cafeStep === 'showcase' || p.cafeStep === 'gallery' || p.cafeStep === 'board' || p.cafeStep === 'garden' || p.cafeStep === 'dining') && c.guest) { const k = Math.floor((t - p.arrived) / 3) % 4, gz = p.seat?.s.gaze;   // 展示を指差して説明する
        p.talkAct = k % 2 ? 'meet' : 'point'; p.say = [BUB.talk, null, BUB.talk, null][k]; c.guest.say = [null, BUB.surprise, null, BUB.nod][k]; if (gz) { p.face = Math.atan2(gz[0] - p.x, gz[2] - p.z); c.guest.face = p.face; } }
      if (p.cafeStep === 'hall' && c.ev) { const sp = people.find(o => o.cafe?.ev === c.ev && o.cafeStep === 'hall' && !o.walking); const m = CLOCK0 + t / 60, qa = m > c.ev.at + c.ev.len - 6;   // 発表：最初に座った人が話し、最後の 6 分は質疑
        if (p === sp) { p.say = Math.floor(t / 4) % 2 ? BUB.talk : null; p.talkAct = 'meet'; } else { p.say = qa && Math.floor(t / 5 + p.id) % 7 === 0 ? BUB.tilt : Math.floor(t / 6 + p.id) % 9 === 0 ? BUB.nod : null; p.talkAct = 'idle'; } } }
    for (const sp of PH.vlm) { const ps = bySpot.get(sp).map(x => x.occ).filter(o => o && !o.walking && o.seat?.s === sp); if (ps.length < 2) continue; const k = Math.floor(t / 4) % 4;   // VLM 実験室：並んで画像を比較し、隣に説明する
      ps[0].talkAct = k % 2 ? 'type' : 'point'; ps[0].say = [BUB.think, null, BUB.talk, null][k]; ps[1].talkAct = k % 2 ? 'meet' : 'type'; ps[1].say = [null, BUB.tilt, null, BUB.nod][k]; }
  }
  function talkStep(t) {
    officeTalk(t); chessStep(t); meetStep(t); hqTalk(t);
    for (const [s, list] of bySpot) { if (s.game || s.kind === 'work' || (s.kind === 'table' && s.zone === 'research')) continue; const ps = list.map(x => x.occ).filter(p => p && p.seat?.s === s && !p.walking && !p.consult); if (ps.length < 2 || !(s.talk || CAFE_SET.has(s) && s.seats.length >= 2)) { ps.forEach(p => { if (!p.desk) { p.talkAct = null; p.say = null; } }); continue; }   // 食堂・カフェの 2 人以上の机は talk が無くても話す（食べながらの会話、M64）
      // 会話は、座っている 2 人の組（key）で social.py が作ったものを使う。組の会話が無いとき（同じ key・人間どうし）は、相手の名前を呼ばない会話から選ぶ
      const ks = [ps[0].key, ps[1].key], mine = convs.filter(c => ks.includes(c.members[0]) && ks.includes(c.members[1]) && ks[0] !== ks[1]), pool = mine.length ? mine : convs.filter(c => !c.turns.some(u => /さん/.test(u.text)));
      const hr = Math.floor((CLOCK0 + t / 60) / 60) % 24, scs = SCRIPTS.filter(x => x.location === s.room && (!x.hours || hr >= x.hours[0] && hr < x.hours[1]));
      const per = scs.length ? 4 * Math.max(...scs.map(x => x.turns.length)) + 8 : 40, cv = scs.length ? scs[(SPOTS.indexOf(s) * 7 + Math.floor(t / per)) % scs.length] : pool[(SPOTS.indexOf(s) * 7 + Math.floor(t / 40)) % pool.length]; if (!cv) continue;
      if (scs.length) { globalThis.__scripts.used++; globalThis.__scripts.last = cv.id + '@' + s.room; }
      const fam = affinity(ps[0], ps[1]), drift = fam > 0.34 ? 1 : fam < 0.13 ? 2 : 0;   // 親愛度：高い組は 1 つ先、低い組は 2 つ先から話し始める。口調は personaTalk が親愛度で変える
      const turn = cv.turns[(Math.floor((t % per) / 4) + drift) % cv.turns.length], who = mine.length && !scs.length ? (ps[0].key === turn.who ? 0 : 1) : cv.members.indexOf(turn.who) === 0 ? 0 : 1;
      ps.forEach((p, i) => { const other = ps[i === 0 ? 1 : 0]; if (i === who) { p.socialAfterTalk = t + 60 + (p.prof?.social ?? 0.5) * 120;   /* conversation-behavior.json：会話後にラウンジに残るのは最大 3 分（旧 90 秒＋は最大 3.5 分） */ p.talkMemory = [...(p.talkMemory || []).filter(x => t - x.t < 900), { t, topic: cv.topic, with: other.key, line: turn.text }].slice(-5); } p.say = i === who ? personaTalk(turn.text, p, other, fam) : null; p.talkAct = i === who ? 'meet' : null;
        const o = ps[i === 0 ? 1 : 0]; if (p.mode !== 'sit' || s.kind === 'table') p.face = Math.atan2(o.x - p.x, o.z - p.z); }); }
  }
  let cafeStats = null;
  // ---------- 室内楽・ジャズの催し（lab/campus-events.json）とメイン研究員（代表の依頼 2026-12-08）----------
  // 開催日：日本の日付から決まる値で、平日のおよそ 11 日に 1 日（月 2 回程度）。?event=<id> でその日に開く（確認用）。演目は 3 つから日付で選ぶ
  // 時刻（置き値）：室内楽 12:15〜12:40・アコースティック 15:00〜15:30・ジャズ 18:00〜18:40。舞台（atrium-stage。本館 1 階の研究の谷、interior/1f-atrium.js。M66 で屋外の広場から移した）に演奏者 3 人（席 0＝ピアノ）、客席（atrium-tier-*）に聴く人を最大 14 人
  // メイン研究員（人。旧研究所の human の造形）：コントラバスが好き。昼休み 12:00〜12:50 は舞台で練習し、催しでは演奏者に入る。ほかの時間はふつうに過ごし、コントラバスは持たない
  const EVJ = await fetch('/lab/campus-events.json', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null);
  const MUS = (() => { const STG = SPOTS.find(s => s.id === 'atrium-stage'), TIER = SPOTS.filter(s => /^atrium-tier-/.test(s.id)); if (!STG || !EVJ?.events?.length || !M.human) return null;
    const d = new Date(Date.now() + (new Date().getTimezoneOffset() + 540) * 6e4), key = d.toISOString().slice(0, 10); let h = 7; for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const WIN = { 'chamber-mini': [735, 760], 'acoustic-duo': [900, 930], 'jazz-session': [1080, 1120] }, wd = d.getDay() !== 0 && d.getDay() !== 6;
    const ev = Q.get('event') ? EVJ.events.find(e => e.id === Q.get('event')) || null : wd && h % 11 === 0 ? EVJ.events[(h >>> 4) % EVJ.events.length] : null;
    const me = mk(people.length, 'human'); me.main = true; me.dept = '研究開発室'; me.until = 0; { const st = hqLow.find(x => !x.occ && mayUse(me, x.s)); if (st) sitAt(me, st, 0); } people.push(me);
    globalThis.__music = { date: key, event: ev?.id || null, title: ev?.title || null, window: ev ? WIN[ev.id] : null };
    return { STG, TIER, ev, win: ev ? WIN[ev.id] : null, me, crowd: [], on: false }; })();
  function musicStep(now) { if (!MUS) return; const m = CLOCK0 + now / 60, w = MUS.win, evOn = !!w && m >= w[0] && m < w[1], practice = !evOn && m >= 720 && m < 770, me = MUS.me, init = now === 0;
    const put = (o, st) => { if (st.occ && st.occ !== o) { const q = st.occ; q.seat = null; st.occ = null; [q.x, q.y, q.z] = G.N[st.node]; q.node = st.node; q.until = now; }
      if (init || !goTo(o, st, now)) { if (!init && o !== me) return false; sitAt(o, st, now); } o.until = 1e12; return true; };
    if ((evOn || practice) && me.post !== MUS.STG) { me.post = MUS.STG; put(me, bySpot.get(MUS.STG)[1]); me.items = [{ id: 'contrabass', t0: now - 1, t1: 1e12 }]; }
    if (!evOn && !practice && me.post) { me.post = null; me.items = []; me.until = now; }
    if (evOn && !MUS.on) { MUS.on = true; const free = people.filter(o => idle(o) && o.group).sort(() => R() - 0.5);
      for (const i of [0, 2]) { const o = free.pop(); if (o) { o.post = MUS.STG; if (put(o, bySpot.get(MUS.STG)[i])) MUS.crowd.push(o); else o.post = null; } }
      for (const sp of MUS.TIER) for (const st of bySpot.get(sp)) { if (MUS.crowd.length >= 16) break; const o = free.pop(); if (!o) break; o.post = sp; if (put(o, st)) MUS.crowd.push(o); else o.post = null; } }
    if (!evOn && MUS.on) { MUS.on = false; for (const o of MUS.crowd) { o.post = null; o.until = now; } MUS.crowd = []; }
  }
  let last = null, framed = false, simT = 0, stats = { minGap: Infinity, close: 0, samples: 0, kinds: {} };
  const scenes = SCENES(SPOTS, PATHS);
  // 撮影（&rec=1）では画面の時計で進めず、__life.adv(秒) で決まった刻みだけ進める（描画が遅い環境でも、動画の速さが実際の速さになる）
  const RSV = PUBLIC ? null : (await import('./reservations-life.js')).attach({ people, seats, goTo, sitAt, G }); globalThis.__rsv = RSV;   // 会議室の予約（私用だけ）：予約の時間内は、予約者と参加者の本人を予約の部屋の席に滞在させる
  function tick(t) { const dt = last == null ? 0 : Math.min(0.1, t - last); last = t; if (!REC) update(dt); }
  function update(dt) { simT += dt;
    grid.build(); RSV?.tick(simT); if (Math.floor(simT) !== Math.floor(simT - dt)) musicStep(simT); meetSched(simT); arrivals(simT); commute(simT); guides(simT); for (const p of people) step(p, simT, dt); talkStep(simT);
    const cam = ctx.cam, wv = cam ? (cam.right - cam.left) : 1e9, nearOn = wv <= NEAR_W, Y = new Map(); for (const p of people) Y.set(p, shownY(p));
    let cand = []; if (nearOn) { const v = new THREE.Vector3(); for (const p of people) { const y = Y.get(p); if (y == null) continue; v.set(p.x, y, p.z).project(cam); if (Math.abs(v.x) < 1.05 && Math.abs(v.y) < 1.05) cand.push([p.star ? -1 : v.lengthSq(), p]); } cand.sort((a, b) => a[0] - b[0]); cand = cand.slice(0, NEAR_MAX).map(x => x[1]); }
    const want = new Set(cand);
    for (const [p, e] of near) if (!want.has(p)) { root.remove(e.obj); if (e.bub) e.bub.sprite.removeFromParent(); near.delete(p); }
    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
    const nF = {}, vp = new THREE.Vector3();
    for (const p of people) { const y = Y.get(p); if (want.has(p) || y == null) continue; const sit = p.mode === 'sit' && !p.walking, im = FAR[p.key][sit ? 'sit' : 'stand'];
      if (cam && (vp.set(p.x, y + 0.7, p.z).project(cam), Math.abs(vp.x) > 1.08 || Math.abs(vp.y) > 1.08)) continue;   // 画面の外の人は描かない
      const i = nF[im.id] = (nF[im.id] ?? -1) + 1; if (i >= im.userData.cap) continue;
      const k = M[p.key].bs * M[p.key].k, b = p.walking && !p.tapping ? Math.abs(Math.sin(simT * 10 + p.ph)) * 0.04 : 0;   // 歩く間は上下に 4 cm 揺らす（本番の歩きの by と同じ大きさ）
      mat4.compose(v3.set(p.x, y + b, p.z), q.setFromAxisAngle(up, ryOf(p)), s3.setScalar(k)); im.setMatrixAt(i, mat4); }
    for (const k in FAR) for (const md in FAR[k]) { const im = FAR[k][md]; im.count = Math.min(im.userData.cap, (nF[im.id] ?? -1) + 1); im.instanceMatrix.needsUpdate = true; }
    for (const [p, s] of marks) { const y = Y.get(p); s.visible = y != null; if (y == null) continue; const on = p.group?.state === 'working'; if (s.userData.on !== on) { s.material.map.dispose(); s.material.map = markTex(M[p.key].acc, on); s.userData.on = on; }
      const k = Math.max(0.35, wv / 40); s.scale.set(k, k, 1); s.position.set(p.x, y + M[p.key].h * M[p.key].k * (p.mode === 'sit' ? 0.85 : 1) + 0.25 + k / 2, p.z); }
    for (const p of cand) { const e = nearObj(p), y = Y.get(p); drive(p, e, simT, dt); e.obj.position.set(p.x, y, p.z);   // 座るときも根は床の高さ（旧研究所の settle と同じ。座る高さは pose の胴の下げ by と脚の向き lf で決まる）
      const ry = ryOf(p), snap = M[p.key].ch.sty?.snap;   // 向きの変え方は本番の settle と同じ（1 秒に 10 の割合で寄せる。snap の造形は 90 度ずつ）
      e.obj.rotation.y = snap ? Math.round(ry / (Math.PI / 2)) * Math.PI / 2 : e.obj.rotation.y + (((ry - e.obj.rotation.y + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI) * Math.min(1, dt * 10);
      const show = new Set(p.items.filter(x => x.t0 <= simT && simT < x.t1).map(x => x.id)); if (p.seat?.s.hold && !['cup', 'bottle'].includes(p.seat.s.hold)) show.add(p.seat.s.hold);
      for (const id of new Set([...Object.keys(e.props), ...show])) { if (!e.props[id]) { const pm = propMesh(id); if (!pm) continue; pm.position.set(0.22, 0.62, 0.3); pm.scale.setScalar(1 / (M[p.key].bs * M[p.key].k) * 1.0); if (id === 'contrabass') { pm.position.set(0.4 / (M[p.key].bs * M[p.key].k), 0, 0.15 / (M[p.key].bs * M[p.key].k)); pm.rotation.z = -0.15; } dyn(pm); e.obj.add(pm); e.props[id] = pm; } e.props[id].visible = show.has(id); }
      if (p.say) { if (!e.bub || e.bub.text !== p.say) { if (e.bub) e.bub.sprite.removeFromParent(); e.bub = { text: p.say, sprite: bubble(p.say) }; e.bub.w = e.bub.sprite.scale.x; e.bub.h = e.bub.sprite.scale.y; dyn(e.bub.sprite); root.add(e.bub.sprite); } e.bub.sprite.position.set(p.x, y + HEIGHT * 1.25, p.z); const k = wv / 22; e.bub.sprite.scale.set(e.bub.w * k, e.bub.h * k, 1); }
      else if (e.bub) { e.bub.sprite.removeFromParent(); e.bub = null; } }
    for (const p of people) p.face = null;
    if (Math.floor(simT) !== Math.floor(simT - dt)) popStats();
    // 人どうしの間隔（同じ高さで 0.6 m 未満）を数える。席の組の相手・一緒に歩く相手も含める
    if (Math.floor(simT) !== Math.floor(simT - dt)) { stats.samples++; for (const p of people) for (const o of grid.near(p.x, p.z)) { if (o.id <= p.id || Math.abs(o.y - p.y) > 1) continue; const d = Math.hypot(o.x - p.x, o.z - p.z); stats.minGap = Math.min(stats.minGap, d); if (d < 0.6) { stats.close++; const k = (p.walking ? 'w' : 's') + (o.walking ? 'w' : 's'), kk = k === 'sw' ? 'ws' : k; stats.kinds[kk] = (stats.kinds[kk] || 0) + 1; } } }
  }
  // 撮影の場面：場面ごとに SPOTS を zone と kind で選び、主役の研究員を置き、カメラをその範囲に合わせる
  // 購買＋カフェテリア：0 時から &clock の時刻まで規則だけで 1 日を模擬し、その時刻に食堂・購買にいる人を、その段の場所に置く
  // 撮影の場面（sc.cafe）だけでなく、ふつうに開いたときも行う。以前は開いた時刻から模擬が始まり、12:10 に開いても食堂がほぼ空だった（2026-12-08 監査）
  function placeCafe() {
      const ps = people.filter(p => p.prof && !p.post && !p.gone && !p.cafe), pos = sp => [sp.seats[0].x, sp.seats[0].z];
      const from = CLOCK0 >= 360 ? 0 : CLOCK0 - 1080; if (from < 0) for (const p of ps) p.prof.lastMeal -= 1440;   // 朝 6 時より前の時刻は、前日の 6 時から模擬する（深夜勤務の人の夕食を含める）
      const day = CAFE.simulateDay(ps.map(p => p.prof), PL, FAM, pos, { from, to: CLOCK0, mood: MOOD });
      const byProf = new Map(ps.map(p => [p.prof, p])); let placed = 0;
      for (const [prof, s] of day.state) { if (!s.plan) continue; const p = byProf.get(prof), k = s.plan.steps[s.i - 1]; if (!k || k === 'takeaway') continue;
        let st = s.table ? bySpot.get(s.table.spot)[s.seat] : (PL[k] || []).flatMap(sp => bySpot.get(sp)).find(x => !x.occ || x.occ === p);
        if (!st) continue; if (st.occ && st.occ !== p) { const o = st.occ; o.seat = null; st.occ = null; [o.x, o.y, o.z] = G.N[st.node]; o.node = st.node; o.until = 0; }
        if (p.seat) p.seat.occ = null; p.seat = null; p.walking = false; p.lead = null;
        p.cafe = { kind: s.plan.kind, steps: s.plan.steps.slice(), i: s.i }; p.cafeStep = k; const tr = s.plan.kind === 'meal' && s.plan.steps.indexOf('tray') < s.i && s.plan.steps.indexOf('return') >= s.i;
        sitAt(p, st, simT, 0.15 + R() * 0.7); if (s.plan.kind === 'snack' || s.plan.kind === 'shop' && k === 'takeaway') p.items = [...p.items, { id: 'bag', t0: simT - 1, t1: simT + 1800 }]; if (tr) p.items = [...p.items.filter(x => x.id !== 'tray'), { id: 'tray', t0: simT - 1, t1: 1e12 }]; placed++; }
      return { ps, pos, placed }; }
  function stage(sc) {
    if (sc.cafe) { const { ps, pos, placed } = placeCafe();
      // 交差：購買の移動と食事の移動を、道の網の経路（折れ線）にして、同じ 5 分の中で交わる組を数える
      const poly = sg => { const r = G.route(G.near(sg.sa.seats[0].x, sg.sa.seats[0].y, sg.sa.seats[0].z), G.near(sg.sb.seats[0].x, sg.sb.seats[0].y, sg.sb.seats[0].z)); return r ? r.map(i => [G.N[i][0], G.N[i][2]]) : [sg.a, sg.b]; };
      const full = CAFE.simulateDay(ps.map(p => CAFE.profile('r' + p.id, p.key, p.dept)), PL, FAM, pos, { from: 0, to: 1440 });   // 指標は、別の写しで 0〜24 時の 1 日を模擬して数える
      const S = full.segs.filter(x => x.kind === 'shop').map(x => ({ m: x.m, l: poly(x) })), D = full.segs.filter(x => x.kind === 'meal').map(x => ({ m: x.m, l: poly(x) })); let cr = 0;
      for (const a of S) for (const b of D) if (Math.abs(a.m - b.m) < 5) { let hit = false; for (let i = 1; i < a.l.length && !hit; i++) for (let j = 1; j < b.l.length && !hit; j++) hit = full.crossOf(a.l[i - 1], a.l[i], b.l[j - 1], b.l[j]); if (hit) cr++; }
      cafeStats = { ...full.metrics, crossingsRouted: cr, placed, clock: CLOCK0, people: ps.length };
      // カメラ：場面の場所の範囲。研究員（Sonnet 1.42 m）が画面の高さの 1/8 以上に見える幅に収める。上の階は 3.2 m より上を描かない
      const spots = (sc.spots(PL) || []).flatMap(sp => sp.seats), ys = spots.map(q => q.y), y0 = Math.min(...ys);
      if (ctx.renderer) ctx.renderer.clippingPlanes = [new THREE.Plane(new THREE.Vector3(0, -1, 0), y0 + 3.2)];
      frameBox(ctx.cam, [Math.min(...spots.map(q => q.x)) - 1.5, Math.min(...spots.map(q => q.z)) - 1.5, Math.max(...spots.map(q => q.x)) + 1.5, Math.max(...spots.map(q => q.z)) + 1.5, y0 + 2.5], ctx.phone);
      const cam = ctx.cam, H = (cam.top - cam.bottom), Hmax = 1.42 * Math.cos(THREE.MathUtils.degToRad(ctx.phone ? 50 : 35.264)) * 8;
      if (H > Hmax) { const k = Hmax / H, cx = (cam.left + cam.right) / 2, cy = (cam.top + cam.bottom) / 2; Object.assign(cam, { left: cx + (cam.left - cx) * k, right: cx + (cam.right - cx) * k, top: cy + (cam.top - cy) * k, bottom: cy + (cam.bottom - cy) * k }); cam.updateProjectionMatrix(); }
      return; }
    if (sc.office) {   // 研究棟内部：範囲の中の机の人を主役にする。1 人目は最後の人の机で相談中、2 人目はコーヒーを持って机に戻る途中、間の人は会議中、最後の人は机で作業
      const [x0, z0, x1, z1] = sc.box, inB = q => q.x > x0 && q.x < x1 && q.z > z0 && q.z < z1, crew = people.filter(p => p.desk && inB(p.desk.p));
      crew.forEach((p, i) => { p.star = true; if (p.seat !== p.desk) { if (p.seat) p.seat.occ = null; sitAt(p, p.desk, simT, 0.3); } p.deskAct = i % 2 ? 'idle' : 'type'; p.until = simT + 120; });   // 机の人：打つ人と画面を見る人を交互に
      // 撮影は 6 秒なので、場面の始まりを「やりとりの途中」にする（座標はすべて SPOTS の席と PATHS の点から取る）
      const dist = (u, v) => Math.hypot(u.x - v.x, u.z - v.z), standNear = m => seats.filter(st => !st.occ && st.s.kind === 'stand' && near3(st.p, m.desk.p, 6)).sort((u, v) => dist(u.p, m.desk.p) - dist(v.p, m.desk.p))[0];
      // 相談される人（stay）は、空いた立ち位置が机に最も近い人。相談に行く人（a）は、stay の机に最も近い机の人
      const stay = crew.filter(standNear).sort((u, v) => dist(standNear(u).p, u.desk.p) - dist(standNear(v).p, v.desk.p))[0] || crew[crew.length - 1];
      const a = crew.filter(o => o !== stay).sort((u, v) => dist(u.desk.p, stay.desk.p) - dist(v.desk.p, stay.desk.p))[0], [b, ...rest] = crew.filter(o => o !== stay && o !== a);
      if (a) {   // 1 人目：隣の机の人の横の立ち位置に立って相談している
        const mate = stay, spot = mate && standNear(mate);
        if (spot) { a.seat.occ = null; a.seat = null; a.consult = mate; sitAt(a, spot, simT, 0); a.until = simT + 60; } }
      if (b) {   // 2 人目：コーヒーメーカーから机に戻る途中で、カップを持っている
        const cf = seats.filter(st => /coffee/.test(st.s.source || st.s.id) && Math.abs(st.p.y - b.desk.p.y) < 0.8).sort((u, v) => dist(u.p, b.desk.p) - dist(v.p, b.desk.p))[0], r = cf && G.route(cf.node, b.desk.node);
        if (r && r.length > 1) { let k = r.length - 1, L = 0; while (k > 0 && L < 7) { L += Math.hypot(G.N[r[k]][0] - G.N[r[k - 1]][0], G.N[r[k]][2] - G.N[r[k - 1]][2]); k--; }
          b.seat = null; [b.x, b.y, b.z] = G.N[r[k]]; b.node = r[k]; b.target = b.desk; b.desk.occ = b; b.path = r.slice(k); b.pi = 0; b.walking = true; b.mode = 'stand'; b.cx = b.x; b.cz = b.z; b.lane = 0;
          b.items = [...b.items.filter(x => x.id !== 'cup'), { id: 'cup', t0: simT - 40, t1: simT + 900 }]; } }
      // 残り：会議の机に座って会議をしている。机の人が 2 人に満たなければ、近くにいる机の無い研究員を加える
      const tb = SPOTS.filter(s => s.kind === 'table' && s.zone === 'research' && !s.game && inB(s.seats[0])).sort((u, v) => v.seats.length - u.seats.length)[0];
      if (tb) { const ts = bySpot.get(tb), mem = rest.slice(0, ts.length); for (const o of people.filter(o => !o.desk && !o.star && !o.lead && o.key !== 'hr' && !crew.some(c => c.key === o.key) && !mem.some(c => c.key === o.key)).sort((u, v) => dist(u, ts[0].p) - dist(v, ts[0].p))) { if (mem.length >= Math.min(3, ts.length)) break; mem.push(o); }
        mem.forEach((o, i) => { const st = ts[i]; if (st.occ && st.occ !== o) { const q = st.occ; q.seat = null; st.occ = null; leave(q, simT); } if (o.seat) o.seat.occ = null; o.seat = null; o.walking = false; o.lead = null; o.star = true; o.meet = tb; sitAt(o, st, simT, 0.2); o.until = simT + 240; }); }
      // 切断面：主役の席より手前（カメラ側）2.2 m と、床から 3.2 m より上を描かない（壁と上の階で主役が隠れないように）。撮影は &opt=0 で行う（optimize.js が隠れた室内の三角形を除くため）
      if (ctx.renderer) { const az = THREE.MathUtils.degToRad(ctx.phone ? 35 : 45), dh = new THREE.Vector3(Math.sin(az), 0, Math.cos(az)), pts = people.filter(p => p.star).map(p => new THREE.Vector3(p.x, p.y, p.z));
        const front = Math.max(...pts.map(v => v.dot(dh))) + 2.2, floor = Math.min(...pts.map(v => v.y));
        ctx.renderer.clippingPlanes = [new THREE.Plane(dh.clone().negate(), front), new THREE.Plane(new THREE.Vector3(0, -1, 0), floor + 3.2)]; }
      const sp = people.filter(p => p.star).map(p => p.walking ? [G.N[p.path[p.path.length - 1]], [p.x, p.y, p.z]] : [[p.x, p.y, p.z]]).flat(), m = 3;   // 主役のいる範囲だけを映す
      nextMeet = simT + 600; frameBox(ctx.cam, sp.length ? [Math.min(...sp.map(q => q[0])) - m, Math.min(...sp.map(q => q[2])) - m, Math.max(...sp.map(q => q[0])) + 0.5, Math.max(...sp.map(q => q[2])) + 0.5, Math.max(...sp.map(q => q[1])) + 2.5] : sc.box, ctx.phone); return; }   // 手前（+x・+z、カメラ側）は切断面なので余白を小さくする
    if (sc.alts) {   // 歩く場面：カメラの向きへ光線を飛ばし、道の点が建物に隠れる割合が最も小さい候補を選ぶ
      const ph = THREE.MathUtils.degToRad(ctx.phone ? 50 : 35.264), az = THREE.MathUtils.degToRad(ctx.phone ? 35 : 45), dir = new THREE.Vector3(Math.cos(ph) * Math.sin(az), Math.sin(ph), Math.cos(ph) * Math.cos(az));
      const rc = new THREE.Raycaster(), objs = scene.children.filter(o => o !== root), o = new THREE.Vector3();
      const hidden = a => a.pts.filter(q => { rc.set(o.set(q[0], q[1] + 1.0, q[2]), dir); rc.far = 300; return rc.intersectObjects(objs, true).some(h => h.object.visible && !(h.object.material?.transparent && h.object.material.opacity < 0.6)); }).length / a.pts.length;
      const t0 = performance.now(), best = sc.alts.slice(0, 10).map(a => [hidden({ pts: a.pts.filter((_, i) => i % 2 === 0) }), a]).sort((x, y) => x[0] - y[0])[0][1]; sc = { ...sc, cast: best.cast, box: best.box }; console.log('life: 道の候補の選択', Math.round(performance.now() - t0), 'ms'); }
    const cast = people.slice(0, sc.cast.length);
    sc.cast.forEach((c, i) => { const p = cast[i]; p.key = c.key; p.star = true; if (p.seat) { p.seat.occ = null; p.seat = null; } p.lead = null;
      if (c.seat) { const st = seats.find(x => x.s === c.seat.s && x.i === c.seat.i); if (st.occ && st.occ !== p) { const o = st.occ; o.seat = null; leave(o, simT); } sitAt(p, st, simT, 0.2); p.items = c.items || p.items; p.until = simT + 1e6; }
      else if (c.walk) { [p.x, p.y, p.z] = G.N[c.walk[0]]; const st = seats.find(x => x.node === c.walk[c.walk.length - 1]) || seats[0]; p.target = st; p.path = c.walk; p.pi = 0; p.walking = true; p.cx = p.x; p.cz = p.z; p.lane = 0; p.seat = null; p.mode = 'stand'; p.until = 0; }
      if (c.to) { const st = bySpot.get(c.to).find(x => !x.occ) || bySpot.get(c.to)[0], from = G.N.map((q, n) => [Math.abs(Math.hypot(q[0] - st.p.x, q[2] - st.p.z) - c.from) + Math.abs(q[1] - st.p.y) * 5, n]).sort((u, v) => u[0] - v[0]).slice(0, 8).map(x => x[1]).find(n => G.route(n, st.node));
        if (from != null) { if (st.occ && st.occ !== p) { const o = st.occ; o.seat = null; st.occ = null; leave(o, simT); } [p.x, p.y, p.z] = G.N[from]; p.node = from; p.target = st; st.occ = p; p.path = G.route(from, st.node); p.pi = 0; p.walking = true; p.cx = p.x; p.cz = p.z; p.lane = 0; p.mode = 'stand'; p.until = 0; } }
      p.visitor = !!c.visitor;
      if (c.follow != null) { p.lead = cast[c.follow]; p.mode = 'stand'; } });
    for (const p of people) if (!p.star && sc.box && p.x > sc.box[0] && p.x < sc.box[2] && p.z > sc.box[1] && p.z < sc.box[3] && Math.random() < 0.0) { }
    frameBox(ctx.cam, sc.box, ctx.phone);
  }
  // ---------- 検査 ----------
  async function check() { const { runChecks } = await import('./life-check.js'); return runChecks(scene, SPOTS, PATHS, G, { people, stats, root }); }
  globalThis.__life = { PH2, HQ2, clock0: CLOCK0, adv(sec, n = 1) { for (let i = 0; i < n; i++) update(sec / n); }, get simT() { return simT; }, people, seats, G, check, near, far: FAR, groups, shownY, cam: ctx.cam, get cafe() { return cafeStats; }, PL, PH, stats1, stats, scenes, M: Object.fromEntries(Object.entries(M).map(([k, m]) => [k, { h: +(m.h * m.k).toFixed(2), bs: m.bs, nodes: m.n }])) };
  if (scenes[Q.get('life')]) stage(scenes[Q.get('life')]);
  else if (!REC) cafeStats = { placed: placeCafe().placed, clock: CLOCK0 };
  musicStep(0);   // 催しの時刻に開いたとき：演奏者と客席の人を置く   // ふつうに開いたとき：今の時刻の食堂・購買・カフェの利用者を置く（撮影の場面は stage が置く）
  return { tick, check, freeCam: !!scenes[Q.get('life')] };
}

// カメラを箱に合わせる（concepts.html の frame と同じ固定のアイソメの角度。PC は仰角 35.264°・方位 45°、スマホは 50°・35°）
function frameBox(cam, [x0, z0, x1, z1, ym], phone) {
  if (!cam) return; const p = THREE.MathUtils.degToRad(phone ? 50 : 35.264), a = THREE.MathUtils.degToRad(phone ? 35 : 45), dir = new THREE.Vector3(Math.cos(p) * Math.sin(a), Math.sin(p), Math.cos(p) * Math.cos(a));
  const box = new THREE.Box3(new THREE.Vector3(x0, 0, z0), new THREE.Vector3(x1, ym ?? 20, z1)), c = box.getCenter(new THREE.Vector3());
  cam.position.copy(c).addScaledVector(dir, 1200); cam.lookAt(c); cam.updateMatrixWorld();
  let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
  for (let i = 0; i < 8; i++) { const v = new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(cam.matrixWorldInverse); a0 = Math.min(a0, v.x); a1 = Math.max(a1, v.x); b0 = Math.min(b0, v.y); b1 = Math.max(b1, v.y); }
  let w = (a1 - a0) * 1.04, h = (b1 - b0) * 1.04; const asp = innerWidth / innerHeight; if (w / h > asp) h = w / asp; else w = h * asp;
  const cx = (a0 + a1) / 2, cy = (b0 + b1) / 2; Object.assign(cam, { left: cx - w / 2, right: cx + w / 2, top: cy + h / 2, bottom: cy - h / 2 }); cam.updateProjectionMatrix();
}

// 8 場面の決め方（SPOTS の zone・kind と PATHS の辺の種類から選ぶ。座標は決めない）
function SCENES(SPOTS, PATHS) {
  const N = PATHS.nodes, pick = f => SPOTS.filter(f), box = (pts, m = 5) => { const xs = pts.map(p => p[0]), zs = pts.map(p => p[2]), ys = pts.map(p => p[1]); return [Math.min(...xs) - m, Math.min(...zs) - m, Math.max(...xs) + m, Math.max(...zs) + m, Math.max(...ys) + 3]; };
  const out = {}, seatsOf = s => s.seats.map((p, i) => ({ s, i, p })), pt = q => [q.p.x, q.p.y, q.p.z];
  const keyset = ['codex', 'sonnet', 'antigravity', 'grok', 'copilot', 'claude', 'haiku', 'human'];   // 隣どうしが違う造形になる順（claude・sonnet・haiku は同じ橙の形）
  const castSeats = (ss, n) => ss.slice(0, n).map((q, i) => ({ key: keyset[i % keyset.length], seat: q }));
  const shop = pick(s => s.kind === 'shop' && s.zone === 'canal').slice(0, 3).flatMap(seatsOf); if (shop.length) out.shopping = { cast: castSeats(shop, 3), box: box(shop.map(pt), 3) };
  const bench = pick(s => s.kind === 'bench' && s.talk && s.seats.length >= 2 && s.gaze && SITE.inside(SITE.WATER, s.gaze[0], s.gaze[2])).sort((u, v) => (v.zone === 'lake') - (u.zone === 'lake')).concat(pick(s => s.kind === 'bench' && (s.zone === 'lake' || s.zone === 'canal') && s.talk)).slice(0, 1).flatMap(seatsOf);   // 視線の先（gaze）が水面にあるベンチ。無ければ水辺の区域のベンチ
  if (bench.length) out['waterside-bench'] = { cast: castSeats(bench, 2), box: box(bench.map(pt), 3) };
  const ev = pick(s => s.kind === 'event' && s.zone === 'plaza').slice(0, 3).flatMap(seatsOf); if (ev.length) out['plaza-event'] = { cast: castSeats(ev, 6), box: box(ev.map(pt), 3) };
  const works = pick(s => s.kind === 'work' && s.zone === 'research'); if (works.length) { const w0 = works.map(w => w.seats[0]).sort((u, v) => works.filter(w => Math.abs(w.seats[0].y - v.y) < 0.8 && Math.hypot(w.seats[0].x - v.x, w.seats[0].z - v.z) < 14).length - works.filter(w => Math.abs(w.seats[0].y - u.y) < 0.8 && Math.hypot(w.seats[0].x - u.x, w.seats[0].z - u.z) < 14).length)[0], room = works.filter(s => Math.abs(s.seats[0].y - w0.y) < 0.8 && Math.hypot(s.seats[0].x - w0.x, s.seats[0].z - w0.z) < 14);
    const extra = pick(s => (s.kind === 'table' && s.zone === 'research' || /coffee/.test(s.source || '')) && Math.abs(s.seats[0].y - w0.y) < 0.8 && Math.hypot(s.seats[0].x - w0.x, s.seats[0].z - w0.z) < 16);
    out['research-work'] = { office: true, cast: [], box: box([...room, ...extra].flatMap(s => s.seats).map(q => [q.x, q.y, q.z]), 2.5) }; }
  const grove = pick(s => SITE.inside(SITE.GROVE, s.seats[0].x, s.seats[0].z)).slice(0, 2).flatMap(seatsOf); if (grove.length) out['grove-rest'] = { cast: castSeats(grove, 3), box: box(grove.map(pt), 3) };
  // 正面玄関から受付へ：来訪者（visitor）の受付の席へ、新人（human）が 15 m ほど手前から歩いて来る。受付の中には持ち場の人事がいる
  const vis = pick(s => s.kind === 'reception' && s.access?.scope === 'visitor')[0], desk = pick(s => s.kind === 'reception' && s.access?.dept === 'hr')[0];
  if (vis) out['entrance-newcomer'] = { cast: [{ key: 'human', to: vis, from: 6, visitor: true }], box: box([...vis.seats, ...(desk ? desk.seats : [])].map(q => [q.x, q.y, q.z]), 9) };
  // 歩く場面：辺の種類（skywalk）と区域（housing）で道を選ぶ
  const walkOn = (test, len = 6, all = null) => { for (let i = 0; i < PATHS.edges.length; i++) { const e = PATHS.edges[i]; if (!test(e)) continue; const seq = [e[0], e[1]]; const used = new Set(seq);
      while (seq.length < len) { const last = seq[seq.length - 1], nx = PATHS.edges.find(f => test(f) && (f[0] === last || f[1] === last) && !used.has(f[0] === last ? f[1] : f[0])); if (!nx) break; const v = nx[0] === last ? nx[1] : nx[0]; seq.push(v); used.add(v); }
      if (seq.length >= 4) { if (!all) return seq; if (!all.some(q => q[0] === seq[0])) all.push(seq); if (all.length >= 24) return all; } } return all; };
  const head = (seq, L = 18) => { const o = [N[seq[0]]]; let d = 0; for (let i = 1; i < seq.length && d < L; i++) { const a = N[seq[i - 1]], b = N[seq[i]], l = Math.hypot(b[0] - a[0], b[2] - a[2]); if (d + l > L) { const u = (L - d) / l; o.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]); } else o.push(b); d += l; } return o; };
  const alts = (seqs, mk, L, m) => seqs.length ? { ...mk(seqs[0]), box: box(head(seqs[0], L), m), alts: seqs.map(q => ({ ...mk(q), box: box(head(q, L), m), pts: head(q, L) })) } : null;   // 候補の道を全部持ち、stage で建物に隠れない道を選ぶ
  const sky = alts(walkOn(e => e[2] === 'skywalk', 10, []), q => ({ cast: [{ key: 'sonnet', walk: q }, { key: 'haiku', walk: q, follow: 0 }] }), 18, 3); if (sky) out.skywalk = sky;
  const hz = SITE.ZONES?.housing; const inH = i => SPOTS.some(s => s.zone === 'housing' && Math.hypot(s.seats[0].x - N[i][0], s.seats[0].z - N[i][2]) < 25);
  const hw = alts(walkOn(e => e[2] !== 'skywalk' && inH(e[0]) && inH(e[1]), 10, []), q => ({ cast: [{ key: 'claude', walk: q }, { key: 'antigravity', walk: q.slice().reverse() }] }), 18, 3); if (hw) out['housing-walk'] = hw;
  // 受付（kind reception）がまだ無いあいだは、正面玄関の範囲（site.js の ENTRANCE.box）の中の道を、新人が受付の方へ歩く場面にする
  if (!out['entrance-newcomer'] && SITE.ENTRANCE) { const [x0, z0, x1, z1] = SITE.ENTRANCE.box, inE = i => N[i][0] > x0 && N[i][0] < x1 && N[i][2] > z0 && N[i][2] < z1;
    const ew = alts(walkOn(e => inE(e[0]) && inE(e[1]), 8, []), q => ({ cast: [{ key: 'human', walk: q }, { key: 'hr', walk: q, follow: 0 }] }), 20, 4); if (ew) out['entrance-newcomer'] = ew; }
  // 購買＋カフェテリア：昼は食堂（料理の列・大人数の机・2 人席）、深夜は購買と軽食スペース（24 時間の冷蔵ケースと有人のレジ台・イートイン）を映す
  out['cafe-noon'] = { cafe: true, spots: P => [...P.tray, ...P.table_group, ...P.table_pair] };
  out['cafe-night'] = { cafe: true, spots: P => [...P.unmanned, ...P.snack, ...P.shelf] };
  return out;
}
