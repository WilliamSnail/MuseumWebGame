// 改了樣式就要跑過點擊檢查（tools/check/ui_proof.cjs，12-23）；筆記要從 AGENTS.md 找得到
const assert = require("assert"), fs = require("fs"), path = require("path");
const { proofIssues, NOTE, SKIP } = require("../../tools/check/ui_proof.cjs"), { SIZES, group } = require("../../tools/check/ui_reach.cjs");
const css = ["web/src/css/rooms/a.css"], root = path.join(__dirname, "..", ".."), read = f => fs.readFileSync(path.join(root, f), "utf8");
assert.strictEqual(proofIssues({ changed: css, newLogs: ["改了顏色"] }).length, 1, "改了樣式沒寫檢查要擋");
assert.strictEqual(proofIssues({ changed: css, newLogs: [] }).length, 1, "沒有日誌也要擋");
assert.strictEqual(proofIssues({ changed: css, newLogs: ["ui:reach 量了銀行，都點得到"] }).length, 0);
assert.strictEqual(proofIssues({ changed: css, newLogs: [SKIP + "：只改顏色"] }).length, 0);
assert.strictEqual(proofIssues({ changed: ["shared/core/config.js", "docs/a.md"], newLogs: [] }).length, 0, "沒改樣式不管");
// 每個 session 開工都讀 AGENTS.md，所以筆記要寫在裡面；尺寸表和工具要壹樣
assert.ok(read("AGENTS.md").includes(path.basename(NOTE, ".md")), "AGENTS.md 要指到這份筆記");
const note = read(NOTE);
for (const [w, h] of Object.values(SIZES)) assert.ok(note.includes(`${w}×${h}`), `筆記的尺寸表少了 ${w}×${h}（跟 ui_reach.cjs 的 SIZES 要壹樣）`);
assert.deepStrictEqual(group([{ id: "a", size: "x", hit: ["b"] }, { id: "a", size: "y", hit: ["b"] }], "hit"), [["a｜b", ["x", "y"]]], "同壹件事只印壹行");
console.log("ui_proof ok");
