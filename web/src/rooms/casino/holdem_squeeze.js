// ================================================================
//  德州：每手自己的兩張底牌先蓋著，自己翻（翊文 12-26）。只有賭神版，傳統版牌直接看得到。
//    點壹下（或 Enter）：兩張直接翻開。往上拖：放大，牌角跟著手指捲起來（holdem_items_3d.js，要拖的時候才用到）
//    只剩 RUSH 秒、翻了公共牌、蓋牌、這手打完：自己翻開，不會害人來不及看
//  只有自己的畫面知道：什麼都不送給伺服器，也不出聲，別人看不出你有沒有先看牌。
//    startsDown(prev, v)／stillDown(down, v, left)  這手要不要先蓋著；還能不能蓋著。down 是第幾手
//    hideMine(st, v)     蓋著的時候，畫面拿到的底牌是 -1：「你有三條 K」和牌型表才不會先寫出來。搓的時候是空的（放大的那兩張在畫布上）
//    dealt(st, prev, v)  收到新的樣子叫壹次；openMine(st) 翻開；squeezeOff(st) 離桌、關掉；lookFirst(st) 還沒看牌就要放籌碼
//    tapOn(st, on)       每次重畫完叫：蓋著的牌上面那顆看不見的大按鈕
//    seeNow()／seeFlip(st)  「直接看牌」的開關（翊文 12-27：「要加」）：預設關，記在這台裝置。打開就不蓋，按鈕壹下就送
//  st 用到：down 第幾手蓋著、sq 正在搓的那包、tap 按鈕、snap 這次重畫不要飛牌、redraw 重畫
// ================================================================
import { h, motionOff, note } from "../../core/ui_dom.js";
import { gpuOk } from "../../fx/gl_ok.js";

export const RUSH = 5;
const SEE_KEY = "pm-cas-hd-see", TIP_KEY = "pm-cas-hd-rub", TIPS = 3, PULL = 10; // 說明只出現三手；拖多遠才算搓
const mineOf = v => v && v.seats.find(s => s.me), playing = s => !!s && (s.st === "in" || s.st === "allin") && (s.hole || []).length === 2 && s.hole.every(c => c >= 0);
export const startsDown = (prev, v) => v.ed === "god" && !!prev && prev.pid === v.pid && prev.hand !== v.hand && v.phase === "play" && !v.street && playing(mineOf(v)); // 只有賭神版（決定 0272）。重新整理、中途進來：不蓋，多半已經看過了
export function stillDown(down, v, left) { const me = mineOf(v); return down === v.hand && v.phase === "play" && !v.street && playing(me) && !(v.toAct === me.uid && left <= RUSH); }
export const hideMine = (st, v) => (v && st.down != null && st.down === v.hand ? Object.assign({}, v, { seats: v.seats.map(s => (s.me ? Object.assign({}, s, { hole: st.sq ? [] : [-1, -1] }) : s)) }) : v);

let see = null; // 這次打開以後按過的；裝置不給記也還算數
export const seeNow = () => { if (see == null) try { see = localStorage.getItem(SEE_KEY) === "1"; } catch (e) { see = false; } return see; };
export function seeFlip(st) { see = !seeNow(); try { localStorage.setItem(SEE_KEY, see ? "1" : "0"); } catch (e) { /* 記不住就這次算數 */ } if (see) openMine(st); return see; }

let mod = null; const load = () => mod || (mod = import("./holdem_items_3d.js").catch(e => { mod = null; throw e; }));
const tips = () => { try { return +localStorage.getItem(TIP_KEY) || 0; } catch (e) { return TIPS; } };

export function dealt(st, prev, v) {
  if (st.sq && st.down !== v.hand) st.sq.stop();
  if (startsDown(prev, v) && !seeNow() && !motionOff() && !document.hidden) { st.down = v.hand; st.tip = tips() < TIPS; if (st.tip) try { localStorage.setItem(TIP_KEY, String(tips() + 1)); } catch (e) { /* 記不住就再說壹次 */ } const hole = mineOf(v).hole.slice(); setTimeout(() => { if (st.down === v.hand && !st.sq && gpuOk()) load().then(m => m.prepSqueeze(hole)).catch(() => { /* 拖的時候再試 */ }); }, 900); /* 等發牌飛完 */ }
  else if (st.down != null && !stillDown(st.down, v, 99)) openMine(st, v.phase !== "play");
}
// 翻開。正在搓：沒翻的那張先翻完、縮回手邊；now：不等，馬上收掉
export function openMine(st, now) { if (st.down == null) return; if (st.sq) { if (now) st.sq.stop(); else st.sq.open(); return; } st.down = null; }
// 牌還蓋著就按跟注、加注、全下：第壹下只翻牌，看過再按壹次才送。回 true＝這壹下不要送
export function lookFirst(st) { if (st.down == null) return false; openMine(st); note("先看壹下你的牌，再按壹次才會放籌碼。"); st.redraw(); return true; }
export function squeezeOff(st) { st.down = null; if (st.sq) st.sq.stop(); if (st.tap) st.tap.remove(); }
// 縮回去、換成放大的那壹下，桌上的牌直接換，不要再從荷官那邊飛壹次
const snap = st => { st.snap = true; st.redraw(); st.snap = false; };

async function rub(st, grab) {
  if (!gpuOk()) { openMine(st); st.redraw(); return; } // 沒有顯示卡：拖也是直接翻開
  const down = st.down, m = await load(), el = st.m.surface.querySelector(".at-me .cas-hand"), me = mineOf(st.view); if (st.down !== down || st.sq || !el || !me) return;
  let over = false; const job = m.squeeze(el, { cards: me.hole.slice(), host: st.m.surface, grab: grab.on ? grab : null, done() { over = true; st.sq = null; if (st.down === down) st.down = null; snap(st); } });
  if (!over) { st.sq = job; snap(st); }
}
function tapEl(st) {
  let grab = null;
  const open = () => { if (st.sq) return; openMine(st); st.redraw(); };
  const el = h("button", { type: "button", class: "hdq-tap", "aria-label": "翻開你的兩張底牌" }, h("small", { "aria-hidden": "true" }, "往上拖慢慢看"), h("b", { "aria-hidden": "true" }, "翻開"));
  el.addEventListener("pointerdown", e => { grab = { id: e.pointerId, x: e.clientX, y: e.clientY, on: true, far: false }; el.setPointerCapture(e.pointerId); });
  el.addEventListener("pointermove", e => { if (!grab || grab.far || grab.y - e.clientY < PULL) return; grab.far = true; const r = el.getBoundingClientRect(); grab.i = grab.x < r.left + r.width / 2 ? 0 : 1; rub(st, grab).catch(() => { grab = null; open(); }); });
  const up = () => { if (grab) grab.on = false; }; el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  el.addEventListener("click", e => { e.stopPropagation(); const far = grab && grab.far; grab = null; if (!far) open(); });
  return el;
}
export function tapOn(st, on) {
  const hand = on && st.down != null && !st.sq && st.m.surface.querySelector(".at-me .cas-hand"); if (!hand) { if (st.tap) st.tap.remove(); return; }
  const el = st.tap || (st.tap = tapEl(st)), a = st.m.surface.getBoundingClientRect(), r = hand.getBoundingClientRect(); el.classList.toggle("tip", !!st.tip);
  el.style.cssText = `left:${r.left - a.left - 4}px;top:${r.top - a.top - 4}px;width:${r.width + 8}px;height:${r.height + 8}px`; if (!el.isConnected) st.m.surface.append(el);
}
