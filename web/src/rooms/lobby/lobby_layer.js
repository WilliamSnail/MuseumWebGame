// 大廳導覽圖上多的壹層（導演本第二版 §9 第一期，灰塊版面）：
//  - 地板上落下來的壹條細光（1/4 起；光從頭頂的縫透下，不是畫在圖的邊上）
//  - 1/7 灰和紙從畫面最前面掉下去（只演壹次）
//  - 「圖」鈕（1/7 才出現）：把第 00 張半透明疊在大廳上，再按收起來
// 都是疊在底圖（land.webp／port.webp）上的層，不動底圖；房間名牌、按鈕在它上面。
// 草稿圖只在本機看：web/public/lobby/_draft00.png（git 不收，見 .git/info/exclude）；沒有圖時疊圖用灰塊。
import { UI, h } from "../../core/ui_dom.js";
import { ADDONS } from "../../core/ui_core.js";
import { todayStr } from "../../../../shared/core/logic_base.js";

export const SHAFT_FROM = "2027-01-04"; // 細光
export const PAPER_FROM = "2027-01-07"; // 圖鈕、掉紙

const on = (from) => !!UI.paperPreview || todayStr() >= from;

function mountLayer(map, portrait) {
  if (!on(SHAFT_FROM)) return;
  // 細光：從畫面上方斜斜落到地板，約 40% 寬，淡，不閃
  map.append(h("span", { class: "l2-shaft" + (portrait ? " port" : ""), "aria-hidden": "true" }, h("i")));
  if (!on(PAPER_FROM)) return;
  // 掉紙：灰和紙從最前面（畫面下緣）往公佈欄（任務板那間）掉，越掉越小；同次遊戲只演壹次
  if (!UI.paperFell && (UI.paperPreview === "fall" || todayStr() === PAPER_FROM)) {
    UI.paperFell = true;
    map.append(h("span", { class: "l2-fall", "aria-hidden": "true" }, h("i", { class: "dust" }), h("i", { class: "sheet" })));
    setTimeout(() => { const f = map.querySelector(".l2-fall"); if (f) f.remove(); }, 3200);
  }
  // 疊圖：電腦（橫式）照校準疊在底圖上、放在房間名牌下面；手機直拿的大廳是另壹張平面圖，房間排法不同，
  // 溫室蓋的畫廊、圖書館、手作坊在直式不相鄰，所以手機改成「點開全畫面看橫的」，不疊（Yuga 12-18 的備案）
  const img = () => h("img", { src: "/lobby/_draft00.png", alt: "", onerror: e => e.target.replaceWith(h("span", { class: "gray" }, "第 00 張（草稿圖不在這台機器上）")) });
  const label = () => (UI.paperOpen ? "收起圖" : "圖");
  let paper = null, view = null;
  const btn = h("button", { type: "button", class: "l2-papbtn", "aria-pressed": "false", title: "第 00 張" }, h("b", null, "圖"));
  const close = () => { UI.paperOpen = false; if (paper) paper.hidden = true; if (view) { view.remove(); view = null; } btn.setAttribute("aria-pressed", "false"); btn.firstChild.textContent = "圖"; };
  const open = () => {
    UI.paperOpen = true; btn.setAttribute("aria-pressed", "true"); btn.firstChild.textContent = "收起圖";
    if (portrait) {
      view = h("div", { class: "l2-papview", role: "dialog", "aria-label": "第 00 張" }, h("div", { class: "pv-bar" }, h("b", null, "第 00 張"), h("small", null, "左右滑動看全部"), h("button", { type: "button", class: "pv-x", onClick: close }, "收起")), h("div", { class: "pv-scroll" }, h("div", { class: "pv-img" }, h("img", { class: "pv-land", src: "/lobby/land.webp", alt: "" }), img())), h("button", { type: "button", class: "pv-hold", "aria-label": "按住看我們的大廳" }, "按住看大廳"));
      document.body.append(view);
      // 打開先停在樓梯和黑白格小房間那一帶（1/7 只有這裡有東西）
      const sc = view.querySelector(".pv-scroll"); requestAnimationFrame(() => { sc.scrollLeft = sc.scrollWidth * 0.74 - sc.clientWidth / 2; });
      const hold = view.querySelector(".pv-hold"), on = v => view && view.classList.toggle("peek", v);
      ["pointerdown"].forEach(ev => hold.addEventListener(ev, e => { e.preventDefault(); on(true); }));
      ["pointerup", "pointercancel", "pointerleave"].forEach(ev => hold.addEventListener(ev, () => on(false)));
    } else if (paper) paper.hidden = false;
  };
  if (!portrait) { paper = h("div", { class: "l2-paper", "aria-hidden": "true" }, img()); paper.hidden = !UI.paperOpen; const land = map.querySelector(".l2-land"); if (land) land.after(paper); else map.prepend(paper); }
  btn.onclick = () => (UI.paperOpen ? close() : open());
  if (UI.paperOpen) { UI.paperOpen = false; open(); }
  map.append(btn);
}
ADDONS.lobbyLayer = mountLayer;
