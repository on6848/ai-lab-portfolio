// C 案の形の道具：なめらかな閉曲線、輪郭のずらし、輪郭からの板、点の内外判定。座標は 1 単位 = 1 m、x 東・z 南・y 上
import * as THREE from 'three';

// 制御点 [[x,z],...] を通る閉じたなめらかな輪郭（n 点）
export const loop = (pts, n = 200) => new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), true, 'centripetal').getSpacedPoints(n).slice(0, -1).map(v => [v.x, v.z]);
// 開いた曲線（道・岸の店並び用）
export const path = (pts, n = 80) => new THREE.CatmullRomCurve3(pts.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal').getSpacedPoints(n).map(v => [v.x, v.z]);
export const ellipse = (cx, cz, rx, rz, n = 40, rot = 0, wob = 0, seed = 1) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2, r = 1 + wob * Math.sin(a * 3 + seed) * Math.cos(a * 2 + seed * 2), x = Math.cos(a) * rx * r, z = Math.sin(a) * rz * r; return [cx + x * Math.cos(rot) - z * Math.sin(rot), cz + x * Math.sin(rot) + z * Math.cos(rot)]; });
const area = p => p.reduce((s, [x, z], i) => { const [x2, z2] = p[(i + 1) % p.length]; return s + x * z2 - x2 * z; }, 0) / 2;
// 輪郭を外へ d だけずらす（負なら内へ）。曲率に比べて小さい d に限る
export function offset(p, d) {
  const s = Math.sign(area(p)), n = p.length;
  return p.map(([x, z], i) => { const [ax, az] = p[(i - 1 + n) % n], [bx, bz] = p[(i + 1) % n], tx = bx - ax, tz = bz - az, l = Math.hypot(tx, tz) || 1; return [x + s * tz / l * d, z - s * tx / l * d]; });
}
const v2 = p => p.map(([x, z]) => new THREE.Vector2(x, -z));
const shape = (p, holes = []) => { const s = new THREE.Shape(v2(p)); for (const h of holes) s.holes.push(new THREE.Path(v2(h))); return s; };
// 輪郭から作る水平の板（側面つき）。上面 y1・底面 y0
export function slab(p, holes, y0, y1) { const g = new THREE.ExtrudeGeometry(shape(p, holes), { depth: y1 - y0, bevelEnabled: false, curveSegments: 4 }); g.rotateX(-Math.PI / 2); g.translate(0, y0, 0); return g; }
// 側面の無い平らな面
export function flat(p, holes, y) { const g = new THREE.ShapeGeometry(shape(p, holes)); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); return g; }
// 円弧の帯（中心 cx,cz、半径 r0〜r1、角 a0〜a1 は x 軸から z 軸へ）
export const arcPoly = (cx, cz, r0, r1, a0, a1, n = 24) => { const o = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; o.push([cx + r1 * Math.cos(a), cz + r1 * Math.sin(a)]); } for (let i = n; i >= 0; i--) { const a = a0 + (a1 - a0) * i / n; o.push([cx + r0 * Math.cos(a), cz + r0 * Math.sin(a)]); } return o; };
export function inside(p, x, z) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, zi] = p[i], [xj, zj] = p[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }
