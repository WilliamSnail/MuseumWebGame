// 旅客買基金（決定 0250）的模擬器情境：npm run qa:run -- --set 5 tools/dev/qa/qa_npc_fund.cjs
//  走伺服器：開基金 → 旅客排單、排程成交 → 誰買了看得到旅客 → 經理人關掉、旅客全部拿回。帳要對得上，順便量 copyRun 花多久。
const assert = require("assert"), path = require("path"), { pathToFileURL } = require("url");

module.exports = async q => {
  const tag = String(Math.floor(performance.now())).slice(-4), LEAD = "旅基帶" + tag;
  await q.users(LEAD, { chips: 100000000 });
  const cfg = (await import(pathToFileURL(path.join(__dirname, "..", "..", "..", "functions", "shared", "core", "config.js")).href)).NUM.casino.copy.npcFund;
  cfg.buy = { careful: 1, basic: 1, bold: 1, wild: 1 }; cfg.maxFunds = 6; cfg.from = "2000-01-01"; // 情境裡要快點買到館友的（第一天館友基金還沒有 14 天紀錄）
  const ok = (r, what) => { assert.ok(r && r.ok !== false && !r.error, what + "：" + JSON.stringify(r && (r.reason || r.error))); return r; };
  const add = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
  const D0 = "2027-02-01", L = await q.uid(LEAD);
  const day = async i => { q.clock(`${add(D0, i)} 23:00`); await q.db.doc("stocksUs/latest").delete(); await q.db.doc("stocksTw/latest").delete(); await q.market(); await q.market({}, { mk: "tw" }); await q.tick(); }; // 模擬器裡假行情留很多天會超過單筆上限，每天重寫
  const timed = async () => { const a = performance.now(); await q.copyRun(true); return performance.now() - a; };

  await day(0);
  await q.seed();
  ok(await q.copy(LEAD, { op: "leadPut", amt: 20000000 }), "撥進");
  ok(await q.copy(LEAD, { op: "leadSet", on: true }), "打開");
  ok(await q.copy(LEAD, { op: "trade", act2: "buyAmt", id: "greeneye", amt: 8000000 }), "帶單買股");
  await q.patch(LEAD, { "cp.lead.hist": Array.from({ length: 16 }, (_, i) => [add(D0, i - 16), 1]) });
  const before = await q.book(true);

  cfg.on = false;
  const off = [];
  for (let i = 0; i < 3; i++) off.push(await timed());
  cfg.on = true;
  const on = [];
  for (let i = 1; i <= 4; i++) { await day(i); on.push(await timed()); on.push(await timed()); }
  const w = await q.wallet(LEAD), held = Object.keys(w.cp.lead.npc || {});
  console.log("持有基金的旅客", held.length, "位；經理人錢包", JSON.stringify(w).length, "字元");
  assert.ok(held.length > 0, "沒有旅客成交");
  const h = ok(await q.copy(LEAD, { op: "holders" }), "誰買了");
  assert.ok(h.holders.rows.some(x => x.kind === "npc" && x.nick !== "旅客"), "名單要有旅客的名字 " + JSON.stringify(h.holders.rows.slice(0, 3)));
  const house = JSON.parse((await q.db.doc("casinoHouse/main").get()).data().data);
  console.log("莊家文件", JSON.stringify(house).length, "字元；其中 npcFund", JSON.stringify(house.npcFund).length);
  console.log("莊家記的館方基金持有", Object.values(house.npcFund.p).filter(r => Object.keys(r.mf).length).length, "位");
  await q.book();

  console.log("\n── 經理人關掉「收旅客的錢」");
  ok(await q.copy(LEAD, { op: "npcSet", on: false }), "關");
  for (let i = 5; i <= 9 && (await q.wallet(LEAD)).cp.lead.npc; i++) { await day(i); await q.copyRun(true); }
  const w2 = await q.wallet(LEAD);
  assert.ok(!w2.cp.lead.npc && w2.cp.lead.noNpc === true, "旅客要全部拿回 " + JSON.stringify(w2.cp.lead.npc));
  assert.ok(Math.abs(w2.cp.lead.ext) < 0.01, "ext 要歸零 " + w2.cp.lead.ext);
  await q.book();
  const avg = l => l.reduce((a, b) => a + b, 0) / l.length;
  console.log(`copyRun 整點：旅客買基金關掉 ${off.map(x => x.toFixed(0)).join("、")} 毫秒（平均 ${avg(off).toFixed(0)}）；打開 ${on.map(x => x.toFixed(0)).join("、")} 毫秒（平均 ${avg(on).toFixed(0)}）`);
};
