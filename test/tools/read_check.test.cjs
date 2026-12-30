// 新禁書和看懂的檢查擋得住壞的（tools/content/story/read_check.cjs）：node test/tools/read_check.test.cjs（npm test 也會跑）
const assert = require("assert"), fs = require("fs"), path = require("path");
const R = require("../../tools/content/story/read_check.cjs");
let pass = 0, fail = 0;
function T(name, fn) { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL " + name + "\n    " + e.message); } }

const book = (o = {}) => ({ id: "bookX", title: "測試書", need: "from:2027-01-01", lines: ["我走進去。", "佩佩蹲在櫃台前。", "牠把[[帽子|hat]]推過來。", "我沒有拿。"], ...o });
const other = n => ({ ...book(), id: "book" + n, title: "別本" + n });
const und = (id, o = {}) => ({ id, text: "帽子不是給你的。", see: "帽子推過來", ...o });
const reads = (b, u, score = 8) => ({ [b.id]: { hash: R.hashOf(b, u.text), round: 3, readers: Object.fromEntries(R.READERS.map(n => [n, score])) } });
const run = (b, u, r) => R.checkBooks({ books: [b, other(1)], understand: [u, und("book1", { text: "牠先到了。" })], reads: { ...(r === undefined ? reads(b, u) : r), ...reads(other(1), und("book1", { text: "牠先到了。" })) } }).join("\n");
const has = (out, word) => assert.ok(out.includes(word), `應該擋下（${word}），結果：${out || "沒擋"}`);

T("寫齊的過", () => assert.strictEqual(run(book(), und("bookX")), ""));
T("名單裡的舊續集不查；新書不照日期解鎖也要查", () => {
  assert.deepStrictEqual(R.checkBooks({ books: [book({ id: "book1b", need: "idleOrigin", lines: ["一行。"] })], understand: [], reads: {} }), []);
  has(R.checkBooks({ books: [book({ need: "idleOrigin" })], understand: [], reads: {} }).join("\n"), "看懂");
});
T("缺佩佩、缺可以點的字、太短都擋", () => {
  has(run(book({ lines: ["我填表。", "表有三格。", "第一格用抄的。", "[[格|hat]]子。"] }), und("bookX")), "沒有佩佩");
  has(run(book({ lines: ["我走進去。", "佩佩蹲著。", "帽子推過來。", "我沒有拿。"] }), und("bookX")), "沒有可以點的字");
  has(run(book({ lines: ["我看到佩佩的[[帽子|hat]]推過來。"] }), und("bookX")), "至少四行");
});
T("看懂放數字、沒寫出處、出處書裡沒有都擋", () => {
  has(run(book(), und("bookX", { text: "第 3,413 格是你的。" })), "不放數字");
  has(run(book(), und("bookX", { see: undefined })), "see");
  has(run(book(), und("bookX", { see: "書裡沒有的話" })), "see");
});
T("沒試讀、改過沒重讀、分數不夠都擋", () => {
  const b = book(), u = und("bookX");
  has(run(b, u, {}), "沒有試讀紀錄");
  has(run(b, und("bookX", { text: "改過的看懂。" }), reads(b, u)), "改過了");
  has(run(b, u, reads(b, u, 6)), "衝擊不夠");
  has(run(b, u, { bookX: { ...reads(b, u).bookX, round: 2 } }), "滿 3 輪");
});
T("翊文、Yuga 自己改的字認可過就不用重讀；別人、認可後又改都不算", () => {
  const b = book(), u = und("bookX", { text: "人改過的看懂。" }), ok = by => ({ bookX: { hash: R.hashOf(b, u.text), approved: by } });
  assert.strictEqual(run(b, u, ok("Yuga")), "");
  has(run(b, u, ok("Claude")), "五位");
  has(run(b, und("bookX", { text: "又改了一次。" }), ok("Yuga")), "改過了");
  const s = { d1: { must: [{ where: "書", text: "牠蹲著。" }] } };
  assert.deepStrictEqual(R.scriptReadErrors({ ...s, approved: "翊文", readHash: R.scriptHash(s) }), []);
  assert.ok(R.scriptReadErrors({ ...s, approved: "翊文", readHash: "x" }).length);
});
T("W53 起劇本要寫克蘇魯範本七題自查，看天的題要寫哪天", () => {
  const s = { d1: { must: [{ where: "書", text: "牠蹲著。" }] } }, ok = { ...s, approved: "翊文", readHash: R.scriptHash(s) };
  assert.deepStrictEqual(R.scriptReadErrors(ok, "2026-W52"), []);
  assert.ok(R.scriptReadErrors(ok, "2027-W01").some(e => e.includes("selfcheck") && e.includes("1、2、3、4、5、6、7")));
  const sc = { 1: "現象：紀錄比館早", 2: "d2 紙越翻越厚", 3: "d2 公佈欄＋房間", 4: "d2 簽名欄畫帽子", 5: "這週尺度用在睡", 6: "d7 明天那格是你的字", 7: "d3 運動服大兩號" };
  assert.deepStrictEqual(R.scriptReadErrors({ ...ok, selfcheck: sc }, "2027-W01"), []);
  const noDay = R.scriptReadErrors({ ...ok, selfcheck: { ...sc, 3: "公佈欄和房間都有" } }, "2027-W01");
  assert.ok(noDay.some(e => e.includes("第 3 題是看天的")));
  assert.ok(R.scriptReadErrors({ selfcheck: sc }, "2027-W01").some(e => e.includes("readers")));
  assert.ok(R.selfcheckErrors(ok, R.TEMPLATE_FROM).length); // 白名單清空了：W53 起沒寫就擋
  assert.ok(R.selfcheckErrors({ ...ok, selfcheck: { 1: "只寫了一題的答案" } }, R.TEMPLATE_FROM).length); // 寫了就照查
});
T("「不是A，是B」超過一半就擋", () => {
  const u = und("bookX", { text: "帽子不是給你的。是給下一位的。" }), v = und("book1", { text: "門不是關著。是還沒開。" });
  has(R.checkBooks({ books: [book(), other(1)], understand: [u, v], reads: { ...reads(book(), u), ...reads(other(1), v) } }).join("\n"), "最多一半");
});
T("每週的讀懂：W52 起要有那天以前看得到的出處", () => {
  const files = (see, text = "抱枕是墊在牠膝蓋下面。") => ({ "2026-W52/d6.json": { board: "每壹攤都在賣抱枕。" }, "2026-W52/d7.json": { understand: [{ id: "u-x", text, see }] } });
  assert.deepStrictEqual(R.checkWeeks(files("都在賣抱枕")), []);
  has(R.checkWeeks(files("沒有這句話")).join("\n"), "see");
  has(R.checkWeeks(files("都在賣抱枕", "少了 2 個。")).join("\n"), "數字");
  assert.deepStrictEqual(R.checkWeeks({ "2026-W51/d7.json": { understand: [{ id: "u-old", text: "舊的。" }] } }), [], "以前的週不查");
  const room = { "2026-W52/d6.json": { adds: [{ text: "每壹攤都在賣抱枕。" }] }, "2026-W52/d7.json": { understand: [{ id: "u-x", text: "抱枕是墊的。", see: "都在賣抱枕" }] } };
  has(R.checkWeeks(room).join("\n"), "只在房間");
  assert.deepStrictEqual(R.checkWeeks({ ...room, "2026-W52/d7.json": { board: "攤子都在賣抱枕。", understand: room["2026-W52/d7.json"].understand } }), [], "公佈欄也帶就過");
});
T("劇本的讀懂：出處要在之前的必寫句裡", () => {
  const led = see => ({ extend: { weeks: { "2026-W52": { script: { d6: { must: [{ where: "公佈欄", text: "每壹攤都在賣抱枕。" }] }, d7: { must: [{ where: "讀懂", text: "抱枕是墊的。", see }, { where: "讀懂", text: "(你放輕腳步)" }] } } } } } });
  assert.deepStrictEqual(R.checkScript(led("都在賣抱枕")), []);
  has(R.checkScript(led(undefined)).join("\n"), "see");
  const roomLed = { extend: { weeks: { "2027-W01": { script: { d6: { must: [{ where: "房間", text: "每壹攤都在賣抱枕。" }] }, d7: { must: [{ where: "讀懂", text: "抱枕是墊的。", see: "都在賣抱枕" }] } } } } } };
  has(R.checkScript(roomLed).join("\n"), "只在房間");
});
T("可以點的動作清單跟畫面一致", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "..", "web", "src", "rooms", "ui_rooms_main.js"), "utf8");
  const block = src.slice(src.indexOf("Object.assign(BOOK_ACTIONS, {"));
  const names = [...block.slice(0, block.indexOf("\n});")).matchAll(/^  ([a-z]+):/gm)].map(m => m[1]);
  assert.deepStrictEqual(names, R.ACTIONS);
});
T("AI 的終端機不能替翊文、Yuga 記認可（12-11 審查第 4 條）", () => {
  const { aiShell, approve } = require("../../tools/content/story/read_check.cjs");
  assert.ok(aiShell({ CLAUDECODE: "1" }) && aiShell({ CLAUDE_CODE_SESSION_ID: "x" }) && !aiShell({}));
  assert.throws(() => approve("x.json", "翊文", { CLAUDECODE: "1" }), /自己的終端機/);
});
T("出題本時先說別的檢查過了沒（12-25）：只列試讀以外沒過的", () => {
  const { formatReport } = require("../../tools/content/day/day_check.cjs");
  const row = (name, errors) => ({ name, ok: !errors.length, warnings: ["提醒"], errors, note: "" });
  const read = row("禁書、看懂、劇本的試讀和出處（read_check）", ["還沒讀"]), same = row("同一句話一週不超過三天（repeat_check）", ["同一句重複太多天"]);
  assert.deepStrictEqual(R.otherFails(formatReport([read, same])), ["同一句話一週不超過三天（repeat_check）：同一句重複太多天"]);
  assert.deepStrictEqual(R.otherFails(formatReport([read])), []);
  assert.deepStrictEqual(R.otherFails(formatReport([row("甲", [])])), []);
});
T("每天上線前試讀（12-18）：W52 起每天三位分數、不到 7 分擋、讀完改字要重讀、當天上架的書算進去", () => {
  const W = "2026-W52", mon = w => w === W ? "2026-12-21" : "2026-12-14";
  const rows = [{ week: W, day: 3, where: "公佈欄", text: "第三天。", live: true }, { week: W, day: 0, where: "禁書", text: "書。", on: "2026-12-23" }, { week: W, day: 0, where: "禁書", text: "別天的書。", on: "2026-12-24" }];
  const today = R.dayRowsOf(rows, W, 3, "2026-12-23");
  assert.deepStrictEqual(today.map(r => r.text), ["第三天。", "書。"]);
  const ok = { [W + "/d3"]: { hash: R.dayHash(today), readers: { 冷讀書: 8, 一般玩家: 8, 漏看玩家: 7, 流水帳讀者: 9 }, unknown: 1, odd: 4 } };
  const run = (reads, rs = rows) => R.dayReadErrors({ rows: rs, reads, monday: mon }).join("\n");
  has(run({}), "--day 2026-W52/d3");
  assert.strictEqual(run(ok), "");
  has(run({ [W + "/d3"]: { ...ok[W + "/d3"], readers: { ...ok[W + "/d3"].readers, 流水帳讀者: 6 } } }), "流水帳讀者不到 7 分");
  has(run({ [W + "/d3"]: { ...ok[W + "/d3"], readers: { 一般玩家: 8 } } }), "缺分數");
  has(run(ok, rows.map(r => r.day === 3 ? { ...r, text: "改過了。" } : r)), "改過");
  assert.strictEqual(run({}, rows.map(r => ({ ...r, week: "2026-W51" }))), "", "12-19 以前不查");
});
T("冷讀（12-19）：12-20 起四位讀者、記不懂和怪事、超過就擋；12-19 照舊三位", () => {
  const { DAY_V2, DAY_READERS_V2, DAY_UNKNOWN_MAX, DAY_ODD_MAX, DAY_BRIEF, dayBriefText, dayReadersFor } = R;
  const W = "2026-W52", mon = w => w === W ? "2026-12-21" : "2026-12-14";
  const rows = [{ week: W, day: 1, where: "書", text: "書。", live: true }];
  const h = R.dayHash(R.dayRowsOf(rows, W, 1, "2026-12-21"));
  const all10 = Object.fromEntries(DAY_READERS_V2.map(n => [n, 8]));
  const run = r => R.dayReadErrors({ rows, reads: { [W + "/d1"]: { hash: h, ...r } }, monday: mon }).join("\n");
  assert.strictEqual(run({ readers: all10, unknown: DAY_UNKNOWN_MAX, odd: DAY_ODD_MAX }), "");
  has(run({ readers: { 一般玩家: 8, 漏看玩家: 8, 流水帳讀者: 8 }, unknown: 0, odd: 0 }), "缺分數：冷讀書");
  has(run({ readers: all10 }), "不懂=原句、原句 怪事=N");
  has(run({ readers: all10, unknown: 4, unknownWords: ["帽架", "牆後數數", "〈牠〉", "那道弧"], odd: 0 }), "帽架、牆後數數");
  has(run({ readers: all10, unknown: DAY_UNKNOWN_MAX + 1, odd: 0 }), "看不懂的名字");
  has(run({ readers: all10, unknown: 0, odd: DAY_ODD_MAX + 1 }), "怪事");
  assert.deepStrictEqual(dayReadersFor("2026-12-19"), R.DAY_READERS, "12-19 照舊");
  // 遊戲本身的字不算不懂（12-19 試讀）：表上的字、拼起來的、後面接骰子的
  ["理智檢定（0/1D3）", "擲理智", "B1 銀行", "便利商店店員", "館友", "0/1D3"].forEach(w => assert.ok(R.gameWord(w), w));
  ["帽架", "〈長高壹點的那壹隻〉", "文化部", "銀行那面牆", ""].forEach(w => assert.ok(!R.gameWord(w), w));
  // 保底（12-20）：改到第 8 輪，每位 ≥5、不懂和怪事各多 2 以內就放行；不到第 8 輪照舊擋
  const { DAY_FLOOR_ROUND, DAY_FLOOR, DAY_FLOOR_SLACK } = R;
  const five = { ...all10, 冷讀書: DAY_FLOOR };
  has(run({ readers: five, unknown: 0, odd: 0, round: DAY_FLOOR_ROUND - 1 }), "輪=N");
  assert.strictEqual(run({ readers: five, unknown: DAY_UNKNOWN_MAX + DAY_FLOOR_SLACK, odd: DAY_ODD_MAX + DAY_FLOOR_SLACK, round: DAY_FLOOR_ROUND }), "", "第 8 輪 5 分放行");
  has(run({ readers: { ...all10, 冷讀書: DAY_FLOOR - 1 }, unknown: 0, odd: 0, round: DAY_FLOOR_ROUND + 3 }), "不到 5 分");
  has(run({ readers: five, unknown: DAY_UNKNOWN_MAX + DAY_FLOOR_SLACK + 1, odd: 0, round: DAY_FLOOR_ROUND }), "看不懂的名字");
  assert.ok(DAY_V2 === "2026-12-20" && DAY_READERS_V2.every(n => DAY_BRIEF[n]) && dayBriefText(DAY_READERS_V2).includes("記不住") && dayBriefText(DAY_READERS_V2).includes("不懂：N 個"));
});
{
  const { pepeErrors, pepeDays, PEPE_FROM } = require("../../tools/content/story/read_check.cjs");
  const monday = w => (w === "2026-W52" ? PEPE_FROM : "2026-12-14");
  const days = (week, list) => list.map((p, i) => ({ week, day: i + 1, where: "公佈欄", text: p ? "壹隻戴毛帽的佩佩" : "燈自己熄了", live: true }));
  const ok = [
    !pepeErrors({ rows: days("2026-W52", [0, 0, 0, 0, 0, 0, 0]), monday }).length,
    pepeErrors({ rows: days("2026-W52", [1, 0]).concat({ week: "2026-W52", day: 2, where: "書", text: "克蘇魯在睡", live: true }), monday }).some(x => x.includes("不寫本人")),
    !pepeErrors({ rows: days("2026-W51", [1]).concat({ week: "2026-W51", day: 1, where: "書", text: "克蘇魯", live: true }), monday }).length,
    pepeDays(days("2026-W52", [1, 0, 1, 1]), monday, "2026-W52", 3) === 2,
  ];
  if (ok.every(Boolean)) pass++; else { fail++; console.log("✗ 佩佩克蘇魯：整週沒佩佩不擋、克蘇魯本人的名字擋、題本數天數：", ok); }
}
{
  const { READER_BRIEF, briefText, SCRIPT_READERS, DAY_READERS, PLAIN_READER } = require("../../tools/content/story/read_check.cjs");
  const all = [...SCRIPT_READERS, ...DAY_READERS, PLAIN_READER];
  const txt = briefText(SCRIPT_READERS);
  const ok = all.every(n => READER_BRIEF[n]) && txt.includes("6 分以下") && txt.includes("不評「該不該有」") && txt.includes("佩佩克蘇魯") && txt.includes("克蘇魯範本") && fs.existsSync(path.join(__dirname, "../../docs/規劃/劇情/克蘇魯範本.md")) && SCRIPT_READERS.every(n => txt.includes("- " + n + "："));
  if (ok) pass++; else { fail++; console.log("✗ 讀者說明：每位讀者都有、共同規矩寫進去"); }
}
{
  const W = "2027-W01", mon = () => "2027-01-04";
  const rows = [{ week: W, day: 1, live: true, where: "公佈欄", text: "照常。" }];
  const run = r => R.dayReadErrors({ rows, reads: { [W + "/d1"]: r }, monday: mon }).join("\n");
  const h = R.dayHash(rows);
  if (run({ hash: h, unread: "沒有子代理" }) === "" && run({ hash: "x", unread: "沒有子代理" }).includes("改過了")) pass++;
  else { fail++; console.log("✗ 讀者派不出來那天：記了原因就能上線，改過字要重記"); }
}
console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
