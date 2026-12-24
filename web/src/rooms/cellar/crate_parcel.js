// ================================================================
//  寶箱箱底的布包（翊文 12-24「照這張表做」）。規則在 shared/cellar/parcel.js，字在 board_text.js 的 parcel
//    chestSay(P, o)       打開寶箱的那壹刻：記進存檔（parcelSee），回傳要接在寶箱那句後面的字；沒有新的回空字串。o：{ day, floor, who, ev, kind 哪種箱子, roam 走完再逛, again 這個箱子看過了 }
//    parcelView(x)        結果卡最上面：拆開的那壹樣。x 是 pay.js 的 g.parcel；沒有回 null
//    parcelHome(P, on)    入口那句：平常、活動那晚；自由模式沒有
// ================================================================
import { BD_TEXT } from "../../../../shared/cellar/board_text.js";
import { parcelSee } from "../../../../shared/cellar/parcel.js";
import { limitedInfo } from "../../../../shared/social/signin.js";
import { isFree } from "../../../../shared/core/logic_base.js";
import { STORY_ITEMS } from "../../../../shared/story/state.js";
import { h } from "../../core/ui_dom.js";
import { hatMatIcon } from "../../core/ui_hat.js";
import { itemIcon } from "./board_icons.js";

const T = BD_TEXT.parcel;
export function chestSay(P, o) {
  const x = parcelSee(P, o), odd = o.kind === "odd" && !o.again && ((P.cellar || {}).box || {}).odd !== o.day && !isFree(P);
  if (!x.found) return odd ? T.odd : ""; return (odd ? T.oddSee : T.roam) + (o.roam ? "" : T.tight);
}
const nameOf = x => (x.id === "mats" ? T.mats : x.kind === "tool" ? (BD_TEXT.items[x.id] || [x.id])[0] : (limitedInfo(x.id) || { name: x.id }).name);
const picOf = x => (x.id === "mats" ? hatMatIcon(x.mats[0].id, "crate-got-i") : x.kind === "tool" ? itemIcon(x.id) : h("i", { class: "crate-parcel-deco " + x.kind + " " + x.tone, "aria-hidden": "true" }));
const lineOf = x => (x.id === "mats" ? x.mats.map(m => `${STORY_ITEMS[m.id].name} +${m.n}`).join("、") : T.line[x.kind === "tool" ? x.id : x.kind] || "");
export const evTag = () => h("i", { class: "crate-ev" }, BD_TEXT.got.tag);
export function parcelView(x) {
  if (!x) return null;
  return h("section", { class: "crate-parcel", "aria-label": T.head }, picOf(x), h("div", null, h("p", { class: "crate-parcel-h" }, x.event ? evTag() : null, T.head), h("b", null, nameOf(x)), h("small", null, lineOf(x))));
}
export const parcelHome = (P, on) => (isFree(P) ? null : on ? h("p", { class: "crate-tonight" }, h("b", null, BD_TEXT.gift.home), h("span", null, T.tonight)) : h("p", { class: "crate-parcel-tip" }, T.home));
