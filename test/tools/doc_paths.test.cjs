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
console.log(`${pass} passed, ${fail} failed（文件路徑）`);
process.exit(fail ? 1 : 0);
