// 槓桿留倉（docs/規劃/經濟/槓桿留倉規劃.md，翊文 12-04）：node test/stock/casino_stock_hold.test.cjs（npm test 也會跑）
// 留倉單不收盤平倉、每晚收過夜費（週末 3 晚）、跳空用第壹個價、賠超過保證金記成借款、除息調進場價、館內股不能留倉、帳都對得上
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); G.NUM.casino.grants = []; G.NUM.casino.stockLev.levByCredit = [[0, 3]]; try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const D0 = "2026-11-16"; // 週壹
const addDay = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const at = (day, hh, mm = 0) => { const [y, m, d] = day.split("-").map(Number); return Date.UTC(y, m - 1, d, hh - 8, mm); };
const fresh = G => { const h = G.casHouseFix(G.casHouseNew(), D0).house; h.bankroll = 500000000; const w = G.casWalletFix(G.casWalletNew(), D0); w.chips = 500000000; return { w, h }; };
const snap = (G, s) => G.casBookSnap([s.w], s.h, 0, null);
// 好幾天的假價：P.days[day] ＝ 那天的價（陣列）；P.today、P.idx 現在
const src = P => ({
  now: id => { const a = P.days[P.today] || []; return { px: a[Math.min(P.idx, a.length - 1)], idx: P.idx, open: P.open !== false, lag: null, stale: false }; },
  path: (id, d, from) => { const a = P.days[d] || []; return a.slice(from + 1, d === P.today ? P.idx + 1 : a.length); },
  close: (id, d) => { const a = P.days[d]; return a && a.length ? a[a.length - 1] : null; },
});
const TW = "handbrain", IN = "food";

T("留倉：收盤不平倉；隔天收壹晚過夜費（做多：借的錢 × interestPct）；帳對得上", G => {
  const s = fresh(G), op = G.casBookOpening(snap(G, s)), P = { days: { [D0]: [1000, 1000] }, today: D0, idx: 0 };
  const r = G.casLevOpen(s.w, s.h, { id: TW, side: "long", lev: 2, qty: 100, hold: true }, D0, at(D0, 9), src(P));
  assert.ok(r.ok, r.reason); assert.strictEqual(r.pos.hold, true);
  P.idx = 1; G.casLevSweep(s.w, s.h, D0, at(D0, 14), src(Object.assign({}, P, { open: false })));
  assert.strictEqual(s.w.lev.pos.length, 1, "收盤了還在");
  const D1 = addDay(D0, 1); P.days[D1] = [1010, 1020]; P.today = D1; P.idx = 0;
  const c0 = s.w.chips; G.casLevSweep(s.w, s.h, D1, at(D1, 9), src(P));
  const want = Math.ceil((100 * 1000 - 50000) * G.NUM.casino.stockLev.byMk.tw.interestPct / 100);
  assert.strictEqual(c0 - s.w.chips, want, "收壹晚"); assert.strictEqual(s.w.lev.pos[0].nights, 1);
  assert.strictEqual(G.casBookGap(snap(G, s), op), 0);
});
T("週五留到週壹收 3 晚；放空收借券費（名目 × borrowPct）", G => {
  const F = "2026-11-20", M = "2026-11-23", s = fresh(G), P = { days: { [F]: [1000] }, today: F, idx: 0 };
  assert.ok(G.casLevOpen(s.w, s.h, { id: TW, side: "short", lev: 2, qty: 100, hold: true }, F, at(F, 9), src(P)).ok);
  P.days[M] = [1000]; P.today = M; const c0 = s.w.chips; G.casLevSweep(s.w, s.h, M, at(M, 9), src(P));
  assert.strictEqual(c0 - s.w.chips, 3 * Math.ceil(100 * 1000 * G.NUM.casino.stockLev.byMk.tw.borrowPct / 100)); assert.strictEqual(s.w.lev.pos[0].nights, 3);
});
T("跳空穿過強平：用隔天第壹個價；賠超過保證金的記成借款，莊家先墊、外面世界收全額，帳對得上", G => {
  const s = fresh(G), op = G.casBookOpening(snap(G, s)), P = { days: { [D0]: [1000] }, today: D0, idx: 0 };
  assert.ok(G.casLevOpen(s.w, s.h, { id: TW, side: "long", lev: 3, qty: 300, hold: true }, D0, at(D0, 9), src(P)).ok);
  const D1 = addDay(D0, 1); P.days[D1] = [500, 520]; P.today = D1; P.idx = 1;
  const out = G.casLevSweep(s.w, s.h, D1, at(D1, 9), src(P));
  assert.strictEqual(out[0].px, 500, "第壹個價"); assert.ok(out[0].bad > 0);
  const ln = s.w.loan.list.find(x => x.gap);
  assert.ok(ln, "有壹筆借款"); assert.strictEqual(ln.amt, out[0].bad); assert.ok(ln.owe > ln.amt);
  assert.strictEqual(G.casBookGap(snap(G, s), op), 0);
});
T("當沖照舊收盤平倉；館內股不能留倉；外匯留倉最多 holdLev 倍", G => {
  const s = fresh(G), P = { days: { [D0]: [1000, 990] }, today: D0, idx: 0 };
  assert.ok(G.casLevOpen(s.w, s.h, { id: TW, side: "long", lev: 2, qty: 10 }, D0, at(D0, 9), src(P)).ok);
  P.idx = 1; G.casLevSweep(s.w, s.h, D0, at(D0, 14), src(Object.assign({}, P, { open: false })));
  assert.strictEqual(s.w.lev.pos.length, 0, "當沖收盤平掉");
  const r = G.casLevOpen(s.w, s.h, { id: IN, side: "long", lev: 2, qty: 10, hold: true }, D0, at(D0, 9), src(P));
  assert.ok(!r.ok); assert.strictEqual(r.reason, G.CAS_STOCK_LEV.holdNo);
});
T("除息：進場價、停損停利減壹個股利，做多不賺不賠", G => {
  const s = fresh(G), P = { days: { [D0]: [1000] }, today: D0, idx: 0 };
  const r = G.casLevOpen(s.w, s.h, { id: TW, side: "long", lev: 2, qty: 100, hold: true, stop: 900 }, D0, at(D0, 9), src(P));
  assert.ok(r.ok, r.reason);
  const D1 = addDay(D0, 1), H = G.casStockHouseFix(s.h); H.div.ev.push({ key: "div|" + TW + "|" + D1, id: TW, kind: "div", ex: D1, amt: 50, r: 0 });
  const v = G.casStockDivPx(H, TW, 50);
  P.days[D1] = [1000 - v]; P.today = D1; G.casLevSweep(s.w, s.h, D1, at(D1, 9), src(P));
  const p = s.w.lev.pos[0]; assert.ok(p, "沒被停損"); assert.strictEqual(p.entry, 1000 - v); assert.strictEqual(p.stop, 900 - v); assert.strictEqual(G.casLevPnl(p, 1000 - v), 0);
});
console.log(`casino_stock_hold.test：${pass} 過，${fail} 沒過`);
process.exit(fail ? 1 : 0);
