// 賽馬押的那步：卡片上的籌碼堆、幾次，和籌碼從「押」飛到卡片（翊文 12-26：分次加注要看得出加了幾次）
import { casNum } from "../../../../shared/casino/core.js";
import { h } from "../../core/ui_dom.js";

const STACK = 6; // 疊到 6 枚為止，數字照加
// 籌碼的顏色跟下面按的那顆壹樣（blackjack.css 的 .c0～.c3）
const COLOR = { 100: "#B32D2D", 1000: "#2B5FA8", 10000: "#2E7D4A", 100000: "#26221F" };

// stake：stakeOf 給的那幾列。bare：卡片很窄，只寫數字
// full：手機卡片窄，「滿了」跟金額寫在同壹個小牌（自己沒押也寫）；寬度放不下寫「滿」
export function stakeEl(stake, KIND, bare, full) {
  const said = amt => (!full ? amt : amt.length > 5 ? `${amt} 滿` : `${amt} 滿了`);
  if (!stake.length) return full ? h("span", { class: "race-stake" }, h("span", { class: "race-stake-row" }, h("b", null, "滿了"))) : null;
  const n = stake.reduce((a, x) => a + x.n, 0);
  return h("span", { class: "race-stake" },
    h("span", { class: "race-stack", "aria-hidden": "true" }, stake.flatMap(x => x.units).slice(-STACK).map(u => h("i", { style: `background:${COLOR[u]}` }))),
    stake.map(x => h("span", { class: "race-stake-row" }, stake.length > 1 || x.k === "pair" || x.k === "order" ? h("small", null, KIND[x.k]) : null, h("b", null, bare ? said(casNum(x.amt)) : `共 ${casNum(x.amt)}`), h("em", null, `${x.n} 次`))));
}

// a：按下去的鈕在哪（getBoundingClientRect）；card()：落在哪張卡（中間可能重畫過，落地的時候才找）
export function dropChip(a, card, amt) {
  if (!a) return;
  const to = card();
  if (!to) return;
  const b = to.getBoundingClientRect(), chip = h("i", { class: "race-flychip", "aria-hidden": "true", style: `background:${COLOR[amt]}` });
  document.body.append(chip);
  const x0 = a.left + a.width / 2 - 9, y0 = a.top + a.height / 2 - 9, x1 = b.right - 18, y1 = b.top + b.height / 2 - 9;
  chip.animate([{ transform: `translate(${x0}px, ${y0}px)` }, { transform: `translate(${(x0 + x1) / 2}px, ${Math.min(y0, y1) - 46}px) scale(1.25)`, offset: .55 }, { transform: `translate(${x1}px, ${y1}px)` }], { duration: 380, easing: "ease-in" }).finished.then(() => {
    chip.remove();
    const el = card();
    if (!el) return;
    el.animate([{ translate: "0 0" }, { translate: "0 -5px" }, { translate: "0 0" }], { duration: 220 });
    const num = el.querySelector(".race-stake");
    if (num) num.animate([{ scale: 1 }, { scale: 1.18 }, { scale: 1 }], { duration: 260 });
    const r = el.getBoundingClientRect(), up = h("b", { class: "race-plus", "aria-hidden": "true", style: `left:${r.left + r.width / 2}px; top:${r.top + 6}px` }, "+" + casNum(amt));
    document.body.append(up);
    up.animate([{ transform: "translate(-50%, 0)", opacity: 1 }, { transform: "translate(-50%, -28px)", opacity: 0 }], { duration: 800, easing: "ease-out" }).finished.then(() => up.remove());
  }, () => chip.remove());
}
