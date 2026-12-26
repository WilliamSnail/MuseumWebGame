// 公佈欄說的要看得到（tools/content/day/board_see.cjs）：node test/tools/board_see.test.cjs（npm test 也會跑）
const assert = require("assert");
const B = require("../../tools/content/day/board_see.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const G = { BOOK_SEQUELS: [{ id: "bx", title: "舊冊子", mark: { from: "2027-01-02", line: "多壹行。" } }, { id: "by", title: "別本" }] };
const day = (board, boardSee, more = {}) => Object.assign({ board, boardSee, adds: [{ id: "cart" }], show: {}, books: [{ id: "1a" }] }, more);
const err = (d, date = "2027-01-05") => B.boardSeeErrors(date, d, null, G).join("\n");

T("一行、句號都斷句；引號裡的不斷", () => assert.strictEqual(B.sentences("車停在樓梯口。\n牌子寫「不要。不要」。燈亮了").length, 3));
T("沒寫、句數不對會擋；以前的日子不查", () => {
  assert.ok(err(day("甲。乙。", undefined)).includes("沒寫"));
  assert.ok(err(day("甲。乙。", ["add:cart"])).includes("2 句"));
  assert.strictEqual(err(day("甲。", undefined), "2026-12-25"), "");
});
T("對得到的都過", () => assert.strictEqual(err(day("車停在樓梯口。\n《舊冊子》多了壹行。\n天氣很冷。", ["add:cart", "mark:bx", "story:只是講天氣"])), ""));
T("對不到、不認得、沒寫原因會擋", () => {
  for (const v of ["add:nothing", "cellar", "book:9z", "mark:by", "story:", "哪裡"]) assert.ok(err(day("車停在樓梯口。", [v])), v);
});
T("固定的書說變了，一定要那本的 mark，日期也要到", () => {
  assert.ok(err(day("《舊冊子》的封面多了號碼。", ["story:只是講故事"])).includes("mark:bx"));
  assert.ok(err(day("《別本》少了壹頁。", ["show"])).includes("mark:by"));
  assert.ok(err(day("《舊冊子》多了壹行。", ["mark:bx"]), "2027-01-01").includes("日期"));
});
T("說東西變了，只在今天的書裡提到不算", () => {
  assert.ok(err(day("大廳的椅子少了壹張。", ["book:1a"])).includes("不算看得到"));
  assert.strictEqual(err(day("店員讀了壹本書。", ["book:1a"])), "");
});
T("12-26 那天照公佈欄找得到", () => {
  const G2 = require("../load_shared.cjs").load(), d = require("../../content/weeks/2026-W52/d6.json");
  assert.deepStrictEqual(B.boardSeeErrors(d.date, d, null, G2), []);
});
console.log(`board_see: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
