// 銀行頁籤的併頁（翊文 12-10 照參考圖）：「外匯與外幣」＝外匯（槓桿）＋外資帳戶（現貨）；「存貸與館債」＝存款＋借款＋館債。
//   UI.bankTab 的值照舊（別的檔還是設 "loan"、"fxa"…），只是頁籤列收成壹顆。手機直拿固定六顆：首頁、金流、股票、外匯、基金、存貸；財報、經濟在首頁上面切。
//   拍賣不是這個廳的頁面，不放（翊文 12-10；畫廊本來就進得去）。
import { h } from "../../core/ui_dom.js";
export const NO_TAB = new Set(["fxa", "loan", "bond", "auction"]); // 沒有自己的頁籤
const PHONE_TOP = new Set(["home", "report", "flow"]); // 手機「首頁」頁籤底下的三頁，上面那條切換三頁都有（翊文 12-20：「手機版要一直看的到這三個選項」）
export const homeTab = t => ({ fxa: "fx", loan: "save", bond: "save" })[t] || t; // 這頁掛在哪壹顆頁籤下
export const SIDE_GROUPS = { home: "總覽與帳務", stock: "市場交易", save: "存貸與債券" }; // 電腦側欄的分組標題，放在那一組第壹個頁籤前面
const LABELS = { home: ["投資首頁", "首頁"], fx: ["外匯與外幣", "外匯"], save: ["存貸與館債", "存貸"] };
export const tabLabel = (id, name) => (LABELS[id] ? [h("span", { class: "bank-tl-long" }, LABELS[id][0]), h("span", { class: "bank-tl-short" }, LABELS[id][1])] : [h("span", null, name)]);
// 併頁最上面那一條：頁名＋切換鈕。外資帳戶沒開，外匯頁就不畫
export function pageSwitch(tab, v, offOf, pick, extra) { // extra：頁名那一條右邊要放的東西（外匯頁的約值、信用）
  const home = homeTab(tab);
  const items = home === "save" ? [["save", "存款"], ["loan", "借款"], ["bond", "館債"]]
    : home === "fx" && v.fxa ? [["fxa", "現貨（換匯）"], ["fx", "槓桿（做多、放空）"]]
    : PHONE_TOP.has(home) ? [["home", "首頁"], ["report", "財報"], ["flow", "經濟"]] : null; // 這組只有手機畫（電腦側欄都有）
  if (!items) return null;
  const title = LABELS[home] ? LABELS[home][0] : home === "flow" ? "經濟" : "財報";
  return h("div", { class: "bank-pagehead" + (PHONE_TOP.has(home) ? " phone-only" : "") }, h("h2", { class: "bank-pagehead-t" }, title),
    h("div", { class: "bank-pageseg", role: "tablist", "aria-label": title }, items.map(([id, name]) => h("button", { type: "button", role: "tab", "aria-selected": String(id === tab), class: "bank-pageseg-b" + (id === tab ? " on" : "") + (offOf(id) ? " off" : ""), onClick: () => pick(id) }, name))), extra || null);
}
