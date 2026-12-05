// 美股下單的付法（docs/規劃/經濟/外資帳戶規劃.md 3.3、第八節）：用美金付／用籌碼付、「賣了換回籌碼」。
// 版面草稿：還沒接到美股下單。數值平衡定好介面後接上。不 import ui_bank.js：頁籤零件由呼叫的檔傳進來（seg）。
import { rerender } from "../../core/ui_core.js";
import { h } from "../../core/ui_dom.js";
import { unitRow } from "./bank_ticket.js";

const KEY = "bank.usSellBack"; // 記住上次「賣了換回籌碼」的選擇
export const sellBack = () => { try { return localStorage.getItem(KEY) === "1"; } catch (e) { return false; } };
const setSellBack = on => { try { localStorage.setItem(KEY, on ? "1" : "0"); } catch (e) { /* 記不住就算了 */ } };
const usd = cents => `US$ ${((Number(cents) || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmt = n => Math.round(Number(n) || 0).toLocaleString("en-US");

// 美股價：大字美金、小字約多少籌碼
export const usPrice = (cents, twdRate) => h("span", { class: "bank-fxa-usprice" }, h("b", null, usd(cents)), twdRate > 0 ? h("small", null, `約 ${fmt(cents / 100 * twdRate)} 籌碼`) : null);

// 買：先選用什麼付。o = { pay:"usd"|"twd", onPay, usdBal（美分）, cash }
export function payPick(seg, o) {
  const usdPay = o.pay === "usd";
  return h("div", { class: "bank-fxa-pay" },
    h("p", { class: "bk-label" }, "用什麼付"),
    unitRow(seg([["usd", [h("b", null, "用美金付"), h("small", null, usd(o.usdBal))]], ["twd", [h("b", null, "用籌碼付"), h("small", null, `${fmt(o.cash)} 籌碼`)]]], o.pay, o.onPay, "unit")),
    h("p", { class: "bank-fx-note" }, usdPay ? "馬上成交。" : "先排隊換匯，下一分鐘的新匯率換好就買，大約 1～2 分鐘。多的退回，不夠就少買。"));
}
// 賣：開關
export function sellBackRow() {
  const on = sellBack();
  return h("div", { class: "bank-fxa-pay" },
    h("label", { class: "bank-check" }, h("input", { type: "checkbox", checked: on ? "" : null, onChange: e => { setSellBack(e.target.checked); rerender(); } }), "賣了換回籌碼"),
    h("p", { class: "bank-fx-note" }, on ? "股票馬上賣成美金，再排隊換回籌碼（收壹次價差）。" : "賣到的美金留在外資帳戶。"));
}
