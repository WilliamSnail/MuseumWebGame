// 投資首頁的開發用假資料（只給 debug_boot.js 的 #bank:首頁[:狀況] 用，不進正式版）。
// 狀況：（空）正常、新帳號、欠錢、保證金、無經濟、無歷史、大數字、負淨值、基金。每種都跟翊文講過要照過圖（12-20 交接）。
import { fakeBankHall } from "./bank_demo.js";

const DAYS = n => { const out = []; for (let i = n - 1; i >= 0; i--) out.push(new Date(Date.UTC(2026, 11, 20 - i)).toISOString().slice(0, 10)); return out; };
const walk = (days, from, to, skip, seed) => { let a = seed; const f = days.length - 1; return days.map((d, i) => { a = (a * 9301 + 49297) % 233280; const base = from + (to - from) * (i / f), wob = (a / 233280 - 0.5) * (to - from) * 0.16; return { d, v: i === f ? to : Math.round(base + wob * (i === 0 ? 0 : 1)) }; }).filter((x, i) => i === 0 || i === f || !skip.includes(i)); };
const series = (s, n) => Array.from({ length: n }, (_, i) => Math.round((s + Math.sin(i / 3) * s * 0.01 + i * s * 0.0004) * 100) / 100);

export function homeDemo(kind) {
  const v = fakeBankHall(); v.demo = false;
  const list = v.stocks.list;
  list.push({ id: "bigindex", name: "全城指數", line: "指數", market: "tw", price: 20482.5, chg: 0.0082, hist: series(20000, 7), intraday: series(20300, 40), intradayFrom: 0, mine: 0, kind: "out", halted: false },
    { id: "nightindex", name: "夜光指數", line: "指數", market: "us", price: 8741.2, chg: -0.0031, hist: series(8800, 7), intraday: [], intradayFrom: 0, mine: 0, kind: "out", halted: true, usState: "pre" });
  list.forEach(s => { if (s.mine > 0) s.mine *= 100; });
  v.stocks.total = 83250000; v.stocks.credit = { level: 4, pts: 21, name: "老主顧", next: 4, maxLev: 5, posUsed: 4000000, posLimit: 50000000 };
  v.cash = 12703859; v.save = Object.assign({}, v.save, { save: 6000000, terms: [{ id: "t1", amt: 3000000, days: 7, pct: 0.03, due: "12-24", int: 90000, left: 4 }] });
  v.bonds = { issue: v.bonds.issue, held: [{ id: "b1", amt: 699801, int: 6000, due: "12-22" }], iou: 0, window: null, state: "健康" };
  v.lockedChips = 300000; v.copy = 28375806; v.fxa = { total: 4000000 }; v.usdMargin = 0; v.levMargin = 0; v.gsValue = 0;
  v.loan = Object.assign({}, v.loan, { list: [], limit: 45000000, left: 45000000 }); v.stocks.margin = null; v.debt = { owed: 0, neg: 0, loans: 0, can: true };
  v.fxm = { on: true, danger: "ok", ratio: 1.83, free: 2190000, equity: 4000000, im: 2000000, forceAt: 600000, positions: [{ id: 1 }], orders: [{ no: 1 }] };
  v.cashflow = { since: "2026-12-13", list: [{ t: Date.UTC(2026, 11, 19, 21, 0), d: 1, k: "tickets", i: 1240000, o: 0, n: 1 }] };
  const hist = walk(DAYS(33), 112000000, 142553660, [4, 5, 13, 14, 15], 7).map(x => ({ d: x.d, n: x.v })); hist[hist.length - 2].n = 140880000; hist[hist.length - 1].n = 0; /* 最後壹筆下面補成現在的淨值 */
  v.netHist = hist;
  v.econ.gdp = 10876032; v.econ.growth = 0.002; v.econ.idx = 0.08; v.econ.hist = walk(DAYS(30), 9200000, 10876032, [8, 9, 20], 3).map(x => ({ d: x.d, gdp: x.v }));
  v.today.people = { npc: 20, crowd: 774 };
  const net = () => { const t = v.save.terms.reduce((n, x) => n + x.amt, 0), b = v.bonds ? v.bonds.held.reduce((n, x) => n + x.amt, 0) : 0, owe = v.loan.list.reduce((n, x) => n + x.owe, 0); return v.cash + v.save.save + t + b + v.stocks.total + v.copy + (v.fxa ? v.fxa.total : 0) + v.lockedChips + (v.gsValue || 0) - owe; };
  v.net = net(); hist[hist.length - 1].n = v.net;
  if (kind === "新帳號") {
    Object.assign(v, { cash: 0, copy: 0, fxa: null, fxm: null, lockedChips: 0, bonds: null, cashflow: { since: "2026-12-20", list: [] }, netHist: undefined });
    v.save = Object.assign({}, v.save, { save: 0, terms: [] }); v.stocks.total = 0; v.stocks.orders = []; v.stocks.credit = Object.assign({}, v.stocks.credit, { level: 0 });
    list.forEach(s => { s.mine = 0; }); v.net = 0;
  } else if (kind === "欠錢") {
    v.cash = 1200000; v.save = Object.assign({}, v.save, { save: 0, terms: [] }); v.bonds = null; v.copy = 0; v.fxa = null; v.fxm = null; v.stocks.total = 3000000; v.lockedChips = 0;
    v.loan = Object.assign({}, v.loan, { list: [{ id: "l1", amt: 6000000, owe: 6600000, day: "12-12", due: "12-21", dueIso: "2026-12-21", today: false, from: "莊家" }, { id: "l2", amt: 2000000, owe: 2200000, day: "12-15", due: "12-26", dueIso: "2026-12-26", today: false, from: "莊家" }], left: 37000000 });
    v.net = net(); v.netHist = walk(DAYS(33), 9000000, v.net, [4, 5, 13, 14, 15], 5).map(x => ({ d: x.d, n: x.v }));
  } else if (kind === "很多到期") {
    v.bonds.held = [1, 2, 3, 4, 5, 6, 7, 8].map(i => ({ id: "b" + i, amt: 100000, int: 900, due: "12-21" }));
    v.loan = Object.assign({}, v.loan, { list: [1, 2, 3].map(i => ({ id: "l" + i, amt: 500000, owe: 550000, day: "12-12", due: "12-21", dueIso: i < 3 ? "2026-12-20" : "2026-12-22", today: i < 3, from: "莊家" })) });
  } else if (kind === "保證金") {
    v.fxm = Object.assign({}, v.fxm, { danger: "warn", ratio: 0.42, free: 0 });
  } else if (kind === "無經濟") {
    v.econ = null;
  } else if (kind === "無歷史") {
    v.netHist = undefined; v.econ.hist = undefined;
  } else if (kind === "壹筆") {
    v.netHist = [{ d: "2026-12-20", n: v.net }];
  } else if (kind === "大數字") {
    v.cash = 1234567890; v.stocks.total = 8765432100; v.copy = 2345678901; v.net = net(); v.netHist = hist.map(x => ({ d: x.d, n: Math.round(x.n * 90) })); v.netHist[v.netHist.length - 1].n = v.net;
  } else if (kind === "負淨值") {
    v.cash = 200000; v.save = Object.assign({}, v.save, { save: 0, terms: [] }); v.bonds = null; v.copy = 0; v.fxa = null; v.stocks.total = 1000000; v.lockedChips = 0;
    v.loan = Object.assign({}, v.loan, { list: [{ id: "l1", amt: 12000000, owe: 13200000, day: "12-01", due: "12-19", dueIso: "2026-12-19", today: false, from: "莊家" }] });
    v.net = net(); v.netHist = walk(DAYS(33), -3000000, v.net, [4, 5, 13, 14, 15], 9).map(x => ({ d: x.d, n: x.v }));
  }
  return v;
}
