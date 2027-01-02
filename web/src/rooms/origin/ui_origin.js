// ================================================================
//  圖書館（12-22 整個重排，決定 0212）：書桌、書櫃、地圖、紀錄四頁。
//    書桌：接著讀哪壹本、這週七天、每壹類還有幾本。
//    書櫃：全部的書正面朝外；上面六張皮書籤選類別，可以只看沒讀的。以前的每週收成壹疊壹疊。
//    地圖：ui_map.js。紀錄：看懂的事、旅客留言簿（ui_hallnow.js）、交談紀錄（ui_giver_log.js）。
//  電腦：書桌和書櫃合成壹頁「讀書」，左書櫃、右書桌，翻開書時書蓋掉右邊。手機：書打開是整頁的紙。
//  翻開書以後的事（獎勵、擲理智、讀過）不在這裡：館藏、禁書在 ui_rooms_main.js，每週劇情在 ui_story.js，策展在 ui_themeshow.js。
//  狀態放在 UI.params：tab（舊的九個名字都通）、week（攤開哪壹疊）；只看沒讀的放 UI.ogUnread。
//  樣式：css/rooms/origin.css（前綴 og-）。圖：origin_art.js、tools/assets/origin_art.cjs。
// ================================================================
import { NUM } from "../../../../shared/core/config.js";
import { FORBIDDEN_BOOKS } from "../../../../shared/core/content.js";
import { BOOK4 } from "../../../../shared/cellar/text.js";
import { FRESH_KEY, isFresh } from "../../../../shared/core/fresh.js";
import { allChapters, chapterOpen, isFree } from "../../../../shared/core/logic.js";
import { bookMark, sequelOpen } from "../../../../shared/core/logic_base.js";
import { rereadReady, sequelVisible, sequelsAfter } from "../../../../shared/core/systems.js";
import { bookHint, bookState, lineById, seasonLines, seasonName, seasonOf } from "../../../../shared/story/core.js";
import { ADDONS, P, SCREENS, audioState, freshTag, go } from "../../core/ui_core.js";
import { UI, btn, h, icon, note, snd } from "../../core/ui_dom.js";
import { bookBack, roomHead } from "../../core/ui_room.js";
import { allWeeks, casinoStory, curWeek, kindOfBook, openCasinoStory, openStoryBook, shownBooks, storyFresh } from "../../panels/ui_story.js";
import { armIdleSequel, openBook, openForbidden, understoodPage } from "../ui_rooms_main.js";
import { EMBLEM } from "./origin_art.js";

// 類別：代號、名字、舊的頁籤名字（別的地方都用舊名字連過來，不改）
const CATS = [["all", "全部", "case"], ["main", "主線", "mainline"], ["week", "每週", "weekly"], ["seas", "節日", "season"], ["coll", "館藏", "shelf"], ["forb", "禁書", "forbidden"], ["cura", "策展", "curate"]];
const LOGS = [["log", "看懂的事"], ["guestbook", "旅客留言簿"], ["talk", "交談紀錄"]];
const catOfTab = t => (CATS.find(c => c[2] === t) || CATS[0])[0];
const tabOfCat = c => CATS.find(x => x[0] === c)[2];
const pageOf = t => t === "map" ? "map" : LOGS.some(l => l[0] === t) ? "log" : CATS.some(c => c[2] === t) ? "case" : "desk";
const wide = () => window.innerWidth > 760;
const emblem = k => h("i", { class: "og-em", "aria-hidden": "true", html: `<svg viewBox="0 0 24 24">${EMBLEM[k]}</svg>` });
const free = () => isFree(P);

// ---------- 書：壹本壹筆 { key, cat, title, small, state, fresh, run(reader) } ----------
// state：open 還沒讀、read 讀過、locked 打不開、plain 不算讀沒讀（自由模式的禁書）
function storyEntry(w, b) {
  const kind = kindOfBook(w, b), st = bookState(P, w, b), W = curWeek();
  return { key: "story:" + b.id, cat: kind === "main" ? "main" : kind === "season" || kind === "holiday" ? "seas" : "week", kind, w, b, day: b.day, now: !!W && w.label === W.label,
    title: b.title, state: st === "locked" ? "locked" : st, fresh: st === "open" && storyFresh(w, b, st, W), hint: st === "locked" ? bookHint(w, b) : "", pages: b.pages.length,
    from: `${W && w.label === W.label ? "這週" : ""}〈${w.title}〉第 ${b.day} 天`, run: r => openStoryBook(w, b, r) };
}
function collEntries() {
  return [{ id: 0, title: "起源", gen1: true }].concat(allChapters()).map(b => {
    const open = b.gen1 || chapterOpen(P, b.id);
    return { key: "ch:" + b.id, cat: "coll", title: b.title, state: !open ? "locked" : P.chaptersRead[b.id] ? "read" : "open", fresh: open && !b.gen1 && isFresh(P, "origin", FRESH_KEY.ch(b.id)), from: "館藏", pages: b.gen1 ? 1 : b.pages.length,
      hint: open ? "" : b.lockHint || (b.id === 4 ? "走到地下收藏庫 B4，這壹章會亮起來。" : `解鎖 ${b.id === 2 ? NUM.ch2 : NUM.ch3} 個選項後，這壹章會亮起來。`), run: r => openBook(b, r) };
  });
}
// 禁書：壹套放壹起（原書和它的續集，翊文 11-10）。回傳 [{ root, list }]
function forbSets() {
  const all = [];
  FORBIDDEN_BOOKS.concat(P.keys.book4 || free() ? [BOOK4] : []).forEach(b => all.push(b, ...sequelsAfter(b.id)));
  const rootOf = b => { let r = b; while (r && r.after) { const id = r.after; r = all.find(x => x.id === id); } return r || b; };
  return all.filter(b => !b.after).map(root => ({ root, list: all.filter(b => rootOf(b) === root && (!b.after || sequelVisible(P, b))).map(b => {
    const tag = (bookMark(b) || {}).tag;
    if (b.after && !sequelOpen(P, b)) return { key: "book:" + b.id, cat: "forb", title: "？", small: "續集", state: "locked", seal: true, seq: b.id, tag, label: `還打不開的《${root.spine}》續集`, hint: b.hint + (b.need === "idleOrigin" ? `大約 ${NUM.idleBook} 秒。` : ""), from: "禁書" };
    const read = !!P.mythFrom[b.id];
    return { key: "book:" + b.id, cat: "forb", title: b.title, tag, state: free() ? "plain" : read ? "read" : "open", fresh: !read && isFresh(P, "origin", FRESH_KEY.book(b.id)), again: rereadReady(P, b), small: !free() && !read ? `神話 +${b.myth}` : "", from: "禁書", run: r => openForbidden(b, r) };
  }) }));
}
const cura = () => (ADDONS.curateBooks && !free() ? ADDONS.curateBooks().map(x => Object.assign({ cat: "cura", from: "策展手記" }, x)) : []);
// 全部的書（每次畫都重算：讀完壹本、打開壹本都要馬上對）
function gather() {
  const weeks = free() ? [] : allWeeks(), W = curWeek();
  const story = weeks.flatMap(w => shownBooks(w).map(b => storyEntry(w, b)));
  return { W, weeks, story, coll: collEntries(), forb: forbSets(), cura: cura() };
}
const flat = L => L.story.concat(L.coll, L.forb.flatMap(s => s.list), L.cura);
const unread = e => e.state === "open";
// 接著讀的順序：這週照日子 → 主線 → 節日 → 以前的每週（舊的先）→ 館藏 → 策展。禁書會擲理智，不自動推
function queue(L) {
  const s = L.story.filter(unread), byDay = (a, b) => a.day - b.day, old = c => s.filter(e => !e.now && e.cat === c);
  return s.filter(e => e.now).sort(byDay).concat(old("main"), old("seas"), old("week"), L.coll.filter(unread), L.cura.filter(unread));
}
// 讀完這本接哪壹本：同壹套的下壹本先（主線接主線、同壹週接同壹週），同壹套都讀了才照上面的順序
function after(L, key) {
  const c = flat(L).find(e => e.key === key), at = e => e.w.label + "-" + e.day;
  const set = !c ? [] : c.w ? L.story.filter(e => e.cat === c.cat && (c.cat === "main" || e.w === c.w) && at(e) >= at(c)).sort((a, b) => (at(a) < at(b) ? -1 : at(a) > at(b) ? 1 : 0)) : c.cat === "coll" ? L.coll : c.cat === "cura" ? L.cura : [];
  return set.slice(set.indexOf(c) + 1).find(unread) || queue(L).find(e => e.key !== key);
}

// ---------- 封面 ----------
// 書名直排、燙金：章數（「第伍章　」）放上面小字；五個字以內壹行，再長平分成兩三行，不留落單的字。英文數字橫著擠在壹格
function titleBlock(e) {
  const m = /^(序章|第.章)　(.+)$/.exec(e.title), small = e.small || (m ? m[1] : ""), text = (m ? m[2] : e.title).split(" ").join("");
  const per = small ? 4 : 5, half = text.split(/[・：]/), units = t => t.match(/[A-Za-z0-9+]{1,3}|[^A-Za-z0-9+]/g) || [];
  let cols;
  if (half.length === 2 && half.every(x => units(x).length <= 6)) cols = half.map(units);
  else { const u = units(text), n = Math.ceil(u.length / per), size = Math.ceil(u.length / n); cols = Array.from({ length: n }, (_, i) => u.slice(i * size, i * size + size)); }
  const rows = Math.max(...cols.map(c => c.length)), fs = Math.min(15, (small ? 64 : 80) / (rows * 1.08), 52 / (cols.length * 1.24));
  return h("span", { class: "og-bt", style: `--og-fs:${(fs / 16).toFixed(3)}rem` }, small ? h("small", null, small) : null,
    h("span", { class: "og-bt-t" }, cols.map(c => h("span", null, c.map(u => h("span", { class: u.length > 1 ? "og-tcy" : null }, u))))));
}
function cover(e, onClick, o = {}) {
  const lab = e.label || (e.state === "locked" ? "還打不開的書" : `〈${e.title}〉${e.state === "read" ? "（讀過）" : e.state === "open" ? "（還沒讀）" : ""}`);
  const el = h(onClick ? "button" : "span", { class: `og-bk og-c-${e.cat} is-${e.state}` + (e.seal ? " og-seal" : "") + (o.next ? " is-next" : ""), dataset: Object.assign({ key: e.key }, e.seq ? { seq: e.seq } : {}) },
    e.tag ? h("span", { class: "og-tag" }, e.tag) : null,
    h("span", { class: "og-face" }), titleBlock(e.state === "locked" && !e.seal ? { title: "？" } : e), e.state === "locked" ? h("span", { class: "og-lock" }, icon("lock")) : null,
    e.again ? h("span", { class: "og-again" }, "再看壹次") : e.fresh ? freshTag("og-new") : e.state === "read" ? h("span", { class: "og-read" }, icon("check")) : null);
  if (onClick) { el.type = "button"; el.setAttribute("aria-label", e.tag ? `${lab}，封面有號碼 ${e.tag}` : lab); el.addEventListener("click", onClick); } else el.setAttribute("aria-hidden", "true");
  return el;
}

// ---------- 畫面 ----------
SCREENS.origin = (root, params) => {
  if (params.tab === "holiday") params.tab = "season";
  const tab = params.tab, page = pageOf(tab), big = wide();
  root.classList.add("onescreen-room", "origin-onescreen", "og-on-" + page); if (page !== "map") root.classList.add("onescreen-flow");
  const onSize = () => { if (UI.screen === "origin" && wide() !== big && !root.querySelector(".book-open")) go("origin", UI.params, { action: false }); };
  window.addEventListener("resize", onSize); UI.cleanup.push(() => window.removeEventListener("resize", onSize));
  root.append(roomHead("圖書館", null));
  movedNote();
  let L = gather();
  const tabs = h("div", { class: "seg big-tabs og-tabs", role: "tablist", "aria-label": "圖書館" });
  const drawTabs = () => {
    const n = flat(L).filter(e => e.fresh).length, map = ADDONS.mapCounts ? ADDONS.mapCounts()[2] : 0, uk = isFresh(P, "origin", FRESH_KEY.understood) ? 1 : 0;
    const list = big ? [["desk", "讀書", n], ["map", "地圖", map], ["log", "紀錄", uk]] : [["desk", "書桌", 0], ["case", "書櫃", n], ["map", "地圖", map], ["log", "紀錄", uk]];
    tabs.replaceChildren(...list.map(([id, name, c]) => {
      const on = id === page || (big && id === "desk" && page === "case");
      return h("button", { type: "button", role: "tab", "aria-selected": String(on), class: `seg-btn tab-${id}` + (on ? " on" : ""), "aria-label": name + (c ? `，${c} 個新的` : ""), onClick: () => go("origin", id === "desk" ? {} : { tab: id }, { action: false }) },
        h("span", null, name), c ? h("i", { class: "og-n", "aria-hidden": "true" }, String(c)) : null);
    }));
  };
  drawTabs();
  root.append(tabs);
  if (page === "map") { root.append(h("div", { class: "onescreen-main origin-main origin-map" }, ADDONS.worldMap ? ADDONS.worldMap() : null)); return; }
  if (page === "log") { logPage(root, tab); return; }

  const reader = h("div", { class: "reader", "aria-live": "polite" }), desk = h("div", { class: "og-desk" }), bookcase = h("div", { class: "og-case" });
  const main = h("div", { class: "onescreen-main origin-main og-main" }, bookcase, desk, reader);
  const ctx = { params, main, reader, open, redraw };
  let cur = null, keep = 0, from = params.from || null; params.from = null; // from：從地圖點進來的，收起來要回地圖
  function open(e) {
    if (UI.busy) return;
    const box = bookcase.querySelector(".og-shelves");
    if (box && box.clientHeight) keep = box.scrollTop; // 手機翻開書時書櫃整個藏起來，捲到哪會不見，先記著
    cur = e.key;
    main.dataset.from = from || (page === "case" ? "書櫃" : "書桌");
    main.querySelectorAll(".og-bk.on").forEach(x => x.classList.remove("on"));
    main.querySelectorAll(".og-case .og-bk").forEach(x => { if (x.dataset.key === e.key) x.classList.add("on"); });
    reader.className = "reader og-c-" + e.cat; // 攤開的書，外圈露出來的封面跟書架上同壹色
    if (e.state !== "locked") { e.run(reader); return; }
    snd("eerie", 1);
    reader.replaceChildren(h("div", { class: "book sealed-book" }, bookBack(reader), h("h2", { class: "book-title" }, e.seal ? "還打不開的續集" : "還打不開的書"), h("p", { class: "book-hint" }, icon("key"), " 怎麼打開"), h("p", { class: "sealed-hint" }, e.hint), cover(e)));
  }
  function redraw() {
    L = gather();
    drawTabs();
    drawDesk(desk, L, ctx);
    const box = bookcase.querySelector(".og-shelves"), top = box ? box.scrollTop : 0;
    drawCase(bookcase, L, ctx);
    const now = bookcase.querySelector(".og-shelves"); if (now) now.scrollTop = top;
    if (cur && main.classList.contains("book-open")) bookcase.querySelectorAll(".og-bk").forEach(x => x.classList.toggle("on", x.dataset.key === cur));
  }
  // 書翻到最後壹頁（ui_room.js 的 bookReader 發的）：數字、打勾、「新」馬上對；收起來：從地圖來的回地圖
  main.addEventListener("bookclose", () => {
    cur = null; reader.replaceChildren();
    if (from) { go("origin", { tab: "map" }, { action: false }); return; }
    redraw();
    const box = bookcase.querySelector(".og-shelves"); if (box && !wide()) box.scrollTop = keep;
  });
  main.addEventListener("bookread", redraw);
  ADDONS.nextBook = () => { const e = after(gather(), cur); return e ? { title: e.title, run: () => open(e) } : null; };
  root.append(main);
  redraw();
  const want = params.note ? "note:" + params.note : params.open, e0 = want && flat(L).find(x => x.key === want); // 指定要翻開哪壹本（展覽卡片的手記、地圖的「打開這本」）
  params.note = params.open = null;
  if (e0) setTimeout(() => { if (main.isConnected) open(e0); }, 0);
  armIdleSequel(root);
};
// 重排過以後第壹次來：說搬到哪裡（只說壹次，記在這台裝置）
function movedNote() {
  if (free() || (typeof navigator !== "undefined" && navigator.webdriver) || (import.meta.env.DEV && location.hash)) return;
  try { if (localStorage.getItem("pm-origin-moved")) return; localStorage.setItem("pm-origin-moved", "1"); } catch (e) { return; }
  note("圖書館重新排過了。《看懂的事》、旅客留言簿、交談紀錄，都放在「紀錄」那壹頁。", "", 9000);
}

// ---------- 書桌 ----------
const WD = ["一", "二", "三", "四", "五", "六", "日"]; // 星期的「一」照日曆寫（ui:weekday）
function drawDesk(el, L, ctx) {
  const q = queue(L), e = q[0], W = L.W, all = flat(L);
  const forbLeft = all.filter(x => x.cat === "forb" && unread(x)).length;
  const hero = e
    ? h("section", { class: "og-hero" }, cover(e, () => ctx.open(e)), h("div", { class: "og-hero-t" }, h("small", null, "接著讀"), h("h2", null, e.title), h("p", null, e.from, e.pages ? h("span", null, `共 ${e.pages} 頁`) : null), btn("翻開", () => ctx.open(e), "primary og-go")))
    : h("section", { class: "og-hero og-done" }, h("div", { class: "og-hero-t" }, h("small", null, "接著讀"), h("h2", null, "都讀完了"), h("p", null, W && W.dayNo < 7 ? "明天 05:00 會有新的書。" : "新的書來了，會放在這裡。"), forbLeft ? btn(`禁書還有 ${forbLeft} 本沒讀`, () => go("origin", { tab: "forbidden" }, { action: false }), "og-go") : null));
  const kids = [hero];
  if (W) {
    const now = L.story.filter(x => x.now);
    kids.push(h("section", { class: "og-box" }, h("h3", null, `這週〈${W.title}〉`, h("span", null, W.dayNo < 7 ? "明天 05:00 有新書" : "這週的最後壹天")),
      h("div", { class: "og-days" }, WD.map((d, i) => {
        const n = i + 1, list = now.filter(x => x.day === n), left = list.filter(unread), next = e && list.includes(e);
        const st = n > W.dayNo ? "wait" : next ? "next" : left.length ? "new" : list.some(x => x.state === "locked") ? "lock" : list.length ? "done" : "none";
        const t = { wait: n === W.dayNo + 1 ? "明天" : "", next: "這本", new: left.length > 1 ? `${left.length} 本` : "沒讀", lock: "鎖著", done: "讀過", none: "沒有" }[st];
        const go1 = left[0] || list.find(x => x.state === "locked") || list[0];
        return h("button", { type: "button", class: "is-" + st, disabled: !go1, "aria-label": `週${d}，${st === "next" ? "接著讀" : t || "還沒到"}`, onClick: () => ctx.open(go1) }, h("b", null, d), h("small", null, st === "done" ? icon("check") : t));
      }))));
  }
  kids.push(h("section", { class: "og-box" }, h("h3", null, "每壹類讀到哪"), h("div", { class: "og-kinds" }, CATS.slice(1).map(([id, name, tab]) => {
    const list = all.filter(x => x.cat === id && x.state !== "locked"), left = list.filter(unread).length, seal = id === "forb" ? all.find(x => x.seal) : null;
    return h("button", { type: "button", dataset: seal ? { seq: seal.seq } : {}, onClick: () => (wide() ? ctx.pick(id) : go("origin", { tab }, { action: false })) }, h("i", { class: "og-mini og-c-" + id, "aria-hidden": "true" }),
      h("span", null, h("b", null, name), h("small", { class: left ? "" : list.length ? "is-done" : "is-none" }, !list.length ? "還沒有書" : left ? `還有 ${left} 本` : "都讀了"), h("em", null, h("i", { style: `width:${list.length ? Math.round(100 * (list.length - left) / list.length) : 0}%` }))));
  }))));
  el.replaceChildren(...kids);
}

// ---------- 書櫃 ----------
function drawCase(el, L, ctx) {
  const { params } = ctx, cat = catOfTab(params.tab), only = !!UI.ogUnread, all = flat(L), W = L.W, next = queue(L)[0];
  const redraw = () => { const top = el.querySelector(".og-shelves").scrollTop; drawCase(el, L, ctx); el.querySelector(".og-shelves").scrollTop = top; audioState(); };
  const pick = id => { params.tab = tabOfCat(id); params.week = null; snd("flip"); redraw(); const s = el.querySelector(".og-shelves"); if (s) s.scrollTop = 0; };
  ctx.pick = pick;
  const chips = h("div", { class: "og-chips", role: "group", "aria-label": "書的類別" }, CATS.map(([id, name]) => {
    const n = all.filter(x => (id === "all" || x.cat === id) && x.fresh).length;
    return h("button", { type: "button", class: `og-chip og-c-${id}` + (id === cat ? " on" : ""), "aria-pressed": String(id === cat), "aria-label": name + (n ? `，${n} 本新的` : ""), onClick: () => pick(id) }, emblem(id), h("span", null, name), n && id !== "all" ? h("i", { class: "og-n", "aria-hidden": "true" }, String(n)) : null);
  }));
  const pool = all.filter(x => cat === "all" || (cat === "week" && params.week ? x.w && x.w.label === params.week : x.cat === cat)), left = pool.filter(unread).length, news = pool.filter(x => x.fresh).length;
  const bar = h("div", { class: "og-bar" }, h("span", null, news ? `${news} 本新的` : left ? `還有 ${left} 本沒讀` : pool.some(x => x.state !== "locked") ? "都讀了" : pool.length ? "都還打不開" : ""),
    h("button", { type: "button", role: "switch", class: "og-only" + (only ? " on" : ""), "aria-checked": String(only), onClick: () => { UI.ogUnread = !only; snd("click"); redraw(); } }, "只看沒讀的", h("i", { "aria-hidden": "true" })));
  const rows = [], show = e => !only || unread(e), used = new Set();
  const row = (title, list, side) => {
    const xs = list.filter(e => show(e) && !used.has(e.key));
    if (!xs.length) return;
    xs.forEach(e => used.add(e.key));
    const n = xs.filter(unread).length;
    rows.push(h("section", { class: "og-row" }, h("h3", null, title, h("span", null, side || (n ? `還有 ${n} 本` : ""))), h("div", { class: "og-books" }, xs.map(e => cover(e, () => ctx.open(e), { next: e === next })))));
  };
  const has = id => cat === "all" || cat === id;
  const wk = params.week && L.weeks.find(w => w.label === params.week);
  if (wk) { // 攤開壹疊：那壹週全部的書
    rows.push(h("button", { type: "button", class: "og-up", onClick: () => { params.week = null; redraw(); } }, icon("arrowLeft"), " 以前的每週"));
    row(`〈${wk.title}〉`, weekEntries(L, wk), `${wk.label}・${wk.start.slice(5).split("-").join("/")} 起`);
    rows.push(h("p", { class: "og-sum" }, wk.summary.join("")));
  } else {
    if (W && (cat === "all" || cat === "week")) row(`這週〈${W.title}〉`, weekEntries(L, W).filter(e => cat === "all" || e.cat === "week"));
    if (has("main")) row("主線", L.story.filter(e => e.cat === "main"));
    if (has("seas")) {
      seasonLines(P, L.weeks).reverse().forEach(l => row(`${l.name}${l.done ? "（走完了）" : ""}`, l.list.map(o => L.story.find(e => e.b === o.b)).filter(Boolean)));
      row("節日", L.story.filter(e => e.kind === "holiday"));
    }
    if (cat === "coll") rows.push(h("button", { type: "button", class: "og-sign", onClick: () => go("origin", { tab: "log" }, { action: false }) }, h("span", null, "《看懂的事》搬到「紀錄」了"), icon("arrowRight")));
    if (has("coll")) { const sc = !only && ADDONS.sceneCard ? ADDONS.sceneCard(ctx.reader) : null; if (sc) rows.push(sc); row("館藏", L.coll); }
    if (has("forb")) {
      if (cat === "forb" && !free()) rows.push(h("p", { class: "og-warn" }, "第壹次翻開要擲理智。準備好再翻。"));
      const one = L.forb.filter(s => s.list.length < 2), many = L.forb.filter(s => s.list.length > 1);
      if (cat === "all") row("禁書", L.forb.flatMap(s => s.list), free() ? "" : "第壹次翻要擲理智");
      else { many.forEach(s => row(`《${s.root.title}》這壹套`, s.list)); row(many.length ? "其他" : "禁書", one.flatMap(s => s.list)); }
    }
    if (has("cura")) row("策展手記", L.cura);
    if (has("week")) stacks(rows, L, params, only, redraw, el);
  }
  if (!rows.some(x => x.matches(".og-row, .og-wk, .scene-feature"))) rows.push(h("p", { class: "og-empty" }, emptyText(cat, only, pool.length)));
  el.replaceChildren(chips, h("div", { class: "og-frame" }, bar, h("div", { class: "og-shelves" }, rows)));
}
// 壹週的書，照日子排；賭場集滿的小故事（決定 0042）排在最後
function weekEntries(L, w) {
  const c = casinoStory(w);
  return L.story.filter(e => e.w === w).sort((a, b) => a.day - b.day).concat(c ? [{ key: "casino:" + w.label, cat: "week", title: c.title, small: "賭場", state: "plain", from: "賭場收藏", run: r => openCasinoStory(w, c, r) }] : []);
}
// 以前的每週：壹週壹疊。這壹季的直接列，更早的壹季收成壹行，點了才攤開
function stacks(rows, L, params, only, redraw, el) {
  const past = L.weeks.filter(w => w !== L.W).reverse(); if (!past.length) return;
  const sNow = seasonOf((L.W || past[0]).label), seasons = [...new Set(past.map(w => seasonOf(w.label)))];
  const cnt = w => { const xs = L.story.filter(e => e.w === w && e.state !== "locked"); return [xs.length, xs.filter(unread).length]; };
  const line = (cls, title, sub, n, left, run) => h("button", { type: "button", class: "og-wk" + cls, onClick: run }, h("img", { src: "/ui_skin/ui2-books-flat-2.webp", alt: "", loading: "lazy" }), h("span", null, h("b", null, title), h("small", null, sub)), h("em", { class: left ? "" : "is-done" }, left ? `還有 ${left} 本` : "都讀了"), icon("arrowRight"));
  const out = [];
  seasons.forEach(s => {
    const ws = past.filter(w => seasonOf(w.label) === s), open = s === sNow || UI.ogSeason === s;
    if (!open) { const c = ws.map(cnt), left = c.reduce((a, x) => a + x[1], 0); if (!only || left) out.push(line(" og-season", `${seasonName(s)}合訂本`, `${ws.length} 週`, 0, left, () => { UI.ogSeason = s; redraw(); })); return; }
    ws.forEach(w => { const [n, left] = cnt(w); if (!only || left) out.push(line("", `〈${w.title}〉`, `${w.label}・${n} 本`, n, left, () => { params.week = w.label; snd("flip"); redraw(); el.querySelector(".og-shelves").scrollTop = 0; })); });
  });
  if (out.length) rows.push(h("section", { class: "og-past" }, h("h3", null, "以前的每週"), out));
}
function emptyText(cat, only, n) {
  if (only && n) return "這壹類都讀完了。";
  if (free() && cat !== "coll" && cat !== "forb") return "每週劇情和策展手記在挑戰模式裡。";
  return { main: "地下收藏庫的大謎團，壹章壹本。每週劇情走到主線的時候，這裡會多壹本。", week: "這週的書，每天 05:00 會多 1～2 本。", seas: "季節的故事和節日的故事會放在這裡。", cura: "在展廳辦完主題展，會多壹本策展手記。" }[cat] || "這裡還沒有書。";
}

// ---------- 紀錄 ----------
function logPage(root, tab) {
  const seg = h("div", { class: "og-logs", role: "group", "aria-label": "紀錄" }, LOGS.map(([id, name]) => {
    const b = h("button", { type: "button", class: id === tab ? "on" : "", "aria-pressed": String(id === tab), onClick: () => go("origin", { tab: id }, { action: false }) }, name);
    if (id === "log" && isFresh(P, "origin", FRESH_KEY.understood)) b.append(freshTag("og-new"));
    return b;
  }));
  const body = tab === "guestbook" ? h("div", { class: "onescreen-main origin-main origin-gb" }, ADDONS.guestbook ? ADDONS.guestbook() : null)
    : tab === "talk" ? h("div", { class: "onescreen-main origin-main origin-gb" }, ADDONS.giverLog ? ADDONS.giverLog() : null)
      : h("div", { class: "onescreen-main origin-main og-uk" }, free() ? h("p", { class: "og-empty" }, "《看懂的事》在挑戰模式裡。") : h("div", { class: "reader" }, understoodPage()));
  root.append(seg, body);
}
