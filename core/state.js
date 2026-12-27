// lab/core/state.js：モジュールの間で共有し、定義したモジュール以外からも書き換える値。
// ES モジュールの import は読み取り専用のため、別のモジュールから代入する値はここ（lab）に置き、lab.focus のように読み書きする。
// 担当と書き換えの規則は lab/core/OWNERS.md。
export const lab = {
  focus: null,   // 寄っている対象（scene.js の resize・frame が読み、ui.js の focusOn・backAll が書く）
  rectFn: () => ({ x: 0, y: 0, w: innerWidth, h: innerHeight }),   // 3D が見えている領域。ui.js がカードの大きさを引く関数に置き換える
  firstApply: true,   // 最初の apply か（data.js の apply と、ui.js の再生ボタンが書く）
  paused: false,
  alarm: null,   // 危険モード（data.js の見張りが書き、scene.js の frame が読む）：{ kind: 'wsl' | 'portal', last: 最後に応答した時刻（ms） } か null
 
  social: null,   // 生活の会話のモジュール（life-client.js が social.js を読んで書き、lifePose が呼ぶ）   // 一時停止中か（ui.js の再生ボタンが書く）
};
