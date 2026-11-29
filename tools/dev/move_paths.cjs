// 搬檔案、改名，順便把 repo 裡所有引用舊路徑的地方換成新路徑（翊文 11-29：「資料夾結構或檔案命名和 index 重整」）
// 用法：node tools/dev/move_paths.cjs 對照.json [--dry] [--refs-only]
//   對照.json：{ "舊路徑": "新路徑", … }，路徑從 repo 根目錄算、用 /；資料夾也可以（整個搬）
// 做的事：git mv 每壹組；再掃 git 追蹤的文字檔（md、json、js、cjs、mjs、yml、yaml、html、css、txt），把舊路徑換成新路徑（長的先換）。
// --dry 只印會改哪些檔，不動。
const fs = require("fs"), path = require("path");
const { execFileSync } = require("./child.cjs");
const ROOT = path.join(__dirname, "..", "..");
const TEXT = /\.(md|json|js|cjs|mjs|ya?ml|html|css|txt)$/i;

// 把文字裡的舊路徑換成新路徑：長的先換，避免「a/b」先換掉「a/b/c」的前半
function rewrite(text, pairs) {
  const sorted = [...pairs].sort((a, b) => b[0].length - a[0].length);
  // 先換成記號再換回來，避免新路徑又被別的舊路徑換到
  let out = text;
  sorted.forEach(([from], i) => { out = out.split(from).join(`\u0000${i}\u0000`); });
  sorted.forEach(([, to], i) => { out = out.split(`\u0000${i}\u0000`).join(to); });
  return out;
}
function tracked() {
  return execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8" }).split("\u0000").filter(f => f && TEXT.test(f));
}
function main() {
  const args = process.argv.slice(2), dry = args.includes("--dry"), file = args.find(a => !a.startsWith("--"));
  if (!file) { console.error("用法：node tools/dev/move_paths.cjs 對照.json [--dry]"); process.exit(1); }
  const refsOnly = args.includes("--refs-only"); // 只改引用（舊路徑早就不在了、引用沒跟上的）：新路徑要已經存在
  const map = JSON.parse(fs.readFileSync(file, "utf8")), pairs = Object.entries(map);
  for (const [from, to] of pairs) {
    if (refsOnly) { if (!fs.existsSync(path.join(ROOT, to))) throw new Error(`新路徑不存在：${to}`); continue; }
    if (!fs.existsSync(path.join(ROOT, from))) throw new Error(`找不到：${from}`);
    if (fs.existsSync(path.join(ROOT, to))) throw new Error(`已經有了：${to}`);
  }
  const changed = [];
  for (const f of tracked()) {
    const p = path.join(ROOT, f);
    if (!fs.existsSync(p)) continue;
    const before = fs.readFileSync(p, "utf8"), after = rewrite(before, pairs);
    if (after !== before) { changed.push(f); if (!dry) fs.writeFileSync(p, after); }
  }
  if (!dry && !refsOnly) for (const [from, to] of pairs) {
    fs.mkdirSync(path.dirname(path.join(ROOT, to)), { recursive: true });
    execFileSync("git", ["mv", from, to], { cwd: ROOT });
  }
  console.log(`${dry ? "（試跑）" : ""}搬了 ${pairs.length} 組，改了 ${changed.length} 個檔的引用`);
  if (dry) changed.forEach(f => console.log("  " + f));
}
module.exports = { rewrite };
if (require.main === module) { try { main(); } catch (e) { console.error("✗ " + e.message); process.exit(1); } }
