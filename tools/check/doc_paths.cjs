// 引用的文件路徑要存在（翊文 11-29：docs 重整後，引用不存在的路徑要擋）
// 掃 git 追蹤的文字檔，找「docs/….md」和「content/….md」這種路徑，檔案不存在就報。
// 維護日誌、決定紀錄是歷史，裡面引用的舊路徑只印警告；其他地方的壞路徑，npm test 會擋。
// 12-23 加（翊文：「會一直過期的文件要怎麼處理」）：還在用的文件裡，寫到的東西都要是真的
//   程式的路徑（`shared/…`、`tools/…`）、指令（npm run 什麼）、「`某支檔` 的 `某個名字`」那支檔裡真的有、引用的決定沒有整篇被取代（有的話同一行要寫新的那篇）
//   規劃開頭的狀態是「已上線」「停掉」的就是歷史，不查（狀態怎麼寫看 doc_shape.cjs）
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
// ---------- 還在用的文件：寫到的東西要是真的 ----------
const OLD_DOC = /^docs\/(維護日誌|決定)\/|^docs\/規劃\/(舊的|劇情\/舊內容原文索引)\/|^docs\/規則\/(改名對照|檔案表)\.md$|^docs\/素材\/README\.md$|^content\/(weeks|notices|story)\//;
const CODE = /(?<![\w/.-])((?:tools|shared|web|functions|test|content)\/[A-Za-z0-9_\-./]+\.(?:json|cjs|mjs|js|py|css|html|yml))(?![\w])/g, NPM = /npm run (?:-s |--silent )?([a-z][\w-]*(?::[\w-]+)*)/g, SYM = /`([\w\-./]*?)([\w-]+\.(?:cjs|js))`\s*(?:裡)?的\s*`([A-Za-z_$][\w$]*)(?:\([^`]*\))?`/g;
const EXAMPLE = /xxx|<[^>]*>|\.\.\.|…|例如|假設|舊名|以前|原本|改名|搬到|拆成|刪掉|拿掉/; // 舉例、講歷史的那一行不查
const DONE = /^>?\s*狀態：(已上線|停掉)/m, headOf = t => t.split("\n").slice(0, 15).join("\n");
// 整篇被取代的決定：{ 舊: 新 }
function replacedOf(decisions) { const o = {}; for (const [f, t] of Object.entries(decisions)) { const n = /(\d{4})-[^/]*$/.exec(f), m = /狀態：\s*\**被第?\s*(\d{4})/.exec(t); if (n && m) o[n[1]] = m[1]; } return o; }
// docs：{ 檔: 內容 }；env：{ files: 全部的檔, npm: 指令名, read, replaced }
function facts(docs, env) {
  const bad = [], set = new Set(env.files), base = {}, cache = {}, src = f => (cache[f] = cache[f] || env.read(f)); env.files.forEach(f => (base[path.posix.basename(f)] = base[path.posix.basename(f)] || []).push(f));
  const cite = Object.keys(env.replaced).length ? new RegExp("(?:決定|第)\\s*(" + Object.keys(env.replaced).join("|") + ")", "g") : null;
  for (const [f, text] of Object.entries(docs)) {
    if (OLD_DOC.test(f) || !/\.md$/.test(f) || (/^docs\/規劃\//.test(f) && DONE.test(headOf(text)))) continue;
    text.split(/\r?\n/).forEach((l, i) => {
      if (EXAMPLE.test(l)) return; const at = `${f}:${i + 1}`;
      for (const m of l.matchAll(CODE)) if (!set.has(m[1]) && !/^functions\/shared\/|^content\/(weeks|notices)\/|_data\.js$/.test(m[1]) /* 打包、產生的，不進 git */) { const now = base[path.posix.basename(m[1])] || []; bad.push(`${at}：沒有 ${m[1]} 這支檔${now.length === 1 ? `（現在在 ${now[0]}）` : ""}`); }
      for (const m of l.matchAll(NPM)) if (!env.npm.has(m[1])) bad.push(`${at}：沒有 npm run ${m[1]} 這個指令`);
      for (const m of l.matchAll(SYM)) { const c = (base[m[2]] || []).filter(x => x.endsWith(m[1] + m[2])); if (!c.length) { if (!/\//.test(m[1])) bad.push(`${at}：沒有 ${m[2]} 這支檔`); continue; } const re = new RegExp("(^|[^\\w$])" + m[3].replace(/\$/g, () => "\\$") + "([^\\w$]|$)"); if (!c.some(x => re.test(src(x)))) bad.push(`${at}：${m[2]} 裡沒有 ${m[3]}（搬走了？）`); }
      if (cite) for (const m of l.matchAll(cite)) if (!l.includes(env.replaced[m[1]])) bad.push(`${at}：決定 ${m[1]} 整篇被 ${env.replaced[m[1]]} 取代了，照新的改，或同一行寫上新的那篇`);
    });
  }
  return bad;
}
function realFacts() {
  const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 }).split("\u0000").filter(f => f && fs.existsSync(path.join(ROOT, f))), read = f => fs.readFileSync(path.join(ROOT, f), "utf8"), pick = re => Object.fromEntries(files.filter(f => re.test(f)).map(f => [f, read(f)]));
  const docs = Object.fromEntries(files.filter(f => /\.md$/.test(f) && !OLD_DOC.test(f)).map(f => [f, read(f)]));
  return facts(docs, { files, npm: new Set(Object.keys(JSON.parse(read("package.json")).scripts).concat(Object.keys(JSON.parse(read("functions/package.json")).scripts || {}))), read, replaced: replacedOf(pick(/^docs\/決定\/\d{4}-/)) });
}
module.exports = { REF, refsIn, scan, facts, replacedOf, OLD_DOC, DONE, headOf };
if (require.main === module) {
  const { errors, warnings } = scan(); errors.push(...realFacts());
  if (process.argv.includes("--all")) warnings.forEach(x => console.log("警告 " + x));
  errors.forEach(x => console.log("✗ " + x));
  console.log(errors.length ? `文件寫到的東西：${errors.length} 處不是真的` : `文件寫到的檔案、指令、名字、決定：都對（維護日誌、決定裡的舊路徑 ${warnings.length} 個只警告，--all 列出）`);
  process.exit(errors.length ? 1 : 0);
}
