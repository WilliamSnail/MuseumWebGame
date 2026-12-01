// 跟單（決定 0169，shared/casino/copy.js）：node test/casino/copy.test.cjs（npm test 也會跑）
// 帶單帳戶撥進拿回、打開要夠錢和帳號天數；跟單照比例跟現股和槓桿；抽成照最高水位；停損、帶單者關掉、自己停止；帳對得上。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); G.NUM.casino.grants = []; try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const D = "2026-11-30", A = "greeneye", B = "redclaw";
const fake = P => ({ now: id => ({ px: P[id], idx: 1, open: true, lag: null, stale: false }), path: () => [], close: () => null });
function world(G) {
  const house = G.casHouseFix(G.casHouseNew(), D).house; G.casStockHouseFix(house);
  house.stk.px[A] = 10000; house.stk.px[B] = 5000;
  const mk = () => { const w = G.casWalletFix(G.casWalletNew(), D); w.chips = 100000000; G.casBondFix ? G.casBondFix(w, D) : null; w.bond = Object.assign(w.bond || {}, { born: "2026-11-01" }); return w; };
  return { house, lead: mk(), fol: mk() };
}
const total = (G, s) => G.casBookTotal(G.casBookSnap([s.lead, s.fol], s.house, 0, null));
const setPx = (s, a, b) => { s.house.stk.px[A] = a; s.house.stk.px[B] = b; };

T("帶單：撥進、打開要至少 leadMin、帳號要開滿天數；拿回不能超過現金", G => {
  const s = world(G), K = G.NUM.casino.copy;
  assert.ok(!G.casCopyLeadSet(s.lead, true, s.house, D).ok, "沒錢不能打開");
  assert.ok(G.casCopyLeadPut(s.lead, K.leadMin, D).ok);
  assert.ok(G.casCopyLeadSet(s.lead, true, s.house, D).ok);
  assert.strictEqual(s.lead.cp.lead.chips, K.leadMin);
  assert.ok(!G.casCopyLeadTake(s.lead, K.leadMin + 1, D).ok);
  const young = world(G); young.lead.bond.born = D;
  assert.ok(!G.casCopyLeadPut(young.lead, K.leadMin, D).ok, "新帳號不能帶單");
});
T("跟單照比例跟現股：帶單 50% 綠眼、25% 彩字 → 跟單帳戶也一樣；錢總和不變", G => {
  const s = world(G), t0 = total(G, s);
  G.casCopyLeadPut(s.lead, 2000000, D); G.casCopyLeadSet(s.lead, true, s.house, D);
  const L = s.lead.cp.lead;
  assert.ok(G.casStockBuyAmt(L, s.house, A, 1000000, D, null).ok); assert.ok(G.casStockBuyAmt(L, s.house, B, 500000, D, null).ok);
  const snap = G.casCopySnap(s.lead, s.house, "帶單者", D);
  assert.ok(Math.abs(snap.spot[A] - 0.5) < 0.01 && Math.abs(snap.spot[B] - 0.25) < 0.01, JSON.stringify(snap.spot));
  assert.ok(G.casCopyFollow(s.fol, "L1", snap, { amt: 400000, stop: 30 }, D).ok);
  const F = s.fol.cp.f.L1, r = G.casCopySync(F, snap, s.house, D, null, fake(s.house.stk.px));
  assert.ok(r.did);
  const eq = G.casCopyEquity(F, s.house), vA = G.stUnitsValue(10000, G.stUnits(F.stk, A)), vB = G.stUnitsValue(5000, G.stUnits(F.stk, B));
  assert.ok(Math.abs(vA / eq - 0.5) < 0.02 && Math.abs(vB / eq - 0.25) < 0.02, `比例 ${vA / eq} ${vB / eq}`);
  assert.strictEqual(total(G, s), t0 - 0, "買賣跟外面世界那池，錢包＋池子總和不變（美股免手續費）");
  const again = G.casCopySync(F, snap, s.house, D, null, fake(s.house.stk.px));
  assert.ok(!again.did, "比例一樣就不再動");
});
T("跟單照比例跟槓桿：帶單開、跟單照保證金比例開；帶單平、跟單也平", G => {
  const s = world(G);
  G.casCopyLeadPut(s.lead, 2000000, D); G.casCopyLeadSet(s.lead, true, s.house, D);
  const L = s.lead.cp.lead, src = fake(s.house.stk.px);
  const o = G.casLevOpen(L, s.house, { id: A, side: "long", lev: 2, margin: 200000 }, D, null, src); assert.ok(o.ok, o.reason);
  let snap = G.casCopySnap(s.lead, s.house, "帶單者", D);
  assert.strictEqual(snap.lev.length, 1);
  G.casCopyFollow(s.fol, "L1", snap, { amt: 1000000 }, D);
  const F = s.fol.cp.f.L1;
  G.casCopySync(F, snap, s.house, D, null, src);
  assert.strictEqual(F.lev.pos.length, 1, "跟著開了一筆");
  const ratio = F.lev.pos[0].margin / G.casCopyEquity(F, s.house);
  assert.ok(Math.abs(ratio - snap.lev[0].f) < 0.01, "保證金比例一樣 " + ratio);
  assert.ok(G.casLevClose(L, s.house, o.pos.no, D, null, src).ok);
  snap = G.casCopySnap(s.lead, s.house, "帶單者", D);
  G.casCopySync(F, snap, s.house, D, null, src);
  assert.strictEqual(F.lev.pos.length, 0, "帶單平了，跟單也平");
});
T("抽成照最高水位：賺了抽一成、虧了不抽、要先賺回來；付給帶單者；錢總和不變", G => {
  const s = world(G), K = G.NUM.casino.copy;
  G.casCopyLeadPut(s.lead, 2000000, D); G.casCopyLeadSet(s.lead, true, s.house, D);
  G.casStockBuyAmt(s.lead.cp.lead, s.house, A, 2000000, D, null);
  const snap = G.casCopySnap(s.lead, s.house, "帶單者", D);
  G.casCopyFollow(s.fol, "L1", snap, { amt: 1000000, stop: 0 }, D);
  const F = s.fol.cp.f.L1; G.casCopySync(F, snap, s.house, D, null, fake(s.house.stk.px));
  const t0 = total(G, s), next = "2026-12-07";
  setPx(s, 12000, 5000); // 漲 20%
  const eq = G.casCopyEquity(F, s.house), l0 = s.lead.chips;
  assert.ok(G.casCopySettleDue(F, next));
  const r = G.casCopySettle(s.fol, "L1", s.lead, s.house, next, "跟單者");
  const fee = Math.floor((eq - 1000000) * K.feePct / 100);
  assert.strictEqual(r.fee, fee); assert.strictEqual(s.lead.chips, l0 + fee); assert.strictEqual(F.hwm, eq - fee);
  assert.strictEqual(total(G, s), t0, "抽成是搬，不是多出來");
  setPx(s, 11000, 5000); // 跌回去一點
  const r2 = G.casCopySettle(s.fol, "L1", s.lead, s.house, "2026-12-14", "跟單者");
  assert.strictEqual(r2.fee, 0, "低於最高水位不抽");
  assert.ok(!G.casCopySettleDue(F, "2026-12-14"), "這週結過了");
});
T("停損、帶單者關掉、自己停止：全賣、結束；剩下的錢回到錢包", G => {
  const s = world(G);
  G.casCopyLeadPut(s.lead, 2000000, D); G.casCopyLeadSet(s.lead, true, s.house, D);
  G.casStockBuyAmt(s.lead.cp.lead, s.house, A, 2000000, D, null);
  let snap = G.casCopySnap(s.lead, s.house, "帶單者", D);
  G.casCopyFollow(s.fol, "L1", snap, { amt: 1000000, stop: 30 }, D);
  const F = s.fol.cp.f.L1, src = fake(s.house.stk.px); G.casCopySync(F, snap, s.house, D, null, src);
  setPx(s, 6000, 5000); // 跌 40%：碰到停損
  const r = G.casCopySync(F, snap, s.house, D, null, src);
  assert.ok(F.end && r.done, "停損：賣光、結束");
  const c0 = s.fol.chips, left = F.chips;
  const z = G.casCopySettle(s.fol, "L1", s.lead, s.house, D, "跟單者");
  assert.strictEqual(z.fee, 0); assert.strictEqual(s.fol.chips, c0 + left); assert.ok(!s.fol.cp.f.L1, "跟單帳戶拿掉了");
  // 帶單者關掉
  setPx(s, 10000, 5000);
  snap = G.casCopySnap(s.lead, s.house, "帶單者", D);
  G.casCopyFollow(s.fol, "L1", snap, { amt: 500000 }, D);
  G.casCopyLeadSet(s.lead, false, s.house, D);
  const off = G.casCopySync(s.fol.cp.f.L1, G.casCopySnap(s.lead, s.house, "帶單者", D), s.house, D, null, src);
  assert.ok(off.done && s.fol.cp.f.L1.end, "帶單者關掉：跟單結束");
  // 自己停止
  G.casCopySettle(s.fol, "L1", s.lead, s.house, D, "跟單者");
  G.casCopyLeadSet(s.lead, true, s.house, D);
  G.casCopyFollow(s.fol, "L1", G.casCopySnap(s.lead, s.house, "帶單者", D), { amt: 500000 }, D);
  assert.ok(G.casCopyStop(s.fol, "L1").ok && s.fol.cp.f.L1.end);
});
T("上限：最多跟 maxFollow 位、最少 followMin、不能跟沒開的；淨值算進小錢包", G => {
  const s = world(G), K = G.NUM.casino.copy;
  G.casCopyLeadPut(s.lead, 2000000, D); G.casCopyLeadSet(s.lead, true, s.house, D);
  const snap = G.casCopySnap(s.lead, s.house, "帶單者", D);
  assert.ok(!G.casCopyFollow(s.fol, "L1", snap, { amt: K.followMin - 1 }, D).ok);
  for (let i = 0; i < K.maxFollow; i++) assert.ok(G.casCopyFollow(s.fol, "L" + i, snap, { amt: K.followMin }, D).ok);
  assert.ok(!G.casCopyFollow(s.fol, "LX", snap, { amt: K.followMin }, D).ok, "超過最多幾位");
  assert.ok(!G.casCopyFollow(s.fol, "LY", Object.assign({}, snap, { on: false }), { amt: K.followMin }, D).ok);
  const nw = G.casNetWorth(s.fol, s.house);
  assert.strictEqual(nw, G.casNetWorth(Object.assign({}, s.fol, { cp: null }), s.house) + K.followMin * K.maxFollow, "淨值算進跟單帳戶");
});
console.log(`${pass} passed, ${fail} failed（跟單）`);
process.exit(fail ? 1 : 0);
