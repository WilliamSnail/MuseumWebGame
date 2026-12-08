// QA：併帳基金的模擬器情境（決定 0182）。要先開模擬器（npm run local -- --set N）。
//   npm run qa:run -- --set 5 tools/dev/qa/qa_fund.cjs
// 走：帶單者買美股 → 甲沒勾選申購被擋、勾了成交 → 休市時申購排著、取消退錢、再申購、開盤成交 → 贖回 → 乙是舊跟單帳戶，整點搬進基金。每一步帳要對得上。
// 時間用假時鐘挪到週一美股盤中（台北 23:00）；資料會停在假日期，重跑用新名字（名字尾巴加時間）。
const assert = require("assert");
const path = require("path");
const { pathToFileURL } = require("url");
const US = "greeneye", US2 = "redclaw";

module.exports = async q => {
  const tag = String(Math.floor(performance.now())).slice(-4), LEAD = "基金帶" + tag, A = "基金甲" + tag, B = "基金乙" + tag;
  await q.users([LEAD, A, B].join(","), { chips: 100000000 });
  q.clock("2026-12-07 23:00");
  await q.seed();
  await q.market();
  const ok = (r, what) => { assert.ok(r && r.ok !== false && !r.error, what + "：" + JSON.stringify(r && (r.reason || r.error))); return r; };
  const settle = async n => { for (let i = 0; i < (n || 3); i++) { q.clock(1); await q.tick(); await q.copyRun(true); } };
  const hold = async nick => ((await q.copy(nick, { op: "list" })).copy.holds || [])[0] || null;
  const chips = async nick => (await q.wallet(nick)).chips;
  const cfgUrl = pathToFileURL(path.join(__dirname, "..", "..", "..", "functions", "shared", "core", "config.js")).href;

  ok(await q.copy(LEAD, { op: "leadPut", amt: 20000000 }), "撥進");
  ok(await q.copy(LEAD, { op: "leadSet", on: true }), "打開");
  ok(await q.copy(LEAD, { op: "trade", act2: "buyAmt", id: US2, amt: 10000000 }), "帶單買美股二");
  ok(await q.copy(LEAD, { op: "trade", act2: "buyAmt", id: US, amt: 6000000 }), "帶單買美股");
  await settle();
  const L = await q.uid(LEAD);
  const list = ok(await q.copy(A, { op: "list" }), "列表").leads.find(x => x.uid === L);
  assert.ok(list && list.name && list.name.includes(LEAD) && list.short && list.risk === "RR4", "清單要有基金名、短名、風險等級 " + JSON.stringify(list && { name: list.name, short: list.short, risk: list.risk }));
  console.log("基金名", list.name, "／", list.short, "／", list.risk, "／淨值", list.nav);

  console.log("\n── 第一次申購要勾選");
  assert.ok(!(await q.copy(A, { op: "sub", uid: L, amt: 10000000 })).ok, "沒勾選要擋");
  const c0 = await chips(A);
  ok(await q.copy(A, { op: "sub", uid: L, amt: 10000000, ack: true }), "申購");
  let h = await hold(A);
  console.log("甲持有", JSON.stringify(h));
  assert.ok(h && h.units > 0 && !h.pend.length, "開盤中申購要馬上成交");
  assert.ok((await chips(A)) === c0 - 10000000, "申購的錢扣掉");
  await q.book(true);

  console.log("\n── 休市時申購排著、取消退錢、再申購");
  await q.market({}, { closed: true });
  ok(await q.copy(A, { op: "sub", uid: L, amt: 2000000 }), "休市申購");
  h = await hold(A);
  assert.ok(h.pend.length === 1 && h.pend[0].wait.length > 0, "休市要排著等開盤 " + JSON.stringify(h.pend));
  await q.book();
  ok(await q.copy(A, { op: "cancel", uid: L, no: h.pend[0].no }), "取消");
  assert.ok(!(await hold(A)).pend.length, "取消後沒有單");
  ok(await q.copy(A, { op: "sub", uid: L, amt: 2000000 }), "再申購");
  await q.market({});
  await settle(3);
  h = await hold(A);
  assert.ok(h && !h.pend.length, "開盤後排的單要成交 " + JSON.stringify(h));
  await q.book();

  console.log("\n── 贖回");
  const c1 = await chips(A);
  ok(await q.copy(A, { op: "red", uid: L, amt: 3000000 }), "贖回");
  await settle(3);
  h = await hold(A);
  console.log("贖回後", JSON.stringify(h), "拿到", (await chips(A)) - c1);
  assert.ok((await chips(A)) - c1 > 2500000, "贖回要付錢");
  await q.book();

  console.log("\n── 舊跟單帳戶整點搬進基金");
  const cfg = await import(cfgUrl);
  cfg.NUM.casino.copy.fund.migrate = false;
  const snap = (await q.db.doc(`copyLeads/${L}`).get()).data(), wB = await q.wallet(B);
  ok(q.G.casCopyFollow(wB, L, snap, { amt: 8000000, stop: 0, k: 1 }, q.G.taipeiDay(Date.now())), "舊跟單");
  await q.patch(B, { cp: wB.cp, chips: wB.chips });
  await q.db.doc(`copyLinks/${await q.uid(B)}`).set({ nick: B, leads: { [L]: "" }, at: Date.now() });
  await settle(4);
  assert.ok(((await q.copy(B, { op: "list" })).copy.follows || []).some(f => f.uid === L && !f.fund), "搬家關掉時乙還是舊跟單帳戶");
  await q.book();
  cfg.NUM.casino.copy.fund.migrate = true;
  await settle(2);
  const r = await q.copy(B, { op: "list" });
  console.log("乙搬家後", JSON.stringify(r.copy.holds), JSON.stringify(r.copy.follows.map(f => [f.uid === L, f.fund])));
  assert.ok(r.copy.holds.length === 1 && r.copy.holds[0].units > 0 && r.copy.follows.every(f => f.fund), "乙要變成基金持有人，舊帳戶不見");
  assert.ok(r.copy.holds[0].value > 7500000 && r.copy.holds[0].value < 8500000, "市值要差不多 800 萬");
  await q.book();
  console.log("併帳基金情境：過");
};
