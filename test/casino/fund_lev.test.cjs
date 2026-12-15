// 基金做高和放空基金（shared/casino/fund_lev.js）：node test/casino/fund_lev.test.cjs（npm test 也會跑）
// 等開盤＋下一分鐘成交、三條上限、強平（含補查紀錄）、跳空借款、過夜費、經理人護欄、不能抽空、籌碼守恆。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); G.NUM.casino.grants = []; G.NUM.casino.fxa.on = false; G.NUM.casino.copy.fund.lv.on = true; try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const D = "2026-11-30", A = "greeneye";
const at = m => Date.UTC(2026, 10, 30, 14, m); // 美股盤中，第 m 分鐘
function world(G, o) {
  const O = o || {}, house = G.casHouseFix(G.casHouseNew(), D).house; G.casStockHouseFix(house);
  house.stk.px[A] = 10000;
  house.stk.us = { day: D, st: O.usOpen === false ? "closed" : "open" }; house.stk.tw = { day: D, st: "open" };
  const mk = () => { const w = G.casWalletFix(G.casWalletNew(), D); w.chips = 100000000; w.bond = Object.assign(w.bond || {}, { born: "2026-11-01" }); G.casLevFix(w, D); w.lev.cr.pts = 100; return w; };
  const s = { house, lead: mk(), h1: mk(), h2: mk() };
  assert.ok(G.casCopyLeadPut(s.lead, 4000000, D, house).ok); G.casCopyLeadSet(s.lead, true, house, D);
  s.L = s.lead.cp.lead;
  assert.ok(G.casStockBuyAmt(s.L, house, A, O.us || 3000000, D, null, { pay: "twd" }).ok);
  s.snap = () => G.casCopySnap(s.lead, house, "Yuga-Real", D);
  s.nav = () => G.casCopyNav(s.L, house);
  s.total = () => G.casBookTotal(G.casBookSnap([s.lead, s.h1, s.h2], house, 0, null));
  s.open = (w, side, lev, margin, m) => G.casFundLvOpen(w, "L1", s.snap(), { uid: w === s.h1 ? "H1" : "H2", side, lev, margin }, house, s.L, D, at(m || 0));
  s.run = (w, m, day) => G.casFundLvRun(w, s.lead, "L1", w === s.h1 ? "H1" : "H2", house, day || D, at(m));
  s.h = w => w.cp.lv.L1;
  s.move = pct => { house.stk.px[A] = Math.round(10000 * (1 + pct / 100)); };
  s.mark = m => G.casFundNavMark(s.lead, house, D, at(m));
  s.t0 = s.total();
  return s;
}
const entered = (G, side, lev, margin, o) => { const s = world(G, o), r = s.open(s.h1, side, lev, margin); assert.ok(r.ok, r.reason); s.run(s.h1, 1); assert.strictEqual(s.h(s.h1).pos.length, 1); return s; };

T("開關關著就不能開", G => { G.NUM.casino.copy.fund.lv.on = false; const s = world(G); assert.ok(!s.open(s.h1, "long", 2, 100000).ok); });
T("下單先扣保證金（帳還是對的）；同一分鐘不成交、下一分鐘才成交；經理人那邊記單位和倍數", G => {
  const s = world(G), c0 = s.h1.chips;
  assert.ok(s.open(s.h1, "long", 3, 100000).ok);
  assert.strictEqual(s.h1.chips, c0 - 100000); assert.strictEqual(s.total(), s.t0);
  s.run(s.h1, 0); assert.strictEqual(s.h(s.h1).pos.length, 0, "同一分鐘");
  s.run(s.h1, 1);
  const p = s.h(s.h1).pos[0];
  assert.ok(p.margin < 100000 && p.margin > 99000, "扣了手續費 " + p.margin);
  assert.strictEqual(s.L.lv.H1.k, 3); assert.ok(Math.abs(s.L.lv.H1.long - p.margin * 3 / s.nav()) < 1e-3);
  assert.strictEqual(s.total(), s.t0);
});
T("市場沒開盤：排著不成交，開盤了才成交", G => {
  const s = world(G); s.house.stk.us.st = "closed";
  assert.ok(s.open(s.h1, "long", 2, 100000).ok); s.run(s.h1, 5);
  assert.strictEqual(s.h(s.h1).pos.length, 0); assert.strictEqual(s.h(s.h1).q[0].wait.join(), "us");
  s.house.stk.us.st = "open"; s.run(s.h1, 6); assert.strictEqual(s.h(s.h1).pos.length, 1);
});
T("做高賺了、放空賠了：照淨值算，平倉也等下一分鐘；帳守恆", G => {
  const s = world(G);
  assert.ok(s.open(s.h1, "long", 3, 1000000).ok); assert.ok(s.open(s.h2, "short", 2, 100000).ok);
  s.run(s.h1, 1); s.run(s.h2, 1);
  const n0 = s.nav(), c1 = s.h1.chips, c2 = s.h2.chips; s.move(10);
  const up = s.nav() / n0 - 1;
  assert.ok(G.casFundLvClose(s.h1, "L1", s.h(s.h1).pos[0].no, at(2)).ok); assert.ok(G.casFundLvClose(s.h2, "L1", s.h(s.h2).pos[0].no, at(2)).ok);
  s.run(s.h1, 3); s.run(s.h2, 3);
  assert.ok(Math.abs((s.h1.chips - c1) - 1000000 * (1 + 3 * up)) < 15000, "做高拿回 " + (s.h1.chips - c1));
  assert.ok(Math.abs((s.h2.chips - c2) - 100000 * (1 - 2 * up)) < 2000, "放空拿回 " + (s.h2.chips - c2));
  assert.ok(!s.h1.cp.lv.L1 && !s.L.lv, "清乾淨");
  assert.strictEqual(s.total(), s.t0);
});
T("上限：倍數 3、曝險 × 倍數、放空不超過經理人自己的單位、做多不超過基金市值", G => {
  const s = world(G);
  assert.ok(!s.open(s.h1, "long", 4, 100000).ok, "4 倍");
  assert.ok(!s.open(s.h1, "short", 3, 2000000).ok, "放空 600 萬 > 經理人 400 萬");
  assert.ok(s.open(s.h1, "short", 3, 1000000).ok);
  assert.ok(!s.open(s.h2, "long", 3, 2000000).ok, "做多 600 萬 > 基金 400 萬");
  G.casLevOpen; s.L.lev.pos.push({ no: 99, id: A, mk: "us", side: "long", lev: 3, qty: 1, entry: 10000, notional: 3000000, margin: 1000000, day: D, hold: true });
  assert.ok(!s.open(s.h2, "long", 3, 100000).ok, "基金自己 1.5 倍曝險，只能開 1 倍多");
  assert.ok(s.open(s.h2, "long", 1, 100000).ok);
});
T("跌到強平線：剩 30% 以下就平；只賠保證金、帳守恆", G => {
  const s = entered(G, "long", 3, 1000000), c = s.h1.chips; s.move(-33);
  s.run(s.h1, 5);
  assert.ok(!s.h1.cp.lv.L1, "平掉了");
  assert.ok(s.h1.chips - c >= 0 && s.h1.chips - c < 300000, "拿回 " + (s.h1.chips - c));
  assert.strictEqual(s.total(), s.t0);
});
T("離線時跌破又漲回來：照每分鐘的紀錄補查，用下一個紀錄的價平", G => {
  const s = entered(G, "long", 3, 1000000);
  s.move(-33); s.mark(10); s.move(-30); s.mark(11); s.move(0); s.mark(20);
  s.run(s.h1, 30);
  assert.ok(!s.h1.cp.lv.L1, "紀錄裡碰到過");
  assert.strictEqual(s.total(), s.t0);
});
T("跳空賠超過保證金：先扣錢包，沒錢記借款；帳守恆", G => {
  const s = entered(G, "long", 3, 1000000); s.h1.chips = 0;
  const t1 = s.total(); s.move(-60); s.run(s.h1, 5);
  assert.ok(s.h1.loan && s.h1.loan.list.length === 1, "有借款");
  assert.strictEqual(s.total(), t1);
});
T("過夜費：隔天扣保證金，進館方預算", G => {
  const s = entered(G, "long", 3, 1000000), m0 = s.h(s.h1).pos[0].margin, D2 = "2026-12-01";
  s.house.stk.us = { day: D2, st: "open" }; s.run(s.h1, 5, D2);
  const m1 = s.h(s.h1).pos[0].margin;
  assert.ok(m1 < m0 && m0 - m1 < 2000, "過夜費 " + (m0 - m1)); assert.strictEqual(s.total(), s.t0);
});
T("經理人不能把基金抽到放空蓋不住；有部位時抽不空", G => {
  const s = entered(G, "short", 3, 1000000, { us: 2000000 });
  assert.ok(!G.casCopyLeadTake(s.lead, 1500000, D, s.house).ok, "抽 150 萬後單位蓋不住 300 萬放空");
  assert.ok(G.casCopyLeadTake(s.lead, 500000, D, s.house).ok);
  const t = world(G); t.open(t.h1, "long", 2, 100000); t.run(t.h1, 1);
  const r = G.casCopyLeadTake(t.lead, t.L.chips, D, t.house);
  assert.ok(r.ok ? t.L.units > 0 : true); assert.ok(!r.ok || G.casCopyEquity(t.L, t.house) >= G.NUM.casino.copy.leadMin);
});
T("經理人護欄：有人開 3 倍時，不能再開槓桿把曝險拉高", G => {
  const s = entered(G, "long", 3, 1000000);
  const r = G.casFundLeadGuard(s.lead, s.house, w => { w.cp.lead.lev.pos.push({ no: 98, id: A, mk: "us", side: "long", lev: 3, qty: 1, entry: 10000, notional: 3000000, margin: 1000000, day: D, hold: true }); return { ok: true }; });
  assert.ok(!r.ok, "擋");
  assert.ok(G.casFundLeadGuard(s.lead, s.house, () => ({ ok: true })).ok, "不增加曝險的照做");
});
T("經理人護欄先在複本試：複本也看得到即時匯率（12-15 有人做高基金後，經理人買賣美股都被「匯率沒有更新」擋）", G => {
  const s = entered(G, "long", 3, 1000000);
  const ms = at(5), fx = G.fxDocTick(null, G.fxFromQuotes({ USDTWD: 32, USDJPY: 160, EURUSD: 1.08 }, { t: { USDTWD: ms, USDJPY: ms, EURUSD: ms } }), ms);
  G.casFxApply(s.house, fx);
  assert.ok(G.fxaUsdRate(s.house) > 0);
  const seen = [];
  const r = G.casFundLeadGuard(s.lead, s.house, (w, h) => { seen.push(G.fxaUsdRate(h)); return { ok: true }; });
  assert.ok(r.ok);
  assert.strictEqual(seen.length, 2, "先在複本試、再真的做");
  assert.ok(seen.every(v => v > 0), "兩次都看得到匯率：" + JSON.stringify(seen));
  assert.ok(!Object.keys(s.house).includes("_fx"), "匯率還是不寫進莊家文件");
});
T("經理人停掉基金：沒成交的退錢、部位排平倉、下一分鐘平", G => {
  const s = entered(G, "long", 2, 100000); assert.ok(s.open(s.h1, "long", 2, 50000, 2).ok);
  const c = s.h1.chips; G.casCopyLeadSet(s.lead, false, s.house, D);
  s.run(s.h1, 3); assert.strictEqual(s.h1.chips, c + 50000);
  s.run(s.h1, 4); assert.ok(!s.h1.cp.lv.L1); assert.strictEqual(s.total(), s.t0);
});
T("申購、贖回的進出費留在基金裡：做高的價不跟著跳（不然可以靠申贖抬價）", G => {
  const s = entered(G, "long", 3, 1000000), px0 = G.casCopyLvPx(s.L, s.house), nv0 = s.nav();
  assert.ok(G.casFundSub(s.h2, "L1", s.snap(), { amt: 3000000, ack: true, stop: 0 }, D, at(2)).ok);
  G.casFundRun(s.h2, s.lead, "L1", s.house, D, at(3));
  assert.ok(s.h2.cp.u.L1.units > 0, "申購成交");
  assert.ok(Math.abs(s.nav() - nv0) > 1e-9, "淨值有跳");
  assert.ok(Math.abs(G.casCopyLvPx(s.L, s.house) - px0) < 1e-9, "價沒跳 " + G.casCopyLvPx(s.L, s.house) + " " + px0);
});
T("取消排隊中的單，錢退回", G => {
  const s = world(G), c = s.h1.chips, r = s.open(s.h1, "long", 2, 100000);
  assert.ok(G.casFundLvCancel(s.h1, "L1", r.no).ok); assert.strictEqual(s.h1.chips, c); assert.ok(!s.h1.cp.lv.L1);
});

console.log(`基金做高和放空基金：${pass} 過、${fail} 沒過`);
process.exit(fail ? 1 : 0);
