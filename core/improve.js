// lab/core/improve.js：改善提案の札（2026-12-28）。研究統括室の奥の壁の上に立てた看板に、最大 3 枚（壁の面は、大型モニターと機構盤で埋まっている）。
//   白に「？」＝判断待ち、黄に砂時計＝採用して実施前か測定中、緑に上向き矢印＝効果あり、灰に横線＝効果なし・比較できない。4 件目からは、最後の札の後ろに重ねた紙で示す。
//   公開版（PUB）には、提案の状態だけが届く（題名は届かない）。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PUB, DEMO, SHEET, RM } from './config.js';
import { S } from './scene.js';
import { EQP } from './building.js';

// im-calc:begin（node lab/core/improve.test.mjs が取り出して検査する）
const face = p => p.status === '判断待ち' ? 'ask' : p.status === '採用・未実施' || p.effect?.verdict === '測定中' ? 'try' : p.status === '実施済み' ? (p.effect?.verdict === '効果あり' ? 'up' : 'flat') : null;
// 判断待ち → 実施中 → 結果の出たものの順に 3 枚。残りは枚数だけ
const cards = ps => { const o = ['ask', 'try', 'up', 'flat'], l = (ps || []).map(p => ({ k: face(p), title: p.title })).filter(c => c.k).sort((a, b) => o.indexOf(a.k) - o.indexOf(b.k)); return { show: l.slice(0, 3), more: Math.max(0, l.length - 3) }; };
// im-calc:end
export { face, cards };

if (!DEMO && !SHEET && RM.lead) {
  const r = RM.lead, X = r.x + 5.9, Y = (r.floor_h ?? 0) + (r.ceil_h ?? 3) + 0.85, Z = r.z + 0.12, c = document.createElement('canvas'), g = c.getContext('2d'), st = { d: null }; c.width = 768; c.height = 256;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 1.1), new THREE.MeshBasicMaterial({ map: tex, transparent: true })); m.position.set(X, Y, Z); m.userData.dyn = 1; S.add(m);
  const post = new THREE.Mesh(mergeGeometries([new THREE.BoxGeometry(3.4, 0.08, 0.1).translate(0, -0.56, -0.08), ...[-1.4, 1.4].map(x => new THREE.BoxGeometry(0.08, 1.2, 0.08).translate(x, -0.5, -0.1))]), new THREE.MeshLambertMaterial({ color: 0x6b7683 })); m.add(post); m.visible = false;
  const BG = { ask: '#ffffff', try: '#f7d774', up: '#8fd1b4', flat: '#c9ced4' };
  function draw(ps) { const { show, more } = cards(ps); st.d = { show, more }; g.clearRect(0, 0, 768, 256); g.lineWidth = 18; g.lineCap = g.lineJoin = 'round';
    show.forEach(({ k }, i) => { const x = 18 + i * 250, L = pts => { g.beginPath(); pts.forEach(([a, b], n) => g[n ? 'lineTo' : 'moveTo'](x + a, b)); g.stroke(); };
      if (i === show.length - 1) for (let n = Math.min(more, 3); n > 0; n--) { g.fillStyle = n % 2 ? '#dfe4ea' : '#cfd6de'; g.fillRect(x + n * 9, 24 - n * 7, 200, 210); }
      g.fillStyle = BG[k]; g.fillRect(x, 24, 200, 210); g.fillStyle = '#d97757'; g.beginPath(); g.arc(x + 100, 34, 12, 0, 7); g.fill(); g.strokeStyle = '#2b3440';
      if (k === 'ask') { g.beginPath(); g.arc(x + 100, 112, 34, Math.PI, Math.PI * 2.4); g.stroke(); L([[104, 146], [100, 164]]); L([[100, 200], [100, 201]]); }
      else if (k === 'try') { L([[62, 78], [138, 78], [62, 194], [138, 194], [62, 78]]); } else if (k === 'up') L([[100, 200], [100, 80], [58, 122], [100, 80], [142, 122]]); else L([[56, 138], [144, 138]]); });
    tex.needsUpdate = true; m.visible = !!show.length; }
  async function poll() { if (!document.hidden) try { const q = await fetch((window.LAB_API_BASE || '') + (PUB ? '/api/improve-public' : '/api/improve'), { cache: 'no-store' }); if (q.ok) draw((await q.json()).proposals); } catch (_) { } setTimeout(poll, 300000); }   // 取得できない間は、前の札を残す
  poll(); const NAME = { ask: '判断待ち', try: '実施前・測定中', up: '効果あり', flat: '効果なし・比較できない' };
  EQP.push({ id: 'improve', name: '改善提案の札', zone: 'lead', box: new THREE.Box3(new THREE.Vector3(X - 1.65, Y - 0.55, Z - 0.15), new THREE.Vector3(X + 1.65, Y + 0.55, Z + 0.1)), note: () => st.d?.show.length ? st.d.show.map(s => s.title ? `${NAME[s.k]}：${s.title}` : NAME[s.k]).join('／') + (st.d.more ? `。ほかに ${st.d.more} 件。` : '。') + (PUB ? '' : '採否は、ポータルの「判断」で答える。') : '改善提案は無い。' });
  globalThis.__im = { st, draw, m };   // 検査用
}
