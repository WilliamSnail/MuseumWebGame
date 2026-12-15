// 外匯匯率文件有幾分鐘沒新報價（tools/fb/fx_status.cjs，stock-status 印的那一段）：node test/tools/fx_status.test.cjs（npm test 也會跑）
const assert = require("assert");
const { gapStat, fxStatusLines, hourOf } = require("../../tools/fb/fx_status.cjs");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const MAX = load().NUM.casino.fx.staleMin;

T("遊戲日第 0 分鐘是台灣 05:00", () => {
  assert.strictEqual(hourOf(0), 5); assert.strictEqual(hourOf(59), 5); assert.strictEqual(hourOf(60), 6); assert.strictEqual(hourOf(19 * 60), 0); assert.strictEqual(hourOf(1439), 4);
});
T("一對一天：幾分鐘沒新報價、最長連續、超過上限的幾段、之後還會被擋幾分鐘", () => {
  const run = Array.from({ length: MAX + 2 }, (_, i) => 100 + i); // 連續 MAX＋2 分鐘
  const s = gapStat(600, [3, 10, 11, ...run, 3, 9999, -1], MAX);
  assert.strictEqual(s.n, 600); assert.strictEqual(s.miss, 3 + run.length, "重複的、超出範圍的不算");
  assert.strictEqual(s.longest, MAX + 2); assert.strictEqual(s.over, 1); assert.strictEqual(s.overMin, 2, "超過上限之後的那幾分鐘才會被擋");
  assert.strictEqual(s.hours[5], 3); assert.strictEqual(s.hours[6], run.length);
  assert.deepStrictEqual(gapStat(10, null, MAX), { n: 10, miss: 0, longest: 0, over: 0, overMin: 0, hours: {}, runs: [] });
  assert.deepStrictEqual(s.runs, [[100, MAX + 2]], "只列 5 分鐘以上的段落");
});
T("印出來的字：現在哪幾對沒新報價、最近兩天每一對一行", () => {
  assert.deepStrictEqual(fxStatusLines(null, MAX), ["外匯：還沒有紀錄"]);
  const doc = { day: "2026-12-07", idx: 890, t: Date.UTC(2026, 11, 7, 11, 50), stale: { fx_usdtwd: true }, lag: { fx_usdtwd: 2 }, src: { fx_usdtwd: "cnbc" },
    days: { "2026-12-03": { ser: { fx_usdtwd: [1] } }, "2026-12-04": { ser: { fx_usdtwd: [1, 1, 1, 1] }, gap: { fx_usdtwd: [1] } }, "2026-12-07": { ser: { fx_usdtwd: Array(100).fill(1), fx_usdjpy: Array(100).fill(1) }, gap: { fx_usdtwd: [5, 6, 70] } } } };
  const L = fxStatusLines(doc, MAX), all = L.join("\n");
  assert.ok(L[0].includes("2026-12-07") && L[0].includes("890"));
  assert.ok(L[1].includes("fx_usdtwd（2 分鐘）"));
  assert.ok(all.includes("2026-12-07 fx_usdtwd：100 分鐘裡 3 分鐘沒新報價（3.0%），最長連續 2 分鐘"));
  assert.ok(all.includes("2026-12-07 fx_usdjpy：100 分鐘裡 0 分鐘沒新報價"));
  assert.ok(all.includes("2026-12-04 fx_usdtwd") && !all.includes("2026-12-03"), "只印最近兩天");
  assert.ok(fxStatusLines({ stale: {}, days: {} }, MAX).some(l => l.includes("現在沒新報價的：沒有")));
});
T("長的段落印出台灣時間、被擋幾分鐘", () => {
  const doc = { day: "2026-12-15", stale: {}, days: { "2026-12-15": { ser: { fx_usdtwd: Array(900).fill(1) }, gap: { fx_usdtwd: Array.from({ length: MAX + 3 }, (_, i) => 820 + i).concat([5, 6]) } } } };
  const all = fxStatusLines(doc, MAX).join("\n");
  assert.ok(all.includes("18:40～") && all.includes(`被擋 3 分`), all);
  assert.ok(!all.includes("05:05"), "短的不列");
});
console.log(`${pass} passed, ${fail} failed（外匯匯率文件的統計）`);
process.exit(fail ? 1 : 0);
