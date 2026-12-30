// 清工作副本（tools/dev/wt_clean.cjs）：刪 worktree 前先停它的 git 監看、把 repo 的 core.fsmonitor 設成 false（11-21：殘留 60 個 fsmonitor--daemon）
const assert = require("assert"), fs = require("fs"), path = require("path"), { tmpDir } = require("../tmp_dir.cjs");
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
  const { morePrs, lock } = require("../../tools/dev/wt_clean.cjs"), asked = [];
  const pr = (at, no, merged) => ({ at, sha: "s" + no, ref: "b" + no, no, merged }), full = Array.from({ length: 100 }, (_, i) => pr("2026-12-20T" + String(99 - i).padStart(3, "0"), 300 - i, true));
  const first = morePrs(null, p => { asked.push(p); return p < 3 ? full : [pr("2026-11-01", 5, false)]; });
  assert.deepStrictEqual(asked, [1, 2, 3], "第一次問到最後一頁"); assert.ok(first.merged.includes("s300") && !first.merged.includes("s5")); assert.strictEqual(first.shut.b5, 5);
  asked.length = 0; const next = morePrs(first, p => { asked.push(p); return [pr("2026-12-24", 400, true)].concat(full.slice(0, 99).map(x => Object.assign({}, x, { at: "2026-12-01" }))); });
  assert.deepStrictEqual(asked, [1], "問過的不再問"); assert.ok(next.merged.includes("s400") && next.merged.includes("s300") && next.at === "2026-12-24");
  const f = path.join(tmpDir("wtlock-"), "l"); assert.strictEqual(lock(f), true); assert.strictEqual(lock(f), false, "有人在收就不跑");
  fs.writeFileSync(f, "999999999"); assert.strictEqual(lock(f), true, "鎖的人已經不在，可以接手");
}
{ // 12-24：沒進 git 的檔，哪些算可以重新產生
  assert.ok(!/"--ignored"/.test(src), "要寫 --ignored=matching，不然會走進依賴資料夾，慢二十倍");
  const { readStatus } = require("../../tools/dev/wt_clean.cjs"), look = (...l) => readStatus(l.join("\n") + "\n");
  assert.deepStrictEqual(look("!! node_modules/", "!! dist/", "!! functions/node_modules", "!! functions/shared/", "!! docs/維護日誌/README.md", "!! docs/素材/音效與特效總表.md", "!! shared/game/notices_data.js", "!! firestore-debug.log", "!! firebase.emu3.json", "!! .claude/ship.log", "!! .claude/ship_2.log", "!! .claude/spec.json", "!! .claude/spec2.json", "!! .claude/pr.md"), { dirty: 0, extra: [] });
  assert.deepStrictEqual(look("!! .claude/art/", "!! .claude/bench.json", "!! .claude/price.md", "!! .env", "!! cloud_out/", '!! ".claude/a b.png"').extra, [".claude/art", ".claude/bench.json", ".claude/price.md", ".env", "cloud_out", ".claude/a b.png"], "其他的都當成有人要留的");
  assert.deepStrictEqual(look(" M a.txt", "?? b.txt", "!! dist/"), { dirty: 2, extra: [] });
}
{ // 12-24：真的開一個小 repo 走一遍。以後開副本就會自己跑，收錯會收到別人的東西
  const { spawnSync } = require("../../tools/dev/child.cjs"), { setUp } = require("../../tools/dev/new_worktree.cjs");
  const box = fs.realpathSync(tmpDir("wtclean-")), M = path.join(box, "main"), W = n => path.join(box, "wt", n), old = new Date(Date.now() - 10 * 86400e3);
  const env = Object.assign({}, process.env, { GIT_COMMITTER_DATE: old.toISOString(), GIT_AUTHOR_DATE: old.toISOString(), GIT_AUTHOR_NAME: "t", GIT_COMMITTER_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_EMAIL: "t@t", GH_BIN: path.join(box, "沒有gh") });
  for (const k of ["GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE"]) delete env[k];
  const git = (cwd, ...a) => { const r = spawnSync("git", a, { cwd, env, encoding: "utf8" }); assert.strictEqual(r.status, 0, a.join(" ") + "：" + r.stderr); return r.stdout.trim(); };
  const run = (...a) => { const r = spawnSync(process.execPath, [path.join(__dirname, "..", "..", "tools", "dev", "wt_clean.cjs"), ...a], { cwd: M, env, encoding: "utf8" }); assert.strictEqual(r.status, 0, r.stderr); return r.stdout; };
  try {
    fs.mkdirSync(M); git(box, "init", "-q", "--bare", "o.git"); git(M, "init", "-q", "-b", "main"); git(M, "remote", "add", "origin", path.join(box, "o.git"));
    fs.writeFileSync(path.join(M, ".gitignore"), "node_modules\n*.raw\n.claude/*\n!.claude/settings.json\n"); fs.writeFileSync(path.join(M, "a.txt"), "1"); fs.mkdirSync(path.join(M, ".claude")); fs.writeFileSync(path.join(M, ".claude", "settings.json"), "{}"); fs.mkdirSync(path.join(M, "functions")); fs.writeFileSync(path.join(M, "functions", "i.js"), ""); git(M, "add", "."); git(M, "commit", "-q", "-m", "起"); git(M, "push", "-q", "origin", "main"); git(M, "fetch", "-q", "origin");
    for (const d of ["node_modules", "functions/node_modules"]) { fs.mkdirSync(path.join(M, d), { recursive: true }); fs.writeFileSync(path.join(M, d, "本體.txt"), "x"); }
    const gd = n => git(W(n), "rev-parse", "--absolute-git-dir"), age = n => { for (const x of ["index", "HEAD", "logs/HEAD"]) fs.utimesSync(path.join(gd(n), x), old, old); };
    const open = (n, b) => { git(M, "worktree", "add", "-q", "-b", b, W(n), "origin/main"); setUp(M, W(n)); };
    for (const n of ["done", "new", "dirty", "wip", "art", "lock", "out"]) open(n, "claude/" + n);
    fs.mkdirSync(path.join(W("out"), ".claude", "圖")); fs.writeFileSync(path.join(W("out"), ".claude", "圖", "a.png"), "圖"); fs.writeFileSync(path.join(W("out"), "量到的.raw"), "1");
    const kept = path.join(box, "別人的"); fs.mkdirSync(kept); fs.writeFileSync(path.join(kept, "本體.txt"), "x");
    fs.writeFileSync(path.join(W("done"), ".claude", "ship.log"), "上線紀錄"); fs.mkdirSync(path.join(W("art"), ".claude", "圖")); fs.writeFileSync(path.join(W("art"), ".claude", "圖", "a.png"), "圖"); git(M, "worktree", "lock", "--reason", "有人一直在用", W("lock"));
    fs.writeFileSync(path.join(W("wip"), "b.txt"), "b"); git(W("wip"), "add", "b.txt"); git(W("wip"), "commit", "-q", "-m", "做到一半"); fs.writeFileSync(path.join(W("dirty"), "a.txt"), "改了還沒提交");
    ["done", "dirty", "wip", "art", "lock", "out"].forEach(age); git(M, "branch", "claude/舊的", "origin/main"); spawnSync("git", ["branch", "claude/剛開的", "origin/main"], { cwd: M, env: Object.assign({}, env, { GIT_COMMITTER_DATE: new Date().toISOString() }) });
    for (const n of ["空殼", "剛建好的"]) { fs.mkdirSync(W(n)); fs.symlinkSync(path.join(M, "node_modules"), path.join(W(n), "node_modules"), "junction"); } fs.utimesSync(W("空殼"), old, old);
    const seen = fs.statSync(path.join(gd("dirty"), "index")).mtimeMs, list = run(), has = b => git(M, "branch", "--list", b) !== "";
    assert.ok(/還沒併的 2 個/.test(list) && /claude\/wip｜做到一半/.test(list) && /有 1 個檔沒提交/.test(list), "超過 7 天沒併的、沒提交的要列出來：\n" + list);
    assert.ok(/art（有沒進 git 的檔 1 個：\.claude\/圖）/.test(list) && /lock（鎖住了：有人一直在用）/.test(list), "沒進 git 的檔、鎖住的，要寫原因：\n" + list);
    assert.ok(fs.existsSync(W("done")) && fs.existsSync(W("空殼")) && has("claude/舊的"), "只列清單不能刪東西"); assert.strictEqual(fs.statSync(path.join(gd("dirty"), "index")).mtimeMs, seen, "看一次不能讓副本變成剛動過");
    // 12-25：GitHub 上的（這裡是 o.git）。該收：遠端併了（沒開 PR 直接推）、又併了main（合併後又推一筆，沒有新東西）。不該收：沒併的、有人在用的、剛推的、人開的
    git(M, "checkout", "-q", "--detach"); fs.writeFileSync(path.join(M, "c.txt"), "c"); git(M, "add", "c.txt"); git(M, "commit", "-q", "-m", "後來的"); const side = git(M, "rev-parse", "HEAD"); fs.writeFileSync(path.join(M, "d.txt"), "d"); git(M, "add", "d.txt"); git(M, "commit", "-q", "-m", "還沒併的事"); const wip = git(M, "rev-parse", "HEAD");
    const base = git(M, "rev-parse", "main"), tree = git(M, "rev-parse", side + "^{tree}"), main2 = git(M, "commit-tree", tree, "-p", base, "-m", "main 用別的提交收了一樣的內容"); // side 不在 main 的歷史裡，內容都在
    const far = () => git(M, "ls-remote", "--heads", "origin").split("\n").map(l => l.split("refs/heads/")[1]).sort(), push = (sha, name, e = env) => assert.strictEqual(spawnSync("git", ["push", "-q", "origin", `${sha}:refs/heads/${name}`], { cwd: M, env: e, encoding: "utf8" }).status, 0, name);
    push(main2, "main"); push(base, "claude/遠端併了"); push(side, "claude/又併了main"); push(wip, "claude/遠端沒併"); push(base, "claude/lock"); push(base, "yuga/新委託"); push(base, "claude/剛推的", Object.assign({}, env, { GIT_COMMITTER_DATE: new Date().toISOString() }));
    git(M, "update-ref", "--create-reflog", "refs/remotes/pr/12", wip); spawnSync("git", ["update-ref", "--create-reflog", "refs/remotes/pr/13", wip], { cwd: M, env: Object.assign({}, env, { GIT_COMMITTER_DATE: new Date().toISOString() }) }); git(M, "checkout", "-q", "main");
    const all = ["claude/lock", "claude/剛推的", "claude/又併了main", "claude/遠端併了", "claude/遠端沒併", "main", "yuga/新委託"].sort(), far1 = run();
    assert.ok(/GitHub 上的分支可以刪 2 個、審查時抓的 PR 1 個/.test(far1) && /claude\/遠端沒併｜還沒併的事（還沒併）/.test(far1) && /yuga\/新委託｜.*（已經併了，不是 claude\/ 開的）/.test(far1) && !/claude\/剛推的/.test(far1.split("GitHub 上的分支")[1]), "只列出來：\n" + far1); assert.deepStrictEqual(far(), all, "只列清單不能刪");
    { const { dropFar } = require("../../tools/dev/wt_clean.cjs"); assert.strictEqual(dropFar({ name: "claude/遠端沒併", tip: base }, M), false, "看到的版本舊了，有人又推過：不能刪"); assert.deepStrictEqual(far(), all); }
    const tip = git(M, "rev-parse", "claude/done"); run("--do");
    assert.deepStrictEqual(far(), all.filter(x => !/遠端併了|又併了main/.test(x)), "GitHub 上只收內容都在 main 的"); assert.deepStrictEqual(git(M, "for-each-ref", "--format=%(refname)", "refs/remotes/pr"), "refs/remotes/pr/13", "審查時抓的，6 小時內的留著");
    assert.ok(fs.readFileSync(path.join(M, ".git", "wt_clean.log"), "utf8").includes("GitHub 上的分支 claude/遠端併了 " + base), "代號要記下來，才救得回來");
    assert.deepStrictEqual(["done", "空殼", "new", "dirty", "wip", "剛建好的", "art", "lock"].map(n => fs.existsSync(W(n))), [false, false, true, true, true, true, true, true], "只收用完的和空殼");
    assert.ok(fs.existsSync(path.join(W("art"), ".claude", "圖", "a.png")), "沒進 git 的照片還在"); for (const n of ["art", "lock"]) assert.ok(fs.existsSync(path.join(W(n), "node_modules", "本體.txt")), n + " 的依賴沒有被拿掉");
    assert.deepStrictEqual(["claude/done", "claude/舊的", "claude/剛開的", "claude/new", "claude/dirty", "claude/wip", "claude/art", "claude/lock"].map(has), [false, false, true, true, true, true, true, true], "分支也一樣");
    for (const d of ["node_modules", "functions/node_modules"]) assert.ok(fs.existsSync(path.join(M, d, "本體.txt")), "主資料夾的依賴不能被收掉");
    const note = fs.readFileSync(path.join(M, ".git", "wt_clean.log"), "utf8"); assert.ok(note.includes("分支 claude/done " + tip), "收了什麼要記下來，分支要有代號"); assert.ok(!fs.existsSync(path.join(M, ".git", "wt_clean.lock")), "收完要放開");
    // 12-26：多的檔全在 .claude/ 裡的，有 to_delete 才搬走再收；.claude 以外有檔不收；連結不走進去
    assert.ok(/卡住超過 2 天的 3 個：/.test(run()) && /沒有 to_delete 可以搬 1 個/.test(run()), run());
    fs.mkdirSync(path.join(box, "to_delete")); fs.symlinkSync(kept, path.join(W("art"), ".claude", "連結"), "junction"); age("art");
    assert.ok(/art（先搬走 [^）]*\.claude\/圖/.test(run()) && fs.existsSync(W("art")), "只列清單不能搬");
    run("--do");
    const dir = path.join(box, "to_delete", "工作副本留下的"), moved = fs.readdirSync(dir);
    assert.ok(moved.length === 1 && moved[0].endsWith("_art"), moved.join()); assert.strictEqual(fs.readFileSync(path.join(dir, moved[0], ".claude", "圖", "a.png"), "utf8"), "圖");
    assert.ok(!fs.existsSync(W("art")), "搬完就收"); assert.ok(fs.existsSync(path.join(kept, "本體.txt")) && !fs.existsSync(path.join(dir, moved[0], ".claude", "連結")), "連結指到的東西不動、不搬");
    assert.ok(fs.existsSync(path.join(W("out"), ".claude", "圖", "a.png")), ".claude 以外有檔的，一個都不搬");
    assert.ok(fs.readFileSync(path.join(M, ".git", "wt_clean.log"), "utf8").includes("搬走 "), "搬了什麼要記下來");
    { const { moveOut } = require("../../tools/dev/wt_clean.cjs"); let n = 0;
      assert.throws(() => moveOut(W("out"), [".claude/圖"], path.join(dir, "x"), () => ({ files: n++ ? {} : { ".claude/圖/a.png": 3 }, links: [] })), /對不上/, "搬完數目不對要丟錯"); }
  } finally { fs.rmSync(box, { recursive: true, force: true, maxRetries: 3 }); }
}
console.log("清工作副本的測試都過了");
