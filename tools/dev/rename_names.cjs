// 改檔名，連「只寫檔名」的引用一起改（11-29：move_paths 只換完整路徑，import 的相對路徑、文件裡只寫檔名的換不到）
// 用法：node tools/dev/rename_names.cjs 對照.json [--dry]
//   對照.json：{ "舊的完整路徑": "新的完整路徑", … }。會 git mv，再把 repo 裡的「舊檔名」（含、不含副檔名）換成新的。
//   維護日誌、決定紀錄是歷史，不改；舊名 → 新名寫進 docs/規則/改名對照.md，讓舊紀錄查得到。
const fs = require("fs"), path = require("path");
const { execFileSync } = require("./child.cjs");
const { rewrite } = require("./move_paths.cjs");
const ROOT = path.join(__dirname, "..", "..");
const TEXT = /\.(md|json|js|cjs|mjs|ya?ml|html|css|txt)$/i;
const HISTORY = /^docs\/(維護日誌|決定)\//;
const NOTE = path.join(ROOT, "docs", "規則", "改名對照.md");
function pairsOf(map) {
  const out = [];
  for (const [from, to] of Object.entries(map)) {
    out.push([from, to]); // 完整路徑
    const a = path.posix.basename(from), b = path.posix.basename(to);
    out.push([a, b]); // 只寫檔名
    const ea = a.replace(/\.[^.]+$/, ""), eb = b.replace(/\.[^.]+$/, "");
    if (ea !== a && ea.length >= 6) out.push([ea, eb]); // 不含副檔名（ui_rooms_main 這種）
  }
  return out;
}
function main() {
  const args = process.argv.slice(2), dry = args.includes("--dry"), file = args.find(a => !a.startsWith("--"));
  const map = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "")), pairs = pairsOf(map);
  for (const [from, to] of Object.entries(map)) {
    if (!fs.existsSync(path.join(ROOT, from))) throw new Error("找不到：" + from);
    if (fs.existsSync(path.join(ROOT, to))) throw new Error("已經有了：" + to);
  }
  const files = execFileSync("git", ["-c", "core.quotepath=off", "ls-files"], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(f => f && TEXT.test(f) && !HISTORY.test(f));
  const changed = [];
  for (const f of files) {
    const p = path.join(ROOT, f); if (!fs.existsSync(p)) continue;
    const a = fs.readFileSync(p, "utf8"), b = rewrite(a, pairs);
    if (a !== b) { changed.push(f); if (!dry) fs.writeFileSync(p, b); }
  }
  if (!dry) {
    for (const [from, to] of Object.entries(map)) { fs.mkdirSync(path.dirname(path.join(ROOT, to)), { recursive: true }); execFileSync("git", ["mv", from, to], { cwd: ROOT }); }
    const head = fs.existsSync(NOTE) ? fs.readFileSync(NOTE, "utf8") : "# 改名對照\n\n> 檔案改過名字的對照。維護日誌、決定紀錄是歷史，裡面還寫舊名；照這張查現在叫什麼。\n\n| 舊名 | 新名 | 哪天 |\n|---|---|---|\n";
    const { todayStr } = require(path.join(ROOT, "test", "load_shared.cjs")).load();
    fs.writeFileSync(NOTE, head + Object.entries(map).map(([a, b]) => `| \`${a}\` | \`${b}\` | ${todayStr()} |`).join("\n") + "\n");
  }
  console.log(`${dry ? "（試跑）" : ""}改名 ${Object.keys(map).length} 個，改了 ${changed.length} 個檔的引用（歷史不改）`);
  if (dry) changed.forEach(f => console.log("  " + f));
}
module.exports = { pairsOf };
if (require.main === module) { try { main(); } catch (e) { console.error("✗ " + e.message); process.exit(1); } }
