// 外資帳戶的共用地基（shared/stock/fx_queue.js、fxa_wallet.js）：node test/stock/fxa_base.test.cjs（npm test 也會跑）
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); G.NUM.casino.grants = []; try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const at = (day, hh, mm = 0) => { const [y, m, d] = day.split("-").map(Number); return Date.UTC(y, m - 1, d, hh - 8, mm); };
const Q = { USDTWD: 33.0, USDJPY: 160.0, EURUSD: 1.08 };
const docOf = (G, day, hh, n, skip) => { let doc = null; for (let i = 0; i <= n; i++) doc = G.fxDocTick(doc, skip && skip(i) ? null : G.fxFromQuotes(Q), at(day, hh, i)); return doc; };

T("下一個價：全部都是新價的分鐘才算", G => {
  const D = "2026-12-04", doc = docOf(G, D, 10, 10, i => i === 4), i0 = G.fxIdx(at(D, 10, 3));
  const r = G.fxqNextAll(doc, G.fxqLegs("USD", "JPY"), D, i0, D, false);
  assert.strictEqual(r.idx, i0 + 2);
  assert.strictEqual(Object.keys(r.px).length, 3);
  assert.strictEqual(G.fxqNextAll(doc, ["fx_usdtwd"], D, G.fxIdx(at(D, 10, 10)), D, true), null);
});
T("週一 09:00 前：有台幣的不成交，外幣之間照成交", G => {
  const D = "2026-12-07", doc = docOf(G, D, 8, 70);
  const a = G.fxqNextAll(doc, ["fx_usdtwd"], D, G.fxIdx(at(D, 8, 1)), D, true), b = G.fxqNextAll(doc, G.fxqLegs("USD", "EUR"), D, G.fxIdx(at(D, 8, 1)), D, false);
  assert.strictEqual(a.idx, G.FX_MON_TWD_IDX);
  assert.strictEqual(b.idx, G.fxIdx(at(D, 8, 2)));
});
T("同一分鐘算的交叉匯率繞一圈剛好抵消", G => {
  const r = G.fxqTwd(G.fxFromQuotes(Q).px, true);
  assert.ok(Math.abs(r.USD / r.JPY - 160) < 1e-9);
  assert.ok(Math.abs(r.EUR / r.USD - 1.08) < 1e-9);
});
T("外幣進出：帳和錢包對得上、成本照比例", G => {
  const w = {}, house = {};
  G.fxaGet(w, house, "USD", 10000, "swapIn", 33000);
  assert.strictEqual(G.fxaSpend(w, house, "USD", 20000, "swapOut"), null);
  w.fxa.bal.USD -= 4000; w.fxa.q.push({ k: "swap", no: 1, from: "USD", to: "TWD", amt: 4000 });
  assert.strictEqual(G.casFxaFix(w).hold.USD, 4000);
  assert.strictEqual(G.fxaOwned(w, "USD"), 10000);
  assert.strictEqual(G.fxaSpend(w, house, "USD", 2500, "buy"), 8250);
  assert.strictEqual(w.fxa.cost.USD, 24750);
  const led = Object.values(house.fxa.led.USD).reduce((a, b) => a + b, 0);
  assert.strictEqual(led, G.fxaOwned(w, "USD"));
  w.lev = { pos: [{ cur: "USD", margin: 500 }] };
  assert.strictEqual(G.fxaOwned(w, "USD"), 8000);
});
T("鎖住的籌碼算在帳裡", G => {
  const w = G.casWalletFix(G.casWalletNew(), "2026-12-04"), house = G.casHouseFix(G.casHouseNew(), "2026-12-04").house;
  const snap = () => { const x = G.casBookSnap([w], house, 0, "2026-12-04"); return x.chips + x.bank; };
  G.casFxaFix(w); const c = snap(); w.chips -= 100; w.fxa.q.push({ k: "swap", no: 1, from: "TWD", to: "USD", amt: 100, lock: 100 });
  assert.strictEqual(G.casFxaFix(w).holdTwd, 100);
  G.casFxaFix(w); assert.strictEqual(snap(), c);
});
console.log(`${pass} passed, ${fail} failed（外資帳戶地基）`);
process.exit(fail ? 1 : 0);
