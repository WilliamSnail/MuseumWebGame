// 日誌要交代的事（PR 才查）：改了樣式要寫點擊檢查的結果；加了新工具要寫先找過什麼；修了東西要寫坑記在哪。
// 一、改了畫面樣式，就要真的跑過 npm run ui:reach（12-23 翊文：「我們自己的 session 在設計介面時以後也會自動參考這個筆記嗎」）
//   node tools/check/log_proof.cjs --base <分支>   這個 PR 改了 web/src/css/ 底下的樣式，這次新增的日誌就要寫到「ui:reach」（量了哪些畫面、哪些尺寸、結果）
//   真的不用跑（只改顏色、註解），在日誌寫「點擊檢查不用跑：原因」。做法和尺寸在 docs/規則/介面開發問題筆記.md
// 二、加了新工具（tools/ 底下新的程式），日誌要寫「找過工具：搜了什麼、為什麼現成的不能用」（12-23 翊文：「我為什麼沒有先用工具」）。先跑 npm run tool -- 關鍵字
// 三、修了東西（類型是修正、伺服器）或改了樣式，日誌要寫「坑寫在：哪份筆記」，而且這個 PR 真的改到那份（12-23 翊文：「會自動寫嗎以後的流程如果找到這些問題」；那三天四十幾篇修正只有 3 篇寫回筆記）
//   寫成檢查或測試也算。真的沒有新的坑，寫「坑寫在：沒有新的，原因」。哪種坑寫哪份：docs/規則/踩過的坑.md 開頭的表
// 四、改了程式，這個分支要動過 docs/未來更新.md（開工時寫、做完刪；同一個分支加了又刪也算），而且不能留著寫了這個分支名字的那一行（12-24 翊文：
//   「看一下流程為什麼有缺漏讓你沒有寫」；12-22～12-24 改程式的 203 個 PR 只有 113 個動過，提醒寫在 ship 裡，還被 --brief 濾掉）。真的不用寫，日誌寫「路線圖不用寫：原因」
// 五、路線圖新加的 ⬜🔶 行，「誰」寫的 session 不是負責那一塊的、又沒寫「自己做：原因」（12-24 翊文：「你有分配給底下哦的session 一起分工嗎」）。字的表在 tools/dev/owners.cjs
// 六、日誌引了翊文的一句話，路線圖有一行也引了，或日誌的題目跟那一行九成一樣（tools/dev/road_match.cjs），這個 PR 卻沒動那一行：做完忘了刪（12-24 日報排版、模擬接上排隊）
"use strict";
const fs = require("fs"), path = require("path");
const ROAD = "docs/未來更新.md";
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
// base：分支開出來那時候的路線圖。只看新加的行，不翻舊帳；退掉壞掉的改動不擋
function ownerIssues({ base, roadmap, subjects = [] }) {
  if (subjects.some(s => /^Revert "/.test(s))) return [];
  const O = require("../dev/owners.cjs");
  return O.roadOwners(roadmap, O.freshSince(base)).map(x => `${ROAD}:${x.n} 這一行平常是 ${x.owner} 負責，寫的是「誰 ${x.who}」：「${x.line.slice(0, 50)}」。改寫「誰 ${x.owner}」、交代寫成 .claude/交接/ 的檔、傳訊息；要自己做，那一行加「（自己做：原因）」`);
}
// changed：這個 PR 改到的檔；touched：分支每一個提交碰過的檔；roadmap：現在的未來更新；branch：分支名字；subjects：分支每一個提交的標題；isContent：內容和內容產生的檔（changed_files.cjs，每日排程不用管）
const NOROAD = /路線圖不用寫[：:]\s*\S.{4,}/;
function roadIssues({ changed, touched, logs, roadmap = "", branch = "", subjects = [], isContent = () => false }) {
  if (subjects.some(s => /^Revert "/.test(s))) return []; // 退掉壞掉的改動要快（決定 0024），不擋
  if (!changed.some(f => /^(shared|web\/src|functions|tools|test|\.github)\//.test(f) && !isContent(f))) return [];
  const left = branch && roadmap.split("\n").find(l => l.includes("分支 `" + branch + "`"));
  if (left) return [`${ROAD} 還留著這個分支的那一行：「${left.trim().slice(0, 60)}」。做完就整行刪掉；還有後面的步驟就改寫成剩下的，把分支名字拿掉`];
  if (touched.includes(ROAD) || logs.some(x => NOROAD.test(x.text.replace(/<!--[\s\S]*?-->/g, "")))) return [];
  return [`改了程式，這個分支從頭到尾沒動過 ${ROAD}。那裡有這件事的那一行就更新或刪掉；有還沒做的步驟就寫進去；真的都沒有，日誌寫「路線圖不用寫：原因」。下次開工用 npm run wt -- … --road "要做什麼"，會先幫你寫好`];
}
// 日誌「為什麼要改」引的那句話，路線圖有一行也引了，可是這個 PR 連那一行和底下的小項都沒動：多半是做完忘了刪（12-24：日報排版上線了，那行還掛著，因為沒寫分支名字）
// 回頭試過 12-22～12-24 的 295 篇日誌：只中 3 篇，1 篇真的忘了刪。等著的（⏳）12-24 晚上也管：再試 425 個 PR，會中的 3 次都是「九頂鴨舌帽」這種短標題，所以 ⏳ 的題目要夠長才比
const deep = l => /^\s*/.exec(l)[0].length;
const M = require("../dev/road_match.cjs");
function leftIssues({ base = "", roadmap = "", logs, subjects = [] }) {
  if (subjects.some(s => /^Revert "/.test(s))) return [];
  const block = (R, i) => { let j = i + 1; while (j < R.length && /^\s*- /.test(R[j]) && deep(R[j]) > deep(R[i])) j++; return R.slice(i, j).join("\n"); }; // 那一行加底下的小項
  const rows = roadmap.split("\n"), was = base.split("\n"), old = new Set(was.map((_, i) => block(was, i))), bad = [];
  for (const { file = "", text } of logs) {
    if (NOROAD.test(text.replace(/<!--[\s\S]*?-->/g, ""))) continue;
    const topic = M.titleOf(file);
    const why = (text.split("## 為什麼要改")[1] || "").split("\n## ")[0], said = [...why.matchAll(/「([^「」]{10,})」/g)].map(m => m[1]);
    rows.forEach((l, i) => { const same = /⬜|🔶|⏳/.test(l) && (said.some(q => l.includes(q)) ? "引同一句話" : topic && (!/⏳/.test(l) || M.pairs(M.headOf(l)).size >= M.LONG) && M.score(topic, M.headOf(l)) >= M.SURE ? "的題目一樣" : ""); if (same && old.has(block(rows, i))) bad.push(`${ROAD} 有一行跟這篇日誌${same}，這個 PR 沒有動它：「${l.trim().slice(0, 60)}」。做完就刪掉；做了一部分就改寫成剩下的；真的不用動，日誌寫「路線圖不用寫：原因」`); });
  }
  return [...new Set(bad)];
}
function main(argv) {
  const bi = argv.indexOf("--base");
  if (bi < 0) { console.log("點擊檢查：要給 --base 分支"); return 0; }
  const { execFileSync } = require("../dev/child.cjs");
  const git = a => String(execFileSync("git", ["-c", "core.quotepath=false", ...a], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28 })).split("\n").filter(Boolean), diff = filter => git(["diff", "--name-only", "--diff-filter=" + filter, `${argv[bi + 1]}...HEAD`]);
  const files = diff("A").filter(f => /^docs\/維護日誌\/\d{4}\/.+\.md$/.test(f)).map(f => ({ file: f, text: fs.readFileSync(path.join(ROOT, f), "utf8") })), logs = files.map(x => x.text);
  const T = require("../dev/find_tool.cjs"); let list = null; const alike = f => { list = list || T.rows(); const me = list.find(r => r.file === f); return me ? T.like(list, me.head, f).map(r => r.file) : []; };
  const roadmap = fs.readFileSync(path.join(ROOT, ROAD), "utf8"), subjects = git(["log", "--no-merges", "--format=%s", `${argv[bi + 1]}..HEAD`]), from = git(["merge-base", argv[bi + 1], "HEAD"])[0];
  const before = String(execFileSync("git", ["show", `${from}:${ROAD}`], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 }));
  const bad = [...ownerIssues({ base: before, roadmap, subjects }), ...leftIssues({ base: before, roadmap, logs: files, subjects }), ...proofIssues({ changed: diff("ACMR"), newLogs: logs }), ...toolIssues({ added: diff("A"), newLogs: logs, alike }), ...pitIssues({ changed: diff("ACMR"), logs: files }),
    ...roadIssues({ changed: diff("ACMRD"), touched: git(["log", "--name-only", "--format=", `${argv[bi + 1]}..HEAD`]), subjects, logs: files, roadmap, branch: process.env.GITHUB_HEAD_REF || git(["rev-parse", "--abbrev-ref", "HEAD"])[0], isContent: require("../release/changed_files.cjs").isContentFile })];
  bad.forEach(b => console.log("✗ " + b));
  if (!bad.length) console.log("日誌要交代的：都有寫");
  return bad.length ? 1 : 0;
}
module.exports = { leftIssues, proofIssues, toolIssues, pitIssues, roadIssues, ownerIssues, PIT_DOCS, SKIP, NOTE };
if (require.main === module) process.exit(main(process.argv.slice(2)));
