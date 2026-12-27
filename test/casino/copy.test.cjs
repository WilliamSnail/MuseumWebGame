// 跟單（決定 0169，shared/casino/copy.js）：node test/casino/copy.test.cjs（npm test 也會跑）
// 帶單帳戶撥進拿回、打開要夠錢和帳號天數；跟單照比例跟現股和槓桿；抽成照最高水位；停損、帶單者關掉、自己停止；帳對得上。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); G.NUM.casino.grants = []; G.NUM.casino.fxa.on = false; /* 本檔的假世界用籌碼價的美股測跟單機制本身；開關打開（美股改用美金）的跟單在 copy_fxa.test.cjs */ try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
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
  assert.ok(G.casCopyLeadPut(s.lead, K.leadMin, D, s.house).ok);
  assert.ok(G.casCopyLeadSet(s.lead, true, s.house, D).ok);
  assert.strictEqual(s.lead.cp.lead.chips, K.leadMin);
  assert.ok(!G.casCopyLeadTake(s.lead, K.leadMin + 1, D, s.house).ok);
  const young = world(G); young.lead.bond.born = D;
  assert.ok(!G.casCopyLeadPut(young.lead, K.leadMin, D, young.house).ok, "新帳號不能帶單");
});
T("小錢包不排股票通知：帶單帳戶、跟單帳戶碰過就清掉", G => {
  const s = world(G);
  G.casCopyLeadPut(s.lead, 2000000, D, s.house); G.casCopyLeadSet(s.lead, true, s.house, D);
  G.casStockFix(s.lead.cp.lead).box = ["x"];
  G.casCopyTouch(s.lead, s.house, D, null);
  assert.strictEqual(s.lead.cp.lead.stk.box, undefined);
});
T("跟單照比例跟現股：帶單 50% 綠眼、25% 彩字 → 跟單帳戶也一樣；錢總和不變", G => {
  const s = world(G), t0 = total(G, s);
  G.casCopyLeadPut(s.lead, 2000000, D, s.house); G.casCopyLeadSet(s.lead, true, s.house, D);
  const L = s.lead.cp.lead;
  assert.ok(G.casStockBuyAmt(L, s.house, A, 1000000, D, null).ok); assert.ok(G.casStockBuyAmt(L, s.house, B, 500000, D, null).ok);
  const snap = G.casCopySnap(s.lead, s.house, "帶單者", D);
  assert.ok(Math.abs(snap.spot[A] - 0.5) < 0.01 && Math.abs(snap.spot[B] - 0.25) < 0.01, JSON.stringify(snap.spot));
  assert.ok(G.casCopyFollow(s.fol, "L1", snap, { amt: 400000, stop: 30 }, D).ok);
  const F = s.fol.cp.f.L1, r = G.casCopySync(F, snap, s.house, D, null, fake(s.house.stk.px), s.fol);
  assert.ok(r.did);
  const eq = G.casCopyEquity(F, s.house), vA = G.stUnitsValue(10000, G.stUnits(F.stk, A)), vB = G.stUnitsValue(5000, G.stUnits(F.stk, B));
  assert.ok(Math.abs(vA / eq - 0.5) < 0.02 && Math.abs(vB / eq - 0.25) < 0.02, `比例 ${vA / eq} ${vB / eq}`);
  assert.strictEqual(total(G, s), t0 - 0, "買賣跟外面世界那池，錢包＋池子總和不變（美股免手續費）");
  const again = G.casCopySync(F, snap, s.house, D, null, fake(s.house.stk.px), s.fol);
  assert.ok(!again.did, "比例一樣就不再動");
});
T("跟單照比例跟槓桿：帶單開、跟單照保證金比例開；帶單平、跟單也平", G => {
  const s = world(G);
  G.casCopyLeadPut(s.lead, 2000000, D, s.house); G.casCopyLeadSet(s.lead, true, s.house, D);
  const L = s.lead.cp.lead, src = fake(s.house.stk.px);
  const o = G.casLevOpen(L, s.house, { id: A, side: "long", lev: 2, margin: 200000 }, D, null, src); assert.ok(o.ok, o.reason);
  let snap = G.casCopySnap(s.lead, s.house, "帶單者", D);
  assert.strictEqual(snap.lev.length, 1);
  G.casCopyFollow(s.fol, "L1", snap, { amt: 1000000 }, D);
  const F = s.fol.cp.f.L1;
  G.casCopySync(F, snap, s.house, D, null, src, s.fol);
  assert.strictEqual(F.lev.pos.length, 1, "跟著開了一筆");
  const ratio = F.lev.pos[0].margin / G.casCopyEquity(F, s.house);
  assert.ok(Math.abs(ratio - snap.lev[0].f) < 0.01, "保證金比例一樣 " + ratio);
  assert.ok(G.casLevClose(L, s.house, o.pos.no, D, null, src).ok);
  snap = G.casCopySnap(s.lead, s.house, "帶單者", D);
  G.casCopySync(F, snap, s.house, D, null, src, s.fol);
  assert.strictEqual(F.lev.pos.length, 0, "帶單平了，跟單也平");
});
T("抽成照最高水位：賺了抽一成、虧了不抽；現金不夠記成欠的，賣了股票再付；不會重複抽；錢總和不變", G => {
  const s = world(G), K = G.NUM.casino.copy;
  G.casCopyLeadPut(s.lead, 2000000, D, s.house); G.casCopyLeadSet(s.lead, true, s.house, D);
  G.casStockBuyAmt(s.lead.cp.lead, s.house, A, 2000000, D, null);
  const snap = G.casCopySnap(s.lead, s.house, "帶單者", D);
  G.casCopyFollow(s.fol, "L1", snap, { amt: 1000000, stop: 0 }, D);
  const F = s.fol.cp.f.L1, src = fake(s.house.stk.px); G.casCopySync(F, snap, s.house, D, null, src, s.fol);
  const t0 = total(G, s), next = "2026-12-07";
  setPx(s, 12000, 5000); // 漲 20%
  const eq = G.casCopyEquity(F, s.house), l0 = s.lead.chips, w0 = s.fol.chips, fee = Math.floor((eq - 1000000) * K.feePct / 100);
  assert.ok(G.casCopySettleDue(F, next));
  const r = G.casCopySettle(s.fol, "L1", s.lead, s.house, next, "跟單者");
  assert.strictEqual(r.fee + r.owe, fee, "付的加欠的 ＝ 應抽"); assert.ok(r.owe > 0, "滿倉：現金不夠，記成欠的");
  assert.strictEqual(s.fol.chips, w0, "不從跟單者自己的錢包付"); assert.strictEqual(F.hwm, eq - fee);
  G.casCopySync(F, snap, s.house, next, null, src, s.fol); // 賣一點湊現金
  assert.ok(F.chips >= F.owe && G.casCopySettleDue(F, next));
  const r2 = G.casCopySettle(s.fol, "L1", s.lead, s.house, next, "跟單者");
  assert.strictEqual(s.lead.chips, l0 + fee, "欠的付清了"); assert.strictEqual(F.owe, 0);
  assert.strictEqual(r2.fee, fee - r.fee);
  assert.ok(/欠的/.test(r2.lines[0]) && !/多賺了 0/.test(r2.lines[0]), "後來才付清的那次不能寫成多賺了 0：" + r2.lines[0]);
  for (const d of ["2026-12-14", "2026-12-21", "2026-12-28"]) G.casCopySettle(s.fol, "L1", s.lead, s.house, d, "跟單者");
  assert.strictEqual(s.lead.chips, l0 + fee, "價格不動，之後幾週不再抽（不重複抽）");
  assert.strictEqual(total(G, s), t0, "抽成是搬，不是多出來");
  setPx(s, 11000, 5000);
  assert.strictEqual(G.casCopySettle(s.fol, "L1", s.lead, s.house, "2027-01-04", "跟單者").fee, 0, "低於最高水位不抽");
});
T("帶單報酬照每單位淨值：撥進撥出不會改報酬率", G => {
  const s = world(G);
  G.casCopyLeadPut(s.lead, 2000000, D, s.house); G.casCopyLeadSet(s.lead, true, s.house, D);
  G.casStockBuyAmt(s.lead.cp.lead, s.house, A, 1000000, D, null);
  G.casCopyLeadMark(s.lead, s.house, D);
  setPx(s, 20000, 5000); // 一半的錢翻倍：賺 50%
  let snap = G.casCopySnap(s.lead, s.house, "帶單者", D);
  assert.ok(Math.abs(snap.ret30 - 0.5) < 0.01, "賺 50% " + snap.ret30);
  G.casCopyLeadTake(s.lead, 900000, D, s.house);
  snap = G.casCopySnap(s.lead, s.house, "帶單者", D);
  assert.ok(Math.abs(snap.ret30 - 0.5) < 0.01 && Math.abs(snap.retAll - 0.5) < 0.01, "拿回之後還是 50% " + snap.ret30 + " " + snap.retAll);
  G.casCopyLeadPut(s.lead, 9000000, D, s.house);
  snap = G.casCopySnap(s.lead, s.house, "帶單者", D);
  assert.ok(Math.abs(snap.retAll - 0.5) < 0.01, "再撥進之後還是 50% " + snap.retAll);
});
T("同一分鐘賣現股改開槓桿：跟單者先賣再開；信用低就用自己能開的倍數；主人欠錢不新開", G => {
  const s = world(G), src = fake(s.house.stk.px);
  s.lead.lev = { cr: { pts: 100 } }; G.casLevFix(s.lead); // 帶單者信用高
  G.casCopyLeadPut(s.lead, 2000000, D, s.house); G.casCopyLeadSet(s.lead, true, s.house, D);
  const L = s.lead.cp.lead;
  G.casStockBuyAmt(L, s.house, A, 1990000, D, null);
  let snap = G.casCopySnap(s.lead, s.house, "帶單者", D);
  G.casCopyFollow(s.fol, "L1", snap, { amt: 1000000 }, D);
  const F = s.fol.cp.f.L1; G.casCopySync(F, snap, s.house, D, null, src, s.fol);
  G.casCopyTouch(s.lead, s.house, D, null);
  G.casStockSellAmt(L, s.house, A, "max", D, null);
  const o = G.casLevOpen(L, s.house, { id: A, side: "long", lev: 5, margin: 1000000 }, D, null, src); assert.ok(o.ok, o.reason);
  snap = G.casCopySnap(s.lead, s.house, "帶單者", D);
  G.casCopyTouch(s.fol, s.house, D, null);
  G.casCopySync(F, snap, s.house, D, null, src, s.fol);
  assert.strictEqual(G.stUnits(F.stk, A), 0, "現股賣掉了");
  assert.strictEqual(F.lev.pos.length, 1, "槓桿跟到了");
  assert.strictEqual(F.lev.pos[0].lev, G.casLevMaxLev("us", G.casLevLevel(F)), "跟單者信用 0 級：用自己能開的最高倍");
  const s2 = world(G); G.casCopyLeadPut(s2.lead, 2000000, D, s2.house); G.casCopyLeadSet(s2.lead, true, s2.house, D);
  G.casLevOpen(s2.lead.cp.lead, s2.house, { id: A, side: "long", lev: 2, margin: 500000 }, D, null, fake(s2.house.stk.px));
  G.casCopyFollow(s2.fol, "L1", G.casCopySnap(s2.lead, s2.house, "帶單者", D), { amt: 1000000 }, D);
  s2.fol.chips = -5;
  G.casCopySync(s2.fol.cp.f.L1, G.casCopySnap(s2.lead, s2.house, "帶單者", D), s2.house, D, null, fake(s2.house.stk.px), s2.fol);
  assert.strictEqual(s2.fol.cp.f.L1.lev.pos.length, 0, "主人錢包是負的：不新開槓桿");
});
T("停損、帶單者關掉、自己停止：全賣、結束；剩下的錢回到錢包", G => {
  const s = world(G);
  G.casCopyLeadPut(s.lead, 2000000, D, s.house); G.casCopyLeadSet(s.lead, true, s.house, D);
  G.casStockBuyAmt(s.lead.cp.lead, s.house, A, 2000000, D, null);
  let snap = G.casCopySnap(s.lead, s.house, "帶單者", D);
  G.casCopyFollow(s.fol, "L1", snap, { amt: 1000000, stop: 30 }, D);
  const F = s.fol.cp.f.L1, src = fake(s.house.stk.px); G.casCopySync(F, snap, s.house, D, null, src, s.fol);
  setPx(s, 6000, 5000); // 跌 40%：碰到停損
  const r = G.casCopySync(F, snap, s.house, D, null, src, s.fol);
  assert.ok(F.end && r.done, "停損：賣光、結束");
  const c0 = s.fol.chips, left = F.chips;
  const z = G.casCopySettle(s.fol, "L1", s.lead, s.house, D, "跟單者");
  assert.strictEqual(z.fee, 0); assert.strictEqual(s.fol.chips, c0 + left); assert.ok(!s.fol.cp.f.L1, "跟單帳戶拿掉了");
  // 帶單者關掉
  setPx(s, 10000, 5000);
  snap = G.casCopySnap(s.lead, s.house, "帶單者", D);
  G.casCopyFollow(s.fol, "L1", snap, { amt: 500000 }, D);
  G.casCopyLeadSet(s.lead, false, s.house, D);
  const off = G.casCopySync(s.fol.cp.f.L1, G.casCopySnap(s.lead, s.house, "帶單者", D), s.house, D, null, src, s.fol);
  assert.ok(off.done && s.fol.cp.f.L1.end, "帶單者關掉：跟單結束");
  // 自己停止
  G.casCopySettle(s.fol, "L1", s.lead, s.house, D, "跟單者");
  G.casCopyLeadSet(s.lead, true, s.house, D);
  G.casCopyFollow(s.fol, "L1", G.casCopySnap(s.lead, s.house, "帶單者", D), { amt: 500000 }, D);
  assert.ok(G.casCopyStop(s.fol, "L1").ok && s.fol.cp.f.L1.end);
});
T("上限：最多跟 maxFollow 位、最少 followMin、不能跟沒開的；淨值算進小錢包", G => {
  const s = world(G), K = G.NUM.casino.copy;
  G.casCopyLeadPut(s.lead, 2000000, D, s.house); G.casCopyLeadSet(s.lead, true, s.house, D);
  const snap = G.casCopySnap(s.lead, s.house, "帶單者", D);
  assert.ok(!G.casCopyFollow(s.fol, "L1", snap, { amt: K.followMin - 1 }, D).ok);
  for (let i = 0; i < K.maxFollow; i++) assert.ok(G.casCopyFollow(s.fol, "L" + i, snap, { amt: K.followMin }, D).ok);
  assert.ok(!G.casCopyFollow(s.fol, "LX", snap, { amt: K.followMin }, D).ok, "超過最多幾位");
  assert.ok(!G.casCopyFollow(s.fol, "LY", Object.assign({}, snap, { on: false }), { amt: K.followMin }, D).ok);
  const nw = G.casNetWorth(s.fol, s.house);
  assert.strictEqual(nw, G.casNetWorth(Object.assign({}, s.fol, { cp: null }), s.house) + K.followMin * K.maxFollow, "淨值算進跟單帳戶");
});
T("停損、抽成、結束都留提示給兩邊的錢包（排程跑的時候玩家不在）", G => {
  const s = world(G), next = "2026-12-07", src = fake(s.house.stk.px), notes = w => G.casStockTakeNotes(w).join("｜");
  G.casCopyLeadPut(s.lead, 2000000, D, s.house); G.casCopyLeadSet(s.lead, true, s.house, D);
  G.casStockBuyAmt(s.lead.cp.lead, s.house, A, 1000000, D, null);
  const snap = G.casCopySnap(s.lead, s.house, "帶單者", D);
  G.casCopyFollow(s.fol, "L1", snap, { amt: 1000000, stop: 30 }, D);
  const F = s.fol.cp.f.L1; G.casCopySync(F, snap, s.house, D, null, src, s.fol);
  assert.strictEqual(notes(s.fol), "", "平常的調整不吵人");
  setPx(s, 14000, 5000);
  G.casCopySettle(s.fol, "L1", s.lead, s.house, next, "跟單者");
  assert.ok(/帶單者.*抽成/.test(notes(s.fol)), "跟單者知道付了抽成");
  assert.ok(/跟單者.*收到.*抽成/.test(notes(s.lead)), "帶單者知道收到抽成");
  setPx(s, 1000, 5000);
  G.casCopySync(F, snap, s.house, next, null, src, s.fol);
  assert.ok(/停損/.test(notes(s.fol)), "停損有提示");
  G.casCopySync(F, snap, s.house, next, null, src, s.fol);
  assert.strictEqual(notes(s.fol), "", "停損只提示壹次");
  G.casCopySettle(s.fol, "L1", s.lead, s.house, next, "跟單者");
  assert.ok(/結束了/.test(notes(s.fol)), "結束、拿回多少");
});
console.log(`${pass} passed, ${fail} failed（跟單）`);
process.exit(fail ? 1 : 0);
