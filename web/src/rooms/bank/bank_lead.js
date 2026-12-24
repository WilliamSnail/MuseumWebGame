// 帶單帳戶切換（翊文 12-04「帶單帳戶改成切換，使用者可以知道現在自己還是帶單帳戶」）：銀行最上面「我的錢包 ⇄ 帶單帳戶」。
// 切過去之後，股票、外匯頁籤用原本的介面，資料換成帶單帳戶的（casinoCopy 的 leadStocks），原本的動作改送 casinoCopy op "trade"（act2 ＝ 原本的 op，伺服器自己換名字）。
// 切換只記在畫面狀態（UI.bankLead），重新整理回到我的錢包。只有開過帶單帳戶（copy.lead）才看得到開關。
// 不 import ui_bank.js（不准繞圈）：面板、信用卡由 ui_bank.js 傳進來。
import { rerender } from "../../core/ui_core.js"; import { UI, h, note, snd } from "../../core/ui_dom.js";
import { copyBox, leadLoad, send, setLead } from "./bank_copy.js";

const fmt = n => (n == null ? "—" : Number(n).toLocaleString("en-US"));
const wan = n => (Math.abs(n) >= 10000 ? `${Number((n / 10000).toFixed(1)).toLocaleString("en-US")} 萬` : fmt(n)); // 標題列放不下整串數字
export const LEAD_WHY = "基金帳戶只能買賣館外股和外匯。";
export const LEAD_OFF = new Set(["home", "fxa", "save", "loan", "bond", "auction"]); // 帶單帳戶不能用的頁籤
export const leadNo = () => { snd("error"); note(`${LEAD_WHY}要用這個，先切回我的錢包。`); };

const acct = () => { const R = copyBox().r; return R && R.copy && R.copy.lead ? R.copy.lead : null; };
// 現在是不是在帶單帳戶；帶單帳戶不見了就自己切回去
export function leadOn() {
  if (!UI.bankLead) return false;
  const R = copyBox().r;
  if (R && R.copy && !R.copy.lead) { UI.bankLead = false; return false; }
  return true;
}

// 銀行畫面每次畫的時候叫：還不知道有沒有帶單帳戶就問壹次；切著的時候 20 秒換壹次新的
export function leadSync() {
  const C = copyBox();
  if (!C.leadAt || (UI.bankLead && Date.now() - C.leadAt > 20000)) leadLoad();
}

// 股票頁、外匯頁要的資料：整本換成帶單帳戶的。拿不到回 null
export function leadView(v) {
  const L = acct(), S = copyBox().r && copyBox().r.leadStocks;
  if (!L || !S) return null;
  const list = (S.list || []).filter(s => s.kind === "out").map(s => Object.assign({}, s, { tk: "lead:" })); // tk：下單單打過的數字跟自己的錢包分開
  return Object.assign({}, v, { lead: true, demo: false, cash: L.chips, fx: S.fx || null, fxa: null, fxm: null /* 保證金帳戶是自己錢包的：沒拿掉的話，外匯頁會寫錯可動的錢、列出自己的部位（12-24） */, gs: null, debt: null, advisor: null,
    stocks: Object.assign({}, S, { list, orders: null }) });
}

// 原本的動作（ui_bank.js 的 bankDo）在帶單帳戶裡走這裡
export function leadDo(act, data) {
  if (act !== "stock" && act !== "fx") { leadNo(); return Promise.resolve(false); }
  if (copyBox().demo) { note("示範資料：登入之後才能動錢。"); return Promise.resolve(false); }
  const { op, ...rest } = data || {};
  return send(Object.assign(rest, { op: "trade", act2: op }), act);
}

// 最上面那壹排：開關＋切過去之後的摘要（電腦）。沒有帶單帳戶就不畫
export function leadBar() {
  const L = acct();
  if (!L) return null;
  const on = leadOn(), n = copyBox().r.myFollowers;
  const side = (lead, text) => h("button", { type: "button", role: "radio", "aria-checked": String(on === lead), class: "bank-lead-side" + (on === lead ? " on" : ""), onClick: () => { if (on !== lead) { snd("tap"); setLead(lead); rerender(); } } }, text);
  return h("div", { class: "bank-lead-bar" + (on ? " on" : "") },
    h("div", { class: "bank-lead-sw", role: "radiogroup", "aria-label": "用哪個帳戶" }, side(false, [h("span", { class: "bank-tl-long" }, "我的"), "錢包"]), side(true, ["基金", h("span", { class: "bank-tl-long" }, "帳戶")])),
    !on && UI.bankHall && UI.bankHall.net != null ? h("p", { class: "bank-lead-net" }, h("small", null, "淨值"), h("b", null, fmt(UI.bankHall.net))) : null, // 手機：淨值放在切換旁邊，右欄那一排收掉（12-07，css/rooms/bank/bank.css）
    on ? h("p", { class: "bank-lead-sum", role: "status", title: LEAD_WHY }, h("span", null, `${L.on ? "公開操作" : "還沒開放申購"}・${n || 0} 人`), h("span", null, `現金 ${wan(L.chips)}・總值 ${wan(L.eq)}`)) : null); // 電腦版只寫這壹行（翊文 12-11）
}
// 手機：寫在行名底下，跟我的錢包的淨值同壹個位置（翊文 12-12：原本另外三四行橫幅太佔空間）。分得出是基金帳戶靠整個標題區變紫、切換鈕橘框（css/rooms/bank/bank_lead.css）
export function leadTitle() {
  const L = leadOn() ? acct() : null;
  return L ? h("small", { class: "bank-hlead", role: "status", title: LEAD_WHY }, `現金 ${wan(L.chips)}・總值 ${wan(L.eq)}`) : null;
}

// 手機直拿：狀態列收起來了、最上面的開關會跟著頁面捲走，所以每個下單的地方前面都寫用哪個帳戶、還有多少（12-24，怕買錯帳戶）
export function cashTags(root, v) {
  const [name, left] = v.lead ? ["基金帳戶", "現金"] : ["我的錢包", "籌碼"];
  const spots = [...root.querySelectorAll(".bank-sv-acts, .bk-ticket > .bk-go")], save = root.querySelector(".bank-sw-acts"); // 存款、借款、館債壹頁寫壹次；基金的申購欄本來就寫「手上有」
  const cash = () => h("span", null, left, h("b", v.lead ? null : { dataset: { chips: "" } }, fmt(v.cash)));
  spots.concat(save || []).forEach(go => {
    const M = go.closest(".bank-fx") && v.fxm && v.fxm.on ? v.fxm : null; // 外匯走保證金帳戶：能用的是帳戶裡可動的，兩個都寫
    go.before(h("p", { class: "bank-cash-tag" + (v.lead ? " lead" : "") }, M ? [cash(), h("span", null, "保證金可動", h("b", null, fmt(M.free)))] : [h("span", null, name), cash()]));
  });
}

// 右欄：帳戶換成帶單帳戶的（手機不畫右欄，橫幅上就有）
export function leadSide(v, kit) {
  const L = acct();
  if (!L) return null;
  const hold = (L.hold || []).reduce((n, x) => n + (x.value || 0), 0), rows = [["現金", L.chips], ["持股市值", hold], ["槓桿・外匯", L.eq - L.chips - hold]];
  const credit = v && v.stocks && v.stocks.credit;
  return h("aside", { class: "onescreen-side bank-side" },
    kit.panel("基金帳戶", "", h("div", { class: "bank-acct" }, rows.map(([k, n]) => h("p", null, h("span", null, k), h("b", { class: n < 0 ? "down" : "" }, n < 0 ? "−" + fmt(-n) : fmt(n)))), h("p", { class: "net" }, h("span", null, "帳戶值"), h("b", null, fmt(L.eq)))),
      h("p", { class: "bank-hint" }, "撥錢、拿回、開關「開放申購」在「基金」頁籤。")),
    credit ? kit.creditPanel(credit) : null);
}
