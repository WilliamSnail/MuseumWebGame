// Yuga Bot 銀行的標誌（12-25，翊文挑的 A「鈔票紋」）：行名、載入中的畫面。圖在 web/public/bank/，由 tools/assets/bank_mark.cjs 畫；樣式在 css/rooms/bank/bank_mark.css。
// 要讓壹塊變成金屬卡面（漸層、拉絲、大大的 Y），加上 class「bank-plate」就好，不用另外放圖。大的那張再放 bankChip()
import { h } from "../../core/ui_dom.js";
import { yLines, Y_R } from "./bank_y.js";

// 行名：圖上是 yuga bot bank，念的時候照原本的「Yuga Bot 銀行」
export const bankName = () => h("span", { class: "bank-name", role: "img", "aria-label": "Yuga Bot 銀行" });
export const bankChip = () => h("i", { class: "bank-chip", "aria-hidden": "true" });
// 載入中：壹張放大的卡面。標誌的線從中間的 Y 往外壹條壹條畫出來，畫完輪流亮，資料來了才換掉。晚壹點點才淡入，很快就好的時候不會閃
const drawn = () => { const { w, arm, vee } = yLines(), at = (l, c, n) => `<path class="${c}" pathLength="1" style="--k:${l.k + n}" d="${l.d}"/>`;
  return `<svg viewBox="${-Y_R} ${-Y_R} ${2 * Y_R} ${2 * Y_R}" fill="none" stroke="currentColor" stroke-width="${w}"><clipPath id="bank-y-cut"><circle r="${Y_R}"/></clipPath><g clip-path="url(#bank-y-cut)">${arm.map(l => at(l, "arm", 0)).join("")}${vee.map(l => at(l, "vee", 0)).join("")}</g></svg>`; };
export const bankWait = text => h("div", { class: "bank-wait bank-plate", role: "status" }, h("i", { class: "bank-wait-y", "aria-hidden": "true", html: drawn() }), bankName(), h("i", { class: "bank-wait-bar", "aria-hidden": "true" }), h("p", null, text));
