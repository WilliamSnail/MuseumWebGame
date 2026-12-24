// tools/check/test_list.cjs：測試檔沒登記進 run_all.cjs 要找得出來（12-21）
const assert = require("assert"), fs = require("fs"), path = require("path");
const { tmpDir } = require("../tmp_dir.cjs");
const { testFiles, unregistered, notRun, saysBlocks, needReal } = require("../../tools/check/test_list.cjs");
const d = tmpDir("testlist-");
const put = (f, s = "") => { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), s); };
put("test/a/one.test.cjs"); put("test/b/two.test.cjs"); put("test/b/helper.cjs"); put("test/node_modules/x/three.test.cjs");
put("test/run_all.cjs", 'const STEPS = [["壹", ["test/a/one.test.cjs"]]];\n// test/b/two.test.cjs 只寫在註解裡不算\n');
assert.deepStrictEqual(testFiles(d), ["test/a/one.test.cjs", "test/b/two.test.cjs"], "只找 *.test.cjs，不進 node_modules");
assert.deepStrictEqual(unregistered(d), ["test/b/two.test.cjs"], "沒用引號登記的要找出來");
assert.deepStrictEqual(unregistered(), [], "現在的 repo 每支測試都登記了");
// 說 npm test 會擋的檢查，run_all 要直接跑（12-24：doc_paths.cjs 從來沒對真的文件跑過）
put("tools/check/a.cjs", "// 用法（npm test 會跑）\nif (require.main === module) {}"); put("tools/check/b.cjs", "// 要開瀏覽器，不在 npm test\nif (require.main === module) {}"); put("tools/check/c.cjs", "// npm test 會擋\nif (require.main === module) {}");
put("test/run_all.cjs", 'const STEPS = [["壹", ["test/a/one.test.cjs"]], ["貳", ["tools/check/c.cjs"]]];\n');
assert.deepStrictEqual(notRun(d), ["tools/check/a.cjs"]); assert.deepStrictEqual(notRun(), [], "現在的 repo：說會擋的都有跑");
assert.ok(saysBlocks("// 有問題 exit 1；npm test 會跑") && !saysBlocks("// 還沒放進 npm test 和 CI"));
// 拿檔案的時間跟現在比的，要用真的時鐘（12-25：半夜 0～5 點每個 PR 都紅）
put("tools/dev/old.cjs", "const old = f => Date.now() - fs.statSync(f).mtimeMs;"); put("tools/dev/plain.cjs", "Date.now();"); put("test/tools/old.test.cjs", 'require("../../tools/dev/old.cjs")'); put("test/tools/plain.test.cjs", 'require("../../tools/dev/plain.cjs")');
assert.deepStrictEqual(needReal(d), ["test/tools/old.test.cjs"]);
put("test/run_all.cjs", 'const REAL = new Set(["heavy", "old"].map(n => n));\n'); assert.deepStrictEqual(needReal(d), [], "寫進 REAL 就好"); assert.deepStrictEqual(needReal(), [], "現在的 repo 都寫了");
// load() 叫太多次要算沒過（test/load_shared.cjs 的 LOAD_MAX，12-21）：在暫存資料夾放一支 *.test.cjs，上限設 2、叫 3 次
const { execFileSync } = require("../../tools/dev/child.cjs");
const t = path.join(d, "many.test.cjs");
fs.writeFileSync(t, `const L = require(${JSON.stringify(path.join(__dirname, "..", "load_shared.cjs"))}); L.load(); L.load(); L.load(); console.log("跑完");`);
const runIt = max => { try { return { code: 0, out: execFileSync(process.execPath, [t], { env: Object.assign({}, process.env, { LOAD_MAX: String(max) }), encoding: "utf8", stdio: "pipe" }) }; } catch (e) { return { code: e.status, out: String(e.stdout) }; } };
const over = runIt(2), ok = runIt(3);
assert.strictEqual(over.code, 1, "超過上限要算沒過"); assert.ok(/叫了 3 次，超過 2/.test(over.out), over.out);
assert.strictEqual(ok.code, 0, "沒超過要照常過：" + ok.out);
console.log("測試檔登記、load 次數上限、要用真的時鐘的：11 passed, 0 failed");
