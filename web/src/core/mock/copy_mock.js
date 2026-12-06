// 跟單（casinoCopy，決定 0169）的假伺服器資料：只有 mock_net.js 載入（開發版）。手寫的，形狀照 functions/casino/copy.js 和 shared/casino/copy.js 的 casCopyView。
// 股票清單拿錄下來的 bankHall 改幾支成「開盤中、帳戶裡有持股」。網址 ?mock&copy=none（沒有帶單帳戶、沒跟人）、?mock&copy=rd（跟阿福的那筆贖回中）；不帶＝帶單中、跟了兩位（壹位正在結束）。
// 淨值線：開帳那天 100，照給的最後值走壹條假的彎線
const navOf = (last, days = 24) => Array.from({ length: days }, (_, i) => { const t = i / (days - 1); return [new Date(Date.UTC(2026, 10, 12 + i)).toISOString().slice(0, 10), Math.round((100 + (last - 100) * t + Math.sin(i * 1.3) * 2.2 * Math.sin(Math.PI * t)) * 100) / 100]; });
import { fxMock, holdMock } from "./fx_mock.js";
const PX = { greeneye: 10240, islandforge: 25100, silverapple: 6065, redclaw: 3120, handbrain: 1250 };
const lead = (uid, nick, o) => Object.assign({ uid, nick, eq: 5200000, ret30: 0.084, retAll: 0.213, dd: 0.12, cash: 0.18, followers: 3, spot: [{ id: "greeneye", f: 0.42 }, { id: "islandforge", f: 0.25 }, { id: "silverapple", f: 0.15 }], lev: [],
  tl: [{ d: "2026-11-27", t: 1, id: "greeneye", m: "o", a: "b", n: 120, p: 10100, f: 600 }, { d: "2026-11-28", t: 2, id: "islandforge", m: "o", a: "b", n: 40, p: 24900, f: 500 }, { d: "2026-11-30", t: 3, id: "silverapple", m: "o", a: "lo", n: 300, p: 6000, f: 900, y: "l", v: 2, mk: "us" }] }, o);

export function copyMock(FIX, mode, nope, d) {
  if (d.op !== "list" && d.op !== "lead") return nope; // lead：銀行切到帶單帳戶時拿畫面
  const hallRes = JSON.parse(JSON.stringify(FIX.responses["casino:bankHall"])), S = JSON.parse(JSON.stringify(hallRes.bankHall.stocks));
  const none = mode === "none";
  S.list.forEach(s => {
    if (PX[s.id]) Object.assign(s, { price: PX[s.id], halted: false, chg: 0.012 });
    if (s.market === "tw" && PX[s.id]) Object.assign(s, { twState: "open", intraday: [PX[s.id] * 0.99, PX[s.id] * 1.004, PX[s.id] * 0.996, PX[s.id]] });
    if (s.market === "us" && PX[s.id]) Object.assign(s, { usState: "open", intraday: [PX[s.id] * 1.006, PX[s.id] * 0.995, PX[s.id]] });
    if (s.id === "greeneye") Object.assign(s, { mine: 180, free: 180, frac: 0.25, value: 1845760 });
    if (s.id === "islandforge") Object.assign(s, { mine: 40, free: 40, value: 1004000 });
  });
  S.positions = [{ no: 3, id: "p3", sid: "silverapple", name: "銀蘋果工坊", market: "us", side: "long", lev: 2, qty: 300, n: 300, margin: 900000, entry: 6000, now: 6065, pnl: 19500, ratio: 1.02, liqPx: 4500, liq: 4500, maintPct: 102, stop: null, take: null, openedDay: "2026-11-30", dayTrade: true }];
  holdMock(S);
  const F = fxMock();
  S.fx = Object.assign(F, { positions: F.positions.slice(0, 1), orders: F.orders.slice(0, 1) });
  const myLead = none ? null : { on: true, chips: 1650000, put: 4800000, eq: 5419260, ret30: 0.067, retAll: 0.129, dd: 0.083, hold: [{ id: "greeneye", n: 180.25, value: 1845760 }, { id: "islandforge", n: 40, value: 1004000 }], lev: [{ no: 3, id: "silverapple", side: "long", lev: 2, margin: 900000, eq: 919500 }], tl: [] };
  const follows = none ? [] : [
    { uid: "u-fu", k: 3, real: 2.14, nick: "阿福", eq: 1124000, chips: 212000, put: 1000000, hwm: 1080000, paid: 8000, owe: 3200, stop: 30, end: false, ret: 0.124, hold: [{ id: "greeneye", n: 46.1031, value: 472095 }, { id: "islandforge", n: 11.2, value: 281120 }], lev: [{ no: 1, id: "silverapple", side: "short", lev: 2, margin: 150000, eq: 158785 }] },
    { uid: "u-kk", nick: "老K", eq: 276500, chips: 40000, put: 300000, hwm: 300000, paid: 0, stop: 0, end: true, ret: -0.078, hold: [{ id: "redclaw", n: 75.8, value: 236500 }], lev: [] }];
  const leads = [lead("u-fu", "阿福", {}), lead("u-kk", "老K", { ret30: -0.064, retAll: -0.078, dd: 0.21, cash: 0.05, followers: 1, spot: [{ id: "redclaw", f: 0.86 }, { id: "greeneye", f: 0.09 }], lev: [{ no: 2, id: "greeneye", side: "short", lev: 2, f: 0.1 }] }),
    lead("u-xy", "小雨", { ret30: 0.012, retAll: 0.012, dd: 0.004, cash: 1, followers: 0, spot: [], tl: [] }), lead("u-long", "名字很長很長的那壹位館友", { followers: 12 })];
  const nameIt = x => Object.assign(x, { since: "2026-11-12", nav: navOf(100 * (1 + x.retAll)), spot: x.spot.map(s => Object.assign({ name: s.id }, s)) });
  if (myLead) Object.assign(myLead, { since: "2026-11-12", nav: navOf(112.9) });
  follows.forEach(f => Object.assign(f, { net: f.eq - (f.owe || 0), redeemMax: f.eq - (f.owe || 0), rd: null }));
  if (follows.length) follows[0].redeemMax = 960000; // 有外匯部位時部分贖回上限比市值小
  if (mode === "rd" && follows.length) follows[0].rd = { amt: 300000, left: ["silverapple", "greeneye"] };
  const inCopy = (myLead ? myLead.eq : 0) + follows.reduce((n, x) => n + x.eq, 0); // 淨值要算撥進跟單的錢
  Object.assign(hallRes.bankHall, { copy: inCopy, net: hallRes.bankHall.net + inCopy });
  return Object.assign(hallRes, { leads: leads.map(nameIt), me: "mock-me", myFollowers: none ? 0 : 4, leadStocks: none ? null : S,
    copy: { earn: none ? 0 : 42800, lead: myLead, follows, cfg: { feePct: 10, maxMult: 3, levCap: 5, fxHold: 10, maxFollow: 3, leadMin: 1000000, followMin: 10000, stopPct: 30, minTrade: 100 } } });
}
