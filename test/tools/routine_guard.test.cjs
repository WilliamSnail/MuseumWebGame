// 排程守門（tools/check/routine_guard.cjs，12-22）
const assert = require("assert");
const { guardIssues, branchDay } = require("../../tools/check/routine_guard.cjs");
let pass = 0, fail = 0;
const T = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("✗ " + n + "：" + e.message); } };
const W = "content/weeks/2026-W52/", L = (o = {}) => ({ weeks: { "2026-W51": { a: 1 }, "2026-W52": { a: 1 } }, extend: { weeks: { "2026-W53": { script: { d1: "定稿" }, note: "x" } } }, ...o });
const go = (files, after = L(), branch = "") => guardIssues({ files: files.map(([st, path]) => ({ st, path })), before: L(), after, branch }).length;
const NEW = ["A", W + "d3.json"];

T("只寫今天會過；這週的週包和紀錄可以補", () => {
  assert.strictEqual(go([NEW, ["M", W + "week.json"]], L({ weeks: { "2026-W51": { a: 1 }, "2026-W52": { a: 2 } } })), 0);
});
T("改到或刪掉舊的天、別週的週包會擋", () => {
  assert.strictEqual(go([NEW, ["M", W + "d2.json"], ["D", W + "d1.json"], ["M", "content/weeks/2026-W51/week.json"]]), 3);
});
T("改定稿的劇本、別週的紀錄會擋；劇本以外的欄位不擋", () => {
  assert.strictEqual(go([NEW], L({ extend: { weeks: { "2026-W53": { script: { d1: "改掉" } } } } })), 1);
  assert.strictEqual(go([NEW], L({ extend: { weeks: {} } })), 1);
  assert.strictEqual(go([NEW], L({ weeks: { "2026-W52": { a: 1 } } })), 1);
  assert.strictEqual(go([NEW], L({ extend: { weeks: { "2026-W53": { script: { d1: "定稿" }, note: "y" } } } })), 0);
});
T("排程加或改審過的地下場景（cellar）會擋", () => {
  assert.strictEqual(go([NEW], L({ extend: { weeks: { "2026-W53": { script: { d1: "定稿" }, note: "x", cellar: { d1: {} } } } } })), 1);
});
T("沒有新增今天的檔：看分支名字；一般的 PR 不管", () => {
  assert.strictEqual(branchDay("claude/週劇情-2026-W52"), "2026-W52/d1");
  assert.strictEqual(go([["M", W + "d3.json"]], L(), "claude/週劇情-2026-W52-d3"), 0);
  assert.strictEqual(go([["M", W + "d2.json"]], L(), "claude/週劇情-2026-W52-d3"), 1);
  assert.strictEqual(go([["M", W + "d2.json"]], L(), "claude/fix-day"), 0);
});
console.log(`${pass} passed, ${fail} failed（排程守門）`);
process.exit(fail ? 1 : 0);
