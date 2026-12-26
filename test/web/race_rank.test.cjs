// 佩佩賽跑的名次欄要讀跑道現在的位置（12-26：畫面上最後壹名，名次欄卻寫第 2）。
const { test } = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const mod = import("../../web/src/rooms/casino/race_rank.js");
test("名次照跑道給的位置排，同格的照跑道順序", async () => {
  const { rankOf, trackAt } = await mod;
  assert.deepEqual(rankOf([2, 9, 5, 9, 1]), [1, 3, 2, 0, 4]);
  assert.deepEqual(trackAt({ at: () => [1, 2, 3, 4, 5], peek: () => ({ at: [0, 0, 0, 0, 0] }) }), [1, 2, 3, 4, 5]);
  assert.deepEqual(trackAt({ peek: () => ({ at: [5, 4, 3, 2, 1] }) }), [5, 4, 3, 2, 1]);
  assert.equal(trackAt({}), null); assert.equal(trackAt(null), null);
});
test("畫面的名次欄用跑道的位置", () => {
  const src = fs.readFileSync(path.join(__dirname, "../../web/src/rooms/casino/ui_casino_race.js"), "utf8");
  assert.match(src, /function updateRank[\s\S]{0,200}rankOf\(trackAt\(st\.track\)/);
});
