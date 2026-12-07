// 銀行的理財專員「阿利」（翊文 12-06：「銀行多一位理財專員，用很熱情、帶點可疑的話術推薦基金」；規劃 docs/規劃/NPC/理專規劃.md）。
// 銀行標題列的「理專」鈕開這張卡：他打招呼、介紹今天的壹檔基金、可以「再介紹壹檔」或「看這檔」。
// 規矩：只介紹、不排名（順序只看名字，shared/casino/planner.js 的 plannerOrder／plannerToday）；他不碰錢，要不要買在基金自己那壹頁。
// 基金的清單來自 bank_copy.js 的 copyNeed()（R.leads：{ uid, nick, followers… }）。基金改版之後清單的形狀如果變了，改下面的 plannerFunds()。
// 不 import ui_bank.js（不准繞圈）。台詞在 shared/casino/planner_text.js。
import { closeOnOutside, miniLayer, rerender } from "../../core/ui_core.js"; import { UI, btn, h } from "../../core/ui_dom.js";
import { NET } from "../../core/net_firebase.js";
import { nowMs, todayStr } from "../../../../shared/core/logic_base.js";
import { PLANNER_DEBT_BTN, PLANNER_NAME, PLANNER_NOTE, PLANNER_OTHER, PLANNER_SUB, PLANNER_TITLE } from "../../../../shared/casino/planner_text.js";
import { plannerSay, plannerToday } from "../../../../shared/casino/planner.js";
import { copyNeed } from "./bank_copy.js";
import { prospectusBtn } from "./bank_prospectus.js";
import { openRisk, riskLoad, riskMine } from "./bank_risk.js";

const nick = () => (NET && NET.me && NET.me.nick) || "館友";
const fundShort = n => `${n} 基金`; // 清單用的短名（基金名字格式放 shared 之後，改成讀那裡的）
const hourNow = () => (Math.floor(nowMs() / 3600000) + 8) % 24;

// 現在有哪些基金可以介紹（還沒拿到資料、沒人開，就是空的）
function plannerFunds() {
  const C = copyNeed(), R = C && C.r;
  return R && Array.isArray(R.leads) ? R.leads.filter(x => x && x.nick && x.uid) : [];
}
// 去看這壹檔（跟 bank_copy_stock.js 的 openFund 壹樣：切到股票頁、點開那壹列）
// 去借款頁找梁安（還款專員；欠了不少錢他才在）
function goLoan() { UI.bankTab = "loan"; rerender(); }
function goFund(uid) { UI.bankTab = "stock"; UI.bankLeft = "market"; UI.bankPV = "trade"; UI.bankFund = uid; rerender(); }

// debt：這位館友欠了不少錢（伺服器的 v.advisor.need，梁安會出現的時候）→ 阿利的尾巴換成「找梁安」，多壹顆到借款頁的鈕
export function openPlanner(debt) {
  const st = { step: 0, n: 0 }, day = todayStr();
  const m = miniLayer(`${PLANNER_NAME}｜${PLANNER_TITLE}`, PLANNER_SUB);
  m.card.classList.add("bank-pln");
  const bubble = h("p", { class: "bank-pln-say", "aria-live": "polite" });
  const card = h("div", { class: "bank-pln-fund" });
  const acts = h("div", { class: "bank-acts bank-pln-acts" });
  const riskLine = h("p", { class: "bank-pln-risk" }); // 問卷的結果（只是好玩）；還沒做就請他做
  const draw = () => {
    const funds = plannerFunds(), f = plannerToday(funds, day, st.step), seed = `${day}|${st.step}|${st.n}`;
    st.n++;
    const mine = riskMine();
    riskLine.textContent = mine ? `你的投資屬性：${mine.name}（${mine.tag}）` : plannerSay("quizAsk", `${day}|q`, {});
    if (!f) {
      bubble.replaceChildren(h("span", null, plannerSay("empty", seed, { nick: nick() })), debt ? h("br") : null, debt ? h("span", null, plannerSay("debt", seed, { nick: nick() })) : null);
      card.replaceChildren(); card.hidden = true;
    } else {
      card.hidden = false;
      const fund = fundShort(f.nick);
      bubble.replaceChildren(h("span", null, plannerSay("greet", day, { nick: nick() }, hourNow())), h("br"), h("span", null, plannerSay("pitch", seed, { fund })), h("br"), h("span", null, plannerSay(debt ? "debt" : "tail", seed, { fund, nick: nick() })));
      card.replaceChildren(h("b", null, fund), h("small", null, `經理人 ${f.nick}・目前持有人 ${Number(f.followers || 0).toLocaleString("en-US")} 位`),
        h("small", { class: "bank-pln-comply" }, plannerSay("comply", seed, { fund })));
    }
    acts.replaceChildren(
      f ? btn("看這檔", () => { m.close(); goFund(f.uid); }, "big bank-btn gold") : null,
      debt ? btn(PLANNER_DEBT_BTN, () => { m.close(); goLoan(); }, "bank-btn") : null,
      funds.length > 1 ? btn("再介紹壹檔", () => { st.step++; draw(); }, "bank-btn") : null,
      btn(mine ? "重做屬性測驗" : "做屬性測驗", () => openRisk(() => draw()), "bank-btn"),
      prospectusBtn("bank-btn"),
      btn("先這樣", () => m.close(), "bank-btn"));
  };
  m.card.append(h("div", { class: "bank-pln-head" }, h("span", { class: "bank-pln-face", "aria-hidden": "true" }, "利"), bubble), card, riskLine, acts, h("p", { class: "bank-pln-note" }, PLANNER_NOTE, h("br"), PLANNER_OTHER));
  draw();
  if (riskMine() === undefined) riskLoad().then(() => { if (m.layer.isConnected) draw(); }); // 問過伺服器才知道做過沒有
  closeOnOutside(m);
}

// 標題列的鈕（ui_bank.js 放在「規則與小提示」旁邊）
export const plannerBtn = debt => btn([h("span", { class: "bank-pln-q", "aria-hidden": "true" }, "利"), "理專"], () => openPlanner(!!debt), "small bank-btn bank-plnbtn", { title: "找理財專員阿利聊聊" });
