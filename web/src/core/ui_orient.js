// 手機拿直的時候，請玩家轉橫（翊文 11-09：「手機介面改成橫向操作好了」，決定 0043）。
// 網頁鎖不了方向（iPhone 的 Safari 不能鎖；Android 只有全螢幕或裝成 App 才鎖得住），所以做兩件事：
//   1. 直拿的手機蓋一層提示（只用 CSS 判斷：orientation: portrait、寬 ≤ 760、pointer: coarse，轉橫就自己消失；電腦、平板、拉窄的視窗不受影響）。
//   2. 橫拿的版面在 css/core/landscape.css。
// 「先用直的」記在這台裝置（localStorage，不進存檔、不上傳）；設定頁可以再打開。規則在 shared/core/orient.js。
import { askLandscapeLock, readOrientSkip, writeOrientSkip } from "../../../shared/core/orient.js";
import { h } from "./ui_dom.js";

// 平板直拿用手機的排法（決定 0218）：把網頁開頭那行 viewport 改成 600 寬，瀏覽器就照 600 寬排、再放大填滿。css 和 innerWidth 看到的都是 600，現有的手機版整套照用。
//   只給：手指操作、沒有接滑鼠、直拿、視窗真的寬 761～999。轉橫、接上滑鼠、分割畫面變窄都會換回來。不寫 maximum-scale、user-scalable：玩家照樣可以兩指放大。
//   w：視窗原本的寬（不受這行影響）；upright：直拿；coarse：主要用手指；mouse：有接滑鼠。測試在 test/web/orient.test.cjs
export const VIEW_NORMAL = "width=device-width, initial-scale=1, viewport-fit=cover", VIEW_TABLET = "width=600, viewport-fit=cover";
export function viewportFor({ w, upright, coarse, mouse }) { return coarse && !mouse && upright && w >= 761 && w <= 999 ? VIEW_TABLET : VIEW_NORMAL; }
function watchTablet() {
  const meta = document.querySelector("meta[name=viewport]"), so = typeof screen !== "undefined" ? screen.orientation : null; if (!meta) return;
  const touch = matchMedia("(pointer: coarse)"), mouse = matchMedia("(any-pointer: fine) and (any-hover: hover)"), tall = matchMedia("(orientation: portrait)");
  // 直拿看螢幕的方向，不看視窗的形狀：打字時鍵盤會把視窗變矮，看起來像橫的
  const upright = () => (so && so.type ? so.type.startsWith("portrait") : typeof window.orientation === "number" ? window.orientation % 180 === 0 : tall.matches);
  // 寬乘上放大倍率才是視窗原本的寬：換成 600、玩家兩指放大，這個數字都不變
  const realW = () => { const v = window.visualViewport; return Math.round(v ? v.width * v.scale : window.innerWidth); };
  const set = () => { const want = viewportFor({ w: realW(), upright: upright(), coarse: touch.matches, mouse: mouse.matches }); if (meta.content !== want) meta.content = want; };
  for (const m of [touch, mouse, tall]) if (m.addEventListener) m.addEventListener("change", set);
  if (so && so.addEventListener) so.addEventListener("change", set);
  window.addEventListener("resize", set); set();
}

let skipMem = false; // 不能寫 localStorage 的環境（無痕、被擋）：只記在這次
// 有些瀏覽器光是「拿」localStorage 就會丟錯（被擋的時候）：包起來，讓 shared/core/orient.js 的 try 接得住
const store = () => {
  try { return window.localStorage; }
  catch (e) { const no = () => { throw e; }; return { getItem: no, setItem: no, removeItem: no }; }
};
export function orientSkipped() {
  return readOrientSkip(store(), skipMem);
}
export function setOrientSkip(on) {
  skipMem = !!on;
  writeOrientSkip(store(), !!on);
  document.body.classList.toggle("orient-skip", !!on);
}
// 第一次按按鈕（進館、開始）試一次鎖橫向；按「先用直的」不算，也不鎖
let lockTried = false;
export function tryLockLandscape() {
  if (!PROMPT_ON || lockTried) return false;
  lockTried = true;
  return askLandscapeLock(typeof screen !== "undefined" ? screen : null, matchMedia("(pointer: coarse)").matches) === "asked";
}

const PHONE = `<svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">
  <g class="or-phone-body"><rect x="21" y="8" width="22" height="40" rx="4"/><path d="M29 12h6M30 43h4"/></g>
  <path class="or-arrow" d="M12 52a22 22 0 0 0 40 0M52 52l-1-8M52 52l-8-1" opacity=".75"/></svg>`;

// 11-15 翊文：「手機就不用考慮橫的玩了」：直拿是主要的玩法，不再跳「把手機轉橫」、也不鎖橫向（決定 0043 改了，見 docs/決定/0043）。
//   PROMPT_ON 打開就恢復舊的行為；鍵盤高度（--kb）照舊量
const PROMPT_ON = false;
function build() {
  if (!PROMPT_ON) { document.body.classList.add("orient-skip"); return; }
  if (document.getElementById("orient")) return;
  document.body.classList.toggle("orient-skip", orientSkipped());
  const skip = h("button", { type: "button", class: "btn ghost or-skip", onClick: () => setOrientSkip(true) }, "先用直的");
  const card = h("div", { class: "or-card" },
    h("div", { class: "or-icon", html: PHONE }),
    h("p", { class: "or-t" }, "把手機轉橫，比較好玩"),
    h("p", { class: "or-s" }, "館裡的畫面是橫著排的。直著也能玩，只是比較擠。"),
    skip);
  document.body.append(h("div", { id: "orient", class: "orient", role: "dialog", "aria-modal": "true", "aria-label": "請把手機轉橫" }, card));
  document.addEventListener("click", e => {
    if (lockTried || !e.target.closest) return;
    if (e.target.closest("#orient") || orientSkipped()) return;
    if (e.target.closest("button, .m-door, .btn")) tryLockLandscape();
  }, true);
}

// 鍵盤跳出來（橫拿的手機高度只有 360～430，鍵盤會蓋掉大半）：量出被蓋住的高度，放在 --kb；
// css/core/landscape.css 用它把蓋在畫面上的框縮到鍵盤上面。點到輸入格時，把它捲到看得到的地方。
// 只設壹個 CSS 變數、只捲輸入格，電腦和直拿的版面不會用到 --kb。
function watchKeyboard() {
  const vv = window.visualViewport;
  if (!vv) return;
  const set = () => {
    const kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
    document.documentElement.style.setProperty("--kb", kb + "px");
  };
  vv.addEventListener("resize", set);
  vv.addEventListener("scroll", set);
  set();
  document.addEventListener("focusin", e => {
    const t = e.target;
    if (!t || !t.matches || !t.matches("input, textarea")) return;
    setTimeout(() => { try { if (t.isConnected) t.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (err) { /* 沒關係 */ } }, 320);
  });
}
// 手機的網址列、工具列收起來以後，畫面會變高；css 的 100svh 還是照「都露出來」時算，房間下面就空一塊（翊文 12-22：「這個空間有辦法填滿嗎」）。
// 這裡把現在真的看得到的高度寫進 --view-h，停住 0.3 秒才改一次：用 dvh 會邊滑邊變，整頁跟著跳（11-15）。打字時不改（鍵盤會把高度變矮）。
// 哪一廳要用，在 css 寫 --room-h: max(100svh, var(--view-h, 0px))。只給內容是清單的廳；圖會跟著高度放大縮小的不要用。
function watchViewHeight() {
  let t = 0;
  const set = () => { const a = document.activeElement; if (a && a.matches && a.matches("input, textarea")) return; document.documentElement.style.setProperty("--view-h", window.innerHeight + "px"); };
  const later = () => { clearTimeout(t); t = setTimeout(set, 300); };
  window.addEventListener("resize", later); document.addEventListener("focusout", later);
  set();
}
if (typeof document !== "undefined") {
  const start = () => { watchTablet(); build(); watchKeyboard(); watchViewHeight(); };
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
}
