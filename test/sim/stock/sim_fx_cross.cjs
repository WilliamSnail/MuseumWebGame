// 外匯槓桿「丙」（外幣當保證金、賺賠留在報價幣，Interactive Brokers／Saxo 那種）的模擬（12-06，數值平衡；docs/規劃/經濟/外匯槓桿用外幣規劃.md 第九節）
//   node test/sim/stock/sim_fx_cross.cjs
// 丙還沒有寫進遊戲：這裡照規劃算。價差、上限、強平線讀 NUM。波動是假設的（尖尾，t 分布 4 個自由度），不是真實行情。亂數固定。
const { load } = require("../../load_shared.cjs");
const G = load({ __realMoney: true });
const C = G.NUM.casino, FX = C.fx, FXA = C.fxa, LV = C.stockLev;
const fmt = n => Math.round(n).toLocaleString("en-US");
const pct = (x, d = 1) => (x * 100).toFixed(d) + "%";
const mulberry = a => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const gauss = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const t4 = r => { const z = gauss(r); let c = 0; for (let i = 0; i < 4; i++) { const g = gauss(r); c += g * g; } return z / Math.sqrt(c / 4) / Math.SQRT2; }; // 變異數 1 的 t(4)
const quant = (a, q) => { const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(q * s.length))]; };
// 日波動（對台幣，假設）：美元 0.30%、日圓 0.55%、歐元 0.50%
const SD = { USD: 0.003, JPY: 0.0055, EUR: 0.005 };

// 1. 打幾折才蓋得住
console.log("== 1. 外幣對台幣的一次變動（尖尾假設），打折要蓋住多大");
console.log("持有期｜幣｜日波動｜最多跌（99%）｜最多跌（99.9%）｜最多跌（99.99%）｜跌超過 5%｜跌超過 10%");
for (const days of [1, 3, 5]) for (const id of ["USD", "JPY", "EUR"]) {
  const rng = mulberry(7 + days), n = 400000, a = [];
  for (let i = 0; i < n; i++) { let s = 0; for (let d = 0; d < days; d++) s += SD[id] * t4(rng); a.push(-s); }
  const over = x => a.filter(v => v >= x).length / n;
  console.log(`${days} 天｜${id}｜${pct(SD[id], 2)}｜${pct(quant(a, 0.99), 2)}｜${pct(quant(a, 0.999), 2)}｜${pct(quant(a, 0.9999), 2)}｜${pct(over(0.05), 3)}｜${pct(over(0.1), 4)}`);
}
console.log("（週五收盤到週一開盤約 3 天；強平每分鐘看，所以保證金的匯率最多只能偷跑「等價格再動」那一段）");

// 2. 孤立保證金（現在）和全帳戶保證金（丙）：跳空賠過頭，誰欠錢
console.log("\n== 2. 一晚跳空：現在每筆各算（孤立）和丙的全帳戶算（交叉），欠多少（占保證金總和）");
console.log("開幾筆｜倍數｜多留的擔保品｜相關｜孤立：欠錢機率｜孤立：平均欠｜交叉：欠錢機率｜交叉：平均欠｜交叉：全帳戶剩的錢低於強平線的機率");
const PAIR_SD = [0.0030, 0.0055, 0.0045, 0.0050]; // 美元／台幣、日圓／台幣、歐元／美元、美元／日圓（日波動，對報價幣）
function night(n, lev, free, rho, gapMult, seed, same) {
  const rng = mulberry(seed), N = 100000, M = 1, K = n * M * (1 + free); // 擔保品總值（已打折後）
  let isoN = 0, isoSum = 0, crN = 0, crSum = 0, zeroN = 0;
  for (let i = 0; i < N; i++) {
    const common = t4(rng); let iso = 0, pnl = 0;
    for (let j = 0; j < n; j++) {
      const sd = PAIR_SD[j % 4] * gapMult, r = sd * (Math.sqrt(rho) * common + Math.sqrt(1 - rho) * t4(rng)), sign = same ? 1 : j % 2 ? -1 : 1;
      const p = sign * r * lev * M; pnl += p; iso += Math.max(0, -p - M); // 孤立：每筆賠超過自己的保證金才欠
    }
    const eq = K + pnl; // 交叉：全部擔保品加全部賺賠
    if (iso > 0) { isoN++; isoSum += iso; }
    if (eq < 0) { crN++; crSum += -eq; }
    if (eq < 0.3 * n * M) zeroN++;
  }
  return { isoN: isoN / N, iso: isoSum / Math.max(1, isoN) / (n * M), crN: crN / N, cr: crSum / Math.max(1, crN) / (n * M), low: zeroN / N };
}
for (const [n, lev, free, rho, gm, same] of [[1, 50, 0, 0.3, 1], [3, 50, 0, 0.3, 1], [3, 50, 0.5, 0.3, 1], [3, 50, 0, 0.6, 1], [3, 10, 0, 0.3, 3], [4, 10, 1, 0.3, 3], [4, 20, 0.5, 0.3, 3], [3, 50, 0, 0.6, 1, true], [3, 50, 0.5, 0.6, 1, true], [4, 20, 0.5, 0.6, 3, true]]) {
  const r = night(n, lev, free, rho, gm, 31 + n + lev, same);
  console.log(`${n}｜${lev}｜${pct(free, 0)}｜${rho}${gm > 1 ? "，週末 3 天" : ""}${same ? "，全同方向" : "，多空各半"}｜${pct(r.isoN, 2)}｜${pct(r.iso, 0)}｜${pct(r.crN, 2)}｜${pct(r.cr, 0)}｜${pct(r.low, 2)}`);
}
console.log("（交叉：全部擔保品加全部賺賠；孤立：一筆一筆各算。最後一欄是「全帳戶剩的錢低於強平線（總保證金的 " + FX.forcePct + "%）」的機率）");

// 3. 保證金的幣和部位的幣同方向：兩邊一起賠
console.log("\n== 3. 擔保品是美金，同時做多美元／台幣：強平距離（匯率動幾 % 強平）");
console.log("倍數｜擔保品幣｜孤立（現在，保證金是籌碼）｜擔保品跟部位同幣｜擔保品是日圓（不同幣）");
const keep = FX.forcePct / 100;
for (const lev of [1, 5, 10, 20, 50]) {
  const iso = (1 - keep) / lev, same = (1 - keep) / (lev + 1 * 0.9), diff = (1 - keep) / lev; // 同幣：部位賠 lev×d，擔保品（打九折後的值）也跟著賠 d
  console.log(`${lev}｜美金｜${pct(iso, 2)}｜${pct(same, 2)}（近 ${pct(1 - same / iso, 1)}）｜${pct(diff, 2)}（日圓和美元大致獨立）`);
}

// 4. 外幣上限：丙裡的外幣算不算
console.log("\n== 4. 外幣持有上限（籌碼值）：保證金帳戶裡的外幣算不算進去");
console.log("信用｜外幣持有上限｜外匯保證金總和上限｜不算進去：外幣最多放多少｜算進去：外幣最多放多少");
for (const lv of [0, 10]) {
  const k = 1 + LV.stepPct * lv / 100, cap = FXA.capLimit * k, pos = FX.posLimit * k;
  if (!(cap > 0)) { console.log(`${lv} 級｜不設上限（決定 0189，capLimit 0）｜${fmt(pos)}｜不設上限｜不設上限`); continue; }
  console.log(`${lv} 級｜${fmt(cap)}｜${fmt(pos)}｜${fmt(cap + pos / 0.9)}（外資帳戶 ${fmt(cap)} ＋ 保證金帳戶 ${fmt(pos / 0.9)}）｜${fmt(cap)}`);
}

// 5. 負餘額：賠的幣不夠
console.log("\n== 5. 賺賠留在報價幣：賠到那個幣的餘額是負的，放著要不要收費");
console.log("例：歐元／美元賠了 100 萬美金等值，美金餘額 0，擔保品是籌碼。放著這個負的美金，等於放空美金。");
const NIGHT = FX.nightPct / 100;
for (const days of [1, 7, 30]) console.log(`放 ${days} 天｜放空同樣金額的美元／台幣要付的過夜費 ${pct(NIGHT * days, 3)}｜負餘額不收費的話省下這些，等於免費的放空美金｜建議負餘額照同樣的費率收`);
