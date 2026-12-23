// 日誌要交代的事（PR 才查）：改了樣式要寫點擊檢查的結果；加了新工具要寫先找過什麼。
// 一、改了畫面樣式，就要真的跑過 npm run ui:reach（12-23 翊文：「我們自己的 session 在設計介面時以後也會自動參考這個筆記嗎」）
//   node tools/check/log_proof.cjs --base <分支>   這個 PR 改了 web/src/css/ 底下的樣式，這次新增的日誌就要寫到「ui:reach」（量了哪些畫面、哪些尺寸、結果）
//   真的不用跑（只改顏色、註解），在日誌寫「點擊檢查不用跑：原因」。做法和尺寸在 docs/規則/介面開發問題筆記.md
// 二、加了新工具（tools/ 底下新的程式），日誌要寫「找過工具：搜了什麼、為什麼現成的不能用」（12-23 翊文：「我為什麼沒有先用工具」）。先跑 npm run tool -- 關鍵字
"use strict";
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", ".."), NOTE = "docs/規則/介面開發問題筆記.md", SKIP = "點擊檢查不用跑";
// changed：這個 PR 改到的檔；newLogs：這次新增的日誌內容
function proofIssues({ changed, newLogs }) {
  const css = changed.filter(f => /^web\/src\/css\/.+\.css$/.test(f));
  if (!css.length || newLogs.some(s => s.includes("ui:reach") || s.includes(SKIP))) return [];
  return [`改了樣式（${css.slice(0, 4).join("、")}${css.length > 4 ? ` 等 ${css.length} 支` : ""}），這次的日誌沒有寫點擊檢查的結果。先讀 ${NOTE}，再跑 npm run ui:reach -- --screens 改到的畫面，把量了什麼、結果寫進日誌；真的不用跑就寫「${SKIP}：原因」`];
}
const LOOKED = /找過(的)?工具/;
function toolIssues({ added, newLogs, alike = () => [] }) {
  const t = added.filter(f => /^tools\/.+\.(cjs|mjs|js|py)$/.test(f));
  if (!t.length || newLogs.some(s => LOOKED.test(s))) return [];
  return t.map(f => `加了新工具 ${f}，這次的日誌沒有寫先找過什麼。最像的是 ${alike(f).join("、") || "（沒有像的）"}：先看能不能改進它們。真的不能用，在日誌寫「找過工具：看了哪幾支、為什麼不能用」（npm run tool -- 關鍵字 可以再找）`);
}
function main(argv) {
  const bi = argv.indexOf("--base");
  if (bi < 0) { console.log("點擊檢查：要給 --base 分支"); return 0; }
  const { execFileSync } = require("../dev/child.cjs");
  const diff = filter => String(execFileSync("git", ["-c", "core.quotepath=false", "diff", "--name-only", "--diff-filter=" + filter, `${argv[bi + 1]}...HEAD`], { cwd: ROOT, encoding: "utf8" })).split("\n").filter(Boolean);
  const logs = diff("A").filter(f => /^docs\/維護日誌\/.+\.md$/.test(f)).map(f => fs.readFileSync(path.join(ROOT, f), "utf8"));
  const T = require("../dev/find_tool.cjs"); let list = null; const alike = f => { list = list || T.rows(); const me = list.find(r => r.file === f); return me ? T.like(list, me.head, f).map(r => r.file) : []; };
  const bad = [...proofIssues({ changed: diff("ACMR"), newLogs: logs }), ...toolIssues({ added: diff("A"), newLogs: logs, alike })];
  bad.forEach(b => console.log("✗ " + b));
  if (!bad.length) console.log("日誌要交代的：都有寫");
  return bad.length ? 1 : 0;
}
module.exports = { proofIssues, toolIssues, SKIP, NOTE };
if (require.main === module) process.exit(main(process.argv.slice(2)));
