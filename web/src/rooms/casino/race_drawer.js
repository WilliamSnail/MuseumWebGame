// ================================================================
//  賽馬丟抱枕的木抽屜（翊文 12-26：「不是素材有抽屜嗎，怎麼變成一堆按鈕」）。看馬和跑的時候共用。
//  收著：同壹塊抽屜正面，左邊銅拉環（拉開換），右邊是要丟的那一個（按了就丟），中間壹條線。拉開：抱枕的圖、大小材質、填充、數量，左右滑，點壹個就丟。
// ================================================================
import { parsePillowKey } from "../../../../shared/core/logic_base.js";
import { itemHTML } from "../../core/ui_core.js";
import { h } from "../../core/ui_dom.js";

const printed = key => !!parsePillowKey(key).print;
// 很多抱枕都是白的、長得像：名字寫大小＋材質，下面寫填充（抽屜裡全是抱枕，名字不用再寫「抱枕」）
const kind = key => { const p = parsePillowKey(key).pick; return { name: (p.尺寸 === "小抱枕" ? "小" : p.尺寸 || "") + (p.材質 || ""), fill: p.填充 || "" }; };
const nameOfPillow = x => `${kind(x.key).name}抱枕・${kind(x.key).fill}` + (printed(x.key) ? "（有印花）" : "");
const art = x => h("i", { class: "race-pil-art", "aria-hidden": "true", html: itemHTML({ kind: "pillow", key: x.key }) });
export const haveStock = pillows => pillows.filter(x => x.n > 0);
// 露出哪壹個：自己挑過的；沒挑過只拿沒印花的（有印花的不能被不小心丟掉），沒有就回空、要拉開挑
export const frontPillow = (pillows, key) => { const have = haveStock(pillows); return have.find(x => x.key === key) || have.filter(x => !printed(x.key)).sort((a, b) => b.n - a.n)[0] || null; };

export const pillowCells = (pillows, onPick) => h("div", { class: "race-cells" }, haveStock(pillows).map(x =>
  h("button", { type: "button", class: "race-cell", "aria-label": `丟${nameOfPillow(x)}，有 ${x.n} 個`, onClick: () => onPick(x) }, art(x), h("b", null, kind(x.key).name), h("small", null, `${kind(x.key).fill} ×${x.n}`), printed(x.key) ? h("em", null, "印花") : null)));
const handle = (label, open, go) => h("button", { type: "button", class: "race-handle", "aria-expanded": String(open), onClick: go }, h("span", null, label));

// 收著的抽屜。x 是空的：只有印花抱枕，前面那格改成拉開
// short：手機旁邊還要排兩顆鈕時，字縮短（抱枕圖留著；大小材質拉開才寫）
export function closedDrawer(x, to, busy, onOpen, onThrow, short) {
  return h("div", { class: "race-pull" }, handle("▲ 換", false, onOpen),
    h("button", { type: "button", class: "race-front", disabled: busy ? true : null, onClick: x ? () => onThrow(x) : onOpen },
      x ? art(x) : null, h("span", null, h("b", null, x ? `${short ? "丟給" : "丟這個給"}${to}` : short ? "拉開挑" : "拉開挑壹個"), h("small", null, x ? (short ? `×${x.n}` : `${kind(x.key).name} ×${x.n}`) : short ? "有印花" : "有印花的要自己挑"))));
}
export function openDrawer(pillows, onClose, onPick) {
  return h("div", { class: "race-drawer" }, handle("▼ 收起", true, onClose), pillowCells(pillows, onPick));
}
