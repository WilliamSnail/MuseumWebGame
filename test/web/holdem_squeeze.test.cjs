// 德州自己的底牌先蓋著（web/src/rooms/casino/holdem_squeeze.js）：不會害人來不及看，沒翻以前畫面不能先寫牌型。
const { test } = require("node:test"), assert = require("node:assert");
const mod = import("../../web/src/rooms/casino/holdem_squeeze.js"), ranks = import("../../web/src/rooms/casino/holdem_ranks.js");
const view = (o = {}, me = {}) => Object.assign({ ed: "god", pid: "p", hand: 5, phase: "play", street: 0, board: [], toAct: "b", seats: [Object.assign({ uid: "a", me: true, st: "in", hole: [12, 25] }, me), { uid: "b", st: "in", hole: [-1, -1] }] }, o);
test("新的一手才蓋：重新整理、換桌、中途進來、沒參加這手都不蓋", async () => {
  const { startsDown } = await mod, was = view({ hand: 4 });
  assert.equal(startsDown(was, view()), true); assert.equal(startsDown(null, view()), false); assert.equal(startsDown(view({ hand: 4, pid: "q" }), view()), false); assert.equal(startsDown(view(), view()), false);
  assert.equal(startsDown(view({ hand: 4, ed: "" }), view({ ed: "" })), false, "傳統版不蓋");
  assert.equal(startsDown(was, view({ street: 1, board: [1, 2, 3] })), false); assert.equal(startsDown(was, view({}, { st: "idle", hole: [] })), false); assert.equal(startsDown(was, view({ phase: "over" })), false);
});
test("輪到我只剩 5 秒、翻了公共牌、蓋牌、打完、換一手：自己翻開", async () => {
  const { stillDown, RUSH } = await mod;
  assert.equal(stillDown(5, view({ toAct: "a" }), RUSH + 1), true); assert.equal(stillDown(5, view({ toAct: "a" }), RUSH), false); assert.equal(stillDown(5, view(), 1), true, "別人的倒數不算");
  assert.equal(stillDown(5, view({ street: 1 }), 20), false); assert.equal(stillDown(5, view({}, { st: "fold" }), 20), false); assert.equal(stillDown(5, view({ phase: "over" }), 20), false); assert.equal(stillDown(4, view(), 20), false);
  assert.equal(stillDown(5, view({}, { st: "allin" }), 20), true, "全下了還可以慢慢看");
});
test("蓋著的時候，畫面拿不到是什麼牌：牌型表的「你現在」不會先寫", async () => {
  const { hideMine } = await mod, { myCards } = await ranks, v = view();
  assert.deepEqual(hideMine({ down: 5 }, v).seats[0].hole, [-1, -1]); assert.deepEqual(hideMine({ down: 5, sq: {} }, v).seats[0].hole, [], "放大的時候，桌上那兩張不畫"); assert.equal(myCards(hideMine({ down: 5 }, v)), null); assert.ok(myCards(hideMine({ down: null }, v)));
  assert.deepEqual(v.seats[0].hole, [12, 25], "伺服器給的那份不能被改到"); assert.equal(hideMine({ down: 4 }, v), v); assert.equal(hideMine({}, null), null);
});
