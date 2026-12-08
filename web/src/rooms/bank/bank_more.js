// 銀行頁籤在手機直拿收進「更多」（翊文 12-07 選 A）：選單從下面升起，分三組。電腦十個全排。
import { closeOnOutside, miniLayer } from "../../core/ui_core.js";
import { btn, h } from "../../core/ui_dom.js";
export const SUB_TAB = new Set(["report", "flow", "fxa", "loan", "bond", "auction"]);
const MORE_GROUPS = [["投資", ["fxa"]], ["存借", ["loan", "bond"]], ["帳務", ["report", "flow", "auction"]]];
export function moreSheet(list, tab, pick, offOf, iconOf) {
  const m = miniLayer("更多", ""); m.layer.classList.add("bank-more-layer"); m.card.classList.add("bank-more"); m.card.querySelector(".sub").remove();
  const names = new Map(list);
  for (const [g, ids] of MORE_GROUPS) {
    const have = ids.filter(id => names.has(id)); if (!have.length) continue;
    m.card.append(h("p", { class: "bank-more-g" }, g), h("div", { class: "bank-more-row" }, have.map(id => h("button", { type: "button", class: "bank-btn bank-more-btn" + (id === tab ? " on" : "") + (offOf(id) ? " off" : ""), onClick: () => { m.close(); pick(id); } }, h("span", { class: "bank-ti", html: iconOf[id] }), names.get(id)))));
  }
  m.card.append(btn("關起來", () => m.close(), "bank-btn small bank-more-close"));
  closeOnOutside(m);
}
