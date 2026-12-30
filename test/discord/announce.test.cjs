// tools/content/discord/announce.cjs：預約公告、今日館訊八點半、活動開跑：時間換算、該發哪幾則、不重發、工作流程對得上（不會真的連 Discord）
const assert = require("assert");
const fs = require("fs"), path = require("path"), os = require("os");
const { parseAt, parseSchedule, cronOf, scheduleBlock, syncWorkflow, duePosts, runDue, dayEntry, eventEntry, autoEntries, eventSlotOk, deployBroken, deployNotReady, blockedState, DAY_POST_AT, RETRY_MIN, WINDOW_MIN, DAY_POST_FROM, EVENT_EARLY_MIN, EVENT_SLOTS, FIXED_CRONS, PERIODIC_CRON } = require("../../tools/content/discord/announce.cjs");
const { shared } = require("../../tools/content/discord/discord_post.cjs");

let pass = 0, fail = 0;
const tests = [];
const T = (name, fn) => tests.push([name, fn]);
const MIN = 60000;
const one = (id, at, lines = ["字"]) => ({ id, at, lines });
const parse = list => parseSchedule({ "公告": list });
const ms = at => parseAt(at), one2 = (id, at) => ({ id, at, atMs: parseAt(at) });

T("台灣時間換成 UTC 的 cron，跨日、跨年都對", () => {
  assert.strictEqual(cronOf(ms("2026-11-10 12:00")), "0 4 10 11 *");
  assert.strictEqual(cronOf(ms("2026-11-10 05:15")), "15 21 9 11 *");
  assert.strictEqual(cronOf(ms("2027-01-01 03:05")), "5 19 31 12 *");
});
T("不是真的日期、格式不對都擋", () => {
  for (const bad of ["2026-13-01 10:00", "2026-02-30 10:00", "2026-11-10 24:00", "2026-11-10 12:60", "明天中午", "2026-11-10", "2026-11-10T12:00", "", null]) {
    assert.strictEqual(parseAt(bad), null, String(bad));
  }
  assert.ok(parseAt("2028-02-29 00:00"), "閏年的 2/29 是真的");
});
T("清晨部署完，等得到今天的館訊；發過了、已經到時間、還要太久的不等（12-24）", () => {
  const A = require("../../tools/content/discord/announce.cjs"), G = shared(), d = A.dayEntry("2026-W52", 4, "2026-12-24", G.addDays), w = (now, posted = []) => A.nextWait([d, one2("late", "2026-12-24 20:00")], posted, ms(now));
  assert.strictEqual(w("2026-12-24 03:57").id, "day-2026-W52-d4"); assert.strictEqual(w("2026-12-24 03:57", ["day-2026-W52-d4"]), null, "發過的不等");
  assert.strictEqual(w("2026-12-24 08:30"), null, "到時間了直接發，不是用等的"); assert.strictEqual(w("2026-12-24 02:30"), null, "GitHub 一個工作最多 6 小時：太早的不等");
  const y = f => fs.readFileSync(path.join(__dirname, "../../.github/workflows", f), "utf8"), t = +/timeout-minutes: (\d+)/.exec(y("discord-wait.yml"))[1];
  assert.ok(t > A.WAIT_MAX_MIN && t < 360, "工作的時間上限要比最多等多久長，又不能超過 6 小時"); assert.ok(/announce\.cjs --next; then\s+gh workflow run discord-wait\.yml/.test(y("deploy.yml")), "部署完要叫它"); assert.ok(!/secrets\./.test(y("discord-wait.yml")), "等的那支不用金鑰");
});
T("排程檔寫錯，一讀就丟錯（不要等到時間才發現）", () => {
  assert.throws(() => parseSchedule({}), /陣列/);
  assert.throws(() => parse([one("a b", "2026-11-10 12:00")]), /id/);
  assert.throws(() => parse([one("a", "2026-11-10 12:00"), one("a", "2026-11-11 12:00")]), /重複/);
  assert.throws(() => parse([one("a", "明天")]), /時間/);
  assert.throws(() => parse([one("a", "2026-11-10 12:00", ["  "])]), /沒有文字/);
  assert.throws(() => parse([{ id: "a", at: "2026-11-10 12:00", lines: "字" }]), /lines/);
  assert.throws(() => parse([one("a", "2026-11-10 12:00", ["字".repeat(2000)])]), /太長/);
});
T("照時間排；lines 用換行接起來；中文 id 可以", () => {
  const e = parse([one("晚", "2026-11-11 12:00"), one("早", "2026-11-10 12:00", ["一行", "二行"])]);
  assert.deepStrictEqual(e.map(x => x.id), ["早", "晚"]);
  assert.strictEqual(e[0].text, "一行\n二行");
});
T("到時間才發；還在時限內補發；過了時限不發；發過不再發；明年同一天不會再發", () => {
  const e = parse([one("a", "2026-11-10 12:00")]), at = e[0].atMs;
  assert.strictEqual(duePosts(e, [], at - MIN).due.length, 0, "還沒到");
  assert.strictEqual(duePosts(e, [], at).due.length, 1, "剛好到");
  assert.strictEqual(duePosts(e, [], at + RETRY_MIN * MIN).due.length, 1, "補的那次");
  assert.strictEqual(duePosts(e, ["a"], at + RETRY_MIN * MIN).due.length, 0, "發過了");
  assert.strictEqual(duePosts(e, [], at + WINDOW_MIN * MIN).due.length, 1, "時限的最後一刻");
  const late = duePosts(e, [], at + (WINDOW_MIN + 1) * MIN);
  assert.strictEqual(late.due.length, 0);
  assert.strictEqual(late.late.length, 1);
  assert.strictEqual(duePosts(e, [], at + 365 * 24 * 60 * MIN).due.length, 0, "cron 沒有年，明年會再跑");
});
T("發的時候最後面有入館連結；發成功才記下來", async () => {
  const e = parse([one("a", "2026-11-10 12:00", ["公告內容"])]), sent = [];
  const r = await runDue(e, [], e[0].atMs, async m => { sent.push(m); return true; });
  assert.deepStrictEqual(r.posted, ["a"]);
  assert.strictEqual(r.sent, 1);
  assert.ok(sent[0].startsWith("公告內容\n\n"));
  assert.ok(sent[0].includes("pepe-museum.web.app"));
});
T("一則失敗不影響別則，失敗的不記下來（補的那次會再試）；沒放金鑰也不算發過", async () => {
  const e = parse([one("a", "2026-11-10 12:00"), one("b", "2026-11-10 12:01")]);
  const r = await runDue(e, [], e[1].atMs, async m => { if (r0.n++ === 0) throw new Error("Discord 回 500"); return true; });
  assert.deepStrictEqual(r.posted, ["b"]);
  assert.deepStrictEqual(r.failed, ["a"]);
  const noKey = await runDue(e, [], e[1].atMs, async () => false);
  assert.deepStrictEqual(noKey.posted, []);
  assert.deepStrictEqual(noKey.failed, ["a", "b"]);
});
const r0 = { n: 0 };
T("工作流程（12-06 起）：固定的時間加每 15 分鐘看一次；預約公告不再各排時間，有幾則都一樣", () => {
  const block = scheduleBlock(parse([one("a", "2026-11-10 12:50")]));
  assert.ok(!block.includes('- cron: "50 4 10 11 *"'), "不再每則排自己的時間");
  assert.strictEqual(block, scheduleBlock([]), "預約公告幾則都不影響工作流程");
  assert.ok(block.includes("schedule:"));
  FIXED_CRONS.forEach(([c]) => assert.ok(block.includes(`- cron: "${c}"`), c));
  assert.ok(block.includes(`- cron: "${PERIODIC_CRON[0]}"`));
  const mins = PERIODIC_CRON[0].split(" ")[0].match(/^(\d+)-59\/(\d+)$/);
  assert.ok(mins && Number(mins[2]) >= 15, "最多每 15 分鐘一次（每 5 分鐘一個月的執行紀錄太多，健康檢查只看最近 200 筆）");
  assert.ok(Number(mins[1]) % 15 !== 0, "避開整點");
});
// 台灣時間的 "HH:MM"（固定的 cron 是 UTC）
const tw = cron => { const [m, h] = cron.split(" ").map(Number); return `${String((h + 8) % 24).padStart(2, "0")}:${String(m).padStart(2, "0")}`; };
T("固定的時間換回台灣時間是對的：今日館訊排在可發的鐘點之後；活動開始前幾分鐘跑、開始後補一次；週末那場只有週末", () => {
  const times = FIXED_CRONS.map(([c]) => tw(c));
  assert.deepStrictEqual(times, ["08:33", "09:17", "19:53", "20:13", "13:53", "14:13"]);
  assert.deepStrictEqual(EVENT_SLOTS.map(s => s.from), ["20:00", "14:00"]);
  assert.ok(FIXED_CRONS.slice(4).every(([c]) => c.endsWith("* * 0,6")), "週六、週日（UTC 也是同一天）");
  const before = parseAt("2026-11-11 20:00") - EVENT_EARLY_MIN * MIN, run = parseAt("2026-11-11 19:53");
  assert.ok(run >= before, "19:53 跑的時候要已經可以發");
});
const addDays = (...x) => shared().addDays(...x);
T("今日館訊：08:30 以前不發；當天都可以補；隔天 05:00 換日就不發，也不算漏發", () => {
  const e = [dayEntry("2026-W46", 2, "2026-11-10", addDays)];
  assert.strictEqual(duePosts(e, [], ms("2026-11-10 07:49")).due.length, 0);
  assert.strictEqual(duePosts(e, [], ms("2026-11-10 08:30")).due.length, 1);
  assert.strictEqual(duePosts(e, [], ms("2026-11-10 23:30")).due.length, 1, "當天很晚才合併的");
  assert.strictEqual(duePosts(e, [], ms("2026-11-11 05:00")).due.length, 1, "最後一刻");
  const after = duePosts(e, [], ms("2026-11-11 05:01"));
  assert.strictEqual(after.due.length + after.late.length, 0);
  assert.strictEqual(duePosts(e, [e[0].id], ms("2026-11-10 08:47")).due.length, 0, "補的那次不重發");
});
const oneEv = (date, from, to) => shared().cleanEvents([{ id: "x", kind: "coopBoost", date, from, to, title: "加班夜", words: "字" }], "2026-11-09", "2026-W46")[0];
T("活動開跑：開始前 10 分鐘起可以發；活動結束就不發，也不算漏發", () => {
  const e = [eventEntry(oneEv("2026-11-11", "20:00", "22:00"))];
  assert.strictEqual(e[0].id, "event-2026-W46/x");
  assert.strictEqual(duePosts(e, [], ms("2026-11-11 19:49")).due.length, 0);
  assert.strictEqual(duePosts(e, [], ms("2026-11-11 19:50")).due.length, 1);
  assert.strictEqual(duePosts(e, [], ms("2026-11-11 21:59")).due.length, 1);
  const after = duePosts(e, [], ms("2026-11-11 22:01"));
  assert.strictEqual(after.due.length + after.late.length, 0);
});
T("自動的訊息直接用（入館連結不會多壹個）；發成功才記下來", async () => {
  const e = eventEntry(oneEv("2026-11-11", "20:00", "22:00")), sent = [];
  const r = await runDue([e], [], ms("2026-11-11 20:03"), async m => { sent.push(m); return true; });
  assert.deepStrictEqual(r.posted, [e.id]);
  assert.strictEqual(sent[0].split("pepe-museum.web.app").length, 2);
});
T("讀真的週：改版之前發過的今日館訊不會重發；排好的活動都在", () => {
  const ids = autoEntries().map(x => x.id);
  assert.ok(!ids.includes("day-2026-W46-d1"), "11-09 那天部署時發過了");
  assert.ok(DAY_POST_FROM > "2026-11-09");
  assert.ok(ids.includes("event-2026-W46/double11"));
  assert.ok(ids.includes("event-2026-W46/winter-trial"));
});
T("揭露週：那天的今日館訊後面多壹則「館裡有些不壹樣了」，不寫細節；沒有那天的檔、跳過的不發", () => {
  const { beatPost } = require("../../tools/content/discord/discord_post.cjs");
  const os = require("os"), dir = require("../tmp_dir.cjs").tmpDir("beat-");
  fs.mkdirSync(path.join(dir, "2026-W47"));
  fs.writeFileSync(path.join(dir, "2026-W47", "week.json"), JSON.stringify({ start: "2026-11-16" }));
  assert.ok(!autoEntries(dir).some(e => e.id.startsWith("beat-")), "週三的檔還沒有就不發");
  fs.writeFileSync(path.join(dir, "2026-W47", "d3.json"), "{}");
  const b = autoEntries(dir).find(e => e.id === "beat-b01");
  assert.ok(b && b.at === "2026-11-18 08:30" && b.isDay, "週一排的揭露週：d3 那天發");
  const m = b.make();
  assert.ok(m.includes("館裡有些不壹樣了") && m.includes("pepe-museum.web.app"));
  const detail = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "content", "story", "帳本.json"), "utf8")).revealBeats.list[0].detail;
  assert.ok(!m.includes(detail.slice(0, 8)) && !/正字|高度|B1/.test(m), "訊息不能帶出揭露的內容");
  assert.notStrictEqual(beatPost(0), beatPost(1), "每次換句子");
  fs.rmSync(dir, { recursive: true, force: true });
});
T("活動的時間開得到開跑公告嗎：平日 20:00，週末 14:00、20:00", () => {
  assert.ok(eventSlotOk("2026-11-11", "20:00"), "週三");
  assert.ok(!eventSlotOk("2026-11-11", "14:00"), "週三下午沒有檢查");
  assert.ok(eventSlotOk("2026-11-14", "14:00"), "週六");
  assert.ok(eventSlotOk("2026-11-15", "14:00"), "週日");
  assert.ok(!eventSlotOk("2026-11-14", "21:00"));
});
T("部署壞了才不發今日館訊：還在跑、讀不到都照發", () => {
  for (const ok of ["completed/success", "in_progress/", "queued/", "", null, undefined]) assert.strictEqual(deployBroken(ok), false, String(ok));
  for (const bad of ["completed/failure", "completed/cancelled", "completed/timed_out"]) assert.strictEqual(deployBroken(bad), true, bad);
});
T("定時的備援要等部署完才發今日館訊（11-16）：還在跑、排隊、還沒開始（stale）都先不發；手動叫的（部署成功後、deploy.yml 最後壹步）只有壞了才擋", () => {
  for (const s of ["in_progress/", "queued/", "stale/", "completed/failure", "completed/cancelled"]) assert.strictEqual(deployNotReady(s), true, s);
  for (const s of ["completed/success", "", null, undefined]) assert.strictEqual(deployNotReady(s), false, String(s) + "：成功、讀不到都照發");
  assert.strictEqual(blockedState("in_progress/", "schedule"), true, "定時：部署中不發");
  assert.strictEqual(blockedState("in_progress/", "workflow_dispatch"), false, "手動：deploy.yml 自己叫的時候它還在跑，不能擋");
  assert.strictEqual(blockedState("stale/", "workflow_dispatch"), false);
  assert.strictEqual(blockedState("completed/failure", "workflow_dispatch"), true, "手動：部署壞了照擋");
  assert.strictEqual(blockedState("completed/success", "schedule"), false);
});
T("排程 03:37 開始、05:00 前部署完：清晨部署完還不發、備援晚於可發的鐘點；今天的檔還沒進 main 就沒有今天的訊息（不會先發舊的）", () => {
  const tw2 = c => { const [m, h] = c.split(" ").map(Number); return h * 60 + m + 8 * 60; };
  const backups = FIXED_CRONS.slice(0, 2).map(([c]) => tw2(c) % 1440);
  assert.ok(DAY_POST_AT > "05:45", "清晨部署完叫的那次不發（不要五點多叫朋友）");
  const postAt = DAY_POST_AT.split(":").reduce((h, m) => +h * 60 + +m);
  assert.ok(backups.every(m => m > postAt) && backups[0] <= postAt + 10, "都在可發的鐘點之後；第一次緊接著，不要靠會漏的每 15 分鐘那條");
  const dir = require("../tmp_dir.cjs").tmpDir("ann-"); // 沒有今天的檔：週包只有 week.json
  fs.mkdirSync(path.join(dir, "2026-W47")); fs.writeFileSync(path.join(dir, "2026-W47", "week.json"), JSON.stringify({ week: "2026-W47", start: "2026-11-16" }));
  assert.strictEqual(autoEntries(dir).filter(e => e.isDay).length, 0, "d1.json 還沒進 main：沒有今日館訊可發");
  fs.writeFileSync(path.join(dir, "2026-W47", "d1.json"), "{}");
  assert.strictEqual(autoEntries(dir).filter(e => e.isDay).length, 1, "d1.json 合併進 main 之後才有");
});
T("部署完不直接發：沒發的才叫預約公告那支（同一個人發，才不會重複）", () => {
  const d = fs.readFileSync(path.join(__dirname, "..", "..", ".github", "workflows", "deploy.yml"), "utf8");
  assert.ok(!d.includes("discord_post.cjs"));
  assert.ok(d.includes("tools/content/discord/announce.cjs --any-due") && d.includes("gh workflow run discord-scheduled.yml"));
  assert.ok(/actions: write/.test(d));
});
const ymlPath = path.join(__dirname, "..", "..", ".github", "workflows", "discord-scheduled.yml");
T("改工作流程只動記號中間，來回不會變；手動按的入口還在", () => {
  const yml = fs.readFileSync(ymlPath, "utf8");
  const e = parse([one("a", "2026-11-10 12:00")]);
  const on = syncWorkflow(yml, e);
  assert.ok(on.includes("schedule:") && on.includes("workflow_dispatch:"));
  assert.strictEqual(syncWorkflow(on, e), on);
  assert.strictEqual(syncWorkflow(on, parseSchedule(JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "content", "schedule", "announce.json"), "utf8")))), yml, "拿掉之後跟現在的一樣");
});
T("工作流程跟 content/schedule/announce.json 對得上（對不上：npm run announce:sync；12-06 起只有改固定的定時才會對不上）", () => {
  const yml = fs.readFileSync(ymlPath, "utf8");
  const e = parseSchedule(JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "content", "schedule", "announce.json"), "utf8")));
  assert.strictEqual(syncWorkflow(yml, e), yml);
});
T("工作流程只有讀的權限、一次只跑一個、金鑰放 Secrets", () => {
  const y = fs.readFileSync(ymlPath, "utf8");
  assert.ok(/permissions:\n  contents: read\n  actions: read/.test(y));
  assert.ok(y.includes("DEPLOY_STATE"), "部署壞了不發今日館訊");
  assert.ok(/concurrency:/.test(y));
  assert.ok(y.includes("secrets.DISCORD_BOT_TOKEN") && !/\$\{\{\s*(github\.event\.)?inputs\./.test(y));
  assert.ok(!/(^|")\*\/\d+ \* \* \* \*/.test(y) && !/"\* \* \* \* \*"/.test(y), "預約公告每 15 分鐘看一次就好，不要每分鐘、每 5 分鐘（repo 公開才可以這樣；改回私有要改回每則排時間）");
});

// ---------- 換手（決定 0293） ----------
const H = require("../../tools/content/discord/announce.cjs");
const ev = (date, from) => H.eventEntry({ id: "x/" + date, date, from, start: ms(`${date} ${from}`), end: ms(`${date} ${from}`) + 60 * MIN });
T("換手：接手以前、交回以後歸這裡，中間永遠歸外面；今日館訊不受影響", () => {
  const h = H.handover({ [H.HANDOVER_KEY]: "2027-01-05 20:00", [H.RETURN_KEY]: "2027-01-08 12:00" }), who = at => H.ownerOf(one2("a", at), h);
  assert.deepStrictEqual(["2027-01-05 19:59", "2027-01-05 20:00", "2027-01-08 11:59", "2027-01-08 12:00"].map(who), ["github", "external", "external", "github"]);
  assert.strictEqual(H.ownerOf(ev("2027-01-05", "20:00"), h), "external", "活動看開始時間，不是可以早發的時間");
  assert.strictEqual(H.ownerOf({ atMs: ms("2027-01-06 08:30"), isDay: true }, h), "github");
  assert.strictEqual(H.ownerOf(one2("a", "2027-02-01 08:30"), H.handover({ [H.HANDOVER_KEY]: "2027-01-05 20:00" })), "external", "沒填交回");
  assert.strictEqual(H.ownerOf(one2("a", "2027-02-01 08:30"), H.handover({})), "github");
});
T("換手的兩格寫錯：抓得出來，那一格當空的", () => {
  const K = H.HANDOVER_KEY, R = H.RETURN_KEY;
  assert.strictEqual(H.handoverProblems({ [K]: "", [R]: "" }).length, 0);
  for (const bad of [{ "外部接受時間": "" }, { [K]: "明天" }, { [R]: "2027-01-08 12:00" }, { [K]: "2027-01-05 20:00", [R]: "2027-01-01 00:00" }, { [K]: "2027-01-05 20:00", [R]: "x" }]) assert.strictEqual(H.handoverProblems(bad).length, 1, JSON.stringify(bad));
  assert.deepStrictEqual(H.handover({ [R]: "2027-01-08 12:00" }), { from: null, to: null });
  assert.deepStrictEqual(H.handover({ [K]: "2027-01-05 20:00", [R]: "x" }), { from: ms("2027-01-05 20:00"), to: null });
});
T("PR 檢查：新填的要晚 24 小時以上；接手過了不能清空；沒改到的不管", () => {
  const K = H.HANDOVER_KEY, now = ms("2027-01-10 00:00"), bad = (a, b) => H.handoverChangeProblems({ [K]: a }, { [K]: b }, now).length;
  assert.strictEqual(bad("", "2027-01-09 12:00"), 1);
  assert.strictEqual(bad("", "2027-01-10 23:59"), 1, "不到 24 小時");
  assert.strictEqual(bad("", "2027-01-11 00:00"), 0);
  assert.strictEqual(bad("2027-01-05 12:00", "2027-01-05 12:00"), 0);
  assert.strictEqual(bad("2027-01-05 12:00", ""), 1, "接手過了又清空");
  assert.strictEqual(bad("2027-01-20 12:00", ""), 0, "還沒到可以反悔");
});
T("content/schedule/announce.json 的換手兩格沒寫錯", () => {
  assert.deepStrictEqual(H.handoverProblems(JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "content", "schedule", "announce.json"), "utf8"))), []);
});

(async () => {
  const log = console.log, err = console.error;
  for (const [name, fn] of tests) {
    console.log = console.error = () => {}; // 工具自己印的不要混進測試結果
    try { await fn(); pass++; } catch (e) { fail++; console.log = log; log("FAIL " + name + "\n    " + (e.stack || e.message)); }
    console.log = log; console.error = err;
  }
  console.log(`${pass} passed, ${fail} failed（預約公告）`);
  process.exit(fail ? 1 : 0);
})();
