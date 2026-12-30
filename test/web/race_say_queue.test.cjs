// 旅客的話到那一拍才冒（決定 0265）
const { test } = require("node:test"), assert = require("node:assert");
test("還沒到的留著、到了才說、過去太久的不補、null 馬上說", async () => {
  const { nextSay } = await import("../../web/src/rooms/casino/race_say_queue.js");
  const run = { start: 100000, beatMs: 850 }, q = [{ n: 1, at: 2 }, { n: 2, at: 10 }, { n: 3, at: null }];
  assert.strictEqual(nextSay(q, run, 100000).n, 3);
  assert.strictEqual(nextSay(q, run, 100000), null);
  assert.strictEqual(nextSay(q, run, 101700).n, 1);
  assert.strictEqual(nextSay(q, null, 999999), null); // 還沒有跑法：留著
  assert.strictEqual(nextSay(q, run, 130000), null); // 太舊：丟掉
  assert.strictEqual(q.length, 0);
});
test("看馬的話平均散開講；同一個人切成兩顆的照原本間隔", async () => {
  const { sayWait } = await import("../../web/src/rooms/casino/race_say_queue.js");
  const q = [{ uid: "b" }, { uid: "c" }, { uid: "d" }, { uid: "e" }];
  assert.strictEqual(sayWait(q, "a", 29000, 3000), 6000);
  assert.strictEqual(sayWait(q.slice(3), "a", 29000, 3000), 7000);
  assert.strictEqual(sayWait(q, "a", 6000, 3000), 3000);
  assert.strictEqual(sayWait(q, "b", 29000, 3000), 3000);
  assert.strictEqual(sayWait([], "a", 29000, 3000), 3000);
});
