// 旅客一天看幾次基金（決定 0264）：現在（一次）、甲（三次）、乙（三次＋比較常挑館友基金）比一比。node test/sim/casino/npc_fund_looks_sim.cjs [天數=30] [次數=4]
// 三位經理人各開一檔（2,000 萬、500 萬、100 萬），錢都拿去買股票，一檔一天漲跌自己抽。每 45 分鐘有人進來一次。
const { load } = require("../../load_shared.cjs");
const NPCS = require("../../../tools/content/world/world_lib.cjs").readNpcs().filter(n => n.budget && n.kind !== "trace");
const DAYS = +process.argv[2] || 30, RUNS = +process.argv[3] || 4, DAY = "2027-01-04", PUT = [20000000, 5000000, 1000000];
const add = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const at = (d, tick) => Date.parse(d + "T05:00:00+08:00") + tick * 15 * 60000;
const open = (h, day) => { for (const mk of ["tw", "us"]) Object.assign(h.stk[mk] || (h.stk[mk] = {}), { day, st: "open", stale: {}, idx: 0 }); };
const fmt = n => Math.round(n).toLocaleString("en-US");
const CASES = [["現在（一天一次）", { looks: [[0, 75]] }], ["甲（一天三次）", {}], ["乙（三次＋小心型 3 成、普通型 7 成挑館友）", { member: { careful: 0.3, basic: 0.7, bold: 1, wild: 1 } }]];
function one(seed, cfg) {
  const G = load(); G.setRng(G.mulberry32(seed)); Object.assign(G.NUM.casino.copy.npcFund, cfg);
  const R = G.mulberry32(seed * 7919 + 1), gauss = () => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(2 * Math.PI * R());
  const h = G.casHouseFix(G.casHouseNew(), DAY).house; h.world = 1e11; h.bankroll = 1e10; G.whFix(h); G.casStockRoll(h, DAY, {}); open(h, DAY);
  const W = PUT.map((put, i) => { const w = G.casWalletFix(G.casWalletNew(), DAY); w.chips = 1e8; w.bond = { born: "2026-01-01" }; G.casCopyLeadPut(w, put, DAY, h, at(DAY, 28)); G.casCopyLeadSet(w, true, h, DAY); w.cp.lead.hist = Array.from({ length: 16 }, (_, k) => [add(DAY, k - 16), 1]); return ["L" + i, w]; });
  const total = () => G.casBookTotal(G.casBookSnap(W.map(x => x[1]), h, 0, null));
  const st = { n: 0, amt: 0, out: 0, mf: 0, mfOut: 0, share: PUT.map(() => 0), held: PUT.map(() => 0), perf: 0, leaks: 0, ms: 0, max: 0, calls: 0, both: 0 };
  let prev = {};
  for (let i = 0; i < DAYS; i++) {
    const day = add(DAY, i);
    if (i) { const m = {}; for (const id of G.STOCK_IDS) m[id] = gauss() * 0.02; G.casStockRoll(h, day, m); for (const id of G.STOCK_IDS) h.stk.px[id] = Math.max(0.01, h.stk.px[id] * (1 + m[id])); }
    open(h, day); G.nwPayday(h, day, NPCS);
    for (const [k, [, w]] of W.entries()) { const L = w.cp.lead; if (L.chips > 10000) G.casCopyLeadStock(w, h, "buyAmt", { id: ["islandforge", "handbrain", "bigassembly"][(i + k) % 3], amt: Math.floor(L.chips) }, day, at(day, 0)); }
    const dirs = {};
    for (let tick = 2; tick < 75; tick += 3) {
      const t = at(day, tick), before = total(), a = process.hrtime.bigint();
      G.casNpcFundStep(h, NPCS, day, t, "s" + seed);
      const ms = Number(process.hrtime.bigint() - a) / 1e6; st.ms += ms; st.max = Math.max(st.max, ms); st.calls++;
      for (const [u, w] of W) G.casNpcFundRun(w, u, h, day, t + 1000);
      // 看旅客投入金額的增減（館友基金在 did 裡沒有名字）
      const now = Object.fromEntries(Object.entries(h.npcFund.p).flatMap(([id, r]) => ["mf", "cp"].flatMap(k => Object.entries(r[k]).map(([f, x]) => [id + k + f, x[1]]))));
      for (const key of new Set(Object.keys(prev).concat(Object.keys(now)))) { const d = (now[key] || 0) - (prev[key] || 0); if (!d) continue; const a = dirs[key] || (dirs[key] = {}); if ((d > 0 && (a.up || a.down)) || (d < 0 && a.up)) st.both++; a[d > 0 ? "up" : "down"] = 1; }
      prev = now;
      if (Math.abs(total() - before) > 0.5) st.leaks++;
    }
    for (const [id, l] of Object.entries(h.npcFund.did)) for (const [fid, side] of l) { if (!fid) side > 0 ? st.n++ : st.out++; else side > 0 ? st.mf++ : st.mfOut++; }
    for (const [k, [, w]] of W.entries()) {
      const L = w.cp.lead, held = Object.values(L.npc || {}).reduce((a, x) => a + x.units, 0);
      if (L.npcGate && L.npcGate.day === day) st.amt += L.npcGate.in;
      if (held) { st.share[k] = Math.max(st.share[k], held / L.units); st.held[k] = Math.max(st.held[k], held * G.casCopyNav(L, h)); }
    }
  }
  st.perf = W.reduce((a, [, w]) => a + w.cp.earn, 0);
  return st;
}
console.log(`旅客看盤次數：${DAYS} 天 × ${RUNS} 次\n`);
let bad = 0;
for (const [name, cfg] of CASES) {
  const L = []; for (let s = 1; s <= RUNS; s++) L.push(one(s, cfg));
  const sum = k => L.reduce((a, x) => a + x[k], 0), days = DAYS * RUNS, top = (k, i) => Math.max(...L.map(x => x[k][i]));
  console.log(`${name}`);
  console.log(`  館友基金（全部加起來）一天：申購 ${(sum("n") / days).toFixed(1)} 筆、${fmt(sum("amt") / days)}；贖回 ${(sum("out") / days).toFixed(1)} 筆`);
  console.log(`  館方基金一天：買 ${(sum("mf") / days).toFixed(1)} 筆、賣 ${(sum("mfOut") / days).toFixed(1)} 筆`);
  PUT.forEach((p, i) => console.log(`  ${fmt(p)} 的基金：旅客最多占 ${(top("share", i) * 100).toFixed(1)}%、最多 ${fmt(top("held", i))}`));
  console.log(`  經理人績效費合計（三位、每週）${fmt(sum("perf") / RUNS / DAYS * 7)}；錢對不上 ${sum("leaks")} 次；同一天同一檔又買又賣 ${sum("both")} 次`);
  console.log(`  旅客步驟：平均 ${(sum("ms") / sum("calls")).toFixed(1)} 毫秒、最慢一次 ${Math.max(...L.map(x => x.max)).toFixed(0)} 毫秒`);
  if (sum("leaks") || sum("both")) bad++;
}
process.exit(bad ? 1 : 0);
