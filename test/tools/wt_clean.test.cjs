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
{ // 12-24：只問新的 PR；同時只跑一份
  const { morePrs, lock } = require("../../tools/dev/wt_clean.cjs"), os = require("os"), asked = [];
  const pr = (at, no, merged) => ({ at, sha: "s" + no, ref: "b" + no, no, merged }), full = Array.from({ length: 100 }, (_, i) => pr("2026-12-20T" + String(99 - i).padStart(3, "0"), 300 - i, true));
  const first = morePrs(null, p => { asked.push(p); return p < 3 ? full : [pr("2026-11-01", 5, false)]; });
  assert.deepStrictEqual(asked, [1, 2, 3], "第一次問到最後一頁"); assert.ok(first.merged.includes("s300") && !first.merged.includes("s5")); assert.strictEqual(first.shut.b5, 5);
  asked.length = 0; const next = morePrs(first, p => { asked.push(p); return [pr("2026-12-24", 400, true)].concat(full.slice(0, 99).map(x => Object.assign({}, x, { at: "2026-12-01" }))); });
  assert.deepStrictEqual(asked, [1], "問過的不再問"); assert.ok(next.merged.includes("s400") && next.merged.includes("s300") && next.at === "2026-12-24");
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "wtlock_")), "l"); assert.strictEqual(lock(f), true); assert.strictEqual(lock(f), false, "有人在收就不跑");
  fs.writeFileSync(f, "999999999"); assert.strictEqual(lock(f), true, "鎖的人已經不在，可以接手"); fs.rmSync(path.dirname(f), { recursive: true, force: true });
}
{ // 12-24：真的開一個小 repo 走一遍。以後開副本就會自己跑，收錯會收到別人的東西
  const os = require("os"), { spawnSync } = require("../../tools/dev/child.cjs"), { setUp } = require("../../tools/dev/new_worktree.cjs");
  const box = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "wtclean_"))), M = path.join(box, "main"), W = n => path.join(box, "wt", n), old = new Date(Date.now() - 10 * 86400e3);
  const env = Object.assign({}, process.env, { GIT_COMMITTER_DATE: old.toISOString(), GIT_AUTHOR_DATE: old.toISOString(), GIT_AUTHOR_NAME: "t", GIT_COMMITTER_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_EMAIL: "t@t", GH_BIN: path.join(box, "沒有gh") });
  for (const k of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"]) delete env[k];
  const git = (cwd, ...a) => { const r = spawnSync("git", a, { cwd, env, encoding: "utf8" }); assert.strictEqual(r.status, 0, a.join(" ") + "：" + r.stderr); return r.stdout.trim(); };
  const run = (...a) => { const r = spawnSync(process.execPath, [path.join(__dirname, "..", "..", "tools", "dev", "wt_clean.cjs"), ...a], { cwd: M, env, encoding: "utf8" }); assert.strictEqual(r.status, 0, r.stderr); return r.stdout; };
  try {
    fs.mkdirSync(M); git(box, "init", "-q", "--bare", "o.git"); git(M, "init", "-q", "-b", "main"); git(M, "remote", "add", "origin", path.join(box, "o.git"));
    fs.writeFileSync(path.join(M, ".gitignore"), "node_modules\n.claude\n"); fs.writeFileSync(path.join(M, "a.txt"), "1"); fs.mkdirSync(path.join(M, "functions")); fs.writeFileSync(path.join(M, "functions", "i.js"), ""); git(M, "add", "."); git(M, "commit", "-q", "-m", "起"); git(M, "push", "-q", "origin", "main"); git(M, "fetch", "-q", "origin");
    for (const d of ["node_modules", "functions/node_modules"]) { fs.mkdirSync(path.join(M, d), { recursive: true }); fs.writeFileSync(path.join(M, d, "本體.txt"), "x"); }
    const gd = n => git(W(n), "rev-parse", "--absolute-git-dir"), age = n => { for (const x of ["index", "HEAD", "logs/HEAD"]) fs.utimesSync(path.join(gd(n), x), old, old); };
    const open = (n, b) => { git(M, "worktree", "add", "-q", "-b", b, W(n), "origin/main"); setUp(M, W(n)); };
    for (const n of ["done", "new", "dirty", "wip"]) open(n, "claude/" + n);
    fs.writeFileSync(path.join(W("wip"), "b.txt"), "b"); git(W("wip"), "add", "b.txt"); git(W("wip"), "commit", "-q", "-m", "做到一半"); fs.writeFileSync(path.join(W("dirty"), "a.txt"), "改了還沒提交");
    ["done", "dirty", "wip"].forEach(age); git(M, "branch", "claude/舊的", "origin/main"); spawnSync("git", ["branch", "claude/剛開的", "origin/main"], { cwd: M, env: Object.assign({}, env, { GIT_COMMITTER_DATE: new Date().toISOString() }) });
    for (const n of ["空殼", "剛建好的"]) { fs.mkdirSync(W(n)); fs.symlinkSync(path.join(M, "node_modules"), path.join(W(n), "node_modules"), "junction"); } fs.utimesSync(W("空殼"), old, old);
    const seen = fs.statSync(path.join(gd("dirty"), "index")).mtimeMs, list = run(), has = b => git(M, "branch", "--list", b) !== "";
    assert.ok(/還沒併的 2 個/.test(list) && /claude\/wip｜做到一半/.test(list) && /有 1 個檔沒提交/.test(list), "超過 7 天沒併的、沒提交的要列出來：\n" + list);
    assert.ok(fs.existsSync(W("done")) && fs.existsSync(W("空殼")) && has("claude/舊的"), "只列清單不能刪東西"); assert.strictEqual(fs.statSync(path.join(gd("dirty"), "index")).mtimeMs, seen, "看一次不能讓副本變成剛動過");
    const tip = git(M, "rev-parse", "claude/done"); run("--do");
    assert.deepStrictEqual(["done", "空殼", "new", "dirty", "wip", "剛建好的"].map(n => fs.existsSync(W(n))), [false, false, true, true, true, true], "只收用完的和空殼");
    assert.deepStrictEqual(["claude/done", "claude/舊的", "claude/剛開的", "claude/new", "claude/dirty", "claude/wip"].map(has), [false, false, true, true, true, true], "分支也一樣");
    for (const d of ["node_modules", "functions/node_modules"]) assert.ok(fs.existsSync(path.join(M, d, "本體.txt")), "主資料夾的依賴不能被收掉");
    const note = fs.readFileSync(path.join(M, ".git", "wt_clean.log"), "utf8"); assert.ok(note.includes("分支 claude/done " + tip), "收了什麼要記下來，分支要有代號"); assert.ok(!fs.existsSync(path.join(M, ".git", "wt_clean.lock")), "收完要放開");
  } finally { fs.rmSync(box, { recursive: true, force: true, maxRetries: 3 }); }
}
console.log("清工作副本的測試都過了");
