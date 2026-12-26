// ================================================================
//  德州賭神版的開幕禮卡（翊文 12-26；決定 0272）：第壹次拿到時跳出來壹次，寫拿到什麼、在哪裡用。
//    giftCard(list, close)   list：[{ k, name, icon(), say(), n }]，欄位跟 holdem_items_ui.js 的 ITEMS 壹樣，n 是這次送幾次；按「收下」叫 close()
//  這裡只畫，不送出、不判斷拿過沒有。放進牌桌的 surface 就會蓋住整張桌子。樣式在 holdem_gift.css（前綴 hdg-）。
// ================================================================
import { btn, h } from "../../core/ui_dom.js";

const many = ({ k, n }) => (k === "ring" ? "壹枚" : `${n} ${k === "ink" ? "瓶" : "次"}`);

export function holdemGiftCard(list, close, head) {
  const { title = "開幕禮", say = "" } = head || {};
  const ok = btn("收下", close, "primary");
  const rows = list.map((it, i) => h("li", { style: `--i:${i}` }, h("i", null, it.icon()), h("span", null, h("b", null, it.name), h("small", null, it.gift || it.say()[0])), h("em", null, many(it))));
  const el = h("div", { class: "hdg", role: "dialog", "aria-modal": "true", "aria-label": title }, h("div", { class: "hdg-card" }, h("h3", null, title), h("p", null, say || "賭神版開張，這些送你"), h("ul", null, rows), h("p", { class: "hdg-where" }, "開賭神版的桌就能用"), ok));
  requestAnimationFrame(() => ok.isConnected && ok.focus({ preventScroll: true }));
  return el;
}
