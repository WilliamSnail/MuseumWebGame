// 德州的牌型表（web/src/rooms/casino/holdem_ranks.js）：例子真的是那種牌、壹行比壹行小、標的是我現在的牌。
const { test } = require("node:test"), assert = require("node:assert");
const mod = import("../../web/src/rooms/casino/holdem_ranks.js"), ev = import("../../shared/casino/holdem_eval.js"), mock = import("../../web/src/core/mock/holdem_mock.js"), show = import("../../web/src/rooms/casino/holdem_show.js");
const view = async (mode, edit) => { const v = (await mock).holdemAnswer(mode, { act: "tick" }, "me").view; if (edit) edit(v, v.seats.find(s => s.me)); return v; };

test("十行：每壹行的例子真的是那種牌，從大到小", async () => {
  const { RANK_ROWS, handRow, rowName } = await mod, { HOLDEM_HAND_NAMES, holdemName, holdemScore } = await ev;
  assert.deepEqual(RANK_ROWS.map((r, i) => handRow(r.cards)), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(RANK_ROWS.map((r, i) => rowName(i)), ["皇家同花順", ...HOLDEM_HAND_NAMES.slice().reverse()]);
  RANK_ROWS.forEach((r, i) => { assert.equal(new Set(r.cards).size, 5, rowName(i) + "：五張不重複"); assert.ok(r.cards.every(c => c >= 0 && c < 52)); if (i) assert.equal(holdemName(holdemScore(r.cards)), rowName(i)); if (i) assert.ok(holdemScore(RANK_ROWS[i - 1].cards) > holdemScore(r.cards), rowName(i) + " 要比上壹行小"); });
});
test("例子的重點那幾張，自己就是那種牌（其他的只是湊滿五張）", async () => {
  const { RANK_ROWS, handRow } = await mod; RANK_ROWS.forEach((r, i) => { if (r.key >= 2 && r.key < 5) assert.equal(handRow(r.cards.slice(0, r.key)), i); });
});
test("標出我現在的牌：打牌時、只有兩張底牌、結算；蓋牌和攤牌演到壹半不標", async () => {
  const { handRow, myCards, rowTags } = await mod, row = async (mode, edit) => { const c = myCards(await view(mode, edit)); return c && handRow(c); };
  assert.equal(await row("play"), 6, "三條 K"); assert.equal(await row("bb"), 8, "翻牌前：壹對 K"); assert.equal(await row("play", (v, me) => { v.board = []; me.hole = [0, 25]; }), 9, "翻牌前不是對子也算得出來");
  assert.equal(await row("folded"), null); assert.equal(await row("wait"), null); assert.equal(await row("short"), null, "這手沒有我"); assert.equal(await row("win"), null, "沒有攤牌");
  assert.deepEqual(rowTags(await view("play")), { 6: ["你現在"] }); assert.deepEqual(rowTags(await view("lose")), { 5: ["阿福"], 6: ["你"], 8: ["名字很長的館…"] });
  const { showView } = await show; assert.deepEqual(rowTags(showView(await view("over"), { from: 3, board: 3, up: true })), {}, "還在演：不先說"); assert.deepEqual(rowTags(null), {});
});
