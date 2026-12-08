// 清掉用完的工作副本（.claude/worktrees/ 下面；主資料夾叫 main 時還有它旁邊的 wt/，12-08）。11-20 架構整理：一次堆了 108 個、很佔硬碟。
//   node tools/dev/wt_clean.cjs          只列出來
//   node tools/dev/wt_clean.cjs --do     真的刪
// 會刪的：git worktree 裡「沒有改動、HEAD 已經併進 origin/main」的；還有只剩 node_modules／dist／functions 的殘留資料夾（不是 worktree 了）。
// 12-05 起也收本機分支：已併進 main（或 squash 合併的 PR 的 head）、沒有工作副本在用、6 小時內沒 commit 的，--do 時 git branch -D。
// 不刪的：fbsnap、fbtool（固定動作用）、Claude Desktop 開給 session 的（名字像 wizardly-goldwasser-527b04，由 app 自己收）、現在所在的這個。
// ship.cjs 上線成功後會在背景跑 --do（不等它）。
// git 的檔案監看（fsmonitor--daemon）：Git for Windows 安裝時預設開，每個 worktree 各起壹個常駐程式，刪了 worktree 它也不會走（11-21 堆到 60 個）。
//   這個 repo 不大（約 3,000 個檔），監看幫不了多少：--do 時把 repo 的 core.fsmonitor 設成 false，刪 worktree 前先叫它的監看停下來。
const fs = require("fs"), path = require("path"), { spawnSync } = require("./child.cjs"), { wtBase } = require("./new_worktree.cjs");
const git = (args, cwd) => spawnSync("git", args, { cwd, encoding: "utf8" });
const common = git(["rev-parse", "--git-common-dir"], process.cwd()).stdout.trim();
const ROOT = path.resolve(process.cwd(), common, "..");
const UP = path.basename(ROOT) === "main" ? [path.join(path.dirname(ROOT), ".claude", "worktrees")] : []; // 主資料夾叫 main 時，app 開的工作副本留在上壹層的 .claude/worktrees
const DIRS = [...new Set([path.join(ROOT, ".claude", "worktrees"), wtBase(ROOT), ...UP])]; // 12-08：npm run wt -- --name 開的也在這裡面（翊文：「已合併的工作副本為什麼不會自己收掉?」：以前用 --dir 開在 E 槽第一層，這支掃不到）
const KEEP = new Set(["fbsnap", "fbtool"]);
const SESSION = /^[a-z]+-[a-z]+-[0-9a-f]{6}$/;
const RECENT_MS = 6 * 3600e3;
const here = path.resolve(process.cwd());
const doIt = process.argv.includes("--do"), quiet = process.argv.includes("--quiet");
const log = (...a) => { if (!quiet) console.log(...a); };
function plan() {
  const out = { remove: [], leftover: [], kept: [] }; // remove、leftover 放完整路徑
  const dirs = DIRS.filter(d => fs.existsSync(d));
  if (!dirs.length) return out;
  git(["fetch", "-q", "origin"], ROOT);
  for (const DIR of dirs) for (const name of fs.readdirSync(DIR)) {
    const d = path.join(DIR, name);
    if (!fs.statSync(d).isDirectory()) continue;
    if (KEEP.has(name) || SESSION.test(name) || here === d || here.startsWith(d + path.sep)) { out.kept.push(name); continue; }
    if (!fs.existsSync(path.join(d, ".git"))) {
      const rest = fs.readdirSync(d).filter(x => !["node_modules", "dist", "functions"].includes(x));
      if (!rest.length) out.leftover.push(d); else out.kept.push(name);
      continue;
    }
    // 6 小時內動過的不收（11-20：剛開、還沒改東西的 worktree 看起來也是「沒改動、已併進 main」，被收掉過一次）
    const gd = path.resolve(d, git(["rev-parse", "--git-dir"], d).stdout.trim());
    const touched = Math.max(...["index", "HEAD", "logs/HEAD"].map(x => { try { return fs.statSync(path.join(gd, x)).mtimeMs; } catch (e) { return 0; } }));
    if (Date.now() - touched < RECENT_MS) { out.kept.push(name + "（6 小時內動過）"); continue; }
    if (git(["status", "--porcelain"], d).stdout.trim()) { out.kept.push(name + "（有改動）"); continue; }
    const tip = git(["rev-parse", "HEAD"], d).stdout.trim();
    if (!isMerged(tip, git(["merge-base", "--is-ancestor", "HEAD", "origin/main"], d).status === 0)) { out.kept.push(name + "（還沒併進 main）"); continue; }
    out.remove.push(d);
  }
  return out;
}
// ---------- 本機分支（12-05，翊文：「防止分支堆積」；本機堆到 888 個，867 個已併） ----------
// 併了沒：tip 在 origin/main 的歷史裡，或 tip 剛好是某個已合併 PR 的 head（squash 合併的 PR，git 的祖先關係認不出來）。
// 已合併 PR 的 head 用 REST 拿（雲端排程擋 GraphQL）；拿不到（沒網路、沒 gh）就只看祖先關係。
let MERGED_HEADS = null;
function mergedHeads() {
  if (MERGED_HEADS) return MERGED_HEADS;
  MERGED_HEADS = new Set();
  try {
    const { ghRun, REPO } = require("../release/gh_lib.cjs");
    const r = ghRun(["api", "--paginate", `repos/${REPO}/pulls?state=closed&per_page=100`, "--jq", ".[] | select(.merged_at) | .head.sha"], { ok: true });
    if (r.status === 0) for (const s of r.out.split("\n")) if (s.trim()) MERGED_HEADS.add(s.trim());
  } catch (e) { /* 拿不到就只看祖先關係 */ }
  return MERGED_HEADS;
}
const isMerged = (tip, isAncestor, heads = mergedHeads()) => isAncestor || heads.has(tip);
// 純函式：哪些本機分支可以刪。branches：[{ name, tip, ms（tip 的 commit 時間）, ancestor（tip 在 origin/main 裡） }]
// 不刪：main、現在所在的分支、任何工作副本正在用的分支、6 小時內有 commit 的、還沒併的
function branchPlan(branches, { inUse = new Set(), heads = new Set(), now = Date.now() } = {}) {
  const out = { remove: [], kept: [] };
  for (const b of branches) {
    if (b.name === "main" || inUse.has(b.name)) { out.kept.push(b.name + "（在用）"); continue; }
    if (now - b.ms < RECENT_MS) { out.kept.push(b.name + "（6 小時內動過）"); continue; }
    if (!isMerged(b.tip, b.ancestor, heads)) { out.kept.push(b.name + "（還沒併）"); continue; }
    out.remove.push(b.name);
  }
  return out;
}
function localBranches() {
  const r = git(["for-each-ref", "--format=%(refname:short)\t%(objectname)\t%(committerdate:unix)", "refs/heads"], ROOT).stdout.trim();
  return r ? r.split("\n").map(l => { const [name, tip, s] = l.split("\t"); return { name, tip, ms: +s * 1000, ancestor: git(["merge-base", "--is-ancestor", tip, "origin/main"], ROOT).status === 0 }; }) : [];
}
function branchesInUse() {
  const s = new Set();
  for (const l of git(["worktree", "list", "--porcelain"], ROOT).stdout.split("\n")) { const m = /^branch refs\/heads\/(.+)$/.exec(l); if (m) s.add(m[1]); }
  return s;
}
if (require.main === module) {
  const p = plan();
  log(`可以刪：worktree ${p.remove.length} 個、殘留資料夾 ${p.leftover.length} 個；保留 ${p.kept.length} 個`);
  if (!doIt) {
    p.remove.concat(p.leftover).forEach(n => log("  " + n));
    p.kept.filter(n => n.includes("（")).forEach(n => log("  保留 " + n)); // 寫得出原因的才列（有改動、還沒併進 main）；session 的、6 小時內動過的不列
    const removing = new Set(p.remove.map(d => git(["rev-parse", "--abbrev-ref", "HEAD"], d).stdout.trim()));
    const bp = branchPlan(localBranches(), { inUse: new Set([...branchesInUse()].filter(b => !removing.has(b))), heads: mergedHeads() });
    log(`本機分支可以刪 ${bp.remove.length} 個、保留 ${bp.kept.length} 個`);
    bp.remove.slice(0, 20).forEach(n => log("  " + n)); if (bp.remove.length > 20) log(`  …還有 ${bp.remove.length - 20} 個`);
    process.exit(0);
  }
  if (git(["config", "--local", "--get", "core.fsmonitor"], ROOT).stdout.trim() !== "false") git(["config", "--local", "core.fsmonitor", "false"], ROOT); // 11-21：不要每個 worktree 都起壹個監看
  let n = 0;
  for (const d of p.remove) if ((git(["fsmonitor--daemon", "stop"], d), git(["worktree", "remove", d], ROOT)).status === 0) n++;
  for (const d of p.leftover) { try { fs.rmSync(d, { recursive: true, force: true }); n++; } catch (e) { log("刪不掉 " + d + "：" + e.message); } }
  git(["worktree", "prune"], ROOT);
  log(`刪了 ${n} 個`);
  // 本機分支：工作副本收掉之後再算一次「在用」；squash 合併的 git 不認，所以用 -D
  const bp = branchPlan(localBranches(), { inUse: branchesInUse(), heads: mergedHeads() });
  let nb = 0;
  for (const b of bp.remove) if (git(["branch", "-D", b], ROOT).status === 0) nb++;
  log(`本機分支刪了 ${nb} 個（保留 ${bp.kept.length} 個）`);
}
module.exports = { plan, SESSION, branchPlan, isMerged, DIRS };
