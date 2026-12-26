// ================================================================
//  賽馬丟抱枕的木抽屜（翊文 12-26：「不是素材有抽屜嗎，怎麼變成一堆按鈕」）。看馬和跑的時候共用。
//  收著：銅拉環（拉開換）＋露出要丟的那一個（按了就丟）。兩塊分開，手指不會按錯。拉開：抱枕的圖、名字、數量，左右滑，點壹個就丟。
// ================================================================
import { parsePillowKey } from "../../../../shared/core/logic_base.js";
import { itemHTML } from "../../core/ui_core.js";
import { h } from "../../core/ui_dom.js";

const printed = key => !!parsePillowKey(key).print;
const nameOfPillow = x => x.name + (printed(x.key) ? "（有印花）" : "");
const art = x => h("i", { class: "race-pil-art", "aria-hidden": "true", html: itemHTML({ kind: "pillow", key: x.key }) });
export const haveStock = pillows => pillows.filter(x => x.n > 0);
// 露出哪壹個：自己挑過的；沒挑過只拿沒印花的（有印花的不能被不小心丟掉），沒有就回空、要拉開挑
export const frontPillow = (pillows, key) => { const have = haveStock(pillows); return have.find(x => x.key === key) || have.filter(x => !printed(x.key)).sort((a, b) => b.n - a.n)[0] || null; };

export const pillowCells = (pillows, onPick) => h("div", { class: "race-cells" }, haveStock(pillows).map(x =>
  h("button", { type: "button", class: "race-cell", "aria-label": `丟${nameOfPillow(x)}，有 ${x.n} 個`, onClick: () => onPick(x) }, art(x), h("b", null, x.name), h("small", null, `×${x.n}` + (printed(x.key) ? "・印花" : "")))));
const handle = (label, open, go) => h("button", { type: "button", class: "race-handle", "aria-expanded": String(open), onClick: go }, h("span", null, label));

// 收著的抽屜。x 是空的：只有印花抱枕，前面那格改成拉開
export function closedDrawer(x, to, busy, onOpen, onThrow) {
  return h("div", { class: "race-pull" }, handle("▲ 換", false, onOpen),
    h("button", { type: "button", class: "race-front", disabled: busy ? true : null, onClick: x ? () => onThrow(x) : onOpen },
      x ? art(x) : null, h("span", null, h("b", null, x ? `丟這個給${to}` : "拉開挑壹個"), h("small", null, x ? `${x.name} ×${x.n}` : "有印花的要自己挑"))));
}
export function openDrawer(pillows, onClose, onPick) {
  return h("div", { class: "race-drawer" }, handle("▼ 收起", true, onClose), pillowCells(pillows, onPick));
}
