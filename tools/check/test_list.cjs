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
if (require.main === module) {
  const miss = unregistered();
  if (miss.length) { miss.forEach(f => console.log(`✗ ${f} 沒登記進 test/run_all.cjs 的 STEPS，npm test 不會跑它`)); process.exit(1); }
  console.log(`測試檔都登記了（${testFiles().length} 支）`);
}
module.exports = { testFiles, unregistered };
