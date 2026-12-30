// 給 AI 重複用的腳本：tools/release/ship.cjs、local_game.cjs、new_doc.cjs、edit_lib.cjs（只測規則，不會真的合併、開伺服器）
const assert = require("assert");
const { parseArgs, commitText, prBody, branchOk, noChecksYet, checksState, noCiWhy, staleHead, titleOk } = require("../../tools/release/ship.cjs");
const wf = require("../../tools/release/wf_run.cjs");
const emuDoc = require("../../tools/dev/emu/emu_doc.cjs");
const wt = require("../../tools/dev/new_worktree.cjs");
const { keepBoth, canAuto } = require("../../tools/release/merge_main.cjs");
const { moveEventNow, rtdbPort, fnPort } = require("../../tools/dev/emu/local_game.cjs");
const { nextDecision, safeName, logText, decisionText } = require("../../tools/content/new_doc.cjs");
const { editorOf } = require("../../tools/dev/edit_lib.cjs");
const { parsePlan, planResult } = require("../../tools/dev/apply_edits.cjs");
const { collectSvgs } = require("../../tools/assets/svg_preview.cjs");
const { parseSizes, localOnly, outPath } = require("../../tools/dev/shot/shot.cjs");

const lib = require("../../tools/dev/emu/emu_lib.cjs");
const qaGiver = require("../../tools/dev/qa/qa_giver.cjs");

const { holdemTotal } = require("../../tools/dev/qa/qa_holdem.cjs");

let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL " + name + "\n    " + (e.stack || e.message)); } };

T("ship：選項看得懂；打錯就停，不會默默照做", () => {
  const o = parseArgs(["--title", "標題", "--body", "內容", "--no-merge"]);
  assert.strictEqual(o.title, "標題");
  assert.ok(o.flags.has("no-merge") && !o.flags.has("skip-local"));
  assert.throws(() => parseArgs(["--tilte", "x"]), /沒有/);
  assert.throws(() => parseArgs(["--title"]), /後面/);
  assert.throws(() => parseArgs(["亂打"]), /看不懂/);
  assert.strictEqual(parseArgs(["--say-now-file", "a.txt"])["say-now-file"], "a.txt"); // 多行的 Discord 文字走檔案（11-17）
});
T("ship：main 不能直接動；空的分支名也不行", () => {
  assert.ok(branchOk("claude/主題"));
  for (const b of ["main", "master", "", null]) assert.ok(!branchOk(b), String(b));
});
T("ship：CI 還沒登記要等，不算失敗；真的失敗不會被當成沒登記", () => {
  assert.ok(noChecksYet("no checks reported on the 'claude/x' branch"));
  assert.ok(!noChecksYet("test\tfail\t1m"));
  assert.ok(!noChecksYet(""));
});
T("ship：CI 的結果（REST 的 check runs，11-15 雲端擋 GraphQL）", () => {
  assert.strictEqual(staleHead("aaa", "bbb"), true, "剛推上去，GitHub 還是舊的"); assert.strictEqual(staleHead("bbb\n", "bbb"), false); assert.strictEqual(staleHead("aaa", ""), false);
  assert.strictEqual(checksState([]), "none");
  assert.ok(/跟 main 衝突/.test(noCiWhy("dirty")), "衝突馬上說，不要等 3 分鐘"); for (const s of ["unknown", "blocked", "unstable", "clean", ""]) assert.strictEqual(noCiWhy(s), null, s);
  assert.strictEqual(checksState([{ status: "in_progress", conclusion: null }, { status: "completed", conclusion: "success" }]), "wait");
  assert.strictEqual(checksState([{ status: "completed", conclusion: "success" }, { status: "completed", conclusion: "skipped" }]), "ok");
  assert.strictEqual(checksState([{ status: "completed", conclusion: "success" }, { status: "completed", conclusion: "failure" }]), "fail");
});
T("ship：commit 和 PR 的署名", () => {
  const c = commitText("改了東西\n", "Claude Opus 5.6", "總 session");
  assert.ok(c.startsWith("改了東西\n\n"));
  assert.ok(c.includes("Co-Authored-By: Claude Code <noreply@anthropic.com>") && c.includes("\nsession: 總 session\n") && c.trim().endsWith("AI: Claude Opus 5.6（Claude Code）"));
  const b = prBody("內容");
  assert.ok(b.trim().endsWith("https://claude.com/claude-code)"));
  assert.strictEqual(prBody(b).split("Generated with").length, 2, "不會多壹行");
  assert.ok(!b.includes("🤖") && prBody("內容\n\n🤖 Generated with [Claude Code](https://claude.com/claude-code)") === b, "結尾不放機器人圖案，自己寫了也拿掉");
  assert.ok(b.trim().endsWith(JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "../../.claude/settings.json"), "utf8")).attribution.pr), "Claude Code 自己開 PR 的結尾要跟 ship 一樣");
});
T("merge：清單兩邊都留、其他只留內容；公告檔和不進 git 的總表可以自動處理；不認得的檔不自動解", () => {
  assert.strictEqual(keepBoth("<<<<<<< a\nA\n=======\nB\n>>>>>>> b\n"), "A\nB\n");
  const l = '<<<<<<< a\nconst O = ["x.js", "new1.js", "z.js"];\n=======\nconst O = ["x.js", "z.js", "new2.js"];\n>>>>>>> b\n';
  assert.strictEqual(keepBoth(l, "list"), 'const O = ["x.js", "new1.js", "z.js", "new2.js"];\n');
  assert.ok(canAuto("shared/game/notices.js") && canAuto("docs/維護日誌/README.md") && canAuto("docs/素材/音效與特效總表.md"));
  assert.ok(!canAuto("shared/core/logic.js"));
});
T("local：活動移到 90 秒後、開壹小時，時間是台灣時間；別場不動；找不到回 null", () => {
  const w = { events: [{ id: "a", date: "2026-11-11", from: "20:00", to: "22:00" }, { id: "b", date: "2026-11-14", from: "20:00", to: "22:00" }] };
  const n = moveEventNow(w, "a", Date.parse("2026-11-09T07:50:00Z")); // 台灣 15:50
  assert.deepStrictEqual([n.events[0].date, n.events[0].from, n.events[0].to], ["2026-11-09", "15:51", "16:51"]);
  assert.deepStrictEqual(n.events[1], w.events[1]);
  assert.strictEqual(w.events[0].from, "20:00", "原本的物件不動");
  assert.strictEqual(moveEventNow(w, "c", 0), null);
  assert.strictEqual(moveEventNow({}, "a", 0), null);
  assert.strictEqual(rtdbPort(8), 17100);
  assert.deepStrictEqual([fnPort(4), fnPort(5)], [9101, 10101], "跟 tools/dev/emu/emulators.cjs 壹樣");
});
T("doc：決定的下一個號碼；檔名不會有不能用的字", () => {
  assert.strictEqual(nextDecision(["0044-趣味節日.md", "0009-x.md", "README.md"]), "0045");
  assert.strictEqual(nextDecision([]), "0001");
  assert.strictEqual(safeName("活動 開跑/通知?"), "活動開跑通知");
});
T("只改 functions/、tools/ 的 PR 也要日誌（12-24）", () => {
  const { isCodeChange } = require("../../tools/check/log_lib.cjs");
  for (const f of ["functions/index.js", "tools/check/a.cjs", "web/src/a.js", "shared/a.js"]) assert.ok(isCodeChange(f), f);
  for (const f of ["docs/現況.md", "content/weeks/a.json", "test/a.test.cjs"]) assert.ok(!isCodeChange(f), f);
});
T("doc：日誌的格式過得了 log_check 要的欄位；類型亂寫就停", () => {
  const t = logText({ topic: "主題", type: "修正", test: "快檢查", scope: ["a.js"], said: ["原話"], related: [], pit: "docs/規則/踩過的坑.md「測試」" }, "2026-11-09 16:00:00", "2026.11.08-1");
  for (const k of ["日期: 2026-11-09 16:00:00", "作者: 翊文", "AI: ", "類型: 修正", "範圍: [a.js]", "PR: 無", "版本: 2026.11.08-1", "測試: ", "狀態: 待合併", "相關: []", "## 為什麼要改", "> 「原話」", "## 改了什麼", "## 怎麼確認的", "## 還沒做、要注意", "## 給下一個人"]) assert.ok(t.includes(k), k);
  assert.throws(() => logText({ topic: "x", type: "亂寫" }, "", ""), /類型/);
  assert.throws(() => logText({ type: "修正" }, "", ""), /topic/);
  assert.ok(t.includes("- 坑寫在：docs/規則/踩過的坑.md「測試」")); assert.throws(() => logText({ topic: "x", type: "修正", test: "快檢查" }, "", ""), /要有 pit/, "修正沒寫坑記在哪就停"); // 12-23
});
T("doc：決定的格式", () => {
  const t = decisionText({ title: "標題", said: ["原話"], body: "## 決定\n\n1. 這樣", outdated: [] }, "0045", "2026-11-09 16:00:00");
  assert.ok(t.startsWith("# 0045 標題\n") && t.includes("- 日期：2026-11-09 16:00:00") && t.includes("> 「原話」") && t.includes("## 決定"));
  assert.throws(() => decisionText({ title: "x" }, "0001", ""), /body/); assert.throws(() => decisionText({ title: "x", body: "y" }, "0001", ""), /outdated/);
});
T("edit：找不到、不只一處都會丟錯；字裡的 $ 不會被吃掉", () => {
  const e = editorOf("甲 乙 甲");
  assert.throws(() => e.edit("甲", "丙"), /2 處/);
  assert.throws(() => e.edit("丁", "丙"), /0 處/);
  assert.strictEqual(editorOf("價錢 X").edit("X", "$$1").text(), "價錢 $$1");
  assert.strictEqual(editorOf("價錢 X").re(/X/, () => "$$1").text(), "價錢 $$1");
  assert.throws(() => editorOf("x").re(/y/, () => ""), /比對不到/);
  assert.strictEqual(editorOf("頭A中B尾").cut("A", "B").text(), "頭B尾");
  assert.throws(() => editorOf("x").cut("A", "B"), /cut/);
  assert.strictEqual(editorOf("a").append("b").text(), "ab");
});

// ---------- discord_commands.cjs / discord_fake.cjs（決定 0051） ----------
T("discord_commands：沒金鑰要說缺哪個、不能連線；ID 不是數字也擋；請求的網址和內容對", () => {
  const { request } = require("../../tools/content/discord/discord_commands.cjs");
  assert.throws(() => request({}), /DISCORD_BOT_TOKEN.*DISCORD_APPLICATION_ID.*DISCORD_GUILD_ID/);
  assert.throws(() => request({ DISCORD_BOT_TOKEN: "t", DISCORD_APPLICATION_ID: "abc", DISCORD_GUILD_ID: "123456" }), /數字/);
  const r = request({ DISCORD_BOT_TOKEN: "secret-token", DISCORD_APPLICATION_ID: "111111", DISCORD_GUILD_ID: "222222" });
  assert.strictEqual(r.url, "https://discord.com/api/v10/applications/111111/guilds/222222/commands");
  assert.strictEqual(r.headers.Authorization, "Bot secret-token");
  const body = JSON.parse(r.body);
  assert.ok(body.length >= 8 && body.every(c => /^pepe-/.test(c.name)));
});
T("discord_commands：錯誤訊息裡的 token 會遮掉", () => {
  const { redact } = require("../../tools/content/discord/discord_commands.cjs");
  assert.ok(!redact("bad Bot secret-token here").includes("secret-token"));
  assert.strictEqual(redact("沒有 token"), "沒有 token");
});


T("apply_edits：反引號、$、引號、反斜線都逐字；少標記會丟錯", () => {
  const nasty = "`a${b}` \"c\" 'd' \\n $& $1";
  const steps = parsePlan(`@@@ 檔案 a.md\n@@@ 舊\n舊\n字\n@@@ 新\n${nasty}\n@@@ 完\n@@@ 檔案 b.md\n@@@ 整檔\n${nasty}\n@@@ 完\n`);
  const r = planResult(steps, () => "頭\n舊\n字\n尾");
  assert.deepStrictEqual(r.errors, []);
  assert.strictEqual(r.files["a.md"], `頭\n${nasty}\n尾`);
  assert.strictEqual(r.files["b.md"], nasty + "\n");
  assert.throws(() => parsePlan("@@@ 舊\nx\n@@@ 新\ny\n@@@ 完\n"), /檔案/);
  assert.throws(() => parsePlan("@@@ 檔案 a\n@@@ 舊\nx\n@@@ 完\n"), /缺/);
  assert.throws(() => parsePlan("@@@ 檔案 a\n@@@ 舊\nx\n@@@ 新\ny\n"), /還沒有/);
  assert.throws(() => parsePlan(""), /沒有要改/);
});
T("apply_edits：找不到、不只壹處、沒有檔都回報；Windows 換行也比得到；同壹檔可以連改", () => {
  const steps = o => parsePlan(`@@@ 檔案 a\n@@@ 舊\n${o}\n@@@ 新\n丙\n@@@ 完\n`);
  assert.match(planResult(steps("丁"), () => "甲 乙").errors[0], /0 處/);
  assert.match(planResult(steps("甲"), () => "甲 甲").errors[0], /2 處/);
  assert.match(planResult(steps("甲"), () => null).errors[0], /沒有這個檔/);
  assert.strictEqual(planResult(steps("甲\n乙"), () => "頭\r\n甲\r\n乙\r\n尾").files.a, "頭\r\n丙\r\n尾");
  const two = parsePlan("@@@ 檔案 a\n@@@ 舊\n甲\n@@@ 新\n乙\n@@@ 完\n@@@ 舊\n乙\n@@@ 新\n丙\n@@@ 完\n");
  assert.strictEqual(planResult(two, () => "甲").files.a, "丙");
});

T("ship：標題太短擋下來（--title x 會變成推不回來的 commit 訊息）", () => {
  assert.ok(titleOk("排行榜每天更新"));
  for (const t of ["x", "", null, "  ab  "]) assert.ok(!titleOk(t), String(t));
});
T("wf：參數看得懂，打錯就停；只認新的那一次（舊的不能當成功）", () => {
  const o = wf.parseArgs(["discord-announce.yml", "-f", "a=1=2", "--file", "message=文.txt", "--ref", "b", "--grep", "x"], () => " 多行\n文字 \n");
  assert.deepStrictEqual(o, { workflow: "discord-announce.yml", ref: "b", grep: "x", inputs: { a: "1=2", message: "多行\n文字" } });
  assert.strictEqual(wf.parseArgs(["a.yml"]).ref, "main");
  assert.throws(() => wf.parseArgs([]), /檔名/);
  assert.throws(() => wf.parseArgs(["a.yml", "-f", "沒有等號"]), /名字=內容/);
  assert.throws(() => wf.parseArgs(["a.yml", "--打錯"]), /沒有/);
  assert.throws(() => wf.parseArgs(["a.yml", "b.yml"]), /看不懂/);
  assert.strictEqual(wf.logBody("log\t步驟\t2026-11-09T01:02:03Z 公告發了。"), "公告發了。");
});
T("emu:doc：連接埠跟模擬器一樣；巢狀欄位；值會轉型；寫錯就停", () => {
  assert.deepStrictEqual([3, 4, 6].map(emuDoc.firestorePort), [11180, 12180, 14180]);
  assert.deepStrictEqual(emuDoc.setPath({ ec: { n: 3, wins: 1 } }, "ec.n", 0), { ec: { n: 0, wins: 1 } });
  assert.deepStrictEqual(emuDoc.setPath({}, "a.b", 1), { a: { b: 1 } });
  assert.deepStrictEqual(emuDoc.pairs(["bankroll=-500000", "on=true", "nick=小明"]), [["bankroll", -500000], ["on", true], ["nick", "小明"]]);
  assert.throws(() => emuDoc.pairs([]), /欄位=值/);
  assert.throws(() => emuDoc.pairs(["沒有等號"]), /欄位=值/);
  for (const v of [1, 1.5, true, "字", null]) assert.strictEqual(emuDoc.fromFs(emuDoc.toFs(v)), v);
});
T("wt：分支要 claude/ 開頭；缺東西就停", () => {
  assert.deepStrictEqual(wt.parseArgs(["--dir", "d", "--branch", "claude/主題", "--road", "做新的桌子"]), { dir: "d", name: null, branch: "claude/主題", where: null, road: "做新的桌子", remove: false }); assert.strictEqual(wt.parseArgs(["--name", "x", "--branch", "claude/x", "--where", "賭場", "--road", "不用：只改壹個錯字"]).where, "賭場");
  assert.strictEqual(wt.parseArgs(["--dir", "d", "--remove"]).remove, true);
  for (const b of ["main", "claude/", "claude/有 空白"]) assert.throws(() => wt.parseArgs(["--dir", "d", "--branch", b]), /claude/);
  assert.throws(() => wt.parseArgs(["--branch", "claude/x"]), /--dir/);
  for (const r of [[], ["--road", "不用"], ["--road", "不用："]]) assert.throws(() => wt.parseArgs(["--name", "x", "--branch", "claude/x", ...r]), /先寫路線圖/, "沒說要做什麼不給開（12-24）");
  const road = "# 未來\n\n## 一、正在做的\n\n- 🔶 **舊的**：還差｜誰 美術\n  - ⬜ 第二步\n\n## 二、排隊\n", a = wt.roadText(road, "新的桌子", "claude/桌子", "翊文・總 session");
  assert.ok(a.text.includes("## 一、正在做的\n\n- 🔶 **新的桌子**（分支 `claude/桌子`）｜誰 翊文・總 session\n- 🔶 **舊的**"), a.text); assert.strictEqual(a.hit, "");
  const b = wt.roadText(road, "第二步", "claude/桌子", "翊文"); assert.ok(b.text === road && b.hit.includes("第二步"), "已經有那一行就不重複寫");
  assert.throws(() => wt.parseArgs(["--dir", "d", "亂打"]), /看不懂/);
});

T("svg：找得到壹天、整週裡每幅 svg，標出在哪、叫什麼", () => {
  const fs = require("fs"), os = require("os"), path = require("path");
  const dir = require("../tmp_dir.cjs").tmpDir("svgtest-");
  fs.writeFileSync(path.join(dir, "d1.json"), JSON.stringify({ show: { works: [{ id: "a", title: "甲", svg: ["<svg viewBox='0 0 1 1'>", "</svg>"] }, { id: "b", art: "frog" }] } }));
  fs.writeFileSync(path.join(dir, "d2.json"), JSON.stringify({ books: [{ title: "乙", svg: "<svg></svg>" }] }));
  fs.writeFileSync(path.join(dir, "week.json"), JSON.stringify({ svg: "<svg></svg>" }));
  const all = collectSvgs([dir]);
  assert.strictEqual(all.map(x => x.title).join(), "甲,乙", "只看 dN.json，按天排");
  assert.strictEqual(all[0].svg, "<svg viewBox='0 0 1 1'></svg>", "陣列接起來");
  assert.ok(all[0].where.includes("d1.json") && all[0].where.includes("works[0]"));
  assert.strictEqual(collectSvgs([path.join(dir, "d2.json")]).length, 1);
  fs.rmSync(dir, { recursive: true, force: true });
});
T("shot:words：同樣的字出現兩次、只剩一次，也算少了", () => {
  const d = require("../../tools/dev/shot/shot_words.cjs").diff(["開壹包", "45%", "45%"], ["45%", "開壹包", "新的"]);
  assert.deepStrictEqual(d, { miss: ["45%"], more: ["新的"] });
});
T("shot：大小看得懂、只准 localhost、檔名帶畫面和大小", () => {
  assert.deepStrictEqual(parseSizes("1100x640, p375").map(s => [s.name, s.w, s.h, s.phone]), [["1100x640", 1100, 640, false], ["p375", 375, 740, true]]);
  assert.deepStrictEqual(parseSizes().map(s => `${s.w}x${s.h}`), ["1707x850", "1366x650", "375x740", "360x640"], "沒給就照 AGENTS.md 第 2 節規定要看的四種");
  assert.ok(require("fs").readFileSync(require("path").join(__dirname, "../../AGENTS.md"), "utf8").includes("電腦 1707×850、1366×650，手機 375×740、360×640"), "跟 AGENTS.md 寫的要一樣");
  assert.strictEqual(parseSizes("all").length, Object.keys(require("../../tools/check/ui_reach.cjs").SIZES).length);
  assert.throws(() => parseSizes("big"), /寬x高/);
  assert.throws(() => localOnly("https://pepe-museum.web.app/"), /localhost/);
  assert.ok(localOnly("http://localhost:5287/#lobby").includes("#lobby"));
  assert.ok(outPath("a.png", { name: "p375" }, false).endsWith("a.png")); assert.ok(/圖[\\/]p375\.png$/.test(outPath("圖", { name: "p375" }, true))); assert.throws(() => outPath("a.png", { name: "p375" }, true), /資料夾/);
});
// 11-14：ship 的 --say、--after-deploy、公告警告、日誌當說明；npm run say、npm run notice
const SH = require("../../tools/release/ship.cjs"), SAY = require("../../tools/content/discord/say.cjs"), NO = require("../../tools/content/notice/notice.cjs");
T("ship：新選項 --say、--after-deploy、--no-notice", () => {
  const o = SH.parseArgs(["--title", "標題標題", "--say", "🎲 上線", "--after-deploy", "gh workflow run x.yml", "--no-notice"]);
  assert.strictEqual(o.say, "🎲 上線"); assert.strictEqual(o["after-deploy"], "gh workflow run x.yml"); assert.ok(o.flags.has("no-notice"));
});
T("ship：沒給說明就拿維護日誌的兩段", () => {
  const md = "---\n日期: x\n---\n\n## 為什麼要改\n\n> 「這個」\n\n## 改了什麼\n\n- 甲\n- 乙\n\n## 怎麼確認的\n\n- 跑過\n";
  assert.strictEqual(SH.bodyFromLog(md), "> 「這個」\n\n- 甲\n- 乙");
  assert.strictEqual(SH.bodyFromLog("沒有段落"), "");
});
T("ship：改了玩家看得到的檔卻沒公告會警告；有公告、只改 tools 不警告", () => {
  assert.ok(/沒有加館方公告/.test(SH.noticeWarning(["web/src/rooms/bank/ui_bank.js", "docs/維護日誌/2026/x.md"])));
  assert.strictEqual(SH.noticeWarning(["web/src/rooms/bank/ui_bank.js", "content/notices/upd-x.json"]), "");
  assert.ok(/明天換日後看得到/.test(SH.rolloverWarning(["functions/casino/core.js"])) && /換日/.test(SH.rolloverWarning(["shared/casino/report.js"])));
  assert.strictEqual(SH.rolloverWarning(["web/src/rooms/bank/ui_bank.js", "shared/bank/core.js"]), "");
  assert.strictEqual(SH.noticeWarning(["tools/content/discord/say.cjs", "docs/未來更新.md", "test/x.test.cjs"]), "");
});
T("say：空的、太長、@ 人都擋下來", () => {
  assert.strictEqual(SAY.checkText("  🎲 好  "), "🎲 好");
  assert.throws(() => SAY.checkText(""), /沒有/);
  assert.throws(() => SAY.checkText("x".repeat(2000)), /太長/);
  assert.throws(() => SAY.checkText("大家 @everyone"), /@/);
  assert.throws(() => SAY.checkText("<@123456>"), /@/);
});
T("notice：組出公告、area 要對、id 不重複、預設日期", () => {
  const env = { areas: ["賭場", "其他"], cats: ["館方公告", "特展活動"], levels: ["主打", "搬家", "一般"], today: "2026-11-14", existingIds: ["dup-id"] };
  const N = a => NO.parse(["--level", "一般", ...a]);
  assert.throws(() => NO.build(NO.parse(["--area", "賭場", "--title", "賭場的新東西", "x"]), env), /--level/);
  assert.throws(() => NO.build(NO.parse(["--area", "賭場", "--level", "不提", "--title", "賭場的新東西", "x"]), env), /不加公告/);
  assert.throws(() => NO.build(NO.parse(["--area", "賭場", "--level", "主打", "--title", "賭場的新東西", "x"]), env), /--miss/);
  assert.strictEqual(NO.build(NO.parse(["--area", "賭場", "--level", "主打", "--miss", "玩不到新的", "--title", "賭場的新東西", "x"]), env).level, "主打");
  const n = NO.build(N(["--area", "賭場", "--title", "賭場的新東西", "第壹句", "第二句"]), env);
  assert.strictEqual(n.publish, "2026-11-14"); assert.strictEqual(n.expire, "2027-12-31"); assert.strictEqual(n.importance, "low");
  assert.deepStrictEqual(n.sections, [["改了什麼", ["第壹句", "第二句"]]]);
  assert.ok(/^upd-2026-11-14-[0-9a-f]{6}$/.test(n.id));
  assert.throws(() => NO.build(N(["--area", "亂寫", "--title", "賭場的新東西", "x"]), env), /area/);
  assert.throws(() => NO.build(N(["--area", "賭場", "--title", "賭場的新東西", "--id", "dup-id", "x"]), env), /已經有了/);
  assert.throws(() => NO.build(N(["--area", "賭場", "--title", "賭場的新東西"]), env), /至少/);
  // 寫出來的是一個 JSON 檔（content/notices/<id>.json），帶寫入時間 at
  const obj = JSON.parse(NO.render(n, "2026-11-14T00:00:00.000Z"));
  assert.strictEqual(obj.at, "2026-11-14T00:00:00.000Z"); assert.strictEqual(obj.id, n.id);
  assert.strictEqual(obj.area, "賭場"); assert.strictEqual(obj.sections[0][1][1], "第二句");
});
T("emu_lib：帳號跟網頁壹樣（dev-十六進位最多 40 字元）、連接埠照套數", () => {
  assert.strictEqual(lib.idOf("小明"), "dev-" + Buffer.from("小明").toString("hex"));
  assert.strictEqual(lib.idOf("一二三四五六七八九十壹貳").length, 4 + 40);
  assert.strictEqual(lib.emailOf("a"), "dev-61@dev.local");
  assert.deepStrictEqual(lib.ports(7), { auth: 16099, fn: 12101, fs: 15180, rtdb: 16100 });
});
T("qa_giver：拜託骰點用同壹條公式、Lv0 不出、同壹個 uid 同壹天結果穩定", () => {
  const a = qaGiver.offersFor("uid-x", "2026-11-21", {}), b = qaGiver.offersFor("uid-x", "2026-11-21", {});
  assert.deepStrictEqual(a, b);
  assert.strictEqual(a.length, 6);
  assert.ok(qaGiver.offersFor("uid-x", "2026-11-21", { clerk: 0 }).find(o => o.id === "clerk").shows === false);
  assert.strictEqual(qaGiver.lvXp(0), 0);
  assert.ok(qaGiver.lvXp(1) > 0 && qaGiver.lvXp(2) > qaGiver.lvXp(1));
});

T("qa_holdem：守恆總額＝錢包＋桌上（扣旅客）＋莊家＋world＋預算＋館＋政府", () => {
  const table = { order: ["a", "npc:v-x"], seats: { a: { stack: 90, put: 10 }, "npc:v-x": { stack: 40, put: 5 } } };
  const r = holdemTotal([100, 200], table, { bankroll: 1000, world: 5000, budget: 300, museum: 20, gov: 3, led: { x: { holdemRake: 7 } } });
  assert.deepStrictEqual([r.wallets, r.table, r.npcOnTable, r.house, r.total, r.rake], [300, 145, 45, 6323, 300 + 145 - 45 + 6323, 7]);
  assert.strictEqual(holdemTotal([], null, null).total, 0);
});

T("emu_proxy：沒有代理什麼都不加；有代理時連自己直接連、連外面還是走代理（12-22 雲端開不起模擬器）", () => {
  const { spawnSync } = require("../../tools/dev/child.cjs"), px = require("../../tools/dev/emu/emu_proxy.cjs");
  assert.deepStrictEqual(px.proxyArgs({ PATH: "x", HTTPS_PROXY: "" }), []);
  assert.strictEqual(px.proxyArgs({ https_proxy: "http://127.0.0.1:1" })[0], "--require");
  assert.strictEqual(px.noProxyOf({ NO_PROXY: "a.test,localhost" }), "a.test,localhost,127.0.0.1,::1");
  // 真的連一次：一台假代理（記下誰來過）、一台本機伺服器，照 firebase-tools 的寫法用 undici.ProxyAgent
  const code = `const http = require("http"), u = require("undici"), seen = [];
    const proxy = http.createServer(), web = http.createServer((q, r) => r.end("local"));
    proxy.on("connect", (q, s) => { seen.push(q.url); s.end("HTTP/1.1 403 Forbidden\\r\\n\\r\\n"); });
    proxy.listen(0, "127.0.0.1", () => web.listen(0, "127.0.0.1", async () => {
      const dispatcher = new u.ProxyAgent({ uri: "http://127.0.0.1:" + proxy.address().port });
      const local = await u.fetch("http://127.0.0.1:" + web.address().port, { dispatcher }).then(r => r.text(), () => "blocked");
      await u.fetch("https://outside.test/", { dispatcher }).catch(() => {});
      console.log(JSON.stringify({ local, seen })); process.exit(0);
    }));`;
  const env = Object.assign({}, process.env, { HTTPS_PROXY: "http://127.0.0.1:1", NODE_OPTIONS: "" }); delete env.NO_PROXY; delete env.no_proxy;
  const go = args => JSON.parse(spawnSync(process.execPath, [...args, "-e", code], { cwd: require("path").join(__dirname, "..", ".."), encoding: "utf8", timeout: 20000, env }).stdout);
  assert.deepStrictEqual(go(px.proxyArgs(env)), { local: "local", seen: ["outside.test:443"] });
  assert.strictEqual(go([]).local, "blocked", "不帶這支會被擋：哪天 firebase-tools 或 undici 自己修好了，這支就可以拿掉");
});

T("wt --look：只給分支就好；跟開工、收掉的選項混用就停", () => {
  assert.strictEqual(wt.parseArgs(["--look", "claude/某分支"]).look, "claude/某分支");
  assert.strictEqual(wt.parseArgs(["--look", "origin/yuga/書名"]).look, "yuga/書名");
  for (const extra of [["--name", "x"], ["--dir", "x"], ["--branch", "claude/y"], ["--road", "做事情啦"], ["--where", "賭場"], ["--remove"]]) assert.throws(() => wt.parseArgs(["--look", "claude/a", ...extra]), /只是拿來看/, extra[0]);
});
T("wt --look：沒寫分支、寫了怪的就停", () => {
  for (const bad of [[], ["--remove"], ["a b"], ["a..b"]]) assert.throws(() => wt.parseArgs(["--look", ...bad]), /哪個分支/);
});

console.log(`${pass} passed, ${fail} failed（重複用的腳本）`);
process.exit(fail ? 1 : 0);
