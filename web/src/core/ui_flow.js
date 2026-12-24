// 直拿手機的長清單整頁捲（圖鑑的 .big-tabs、銀行的 .bank-tabs）（css/core/onescreen_flow.css，12-24）：點現在的頁籤回最上面、點壹格先把說明牌貼在頁籤下面
const MQ = "(max-width: 560px) and (min-height: 501px) and (orientation: portrait)"; // 跟 onescreen_flow.css 壹樣
import { UI } from "./ui_dom.js";
export const flowOn = () => matchMedia(MQ).matches;

// 平常壹頁放得下的廳（委託）：高 700 以下才整頁捲
export function flowShort(root) {
  const m = matchMedia(MQ + " and (max-height: 700px)"), f = () => root.classList.toggle("onescreen-flow", m.matches);
  f(); m.addEventListener("change", f); UI.cleanup.push(() => m.removeEventListener("change", f));
}

// 捲到很下面，點現在這個頁籤就回最上面（不重畫，篩選留著）。在最上面的時候照原本的
document.addEventListener("click", e => {
  const b = e.target.closest?.(".onescreen-flow > .big-tabs > .seg-btn.on, .onescreen-flow > .bank-tabs > .bank-tabbtn.on");
  const other = !b && e.target.closest?.(".onescreen-flow > .big-tabs > .seg-btn"); if (other && flowOn() && window.scrollY) setTimeout(() => window.scrollTo(0, 0)); // 換頁籤：等它重畫完，從最上面看起
  if (!b || !flowOn() || window.scrollY < 40) return;
  e.stopPropagation(); e.preventDefault(); window.scrollTo(0, 0);
}, true);

// 頁籤黏住了就墊底色（onescreen-stuck）。說明牌已經捲走了：先貼在頁籤下面（cx-peek），再捲壹段就讓開。點的那格被蓋到，就捲到露出來
let now = null;
const stick = () => {
  const tabs = document.querySelector(".onescreen-flow > :is(.big-tabs, .bank-tabs)");
  if (tabs) tabs.classList.toggle("onescreen-stuck", flowOn() && window.scrollY > 0 && tabs.getBoundingClientRect().top <= parseFloat(getComputedStyle(tabs).top) + 1);
};
{ const room = document.getElementById("room"); if (room) { new MutationObserver(() => requestAnimationFrame(stick)).observe(room, { childList: true }); room.addEventListener("animationend", e => { if (e.target.parentNode === room) requestAnimationFrame(stick); }); } } /* 進場動畫在移的時候位置是偏的，播完再看一次 */ // 整頁重做以後頁籤是新的，要重新墊底色，不然後面的字透出來（12-24）
window.addEventListener("scroll", () => {
  stick();
  if (now && (!now.el.isConnected || Math.abs(window.scrollY - now.y) > 60)) { now.el.classList.remove("cx-peek"); now = null; }
}, { passive: true });
// low：說明牌在格子後面（圖鑑的牆），貼在畫面下面，不是頁籤下面
export function flowPeek(el, cell, low) {
  if (!flowOn()) return;
  el.classList.add("cx-peek");
  const a = el.getBoundingClientRect(), b = cell.getBoundingClientRect(), under = low ? b.bottom + 8 - a.top : a.bottom + 8 - b.top;
  if (under > 0) window.scrollBy(0, low ? under : -under);
  now = { el, y: window.scrollY };
}
