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
import { casSfx } from "../../fx/casino_sfx.js";
import { splitAsk } from "./holdem_hints.js";

export const isPhone = () => typeof window !== "undefined" && window.innerWidth <= 760; // 窄的畫面都走這套（跟 holdem.css 以前的手機排法同壹個寬度）

export function askKids(x) {
  const a = splitAsk(x.text);
  return [h("small", null, a.pre ? h("span", null, a.pre) : null, a.badge ? h("i", { class: "hp-badge" }, a.badge) : null), h("b", null, a.big)];
}

const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

// 籌碼按住拖到桌上＝點一下（翊文 01-01）。放上去只是加到要下的數字，還要按「加注」才送出。
// 聽整個視窗：拖的中途下面那塊可能重畫，原本那顆鈕會不見。換人、時間到、兩根手指、切走、系統手勢：籌碼自己回去。
const LIFT = 56, SLOP = 8; // 籌碼畫在手指上面多高；移多遠才算拖（以內照樣是點一下）
let drag = null;
export function dragChip(e, el, still, add) {
  if (drag) { drag.end(false); return; } // 第二根手指
  if (e.button > 0 || el.disabled) return;
  const from = el.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY;
  let ghost = null, x = x0, y = y0, raf = 0;
  const table = () => document.querySelector(".hd-p .seats-area"), over = () => { const r = table() && table().getBoundingClientRect(), cy = y - LIFT; return !!r && x >= r.left && x <= r.right && cy >= r.top && cy <= r.bottom; };
  const put = () => { ghost.style.translate = `${x - from.width / 2}px ${y - LIFT - from.height / 2}px`; const t = table(); if (t) t.classList.toggle("hp-drop", over()); };
  const watch = () => { if (!still()) end(false); else raf = requestAnimationFrame(watch); };
  const move = ev => {
    if (ev.pointerId !== e.pointerId) return;
    x = ev.clientX; y = ev.clientY;
    if (!ghost) {
      if (Math.hypot(x - x0, y - y0) < SLOP) return;
      ghost = el.cloneNode(true); ghost.className += " hp-ghost"; ghost.removeAttribute("disabled"); ghost.setAttribute("aria-hidden", "true"); ghost.style.width = from.width + "px"; ghost.style.height = from.height + "px";
      document.body.append(ghost); document.body.classList.add("hp-dragging"); raf = requestAnimationFrame(watch);
    }
    put();
  };
  const fly = (to, done) => { const g = ghost; g.classList.add("fly"); g.style.translate = `${to.left + to.width / 2 - from.width / 2}px ${to.top + to.height / 2 - from.height / 2}px`; if (done) g.classList.add("in"); setTimeout(() => g.remove(), 220); };
  function end(ok) {
    if (!drag) return;
    drag = null; cancelAnimationFrame(raf);
    for (const [n, fn] of on) removeEventListener(n, fn, true);
    document.body.classList.remove("hp-dragging"); const t = table(); if (t) t.classList.remove("hp-drop");
    if (!ghost) return;
    // 拖過了就不能再當成點一下（放回原本那顆上面時瀏覽器會送 click）
    const eat = ev => { ev.stopPropagation(); ev.preventDefault(); }; addEventListener("click", eat, true); setTimeout(() => removeEventListener("click", eat, true), 0);
    const spot = document.querySelector(".hd-p .at-me .blackjack-spot");
    if (ok && still() && over()) { fly((spot || table()).getBoundingClientRect(), true); casSfx("bet"); add(); } else fly(from.width && el.isConnected ? el.getBoundingClientRect() : from, false);
  }
  const up = ev => { if (ev.pointerId !== e.pointerId) return; x = ev.clientX; y = ev.clientY; end(true); };
  // blur 是 capture 聽的：頁面裡任何壹顆鈕失去焦點也收得到，只認視窗自己的（切走、來電）
  const blur = ev => { if (ev.target === window) end(false); };
  const cancel = () => end(false), second = ev => { if (ev.pointerId !== e.pointerId) end(false); };
  const on = [["pointermove", move], ["pointerup", up], ["pointercancel", cancel], ["pointerdown", second], ["blur", blur], ["visibilitychange", cancel], ["pagehide", cancel]];
  drag = { end };
  setTimeout(() => { if (drag && drag.end === end) for (const [n, fn] of on) if (n === "pointerdown") addEventListener(n, fn, true); }, 0);
  for (const [n, fn] of on) if (n !== "pointerdown") addEventListener(n, fn, true);
}
export function raisePanel(st, v, me, act) {
  const L = v.legal, bb = v.level.bb, at = n => clamp(n, L.minTo, L.maxTo), now = st.raise, step = Math.max(1, Math.floor(bb / 2)), busy = st.busy ? true : null;
  const b = (cls, kids, go, label, off) => h("button", { type: "button", class: cls, onClick: go, "aria-label": label, disabled: busy || off ? true : null }, kids);
  // 點一下和拖上桌走同一個 add：照當下的數字往上加，超過上限停在全下
  const spot = () => [v.hand, v.street, st.view.toAct, st.view.curBet].join(), at0 = [v.hand, v.street, v.toAct, v.curBet].join();
  const still = () => st.mode === "raise" && !!(st.view && st.view.legal) && spot() === at0 && document.visibilityState !== "hidden";
  const to = n => () => act.raise(at(n)), add = n => () => act.raise(at(st.raise + n)), chip = (n, i) => {
    const el = b("hp-chip c" + i, "＋" + casNum(n).replace(/ /g, ""), add(n), `加 ${casNum(n)}`, now >= L.maxTo);
    el.addEventListener("pointerdown", e => dragChip(e, el, still, add(n)));
    return el;
  };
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
