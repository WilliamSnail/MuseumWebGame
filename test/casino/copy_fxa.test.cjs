// 跟單的小錢包碰到美股改用美金（決定 0169、0177）：node test/casino/copy_fxa.test.cjs（npm test 也會跑）
// 帶單買賣美股、跟單同步、停止跟單時還有排著的單、停損不誤觸、抽成不重賣、配息換回籌碼、帶單帳戶的付法固定；籌碼守恆、外幣帳守恆。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn, off) => { const G = load(); G.NUM.casino.grants = []; G.NUM.casino.fxa.on = !off; G.NUM.casino.copy.on = true; try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 5).join("\n    ")); } };
const D = "2026-12-04"; // 週五，冬令
const ID = "greeneye", ID2 = "redclaw", RATE = 32;
const Q = r => ({ USDTWD: r, USDJPY: 160.0, EURUSD: 1.08 });

// 開著的世界：美股和匯率一分鐘一分鐘餵；一位帶單者、一位跟單者
function world(G) {
  const house = G.casHouseFix(G.casHouseNew(), D).house, H = G.casStockHouseFix(house);
  G.casStockRoll(house, D, {});
  for (const id of G.US_IDS) { H.peg.dir[id] = G.NUM.casino.stock.peg.us; H.px[id] = 100; H.prev[id] = 100; H.hist[D][id] = 100; }
  house.world = 1e11; house.bankroll = 1e9; house.budget = 1e9;
  const us = { day: D, openIdx: 0, closed: false, ser: {}, prevReal: {}, R: {}, stale: {}, lag: {}, days: {}, fx: 31 };
  for (const id of G.US_IDS) { us.ser[id] = []; us.prevReal[id] = 100; }
  const s = { G, house, us, fx: null, k: -1, price: {} };
  s.t = () => G.usOpenMs(D) + s.k * 60000 + 1000;
  s.go = (k, px) => {
    Object.assign(s.price, px || {});
    while (s.k < k) {
      s.k++;
      for (const id of G.US_IDS) us.ser[id][s.k] = (s.price[id] || 100) / 100;
      const ms = s.t();
      s.fx = G.fxDocTick(s.fx, G.fxFromQuotes(Q(RATE), { t: { USDTWD: ms, USDJPY: ms, EURUSD: ms } }), ms);
    }
    G.casFxApply(house, s.fx);
    G.casStockUsApply(house, us, D, s.t());
  };
  s.go(2);
  const mk = () => { const w = G.casWalletFix(G.casWalletNew(), D); w.chips = 100000000; w.bond = Object.assign(w.bond || {}, { born: "2026-01-01" }); return w; };
  s.lead = mk(); s.fol = mk();
  s.all = () => [s.lead, s.fol].flatMap(w => [w].concat(G.casCopySubs(w)));
  s.total = () => G.casBookTotal(G.casBookSnap([s.lead, s.fol], house, 0, null));
  s.t0 = s.total();
  // 帳：籌碼總和不變；外幣：所有錢包（含小錢包）手上的 ＝ 莊家的流水；小錢包不留美金
  s.books = () => {
    assert.strictEqual(s.total(), s.t0, "籌碼總和變了");
    const have = s.all().reduce((a, w) => a + G.fxaOwned(w, "USD"), 0), led = Object.values(G.casFxaHouseFix(house).led.USD).reduce((a, b) => a + b, 0);
    assert.strictEqual(have, led, "外幣帳對不上：持有 " + have + "、流水 " + led);
    for (const w of [s.lead, s.fol]) for (const x of G.casCopySubs(w)) assert.strictEqual(G.casFxaFix(x).bal.USD, 0, "小錢包留著美金");
  };
  s.touch = w => G.casCopyTouch(w, house, D, s.t());
  s.openLead = amt => { assert.ok(G.casCopyLeadPut(s.lead, amt || 20000000, D, house).ok); assert.ok(G.casCopyLeadSet(s.lead, true, house, D).ok); return s.lead.cp.lead; };
  s.snap = () => G.casCopySnap(s.lead, house, "帶單者", D);
  s.follow = (amt, more) => { const r = G.casCopyFollow(s.fol, "L1", s.snap(), Object.assign({ amt: amt || 10000000, stop: 0 }, more || {}), D); assert.ok(r.ok, r.reason); return s.fol.cp.f.L1; };
  s.sync = () => { s.touch(s.fol); return G.casCopySync(s.fol.cp.f.L1, s.snap(), house, D, s.t(), undefined, s.fol); };
  // 帶單者花 amt 籌碼買美股，等成交
  s.leadHas = (id, amt) => { const r = G.casCopyLeadStock(s.lead, house, "buyAmt", { id, amt }, D, s.t()); assert.ok(r.ok && r.queued, r.reason); s.go(s.k + 2); s.touch(s.lead); assert.ok(G.stUnits(s.lead.cp.lead.stk, id) > 0, "帶單者沒買到"); };
  return s;
}
const near = (a, b, pct, what) => assert.ok(Math.abs(a - b) <= Math.abs(b) * pct / 100, what + " " + a + " vs " + b);

T("帶單買賣美股：固定用籌碼付、賣了換回籌碼（畫面送什麼都不看）；碰到帳戶就成交；市值一直算得到", G => {
  const s = world(G), L = s.openLead(), eq0 = G.casCopyEquity(L, s.house), ver = L.ver;
  const r = G.casCopyLeadStock(s.lead, s.house, "buyAmt", { id: ID, amt: 5000000, pay: "usd" }, D, s.t());
  assert.ok(r.ok && r.queued, r.reason);
  assert.strictEqual(G.casCopyEquity(L, s.house), eq0, "排著的籌碼也是帳戶的");
  assert.strictEqual(G.casCopyHeld(s.lead), L.chips + L.fxa.holdTwd);
  assert.ok(s.snap().fx, "有排著的單：排程要每分鐘碰");
  const rest = L.chips;
  assert.ok(G.casCopyLeadTake(s.lead, rest, D, s.house).ok);
  assert.ok(L.on && L.units > 0, "現金拿光、錢還在換匯：不能當作全部拿光");
  assert.ok(G.casCopyLeadPut(s.lead, rest, D, s.house).ok);
  s.books();
  s.go(4); s.touch(s.lead);
  assert.ok(G.stUnits(L.stk, ID) > 0, "成交了"); assert.strictEqual(L.fxa.q.length, 0); assert.ok(L.ver > ver, "成交：快照要變");
  assert.ok(s.lead.stk.notes.some(x => x.startsWith("帶單帳戶：買進")), "帶單者收得到成交的話");
  near(G.casCopyEquity(L, s.house), eq0, 1, "成交後市值");
  assert.ok(s.snap().spot[ID] > 0.2 && s.snap().spot[ID] < 0.3, "快照比例照籌碼算 " + s.snap().spot[ID]);
  s.books();
  const eq1 = G.casCopyEquity(L, s.house), sell = G.casCopyLeadStock(s.lead, s.house, "sell", { id: ID, n: "max", back: false }, D, s.t());
  assert.ok(sell.ok && sell.queued, sell.reason);
  near(G.casCopyEquity(L, s.house), eq1, 1, "排著換回來的美金也算");
  s.go(6); s.touch(s.lead);
  assert.strictEqual(L.fxa.q.length, 0); assert.strictEqual(L.stk.own[ID] || 0, 0);
  near(L.chips, eq1, 1, "換回籌碼");
  s.books();
});

T("跟單同步美股：排著的算持股，不重買；成交後比例對；帶單賣一半就跟著賣", G => {
  const s = world(G); s.openLead(); s.leadHas(ID, 10000000);
  const F = s.follow(), a = s.sync();
  assert.ok(a.did); assert.strictEqual(F.fxa.q.length, 1); assert.ok(G.casCopyWaiting(s.fol));
  const b = s.sync();
  assert.ok(!b.did && F.fxa.q.length === 1, "排著的不要再買一次");
  s.books();
  s.go(s.k + 2); const c = s.sync();
  assert.ok(!c.did && !G.casCopyWaiting(s.fol), "成交了、比例對了");
  assert.ok(!((s.fol.stk && s.fol.stk.notes) || []).some(x => x.includes("買進")), "跟單照著買成功的不用一筆一筆講");
  near(G.casStockWorth(s.house, ID, G.stUnits(F.stk, ID)) / G.casCopyEquity(F, s.house), s.snap().spot[ID], 3, "比例");
  s.books();
  assert.ok(G.casCopyLeadStock(s.lead, s.house, "sellAmt", { id: ID, amt: "150000" }, D, s.t()).ok); // 金額是美元
  s.go(s.k + 2); s.touch(s.lead);
  const before = G.stUnits(F.stk, ID); s.sync();
  assert.ok(G.stUnits(F.stk, ID) < before, "跟著賣");
  s.go(s.k + 2); s.sync();
  near(G.casStockWorth(s.house, ID, G.stUnits(F.stk, ID)) / G.casCopyEquity(F, s.house), s.snap().spot[ID] || 0, 5, "賣完的比例");
  s.books();
});

T("停損不誤觸：排著的籌碼、排著換回來的美金、美股照籌碼算；真的跌下去才停", G => {
  const s = world(G); s.openLead(); s.leadHas(ID, 16000000);
  const F = s.follow(10000000, { stop: 20 });
  for (let i = 0; i < 5; i++) { s.sync(); assert.ok(!F.end, "第 " + i + " 分鐘誤觸停損 " + G.casCopyEquity(F, s.house)); s.go(s.k + 1); }
  near(G.casCopyEquity(F, s.house), 10000000, 2, "市值");
  s.books();
  s.go(s.k + 2, { [ID]: 60 }); s.sync();
  assert.ok(F.end, "跌了四成、八成部位：停損");
  assert.ok(F.fxa.q.some(q => q.k === "sellBack"));
});

T("停止跟單時還有排著的單：不會刪帳戶、錢不會消失；全部換回來才結束", G => {
  const s = world(G); s.openLead(); s.leadHas(ID, 10000000);
  const chips0 = s.fol.chips, F = s.follow();
  s.sync(); assert.ok(F.fxa.q.length === 1, "買單排著");
  assert.ok(G.casCopyStop(s.fol, "L1").ok);
  const a = s.sync();
  assert.ok(!a.done, "買單還在排");
  assert.ok(G.casCopySettle(s.fol, "L1", s.lead, s.house, D, "跟單者").ok && s.fol.cp.f.L1, "不能刪");
  s.books();
  s.go(s.k + 2); const b = s.sync(); // 買到了，馬上賣
  assert.ok(!b.done && F.fxa.q.some(q => q.k === "sellBack"), "賣掉的美金在排");
  assert.ok(!G.casCopySettleDue(F, D) || F.owe > 0);
  G.casCopySettle(s.fol, "L1", s.lead, s.house, D, "跟單者"); assert.ok(s.fol.cp.f.L1, "美金還沒換回來不能刪");
  s.books();
  s.go(s.k + 2); const c = s.sync();
  assert.ok(c.done && G.casCopySettleDue(F, D));
  const r = G.casCopySettle(s.fol, "L1", s.lead, s.house, D, "跟單者");
  assert.ok(r.back > 0 && !s.fol.cp.f.L1);
  assert.strictEqual(s.fol.chips, chips0 - 10000000 + r.back);
  near(r.back, 10000000, 2, "拿回的");
  s.books();
});

T("抽成：現金不夠賣美股湊，排著換回來的不要重賣", G => {
  const s = world(G); s.openLead(); s.leadHas(ID, 19900000);
  const F = s.follow(); s.sync(); s.go(s.k + 2); s.sync();
  F.owe = 2000000;
  const u0 = G.stUnits(F.stk, ID); s.sync();
  const u1 = G.stUnits(F.stk, ID), n = F.fxa.q.filter(q => q.k === "sellBack").length;
  assert.ok(u1 < u0 && n >= 1);
  s.sync();
  assert.strictEqual(G.stUnits(F.stk, ID), u1, "排著的算進去，不再賣");
  s.go(s.k + 2); s.sync();
  assert.ok(F.chips >= F.owe * 0.99, "湊到了 " + F.chips);
  s.books();
});

T("小錢包的美股配息：排換回籌碼，碰到帳戶就成交，不留美金", G => {
  const s = world(G), L = s.openLead(); s.leadHas(ID, 10000000);
  const H = s.house.stk;
  G.casStockSetDiv(s.house, { ev: [{ id: ID, kind: "div", ex: D, amt: 5 }] });
  assert.ok(H.div.ev.length === 1);
  L.stk.dv = { done: {}, start: { [D]: { [ID]: L.stk.own[ID] } }, last: D };
  const chips = L.chips; s.touch(s.lead);
  assert.ok(L.fxa.q.some(q => q.k === "sellBack" && q.div), "股利排著");
  s.books();
  s.go(s.k + 2); s.touch(s.lead);
  assert.ok(L.chips > chips && L.fxa.q.length === 0);
  s.books();
});

T("小錢包裡萬一有美金：下一次碰到就排換回籌碼", G => {
  const s = world(G), L = s.openLead();
  const chips = G.fxaChips(10000, RATE);
  G.casWorldIn(L, s.house, "fxaIn", chips); G.fxaGet(L, s.house, "USD", 10000, "swapIn", chips);
  s.touch(s.lead);
  assert.strictEqual(G.casFxaFix(L).bal.USD, 0); assert.strictEqual(L.fxa.q.length, 1);
  s.go(s.k + 2); s.touch(s.lead);
  assert.strictEqual(L.fxa.q.length, 0); s.books();
});

T("美股槓桿：帶單開倉用籌碼保證金（畫面送 pay 也一樣）、平倉不換匯；跟單跟得上", G => {
  const s = world(G), L = s.openLead();
  G.casLevFix(s.lead, D); s.lead.lev.cr.pts = 100; s.touch(s.lead);
  const r = G.casCopyLeadOpen(s.lead, s.house, { id: ID, side: "long", lev: 2, margin: 4000000, pay: "usd", back: true, hold: true }, D, s.t());
  assert.ok(r.ok && !r.queued, r.reason);
  assert.ok(L.lev.pos[0].cur !== "USD" && L.lev.pos[0].fxcv);
  assert.deepStrictEqual(Object.keys(G.casCopyLeadArgs({ id: ID, pay: "usd", back: true, free: true })), ["id"]);
  s.books();
  const F = s.follow(); s.sync();
  assert.strictEqual(F.lev.pos.length, 1);
  near(F.lev.pos[0].margin / 10000000, s.snap().lev[0].f, 3, "保證金比例");
  s.go(s.k + 20);
  assert.ok(G.casLevClose(L, s.house, r.pos.no, D, s.t()).ok);
  assert.strictEqual((L.fxa && L.fxa.q.length) || 0, 0);
  s.sync(); assert.strictEqual(F.lev.pos.length, 0);
  s.books();
});

T("跟單倍數 2 倍跟帶單的美股現股：用籌碼保證金開槓桿，不誤觸停損", G => {
  const s = world(G); s.openLead(); s.leadHas(ID, 6000000); G.casLevFix(s.fol, D); s.fol.lev.cr.pts = 100;
  const F = s.follow(10000000, { k: 2, stop: 30 }); s.sync();
  assert.strictEqual(F.lev.pos.length, 1); assert.ok(!F.end);
  s.books();
  assert.ok(G.casCopyLeadStock(s.lead, s.house, "sell", { id: ID, n: "max" }, D, s.t()).ok);
  s.go(s.k + 20); s.touch(s.lead); s.sync();
  assert.strictEqual(F.lev.pos.length, 0);
  s.books();
});

// ---------- 跟單倍數（決定 0176）在開關打開下 ----------
// 跟單者信用拉滿、跟 k 倍
const followK = (G, s, k, amt) => { G.casLevFix(s.fol, D); s.fol.lev.cr.pts = 100; const F = s.follow(amt || 10000000, { k, stop: 0 }); F.lev.cr.pts = 100; return F; };
const margins = F => F.lev.pos.reduce((a, p) => a + p.margin, 0);
const qtys = F => F.lev.pos.reduce((a, p) => a + p.qty, 0);
// 帶單者照美元金額賣（"max" 全賣），等換匯成交
const sellLead = (G, s, amt) => { const r = G.casCopyLeadStock(s.lead, s.house, "sellAmt", { id: ID, amt }, D, s.t()); assert.ok(r.ok, r.reason); s.go(s.k + 2); s.touch(s.lead); };

T("k 倍：保證金占比照帶單者；只有股價動不調整；賣一半平一半；賣光平光；帳不變", G => {
  const s = world(G); s.openLead(); s.leadHas(ID, 10000000);
  const F = followK(G, s, 3); s.sync();
  assert.strictEqual(F.lev.pos.length, 1); const p = F.lev.pos[0];
  assert.ok(p.hold && p.side === "long" && p.lev === 3 && p.cur !== "USD" && p.fxcv > 0);
  assert.strictEqual(G.stUnits(F.stk, ID), 0, "不買現股"); assert.strictEqual(F.fxa ? F.fxa.q.length : 0, 0, "不換匯");
  near(margins(F) / 10000000, s.snap().spot[ID], 3, "保證金占比");
  s.go(s.k + 3, { [ID]: 104 }); assert.ok(!s.sync().did, "只有股價動");
  const q0 = qtys(F), half = Math.floor(G.stUnitsValue(104 * 100, G.stUnits(s.lead.cp.lead.stk, ID)) / 200);
  sellLead(G, s, String(half)); s.sync();
  near(qtys(F) / q0, 0.5, 4, "平一半");
  assert.ok(!s.sync().did, "沒再變就不動");
  sellLead(G, s, "max"); s.sync();
  assert.strictEqual(F.lev.pos.length, 0); assert.deepStrictEqual(Object.keys(F.sp), []);
  s.books();
});

T("k 倍：加錢只投一次；平掉的不補開；信用不夠用自己能開的最高倍、留過夜費", G => {
  const s = world(G); s.openLead(); s.leadHas(ID, 10000000);
  const F = followK(G, s, 2); s.sync();
  const m0 = margins(F);
  assert.ok(G.casCopyAdd(s.fol, "L1", 10000000).ok); s.sync();
  near(margins(F) / m0, 2, 5, "保證金約兩倍");
  assert.ok(!s.sync().did);
  for (const p of F.lev.pos.slice()) assert.ok(G.casLevClose(F, s.house, p.no, D, s.t()).ok);
  s.sync(); assert.strictEqual(F.lev.pos.length, 0, "不補開");
  s.books();
  const s2 = world(G); s2.openLead(); s2.leadHas(ID, 19000000);
  const F2 = s2.follow(10000000, { k: 3 }); s2.sync();
  assert.strictEqual(F2.lev.pos.length, 1);
  assert.strictEqual(F2.lev.pos[0].lev, Math.min(3, G.casLevMaxLev("us", G.casLevLevel(F2))));
  const night = F2.lev.pos[0].margin * G.casLevNightPerMargin(ID, "long", F2.lev.pos[0].lev);
  assert.ok(F2.chips >= night * G.NUM.casino.copy.nightReserve * 0.95, "留過夜費 " + F2.chips + " " + night);
  s2.books();
});

T("k 倍：帶單者的美股槓桿做多乘倍數、放空不乘", G => {
  const s = world(G); s.openLead(); G.casLevFix(s.lead, D); s.lead.lev.cr.pts = 100; s.touch(s.lead);
  for (const side of ["long", "short"]) { const r = G.casCopyLeadOpen(s.lead, s.house, { id: ID, side, lev: 2, margin: 2000000 }, D, s.t()); assert.ok(r.ok, r.reason); }
  const F = followK(G, s, 3); s.sync();
  const lv = side => F.lev.pos.find(p => p.side === side).lev;
  assert.strictEqual(lv("long"), Math.min(6, G.casLevMaxLev("us", G.casLevLevel(F))));
  assert.strictEqual(lv("short"), 2);
  s.books();
});

T("k 倍：付抽成現金不夠就部分平倉湊現金；抽成是搬", G => {
  const s = world(G); s.openLead(); s.leadHas(ID, 19900000);
  const F = followK(G, s, 2); s.sync();
  s.go(s.k + 3, { [ID]: 112 }); G.casLevSweep(F, s.house, D, s.t());
  const l0 = s.lead.chips, r = G.casCopySettle(s.fol, "L1", s.lead, s.house, "2026-12-11", "跟單者");
  assert.ok(r.owe > 0, "現金不夠 " + JSON.stringify(r));
  const q0 = qtys(F); s.sync();
  assert.ok(qtys(F) < q0 && F.chips >= F.owe, "現金 " + F.chips + " 欠 " + F.owe);
  G.casCopySettle(s.fol, "L1", s.lead, s.house, "2026-12-11", "跟單者");
  assert.strictEqual(F.owe, 0); assert.strictEqual(s.lead.chips, l0 + r.fee + r.owe);
  s.books();
});

T("k 倍：帶單者的美股分割不當成買賣；帶單者的股數、跟單者的槓桿股數照著換", G => {
  const s = world(G), L = s.openLead(); s.leadHas(ID, 10000000);
  const F = followK(G, s, 2); s.sync();
  const u0 = s.snap().u[ID], own0 = G.stUnits(L.stk, ID), q0 = qtys(F), eq0 = G.casCopyEquity(F, s.house);
  G.casStockSetDiv(s.house, { ev: [{ id: ID, kind: "split", ex: D, amt: 0, r: 2 }] });
  assert.strictEqual(s.house.stk.div.ev.length, 1);
  L.stk.dv = { done: {}, start: { [D]: { [ID]: L.stk.own[ID] } }, last: D };
  F.lev.pos[0].cd = "2026-12-03"; // 部位是除權前一天就留著的
  s.go(s.k + 1, { [ID]: 50 }); s.touch(s.lead);
  near(G.stUnits(L.stk, ID), own0 * 2, 0.1, "股數兩倍");
  assert.ok(Math.abs(s.snap().u[ID] - u0) <= 1, "快照股數不變 " + u0 + " → " + s.snap().u[ID]);
  s.sync();
  near(G.casCopyEquity(F, s.house), eq0, 1.5, "跟單者市值不變");
  near(qtys(F), q0 * 2, 1, "跟單者槓桿股數照分割換");
  assert.strictEqual(F.lev.pos.length, 1, "沒有多開、沒有平掉");
  s.books();
});

T("開關關著：帶單帳戶的美股照舊用籌碼馬上成交，沒有外資帳戶", G => {
  const s = world(G), L = s.openLead(); s.house.stk.px[ID] = 3200;
  const r = G.casCopyLeadStock(s.lead, s.house, "buyAmt", { id: ID, amt: 5000000 }, D, s.t());
  assert.ok(r.ok && !r.queued, r.reason);
  s.touch(s.lead);
  assert.ok(!L.fxa && !G.casCopyWaiting(s.lead));
  const x = G.casCopyLeadStock(s.lead, s.house, "sell", { id: ID, n: "max" }, D, s.t());
  assert.ok(x.ok && !x.queued && !L.fxa, x.reason);
  assert.strictEqual(s.total(), s.t0);
}, true);

T("部分贖回美股：賣掉的美金換回來才付；帳不變、小錢包不留美金", G => {
  const s = world(G); s.openLead(); s.leadHas(ID, 16000000);
  const F = s.follow(); s.sync(); s.go(s.k + 2); s.sync();
  const w = s.fol.chips, r = G.casCopyRedeem(s.fol, "L1", 6000000, s.house); assert.ok(r.ok, r.reason);
  s.sync(); assert.ok(F.fxa.q.some(q => q.k === "sellBack"), "美金在排"); assert.ok(F.rd && !F.rd.ready);
  s.books();
  const u = G.stUnits(F.stk, ID); s.sync(); assert.strictEqual(G.stUnits(F.stk, ID), u, "排著的不重賣"); assert.strictEqual(F.fxa.q.filter(q => q.k === "buy").length, 0, "等著付的錢不拿去買");
  s.go(s.k + 2); s.sync(); assert.ok(F.rd.ready, JSON.stringify(F.rd));
  const z = G.casCopySettle(s.fol, "L1", s.lead, s.house, D, "跟單者");
  near(z.redeemed, 6000000, 2, "拿到的"); assert.strictEqual(s.fol.chips, w + z.redeemed);
  s.books();
});

T("基金申購、贖回的系統買賣：美股排隊換匯的那筆成交紀錄也標「系統」；經理人收到通知、不寫是誰", G => {
  const s = world(G), L = s.openLead(20000000);
  s.leadHas(ID, 19800000);
  assert.ok(!L.tl.some(x => x.by), "自己買的不標");
  assert.ok(G.casFundSub(s.fol, "L1", s.snap(), { amt: 5000000, ack: true, stop: 0 }, D, s.t()).ok);
  const run = () => G.casFundRun(s.fol, s.lead, "L1", s.house, D, s.t());
  run();
  assert.strictEqual(L.fxa.q.filter(q => q.by === "sub").length, 1, "排著的單帶著標記");
  let notes = s.lead.stk.notes.filter(x => x.startsWith("有人申購"));
  assert.strictEqual(notes.length, 1); assert.ok(notes[0].includes("500 萬") || notes[0].includes("5,000,000"), notes[0]);
  s.go(s.k + 3); s.touch(s.lead);
  assert.strictEqual(L.tl[L.tl.length - 1].by, "sub", "換匯後才成交的那筆也有標");
  assert.strictEqual(G.casTradeView({ tl: L.tl })[0].by, "sub");
  const n = L.tl.length, u = s.fol.cp.u.L1.units;
  assert.ok(G.casFundRed(s.fol, "L1", { all: true }, G.casCopyNav(L, s.house), s.t(), s.lead, s.house).ok);
  run(); run();
  assert.ok(u > 0 && L.tl.length > n && L.tl[L.tl.length - 1].by === "red", "贖回賣股有標");
  assert.strictEqual(s.lead.stk.notes.filter(x => x.startsWith("有人贖回")).length, 1, "同壹分鐘只有壹則");
});
console.log(`${pass} passed, ${fail} failed（跟單的小錢包和美股改用美金）`);
process.exit(fail ? 1 : 0);
