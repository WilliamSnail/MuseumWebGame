// 槓桿留倉（docs/規劃/經濟/槓桿留倉規劃.md；翊文 12-04「槓桿留倉可以開始做了」）的畫面零件：當沖／留倉切換、過夜的說明、確認框那幾行、部位卡的過夜資訊。
// 股票（ui_bank.js）和外匯（bank_fx.js）共用。費率、最多幾倍都讀伺服器給的。不 import ui_bank.js（不准繞圈）：頁籤零件由呼叫的檔傳進來（seg）。
import { h } from "../../core/ui_dom.js";

const fmt = n => Number(n || 0).toLocaleString("en-US");
export const nightFee = (base, pct) => Math.ceil(Math.max(0, base) * (+pct || 0) / 100); // 壹晚的過夜費（約）

// 切換＋留倉時的三句話。rates ＝ 寫費率的那壹段字
export function holdPick(seg, on, pick, rates) {
  return h("div", { class: "bank-hold-pick" },
    seg([["day", "當沖"], ["hold", "留倉"]], on ? "hold" : "day", k => pick(k === "hold"), "kind bk-kinds bank-hold-tabs"),
    on ? h("ul", { class: "bank-hold-note" },
      h("li", null, "不會收盤自動平倉。"),
      h("li", null, `每晚收過夜費（${rates}，週末算 3 晚）。`),
      h("li", { class: "warn" }, "開盤跳空可能賠超過保證金，超過的記成借款。")) : null);
}
// 確認框多的幾行
export const holdLines = (rates, fee, m = fmt) => [["倉別", "留倉：不會收盤自動平倉", "warn"],
  ["過夜費", `每晚${fee ? `約 ${m(fee)}` : "收"}（${rates}），週末算 3 晚`],
  ["跳空", "開盤跳空可能賠超過保證金，超過的記成借款", "warn"]];
export const holdTag = () => h("i", { class: "bank-hold-tag" }, "留倉");
export const holdInfo = (p, m = fmt) => h("p", { class: "bank-hold-info" }, h("span", null, "已過 ", h("b", null, `${p.nights || 0} 晚`)), h("span", null, "過夜費合計 ", h("b", null, m(p.nightFee))));
