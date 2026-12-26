// 用到沒宣告的名字（tools/、functions/、test/、web/src、shared/）：node tools/check/undef_names.cjs。測試 test/tools/undef_names.test.cjs 會用它掃整個專案
// 為什麼要有（12-24）：打包只管 web/ 和 shared/；工具、伺服器寫錯名字，要跑到那一行才 ReferenceError，常常包在 try 裡，看不出來。
// 12-27 網頁和 shared/ 也掃：check_imports 只看「別支有匯出、這支沒匯入」的名字，函式裡宣告、另一個函式用的看不到（restore() 的 perTab）。
// 網頁的名字（document、window…）照用：很多工具把一段程式送進瀏覽器跑。所以抓的是「哪裡都沒有的名字」，不管用在哪裡對不對。
const fs = require("fs"), path = require("path"), acorn = require("acorn"), es = require("eslint-scope");
const DIRS = ["tools", "functions", "test", "web/src", "shared"], SKIP = ["node_modules"]; // functions/shared 是複製的
const NODE = ["require", "module", "exports", "__dirname", "__filename", "arguments"];
const PAGE = ["document", "window", "location", "getComputedStyle", "requestAnimationFrame", "cancelAnimationFrame", "Image", "FileReader", "OfflineAudioContext", "AudioContext", "localStorage", "sessionStorage", "matchMedia", "innerWidth", "innerHeight", "history", "HTMLElement", "Node", "DOMRect", "MutationObserver", "ResizeObserver", "devicePixelRatio", "scrollTo", "Path2D"];
// 只有 web/src 可以用的：瀏覽器內建的；__APP_VERSION__ 是 vite 打包時填的（vite.config 的 define）。多壹個就寫進來
const WEB = ["MouseEvent", "PointerEvent", "DeviceOrientationEvent", "Element", "NodeFilter", "DOMMatrixReadOnly", "XMLSerializer", "Audio", "screen", "alert", "confirm", "prompt", "addEventListener", "removeEventListener", "createImageBitmap", "requestIdleCallback", "__APP_VERSION__"];
// shared/ 是純規則，瀏覽器和 Node 的名字都不給
const BASE = Object.getOwnPropertyNames(globalThis);
const known = file => new Set(file.startsWith("shared/") ? BASE : BASE.concat(NODE, PAGE, file.startsWith("web/") ? WEB : []));
const list = (root, d) => (fs.existsSync(path.join(root, d)) ? fs.readdirSync(path.join(root, d), { withFileTypes: true }) : []).flatMap(e => e.isDirectory() ? (SKIP.includes(e.name) ? [] : list(root, d + "/" + e.name)) : /\.(cjs|mjs|js)$/.test(e.name) ? [d + "/" + e.name] : []);
// 一支檔：[{ name, line }]，同一個名字只報第一次
function undef(code, file = "a.cjs") {
  const esm = !file.endsWith(".cjs") && /^\s*(import|export)\b/m.test(code), sourceType = esm ? "module" : "commonjs", seen = new Set();
  const ok = known(file), ast = acorn.parse(code, { ecmaVersion: "latest", sourceType, ranges: true, locations: true, allowHashBang: true });
  return es.analyze(ast, { ecmaVersion: 2022, sourceType }).globalScope.through.filter(r => !ok.has(r.identifier.name) && !seen.has(r.identifier.name) && seen.add(r.identifier.name)).map(r => ({ name: r.identifier.name, line: r.identifier.loc.start.line }));
}
function scan(root = path.join(__dirname, "..", "..")) {
  const files = DIRS.flatMap(d => list(root, d)).filter(f => !f.startsWith("functions/shared/")), bad = [];
  for (const f of files) {
    try { undef(fs.readFileSync(path.join(root, f), "utf8"), f).forEach(x => bad.push(`${f}:${x.line}：用到「${x.name}」，可是沒有宣告、也沒有 import／require（多半是打錯字，或搬程式時漏帶）`)); }
    catch (e) { bad.push(`${f}：看不懂這支檔 ${e.message}`); }
  }
  return { files: files.length, bad };
}
module.exports = { undef, scan };
if (require.main === module) { const r = scan(); r.bad.forEach(x => console.error(x)); console.log(`看了 ${r.files} 支，${r.bad.length} 個沒宣告的名字`); if (r.bad.length) process.exitCode = 1; }
