// 外匯（bankHall.fx，決定 0171）的假資料：只有 mock_net.js 載入（開發版）。手寫的，格式照 shared/stock/fx_trade.js 的 casFxView。
// 網址 ?mock&fx=closed（週末休市）、stale（美元／台幣沒新價）、empty（沒有部位和掛單）、off（伺服器還沒給）；不帶＝開盤、有三筆部位、兩張掛單。
import { FX_PAIRS } from "../../../../shared/stock/fx.js";
import { NUM } from "../../../../shared/core/config.js";
import { CAS_FXA, CAS_FXA_CURS, CAS_FXA_PAIRS } from "../../../../shared/stock/fxa_text.js";

const PX = { fx_usdtwd: [33022, 0.0012, 0.001], fx_jpytwd: [20503, -0.0031, 0.00001], fx_eurusd: [10793, 0.0004, 0.0033022], fx_usdjpy: [16106, 0.0043, 0.0020503] }; // 遊戲價、漲跌、cv
const SPREAD = { fx_usdtwd: 0.03, fx_jpytwd: 0.04, fx_eurusd: 0.02, fx_usdjpy: 0.02 };

export function fxMock(mode) {
  if (mode === "off") return null;
  const open = mode !== "closed", empty = mode === "empty";
  const pairs = FX_PAIRS.map(p => ({ id: p.id, name: p.name, base: p.base, quote: p.quote, scale: p.scale, px: PX[p.id][0], real: PX[p.id][0] / p.scale, chg: PX[p.id][1], open, stale: mode === "stale" && p.id === "fx_usdtwd", cv: PX[p.id][2], maxLev: 20, spread: SPREAD[p.id] }));
  const nm = id => pairs.find(p => p.id === id).name;
  const pos = (no, id, side, lev, o) => Object.assign({ no, id, name: nm(id), side, lev, pending: false, closing: false }, o);
  return {
    on: true, open, holdLev: 10, nightPct: 0.01, credit: 0, levels: [[0, 20], [1, 30], [2, 40], [3, 50], [4, 75], [6, 100], [8, 125], [10, 150]], maxLev: 20, orderDays: 7, minMargin: 1000, force: 0.3, posLimit: 50000000, pairs, notes: [],
    positions: empty ? [] : [
      pos(1, "fx_usdtwd", "long", 10, { units: 302672, entry: 32940, px: 33022, margin: 997000, pnl: 24819, liq: 30634, stop: 32800, take: null, hold: true, nights: 3, nightFee: 2991 }),
      pos(2, "fx_usdjpy", "short", 30, { units: 273, entry: 16040, px: 16106, margin: 299279, pnl: -36942, liq: 16307, stop: null, take: 15800, closing: true }),
      { no: 3, id: "fx_eurusd", name: nm("fx_eurusd"), side: "long", lev: 10, margin: 200000, pending: true }],
    orders: empty ? [] : [{ no: 4, id: "fx_jpytwd", name: nm("fx_jpytwd"), side: "long", lev: 10, margin: 500000, px: 20300, exp: "2026-12-07", hold: true }, { no: 5, id: "fx_usdtwd", name: nm("fx_usdtwd"), side: "short", lev: 5, margin: 100000, px: 33200, exp: "2026-12-05" }],
  };
}
// 外資帳戶（bankHall.fxa，決定 0177）的假資料，格式照 docs/規劃/經濟/外資帳戶規劃.md 第十一節（規則寫好以後是 casFxaView）。
// ?mock&fxa=closed（休市）、stale（沒新匯率）、quiet（美元／台幣沒有新報價、照最後的匯率換，決定 0188）、empty（剛開戶）、big（只有壹大筆美金，平掉美股槓桿留美金的樣子）、owe（欠錢不能換）、off（開關關著：null，美股照舊用籌碼）
const TWD = { TWD: 1, USD: 33.022, JPY: 0.20503, EUR: 35.643 }; // 壹個單位值多少台幣
export function fxaMock(mode) {
  if (mode === "off") return null;
  const open = mode !== "closed", empty = mode === "empty", stale = mode === "stale";
  const cur = (id, bal, locked, cost) => { const c = CAS_FXA_CURS.find(x => x.id === id), twd = Math.floor((bal + locked) * TWD[id]); return { id, name: c.name, unit: c.unit, sym: c.sym, dp: c.dp, bal, locked, rate: TWD[id], spread: NUM.casino.fxa.spread[id + "-TWD"], twd, cost: empty ? 0 : cost, pnl: empty ? 0 : twd - cost, stale: stale && id === "USD" }; };
  const curs = empty ? [cur("USD", 0, 0, 0), cur("JPY", 0, 0, 0), cur("EUR", 0, 0, 0)] : mode === "big" ? [cur("USD", 12311099.68, 0, 400000000), cur("JPY", 0, 0, 0), cur("EUR", 0, 0, 0)] : [cur("USD", 182450.37, 25000, 6790000), cur("JPY", 1500000, 0, 312000), cur("EUR", 4200.5, 0, 148200)];
  const total = curs.reduce((a, x) => a + x.twd, 0), limit = NUM.casino.fxa.capLimit; // 0 ＝ 不設上限（決定 0189）
  return {
    on: true, open, blocked: mode === "owe" ? CAS_FXA.owe : null, cash: 12500000, curs, total, gain: empty ? 0 : 41230,
    rates: Object.assign({}, TWD),
    pairs: CAS_FXA_PAIRS.map(([base, quote]) => ({ id: base + "-" + quote, base, quote, rate: Math.round(TWD[base] / TWD[quote] * 100000) / 100000, spread: NUM.casino.fxa.spread[base + "-" + quote], open, quiet: mode === "quiet" && base + "-" + quote === "USD-TWD" ? NUM.casino.fxa.quietSpread : 0, stale: (stale && (base === "USD" || quote === "USD")) || (mode === "quiet" && base + "-" + quote !== "USD-TWD" && (base === "USD" || quote === "USD")) })),
    cap: limit > 0 ? { limit, used: total, left: Math.max(0, limit - total) } : { limit: 0, used: total, left: Number.MAX_SAFE_INTEGER, off: true },
    minTwd: NUM.casino.fxa.minTwd, orderDays: NUM.casino.fxa.orderDays,
    queue: empty ? [] : [
      { no: 11, kind: "swap", from: "TWD", to: "USD", amt: 500000 },
      { no: 12, kind: "buy", from: "TWD", to: "USD", amt: 320000, sid: "greeneye", name: "綠眼顯卡", n: 30 },
      { no: 13, kind: "sellBack", from: "USD", to: "TWD", amt: 1250.4, sid: "greeneye", name: "綠眼顯卡" },
    ],
    orders: empty ? [] : [
      { no: 14, from: "TWD", to: "USD", amt: 1000000, rate: 32.8, pair: "USD-TWD", exp: "2026-12-09", cancelling: false },
      { no: 15, from: "USD", to: "JPY", amt: 25000, rate: 162.5, pair: "USD-JPY", exp: "2026-12-07", cancelling: true },
    ],
    hist: empty ? [] : [
      { day: "2026-12-04", time: "22:41", from: "TWD", to: "USD", paid: 3300000, got: 99903.1 },
      { day: "2026-12-04", time: "15:02", from: "TWD", to: "JPY", paid: 312000, got: 1500000 },
      { day: "2026-12-03", time: "23:15", from: "USD", to: "EUR", paid: 4540.2, got: 4200.5 },
    ],
    notes: [],
  };
}
// 股票畫面（bankHall.stocks）在外資帳戶開著時多的東西：美股那幾支改成美金價，錄下來的回應還是籌碼價，這裡換給畫面看
export function fxaStockMock(S, mode) {
  if (mode === "off" || !Array.isArray(S.list)) return;
  const R = TWD.USD, c2 = v => Math.round(v * 100) / 100;
  const us = S.list.filter(x => x.market === "us");
  us.forEach((x, i) => {
    const k = x.mult > 0 ? x.mult : 32, price = c2(x.price / k), prevClose = c2(price * (1 - 0.012 * (i % 3 - 1)));
    const mine = mode === "empty" ? 0 : i === 0 ? 120 : i === 1 ? 15 : i === us.length - 1 ? 8 : 0, value = c2(price * mine), costTotal = c2(value * (i === 0 ? 0.93 : 1.05));
    Object.assign(x, { cur: "USD", price, prevClose, chg: prevClose > 0 ? (price - prevClose) / prevClose : 0, mine, free: mine, value, costTotal, avgCost: mine ? c2(costTotal / mine) : 0,
      dayChg: c2((price - prevClose) * mine), dayPct: prevClose > 0 ? (price - prevClose) / prevClose : 0, pnl: c2(value - costTotal), pnlPct: costTotal > 0 ? (value - costTotal) / costTotal : 0,
      twd: Math.round(price * R), valueTwd: Math.floor(value * R), halted: false, usState: "open" });
  });
  const totalUsd = c2(us.reduce((a, x) => a + x.value, 0));
  S.fxa = { on: true, rate: R, stale: mode === "stale" || mode === "quiet", quiet: mode === "quiet" ? NUM.casino.fxa.quietSpread : 0, usdBal: mode === "empty" ? 0 : 182450.37, totalUsd, totalUsdTwd: Math.floor(totalUsd * R), blocked: mode === "owe" ? CAS_FXA.owe : null };
  S.total = S.list.reduce((a, x) => a + (x.cur === "USD" ? x.valueTwd : x.value), 0);
  const s = us[0];
  if (!s || mode === "empty") return;
  const base = { sid: s.id, name: s.name, market: "us", side: "long", openedDay: "2026-12-04", dayTrade: false, hold: true, nights: 1, stop: null, take: null };
  S.positions = [
    Object.assign({}, base, { no: 31, id: "p31", cur: "USD", lev: 3, qty: 60, n: 60, entry: c2(s.price * 0.98), now: s.price, margin: c2(s.price * 0.98 * 60 / 3), pnl: c2(s.price * 0.02 * 60), pnlTwd: Math.floor(s.price * 0.02 * 60 * R), marginTwd: Math.floor(s.price * 0.98 * 20 * R), ratio: 1.06, liqPx: c2(s.price * 0.82), liq: c2(s.price * 0.82), maintPct: 106, nightFee: 1.37 }),
    Object.assign({}, base, { no: 32, id: "p32", cur: "TWD", legacy: true, lev: 2, qty: 10, n: 10, entry: c2(s.price * 1.04), now: s.price, margin: Math.floor(s.price * 1.04 * 5 * R), pnl: -Math.floor(s.price * 0.04 * 10 * R), ratio: 0.92, liqPx: c2(s.price * 0.78), liq: c2(s.price * 0.78), maintPct: 92, nightFee: 85 }),
  ].concat((S.positions || []).filter(p => p.market !== "us"));
  S.orders = [{ no: 41, market: "us", cur: "USD", pay: "usd", kind: "buy", kindName: "限價買", id: s.id, name: s.name, n: 10, px: c2(s.price * 0.95), now: s.price, day: "2026-12-04", exp: "2026-12-08" },
    { no: 42, market: "us", cur: "USD", pay: "twd", kind: "buy", kindName: "限價買", id: s.id, name: s.name, n: 5, px: c2(s.price * 0.9), now: s.price, lock: Math.ceil(s.price * 0.9 * 5 * R * 1.01), day: "2026-12-04", exp: "2026-12-08" }]
    .concat((S.orders || []).filter(o => o.market !== "us"));
}
// 股票槓桿的留倉（lev.hold 和壹筆留倉部位）：錄下來的回應還沒有這塊
export function holdMock(S) {
  const C = NUM.casino.stockLev, r = m => ({ interest: C.byMk[m].interestPct, borrow: C.byMk[m].borrowPct, keep: NUM.casino.stock.holdPct });
  S.lev.hold = { on: C.hold.on, mks: C.hold.mks.slice(), interest: C.byMk.tw.interestPct, borrow: C.byMk.tw.borrowPct, keep: NUM.casino.stock.holdPct, twTaxPct: C.hold.twTaxPct, usFeePct: C.hold.usFeePct, rates: { tw: r("tw"), us: r("us") } };
  const s = S.list.find(x => x.market === "tw");
  if (s) S.positions = [{ no: 21, id: "p21", sid: s.id, name: s.name, market: "tw", side: "long", lev: 3, qty: 200, n: 200, margin: 800000, entry: s.price * 0.97, now: s.price, pnl: 74200, ratio: 1.09, liqPx: s.price * 0.81, liq: s.price * 0.81, maintPct: 109, stop: null, take: null, openedDay: "2026-11-27", dayTrade: false, hold: true, nights: 3, nightFee: 960 }].concat(S.positions || []);
}
// 走勢圖（act fx op chart）的假資料：固定的鋸齒，畫面看得出線和 K 棒就好
export function fxChartMock(id, tf) {
  const p = FX_PAIRS.find(x => x.id === id) || FX_PAIRS[0], base = PX[p.id][0], step = Math.max(1, Math.round(base * 0.0004));
  const at = i => Math.round(base + step * (Math.sin(i / 5) * 3 + Math.sin(i / 1.7) + i / 20 - 2));
  if (tf === "line") return { ok: true, id: p.id, tf, scale: p.scale, name: p.name, line: Array.from({ length: 160 }, (_, i) => at(i)) };
  const n = tf === "day" ? 60 : 48; // 日 K 最多 60 根
  return { ok: true, id: p.id, tf, scale: p.scale, name: p.name, candles: Array.from({ length: n }, (_, i) => { const o = at(i * 3), c = at(i * 3 + 3); return [tf === "day" ? new Date(Date.UTC(2026, 8, 14 + Math.floor(i / 5) * 7 + (i % 5))).toISOString().slice(0, 10) : "2026-12-04 " + String(10 + (i >> 2)).padStart(2, "0") + ":" + String((i % 4) * 15).padStart(2, "0"), o, Math.max(o, c) + step, Math.min(o, c) - step, c]; }) };
}
