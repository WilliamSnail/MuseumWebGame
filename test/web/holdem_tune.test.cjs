// 德州放音樂（web/src/rooms/casino/holdem_tune.js）：真的走壹次「別人放音樂」「有人坐下」的畫面更新，不能丟錯（12-27：sndLoad 沒回傳，兩邊畫面都 TypeError）
const assert = require("assert");
(async () => {
  global.location = { hash: "", search: "", hostname: "test" }; global.localStorage = { getItem: () => null, setItem() {} };
  global.matchMedia = () => ({ matches: false, addEventListener() {} });
  global.window = global; global.document = { hidden: false, addEventListener() {}, documentElement: { classList: { contains: () => false } }, body: { classList: { contains: () => false } } };
  const { sndLoad } = await import("../../web/src/core/ui_dom.js"), { FX } = await import("../../web/src/fx/fx.js");
  const { tuneRadio, tuneArrive } = await import("../../web/src/rooms/casino/holdem_tune.js");
  const seat = (uid, me, tune) => ({ uid, me, tune }), view = (pub, seats) => ({ pid: "p", hand: 1, seats, hi: { pub }, radio: { tune: "b" } });
  const a = view([], [seat("u1", true, "b")]), b = view([{ k: "radio", uid: "u2", tune: "d" }], [seat("u1", true, "b"), seat("u2", false, "d")]);
  const played = [], run = async () => { tuneRadio(a, b); tuneArrive(a, b, false); await new Promise(r => setTimeout(r, 5)); };

  assert.ok(sndLoad([]) instanceof Promise && sndLoad(["x"]) instanceof Promise, "沒有聲音系統、清單是空的也回 Promise");
  await run(); // 沒有聲音系統
  FX.sound.file = id => played.push(id); FX.sound.load = () => Promise.resolve(true);
  await run(); assert.ok(played.length >= 2, "放他按的那首、新坐下的人的出場曲");
  FX.sound.load = () => Promise.reject(new Error("抓不到")); await run(); // 抓檔失敗不能丟錯
  console.log("holdem_tune ok");
})().catch(e => { console.error(e); process.exit(1); });
