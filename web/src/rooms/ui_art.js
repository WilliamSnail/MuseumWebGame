// ================================================================
//  藝術市場第一步（11-14）：畫廊「今日特展」每幅畫下面的「買下」「賣回」，和「我收藏的畫」。
//  規則和錢都在伺服器（functions/casino/art.js、shared/casino/art.js）：這裡只拿報價、按按鈕、畫結果。
//  定位是避險資產（翊文：「畫可以當像富人買用來避險的感覺」）：價錢不閃、不跳、不用紅綠箭頭，安安靜靜寫一個數字。
//  沒登入、連不上伺服器就不顯示（畫廊照常）。介面上的字照第 1 代用「壹」。
// ================================================================
import { casNum } from "../../../shared/casino/core.js";
import { CAS_ART } from "../../../shared/casino/art.js";
import { casArtClock } from "../../../shared/casino/art_book.js";
import { openNpcCard } from "../panels/ui_npc_card.js";
import { NET } from "../core/net_firebase.js";
import { needSaved, SAVE_LATE } from "../core/save_wait.js";
import { CAS_AUC, casAucBackReserve, casAucCryRule, casAucListHint } from "../../../shared/casino/auction.js";
import { NUM } from "../../../shared/core/config.js";
import { APPLAUSE, aucDealDone } from "../../../shared/social/applause.js";
import { ADDONS, go, setChips } from "../core/ui_core.js"; import { UI, btn, celebrate, h, note, snd, sndFile } from "../core/ui_dom.js";
import { reloadSave } from "../panels/ui_login.js"; import { hitShow } from "./gallery/auction_hit.js"; import { pubLot, takeOutbid, tickLots } from "./gallery/auction_lot.js";

let data = null; // 最近一次的報價 { items, mine, left, perDay, holdMax, sellPct, chips }；重畫畫廊時先用這份，背景再問一次
let msg = null; // { text, tone } 最近一次買賣的結果
let busy = false, loading = false, failed = false;
const views = new Set(); // 現在畫面上的區塊：資料變了就一起重畫

const ready = () => !!(UI.net && NET.loggedIn);
const DEV = !!import.meta.env.DEV;
const fake = () => DEV && !ready(); // 開發的時候沒登入：用示範資料把畫面畫出來（玩家看不到）
// 「看畫」：收藏裡的畫也能點開來看（ui_story.js 登記，那邊才有畫的內容和看畫的流程：第壹次看拿靈感、可怕的畫要擲理智）
export const ART_HOOKS = { view: null, art: null }; // art(畫的 id) → 這幅畫的 svg 字串（拍賣的畫架上放縮圖用）
export const collectOn = () => ready() || DEV; // 「我收藏的畫」頁籤
export const auctionOn = () => ready() || DEV; // 「拍賣」頁籤：登入了才有；開發沒登入用示範資料
const FAKE_MINE = [
  { id: "d1", title: "歪頭的佩佩", tierName: "珍藏", paid: 120000, price: 131000, sellPrice: 117900, breakEven: 6 },
  { id: "d2", title: "窗邊的黃昏", tierName: "稀有", paid: 480000, price: 452000, sellPrice: 406800, breakEven: 0 },
  { id: "d3", title: "無名的肖像", tierName: "普通", paid: 30000, price: 30500, sellPrice: 27450, breakEven: 2 },
];
FAKE_MINE[0].lock = "au-demo"; // 示範：第壹幅正在拍賣
const FAKE = { items: [], mine: FAKE_MINE, left: 3, perDay: 3, holdMax: 12, sellPct: 90, chips: 660790 };
// 看樣子用（只有開發沒登入時）：網址加 ?art=sold，架上的畫輪流是館友、旅客、名字最長的館友買走的；?art=full，我的收藏掛滿
const DEMO = DEV ? new URLSearchParams(location.search).get("art") : null, WHO = ["小明", "退休的郵差", "名字很長很長的那壹位館友"], sold = [];
const fakeItem = id => { if (DEMO === "sold" && !sold.includes(id)) sold.push(id); return Object.assign({ id, tier: 2, tierName: "珍藏", price: 120000, sellPrice: 108000, owned: false, canBuy: true }, DEMO === "sold" ? { canBuy: false, sold: CAS_ART.soldTo.replace("{who}", WHO[sold.indexOf(id) % 3]), ...(sold.indexOf(id) % 3 === 1 ? { soldNpc: { id: "v-jie", name: "退休的郵差", at: Date.now() } } : {}) } : {}); };
if (DEMO === "full") for (let i = 3; i < 12; i++) FAKE_MINE.push(Object.assign({}, FAKE_MINE[1 + i % 2], { id: "d" + (i + 1), title: ["夜班的燈", "等湯圓的那壹隻", "棋盤地板"][i % 3] }));
const kept = new Set(); // 畫面重畫也不清掉的（名冊點開的小卡），用完自己拿掉
const redraw = () => { views.forEach(f => f()); [...kept].forEach(f => f()); };
const mk = (cls, ...kids) => h("div", { class: cls }, ...kids);

async function quote() {
  if (fake()) { data = FAKE; redraw(); return; }
  if (!ready() || loading) return;
  loading = true;
  try {
    const r = await NET.call("art", { act: "quote" });
    failed = false;
    if (r && r.ok) { data = r.art || null; if (typeof r.chips === "number") setChips(r.chips); }
  } catch (e) { failed = true; }
  loading = false;
  redraw();
}
// 畫廊每次重畫都叫一次：清掉舊的區塊，背景問報價
let aucAt = 0;
export function onArt(f) { views.add(f); }
export function keepArt(f) { kept.add(f); return () => kept.delete(f); }
export function artMarketOpen(withAuc) {
  views.clear();
  quote();
  watchQuote();
  if (withAuc && Date.now() - aucAt > 600000) { aucAt = Date.now(); loadAuc(); } // 畫廊看板的「拍賣」那張卡：十分鐘最多問壹次
}
async function trade(op, id) {
  if (busy || !ready()) return;
  busy = true; redraw();
  try {
    await needSaved(NET); // 先把存檔送上去，伺服器才看得到最新的
    const r = await NET.call("art", { act: "trade", op, id });
    if (r && r.ok) {
      snd("coin");
      data = r.art || data; msg = { text: (r.lines && r.lines[0]) || "", tone: "good" };
      if (r.wallet && typeof r.wallet.chips === "number") setChips(r.wallet.chips);
      if (r.rev) { try { await reloadSave(r.rev); } catch (e) { /* 下次存的時候會再讀 */ } }
    } else { snd("error"); msg = { text: (r && r.reason) || CAS_ART.bad, tone: "bad" }; }
  } catch (e) { snd("error"); msg = { text: (e && e.message) || CAS_ART.bad, tone: "bad" }; }
  busy = false;
  if (msg && msg.tone === "bad") quote(); // 沒成（例如別人剛買走）：重新報價，牆上的鈕才不會還寫「買下」
  if (msg && UI.params && UI.params.tab !== "collect") note(msg.text, msg.tone === "good" ? "good" : ""); // 在特展的牆上買賣：結果用提示說（收藏那面牆會寫在標題下面）
  redraw();
}

// 吊牌（gallery_plate.css）：左邊寫價錢，右邊那塊寫按了會怎樣，整張都能按
export const hangTag = (cls, left, word, run, off, label) => btn([h("i", { class: "gp-str", "aria-hidden": "true" }), h("span", { class: "gp-m" }, left), h("em", { class: "gp-do" }, word)], run, "gp-b " + cls, { disabled: off ? true : null, "aria-label": label });
export const coin = n => [h("i", { "aria-hidden": "true" }), h("b", null, casNum(n))];
export const aucTag = (of, leave) => hangTag("gp-go", h("b", null, "拍賣品"), "去看拍賣", () => { if (leave) leave(); go("gallery", { tab: "auction" }, { action: false }); }, false, `拍賣品${of}，去看拍賣`);
const soldWord = CAS_ART.soldTo.split("{who}")[0]; // 「已賣給 」：伺服器給的是整句，名字拆出來自己壹行，長的才放得下
// 旅客買走的：寫明是旅客、今天買的加幾點，名字按了開旅客卡
const npcSold = n => btn([h("i", { class: "gp-str", "aria-hidden": "true" }), h("small", { class: "gp-sold" }, h("u", null, n.at ? `旅客 ${casArtClock(n.at)}` : "旅客買走"), h("b", null, h("span", { class: "gp-who" }, n.name), h("i", { "aria-hidden": "true" }, "›")))],
  () => openNpcCard(n.id, n.name), "gp-b gp-npc", { title: n.name, "aria-label": `已賣給旅客 ${n.name}，看他的狀況` });
// 旅客白天隨時會買走：畫廊開著、看得到的時候，每兩分鐘重新報價
let quoteTimer = 0;
const watchQuote = () => { if (!quoteTimer) quoteTimer = setInterval(() => { if (!document.querySelector(".gal")) { clearInterval(quoteTimer); quoteTimer = 0; } else if (!document.hidden) quote(); }, 120000); };
// 牆上的價錢牌：壹張吊牌就是價錢。還沒買＝買下，買了＝賣回；不能按的寫原因。title：讀螢幕要聽得出是哪壹幅；tier：銅牌上寫等級的那格（問到報價才知道）
export function artPriceTag(id, title, tier) {
  const box = mk("gw-price gp-tag"), of = title ? `《${title}》` : "";
  const draw = () => {
    const it = (data && data.items.find(x => x.id === id)) || (fake() ? fakeItem(id) : null), mineIt = data && data.mine && data.mine.find(x => x.id === id), locked = !!(mineIt && mineIt.lock);
    if ((!ready() && !fake()) || !it) { box.replaceChildren(); return; }
    const why = locked ? "拍賣中" : it.owned || it.canBuy ? "" : data && data.left <= 0 ? "今天買滿了" : data && data.chips < it.price ? "籌碼不夠" : "";
    const onSale = !!(auc && auc.open.some(l => l.work === id)); // 主人拿出來拍的也給「去看拍賣」
    if (tier) tier.textContent = it.tierName;
    const money = (cls, word, n, run, off) => hangTag(cls, coin(n), why || word, run, busy || off, `${word}${of}，${it.tierName}，${casNum(n)} 籌碼${why ? "，" + why : ""}`), who = it.sold && it.sold.startsWith(soldWord) ? it.sold.slice(soldWord.length) : "";
    if (it.sold && !onSale && it.soldNpc) { box.replaceChildren(npcSold(it.soldNpc)); return; }
    box.replaceChildren(it.sold && !onSale ? h("div", { class: "gp-b" }, h("i", { class: "gp-str", "aria-hidden": "true" }), h("small", { class: "gp-sold" }, who ? [h("u", null, soldWord.trim()), h("b", { title: who }, who)] : it.sold)) // 一幅一主（決定 0229）：別人的畫只寫是誰的
      : (it.auction || onSale) && !it.owned ? aucTag(of)
      : it.owned ? money("gp-sell", "賣回", it.sellPrice, () => trade("sell", id), locked) : money("", "買下", it.price, () => trade("buy", id), !it.canBuy));
  };
  views.add(draw); draw();
  return box;
}
// 看板上的兩張小卡：收藏幾幅、拍賣幾場（還沒問到就只寫名字）
export function artBrief() {
  const m = data && data.mine, o = auc && auc.open, next = o && o.length ? Math.min(...o.map(l => l.closeAt)) : 0;
  return { mine: m ? `${m.length}／${data.holdMax} 幅` : "我買的畫", mineSub: m && m.length ? `現價共 ${casNum(m.reduce((a, x) => a + (x.price || 0), 0))}` : "還沒買過", auc: o ? `${o.length} 幅在拍` : "稀有的畫", aucSub: next ? leftText(next) + "收標" : "三天壹場", mineNow: m && m.length ? "值 " + casNum(m.reduce((a, x) => a + (x.price || 0), 0)) : "", aucLeft: next ? leftText(next) : "三天壹場", known: !!data, soldIds: ((data && data.items) || []).filter(x => x.sold).map(x => x.id), mineIds: (m || []).map(x => x.id), aucIds: (o || []).map(l => l.work) };
}
// 「我的收藏」那面牆要的東西（gallery_ui.js 畫）
export const galleryBank = () => ADDONS.casinoBankBox ? ADDONS.casinoBankBox() : null; // 簡易銀行：出價前不用離開就能看錢、借、存、提
export function artShelf() {
  const list = (data && data.mine) || [], A = NUM.auction;
  const btns = x => mk("gw-bar-b", // 看畫不在這裡：再按壹次畫，或按畫角落的眼睛（12-25 翊文：按畫框本身就看畫）
    x.lock ? null : btn(CAS_AUC.list, () => { aucForm.listId = x.id; aucForm.reserve = ""; go("gallery", { tab: "auction" }, { action: false }); }, "small"),
    x.lock ? h("span", { class: "gw-lock" }, "拍賣中，不能賣回") : btn([CAS_ART.sell + " ", h("b", null, casNum(x.sellPrice))], () => trade("sell", x.id), "small", { disabled: busy ? true : null }));
  return { redraw, acts: btns, max: data ? data.holdMax : NUM.art.holdMax, wait: failed ? "現在連不上館方的帳，晚點再來。" : data ? "" : "翻帳本中……", say: msg ? msg.text : "", sum: casNum(list.reduce((a, x) => a + (x.price || 0), 0)),
    mine: list.map(x => Object.assign({}, x, { now: casNum(x.price), was: casNum(x.paid), be: x.breakEven == null ? "" : x.breakEven <= 0 ? CAS_ART.beDone : CAS_ART.be.replace("{n}", x.breakEven) })),
    rules: [CAS_ART.sub, CAS_ART.rule.replace("{shelfDays}", NUM.art.shelfDays).replace("{perDay}", data ? data.perDay : NUM.art.perDay).replace("{holdMax}", data ? data.holdMax : NUM.art.holdMax).replace("{sellPct}", data ? data.sellPct : NUM.art.sellPct), `看畫：壹幅壹天領壹次靈感，全部收藏壹天最多 ${NUM.art.viewInspDay} 點。可怕的畫每次都要擲理智。`, data && data.risk || CAS_ART.risk],
    aucRules: [CAS_AUC.sub, casAucCryRule(), CAS_AUC.rule.replace("{days}", A.closeDays).replace("{again}", A.reopenDays).replace("{hour}", A.closeHour).replace("{lo}", A.floorPct).replace("{hi}", A.ceilPct).replace("{fee}", A.feePct).replace("{age}", A.minAge), "卡片上的「原價」是這幅畫剛展出時的價錢。之後放久了會慢慢漲，景氣也有影響，所以底價跟原價不壹定壹樣。", "你也可以拍自己的畫：到「我的收藏」點壹幅，按「拿去拍」。"] };
}
// ---------- 拍賣（11-14，shared/casino/auction.js、functions/casino/art.js；決定 0230 起公開喊價：每幅稀有畫壹場、玩家也能拍自己的畫） ----------
// 資料：NET.call("art", { act: "auctions" }) → { ok, chips, auctions }。動作 bid { id, amt }、list { id: 畫的 id, reserve }、cancel { id: 拍賣的 id } → { ok, lines, chips, rev, view, live }
// auctions.open[]：{ id, kind, sellerName, work, title, tierName, reserve, ceil, closeAt, bidders, mine, mineSeller, canCancel }，公開喊價的場（pub）再多 { top, topName, topNpc, mineTop, next, full, late, lastAt, cries: [{ name, amt, at, npc, mine }] }（每個是什麼看 casAucView）；done[]：{ id, sellerName, title, tierName, price（流標是 null）, closedAt }
export const fakeHit = kind => { const x = FAKE_AUC.done.find(d => d.id === (kind === "sold" ? "d3" : "d1")); return { done: [{ ...x, work: "x1" }], notes: [aucFill(kind === "sold" ? CAS_AUC.soldLine : CAS_AUC.wonLine, { title: x.title, n: "61 萬", fee: "3 萬" })] }; }; // 只有看樣子用（#auchit）
let auc = null, aucMsg = null, aucBusy = false, aucLoading = false, aucFailed = false;
const aucForm = { bid: {}, listId: "", reserve: "" };
const FAKE_AUC = { // 公開喊價的四種：別人最高、我最高、沒人喊、到上限；最後壹場是改版前開拍的（暗中出價，照舊畫）
  open: [
    { id: "au1", kind: "house", sellerName: "館方", work: "x1", title: "歪頭的佩佩", tierName: "珍藏", reserve: 6000000, ceil: 0, closeAt: Date.now() + 7.4 * 60000, bidders: 0, mine: null, mineSeller: false, canCancel: false, pub: true, top: 6830000, topName: "名字很長很長的那位館友", topNpc: false, mineTop: false, next: 7172000, full: false, late: true, lastAt: Date.now() + 25 * 60000,
      cries: [["名字很長很長的那位館友", 6830000, 2], ["你", 6500000, 9, true], ["館外的收藏家 退休的郵差", 6300000, 40], ["小華", 6000000, 300]].map(([name, amt, m, mine]) => ({ name, amt, at: Date.now() - m * 60000, npc: /收藏家/.test(name), mine: !!mine })) },
    { id: "au2", kind: "house", sellerName: "館方", work: "x2", title: "雨夜的窗", tierName: "孤品", reserve: 15000000, ceil: 0, closeAt: Date.now() + 1.1 * 86400000, bidders: 0, mine: 15000000, mineSeller: false, canCancel: false, pub: true, top: 15000000, topName: "小明", topNpc: false, mineTop: true, next: 15750000, full: false, late: false, lastAt: Date.now() + 1.2 * 86400000, cries: [{ name: "小明", amt: 15000000, at: Date.now() - 3600000, npc: false, mine: true }] },
    { id: "au4", kind: "npc", sellerName: "館外的收藏家 退休的郵差", work: "d2", title: "窗邊的黃昏", tierName: "尋常", reserve: 900000, ceil: 0, closeAt: Date.now() + 2.2 * 86400000, bidders: 0, mine: null, mineSeller: false, canCancel: false, pub: true, top: null, topName: null, topNpc: false, mineTop: false, next: 900000, full: false, late: false, lastAt: Date.now() + 2.3 * 86400000, cries: [] },
    { id: "au5", kind: "player", sellerName: "Yuga", work: "x3", title: "走廊的燈", tierName: "少見", reserve: 2500000, ceil: 3750000, closeAt: Date.now() + 5.5 * 3600000, bidders: 0, mine: null, mineSeller: false, canCancel: false, pub: true, top: 3750000, topName: "館外的收藏家 旅客甲", topNpc: true, mineTop: false, next: 3750000, full: true, late: false, lastAt: Date.now() + 6 * 3600000, cries: [{ name: "館外的收藏家 旅客甲", amt: 3750000, at: Date.now() - 600000, npc: true, mine: false }] },
    { id: "au3", kind: "player", sellerName: "館友", work: "d1", title: "無名的肖像", tierName: "珍藏", reserve: 350000, ceil: 600000, closeAt: Date.now() + 2.8 * 86400000, bidders: 1, mine: 520000, mineSeller: false, canCancel: false },
  ],
  done: [{ id: "d1", kind: "house", sellerName: "館方", work: "y1", title: "紅色的晚餐", tierName: "珍藏", price: 610000, buyerName: "小華", closedAt: Date.now() - 86400000 }, { id: "d3", kind: "house", sellerName: "館方", work: "y3", title: "夜班的燈", tierName: "珍藏", price: 480000, buyerName: "館外藏家", npcBuyer: true, closedAt: Date.now() - 86400000 }, { id: "d2", kind: "player", sellerName: "館友", work: "y2", title: "靜物與佩佩", tierName: "孤品", price: null, closedAt: Date.now() - 2 * 86400000 }, { id: "d4", kind: "npc", sellerName: "館外的收藏家 小考", work: "y4", title: "空椅子", tierName: "少見", price: null, back: true, closedAt: Date.now() - 3 * 86400000 }],
  notes: [], hold: 520000, listLeft: 1, minAge: 3, feePct: 5, floorPct: 80, ceilPct: 150,
};
const fmtWhen = ms => { const t = new Date(ms + 8 * 3600000); return `${t.getUTCMonth() + 1}/${t.getUTCDate()} ${String(t.getUTCHours()).padStart(2, "0")}:${String(t.getUTCMinutes()).padStart(2, "0")}`; };
const leftText = ms => { const l = ms - Date.now(); if (l <= 0) return "收標中"; const d = Math.floor(l / 86400000), hh = Math.floor((l % 86400000) / 3600000); return d ? `還有 ${d} 天 ${hh} 小時` : hh ? `還有 ${hh} 小時` : `還有 ${Math.max(1, Math.ceil(l / 60000))} 分鐘`; };
const aucFill = (str, o) => str.replace(/\{(\w+)\}/g, (m, k) => (o[k] != null ? o[k] : m));
async function loadAuc() {
  if (fake()) { auc = FAKE_AUC; aucForm.out = { au1: true }; redraw(); return; } // 示範：第壹場剛被超過
  if (!ready() || aucLoading) return;
  aucLoading = true;
  try {
    if (!auc && NET.unsaved) { aucFailed = "saving"; redraw(); } // 還在送存檔：先講在存，不要只寫翻目錄
    await needSaved(NET, 3000); // 看清單的時候伺服器會順便收標、改存檔，所以也要先存好
    if (aucFailed === "saving") { aucFailed = false; redraw(); }
    const r = await NET.call("art", { act: "auctions" });
    aucFailed = false;
    if (r && r.ok) {
      auc = r.auctions || null; if (typeof r.chips === "number") setChips(r.chips);
      if (auc && auc.notes && auc.notes.length && aucDealDone(auc.notes)) hitShow(auc, ART_HOOKS.art, () => { sndFile("applause", APPLAUSE.vol); celebrate("gold"); }); // 拍賣成交（賣出、拍到）
      const outs = aucForm.out || (aucForm.out = {}), up = auc ? takeOutbid(auc.notes, auc.open, outs) : []; if (aucForm.msg && outs[aucForm.msg.id] && aucForm.msg.of === aucMsg) aucMsg = null;
      if (up.length) aucMsg = { text: up.join("　"), tone: aucDealDone(up) ? "good" : "bad" }; // 收標的結果：伺服器叫過就清掉，這裡要留著給玩家看
    }
  } catch (e) {
    const late = e && e.message === SAVE_LATE;
    aucFailed = late ? SAVE_LATE : true;
    if (late) setTimeout(() => { if (aucShown()) loadAuc(); }, 5000); // 還沒存好：過幾秒自己再讀
  }
  aucLoading = false;
  if (!fake()) dueTimer();
  redraw();
  if (liveMiss) { liveMiss = false; if (aucShown()) loadAuc(); } // 讀到一半又有人喊：再讀一次，不然會停在舊的價
}
// 拍賣頁開著才聽 auctionLive（伺服器在有人喊、上架、收標時寫壹個時間）：有變就重讀壹次，不用一直問伺服器。離開拍賣頁就不聽了
let liveOff = null, liveAt = 0, liveTimer = null, liveMiss = false;
const aucShown = () => !!document.querySelector(".gal-auction");
function liveStop() { if (liveOff) { const f = liveOff; liveOff = null; f(); } clearTimeout(liveTimer); liveTimer = null; }
function liveStart() {
  if (liveOff || !ready()) return;
  let first = true;
  liveOff = NET.watch("auctionLive", v => {
    const at = (v && v.at) || 0, seen = first || at <= liveAt; first = false; liveAt = Math.max(liveAt, at); // 第壹次是現在的值：剛剛才讀過，不用再讀
    if (!aucShown()) { liveStop(); return; }
    if (seen) return;
    if (aucLoading) liveMiss = true; else loadAuc();
  });
}
// 最近的壹場收標時間到了：重讀壹次（伺服器這時候才收標），開著頁面的人馬上看到結果
function dueTimer() {
  clearTimeout(liveTimer); liveTimer = null;
  const next = auc && auc.open && auc.open.length ? Math.min(...auc.open.map(l => l.closeAt)) - Date.now() : 0;
  if (next > 0 && next < 3600000) liveTimer = setTimeout(() => { if (aucShown()) loadAuc(); }, next + 1500);
}
// 拍賣頁每次重畫都叫一次：清掉舊的區塊，背景問收藏的報價（拿去拍要用）和拍賣目錄
export function auctionOpen() {
  views.clear(); aucAt = Date.now();
  quote(); loadAuc(); liveStart();
}
async function aucDo(act, body) {
  if (fake()) { note("示範資料：登入之後才能真的出價。"); return; }
  if (aucBusy || !ready()) return;
  aucBusy = true; redraw();
  try {
    await needSaved(NET); // 先把存檔送上去，伺服器才看得到最新的
    const r = await NET.call("art", Object.assign({ act }, body));
    if (r && r.ok) {
      snd(r.countered ? "bell" : "coin"); // 旅客當場喊得更高：不是好消息，不放金幣聲
      if (r.view) auc = r.view;
      if (r.live) liveAt = Math.max(liveAt, r.live); // 自己這壹下的通知不用再重讀
      dueTimer();
      if (act === "bid") delete aucForm.bid[body.id];
      if (act === "list") { aucForm.listId = ""; aucForm.reserve = ""; } // 上架好了：選的畫和底價清掉，不留給下壹幅
      aucMsg = { text: (r.lines && r.lines.join("　")) || "", tone: r.countered ? "bad" : "good" };
      if (typeof r.chips === "number") setChips(r.chips);
      if (r.rev && (act === "list" || act === "cancel")) { try { await reloadSave(r.rev); } catch (e) { /* 下次存的時候會再讀 */ } }
      if (act !== "bid") quote(); // 拿去拍、取消會改收藏
    } else { snd("error"); aucMsg = { text: (r && r.reason) || CAS_AUC.bad, tone: "bad" }; if (act === "bid") loadAuc(); } // 喊不成多半是別人先喊了：重讀現在最高
  } catch (e) { snd("error"); aucMsg = { text: (e && e.message) || CAS_AUC.bad, tone: "bad" }; }
  aucBusy = false;
  redraw();
}
export function auctionPane() {
  const box = mk("gal-auction"); let order = [];
  const draw = () => {
    if (!ready() && !fake()) { box.replaceChildren(mk("gal-empty", h("p", null, "登入之後才看得到拍賣。"))); return; }
    if (!auc) { box.replaceChildren(mk("gal-empty", h("p", null, aucFailed === "saving" ? "正在存……" : aucFailed === SAVE_LATE ? "剛剛玩的還沒存好，過壹下自己再讀。" : aucFailed ? "現在連不上拍賣行，晚點再來。" : "翻拍賣目錄中……"))); return; }
    const typing = document.activeElement && box.contains(document.activeElement) ? document.activeElement.dataset.lot : null; // 別人壹喊就重畫：正在打的那格要留著焦點
    const A = auc, phone = window.innerWidth < 761 || window.innerHeight < 501; // 手機：拍我的畫、收標結果收起來，點開才看（測試 11-14：表單在很下面要捲很遠）
    // 開著的時候順序不動（收標會往後延，照時間排手指下面會變成另外壹幅）；新的放最後
    order = [...order.filter(id => A.open.some(l => l.id === id)), ...A.open.map(l => l.id).filter(id => !order.includes(id))]; const open = order.map(id => A.open.find(l => l.id === id));
    const onCard = aucMsg && aucMsg.text && aucForm.msg && aucForm.msg.of === aucMsg && open.some(l => l.pub && l.id === aucForm.msg.id); // 喊價的結果寫在那張卡上：手機捲在下面也看得到
    const lot = l => {
      const own = !!l.mineSeller, art = ART_HOOKS.art ? ART_HOOKS.art(l.work) : null;
      if (l.pub) return pubLot(l, { art, busy: aucBusy, form: aucForm, msg: onCard && aucForm.msg.id === l.id ? aucMsg : null, bid: (id, amt) => aucDo("bid", { id, amt, pub: true }).then(() => { aucForm.msg = { id, of: aucMsg }; draw(); }), cancel: id => aucDo("cancel", { id }) });
      const inp = h("input", { type: "number", inputmode: "numeric", class: "gal-in", min: String(l.reserve), step: String(NUM.auction.unit || 1000), value: aucForm.bid[l.id] != null ? String(aucForm.bid[l.id]) : l.mine != null ? String(l.mine) : String(l.reserve), "aria-label": `出價（底價 ${casNum(l.reserve)}）`, onInput: e => { aucForm.bid[l.id] = e.target.value === "" ? null : Number(e.target.value); } });
      return h("article", { class: "gal-lot" + (l.mine != null ? " has-bid" : "") + (own ? " mine-seller" : "") },
        h("div", { class: "gal-easel", "aria-hidden": "true" }, h("div", { class: "gal-easel-art", html: art || "" })),
        h("div", { class: "gal-lot-info" },
          h("p", { class: "gal-lot-t" }, h("b", null, l.title), h("i", { class: "gal-tier" }, l.tierName), h("i", { class: "gal-self" }, own ? "你的畫" : l.sellerName)),
          h("p", { class: "gal-lot-m" }, `底價 ${casNum(l.reserve)}${l.ceil > 0 ? `・最高 ${casNum(l.ceil)}` : ""}・${CAS_AUC.ends} ${fmtWhen(l.closeAt)}（${leftText(l.closeAt)}）`),
          h("p", { class: "gal-lot-m" }, l.bidders ? aucFill(CAS_AUC.bidders, { n: l.bidders }) : CAS_AUC.none),
          own ? h("div", { class: "gal-bid" }, l.canCancel ? btn(CAS_AUC.cancel, () => aucDo("cancel", { id: l.id }), "small gal-btn", { disabled: aucBusy ? true : null }) : h("small", { class: "gal-lot-m" }, l.bidders ? CAS_AUC.hasBids : "收標前沒有人出價才能取消。"))
            : h("div", { class: "gal-bid" }, inp, btn(l.mine != null ? CAS_AUC.raise : CAS_AUC.bid, () => aucDo("bid", { id: l.id, amt: Number(inp.value) }), "small primary gal-btn", { disabled: aucBusy ? true : null }),
              l.mine != null ? h("small", { class: "gal-sealed" }, `${CAS_AUC.mine} ${casNum(l.mine)}（只有你看得到）`) : null)));
    };
    const mine = ((data && data.mine) || []).filter(x => !x.lock);
    const listId = aucForm.listId && mine.some(x => x.id === aucForm.listId) ? aucForm.listId : "";
    const pick = mine.find(x => x.id === listId);
    // 範圍要跟伺服器一樣（shared/casino/auction.js 的 casAucRange）：下限進位、上限不超過現價加溢價上限、都照 unit 進位（11-14 測試：畫面寫 200.24 萬，伺服器要 200.3 萬）
    const unit = NUM.auction.unit || 1000, prem = A.premiumDay || NUM.auction.premiumDay;
    const cur = pick ? (pick.base != null ? pick.base : pick.price) : 0; // 伺服器還沒給 base 的舊回應照畫價
    const lo = pick ? Math.ceil(cur * (A.floorPct || 80) / 100 / unit) * unit : 0, hi = pick ? Math.floor(Math.min(cur * (A.ceilPct || 150) / 100, cur + prem) / unit) * unit : 0;
    const resv = h("input", { type: "number", inputmode: "numeric", class: "gal-in", min: String(lo), step: String(NUM.auction.unit || 1000), placeholder: "底價", value: aucForm.reserve === "" ? "" : String(aucForm.reserve), "aria-label": "底價", onInput: e => { aucForm.reserve = e.target.value === "" ? "" : Number(e.target.value); setRange(); } });
    const range = h("p", { class: "gal-range" });
    const warn = h("p", { class: "gal-warn", role: "status" });
    let lowBtn = null, backBtn = null, backPx = 0;
    // 鈕下面那行：成交了會不會比賣回少；哪顆鈕正選著
    const setWarn = () => {
      const r = Number(aucForm.reserve), d = pick && r > 0 ? pick.sellPrice - (r - Math.floor(r * (A.feePct || NUM.auction.feePct) / 100)) : 0;
      warn.textContent = !pick || !(r > 0) ? "" : d > 0 ? aucFill(CAS_AUC.listLess, { d: casNum(d) }) : r > lo ? CAS_AUC.listSafe : "";
      if (lowBtn) { lowBtn.setAttribute("aria-pressed", String(r === lo)); backBtn.setAttribute("aria-pressed", String(r === backPx)); }
    };
    const setRange = () => { setWarn(); range.textContent = !pick ? "先選壹幅收藏的畫。" : (aucForm.reserve > 0 ? aucFill(CAS_AUC.listNet, { net: casNum(aucForm.reserve - Math.floor(aucForm.reserve * (A.feePct || NUM.auction.feePct) / 100)), back: casNum(pick.sellPrice) }) : "") + aucFill(CAS_AUC.listRange, { cur: casNum(cur), a: casNum(lo), b: casNum(hi) }); }; // 底價低的話，賣掉可能比直接賣回拿得少：兩個數字放在壹起（12-24 好不好玩審查）
    // 兩顆一按就換底價的鈕（預設還是下限）
    const setRes = v => { aucForm.reserve = v; rerenderAuc(); };
    if (pick) { backPx = casAucBackReserve(pick.sellPrice, lo, hi, A.feePct || NUM.auction.feePct); lowBtn = btn(aucFill(CAS_AUC.resLow, { c: (A.floorPct || 80) / 10 }), () => setRes(lo), "small gal-btn"); backBtn = btn(CAS_AUC.resBack, () => setRes(backPx), "small gal-btn"); }
    const quick = pick ? h("div", { class: "gal-quick" }, lowBtn, backBtn) : null;
    const sel = h("select", { class: "gal-in", "aria-label": "選壹幅自己的畫", onChange: e => { aucForm.listId = e.target.value; aucForm.reserve = ""; rerenderAuc(); } },
      h("option", { value: "" }, mine.length ? "選壹幅自己的畫……" : "沒有可以拍的畫"), mine.map(m => h("option", Object.assign({ value: m.id }, m.id === listId ? { selected: "" } : {}), `${m.title}（${m.tierName}）`)));
    if (pick && aucForm.reserve === "") { aucForm.reserve = lo; resv.value = String(lo); } // 預設訂現價的下限（8 成，決定 0245），自己可以改
    const canList = !!pick && A.listLeft > 0 && aucForm.reserve !== "" && aucForm.reserve >= lo && aucForm.reserve <= hi && !aucBusy;
    setRange();
    box.replaceChildren(
      aucMsg && aucMsg.text && !onCard ? h("p", { class: "gal-msg " + aucMsg.tone, role: "status" }, aucMsg.text) : null,
      h("div", { class: "gal-lots" }, open.length ? open.map(lot) : h("p", { class: "gal-empty" }, aucFill(CAS_AUC.rule, { days: NUM.auction.closeDays, again: NUM.auction.reopenDays, hour: NUM.auction.closeHour, lo: A.floorPct || 80, hi: A.ceilPct || 150, fee: A.feePct || NUM.auction.feePct, age: A.minAge || NUM.auction.minAge }))),
      h("details", { class: "gal-sell", open: !phone || aucForm.listId ? "" : null },
        h("summary", { class: "gal-h gal-sum" }, "拍我的畫", h("span", { class: "gal-open" }, "點開 ▾"), h("span", { class: "gal-close" }, "收起來 ▴")),
        h("p", { class: "gal-hold" }, `還能同時拍 ${A.listLeft} 幅${A.hold ? `・出價鎖住 ${casNum(A.hold)} 籌碼` : ""}`),
        h("div", { class: "gal-sell-row" }, sel, resv, quick, warn, pick && casAucListHint(pick.tierName, lo) ? h("p", { class: "gal-range" }, casAucListHint(pick.tierName, lo)) : null, range, btn(`${CAS_AUC.list}（${NUM.auction.closeDays} 天）`, () => aucDo("list", { id: listId, reserve: Number(aucForm.reserve) }), "small gal-btn primary", { disabled: canList ? null : true }))),
      h("details", { class: "gal-last", open: phone ? null : "" }, h("summary", { class: "gal-h gal-sum" }, "收標結果", h("span", { class: "gal-open" }, "點開 ▾"), h("span", { class: "gal-close" }, "收起來 ▴")),
        A.done && A.done.length ? h("ul", null, A.done.map(x => h("li", null, h("b", null, x.title), h("i", { class: "gal-tier" }, x.tierName), x.price != null ? h("span", { class: "gal-won" }, x.buyerName ? `得標：${x.buyerName}　${casNum(x.price)}` : casNum(x.price), x.npcBuyer ? h("i", { class: "gal-npc" }, "館外收藏") : null) : h("span", { class: "gal-flow" }, x.back ? "流標，捐回館裡" : "流標"), h("small", null, fmtWhen(x.closedAt).split(" ")[0])))) : h("p", { class: "gal-range" }, "還沒有收標的拍賣。")));
    if (typing) { const e = [...box.querySelectorAll("[data-lot]")].find(x => x.dataset.lot === typing); if (e) { e.focus({ preventScroll: true }); const v = e.value; e.value = ""; e.value = v; } } // 重設壹次值，游標才會回到最後
  };
  const rerenderAuc = () => draw();
  views.add(draw); draw(); tickLots(box, loadAuc);
  return box;
}
