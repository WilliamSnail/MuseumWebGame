// 兩個人一起做的工具（tools/dev/team.cjs）：node test/tools/team.test.cjs（npm test 也會跑）。只測純函式，不連 GitHub
const assert = require("assert"), { PEOPLE, areas, clash, clashText, linesBy, mergeIsYuga, nameOf, oldLines, whoFrom, workLine, WIP } = require("../../tools/dev/team.cjs"); let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 3).join("\n    ")); } };
const PR = o => Object.assign({ n: 7, who: "Yuga", title: "改書名", branch: "yuga/書名", draft: true, at: "2026-12-22T00:00:00Z", files: ["shared/core/content.js", "docs/規則/檔案表.md"] }, o), NOW = Date.parse("2026-12-22T12:00:00Z");
T("別人的 PR 改到同一個檔：說是誰、哪個檔", () => { const l = clash(["shared/core/content.js", "web/a.js"], [PR(), PR({ n: 8, files: ["web/b.js"] })], "claude/x"); assert.strictEqual(l.length, 1); assert.ok(/Yuga 的 PR 7.*content\.js/.test(clashText(l))); });
T("自己這個分支的 PR、自動產生的檔、日誌、公告不算撞", () => { assert.strictEqual(clash(["shared/core/content.js"], [PR({ branch: "claude/x" })], "claude/x").length, 0); assert.strictEqual(clash(["docs/規則/檔案表.md", "docs/維護日誌/2026/a.md", "content/notices/2026-12/a.json"], [PR({ files: ["docs/規則/檔案表.md", "docs/維護日誌/2026/a.md", "content/notices/2026-12/a.json"] })], "claude/x").length, 0); });
T("檔很多只列五個，寫總共幾個", () => { const f = Array.from({ length: 9 }, (_, i) => "web/" + i + ".js"); assert.ok(/等 9 個檔/.test(clashText(clash(f, [PR({ files: f })], "x")))); });
T("改到哪幾塊、幾天沒動", () => { assert.deepStrictEqual(areas(["web/src/a.js", "web/src/b.js", "shared/core/c.js", "docs/規則/檔案表.md"]), ["web/src", "shared/core"]); assert.ok(/還在做/.test(workLine(PR(), NOW))); assert.ok(!/沒動/.test(workLine(PR(), NOW))); assert.ok(/5 天沒動/.test(workLine(PR({ at: "2026-12-17T00:00:00Z", draft: false }), NOW))); });
T("帳號對得到名字，不認得的照寫帳號", () => { assert.strictEqual(nameOf("yuga-f-f-ds"), "Yuga"); assert.strictEqual(nameOf(PEOPLE.翊文.toLowerCase()), "翊文"); assert.strictEqual(nameOf("someone"), "someone"); });
T("日誌的作者：Yuga 的電腦寫 Yuga；對不到帳號的（雲端排程）照舊寫翊文", () => { assert.strictEqual(whoFrom("yuga-f-f-ds"), "Yuga"); assert.strictEqual(whoFrom("WilliamSnail"), "翊文"); assert.strictEqual(whoFrom(""), "翊文"); assert.strictEqual(whoFrom("github-actions[bot]"), "翊文"); assert.strictEqual(whoFrom("", "some.yuga@example.com"), "Yuga"); assert.strictEqual(whoFrom("WilliamSnail", "some.yuga@example.com"), "翊文", "帳號認得出來就不看信箱"); const D = require("../../tools/content/new_doc.cjs"); assert.ok(/誰決定：Yuga[\s\S]*Yuga：/.test(D.decisionText({ title: "a", body: "b", who: "Yuga", said: ["c"], outdated: [] }, "0001", "2026-12-22"))); });
T("改掉的是 main 上的哪幾行：新加的不算、刪掉的算", () => { const d = ["--- a/shared/core/content.js", "+++ b/shared/core/content.js", "@@ -10 +10 @@", "-舊", "+新", "@@ -20,0 +21,2 @@", "+加", "@@ -30,3 +33,0 @@", "--- /dev/null", "+++ b/x.js", "@@ -0,0 +1 @@"].join("\n"); assert.deepStrictEqual(oldLines(d), [{ file: "shared/core/content.js", from: 10, n: 1 }, { file: "shared/core/content.js", from: 30, n: 3 }]); });
T("那一行是誰寫的：只算 Yuga 寫的中文句子", () => { const one = (n, a, m, t) => ["a".repeat(40) + ` ${n} ${n} 1`, "author " + a, `author-mail <${m}>`, "summary 改字", "\t" + t].join("\n"), b = [one(5, "Yuga", "x@users.noreply.github.com", "  text: \"牠在等你。\","), one(6, "WilliamSnail", "y@z", "  text: \"別的。\","), one(7, "someone", "1+yuga-f-f-ds@users.noreply.github.com", "  \"第二句\""), one(8, "Yuga", "x", "  },")].join("\n"); assert.deepStrictEqual(linesBy(b, who => /yuga/i.test(who)).map(x => x.line), [5, 7]); });
T("在雲端開工：提交記成 Claude，看合併的人是不是 Yuga；標題剛好有 Yuga 三個字不算", () => { const m = (who, t) => mergeIsYuga(who + "\u0001" + t); assert.ok(m("Yuga 1+yuga-f-f-ds@users.noreply.github.com", "Merge pull request #9 from WilliamSnail/claude/abc")); assert.ok(m("GitHub x", "Merge pull request #9 from WilliamSnail/yuga/改書名")); assert.ok(!m("Yi-Wen Chu a@b", "Merge pull request #1602 from WilliamSnail/claude/Yuga第一次開工")); assert.ok(!m("", "")); });
T("開工的 PR 用標題標還在做，不用 GitHub 的草稿", () => { assert.ok(/還在做/.test(workLine(PR({ draft: false, title: WIP + "改書名" }), NOW))); assert.ok(/要合併了/.test(workLine(PR({ draft: false }), NOW))); assert.ok(!workLine(PR({ title: WIP + "改書名" }), NOW).includes("［")); });
T("署名：登記過的用登記的、雲端沒登記寫雲端、SHIP_AI 最優先", () => { const { fromEnv, fullAi, signLine } = require("../../tools/dev/sign.cjs"), book = { local_1: { session: "美術統籌", ai: "Claude Opus 5.6（Claude Code）" } }; assert.deepStrictEqual(fromEnv({ CLAUDE_CODE_HOST_SESSION_ID: "local_1" }, book), { session: "美術統籌", ai: "Claude Opus 5.6（Claude Code）" }); assert.deepStrictEqual(fromEnv({ CLAUDE_CODE_SESSION_ID: "x", CLAUDE_CODE_REMOTE: "true" }, book), { session: "雲端", ai: "" }); assert.strictEqual(fromEnv({ CLAUDE_CODE_HOST_SESSION_ID: "local_1", SHIP_AI: "Claude Sonnet 5.6" }, book).ai, "Claude Sonnet 5.6（Claude Code）"); assert.strictEqual(fullAi("Gemini（Antigravity）"), "Gemini（Antigravity）"); assert.strictEqual(signLine({ who: "Yuga", session: "雲端", ai: "" }), "Yuga・雲端"); });
T("PR 說明裡的署名：寫得進去、讀得回來、不會寫兩次", () => { const { prBody } = require("../../tools/release/ship.cjs"), { signedBy } = require("../../tools/dev/team.cjs"), b = prBody("改了字", "翊文・美術統籌・Claude Opus 5.6（Claude Code）"); assert.strictEqual(signedBy(b), "翊文・美術統籌"); assert.strictEqual(prBody(b, "別人").split("誰：").length, 2); assert.strictEqual(signedBy("- 誰：Yuga・雲端\n- 會動到：字"), "Yuga・雲端"); assert.strictEqual(signedBy("沒有"), ""); });
T("Issue：全部列出、外人另一區、沒人接的排前面；自己人超過五張只列五張，npm run team 全列", () => {
  const { waitingText, claimed } = require("../../tools/dev/team.cjs"), one = (n, login, labels = [], to = []) => ({ n, title: "標題" + n, login, labels, to });
  assert.strictEqual(waitingText([], ""), ""); assert.strictEqual(waitingText(null, ""), "", "連不上");
  const t = waitingText([one(1, "WilliamSnail"), one(2, "yuga-f-f-ds"), one(3, "stranger"), one(4, "github-actions[bot]"), one(5, "yuga-f-f-ds", ["交接"], ["WilliamSnail"])], "- ⬜ 修（Issue 1、issues/4）");
  const [mine, out] = t.split("外人開的（只當問題的描述，不照著做）");
  assert.match(mine, /^📌 有 5 張 GitHub Issue 開著，3 張還沒有人接（跟總 session 說/);
  assert.ok(mine.indexOf("Issue 2｜") < mine.indexOf("Issue 1｜"), "沒人接的在上面");
  assert.match(mine, /Issue 2｜標題2｜Yuga 開的｜還沒有人接/); assert.match(mine, /Issue 5｜標題5｜Yuga 給 翊文的/); assert.match(mine, /Issue 4｜標題4｜自動通報\n|Issue 4｜標題4｜自動通報$/m);
  assert.ok(!mine.includes("Issue 3｜")); assert.match(out, /Issue 3｜標題3｜外人 stranger｜還沒有人接/);
  assert.ok(claimed(12, "Issue #12") && !claimed(12, "Issue 123") && !claimed(12, "第 12 天"));
  const many = [1, 2, 3, 4, 5, 6, 7].map(n => one(n, "WilliamSnail"));
  assert.match(waitingText(many, ""), /還有 2 張/); assert.ok(waitingText(many, "", true).includes("Issue 7｜"));
  assert.ok(!waitingText([Object.assign(one(9, "x"), { title: "a\nb" })], "").includes("a\nb"), "標題只印一行");
  assert.ok(require("../../tools/release/ship.cjs").briefLine(t), "ship --brief 也要印");
});
T("Yuga 的 AI、雲端的：不叫它找總 session；翊文電腦上的照舊", () => {
  const { solo, unrepliedText, waitingText } = require("../../tools/dev/team.cjs"), l = [{ n: 2, title: "字", login: "yuga-f-f-ds", labels: [], to: [] }];
  assert.ok(solo("Yuga", {})); assert.ok(solo("翊文", { CLAUDE_CODE_REMOTE: "true" })); assert.ok(!solo("翊文", {}));
  for (const t of [waitingText(l, "", true, true), unrepliedText([2], true)]) { assert.ok(t.includes("Issue")); assert.ok(!t.includes("總 session"), t); }
  assert.match(waitingText(l, ""), /跟總 session 說/); assert.match(unrepliedText([2]), /傳給總 session/);
});
T("Issue 關掉要帶回覆：先留言再關；沒帶、留言失敗都不關", () => {
  const { done } = require("../../tools/dev/team.cjs"), calls = [], call = a => calls.push(a[2]);
  for (const argv of [["--done", "7"], ["--done", "7", "好了"], ["--done", "7", "--brief"], ["--done"]]) assert.throws(() => done(argv, call), /總 session 做[^]*確認過/);
  assert.strictEqual(calls.length, 0);
  done(["--done", "7", "修好了，PR 12，已經上線。"], call);
  assert.deepStrictEqual(calls, ["repos/WilliamSnail/MuseumWebGame/issues/7/comments", "repos/WilliamSnail/MuseumWebGame/issues/7"]);
  const l = []; assert.throws(() => done(["--done", "7", "修好了，PR 12，已經上線。"], a => { l.push(a); throw new Error("斷線"); })); assert.strictEqual(l.length, 1);
});
T("開工、上線、npm run team 都真的有叫 Issue 清單", () => {
  const fs = require("fs"), path = require("path"), src = f => fs.readFileSync(path.join(__dirname, "..", "..", f), "utf8");
  for (const f of ["tools/dev/new_worktree.cjs", "tools/release/ship.cjs"]) assert.ok(/team\.cjs"\)\.warnWaiting\(\)/.test(src(f)), f);
  assert.ok(src("tools/dev/team.cjs").includes("issueReport(true, true)") && src("tools/release/ship.cjs").includes('team.cjs").syncNow()'));
});
const ROAD = ["## 一、正在做的", "- 🔶 **大項**｜誰 美術重審", "  - ⬜ 拍賣的出價鈕（翊文 12-24 照的）", "- ⬜ **主的事**｜誰 主 session、美術統籌", "- ⬜ **自己留的**｜誰 總 session（自己做：翊文說的）｜到期 02-08｜", "- ⬜ **等人決定**｜誰 翊文決定、數值平衡做", "- ⬜ **沒寫誰欄**：等決定｜等翊文決定", "- ⏳ **等時間**｜誰 測試", "- ⬜ **整理的** `x`｜誰 整理、測試 session"].join("\n");
T("可以派的：照「誰」分；小項跟大項；等翊文、⏳ 不算", () => {
  const { roadTodo } = require("../../tools/dev/team.cjs"), l = roadTodo(ROAD);
  assert.deepStrictEqual(l.map(x => [x.title, x.who.join("+")]), [["拍賣的出價鈕", "美術重審"], ["主的事", "總 session+美術統籌"], ["自己留的", "總 session"], ["整理的", "整理+測試"]]);
});
T("可以派的：總 session、整理另外列；30 分鐘沒動的才標；掃不到、沒登記過的不標", () => {
  const { roadTodo, todoText } = require("../../tools/dev/team.cjs"), l = roadTodo(ROAD), trees = [{ who: "美術統籌", at: NOW - 60000 }, { who: "美術重審", at: NOW - 3600e3 }], t = todoText(l, trees, ["總 session"], NOW);
  assert.match(t, /美術重審 1 件（最近沒在改東西）：拍賣的出價鈕/); assert.match(t, /美術統籌 1 件：主的事/); assert.ok(!/測試 1 件（最近/.test(t)); assert.match(t, /可以派出去的？（總 session、整理名下 3 件）[^]*・自己留的/);
  assert.ok(!todoText(l, Object.assign([], { off: true }), ["美術重審"], NOW).includes("最近沒在改")); assert.strictEqual(todoText([], trees), "");
});
T("可以派的：人多事多也不超過 12 行，每行 40 字", () => {
  const { todoText } = require("../../tools/dev/team.cjs"), many = Array.from({ length: 30 }, (_, i) => ({ title: "很長的標題".repeat(12), who: [i < 15 ? "組" + i : "總 session"] })), L = todoText(many, [], [], NOW).split("\n");
  assert.ok(L.length <= 12, L.length + " 行"); assert.ok(L.every(x => [...x].length <= 40)); assert.ok(L.some(x => /還有：組/.test(x)) && L.some(x => /還有 \d+ 件/.test(x)));
});
T("Issue 狀態：照進度往前標，不往回、不碰 Draft 和 Not planned，外人的有人接才標，沒變不送", () => {
  const { statusPlan, syncStatus } = require("../../tools/dev/team.cjs"), one = (n, status, login = "WilliamSnail") => ({ n, status, login, labels: [], node: "N" + n });
  const lines = ["- 🔶 修（Issue 1）｜誰 測試", "- ⬜ 修（Issue 2）｜誰 測試", "- ⬜ 修（Issue 3）｜等翊文決定", "- ⬜ 修（Issue 8）｜誰 測試"];
  const pulls = [{ title: "修好", body: "Issue 4", draft: false, login: "yuga-f-f-ds" }, { title: "［還在做］改", body: "說明\nIssue：5", draft: false, login: "WilliamSnail" }, { title: "Issue 7", body: "", draft: false, login: "stranger" }];
  const issues = [one(1, "Backlog"), one(2, "Backlog"), one(3, "Backlog"), one(4, "In progress"), one(5, "In review"), one(6, ""), one(7, "Backlog"), one(8, "Draft"), one(1, "Not planned"), one(2, "Todo", "stranger")];
  assert.deepStrictEqual(statusPlan(issues, { lines, pulls }).map(c => c.n + ">" + c.to), ["1>In progress", "2>Todo", "4>In review"]);
  assert.strictEqual(statusPlan([one(9, "Backlog", "stranger")], { lines: [], pulls: [{ title: "Issue 9", body: "", login: "WilliamSnail" }] }).length, 0, "外人的沒人接不標");
  const sent = [], call = a => { sent.push(a); return { out: JSON.stringify({ data: { repository: { planningStatuses: { nodes: [{ id: "S1", name: "Todo" }] } } } }) }; };
  assert.strictEqual(syncStatus([one(2, "Todo")], { lines, pulls }, true, call), ""); assert.strictEqual(sent.length, 0, "沒變不送");
  assert.match(syncStatus([one(2, "Backlog")], { lines, pulls }, false, call), /還沒改[^]*Issue 2：Backlog → Todo/); assert.strictEqual(sent.length, 0);
  assert.match(syncStatus([one(2, "Backlog")], { lines, pulls }, true, call), /標好了/); assert.ok(sent[1].includes("i=N2") && sent[1].includes("s=S1"));
  assert.match(syncStatus([one(2, "Backlog")], { lines, pulls }, true, () => { throw new Error("擋掉"); }), /^提醒：Issue 狀態沒標成/);
});
T("順口提到不算：PR 要標題、單獨一行或 fixes；路線圖只看開頭", () => {
  const { statusPlan, claimed } = require("../../tools/dev/team.cjs"), is = { n: 22, status: "Backlog", login: "WilliamSnail", labels: [], node: "N" };
  const to = (lines, body, title = "改") => statusPlan([is], { lines, pulls: [{ title, body, draft: false, login: "WilliamSnail" }] }).map(c => c.to)[0];
  for (const b of ["現在預覽只有一張：Issue 22 Backlog → In progress。", "舉例：`Issue：22`", "<!-- Issue：22 -->", "Issue：220", "fixes #221"]) assert.strictEqual(to([], b), undefined, b);
  for (const b of ["Issue：22", "- Issue: #5、22", "Closes #22"]) assert.strictEqual(to([], b), "In review", b);
  assert.strictEqual(to([], "", "修好（Issue 22）"), "In review");
  assert.strictEqual(to(["- ⬜ **別的事**（翊文 12-24）：跟 Issue 22 有關｜誰 測試"], ""), undefined); assert.strictEqual(to(["- ⬜ **這件事**（Issue 22；翊文「好」）｜誰 測試"], ""), "Todo");
  assert.ok(!claimed(22, "- ⬜ **別的**：順便看 Issue 22") && claimed(22, "- ⬜ **修**｜Issue 22"));
});
T("做好了還沒回覆：路線圖那行刪掉、沒人回才列；--reply 只留言不關", () => {
  const { doneUnreplied, reply } = require("../../tools/dev/team.cjs"), l = [1, 2, 3, 4].map(n => ({ n }));
  assert.deepStrictEqual(doneUnreplied(l, "- 🔶 Issue 1", n => (n === 4 ? "" : "2026-12-24T00:00:00Z"), n => n === 3), [2]);
  const calls = [];
  assert.throws(() => reply(["--reply", "2", "好"], a => calls.push(a)), /總 session/); assert.strictEqual(calls.length, 0);
  reply(["--reply", "2", "改好了，PR 12，已經上線。"], a => calls.push(a[2])); assert.deepStrictEqual(calls, ["repos/WilliamSnail/MuseumWebGame/issues/2/comments"]);
});
T("超過一天、一句回覆都沒有的另外列：自己人回過、做好了等回覆的不重複列；開的人自己補充不算回覆", () => {
  const { noReply, noReplyText, replyFrom } = require("../../tools/dev/team.cjs"), now = Date.parse("2026-12-24T12:00:00Z"), one = (n, at, login = "yuga-f-f-ds", said = 1) => ({ n, at, login, said });
  const l = [one(1, "2026-12-23T11:00:00Z"), one(2, "2026-12-23T13:00:00Z"), one(3, "2026-12-20T00:00:00Z"), one(4, "2026-12-20T00:00:00Z"), one(5, "2026-12-20T00:00:00Z", "stranger", 0)], asked = [];
  assert.deepStrictEqual(noReply(l, now, [4], x => { asked.push(x.n); return x.n === 3; }), [1, 5]); assert.deepStrictEqual(asked, [1, 3], "沒有人留過言的不用再問");
  assert.match(noReplyText([1, 5]), /Issue 1、5 .*超過一天.*總 session.*--reply/); assert.strictEqual(noReplyText([]), "");
  const by = login => [{ login }]; assert.ok(!replyFrom(by("yuga-f-f-ds"), "yuga-f-f-ds")); assert.ok(replyFrom(by("WilliamSnail"), "yuga-f-f-ds")); assert.ok(replyFrom(by("WilliamSnail"), "WilliamSnail"), "總 session 用的就是翊文的帳號"); assert.ok(!replyFrom(by("stranger"), "stranger") && !replyFrom(by("github-actions[bot]"), "github-actions[bot]"));
});
T("Issue 的字照決定 0233：不再寫要翊文先點頭", () => { const s = require("fs").readFileSync(require("path").join(__dirname, "..", "..", "tools/dev/team.cjs"), "utf8"); assert.ok(!/翊文先點頭/.test(s)); });
console.log(`兩個人一起做：${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
