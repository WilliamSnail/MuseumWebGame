// 外匯（bankHall.fx，決定 0171）的假資料：只有 mock_net.js 載入（開發版）。手寫的，格式照 shared/stock/fx_trade.js 的 casFxView。
// 網址 ?mock&fx=closed（週末休市）、stale（美元／台幣沒新價）、empty（沒有部位和掛單）、off（伺服器還沒給）；不帶＝開盤、有三筆部位、兩張掛單。
import { FX_PAIRS } from "../../../../shared/stock/fx.js";
import { NUM } from "../../../../shared/core/config.js";

const PX = { fx_usdtwd: [33022, 0.0012, 0.001], fx_jpytwd: [20503, -0.0031, 0.00001], fx_eurusd: [10793, 0.0004, 0.0033022], fx_usdjpy: [16106, 0.0043, 0.0020503] }; // 遊戲價、漲跌、cv
const SPREAD = { fx_usdtwd: 0.03, fx_jpytwd: 0.04, fx_eurusd: 0.02, fx_usdjpy: 0.02 };

export function fxMock(mode) {
  if (mode === "off") return null;
  const open = mode !== "closed", empty = mode === "empty";
  const pairs = FX_PAIRS.map(p => ({ id: p.id, name: p.name, base: p.base, quote: p.quote, scale: p.scale, px: PX[p.id][0], real: PX[p.id][0] / p.scale, chg: PX[p.id][1], open, stale: mode === "stale" && p.id === "fx_usdtwd", cv: PX[p.id][2], maxLev: 20, spread: SPREAD[p.id] }));
  const nm = id => pairs.find(p => p.id === id).name;
  const pos = (no, id, side, lev, o) => Object.assign({ no, id, name: nm(id), side, lev, pending: false, closing: false }, o);
  return {
    on: true, open, holdLev: 10, nightPct: 0.01, credit: 0, levels: [[0, 20], [1, 30], [2, 40], [3, 50]], maxLev: 20, orderDays: 7, minMargin: 1000, force: 0.3, posLimit: 50000000, pairs, notes: [],
    positions: empty ? [] : [
      pos(1, "fx_usdtwd", "long", 10, { units: 302672, entry: 32940, px: 33022, margin: 997000, pnl: 24819, liq: 30634, stop: 32800, take: null, hold: true, nights: 3, nightFee: 2991 }),
      pos(2, "fx_usdjpy", "short", 30, { units: 273, entry: 16040, px: 16106, margin: 299279, pnl: -36942, liq: 16307, stop: null, take: 15800, closing: true }),
      { no: 3, id: "fx_eurusd", name: nm("fx_eurusd"), side: "long", lev: 10, margin: 200000, pending: true }],
    orders: empty ? [] : [{ no: 4, id: "fx_jpytwd", name: nm("fx_jpytwd"), side: "long", lev: 10, margin: 500000, px: 20300, exp: "2026-12-07", hold: true }, { no: 5, id: "fx_usdtwd", name: nm("fx_usdtwd"), side: "short", lev: 5, margin: 100000, px: 33200, exp: "2026-12-05" }],
  };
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
  const n = tf === "day" ? 8 : 48;
  return { ok: true, id: p.id, tf, scale: p.scale, name: p.name, candles: Array.from({ length: n }, (_, i) => { const o = at(i * 3), c = at(i * 3 + 3); return [tf === "day" ? "2026-11-" + (23 + i) : "2026-12-04 " + String(10 + (i >> 2)).padStart(2, "0") + ":" + String((i % 4) * 15).padStart(2, "0"), o, Math.max(o, c) + step, Math.min(o, c) - step, c]; }) };
}
