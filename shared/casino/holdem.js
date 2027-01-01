// ================================================================
//  德州撲克（館友對館友，決定 0150，翊文 11-21）：2～6 人桌。純函式：只改傳進來的 t（桌子）、ctx（錢包、莊家），亂數走 RNG（伺服器是 cryptoRng）。
//  規劃和模擬：docs/規劃/賭場/新牌桌遊戲規劃.md 第 4 節、test/sim/casino/sim_holdem.cjs。牌力在 shared/casino/holdem_eval.js；牌的編號跟 21 點壹樣（0～51，0＝A）。
//  錢（守恆）：買入＝錢包 → 桌上的籌碼 stack；離座＝stack → 錢包；每手的注從 stack 搬到 put（底池）；結算時 put 分給贏家（扣抽水），沒人跟的部分退還；抽水進莊家（來源記 bj＝牌桌，casCount holdemRake）。
//    桌上的 stack 和 put 全館日報算「打牌中」（functions/casino/core.js 的 reportSnap）。永遠不印錢、不燒錢。
//  規則：無限注。壹手開始時只發給「坐著而且籌碼 ≥ 2 個大盲」的人（其他人這手不玩、不付盲注，叫做「等下壹手」；中途入座的也是）。
//    按鈕每手往下壹位；2 人時按鈕＝小盲、翻牌前先說話、翻牌後大盲先說話；3 人以上小盲在按鈕左邊、大盲再下壹位、翻牌前從大盲的下壹位開始、翻牌後從按鈕左邊第壹個還在的人開始。
//    邊池：每個人這手最多投入 cap（見下），投入不一樣就照層次分主池和邊池（標準做法），每個池子只有投入夠的、沒蓋牌的人能分；只有壹個人投入的那壹層（沒人跟）整層退還。
//    cap（壹天對同壹人淨輸上限 pairDay 守得住的關鍵）：每個人這手最多投入 min(自己的籌碼, 對每個同桌的人「今天還能輸多少」的最小值)，再壓到「別人最大的 cap」以內（沒人跟得起的部分沒意義）。
//      壹個人這手輸給另壹個人的錢 ≤ 兩人投入的較小者 ≤ 兩人 cap 的較小者 ≤ 兩人之間今天還能輸的，所以兩人之間的淨輸贏壹定不超過上限。
//    壹天兩人之間的帳（house.hd.pair["甲|乙"] ＝ [甲的淨輸贏, 乙的淨輸贏]）：每個池子裡，輸家投入的錢照贏家拿到的比例分給贏家（輸家記全額，贏家記扣掉那壹份抽水的）。
//    每手都抽水（底池 > 2 個大盲才抽，不用等翻牌；沒翻牌不抽會變免費轉帳）：5%、封頂 3 個大盲，照各池大小分攤。
//  時間：每人每步 turnMs；到了自動過牌（沒有要跟的）或蓋牌；連續 maxTimeouts 次超時自動離座（籌碼回錢包）。伺服器沒有計時器：畫面到時間叫 tick，casHAdvance 照時間往下走。
//  離座：還沒蓋牌的蓋牌；打牌中離座的人，剩下的籌碼先回錢包，投進底池的留在池裡（全下的照常分，贏的錢那手結束時進錢包），座位留到這手結束（seat.leaving）。
//  桌子 t：{ v, game: "holdem", pid, lv, hand, phase: "wait"｜"play"｜"over", deadline, street 0～3, board, deck, toAct, curBet, lastRaise, E（這手最大的 cap，給畫面看）, btn（按鈕的 uid）, seats, order, res（上壹手的結果）, rev }
//  座位：{ uid, nick, stack（桌上沒投入的）, put（這手總共投入）, bet（這條街投入）, cap, st: "idle"｜"in"｜"fold"｜"allin", acted, hole, s0（這手開始時的 stack）, timeouts, leaving? }
//  ctx：{ wallets: { uid: 錢包 }, house, day, hlog（陣列：每手的紀錄，伺服器寫進 casinoHoldemLog） }
// ================================================================
import { NUM } from "../core/config.js";
import { casHouseMove, casCount, casHouseWorldOut } from "./book.js";
import { nwStake } from "../world/core.js";
import { hashStr, mulberry32, secretKey, secretSeed } from "../core/logic_base.js";
import { hdNpcPlay } from "./holdem_npc.js";
import { npcCasAccept, npcCasAsk, npcCasAway, npcCasBlocked, npcCasCanTop, npcCasChance, npcCasCool, npcCasCoolLeft, npcCasFix, npcCasFree, npcCasHoldemStyle, npcCasInvitable, npcCasKeep, npcCasLate, npcCasLine, npcCasRoll, npcCasRefund, npcCasRoom, npcCasSpare, npcCasTold, npcCasTopNews, npcCasStyle , npcCasPlayKey } from "./npc.js";
import { npcCardBand } from "../npc/card.js";
import { npcMvBook, npcMvBack, npcMvCancel, npcMvClear, npcMvComing, npcMvDone, npcMvDrop, npcMvLate, npcMvLeaving, npcMvList, npcMvNo, npcMvOffWhy, npcMvShow, npcMvWait, npcMvWhere, NPC_MOVE_GAMES } from "./npc_move.js";
import { casAskAnswer, casAskEnd, casAskTry, casAskView } from "./seat_ask.js";
import { casYield, casYieldAsk, casYieldFull, casYieldOff, casYieldRun, casYieldSeen, casYieldView } from "./seat_yield.js";
import { npcRelBonus, npcRelTogether, npcRelTravelerAdd } from "../social/npcrel.js";
import { casShuffle } from "./core.js";
import { holdemName, holdemScore } from "./holdem_eval.js";
import { hiChoco, hiExtraMs, hiInk, hiNpcPlan, hiNpcShow, hiNpcTurn, hiPeek, hiPlayLeft, hiPlayed, hiRegret, hiRelabel, hiRing, hiSeatWorn, hiSeeGlow, hiSettle, hiStart, hiSwap, hiView, hiWatch } from "./holdem_items.js";
import { hiMetaAsk, hiMetaRaised, hiMetaSettle, hiMetaStart, hiMetaView } from "./holdem_meta.js";
import { casRadioPlay, casTuneView } from "./tune.js";
import { hdNpcMade, hdNpcPre } from "./holdem_npc.js";
import { hdSayAct, hdSayBoard, hdSayEnd, hdSayItem, hdSayLeave, hdSaySit, hdSayStart, hdSayText } from "./holdem_say.js";

const hdN = v => (Number.isFinite(+v) ? Math.floor(+v) : 0);
// 盲注記在桌子上（t.bl，開桌那刻的盲注）：以後級距清單改了（11-22 前面加了入門桌，編號後移），已經開著的桌子盲注也不會變。沒有 t.bl 的舊桌（11-22 以前開的）照當時的三級編號
const HD_OLD_LEVELS = [[5000, 10000], [50000, 100000], [500000, 1000000]];
const hdBlinds = t => { const L = Array.isArray(t.bl) && t.bl.length === 2 ? t.bl : HD_OLD_LEVELS[t.lv] || NUM.casino.holdem.levels[0]; return { sb: L[0], bb: L[1] }; };
export const casHSeats = t => t.order.map(id => t.seats[id]).filter(Boolean);
const hdPairKey = (a, b) => [a, b].sort().join("|");
// 從 uid 的下壹位開始、轉壹圈（uid 自己排最後；uid 不在桌上就從頭）
const hdAfter = (t, uid) => { const i = t.order.indexOf(uid); return i < 0 ? t.order.slice() : t.order.slice(i + 1).concat(t.order.slice(0, i + 1)); };
const hdDealt = t => casHSeats(t).filter(s => s.hole.length > 0);
const hdAlive = t => hdDealt(t).filter(s => s.st === "in" || s.st === "allin");
// ---------- 旅客 NPC（決定 0150 補充二）：座位多 npc: { id, style, host, until, said 這手說了幾句, recent 最近說過的, bye 打完這手要走 }；uid 是 "npc:<旅客 id>"，沒有錢包 ----------
// 籌碼從他自己的存款來（nwStake，來源 npcBj，跟 21 點壹樣）：留在桌上、不算「打牌中」（莊家帳上已經有這筆）；每手結算後他的淨輸贏 Δ 讓莊家帳跟著增減（casHouseMove npcBj），離座把剩下的放回他的存款。
// 額度：每手最多投入 min(籌碼、他拿得出的錢)；一天輸贏沒有上限（決定 0257）
const hdIsNpc = s => !!(s && s.npc);
// 賭神版（決定 0272，規則在 holdem_items.js）：開桌時記在 t.ed，之後不改；沒有這欄＝傳統版
const hdGod = t => !!NUM.casino.holdem.items.on && t.ed === "god";
const hdNpcData = (ctx, id) => (Array.isArray(ctx.npcList) ? ctx.npcList : []).find(x => x && x.id === id) || null;
const hdPl = (ctx, a, b) => (hdIsNpc(a) || hdIsNpc(b) ? Infinity : casHPairLeft(ctx.house, ctx.day, a.uid, b.uid));
function hdNpcCap(ctx, s) {
  const n = hdNpcData(ctx, s.npc.id), C = NUM.casino.npcCas;
  if (!n || !n.budget) return 0;
  const R = npcCasRoom(ctx.house, ctx.day, n, s.stack); // 桌上的籌碼還是他的
  if (!R.ok) return 0;
  return Math.max(0, Math.min(s.stack, R.have));
}
// 坐下時想帶多少（決定 0261）：桌上館友現在籌碼的平均 × 0.8～1.1（r 是 0～1 的骰子），最少是風格決定的大盲數、最多是館友自己的買入上限。
// 離桌中、籌碼用完的館友不算。沒給桌子或骰子就是最少那個數
function hdNpcWant(n, bb, t, r) {
  const H = NUM.casino.holdem, floor = (H.npcBuyBB[npcCasHoldemStyle(n)] || H.npcBuyBB.basic) * bb;
  const have = t ? casHSeats(t).filter(s => !hdIsNpc(s) && !s.leaving).map(s => s.stack + (t.phase === "play" ? s.put : 0)).filter(x => x > 0) : [];
  if (!have.length) return floor;
  const [lo, hi] = H.npcBuyMatch, avg = have.reduce((a, x) => a + x, 0) / have.length;
  return Math.max(floor, Math.min(casHBuyLimits(t).max, Math.round(avg * (lo + (hi - lo) * r))));
}
// 坐下時實際帶多少：想帶的、他拿得出的錢、買入上限，三個取最小
function hdNpcBuy(ctx, n, bb, t, r = 0) {
  const R = npcCasRoom(ctx.house, ctx.day, n);
  if (!R.ok) return 0;
  return Math.max(0, Math.min(R.have, hdNpcWant(n, bb, t, r), NUM.casino.holdem.buyMax));
}
// 錢給座位：NPC 的回已知世界，真人的進錢包。回傳有沒有成功（真人的錢包不在就不動）
function hdPay(ctx, s, amt) {
  if (hdIsNpc(s)) { npcCasRefund(ctx.house, s.npc.id, amt); return true; }
  const w = ctx.wallets[s.uid];
  if (!w) return false;
  w.chips += amt;
  return true;
}
const hdFreeNpc = (ctx, s, pid) => { if (hdIsNpc(s)) npcCasFree(ctx.house, s.npc.id, pid); };
// 還在座的 NPC：時間到、額度用完（cap 不到 2 個大盲）就離座（兩手之間才走）。壹手結束、看結果的時候先說要走（bye），位子還在，泡泡才有地方掛（12-25）
const hdNpcDone = (t, ctx, s, at) => at >= s.npc.until || hdNpcCap(ctx, s) < 2 * hdBlinds(t).bb;
function hdNpcSweep(t, ctx, now) {
  if (t.phase === "play") return;
  // 待到很晚的旅客（late）：帶他的館友走了、或他已經在別桌，就走；還在就續記他在這桌
  const gone = s => s.npc.late && (!t.seats[s.npc.host] || !npcCasKeep(ctx.house, ctx.day, s.npc.id, t.pid, s.npc.host, now, "holdem"));
  const moving = s => !!npcMvLeaving(ctx.house, s.npc.id, now, t.pid, "holdem"); // 別桌約走的（決定 0278）
  const go = casHSeats(t).filter(s => hdIsNpc(s) && (s.npc.bye || moving(s) || gone(s) || hdNpcDone(t, ctx, s, now)));
  for (const s of go) { if (moving(s)) hdMoveSay(t, ctx, s, "moved"); else if (!s.npc.bye) hdSayLeave(t, ctx, s); casHLeave(t, s.uid, ctx, now, true); }
}

// ---------- 別桌的旅客（決定 0278，npc_move.js） ----------
const hdMoveSay = (t, ctx, s, kind) => hdSayText(t, ctx, s, npcCasLine((ctx.npcList || []).find(x => x && x.id === s.npc.id), kind, secretKey(`${ctx.secret || ""}|${ctx.day}|${s.npc.id}|${t.pid}|${kind}|${t.hand}`, ctx.day), s.npc.recent));
// 放人（兩手之間；牌打著就先說一句）、收人、把「誰要過來」記在桌上給畫面看。回傳有沒有改到東西
function hdMove(t, ctx, now) {
  if (!ctx.house || !ctx.house.npcCas) return false;
  let changed = false;
  for (const s of casHSeats(t).filter(hdIsNpc)) {
    const w = npcMvLeaving(ctx.house, s.npc.id, now, t.pid, "holdem");
    if (!w) { if (s.npc.going) { delete s.npc.going; changed = true; } continue; }
    if (t.phase === "wait" || (t.phase === "over" && now >= t.deadline)) { hdMoveSay(t, ctx, s, "moved"); casHLeave(t, s.uid, ctx, now, true); changed = true; }
    else if (!s.npc.going) { s.npc.going = NPC_MOVE_GAMES[w.g]; hdMoveSay(t, ctx, s, "moving"); changed = true; }
  }
  // 約定說他在這桌、其實沒有椅子：記號拿掉（原桌早就收了他）
  for (const [id, w] of Object.entries(ctx.house.npcCas.wait || {})) if (w && w.from === t.pid && (w.fg === "holdem" || (!w.fg && !(((ctx.house.npcCas.at || {})[id] || {}).until > now))) && !t.seats["npc:" + id] && ((ctx.house.npcCas.at || {})[id] || {}).pid === t.pid) { npcCasFree(ctx.house, id, t.pid); changed = true; }
  for (const [id, w] of npcMvComing(ctx.house, now, t.pid, "holdem")) {
    if ((ctx.house.npcCas.at || {})[id]) continue; // 原桌還沒放人
    const n = (ctx.npcList || []).find(x => x && x.id === id), h = t.seats[w.host], bb = hdBlinds(t).bb;
    const no = !n || !h || h.leaving || casYieldFull(t, NUM.casino.holdem.seats) || casHSeats(t).filter(hdIsNpc).length >= NUM.casino.npcCas.tableMax || npcMvWhere(ctx.house, id, now, t.pid, "holdem") === "dive";
    const news = !no && npcCasTopNews(ctx.house, ctx.day, n), stack0 = no ? 0 : hdNpcBuy(ctx, n, bb, t, mulberry32(secretSeed(`${ctx.secret || ""}|${ctx.day}|${id}|${t.pid}|hdmove|${t.hand}`, ctx.day))());
    npcMvDrop(ctx.house, id);
    changed = true;
    if (stack0 >= 2 * bb && hdNpcSeat(t, ctx, n, w.host, now, stack0, news, "arrive", "mv")) npcMvDone(ctx.house, id, now);
    else if (n) hdSayText(t, ctx, hdGuest(id, n.name), "抱歉，這次過不去了。");
  }
  if (hdComing(t, ctx, now)) changed = true;
  return changed;
}
// 館友坐下（或排隊）把位子坐滿了：約好還沒到的當場取消（後約的先），旅客留在原桌
function hdComingTrim(t, ctx, now) {
  if (!ctx || !ctx.house || !ctx.house.npcCas || now == null) return;
  const list = npcMvComing(ctx.house, now, t.pid, "holdem").sort((a, b) => b[1].until - a[1].until), over = t.order.length + casYield(t).length + list.length - NUM.casino.holdem.seats;
  if (over <= 0 || !list.length) return;
  for (const [id, w] of list.slice(0, over)) {
    npcMvDrop(ctx.house, id); npcMvBack(ctx, w);
    const n = (ctx.npcList || []).find(x => x && x.id === id);
    if (n) hdSayText(t, ctx, hdGuest(id, n.name), "坐滿了啊，下次吧。");
  }
  hdComing(t, ctx, now);
}
// 沒坐下的旅客也要講得出話
const hdGuest = (id, name) => ({ uid: "npc:" + id, nick: name, npc: { said: 0, recent: [] } });
function hdComing(t, ctx, now) {
  const list = npcMvShow(ctx.house, now, t.pid, "holdem", ctx.npcList);
  if (JSON.stringify(list) === JSON.stringify(t.coming || [])) return false;
  for (const x of npcMvLate(t.coming, list, now)) if (!t.seats["npc:" + x.id]) hdSayText(t, ctx, hdGuest(x.id, x.name), "我那手打太久了，下次吧。");
  if (list.length) t.coming = list; else delete t.coming;
  return true;
}
// 約的人收回
export function casHNpcCancel(t, ctx, uid, npcId, now) {
  const w = npcMvWait(ctx.house, npcId, now);
  if (!npcMvCancel(ctx.house, npcId, now, t.pid, "holdem", uid)) return { ok: false, write: false, reason: "沒有在等他了" };
  npcMvBack(ctx, w);
  hdComing(t, ctx, now);
  return { ok: true };
}
// 讓他帶著籌碼坐下。錢拿不出 2 個大盲回 null（什麼都沒改）。kind：坐下說哪一種話
function hdNpcSeat(t, ctx, n, uid, now, stack0, news, kind, key) {
  const H = NUM.casino.holdem, B = hdBlinds(t), hs = ctx.house, sec = ctx.secret || "", npcId = n.id, list = ctx.npcList || [], w = ctx.wallets && ctx.wallets[uid];
  const got = nwStake(hs, npcId, stack0, x => casHouseWorldOut(hs, "npcBj", x, NUM.casino.world)); // 籌碼從他的存款來；到不了 2 個大盲就不坐（還回去）
  if (got < 2 * B.bb) { npcCasRefund(hs, npcId, got); return null; }
  const late = npcCasLate(ctx.day, npcId);
  npcCasAccept(hs, ctx.day, n, t.pid, uid, now, sec, "holdem");
  const rnd = mulberry32(secretSeed(`${sec}|${ctx.day}|${npcId}|${t.pid}|hdstay|${key}`, ctx.day)), until = now + (H.npcStay[0] + Math.floor(rnd() * (H.npcStay[1] - H.npcStay[0] + 1))) * 60000;
  if (!late) hs.npcCas.at[npcId].until = until;
  const seat = { uid: "npc:" + npcId, nick: n.name, stack: got, put: 0, bet: 0, cap: 0, st: "idle", acted: false, hole: [], s0: 0, timeouts: 0, npc: { id: npcId, style: npcCasHoldemStyle(n), play: npcCasPlayKey(n), host: uid, until: late ? Math.max(late, until) : until, late: !!late, said: 0, recent: [] } };
  t.seats[seat.uid] = seat; t.order.push(seat.uid);
  if (w) npcRelTravelerAdd(w, npcId, ctx.day, "invite", list); // 邀請被答應：旅客好感度 +1
  const line = k => npcCasLine(n, k, secretKey(`${sec}|${ctx.day}|${npcId}|${t.pid}|${k}|${key}`, ctx.day));
  if (news) { hdSayText(t, ctx, seat, line("broke")); npcCasTold(hs, ctx.day, npcId); }
  const said = line(news ? "again" : kind); hdSayText(t, ctx, seat, said); hdSaySit(t, ctx, seat.uid);
  if (t.phase === "wait") casHStart(t, ctx, now);
  return { seat, line: said, until };
}
// 輪到 NPC 就讓他馬上動作（伺服器做，不等計時），連續做到輪到真人或這手結束
function hdNpcRun(t, ctx, now) {
  const slow = []; // 這次旅客做的每一下，畫面要停多久（記在紀錄上）
  for (let k = 0; k < 80 && t.phase === "play"; k++) {
    const s = t.seats[t.toAct];
    if (!s || !hdIsNpc(s)) break;
    const used = hdGod(t) && hiNpcTurn(t, s.uid, ctx); // 旅客先決定要不要用眼鏡、變牌，用完照新的牌想
    const toy = !used && hdGod(t) ? hiNpcShow(t, s.uid, ctx) : null; // 吃朱古力、轉戒指：只是動作
    if (used || toy) hdSayItem(t, ctx, s.uid, HI_SAY[used ? used.k : toy]);
    const think = hdThink(t, s, ctx) + (used || toy ? NUM.casino.holdem.think.item : 0), pre = [s.stack, s.bet, s.put, s.st], seq = t.acts | 0;
    const toCall = t.curBet - s.bet, maxTo = s.bet + hdRoom(s), pot = casHSeats(t).reduce((a, x) => a + x.put, 0);
    // 不用再放籌碼就能比牌：直接跟
    // 有自己打法的（決定 0259）：看得到的只有同桌誰還在、誰全下，和自己這條街加過注沒有
    const seen = {};
    for (const o of casHSeats(t)) if (o !== s && hdIsNpc(o) && o.npc.play) seen[o.npc.play] = { in: o.st === "in" || o.st === "allin", allin: o.st === "allin" };
    const raised = (t.log || []).some(x => x.uid === s.uid && x.street === t.street && x.a === "raise");
    const pl = toCall > 0 && hdRoom(s) === 0 ? { a: "call" } : hdNpcPlay(NUM.casino.npcCas.play[s.npc.play], s.npc.style, { seen, raised, tilt: !!s.npc.tilt, hole: s.hole, board: t.board, toCall, pot, bet: s.bet, curBet: t.curBet, minTo: Math.min(t.curBet + t.lastRaise, maxTo), maxTo, bb: hdBlinds(t).bb });
    const act = hdGod(t) ? hiNpcPlan(t, s.uid, pl, t.board.length ? hdNpcMade(s.hole, t.board).lv : hdNpcPre(s.hole), ctx) : pl; // 看到的牌、別人轉的戒指
    s.npc.quirk = act.why || ""; // 這壹下是他的個性使出來的：說那幾句（holdem_say.js）
    let r = hdAct(t, s.uid, act.a, act.to, ctx, now);
    if (r.ok && s.npc.tilt && (act.a === "raise" || act.a === "allin")) s.npc.tilt = false; // 賭氣只有壹下
    if (!r.ok) r = hdAct(t, s.uid, toCall > 0 ? "fold" : "check", 0, ctx, now);
    if (!r.ok) break;
    const x = t.log && t.log[t.log.length - 1];
    if (x && x.uid === s.uid && (t.acts | 0) > seq) { Object.assign(x, { k: t.acts | 0, pre, think }); slow.push(x); }
  }
  // 太長照比例縮短。演這些的時間補給下一位（館友的倒數、看結果的時間）
  const C = NUM.casino.holdem.think, all = slow.reduce((a, x) => a + x.think, 0), f = all > C.most ? C.most / all : 1;
  slow.forEach(x => { x.think = Math.floor(x.think * f); });
  if (all && t.deadline != null) t.deadline += slow.reduce((a, x) => a + x.think, 0);
}
// 停多久：只看要跟多大的注、是誰、亂數。不能看牌，不然看時間就猜得到
function hdThink(t, s, ctx) {
  const C = NUM.casino.holdem.think, toCall = t.curBet - s.bet, pot = casHSeats(t).reduce((a, x) => a + x.put, 0);
  const hard = toCall > 0 && (toCall >= pot * C.bigPot || (t.street === 0 && t.curBet > hdBlinds(t).bb) || casHSeats(t).some(x => x.st === "allin"));
  const [lo, hi] = hard ? C.hard : C.easy, r = mulberry32(hashStr(`${ctx.day}|${t.pid}|${t.hand}|${t.acts | 0}|${s.uid}|think`))();
  return Math.round((lo + (hi - lo) * r) * (C.who[s.npc.id] || 1));
}

export function casHNew({ pid, lv, now, ed }) {
  const L = Number.isInteger(lv) && lv >= 0 && lv < NUM.casino.holdem.levels.length ? lv : 0;
  return { v: 3, ...(ed === "god" && NUM.casino.holdem.items.on ? { ed: "god" } : {}), game: "holdem", pid, lv: L, bl: NUM.casino.holdem.levels[L].slice(), hand: 0, phase: "wait", deadline: null, street: 0, board: [], deck: [], toAct: null, curBet: 0, lastRaise: 0, E: 0, btn: null, seats: {}, order: [], res: null, rev: 0, at: now, askNext: now + NUM.casino.npcCas.ask.firstMs };
}
// 買入的最少、最多（第一次坐下最少 buyMinBB 個大盲；桌上的籌碼最多 min(buyMax, buyMaxBB 個大盲)）
export function casHBuyLimits(t) {
  const C = NUM.casino.holdem, bb = hdBlinds(t).bb;
  return { min: C.buyMinBB * bb, max: Math.min(C.buyMax, C.buyMaxBB * bb) };
}
// 今天對同壹人還能投入多少（house.hd.pair 是今天兩人之間的淨輸贏，壹天壹換）
function hdHd(house, day) {
  if (!house.hd || typeof house.hd !== "object" || house.hd.day !== day) house.hd = { day, pair: {} };
  if (!house.hd.pair || typeof house.hd.pair !== "object") house.hd.pair = {};
  return house.hd;
}
// house.hd.pair["甲|乙"] ＝ [甲的淨輸贏, 乙的淨輸贏]（uid 排序後的順序；贏的人要扣抽水，所以兩個數字不一定相反）。每個人最多輸 pairDay：下壹手最多投入 ＝ 兩人「還能輸多少」較小的那個
export function casHPairLeft(house, day, a, b) {
  const p = hdHd(house, day).pair[hdPairKey(a, b)], n1 = hdN(Array.isArray(p) ? p[0] : 0), n2 = hdN(Array.isArray(p) ? p[1] : 0);
  return Math.max(0, NUM.casino.holdem.pairDay + Math.min(n1, n2));
}

// ---------- 坐下、補籌碼 ----------
// 這筆買入行不行（不管有沒有位子）。回傳原因或 null。排隊的時候查壹次，讓位那壹刻再查壹次
function hdBuyNo(t, s, amount, w) {
  const C = NUM.casino.holdem, lim = casHBuyLimits(t), n = hdN(amount);
  if (!C.on) return "德州撲克現在不開。";
  if (!w) return "你還沒有錢包。";
  if (!(+amount === n) || n < 1) return "買入要壹個整數。";
  if (s && t.phase === "play" && s.st !== "idle") return "這手打完再補。";
  if (!s && n < lim.min) return `第壹次最少買 ${lim.min.toLocaleString("en-US")}。`;
  if ((s ? s.stack : 0) + n > lim.max) return `桌上最多 ${lim.max.toLocaleString("en-US")}。`;
  if (n > w.chips) return "籌碼不夠。";
  return null;
}
// 坐下（或補籌碼）：錢只在這裡從錢包扣
function hdSit(t, uid, nick, n, w, ctx) {
  let s = t.seats[uid];
  const have = s ? s.stack : 0;
  if (!s) { s = { uid, nick, stack: 0, put: 0, bet: 0, cap: 0, st: "idle", acted: false, hole: [], s0: 0, timeouts: 0 }; t.seats[uid] = s; t.order.push(uid); }
  s.nick = nick; s.timeouts = 0;
  w.chips -= n; s.stack += n;
  if (!have && ctx) hdSaySit(t, ctx, uid);
  return s.stack;
}
// 讓位給館友要用的（seat_yield.js，決定 0246）
const hdYieldNpcs = t => casHSeats(t).filter(s => hdIsNpc(s) && !s.leaving);
const hdYield = (t, ctx, now) => ({
  seats: NUM.casino.holdem.seats,
  npcs: () => hdYieldNpcs(t),
  check: q => hdBuyNo(t, null, q.amount, ctx.wallets[q.uid]),
  sit: q => { hdSit(t, q.uid, q.nick, hdN(q.amount), ctx.wallets[q.uid], ctx); },
  go: (s, line) => { hdSayText(t, ctx, s, line); casHLeave(t, s.uid, ctx, now, true); },
});
export function casHBuyin(t, uid, nick, amount, w, ctx, now) {
  const s = t.seats[uid];
  // 坐滿了（排隊的也算）：有旅客就讓位。沒給 ctx、now 的不排
  if (!s && casYieldFull(t, NUM.casino.holdem.seats)) {
    if (!ctx) return { ok: false, reason: "這桌坐滿了。" };
    ctx.wallets[uid] = ctx.wallets[uid] || w;
    const r = casYieldAsk(t, hdYield(t, ctx, now), ctx, uid, nick, amount, now, t.phase !== "play");
    hdComingTrim(t, ctx, now);
    return r.seated ? { ok: true, stack: t.seats[uid].stack } : r;
  }
  const no = hdBuyNo(t, s, amount, w);
  if (no) return { ok: false, reason: no };
  const stack = hdSit(t, uid, nick, hdN(amount), w, ctx);
  hdComingTrim(t, ctx, now);
  return { ok: true, stack };
}
// 「不等了」
export const casHStillWait = (t, uid, now) => (casYieldSeen(t, uid, now) ? { ok: true } : { ok: true, write: false });
export const casHUnwait = (t, uid) => (casYieldOff(t, uid) ? { ok: true } : { ok: true, write: false });

// ---------- 發牌 ----------
// 坐著的人裡，籌碼 ≥ 2 個大盲、今天對每個同桌的人還能輸 ≥ 2 個大盲的，有 2 個以上就開壹手。不夠回 { ok: false, why: "alone"｜"short"｜"cap" }
export function casHStart(t, ctx, now) {
  const C = NUM.casino.holdem, B = hdBlinds(t);
  hdNpcSweep(t, ctx, now);
  if (t.phase !== "play") casYieldRun(t, hdYield(t, ctx, now), ctx, now, true); // 下壹手開始前：旅客讓位給排隊的館友
  const seated = casHSeats(t);
  t.waitWhy = null;
  const stop = why => { t.phase = "wait"; t.deadline = null; t.toAct = null; return { ok: false, why }; };
  if (!C.on || seated.length < 2 || !seated.some(s => !hdIsNpc(s))) return stop("alone");
  let D = seated.filter(s => s.stack >= 2 * B.bb);
  if (D.length < 2) return stop("short");
  // 今天兩個真人之間額度不到 2 個大盲的，不能同桌打這手：壹次請走「卡到最多人」的那位（同樣多就請籌碼少的），直到沒有人卡人（NPC 不看這個，他有自己的額度）
  for (;;) {
    const bad = {}; let any = false;
    for (let i = 0; i < D.length; i++) for (let j = i + 1; j < D.length; j++) if (hdPl(ctx, D[i], D[j]) < 2 * B.bb) { any = true; bad[D[i].uid] = (bad[D[i].uid] || 0) + 1; bad[D[j].uid] = (bad[D[j].uid] || 0) + 1; }
    if (!any) break;
    const worst = D.slice().sort((x, y) => (bad[y.uid] || 0) - (bad[x.uid] || 0) || x.stack - y.stack)[0];
    D = D.filter(s => s !== worst);
    if (D.length < 2) return stop("cap");
  }
  D = D.filter(s => !hdIsNpc(s) || hdNpcCap(ctx, s) >= 2 * B.bb);
  if (D.length < 2 || !D.some(s => !hdIsNpc(s))) return stop("cap");
  const caps = {};
  D.forEach(s => { caps[s.uid] = Math.min(s.stack, hdIsNpc(s) ? hdNpcCap(ctx, s) : Infinity, ...D.filter(o => o !== s).map(o => hdPl(ctx, s, o))); });
  const raw = Object.assign({}, caps); // 再壓到「別人最大的 cap」以內：沒人跟得起的部分沒意義
  D.forEach(s => { caps[s.uid] = Math.min(raw[s.uid], Math.max(...D.filter(o => o !== s).map(o => raw[o.uid]))); });
  const deck = casShuffle();
  const ids = D.map(s => s.uid), btn = hdAfter(t, t.btn).filter(u => ids.includes(u))[0];
  const seq = hdAfter(t, btn).filter(u => ids.includes(u)); // 按鈕的下壹位開始、按鈕排最後
  const n = seq.length, sb = n === 2 ? btn : seq[0], bb = n === 2 ? seq[0] : seq[1], first = n === 2 ? sb : seq[2 % n];
  t.hand++; t.btn = btn; t.street = 0; t.board = [];
  seated.forEach(s => { s.hole = []; s.put = 0; s.bet = 0; s.st = "idle"; s.acted = false; s.cap = 0; s.s0 = s.stack; s.last = null; });
  t.log = [];
  D.forEach(s => { s.st = "in"; s.cap = caps[s.uid]; });
  t.E = Math.max(...D.map(s => s.cap));
  for (const id of t.order) { const s = t.seats[id]; if (s.st === "in") s.hole = [deck.pop(), deck.pop()]; }
  const post = (s, amt) => { s.stack -= amt; s.put += amt; s.bet += amt; };
  post(t.seats[sb], B.sb); post(t.seats[bb], B.bb);
  hdMark(t, t.seats[sb], "sb", t.seats[sb].bet, false); hdMark(t, t.seats[bb], "bb", t.seats[bb].bet, false);
  t.deck = deck; t.curBet = B.bb; t.lastRaise = B.bb; t.toAct = first; t.deadline = now + C.turnMs; t.phase = "play"; t.res = null;
  const newRing = hiStart(t, ctx); // 上一手的道具紀錄清掉，賭神版記手數
  hiMetaStart(t);
  t.deadline += hiExtraMs(t, t.toAct, ctx);
  hdSayStart(t, ctx);
  if (newRing) hdSayItem(t, ctx, newRing, "newring");
  hdNpcRun(t, ctx, now);
  hiSeeGlow(t);
  return { ok: true };
}

// 還要說話的人：沒蓋牌沒全下、而且（還沒說過話，或這條街投入的比最高的少）。只剩 1 個還能動的人時，只有他要跟注才算
function hdPending(t) {
  const live = casHSeats(t).filter(s => s.st === "in");
  return live.length <= 1 ? live.filter(s => s.bet < t.curBet) : live.filter(s => !(s.acted && s.bet === t.curBet));
}
const hdRoom = s => Math.max(0, Math.min(s.stack, s.cap - s.put));
// 這輪最後的動作（s.last，換輪清掉）和這手的動作紀錄（t.log，最多 logMax 筆，下壹手清掉；只給畫面看，不影響錢和規則）。
// a：fold／check／call／raise／allin／sb／bb；amt：跟注＝補了多少、加注／全下／盲注＝這條街的總投入。盲注只記在 last，不進 log
function hdMark(t, s, a, amt, log = true) {
  s.last = { a, amt };
  if (!log) return;
  if (!Array.isArray(t.log)) t.log = [];
  t.log.push({ uid: s.uid, nick: s.nick, a, amt, street: t.street, after: [s.stack, s.bet, s.put, s.st] }); // after：做完的樣子，畫面一位一位演要用
  if (t.log.length > NUM.casino.holdem.logMax) t.log.splice(0, t.log.length - NUM.casino.holdem.logMax);
}

// ---------- 做壹個動作 ----------
// a：fold／check／call／raise（to ＝加到多少，這條街的總投入）／allin
// 真人（或超時）的動作；做完之後輪到 NPC 就讓他們馬上動作
// at：畫面看到的是第幾手、第幾個動作（view 的 at，原樣帶回來）。對不上就不做，只回最新的樣子：第壹次其實送到了、只是沒收到回答，再按壹次不能變成下壹輪的動作（12-25）。沒帶的（還沒重新整理的舊網頁）照舊
const hdAt = t => `${t.hand}.${t.acts | 0}`;
export function casHAct(t, uid, a, to, ctx, now, at) {
  if (typeof at === "string" && at !== hdAt(t)) return { ok: false, stale: true, write: false, reason: "桌上已經往下打了，看壹下再決定。" };
  const r = hdAct(t, uid, a, to, ctx, now);
  if (r.ok) { hdNpcRun(t, ctx, now); hiSeeGlow(t); if (t.phase === "over") r.finished = true; }
  return r;
}
function hdAct(t, uid, a, to, ctx, now) {
  const me = t.seats[uid];
  if (!me) return { ok: false, reason: "你不在這桌。" };
  if (t.phase !== "play" || me.st !== "in") return { ok: false, reason: "現在沒有在打。" };
  if (t.toAct !== uid) return { ok: false, reason: "還沒輪到你。" };
  const toCall = t.curBet - me.bet, room = hdRoom(me), maxTo = me.bet + room;
  const pay = amt => { me.stack -= amt; me.put += amt; me.bet += amt; };
  if (a === "fold") { me.st = "fold"; me.foldAt = t.board.length; me.timeouts = 0; hdMark(t, me, "fold", 0); hdSayAct(t, ctx, me, "fold", []); return hdProgress(t, ctx, now); }
  let reopened = false, paid = 0;
  if (a === "check") {
    if (toCall > 0) return { ok: false, reason: "要跟注或蓋牌。" };
  } else if (a === "call") {
    if (toCall <= 0) return { ok: false, reason: "不用跟，可以過牌。" };
    paid = Math.min(toCall, room); pay(paid);
  } else if (a === "raise" || a === "allin") {
    const target = a === "allin" ? maxTo : hdN(to);
    if (a === "raise" && !(+to === target)) return { ok: false, reason: "加注要壹個整數。" };
    if (target > maxTo) return { ok: false, reason: `最多加到 ${maxTo.toLocaleString("en-US")}。` };
    if (target <= t.curBet) { // 全下但沒有比對方多：就是跟注
      if (a === "allin" && toCall > 0) { paid = Math.min(toCall, room); pay(paid); }
      else if (a === "allin") { /* 沒有要跟、也加不上去：當過牌 */ }
      else return { ok: false, reason: "加注要比對方多。" };
    } else {
      const minTo = t.curBet + t.lastRaise;
      if (target < minTo && target !== maxTo) return { ok: false, reason: `最少加到 ${Math.min(minTo, maxTo).toLocaleString("en-US")}。` };
      const rs = target - t.curBet;
      pay(target - me.bet);
      t.lastRaise = Math.max(t.lastRaise, rs); t.curBet = me.bet; reopened = true;
      hiMetaRaised(t, me);
    }
  } else return { ok: false, reason: "不認得的動作。" };
  me.acted = true; me.timeouts = 0;
  if (reopened) casHSeats(t).forEach(s => { if (s !== me && s.st === "in") s.acted = false; });
  if (me.stack <= 0 || me.put >= me.cap) me.st = "allin";
  if (a === "check" && me.st !== "allin") hdMark(t, me, "check", 0);
  else if (a === "call" && me.st !== "allin") hdMark(t, me, "call", paid);
  else if (me.st === "allin") hdMark(t, me, "allin", me.bet);
  else hdMark(t, me, "raise", me.bet);
  hdSayAct(t, ctx, me, me.last.a, hdPending(t).map(s => s.uid));
  return hdProgress(t, ctx, now);
}

// 動作之後：只剩壹個人沒蓋牌就結束；這條街還有人要說話就換他；都說完了就翻牌（或把牌發完、攤牌）
function hdProgress(t, ctx, now) {
  const C = NUM.casino.holdem;
  if (hdAlive(t).length <= 1) return hdSettle(t, ctx, now, "fold");
  const pend = hdPending(t);
  if (pend.length) {
    const ids = pend.map(s => s.uid);
    t.toAct = hdAfter(t, t.toAct).find(u => ids.includes(u));
    t.deadline = now + C.turnMs + hiExtraMs(t, t.toAct, ctx);
    return { ok: true };
  }
  const live = casHSeats(t).filter(s => s.st === "in");
  if (t.street >= 3 || live.length <= 1) { const late = hdRunOut(t); return hdSettle(t, ctx, now, "showdown", late); }
  t.street++;
  t.board.push(...(t.street === 1 ? [t.deck.pop(), t.deck.pop(), t.deck.pop()] : [t.deck.pop()]));
  casHSeats(t).forEach(s => { s.bet = 0; s.acted = false; s.last = null; });
  t.curBet = 0; t.lastRaise = hdBlinds(t).bb;
  const ids = live.map(s => s.uid);
  t.toAct = hdAfter(t, t.btn).find(u => ids.includes(u)); // 翻牌後從按鈕左邊第壹個還在的人開始（2 人時就是大盲）
  t.deadline = now + C.turnMs + hiExtraMs(t, t.toAct, ctx);
  hdSayBoard(t, ctx);
  return { ok: true };
}

// 把剩下的公共牌發完；回傳翻了幾次（翻牌壹次、轉牌壹次、河牌壹次）：畫面要壹次壹次演，看結果的時間照這個加
function hdRunOut(t) { const late = [0, 3, 4].filter(n => n >= t.board.length).length; while (t.board.length < 5) t.board.push(t.deck.pop()); t.street = 3; return late; }

// ---------- 結算：邊池、抽水、記帳 ----------
function hdSettle(t, ctx, now, how, late = 0) {
  const C = NUM.casino.holdem, B = hdBlinds(t), dealt = hdDealt(t), alive = hdAlive(t);
  const scores = {};
  if (how === "showdown") alive.forEach(s => { scores[s.uid] = holdemScore(s.hole.concat(t.board)); });
  // 照投入分層：每壹層的人數 ≥ 2 才是池子；只有 1 個人投入的那壹層是沒人跟的，整層退還
  const levels = [...new Set(dealt.map(s => s.put).filter(x => x > 0))].sort((x, y) => x - y);
  const pots = []; let prev = 0, back = null; // back：沒人跟、退回去的那壹層是誰的、多少（只給畫面寫）
  for (const lv of levels) {
    const contrib = dealt.filter(s => s.put > prev).map(s => ({ s, a: Math.min(s.put, lv) - prev })), amt = contrib.reduce((x, c) => x + c.a, 0);
    if (contrib.length === 1) { contrib[0].s.stack += amt; back = { uid: contrib[0].s.uid, amt }; }
    else {
      let elig = alive.filter(s => s.put >= lv);
      if (!elig.length) { const top = Math.max(...alive.map(s => s.put)); elig = alive.filter(s => s.put === top); } // 理論上不會發生（沒人夠格分的層給投最多的人）
      pots.push({ amt, contrib, elig });
    }
    prev = lv;
  }
  const total = pots.reduce((x, p) => x + p.amt, 0);
  const rake = total > 2 * B.bb ? Math.min(Math.floor(total * C.rakePct / 100), C.rakeCapBB * B.bb) : 0;
  let left = rake; pots.forEach(p => { p.rake = total > 0 ? Math.floor(rake * p.amt / total) : 0; left -= p.rake; }); if (pots.length) pots[0].rake += left;
  const after = hdAfter(t, t.btn), pair = hdHd(ctx.house, ctx.day).pair;
  for (const p of pots) {
    const best = how === "showdown" ? Math.max(...p.elig.map(s => scores[s.uid])) : null;
    const winners = (how === "showdown" ? p.elig.filter(s => scores[s.uid] === best) : p.elig).sort((x, y) => after.indexOf(x.uid) - after.indexOf(y.uid));
    const net = p.amt - p.rake, share = Math.floor(net / winners.length), odd = net - share * winners.length, gain = {};
    winners.forEach((s, i) => { gain[s.uid] = share + (i < odd ? 1 : 0); s.stack += gain[s.uid]; });
    p.winners = winners.map(s => s.uid);
    const L = p.contrib.reduce((x, c) => x + (gain[c.s.uid] === undefined ? c.a : 0), 0); // 輸家投入的總和：抽水從贏家贏來的這部分扣
    for (const c of p.contrib) { // 輸家投入的錢照贏家拿到的比例分給贏家，記進兩人今天的帳
      if (gain[c.s.uid] !== undefined) continue;
      let rest = c.a;
      winners.forEach((w, i) => {
        const x = i === winners.length - 1 ? rest : Math.floor(c.a * gain[w.uid] / net); rest -= x;
        if (hdIsNpc(c.s) || hdIsNpc(w)) return; // 真人對 NPC 不記兩人的帳（NPC 有自己的額度）
        const r = L > 0 ? Math.floor(x * p.rake / L) : 0, key = hdPairKey(c.s.uid, w.uid), ids = key.split("|"), rec = Array.isArray(pair[key]) ? pair[key] : [0, 0];
        const nr = [hdN(rec[0]), hdN(rec[1])]; nr[ids.indexOf(c.s.uid)] -= x; nr[ids.indexOf(w.uid)] += x - r; pair[key] = nr;
      });
    }
  }
  npcRelTogether(ctx, dealt); // 旅客的好感度：壹起打滿幾手
  if (rake > 0) { casHouseMove(ctx.house, "bj", rake); casCount(ctx.house, "holdemRake", rake); }
  casCount(ctx.house, "holdemHands");
  const delta = {}; dealt.forEach(s => { delta[s.uid] = s.stack - s.s0; });
  dealt.forEach(s => { const w = !hdIsNpc(s) && ctx.wallets[s.uid]; if (!w) return; w.st.hdNet += delta[s.uid]; if (delta[s.uid] > 0) w.st.hdWins++; }); // 每週榜單的德州王、大贏家：只記帳，不動籌碼
  const npcSeats = dealt.filter(hdIsNpc);
  if (npcSeats.length) { // NPC 這手的輸贏：記他今天的、全館的，莊家帳跟著他的籌碼增減（他的籌碼是莊家帳上的外面世界的錢）
    const nc = npcCasFix(ctx.house, ctx.day);
    for (const s of npcSeats) {
      const by = nc.by[s.npc.id] || (nc.by[s.npc.id] = { n: 0, net: 0, hands: 0 });
      const H = (NUM.casino.npcCas.play[s.npc.play] || {}).holdem;
      if (H && H.tiltAfter) { // 連輸就賭氣（只丟盲注的不算）
        s.npc.lost = delta[s.uid] < -B.bb ? (s.npc.lost | 0) + 1 : delta[s.uid] > 0 ? 0 : s.npc.lost | 0;
        s.npc.tilt = s.npc.lost >= H.tiltAfter;
        if (s.npc.tilt) s.npc.lost = 0;
      }
      by.net += delta[s.uid]; by.hands = (by.hands | 0) + 1; nc.net += delta[s.uid];
      if (delta[s.uid]) casHouseMove(ctx.house, "npcBj", delta[s.uid]);
    }
  }
  const res = { hand: t.hand, how, winners: [...new Set(pots.flatMap(p => p.winners))], pot: total, rake, net: delta, board: t.board.slice(), street: t.street, pots: pots.map(p => ({ amount: p.amt, winners: p.winners, elig: p.elig.map(s => s.uid) })), back, nicks: Object.fromEntries(dealt.map(s => [s.uid, s.nick])) }; // nicks：全下以後離桌的人，結算還寫得出名字
  if (how === "showdown") { res.cards = {}; res.names = {}; alive.forEach(s => { res.cards[s.uid] = s.hole.slice(); res.names[s.uid] = holdemName(scores[s.uid]); }); }
  t.res = res;
  if (hdGod(t)) hiSettle(t, ctx); // 要在收牌、清牌堆之前
  hiMetaSettle(t, ctx);
  hiPlayed(t, ctx); // 打牌拿道具：兩種桌都算
  if (Array.isArray(ctx.hlog)) ctx.hlog.push({ at: now, pid: t.pid, hand: t.hand, lv: t.lv, how, street: t.street, pot: total, rake, net: delta, players: dealt.length, nicks: Object.fromEntries(dealt.map(s => [s.uid, s.nick])) });
  dealt.forEach(s => { s.put = 0; s.bet = 0; s.st = "idle"; s.acted = false; s.hole = []; s.cap = 0; });
  const long = pots.length > 1 || res.winners.length > 1; // 有邊池、多位贏家：多給壹點時間讀
  t.phase = "over"; t.toAct = null; t.deck = []; t.deadline = now + (how === "showdown" ? C.showMs + late * C.showCardMs : C.resultMs + (long ? C.resultExtraMs : 0)); // 攤牌：掀牌、翻牌的時間另外算，公布以後固定留 8 秒比牌
  const bye = casHSeats(t).filter(s => hdIsNpc(s) && !s.leaving && hdNpcDone(t, ctx, s, t.deadline)); bye.forEach(s => { s.npc.bye = true; });
  hdSayEnd(t, ctx, { how, net: delta, names: res.names, bb: B.bb, bye: bye.map(s => s.uid) });
  for (const id of t.order.slice()) { // 全下時離座的人：這手贏的錢現在進錢包
    const s = t.seats[id];
    if (s && s.leaving) { if (hdPay(ctx, s, s.stack)) { hdFreeNpc(ctx, s, t.pid); hdRemove(t, id); } else s.leaving = false; }
  }
  if (casHSeats(t).length < 2) { t.phase = "wait"; t.deadline = null; }
  hdAsk(t, ctx, now);
  return { ok: true, finished: true };
}
function hdRemove(t, uid) {
  if (t.btn === uid) { const a = hdAfter(t, uid); t.btn = a.length > 1 ? a[a.length - 2] : null; } // 按鈕留在他前壹位，下壹手照樣往下壹位走
  delete t.seats[uid]; t.order = t.order.filter(x => x !== uid);
  if (t.btn && !t.seats[t.btn]) t.btn = t.order[0] || null;
}

// ---------- 離座（離開隊伍、斷線太久、超時太多） ----------
// 打牌中離座：還沒蓋牌的＝蓋牌；投進這手底池的錢不能帶走（留在池裡，全下的人照常分），座位留到這手結束，剩下的籌碼先回錢包。沒在打的人直接把桌上的籌碼拿回錢包
export function casHLeave(t, uid, ctx, now, quiet = false) {
  casYieldOff(t, uid);
  const s = t.seats[uid];
  if (!s) return { ok: true, none: true };
  if (!hdIsNpc(s) && !ctx.wallets[uid]) return { ok: false, reason: "錢包讀不到。" }; // 錢包壹定要在（呼叫的人讀了）；沒有的話籌碼留在座位上不丟
  if (!hdIsNpc(s) && ctx.house && npcMvClear(ctx.house, now, t.pid, "holdem", uid)) hdComing(t, ctx, now); // 約人的走了：他約的取消
  if (t.phase === "play" && s.hole.length) {
    if (s.st === "in") {
      s.st = "fold"; s.foldAt = t.board.length; // 翻牌後才離桌、斷線的，打牌拿照算
      if (t.toAct === uid) hdProgress(t, ctx, now);
      else if (hdAlive(t).length <= 1) hdSettle(t, ctx, now, "fold");
      else if (!hdPending(t).length) hdProgress(t, ctx, now);
    }
    if (t.phase === "play" && t.seats[uid]) { // 這手還沒打完：投進去的錢還在底池裡，座位留到這手結束；剩下的籌碼先回錢包
      const out = s.stack; hdPay(ctx, s, out); s.stack = 0; s.s0 -= out; s.leaving = true; delete s.habit; // 對手習慣：離座重算
      return { ok: true, cashed: out, later: true };
    }
  }
  const out = s.stack; hdPay(ctx, s, out); hdFreeNpc(ctx, s, t.pid); hdRemove(t, uid);
  if (t.phase !== "play" && casHSeats(t).length < 2) { t.phase = "wait"; t.deadline = null; t.toAct = null; }
  if (!quiet) casYieldRun(t, hdYield(t, ctx, now), ctx, now, false); // 空出位子：先給排隊的（真人都走了也還有他）
  if (!quiet && t.order.length && !casHSeats(t).some(x => !hdIsNpc(x))) casHClose(t, ctx, now); // 真人都走了：NPC 不自己打，這手打完（發完牌攤牌）NPC 帶著錢回去
  return { ok: true, cashed: out };
}

// ---------- 邀請旅客 NPC（沿用 21 點 npcCas 的規則，決定 0080、0150 補充二） ----------
// 現在邀得動誰：[{ id, name }]（在館裡、不在賭場、今天還有額度）。uid 有給：他剛拒絕過這位館友、30 分鐘還沒到的不列出來
// move：邀請名單要連在別桌的一起列；旅客自己走過來問的不列
export function casHNpcWho(ctx, now, uid, t, move = false) { // 給了 t 就把已經坐在這桌的、今天坐不起這桌的（存款或今天的額度不到 2 個大盲）濾掉
  const poor = x => { const n = t && (ctx.npcList || []).find(p => p && p.id === x.id); return !!n && !npcCasCanTop(ctx.house, n) && hdNpcBuy(ctx, n, hdBlinds(t).bb) < 2 * hdBlinds(t).bb; };
  const l = npcCasInvitable(ctx.house, ctx.day, now, ctx.secret || "", Array.isArray(ctx.npcList) ? ctx.npcList : [], ctx.counters || null);
  const out = l.filter(x => !(t && t.seats["npc:" + x.id]) && ["free", "stale"].includes(npcMvWhere(ctx.house, x.id, now, t && t.pid, "holdem")) && !poor(x));
  if (move && t) out.push(...npcMvList(ctx.house, ctx.day, now, ctx.npcList, t.pid, "holdem", ctx.secret, ctx.counters));
  return out.filter(x => !(uid && npcCasCoolLeft(ctx.house, ctx.day, uid, x.id, now) > 0)).map(x => ({ ...x, w: npcCardBand(ctx.house, x.id) }));
}
// 邀請名單給畫面的兩份（伺服器的 npcWho 叫這支），跟 casTNpcList 一樣
export const casHNpcList = (ctx, now, uid, t) => ({ who: casHNpcWho(ctx, now, uid, t, true), off: casHNpcOff(ctx, now, uid, t) });
// 名單下面灰色的那幾位（決定 0256）：跟 casTNpcOff 一樣，再加「這桌下得太大」
export function casHNpcOff(ctx, now, uid, t) {
  const list = Array.isArray(ctx.npcList) ? ctx.npcList : [], ok = casHNpcWho(ctx, now), can = new Set(casHNpcWho(ctx, now, null, t, true).map(x => x.id));
  const off = npcCasBlocked(ctx.house, ctx.day, now, ctx.secret || "", list, ctx.counters || null).filter(x => !can.has(x.id)).map(x => npcMvOffWhy(ctx.house, x, now, t && t.pid, "holdem"));
  for (const x of ok) {
    const left = uid ? npcCasCoolLeft(ctx.house, ctx.day, uid, x.id, now) : 0;
    if (left > 0) off.push({ id: x.id, name: x.name, why: `剛婉拒你，${Math.ceil(left / 60000)} 分鐘後再邀` });
    else if (!can.has(x.id)) off.push({ id: x.id, name: x.name, why: "這桌下得太大，先不坐" });
  }
  return off.filter(x => !(t && t.seats["npc:" + x.id]));
}
// 旅客自己走過來問「可以坐嗎？」（決定 0241，seat_ask.js）：兩手之間、等人的時候看壹次。今天的額度坐不了這桌的不會來問，免得按了好又坐不下
const hdHumans = t => casHSeats(t).filter(s => !hdIsNpc(s) && !s.leaving).map(s => s.uid);
function hdAsk(t, ctx, now) {
  const bb = hdBlinds(t).bb, nNpc = casHSeats(t).filter(hdIsNpc).length;
  return casAskTry(t, ctx, now, { humans: hdHumans(t), free: !casYieldFull(t, NUM.casino.holdem.seats) && nNpc < NUM.casino.npcCas.tableMax, who: () => casHNpcWho(ctx, now, null, t).filter(x => hdNpcBuy(ctx, ctx.npcList.find(n => n && n.id === x.id), bb) >= 2 * bb) });
}
export const casHAskAnswer = (t, ctx, uid, npcId, yes, now) => (hdHumans(t).includes(uid) ? casAskAnswer(t, ctx, uid, hdHumans(t), npcId, yes, now, () => casHNpcInvite(t, ctx, uid, npcId, now, true)) : { ok: false, write: false, reason: "你不在這桌。" });
// 館友 uid 邀 npcId 坐下（own：他自己走過來問的，不用再擲他答不答應）。回傳 { ok: false, reason }（邀不了，什麼都沒改）或 { ok: true, accepted, name, line, until?, brought? }（沒答應 line 是他的拒絕台詞，同壹位 30 分鐘內不能再邀）
export function casHNpcInvite(t, ctx, uid, npcId, now, own = !!(t.ask && t.ask.id === npcId && !t.ask.done)) {
  const C = NUM.casino.npcCas, H = NUM.casino.holdem, me = t.seats[uid], list = Array.isArray(ctx.npcList) ? ctx.npcList : [], hs = ctx.house, sec = ctx.secret || "", B = hdBlinds(t);
  if (!C.on || !H.on) return { ok: false, reason: "邀請客人還沒開放" };
  if (!me || hdIsNpc(me)) return { ok: false, mine: true, reason: "你不在這桌" };
  if (t.seats["npc:" + npcId]) return { ok: false, reason: "他已經在這桌了" };
  const coming = npcMvComing(hs, now, t.pid, "holdem"); // 約了還沒到的也佔位子
  if (casHSeats(t).filter(s => s.npc && s.npc.host === uid).length + coming.filter(([, w]) => w.host === uid).length >= (C.perHost || 1)) return { ok: false, mine: true, reason: `你已經帶了 ${C.perHost || 1} 位客人` };
  const n = list.find(x => x && x.id === npcId && x.kind !== "trace");
  if (!n) return { ok: false, reason: "他不在館裡" };
  if (casHSeats(t).filter(s => s.npc).length + coming.length >= C.tableMax) return { ok: false, reason: "這桌的客人夠多了" };
  if (casYieldFull(t, H.seats - coming.length)) return { ok: false, reason: "這桌坐滿了" };
  const where = npcMvWhere(hs, npcId, now, t.pid, "holdem"), far = where === "table" || where === "stale"; // stale：原桌先退錢，一樣是走過來
  const no = npcMvNo(hs, npcId, now, where) || (where === "table" && own ? "他已經跟別人去玩了" : null);
  if (no) {
    const said = where === "rest" ? npcCasLine(n, "rested", secretKey(`${sec}|${ctx.day}|${npcId}|${t.pid}|rested`, ctx.day)) : "";
    return { ok: false, reason: said ? `「${said}」${no}` : no };
  }
  const left = npcCasCoolLeft(hs, ctx.day, uid, npcId, now);
  if (left > 0 && !own) return { ok: false, reason: `他剛拒絕過你，${Math.ceil(left / 60000)} 分鐘後再邀`, wait: left };
  const news = npcCasTopNews(hs, ctx.day, n); // 進桌前補到錢：坐下先講輸光、又有錢那兩句
  if (!far && npcCasSpare(hs, n) < NUM.casino.minBet) return { ok: false, reason: "他說最近先不下注，看看就好" }; // 在別桌的：錢還在那邊，到了再看
  if (!casHNpcWho(ctx, now, null, far ? t : null, far).some(x => x.id === npcId)) return { ok: false, reason: "他現在不在館裡，或今天不想玩了" };
  const asked = ((npcCasFix(hs, ctx.day).by || {})[npcId] || {}).ask || 0; // 今天第幾次被問：只讀，通過下面的檢查才記（npcCasAsk）
  const nNpc = casHSeats(t).filter(hdIsNpc).length + 1, stack0 = hdNpcBuy(ctx, n, B.bb, t, mulberry32(secretSeed(`${sec}|${ctx.day}|${npcId}|${t.pid}|hdbuy|${t.hand}|${asked}`, ctx.day))());
  if (!far && stack0 < 2 * B.bb) return { ok: false, reason: "他身上的錢不夠坐這桌" + (t.lv > 0 ? "，換小壹點的桌吧" : "") };
  const w = ctx.wallets && ctx.wallets[uid], bonus = w ? npcRelBonus(w, npcId) : 0;
  const p = npcCasChance(hs, ctx.day, n, ctx.counters || null, bonus), ask = npcCasAsk(hs, ctx.day, npcId);
  const line = kind => npcCasLine(n, kind, secretKey(`${sec}|${ctx.day}|${npcId}|${t.pid}|${kind}|${ask}`, ctx.day));
  if (!own && npcCasRoll(sec, ctx.day, uid, npcId, ask) >= p) { // 被拒絕
    npcCasCool(hs, ctx.day, uid, npcId, now);
    return { ok: true, accepted: false, name: n.name, line: line("refuse") };
  }
  if (far) { // 約好：原桌放了人，這桌下一次動作才坐下（扣次數、拿籌碼都是那時候）
    npcMvBook(hs, ctx.day, npcId, now, t.pid, "holdem", uid); hdComing(t, ctx, now);
    if (own && t.ask && t.ask.id === npcId) delete t.ask;
    return { ok: true, accepted: true, coming: true, name: n.name, line: "好，我打完這手就過去。" };
  }
  const sat = hdNpcSeat(t, ctx, n, uid, now, stack0, news, own ? "sit" : "accept", ask);
  if (!sat) return { ok: false, reason: "他今天不想玩了" };
  if (own && t.ask && t.ask.id === npcId) delete t.ask;
  return { ok: true, accepted: true, name: n.name, line: sat.line, until: sat.until, brought: casHSeats(t).filter(x => x.npc && x.npc.host === uid).length };
}

// 桌子要收了（隊伍解散）：每個人都離座；這手還沒打完就把牌發完攤牌（全下的底池要有人分，不能跟著桌子消失），贏的錢進錢包
export function casHClose(t, ctx, now) {
  delete t.yield; // 收桌：排隊的沒扣過錢，直接取消
  for (const id of t.order.slice()) casHLeave(t, id, ctx, now, true);
  if (t.phase === "play") { hdRunOut(t); hdSettle(t, ctx, now, hdAlive(t).length <= 1 ? "fold" : "showdown"); }
  return { ok: true };
}

// ---------- 時間往前走（每個交易的開頭叫） ----------
// 回傳有沒有動：輪到的人超時自動過牌／蓋牌；連續超時 maxTimeouts 次離座；看完結果自動開下壹手
export function casHAdvance(t, ctx, now) {
  const C = NUM.casino.holdem;
  let moved = casAskEnd(t, now);
  if (hdMove(t, ctx, now)) moved = true;
  if (casYieldRun(t, hdYield(t, ctx, now), ctx, now, t.phase === "wait")) moved = true; // 過期的、空出來的位子
  for (let k = 0; k < 40; k++) {
    if (t.phase === "play" && t.deadline != null && now >= t.deadline && t.toAct) {
      const uid = t.toAct, me = t.seats[uid], toCall = t.curBet - me.bet, n = me.timeouts + 1;
      casHAct(t, uid, toCall > 0 ? "fold" : "check", 0, ctx, now);
      const tl = Array.isArray(t.log) ? t.log[t.log.length - 1] : null;
      if (tl && tl.uid === uid) tl.to = true; // 超時自動做的（畫面寫「超時」）
      if (t.seats[uid]) { t.seats[uid].timeouts = n; if (t.seats[uid].last) t.seats[uid].last.to = true; }
      if (n >= C.maxTimeouts && t.seats[uid]) casHLeave(t, uid, ctx, now);
      moved = true; continue;
    }
    if (t.phase === "over" && t.deadline != null && now >= t.deadline) { casHStart(t, ctx, now); moved = true; continue; }
    if (t.phase === "wait" && casHSeats(t).length >= 2) { const r = casHStart(t, ctx, now); if (r.ok) { moved = true; continue; } }
    break;
  }
  if (t.phase === "wait" && hdAsk(t, ctx, now)) moved = true;
  if (hdMove(t, ctx, now)) moved = true; // 這次往前走的時候剛好打完、剛好約到的
  return moved;
}

// ---------- 給壹個人看的樣子（別人的底牌不給，攤牌那手才揭開；pairLeft 是今天對同桌的人最少還能輸多少） ----------
export function casHView(t, uid, now, ctx) {
  const C = NUM.casino.holdem, B = hdBlinds(t), me = t.seats[uid], lim = casHBuyLimits(t);
  const v = {
    game: "holdem", pid: t.pid, hand: t.hand, phase: t.phase, street: t.street, board: t.board.slice(), now, deadline: t.deadline,
    level: { lv: Math.max(0, C.levels.findIndex(l => l[1] === B.bb)), sb: B.sb, bb: B.bb, levels: C.levels }, buy: lim, rake: { pct: C.rakePct, capBB: C.rakeCapBB, cap: C.rakeCapBB * B.bb },
    pot: casHSeats(t).reduce((a, s) => a + s.put, 0), toAct: t.toAct, curBet: t.curBet, E: t.E, res: t.res, rev: t.rev,
    seats: casHSeats(t).map(s => ({ uid: s.uid, nick: s.nick, stack: s.stack, put: s.put, bet: s.bet, st: s.st, me: s.uid === uid, btn: t.btn === s.uid, hole: s.uid === uid ? s.hole.slice() : (s.hole.length ? [-1, -1] : []), timeouts: s.timeouts, last: s.last ? Object.assign({}, s.last) : null, leaving: !!s.leaving, npc: hdIsNpc(s), going: (s.npc && s.npc.going) || undefined, sitOut: t.phase === "play" && s.st === "idle" })),
    sitting: !!me, seatsMax: C.seats, coming: (t.coming || []).map(x => ({ id: x.id, name: x.name, until: x.until, mine: x.host === uid })), waitWhy: t.phase === "wait" ? t.waitWhy || null : null, ask: casAskView(t, now, casYieldFull(t, C.seats)), ...casYieldView(t, uid, now, { seats: C.seats, npcs: () => hdYieldNpcs(t) }),
  };
  const others = t.order.filter(x => x !== uid && !hdIsNpc(t.seats[x]));
  const gw = ctx && ctx.wallets[uid], I = NUM.casino.holdem.items;
  if (I.on && gw && gw.hdi && gw.hdi.gift && !gw.hdi.giftSeen) { v.giftNew = Object.assign({}, I.gift, { ring: 1 }); if (!I.ink.on) delete v.giftNew.ink; }
  else if (I.on && I.ink.on && gw && gw.hdi && gw.hdi.inkCard) v.giftNew = { ink: gw.hdi.inkCard }; // 補送的藥水：只列藥水
  v.ed = hdGod(t) ? "god" : "trad";
  if (t.q && t.q[uid]) v.q = t.q[uid]; // 他自己做過幾次安靜的動作：版本號一樣時，數字小的是舊畫面
  hiSeatWorn(v, t, ctx); // 戴的戒指、手錶（戴在手上別人看得到）
  casTuneView(v, t, uid, ctx, now); // 賭神版的出場曲（決定 0274）、口袋收音機（0275）
  if (t.seats[uid] && ctx && ctx.wallets && ctx.wallets[uid]) { const left = hiPlayLeft(ctx.wallets[uid], ctx.day); if (left) v.play = left; if (me.playGot) v.playGot = me.playGot.slice(); } // 打牌拿還差幾手，兩種桌都給，只給本人
  if (hdGod(t) && ctx) v.hi = hiView(t, uid, ctx); // 只給這一個人看的：別人的牌、假牌、沒發出來的公共牌不在裡面
  if (ctx && me && others.length) v.pairLeft = Math.min(...others.map(o => casHPairLeft(ctx.house, ctx.day, uid, o)));
  v.talk = Array.isArray(t.talk) ? t.talk.map(x => Object.assign({}, x)) : []; v.acts = t.acts | 0; v.at = hdAt(t); // 旅客說的話，畫面照 k（第幾個動作）排時間冒泡（holdem_say.js）
  v.log = Array.isArray(t.log) ? t.log.slice(-C.logMax).map(x => Object.assign({}, x)) : []; // 這手的動作紀錄（旅客的動作也在裡面，伺服器壹口氣做完、畫面靠它補回去）
  if (ctx) hiMetaView(v, t, uid, ctx);
  if (me && t.phase === "play" && t.toAct === uid) {
    const toCall = t.curBet - me.bet, room = hdRoom(me), maxTo = me.bet + room;
    v.legal = { check: toCall <= 0, call: toCall > 0 ? Math.min(toCall, room) : 0, minTo: Math.min(t.curBet + t.lastRaise, maxTo), maxTo, canRaise: maxTo > t.curBet, fold: true };
  }
  return v;
}
// ---------- 用道具（賭神版） ----------
const HI_SAY = { choco: "choco", ring: "ring", watch: "watch", us: "usglasses", swap: "swap", meta: "meta" }; // 大家看得到的那幾樣，旅客才接話（holdem_say.js）
// d：{ item: "choco"｜"ring"｜"us"｜"west"｜"swap"｜"regret"｜"meta"（另外帶 ask、to）, hand 畫面看到的第幾手, to 看誰, idx 換哪一張, card 寫假牌寫成哪一張 }。
// quiet：這一下別人的畫面不能有任何變化（西德款、後悔眼鏡、藥水），呼叫的人不能推版本號、只寫桌子和自己的錢包
export function casHItem(t, uid, d, ctx, now = 0) {
  const plain = v => v === undefined || typeof v === "string" || typeof v === "number"; // 網頁送怪東西（物件、陣列）一律拒絕，不讓它丟錯
  if (!d || ![d.item, d.hand, d.to, d.idx, d.card, d.tune, d.ask].every(plain)) return { ok: false, write: false, reason: "看不懂這個動作。" };
  if (!hdGod(t)) return { ok: false, write: false, reason: "傳統版沒有道具。" };
  if (!ctx.wallets[uid] || !t.seats[uid]) return { ok: false, write: false, reason: "你不在這桌。" };
  const hand = Number(d.hand), kind = String(d.item || "");
  if (kind === "radio") { // 口袋收音機：不是安靜的動作
    const r = casRadioPlay(t, uid, d, ctx, now), acts = t.acts | 0;
    // 旅客偶爾接壹句：壹手最多壹句；這壹步已經有人講話就不插
    if (r.ok && !r.again && t.radioSaid !== t.hand && !(t.talk || []).some(x => x.hand === t.hand && x.k === acts) && hdSayItem(t, ctx, uid, "radio", t.phase === "over")) t.radioSaid = t.hand;
    return r;
  }
  const r = kind === "choco" ? hiChoco(t, uid, ctx, hand)
    : kind === "ring" ? hiRing(t, uid, ctx, hand)
    : kind === "watch" ? hiWatch(t, uid, ctx, hand)
      : kind === "us" || kind === "west" ? hiPeek(t, uid, kind, String(d.to || ""), ctx, hand)
        : kind === "swap" ? hiSwap(t, uid, d.idx, ctx, hand)
          : kind === "meta" ? hiMetaAsk(t, uid, String(d.ask || ""), String(d.to || ""), ctx, hand, now) : kind === "regret" ? hiRegret(t, uid, ctx, hand) : kind === "ink" ? hiInk(t, uid, d.idx, ctx, hand) : kind === "relabel" ? hiRelabel(t, uid, d.idx, d.card, ctx, hand) : { ok: false, write: false, reason: "不認得的道具。" };
  if (r.ok && !r.again && HI_SAY[kind]) {
    const mine = t.seats[uid].hi || {}, hand2 = kind === "ring" || kind === "watch";
    const rich = kind === "ring" && NUM.casino.rings.on && (mine.style === "pepe" || mine.style === "black"); // 很貴的那兩只另外一組話
    if (!(hand2 && mine.said) && hdSayItem(t, ctx, uid, rich ? "ringrich" : HI_SAY[kind]) && hand2) mine.said = true; // 同一手轉戒指又看錶：最多接一句
  }
  return r.ok && !r.again && (kind === "west" || kind === "regret" || kind === "ink" || kind === "relabel") ? Object.assign(r, { quiet: true }) : r;
}

// 沒重新整理的舊網頁看不懂賭神版（不會帶 god），不能讓他坐進去、被看了牌還不知道。回原因；不用擋回 null
export const casHOldPage = (t, god) => (t && hdGod(t) && god !== true ? "這桌是賭神版，請重新整理網頁再坐下。" : null);
// 開幕禮的卡：按了「收下」才算看過（回應掉了、重新整理都還看得到）
export function casHGiftSeen(t, uid, ctx) {
  const h = ctx.wallets[uid] && ctx.wallets[uid].hdi;
  if (!NUM.casino.holdem.items.on || !h || !h.gift || (h.giftSeen && !h.inkCard)) return { ok: true, write: false };
  h.giftSeen = 1; delete h.inkCard;
  return { ok: true, quiet: true };
}

// 有沒有人坐著（桌子可以收了）
export const casHEmpty = t => t.order.length === 0;
// 全館日報要算的「打牌中」：桌上的籌碼（沒投入的加投入的）
export const casHInplay = t => casHSeats(t).reduce((a, s) => a + (hdIsNpc(s) ? 0 : s.stack + s.put), 0); // NPC 的籌碼在莊家帳上，不算打牌中
