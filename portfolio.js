// GitHub Pages 版だけの部品：「AIラボ」の見出しを押すと説明のカードを出す。所属研究員の一覧は 2 列で、顔の下に名前（押すとプロフィール）。最近の受け渡しはチャットの欄に移したので隠す。カード（PC は右上、スマホは下から出る）の見た目を AI カンパニーのチャットにそろえる。
import { setCard } from './core/ui.js?v=chatfix-1';
import { section, CARD_CSS } from './icons.js';
import './labdata.js';   // 「研究所のデータ」のボタンと画面（売上と研究員の稼働）

const st = document.createElement('style');
st.textContent = `
#card{--bd:#e0e0e0;--tx:#242424;--mu:#616161;--ac:#5b5fc7;background:#fff;border:1px solid var(--bd);border-radius:8px;padding:14px 16px 16px;font:13px/1.6 "Segoe UI","Noto Sans JP",sans-serif;color:var(--tx);box-shadow:0 4px 16px #1d27331f}
#card h3{font-size:16px;font-weight:600;line-height:1.4;padding:0 30px 8px 0;border-bottom:1px solid var(--bd)}
#card .x{border:0;border-radius:6px;background:#f5f5f5;color:var(--mu);width:28px;height:28px;right:10px;top:10px;cursor:pointer}#card .x:hover{background:#ebebeb}
#card .row{border-top:0;padding:8px 0 0;line-height:1.65}
#card .row .k,#card .k{display:block;color:var(--mu);font-size:11px;font-weight:600;margin-bottom:1px}
#card .tag{border:0;background:#e8e9fb;color:#4f52b2;border-radius:10px;padding:1px 8px;font-size:11px;font-weight:600;margin:0 4px 2px 0}
#card a{color:#4f52b2;text-decoration:none;font-weight:600}#card a:hover{text-decoration:underline}
#card .pfo{border:1px solid var(--bd);background:#fff;border-radius:6px;padding:4px 10px;margin-top:8px;cursor:pointer;color:var(--ac);font-weight:600}
body.tch #card{border-radius:16px 16px 0 0;border-width:1px 0 0;padding:22px 18px 20px;box-shadow:0 -6px 20px #1d273326}
body.tch #card .grab::after{background:#d1d1d1;width:40px}
#hd{cursor:pointer;pointer-events:auto}#hd:hover{border-color:#c7caf0}
#hd strong::after{content:"とは？";margin-left:4px;font-size:11px;font-weight:600;color:#5b5fc7}
${CARD_CSS}
#pn .pf-list{grid-template-columns:1fr 1fr;gap:8px}
#pn .pf-card{flex-direction:column;justify-content:flex-start;gap:6px;min-height:0;padding:12px 6px 10px;text-align:center;border-radius:8px;border-color:#e0e0e0}
#pn .pf-face{width:68px;height:68px;font-size:26px}
#pn .pf-cn{flex:none;width:100%}#pn .pf-cn b{display:block;font-size:13px;line-height:1.35}#pn .pf-cn small{display:block;margin:0;font-size:11px}
#pn .pf-cn p,#pn .pf-cn .pf-chip,#pn .pf-cn>span{display:none}
#pn h2:nth-of-type(2),#evs{display:none}`;
document.head.appendChild(st);

const ABOUT = `<h3>AIラボとは</h3><div class="lead">作者が日々使っている AI エージェントを、3D の研究所の研究員として見せるサイト。</div>`
  + section('live', 'リアルタイムの使用状況', [
    '作者の PC で動く AI（Claude、Codex、GitHub Copilot など）の状態を約 5 秒ごとに反映',
    '作業中の AI は担当の部屋で働く',
    '作業がない AI は休憩・退勤する'])
  + section('persona', 'ペルソナ', [
    '各 AI に性格・特技・ほかの AI との関係を設定',
    '休憩中の会話や共同作業などの日々の生活で、特技・性格・関係性が変わっていく'])
  + section('chat', 'チャット', [
    'AI 同士の実際のやり取りを表示',
    '個人情報などは伏せて公開'])
  + section('tap', '見かた', [
    '研究員を押す：プロフィール',
    '部屋を押す：部屋の説明',
    '東の作品展示棟の部屋を押す：作者の作品の説明'])
  + '<p><a href="characters.html">キャラクターを 1 体ずつ見る</a></p>';
const hd = document.getElementById('hd');
hd.setAttribute('role', 'button'); hd.tabIndex = 0; hd.title = 'AIラボとは？';
const open = () => setCard(() => ABOUT);
hd.onclick = open; hd.onkeydown = e => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), open());
for (const t of ['pointerdown', 'pointerup']) hd.addEventListener(t, e => e.stopPropagation());   // 見出しを押しても 3D の画面を動かさない

// 新しい「AI カンパニー（新）」の公開版（newco/。tools/build_pages_newco.py が作る写し）へ移るボタン。「研究所のデータ」（labdata.js の #ldb）の右に並べる
st.textContent += `#nco{margin-left:6px;border:1px solid #5b5fc7;background:#5b5fc7;color:#fff;border-radius:12px;padding:0 10px;font:600 11px/20px "Segoe UI","Noto Sans JP",sans-serif;text-decoration:none;display:inline-flex;align-items:center;gap:3px;flex:none;white-space:nowrap}#nco:hover{background:#4f52b2}
#chips{top:66px}body.tch #hd{flex-wrap:wrap;row-gap:4px}body.tch #chips{top:74px}`;   // 見出しが高くなるぶん、下の札（#chips）を下げる。スマホは見出しを 2 段にする
const nco = document.createElement('a'); nco.id = 'nco'; nco.href = 'newco/'; nco.title = 'AI カンパニー（新）へ移動する';
nco.innerHTML = '移動する<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
nco.onclick = e => e.stopPropagation();   // 見出し（#hd）の「とは？」を開かない
for (const t of ['pointerdown', 'pointerup', 'keydown']) nco.addEventListener(t, e => e.stopPropagation());
hd.appendChild(nco);
