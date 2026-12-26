// 固定的書封面上的小牌子：日期到了才有（書櫃、書桌、翻開多壹句都問同壹個函式）
const { test } = require("node:test"), assert = require("node:assert");
require("../load_shared.cjs");
const { bookMark } = require("../../shared/core/logic_base.js");
test("沒有 mark、還沒到日子都不給；到了那天就給", () => {
  const mark = { from: "2030-01-02", tag: "7", line: "一句" };
  assert.strictEqual(bookMark({}, "2030-01-02"), null);
  assert.strictEqual(bookMark({ mark }, "2030-01-01"), null);
  assert.strictEqual(bookMark({ mark }, "2030-01-02"), mark);
});
