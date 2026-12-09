// D 案の描画の後処理（性能の担当、非公開）。concepts.html が build と視点合わせ（frame）の後に 1 回呼ぶ。建物のファイルは変えない
// 見た目を変えずに、GPU に送る三角形と描画の回数を減らす。?opt=0 で止める（前後の比較用）
//  1. 加算合成の光のたまり（透明・両面）を 1 回で描く。three は透明の両面を裏と表の 2 回で描くが、加算は順序に依らず結果が同じ
//  2. 静的な結合メッシュ（Batch の結果：場面の直下・頂点色つき・インスタンスでない）から、次の三角形を除く
//     a. 固定のアイソメ方向で裏を向く三角形（片面の材質のみ。GPU は元々塗らない。頂点の処理が減る）
//     b. 画面の外の三角形（3 頂点が錐台の同じ面の外。拡大の視点で効く）
//     c. 水面に映る写しのうち、地面に隠れる三角形（視線を水面の高さまで戻した点が水・広場の穴の外）
//  3. スマホは画素比の上限を 2 から 1.5 にする（塗る画素が 44% 減る）
// 前提：カメラの向きが固定であること。動きの担当の life-preview が freeCam を返したとき、2a と 2c は行わない
// ponytail: 向きを変えるカメラ（自由な拡大・回転）を本番で入れるときは、2a・2c を外し、区画ごとの分割と LOD に替える
import * as THREE from 'three';
import { WATER, WL, PLAZA, offset, inside } from './site.js';

// walk：没入の視点（d/walk-mode.js、?view=walk）で開いたとき。カメラが中を歩いて向きも変えるので、2a・2b・2c をすべて行わない（遠くは walk-mode の描画距離 120 m と霧で切る）
export function optimize(scene, { cam, renderer, phone, freeCam = false, walk = false }) {
  const t0 = performance.now(), st = { glow: 0, meshes: 0, before: 0, after: 0, back: 0, out: 0, mirror: 0 };
  if (phone) renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));

  cam.updateMatrixWorld();
  const toCam = new THREE.Vector3(0, 0, 1).applyQuaternion(cam.quaternion);   // 正射影：画面の奥から手前への向き
  const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  const wet = offset(WATER, 2), pitR = PLAZA.R + 2;
  const seen = (x, z) => inside(wet, x, z) || Math.hypot(x - PLAZA.x, z - PLAZA.z) < pitR;   // 水面の高さで、写しが見える範囲
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();

  const list = [], I = new THREE.Matrix4();
  scene.updateMatrixWorld();
  scene.traverse(o => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const m = o.material;
    if (m.transparent && m.side === THREE.DoubleSide && m.blending === THREE.AdditiveBlending && !m.forceSinglePass) { m.forceSinglePass = true; st.glow++; }
    if (o.parent === scene && !o.userData.dynamic && !Array.isArray(m) && o.geometry.attributes.color && !o.geometry.index && (o.matrixWorld.equals(I) || o.matrixWorld.determinant() < 0)) list.push(o);   // 動く物は位置か回転を持つので除く（Batch の結果は単位行列、写しは反転）
  });

  for (const o of list) {
    o.updateMatrixWorld();
    const g = o.geometry, P = g.attributes.position, N = P.count / 3, W = o.matrixWorld, flip = W.determinant() < 0;
    const oneSide = o.material.side === THREE.FrontSide && !freeCam, keep = [];
    for (let i = 0; i < N; i++) {
      a.fromBufferAttribute(P, 3 * i).applyMatrix4(W); b.fromBufferAttribute(P, 3 * i + 1).applyMatrix4(W); c.fromBufferAttribute(P, 3 * i + 2).applyMatrix4(W);
      n.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a));
      if (oneSide && (flip ? -1 : 1) * n.dot(toCam) < -1e-6 * n.length()) { st.back++; continue; }   // 面に沿う三角形（内積 0）は残す
      if (!walk && fr.planes.some(p => p.distanceToPoint(a) < -1 && p.distanceToPoint(b) < -1 && p.distanceToPoint(c) < -1)) { st.out++; continue; }
      if (flip && !freeCam && !mirrorSeen(a, b, c)) { st.mirror++; continue; }
      keep.push(i);
    }
    st.meshes++; st.before += N; st.after += keep.length;
    if (keep.length === N) continue;
    const ng = new THREE.BufferGeometry();
    for (const [k, attr] of Object.entries(g.attributes)) {
      const s = attr.itemSize, src = attr.array, dst = new src.constructor(keep.length * 3 * s);
      keep.forEach((t, j) => dst.set(src.subarray(t * 3 * s, (t + 1) * 3 * s), j * 3 * s));
      ng.setAttribute(k, new THREE.BufferAttribute(dst, s, attr.normalized));
    }
    o.geometry = ng;   // 写しは元の形を共有しているため、元の形は書き換えない
  }

  // 写しの点から視線を水面の高さまで戻した点が、水か広場の穴の中か。頂点・辺の中点・重心のどれかが入れば残す
  function mirrorSeen(...v) {
    const pts = [...v, v[0].clone().add(v[1]).multiplyScalar(0.5), v[1].clone().add(v[2]).multiplyScalar(0.5), v[2].clone().add(v[0]).multiplyScalar(0.5), v[0].clone().add(v[1]).add(v[2]).divideScalar(3)];
    if (Math.max(v[0].distanceTo(v[1]), v[1].distanceTo(v[2]), v[2].distanceTo(v[0])) > 12) return true;   // 大きな三角形は水をまたぐことがあるので残す
    return pts.some(p => { const t = (WL - p.y) / toCam.y; return seen(p.x + toCam.x * t, p.z + toCam.z * t); });
  }

  st.ms = Math.round(performance.now() - t0);
  return (window.__dopt = st);
}
