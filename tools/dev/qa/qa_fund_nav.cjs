// QA：基金每分鐘淨值紀錄的模擬器情境（決定 0182 的做高前置）。要先開模擬器（npm run local -- --set N）。
//   npm run qa:run -- --set 7 tools/dev/qa/qa_fund_nav.cjs
// 帶單者只有現金（沒有持股、槓桿，copyRun 本來不會每分鐘碰他）→ 甲申購 → 之後每分鐘只跑「不是整點」的 copyRun，帶單者的錢包要每分鐘記一格淨值。
const assert = require("assert");

module.exports = async q => {
  const tag = String(Math.floor(performance.now())).slice(-4), LEAD = "淨值帶" + tag, A = "淨值甲" + tag;
  await q.users([LEAD, A].join(","), { chips: 100000000 });
  q.clock("2026-12-07 23:00");
  await q.seed();
  await q.market();
  const ok = (r, what) => { assert.ok(r && r.ok !== false && !r.error, what + "：" + JSON.stringify(r && (r.reason || r.error))); return r; };
  ok(await q.copy(LEAD, { op: "leadPut", amt: 20000000 }), "撥進");
  ok(await q.copy(LEAD, { op: "leadSet", on: true }), "打開");
  const L = await q.uid(LEAD);
  ok(await q.copy(A, { op: "sub", uid: L, amt: 5000000, ack: true }), "申購");
  for (let i = 0; i < 4; i++) { q.clock(1); await q.tick(); await q.copyRun(false); }
  const snap = (await q.db.doc(`copyLeads/${L}`).get()).data();
  assert.strictEqual(snap.fund, 1, "公開快照要有 fund 旗標");
  const w = await q.wallet(LEAD), N = w.cp && w.cp.lead && w.cp.lead.nvs;
  assert.ok(N && N.d, "帶單帳戶要有淨值紀錄 " + JSON.stringify(w.cp && w.cp.lead && Object.keys(w.cp.lead)));
  const marks = N.s.map((v, i) => [i, v]).filter(e => e[1] > 0);
  console.log("淨值紀錄", N.d, "格數", N.s.length, "有紀錄的", marks.length, "最後", JSON.stringify(marks.slice(-4)));
  assert.ok(marks.length >= 4, "四分鐘每分鐘都要記一格，只有 " + marks.length);
  for (let i = 1; i < marks.length; i++) assert.strictEqual(marks[i][0] - marks[i - 1][0], 1, "要是連續的分鐘");
  assert.ok(marks.every(e => e[1] > 9000 && e[1] < 11000), "現金基金的淨值該是 1 左右");
  await q.book(true);
  console.log("OK 基金每分鐘淨值紀錄");
};
