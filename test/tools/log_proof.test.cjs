// 改了樣式就要跑過點擊檢查（tools/check/log_proof.cjs，12-23）；筆記要從 AGENTS.md 找得到
const assert = require("assert"), fs = require("fs"), path = require("path");
const { proofIssues, toolIssues, pitIssues, PIT_DOCS, NOTE, SKIP } = require("../../tools/check/log_proof.cjs"), { SIZES, group } = require("../../tools/check/ui_reach.cjs");
const css = ["web/src/css/rooms/a.css"], root = path.join(__dirname, "..", ".."), read = f => fs.readFileSync(path.join(root, f), "utf8");
assert.strictEqual(proofIssues({ changed: css, newLogs: ["改了顏色"] }).length, 1, "改了樣式沒寫檢查要擋");
assert.strictEqual(proofIssues({ changed: css, newLogs: [] }).length, 1, "沒有日誌也要擋");
assert.strictEqual(proofIssues({ changed: css, newLogs: ["ui:reach 量了銀行，都點得到"] }).length, 0);
assert.strictEqual(proofIssues({ changed: css, newLogs: [SKIP + "：只改顏色"] }).length, 0);
assert.strictEqual(proofIssues({ changed: ["shared/core/config.js", "docs/a.md"], newLogs: [] }).length, 0, "沒改樣式不管");
assert.match(toolIssues({ added: ["tools/dev/x.cjs"], newLogs: ["加了 x"], alike: () => ["tools/dev/heavy.cjs"] })[0], /最像的是 tools\/dev\/heavy\.cjs/, "加了新工具沒寫找過什麼要擋，還要指出最像的");
assert.strictEqual(toolIssues({ added: ["tools/dev/x.cjs"], newLogs: ["找過工具：排隊，只有 heavy.cjs，不能……"] }).length, 0);
assert.strictEqual(toolIssues({ added: ["test/a.test.cjs", "docs/a.md", "tools/README.md"], newLogs: [] }).length, 0, "測試和文件不算");
// 修了東西要寫坑記在哪，而且那份真的有改到
{ const N = PIT_DOCS[0], log = (type, line) => [{ file: "docs/維護日誌/2026/12-23_翊文_x.md", text: `---\n類型: ${type}\n---\n## 給下一個人\n\n<!-- 坑寫在：範例 -->\n- ${line}` }], n = (changed, logs) => pitIssues({ changed, logs }).length;
  assert.strictEqual(n([], log("修正", "小心")), 1, "修正沒寫坑在哪要擋（註解裡的範例不算）"); assert.strictEqual(n([], log("伺服器", "小心")), 1);
  assert.strictEqual(n([N], log("修正", "坑寫在：" + N + " 第三節")), 0); assert.strictEqual(n([N], log("修正", "坑寫在：介面開發問題筆記 第三節")), 0, "只寫檔名也收");
  assert.strictEqual(n([], log("修正", "坑寫在：" + N)), 1, "嘴巴說寫了、其實沒改到，要擋"); assert.strictEqual(n(["test/web/a.test.cjs"], log("修正", "坑寫在：test/web/a.test.cjs")), 0, "寫成測試也算");
  assert.strictEqual(n([], log("修正", "坑寫在：沒有新的")), 1, "沒有新的要寫原因"); assert.strictEqual(n([], log("修正", "坑寫在：沒有新的，只改了一個錯字")), 0);
  assert.strictEqual(n([], log("新功能", "小心")), 0, "新功能沒改樣式不管"); assert.strictEqual(n(css, log("新功能", "小心")), 1, "改了樣式也要寫"); assert.strictEqual(n([], log("內容", "小心")), 0, "每日內容不管");
  const head = read("docs/規則/踩過的坑.md").split("\n## ")[0]; PIT_DOCS.slice(0, 4).forEach(f => assert.ok(head.includes(f), "踩過的坑.md 開頭的表少了 " + f)); assert.ok(read("AGENTS.md").includes("坑寫在"), "AGENTS.md 要講到"); }
// 每個 session 開工都讀 AGENTS.md，所以筆記要寫在裡面；尺寸表和工具要壹樣
assert.ok(read("AGENTS.md").includes(path.basename(NOTE, ".md")), "AGENTS.md 要指到這份筆記");
const note = read(NOTE);
for (const [w, h] of Object.values(SIZES)) assert.ok(note.includes(`${w}×${h}`), `筆記的尺寸表少了 ${w}×${h}（跟 ui_reach.cjs 的 SIZES 要壹樣）`);
assert.deepStrictEqual(group([{ id: "a", size: "x", hit: ["b"] }, { id: "a", size: "y", hit: ["b"] }], "hit"), [["a｜b", ["x", "y"]]], "同壹件事只印壹行");
console.log("log_proof ok");
