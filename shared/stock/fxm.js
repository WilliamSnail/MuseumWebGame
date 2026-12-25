// 外匯保證金帳戶（決定 0179、docs/規劃/經濟/外匯槓桿用外幣規劃.md 第九節）：移入移出、帳內換匯、下單、掛單、停損停利、畫面。成交、強平、掃描在 fxm_sweep.js，錢包和算術在 fxm_wallet.js。
//  新開的外匯單都走這裡：保證金不鎖在部位上，只記「初始保證金」（名目 ÷ 倍數，開倉那一刻換成台幣）；帳戶剩的錢（擔保品加浮動賺賠）要夠全部部位的初始保證金加這壹筆的價差。
//  舊的外匯單（w.lev.pos 裡 mk "fx"，壹筆壹筆各算）照舊走 fx_trade.js 到結束；帶單、跟單的小錢包也還是照舊（只用籌碼）。
import { NUM } from "../core/config.js";
import { casFill, casNum } from "../casino/core.js";
import { FX_IDS, FX_PAIRS, fxOpenDay, fxPair, fxPrevClose, fxStaleLong, fxStaleText } from "./fx.js";
import { fxqDayOk, fxqLegs, fxqOpenAdd } from "./fx_queue.js";
import { casLevFix, casLevGapWhy, casLevLevel, casLevMaxLev } from "./lev.js";
import { casFxaBlocked, fxaCap } from "./fxa.js";
import { casFxaFix, fxaDef, fxaMajor, fxaMinor } from "./fxa_wallet.js";
import { CAS_FXM } from "./fxm_text.js";
import { FXM_CURS, casFxmFix, casFxmOn, fxmEquity, fxmHc, fxmIm, fxmN, fxmPnl, fxmRates, fxmReserved, fxmScale, fxmValue } from "./fxm_wallet.js";
import { casFxmSweep, fxmFmt, fxmSerOf } from "./fxm_sweep.js";

const fmC = () => NUM.casino.fx;
const fmNum = v => Number(String(v == null ? "" : v).replace(/[,，\s]/g, ""));
// 這一對現在的價：{ px, idx, open, stale }
export function fxmNow(house, day, id) {
  const D = house && house._fx, a = fxmSerOf(D, day, id), px = a && a.length ? a[a.length - 1] : 0;
  return { px, idx: a && a.length ? a.length - 1 : 0, open: !!(D && fxOpenDay(day) && px > 0), stale: fxStaleLong(D, id) }; // 超過 staleMin 分鐘沒新報價才算（12-07）
}
const fmPxNow = (house, id) => { const D = house && house._fx; return D && D.px && D.px[id] > 0 ? D.px[id] : 0; };
// 帳戶現在的樣子（中間價）：{ r, E: { col, unreal, eq }, im, free }
function fmState(F, house) {
  const r = fxmRates(house), E = fxmEquity(F, r, id => fmPxNow(house, id)), im = fxmIm(F);
  return { r, E, im, free: E.eq - im };
}
const fmDebt = (w, day) => casFxaBlocked(w, day);
// 下單前的共同檢查：回原因或 null。要回 nw（這一對現在的價）
function fmCheck(w, house, A, day) {
  const C = fmC(), T = CAS_FXM;
  if (!casFxmOn()) return { why: T.off };
  if (!FX_IDS.includes(A.id) || (A.side !== "long" && A.side !== "short")) return { why: T.bad };
  const nw = fxmNow(house, day, A.id);
  if (!fxqDayOk(day) || !nw.open) return { why: T.halt };
  if (nw.stale) return { why: fxStaleText(day, T.stale, "下單") };
  const lev = Math.floor(+A.lev), max = casLevMaxLev("fx", casLevLevel(w));
  if (!(lev >= 1) || lev > max) return { why: casFill(T.levBad, { max }) };
  if (A.hold && casLevGapWhy(w)) return { why: casLevGapWhy(w) };
  if (A.hold && lev > Math.floor(+C.holdLev || 0)) return { why: casFill(T.holdLev, { max: Math.floor(+C.holdLev || 0) }) };
  if (fmDebt(w, day)) return { why: T.owe };
  const m = fxmN(A.margin);
  if (m < C.minMargin) return { why: casFill(T.minMargin, { n: casNum(C.minMargin) }) };
  const F = casFxmFix(w), st = fmState(F, house), need = m + Math.ceil(m * lev * (+(C.spread || {})[A.id] || 0) / 100);
  if (st.r.stale && (st.r.stale.USD || st.r.stale.JPY || st.r.stale.EUR) && (F.bal.USD > 0 || F.bal.JPY > 0 || F.bal.EUR > 0)) return { why: fxStaleText(day, T.stale) };
  if (st.free < need) return { why: casFill(T.poor, { free: casNum(Math.max(0, st.free)), need: casNum(need) }) };
  const S = casLevFix(w, day), limit = Math.floor(C.posLimit * (100 + NUM.casino.stockLev.stepPct * casLevLevel(w)) / 100), used = st.im + S.pos.filter(p => p.mk === "fx").reduce((a, p) => a + p.margin, 0);
  if (used + m > limit) return { why: casFill(T.posLimit, { limit: casNum(limit), used: casNum(used) }) };
  return { nw, need };
}

// ---------- 移入、移出 ----------
// args：{ dir "in"｜"out", cur, amt（主要單位；台幣整數；"max" 全部） }
export function casFxmXfer(w, house, args, day, t) {
  const A = args || {}, T = CAS_FXM, F = casFxmFix(w), cur = String(A.cur || "");
  if (!casFxmOn()) return { ok: false, reason: T.off };
  if (!FXM_CURS.includes(cur) || (A.dir !== "in" && A.dir !== "out")) return { ok: false, reason: cur ? T.bad : T.curBad };
  const FA = casFxaFix(w), name = cur === "TWD" ? "籌碼" : fxaDef(cur).name;
  const fmt = n => fxmFmt(cur, n, false, true);
  let n;
  if (A.dir === "in") {
    if (cur === "TWD" && fmDebt(w, day)) return { ok: false, reason: T.owe };
    const have = cur === "TWD" ? Math.max(0, Math.floor(w.chips)) : FA.bal[cur];
    n = A.amt === "max" ? have : cur === "TWD" ? Math.floor(fmNum(A.amt)) : fxaMinor(cur, fmNum(A.amt));
    if (!(n > 0)) return { ok: false, reason: T.amtBad };
    if (n > have) return { ok: false, reason: casFill(T.xferPoor, { cur: name, n: fmt(have) }) };
    if (cur === "TWD") w.chips -= n; else FA.bal[cur] -= n;
    F.bal[cur] += n;
    casFxaFix(w);
    return { ok: true, lines: [casFill(T.xferIn, { cur: name, n: fmt(n) })] };
  }
  const st = fmState(F, house), have = Math.max(0, F.bal[cur] - fxmReserved(F)[cur]), unit = cur === "TWD" ? 1 : (st.r[cur] || 0) * fxmHc() / fxmScale(cur);
  if (cur !== "TWD" && (!(unit > 0) || st.r.stale[cur])) return { ok: false, reason: fxStaleText(day, T.stale) };
  const byFree = unit > 0 ? Math.floor(Math.max(0, st.free) / unit + 1e-6) : 0, most = Math.min(have, byFree);
  n = A.amt === "max" ? most : cur === "TWD" ? Math.floor(fmNum(A.amt)) : fxaMinor(cur, fmNum(A.amt));
  if (!(n > 0)) return { ok: false, reason: A.amt === "max" && have > 0 ? casFill(T.xferFree, { n: casNum(Math.max(0, st.free)) }) : T.amtBad };
  if (n > have) return { ok: false, reason: casFill(T.xferPoor, { cur: name, n: fmt(have) }) };
  if (n > byFree) return { ok: false, reason: casFill(T.xferFree, { n: casNum(Math.max(0, st.free)) }) };
  F.bal[cur] -= n;
  if (cur === "TWD") w.chips += n; else FA.bal[cur] += n;
  casFxaFix(w);
  return { ok: true, lines: [casFill(T.xferOut, { cur: name, n: fmt(n) })] };
}

// ---------- 帳內換匯 ----------
// args：{ from, to, amt（付出的主要單位；"max" 全部可用的） }。排隊，下一個真的新價成交，收價差。換成外幣要算進外幣持有上限（外資帳戶和這裡合起來）
export function casFxmSwap(w, house, args, day, t) {
  const A = args || {}, T = CAS_FXM, F = casFxmFix(w), from = String(A.from || ""), to = String(A.to || ""), D = house && house._fx;
  if (!casFxmOn()) return { ok: false, reason: T.off };
  if (!FXM_CURS.includes(from) || !FXM_CURS.includes(to)) return { ok: false, reason: T.curBad };
  if (from === to) return { ok: false, reason: T.swapSame };
  const legs = fxqLegs(from, to), Td = D && D.days && D.days[day];
  if (!fxqDayOk(day) || !fxOpenDay(day) || !Td) return { ok: false, reason: T.halt };
  if (legs.some(id => !fxmSerOf(D, day, id) || !fxmSerOf(D, day, id).length || fxStaleLong(D, id))) return { ok: false, reason: fxStaleText(day, T.stale, "換匯") };
  const have = Math.max(0, F.bal[from] - fxmReserved(F)[from]), r = fxmRates(house);
  let n = A.amt === "max" ? have : from === "TWD" ? Math.floor(fmNum(A.amt)) : fxaMinor(from, fmNum(A.amt));
  if (!(n > 0)) return { ok: false, reason: T.amtBad };
  if (n > have) return { ok: false, reason: casFill(T.xferPoor, { cur: from === "TWD" ? "籌碼" : fxaDef(from).name, n: fxmFmt(from, have, false, true) }) };
  if (from === "TWD") { // 台幣換外幣：算進外幣上限（排隊的也算）
    const cap = fxaCap(w, house), queued = F.q.filter(x => x.k === "swap" && x.from === "TWD").reduce((a, x) => a + fxmN(x.amt), 0), left = Math.max(0, cap.left - queued);
    if (n > left) { if (A.amt === "max" && left > 0) n = left; else return { ok: false, reason: casFill(T.swapCap, { limit: casNum(cap.limit), left: casNum(left) }) }; }
  }
  const val = fxmValue(from, n, r);
  if (val < NUM.casino.fxa.minTwd && A.amt !== "max") return { ok: false, reason: casFill("最少要換 {n} 籌碼的量。", { n: casNum(NUM.casino.fxa.minTwd) }) };
  F.seq += 1;
  const q = { k: "swap", no: F.seq, from, to, amt: n, day, idx: Math.max(...legs.map(id => fxmSerOf(D, day, id).length - 1)) };
  F.q.push(q);
  return { ok: true, no: q.no, lines: [casFill(T.swapQueued, { paid: fxmFmt(from, n, false, true), from: from === "TWD" ? "籌碼" : from, to: to === "TWD" ? "籌碼" : to })] };
}

// ---------- 下單 ----------
// args：{ id, side, lev, margin（用多少台幣值當保證金）, stopPct, takePct, hold }
export function casFxmOpen(w, house, args, day, t) {
  const A = Object.assign({}, args || {}), F = casFxmFix(w), c = fmCheck(w, house, A, day);
  if (c.why) return { ok: false, reason: c.why };
  F.seq += 1;
  const q = { k: "open", no: F.seq, id: A.id, side: A.side, lev: Math.floor(+A.lev), margin: fxmN(A.margin), stopPct: A.stopPct != null ? +A.stopPct : null, takePct: A.takePct != null ? +A.takePct : null, hold: !!A.hold, day, idx: c.nw.idx, res: c.need };
  F.q.push(q);
  return { ok: true, no: q.no, lines: [casFill(CAS_FXM.queued, { name: fxPair(A.id).name })] };
}
export function casFxmClose(w, house, no, day, t) {
  const F = casFxmFix(w), n = fxmN(no), p = F.pos.find(x => x.no === n), qo = F.q.find(x => x.k === "open" && x.no === n);
  if (!p && !qo) return { ok: false, reason: CAS_FXM.none };
  if (F.q.some(x => x.k === "close" && x.no === n)) return { ok: true, lines: [CAS_FXM.closing] };
  const id = p ? p.id : qo.id, nw = fxmNow(house, day, id);
  if (!nw.open) return { ok: false, reason: CAS_FXM.halt };
  F.q.push({ k: "close", no: n, id, day, idx: nw.idx });
  return { ok: true, lines: [casFill(CAS_FXM.closeQueued, { name: fxPair(id).name })] };
}
export function casFxmOrder(w, house, args, day, t) {
  const A = Object.assign({}, args || {}), F = casFxmFix(w), C = fmC(), T = CAS_FXM, c = fmCheck(w, house, A, day);
  if (c.why) return { ok: false, reason: c.why };
  const px = Math.round(+A.px), days = Math.floor(+A.days);
  if (!(px > 0)) return { ok: false, reason: T.pxBad };
  if (!(days >= 1 && days <= C.orderDays)) return { ok: false, reason: casFill(T.daysBad, { n: C.orderDays }) };
  if (A.side === "long" ? px >= c.nw.px : px <= c.nw.px) return { ok: false, reason: A.side === "long" ? T.limitLong : T.limitShort };
  F.seq += 1;
  const o = { no: F.seq, id: A.id, side: A.side, lev: Math.floor(+A.lev), margin: fxmN(A.margin), px, day, idx: c.nw.idx, exp: fxqOpenAdd(day, days), stopPct: A.stopPct != null ? +A.stopPct : null, takePct: A.takePct != null ? +A.takePct : null, hold: !!A.hold };
  F.o.push(o);
  return { ok: true, no: o.no, lines: [casFill(T.orderOk, { name: fxPair(A.id).name, exp: o.exp.slice(5).split("-").join("/") })] };
}
export function casFxmCancel(w, house, no, day, t) {
  const F = casFxmFix(w), o = F.o.find(x => x.no === fxmN(no));
  if (!o) return { ok: false, reason: CAS_FXM.none };
  if (o.cx == null) { o.cx = fxmNow(house, day, o.id).idx; o.cxDay = day; }
  return { ok: true, lines: [CAS_FXM.orderCancel] };
}
// 改停損、停利：args { no, stop, take }（價；沒給的不動；給 null、0、空字串 ＝ 清掉）。先掃描，還在的話用現價當參考價；休市中不能改。不再檢查「停損要比強平價近」：強平線是整個帳戶的
export function casFxmSet(w, house, args, day, t) {
  const A = args || {}, T = CAS_FXM, F = casFxmFix(w);
  casFxmSweep(w, house, day, t);
  const p = F.pos.find(x => x.no === fxmN(A.no));
  if (!p) return { ok: false, reason: T.none };
  const nw = fxmNow(house, day, p.id);
  if (!nw.open) return { ok: false, reason: T.halt };
  const pick = v => (v == null || v === "" || v === 0 || v === "0" ? null : Number.isFinite(fmNum(v)) && fmNum(v) > 0 ? Math.round(fmNum(v) * 100) / 100 : undefined);
  const stop = A.stop === undefined ? p.stop : pick(A.stop), take = A.take === undefined ? p.take : pick(A.take), L = p.side === "long";
  if (stop === undefined || take === undefined) return { ok: false, reason: T.setBad };
  const ref = (nw.px / (fxPair(p.id).scale)).toFixed(String(fxPair(p.id).scale).length - 1);
  if ((stop != null && !(L ? stop < nw.px : stop > nw.px)) || (take != null && !(L ? take > nw.px : take < nw.px))) return { ok: false, reason: casFill(L ? T.stopLong : T.stopShort, { px: ref }) };
  p.stop = stop; p.take = take;
  const show = v => (v ? (v / fxPair(p.id).scale).toFixed(String(fxPair(p.id).scale).length - 1) : T.unset);
  return { ok: true, lines: [stop || take ? casFill(T.setOk, { name: fxPair(p.id).name, stop: show(stop), take: show(take) }) : casFill(T.setClear, { name: fxPair(p.id).name })] };
}
export function casFxmTakeNotes(w) { if (!w || !w.fxm) return []; const F = casFxmFix(w), n = F.notes; F.notes = []; return n; }

// ---------- 畫面（bankHall.fxm；欄位說明在 docs/規劃/經濟/建議/外匯保證金帳戶_畫面欄位.md，抄進 docs/規劃/經濟/外匯槓桿用外幣規劃.md 9.8） ----------
export function casFxmView(w, house, day, t) {
  if (!casFxmOn()) return null;
  const C = fmC(), F = casFxmFix(w), st = fmState(F, house), D = house && house._fx, hc = fxmHc(), level = casLevLevel(w), S = casLevFix(w);
  const force = (+C.forcePct || 30) / 100, recover = (+(NUM.casino.fxm || {}).recoverPct || 50) / 100, cap = fxaCap(w, house);
  const major = (cur, v) => (cur === "TWD" ? v : fxaMajor(cur, v));
  const pairs = FX_PAIRS.map(p => {
    const nw = fxmNow(house, day, p.id), prev = D ? fxPrevClose(D, day, p.id) : null;
    return { id: p.id, name: p.name, base: p.base, quote: p.quote, scale: p.scale, px: nw.px, real: nw.px > 0 ? nw.px / p.scale : null, chg: prev > 0 && nw.px > 0 ? (nw.px - prev) / prev : null, open: nw.open, stale: nw.stale, cv: nw.px > 0 ? (st.r[p.quote] || 0) / p.scale : 0, maxLev: casLevMaxLev("fx", level), spread: +((C.spread || {})[p.id] || 0) };
  });
  const closing = no => F.q.some(x => x.k === "close" && x.no === no);
  const positions = F.pos.map(p => {
    const P = fxPair(p.id), px = fmPxNow(house, p.id) || p.entry, Q = P.quote, pnl = fxmPnl(p, px), rate = st.r[Q] || 0;
    // 帳戶強平的匯率：其他不變，這壹對走到帳戶剩的錢＝強平線
    const per = (p.side === "long" ? 1 : -1) * p.qty / P.scale * rate, forceAt = fxmIm({ q: [], pos: F.pos }) * force;
    let liq = per !== 0 && rate > 0 ? Math.round(px + (forceAt - st.E.eq) / per) : null;
    if (liq != null && !(liq > 0)) liq = null;
    return { no: p.no, id: p.id, name: P.name, side: p.side, lev: p.lev, units: p.qty, entry: p.entry, px, quote: Q, pnl: major(Q, pnl), pnlTwd: Math.round(pnl / fxmScale(Q) * rate), im: p.im, liq, stop: p.stop || null, take: p.take || null, hold: !!p.hold, nights: p.nights, nightFee: major(Q, p.nf), pending: false, pend: closing(p.no) ? "close" : null, closing: closing(p.no) };
  }).concat(F.q.filter(x => x.k === "open").map(x => ({ no: x.no, id: x.id, name: fxPair(x.id).name, side: x.side, lev: x.lev, im: x.margin, hold: !!x.hold, pending: true, pend: "open", closing: closing(x.no) })));
  const ratio = st.im > 0 ? st.E.eq / st.im : null;
  return {
    on: true, cur: FXM_CURS.slice(),
    bal: Object.fromEntries(FXM_CURS.map(c => [c, major(c, F.bal[c])])), reserved: Object.fromEntries(FXM_CURS.map(c => [c, major(c, fxmReserved(F)[c])])),
    rate: { USD: st.r.USD, JPY: st.r.JPY, EUR: st.r.EUR }, stale: Object.assign({}, st.r.stale), haircut: hc,
    collateral: st.E.col, unreal: st.E.unreal, equity: st.E.eq, im: st.im, free: st.free, forceAt: Math.floor(st.im * force), recoverAt: Math.floor(st.im * recover), ratio, danger: ratio != null && ratio < 1 ? "warn" : "ok",
    limit: { posLimit: Math.floor(C.posLimit * (100 + NUM.casino.stockLev.stepPct * level) / 100), posUsed: st.im + S.pos.filter(p => p.mk === "fx").reduce((a, p) => a + p.margin, 0), capLeft: cap.left },
    minMargin: C.minMargin, maxLev: casLevMaxLev("fx", level), holdLev: Math.floor(+C.holdLev || 0), orderDays: C.orderDays, nightPct: +C.nightPct || 0, open: fxOpenDay(day),
    spread: Object.assign({}, C.spread), swapSpread: Object.assign({}, NUM.casino.fxa.spread), minSwapTwd: NUM.casino.fxa.minTwd,
    pairs, positions,
    orders: F.o.map(o => ({ hold: !!o.hold, no: o.no, id: o.id, name: fxPair(o.id).name, side: o.side, lev: o.lev, margin: o.margin, px: o.px, exp: o.exp, cancelling: o.cx != null })),
    swaps: F.q.filter(x => x.k === "swap").map(x => ({ no: x.no, from: x.from, to: x.to, amt: major(x.from, x.amt) })),
    legacy: S.pos.filter(p => p.mk === "fx").length, notes: F.notes.slice(),
  };
}
