// 狀態頁的寫法檢查（tools/check/doc_shape.cjs）：抓得到壞的、放得過好的。node test/tools/doc_shape.test.cjs
const assert = require("assert");
const D = require("../../tools/check/doc_shape.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };

T("現況：3～6 行過；太多、太少、沒有這段都擋", () => {
  const mk = n => "# 現況\n\n## 現況\n\n" + Array.from({ length: n }, (_, i) => `- 第 ${i} 行`).join("\n") + "\n\n## 接手先看\n\n- 不算\n";
  assert.deepStrictEqual(D.checkStatus(mk(4)), []);
  assert.strictEqual(D.checkStatus(mk(7)).length, 1);
  assert.strictEqual(D.checkStatus(mk(2)).length, 1);
  assert.strictEqual(D.checkStatus("# 現況\n\n- 沒有段\n").length, 1);
});
T("未來更新：段落裡每項要有狀態；縮排的子項、引言、段落外的不管", () => {
  const ok = "# 未來\n\n> - 引言\n- 段落外\n\n## 一\n\n- ⬜ **a**\n  - 子項\n- 🔶 b\n- ⏳ c｜日期 01-04｜\n";
  assert.deepStrictEqual(D.checkTodo(ok), []);
  const bad = D.checkTodo("## 一\n\n- **沒狀態**\n- ⬜ 有\n");
  assert.strictEqual(bad.length, 1); assert.ok(/:3：/.test(bad[0]), bad[0]);
});
T("未來更新：寫還差、剩下面幾件的，底下要真的有那幾項", () => {
  const n = t => D.parentIssues(t).length;
  assert.strictEqual(n("- 🔶 **a**：好了。還差｜誰 甲\n- ⬜ b"), 1, "小項刪光了"); assert.strictEqual(n("- 🔶 **a**：好了。還差｜誰 甲\n  - ⬜ b"), 0);
  assert.strictEqual(n("- 🔶 **a**：剩下面兩件｜誰 甲\n  - ⬜ b"), 1, "件數對不上"); assert.strictEqual(n("- 🔶 **a**：剩下面兩件｜誰 甲\n  - ⬜ b\n    - ⬜ b1\n  - ⬜ c"), 0);
  assert.strictEqual(n("- 🔶 **a**：還差每天的檔｜誰 甲"), 0, "後面有寫差什麼的不管");
});
T("現況：一行太長會擋", () => {
  const mk = n => "## 現況\n\n- 甲\n- 乙\n- " + "字".repeat(n) + "\n";
  assert.deepStrictEqual(D.checkStatus(mk(D.LINE_MAX - 2)), []); assert.strictEqual(D.checkStatus(mk(D.LINE_MAX)).length, 1);
});
T("上線的規劃：還留著「還沒做」會擋；寫當時、程式碼區塊、做到一半的不擋", () => {
  const mk = (st, l) => ({ "docs/規劃/經濟/a.md": "# a\n\n> 狀態：" + st + "\n" + "\n".repeat(15) + l + "\n" }), n = (st, l) => D.checkLaunched(mk(st, l)).length;
  assert.strictEqual(n("已上線（決定 0001）", "- 還沒部署"), 1); assert.strictEqual(n("已上線（決定 0001）", "槓桿仍未做"), 1);
  assert.strictEqual(n("已上線（決定 0001）", "- 當時還沒部署"), 0); assert.strictEqual(n("已上線（決定 0001）", "```\n還沒寫\n```"), 0); assert.strictEqual(n("已上線（決定 0001）", "對方還沒開過網頁"), 0);
  assert.strictEqual(n("做到一半（甲）", "- 還沒部署"), 0);
});
T("照著做的文件：兩行開頭一樣、編號重複會擋；規劃和日誌不管", () => {
  const l = "- " + "這是一條很長的規矩要寫滿二十個字以上才會算".repeat(3), t = l + "\n中間\n" + l + "，後面不一樣";
  assert.strictEqual(D.checkTwice({ "docs/規則/a.md": t }).length, 1); assert.strictEqual(D.checkTwice({ "docs/規劃/經濟/a.md": t }).length, 0);
  assert.strictEqual(D.checkTwice({ "docs/規則/a.md": "1. 甲\n2. 乙\n2. 丙" }).length, 1); assert.strictEqual(D.checkTwice({ "docs/規則/a.md": "1. 甲\n2. 乙\n\n## 二\n\n1. 丙\n2. 丁" }).length, 0);
});
T("AGENTS.md：上限以內過，多一個字擋（中文一個字算一個）", () => {
  assert.deepStrictEqual(D.checkAgents("壹".repeat(D.AGENTS_MAX)), []);
  assert.strictEqual(D.checkAgents("壹".repeat(D.AGENTS_MAX + 1)).length, 1);
});
T("repo 裡現在的兩份都過", () => {
  const fs = require("fs"), path = require("path"), R = path.join(__dirname, "..", "..", "docs");
  assert.deepStrictEqual(D.checkStatus(fs.readFileSync(path.join(R, "現況.md"), "utf8")), []);
  assert.deepStrictEqual(D.checkTodo(fs.readFileSync(path.join(R, "未來更新.md"), "utf8")), []);
  const docs = D.loadDocs(); assert.ok(Object.keys(docs).length > 50); assert.deepStrictEqual([...D.checkLaunched(docs), ...D.checkTwice(docs)], []);
  assert.deepStrictEqual(D.checkAgents(fs.readFileSync(path.join(R, "..", "AGENTS.md"), "utf8")), []);
});

console.log(`${pass} passed, ${fail} failed（狀態頁的寫法）`);
process.exit(fail ? 1 : 0);
