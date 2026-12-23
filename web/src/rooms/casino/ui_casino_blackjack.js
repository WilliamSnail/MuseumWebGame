// ================================================================
//  21 點的牌桌（12-23 整個重造，翊文：「21點牌桌可以整個重造嗎」）：壹張半圓賭桌。
//    上面莊家（頭像、壹句話、牌、點數）、中間桌布印的賠率和結果章、下面你（下注圈疊籌碼、牌、點數）、最下面木頭桌緣（下注或要牌停牌，高度固定，畫面不跳）
//  只畫畫面，不算規則、不碰伺服器：資料和動作由 ui_casino.js 的 bjPane 傳進來。牌和籌碼的立體演出在 casino_cards_3d.js。
//  樣式在 css/rooms/casino/blackjack.css（前綴 blackjack-）。
// ================================================================
import { casNum } from "../../../../shared/casino/core.js";
import { CAS_TEXT } from "../../../../shared/casino/text.js";
import { h } from "../../core/ui_dom.js";
import { chipFly } from "./ui_casino_felt.js";

export const CHIPS = [[10, 5], [100, 0], [1000, 1], [10000, 2], [100000, 3], [1000000, 4]]; // [面額, 第幾色]；顏色在 blackjack.css 的 .blackjack-chip.c0～c5
const MAX_DISC = 7;
// 這筆注疊成哪幾枚（大的在下面，最多 7 枚，只是好看，金額看旁邊的字）
export function chipStack(n) {
  const out = []; let left = Math.max(0, Math.floor(n) || 0);
  for (let i = CHIPS.length - 1; i >= 0; i--) { const [v, c] = CHIPS[i]; while (left >= v && out.length < MAX_DISC) { out.push(c); left -= v; } }
  return out;
}
// 下注圈：set(n) 換金額（不重畫整張桌子，下注欄打字時也叫它）
export function betSpot(n, note) {
  const pile = h("span", { class: "blackjack-pile", "aria-hidden": "true" }), text = h("b"), el = h("div", { class: "blackjack-spot" }, h("span", { class: "blackjack-ring" }, pile), text, note ? h("small", null, note) : null);
  const set = v => { pile.replaceChildren(...chipStack(v).map((c, i) => h("i", { class: "blackjack-disc c" + c, style: `--i:${i}` }))); text.textContent = v > 0 ? casNum(v) : "還沒下注"; el.classList.toggle("empty", !(v > 0)); };
  set(n); return { el, set, pile };
}
// 點數的圓牌：n 是 null 就留著空位（發牌中，位子不會跳）
export const scoreTag = (n, label, cls) => h("div", { class: "blackjack-score" + (n == null ? " none" : "") + (cls ? " " + cls : ""), "aria-hidden": n == null ? "true" : null }, h("b", null, n == null ? "" : String(n)), h("small", null, n == null ? "" : label));
// 桌布上印的字：弧形的賠率。只是印在桌上的，規則全文在「怎麼玩」
const PRINT = `<svg viewBox="0 0 600 70" aria-hidden="true"><defs><path id="blackjack-arc-a" d="M40 14 Q300 62 560 14"/><path id="blackjack-arc-b" d="M70 40 Q300 82 530 40"/></defs><path d="M30 0 Q300 50 570 0" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".55"/><text class="a"><textPath href="#blackjack-arc-a" startOffset="50%" text-anchor="middle">黑傑克賠 3：2</textPath></text><text class="b"><textPath href="#blackjack-arc-b" startOffset="50%" text-anchor="middle">莊家 16 點以下要牌　五張沒爆賠 2：1</textPath></text></svg>`;
const print = () => { const p = h("div", { class: "blackjack-print" }); p.innerHTML = PRINT; return p; };
const slots = () => h("div", { class: "cas-hand blackjack-slots", "aria-hidden": "true" }, h("span"), h("span"));

// d：{ house 莊家有多少那行, broke, say 荷官最新壹句, onSaid, dealer:{hand,n,score}, you:{hand,n,score}, spot, banner, rail, warn }；hand 是 null 就畫兩個空的牌位
export function blackjackTable(d) {
  const seat = (who, label, s, left) => h("div", { class: "blackjack-seat bj-seat " + who, role: "group", "aria-label": label }, h("div", { class: "blackjack-left" }, left), h("div", { class: "blackjack-hand", style: `--n:${Math.max(2, s.n || 0)}` }, s.hand || slots()), s.score);
  return h("div", { class: "blackjack" },
    h("div", { class: "blackjack-felt" },
      h("div", { class: "blackjack-dealer" }, h("img", { class: "blackjack-face", src: "/tasks/giver-yuga.webp", alt: "", width: 48, height: 48 }),
        h("button", { type: "button", class: "blackjack-say", title: "看說過的話", onClick: d.onSaid }, h("b", null, CAS_TEXT.dealer), h("span", { role: "status" }, d.say || "下注，荷官就發牌。"), h("i", { "aria-hidden": "true" }, "›"))),
      seat("dealer", "莊家", d.dealer, h("div", { class: "blackjack-tray" + (d.broke ? " broke" : "") }, h("span", { class: "blackjack-rack", "aria-hidden": "true" }, [0, 1, 2, 3].map(c => h("i", { class: "c" + c }))), h("small", null, d.house))),
      h("div", { class: "blackjack-mid" }, print(), d.banner || null),
      seat("me", "你", d.you, d.spot),
      d.warn ? h("p", { class: "cas-warn", role: "note" }, d.warn) : null),
    h("div", { class: "blackjack-rail" }, d.rail));
}
// 桌緣的籌碼：點壹下，籌碼飛進下注圈
export function chipTray(list, chips, busy, onPick, onAll) {
  const one = (label, cls, off, aria, go) => { const b = h("button", { type: "button", class: "blackjack-chip " + cls, disabled: busy || off ? true : null, "aria-label": aria }, h("span", null, label)); b.addEventListener("click", () => { go(); chipFly(b, +cls.slice(1)); }); return b; };
  return h("div", { class: "blackjack-chips" }, list.map(n => one(casNum(n), "c" + CHIPS.find(x => x[0] === n)[1], n > chips, "加注 " + casNum(n), () => onPick(n))), one("全下", "c4", chips <= 0, "全下", onAll));
}
