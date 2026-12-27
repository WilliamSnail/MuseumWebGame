// ================================================================
//  畫面共用的底層：UI 狀態、建 DOM 的小工具（h、$、btn、icon…）、計時器。
//  12-05 從 ui_core.js 拆出來（收尾：單檔不超過 1,200 行），內容沒改。這支在 ui_core 下面：ui_core import 它，它不 import ui_core。
//  別的畫面檔要用這些，從這支 import（不要再從 ui_core 拿）。
// ================================================================
import { CHIME, chimeCount, chimeDue, taipeiHour } from "../../../shared/social/applause.js";
import { ART } from "./art.js";
import { FX } from "../fx/fx.js";

export const UI = { screen: "title", params: {}, held: null, undo: [], timers: [], lastInput: Date.now(), busy: false, cleanup: [] };
export const covered = () => UI.busy || !!document.querySelector(".mini-layer, .ask, .nb-layer, .wkc-layer, .fx-overlay, .fx-roll-card, .fx-spot-card, .m-door"); // 上面開著東西（賭場也是一層，底下的 UI.screen 還是大廳）：要自己跳出來的先等
// 視窗、卡片開著過了早上五點：重畫（boot.js 的 tick 換日時發 newday）。box 從畫面上拿掉以後，下次自己不聽了
export function onNewDay(box, draw) { const on = () => (box.isConnected ? draw() : document.removeEventListener("newday", on)); document.addEventListener("newday", on); }
// ---------- 建 DOM 的小工具 ----------
// 瀏覽器的 append / replaceChildren 會把 null 印成「null」字樣；這裡先把 null、false 濾掉
if (typeof Element !== "undefined") {
  ["append", "prepend", "replaceChildren"].forEach(name => {
    const orig = Element.prototype[name];
    if (!orig || orig.__pm) return;
    const f = function (...kids) { return orig.apply(this, kids.filter(k => k != null && k !== false)); };
    f.__pm = true;
    Element.prototype[name] = f;
  });
}
// 手機橫著拿（高度只有 360～430）：版面用 css/core/landscape.css。「導覽圖用直的那張」只在寬度窄、而且不是橫著的手機才算（決定 0043）
export const LANDSCAPE_Q = "(max-height: 500px) and (orientation: landscape)";
export function planPortrait() { return matchMedia("(max-width: 760px)").matches && !matchMedia(LANDSCAPE_Q).matches; }
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k === "html") el.innerHTML = v;
    else if (k === "text") el.textContent = v;
    else if (k === "style" && typeof v === "object") Object.entries(v).forEach(([sk, sv]) => { if (sk.startsWith("--")) el.style.setProperty(sk, String(sv)); else el.style[sk] = sv; }); // CSS 變數（--i）要用 setProperty
    else if (k === "dataset") Object.assign(el.dataset, v);
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2).toLowerCase(), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
  }
  return el;
}
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const icon = (name, cls) => h("span", { class: "ic " + (cls || ""), html: ART.icon(name), "aria-hidden": "true" });
// 彩色的小圖示（兌換所、週章；art.js 的 CICONS）：大小跟 icon 壹樣，顏色是自己的
export const cicon = (name, cls) => h("span", { class: "ic cic " + (cls || ""), html: ART.cicon(name), "aria-hidden": "true" });
export const btn = (label, onClick, cls = "", extra = {}) => h("button", Object.assign({ class: "btn " + cls, type: "button", onClick }, extra), label);
export const wait = ms => new Promise(r => setTimeout(r, motionOff() ? Math.min(ms, 120) : ms));
export const motionOff = () => document.body.classList.contains("reduce-motion");
export const stillMotion = () => motionOff(); // 不看裝置的「減少動態」（翊文 11-15：現在大家不需要這個功能；tools/check/code_rules.cjs 第 30 條擋著）
export const holdFor = ms => new Promise(r => setTimeout(r, ms)); // 要讓人看字的等待：動畫減量也不縮短
export function later(fn, ms) { const t = setTimeout(fn, ms); UI.timers.push(t); return t; }
export function every(fn, ms) { const t = setInterval(fn, ms); UI.timers.push(t); return t; }
export function clearTimers() { UI.timers.forEach(t => { clearTimeout(t); clearInterval(t); }); UI.timers = []; UI.cleanup.forEach(f => { try { f(); } catch (e) { /* 已經拿掉了 */ } }); UI.cleanup = []; }
// 看畫面用的網址（開發版、帶 #畫面）不跳提示和通知卡：不然每張圖都要先關掉壹堆舊通知（翊文 12-18）。要看提示：網址加 &notice，或用 #toast
export const quietNotices = () => !!import.meta.env.DEV && typeof location !== "undefined" && location.hash.length > 1 && !/^#toast/.test(location.hash) && !/[?&#]notice\b/.test(location.search + location.hash);
export const note = (text, tone, ms, action) => quietNotices() ? null : FX.toast(text, { tone, ms: Math.max(ms || 0, 6500, 2600 + String(text).length * 90), action }); // action：{ label, run }，toast 上多一顆按鈕（例如「去看看」）。提示壹律至少 6.5 秒，字越多留越久（翊文 11-08：「你一天內掉太多理智了」這種說明太快消失，至少要 6 秒）
export const bankSay = r => { ((r && r.bankNotes) || []).forEach(t => note(t, "good")); return r; }; // 伺服器回提示（利息、成交、跟單抽成…）的同時就從錢包拿掉：拿到銀行回應的畫面要叫這個（賭場面板是荷官自己說）
export const snd = (n, a) => FX.sound.play(n, a);
// 整點鐘聲（11-16）：每 15 秒看台灣時間，剛跨過整點就滴答、再敲 12 小時制的鐘點下。所有畫面都響（音量、靜音照舊）；剛開遊戲不補敲、分頁在背景不敲
let chimeLast = null;
function chimeCheck() {
  const now = Date.now(), due = chimeDue(chimeLast, now);
  chimeLast = now;
  if (!due || document.hidden) return;
  const n = chimeCount(taipeiHour(now));
  if (!FX.sound.load) return;
  // 兩個檔都到手才開始；每一下用 delay 一次排好（不走計時器：換畫面不會打斷，分頁被放慢也不會幾下一起響）
  FX.sound.load([CHIME.tick, CHIME.strike]).then(ok => {
    if (!ok || document.hidden) return;
    sndFile(CHIME.tick, CHIME.tickVol);
    for (let i = 0; i < n; i++) sndFile(CHIME.strike, CHIME.strikeVol, { delay: (CHIME.strikeAfterMs + i * CHIME.strikeGapMs) / 1000 });
  });
}
export function startChime() { if (chimeLast != null) return; chimeLast = Date.now(); setInterval(chimeCheck, CHIME.checkMs); }
// 短慶祝（11-16 翊文：拍賣成交、地下打贏）：壹層不擋操作的粒子。gold ＝金粉紙屑從上面落下＋四邊金光閃壹下（拍賣）；calm ＝柔光點從中間升起散開（打贏，安撫的調性，沒有刀劍和血）。
// 位置用編號算（不用亂數，每次壹樣）。celebrateEl 回元素（放進舞台裡）；celebrate 蓋在整個畫面上，2.4 秒後自己拿掉
export function celebrateEl(kind) {
  const n = kind === "gold" ? 34 : 22, bits = [];
  for (let i = 0; i < n; i++) {
    const a = (i * 137.5) % 360, r = ((i * 53) % 100) / 100;
    bits.push(h("i", { style: { "--x": kind === "gold" ? ((i * 29) % 100) + "%" : 50 + Math.cos(a * Math.PI / 180) * 6 + "%", "--dx": Math.cos(a * Math.PI / 180) * (30 + r * 90) + "px", "--dy": Math.sin(a * Math.PI / 180) * (20 + r * 70) + "px", "--d": ((i * 37) % 60) * 10 + "ms", "--s": 5 + ((i * 7) % 6) + "px", "--rot": ((i * 83) % 360) + "deg", "--c": kind === "gold" ? ["#F3D27A", "#E6B84A", "#FBEFD9", "#C9962E"][i % 4] : ["#FFFFFF", "#CFE6FF", "#FBEFD9"][i % 3] } }));
  }
  return h("div", { class: "cel cel-" + kind, "aria-hidden": "true" }, ...bits);
}
export function celebrate(kind) {
  if (typeof document === "undefined") return;
  const el = celebrateEl(kind);
  el.classList.add("cel-screen");
  document.body.append(el);
  setTimeout(() => el.remove(), 2400);
}
// 播音效檔（11-15，Pixabay 素材；id 和來源在 shared/game/sfx_files.js）。g 音量 0～1
export const sndFile = (id, g, opt) => { if (FX.sound.file) FX.sound.file(id, g, opt); }; // opt.duck：放的時候背景音樂讓開；opt.solo 見 fx_sound.js
export const sndLoad = ids => (FX.sound.load && ids.length ? FX.sound.load(ids) : Promise.resolve(false)); // 等一下會放的檔先抓起來；回傳 Promise，抓好再放
// 手機大小（直拿、橫拿）：最上面是儀表、底下是分頁列（css/core/status_bar_phone.css 用同壹條）
export const PHONE_Q = "(max-width: 760px), (max-height: 500px) and (orientation: landscape)";
