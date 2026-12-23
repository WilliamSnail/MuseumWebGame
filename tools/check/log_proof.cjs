// 日誌要交代的事（PR 才查）：改了樣式要寫點擊檢查的結果；加了新工具要寫先找過什麼；修了東西要寫坑記在哪。
// 一、改了畫面樣式，就要真的跑過 npm run ui:reach（12-23 翊文：「我們自己的 session 在設計介面時以後也會自動參考這個筆記嗎」）
//   node tools/check/log_proof.cjs --base <分支>   這個 PR 改了 web/src/css/ 底下的樣式，這次新增的日誌就要寫到「ui:reach」（量了哪些畫面、哪些尺寸、結果）
//   真的不用跑（只改顏色、註解），在日誌寫「點擊檢查不用跑：原因」。做法和尺寸在 docs/規則/介面開發問題筆記.md
// 二、加了新工具（tools/ 底下新的程式），日誌要寫「找過工具：搜了什麼、為什麼現成的不能用」（12-23 翊文：「我為什麼沒有先用工具」）。先跑 npm run tool -- 關鍵字
// 三、修了東西（類型是修正、伺服器）或改了樣式，日誌要寫「坑寫在：哪份筆記」，而且這個 PR 真的改到那份（12-23 翊文：「會自動寫嗎以後的流程如果找到這些問題」；那三天四十幾篇修正只有 3 篇寫回筆記）
//   寫成檢查或測試也算。真的沒有新的坑，寫「坑寫在：沒有新的，原因」。哪種坑寫哪份：docs/規則/踩過的坑.md 開頭的表
"use strict";
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", ".."), NOTE = "docs/規則/介面開發問題筆記.md", SKIP = "點擊檢查不用跑";
// changed：這個 PR 改到的檔；newLogs：這次新增的日誌內容
function proofIssues({ changed, newLogs }) {
  const css = changed.filter(f => /^web\/src\/css\/.+\.css$/.test(f));
  if (!css.length || newLogs.some(s => /ui:reach|cloud -- reach/.test(s) || s.includes(SKIP))) return [];
  return [`改了樣式（${css.slice(0, 4).join("、")}${css.length > 4 ? ` 等 ${css.length} 支` : ""}），這次的日誌沒有寫點擊檢查的結果。先讀 ${NOTE}，再跑 npm run cloud -- reach --screens 改到的畫面（在 GitHub 上跑），把量了什麼、結果寫進日誌；真的不用跑就寫「${SKIP}：原因」`];
}
const LOOKED = /找過(的)?工具/;
function toolIssues({ added, newLogs, alike = () => [] }) {
  const t = added.filter(f => /^tools\/.+\.(cjs|mjs|js|py)$/.test(f));
  if (!t.length || newLogs.some(s => LOOKED.test(s))) return [];
  return t.map(f => `加了新工具 ${f}，這次的日誌沒有寫先找過什麼。最像的是 ${alike(f).join("、") || "（沒有像的）"}：先看能不能改進它們。真的不能用，在日誌寫「找過工具：看了哪幾支、為什麼不能用」（npm run tool -- 關鍵字 可以再找）`);
}
// logs：這次新增的日誌 [{ file, text }]
const PIT_DOCS = ["docs/規則/介面開發問題筆記.md", "docs/規則/介面設計原則.md", "docs/規則/經濟系統的坑.md", "docs/操作/伺服器除錯.md", "docs/規則/踩過的坑.md"], PIT = /坑寫在[：:]\s*(.+)/;
function pitIssues({ changed, logs }) {
  const css = changed.some(f => /^web\/src\/css\/.+\.css$/.test(f)), how = `哪種坑寫哪份看 docs/規則/踩過的坑.md 開頭的表。寫好筆記，再在日誌「給下一個人」加一行「坑寫在：那份的路徑」；真的沒有新的，寫「坑寫在：沒有新的，原因」`, bad = [];
  for (const { file, text } of logs) {
    const type = (/^類型: *(\S+)/m.exec(text) || [])[1], name = file.split("/").pop(); if (!["修正", "伺服器"].includes(type) && !css) continue;
    const said = (PIT.exec(text.replace(/<!--[\s\S]*?-->/g, "")) || [])[1];
    if (!said) { bad.push(`${name}：沒有寫這次踩到的坑記在哪。${how}`); continue; }
    const none = /^沒有新的[，,：:]?\s*(.*)/.exec(said);
    if (none) { if (none[1].trim().length < 6) bad.push(`${name}：寫了「沒有新的」，要加原因`); continue; }
    if (!changed.some(f => (PIT_DOCS.includes(f) || /^(tools\/check|test)\//.test(f)) && (said.includes(f) || said.includes(f.split("/").pop().replace(/\.md$/, ""))))) bad.push(`${name}：說坑寫在「${said.slice(0, 60)}」，但這個 PR 沒有改到那份。${how}`);
  }
  return bad;
}
function main(argv) {
  const bi = argv.indexOf("--base");
  if (bi < 0) { console.log("點擊檢查：要給 --base 分支"); return 0; }
  const { execFileSync } = require("../dev/child.cjs");
  const diff = filter => String(execFileSync("git", ["-c", "core.quotepath=false", "diff", "--name-only", "--diff-filter=" + filter, `${argv[bi + 1]}...HEAD`], { cwd: ROOT, encoding: "utf8" })).split("\n").filter(Boolean);
  const files = diff("A").filter(f => /^docs\/維護日誌\/\d{4}\/.+\.md$/.test(f)).map(f => ({ file: f, text: fs.readFileSync(path.join(ROOT, f), "utf8") })), logs = files.map(x => x.text);
  const T = require("../dev/find_tool.cjs"); let list = null; const alike = f => { list = list || T.rows(); const me = list.find(r => r.file === f); return me ? T.like(list, me.head, f).map(r => r.file) : []; };
  const bad = [...proofIssues({ changed: diff("ACMR"), newLogs: logs }), ...toolIssues({ added: diff("A"), newLogs: logs, alike }), ...pitIssues({ changed: diff("ACMR"), logs: files })];
  bad.forEach(b => console.log("✗ " + b));
  if (!bad.length) console.log("日誌要交代的：都有寫");
  return bad.length ? 1 : 0;
}
module.exports = { proofIssues, toolIssues, pitIssues, PIT_DOCS, SKIP, NOTE };
if (require.main === module) process.exit(main(process.argv.slice(2)));
