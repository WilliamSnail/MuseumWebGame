// 文件裡引號外的「壹」改成一般的「一」（AGENTS.md：文件、日誌、註解用「一」；code_rules 第 11 條擋新加的行）
// 「」『』和反引號裡的是在引用遊戲的字，不動；世界擴展準則的定案事實列（| F01 |）是原句，不動。
// 用法：node tools/dev/doc_yi_fix.cjs 檔案…        直接改那幾個檔
//       node tools/dev/doc_yi_fix.cjs --changed     只改 code_rules 第 11 條報出來的行（這個分支新加的行）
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
// 只改 code_rules 第 11 條報出來的行（新加的行），不碰舊的內容和自動產生的檔
function fixChanged() {
  const { execFileSync } = require("./child.cjs");
  let out = "";
  try { out = execFileSync(process.execPath, ["tools/check/code_rules.cjs", "--only", "11"], { cwd: ROOT, encoding: "utf8" }); } catch (e) { out = String(e.stdout || ""); }
  const hits = new Map();
  for (const m of out.matchAll(/✗ ([^:\s]+\.md):(\d+)：/g)) { if (!hits.has(m[1])) hits.set(m[1], []); hits.get(m[1]).push(+m[2]); }
  const done = [];
  for (const [file, lns] of hits) {
    const p = path.join(ROOT, file), arr = fs.readFileSync(p, "utf8").split("\n");
    lns.forEach(ln => { arr[ln - 1] = fixLine(arr[ln - 1]); });
    fs.writeFileSync(p, arr.join("\n"));
    done.push(`${file}：${lns.length} 行`);
  }
  return done;
}
module.exports = { fixLine, fixText, fixFile, fixChanged };
if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.includes("--changed")) { const d = fixChanged(); console.log(d.length ? "改了：\n" + d.join("\n") : "沒有要改的"); process.exit(0); }
  const files = args.filter(a => !a.startsWith("--"));
  if (!files.length) { console.log("用法：node tools/dev/doc_yi_fix.cjs 檔案… 或 --changed"); process.exit(0); }
  let total = 0;
  for (const f of files) { const n = fixFile(f); if (n) { total += n; console.log(`改了 ${f}：${n} 行`); } }
  console.log(total ? `共改了 ${total} 行` : "沒有要改的");
}
