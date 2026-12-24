// ================================================================
//  立體的畫面先準備好（12-23，翊文：「立體的21點也會先顯示平面一秒，然後才變成立體的，其他介面的骰子也是」）
//    const box = solid3d(名字, 載入, 先準備)
//      box.now()    載好了就直接給（同壹格就能用，不會先看到平面的）；還沒好回 null
//      box.ready()  等它載好；不能用、載不到回 null
//      載入：() => Promise（import() 立體的檔、等材質圖）；先準備：東西 => 壹串小步驟，編畫法、把圖傳給顯示卡，每步都要短
//    warmStart()  進館以後，瀏覽器閒下來才壹樣壹樣準備；boot.js 叫壹次。省流量模式、不能用 WebGL、自動化瀏覽器（網址沒有 &warm）不做
//    HOLD_MS  還沒好的時候先放同色的底，最多放這麼久，再久就給平面的，讓人先玩
//  這個檔不能 import three.js（壹般畫面檔會 import 它）。
// ================================================================
import { webglOk } from "./gl_ok.js";

export const HOLD_MS = 2500;
const boxes = [];
export function solid3d(name, load, warm) {
  let got = null, asked = null;
  const box = { name, warm, now: () => got, ready() { return asked || (asked = load().then(x => (got = x), () => { asked = null; return null; })); } }; // 載不到：下次再試
  boxes.push(box); return box;
}
const idle = () => new Promise(ok => { const go = () => (document.hidden || document.querySelector(".crate-canvas") ? setTimeout(go, 1000) : window.requestIdleCallback ? requestIdleCallback(() => ok(), { timeout: 3000 }) : setTimeout(ok, 120)); go(); }); // 分頁在背景、人在地下（地下自己是立體的，很忙）就先等
const tell = t => { document.documentElement.dataset.warm3d = t; }; // 檢查用（tools/dev/perf_gl.cjs）
let begun = false;
export async function warmStart() {
  if (begun) return; begun = true;
  if ((navigator.webdriver && !/[?&]warm\b/.test(location.search)) || (navigator.connection && navigator.connection.saveData)) { tell("不用"); return; }
  await new Promise(ok => setTimeout(ok, 2500)); await idle(); if (!webglOk()) { tell("不用"); return; }
  const t0 = performance.now();
  for (const b of boxes) { tell("準備中 " + b.name); await idle(); const x = await b.ready(); if (x && b.warm) try { for await (const _ of b.warm(x)) await idle(); } catch (e) { /* 沒準備好也沒關係：打開的時候再做 */ } }
  tell(`好了 ${Math.round(performance.now() - t0)} 毫秒`);
}
