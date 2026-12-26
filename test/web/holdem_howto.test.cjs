// 德州右欄的「怎麼玩」（web/src/rooms/casino/holdem_howto.js）：例子真的是葫蘆、數字跟著 NUM、舊的說明壹條都沒少。
const { test } = require("node:test"), assert = require("node:assert");
const mod = import("../../web/src/rooms/casino/holdem_howto.js"), ev = import("../../shared/casino/holdem_eval.js"), cfg = import("../../shared/core/config.js");

test("畫的例子真的是葫蘆：七張裡挑出來的五張", async () => {
  const { EXAMPLE } = await mod, { holdemScore, holdemDescribe } = await ev, used = EXAMPLE.mine.concat(EXAMPLE.board.filter((c, i) => !EXAMPLE.unused.includes(i)));
  assert.equal(used.length, 5); assert.equal(holdemScore(used), holdemScore(EXAMPLE.mine.concat(EXAMPLE.board)), "淡的兩張沒用到"); assert.match(holdemDescribe(used), /葫蘆/);
});
test("想知道更多的六條：數字讀 NUM，規則的重點都在", async () => {
  const { moreRows } = await mod, { NUM } = await cfg, C = NUM.casino.holdem, was = C.rakePct;
  C.rakePct = 7; const all = moreRows().map(r => r.join("：")).join("\n"); C.rakePct = was;
  assert.equal(moreRows().length, 6); assert.match(all, /抽 7%/);
  for (const w of [/大盲/, /小盲/, /A 2 3 4 5 也算順子/, /花色不分大小/, /湊滿五張/, /平分底池/, /邊池/, /進莊家/, /淨輸最多/, /先蓋著/, /回錢包/]) assert.match(all, w);
});
