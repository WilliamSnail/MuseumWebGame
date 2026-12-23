// 清工作副本（tools/dev/wt_clean.cjs）：刪 worktree 前先停它的 git 監看、把 repo 的 core.fsmonitor 設成 false（11-21：殘留 60 個 fsmonitor--daemon）
const assert = require("assert"), fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "..", "..", "tools", "dev", "wt_clean.cjs"), "utf8");
assert.ok(/\["fsmonitor--daemon", "stop"\]/.test(src), "刪 worktree 前要先 fsmonitor--daemon stop");
assert.ok(src.indexOf('"fsmonitor--daemon", "stop"') < src.indexOf('"worktree", "remove"'), "先停監看再刪");
assert.ok(/"config", "--local", "core\.fsmonitor", "false"/.test(src), "--do 時把 core.fsmonitor 設成 false");
const { plan, SESSION } = require("../../tools/dev/wt_clean.cjs");
assert.strictEqual(typeof plan, "function"); assert.ok(SESSION.test("wizardly-goldwasser-527b04"));
{ // 12-05：本機分支也收；squash 合併的 PR 用 PR 的 head 認
  const { branchPlan, isMerged } = require("../../tools/dev/wt_clean.cjs");
  const now = Date.UTC(2026, 11, 5), old = now - 86400e3;
  const bs = [
    { name: "main", tip: "m", ms: old, ancestor: true },
    { name: "claude/a", tip: "a1", ms: old, ancestor: true },
    { name: "claude/squash", tip: "s1", ms: old, ancestor: false },
    { name: "claude/squash-more", tip: "s2", ms: old, ancestor: false },
    { name: "claude/new", tip: "n1", ms: now - 3600e3, ancestor: true },
    { name: "claude/inuse", tip: "u1", ms: old, ancestor: true },
    { name: "claude/wip", tip: "w1", ms: old, ancestor: false },
  ];
  const r = branchPlan(bs, { inUse: new Set(["claude/inuse"]), heads: new Set(["s1"]), now });
  assert.deepStrictEqual(r.remove, ["claude/a", "claude/squash"], "已併、squash 合併的 PR head 才刪");
  assert.ok(r.kept.some(k => k.startsWith("claude/squash-more")), "PR 合併後又加了 commit 的不刪");
  assert.ok(r.kept.some(k => k.startsWith("claude/new")) && r.kept.some(k => k.startsWith("claude/inuse")) && r.kept.some(k => k.startsWith("main")));
  assert.ok(isMerged("x", false, new Set(["x"])) && !isMerged("y", false, new Set(["x"])));
  assert.ok(src.indexOf('"branch", "-D"') > src.indexOf('"worktree", "prune"'), "工作副本收完再算分支");
}
{ // 12-08：工作副本放哪（主資料夾叫 main → 旁邊的 wt；不然 → .claude/worktrees），wt_clean 掃同一個地方；npm run wt 的 --name
  const { wtBase, parseArgs, nameOk } = require("../../tools/dev/new_worktree.cjs"), { DIRS } = require("../../tools/dev/wt_clean.cjs");
  assert.strictEqual(wtBase(path.join("X:", "dev", "main")), path.join("X:", "dev", "wt"));
  assert.strictEqual(wtBase(path.join("X:", "MuseumWebGame")), path.join("X:", "MuseumWebGame", ".claude", "worktrees"));
  assert.ok(DIRS.length >= 1 && DIRS.some(d => d.endsWith(path.join(".claude", "worktrees"))), "Claude Desktop 開的那個資料夾一定要掃");
  assert.ok(/require\("\.\/new_worktree\.cjs"\)/.test(src), "放哪只寫一處：wt_clean 讀 new_worktree 的 wtBase");
  assert.strictEqual(parseArgs(["--name", "econ", "--branch", "claude/拚經濟", "--road", "拚經濟的卡"]).name, "econ");
  assert.strictEqual(parseArgs(["--name", "econ", "--remove"]).remove, true);
  assert.throws(() => parseArgs(["--branch", "claude/a"]), /--name/); assert.throws(() => parseArgs(["--name", "a", "--dir", "b", "--branch", "claude/a"]), /只能給一個/);
  for (const bad of ["a/b", "a\\b", "a b", "..", ""]) assert.ok(!nameOk(bad), bad); assert.ok(nameOk("uspost") && nameOk("美股盤後"));
  assert.throws(() => parseArgs(["--name", "a/b", "--branch", "claude/a"]), /資料夾名字/);
}
console.log("清工作副本的測試都過了");
