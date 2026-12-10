// 銀行頁籤在手機直拿收進「更多」（翊文 12-07 選 A）：選單從下面升起，分三組。電腦十個全排。
// 手機列上放四個：外資帳戶開著是 股票、外匯、外資帳戶、基金，存款收進「更多」的「存借」（翊文 12-08：「外資帳戶不在頁籤列上，要處理」；
//   玩家平倉拿回的美金在外資帳戶，手機要按「更多」才看得到）；外資帳戶沒開是 股票、外匯、基金、存款。
import { closeOnOutside, miniLayer } from "../../core/ui_core.js";
import { btn, h } from "../../core/ui_dom.js";
export const subTabs = fxa => new Set(["report", "flow", fxa ? "save" : "fxa", "loan", "bond", "auction"]); // 收進「更多」的；fxa：外資帳戶開著沒
export const SIDE_GROUPS = { report: "總覽與帳務", stock: "市場交易", save: "存貸與債券" }; // 電腦側欄的分組標題，放在那一組第壹個頁籤前面（12-10）
const MORE_GROUPS = [["投資", ["fxa"]], ["存借", ["save", "loan", "bond"]], ["帳務", ["report", "flow", "auction"]]];
export function moreSheet(list, tab, pick, offOf, iconOf, sub) {
  const m = miniLayer("更多", ""); m.layer.classList.add("bank-more-layer"); m.card.classList.add("bank-more"); m.card.querySelector(".sub").remove();
  const names = new Map(list.filter(([id]) => sub.has(id))); // 已經在列上的不重複放
  for (const [g, ids] of MORE_GROUPS) {
    const have = ids.filter(id => names.has(id)); if (!have.length) continue;
    m.card.append(h("p", { class: "bank-more-g" }, g), h("div", { class: "bank-more-row" }, have.map(id => h("button", { type: "button", class: "bank-btn bank-more-btn" + (id === tab ? " on" : "") + (offOf(id) ? " off" : ""), onClick: () => { m.close(); pick(id); } }, h("span", { class: "bank-ti", html: iconOf[id] }), names.get(id)))));
  }
  m.card.append(btn("關起來", () => m.close(), "bank-btn small bank-more-close"));
  closeOnOutside(m);
}
