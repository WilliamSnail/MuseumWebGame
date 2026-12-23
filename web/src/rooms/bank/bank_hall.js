// 銀行的背景更新：新資料換上去時留住正在看的那壹支；按鈕會用到的東西寫成指紋，給 quiet_patch.js 判斷要不要換新（12-23）
import { todayStr } from "../../../../shared/core/logic.js";
import { stamp } from "../../core/quiet_patch.js";
import { UI } from "../../core/ui_dom.js";
import { tradeMode } from "./bank_amount.js";
import { isWide } from "./bank_save.js";
import { sellBack } from "./bank_usd.js";

// UI.bankStock 記的是「清單裡第幾支」。新資料多壹支、少壹支、換順序，要跟著移，不然正在看的會跳成別支。
// 切到基金帳戶時，自己錢包的那個數字暫時放在 bankStockOther（bank_copy.js）
export function putHall(neu) {
  const key = UI.bankLead ? "bankStockOther" : "bankStock", list = v => (v && v.stocks && v.stocks.list) || [], was = list(UI.bankHall)[UI[key] || 0];
  UI.bankHall = neu; UI.bankAt = Date.now();
  const i = was ? list(neu).findIndex(s => s.id === was.id) : -1;
  if (i >= 0 && i !== (UI[key] || 0)) UI[key] = i;
}
// 指紋：伺服器給的全部、基金的全部、銀行自己記的狀態、日子、版型、記在瀏覽器裡的兩個選擇。寧可多放
const MINE = /^(bank|fund|fx|home|cash|loan|save|bond|us|stock)/, NOT = new Set(["bankHall", "bankAt", "bankSeenAt", "bankLoading", "stockHist", "fxChart"]); // NOT：已經放了，或只是「什麼時候拿的」（走勢圖的資料畫得出來，比長相就夠）
export const bankStamp = v => stamp([v, UI.copy && UI.copy.r, Object.keys(UI).filter(k => MINE.test(k) && !NOT.has(k)).sort().map(k => [k, UI[k]]), todayStr(), isWide(), window.innerWidth < 760, tradeMode({ kind: "out" }), sellBack()]);
