// 博物館資金長期進出（12-18，翊文：「查清楚再調」，決定 0202）：node test/sim/casino/sim_budget_balance.cjs [天數，預設 180]
// 用真的規則：換日 casHouseFix（裡面 gbDaily：莊家水位上繳、決定 0202 的補回博物館資金）、拚經濟 casEconStart／More／Stop（撥款打折 casEconBudgetPct）。
// 起點照正式站 12-18 的數字（budget-history、house-ledger）：博物館資金 5.25 億、莊家 1.55 億。
// 規則算不出來的當旋鈕（照 11-14～12-18 正式站的日報估的）：
//   HOUSE：莊家除了拚經濟以外，每位館友每天淨賺多少（牌桌、大禮包、借還款…）。正式站 3 位館友約 +260 萬／天 → 每人 87 萬。
//   OTHER：博物館資金除了拚經濟、補回以外，每天淨進出（集團存款利息 −50 萬、任務 −30 萬、NPC 花費 ＋60 萬…）約 −40 萬。
//   RUNS：每人每天拚幾次（上限 3）。玩法：照 sim_econ_card 的「混著玩」（穩卡收在第 2 關、中卡第 3 關、險卡第 2 關，輪流）。
// 印：照舊（不補回、不打折）和新的（決定 0202）兩種，各種人數、莊家賺賠下，第 30／90／180 天的博物館資金、最低、第幾天跌破 5 億／0、撥款平均打幾折、hdep 多了多少。
const heavy = require("../../../tools/dev/heavy.cjs"); heavy.low(); heavy.waitTurn("模擬 sim_budget_balance"); // 低優先、跟別的大量計算排隊
const { load } = require("../../load_shared.cjs");
const days = Math.max(30, +process.argv[2] || 180), HOUSE = +(process.env.HOUSE ?? 870000), OTHER = +(process.env.OTHER ?? -400000), RUNS = Math.min(3, Math.max(1, +(process.env.RUNS ?? 3)));
const add = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
function mulberry32(a) { return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const PLAN = [{ card: 0, stop: 2 }, { card: 1, stop: 3 }, { card: 2, stop: 2 }];
function run(players, housePer, newRule) {
  const G = load({ __realMoney: true }), N = G.NUM.casino; N.grants = []; N.houseLoan.fix.on = false;
  if (!newRule) { N.bankSplit.refillPct = 0; N.econ.tightAt = 0; }
  const D0 = "2026-12-21", rnd = mulberry32(1218 + players), h = G.casHouseFix(G.casHouseNew(), D0).house;
  h.budget = 524654042; h.bankroll = 154797188;
  const ws = []; for (let i = 0; i < players; i++) { const w = G.casWalletFix(G.casWalletNew(), D0); w.chips = 1e9; w.pk = { opened: 1 }; ws.push(w); }
  const out = { at: {}, min: Infinity, below: null, zero: null, paid: 0, full: 0, hdep0: (h.gb && h.gb.hdep) || 0 };
  for (let d = 0; d < days; d++) {
    const day = add(D0, d); if (d > 0) G.casHouseFix(h, day);
    h.budget += OTHER;
    ws.forEach((w, i) => {
      for (let k = 0; k < RUNS; k++) {
        const p = PLAN[(i + k + d) % PLAN.length], r = G.casEconStart(w, h, day, "u" + i, p.card, null, rnd);
        if (!r.ok || !r.win) continue;
        let st = 1, ok = true; while (st < p.stop) { const m = G.casEconMore(w, h, day, "u" + i, rnd); if (!m.ok || !m.win) { ok = false; break; } st++; }
        if (ok && w.ec.run) { const before = h.budget, x = G.casEconStop(w, h, day, "u" + i, rnd); if (x.ok) { out.paid += before - h.budget; out.full += x.tight ? Math.round(x.amount * 100 / x.tight) : x.frozen ? Math.round(x.amount * 100 / N.econ.freezeKeep) : x.amount; } }
      }
      const n = Math.round(housePer); if (n) { G.casHouseMove(h, "bj", n); w.chips -= n; }
    });
    out.min = Math.min(out.min, h.budget);
    if (out.below === null && h.budget < 500000000) out.below = d + 1;
    if (out.zero === null && h.budget <= 0) out.zero = d + 1;
    if ([29, 89, 179, 364].includes(d)) out.at[d + 1] = h.budget;
  }
  out.end = h.budget; out.hdep = ((h.gb && h.gb.hdep) || 0) - out.hdep0; out.pct = out.full ? Math.round(out.paid * 100 / out.full) : 100;
  return out;
}
const M = n => (n / 1e8).toFixed(2) + " 億";
console.log(`博物館資金長期進出：${days} 天，起點 5.25 億。每人每天拚 ${RUNS} 次（混著玩）；博物館資金其他每天 ${OTHER / 1e4} 萬`);
console.log("規則　　莊家其他每人每天　人數　第 30 天　　第 90 天　　第 180 天　　最低　　　破 5 億　　破 0　　撥款平均　hdep 多了");
for (const housePer of [HOUSE, 0, -1500000]) for (const players of [3, 5, 10]) for (const newRule of [false, true]) {
  const o = run(players, housePer, newRule), at = k => (o.at[k] == null ? "—" : M(o.at[k])).padEnd(10);
  console.log(`${newRule ? "新（0202）" : "照舊　　　"}${String(housePer / 1e4).padStart(6)} 萬　　${String(players).padStart(3)}　${at(30)}${at(90)}${at(180)}${M(o.min).padEnd(10)}${(o.below ? "第 " + o.below + " 天" : "沒有").padEnd(9)}${(o.zero ? "第 " + o.zero + " 天" : "沒有").padEnd(8)}${String(o.pct).padStart(4)}%　　${M(o.hdep)}`);
}
