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
// 推的是不是現在這個分支最新的那一版（git 從 stdin 給「本機名 本機版本 遠端名 遠端版本」）；推別的分支時不替現在的分支 commit
function pushingHead(root, lines) {
  const head = String(spawnSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).stdout || "").trim();
  return !!head && String(lines || "").split("\n").some(l => l.split(" ")[1] === head);
}
function main(root = path.join(__dirname, "..", ".."), checks = CHECKS, fix = null) {
  const done = fix && fix(root);
  if (done && done.files.length) { console.log(`自動重產並 commit 了：${done.files.join("、")}\n這次要推的還是舊的那一版，沒推。再推一次就好。`); return 1; }
  const bad = [];
  for (const [file, ...args] of checks) {
    const r = spawnSync(process.execPath, [file, ...args], { cwd: root, encoding: "utf8" });
    if (r.status !== 0) bad.push(`✗ ${file}\n${(r.stdout + r.stderr).trim().split("\n").slice(-12).join("\n")}`);
  }
  if (bad.length) console.log(bad.join("\n") + "\n推之前的檢查沒過，這次沒推。改好、commit，再推一次。");
  return bad.length ? 1 : 0;
}
module.exports = { HOOKS, CHECKS, install, pushingHead, main };
if (require.main === module) {
  const root = path.join(__dirname, "..", "..");
  let lines = "";
  try { if (!process.stdin.isTTY) lines = require("fs").readFileSync(0, "utf8"); } catch (e) { /* 手動跑沒有 stdin */ }
  process.exitCode = main(root, CHECKS, pushingHead(root, lines) ? r => require("./autofix.cjs").run(r) : null);
}
