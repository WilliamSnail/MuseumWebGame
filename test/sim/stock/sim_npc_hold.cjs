// 有名字的旅客用存款買館內股（決定 0249，規則在 shared/stock/npc_hold.js）：沒有旅客 vs 有旅客。
//   node test/sim/stock/sim_npc_hold.cjs [組名]
// 看：每天漲跌、離合理價多遠、旅客下單那 15 分鐘那壹檔淨推多少、各個性賺賠、館友「拉高倒掉」有沒有比沒旅客時好賺。
const heavy = require("../../../tools/dev/heavy.cjs"); heavy.low(); heavy.waitTurn("模擬 sim_npc_hold");
const { load } = require("../../load_shared.cjs");
const NPCS = require("../../../tools/content/world/world_lib.cjs").readNpcs().filter(n => n.budget && n.kind !== "trace");
const SETS = { 現在寫的: {}, 有錢多買: { dayCap: 1000000 }, 中: { dayCap: 1000000, dayPct: 0.2 }, 大: { dayCap: 3000000, dayPct: 0.4 } };
const add = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10), DAYS = 60, D0 = "2027-01-04", SEEDS = [1, 2, 3, 4];
function run(set, on, seed, pump) {
  const G = load(), C = G.NUM.casino.stockIn, K = C.mkt, h = G.casHouseFix(G.casHouseNew(), D0).house, ctx = { list: NPCS, counters: null }, sec = "s" + seed;
  Object.assign(C.npcHold, set);
  h.world = 1e11; h.bankroll = 1e10; G.whFix(h); G.nwPayday(h, D0, NPCS); G.casInRoll(h, D0, 0, sec, {}, ctx);
  const style = Object.fromEntries(NPCS.map(n => [n.id, G.npcCasStyle(n)])), moves = [], gaps = [], pushes = [], flow = {}, ever = {};
  let profit = 0;
  for (let i = 0; i < DAYS; i++) {
    const day = add(D0, i); if (i) G.casInRoll(h, day, 0, sec, {}, ctx);
    if (i && i % 7 === 0) G.nwPayday(h, day, NPCS);
    const H = G.casInHouseFix(h), prev = Object.assign({}, H.m.P), t0 = Date.parse(day + "T05:00:00+08:00"), pid = G.IN_IDS[i % G.IN_IDS.length];
    let held = 0;
    for (let k = 0; k < C.ticks; k++) {
      const t = t0 + k * C.step * 60000; G.casInAdvance(h, day, t, sec);
      const trade = q => { const Q = G.inImpactQuote(H, pid, t, q); if (!Q.ok) return 0; G.inImpactApply(H, pid, q, Q); profit -= q * Q.px; return q; };
      if (pump && k === 16) held = trade(Math.min(pump, G.inImpactQuote(H, pid, t, pump).ok ? pump : G.inImpactQuote(H, pid, t, pump).maxN));
      if (pump && k === 48 && held) { if (trade(-held)) held = 0; }
      if (!on) continue;
      const before = Object.assign({}, H.m.P), o = G.casNpcHoldStep(h, NPCS, day, t, sec), net = {};
      for (const x of o) { net[x.store] = (net[x.store] || 0) + x.q; const f = flow[x.npc] || (flow[x.npc] = 0); flow[x.npc] = f + (x.q < 0 ? x.amt : -x.amt); if (x.q > 0) ever[x.npc] = 1; }
      for (const st of Object.keys(net)) if (before[st]) pushes.push({ v: Math.abs(H.m.P[st] / before[st] - 1), money: Math.abs(net[st]) * before[st] });
    }
    if (held) { profit += held * H.m.P[pid]; }
    for (const id of G.IN_IDS) { moves.push(Math.abs(H.m.P[id] / prev[id] - 1)); gaps.push(Math.abs(H.m.P[id] / H.open[id] - 1)); }
  }
  const H = G.casInHouseFix(h), res = Object.keys(ever).map(id => { const own = ((h.npcStock || {}).p || {})[id]; return { style: style[id], gain: flow[id] + Object.entries(own ? own.own : {}).reduce((s, [st, v]) => s + v[0] * H.m.P[st], 0) }; });
  return { moves, gaps, pushes, res, profit, price: G.IN_IDS.reduce((a, id) => a + H.m.P[id], 0) / G.IN_IDS.length, depth: K.depth, bytes: JSON.stringify(h.npcStock || {}).length };
}
const q = (a, p) => a.slice().sort((x, y) => x - y)[Math.floor((a.length - 1) * p)], avg = a => a.reduce((s, x) => s + x, 0) / (a.length || 1), pc = v => (v * 100).toFixed(2) + "%", n0 = v => Math.round(v);
const show = (label, all) => { const m = all.flatMap(r => r.moves), g = all.flatMap(r => r.gaps); console.log(`${label}：每天漲跌 ${pc(avg(m))}、95 百分位 ${pc(q(m, 0.95))}｜離合理價 ${pc(avg(g))}／${pc(q(g, 0.95))}`); };
show("沒有旅客", SEEDS.map(s => run({}, false, s, 0)));
for (const [name, set] of Object.entries(SETS)) {
  if (process.argv[2] && name !== process.argv[2]) continue;
  const all = SEEDS.map(s => run(set, true, s, 0)); show(name, all);
  const pu = all.flatMap(r => r.pushes), v = pu.map(x => x.v), money = pu.map(x => x.money), res = all.flatMap(r => r.res);
  console.log(`  旅客有下單的那 15 分鐘那壹檔：淨推平均 ${pc(avg(v))}、中位 ${pc(q(v, 0.5))}、最多 ${pc(Math.max(...v))}｜淨額中位 ${n0(q(money, 0.5))}、最多 ${n0(Math.max(...money))}｜一天 ${(pu.length / SEEDS.length / DAYS).toFixed(1)} 次`);
  console.log(`  館友同樣金額（中位／最多）推 ${pc(Math.exp(q(money, 0.5) / all[0].price / all[0].depth) - 1)}／${pc(Math.exp(Math.max(...money) / all[0].price / all[0].depth) - 1)}（同壹套公式）｜均價 ${n0(all[0].price)}｜持股資料最胖 ${Math.max(...all.map(r => r.bytes))} 位元組`);
  for (const st of ["careful", "basic", "bold", "wild"]) { const x = res.filter(r => r.style === st).map(r => r.gain); if (x.length) console.log(`  ${st} ${(x.length / SEEDS.length).toFixed(0)} 位：中位 ${n0(q(x, 0.5))}、10% ${n0(q(x, 0.1))}、90% ${n0(q(x, 0.9))}、最慘 ${n0(q(x, 0))}、賺的占 ${pc(x.filter(a => a > 0).length / x.length)}`); }
  for (const size of [500, 2000]) console.log(`  館友早上拉 ${size} 股、下午倒：比沒有旅客時多 ${n0(avg(SEEDS.map(s => run(set, true, s, size).profit - run(set, false, s, size).profit)))}（沒旅客時 ${n0(avg(SEEDS.map(s => run(set, false, s, size).profit)))}；${DAYS} 天合計）`);
}
