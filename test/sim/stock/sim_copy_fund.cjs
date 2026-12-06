// 帶單基金規劃的模擬（12-06，數值平衡；docs/規劃/經濟/帶單基金規劃.md）
//   node test/sim/stock/sim_copy_fund.cjs
// 帶單基金還沒有寫進遊戲：這裡只算「如果把大家的錢併進同一個帳戶」會出什麼事，費率、倍數讀 NUM。
// 價格是假設的分布，不用真實行情。亂數固定，重跑結果一樣。
const { load } = require("../../load_shared.cjs");
const G = load({ __realMoney: true });
const C = G.NUM.casino, S = C.stock;
const pct = (x, d = 2) => (x * 100).toFixed(d) + "%";
const fmt = n => Math.round(n).toLocaleString("en-US");
const mulberry = a => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const gauss = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

// 進出一次的成本（占金額）
const twRound = (2 * S.feeOut.tw + S.taxPct) / 100;
const usRound = (2 * S.feeOut.us + S.taxUs + 2 * C.fxa.spread["USD-TWD"]) / 100; // 美股現股免手續費，成本只有換匯價差
const levFee = 2 * C.stockLev.hold.usFeePct / 100; // 假設基金單位的槓桿照美股留倉收開、平手續費

// ---------- 1. 休市的那一半用舊價：看盤後行情就能先買 ----------
//  隔夜跳空 G ~ N(0, sd)。攻擊者在台北白天看得到盤後價，跟隔天開盤的相關是 r。
//  預期跳空扣掉成本還是正的才買，開盤後贖回。一年 250 個交易日。
function stale(sd, r, cost, lev) {
  const rng = mulberry(7), n = 400000;
  let sum = 0, traded = 0;
  for (let i = 0; i < n; i++) {
    const z = gauss(rng), g = sd * (r * z + Math.sqrt(1 - r * r) * gauss(rng)), expect = sd * r * z;
    if (expect > cost) { sum += (g - cost) * lev; traded++; }
  }
  return { day: sum / n, year: sum / n * 250, freq: traded / n };
}
console.log("== 1. 用舊價申購（美股部位在台北白天沒有開盤）");
console.log("隔夜跳空標準差｜盤後價和開盤的相關｜每個交易日出手幾成｜期望報酬／日｜一年（不複利）｜開 3 倍一年");
for (const sd of [0.008, 0.015, 0.025]) for (const r of [0.5, 0.8]) {
  const a = stale(sd, r, usRound, 1), b = stale(sd, r, usRound + levFee, 3);
  console.log(`${pct(sd, 1)}｜${r}｜${pct(a.freq, 0)}｜${pct(a.day, 3)}｜${pct(a.year, 0)}｜${pct(b.year, 0)}`);
}

// ---------- 2. 併帳：別人進出的交易成本由所有持有人分攤 ----------
console.log("\n== 2. 併帳的稀釋（基金全部買滿，進出的成本記在基金淨值上）");
console.log(`進出一次成本：台股 ${pct(twRound)}、美股 ${pct(usRound)}`);
console.log("基金原有｜搗亂者每次進出｜市場｜別人一次賠｜他自己賠｜一天 5 次、一個月別人賠幾成");
for (const [P, X] of [[1e9, 1e8], [1e9, 1e9], [1e8, 1e9]]) for (const [mk, c] of [["台股", twRound], ["美股", usRound]]) {
  const others = c * X * P / (P + X), self = c * X * X / (P + X);
  console.log(`${fmt(P)}｜${fmt(X)}｜${mk}｜${fmt(others)}｜${fmt(self)}｜${pct(1 - Math.pow(1 - c * X / (P + X), 5 * 21), 1)}`);
}

// ---------- 3. 疊槓桿 ----------
console.log("\n== 3. 疊槓桿：一晚跳空要借幾成（占持有人本金）");
const cap = C.stockLev.maxLev.us, k = C.copy.maxMult, gaps = [0.1, 0.25, 0.398];
console.log("帶單者倍數｜持有人倍數｜併帳＋單位可槓桿（相乘）｜現在的跟單倍數（頂在信用上限）");
const borrow = (L, g) => Math.max(0, L * g - 1);
for (const L of [1, 2, 3, 5]) for (const h of [1, k]) {
  const a = L * h, b = Math.min(L * h, cap);
  console.log(`${L}｜${h}｜${a} 倍：${gaps.map(g => `−${pct(g, 1)} 借 ${pct(borrow(a, g), 0)}`).join("、")}｜${b} 倍：${gaps.map(g => `借 ${pct(borrow(b, g), 0)}`).join("、")}`);
}

// ---------- 4. 照「下單之後的第一個盤中價」成交，要等多久 ----------
//  台北時間（12 月，美股冬令）：台股週一～五 09:00～13:30；美股週一～五 22:30 到隔天 05:00。不算國定假日。
const WEEK = 7 * 1440;
const sessions = (from, len) => [0, 1, 2, 3, 4].map(d => [d * 1440 + from, d * 1440 + from + len]);
const TW = sessions(540, C.stock.tw.len), US = sessions(1350, 390);
function nextOpen(list, t) {
  let best = Infinity;
  for (const [a, b] of list) for (const o of [-WEEK, 0, WEEK]) { if (t >= a + o && t < b + o) return t; if (a + o >= t) best = Math.min(best, a + o); }
  return best;
}
console.log("\n== 4. 申購、贖回要等持有的市場都開過盤（從週一 00:00 起每分鐘下一單）");
console.log("基金持有｜馬上成交的時間占幾成｜等待中位數（小時）｜九成五（小時）｜最久（小時）");
for (const [name, ms] of [["只有台股", [TW]], ["只有美股", [US]], ["台股加美股", [TW, US]]]) {
  const w = [];
  for (let t = 0; t < WEEK; t++) w.push(Math.max(...ms.map(m => nextOpen(m, t) - t)));
  w.sort((a, b) => a - b);
  const h = i => (w[Math.floor((w.length - 1) * i)] / 60).toFixed(1);
  console.log(`${name}｜${pct(w.filter(x => x === 0).length / w.length, 0)}｜${h(0.5)}｜${h(0.95)}｜${h(1)}`);
}
