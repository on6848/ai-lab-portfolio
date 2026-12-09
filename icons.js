// GitHub Pages 版のカードで使うアイコン（自作の SVG。線の太さ 1.8、色は currentColor で、CSS の .ic が強調色にそろえる）
const P = {
  live: '<path d="M3 12h4l2-6 4 12 2-6h6"/>',                                            // リアルタイム（波形）
  persona: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',         // ペルソナ（人）
  grow: '<path d="M4 20h16M7 16l4-4 3 3 5-6"/><path d="M15 9h4v4"/>',                    // 変わっていく（上向きの線）
  tap: '<path d="M9 11V5a2 2 0 0 1 4 0v6M13 10a2 2 0 0 1 4 0v3M9 11a2 2 0 0 0-4 0v2c0 4 3 8 7 8h1c3 0 5-3 5-6v-2"/>', // 押す
  room: '<path d="M3 21V9l9-6 9 6v12"/><path d="M9 21v-6h6v6"/>',                        // 部屋
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',                                                // チャット
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', // 伏せて公開
  target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>',              // 課題
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>', // 仕組み
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>', // 工夫
  study: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>',           // 研究
  tool: '<path d="M14 6a4 4 0 0 0 5 5l-9 9-3-3 9-9a4 4 0 0 1-2-2z"/>',                   // 道具・技術
  link: '<path d="M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1"/><path d="M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1"/>', // リンク
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',                 // そのほか
};
export const icon = (k, s = 18) => `<svg class="ic" viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[k] || P.info}</svg>`;
// 見出し（アイコン＋短い名詞句）と箇条書きの節
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const section = (k, title, items, raw = false) => `<div class="row sec"><div class="sh">${icon(k)}<b>${esc(title)}</b></div><ul>${items.map(t => `<li>${raw ? t : esc(t)}</li>`).join('')}</ul></div>`;
export const CARD_CSS = `#card .sh{display:flex;align-items:center;gap:6px;font-weight:600;font-size:13px}#card .ic{flex:none;color:#5b5fc7}
#card ul{margin:2px 0 0;padding-left:30px}#card li{margin:1px 0}#card li::marker{color:#9b9edb}
#card .lead{font-size:13px;color:#424242;padding-top:8px}`;
