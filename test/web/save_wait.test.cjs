// 按了以後先存檔，最多等幾秒（web/src/core/save_wait.js，12-25）：卡住不能壹直等；沒存好不能當成存好了
const { test } = require("node:test"), assert = require("node:assert");
const mod = import("../../web/src/core/save_wait.js");
const later = (ms, v, bad) => new Promise((ok, no) => setTimeout(() => (bad ? no(v) : ok(v)), ms));

test("存好了是 true；沒有要送的（flush 什麼都不回）也是 true", async () => {
  const { waitSave } = await mod;
  assert.equal(await waitSave(() => later(5, { conflict: false, rev: 3 })), true);
  assert.equal(await waitSave(() => Promise.resolve()), true);
});
test("壹直沒回來：時間到就回 false，不會卡住", async () => {
  const { waitSave } = await mod, t = Date.now();
  assert.equal(await waitSave(() => new Promise(() => {}), undefined, 60), false);
  assert.ok(Date.now() - t < 1500, "要在時限左右就回來");
});
test("別的分頁先存了、送不出去、上壹次還欠著：都不算存好", async () => {
  const { waitSave } = await mod;
  assert.equal(await waitSave(() => Promise.resolve({ conflict: true, rev: 9 })), false, "別的分頁先存了");
  assert.equal(await waitSave(() => later(5, new Error("斷線"), true)), false, "送不出去");
  assert.equal(await waitSave(() => { throw new Error("壞了"); }), false, "flush 自己就丟錯");
  assert.equal(await waitSave(() => Promise.resolve({ stale: true })), false, "過期的份");
  assert.equal(await waitSave(() => Promise.resolve(), () => true), false, "這次沒有新的要送，但是上壹次沒送成");
});
test("needSaved：沒存好就丟出請他再按的那句，存好了不說話", async () => {
  const { SAVE_LATE, needSaved } = await mod;
  await needSaved({ saved: async () => true });
  await assert.rejects(needSaved({ saved: async () => false }), e => e.message === SAVE_LATE && /還沒存好/.test(e.message));
});

// 伺服器會讀、會改存檔的這幾個地方，叫伺服器以前一定先 needSaved
test("招領歸還、兌換、稱號、掛收藏、領週章、餐車：叫伺服器以前先存檔", () => {
  const src = f => require("node:fs").readFileSync(require("node:path").join(__dirname, "..", "..", "web", "src", f), "utf8");
  const casino = src("rooms/casino/ui_casino.js"), need = /const NEEDS_SAVE = \[([^\]]*)\]/.exec(casino)[1];
  for (const a of ["exchange", "title", "hang", "wkclaim", "buy"]) assert.ok(need.includes(`"${a}"`), a);
  assert.match(casino, /await needSaved\(NET\);[^\n]*\n\s*r = await call\(name, data\)/);
  assert.match(src("rooms/casino/ui_casino_week.js"), /await needSaved\(NET\);[^\n]*\n\s*const r = await NET\.call\("casino", \{ act: "wkclaim"/);
  assert.match(src("panels/ui_lost.js"), /await needSaved\(NET\);[^\n]*\n\s*const r = await NET\.call\("lostReturn"/);
});
