// 給翊文生圖的網頁（tools/assets/flat_prompts.cjs）：別的清單、repo 外面的清單也做得出來（12-24）
const assert = require("assert"), fs = require("fs"), os = require("os"), path = require("path"), { spawnSync } = require("../../tools/dev/child.cjs");
const TOOL = path.join(__dirname, "..", "..", "tools", "assets", "flat_prompts.cjs");
const D = fs.mkdtempSync(path.join(os.tmpdir(), "flat-prompts-"));
const F = "```", PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
fs.writeFileSync(path.join(D, "a.png"), Buffer.from(PNG, "base64")); fs.writeFileSync(path.join(D, "b.jpg"), "b");
const make = md => { fs.writeFileSync(path.join(D, "list.md"), md); const out = path.join(D, "out.html"); fs.rmSync(out, { force: true }); const r = spawnSync(process.execPath, [TOOL, "--src", path.join(D, "list.md"), "--out", out], { encoding: "utf8" }); return { code: r.status, err: r.stderr, html: fs.existsSync(out) ? fs.readFileSync(out, "utf8") : "" }; };
let n = 0; const ok = (name, f) => { f(); n++; console.log("  ✓ " + name); };
try {
  ok("清單自己寫參考圖：壹張圖壹顆鈕、圖包在檔案裡、指令照原文", () => {
    const r = make(`# 試\n## 一、底\n### A-1 花\n附圖：a.png｜擺法\n附圖：b.jpg｜畫風\n${F}\nDraw A.\n${F}\n### A-2 草\n附圖：a.png｜擺法\n${F}\nDraw B.\n${F}\n`);
    assert.strictEqual(r.code, 0, r.err); assert.strictEqual(r.html.split('class="c"').length - 1, 2); assert.strictEqual(r.html.split("<button data-img=").length - 1, 3);
    assert.ok(r.html.includes("這次要生的 2 張")); assert.ok(r.html.includes("<pre>Draw A.</pre>"), "有自己的參考圖就不加「照參考圖的風格」");
    assert.ok(r.html.includes("data:image/png;base64," + PNG) && r.html.includes("data:image/jpeg;base64,")); assert.ok(!/src="[^"]*a\.png/.test(r.html), "不能連到別的檔");
  });
  ok("參考圖不見了：說是哪壹張，不要做出壞的網頁", () => { const r = make(`## 一、底\n### A-1 花\n附圖：沒有.png｜擺法\n${F}\nDraw A.\n${F}\n`); assert.strictEqual(r.code, 1); assert.ok(r.err.includes("沒有.png")); assert.strictEqual(r.html, ""); });
  ok("清單裡壹張都沒有：說要怎麼寫", () => { const r = make("# 空的\n## 一、底\n"); assert.strictEqual(r.code, 1); assert.ok(r.err.includes("附圖") || r.err.includes("###")); });
} finally { fs.rmSync(D, { recursive: true, force: true }); }
console.log(`生圖網頁：${n} passed, 0 failed`);
