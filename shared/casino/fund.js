// 併帳基金（決定 0182、docs/規劃/經濟/帶單併帳基金規劃.md）：大家的錢進帶單者的同一個帶單帳戶，換成單位，同一個每單位淨值。
//  基金 ＝ 帶單者錢包裡的帶單帳戶 w.cp.lead：units 全部單位、ext 持有人手上的單位（帶單者自己的 ＝ units − ext）。
//  持有人錢包 w.cp.u[帶單者 uid] ＝ { units, put 投入的錢（含進出費）, hwm 最高水位（價值）, stop 停損 %, since, wk 上次結績效費那週的週一, paid 付過的績效費,
//    nick, nav 上次知道的每單位淨值（算淨值用）, seq, q: [排隊的單] }
//  單 ＝ { no, k: "sub" 申購｜"red" 贖回, amt 申購收的錢（先從錢包扣，算在 casCopyHeld）, units 贖回的單位, t 下單時間, seen: { tw, us } 下單後有沒有看到這個市場開盤, wait 還在等的市場 }
//  成交：基金持有的市場裡占淨值 waitPct% 以上的，下單之後都開過盤了才照那一刻的淨值成交（擋住用舊價申購）。
//  進出費 ＝ 基金當下的持股比例 × 各市場的實際成本，最低單邊 minFeePct%；費留在基金裡。申購的錢照比例買進、贖回照比例賣出。
//  贖回閘門：一個遊戲日最多贖回基金淨值的 gatePct%；先拿現金，不夠的照比例賣現股，錢到了才付。
//  績效費：每週結，超過最高水位的部分 feePct%，用單位付（持有人的單位轉給帶單者，不動現金）；贖回當下也結。
//  錢包的兩邊（持有人、帶單者）在同一個交易裡改。
import { NUM } from "../core/config.js";
import { CAS_ELDER_DAY, casAddDays, casDaysBetween, casFill, casNum } from "./core.js";
import { CAS_FUND } from "./copy_text.js";
import { STOCK_IDS, casStockBuyAmt, casStockFix, casStockIdHalt, stUnits, ST_FRAC } from "../stock/out.js";
import { casLevExWait, casLevKeptMove, casLevMarket } from "../stock/lev.js";
import { casFxHeld } from "../stock/fx_trade.js";
import { casCopyEquity, casCopyFix, casCopyFrozen, casCopyNav, casCopyRisk, casCopyTouch, casCopyWeek, cyIncoming, cySell, cyStkVal, cySpot, cyYoung } from "./copy.js";
import { casFxaFix } from "../stock/fxa_wallet.js";
import { casTradeMergeSys } from "../stock/trade_log.js";

const fdC = () => NUM.casino.copy;
const fdK = () => NUM.casino.copy.fund;
const fdBox = x => !!x && typeof x === "object" && !Array.isArray(x);
const fdN = v => (Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : 0);
const fdDay = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const fdR6 = x => Math.round(x * 1e6) / 1e6;
const fdTell = (w, line) => { const S = casStockFix(w); S.notes = S.notes.concat([line]).slice(-8); };
export const casFundName = nick => casFill(CAS_FUND.fullFmt, { nick: String(nick || "") });
export const casFundShort = nick => casFill(CAS_FUND.shortFmt, { nick: String(nick || "") });
// 經理人那一欄的「館友第 N 天」或「開館元老」。born：帶單者錢包的開戶日；拿不到回空字串（畫面就不寫）
export function casFundMgrTag(born, day) {
  if (!fdDay(born) || !fdDay(day)) return "";
  if (born === CAS_ELDER_DAY) return CAS_FUND.elder;
  return casFill(CAS_FUND.mgrDays, { n: casNum(Math.max(0, casDaysBetween(born, day))) });
}
const FD_MKS = ["tw", "us"];

// ---------- 存檔 ----------
export function casFundFix(w) {
  casCopyFix(w);
  if (!fdBox(w.cp.u)) w.cp.u = {};
  const U = w.cp.u;
  for (const uid of Object.keys(U)) {
    const u = U[uid];
    if (!fdBox(u)) { delete U[uid]; continue; }
    u.units = Number.isFinite(+u.units) && +u.units > 1e-9 ? fdR6(+u.units) : 0;
    u.put = fdN(u.put); u.hwm = fdN(u.hwm); u.paid = fdN(u.paid); u.stop = Math.min(90, fdN(u.stop)); u.seq = fdN(u.seq);
    u.since = fdDay(u.since) ? u.since : null; u.wk = fdDay(u.wk) ? u.wk : null; u.nick = String(u.nick || "").slice(0, 24);
    u.nav = Number.isFinite(+u.nav) && +u.nav > 0 ? +u.nav : 0;
    u.q = (Array.isArray(u.q) ? u.q : []).filter(o => fdBox(o) && (o.k === "sub" || o.k === "red") && fdN(o.no) > 0).map(o => ({
      no: fdN(o.no), k: o.k, amt: o.k === "sub" ? fdN(o.amt) : 0, units: o.k === "red" && +o.units > 0 ? fdR6(+o.units) : 0, t: fdN(o.t),
      seen: { tw: !!(o.seen && o.seen.tw), us: !!(o.seen && o.seen.us) }, wait: (Array.isArray(o.wait) ? o.wait : []).filter(m => FD_MKS.includes(m)), auto: !!o.auto, ...(o.ex ? { ex: true } : {}), ...(o.k === "red" && fdN(o.want) > 0 ? { want: fdN(o.want) } : {}),
    })).filter(o => (o.k === "sub" ? o.amt > 0 : o.units > 0));
    if (!(u.units > 0) && !u.q.length) delete U[uid];
  }
  return U;
}
const fdLocked = u => u.q.filter(o => o.k === "red").reduce((a, o) => a + o.units, 0);
export const casFundWaiting = w => !!(fdBox(w.cp) && fdBox(w.cp.u) && Object.values(w.cp.u).some(u => fdBox(u) && Array.isArray(u.q) && u.q.length > 0));

// ---------- 市場、費率 ----------
const fdOpen = (house, mk, day) => { const T = house && house.stk && house.stk[mk]; return !!(T && T.day === day && T.st === "open"); };
// 基金淨值裡各市場占幾成（現股、槓桿單的帳面）
function fdWeights(L, house) {
  const eq = casCopyEquity(L, house), out = { tw: 0, us: 0 };
  if (!(eq > 0)) return out;
  for (const id of STOCK_IDS) { const mk = casLevMarket(id); if (out[mk] !== undefined) out[mk] += cyStkVal(L, house, id); }
  for (const p of L.lev.pos) if (out[p.mk] !== undefined) out[p.mk] += Math.max(0, p.margin);
  for (const mk of FD_MKS) out[mk] = Math.min(1, out[mk] / eq);
  return out;
}
const fdCost = () => {
  const S = NUM.casino.stock, us = (NUM.casino.fxa.spread["USD-TWD"] || 0) / 100;
  return { tw: { in: S.feeOut.tw / 100, out: (S.feeOut.tw + S.taxPct) / 100 }, us: { in: us, out: us } };
};
export function casFundRates(L, house) {
  const W = fdWeights(L, house), C = fdCost(), min = fdK().minFeePct / 100;
  return { inR: Math.max(min, W.tw * C.tw.in + W.us * C.us.in), outR: Math.max(min, W.tw * C.tw.out + W.us * C.us.out), w: W };
}
const fdWaitMarkets = (L, house) => { const W = fdWeights(L, house); return FD_MKS.filter(mk => W[mk] >= fdK().waitPct / 100); };
// 做高、放空基金（fund_lev.js）也照同一套定價點：need 要等哪些市場、open 今天哪些開過盤
export const casFundWaitFor = (L, house, day) => ({ need: fdWaitMarkets(L, house), open: { tw: fdOpen(house, "tw", day), us: fdOpen(house, "us", day) } });
function fdMark(U, L, house, day) {
  const waits = fdWaitMarkets(L, house);
  for (const o of U.q) {
    for (const mk of FD_MKS) if (fdOpen(house, mk, day)) o.seen[mk] = true;
    o.wait = waits.filter(mk => !o.seen[mk]);
  }
}

// ---------- 申購贖回要做的買賣 ----------
// 系統替基金買賣的那壹筆標上原因（by "sub" 有人申購、"red" 有人贖回），經理人看得出不是自己買的（翊文 12-24）。
//  只多記：成交紀錄標在剛記的那壹筆；要先換匯的美股，標在排隊的單上，成交記紀錄時跟著走（out.js FXA_FILL.buy）
function fdSys(L, by, run) {
  const last = () => (Array.isArray(L.tl) ? L.tl[L.tl.length - 1] : null), a = last(), r = run(), b = last();
  if (b && b !== a) b.by = by;
  if (r && r.ok && r.queued) { const q = casFxaFix(L).q; if (q.length) q[q.length - 1].by = by; }
  casTradeMergeSys(L);
  return r;
}
// 告訴經理人（不寫是誰）。同壹分鐘的好幾筆併成壹則，通知只留 8 則，不要把別的擠掉
export const casFundLeadTell = (lw, L, day, t, add) => fdLeadTell(lw, L, day, t, add); // 旅客那條路也用（npc_fund.js）
function fdLeadTell(lw, L, day, t, add) {
  const S = casStockFix(lw), m = day + " " + Math.floor((+t || 0) / 60000), old = L.sn && L.sn.m === m && S.notes.includes(L.sn.line) ? L.sn : null;
  const x = { m, sub: (old ? old.sub : 0) + (add.sub || 0), bought: !!(add.bought || (old && old.bought)), kept: !!(add.kept || (old && old.kept)), red: !!(add.red || (old && old.red)) };
  const parts = [];
  if (x.sub) parts.push(casFill(!x.bought ? CAS_FUND.leadSubCash : x.kept ? CAS_FUND.leadSubKept : CAS_FUND.leadSub, { n: casNum(x.sub) }));
  if (x.red) parts.push(CAS_FUND.leadRed);
  x.line = parts.join("") + (x.bought || x.red ? CAS_FUND.leadTag : "");
  if (old) S.notes = S.notes.map(n => (n === old.line ? x.line : n)); else fdTell(lw, x.line);
  L.sn = x;
}
// 申購進來的錢照現在的持股比例買（槓桿單不動）。base ＝ 進來之前的淨值。回傳 { bought 有買, kept 有沒買到的 }
function fdInvest(L, house, net, base, day, t) {
  const out = { bought: false, kept: false };
  if (!(base > 0) || !(net > 0)) return out;
  for (const id of STOCK_IDS) {
    const v = cyStkVal(L, house, id);
    if (!(v > 0)) continue;
    const amt = Math.floor(net * v / base);
    if (!casStockIdHalt(house, id, day, t) && amt >= fdC().minTrade && fdSys(L, "sub", () => casStockBuyAmt(L, house, id, amt, day, t, { pay: "twd" })).ok) out.bought = true;
    else out.kept = true;
  }
  return out;
}
export const casFundInvest = (L, house, net, base, day, t) => fdInvest(L, house, net, base, day, t); // 旅客申購也用（npc_fund.js）
// 贖回要的現金不夠：照比例賣現股（排著換回籌碼的美股先扣掉）
function fdRaise(L, house, need, day, t) {
  need -= cyIncoming(L, house);
  const spot = cySpot(L, house);
  let sold = false;
  if (!(need > 0) || !(spot > 0)) return sold;
  const frac = Math.min(1, need * 1.02 / spot);
  for (const id of STOCK_IDS) {
    const v = cyStkVal(L, house, id);
    if (!(v > 0) || casStockIdHalt(house, id, day, t)) continue;
    const amt = frac >= 1 ? Infinity : Math.floor(v * frac);
    if ((amt === Infinity || amt >= fdC().minTrade) && fdSys(L, "red", () => cySell(L, house, id, amt, day, t)).ok) sold = true;
  }
  // 要的錢太少、按比例每一支都不到最低交易額：改賣一支的最低交易額，不然這張贖回單永遠付不出來
  const min = fdC().minTrade;
  if (!sold) for (const id of STOCK_IDS) {
    const v = cyStkVal(L, house, id);
    if (v > 0 && !casStockIdHalt(house, id, day, t) && fdSys(L, "red", () => cySell(L, house, id, v <= min ? Infinity : min, day, t)).ok) return true;
  }
  return sold;
}

export const casFundRaise = (L, house, need, day, t) => fdRaise(L, house, need, day, t);

// 排隊的單在等什麼（畫面用）：held 有股票暫停買賣、open 開盤、data 除權息資料、soon 快成交了。兩個都在等先說開盤
export const casFundPendWhy = p => (p.held ? "held" : p.wait && p.wait.length ? "open" : p.ex ? "data" : "soon");
// ---------- 持有人的動作（只動持有人自己的錢包；成交在 casFundRun） ----------
export function casFundSub(w, uid, snap, A, day, t) {
  const K = fdC(), U = casFundFix(w), amt = fdN(A.amt);
  if (!K.on || !K.fund) return { ok: false, reason: CAS_FUND.off };
  if (A.self) return { ok: false, reason: CAS_FUND.self };
  const y = cyYoung(w, day); if (y) return y;
  if (!snap || !snap.on) return { ok: false, reason: CAS_FUND.noFund };
  const u = U[uid];
  if (!u && Object.keys(U).length >= K.maxFollow) return { ok: false, reason: casFill(CAS_FUND.maxFund, { n: K.maxFollow }) };
  if (!u && A.ack !== true) return { ok: false, reason: CAS_FUND.ackNeed };
  if (amt < K.followMin) return { ok: false, reason: casFill(CAS_FUND.minSub, { n: casNum(K.followMin) }) };
  if (amt > w.chips) return { ok: false, reason: casFill(CAS_FUND.poor, { n: casNum(Math.max(0, w.chips)) }) };
  if (fdN(snap.eq) + amt > K.fund.navCap) return { ok: false, reason: CAS_FUND.capFull };
  const stop = A.stop == null ? K.stopPct : Math.min(90, fdN(A.stop));
  const v = u || (U[uid] = { units: 0, put: 0, hwm: 0, stop, since: day, wk: casCopyWeek(day), paid: 0, nick: snap.nick, nav: (+snap.nv > 0 ? snap.nv / 100 : 1), seq: 0, q: [] });
  v.seq += 1; w.chips -= amt;
  v.q.push({ no: v.seq, k: "sub", amt, units: 0, t, seen: { tw: false, us: false }, wait: [], auto: false });
  return { ok: true, no: v.seq, lines: [casFill(CAS_FUND.subOk, { n: casNum(amt), name: casFundShort(snap.nick) })] };
}
// 贖回 amt 籌碼（照上次知道的淨值換成單位）或全部。單位先鎖住，成交前可以取消
//  帶單帳戶在等除權息資料的時候（lw、house 給了才看得出來）淨值可能不對：留著金額（want），成交那一刻才換成單位
export function casFundRed(w, uid, A, nav, t, lw, house) {
  const K = fdC(), u = casFundFix(w)[uid];
  if (!u || !(u.units > 0)) return { ok: false, reason: CAS_FUND.redNone };
  const free = fdR6(u.units - fdLocked(u)), nv = nav > 0 ? nav : u.nav > 0 ? u.nav : 1;
  if (!(free > 0)) return { ok: false, reason: CAS_FUND.redNone };
  const L = lw && lw.cp && lw.cp.lead, held = !!L && casCopyFrozen(casCopyFix(lw).lead, house), want = !A.all && L && (held || casLevExWait(L.lev, house, t)) ? fdN(A.amt) : 0;
  const units = A.all ? free : want ? Math.min(free, fdR6(want / nv)) : fdR6(fdN(A.amt) / nv);
  if (!A.all && fdN(A.amt) < K.minTrade) return { ok: false, reason: casFill(CAS_FUND.redSmall, { n: casNum(K.minTrade) }) };
  if (units > free + 1e-6) return { ok: false, reason: casFill(CAS_FUND.redOver, { n: String(free) }) };
  u.seq += 1;
  u.q.push({ no: u.seq, k: "red", amt: 0, units: Math.min(units, free), t, seen: { tw: false, us: false }, wait: [], auto: false, ...(want ? { want } : {}) });
  if (want) return { ok: true, no: u.seq, lines: [casFill(held ? CAS_FUND.redHeld : CAS_FUND.redWait, { name: casFundShort(u.nick), n: casNum(want) })] };
  return { ok: true, no: u.seq, lines: [casFill(CAS_FUND.redOk, { name: casFundShort(u.nick), units: String(Math.min(units, free)) })] };
}
export function casFundCancel(w, uid, no) {
  const u = casFundFix(w)[uid], i = u ? u.q.findIndex(o => o.no === fdN(no)) : -1;
  if (i < 0) return { ok: false, reason: CAS_FUND.cancelNone };
  const o = u.q[i];
  if (o.k === "sub") w.chips += o.amt;
  u.q.splice(i, 1);
  if (!(u.units > 0) && !u.q.length) delete w.cp.u[uid];
  return { ok: true, lines: [CAS_FUND.cancelOk] };
}
export function casFundSetStop(w, uid, stop) {
  const u = casFundFix(w)[uid], n = Number(stop);
  if (!u) return { ok: false, reason: CAS_FUND.redNone };
  if (!(n >= 0 && n <= 90)) return { ok: false, reason: CAS_FUND.stopBad };
  u.stop = Math.floor(n);
  return { ok: true, lines: [casFill(CAS_FUND.stopSet, { n: u.stop })] };
}

// ---------- 成交（兩個錢包同一個交易：hw 持有人、lw 帶單者）----------
//  順序：標記開盤 → 帶單者關了就退申購、排贖回 → 停損 → 單照下單時間成交 → 週結績效費。回傳 { pend 還有排隊的單, lead 要告訴帶單者的話 }
export function casFundRun(hw, lw, lUid, house, day, t) {
  const K = fdC(), F = fdK(), U = casFundFix(hw)[lUid], out = { pend: false, lead: [] };
  if (!U) return out;
  casCopyTouch(lw, house, day, t); // 基金的強平、換匯、配息先跑完，淨值才準
  const L = casCopyFix(lw).lead, name = casFundShort(U.nick);
  if (!L || !(L.units > 0)) { // 基金不見了：退申購
    for (const o of U.q) if (o.k === "sub") hw.chips += o.amt;
    U.q = U.q.filter(o => o.k === "red");
    return Object.assign(out, { pend: false });
  }
  fdMark(U, L, house, day);
  if (!L.on) { // 帶單者停止帶單：申購退回、單位自動排贖回
    for (const o of U.q.filter(x => x.k === "sub")) { hw.chips += o.amt; fdTell(hw, casFill(CAS_FUND.subBack, { name, n: casNum(o.amt), why: CAS_FUND.subBackOff })); }
    U.q = U.q.filter(o => o.k === "red");
    const free = fdR6(U.units - fdLocked(U));
    if (free > 0) { U.seq += 1; U.q.push({ no: U.seq, k: "red", amt: 0, units: free, t, seen: { tw: false, us: false }, wait: [], auto: true }); fdMark(U, L, house, day); fdTell(hw, casFill(CAS_FUND.redOff, { name })); }
  }
  const held = casCopyFrozen(L, house), exWait = held || casLevExWait(L.lev, house, t); // 有股票暫停買賣，或帳戶剛在股價大跳動時平掉留倉單：淨值可能不對，停損不判斷、單先不成交
  const nav0 = casCopyNav(L, house);
  if (!exWait && U.units > 0 && U.stop > 0 && U.put > 0 && U.units * nav0 * 100 <= U.put * (100 - U.stop) && !U.q.some(o => o.k === "red")) { // 停損：排壹筆全部贖回
    const free = fdR6(U.units - fdLocked(U));
    if (free > 0) { U.seq += 1; U.q.push({ no: U.seq, k: "red", amt: 0, units: free, t, seen: { tw: false, us: false }, wait: [], auto: true }); fdMark(U, L, house, day); fdTell(hw, casFill(CAS_FUND.redAuto, { name })); }
  }
  const gate = () => { if (!L.gate || L.gate.day !== day) L.gate = { day, cap: Math.floor(casCopyEquity(L, house) * F.gatePct / 100), used: 0 }; return L.gate; };
  const navIn = casCopyNav(L, house); // 申贖前後的淨值：差的部分不算進做高、放空的價（進出費留在基金裡，不然可以靠一直申贖幫做高的人抬價）
  for (const o of U.q) { if (exWait) o.ex = true; else delete o.ex; if (held) o.held = true; else delete o.held; }
  for (const o of U.q.slice().sort((a, b) => a.t - b.t || a.no - b.no)) {
    if (exWait) break;
    if (o.wait.length) continue; // 還在等開盤
    const nav = casCopyNav(L, house), eq = casCopyEquity(L, house), R = casFundRates(L, house);
    if (o.k === "sub") {
      if (!L.on || !(nav > 0)) continue;
      if (eq + o.amt > F.navCap) { hw.chips += o.amt; U.q.splice(U.q.indexOf(o), 1); fdTell(hw, casFill(CAS_FUND.subBack, { name, n: casNum(o.amt), why: CAS_FUND.subBackCap })); continue; }
      const fee = Math.ceil(o.amt * R.inR - 1e-9), net = o.amt - fee, units = fdR6(net / nav);
      L.chips += o.amt; L.units = fdR6(L.units + units); L.ext = fdR6(L.ext + units);
      U.units = fdR6(U.units + units); U.put += o.amt; U.hwm += net;
      U.q.splice(U.q.indexOf(o), 1);
      fdLeadTell(lw, L, day, t, Object.assign({ sub: o.amt }, fdInvest(L, house, net, eq, day, t)));
      fdTell(hw, casFill(CAS_FUND.subDone, { name, n: casNum(o.amt), nav: (nav * 100).toFixed(2), fee: casNum(fee), units: String(units) }));
      continue;
    }
    // 贖回
    if (o.want) { if (!(nav > 0)) continue; o.units = fdR6(Math.max(0, Math.min(o.want / nav, U.units - fdLocked(U) + o.units))); delete o.want; }
    const G = gate(), have = Math.min(o.units, U.units), cash = Math.max(0, L.chips - casFxHeld(L));
    if (!(have > 0)) { U.q.splice(U.q.indexOf(o), 1); continue; }
    const calc = X => { // 這次贖回 X 單位：績效費（單位）、燒掉的單位、付出的現金
      const hwmPart = U.hwm * X / U.units, gain = Math.max(0, X * nav - hwmPart), fee = Math.floor(gain * K.feePct / 100), uf = fdR6(fee / nav), b = fdR6(X - uf);
      return { fee, uf, b, pay: Math.floor(b * nav * (1 - R.outR)), trade: Math.floor(b * nav * R.outR) };
    };
    // 值不到 1 籌碼的零頭永遠付不出來，單子不能一直掛著：全部都是零頭就收掉單位，不然只撤單
    if (nav > 0 && calc(have).pay <= 0) { if (have >= U.units - 1e-6) { L.units = fdR6(L.units - have); L.ext = fdR6(Math.max(0, L.ext - have)); U.units = U.put = U.hwm = 0; } U.q.splice(U.q.indexOf(o), 1); continue; }
    let X = Math.min(have, Math.max(0, (G.cap - G.used) / nav));
    for (let i = 0; i < 6 && X > 0; i++) { const c = calc(X); if (c.pay <= cash) break; X = fdR6(X * Math.max(0.5, cash / Math.max(1, c.pay)) * 0.999); }
    const c = X > 0 ? calc(X) : null;
    // 現金不夠付就不付（付了基金現金會變負、被歸零，等於憑空生錢）：先賣股，下次再付
    if (!c || c.pay <= 0 || c.pay > cash || (c.b * nav < K.minTrade && X < have)) { if (fdRaise(L, house, Math.floor(Math.min(have * nav, G.cap - G.used) * (1 - R.outR)) - cash, day, t)) fdLeadTell(lw, L, day, t, { red: true }); continue; }
    const share = X / U.units;
    L.chips -= c.pay; hw.chips += c.pay;
    L.units = fdR6(L.units - c.b); L.ext = fdR6(Math.max(0, L.ext - X)); G.used += X * nav;
    U.hwm = Math.floor(U.hwm * (1 - share)); U.put = Math.floor(U.put * (1 - share)); U.units = fdR6(U.units - X); U.paid += c.fee;
    casCopyFix(lw).earn += c.fee;
    o.units = fdR6(o.units - X);
    fdTell(hw, casFill(CAS_FUND.redDone, { name, units: String(X), nav: (nav * 100).toFixed(2), fee: casNum(c.trade), perf: casNum(c.fee), n: casNum(c.pay) }));
    if (c.fee > 0) fdTell(lw, casFill(CAS_FUND.perfGot, { nick: U.nick || "館友", fee: casNum(c.fee) }));
    if (o.units < 1e-6 || U.units < 1e-6) U.q.splice(U.q.indexOf(o), 1);
    else if (fdRaise(L, house, Math.floor(Math.min(o.units * nav, Math.max(0, G.cap - G.used)) * (1 - R.outR)) - Math.max(0, L.chips - casFxHeld(L)), day, t)) fdLeadTell(lw, L, day, t, { red: true });
  }
  const navOut = casCopyNav(L, house);
  if (navIn > 0 && navOut > 0 && Math.abs(navOut / navIn - 1) > 1e-12) L.fa = (L.fa > 0 ? L.fa : 1) * (navOut / navIn);
  // 週結績效費（用單位付）
  const wk = casCopyWeek(day);
  if (U.units > 0 && U.wk !== wk && !exWait) {
    const nav = casCopyNav(L, house), value = Math.floor(U.units * nav), gain = Math.max(0, value - U.hwm), fee = Math.floor(gain * K.feePct / 100), uf = fdR6(fee / nav);
    if (fee > 0) { U.units = fdR6(U.units - uf); L.ext = fdR6(Math.max(0, L.ext - uf)); U.paid += fee; casCopyFix(lw).earn += fee; fdTell(hw, casFill(CAS_FUND.perfPaid, { name, fee: casNum(fee), pct: K.feePct })); fdTell(lw, casFill(CAS_FUND.perfGot, { nick: U.nick || "館友", fee: casNum(fee) })); }
    U.hwm = Math.max(0, value - fee); U.wk = wk;
  }
  U.nav = casCopyNav(L, house);
  if (U.q.some(o => o.k === "red")) L.mqT = +t || 0;
  if (!(U.units > 0) && !U.q.length) delete hw.cp.u[lUid];
  out.pend = casFundWaiting(hw) && !!hw.cp.u[lUid] && hw.cp.u[lUid].q.length > 0;
  return out;
}

// ---------- 搬家：舊的跟單帳戶搬進基金（決定 0182）----------
//  搬得了的：沒有在結束、贖回、欠抽成，沒有外匯單、排隊的外匯單、排著的換匯、排著的股票單。搬不了的先設 mig（跟單排程會把外匯單平掉），下次再看。
//  搬法：單位 ＝ 市值 ÷ 基金淨值；現金、現股、零碎股、成本、台股美股的槓桿單整份併進基金帳戶。搬完淨值不變、每個人的價值不變。
export function casFundMigrateReady(F) {
  const fxBusy = F.lev.pos.some(p => p.mk === "fx") || (fdBox(F.fx) && ((F.fx.q || []).length || (F.fx.o || []).length));
  const fxaBusy = fdBox(F.fxa) && ((F.fxa.q || []).length > 0 || (F.fxa.o || []).length > 0 || fdN(F.fxa.holdTwd) > 0 || Object.values(F.fxa.bal || {}).some(v => v > 0));
  return !F.end && !F.rd && !(F.owe > 0) && !fxBusy && !fxaBusy && !(F.stk.orders && F.stk.orders.length);
}
export function casFundMigrate(fw, lw, lUid, house, day, t) {
  const F = casCopyFix(fw).f[lUid], L = casCopyFix(lw).lead;
  if (!F || !L || !L.on || !(L.units > 0)) return { ok: false };
  casCopyTouch(fw, house, day, t); casCopyTouch(lw, house, day, t);
  if (!casFundMigrateReady(F) || casLevExWait(L.lev, house, t)) { if (!F.mig && !F.end) F.mig = true; return { ok: false, wait: true }; }
  const nav = casCopyNav(L, house), V = casCopyEquity(F, house) - F.owe, e0 = casCopyEquity(L, house);
  if (!(nav > 0) || !(V > 0)) return { ok: false };
  L.chips += F.chips; F.chips = 0;
  const A = casStockFix(L), B = casStockFix(F);
  for (const id of STOCK_IDS) {
    const own = fdN(B.own[id]), frac = fdN(B.frac && B.frac[id]), cost = fdN(B.cost && B.cost[id]);
    if (own > 0) A.own[id] = fdN(A.own[id]) + own;
    if (frac > 0) { const f = fdN(A.frac[id]) + frac; A.own[id] = fdN(A.own[id]) + Math.floor(f / ST_FRAC); if (f % ST_FRAC > 0) A.frac[id] = f % ST_FRAC; else delete A.frac[id]; }
    if (cost > 0) A.cost[id] = fdN(A.cost[id]) + cost;
    for (const d of Object.keys(B.dv.start)) { const n = fdN(B.dv.start[d][id]); if (n > 0) { if (!fdBox(A.dv.start[d])) A.dv.start[d] = {}; A.dv.start[d][id] = fdN(A.dv.start[d][id]) + n; } }
  }
  for (const p of F.lev.pos) { L.lev.seq += 1; L.lev.pos.push(Object.assign({}, p, { no: L.lev.seq })); }
  F.lev.pos = [];
  const units = fdR6(V / nav);
  L.units = fdR6(L.units + units); L.ext = fdR6(L.ext + units);
  const U = casFundFix(fw);
  U[lUid] = { units, put: F.put, hwm: F.hwm, stop: F.stop, since: F.since, wk: F.wk, paid: F.paid, nick: F.nick, nav, seq: 0, q: [] };
  casLevKeptMove(F, fw, `m:${lUid}`); // 平掉的槓桿單記錄跟著人走
  delete fw.cp.f[lUid];
  casFundFix(fw);
  const e1 = casCopyEquity(L, house);
  if (Math.abs(e1 - e0 - V) > Math.max(5, V * 1e-4)) throw new Error(`搬家對不上：基金 ${e0} → ${e1}，搬進 ${V}`);
  fdTell(fw, casFill(CAS_FUND.migrated, { nick: F.nick, name: casFundName(F.nick), units: String(units), n: casNum(Math.floor(units * nav)) }));
  return { ok: true, units, value: V };
}

// ---------- 給畫面的 ----------
export function casFundCfg() {
  const F = fdK();
  return { minSub: fdC().followMin, minFeePct: F.minFeePct, waitPct: F.waitPct, gatePct: F.gatePct, ownMinPct: F.ownMinPct, navCap: F.navCap, ack: CAS_FUND.ack, warn: CAS_FUND.warn.slice() };
}
// 我持有的基金（holds）；lead 是我自己的基金多出來的欄位。navOf(uid)：現在的每單位淨值（快照），沒有就用上次知道的
export function casFundView(w, house, navOf) {
  const U = casFundFix(w), holds = [];
  for (const uid of Object.keys(U)) {
    const u = U[uid], nav = (navOf && navOf(uid)) || u.nav || 0, value = Math.floor(u.units * nav);
    holds.push({ uid, nick: u.nick, name: casFundName(u.nick), short: casFundShort(u.nick), units: u.units, nav: Math.round(nav * 1e6) / 1e4, value, put: u.put, hwm: u.hwm, stop: u.stop, since: u.since, paid: u.paid, ret: u.put > 0 ? Math.round((value / u.put - 1) * 1e4) / 1e4 : 0,
      pend: u.q.map(o => ({ no: o.no, k: o.k, amt: o.amt, units: o.units, t: o.t, wait: o.wait.slice(), auto: o.auto, ex: !!o.ex, held: !!o.held, ...(o.want ? { want: o.want } : {}) })) });
  }
  const L = fdBox(w.cp) && fdBox(w.cp.lead) ? w.cp.lead : null;
  let lead = null;
  if (L) {
    const nav = casCopyNav(L, house), eq = casCopyEquity(L, house), own = Math.max(0, L.units - L.ext);
    lead = { name: null, nav: Math.round(nav * 1e6) / 1e4, units: fdR6(L.units), own: fdR6(own), ownValue: Math.floor(own * nav), ext: fdR6(L.ext), npcOk: !L.noNpc, npcFrom: L.npcOff ? casAddDays(L.npcOff, NUM.casino.copy.npcFund.offDays) : null, npcN: Object.keys(L.npc || {}).length, minOwn: L.ext > 0 ? Math.max(fdC().leadMin, Math.ceil(eq * fdK().ownMinPct / 100)) : 0, risk: casCopyRisk(L), equity: eq };
  }
  return { holds, fund: casFundCfg(), fundLead: lead };
}
