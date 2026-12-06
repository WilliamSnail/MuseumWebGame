// 帶單改成併帳基金（做法甲）的模擬（12-06，數值平衡；docs/規劃/經濟/帶單併帳基金規劃.md）
//   node test/sim/stock/sim_copy_pool.cjs
// 價格是假設的分布，不是真實行情。亂數固定，重跑結果一樣。費率讀 NUM。
const { load } = require("../../load_shared.cjs");
const G = load({ __realMoney: true });
const C = G.NUM.casino, S = C.stock;
const pct = (x, d = 2) => (x * 100).toFixed(d) + "%";
const mulberry = a => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const gauss = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

// 進一次、出一次的成本（占金額）。台股：買賣各收手續費，賣出課證交稅；美股現股：只有換匯價差（進出各一次）
const twIn = S.feeOut.tw / 100, twOut = (S.feeOut.tw + S.taxPct) / 100, usSide = C.fxa.spread["USD-TWD"] / 100;
console.log(`進場成本：台股 ${pct(twIn)}、美股 ${pct(usSide)}；出場成本：台股 ${pct(twOut)}、美股 ${pct(usSide)}`);

// ---------- 1. 用舊價申購，只有一部分持股休市（門檻以下的那部分不用等） ----------
//  基金有 w 的部位在休市的市場（用舊價），其他部位已開盤（價是新的）。攻擊者看得到盤後價，跟隔天開盤的相關是 r。
//  每個交易日最多進出一次；預期賺的比進出成本多才出手。一年 250 個交易日，不複利。
function stale(w, sd, r, cost) {
  const rng = mulberry(11), n = 300000;
  let sum = 0, traded = 0;
  for (let i = 0; i < n; i++) {
    const z = gauss(rng), g = sd * (r * z + Math.sqrt(1 - r * r) * gauss(rng)), expect = w * sd * r * z;
    if (expect > cost) { sum += w * g - cost; traded++; }
  }
  return { year: sum / n * 250, freq: traded / n };
}
console.log("\n== 1. 休市部位占基金 w、攻擊者每天進出一次，一年賺幾成（隔夜跳空標準差 1.5%、相關 0.8，最壞的假設）");
console.log("進出成本（含最低進出費）｜w=10%｜w=20%｜w=35%｜w=50%｜w=100%");
for (const cost of [0.0006, 0.001, 0.002, 0.004]) {
  console.log(`${pct(cost)}｜${[0.1, 0.2, 0.35, 0.5, 1].map(w => pct(stale(w, 0.015, 0.8, cost).year, 0)).join("｜")}`);
}

// ---------- 2. 申購、贖回要等多久（只等占基金一成以上的市場） ----------
const WEEK = 7 * 1440;
const sessions = (from, len) => [0, 1, 2, 3, 4].map(d => [d * 1440 + from, d * 1440 + from + len]);
const TW = sessions(540, S.tw.len), US = sessions(1350, 390);
function nextOpen(list, t) {
  let best = Infinity;
  for (const [a, b] of list) for (const o of [-WEEK, 0, WEEK]) { if (t >= a + o && t < b + o) return t; if (a + o >= t) best = Math.min(best, a + o); }
  return best;
}
console.log("\n== 2. 等多久（從週一 00:00 起每分鐘下一單，不算國定假日）");
console.log("要等開盤的市場｜馬上成交｜中位數（小時）｜九成五（小時）｜最久（小時）");
for (const [name, ms] of [["只等台股", [TW]], ["只等美股", [US]], ["兩邊都等", [TW, US]]]) {
  const w = [];
  for (let t = 0; t < WEEK; t++) w.push(Math.max(...ms.map(m => nextOpen(m, t) - t)));
  w.sort((a, b) => a - b);
  const h = i => (w[Math.floor((w.length - 1) * i)] / 60).toFixed(1);
  console.log(`${name}｜${pct(w.filter(x => x === 0).length / w.length, 0)}｜${h(0.5)}｜${h(0.95)}｜${h(1)}`);
}

// ---------- 3. 做高（對單位的槓桿）：現股限定的基金，一晚淨值最多掉多少 ----------
//  基金最多 100% 美股現股。美股 10 年最大的一晚 −39.8%（跟單規劃 8.3）。倍數 k，維持線 forcePct（讀外匯的 forcePct）。
const force = C.fx.forcePct / 100;
console.log("\n== 3. 做高 k 倍：一晚跳空，持有人欠的錢占他的保證金（強平線是保證金剩 " + pct(force, 0) + "）");
console.log("基金持股占淨值｜k｜一晚 −10%｜−25%｜−39.8%｜多久會碰強平線（淨值跌幾 %）");
for (const wt of [1, 0.6]) for (const k of [2, 3, 5]) {
  const loan = g => Math.max(0, k * wt * g - 1);
  console.log(`${pct(wt, 0)}｜${k}｜${[0.1, 0.25, 0.398].map(g => "借 " + pct(loan(g), 0)).join("｜")}｜${pct((1 - force) / (k * wt), 1)}`);
}
console.log("對照：做法乙（現在）3 倍跟單，一晚 −39.8% 借 99%、一晚 −25% 借 25%。");

// ---------- 4. 贖回閘門：一天最多贖回基金的 g，排隊多久清完 ----------
console.log("\n== 4. 贖回閘門（每個定價點最多贖回基金淨值的 g，超過的照申請時間先後排下一次）");
console.log("同時想贖回占基金｜g=20%｜g=25%｜g=33%");
for (const ask of [0.3, 0.5, 0.8, 1]) console.log(`${pct(ask, 0)}｜${[0.2, 0.25, 0.33].map(g => Math.ceil(ask / g - 1e-9)).join("｜")}`);
console.log("（假設剩下的人不再贖回、基金不用再賣到更差的價；每個定價點最多一個。台股加美股的基金一天最多兩個定價點。）");
