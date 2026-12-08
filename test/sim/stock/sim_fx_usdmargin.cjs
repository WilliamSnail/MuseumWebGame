// 外匯槓桿用外幣的模擬（12-06，數值平衡；docs/規劃/經濟/外匯槓桿用外幣規劃.md）
//   node test/sim/stock/sim_fx_usdmargin.cjs
// 「歐元／美元用美金開」還沒有寫進遊戲：這裡照規劃算。價差、上限讀 NUM。波動是假設的，不是真實行情。亂數固定。
const { load } = require("../../load_shared.cjs");
const G = load({ __realMoney: true });
const C = G.NUM.casino, FX = C.fx, FXA = C.fxa, LV = C.stockLev;
const fmt = n => Math.round(n).toLocaleString("en-US");
const pct = (x, d = 1) => (x * 100).toFixed(d) + "%";
const mulberry = a => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const gauss = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const swap = FXA.spread["USD-TWD"] / 100, side = FX.spread.fx_eurusd / 100;
const M = 1000000, LEV = 50, NOT = M * LEV;

console.log(`== 1. 開一趟歐元／美元（保證金 ${fmt(M)} 籌碼、${LEV} 倍）要付的價差（籌碼）`);
console.log(`外匯價差一邊 ${pct(side, 2)}（照部位），換匯價差一邊 ${pct(swap, 2)}（照換的金額）`);
console.log("這趟賺賠（占保證金）｜外匯價差（兩種一樣）｜手上是籌碼、最後要籌碼：改用美金開多付｜手上是美金、最後要美金：改用美金開少付");
for (const r of [-0.2, 0, 0.2, 0.5]) {
  const fee = 2 * side * NOT, back = Math.max(0, M * (1 + r) - fee), two = swap * (M + back);
  console.log(`${pct(r, 0)}｜${fmt(fee)}｜${fmt(two)}（外匯價差的 ${pct(two / fee, 1)}）｜${fmt(two)}`);
}

// 2. 保證金放美金多出來的匯率風險，跟部位本身比
console.log("\n== 2. 抱一天：部位的賺賠和美金保證金的匯率變動（標準差，占保證金）");
console.log("歐元／美元日波動｜美元／台幣日波動｜部位｜保證金匯率｜合起來比只有部位大多少");
for (const [a, b] of [[0.0045, 0.003], [0.008, 0.008]]) {
  const rng = mulberry(11); let s1 = 0, s2 = 0, s3 = 0; const n = 200000;
  for (let i = 0; i < n; i++) {
    const e = a * gauss(rng), u = b * gauss(rng), pos = LEV * e * (1 + u), col = u; // 部位賺賠是美金，換成籌碼時乘匯率
    s1 += pos * pos; s2 += col * col; s3 += (pos + col) * (pos + col);
  }
  const sd = x => Math.sqrt(x / n);
  console.log(`${pct(a, 2)}｜${pct(b, 2)}｜${pct(sd(s1))}｜${pct(sd(s2), 2)}｜${pct(sd(s3) / sd(s1) - 1, 2)}`);
}

// 3. 拿美金當保證金、同時放空美元／台幣（想鎖住匯率賺什麼）
console.log("\n== 3. 手上 1 倍美金＋放空同樣金額的美元／台幣（沒有匯率風險），抱著要付多少");
const night = FX.nightPct / 100;
for (const days of [1, 7, 30, 365]) {
  const cost = 2 * swap + 2 * FX.spread.fx_usdtwd / 100 + night * days;
  console.log(`${days} 天｜虧 ${pct(cost, 2)}（外幣沒有利息，沒有任何收入）`);
}

// 4. 一個人最多能放多少跟美金有關的部位
console.log("\n== 4. 一個人最多放多少美金（籌碼值）");
console.log("信用｜美金餘額上限｜美股美金保證金（股票本金上限）｜歐元／美元美金保證金（外匯本金上限）");
for (const lv of [0, 10]) {
  const k = 1 + LV.stepPct * lv / 100;
  console.log(`${lv} 級｜${FXA.capLimit > 0 ? fmt(FXA.capLimit * k) : "不設上限（決定 0189）"}｜${fmt(LV.posLimit * k)}｜${fmt(FX.posLimit * k)}`);
}
console.log("\n外幣保證金打折：美元／台幣假設一次跌 1%／3%／8% 時，打九折的保證金還蓋得住嗎");
for (const d of [0.01, 0.03, 0.08, 0.12]) console.log(`跌 ${pct(d, 0)}｜${1 - d >= 0.9 ? "蓋得住" : "蓋不住，差 " + pct(0.9 - (1 - d), 0)}`);
