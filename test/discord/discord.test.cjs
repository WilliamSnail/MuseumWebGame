// tools/content/discord/discord_post.cjs：訊息的樣子、不會 @ 人、沒放金鑰就跳過（不會真的連 Discord）。什麼時候發看 test/discord/announce.test.cjs
const assert = require("assert");
const { dayMessage, eventPost, sayMessage, shared, send, MAX } = require("../../tools/content/discord/discord_post.cjs");

let pass = 0, fail = 0;
const tests = [];
const T = (name, fn) => tests.push([name, fn]);

const w = { title: "換季的失物招領", summary: ["立冬剛過。", "多了壹個招領箱。"] };

T("活動開跑的訊息：名字、時間、加成、入館連結（只有壹個）；不寫「現在開始了」（可能早幾分鐘發）", () => {
  const ev = shared().cleanEvents([{ id: "x", kind: "coopBoost", date: "2026-11-11", from: "20:00", to: "22:00", title: "加班夜", words: "招領箱前排起壹串人。" }], "2026-11-09", "2026-W46")[0];
  const m = eventPost(ev);
  for (const s of ["限時活動開跑", "〈加班夜〉", "今晚 20:00～22:00", "招領箱前排起壹串人。", shared().coopBoostText(), "錯過了也不會少什麼"]) assert.ok(m.includes(s), s);
  assert.strictEqual(m.split("pepe-museum.web.app").length, 2);
  assert.ok(!m.includes("現在開始"));
});
T("週一：標題、不劇透的大綱、今天那一行、網址", () => {
  const m = dayMessage(w, { board: "書架多了 2 本書。" }, 1, null);
  assert.ok(m.includes("本週特展公告")); assert.ok(m.includes("〈換季的失物招領〉")); assert.ok(m.includes("立冬剛過。")); assert.ok(m.includes("【今日館訊】書架多了 2 本書。")); assert.ok(m.includes("館長室 敬啟")); assert.ok(m.includes("pepe-museum.web.app"));
});
T("其他天：不重貼大綱", () => {
  const m = dayMessage(w, { board: "招領箱裡多了壹頂帽子。" }, 3, null);
  assert.ok(m.includes("今日館訊")); assert.ok(m.includes("第 3 日")); assert.ok(m.includes("招領箱裡多了壹頂帽子。")); assert.ok(!m.includes("立冬剛過。"));
  assert.ok(m.endsWith("入館：https://pepe-museum.web.app"), "每天最後面都有連結");
});
T("備用週真的內容：大綱有進訊息（欄位名字跟週包一樣）", () => {
  const fs = require("fs"), path = require("path");
  const dir = path.join(__dirname, "..", "..", "content", "weeks", "備用", "常青1");
  const rw = JSON.parse(fs.readFileSync(path.join(dir, "week.json"), "utf8")), rd = JSON.parse(fs.readFileSync(path.join(dir, "d1.json"), "utf8"));
  const m = dayMessage(rw, rd, 1, null);
  assert.ok(rw.summary.length >= 2); rw.summary.forEach(l => assert.ok(m.includes(l), l)); assert.ok(m.includes(rd.board));
});
T("節日那天加節日的話", () => {
  const m = dayMessage(w, { board: "x" }, 2, { name: "中秋節", words: "大家排隊看月亮。" });
  assert.ok(m.includes("【本日節慶】中秋節。大家排隊看月亮。"));
});
const wev = Object.assign({ week: "2026-W46", start: "2026-11-09" }, w, { events: [
  { id: "double11", kind: "coopBoost", date: "2026-11-11", from: "20:00", to: "22:00", title: "雙 11 的招領箱加班夜", words: "邀館友壹起下去翻箱底。" },
  { id: "winter", kind: "trialBoost", date: "2026-11-14", from: "20:00", to: "22:00", title: "冬衣試煉夜", words: "壹個人、壹起都行。" },
  { id: "bad", kind: "nope", date: "2026-11-14", from: "20:00", to: "22:00", title: "壞的", words: "x" }] });
T("限時活動：週一的公告列出這週的活動（壞的不列）", () => {
  const m = dayMessage(wev, { board: "書架多了 2 本書。" }, 1, null);
  assert.ok(m.includes("【本週限時活動】"));
  assert.ok(m.includes("・11/11（三）20:00～22:00　雙 11 的招領箱加班夜：") && m.includes("籌碼 30 萬"));
  assert.ok(m.includes("・11/14（六）20:00～22:00　冬衣試煉夜：") && m.includes("技能成長 ×1.5"));
  assert.ok(!m.includes("壞的"));
  assert.ok(!m.includes("【今晚限時活動】"), "週一不是活動當天");
});
T("限時活動：活動當天的今日館訊多一段【今晚限時活動】；別天沒有", () => {
  const m = dayMessage(wev, { board: "招領箱裡多了壹頂帽子。" }, 3, null);
  assert.ok(m.includes("【今晚限時活動】20:00～22:00　雙 11 的招領箱加班夜"));
  assert.ok(m.includes("邀館友壹起下去翻箱底。") && m.includes("錯過了也不會少什麼"));
  assert.ok(!m.includes("冬衣試煉夜"));
  assert.ok(dayMessage(wev, { board: "x" }, 6, null).includes("【今晚限時活動】20:00～22:00　冬衣試煉夜"));
  assert.ok(!dayMessage(wev, { board: "x" }, 2, null).includes("限時活動"));
  assert.ok(!dayMessage(wev, { board: "x" }, 3, null).includes("【本週限時活動】"), "週三不重列整週");
});
T("限時活動：下午的活動寫「今天」；沒有 events 的舊週公告照舊", () => {
  const m = dayMessage(Object.assign({}, wev, { events: [{ id: "pm", kind: "trialBoost", date: "2026-11-14", from: "14:00", to: "16:00", title: "午後場", words: "壹起。" }] }), { board: "x" }, 6, null);
  assert.ok(m.includes("【今天限時活動】14:00～16:00　午後場"));
  assert.ok(!dayMessage(w, { board: "x" }, 1, null).includes("限時活動"));
  assert.ok(!dayMessage(Object.assign({}, wev, { events: undefined }), { board: "x" }, 3, null).includes("限時活動"));
});
T("限時活動：真的 W46 的內容公告出來有兩場", () => {
  const fs = require("fs"), path = require("path");
  const dir = path.join(__dirname, "..", "..", "content", "weeks", "2026-W46");
  const rw = JSON.parse(fs.readFileSync(path.join(dir, "week.json"), "utf8")), rd = JSON.parse(fs.readFileSync(path.join(dir, "d1.json"), "utf8"));
  const m = dayMessage(rw, rd, 1, null);
  assert.ok(m.includes("11/11（三）20:00～22:00") && m.includes("11/14（六）20:00～22:00"), m);
  assert.ok(m.length <= MAX);
});
// 賭場的每週收藏（決定 0042）
const cw = Object.assign({ week: "2026-W46", start: "2026-11-09" }, w, { casino: { title: "賭場的招領櫃檯", intro: "前言。", items: [
  { id: "a", name: "圍巾", desc: "壹條圍巾。", when: { type: "wins", n: 3 } }, { id: "b", name: "茶杯", desc: "壹只茶杯。", when: { type: "packs", n: 2 } }, { id: "c", name: "椅子", desc: "壹張椅子。", when: { type: "hands", n: 8 } }],
  reward: { title: "常客", souvenir: { name: "紀念品", desc: "說明。" }, story: { title: "故事", pages: ["壹頁。"] } } } });
T("賭場收藏：週一的公告提壹句這週的收藏（標題、幾件、沒有花錢的地方）；別天不重提", () => {
  const m = dayMessage(cw, { board: "x" }, 1, null);
  assert.ok(m.includes("【本週賭場收藏】賭場的招領櫃檯：3 件"), m);
  assert.ok(m.includes("什麼都不用花"));
  assert.ok(!dayMessage(cw, { board: "x" }, 3, null).includes("本週賭場收藏"));
  assert.ok(m.length <= MAX && m.endsWith("入館：https://pepe-museum.web.app"));
});
T("賭場收藏：那天 dN.json 加碼的收藏品或話才提；沒有就不提", () => {
  const m = dayMessage(cw, { board: "x", casino: { note: "招領櫃檯今天多了壹句話。", item: { id: "x", name: "手套", desc: "壹隻手套。", when: { type: "hands", n: 4 } } } }, 3, null);
  assert.ok(m.includes("【賭場加碼】多了壹件「手套」"), m);
  assert.ok(m.includes("招領櫃檯今天多了壹句話。"));
  assert.ok(!dayMessage(cw, { board: "x" }, 3, null).includes("賭場加碼"));
});
T("賭場收藏：舊的週（沒有 casino）和壞的 casino 公告照舊、不丟錯", () => {
  const plain = dayMessage(wev, { board: "x" }, 1, null);
  assert.ok(!plain.includes("賭場"));
  [5, "x", [], { items: "x" }, { title: "a", items: [] }].forEach(c => assert.ok(!dayMessage(Object.assign({}, cw, { casino: c }), { board: "x", casino: 5 }, 1, null).includes("賭場")));
  assert.ok(!dayMessage(w, { board: "x", casino: { note: "沒有週的設定" } }, 3, null).includes("賭場"), "沒有 week/start 的內容不提");
});
T("賭場收藏：真的 W46 的內容週一公告提到賭場的招領櫃檯", () => {
  const fs = require("fs"), path = require("path");
  const dir = path.join(__dirname, "..", "..", "content", "weeks", "2026-W46");
  const rw = JSON.parse(fs.readFileSync(path.join(dir, "week.json"), "utf8")), rd = JSON.parse(fs.readFileSync(path.join(dir, "d1.json"), "utf8"));
  const m = dayMessage(rw, rd, 1, null);
  assert.ok(m.includes("【本週賭場收藏】") && m.includes(rw.casino.title), m);
  assert.ok(m.includes(rd.casino.note), "d1 的那句話");
  assert.ok(m.length <= MAX);
});
T("超過 Discord 的上限會截短", () => {
  const m = dayMessage({ title: "長", summary: ["字".repeat(5000)] }, { board: "x" }, 1, null);
  assert.ok(m.length <= MAX);
  assert.ok(m.endsWith("入館：https://pepe-museum.web.app"), "截短了連結還在最後面");
});
T("沒放金鑰：跳過，不連線", async () => {
  let called = false;
  const ok = await send("x", {}, async () => { called = true; return { ok: true }; });
  assert.strictEqual(ok, false); assert.strictEqual(called, false);
});
T("發的時候不會 @ 人、用 bot 的金鑰、發到對的頻道", async () => {
  let got = null;
  const ok = await send("@everyone 你好", { DISCORD_BOT_TOKEN: "t", DISCORD_CHANNEL_ID: "123" }, async (url, opt) => { got = { url, opt }; return { ok: true }; });
  assert.strictEqual(ok, true);
  assert.ok(got.url.endsWith("/channels/123/messages"));
  assert.strictEqual(got.opt.headers.Authorization, "Bot t");
  assert.deepStrictEqual(JSON.parse(got.opt.body).allowed_mentions, { parse: [] });
});
T("Discord 回錯誤：丟出錯誤，訊息裡沒有金鑰", async () => {
  await assert.rejects(send("x", { DISCORD_BOT_TOKEN: "祕密", DISCORD_CHANNEL_ID: "1" }, async () => ({ ok: false, status: 403, text: async () => "Missing Access" })), e => e.message.includes("403") && !e.message.includes("祕密"));
});

T("手動公告：文字裡已經有入館連結，最後面只留壹個", () => {
  const m = sayMessage("標題\n\n內容\n\n🎟 入館：https://pepe-museum.web.app");
  assert.strictEqual(m.split("入館：").length - 1, 1, "入館只出現壹次");
  assert.ok(m.endsWith("入館：https://pepe-museum.web.app") && m.startsWith("標題\n\n內容\n\n"));
  const n = sayMessage("只有內容");
  assert.ok(n.endsWith("入館：https://pepe-museum.web.app") && n.split("入館：").length === 2, "沒有連結就加上");
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); pass++; } catch (e) { fail++; console.log("FAIL " + name + "\n    " + e.message); }
  }
  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
