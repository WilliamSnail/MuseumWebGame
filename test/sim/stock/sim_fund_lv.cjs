// 基金做高和放空基金的亂打模擬（決定 0197）：隨機漲跌、隨機申贖、開平倉、經理人進出，每一步都對帳。
//  node test/sim/stock/sim_fund_lv.cjs [場數] [每場步數]
//  另外算兩個漏洞：①靠一直申贖抬淨值幫做高的人賺；②經理人把基金交易掉、同夥放空（兩個人合起來不能賺）。
const heavy = require("../../../tools/dev/heavy.cjs"); heavy.low(); heavy.waitTurn("模擬 sim_fund_lv"); // 低優先、跟別的大量計算排隊
const path = require("path");
const { load } = require(path.join(__dirname, "../../load_shared.cjs"));
const N = +process.argv[2] || 10, STEPS = +process.argv[3] || 120;
const A = "greeneye", D0 = "2026-11-30";
let seed = 7;
const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const G = load(); G.NUM.casino.grants = []; G.NUM.casino.fxa.on = false; G.NUM.casino.copy.fund.lv.on = true;
const dayAdd = n => new Date(Date.UTC(2026, 10, 30 + n)).toISOString().slice(0, 10);
const t = m => Date.UTC(2026, 10, 30, 14, 0) + m * 60000;
function world() {
  const house = G.casHouseFix(G.casHouseNew(), D0).house; G.casStockHouseFix(house);
  house.stk.px[A] = 10000; house.stk.us = { day: D0, st: "open" }; house.stk.tw = { day: D0, st: "open" };
  const mk = () => { const w = G.casWalletFix(G.casWalletNew(), D0); w.chips = 100000000; w.bond = Object.assign(w.bond || {}, { born: "2026-11-01" }); G.casLevFix(w, D0); w.lev.cr.pts = 100; return w; };
  const lead = mk(), h1 = mk(), h2 = mk();
  G.casCopyLeadPut(lead, 4000000, D0, house); G.casCopyLeadSet(lead, true, house, D0);
  G.casStockBuyAmt(lead.cp.lead, house, A, 3000000, D0, null, { pay: "twd" });
  return { house, lead, h1, h2 };
}
const stat = { open: 0, liq: 0, gap: 0, close: 0, bad: 0, errors: 0 };
for (let g = 0; g < N; g++) {
  const s = world(), L = () => s.lead.cp.lead;
  const total = () => G.casBookTotal(G.casBookSnap([s.lead, s.h1, s.h2], s.house, 0, null));
  const t0 = total();
  let day = D0, dn = 0, m = 0;
  for (let i = 0; i < STEPS; i++) {
    m += 1 + Math.floor(rnd() * 5);
    if (rnd() < 0.03) { day = dayAdd(++dn); s.house.stk.us.day = day; s.house.stk.tw.day = day; }
    const jump = rnd() < 0.02 ? 0.25 : 0.015;
    s.house.stk.px[A] = Math.max(500, Math.round(s.house.stk.px[A] * (1 + (rnd() * 2 - 1) * jump)));
    const w = rnd() < 0.5 ? s.h1 : s.h2, id = w === s.h1 ? "H1" : "H2", x = rnd();
    const snap = () => G.casCopySnap(s.lead, s.house, "x", day);
    if (x < 0.25) { const r = G.casFundLvOpen(w, "L1", snap(), { uid: id, side: rnd() < 0.5 ? "long" : "short", lev: 1 + Math.floor(rnd() * 3), margin: 10000 + Math.floor(rnd() * 800000) }, s.house, L(), day, t(m)); if (r.ok) stat.open++; }
    else if (x < 0.35 && w.cp && w.cp.lv && w.cp.lv.L1 && w.cp.lv.L1.pos.length) G.casFundLvClose(w, "L1", w.cp.lv.L1.pos[0].no, t(m));
    else if (x < 0.45) G.casFundSub(w, "L1", snap(), { amt: 10000 + Math.floor(rnd() * 2000000), ack: true, stop: 0 }, day, t(m));
    else if (x < 0.52) G.casFundRed(w, "L1", { all: true }, G.casCopyNav(L(), s.house), t(m));
    else if (x < 0.56) G.casCopyLeadTake(s.lead, Math.floor(rnd() * 500000), day, s.house);
    else if (x < 0.6) G.casCopyLeadPut(s.lead, Math.floor(rnd() * 500000), day, s.house);
    G.casFundRun(w, s.lead, "L1", s.house, day, t(m));
    const before = w.loan && w.loan.list ? w.loan.list.length : 0;
    const had = JSON.stringify((w.cp && w.cp.lv) || {});
    G.casFundLvRun(w, s.lead, "L1", id, s.house, day, t(m));
    if (w.loan && w.loan.list.length > before) stat.gap++;
    for (const n of (w.stk && w.stk.notes) || []) { if (n.includes("強制平倉")) stat.liq++; }
    if (w.stk) w.stk.notes = [];
    void had;
    const d = total() - t0;
    if (Math.abs(d) > 0) { stat.bad++; if (stat.bad < 4) console.log("帳差", d, "場", g, "步", i, "動作", x.toFixed(2)); break; }
    if (L() && L().units - L().ext < -1e-3) { stat.errors++; break; }
  }
}
console.log(`亂打 ${N} 場 × ${STEPS} 步：下單 ${stat.open}、強平 ${stat.liq}、跳空記借款 ${stat.gap}；帳對不上 ${stat.bad} 場、經理人單位變負 ${stat.errors} 場`);

// 漏洞①：做高放好之後，另一個人一直申購、贖回，幫做高的人賺不賺得到
{
  const s = world(), L = s.lead.cp.lead;
  const money = () => s.h1.chips + s.h2.chips + s.lead.chips + G.casCopyEquity(L, s.house) * (1 - L.ext / L.units) + (s.h2.cp && s.h2.cp.u && s.h2.cp.u.L1 ? s.h2.cp.u.L1.units * G.casCopyNav(L, s.house) : 0);
  const before = money();
  G.casFundLvOpen(s.h1, "L1", G.casCopySnap(s.lead, s.house, "x", D0), { uid: "H1", side: "long", lev: 3, margin: 1000000 }, s.house, L, D0, t(0));
  G.casFundLvRun(s.h1, s.lead, "L1", "H1", s.house, D0, t(1));
  let m = 2;
  for (let i = 0; i < 20; i++) {
    G.casFundSub(s.h2, "L1", G.casCopySnap(s.lead, s.house, "x", D0), { amt: 3000000, ack: true, stop: 0 }, D0, t(m)); G.casFundRun(s.h2, s.lead, "L1", s.house, D0, t(++m));
    G.casFundRed(s.h2, "L1", { all: true }, G.casCopyNav(L, s.house), t(++m)); G.casFundRun(s.h2, s.lead, "L1", s.house, D0, t(++m));
  }
  G.casFundLvClose(s.h1, "L1", s.h1.cp.lv.L1.pos[0].no, t(++m)); G.casFundLvRun(s.h1, s.lead, "L1", "H1", s.house, D0, t(++m));
  console.log(`漏洞①（申贖抬價）：三個人合起來 ${Math.round(money() - before)} 籌碼（要 ≤ 0）`);
  if (money() - before > 0) process.exitCode = 1;
}
// 漏洞②：經理人亂買賣把基金磨掉、同夥放空
{
  const s = world(), L = s.lead.cp.lead;
  const money = () => s.h1.chips + s.lead.chips + G.casCopyEquity(L, s.house);
  const before = money();
  G.casFundLvOpen(s.h1, "L1", G.casCopySnap(s.lead, s.house, "x", D0), { uid: "H1", side: "short", lev: 3, margin: 1300000 }, s.house, L, D0, t(0));
  G.casFundLvRun(s.h1, s.lead, "L1", "H1", s.house, D0, t(1));
  for (let i = 0; i < 100; i++) { G.casStockSellAmt(L, s.house, A, "max", D0, null, { back: true }); G.casStockBuyAmt(L, s.house, A, Math.floor(L.chips * 0.99), D0, null, { pay: "twd" }); }
  const p = s.h1.cp.lv && s.h1.cp.lv.L1 && s.h1.cp.lv.L1.pos[0];
  if (p) G.casFundLvClose(s.h1, "L1", p.no, t(2));
  G.casFundLvRun(s.h1, s.lead, "L1", "H1", s.house, D0, t(3));
  console.log(`漏洞②（磨淨值＋放空）：經理人和同夥合起來 ${Math.round(money() - before)} 籌碼（要 ≤ 0）`);
  if (money() - before > 0) process.exitCode = 1;
}
if (stat.bad || stat.errors) process.exitCode = 1;
