// QA：跟單部分贖回的模擬器情境（帶單基金規劃 4.2、決定 0178）。要先開模擬器（npm run local -- --set N）。
//   npm run qa:run -- --set 6 tools/dev/qa/qa_copy_redeem.cjs
// 時間用假時鐘挪到週一美股盤中（台北 23:00），哪一天跑都一樣；資料會停在假日期，看畫面前先 --restart。
// 走：帶單者買兩支美股 → 兩個人跟（1 倍、3 倍）→ 贖回一部分 → 休市時贖回、取消、再贖回、開盤 → 剩太少改全部停止。最後帳要是 0。
const assert = require("assert");
const LEAD = "贖回帶單", ONE = "贖回跟甲", MULT = "贖回跟乙";
const US = "greeneye", US2 = "redclaw";

module.exports = async q => {
  await q.users([LEAD, ONE, MULT].join(","), { chips: 100000000 });
  q.clock("2026-12-07 23:00");
  await q.seed();
  await q.market();
  const ok = (r, what) => { assert.ok(r && r.ok !== false && !r.error, what + "：" + JSON.stringify(r && (r.reason || r.error))); return r; };
  // 排程跑幾次，中間推匯率分鐘（美股換匯要下一個價才成交）
  const settle = async n => { for (let i = 0; i < (n || 3); i++) { q.clock(1); await q.tick(); await q.copyRun(true); } };
  const follow = async nick => (await q.copy(nick, { op: "list" })).copy.follows[0] || null;
  const chips = async nick => (await q.wallet(nick)).chips;
  const brief = f => (f ? `值 ${f.net} 現金 ${f.chips} 水位 ${f.hwm} 投入 ${f.put} 付過抽成 ${f.paid} 最多贖回 ${f.redeemMax} 贖回中 ${JSON.stringify(f.rd)}` : "（沒有跟單帳戶）");

  ok(await q.copy(LEAD, { op: "leadPut", amt: 20000000 }), "撥進");
  ok(await q.copy(LEAD, { op: "leadSet", on: true }), "打開");
  ok(await q.copy(LEAD, { op: "trade", act2: "buyAmt", id: US2, amt: 10000000 }), "帶單買美股二");
  ok(await q.copy(LEAD, { op: "trade", act2: "buyAmt", id: US, amt: 6000000 }), "帶單買美股");
  await settle();
  const L = await q.uid(LEAD), list = ok(await q.copy(ONE, { op: "list" }), "列表").leads.find(x => x.uid === L);
  assert.ok(list && list.since && list.nav.length >= 1, "列表要有開始日和淨值線 " + JSON.stringify(list && { since: list.since, nav: list.nav }));
  console.log("淨值線", list.since, JSON.stringify(list.nav));
  ok(await q.copy(ONE, { op: "follow", uid: L, amt: 10000000, stop: 0 }), "跟單");
  ok(await q.copy(MULT, { op: "follow", uid: L, amt: 10000000, stop: 0, k: 3 }), "3 倍跟單");
  await settle(4);
  await q.book(true);

  console.log("\n── 帶單的股票漲兩成，各贖回四百萬");
  await q.market({ [US]: 1.2, [US2]: 1.2 });
  await settle();
  for (const nick of [ONE, MULT]) {
    const a = await follow(nick), c = await chips(nick), l = await chips(LEAD);
    console.log(nick, "贖回前", brief(a));
    ok(await q.copy(nick, { op: "redeem", uid: L, amt: 4000000 }), "贖回");
    assert.ok(!(await q.copy(nick, { op: "add", uid: L, amt: 100000 })).ok, "贖回中不能加錢");
    await settle(4);
    const b = await follow(nick), got = (await chips(nick)) - c, fee = (await chips(LEAD)) - l;
    console.log(nick, "贖回後", brief(b), `拿到 ${got}、帶單者收到 ${fee}`);
    assert.ok(b && !b.rd && got > 3600000 && got + fee <= 4000000, "付錢");
    assert.ok(fee > 0, "賺的時候要抽成");
  }

  console.log("\n── 休市時贖回、取消、再贖回，開盤後付");
  await q.market({ [US]: 1.2, [US2]: 1.2 }, { closed: true });
  const c0 = await chips(ONE);
  ok(await q.copy(ONE, { op: "redeem", uid: L, amt: 3000000 }), "休市贖回");
  await settle(2);
  let f = await follow(ONE); console.log(ONE, brief(f));
  assert.ok(f.rd && f.rd.left.length && (await chips(ONE)) === c0, "休市要等");
  ok(await q.copy(ONE, { op: "redeemCancel", uid: L }), "取消");
  assert.ok(!(await follow(ONE)).rd);
  ok(await q.copy(ONE, { op: "redeem", uid: L, amt: 3000000 }), "再贖回");
  await q.market({ [US]: 1.2, [US2]: 1.2 });
  await settle(4);
  f = await follow(ONE); console.log(ONE, brief(f), `拿到 ${(await chips(ONE)) - c0}`);
  assert.ok(f && !f.rd && (await chips(ONE)) - c0 > 2700000, "開盤後付");

  console.log("\n── 超過市值擋下；剩太少改全部停止");
  f = await follow(ONE);
  assert.ok(!(await q.copy(ONE, { op: "redeem", uid: L, amt: f.net * 2 })).ok, "超過市值");
  ok(await q.copy(ONE, { op: "redeem", uid: L, amt: f.net - 5000 }), "剩太少");
  await settle(5);
  assert.strictEqual(await follow(ONE), null, "全部停止後帳戶要拿掉");
  await q.book();
  console.log("跟單部分贖回情境：過");
};
