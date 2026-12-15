// 台股、美股每天的開高低收（12-15，shared/stock/daily.js、functions/stock/archive.js 的 ohlcPrep／ohlcRead）：node test/stock/stock_daily.test.cjs（npm test 也會跑）
const assert = require("assert"), fs = require("fs"), path = require("path");
const { pathToFileURL } = require("url");
const { load } = require("../load_shared.cjs");
const { tmpDir, copyShared } = require("../tmp_dir.cjs");
let pass = 0, fail = 0;
const tests = [], T = (name, fn) => tests.push([name, fn]);
const TW = "handbrain", US = "greeneye";
// 那天的紀錄（跟 twDocRoll 收進 days 的壹樣）：第 3 分鐘開盤，相對前壹收盤的價
const J = (a, b, m) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), m); // vm 裡的陣列跨環境，比字串
const rec = (id, rel, prev, extra) => Object.assign({ openIdx: 3, ser: { [id]: [0, 0, 0].concat(rel) }, close: {}, prev: { [id]: prev } }, extra);

T("壹天的開高低收：價跟盤中圖壹樣（台股＝倍數 × 真實前壹收盤 × 相對價），每根 60 分", G => {
  const rel = Array.from({ length: 130 }, (_, i) => 1 + (i === 70 ? 0.05 : i === 100 ? -0.03 : i / 10000));
  const r = G.stockDayOhlc("tw", rec(TW, rel, 1000));
  const px = x => G.stTwPx(G.stDayBase("tw", TW, 1000, null), x);
  J(r.day[TW], [px(rel[0]), px(1.05), px(0.97), px(rel[129])]);
  assert.strictEqual(r.bar.w, 60);
  J(r.bar[TW].map(b => b[0]), [0, 1, 2], "第 3～132 分鐘 → 第 0、1、2 根");
  assert.strictEqual(r.bar[TW][0][1], px(rel[0])); assert.strictEqual(r.bar[TW][1][2], px(1.05));
  assert.ok(!r.day[G.TW_IDS.find(id => id !== TW)], "沒資料的股票不放");
});
T("美股：外資帳戶開著是美金價（倍數 1），每根 120 分；沒有前壹收盤的不算", G => {
  const r = G.stockDayOhlc("us", rec(US, [1, 1.1, 0.9, 1.02], 100));
  J(r.day[US], [100, 110, 90, 102]);
  assert.strictEqual(r.bar.w, 120);
  J(G.stockDayOhlc("us", rec(US, [1, 1.1], 0)).day, {});
});
T("收進存檔：只收還沒收的日子、不收今天；記 ohlcDay 之後就不再收；日 K 留 60 天、小 K 留 7 天", G => {
  const doc = { day: "2026-12-16", days: { "2026-12-12": rec(TW, [1], 1000, { ser: {} }), "2026-12-14": rec(TW, [1, 1.01], 1000), "2026-12-15": rec(TW, [1.02], 1000) } };
  J(G.stockDailyMiss(doc), ["2026-12-14", "2026-12-15"], "沒有每分鐘價的那天不算");
  const old = { days: {}, bars: {} };
  for (let i = 0; i < 70; i++) { const d = new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10); old.days[d] = { [TW]: [1, 1, 1, 1] }; old.bars[d] = { w: 60 }; }
  const A = G.stockDailyAdd("tw", old, doc);
  assert.strictEqual(Object.keys(A.days).length, G.DAILY_KEEP); assert.strictEqual(Object.keys(A.bars).length, G.BARS_KEEP);
  assert.ok(A.days["2026-12-15"] && A.bars["2026-12-15"]);
  assert.strictEqual(Object.keys(old.days).length, 70, "不改原本的");
  G.stockDailyMark(doc);
  assert.strictEqual(doc.ohlcDay, "2026-12-15"); J(G.stockDailyMiss(doc), []);
});
T("換日（twDocRoll）會帶著 ohlcDay；昨天收進 days 之後就算沒收", G => {
  const doc = G.twDocNew("2026-12-15"); doc.openIdx = 3; doc.ser = { [TW]: [0, 0, 0, 1, 1.01] }; doc.prevReal = { [TW]: 1000 }; doc.ohlcDay = "2026-12-12";
  const n = G.twDocRoll(doc, "2026-12-16", 5);
  assert.strictEqual(n.ohlcDay, "2026-12-12");
  J(G.stockDailyMiss(n), ["2026-12-15"]);
  J(G.stockDayOhlc("tw", n.days["2026-12-15"]).day[TW].length, 4);
});

// functions/stock/archive.js：假的交易和資料庫
async function archive() {
  const dir = tmpDir("stock-daily-");
  copyShared(path.join(dir, "shared"));
  fs.mkdirSync(path.join(dir, "stock"));
  fs.copyFileSync(path.join(__dirname, "..", "..", "functions", "stock", "archive.js"), path.join(dir, "stock", "archive.js"));
  fs.writeFileSync(path.join(dir, "package.json"), '{ "type": "module" }\n');
  const A = await import(pathToFileURL(path.join(dir, "stock", "archive.js")).href);
  const store = {}, log = { r: 0, w: 0 };
  const db = { doc: p => ({ p, get: async () => ({ exists: !!store[p], data: () => store[p] }) }) };
  const tx = { get: async ref => { log.r++; return { exists: !!store[ref.p], data: () => store[ref.p] }; }, set: (ref, v) => { log.w++; store[ref.p] = v; } };
  const doc = { day: "2026-12-16", days: { "2026-12-15": rec(TW, [1, 1.01], 1000) } };
  (await A.ohlcPrep(tx, db, "tw", { day: "2026-12-16", days: {} }))();
  assert.deepStrictEqual(log, { r: 0, w: 0 }, "沒有要收的不讀不寫");
  (await A.ohlcPrep(tx, db, "tw", doc))();
  assert.deepStrictEqual(log, { r: 1, w: 1 }); assert.strictEqual(doc.ohlcDay, "2026-12-15");
  (await A.ohlcPrep(tx, db, "tw", doc))();
  assert.deepStrictEqual(log, { r: 1, w: 1 }, "收過了不再讀");
  const got = await A.ohlcRead(db, "tw");
  assert.ok(got.days["2026-12-15"][TW] && got.bars["2026-12-15"].w === 60);
  assert.deepStrictEqual(await A.ohlcRead(db, "us"), { days: {}, bars: {} });
  store["stocksDaily/us"] = { data: "{壞" };
  (await A.ohlcPrep(tx, db, "us", { day: "2026-12-16", days: { "2026-12-15": rec(US, [1], 100) } }))();
  assert.strictEqual(store["stocksDaily/us"].data, "{壞", "解不開的不蓋掉");
}

(async () => {
  for (const [name, fn] of tests) { const G = load(); G.NUM.casino.fxa.on = true; try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 5).join("\n    ")); } }
  try { await archive(); pass++; } catch (e) { fail++; console.log("FAIL functions 的收進存檔和讀回\n   ", e.stack.split("\n").slice(0, 5).join("\n    ")); }
  console.log(`${pass} passed, ${fail} failed（每天的開高低收）`);
  process.exit(fail ? 1 : 0);
})();
