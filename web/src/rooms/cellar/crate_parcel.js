// ================================================================
//  寶箱箱底的布包（翊文 12-24「照這張表做」）。規則在 shared/cellar/parcel.js，字在 board_text.js 的 parcel
//    chestSay(P, o)       打開寶箱的那壹刻：記進存檔（parcelSee），回傳要接在寶箱那句後面的字；沒有新的回空字串。o：{ day, floor, who, ev, kind 哪種箱子, roam 走完再逛, again 這個箱子看過了 }
//    parcelView(x)        結果卡最上面：拆開的那壹樣。x 是 pay.js 的 g.parcel；沒有回 null
//    parcelOpen(root, x)  畫好 parcelView 以後叫：整頁演壹次拆布包，東西收進 root 裡那壹格。同壹個 x 只演壹次
//    parcelHome(P, ev, day) 入口那句：平常、這週第壹次、手上有沒拆的、活動那晚（ev 是哪壹場活動，沒有是 null）；自由模式沒有
// ================================================================
import { BD_TEXT } from "../../../../shared/cellar/board_text.js";
import { parcelNote, parcelOdd, parcelPaid, parcelSee } from "../../../../shared/cellar/parcel.js";
import { treatMat } from "../../../../shared/cellar/treat.js";
import { NUM } from "../../../../shared/core/config.js";
import { limitedInfo } from "../../../../shared/social/signin.js";
import { isFree } from "../../../../shared/core/logic_base.js";
import { STORY_ITEMS } from "../../../../shared/story/state.js";
import { itemArt } from "../../panels/ui_signin.js";
import { parcelReady, playParcel } from "../../core/ui_bundle.js";
import { h } from "../../core/ui_dom.js";
import { hatMatIcon } from "../../core/ui_hat.js";
import { itemIcon } from "./board_icons.js";

const T = BD_TEXT.parcel;
export function chestSay(P, o) {
  const x = parcelSee(P, o), odd = o.kind === "odd" && !o.again && !parcelOdd(P, o.day) && !isFree(P);
  if (x.held) parcelReady(); // 等壹下要拆：先載好
  if (!x.found) return odd ? T.odd + (o.roam ? "" : T.oddTight) : ""; return (odd ? T.oddSee : T.roam) + (o.roam ? "" : T.tight);
}
const findOf = id => (BD_TEXT.finds || {})[id] || BD_TEXT.items[id] || [id, ""]; // 三樣道具的全名和那壹句
const nameOf = x => (x.id === "mats" ? T.mats : x.kind === "tool" ? findOf(x.id)[0] : (limitedInfo(x.id) || { name: x.id }).name);
const picOf = x => (x.id === "mats" ? hatMatIcon(x.mats[0].id, "crate-got-i") : x.kind === "tool" ? itemIcon(x.id) : h("span", { class: "crate-parcel-deco", html: itemArt(x.id), "aria-hidden": "true" }));
const lineOf = x => (x.id === "mats" ? x.mats.map(m => `${STORY_ITEMS[m.id].name} +${m.n}`).join("、") : x.kind === "tool" ? findOf(x.id)[1] : T.line[x.kind] || "");
export const evTag = () => h("i", { class: "crate-ev" }, BD_TEXT.got.tag);
export function parcelView(x) {
  if (!x) return null;
  return h("section", { class: "crate-parcel", "aria-label": T.head }, picOf(x), h("div", null, h("p", { class: "crate-parcel-h" }, x.event ? evTag() : null, T.head + (x.nth ? "・" + T.nth.replace("{n}", x.nth) : "")), h("b", null, nameOf(x)), h("small", null, lineOf(x)), T.use[x.kind] ? h("small", { class: "crate-parcel-use" }, T.use[x.kind] + (x.kind === "tool" ? BD_TEXT.items[x.id][1] : "")) : null));
}
const played = new WeakSet();
export async function parcelOpen(root, x) {
  const to = x && root.querySelector(".crate-parcel"); if (!to || played.has(x)) return; played.add(x); to.classList.add("is-wrapped");
  await playParcel(Object.assign({ id: x.id, name: nameOf(x), line: lineOf(x), event: x.event, to }, x.kind === "tool" ? null : { pic: picOf(x) })); to.classList.remove("is-wrapped");
}
export function parcelHome(P, ev, day) {
  if (isFree(P)) return null; const n = parcelNote(P, day);
  if (!ev) return h("p", { class: "crate-parcel-tip" }, { held: T.homeHeld, next: T.next, week: T.homeWeek }[n] || T.home);
  const l = [parcelPaid(P, ev) ? "" : `${STORY_ITEMS[treatMat()].name} +${NUM.cellarParcel.eventCloth}`, n ? "" : T.tonightMore].filter(Boolean); // 手上有、今天找到過、這週第壹次：活動沒有多加，不說多壹倍
  const t = l.length ? [T.tonight, l.join("、")] : n === "held" ? T.tonightHeld : null; if (!t && n === "week") return parcelHome(P, null, day); return t ? h("p", { class: "crate-tonight box" }, h("b", null, BD_TEXT.gift.home), h("span", null, [].concat(t).map(x => h("span", { class: "nb" }, x)))) : null; // 放不下就整句換行，不要只掉壹個字
}
