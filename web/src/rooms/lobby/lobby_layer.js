// 大廳導覽圖上多的壹層（第壹期灰塊版面）：
//  - 地板上的壹條細光（SHAFT_FROM 起）
//  - 地上的小圖（PAPER_FROM～COPY_FROM），點了打開；第壹次有飄下來的動作
//  - 「舊圖」鈕（PAPER_FROM 起）：電腦把圖疊在大廳上，再按收起來；手機開全畫面
// 都是疊在底圖（land.webp／port.webp）上的層，不動底圖；房間名牌、按鈕在它上面。
// 圖在 web/public/lobby/plan-a.webp、plan-b.webp（COPY_FROM 起換），照大廳底圖的位置畫的，疊上去不用再校準。圖還沒放進來時用灰塊。
import { UI, h } from "../../core/ui_dom.js";
import { ADDONS } from "../../core/ui_core.js";
import { todayStr } from "../../../../shared/core/logic_base.js";

export const SHAFT_FROM = "2027-01-04"; // 細光
export const PAPER_FROM = "2027-01-07"; // 舊圖鈕、掉紙
export const COPY_FROM = "2027-01-09"; // 換第二張圖，地上那張收掉
const copied = () => (UI.paperPreview ? UI.paperPreview === "copy" : todayStr() >= COPY_FROM), plan = () => "/lobby/plan-" + (copied() ? "b" : "a") + ".webp";

const on = (from) => !!UI.paperPreview || todayStr() >= from;

function mountLayer(map, portrait) {
  if (!on(SHAFT_FROM)) return;
  // 細光：從畫面上方斜斜落到地板，約 40% 寬，淡，不閃
  map.append(h("span", { class: "l2-shaft" + (portrait ? " port" : ""), "aria-hidden": "true" }, h("i")));
  if (!on(PAPER_FROM)) return;
  // 疊圖：電腦（橫式）照校準疊在底圖上、放在房間名牌下面；手機直拿的大廳是另壹張平面圖，房間排法不同，
  // 溫室蓋的畫廊、圖書館、手作坊在直式不相鄰，所以手機改成「點開全畫面看橫的」，不疊（Yuga 12-18 的備案）
  const img = () => h("img", { src: plan(), alt: "", onerror: e => e.target.replaceWith(h("span", { class: "gray" }, "第 00 張（圖還沒放進來）")) });
  let paper = null, view = null;
  const btn = h("button", { type: "button", class: "l2-papbtn", "aria-pressed": "false", title: "第 00 張" }, h("b", null, "舊圖"));
  const close = () => { UI.paperOpen = false; if (paper) paper.hidden = true; if (view) { view.remove(); view = null; } btn.setAttribute("aria-pressed", "false"); btn.firstChild.textContent = "舊圖"; };
  const open = () => {
    UI.paperOpen = true; btn.setAttribute("aria-pressed", "true"); btn.firstChild.textContent = "收起圖";
    if (portrait) {
      view = h("div", { class: "l2-papview", role: "dialog", "aria-label": "第 00 張" }, h("div", { class: "pv-bar" }, h("b", null, "第 00 張"), h("small", null, "左右滑動看全部"), h("button", { type: "button", class: "pv-x", onClick: close }, "收起")), h("div", { class: "pv-scroll" }, h("div", { class: "pv-img" }, h("img", { class: "pv-land", src: "/lobby/land.webp", alt: "" }), img())), h("button", { type: "button", class: "pv-hold", "aria-label": "按住看我們的大廳" }, "按住看大廳"));
      document.body.append(view);
      // 打開先停在樓梯和黑白格小房間那一帶（1/7 只有這裡有東西）
      const sc = view.querySelector(".pv-scroll"); requestAnimationFrame(() => { sc.scrollLeft = sc.scrollWidth * 0.8 - sc.clientWidth / 2; });
      const hold = view.querySelector(".pv-hold"), on = v => view && view.classList.toggle("peek", v);
      ["pointerdown"].forEach(ev => hold.addEventListener(ev, e => { e.preventDefault(); on(true); }));
      ["pointerup", "pointercancel", "pointerleave"].forEach(ev => hold.addEventListener(ev, () => on(false)));
    } else if (paper) paper.hidden = false;
  };
  if (!portrait) { paper = h("div", { class: "l2-paper", "aria-hidden": "true" }, img()); paper.hidden = !UI.paperOpen; const land = map.querySelector(".l2-land"); if (land) land.after(paper); else map.prepend(paper); }
  btn.onclick = () => (UI.paperOpen ? close() : open());
  if (UI.paperOpen) { UI.paperOpen = false; open(); }
  map.append(btn);
  // 地上的小圖；飄下來的動作同次遊戲只演壹次
  if (copied()) return;
  const fall = !UI.paperFell && (UI.paperPreview === "fall" || (!UI.paperPreview && todayStr() === PAPER_FROM)); if (fall) UI.paperFell = true;
  map.append(h("button", { type: "button", class: "l2-sheet" + (portrait ? " port" : "") + (fall ? " fall" : ""), "aria-label": "地上有壹張舊圖，打開來看", onClick: () => { if (!UI.paperOpen) open(); } }, h("i", { style: { backgroundImage: `url(${plan()})` } })));
}
ADDONS.lobbyLayer = mountLayer;
