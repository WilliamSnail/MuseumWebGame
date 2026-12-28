// ================================================================
//  每週主打圖卡（決定 0286；翊文 12-27 選「甲 海報」）。
//    - 一週一次，排在登入流程最後：信、帽子說明、公佈欄、簽到都關了才跳。
//    - 右下角「看完了」；沒有叉叉、點框外不關、Esc 可以關、不倒數。
//    - 看完以後大廳留壹塊小牌「本週 N 件」，按了再看一次。
//  內容：content/highlights/<週一日期>.json（規則在 content/schedule/highlights.md）。看過沒：shared/game/notices.js。
//  開關：WEEK_CARDS_ON。關著的時候，開發版網址加 ?weekcard 看示範（core/mock/week_mock.js）。
// ================================================================
import { HIGHLIGHTS, WEEK_CARDS_ON, cardsDue, markCardsSeen, noticeState, weekCards, weekRooms } from "../../../shared/game/notices.js";
import { demoWeek } from "../core/mock/week_mock.js";
import { ADDONS, PANELS, SAVE, persist } from "../core/ui_core.js";
import { UI, btn, covered, h, icon } from "../core/ui_dom.js";
import { realTodayStr } from "../../../shared/core/logic.js";
import { goPlace } from "./ui_board.js";

const demo = () => (import.meta.env.DEV ? demoWeek(location.search) : null);
// 這週沒有檔、或一張卡都沒有：不跳、也不掛小牌
const thisWeek = () => { const p = demo() || (WEEK_CARDS_ON ? weekCards(HIGHLIGHTS, realTodayStr()) : null); return p && p.cards.length ? p : null; };

const NAV_WORD = { casino: "在賭場", bank: "在銀行" }; // 去的地方在某個廳裡面：鈕上多寫一句
const placeOf = go => go.panel || go.room;
const navIcon = go => h("img", { src: `/lobby/nav-${placeOf(go)}.webp`, alt: "", onError: e => { e.target.remove(); } });

function card(c, i, leave) {
  const at = NAV_WORD[placeOf(c.go)];
  return h("article", { class: "wkc-one wkc-c" + i },
    h("div", { class: "wkc-art" + (c.img ? "" : " noimg") }, c.img ? h("img", { class: "wkc-pic", src: c.img, alt: "" }) : navIcon(c.go), h("span", { class: "wkc-no", "aria-hidden": "true" }, String(i + 1))),
    h("div", { class: "wkc-say" }, h("h3", null, c.title), h("p", { class: "wkc-text" }, c.what.match(/[^。]+。?/g).map(s => h("span", null, s))), c.flavor ? h("p", { class: "wkc-flavor" }, c.flavor) : null),
    h("div", { class: "wkc-act" }, h("button", { type: "button", class: "wkc-go", onClick: () => leave(c.go) },
      navIcon(c.go), h("span", null, h("b", null, c.go.label), at ? h("small", null, at) : null), icon("arrowRight"))));
}

let open = null;
export function openWeekCards(pick = thisWeek()) {
  if (open || !pick) return;
  const back = document.activeElement;
  const close = go => {
    open = null; layer.remove(); document.removeEventListener("keydown", onKey, true);
    markCardsSeen(noticeState(SAVE), pick); persist();
    if (go) goPlace(go); else if (back && back.isConnected) back.focus();
  };
  const done = h("button", { type: "button", class: "wkc-done", onClick: () => close() }, icon("check"), h("b", null, "看完了"));
  const layer = h("div", { class: "wkc-layer" },
    h("section", { class: "wkc-in n" + pick.cards.length, role: "dialog", "aria-modal": "true", "aria-label": `本週 ${pick.cards.length} 件` },
      h("header", { class: "wkc-head" }, h("h2", null, h("b", null, `本週 ${pick.cards.length} 件`), h("span", null, "這週多了什麼"))),
      h("div", { class: "wkc-list" }, pick.cards.map((c, i) => card(c, i, close))),
      h("footer", { class: "wkc-foot" },
        h("div", { class: "wkc-moved" }, (pick.moved || []).map(m => h("p", null, h("b", null, "搬家了"), h("span", null, m.text), m.go ? btn(m.go.label, () => close(m.go), "small ghost") : null))),
        done)));
  // Esc 關；Tab 不跑到底下的畫面
  const onKey = e => {
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key !== "Tab") return;
    const all = [...layer.querySelectorAll("button")], at = all.indexOf(document.activeElement);
    e.preventDefault(); all[(at + (e.shiftKey ? all.length - 1 : 1)) % all.length].focus();
  };
  document.addEventListener("keydown", onKey, true);
  document.body.append(layer);
  done.focus({ preventScroll: true });
  open = layer;
}

// 進館後自己跳：前面的都決定好、畫面上連續兩次沒有別的框，才跳。走出大廳就算了（大廳有小牌）
let autoDone = false;
export function autoWeekCards(tries = 0, clear = 0) {
  const pick = thisWeek();
  if (autoDone || !SAVE || !pick || !cardsDue(noticeState(SAVE), pick, true)) return;
  if (window.__PM_NODOOR__ && !demo()) return; // 開發用的 #畫面：不要自己跳出來擋住
  const busy = !UI.boardAutoDone || UI.signWaiting || covered();
  if (busy || !clear) { if (tries < 200) setTimeout(() => autoWeekCards(tries + 1, busy ? 0 : clear + 1), 1200); return; }
  autoDone = true;
  if (UI.screen !== "lobby") return;
  UI.autoPopups = (UI.autoPopups || 0) + 1;
  openWeekCards(pick);
}

// 大廳的小牌
function plaque() {
  const pick = thisWeek();
  if (!pick) return null;
  return h("button", { type: "button", class: "wkc-tag", "aria-label": `本週 ${pick.cards.length} 件，打開看`, onClick: () => openWeekCards(pick) },
    h("span", { class: "wkc-fan", "aria-hidden": "true" }, pick.cards.map(() => h("i"))),
    h("b", null, "本週", h("em", null, String(pick.cards.length)), "件"), icon("arrowRight"));
}

ADDONS.weekPlaque = plaque;
ADDONS.weekRooms = ids => weekRooms(thisWeek(), ids); // 導覽圖上的「本週主打」：跟小牌同壹個條件
PANELS.autoWeekCards = autoWeekCards;
