// tools/content/decision_renumber.cjs：決定的號碼跟 main 撞了自動換下一號（12-22）
const assert = require("assert"), fs = require("fs"), path = require("path");
const D = require("../../tools/content/decision_renumber.cjs"), { tmpDir } = require("../tmp_dir.cjs");
let pass = 0, fail = 0;
const T = (n, f) => { try { f(); pass++; } catch (e) { fail++; console.log("FAIL", n, "\n   ", e.message); } };
T("撞了才換、換成最大的下一號、只換自己的", () => {
  assert.deepStrictEqual(D.plan(["0001-甲.md", "0002-乙.md", "README.md"], ["0002-乙.md"]), []);
  assert.deepStrictEqual(D.plan(["0001-甲.md", "0002-乙.md", "0002-丙.md"], ["0002-丙.md"]), [{ from: "0002-丙.md", to: "0003-丙.md" }]);
  assert.deepStrictEqual(D.plan(["0002-乙.md", "0002-丙.md", "0003-丁.md", "0003-戊.md"], ["0002-丙.md", "0003-戊.md"]).map(x => x.to), ["0004-丙.md", "0005-戊.md"]);
});
T("檔名、標題、自己的日誌一起改；別人的檔裡同號碼的不動", () => {
  const root = tmpDir("renum-"), w = (f, s) => { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), s); }, r = f => fs.readFileSync(path.join(root, f), "utf8");
  w("docs/決定/0002-乙.md", "# 0002 乙"); w("docs/決定/0002-丙.md", "# 0002 丙\n"); w("docs/a.md", "看決定 0002，docs/決定/0002-丙.md"); w("docs/b.md", "決定 0002 是乙；另外看 0002-丙.md");
  const git = a => (a.includes("--diff-filter=A") ? "docs/決定/0002-丙.md\ndocs/a.md\n" : "docs/決定/0002-丙.md\ndocs/a.md\ndocs/b.md\n"), m = D.run({ root, git });
  assert.deepStrictEqual(m.map(x => x.to), ["0003-丙.md"]); assert.strictEqual(r("docs/決定/0003-丙.md"), "# 0003 丙\n"); assert.strictEqual(r("docs/決定/0002-乙.md"), "# 0002 乙"); assert.strictEqual(r("docs/a.md"), "看決定 0003，docs/決定/0003-丙.md"); assert.strictEqual(r("docs/b.md"), "決定 0002 是乙；另外看 0003-丙.md"); assert.deepStrictEqual(D.run({ root, git: () => "" }), []);
});
T("舊說法清單的決定編號跟著換；main 本來就有的不動（12-23）", () => { const w = (word, decision) => ({ word, decision, why: "x" }); assert.deepStrictEqual(D.renumberWords([w("甲", "0220"), w("乙", "0220")], [w("甲", "0220")], [{ from: "0220-丙.md", to: "0221-丙.md" }]).map(x => x.decision), ["0220", "0221"]); });
console.log(`決定自動換號：${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
