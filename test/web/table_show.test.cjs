// 21 點旅客壹下壹下動作的畫面樣子（web/src/rooms/casino/table_show.js）：node test/web/table_show.test.cjs（npm test 也會跑）
const assert = require("assert"), path = require("path"), { pathToFileURL } = require("url");
(async () => {
  const { bjThinkPending, bjThinkView } = await import(pathToFileURL(path.join(__dirname, "../../web/src/rooms/casino/table_show.js")).href);
  const v = { phase: "result", deadline: 9, turn: null, npcK: 2, slow: [{ k: 1, uid: "n", n: 2, total: 11, think: 900 }, { k: 2, uid: "n", n: 3, total: 18, think: 900 }],
    dealer: { cards: [7, 8, 9], total: 24, up: 9 }, seats: [{ uid: "me", cards: [1, 2], st: "stand", out: { kind: "win" } }, { uid: "n", cards: [3, 4, 5], total: 18, st: "stand", out: { kind: "lose" } }] };
  assert.strictEqual(bjThinkPending(v, 0).length, 2);
  const x = bjThinkView(v, 0);
  assert.deepStrictEqual([x.phase, x.turn, x.deadline, x.dealer.cards, x.seats[1].cards, x.seats[1].total, x.seats[1].st, x.seats[0].out, x.seats[1].out], ["play", "n", null, [-1, 8], [3, 4], 11, "play", null, null]);
  assert.deepStrictEqual(bjThinkView(v, 1).seats[1].cards, [3, 4, 5]);
  assert.strictEqual(bjThinkView(v, 2), v); assert.strictEqual(v.seats[0].out.kind, "win", "伺服器給的那份不能被改到");
  console.log("table_show.test：都過");
})().catch(e => { console.log("FAIL", e.stack.split("\n").slice(0, 6).join("\n")); process.exitCode = 1; });
