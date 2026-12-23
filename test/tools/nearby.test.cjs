// 這台電腦上誰正在改哪裡（tools/dev/nearby.cjs）：node test/tools/nearby.test.cjs（npm test 也會跑）。最後一題開一個真的小 repo，重演 12-23 兩個 session 同時改賭場
const assert = require("assert"), fs = require("fs"), path = require("path"), { spawnSync } = require("../../tools/dev/child.cjs"), { tmpDir } = require("../tmp_dir.cjs");
const N = require("../../tools/dev/nearby.cjs"); let pass = 0, fail = 0;
const T = async (name, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 3).join("\n    ")); } };
const W = (dir, o) => Object.assign({ dir, branch: "claude/" + dir, who: "", where: "", files: [], at: 0 }, o), CSS = "web/src/css/rooms/casino/casino.css", UI = "web/src/rooms/casino/ui_casino.js";
(async () => {
  await T("副本清單：主資料夾、沒有分支的、正在建立的不算", () => assert.deepStrictEqual(N.parseTrees("worktree E:/a/main\nHEAD 1\nbranch refs/heads/main\n\nworktree E:/a/wt/x\nHEAD 2\nbranch refs/heads/claude/立體發牌\n\nworktree E:/a/wt/y\nHEAD 3\ndetached\n\nworktree E:/a/wt/z\nHEAD 4\nbranch refs/heads/claude/z\nlocked initializing\n"), [{ dir: "E:/a/wt/x", branch: "claude/立體發牌", head: "2" }]));
  await T("還沒提交的：改名取新的、有引號的拿掉", () => assert.deepStrictEqual(N.parseStatus(" M a.js\nR  b.js -> c.js\n?? \"d e.js\"\n"), ["a.js", "c.js", "d e.js"]));
  await T("撞到：同一個檔才算；自己的副本、合併時程式會自己處理的檔不算；手寫的規則文件要算", () => {
    const l = N.clash([CSS, "docs/未來更新.md", "test/run_all.cjs"], [W("me", { files: [CSS] }), W("a", { files: [CSS, "docs/未來更新.md"] }), W("b", { files: ["docs/未來更新.md", "test/run_all.cjs"] })], "me");
    assert.deepStrictEqual(l.map(x => [x.dir, x.same]), [["a", [CSS]]]); assert.strictEqual(N.clash(["docs/規則/架構.md"], [W("a", { files: ["docs/規則/架構.md"] })], "me").length, 1);
  });
  await T("改到同一段：十行以內算；差很遠不算；新加的也算", () => {
    const h = N.hunks("diff --git a/x.js b/x.js\n--- a/x.js\n+++ b/x.js\n@@ -10,2 +10,3 @@ f\n-a\n@@ -100,0 +102 @@\n+b\n"); assert.deepStrictEqual(h, { "x.js": [[10, 11], [100, 100]] });
    assert.ok(N.near(h["x.js"], [[20, 20]])); assert.ok(!N.near(h["x.js"], [[40, 60]])); assert.ok(!N.near(undefined, [[1, 1]]));
  });
  await T("用中文找得到：看登記的地方、分支名字、檔頭的說明；工具的說明不算", () => {
    const head = (d, f) => (f === UI ? "// Hamachi 賭場：大廳" : f.startsWith("tools/") ? "// 例如 --who 賭場" : ""), l = [W("a", { files: [UI, "web/src/x.js"] }), W("b", { where: "賭場" }), W("c", { files: ["tools/dev/nearby.cjs"] }), W("賭場小修", {}), W("d", { files: [CSS] })];
    assert.deepStrictEqual(N.find("賭場", l, head).map(x => x.dir), ["a", "d", "b", "賭場小修"]); assert.deepStrictEqual(N.find("casino", l, head).map(x => x.dir), ["a", "d"]);
    assert.match(N.findText("賭場", N.find("賭場", l, head), 0), /4 個分支在改[^]*ui_casino\.js[^]*剛開工[^]*先傳訊息/); assert.match(N.findText("銀行", []), /沒有人在改/);
  });
  await T("地名讀畫面的名字表：檔頭沒寫「賭場」的也找得到；別的字裡剛好有 hall 不算", () => {
    assert.deepStrictEqual(N.places("賭場"), ["casino"]); assert.ok(N.places("地下").includes("cellar") && N.places("地下").includes("crate")); assert.deepStrictEqual(N.places("銀行"), ["bank"]);
    const l = [W("a", { files: ["shared/casino/wheel.js"] }), W("b", { files: ["web/src/css/rooms/hall.css"] }), W("c", { files: ["shared/game/challenge.js"] })]; assert.deepStrictEqual(N.find("賭場", l, () => "").map(x => x.dir), ["a"]); assert.deepStrictEqual(N.find("展廳", l, () => "").map(x => x.dir), ["b"]);
  });
  await T("看不到的時候要說看不到，不能說沒有人在改", () => { const off = Object.assign([], { off: true }); assert.match(N.listText(off), /看不到/); assert.match(N.warn([UI], "x", off), /看不到/); });
  await T("說是誰：登記過的寫名字，沒登記的寫分支", () => assert.match(N.clashText([W("a", { who: "立體動畫", same: [CSS], near: [CSS] }), W("b", { same: [UI] })]), /立體動畫（claude\/a） 也在改：casino\.css。其中 casino\.css 改到同一段\n⚠ claude\/b 也在改/));
  await T("重演 12-23：兩邊都還沒開 PR，一個提交了、一個還沒，互相看得到；上線以後就不再列", async () => {
    const top = tmpDir("nearby"), root = path.join(top, "main"), g = (d, ...a) => { const r = spawnSync("git", ["-C", d, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...a], { encoding: "utf8" }); assert.strictEqual(r.status, 0, a.join(" ") + r.stderr); return r.stdout.trim(); };
    const put = (d, f, s) => { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), s); }, a = path.join(top, "pill"), b = path.join(top, "cards3d"), c = path.join(top, "new");
    fs.mkdirSync(root, { recursive: true }); g(root, "init", "-q", "-b", "main"); put(root, UI, "// 賭場\n1\n"); g(root, "add", "-A"); g(root, "commit", "-qm", "0"); g(root, "update-ref", "refs/remotes/origin/main", "HEAD");
    for (const [d, n] of [[a, "claude/小牌"], [b, "claude/立體發牌"], [c, "claude/剛開"]]) g(root, "worktree", "add", "-q", "-b", n, d);
    put(a, UI, "// 賭場\n2\n"); g(a, "add", "-A"); g(a, "commit", "-qm", "1"); put(b, UI, "// 賭場\n3\n"); put(b, "web/src/new.js", "1\n");
    N.mark(b, { who: "立體動畫" }); N.mark(b, { who: "別人" }); N.mark(c, { who: "測試", where: "地下", head: g(c, "rev-parse", "HEAD"), at: Date.now() });
    const l = await N.scan({ root }), by = n => l.find(x => x.branch === n);
    assert.deepStrictEqual(by("claude/小牌").files, [UI], "提交了還沒推"); assert.deepStrictEqual(by("claude/立體發牌").files.sort(), [UI, "web/src/new.js"].sort(), "還沒提交、新加的檔"); assert.strictEqual(by("claude/剛開").where, "地下", "還沒改到檔，也查得到");
    assert.deepStrictEqual(N.clash(by("claude/小牌").files, l, a).map(x => [x.who, x.same]), [["立體動畫", [UI]]]);
    assert.deepStrictEqual(N.filesOf(b).sort(), [UI, "web/src/new.js"].sort(), "第一個檔名不能少一個字");
    put(c, "docs/a.md", "1\n"); g(c, "add", "-A"); g(c, "commit", "-qm", "步驟"); assert.ok(N.find("地下", await N.scan({ root })).some(x => x.who === "測試"), "先提交了文件，登記的地方還算");
    const d = path.join(top, "ren"); g(root, "worktree", "add", "-q", "-b", "claude/改名", d); g(d, "mv", UI, "web/src/rooms/casino/ui_table.js"); const old = new Date(Date.now() - 9 * 86400000); fs.utimesSync(path.join(d, "web/src/rooms/casino/ui_table.js"), old, old);
    assert.ok((await N.scan({ root })).find(x => x.branch === "claude/改名").files.includes(UI), "改名：舊名字也算，還沒提交也列"); g(d, "commit", "-qm", "改名"); assert.ok(N.filesOf(d).includes(UI), "改名提交了，舊名字還在");
    g(root, "update-ref", "refs/remotes/origin/main", "claude/小牌"); assert.ok(!(await N.scan({ root })).some(x => x.branch === "claude/小牌"), "上線了就不列");
    assert.ok(!(await N.scan({ root, now: Date.now() + 4 * 86400000 })).length, "三天沒動的不列");
    g(root, "worktree", "remove", "--force", b); g(root, "worktree", "add", "-q", "-b", "claude/換人", b); N.mark(b, { who: "美術" }); put(b, UI, "// 賭場\n9\n"); assert.strictEqual((await N.scan({ root })).find(x => x.branch === "claude/換人").who, "美術", "同名的副本收掉重開，不會寫成前一個人");
  });
  console.log(`這台電腦上誰在改哪裡：${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})();
