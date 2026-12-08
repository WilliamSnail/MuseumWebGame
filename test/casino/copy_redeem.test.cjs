// 跟單部分贖回（帶單基金規劃 4.2，shared/casino/copy.js）：node test/casino/copy_redeem.test.cjs（npm test 也會跑）
// 先拿現金、不夠照比例賣；抽成當下結、最高水位和淨撥進照比例扣；剩太少改全部停止；休市等開盤；取消；籌碼守恆。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); G.NUM.casino.grants = []; G.NUM.casino.fxa.on = false; /* 籌碼價的假世界；美股改用美金的贖回在 copy_fxa.test.cjs */ try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const D = "2026-11-30", A = "greeneye", B = "redclaw";
const fake = P => ({ now: id => ({ px: P[id], idx: 1, open: true, lag: null, stale: false }), path: () => [], close: () => null });
function world(G, o) {
  const O = o || {}, house = G.casHouseFix(G.casHouseNew(), D).house; G.casStockHouseFix(house);
  house.stk.px[A] = 10000; house.stk.px[B] = 5000;
  const mk = () => { const w = G.casWalletFix(G.casWalletNew(), D); w.chips = 100000000; w.bond = Object.assign(w.bond || {}, { born: "2026-11-01" }); G.casLevFix(w, D); w.lev.cr.pts = 100; return w; };
  const s = { house, lead: mk(), fol: mk(), src: fake(house.stk.px) };
  G.casCopyLeadPut(s.lead, 2000000, D, house); G.casCopyLeadSet(s.lead, true, house, D);
  s.L = s.lead.cp.lead;
  if (O.spot !== 0) assert.ok(G.casStockBuyAmt(s.L, house, A, O.spot || 1600000, D, null).ok);
  s.snap = () => G.casCopySnap(s.lead, house, "帶單者", D);
  s.follow = more => { const r = G.casCopyFollow(s.fol, "L1", s.snap(), Object.assign({ amt: 1000000, stop: 0 }, more || {}), D); assert.ok(r.ok, r.reason); const F = s.fol.cp.f.L1; F.lev.cr.pts = 100; return F; };
  s.sync = (t = null) => G.casCopySync(s.fol.cp.f.L1, s.snap(), house, D, t, s.src, s.fol);
  s.settle = day => G.casCopySettle(s.fol, "L1", s.lead, house, day || D, "跟單者");
  s.eq = () => G.casCopyEquity(s.fol.cp.f.L1, house);
  s.total = () => G.casBookTotal(G.casBookSnap([s.lead, s.fol], house, 0, null));
  s.t0 = s.total();
  return s;
}
const near = (a, b, pct, what) => assert.ok(Math.abs(a - b) <= Math.abs(b) * pct / 100, what + " " + a + " vs " + b);
const stockShare = (G, s) => G.casStockWorth(s.house, A, G.stUnits(s.fol.cp.f.L1.stk, A)) / s.eq();

T("現金夠：不賣股票就付；錢到跟單者；剩下的照比例再調；帳不變", G => {
  const s = world(G, { spot: 400000 }), F = s.follow(); s.sync();
  const u = G.stUnits(F.stk, A), w = s.fol.chips, eq = s.eq();
  const r = G.casCopyRedeem(s.fol, "L1", 300000, s.house); assert.ok(r.ok && !r.full, r.reason);
  assert.strictEqual(F.rd.stk.length, 0);
  s.sync(); assert.ok(F.rd.ready && G.casCopySettleDue(F, D));
  const z = s.settle();
  assert.strictEqual(z.redeemed, 300000); assert.strictEqual(s.fol.chips, w + 300000); assert.ok(!F.rd);
  near(s.eq(), eq - 300000, 0.1, "剩下的市值");
  assert.ok(G.stUnits(F.stk, A) <= u);
  s.sync(); near(stockShare(G, s), s.snap().spot[A], 3, "比例回到跟帶單者一樣");
  assert.strictEqual(s.total(), s.t0);
});
T("現金不夠：照比例賣現股再付；大約拿到申請的金額；比例不變", G => {
  const s = world(G), F = s.follow(); s.sync();
  const w = s.fol.chips, share = stockShare(G, s);
  assert.ok(G.casCopyRedeem(s.fol, "L1", 600000, s.house).ok);
  assert.strictEqual(F.rd.stk.join(), A);
  s.sync(); assert.ok(F.rd.ready, JSON.stringify(F.rd));
  const z = s.settle();
  near(z.redeemed, 600000, 1, "拿到的"); assert.strictEqual(s.fol.chips, w + z.redeemed);
  s.sync(); near(stockShare(G, s), share, 4, "比例");
  assert.strictEqual(s.total(), s.t0);
});
T("抽成當下結：只抽贖回那部分的獲利；最高水位、淨撥進照比例扣；之後每週抽成不重抽", G => {
  const s = world(G), K = G.NUM.casino.copy, F = s.follow(); s.sync();
  s.house.stk.px[A] = 15000; // 帳戶賺
  const net = s.eq(), gain = net - F.hwm, w = s.fol.chips, l = s.lead.chips, hwm = F.hwm, put = F.put;
  assert.ok(gain > 100000);
  assert.ok(G.casCopyRedeem(s.fol, "L1", Math.floor(net / 2), s.house).ok);
  s.sync(); const z = s.settle(), pay = z.redeemed + z.fee, p = pay / net;
  near(z.fee, gain * p * K.feePct / 100, 2, "抽成");
  assert.strictEqual(s.lead.chips, l + z.fee); assert.strictEqual(s.lead.cp.earn, z.fee); assert.strictEqual(s.fol.chips, w + z.redeemed);
  near(F.hwm, hwm * (1 - p), 1, "最高水位"); near(F.put, put * (1 - p), 1, "淨撥進");
  assert.strictEqual(s.total(), s.t0);
  // 全部抽成 ＝ 贖回那部分 ＋ 週結剩下那部分，加起來等於整筆獲利的一成
  const wk = s.settle("2026-12-07");
  near(z.fee + wk.fee + wk.owe, gain * K.feePct / 100, 2, "一半一半加起來不多不少");
  assert.strictEqual(s.settle("2026-12-14").fee, 0);
});
T("贖回再加回去：抽成不會變少", G => {
  const s = world(G), K = G.NUM.casino.copy, F = s.follow(); s.sync();
  s.house.stk.px[A] = 15000;
  const gain = s.eq() - F.hwm;
  let paid = 0;
  for (let i = 0; i < 4; i++) {
    const r = G.casCopyRedeem(s.fol, "L1", Math.floor(s.eq() / 2), s.house); assert.ok(r.ok, r.reason);
    s.sync(); const z = s.settle(); paid += z.fee;
    assert.ok(G.casCopyAdd(s.fol, "L1", z.redeemed).ok); s.sync();
  }
  const wk = s.settle("2026-12-07"); paid += wk.fee + wk.owe;
  assert.ok(paid >= gain * K.feePct / 100 * 0.97, "抽到 " + paid + " 應該約 " + gain * K.feePct / 100);
  assert.strictEqual(s.total(), s.t0);
});
T("賠的時候贖回：不抽；最高水位照比例，之後還是要賺回來才抽", G => {
  const s = world(G), F = s.follow(); s.sync();
  s.house.stk.px[A] = 8000;
  const net = s.eq();
  assert.ok(G.casCopyRedeem(s.fol, "L1", Math.floor(net / 2), s.house).ok); s.sync();
  const z = s.settle(); assert.strictEqual(z.fee, 0);
  assert.ok(F.hwm > s.eq(), "最高水位還在上面 " + F.hwm + " " + s.eq());
  assert.strictEqual(s.settle("2026-12-07").fee, 0);
});
T("剩下低於最少跟單金額：全部停止；金額太小、超過市值、贖回中再贖回和加錢：擋", G => {
  const s = world(G), K = G.NUM.casino.copy, F = s.follow(); s.sync();
  assert.ok(!G.casCopyRedeem(s.fol, "L1", K.minTrade - 1, s.house).ok);
  assert.ok(!G.casCopyRedeem(s.fol, "L1", s.eq() + 1, s.house).ok);
  assert.ok(!G.casCopyRedeem(s.fol, "LX", 100000, s.house).ok);
  assert.ok(G.casCopyRedeem(s.fol, "L1", 100000, s.house).ok);
  assert.ok(!G.casCopyRedeem(s.fol, "L1", 100000, s.house).ok);
  assert.ok(!G.casCopyAdd(s.fol, "L1", 100000).ok);
  assert.ok(G.casCopyRedeemCancel(s.fol, "L1").ok && !F.rd);
  assert.ok(!G.casCopyRedeemCancel(s.fol, "L1").ok);
  const r = G.casCopyRedeem(s.fol, "L1", s.eq() - K.followMin + 1, s.house);
  assert.ok(r.ok && r.full && F.end && !F.rd);
  assert.ok(s.sync().done); s.settle(); assert.ok(!s.fol.cp.f.L1);
  assert.strictEqual(s.total(), s.t0);
});
T("休市：不賣、不付，等開盤；贖回中不拿那筆錢去買；開盤後付", G => {
  const s = world(G), F = s.follow(); s.sync();
  const mk = G.stockIsTw(A) ? "tw" : "us", u = G.stUnits(F.stk, A), w = s.fol.chips;
  s.house.stk[mk] = Object.assign(s.house.stk[mk] || {}, { day: D, st: "closed" });
  assert.ok(G.casCopyRedeem(s.fol, "L1", 600000, s.house).ok);
  for (let i = 0; i < 3; i++) s.sync(1000);
  assert.ok(F.rd && !F.rd.ready && !G.casCopySettleDue(F, D)); assert.strictEqual(G.stUnits(F.stk, A), u); assert.strictEqual(s.fol.chips, w);
  const v = G.casCopyView(s.fol, s.house).follows[0];
  assert.strictEqual(JSON.stringify(v.rd), JSON.stringify({ amt: 600000, left: [A] })); assert.ok(v.redeemMax <= v.net);
  s.house.stk[mk].st = "open"; s.house.stk[mk].stale = {};
  s.sync(1000); assert.ok(F.rd.ready); near(s.settle().redeemed, 600000, 1, "拿到的");
  assert.strictEqual(s.total(), s.t0);
});
T("k 倍：部分平倉照比例，付錢；單號對照不變；帳不變", G => {
  const s = world(G), F = s.follow({ k: 3 }); s.sync();
  assert.strictEqual(F.lev.pos.length, 1);
  const q = F.lev.pos[0].qty, nos = F.sp[A].nos.slice(), w = s.fol.chips, net = s.eq(), amt = Math.floor(net / 2);
  const r = G.casCopyRedeem(s.fol, "L1", amt, s.house); assert.ok(r.ok, r.reason);
  s.sync(); assert.ok(F.rd.ready, JSON.stringify(F.rd));
  const z = s.settle(); near(z.redeemed, amt, 3, "拿到的"); assert.strictEqual(s.fol.chips, w + z.redeemed);
  if (F.lev.pos[0].qty < q) assert.strictEqual(F.lev.pos[0].no, nos[0]);
  s.sync(); assert.strictEqual(F.lev.pos.length, 1, "不補開");
  assert.strictEqual(s.total(), s.t0);
});
T("槓桿跟單（帶單者開槓桿）：部分平倉，帶單者平了剩下的照樣平", G => {
  const s = world(G, { spot: 0 });
  const o = G.casLevOpen(s.L, s.house, { id: A, side: "long", lev: 2, margin: 1500000 }, D, null, s.src); assert.ok(o.ok, o.reason);
  const F = s.follow(); s.sync(); const q = F.lev.pos[0].qty;
  assert.ok(G.casCopyRedeem(s.fol, "L1", 600000, s.house).ok); s.sync(); assert.ok(F.rd.ready);
  assert.ok(F.lev.pos[0].qty < q);
  s.settle(); s.sync(); assert.strictEqual(F.lev.pos.length, 1);
  assert.ok(G.casLevClose(s.L, s.house, o.pos.no, D, null, s.src).ok); s.sync(); assert.strictEqual(F.lev.pos.length, 0);
  assert.strictEqual(s.total(), s.t0);
});
T("贖回中碰到停損或帶單者關掉：併成全部停止；帶單者錢包不見了：不抽", G => {
  const s = world(G), F = s.follow({ stop: 20 }); s.sync();
  assert.ok(G.casCopyRedeem(s.fol, "L1", 600000, s.house).ok);
  s.house.stk.px[A] = 5000; const r = s.sync(); assert.ok(F.end && !F.rd && r.done);
  const s2 = world(G), F2 = s2.follow(); s2.sync(); s2.house.stk.px[A] = 15000;
  assert.ok(G.casCopyRedeem(s2.fol, "L1", 600000, s2.house).ok); s2.sync();
  const w = s2.fol.chips, z = G.casCopySettle(s2.fol, "L1", null, s2.house, D, "跟單者");
  assert.strictEqual(z.fee, 0); assert.strictEqual(s2.fol.chips, w + z.redeemed); assert.ok(F2.hwm > 0);
});
T("淨值線：開帳 100；全部拿光再放回來從頭算", G => {
  const s = world(G, { spot: 1000000 });
  G.casCopyLeadMark(s.lead, s.house, D); s.house.stk.px[A] = 20000;
  let snap = G.casCopySnap(s.lead, s.house, "帶單者", "2026-12-01");
  assert.strictEqual(snap.since, D); assert.strictEqual(snap.nav.length, 2); near(snap.nav[1].v, 150, 1, "淨值");
  assert.ok(G.casStockSellAmt(s.L, s.house, A, "max", D, null).ok);
  assert.ok(G.casCopyLeadTake(s.lead, s.L.chips, D, s.house).ok);
  assert.ok(G.casCopyLeadPut(s.lead, 2000000, "2026-12-02", s.house).ok);
  snap = G.casCopySnap(s.lead, s.house, "帶單者", "2026-12-02");
  assert.strictEqual(snap.since, "2026-12-02"); assert.ok(snap.nav.every(e => e.d >= "2026-12-02"), JSON.stringify(snap.nav));
});
T("等的時候跌到付完剩不多：改全部停止，獲利照樣抽", G => {
  const s = world(G), K = G.NUM.casino.copy, F = s.follow(); s.sync();
  s.house.stk.px[A] = 15000;
  assert.ok(G.casCopyRedeem(s.fol, "L1", s.eq() - K.followMin - 1000, s.house).ok); s.sync(); assert.ok(F.rd && F.rd.ready);
  F.hwm = 100000; s.house.stk.px[A] = 3000; // 付之前剩下的股票大跌
  const l = s.lead.chips, gain = s.eq() - F.hwm;
  const a = s.settle("2026-11-30"); assert.ok(F.end || !s.fol.cp.f.L1, "改成全部停止");
  if (s.fol.cp.f.L1) { s.sync(); s.settle(); }
  assert.ok(!s.fol.cp.f.L1); near(s.lead.chips - l, gain * K.feePct / 100, 2, "抽成");
  assert.strictEqual(s.total(), s.t0);
});
T("公開快照直接寫進 Firestore：裡面不能陣列包陣列（12-06 正式站帶單者每個動作都失敗）", G => {
  const s = world(G, { spot: 1000000 }); assert.ok(G.casLevOpen(s.L, s.house, { id: A, side: "long", lev: 2, margin: 100000 }, D, null, s.src).ok); G.casCopyLeadMark(s.lead, s.house, D);
  const walk = (v, path, inArr) => { if (Array.isArray(v)) { assert.ok(!inArr, "陣列包陣列：" + path); v.forEach((x, i) => walk(x, path + "." + i, true)); } else if (v && typeof v === "object") for (const k of Object.keys(v)) walk(v[k], path + "." + k, false); else assert.ok(v !== undefined, "undefined：" + path); };
  walk(JSON.parse(JSON.stringify(s.snap())), "snap", false); walk(s.snap(), "snap", false);
});
console.log(`${pass} passed, ${fail} failed（跟單部分贖回）`);
process.exit(fail ? 1 : 0);
