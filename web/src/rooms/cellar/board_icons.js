// 地下重造（決定 0207）：動作的小圖，美術統籌 12-22 做的壹整套（cellar_board/act.webp，壹張 15 格）。深藍底＝壹個人做的，酒紅底＝全隊的
import { h } from "../../core/ui_dom.js";

const ORDER = ["push", "big", "look", "talk", "calm", "cheer", "shove", "rally", "cap", "see", "give", "use", "help", "walk", "end"];
export function crateIcon(k) { const i = Math.max(0, ORDER.indexOf(k)); return h("i", { class: "crate-ico", "aria-hidden": "true", style: { backgroundImage: "url(/cellar_board/act.webp)", backgroundSize: ORDER.length * 100 + "% 100%", backgroundPosition: (100 * i) / (ORDER.length - 1) + "% 0" } }); }
// 牠下壹招的樣子（上面那條、頭上）：線稿，跟出招的動作同壹個意思
const HIT = { pounce: '<path d="M9 5C8 13 6 20 3 27M17 5c-1 8-3 15-6 22M25 5c-1 8-3 15-6 22"/>', topple: '<path d="M4 27h24M6 27v-8h8v8M12 17l7-4 4 7-7 4zM20 9l6-5 4 6-6 5z"/>', line: '<path d="M3 16h23M18 8l8 8-8 8M3 9h7M3 23h7"/>', ring: '<path d="M27 16a11 11 0 1 1-4-8.500M27 4v7h-7"/>', stare: '<path d="M3 16c4-6.500 8.500-9 13-9s9 2.500 13 9c-4 6.500-8.500 9-13 9s-9-2.500-13-9z"/><circle cx="16" cy="16" r="4"/>' };
export const hitIcon = k => h("i", { class: "crate-hiti", "aria-hidden": "true", html: `<svg viewBox="0 0 32 32">${HIT[k] || HIT.pounce}</svg>` });
