// 地下重造（決定 0207）：動作的小圖，美術統籌 12-22 做的壹整套（cellar_board/act.webp，壹張 15 格）。深藍底＝壹個人做的，酒紅底＝全隊的
import { h } from "../../core/ui_dom.js";

const ORDER = ["push", "big", "look", "talk", "calm", "cheer", "shove", "rally", "cap", "see", "give", "use", "help", "walk", "end"];
export function crateIcon(k) { const i = Math.max(0, ORDER.indexOf(k)); return h("i", { class: "crate-ico", "aria-hidden": "true", style: { backgroundImage: "url(/cellar_board/act.webp)", backgroundSize: ORDER.length * 100 + "% 100%", backgroundPosition: (100 * i) / (ORDER.length - 1) + "% 0" } }); }
