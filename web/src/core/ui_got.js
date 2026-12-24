// ================================================================
//  拿到徽章、配方、新材料：立體的東西翻出來亮壹下，再飛去它的房間（12-24）。提示的那行字照舊，這裡只多演壹段。
//    gotShow(事件們)  ui_core.js 的 showEvents 叫；壹次最多演 GOT_MAX 樣，其他只有字
//  不擋按鈕、不用等它。減少動態、沒有顯示卡、分頁在背景、在地下：不演。骰子、揭曉正在用畫布：等它收掉再演，等太久就算了。
//  立體的部分在 fx/got_3d.js，第壹次拿到才載。
// ================================================================
import { $$, quietNotices, stillMotion } from "./ui_dom.js";
import { gpuOk } from "../fx/gl_ok.js";

export const GOT_MAX = 3, WAIT_MS = 9000;
const HOME = { badge: "codex", recipe: "codex", unlock: "workshop" };
// 事件裡要演的（"deed" 的帽子 ui_caps.js 有自己的卡片，不重複）
export const gotList = events => (events || []).filter(e => HOME[e.type] && !(e.type === "unlock" && e.how === "deed")).slice(0, GOT_MAX).map(e => ({ kind: e.type, id: e.id, cat: e.cat, name: e.name, room: HOME[e.type] }));

// 飛去哪：看得到的那個房間鈕；手機的房間收在選單裡，就飛去選單鈕
const seen = el => { const r = el.getBoundingClientRect(); return r.width > 4 && r.height > 4 && r.top < innerHeight && r.bottom > 0 && r.left < innerWidth && r.right > 0; };
export const homeOf = room => [...$$(`.tabbar [data-room="${room}"], .nav-links [data-room="${room}"]`), ...$$(".tb-menu, .menu-btn")].find(seen) || null;
const bump = el => { if (el && el.animate) el.animate([{ transform: "scale(1)" }, { transform: "scale(1.22)", filter: "brightness(1.5)", offset: 0.35 }, { transform: "scale(1)" }], { duration: 420, easing: "ease-out" }); };

let line = Promise.resolve();
const rest = ms => new Promise(ok => setTimeout(ok, ms)), blocked = () => document.hidden || stillMotion() || !!document.querySelector(".crate-canvas");
export function gotShow(events) {
  const list = gotList(events); if (!list.length || quietNotices() || blocked() || !gpuOk()) return line;
  return (line = line.then(() => play(list)).catch(() => { /* 演不出來：字已經有了 */ }));
}
async function play(list) {
  const m = import("../fx/got_3d.js"), t0 = performance.now(); m.catch(() => {});
  while (document.querySelector(".gl-over")) { if (performance.now() - t0 > WAIT_MS) return; await rest(200); }
  const x = await m; if (blocked()) return;
  const host = document.createElement("div"); host.className = "got-fly"; host.setAttribute("aria-hidden", "true"); document.body.append(host);
  try { await x.gotPlay(host, list, it => homeOf(it.room), bump); } finally { host.remove(); }
}
