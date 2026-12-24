// ================================================================
//  展廳主題成立：燈壹盞壹盞亮起來（12-24）。這裡管什麼時候演，立體的部分在 fx/lights_3d.js，快成立才載。
//    themeTurn(放之前的主題, 放之後的主題)  放上作品的時候叫：換成新的主題就記下來
//    lightsDue(這次進來的 params, 還差幾件)  展廳畫好以後叫：有記下來的就演
//  同壹次走進展廳，壹個主題只演壹次（換壹件又換回來不會壹直演）。挑收藏的大格子開著：等它關。離開展廳就算了。
//  不擋按鈕、不用等它。減少動態、沒有顯示卡：不演，大旗照樣換。
// ================================================================
import { flyShow } from "../../core/ui_got.js";
import { $, $$, UI, covered, later, snd } from "../../core/ui_dom.js";

const load = () => import("../../fx/lights_3d.js");
let due = null, visit = null, shown = new Set(), waiting = false;
export const themeTurn = (before, after) => { if (after && after !== before && !shown.has(after)) due = after; else if (!after) due = null; };
export function lightsDue(params, more) {
  if (visit !== params) { visit = params; shown = new Set(); }
  if (more === 1) load().catch(() => {}); // 再壹件就成立：先載好
  if (due && !waiting) { waiting = true; later(soon, 60); }
}
function soon() {
  if (!due || UI.screen !== "hall" || !$(".xh.me")) { waiting = false; due = null; return; }
  if (covered()) { later(soon, 300); return; }
  waiting = false; shown.add(due); due = null;
  flyShow(load, x => { const wall = $(".xh.me .xh-wall"), flag = wall && $(".xh-flag.on", wall); return flag ? x.lightsPlay(wall, [...$$(".xh-p.full", wall)], flag, { lamp: () => snd("click"), flag: () => snd("unlock") }) : null; });
}
