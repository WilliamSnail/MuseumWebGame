// 入口文件的「最後確認」日期（tools/check/doc_fresh.cjs）：node test/tools/doc_fresh.test.cjs（npm test 也會跑）
const assert = require("assert");
const D = require("../../tools/check/doc_fresh.cjs");
const Y = require("../../tools/dev/doc_yi_fix.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };

T("沒有日期要擋；太舊只提醒", () => {
  const src = { "a.md": "# a\n> 最後確認：2026-11-29（誰）", "b.md": "# b\n沒寫", "c.md": "# c\n> 最後更新：2026-08-01（誰）" };
  const r = D.check("2026-11-30", f => src[f], Object.keys(src));
  assert.strictEqual(r.errors.length, 1); assert.ok(r.errors[0].startsWith("b.md"));
  assert.strictEqual(r.stale.length, 1); assert.ok(r.stale[0].startsWith("c.md"));
});
T("現況 2 天沒補就提醒，別的照 60 天", () => {
  const r = D.check("2026-12-25", () => "# a\n> 最後確認：2026-12-22（誰）", ["docs/現況.md", "docs/README.md"]);
  assert.deepStrictEqual(r.errors, []); assert.strictEqual(r.stale.length, 1); assert.ok(r.stale[0].startsWith("docs/現況.md"));
  assert.strictEqual(D.check("2026-12-24", () => "# a\n> 最後確認：2026-12-22（誰）", ["docs/現況.md"]).stale.length, 0);
});
T("找不到的入口文件要擋", () => {
  const r = D.check("2026-11-30", () => { throw new Error("no"); }, ["x.md"]);
  assert.strictEqual(r.errors.length, 1);
});
T("日期只看開頭 12 行", () => {
  assert.strictEqual(D.dateOf("# a\n" + "\n".repeat(20) + "最後確認：2026-11-29"), null);
});
T("doc_yi_fix：引號外的壹改成一，引號、反引號、定案事實列、略過標記不動", () => {
  assert.strictEqual(Y.fixLine("第壹天「第壹代」`壹`"), "第一天「第壹代」`壹`");
  assert.strictEqual(Y.fixLine("| F01 | 晚到了壹點點 |"), "| F01 | 晚到了壹點點 |");
  assert.strictEqual(Y.fixLine("第壹天 壹檢查略過"), "第壹天 壹檢查略過");
});
T("doc_yi_fix：程式區塊裡不動", () => {
  const F = "`".repeat(3), NL = String.fromCharCode(10);
  const src = ["第壹", F + "bash", "notice 第壹句", F, "第壹"].join(NL);
  assert.strictEqual(Y.fixText(src), ["第一", F + "bash", "notice 第壹句", F, "第一"].join(NL));
});
T("現在的 repo：入口文件都有日期", () => {
  const { todayStr } = require("../load_shared.cjs").load();
  assert.deepStrictEqual(D.check(todayStr()).errors, []);
});

console.log(`${pass} passed, ${fail} failed（入口文件日期）`);
process.exit(fail ? 1 : 0);
