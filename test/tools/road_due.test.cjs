// 路線圖等著的行（tools/dev/road_due.cjs，12-24）：沒寫哪天看、太長的擋；到期的列得出來。node test/tools/road_due.test.cjs
const assert = require("assert"), D = require("../../tools/dev/road_due.cjs"), { leftIssues } = require("../../tools/check/log_proof.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const doc = (...l) => ["# 未來", "", "## 一、正在做的", "", ...l].join("\n"), NOW = "2026-12-24";
T("⏳ 要寫日期或等什麼；⬜🔶 不用；〈等翊文決定〉那段不用", () => {
  assert.strictEqual(D.issues(doc("- ⏳ **看拍賣**｜誰 總 session")).length, 1); assert.strictEqual(D.issues(doc("- 🔶 **大項**｜誰 甲", "  - ⏳ 小項也要寫")).length, 1);
  assert.deepStrictEqual(D.issues(doc("- ⏳ **看拍賣**｜日期 01-04｜誰 甲", "- ⏳ **帳單**｜到期 2027-01-31｜", "- ⏳ **平板**｜等 翊文用平板開一次｜", "- ⬜ 沒開始", "- 🔶 一半")), []);
  assert.strictEqual(D.issues(doc("- ⏳ **空的**｜等 ｜誰 甲", "- ⏳ **字裡有日期不算** 01-04 看")).length, 2);
  assert.deepStrictEqual(D.issues("## 三、等翊文決定\n\n- ⏳ **要不要刪**｜誰 翊文決定"), []);
});
T("一行太長要擋，剛好的過", () => {
  const mk = n => "- ⬜ " + "字".repeat(n - 4); assert.deepStrictEqual(D.issues(doc(mk(D.MAX))), []); assert.ok(/要在/.test(D.issues(doc(mk(D.MAX + 1)))[0]));
});
T("只寫月日：認離今天最近的那個", () => {
  assert.strictEqual(D.dateOf("｜日期 01-04｜", NOW), "2027-01-04"); assert.strictEqual(D.dateOf("｜日期 12-28｜", "2027-01-02"), "2026-12-28"); assert.strictEqual(D.dateOf("｜到期 2027-02-07｜", NOW), "2027-02-07"); assert.strictEqual(D.dateOf("- ⏳ 沒有", NOW), null);
});
T("到期那天開始列，早的在前面；總 session 看全部，別人看自己的", () => {
  const t = doc("- 🔶 **大項**｜誰 測試", "  - ⏳ 小項｜日期 12-24｜", "- ⏳ **早的**｜日期 12-20｜誰 數值平衡", "- ⏳ **明天**｜日期 12-25｜誰 測試");
  assert.deepStrictEqual(D.due(t, NOW).map(r => r.title), ["早的", "小項"]); assert.ok(D.dueText(t, NOW, "總 session").includes("2 行"));
  const mine = D.dueText(t, NOW, "測試"); assert.ok(mine.includes("小項") && !mine.includes("早的｜") && mine.includes("別組還有 1 行"), mine);
  assert.strictEqual(D.dueText(t, NOW, "美術統籌"), ""); assert.strictEqual(D.dueText(t, "2026-12-19", ""), "");
});
T("開工（team、wt、ship 共用的那段）會印到期的", () => assert.ok(/road_due\.cjs/.test(require("fs").readFileSync(require("path").join(__dirname, "../../tools/dev/team.cjs"), "utf8"))));
T("做完忘了刪：等著的行也管；標題太短的不拿來比（九頂鴨舌帽）", () => {
  const go = (row, topic) => leftIssues({ base: "## 一\n" + row, roadmap: "## 一\n" + row, logs: [{ file: `docs/維護日誌/2026/12-24_翊文_${topic}.md`, text: "## 為什麼要改\n\n- 慢\n" }] }).length;
  assert.strictEqual(go("- ⏳ **外匯保證金帳戶沒上線也有人看**｜日期 12-25｜", "外匯保證金帳戶沒上線也有人看"), 1); assert.strictEqual(go("- ⏳ **九頂鴨舌帽**｜日期 01-10｜", "九頂鴨舌帽變立體"), 0);
});
console.log(`${pass} passed, ${fail} failed（路線圖等著的行）`);
process.exit(fail ? 1 : 0);
