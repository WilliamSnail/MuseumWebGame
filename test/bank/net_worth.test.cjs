// 淨值算對基金（決定 0214）：node test/bank/net_worth.test.cjs（npm test 也會跑）
// 館方基金要算、自己的基金只算自己那份、做高放空照市值；換算法那壹次，總值走勢不能把差的當成賺的。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); G.NUM.casino.grants = []; G.NUM.casino.fxa.on = false; try { fn(G); pass++; } catch (e) { fail++; console.error("✗ " + name + "\n  " + (e && e.stack || e)); } };
const D = "2026-12-22", D2 = "2026-12-23", J = x => JSON.parse(JSON.stringify(x));
function world(G) {
  const house = G.casHouseFix(G.casHouseNew(), D).house; G.casStockHouseFix(house);
  const w = G.casWalletFix(G.casWalletNew(), D); w.chips = 1000000;
  return { w, house, f: G.NUM.casino.mf.funds[0] };
}
const giveMf = (s, u, due) => { s.w.mf = { h: u ? { [s.f.id]: { u, put: 1, since: D } } : {}, q: [], seq: 0, due: due ? [{ amt: due, d: D }] : [] }; };
const giveLead = (G, w, own, ext) => { G.casCopyFix(w); w.cp.lead = { chips: own + ext, units: own + ext, ext, hist: [], on: true, stk: {}, lev: { pos: [] } }; G.casCopyFix(w); };

T("館方基金：持有的照現在淨值、還沒入帳的贖回，都算進淨值和「基金」", G => {
  const s = world(G), n0 = G.casNetWorth(s.w, s.house); giveMf(s, 5000, 20000);
  assert.strictEqual(G.casNetWorth(s.w, s.house) - n0, 520000);
  assert.strictEqual(G.casMfWorth(s.w, s.house), G.casMfView(s.w, s.house, D, Date.parse(D + "T23:30:00+08:00")).total + 20000, "跟畫面同壹個數");
  const hall = G.casBankHall(s.w, D, s.house, Date.parse(D + "T23:30:00+08:00"));
  assert.strictEqual(hall.copy, 520000); assert.strictEqual(hall.net, G.casNetWorth(s.w, s.house));
});
T("申購館方基金：淨值只少手續費，不會少壹大塊", G => {
  const s = world(G), n0 = G.casNetWorth(s.w, s.house), t = Date.parse(D + "T23:30:00+08:00"); s.house.stk.us = { day: D, st: "open", idx: 120, stale: {} };
  const r = G.casMfSub(s.w, s.house, s.f.id, 500000, D, t); assert.ok(r.ok && !r.wait, r.reason);
  const lost = n0 - G.casNetWorth(s.w, s.house), fee = Math.ceil(500000 * G.NUM.casino.mf.inPct / 100);
  assert.ok(lost >= fee && lost <= fee + 1, `少了 ${lost}，手續費 ${fee}`);
});
T("自己的基金：別人的單位不算；沒有別人的就跟以前壹樣", G => {
  const s = world(G); giveLead(G, s.w, 300000, 0);
  assert.strictEqual(G.casNetWorth(s.w, s.house), 1300000); assert.strictEqual(G.casNetShiftV2(s.w, s.house), 0);
  giveLead(G, s.w, 300000, 100000);
  assert.strictEqual(G.casNetWorth(s.w, s.house), 1300000); assert.strictEqual(G.casNetShiftV2(s.w, s.house), -100000);
});
T("做高放空：照現在的市值，賠光算 0，不會變負的", G => {
  const s = world(G); G.casCopyFix(s.w);
  const lv = (side, nav) => { s.w.cp.lv = { L1: { nick: "a", nav, seq: 1, q: [], pos: [{ no: 1, side, lev: 2, margin: 10000, im: 10000, units: 20000, entry: 1, day: D, night: D }] } }; return G.casCopyWorth(s.w, s.house); };
  assert.strictEqual(lv("long", 1.1), 12000); assert.strictEqual(lv("short", 1.1), 8000); assert.strictEqual(lv("long", 0.2), 0);
  lv("long", 1.1); assert.strictEqual(G.casFundLvView(s.w)[0].pos[0].value, 12000, "跟基金頁同壹個數");
});
T("總值走勢：差了錢的人從今天重新開始，只重來壹次；其他人的線照舊", G => {
  const old = [["2026-12-20", 100], ["2026-12-21", 110]], w = { nh: J(old) }, v = G.CAS_NET_V;
  assert.strictEqual(G.casNetView(w, 900, D, { v, by: 790 }).length, 1, "還沒寫進錢包，畫面也先不畫舊的"); assert.strictEqual(w.nh.length, 2, "看畫面不改錢包");
  G.casNetMark(w, 900, D, { v, by: 790 }); assert.deepStrictEqual(J(w.nh), [[D, 900]]);
  G.casNetMark(w, 950, D2, { v, by: 800 }); assert.strictEqual(w.nh.length, 2);
  const o = { nh: J(old) }; G.casNetMark(o, 120, D, { v, by: 0 }); assert.strictEqual(o.nh.length, 3); G.casNetMark(o, 130, D2, { v, by: 50 }); assert.strictEqual(o.nh.length, 4, "之後才買的不會重來");
});
T("館內股照市價（決定 0232）：淨值、銀行的持股合計、股票頁是同壹個數", G => {
  const s = world(G), t = Date.parse(D + "T15:00:00+08:00"), H = G.casInHouseFix(s.house);
  G.casStockViewAll(s.w, s.house, D, t); // 換日
  const id = G.IN_IDS[0], S = G.casInFix(s.w), n0 = G.casNetWorth(s.w, s.house);
  S.own[id] = 100; H.day = D; H.m.day = D; H.m.ser[id] = [H.open[id], H.open[id] + 500]; H.m.P[id] = H.open[id] + 500;
  const hall = G.casBankHall(s.w, D, s.house, t), row = hall.stocks.list.find(x => x.id === id);
  assert.ok(row.price !== H.open[id], "市價要跟合理價不一樣這個測試才有意義");
  assert.strictEqual(hall.net - n0, row.value, "淨值多的就是股票頁那支的市值");
  assert.strictEqual(G.casStockValue(s.w, s.house) - G.casStockFix(s.w).hold, hall.stocks.total, "銀行持股合計＝股票頁合計");
  assert.strictEqual(G.casNetShift(s.w, s.house), 100 * (row.price - H.open[id]));
});
T("走勢換第 3 版：舊的點留著，跳的那天記下差額；看畫面不改錢包", G => {
  const v = G.CAS_NET_V, w = { nh: [["2026-12-20", 100], ["2026-12-21", 110]], nhv: 2 };
  const view = G.casNetView(w, 900, D, { v, by: 790, jump: 780 });
  assert.deepStrictEqual(J(view[2]), { d: D, n: 900, j: 780 }); assert.strictEqual(view.length, 3); assert.strictEqual(w.nhj, undefined);
  G.casNetMark(w, 900, D, { v, by: 790, jump: 780 }); G.casNetMark(w, 930, D, { v, by: 0, jump: 5 }); G.casNetMark(w, 950, D2, { v, by: 0, jump: 9 });
  assert.strictEqual(w.nh.length, 4); assert.deepStrictEqual(J(w.nhj), [D, 780], "只記壹次");
  const n = G.casNetView(w, 950, D2, { v, by: 0, jump: 9 }); assert.strictEqual(n[2].j, 780); assert.strictEqual(n[3].j, undefined);
  const fresh = {}; G.casNetMark(fresh, 100, D, { v, by: 0, jump: 50 }); assert.strictEqual(fresh.nhj, undefined, "沒有舊的點就沒有跳");
});
console.log(`net_worth：${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
