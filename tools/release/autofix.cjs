// 推之前，重新產生就好的東西自己重產、自己 commit（檔案表、決定索引、素材索引、打包資料、規劃狀態、音效清單），不要只報紅（翊文 12-27「流程自己修」）。
// ship 和 git 的 pre-push 掛鉤（pre_push.cjs）都叫這支。只碰產生器寫出來的；跑之前就有沒 commit 修改的檔不替你 commit。
// 不做的事：不改規則、數值、測試的容許值，不跳過沒過的測試。
const { spawnSync } = require("../dev/child.cjs");
const path = require("path");
const GENERATORS = ["tools/content/regen.cjs", "tools/check/fx_report.cjs"];
const env = () => { const e = { ...process.env }; delete e.GIT_DIR; delete e.GIT_WORK_TREE; delete e.GIT_INDEX_FILE; return e; }; // 掛鉤裡 git 會帶這幾個
function run(root = path.join(__dirname, "..", ".."), message, generators = GENERATORS) {
  const sh = (cmd, args, input) => spawnSync(cmd, args, { cwd: root, encoding: "utf8", env: env(), input });
  const changed = () => String(sh("git", ["status", "--porcelain", "-z", "--untracked-files=all"]).stdout || "").split("\0").filter(Boolean).map(l => l.slice(3));
  const before = new Set(changed()), failed = [];
  for (const g of generators) if (sh(process.execPath, [g]).status !== 0) failed.push(g);
  const files = changed().filter(f => !before.has(f));
  if (!files.length) return { files, failed };
  sh("git", ["add", "--", ...files]);
  if (sh("git", ["commit", "-q", "-F", "-", "--", ...files], message || "重產自動產生的檔\n").status !== 0) return { files: [], failed: failed.concat("git commit") };
  return { files, failed };
}
module.exports = { GENERATORS, run };
