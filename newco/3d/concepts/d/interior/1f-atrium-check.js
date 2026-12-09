// 1f-atrium.js の SPOTS の検査（担当 atrium）。ブラウザでも node でも動く（three を読まない）
// 数えるもの：部屋の外・床の高さ違い・吹き抜けの上・壁と手すりに近い（0.25 m 未満）・家具に入る・水に入る・通行帯の上・人と人の間 0.6 m 未満・接近位置の不良
// 半径：LANES の arc の r0・r1 は世界の半径（A 案。1f-atrium.js が hqR で作る）。この検査は世界座標から半径を求めて比べるため、hqRInv は要らない
// 使い方：checkSpots(D, mod)。D＝floors.json、mod＝{ SPOTS, FOOT, LANES }（1f-atrium.js から）
const C0 = [10, -4], BODY_R = 0.25;
const inPoly = ([x, z], P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
const dSeg = ([x, z], [ax, az], [bx, bz]) => { const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1e-9, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)); return Math.hypot(x - ax - t * dx, z - az - t * dz); };
const dPoly = (p, P, closed = true) => { let m = 1e9; for (let i = 0; i < P.length - (closed ? 0 : 1); i++) m = Math.min(m, dSeg(p, P[i], P[(i + 1) % P.length])); return m; };
const hitPoly = (p, P, r) => inPoly(p, P) || dPoly(p, P) < r;
const rect = (x, z, w, d, ry) => { const c = Math.cos(ry || 0), s = Math.sin(ry || 0); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, k]) => [x + c * i * w / 2 + s * k * d / 2, z - s * i * w / 2 + c * k * d / 2]); };

export function checkSpots(D, { SPOTS, FOOT, LANES }) {
  const B = D.buildings.find(b => b.id === 'hq'), F = l => B.floors.find(f => f.level === l);
  const R = { seats: 0, outside: [], floor: [], void: [], wall: [], rail: [], furniture: [], water: [], lane: [], yieldOnLane: [], spacing: [], approach: [] };
  const all = [];
  const regions = f => [...f.rooms, ...f.corridors];
  const items = f => regions(f).flatMap(r => r.items.map(it => ({ ...it, room: r.id }))).filter(it => it.t !== 'art' && it.t !== 'glassfloor');   // glassfloor は 3 階の橋のガラスの床（歩く面）であり、家具に数えない
  const itemFoot = it => (it.t === 'tree' ? null : it.t === 'plant' ? null : rect(it.x, it.z, it.w, it.d, it.ry));
  const itemCirc = it => (it.t === 'tree' ? 0.18 : it.t === 'plant' ? 0.27 : 0);
  for (const s of SPOTS) for (const [k, t] of s.seats.entries()) {
    const id = `${s.id}#${k}`, p = [t.x, t.z], f = F(s.level), fy = f.y; R.seats++; all.push({ id, level: s.level, p });
    // 部屋の中
    const reg = s.room === 'atrium-lift' ? { poly: FOOT.find(o => o.id === 'lift-shaft').poly } : regions(f).find(r => r.id === s.room);
    if (!reg || !inPoly(p, reg.poly)) R.outside.push(id);
    // 床の高さ：座る家具の上（on）のときは家具の上面 − 0.45 m、ほかは階の床
    const onF = s.on && FOOT.find(o => o.id.startsWith(s.on) && inPoly(p, o.poly));
    const yOk = s.lift ? Math.abs(t.y - fy) < 0.05 : onF && onF.kind !== 'walkable' && onF.kind !== 'furniture' ? Math.abs(t.y - (onF.y1 - 0.45)) < 0.06 || Math.abs(t.y - fy) < 0.05 : onF ? t.y >= fy - 0.01 && t.y <= onF.y1 + 0.01 : Math.abs(t.y - fy) < 0.05;
    if (!yOk) R.floor.push(`${id} y${t.y}`);
    // 吹き抜けの上・手すり（2 階以上）
    if (s.room !== 'atrium-lift') for (const v of f.voids) { if (inPoly(p, v)) R.void.push(id); else if (dPoly(p, v) < BODY_R + 0.05) R.rail.push(`${id} ${dPoly(p, v).toFixed(2)}m`); }
    // 壁：部屋の多角形の辺から 0.25 m（研究の谷の広場と回廊は壁でなく床の続きなので除く）
    if (reg && !['lab-1-valley', 'lab-1-atrium', 'atrium-lift'].includes(s.room) && !/-sky$|-bridge$/.test(s.room) && dPoly(p, reg.poly) < BODY_R) R.wall.push(`${id} ${dPoly(p, reg.poly).toFixed(2)}m`);
    // floors.json の家具（体の高さ 0〜1.5 m と重なるもの）
    const by0 = t.y + (t.pose === 'sit' ? 0.45 : 0), by1 = t.y + 1.5;
    for (const it of items(f)) { const y0 = fy + (it.y0 || 0), y1 = y0 + (it.t === 'pool' ? 0.1 : it.h); if (y1 <= by0 || y0 >= by1) continue;
      const P = itemFoot(it), hit = P ? hitPoly(p, P, BODY_R) : Math.hypot(it.x - p[0], it.z - p[1]) < itemCirc(it) + BODY_R;
      if (hit) (it.t === 'pool' ? R.water : R.furniture).push(`${id}×${it.room}:${it.t}`); }
    // この担当の家具・水
    for (const o of FOOT) { if (s.on && o.id.startsWith(s.on)) continue; if (s.room === 'atrium-lift' && o.id === 'lift-shaft') continue;
      if (o.y1 <= by0 || o.y0 >= by1 || Math.abs(o.y0 - fy) > 3.9 && o.id !== 'lift-shaft') continue;
      if (hitPoly(p, o.poly, o.kind === 'water' ? 0.1 : BODY_R)) (o.kind === 'water' ? R.water : R.furniture).push(`${id}×${o.id}`); }
    // 通行帯
    for (const ln of LANES) { if (ln.level !== s.level) continue; let on = false;
      if (ln.arc) { const r = Math.hypot(p[0] - C0[0], p[1] - C0[1]), a = Math.atan2(p[1] - C0[1], p[0] - C0[0]); on = r > ln.arc.r0 - BODY_R && r < ln.arc.r1 && a > ln.arc.a0 && a < ln.arc.a1; }
      else on = dPoly(p, ln.line, false) < ln.w / 2 + BODY_R;
      if (on) (s.yield ? R.yieldOnLane : R.lane).push(`${id}@${ln.id}`); }
    // 接近位置：部屋か隣の廊下・回廊の床の上で、家具・水に入らない
    if (k === 0 && s.approach) { const a = s.approach, inAny = regions(f).some(r => inPoly(a, r.poly)) && !f.voids.some(v => inPoly(a, v));
      const blocked = FOOT.some(o => o.kind !== 'walkable' && Math.abs(o.y0 - fy) < 3.9 && o.id !== 'lift-shaft' && inPoly(a, o.poly)) || items(f).some(it => { const P = itemFoot(it); return P && (it.y0 || 0) < 1.5 && inPoly(a, P); });
      if (!inAny || blocked) R.approach.push(`${s.id} ${inAny ? '家具' : '床なし'}`); }
  }
  // 人と人の間：この担当の席どうし、と floors.json の席（同じ階）
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i], b = all[j]; if (a.level === b.level && Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]) < 0.6) R.spacing.push(`${a.id}×${b.id}`); }
  for (const a of all) for (const r of regions(F(a.level))) for (const t of r.seats) if (Math.hypot(a.p[0] - t.x, a.p[1] - t.z) < 0.6) R.spacing.push(`${a.id}×${t.id}`);
  R.count = Object.fromEntries(Object.entries(R).filter(([k, v]) => Array.isArray(v)).map(([k, v]) => [k, v.length]));
  return R;
}
