// 德州賭神版的道具演出（web/src/rooms/casino/holdem_item_fx.js）：該演的才演，顯影還沒演完不能先看到牌。
const { test } = require("node:test"), assert = require("node:assert");
const mod = import("../../web/src/rooms/casino/holdem_item_fx.js");
const view = (hi, o) => Object.assign({ pid: "p", hand: 3, seats: [], hi }, o), ring = { k: "ring", uid: "b" }, choco = { k: "choco", uid: "a" };
test("只演新的：剛坐下、換一手、一樣的樣子再來一次都不演", async () => {
  const { itemNews } = await mod;
  assert.deepEqual(itemNews(view({ pub: [ring] }), view({ pub: [ring, choco] })), { fresh: [choco], seen: null, rest: false });
  assert.equal(itemNews(null, view({ pub: [ring] })), null, "剛坐下、重新整理"); assert.equal(itemNews(view({ pub: [] }, { hand: 2 }), view({ pub: [ring] })), null, "換一手"); assert.equal(itemNews(view({ pub: [ring] }), view({ pub: [ring] })), null);
  assert.equal(itemNews(view(null), view(null)), null, "傳統版沒有道具");
});
test("自己戴眼鏡、後悔眼鏡：第一次看到才演", async () => {
  const { itemNews } = await mod, seen = { kind: "west", to: "b", cards: [1, 2] };
  assert.deepEqual(itemNews(view({ pub: [] }), view({ pub: [], seen })), { fresh: [], seen, rest: false }); assert.equal(itemNews(view({ pub: [], seen }), view({ pub: [], seen })), null);
  assert.equal(itemNews(view({ pub: [] }), view({ pub: [], rest: [5] })).rest, true); assert.equal(itemNews(view({ pub: [], rest: [5] }), view({ pub: [], rest: [5] })), null);
});
test("別人用了隱形眼鏡：畫面上什麼都不演", async () => {
  const { itemNews } = await mod;
  assert.equal(itemNews(view({ pub: [], west: false }), view({ pub: [], west: false })), null); assert.equal(itemNews(view({ pub: [], west: false }), view({ pub: [], west: true })), null, "打完才公布的那句也不演動作");
});
test("顯影演完以前先不翻牌；換一手就不藏", async () => {
  const { hideSeen } = await mod, v = view({ pub: [], seen: { kind: "us", to: "b", idx: 0, card: 7 } });
  assert.equal(hideSeen({ fxHide: 3 }, v).hi.seen, null); assert.equal(v.hi.seen.card, 7, "伺服器給的那份不能被改到"); assert.equal(hideSeen({ fxHide: 2 }, v), v); assert.equal(hideSeen({}, v), v); assert.equal(hideSeen({}, null), null);
});
