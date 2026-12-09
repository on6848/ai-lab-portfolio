// 部門の滞留の箱（回 B、LAB-ROADMAP.md「部門の滞留」、DESIGN-data.md「部門の滞留」）。部門の受け台に、待機中のタスクの数だけ箱を積む。
// - 箱の数 = 待機中・承認待ち・回復待ちのタスクの数（queued）。上限 8 で、超えた分は受け台の札に「+n」と出す。
// - 最も長く滞留しているタスクの箱（最下段の手前）だけを、経過日数に応じて濃くする（0 日 → 薄い茶、darkDays 日以上 → 濃い茶）。ほかの箱の色は変えない。
// - 数が減ったら、上の箱から持ち上げて運び出す（onCarryOut で index.html に知らせ、研究員に運ばせることもできる）。増えたら上から置く。
// - 表示のモード：normal（箱だけ。色と札を増やさない）・backlog（濃さと +n）・approval（承認待ちの箱に黄の札）。recovery（回復待ちの箱に赤の札）も受け付ける。
// - 混雑を見た目で減らすために AI を起動しない。数は /api/backlog の値をそのまま使う。
// 使い方：const t = makeBacklogTray(THREE); scene.add(t.group); t.set(dept); t.setMode('backlog'); 毎フレーム t.update(dt)
//   dept は /api/backlog の departments の 1 件（公開版は oldest_age_days、本体は oldest.age_days）
import { kit, facility } from './facilities-kit.js';

export const BACKLOG_TYPES = {
  // 部門の入口の脇に置く受け台。研究員は正面に立って箱を置く・取る（cap 1。運び出しの間だけ予約する）
  backlog_tray: { shape: 'rect', w: 0.8, d: 0.6, cap: 1, reserve: 'slot',
    uses: [{ dx: 0, dz: 0.75, face: 180, pose: 'stand', anim: 'put_box', approach: [0, 1.0] }] },
};
export const MAX_BOXES = 8;

export function makeBacklogTray(THREE, opts = {}) {
  const K = kit(THREE, opts.colors), darkDays = opts.darkDays ?? 14;
  const group = new THREE.Group(); group.name = 'backlog-tray';
  // 受け台：白い天板と灰色の脚、手前に部門の差し色の帯
  K.blob(group, 1.0, 0.8); K.cbox(group, 'white', 0.8, 0.08, 0.6, 0, 0.3, 0, 0.02);
  for (const [x, z] of [[-0.34, -0.24], [0.34, -0.24], [-0.34, 0.24], [0.34, 0.24]]) K.box(group, 'grey', 0.05, 0.3, 0.05, x, 0, z);
  K.box(group, opts.accent ?? 'navy', 0.8, 0.03, 0.02, 0, 0.33, 0.305);
  // 札（+n の表示）：受け台の右の小さな立て札。canvas に描く
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const tagTex = new THREE.CanvasTexture(cv); tagTex.colorSpace = THREE.SRGBColorSpace;
  const tag = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.15), new THREE.MeshBasicMaterial({ map: tagTex, transparent: true }));
  tag.position.set(0.3, 0.75, 0.32); group.add(tag); tag.visible = false;
  const drawTag = txt => { const c = cv.getContext('2d'); c.clearRect(0, 0, 256, 128); c.fillStyle = '#ffffff'; c.strokeStyle = '#1f4e79'; c.lineWidth = 6;
    c.beginPath(); c.roundRect(4, 4, 248, 120, 18); c.fill(); c.stroke(); c.fillStyle = '#1f4e79'; c.font = '800 72px "Hiragino Sans","Noto Sans JP",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, 128, 68); tagTex.needsUpdate = true; };
  // 箱の置き場：2 列 × 2 行 × 2 段（8 個）。0 番が最下段の手前で、最も古い箱
  const S = 0.26, slots = []; for (let lv = 0; lv < 2; lv++) for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) slots.push([(c - 0.5) * (S + 0.04), 0.38 + lv * S, (0.5 - r) * (S + 0.04)]);
  const base = new THREE.Color(K.COL.kraft), darkC = new THREE.Color(0x6b4423);
  const boxes = [];   // { g, body, mark, state: 'in'|'stay'|'out', t, kind }
  const newBox = () => { const g = K.grp(group); const body = new THREE.Mesh(new THREE.BoxGeometry(S, S * 0.9, S), new THREE.MeshLambertMaterial({ color: base.clone(), flatShading: true, transparent: true }));
    body.position.y = S * 0.45; body.castShadow = true; g.add(body); K.box(g, 'paper', S * 0.6, 0.004, S * 0.3, 0, S * 0.9, 0);   // 上面の伝票
    // 札：手前（+z）と右（+x）の側面に貼る。下の段の箱でも、斜め上のカメラから見える
    const mark = K.grp(g); K.box(mark, 'yellow', S * 0.45, S * 0.3, 0.008, 0, S * 0.3, S / 2 + 0.004); K.box(mark, 'yellow', 0.008, S * 0.3, S * 0.45, S / 2 + 0.004, S * 0.3, 0);
    mark.visible = false; return { g, body, mark, state: 'in', t: 0 }; };
  let mode = opts.mode || 'normal', dept = null, kinds = [];
  const hooks = { onCarryOut: opts.onCarryOut, onDrop: opts.onDrop };
  function restyle() {
    const n = boxes.filter(b => b.state !== 'out').length, q = dept?.queued ?? 0, age = dept?.oldest_age_days ?? dept?.oldest?.age_days ?? null;
    boxes.forEach((b, i) => { const c = base.clone(); if (mode !== 'normal' && i === 0 && age != null) c.lerp(darkC, Math.min(1, age / darkDays)); b.body.material.color.copy(c);
      const k = kinds[i]; b.mark.visible = (mode === 'approval' && k === 'approval_wait') || (mode === 'recovery' && k === 'recovery_wait');
      b.mark.children.forEach(m => m.material = K.mat(k === 'recovery_wait' ? 'red' : 'yellow')); });
    tag.visible = mode !== 'normal' && q > MAX_BOXES; if (tag.visible) drawTag(`+${q - MAX_BOXES}`);
    return n;
  }
  function set(d) {
    dept = d; const q = Math.min(MAX_BOXES, d?.queued ?? 0);
    // 箱ごとの種類：古い順に承認待ち → 回復待ち → 待機の並びにする（本体の API では items の kind、公開版では数から作る）
    kinds = [...Array(d?.approval_wait || 0).fill('approval_wait'), ...Array(d?.recovery_wait || 0).fill('recovery_wait'), ...Array(d?.waiting || 0).fill('waiting')].slice(0, MAX_BOXES);
    const live = boxes.filter(b => b.state !== 'out');
    for (let i = live.length; i < q; i++) { const b = newBox(); b.slot = i; b.g.position.set(slots[i][0], slots[i][1] + 0.6, slots[i][2]); boxes.push(b); hooks.onDrop?.(b.g); }
    for (let i = live.length - 1; i >= q; i--) { const b = live[i]; b.state = 'out'; b.t = 0; hooks.onCarryOut?.(b.g.getWorldPosition(new THREE.Vector3())); }   // 上の箱から運び出す
    restyle();
  }
  const fac = facility(group, 'backlog_tray', BACKLOG_TYPES.backlog_tray, {
    update(dt) {
      for (let i = boxes.length - 1; i >= 0; i--) { const b = boxes[i]; b.t += dt; const s = slots[b.slot];
        if (b.state === 'in') { const k = Math.min(1, b.t / 0.5); b.g.position.y = s[1] + 0.6 * (1 - k) ** 2; if (k >= 1) b.state = 'stay'; }   // 上から置く
        else if (b.state === 'out') { const k = Math.min(1, b.t / 0.9); b.g.position.set(s[0], s[1] + 0.35 * Math.min(1, k * 2.5), s[2] + 0.9 * Math.max(0, k * 1.6 - 0.6)); b.body.material.opacity = 1 - Math.max(0, k * 2 - 1);
          if (k >= 1) { group.remove(b.g); boxes.splice(i, 1); } } } } });
  return { ...fac, set, setMode(m) { mode = m; restyle(); }, get count() { return boxes.filter(b => b.state !== 'out').length; }, get mode() { return mode; } };
}
