// 投資人風險屬性問卷（翊文 12-06：「第壹次申購前做 5 題小測驗，結果分保守型／穩健型／積極型」；規劃 docs/規劃/經濟/基金周邊規劃.md 第三節）。
// 理專阿利的卡裡有入口（bank_planner.js）。只是好玩：不擋申購、不改任何數字、沒有獎勵；結果存在伺服器的錢包（act "risk"），館友證看得到。
// 分數伺服器自己重算：畫面只送「每題選了第幾個」。題目和結果在 shared/casino/risk_text.js。
// 不 import ui_bank.js（不准繞圈）。
import { closeOnOutside, miniLayer } from "../../core/ui_core.js"; import { btn, h } from "../../core/ui_dom.js";
import { NET } from "../../core/net_firebase.js";
import { RISK_NOTE, RISK_QUIZ } from "../../../../shared/casino/risk_text.js";
import { PLANNER_NAME } from "../../../../shared/casino/planner_text.js";
import { plannerSay } from "../../../../shared/casino/planner.js";
import { nowMs, todayStr } from "../../../../shared/core/logic_base.js";

// 結果的快取：undefined＝還沒問過伺服器，null＝沒做過，物件＝casRiskView 的結果
let MINE;
export const riskMine = () => MINE;
export function riskLoad() {
  if (!NET || !NET.loggedIn) { MINE = null; return Promise.resolve(MINE); }
  return NET.call("casino", { act: "pass" }).then(r => { MINE = r && r.ok ? r.risk || null : null; return MINE; }).catch(() => MINE);
}

// done(結果)：做完、或看完結果時叫壹次，讓理專的卡更新
export function openRisk(done) {
  const st = { i: MINE ? -2 : -1, ans: [], res: MINE || null, busy: false, err: "" }; // -1：開場、-2：看結果、0～4：第幾題
  const m = miniLayer("投資人風險屬性", `${PLANNER_NAME}幫您建檔。五題，隨便答。`);
  m.card.classList.add("bank-pln");
  const body = h("div", { class: "bank-pln-quiz" });
  const seed = `${todayStr()}|${Math.floor(nowMs() / 60000)}`;
  const say = (...t) => h("p", { class: "bank-pln-say" }, t.flatMap((x, i) => (i ? [h("br"), x] : [x])));
  const send = () => {
    st.busy = true; st.err = ""; draw();
    NET.call("casino", { act: "risk", answers: st.ans }).then(r => {
      st.busy = false;
      if (r && r.ok && r.risk) { MINE = r.risk; st.res = r.risk; st.i = -2; if (done) done(r.risk); } else st.err = (r && r.reason) || "現在送不出去，晚點再試。";
      draw();
    }).catch(() => { st.busy = false; st.err = "現在送不出去，晚點再試。"; draw(); });
  };
  const pick = k => { st.ans[st.i] = k; if (st.i + 1 >= RISK_QUIZ.length) send(); else { st.i++; draw(); } };
  const draw = () => {
    const kids = [];
    if (st.busy) kids.push(say(`${PLANNER_NAME}正在幫您建檔……`));
    else if (st.err) kids.push(say(st.err), h("div", { class: "bank-acts bank-pln-acts" }, btn("再送壹次", send, "big bank-btn gold"), btn("先不做", () => m.close(), "bank-btn")));
    else if (st.i === -1) kids.push(say(plannerSay("quizAsk", seed, {})), h("div", { class: "bank-acts bank-pln-acts" }, btn("開始（5 題）", () => { st.i = 0; draw(); }, "big bank-btn gold"), btn("先不要", () => m.close(), "bank-btn")), h("p", { class: "bank-pln-note" }, RISK_NOTE));
    else if (st.i === -2 && st.res) {
      const r = st.res;
      kids.push(h("div", { class: "bank-pln-res" }, h("b", null, r.name), h("small", null, `${r.tag}・${r.score}／${RISK_QUIZ.length * 2} 分`), h("span", null, r.desc)),
        say(r.planner, plannerSay("quizDone", seed, {})),
        h("div", { class: "bank-acts bank-pln-acts" }, btn("完成", () => m.close(), "big bank-btn gold"), btn("重做", () => { st.ans = []; st.i = 0; draw(); }, "bank-btn")),
        h("p", { class: "bank-pln-note" }, RISK_NOTE));
    } else {
      const q = RISK_QUIZ[st.i];
      kids.push(h("p", { class: "bank-pln-qno" }, `第 ${st.i + 1}／${RISK_QUIZ.length} 題`), say(q.q),
        h("div", { class: "bank-pln-opts" }, q.opts.map((o, k) => btn(o.t, () => pick(k), "bank-btn bank-pln-opt"))),
        h("div", { class: "bank-acts bank-pln-acts" }, st.i > 0 ? btn("上壹題", () => { st.i--; draw(); }, "bank-btn") : null, btn("先不做", () => m.close(), "bank-btn")));
    }
    body.replaceChildren(...kids);
  };
  m.card.append(body);
  draw();
  closeOnOutside(m);
}
