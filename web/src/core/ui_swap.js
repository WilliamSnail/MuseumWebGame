// ================================================================
//  畫面交換的動畫（12-24，共用）：瀏覽器內建的 View Transitions。樣式 css/core/swap.css（字首 vt-）。
//  swap(哪壹種, 要換的事)：先拍下現在的樣子，做「要換的事」，再從舊的變到新的。
//  zoomIn、zoomOut：牆上的圖放大成整頁、關掉飛回牆上原位。牆上那壹件要寫 data-pic="代號"，裡面的 .frame 就是會飛的那個。
//  walk：走去別的房間（ui_core.js 的 navTo）。
//  不支援的瀏覽器、減少動態、分頁沒在前面、牆上找不到那壹件：照原本的樣子直接換。「要換的事」壹定會做，只做壹次。
//  播的時候照樣能按（swap.css 的 pointer-events）；播到壹半又換，上壹段直接跳到底。
// ================================================================
import { $, stillMotion } from "./ui_dom.js";

export const canSwap = () => typeof document.startViewTransition === "function" && !document.hidden && !stillMotion();

let now = null, tagged = null;
const tag = el => { if (tagged) tagged.style.viewTransitionName = ""; tagged = el || null; if (el) el.style.viewTransitionName = "vt-art"; }; // 同名的只能有壹個，不然整段不播
// 回傳 { changed：換好了, ready：開始播了（沒播成是 false）, end：播完了 }
export function swap(kind, change) {
  if (!canSwap()) { change(); return { changed: Promise.resolve(), ready: Promise.resolve(false), end: Promise.resolve() }; }
  const root = document.documentElement, me = now = {};
  root.dataset.vt = kind;
  const t = document.startViewTransition(change);
  const ready = t.ready.then(() => true, () => false); // 中途被下壹段換掉、視窗在背景：不算錯
  return { changed: t.updateCallbackDone, ready, end: t.finished.catch(() => {}).then(() => { if (now !== me) return; now = null; tag(null); delete root.dataset.vt; }) };
}

// 走去別的房間：只拍 #room。舊的先快速淡掉，新的才上來；上下兩條選單沒有拍，照樣能按。「進房間」原本的淡入拿掉，兩個只留壹個
// 很慢的手機：除了畫新房間，光是拍照就多等超過 WAIT 毫秒，有兩次就不播了，直接換（重開網頁再試）
const WAIT = 200; let late = 0;
export function walk(change) {
  if (late > 1 || !canSwap()) { change(); return; }
  tag(null);
  const room = $("#room"), at = room.getBoundingClientRect(), css = document.documentElement.style;
  const t0 = performance.now(); let own = 0;
  swap("room", () => {
    const t1 = performance.now(); change(); const s = $("#room > .screen"), to = room.getBoundingClientRect(); if (s) s.classList.remove("enter");
    css.setProperty("--vt-x", at.left - to.left + "px"); css.setProperty("--vt-y", at.top - to.top + "px"); // 舊房間捲到壹半、寬度不壹樣：留在原本的位置淡掉
    own = performance.now() - t1;
  }).ready.then(ok => { if (ok && performance.now() - t0 - own > WAIT) late++; });
}

// 牆上那壹件的框。捲到看不見的地方就不飛
function onWall(key) {
  const el = [...document.querySelectorAll("[data-pic]")].find(x => x.dataset.pic === key), f = el && el.querySelector(".frame");
  if (!f) return null;
  el.dispatchEvent(new Event("fitnow", { bubbles: true })); // 剛重畫的牆還沒算好大小：請它現在就算（gallery_hang.js）
  const r = f.getBoundingClientRect(); return r.width && r.bottom > 0 && r.top < innerHeight ? f : null;
}
// layer：整頁的框（.focus-layer）；art：裡面的大圖；put：把 layer 放進頁面。等到放好才往下走，回傳的 end 是播完的時候
export async function zoomIn(key, layer, art, put) {
  const from = canSwap() ? onWall(key) : null;
  if (!from) { put(); requestAnimationFrame(() => layer.classList.add("in")); return { end: Promise.resolve() }; }
  tag(from);
  const s = swap("zoom", () => { put(); layer.classList.add("in", "flown"); tag(art); });
  await s.changed;
  return { end: s.end };
}
// change：拿掉 layer、重畫後面的房間
export function zoomOut(key, art, change) {
  if (!canSwap() || !onWall(key)) { change(); return; }
  tag(art);
  swap("zoom", () => { change(); const s = $("#room > .screen"); if (s) s.classList.remove("enter"); tag(onWall(key)); }); // 畫飛回去，後面的房間就不再滑壹次
}
