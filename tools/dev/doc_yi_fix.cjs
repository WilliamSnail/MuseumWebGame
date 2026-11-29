// 文件裡引號外的「壹」改成一般的「一」（AGENTS.md：文件、日誌、註解用「一」；code_rules 第 11 條擋新加的行）
// 「」『』和反引號裡的是在引用遊戲的字，不動；世界擴展準則的定案事實列（| F01 |）是原句，不動。
// 用法：node tools/dev/doc_yi_fix.cjs 檔案…        直接改那幾個檔
//       node tools/dev/doc_yi_fix.cjs --changed     改這個分支新加或改過的 .md（照 code_rules 第 11 條的範圍）
// doc:new 寫日誌時也會先過這一關。
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const BT = String.fromCharCode(96);
const QUOTED = new RegExp("(「[^」]*」|『[^』]*』|" + BT + "[^" + BT + "]*" + BT + ")");
const FACT_ROW = /^\|\s*F\d+\s*\|/;
const SKIP = "壹檢查略過";
function fixLine(line) {
  if (FACT_ROW.test(line) || line.includes(SKIP)) return line;
  return line.split(QUOTED).map((seg, i) => (i % 2 ? seg : seg.split("壹").join("一"))).join("");
}
function fixText(text) { let open = false; return String(text).split("\n").map(l => { if (l.trim().startsWith("```")) { open = !open; return l; } return open ? l : fixLine(l); }).join("\n"); } // ``` 程式區塊不動
function fixFile(f) {
  const p = path.isAbsolute(f) ? f : path.join(ROOT, f), a = fs.readFileSync(p, "utf8"), b = fixText(a);
  if (a !== b) fs.writeFileSync(p, b);
  return a === b ? 0 : a.split("\n").filter((l, i) => l !== b.split("\n")[i]).length;
}
function changedDocs() {
  const { execFileSync } = require("./child.cjs");
  const git = args => execFileSync("git", ["-c", "core.quotepath=off", ...args], { cwd: ROOT, encoding: "utf8" });
  let base = "";
  try { base = git(["merge-base", "origin/main", "HEAD"]).trim(); } catch (e) { return []; }
  const names = new Set([...git(["diff", "--name-only", base]).split("\n"), ...git(["ls-files", "-o", "--exclude-standard"]).split("\n")].filter(Boolean));
  return [...names].filter(f => /^(docs\/.*|README|AGENTS|[^/]+\/README)\.md$/.test(f) && !/^docs\/規劃\/劇情\/舊內容原文索引\/|^docs\/決定\/README\.md$/.test(f) && fs.existsSync(path.join(ROOT, f)));
}
module.exports = { fixLine, fixText, fixFile, changedDocs };
if (require.main === module) {
  const args = process.argv.slice(2), files = args.includes("--changed") ? changedDocs() : args.filter(a => !a.startsWith("--"));
  if (!files.length) { console.log("用法：node tools/dev/doc_yi_fix.cjs 檔案… 或 --changed"); process.exit(0); }
  let total = 0;
  for (const f of files) { const n = fixFile(f); if (n) { total += n; console.log(`改了 ${f}：${n} 行`); } }
  console.log(total ? `共改了 ${total} 行` : "沒有要改的");
}
