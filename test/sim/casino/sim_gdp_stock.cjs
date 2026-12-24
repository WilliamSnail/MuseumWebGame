// 股票買賣算進館內 GDP（翊文 12-24「可以算進去」）：比例和上限各會讓景氣動多少。node test/sim/casino/sim_gdp_stock.cjs
// 走真的 casGdpOf、casGdpIndex。假設：股票以外的 GDP 每天 300 萬上下 ±20%（正式站旅客花費約一天 110 萬，加餐車、21 點、拚經濟）；
// 平常一天淨買在 −1,400 萬～＋4,000 萬（正式站 11-18～12-24 平均每天淨買約 1,300 萬）。大戶都是 2 億的量。
"use strict";
const heavy = require("../../../tools/dev/heavy.cjs"); heavy.low(); heavy.waitTurn("模擬 sim_gdp_stock"); // 低優先、跟別的大量計算排隊
const { load } = require("../../load_shared.cjs");
const G = load(), K = G.NUM.casino.gdp, RUNS = 200, DAYS = 70, BASE = 3000000, W = 200000000;
const add = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const WHALE = {
  "買一天、一週後賣": i => (i === 35 ? W : i === 42 ? -W : 0),
  "連買一週、下週賣光": i => (i >= 35 && i < 42 ? W : i >= 42 && i < 49 ? -W : 0),
  "一天買一天賣": i => (i >= 35 && i < 49 ? (i % 2 ? -W : W) : 0),
};
function path(pct, cap, whale, seed) {
  K.stockPct = pct; K.stockCapPct = cap;
  const rnd = G.mulberry32(seed), hist = [], diffs = [], out = []; let bIn = 0;
  for (let i = 0; i < DAYS; i++) {
    const day = add("2027-01-04", i);
    const buy = Math.floor((rnd() < 0.5 ? rnd() * 40000000 : -rnd() * 14000000) + (whale ? whale(i) : 0));
    const diff = { act: { food: (BASE * (0.8 + 0.4 * rnd())) / K.foodAvg }, xflow: buy > 0 ? { stockBuy: buy } : { stockSell: buy } };
    const g = G.casGdpOf(diff, null, null, diffs.slice(-6));
    diffs.push(diff); hist.push({ from: i ? add(day, -1) : null, to: day, total: g.total });
    const x = G.casGdpIndex(hist, bIn, 3, 0); bIn = x.bIn; out.push(K.fxPct * x.b);
  }
  return out;
}
console.log(`${RUNS} 次、每次 ${DAYS} 天。數字是撥款、門票、存款利率因為館內景氣多或少幾 %（最多 ±${K.fxPct / 2}）`);
console.log(`算幾成／上限   平常擺多少   大戶多推多少（平均）：${Object.keys(WHALE).join("｜")}`);
for (const [pct, cap, note] of [[0, 0, "現在（等於沒算）"], [15, 30, ""], [15, 10, ""], [3, 10, ""], [15, 5, ""], [3, 5, "← 選這個"], [2, 5, ""]]) {
  let normal = 0, n = 0;
  const extra = Object.values(WHALE).map(() => 0);
  for (let s = 1; s <= RUNS; s++) {
    const a = path(pct, cap, null, s);
    a.slice(21).forEach(v => { normal += Math.abs(v); n++; });
    Object.values(WHALE).forEach((w, k) => { const b = path(pct, cap, w, s); let m = 0; for (let i = 35; i < DAYS; i++) m = Math.max(m, Math.abs(b[i] - a[i])); extra[k] += m / RUNS; });
  }
  console.log(`${String(pct).padStart(4)}%／${String(cap).padStart(2)}%   ${(normal / n).toFixed(2).padStart(8)}%   ${extra.map(x => x.toFixed(2) + "%").join("｜").padEnd(24)} ${note}`);
}
