// D 案の共通の小物と研究員（非公開）。plan-d.js が全区域の build の後に finish(K, scene) を 1 回呼ぶ
// K.props（type ごとに InstancedMesh 1 回）と K.people（部品ごとに InstancedMesh、全景 2 回・ズーム 4 回）をまとめて描く
// 全景（K.fine が false）：lamp・bench・parasol・planter と人形（頭と胴のみ）を描く。1 m 未満の物は描かない（bollard は夜の光のたまりのみ）
// ズーム（K.fine が true）：全ての物を K.near(x, z, 30) の範囲だけ描く
// 確認用：URL に &propsdemo=1 があるときのみ、駅の南の地面（-60,-30 付近）に全種類の見本を並べる
import * as THREE from 'three';
import { Batch, M } from './kit.js';
import { lambert } from '../../renewal/campus.js';
import { Q } from './site.js';
import { MAT, LEAF, BLOSSOM, AWNING, SHIRT, SKIN, HAIR, ZONE_LIGHT } from './palette.js';

const FAR = new Set(['lamp', 'bench', 'parasol', 'planter']);   // 全景でも描く種類（2 m 前後の物と街灯）
const PANTS = MAT.metalDark;   // ズボンの色

// ---- 形の道具（b は Batch。y0 は下端の高さ）
const cyl = (b, r0, r1, h, seg, y0, col, x = 0, z = 0, open = false) => b.add(new THREE.CylinderGeometry(r1, r0, h, seg, 1, open), col, M(x, y0 + h / 2, z));
const box = (b, w, h, d, x, y0, z, col, ry = 0) => b.add(new THREE.BoxGeometry(w, h, d), col, M(x, y0 + h / 2, z, ry));
const geo = fn => { const b = new Batch(); fn(b); return b.mesh(null).geometry; };
// 椅子：座面 0.45 m。原点に置き、-z を向く（背もたれは -z 側（座る人の正面 +z と同じ ry で置く））。ry で回す
function chair(b, x, z, ry) {
  const c = new Batch();
  box(c, 0.42, 0.05, 0.42, 0, 0.4, 0, MAT.wood); box(c, 0.42, 0.38, 0.04, 0, 0.45, 0.19, MAT.wood);
  for (const s of [-1, 1]) box(c, 0.03, 0.4, 0.38, s * 0.19, 0, 0, MAT.metal);
  for (const [g, col] of c.parts) b.add(g, '#' + col.getHexString(), M(x, 0, z, ry));
}
// 丸い机（天板の高さ 0.72 m）と向かい合う椅子 2 脚
function tableSet(b, r) {
  cyl(b, r, r, 0.04, 10, 0.7, MAT.white); cyl(b, 0.04, 0.04, 0.7, 5, 0, MAT.metal); cyl(b, 0.22, 0.22, 0.03, 8, 0, MAT.metal);
  chair(b, r + 0.35, 0, Math.PI / 2); chair(b, -r - 0.35, 0, -Math.PI / 2);
}

// ---- 小物の形。far：全景の簡単な形、near：ズームの形、top：差し色の部品（color で色を変える）、color：差し色（top が無ければ本体に掛ける）
const SHAPES = {
  // 街灯：高さ 4 m の細い柱、上端に小さな円盤の頭。光は頭の下面から下へ
  lamp: {
    far: b => { cyl(b, 0.08, 0.06, 3.9, 3, 0, MAT.metal, 0, 0, true); b.add(new THREE.ConeGeometry(0.22, 0.14, 4, 1, true), MAT.white, M(0, 3.97, 0)); },
    near: b => {
      cyl(b, 0.13, 0.11, 0.35, 6, 0, MAT.metalDark); cyl(b, 0.065, 0.045, 3.55, 6, 0.35, MAT.metal);
      cyl(b, 0.2, 0.2, 0.07, 10, 3.9, MAT.white); b.add(new THREE.ConeGeometry(0.2, 0.08, 10), MAT.white, M(0, 4.01, 0));
    },
  },
  // 足元灯：高さ 0.9 m の円柱。上部に光る帯
  bollard: { near: b => { cyl(b, 0.09, 0.08, 0.9, 6, 0, MAT.metalDark); cyl(b, 0.085, 0.085, 0.03, 6, 0.9, MAT.white); } },
  // ベンチ：木の座面（3 枚の板）と背もたれ、金属の脚。座面の上端 0.45 m、長さ 1.6 m。背もたれは -z 側（座る人の正面 +z と同じ ry で置く）
  bench: {
    far: b => box(b, 1.6, 0.08, 0.45, 0, 0.37, 0, MAT.wood),
    near: b => {
      for (let i = -1; i <= 1; i++) box(b, 1.6, 0.05, 0.13, 0, 0.4, i * 0.15, MAT.wood);
      box(b, 1.6, 0.25, 0.04, 0, 0.55, -0.24, MAT.wood);
      for (const s of [-1, 1]) { box(b, 0.05, 0.4, 0.42, s * 0.68, 0, 0, MAT.metal); box(b, 0.05, 0.42, 0.04, s * 0.68, 0.4, -0.23, MAT.metal); }
    },
  },
  // 植木鉢と低木：白い鉢（高さ 0.6 m）に丸い低木
  planter: {
    far: b => { cyl(b, 0.38, 0.45, 0.6, 4, 0, MAT.white, 0, 0, true); b.add(new THREE.OctahedronGeometry(0.6), LEAF[2], M(0, 1.0, 0, 0.4, 1, 0.8, 1)); },
    near: b => {
      cyl(b, 0.36, 0.45, 0.6, 8, 0, MAT.white); cyl(b, 0.42, 0.42, 0.02, 8, 0.58, MAT.soil);
      b.add(new THREE.IcosahedronGeometry(0.5, 0), LEAF[2], M(0, 0.98, 0)); b.add(new THREE.IcosahedronGeometry(0.32, 0), LEAF[1], M(0.22, 1.25, -0.1));
    },
  },
  // 自転車：車輪 2 つと骨組み（骨組みに差し色を掛ける）。進む向きは x
  bike: {
    near: b => {
      for (const s of [-1, 1]) b.add(new THREE.TorusGeometry(0.32, 0.03, 4, 12), HAIR[2], M(s * 0.52, 0.33, 0));
      const bar = (ax, ay, bx, by) => { const L = Math.hypot(bx - ax, by - ay), g = new THREE.BoxGeometry(L, 0.04, 0.04); g.rotateZ(Math.atan2(by - ay, bx - ax)); b.add(g, '#ffffff', M((ax + bx) / 2, (ay + by) / 2, 0)); };
      bar(-0.52, 0.33, 0, 0.33); bar(0, 0.33, -0.15, 0.78); bar(-0.52, 0.33, -0.15, 0.78); bar(-0.15, 0.78, 0.42, 0.78); bar(0.42, 0.78, 0.52, 0.33); bar(0.42, 0.78, 0.38, 0.98);
      box(b, 0.24, 0.05, 0.1, -0.17, 0.8, 0, HAIR[0]); box(b, 0.04, 0.04, 0.5, 0.38, 0.98, 0, HAIR[2]);
    },
    color: (p, i) => p.color || AWNING[i % AWNING.length],
  },
  // パラソル：柱と傘（差し色）、丸い机と椅子 2 脚
  parasol: {
    far: b => cyl(b, 0.05, 0.05, 2.2, 3, 0, MAT.metal, 0, 0, true),
    near: b => { cyl(b, 0.035, 0.035, 2.35, 5, 0.72, MAT.metal); tableSet(b, 0.4); },
    top: { far: b => b.add(new THREE.ConeGeometry(1.4, 0.45, 8, 1, true), '#ffffff', M(0, 2.4, 0)), near: b => { b.add(new THREE.ConeGeometry(1.4, 0.45, 12, 1, true), '#ffffff', M(0, 2.42, 0)); b.add(new THREE.ConeGeometry(1.4, 0.04, 12, 1, true).rotateX(Math.PI), '#ffffff', M(0, 2.18, 0)); } },
    color: (p, i) => p.color || AWNING[i % AWNING.length],
  },
  // 立て看板：A 字の板 2 枚（板に差し色）と白い面
  sign: {
    near: b => { for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(0.5, 0.75, 0.03); g.rotateX(s * 0.2); b.add(g, '#ffffff', M(0, 0.37, s * 0.08)); } },
    color: (p, i) => p.color || AWNING[(i + 2) % AWNING.length],
  },
  // 店先の机と椅子 2 脚
  cafeTable: { near: b => tableSet(b, 0.35) },
  // 店先の商品の箱：木の台（高さ 0.7 m）に前へ傾けた箱、箱の上に商品（opt.color）
  crate: {
    near: b => { box(b, 0.8, 0.5, 0.5, 0, 0, 0, MAT.woodDark); const g = new THREE.BoxGeometry(0.8, 0.22, 0.5); g.rotateX(0.25); b.add(g, MAT.wood, M(0, 0.62, 0)); },
    top: { near: b => { for (let i = 0; i < 6; i++) b.add(new THREE.IcosahedronGeometry(0.085, 0), '#ffffff', M(-0.25 + (i % 3) * 0.25, 0.8 - (i < 3 ? -0.1 : 0.1) * 0.25, i < 3 ? -0.1 : 0.1)); } },
    color: (p, i) => p.color || AWNING[i % AWNING.length],
  },
  // 花の台：2 段の木の台に花の鉢
  flowerBox: {
    near: b => {
      box(b, 1.0, 0.35, 0.3, 0, 0, 0.12, MAT.wood); box(b, 1.0, 0.65, 0.25, 0, 0, -0.16, MAT.wood);
      for (let i = 0; i < 4; i++) for (const [z, y] of [[0.12, 0.35], [-0.16, 0.65]]) {
        const x = -0.36 + i * 0.24; cyl(b, 0.07, 0.09, 0.14, 6, y, MAT.soil, x, z);
        b.add(new THREE.IcosahedronGeometry(0.11, 0), (i + (y > 0.5)) % 2 ? LEAF[1] : BLOSSOM[(i + (y > 0.5 ? 1 : 0)) % 3], M(x, y + 0.22, z));
      }
    },
  },
};

// ---- 研究員の人形（約 1.6 m、大きめの丸い頭・短い胴・小さな手足・髪）。正面は +z、ry で回す
// 腰 0.58 m、太もも 0.18 m・すね 0.4 m、肩 1.0 m・腕 0.34 m、頭の中心 1.28 m（半径 0.3）
const HIP = 0.58, THIGH = 0.18, SHIN = 0.4, SH_Y = 1.0, ARM = 0.34, SIT_DY = -0.04;   // 座ると腰が 0.54 m（座面 0.45 m＋太ももの半径）
const headFine = () => geo(b => {
  b.add(new THREE.SphereGeometry(0.3, 10, 6), SKIN, M(0, 1.28, 0, 0, 1, 0.95, 1));
  for (const s of [-1, 1]) {
    b.add(new THREE.SphereGeometry(0.035, 6, 4), HAIR[2], M(s * 0.1, 1.3, 0.27));
    b.add(new THREE.SphereGeometry(0.05, 6, 3), BLOSSOM[0], M(s * 0.17, 1.2, 0.225, 0, 1, 0.6, 0.4));
  }
});
const hairFine = () => geo(b => b.add(new THREE.SphereGeometry(0.325, 10, 4, 0, Math.PI * 2, 0, Math.PI * 0.52).rotateX(-0.5), '#ffffff', M(0, 1.29, 0)));
const torsoFine = () => geo(b => b.add(new THREE.CapsuleGeometry(0.21, 0.12, 3, 10), '#ffffff', M(0, 0.82, 0, 0, 1, 1, 0.85)));
const limbG = () => geo(b => b.add(new THREE.CylinderGeometry(1, 1, 1, 6).translate(0, -0.5, 0), '#ffffff'));   // 長さ 1・半径 1。インスタンスの拡大で太さと長さを決める
const headFar = () => geo(b => b.add(new THREE.IcosahedronGeometry(0.3, 0), SKIN, M(0, 1.28, 0)));
const torsoFar = () => geo(b => cyl(b, 0.21, 0.16, 0.98, 5, 0, '#ffffff', 0, 0, true));

function demo(K) {
  const z = -30; let x = -74;
  for (const t of ['lamp', 'bollard', 'bench', 'planter', 'bike', 'parasol', 'sign', 'cafeTable', 'crate', 'flowerBox']) { K.prop(t, x, Q, z, 0, t === 'crate' ? { color: BLOSSOM[1] } : {}); x += 3; }
  K.prop('crate', -45, Q, z, 0, { color: LEAF[0] }); K.prop('crate', -44, Q, z, 0, { color: AWNING[0] });
  K.person(-72, Q, -25, { ry: Math.PI / 2, talk: true }); K.person(-70.8, Q, -25, { ry: -Math.PI / 2 }); K.person(-71.4, Q, -24, { ry: Math.PI, talk: true });
  K.prop('bench', -66, Q, -25, Math.PI); K.person(-66.4, Q, -25.05, { pose: 'sit', ry: Math.PI }); K.person(-65.6, Q, -25.05, { pose: 'sit', ry: Math.PI, shirt: SHIRT[4] });
  K.person(-60, Q, -25, { pose: 'walk', path: [[-62, Q, -26], [-50, Q, -26], [-50, Q, -22]], speed: 1.1 });
  K.person(-60, Q, -25, { pose: 'walk', path: [[-62, Q, -27], [-50, Q, -27]], speed: 0.8, phase: 0.4 });
  K.person(-58, Q, -25, { ry: 0.6 }); K.person(-56, Q, -25, { ry: -0.6, shirt: SHIRT[6] });
}

export function finish(K, scene) {
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('propsdemo') === '1') demo(K);
  const show = p => K.fine ? K.near(p.x, p.z, 30) : FAR.has(p.type);
  const lod = K.fine ? 'near' : 'far', stats = { draws: 0, tris: 0 };
  const addIM = (g, list, mat, colorOf) => {
    const im = new THREE.InstancedMesh(g, mat || lambert(), list.length); im.frustumCulled = false;
    list.forEach((p, i) => { im.setMatrixAt(i, M(p.x, p.y, p.z, p.ry || 0)); if (colorOf) im.setColorAt(i, new THREE.Color(colorOf(p, i))); });
    scene.add(im); stats.draws++; stats.tris += g.attributes.position.count / 3 * list.length; return im;
  };

  // ---- 小物
  const byType = {};
  for (const p of K.props) {
    if (!SHAPES[p.type]) { console.warn('D 案の小物：知らない type', p.type); continue; }
    const vis = show(p); if (vis) (byType[p.type] ||= []).push(p);
    // 夜の光：lamp は光る頭と床の光のたまり、bollard は光る帯と小さな光のたまり（bollard のたまりは全景でも描く）
    if (!K.night) continue;
    if (p.type === 'lamp' && vis) { K.L.add(new THREE.OctahedronGeometry(0.16), ZONE_LIGHT.street, M(p.x, p.y + 3.86, p.z, 0, 1, 0.35, 1)); K.pool(p.x, p.y, p.z, p.light?.r ?? 4, p.light?.col ?? ZONE_LIGHT.street, p.light?.k ?? 0.3); }
    if (p.type === 'bollard' && (K.fine ? vis : true)) { if (vis) K.L.add(new THREE.CylinderGeometry(0.095, 0.095, 0.12, 6, 1, true), ZONE_LIGHT.footlight, M(p.x, p.y + 0.78, p.z)); K.pool(p.x, p.y, p.z, 1.5, ZONE_LIGHT.footlight, 0.25); }
  }
  for (const [type, list] of Object.entries(byType)) {
    const S = SHAPES[type], top = S.top?.[lod];
    addIM(geo(S[lod]), list, null, !S.top && S.color);
    if (top) addIM(geo(top), list, null, S.color);
  }

  // ---- 研究員
  const ppl = K.people.filter(p => !K.fine || K.near(p.x, p.z, 30));
  if (ppl.length) {
    const n = ppl.length, shirt = (p, i) => p.shirt || p.color || SHIRT[i % SHIRT.length];
    const zero = ppl.map(p => ({ ...p, x: 0, y: 0, z: 0, ry: 0 }));   // 行列は pose() で入れ直す
    const head = addIM(K.fine ? headFine() : headFar(), zero), torso = addIM(K.fine ? torsoFine() : torsoFar(), zero, null, shirt);
    let hair, limbs;
    if (K.fine) {
      hair = addIM(hairFine(), zero, null, (p, i) => p.hair || HAIR[(i * 7 + 3) % HAIR.length]);
      limbs = new THREE.InstancedMesh(limbG(), lambert(), n * 6); limbs.frustumCulled = false; scene.add(limbs); stats.draws++; stats.tris += limbs.geometry.attributes.position.count / 3 * n * 6;
      ppl.forEach((p, i) => { const c = new THREE.Color(shirt(p, i)), pc = new THREE.Color(PANTS); for (let k = 0; k < 6; k++) limbs.setColorAt(i * 6 + k, k < 4 ? pc : c); });
    }
    // 歩く人：折れ線を往復する。区間の長さの累積を先に求める
    for (const p of ppl) if (p.pose === 'walk' && p.path?.length > 1) { let s = 0; p._cum = p.path.map((q, j) => (s += j ? Math.hypot(q[0] - p.path[j - 1][0], q[2] - p.path[j - 1][2]) : 0)); }
    const base = new THREE.Matrix4(), part = new THREE.Matrix4(), qt = new THREE.Quaternion(), eu = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3();
    const partM = (x, y, z, ax, az, sx, sy, sz) => part.compose(v.set(x, y, z), qt.setFromEuler(eu.set(ax, 0, az)), sc.set(sx, sy, sz)).premultiply(base);
    const pose = (p, i, t) => {
      let x = p.x, y = p.y, z = p.z, ry = p.ry || 0, sw = 0, bob = 0;
      const sit = p.pose === 'sit';
      if (p._cum) {
        const c = p.path, cum = p._cum, L = cum[cum.length - 1] || 1, d = t * (p.speed || 1) + (p.phase || 0) * 2 * L, u = d % (2 * L), back = u > L, s = back ? 2 * L - u : u;
        let j = 1; while (j < cum.length - 1 && cum[j] < s) j++;
        const a = c[j - 1], b = c[j], f = (s - cum[j - 1]) / ((cum[j] - cum[j - 1]) || 1);
        x = a[0] + (b[0] - a[0]) * f; y = a[1] + (b[1] - a[1]) * f; z = a[2] + (b[2] - a[2]) * f;
        ry = Math.atan2(b[0] - a[0], b[2] - a[2]) + (back ? Math.PI : 0);
        const ph = d / 0.55 * Math.PI; sw = Math.sin(ph) * 0.45; bob = Math.abs(Math.cos(ph)) * 0.05;   // 歩幅 0.55 m、上下に 5 cm 弾む
      }
      base.compose(v.set(x, y + bob + (sit ? SIT_DY : 0), z), qt.setFromEuler(eu.set(0, ry, 0)), sc.set(1, 1, 1));
      head.setMatrixAt(i, base); torso.setMatrixAt(i, base);
      if (!K.fine) return;
      hair.setMatrixAt(i, base);
      for (const s of [-1, 1]) {   // 脚：太ももとすね
        const a = sit ? -Math.PI / 2 : sw * s, kx = s * 0.1, ky = HIP - THIGH * Math.cos(a), kz = -THIGH * Math.sin(a);
        limbs.setMatrixAt(i * 6 + (s < 0 ? 0 : 1), partM(s * 0.1, HIP, 0, a, 0, 0.085, THIGH + 0.04, 0.085));
        limbs.setMatrixAt(i * 6 + (s < 0 ? 2 : 3), partM(kx, ky, kz, sit ? 0 : a, 0, 0.08, SHIN, 0.08));
      }
      for (const s of [-1, 1]) {   // 腕：歩くと脚と逆に振る。座ると膝の上へ。立ち話（talk）は右腕で身振り
        let a = sit ? -0.7 : -sw * s * 0.8;
        if (p.talk && s > 0 && !sit) a = -0.9 + 0.25 * Math.sin(t * 2.4 + i);
        limbs.setMatrixAt(i * 6 + (s < 0 ? 4 : 5), partM(s * 0.25, SH_Y, 0, a, s * 0.22, 0.065, ARM, 0.065));
      }
    };
    ppl.forEach((p, i) => pose(p, i, 0));
    const moving = ppl.map((p, i) => [p, i]).filter(([p]) => p._cum || (K.fine && p.talk));
    if (moving.length) K.tick(t => {
      for (const [p, i] of moving) pose(p, i, t);
      for (const im of [head, torso, hair, limbs]) if (im) im.instanceMatrix.needsUpdate = true;
    });
  }
  if (typeof window !== 'undefined') window.__dprops = { ...stats, props: K.props.length, people: K.people.length };   // 確認用：小物と人形の描画の回数と三角形
}
