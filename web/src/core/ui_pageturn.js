// ================================================================
//  書的翻頁（12-24）：舊的那頁連字壹起彎起來翻走，新的字馬上就在底下，不用等它翻完。往回翻就是反過來蓋上。
//    pageReady(書)  翻開書的時候叫，先載立體的部分；turnPage(書, 往哪邊, 換字)  翻壹頁
//  還沒載好、減少動態、沒有顯示卡、畫布有人在用（骰子、拿到徽章）：直接換字，跟以前壹樣。
//  翻到壹半又按：上壹張馬上收掉，翻新的。立體的部分在 fx/page_3d.js。
// ================================================================
import { stillMotion } from "./ui_dom.js";
import { gpuOk } from "../fx/gl_ok.js";
import { solid3d } from "../fx/gl_warm.js";

const box = solid3d("翻頁", () => import("../fx/page_3d.js"));
const can = () => !stillMotion() && !document.hidden && gpuOk();
export function pageReady(book) { if (can()) box.ready().then(x => x && x.paperReady(book)); }
let now = null; // 正在翻的那壹張
export function turnPage(book, d, draw) {
  if (now) { now.end(); now = null; }
  const x = can() && !document.querySelector(".gl-over") ? box.now() : null; if (!x) { pageReady(book); draw(); return false; }
  let old = null; try { old = x.readPage(book); } catch (e) { /* 拍不到字：直接換 */ }
  draw(); if (!old) return false;
  const pg = book.querySelector(".page"); if (pg) pg.classList.remove("enter"); // 進場的動畫會往下偏幾像素，拿掉才量得準
  try { const t = now = x.pagePlay(book, d, old); if (t) t.done.then(() => { if (now === t) now = null; }); return !!t; } catch (e) { now = null; return false; }
}
