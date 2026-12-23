// 底部狀態列放不放得下、現在多高（12-23 從 ui_core.js 拆出來）。樣子在 css/core/status_bar.css，內容在 ui_core.js 的 buildStatus。
import { $, $$, PHONE_Q } from "./ui_dom.js";
import { num } from "../../../shared/core/logic_base.js";

// 手機那排用的短數字：十萬以上寫萬、億，最多壹位小數，壹律捨去（不會寫得比手上的多）；完整的在「更多」裡
export function numBrief(v) {
  if (!(v >= 1e5)) return num(v);
  const [x, u] = v >= 1e8 ? [v / 1e8, "億"] : [v / 1e4, "萬"];
  return (x >= 100 ? num(Math.floor(x)) : String(Math.floor(x * 10) / 10)) + " " + u;
}

// 狀態列真正的高度 → CSS 變數 --status-real（翊文 11-08 介面檢查第 3 項）：
// 狀態列在某些寬度會排成兩排，原本各頁底下的留白、跳出的視窗都照固定的 --status-h 算，就被蓋住。
// 手機上點 ⓘ 展開狀態列時不更新（那是暫時蓋在上面的）。
let statusRO = null;
// 量壹次狀態列現在多高，寫進 --status-real（ResizeObserver 沒叫到的時候也能自己叫，例如壹個畫面看得完的廳剛畫好）
export function syncStatusHeight() {
  const st = $("#status");
  if (!st || st.hidden || st.classList.contains("open")) return;
  // 電腦版（status_bar.css）：哪壹邊放不下，那壹邊的追蹤、怪癖只留圖示（icons）、再先收起「可能性」（less，發作加兩個怪癖才會遇到）；還是放不下 → 整條換省位置的排法
  const wings = $$(".st-wing", st), over = w => w.scrollWidth > w.clientWidth + 1;
  const fit = () => { wings.forEach(w => w.classList.remove("icons", "less")); ["icons", "less"].forEach(c => wings.filter(over).forEach(w => w.classList.add(c))); return !wings.some(over); };
  const desk = !matchMedia(PHONE_Q).matches; // 手機（含橫拿）是另壹種排法：css/core/status_bar_phone.css
  st.classList.toggle("st-tight", desk && innerWidth <= 1650);
  if (desk && !fit() && !st.classList.contains("st-tight")) { st.classList.add("st-tight"); fit(); }
  const hgt = Math.round(st.getBoundingClientRect().height);
  if (hgt > 0) document.documentElement.style.setProperty("--status-real", hgt + "px");
}
export function watchStatusHeight() {
  const st = $("#status");
  if (!st || typeof ResizeObserver === "undefined") return;
  if (statusRO) statusRO.disconnect(); // 狀態列重做過，裡面是新的格子
  statusRO = new ResizeObserver(() => syncStatusHeight());
  [st, ...st.querySelectorAll(".st-item, .st-extra, .st-bout")].forEach(e => statusRO.observe(e)); // 裡面的也看：多了怪癖、數字變長，外框不會變大
}
