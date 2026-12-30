// ================================================================
//  我的展廳（12-23 整間重排，翊文看過樣圖）：常設展、本週特展。館友的展廳在 hall_visit.js。
//  右邊整面牆：評分、主題大旗、牆上的畫，下面壹排展台；收藏櫃緊接在展台下面，拖壹小段就到。
//  左邊兩張羊皮紙：主題（最接近的三個）、留言簿（參觀者／館友／現在）。窄的畫面左邊那兩張收成最下面三顆鈕，點開整頁。
//  作品右邊的「取名、拿下來」平常就看得到；窄的畫面點作品才出現。
//  規則（評分、主題、參觀者的靈感）都在 shared/，這裡只叫。
// ================================================================
import { NUM } from "../../../../shared/core/config.js";
import { HALL_THEME_TEXT } from "../../../../shared/core/content.js";
import { WEEKLY_TEXT } from "../../../../shared/core/systems_text.js";
import { FAILED, ROLLED, describePillow, hallItem, hallScore, isFree, isUnlocked, num, placeInHall, scoreItems, themeFits, themeProgress, todayStr } from "../../../../shared/core/logic.js";
import { placeWeekly, weeklyAllows } from "../../../../shared/core/systems.js";
import { hallReports } from "../../../../shared/coop/trace.js";
import { weeklyState } from "../../../../shared/story/themeshow.js";
import { APPLAUSE, hallApplauseDue } from "../../../../shared/social/applause.js";
import { npcNews, npcWebCounters } from "../../../../shared/npc/core.js";
import { ADDONS, P, PANELS, SCREENS, go, itemHTML, itemTitle, persist, placeTarget, rdot, rerender, showEvents } from "../../core/ui_core.js";
import { pickGrid } from "../../core/ui_pickgrid.js";
import { $, UI, btn, h, icon, later, note, snd, sndFile } from "../../core/ui_dom.js";
import { pepeNm, pnmButton, pnmPlate, pnmStamp } from "../../panels/ui_pepename.js";
import { hallDeco } from "../../panels/ui_signin.js";
import { wornDeco } from "../../../../shared/social/signin.js";
import { posterWall } from "../../panels/ui_themeshow.js";
import { NET } from "../../core/net_firebase.js";
import { needSaved } from "../../core/save_wait.js";
import { ART_HOOKS, artMarketOpen, artShelf, collectOn, onArt } from "../ui_art.js";
import { crowdText, hallNowBox, hallNowWatch, hallPeople } from "../ui_hallnow.js";
import { hallGuestsBox, hallGuestsNew, hallGuestsWatch } from "../ui_visit.js";
import { card, flag, hallPed, hallRow, hallShell, hallTab, hallWall, paper, picture, plateText, say, scoreBadge, sheet, shelf, wingTabs } from "./hall_parts.js";
import { lightsDue, themeTurn } from "./hall_lights.js"; import { friendHall } from "./hall_visit.js";

const same = (a, b) => !!a && !!b && a.kind === b.kind && a.key === b.key;
const online = () => !!UI.net && !isFree(P);

// ---------- 主題 ----------
// 還沒見過「俄國8+9」的人不列那個主題，只在整頁留壹張「？？？」；沒解鎖「不可名狀」就不提它
const knows8 = () => isUnlocked(P, "心情", "俄國8+9");
const themeList = hs => themeProgress(hs.items).filter(t => t.id !== "russia8" || knows8())
  .sort((a, b) => (b.id === hs.theme) - (a.id === hs.theme) || b.ok - a.ok || b.have / b.need - a.have / a.need);
const tName = t => (HALL_THEME_TEXT[t.id] || { name: t.id }).name;
const themeBar = t => h("i", { "aria-hidden": "true" }, h("u", { style: { width: (t.ok ? 100 : Math.min(100, Math.round(t.have / t.need * 100))) + "%" } }));
// 「挑這個」：收藏櫃和大格子只剩合這個主題的。換房間就忘掉
let want = null, wantAt = null; // wantAt：這次進展廳的 params，換了就是重新走進來
const wantT = () => (want ? themeList(hallScore(P)).find(x => x.id === want) : null);
function wantOnly(clear) {
  const t = wantT(); if (!t) return null;
  let of = null, items = [];
  const now = () => { if (of !== P.hall) { of = P.hall; items = hallScore(P).items; } return items; }; // 放上壹件，P.hall 就換壹份；同壹份不用每件都重算
  return { label: `「${tName(t)}」`, test: it => !now().some(s => same(s, it)) && themeFits(t.id, hallItem(P, it), now()), clear: clear || (() => { want = null; rerender(); }) };
}
// 還差什麼，壹句話。整面牆都要合的主題，要先講換掉幾件，不然照「再幾件」放也不會成
// 空展台不夠放的，也要先換掉
const swaps = t => t.bad + Math.max(0, t.more - P.hall.filter(s => !s).length), adds = t => Math.min(t.more, P.hall.filter(s => !s).length);
const todo = t => [swaps(t) ? `換掉 ${swaps(t)} 件` : "", adds(t) ? `再放 ${adds(t)} 件` : ""].filter(Boolean).join("、");
let was = null; // 上壹句的分數：放了多幾分看得到
function wantLead() {
  const hs = hallScore(P), t = wantT() || themeList(hs).find(x => x.id === hs.theme) || themeList(hs).find(x => !x.ok), up = was === null || was === hs.score ? "" : `（${hs.score > was ? "+" : "−"}${Math.abs(hs.score - was)}）`;
  was = hs.score;
  return `評分 ${hs.score}${up}　` + (!t ? "" : t.ok ? `「${tName(t)}」擺好了` : todo(t) ? `${todo(t)}，就是「${tName(t)}」` : `「${tName(t)}」：${t.extra || t.rule}`);
}
function wantTheme(id) {
  want = id; snd("click"); rerender();
  const cab = $(".xh-shelf"); if (cab) cab.scrollIntoView({ block: "nearest", behavior: "smooth" });
}
const wantBtn = (t, run) => h("button", { type: "button", class: "xh-want" + (want === t.id ? " on" : ""), "aria-label": `挑「${tName(t)}」的`, "aria-pressed": String(want === t.id), onClick: () => run(want === t.id ? null : t.id) }, "挑這個");
function themeRow(t, hs, open) {
  const row = h("button", { type: "button", class: "xh-tr" + (t.ok ? " ok" : ""), title: t.rule, onClick: open },
    h("b", null, tName(t)), h("em", null, `+${t.bonus}`), h("span", null, t.id === hs.theme ? "✓ 牆上" : t.ok ? "✓ 也成立" : `${t.have}／${t.need}`), themeBar(t));
  return t.ok ? row : h("div", { class: "xh-tr-w" }, row, wantBtn(t, wantTheme));
}
// 整頁：每壹個主題怎麼擺、現在幾件、加幾分；主題展的展期和三級也在這裡
function openThemes() {
  const hs = hallScore(P), show = ADDONS.hallShow ? ADDONS.hallShow() : null;
  const rows = themeList(hs).map(t => h("div", { class: "xh-th" + (t.ok ? " ok" : "") },
    h("div", null, h("b", null, tName(t)), h("em", null, `+${t.bonus}`), h("span", null, t.ok ? "✓ 擺好了" : `現在 ${t.have}／${t.need}`)), themeBar(t),
    h("p", null, t.rule, t.id === "legend" && isUnlocked(P, ROLLED, "不可名狀") ? "（或不可名狀）" : "", t.extra ? `。${t.extra}` : ""),
    t.ok && t.id !== hs.theme ? h("p", { class: "xh-th-s" }, ADDONS.themeSide ? ADDONS.themeSide(t.id) : "✓ 也成立（只算加分最高的壹個）") : null,
    t.ok ? null : wantBtn(t, id => { m.close(); wantTheme(id); }), ADDONS.themeCard ? ADDONS.themeCard(t.id) : null));
  if (!knows8()) rows.push(h("div", { class: "xh-th" }, h("div", null, h("b", null, "？？？")), h("p", null, "還有壹個主題，等你發現。")));
  const m = sheet("主題怎麼擺", h("p", { class: "xh-lead" }, "擺對了，牆上會浮出主題名，評分會加；只算加分最高的壹個。按「挑這個」，收藏只剩合的。"), show ? show.panel() : null, h("div", { class: "xh-ths" }, rows));
}
function themeCard(hs) {
  return card("xh-theme", h("h3", null, icon("sparkle"), "主題", h("small", null, "擺對了，評分會加")),
    h("div", { class: "xh-trs" }, themeList(hs).slice(0, 3).map(t => themeRow(t, hs, openThemes))), h("button", { type: "button", class: "xh-more", onClick: openThemes }, "全部主題怎麼擺 →"));
}
function nextFlag(hs) {
  const t = themeList(hs).find(x => !x.ok);
  if (!t) return null;
  return flag({ tag: "牆上還沒有主題", name: todo(t) ? `${swaps(t) ? todo(t) + "，" : `再 ${t.more} 件`}就是「${tName(t)}」` : `「${tName(t)}」快成了`, text: `${t.rule}${todo(t) ? "" : `（${t.extra || ""}）`}　評分 +${t.bonus}` });
}

// ---------- 留言簿：三頁 ----------
export function visitorCard(v) {
  const full = v.full ? `今天的靈感滿 ${NUM.visitorInspDay} 了` : "";
  return say(v.story ? v.text : `「${v.text}」`, v.crowd ? `${v.group && v.group !== v.who ? v.who + "・" : ""}散客　${crowdText({ label: v.group || v.who, n: v.crowd })}` : v.who, v.gain ? `+${v.gain} 靈感` : full, v.story ? "story" : "");
}
function visitorsPage() {
  const log = P.visitorLog;
  return h("div", { class: "xh-pg xh-seen" }, h("p", { class: "xh-pg-h" }, `來過 ${num(P.hallVisitors)} 位`),
    log.length ? log.map(visitorCard) : h("p", { class: "empty" }, P.hall.some(Boolean) ? "參觀者快來了。" : "擺上作品，參觀者就會來。"));
}
function nowPage() {
  const news = npcNews(todayStr(), npcWebCounters()); // 館內近況（11-14）：旅客和委託人現在的故事，壹兩句
  return h("div", { class: "xh-pg" }, UI.net || import.meta.env.DEV ? hallNowBox("hall") : null, news.length ? say(news.map(x => x.news).join(" "), "館裡最近") : null);
}
function book() {
  const now = h("span", null), mates = h("span", null), body = h("div", { class: "xh-book-b" });
  const tabs = [["seen", "參觀者", visitorsPage], online() ? ["mates", mates, hallGuestsBox] : null, UI.net || import.meta.env.DEV ? ["now", now, nowPage] : null].filter(Boolean);
  if (!tabs.some(t => t[0] === UI.hallBook)) UI.hallBook = "seen";
  const btns = tabs.map(t => h("button", { type: "button", onClick: () => { UI.hallBook = t[0]; draw(); } }, t[1]));
  const draw = () => { btns.forEach((b, i) => { const on = tabs[i][0] === UI.hallBook; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); }); body.replaceChildren(tabs.find(t => t[0] === UI.hallBook)[2]()); };
  let shown = false;
  const count = () => {
    if (shown && !body.isConnected) return false;
    if (body.isConnected) shown = true;
    const c = hallPeople(), n = hallGuestsNew(); now.textContent = c.known ? `現在 ${c.total} 人` : "現在"; mates.replaceChildren("館友", n ? h("em", null, ` ${n}`) : ""); return true;
  };
  hallNowWatch(count); if (online()) hallGuestsWatch(count);
  draw(); count();
  return card("xh-book", h("div", { class: "xh-bt", role: "group", "aria-label": "留言簿" }, btns), body);
}

// ---------- 牆上的東西：自己買的畫、探險報告、辦過的展覽、館主名牌和裝飾、賭場的稱號 ----------
const myArt = () => (!isFree(P) && collectOn() ? artShelf().mine : []);
const artPic = x => picture({ frame: wornDeco(P, "art"), title: x.title || x.id, html: ART_HOOKS.art ? ART_HOOKS.art(x.id) : "", foot: x.lock ? "拍賣中" : null, run: () => ART_HOOKS.view && ART_HOOKS.view(x.id) });
// 探險報告掛上、換壹張、拿下來。存檔由伺服器改，改完它通知這邊重新讀、重畫
async function hangReport(id) {
  try {
    await needSaved(NET);
    await NET.call("coopTrace", { act: "hang", id });
    note(id ? "掛到展廳了。" : "從展廳拿下來了。", "good"); snd("submit");
  } catch (e) { snd("error"); note(e.message || "沒辦法。", "bad"); }
}
const canHang = () => online() || !!UI.reportPreview; // reportPreview：#hall:report 不用登入也看得到鈕
const myReports = () => (canHang() ? hallReports(P) : { rest: [] }).rest; // 可以掛上去的；掛哪一張是伺服器在改，所以連上線才有
function reportPart(rep, shut) {
  const rest = myReports();
  if (!rep && !rest.length) return null;
  const run = id => () => { shut(); hangReport(id); };
  return [rep ? ADDONS.reportSheet(rep) : h("p", { class: "sub" }, "現在沒有掛報告。挑壹張掛上去："),
    rep && canHang() ? h("div", { class: "xh-rep-row" }, btn("從展廳拿下來", run(null), "small")) : null,
    rest.map(r => h("div", { class: "xh-rep-row" }, h("span", null, h("b", null, r.title), ` ${r.date || ""}`), btn(rep ? "換掛這張" : "掛到展廳", run(r.id), "small")))];
}
// 壹個裝飾：小圖、名字、現在用著沒
const decoBtn = x => h("button", { type: "button", class: "xh-dk-b" + (x.on ? " on" : ""), "aria-pressed": String(x.on), "aria-label": `${x.on ? "拿下" : "換上"}${x.name}`, title: x.desc, onClick: x.run }, h("span", { class: "sg-item-art", html: x.art, "aria-hidden": "true" }), h("b", null, x.name), h("small", null, x.on ? "用著" : "換上"));
function openWall() {
  const D = hallDeco(openWall), rep = ADDONS.hallReport && ADDONS.hallReport(), cas = ADDONS.hallCasino && ADDONS.hallCasino(), show = ADDONS.hallShow && ADDONS.hallShow(), art = myArt();
  let m = null; const rp = reportPart(rep, () => m && m.close());
  const part = (t, ...k) => h("section", { class: "xh-part" }, h("h3", null, t), k);
  const parts = [art.length ? part("我收藏的畫", h("div", { class: "xh-gal" }, art.map(artPic))) : null, rp ? part("探險報告", ...rp) : null, show && show.posters.length ? part("辦過的展覽", posterWall(show.posters)) : null,
    D && (D.framed || D.groups.length) ? part("館主名牌和裝飾", D.plate(), D.groups.length ? h("p", { class: "sub" }, "裝飾只是好看，不影響評分。每壹種換壹個；再點壹次就拿下來。") : null, D.groups.map(g => h("div", { class: "xh-dk" }, h("b", { class: "xh-dk-t" }, g.name), h("div", { class: "xh-dk-r" }, g.items.map(decoBtn)), g.items.filter(x => x.on).map(x => h("p", { class: "xh-dk-d" }, h("b", null, x.name), " ", x.desc))))) : null, cas ? part("賭場的紀念品", cas.el) : null].filter(Boolean);
  m = sheet(D && D.groups.length ? "畫和裝飾" : "牆上的東西", parts.length ? parts : h("p", { class: "empty" }, "牆上還是空的。買下的畫、辦過的展覽，會掛在這裡。"));
}
function wallPics() {
  const box = h("div", { class: "xh-pics-in" }), rep = ADDONS.hallReport && ADDONS.hallReport(), show = ADDONS.hallShow && ADDONS.hallShow();
  const draw = () => { const art = myArt(), n = show && show.posters.length, more = art.length > 3;
    const papers = [rep || myReports().length ? paper("探險報告", !rep ? "掛上" : rep.floors && rep.floors.length ? `B${Math.max(...rep.floors)}` : "打開", openWall) : null, n || more ? paper(n ? "辦過的展" : "全部的畫", n ? `${n} 場` : `${art.length} 幅`, openWall) : null].filter(Boolean);
    box.replaceChildren(...art.slice(0, 3).map(artPic), ...(papers.length > 1 ? [h("div", { class: "xh-papers" }, papers)] : papers)); };
  if (!isFree(P) && collectOn()) { artMarketOpen(); onArt(draw); }
  draw();
  return box;
}
function myPlates() {
  const D = hallDeco(), cas = ADDONS.hallCasino && ADDONS.hallCasino();
  if (!online() && !(D && (D.framed || D.groups.length)) && !cas) return [];
  return [h("button", { type: "button", class: "xh-own-b", "aria-label": "館主名牌：換裝飾、看牆上的東西", onClick: openWall }, D ? D.plate() : null, cas && cas.title ? h("span", { class: "xh-star" }, cas.title) : null)];
}

// ---------- 展台 ----------
const narrow = () => matchMedia("(max-width: 1250px), (max-height: 700px)").matches; // 跟 hall.css 壹樣：這時候圓鈕收起來，點作品先出現「換壹件、取名、拿下來」
let picked = null; // 點到的那壹座："main:2"
function label(it) {
  const nm = it.kind === "pepe" ? pepeNm(it.key) : null, t = itemTitle(it);
  return { soft: it.kind === "pillow", lie: it.kind !== "pillow" && it.pick.姿勢 === "躺平", html: itemHTML(it, it.kind === "pepe" ? { fx: true } : {}), name: t, tip: nm && nm.name ? `${nm.name}（${t}）` : t,
    title: [nm && nm.name ? nm.name : (nm && nm.blank && pnmPlate(it.key, { mini: true })) || (it.kind === "pillow" ? t : plateText(t)), nm && nm.stamp ? pnmStamp() : null],
    sub: it.kind === "pillow" ? describePillow(it.key).printed : [rdot(it.kind === "failed" ? FAILED : it.pick[ROLLED]), " ", it.kind === "failed" ? "失敗作" : it.pick[ROLLED]] };
}
// wing：main 或 week；slots：那壹邊的展台；drop(i, item)：放上去，不行回傳 false；off(i)：拿下來
function room(wing, slots, o) {
  const bar = h("div", { class: "xh-pick", hidden: true });
  const els = slots.map((s, i) => {
    const it = hallItem(P, s), L = it ? label(it) : null, id = `${wing}:${i}`;
    const off = e => { e.stopPropagation(); picked = null; o.off(i); persist(); snd("click"); rerender(); };
    const name = () => (it && it.kind === "pepe" && wing === "main" ? pnmButton(it.key, L.name, () => rerender(), { icon: true }) : null);
    const el = hallPed(i, L, { cls: it && o.bad && o.bad(it) ? "bad" : "", deco: o.deco, acts: it ? [name(), h("button", { type: "button", class: "icon-btn xh-x", "aria-label": `把${L.name}拿下來`, title: "拿下來", onClick: off }, icon("close"))] : null });
    const pick = () => {
      picked = it && picked !== id ? id : null;
      els.forEach((x, k) => x.classList.toggle("sel", picked === `${wing}:${k}`));
      const nb = picked ? name() : null; if (nb) { nb.className = "xh-pb"; nb.append("取名"); }
      bar.hidden = !picked;
      bar.replaceChildren(...(picked ? [h("b", null, L.tip), h("button", { type: "button", class: "xh-pb", onClick: () => o.choose(i) }, "換壹件"), nb, h("button", { type: "button", class: "xh-pb", onClick: off }, icon("close"), "拿下來")].filter(Boolean) : []));
    };
    el.pick = pick;
    // 手上拿著收藏時，點展台＝放上去（placeTarget）；沒拿東西才是選這壹座
    el.addEventListener("click", e => { if (UI.held || e.target.closest("button")) return; if (it && narrow()) pick(); else o.choose(i); });
    el.addEventListener("keydown", e => { if (e.target === el && !UI.held && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); if (it && narrow()) pick(); else o.choose(i); } });
    placeTarget(el, ["pepe", "pillow"], item => o.drop(i, item));
    return el;
  });
  const [w, k] = String(picked || "").split(":");
  if (w === wing && slots[k]) { picked = null; els[k].pick(); } else picked = null;
  return { row: hallRow(els), bar };
}

// 打開大格子：點壹件就放上這座，再跳到下壹座空的，沒有空的就關。上面壹排是每座展台的縮圖，點了換壹座。
// o：{ slots() 現在的展台, drop(i, item), lead(), only(clear) }
const WORD = { rainbow: "顏色", hats: "帽子", flat: "姿勢", legend: ROLLED }; // 挑這幾個主題的時候，每件底下寫看得出合不合的那壹項
function choose(i, o) {
  let at = i; was = null;
  const next = () => { const s = o.slots(), n = s.length; for (let k = 1; k <= n; k++) if (!s[(at + k) % n]) return (at + k) % n; return -1; };
  const name = () => { const it = hallItem(P, o.slots()[at]); return it ? `換掉第 ${at + 1} 座的「${itemTitle(it)}」` : `放上第 ${at + 1} 座展台`; };
  const top = tell => o.slots().map((s, k) => { const it = hallItem(P, s); return h("button", { type: "button", class: "pg-slot" + (k === at ? " on" : "") + (it && o.bad && o.bad(it) ? " bad" : ""), "aria-pressed": String(k === at), "aria-label": `第 ${k + 1} 座：${it ? itemTitle(it) : "空的"}`, html: it ? itemHTML(it) : "", onClick: () => { at = k; tell(); } }); });
  pickGrid({ title: name, lead: o.lead, top, used: it => o.slots().some(s => same(s, it)), word: it => (o.word && it.pick && it.pick[o.word()]) || "",
    strip: { tabs: ["pepe", "failed", "pillow", "repaired"], filterKey: "hall", only: o.only(() => { want = null; rerender(); choose(at, o); }) },
    onPick: it => { const swap = !!o.slots()[at]; if (o.drop(at, it) === false) return false; if (swap) return true; at = next(); /* 換壹件的留在原地，看得到加幾分 */ return at < 0 ? "done" : true; } });
}

function mainHall(root) {
  const hs = hallScore(P), T = hs.theme ? HALL_THEME_TEXT[hs.theme] : null, D = hallDeco(), show = ADDONS.hallShow ? ADDONS.hallShow(openThemes) : null;
  const put = (i, item) => {
    const old = hallScore(P), before = old.score, r = placeInHall(P, i, item);
    if (!r.ok) { note(r.reason || "放不上去", "bad"); return false; }
    snd("submit"); persist(); picked = null; themeTurn(old.theme, hallScore(P).theme);
    if (hallApplauseDue(before, hallScore(P).score)) sndFile("applause", APPLAUSE.vol); // 展廳評分跨過高分門檻
    later(() => { if (UI.screen === "hall") { rerender(); showEvents(r.events); } }, 280);
    return true;
  };
  const bad = it => { const t = wantT(); return !!t && !!t.bad && !themeFits(t.id, it, []); }; // 挑主題的時候，不合、要換掉的那幾座
  const R = room("main", P.hall, { deco: D && D.stand, drop: put, choose: i => choose(i, { slots: () => P.hall, drop: put, lead: wantLead, only: wantOnly, word: () => WORD[want], bad }), bad, off: i => { P.hall[i] = null; } });
  const wall = hallWall({ badge: scoreBadge(hs.score, "滿分 100"), plates: myPlates(), pics: wallPics(), room: R.row, bar: R.bar,
    mid: [T ? flag({ on: true, tag: "本廳主題", name: T.name, text: T.wall }) : nextFlag(hs), show ? show.plate : null] });
  const cab = shelf({ hint: "拖上展台，或點壹件、再點展台", only: wantOnly(), used: it => P.hall.some(s => same(s, it)) });
  // 看館友的展廳、請館友來看（11-09，翊文：「這些分享不需要用分享碼了，直接可以選擇館友才對」）：登入了才有；單機沒有館友，不放按鈕
  const mates = UI.net && PANELS.pickFriend ? [h("i", { class: "xh-gap" }),
    hallTab({ t: "看館友的展廳", s: "看館友", ic: "users", run: () => PANELS.pickFriend({ title: "看館友的展廳", hint: "選壹位館友，走進他的展廳。他不在線也看得到。", onPick: p => go("hall", { friend: { id: p.id, nick: p.nick } }, { action: false }) }) }),
    ADDONS.hallCall ? hallTab({ t: "請館友來看", s: "請館友", ic: "share", run: () => PANELS.pickFriend({ title: "請館友來看", hint: "選壹位館友，請他來看你的展廳。沒有獎勵；他在線上會馬上看到，不在線的下次進館看到。", keep: true, onPick: p => ADDONS.hallCall.send(p) }) }) : null] : [];
  // 窄的畫面：左邊兩張卡和牆上的畫收成三顆鈕
  const near = themeList(hs).find(t => !t.ok), fresh = hallGuestsNew(), art = myArt().length;
  const tile = (t, ic, sub, run) => h("button", { type: "button", onClick: run }, icon(ic), h("b", null, t), h("span", null, sub));
  const tiles = h("div", { class: "xh-tiles" }, tile("主題", "sparkle", T ? T.name : near ? `挑「${tName(near)}」` : "怎麼擺", openThemes),
    tile("留言簿", "scroll", fresh ? `館友 ${fresh} 則新的` : `來過 ${num(P.hallVisitors)} 位`, () => sheet("留言簿", book())), tile((hallDeco() || { groups: [] }).groups.length ? "畫和裝飾" : "牆上的畫", "gallery", art ? `${art} 幅` : "看看", openWall));
  hallShell(root, "我的展廳", [...wingTabs("main"), ...mates], "me", h("aside", { class: "xh-side" }, themeCard(hs), book()), h("div", { class: "xh-main" }, wall, cab), tiles);
  lightsDue(wantAt, near && !swaps(near) ? near.more : 0);
}

// ---------- 本週特展：同壹面牆，左邊換成「這週只能放什麼」 ----------
function weekHall(root) {
  const W = weeklyState(P), T = WEEKLY_TEXT[W.theme] || { name: W.theme, rule: "" }, sc = scoreItems(W.slots.map(s => hallItem(P, s)));
  const put = (i, item) => {
    const r = placeWeekly(P, i, item);
    if (!r.ok) { snd("error"); note(r.reason, "bad"); return false; }
    snd("submit"); if (r.isBest) note(`本週新紀錄：${r.best} 分`, "good");
    persist(); picked = null; later(() => { if (UI.screen === "hall") rerender(); }, 250); return true;
  };
  const R = room("week", W.slots, { drop: put, choose: i => choose(i, { slots: () => W.slots, drop: put, lead: () => `現在 ${scoreItems(W.slots.map(s => hallItem(P, s))).score} 分　本週最高 ${W.best} 分`, only: () => ({ label: `「${T.name}」`, test: it => weeklyAllows(W.theme, hallItem(P, it)) }) }), off: i => { W.slots[i] = null; } });
  const rule = () => [h("p", { class: "xh-rule" }, T.rule), h("div", { class: "xh-nums" }, h("span", null, "現在", h("b", null, String(sc.score))), h("span", null, "本週最高", h("b", null, String(W.best)))), ADDONS.weeklyShow ? ADDONS.weeklyShow(W) : null];
  const wall = hallWall({ badge: scoreBadge(sc.score, `最高 ${W.best}`, "現在"), pics: [], room: R.row, bar: R.bar, mid: flag({ on: true, tag: "本週特展", name: T.name, text: T.rule }) });
  const cab = shelf({ hint: T.rule, used: it => W.slots.some(s => same(s, it)), no: it => !weeklyAllows(W.theme, hallItem(P, it)) });
  // 跟館友比比看：選館友，唯讀看他這週的特展分數和展台。登入了才有
  const vs = UI.net && PANELS.pickFriend && ADDONS.weeklyVs ? [h("i", { class: "xh-gap" }), hallTab({ t: "跟館友比比看", s: "跟館友比", ic: "users", run: () =>
    PANELS.pickFriend({ title: "跟館友比比看", hint: "選壹位館友，看他這週的特展分數和展台，跟你比。不會通知他。", onPick: p => { const box = h("div", { class: "xh-vs" }); sheet(`跟 ${p.nick} 比比看`, box); ADDONS.weeklyVs(p, W, box); } }) })] : [];
  hallShell(root, "我的展廳", [...wingTabs("week"), ...vs], "week", h("aside", { class: "xh-side" }, card("xh-week", h("h3", null, icon("star"), "這週只能放什麼"), rule())), h("div", { class: "xh-main" }, wall, cab),
    h("div", { class: "xh-tiles one" }, h("button", { type: "button", onClick: () => sheet("這週只能放什麼", rule()) }, icon("star"), h("b", null, "這週的規則和獎品"), h("span", null, `本週最高 ${W.best} 分`))));
}

SCREENS.hall = (root, params) => {
  if (wantAt !== params) { wantAt = params; want = null; }
  if (params.place) { // 從別的地方「擺上展廳」進來：放到第壹座空的
    const it = params.place; params.place = null;
    const empty = P.hall.findIndex(s => !s), old = hallScore(P), before = old.score, r = placeInHall(P, empty >= 0 ? empty : 0, it);
    if (r.ok && hallApplauseDue(before, hallScore(P).score)) sndFile("applause", APPLAUSE.vol);
    if (r.ok) { themeTurn(old.theme, hallScore(P).theme); later(() => showEvents(r.events), 300); }
  }
  if (params.friend) { friendHall(root, params); return; } // 走進館友的展廳（多人版 M2）
  if (params.week) weekHall(root); else mainHall(root);
};
