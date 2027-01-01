// ================================================================
//  Hamachi 賭場：籌碼錢包、大禮包、餐車、救濟、換小獎、成就和財產、舊資料認領、單人的每一步（決定 0040）
//  純函式：不碰資料庫。Functions（functions/casino/core.js）在 Firestore 交易裡讀進來、呼叫這裡、寫回去。
//  籌碼跟靈感分開：錢包放 Firestore 的 casinoWallets/{uid}，只有 Functions 能寫。沒有真錢，不能花錢買。
//  「今天」「這週」由呼叫的人給（伺服器的時間），不信瀏覽器。
//  錢包的資料（w）：
//    chips 籌碼；rel { day, n } 今天領過幾次救濟；pk { day, left, opened } 今天免費大禮包還剩幾包、開過幾包；tickets 買到、抽到的券；
//    ex { week, n:{換小獎的 id: 這週換過幾次} }；ach { 成就 id: { d: 日期, name? } }；props { 財產 id: { n, d, name? } }；meals { 餐點 id: 買過幾次 }；
//    sk 連贏心情（shared/casino/streak.js，決定 0049）；舊錢包的 lose、san 欄位只為相容保留；title 現在當稱號的成就 id；hung 掛在展廳的財產 id；st 統計；legacy { at } 認領過舊資料；tablePid 現在坐的牌桌（第二階段）
//    wk 這週的收藏進度 { week, c 統計, got 拿到哪幾件, done, claimed }；wkLog 以前幾週的紀錄（決定 0042，shared/casino/week.js；舊錢包沒有這兩欄，Fix 會補）
// ================================================================
import { NUM } from "../core/config.js";
import { CAS_ACH, CAS_MENU, CAS_PACKS, CAS_PROPS, CAS_TEXT } from "./text.js";
import { casBetCheck, casBonusPct, casCanSplit, casFill, casFinish, casHit, casNewRound, casNum, casPair, casPlay, casRoundView, casShuffle, casStake, casStand } from "./core.js";
import { RNG, addDays, clampN, gainSan, hashStr, isFree, limitedHome } from "../core/logic_base.js";
import { weekIndex } from "../core/logic_base.js";
import { eventLive } from "../story/events.js";
import { chipOwed, isoMonday, isoWeek, rewardText, storyPackFor } from "../story/core.js";
import { STORY_ITEMS, storyState } from "../story/state.js";
import { casSkFix, casSkStep } from "./streak.js";
import { casWorldFund, casBurn, casCount, casHouseMint, casHouseMove, casPoolPay, casHouseWorldIn, casHouseWorldOut, casLedFix, casMint, casWorldGrow, casWorldExpand, casWorldLow, casCultureDue } from "./book.js";
import { casInSpent, casInUsed } from "../stock/in.js";
import { gbDaily, govGrant, govSweep, gbFix, gbLend, gbRoom, gbSplitOn, whTick, wuDebit, wuExtSplit, wuFix, wuGrow } from "../world/core.js";
import { npcRelFix } from "../social/npcrel.js";
import { GIVERS } from "../npc/givers.js";
import { casWeekDef, casWkHand, casWkMeal, casWkNew, casWkPacks, casWkRoll } from "./week.js";
import { casEconDaily } from "./econ_card.js";
import { casIsObj, casNz, casAddDays, casDaysBetween } from "./core.js";
import { casLoanNew, okDay, casLoanFix, casLoanFrom, casLoanOwe, casLoanLeft, casLoanOutCap, casLoanRoll, casLoanWhyNot, casCanRelief, casLoanPartMin, casLoanSplitWhy, casWorkFix, casMustWork, casWorkRoll, casWorkView } from "../bank/loan.js";


// ---------- 錢包 ----------
export function casWalletNew() {
  return {
    v: 1, chips: NUM.casino.startChips, tix: { day: null, n: 0, seen: null }, seen: null, led: { mint: { start: NUM.casino.startChips }, burn: {}, cult: 1 },
    rel: { day: null, n: 0 }, loan: casLoanNew(), work: null, pk: { day: null, left: NUM.casino.dailyPacks, opened: 0 }, tickets: 0, ex: { week: null, n: {} }, exTot: {},
    ach: {}, props: {}, meals: {}, title: null, hung: [], legacy: null, tablePid: null, npcRel: {}, npcDay: { day: null, g: 0, t: 0 }, wk: casWkNew(null), wkLog: {}, sk: { day: null, win: 0, lose: 0, mood: 0, san: 0 }, risk: null, // risk：投資人風險屬性問卷的結果 { t, s, at }（shared/casino/risk.js，只是好玩）
    st: { hands: 0, wins: 0, losses: 0, pushes: 0, busts: 0, blackjacks: 0, charlies: 0, dealerBusts: 0, allinWins: 0, streak: 0, lstreak: 0, bestWin: 0, bestLose: 0, reliefs: 0, star5: 0, houseBroke: 0, tables: 0, finds: 0, findChips: 0, chipsMax: NUM.casino.startChips, net: 0, hdWins: 0, hdNet: 0, raceNet: 0 /* 每週榜單的德州、賽馬：累計 */ },
  };
}
// 新玩家的起始籌碼是文化部補助（決定 0082）：新錢包帶 led.cult＝1 的記號，第壹次碰到莊家（house）時，把「憑空給的」改記成已知世界出的（來源 cultureStart）。
// 舊錢包沒有記號，不動。人數不設上限（翊文 11-15）；池子吃緊時只補今天付得出的部分，剩下的還是記憑空。回傳這次轉的籌碼
export function casCultureFund(w, house) {
  if (!w || !w.led || !w.led.cult) return 0;
  delete w.led.cult;
  const C = NUM.casino.culture, H = house.cultStart && typeof house.cultStart === "object" ? house.cultStart : (house.cultStart = { n: 0, total: 0 });
  if (!C || !C.on) return 0;
  const got = casWorldFund(w, house, "cultureStart", w.led.mint && w.led.mint.start, NUM.casino.world);
  if (got > 0) { H.n = casNz(H.n) + 1; H.total = casNz(H.total) + got; wuDebit(house, "u-culture", got); } // 帳上算文化部出的（它有多少出多少，不夠的照比例攤）
  return got;
}
// 讀回來的錢包：補欄位、換日重算（今天的免費大禮包、救濟；這週的換小獎）。day 是台灣的今天
export function casWalletFix(w, day) {
  const base = casWalletNew();
  if (!casIsObj(w)) w = base;
  else if (w.led == null) w.led = { mint: {}, burn: {} }; // 記帳上線（11-13）以前的錢包：以前的籌碼不補記，從上線那天開始算
  for (const k of Object.keys(base)) if (w[k] == null) w[k] = base[k];
  w.chips = Math.floor(casNz(w.chips)); // 可以是負的：借款到期沒還，Yuga 照扣（決定 0064）
  w.tickets = Math.max(0, Math.floor(casNz(w.tickets)));
  for (const k of ["rel", "pk", "ex", "ach", "props", "meals", "st", "loan"]) if (!casIsObj(w[k])) w[k] = base[k];
  casLedFix(w, ["mint", "burn"]); // 記帳（shared/casino/book.js）；舊錢包的開場籌碼沒記，不補（快照只看之後的變化）
  casLoanFix(w);
  casWorkFix(w);
  npcRelFix(w); // 交代人熟識度、旅客好感度（shared/social/npcrel.js）
  if (!casIsObj(w.signWk)) w.signWk = {}; // 全簽到送過籌碼的週（決定 0064 之後，翊文 11-11）
  for (const k of Object.keys(base.st)) if (!Number.isFinite(w.st[k])) w.st[k] = base.st[k];
  if (!casIsObj(w.ex.n)) w.ex.n = {};
  w.exTot = casExTotFix(w.exTot); // 換小獎的累計（11-22，換到幾次、花了多少籌碼；每週重算的 ex 不留，這份只加不減）
  if (!Array.isArray(w.hung)) w.hung = [];
  casSkFix(w, day); // 連贏心情（決定 0049）：舊錢包沒有 sk，補；換日重算今天的份
  if (day) {
    w.seen = day; // 最後來的一天（景氣指數算「過去 7 天有幾個人」）
    if (w.rel.day !== day) w.rel = { day, n: 0 };
    if (w.pk.day !== day) w.pk = { day, left: NUM.casino.dailyPacks, opened: 0 }; // 舊的：每人 2 包、不會換日重算（bug）；這裡每天 2 包，沒開的不累積
    const pb = NUM.casino.packBonus && NUM.casino.packBonus[day]; if (pb > 0 && w.pk.bd !== day) { w.pk.left += pb; w.pk.bd = day; } // 指定日子每人多發幾包（packBonus；換日 pk 重建，bd 跟著清掉，今天已經登入過的人也補得到）
    const wk = isoWeek(day);
    if (w.ex.week !== wk) w.ex = { week: wk, n: {} };
    casWkRoll(w, wk); // 每週收藏：週一 05:00 換週，上一週收進 wkLog，這週統計歸零（決定 0042）
    casLoanRoll(w, day); // 到期沒還的借款：直接扣（決定 0064）
    casWorkRoll(w, day); // 在地下工作的參觀者：每天還壹點、理智 −壹點（決定 0064 第二部分）
  } else casWkRoll(w, null);
  return w;
}
// budget：拚經濟的博物館資金（shared/casino/econ.js）；sea：拚經濟失敗、沒被撈走的錢沉到這裡（決定 0057，從 0 開始）。
// 都跟莊家放在同壹份，同壹個交易裡算；舊的莊家沒有就補。莊家破產重開不動它們
export const casHouseNew = () => ({ v: 1, bankroll: NUM.casino.houseStart, hands: 0, day: null, reopened: 0, budget: NUM.casino.econ.budgetStart, sea: 0, museum: 0, gov: 0, world: NUM.casino.world.start, econ: { b: 0 }, pol: null, led: { mint: {}, flow: {} } });
export function casHouseFix(h, day) {
  if (!casIsObj(h)) h = casHouseNew();
  h.bankroll = Math.floor(casNz(h.bankroll, NUM.casino.houseStart));
  h.budget = Math.floor(casNz(h.budget, NUM.casino.econ.budgetStart));
  h.sea = Math.floor(casNz(h.sea, 0));
  if (!casIsObj(h.act)) h.act = {}; // 活動次數（景氣指數）
  if (!casIsObj(h.econ)) h.econ = { b: 0 }; // 最新的景氣（shared/casino/gdp.js，日報產生時寫）
  h.econ.b = Math.max(-1, Math.min(1, casNz(h.econ.b)));
  if (!casIsObj(h.pol)) h.pol = null; // 最近一次拚經濟成功抽到的政策 { idx, fx, day }
  h.gov = Math.floor(casNz(h.gov, 0)); // 政府帳（證交稅、營業稅、娛樂稅，決定 0110、0111）
  h.museum = Math.floor(casNz(h.museum, 0)); // 修繕基金（門票，shared/casino/ticket.js）
  h.world = Math.floor(casNz(h.world, NUM.casino.world.start)); // 已知世界的池子（規劃 2.12）；舊的莊家第壹次碰到時給起始
  gbFix(h); // 佩佩銀行的準備金（決定 0127）
  h.ext = Math.floor(casNz(h.ext, 0)); // 海外（真實市場，決定 0126）：跟已知世界並列的帳，可以是負的
  casLedFix(h, ["mint", "flow", "burn"]);
  // 莊家的債（規劃 2.11）：budget 跟博物館資金借的、culture 文化部借款、world 已知世界貸款（含利息）。loansOut：借出去還沒收回的本金。pay：今天已經賠付多少
  if (!casIsObj(h.debt)) h.debt = {};
  for (const k of ["budget", "culture", "world"]) h.debt[k] = Math.max(0, Math.floor(casNz(h.debt[k])));
  h.loansOut = Math.max(0, Math.floor(casNz(h.loansOut)));
  if (!casIsObj(h.pay) || typeof h.pay.day !== "string") h.pay = { day: "", n: 0 };
  h.pay.n = Math.max(0, Math.floor(casNz(h.pay.n)));
  h.hands = Math.max(0, Math.floor(casNz(h.hands))); h.reopened = Math.max(0, Math.floor(casNz(h.reopened)));
  // 莊家破產中（小於 0），過了換日 Yuga 借他壹筆重新開張（梗留著，但不會破產到永遠）
  let reopen = null;
  // 已知世界撥的錢（NUM.casino.grants）：每個 id 只撥壹次，記成文化部借款（債，house.debt.culture，不計利息，莊家賺的錢先還博物館資金、再還這個）。
  // 已經撥過、當時沒記債的（11-14 之前），補記壹次債（grantDebt）。
  if (!casIsObj(h.grants)) h.grants = {};
  if (!casIsObj(h.grantDebt)) h.grantDebt = {};
  for (const g of NUM.casino.grants || []) {
    if (!g || !g.id) continue;
    const gotG = !h.grants[g.id] ? casHouseWorldOut(h, "grant", g.amt, NUM.casino.world) : 0;
    if (gotG > 0) { wuDebit(h, "u-culture", gotG); h.grants[g.id] = day || true; } // 已知世界撥的（池子少了），不是憑空
    if (h.grants[g.id] && !h.grantDebt[g.id]) { h.debt.culture += Math.max(0, Math.floor(casNz(g.amt))); h.grantDebt[g.id] = true; }
  }
  { const F = NUM.casino.houseLoan.fix; if (F && F.on && !h.cFix && h.day && h.debt.culture > 0 && h.budget >= F.amt + NUM.casino.houseLoan.cultureKeep) { h.budget -= F.amt; casHouseMove(h, "budgetFix", F.amt); h.cFix = day || true; } } // 決定 0118（11-17 修正：正式站 house.cul.paid 只是分期 13,393,619，另外 19,402,873 是第 2 步還的，所以不看 cul，只靠 cFix 擋重複）：一次性補撥，博物館資金 → 莊家，不改館債餘額
  if (!h.wExp && NUM.casino.world.expand > 0) { const x = casWorldExpand(h, NUM.casino.world.expand); wuFix(h); wuGrow(h, x); h.wExp = day || true; } // 決定 0117：已知世界一次性擴充（帳上分類照權重分）
  if (!h.extFix && !h.extSplit && h.world != null && h.day && casIsObj(h.led) && casIsObj(h.led.world)) { const L = h.led.world, net = ["stockBuy", "stockSell", "stockRebase", "stockLevWin", "stockLevLoss", "dividend"].reduce((t, k) => t + Math.round(casNz(L[k])), 0); const x = wuFix(h); if (x) x.adj["u-ext"] = casNz(x.adj["u-ext"]) + net; h.extFix = day || true; } // 決定 0121：以前館外股的錢進了本地池子，改記「海外」：把累計的淨額從本地分類搬到海外分類（池子總數不變）
  wuExtSplit(h); // 決定 0126：海外從已知世界搬出來，變成並列的帳 house.ext（壹次）
  if (day && h.day && h.day !== day) reopen = casHouseDaily(h, day);
  else if (!h.rFix && h.day && NUM.casino.houseLoan && NUM.casino.houseLoan.on && NUM.casino.houseLoan.early) { h.rFix = day || true; reopen = casHouseReopen(h, NUM.casino, NUM.casino.houseLoan); } // 決定 0141：壹次性的提前重開（翊文 11-20 12:15，莊家 −1,876 萬），只跑借錢那壹步；旗標 rFix 擋重複
  if (day) h.day = day;
  govSweep(h, day); govGrant(h); // 決定 0140：政府帳搬進公共機構（每天壹次）
  gbDaily(h, day); // 決定 0130：佩佩銀行每天壹次（舊館債搬一次、莊家水位上繳、盈餘分配）
  wuFix(h); // 已知世界的帳上分類（W3，決定 0086）：沒有就照比例建
  return { house: h, reopen };
}
// ---------- 莊家跟整個經濟接軌（規劃 2.11） ----------
// 換日：利息、還債、破產了就借錢重開。回傳要告訴玩家的壹句（沒有就 null）
function casHouseDaily(h, day) {
  const C = NUM.casino, H = C.houseLoan;
  let reopen = null;
  if (!H || !H.on) {
    if (h.bankroll < 0 && C.houseResetMint) { casHouseMint(h, "reset", C.houseReset - h.bankroll); h.reopened++; reopen = casFill(CAS_TEXT.houseReopen, { n: casNum(C.houseReset) }); }
    return reopen;
  }
  const days = Math.max(1, Math.min(30, casDaysBetween(h.day, day)));
  // 0 已知世界每天成長（真正憑空）：growBase ×（1 ＋ growExtPct% × 外部景氣 b）× 天數
  { const WC = C.world, yoy = Math.max(0, casNz(h.econ && h.econ.yoy)), base = WC.growYoy ? Math.max(WC.growBase, h.world * yoy / 100 / 365) : WC.growBase * Math.max(0, 1 + WC.growExtPct / 100 * casNz(h.econ && h.econ.b)), g = casWorldGrow(h, Math.floor(base * days)); wuGrow(h, g, { savings: !casWorldLow(h, WC) }); casEconDaily(h, day); whTick(h, day, h.stk && h.stk.px, g); } // casEconDaily：拚經濟昨天的成績 → 明天的政策、推市場景氣（house.ecp，whTick 裡的 wmTick 讀，決定 0200） // 成長按權重分給單位；單位的健康值、週一換狀態（W5）（W3，帳上的分類，總和不變）
  // 1 已知世界貸款的利息：記在債上（不動莊家的錢），複利。文化部持有的館債（原本的 10 億撥款）也計利息，利率 cultureInterestPct（每天 %）
  if (h.debt.culture > 0 && H.cultureInterestPct > 0) h.debt.culture += Math.ceil(h.debt.culture * (Math.pow(1 + H.cultureInterestPct / 100, days) - 1));
  if (h.debt.world > 0) h.debt.world += Math.ceil(h.debt.world * (Math.pow(1 + H.interestPct / 100, days) - 1));
  // 1b 文化部館債分期（30 天內還清）：今天至少還 ceil(剩餘本息 ÷ 剩下天數)（到期日當天或過了＝全部）。莊家的錢不夠就先由博物館資金墊（記成莊家欠博物館資金，2.11 的順序），還不夠記逾期（h.cultureLate，日報寫出來），不印錢
  // 到期日那天剩下的自動展延壹次（H.cultureExtDays 天，決定 0097）；展延過的、期限也過了：不再設到期日，只靠第 2 步「莊家賺到的錢壹半還債」
  if (h.debt.culture > 0 && H.cultureDue && day && H.cultureExtDays > 0 && !h.cultureExt && day >= H.cultureDue) h.cultureExt = true;
  const dueD = casCultureDue(h);
  h.cul = { paid: 0, late: 0, budget: 0, day, due: dueD };
  if (h.debt.culture > 0 && dueD && day && day <= dueD) {
    const left = Math.max(1, casDaysBetween(day, dueD) + 1), need = Math.min(h.debt.culture, Math.ceil(h.debt.culture * Math.min(days, left) / left));
    // 決定 0116：博物館資金先付（不得讓它低於 cultureKeep，博物館資金要補拚經濟、館方投資，不能被抽乾；這是博物館資金出的，不記成莊家欠它）；
    // 不夠的，莊家只付他超過 cultureBankMin 的部分（不讓館債把莊家抽到 0，免費大禮包才不會被擋）；再不夠記逾期，不印錢、不罰息。期限過了（展延也過了）改由第 2 步莊家賺的錢還
    const bx = Math.min(need, Math.max(0, h.budget - H.cultureKeep)), bank0 = Math.max(0, h.bankroll);
    const fx = Math.min(need - bx, Math.max(0, bank0 - H.cultureBankMin)), pay = Math.min(bx + fx, h.debt.culture);
    if (bx > 0 && pay > 0) { const y = Math.min(bx, pay); h.budget -= y; casHouseMove(h, "budgetLoan", y); h.cul.budget = y; }
    if (pay > 0) { casHouseWorldIn(h, "cultureRepay", pay); h.debt.culture -= pay; h.cul.paid = pay; }
    h.cul.late = need - pay; if (h.cul.late > 0) h.cultureLate = (h.cultureLate || 0) + h.cul.late;
  }
  // 2 莊家有賺（超過準備金）：壹半還債。先博物館資金、再文化部借款、最後已知世界（燒掉）
  if (h.bankroll > H.reserve) {
    let pay = Math.floor((h.bankroll - H.reserve) * H.repayPct / 100);
    const a = Math.min(pay, h.debt.budget);
    if (a > 0) { casHouseMove(h, "budgetRepay", -a); h.budget += a; h.debt.budget -= a; pay -= a; }
    const inTerm = h.debt.culture > 0 && dueD && day && day <= dueD; // 期限內館債由博物館資金先付（1b）；莊家只拿超過 cultureBankMin 的部分還，期限過了才全部照壹半還
    const b = Math.min(pay, h.debt.culture, inTerm ? Math.max(0, h.bankroll - H.cultureBankMin) : Infinity); // 期限內只拿莊家超過 cultureBankMin 的部分還
    if (b > 0) { casHouseWorldIn(h, "cultureRepay", b); h.debt.culture -= b; pay -= b; }
    const c = Math.min(pay, h.debt.world);
    if (c > 0) { casHouseWorldIn(h, "worldRepay", c); h.debt.world -= c; }
  }
  { const r = casHouseReopen(h, C, H); if (r) reopen = r; } // 3 破產重開
  return reopen;
}
// 破產重開（換日第 3 步，也給壹次性的提前重開用，決定 0141）：先跟博物館資金借，再跟已知世界貸款，借到準備金。回傳要告訴玩家的壹句（沒破產回 null）
function casHouseReopen(h, C, H) {
  let reopen = null;
  // 破產：先跟博物館資金借（閒錢的壹小部分），再跟已知世界貸款（有上限）。借到準備金；借不夠就停在負的（停業整頓）
  if (h.bankroll < 0) {
    let need = H.reserve - h.bankroll, got = 0;
    const spare = Math.max(0, h.budget - Math.floor(C.econ.budgetStart * H.budgetKeepPct / 100));
    const x = Math.min(need, Math.floor(spare * H.budgetPct / 100), H.budgetMax);
    if (x > 0) { h.budget -= x; casHouseMove(h, "budgetLoan", x); h.debt.budget += x; need -= x; got += x; }
    const room = Math.max(0, casHouseCredit(h) - h.debt.world);
    const y = casWorldLow(h, C.world) ? 0 : Math.min(need, room); // 已知世界吃緊時暫停貸款
    if (y > 0) { const z = casHouseWorldOut(h, "worldLoan", y, C.world); h.debt.world += z; got += z; }
    if (h.bankroll >= 0) { h.reopened++; reopen = casFill(CAS_TEXT.houseReopenLoan, { n: casNum(got) }); }
    else reopen = CAS_TEXT.houseStillBroke;
  }
  return reopen;
}
// 已知世界願意借莊家多少（累計的債不超過這個）：max(creditMin, creditDays × 館內 GDP 每天) ×（1 ＋ creditExtPct% × 外部景氣）
export function casHouseCredit(h) {
  const H = NUM.casino.houseLoan, e = casIsObj(h.econ) ? h.econ : {};
  const gdp = Math.max(0, Math.floor(casNz(e.perDay))), ext = Math.max(-1, Math.min(1, casNz(e.bExt)));
  return Math.max(0, Math.floor(Math.max(H.creditMin, H.creditDays * gdp) * (1 + H.creditExtPct / 100 * ext)));
}
// 莊家現在是哪一級：ok 健康（≥ health.low）、tight 吃緊、broke 破產（≤ 0，含停業整頓）
export function casHouseLevel(h) {
  const b = casNz(h && h.bankroll);
  return b <= 0 ? "broke" : b < NUM.casino.health.low ? "tight" : "ok";
}
// 這壹手最大能下多少（健康：NUM.casino.maxBet）
export function casBetMax(h) {
  const R = NUM.casino.risk, lv = casHouseLevel(h);
  if (lv === "ok") return NUM.casino.maxBet;
  if (lv === "broke") return Math.min(NUM.casino.maxBet, R.betBroke);
  return Math.min(NUM.casino.maxBet, Math.max(R.betMin, Math.floor(h.bankroll * R.betTightPct / 100)));
}
// 壹天總賠付上限（21 點贏的＋大禮包）。健康：null（不限）
export function casPayCap(h) {
  const R = NUM.casino.risk, lv = casHouseLevel(h);
  if (lv === "ok") return null;
  return lv === "broke" ? R.payBrokeFlat : Math.floor(h.bankroll * R.payTightPct / 100) + R.payFlat;
}
// 今天還能賠付多少（不限就是 Infinity）
export function casPayLeft(h, day) {
  const cap = casPayCap(h);
  if (cap == null) return Infinity;
  return Math.max(0, cap - (h.pay && h.pay.day === day ? h.pay.n : 0) - (h.hold && h.hold.day === day ? h.hold.n : 0)); // hold：佩佩賽跑沒結算的注先留起來的（決定 0265）
}
export function casPayAdd(h, day, n) {
  n = Math.floor(casNz(n));
  if (!(n > 0) || !day) return;
  if (!casIsObj(h.pay) || h.pay.day !== day) h.pay = { day, n: 0 };
  h.pay.n += n;
}
// 壹包大禮包最多賠多少（健康：不限，null）
export function casDrawCap(h) {
  const R = NUM.casino.risk, lv = casHouseLevel(h);
  if (lv === "ok") return null;
  return lv === "broke" ? R.drawFlat : Math.max(R.drawFlat, Math.floor(h.bankroll / 2));
}
export const casHouseLines = h => [casFill(CAS_TEXT.houseNow, { n: casNum(h.bankroll) })].concat(h.bankroll < 0 ? [CAS_TEXT.houseBroke] : []);

// ---------- 成就、財產 ----------
const casCleanName = s => [...String(s == null ? "" : s)].filter(ch => { const n = ch.codePointAt(0); return !(n < 0x20 || n === 0x7f || (n >= 0x200b && n <= 0x200f) || (n >= 0x2028 && n <= 0x202e) || (n >= 0x2060 && n <= 0x206f) || n === 0xfeff); }).join("").replace(/\s+/g, " ").trim().slice(0, 40);
export const casShortName = s => [...casCleanName(s)].slice(0, NUM.casino.titleMax).join("");
// 每週收藏的 id：wk:2026-W46（集滿的紀念品、稱號）、wk:2026-W46:scarf（一件收藏品）
const CAS_WK_ID = /^wk:\d{4}-W\d{2}(:[A-Za-z0-9_-]{1,32})?$/;
const casIsWkId = id => typeof id === "string" && CAS_WK_ID.test(id);
const casLegacyId = (kind, name) => `old:${kind}:${hashStr(name).toString(36)}`;
const CAS_NPC_ACH = /^npc:[a-z0-9][a-z0-9-]{0,39}(:[a-z0-9][a-z0-9-]{0,39})?$/; // 稱號成就：npc:<旅客id>、npc:<交代人id>:<稱號id>
export function casAchInfo(w, id) {
  const base = CAS_ACH.find(a => a.id === id);
  if (base) return { id, name: base.name, desc: base.desc, old: false };
  const e = w && w.ach && w.ach[id];
  if (e && typeof e.name === "string" && CAS_NPC_ACH.test(id)) { const [, gid, tid] = id.split(":"), gt = GIVERS[gid] && GIVERS[gid].title; return { id, name: casShortName(e.name), desc: tid && gt && gt.id === tid && gt.desc ? String(gt.desc) : "跟這位熟了。", old: false, npc: true }; }
  if (e && typeof e.name === "string" && casIsWkId(id)) return { id, name: casShortName(e.name), desc: `賭場 ${id.slice(3)} 的每週收藏集滿了。`, old: false, wk: true };
  if (e && typeof e.name === "string") return { id, name: casShortName(e.name), desc: "以前在 Discord 21 點拿到的。", old: true };
  return null;
}
export function casPropInfo(w, id) {
  if (CAS_PROPS[id]) return { id, name: CAS_PROPS[id].name, desc: CAS_PROPS[id].desc, old: false };
  const e = w && w.props && w.props[id];
  if (e && typeof e.name === "string" && casIsWkId(id)) return { id, name: casShortName(e.name), desc: typeof e.desc === "string" ? [...e.desc].slice(0, NUM.casino.week.descMax).join("") : "", old: false, wk: true };
  if (e && typeof e.name === "string") return { id, name: casShortName(e.name), desc: "以前在 Discord 21 點得到的紀念品。", old: true };
  return null;
}
function casAddProp(w, id, day, name) {
  const e = w.props[id] || (w.props[id] = { n: 0, d: day });
  e.n += 1;
  if (name) e.name = casShortName(name);
}
// 壹個成就做到哪：{ now, need }（now 不超過 need）。拿到沒有（casAchCheck）和畫面的進度條看同壹份
export function casAchProgress(st, a) {
  const [k, need] = Object.entries(a.rule)[0];
  return { now: Math.max(0, Math.min(need, casNz(st && st[k]))), need };
}
// 看統計有沒有新的成就達成。回傳新拿到的 [{ id, name }]
export function casAchCheck(w, day) {
  const got = [];
  w.st.meals = Object.keys(w.meals).length;
  for (const a of CAS_ACH) {
    if (w.ach[a.id]) continue;
    const p = casAchProgress(w.st, a);
    if (p.now < p.need) continue;
    w.ach[a.id] = { d: day };
    got.push({ id: a.id, name: a.name });
    if (a.id === "star5" && !w.props.gold) casAddProp(w, "gold", day);
    if (a.id === "table" && !w.props.table) casAddProp(w, "table", day);
  }
  return got;
}

// 圖鑑主題頁領完幾頁（P.codexThemes，shared/core/codex_themes.js）：滿 10 頁拿「策展助理」。進賭場時伺服器叫
export function casThemeAch(w, P, day) {
  const n = P && !isFree(P) && P.codexThemes ? Object.keys(P.codexThemes).length : 0;
  if (!(n > (w.st.themePages || 0))) return [];
  w.st.themePages = n;
  return casAchCheck(w, day);
}

// ---------- 打完一手：派彩、統計、莊家 ----------
// round：casFinish 過的一局（有 out）。ctx：{ day, withOthers（跟館友同桌）, allin }。同一局只算一次（round.settled）
export function casSettle(w, house, round, ctx = {}) {
  if (!round.out || round.settled) return { ok: false, already: true, ach: [], lines: [] };
  const o = round.out, st = w.st, before = house.bankroll, stake = casStake(round);
  const hands = round.outs ? [[round.outs[0], round.bet], [round.outs[1], round.split.bet]] : [[o, round.bet]]; // 拆牌：爆牌、過五關照每手算
  round.settled = true;
  w.chips += o.payout;
  casHouseMove(house, "bj", stake - o.payout);
  casInUsed(w, house, "bj", ctx.day); // 館內股票：今天有這個人打過牌（壹人壹天只算壹次）
  casInSpent(w, house, "bj", ctx.day, stake); // 營收：這壹手的注（每人每天封頂，決定 0087）
  for (const [h, bet] of hands) if (h.payout > bet) casPayAdd(house, ctx.day, h.payout - bet); // 今天賠付了多少（莊家吃緊／破產時有上限）
  house.hands++;
  casCount(house, "bjHands");
  st.hands++;
  st.net += o.net;
  const win = o.kind === "win" || o.kind === "blackjack" || o.kind === "charlie";
  if (win) { st.wins++; st.streak++; st.lstreak = 0; st.bestWin = Math.max(st.bestWin, st.streak); }
  else if (o.kind === "lose") { st.losses++; st.lstreak++; st.streak = 0; st.bestLose = Math.max(st.bestLose, st.lstreak); }
  else st.pushes++;
  st.busts += hands.filter(([h]) => h.why === "bust").length;
  if (hands.some(([h]) => h.why === "dealerBust")) st.dealerBusts++;
  if (o.kind === "blackjack") st.blackjacks++;
  const charlies = hands.filter(([h]) => h.kind === "charlie").length;
  st.charlies += charlies;
  if (win && round.allin) st.allinWins++;
  if (win && before >= 0 && house.bankroll < 0) st.houseBroke++;
  if (ctx.withOthers) st.tables++;
  casWkHand(w, { kind: o.kind, why: hands.some(([h]) => h.why === "dealerBust") ? "dealerBust" : o.why, charlies, withOthers: !!ctx.withOthers }); // 每週收藏的統計（決定 0042）
  st.chipsMax = Math.max(st.chipsMax, w.chips);
  const lines = [];
  if (win) lines.push(casFill(CAS_TEXT.houseLost, { n: casNum(o.net) }));
  else if (o.kind === "lose") lines.push(casFill(CAS_TEXT.houseGot, { n: casNum(-o.net) }));
  return { ok: true, ach: casAchCheck(w, ctx.day), lines, houseBroke: house.bankroll < 0 };
}

// 打贏的券：贏的每一手各抽一次（機率本來就跟注成正比）
export const casWinTickets = (w, x) => (x.outs ? [[x.outs[0], x.bet], [x.outs[1], x.split.bet]] : [[x.out, x.bet]]).filter(([h]) => ["win", "blackjack", "charlie"].includes(h.kind)).map(([, bet]) => casWinTicket(w, bet)).some(Boolean);
// 現在能不能拆（決定 0305）：牌拆得開、身上夠再押一份、今天賠得起兩份
export function casSplitOk(x, key, w, house, day, seen) {
  if (!w || !casCanSplit(x, key, seen) || !(w.chips >= x.bet)) return false;
  const left = casPayLeft(house, day);
  return left === Infinity || left >= 2 * x.bet * NUM.casino.risk.betMult;
}

// ---------- 每日任務、每週積分的籌碼（決定 0146，翊文 11-20：從博物館資金出） ----------
// o：{ days 要結的每壹天（casTaskDays 整理的）[{ day, due 那天玩家端說做完的有籌碼任務 { 種類: 1 }, acts 伺服器自己看到那天做過的 { 種類: 1 } }]、miles 這幾週領過的里程碑 [{ key, chips, box }]（casTaskMiles 列的）、rng }
// 只付兩邊都有的：任務要「存檔說做完了」而且「伺服器看到真的做了」；壹天最多 taskChipDay 個。里程碑的錢（chips 固定、box 禮盒）壹格壹次，記在 w.tk。
// 錢從博物館資金出（house.budget，決定 0146）：基金不夠付這筆（付完會小於 0）就先不付、不記，下次再領；絕不讓基金變負。回傳 { items: [{ label, n }], short, chips }
// 可以付的里程碑：哪幾週由伺服器的日期算（這週和前面幾週），存檔只看那幾週領了哪幾格
export function casTaskMiles(weeks, day) {
  const C = NUM.story.pts, out = [];
  for (let i = 0; i < C.mileWeeks; i++) {
    const label = isoWeek(casAddDays(day, -7 * i)), rec = casIsObj(weeks) ? weeks[label] : null;
    if (!casIsObj(rec) || !casIsObj(rec.miles)) continue;
    C.miles.forEach(m => { if (rec.miles[m.at] && (m.chips || m.box)) out.push({ key: `${label}:${m.at}`, chips: m.chips || 0, box: m.box || 0 }); });
  }
  return out;
}
// 網頁進館要不要去問（壹天壹次）：前幾天的任務還沒結清，或這幾週領過有籌碼的里程碑。網頁不知道付了沒，伺服器有記，不會付兩次
export const casTaskAsk = (P, day) => chipOwed(P, day) || (!!P && !isFree(P) && casTaskMiles(storyState(P).weeks, day).length > 0);
export const CAS_TASK_CHIP_KINDS = ["casino", "bank", "food", "visit", "gift"];
// 今天和前幾天壹起結（12-25）：那天資金不夠、斷線、剛好過了早上五點的，之後還領得到（決定 0146：先不付、不記為領過，下次進來再領）。
// 最多往回 CAS_TASK_BACK 天（含今天）。要比 w.tk.d 留的 8 天短：付過的紀錄不見了，就會再付壹次
export const CAS_TASK_BACK = 7;
// 以前的要從 NUM.story.pts.chipFrom 起才補；今天的照舊都算
export function casTaskDays(due, acts, day) {
  const from = [addDays(day, 1 - CAS_TASK_BACK), NUM.story.pts.chipFrom].sort()[1], D = casIsObj(due) ? due : {}, A = casIsObj(acts) ? acts : {};
  return Object.keys(D).filter(d => (d === day || d >= from) && d <= day && casIsObj(D[d]) && casIsObj(A[d])).sort().map(d => ({ day: d, due: D[d], acts: A[d] }));
}
// 哪幾天算結好了（網頁看到就把那天拿掉）：acts 沒讀到（null）壹天都不算；chipFrom 以前的還沒補，也不算
export const casTaskSeen = (due, acts) => (casIsObj(due) && casIsObj(acts) ? Object.keys(due).filter(d => d >= NUM.story.pts.chipFrom) : []);
export function casTaskChips(w, house, day, o) {
  const C = NUM.story.pts, items = []; let short = false;
  if (!casIsObj(w.tk)) w.tk = { d: {}, m: {} };
  if (!casIsObj(w.tk.d)) w.tk.d = {};
  if (!casIsObj(w.tk.m)) w.tk.m = {};
  const pay = (n, src, label) => {
    if (!(n > 0)) return true;
    if (!house || !(house.budget >= n)) { short = true; return false; }
    w.chips += n; casPoolPay(house, "budget", src, n); items.push({ label, n });
    return true;
  };
  for (const x of (o.days || [])) { // 每壹天各算各的上限
    const paid = Array.isArray(w.tk.d[x.day]) ? w.tk.d[x.day] : [];
    for (const k of CAS_TASK_CHIP_KINDS) {
      if (paid.length >= C.taskChipDay) break;
      if (paid.includes(k) || !x.due[k] || !x.acts[k]) continue;
      if (pay(C.taskChip, "taskChips", k)) paid.push(k);
    }
    if (paid.length) w.tk.d[x.day] = paid;
  }
  Object.keys(w.tk.d).sort().slice(0, -8).forEach(d => delete w.tk.d[d]);
  const boxMax = Math.max(...C.boxes.map(b => b.chips)), tot = C.boxes.reduce((a, b) => a + b.w, 0);
  for (const m of (o.miles || [])) {
    if (w.tk.m[m.key]) continue;
    let n = Math.max(0, Math.floor(+m.chips || 0)), label = m.key;
    if (m.box) {
      if (!house || !(house.budget >= n + boxMax)) { short = true; continue; } // 先確認付得起最大的那個盒子才抽（不會因為付不起就重抽）
      let x = (o.rng ? o.rng() : Math.random()) * tot, bx = C.boxes[0];
      for (const b of C.boxes) { if ((x -= b.w) < 0) { bx = b; break; } }
      n += bx.chips;
    }
    if (pay(n, "taskWeek", label)) w.tk.m[m.key] = day;
  }
  const old = isoWeek(casAddDays(day, -7 * C.mileKeep)); // 只留最近幾週的紀錄
  Object.keys(w.tk.m).filter(k => k < old).forEach(k => delete w.tk.m[k]);
  return { items, short, chips: items.reduce((a, x) => a + x.n, 0) };
}

// ---------- 限時活動 casinoBoost（決定 0042）：活動時間內，第一次碰錢包多 1 包免費大禮包 ----------
// events：eventsFromWeeks 整理過的清單；t：伺服器的時間（毫秒）。每場活動每人只給一次（記在 w.pk.ev，換日跟著清掉）。回傳這次多的包數
export function casEventPacks(w, events, t) {
  const ev = eventLive(events, "casinoBoost", t);
  if (!ev) return 0;
  if (!Array.isArray(w.pk.ev)) w.pk.ev = [];
  if (w.pk.ev.includes(ev.id)) return 0;
  const n = NUM.events.casinoBoost.extraPacks;
  w.pk.ev = w.pk.ev.concat(ev.id).slice(-4);
  w.pk.left += n;
  return n;
}

export function casBorrow(w, amt, day, playing, t, house) {
  const C = NUM.casino.loan;
  const why = casLoanWhyNot(w, playing, house);
  if (why) return { ok: false, reason: why };
  const left = casLoanLeft(w);
  let n = amt === "max" ? left : Math.floor(Number(String(amt == null ? "" : amt).replace(/[,，\s]/g, "")));
  if (!Number.isFinite(n) || n <= 0) return { ok: false, reason: CAS_TEXT.loanBad };
  if (n < C.min) return { ok: false, reason: casFill(CAS_TEXT.loanMin, { n: casNum(C.min) }) };
  n = Math.min(n, left);
  const GB = !!house && gbSplitOn(house); // 決定 0130：新借款由佩佩銀行準備金出，舊的（沒有 g 記號）還給莊家
  if (GB) {
    const room = gbRoom(house);
    if (room < C.min) return { ok: false, reason: CAS_TEXT.loanGbShort };
    if (amt !== "max" && n > room) return { ok: false, reason: casFill(CAS_TEXT.loanGbMax, { max: casNum(room) }) };
    n = Math.min(n, room);
  } else if (house) { // 莊家的現金要夠；全館沒還的本金不超過上限（規劃 2.11a）
    const room = Math.min(house.bankroll, casLoanOutCap(house) - Math.max(0, Math.floor(casNz(house.loansOut))));
    if (room < C.min) return { ok: false, reason: CAS_TEXT.loanOutFull };
    if (amt !== "max" && n > room) return { ok: false, reason: casFill(CAS_TEXT.loanHouseShort, { max: casNum(room) }) };
    n = Math.min(n, room);
  }
  const L = w.loan, x = { id: ++L.seq, amt: n, owe: casLoanOwe(n), day, due: casAddDays(day, C.days), at: Number.isFinite(t) ? t : null };
  if (GB) x.g = 1;
  L.list.push(x);
  w.chips += n;
  if (GB) gbLend(house, n);
  else if (house) { casHouseMove(house, "loan", -n); house.loansOut = Math.max(0, Math.floor(casNz(house.loansOut))) + n; } // 從莊家出（莊家可以借到變負的：破產中，換日 Yuga 借他重新開張）
  w.st.reliefs++; // 成就「Yuga 的朋友」：第壹次借
  return { ok: true, loan: x, lines: [CAS_TEXT.loanHello, casFill(CAS_TEXT.loanGive, { n: casNum(n), due: x.due.slice(5), owe: casNum(x.owe), pct: C.interestPct })], ach: casAchCheck(w, day) };
}
// 舊的名字：Discord 和舊的「relief」動作都走這裡，借 NUM.casino.loan.discord 這麼多（額度不夠借剩下的）
export function casRelief(w, day, playing, t, house) {
  const left = casLoanLeft(w);
  return casBorrow(w, Math.min(NUM.casino.loan.discord, left), day, playing, t, house);
}
// ---------- 全簽到壹週加送籌碼（翊文 11-11：「簽到一週加送1500萬」） ----------
// save 是這個人的整份存檔（伺服器讀的），簽到記在 save.signin.weeks（壹週全簽到了才有那壹週）。
// 只看這週和上壹週（換週那天才簽滿也領得到），壹週只送壹次，記在 w.signWk。籌碼憑空來（跟借款壹樣，不經過莊家）
export function casSignWeekChips(w, save, day) {
  const weeks = save && save.signin && save.signin.weeks && typeof save.signin.weeks === "object" ? save.signin.weeks : {};
  if (!w.signWk || typeof w.signWk !== "object") w.signWk = {};
  const cur = weekIndex(day), n = NUM.signin.weekChips, got = [];
  [cur, cur - 1].forEach(wk => {
    if (!weeks[wk] || w.signWk[wk]) return;
    w.signWk[wk] = day;
    casMint(w, "signWeek", n);
    got.push(wk);
  });
  Object.keys(w.signWk).map(Number).filter(k => k < cur - 8).forEach(k => delete w.signWk[k]); // 只留最近的
  return { n: got.length, chips: got.length * n, weeks: got };
}

// 「Yuga 來收錢了」的話：拿走（畫面說完就清掉）
export function casLoanTakeNotes(w) { const n = w.loan.notes; w.loan.notes = []; return n; }
// 快速按鈕照額度算（11-15，翊文：額度 300 萬時按鈕還是 2,500／7,500／12,500「好改」）：額度的 quickPct%，往下取成 1、2、3、5 開頭的整數，不到 min 的、重複的拿掉
export function casLoanQuick(limit) {
  const C = NUM.casino.loan, out = [];
  for (const p of C.quickPct || []) {
    const raw = Math.floor(Math.max(0, +limit || 0) * p / 100);
    if (raw < C.min) continue;
    const e = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / e, nice = (f >= 5 ? 5 : f >= 3 ? 3 : f >= 2 ? 2 : 1) * e;
    if (nice >= C.min && !out.includes(nice)) out.push(nice);
  }
  return out.length ? out : C.quick.slice();
}
// 畫面要的借款摘要
export function casLoanView(w, day) {
  const C = NUM.casino.loan, L = w.loan;
  return {
    limit: L.limit, left: casLoanLeft(w), pct: C.interestPct, days: C.days, min: C.min, quick: casLoanQuick(L.limit), ok: L.ok, late: L.late,
    debtSince: L.debtSince, debtDays: L.debtSince && okDay(day) ? casDaysBetween(L.debtSince, day) : 0,
    why: casLoanWhyNot(w, false), notes: L.notes.slice(),
    list: L.list.slice().sort((a, b) => (a.due < b.due ? -1 : 1)).map(x => ({ id: x.id, amt: x.amt, owe: x.owe, day: x.day, due: x.due, today: x.due === day,
      from: casLoanFrom(x), parts: x.parts || 0, partMin: casLoanPartMin(x), partMax: C.part.max, plan: x.plan && x.plan.length ? x.plan.map(s => ({ due: s.due, owe: s.owe })) : null, splitWhy: casLoanSplitWhy(w, x, day, null) })),
    split: { on: C.split.on, kMin: C.split.kMin, kMax: C.split.kMax, gMin: C.split.gMin, gMax: C.split.gMax, dayFeePct: C.interestPct / C.days }, // from：最早什麼時候可以還（毫秒，null ＝馬上）；畫面照自己的時鐘決定按鈕，伺服器再擋壹次
  };
}

// ---------- 大禮包（舊的機率）：由莊家出 ----------
export function casPackDraw(maxStars = 5) {
  const roll = 1 + Math.floor(RNG() * (maxStars >= 5 ? 1000 : CAS_PACKS.find(x => x.stars === maxStars).upTo)); // 1–1000；maxStars < 5：只骰到那一星為止（全館每天上限用完）
  const p = CAS_PACKS.find(x => roll <= x.upTo);
  const chips = p.base + (p.extra ? Math.floor(RNG() * (p.extra + 1)) * p.step : 0);
  return { roll, stars: p.stars, name: p.name, chips };
}
// 壹包大禮包平均給多少籌碼（照 CAS_PACKS 算，不用模擬）：餐車的機率、券的價錢、贏牌抽券都照這個對（決定 0070）
export function casPackEV() {
  let prev = 0, ev = 0;
  for (const p of CAS_PACKS) { ev += (p.upTo - prev) / 1000 * (p.base + p.extra * p.step / 2); prev = p.upTo; }
  return ev;
}
export const casPacksLeft = w => w.pk.left + w.tickets;
// 一次開 n 包：先用今天免費的，再用券
// 莊家缺錢時，今天的免費大禮包少發幾包（NUM.casino.health）。house 沒給就是 0
export function casPackCut(house) {
  const H = NUM.casino.health, D = NUM.casino.dailyPacks;
  if (!house || !H) return 0;
  if (house.bankroll <= 0) return Math.max(0, D - H.brokePacks);
  if (house.bankroll < H.low) return Math.max(0, D - H.lowPacks);
  return 0;
}
// 全館大禮包壹天付出的（決定 0116）：house.pks { day, n }；超過 NUM.casino.packDayCap 之後當天的包只發 1～3 星
export function casPackAdd(h, day, n) {
  n = Math.floor(casNz(n));
  if (!(n > 0) || !day) return;
  if (!casIsObj(h.pks) || h.pks.day !== day) h.pks = { day, n: 0 };
  h.pks.n += n;
}
export const casPackCapped = (h, day) => !!(h && day && NUM.casino.packDayCap > 0 && casIsObj(h.pks) && h.pks.day === day && h.pks.n >= NUM.casino.packDayCap);
export function casOpenPacks(w, house, n, day) {
  const C = NUM.casino, cut = casPackCut(house), freeLeft = Math.max(0, w.pk.left - cut), avail = freeLeft + w.tickets;
  n = Math.floor(+n);
  if (!(n >= 1)) return { ok: false, reason: "要開幾包？" };
  if (n > C.maxPacksAtOnce) n = C.maxPacksAtOnce;
  if (avail < 1) return { ok: false, reason: cut > 0 ? CAS_TEXT.packHouse : CAS_TEXT.packNone };
  n = Math.min(n, avail);
  const packs = [], dcap = house ? casDrawCap(house) : null;
  for (let i = 0; i < n; i++) {
    if (house && casPayLeft(house, day) <= 0) break; // 莊家今天賠付的額度用完了：剩下的包明天再開
    if (w.pk.left - cut > 0) w.pk.left--; else w.tickets--;
    w.pk.opened++;
    const d = casPackDraw(casPackCapped(house, day) ? 3 : 5); // 全館今天大禮包付出到上限了：只發 1～3 星
    if (dcap != null && d.chips > dcap) d.chips = dcap; // 莊家手頭緊：壹包最多賠這麼多（五星億萬大禮包縮水）
    w.chips += d.chips;
    casHouseMove(house, "pack", -d.chips);
    if (house) { casPayAdd(house, day, d.chips); casPackAdd(house, day, d.chips); }
    if (d.stars === 5) w.st.star5++;
    packs.push(d);
  }
  if (!packs.length) return { ok: false, reason: CAS_TEXT.payCapDone };
  w.st.chipsMax = Math.max(w.st.chipsMax, w.chips);
  casWkPacks(w, packs);
  return { ok: true, packs, total: packs.reduce((s, p) => s + p.chips, 0), left: casPacksLeft(w), ach: casAchCheck(w, day) };
}

// ---------- 餐車 ----------
// pick：餐點的號碼（1–9）或 id。吃東西有機會抽到券（要先開過今天的大禮包）
// 吃東西的效果（翊文 11-09：「買賭場裡吃的東西應該也要可以加一些心情之類的效果」）：心情、理智，一天有上限。
// P 是這位參觀者（沒有、自由模式就沒有效果）。燈熄了的時候不加理智。回傳 { mood, san, full（今天的份吃完了） }
// 這樣東西吃下去其實是哪壹樣（零食會變成烤雞，舊的梗）：菜單上的數字要跟實際加的壹樣
export const casFoodOf = it => (it && it.redirect ? CAS_MENU.find(x => x.id === it.redirect) || it : it);
// 這樣東西的效果說明，遊戲和 Discord 都用這壹份，不要各自組字（翊文 11-09：屬性不要寫錯）。
// showSan：Discord 的頻道裡不放理智，傳 false。test/casino/casino.test.cjs 會實際買過每壹樣，比對這裡寫的和真的加的
export function casFoodWords(it, showSan = true) {
  const f = casFoodOf(it);
  return [f && f.mood ? `心情 +${f.mood}` : "", showSan && f && f.san ? `理智 +${f.san}` : ""].filter(Boolean);
}
// 今天還能靠吃東西加幾點心情
export const casFoodLeft = (w, day) => Math.max(0, NUM.casino.foodCap.mood - (w.food && w.food.day === day ? w.food.mood : 0));
export function casFoodEffect(w, it, P, day) {
  const none = { mood: 0, san: 0, full: false };
  if (!it || (!it.mood && !it.san) || !P || isFree(P)) return none;
  const C = NUM.casino.foodCap;
  if (!w.food || w.food.day !== day) w.food = { day, mood: 0, san: 0 };
  const hh = limitedHome(P); // 限定帽子（廚師帽、金瓜子項鍊）：吃的心情多壹點、理智的每天上限多壹點（心情的每天上限不變）
  const moodRoom = Math.min(C.mood - w.food.mood, 99 - (P.mood || 0)), mood = Math.max(0, Math.min((it.mood || 0) + (it.mood && hh.foodMood ? hh.foodMood : 0), moodRoom));
  const want = P.dark ? 0 : Math.max(0, Math.min(it.san || 0, C.san + (hh.foodSan || 0) - w.food.san));
  const san = want ? gainSan(P, want) : 0;
  if (mood) P.mood = clampN((P.mood || 0) + mood, 0, 99);
  w.food.mood += mood; w.food.san += san;
  return { mood, san, full: !mood && !san };
}
export function casBuy(w, house, pick, day, name = CAS_TEXT.dealer, P = null) {
  let it = CAS_MENU.find(x => x.n === +pick || x.id === pick);
  if (!it) return { ok: false, reason: "餐車沒有這個" };
  const lines = [casFill(CAS_TEXT.dinerHello, { name })];
  const opened = w.pk.opened > 0;
  if (it.ticket && !opened) return { ok: false, reason: CAS_TEXT.dinerNeedPack };
  if (it.redirect) { // 舊的：點零食，其實想買烤雞肉串（彈力球理論）
    lines.push(CAS_TEXT.snackA, CAS_TEXT.snackB, CAS_TEXT.snackC);
    it = CAS_MENU.find(x => x.id === it.redirect);
  }
  if (w.chips < it.price) return { ok: false, reason: casFill(CAS_TEXT.dinerBroke, { chips: casNum(w.chips) }) };
  w.chips -= it.price;
  casHouseMove(house, "food", it.price);
  casInUsed(w, house, "food", day); // 館內股票：今天有這個人吃過餐車
  casInSpent(w, house, "food", day, it.price); // 營收：花的錢（每人每天封頂，決定 0087）
  casCount(house, "food");
  lines.push(it.line || "");
  let gotTickets = 0;
  const food = casFoodEffect(w, it, P, day);
  // 買完要說恢復了多少（翊文 11-09：「吃餐車恢復的心情應該也要再買之後說壹下」）
  if (food.mood || food.san) lines.push([food.mood ? casFill(food.mood < (it.mood || 0) ? CAS_TEXT.foodCut : CAS_TEXT.foodMood, { n: food.mood, now: P.mood, want: it.mood }) : "", food.san ? `理智 +${food.san}` : ""].filter(Boolean).join("，"));
  else if (food.full) lines.push(CAS_TEXT.foodFull);
  else if ((it.mood || it.san) && (!P || isFree(P))) lines.push(CAS_TEXT.foodNoVisitor);
  if (it.special === "sushi") lines.push(CAS_TEXT.sushiLine);
  if (it.ticket) {
    w.tickets += it.ticket; gotTickets = it.ticket;
    if (it.ticket === 11 && RNG() * 100 > 60) lines.push(...CAS_TEXT.seaHero); // 舊的：買 11 抽券，四成機率海超人出來說話
  } else {
    w.meals[it.id] = (w.meals[it.id] || 0) + 1;
    casWkMeal(w, it.id);
    if (CAS_PROPS[it.id]) casAddProp(w, it.id, day);
    if (opened) {
      if (RNG() * 100 < it.odds) { w.tickets += 3; gotTickets = 3; lines.push(casFill(CAS_TEXT.dinerWon, { p: it.odds, n: 3 })); }
      else lines.push(casFill(CAS_TEXT.dinerOdds, { p: it.odds }));
    }
  }
  lines.push(CAS_TEXT.dinerThanks);
  return { ok: true, item: it.id, price: it.price, lines: lines.filter(Boolean), tickets: gotTickets, ach: casAchCheck(w, day), mood: food.mood, san: food.san };
}
// 贏一把：有機率多一張券（舊的 rottery(20)；要先開過今天的大禮包）。
// 機率照下的注（決定 0070）：券的期望值是注的 packWinEvPct %，最多 packWinOdds %。舊的不管注多少都是 20%，下 100 贏了也有 34 萬的期望值
export const casWinOdds = bet => Math.min(NUM.casino.packWinOdds, Math.max(0, +bet || 0) * NUM.casino.packWinEvPct / casPackEV());
export function casWinTicket(w, bet) {
  if (w.pk.opened < 1) return false;
  if (!(RNG() * 100 < casWinOdds(bet))) return false;
  w.tickets += 1;
  return true;
}

// ---------- 籌碼換小獎：每週有上限，只換壹點點 ----------
export const casExchangeItem = id => NUM.casino.exchange.find(x => x.id === id) || null;
// 換小獎累計：{ 項目 id: { n 換了幾次, chips 花了多少籌碼 } }；壞的丟掉、只收有的項目
export function casExTotFix(t) {
  const out = {};
  if (casIsObj(t)) for (const x of NUM.casino.exchange) if (casIsObj(t[x.id])) out[x.id] = { n: Math.max(0, Math.floor(casNz(t[x.id].n))), chips: Math.max(0, Math.floor(casNz(t[x.id].chips))) };
  return out;
}
export function casExchangeLeft(w, id) { const it = casExchangeItem(id); return it ? Math.max(0, it.perWeek - casNz(w.ex.n[id])) : 0; }
// 任務清單的「換小獎」：這週一共還能換幾次；can＝手上的籌碼換得起其中壹樣（換不起就不算「還沒做」）
export const casSwapTodo = w => { const rows = NUM.casino.exchange.filter(x => casExchangeLeft(w, x.id) > 0); return { left: rows.reduce((n, x) => n + casExchangeLeft(w, x.id), 0), can: rows.some(x => w.chips >= x.chips) }; };
// P：挑戰模式的參觀者（獎勵放在博物館）。回傳 { ok, reward } ；有給 P 才會真的把獎勵放進去
export function casExchange(w, id, P) {
  const it = casExchangeItem(id);
  if (!it) return { ok: false, reason: "沒有這樣東西" };
  if (!P || isFree(P)) return { ok: false, reason: "要用挑戰模式的參觀者進館，才能換" };
  if (casExchangeLeft(w, id) < 1) return { ok: false, reason: "這週換完了（每週壹到週一 05:00 重算）" };
  if (w.chips < it.chips) return { ok: false, reason: `籌碼不夠（要 ${casNum(it.chips)}）` };
  casBurn(w, "exchange", it.chips); // 唯一消失籌碼的地方
  w.ex.n[id] = casNz(w.ex.n[id]) + 1;
  const tot = (w.exTot = casExTotFix(w.exTot))[id] || (w.exTot[id] = { n: 0, chips: 0 }); tot.n++; tot.chips += it.chips;
  casGiveReward(P, it.reward);
  return { ok: true, reward: it.reward, left: casExchangeLeft(w, id) };
}
export function casGiveReward(P, r) {
  if (r.insp) P.insp = (P.insp || 0) + r.insp;
  if (r.bag && STORY_ITEMS[r.bag]) { const S = storyState(P); S.bag[r.bag] = (S.bag[r.bag] || 0) + 1; }
}

// ---------- 稱號、展廳的紀念品 ----------
export function casSetTitle(w, P, id) {
  if (id != null && !(w.ach[id] && casAchInfo(w, id))) return { ok: false, reason: "還沒有這個成就" };
  w.title = id || null;
  if (P && !isFree(P)) P.casinoTitle = w.title ? { id: w.title, name: casAchInfo(w, w.title).name } : null;
  return { ok: true, title: w.title };
}
export function casHang(w, P, id, on) {
  if (!P || isFree(P)) return { ok: false, reason: "要用挑戰模式的參觀者進館，才能掛在展廳" };
  const info = casPropInfo(w, id);
  if (!info || !w.props[id]) return { ok: false, reason: "你沒有這件東西" };
  const cur = w.hung.filter(x => casPropInfo(w, x) && w.props[x]);
  const i = cur.indexOf(id);
  if (on && i < 0) {
    if (cur.length >= NUM.casino.hangMax) return { ok: false, reason: `展廳最多掛 ${NUM.casino.hangMax} 件，先拿下壹件` };
    cur.push(id);
  } else if (!on && i >= 0) cur.splice(i, 1);
  w.hung = cur;
  P.hallSouvenirs = cur.map(x => ({ id: x, name: casPropInfo(w, x).name }));
  return { ok: true, hung: cur };
}

// 給別人看的（cleanHallView 用）：展廳上的紀念品、稱號。存檔是玩家自己寫得動的，所以只收清單上的 id；舊資料的紀念品只收短短的純文字名字
export function casCleanSouvenirs(list) {
  const out = [];
  for (const x of Array.isArray(list) ? list : []) {
    if (!x || typeof x.id !== "string" || x.id.length > 40 || out.length >= NUM.casino.hangMax) continue;
    if (CAS_PROPS[x.id]) out.push({ id: x.id, name: CAS_PROPS[x.id].name, desc: CAS_PROPS[x.id].desc, old: false });
    else if (casIsWkId(x.id) && typeof x.name === "string" && casShortName(x.name)) out.push({ id: x.id, name: casShortName(x.name), desc: "", old: false });
    else if (/^old:p:[0-9a-z]+$/.test(x.id) && typeof x.name === "string" && casShortName(x.name)) out.push({ id: x.id, name: casShortName(x.name), desc: "", old: true });
  }
  return out;
}
export function casCleanTitle(t) {
  if (!t || typeof t !== "object" || typeof t.id !== "string") return null;
  const a = CAS_ACH.find(x => x.id === t.id);
  if (a) return { id: a.id, name: a.name };
  if ((/^old:a:[0-9a-z]+$/.test(t.id) || CAS_NPC_ACH.test(t.id) || /^wk:\d{4}-W\d{2}$/.test(t.id)) && typeof t.name === "string" && casShortName(t.name)) return { id: t.id, name: casShortName(t.name) };
  return null;
}

// ---------- 舊資料認領（casinoLegacy/{小寫 email}；翊文之後放，不在 repo） ----------
// 資料庫裡的樣子：{ chips: 數字, achievements: ["名字", …], properties: ["名字" 或 { name, n }, …], claimedBy?: uid }
export function casLegacyClean(doc) {
  if (!casIsObj(doc)) return null;
  const chips = Math.max(0, Math.min(1e12, Math.floor(casNz(doc.chips))));
  const list = x => (Array.isArray(x) ? x : casIsObj(x) ? Object.values(x) : []).slice(0, 80);
  const ach = [...new Set(list(doc.achievements).map(a => casShortName(casIsObj(a) ? a.name : a)).filter(Boolean))];
  const props = list(doc.properties).map(p => ({ name: casShortName(casIsObj(p) ? p.name : p), n: casIsObj(p) ? Math.max(1, Math.min(99, Math.floor(casNz(p.n, 1)))) : 1 })).filter(p => p.name);
  if (!chips && !ach.length && !props.length) return null;
  return { chips, ach, props };
}
// 看得到的（還沒領、可以領）：回傳給畫面的卡片內容，沒有就 null
export function casLegacyPeek(w, doc) {
  if (w.legacy) return null;
  if (casIsObj(doc) && doc.claimedBy) return null;
  return casLegacyClean(doc);
}
export function casLegacyClaim(w, doc, uid, day) {
  if (w.legacy) return { ok: false, reason: "已經認領過了" };
  if (casIsObj(doc) && doc.claimedBy && doc.claimedBy !== uid) return { ok: false, reason: "這份已經被領走了" };
  if (casIsObj(doc) && doc.claimedBy) return { ok: false, reason: "已經認領過了" };
  const c = casLegacyClean(doc);
  if (!c) return { ok: false, reason: "沒有舊的資料" };
  casMint(w, "legacy", c.chips);
  w.st.chipsMax = Math.max(w.st.chipsMax, w.chips);
  for (const name of c.ach) { const id = casLegacyId("a", name); if (!w.ach[id]) w.ach[id] = { d: day, name }; }
  for (const p of c.props) { const id = casLegacyId("p", p.name); for (let i = 0; i < p.n; i++) casAddProp(w, id, day, p.name); }
  w.legacy = { at: day };
  return { ok: true, chips: c.chips, ach: c.ach.length, props: c.props.reduce((s, p) => s + p.n, 0), mark: { claimedBy: uid, claimedDay: day } };
}

// ---------- 單人的每一步（Functions 的 casino 做的事） ----------
// 都是：傳進整個狀態、改它、回傳 { ok, ... }；不 ok 的什麼都沒改。round 是資料庫裡的一局（沒有就 null）
// ctx：{ w, house, round, P（挑戰模式的參觀者，沒有就 null）, day, id（新的一局的號碼）, deck（測試用，沒給就洗新的） }
export function casStepDeal(ctx, text) {
  const { w, house, round, P, day } = ctx;
  if (w.tablePid) return { ok: false, reason: "你還坐在牌桌上，先離桌" };
  if (round && round.state === "playing") return { ok: false, reason: "還有壹手沒打完" };
  const left = casPayLeft(house, day), top = Math.min(casBetMax(house), left === Infinity ? Infinity : Math.floor(left / NUM.casino.risk.betMult));
  if (left <= 0 || top < NUM.casino.minBet) return { ok: false, gag: true, reason: CAS_TEXT.payCapDone };
  const chk = casBetCheck(text, w.chips, top);
  if (!chk.ok) return { ok: false, gag: true, reason: left !== Infinity && top < casBetMax(house) && /最多/.test(chk.line) ? casFill(CAS_TEXT.payCapBet, { max: casNum(top) }) : chk.line };
  const san = P && Number.isFinite(P.sanity) && !isFree(P) ? P.sanity : 99;
  const allin = chk.bet === w.chips; // 全部的籌碼都壓上去
  w.chips -= chk.bet;
  const r = casNewRound({ id: ctx.id, bet: chk.bet, bonusPct: casBonusPct(P), san, deck: ctx.deck || casShuffle() });
  r.allin = allin;
  ctx.round = r;
  return casAfterMove(ctx);
}
export function casStepHit(ctx, seq) {
  if (!ctx.round) return { ok: false, reason: "還沒開始發牌" };
  const m = casHit(ctx.round, seq);
  return m.ok ? casAfterMove(ctx) : m;
}
export function casStepStand(ctx, seq) {
  if (!ctx.round) return { ok: false, reason: "還沒開始發牌" };
  const m = casStand(ctx.round, seq);
  return m.ok ? casAfterMove(ctx) : m;
}
export function casStepSplit(ctx, seq) {
  const { w, house, round: r, day } = ctx;
  if (!r) return { ok: false, reason: "還沒開始發牌" };
  if (r.state !== "playing") return { ok: false, reason: "這壹手已經打完了" };
  if (seq !== r.seq) return { ok: false, reason: "畫面不是最新的，再看壹下" };
  if (!casSplitOk(r, "player", w, house, day, casRoundView(r, ctx.viewer || "").player.cards)) return { ok: false, reason: "這手不能拆" };
  r.seq++;
  if (!casPair(r.player)) { r.noSplit = true; return { ok: false, reason: "看錯了", keep: true }; } // 看起來是一對、其實不是（決定 0307）：不扣籌碼。keep＝沒成，但這件事要記下來
  w.chips -= r.bet;
  if (casPlay(r, "player", r.deck, "split")) casFinish(r);
  return casAfterMove(ctx);
}
function casAfterMove(ctx) {
  const { w, house, round, day } = ctx;
  let settle = null, ticket = false;
  if (round.state === "done") {
    settle = casSettle(w, house, round, { day, withOthers: false });
    if (settle.ok && ctx.P) { // 連贏心情（決定 0049）：只有單人，只在這一手第一次結算時算（round.settled 擋重複）
      const sk = casSkStep(w, ctx.P, round.out.kind, day);
      settle.streak = sk.lines;
      if (sk.changed) ctx.saveDirty = true; // 心情、理智寫進存檔，同一個交易
    }
    ticket = settle.ok && !!round.out && casWinTickets(w, round);
  }
  const view = casRoundView(round, ctx.viewer || "");
  if (round.state === "playing" && casSplitOk(round, "player", w, house, day, view.player.cards)) view.canSplit = true;
  return { ok: true, round, view, settle, ticket };
}

// ---------- 每週收藏（決定 0042；規則在 casino/week.js，這裡接劇情的週和存檔） ----------
// lib：storyLibrary 整理過的（網頁從 STORY_LIB 拿，Functions 從打包進去的 casino_week_data.js 拿）。label：2026-W46；fb：指定用哪個備用週（不給就照週數輪）
// 回傳這週的收藏內容（casWeekDef），沒有就 null。比 NUM.story.startWeek 早的週沒有
export function casWkDefFor(lib, label, fb) {
  const monday = isoMonday(label);
  if (!monday || !lib || label < NUM.story.startWeek) return null;
  const pack = storyPackFor(lib, label, fb);
  return pack ? casWeekDef(pack.src, label, monday) : null;
}
// 領集滿的週章（伺服器寫存檔，只領一次）。label 可以是這週，或以前還沒領的週。P：挑戰模式的參觀者
export function casWkClaim(w, P, label, day) {
  if (!P || isFree(P)) return { ok: false, reason: "要用挑戰模式的參觀者進館，才領得到週章" };
  const ent = w.wk && w.wk.week === label ? w.wk : w.wkLog && w.wkLog[label];
  if (!ent || !ent.done) return { ok: false, reason: "這週的收藏還沒集滿" };
  if (ent.claimed) return { ok: false, reason: "領過了" };
  ent.claimed = day;
  const S = storyState(P), r = { stamps: NUM.casino.week.stamp };
  S.stamps += r.stamps;
  if (!S.cas || typeof S.cas !== "object" || Array.isArray(S.cas)) S.cas = {};
  S.cas[label] = day;
  S.log.push({ d: day, what: `${label}/casino`, r: rewardText(r) });
  if (S.log.length > 100) S.log = S.log.slice(-100);
  return { ok: true, reward: r, week: label };
}

// ---------- 畫面要的錢包摘要 ----------
export function casWalletView(w, day, house) {
  const C = NUM.casino;
  return {
    foodMoodLeft: Math.max(0, NUM.casino.foodCap.mood - (w.food && w.food.day === day ? w.food.mood : 0)), foodSanLeft: Math.max(0, NUM.casino.foodCap.san - (w.food && w.food.day === day ? w.food.san : 0)),
    chips: w.chips, tickets: w.tickets, packsToday: w.pk.left, packsLeft: casPacksLeft(w), packCut: house ? casPackCut(house) : 0, packCapped: casPackCapped(house, day), opened: w.pk.opened,
    canRelief: casCanRelief(w), loan: casLoanView(w, day), work: casWorkView(w), mustWork: casMustWork(w),
    ex: C.exchange.map(x => ({ id: x.id, chips: x.chips, perWeek: x.perWeek, left: casExchangeLeft(w, x.id) })),
    ach: Object.keys(w.ach).map(id => Object.assign({ d: w.ach[id].d }, casAchInfo(w, id))).filter(a => a.name),
    props: Object.keys(w.props).map(id => Object.assign({ n: w.props[id].n, d: w.props[id].d, hung: w.hung.includes(id) }, casPropInfo(w, id))).filter(p => p.name),
    title: w.title, hungMax: C.hangMax, legacy: !!w.legacy, tablePid: w.tablePid || null,
    st: Object.assign({}, w.st),
  };
}
