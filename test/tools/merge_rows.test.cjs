// 路線圖自動併（tools/release/merge_rows.cjs）：node test/tools/merge_rows.test.cjs
const assert = require("assert");
const { mergeRows } = require("../../tools/release/merge_rows.cjs");
const { canAuto } = require("../../tools/release/merge_main.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const doc = rows => ["# 路線圖", "", "## 正在做的", "", ...rows, "", "## 排隊的", "", "- 丙", ""].join("\n");

T("兩邊在同一個地方各加一行：都留", () => {
  assert.strictEqual(mergeRows(doc(["- 舊"]), doc(["- 我的", "- 舊"]), doc(["- 他的", "- 舊"])), doc(["- 我的", "- 他的", "- 舊"]));
});
T("對方做完刪掉的行不帶回來，我新加的照留", () => {
  assert.strictEqual(mergeRows(doc(["- 做完了"]), doc(["- 我的", "- 做完了"]), doc(["- 他的"])), doc(["- 我的", "- 他的"]));
});
T("兩邊刪了不同的行：都刪", () => {
  assert.strictEqual(mergeRows(doc(["- 甲", "- 乙"]), doc(["- 乙"]), doc(["- 甲"])), doc([]));
});
T("Windows 換行照原樣", () => {
  const w = s => s.split("\n").join("\r\n");
  assert.strictEqual(mergeRows(w(doc(["- 舊"])), w(doc(["- 我的", "- 舊"])), w(doc(["- 他的", "- 舊"]))), w(doc(["- 我的", "- 他的", "- 舊"])));
});
T("merge:main 和 ship 認得路線圖可以自己解", () => assert.ok(canAuto("docs/未來更新.md")));

console.log(`路線圖自動併：${pass} 過，${fail} 沒過`);
process.exit(fail ? 1 : 0);
