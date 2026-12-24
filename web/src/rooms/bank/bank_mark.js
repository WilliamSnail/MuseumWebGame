// Yuga Bot 銀行的標誌（12-24，翊文挑的「金庫門」）：行名、等資料的畫面。圖在 web/public/bank/，由 tools/assets/bank_mark.cjs 畫；樣式在 css/rooms/bank/bank_mark.css。
// 要讓一塊變成金屬卡面（漸層、拉絲、刻的門），加上 class「bank-plate」就好，不用另外放圖
import { h } from "../../core/ui_dom.js";

// 行名：英文是畫好的字，念的時候照原本的「Yuga Bot 銀行」
export const bankName = () => h("span", { class: "bank-name", role: "img", "aria-label": "Yuga Bot 銀行" }, h("i"), h("b", null, "銀行"));
// 整頁在等資料：標誌在中間，字在下面。晚壹點點才淡入，很快就好的時候不會閃
export const bankWait = text => h("div", { class: "bank-wait", role: "status" }, h("i", { "aria-hidden": "true" }), h("p", null, text));
