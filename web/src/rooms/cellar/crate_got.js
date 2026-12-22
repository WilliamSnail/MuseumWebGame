// ================================================================
//  地下收藏庫：結果卡上「這次拿到的」（第五步，翊文 12-22：「獎勵應該也要有道具之類的，還有從海底撈到的籌碼」）
//    gotView(lines, { trial, chips })  lines ＝ shared/cellar/pay.js 的 crateGot；chips ＝ 伺服器回撈到多少的 Promise（沒有就不寫）。籌碼晚一點才知道，回來再補一行
//  一行一樣：小圖、名字、多少；為什麼拿到寫在下面小字。扣掉的（理智、受傷）排最後、用紅色
// ================================================================
import { BD_TEXT } from "../../../../shared/cellar/board_text.js";
import { h, icon, snd } from "../../core/ui_dom.js";
import { itemIcon } from "./board_icons.js";

const T = BD_TEXT.got, ICON = { insp: "sparkle", floor: "stairs", unlock: "unlock", key: "key", book: "book", foe: "medal", drop: "gift", line: "eye", hurt: "heart" }, PIC = { chips: "/kit/chip-coin.webp", san: "/kit/icon-san.webp" }; // 有現成的圖就用圖；其他的小牌美術之後畫
const row = x => h("li", { class: "crate-got-r k-" + x.k + (x.bad ? " bad" : "") }, x.k === "item" ? itemIcon(x.id) : PIC[x.k] ? h("img", { class: "crate-got-i", src: PIC[x.k], alt: "" }) : h("i", { class: "crate-got-i", "aria-hidden": "true" }, icon(ICON[x.k] || "star")), h("span", { class: "crate-got-t" }, h("b", null, x.t), x.s ? h("small", null, x.s) : null), x.n ? h("strong", null, x.n) : null);
const HEAD = o => (o.win === false ? (o.trial ? T.trialLose : T.lose) : o.trial ? T.trial : T.head);
export function gotView(lines, o = {}) {
  const list = h("ul", { class: "crate-got-l" }, lines.map(row)), box = h("section", { class: "crate-got" + (o.trial ? " trial" : ""), "aria-label": HEAD(o) }, h("h3", null, HEAD(o)), lines.length ? list : h("p", { class: "crate-got-0" }, T.none), o.trial && o.win ? h("p", { class: "crate-got-0" }, T.chipsMaybe) : null, o.win === false ? h("p", { class: "crate-got-0" }, T.loseTip) : null);
  if (o.chips) Promise.resolve(o.chips).then(r => { if (!r || !(r.found > 0) || !box.isConnected) return; const e = row({ k: "chips", t: T.chips, n: "+" + r.found.toLocaleString("en-US"), s: r.line || "" }); if (!list.isConnected) { const z = box.querySelector(".crate-got-0"); if (z) z.replaceWith(list); } const bad = list.querySelector(".bad"); if (bad) bad.before(e); else list.append(e); snd("coin"); }).catch(() => {});
  return box;
}
