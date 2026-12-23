// 外匯保證金帳戶的成交、結算、掃描（決定 0179、docs/規劃/經濟/外匯槓桿用外幣規劃.md 第九節）。下單、畫面在 fxm.js，錢包在 fxm_wallet.js。
//  下一個價成交：排隊的開倉、平倉、換匯，都用「下單那一分鐘之後第一個真的新價」。每次碰到錢包照每分鐘的價補算（玩家不在線上也一樣的結果）。
//  掃描：從上次看到的那一分鐘（F.at）一分鐘一分鐘往前走，每分鐘用「那一分鐘」的匯率和價算帳戶剩的錢：先看每一筆的停損停利，
//   再看強平：帳戶剩的錢 ≤ 初始保證金總和的 forcePct%，賠最多的壹筆先平，平到回到 recoverPct% 以上、或全平完。成交價是碰到之後的下一個真的新價（跳空穿過就是跳空後的價）。
//   還沒有下一個價就先等（F.at 停在前壹分鐘，下次再來）。當沖的過了 05:00 用那天最後壹個價平，留倉的每過壹天收壹晚過夜費。
import { NUM } from "../core/config.js";
import { casCount } from "../casino/book.js";
import { casFill, casNum } from "../casino/core.js";
import { FX_IDS, fxPair } from "./fx.js";
import { fxqAdd, fxqLegs, fxqNext, fxqNextAll, fxqTwd } from "./fx_queue.js";
import { casLevFix, casLevLevel, casLevNote, casLevProfitCap, casLevSizeOf, lqCrGain, lqGapLoan, lqNetOf } from "./lev.js";
import { casTradeLog } from "./trade_log.js";
import { fxaMajor } from "./fxa_wallet.js";
import { CAS_FXM } from "./fxm_text.js";
import { casFxmFix, casFxmOn, fxmConv, fxmEquity, fxmLose, fxmN, fxmNote, fxmPay, fxmPnl, fxmPnlTwd, fxmQuoteOf, fxmRates, fxmScale, fxmValue, fxmWin } from "./fxm_wallet.js";

const swCfg = () => NUM.casino.fx;
const swBox = x => !!x && typeof x === "object" && !Array.isArray(x);
export const fxmSerOf = (D, d, id) => { const T = D && D.days && D.days[d], a = T && T.ser && T.ser[id]; return Array.isArray(a) ? a : null; };
export const fxmPxAt = (D, d, id, k) => { const a = fxmSerOf(D, d, id); if (!a || !a.length) return 0; const v = a[Math.min(Math.max(0, k), a.length - 1)]; return v > 0 ? v : 0; };
// 某一分鐘的匯率（一單位值多少台幣）和每一對的價；那一分鐘沒有的就用 prev（現在的）
export function fxmAtMinute(D, d, k, house) {
  const prev = fxmRates(house), g = id => fxmPxAt(D, d, id, k);
  const u = g("fx_usdtwd"), j = g("fx_jpytwd"), e = g("fx_eurusd");
  const usd = u > 0 ? u / 1000 : prev.USD || 0, jpy = j > 0 ? j / 100000 : prev.JPY || 0, eur = e > 0 && usd ? e / 10000 * usd : prev.EUR || 0;
  return { r: { TWD: 1, USD: usd, JPY: jpy, EUR: eur }, px: g };
}
export const fxmPxText = (id, px) => { const P = fxPair(id), d = String(P.scale).length - 1; return (px / P.scale).toFixed(d); };
export function fxmFmt(cur, minor, sign, bare) {
  const dp = cur === "TWD" ? 0 : String(fxmScale(cur)).length - 1, a = Math.abs(minor), s = sign ? (minor < 0 ? "-" : "+") : minor < 0 ? "-" : "";
  const sym = cur === "USD" ? "$" : cur === "JPY" ? "¥" : cur === "EUR" ? "€" : "";
  return s + sym + (cur === "TWD" ? casNum(a) : fxaMajor(cur, a).toLocaleString("en-US", { minimumFractionDigits: dp, maximumFractionDigits: dp })) + (cur === "TWD" && !bare ? " 籌碼" : "");
}
const started = (p, d, k) => d > p.day || (d === p.day && k >= p.at);

// ---------- 成交 ----------
// 開倉：在 nx（{ day, idx, px }）那一分鐘成交。回傳 { ok } 或 { ok:false, reason }。呼叫前單子已經從 F.q、F.o 拿掉
export function fxmPlace(w, house, A, nx, day, t) {
  const C = swCfg(), T = CAS_FXM, F = casFxmFix(w), D = house && house._fx, P = fxPair(A.id), Q = P.quote;
  const at = fxmAtMinute(D, nx.day, nx.idx, house), r = at.r;
  if (!(r.USD > 0) || !(r[Q] > 0)) return { ok: false, reason: T.stale };
  const sz = casLevSizeOf(A.margin, A.lev, nx.px, r[Q] / P.scale);
  if (!(sz.qty > 0)) return { ok: false, reason: T.minMargin.split("{n}").join(casNum(C.minMargin)) };
  const sp = Math.ceil(sz.notional * (+(C.spread || {})[A.id] || 0) / 100), imOthers = F.pos.reduce((a, p) => a + p.im, 0) + F.q.filter(x => x.k === "open").reduce((a, x) => a + fxmN(x.res), 0);
  const E = fxmEquity(F, r, id => at.px(id) || D.px[id]), free = E.eq - imOthers;
  if (free < sz.margin + sp) return { ok: false, reason: casFill(T.poor, { free: casNum(Math.max(0, free)), need: casNum(sz.margin + sp) }) };
  const S = casLevFix(w, day), level = casLevLevel(w), limit = Math.floor(C.posLimit * (100 + NUM.casino.stockLev.stepPct * level) / 100), legacy = S.pos.filter(p => p.mk === "fx").reduce((a, p) => a + p.margin, 0);
  if (imOthers + legacy + sz.margin > limit) return { ok: false, reason: casFill(T.posLimit, { limit: casNum(limit), used: casNum(imOthers + legacy) }) };
  const pct = (v, up) => { v = +v; return Number.isFinite(v) && v > 0 ? Math.round(nx.px * (up ? 1 + v / 100 : 1 - v / 100) * 100) / 100 : null; };
  const stop = A.stopPct != null ? pct(A.stopPct, A.side === "short") : A.stop > 0 ? +A.stop : null, take = A.takePct != null ? pct(A.takePct, A.side !== "short") : A.take > 0 ? +A.take : null;
  const pos = { no: A.no, id: A.id, side: A.side, lev: Math.floor(+A.lev), qty: sz.qty, entry: nx.px, notional: sz.notional, im: sz.margin, day: nx.day, at: nx.idx, stop, take, nights: 0, nf: 0 };
  if (A.hold) pos.hold = true;
  F.pos.push(pos);
  fxmPay(w, house, Q, Math.ceil(sp / r[Q] * fxmScale(Q)), r);
  if (!F.at) F.at = { d: nx.day, i: nx.idx - 1 };
  if (sz.margin >= NUM.casino.stockLev.credit.openMin) lqCrGain(S, day, NUM.casino.stockLev.credit.openGain);
  casCount(house, "levOpen");
  casTradeLog(w, { d: nx.day, t: +t || 0, id: A.id, m: "o", a: "lo", n: sz.qty, p: nx.px, f: sp, y: A.side === "long" ? "l" : "s", v: pos.lev, mk: "fx" });
  fxmNote(F, casFill(T.openOk, { name: P.name, side: A.side === "long" ? T.long : T.short, lev: pos.lev, px: fxmPxText(A.id, nx.px), im: casNum(sz.margin), fee: casNum(sp) }));
  return { ok: true, pos };
}
// 結算壹筆：賺賠進報價幣的餘額（賠的幣不夠自動換，全部不夠記借款），再收平倉價差。why：close、liq、stop、take、flat
export function fxmSettle(w, house, p, nx, why, day, t) {
  const F = casFxmFix(w), D = house && house._fx, P = fxPair(p.id), Q = P.quote, T = CAS_FXM, r = fxmAtMinute(D, nx.day, nx.idx, house).r;
  F.pos = F.pos.filter(x => x !== p);
  const S = casLevFix(w, day), raw = fxmPnl(p, nx.px), rate = r[Q] || 0;
  let eff = raw, clipped = 0, keep = null; // keep：除權息晚到時重算淨賺上限要的（casLevNote）
  if (raw > 0) { // 壹天淨賺上限（照台幣算，跟信用有關）：多的不給
    const twd = fxmValue(Q, raw, r), cap = casLevProfitCap(casLevLevel(w)), before = lqNetOf(S, nx.day).n, room = Math.max(0, cap - before);
    keep = { raw: Math.round(raw / fxmScale(Q) * rate), cap, before };
    if (twd > room) { eff = twd > 0 ? Math.floor(raw * room / twd) : 0; clipped = twd - room; }
  }
  const added = Math.round(eff / fxmScale(Q) * rate);
  lqNetOf(S, nx.day).n += added;
  if (keep) casLevNote(S, nx.day, { id: p.id, side: p.side, raw: keep.raw, paid: added, before: keep.before, cap: keep.cap, src: null });
  if (eff > 0) fxmWin(w, house, Q, eff);
  else if (eff < 0) {
    const lost = fxmLose(w, house, Q, -eff, r);
    if (lost < -eff) { const n = Math.ceil((-eff - lost) / fxmScale(Q) * rate); if (n > 0) { lqGapLoan(w, house, S, p, n, nx.day, t); fxmNote(F, casFill(T.loanNote, { name: P.name, n: casNum(n) })); } }
  }
  const closeTwd = Math.ceil(nx.px * p.qty * rate / P.scale), feeTwd = Math.ceil(closeTwd * (+(swCfg().spread || {})[p.id] || 0) / 100);
  fxmPay(w, house, Q, Math.ceil(feeTwd / (rate || 1) * fxmScale(Q)), r);
  casCount(house, "levClose");
  casTradeLog(w, { d: p.day, t: +t || 0, id: p.id, m: "o", a: "lc", n: p.qty, p: nx.px, f: feeTwd, x: 0, g: Math.round(eff / fxmScale(Q) * rate) - feeTwd, y: p.side === "long" ? "l" : "s", v: p.lev, w: why, mk: "fx" });
  const say = { liq: T.liqNote, stop: T.stopNote, take: T.takeNote, flat: T.flatNote, close: T.closeNote }[why] || T.closeNote;
  fxmNote(F, casFill(say, { name: P.name, side: p.side === "long" ? T.long : T.short, px: fxmPxText(p.id, nx.px), pnl: fxmFmt(Q, eff, true) }));
  if (clipped > 0) fxmNote(F, casFill(T.capNote, { over: casNum(clipped) }));
  return { pos: p, why, pnl: eff, px: nx.px };
}
// 留倉壹晚的過夜費：名目 × nightPct，付報價幣（不夠自動換）
function fxmNight(w, house, F, p, r) {
  const Q = fxmQuoteOf(p.id), rate = r[Q] || 0, feeTwd = Math.ceil(p.notional * (+swCfg().nightPct || 0) / 100);
  if (!(feeTwd > 0) || !(rate > 0)) return;
  const paid = fxmPay(w, house, Q, Math.ceil(feeTwd / rate * fxmScale(Q)), r);
  p.nights += 1; p.nf += paid;
}

// ---------- 排隊的單、掛單 ----------
function fxmFillQueue(w, house, F, D, day, t, out) {
  const T = CAS_FXM;
  for (const q of F.q.slice()) {
    if (q.k === "swap") {
      const legs = fxqLegs(q.from, q.to), nx = fxqNextAll(D, legs, q.day, q.idx, day, q.from === "TWD" || q.to === "TWD");
      if (!nx) continue;
      F.q.splice(F.q.indexOf(q), 1);
      const r = fxqTwd(nx.px, q.from !== "TWD" && q.to !== "TWD"), amt = Math.min(fxmN(q.amt), F.bal[q.from]);
      if (!(amt > 0)) { fxmNote(F, T.swapDrop); continue; }
      const got = fxmConv(w, house, q.from, q.to, amt, r);
      fxmNote(F, casFill(T.swapDone, { paid: fxmFmt(q.from, amt, false, true), from: q.from === "TWD" ? "籌碼" : q.from, got: fxmFmt(q.to, got, false, true), to: q.to === "TWD" ? "籌碼" : q.to }));
      out.push({ k: "swap", no: q.no, ok: got > 0 });
      continue;
    }
    const nx = fxqNext(D, q.id || (F.pos.find(p => p.no === q.no) || {}).id, q.day, q.idx, day);
    if (q.k === "open") {
      if (!nx) continue;
      F.q.splice(F.q.indexOf(q), 1);
      const r = fxmPlace(w, house, q, nx, day, t);
      if (r.ok) out.push({ k: "open", no: q.no, ok: true }); else fxmNote(F, casFill(T.openFail, { name: fxPair(q.id).name, why: r.reason }));
      continue;
    }
    const pos = F.pos.find(p => p.no === q.no);
    if (!pos) { if (!F.q.some(x => x.k === "open" && x.no === q.no)) F.q.splice(F.q.indexOf(q), 1); continue; } // 還在排隊開倉的等它先成交
    if (!nx) continue;
    F.q.splice(F.q.indexOf(q), 1);
    out.push(Object.assign({ k: "close", no: q.no, ok: true }, fxmSettle(w, house, pos, nx, "close", day, t)));
  }
}
function fxmFillOrders(w, house, F, D, day, t, out) {
  const T = CAS_FXM;
  for (const o of F.o.slice()) {
    let hit = null;
    const last = o.cx != null ? { d: o.cxDay, i: o.cx + 1 } : null;
    for (let d = o.day; d <= day && d <= o.exp && !hit; d = fxqAdd(d, 1)) {
      if (last && d > last.d) break;
      const a = fxmSerOf(D, d, o.id) || [], from = d === o.day ? o.idx + 1 : 0, gap = new Set(((D.days[d] && D.days[d].gap && D.days[d].gap[o.id]) || []));
      for (let k = from; k < a.length && !hit; k++) {
        if (last && d === last.d && k > last.i) break;
        if (!gap.has(k) && a[k] > 0 && (o.side === "long" ? a[k] <= o.px : a[k] >= o.px)) hit = { d, idx: k };
      }
    }
    if (hit) {
      const nx = fxqNext(D, o.id, hit.d, hit.idx, day);
      if (!nx) continue;
      F.o.splice(F.o.indexOf(o), 1);
      const r = fxmPlace(w, house, o, nx, day, t);
      if (r.ok) fxmNote(F, casFill(T.orderFill, { name: fxPair(o.id).name })); else fxmNote(F, casFill(T.openFail, { name: fxPair(o.id).name, why: r.reason }));
      out.push({ k: "order", no: o.no, ok: r.ok });
    } else if (last && (day > last.d || fxqNext(D, o.id, last.d, last.i - 1, day))) F.o.splice(F.o.indexOf(o), 1);
    else if (day > o.exp) { F.o.splice(F.o.indexOf(o), 1); fxmNote(F, casFill(T.orderExp, { name: fxPair(o.id).name })); }
  }
}

// ---------- 掃描 ----------
const trig = (p, px) => {
  const L = p.side === "long";
  if (p.stop > 0 && (L ? px <= p.stop : px >= p.stop)) return "stop";
  if (p.take > 0 && (L ? px >= p.take : px <= p.take)) return "take";
  return null;
};
const maxLen = (D, d) => Math.max(0, ...FX_IDS.map(id => (fxmSerOf(D, d, id) || []).length));
function fxmScan(w, house, F, D, day, t, out) {
  if (!F.pos.length) { F.at = null; return; }
  const force = +swCfg().forcePct || 30, recover = +(NUM.casino.fxm || {}).recoverPct || 50;
  if (!F.at) { const f = F.pos.reduce((m, p) => (!m || p.day < m.day || (p.day === m.day && p.at < m.at) ? p : m), null); F.at = { d: f.day, i: f.at - 1 }; }
  for (let d = F.at.d; d <= day; d = fxqAdd(d, 1)) {
    const len = maxLen(D, d);
    for (let k = d === F.at.d ? F.at.i + 1 : 0; k < len; k++) {
      let live = F.pos.filter(p => started(p, d, k));
      if (!live.length) { F.at = { d, i: k }; continue; }
      const at = fxmAtMinute(D, d, k, house), defer = () => { F.at = { d, i: k - 1 }; };
      for (const p of live.slice()) { // 停損、停利
        const why = trig(p, at.px(p.id));
        if (!why) continue;
        const nx = fxqNext(D, p.id, d, k, day);
        if (!nx) return defer();
        out.push(fxmSettle(w, house, p, nx, why, day, t));
      }
      let liqing = false;
      for (let guard = 0; guard < 60; guard++) { // 強平
        live = F.pos.filter(p => started(p, d, k));
        if (!live.length) break;
        const im = live.reduce((a, p) => a + p.im, 0), eq = fxmEquity({ bal: F.bal, pos: live }, at.r, at.px).eq;
        if (liqing ? eq * 100 > im * recover : eq * 100 > im * force) break;
        const loser = live.reduce((m, p) => (!m || fxmPnlTwd(p, at.px(p.id), at.r) < fxmPnlTwd(m, at.px(m.id), at.r) ? p : m), null);
        const nx = fxqNext(D, loser.id, d, k, day);
        if (!nx) return defer();
        liqing = true;
        out.push(fxmSettle(w, house, loser, nx, "liq", day, t));
      }
      F.at = { d, i: k };
    }
    if (d < day) { // 換日：當沖的用那天最後壹個價平，留倉的收壹晚過夜費
      const lastK = Math.max(0, len - 1), at = fxmAtMinute(D, d, lastK, house);
      for (const p of F.pos.slice()) {
        if (p.day > d) continue;
        if (!p.hold) { const px = at.px(p.id) || p.entry; out.push(fxmSettle(w, house, p, { day: d, idx: lastK, px }, "flat", day, t)); }
      }
      for (const p of F.pos) if (p.hold && p.day <= d) fxmNight(w, house, F, p, at.r);
      F.at = { d: fxqAdd(d, 1), i: -1 };
      if (!F.pos.length) { F.at = null; return; }
    }
  }
}

// 每次碰到錢包（要先 casFxApply、在 casLevSweep 前後都可以）：排隊的單、掛單成交，再一分鐘一分鐘看停損停利和強平。回傳事件
export function casFxmSweep(w, house, day, t) {
  if (!casFxmOn() || !swBox(w && w.fxm)) return [];
  const F = casFxmFix(w), D = house && house._fx, out = [];
  if (!D || !D.days) return out;
  fxmFillQueue(w, house, F, D, day, t, out);
  fxmFillOrders(w, house, F, D, day, t, out);
  fxmScan(w, house, F, D, day, t, out);
  return out;
}
