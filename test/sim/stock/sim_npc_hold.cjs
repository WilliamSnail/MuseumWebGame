// 有名字的旅客用自己的存款買館內股（決定 0249）的草稿模擬：現在 vs 改了以後。
//   node test/sim/stock/sim_npc_hold.cjs
// 旅客的單照個性下，推價跟館友市價單同壹套（P × e^(股數/depth)、付半個價差），錢從他自己的存款出、賣回自己的存款。
// 看：每天漲跌、離合理價多遠、旅客兩個月賺賠分布、最慘幾位、館友「拉高倒給追漲的旅客」能不能賺。
const heavy = require("../../../tools/dev/heavy.cjs"); heavy.low(); heavy.waitTurn("模擬 sim_npc_hold");
const { load } = require("../../load_shared.cjs");
const NPCS = require("../../../tools/content/world/world_lib.cjs").readNpcs().filter(n => n.budget && n.kind !== "trace");
const BASE = { floor: 150000, dayCap: 200000, dayPct: 0.05, buy: { wild: 0.5, basic: 0.3, careful: 0.2 }, take: { wild: 0.15, basic: 0.1, careful: 0.06 }, cut: { wild: -0.15, basic: -0.08, careful: -0.04 }, idle: 0.05 };
let R = BASE;
// 比幾組賣法：抱得久不久、停損多深
const SETS = { 現在寫的: {}, 抱久: { idle: 0.01, cut: { wild: -0.25, basic: -0.15, careful: -0.08 } }, 抱久又早停利: { idle: 0.01, take: { wild: 0.08, basic: 0.05, careful: 0.03 }, cut: { wild: -0.25, basic: -0.18, careful: -0.12 } } };
const add = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10), DAYS = 60, D0 = "2027-01-04", SLOTS = [16, 32, 48, 64];
function run(mode, seed, pump) {
  const G = load(), C = G.NUM.casino.stockIn, K = C.mkt, h = G.casHouseFix(G.casHouseNew(), D0).house; h.world = 1e11; h.bankroll = 1e10;
  G.whFix(h); G.nwPayday(h, D0, NPCS);
  const ids = G.IN_IDS, ctx = { list: NPCS, counters: null }, sec = "s" + seed, rnd = G.mulberry32(seed * 7919 + 1);
  const T = Object.fromEntries(NPCS.map(n => [n.id, { style: G.npcCasStyle(n), cash: G.nwBal(h, n.id), start: G.nwBal(h, n.id), own: {}, cost: {}, pnl: 0, spent: 0 }]));
  const P = { own: 0, profit: 0 }, moves = [], gaps = [];
  const trade = (H, id, q) => { const M = H.m, p = M.P[id], px = p * Math.exp(q / (2 * K.depth)) * (q > 0 ? 1 + K.half : 1 - K.half); M.P[id] = Math.max(C.floor, p * Math.exp(q / K.depth)); M.inv[id] -= q; if (M.ser[id].length) M.ser[id][M.ser[id].length - 1] = Math.round(M.P[id]); return Math.round(px); };
  G.casInRoll(h, D0, 0, sec, {}, ctx);
  for (let i = 0; i < DAYS; i++) {
    const day = add(D0, i); if (i) G.casInRoll(h, day, 0, sec, {}, ctx);
    const H = G.casInHouseFix(h), t0 = Date.parse(day + "T05:00:00+08:00"), prev = Object.assign({}, H.m.P);
    for (const slot of SLOTS) {
      G.casInAdvance(h, day, t0 + slot * C.step * 60000, sec);
      const mom = id => { const s = H.m.ser[id]; return s.length > 8 ? s[s.length - 1] / s[s.length - 9] - 1 : 0; };
      if (pump && slot === SLOTS[0]) { const id = ids[i % ids.length], q = pump; const px = trade(H, id, q); P.own = q; P.id = id; P.profit -= q * px; }
      if (mode) for (const n of NPCS) {
        const x = T[n.id];
        if (rnd() > 1 / SLOTS.length) continue; // 壹天大約看壹次
        for (const id of ids) if (x.own[id] > 0) { const gain = H.m.P[id] / x.cost[id] - 1; if (gain >= R.take[x.style] || gain <= R.cut[x.style] || rnd() < R.idle) { const q = x.own[id], px = trade(H, id, -q); x.cash += q * px; x.pnl += q * (px - x.cost[id]); x.own[id] = 0; } }
        if (rnd() >= R.buy[x.style] || x.cash <= R.floor) continue;
        const id = x.style === "wild" ? ids.slice().sort((a, b) => mom(b) - mom(a))[0] : x.style === "careful" ? ids.slice().sort((a, b) => H.m.P[a] / H.open[a] - H.m.P[b] / H.open[b])[0] : ids[Math.floor(rnd() * ids.length)];
        const money = Math.min(R.dayCap, (x.cash - R.floor) * R.dayPct), q = Math.floor(money / (H.m.P[id] * (1 + K.half)));
        if (q < 1) continue;
        const px = trade(H, id, q), had = x.own[id] || 0; x.cost[id] = (had * (x.cost[id] || 0) + q * px) / (had + q); x.own[id] = had + q; x.cash -= q * px; x.spent += q * px;
      }
      if (pump && slot === SLOTS[2] && P.own) { P.profit += P.own * trade(H, P.id, -P.own); P.own = 0; }
    }
    G.casInAdvance(h, day, t0 + (C.ticks - 1) * C.step * 60000, sec);
    for (const id of ids) { moves.push(Math.abs(H.m.P[id] / prev[id] - 1)); gaps.push(Math.abs(H.m.P[id] / H.open[id] - 1)); }
  }
  const H = G.casInHouseFix(h), res = NPCS.map(n => { const x = T[n.id], paper = ids.reduce((s, id) => s + (x.own[id] > 0 ? x.own[id] * (H.m.P[id] - x.cost[id]) : 0), 0); return { name: n.name, gain: x.pnl + paper, start: x.start, traded: x.spent > 0 }; });
  return { moves, gaps, res, pump: P.profit };
}
const q = (a, p) => a.slice().sort((x, y) => x - y)[Math.floor((a.length - 1) * p)], avg = a => a.reduce((s, x) => s + x, 0) / a.length, pc = v => (v * 100).toFixed(2) + "%";
const SEEDS = [1, 2, 3, 4, 5, 6];
{ const all = SEEDS.map(s => run(0, s, 0)); const m = all.flatMap(r => r.moves), g = all.flatMap(r => r.gaps); console.log(`現在：每天漲跌平均 ${pc(avg(m))}、95 百分位 ${pc(q(m, 0.95))}｜離合理價 ${pc(avg(g))}／${pc(q(g, 0.95))}`); }
for (const [name, set] of Object.entries(SETS)) {
  R = Object.assign({}, BASE, set);
  const all = SEEDS.map(s => run(1, s, 0)), m = all.flatMap(r => r.moves), g = all.flatMap(r => r.gaps), res = all.flatMap(r => r.res).filter(x => x.traded), gains = res.map(x => x.gain), ratio = res.map(x => x.gain / Math.max(1, x.start));
  console.log(`${name}：漲跌 ${pc(avg(m))}、${pc(q(m, 0.95))}｜離合理價 ${pc(avg(g))}／${pc(q(g, 0.95))}`);
  console.log(`  ${DAYS} 天有買過 ${(res.length / SEEDS.length).toFixed(0)} 位：賺賠中位 ${Math.round(q(gains, 0.5))}、10% ${Math.round(q(gains, 0.1))}、90% ${Math.round(q(gains, 0.9))}、最慘 ${Math.round(q(gains, 0))}（占存款最慘 ${pc(q(ratio, 0))}）、賺的占 ${pc(gains.filter(x => x > 0).length / gains.length)}、全部旅客合計 ${Math.round(gains.reduce((a, b) => a + b, 0) / SEEDS.length)}`);
  for (const size of [500, 2000, 4000]) console.log(`  館友早上拉 ${size} 股、下午倒：比沒有旅客持股時多 ${Math.round(avg(SEEDS.map(s => run(1, s, size).pump - run(0, s, size).pump)))}（${DAYS} 天共）`);
}
