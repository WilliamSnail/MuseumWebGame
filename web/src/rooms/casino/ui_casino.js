// ================================================================
//  Hamachi 賭場的畫面（決定 0040；規則在 shared/casino*.js，伺服器在 functions/casino/core.js）
//  這個檔只畫「伺服器給我的樣子」，什麼都不算：發牌、點數、派彩、錢包都在伺服器。畫面只拿得到看得到的牌，莊家的底牌結算才給。
//  入口：右上角「選單」的「Hamachi 賭場」（ui_core.js 的 buildNav → PANELS.casino）。
//  蓋在畫面上的木框＋綠絨布（ui_board.js 的 overlay）。頁籤：牌桌（旁邊有實況）、餐車、大禮包（大禮包、拚經濟、本週收藏）、我的（成就、換小獎、財產），11-21 從 9 個收成 4 個；舊的 tab 參數照 TAB_MAP 導過去。
//  「本週收藏」（決定 0042）：這週的收藏品和進度、集滿領週章、讀集滿的故事；畫在 ui_casino_week.js，進度和領獎都是伺服器的。
//  荷官是 Yuga Bot，台詞是舊 Discord 21 點的（shared/casino/text.js）。理智低的時候伺服器給的牌會是假的，結算才翻回真的。
//  籌碼跟靈感分開，沒有真錢。介面文字照第 1 代用「壹」。名字、說明都是草稿，Yuga 可以改。
//  第二階段的館友同桌在 ui_casino_table.js（登記 ADDONS.casinoTable）。
// ================================================================
import { mountMood } from "../../fx/ui_mood.js";
import { NUM } from "../../../../shared/core/config.js";
import { CAS_ACH, CAS_BANK, CAS_BOND, CAS_ECON, CAS_FIND_TEXT, CAS_HALL_NOTES, CAS_LIVE, CAS_MENU, CAS_PACKS, CAS_TEXT, CAS_TIPS } from "../../../../shared/casino/text.js";
import { casCardName, casFill, casHand, casNum } from "../../../../shared/casino/core.js";
import { casAchProgress, casCleanSouvenirs, casCleanTitle, casFoodWords } from "../../../../shared/casino/wallet.js";
import { casPoorReason } from "../../../../shared/bank/loan.js";
import { yugaLine, yugaMarkSaid } from "../../../../shared/story/core.js";
import { exchangeUse } from "../../../../shared/core/shop.js";
import { isFree, todayStr } from "../../../../shared/core/logic.js";
import { NET } from "../../core/net_firebase.js";
import { bankSfx, isKeyBeep, keyBeep } from "../../fx/bank_sfx.js";
import { ADDONS, P, PANELS, markText, miniLayer, netRoom, persist, setAmbOver, setChips } from "../../core/ui_core.js"; import { UI, btn, h, holdFor, icon, motionOff, note, snd, sndFile, wait } from "../../core/ui_dom.js";
import { ambHeat } from "../../fx/ui_mood.js";
import { casOutSfx, casSfx } from "../../fx/casino_sfx.js";
import { APPLAUSE } from "../../../../shared/social/applause.js";
import { overlay } from "../../panels/ui_board.js";
import { tipOn } from "../../core/ui_tip.js";
import { BJ_PACE, bjPause, cardsFly, flyCards, gameIntro, gameNav, howTo, openSayLog, showInBody } from "./ui_casino_felt.js";
import { noticeCard } from "../../panels/ui_party.js";
import { CAS_WK, setWkView, weekCollection } from "./ui_casino_week.js";
import { loadReport, reportEl } from "./ui_casino_report.js";
import { keep, keepKids, swapKids } from "./casino_keep.js";
import { eventTagNode, liveEvent } from "../../panels/ui_events.js";
import { actDone, casinoDefOf, curWeek, giverTaskLine, weekCasino } from "../../panels/ui_story.js";
import { giverTap } from "../../panels/ui_tasks.js";
import { slotMachine } from "./ui_casino_slot.js";
import { actKeys, betOf, betRail, betSpot, blackjackTable, chipsSettle, scoreTag } from "./ui_casino_blackjack.js";
import { LIVE, liveClock, liveNow, liveThanks, onLive } from "./ui_casino_live.js";
import { markWait, waitIn } from "./casino_mark.js";

const fill = casFill;
const pick = a => a[Math.floor(Math.random() * a.length)]; // 荷官亂說話用，不影響結果（結果在伺服器）
const TABS = [["table", "牌桌", "cards"], ["econ", "拚經濟", "hammer"], ["diner", "餐車", "food"], ["gift", "大禮包", "gift"], ["mine", "我的", "medal"]]; // 頁籤的圖示（翊文 11-09）；9 個收成 4 個（翊文 11-21）
// 舊的 tab 參數（通知、大廳「今天」、劇情面板、館友證都還在用）→ [新頁籤, 捲到哪壹塊]
const TAB_MAP = { week: ["gift", "week"], packs: ["gift", "packs"], live: ["table", "live"], swap: ["mine", "swap"], ach: ["mine", "ach"], props: ["mine", "props"] };
export const casTabOf = t => (TABS.some(x => x[0] === t) ? [t, null] : TAB_MAP[t] || null);

// ---------- 一張牌 ----------
export function cardEl(c, o = {}) {
  if (c < 0) return h("span", { class: "cas-card back", "aria-label": "蓋著的牌" }, h("i", { "aria-hidden": "true" }));
  const suit = Math.floor(c / 13), red = suit === 1 || suit === 2;
  const name = casCardName(c);
  return h("span", { class: "cas-card" + (red ? " red" : "") + (o.cls ? " " + o.cls : ""), "aria-label": name, role: "img" }, h("b", null, name.slice(0, -1)), h("i", { "aria-hidden": "true" }, name.slice(-1)));
}
export function handEl(cards, o = {}) {
  return h("div", { class: "cas-hand" + (o.warped ? " shaky" : ""), "aria-label": o.label || "牌" }, cards.map((c, i) => cardEl(c, { cls: o.fresh === i ? "fresh" : "" })));
}

// 荷官的任務（giverTaskLine('yuga')）：今天有交代，進牌桌／各遊戲說那句；做完說回話；也進說過的話。同壹句只記壹次
export function casinoGiver() {
  const gl = S ? giverTaskLine("yuga", "casino") : null; // 賭場：先挑做賭場的那個任務（打壹手），沒有才看別的
  if (gl && S.giverSaid !== gl.text) { S.giverSaid = gl.text; say([gl.text]); }
  return gl;
}
// ---------- 遊戲清單（牌桌頁籤：左邊直排，手機上面壹排）----------
// 其他遊戲（轉盤、差壹畫、德州）各自壹支檔，用 ADDONS.casinoGame({ id, name, ic, pane() }) 登記；只有壹個遊戲時不畫切換欄
const GAMES = [{ id: "bj", name: "21 點", ic: "cards", pane: () => bjPane() }];
ADDONS.casinoGame = def => { if (def && def.id && !GAMES.some(g => g.id === def.id)) GAMES.push(def); };
function gamesFrame() {
  const g = GAMES.find(x => x.id === S.game) || GAMES[0], nav = gameNav(GAMES, g.id, id => { S.game = id; gameIntro(id); draw(); }, () => S && S.busy);
  const pane = g.pane();
  return nav ? [h("div", { class: "bj" + (nav ? " has-nav" : "") }, nav, h("div", { class: "bj-main" }, pane))] : pane;
}

// ---------- 狀態 ----------
let S = null; // { m, tab, w, round, house, say, busy, shown（莊家翻開幾張，null＝全部）, shownTotal, last, legacyAsked, packs, dinerLines, ... }

async function call(act, data) {
  const r = await NET.call("casino", Object.assign({ act }, data || {}));
  if (r && r.ok !== false) { if (act === "deal") actDone("casino"); else if (act === "buy") actDone("food"); } // 每日任務：打壹手、吃壹樣東西（決定 0146）
  if (r && r.wallet && typeof r.wallet.chips === "number") { if (S && S.hold) S.hold.next = r.wallet.chips; else setChips(r.wallet.chips); } // 狀態列跟著變（演出中先留著，演完才換：S.hold）
  return r;
}
function sync(r) {
  if (!S || !r) return;
  if (r.wallet) { S.w = r.wallet; if (ADDONS.workPeek) ADDONS.workPeek(r.wallet); } // 欠款要送人下去、還清了回來（決定 0064，ui_work.js）
  if ("round" in r) S.round = r.round && r.round.state === "done" && r.round.id === S.oldHand ? null : r.round; // 伺服器每次都會帶著最後那壹手；進門前就打完的不擺上桌
  if (r.house) S.house = r.house;
  if (r.econ && Number.isFinite(r.econ.left)) S.ec = { left: r.econ.left, perDay: r.econ.perDay }; // 拚經濟今天還剩幾次（伺服器算的）
  if (r.econCard && !r.econRes) S.ecc = r.econCard; // 拚經濟小遊戲的檢視（決定 0200）；動作的結果（開拚、追加、收手）都由 ui_casino_econ.js 演完才換
  if (r.wk) { setWkView(r.wk); S.wk = r.wk; } // 每週收藏的進度（伺服器算的）
  if (Array.isArray(r.wkNew) && r.wkNew.length) S.wkNew = (S.wkNew || []).concat(r.wkNew); // 新的收藏品：等牌翻完再告訴他（celebrate）
  if (r.wkDone) S.wkDone = true;
  if (r.reopen) say([r.reopen]);
  if (r.bank) S.bank = r.bank; // Yuga Bot 銀行的活存、定存（伺服器算的，shared/bank/core.js）
  if (r.bond) S.bond = r.bond; // 館債（shared/bank/bond.js）
  if (Array.isArray(r.bankNotes) && r.bankNotes.length) say(r.bankNotes); // 利息入帳、定存到期
}
function say(lines) {
  if (!S) return;
  const log = S.sayLog || (S.sayLog = []);
  for (const l of lines) if (l) { S.say.push(String(l)); if (!log.length || log[log.length - 1].text !== String(l)) log.push({ at: Date.now(), who: CAS_TEXT.dealer, text: String(l) }); } // 說過的話：時間＋誰（單人只有荷官）
  S.say = S.say.slice(-20); S.sayLog = log.slice(-20);
}
// 一個動作：送給伺服器、等結果。荷官的挑剔（ok: false，gag）也是荷官在說話，不是錯誤
async function act(name, data, then) {
  const s = S;
  if (!s || s.busy) return null;
  s.busy = true; draw();
  let r = null;
  try {
    r = await call(name, data);
    if (S !== s) return r;
    if (!r.ok) {
      snd("error");
      // 錢不夠（買不起、下注不夠）而且借得到：多說壹句可以借
      const why = (r.reason || "沒辦法。") + (casPoorReason(r.reason) && s.w && s.w.canRelief && !(s.round && s.round.state === "playing") ? "。" + CAS_TEXT.reliefPoor : "");
      if (name === "deal" && r.gag) say([why]); else note(why, "bad");
      s.busy = false; draw();
      return r;
    }
    sync(r);
    if (then) await then(r);
  } catch (e) {
    snd("error"); note((e && e.message) || "沒辦法。", "bad");
  }
  if (S === s) { s.busy = false; draw(); }
  return r;
}

// ---------- 開、關 ----------
export async function openCasino(o) {
  if (!P) return;
  if (!UI.net || !NET.loggedIn) { note("Hamachi 賭場在伺服器上：要登入才進得去。", "bad"); return; }
  // 劇情面板的「去賭場」直接開到「本週收藏」
  const want = o && typeof o.tab === "string" ? casTabOf(o.tab) : null;
  if (S && S.m && S.m.layer.isConnected) { if (want) goTab(want[0], want[1]); return; }
  // 店名分兩段：手機的招牌只放得下「賭場」（casino.css 的 .cas-hama）
  const m = overlay("nb-casino", CAS_TEXT.title.split(/(?<= )/).map((t, i, a) => (i < a.length - 1 ? h("span", { class: "cas-hama" }, t) : t)), CAS_TEXT.title, "dice", () => { S = null; flyCards(null); NET.where(netRoom(UI.screen)); setAmbOver(null); });
  mountMood(m.layer.querySelector(".nb-frame"), "casino", { fx: ["chips", "neon", "dealer"] }); // 房間效果：吊燈（熱鬧的表現見 ui_mood.js 的 casinoFx）
  NET.where("casino"); // 大廳導覽圖、館友名單看得到有誰在賭場
  setAmbOver("casino", ambHeat); // 底下房間的環境樂換成賭場那首（關掉換回去）
  S = { m, game: "bj", tab: want ? want[0] : "table", anchor: want ? want[1] : null, liveOpen: want && want[1] === "live" ? true : null, w: null, round: null, house: null, say: [], busy: true, shown: null, last: null, packs: null, dinerLines: [], lastBet: "10000" };
  const s = S;
  draw();
  snd("flip");
  try {
    await NET.flush().catch(() => {});
    const r = await call("open");
    if (S !== s) return;
    s.oldHand = r.round && r.round.state === "done" ? r.round.id : null; // 進門是新的開始：上次的輸贏不留著（12-23 翊文）。還沒打完的照舊接著打
    sync(r);
    say([pick(CAS_TEXT.hello), Math.random() < 0.5 ? pick(CAS_ECON.chat) : pick(CAS_TEXT.idle)]); // 荷官的身世壹點壹點露出來（拚經濟）
    // Yuga Bot 交代的任務（今天的每日任務有 giver）：沒做完，荷官說那句話；做完了說 done，只說壹次（記在存檔 P.story.said）
    const yl = yugaLine(P, curWeek());
    if (yl) { say([yl.text]); if (yl.kind === "done") { yugaMarkSaid(P, yl.id, todayStr()); persist(); } }
    if (r.round && r.round.state === "playing") say(["上次那壹手還沒打完，繼續吧。"]); // 桌上只看得到最後說的那句：這句最要緊，放最後（12-24）
    s.busy = false; draw();
    if (s.tab === "table") liveLoad();
    if (s.tab === "econ") reportLoad();
    if (r.legacy) legacyCard(r.legacy);
    tabsIntro(); gameIntro("bj");
    if (Array.isArray(r.loanNotes) && r.loanNotes.length) { say(r.loanNotes); snd("error"); draw(); } // 到期沒還，Yuga 收走了（決定 0064）
  } catch (e) {
    if (S !== s) return;
    m.surface.replaceChildren(h("p", { class: "nb-empty" }, (e && e.message) || "連不上賭場。"));
    s.busy = false;
  }
}

// 第壹次進新版賭場（頁籤 9 → 4）：說壹聲東西搬去哪了。只說壹次（記在這個瀏覽器）
function tabsIntro() {
  try { if (localStorage.getItem("pm-cas-tabs4")) return; localStorage.setItem("pm-cas-tabs4", "1"); } catch (e) { return; }
  noticeCard({ who: "賭場換了擺法：", text: "頁籤收成 5 個。", sub: "「實況」在牌桌旁邊；大禮包、本週收藏都在「大禮包」；成就、換小獎、財產都在「我的」。", ms: 30000 });
}

// ---------- 畫面 ----------
function chipsPill() {
  return h("span", { class: "cas-chips", title: CAS_TEXT.chipsNote }, icon("dice"), " 籌碼 ", h("b", null, casNum(S.hold ? S.hold.chips : S.w ? S.w.chips : 0)));
}
// 牌桌頁重畫：外框和「選遊戲」留著，只換牌桌那塊
function tableIn(old, body) {
  const a = old.querySelector(":scope > .bj.has-nav"), neu = [].concat(body), b = neu[0]; if (!a || !b || !b.classList.contains("has-nav")) { old.replaceChildren(...neu.flat().filter(Boolean)); return old; }
  const main = a.lastElementChild, how = main.querySelector(":scope > .bj-how"); swapKids(a, [keep(a.firstElementChild, b.firstElementChild), main]);
  swapKids(main, [...b.lastElementChild.children].map(n => (n.classList.contains("bj-how") ? keep(how, n) : n)));
  const now = [...old.children]; swapKids(old, [a, ...neu.slice(1).filter(Boolean).map((n, i) => keep(now[i + 1], n, [S.w, S.busy]))]); return old;
}
function draw() {
  if (!S || !S.m.layer.isConnected) return;
  const m = S.m; S.wide = wideSide();
  const pill = S.w ? chipsPill() : null, ppl = ADDONS.roomPeople ? ADDONS.roomPeople("casino") : null, topR = m.frame.querySelector(".nb-top-r"), T0 = S.topEls || []; // 這裡現在 N 人（11-16 翊文：賭場也要）
  S.topEls = [keep(T0[0], pill), keep(T0[1], ppl)];
  if (T0.length && topR && S.topEls.every((e, i) => !e === !T0[i])) S.topEls.forEach((e, i) => { if (e !== T0[i]) T0[i].replaceWith(e); }); else m.setTop(S.topEls);
  if (!S.w) { waitIn(m.surface, "正在入座……"); return; }
  const old = m.surface.querySelector(".cas-body"), keepY = old && old.dataset.tab === S.tab ? old.scrollTop : 0;
  const bk0 = m.surface.querySelector(".cas-bank:not(.slim)"), bkY = bk0 ? bk0.scrollTop : 0; // 手機的銀行自己捲：按了金額重畫後留在原地（12-23）。要在換桌子之前讀：換完才讀，瀏覽器會為了它多排壹次版面，手機上每次重畫多等壹下（12-24）
  const tabs = h("div", { class: "nb-tabs", role: "tablist", "aria-label": CAS_TEXT.title }, TABS.map(([id, name, ic]) => {
    const b = h("button", { type: "button", role: "tab", "aria-selected": String(id === S.tab), class: "nb-tab" + (id === S.tab ? " on" : "") }, icon(ic), " ", name, id === "econ" && S.ec && S.ec.left > 0 ? h("b", { class: "ec-badge", "aria-label": `，今天還能拚 ${S.ec.left} 次` }, String(S.ec.left)) : null);
    tipOn(b, CAS_TIPS[id]); b.addEventListener("click", () => { if (S && !S.busy) goTab(id); }); // 發牌時先不換頁（不變暗，不然每張牌閃一下）。先接說明牌、再接點擊（長按顯示說明那壹下不算點擊）
    return b;
  }));
  const body = S.tab === "table" ? (wideSide() ? gamesFrame() : [...gamesFrame(), liveFold()]) : S.tab === "diner" ? dinerPane() : S.tab === "econ" ? econPane() : S.tab === "gift" ? giftPane() : minePane();
  const sameTab = old && old.dataset.tab === S.tab && S.drawn === S.game + S.wide; S.drawn = S.game + S.wide;
  const box = sameTab && S.tab === "table" ? tableIn(old, body) : h("div", { class: "cas-body", dataset: { tab: S.tab } }, body);
  // 銀行放在右邊壹欄（翊文 11-11：「可以讓銀行一直顯示在右邊嗎，這樣才不會檔到其他賭場介面」）；窄的畫面照舊放在上面（css 的 order）
  const side = sideCol(), was = old && m.surface.querySelector(".cas-side"), money = [S.w, S.bank, S.bond], tabs1 = keep(m.surface.querySelector(".nb-tabs"), tabs);
  if (was) { if (box !== old) old.replaceWith(box); keepKids(was, side, money); swapKids(m.surface, [tabs1, was.parentNode, m.surface.lastElementChild]); }
  else { keepKids(side, side, money); m.surface.replaceChildren(tabs1, h("div", { class: "cas-row" }, box, side), h("p", { class: "cas-foot" }, CAS_TEXT.series)); }
  const bk1 = m.surface.querySelector(".cas-bank:not(.slim)"); if (bk1 && bk1 !== bk0) bk1.scrollTop = bkY;
  flyCards(box.querySelector(".blackjack, .seats, .bj-table"), S.skip); // 要在下面設捲動位置之前：它先把立體的畫布掛好再量大小，整次重畫只排壹次版面（手機大小、CPU 放慢四倍，排壹次約 0.12 秒，12-24）
  if (keepY) box.scrollTop = keepY; m.surface.scrollTop = 0; // 外框自己不該捲（11-21 翊文：往下滑後按不到上面的頁籤）；要捲的是 .cas-body
  const on = tabs.querySelector('.nb-tab.on'); if (on && window.innerWidth <= 760) { const l = on.offsetLeft - 8; if (tabs.scrollLeft > l || tabs.scrollLeft + tabs.clientWidth < on.offsetLeft + on.offsetWidth) tabs.scrollLeft = l; } // 手機頁籤壹排橫向滑：選中的捲到看得到（11-20）
  const sb = box.querySelector(".cas-say"); if (sb) sb.scrollTop = sb.scrollHeight; // 荷官最新的話在最下面
  if (S.anchor) { const a = S.anchor; S.anchor = null; jump(a, false); } // 從舊的 tab 參數進來：捲到那壹塊
}
const sec = (title, ...kids) => h("section", { class: "cas-sec" }, title ? h("h3", null, title) : null, ...kids);
// 跟 Yuga Bot 借（決定 0064：平常就看得到，每筆有利息、幾天內要還）。規則在 shared/casino/wallet.js 的 casBorrow、casRepay，伺服器 act borrow、repay。
// 每個頁籤上方壹條：還能借多少、借的按鈕；有沒還的就列出來，每筆壹顆「還」。借不了的時候寫原因
// 賭場的銀行：整塊（平常收成壹條）。賭場和畫廊的拍賣頁籤用同壹份（bankBar）；賭場這邊的狀態是 S，動作是 act、say、draw
const CAS_IO = { act: (...a) => act(...a), say: l => say(l), draw: () => draw(), leave: () => S.m.close() };
function reliefBar() { return bankBar(S, CAS_IO); }
// 右邊壹欄：銀行＋牌桌頁籤的「跟館友同桌」（翊文 11-14：「一覽就看到不用滑到底下」）。手機：銀行、帳戶、開壹桌排成最下面壹排（css，12-23）
function sideCol() {
  const mp = S.tab === "table" && ADDONS.casinoTable ? ADDONS.casinoTable() : null, lv = S.tab === "table" && wideSide() ? liveFold() : null;
  const acct = ADDONS.bankAcctBox ? ADDONS.bankAcctBox(wideSide()) : null; // 我的帳戶（11-16，可以收折；ui_bank.js）
  const note = S.tab === "diner" && wideSide() ? dinerNote() : null; // 餐車：堂主的字條放右欄，左邊的高度留給菜（12-24）
  return h("div", { class: "cas-side" }, reliefBar(), note, acct, lv, mp);
}
// ---------- 簡易銀行（11-14，翊文：「畫廊的拍賣那個頁籤裡面加入像賭場裡的那個簡易銀行」）----------
// 畫廊拍賣頁籤放壹條：存款・未還・可借、展開（借款、存款）、去銀行。資料和動作跟賭場同壹條（casino act open、borrow、repay、bank）；
// 賭場的牌桌那壹手打到壹半的限制在賭場裡才有，這裡不會有（round 是 null）。回傳節點，畫面離開就不再更新
export function casinoBankBox() {
  const box = h("div", { class: "cas-bank-host" });
  const C = { w: null, bank: null, bond: null, round: null, busy: false, bankOpen: false, bankTab: "save", termAmt: null, failed: false };
  const sync2 = r => { if (!r) return; if (r.wallet) { C.w = r.wallet; if (typeof r.wallet.chips === "number") setChips(r.wallet.chips); } if (r.bank) C.bank = r.bank; if (r.bond) C.bond = r.bond; };
  const io = {
    draw: () => { if (!box.isConnected && C.w) return; box.replaceChildren(...(C.w ? [bankBar(C, io)].filter(Boolean) : C.failed ? [] : [h("p", { class: "cas-bank-wait" }, "翻存摺中……")])); },
    say: lines => (lines || []).forEach(l => l && note(String(l), "good")),
    leave: () => {},
    act: async (name, data, then) => {
      if (C.busy) return null;
      C.busy = true; io.draw();
      let r = null;
      try {
        r = await NET.call("casino", Object.assign({ act: name }, data || {}));
        if (r && r.ok === false) { snd("error"); note(r.reason || "沒辦法。", "bad"); } else { if (name === "bank" && data && data.op === "put") actDone("bank"); sync2(r); UI.bankAt = 0; if (then) await then(r); } // 錢動了：我的帳戶下次重讀
      } catch (e) { snd("error"); note((e && e.message) || "沒辦法。", "bad"); }
      C.busy = false; io.draw();
      return r;
    },
  };
  io.draw();
  if (UI.net && NET.loggedIn) NET.call("casino", { act: "open" }).then(r => { sync2(r); io.draw(); }).catch(() => { C.failed = true; io.draw(); });
  return box;
}
ADDONS.casinoBankBox = casinoBankBox;
export function bankBar(C, io) {
  const w = C.w;
  if (!w || !w.loan) return null;
  const L = w.loan, playing = !!(C.round && C.round.state === "playing");
  // 平常收成壹條（翊文 11-13：賭場要能快速切換遊戲和銀行，不要互相擋；「簡易銀行也可以按一個按鈕到完整銀行」）：
  // 存款、未還兩個數字＋「展開」「去銀行」（手機只剩壹顆「銀行」）。展開才是下面整塊；完整的在銀行廳（ui_bank.js）
  if (!C.bankOpen) {
    const held = C.bank ? C.bank.save + C.bank.terms.reduce((s, x) => s + x.amt, 0) : 0, owed0 = L.list.reduce((s, x) => s + x.owe, 0);
    const goBank = ADDONS.bankHall && ADDONS.bankOpen ? () => { io.leave(); ADDONS.bankHall.open(); } : null;
    return h("section", { class: "cas-bank slim" + (w.chips < 0 ? " debt" : ""), "aria-label": CAS_TEXT.bankName },
      h("span", { class: "bk-seal", "aria-hidden": "true" }, "Y"),
      h("span", { class: "bk-slim-t" }, h("b", null, CAS_TEXT.bankName),
        h("small", null, `存款 ${casNum(held)}・未還 ${casNum(owed0)}${L.left >= L.min && !L.why ? `・可借 ${casNum(L.left)}` : ""}`)),
      btn([h("span", { class: "bk-open-w" }, "展開"), h("span", { class: "bk-open-n" }, h("i", { "aria-hidden": "true" }, "▸"), "銀行")], () => { C.bankOpen = true; io.draw(); }, "small", { "aria-expanded": "false" }),
      goBank ? btn("去銀行", goBank, "small primary") : null);
  }
  const why = playing ? CAS_TEXT.loanPlaying : L.why;
  const off = C.busy ? true : null;
  const borrow = amt => io.act("borrow", { amt }, r2 => { io.say(r2.lines); bankSfx("borrow", null); celebrate(r2.ach); }); // 11-16：跟銀行廳同壹套聲音（bank_sfx.js，借錢＝ATM 吐鈔）
  const opts = why ? [] : L.quick.filter(n => n <= L.left).map(n => btn(casNum(n), () => borrow(n), "small", { disabled: off })).concat(L.left >= L.min ? [btn(`全額 ${casNum(L.left)}`, () => borrow("max"), "primary small", { disabled: off })] : []);
  // 銀行的樣子（翊文 11-10：「介面稍微在更精美一點，像銀行一點」）：行名和狀態、三格數字、借款金額、借款明細（像存摺）
  const debt = w.chips < 0, owed = L.list.reduce((s, x) => s + x.owe, 0);
  const fig = (label, value, sub) => h("div", { class: "bk-fig" }, h("span", { class: "bk-fig-l" }, label), h("b", null, value), sub ? h("small", null, sub) : null);
  const md = s => s.slice(5).replace("-", () => "/");
  // 借款、存款兩個頁籤（11-13，Yuga Bot 銀行的活存、定存）
  const bt = C.bankTab !== "loan" && C.bank ? "save" : "loan"; // 存款在左邊、是預設（11-17 翊文）；存款資料還沒來才先顯示借款
  const btab = (id, name) => h("button", { type: "button", role: "tab", class: "bk-tab" + (bt === id ? " on" : ""), "aria-selected": String(bt === id), onClick: () => { C.bankTab = id; io.draw(); } }, name);
  const head = h("header", { class: "bk-head" },
    h("span", { class: "bk-seal", "aria-hidden": "true" }, "Y"),
    h("span", { class: "bk-name" }, h("b", null, CAS_TEXT.bankName), h("small", null, CAS_TEXT.bankBranch)),
    h("span", { class: "bk-state " + (debt ? "bad" : L.list.length ? "open" : "good") }, debt ? "欠款中" : L.list.length ? `借款中 ${L.list.length} 筆` : "信用良好"));
  const fold = h("div", { class: "bk-fold" }, btn([h("span", { class: "cs-wide" }, "收起來"), h("span", { class: "cs-back" }, "‹ 回賭場")], () => { C.bankOpen = false; io.draw(); }, "small cs-backb"), ADDONS.bankHall && ADDONS.bankOpen ? btn("去銀行（完整）", () => { io.leave(); ADDONS.bankHall.open(); }, "small primary") : null);
  const tabsRow = C.bank ? h("div", { class: "bk-tabs", role: "tablist", "aria-label": CAS_TEXT.bankName }, btab("save", `${CAS_BANK.tabSave}${C.bank.save + C.bank.terms.reduce((s, x) => s + x.amt, 0) > 0 ? "・" + casNum(C.bank.save + C.bank.terms.reduce((s, x) => s + x.amt, 0)) : ""}`), btab("loan", CAS_BANK.tabLoan)) : null;
  if (bt === "save") return h("section", { class: "cas-bank", "aria-label": CAS_TEXT.bankName }, head, fold, tabsRow, savePane(C, io, fig, md, off));
  return h("section", { class: "cas-bank" + (debt ? " debt" : ""), "aria-label": CAS_TEXT.bankName },
    head, fold, tabsRow,
    h("div", { class: "bk-figs" },
      fig("可借金額", casNum(L.left), `信用額度 ${casNum(L.limit)}`),
      fig("未還本息", casNum(owed), L.list.length ? `最近到期 ${md(L.list[0].due)}` : "沒有借款"),
      fig("利率・期限", `${L.pct}%`, `每筆固定・${NUM.casino.loan.repayAfterMin} 分鐘後可還・${L.days} 天內還清`)),
    h("div", { class: "bk-act" },
      why ? h("p", { class: "bk-why" }, why)
        : [h("span", { class: "bk-act-l" }, "借款金額"), L.left >= L.min ? loanInput(C, L, borrow, off) : null, opts.length ? h("span", { class: "bk-act-b bk-quick" }, h("small", null, "快選："), opts) : null]), // 11-16 翊文：「以手動輸入為主」→ 輸入欄在前、快選在後
    // 在地下室工作的那位（決定 0064 第二部分）
    w.work ? h("div", { class: "bk-work" }, h("span", null, ADDONS.workLine ? ADDONS.workLine() : ""), ADDONS.workCheer ? btn(CAS_TEXT.workCheer, () => ADDONS.workCheer(), "small", { disabled: off }) : null) : null,
    L.list.length ? h("table", { class: "bk-book" },
      h("thead", null, h("tr", null, ["借款日", "本金", "應還本息", "到期日", ""].map(t => h("th", { scope: "col" }, t)))),
      h("tbody", null, L.list.map(x => h("tr", { class: x.today ? "today" : "" },
        h("td", null, md(x.day)), h("td", null, casNum(x.amt)), h("td", null, h("b", null, casNum(x.owe))),
        h("td", null, x.today ? "今天" : md(x.due)),
        h("td", null, x.from && Date.now() < x.from ? h("small", { class: "bk-soon" }, `${new Date(x.from).toLocaleTimeString("zh-TW", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Taipei" })} 起可還`) : btn("還款", () => io.act("repay", { id: x.id }, r2 => { io.say(r2.lines); bankSfx("repay", null); }), "small", { disabled: off || playing || w.chips < x.owe ? true : null })))))) : null);
}

// Yuga Bot 銀行的存款頁（活存、定存）。規則在 shared/bank/core.js，伺服器 act bank（op：put、take、term、break）
function savePane(C, io, fig, md, off) {
  const B = C.bank, w = C.w;
  const bank = (op, extra) => io.act("bank", Object.assign({ op }, extra), r2 => { io.say(r2.lines); bankSfx("bank", { op }); });
  const can = n => n <= w.chips;
  const puts = B.quick.filter(n => n >= B.min).map(n => btn(casNum(n), () => bank("put", { amt: n }), "small", { disabled: off || !can(n) ? true : null }))
    .concat(w.chips >= B.min ? [btn(`全部 ${casNum(w.chips)}`, () => bank("put", { amt: "max" }), "small", { disabled: off })] : []);
  const takes = B.save > 0 ? [btn(`全部領出 ${casNum(B.save)}`, () => bank("take", { amt: "max" }), "small", { disabled: off })] : [];
  // 定存先挑金額再挑天數（測試 11-13：以前壹按就把手上籌碼全存進去，新手容易誤觸）。預設最少的那壹檔
  const termAmts = [...new Set([B.termMin].concat(B.quick).filter(n => n >= B.termMin && n <= B.termCap))].sort((a, b) => a - b);
  if (!(C.termAmt >= B.termMin && C.termAmt <= B.termCap)) C.termAmt = termAmts[0]; // 自己填的金額（不在快選裡）也留著
  const amtBtns = termAmts.map(n => btn(casNum(n), () => { C.termAmt = n; io.draw(); }, "small" + (C.termAmt === n ? " primary" : ""), { disabled: off || n > w.chips ? true : null, "aria-pressed": String(C.termAmt === n) }));
  const kinds = B.kinds.map(k => {
    const amt = C.termAmt, int = Math.floor(amt * k.pct / 100);
    return btn(`存 ${casNum(amt)}・${k.days} 天 ${k.pct}%（+${casNum(int)}）`, () => bank("term", { amt, kind: k.i }), "small", { disabled: off || amt > w.chips || B.terms.length >= B.termMax ? true : null });
  });
  return h("div", { class: "bk-save" },
    h("div", { class: "bk-figs" },
      fig(CAS_BANK.save, casNum(B.save), `每天 ${B.savePct}%・明天約 +${casNum(B.perDay)}`),
      fig(CAS_BANK.term, casNum(B.terms.reduce((s, x) => s + x.amt, 0)), `${B.terms.length}／${B.termMax} 筆`),
      fig("累計利息", casNum(B.earned), "開戶以來，含定存")),
    // 11-16 翊文：「簡單型銀行應該以手動輸入為主」：存、領、定存金額都先給輸入欄，快選按鈕放後面
    h("div", { class: "bk-act" }, h("span", { class: "bk-act-l" }, "存活存"),
      w.chips >= B.min ? amtInput(C, "putAmt", { min: B.min, max: w.chips, verb: "存", aria: "自己輸入要存的金額", tip: n => `存 ${casNum(n)}，明天約 +${casNum(Math.floor(n * B.savePct / 100))}` }, n => bank("put", { amt: n }), off) : h("small", null, CAS_BANK.poor),
      puts.length ? h("span", { class: "bk-act-b bk-quick" }, h("small", null, "快選："), puts) : null),
    B.save > 0 ? h("div", { class: "bk-act" }, h("span", { class: "bk-act-l" }, "領出來"),
      amtInput(C, "takeAmt", { min: 1, max: B.save, verb: "領", aria: "自己輸入要領的金額", tip: n => `領 ${casNum(n)}，活存剩 ${casNum(B.save - n)}` }, n => bank("take", { amt: n }), off),
      h("span", { class: "bk-act-b bk-quick" }, h("small", null, "快選："), takes)) : null,
    h("div", { class: "bk-act" }, h("span", { class: "bk-act-l" }, "開定存：先填金額"),
      amtInput(C, "termIn", { min: B.termMin, max: Math.min(B.termCap, w.chips), verb: "就這個", aria: "自己輸入定存金額", tip: n => `定存 ${casNum(n)}，下面挑天數` }, n => { C.termAmt = n; io.draw(); }, off),
      h("span", { class: "bk-act-b bk-quick" }, h("small", null, "快選："), amtBtns), h("span", { class: "bk-act-b" }, kinds)),
    B.terms.length ? h("table", { class: "bk-book" },
      h("thead", null, h("tr", null, ["期間", "本金", "利息（約）", "到期", ""].map(t => h("th", { scope: "col" }, t)))),
      h("tbody", null, B.terms.map(x => h("tr", null,
        h("td", null, `${x.days} 天`), h("td", null, casNum(x.amt)), h("td", null, h("b", null, "+" + casNum(x.int))),
        h("td", null, x.left ? `${md(x.due)}（${x.left} 天）` : "今天換日"),
        h("td", null, btn("解約", () => bank("break", { id: x.id }), "small", { disabled: off, title: CAS_BANK.termSub })))))) : null,
    h("p", { class: "bk-rule" }, CAS_BANK.rule),
    bondBlock(C, io, fig, md, off));
}
// 館債（11-13）：這期的名字、利率、還剩多少、我買了多少；買的按鈕（壹張壹張、或買滿）。銀行廳上線後搬過去
function bondBlock(C, io, fig, md, off) {
  const D = C.bond, w = C.w;
  if (!D) return null;
  const buy = amt => io.act("bank", { op: "bond", amt }, r2 => { io.say(r2.lines); bankSfx("bank", { op: "bond" }); });
  const I = D.issue;
  const room = I.open ? Math.max(0, Math.min(I.cap - I.sold, D.perUser - D.mine, w.chips)) : 0;
  const why = !I.open ? CAS_BOND.none : D.young ? casFill(CAS_BOND.young, { n: NUM.casino.bond.minAge }) : null;
  const one = (n, label) => btn(label, () => buy(n), "small", { disabled: off || why || n > room || n <= 0 ? true : null });
  return h("div", { class: "bk-bond" },
    h("div", { class: "bk-act" }, h("span", { class: "bk-act-l" }, CAS_BOND.title), h("small", { class: "bk-bond-sub" }, CAS_BOND.sub)),
    h("div", { class: "bk-figs" },
      fig(I.open ? `這期：${I.name}` : "這期", I.open ? `${I.pct}%` : "暫停", I.open ? `持有到 ${md(D.due)}（還有 ${D.daysLeft} 天）` : ""),
      fig("這期還能買", I.open ? casNum(Math.max(0, I.cap - I.sold)) : "0", `總額 ${I.open ? casNum(I.cap) : "0"}`),
      fig("我持有", casNum(D.list.reduce((s, x) => s + x.amt, 0)), D.iou ? `債權憑證 ${casNum(D.iou)}` : `累計利息 ${casNum(D.earned)}`)),
    h("div", { class: "bk-act" }, why ? h("p", { class: "bk-why" }, why)
      : h("span", { class: "bk-act-b" }, one(D.unit, `買 ${casNum(D.unit)}`), one(D.unit * 10, `買 ${casNum(D.unit * 10)}`), one(Math.floor(room / D.unit) * D.unit, `買滿 ${casNum(Math.floor(room / D.unit) * D.unit)}`))),
    D.list.length ? h("table", { class: "bk-book" },
      h("thead", null, h("tr", null, ["買的日子", "本金", "利率", "到期", "利息"].map(t => h("th", { scope: "col" }, t)))),
      h("tbody", null, D.list.map(x => h("tr", null, h("td", null, md(x.day)), h("td", null, casNum(x.amt)), h("td", null, `${x.pct}%`), h("td", null, md(x.due)), h("td", null, h("b", null, "+" + casNum(x.int))))))) : null,
    h("p", { class: "bk-rule" }, CAS_BOND.rule));
}

// ---------- 牌桌 ----------
// 莊家現在有多少：拚經濟那頁用（21 點印在桌上的籌碼盤下面）
function houseLine() {
  return h("p", { class: "cas-house" + (S.house && S.house[1] ? " broke" : "") }, icon("lobby"), " ", (S.house || []).join(" "));
}
function bjPane() {
  const r = S.round, w = S.w;
  const playing = r && r.state === "playing";
  const ds = S.dealStep, hideLast = !!S.hideLast; // ds：發牌演到第幾張（0～4，沒在演是 null）；hideLast：你要的那張牌還沒到（立體的正在飛，點數先不寫）
  const dealerCards = r ? (ds != null ? (ds >= 4 ? r.dealer.cards : ds >= 2 ? [r.dealer.cards[1]] : []) : S.shown == null ? r.dealer.cards : r.dealer.cards.slice(0, Math.max(S.shown, 2)).map((c, i) => (S.shown === 0 && i === 0 ? -1 : c))) : [];
  const acting = S.shown != null || ds != null || hideLast || S.finishing, over = r && r.state === "done" && !acting; // acting：還在演
  const pCards = r ? (ds != null ? r.player.cards.slice(0, (ds >= 1 ? 1 : 0) + (ds >= 3 ? 1 : 0)) : hideLast && !cardsFly() ? r.player.cards.slice(0, -1) : r.player.cards) : [];
  const dealer = { hand: r && dealerCards.length ? handEl(dealerCards, { label: "莊家的牌" }) : null, n: dealerCards.length,
    score: over || (r && S.finishing && S.shown == null) ? scoreTag(r.dealer.total, r.dealer.total > 21 ? "爆了" : "點", r.dealer.total > 21 ? "bust" : "") : r && ds == null && (playing || S.shown != null) ? (S.shown >= 2 ? scoreTag(casHand(r.dealer.cards.slice(0, S.shown)).total, "點") : scoreTag(r.dealer.up, "明牌")) : scoreTag(null) };
  const you = { hand: pCards.length ? handEl(pCards, { warped: r.warped, label: "你的牌", fresh: cardsFly() ? null : S.fresh }) : null, n: pCards.length,
    score: r && ds == null && !hideLast ? scoreTag(r.player.total, r.player.total > 21 ? "爆了" : r.player.soft && r.player.total < 21 ? "有 A" : "點", r.player.total > 21 ? "bust" : "") : scoreTag(null) };
  const gl = casinoGiver(); // 荷官 Yuga Bot 也是交代人：今天有交代，沒玩之前那句先說（11-21）
  const betting = !playing && !acting, spot = r && !betting ? betSpot(r.bet, r.bonusPct ? `加成 +${r.bonusPct}%` : "") : betSpot(betOf(S.lastBet));
  const rail = betting ? betBar(spot) : playing && !acting ? actKeys(S.busy, () => move("hit"), () => move("stand")) : h("p", { class: "blackjack-tip" }, "點壹下桌子可以跳過");
  const table = blackjackTable({ house: String((S.house || [])[0] || "").split("：").pop(), broke: !!(S.house && S.house[1]), say: !r && gl ? gl.text : S.say.length ? S.say[S.say.length - 1] : "", onSaid: () => openSayLog("荷官說過的話", S.sayLog),
    dealer, you, spot: spot.el, banner: over && r.out ? resultCard(r) : null, rail, warn: r && r.warped && playing && !acting ? "眼睛有點花……牌好像不太對勁。" : betting ? (S.house || [])[1] : "" });
  table.addEventListener("click", () => { if (S && S.animating) S.skip = true; }); // 演出中點壹下跳過
  const parts = [table]; // 荷官和號碼機在牌桌邊串門子（11-22）：現在收在房間頂上「這裡現在 N 人」的小框裡（ui_giver_note.js 的 ROOM_GIVERS）
  // 荷官說過的話：桌上只看得到最新壹句，其他收在這裡
  parts.push(howTo([`最少下 ${casNum(NUM.casino.minBet)}，最多 ${casNum(NUM.casino.maxBet)}。也可以自己打數字，荷官會挑剔你打的字。`, `規則：贏 1:1・黑傑克（前兩張）3:2・五張牌沒爆 2:1・平手退注・21 點平手莊家贏・莊家 16 點以下要牌。`, `連贏 ${NUM.casino.streak.winN} 把心情 +${NUM.casino.streak.mood}，連輸 ${NUM.casino.streak.loseN} 把理智 −${NUM.casino.streak.san}（平手不算，每天心情最多 +${NUM.casino.streak.moodDay}、理智最多 −${NUM.casino.streak.sanDay}）。`]));
  return parts;
}
function resultCard(r) {
  const o = r.out, kinds = { win: "你贏了", blackjack: "黑傑克！", charlie: "五張過關！", push: "平手", lose: "你輸了" };
  const text = o.kind === "lose" ? `輸 ${casNum(r.bet)}` : o.kind === "push" ? `退回 ${casNum(r.bet)}` : `贏 ${casNum(o.net)}${o.bonus ? `（含加成 ${casNum(o.bonus)}）` : ""}`;
  return h("div", { class: "cas-result k-" + o.kind, role: "status" }, h("b", null, o.kind === "lose" && o.why === "bust" ? "爆牌，你輸了" : kinds[o.kind] || ""), h("span", null, text),
    r.slips && r.slips.length ? h("small", null, `牌翻回來了：你剛剛有 ${r.slips.length} 張牌看錯了。`) : null);
}
// 借款自己輸入（11-15，翊文：「賭場那邊的借款也加手動輸入」；銀行廳那邊是 ui_bank.js 的 typeLoan）：打字時只改旁邊那行「要還多少」，不整塊重畫
function loanInput(C, L, borrow, off) {
  const inp = h("input", { class: "t-input cas-bet bk-in", type: "text", inputmode: "numeric", autocomplete: "off", maxlength: "16", "aria-label": "自己輸入借款金額", placeholder: `自己輸入（${casNum(L.min)}～${casNum(L.left)}）` });
  inp.value = C.loanAmt || "";
  const hint = h("small", { class: "bk-in-hint" });
  const val = () => Math.floor(Number(String(inp.value).replace(/[,，\s]/g, "")));
  const ok = n => Number.isFinite(n) && n >= L.min && n <= L.left;
  const upd = () => { C.loanAmt = inp.value; const n = val(); hint.textContent = !inp.value.trim() ? "" : !ok(n) ? `要在 ${casNum(L.min)}～${casNum(L.left)} 之間` : `借 ${casNum(n)}，要還 ${casNum(Math.ceil(n * (100 + L.pct) / 100))}`; hint.classList.toggle("bad", !!inp.value.trim() && !ok(n)); };
  const go = () => { const n = val(); if (ok(n)) { C.loanAmt = ""; borrow(n); } else upd(); };
  inp.addEventListener("input", upd);
  inp.addEventListener("keydown", e => { if (isKeyBeep(e)) keyBeep(); if (e.key === "Enter") { e.preventDefault(); go(); } });
  upd();
  return h("span", { class: "bk-act-in" }, inp, btn("借", go, "small primary", { disabled: off }), hint);
}
// 簡易銀行的金額輸入欄（11-16，翊文：「簡單型銀行應該以手動輸入為主，並且要有銀行按鈕的那些音效」）：存、領、定存共用。打字只改旁邊那行，不整塊重畫；按數字「嗶」
// key：C 裡記住打到壹半的字（重畫後還在）；o：{ min, max, verb 按鈕字, aria, tip(n) 旁邊那行 }
function amtInput(C, key, o, onGo, off) {
  const inp = h("input", { class: "t-input cas-bet bk-in", type: "text", inputmode: "numeric", autocomplete: "off", maxlength: "16", "aria-label": o.aria, placeholder: `自己輸入（${casNum(o.min)}～${casNum(o.max)}）` });
  inp.value = C[key] || "";
  const hint = h("small", { class: "bk-in-hint" });
  const val = () => Math.floor(Number(String(inp.value).replace(/[,，s]/g, "")));
  const ok = n => Number.isFinite(n) && n >= o.min && n <= o.max;
  const upd = () => { C[key] = inp.value; const n = val(); hint.textContent = !inp.value.trim() ? "" : !ok(n) ? `要在 ${casNum(o.min)}～${casNum(o.max)} 之間` : o.tip(n); hint.classList.toggle("bad", !!inp.value.trim() && !ok(n)); };
  const go = () => { const n = val(); if (ok(n)) { C[key] = ""; onGo(n); } else upd(); };
  inp.addEventListener("input", upd);
  inp.addEventListener("keydown", e => { if (isKeyBeep(e)) keyBeep(); if (e.key === "Enter") { e.preventDefault(); go(); } });
  upd();
  return h("span", { class: "bk-act-in" }, inp, btn(o.verb, go, "small primary", { disabled: off || o.max < o.min ? true : null }), hint);
}
// 下注：籌碼點壹下加注（也可以自己打數字），再按發牌。spot：桌上的下注圈，金額跟著變
const betBar = spot => betRail({ chips: S.w.chips, busy: S.busy, text: S.lastBet, spot, verb: "發牌", onText: t => { S.lastBet = t; }, onGo: deal });
ADDONS.casinoCelebrate = ach => celebrate(ach); // 拚經濟（ui_casino_econ.js）拿到成就、每週收藏時也照這套說
function celebrate(ach) {
  for (const a of ach || []) { note(`成就「${a.name}」！在「我的」頁籤看、可以當稱號。`, "good"); snd("unlock"); }
  celebrateWk();
}
// 連勝連敗（決定 0049）：伺服器算好的文字；心情、理智已經寫進存檔，狀態列隨 save_changed 更新
function streakNote(lines) {
  for (const t of lines || []) note(t, t.includes("理智") ? "bad" : "good");
}
// 每週收藏有新的（伺服器在同一個交易裡發的）：牌翻完、錢算完才說
function celebrateWk() {
  const s = S;
  if (!s) return;
  const items = s.wkNew || [], done = s.wkDone;
  s.wkNew = []; s.wkDone = false;
  for (const it of items) { note(`收藏品「${it.name}」到手了！到「大禮包」頁籤的「本週收藏」看。`, "good"); snd("unlock"); }
  if (done) { note("這週的賭場收藏集滿了！到「大禮包」頁籤的「本週收藏」領週章、讀集滿的故事。", "good"); snd("unlock"); }
}
const pace = ms => bjPause(S, () => S, ms);
const hold = () => { if (S && S.w) S.hold = { chips: S.w.chips, next: null }; }; // 演出前先記著現在的籌碼，演完才換成新的
const release = () => { const hd = S && S.hold; if (!hd) return; S.hold = null; if (hd.next != null) setChips(hd.next); };
const animStart = () => { S.animating = true; S.skip = false; };
const animEnd = () => { if (S) { S.animating = false; S.skip = false; S.finishing = false; } };
async function deal(text) {
  S.shown = null; S.fresh = null; S.dealStep = 0; hold();
  const s = S;
  await act("deal", { text }, async r => {
    const v = r.round;
    animStart();
    for (let k = 1; k <= 4 && S === s; k++) { S.dealStep = k; draw(); casSfx("deal"); await pace(BJ_PACE.deal); } // 你、莊家明牌、你、莊家暗牌，壹張壹張
    if (S !== s) return;
    S.dealStep = null;
    say([CAS_TEXT.dealHole, fill(CAS_TEXT.dealUp, { card: casCardName(v.dealer.cards[1]) })]);
    casSfx("bet");
    if (v.state === "done") await finish(v, r, { natural: true });
    else if (r.settle) { celebrate(r.settle.ach); streakNote(r.settle.streak); }
    animEnd(); release();
  });
  if (S === s) { S.dealStep = null; animEnd(); release(); draw(); showInBody(".blackjack", 0); }
}
async function move(kind) {
  const r0 = S.round;
  if (!r0 || r0.state !== "playing") return;
  hold();
  const s = S;
  await act(kind, { seq: r0.seq }, async r => {
    const v = r.round;
    animStart();
    if (kind === "hit") {
      const c = v.player.cards[v.player.cards.length - 1];
      S.fresh = v.player.cards.length - 1;
      S.hideLast = true; draw(); casSfx("hit"); await pace(BJ_PACE.hit); S.hideLast = false; draw(); // 你要的那張單獨翻
      say([`您收到壹張明牌：${casCardName(c)}，目前總點數為 ${v.player.total}`]);
      if (v.state === "done") await pace(BJ_PACE.hit);
    } else if (kind === "stand") casSfx("stand");
    if (S !== s) return;
    if (v.state === "done") await finish(v, r, { stood: kind === "stand" });
    animEnd(); release();
  });
  if (S === s) { S.hideLast = false; animEnd(); release(); draw(); showInBody(".blackjack", 0); }
}
// 打完了：荷官照順序說話、翻牌（結果早就在伺服器算好，這裡只是演出來）
async function finish(v, r, o) {
  const s = S, out = v.out, real = v.dealer.cards;
  s.finishing = true; // 演完才出結果橫幅
  const steps = [];
  const total = n => casHand(real.slice(0, n)).total;
  const bust = out.why === "bust", charlie = out.kind === "charlie";
  if (o.natural) steps.push([CAS_TEXT.blackjack, 0]);
  if (o.natural && out.kind === "blackjack") sndFile("applause-cheer", APPLAUSE.vol); // 兩張牌就 21（跟莊家同樣 Blackjack 是平手，不歡呼）
  if (bust) steps.push([CAS_TEXT.bust, null]);
  else if (charlie) steps.push([CAS_TEXT.charlie[0], null], [CAS_TEXT.charlie[1], null]);
  else {
    if (o.stood) steps.push([CAS_TEXT.standLine, 0]);
    steps.push([fill(CAS_TEXT.dealerReveal, { card: casCardName(real[0]), n: total(2) }), 2]);
    for (let i = 2; i < real.length; i++) steps.push([CAS_TEXT.dealerHit, i], [fill(CAS_TEXT.dealerGot, { card: casCardName(real[i]), n: total(i + 1) }), i + 1]);
    if (out.why === "dealerBust") steps.push([CAS_TEXT.dealerBust[0], null], [CAS_TEXT.dealerBust[1], null]);
    else if (out.kind === "win" || out.kind === "blackjack") steps.push([CAS_TEXT.win, null]);
    else if (out.why === "tie21") steps.push([CAS_TEXT.push, null], [CAS_TEXT.push21, null]);
    else if (out.kind === "push") steps.push([CAS_TEXT.push, null]);
    else steps.push([CAS_TEXT.lose, null]);
  }
  s.shown = bust || charlie ? null : 0;
  s.round = v;
  for (const [line, n] of steps) {
    if (S !== s) return;
    say([line]);
    if (n != null) s.shown = n === 0 ? 0 : n;
    if (n != null && n >= 2) casSfx("dealer"); // 莊家翻牌、補牌，每壹張壹下
    draw();
    await pace(n === 0 ? BJ_PACE.line : n === 2 ? BJ_PACE.hole : n != null && n >= 3 ? BJ_PACE.dealerCard : BJ_PACE.line); // 停牌後先翻暗牌（停壹下）再壹張壹張補
  }
  s.shown = null;
  if (S !== s) return;
  await pace(BJ_PACE.result); // 最後才出結果橫幅和籌碼
  if (S !== s) return;
  s.finishing = false; draw();
  chipsSettle(document.querySelector(".blackjack-ring"), document.querySelector(".blackjack-rack"), out);
  casSfx(casOutSfx(out)); // 贏、黑傑克／五張、平手、輸、爆牌各壹種
  if (r.ticket) say([CAS_TEXT.packWon]);
  if (r.settle) { say(r.settle.lines || []); celebrate(r.settle.ach); streakNote(r.settle.streak); }
  say((s.house || []).slice(1)); // 莊家現在有多少印在桌上，破產了才說
  if (v.slips && v.slips.length) say([`牌翻回來了：你剛剛有 ${v.slips.length} 張牌看錯了。`]);
}

// ---------- 本週收藏（決定 0042） ----------
function weekPane() {
  const W = curWeek(), def = weekCasino(W);
  if (!def) return sec("本週收藏", h("p", { class: "cas-note" }, W ? "這週賭場沒有特別的收藏。" : "每週收藏在挑戰模式裡。"));
  const claim = label => act("wkclaim", { week: label }, r => {
    snd("unlock");
    note(`領到了：週章 ${r.claimed.stamps} 枚。集滿的小故事放在圖書館書架的「每週劇情」。`, "good");
  });
  return sec(def.title, weekCollection(def, S.wk || CAS_WK.view, todayStr(), { claim, pastDef: label => casinoDefOf(label), busy: S.busy }));
}

// ---------- 大禮包 ----------
function packsPane() {
  const w = S.w, cut = w.packCut || 0, usable = Math.max(0, w.packsToday - cut) + w.tickets, can = usable > 0; // 莊家缺錢時免費的少發（cut 包），畫面也要照這個算，不然拉霸一直按不出東西（11-17 翊文）
  const rows = CAS_PACKS.map((p, i) => h("li", null, h("span", { class: "cas-stars", "aria-label": `${p.stars} 星` }, "★".repeat(p.stars)), h("b", null, p.name), h("small", null, `${(p.upTo - (i ? CAS_PACKS[i - 1].upTo : 0)) / 10}%`)));
  const boost = liveEvent("casinoBoost");
  // 拉霸（翊文 11-09）：先轉，伺服器回來再壹輪壹輪停。籌碼等停好才變，不然狀態列會先爆雷
  const machine = S.slot || (S.slot = slotMachine({ idle: "拉下拉桿，開壹包", onPull: () => pull(1) }));
  machine.enable(can && !S.busy);
  machine.idle(can ? "拉下拉桿，開壹包" : "今天沒有可以開的了");
  const pull = async n => {
    const s = S;
    if (!s || s.busy || (Math.max(0, s.w.packsToday - (s.w.packCut || 0)) + s.w.tickets) < 1) return;
    s.busy = true;
    s.m.surface.querySelectorAll("button").forEach(b => { b.disabled = true; });
    machine.spin();
    let r = null;
    try {
      [r] = await Promise.all([NET.call("casino", { act: "pack", n }), holdFor(motionOff() ? 0 : 500)]);
      if (!r || !r.ok) { snd("error"); await machine.abort((r && r.reason) || "沒開成，等壹下再試。"); r = null; }
    } catch (e) { snd("error"); await machine.abort((e && e.message) || "沒開成，等壹下再試。"); r = null; }
    if (r) {
      const many = r.packs.length > 1;
      for (let i = 0; i < r.packs.length; i++) {
        if (i > 0) machine.spin();
        if (machine.hurried && i < r.packs.length - 1 && many) continue; // 點了機器：直接跳到最後壹包
        await machine.land(r.packs[i], { fast: many });
        if (many && i < r.packs.length - 1) await holdFor(motionOff() ? 150 : r.packs[i].stars >= 4 ? 900 : 260);
      }
      if (many) machine.say(`開了 ${r.packs.length} 包，共 +${casNum(r.total)}`);
      setChips(r.wallet.chips);
    }
    if (S !== s) return;
    if (r) {
      sync(r);
      S.packs = r.packs;
      const best = r.packs.reduce((a, b) => (b.stars > a.stars ? b : a), r.packs[0]);
      say([r.packs.length === 1 ? `${best.name}：${casNum(best.chips)}` : `開了 ${r.packs.length} 包，共 ${casNum(r.total)}`, fill(CAS_TEXT.packLeft, { n: S.w.packsLeft })]);
      celebrate(r.ach);
    }
    s.busy = false;
    draw();
  };
  const open = n => pull(n);
  // 電腦（12-24）：左邊機器，右邊說明、按鈕、機率，第壹屏就看得到整台和「開壹包」；手機、平板直拿照舊壹欄
  const wide = wideSide(), title = "每日大禮包", odds = h("ul", { class: "cas-odds" }, rows);
  const have = h("p", { class: "cas-have" }, `今天免費的剩 ${w.packsToday} 包，券 ${w.tickets} 張，共 ${usable} 包可以開。`);
  const notes = [boost ? h("p", { class: "cas-note" }, eventTagNode(boost), ` ${boost.title}：活動時間內多 ${NUM.events.casinoBoost.extraPacks} 包（進來就加好了，沒趕上也不會少什麼）。`) : null,
    h("p", { class: "cas-note" }, `每天有 ${NUM.casino.dailyPacks} 包免費的（沒開的不累積）；餐車買的、贏牌抽到的券另外算。籌碼是莊家出的。全館壹天的大禮包最多付 ${casNum(NUM.casino.packDayCap)}，付滿以後那天只出壹到三星。`),
    w.packCapped ? h("p", { class: "cas-note", role: "status" }, "今天全館付滿了，現在開只出壹到三星。") : null, cut > 0 ? h("p", { class: "cas-note", role: "status" }, CAS_TEXT.packHouse) : null];
  const acts = h("div", { class: "cas-acts" }, btn(`開壹包`, () => open(1), "primary", { disabled: !can || S.busy ? true : null }),
        usable > 1 ? btn(`全開（${Math.min(usable, NUM.casino.maxPacksAtOnce)} 包）`, () => open(usable), "", { disabled: S.busy ? true : null }) : null);
  const got = S.packs ? sec("剛剛開到的", h("ul", { class: "cas-packs" }, S.packs.map(p => h("li", { class: "s" + p.stars }, h("span", { class: "cas-stars" }, "★".repeat(p.stars)), h("b", null, p.name), h("span", null, `+${casNum(p.chips)}`))))) : null;
  if (wide) return [sec(null, h("div", { class: "cas-pack2" }, machine.el, h("div", { class: "cas-pack-side" }, h("h3", null, title), have, acts, notes, h("h4", null, "機率"), odds))), got];
  return [sec(title, machine.el, notes[0], notes[1], have, notes[2], notes[3], acts), got, sec("機率", odds)];
}

// ---------- 拚經濟（決定 0052；12-18 改成小遊戲「追加預算」，決定 0200） ----------
// 畫面在 ui_casino_econ.js（ADDONS.casinoEcon）；舊的「按壹下擲壹次」只剩 Discord 用（act econ）
function econPane() {
  return ADDONS.casinoEcon ? ADDONS.casinoEcon({ sec, houseLine, reportEl }) : [sec(CAS_ECON.title, markWait("載入中……"))];
}

// ---------- 實況和斗內（決定 0053） ----------
// 誰在播、到幾點、最近一則感謝來自 ui_casino_live.js（聽 Realtime Database，大家同步）；今天還能斗內幾次、今天收了多少、按下去的結果都是伺服器算的（act live／liveOn／liveOff／donate）
function goTab(id, anchor) {
  if (!S) return;
  const was = S.tab;
  S.tab = id; S.anchor = anchor || null;
  if (anchor === "live") S.liveOpen = true; // 「去斗內」連結：手機也要看得到斗內按鈕
  if (id === "table") liveLoad();
  if (id === "econ") reportLoad();
  draw();
  if (was === id && anchor) { S.anchor = null; jump(anchor, false); }
}
// 大禮包、我的：壹頁放好幾塊，上面壹排小標點了捲到那壹塊
// 只捲內文那壹塊（.cas-body）：scrollIntoView 會連外層視窗壹起捲，手機的頁籤列會被推到標題列後面（11-21 qa-e 測 PR 907）。smooth：小標點的用滑的；從舊連結進來（第壹次畫）直接到位，不然後面那次重畫會把還沒滑到的位置蓋回 0
function jump(sec, smooth = true) {
  const el = S && S.m.surface.querySelector(`[data-sec="${sec}"]`), body = el && el.closest(".cas-body");
  if (body) body.scrollTo({ top: body.scrollTop + el.getBoundingClientRect().top - body.getBoundingClientRect().top - 4, behavior: smooth ? "smooth" : "auto" });
}
const grp = (id, ...kids) => h("div", { class: "cas-grp", dataset: { sec: id } }, ...kids.flat().filter(Boolean));
function subNav(items) {
  return h("nav", { class: "cas-subnav", "aria-label": "這壹頁的內容" }, items.map(([id, name, n]) => { const b = h("button", { type: "button", class: "cas-sub" }, h("b", null, name), n ? h("small", null, n) : null); tipOn(b, CAS_TIPS[id]); b.addEventListener("click", () => jump(id)); return b; }));
}
// 大禮包頁籤：每天、每週回來領的放在壹起（翊文 11-21）。拚經濟 12-24 搬出去自己壹個頁籤（翊文：「拚經濟這個地方有點難找」）
function giftPane() {
  const w = S.w, usable = Math.max(0, w.packsToday - (w.packCut || 0)) + w.tickets;
  return [
    subNav([["packs", "大禮包", `剩 ${usable} 包`], ["week", "本週收藏", ""]]),
    grp("packs", packsPane()), grp("week", weekPane()),
  ];
}
// 我的頁籤：「我有什麼」——成就、換小獎、財產
function minePane() {
  const w = S.w, hung = w.props.filter(p => p.hung).length;
  return [
    subNav([["ach", "成就", `${achBase(w).length}／${CAS_ACH.length}`], ["swap", "換小獎", `這週還能換 ${w.ex.reduce((n, x) => n + x.left, 0)} 次`], ["props", "財產", `${w.props.length} 件${hung ? "・掛了 " + hung : ""}`]]),
    grp("ach", achPane()), grp("swap", swapPane()), grp("props", propsPane()),
  ];
}
export const wideSide = () => matchMedia("(min-width: 1000px) and (min-height: 600px)").matches; // 不讀 innerWidth：它會逼瀏覽器當場重排版面，每次重畫都多等壹次（12-24）。跟 casino.css 的右欄同壹個條件：寬的放右欄，窄的放牌桌下面
window.addEventListener("resize", () => { if (S && S.w && S.wide != null && S.wide !== wideSide()) draw(); }); // 轉平板、拉視窗跨過界線：右欄和直排重排（以前停在舊的排法，牌桌被壓扁）
// 牌桌旁邊的實況（原本的「實況」頁籤）：可以收起來；電腦預設展開、手機預設收起
function liveFold() {
  const c = LIVE.ready ? liveNow() : null;
  if (S.liveOpen == null) S.liveOpen = window.innerWidth > 760;
  const el = h("details", { class: "cas-live-fold", dataset: { sec: "live" }, onToggle: e => { if (S) S.liveOpen = e.target.open; } },
    tipOn(h("summary", null, icon("lamp"), " 實況", c ? h("small", { class: "on" }, c.mine ? "你在播" : `${c.nick} 在播`) : h("small", null, "現在沒人播")), CAS_TIPS.live), livePane());
  el.open = !!S.liveOpen;
  return el;
}
// 拚經濟頁籤最下面的日報：進這個頁籤才問伺服器，回來再畫
async function reportLoad() {
  const s = S;
  if (!s) return;
  const p = loadReport();
  draw();
  await p;
  if (S === s && s.tab === "econ" && !s.busy && s.m.layer.isConnected) draw();
}
async function liveLoad() {
  const s = S;
  if (!s || s.lvBusy) return;
  s.lvBusy = true;
  try {
    const r = await call("live");
    if (S === s && r && r.ok) liveTake(r);
  } catch (e) { /* 連不上：畫面照舊 */ }
  if (S !== s) return;
  s.lvBusy = false; s.lvAsked = true;
  if (s.tab === "table" && !s.busy) draw();
}
function liveTake(r) {
  S.lvMy = r.my; S.lvLive = r.live;
  if (typeof r.chips === "number") { if (S.w) S.w.chips = r.chips; setChips(r.chips); }
}
onLive(kind => { if (S && S.tab === "table" && !S.busy && S.m.layer.isConnected) { if (kind === "node") liveLoad(); draw(); } }); // 別人開播、下播、斗內：這一頁跟著變
function liveGo(name) {
  return act(name, null, r => {
    liveTake(r);
    if (name === "donate") { snd("coin"); S.lvSay = r.line; } // 全館的感謝是 Realtime Database 那邊跳的；這裡留壹行在頁面上
    else { snd(name === "liveOn" ? "bell" : "flip"); S.lvSay = null; }
  });
}
function livePane() {
  const my = S.lvMy, c = LIVE.ready ? liveNow() : (S.lvLive && S.lvLive.on && S.lvLive.until > Date.now() ? S.lvLive : null);
  const last = LIVE.node.msg, canDonate = !!c && !c.mine && !!my && my.left > 0 && !S.busy;
  const status = c ? h("p", { class: "cas-live-now on" }, icon("lamp"), " ", h("b", null, c.mine ? CAS_LIVE.you : fill(CAS_LIVE.now, { name: c.nick })), h("span", { class: "cas-live-until" }, fill(CAS_LIVE.until, { t: liveClock(c.until) })))
    : h("p", { class: "cas-live-now" }, CAS_LIVE.noOne);
  const acts = [];
  if (c && c.mine) acts.push(btn(CAS_LIVE.stop, () => liveGo("liveOff"), "cas-live-go", { disabled: S.busy ? true : null }));
  else {
    if (c) acts.push(btn(CAS_LIVE.donate, () => liveGo("donate"), "primary cas-live-go", { disabled: canDonate ? null : true }));
    acts.push(btn(CAS_LIVE.start, () => liveGo("liveOn"), c ? "ghost cas-live-go" : "primary cas-live-go", { disabled: c || S.busy ? true : null, title: c ? fill(CAS_LIVE.taken, { name: c.nick }) : null }));
  }
  const lines = [];
  if (S.lvSay) lines.push(h("p", { class: "last" }, S.lvSay));
  else if (last) lines.push(h("p", null, h("small", null, CAS_LIVE.lastLabel, "："), liveThanks(last)));
  return [
    sec(CAS_LIVE.title, h("p", { class: "cas-note" }, CAS_LIVE.intro), status,
      h("div", { class: "cas-say cas-live-stage", role: "log", "aria-live": "polite", "aria-label": "實況的感謝" }, lines.length ? lines : h("p", null, c ? "按「斗內」試試手氣。" : "還沒有人開播。")),
      h("div", { class: "cas-acts" }, acts,
        my ? h("span", { class: "cas-have" }, my.left > 0 ? fill(CAS_LIVE.left, { n: my.left }) : CAS_LIVE.limit) : h("span", { class: "cas-have" }, S.lvAsked ? "" : "讀取中……")),
      my ? h("p", { class: "cas-hint" }, fill(CAS_LIVE.gotToday, { n: casNum(my.got), cap: casNum(my.cap) }), "　", fill(CAS_LIVE.sentToday, { n: casNum(my.sent) })) : null,
      h("p", { class: "cas-hint" }, fill(CAS_LIVE.rule, { perDay: NUM.casino.live.perDay, cap: casNum(NUM.casino.live.receiveCap) }))),
  ];
}

// ---------- 餐車 ----------
// 11-20 重新設計（翊文）：夜市攤車。棚子、掛燈（裝飾）→ 說明列 → 三區木牌（小點心、正餐、貴的）→ 堂主字條 → 托盤（剛買的）。價錢、機率不動。css/rooms/casino/diner.css（dn-）
const DN_GROUPS = [["小點心", it => !it.ticket && it.price <= 100], ["正餐", it => !it.ticket && it.price > 100 && it.price <= 100000], ["珍藏品", it => it.ticket || it.price > 100000]];
// 說明（第二層）：電腦攤開；手機收起來點開，品項在上。沒開大禮包（有事要先做）時手機也攤開
function dinerMore(a, b, calm) {
  const mobile = window.innerWidth <= 760;
  const el = h("details", { class: "dn-more" }, h("summary", null, "吃東西的說明"), a, mobile && !calm ? null : b);
  if (!mobile) el.open = true; // 手機壹律收起來，品項在上；還沒開大禮包的提醒（有事要先做）另外放在外面壹行（11-20 測試複看）
  return mobile && !calm ? h("div", { class: "dn-moreb" }, el, b) : el;
}
function dinerNote() {
  const d = todayStr(); let k = 0; for (const c of d) k = (k * 31 + c.charCodeAt(0)) % 9973;
  const gl = giverTaskLine("hall", "casino"); // 今天有堂主交代的任務：字條寫那壹句（內容檔的台詞）；做完換成回話。沒有才用壹天壹句的老字條
  const txt = gl ? gl.text : CAS_HALL_NOTES[k % CAS_HALL_NOTES.length];
  const body = h("div", { class: "dn-note-t" }, h("p", null, txt), giverTap(h("small", null, "——堂"), "hall"), h("img", { class: "dn-cup", src: "/diner/prop-cup.webp", alt: "", title: "多留了壹杯，不說是給誰的" }));
  const el = h("details", { class: "dn-note" }, h("summary", null, icon("scroll"), h("span", null, "堂主的字條")), body);
  if (window.innerWidth > 760) el.open = true; // 電腦攤開；手機收成壹個便條，點了才展開
  const pair = ADDONS.giverPair ? ADDONS.giverPair("餐車") : null; // 堂主和郵差／荷官在餐車串門子（11-22）
  return pair ? h("div", null, el, pair) : el;
}
function dinerCard(it, w, buy) {
  const lack = w.chips < it.price, locked = it.ticket && !(w.opened > 0);
  const pricey = it.ticket || it.price > 100000;
  const words = it.ticket ? [] : casFoodWords(it);
  const why = lack ? "籌碼不夠" : locked ? "先開今天的大禮包" : null;
  return h("li", { class: "dn-card" + (pricey ? " dn-pricey" : "") + (lack || locked ? " dn-off" : ""), "data-food": it.id },
    h("span", { class: "dn-pic", "aria-hidden": "true" }, h("img", { src: `/diner/food-${it.id}.webp`, alt: "", loading: "lazy" })),
    h("b", { class: "dn-name" }, it.name),
    h("span", { class: "dn-fx" }, it.ticket ? h("span", { class: "dn-chip" }, h("i", { class: "dn-ico ticket", "aria-hidden": "true" }), "券，壹定拿到") : words.map(x => h("span", { class: "dn-chip" }, h("i", { class: "dn-ico " + (x.startsWith("理智") ? "san" : "mood"), "aria-hidden": "true" }), markText(x)))),
    it.ticket ? null : h("details", { class: "dn-odds" }, h("summary", null, h("i", { class: "dn-ico ticket", "aria-hidden": "true" }), "有機會抽到券"), h("span", null, `${it.odds}% 機率抽到大禮包券`)),
    h("span", { class: "dn-price" }, h("i", { class: "dn-coin", "aria-hidden": "true" }), casNum(it.price)),
    btn("買", () => buy(it), "primary small dn-buy", { disabled: lack || locked || S.busy ? true : null, title: why }));
}
function dinerPane() {
  const w = S.w;
  const buy = it => act("buy", { item: it.n }, r => {
    S.dinerLines = r.lines || []; S.dinerLast = it.id;
    snd("coin");
    if (it.icon === "cup") { sndFile("pouring", 0.45); setTimeout(() => sndFile("bubbles", 0.22), 2600); } // 倒完再冒壹點泡 // 飲料（啤酒、葡萄酒、白蘭地）：倒水聲（11-16 翊文，Pixabay「Pouring Water」）
    if (r.mood) note(`心情 +${r.mood}${r.san ? `，理智 +${r.san}` : ""}`, "good");
    else if (r.san) note(`理智 +${r.san}`, "good");
    celebrate(r.ach);
  });
  const menu = CAS_MENU.filter(it => !it.redirect);
  const last = S.dinerLast ? CAS_MENU.find(it => it.id === S.dinerLast) : null;
  return h("div", { class: "dn" },
    h("div", { class: "dn-awning", "aria-hidden": "true" }), h("div", { class: "dn-lights", "aria-hidden": "true" }),
    h("div", { class: "dn-top" },
      h("div", { class: "dn-hello" },
        h("p", { class: "dn-say" }, fill(CAS_TEXT.dinerHello, { name: CAS_TEXT.dealer }), "。"),
        dinerMore(h("p", { class: "dn-stat" }, markText(`吃東西會加**心情**，啤酒和白蘭地還會加**理智**。今天還能加心情 ${w.foodMoodLeft} 點、理智 ${w.foodSanLeft} 點。`)),
          h("p", { class: w.opened > 0 ? "dn-open" : "dn-open dn-warn" }, w.opened > 0 ? "今天的大禮包開過了，吃東西有機會抽到券。" : "今天還沒開大禮包：先到「大禮包」開壹包，吃東西才抽得到券、才買得到券。"), w.opened > 0)),
      wideSide() ? null : dinerNote()), // 寬的放右欄（sideCol）
    h("div", { class: "dn-groups" }, DN_GROUPS.map(([title, test]) => { const its = menu.filter(test); return its.length ? h("section", { class: "dn-group" + (title === "珍藏品" ? " dn-g-pricey" : "") }, h("h3", null, title), h("ul", { class: "dn-cards" }, its.map(it => dinerCard(it, w, buy)))) : null; })),
    h("div", { class: "dn-tray" + (S.dinerLines.length ? " dn-has" : ""), "aria-live": "polite" },
      last ? h("span", { class: "dn-pic dn-tray-pic dn-in", "aria-hidden": "true" }, h("img", { src: `/diner/food-${last.id}.webp`, alt: "" })) : h("span", { class: "dn-tray-empty" }, h("img", { src: "/diner/prop-tray.webp", alt: "" }), "托盤是空的"),
      S.dinerLines.length ? h("div", { class: "dn-tray-say dn-in" }, S.dinerLines.map(l => h("p", null, l))) : null));
}

// ---------- 換小獎 ----------
const EX_NAME = { insp: "壹點靈感", canvas: "壹張舊畫布", foil: "壹片金箔" };

function swapPane() {
  const w = S.w;
  return sec("籌碼換小獎", h("p", { class: "cas-note" }, "籌碼只換壹點點小東西，每週有上限（週壹 05:00 重算）。"), h("ul", { class: "cas-menu cas-swap" }, w.ex.map(x => {
    const lack = w.chips < x.chips;
    return h("li", null, h("span", { class: "cas-name" }, h("b", null, EX_NAME[x.id] || x.id), h("small", null, exchangeUse(x.id)), h("small", null, `這週還能換 ${x.left}／${x.perWeek} 次`)), h("span", { class: "cas-price" }, casNum(x.chips)),
      btn("換", () => act("exchange", { id: x.id }, () => { snd("coin"); note(`換到${EX_NAME[x.id]}了。${exchangeUse(x.id)}`, "good"); }), "primary small", { disabled: lack || !x.left || S.busy ? true : null, title: !x.left ? "這週換完了" : lack ? "籌碼不夠" : null }));
  })), P && P.mode === "free" ? h("p", { class: "cas-warn" }, "自由模式沒有靈感，要用挑戰模式的參觀者才換得到。") : null);
}

// ---------- 成就、稱號 ----------
const achBase = w => w.ach.filter(a => CAS_ACH.some(b => b.id === a.id)); // 賭場自己的成就，每週收藏和以前 Discord 的另外算
const meter = (now, need) => h("span", { class: "cas-meter", "aria-hidden": "true" }, h("i", { style: `width:${Math.round(now / need * 100)}%` }));
function achPane() {
  const w = S.w, base = achBase(w), have = new Set(base.map(a => a.id));
  const cur = w.title ? w.ach.find(a => a.id === w.title) : null;
  const setTitle = id => act("title", { id }, () => note(id ? "稱號換好了，展廳和館友名單上看得到。" : "拿掉稱號了。", "good"));
  const got = a => h("li", { class: "got" + (w.title === a.id ? " on" : "") },
    h("span", { class: "cas-badge", "aria-hidden": "true" }, icon("medal")),
    h("span", { class: "cas-name" }, h("b", null, a.name), h("small", null, a.desc)),
    w.title === a.id ? btn("拿掉稱號", () => setTitle(null), "small", { disabled: S.busy ? true : null }) : btn("當稱號", () => setTitle(a.id), "small primary", { disabled: S.busy ? true : null }));
  // 還沒拿到的：寫要做什麼、做到哪；名字拿到才看得到
  const todo = CAS_ACH.filter(a => !have.has(a.id)).map(a => Object.assign({ a }, casAchProgress(w.st, a)));
  const steps = todo.filter(x => x.need > 1).sort((x, y) => y.now / y.need - x.now / x.need), once = todo.filter(x => x.need === 1);
  const step = x => h("li", { class: "todo" }, h("span", { class: "cas-name" }, h("b", null, x.a.desc), meter(x.now, x.need)), h("span", { class: "cas-step" }, `${casNum(x.now)}／${casNum(x.need)}`));
  const one = x => h("li", { class: "todo" }, h("span", { class: "cas-badge", "aria-hidden": "true" }, icon("lock")), h("span", { class: "cas-name" }, h("b", null, x.a.desc)));
  const list = (items, f) => h("ul", { class: "cas-list cas-ach" }, items.map(f));
  // wk：每週收藏集滿的稱號（決定 0042）
  const oldOnes = w.ach.filter(a => a.old), wkOnes = w.ach.filter(a => a.wk);
  return [
    sec("成就", h("div", { class: "cas-achsum" }, h("b", null, `${base.length}／${CAS_ACH.length}`), meter(base.length, CAS_ACH.length)),
      h("p", { class: "cas-note" }, cur ? ["現在的稱號：", h("b", null, cur.name), "。在展廳、館友名單、榜單上，館友都看得到。"] : "拿到成就之後，可以選壹個當稱號，館友看得到。")),
    base.length ? sec("拿到的", list(base, got)) : null,
    wkOnes.length ? sec("每週收藏集滿的稱號", list(wkOnes, got)) : null,
    steps.length ? sec("慢慢累積的", list(steps, step)) : null,
    once.length ? sec("做到壹次就有", list(once, one)) : null,
    oldOnes.length ? sec("以前拿到的（Discord 21 點）", list(oldOnes, got)) : null,
  ];
}

// ---------- 財產（紀念品） ----------
function propsPane() {
  const w = S.w;
  const hang = (p, on) => act("hang", { id: p.id, on }, () => { snd("click"); note(on ? `${p.name} 掛到展廳了。` : `${p.name} 拿下來了。`, "good"); });
  const hungN = w.props.filter(p => p.hung).length;
  return sec([h("span", null, "財產（紀念品）"), h("small", { class: "cas-hung" }, `掛了 ${hungN}／${w.hungMax} 件`)], h("p", { class: "cas-note" }, "在餐車買到的、以前帶來的，都是紀念品。掛在自己的展廳，來參觀的館友看得到。"),
    w.props.length ? h("ul", { class: "cas-list" }, w.props.map(p => h("li", { class: "got" },
      h("span", { class: "cas-badge", "aria-hidden": "true" }, icon("star")),
      h("span", { class: "cas-name" }, h("b", null, p.name, p.n > 1 ? ` ×${p.n}` : ""), h("small", null, p.desc)),
      p.hung ? btn("拿下來", () => hang(p, false), "small", { disabled: S.busy ? true : null }) : btn("掛到展廳", () => hang(p, true), "small primary", { disabled: hungN >= w.hungMax || S.busy ? true : null, title: hungN >= w.hungMax ? "展廳掛滿了" : null }))))
      : h("p", { class: "nb-empty cas-noprop" }, "還沒有財產。到餐車買壹份東西，就是第壹件紀念品。"));
}

// ---------- 舊資料認領卡 ----------
function legacyCard(peek) {
  const m = miniLayer(CAS_TEXT.legacyTitle, CAS_TEXT.legacyBody);
  m.layer.classList.add("sp-top");
  const close = () => m.close();
  const list = (title, arr) => arr.length ? h("div", { class: "cas-lg" }, h("b", null, title), h("span", null, arr.slice(0, 12).map(x => (typeof x === "string" ? x : `${x.name}${x.n > 1 ? ` ×${x.n}` : ""}`)).join("、") + (arr.length > 12 ? `……共 ${arr.length}` : ""))) : null;
  const claim = async () => {
    close();
    await act("legacy", {}, r => {
      const c = r.claimed;
      say([fill(CAS_TEXT.legacyDone, { chips: casNum(c.chips), ach: c.ach, props: c.props })]);
      snd("unlock"); note(fill(CAS_TEXT.legacyDone, { chips: casNum(c.chips), ach: c.ach, props: c.props }), "good");
    });
  };
  m.card.append(h("div", { class: "cas-legacy" },
    h("p", { class: "cas-lg" }, h("b", null, "籌碼"), h("span", null, casNum(peek.chips))), list("成就", peek.ach), list("財產", peek.props)),
    h("div", { class: "cas-acts" }, btn("認領", claim, "primary"), btn("先不要", close, "ghost")));
  m.layer.addEventListener("click", e => { if (e.target === m.layer) close(); });
  m.card.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
  const f = m.card.querySelector(".btn"); if (f) f.focus();
}

PANELS.casino = openCasino;
// 其他檔（同桌）要借用
export const casinoState = () => S;
export const casinoRefresh = () => { if (S) draw(); };
// 轉盤、差壹畫、德州（各自壹支檔）借用：送壹個動作給伺服器（會處理忙碌、錢包、錯誤訊息），結果回來才跑 then（then 裡面不會重畫，演出可以放心動節點）
export const casinoAct = (name, data, then) => act(name, data, then);
export const casinoSay = lines => { say(lines); };

// ---------- 展廳上的稱號和紀念品（自己的、來參觀的館友看到的） ----------
function shelfEl(title, items) {
  if (!title && !items.length) return null;
  return h("div", { class: "cas-hall" }, h("h3", null, "Hamachi 賭場的紀念品"),
    title ? h("p", { class: "cas-title" }, "稱號：", h("b", null, title.name)) : null,
    items.length ? h("ul", { class: "cas-shelf" }, items.map(x => h("li", null, h("b", null, x.name), x.desc ? h("small", null, x.desc) : null))) : null);
}
ADDONS.hallCasino = () => { // 自己的展廳（rooms/hall/hall_ui.js）：稱號、紀念品那壹塊；都沒有就是 null
  if (!P || P.mode === "free") return null;
  const t = casCleanTitle(P.casinoTitle), el = shelfEl(t, casCleanSouvenirs(P.hallSouvenirs));
  return el ? { title: t ? t.name : "", el } : null;
};
ADDONS.casinoShelf = v => shelfEl(v.title || null, v.souvenirs || []);

// 狀態列的籌碼：連上就讀一次（只讀）。登出就清掉
let chipsAsked = false;
async function askChips() {
  if (chipsAsked || !UI.net || !NET.loggedIn) return;
  chipsAsked = true;
  try { const r = await NET.call("casino", { act: "peek" }); if (r && typeof r.chips === "number") setChips(r.chips); if (ADDONS.workPeek) ADDONS.workPeek(r); if (r && "pool" in r && ADDONS.poolPeek) ADDONS.poolPeek(r.pool); } // 欠款要送人下去、還清了回來（決定 0064，ui_work.js）；館門口的池子（ui_pool.js）
  catch (e) { chipsAsked = false; } // 讀不到就先不顯示，下次連上再試
}
// 走完地下的一個房間（單人：ui_rooms_play.js 的 resolveFlow；合作：ui_coop.js 的 playResult）：跟伺服器說「我走完這間了」（決定 0047）。
// 有沒有、給多少、一天幾次都是伺服器的事，這裡只照回答跳通知、換狀態列的數字。不等它：離線、沒有 Functions、模擬器沒開，都安靜地算了，探險照走
// 新的地下過了壹場：跟伺服器說，看海底撈到多少（12-22）。回傳 Promise：{ found, line } 或 null；結果卡自己補上去，這裡只換狀態列的數字
ADDONS.cellarDive = scene => {
  try { if (!scene || !P || isFree(P) || !UI.net || !NET.loggedIn) return null; return Promise.resolve(NET.call("casino", { act: "cellarDive", scene: String(scene) })).then(r => { if (!r || !r.ok || !(r.found > 0)) return null; if (typeof r.chips === "number") setChips(r.chips); const l = CAS_FIND_TEXT.dive; return { found: r.found, line: l[(r.t | 0) % l.length] }; }).catch(() => null); }
  catch (e) { return null; }
};
// 限時活動「壹起下去」走完的籌碼（決定 0235）：只跟伺服器說是哪壹場，有沒有份它自己查。回 { found }；拿過了回 { found: 0 }；沒連上、伺服器還找不到那壹場回 null（下次再問）
ADDONS.coopGift = run => {
  try { if (!run || !P || isFree(P) || !UI.net || !NET.loggedIn) return null; return Promise.resolve(NET.call("casino", { act: "coopGift", run: String(run) })).then(r => { if (!r || !(r.ok || r.dup)) return null; if (typeof r.chips === "number") setChips(r.chips); return { found: r.found || 0 }; }).catch(() => null); }
  catch (e) { return null; }
};
// 交了委託（ui_rooms_collect.js：手動交壹張、壹鍵交件交好幾張）：跟伺服器說交了今天的哪幾張（決定 0062）。給多少是伺服器的事；不等它，連不上就算了
ADDONS.chipsOn = () => { try { return !!(P && !isFree(P) && UI.net && NET.loggedIn); } catch (e) { return false; } };
ADDONS.jobChips = (ids, clients) => {
  let ask;
  try {
    const slots = (ids || []).map(id => String(id).split("#")[1]).filter(Boolean);
    if (!slots.length || !ADDONS.chipsOn()) return;
    ask = NET.call("casino", { act: "job", slots, clients: (clients || []).map(x => String(x || "").slice(0, 40)) });
  } catch (e) { return; }
  Promise.resolve(ask).then(r => {
    if (!r || !r.ok || !(r.found > 0)) return;
    if (typeof r.chips === "number") setChips(r.chips);
    note(`委託人順手塞了壹點籌碼給你（+${casNum(r.found)} 籌碼）`, "good");
  }).catch(() => {});
};
NET.on("status", () => { if (NET.state === "online") askChips(); });
NET.on("logout", () => { chipsAsked = false; setChips(null); });
