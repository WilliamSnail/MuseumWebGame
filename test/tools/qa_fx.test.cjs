// tools/dev/qa/qa_fx.cjs 的純函式（外匯的模擬器實測腳本）：node test/tools/qa_fx.test.cjs
const assert = require("assert");
const { load } = require("../load_shared.cjs");
const { parseQuotes, seedDoc, tickDoc, BASE } = require("../../tools/dev/qa/qa_fx.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const G = load(), NOW = Date.parse("2026-12-04T20:00:30+08:00"); // 週五晚上

T("parseQuotes：只認三個匯率、要是正數", () => {
  assert.deepStrictEqual(parseQuotes(["USDTWD=32.6", "EURUSD=1.1"]), { USDTWD: 32.6, EURUSD: 1.1 });
  for (const bad of ["JPYTWD=1", "USDTWD=0", "USDTWD", "USDTWD=x"]) assert.throws(() => parseQuotes([bad]), bad);
});
T("seedDoc：只有開盤日、今天到現在這分鐘、最後一個價是基準價", () => {
  const d = seedDoc(G, NOW), days = Object.keys(d.days);
  assert.ok(days.every(x => G.fxOpenDay(x)) && days.includes("2026-12-04") && days.length >= 4, days.join(","));
  const a = d.days["2026-12-04"].ser.fx_usdtwd;
  assert.strictEqual(a.length, G.fxIdx(NOW) + 1); assert.strictEqual(a[a.length - 1], G.fxFromQuotes(BASE).px.fx_usdtwd);
});
T("tickDoc：接下一分鐘、新價算真的；連推不用等；--gap 不算新價", () => {
  let d = seedDoc(G, NOW); const i = d.idx;
  d = tickDoc(G, d, { USDTWD: 32.6 }, NOW, false);
  assert.strictEqual(d.idx, i + 1); assert.strictEqual(d.px.fx_usdtwd, 32600);
  assert.ok(G.fxNextReal(d, "fx_usdtwd", d.day, i));
  d = tickDoc(G, d, {}, 0, true);
  assert.strictEqual(d.idx, i + 2); assert.strictEqual(d.px.fx_usdtwd, 32600, "沒寫的匯率照舊");
  assert.strictEqual(G.fxNextReal(d, "fx_usdtwd", d.day, i + 1), null, "抓不到的那分鐘不能成交");
});
console.log(`${pass} passed, ${fail} failed（qa_fx）`);
process.exit(fail ? 1 : 0);
