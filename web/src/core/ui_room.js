// ================================================================
//  房間共用的小零件：房間標題、收藏抽屜、書（11-20 架構整理：從 ui_rooms_main.js 搬出來，解開 ui_rooms_main ⇄ ui_rooms_collect／3、ui_story 的 import 繞圈）
//  書裡 [[字|動作]] 的動作表 BOOK_ACTIONS 在這裡，內容由 ui_rooms_main.js 加進來
// ================================================================
import { CORE_TOTAL, clampN, num } from "../../../shared/core/logic.js";
import { LOOK_TOTAL } from "../../../shared/core/codex.js";
import { pickText } from "../../../shared/story/choice.js";
import { ADDONS, HIDE_CHROME, P, navTo, ptNode } from "./ui_core.js"; import { $$, UI, btn, h, icon, snd } from "./ui_dom.js"; import { pageDrag, pageReady, turnPage } from "./ui_pageturn.js";

export const BOOK_ACTIONS = {};

// 介面重塑（翊文 11-13，docs/規劃/介面/介面整合規劃.md 第六步）：最下面收藏的抽屜。平常壹排縮圖，按銅拉環拉開才有頁籤和篩選（css/core/onescreen.css 的 .onescreen-drawer）
export function onescreenDrawer(strip, label = "你的收藏") {
  const drawer = h("div", { class: "onescreen-drawer" });
  // 11-16 翊文：「這個可以拉開的抽屜玩家不太知道可以當按鈕」：拉環上寫箭頭（關著 ▲、拉開 ▼ 收起）；玩家第壹次拉開以前，拉環輕輕發亮呼吸（記在 localStorage，拉過壹次就不再亮）
  const SEEN = "pm-drawer-seen", seen = () => { try { return localStorage.getItem(SEEN) === "1"; } catch (e) { return true; } };
  const arrow = h("i", { class: "op-arrow", "aria-hidden": "true" }, "▲"), txt = h("b", null, label);
  const pull = h("button", { type: "button", class: "onescreen-pull" + (seen() ? "" : " op-hint"), "aria-expanded": "false", title: "點這裡拉開：換頁籤、篩選" }, h("span", null, arrow, txt));
  pull.addEventListener("click", () => {
    const open = drawer.classList.toggle("open"); pull.setAttribute("aria-expanded", String(open));
    arrow.textContent = open ? "▼" : "▲"; txt.textContent = open ? "收起" : label;
    if (open) { pull.classList.remove("op-hint"); try { localStorage.setItem(SEEN, "1"); } catch (e) { /* ignore */ } }
  });
  drawer.append(pull, strip);
  return drawer;
}

export function roomHead(title, sub, ...extra) {
  const back = UI.screen && UI.screen !== "lobby" && !HIDE_CHROME.includes(UI.screen) && P ? btn([icon("lobby"), " 回大廳"], () => navTo("lobby"), "ghost small rh-back") : null;
  const ppl = P && ADDONS.roomPeople && UI.screen ? ADDONS.roomPeople(UI.screen) : null; // 這裡現在 N 人（11-16，ui_roomnow.js）
  return h("header", { class: "room-head" }, h("h1", null, title), sub ? h("p", { class: "sub" }, sub) : null, back || ppl ? h("div", { class: "rh-row" }, back, ppl) : null, extra.length ? h("div", { class: "head-tools" }, extra) : null); // 回大廳在標題下面靠左，每個房間同壹個位置
}

// 翻開書時最上面那壹排：手機「回書櫃」（書是整頁的，蓋掉標題和頁籤），電腦「收起來」（只蓋掉右邊的書桌）。樣式 css/rooms/origin.css
// 收起來會發 bookclose，讀到最後壹頁會發 bookread，圖書館（rooms/origin/ui_origin.js）聽了更新數字和打勾
export function bookBack(reader, count) {
  const main = reader.closest ? reader.closest(".origin-main") : null; if (!main) return null;
  const root = main.parentElement; // 手機的圖書館整頁捲（onescreen-flow）：翻開書先拿掉，收起來再放回去、回到剛剛捲到的地方
  if (root && root.classList.contains("onescreen-flow")) { main.__flowY = window.scrollY; root.classList.remove("onescreen-flow"); window.scrollTo(0, 0); }
  main.classList.add("book-open");
  const close = () => { main.classList.remove("book-open"); $$(".og-bk.on, .uk-feature.on", main).forEach(x => x.classList.remove("on")); snd("flip"); main.dispatchEvent(new CustomEvent("bookclose")); if (main.__flowY != null && main.isConnected) { main.parentElement.classList.add("onescreen-flow"); window.scrollTo(0, main.__flowY); main.__flowY = null; } };
  return h("div", { class: "book-top" }, h("button", { type: "button", class: "book-back", onClick: close }, h("span", { class: "bb-p" }, icon("arrowLeft"), `回${main.dataset.from || "書櫃"}`), h("span", { class: "bb-w" }, "✕ 收起來")), count || null);
}
export function bookRead(reader) { const main = reader.closest ? reader.closest(".origin-main") : null; if (main) main.dispatchEvent(new CustomEvent("bookread")); }

export function bookReader(reader, title, pages, o = {}) {
  let i = 0, more = null;
  const page = h("div", { class: "page" });
  const count = h("span", { class: "page-n" });
  // 翊文 11-09：「翻頁箭頭可以明顯一點嗎」：金色按鈕，箭頭旁邊寫字
  const prev = h("button", { type: "button", class: "book-arrow prev", onClick: () => flip(-1) }, icon("arrowLeft"), h("span", null, "上壹頁"));
  const next = h("button", { type: "button", class: "book-arrow next", onClick: () => (more ? more.run() : flip(1)) });
  const fill = (el, j) => { // 只擺字，什麼都不算數：拉到壹半、還沒翻過去也用這個
    const pg = pages[j], lock = pg && typeof pg === "object" && pg.locked; // 禁書的附頁（最後壹頁）：還沒拿到那件掉落就灰著、翻不開
    el.classList.toggle("locked", !!lock);
    el.replaceChildren(...(lock ? [h("p", { class: "page-lock-t" }, icon("lock"), " ", pg.text)] : String(pickText(P, pg)).split("\n").map(l => bookLine(l))));
    if (o.aside && j === (o.asideAt != null ? o.asideAt : pages.length - 1)) el.append(h("p", { class: "pl-aside" }, ptNode(o.aside)));
  };
  const draw = ready => {
    if (ready === true) page.scrollTop = 0; else fill(page, i);
    count.textContent = `${i + 1}／${pages.length}`;
    prev.disabled = i === 0;
    page.classList.remove("enter"); void page.offsetWidth; page.classList.add("enter");
    const last = i === pages.length - 1;
    if (last && o.onEnd) { const f = o.onEnd; o.onEnd = null; f(); }
    if (last) bookRead(reader);
    more = last && ADDONS.nextBook && reader.closest(".origin-main") ? ADDONS.nextBook() : null; // 最後壹頁：直接接下壹本，不用回書櫃再找
    next.disabled = last && !more;
    next.classList.toggle("to-next", !!more);
    next.replaceChildren(...(more ? [h("span", null, "下壹本"), h("b", null, more.title)] : [h("span", null, last ? "讀完了" : "下壹頁")]), ...(last && !more ? [] : [icon("arrowRight")]));
  };
  const flip = d => { const j = clampN(i + d, 0, pages.length - 1); if (j !== i) { i = j; snd("flip"); turnPage(book, d, draw); } };
  // 拉著翻：原來那頁先藏起來、不動它，底下擺下壹頁給人看；翻過去才把字搬進來、才算讀到
  const show = d => {
    const el = h("div", { class: "page" }), top = page.scrollTop, high = page.offsetHeight; fill(el, i + d); el.style.height = high + "px"; el.style.flex = "none"; page.after(el); page.style.display = "none";
    const back = () => { el.remove(); page.style.display = ""; };
    return { drop() { back(); page.scrollTop = top; }, keep() { back(); page.classList.toggle("locked", el.classList.contains("locked")); page.replaceChildren(...el.childNodes); i += d; snd("flip"); draw(true); page.classList.remove("enter"); } };
  };
  const book = h("div", { class: "book", tabindex: "0", onKeydown: e => { if (e.key === "ArrowRight") flip(1); if (e.key === "ArrowLeft") flip(-1); if (e.key === "Escape") { const b = book.querySelector(".book-back"); if (b) { e.stopPropagation(); b.click(); } } } },
    bookBack(reader, count), h("h2", { class: "book-title" }, title), pages.some(p => typeof p === "string" && /\[\[/.test(p)) ? h("p", { class: "book-hint" }, icon("sparkle"), " 書裡發亮的字可以點") : null,
    page, h("div", { class: "book-nav" }, prev, next), h("div", { class: "book-gains", "aria-live": "polite" }));
  reader.replaceChildren(book);
  draw(); if (pages.length > 1) { pageReady(book); pageDrag(book, { can: d => i + d >= 0 && i + d < pages.length, show, flip }); }
  book.focus({ preventScroll: true });
}

export const BOOK_LINK = /\[\[(.+?)\|(.+?)\]\]/g;

export function bookLine(l) {
  const s = String(l).split("{圖鑑格數}").join(num(LOOK_TOTAL)).split("{組合總數}").join(num(CORE_TOTAL));
  const parts = [];
  let last = 0, m;
  BOOK_LINK.lastIndex = 0;
  while ((m = BOOK_LINK.exec(s))) {
    if (m.index > last) parts.push(ptNode(s.slice(last, m.index)));
    const act = m[2], word = m[1];
    parts.push(h("button", { type: "button", class: "book-link", title: "點點看", onClick: e => { const f = BOOK_ACTIONS[act]; if (f) f(e.currentTarget); } }, word));
    last = m.index + m[0].length;
  }
  if (last < s.length) parts.push(ptNode(s.slice(last)));
  return h("p", null, parts);
}

// 讀書時得到、失去的東西：留在書的下面，不會消失
export function bookGain(reader, text, tone) {
  const g = reader && reader.querySelector(".book-gains");
  if (g) g.append(h("span", { class: "gain-chip " + (tone || "") }, text));
}
