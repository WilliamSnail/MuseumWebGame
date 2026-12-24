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
let due = null, visit = null, shown = new Set();
export const themeTurn = (before, after) => { if (after && after !== before && !shown.has(after)) due = after; else if (!after) due = null; };
export function lightsDue(params, more) {
  if (visit !== params) { visit = params; shown = new Set(); }
  if (more === 1) load().catch(() => {}); // 再壹件就成立：先載好
  if (due) later(soon, 60); // 重畫會把還沒到時間的 later 全部取消，所以每次畫好都重新排，不能記「已經在等了」（記了就永遠不演，12-24）
}
function soon(shut) { // shut：剛剛有大格子蓋著。關掉以後展廳會再重畫壹次，等它畫完，不然燈剛亮牆就換掉了
  if (!due || UI.screen !== "hall" || !$(".xh.me")) { due = null; return; }
  if (covered()) { later(() => soon(true), 300); return; }
  if (shut === true) { later(soon, 350); return; }
  shown.add(due); due = null;
  const find = () => { const wall = $(".xh.me .xh-wall"), flag = wall && $(".xh-flag.on", wall); return flag ? { wall, flag, peds: [...$$(".xh-p.full", wall)], fade: [...flag.parentElement.children].filter(x => x !== flag), keep: [flag, ...$$(".xh-l, .xh-score, .xh-plates > *", wall)] } : null; }; // 要亮的那壹刻才找：載入的時候牆可能換過
  flyShow(load, x => x.lightsPlay(find, { lamp: () => snd("click"), flag: () => snd("unlock") }));
}
