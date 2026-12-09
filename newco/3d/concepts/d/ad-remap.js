// 配色の置き換え：代表が承認した第 2 版（黄みなしの白。2026-12-07）。既定で有効（?ad=0 で無効）。描いた後の材質の色を共通パレット（palette.js の AD）へ寄せる。修正前後の比較画像を作るための仮の処理。
// 承認の後は、色の正本（gen_interior.mjs・kit.js・plan-di.js）を AD の値に書き換え、この処理は外す。
// 規則：無彩色は明るさでベース 4 色へ。有彩色は色相で分類し、大きい面（半径 1.2 m 超）はサブカラー、小さい面はアクセントカラーへ。
//   キャラクター（研究員・AI）の色は決まっているので一切変えない（life の下と、plan-di.js が記録した頂点の範囲 userData.keep）。
//   発光する面、暗い画面（明度 0.25 未満）、小さい赤（安全表示・警告。半径 0.35 m 以下）は変えない。
import { AD } from './palette.js';
export function adRemap(THREE, scene) {
  const SR = THREE.SRGBColorSpace, C = h => new THREE.Color(h), B = AD.base, S = AD.sub, A = AD.accent, hsl = { h: 0, s: 0, l: 0 }, tmp = { h: 0, s: 0, l: 0 }, done = new Map(), vdone = new WeakSet(); let n = 0;
  const shade = (hex, l) => { const c = C(hex); c.getHSL(tmp, SR); return c.setHSL(tmp.h, tmp.s, Math.min(0.97, Math.max(0.3, tmp.l + (l - 0.62) * 0.35)), SR); };   // 元の明暗の差を 35 % だけ残す
  const pick = (c, big, flat, heur = !big && !flat) => { c.getHSL(hsl, SR); const { s, l } = hsl, h = hsl.h * 360;   // heur：色相でキャラクターの色を見分けて除く（頂点の範囲の記録が無い小さい部品だけ） const { s, l } = hsl, h = hsl.h * 360;
    if (l < 0.25) return null;
    if (heur && h >= 8 && h < 26 && s > 0.5 && l > 0.55 && l < 0.82) return null;      // 研究員の体の色（キャラクター固有色）は変えない
    if (heur && h >= 200 && h < 228 && s > 0.68 && l < 0.62) return null;              // 研究員の帽子の青（キャラクター固有色）
    if (h >= 110 && h < 170 && s > 0.55 && l < 0.6) return null;                // 誘導灯などの安全表示の緑は変えない
    const warm = h < 75 || h >= 330;
    if (l > 0.86) return C(l > 0.93 ? B.white : warm ? B.white : B.lightGrey);   // 明るい面（壁・梁・柱・机の天板・床）は、色みがあっても無彩色の白へ。黄み（クリーム）を残さない
    if (s < 0.13) return l > 0.9 ? C(B.white) : l > 0.82 ? C(B.lightGrey) : l > 0.68 ? C(B.silver) : l > 0.45 ? shade(S.greige, l + 0.1) : null;
    if (flat) return h >= 15 && h < 48 && s > 0.28 && s < 0.62 && l < 0.74 ? shade(S.wood, 0.72) : warm ? C(B.white) : h >= 75 && h < 170 ? C(B.lightGrey).lerp(C(S.sage), 0.2) : C(B.lightGrey).lerp(C(S.paleBlue), 0.2);   // 床：白・ライトグレー・明るい木。黄みの床にしない
    if (h >= 15 && h < 48 && s < 0.7) return shade(S.wood, l);                                   // 木
    if (h >= 48 && h < 75 || (h >= 15 && h < 48)) return big ? C(B.white) : shade(A.gold, l);    // 黄・橙
    if (h >= 75 && h < 170) return big ? shade(S.sage, l) : shade(A.green, l);
    if (h >= 170 && h < 262) return big ? shade(S.paleBlue, l) : shade(A.blue, l);
    if (h >= 262 && h < 330) return big ? shade(S.greige, l) : shade(A.blue, l);                 // 紫はパレットに無い
    return big ? shade(S.greige, l) : shade(A.coral, l);                                         // 赤・桃
  };
  const v = new THREE.Vector3(), tmpS = new THREE.Vector3();
  scene.traverse(o => { if (!o.isMesh || !o.material) return; for (let p = o; p; p = p.parent) if (p.name === 'life' || /^sky-/.test(p.name)) return;
    o.geometry.boundingBox || o.geometry.computeBoundingBox(); o.geometry.boundingBox.getSize(v); o.getWorldScale(tmpS); v.multiply(tmpS);
    const big = Math.max(v.x, v.z) > 2.4 || v.y > 2.4, flat = v.y < 0.25 && v.x * v.z > 9, tiny = Math.max(v.x, v.y, v.z) < 0.7;
    const ms = Array.isArray(o.material) ? o.material : [o.material], out = ms.map(m => { if (!m.color || m.userData.ad || m.emissive?.getHex?.() || m.isMeshBasicMaterial && m.toneMapped === false) return m;
      const key = m.uuid + (flat ? 'f' : big ? 'b' : 's'); if (done.has(key)) return done.get(key);
      m.color.getHSL(hsl, SR); const red = (hsl.h * 360 < 12 || hsl.h * 360 > 345) && hsl.s > 0.6;
      const c = red && tiny ? null : pick(m.color, big, flat); let r = m; if (c) { r = m.clone(); r.color.copy(c); r.userData.ad = true; n++; } done.set(key, r); return r; });
    o.material = Array.isArray(o.material) ? out : out[0];
    // 頂点の色でまとめて描いた家具（kit.js がまとめた形）：色ごとに 1 回だけ変換して書き戻す。大きさが分からないため、床の形以外はサブカラーへ寄せる
    const ca = o.geometry.attributes.color; if (ca && !vdone.has(o.geometry) && !o.geometry.userData.adDone) { vdone.add(o.geometry); o.geometry.userData.adDone = true;   // adDone：2 回目以降の呼び出しでは変換しない。plan-di.js の照明が変換後の色を写し取って部屋ごとの係数を掛けた後に、もう一度寄せると係数が消えていた（2026-12-08）
      const cc = new THREE.Color(), cache = new Map();
      const keep = [...(o.geometry.userData.keep || [])].sort((a, b) => a[0] - b[0]); let ki = 0;   // キャラクター（研究員・AI）の頂点は変えない。色を変えるのは建築とインテリアだけ（代表の指示 2026-12-07）
      for (let i = 0; i < ca.count; i++) { while (ki < keep.length && i >= keep[ki][1]) ki++; if (ki < keep.length && i >= keep[ki][0]) continue; const r = ca.getX(i), g = ca.getY(i), b = ca.getZ(i), k = ((r * 255) << 16 | (g * 255) << 8 | (b * 255)) >>> 0; let t = cache.get(k);
        if (t === undefined) { const conv = (r, g, b) => { cc.setRGB(r, g, b); cc.getHSL(hsl, SR); const red = (hsl.h * 360 < 12 || hsl.h * 360 > 345) && hsl.s > 0.75 && hsl.l < 0.6; const u = red ? null : pick(cc, hsl.s < 0.45 || hsl.l > 0.7 || hsl.s > 0.8, flat, false); return u ? [u.r, u.g, u.b] : null; };
          t = conv(r, g, b); for (let j = 0; j < 2 && t; j++) t = conv(...t) || t;   // 以前は画面が 3 回呼んで 3 回寄せていた。adDone で 1 回にしたため、同じ結果になるようここで 3 回まで寄せる
          cache.set(k, t); if (t) n++; }
        if (t) ca.setXYZ(i, t[0], t[1], t[2]); }
      ca.needsUpdate = true; } });
  return n;
}
