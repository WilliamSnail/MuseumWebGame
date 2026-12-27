// 槓桿留倉（docs/規劃/經濟/槓桿留倉規劃.md，翊文 12-04）：node test/stock/stock_hold.test.cjs（npm test 也會跑）
// 留倉單不收盤平倉、每晚收過夜費（週末 3 晚）、跳空用第壹個價、賠超過保證金記成借款、除息調進場價、館內股不能留倉、帳都對得上
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { if (process.env.ONLY && !name.includes(process.env.ONLY)) return; const G = load(); G.NUM.casino.fxm.closeOld = false; G.NUM.casino.grants = []; G.NUM.casino.stockLev.levByCredit = [[0, 3]]; try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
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

T("留倉：收盤不平倉；隔天收壹晚過夜費（做多：借的錢 × interestPct ＋ 部位 × holdPct）；帳對得上", G => {
  const s = fresh(G), op = G.casBookOpening(snap(G, s)), P = { days: { [D0]: [1000, 1000] }, today: D0, idx: 0 };
  const r = G.casLevOpen(s.w, s.h, { id: TW, side: "long", lev: 2, qty: 100, hold: true }, D0, at(D0, 9), src(P));
  assert.ok(r.ok, r.reason); assert.strictEqual(r.pos.hold, true);
  P.idx = 1; G.casLevSweep(s.w, s.h, D0, at(D0, 14), src(Object.assign({}, P, { open: false })));
  assert.strictEqual(s.w.lev.pos.length, 1, "收盤了還在");
  const D1 = addDay(D0, 1); P.days[D1] = [1010, 1020]; P.today = D1; P.idx = 0;
  const c0 = s.w.chips; G.casLevSweep(s.w, s.h, D1, at(D1, 9), src(P));
  const want = Math.ceil((100 * 1000 - 50000) * G.NUM.casino.stockLev.byMk.tw.interestPct / 100 + 100 * 1000 * G.NUM.casino.stock.holdPct / 100); // 做多：借的錢的利息＋部位的持有成本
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
  G.NUM.casino.stock.liqSkip = 9; // 這裡測跳空結算本身；跳超過 25% 當天不平的規矩在 stock_ratio.test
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
T("除息：做多進場價減稅後股利、停損停利減全額", G => {
  const s = fresh(G), P = { days: { [D0]: [1000] }, today: D0, idx: 0 };
  const r = G.casLevOpen(s.w, s.h, { id: TW, side: "long", lev: 2, qty: 100, hold: true, stop: 900 }, D0, at(D0, 9), src(P));
  assert.ok(r.ok, r.reason);
  const D1 = addDay(D0, 1), H = G.casStockHouseFix(s.h); H.div.ev.push({ key: "div|" + TW + "|" + D1, id: TW, kind: "div", ex: D1, amt: 50, r: 0 });
  const v = G.casStockDivPx(H, TW, 50);
  P.days[D1] = [1000 - v]; P.today = D1; G.casLevSweep(s.w, s.h, D1, at(D1, 9), src(P));
  const vn = Math.round(v * (1 - G.casStockDivTaxPct(TW) / 100) * 100) / 100, p = s.w.lev.pos[0];
  assert.ok(p, "沒被停損"); assert.strictEqual(p.entry, Math.round((1000 - vn) * 100) / 100, "做多只減稅後股利"); assert.strictEqual(p.stop, 900 - v, "停損減全額");
});
T("台股留倉單平倉課 0.3% 證交稅；美股留倉開、平多收 0.05%；跳空借款沒還不能開新的留倉", G => {
  const s = fresh(G), P = { days: { [D0]: [1000] }, today: D0, idx: 0 };
  const r = G.casLevOpen(s.w, s.h, { id: TW, side: "long", lev: 2, qty: 100, hold: true }, D0, at(D0, 9), src(P)); assert.ok(r.ok);
  const c = G.casLevClose(s.w, s.h, r.pos.no, D0, at(D0, 10), src(P)); assert.ok(c.ok, c.reason); assert.strictEqual(c.tax, Math.ceil(100 * 1000 * 0.3 / 100));
  // 美股改用美金打開：自己的美股槓桿用美金開，費用的單位是美元
  G.NUM.casino.fxa.on = true; G.casFxApply(s.h, { days: {}, day: D0, idx: 0, px: { fx_usdtwd: 32000 } });
  { const cents = 100000000, chips = G.fxaChips(cents, 32); G.fxaGet(s.w, s.h, "USD", cents, "swapIn", chips); G.casWorldIn(s.w, s.h, "fxaIn", chips); }
  const US = "greeneye", r1 = G.casLevOpen(s.w, s.h, { id: US, side: "long", lev: 2, qty: 100, pay: "usd" }, D0, at(D0, 22), src(P)), r2 = G.casLevOpen(s.w, s.h, { id: US, side: "long", lev: 2, qty: 100, hold: true, pay: "usd" }, D0, at(D0, 22), src(P));
  assert.ok(r1.ok && r2.ok); assert.strictEqual(r2.pos.fee - r1.pos.fee, Math.ceil(100 * 1000 * 100 * 0.05 / 100), "美股留倉多收 0.05%（美分）");
  s.w.loan.list.push({ id: 99, amt: 1000, owe: 1100, day: D0, due: addDay(D0, 7), gap: 1 });
  const r3 = G.casLevOpen(s.w, s.h, { id: TW, side: "long", lev: 2, qty: 10, hold: true }, D0, at(D0, 12), src(P)); assert.ok(!r3.ok); assert.strictEqual(r3.reason, G.CAS_STOCK_LEV.gapDebt);
  const r4 = G.casLevOpen(s.w, s.h, { id: TW, side: "long", lev: 2, qty: 10 }, D0, at(D0, 12), src(P)); assert.ok(r4.ok, "當沖照樣能開：" + r4.reason);
});
T("台幣兩對週壹台北 09:00 前不成交（翊文 12-04）", G => {
  const M = "2026-12-07", doc = { days: { [M]: { ser: { fx_usdtwd: Array.from({ length: 300 }, (_, i) => 32000 + i), fx_eurusd: Array.from({ length: 300 }, (_, i) => 10800 + i) }, gap: {} } } };
  assert.strictEqual(G.fxNextReal(doc, "fx_usdtwd", M, 10).idx, G.FX_MON_TWD_IDX, "等到 09:00");
  assert.strictEqual(G.fxNextReal(doc, "fx_eurusd", M, 10).idx, 11, "歐元／美元照常");
  assert.strictEqual(G.fxNextReal(doc, "fx_usdtwd", "2026-12-08", 10), null);
});
T("跳空借款的記號讀錢包後還在（12-05 實測：casLoanFix 洗掉了，擋不住）；過夜費寫一句提示", G => {
  G.NUM.casino.stock.liqSkip = 9; // 這裡測跳空結算本身；跳超過 25% 當天不平的規矩在 stock_ratio.test
  const s = fresh(G), P = { days: { [D0]: [1000] }, today: D0, idx: 0 };
  assert.ok(G.casLevOpen(s.w, s.h, { id: TW, side: "long", lev: 3, qty: 300, hold: true }, D0, at(D0, 9), src(P)).ok);
  assert.ok(G.casLevOpen(s.w, s.h, { id: TW, side: "short", lev: 2, qty: 10, hold: true }, D0, at(D0, 9), src(P)).ok);
  const D1 = addDay(D0, 1); P.days[D1] = [500]; P.today = D1; G.casLevSweep(s.w, s.h, D1, at(D1, 9), src(P));
  assert.ok(s.w.lev.notes.some(x => x.includes("過夜 1 晚")), s.w.lev.notes.join("｜"));
  const w = G.casWalletFix(JSON.parse(JSON.stringify(s.w)), D1);
  assert.ok(w.loan.list.some(x => x.gap), "記號還在");
  const r = G.casLevOpen(w, s.h, { id: TW, side: "long", lev: 2, qty: 10, hold: true }, D1, at(D1, 9), src(P));
  assert.strictEqual(r.reason, G.CAS_STOCK_LEV.gapDebt);
  assert.strictEqual(G.casFxOpen(w, s.h, { id: "fx_eurusd", side: "long", lev: 5, margin: 10000, hold: true }, D1, at(D1, 9), { now: () => ({ px: 10800, idx: 0, open: true, cv: 0.003 }), path: () => [] }).reason, G.CAS_STOCK_LEV.gapDebt, "外匯排隊時就擋");
});
T("跟單小錢包的跳空借款掛到主人名下，主人和帶單帳戶都開不了新留倉（12-05 實測：留在小錢包沒人看得到、停跟就消失）", G => {
  G.NUM.casino.stock.liqSkip = 9; // 這裡測跳空結算本身
  const s = fresh(G), op = G.casBookOpening(snap(G, s)), P = { days: { [D0]: [1000] }, today: D0, idx: 0 };
  const L = G.casCopyFix(s.w); L.lead = { chips: 0, on: false }; G.casCopyFix(s.w); s.w.chips -= 2000000; s.w.cp.lead.chips = 2000000;
  assert.ok(G.casCopyLeadOpen(s.w, s.h, { id: TW, side: "long", lev: 3, qty: 300, hold: true }, D0, at(D0, 9), src(P)).ok);
  const D1 = addDay(D0, 1); P.days[D1] = [500]; P.today = D1;
  G.casLevSweep(s.w.cp.lead, s.h, D1, at(D1, 9), src(P)); G.casCopyTouch(s.w, s.h, D1, at(D1, 9));
  assert.ok(!s.w.cp.lead.loan, "小錢包不留借款");
  assert.ok(s.w.loan.list.some(x => x.gap), "掛到主人名下");
  assert.strictEqual(G.casCopyLeadOpen(s.w, s.h, { id: TW, side: "long", lev: 2, qty: 10, hold: true }, D1, at(D1, 9), src(P)).reason, G.CAS_STOCK_LEV.gapDebt);
  assert.strictEqual(G.casBookGap(snap(G, s), op), 0);
});
T("壹天淨賺上限：停利落在兩個日子、交錯結算，每天各算壹本，不能換壹次歸零壹次（12-05 數值平衡）；今天的帳不會被補算以前的日子洗掉", G => {
  G.NUM.casino.stockLev.profitCap = 30000; G.NUM.casino.stockLev.stepPct = 0;
  const s = fresh(G), op = G.casBookOpening(snap(G, s)), D1 = addDay(D0, 1), D2 = addDay(D0, 2), P = { days: { [D0]: [1000] }, today: D0, idx: 0 };
  for (let i = 0; i < 6; i++) assert.ok(G.casLevOpen(s.w, s.h, { id: TW, side: "long", lev: 2, qty: 400, hold: true, take: i % 2 ? 1200 : 1050 }, D0, at(D0, 9), src(P)).ok);
  assert.ok(G.casLevOpen(s.w, s.h, { id: TW, side: "long", lev: 2, qty: 400, hold: true }, D0, at(D0, 9), src(P)).ok);
  P.days[D1] = [1100]; P.days[D2] = [1300]; P.today = D2;
  const out = G.casLevSweep(s.w, s.h, D2, at(D2, 9), src(P));
  assert.strictEqual(out.length, 6);
  assert.strictEqual(out.reduce((a, r) => a + r.pnl, 0), 60000, "兩個觸發日，各壹個上限");
  assert.strictEqual(G.casStockLevView(s.w, s.h, D2, at(D2, 9), src(P)).netToday, 30000);
  // 今天（D2）的上限用完了：剩下那筆今天平，壹毛都不給
  const no = s.w.lev.pos[0].no, c = G.casLevClose(s.w, s.h, no, D2, at(D2, 9), src(P));
  assert.ok(c.ok); assert.strictEqual(c.pnl, 0);
  assert.strictEqual(G.casBookGap(snap(G, s), op), 0);
  const D3 = addDay(D0, 3); G.casLevSweep(s.w, s.h, D3, at(D3, 9), src(P));
  assert.strictEqual(s.w.lev.netOld, undefined, "舊日子的帳用不到了就丟掉");
});
T("換日後、開盤前存過檔：那天第一個價（開盤跳空）照樣檢查強平和停損", G => {
  G.NUM.casino.stock.liqSkip = 9; // 這裡測跳空結算本身
  for (const [stop, gap] of [[null, 500], [900, 880]]) { // 跳到強平線下；跳到停損下
    const s = fresh(G), P = { days: { [D0]: [1000] }, today: D0, idx: 0 };
    assert.ok(G.casLevOpen(s.w, s.h, { id: TW, side: "long", lev: 3, qty: 300, hold: true, stop }, D0, at(D0, 9), src(P)).ok);
    const D1 = addDay(D0, 1); P.days[D1] = []; P.today = D1; P.open = false;
    G.casLevSweep(s.w, s.h, D1, at(D1, 7), src(P)); // 換日，還沒開盤
    G.casLevFix(s.w, D1); // 存檔再讀回來
    P.days[D1] = [gap, 1000]; P.open = true; P.idx = 1;
    const out = G.casLevSweep(s.w, s.h, D1, at(D1, 10), src(P));
    assert.strictEqual(s.w.lev.pos.length, 0, "開盤第一個價就該平掉"); assert.strictEqual(out[0].px, gap);
  }
});
console.log(`casino_stock_hold.test：${pass} 過，${fail} 沒過`);
process.exit(fail ? 1 : 0);
