// 改了畫面樣式，就要真的跑過 npm run ui:reach（12-23 翊文：「我們自己的 session 在設計介面時以後也會自動參考這個筆記嗎」）
//   node tools/check/ui_proof.cjs --base <分支>   這個 PR 改了 web/src/css/ 底下的樣式，這次新增的日誌就要寫到「ui:reach」（量了哪些畫面、哪些尺寸、結果）
//   真的不用跑（只改顏色、註解），在日誌寫「點擊檢查不用跑：原因」。做法和尺寸在 docs/規則/介面開發問題筆記.md
"use strict";
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", ".."), NOTE = "docs/規則/介面開發問題筆記.md", SKIP = "點擊檢查不用跑";
// changed：這個 PR 改到的檔；newLogs：這次新增的日誌內容
function proofIssues({ changed, newLogs }) {
  const css = changed.filter(f => /^web\/src\/css\/.+\.css$/.test(f));
  if (!css.length || newLogs.some(s => s.includes("ui:reach") || s.includes(SKIP))) return [];
  return [`改了樣式（${css.slice(0, 4).join("、")}${css.length > 4 ? ` 等 ${css.length} 支` : ""}），這次的日誌沒有寫點擊檢查的結果。先讀 ${NOTE}，再跑 npm run ui:reach -- --screens 改到的畫面，把量了什麼、結果寫進日誌；真的不用跑就寫「${SKIP}：原因」`];
}
function main(argv) {
  const bi = argv.indexOf("--base");
  if (bi < 0) { console.log("點擊檢查：要給 --base 分支"); return 0; }
  const { execFileSync } = require("../dev/child.cjs");
  const diff = filter => String(execFileSync("git", ["-c", "core.quotepath=false", "diff", "--name-only", "--diff-filter=" + filter, `${argv[bi + 1]}...HEAD`], { cwd: ROOT, encoding: "utf8" })).split("\n").filter(Boolean);
  const logs = diff("A").filter(f => /^docs\/維護日誌\/.+\.md$/.test(f)).map(f => fs.readFileSync(path.join(ROOT, f), "utf8"));
  const bad = proofIssues({ changed: diff("ACMR"), newLogs: logs });
  bad.forEach(b => console.log("✗ " + b));
  if (!bad.length) console.log("點擊檢查：樣式沒改，或日誌有寫");
  return bad.length ? 1 : 0;
}
module.exports = { proofIssues, SKIP, NOTE };
if (require.main === module) process.exit(main(process.argv.slice(2)));
