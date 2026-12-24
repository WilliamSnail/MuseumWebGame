// 把主資料夾（大家共用的 main）拉到最新：上線完（ship）、開工作副本（npm run wt）都用這支。
// 為什麼（翊文 11-20：「上線後自動更新主資料夾」）：停在 11-13 的舊分支，落後 1,497 個 commit 都沒人發現。
//   12-24：總 session 直接在 GitHub 上合併，不會跑 ship，主資料夾又停了兩個小時，從那裡開副本用的是舊工具 → 開副本也來更新。
//   - 有沒存的改動：不動，只提醒（那是別人正在做的事）。
//   - 在 main：pull --ff-only，不能直接往前的就不動。
//   - 在別的分支、已經併進 main：上線完會切回 main 再拉；開副本的（stay）不切，剛開的分支看起來也像「已經併進去」。還沒併的都不動。
// 失敗只提醒，不算失敗。
const { spawnSync } = require("./child.cjs");
const sleep = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

// stay：開副本用的。剛抓過最新的，所以知道落後幾個；沒落後就不說話
function syncMainFolder(dir, { stay = false, say = console.log, wait = 2000 } = {}) {
  const g = (...a) => { const r = spawnSync("git", ["-c", "core.quotepath=false", "-C", dir, ...a], { encoding: "utf8" }); return { status: r.status, out: (r.stdout || "").trim() }; };
  let old = "主資料夾";
  if (stay) {
    const n = +g("rev-list", "--count", "HEAD..origin/main").out; if (!n) return;
    old = `⚠ 主資料夾是舊的（少 ${n} 個提交），先更新：`;
  }
  if (g("status", "--porcelain", "--untracked-files=no").out) { say(`（${old} ${dir} 有沒存的改動，沒有幫它更新）`); return; }
  const br = g("branch", "--show-current").out;
  if (br !== "main") {
    if (stay) { say(`（${old} ${dir} 在分支 ${br || "（沒有分支）"}，沒有幫它切）`); return; }
    if (!br || g("merge-base", "--is-ancestor", "HEAD", "origin/main").status !== 0) { say(`（${old}在分支 ${br || "（沒有分支）"}，還沒併進 main，沒有幫它切）`); return; }
    if (g("checkout", "main").status !== 0) { say(`（${old}切不回 main：等一下自己跑 git checkout main、git pull）`); return; }
  }
  for (let i = 0; i < 3; i++) { if (g("pull", "-q", "--ff-only").status === 0) { say(`主資料夾 ${dir} 也拉到最新了。`); return; } if (i < 2) sleep(wait); }
  say(`（${old} ${dir} 沒能拉到最新，自己去跑 git pull 看是什麼擋住）`);
}
module.exports = { syncMainFolder };
