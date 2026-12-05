// 外匯（決定 0171、docs/規劃/經濟/外匯規劃.md）：錢包 w.fx ＝ { q: 等下一分鐘成交的單, o: 掛單, seq, notes }。部位本身就是槓桿部位（w.lev.pos，市場 "fx"），強平、停損停利、一天淨賺上限都照 stock_lev.js。
//  下一分鐘成交：開倉、平倉都先排進 q，記下單那一分鐘（idx）；有了下一分鐘的價（idx＋1）才用那個價成交。照畫面上的價成交等於讓看真實行情的人先看答案（坑的第三節）。
//  掛單：做多「跌到多少就買」、放空「漲到多少就賣」，有效 days 個開盤日（週末不算）；每分鐘的價碰到就用那一分鐘的價成交（玩家不用在線上：下次碰到錢包時照每分鐘的價補算）。
//  先鎖錢：排隊、掛單時保證金＋價差從籌碼搬到 w.fx.hold（錢還是玩家的，記帳算在 bkHeld）；成交時放回來再開倉，取消、到期、沒成交就還。不鎖的話排了之後把籌碼存進銀行、成交時失敗，等於看了下一分鐘的行情再免費取消（測試 12-04 在模擬器重現）。到期、取消都不收費。
//  外匯每分鐘的價不存在莊家文件：伺服器每次把 stocksFx/latest 用 casFxApply 掛在 house._fx（不會被 JSON 寫出去）。
import { NUM } from "../core/config.js";
import { casFill, casNum } from "./core.js";
import { FX_IDS, FX_PAIRS, fxNextReal, fxOpenDay, fxPair, fxPrevClose } from "../stock/fx.js";
import { casLevFix, casLevFxCap, casLevGapWhy, casLevLevel, casLevLiqPx, casLevMaxLev, casLevOpen, casLevPnl, casLevSrc, casLevSweep } from "./stock_lev.js";
import { CAS_FX } from "./fx_text.js";

const fqC = () => NUM.casino.fx;
const fqBox = x => !!x && typeof x === "object" && !Array.isArray(x);
const fqN = v => (Number.isFinite(+v) ? Math.max(0, Math.floor(+v)) : 0);
const fqDay = s => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
const fqAdd = (d, n) => { const [y, m, dd] = d.split("-").map(Number); return new Date(Date.UTC(y, m - 1, dd + n)).toISOString().slice(0, 10); };

// 把伺服器抓的每分鐘價掛到莊家上（不寫出去）
export function casFxApply(house, doc) {
  if (!house) return;
  Object.defineProperty(house, "_fx", { value: doc && doc.days ? doc : null, enumerable: false, configurable: true, writable: true });
}
export function casFxFix(w) {
  if (!fqBox(w.fx)) w.fx = { q: [], o: [], seq: 0, notes: [] };
  const F = w.fx;
  F.q = (Array.isArray(F.q) ? F.q : []).filter(x => fqBox(x) && (x.k === "open" || x.k === "close") && fqDay(x.day));
  F.o = (Array.isArray(F.o) ? F.o : []).filter(x => fqBox(x) && FX_IDS.includes(x.id) && x.px > 0 && fqDay(x.exp));
  F.seq = fqN(F.seq);
  F.notes = (Array.isArray(F.notes) ? F.notes : []).filter(x => typeof x === "string").slice(-8);
  F.hold = F.q.concat(F.o).reduce((a, x) => a + fqN(x.lock), 0); // 永遠由排隊的單和掛單算出來
  return F;
}
// 這張單要先鎖多少：保證金＋價差（開倉時 casLevOpen 收的）
const fqCost = A => fqN(A.margin) + Math.ceil(fqN(A.margin) * Math.floor(+A.lev) * +((fqC().spread || {})[A.id] || 0) / 100);
const fqLock = (w, F, x) => { x.lock = fqCost(x); w.chips -= x.lock; F.hold += x.lock; };
// 放回籌碼（成交前、取消、到期、沒成交）
export function casFxRelease(w, x) { const n = fqN(x && x.lock); if (!n) return 0; x.lock = 0; w.chips += n; if (fqBox(w.fx)) w.fx.hold = Math.max(0, fqN(w.fx.hold) - n); return n; }
// 從 d 那天算起第 n 個開盤日（d 本身開盤就算第 1 個；翊文 12-04：掛單天數只算開盤日，週末不算）
const fqOpenAdd = (d, n) => { let x = d, k = fxOpenDay(d) ? 1 : 0; while (k < n) { x = fqAdd(x, 1); if (fxOpenDay(x)) k += 1; } return x; };
const fqNote = (F, s) => { F.notes.push(s); F.notes = F.notes.slice(-8); };
// 某一分鐘當成「現在」的價來源：只換這一對的 now，其他照舊（給 casLevOpen、casLevClose 用）
const fqAt = (src, id, px, idx, cv) => ({ now: x => (x === id ? { px, idx, open: true, cv, lag: 0, stale: false } : src.now(x)), path: src.path, close: src.close });
// 下單前的共同檢查：這一對、開盤中、倍數、保證金
function fqCheck(w, house, A, day, t, src) {
  const C = fqC(), T = CAS_FX;
  if (!C || !C.on) return T.off;
  if (!FX_IDS.includes(A.id)) return T.bad;
  if (A.side !== "long" && A.side !== "short") return T.bad;
  const nw = src.now(A.id);
  if (!fxOpenDay(day) || !nw || !nw.open) return T.halt;
  if (nw.stale) return T.stale;
  const max = casLevMaxLev("fx", casLevLevel(w)), lev = Math.floor(+A.lev);
  if (!(lev >= 1) || lev > max) return casFill(T.levBad, { max });
  if (A.hold && casLevGapWhy(w)) return casLevGapWhy(w); // 排隊的時候就擋，不要等成交那分鐘才失敗
  if (A.hold && lev > Math.floor(+C.holdLev || 0)) return casFill(T.holdLev, { max: Math.floor(+C.holdLev || 0) }); // 留倉最多 holdLev 倍（docs/規劃/經濟/槓桿留倉規劃.md）
  const m = fqN(A.margin);
  if (m < C.minMargin) return casFill(T.minMargin, { n: casNum(C.minMargin) });
  if (fqCost(A) > w.chips) return casFill(T.poor, { n: casNum(Math.max(0, w.chips)) });
  return null;
}
// 開倉：排進「下一分鐘成交」。no 先給（跟單要對單號）
export function casFxOpen(w, house, args, day, t, src) {
  const A = Object.assign({}, args || {}), F = casFxFix(w), S = casLevFix(w, day);
  src = src || casLevSrc(house, day, t);
  const why = fqCheck(w, house, A, day, t, src); if (why) return { ok: false, reason: why };
  const nw = src.now(A.id);
  S.seq += 1;
  const q = { k: "open", no: S.seq, id: A.id, side: A.side, lev: Math.floor(+A.lev), margin: fqN(A.margin), stopPct: A.stopPct != null ? +A.stopPct : null, takePct: A.takePct != null ? +A.takePct : null, day, idx: nw.idx, hold: !!A.hold };
  fqLock(w, F, q);
  F.q.push(q);
  return { ok: true, no: q.no, lines: [casFill(CAS_FX.queued, { name: fxPair(A.id).name })] };
}
// 平倉：也排進下一分鐘。還在等成交的開倉不能直接取消（不然看著行情取消就是免費的選擇權，數值平衡 12-04）：排一張平倉，成交後馬上平
export function casFxClose(w, house, no, day, t, src) {
  const F = casFxFix(w), S = casLevFix(w, day), n = fqN(no), p = S.pos.find(x => x.no === n && x.mk === "fx"), qo = F.q.find(x => x.k === "open" && x.no === n);
  src = src || casLevSrc(house, day, t);
  if (!p && !qo) return { ok: false, reason: CAS_FX.none };
  if (F.q.some(x => x.k === "close" && x.no === n)) return { ok: true, lines: [CAS_FX.closing] };
  const id = p ? p.id : qo.id, nw = src.now(id);
  if (!nw || !nw.open) return { ok: false, reason: CAS_FX.halt };
  F.q.push({ k: "close", no: n, id, day, idx: nw.idx });
  return { ok: true, lines: [casFill(CAS_FX.closeQueued, { name: fxPair(id).name })] };
}
// 掛單：跌（做多）／漲（放空）到 px 就開；有效 days 天（含今天）
export function casFxOrder(w, house, args, day, t, src) {
  const A = Object.assign({}, args || {}), F = casFxFix(w), S = casLevFix(w, day), C = fqC();
  src = src || casLevSrc(house, day, t);
  const why = fqCheck(w, house, A, day, t, src); if (why) return { ok: false, reason: why };
  const px = Math.round(+A.px), days = Math.floor(+A.days);
  if (!(px > 0)) return { ok: false, reason: CAS_FX.pxBad };
  if (!(days >= 1 && days <= C.orderDays)) return { ok: false, reason: casFill(CAS_FX.daysBad, { n: C.orderDays }) };
  const nw = src.now(A.id);
  if (A.side === "long" ? px >= nw.px : px <= nw.px) return { ok: false, reason: A.side === "long" ? CAS_FX.limitLong : CAS_FX.limitShort };
  S.seq += 1;
  const o = { no: S.seq, id: A.id, side: A.side, lev: Math.floor(+A.lev), margin: fqN(A.margin), px, day, idx: nw.idx, exp: fqOpenAdd(day, days), stopPct: A.stopPct != null ? +A.stopPct : null, takePct: A.takePct != null ? +A.takePct : null, hold: !!A.hold };
  fqLock(w, F, o);
  F.o.push(o);
  return { ok: true, no: o.no, lines: [casFill(CAS_FX.orderOk, { name: fxPair(A.id).name, exp: o.exp.slice(5).split("-").join("/") })] };
}
// 取消掛單：等下一分鐘才生效（這一分鐘和下一分鐘碰到的照樣成交；數值平衡 12-04：免費取消是洞）。不收費
export function casFxCancel(w, house, no, day, t, src) {
  const F = casFxFix(w), o = F.o.find(x => x.no === fqN(no));
  if (!o) return { ok: false, reason: CAS_FX.none };
  src = src || casLevSrc(house, day, t);
  if (o.cx == null) { o.cx = src.now(o.id).idx; o.cxDay = day; }
  return { ok: true, lines: [CAS_FX.orderCancel] };
}
// 某一分鐘之後第一個真的新價，跨日也找（換日前最後一分鐘碰到的，用下一個開盤日的第一個價）
function fqNext(D, id, d, k, day) {
  for (let x = d; x <= day; x = fqAdd(x, 1)) { const r = fxNextReal(D, id, x, x === d ? k : -1); if (r) return Object.assign({ day: x }, r); }
  return null;
}
// 每次碰到錢包：先成交排隊的（有下一個真的新價了），再看掛單碰到了沒、到期了沒、取消生效了沒。要在 casLevSweep 之前跑（成交之後的強平、停損交給它）
//  成交一律用「之後第一個真的抓到的價」：補上去的分鐘、報價時間沒前進的、換來源的第一個價都不算（數值平衡 12-04）
export function casFxSweep(w, house, day, t, src) {
  if (!fqBox(w.fx)) return [];
  const F = casFxFix(w), T = CAS_FX, out = [], D = house && house._fx;
  if (!D) return out;
  src = src || casLevSrc(house, day, t);
  for (const q of F.q.slice()) {
    const nx = fqNext(D, q.id, q.day, q.idx, day);
    if (!nx) continue; // 下一個真的新價還沒出來（休市的話等下一個開盤日的第一個價）
    if (q.k === "close") { // 平倉由 casLevSweep 做（它知道要看價看到哪一分鐘為止；不管哪裡先掃到都一樣）
      if (casLevFix(w, day).pos.some(p => p.no === q.no)) for (const r of casLevSweep(w, house, day, t, src)) if (r.pos.no === q.no) out.push({ k: "close", no: q.no, ok: true });
      if (!casLevFix(w, day).pos.some(p => p.no === q.no) && !F.q.some(x => x.k === "open" && x.no === q.no)) F.q = F.q.filter(x => !(x.k === "close" && x.no === q.no)); // 平掉了、或早就不在（強平、停損）；還在排隊開倉的等它先成交
      continue;
    }
    F.q.splice(F.q.indexOf(q), 1); casFxRelease(w, q);
    const r = casLevOpen(w, house, { id: q.id, side: q.side, lev: q.lev, margin: q.margin, stopPct: q.stopPct, takePct: q.takePct, hold: !!q.hold }, nx.day, t, fqAt(src, q.id, nx.px, nx.idx, +src.now(q.id).cv));
    if (r.ok) { r.pos.no = q.no; out.push({ k: "open", no: q.no, ok: true }); if (r.lines && r.lines[0]) fqNote(F, r.lines[0]); } else fqNote(F, casFill(T.openFail, { name: fxPair(q.id).name, why: r.reason })); // 成交寫壹句（測試 12-04：原本沒有任何提示）
  }
  for (const o of F.o.slice()) {
    let hit = null;
    const last = o.cx != null ? { d: o.cxDay, i: o.cx + 1 } : null; // 取消之後：只看到「取消那一分鐘的下一分鐘」為止
    for (let d = o.day; d <= day && d <= o.exp && !hit; d = fqAdd(d, 1)) {
      if (last && d > last.d) break;
      const from = d === o.day ? o.idx + 1 : 0, a = src.path(o.id, d, from - 1);
      for (let k = 0; k < a.length && !hit; k++) {
        if (last && d === last.d && from + k > last.i) break;
        if (o.side === "long" ? a[k] <= o.px : a[k] >= o.px) hit = { d, idx: from + k };
      }
    }
    if (hit) {
      const nx = fqNext(D, o.id, hit.d, hit.idx, day); // 碰到之後的下一個真的新價成交（不撿跳一下又回來的壞價）
      if (!nx) continue;
      F.o.splice(F.o.indexOf(o), 1); casFxRelease(w, o);
      const r = casLevOpen(w, house, { id: o.id, side: o.side, lev: o.lev, margin: o.margin, stopPct: o.stopPct, takePct: o.takePct, hold: !!o.hold }, nx.day, t, fqAt(src, o.id, nx.px, nx.idx, +src.now(o.id).cv));
      if (r.ok) { r.pos.no = o.no; fqNote(F, casFill(T.orderFill, { name: fxPair(o.id).name })); } else fqNote(F, casFill(T.openFail, { name: fxPair(o.id).name, why: r.reason }));
      out.push({ k: "order", no: o.no, ok: r.ok });
    } else if (last && (day > last.d || fqNext(D, o.id, last.d, last.i - 1, day))) { F.o.splice(F.o.indexOf(o), 1); casFxRelease(w, o); } // 取消生效
    else if (day > o.exp) { F.o.splice(F.o.indexOf(o), 1); casFxRelease(w, o); fqNote(F, casFill(T.orderExp, { name: fxPair(o.id).name })); }
  }
  return out;
}
// 排隊中的開倉還沒鎖的錢（鎖了的已經不在籌碼裡；只剩鎖之前排的舊單）：跟單調整、結抽成要把這筆留著
export const casFxHeld = w => (fqBox(w.fx) && Array.isArray(w.fx.q) ? w.fx.q : []).filter(x => x && x.k === "open" && !fqN(x.lock)).reduce((a, x) => a + fqCost(x), 0);
export function casFxTakeNotes(w) { if (!fqBox(w.fx)) return []; const F = casFxFix(w), n = F.notes; F.notes = []; return n; }
// 給畫面的（bankHall.fx）
export function casFxView(w, house, day, t, src) {
  const C = fqC(), F = casFxFix(w), S = casLevFix(w, day), level = casLevLevel(w), D = house && house._fx;
  src = src || casLevSrc(house, day, t);
  const pairs = FX_PAIRS.map(p => {
    const nw = src.now(p.id), prev = D ? fxPrevClose(D, day, p.id) : null;
    return { id: p.id, name: p.name, base: p.base, quote: p.quote, scale: p.scale, px: nw.px, real: nw.px > 0 ? nw.px / p.scale : null, chg: prev > 0 && nw.px > 0 ? (nw.px - prev) / prev : null, open: !!nw.open, stale: !!nw.stale, cv: nw.cv || 0, maxLev: casLevMaxLev("fx", level), spread: +((C.spread || {})[p.id] || 0) };
  });
  const positions = S.pos.filter(p => p.mk === "fx").map(p => { const nw = src.now(p.id), now = nw.px > 0 && (p.day === day || p.hold) ? nw.px : p.px; return { hold: !!p.hold, nights: Math.floor(+p.nights || 0), nightFee: Math.floor(+p.nf || 0), no: p.no, id: p.id, name: fxPair(p.id).name, side: p.side, lev: p.lev, units: p.qty, entry: p.entry, px: now, margin: p.margin, pnl: casLevPnl(p, now), liq: casLevLiqPx(p), stop: p.stop || null, take: p.take || null, pending: false, closing: F.q.some(x => x.k === "close" && x.no === p.no), pend: F.q.some(x => x.k === "close" && x.no === p.no) ? "close" : null }; })
    .concat(F.q.filter(x => x.k === "open").map(x => ({ hold: !!x.hold, no: x.no, id: x.id, name: fxPair(x.id).name, side: x.side, lev: x.lev, margin: x.margin, pending: true, pend: "open", closing: F.q.some(y => y.k === "close" && y.no === x.no) })));
  return { on: !!C.on, open: fxOpenDay(day), pairs, positions, holdLev: Math.floor(+C.holdLev || 0), nightPct: +C.nightPct || 0, orders: F.o.map(o => ({ hold: !!o.hold, no: o.no, id: o.id, name: fxPair(o.id).name, side: o.side, lev: o.lev, margin: o.margin, px: o.px, exp: o.exp, cancelling: o.cx != null })),
    levels: (C.levels || []).map(x => x.slice()), credit: level, maxLev: casLevFxCap(level), orderDays: C.orderDays, minMargin: C.minMargin, force: (C.forcePct || NUM.casino.stockLev.forcePct) / 100, posLimit: C.posLimit, notes: F.notes.slice() }; // force：保證金剩幾成強平（外匯另訂 30%）
}
// 走勢圖（12-04 翊文：「外匯介面有像股票一樣有匯率線嗎?」「可以做k線嗎」）：只回一對、要的時候才拿（不塞進每次的銀行回應）。
//  tf：line 今天的線（每分鐘的價，超過 300 點就抽樣）；5、15、60 分鐘 K；day 日 K（伺服器只留 8 天的每分鐘價，日 K 最多 8 根）。
//  K 棒 ＝ [那段第一分鐘是第幾分鐘, 開, 高, 低, 收]；日 K 的第一欄是日子。價都是遊戲價（真實匯率 × scale）
export function casFxChart(house, id, tf, day) {
  const D = house && house._fx, P = fxPair(id);
  if (!D || !D.days || !P) return { ok: false, reason: CAS_FX.bad };
  const days = Object.keys(D.days).filter(d => fqDay(d) && d <= day).sort(), ser = d => (D.days[d] && D.days[d].ser && D.days[d].ser[id]) || [];
  const out = { ok: true, id, tf, scale: P.scale, name: P.name };
  if (tf === "line") {
    const a = ser(days[days.length - 1] || day), step = Math.max(1, Math.ceil(a.length / 300));
    out.day = days[days.length - 1] || day; out.step = step; out.line = a.filter((_, i) => i % step === 0 || i === a.length - 1);
    return out;
  }
  if (tf === "day") { out.candles = days.map(d => { const a = ser(d); return a.length ? [d, a[0], Math.max(...a), Math.min(...a), a[a.length - 1]] : null; }).filter(Boolean); return out; }
  const n = [5, 15, 60].includes(+tf) ? +tf : 15, keep = Math.ceil((n === 60 ? 5 : n === 15 ? 2 : 1) * 1440 / n); // 60 分 K 看 5 天、15 分 K 看 2 天、5 分 K 看 1 天
  const all = [];
  for (const d of days) { const a = ser(d); for (let i = 0; i < a.length; i += n) { const seg = a.slice(i, i + n); all.push([d + " " + String(Math.floor((i + 300) / 60) % 24).padStart(2, "0") + ":" + String((i + 300) % 60).padStart(2, "0"), seg[0], Math.max(...seg), Math.min(...seg), seg[seg.length - 1]]); } }
  out.candles = all.slice(-keep);
  return out;
}
