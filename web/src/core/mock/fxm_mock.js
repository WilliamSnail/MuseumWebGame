// 外匯保證金帳戶（bankHall.fxm，決定 0179）的假資料：只有 mock_net.js 載入（開發版）。格式照
// .claude/交接/外匯保證金帳戶_畫面欄位.md（伺服器的 casFxmView 寫好以後換成真的）。數字自己算一遍，帳面對得上。
// 網址 ?mock&fxm=warn（維持率不到 100%，快被強平）、empty（剛開戶、沒有錢沒有部位）、off（伺服器還沒給）；不帶＝維持率 183%、兩筆部位加一筆排隊中。
import { fxMock } from "./fx_mock.js";

const RATE = { USD: 33.022, JPY: 0.20503, EUR: 35.643 };
const HAIRCUT = 0.9;

export function fxmMock(mode) {
  if (mode === "off") return null;
  const F = fxMock(), pairs = F.pairs, empty = mode === "empty", warn = mode === "warn";
  const bal = empty ? { TWD: 0, USD: 0, JPY: 0, EUR: 0 } : { TWD: warn ? 0 : 3000000, USD: 40000, JPY: 2000000, EUR: 5000 };
  const twd = (c, n) => (c === "TWD" ? n : n * RATE[c]);
  const collateral = Math.floor(bal.TWD + HAIRCUT * (twd("USD", bal.USD) + twd("JPY", bal.JPY) + twd("EUR", bal.EUR)));
  const nm = id => pairs.find(p => p.id === id).name;
  const mk = (no, id, side, lev, units, entry, o) => {
    const p = pairs.find(x => x.id === id), quote = p.quote.toUpperCase(), px = p.px, dir = side === "long" ? 1 : -1;
    const pnl = Math.round(dir * (px - entry) / p.scale * units * 100) / 100, pnlTwd = Math.round(twd(quote, pnl));
    return Object.assign({ no, id, name: nm(id), side, lev, units, entry, px, quote, pnl, pnlTwd, im: 0, liq: null, stop: null, take: null, hold: false, nights: 0, nightFee: 0, pending: false, pend: null, closing: false }, o);
  };
  // 開倉的單位：美元／台幣的基準是美元，日圓／台幣是日圓，歐元／美元是歐元，美元／日圓是美元
  const positions = empty ? [] : [
    mk(1, "fx_usdtwd", "long", 20, 1400000, 32940, { hold: true, nights: 2, nightFee: 4620 }),
    mk(2, "fx_usdjpy", "short", 20, 100000, 16040, { take: 15800, closing: true, pend: "close" }),
  ];
  positions.forEach(x => { if (x.id === "fx_usdtwd") x.im = Math.round(x.units * (x.px / 1000) / x.lev); if (x.id === "fx_usdjpy") x.im = Math.round(x.units * RATE.USD / x.lev); });
  if (!empty) positions.push({ no: 3, id: "fx_eurusd", name: nm("fx_eurusd"), side: "long", lev: 10, units: 0, entry: 0, px: 0, quote: "USD", pnl: 0, pnlTwd: 0, im: 150000, liq: null, stop: null, take: null, hold: false, nights: 0, nightFee: 0, pending: true, pend: "open", closing: false });
  const unreal = positions.reduce((a, x) => a + x.pnlTwd, 0), equity = collateral + unreal, im = positions.reduce((a, x) => a + x.im, 0);
  const free = Math.max(0, equity - im), forceAt = Math.round(im * 0.3), ratio = im > 0 ? equity / im : null;
  // 「其他不變，帳戶被強平時這一對的匯率」：這一筆的賠光剩下的緩衝（equity 掉到強平線）
  const room = equity - forceAt;
  positions.forEach(x => {
    if (x.pending || !(x.units > 0)) return;
    const p = pairs.find(y => y.id === x.id), q = x.quote === "TWD" ? 1 : RATE[x.quote], gap = room / (x.units * q) * p.scale, dir = x.side === "long" ? -1 : 1;
    const v = Math.round(x.px + dir * gap);
    x.liq = v > 0 ? v : null;
  });
  return {
    on: true, cur: ["TWD", "USD", "JPY", "EUR"], bal, rate: Object.assign({}, RATE), haircut: HAIRCUT, collateral, unreal, equity, im, free, forceAt, recoverAt: Math.round(im * 0.5), ratio,
    stale: { USD: mode === "stale", JPY: false, EUR: false }, reserved: { TWD: 0, USD: 0, JPY: 0, EUR: 0 }, danger: ratio != null && ratio < 1 ? "warn" : "ok",
    limit: { posLimit: 50000000, posUsed: im, capLeft: 48000000 },
    minMargin: 1000, maxLev: 20, holdLev: 10, orderDays: 7, nightPct: 0.01,
    spread: { fx_usdtwd: 0.03, fx_jpytwd: 0.04, fx_eurusd: 0.02, fx_usdjpy: 0.02 }, swapSpread: { "USD-TWD": 0.03, "JPY-TWD": 0.04, "EUR-USD": 0.02, "USD-JPY": 0.02, "EUR-TWD": 0.05, "EUR-JPY": 0.05 },
    pairs, positions,
    orders: empty ? [] : [{ no: 4, id: "fx_jpytwd", name: nm("fx_jpytwd"), side: "long", lev: 10, margin: 500000, px: 20300, exp: "2026-12-09", hold: false, cancelling: false }],
    swaps: empty ? [] : [{ no: 5, from: "TWD", to: "USD", amt: 300000 }],
    legacy: empty ? 0 : 1,
    notes: [],
  };
}
