// 書從現象長出來（tools/content/story/book_web.cjs）和流水帳讀者：node test/tools/book_web.test.cjs（npm test 也會跑）
const assert = require("assert");
const W = require("../../tools/content/story/book_web.cjs"), R = require("../../tools/content/story/read_check.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const list = [{ id: "cloth", name: "白布", kind: "物", status: "live", words: ["白布"] }, { id: "card", name: "賀年卡", kind: "物", status: "live", words: ["賀年卡"] }, { id: "gone", name: "舊的", kind: "物", status: "dropped", words: ["紙"] }];
const b = (key, at, text, line = "") => ({ key, at, text, line, title: key });
const good = { what: "敲完會停一拍，停的時候什麼都停", things: ["cloth", "card"], books: [{ title: "甲", side: "尺寸" }, { title: "乙", side: "路程" }] };
const FROM = W.PHENOMENON_FROM;

T("後一本接到更早的別串書；同一條連載、同一天的不算", () => {
  const r = W.web([b("a", "2026-W52 d1", "白布", "x"), b("b", "2026-W52 d2", "白布", "x"), b("c", "2026-W52 d3", "白布和賀年卡", "y"), b("d", "2026-W52 d3", "白布", "z")], list);
  assert.deepStrictEqual(r.books.map(x => x.links.length), [0, 0, 2, 2]);
  assert.deepStrictEqual(r.things.map(t => [t.id, t.books.length]), [["cloth", 4], ["card", 1]], "dropped 不列");
});
T("現象寫齊的過；以前的週、還沒寫劇本的不查", () => {
  assert.deepStrictEqual(W.phenomenonErrors(FROM, { phenomenon: good }, list), []);
  assert.deepStrictEqual(W.phenomenonErrors("2026-W53", {}, list), []);
  assert.deepStrictEqual(W.phenomenonErrors(FROM, undefined, list), []);
});
T("沒寫、東西不夠、沒登記、書不夠、每本講同一面都擋", () => {
  const bad = o => W.phenomenonErrors(FROM, { phenomenon: { ...good, ...o } }, list).join("\n");
  assert.ok(W.phenomenonErrors(FROM, {}, list).length);
  assert.ok(bad({ things: ["cloth", "cloth"] }).includes("至少兩樣"));
  assert.ok(bad({ things: ["cloth", "nope"] }).includes("沒有登記"));
  assert.ok(bad({ books: [good.books[0]] }).includes("至少兩本"));
  assert.ok(bad({ books: [good.books[0], { title: "丙", side: "尺寸" }] }).includes("重複"));
});
T("流水帳讀者：這週起要有，以前的五位照舊", () => {
  const s = { d1: { must: [{ where: "書", text: "牠蹲著。" }] }, round: R.MIN_ROUNDS, readers: Object.fromEntries(R.SCRIPT_READERS.map(n => [n, 8])),
    selfcheck: { 1: "現象寫在這裡", 2: "d1 小東西帶出來", 3: "d1 公佈欄＋書", 4: "d1 公文被改了", 5: "這週尺度用在睡", 6: "d1 落到你身上", 7: "d1 好笑還在" } }; // W53 起要有七題自查（read_check）
  s.readHash = R.scriptHash(s);
  assert.deepStrictEqual(R.scriptReadErrors(s, "2026-W53"), []);
  assert.ok(R.scriptReadErrors(s, R.PLAIN_FROM).join("").includes(R.PLAIN_READER));
  assert.deepStrictEqual(R.scriptReadErrors({ ...s, readers: { ...s.readers, [R.PLAIN_READER]: 8 } }, R.PLAIN_FROM), []);
  assert.ok(R.scriptReadErrors({ ...s, readers: { ...s.readers, [R.PLAIN_READER]: 5 } }, R.PLAIN_FROM).join("").includes("不到"));
});

console.log(`book_web: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
