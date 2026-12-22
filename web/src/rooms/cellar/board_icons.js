// 地下重造（決定 0207）：動作的小圖。現成的彩色圖（cellar_fight/act、act-team、move、map-mark）先用；
// 撞開、說話、遞給、扶起、看看還沒有彩色的，先用線稿，美術統籌重畫好以後把那壹行換成 [圖, 第幾格, 共幾格]。
import { h } from "../../core/ui_dom.js";

const SHEET = { push: ["act", 0, 6], look: ["act", 1, 6], calm: ["act", 2, 6], rally: ["act-team", 0, 5], cheer: ["act-team", 1, 5], big: ["act-team", 2, 5], cap: ["move", 0, 16], use: ["map-mark", 4, 6] };
const LINE = {
  shove: '<path d="M3 8v16M7 16h9M12 11l5 5-5 5"/><path d="M20 9l8 2v11l-8 2z"/><path d="M29.500 5l-2 2M30 16h-1.500"/>',
  talk: '<path d="M4 6h24v15H15l-7 6v-6H4z"/><path d="M10 13.500h.01M16 13.500h.01M22 13.500h.01" stroke-width="3.500"/>',
  give: '<path d="M3 21h7l5 4h7l7-6"/><path d="M11 21l4-3h6"/><rect x="13" y="5" width="11" height="8" rx="1"/><path d="M18.500 5v8"/>',
  help: '<circle cx="21" cy="9" r="3.500"/><path d="M4 27h24M9 27c0-6 4-9 9-9l5 3"/><path d="M7 15l4-5M7 15l-.5-5.500M7 15l5.500-.5"/>',
  see: '<path d="M3 16c4-6.500 8.500-9 13-9s9 2.500 13 9c-4 6.500-8.500 9-13 9s-9-2.500-13-9z"/><circle cx="16" cy="16" r="4"/>',
};
export function crateIcon(k) {
  const s = SHEET[k]; if (!s) return h("i", { class: "crate-ico line", "aria-hidden": "true", html: `<svg viewBox="0 0 32 32">${LINE[k] || ""}</svg>` });
  return h("i", { class: "crate-ico", "aria-hidden": "true", style: { backgroundImage: `url(/cellar_fight/${s[0]}.webp)`, backgroundSize: `${s[2] * 100}% 100%`, backgroundPosition: `${(100 * s[1]) / (s[2] - 1)}% 0` } });
}
