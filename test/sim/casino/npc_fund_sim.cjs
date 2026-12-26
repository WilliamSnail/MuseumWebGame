// 旅客用存款買基金（決定 0250）的模擬：node test/sim/casino/npc_fund_sim.cjs [天數=60] [次數=8]
//  每種打法同一組行情跑兩次（有旅客／沒旅客），差額就是經理人（和他的幫手）因為旅客多拿或少拿的。
const { load } = require("../../load_shared.cjs");
const NPCS = require("../../../tools/content/world/world_lib.cjs").readNpcs().filter(n => n.budget && n.kind !== "trace");
const DAYS = +process.argv[2] || 60, RUNS = +process.argv[3] || 8, DAY = "2027-01-04";
const add = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const at = (d, tick) => Date.parse(d + "T05:00:00+08:00") + tick * 15 * 60000;
const open = (h, day) => { for (const mk of ["tw", "us"]) Object.assign(h.stk[mk] || (h.stk[mk] = {}), { day, st: "open", stale: {}, idx: 0 }); };
const fmt = n => Math.round(n).toLocaleString("en-US");

// opt：travelers、put 開場撥進、vol 每天漲跌標準差、drift、toggle 每隔幾天關掉再開、members 館友數
function one(seed, opt) {
  const G = load(); G.setRng(G.mulberry32(seed));
  const R = G.mulberry32(seed * 7919 + 1), gauss = () => Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(2 * Math.PI * R());
  const h = G.casHouseFix(G.casHouseNew(), DAY).house; h.world = 1e11; h.bankroll = 1e10; G.whFix(h);
  G.casStockRoll(h, DAY, {}); open(h, DAY);
  const mk = () => { const w = G.casWalletFix(G.casWalletNew(), DAY); w.chips = 1e8; w.bond = { born: "2026-01-01" }; return w; };
  const lw = mk(), helper = mk(), lw2 = opt.pair ? mk() : null;
  if (process.env.MEMBER) G.NUM.casino.copy.npcFund.member = JSON.parse(process.env.MEMBER); // 量乙案用
  if (!opt.travelers) G.NUM.casino.copy.npcFund.on = false;
  if (opt.rich) Object.assign(G.NUM.casino.copy.npcFund, { dayCap: 1000000, maxFunds: 6 }); // 旅客占很高的情況：正常數值推不到九成，放大旅客的存款和一次買的量
  const noon = at(DAY, 28);
  G.casCopyLeadPut(lw, opt.put, DAY, h, noon); G.casCopyLeadSet(lw, true, h, DAY);
  lw.cp.lead.hist = Array.from({ length: 16 }, (_, i) => [add(DAY, i - 16), 1]);
  if (lw2) { G.casCopyLeadPut(lw2, opt.put, DAY, h, noon); G.casCopyLeadSet(lw2, true, h, DAY); lw2.cp.lead.hist = lw.cp.lead.hist.slice(); }
  const leads = lw2 ? [["L1", lw], ["L2", lw2]] : [["L1", lw]];
  const total = () => G.casBookTotal(G.casBookSnap([helper].concat(leads.map(x => x[1])), h, 0, null));
  // 旅客手上的錢：存款＋館方基金＋館友基金
  const travel = () => Object.values(h.npcw.bal).reduce((a, x) => a + x, 0)
    + Object.values((h.npcFund && h.npcFund.p) || {}).reduce((a, p) => a + Object.entries(p.mf || {}).reduce((b, [id, v]) => b + v[0] * G.casMfNav(h, id), 0), 0)
    + leads.reduce((a, [, w]) => a + Object.values(w.cp.lead.npc || {}).reduce((b, x) => b + x.units * G.casCopyNav(w.cp.lead, h), 0), 0);
  const start = total(), ids = ["islandforge", "handbrain", "bigassembly"];
  let perfWeek = [], earn0 = 0, leaks = 0, maxShare = 0, bytes = 0, ms = 0, calls = 0, bought = 0;
  const worth = w => w.chips + G.casCopyWorth(w, h) + (w.cp && w.cp.u ? Object.entries(w.cp.u).reduce((a, [, u]) => a + u.units * G.casCopyNav(lw.cp.lead, h) + (u.q || []).reduce((b, o) => b + (o.k === "sub" ? o.amt : 0), 0), 0) : 0);
  const all = () => worth(lw) + worth(helper) + (lw2 ? worth(lw2) : 0), w0 = all(), earn2 = [0];
  if (opt.helper) { const snap = G.casCopySnap(lw, h, "甲", DAY); G.casFundSub(helper, "L1", snap, { amt: opt.helper, ack: true }, DAY, noon); G.casFundRun(helper, lw, "L1", h, DAY, noon + 1000); }
  for (let i = 0; i < DAYS; i++) {
    const day = add(DAY, i);
    if (i) { const moves = {}; for (const id of G.STOCK_IDS) moves[id] = (opt.drift || 0) + gauss() * opt.vol; G.casStockRoll(h, day, moves); for (const id of G.STOCK_IDS) h.stk.px[id] = Math.max(0.01, h.stk.px[id] * (1 + moves[id])); }
    open(h, day);
    G.nwPayday(h, day, NPCS);
    if (opt.rich) for (const id of Object.keys(h.npcw.bal)) h.npcw.bal[id] = Math.max(h.npcw.bal[id], 100000000);
    // 一正一反：每天一檔 +20%、另一檔 -20%（直接改現金，只為了看旅客的績效費被抽多少）
    if (lw2 && i) { const up = R() < 0.5 ? 0.2 : -0.2; lw.cp.lead.chips = Math.round(lw.cp.lead.chips * (1 + up)); lw2.cp.lead.chips = Math.round(lw2.cp.lead.chips * (1 - up)); }
    // 經理人：現金都拿去買（第一支是固定的那支）
    const L = lw.cp.lead;
    if (opt.invest && L.chips > 10000) G.casCopyLeadStock(lw, h, "buyAmt", { id: ids[i % 3], amt: Math.floor(L.chips * opt.invest) }, day, at(day, 28));
    if (opt.toggle && i % opt.toggle === opt.toggle - 1) G.casNpcFundSet(lw, false, day);
    else if (opt.toggle) G.casNpcFundSet(lw, true, day);
    for (const tick of [30, 50, 74]) {
      const t = at(day, tick), before = total();
      const a = process.hrtime.bigint();
      G.casNpcFundStep(h, NPCS, day, t, "s" + seed);
      if (opt.travelers) for (const [u, w] of leads) G.casNpcFundRun(w, u, h, day, t + 1000);
      ms += Number(process.hrtime.bigint() - a) / 1e6; calls++;
      if (Math.abs(total() - before) > 0.5) leaks++;
    }
    const held = Object.values((lw.cp.lead && lw.cp.lead.npc) || {}).reduce((a, x) => a + x.units, 0);
    if (held) { maxShare = Math.max(maxShare, held / lw.cp.lead.units); bought = Math.max(bought, held * G.casCopyNav(lw.cp.lead, h)); }
    if (i % 7 === 6) { perfWeek.push(lw.cp.earn - earn0); earn0 = lw.cp.earn; if (lw2) { perfWeek.push(lw2.cp.earn - earn2[0]); earn2[0] = lw2.cp.earn; } }
  }
  if (h.npcFund) bytes = JSON.stringify(h.npcFund).length;
  return { travel: travel(), gain: all() - w0, perfWeek, leaks, maxShare, bytes, ms: ms / calls, bought, walletBytes: JSON.stringify(lw.cp.lead.npc || {}).length };
}

const CASES = [
  ["經理人照常（2,000 萬的基金，有漲有跌）", { put: 20000000, invest: 1, vol: 0.02 }],
  ["同上，一路大漲", { put: 20000000, invest: 1, vol: 0.02, drift: 0.02 }],
  ["高波動", { put: 20000000, invest: 1, vol: 0.06 }],
  ["經理人加幫手（幫手買 500 萬）", { put: 10000000, helper: 5000000, invest: 1, vol: 0.02 }],
  ["反覆關掉再開（每 8 天），加幫手", { put: 10000000, helper: 5000000, invest: 0, vol: 0.02, toggle: 8 }],
  ["全部現金，加幫手", { put: 10000000, helper: 5000000, invest: 0, vol: 0.02 }],
  ["小基金 100 萬", { put: 1000000, invest: 1, vol: 0.02 }],
  ["兩人一正一反（各 500 萬，每天 ±20%）", { pair: true, put: 5000000, invest: 0, vol: 0.02 }],
  ["兩人一正一反，旅客占很高（各 100 萬）", { rich: true, pair: true, put: 1000000, invest: 0, vol: 0.02 }],
  ["旅客占很高：100 萬的基金加幫手 50 萬", { rich: true, put: 1000000, helper: 500000, invest: 1, vol: 0.02 }],
  ["旅客占很高、反覆關掉再開（開 30 天、關 1 天），加幫手", { rich: true, put: 1000000, helper: 500000, invest: 0, vol: 0.02, toggle: 31 }],
  ["旅客占很高、反覆關掉再開（每 8 天），加幫手", { rich: true, put: 1000000, helper: 500000, invest: 0, vol: 0.02, toggle: 8 }],
];
console.log(`旅客買基金模擬：${DAYS} 天 × ${RUNS} 次\n`);
let bad = 0;
for (const [name, opt] of CASES.filter(c => !process.argv[4] || c[0].includes(process.argv[4]))) {
  const diff = [], fees = [], shares = [], lost = [], st = { leaks: 0, bytes: 0, ms: 0, bought: 0, wb: 0 };
  for (let s = 1; s <= RUNS; s++) {
    const a = one(s, Object.assign({ travelers: true }, opt)), b = one(s, Object.assign({ travelers: false }, opt));
    diff.push(a.gain - b.gain); lost.push(1 - a.travel / b.travel); fees.push(...a.perfWeek); shares.push(a.maxShare);
    st.leaks += a.leaks + b.leaks; st.bytes = Math.max(st.bytes, a.bytes); st.ms += a.ms / RUNS; st.bought = Math.max(st.bought, a.bought); st.wb = Math.max(st.wb, a.walletBytes);
  }
  const mean = l => l.reduce((x, y) => x + y, 0) / l.length;
  console.log(`${name}\n  經理人（加幫手）因為旅客多拿：每週平均 ${fmt(mean(diff) / DAYS * 7)}、最多的一次 ${fmt(Math.max(...diff) / DAYS * 7)}`);
  console.log(`  績效費：每週平均 ${fmt(mean(fees))}、最多 ${fmt(Math.max(...fees))}；旅客最多占 ${(Math.max(...shares) * 100).toFixed(1)}%、最多 ${fmt(st.bought)}`);
  console.log(`  錢對不上 ${st.leaks} 次；莊家多 ${fmt(st.bytes)} 位元組、經理人錢包多 ${fmt(st.wb)}；旅客步驟一次 ${st.ms.toFixed(1)} 毫秒`);
  console.log(`  旅客的錢（存款＋基金）比不買基金少：平均 ${(mean(lost) * 100).toFixed(2)}%、最多 ${(Math.max(...lost) * 100).toFixed(2)}%`);
  if (st.leaks) bad++;
}
process.exit(bad ? 1 : 0);
