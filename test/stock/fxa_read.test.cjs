// 美股改用美金以後，其他讀股價的地方（決定 0177）：node test/stock/fxa_read.test.cjs（npm test 也會跑）
// 館方投資照即時匯率換成籌碼、還款專員跟賣股還債同一個算法、匯率停住不先賣股、世界單位健康值搬家前後接得上、大金額的字、Discord 行情寫即時匯率。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn, off) => { const G = load(); G.casInSecret("測試用的祕密"); G.NUM.casino.grants = []; G.NUM.casino.fxa.on = !off; try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 5).join("\n    ")); } };
const D = "2026-12-04", D2 = "2026-12-05"; // 週五
const ID = "greeneye", RATE = 32;

// 美股美金價 100、匯率 32 的世界。fxUntil：匯率抓到第幾分鐘為止（之後停住）
function world(G, fxUntil) {
  const house = G.casHouseFix(G.casHouseNew(), D).house, H = G.casStockHouseFix(house);
  G.casStockRoll(house, D, {});
  for (const id of G.US_IDS) { H.peg.dir[id] = G.NUM.casino.stock.peg.us; H.px[id] = 100; H.prev[id] = 100; H.hist[D][id] = 100; }
  house.world = 1e11; house.bankroll = 1e9; house.budget = 1e9;
  const us = { day: D, openIdx: 0, closed: false, ser: {}, prevReal: {}, R: {}, stale: {}, lag: {}, days: {}, fx: 31 };
  for (const id of G.US_IDS) { us.ser[id] = [1, 1, 1, 1, 1, 1]; us.prevReal[id] = 100; }
  const t = k => G.usOpenMs(D) + k * 60000 + 1000;
  let fx = null;
  for (let k = 0; k <= 5; k++) { const live = fxUntil == null || k < fxUntil; fx = G.fxDocTick(fx, live ? G.fxFromQuotes({ USDTWD: RATE, USDJPY: 160, EURUSD: 1.08 }, { t: { USDTWD: t(k), USDJPY: t(k), EURUSD: t(k) } }) : null, t(k)); }
  G.casFxApply(house, fx); G.casStockUsApply(house, us, D, t(5));
  return { house, us, fx, t: t(5) };
}
const wallet = (G, chips) => { const w = G.casWalletFix(G.casWalletNew(), D); w.chips = chips; G.casFxaFix(w).mig = D; return w; };
const total = (G, house) => G.casBookTotal(G.casBookSnap([], house, 0, null));

// 開關關著時抓著籌碼價持股的館方，打開開關
function investHouse(G) {
  G.NUM.casino.fxa.on = false;
  const house = G.casHouseFix(G.casHouseNew(), D).house, H = G.casStockHouseFix(house);
  G.casStockRoll(house, D, {});
  for (const id of G.US_IDS) H.px[id] = 100 * RATE;
  H.fx = RATE; house.world = 1e11; house.bankroll = 1e9; house.budget = 5e9;
  G.NUM.casino.invest.stopLossPct = 20; G.NUM.casino.invest.takeProfitPct = 50; // 停損停利現在關著（0），測試打開
  const I = G.casInvestFix(house); I.pool.budget.own[ID] = 100000; I.pool.budget.cost[ID] = 100000 * 100 * RATE;
  G.NUM.casino.fxa.on = true;
  return house;
}
const liveFx = (G, house, rate) => { const t = G.usOpenMs(D) + 1000; G.casFxApply(house, G.fxDocTick(null, G.fxFromQuotes({ USDTWD: rate, USDJPY: 160, EURUSD: 1.08 }, { t: { USDTWD: t, USDJPY: t, EURUSD: t } }), t)); };

T("館方投資：搬家後照即時匯率換成籌碼，不會誤觸停損；買賣照籌碼價、錢守恆", G => {
  const house = investHouse(G); liveFx(G, house, RATE);
  const H = G.casStockHouseFix(house);
  assert.strictEqual(H.px[ID], 100);
  const t0 = total(G, house);
  G.casInvestRun(house, H, D2, "x", 0);
  const I = house.inv, P = I.pool.budget;
  assert.ok(!I.cur.sell["budget:" + ID], "價沒動，不該賣");
  assert.ok(!P.stopUntil && P.pnl === 0);
  const bought = I.cur.buy["budget:" + ID] || 0;
  assert.ok(bought > 0, "有買");
  assert.ok(P.cost[ID] - 100000 * 100 * RATE >= bought * 100 * RATE, "成本記籌碼");
  assert.ok(Math.abs(I.sum.pnl) < Math.abs(P.cost[ID]) * 0.01);
  assert.strictEqual(I.px[ID], 100, "均價和漲跌留美金");
  assert.strictEqual(total(G, house), t0);
  const v = G.casInvestPublic(house, D2), h = v.hold.find(x => x.id === ID);
  assert.strictEqual(h.value, h.n * 100 * RATE);
});
T("館方投資：匯率漲一倍照籌碼停利，付回池子的是籌碼", G => {
  const house = investHouse(G); liveFx(G, house, RATE * 2);
  const budget = house.budget, t0 = total(G, house);
  G.casInvestRun(house, G.casStockHouseFix(house), D2, "x", 0);
  const n = house.inv.cur.sell["budget:" + ID];
  assert.ok(n > 0);
  assert.ok(house.budget - budget > 0);
  assert.strictEqual(total(G, house), t0);
});
T("館方投資：沒有即時匯率，美股不買不賣，其他股照常；快照用上次或顯示匯率", G => {
  const house = investHouse(G);
  G.casStockHouseFix(house);
  const H = G.casStockHouseFix(house); H.px[ID] = 1;
  G.casInvestRun(house, H, D2, "x", 0);
  const I = house.inv, ids = Object.keys(I.cur.buy).concat(Object.keys(I.cur.sell)).map(k => k.split(":")[1]);
  assert.ok(!ids.some(id => G.US_IDS.includes(id)), ids.join());
  assert.ok(ids.length > 0, "非美股照買");
  assert.strictEqual(I.pool.budget.own[ID], 100000);
  assert.strictEqual(G.casInvestPublic(house, D2).hold.find(x => x.id === ID).value, 100000 * RATE);
});
T("館方投資的快照：行情還沒搬家的莊家，先搬家再算，不會把籌碼價再乘匯率", G => {
  const house = investHouse(G); liveFx(G, house, RATE);
  const h = G.casInvestPublic(house, D2).hold.find(x => x.id === ID);
  assert.strictEqual(h.value, 100000 * 100 * RATE);
});

T("還款專員：美股照即時匯率換成籌碼，要賣的股數跟賣股還債一樣", G => {
  const s = world(G), w = wallet(G, -300000);
  G.casStockFix(w).own[ID] = 1000;
  const p = G.casAdvisorPlan(w, s.house, D, s.t), x = p.sells.find(v => v.id === ID);
  assert.strictEqual(x.cur, "USD"); assert.strictEqual(x.px, 100);
  assert.ok(x.n > 90 && x.n < 100, "約 95 股，不是 1000 股：" + x.n);
  const r = G.casSellForDebt(w, s.house, ID, "max", D, s.t);
  assert.ok(r.ok && r.queued, r.reason); assert.strictEqual(r.n, x.n);
  const after = G.casAdvisorPlan(w, s.house, D, s.t);
  assert.ok(!after.sells.some(v => v.cur === "USD"), "上一筆還在換，先不排美股");
});
T("還款專員：沒有即時匯率就不排美股", G => {
  const s = world(G), w = wallet(G, -300000);
  G.casStockFix(w).own[ID] = 1000; G.casFxApply(s.house, null);
  assert.strictEqual(G.casAdvisorPlan(w, s.house, D, s.t).sells.length, 0);
});
T("賣股還債：匯率停住、換回籌碼排不進去，就不先賣股票", G => {
  const s = world(G, 5 - G.NUM.casino.fx.staleMin), w = wallet(G, -300000); // 第 0～5 分鐘：最後 staleMin＋1 分鐘沒有新價（單一分鐘沒新價不算停住，12-07）
  G.casStockFix(w).own[ID] = 1000;
  const r = G.casSellForDebt(w, s.house, ID, "max", D, s.t);
  assert.strictEqual(r.ok, false); assert.strictEqual(r.reason, G.CAS_FXA.stale);
  assert.strictEqual(w.stk.own[ID], 1000); assert.strictEqual(w.fxa.bal.USD, 0); assert.strictEqual(w.fxa.q.length, 0); assert.strictEqual(w.chips, -300000);
});

T("世界單位健康值：搬家以後基準跟著換成美金，真實價沒動就沒有漲跌", G => {
  G.NUM.casino.fxa.on = false;
  const house = G.casHouseFix(G.casHouseNew(), D).house, H = G.casStockHouseFix(house);
  H.fx = RATE;
  const px0 = {}; for (const id of G.STOCK_IDS) px0[id] = 100 * RATE;
  Object.assign(H.px, px0);
  G.whTick(house, "2026-11-30", H.px);
  G.NUM.casino.fxa.on = true; G.casStockHouseFix(house);
  assert.strictEqual(house.stk.px[ID], 100);
  assert.strictEqual(house.wh.base[ID], 100);
  assert.strictEqual(house.mk.p[ID], 100);
  G.whTick(house, "2026-12-07", house.stk.px);
  for (const [u, c] of Object.entries(house.wh.chg)) assert.ok(Math.abs(c) < 1e-9, u + " " + c);
});

T("美金的字：大金額寫完整數字，不縮寫成萬", G => {
  assert.strictEqual(G.fxaUsdText(31240000), "$312,400.00");
  assert.strictEqual(G.fxaUsdText(-123456789), "-$1,234,567.89");
  assert.strictEqual(G.fxaUsdText(5), "$0.05");
});

const usDoc = () => ({ day: "2026-11-25", openIdx: 0, closed: false,
  R: { nightindex: { px: 633.93 }, greeneye: { px: 149.3 }, redclaw: { px: 406.03 }, oldgamestore: { px: 26.97 }, bluefireyard: { px: 37.13 } },
  prevReal: { nightindex: 638.4, greeneye: 155.38, redclaw: 400, oldgamestore: 27.5, bluefireyard: 37.13 } });
const FXDOC = { t: Date.UTC(2026, 10, 25, 10, 16), px: { fx_usdtwd: 31950 }, qt: { fx_usdtwd: Date.UTC(2026, 10, 25, 10, 15) } };
T("Discord 行情：寫即時匯率和抓價時間，沒有早上固定匯率也照發", G => {
  const names = Object.fromEntries(G.OUT_STOCKS.map(s => [s.id, s.name]));
  const close = G.dcUsCloseText(usDoc(), names, G.US_IDS, false, {}, FXDOC);
  assert.ok(close.includes("即時匯率 31.95（台灣 11-25 18:15 的價"), close);
  assert.ok(!close.includes("館內匯率") && close.includes("$633.93"), close);
  const eve = G.dcEveningText({ day: "2026-11-25", usDay: "2026-11-25", us: usDoc(), names, usIds: G.US_IDS, usSyms: {}, fxDoc: FXDOC });
  assert.ok(eve.includes("即時匯率 31.95") && !eve.includes("館內匯率"), eve);
  assert.ok(G.dcUsCloseText(usDoc(), names, G.US_IDS).includes("價格是美元。"));
});
T("開關關著：行情的字照舊、館方投資不多記東西", G => {
  const names = Object.fromEntries(G.OUT_STOCKS.map(s => [s.id, s.name]));
  assert.strictEqual(G.dcUsCloseText(usDoc(), names, G.US_IDS, false, {}, FXDOC), "");
  const t = G.dcUsCloseText(Object.assign(usDoc(), { fx: 31 }), names, G.US_IDS, false, {}, FXDOC);
  assert.ok(t.includes("價格是美元；館內匯率 31。"), t);
  const house = investHouse(G); G.NUM.casino.fxa.on = false; liveFx(G, house, RATE * 2);
  G.casInvestRun(house, G.casStockHouseFix(house), D2, "x", 0);
  assert.ok(!("fxr" in house.inv) && !("lastFxr" in house.inv) && !house.stk.fxaMig);
  assert.strictEqual(house.inv.px[ID], 100 * RATE);
  assert.ok(!house.inv.cur.sell["budget:" + ID]);
}, true);

console.log(`${pass} passed, ${fail} failed（美股改用美金：其他讀價的地方）`);
process.exit(fail ? 1 : 0);
