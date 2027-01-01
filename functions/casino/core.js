import "../options.js"; // 地區、initializeApp：一定要最先（見 options.js）
// ================================================================
//  Hamachi 賭場（決定 0040）：單人 21 點、籌碼錢包、大禮包、餐車、救濟、換小獎、成就和財產、舊資料認領。
//  規則在 shared/casino/core.js、shared/casino/wallet.js；這個檔只管讀寫，每一步都是 Firestore 交易。
//  放哪裡（都只有 Functions 碰得到，firestore.rules 沒開放）：
//    casinoWallets/{uid}   籌碼錢包（data：JSON 字串）
//    casinoRounds/{uid}    現在這一手：洗好的牌、莊家的底牌都在裡面（畫面只拿到看得到的）
//    casinoHouse/main      莊家的錢（大家共用）
//    casinoLegacy/{小寫 email}   舊 Discord 21 點的籌碼、成就、財產，翊文之後放；認領後標 claimedBy
//  拚經濟（決定 0052）：act econ，全館共用的莊家跟著拚，一人一天 3 次（shared/casino/econ.js）。
//  實況和斗內（決定 0053）：act live（看）、liveOn（開播）、liveOff（下播）、donate（斗內）。規則在 shared/casino/live.js（純函式，之後 Discord 也用）。
//    casinoLive/main   現在的實況主和最近一則感謝（data：JSON 字串）。開播、下播、斗內都在同一個 Firestore 交易裡改；斗內同時改兩邊的錢包（不經過莊家），實況主還沒有錢包就當場補開場籌碼再加
//    /casinoLive（Realtime Database）  同一份的公開鏡像（只有暱稱和 uid，館友讀得到），交易成功之後寫；用 seq 擋掉晚到的舊資料。畫面聽這裡，跳「感謝」和大廳的「正在實況」
//  每週收藏（決定 0042）：每一步結束（shape）叫 casWkSync，在同一個交易裡看統計夠了沒、發收藏品；週章和故事要按「領」（wkclaim，伺服器寫存檔）。
//    這週的內容從 shared/casino_week_data.js 來（tools/release/copy_shared.cjs 部署前把 content/weeks 的 casino 打包進去）。
//  Yuga Bot 日報（11-13）：act report。每天第一個來問的人觸發壹次「全館快照」（一致讀取所有錢包、莊家、打到一半的注），存 casinoReport/{day}（data：JSON），跟上一份相減就是那段時間的帳。
//    錢包的 led、莊家的 led 記了每一條憑空、消失、莊家進出的路（shared/casino/book.js）；快照加起來對不上開場就 console.error（守恆壞了）
//  牌用 crypto 的亂數洗（不用種子：種子猜得到的話，看得到的牌就推得出底牌）。
//  連贏心情（決定 0049）：結算的同一個交易裡，心情寫進存檔（deal、hit、stand 都讀存檔）。
//  改到存檔的（換小獎的靈感、稱號、掛紀念品）：同一個交易寫存檔（rev 加一），交易成功才通知 save_changed。
// ================================================================
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { randomInt } from "node:crypto";
import { NUM } from "../shared/core/config.js"; // 11-15：日報用到 NUM.casino.world.start 卻沒 import，11-15 起日報都產生失敗（ReferenceError）
import { casNum, casRoundView, casStake } from "../shared/casino/core.js";
import { casPoolDay, casPoolEnsure, casPoolTake, casPoolView, casNetShift, casNetShiftV2, casNetWorth, CAS_NET_V } from "../shared/bank/core.js";
import { casAchCheck, casCultureFund, casBuy, casEventPacks, casExchange, casHang, casHouseFix, casHouseLines, casLegacyClaim, casLegacyPeek, casOpenPacks, casPacksLeft, casSwapTodo, casBorrow, casRelief, casLoanTakeNotes, casSignWeekChips, casTaskChips, casTaskDays, casTaskMiles, casTaskSeen, casThemeAch, casSetTitle, casStepDeal, casStepHit, casStepSplit, casStepStand, casSplitOk, casWalletFix, casWalletView, casWkClaim, casWkDefFor } from "../shared/casino/wallet.js";
import { casCfMark, casCfStart, casCfView } from "../shared/casino/cashflow.js";
import { casNetMark, casNetView } from "../shared/bank/net_hist.js";
import { casCultureGift, casGiftWho, casRepay, casRepayPart, casLoanSplit, casLoanToHouse, casWorkStart, casWorkCheer, casWorkEnd, casWorkView, casMustWork, casWorkMeet, casWorkPublic } from "../shared/bank/loan.js";
import { CAS_LIVE, CAS_TEXT } from "../shared/casino/text.js";
import { casWkSync, casWkView } from "../shared/casino/week.js";
import { casPassView } from "../shared/casino/pass_view.js";
import { casWheelInfo, casWheelSpin } from "../shared/casino/wheel.js";
import { casHInplay } from "../shared/casino/holdem.js";
import { casRaceInplay } from "../shared/casino/race_room.js";
import { casMiscountInfo, casMiscountSpin } from "../shared/casino/miscount.js";
import { titlePublish } from "../shared/core/titles.js";
import { casCellarDive, casCoopGift } from "../shared/casino/find.js";
import { sceneOf } from "../coop/scenes.js";
import { casBookDiff, casBookGap, casBookOpening, casBookOpeningNext, casBookSnap } from "../shared/casino/book.js";
import { CAS_FLOW_UNIT, casBooksView, casFlowHub, casFlowLed0, casReportView } from "../shared/casino/report.js";
import { casGdpHistAdd, casGdpExt, casGdpIndex, casGdpOf, casGdpPend } from "../shared/casino/gdp.js";
import { ECONOMY } from "../shared/economy_data.js";
import { DAY_DATA } from "../shared/day_data.js";
import { casTicketClaimKeys } from "../shared/casino/ticket.js";
import { casJobChips } from "../shared/casino/job.js";
import { casEconLeft, casEconPlay, casEconView, casPolicyView } from "../shared/casino/econ.js";
import { casEconCardView, casEconCards, casEconMore, casEconRes, casEconStart, casEconStop } from "../shared/casino/econ_card.js";
import { casBondBuy, casBondRedeem, casBondSettle, casBondTakeNotes, casBondView } from "../shared/bank/bond.js";
import { casLevClose, casLevCreditAdd, casLevOpen, casLevPidNo, casLevSet, casLevSweep, casLevTakeNotes, casStockLevView, casTradeView } from "../shared/stock/lev.js";
import { casNpcHoldStep } from "../shared/stock/npc_hold.js";
import { casNpcFundRun, casNpcFundStep } from "../shared/casino/npc_fund.js";
import { casStkPack, casStkUnpack } from "../shared/stock/pack.js";
import { casArtSecret } from "../shared/casino/art.js";
import { npcCounters, npcPublic } from "../shared/npc/core.js";
import { ECON_EVENTS, FEST_DAYS, NPC_DAYS } from "../shared/npc_data.js";
import { casEconActive, casEconRun, casEconUpcoming, casUpcoming } from "../shared/world/econ_events.js";
import { NPC_LIST } from "../shared/npc_list_data.js";
import { npcCasAway, npcCasRich } from "../shared/casino/npc.js";
import { npcCardView } from "../shared/npc/card.js";
import { npcRelKind, npcRelView } from "../shared/social/npcrel.js";
import { nwSanPublic, whCard, whCrowdMood, whMoodPublic, wmWriteVisit, wtAdvance, wtCard } from "../shared/world/core.js";
import { gsAdvance, gsBuy, gsCancel, gsIs, gsLetter, gsOrder, gsSell, gsSync, gsView } from "../shared/stock/grp.js";
import { casSellForDebt } from "../shared/bank/debt.js";
import { casCopyLeadMark, casCopySnap, casCopyTouch } from "../shared/casino/copy.js";
import { casFundNavMark } from "../shared/casino/fund_nav.js";
import { casPedBuy, casPedView } from "../shared/casino/peddler.js";
import { casMetaBuy, casMetaShop } from "../shared/casino/holdem_meta.js";
import { casRingBuy, casRingView, casRingWear, casTruckBuy, casTruckView } from "../shared/casino/truck_items.js";
import { casFxApply, casFxChart, casFxCancel, casFxClose, casFxOpen, casFxOrder, casFxSweep, casFxTakeNotes, casFxView } from "../shared/stock/fx_trade.js";
import { stocksFx } from "../stock/fx.js";
import { casFxmCancel, casFxmClose, casFxmOpen, casFxmOrder, casFxmSet, casFxmSwap, casFxmTakeNotes, casFxmView, casFxmXfer } from "../shared/stock/fxm.js";
import { casFxmSweep } from "../shared/stock/fxm_sweep.js";
import { casFxaCancel, casFxaOrder, casFxaSwap, casFxaSweep, casFxaTakeNotes, casFxaView } from "../shared/stock/fxa.js";
import { casFxaOn } from "../shared/stock/fxa_wallet.js";
import { casHoldNow, casStockUsOld } from "../shared/stock/fxa_keep.js";
import { casMfTouch } from "../shared/bank/house_fund.js";
import { gsOhlcPrep, ohlcRead, oldDays } from "../stock/archive.js";
import { stockSplitHist } from "../shared/stock/daily.js";
import { casRiskSet } from "../shared/casino/risk.js";
import { casAdvisorExtend, casAdvisorLetter } from "../shared/bank/advisor.js";
import { MAIL_DAYS } from "../shared/social/mailbox.js";
import { casNpcExt, casNpcLive, casNpcSpend, casNpcTakeReviews, casReviewsFix, casReviewsMerge, casReviewsPick, hallFeed, npcPresence } from "../shared/npc/spend.js";
import { casInvestPublic, casInvestRun } from "../shared/bank/invest.js";
import { IN_IDS, casInBuy, casInFestUp, casInRoll, casInSecret, casInSeen, casInSell, casInUsed } from "../shared/stock/in.js";
import { STOCK_IDS, casStockBuy, casStockBuyAmt, casStockSellAmt, casStockHouseFix, casStockCancel, casStockFreshN, casStockMatch, casStockOrder, casStockPegSync, stLetter, casStockReals, casStockRoll, casStockSetDiv, casStockSetReal, casStockSeen, casStockSell, casStockTakeNotes, casStockTwApply, casStockTwSettle, casStockUsApply, casStockUsSettle, casStockViewAll } from "../shared/stock/out.js";
import { casBankAccrue, casBankHall, casBankBreak, casBankPut, casBankTake, casBankTakeNotes, casBankTerm, casBankView } from "../shared/bank/core.js";
import { liveDonate, liveFix, liveMyView, liveNode, liveStart, liveStop, liveView } from "../shared/casino/live.js";
import { eventLive, eventsFromWeeks } from "../shared/story/events.js";
import { storyAct } from "../shared/story/core.js";
import { EVENT_WEEKS } from "../shared/events_data.js";
import { CAS_WEEK_LIB } from "../shared/casino_week_data.js";
import { copyKeepHidden, setRng, taipeiDay } from "../shared/core/logic.js";
import { giftEvent, seaDay } from "../coop/gift.js";
import { inbox, needMember, newId, now, rtdb, statusOf } from "../coop/party.js";
import { TW_NAMES, TW_SYMBOLS, stocksTw, twSecret, twStale } from "../stock/tw.js";
import { US_NAMES, US_SYMBOLS, stocksUs, usStale } from "../stock/us.js";
import { bothQuotes } from "../stock/quote_read.js";
import { stocksDiv } from "../stock/div.js";
import { outDonate, outHouse, outLiveOn } from "../discord/out.js";
import { markAct, readActDays, readActs } from "./task_act.js";
import { chatPartners, giverLogAdd, giverLogFix, giverRun, travelerOffers } from "../shared/social/giver.js";
// 今天的政策卡：排程寫在 dN.json 的 policy（決定 0200，copy_shared 打包進 DAY_DATA）；沒寫或不合格就用常備卡（casEconCards 自己退回）
const dayCards = day => casEconCards(day, DAY_DATA[day] && DAY_DATA[day].policy);

export const cryptoRng = () => randomInt(0, 0x100000000) / 0x100000000;
const db = () => getFirestore();
// 現在坐在德州桌（換戒指手錶時，才需要提醒下一手才換）
const atHoldem = async uid => { const at = (await rtdb().ref(`partyOf/${uid}`).get()).val(); return !!at && (await db().doc(`casinoHoldem/${at}`).get()).exists; };
const walletRef = uid => db().doc(`casinoWallets/${uid}`);
const roundRef = uid => db().doc(`casinoRounds/${uid}`);
const houseRef = () => db().doc("casinoHouse/main");
const legacyRef = email => db().doc(`casinoLegacy/${email}`);
const saveRef = uid => db().doc(`saves/${uid}`);
const parse = s => (s.exists ? JSON.parse(s.data().data) : null);
const netChg = ctx => ({ v: CAS_NET_V, by: casNetShiftV2(ctx.w, ctx.house), jump: casNetShift(ctx.w, ctx.house) }); // 淨值算法換版（決定 0214、0232）
const put = (tx, ref, obj) => tx.set(ref, { data: JSON.stringify(obj), updatedAt: FieldValue.serverTimestamp() });
const emailOf = req => String((req.auth && req.auth.token && req.auth.token.email) || "").toLowerCase();

// 一個交易：讀錢包、這一手、莊家（要的話還有存檔、舊資料）→ fn(ctx) → 寫回
// fn 回傳 { ok: false, ... }：什麼都不寫，原樣回給畫面（不是錯誤：荷官的話也是這樣回）
// fn 回傳 { ok: true, ... }：ctx.round 有改（ctx.roundDirty）就寫；錢包、莊家一定寫；ctx.saveDirty 就寫存檔
// 核心吃 { uid, nick } 和 email（只有認領舊資料用）：遊戲（casino 這個 Function）和 Discord（functions/discord/play.js）各包一層，規則只有這壹份
// 大廳要的「現在展廳有誰」和最近的評價（peek 回給畫面；只讀，不結算）。now { hall 展廳現在有幾位 NPC、names 他們的名字、around 現在在館裡的 NPC 共幾位 }、reviews 最近的評價（新的在前，最多 20 則 { who, text, stars, at, day }）。
// 各家店現在幾位 NPC 不給（那是今天的人數，會洩漏明天的跳空）；還沒結算的（到了、還沒有人碰莊家文件）評價也在 reviews 裡補上
async function npcNowView(h) {
  try {
    const t = now(), day = taipeiDay(t), sec = await twSecret(), counters = npcCounters(h && h.npcc);
    const p = npcPresence(day, t, sec, NPC_LIST, counters, npcCasAway(h || {}, t), whCrowdMood(h, day)); // 被館友邀去賭場的不算在展廳（決定 0080）
    const house = { reviews: h && Array.isArray(h.reviews) ? h.reviews.slice() : [], npcLive: h ? JSON.parse(JSON.stringify(h.npcLive || null)) : null, world: h ? h.world : 0, econ: h && h.econ, led: {}, budget: 0, bankroll: 0, museum: 0 };
    casNpcLive(house, day, t, sec, NPC_LIST, counters); // 複本上算：已經到、還沒寫進莊家文件的評價補進來（不寫回去、不動錢）
    return { now: { hall: p.hall, names: p.names, around: p.around, named: { hall: p.hall, names: p.names, ids: p.ids }, casino: p.casino, crowd: p.crowd, total: p.hall + p.crowd.n, rooms: p.rooms, shops: p.shops }, reviews: casReviewsFix(house).slice().reverse().map(r => ({ who: r.who, text: r.text, stars: r.stars, at: r.at, day: r.day })) };
  } catch (e) { console.warn("npcNowView", e && e.message); return { now: null, reviews: [] }; }
}
// 館友號碼（決定 0133）：加入順序（members 的 joinedAt 排第幾）；拿不到回 null（那次先不收）
async function memberRank(uid) {
  try { const m = await db().doc(`members/${uid}`).get(); const at = m.exists ? m.data().joinedAt : null; if (!at) return null; const c = await db().collection("members").where("joinedAt", "<=", at).count().get(); return c.data().count || null; } catch (e) { console.error("館友號碼：算不出來", e && e.message); return null; }
}
export async function playCore(me, email, opts, fn) {
  const t = now(), day = taipeiDay(t);
  let hb = null, ha = null; // 這個交易前後莊家的錢（Discord 第二步：破產、救回來的事件，交易成功之後才寫 outbox）
  const divDoc = await stocksDiv(); // 配股息：伺服器每小時抓的除息、配股事件（決定 0112）
  const fxDoc = await stocksFx(); // 外匯每分鐘的匯率（決定 0171）：掛在莊家上、不寫出去
  const q = await bothQuotes(stocksTw, stocksUs); // 台股、美股盤中（11-14，規劃 2.8d、2.8i）：伺服器每分鐘排程算好的價，交易外面讀（有快取）
  if (!q) throw new HttpsError("aborted", "伺服器忙，等壹下再試"); // 讀不到行情：整個動作不做、什麼都不存。要在任何寫入以前
  const { tw, us } = q;
  const sec = await twSecret(); // 祕密種子（stocksTwSecret/main，玩家讀不到）：館內五家店盤中曲線、畫的隨機走勢和贗品疑雲都用它
  casInSecret(sec); casArtSecret(sec);
  setRng(cryptoRng);
  const memberNo = opts.save && casGiftWho(me.nick) ? await memberRank(me.uid) : null; // 決定 0133：館友號碼（加入順序）只有被資助的人要，交易外面先算
  try {
    const out = await db().runTransaction(async tx => {
      const [ws, rs, hs] = await Promise.all([tx.get(walletRef(me.uid)), tx.get(roundRef(me.uid)), tx.get(houseRef())]);
      const ss = opts.save ? await tx.get(saveRef(me.uid)) : null;
      const ls = opts.legacy && email ? await tx.get(legacyRef(email)) : null;
      const alsoSnaps = opts.also ? await Promise.all(opts.also.map(a => tx.get(walletRef(a.uid)))) : []; // 基金（決定 0182）：持有人和帶單者兩個錢包同一個交易；讀都在寫之前
      const w = casWalletFix(parse(ws), day);
      casCfStart(w, day, t); // 收支紀錄（翊文 12-11）：下面每壹段結算完比壹次籌碼
      const evPacks = casEventPacks(w, eventsFromWeeks(EVENT_WEEKS), t); // 限時活動（casinoBoost）：伺服器的時間說了算
      if (w.tablePid && !(await tx.get(db().doc(`casinoTables/${w.tablePid}`))).exists) w.tablePid = null; // 那桌已經收了（隊伍解散）：不用再坐著
      const { house, reopen } = casHouseFix(parse(hs), day);
      casStkUnpack(house); // 打包存的每分鐘價要在任何掃描以前解開（決定 0251），不能刪
      const old = await oldDays(tx, db(), w, day, fxDoc, us); // 排隊單很久沒處理時要的舊日子（決定 0177；平常不多讀）
      casStockUsOld(house, old.us);
      casFxApply(house, old.fxDoc); // 外匯每分鐘的匯率：任何算錢的事以前先掛上（外資帳戶、美股美金要用，決定 0177）；也要在第一次 casLevSweep 之前，不然外匯部位會被當成休市、收盤平倉（12-04 美術統籌實測抓到）
      wtAdvance(house, day, t); // 集團之間的往來整天陸續發生（決定 0120）：補算到現在那壹格
      gsAdvance(house, day, t); // 世界集團的股票（決定 0121）：推到現在（換日、每週一的公司事件、每 15 分鐘的價）
      const gsDaily = await gsOhlcPrep(tx, db(), house); // 集團股走勢圖：昨天的開高低收（要在任何寫入之前讀）
      wmWriteVisit(house, day, NPC_LIST); // 景氣分市場（決定 0121）：每位 NPC 今天的來館倍率（行程用 npcCounters 看到）
      casCultureFund(w, house); // 新玩家的起始籌碼是文化部補助：第壹次碰到莊家時改記成已知世界出的（決定 0082）
      if (w.gs && w.gs.h && Object.keys(w.gs.h).length) { gsSync(w, house); casCfMark(w, "dividend", day, t); } // 集團股的股利、分割、配股：壹進來就補上，不用等人打開股票頁（下面寄信）
      casLoanToHouse(w, house); casCfMark(w, "loan_due", day, t); // 到期被直接扣掉的借款交給莊家（決定 0071）
      const bankEv = casBankAccrue(w, house, day); casCfMark(w, "bank_day", day, t); // Yuga Bot 銀行：換日補算活存利息、到期的定存（利息從莊家出，shared/bank/core.js）
      const bondEv = casBondSettle(w, house, day); casCfMark(w, "bond_due", day, t); // 館債：到期的還本金加利息（莊家不夠先由博物館資金墊，再不夠開憑證，shared/bank/bond.js）
      if ((bankEv && bankEv.back && bankEv.back.length) || (bondEv && bondEv.back && bondEv.back.length)) casLevCreditAdd(w, day); // 定存、館債準時到期：信用點 +1（壹天最多 1，規劃 2.8b、2.8j）
      casStockTwSettle(house, tw, day); // 換日以前先把上一天台股的收盤價套上去
      casStockUsSettle(house, us, day); // 美股也是（冬令收盤剛好是 05:00 換日那一刻，這裡補上最後一個價）
      casStockSetDiv(house, divDoc); // 除權息先放進莊家，下面的槓桿掃描才看得到（分割晚一步會被當成腰斬強平）
      casLevSweep(w, house, day, t); casCfMark(w, "auto_close", day, t); // 槓桿、放空、當沖（規劃 2.8j）：強平、昨天以前沒平的收盤平倉。要在換日調價、館內股換日、價位換比例「之前」，用的是昨天的價
      casStockRoll(house, day, {}, casStockReals(house, tw, us)); // 股票換日（照真實比例換價位、開盤拉回，規劃 2.8h）：台股、美股的漲跌都在盤中動完了，這裡只扣 drag（shared/stock/out.js）
      casStockTwApply(house, tw, day, t); // 台股現在這分鐘的價、開盤狀態（沒開盤的時間買賣、下單、取消都擋）
      casStockUsApply(house, us, day, t); // 美股一樣
      casFxSweep(w, house, day, t); // 外匯：排隊的單用下一分鐘的價成交、掛單碰到就成交（要在下面的 casLevSweep 之前）
      casFxmSweep(w, house, day, t); casCfMark(w, "fx_auto", day, t); // 外匯保證金帳戶（決定 0179）：排隊的單、掛單成交，壹分鐘壹分鐘看停損停利和強平
      casLevSweep(w, house, day, t); casCfMark(w, "auto_close", day, t); // 台股、美股現在這分鐘的狀態更新了（13:30 收盤了嗎、有沒有碰到強平）再掃壹次
      casInRoll(house, day, house.econ && house.econ.b, undefined, NPC_DAYS, { list: NPC_LIST, fest: FEST_DAYS, counters: npcCounters(house.npcc) }); // 館內五家店：今天的開盤價（昨天不同的人、景氣、隨機跳空）；同壹天只算壹次（shared/stock/in.js）
      casEconRun(house, day, ECON_EVENTS); // 劇情經濟事件（館債簽收窗口、畫價凍結、莊家提早還貸款；冪等，shared/world/econ_events.js）
      casNpcLive(house, day, t, sec, NPC_LIST, npcCounters(house.npcc)); casCfMark(w, "visit", day, t); // NPC 今天到了的那幾站：付門票、店裡花錢、展廳評價（惰性結算，冪等，shared/npc/spend.js）
      for (const o of casNpcHoldStep(house, NPC_LIST, day, t, sec)) if (o.err) console.warn("npcStock 跳過", o.npc, o.err); // 有名字的旅客用自己的存款買賣館內股（決定 0249；壹人壹天看壹次，shared/stock/npc_hold.js）
      for (const o of casNpcFundStep(house, NPC_LIST, day, t, sec)) if (o.err) console.warn("npcFund 跳過", o.npc, o.err); // 旅客用存款買賣基金（決定 0250，shared/casino/npc_fund.js）
      casInvestRun(house, casStockHouseFix(house), day, sec, house.econ && house.econ.b); // 館方投資海外（規劃 2.8f）：換日後第壹次、用今天的價；同壹天只跑壹次
      casStockSetReal(house, tw, us, day, Object.assign({}, TW_SYMBOLS, US_SYMBOLS), Object.assign({}, TW_NAMES, US_NAMES)); // 畫面要的真實代號、已經算進遊戲價的真實價（代號只在伺服器）
      casStockSetDiv(house, divDoc); // 除息、配股事件放進莊家（錢包領息在下面的 PegSync）
      casStockPegSync(w, house); casCfMark(w, "dividend", day, t); // 價位換成真實比例之後，這個錢包的持股照比例換股數、掛單取消
      casFxaSweep(w, house, day, t); casCfMark(w, "fx_auto", day, t); // 外資帳戶（決定 0177）：換匯成交、掛單；錢包是負的先把外幣換回來。要在美股行情套用、持股換比例（PegSync）之後
      if (casFxaOn()) casLevSweep(w, house, day, t); // 剛換到美金開出來的美股槓桿部位馬上檢查一次
      casCopyTouch(w, house, day, t); casCfMark(w, "copy_auto", day, t); // 跟單的小錢包（決定 0169）：強平、收盤平倉、配息
      casMfTouch(w, house, day, t); casCfMark(w, "fund_auto", day, t); // 館方基金（12-10）：到期的贖回入帳、排著的單在市場開著時成交
      casStockMatch(w, house, day, t); casCfMark(w, "order_fill", day, t); // 掛單（限價、停損）照新的價檢查；價格變了之後，錢包被碰到時都要跑壹次
      const S = ss ? parse(ss) : null;
      const P = S && S.profiles && S.profiles.challenge ? S.profiles.challenge : null;
      const stale = twStale(tw, day).concat(usStale(us, day)); // 哪幾支這壹段沒有新行情（畫面要標出來，不要讓人以為真的沒漲跌）
      const ctx = { secret: sec, w, house, stale, round: parse(rs), P, S, day, t, uid: me.uid, nick: me.nick, id: newId(), legacy: ls && ls.exists ? ls.data() : null, reopen, evPacks, roundDirty: false, saveDirty: false, extraDocs: [], others: {}, othersDirty: {} }; // others：opts.also 的錢包 { uid: 錢包 }，fn 改了要在 othersDirty[uid] 設 true 才會寫回；extraDocs：同一個交易要多寫的文件 [[路徑, 內容]]（跟單的 copyLinks）
      const readSnaps = opts.read ? await Promise.all(opts.read.map(p => tx.get(db().doc(p)))) : []; // 多讀的文件（館藏名冊）：fn 從 ctx.docs 拿，要寫的放 ctx.extraDocs
      (opts.also || []).forEach((a, i) => { if (alsoSnaps[i].exists) ctx.others[a.uid] = casWalletFix(parse(alsoSnaps[i]), day); });
      hb = ctx.house.bankroll;
      ctx.docs = Object.fromEntries((opts.read || []).map((p, i) => [p, parse(readSnaps[i])]));
      const gift = casCultureGift(ctx.w, ctx.house, me.nick, day, t, me.uid);
      casPoolEnsure(ctx.w, ctx.house, me.nick, me.uid, day); // 決定 0132：收到資助的人壹進來，建池子水位的起點（house.pool） // 文化部資助（決定 0131）：該收的人壹進來就到（peek 也會跑壹次空交易），錢和信在同壹個交易
      const took = ctx.P ? casPoolTake(ctx.house, ctx.P, me.uid, memberNo, day) : null; // 決定 0133：門檻那晚過去，壹進來就收走壹個名字（存檔同壹個交易改、寫短信和收據）
      if (took) ctx.saveDirty = true;
      casCfMark(ctx.w, "gift", day, t); // 文化部資助、池子收款
      const r = fn(ctx);
      casCfMark(ctx.w, me.lk || "other", day, t); // 這個動作本身（me.lk 是下面 casino 收到的 act、op）
      const letter = r.ok !== false || opts.writeAnyway ? casAdvisorLetter(ctx.w, ctx.house, day, t, MAIL_DAYS) : null; // 還款專員的個人信（決定 0093 第 3 件）：第壹次欠了不少錢寄壹封，同壹個交易裡寫、錢包記著寄過了
      ha = ctx.house.bankroll;
      const gsMail = r.ok !== false || opts.writeAnyway ? gsLetter(ctx.w, day, MAIL_DAYS) : null; // 集團股分割、配股、分拆、股息的通知信
      const stMail = r.ok !== false || opts.writeAnyway ? stLetter(ctx.w, day, MAIL_DAYS) : null; // 台股、美股除息、除權、換比例的通知信
      const newRv = casNpcTakeReviews(ctx.house); // 這次新寫的 NPC 評價：合進完整歷史 npcReviews/{日期}（先讀、後面壹起寫；冪等）
      if (!r.ok && !opts.writeAnyway && !r.keep) return r; // keep：沒成但有東西要記（看錯牌按了拆牌）
      const rvDocs = {};
      for (const d of Array.from(new Set(newRv.map(x => x.day)))) { const rs0 = await tx.get(db().doc("npcReviews/" + d)); rvDocs[d] = rs0.exists ? rs0.data() : null; }
      // 11-15：還款專員的信原本在上面先寫、這裡才讀評價，Firestore 交易「讀要在寫之前」→ 欠錢又剛好有新評價的人每次都失敗（銀行顯示示範資料）。所有讀完才寫
      if (letter) tx.set(db().doc(`mail/${me.uid}/items/${letter.id}`), Object.assign({}, letter.mail, { fromId: null, createdAt: FieldValue.serverTimestamp() }));
      if (gsMail) tx.set(db().doc(`mail/${me.uid}/items/${gsMail.id}`), Object.assign({}, gsMail.mail, { fromId: null, createdAt: FieldValue.serverTimestamp() })); // 跟錢包同一個交易：不重寄、不漏寄
      if (stMail) tx.set(db().doc(`mail/${me.uid}/items/${stMail.id}`), Object.assign({}, stMail.mail, { fromId: null, createdAt: FieldValue.serverTimestamp() }));
      if (took) for (const m of took.mails) tx.set(db().doc(`mail/${me.uid}/items/${m.id}`), Object.assign({}, m.mail, { fromId: null, createdAt: FieldValue.serverTimestamp() }));
      if (gift) for (const g of gift.list) tx.set(db().doc(`mail/${me.uid}/items/${g.id}`), Object.assign({}, g.mail, { fromId: null, createdAt: FieldValue.serverTimestamp() }));
      for (const d of Object.keys(rvDocs)) tx.set(db().doc("npcReviews/" + d), casReviewsMerge(rvDocs[d], newRv.filter(x => x.day === d), d));
      if (ctx.w.cp && ctx.w.cp.lead) casNpcFundRun(ctx.w, me.uid, ctx.house, day, ctx.t); // 旅客排的申購、贖回在經理人的錢包被碰到時成交
      if (ctx.w.cp && ctx.w.cp.lead) { casCopyLeadMark(ctx.w, ctx.house, day); casFundNavMark(ctx.w, ctx.house, day, ctx.t); tx.set(db().doc(`copyLeads/${me.uid}`), casCopySnap(ctx.w, ctx.house, me.nick, day)); } // 帶單者的公開快照（跟單排程讀這份，決定 0169）
      { // 有留倉單、或外資帳戶有東西在等行情（決定 0177）的錢包登記在 levHolds（決定 0172）：玩家不上線時，copyTick 每 syncMin 分鐘幫他掃壹次（每分鐘價只留壹兩天，不能等他回來才看強平）
        const holdNow = casHoldNow(ctx.w); // 哪些算：shared/stock/fxa_keep.js
        if (ctx.w.lev && holdNow !== !!ctx.w.lev.hf) { ctx.w.lev.hf = holdNow; if (holdNow) tx.set(db().doc(`levHolds/${me.uid}`), { nick: me.nick || "", at: Date.now() }); else tx.delete(db().doc(`levHolds/${me.uid}`)); }
      }
      for (const [p, o] of ctx.extraDocs) tx.set(db().doc(p), o);
      for (const a of opts.also || []) if (ctx.others[a.uid] && ctx.othersDirty[a.uid]) { // 基金的帶單者錢包：改了就寫回、換新公開快照（淨值、單位數都變了）
        const ow = ctx.others[a.uid];
        if (ow.cp && ow.cp.lead) casNpcFundRun(ow, a.uid, ctx.house, day, ctx.t); // 館友的贖回先在上面成交過了，旅客排在後面
        if (ow.cp && ow.cp.lead) { casCopyLeadMark(ow, ctx.house, day); casFundNavMark(ow, ctx.house, day, ctx.t); }
        put(tx, walletRef(a.uid), ow);
        if (ow.cp && ow.cp.lead) { tx.set(db().doc(`copyLeads/${a.uid}`), casCopySnap(ow, ctx.house, a.nick || "", day)); }
      }
      casNetMark(ctx.w, casNetWorth(ctx.w, ctx.house), day, netChg(ctx)); // 今天的淨值（投資首頁，12-20）：寫之前照最後的樣子記
      put(tx, walletRef(me.uid), ctx.w);
      gsDaily(); // 存莊家以前：排著的紀錄寫到 stocksDaily/grp
      put(tx, houseRef(), casStkPack(ctx.house)); // 每分鐘價打包後再存（決定 0251）
      if (ctx.roundDirty || !rs.exists) { if (ctx.round) put(tx, roundRef(me.uid), ctx.round); }
      let rev = null;
      if (ctx.saveDirty && opts.act && ctx.P && r.ok !== false) storyAct(ctx.P, opts.act, day); // 每日任務「做過了」跟著這份存檔壹起寫（11-23：餐車買完伺服器改存檔，畫面重讀後本機剛記的「吃過了」被蓋掉，任務板領不到）
      if (ctx.saveDirty && ss && ss.exists) {
        rev = ss.data().rev + 1;
        tx.set(saveRef(me.uid), { data: JSON.stringify(ctx.S), rev, updatedAt: FieldValue.serverTimestamp() });
      }
      if (ctx.legacyMark && ls && ls.exists) tx.set(legacyRef(email), ctx.legacyMark, { merge: true });
      return Object.assign({}, r, { rev, letter: letter ? { id: letter.id, from: letter.mail.from, text: letter.mail.note } : null, gsMail: gsMail ? { id: gsMail.id, from: gsMail.mail.from } : null });
    });
    if (out && out.letter) { try { await inbox(me.uid, { t: "mail_new", kind: "advisor", from: out.letter.from, text: out.letter.text }); } catch (e) { /* 信已經寫了，通知晚點看信箱也找得到 */ } }
    if (out && out.gsMail) { try { await inbox(me.uid, { t: "mail_new", kind: "grp", from: out.gsMail.from, text: "集團股通知" }); } catch (e) { /* 同上 */ } } // 紅點馬上亮
    if (out && out.rev) await inbox(me.uid, { t: "save_changed", rev: out.rev, why: "casino" });
    // 莊家破產、被救回來 → Discord（寫 outbox；寫不進去只記錄，不影響這步）
    if (out && out.ok !== false) await outHouse({ before: hb, after: ha, nick: me.nick, settled: !!out.settle, rescued: !!(out.econ && out.econ.rescued), t });
    return out;
  } finally { setRng(null); }
}
const play = (req, me, opts, fn) => playCore(me, emailOf(req), opts, fn);
// 在地下工作的參觀者公開在 Realtime Database 的 workers/{uid}（決定 0064 第三部分；館友讀得到，只有這裡寫得動）。寫不進去不影響賭場
const publishWork = async (uid, w, nick) => {
  try { const v = casWorkPublic(w, nick); await (v ? rtdb().ref(`workers/${uid}`).set(v) : rtdb().ref(`workers/${uid}`).remove()); }
  catch (e) { console.warn("workers 寫不進去", e && e.message); }
};
// 別的館友在地下遇到他：兩個錢包在同壹個交易裡改
async function workMeet(me, d) {
  const to = String(d.to || ""), day = taipeiDay(now());
  if (!to || to === me.uid) return { ok: false, reason: CAS_TEXT.meetSelf };
  const out = await db().runTransaction(async tx => {
    const [ms, ts] = await Promise.all([tx.get(walletRef(me.uid)), tx.get(walletRef(to))]);
    if (!ts.exists) return { ok: false, reason: CAS_TEXT.meetGone };
    const mine = casWalletFix(parse(ms), day), w = casWalletFix(parse(ts), day);
    const r = casWorkMeet(mine, w, String(d.kind || ""), d.tpl, day, { uid: me.uid, nick: me.nick });
    if (!r.ok) return r;
    if (r.kind === "give") put(tx, walletRef(me.uid), mine);
    put(tx, walletRef(to), w);
    return Object.assign(r, { chips: mine.chips, w });
  });
  if (out.ok) {
    let ownerNick = null;
    try { const m = await db().doc(`members/${to}`).get(); ownerNick = m.exists ? m.data().nick : null; } catch (e) { /* 拿不到就寫館友 */ }
    await publishWork(to, out.w, ownerNick); delete out.w;
  }
  return out;
}
// 稱號到處看得到（決定 0050）：現在戴的稱號公開在 Realtime Database 的 titles/{uid}（館友讀得到，只有這裡寫得動）。
// 只放 { id, name }，名字是錢包裡的（不信存檔）。寫不進去不影響賭場本身，下次進館的 peek 會再補
const publishTitle = async (uid, t) => {
  try { await (t ? rtdb().ref(`titles/${uid}`).set(t) : rtdb().ref(`titles/${uid}`).remove()); }
  catch (e) { console.error("titles：寫不進去", uid, e && e.message); }
};
// 實況和斗內（決定 0053）。交易裡讀：實況主的狀態、自己的錢包、（斗內才）實況主的錢包；全部讀完才寫。
// 實況主有沒有離線（關掉遊戲）看 Realtime Database 的 status/{uid}（畫面連上就寫、斷線自動寫 offline），離線超過 NUM.casino.live.graceMs 算下播
const liveRef = () => db().doc("casinoLive/main");
const mirrorLive = async st => {
  try { await rtdb().ref("casinoLive").transaction(cur => (cur && Number.isFinite(cur.seq) && cur.seq >= st.seq ? undefined : liveNode(st))); }
  catch (e) { console.error("casinoLive：鏡像寫不進去", e && e.message); } // 寫不進去不影響交易；下次有人看（act live）會補
};
// opts.out === false：這壹步是 Discord 指令做的，回覆本身就是公開的，不用再寫 outbox（不然頻道會出現兩則）
export async function liveAct(me, act, rnd, opts = {}) {
  const t = now(), day = taipeiDay(t);
  const out = await db().runTransaction(async tx => {
    const ls = await tx.get(liveRef());
    const st0 = liveFix(ls.exists ? parse(ls) : null);
    let presence = null;
    if (st0.uid) { try { presence = await statusOf(st0.uid); } catch (e) { presence = null; } } // 讀不到就當不知道（不算離線）
    const mine = await tx.get(walletRef(me.uid));
    const sws = act === "donate" && st0.uid && st0.uid !== me.uid ? await tx.get(walletRef(st0.uid)) : null;
    // 隱身的人狀態是離線，開播壹分鐘就會被當成下播：先擋，並告訴他為什麼
    if (act === "liveOn") { const ms = await tx.get(db().doc(`members/${me.uid}`)); if (ms.exists && ms.data().invisible === true) return { ok: false, reason: CAS_LIVE.invisible }; }
    const w = casWalletFix(parse(mine), day);
    const see = (st, extra) => Object.assign({ ok: true, live: liveView(st, t, presence, me.uid), my: liveMyView(w, day), chips: w.chips, st }, extra || {});
    if (act === "live") return see(st0);
    if (act === "liveOn" || act === "liveOff") {
      const r = act === "liveOn" ? liveStart(st0, { uid: me.uid, nick: me.nick }, t, presence) : liveStop(st0, me.uid);
      if (!r.ok) return { ok: false, reason: r.reason || "沒辦法" };
      put(tx, liveRef(), r.st);
      return see(r.st);
    }
    // donate
    const sw = casWalletFix(sws && sws.exists ? parse(sws) : null, day); // 實況主沒有錢包：新的錢包有開場籌碼，加上去再寫（不會蓋掉）
    const r = liveDonate(st0, { uid: me.uid, nick: me.nick, w }, sw, day, t, presence, rnd);
    if (!r.ok) return { ok: false, reason: r.reason || "沒辦法" };
    put(tx, walletRef(me.uid), w);
    put(tx, walletRef(st0.uid), sw);
    put(tx, liveRef(), r.st);
    return see(r.st, { n: r.n, line: r.line, from: r.from, to: r.to });
  });
  if (out && out.ok && out.st) {
    await mirrorLive(out.st);
    if (act === "liveOn" && opts.out !== false) await outLiveOn(out.st.seq, me.nick); // Discord：開播
    if (act === "donate" && out.st.msg && opts.out !== false) await outDonate(out.st.msg.id, out.from, out.to, out.n); // Discord：斗內感謝
    delete out.st;
  }
  return out;
}
// 畫面要的：錢包摘要、這一手、莊家
// 每一步成功的回答都經過這裡：先同步每週收藏（統計夠了就發），再把摘要、這一手、莊家一起給畫面
export const wkDefOf = w => casWkDefFor(CAS_WEEK_LIB, w.wk.week);
// 股票的畫面：現股、館內店的 casStockViewAll ＋ 槓桿頁要的 lev、positions、credit（casStockLevView；規劃 2.8j）。
// 畫面的 positions[].id 是「單號」p3（平倉送 pid），股票的 id 是 sid；其餘欄位（no、name、market、side、lev、qty、entry、margin、now、pnl、maintPct、liqPx、openedDay、dayTrade）一起給
export const levStock = ctx => { // 跟單畫面也用（帶單帳戶這個小錢包，copy.js）
  const v = casStockViewAll(ctx.w, ctx.house, ctx.day, ctx.t, ctx.stale), L = casStockLevView(ctx.w, ctx.house, ctx.day, ctx.t);
  return Object.assign(v, { lev: L.lev, positions: L.positions.map(p => Object.assign({}, p, { id: "p" + p.no, sid: p.id })), credit: L.credit, trades: casTradeView(ctx.w), levCap: { posLimit: L.posLimit, posUsed: L.posUsed, profitCap: L.profitCap, netToday: L.netToday } });
};
export const shape = (ctx, extra) => {
  const sync = casWkSync(ctx.w, wkDefOf(ctx.w), ctx.day);
  // 畫面（web/src/rooms/bank/ui_bank.js）讀的是 bankHall.stocks，槓桿頁籤要的 lev、positions、credit、levCap 也要在那裡（11-14 測試：只放在 stock，槓桿頁籤和部位卡永遠不出現）
  const hall = casBankHall(ctx.w, ctx.day, ctx.house, ctx.t, ctx.stale, DAY_DATA), lev = levStock(ctx);
  hall.trade = (tc => tc && Object.assign(tc, { rows: tc.rows.map(x => Object.assign({ label: CAS_FLOW_UNIT[x.k] || x.k }, x)) }))(wtCard(ctx.house)); // 財報「集團之間的往來」：本週累計、目前欠金融集團的（決定 0120）
  hall.fx = casFxView(ctx.w, ctx.house, ctx.day, ctx.t); // 外匯（決定 0171）
  hall.fxm = casFxmView(ctx.w, ctx.house, ctx.day, ctx.t); // 外匯保證金帳戶（決定 0179）
  hall.fxa = casFxaView(ctx.w, ctx.house, ctx.day, ctx.t); // 外資帳戶（決定 0177）；開關關著是 null
  hall.gs = gsView(ctx.w, ctx.house, ctx.day, ctx.t); // 世界集團的股票：價格、指數、我的持股（決定 0121）
  hall.cashflow = casCfView(ctx.w, ctx.day); // 金流帳本（12-11）：這個人自己的收支
  hall.netHist = casNetView(ctx.w, hall.net, ctx.day, netChg(ctx)); // 每天的淨值（投資首頁，12-20）
  hall.flow = casFlowHub(ctx.house, ctx.day); // 金流頁籤（11-17）：今天 05:00 起各條線的流量
  if (hall && hall.stocks) Object.assign(hall.stocks, { lev: lev.lev, positions: lev.positions, credit: lev.credit, trades: lev.trades, levCap: lev.levCap });
  const ped = casPedView(ctx.w, ctx.house, ctx.day, ctx.t, ctx.secret); // 晚上兜售眼鏡的人（決定 0274）：不在就沒有這一欄
  const truck = casTruckView(ctx.w, ctx.day), rings = casRingView(ctx.w); // 餐車賣的牌桌道具、戒指手錶：沒開賣就沒有這兩欄
  const meta = casMetaShop(ctx.w); // 元宇宙眼鏡：同上
  return Object.assign({ ok: true, wallet: casWalletView(ctx.w, ctx.day, ctx.house), wk: casWkView(ctx.w, ctx.day), wkNew: sync.newItems, wkDone: sync.completed,
    econ: casEconView(ctx.w, ctx.day), econCard: casEconCardView(ctx.w, ctx.house, ctx.day, dayCards(ctx.day)), bank: casBankView(ctx.w, ctx.day), bankHall: hall, stock: lev, bond: casBondView(ctx.w, ctx.house, ctx.day), bankNotes: casBankTakeNotes(ctx.w).concat(casBondTakeNotes(ctx.w), casStockTakeNotes(ctx.w), casLevTakeNotes(ctx.w), casFxTakeNotes(ctx.w), casFxmTakeNotes(ctx.w), casFxaTakeNotes(ctx.w)), round: ctx.round ? roundView(ctx) : null, house: casHouseLines(ctx.house), reopen: ctx.reopen || null, evPacks: ctx.evPacks || 0 }, truck ? { truck } : null, rings ? { rings } : null, ped ? { peddler: ped } : {}, meta ? { meta } : {}, extra || {});
};
export const no = r => ({ ok: false, reason: r.reason || "沒辦法" });

// ---------- 每個動作在交易裡做的事（遊戲和 Discord 共用，行為一字不改；從下面 casino 的 switch 搬出來的） ----------
export const actEcon = ctx => {
  const r = casEconPlay(ctx.w, ctx.house, ctx.day, cryptoRng);
  if (!r.ok) return no(r);
  return shape(ctx, { econ: Object.assign(casEconView(ctx.w, ctx.day), { win: r.win, r: r.r, amount: r.amount, policy: r.policy, loot: r.loot, ticket: r.ticket, rescued: r.rescued, lines: r.lines }) });
};
// 拚經濟小遊戲「追加預算」（決定 0200）：op start（d.card 0～2）／more／stop。今天的卡是排程寫的 policy（dayCards），沒寫就用常備卡
// 規則這一步在 econCardDo，Discord（functions/discord/play.js）直接用：不走 shape，因為 shape 會把銀行的通知取走，Discord 又不顯示，玩家就看不到了
export const econCardNow = ctx => casEconCardView(ctx.w, ctx.house, ctx.day, dayCards(ctx.day));
export const econCardDo = (ctx, d) => {
  const op = String(d.op || "");
  const r = op === "start" ? casEconStart(ctx.w, ctx.house, ctx.day, ctx.uid, d.card, dayCards(ctx.day), cryptoRng) : op === "more" ? casEconMore(ctx.w, ctx.house, ctx.day, ctx.uid, cryptoRng) : op === "stop" ? casEconStop(ctx.w, ctx.house, ctx.day, ctx.uid, cryptoRng) : { ok: false, reason: "沒有這個動作" };
  if (!r.ok) return Object.assign(no(r), r.auto ? { auto: r.auto.line } : {});
  const ach = casAchCheck(ctx.w, ctx.day); // 賭場成就：拚經濟收手在第 3／4／5 關（CAS_ACH 的 econBest）
  return { ok: true, econRes: casEconRes(op, r, ach), econ: Object.assign(casEconView(ctx.w, ctx.day), { rescued: !!r.rescued }) };
};
export const actEconCard = (ctx, d) => { const r = econCardDo(ctx, d); return r.ok ? shape(ctx, { econRes: r.econRes, econ: r.econ }) : r; };
// 進館時還在打的那一局：能拆就帶 canSplit（決定 0305）
const roundView = ctx => { const v = casRoundView(ctx.round, ""); if (ctx.round.state === "playing" && casSplitOk(ctx.round, "player", ctx.w, ctx.house, ctx.day, v.player.cards)) v.canSplit = true; return v; };
export const actDeal = (ctx, d) => {
  const r = casStepDeal(ctx, d.text);
  if (!r.ok) return Object.assign(no(r), { gag: !!r.gag });
  ctx.roundDirty = true;
  return shape(ctx, { settle: r.settle ? { ach: r.settle.ach, lines: r.settle.lines, houseBroke: r.settle.houseBroke, streak: r.settle.streak || [] } : null, ticket: !!r.ticket });
};
export const actHitStand = (act, ctx, d) => {
  const seq = Number.isInteger(d.seq) ? d.seq : -1;
  const r = act === "hit" ? casStepHit(ctx, seq) : act === "split" ? casStepSplit(ctx, seq) : casStepStand(ctx, seq);
  if (!r.ok && r.keep) { ctx.roundDirty = true; return Object.assign(no(r), { keep: true, round: roundView(ctx) }); } // 看錯牌按了拆牌（決定 0307）：沒成，但要記下來、鈕收掉
  if (!r.ok) return no(r);
  ctx.roundDirty = true;
  return shape(ctx, { settle: r.settle ? { ach: r.settle.ach, lines: r.settle.lines, houseBroke: r.settle.houseBroke, streak: r.settle.streak || [] } : null, ticket: !!r.ticket });
};
export const actPack = (ctx, d) => {
  const r = casOpenPacks(ctx.w, ctx.house, d.n, ctx.day);
  return r.ok ? shape(ctx, { packs: r.packs, total: r.total, ach: r.ach }) : no(r);
};
// 借錢（遊戲的「向 Yuga 借」和 Discord 的 /pepe-借錢 共用；次數、補到多少都在 casRelief，shared/casino/wallet.js）
// 決定 0064 之後是有利息的借款：Discord 沒有參數，借 NUM.casino.loan.discord 這麼多（casRelief）
export const actRelief = ctx => {
  const r = casRelief(ctx.w, ctx.day, !!(ctx.round && ctx.round.state === "playing"), ctx.t, ctx.house);
  return r.ok ? shape(ctx, { lines: r.lines, ach: r.ach }) : no(r);
};
// 遊戲的「跟 Yuga 借」：借多少玩家選（d.amt，"max" ＝借滿），額度、利息、幾天內還都在 casBorrow
export const actBorrow = (ctx, d) => {
  const r = casBorrow(ctx.w, d.amt, ctx.day, !!(ctx.round && ctx.round.state === "playing"), ctx.t, ctx.house); // 從莊家出（決定 0071）
  return r.ok ? shape(ctx, { lines: r.lines, ach: r.ach }) : no(r);
};
// 股票買賣：d.op 是 buy、sell；d.id 哪壹支、d.n 幾股（"max" ＝全賣）。
// 掛單：d.op 是 order（d.kind 是 buy 限價買、sell 限價賣、stop 停損賣；d.id、d.n、d.px 價）、cancel（d.no 第幾張）
// 還款專員（決定 0093 第 3 件）：op "extend" 館友同意把某筆借款延期（d.id）；賣股走 stock 的 sellDebt。沒有 op（看計畫）就只回畫面
export const actAdvisor = (ctx, d) => {
  if (String(d.op || "") === "extend") { const r = casAdvisorExtend(ctx.w, d.id, ctx.day); return r.ok ? shape(ctx, { lines: r.lines }) : no(r); }
  return shape(ctx);
};
// 外匯（決定 0171）：op open（下一分鐘成交）、close（下一分鐘成交）、levset（停損停利，照股票槓桿）、order（掛單，days 天）、cancel。部位就是槓桿部位
export const actFx = (ctx, d) => {
  const op = String(d.op || "");
  const r = op === "open" ? casFxOpen(ctx.w, ctx.house, d, ctx.day, ctx.t) : op === "close" ? casFxClose(ctx.w, ctx.house, d.no, ctx.day, ctx.t) : op === "levset" ? casLevSet(ctx.w, ctx.house, d, ctx.day, ctx.t)
    : op === "order" ? casFxOrder(ctx.w, ctx.house, d, ctx.day, ctx.t) : op === "cancel" ? casFxCancel(ctx.w, ctx.house, d.no, ctx.day, ctx.t) : { ok: false, reason: "沒有這個動作" };
  return r.ok ? shape(ctx, { lines: r.lines }) : no(r);
};
// 外匯保證金帳戶（決定 0179）：op xfer（移入移出）、swap（帳內換匯）、open、close、order、cancel、levset。欄位在 docs/規劃/經濟/外匯槓桿用外幣規劃.md 9.8
export const actFxm = (ctx, d) => {
  const op = String(d.op || ""), a = [ctx.w, ctx.house, d, ctx.day, ctx.t];
  const r = op === "xfer" ? casFxmXfer(...a) : op === "swap" ? casFxmSwap(...a) : op === "open" ? casFxmOpen(...a) : op === "close" ? casFxmClose(ctx.w, ctx.house, d.no, ctx.day, ctx.t) : op === "order" ? casFxmOrder(...a)
    : op === "cancel" ? casFxmCancel(ctx.w, ctx.house, d.no, ctx.day, ctx.t) : op === "levset" ? casFxmSet(...a) : { ok: false, reason: "沒有這個動作" };
  return r.ok ? shape(ctx, { lines: r.lines }) : no(r);
};
// 外資帳戶（決定 0177）：op swap（下一個價成交）、order（掛單）、cancel。欄位照 docs/規劃/經濟/外資帳戶規劃.md 11.4
export const actFxa = (ctx, d) => {
  const op = String(d.op || "");
  const r = op === "swap" ? casFxaSwap(ctx.w, ctx.house, d, ctx.day, ctx.t) : op === "order" ? casFxaOrder(ctx.w, ctx.house, d, ctx.day, ctx.t)
    : op === "cancel" ? casFxaCancel(ctx.w, ctx.house, d.no, ctx.day, ctx.t) : { ok: false, reason: "沒有這個動作" };
  return r.ok ? shape(ctx, { lines: r.lines }) : no(r);
};
export const actStock = (ctx, d) => {
  const op = String(d.op || ""), id = String(d.id || "");
  const io = { pay: d.pay, back: !!d.back }; // 美股改用美金（決定 0177）：pay "usd"／"twd"、back 賣了換回籌碼。只傳這兩個，畫面不能傳 free 之類的進去
  if (op === "sellDebt") { // 賣股還債（決定 0093 第 2 件）：d.id 哪壹支（館外或館內）、d.n 幾股（"max" ＝賣到剛好夠還）；不受壹人壹天的賣出上限，賣的錢先補錢包的負數、再照到期順序還借款
    const r = casSellForDebt(ctx.w, ctx.house, id, d.n, ctx.day, ctx.t); return r.ok ? shape(ctx, { lines: r.lines }) : no(r);
  }
  if (op === "open" || op === "close" || op === "levset") { // 槓桿、放空、當沖（規劃 2.8j）：open 帶 id、side（或 dir）、lev、qty（或 margin）、可選 stop／take（停損價、停利價）；close 帶單號 no（或畫面的 pid "p3"）；levset 帶 no／pid、stop、take（改停損停利，空值＝清掉）
    const r = op === "open" ? casLevOpen(ctx.w, ctx.house, d, ctx.day, ctx.t) : op === "levset" ? casLevSet(ctx.w, ctx.house, d, ctx.day, ctx.t) : casLevClose(ctx.w, ctx.house, d.no != null ? d.no : parseInt(String(d.pid == null ? "" : d.pid).replace(/\D/g, ""), 10), ctx.day, ctx.t, undefined, { back: io.back });
    return r.ok ? shape(ctx, { lines: r.lines }) : no(r);
  }
  if (gsIs(ctx.house, id)) { // 世界集團的股票（決定 0121）：現股買賣（沒有槓桿、掛單）
    const x = op === "buy" ? gsBuy(ctx.w, ctx.house, id, d.n, ctx.day, ctx.t) : op === "sell" ? gsSell(ctx.w, ctx.house, id, d.n, ctx.day, ctx.t)
      : op === "order" ? gsOrder(ctx.w, ctx.house, String(d.kind || ""), id, d.n, d.px, ctx.day, ctx.t) : op === "cancel" ? gsCancel(ctx.w, ctx.house, d.no, ctx.day, ctx.t) : null; // 集團股的單：取消要帶 id（單號跟別的股票的單分開編）
    if (!x) return no({ reason: "沒有這個動作" });
    return x.ok ? shape(ctx, { lines: x.lines }) : no(x);
  }
  if (IN_IDS.includes(id)) { // 館內五家店（規劃 2.8g）：莊家當對手盤，現股買賣、限價單、停損單（op order，跟館外股同格式）；槓桿、放空走上面的 open／close／levset
    const x = op === "buy" ? casInBuy(ctx.w, ctx.house, id, d.n, ctx.day, ctx.t) : op === "sell" ? casInSell(ctx.w, ctx.house, id, d.n, ctx.day, ctx.t)
      : op === "order" ? casStockOrder(ctx.w, ctx.house, String(d.kind || ""), id, d.n, d.px, ctx.day, ctx.t) : op === "cancel" ? casStockCancel(ctx.w, d.no, ctx.day, ctx.t, ctx.house) : null;
    if (!x) return no({ reason: "沒有這個動作" });
    return x.ok ? shape(ctx, { lines: x.lines }) : no(x);
  }
  const r = op === "buy" ? casStockBuy(ctx.w, ctx.house, String(d.id || ""), d.n, ctx.day, ctx.t, io)
    : op === "sell" ? casStockSell(ctx.w, ctx.house, String(d.id || ""), d.n, ctx.day, ctx.t, io)
    : op === "buyAmt" ? casStockBuyAmt(ctx.w, ctx.house, String(d.id || ""), d.amt, ctx.day, ctx.t, io) // 零碎股：照金額買賣（決定 0160）
    : op === "sellAmt" ? casStockSellAmt(ctx.w, ctx.house, String(d.id || ""), d.amt === "max" ? "max" : d.amt, ctx.day, ctx.t, io)
    : op === "order" ? casStockOrder(ctx.w, ctx.house, String(d.kind || ""), String(d.id || ""), d.n, d.px, ctx.day, ctx.t, io)
    : op === "cancel" ? casStockCancel(ctx.w, d.no, ctx.day, ctx.t, ctx.house)
    : op === "seen" ? casStockSeen(ctx.w, ctx.house) : { ok: false, reason: "沒有這個動作" };
  if (op === "seen" && r.ok) casInSeen(ctx.w, ctx.house, ctx.day, ctx.t); // 館內股也記「看過了」
  return r.ok ? shape(ctx, { lines: r.lines }) : no(r);
};
// Yuga Bot 銀行（shared/bank/core.js）：d.op 是 put 存活存、take 領活存、term 開定存（d.kind 第幾種）、break 解約（d.id）。打牌打到壹半也可以（注已經扣掉了）
export const actBank = (ctx, d) => {
  const op = String(d.op || "");
  const r = op === "put" ? casBankPut(ctx.w, d.amt) : op === "take" ? casBankTake(ctx.w, d.amt)
    : op === "term" ? casBankTerm(ctx.w, d.amt, d.kind, ctx.day) : op === "bond" ? casBondBuy(ctx.w, ctx.house, d.amt, ctx.day) : op === "break" ? casBankBreak(ctx.w, d.id) : op === "bondRedeem" ? casBondRedeem(ctx.w, ctx.house, ctx.day) : { ok: false, reason: "沒有這個動作" };
  return r.ok ? shape(ctx, { lines: r.lines }) : no(r);
};
// 欠款送參觀者去地下工作（決定 0064 第二部分）：存檔在同壹個交易裡改（誰在工作、靈感），畫面收到 save_changed 重新讀
export const actWork = (act, ctx, d) => {
  if (!ctx.P) return { ok: false, reason: "要用挑戰模式的參觀者" };
  const r = act === "workStart" ? casWorkStart(ctx.w, ctx.P, String(d.vid || ""), ctx.day)
    : act === "workCheer" ? casWorkCheer(ctx.w, ctx.P, d.n)
    : casWorkEnd(ctx.w, ctx.P);
  if (!r.ok) return Object.assign(no(r), { needNew: !!r.needNew });
  ctx.saveDirty = true;
  return shape(ctx, { lines: r.lines, n: r.n, back: r.back, name: r.name, san: r.san });
};
// 還壹筆（d.id；沒給就還最早到期的）
export const actRepay = (ctx, d) => {
  if (d.amt != null && d.amt !== "") { const r = casRepayPart(ctx.w, d.id == null ? null : d.id, d.amt, ctx.day, !!(ctx.round && ctx.round.state === "playing"), ctx.t, ctx.house); return r.ok ? shape(ctx, { lines: r.lines }) : no(r); } // 部分還款（決定 0114）
  const r = casRepay(ctx.w, d.id == null ? null : d.id, ctx.day, !!(ctx.round && ctx.round.state === "playing"), ctx.t, ctx.house); // 還給莊家（決定 0071）
  return r.ok ? shape(ctx, { lines: r.lines }) : no(r);
};
export const actBuy = (ctx, d) => {
  const r = casBuy(ctx.w, ctx.house, d.item, ctx.day, undefined, ctx.P);
  if (r.ok && (r.mood || r.san)) ctx.saveDirty = true; // 心情、理智寫進存檔，同一個交易
  return r.ok ? shape(ctx, { lines: r.lines, item: r.item, tickets: r.tickets, ach: r.ach, mood: r.mood, san: r.san }) : no(r);
};

// ---------- Yuga Bot 日報（shared/casino/report.js） ----------
// 一致讀取（readOnly 交易）全館：錢包、莊家、打到一半的注。不鎖東西，也不會讀到壹半
async function reportSnap(day) {
  const fxDoc = casFxaOn() ? await stocksFx() : null; // 美股改用美金（決定 0177）：淨值裡的美股、外幣照即時匯率算
  return db().runTransaction(async tx => {
    const [hs, ws, rs, ts, hds, race] = await Promise.all([tx.get(houseRef()), tx.get(db().collection("casinoWallets")), tx.get(db().collection("casinoRounds")), tx.get(db().collection("casinoTables")), tx.get(db().collection("casinoHoldem")), tx.get(db().doc("casinoRace/main"))]);
    await twSecret();
    const house = casHouseFix(parse(hs), null).house;
    if (fxDoc) casFxApply(house, fxDoc);
    const wallets = ws.docs.map(d => casWalletFix(JSON.parse(d.data().data), null));
    let inplay = 0;
    rs.docs.forEach(d => { const r = JSON.parse(d.data().data); if (r && r.state === "playing") inplay += Math.floor(casStake(r)); });
    ts.docs.forEach(d => { const t = JSON.parse(d.data().data); Object.values((t && t.seats) || {}).forEach(s => { if (s && !s.npc && s.bet > 0 && s.out == null) inplay += Math.floor(casStake(s)); }); });
    hds.docs.forEach(d => { inplay += casHInplay(JSON.parse(d.data().data)); }); // 德州撲克桌上的籌碼（沒投入的加投入的，決定 0150）
    inplay += casRaceInplay(race.exists ? JSON.parse(race.data().data) : null); // 佩佩賽跑還沒結算的館友注（決定 0265）
    const snap = casBookSnap(wallets, house, inplay, day);
    if (house.pool && house.pool.uid) { snap.poolNws = {}; for (const u of Object.keys(house.pool.who || { [house.pool.uid]: 1 })) { const pd = ws.docs.find(d => d.id === u); if (pd) snap.poolNws[u] = casNetWorth(casWalletFix(JSON.parse(pd.data().data), null), house); } } // 決定 0132：池子水位要的淨值（只有伺服器的日報看到）
    // 館內 GDP 用：還沒結帳的旅客花費，在複本上結到今天算出來（casGdpPend）
    try { const cp = copyKeepHidden(house); casInRoll(cp, day, cp.econ && cp.econ.b, await twSecret(), NPC_DAYS, { list: NPC_LIST, fest: FEST_DAYS, counters: npcCounters(cp.npcc) }); snap.npcPend = casGdpPend(house, cp); } catch (e) { console.warn("reportSnap pend", e && e.message); }
    // 昨天館外來客花了多少：house.npcs 是換日後第壹個玩的人（casInRoll）才結算的；日報是唯讀、不換日，05:00 後第壹個碰到的如果是日報，house.npcs 還是前天的 → 財報停在前天。
    // 這裡在複本上補算昨天的（只拿 npcs 欄位，不動錢、不寫回去）
    const yd = new Date(Date.parse(day + "T00:00:00Z") - 86400000).toISOString().slice(0, 10);
    if (!(house.npcs && house.npcs.day === yd)) {
      try { const cp = copyKeepHidden(house), sec = await twSecret(); casNpcSpend(cp, yd, sec, NPC_LIST, npcCounters(cp.npcc)); if (cp.npcs && cp.npcs.day === yd) snap.house.npcs = casBookSnap([], cp, 0, day).house.npcs; } catch (e) { console.warn("reportSnap npcs", e && e.message); }
    }
    snap.house.econUp = casEconUpcoming(ECON_EVENTS, day); // 要提前公告的劇情經濟事件（日報寫）
    snap.house.festUp = casInFestUp(FEST_DAYS, day); // 預告的活動（日報寫「幾號某店可能舉辦…」）
    snap.pol = house.pol || null; // 現在有效的政策（日報要寫）
    return snap;
  }, { readOnly: true });
}
// 景氣、昨天館外來客等寫回莊家（銀行財報頁讀 house.econ）。冪等：今天已經寫好就不動。日報文件別人先建了（ref.create 沒成功）、或這個實例重開，都要補寫，不然財報會停在前壹天
let ECON_DONE = "";
// 以前的日報裡每天的 GDP：莊家還沒有走勢（第壹次）才讀最近 14 份（跟 casReport 讀的壹樣多），之後每天只接壹筆。日報結算的是前壹天，日子記前壹天。讀不到就從今天開始
async function gdpHistOld(day) {
  try {
    const h = parse(await houseRef().get());
    if (h && h.econ && Array.isArray(h.econ.hist) && h.econ.hist.length) return [];
    const q = await db().collection("casinoReport").where("day", "<", day).orderBy("day", "desc").limit(14).get();
    return q.docs.map(s => JSON.parse(s.data().data)).filter(o => o.index && Number.isFinite(o.index.perDay)).map(o => [new Date(Date.parse(o.day + "T00:00:00Z") - 86400000).toISOString().slice(0, 10), o.index.perDay]);
  } catch (e) { console.warn("gdpHistOld", e && e.message); return []; }
}
async function writeEcon(doc, day) {
  if (ECON_DONE === day) return;
  const sec = await twSecret();
  const fxDoc = casFxaOn() ? await stocksFx() : null; // 館方投資的快照、池子淨值照即時匯率（決定 0177）
  const gdpOld = await gdpHistOld(day);
  await db().runTransaction(async tx => {
    const hs = await tx.get(houseRef()), h = casHouseFix(parse(hs), null).house, yd = new Date(Date.parse(day + "T00:00:00Z") - 86400000).toISOString().slice(0, 10);
    if (h.econ && h.econ.day === day && h.econ.ext && h.econ.ext.day === yd && h.econ.world && h.econ.books && h.econ.led0) return; // 今天已經寫好了（日報別人先建、這個實例第壹次看到時才會走到這裡）
    if (fxDoc) casFxApply(h, fxDoc);
    let snapN = (doc.snap.house && doc.snap.house.npcs) || null;
    if (!(snapN && snapN.day === yd)) { try { const cp = copyKeepHidden(h); casNpcSpend(cp, yd, sec, NPC_LIST, npcCounters(cp.npcc)); if (cp.npcs && cp.npcs.day === yd) snapN = casBookSnap([], cp, 0, day).house.npcs; } catch (e) { console.warn("writeEcon npcs", e && e.message); } } // 日報是唯讀、不換日：昨天的 npcs 可能還沒結算，在複本上補算
    // 銀行廳的財報頁也讀這裡（shared/casino/gdp.js 的 casBankEcon）：多存每天的 GDP、成長率、昨天發生的事、最熱鬧的那件
    const A = doc.diff.act || {}, g = doc.gdp;
    // 館外來的人（11-15，翊文：「昨天發生的事也沒有變，不是應該有很多npc跟散客了嗎」）：有名字的旅客、散客、他們帶進館的籌碼（shared/npc/spend.js 的 house.npcs，日報那兩行也是讀這個）
    const N = snapN, NC = (N && N.crowd) || {};
    const npcRows = N ? [["館外旅客", `${casNum(N.people || 0)} 位`], ["散客", `${casNum(NC.people || 0)} 位`], ["館外帶進館", casNum((N.total || 0) + (NC.ticket || 0) + (NC.shop || 0))]] : [];
    const rows = [["餐車", `${casNum(A.food || 0)} 份`], ["21 點", `${casNum(A.bjHands || 0)} 手`], ["拚經濟成功", `${casNum(A.econWin || 0)} 次`], ...(N ? [["展廳參觀者", `${casNum((N.hallN || 0) + (NC.people || 0))} 位`]] : []), ["館友領到分紅的參觀者", `${casNum(A.ticketPeople || 0)} 位`], ...npcRows,
      ["消費", casNum(g.C)], ["投資", casNum(g.I)], ["政府支出", casNum(g.G)], ["淨出口", casNum(g.NX)]];
    const top = ["food", "bjHands", "econWin", "ticketPeople"].map(k => ({ key: k, n: A[k] || 0 })).sort((a, b) => b.n - a.n)[0];
    h.invPub = casInvestPublic(h, day); // 銀行財報頁的館方投資（延遲壹天：日報產生那壹刻的快照，整天不變）
    h.econ = { yoy: doc.ext && doc.ext.ok ? doc.ext.yoy : 0, b: doc.index.b, bIn: doc.index.bIn, bExt: doc.index.bExt, label: doc.index.label, day,
      perDay: doc.index.perDay, g: doc.index.g, ext: casNpcExt(N), world: whCard(h, day), books: casBooksView(doc), led0: casFlowLed0(doc.snap), rows, top: top && top.n > 0 ? top : null, frozen: h.budget <= 0,
      hist: casGdpHistAdd(gdpOld, (h.econ && h.econ.hist) || [], [[yd, doc.index.perDay]]) }; // 館內 GDP 的走勢（投資首頁，12-20）
    if (doc.snap && doc.snap.poolNws) casPoolDay(h, day, doc.snap.poolNws); // 決定 0132：池子水位每天壹次
    put(tx, houseRef(), h);
  });
  ECON_DONE = day;
}
export async function casReport() {
  const t = now(), day = taipeiDay(t), ref = db().doc(`casinoReport/${day}`);
  let s = await ref.get();
  if (!s.exists) {
    await (await import("./race.js")).raceSettleStale().catch(e => console.warn("賽跑舊場結不掉", e && e.message)); // 佩佩賽跑沒人看的舊場先結掉（決定 0265）
    const snap = await reportSnap(day);
    const prevQ = await db().collection("casinoReport").where("day", "<", day).orderBy("day", "desc").limit(14).get();
    const olds = prevQ.docs.map(d => JSON.parse(d.data().data)).reverse(); // 由舊到新（最多 14 份，算景氣指數的成長率用）
    const prev = olds.length ? olds[olds.length - 1] : null;
    const ob = casBookOpeningNext(prev, snap, NUM.casino.world.start); // 對帳基準（已知世界有帳的那壹天起算；見 shared/casino/book.js）
    const doc = { day, at: t, snap, diff: casBookDiff(prev && prev.snap, snap), prevDay: prev ? prev.day : null, opening: ob.opening, wfix: true, openingFix: ob.fix }; // 已知世界有帳的第壹天：起始的池子算進開場總和（規劃 2.12）
    const weekAgo = new Date(Date.parse(day + "T00:00:00Z") - 7 * 86400000).toISOString().slice(0, 10);
    doc.gdp = casGdpOf(doc.diff, snap.npcPend, prev && prev.snap && prev.snap.npcPend, olds.filter(o => o.diff && o.day > weekAgo).map(o => o.diff)); // 館內 GDP（活動量，shared/casino/gdp.js）
    const hist = olds.filter(o => o.gdp && o.diff).map(o => ({ from: o.diff.from, to: o.day, total: o.gdp.total })).concat([{ from: doc.diff.from, to: day, total: doc.gdp.total }]);
    const ext = casGdpExt(ECONOMY, day); // 已知世界的景氣（content/world/economy.json，每日排劇情的排程更新）
    doc.index = casGdpIndex(hist, prev && prev.index ? prev.index.bIn : 0, snap.active7, ext.b);
    doc.ext = { ok: ext.ok, quarter: ext.quarter || "", stale: !!ext.stale, yoy: ext.ok ? ext.yoy : 0 };
    doc.gap = casBookGap(snap, doc.opening);
    doc.audit = !!casEconActive(ECON_EVENTS, day).audit; // 全館對帳日（E8）：日報多印壹行對帳差
    if (doc.gap !== 0) console.error("賭場記帳：全館的帳對不上", day, "差", doc.gap); // 有壹條動籌碼的路沒有記到帳上
    let made = false;
    try { await ref.create({ day, data: JSON.stringify(doc), updatedAt: FieldValue.serverTimestamp() }); made = true; } catch (e) { /* 別人先建了：讀他的 */ }
    if (made) await writeEcon(doc, day); // 景氣寫回莊家：之後拚經濟撥款、門票、存款利率照這個算（shared/casino/gdp.js 的 casFxMul）
    s = await ref.get();
  }
  const rdoc = JSON.parse(s.data().data);
  if (ECON_DONE !== day) await writeEcon(rdoc, day).catch(e => console.error("日報：補寫財報失敗", e && e.message));
  return casReportView(rdoc);
}

export const casino = onCall(async req => {
  const me = await needMember(req);
  const { act } = req.data || {};
  const d = req.data || {};
  const lk = act === "hit" || act === "stand" || act === "split" ? "deal" : [act, d.op].filter(Boolean).join(":"); // 21 點的三個動作併成壹類
  me.lk = /^[A-Za-z:]{1,24}$/.test(lk) ? lk : "other";
  switch (act) {
    // 進賭場：錢包（第一次會建）、這一手有沒有沒打完的、舊資料有沒有可以認領的
    // 參觀者門票（11-13）：瀏覽器說展廳來了幾位（P.hallVisitors），伺服器照存檔算展廳評分、每天上限，錢包和博物館資金、修繕基金在同一個交易裡加（shared/casino/ticket.js）
    case "tickets": return play(req, me, { save: true }, ctx => {
      const sec2 = ctx.secret;
      const r = casTicketClaimKeys(ctx.w, ctx.house, ctx.P, ctx.day, d.keys, sec2, NPC_LIST, npcCounters(ctx.house.npcc), ctx.t);
      return r.ok ? Object.assign({ chips: ctx.w.chips }, r) : no(r);
    });
    // 展廳到訪時刻表（11-14，翊文：「每 150 秒來一位…接到散客裡」「就不用每 150 秒了」）：瀏覽器每 90 秒左右問壹次，照表在 at 那刻放人進展廳（有名字的 NPC＝壹位、散客壹組＝n 位），
    // 看到了就把 key 夾在下壹次 tickets 回報領分紅。只讀。回 { ok, now（伺服器現在毫秒）, feed: [{ key, kind, at, until, npc?, who?, label?, n }]（at 在現在前 120 秒到後 240 秒之間）, in: 現在展廳的人 }
    case "hallFeed": {
      const t = now(), day = taipeiDay(t), sec = await twSecret(), hs = await houseRef().get(), counters = npcCounters(hs.exists ? parse(hs).npcc : null);
      return { ok: true, now: t, day, feed: hallFeed(day, sec, NPC_LIST, counters, t - 120000, t + 240000, whCrowdMood(hs.exists ? parse(hs) : null, day)), in: Object.assign(npcPresence(day, t, sec, NPC_LIST, counters, npcCasAway(hs.exists ? parse(hs) : {}, t), whCrowdMood(hs.exists ? parse(hs) : null, day)), { rich: npcCasRich(hs.exists ? parse(hs) : null, day) }) };
    }
    // 旅客卡（決定 0096）：壹位旅客／委託人現在的狀況（理智分級、錢、在哪、今天已經去過的地方、故事線）。只讀：讀壹次莊家文件，在複本上把今天到了的幾站結到現在（不寫回去）
    case "npcCard": {
      const id = typeof d.id === "string" && d.id.length <= 40 ? d.id : "";
      if (!id || !NPC_LIST.some(x => x && x.id === id && x.kind !== "trace")) return { ok: true, card: null };
      const t = now(), day = taipeiDay(t), sec = await twSecret(), hs = await houseRef().get(), h = hs.exists ? parse(hs) : null, counters = npcCounters(h && h.npcc);
      const house = copyKeepHidden(h || {}); // 複本
      if (h) { house.reviews = []; casNpcLive(house, day, t, sec, NPC_LIST, counters); } // 今天到了的幾站（byNpc）結到現在；不寫回去
      const card = npcCardView(id, { day, nowMs: t, secret: sec, list: NPC_LIST, counters, house });
      // 好感度（旅客才有；只讀玩家自己的錢包，沒錢包就是 0）：給畫面畫等級和進度條
      if (card && npcRelKind(id) === "traveler") { const ws2 = await walletRef(me.uid).get(), v = npcRelView(ws2.exists ? casWalletFix(parse(ws2), day) : null, id, day); card.bond = { lv: v.lv, xp: v.xp, next: v.next, left: v.left }; card.taps = v.today.tap | 0;
        if (ws2.exists) card.errand = travelerOffers(casWalletFix(parse(ws2), day), day, me.uid).find(x => x.id === id) || null; }
      // 聊聊的兩個人接話（決定 0262）：跟他有接話的旅客裡，現在也在館裡的
      if (card && card.where) card.with = chatPartners(id).filter(o => { const c = npcCardView(o, { day, nowMs: t, secret: sec, list: NPC_LIST, counters, house }); return !!(c && c.where && c.where.at !== "cellar"); });
      return { ok: true, card };
    }
    // 館友證的「賭場」頁（11-21）：成就、換到的小獎、本週收藏、財產的摘要。只讀：不建錢包、不寫任何東西（沒進過賭場＝全空）；欄位寫在 shared/casino/pass_view.js
    case "pass": {
      const ws = await walletRef(me.uid).get(), day = taipeiDay(now()), w = casWalletFix(parse(ws), day);
      return Object.assign({ ok: true, entered: ws.exists }, casPassView(w, wkDefOf(w), day));
    }
    // 新牌桌遊戲（決定 0150）：佩佩轉盤 wheel、差壹畫 miscount。d.bets＝[{ id, bet }]。info：兩個遊戲的格子、賠率、現在能押多少（不動錢）。錢走莊家（來源 bj＝牌桌），規則在 shared/casino/side_bets.js
    case "sbInfo": return play(req, me, {}, ctx => shape(ctx, { info: { wheel: casWheelInfo(ctx.house, ctx.day), miscount: casMiscountInfo(ctx.house, ctx.day) } }));
    case "wheel": return play(req, me, {}, ctx => { const r = casWheelSpin(ctx.w, ctx.house, ctx.day, d.bets); return r.ok ? shape(ctx, { spin: r }) : no(r); });
    case "miscount": return play(req, me, {}, ctx => { const r = casMiscountSpin(ctx.w, ctx.house, ctx.day, d.bets); return r.ok ? shape(ctx, { spin: r }) : no(r); });
    // 交代人互動（決定 0151）：d.op ＝ info（六位現在的樣子，不動東西）、tap 閒聊、visit 來訪、ask 接下臨時拜託、askDone 拜託做完、gift 送佩佩（d.item ＝ { kind, key }）；heard（d.id ＝ 交代人或旅客的 id、d.ids ＝ 聽過的句子 id，最多 10 句）、log（讀交談紀錄：log 是交代人那六本、travelers 是旅客的本子）。規則在 shared/social/giver.js
    case "giver": {
      const op = String(d.op || ""), day = taipeiDay(now());
      if (op === "heard" || op === "log") { // 交談紀錄放自己的文件，錢包不用跟著讀寫（每次呼叫 casino 都整份讀寫錢包）
        const ref = db().doc(`casinoNpcLog/${me.uid}`);
        if (op === "log") { const sn = await ref.get(); const lg = giverLogFix(sn.exists ? JSON.parse(sn.data().data) : null); return { ok: true, log: lg.g, travelers: lg.t }; }
        const added = await db().runTransaction(async tx => { const sn = await tx.get(ref), r = giverLogAdd(parse(sn), String(d.id || ""), d.ids, day); if (r.added) put(tx, ref, r.doc); return r.added; });
        return { ok: true, added };
      }
      const acts = op === "askDone" ? await readActs(me.uid, day) : {};
      return play(req, me, { save: op === "gift" || op === "taskDone" }, ctx => { const r = giverRun(ctx, d, acts); return r.ok ? { ok: true, giver: r, chips: ctx.w.chips } : no(r); }); // 不用 shape（那是整個銀行畫面，閒聊壹下不用算）
    }
    case "report": return { ok: true, report: await casReport() };
    // 旅客留言簿（圖書館）：NPC 評價的完整歷史，只讀。d.day 要看哪壹天（沒給＝有資料的最新壹天）、d.who 只看某位（名字或 id）、d.limit 最多幾則（≤ 50）。
    // 回 { ok, day, items: [{ id, who, npc, text, stars, at, day }]（新的在前）, total 這壹天符合的共幾則, prevDay／nextDay 前後有資料的日子或 null }
    case "reviews": {
      const col = db().collection("npcReviews"), want = typeof d.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.day) ? d.day : null;
      let doc = null, day = want;
      if (want) { const s = await col.doc(want).get(); doc = s.exists ? s.data() : null; }
      else { const q = await col.orderBy("day", "desc").limit(1).get(); if (!q.empty) { doc = q.docs[0].data(); day = doc.day || q.docs[0].id; } }
      if (!day) return { ok: true, day: null, items: [], total: 0, prevDay: null, nextDay: null };
      const pq = await col.where("day", "<", day).orderBy("day", "desc").limit(1).get(), nq = await col.where("day", ">", day).orderBy("day", "asc").limit(1).get();
      const pick = casReviewsPick(doc && doc.items, typeof d.who === "string" ? d.who.slice(0, 40) : "", d.limit);
      return { ok: true, day, items: pick.items, total: pick.total, prevDay: pq.empty ? null : pq.docs[0].id, nextDay: nq.empty ? null : nq.docs[0].id };
    }
    case "peek": { // 狀態列的籌碼（只讀，不建錢包；還沒進過賭場就是開場的數字）
      if (casGiftWho(me.nick)) await playCore(me, null, { writeAnyway: true, save: true }, () => ({ ok: true })).catch(e => console.error("文化部資助：失敗", e && e.message)); // 該收文化部資助的人：進館就到（沒有就什麼都不做）
      await casReport().catch(e => console.error("日報：產生失敗", e && e.message)); // 每天第一個進館的人觸發日報（景氣指數靠它每天更新）
      const ws = await walletRef(me.uid).get();
      const w = casWalletFix(parse(ws), taipeiDay(now()));
      if (w.title) { // 有戴稱號的人，進館時把稱號補到 titles（以前戴的、上次沒寫成功的）；沒稱號的人不多讀存檔
        const S = parse(await saveRef(me.uid).get());
        await publishTitle(me.uid, titlePublish(w, S && S.profiles && S.profiles.challenge ? S.profiles.challenge : null));
      }
      if (w.work) await publishWork(me.uid, w, me.nick); // 在地下工作的：理智每天變，館主連上時更新給館友看（決定 0064 第三部分）
      const hs = await houseRef().get(); // 大廳導覽圖銀行的「新」：館外幾支股票的價自從上次看過之後變過（只讀，不寫）
      const stockFresh = hs.exists ? casStockFreshN(w, parse(hs)) : 0;
      return { ok: true, pool: hs.exists ? casPoolView(parse(hs), taipeiDay(now()), now()) : null, chips: w.chips, packs: casPacksLeft(w), swap: casSwapTodo(w), econ: casEconLeft(w, taipeiDay(now())), work: casWorkView(w), mustWork: casMustWork(w), debt: Math.max(0, -w.chips), stockFresh, policy: hs.exists ? casPolicyView(parse(hs), taipeiDay(now())) : null, npcSan: hs.exists ? nwSanPublic(parse(hs)) : null, crowdMood: hs.exists ? whMoodPublic(parse(hs)) : null, upcoming: casUpcoming(casEconUpcoming(ECON_EVENTS, taipeiDay(now())), casInFestUp(FEST_DAYS, taipeiDay(now())), taipeiDay(now())), npcc: hs.exists ? npcPublic(parse(hs).npcc) : null, ...(await npcNowView(hs.exists ? parse(hs) : null)) }; // packs、econ：「今天」清單要的（ui_today.js）
    }
    // 海底打撈（新的地下收藏庫，12-22）：畫面只說過了哪一場；認不認得、今天幾次、撈到多少都是這裡算。新的地下打開以後才有
    // 昨天出發、過了早上五點才走完的（12-25）：照出發那天找場景；是不是真的，伺服器查那壹隊的紀錄。次數算今天的
    case "cellarDive": { const from = await seaDay(me.uid, d.run, d.scene, taipeiDay(now())); return play(req, me, {}, ctx => {
      const sc = typeof d.scene === "string" ? sceneOf(d.scene, from || ctx.day) : null; if (!sc) return no({ reason: "不認得這一場" });
      const r = casCellarDive(ctx.w, ctx.house, sc, ctx.day, undefined, eventLive(eventsFromWeeks(EVENT_WEEKS), "cellarChips", ctx.t));
      return r.ok ? { ok: true, found: r.found, bonus: r.bonus || 0, t: r.t == null ? null : r.t, chips: ctx.w.chips } : no(r);
    }); }
    // 限時活動「壹起下去」的籌碼（決定 0236）：畫面只給場次編號；是不是活動裡出發、兩個以上真人走完、有沒有你，伺服器查那壹隊的紀錄
    case "coopGift": {
      const ev = await giftEvent(me.uid, d.run); if (!ev) return no({ reason: "這壹場沒有活動的籌碼" });
      return play(req, me, {}, ctx => { const r = casCoopGift(ctx.w, ctx.house, ev); return r.ok ? { ok: true, found: r.found, chips: ctx.w.chips } : Object.assign(no(r), { dup: !!r.dup }); });
    }
    // 交委託拿籌碼（決定 0062）：畫面只說交了今天的哪幾張，給多少、一天幾張、同一張不重複都是這裡算
    case "job": return play(req, me, {}, ctx => {
      const r = casJobChips(ctx.w, ctx.house, d.slots, ctx.day, undefined, d.clients, me.uid);
      return r.ok ? { ok: true, found: r.found, n: r.n, chips: ctx.w.chips } : no(r);
    });
    // 拚經濟（決定 0052）：結果、莊家的錢、錢包都在這個交易裡算；一人一天幾次、連點都在這裡擋（交易一個一個排隊，第二下看到的已經是新的次數）。畫面只拿到結果和要跳的字
    case "econ": return play(req, me, {}, actEcon);
    case "econCard": return play(req, me, {}, ctx => actEconCard(ctx, d));
    // 實況和斗內（決定 0053）：誰在播、開播、下播、斗內。連點、一天幾次、收款上限都在這個交易裡擋
    case "live":
    case "liveOn":
    case "liveOff":
    case "donate": return liveAct(me, act, cryptoRng);
    case "open": {
      return play(req, me, { legacy: true, save: true, writeAnyway: true }, ctx => {
        const peek = casLegacyPeek(ctx.w, ctx.legacy);
        const loanNotes = casLoanTakeNotes(ctx.w); // 「Yuga 來收錢了」：進賭場時說壹次（決定 0064）
        const sw = casSignWeekChips(ctx.w, ctx.S, ctx.day); // 全簽到送籌碼：簽滿那時沒連上，進賭場補發（翊文 11-11）
        const ach = casThemeAch(ctx.w, ctx.P, ctx.day); // 圖鑑主題頁全收：稱號「策展助理」，拿到要跳提示
        if (sw.n) loanNotes.push(`這週全簽到，Yuga Bot 加送你 ${casNum(sw.chips)} 籌碼！`);
        return shape(ctx, { legacy: peek, loanNotes, ach, sanity: ctx.P && Number.isFinite(ctx.P.sanity) ? ctx.P.sanity : null });
      });
    }
    case "deal": { const r = await play(req, me, { save: true, act: "casino" }, ctx => actDeal(ctx, d)); if (r && r.ok !== false) await markAct(me.uid, "casino", taipeiDay(now())); return r; } // 每日任務「打壹手 21 點」的證據（決定 0146）
    case "hit":
    case "split": return play(req, me, { save: true }, ctx => actHitStand(act, ctx, d));
    case "stand": return play(req, me, { save: true }, ctx => actHitStand(act, ctx, d));
    case "relief": return play(req, me, {}, actRelief);
    case "truckItem": return play(req, me, {}, ctx => { const r = casTruckBuy(ctx.w, ctx.house, String(d.k || ""), { id: d.id, day: String(d.day || ""), had: d.had | 0 }, ctx.day); return r.ok ? shape(ctx, { bought: r }) : no(r); }); // 在餐車買牌桌道具
    case "metaBuy": return play(req, me, {}, ctx => { const r = casMetaBuy(ctx.w, ctx.house, d.id); return r.ok ? shape(ctx, { bought: r }) : no(r); }); // 在精品部買元宇宙眼鏡（決定 0288）
    case "ringBuy": return play(req, me, {}, ctx => { const r = casRingBuy(ctx.w, ctx.house, String(d.k || ""), d.id); return r.ok ? shape(ctx, { bought: r }) : no(r); }); // 在餐車買戒指、手錶
    case "ringWear": { const seated = await atHoldem(me.uid); return play(req, me, {}, ctx => { const r = casRingWear(ctx.w, String(d.k || ""), seated); return r.ok ? shape(ctx, { wore: r }) : no(r); }); } // 換戴哪壹只
    case "peddler": return play(req, me, {}, ctx => { const r = casPedBuy(ctx.w, ctx.house, String(d.k || ""), ctx.day, ctx.t, ctx.secret); return r.ok ? shape(ctx, { bought: r }) : no(r); }); // 跟兜售的人買眼鏡（決定 0274）
    case "bank": { const r = await play(req, me, {}, ctx => actBank(ctx, d)); if (r && r.ok !== false && String(d.op || "") === "put") await markAct(me.uid, "bank", taipeiDay(now())); return r; } // Yuga Bot 銀行：活存、定存（每日任務「存壹筆」只算存活存，決定 0146）（11-13）
    case "bankHall": return play(req, me, {}, ctx => shape(ctx));
    case "used": return play(req, me, { writeAnyway: true }, ctx => { // 館內股票：手作坊今天有人做過佩佩（網頁做完壹隻叫壹次；壹天壹次，其他店伺服器自己記）
      if (String(d.store || "") !== "craft") return no({ reason: "沒有這個動作" });
      casInUsed(ctx.w, ctx.house, "craft", ctx.day);
      return shape(ctx);
    });
    case "fx": if (String(d.op || "") === "chart") { const h = { }; casFxApply(h, await stocksFx()); return casFxChart(h, String(d.id || ""), String(d.tf || "line"), taipeiDay(now())); } return play(req, me, {}, ctx => actFx(ctx, d)); // 外匯（決定 0171）；chart 走勢圖只讀，不進交易
    case "fxm": return play(req, me, {}, ctx => actFxm(ctx, d)); // 外匯保證金帳戶（決定 0179）
    case "fxa": return play(req, me, {}, ctx => actFxa(ctx, d)); // 外資帳戶（決定 0177）
    // 走勢圖的 7 日、30 日（12-15）：每天的開高低收，只讀 stocksDaily/{tw|us}，不碰錢包
    case "stockHist": { const mk = d.mk === "us" ? "us" : d.mk === "tw" ? "tw" : d.mk === "grp" ? "grp" : null; if (!mk) return { ok: false, reason: "市場不對" }; const arc = await ohlcRead(db(), mk), q = mk === "grp" ? null : await bothQuotes(stocksTw, stocksUs), sp = q && q[mk] && q[mk].sp; return Object.assign({ ok: true, mk }, sp ? stockSplitHist(arc, sp) : arc); }
    case "stock": return play(req, me, {}, ctx => actStock(ctx, d)); // 股票：買、賣（11-14） // 銀行廳打開時拿壹次（回答裡的 bankHall，每個賭場動作的回答也都有）
    case "advisor": return play(req, me, {}, ctx => actAdvisor(ctx, d)); // 還款專員：同意延期（決定 0093 第 3 件）
    case "risk": return play(req, me, {}, ctx => { const r = casRiskSet(ctx.w, d.answers, ctx.t); return r.ok ? shape(ctx, { risk: r.risk }) : no(r); }); // 投資人風險屬性問卷（只是好玩，不擋申購、不動錢）：伺服器自己重算分數，存進 w.risk（shared/casino/risk.js）
    case "borrow": return play(req, me, {}, ctx => actBorrow(ctx, d));
    case "repay": return play(req, me, {}, ctx => actRepay(ctx, d));
    case "loanSplit": return play(req, me, {}, ctx => { const r = casLoanSplit(ctx.w, d.id, d.k, d.g, ctx.day, ctx.house); return r.ok ? shape(ctx, { lines: r.lines }) : no(r); }); // 轉分期（決定 0114）
    case "workStart":
    case "workCheer":
    case "workEnd": {
      let wAfter = null;
      const r = await play(req, me, { save: true }, ctx => { const x = actWork(act, ctx, d); wAfter = ctx.w; return x; });
      if (r && r.ok !== false && wAfter) await publishWork(me.uid, wAfter, me.nick); // 別的館友在地下看得到他（決定 0064 第三部分）
      return r;
    }
    case "workMeet": return workMeet(me, d);
    // 全簽到壹週加送籌碼（翊文 11-11）：伺服器讀存檔的簽到紀錄，壹週只送壹次
    case "signWeek": return play(req, me, { save: true }, ctx => {
      const r = casSignWeekChips(ctx.w, ctx.S, ctx.day);
      return { ok: true, n: r.n, got: r.chips, chips: ctx.w.chips };
    });
    case "pack": return play(req, me, {}, ctx => actPack(ctx, d));
    case "buy": { const r = await play(req, me, { save: true, act: "food" }, ctx => actBuy(ctx, d)); if (r && r.ok !== false) await markAct(me.uid, "food", taipeiDay(now())); return r; }
    // 每日任務、每週積分的籌碼（決定 0146）：存檔說做完、伺服器也看到做過的才付；博物館資金出，不夠就先不付
    case "taskChips": { const acts = await readActDays(me.uid); return play(req, me, { save: true }, ctx => {
      const P = ctx.P, st = P && P.story;
      if (!st) return { ok: true, items: [], short: false, chips: ctx.w.chips, got: 0, seen: [] };
      const r = casTaskChips(ctx.w, ctx.house, ctx.day, { days: casTaskDays(st.chipDue, acts, ctx.day), miles: casTaskMiles(st.weeks, ctx.day), rng: cryptoRng });
      return { ok: true, items: r.items, short: r.short, chips: ctx.w.chips, got: r.chips, seen: casTaskSeen(st.chipDue, acts) }; // seen：哪幾天結好了，網頁才拿掉
    }); }
    case "exchange": return play(req, me, { save: true }, ctx => {
      if (!ctx.P) return { ok: false, reason: "要用挑戰模式的參觀者進館，才能換" };
      const r = casExchange(ctx.w, String(d.id), ctx.P);
      if (!r.ok) return no(r);
      ctx.saveDirty = true;
      return shape(ctx, { reward: r.reward });
    });
    case "title": {
      let pub = null;
      const out = await play(req, me, { save: true }, ctx => {
        const r = casSetTitle(ctx.w, ctx.P, d.id == null ? null : String(d.id));
        if (!r.ok) return no(r);
        ctx.saveDirty = !!ctx.P;
        pub = titlePublish(ctx.w, ctx.P);
        return shape(ctx);
      });
      if (out && out.ok) await publishTitle(me.uid, pub); // 交易成功才公開
      return out;
    }
    case "hang": return play(req, me, { save: true }, ctx => {
      const r = casHang(ctx.w, ctx.P, String(d.id), !!d.on);
      if (!r.ok) return no(r);
      ctx.saveDirty = true;
      return shape(ctx);
    });
    // 每週收藏：只看進度（story 面板用）
    case "wk": return play(req, me, {}, ctx => shape(ctx));
    // 領集滿的週章（這週，或以前集滿了還沒領的週）；伺服器寫存檔，只領一次
    case "wkclaim": return play(req, me, { save: true }, ctx => {
      const label = typeof d.week === "string" && /^\d{4}-W\d{2}$/.test(d.week) ? d.week : ctx.w.wk.week;
      const r = casWkClaim(ctx.w, ctx.P, label, ctx.day);
      if (!r.ok) return no(r);
      ctx.saveDirty = true;
      return shape(ctx, { claimed: { week: label, stamps: r.reward.stamps } });
    });
    case "legacy": return play(req, me, { legacy: true }, ctx => {
      if (!emailOf(req)) return { ok: false, reason: "找不到你的 email，沒辦法認領" };
      const r = casLegacyClaim(ctx.w, ctx.legacy, ctx.uid, ctx.day);
      if (!r.ok) return no(r);
      ctx.legacyMark = r.mark; // 資料庫那邊也標起來：不能領兩次
      return shape(ctx, { claimed: { chips: r.chips, ach: r.ach, props: r.props } });
    });
    default: throw new HttpsError("invalid-argument", "不認得的動作");
  }
});
