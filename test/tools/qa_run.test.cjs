// 模擬器實測流程的加速（12-04）：qa:run 的回應摘要、qa:user 的籌碼和開戶日參數、local 開模擬器前先載一次 functions。node test/tools/qa_run.test.cjs
const assert = require("assert"), fs = require("fs"), path = require("path");
const { tmpDir } = require("../tmp_dir.cjs");
const { brief } = require("../../tools/dev/qa_run.cjs");
const { walletPairs } = require("../../tools/dev/qa_user.cjs");
const { preflight } = require("../../tools/dev/local_game.cjs");
const ROOT = path.join(__dirname, "..", "..");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };

T("brief：成功印說的話、提示、籌碼；失敗印理由", () => {
  assert.strictEqual(brief({ ok: true, lines: ["下好了"], wallet: { chips: 12345 } }), "✓ 下好了 籌碼 12,345");
  assert.ok(brief({ ok: false, reason: "籌碼不夠" }).startsWith("✗ 籌碼不夠"));
  assert.ok(brief({ ok: true, bankNotes: ["到期"] }).includes("提示：到期"));
  assert.ok(brief({ error: { message: "壞了" } }).includes("壞了"));
});
T("walletPairs：籌碼和開戶日；寫錯的擋掉", () => {
  assert.deepStrictEqual(walletPairs("500", "2026-01-01"), ["chips=500", 'bond.born="2026-01-01"']);
  assert.deepStrictEqual(walletPairs(undefined, undefined), []);
  assert.throws(() => walletPairs("很多", null)); assert.throws(() => walletPairs(null, "1/1"));
});
T("preflight：載得起來回 null；語法錯說出檔名和行號", () => {
  const d = tmpDir("pepe-preflight-");
  fs.writeFileSync(path.join(d, "package.json"), '{"type":"module"}');
  fs.writeFileSync(path.join(d, "index.js"), 'import "./a.js";\n');
  fs.writeFileSync(path.join(d, "a.js"), "export const ok = 1;\n");
  assert.strictEqual(preflight(d), null);
  fs.writeFileSync(path.join(d, "a.js"), "for (;;) { // 註解吃掉了結尾 }\nexport const x = 1;\n");
  const why = preflight(d);
  assert.ok(why && /a\.js:\d+/.test(why), why);
});
T("模擬器裡行情不快取（實測改完假行情不用等）", () => {
  for (const f of ["stock_tw", "stock_us", "stock_fx"]) assert.ok(/_CACHE_MS = process\.env\.FUNCTIONS_EMULATOR === "true" \? 0 : /.test(fs.readFileSync(path.join(ROOT, "functions", "stock", f + ".js"), "utf8")), f);
});
console.log(`${pass} passed, ${fail} failed（qa_run）`);
process.exit(fail ? 1 : 0);
