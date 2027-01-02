// ================================================================
//  房間共用的小零件：房間標題、收藏抽屜、書（11-20 架構整理：從 ui_rooms_main.js 搬出來，解開 ui_rooms_main ⇄ ui_rooms_collect／3、ui_story 的 import 繞圈）
//  書裡 [[字|動作]] 的動作表 BOOK_ACTIONS 在這裡，內容由 ui_rooms_main.js 加進來
// ================================================================
import { CORE_TOTAL, num } from "../../../shared/core/logic.js";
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

// 書夠寬就攤開左右兩頁（01-02，決定 0309）；窄的、手機、字放不下的壹次壹頁。每本書可以指定怎麼攤開（o.layout）：two 平常（沒寫也是）、right 第 1 頁放右邊（左邊是封面裡）、one 壹次壹頁。i 記著讀到哪壹頁，攤開的時候左邊是那壹對的前壹頁：拉寬拉窄都停在同壹個地方
const SPREAD_W = 640, SPREAD_H = 360;
export function bookReader(reader, title, pages, o = {}) {
  let i = 0, two = false, seen = false, more = null;
  const lead = o.layout === "right" ? 1 : 0, at = () => (two ? i + lead - (i + lead) % 2 - lead : i), /* 左邊是第幾頁，-1：封面裡 */ step = () => (two ? 2 : 1), n = pages.length;
  const page = h("div", { class: "page" }), right = h("div", { class: "page page-r" }), left = h("span", { class: "page-l" }); // right、left：攤開才有的右頁、左頁的頁碼
  const skin = ["book-cover", "book-edge l", "book-edge r", "book-sheet l", "book-sheet r"].map(c => h("i", { class: c, "aria-hidden": "true" })); // 封面、兩邊的紙、左右兩張紙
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
  const head = h("h2", { class: "book-title" }, title);
  const heading = () => { // 攤開的時候書名留在壹行：放不下就縮小，縮到 18 還放不下才折行
    head.style.fontSize = ""; head.classList.remove("wrap"); if (!two || head.scrollWidth <= head.clientWidth) return;
    const fs = Math.floor(parseFloat(getComputedStyle(head).fontSize) * head.clientWidth / head.scrollWidth * 2 - 0.5) / 2; head.style.fontSize = Math.max(18, fs) + "px"; if (fs < 18) head.classList.add("wrap");
  };
  const lay = (els, a) => els.forEach((el, k) => { if (a + k >= 0 && a + k < n) fill(el, a + k); else { el.classList.remove("locked"); el.replaceChildren(); } }); // 單數頁的書，最後右邊是空的
  const number = a => { const alone = a + 1 >= n; book.classList.toggle("lead", two && a < 0); book.classList.toggle("near", two && lead && a === 1); heading(); left.textContent = two && a >= 0 ? (alone ? `${a + 1}／${n}` : a + 1) : ""; count.textContent = two && alone ? "" : `${a + step()}／${n}`; };
  const sides = () => (two ? [page, right] : [page]);
  const draw = ready => {
    const a = at(), els = sides(), last = a + step() >= n;
    if (ready === true) els.forEach(el => { el.scrollTop = 0; }); else lay(els, a);
    number(a);
    prev.disabled = a <= 0;
    book.classList.toggle("odd", two && a + 1 >= n); book.style.setProperty("--read", Math.min(1, (a + 2) / n).toFixed(2));
    els.forEach(el => el.classList.remove("enter")); void page.offsetWidth; els.forEach(el => el.classList.add("enter"));
    if (last && !seen) { seen = true; if (o.onEnd) o.onEnd(); bookRead(reader); } // 最後壹頁露出來就算讀完，只算壹次
    more = last && ADDONS.nextBook && reader.closest(".origin-main") ? ADDONS.nextBook() : null; // 最後壹頁：直接接下壹本，不用回書櫃再找
    next.disabled = last && !more;
    next.classList.toggle("to-next", !!more);
    next.replaceChildren(...(more ? [h("span", null, "下壹本"), h("b", null, more.title)] : [h("span", null, last ? "讀完了" : "下壹頁")]), ...(last && !more ? [] : [icon("arrowRight")]));
  };
  const can = d => at() + d * step() >= (two ? -lead : 0) && at() + d * step() < n;
  const flip = d => { if (can(d)) { i = Math.max(0, at() + d * step()); snd("flip"); turnPage(book, d, draw); } };
  // 拉著翻：原來那頁先藏起來、不動它，底下擺下壹頁給人看；翻過去才把字搬進來、才算讀到
  const show = d => {
    const a = at() + d * step(), old = sides(), tops = old.map(p => p.scrollTop), els = old.map(p => h("div", { class: p === right ? "page page-r" : "page", style: two ? "" : `height:${p.offsetHeight}px;flex:none` }));
    lay(els, a); old.forEach((p, k) => { p.after(els[k]); p.style.display = "none"; }); if (two) number(a); // 攤開的時候頁碼印在紙上，跟著紙走
    const back = () => old.forEach((p, k) => { els[k].remove(); p.style.display = ""; });
    return { drop() { back(); number(at()); old.forEach((p, k) => { p.scrollTop = tops[k]; }); }, keep() { back(); old.forEach((p, k) => { p.classList.toggle("locked", els[k].classList.contains("locked")); p.replaceChildren(...els[k].childNodes); }); i = Math.max(0, a); snd("flip"); draw(true); old.forEach(p => p.classList.remove("enter")); } };
  };
  const book = h("div", { class: "book", tabindex: "0", onKeydown: e => { if (e.key === "ArrowRight") flip(1); if (e.key === "ArrowLeft") flip(-1); if (e.key === "Escape") { const b = book.querySelector(".book-back"); if (b) { e.stopPropagation(); b.click(); } } } },
    bookBack(reader, count), head, pages.some(p => typeof p === "string" && /\[\[/.test(p)) ? h("p", { class: "book-hint" }, icon("sparkle"), " 書裡發亮的字可以點") : null,
    page, h("div", { class: "book-nav" }, prev, next), h("div", { class: "book-gains", "aria-live": "polite" }));
  reader.replaceChildren(book);
  const open = v => { two = v; if (!v) { book.classList.remove("lead", "near"); heading(); } book.classList.toggle("spread", v); if (v) { book.prepend(...skin); page.after(right); count.parentNode.after(left); } else [...skin, right, left].forEach(x => x.remove()); };
  const holds = () => pages.every((_, j) => { const el = h("div", { class: "page", style: `position:absolute;visibility:hidden;height:auto;overflow:visible;width:${page.clientWidth}px` }); fill(el, j); page.after(el); const need = el.offsetHeight; el.remove(); return need <= page.clientHeight - (book.querySelector(":scope > .book-from") ? 0 : 20); }); // 每壹頁都放得下；書名底下那行小字後來才加，先留位子
  const fit = () => { // 夠寬、字也放得下就攤開。換了就回 true
    const was = two, w = n > 1 && o.layout !== "one" && window.innerWidth > 760 && !!reader.closest(".origin-main") && book.offsetWidth >= SPREAD_W && book.offsetHeight >= SPREAD_H;
    if (w !== two) open(w); if (two && !holds()) open(false); return two !== was;
  };
  fit(); draw(); if (n > 1) { pageReady(book); pageDrag(book, { can, show, flip }); let big = ""; new ResizeObserver(() => { const s = book.offsetWidth + "×" + book.offsetHeight, same = !big || s === big; big = s; if (!same && book.isConnected && fit()) { draw(); pageReady(book); } }).observe(book); }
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
