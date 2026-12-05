// 搬檔案、改名，順便把 repo 裡所有引用舊路徑的地方換成新路徑（翊文 11-29：「資料夾結構或檔案命名和 index 重整」）
// 用法：node tools/dev/move_paths.cjs 對照.json [--dry] [--refs-only]
//   對照.json：{ "舊路徑": "新路徑", … }，路徑從 repo 根目錄算、用 /；資料夾也可以（整個搬）
// 做的事：git mv 每壹組；再掃 git 追蹤的文字檔（md、json、js、cjs、mjs、yml、yaml、html、css、txt），把舊路徑換成新路徑（長的先換）。
// --dry 只印會改哪些檔，不動。
// 12-05 起：程式的相對 import 和 path.join(__dirname, "..", …) 的字串（"./x.js"、"../casino/core.js"）照搬家前後的位置重算；搬完自動在 docs/規則/改名對照.md 加幾行。
// 換不到的：只寫「casino/stock.js」這種沒有 shared/ 開頭的短路徑（例如 test/load_shared.cjs 的 ORDER），搬完 grep 舊名自己補。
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
    if (f === RENAMES_DOC) continue; // 改名對照的「舊名」那欄本來就是舊路徑，不換（12-05 重跑 --refs-only 把它換掉過）
    const p = path.join(ROOT, f);
    if (!fs.existsSync(p)) continue;
    const before = fs.readFileSync(p, "utf8"), after = rewrite(before, pairs);
    if (after !== before) { changed.push(f); if (!dry) fs.writeFileSync(p, after); }
  }
  if (!dry && !refsOnly) for (const [from, to] of pairs) {
    fs.mkdirSync(path.dirname(path.join(ROOT, to)), { recursive: true });
    execFileSync("git", ["mv", from, to], { cwd: ROOT });
  }
  // 程式裡的相對路徑（"./stock_in.js"、"../casino/core.js"）：上面只換得到完整路徑，這裡照搬家前後的位置重算（12-05 股票搬家）
  let rel = 0;
  if (!dry && !refsOnly) for (const f of tracked().filter(f => CODE.test(f))) {
    const p = path.join(ROOT, f);
    if (!fs.existsSync(p)) continue;
    const before = fs.readFileSync(p, "utf8"), after = fixDirname(fixRel(before, oldPathOf(f, pairs), f, pairs), oldPathOf(f, pairs), f, pairs);
    if (after !== before) { fs.writeFileSync(p, after); rel++; }
  }
  if (!dry && !refsOnly) logRenames(pairs);
  console.log(`${dry ? "（試跑）" : ""}搬了 ${pairs.length} 組，改了 ${changed.length} 個檔的引用` + (rel ? `，重算了 ${rel} 個檔的相對 import` : ""));
  if (dry) changed.forEach(f => console.log("  " + f));
}
const CODE = /\.(js|cjs|mjs)$/;
// 搬完記進 docs/規則/改名對照.md（日誌、決定裡還寫舊名，照這張查）
const RENAMES_DOC = "docs/規則/改名對照.md";
function renameRows(pairs, day) { return pairs.map(([from, to]) => `| \`${from}\` | \`${to}\` | ${day} |`).join("\n"); }
function logRenames(pairs) {
  const p = path.join(ROOT, RENAMES_DOC);
  if (!fs.existsSync(p)) return;
  const day = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10); // 台灣日期
  fs.writeFileSync(p, fs.readFileSync(p, "utf8").replace(/\n*$/, () => "\n" + renameRows(pairs, day) + "\n"));
}
// 路徑照對照表換（檔案或整個資料夾）；沒搬的原樣回傳
function mapPath(p, pairs) {
  for (const [from, to] of pairs) {
    if (p === from) return to;
    if (p.startsWith(from + "/")) return to + p.slice(from.length);
  }
  return p;
}
// 新位置 → 搬家前的位置（反查對照表）
function oldPathOf(p, pairs) {
  for (const [from, to] of pairs) {
    if (p === to) return from;
    if (p.startsWith(to + "/")) return from + p.slice(to.length);
  }
  return p;
}
// 一支檔的相對 import／require：從舊位置解出指到哪支檔，換成搬家後的路徑，再從新位置算相對路徑。純函式，測試直接叫
function fixRel(text, oldFile, newFile, pairs, exists = p => fs.existsSync(path.join(ROOT, p))) {
  const re = /((?:from|import|require\()\s*\(?\s*)(["'])(\.{1,2}\/[^"'\n]+)\2/g;
  return text.replace(re, (all, pre, q, spec) => {
    const was = path.posix.normalize(path.posix.join(path.posix.dirname(oldFile), spec)), target = mapPath(was, pairs);
    if (oldFile === newFile && target === was) return all; // 兩邊都沒搬：原樣留著
    if (target === was && !exists(was)) return all; // 指到不存在的檔：多半是寫在字串裡、在別的資料夾跑的程式（12-05 local_game 的 import('./index.js') 被改壞過），不動
    let next = path.posix.relative(path.posix.dirname(newFile), target);
    if (!next.startsWith(".")) next = "./" + next;
    return next === spec ? all : pre + q + next + q;
  });
}
// path.join(__dirname, "..", "..", "content") 這種：照搬家前後的位置重算後面的字串參數（12-05 tools、模擬分子資料夾）。
// 只看緊接在 __dirname 後面、寫死的字串；遇到變數就停，後面的不動（印出來的清單要自己看）
function fixDirname(text, oldFile, newFile, pairs) {
  return text.replace(/__dirname((?:\s*,\s*"[^"\n]*")+)/g, (all, args) => {
    const segs = [...args.matchAll(/"([^"\n]*)"/g)].map(m => m[1]);
    const was = path.posix.normalize(path.posix.join(path.posix.dirname(oldFile), ...segs)), target = mapPath(was, pairs);
    if (oldFile === newFile && target === was) return all;
    const next = path.posix.relative(path.posix.dirname(newFile), target);
    return "__dirname" + (next ? next.split("/").map(s => `, "${s}"`).join("") : "");
  });
}
module.exports = { rewrite, fixRel, fixDirname, renameRows };
if (require.main === module) { try { main(); } catch (e) { console.error("✗ " + e.message); process.exit(1); } }
