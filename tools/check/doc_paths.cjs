// 引用的文件路徑要存在（翊文 11-29：docs 重整後，引用不存在的路徑要擋）
// 掃 git 追蹤的文字檔，找「docs/….md」和「content/….md」這種路徑，檔案不存在就報。
// 維護日誌、決定紀錄是歷史，裡面引用的舊路徑只印警告（npm test 不擋）；其他地方的壞路徑報錯。
// 用法：node tools/check/doc_paths.cjs
const fs = require("fs"), path = require("path");
const { execFileSync } = require("../dev/child.cjs");
const ROOT = path.join(__dirname, "..", "..");
const TEXT = /\.(md|json|js|cjs|mjs|ya?ml|html|css|txt)$/i;
const REF = /(?:docs|content)\/[^\s`'"()（）<>[\]，。、；：「」|*\\]+?\.md/g;
const HISTORY = /^docs\/(維護日誌|決定)\/|^docs\/規則\/改名對照\.md$|^tools\/dev\/clean_stale\.cjs$/; // 改名對照、clean_stale 的 STALE 本來就在列舊名
// 故意寫的例子、範本裡的佔位字（不是真的檔）
const ALLOW = [/docs\/維護日誌\/年份\//, /月-日_作者_主題/, /NNNN-/, /<[^>]*>/, /\.\.\./, /…/, /XXX/, /\$\{/, /短標題/, /別的清單/];
// 本機產生、不進 git 的檔（npm run log:index、fx_report 產生）
const GENERATED = ["docs/維護日誌/README.md", "docs/素材/音效與特效總表.md"];
// 測試裡的假路徑不查
const SKIP_FILES = /^test\//;

function refsIn(text) { return [...new Set(text.match(REF) || [])].filter(r => !ALLOW.some(a => a.test(r)) && !GENERATED.includes(r)); }
function scan(files = null) {
  const list = files || execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8" }).split("\u0000").filter(f => f && TEXT.test(f));
  const errors = [], warnings = [];
  for (const f of list) {
    if (!files && SKIP_FILES.test(f)) continue;
    const p = path.join(ROOT, f);
    if (!fs.existsSync(p)) continue;
    for (const r of refsIn(fs.readFileSync(p, "utf8"))) {
      if (fs.existsSync(path.join(ROOT, r))) continue;
      (HISTORY.test(f) ? warnings : errors).push(`${f}：引用的 ${r} 不存在`);
    }
  }
  return { errors, warnings };
}
module.exports = { REF, refsIn, scan };
if (require.main === module) {
  const { errors, warnings } = scan();
  if (process.argv.includes("--all")) warnings.forEach(x => console.log("警告 " + x));
  errors.forEach(x => console.log("✗ " + x));
  console.log(errors.length ? `文件路徑：${errors.length} 個引用不存在` : `文件路徑：都對（維護日誌、決定裡的舊路徑 ${warnings.length} 個只警告，--all 列出）`);
  process.exit(errors.length ? 1 : 0);
}
