// 同一招一天不要用太多次（tools/content/day/tic_check.cjs）：node test/tools/tic_check.test.cjs（npm test 也會跑）
const assert = require("assert");
const K = require("../../tools/content/day/tic_check.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const warm = K.TICS[0], W = K.FROM;
const many = n => ({ books: [{ pages: Array.from({ length: n }, () => "紙是溫的。") }] });

T("剛好到上限不報，多一次就報", () => {
  assert.deepStrictEqual(K.ticIssues(W, many(warm.max)), []);
  const E = K.ticIssues(W, many(warm.max + 1));
  assert.strictEqual(E.length, 1); assert.ok(E[0].includes(warm.name));
});
T("劇本必寫句裡的不算", () => { assert.deepStrictEqual(K.ticIssues(W, many(warm.max + 1), [{ where: "書", text: "紙是溫的。" }]), []); });
T("讀懂、財報、svg 不算", () => {
  const s = "溫的".repeat(warm.max + 3);
  assert.deepStrictEqual(K.ticIssues(W, { understand: [{ text: s }], market: [{ line: s }], real: [s], show: [{ svg: `<text>${s}</text>` }] }), []);
});
T("開始那週以前不管；沒有內容不會壞", () => { assert.deepStrictEqual(K.ticIssues("2026-W51", many(9)), []); assert.deepStrictEqual(K.ticIssues(W, null), []); });

console.log(`tic_check: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
