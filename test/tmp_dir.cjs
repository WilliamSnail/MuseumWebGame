// 測試用的暫存資料夾（11-27，總督查到 %TEMP% 留了約 1.26 萬個 world-、notices-、tune-… 都是測試建了沒刪）。
// tmpDir("world-")：建壹個 %TEMP%\world-xxxx，程式結束時（正常、丟錯、process.exit 都會）整個刪掉。測試不要直接用 fs.mkdtempSync（npm test 會擋：test/tools/tmp_dir.test.cjs）。
const fs = require("fs"), os = require("os"), path = require("path");
const made = [];
let hooked = false;
function cleanAll() { while (made.length) { const d = made.pop(); try { fs.rmSync(d, { recursive: true, force: true }); } catch (e) { /* 刪不掉就算了 */ } } }
function tmpDir(prefix) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), prefix || "pepetest-"));
  made.push(d);
  if (!hooked) { hooked = true; process.on("exit", cleanAll); }
  return d;
}
// 把 shared/ 複製到測試自己的資料夾（跟部署前複製進 functions/shared/ 做一樣的事）。回傳資料夾，裡面的 *_data.js 可以直接 import。
// 測試不要寫到真的 functions/shared/：copy_shared 會先清空資料夾，平行跑時別的測試正在讀就會壞（12-01 ship 連兩次停在這裡；npm test 會擋）。
function copyShared(to) {
  const d = to || tmpDir("copy-shared-");
  require("../tools/dev/child.cjs").execFileSync(process.execPath, [path.join(__dirname, "..", "tools", "release", "copy_shared.cjs")], { stdio: "pipe", env: Object.assign({}, process.env, { COPY_SHARED_TO: d }) });
  fs.writeFileSync(path.join(d, "package.json"), '{ "type": "module" }\n'); // 暫存資料夾外面沒有 type: module
  return d;
}
module.exports = { tmpDir, cleanAll, copyShared };
