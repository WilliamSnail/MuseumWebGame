// git push 前擋下 CI 常紅的錯（12-27：6 小時紅 9 次，7 次音效總表沒更新、1 次沒宣告的名字、1 次道具演出）。只跑幾秒的這幾樣，整套快檢查還是 npm run quick。
// 掛法：git config core.hooksPath tools/release/githooks（install()，npm run wt、ship 會叫；已經自己設過別的就不動）
const { spawnSync } = require("../dev/child.cjs");
const path = require("path");
const HOOKS = "tools/release/githooks";
const CHECKS = [["tools/check/fx_report.cjs", "--check"], ["test/tools/undef_names.test.cjs"], ["test/web/holdem_item_fx.test.cjs"]];
function install(root) {
  const git = (...a) => spawnSync("git", ["config", ...a], { cwd: root, encoding: "utf8" });
  const now = String(git("--get", "core.hooksPath").stdout || "").trim();
  if (!now) git("core.hooksPath", HOOKS);
  return now || HOOKS;
}
function main(root = path.join(__dirname, "..", ".."), checks = CHECKS) {
  const bad = [];
  for (const [file, ...args] of checks) {
    const r = spawnSync(process.execPath, [file, ...args], { cwd: root, encoding: "utf8" });
    if (r.status !== 0) bad.push(`✗ ${file}\n${(r.stdout + r.stderr).trim().split("\n").slice(-12).join("\n")}`);
  }
  if (bad.length) console.log(bad.join("\n") + "\n推之前的檢查沒過，這次沒推。改好、commit，再推一次。");
  return bad.length ? 1 : 0;
}
module.exports = { HOOKS, CHECKS, install, main };
if (require.main === module) process.exitCode = main();
