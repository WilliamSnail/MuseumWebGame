// 引用的文件路徑要存在（翊文 11-29：docs 重整後，引用不存在的路徑要擋）
// 掃 git 追蹤的文字檔，找「docs/….md」和「content/….md」這種路徑，檔案不存在就報。
// 維護日誌、決定紀錄是歷史，裡面引用的舊路徑只印警告；其他地方的壞路徑，npm test 會擋。
// 12-23 加（翊文：「會一直過期的文件要怎麼處理」）：還在用的文件裡，寫到的東西都要是真的
//   程式的路徑（`shared/…`、`tools/…`）、指令（npm run 什麼）、「`某支檔` 的 `某個名字`」那支檔裡真的有、引用的決定沒有整篇被取代（有的話同一行要寫新的那篇）
//   照著做的文件（操作、規則、tools/README.md）寫的 `#畫面` 要真的有（12-24）
// 帶 --base 分支時（CI、ship）：這支 PR 收掉的 export、SCREENS 名字（程式裡完全找不到了），照著做的文件還用反引號寫著就擋（12-24：過期最多的一類）
//   規劃開頭的狀態是「已上線」「停掉」的就是歷史，不查（狀態怎麼寫看 doc_shape.cjs）
// 用法：node tools/check/doc_paths.cjs [--base origin/main]
const fs = require("fs"), path = require("path");
const { execFileSync } = require("../dev/child.cjs");
const { GUIDE, GUIDE_SKIP } = require("./retired.cjs");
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
// 網頁和伺服器上看到的路徑：/src/ 就是 web/src/，/workspace/ 就是 functions/（12-28：檔搬走了，這兩種寫法沒人查）
const SERVED = /(?<=["`'(/])\/(src|workspace)\/([\w/.-]+\.(?:c|m)?js)/g;
const EXAMPLE = /xxx|<[^>]*>|\.\.\.|…|例如|假設|舊名|以前|原本|改名|搬到|拆成|刪掉|拿掉/; // 舉例、講歷史的那一行不查
const DONE = /^>?\s*狀態：(已上線|停掉)/m, headOf = t => t.split("\n").slice(0, 15).join("\n");
// 整篇被取代的決定：{ 舊: 新 }
function replacedOf(decisions) { const o = {}; for (const [f, t] of Object.entries(decisions)) { const n = /(\d{4})-[^/]*$/.exec(f), m = /狀態：\s*\**被第?\s*(\d{4})/.exec(t); if (n && m) o[n[1]] = m[1]; } return o; }
// ---------- 畫面和收掉的名字（只查照著做的文件） ----------
const HOWTO = f => GUIDE.test(f) && !GUIDE_SKIP.test(f) && !OLD_DOC.test(f), HASH = /`#([a-z][\w-]*)(?:[:?&=][^`]*)?`/g;
// 網址 # 後面認得的名字：debug_boot 的 screen === "x"、SCREENS.x，和網頁元件的 id（`#st-follow` 這種是元件不是畫面）
function screensOf(code) {
  const o = new Set(["id"]); // `#id` 是佔位字
  for (const [f, t] of Object.entries(code)) for (const re of [/SCREENS\.([A-Za-z_]\w*)/g, /\bid(?::\s*|=)"([\w-]+)"/g].concat(f.endsWith("debug_boot.js") ? [/screen === "([\w-]+)"/g] : [])) for (const m of t.matchAll(re)) o.add(m[1]);
  return o;
}
const DECL = /^export\s+(?:async\s+)?(?:function\*?|const|let|class)\s+([A-Za-z_$][\w$]*)/gm, LIST = /^export\s*\{([^}]*)\}/gm;
function namesOf(code) {
  const exports = new Set(), screens = new Set();
  for (const t of Object.values(code)) {
    for (const m of t.matchAll(DECL)) exports.add(m[1]);
    for (const m of t.matchAll(LIST)) m[1].split(",").map(x => x.trim().split(/\s+as\s+/).pop()).filter(Boolean).forEach(x => exports.add(x));
    for (const m of t.matchAll(/SCREENS\.([A-Za-z_]\w*)\s*=/g)) screens.add(m[1]);
  }
  return { exports, screens };
}
// before：這支 PR 改到、刪掉的程式在 main 的內容；after：現在全部的程式；docs：現在的文件
function removed(before, after, docs) {
  const was = namesOf(before), now = namesOf(after), all = Object.values(after).join("\n"), bad = [];
  const word = n => new RegExp("(^|[^\\w$])" + n.replace(/\$/g, () => "\\$") + "([^\\w$]|$)");
  const gone = [...was.exports].filter(n => n.length > 2 && !word(n).test(all)).map(n => ({ n, hit: word(n), what: "匯出的名字" }))
    .concat([...was.screens].filter(n => !now.screens.has(n)).map(n => ({ n, hit: new RegExp("(^#|SCREENS\\.)" + n + "([^\\w-]|$)"), what: "畫面" })));
  for (const [f, text] of Object.entries(docs)) {
    if (!HOWTO(f)) continue;
    text.split(/\r?\n/).forEach((l, i) => {
      if (EXAMPLE.test(l)) return;
      const spans = [...l.matchAll(/`([^`]+)`/g)].map(m => m[1]);
      for (const g of gone) if (spans.some(x => g.hit.test(x))) bad.push(`${f}:${i + 1}：還寫著 ${g.n}，這次把這個${g.what}收掉了：改成現在的，或同一行寫明「以前、拿掉」`);
    });
  }
  return bad;
}
// docs：{ 檔: 內容 }；env：{ files: 全部的檔, npm: 指令名, read, replaced, screens }
function facts(docs, env) {
  const bad = [], set = new Set(env.files), base = {}, cache = {}, src = f => (cache[f] = cache[f] || env.read(f)); env.files.forEach(f => (base[path.posix.basename(f)] = base[path.posix.basename(f)] || []).push(f));
  const cite = Object.keys(env.replaced).length ? new RegExp("(?:決定|第)\\s*(" + Object.keys(env.replaced).join("|") + ")", "g") : null;
  for (const [f, text] of Object.entries(docs)) {
    if (OLD_DOC.test(f) || !/\.md$/.test(f) || (/^docs\/規劃\//.test(f) && DONE.test(headOf(text)))) continue;
    text.split(/\r?\n/).forEach((l, i) => {
      if (EXAMPLE.test(l)) return; const at = `${f}:${i + 1}`;
      for (const m of l.matchAll(CODE)) if (!set.has(m[1]) && !/^functions\/shared\/|^content\/(weeks|notices)\/|_data\.js$/.test(m[1]) /* 打包、產生的，不進 git */) { const now = base[path.posix.basename(m[1])] || []; bad.push(`${at}：沒有 ${m[1]} 這支檔${now.length === 1 ? `（現在在 ${now[0]}）` : ""}`); }
      if (env.screens && HOWTO(f)) for (const m of l.matchAll(HASH)) if (!env.screens.has(m[1])) bad.push(`${at}：沒有 #${m[1]} 這個畫面（看 web/src/core/debug_boot.js）`);
      for (const m of l.matchAll(SERVED)) { const p = (m[1] === "src" ? "web/src/" : "functions/") + m[2]; if (!set.has(p)) bad.push(`${at}：沒有 ${m[0]}（就是 ${p}）`); }
      for (const m of l.matchAll(NPM)) if (!env.npm.has(m[1])) bad.push(`${at}：沒有 npm run ${m[1]} 這個指令`);
      for (const m of l.matchAll(SYM)) { const c = (base[m[2]] || []).filter(x => x.endsWith(m[1] + m[2])); if (!c.length) { if (!/\//.test(m[1])) bad.push(`${at}：沒有 ${m[2]} 這支檔`); continue; } const re = new RegExp("(^|[^\\w$])" + m[3].replace(/\$/g, () => "\\$") + "([^\\w$]|$)"); if (!c.some(x => re.test(src(x)))) bad.push(`${at}：${m[2]} 裡沒有 ${m[3]}（搬走了？）`); }
      if (cite) for (const m of l.matchAll(cite)) if (!l.includes(env.replaced[m[1]])) bad.push(`${at}：決定 ${m[1]} 整篇被 ${env.replaced[m[1]]} 取代了，照新的改，或同一行寫上新的那篇`);
    });
  }
  return bad;
}
const isCode = f => /^(web\/src|shared)\/.+\.js$/.test(f);
function realFacts(base) {
  const files = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 }).split("\u0000").filter(f => f && fs.existsSync(path.join(ROOT, f))), read = f => fs.readFileSync(path.join(ROOT, f), "utf8"), pick = re => Object.fromEntries(files.filter(f => re.test(f)).map(f => [f, read(f)]));
  const docs = Object.fromEntries(files.filter(f => /\.md$/.test(f) && !OLD_DOC.test(f)).map(f => [f, read(f)]));
  const code = pick(/^(web\/src|shared)\/.+\.js$/), out = facts(docs, { screens: screensOf({ ...code, ...pick(/^web\/index\.html$/) }), files, npm: new Set(Object.keys(JSON.parse(read("package.json")).scripts).concat(Object.keys(JSON.parse(read("functions/package.json")).scripts || {}))), read, replaced: replacedOf(pick(/^docs\/決定\/\d{4}-/)) });
  if (base) {
    const git = (...a) => execFileSync("git", ["-c", "core.quotepath=false", ...a], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 });
    const from = git("merge-base", base, "HEAD").trim(), changed = git("diff", "--no-renames", "--name-only", "--diff-filter=MD", from).split("\n").filter(isCode);
    out.push(...removed(Object.fromEntries(changed.map(f => [f, git("show", `${from}:${f}`)])), code, docs));
  }
  return out;
}
module.exports = { REF, refsIn, scan, facts, screensOf, namesOf, removed, replacedOf, OLD_DOC, DONE, headOf };
if (require.main === module) {
  const bi = process.argv.indexOf("--base"); const { errors, warnings } = scan(); errors.push(...realFacts(bi < 0 ? null : process.argv[bi + 1]));
  if (process.argv.includes("--all")) warnings.forEach(x => console.log("警告 " + x));
  errors.forEach(x => console.log("✗ " + x));
  console.log(errors.length ? `文件寫到的東西：${errors.length} 處不是真的` : `文件寫到的檔案、指令、名字、決定：都對（維護日誌、決定裡的舊路徑 ${warnings.length} 個只警告，--all 列出）`);
  process.exit(errors.length ? 1 : 0);
}
