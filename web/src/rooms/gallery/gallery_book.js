// ================================================================
//  館藏名冊（翊文 12-24：「有沒有一個區域看所有整體畫的庫存現在哪一幅畫是屬於誰的」「要分類一下不然一次看全部的會很亂吧」）
//  最上面壹排頁籤：四類各幾幅；打開先看現在買得到的（架上、拍賣中）。館友、旅客照人分，庫房照週分。點壹幅看現在在哪、經過誰。
//  資料：NET.call("art", { act: "catalog" }) → { ok, works }，每幅的欄位看 shared/casino/art_book.js 的 casArtCatalog。買的鈕用 ui_art.js 的 artPriceTag（價錢、能不能買只有那裡算）。
// ================================================================
import { casArtClock, casArtNews, casArtNpcBuys, casArtNpcOwns, casArtPath, casArtWasMine } from "../../../../shared/casino/art_book.js";
import { casNum } from "../../../../shared/casino/core.js";
import { NUM } from "../../../../shared/core/config.js";
import { FRESH_KEY } from "../../../../shared/core/fresh.js";
import { addDays, todayStr } from "../../../../shared/core/logic.js";
import { isoMonday, isoWeek } from "../../../../shared/story/core.js";
import { whName } from "../../../../shared/world/core.js";
import { NET } from "../../core/net_firebase.js";
import { ADDONS, P, freshTag, go, miniLayer, persist } from "../../core/ui_core.js";
import { UI, btn, h, icon } from "../../core/ui_dom.js";
import { npcName } from "../../panels/ui_npc_card.js";
import { allWeeks } from "../../panels/ui_story.js";
import { ART_HOOKS, artBrief, artPriceTag, artShelf, aucTag, keepArt, onArt } from "../ui_art.js";

const STEP = 12, KEEP = 60000, KEEP_MINE = 600000; // 每類壹次畫幾幅；名冊多久內不重問；畫廊別的牆只看自己的新消息，十分鐘問壹次就好
const CATS = [["buy", "現在買得到"], ["mem", "館友的"], ["npc", "旅客的"], ["vault", "館方庫房"]];
const catOf = x => (x.where === "shelf" || x.where === "auction" ? "buy" : x.where === "player" ? "mem" : x.where === "npc" ? "npc" : "vault");
const ready = () => !!(UI.net && NET.loggedIn), DEV = !!import.meta.env.DEV;
const mk = (cls, ...kids) => h("div", { class: cls }, ...kids);
const tierName = t => (NUM.art.tiers[t] || NUM.art.tiers[0]).name, md = d => { const [, m, n] = String(d).split("-"); return n ? `${+m}/${+n}` : "以前"; }; // 補進來的舊紀錄沒有日期
const daysLeft = x => Math.max(1, NUM.art.shelfDays - Math.round((Date.parse(todayStr()) - Date.parse(x.date)) / 86400000));

export const shelfText = date => { const n = daysLeft({ date }); return n > 1 ? `架上還剩 ${n} 天` : "架上只到今天"; };
const rank = x => (x.where === "auction" ? 0 : daysLeft(x) === 1 ? 1 : 2); // 拍賣中、今天最後壹天的排前面
let works = null, me = null, at = 0, job = null, failed = false;

// 開發沒登入：拿已經展出的畫排壹份示範（玩家看不到）
function fakeWorks() {
  const today = todayStr(), who = ["小明", "小華", "Yuga", "名字很長很長的那位館友"], trip = [["館外的收藏家", null], ["旅客甲", null]];
  const all = allWeeks().flatMap(W => (W.works || []).map(w => ({ w, date: addDays(W.start, (w.day || 1) - 1) }))).filter(x => x.date <= today).sort((a, b) => (a.date < b.date ? 1 : -1));
  const D = n => addDays(today, -n), mine = [ // 我的收藏那三幅，和兩幅以前是我的（名字跟 ui_art.js 的 FAKE_MINE 對得上）
    ["d1", "歪頭的佩佩", 2, [[20, "小華", 1000000, "buy"], [9, "我", 1200000, "auction"]]], ["d2", "窗邊的黃昏", 1, [[16, "我", 480000, "buy"]]], ["d3", "無名的肖像", 0, [[30, "名字很長很長的那位館友", 30000, "buy"], [21, "館外的收藏家", 32000, "npc"], [1, "我", 30000, "auction"]]],
    ["d8", "夜班的燈", 1, [[25, "我", 900000, "buy"], [2, "小明", 1100000, "auction"]]], ["d9", "空椅子", 0, [[40, "我", 400000, "buy"], [0, "旅客甲", 420000, "npc"]]],
  ].map(([id, title, tier, H]) => { const history = H.map(([n, to, amt, how]) => ({ d: D(n), to, amt, how, ...(how === "npc" ? { npcId: "v-jie" } : { g: to === "我" ? "gme" : "g" + to }) })), z = history[history.length - 1]; return { id, title, tier, date: D(H[0][0]), where: z.how === "npc" ? "npc" : "player", names: z.how === "npc" ? [] : [{ name: z.to, g: z.g, no: 1 }], copies: z.how === "npc" ? 0 : 1, unknown: 0, npc: z.how === "npc" ? z.to : null, npcId: z.how === "npc" ? "v-jie" : null, npcUnit: null, price: null, last: z.amt, history }; });
  return mine.concat(all.map(({ w, date }, i) => {
    const old = (Date.parse(today) - Date.parse(date)) / 86400000, k = i % 9, n = i % 7 === 3 ? 2 : 1;
    const where = k === 4 ? "player" : k === 7 ? "npc" : i === 1 ? "auction" : old < NUM.art.shelfDays ? "shelf" : "vault", nm = who[(i >> 2) % who.length], t = trip[i % 2];
    const names = where === "player" ? Array.from({ length: n }, (_, j) => ({ name: who[((i >> 2) + j) % who.length], g: "g" + ((i >> 2) + j) % who.length, no: j + 1 })) : [];
    return { id: w.id, date, tier: i % 3, title: w.title, where, names, ...(where === "vault" && i % 3 === 2 ? { back: addDays(today, 1 + i % 14) } : {}), copies: names.length, unknown: 0, npc: where === "npc" ? t[0] : null, npcId: where === "npc" ? (i % 2 ? "v-bin" : "v-jie") : null, npcUnit: null, price: 1200000, last: where === "vault" ? null : 1200000,
      history: where === "player" ? [{ d: date, to: nm, amt: 1200000, how: "buy" }] : where === "npc" ? [{ d: date, to: nm, amt: 1000000, how: "buy" }, { d: i === 7 ? today : addDays(date, 3), to: t[0], amt: 1350000, how: "npc", npcId: i % 2 ? "v-bin" : "v-jie" }] : [] };
  }));
}
// 正在問的時候又叫：等同壹份；force（剛買賣完）再重問壹次，不能拿到買之前的
function load(force, keep = KEEP) {
  if (job) return force ? job.then(() => load(true)) : job;
  if (!force && works && Date.now() - at < keep) return Promise.resolve();
  if (!ready()) { if (DEV) { works = fakeWorks(); me = "gme"; at = Date.now(); } return Promise.resolve(); }
  job = (async () => { try { const r = await NET.call("art", { act: "catalog" }); failed = !(r && r.ok); if (r && r.ok) { works = r.works || []; me = r.me || null; at = Date.now(); } } catch (e) { failed = true; } job = null; })();
  return job;
}
// 自己買了、賣了，或架上的被別人買走：名冊重問壹次
function watch(draw) {
  const mark = () => { const b = artBrief(); return b.known ? b.mineIds.concat("|", b.soldIds).join() : null; }; let was = mark();
  onArt(() => { const now = mark(); if (now === was) return; const first = was === null; was = now; if (!first) load(true).then(draw); });
}
// ---------- 我的收藏要的：這幅經過誰、有沒有新消息、以前是我的（同壹份名冊，不另外記；看過沒有記在存檔的 fresh） ----------
const newsOf = x => { const n = casArtNews(x, me, todayStr()), b = P.fresh && P.fresh.gallery; return n && !(b && b[FRESH_KEY.art(x.id, n.key)] === false) ? n : null; };
function seen(x, n) {
  const f = P.fresh || (P.fresh = {}), b = f.gallery || (f.gallery = {}), head = FRESH_KEY.art(x.id, "");
  Object.keys(b).forEach(k => { if (k.startsWith(head)) delete b[k]; }); // 壹幅只留最後壹筆
  b[FRESH_KEY.art(x.id, n.key)] = false; persist(); artShelf().redraw();
}
export function myArt() {
  const L = works || [];
  return { get: id => L.find(x => x.id === id), isNew: id => { const x = L.find(o => o.id === id); return !!(x && newsOf(x)); }, news: L.filter(newsOf).length, past: L.filter(x => casArtWasMine(x, me)) };
}
export const pathText = x => { const l = casArtPath(x, me); return (l.length > 3 ? ["…"].concat(l.slice(-3)) : l).join(" → "); };
// 畫廊每面牆都叫壹次（名冊那面自己會問）
export function bookMine() { const was = at, done = () => { if (at !== was) artShelf().redraw(); }; watch(() => artShelf().redraw()); load(false, KEEP_MINE).then(done); }
export function pastCard() {
  const m = miniLayer("以前是你的畫", "點壹幅，看它現在在哪、經過誰。"), box = h("ul", { class: "gk-list" });
  const draw = () => box.replaceChildren(...myArt().past.sort((a, b) => !!newsOf(b) - !!newsOf(a)).map(x => row(x, true)));
  const off = keepArt(() => (m.layer.isConnected ? draw() : off()));
  m.card.classList.add("gk-past"); draw(); m.card.append(box, mk("gk-card-b", btn("關上", m.close)));
  m.layer.addEventListener("click", e => { if (e.target === m.layer) m.close(); });
}
export const bookBrief = () => (works ? `${works.length} 幅` : "查主人");
export const bookToday = () => casArtNpcBuys(works).filter(r => r.e.d === todayStr()).length; // 旅客今天買走幾幅

const to = p => go("gallery", Object.assign({ tab: "book" }, p), { action: false });
const thumb = x => h("i", { class: "gk-pic", "aria-hidden": "true", html: ART_HOOKS.art(x.id) || "" });
const owners = x => x.names.map(n => (me && n.g === me ? "你" : n.name) + (x.copies > 1 ? `（第 ${n.no} 份）` : "")).concat(x.unknown ? [`沒記到名字的館友${x.unknown > 1 ? ` ${x.unknown} 位` : ""}`] : []).join("、");
const npcText = x => (x.npc || "館外的收藏家") + (x.npcUnit ? `（${whName(x.npcUnit)}）` : "");
export const whereText = x => (x.where === "shelf" ? shelfText(x.date) : x.where === "auction" ? "拍賣中" + (x.names.length ? `，${owners(x)}的` : x.npc ? `，${x.npc}的` : "") : x.where === "player" ? `在${owners(x)}手上` : x.where === "npc" ? `在${npcText(x)}手上` : x.back ? `在館方庫房，${md(x.back)} 再拿出來拍` : "在館方庫房，現在不賣");

// 買得到的才有，跟特展牆上同壹種吊牌：架上的是價錢和「買下」，拍賣中的是「去看拍賣」
const buyBox = (x, leave) => (x.where === "shelf" ? artPriceTag(x.id, x.title) : x.where === "auction" ? mk("gw-price gp-tag", aucTag(`《${x.title}》`, leave)) : null);
// 壹幅：點左邊看經過；買得到的右邊有鈕
function row(x, past) { // past：以前是我的那張小卡，不放買的鈕，有新消息標「新」
  const act = past ? null : buyBox(x), n = past && newsOf(x), last = past && x.history[x.history.length - 1];
  return h("li", { class: "gk-row" + (act ? " buy" : "") },
    h("button", { type: "button", class: "gk-open", "aria-label": `${x.title}，看經過誰`, onClick: () => detail(x) }, thumb(x),
      h("span", { class: "gk-t" }, h("b", null, x.title, n ? freshTag() : null), h("small", null, h("i", { class: "gk-tier" }, tierName(x.tier)), `${md(x.date)} 展出`), h("small", { class: "gk-where" }, whereText(x)), last ? h("small", null, `${md(last.d)} ${say(last)}`) : null)), act);
}
const HOW = { buy: e => `${e.to} 跟館方買下`, sell: e => (e.to ? `${e.to} 賣回館方` : "賣回館方"), auction: e => `${e.to} 在拍賣得標`, npc: e => `${e.to || "館外的收藏家"} 買走`, return: e => (e.to ? `${e.to} 捐回館裡` : "捐回館裡") };
const say = e => ((HOW[e.how] || (() => ""))(me && e.g === me ? Object.assign({}, e, { to: "你" }) : e)).replace(/^你 /, "你");
export function detail(x, from) { // from：從旅客卡開的：要蓋在卡上面；離開畫廊（看畫、去拍賣）時 from.leave 把卡也關掉
  const n = newsOf(x);
  const m = miniLayer(x.title, `${tierName(x.tier)}・${whereText(x)}`);
  m.card.classList.add("gk-card");
  if (from) m.layer.classList.add("sp-top");
  const leave = () => { m.close(); if (from) from.leave(); };
  let buy = buyBox(x, leave); // 背後的畫面會重畫、清掉鈕的更新，所以小卡自己聽：買到了就關上，被買走了就換字
  if (x.where === "shelf") { const off = keepArt(() => { if (!m.layer.isConnected) return off(); if (artBrief().mineIds.includes(x.id)) { off(); m.close(); return; } const b = buyBox(x); buy.replaceWith(b); buy = b; }); }
  const see = h("button", { type: "button", class: "gk-big", "aria-label": `看畫：${x.title}`, onClick: () => { leave(); ART_HOOKS.view && ART_HOOKS.view(x.id); } }, h("i", { "aria-hidden": "true", html: ART_HOOKS.art(x.id) || "" }), h("span", { class: "gp-look on", "aria-hidden": "true" }, h("span", null, "按畫來看", icon("eye")))); // 按畫本身就看畫（12-25）
  m.card.append(see, ...(buy ? [buy] : []), mk("gk-card-b", btn("關上", m.close)),
    h("h3", null, "這幅畫的經過"),
    h("ol", { class: "gk-hist" }, h("li", null, h("i", null, md(x.date)), h("span", null, "在畫廊展出")),
      x.unknown ? h("li", null, h("i", null, "以前"), h("span", null, `館方賣出 ${x.unknown} 份，那時候沒有記名字`)) : null,
      x.history.map((e, i) => h("li", null, h("i", null, md(e.d)), h("span", null, e.how === "npc" && e.npcId ? [npcName(e.npcId, e.to), " 買走"] : say(e), n && i === x.history.length - 1 ? freshTag() : null), e.amt ? h("b", null, casNum(e.amt)) : null))));
  m.layer.addEventListener("click", e => { if (e.target === m.layer) m.close(); });
  if (n) seen(x, n);
}
// 旅客卡的「收藏」那壹列（ui_npc_card.js 經 ADDONS 叫）：同壹份名冊，網頁已經有、還新的就不再問。壹幅都沒有就整列不出現
ADDONS.npcArt = async (id, slot, close) => {
  await load(false, KEEP_MINE);
  const l = casArtNpcOwns(works, id);
  if (!l.length || !slot.isConnected) return;
  const one = x => h("li", null, h("button", { type: "button", "aria-label": `${x.title}，看經過誰`, onClick: () => detail(x, { leave: close }) }, thumb(x), h("span", null, h("b", { title: x.title }, x.title), x.where === "auction" ? h("small", null, "拍賣中") : null)),
    x.where === "auction" ? btn("去拍賣", () => { close(); go("gallery", { tab: "auction" }, { action: false }); }, "small") : null);
  const ul = h("ul", { class: "npk-arts" }, l.slice(0, 3).map(one)), more = btn(`看剩下的 ${l.length - 3} 幅`, () => { ul.append(...l.slice(3).map(one)); more.remove(); }, "small npk-more");
  slot.append(h("b", { class: "npk-k" }, "收藏"), h("div", { class: "npk-v" }, h("span", null, `手上有 ${l.length} 幅畫`), ul, l.length > 3 ? more : null));
  slot.hidden = false;
};
// 壹段畫：先畫 STEP 幅，再按才多畫
function list(items, make = x => row(x), first = innerWidth < 900 ? STEP / 2 : STEP) { // 手機先放六幅：底下的看板才不用捲很久
  const ul = h("ul", { class: "gk-list" }), more = btn("", () => add(STEP), "small gk-more"); let n = 0;
  const add = k => { ul.append(...items.slice(n, n + k).map(x => make(x))); n = Math.min(items.length, n + k); const left = items.length - n; more.textContent = left > STEP ? `再看 ${STEP} 幅（還有 ${left} 幅）` : `看剩下的 ${left} 幅`; more.hidden = n >= items.length; };
  add(first); return items.length ? mk("gk-sec", ul, more) : h("p", { class: "gk-none" }, "這裡現在沒有畫。");
}
// 最近被買走的壹筆：左邊看經過，右邊的旅客名字開旅客卡（兩顆分開，不鈕包鈕）
const bought = ({ x, e }) => h("li", { class: "gk-row" + (e.npcId ? " buy" : "") }, h("button", { type: "button", class: "gk-open", "aria-label": `${x.title}，看經過誰`, onClick: () => detail(x) }, thumb(x),
  h("span", { class: "gk-t" }, h("b", null, x.title), h("small", { class: "gk-where" }, e.npcId ? "旅客買走" : `${e.to || "館外的收藏家"} 買走`), h("small", null, `${e.d === todayStr() ? "今天" + (e.at ? " " + casArtClock(e.at) : "") : md(e.d)}${e.amt ? `　${casNum(e.amt)}` : ""}`))),
  e.npcId ? npcName(e.npcId, e.to, { cls: "gk-who" }) : null);
// 照人分：館友看分組代號（同名不會混在壹起），壹幅有好幾份就每個人都算
function people(items, cat) {
  const M = new Map(), put = (key, name, sub, x) => { const o = M.get(key) || { key, name, sub, l: [] }; o.l.push(x); M.set(key, o); };
  for (const x of items) if (cat === "npc") put(x.npcId || "?", x.npc || "館外的收藏家", x.npcUnit ? whName(x.npcUnit) : "", x);
    else { x.names.forEach(n => put(n.g || "n:" + n.name, n.name, "", x)); if (x.unknown) put("?", "沒記到名字的館友", "改版以前買的", x); }
  return [...M.values()].sort((a, b) => (a.key === "?") - (b.key === "?")); // 照手上最新的那幅排，不照幅數（那樣像排行榜）
}
const tile = (o, onClick) => h("button", { type: "button", class: "gk-tile", onClick }, h("b", null, o.name), h("span", null, `${o.l.length} 幅`), o.sub ? h("small", null, o.sub) : null, h("i", { class: "gk-pics", "aria-hidden": "true" }, o.l.slice(0, 3).map(thumb)));

// ---------- 名冊的牆裡面 ----------
export function bookPane(params) {
  const box = mk("gk"), cat = CATS.some(c => c[0] === params.cat) ? params.cat : "buy";
  const draw = () => {
    if (!works) { box.replaceChildren(h("p", { class: "gk-none" }, failed ? "現在翻不到名冊，晚點再來。" : ready() || DEV ? "翻名冊中……" : "登入之後才看得到名冊。")); return; }
    const by = Object.fromEntries(CATS.map(([k]) => [k, works.filter(x => catOf(x) === k)]));
    const tabs = h("div", { class: "gk-tabs", role: "tablist" }, CATS.map(([k, n]) => h("button", { type: "button", role: "tab", "aria-selected": String(k === cat), class: k === cat ? "on" : "", onClick: () => to({ cat: k }) }, n, h("small", null, `${by[k].length} 幅`))));
    const head = t => mk("gk-head", btn("← 回上壹頁", () => to({ cat }), "small"), h("h3", null, t));
    const all = by[cat], tier = params.tier == null ? null : Number(params.tier), have = [...new Set(all.map(x => x.tier))].sort(), pick = tier == null ? all : all.filter(x => x.tier === tier);
    const here = Object.assign({ cat }, params.who ? { who: params.who } : {});
    const chips = have.length > 1 ? h("div", { class: "gk-chips", role: "group", "aria-label": "稀有度" }, [[null, "全部"], ...have.map(t => [t, tierName(t)])].map(([t, n]) => h("button", { type: "button", "aria-pressed": String(t === tier), class: t === tier ? "on" : "", onClick: () => to(Object.assign({}, here, t == null ? {} : { tier: t })) }, n))) : null;
    let body;
    if (cat === "buy") body = [list(pick.slice().sort((a, b) => rank(a) - rank(b) || (a.date < b.date ? 1 : -1)))];
    else if (cat === "vault") { // 照展出的那壹週，最新的打開，其他點了才畫
      const M = new Map(); for (const x of pick) { const k = isoWeek(x.date); if (!M.has(k)) M.set(k, []); M.get(k).push(x); }
      body = [...M].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([k, l], i) => { const mon = isoMonday(k), d = h("details", { class: "gk-week", open: i ? null : "" }, h("summary", null, h("b", null, `${md(mon)}～${md(addDays(mon, 6))}`), h("small", null, `${l.length} 幅`))), fill = () => { if (d.open && !d.querySelector(".gk-sec")) d.append(list(l)); }; d.addEventListener("toggle", fill); fill(); return d; });
    } else {
      const P2 = people(pick, cat), one = params.who && P2.find(o => o.key === params.who);
      if (params.who) { box.replaceChildren(tabs, head(one ? `${one.name}　${one.l.length} 幅` : "這裡現在沒有畫"), ...[chips, one ? list(one.l) : null].filter(Boolean)); return; }
      body = [P2.length ? mk("gk-cats who", P2.map(o => tile(o, () => to({ cat, who: o.key })))) : h("p", { class: "gk-none" }, "這裡現在沒有畫。")];
      const buys = cat === "npc" ? casArtNpcBuys(works).filter(r => tier == null || r.x.tier === tier) : [];
      if (buys.length) body = [mk("gk-head", h("h3", null, "最近被買走的")), list(buys, bought, innerWidth < 900 ? 3 : 4), mk("gk-head", h("h3", null, "照旅客分")), ...body];
    }
    box.replaceChildren(...[tabs, chips, ...body].filter(Boolean));
  };
  watch(() => box.isConnected && draw());
  load().then(() => { if (box.isConnected) draw(); }); draw();
  return box;
}
