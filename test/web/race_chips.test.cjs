// 賽馬：別人先結算時，自己的籌碼照 raceView/u 那份更新；跑道演完前不能動
const { test } = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
test("結算那步、跑道演完、自己那份結算過才動籌碼", async () => {
  const { paidChips } = await import("../../web/src/rooms/casino/race_chips.js");
  const view = { race: 7, step: "pay" }, mine = { race: 7, net: 24000, chips: 9984000 };
  assert.strictEqual(paidChips(mine, view, 2000, 1000), 9984000);
  assert.strictEqual(paidChips({ ...mine, net: -1000 }, view, 2000, 1000), 9984000);
  assert.strictEqual(paidChips(mine, view, 500, 1000), null, "跑道還沒演完");
  assert.strictEqual(paidChips(mine, { race: 7, step: "run" }, 2000, 0), null, "自己那份先到、畫面還在跑");
  assert.strictEqual(paidChips({ ...mine, race: 6 }, view, 2000, 0), null, "上一場的舊資料");
  assert.strictEqual(paidChips({ ...mine, net: null }, view, 2000, 0), null, "沒押或還沒結算");
  assert.strictEqual(paidChips({ race: 7, net: 1 }, view, 2000, 0), null, "沒帶籌碼");
  assert.strictEqual(paidChips(null, view, 2000, 0), null);
  assert.match(fs.readFileSync(path.join(__dirname, "../../web/src/rooms/casino/ui_casino_race.js"), "utf8"), /paidChips\(st\.mine, st\.view, nowMs\(\), trackDone\(st\.view\)\)/);
});
test("押：先記下鈕的位置，再重畫，籌碼才飛得出去", () => {
  const src = fs.readFileSync(path.join(__dirname, "../../web/src/rooms/casino/ui_casino_race.js"), "utf8");
  assert.match(src, /onClick: e => \(why \? note\(why, "bad"\) : go\(e\)\)/, "bigBtn 要把點擊傳給 go，不然不知道是哪顆鈕");
  const put = src.slice(src.indexOf("function placeBet("), src.indexOf("dropChip(at"));
  assert.ok(put.includes("getBoundingClientRect()") && put.indexOf("getBoundingClientRect()") < put.indexOf("draw()"), "draw() 會換掉鈕，位置要在前面記");
});
