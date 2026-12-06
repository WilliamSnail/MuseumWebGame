// 退役用語（tools/content/day/term_check.cjs，決定 0168）：node test/tools/term_check.test.cjs（npm test 也會跑）
const assert = require("assert");
const C = require("../../tools/content/day/term_check.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const L = weeks => ({ extend: { weeks } });

T("W49 以後的帳本用了差壹隻要擋；W48 以前不管", () => {
  const e = C.weekProblems(L({ "2026-W48": { a: "帳差壹隻" }, "2026-W49": { script: { d1: { must: ["帳又差壹隻"] } } } }));
  assert.strictEqual(e.length, 1); assert.ok(e[0].includes("2026-W49.script.d1.must.0"));
});
T("說明改了什麼的字串不算", () => {
  assert.deepStrictEqual(C.weekProblems(L({ "2026-W50": { note: "決定 0168：差壹隻改講多壹個" } })), []);
});
T("借人補帳也擋；白名單的週不管", () => {
  assert.strictEqual(C.weekProblems(L({ "2026-W50": { c: "館與館靠借人補帳" } })).length, 1);
  C.WEEK_ALLOW["2026-W60"] = "測試用"; // 12-06：真的白名單清空了，這裡自己放壹個週來測
  assert.deepStrictEqual(C.weekProblems(L({ "2026-W60": { c: "靠借人補帳" } })), []);
  delete C.WEEK_ALLOW["2026-W60"];
});
T("規劃文件用了退役用語，開頭要有 0168 提醒", () => {
  assert.strictEqual(C.docProblems({ "docs/規劃/經濟/x.md": "# x\n帳差壹隻" }).length, 1);
  assert.deepStrictEqual(C.docProblems({ "docs/規劃/經濟/x.md": "# x\n> 決定 0168\n帳差壹隻" }), []);
  assert.deepStrictEqual(C.docProblems({ "docs/規劃/舊的/x.md": "帳差壹隻" }), [], "舊的不管");
});
T("劇情規劃不管有沒有用到，都要有提醒；README、理智的不用", () => {
  assert.strictEqual(C.docProblems({ "docs/規劃/劇情/新規劃.md": "# 新\n內容" }).length, 1);
  assert.deepStrictEqual(C.docProblems({ "docs/規劃/劇情/README.md": "# r", "docs/規劃/劇情/理智值提案.md": "# s" }), []);
});
T("排程說明那種長文件：寫到退役用語的那行要寫 0168", () => {
  assert.strictEqual(C.docProblems({ "content/schedule/README.md": "第壹行\n帳差壹隻" }).length, 1);
  assert.deepStrictEqual(C.docProblems({ "content/schedule/README.md": "不再講差壹隻（決定 0168）" }), []);
});
T("現在的 repo 都過", () => { assert.deepStrictEqual(C.checkAll(), []); });

console.log(`${pass} passed, ${fail} failed（退役用語）`);
process.exit(fail ? 1 : 0);
