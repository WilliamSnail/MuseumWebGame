// 逐檔表：docs/規則/檔案表.md（每支程式一行：路徑＋檔頭註解的第一句；11-29，架構.md 的逐檔表漏了 90 支）
// 用法：node tools/content/file_index.cjs           重寫
//       node tools/content/file_index.cjs --check   只檢查是不是最新（npm test 跑；新增、改名、刪檔、改了檔頭第一句就要重跑）
// 說明從檔頭註解來：檔案第一段註解裡第一句有中文的話。沒寫的會標「（檔頭沒寫用途）」，順手補上。
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const OUT = path.join(ROOT, "docs", "規則", "檔案表.md");
const SECTIONS = [
  ["shared：規則（純函式）", /^shared\/.*\.js$/],
  ["web/src：畫面", /^web\/src\/(?!css\/|assets\/).*\.js$/],
  ["functions：伺服器", /^functions\/(?!node_modules\/|shared\/).*\.js$/],
  ["tools：腳本", /^tools\/.*\.(c|m)?js$/],
];
function listFiles() {
  const { execFileSync } = require("../dev/child.cjs");
  const ls = args => execFileSync("git", ["-c", "core.quotepath=off", "ls-files", ...args], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);
  return [...new Set([...ls([]), ...ls(["-o", "--exclude-standard"])])].filter(f => fs.existsSync(path.join(ROOT, f))); // 還沒 add 的新檔也算；刪掉的不算
}
// 檔頭註解的第一句（有中文的那行），去掉註解符號和裝飾
function headOf(text) {
  const lines = String(text).split("\n").slice(0, 25);
  for (const raw of lines) {
    const l = raw.trim();
    if (!l || /^#!/.test(l) || /^["']use strict["'];?$/.test(l)) continue;
    if (!/^(\/\/|\/\*|\*)/.test(l)) break; // 註解結束了
    const s = l.replace(/^\/\*+|\*+\/$|^\*+|^\/\/+/g, "").replace(/[=\-─]{3,}/g, "").trim();
    if (/[一-鿿]/.test(s)) return s.length > 90 ? s.slice(0, 90) + "…" : s;
  }
  return "";
}
function render(files, read = f => fs.readFileSync(path.join(ROOT, f), "utf8")) {
  const out = ["# 檔案表（自動產生）", "",
    "> 由 `node tools/content/file_index.cjs` 產生，**不要手改**：要改說明就改那支檔開頭的註解，再重跑。npm test 會擋過期的表。",
    "> 程式怎麼分、從哪個函式開始讀：`docs/規則/架構.md` 第 2、4 節。", ""];
  let missing = 0;
  for (const [title, re] of SECTIONS) {
    const fs_ = files.filter(f => re.test(f)).sort();
    out.push(`## ${title}（${fs_.length}）`, "", "| 檔 | 用途 |", "|---|---|");
    for (const f of fs_) { let h = ""; try { h = headOf(read(f)); } catch (e) { /* 讀不到 */ } if (!h) missing++; out.push(`| \`${f}\` | ${(h || "（檔頭沒寫用途）").split("|").join("／")} |`); }
    out.push("");
  }
  out.splice(4, 0, `> 共 ${files.filter(f => SECTIONS.some(([, re]) => re.test(f))).length} 支；檔頭沒寫用途的 ${missing} 支。`, "");
  return out.join("\n");
}
function check() {
  const want = render(listFiles()), have = fs.existsSync(OUT) ? fs.readFileSync(OUT, "utf8") : "";
  return want === have ? [] : ["docs/規則/檔案表.md 不是最新的：跑 node tools/content/file_index.cjs（新增、改名、刪檔或改了檔頭第一句）"];
}
function write() { fs.writeFileSync(OUT, render(listFiles())); }
module.exports = { headOf, render, check, write, SECTIONS };
if (require.main === module) {
  if (process.argv.includes("--check")) { const e = check(); e.forEach(x => console.log("✗ " + x)); console.log(e.length ? "檔案表：過期" : "檔案表：最新"); process.exit(e.length ? 1 : 0); }
  fs.writeFileSync(OUT, render(listFiles())); console.log("寫好 docs/規則/檔案表.md");
}
