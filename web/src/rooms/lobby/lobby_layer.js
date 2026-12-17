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
  // 疊圖：橫式照校準疊上去；直式還沒量，先放在中間當示意（導演本第二版 §9）
  const paper = h("div", { class: "l2-paper" + (portrait ? " port" : ""), "aria-hidden": "true" },
    h("img", { src: "/lobby/_draft00.png", alt: "", onerror: e => e.target.replaceWith(h("span", { class: "gray" }, "第 00 張（草稿圖不在這台機器上）")) }),
    portrait ? h("small", null, "直拿的對位還沒量，這裡只是示意") : null);
  paper.hidden = !UI.paperOpen;
  const btn = h("button", { type: "button", class: "l2-papbtn", "aria-pressed": UI.paperOpen ? "true" : "false", title: "第 00 張疊在大廳上",
    onClick: () => { UI.paperOpen = !UI.paperOpen; paper.hidden = !UI.paperOpen; btn.setAttribute("aria-pressed", UI.paperOpen ? "true" : "false"); btn.firstChild.textContent = UI.paperOpen ? "收起圖" : "圖"; } },
    h("b", null, UI.paperOpen ? "收起圖" : "圖"));
  map.append(paper, btn);
}
ADDONS.lobbyLayer = mountLayer;
