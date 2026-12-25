// 用到沒宣告的名字（tools/、functions/、test/）：node tools/check/undef_names.cjs。測試 test/tools/undef_names.test.cjs 會用它掃整個專案；網頁和 shared/ 由 check_imports.cjs 看
// 為什麼要有（12-24）：打包只管 web/ 和 shared/；工具、伺服器寫錯名字，要跑到那一行才 ReferenceError，常常包在 try 裡，看不出來。
// 網頁的名字（document、window…）照用：很多工具把一段程式送進瀏覽器跑。所以抓的是「哪裡都沒有的名字」，不管用在哪裡對不對。
const fs = require("fs"), path = require("path"), acorn = require("acorn"), es = require("eslint-scope");
const DIRS = ["tools", "functions", "test"], SKIP = ["node_modules", "shared"]; // functions/shared 是複製的
const NODE = ["require", "module", "exports", "__dirname", "__filename", "arguments"];
const PAGE = ["document", "window", "location", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame", "Image", "FileReader", "OfflineAudioContext", "AudioContext", "localStorage", "sessionStorage", "matchMedia", "innerWidth", "innerHeight", "history", "HTMLElement", "Node", "DOMRect", "MutationObserver", "ResizeObserver", "devicePixelRatio", "scrollTo", "Path2D"];
const KNOWN = new Set(Object.getOwnPropertyNames(globalThis).concat(NODE, PAGE));
const list = (root, d) => (fs.existsSync(path.join(root, d)) ? fs.readdirSync(path.join(root, d), { withFileTypes: true }) : []).flatMap(e => e.isDirectory() ? (SKIP.includes(e.name) ? [] : list(root, d + "/" + e.name)) : /\.(cjs|mjs|js)$/.test(e.name) ? [d + "/" + e.name] : []);
// 一支檔：[{ name, line }]，同一個名字只報第一次
function undef(code, file = "a.cjs") {
  const esm = !file.endsWith(".cjs") && /^\s*(import|export)\b/m.test(code), sourceType = esm ? "module" : "commonjs", seen = new Set();
  const ast = acorn.parse(code, { ecmaVersion: "latest", sourceType, ranges: true, locations: true, allowHashBang: true });
  return es.analyze(ast, { ecmaVersion: 2022, sourceType }).globalScope.through.filter(r => !KNOWN.has(r.identifier.name) && !seen.has(r.identifier.name) && seen.add(r.identifier.name)).map(r => ({ name: r.identifier.name, line: r.identifier.loc.start.line }));
}
function scan(root = path.join(__dirname, "..", "..")) {
  const files = DIRS.flatMap(d => list(root, d)), bad = [];
  for (const f of files) {
    try { undef(fs.readFileSync(path.join(root, f), "utf8"), f).forEach(x => bad.push(`${f}:${x.line}：用到「${x.name}」，可是沒有宣告、也沒有 import／require（多半是打錯字，或搬程式時漏帶）`)); }
    catch (e) { bad.push(`${f}：看不懂這支檔 ${e.message}`); }
  }
  return { files: files.length, bad };
}
module.exports = { undef, scan };
if (require.main === module) { const r = scan(); r.bad.forEach(x => console.error(x)); console.log(`看了 ${r.files} 支，${r.bad.length} 個沒宣告的名字`); if (r.bad.length) process.exitCode = 1; }
