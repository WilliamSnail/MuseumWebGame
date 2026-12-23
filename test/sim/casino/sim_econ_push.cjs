// 拚經濟推到外面（12-18，翊文：「這是拚經濟的重點」「防套利少壹點」）：搶先買集團股賺不賺得到。node test/sim/casino/sim_econ_push.cjs [天數，預設 30]
// 用真的程式（casHouseFix 換日 → casEconDaily → wmTick 記 house.mk.e，gsAdvance 股價，gsBuy／gsSell）。民生集團（daily 市場）每天被推 push：
//   全館：push.max（大家都拚得好）；壹個人：push.max ÷ push.full（壹個人往上只推得動這麼多）；沒推：0（對照）。
// 搶先的人：每天收盤前（23:15）買進，隔天 07:00 賣出（SELL=40 改成 15:00）。印每趟平均賺賠（扣價差、手續費）和民生股的漲幅。
const heavy = require("../../../tools/dev/heavy.cjs"); heavy.low(); heavy.waitTurn("模擬 sim_econ_push"); // 低優先、跟別的大量計算排隊
const { load } = require("../../load_shared.cjs");
const days = Math.max(5, +process.argv[2] || 30), SELL = Math.max(1, Math.min(74, +process.env.SELL || 8)); // SELL：隔天第幾格賣（壹格 15 分鐘，8 ＝ 07:00、40 ＝ 15:00）
const add = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
function run(push) {
  const G = load({ __realMoney: true }); G.NUM.casino.grants = []; G.NUM.casino.houseLoan.fix.on = false;
  const start = "2026-11-16", h = G.casHouseFix(G.casHouseNew(), start).house; h.econ = { b: 0, yoy: 14.36 }; h.bankroll = 2e9;
  const w = G.casWalletFix(G.casWalletNew(), start); w.chips = 5e9;
  G.whTick(h, start, {});
  const target = "g-daily", trips = []; let p0 = 0, buyCost = 0;
  for (let d = 0; d < days; d++) {
    const day = add(start, d);
    if (d > 0) { h.econ = { b: 0, yoy: 14.36 }; if (push) h.ecp = { day, v: { daily: push } }; G.casHouseFix(h, day); }
    for (let k = 0; k < 75; k++) {
      const t = Date.parse(day + "T05:00:00+08:00") + k * 900000 + 1000; G.gsAdvance(h, day, t);
      const U = h.gs.u[target]; if (!U) continue;
      if (d === 1 && k === 0) p0 = U.P;
      if (k === SELL && buyCost) { const n = (w.gs && w.gs.h[target]) || 0, c0 = w.chips; if (n && G.gsSell(w, h, target, n, day, t).ok) { trips.push((w.chips - c0 - buyCost) / buyCost); buyCost = 0; } }
      if (k === 73 && d < days - 1) { const c0 = w.chips; if (G.gsBuy(w, h, target, 100000, day, t).ok) buyCost = c0 - w.chips; }
    }
    G.gsSync(w, h);
  }
  const U = h.gs.u[target];
  return { trip: trips.length ? trips.reduce((a, b) => a + b, 0) / trips.length : 0, n: trips.length, up: p0 ? U.P / p0 - 1 : 0, e: h.mk.e.daily, fair: G.gsFair(h, target) };
}
const G = load(), K = G.NUM.casino.econCard.push;
console.log(`拚經濟推到外面：${days} 天，民生集團股（daily 市場）。每天收盤前買、隔天第 ${SELL} 格（05:00 起每格 15 分鐘）賣`);
for (const [name, push] of [["沒推（對照）", 0], ["壹個人推", K.max / K.full], ["全館推", K.max]]) {
  const r = run(push);
  console.log(`${name.padEnd(8, "　")}每天推 ${push.toFixed(3)}：搶先買賣每趟平均 ${(r.trip * 100).toFixed(2)}%（${r.n} 趟）；民生股 ${days} 天 ${(r.up * 100).toFixed(1)}%；拚經濟累積值 ${r.e}`);
}
