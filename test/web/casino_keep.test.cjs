// 賭場重畫時留著沒變的那幾塊（web/src/rooms/casino/casino_keep.js）
const { test } = require("node:test"), assert = require("node:assert");
// 夠用的假元素：壹排按鈕
const bar = (names, off = false) => { const kids = names.map(t => ({ t, disabled: off })); return { outerHTML: names.join() + (off ? "關" : ""), matches: () => false, querySelectorAll: () => kids, kids }; };
const load = () => import("../../web/src/rooms/casino/casino_keep.js");
test("沒變的留著舊的，變了才換", async () => {
  const { keep } = await load(), a = keep(null, bar(["牌桌", "餐車"]), 1);
  assert.strictEqual(keep(a, bar(["牌桌", "餐車"]), 1), a);
  assert.notStrictEqual(keep(a, bar(["牌桌", "我的"]), 1), a); assert.notStrictEqual(keep(a, bar(["牌桌", "餐車"]), 2), a);
});
test("別的程式把留著的按鈕關掉了：重畫時要開回來（開完大禮包，頁籤按不動，12-23）", async () => {
  const { keep } = await load(), a = keep(null, bar(["牌桌", "餐車"]), 1);
  a.kids.forEach(b => { b.disabled = true; });
  assert.strictEqual(keep(a, bar(["牌桌", "餐車"]), 1), a, "還是同壹個，不會閃"); assert.deepStrictEqual(a.kids.map(b => b.disabled), [false, false]);
});
