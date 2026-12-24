// 測試檔都要登記進 test/run_all.cjs（12-21）：沒登記的，npm test 和 CI 都不會跑，單獨跑會過也沒人知道（12-07 外匯核心、12-20 又找到 3 支）。npm test 會擋
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..");
function testFiles(root = ROOT) {
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === "node_modules" ? [] : walk(path.join(d, e.name))) : /\.test\.c?js$/.test(e.name) ? [path.join(d, e.name)] : []);
  return walk(path.join(root, "test")).map(f => path.relative(root, f).split(path.sep).join("/")).sort();
}
function unregistered(root = ROOT) {
  const ra = fs.readFileSync(path.join(root, "test", "run_all.cjs"), "utf8");
  return testFiles(root).filter(f => !ra.includes(`"${f}"`));
}
// 檢查檔開頭寫「npm test 會跑／會擋」，run_all 就要直接跑它：只跑它的測試檔，測的是舉例，真的檔案沒人看
//   （12-24：doc_paths.cjs 說會擋，其實從來沒對真的文件跑過，放著 5 處錯）。自己的測試檔已經對真的檔案跑的，寫在 BY_TEST
const BY_TEST = {
  "tools/check/fx_report.cjs": "test/tools/fx_report.test.cjs", "tools/check/books_sign_check.cjs": "test/casino/books_sign.test.cjs",
  "tools/check/doc_fresh.cjs": "test/tools/doc_fresh.test.cjs", "tools/check/doc_shape.cjs": "test/tools/doc_shape.test.cjs", "tools/check/index_cover.cjs": "test/tools/indexes.test.cjs",
};
const saysBlocks = head => /npm test(?:（[^）]*）)?\s*(?:會|也會)?\s*(?:跑|擋|會跑|會擋)/.test(head) && !/不在 npm test|還沒放進 npm test/.test(head);
function notRun(root = ROOT, dir = "tools/check") {
  const ra = fs.readFileSync(path.join(root, "test", "run_all.cjs"), "utf8");
  return fs.readdirSync(path.join(root, dir)).filter(f => f.endsWith(".cjs")).map(f => `${dir}/${f}`).filter(f => {
    const src = fs.readFileSync(path.join(root, f), "utf8"), head = src.split(/\r?\n/).slice(0, 20).filter(l => /^\s*(\/\/|\*|\/\*)/.test(l)).join("\n");
    return /require\.main === module/.test(src) && saysBlocks(head) && !ra.includes(`"${f}"`) && !(BY_TEST[f] && ra.includes(`"${BY_TEST[f]}"`));
  });
}
// 測試用到的工具會拿檔案的時間跟現在比，就要寫進 run_all 的 REAL（12-25）：半夜 0～5 點、--date 會把時鐘撥走，檔案的時間不會跟著動，那支就一定沒過
//   （12-24 清工作副本的鎖漏寫，過了 12 點每個 PR 都紅，要到早上五點才會自己好）。child.cjs 誰都用，它只看瀏覽器的暫存，不算
function needReal(root = ROOT) {
  const ra = fs.readFileSync(path.join(root, "test", "run_all.cjs"), "utf8"), real = new Set([...((/const REAL = new Set\(\[([^\]]*)\]/.exec(ra) || [])[1] || "").matchAll(/"([^"]+)"/g)].map(m => `test/tools/${m[1]}.test.cjs`));
  const byTime = f => { try { const s = fs.readFileSync(f, "utf8"); return /\bmtime(Ms)?\b/.test(s) && /Date\.now\(\)/.test(s); } catch (e) { return false; } };
  return testFiles(root).filter(f => !real.has(f) && [...fs.readFileSync(path.join(root, f), "utf8").matchAll(/["'`]((?:\.\.\/)+tools\/[^"'`]+\.cjs)["'`]/g)].some(m => !m[1].endsWith("/child.cjs") && byTime(path.resolve(root, path.dirname(f), m[1]))));
}
if (require.main === module) {
  const clock = needReal(); clock.forEach(f => console.log(`✗ ${f} 用到的工具會拿檔案的時間跟現在比：名字加進 test/run_all.cjs 的 REAL，不然半夜 0～5 點一定沒過`)); if (clock.length) process.exitCode = 1;
  const idle = notRun(); idle.forEach(f => console.log(`✗ ${f} 開頭說 npm test 會擋，test/run_all.cjs 卻沒有直接跑它：加一步，或改掉那句話`)); if (idle.length) process.exitCode = 1;
  const miss = unregistered();
  if (miss.length) { miss.forEach(f => console.log(`✗ ${f} 沒登記進 test/run_all.cjs 的 STEPS，npm test 不會跑它`)); process.exit(1); }
  console.log(`測試檔都登記了（${testFiles().length} 支）`);
}
module.exports = { testFiles, unregistered, notRun, saysBlocks, needReal };
