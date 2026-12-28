// 搬檔改引用（tools/dev/move_paths.cjs）和引用路徑要存在（tools/check/doc_paths.cjs）：node test/tools/doc_paths.test.cjs（npm test 也會跑）
const assert = require("assert");
const { rewrite, fixRel } = require("../../tools/dev/move_paths.cjs");
const D = require("../../tools/check/doc_paths.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };

T("長的路徑先換，資料夾和底下的檔都對", () => {
  const pairs = [["docs/規劃/a", "docs/規劃/劇情/a"], ["docs/規劃/a/b.md", "docs/規劃/x/b.md"]];
  assert.strictEqual(rewrite("看 docs/規劃/a/b.md 和 docs/規劃/a/c.md", pairs), "看 docs/規劃/x/b.md 和 docs/規劃/劇情/a/c.md");
});
T("換過的不會再被換第二次", () => {
  const pairs = [["docs/a.md", "docs/b.md"], ["docs/b.md", "docs/c.md"]];
  assert.strictEqual(rewrite("docs/a.md docs/b.md", pairs), "docs/b.md docs/c.md");
});
T("找得到文字裡的路徑，標點不算進去", () => {
  assert.deepStrictEqual(D.refsIn("見 `docs/規劃/README.md`、docs/現況.md。還有（content/README.md）"), ["docs/規劃/README.md", "docs/現況.md", "content/README.md"]);
});
T("範本和本機產生的檔不算", () => {
  assert.deepStrictEqual(D.refsIn("docs/決定/NNNN-短標題.md docs/維護日誌/README.md content/weeks/${w}/x.md"), []);
});
T("現在的 repo：引用的路徑都存在（歷史檔只警告）", () => {
  const { errors } = D.scan();
  assert.deepStrictEqual(errors, []);
});

T("相對 import：照搬家前後的位置重算（自己搬、對方搬、兩邊都搬）", () => {
  const pairs = [["lib/old/stock.js", "lib/new/out.js"], ["lib/old/stock_in.js", "lib/new/in.js"]];
  const src = ['import { a } from "./stock_in.js";', 'import { b } from "./core.js";', 'import { c } from "../new/text.js";'].join("\n");
  const want = ['import { a } from "./in.js";', 'import { b } from "../old/core.js";', 'import { c } from "./text.js";'].join("\n");
  assert.strictEqual(fixRel(src, "lib/old/stock.js", "lib/new/out.js", pairs, () => true), want);
  assert.strictEqual(fixRel('import { x } from "./stock.js";', "lib/old/bank.js", "lib/old/bank.js", pairs), 'import { x } from "../new/out.js";');
  assert.strictEqual(fixRel('const S = require("../../shared/core/config.js");', "test/a/x.test.cjs", "test/b/x.test.cjs", pairs, () => true), 'const S = require("../../shared/core/config.js");', "同深度沒變");
  assert.strictEqual(fixRel('import "../css/a.css";', "web/src/core/main.js", "web/src/core/main.js", [["web/src/css/a.css", "web/src/css/core/a.css"]]), 'import "../css/core/a.css";');
});
T("指到不存在的檔不動（字串裡、在別處執行的 import）", () => {
  assert.strictEqual(fixRel("const code = \"import('./index.js')\";", "lib/a/run.cjs", "lib/a/b/run.cjs", [["lib/a/run.cjs", "lib/a/b/run.cjs"]], () => false), "const code = \"import('./index.js')\";");
});
T("__dirname 後面的字串：搬到更深一層要多一個 ..；兄弟檔搬走要跟著改；變數後面不動", () => {
  const { fixDirname } = require("../../tools/dev/move_paths.cjs");
  const pairs = [["lib/dev/qa_a.cjs", "lib/dev/qa/qa_a.cjs"], ["lib/dev/emu_b.cjs", "lib/dev/emu/emu_b.cjs"]];
  assert.strictEqual(fixDirname('path.join(__dirname, "..", "..", "content", x)', "lib/dev/qa_a.cjs", "lib/dev/qa/qa_a.cjs", pairs), 'path.join(__dirname, "..", "..", "..", "content", x)');
  assert.strictEqual(fixDirname('path.join(__dirname, "emu_b.cjs")', "lib/dev/qa_a.cjs", "lib/dev/qa/qa_a.cjs", pairs), 'path.join(__dirname, "..", "emu", "emu_b.cjs")');
  assert.strictEqual(fixDirname('path.join(__dirname, "emu_b.cjs")', "lib/dev/other.cjs", "lib/dev/other.cjs", pairs), 'path.join(__dirname, "emu", "emu_b.cjs")');
  assert.strictEqual(fixDirname('path.join(__dirname, "..", "..")', "lib/dev/other.cjs", "lib/dev/other.cjs", pairs), 'path.join(__dirname, "..", "..")', "都沒搬的不動");
});
T("還在用的文件：檔案、指令、某檔的某函式、被取代的決定都要是真的；舉例和做完的規劃不查（12-23）", () => {
  const src = { "web/src/core/ui_dom.js": "export function planA() {}" }, env = { files: ["web/src/core/ui_dom.js", "web/src/core/ui_core.js"], npm: new Set(["dev", "ui:check"]), read: f => src[f] || "", replaced: { "0067": "0207" } }, go = (t, f = "docs/規則/a.md") => D.facts({ [f]: t }, env);
  assert.ok(/現在在 web\/src\/core\/ui_dom.js/.test(go("改 `web/src/ui_dom.js`")[0])); assert.strictEqual(go("改 `web/src/core/ui_dom.js`").length, 0);
  assert.strictEqual(go("看 `/src/core/zz_nope.js`").length, 1, "網頁路徑"); assert.strictEqual(go("看 /workspace/zz_nope.js:35 前面沒有引號不查").length, 0);
  assert.strictEqual(go("跑 npm run ui:check 和 npm run 沒有").length, 0); assert.strictEqual(go("跑 npm run ui:nope").length, 1);
  assert.strictEqual(go("`ui_dom.js` 的 `planA()`").length, 0); assert.ok(/搬走了/.test(go("`ui_core.js` 的 `planA`")[0]));
  assert.strictEqual(go("照決定 0067 做").length, 1); assert.strictEqual(go("照決定 0067（現在是 0207）做").length, 0);
  assert.strictEqual(go("例如 `web/src/xxx.js`").length, 0); assert.strictEqual(go("> 狀態：已上線（決定 0001）\n\n改 `web/src/ui_dom.js`", "docs/規劃/a/甲.md").length, 0); assert.strictEqual(go("`web/src/ui_dom.js`", "docs/維護日誌/2026/a.md").length, 0);
  assert.deepStrictEqual(D.replacedOf({ "docs/決定/0067-a.md": "- 狀態：被第 0207 篇取代（選路）", "docs/決定/0016-b.md": "- 狀態：部分被第 0028 篇取代" }), { "0067": "0207" }, "只取代一部分的不算");
});
T("照著做的文件寫的 #畫面 要真的有；元件 id 和色碼不算（12-24）", () => {
  const screens = D.screensOf({ "web/src/core/debug_boot.js": 'if (screen === "crate") {}', "web/src/rooms/a.js": 'SCREENS.lobby = root => h("div", { id: "st-follow" });' }), env = { files: [], npm: new Set(), read: () => "", replaced: {}, screens }, go = (t, f = "docs/操作/a.md") => D.facts({ [f]: t }, env);
  assert.strictEqual(go("開 `#fight:p2` 看")[0], "docs/操作/a.md:1：沒有 #fight 這個畫面（看 web/src/core/debug_boot.js）");
  assert.strictEqual(go("`#crate:board`、`#lobby`、`#st-follow`、`#A32F1E`、`#畫面`").length, 0);
  assert.strictEqual(go("以前有 `#fight`").length, 0); assert.strictEqual(go("`#fight`", "docs/規劃/a/甲.md").length, 0, "規劃不查"); assert.strictEqual(go("`#fight`", "docs/規則/介面檢查紀錄.md").length, 0, "紀錄不查");
});
T("這次收掉的 export、SCREENS 名字，文件還寫著就擋；搬家、還在用的不擋（12-24）", () => {
  const before = { "shared/a.js": "export function coopStart() {}\nexport const KEEP = 1;\nexport function inner() {}\nSCREENS.fight = r => 0;" }, after = { "shared/a.js": "function inner() {}\n", "shared/b.js": "export const KEEP = 1;" };
  const go = (t, f = "docs/規則/a.md") => D.removed(before, after, { [f]: t });
  assert.ok(/a\.md:2：還寫著 coopStart/.test(go("開頭\n叫 `coopStart(P)`")[0]));
  assert.strictEqual(go("畫面 `SCREENS.fight`").length, 1); assert.strictEqual(go("網址 `#fight`").length, 1);
  assert.strictEqual(go("`KEEP`、`inner`、`fight`、coopStart 沒加反引號").length, 0);
  assert.strictEqual(go("`coopStart` 12-24 拿掉了").length, 0); assert.strictEqual(go("`coopStart`", "docs/維護日誌/2026/a.md").length, 0); assert.strictEqual(go("`coopStart`", "docs/決定/0001-a.md").length, 0);
});
console.log(`${pass} passed, ${fail} failed（文件路徑）`);
process.exit(fail ? 1 : 0);
