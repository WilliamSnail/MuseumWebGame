// QA：外匯保證金帳戶的模擬器情境（決定 0179）。要先開模擬器（npm run local -- --set N）。
//   npm run qa:run -- --set 6 tools/dev/qa/qa_fxm.cjs
// 時間用假時鐘挪到週一台北 23:00（匯率開盤中）。走：轉入籌碼 → 換美元 → 開倉 → 下一分鐘成交 → 看畫面資料 → 平倉 → 暴跌強平 → 轉出。
// 每步看有沒有 INTERNAL 錯誤（直接寫進文件的東西不能有陣列套陣列），最後帳要是 0。
const assert = require("assert");
const NICK = "保證金" + String(Math.floor(performance.now() * 1000) % 100000); // 每次換人，不會接到上一次留在模擬器的存檔

module.exports = async q => {
  await q.users(NICK, { chips: 50000000 });
  q.clock("2026-12-07 23:00");
  await q.seed();
  const ok = (r, what) => { assert.ok(r && r.ok !== false && !r.error, what + "：" + JSON.stringify(r && (r.reason || r.error))); return r; };
  const fxm = async () => ok(await q.casino(NICK, { act: "bankHall" }), "銀行大廳").bankHall.fxm;
  const step = async (px, n) => { for (let i = 0; i < (n || 1); i++) { q.clock(1); await q.tick(px); } };

  ok(await q.casino(NICK, { act: "fxm", op: "xfer", dir: "in", cur: "TWD", amt: 5000000 }), "轉入籌碼");
  ok(await q.casino(NICK, { act: "fxm", op: "swap", from: "TWD", to: "USD", amt: 1000000 }), "換美元");
  await step({}, 2);
  let v = await fxm();
  console.log("換匯後", JSON.stringify({ on: v.on, bal: v.bal, equity: v.equity, positions: v.positions.length, swaps: v.swaps.length }));
  assert.ok(v.bal.USD > 0 && v.bal.TWD > 0, "換到美元");

  const r = ok(await q.casino(NICK, { act: "fxm", op: "open", id: "fx_usdtwd", side: "long", lev: 20, margin: 1000000, stopPct: 3 }), "開倉");
  await step({}, 2);
  v = await fxm();
  console.log("開倉後", JSON.stringify({ pos: v.positions.map(p => ({ no: p.no, id: p.id, im: p.im })), reserved: v.reserved, equity: v.equity, free: v.free }));
  assert.strictEqual(v.positions.length, 1, "成交了");

  await step({ USDTWD: 32.8 });
  v = await fxm();
  console.log("漲一點", v.positions[0] && JSON.stringify(v.positions[0]), "權益", v.equity);
  ok(await q.casino(NICK, { act: "fxm", op: "order", id: "fx_eurusd", side: "short", lev: 10, margin: 500000, px: 12000, days: 1 }), "掛限價單");
  v = await fxm();
  ok(await q.casino(NICK, { act: "fxm", op: "close", no: v.positions[0].no }), "平倉");
  await step({ USDTWD: 32.8 }, 2);
  v = await fxm();
  assert.strictEqual(v.positions.length, 0, "平倉了");
  console.log("平倉後", JSON.stringify({ bal: v.bal, notes: v.notes }));

  console.log("\n── 暴跌強平");
  if (v.orders[0]) ok(await q.casino(NICK, { act: "fxm", op: "cancel", no: v.orders[0].no }), "取消掛單");
  ok(await q.casino(NICK, { act: "fxm", op: "open", id: "fx_usdtwd", side: "long", lev: 20, margin: 2000000 }), "再開倉");
  await step({ USDTWD: 32.8 }, 2);
  await step({ USDTWD: 28 }, 2);
  v = await fxm();
  console.log("暴跌後", JSON.stringify({ pos: v.positions.length, bal: v.bal, notes: v.notes }));
  assert.strictEqual(v.positions.length, 0, "強平了");

  await q.casino(NICK, { act: "fxm", op: "xfer", dir: "out", cur: "TWD", amt: "max" }); // 全賠光了，轉出會說金額看不懂
  await q.casino(NICK, { act: "fxm", op: "xfer", dir: "out", cur: "USD", amt: "max" }); // 全賠光了，轉出會說金額看不懂
  await q.book();
};
