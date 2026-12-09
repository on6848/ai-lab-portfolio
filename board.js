// 掲示板とサイネージ（回 B、LAB-ROADMAP.md「掲示板・サイネージ」）。/api/board の 4 面を、大きな数字と短い見出しで 3D に出す。
// 数字は単独で置かず、同じ行に比較の相手（ref）と、value ÷ ref の長さの棒を並べる（visual-ja 規則4）。
// 成果の面は、支持された結果と反証・矛盾・失敗を同じ文字の大きさ・同じ枠で並べる。tone は色だけを変える（危険＝赤、注意＝黄、良い＝青緑）。
// 詳細は 3D に出さない。タップした項目の link（ポータルの画面）を pick() が返し、index.html が開く。
// 使い方：const b = makeBoard(THREE, { kind: 'pylon' }); scene.add(b.group); b.setData(await (await fetch('/api/board')).json()); 毎フレーム b.update(dt)
//   kind: 'pylon'（自立の両面サイネージ。表と裏で別の面を出し、period 秒ごとに次の面へ送る）・'wall'（壁掛けの大型案内モニター。4 面を 2×2 で常に出す）
//   faceId: 'results' などを渡すと、wall はその 1 面だけを画面全体に出す（アトリウムの成果の展示。lab/facilities-atrium.js の makeExhibit）
//   公開版（public.py の /api/board）では headline と link が無い。その場合は見出しを出さず、pick() は null を返す。
import { kit, facility } from './facilities-kit.js';

export const BOARD_TYPES = {
  // 受付・アトリウムの自立サイネージ。正面と背面の前に 1 人ずつ立って見る（利用位置は見るだけ。予約は要らない）
  signage_pylon: { shape: 'rect', w: 1.0, d: 0.45, cap: 2, reserve: 'none',
    uses: [{ dx: 0, dz: 1.05, face: 180, pose: 'stand', anim: 'look_board' }, { dx: 0, dz: -1.05, face: 0, pose: 'stand', anim: 'look_board' }] },
  // 壁掛けの大型案内モニター。壁から 0.12 m だけ出る。下は通れないが、前の 2 人分の位置で見る
  // アトリウムでは研究成果の展示（life-data の exhibit、cap 3）を兼ねる
  signage_wall: { shape: 'rect', w: 2.4, d: 0.16, cap: 3, reserve: 'none',
    uses: [-0.75, 0, 0.75].map(dx => ({ dx, dz: 1.0, face: 180, pose: 'stand', anim: 'look_board' })) },
};

const TONE = { good: '#2a9d8f', bad: '#d1495b', warn: '#c98f12', neutral: '#1f4e79' };
const FONT = '"Hiragino Sans","Noto Sans JP","Yu Gothic",system-ui,sans-serif';

// 1 面を 1 枚の canvas に描く。戻り値の cells は、項目ごとの uv の範囲（pick に使う）
export function drawFace(ctx, face, W, H) {
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H);
  const pad = W * 0.045, cells = [];
  if (!face) { ctx.fillStyle = '#8a949e'; ctx.font = `600 ${H * 0.07}px ${FONT}`; ctx.fillText('読み込み中', pad, H * 0.5); return cells; }
  ctx.fillStyle = '#1d232b'; ctx.font = `700 ${H * 0.085}px ${FONT}`; ctx.textBaseline = 'top'; ctx.fillText(face.title, pad, pad * 0.8);
  let y0 = pad * 0.8 + H * 0.11;
  if (face.headline) { ctx.fillStyle = '#56606b'; ctx.font = `500 ${H * 0.048}px ${FONT}`; ctx.fillText(face.headline, pad, y0); }
  y0 += H * 0.075;
  const items = face.items || [], cols = items.length > 4 ? 2 : 1, rows = Math.ceil(items.length / cols);
  const cw = (W - pad * (cols + 1)) / cols, ch = (H - y0 - pad) / Math.max(rows, 1);
  items.forEach((it, i) => {
    const c = i % cols, r = Math.floor(i / cols), x = pad + c * (cw + pad), y = y0 + r * ch, col = TONE[it.tone] || TONE.neutral;
    const big = Math.min(ch * 0.5, cw * 0.22);
    ctx.fillStyle = col; ctx.font = `800 ${big}px ${FONT}`; ctx.textBaseline = 'alphabetic';
    const num = String(it.value); ctx.fillText(num, x, y + big * 0.95);
    const nw = ctx.measureText(num).width;
    ctx.fillStyle = '#56606b'; ctx.font = `500 ${big * 0.36}px ${FONT}`; ctx.fillText(`${it.unit || ''} / ${it.ref}`, x + nw + big * 0.12, y + big * 0.95);
    ctx.fillStyle = '#1d232b'; ctx.font = `600 ${big * 0.42}px ${FONT}`; ctx.fillText(it.label, x, y + big * 1.5);
    const by = y + big * 1.72, bh = Math.max(6, big * 0.16);   // 比較の棒：灰色の全体（ref）の上に、値の長さを色で重ねる
    ctx.fillStyle = '#e3e7ec'; ctx.fillRect(x, by, cw * 0.92, bh);
    ctx.fillStyle = col; ctx.fillRect(x, by, it.ref ? cw * 0.92 * Math.min(1, it.value / it.ref) : 0, bh);
    cells.push({ u0: x / W, u1: (x + cw) / W, v0: 1 - (y + ch) / H, v1: 1 - y / H, item: it });
  });
  return cells;
}

export function makeBoard(THREE, opts = {}) {
  const K = kit(THREE, opts.colors), kind = opts.kind || 'pylon', period = opts.period ?? 10;
  const group = new THREE.Group(); group.name = `board-${kind}`;
  const tex = n => { const cv = document.createElement('canvas'); cv.width = n[0]; cv.height = n[1]; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return { cv, t, cells: [] }; };
  const screens = [];   // { mesh, canvas, faceIndex() }
  const screen = (par, w, h, x, y, z, ry, px) => { const s = tex(px); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: s.t }));
    m.position.set(x, y, z); m.rotation.y = ry; par.add(m); s.mesh = m; m.userData.boardScreen = screens.length; screens.push(s); return s; };
  if (kind === 'wall') {   // 枠（白）と下の帯（差し色の紺）。画面は 2.3 × 1.3 m、4 面を 2×2
    K.cbox(group, 'white', 2.4, 1.45, 0.12, 0, 0.95, -0.02, 0.03); K.box(group, 'navy', 2.4, 0.05, 0.13, 0, 0.92, -0.02);
    screen(group, 2.3, 1.33, 0, 0.95 + 0.725, 0.045, 0, [1600, 920]);
  } else {   // 自立の両面：台・支柱・板。板の上端に差し色の黄の帽子
    K.blob(group, 1.3, 0.7); K.cbox(group, 'grey', 0.9, 0.1, 0.4, 0, 0, 0, 0.03); K.box(group, 'white', 0.12, 0.55, 0.12, 0, 0.1, 0);
    K.cbox(group, 'white', 1.0, 0.72, 0.1, 0, 0.62, 0, 0.025); K.box(group, 'yellow', 1.0, 0.035, 0.1, 0, 1.34, 0);
    screen(group, 0.94, 0.66, 0, 0.98, 0.052, 0, [1024, 720]); screen(group, 0.94, 0.66, 0, 0.98, -0.052, Math.PI, [1024, 720]);
  }
  let data = null, sig = '', idx = 0, t = 0, pinned = opts.face ?? null;
  const facesOf = () => data?.faces || [];
  function render() {
    const F = facesOf();
    screens.forEach((s, si) => {
      const ctx = s.cv.getContext('2d');
      if (kind === 'wall' && opts.faceId) {   // 1 面だけの展示（成果の展示など）：その面を画面全体に描く
        const f = F.find(x => x.id === opts.faceId) || null; s.cells = drawFace(ctx, f, s.cv.width, s.cv.height).map(c => ({ ...c, face: f }));
      } else if (kind === 'wall') {   // 2×2 の各区画に 1 面ずつ描き、cells を区画の uv に直す
        const W = s.cv.width / 2, H = s.cv.height / 2; s.cells = [];
        for (let k = 0; k < 4; k++) { const off = document.createElement('canvas'); off.width = W; off.height = H;
          const cells = drawFace(off.getContext('2d'), F[k], W, H); ctx.drawImage(off, (k % 2) * W, Math.floor(k / 2) * H);
          ctx.strokeStyle = '#e3e7ec'; ctx.lineWidth = 4; ctx.strokeRect((k % 2) * W + 2, Math.floor(k / 2) * H + 2, W - 4, H - 4);
          for (const c of cells) s.cells.push({ ...c, u0: (c.u0 + k % 2) / 2, u1: (c.u1 + k % 2) / 2, v0: (c.v0 + 1 - Math.floor(k / 2)) / 2, v1: (c.v1 + 1 - Math.floor(k / 2)) / 2, face: F[k] }); }
      } else {
        const f = F.length ? F[((pinned ?? idx) + si) % F.length] : null;
        s.cells = drawFace(ctx, f, s.cv.width, s.cv.height).map(c => ({ ...c, face: f }));
      }
      s.t.needsUpdate = true;
    });
  }
  render();
  const fac = facility(group, kind === 'wall' ? 'signage_wall' : 'signage_pylon', BOARD_TYPES[kind === 'wall' ? 'signage_wall' : 'signage_pylon'], {
    update(dt) { if (kind !== 'pylon' || pinned != null || facesOf().length < 2) return; t += dt; if (t >= period) { t = 0; idx = (idx + 2) % facesOf().length; render(); } } });
  return { ...fac, kind, screens: screens.map(s => s.mesh),
    // /api/board（本体・公開版のどちらでも）を渡す。中身が同じなら描き直さない
    setData(d) { const s = JSON.stringify(d?.faces || []); if (s === sig) return false; sig = s; data = d; render(); return true; },
    setFace(i) { pinned = i; render(); },   // null で送りを再開
    // raycaster の交差（intersectObjects(b.screens)）を渡すと、項目の { face, item, link } を返す。項目の外なら面の link
    pick(hit) { const s = screens[hit?.object?.userData?.boardScreen]; if (!s || !hit.uv) return null;
      const c = s.cells.find(c => hit.uv.x >= c.u0 && hit.uv.x <= c.u1 && hit.uv.y >= c.v0 && hit.uv.y <= c.v1);
      const link = c?.item?.link || c?.face?.link || null; return link ? { face: c?.face?.id, item: c?.item?.key, link } : null; },
    // イベントの連携（LAB-ROADMAP.md「機能どうしの連携」）：exp_done などを受けたら、該当する面を 1 周期だけ前に出す
    flash(faceId) { const i = facesOf().findIndex(f => f.id === faceId); if (i >= 0 && kind === 'pylon') { idx = i; t = 0; render(); } } };
}
