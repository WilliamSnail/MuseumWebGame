// 口袋收音機放完了沒（web/src/rooms/casino/holdem_tune.js 的 radioLeft）：畫面每次重畫拿到的是新物件，剩多少要照伺服器那份算（12-27：放完鈕不會自己亮回來）
const assert = require("assert");
(async () => {
  global.location = { hash: "", search: "", hostname: "test" }; global.localStorage = { getItem: () => null, setItem() {} };
  global.matchMedia = () => ({ matches: false, addEventListener() {} });
  global.window = global; global.document = { hidden: false, addEventListener() {}, documentElement: { classList: { contains: () => false } }, body: { classList: { contains: () => false } } };
  require("../../tools/content/notice/notices_build.cjs").write();
  const { radioLeft } = await import("../../web/src/rooms/casino/holdem_tune.js");
  let t = 1000; const real = performance.now; performance.now = () => t;
  const server = { now: 50000, radio: { tune: "d", until: 58000, why: "等這首放完。" } }, draw = () => Object.assign({}, server); // 跟 ui_casino_holdem.js 的 seen() 壹樣：外層是新的
  assert.equal(radioLeft(draw()), 8000);
  t += 3000; assert.equal(radioLeft(draw()), 5000, "重畫不能從頭算");
  t += 6000; assert.equal(radioLeft(draw()), 0, "時間過了要是 0");
  assert.equal(radioLeft({ now: 0, radio: { until: 0 } }), 0); assert.equal(radioLeft({ now: 0 }), 0);
  performance.now = real;
  console.log("holdem_radio ok");
})().catch(e => { console.error(e); process.exit(1); });
