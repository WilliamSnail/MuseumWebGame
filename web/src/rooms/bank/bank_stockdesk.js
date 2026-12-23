// 股票頁電腦版（翊文 12-11 照參考圖）：上面壹條標題列（一般股／集團股、行情與下單／持倉與紀錄），下面左邊行情清單、右邊個股大卡；
// 持倉、部位、掛單、紀錄收在第二個分頁。手機不走這裡。不 import ui_bank.js（不准繞圈）：各塊畫好的東西由 ui_bank.js 傳進來。
import { UI, h } from "../../core/ui_dom.js";
import { rerender } from "../../core/ui_core.js";
import { shell } from "../../core/quiet_patch.js";

export function stockDesk({ grpsw, market, stack, hold, fund, trades, listTitle, keepSub }) { // listTitle、keepSub：集團股用（清單標題旁留集團指數）
  const pos = UI.bankDV === "pos";
  const [card, ...rest] = [...stack.children]; // 第壹塊是個股大卡，後面是欠款、部位、掛單、紀錄
  const n = trades ? trades.length : 0;
  const view = h("div", { class: "bank-segs kind bank-stk-view", role: "tablist", "aria-label": "股票分頁" }, [["trade", "行情與下單"], ["pos", `持倉・部位・紀錄${n ? `（${n}）` : ""}`]].map(([id, name]) => {
    const on = (id === "pos") === pos;
    return h("button", { type: "button", role: "tab", "aria-selected": String(on), class: "bank-seg" + (on ? " on" : ""), onClick: () => { UI.bankDV = id; rerender(); } }, name);
  }));
  // 清單照參考圖叫「股市行情總覽」；手續費和卡片下面的長說明收進「說明與手續費」，行情和下單壹屏看完
  const title = market.querySelector(".bank-ph b"), fee = market.querySelector(".bank-ph small");
  const feeText = fee && !keepSub ? fee.textContent : "";
  if (title) title.textContent = listTitle || "股市行情總覽";
  if (fee && !keepSub) fee.textContent = "點擊切換個股";
  const notes = card ? [...card.children].filter(c => c.matches(".bank-hint, .bank-realline, .bank-divline, .bank-stale")) : [];
  if (card && !fund) card.append(h("details", { class: "bank-fold bank-stk-notes", open: UI.bankStkNotes ? true : null, onToggle: e => { UI.bankStkNotes = e.target.open; } },
    h("summary", null, h("b", null, "說明與手續費"), h("span", null, "點開 ▾")), notes, feeText ? h("p", { class: "bank-hint" }, feeText) : null));
  const head = h("div", { class: "bank-stk-head" }, h("h2", null, "股票交易"), grpsw || null, view);
  const body = pos
    ? h("div", { class: "bank-stk-body pos" }, shell(h("div", { class: "bank-stk-col bank-stack" }, hold(), rest.slice(0, -1)), "pos"), shell(h("div", { class: "bank-stk-col bank-stack" }, rest.slice(-1)), "trades"))
    : h("div", { class: "bank-stk-body" }, shell(h("div", { class: "bank-stk-col bank-stk-list" }, market), "list"), shell(h("div", { class: "bank-stk-col bank-stack" }, fund || card), "card"));
  return shell(h("div", { class: "bank-stk bank-cols stocks", dataset: { trade: stack.dataset.trade || "spot" } }, head, shell(body, "body")), "desk"); // 會捲的兩欄是外框，背景更新時留著，捲動不會斷
}
