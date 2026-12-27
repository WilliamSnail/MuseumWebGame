// 股價比例對不上就先停那支：node test/stock/stock_ratio.test.cjs（npm test 也會跑）
// 新的前收對不上我們記的上一個收盤（股數合併、除權資料還沒到）：那支不收價、不能買賣、持股的錢不變。平常大漲大跌不停。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); G.NUM.casino.grants = []; try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const D1 = "2026-11-16", D2 = "2026-11-17", D3 = "2026-11-18", D4 = "2026-11-19", ID = "handbrain";
const at = (day, idx) => Date.parse(day + "T09:00:00+08:00") + idx * 60000;
// 一個交易日：開盤一分鐘。px、prev 是真實價；回傳 doc
function open(G, doc, day, px, prev, info) {
  doc = G.twDocRoll(doc, day, 5);
  assert.ok(G.twApply(doc, G.twNeed(doc, 0), 0, { [ID]: { open: px, prev, px, lag: 0 }, islandforge: { open: 500, prev: 500, px: 500, lag: 0 } }, "祕密", "tw", info), "要做成");
  return doc;
}
// 換日：用前一天的收盤調價，再套上今天的盤中
function day(G, house, w, doc0, d, px, prev, info) {
  if (doc0) G.casStockRoll(house, d, {}, G.casStockReals(house, doc0, null));
  const doc = open(G, doc0, d, px, prev, info);
  G.casStockTwApply(house, doc, d, at(d, 0));
  G.casStockPegSync(w, house);
  return doc;
}
// 第一天：價 1000，買 10 股
function start(G) {
  const house = G.casHouseFix(G.casHouseNew(), D1).house; G.casStockHouseFix(house); G.casStockRoll(house, D1, {});
  const w = G.casWalletFix(G.casWalletNew(), D1); w.chips = 1e9;
  const doc = day(G, house, w, null, D1, 1000, 1000);
  assert.ok(G.casStockBuy(w, house, ID, 10, D1, at(D1, 0)).ok, "第一天買得到");
  return { house, w, doc };
}
const value = (G, house, w) => G.casStockFix(w).own[ID] * house.stk.px[ID];
const stopped = (G, x, d) => { assert.ok(x.doc.stale[ID], "要停"); assert.ok(G.casStockIdHalt(x.house, ID, d, at(d, 0)), "不能買賣"); assert.ok(!G.casStockSell(x.w, x.house, ID, 1, d, at(d, 0)).ok, "賣不掉"); };
const info = (ev, extra) => Object.assign({ at: Date.parse(D4 + "T12:00:00+08:00"), ev, failed: [], close: {} }, extra);
const split = (ex, r) => ({ id: ID, kind: "split", ex, amt: 0, r });
const step = (G, x, d, px, prev, i) => { x.doc = day(G, x.house, x.w, x.doc, d, px, prev, i); return x; };

T("10 併 1（資料還沒到）：停那支，價和持股的錢不變；隔天再跑還是停", G => {
  const x = start(G), v = value(G, x.house, x.w), px = x.house.stk.px[ID];
  step(G, x, D2, 10100, 10000);
  stopped(G, x, D2);
  assert.strictEqual(x.house.stk.px[ID], px); assert.strictEqual(value(G, x.house, x.w), v);
  step(G, x, D3, 10100, 10000);
  stopped(G, x, D3);
  assert.strictEqual(x.house.stk.px[ID], px); assert.strictEqual(value(G, x.house, x.w), v);
  assert.ok(!x.doc.stale.islandforge, "別支照開");
});
T("資料說今天股數合併、前收還沒調整：也停", G => {
  const x = start(G), v = value(G, x.house, x.w);
  step(G, x, D2, 2000, 1000, info([split(D2, 0.5)]));
  stopped(G, x, D2); assert.strictEqual(value(G, x.house, x.w), v);
  step(G, x, D3, 2000, 2000, info([split(D2, 0.5)]));
  stopped(G, x, D3); assert.strictEqual(value(G, x.house, x.w), v);
});
T("平常的大漲大跌（開盤就差四成）不停；前收差一點點也不停", G => {
  const x = start(G);
  step(G, x, D2, 1400, 1000); assert.ok(!x.doc.stale[ID]);
  step(G, x, D3, 800, 1430); assert.ok(!x.doc.stale[ID]);
  assert.strictEqual(x.house.stk.px[ID], 800 * G.NUM.casino.stock.peg.tw);
});
T("分割：除權資料先到就照常；晚到先停，到了才開，股數照給", G => {
  const a = start(G), v = value(G, a.house, a.w);
  step(G, a, D2, 500, 500, info([split(D2, 2)]));
  assert.ok(!a.doc.stale[ID]); assert.strictEqual(G.casStockFix(a.w).own[ID], 10, "股數由配股那段給（要有 casStockSetDiv）");
  const b = start(G);
  step(G, b, D2, 500, 500);
  stopped(G, b, D2); assert.strictEqual(value(G, b.house, b.w), v);
  G.casStockSetDiv(b.house, info([split(D2, 2)]));
  assert.ok(G.twApply(b.doc, G.twNeed(b.doc, 1), 1, { [ID]: { prev: 500, px: 500, lag: 0 } }, "祕密", "tw", info([split(D2, 2)])));
  G.casStockTwApply(b.house, b.doc, D2, at(D2, 1)); G.casStockPegSync(b.w, b.house);
  assert.ok(!b.doc.stale[ID], "資料到了就開");
  assert.strictEqual(G.casStockFix(b.w).own[ID], 20);
  assert.strictEqual(value(G, b.house, b.w), v, "總值不變");
});
T("真的大跌超過門檻：先停；隔天以後資料裡沒有除權、那天收盤對得上才開", G => {
  const x = start(G);
  step(G, x, D2, 400, 400); // 前收 400：跟我們記的 1000 差 2.5 倍
  stopped(G, x, D2);
  step(G, x, D3, 400, 400, info([], { close: { [ID]: { [D1]: 400 } } })); // Yahoo 的舊價調過了＝比例變了
  stopped(G, x, D3);
  step(G, x, D4, 400, 400, info([], { close: { [ID]: { [D1]: 1000 } } }));
  assert.ok(!x.doc.stale[ID], "舊價沒調過＝真的跌了");
  assert.ok(!x.doc.hold[ID]);
});
T("同一分鐘重跑、早上補收盤：停著的那支不會被收進去", G => {
  const x = start(G);
  step(G, x, D2, 10000, 10000);
  assert.strictEqual(G.twNeed(x.doc, 0), null);
  const doc = G.twDocRoll(x.doc, D4, 5);
  assert.ok(G.twBackfill(doc, D3, { [ID]: 10000, islandforge: 505 }, { [ID]: 10000, islandforge: 500 }));
  assert.strictEqual(doc.days[D3].close[ID], undefined);
  assert.strictEqual(doc.days[D3].close.islandforge, 505);
  assert.strictEqual(doc.ref[ID][0], 1000);
});

console.log(`股價比例：${pass} 過、${fail} 沒過`);
process.exit(fail ? 1 : 0);
