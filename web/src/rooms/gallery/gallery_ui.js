// ================================================================
//  畫廊（12-23 整間重排，翊文：「我覺得目前設計不夠能讓人知道目前的展覽等等的」）
//  左邊壹塊「展覽看板」：今日特展、這週每天的展、常設展、節日特展、我的收藏、拍賣，各自寫著還有幾幅沒看、還能拿多少。
//  右邊是選到的那壹展的牆：大標題寫在牆上，畫全部掛出來，不用左右滑（掛法在 gallery_hang.js）。
//  進門就是今日特展；沒有今日特展的日子是常設展。看畫、買賣、拍賣的規則不在這裡（ui_rooms_main.js、ui_story.js、ui_art.js）。
// ================================================================
import { EXHIBITS, GALLERY_INTRO, NUM } from "../../../../shared/core/config.js";
import { activeQuirks, addDays, exhibitById, exhibitOpen, galleryInsp, isFree, nowMs, reviewsLeft, sanSpecFor, todayStr, viewsToday } from "../../../../shared/core/logic.js";
import { FRESH_KEY, isFresh } from "../../../../shared/core/fresh.js";
import { dayOf } from "../../../../shared/story/core.js";
import { storyState as storyStateOf } from "../../../../shared/story/state.js";
import { ART } from "../../core/art.js";
import { ADDONS, P, SCREENS, freshMark, freshTag, go, ptMark, ptNode, quirkHereBox, sanWords } from "../../core/ui_core.js";
import { UI, btn, h, icon, note } from "../../core/ui_dom.js";
import { roomHead } from "../../core/ui_room.js";
import { focusExhibit } from "../ui_rooms_main.js";
import { curWeek, focusWork, frameCls, tierFrame, workArt } from "../../panels/ui_story.js";
import { ART_HOOKS, artBrief, artShelf, auctionOpen, auctionPane, galleryBank, artMarketOpen, artPriceTag, auctionOn, collectOn, onArt } from "../ui_art.js";
import { hang } from "./gallery_hang.js"; import { bookBrief, bookMine, bookPane, bookToday, detail, myArt, pastCard, pathText, shelfText } from "./gallery_book.js";

const DAY = ["一", "二", "三", "四", "五", "六", "日"]; // 星期的「一」照日曆寫（ui:weekday）
const leftWork = (S, show) => show.works.filter(w => !S.works[w.id]).length;
const works = (W, n) => { const d = W && dayOf(W, n); return d && d.show ? { title: d.show.title, intro: d.show.intro, works: W.works.filter(w => w.day === n) } : null; };

// ---------- 牆上的壹件 ----------
// 沒看過的蓋著布，布上那塊小牌寫「按了會怎樣」。特展的靈感、理智也寫在布上（12-25 翊文拿掉看畫鈕：按畫框本身就看畫）
const cover = lines => h("div", { class: "ex-cover", "aria-hidden": "true" }, h("span", null, lines));
// tier：特展和我的收藏才有，牌子用銅牌掛在框上（gallery_plate.css）。look：角落另外有真的鈕（我的收藏），不畫眼睛。tag：銅牌下面的吊牌。pic：看畫時從這壹件放大（core/ui_swap.js）
function piece({ pic, cls, html, unseen, title, meta, label, locked, onClick, tier, look, tag }) {
  const frame = h("div", { class: "frame " + cls + (unseen ? " covered" : ""), html }), rows = meta.filter(Boolean);
  if (unseen) frame.append(cover([h("b", null, /art-(statue|hidden|russia8)/.test(cls) ? "點壹下看" : "按畫來看"), ...(tier ? rows : [])]));
  if (tier && !unseen && !look) frame.append(h("span", { class: "gp-eye", "aria-hidden": "true" }, ...rows, icon("eye"))); // 看過的畫沒有布，角落的眼睛說明還能再看；會怕的畫每次看都擲理智，字留著
  const cap = tier ? h("div", { class: "gp-cap" }, h("span", { class: "gp-name" + (String(title.textContent).length > 5 ? " gp-long" : "") }, title, tier)) : h("div", { class: "ex-cap" }, title, ...rows);
  const el = h("button", { type: "button", class: "exhibit" + (locked ? " locked" : ""), "data-pic": pic, "aria-label": label }, frame, cap, tag || null);
  el.addEventListener("click", onClick);
  return el;
}
// 牌子上只寫最壞會掉多少（「1/1D8」→ 最多 −8）；滑鼠停著看得到完整的擲法
const worst = san => { const m = /^(\d+)D(\d+)$/i.exec(String(san).split("/").pop()); return m ? m[1] * m[2] : Number(String(san).split("/").pop()) || 0; };
const sanLine = san => san ? h("span", { class: "ex-san", title: `看的時候擲 1～100，擲出 ≤ 你的理智就算成功：${sanWords(san)}` }, "理智", h("i", { class: "ex-most" }, "最多"), ` −${worst(san)}`) : null;
const inspLine = ex => { const gi = galleryInsp(ex), n = reviewsLeft(P, ex); return !P.seen[ex.id] ? h("span", { class: "ex-insp" }, `第壹次 +${gi.first} 靈感`) : h("span", { class: "ex-insp" + (n ? "" : " out") }, n ? [`+${gi.review} 靈感`, h("u", null, `・剩 ${n} 次`)] : "今天拿完了"); };
const storyPiece = (W, w, today, tier) => {
  const seen = !!storyStateOf(P).works[w.id], insp = today && !seen ? `第壹次 +${NUM.story.showInsp[w.san ? 1 : 0]} 靈感` : null, san = w.san;
  return piece({ tier, pic: "w:" + w.id, cls: frameCls(w).replace(/^frame /, ""), html: workArt(w), unseen: !seen, title: ptNode(w.title, "ex-title"),
    label: ["看畫：" + w.title, seen ? "看過了" : "還沒看過", insp, san ? `理智最多 −${worst(san)}` : null].filter(Boolean).join("，"),
    meta: [insp ? h("span", { class: "ex-insp" }, insp) : null, sanLine(san)], onClick: () => focusWork(W, w) });
};
function exPiece(e, calmCure, ex = exhibitById(e.id) || e) {
  const open = exhibitOpen(P, ex), unseen = open && !P.seen[ex.id], spec = open ? sanSpecFor(P, ex) : null, n = open ? viewsToday(P, ex) : 0;
  const el = piece({ pic: "ex:" + ex.id, cls: `art-${ex.art}`, html: open ? ART.exhibit(ex.art, ex.look ? { hol: ex.look } : {}) : "", unseen, locked: !open,
    title: open ? ptNode(ex.title, "ex-title") : h("span", { class: "ex-title" }, "？"), label: open ? (ex.label || ex.title) + (unseen ? "（還沒看過，蓋著布）" : "") : "還沒開放的展品",
    meta: open ? [isFree(P) ? null : sanLine(spec), calmCure && !ex.san ? h("span", { class: "ex-cure" }, icon("check"), "看了治好怪癖") : null, isFree(P) ? null : inspLine(ex),
      !isFree(P) && ex.san && n > NUM.habituate ? h("span", { class: "ex-hab calm" }, "今天已經不怕了") : null] : [h("span", { class: "ex-lock" }, icon("lock"), "還沒開放")],
    onClick: () => open ? focusExhibit(ex) : note(ex.lockedHint || "還沒開放") });
  freshMark(el, open && isFresh(P, "gallery", FRESH_KEY.ex(ex.id)));
  return el;
}

// ---------- 牆：標題寫在牆上，右邊是進度 ----------
function wall(o) {
  const dots = o.dots ? h("span", { class: "gw-dots", "aria-label": `看過 ${o.dots[0]}／${o.dots[1]}` }, h("b", null, `看過 ${o.dots[0]}／${o.dots[1]}`), Array.from({ length: o.dots[1] }, (_, i) => h("i", { class: i < o.dots[0] ? "on" : "" }))) : null;
  const how = o.how ? h("details", { class: "gw-how" }, h("summary", null, o.how.title, h("i", { "aria-hidden": "true" }, "？")), h("div", { class: "gw-how-in" }, o.how.lines)) : null;
  return h("section", { class: "gw gw-" + o.kind, "aria-label": typeof o.title === "string" ? o.title : o.tag },
    h("header", { class: "gw-h" },
      h("div", { class: "gw-t" }, h("small", null, o.tag), h("h2", null, o.title), o.intro ? h("p", null, ptMark(o.intro)) : null),
      h("div", { class: "gw-s" }, dots, ...(o.facts || []).map(f => h("span", null, f)), how)),
    o.box || null, o.pane || hang(o.items, o.keep), o.bar || null);
}

// 有新消息：右上角掛金色的「新」，點開看過就拿掉（這個館不用紅點，見 ui_core.js 的 freshTag）
function newsMark(el, on, why = "有新消息") { if (!on) return el; const t = freshTag("corner"); t.title = why; el.classList.add("has-fresh"); el.append(t); el.setAttribute("aria-label", `${el.getAttribute("aria-label") || el.textContent.replace(/新$/, "")}（${why}）`); return el; }

// ---------- 看板 ----------
const pics = ids => ids.slice(0, 4).map(id => ART_HOOKS.art(id)).filter(Boolean);
// 收藏、拍賣的數字是問伺服器的：回來了只換這張卡
function live(make) { let el = make(); onArt(() => { const x = make(); el.replaceWith(x); el = x; }); return el; }
function board(cur, W, S, show) {
  const to = (tab, day) => () => go("gallery", day ? { tab, day } : { tab }, { action: false });
  // 壹張卡：圖示、名字、幾件、現在的狀況、裡面的畫
  const card = (id, name, count, state, icon, thumbs, onClick = to(id)) => h("button", { type: "button", class: `gb-c gb-${id}` + (cur === id ? " on" : ""), "aria-pressed": String(cur === id), onClick },
    h("img", { class: "gb-ic", src: icon, alt: "" }), h("b", null, name), h("small", null, count), state ? h("span", null, state) : null, thumbs && thumbs.length ? h("i", { class: "gb-th", "aria-hidden": "true" }, thumbs.map(t => h("i", { html: t }))) : null);
  const kids = [];
  if (show) {
    const n = leftWork(S, show), all = show.works.length;
    kids.push(h("button", { type: "button", class: "gb-show" + (cur === "show" ? " on" : ""), "aria-pressed": String(cur === "show"), onClick: to("show") },
      h("small", null, "今日特展"), h("b", null, show.title), h("span", null, n ? `${n} 幅還沒看` : `${all} 幅都看完了`),
      h("i", { class: "gb-min", "aria-hidden": "true" }, show.works.slice(0, 4).map(w => S.works[w.id] ? h("i", { html: ART_HOOKS.art(w.id) || "" }) : h("i", { class: "cov" })))));
  }
  if (W) kids.push(h("div", { class: "gb-week" }, h("small", null, "這週的展"), h("div", { class: "gb-days" }, DAY.map((d, i) => {
    const n = i + 1, s = n <= W.dayNo ? works(W, n) : null, now = n === W.dayNo, left = s ? leftWork(S, s) : 0, on = now ? cur === "show" : cur === "day" + n;
    return h("button", { type: "button", class: "gb-d" + (now ? " now" : "") + (on ? " on" : "") + (s && !left ? " done" : ""), disabled: s ? null : true, "aria-label": `週${d}：${s ? s.title + (left ? `，${left} 幅還沒看` : "，看完了") : "還沒公布"}`, title: s ? s.title : "還沒公布", onClick: now ? to("show") : to("day", n) },
      h("i", null, now ? "今天" : d), s ? h("b", null, s.title) : null, s ? h("span", null, left ? `剩 ${left}` : "✓") : null);
  }))));
  const list = EXHIBITS.map(e => exhibitById(e.id)), open = list.filter(ex => exhibitOpen(P, ex)), more = isFree(P) ? 0 : open.reduce((a, ex) => a + (P.seen[ex.id] ? galleryInsp(ex).review * reviewsLeft(P, ex) : galleryInsp(ex).first), 0);
  const hol = ADDONS.galleryHoliday ? ADDONS.galleryHoliday() : null;
  const rest = [hol ? newsMark(card("hol", "節日特展", hol.name, "只有今天", "/lobby/nav-today.webp"), hol.list.some(ex => !P.seen[ex.id]), "還沒看過") : null, // 有壹幅沒看過就掛「新」（12-25 翊文）
    card("main", "常設展", `${list.length} 件`, isFree(P) ? "" : more ? `還有 ${more} 靈感` : "靈感拿完了", "/lobby/room-gallery.webp", open.slice(0, 4).map(ex => ART.exhibit(ex.art))),
    collectOn() ? live(() => { const A = artBrief(); return newsMark(card("collect", "我的收藏", A.mine, A.mineNow, "/lobby/nav-gallery.webp", pics(A.mineIds)), myArt().news); }) : null,
    auctionOn() ? live(() => { const A = artBrief(); return card("auction", "拍賣", A.auc, A.aucLeft, "/ui_skin/ui2-rosette.webp", pics(A.aucIds)); }) : null,
    auctionOn() ? live(() => { const bought = bookToday(); /* 旅客今天買走的那幾幅已經不在牆上，看板上講壹聲 */ return card("book", "館藏名冊", bought ? "" : bookBrief(), bought ? `旅客今天買走 ${bought} 幅` : "", "/lobby/nav-codex.webp", null, bought ? () => go("gallery", { tab: "book", cat: "npc" }, { action: false }) : undefined); }) : null,
    auctionOn() ? h("button", { type: "button", class: "gb-bank", onClick: () => go("bank", {}, { action: false }) }, h("img", { src: "/lobby/nav-bank.webp", alt: "" }), h("b", null, "去銀行"), h("small", null, "買畫的錢"), h("span", { "aria-hidden": "true" }, "→")) : null];
  return h("nav", { class: "gb", "aria-label": "展覽看板" }, ...kids, h("div", { class: "gb-more" }, rest));
}

// ---------- 我的收藏：買的畫掛在自己的牆上，點壹幅，下面出現經過誰、拿去拍、賣回；再按壹次那幅，或按角落的眼睛，就看畫 ----------
// 選著的那幅，角落寫「按畫來看」，不然沒人知道要按第二次
function minePiece(x, on, isNew, D) {
  const see = () => ART_HOOKS.view && ART_HOOKS.view(x.id), name = x.title || x.id, pic = "w:" + x.id;
  const take = () => { if (on) { see(); return; } UI.params.pick = x.id; D.redraw(); const e = [...document.querySelectorAll(".gw-collect [data-pic]")].find(k => k.dataset.pic === pic); if (e) e.focus({ preventScroll: true }); }; // 牆會整面重畫：鍵盤要停在同壹幅，再按壹次才看得到畫
  const el = piece({ pic, cls: "st-frame fr-" + tierFrame(x.tierName), html: ART_HOOKS.art(x.id) || "", look: true, tier: h("i", { class: "gp-tier" }, x.tierName), title: h("span", { class: "ex-title" }, name), meta: [], onClick: take,
    label: [name, x.tierName, x.lock ? "拍賣中" : `現價 ${x.now}`, on ? "選著，再按壹次看畫" : "按了選這幅"].join("，"),
    tag: h("span", { class: "gw-price gp-tag" }, h("span", { class: "gp-b gp-now" }, h("i", { class: "gp-str", "aria-hidden": "true" }), x.lock ? null : h("small", null, "現價"), h("b", null, x.lock ? "拍賣中" : x.now))) });
  el.classList.toggle("on", on);
  return { el: newsMark(el, isNew), foot: on ? h("span", { class: "gp-look on", "aria-hidden": "true" }, h("span", null, "按畫來看", icon("eye"))) : h("button", { type: "button", class: "gp-look", "aria-label": `看畫：${name}`, title: "看畫", onClick: see }, h("span", null, icon("eye"))) }; // 選著的只是標示，按到它就是按畫
}
const MINE_AT = { top: 0 }; // 掛很多幅時牆捲到哪
function collectWall() {
  const D = artShelf(), B = myArt(), mine = D.mine, pick = mine.find(x => x.id === UI.params.pick) || mine[0], was = pick && B.get(pick.id);
  const wallEl = wall({ kind: "collect", keep: MINE_AT, tag: "我的收藏", title: mine.length ? `${mine.length} 幅畫` : "還沒有畫", intro: D.say || (mine.length ? "" : D.wait || "在今日特展或拍賣買下的畫，會掛在這面牆上。"),
    facts: [`還可以掛 ${Math.max(0, D.max - mine.length)} 幅`, mine.length ? `現價共 ${D.sum}` : null, B.past.length ? newsMark(h("button", { type: "button", class: "gw-past", onClick: pastCard }, `以前是你的 ${B.past.length} 幅`), B.past.some(x => B.isNew(x.id))) : null].filter(Boolean), how: { title: "怎麼運作", lines: D.rules.map(t => h("p", null, t)) },
    items: mine.map(x => minePiece(x, x === pick, B.isNew(x.id), D)),
    bar: pick ? h("div", { class: "gw-bar" }, h("div", { class: "gw-bar-t" }, h("b", null, pick.title || pick.id), h("span", null, `${pick.tierName}，買進 ${pick.was}，現價 ${pick.now}`), h("small", null, [pick.copyText, pick.hint || pick.be].filter(Boolean).join("　"))), was ? newsMark(h("button", { type: "button", class: "gw-from", "aria-label": `${pick.title}經過誰：${pathText(was)}`, onClick: () => detail(was) }, h("small", null, "經過誰"), h("span", null, pathText(was)), h("i", { "aria-hidden": "true" }, "›")), B.isNew(pick.id)) : null, D.acts(pick)) : null,
    pane: mine.length || D.wait ? null : h("div", { class: "gw-none" }, h("i", { class: "gw-none-f", "aria-hidden": "true" }), btn("去看今日特展", () => go("gallery", { tab: "show" }, { action: false }), "primary"), btn("去看拍賣", () => go("gallery", { tab: "auction" }, { action: false }))) });
  return wallEl;
}
// 頁面開著也會變的字（幾幅在拍、還有多久）：有新的場、時間過去就跟著換
function liveText(get) { const e = document.createTextNode(get()), up = () => { const t = get(); if (e.data !== t) e.data = t; }; onArt(up); const id = setInterval(() => { if (e.isConnected) up(); else clearInterval(id); }, 15000); return e; }
function auctionWall() {
  return wall({ kind: "auction", tag: "拍賣", title: liveText(() => artBrief().auc), intro: "時間到，最高的人得標，付自己喊的價。", facts: [liveText(() => artBrief().aucSub)], how: { title: "拍賣規則", lines: artShelf().aucRules.map(t => h("p", null, t)) }, items: [], pane: h("div", { class: "gw-auc" }, auctionPane(), galleryBank()) });
}

const bookWall = params => wall({ kind: "book", tag: "館藏名冊", title: "每幅畫在誰手上", intro: "展出過的畫都在這裡。點壹幅，看它經過誰。", items: [], pane: h("div", { class: "gw-bk" }, bookPane(params)) });

export function galleryRoom(root, params) {
  const W = isFree(P) ? null : curWeek(), S = W ? storyStateOf(P) : null, show = W && !W.past ? works(W, W.dayNo) : null;
  let tab = params.show ? "show" : params.tab || (show ? "show" : "main");
  if (tab === "show" && !show) tab = "main";
  const old = tab === "day" ? works(W, params.day) : null; if (tab === "day" && !old) tab = "main";
  const hol = ADDONS.galleryHoliday ? ADDONS.galleryHoliday() : null; if (tab === "hol" && !hol) tab = show ? "show" : "main";
  const today = todayStr(), hrs = 24 - Math.floor(((nowMs() + 3 * 3600000) % 86400000) / 3600000); // 台灣 05:00 換日
  const calm = !isFree(P) && activeQuirks(P).some(q => q.task === "calm");
  if (tab === "auction") auctionOpen(); else artMarketOpen(true);
  let body;
  if (tab === "collect") body = live(collectWall);
  else if (tab === "auction") body = auctionWall();
  else if (tab === "book") body = bookWall(params);
  else if (tab === "hol") body = wall({ kind: "hol", tag: "節日特展", title: hol.name, intro: hol.words, dots: [hol.list.filter(ex => P.seen[ex.id]).length, hol.list.length], box: calm ? quirkHereBox("calm") : null, facts: ["只有今天", `${hrs} 小時後收起來`], items: hol.list.map(ex => ({ el: exPiece(ex, calm, ex) })) });
  else if (tab === "show" || tab === "day") {
    const s = tab === "show" ? show : old, seen = s.works.length - leftWork(S, s);
    body = wall({ kind: tab, tag: tab === "show" ? "今日特展" : `這週${DAY[params.day - 1]}的展`, title: s.title, intro: s.intro, dots: [seen, s.works.length], box: calm ? quirkHereBox("calm") : null,
      facts: tab === "show" ? [`靈感 ${S.showInsp[today] || 0}／${NUM.story.showInspDay}`, `${hrs} 小時後換展`, innerWidth < 900 ? null : shelfText(today)].filter(Boolean) : [`${shelfText(addDays(W.start, params.day - 1))}，看了沒有靈感`],
      items: s.works.map(w => { const tier = h("i", { class: "gp-tier" }); return { el: storyPiece(W, w, tab === "show", tier), foot: artPriceTag(w.id, w.title, tier) }; }) }); // 等級問伺服器才知道：報價來了才寫上銅牌
  } else {
    const g0 = NUM.galleryInsp[0], gN = NUM.galleryInsp[NUM.galleryInsp.length - 1];
    body = wall({ kind: "main", tag: "常設展", title: "館裡的老展品", intro: GALLERY_INTRO, box: calm ? quirkHereBox("calm") : null, facts: [], dots: [EXHIBITS.filter(e => P.seen[e.id]).length, EXHIBITS.length],
      how: isFree(P) ? null : { title: "怎麼看", lines: [h("p", null, h("b", null, "越危險的畫，靈感越多"), `：不用理智檢定的，再看壹次 +${g0.review}；最危險的 +${gN.review}。第壹次看更多。`), h("p", null, `同壹件，壹天最多再拿 ${g0.perDay}～${gN.perDay} 次。`), h("p", null, `同壹天看同壹幅可怕的畫超過 ${NUM.habituate} 次，就不怕了；隔天又會怕。`)] },
      items: EXHIBITS.map(e => ({ el: exPiece(e, calm), stand: ["statue", "hidden", "russia8"].includes(e.id) })) });
  }
  if (tab !== "book" && auctionOn()) bookMine();
  root.classList.add("gal");
  root.append(roomHead("畫廊", ""), h("div", { class: "gal-body" }, board(tab === "day" ? "day" + params.day : tab, W, S, show), body));
}
SCREENS.gallery = galleryRoom;
