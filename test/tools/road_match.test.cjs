// tools/dev/road_match.cjs：做完的事，路線圖那一行有沒有忘了刪（12-24）：node test/tools/road_match.test.cjs（npm test 也會跑）
const assert = require("assert"), M = require("../../tools/dev/road_match.cjs"), { leftIssues } = require("../../tools/check/log_proof.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const row = "- ⬜ **模擬接上排隊**（翊文：「要不要一起跑」）：八支模擬還沒接｜誰 數值平衡", file = "docs/維護日誌/2026/12-23_數值平衡_模擬接上排隊.md", text = "## 為什麼要改\n\n- 太慢\n";
T("題目一樣、換個說法、不相干、太短", () => {
  assert.strictEqual(M.titleOf(file), "模擬接上排隊"); assert.strictEqual(M.headOf(row), "模擬接上排隊"); assert.strictEqual(M.headOf("  - ⬜ 手機看一次「不要算」｜誰 測試"), "  - ⬜ 手機看一次");
  assert.ok(M.score("模擬接上排隊", M.headOf(row)) >= M.SURE); assert.ok(M.score("日報重新排版", M.headOf(row)) < M.MAYBE); assert.strictEqual(M.score("模擬", "模擬"), 0, "太短的比不準");
});
T("只比還開著的行；最像的排前面", () => {
  const r = M.alike("模擬接上排隊", [row.replace("⬜", "⏳"), "- 🔶 **模擬排隊**：一半", row].join("\n"));
  assert.strictEqual(r[0].line, row); assert.ok(r.every(x => !x.line.includes("⏳")));
});
T("開工時找得到做過的日誌", () => { assert.strictEqual(M.doneLogs("把模擬接上排隊", [file, "docs/維護日誌/2026/12-23_翊文_日報重新排版.md"])[0].file, file); });
T("日誌做完那件事、路線圖那行沒動：合併前擋；動過、寫了不用寫的不擋", () => {
  const go = (roadmap, t = text) => leftIssues({ base: "## 一\n" + row, roadmap: "## 一\n" + roadmap, logs: [{ file, text: t }] }).length;
  assert.strictEqual(go(row), 1); assert.strictEqual(go("- ⬜ 別的事"), 0); assert.strictEqual(go(row.replace("八支", "剩兩支")), 0, "改寫成剩下的就算動過"); assert.strictEqual(go(row, text + "\n- 路線圖不用寫：另一批才做\n"), 0);
});
console.log(`${pass} passed, ${fail} failed（路線圖和日誌是不是同一件事）`);
process.exit(fail ? 1 : 0);
