// 基金（併帳基金，決定 0182、docs/規劃/經濟/帶單併帳基金規劃.md 第十五節）的名字、風險等級、小檔案、警語、排隊中的單。
// 只畫畫面、不動錢（動作在 bank_copy.js 的 send）。名字格式伺服器有（name、short），舊資料沒有就照暱稱組。
import { btn, h } from "../../core/ui_dom.js";
import { casFundPendWhy } from "../../../../shared/casino/fund.js";
import { prospectusBtn } from "./bank_prospectus.js";

const fmt = n => (n == null ? "—" : Number(n).toLocaleString("en-US"));
const MK = { tw: "台股", us: "美股" };
export const WARN = ["投資壹定有風險，基金投資有賺有賠，申購前應詳閱公開說明書。", "本基金之過去績效不代表未來表現，亦不保證最低之收益。", "本基金無配息，配息來源可能為本金。", "本基金經館長室核准，惟不表示絕無風險。"];

export const fundFull = x => x.name || `主動式 ${x.nick} 避險基金`;
export const fundShort = x => x.short || `${x.nick} 基金`;
// 我持有的基金：新欄位 holds；還沒有就拿舊的 follows 湊（市值 eq、沒有單位）
export const holdsOf = R => (R && R.copy ? R.copy.holds || R.copy.follows || [] : []);
export const fundWorth = f => (f.value != null ? f.value : f.net != null ? f.net : f.eq);
export const pendOf = f => f.pend || [];
export const waitText = w => (w || []).map(m => MK[m] || m).join("、");

// 風險等級 RR4／RR5：資料給 4、5 或 "RR4" 都行
export function riskTag(x) {
  const r = x.risk == null ? "" : String(x.risk).replace(/^RR/i, "");
  return r ? h("i", { class: "bank-fd-risk r" + r, title: r >= 5 ? "RR5：基金裡現在有槓桿單或外匯部位" : "RR4：基金裡現在只有現股" }, `RR${r}`) : null;
}

// 明細最上面的基金小檔案
export function profileBox(x, cfg) {
  const F = cfg.fund || {}, row = (k, v) => h("div", null, h("dt", null, k), h("dd", null, v));
  return h("dl", { class: "bank-fd-prof" },
    row("基金名稱", [fundFull(x), " ", riskTag(x)]),
    row("經理人", `${x.nick}${x.mgrTag ? `・${x.mgrTag}` : ""}`),
    row("成立日", x.since ? `${String(x.since).split("-").join("/")}（淨值從 100 算起）` : "—"),
    row("計價幣別", "籌碼"), row("保管機構", "Yuga Bot 銀行"),
    row("經理費", "0%"), row("績效費", `${cfg.feePct}%（只抽賺到創新高的部分）`),
    row("最低申購", fmt(F.minSub != null ? F.minSub : cfg.followMin)),
    row("申購手續費", `0（進出費另算，單邊至少 ${F.minFeePct != null ? F.minFeePct : 0.1}%）`));
}

// 明細最下面的小字警語
export const warnBox = cfg => h("div", { class: "bank-fd-warnwrap" }, h("ul", { class: "bank-fd-warn" }, ((cfg.fund && cfg.fund.warn) || WARN).map(t => h("li", null, t))), prospectusBtn()); // 公開說明書（bank_prospectus.js）：警語第壹句叫人詳閱，這裡就能點開

// 排隊中的申購、贖回（還沒成交）。cancel：取消的函式（有給才畫按鈕）
export function pendNote(f, cancel) {
  const ps = pendOf(f);
  if (!ps.length) return null;
  return h("div", { class: "bank-fd-pend", role: "status" }, ps.map(p => h("p", null,
    h("span", null, h("b", null, p.k === "red" ? (p.want ? `贖回 ${fmt(p.want)}` : `贖回 ${fmt(p.units)} 單位`) : `申購 ${fmt(p.amt)}`), h("small", null, casFundPendWhy(p) === "held" ? "裡面有股票暫停買賣，資料對過才成交；可以先取消" : casFundPendWhy(p) === "data" ? "經理人剛在股價大跳動時平掉留倉單，等除權息資料對過才成交，最久約 65 分鐘；可以先取消" : casFundPendWhy(p) === "open" ? `等${waitText(p.wait)}開盤才成交` : "快成交了")),
    cancel ? btn("取消", () => cancel(p), "bank-btn", { "data-id": "申購取消" + p.no }) : null)));
}
