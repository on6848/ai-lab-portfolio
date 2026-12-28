// lab/core/ghflow.js：GitHub の仕事の流れ（2026-12-28）。Issue＝依頼票、PR＝書類。
//   置いてある書類（今の状態）：受付＝未完了の Issue（1 枚が 10 件）、品質保証室の検査台＝未完了の PR（1 枚が 1 件。担当の色。赤い札＝競合・CI の失敗。3 日動かないと淡い色）、
//     研究統括室の丸机＝自分の判断を待つもの（1 枚が 1 件。承認トレイは手前の壁に隠れて見えない）、リポジトリの温室の木の実＝直近 7 日のマージ（1 個が 1 件、1 本に 8 個まで）。
//   動く書類（出来事）：画面を開いた後に見つけた出来事だけを、列にして 1 件ずつ動かす。担当が待機中なら本人が歩いて運び、作業中・不在なら書類だけが飛ぶ（稼働の表示を優先する）。
//   公開版（PUB）には、題名・リポジトリ名・番号を除いた値だけが届く。GitHub の出来事から、担当の稼働は変えない。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { nextFrame, lab } from './state.js';
import { AGB, PLACE_ROOM, RM, PUB, DEMO, SHEET } from './config.js';
import { S } from './scene.js';
import { EQP, EAST, FR } from './building.js';
import { team } from './characters.js';
import { deliver } from './movement.js';

// gh-calc:begin（DOM と three.js を使わない。node lab/core/ghflow.test.mjs が取り出して検査する）
const STALE = 3 * 86400;
// 前に見た id に無い出来事だけを返す。最初の応答（seen が null）と、30 分より前の出来事では動かさない
const freshEv = (seen, evs, now) => ({ seen: new Set(evs.map(e => e.id)), ev: seen ? evs.filter(e => !seen.has(e.id) && now - e.t < 1800).sort((a, b) => a.t - b.t) : [] });
// 出来事 → 書類の動き [出発, 到着, 見た目]。場所：out＝玄関の外、lob＝受付、who＝担当の部屋、qa＝検査台、tray＝研究統括室の丸机、tree＝温室の木、to＝次の担当
const legs = e => ({
  issue_open: [['out', 'lob'], ...(e.who ? [['lob', 'who']] : [])], issue_reopen: [['out', 'lob']], issue_wait: [['lob', 'tray']], issue_done: [['lob', 'lob', 'stamp']],
  pr_open: [...(e.issue && e.who ? [['lob', 'who']] : []), [e.who ? 'who' : 'out', 'qa']], pr_reopen: [['out', 'qa']], pr_ready: [['qa', 'tray']], pr_update: [[e.who ? 'who' : 'out', 'qa']],
  pr_conflict: [['qa', e.who ? 'who' : 'tray', 'bad']], pr_ci_fail: [['qa', e.who ? 'who' : 'tray', 'bad']], pr_handoff: [['who', 'to']], pr_merged: [['qa', 'tree', 'stamp']], pr_drop: [['qa', 'out', 'fade']] })[e.kind] || [];
// 今の状態 → 置く書類。qa＝未完了の PR、tray＝承認待ちの PR と判断待ちの Issue
const sheets = d => { const f = r => ({ key: r.key ?? `${r.repo}#${r.num}`, ask: !r.pr, who: r.sure || r.who ? r.who : null, bad: r.why.some(w => w === '競合' || w === 'CI の失敗'), old: d.now - r.since > STALE });
  return { qa: d.stuck.filter(r => r.pr && !r.why.includes('承認待ち')).map(f), tray: d.stuck.filter(r => !r.pr || r.why.includes('承認待ち')).map(f), lob: Math.ceil((d.open_issues || 0) / 10) }; };
// gh-calc:end
export { freshEv, legs, sheets };

if (!DEMO && !SHEET && RM.qa && FR['lead.mtable']) {
  const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches, N = 40, m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), eu = new THREE.Euler(), v3 = new THREE.Vector3(), sc = new THREE.Vector3(), col = new THREE.Color(), WHITE = new THREE.Color(0xffffff);
  const st = { d: null, seen: null, q: [], fly: [], last: -9, sh: { qa: [], tray: [], lob: 0 }, more: 0 }, T = FR['lead.mtable'], Q = FR['qa.inspect'], L = FR['lob.counter'], fl = r => RM[r]?.floor_h ?? 0;
  const inst = (geo, mat, n) => { const m = new THREE.InstancedMesh(geo, mat, n); m.userData.dyn = 1; m.frustumCulled = false; m.count = 0; S.add(m); return m; }, lam = o => new THREE.MeshLambertMaterial({ flatShading: true, ...o });
  // 置いてある書類：紙 1 枚＝1 個。赤い札は別の 1 回の描画
  const sheet = inst(new THREE.BoxGeometry(0.42, 0.035, 0.3), lam({}), N * 3), tag = inst(new THREE.BoxGeometry(0.1, 0.05, 0.12), new THREE.MeshBasicMaterial({ color: 0xe5484d }), N), fruit = inst(new THREE.IcosahedronGeometry(0.09, 1), lam({}), 144);
  // 飛ぶ書類：紙・担当の色の帯。判：赤い輪
  const doc = inst(mergeGeometries([new THREE.BoxGeometry(0.62, 0.03, 0.46), new THREE.BoxGeometry(0.44, 0.04, 0.04).translate(0, 0, -0.08), new THREE.BoxGeometry(0.44, 0.04, 0.04).translate(0, 0, 0.04)]), lam({}), 6), band = inst(new THREE.BoxGeometry(0.64, 0.05, 0.1).translate(0, 0, 0.18), new THREE.MeshBasicMaterial(), 6), ring = inst(new THREE.TorusGeometry(0.16, 0.035, 6, 18).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xc0392b }), 6);
  const thread = inst(new THREE.BoxGeometry(0.035, 0.035, 1), new THREE.MeshBasicMaterial({ color: 0xe5484d }), 40);   // 赤い糸：同じ Issue を閉じる PR、または同じファイルを変える PR の組
  const whoCol = w => AGB[w]?.color ?? (w === 'dot' ? '#5ea8ef' : '#9aa5b1'), chr = w => team[w], put = (m, i, x, y, z, ry = 0, k = 1, rx = 0) => { q4.setFromEuler(eu.set(rx, ry, 0)); m4.compose(v3.set(x, y, z), q4, sc.set(k, k, k)); m.setMatrixAt(i, m4); };
  const roomOf = w => w === 'codereview' ? RM.qa : RM[PLACE_ROOM[AGB[w]?.place]], tree = repo => EAST.pots.find(p => p.row?.name === repo);
  const at = (p, e) => { if (p === 'out') { const r = RM.plaza ?? RM.lob; return [r.x + r.w / 2, 0.8, r.z + r.d / 2]; } if (p === 'lob') return [L.x + 0.7, 1.05, L.z + 0.15]; if (p === 'qa') return [Q.x - 0.2, 0.75, Q.z]; if (p === 'tray') return [T.x, fl('lead') + 0.8, T.z];
    if (p === 'tree') { const t = tree(e.repo), r = RM.erepo; return t ? [t.fol.position.x, t.fol.position.y + 0.3, t.fol.position.z] : [r.x + r.w / 2, (r.floor_h ?? 0) + 0.6, r.z + r.d / 2]; }
    const w = p === 'to' ? e.to : p === 'who' && e.kind === 'pr_handoff' ? e.frm : e.who, c = chr(w); if (c?.root?.visible) return [c.root.position.x, c.root.position.y + 1.2, c.root.position.z]; const r = roomOf(w) ?? RM.lead; return [r.x + r.w / 2, (r.floor_h ?? 0) + 1, r.z + r.d / 2]; };
  const lay = () => { let n = 0, t = 0; const pos = {}; const col1 = (list, x0, y0, z0, ry, per, dx) => list.forEach((s, i) => { if (n >= N * 3) return; const c = Math.floor(i / per), y = y0 + (i % per) * 0.045, j = ((i * 7) % 5 - 2) * 0.03, x = x0 + (ry ? 0 : c * dx), z = z0 + (ry ? c * dx : 0);
      put(sheet, n, x, y, z, ry + j); if (s.key) pos[s.key] = [x - 0.15, y + 0.03, z + 0.17]; col.set(s.who ? whoCol(s.who) : s.ask ? '#f2c230' : '#ffffff'); if (s.who) col.lerp(WHITE, s.old ? 0.75 : 0.25); else if (s.old) col.lerp(WHITE, 0.45); sheet.setColorAt(n++, col); if (s.bad && t < N) put(tag, t++, x + (ry ? 0.16 : 0.2), y + 0.012, z + 0.14, ry); });
    col1(st.sh.qa.slice(0, N), Q.x - 0.72, 0.55, Q.z + 0.12, 0, 10, 0.48); col1(st.sh.tray.slice(0, N), T.x - 0.1, fl('lead') + 0.57, T.z - 0.02, 0, 20, 0.46); col1(Array.from({ length: Math.min(N, st.sh.lob) }, () => ({ who: null })), L.x + 0.95, 0.97, L.z + 0.15, 0, 20, 0.45);
    let s1 = 0; const seg = (a, b) => { if (s1 >= 40) return; const d = v3.fromArray(b).sub(sc.fromArray(a)), l = d.length(); q4.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.clone().normalize()); m4.compose(new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q4, sc.set(1, 1, l)); thread.setMatrixAt(s1++, m4); }; for (const d of st.d?.dups || []) { const a = pos[d.a], b = pos[d.b]; if (a && b) { const c = [(a[0] + b[0]) / 2, Math.max(a[1], b[1]) + 0.3, (a[2] + b[2]) / 2 + 0.12]; seg(a, c); seg(c, b); } }
    thread.count = s1; thread.instanceMatrix.needsUpdate = true;
    sheet.count = n; tag.count = t; sheet.instanceMatrix.needsUpdate = tag.instanceMatrix.needsUpdate = true; if (sheet.instanceColor) sheet.instanceColor.needsUpdate = true;
    let k = 0; for (const p of EAST.pots) { const c = Math.min(8, st.d?.merged?.[p.row?.name] || 0), f = p.fol; if (!f?.visible) continue; const r = f.scale.x; for (let i = 0; i < c && k < 144; i++) { const a = i * 2.4, h = 0.75 - i * 0.16; put(fruit, k, f.position.x + Math.cos(a) * r * 1.02, f.position.y + h * r, f.position.z + Math.sin(a) * r * 1.02); fruit.setColorAt(k++, col.set(0xe2603f)); } }
    fruit.count = k; if (k) { fruit.instanceMatrix.needsUpdate = true; fruit.instanceColor.needsUpdate = true; } };
  const free = c => c && c.root?.visible && !c.real && !c.role?.off && c.kind !== 'job' && !c.meet && !c.stage;   // 歩いて運べる担当：画面にいて、作業中・別の用事・打合せでない
  function start(e, [a, b, look]) { const c = a === 'who' ? chr(e.kind === 'pr_handoff' ? e.frm : e.who) : null, to = b === 'to' ? chr(e.to) : null;
    if (!CALM && look !== 'bad' && free(c) && !lab.paused && (b === 'qa' || to && free(to))) { deliver(c, { x: Q.x - 0.2, z: Q.z + 0.95, rot: Math.PI }, to); return; }
    const p = at(a, e), q = at(b, e), d = Math.hypot(q[0] - p[0], q[2] - p[2]); st.fly.push({ p, q, t0: performance.now() / 1000, dur: CALM ? 0 : Math.max(1.4, d / 7), h: Math.min(3.4, 1 + d * 0.12), look, c: look === 'bad' ? '#e5484d' : whoCol(e.who) }); }
  const push = evs => { for (const e of evs) { const l = legs(e); if (st.q.length + l.length > 16) { st.more++; continue; } l.forEach(x => st.q.push([e, x])); } };
  function take(d) { if (!d?.at || !Array.isArray(d.events)) return; st.d = d; st.sh = sheets(d); const r = freshEv(st.seen, d.events, d.now); st.seen = r.seen; push(r.ev); lay(); }
  async function poll() { if (!document.hidden) try { const r = await fetch((window.LAB_API_BASE || '') + (PUB ? '/api/github-public' : '/api/github'), { cache: 'no-store' }); if (r.ok) take(await r.json()); } catch (_) { } setTimeout(poll, 30000); }   // 取得できない間は、前の書類を残す
  poll();
  (function loop() { nextFrame(loop); const t = performance.now() / 1000;
    if (st.q.length && st.fly.length < 6 && t - st.last > 1.6 && !lab.paused) { st.last = t; start(...st.q.shift()); }
    if (!st.fly.length && !doc.count && !ring.count) return;
    st.fly = st.fly.filter(f => t - f.t0 < f.dur + (CALM ? 4 : 1.4)); let n = 0, k = 0;
    for (const f of st.fly) { const u = f.dur ? Math.min(1, (t - f.t0) / f.dur) : 1, e = u * u * (3 - 2 * u), over = t - f.t0 - f.dur, x = f.p[0] + (f.q[0] - f.p[0]) * e, z = f.p[2] + (f.q[2] - f.p[2]) * e, y = f.p[1] + (f.q[1] - f.p[1]) * e + Math.sin(Math.PI * u) * f.h, k1 = f.look === 'fade' ? 1 - u * 0.9 : over > 1 && !CALM ? Math.max(0.01, 1 - (over - 1) / 0.4) : 1, ry = Math.atan2(f.q[0] - f.p[0], f.q[2] - f.p[2]), rx = -Math.cos(Math.PI * u) * 0.25 * (u < 1 ? 1 : 0);
      put(doc, n, x, y, z, ry, k1, rx); doc.setColorAt(n, col.set(f.look === 'bad' ? '#f6c4c1' : '#ffffff')); put(band, n, x, y, z, ry, k1, rx); band.setColorAt(n++, col.set(f.c));
      if (f.look === 'stamp') { const s = CALM ? 1 : Math.min(1, (t - f.t0) / 0.35); put(ring, k++, x, y + 0.04 + (1 - s) * 0.6, z, ry, k1, rx); } }
    doc.count = band.count = n; ring.count = k; for (const m of [doc, band, ring]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; } })();
  const box = (id, name, zone, x, y, z, w, h, d, note) => EQP.push({ id, name, zone, box: new THREE.Box3(new THREE.Vector3(x - w, y, z - d), new THREE.Vector3(x + w, y + h, z + d)), note });
  const tail = () => (st.d ? `GitHub から ${new Date(st.d.at * 1000).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })} に取得した。` : 'GitHub の状況をまだ取得していない。') + (st.d && !st.d.ok ? '最新の取得には失敗している。' : '');
  box('gh-qa', '未完了の PR の書類', 'qa', Q.x - 0.3, 0.5, Q.z + 0.12, 0.7, 0.55, 0.25, () => { const l = st.sh.qa; return `1 枚が 1 件の PR で、いま ${l.length} 件。赤い札の ${l.filter(s => s.bad).length} 件は競合か CI の失敗、淡い色の ${l.filter(s => s.old).length} 件は 3 日を超えて動いていない。色は担当を表す。本文に担当の印が無い PR は、コミットの署名からの推定である。` + tail(); });
  box('gh-tray', '判断を待つ書類', 'lead', T.x, fl('lead') + 0.55, T.z, 0.3, 0.7, 0.5, () => `1 枚が 1 件で、いま ${st.sh.tray.length} 件（下書きでない PR と、「判断待ち」のラベルが付いた Issue）。` + tail());
  box('gh-lob', '依頼票の束', 'lob', L.x + 0.95, 0.95, L.z + 0.15, 0.28, 0.9, 0.22, () => `未完了の Issue は ${st.d?.open_issues ?? 0} 件。1 枚が 10 件を表す。` + tail());
  globalThis.__gh = { thread, st, take, push, start, at };   // 検査用
}
