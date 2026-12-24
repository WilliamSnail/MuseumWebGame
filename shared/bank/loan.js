// ================================================================
//  借款：跟 Yuga 借錢（決定 0064）、部分還款和分期（決定 0114）、欠款送參觀者去地下工作（決定 0064 第二部分）
//  12-05 從 shared/casino/wallet.js 拆出來（資料夾整理 A2，翊文：「另開 shared/bank/」），只搬位置，函式和行為都沒改。
//  「借」（casBorrow）留在 wallet.js：它會發成就（casAchCheck），成就是錢包的事；這支不 import wallet，免得繞圈。
//  文化部資助館友（決定 0131）原本就寫在借款段裡，一起搬過來。
//  純函式：不碰資料庫。
// ================================================================
import { NUM } from "../core/config.js";
import { CAS_GIFT, CAS_GIFT2, CAS_LIVE, CAS_TEXT } from "../casino/text.js";
import { backFromWork, sendToWork, workBench } from "../social/visitors.js";
import { casWorldOut, casWorldRoom, casHouseMove, casMint } from "../casino/book.js";
import { gbCollect, gbRoom, gbSplitOn, wtLed, wuDebit } from "../world/core.js";
import { casFill, casNum, casIsObj, casNz, casAddDays, casDaysBetween } from "../casino/core.js";
import { casFxaLiquidate } from "../stock/fxa.js";

// ---------- 跟 Yuga 借錢（決定 0064，取代原本的免費救濟） ----------
// w.loan：{ limit 現在的額度, list 沒還的借款 [{ id, amt 借了多少, owe 要還多少, day 哪天借, due 最晚哪天還 }], seq 下壹筆的編號,
//          ok 準時還清幾筆, late 逾期被扣幾次, notes 還沒給玩家看的「Yuga 來收錢了」, debtSince 籌碼從哪天開始是負的（不是負的就 null） }
// toHouse：到期被直接扣掉、還沒交給莊家的錢（換日扣款在 casWalletFix 裡，那時候手上不壹定有莊家；下壹次在交易裡碰到莊家時用 casLoanToHouse 交過去）
export const casLoanNew = () => ({ limit: NUM.casino.loan.limit, list: [], seq: 0, ok: 0, late: 0, notes: [], debtSince: null, toHouse: 0, toGb: 0, toGbAmt: 0 });
export const okDay = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
export function casLoanFix(w) {
  const L = w.loan, base = casLoanNew();
  for (const k of Object.keys(base)) if (L[k] == null) L[k] = base[k];
  L.limit = Math.max(0, Math.floor(casNz(L.limit, NUM.casino.loan.limit))); // 逾期會往下降，可以低於壹開始的 100 萬
  L.seq = Math.max(0, Math.floor(casNz(L.seq)));
  L.ok = Math.max(0, Math.floor(casNz(L.ok))); L.late = Math.max(0, Math.floor(casNz(L.late)));
  L.toHouse = Math.max(0, Math.floor(casNz(L.toHouse)));
  L.toHouseAmt = Math.max(0, Math.floor(casNz(L.toHouseAmt))); // 被扣掉那幾筆的本金（交給莊家時，莊家借出去還沒收回的本金跟著減）
  L.toGb = Math.max(0, Math.floor(casNz(L.toGb))); L.toGbAmt = Math.max(0, Math.floor(casNz(L.toGbAmt))); // 新借款（佩佩銀行出的）被扣掉、還沒交給佩佩銀行的錢和本金
  L.limit = Math.min(L.limit, NUM.casino.loan.capMax); // 額度上限（規劃 2.11a）：比上限高的立刻降下來，沒到期的借款照舊
  if (!casIsObj(L.lv) || (L.lv.day !== "" && !okDay(L.lv.day))) L.lv = { day: "", n: 0 };
  L.lv.n = Math.max(0, Math.floor(casNz(L.lv.n)));
  L.list = (Array.isArray(L.list) ? L.list : []).filter(x => casIsObj(x) && Number.isFinite(+x.amt) && +x.amt > 0 && okDay(x.day) && okDay(x.due))
    .map(x => ({ id: Math.floor(casNz(x.id)), ...(x.g ? { g: 1 } : {}), ...(x.gap ? { gap: 1 } : {}) /* 跳空借款的記號：還清前不能開新的留倉 */, ...(typeof x.tag === "string" ? { tag: x.tag } : {}) /* 哪張留倉單記的（除權息晚到要抵掉，lev.js） */, amt: Math.floor(+x.amt), owe: Math.max(Math.floor(+x.amt), Math.floor(casNz(x.owe, x.amt))), day: x.day, due: casLoanDueFix(x.day, x.due), at: Number.isFinite(+x.at) && x.at != null ? +x.at : null, ext: Math.max(0, Math.min(9, Math.floor(casNz(x.ext)))), parts: Math.max(0, Math.min(99, Math.floor(casNz(x.parts)))), lateHit: !!x.lateHit,
      plan: (Array.isArray(x.plan) ? x.plan : []).filter(s => casIsObj(s) && okDay(s.due) && Number.isFinite(+s.owe) && +s.owe > 0).slice(0, 8).map(s => ({ due: s.due, owe: Math.floor(+s.owe), amt: Math.max(0, Math.min(Math.floor(+s.owe), Math.floor(casNz(s.amt)))) })) }))
    .map(x => { if (x.plan.length) { x.owe = x.plan.reduce((a, s) => a + s.owe, 0); x.amt = Math.max(1, x.plan.reduce((a, s) => a + s.amt, 0)); x.due = x.plan[0].due; } else delete x.plan; return x; }); // 分期的借款：總和、到期日都從期表算出來，不會對不上
  L.notes = (Array.isArray(L.notes) ? L.notes : []).filter(s => typeof s === "string").slice(-5);
  if (!okDay(L.debtSince)) L.debtSince = null;
  if (w.chips >= 0) L.debtSince = null;
}
// 這筆最早什麼時候可以還（毫秒）；舊的借款沒記時間：馬上可以還
export const casLoanFrom = x => (x && Number.isFinite(x.at) ? x.at + NUM.casino.loan.repayAfterMin * 60000 : null);
// 準時還清壹筆之後的額度：多 limitPct%（無條件進位）
export const casLoanNext = limit => Math.min(NUM.casino.loan.capMax, Math.ceil(limit * (100 + NUM.casino.loan.limitPct) / 100));
// 要還多少：本金加利息，無條件進位
export const casLoanOwe = amt => Math.ceil(amt * (100 + NUM.casino.loan.interestPct) / 100);
// 還沒還的本金加起來
export const casLoanOpen = w => w.loan.list.reduce((s, x) => s + x.amt, 0);
// 還能借多少
// 欠款中（錢包是負的）額度鎖在壹開始的額度（規劃 2.11a）
export const casLoanLeft = w => Math.max(0, (w.chips < 0 ? Math.min(w.loan.limit, NUM.casino.loan.limit) : w.loan.limit) - casLoanOpen(w));
// 全館沒還的本金最多多少：max(outMin, 莊家的錢 × outPct%)
export const casLoanOutCap = house => Math.max(NUM.casino.loan.outMin, Math.floor(Math.max(0, house.bankroll) * NUM.casino.loan.outPct / 100));
// 換日：到期（今天 > due）沒還的，從籌碼直接扣，扣到負的也扣；每扣壹筆額度降 latePct%。籌碼變負的記下哪天開始
export function casLoanRoll(w, day) {
  const L = w.loan;
  if (!okDay(day)) return [];
  const late = L.list.filter(x => day > x.due);
  late.forEach(x => {
    // 分期的借款：只扣到期的那幾期（一個壹個），額度只降壹次（lateHit）；沒分期的整筆扣
    do {
      const s = Array.isArray(x.plan) && x.plan.length ? x.plan[0] : null, owe = s ? s.owe : x.owe, amt = s ? s.amt : x.amt;
      w.chips -= owe;
      if (x.g) { L.toGb += owe; L.toGbAmt += amt; } // 決定 0130：新借款扣的錢交給佩佩銀行
      else { L.toHouse += owe; L.toHouseAmt += amt; } // 扣掉的錢是還給莊家的（決定 0071），下壹次碰到莊家時交過去
      if (!x.lateHit) {
        L.late++;
        L.limit = Math.floor(L.limit * (100 - NUM.casino.loan.latePct) / 100);
        L.notes.push(casFill(CAS_TEXT.loanLate, { day: x.day.slice(5), owe: casNum(owe), limit: casNum(L.limit) }));
      }
      x.lateHit = true;
      if (s) { x.plan.shift(); x.owe -= owe; x.amt -= amt; if (x.plan.length) x.due = x.plan[0].due; }
    } while (x.plan && x.plan.length && day > x.due);
  });
  if (late.length) { L.list = L.list.filter(x => !(late.includes(x) && !(x.plan && x.plan.length))); L.notes = L.notes.slice(-5); }
  // 欠款從哪天算：這次扣的話，從最早那筆到期的隔天算（換日沒進賭場也照算）
  if (w.chips < 0) { if (!L.debtSince) L.debtSince = late.length ? casAddDays(late.map(x => x.due).sort()[0], 1) : day; } else L.debtSince = null;
  return late;
}
// 文化部資助壹位館友（決定 0131）：暱稱比對（去空白、小寫）、只壹次（house.cg[id]、w.gifts[id]）；錢從文化部（已知世界的 u-culture）出到錢包，守恆，不憑空、不是借款，莊家和博物館資金不經手；
// 同壹個交易裡寄壹封信（回傳 { id, mail }，伺服器寫進 mail/{uid}/items）。條件不符、已經撥過、已知世界付不出就回 null
export const casGiftKey = s => String(s == null ? "" : s).replace(/\s+/g, "").toLowerCase();
// 這個暱稱是不是文化部資助的對象（伺服器的 peek 用：是的才多做壹個交易）
// 所有的資助（決定 0131 第壹筆、0143 起可以多筆）；總開關是第壹筆的 on
export const casGiftList = () => { const G = NUM.casino.cultureGift; return G && G.on ? [G].concat(NUM.casino.cultureGiftMore || []) : []; };
export const casGiftWho = nick => casGiftList().some(G => G.nicks.some(x => casGiftKey(x) === casGiftKey(nick)));
// 回傳第壹封 { id, mail, got, list }；list ＝ 這次到的所有 { id, mail, got }（壹次可以到好幾筆）。uid 有給的話，撥款額同步加進水位的起點（不算賺的，決定 0143）
export function casCultureGift(w, house, nick, day, t, uid) {
  if (!w || !house || !okDay(day)) return null;
  const list = [];
  for (const G of casGiftList()) { const r = casGiftOne(w, house, G, nick, day, uid); if (r) list.push(r); }
  return list.length ? Object.assign({}, list[0], { list }) : null;
}
function casGiftOne(w, house, G, nick, day, uid) {
  if (!G.nicks.some(x => casGiftKey(x) === casGiftKey(nick))) return null;
  if (!casIsObj(house.cg)) house.cg = {};
  if (!casIsObj(w.gifts)) w.gifts = {};
  if (house.cg[G.id] || w.gifts[G.id]) return null;
  const n = Math.max(0, Math.floor(G.amt)); if (!(n > 0) || n > casWorldRoom(house, NUM.casino.world)) return null;
  const got = casWorldOut(w, house, "cultureGift", n, NUM.casino.world); if (got !== n) return null;
  wuDebit(house, "u-culture", n); wtLed(house, "cultureGift", "u-culture", "players", n); // 金流圖：文化部 → 館友
  house.cg[G.id] = day; w.gifts[G.id] = day;
  if (uid && house.pool && casIsObj(house.pool.who) && casIsObj(house.pool.who[uid])) house.pool.who[uid].base += n; // 撥款不算賺的：起點跟著加
  const T = G.letter === 2 ? CAS_GIFT2 : CAS_GIFT, id = ("cg-" + G.id).replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 100);
  return { id, mail: { id, from: T.name, title: T.title, note: [casFill(T.hello, { nick: String(nick) })].concat(T.lines).join("\n"), gift: { insp: 0, mood: 0 }, sent: day, expire: casAddDays(day, G.days || 365), claimed: false }, got: n };
}
// 現在借得到嗎：可以的話回 null，不行回原因（畫面上那壹條、Discord 都用這個）
export function casLoanWhyNot(w, playing, house) {
  const C = NUM.casino.loan;
  if (!w) return CAS_TEXT.loanBad;
  if (playing) return CAS_TEXT.loanPlaying;
  if (house && gbSplitOn(house)) { if (gbRoom(house) < C.min) return CAS_TEXT.loanGbShort; } // 決定 0130：看佩佩銀行放得出多少，不看莊家
  else if (house && !(house.bankroll > 0)) return CAS_TEXT.loanHouseNone; // 莊家沒有現金：借款暫停（規劃 2.11）
  // 欠款中（籌碼是負的）也可以借（翊文 11-10：「欠款中可以借」），壹樣受額度限制
  if (w.loan.list.length >= C.maxOpen) return casFill(CAS_TEXT.loanMany, { n: w.loan.list.length });
  if (casLoanLeft(w) < C.min) return CAS_TEXT.loanFull;
  return null;
}
// 現在借得到嗎（Discord 的「可以跟 Yuga 借」提醒看這個）。w 要是 casWalletFix 過的
export const casCanRelief = w => !!w && !casLoanWhyNot(w, false);
// 這句失敗的原因是不是「錢不夠」（買不起、下注不夠、斗內不夠）：是的話，借得到就多提醒壹句可以借
export function casPoorReason(reason) {
  const s = String(reason == null ? "" : reason);
  return [CAS_TEXT.betPoor, CAS_TEXT.dinerBroke, CAS_LIVE.poor, "籌碼不夠"].some(t => s.includes(t.split("{")[0]));
}
// 借：amt 是玩家要借的（字串、數字都收；"max" ＝借滿）。成功：籌碼加 amt，記壹筆要在 days 天內還 amt×(1+利息)
// t：伺服器現在的時間（毫秒）。借的時候記下來，repayAfterMin 分鐘之後才能還
// house：莊家（決定 0071，翊文 11-13：「從莊家來才對」）。借出去的錢從莊家出，還回來的本金加利息回到莊家。不給 house 只動錢包（舊的測試）
// 舊的 3 天借款延成 7 天（翊文 11-15：「原本最早欠錢是三天要還的那批改成給現在一樣的七天內還」；PR 504 起新借的就是 7 天）：
//   11-15（含）以前借、到期日剛好是借的那天＋3 的，改成借的那天＋7。利息照借的時候記的（owe 不動）。已經到期被扣掉的不在 list 裡，不會回來。冪等：改過的是＋7，不會再改
export const LOAN_OLD_UNTIL = "2026-11-15";
export function casLoanDueFix(day, due) {
  return okDay(day) && okDay(due) && day <= LOAN_OLD_UNTIL && due === casAddDays(day, 3) ? casAddDays(day, 7) : due;
}
// 還：id 沒給就還最早到期的那筆。要壹次還清那壹筆（本金加利息）。準時還清（到期前都算準時），額度多 limitPct%
export function casRepay(w, id, day, playing, t, house) {
  if (playing) return { ok: false, reason: CAS_TEXT.loanPlaying };
  const L = w.loan;
  const x = id == null ? L.list.slice().sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.id - b.id))[0] : L.list.find(y => y.id === Math.floor(Number(id)));
  if (!x) return { ok: false, reason: CAS_TEXT.loanNone };
  const from = casLoanFrom(x);
  if (from && Number.isFinite(t) && t < from) return { ok: false, reason: casFill(CAS_TEXT.loanTooSoon, { n: NUM.casino.loan.repayAfterMin, left: Math.ceil((from - t) / 60000) }) };
  if (w.chips < x.owe) return { ok: false, reason: casFill(CAS_TEXT.loanPoor, { owe: casNum(x.owe) }) };
  w.chips -= x.owe;
  if (house && x.g && gbSplitOn(house)) gbCollect(house, x.owe, x.amt); // 決定 0130：新借款還給佩佩銀行
  else if (house) { casHouseMove(house, "loanBack", x.owe); house.loansOut = Math.max(0, Math.floor(casNz(house.loansOut)) - x.amt); } // 本金加利息回到莊家
  L.list = L.list.filter(y => y !== x);
  if (!x.lateHit) { // 分期的借款有壹期逾期被扣過：額度已經降了，這次還清不算準時、不升級
    L.ok++;
    // 額度升級（規劃 2.11a）：當天借當天還的不升；壹天最多升 levelPerDay 級
    if (!casIsObj(L.lv)) L.lv = { day: "", n: 0 };
    if (L.lv.day !== day) L.lv = { day, n: 0 };
    if (x.day !== day && L.lv.n < NUM.casino.loan.levelPerDay) { L.limit = casLoanNext(L.limit); L.lv.n++; }
  }
  return { ok: true, loan: x, lines: [casFill(CAS_TEXT.loanBack, { owe: casNum(x.owe), limit: casNum(L.limit) })] };
}
// ---------- 部分還款、分期（決定 0114） ----------
// 付 p（先還利息、再還本金），從最早的一期開始。回傳 { principal 還掉的本金, interest 還掉的利息（含分期手續費）}；x.owe、x.amt、x.plan、x.due 跟著改
function casLoanTake(x, p) {
  let left = p, pr = 0, it = 0;
  const slices = Array.isArray(x.plan) && x.plan.length ? x.plan : [x];
  for (const s of slices) {
    if (left <= 0) break;
    const take = Math.min(left, s.owe), ip = Math.min(take, s.owe - s.amt), pp = take - ip;
    s.owe -= take; s.amt -= pp; pr += pp; it += ip; left -= take;
  }
  if (Array.isArray(x.plan) && x.plan.length) {
    x.plan = x.plan.filter(s => s.owe > 0);
    x.owe = x.plan.reduce((a, s) => a + s.owe, 0); x.amt = x.plan.reduce((a, s) => a + s.amt, 0);
    if (x.plan.length) x.due = x.plan[0].due;
  }
  return { principal: pr, interest: it };
}
// 一次最少還多少（這筆剩下的要還的，比這個少就只能壹次還清）
export const casLoanPartMin = x => Math.min(x.owe, Math.max(NUM.casino.loan.part.minAbs, Math.ceil(x.owe * NUM.casino.loan.part.minPct / 100)));
// 還壹部分：amt（籌碼）。先還利息、再還本金；不升信用、不算準時還清。opts.free ＝賣股還債來的（不受最低金額、錢包夠不夠看呼叫的人給的 opts.cap）
export function casRepayPart(w, id, amt, day, playing, t, house, opts) {
  opts = opts || {};
  if (playing) return { ok: false, reason: CAS_TEXT.loanPlaying };
  const L = w.loan, P = NUM.casino.loan.part;
  const x = id == null ? L.list.slice().sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : a.id - b.id))[0] : L.list.find(y => y.id === Math.floor(Number(id)));
  if (!x) return { ok: false, reason: CAS_TEXT.loanNone };
  const from = casLoanFrom(x);
  if (from && Number.isFinite(t) && t < from) return { ok: false, reason: casFill(CAS_TEXT.loanTooSoon, { n: NUM.casino.loan.repayAfterMin, left: Math.ceil((from - t) / 60000) }) };
  let p = Math.floor(Number(String(amt == null ? "" : amt).replace(/[,，\s]/g, "")));
  if (!Number.isFinite(p) || p <= 0) return { ok: false, reason: CAS_TEXT.loanBad };
  if (p >= x.owe) return casRepay(w, x.id, day, false, t, house); // 付得起整筆：就是整筆還清（有升級）
  if (!opts.free) {
    if (p < casLoanPartMin(x)) return { ok: false, reason: casFill(CAS_TEXT.loanPartMin, { n: casNum(casLoanPartMin(x)) }) };
    if ((x.parts || 0) >= P.max) return { ok: false, reason: casFill(CAS_TEXT.loanPartMany, { n: x.parts, max: P.max }) };
  }
  if (w.chips < p) return { ok: false, reason: casFill(CAS_TEXT.loanPoor, { owe: casNum(p) }) };
  w.chips -= p;
  const r = casLoanTake(x, p);
  if (house && x.g && gbSplitOn(house)) gbCollect(house, p, r.principal);
  else if (house) { casHouseMove(house, "loanBack", p); house.loansOut = Math.max(0, Math.floor(casNz(house.loansOut)) - r.principal); } // 還的錢回到莊家，沒還的本金減掉還掉的本金
  x.parts = (x.parts || 0) + 1;
  return { ok: true, loan: x, paid: p, principal: r.principal, interest: r.interest, lines: [casFill(CAS_TEXT.loanPart, { p: casNum(p), amt: casNum(x.amt), owe: casNum(x.owe), due: x.due.slice(5) })] };
}
// 轉分期：回 null ＝ 可以，不然回原因
export function casLoanSplitWhy(w, x, day, house) {
  const S = NUM.casino.loan.split, T = CAS_TEXT;
  if (!S.on) return T.loanSplitOff;
  if (!x) return T.loanNone;
  if (x.plan && x.plan.length) return T.loanSplitHad;
  if (day > x.due) return T.loanSplitLate;
  if (x.ext > 0) return T.loanSplitExt;
  if (!(casDaysBetween(x.day, day) >= S.minAgeDays)) return T.loanSplitAge;
  if (x.amt < S.minAmt) return casFill(T.loanSplitSmall, { n: casNum(S.minAmt) });
  return null;
}
// 分期的期表（不動東西，預覽也用這個）：k 期、每期隔 g 天。第 1 期 ＝ 原本的到期日；回傳 [{ due, owe, amt }] 和總手續費。手續費 ＝ 該期本金 × 日利率 × 延後天數，進位
export function casLoanSplitPlan(x, k, g) {
  const C = NUM.casino.loan, dayRate = C.interestPct / C.days / 100, plan = [];
  let fee = 0;
  const baseA = Math.floor(x.amt / k), baseO = Math.floor(x.owe / k);
  for (let i = 0; i < k; i++) {
    const a = baseA + (i === 0 ? x.amt - baseA * k : 0), o = baseO + (i === 0 ? x.owe - baseO * k : 0), f = i === 0 ? 0 : Math.ceil(a * dayRate * g * i);
    plan.push({ due: casAddDays(x.due, g * i), owe: o + f, amt: a }); fee += f;
  }
  return { plan, fee };
}
export function casLoanSplit(w, id, k, g, day, house) {
  const S = NUM.casino.loan.split, L = w.loan, x = L.list.find(y => y.id === Math.floor(Number(id)));
  k = Math.floor(+k); g = Math.floor(+g);
  if (!Number.isFinite(k) || !Number.isFinite(g) || k < S.kMin || k > S.kMax || g < S.gMin || g > S.gMax) return { ok: false, reason: casFill(CAS_TEXT.loanSplitBad, { kmin: S.kMin, kmax: S.kMax, gmin: S.gMin, gmax: S.gMax }) };
  const why = casLoanSplitWhy(w, x, day, house); if (why) return { ok: false, reason: why };
  const { plan, fee } = casLoanSplitPlan(x, k, g);
  x.plan = plan; x.owe = plan.reduce((a, s) => a + s.owe, 0); x.amt = plan.reduce((a, s) => a + s.amt, 0); x.due = plan[0].due;
  return { ok: true, loan: x, fee, lines: [casFill(CAS_TEXT.loanSplitOk, { k, fee: casNum(fee), plan: plan.map(s => s.due.slice(5) + " " + casNum(s.owe)).join("、") })] };
}
// 到期被直接扣掉的錢交給莊家（伺服器每個賭場交易讀到莊家時叫）。回傳交了多少
export function casLoanToHouse(w, house) {
  const L = w && w.loan;
  if (house && w && w.chips < 0 && w.fxa) casFxaLiquidate(w, house, -w.chips, house.day, 0); // 到期扣到負的：外資帳戶的外幣先換回來（決定 0177）。莊家還沒掛匯率時由 casFxaSweep 補做
  if (L && house && L.toGb > 0 && gbSplitOn(house)) { const g = Math.floor(L.toGb); gbCollect(house, g, Math.floor(casNz(L.toGbAmt))); L.toGb = 0; L.toGbAmt = 0; } // 新借款扣的：交給佩佩銀行（決定 0130）
  if (!L || !house || !(L.toHouse > 0)) return 0;
  const n = Math.floor(L.toHouse);
  casHouseMove(house, "loanBack", n); L.toHouse = 0;
  house.loansOut = Math.max(0, Math.floor(casNz(house.loansOut)) - Math.floor(casNz(L.toHouseAmt))); L.toHouseAmt = 0;
  return n;
}
// ---------- 欠款送參觀者去地下工作（決定 0064 第二部分） ----------
// w.work：{ vid, name, job, san 現在的理智, san0 下去前的理智, base 開工那天的欠款（正的）, since 開工那天, last 算到哪天, paid 還了多少 }，沒有就 null
export function casWorkFix(w) {
  const x = w.work;
  if (!casIsObj(x) || !okDay(x.since) || !(Number(x.base) > 0)) { w.work = null; return; }
  x.base = Math.floor(+x.base); x.san = Math.floor(casNz(x.san, 1)); x.san0 = Math.max(x.san, Math.floor(casNz(x.san0, x.san)));
  x.paid = Math.max(0, Math.floor(casNz(x.paid)));
  if (!okDay(x.last)) x.last = x.since;
  x.vid = String(x.vid || ""); x.name = String(x.name || "").slice(0, 24); x.job = x.job == null ? null : String(x.job);
}
// 每天還多少
export const casWorkPay = x => Math.min(Math.ceil(x.base * NUM.casino.work.payPct / 100), NUM.casino.work.payMax);
// 現在要不要送人下去：籌碼是負的，又沒人在工作（翊文 11-10：到期還不出來、負的超過壹天都要送；現在只有到期會變負的，所以負的就要送）
export const casMustWork = w => !!w && w.chips < 0 && !w.work;
// 換日：從上次算到的那天到今天，每過壹天還壹次、理智 −sanDay（最低 sanMin）。還清（回到 0）就停
export function casWorkRoll(w, day) {
  const x = w.work, C = NUM.casino.work;
  if (!x || !okDay(day) || day <= x.last) return 0;
  let n = casDaysBetween(x.last, day), got = 0;
  while (n-- > 0 && w.chips < 0) {
    const pay = Math.min(casWorkPay(x), -w.chips);
    casMint(w, "work", pay); x.paid += pay; got += pay; // 憑空：欠款被扣、工作補回 0（經濟規劃發現 4）
    x.san = Math.max(C.sanMin, x.san - C.sanDay);
  }
  x.last = day;
  if (w.chips >= 0) w.loan.debtSince = null;
  return got;
}
// 開工：P 是挑戰模式的存檔（伺服器在同壹個交易裡改）。vid 是要送下去的那位
export function casWorkStart(w, P, vid, day) {
  const C = NUM.casino.work;
  if (!P) return { ok: false, reason: CAS_TEXT.workWho };
  if (w.chips >= 0) return { ok: false, reason: CAS_TEXT.workNoDebt };
  if (w.work) return { ok: false, reason: CAS_TEXT.workAlready };
  const all = [P].concat(Array.isArray(P.visitors) ? P.visitors : []);
  const who = all.find(v => v && v.vid === vid);
  if (!who) return { ok: false, reason: CAS_TEXT.workWho };
  if (!who.job || who.dark || who.work) return { ok: false, reason: CAS_TEXT.workCant };
  const name = who.vname || `第 ${who.visitor || 1} 位參觀者`;
  if (P.vid === vid && !workBench(P).length) return { ok: false, needNew: true, reason: casFill(CAS_TEXT.workNeedNew, { name }) };
  const v = sendToWork(P, vid, day);
  if (!v) return { ok: false, reason: CAS_TEXT.workCant };
  w.work = { vid, name, job: v.job, san: Math.max(C.sanMin, Math.floor(casNz(v.sanity, C.sanMin))), san0: 0, base: -w.chips, since: day, last: day, paid: 0 };
  w.work.san0 = w.work.san;
  const pay = casWorkPay(w.work);
  return { ok: true, name, lines: [casFill(CAS_TEXT.workSent, { name, pay: casNum(pay), days: Math.ceil(w.work.base / pay) })] };
}
// 花靈感補理智：n 是要補幾點（補到下去前的理智為止）。靈感從存檔的博物館扣
export function casWorkCheer(w, P, n) {
  const C = NUM.casino.work, x = w.work;
  if (!x) return { ok: false, reason: CAS_TEXT.workNone };
  if (!P) return { ok: false, reason: CAS_TEXT.workWho };
  const room = x.san0 - x.san;
  if (room <= 0) return { ok: false, reason: CAS_TEXT.workFull };
  let k = Math.floor(Number(n));
  if (!Number.isFinite(k) || k < 1) k = 1;
  k = Math.min(k, room);
  const cost = k * C.inspPerSan;
  if (!(P.insp >= cost)) return { ok: false, reason: casFill(CAS_TEXT.workInsp, { n: cost }) };
  P.insp -= cost;
  x.san += k;
  return { ok: true, n: k, cost, lines: [casFill(CAS_TEXT.workCheered, { name: x.name, n: k, san: x.san })] };
}
// 回來：還清了（籌碼 ≥ 0）才回來。存檔裡那位拿掉工作的記號、理智換成工作完的。錢包沒有工作、存檔還掛著記號的（壞掉的）也清掉
export function casWorkEnd(w, P) {
  const x = w.work;
  if (x && w.chips < 0) return { ok: false, reason: casFill(CAS_TEXT.workLine, { name: x.name, san: x.san, san0: x.san0, debt: casNum(-w.chips), days: Math.ceil(-w.chips / casWorkPay(x)) }) };
  const v = P ? backFromWork(P, x ? x.vid : null, x ? x.san : NaN) : null;
  w.work = null;
  const notes = x && Array.isArray(x.notes) ? x.notes.filter(n => CAS_TEXT.meetNotes[n.t]).map(n => `${n.nick}：「${CAS_TEXT.meetNotes[n.t]}」`) : [];
  return { ok: true, back: !!(x || v), name: x ? x.name : v ? (v.vname || `第 ${v.visitor || 1} 位參觀者`) : "", san: x ? x.san : v ? v.sanity : null,
    lines: (x || v ? [casFill(CAS_TEXT.workBack, { name: x ? x.name : v.vname || "參觀者", san: x ? x.san : v.sanity })] : [])
      .concat(notes.length ? [casFill(CAS_TEXT.meetGot, { name: x.name, list: notes.join("、") })] : []) };
}
// 別的館友在地下遇到他（決定 0064 第三部分）：me 是遇到的人的錢包，w 是工作的人的錢包。kind：hello、give、note（tpl 是第幾句）
// 每位館友對同壹位工作的參觀者，每種壹天壹次（記在 w.work.met）
export function casWorkMeet(me, w, kind, tpl, day, who) {
  const C = NUM.casino.work, x = w && w.work;
  if (!x) return { ok: false, reason: CAS_TEXT.meetGone };
  if (!who || !who.uid) return { ok: false, reason: CAS_TEXT.meetGone };
  if (!casIsObj(x.met) || x.met.day !== day) x.met = { day, by: {} };
  const done = Array.isArray(x.met.by[who.uid]) ? x.met.by[who.uid] : [];
  if (!["hello", "give", "note"].includes(kind)) return { ok: false, reason: CAS_TEXT.meetGone };
  if (done.includes(kind)) return { ok: false, reason: CAS_TEXT.meetDone };
  let line;
  if (kind === "hello") {
    x.san = Math.min(x.san0, x.san + C.helloSan);
    line = casFill(CAS_TEXT.meetHelloOk, { name: x.name, n: C.helloSan });
  } else if (kind === "give") {
    if (!me || me.chips < C.giveChips) return { ok: false, reason: casFill(CAS_TEXT.meetPoor, { n: casNum(C.giveChips) }) };
    me.chips -= C.giveChips; w.chips += C.giveChips;
    line = casFill(CAS_TEXT.meetGiveOk, { name: x.name, n: casNum(C.giveChips) });
  } else {
    const t = CAS_TEXT.meetNotes[Math.floor(Number(tpl))];
    if (!t) return { ok: false, reason: CAS_TEXT.meetGone };
    if (!Array.isArray(x.notes)) x.notes = [];
    x.notes = x.notes.concat([{ nick: String(who.nick || "館友").slice(0, 12), t: Math.floor(Number(tpl)), day }]).slice(-10);
    line = casFill(CAS_TEXT.meetNoteOk, { name: x.name });
  }
  x.met.by[who.uid] = done.concat(kind);
  return { ok: true, kind, line, san: x.san };
}
// 公開給館友看的（Realtime Database 的 workers/{uid}）：只放名字、職業、理智、館主暱稱
export const casWorkPublic = (w, nick) => (w && w.work && w.chips < 0 ? { name: String(w.work.name || "參觀者").slice(0, 24), job: String(w.work.job || "").slice(0, 24), san: w.work.san, owner: String(nick || "館友").slice(0, 12) } : null);
// 畫面要的
export function casWorkView(w) {
  const x = w.work;
  if (!x) return null;
  const pay = casWorkPay(x);
  return { vid: x.vid, name: x.name, job: x.job, san: x.san, san0: x.san0, base: x.base, pay, since: x.since, paid: x.paid, debt: Math.max(0, -w.chips), done: w.chips >= 0,
    days: w.chips >= 0 ? 0 : Math.ceil(-w.chips / pay) };
}
