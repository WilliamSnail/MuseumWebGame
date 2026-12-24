// 槓桿模擬（sim_us_lev、sim_tw_lev）用的規則：全部讀遊戲的 NUM.casino.stockLev，不在模擬裡另外寫數字
const { load } = require("../../load_shared.cjs");
const G = load(), C = G.NUM.casino.stockLev;
const LEV = 5; // 模擬用最高倍
// mk："tw" 或 "us"。notion 是部位 ÷ 本金（＝倍數）；利息只算借來的部分（做多），放空算整個部位
function rules(mk) {
  const r = G.casLevRates(mk === "tw" ? G.TW_IDS[0] : G.US_IDS[0]);
  const costOf = (lev, dir) => 2 * r.fee + r.tax + (dir > 0 ? (lev - 1) / lev * r.interest : r.borrow); // 算部位的比例
  const margin = G.casLevPosLimit(0), top = G.casLevPosLimit(C.credit.maxLevel) / margin;
  return { ...r, costOf, FORCE: C.forcePct / 100, MARGIN: margin, POS: margin * LEV, PCAP: G.casLevProfitCap(0), TOP: top, LEV };
}
// 一天裡挑不重疊的機會（本金全下，同一時間只能開一個部位）：照淨賺由大到小挑
function pickDay(a) {
  const pick = [];
  for (const o of [...a].sort((x, y) => y.gain - x.gain)) { if (o.gain <= 0) break; if (pick.some(p => p.m < o.m + o.len && o.m < p.m + p.len)) continue; pick.push(o); }
  return pick;
}
module.exports = { rules, pickDay };
