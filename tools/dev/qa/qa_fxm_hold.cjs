// QA：保證金帳戶的留倉單，人不上線也有人看（12-24）。要先開模擬器（npm run local -- --set N）。
//   npm run qa:run -- --set 5 tools/dev/qa/qa_fxm_hold.cjs
// 走：開留倉單 → 有登記 levHolds → 把登記拿掉（假裝是修好以前開的單）→ 整點的 holdRun 補登記 → 暴跌 → holdRun 自己強平（人沒回來）。
const assert = require("assert");
const NICK = "留倉" + String(Math.floor(performance.now() * 1000) % 100000);

module.exports = async q => {
  await q.users(NICK, { chips: 50000000 });
  q.clock("2026-12-07 22:00");
  await q.seed();
  const ok = (r, what) => { assert.ok(r && r.ok !== false && !r.error, what + "：" + JSON.stringify(r && (r.reason || r.error))); return r; };
  const step = async (px, n) => { for (let i = 0; i < (n || 1); i++) { q.clock(1); await q.tick(px); } };
  const uid = await q.uid(NICK), ref = q.db.doc("levHolds/" + uid), held = async () => (await ref.get()).exists;

  ok(await q.casino(NICK, { act: "fxm", op: "xfer", dir: "in", cur: "TWD", amt: 5000000 }), "轉入籌碼");
  ok(await q.casino(NICK, { act: "fxm", op: "open", id: "fx_usdtwd", side: "long", lev: 10, margin: 3000000, hold: true }), "開留倉單");
  assert.ok(await held(), "下了單就要登記");
  await step({}, 2);
  ok(await q.casino(NICK, { act: "bankHall" }), "成交");
  assert.strictEqual((await q.wallet(NICK)).fxm.pos.length, 1, "成交了");

  console.log("\n── 假裝是修好以前開的單：沒有登記");
  await q.patch(NICK, { "lev.hf": false }); await ref.delete();
  q.clock("2026-12-08 00:00"); await q.tick({});
  await q.holdRun();
  assert.ok(await held(), "整點要補登記");

  console.log("\n── 暴跌，人不上線");
  await step({ USDTWD: 28 }, 2);
  q.clock("2026-12-08 00:10"); await q.holdRun();
  const w = await q.wallet(NICK);
  assert.strictEqual(w.fxm.pos.length, 0, "沒回來也要強平");
  assert.ok(!(await held()), "沒東西要看了就拿掉登記");
  console.log("強平通知", JSON.stringify(w.fxm.notes.slice(-2)));
};
