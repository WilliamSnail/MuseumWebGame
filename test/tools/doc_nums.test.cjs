// tools/check/doc_nums.cjs：文件寫的數字要跟程式一樣、npm run wt 的例子要收得下（12-24）：node test/tools/doc_nums.test.cjs（npm test 也會跑）
const assert = require("assert"), D = require("../../tools/check/doc_nums.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const NUM = { casino: { fx: { staleMin: 10 }, odds: 0.05, cap: 58000, wait: 90000, lv: [10, 40] } }, one = (t, f = "docs/規則/甲.md") => D.check({ [f]: t }, NUM).length;
T("緊接著 NUM 名字的數字不一樣要報；一樣的、只寫名字的不報", () => {
  assert.strictEqual(one("超過 `NUM.casino.fx.staleMin`（3）分鐘就停"), 1); assert.strictEqual(one("連續超過 3 分鐘（`NUM.casino.fx.staleMin`）就停"), 1);
  assert.strictEqual(one("超過 `NUM.casino.fx.staleMin`（10）分鐘就停"), 0); assert.strictEqual(one("超過 `NUM.casino.fx.staleMin` 分鐘就停"), 0);
  assert.strictEqual(one("機率 5%（`NUM.casino.odds`）"), 0); assert.strictEqual(one("上限 5.8 萬（`NUM.casino.cap`）"), 0); assert.strictEqual(one("等 90 秒（`NUM.casino.wait`）"), 0, "程式存毫秒");
});
T("算式、範圍、日期、A → B、講以前的不報", () => {
  ["每週 ÷ 7（`NUM.casino.fx.staleMin`）", "`NUM.casino.fx.staleMin`（3 → 10）", "12-08（`NUM.casino.fx.staleMin`）", "以前是 3 分鐘（`NUM.casino.fx.staleMin`）", "2.8k（`NUM.casino.fx.staleMin`）"].forEach(t => assert.strictEqual(one(t), 0, t));
});
T("程式裡沒有的名字要報；決定不查名字，數字不一樣要在狀態寫到", () => {
  assert.strictEqual(one("看 `NUM.casino.gone`"), 1); assert.strictEqual(one("寫法是 `NUM.a.b`（50）"), 0, "舉例的名字"); assert.strictEqual(one("看 `NUM.casino.gone`", "docs/決定/0101-a.md"), 0);
  const far = "\n\n" + "一段話\n".repeat(30), l = "超過 3 分鐘（`NUM.casino.fx.staleMin`）才停";
  assert.strictEqual(one("- 狀態：有效" + far + l, "docs/決定/0101-a.md"), 1); assert.strictEqual(one("- 狀態：有效；後來改成 10（`NUM.casino.fx.staleMin`）" + far + l, "docs/決定/0101-a.md"), 0);
});
T("程式只看註解；歷史的文件不查", () => {
  assert.strictEqual(one("const a = NUM.casino.gone;", "shared/a.js"), 0); assert.strictEqual(one("const a = 1; // 看 NUM.casino.gone", "shared/a.js"), 1);
  assert.strictEqual(one("> 狀態：已上線\n\n看 `NUM.casino.gone`", "docs/規劃/a/甲.md"), 0);
});
T("npm run wt 的例子：少了要寫的就報，照抄會過的不報", () => {
  const parse = require("../../tools/dev/new_worktree.cjs").parseArgs, go = t => D.wtExamples({ "docs/操作/甲.md": t }, parse).length;
  assert.strictEqual(go("跑 `npm run wt -- --name cap --branch claude/帽子`"), 1);
  assert.strictEqual(go('跑 `npm run wt -- --name cap --branch claude/帽子 --where 手作坊 --road "加一頂帽子"`'), 0);
});
console.log(`${pass} passed, ${fail} failed（文件的數字）`);
process.exit(fail ? 1 : 0);
