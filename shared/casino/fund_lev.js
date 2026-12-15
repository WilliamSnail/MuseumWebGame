// ================================================================
//  基金做高和放空基金（決定 0182；docs/規劃/經濟/帶單併帳基金規劃.md 15.2）
//  持有人拿錢包的錢當保證金，對「基金的每單位淨值」做多或放空，1～max 倍。對手是外面世界，不是基金。
//  持有人錢包 w.cp.lv[經理人 uid] ＝ { nick, nav 上次知道的淨值, seq, q: [排隊的單], pos: [部位] }
//    單 ＝ { no, k: "open"｜"close", side, lev, margin（先從錢包扣）, pid（要平哪一筆）, t, seen: { tw, us }, wait, auto }
//    部位 ＝ { no, side, lev, margin 現在剩的保證金, im 開倉時的保證金, units 名目換成幾個單位, entry 進場淨值, day, night 過夜費算到哪天, chk: { d, i } }
//  經理人的基金 L.lv[持有人 uid] ＝ { long, short（單位）, k 最高倍數 }：給三條上限用，每次成交、結算後照持有人的部位重算。
//  開倉、平倉：跟申購贖回一樣等占基金 waitPct% 以上的市場開過盤，而且最早下一分鐘（擋舊價）。
//  三條上限：基金曝險 × 做高倍數 ≤ max；做多總名目 ≤ 基金市值；放空總名目 ≤ 經理人自己的單位市值。
//  強平：剩下的保證金加浮動賺賠 ≤ 開倉保證金的 forcePct%。照每分鐘的淨值紀錄（fund_nav.js）補查，碰到之後用下一個紀錄的價。
// ================================================================
import { NUM } from "../core/config.js";
import { casCount, casWorldIn, casWorldOut } from "./book.js";
import { casFill, casNum } from "./core.js";
import { CAS_FUND } from "./copy_text.js";
import { casStockFix } from "../stock/out.js";
import { casLevFix, casLevLevel, casLevMaxLev, casLevPosLimit, casLevProfitCap, lqGapLoan, lqNetOf } from "../stock/lev.js";
import { casCopyDebt, casCopyEquity, casCopyFix, casCopyLvPx, casCopyNav, casCopyTouch, cySpot, cyYoung } from "./copy.js";
import { casFundRates, casFundShort, casFundWaitFor } from "./fund.js";
import { casFundNavPath } from "./fund_nav.js";
import { fxIdx } from "../stock/fx.js";

const flC = () => NUM.casino.copy.fund.lv;
const flBox = x => !!x && typeof x === "object" && !Array.isArray(x);
const flN = v => (Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : 0);
const flF = v => (Number.isFinite(+v) && +v > 0 ? +v : 0);
const flDay = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const flR6 = x => Math.round(x * 1e6) / 1e6;
const flForce = () => (+NUM.casino.fx.forcePct || 30) / 100;
const flTell = (w, line) => { const S = casStockFix(w); S.notes = S.notes.concat([line]).slice(-8); };
const flNext = (s, n) => { const [y, m, d] = s.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const flMin = t => Math.floor(+t / 60000);
const flSide = side => (side === "short" ? CAS_FUND.lvShort : CAS_FUND.lvLong);

// ---------- 存檔 ----------
export function casFundLvFix(w) {
  casCopyFix(w);
  if (!flBox(w.cp.lv)) w.cp.lv = {};
  const M = w.cp.lv;
  for (const uid of Object.keys(M)) {
    const h = M[uid];
    if (!flBox(h)) { delete M[uid]; continue; }
    h.nick = String(h.nick || "").slice(0, 24); h.nav = flF(h.nav); h.seq = flN(h.seq);
    h.pos = (Array.isArray(h.pos) ? h.pos : []).filter(p => flBox(p) && flN(p.no) > 0 && flF(p.units) && flF(p.entry) && flN(p.im) > 0).map(p => ({
      no: flN(p.no), side: p.side === "short" ? "short" : "long", lev: Math.max(1, flN(p.lev)), margin: flN(p.margin), im: flN(p.im), units: flR6(+p.units), entry: +p.entry,
      day: flDay(p.day) ? p.day : null, night: flDay(p.night) ? p.night : null, chk: flBox(p.chk) && flDay(p.chk.d) ? { d: p.chk.d, i: Math.floor(+p.chk.i) || 0 } : null }));
    h.q = (Array.isArray(h.q) ? h.q : []).filter(o => flBox(o) && (o.k === "open" || o.k === "close") && flN(o.no) > 0).map(o => ({
      no: flN(o.no), k: o.k, side: o.side === "short" ? "short" : "long", lev: Math.max(1, flN(o.lev)), margin: o.k === "open" ? flN(o.margin) : 0, pid: o.k === "close" ? flN(o.pid) : 0,
      t: flN(o.t), seen: { tw: !!(o.seen && o.seen.tw), us: !!(o.seen && o.seen.us) }, wait: (Array.isArray(o.wait) ? o.wait : []).filter(m => m === "tw" || m === "us"), auto: !!o.auto,
    })).filter(o => (o.k === "open" ? o.margin > 0 : o.pid > 0));
    if (!h.pos.length && !h.q.length) delete M[uid];
  }
  return M;
}
// 要不要每分鐘碰：有排隊的單或開著的部位
export const casFundLvBusy = w => !!(flBox(w.cp) && flBox(w.cp.lv) && Object.keys(w.cp.lv).length);

// ---------- 曝險和上限 ----------
// 基金曝險 ＝（現股 ＋ 槓桿、外匯的名目，排隊中的也算）÷ 基金市值
export function casFundExposure(L, house) {
  const eq = casCopyEquity(L, house);
  const lev = ((L.lev && L.lev.pos) || []).reduce((a, p) => a + flN(p.margin) * Math.max(1, flN(p.lev)), 0);
  const fx = L.fx ? (L.fx.q || []).concat(L.fx.o || []).reduce((a, o) => a + (o && o.margin ? flN(o.margin) * Math.max(1, flN(o.lev)) : 0), 0) : 0;
  return eq > 0 ? (cySpot(L, house) + lev + fx) / eq : 0;
}
const flSum = (L, key, skip) => Object.entries(flBox(L.lv) ? L.lv : {}).reduce((a, [uid, x]) => a + (uid === skip ? 0 : flF(x && x[key])), 0);
const flMaxK = L => Object.values(flBox(L.lv) ? L.lv : {}).reduce((a, x) => Math.max(a, flN(x && x.k)), 0);
// 莊家的複本：JSON 複製會丟掉藏起來的欄位（_fx 即時匯率、_usOld 美股舊日子，用 defineProperty 掛上、不寫進文件），要另外接回去。
//  12-15：漏接 _fx，有人做高、放空基金之後，經理人買賣美股在複本試的那次一律「匯率沒有更新」
function flHouseCopy(house) {
  const h2 = JSON.parse(JSON.stringify(house));
  for (const k of Object.getOwnPropertyNames(house)) if (!Object.prototype.propertyIsEnumerable.call(house, k)) Object.defineProperty(h2, k, { value: house[k], enumerable: false, configurable: true, writable: true });
  return h2;
}
// 經理人下單的護欄：做完之後「曝險 × 持有人最高倍數」超過上限、而且比原本高，就擋。run(w, house) 做真正的下單
export function casFundLeadGuard(w, house, run) {
  const L = casCopyFix(w).lead, k = L ? flMaxK(L) : 0;
  if (!k) return run(w, house);
  const w2 = JSON.parse(JSON.stringify(w)), h2 = flHouseCopy(house), before = casFundExposure(L, house);
  const r = run(w2, h2);
  if (!r.ok) return r;
  const after = casFundExposure(casCopyFix(w2).lead, h2);
  if (after * k > flC().max + 1e-6 && after > before + 1e-9) return { ok: false, reason: casFill(CAS_FUND.lvLeadCap, { k, max: flC().max }) };
  return run(w, house);
}
// 這位持有人在這檔的部位，寫回經理人那邊
function flSyncLead(L, hUid, h) {
  if (!flBox(L.lv)) L.lv = {};
  const P = h ? h.pos : [];
  if (!P.length) delete L.lv[hUid];
  else L.lv[hUid] = { long: flR6(P.filter(p => p.side === "long").reduce((a, p) => a + p.units, 0)), short: flR6(P.filter(p => p.side === "short").reduce((a, p) => a + p.units, 0)), k: P.reduce((a, p) => Math.max(a, p.lev), 0) };
  if (!Object.keys(L.lv).length) delete L.lv;
}
// 開倉前（下單時和成交時各看一次）：回原因或 null
function flCapWhy(L, house, hUid, h, side, lev, margin, nav) {
  const C = flC(), eq = casCopyEquity(L, house), ex = casFundExposure(L, house), units = margin * lev / nav, real = casCopyNav(L, house);
  if (ex * lev > C.max + 1e-6) return casFill(CAS_FUND.lvExposure, { max: C.max, lev: Math.max(0, Math.floor(ex > 0 ? C.max / ex + 1e-6 : C.max)) });
  const mine = h.pos.filter(p => p.side === side).reduce((a, p) => a + p.units, 0), all = flSum(L, side, hUid) + mine + units;
  if (side === "long" && all * nav > eq * C.longPct / 100 + 1) return casFill(CAS_FUND.lvLongCap, { n: casNum(Math.max(0, Math.floor((eq * C.longPct / 100 - (all - units) * nav) / lev))) });
  const own = Math.max(0, L.units - L.ext);
  if (side === "short" && all * nav > own * real + 1) return casFill(CAS_FUND.lvShortCap, { n: casNum(Math.max(0, Math.floor((own * real - (all - units) * nav) / lev))) });
  return null;
}
const flUsed = M => Object.values(M).reduce((a, h) => a + h.pos.reduce((b, p) => b + p.margin, 0) + h.q.reduce((b, o) => b + o.margin, 0), 0);

// ---------- 持有人的動作 ----------
// args：{ side, lev, margin }。snap：經理人的公開快照
export function casFundLvOpen(w, uid, snap, A, house, L, day, t) {
  const C = flC(), K = NUM.casino.copy, T = CAS_FUND;
  if (!K.on || !C || !C.on) return { ok: false, reason: T.lvOff };
  if (A.self) return { ok: false, reason: T.self };
  const y = cyYoung(w, day); if (y) return y;
  if (casCopyDebt(w, day)) return { ok: false, reason: T.lvDebt };
  if (!snap || !snap.on || !L || !L.on || !(L.units > 0)) return { ok: false, reason: T.noFund };
  if (A.side !== "long" && A.side !== "short") return { ok: false, reason: T.lvBad };
  const level = casLevLevel(w), max = Math.min(C.max, casLevMaxLev("us", level)), lev = Math.floor(+A.lev);
  if (!(lev >= 1 && lev <= max)) return { ok: false, reason: casFill(T.lvLev, { max }) };
  const m = flN(A.margin);
  if (m < C.minMargin) return { ok: false, reason: casFill(T.lvMin, { n: casNum(C.minMargin) }) };
  if (m > w.chips) return { ok: false, reason: casFill(T.poor, { n: casNum(Math.max(0, w.chips)) }) };
  const M = casFundLvFix(w), limit = casLevPosLimit(level);
  if (flUsed(M) + m > limit) return { ok: false, reason: casFill(T.lvLimit, { n: casNum(limit) }) };
  const h = M[uid] || { nick: String(snap.nick || ""), nav: 0, seq: 0, q: [], pos: [] };
  if (h.pos.length + h.q.filter(o => o.k === "open").length >= C.maxPos) return { ok: false, reason: casFill(T.lvMaxPos, { n: C.maxPos }) };
  const nav = casCopyLvPx(L, house), why = flCapWhy(L, house, A.uid, h, A.side, lev, m, nav);
  if (why) return { ok: false, reason: why };
  h.seq += 1; h.nav = nav; w.chips -= m;
  h.q.push({ no: h.seq, k: "open", side: A.side, lev, margin: m, pid: 0, t: flN(t), seen: { tw: false, us: false }, wait: [], auto: false });
  M[uid] = h;
  return { ok: true, no: h.seq, lines: [casFill(T.lvQueued, { name: casFundShort(h.nick), side: flSide(A.side), lev, n: casNum(m) })] };
}
const flClosing = (h, no) => h.q.some(o => o.k === "close" && o.pid === no);
const flPushClose = (h, p, t, auto) => { h.seq += 1; h.q.push({ no: h.seq, k: "close", side: p.side, lev: p.lev, margin: 0, pid: p.no, t: flN(t), seen: { tw: false, us: false }, wait: [], auto: !!auto }); };
export function casFundLvClose(w, uid, no, t) {
  const h = casFundLvFix(w)[uid], p = h && h.pos.find(x => x.no === flN(no));
  if (!p || flClosing(h, p.no)) return { ok: false, reason: CAS_FUND.lvNone };
  flPushClose(h, p, t, false);
  return { ok: true, lines: [casFill(CAS_FUND.lvCloseQueued, { name: casFundShort(h.nick) })] };
}
export function casFundLvCancel(w, uid, no) {
  const h = casFundLvFix(w)[uid], i = h ? h.q.findIndex(o => o.no === flN(no) && !o.auto) : -1;
  if (i < 0) return { ok: false, reason: CAS_FUND.cancelNone };
  const o = h.q[i];
  w.chips += o.margin;
  h.q.splice(i, 1);
  if (!h.pos.length && !h.q.length) delete w.cp.lv[uid];
  return { ok: true, lines: [CAS_FUND.cancelOk] };
}

// ---------- 結算 ----------
const flPnl = (p, nav) => Math.round((p.side === "long" ? nav - p.entry : p.entry - nav) * p.units);
function flSettle(w, house, h, p, nav, why, day, t) {
  const T = CAS_FUND, S = casLevFix(w, day), name = casFundShort(h.nick);
  h.pos = h.pos.filter(x => x !== p);
  h.q = h.q.filter(o => !(o.k === "close" && o.pid === p.no));
  let pnl = flPnl(p, nav), clipped = 0;
  if (pnl > 0) { const room = Math.max(0, casLevProfitCap(casLevLevel(w)) - lqNetOf(S, day).n); clipped = Math.max(0, pnl - room); pnl -= clipped; }
  lqNetOf(S, day).n += pnl;
  w.chips += p.margin;
  let paid = 0;
  if (pnl > 0) paid = casWorldOut(w, house, "stockLevWin", pnl, NUM.casino.world);
  else if (pnl < 0) {
    const loss = -pnl, short = loss - p.margin;
    casWorldIn(w, house, "stockLevLoss", Math.min(loss, p.margin));
    if (short > 0) { // 跳空賠超過保證金：先拿錢包裡的，不夠的記借款
      const fromChips = Math.min(short, Math.max(0, w.chips));
      casWorldIn(w, house, "stockLevLoss", fromChips);
      if (short > fromChips) lqGapLoan(w, house, { notes: [] }, { id: "" }, short - fromChips, day, t);
      flTell(w, casFill(T.lvGap, { name, n: casNum(short) }));
    }
    paid = pnl;
  }
  const left = Math.max(0, p.margin + Math.min(0, pnl) + Math.max(0, paid));
  const feeR = why === "refund" ? 0 : casFundRatesSafe(h.rates, p), fee = Math.min(Math.ceil(p.units * nav * feeR), left);
  if (fee > 0) { w.chips -= fee; house.budget += fee; casCount(house, "levFee", fee); }
  casCount(house, "levClose");
  flTell(w, casFill({ liq: T.lvLiq, close: T.lvClosed, refund: T.lvRefund }[why] || T.lvClosed, { name, side: flSide(p.side), lev: p.lev, nav: (nav * 100).toFixed(2), pnl: (pnl >= 0 ? "+" : "−") + casNum(Math.abs(pnl)), fee: casNum(fee) }));
  if (clipped > 0) flTell(w, casFill(T.lvCap, { over: casNum(clipped) }));
}
const casFundRatesSafe = rates => (rates && rates.outR > 0 ? rates.outR : (+NUM.casino.copy.fund.minFeePct || 0) / 100);

// 照每分鐘的淨值紀錄找第一次碰到強平線：碰到之後用下一個紀錄的價。回成交淨值或 0；沒有下一個價就停在前一格下次再看
function flLiqScan(L, p, day) {
  const hit = nav => p.margin + flPnl(p, nav) <= p.im * flForce();
  let d = p.chk ? p.chk.d : day, from = p.chk ? p.chk.i : -1, found = false;
  for (; d <= day; d = flNext(d, 1), from = -1) {
    for (const [i, px] of casFundNavPath(L, d, from)) {
      if (found) return px / 100;
      if (hit(px / 100)) found = true;
      else p.chk = { d, i };
    }
  }
  return 0;
}
// 過夜費：做多收借來的錢的利息，放空收借券費（照美股留倉）
function flNights(house, p, day) {
  const R = NUM.casino.stockLev.byMk.us;
  while (p.night && p.night < day) {
    const base = p.side === "short" ? p.im * p.lev : p.im * (p.lev - 1), pct = p.side === "short" ? +R.borrowPct : +R.interestPct;
    const fee = Math.min(p.margin, Math.ceil(base * pct / 100 - 1e-9));
    if (fee > 0) { p.margin -= fee; house.budget += fee; casCount(house, "levFee", fee); }
    p.night = flNext(p.night, 1);
  }
}

// ---------- 掃描（持有人、經理人兩個錢包同一個交易）----------
export function casFundLvRun(hw, lw, lUid, hUid, house, day, t) {
  const M = casFundLvFix(hw), h = M[lUid];
  const L0 = lw ? casCopyFix(lw).lead : null;
  if (!h) { if (L0 && L0.lv) flSyncLead(L0, hUid, null); return { pend: false }; }
  if (lw) casCopyTouch(lw, house, day, t);
  const L = lw ? casCopyFix(lw).lead : null;
  if (!L || !(L.units > 0)) { // 基金不見了：退保證金
    for (const o of h.q) hw.chips += o.margin;
    for (const p of h.pos.slice()) flSettle(hw, house, h, p, p.entry, "refund", day, t);
    delete M[lUid];
    if (L) flSyncLead(L, hUid, null);
    return { pend: false };
  }
  const waits = casFundWaitFor(L, house, day);
  const mark = () => { for (const o of h.q) { for (const mk of ["tw", "us"]) if (waits.open[mk]) o.seen[mk] = true; o.wait = waits.need.filter(mk => !o.seen[mk]); } };
  if (!L.on) { // 經理人停了基金：沒成交的開倉退錢、部位排平倉
    for (const o of h.q.filter(x => x.k === "open")) hw.chips += o.margin;
    h.q = h.q.filter(o => o.k === "close");
    for (const p of h.pos) if (!flClosing(h, p.no)) flPushClose(h, p, t, true);
  }
  mark();
  h.rates = casFundRates(L, house);
  for (const p of h.pos) flNights(house, p, day);
  for (const p of h.pos.slice()) { // 強平：先照紀錄補查，再看現在
    let nav = flLiqScan(L, p, day);
    if (!nav) { const now = casCopyLvPx(L, house); if (p.margin + flPnl(p, now) <= p.im * flForce()) nav = now; }
    if (nav) flSettle(hw, house, h, p, nav, "liq", day, t);
  }
  for (const o of h.q.slice()) {
    if (o.wait.length || !(flMin(t) > flMin(o.t))) continue; // 還在等開盤，或還沒到下一分鐘
    const nav = casCopyLvPx(L, house);
    if (!(nav > 0)) continue;
    if (o.k === "close") {
      const p = h.pos.find(x => x.no === o.pid);
      h.q.splice(h.q.indexOf(o), 1);
      if (p) flSettle(hw, house, h, p, nav, "close", day, t);
      continue;
    }
    h.q.splice(h.q.indexOf(o), 1);
    const why = flCapWhy(L, house, hUid, h, o.side, o.lev, o.margin, nav);
    if (why) { hw.chips += o.margin; flTell(hw, casFill(CAS_FUND.lvFail, { name: casFundShort(h.nick), why })); continue; }
    const fee = Math.ceil(o.margin * o.lev * h.rates.inR - 1e-9), im = o.margin - fee, units = flR6(im * o.lev / nav);
    house.budget += fee; casCount(house, "levFee", fee); casCount(house, "levOpen");
    h.pos.push({ no: o.no, side: o.side, lev: o.lev, margin: im, im, units, entry: nav, day, night: day, chk: { d: day, i: fxIdx(t) } });
    flTell(hw, casFill(CAS_FUND.lvDone, { name: casFundShort(h.nick), side: flSide(o.side), lev: o.lev, nav: (nav * 100).toFixed(2), n: casNum(im), fee: casNum(fee) }));
    flSyncLead(L, hUid, h);
  }
  h.nav = casCopyLvPx(L, house);
  delete h.rates;
  flSyncLead(L, hUid, h);
  if (!h.pos.length && !h.q.length) delete M[lUid];
  return { pend: !!M[lUid] };
}

// ---------- 給畫面的 ----------
export function casFundLvView(w) {
  const M = casFundLvFix(w);
  return Object.entries(M).map(([uid, h]) => {
    const nav = h.nav || 0;
    return { uid, nick: h.nick, short: casFundShort(h.nick), nav: Math.round(nav * 1e6) / 1e4,
      pos: h.pos.map(p => ({ no: p.no, side: p.side, lev: p.lev, margin: p.margin, entry: Math.round(p.entry * 1e6) / 1e4, value: Math.max(0, p.margin + (nav > 0 ? flPnl(p, nav) : 0)), pnl: nav > 0 ? flPnl(p, nav) : 0, liqNav: Math.round((p.entry + (p.side === "long" ? -1 : 1) * (p.margin - p.im * flForce()) / p.units) * 1e6) / 1e4, closing: flClosing(h, p.no) })),
      pend: h.q.map(o => ({ no: o.no, k: o.k, side: o.side, lev: o.lev, margin: o.margin, pid: o.pid, t: o.t, wait: o.wait.slice(), auto: o.auto })) };
  });
}
export const casFundLvCfg = () => { const C = flC(); return { on: !!(C && C.on), max: C.max, minMargin: C.minMargin, maxPos: C.maxPos, forcePct: Math.round(flForce() * 100) }; };
