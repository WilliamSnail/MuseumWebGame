// 銀行「金流」頁籤（翊文 12-11 照參考圖）：自己錢包近 7 天的收支帳本。資料 bankHall.cashflow＝{ since, list: [{ t, d, k, i, o, n }] }（shared/casino/cashflow.js 記的）。
// 電腦：上面三張合計卡，下面左邊明細（可只看收入、支出）、右邊收支結構。手機：壹張淨額卡、篩選、明細。
// 不 import ui_bank.js（不准繞圈）：面板由 ui_bank.js 傳進來。
import { UI, h } from "../../core/ui_dom.js";
import { rerender } from "../../core/ui_core.js";
import { isWide } from "./bank_save.js";

const fmt = n => Number(n).toLocaleString("en-US");
const sign = n => (n > 0 ? "+" : n < 0 ? "−" : "") + fmt(Math.abs(n));
const tone = n => (n > 0 ? "up" : n < 0 ? "down" : "");
// 類別的名字：k 是「動作」或「動作:做法」（伺服器記的），或自動結算的代號
const NAMES = {
  deal: "21 點", relief: "Yuga 的救濟", borrow: "向銀行借款", repay: "還借款", loanSplit: "借款分期", signWeek: "全簽到贈籌碼", pack: "大禮包", buy: "餐車", ringBuy: "精品部的戒指、手錶", truckItem: "精品部的道具", peddler: "兜售的眼鏡", metaBuy: "精品部的元宇宙眼鏡", metaAsk: "元宇宙眼鏡問壹次", exchange: "兌換", job: "打工", wheel: "轉盤", miscount: "點錯鈔", race: "賽馬",
  taskChips: "任務獎勵", tickets: "參觀者門票", giver: "交代人", cellarFind: "地下撿到", cellarDive: "海底撈到", coopGift: "壹起下去的活動", donate: "贊助直播", open: "進賭場", advisor: "還款專員",
  "bank:put": "存進活存", "bank:take": "活存領回", "bank:term": "開定存", "bank:bond": "買館債", "bank:break": "定存解約", "bank:bondRedeem": "館債憑證兌回",
  "stock:buy": "買股票", "stock:buyAmt": "買股票", "stock:sell": "賣股票", "stock:sellAmt": "賣股票", "stock:sellDebt": "賣股還債", "stock:open": "槓桿開倉", "stock:close": "槓桿平倉", "stock:order": "股票下單", "stock:cancel": "股票撤單", stock: "股票",
  fx: "外匯", fxm: "外匯保證金", fxa: "外資帳戶", workStart: "地下打工", workEnd: "地下打工", workCheer: "地下打工", workMeet: "地下打工",
  loan_due: "借款到期扣款", bank_day: "存款利息、定存到期", bond_due: "館債到期", auto_close: "部位自動平倉", fx_auto: "外匯掛單成交", visit: "參觀者消費", dividend: "配息和股數調整",
  copy_auto: "基金跟單結算", fund_auto: "館方基金入帳", order_fill: "股票掛單成交", gift: "文化部資助", other: "其他往來",
};
export const cashName = k => NAMES[k] || NAMES[String(k).split(":")[0]] || "其他往來";
const when = t => new Date(t).toLocaleString("zh-TW", { timeZone: "Asia/Taipei", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
const sum = (list, key) => list.reduce((a, r) => a + r[key], 0);

function row(r) {
  const net = r.i - r.o, extra = [r.n > 1 ? `併了 ${r.n} 次` : "", isWide() && r.i && r.o ? `收 ${fmt(r.i)}・付 ${fmt(r.o)}` : ""].filter(Boolean).join("・");
  return h("li", { class: "bank-cf-row" }, h("div", null, h("b", null, cashName(r.k)), h("small", null, when(r.t) + (extra ? "・" + extra : ""))), h("strong", { class: tone(net) }, sign(net)));
}
function filterBar() {
  const cur = UI.cashFilter || "all";
  return h("div", { class: "bank-cf-filter", role: "tablist", "aria-label": "只看" }, [["all", "全部"], ["in", "收入"], ["out", "支出"]].map(([id, name]) =>
    h("button", { type: "button", role: "tab", "aria-selected": String(id === cur), class: "bk-chip" + (id === cur ? " on" : ""), onClick: () => { UI.cashFilter = id; rerender(); } }, name)));
}
function rows(list) {
  const f = UI.cashFilter || "all", shown = list.filter(r => f === "all" || (f === "in" ? r.i > 0 : r.o > 0));
  return shown.length ? h("ul", { class: "bank-cf-list" }, shown.map(row)) : h("p", { class: "bank-empty" }, "這 7 天沒有這種紀錄。");
}
// 收支結構：每壹類加起來，收入、支出各列最大的 5 類
function shares(list, key, label) {
  const by = {};
  for (const r of list) if (r[key]) by[cashName(r.k)] = (by[cashName(r.k)] || 0) + r[key];
  const top = Object.entries(by).sort((a, b) => b[1] - a[1]).slice(0, 5), total = sum(list, key);
  return h("div", { class: "bank-cf-share " + (key === "i" ? "in" : "out") }, h("h3", null, label),
    top.length ? top.map(([name, n]) => h("div", null, h("p", null, h("span", null, name), h("b", null, `${Math.round(n / total * 100)}%`)), h("i", { style: { width: Math.max(2, n / total * 100) + "%" } }))) : h("p", { class: "bank-empty" }, "沒有"));
}

export function cashPane(v, { panel }) {
  const c = v.cashflow;
  if (!c) return panel("金流", "近 7 天", h("p", { class: "bank-empty" }, "登入之後，這裡會記你錢包的收支。"));
  const list = c.list, inn = sum(list, "i"), out = sum(list, "o"), net = inn - out;
  const note = h("p", { class: "bank-hint" }, `${c.since} 開始記，只留最近 7 天。存進銀行、買股票也算支出（籌碼離開錢包）。`);
  if (!list.length) return panel("金流", "近 7 天", h("p", { class: "bank-empty" }, "還沒有收支。玩壹手、存壹筆，就會記在這裡。"), note);
  if (!isWide()) return h("div", { class: "bank-cf" },
    h("section", { class: "bank-panel bank-cf-net" }, h("span", null, "近 7 天淨現金流"), h("b", { class: tone(net) }, sign(net)),
      h("p", null, h("span", null, "總收入 ", h("em", { class: "up" }, "+" + fmt(inn))), h("span", null, "總支出 ", h("em", { class: "down" }, "−" + fmt(out))))),
    filterBar(), rows(list), note);
  const card = (label, value, cls) => h("section", { class: "bank-panel bank-cf-card" }, h("span", null, label), h("b", { class: cls }, value));
  return h("div", { class: "bank-cf wide" },
    h("div", { class: "bank-cf-cards" }, card("近 7 天總收入", "+" + fmt(inn), "up"), card("近 7 天總支出", "−" + fmt(out), "down"), card("淨現金流", sign(net), tone(net))),
    h("div", { class: "bank-cf-cols" }, panel("收支明細", filterBar(), rows(list)), panel("收支結構", "近 7 天", shares(list, "i", "收入從哪裡來"), shares(list, "o", "支出到哪裡去"), note)));
}
