// 抱枕花色是別人存檔來的字串：認得的才畫（決定 0265）
const { test } = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const { PEPE_PARTS, PILLOW_PARTS } = require("../../shared/core/config.js");
test("真的花色認得；亂寫的、塞標籤的拿掉 key", async () => {
  const { pillowKeyKnown, safeThings } = await import("../../web/src/rooms/casino/race_key.js");
  const plain = PILLOW_PARTS.map(p => p.options[0].name).join("|"), print = plain + "|p:" + PEPE_PARTS.map(p => p.options[0].name).join("|");
  assert.ok(pillowKeyKnown(plain), plain); assert.ok(pillowKeyKnown(print), print);
  for (const bad of ["cloud", "<img src=x onerror=1>", plain + "|p:<b>", plain + "|x:1"]) assert.ok(!pillowKeyKnown(bad), bad);
  assert.deepStrictEqual(safeThings([{ p: 0, key: "<i>" }, { p: 1, key: plain }]).map(t => t.key), [undefined, plain]);
  assert.match(fs.readFileSync(path.join(__dirname, "../../web/src/rooms/casino/ui_casino_race.js"), "utf8"), /things: safeThings\(/);
});
