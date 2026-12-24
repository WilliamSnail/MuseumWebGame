// 館方基金的成本跟自己買同樣那幾支比（12-24 數值平衡：「來回 0.2% 合不合理」）。node test/sim/bank/sim_mf.cjs
// 兩邊拿的是同樣的股票、同樣的價，差別只在成本，所以直接用 NUM 算，不用抽隨機。沒算股息（自己拿的才有）。
const { load } = require("../../load_shared.cjs");
const { NUM } = load();
const S = NUM.casino.stock, M = NUM.casino.mf, fx = NUM.casino.fxa.spread["USD-TWD"];
const pct = x => x.toFixed(3) + "%";
for (const mk of ["us", "tw"]) {
  const self = d => 2 * S.feeOut[mk] + (mk === "us" ? 2 * fx + S.taxUs : S.taxPct) + S.holdPct * d, fund = M.inPct + M.outPct;
  console.log(mk === "us" ? "美股基金（三檔）" : "台股基金（一檔）", `｜館方基金來回 ${pct(fund)}，不收持有成本`);
  for (const d of [0, 1, 5, 7, 30, 90, 365]) console.log(`  拿 ${String(d).padStart(3)} 天：自己買 ${pct(self(d))}｜館方基金 ${pct(fund)}｜基金${fund < self(d) ? "便宜" : "貴"} ${pct(Math.abs(self(d) - fund))}`);
}
