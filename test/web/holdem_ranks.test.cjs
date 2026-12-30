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
  const { handRow, myCards, rowTags, whoText } = await mod, row = async (mode, edit) => { const c = myCards(await view(mode, edit)); return c && handRow(c); };
  assert.equal(await row("play"), 6, "三條 K"); assert.equal(await row("bb"), 8, "翻牌前：壹對 K"); assert.equal(await row("play", (v, me) => { v.board = []; me.hole = [0, 25]; }), 9, "翻牌前不是對子也算得出來");
  assert.equal(await row("folded"), null); assert.equal(await row("wait"), null); assert.equal(await row("short"), null, "這手沒有我"); assert.equal(await row("win"), null, "沒有攤牌");
  const names = v => Object.fromEntries(Object.entries(rowTags(v)).map(([k, a]) => [k, whoText(a)]));
  assert.deepEqual(names(await view("play")), { 6: "你現在" }); assert.deepEqual(names(await view("lose")), { 5: "阿福", 6: "你", 8: "名字很長的館…" }); assert.deepEqual(names(await view("over")), { 6: "你", 8: "阿福＞老K" }, "同壹種的看得出誰大");
  const { showView } = await show; assert.deepEqual(rowTags(showView(await view("over"), { from: 3, board: 3, up: true })), {}, "還在演：不先說"); assert.deepEqual(rowTags(null), {});
});
test("那壹行畫的是真的牌：從七張裡挑出來比的五張，湊成牌型的在前面", async () => {
  const { bestFive, handRow, RANK_ROWS } = await mod, { holdemScore } = await ev, { CAS_RANKS, CAS_SUITS } = await import("../../shared/casino/core.js");
  const to = t => t.split(" ").map(x => CAS_RANKS.indexOf(x.slice(0, -1)) + 13 * CAS_SUITS.indexOf(x.slice(-1))), say = c => CAS_RANKS[c % 13] + CAS_SUITS[Math.floor(c / 13)], best = t => bestFive(to(t)).map(say).join(" ");
  assert.equal(best("K♠ K♥ 7♣ K♦ 2♠ 9♥"), "K♠ K♥ K♦ 9♥ 7♣"); assert.equal(best("K♠ K♥"), "K♠ K♥"); assert.equal(best("3♠ A♥"), "A♥ 3♠");
  assert.equal(best("A♠ 9♥ 2♣ 3♦ 4♠ 5♥ K♣"), "A♠ 2♣ 3♦ 4♠ 5♥", "A 當 1"); assert.equal(best("A♠ 10♥ J♣ Q♦ K♠ 2♥ 2♣"), "10♥ J♣ Q♦ K♠ A♠");
  assert.equal(best("4♣ 4♠ Q♠ Q♥ Q♦ 9♣ 9♠"), "Q♠ Q♥ Q♦ 9♠ 9♣", "葫蘆：兩個壹對挑大的"); assert.equal(best("A♦ J♦ 8♦ 6♦ 2♦ 3♦ K♠"), "3♦ 6♦ 8♦ J♦ A♦".split(" ").reverse().join(" "), "同花：大的在前");
  let seed = 7; const rnd = n => (seed = (seed * 16807) % 2147483647) % n; // 亂抽五百副：挑出來的五張跟伺服器算的壹樣大，前面幾張就是那種牌
  for (let i = 0; i < 500; i++) { const deck = [...Array(52).keys()], seven = Array.from({ length: 7 }, () => deck.splice(rnd(deck.length), 1)[0]), five = bestFive(seven), row = handRow(seven); assert.equal(five.length, 5); assert.equal(holdemScore(five), holdemScore(seven)); if (RANK_ROWS[row].key >= 2 && RANK_ROWS[row].key < 5) assert.equal(handRow(five.slice(0, RANK_ROWS[row].key)), row); }
});
test("整個牌型都在桌上：寫「桌上就有」，不寫「你現在」", async () => {
  const { onBoard, rowTags, whoText } = await mod, { CAS_RANKS, CAS_SUITS } = await import("../../shared/casino/core.js"), to = t => t.split(" ").map(x => CAS_RANKS.indexOf(x.slice(0, -1)) + 13 * CAS_SUITS.indexOf(x.slice(-1)));
  const on = (hole, board) => onBoard(to(hole).concat(to(board)), to(board));
  assert.equal(on("7♠ 2♥", "K♠ K♥ 9♦"), true, "壹對 K 在桌上"); assert.equal(on("7♠ 7♥", "K♠ K♥ 9♦"), false, "兩對：有自己的"); assert.equal(on("K♦ 2♥", "K♠ K♥ 9♦"), false, "三條");
  assert.equal(on("2♠ 3♥", "5♠ 6♥ 7♦ 8♣ 9♠"), true, "桌上的順子"); assert.equal(on("10♠ 3♥", "5♠ 6♥ 7♦ 8♣ 9♠"), false, "自己的順子比較大");
  assert.equal(on("K♦ 3♥", "A♦ J♦ 8♦ 6♦ 2♦"), false, "同樣是 A 高的同花，自己多壹張 K"); assert.equal(on("A♠ 3♥", "K♠ 9♥ 7♦"), false, "高牌不算");
  const v = await view("play", (x, me) => { me.hole = to("7♠ 2♥"); x.board = to("K♠ K♥ 9♦"); }); assert.deepEqual(Object.values(rowTags(v)).map(whoText), ["桌上就有"]);
});
