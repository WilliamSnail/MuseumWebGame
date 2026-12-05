// 跟單倍數（決定 0176，shared/casino/copy.js、shared/stock/lev.js 的 casLevClosePart）：node test/casino/copy_mult.test.cjs（npm test 也會跑）
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); G.NUM.casino.grants = []; G.NUM.casino.fxa.on = false; /* 本檔的假世界用籌碼價的美股測跟單機制本身；開關打開（美股改用美金）的跟單在 copy_fxa.test.cjs */ try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const D = "2026-11-30", A = "greeneye";
const fake = P => ({ now: id => ({ px: P[id], idx: 1, open: true, lag: null, stale: false }), path: () => [], close: () => null });
function world(G, pts = 100) {
  const house = G.casHouseFix(G.casHouseNew(), D).house; G.casStockHouseFix(house);
  house.stk.px[A] = 10000;
  const mk = () => { const w = G.casWalletFix(G.casWalletNew(), D); w.chips = 100000000; w.bond = Object.assign(w.bond || {}, { born: "2026-11-01" }); G.casLevFix(w, D); w.lev.cr.pts = pts; return w; };
  const s = { house, lead: mk(), fol: mk(), src: fake(house.stk.px) };
  G.casCopyLeadPut(s.lead, 2000000, D, house); G.casCopyLeadSet(s.lead, true, house, D);
  s.L = s.lead.cp.lead;
  s.snap = () => G.casCopySnap(s.lead, house, "帶單者", D);
  s.follow = (k, amt = 1000000) => { const r = G.casCopyFollow(s.fol, "L1", s.snap(), { amt, k, stop: 0 }, D); assert.ok(r.ok, r.reason); const F = s.fol.cp.f.L1; F.lev.cr.pts = pts; return F; };
  s.sync = F => G.casCopySync(F, s.snap(), house, D, null, s.src, s.fol);
  return s;
}
const total = (G, s) => G.casBookTotal(G.casBookSnap([s.lead, s.fol], s.house, 0, null));
const margins = F => F.lev.pos.reduce((a, p) => a + p.margin, 0);
const notionals = F => F.lev.pos.reduce((a, p) => a + p.notional, 0);

T("部分平倉：股數、保證金、名目、開倉費照比例分；帳不變；不到 1 股不動", G => {
  const s = world(G), w = s.fol, o = G.casLevOpen(w, s.house, { id: A, side: "long", lev: 3, margin: 900000, hold: true }, D, null, s.src);
  assert.ok(o.ok, o.reason);
  const p = w.lev.pos[0], before = Object.assign({}, p), t0 = total(G, s), r = G.casLevClosePart(w, s.house, p.no, 0.5, D, null, s.src);
  assert.ok(r.ok, r.reason);
  assert.strictEqual(w.lev.pos.length, 1);
  const q = Math.floor(before.qty / 2);
  assert.strictEqual(r.qty, q); assert.strictEqual(p.qty, before.qty - q);
  for (const k of ["margin", "notional", "fee"]) assert.ok(Math.abs(p[k] - before[k] * p.qty / before.qty) <= 1.01, k + " " + p[k]);
  assert.strictEqual(w.lev.hold, p.margin);
  assert.strictEqual(total(G, s), t0, "錢包＋池子總和不變");
  assert.strictEqual(G.casLevClosePart(w, s.house, p.no, 1 / (p.qty * 10), D, null, s.src).qty, 0);
});
T("倍數只能 1～maxMult；1 倍不多存欄位", G => {
  const s = world(G), max = G.NUM.casino.copy.maxMult;
  for (const k of [0, max + 1, "x"]) assert.ok(!G.casCopyFollow(s.fol, "L1", s.snap(), { amt: 100000, k }, D).ok, "擋 " + k);
  assert.ok(G.casCopyFollow(s.fol, "L1", s.snap(), { amt: 100000, k: 1 }, D).ok);
  assert.strictEqual(s.fol.cp.f.L1.k, undefined);
  assert.ok(G.casCopyFollow(s.fol, "L2", s.snap(), { amt: 100000, k: max }, D).ok);
  assert.strictEqual(s.fol.cp.f.L2.k, max);
});
T("帶單者的現股：開 k 倍留倉多單，保證金占比一樣；只有股價動不調整；賣一半平一半；賣光平光；帳不變", G => {
  const s = world(G);
  G.casStockBuyAmt(s.L, s.house, A, 1000000, D, null);
  const F = s.follow(3), t0 = total(G, s);
  s.sync(F);
  assert.strictEqual(F.lev.pos.length, 1); const p = F.lev.pos[0];
  assert.ok(p.hold && p.side === "long" && p.lev === 3);
  assert.strictEqual(G.stUnits(F.stk, A), 0, "不買現股");
  assert.ok(Math.abs(margins(F) / 1000000 - 0.5) < 0.01, "保證金占五成 " + margins(F));
  s.house.stk.px[A] = 11000; assert.ok(!s.sync(F).did, "只有股價動");
  s.house.stk.px[A] = 10000;
  const q0 = p.qty;
  G.casStockSellAmt(s.L, s.house, A, 500000, D, null); s.sync(F);
  assert.ok(F.lev.pos.length === 1 && Math.abs(F.lev.pos[0].qty / q0 - 0.5) < 0.02, "平一半 " + F.lev.pos[0].qty + "/" + q0);
  assert.ok(!s.sync(F).did, "沒再變就不動");
  G.casStockBuyAmt(s.L, s.house, A, 500000, D, null); s.sync(F);
  assert.ok(Math.abs(notionals(F) / 1000000 - 1.5) < 0.06, "買回來：曝險約 1.5 倍 " + notionals(F));
  G.casStockSellAmt(s.L, s.house, A, "max", D, null); s.sync(F);
  assert.strictEqual(F.lev.pos.length, 0); assert.deepStrictEqual(Object.keys(F.sp), []);
  assert.strictEqual(total(G, s), t0, "錢包＋池子總和不變");
});
T("信用不夠用自己能開的最高倍；留 nightReserve 晚的過夜費當現金", G => {
  const s = world(G, 0);
  G.casStockBuyAmt(s.L, s.house, A, 2000000, D, null);
  const F = s.follow(3); s.sync(F);
  const p = F.lev.pos[0];
  assert.strictEqual(p.lev, G.casLevMaxLev("us", 0));
  const night = p.margin * G.casLevNightPerMargin(A, "long", p.lev);
  assert.ok(F.chips >= night * G.NUM.casino.copy.nightReserve * 0.95, `現金 ${F.chips}，一晚 ${night}`);
});
T("帶單者的槓桿：做多乘倍數（超過上限用上限）、放空不乘", G => {
  const s = world(G);
  assert.ok(G.casLevOpen(s.L, s.house, { id: A, side: "long", lev: 2, margin: 200000 }, D, null, s.src).ok);
  assert.ok(G.casLevOpen(s.L, s.house, { id: A, side: "short", lev: 2, margin: 200000 }, D, null, s.src).ok);
  const F = s.follow(3); s.sync(F);
  const lv = side => F.lev.pos.find(p => p.side === side).lev;
  assert.strictEqual(lv("long"), Math.min(6, G.casLevMaxLev("us", G.casLevLevel(F))));
  assert.strictEqual(lv("short"), 2);
});
T("開不了（收盤了、主人欠錢）不記成跟到了，下次再試", G => {
  const s = world(G);
  G.casStockBuyAmt(s.L, s.house, A, 1000000, D, null);
  const F = s.follow(2);
  const shut = { now: id => ({ px: s.house.stk.px[id], idx: 1, open: false, lag: null, stale: false }), path: () => [], close: () => null };
  G.casCopySync(F, s.snap(), s.house, D, null, shut, s.fol);
  assert.strictEqual(F.lev.pos.length, 0); assert.ok(!F.sp[A], "沒記成跟到了");
  s.fol.chips = -1; s.sync(F); assert.strictEqual(F.lev.pos.length, 0, "主人錢包是負的");
  s.fol.chips = 0; s.sync(F); assert.strictEqual(F.lev.pos.length, 1, "下次就跟到");
});
T("加錢：帶單者沒買賣也把加的錢照比例投進去，只投一次", G => {
  const s = world(G);
  G.casStockBuyAmt(s.L, s.house, A, 1000000, D, null);
  const F = s.follow(2); s.sync(F);
  const m0 = margins(F);
  assert.ok(G.casCopyAdd(s.fol, "L1", 1000000).ok); s.sync(F);
  assert.ok(Math.abs(margins(F) / m0 - 2) < 0.05, "保證金約兩倍 " + margins(F) + "/" + m0);
  assert.ok(!s.sync(F).did);
});
T("平掉的（強平、停損）不補開；自己停止：全平、結束", G => {
  const s = world(G);
  G.casStockBuyAmt(s.L, s.house, A, 1000000, D, null);
  const F = s.follow(3); s.sync(F);
  assert.ok(G.casLevClose(F, s.house, F.lev.pos[0].no, D, null, s.src).ok);
  s.sync(F); assert.strictEqual(F.lev.pos.length, 0, "不補開");
  assert.ok(G.casCopyStop(s.fol, "L1").ok); assert.ok(s.sync(F).done);
});
T("帶單帳戶配股讓股數變多：快照的 u 不變（不當成買進）", G => {
  const s = world(G);
  G.casStockBuyAmt(s.L, s.house, A, 1000000, D, null);
  G.casCopyTouch(s.lead, s.house, D, null);
  const u0 = s.snap().u[A], own0 = G.stUnits(s.L.stk, A);
  s.house.stk.day = D;
  s.house.stk.div.ev = [{ key: "split|" + A + "|2026-12-01", id: A, kind: "split", ex: "2026-12-01", amt: 0, r: 2 }];
  s.house.stk.day = "2026-12-01";
  G.casCopyTouch(s.lead, s.house, "2026-12-01", null);
  assert.ok(G.stUnits(s.L.stk, A) > own0 * 1.5, "股數變多了 " + own0 + " → " + G.stUnits(s.L.stk, A));
  assert.ok(Math.abs(s.snap().u[A] - u0) <= 1, `${u0} → ${s.snap().u[A]}`);
});
T("付抽成現金不夠：部分平倉湊現金；抽成是搬", G => {
  const s = world(G), next = "2026-12-07";
  G.casStockBuyAmt(s.L, s.house, A, 2000000, D, null);
  const F = s.follow(2); s.sync(F);
  s.house.stk.px[A] = 12000; G.casLevSweep(F, s.house, D, null, s.src); const t0 = total(G, s), l0 = s.lead.chips;
  const r = G.casCopySettle(s.fol, "L1", s.lead, s.house, next, "跟單者");
  assert.ok(r.owe > 0, "現金不夠");
  G.casCopySync(F, s.snap(), s.house, next, null, s.src, s.fol);
  assert.ok(F.chips >= F.owe, `現金 ${F.chips} 欠 ${F.owe}`);
  G.casCopySettle(s.fol, "L1", s.lead, s.house, next, "跟單者");
  assert.strictEqual(F.owe, 0); assert.strictEqual(s.lead.chips, l0 + r.fee + r.owe);
  assert.strictEqual(total(G, s), t0);
});
console.log(`${pass} passed, ${fail} failed（跟單倍數）`);
process.exit(fail ? 1 : 0);
