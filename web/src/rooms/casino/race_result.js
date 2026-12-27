// 賽馬結算的壹筆注：佩佩小頭像＋那種押法的圖示，中了亮、沒中淡（翊文 12-27：不要只寫字要有圖示）。
// 圖示照押的時候那套（race_bet_icons.js）。g：groupBets 的壹組；hit：null＝還沒開（「你押了」那行用）；face(p)：那隻的頭像；say：整句話，念給讀螢幕的人聽
import { h } from "../../core/ui_dom.js";
import { betArrow, betIcon } from "./race_bet_icons.js";

const SHORT = { first: "第壹", two: "前二" }; // 兩欄的名單很窄

export function betChip(g, hit, face, amt, say) {
  const two = g.q !== undefined, head = p => h("i", { class: "race-chip-face", "aria-hidden": "true" }, face(p));
  return h("span", { class: "race-chip" + (hit === null ? "" : hit ? " hit" : " miss"), role: "img", "aria-label": say, title: say },
    head(g.p), two ? [betArrow(g.k), head(g.q)] : [betIcon(g.k), h("small", null, SHORT[g.k])], h("b", null, amt), hit === null ? null : h("em", null, hit ? "✓" : "✗"));
}
