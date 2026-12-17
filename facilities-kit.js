// 回 B の施設・掲示板・滞留の箱で共通に使う、ローポリの部品の作り方（lab/board.js・backlog.js・facilities-*.js から読む）。
// 家具は白と差し色の 2 色で、角を落とした厚い形にする（design/REF-ANALYSIS.md「家具」）。差し色は赤・黄・緑に限る。
// 単位は m。原点は家具の床の中心、正面は +Z（lab/objtypes.json の face 0 と同じ向き）。
export const PAL = { white: 0xffffff, off: 0xf3f4f6, grey: 0xcfd6de, dark: 0x3a4350, navy: 0x1f4e79, wood: 0xd8b48a, woodD: 0xa77b4f,
  red: 0xd1495b, yellow: 0xe9b44c, green: 0x6aa36f, leaf: 0x7fb069, leafD: 0x5b8c51, teal: 0x2a9d8f, paper: 0xfffdf6, kraft: 0xd9b382, glass: 0xbfe0f0 };

const sharedMaterials = new Map();

export function kit(THREE, colors = {}) {
  const COL = { ...PAL, ...colors };
  const mat = (k, o = {}) => { const c = typeof k === 'number' ? k : COL[k]; const key = `${c}|${o.e || 0}|${o.op ?? 1}`;
    if (sharedMaterials.has(key)) return sharedMaterials.get(key);
    const m = new THREE.MeshLambertMaterial({ color: c, flatShading: true, emissive: o.e ? c : 0, emissiveIntensity: o.e || 0, transparent: (o.op ?? 1) < 1, opacity: o.op ?? 1 });
    if ((o.op ?? 1) >= 1) m.userData.sh = 1;
    sharedMaterials.set(key, m); return m; };
  const grp = (par, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); par?.add(g); return g; };
  const put = (par, m, x, y, z, r) => { m.position.set(x, y, z); if (r) m.rotation.set(...r); m.castShadow = true; m.receiveShadow = true; par.add(m); return m; };
  // 箱：y は底面の高さ（床に置く計算を簡単にする）
  const box = (par, k, w, h, d, x = 0, y = 0, z = 0, r) => put(par, new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(k)), x, y + h / 2, z, r);
  // 角を落とした箱（3 方向に重ねた箱）。c は落とす幅
  const cbox = (par, k, w, h, d, x = 0, y = 0, z = 0, c = 0.03) => { const g = grp(par, x, y, z);
    box(g, k, w, h - 2 * c, d - 2 * c, 0, c); box(g, k, w - 2 * c, h, d - 2 * c); box(g, k, w - 2 * c, h - 2 * c, d, 0, c); return g; };
  const cyl = (par, k, rt, rb, h, x = 0, y = 0, z = 0, seg = 8) => put(par, new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(k)), x, y + h / 2, z);
  const ico = (par, k, r, x, y, z, det = 0) => put(par, new THREE.Mesh(new THREE.IcosahedronGeometry(r, det), mat(k)), x, y, z);
  // 接地の影（白い床の上で家具の輪郭を出す。REF-ANALYSIS「接地の影」）
  const blob = (par, w, d, op = 0.12) => { const m = new THREE.Mesh(new THREE.CircleGeometry(0.5, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: op, depthWrite: false }));
    m.scale.set(w, 1, d); m.position.y = 0.004; par.add(m); return m; };
  return { COL, mat, grp, box, cbox, cyl, ico, blob };
}

// 施設の部品の共通の形：{ group, type, phys, use(slot, who), release(slot), update(dt), occupied }
// phys は lab/objtypes.json の types の 1 件と同じ形（shape・w・d・r・parts・uses）に、cap（利用人数）・reserve（予約の単位）・anims（利用位置ごとの動作）を足したもの。
export function facility(group, type, phys, hooks = {}) {
  const occupied = new Array((phys.uses || []).length).fill(null);
  return { group, type, phys, occupied,
    use(slot, who) { if (occupied[slot] != null && occupied[slot] !== who) return false; occupied[slot] = who; hooks.use?.(slot, who); return true; },   // 利用位置に着いたときに呼ぶ
    release(slot) { occupied[slot] = null; hooks.release?.(slot); },   // 立ち去るとき（取り消し・仕事が入った・退館）に呼ぶ。予約の解放は nav.js の側
    update(dt) { hooks.update?.(dt); } };
}
