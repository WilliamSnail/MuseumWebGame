// 打牌拿到道具的動畫（web/src/rooms/casino/holdem_show.js）：什麼時候演、什麼時候只出字。
const { test } = require("node:test"), assert = require("node:assert");
const mod = import("../../web/src/rooms/casino/holdem_show.js");
const at = o => ({ over: true, show: false, calm: 5000, left: 8, ...o });
test("攤牌、比牌、籌碼還沒演完：先等", async () => {
  const { gotNow } = await mod;
  assert.equal(gotNow(at({ show: true })), "wait"); assert.equal(gotNow(at({ calm: 300 })), "wait"); assert.equal(gotNow(at({})), "play"); assert.equal(gotNow(at({ left: null })), "play", "沒有倒數也演");
});
test("下一手開始了、快開始了：只出字，不擋下一手", async () => {
  const { gotNow } = await mod;
  assert.equal(gotNow(at({ over: false })), "text"); assert.equal(gotNow(at({ left: 2 })), "text"); assert.equal(gotNow(at({ show: true, left: 1 })), "text");
});
