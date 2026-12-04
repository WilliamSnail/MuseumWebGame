// 外匯（bankHall.fx，決定 0171）的假資料：只有 mock_net.js 載入（開發版）。手寫的，格式照 .claude/交接/12-04_外匯畫面.md。
// 網址 ?mock&fx=closed（週末休市）、stale（美元／台幣沒新價）、empty（沒有部位和掛單）、off（伺服器還沒給）；不帶＝開盤、有三筆部位、兩張掛單。
export function fxMock(mode) {
  if (mode === "off") return null;
  const pair = (id, name, px, scale, chg, quote, o) => Object.assign({ id, name, px, real: px / scale, scale, chg, quote, stale: false, maxLev: 30 }, o);
  const empty = mode === "empty";
  return {
    open: mode !== "closed", credit: 1, levels: [[0, 20], [1, 30], [2, 40], [3, 50]],
    spread: { fx_usdtwd: 0.01, fx_jpytwd: 0.02, fx_eurusd: 0.01, fx_usdjpy: 0.01 },
    pairs: [pair("fx_usdtwd", "美元／台幣", 33022, 1000, 0.0012, "TWD", { stale: mode === "stale" }), pair("fx_jpytwd", "日圓／台幣", 20503, 100000, -0.0031, "TWD"),
      pair("fx_eurusd", "歐元／美元", 10793, 10000, 0.0004, "USD"), pair("fx_usdjpy", "美元／日圓", 16106, 100, 0.0043, "JPY")],
    positions: empty ? [] : [
      { no: 1, id: "fx_usdtwd", side: "long", lev: 20, units: 6056, entry: 32940, px: 33022, margin: 1000000, pnl: 49660, liq: 32116, stop: 32800, take: null, pending: false },
      { no: 2, id: "fx_usdjpy", side: "short", lev: 30, units: 285, entry: 16040, px: 16106, margin: 300000, pnl: -37620, liq: 16307, stop: null, take: 15800, pending: true },
      { no: 3, id: "fx_eurusd", side: "long", lev: 10, units: 0, entry: null, px: 10793, margin: 200000, pnl: 0, liq: null, stop: null, take: null, pending: true }],
    orders: empty ? [] : [{ no: 4, id: "fx_jpytwd", side: "long", lev: 20, margin: 500000, px: 20300, exp: "2026-12-07" }, { no: 5, id: "fx_usdtwd", side: "short", lev: 5, margin: 100000, px: 33200, exp: "2026-12-05" }],
  };
}
