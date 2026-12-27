// 做記號的那一句：伺服器沒做成（拒絕、桌子收了、桌上往下打了）不能說「做好了」
const assert = require("assert");
(async () => {
  global.location = { hash: "", search: "", hostname: "test" }; global.localStorage = { getItem: () => null, setItem() {} };
  global.matchMedia = () => ({ matches: false, addEventListener() {} });
  global.window = global; global.document = { hidden: false, addEventListener() {}, documentElement: { classList: { contains: () => false } }, body: { classList: { contains: () => false } } };
  require("../../tools/content/notice/notices_build.cjs").write();
  const { inkSetSay } = await import("../../web/src/rooms/casino/holdem_items_ui.js");
  assert.match(inkSetSay({ ok: true }), /^做好了/);
  for (const r of [null, undefined, { ok: false, reason: "沒有藥水了。" }, { ok: false, gone: true }, { gone: true }, { ok: false, stale: true }, { stale: true }, { ok: true, again: true }]) assert.equal(inkSetSay(r), "", JSON.stringify(r));
  console.log("holdem_ink_say ok");
})().catch(e => { console.error(e); process.exit(1); });
