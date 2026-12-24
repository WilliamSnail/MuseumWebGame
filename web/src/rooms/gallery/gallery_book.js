// ================================================================
//  館藏名冊（翊文 12-24：「有沒有一個區域看所有整體畫的庫存現在哪一幅畫是屬於誰的」「要分類一下不然一次看全部的會很亂吧」）
//  打開先看現在買得到的（架上、拍賣中）和各類有幾幅；館友、旅客照人分，庫房照週分。點壹幅看現在在哪、經過誰。
//  資料：NET.call("art", { act: "catalog" }) → { ok, works }，每幅的欄位看 shared/casino/art_book.js 的 casArtCatalog。買的鈕用 ui_art.js 的 artPriceTag（價錢、能不能買只有那裡算）。
// ================================================================
import { casNum } from "../../../../shared/casino/core.js";
import { NUM } from "../../../../shared/core/config.js";
import { addDays, todayStr } from "../../../../shared/core/logic.js";
import { isoMonday, isoWeek } from "../../../../shared/story/core.js";
import { whName } from "../../../../shared/world/core.js";
import { NET } from "../../core/net_firebase.js";
import { go, miniLayer } from "../../core/ui_core.js";
import { UI, btn, h } from "../../core/ui_dom.js";
import { allWeeks } from "../../panels/ui_story.js";
import { ART_HOOKS, artBrief, artPriceTag, onArt } from "../ui_art.js";

const STEP = 12, KEEP = 60000; // 每類壹次畫幾幅；名冊多久內不重問
const CATS = [["buy", "現在買得到"], ["mem", "館友的"], ["npc", "旅客的"], ["vault", "館方庫房"]];
const catOf = x => (x.where === "shelf" || x.where === "auction" ? "buy" : x.where === "player" ? "mem" : x.where === "npc" ? "npc" : "vault");
const ready = () => !!(UI.net && NET.loggedIn), DEV = !!import.meta.env.DEV;
const mk = (cls, ...kids) => h("div", { class: cls }, ...kids);
const tierName = t => (NUM.art.tiers[t] || NUM.art.tiers[0]).name, md = d => { const [, m, n] = String(d).split("-"); return `${+m}/${+n}`; };
const daysLeft = x => Math.max(1, NUM.art.shelfDays - Math.round((Date.parse(todayStr()) - Date.parse(x.date)) / 86400000));

let works = null, at = 0, loading = false, failed = false, mineWas = "";

// 開發沒登入：拿已經展出的畫排壹份示範（玩家看不到）
function fakeWorks() {
  const today = todayStr(), who = ["小明", "小華", "Yuga", "名字很長很長的那位館友"], trip = [["館外的收藏家", null], ["旅客甲", null]];
  const all = allWeeks().flatMap(W => (W.works || []).map(w => ({ w, date: addDays(W.start, (w.day || 1) - 1) }))).filter(x => x.date <= today).sort((a, b) => (a.date < b.date ? 1 : -1));
  return all.map(({ w, date }, i) => {
    const old = (Date.parse(today) - Date.parse(date)) / 86400000, k = i % 9, n = i % 7 === 3 ? 2 : 1;
    const where = k === 4 ? "player" : k === 7 ? "npc" : i === 1 ? "auction" : old < NUM.art.shelfDays ? "shelf" : "vault", nm = who[(i >> 2) % who.length], t = trip[i % 2];
    const names = where === "player" ? Array.from({ length: n }, (_, j) => ({ name: who[((i >> 2) + j) % who.length], g: "g" + ((i >> 2) + j) % who.length, no: j + 1 })) : [];
    return { id: w.id, date, tier: i % 3, title: w.title, where, names, copies: names.length, unknown: 0, npc: where === "npc" ? t[0] : null, npcId: where === "npc" ? "n" + (i % 2) : null, npcUnit: null, price: 1200000, last: where === "vault" ? null : 1200000,
      history: where === "player" ? [{ d: date, to: nm, amt: 1200000, how: "buy" }] : where === "npc" ? [{ d: date, to: nm, amt: 1000000, how: "buy" }, { d: addDays(date, 3), to: t[0], amt: 1350000, how: "npc" }] : [] };
  });
}
async function load(force) {
  if (loading || (!force && works && Date.now() - at < KEEP)) return;
  if (!ready()) { if (DEV) { works = fakeWorks(); at = Date.now(); } return; }
  loading = true;
  try { const r = await NET.call("art", { act: "catalog" }); failed = !(r && r.ok); if (r && r.ok) { works = r.works || []; at = Date.now(); } } catch (e) { failed = true; }
  loading = false;
}
export const bookBrief = () => (works ? `${works.length} 幅` : "每幅在誰手上");

const to = p => go("gallery", Object.assign({ tab: "book" }, p), { action: false });
const thumb = x => h("i", { class: "gk-pic", "aria-hidden": "true", html: ART_HOOKS.art(x.id) || "" });
const owners = x => x.names.map(n => n.name + (x.copies > 1 ? `（第 ${n.no} 份）` : "")).concat(x.unknown ? [`沒記到名字的館友${x.unknown > 1 ? ` ${x.unknown} 位` : ""}`] : []).join("、");
const npcText = x => (x.npc || "館外的收藏家") + (x.npcUnit ? `（${whName(x.npcUnit)}）` : "");
export const whereText = x => (x.where === "shelf" ? (daysLeft(x) > 1 ? `架上，還放 ${daysLeft(x)} 天` : "架上，今天最後壹天") : x.where === "auction" ? "拍賣中" : x.where === "player" ? `在${owners(x)}手上` : x.where === "npc" ? `在${npcText(x)}手上` : "在館方庫房");

// 壹幅：點左邊看經過；買得到的右邊有鈕
function row(x) {
  const act = x.where === "shelf" ? artPriceTag(x.id) : x.where === "auction" ? mk("gw-price", btn("去看拍賣", () => go("gallery", { tab: "auction" }, { action: false }), "small")) : null;
  return h("li", { class: "gk-row" + (act ? " buy" : "") },
    h("button", { type: "button", class: "gk-open", "aria-label": `${x.title}，看經過誰`, onClick: () => detail(x) }, thumb(x),
      h("span", { class: "gk-t" }, h("b", null, x.title), h("small", null, h("i", { class: "gk-tier" }, tierName(x.tier)), `${md(x.date)} 展出`), h("small", { class: "gk-where" }, whereText(x)))), act);
}
const HOW = { buy: e => `${e.to} 跟館方買下`, sell: () => "賣回館方", auction: e => `${e.to} 在拍賣得標`, npc: e => `${e.to || "館外的收藏家"} 帶走` };
function detail(x) {
  const m = miniLayer(x.title, `${tierName(x.tier)}・${whereText(x)}`);
  m.card.classList.add("gk-card");
  m.card.append(h("div", { class: "gk-big", "aria-hidden": "true", html: ART_HOOKS.art(x.id) || "" }), h("h3", null, "這幅畫的經過"),
    h("ol", { class: "gk-hist" }, h("li", null, h("i", null, md(x.date)), h("span", null, "在畫廊展出")),
      x.unknown ? h("li", null, h("i", null, "以前"), h("span", null, `館方賣出 ${x.unknown} 份，那時候沒有記名字`)) : null,
      x.history.map(e => h("li", null, h("i", null, md(e.d)), h("span", null, (HOW[e.how] || (() => ""))(e)), e.amt ? h("b", null, casNum(e.amt)) : null))),
    mk("gk-card-b", btn("看畫", () => { m.close(); ART_HOOKS.view && ART_HOOKS.view(x.id); }, "primary"), btn("關上", m.close)));
  m.layer.addEventListener("click", e => { if (e.target === m.layer) m.close(); });
}
// 壹段畫：先畫 STEP 幅，再按才多畫
function list(items, first = STEP) {
  const ul = h("ul", { class: "gk-list" }), more = btn("", () => add(STEP), "small gk-more"); let n = 0;
  const add = k => { ul.append(...items.slice(n, n + k).map(row)); n = Math.min(items.length, n + k); const left = items.length - n; more.textContent = left > STEP ? `再看 ${STEP} 幅（還有 ${left} 幅）` : `看剩下的 ${left} 幅`; more.hidden = n >= items.length; };
  add(first); return items.length ? mk("gk-sec", ul, more) : h("p", { class: "gk-none" }, "這裡現在沒有畫。");
}
// 照人分：館友看分組代號（同名不會混在壹起），壹幅有好幾份就每個人都算
function people(items, cat) {
  const M = new Map(), put = (key, name, sub, x) => { const o = M.get(key) || { key, name, sub, l: [] }; o.l.push(x); M.set(key, o); };
  for (const x of items) if (cat === "npc") put(x.npcId || "?", x.npc || "館外的收藏家", x.npcUnit ? whName(x.npcUnit) : "", x);
    else { x.names.forEach(n => put(n.g || "n:" + n.name, n.name, "", x)); if (x.unknown) put("?", "沒記到名字的館友", "改版以前買的", x); }
  return [...M.values()].sort((a, b) => (a.key === "?") - (b.key === "?") || b.l.length - a.l.length);
}
const tile = (o, onClick) => h("button", { type: "button", class: "gk-tile", onClick }, h("b", null, o.name), h("span", null, `${o.l.length} 幅`), o.sub ? h("small", null, o.sub) : null, h("i", { class: "gk-pics", "aria-hidden": "true" }, o.l.slice(0, 3).map(thumb)));

// ---------- 名冊的牆裡面 ----------
export function bookPane(params) {
  const box = mk("gk"), cat = CATS.some(c => c[0] === params.cat) ? params.cat : null, look = DEV && Number(params.look) || 2; // look：三種擺法給美術統籌挑（12-24），選好就拿掉
  const draw = () => {
    if (!works) { box.replaceChildren(h("p", { class: "gk-none" }, failed ? "現在翻不到名冊，晚點再來。" : ready() || DEV ? "翻名冊中……" : "登入之後才看得到名冊。")); return; }
    const by = Object.fromEntries(CATS.map(([k]) => [k, works.filter(x => catOf(x) === k)])), buy = by.buy.slice().sort((a, b) => (b.where === "auction") - (a.where === "auction") || (a.date < b.date ? 1 : -1));
    const cards = ks => mk("gk-cats", ks.map(k => tile({ name: CATS.find(c => c[0] === k)[1], l: by[k], sub: { buy: "架上和拍賣", mem: "照人分", npc: "照人分", vault: "照展出的那週分" }[k] }, () => to({ cat: k, look: params.look }))));
    const tabs = on => h("div", { class: "gk-tabs", role: "tablist" }, CATS.map(([k, n]) => h("button", { type: "button", role: "tab", "aria-selected": String(k === on), class: k === on ? "on" : "", onClick: () => to({ cat: k, look: params.look }) }, n, h("small", null, String(by[k].length)))));
    const head = (t, back) => mk("gk-head", btn("← 回上壹頁", () => to(Object.assign({ look: params.look }, back)), "small"), h("h3", null, t));
    if (!cat) { box.replaceChildren(...(look === 1 ? [cards(["buy", "mem", "npc", "vault"])] : look === 3 ? [tabs("buy"), list(buy)] : [h("h3", { class: "gk-h" }, "現在買得到", h("small", null, `${buy.length} 幅`)), list(buy, 6), h("h3", { class: "gk-h" }, "其他的畫在哪"), cards(["mem", "npc", "vault"])])); return; }
    const all = by[cat], tier = params.tier == null ? null : Number(params.tier), have = [...new Set(all.map(x => x.tier))].sort(), pick = tier == null ? all : all.filter(x => x.tier === tier);
    const here = Object.assign({ cat, look: params.look }, params.who ? { who: params.who } : {});
    const chips = have.length > 1 ? h("div", { class: "gk-chips", role: "group", "aria-label": "稀有度" }, [[null, "全部"], ...have.map(t => [t, tierName(t)])].map(([t, n]) => h("button", { type: "button", "aria-pressed": String(t === tier), class: t === tier ? "on" : "", onClick: () => to(Object.assign({}, here, t == null ? {} : { tier: t })) }, n))) : null;
    const top = look === 3 ? tabs(cat) : head(CATS.find(c => c[0] === cat)[1] + `　${all.length} 幅`, {});
    let body;
    if (cat === "buy") body = [list(pick.slice().sort((a, b) => (b.where === "auction") - (a.where === "auction") || (a.date < b.date ? 1 : -1)))];
    else if (cat === "vault") { // 照展出的那壹週，最新的打開，其他點了才畫
      const M = new Map(); for (const x of pick) { const k = isoWeek(x.date); if (!M.has(k)) M.set(k, []); M.get(k).push(x); }
      body = [...M].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([k, l], i) => { const mon = isoMonday(k), d = h("details", { class: "gk-week", open: i ? null : "" }, h("summary", null, h("b", null, `${md(mon)}～${md(addDays(mon, 6))}`), h("small", null, `${l.length} 幅`))), fill = () => { if (d.open && !d.querySelector(".gk-sec")) d.append(list(l)); }; d.addEventListener("toggle", fill); fill(); return d; });
    } else {
      const P2 = people(pick, cat), one = params.who && P2.find(o => o.key === params.who);
      if (params.who) { box.replaceChildren(head(one ? `${one.name}　${one.l.length} 幅` : "這裡現在沒有畫", { cat }), ...[chips, one ? list(one.l) : null].filter(Boolean)); return; }
      body = [P2.length ? mk("gk-cats who", P2.map(o => tile(o, () => to({ cat, who: o.key, look: params.look })))) : h("p", { class: "gk-none" }, "這裡現在沒有畫。")];
    }
    box.replaceChildren(...[top, chips, ...body].filter(Boolean));
  };
  mineWas = artBrief().mineIds.join();
  onArt(() => { const now = artBrief().mineIds.join(); if (now !== mineWas) { const had = mineWas; mineWas = now; if (had || works) load(true).then(() => box.isConnected && draw()); } }); // 剛買了或賣了：名冊重問壹次
  load().then(() => { if (box.isConnected || !works) draw(); }); draw();
  return box;
}
