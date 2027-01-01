// ================================================================
//  手機直拿的德州（翊文 01-01 選的「乙」）：對手排上面一排、自己的牌最大、下面是下注台。
//  這裡只有手機才用的零件，樣子在 css/rooms/casino/holdem_phone.css（前綴 hp-，牌桌加 .hd-p）。電腦、平板不走這裡。
//    isPhone()            現在是不是手機直拿
//    askKids(x)           輪到我那兩行：小字（誰加到多少、超時紅牌）＋大字（再放多少才能跟）
//    raisePanel(...)      加注那頁：大字、－／＋、點籌碼往上加、重來、最少／半池／底池／全下
//    sayEl(list)          大家說的話固定在中間，前面寫名字，好幾個人就輪流
//    toolKey / toolsLeft  賭神版的道具收成一顆「道具」
// ================================================================
import { casNum } from "../../../../shared/casino/core.js";
import { btn, h } from "../../core/ui_dom.js";
import { splitAsk } from "./holdem_hints.js";

export const isPhone = () => typeof window !== "undefined" && window.innerWidth <= 760; // 窄的畫面都走這套（跟 holdem.css 以前的手機排法同壹個寬度）

export function askKids(x) {
  const a = splitAsk(x.text);
  return [h("small", null, a.pre ? h("span", null, a.pre) : null, a.badge ? h("i", { class: "hp-badge" }, a.badge) : null), h("b", null, a.big)];
}

const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
export function raisePanel(st, v, me, act) {
  const L = v.legal, bb = v.level.bb, at = n => clamp(n, L.minTo, L.maxTo), now = st.raise, step = Math.max(1, Math.floor(bb / 2)), busy = st.busy ? true : null;
  const b = (cls, kids, go, label, off) => h("button", { type: "button", class: cls, onClick: go, "aria-label": label, disabled: busy || off ? true : null }, kids);
  const to = n => () => act.raise(at(n)), chip = (n, i) => b("hp-chip c" + i, "＋" + casNum(n).replace(/ /g, ""), to(now + n), `加 ${casNum(n)}`, now >= L.maxTo);
  const pre = (name, n) => b("hp-pre" + (now === n ? " on" : ""), [h("span", null, name), h("b", null, casNum(n))], to(n), `${name}，加到 ${casNum(n)}`);
  return [
    h("div", { class: "hp-step" }, b("hp-pm", "－", to(now - step), "少壹點", now <= L.minTo), h("p", { class: "hp-num", role: "status" }, h("b", null, "加注到 " + casNum(now)), h("small", null, "再放 " + casNum(now - me.bet))), b("hp-pm", "＋", to(now + step), "多壹點", now >= L.maxTo)),
    h("div", { class: "hp-chips" }, [bb, bb * 5, bb * 10].map(chip), b("hp-reset", "重來", to(L.minTo), "回到最少")),
    h("div", { class: "hp-pres" }, pre("最少", L.minTo), pre("半池", at(v.curBet + Math.floor(v.pot / 2))), pre("底池", at(v.curBet + v.pot)),
      b("hp-pre all", [h("span", null, "全下"), h("b", null, casNum(L.maxTo))], () => act.mode("allin"), `全下，加到 ${casNum(L.maxTo)}`)),
  ];
}

// list：[{ name, text, at }]。最多留三句，照先後輪流出
export function sayEl(list) {
  const say = list.slice().sort((a, b) => a.at - b.at).slice(-3);
  return say.length ? h("div", { class: "hp-say n" + say.length, role: "log" }, say.map(x => h("p", null, h("b", null, x.name), h("span", null, x.text)))) : null;
}

// 幾樣現在能用（道具鈕上寫的數字）。後悔眼鏡只有幾秒能按：亮起來
export const toolsLeft = bar => bar.querySelectorAll(".hdi-item:not(.off)").length;
export function toolKey(st, bar, toggle) {
  const pic = (bar.querySelector(".hdi-item:not(.off) i img") || bar.querySelector(".hdi-item i img")), n = toolsLeft(bar);
  return btn([pic ? h("img", { src: pic.getAttribute("src"), alt: "" }) : null, h("b", null, "道具"), h("small", null, n ? `${n} 樣能用` : "現在不能用")], toggle, "hp-tool" + (st.toolsOpen ? " on" : "") + (bar.querySelector(".hdi-item.regret:not(.off)") ? " urge" : ""), { "aria-expanded": String(!!st.toolsOpen) });
}
