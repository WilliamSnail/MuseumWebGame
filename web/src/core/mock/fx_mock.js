// 外匯（bankHall.fx，決定 0171）的假資料：只有 mock_net.js 載入（開發版）。手寫的，格式照 shared/casino/fx.js 的 casFxView。
// 網址 ?mock&fx=closed（週末休市）、stale（美元／台幣沒新價）、empty（沒有部位和掛單）、off（伺服器還沒給）；不帶＝開盤、有三筆部位、兩張掛單。
import { FX_PAIRS } from "../../../../shared/stock/fx.js";

const PX = { fx_usdtwd: [33022, 0.0012, 0.001], fx_jpytwd: [20503, -0.0031, 0.00001], fx_eurusd: [10793, 0.0004, 0.0033022], fx_usdjpy: [16106, 0.0043, 0.0020503] }; // 遊戲價、漲跌、cv
const SPREAD = { fx_usdtwd: 0.03, fx_jpytwd: 0.04, fx_eurusd: 0.02, fx_usdjpy: 0.02 };

export function fxMock(mode) {
  if (mode === "off") return null;
  const open = mode !== "closed", empty = mode === "empty";
  const pairs = FX_PAIRS.map(p => ({ id: p.id, name: p.name, base: p.base, quote: p.quote, scale: p.scale, px: PX[p.id][0], real: PX[p.id][0] / p.scale, chg: PX[p.id][1], open, stale: mode === "stale" && p.id === "fx_usdtwd", cv: PX[p.id][2], maxLev: 30, spread: SPREAD[p.id] }));
  const nm = id => pairs.find(p => p.id === id).name;
  const pos = (no, id, side, lev, o) => Object.assign({ no, id, name: nm(id), side, lev, pending: false, closing: false }, o);
  return {
    on: true, open, credit: 1, levels: [[0, 20], [1, 30], [2, 40], [3, 50]], maxLev: 30, orderDays: 7, minMargin: 1000, pairs, notes: [],
    positions: empty ? [] : [
      pos(1, "fx_usdtwd", "long", 20, { units: 605632, entry: 32940, px: 33022, margin: 997000, pnl: 49662, liq: 32117, stop: 32800, take: null }),
      pos(2, "fx_usdjpy", "short", 30, { units: 273, entry: 16040, px: 16106, margin: 299279, pnl: -36942, liq: 16307, stop: null, take: 15800, closing: true }),
      { no: 3, id: "fx_eurusd", name: nm("fx_eurusd"), side: "long", lev: 10, margin: 200000, pending: true }],
    orders: empty ? [] : [{ no: 4, id: "fx_jpytwd", name: nm("fx_jpytwd"), side: "long", lev: 20, margin: 500000, px: 20300, exp: "2026-12-07" }, { no: 5, id: "fx_usdtwd", name: nm("fx_usdtwd"), side: "short", lev: 5, margin: 100000, px: 33200, exp: "2026-12-05" }],
  };
}
