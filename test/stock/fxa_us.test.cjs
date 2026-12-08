// 美股改用美金和搬家（決定 0177）：node test/stock/fxa_us.test.cjs（npm test 也會跑）
// 美金買賣、籌碼付排隊成交和退回、限價單兩種付法、配息、持有成本、美股槓桿、帳戶子錢包、賣股還債、搬家、外幣帳、籌碼守恆、H.fx 不能算錢。
const assert = require("assert"), fs = require("fs"), path = require("path");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn, off) => { const G = load(); G.NUM.casino.grants = []; G.NUM.casino.fxa.on = !off; try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 5).join("\n    ")); } };
const D = "2026-12-04"; // 週五，冬令：美股盤前台灣 17:00 開始 ＝ 外匯的第 720 分鐘
const ID = "greeneye", ID2 = "redclaw", RATE = 32;
const Q = r => ({ USDTWD: r, USDJPY: 160.0, EURUSD: 1.08 });

// 一個開關開著的世界：美股和匯率一分鐘一分鐘餵
function world(G, opts) {
  const o = opts || {}, house = G.casHouseFix(G.casHouseNew(), D).house, H = G.casStockHouseFix(house);
  G.casStockRoll(house, D, {});
  for (const id of G.US_IDS) { H.peg.dir[id] = G.NUM.casino.stock.peg.us; H.px[id] = 100; H.prev[id] = 100; H.hist[D][id] = 100; }
  house.world = 1e11; house.bankroll = 1e9; house.budget = 1e9;
  const us = { day: D, openIdx: 0, closed: false, ser: {}, prevReal: {}, R: {}, stale: {}, lag: {}, days: {}, fx: 31 };
  for (const id of G.US_IDS) { us.ser[id] = []; us.prevReal[id] = 100; }
  const s = { G, house, H: house.stk, us, fx: null, k: -1, price: {}, rate: o.rate || RATE };
  s.t = k => G.usOpenMs(D) + (k == null ? s.k : k) * 60000 + 1000;
  // 走到第 k 分鐘；px ＝ { id: 價 } 從下一分鐘起改價；rate 改匯率
  s.go = (k, px, rate, stale) => {
    if (rate) s.rate = rate;
    const first = s.k + 1;
    Object.assign(s.price, px || {});
    while (s.k < k) {
      s.k++;
      for (const id of G.US_IDS) us.ser[id][s.k] = (s.price[id] || 100) / 100;
      us.stale = stale || {};
      if (stale) for (const id of Object.keys(stale)) us.halt = Object.assign({}, us.halt, { [id]: first + "-" + k });
      const ms = s.t(s.k);
      s.fx = G.fxDocTick(s.fx, G.fxFromQuotes(Q(s.rate), { t: { USDTWD: ms, USDJPY: ms, EURUSD: ms } }), ms);
    }
    G.casFxApply(house, s.fx);
    G.casStockUsApply(house, us, D, s.t(k));
    s.H = house.stk;
  };
  s.go(o.k == null ? 2 : o.k);
  s.w = wallet(G);
  return s;
}
function wallet(G, chips) { const w = G.casWalletFix(G.casWalletNew(), D); w.chips = chips == null ? 100000000 : chips; return w; }
function usd(G, s, w, cents) { G.fxaGet(w, s.house, "USD", cents, "swapIn", G.fxaChips(cents, s.rate)); G.casWorldIn(w, s.house, "fxaIn", G.fxaChips(cents, s.rate)); }
// 正式的換匯排程（shared/stock/fxa.js）。回傳這一次說的話
function sweep(G, s, w) { G.casFxaSweep(w, s.house, D, s.t()); return G.casFxaTakeNotes(w); }
// 外幣帳：所有錢包的可用＋鎖住＋保證金 ＝ 莊家的外幣流水
function ledOk(G, s, ws) {
  const have = ws.reduce((a, w) => a + G.fxaOwned(w, "USD"), 0), led = Object.values(G.casFxaHouseFix(s.house).led.USD).reduce((a, b) => a + b, 0);
  assert.strictEqual(have, led, "外幣帳對不上：持有 " + have + "、流水 " + led);
}
const total = (G, s, ws) => G.casBookTotal(G.casBookSnap(ws, s.house, 0, null));

T("美金買賣：要選付法；美金不夠擋下；手續費照匯率進博物館資金；成本記美分", G => {
  const s = world(G), w = s.w, t0 = total(G, s, [w]);
  assert.strictEqual(G.casStockBuy(w, s.house, ID, 10, D, s.t()).reason, G.CAS_FXA.payBad);
  assert.strictEqual(G.casStockBuy(w, s.house, ID, 10, D, s.t(), { pay: "usd" }).ok, false);
  usd(G, s, w, 1000000);
  const chips = w.chips, budget = s.house.budget, r = G.casStockBuy(w, s.house, ID, 10, D, s.t(), { pay: "usd" });
  assert.ok(r.ok, r.reason);
  const cost = 100000, fee = Math.ceil(cost * G.casStockFeePct(ID) / 100);
  assert.strictEqual(w.stk.own[ID], 10); assert.strictEqual(w.stk.cost[ID], cost + fee);
  assert.strictEqual(w.fxa.bal.USD, 1000000 - cost - fee); assert.strictEqual(w.chips, chips, "籌碼不動");
  assert.strictEqual(s.house.budget - budget, Math.floor(fee * RATE / 100));
  const amt = G.casStockBuyAmt(w, s.house, ID, "50.55", D, s.t(), { pay: "usd" }); assert.ok(amt.ok, amt.reason);
  assert.ok(w.stk.frac[ID] > 0, "金額可以有兩位小數");
  s.go(3, { [ID]: 120 });
  const bal = w.fxa.bal.USD, half = G.casStockSellAmt(w, s.house, ID, "120.60", D, s.t()); assert.ok(half.ok, half.reason);
  assert.strictEqual(w.fxa.bal.USD - bal, half.netMinor); assert.strictEqual(half.gross, 120.6);
  const all = G.casStockSell(w, s.house, ID, "max", D, s.t()); assert.ok(all.ok, all.reason);
  assert.ok(!w.stk.own[ID] && !w.stk.frac[ID]); assert.ok(w.stk.gainUsd > 0);
  const v = G.casStockView(w, s.house, D, s.t(), []), x = v.list.find(i => i.id === ID);
  assert.strictEqual(x.cur, "USD"); assert.strictEqual(x.price, 120); assert.strictEqual(x.twd, 120 * RATE);
  assert.strictEqual(v.fxa.rate, RATE); assert.strictEqual(v.fxa.usdBal, w.fxa.bal.USD / 100);
  ledOk(G, s, [w]); assert.strictEqual(total(G, s, [w]), t0);
});

T("用籌碼付：排換匯；成交用換匯那一分鐘的股價，不是碰到錢包那一刻的價；沒用完的退回", G => {
  const s = world(G), w = s.w, t0 = total(G, s, [w]), chips = w.chips;
  const r = G.casStockBuy(w, s.house, ID, 10, D, s.t(), { pay: "twd" });
  assert.ok(r.ok && r.queued, r.reason); assert.strictEqual(chips - w.chips, r.lock); assert.strictEqual(w.fxa.holdTwd, r.lock);
  assert.strictEqual(sweep(G, s, w).length, 0, "還沒有下一分鐘的匯率");
  s.go(3); s.go(9, { [ID]: 150 }); // 第 3 分鐘 100；之後漲到 150 才碰錢包
  sweep(G, s, w);
  assert.strictEqual(w.stk.own[ID], 10); assert.strictEqual(w.fxa.q.length, 0); assert.strictEqual(w.fxa.bal.USD, 0, "沒用完的換回去");
  const paid = chips - w.chips;
  assert.ok(paid >= 100000 / 100 * RATE && paid < r.lock, "花 " + paid);
  assert.ok(w.stk.cost[ID] >= 100000 && w.stk.cost[ID] < 101000, "用第 3 分鐘的價 100");
  const a = G.casStockBuyAmt(w, s.house, ID2, 50000, D, s.t(), { pay: "twd" }); assert.ok(a.ok, a.reason);
  s.go(11); sweep(G, s, w); assert.ok(G.stUnits(w.stk, ID2) > 0);
  ledOk(G, s, [w]); assert.strictEqual(total(G, s, [w]), t0);
});

T("用籌碼付：成交那一分鐘停盤就整張退回；欠錢不能用籌碼換", G => {
  const s = world(G), w = s.w, chips = w.chips;
  assert.ok(G.casStockBuy(w, s.house, ID, 5, D, s.t(), { pay: "twd" }).queued);
  s.go(5, {}, null, { [ID]: true });
  const out = sweep(G, s, w);
  assert.strictEqual(w.chips, chips); assert.ok(!w.stk.own[ID]); assert.ok(out[0].includes("籌碼退回"));
  const x = wallet(G, 1000000); x.loan = { list: [{ id: 1, amt: 10, owe: 11, day: "2026-11-01", due: "2026-11-02" }], seq: 1 };
  s.go(6);
  assert.strictEqual(G.casStockBuy(x, s.house, ID2, 1, D, s.t(), { pay: "twd" }).reason, G.CAS_FXA.owe);
});

T("賣股換回籌碼（back）：美金排換匯，成交才進籌碼", G => {
  const s = world(G), w = s.w; usd(G, s, w, 200000); const t0 = total(G, s, [w]);
  assert.ok(G.casStockBuy(w, s.house, ID, 10, D, s.t(), { pay: "usd" }).ok);
  const chips = w.chips, r = G.casStockSell(w, s.house, ID, 10, D, s.t(), { back: true });
  assert.ok(r.ok && r.queued, r.reason); assert.strictEqual(w.chips, chips); assert.strictEqual(w.fxa.hold.USD, r.netMinor);
  s.go(4); sweep(G, s, w);
  assert.ok(w.chips > chips); assert.strictEqual(w.fxa.hold.USD, 0);
  ledOk(G, s, [w]); assert.strictEqual(total(G, s, [w]), t0);
});

T("限價單：美金付鎖美金、取消退回；碰到價美金單馬上成交；籌碼單排換匯、股價用觸發的那個；停損賣可以換回籌碼", G => {
  const s = world(G), w = s.w; usd(G, s, w, 500000); const t0 = total(G, s, [w]);
  const a = G.casStockOrder(w, s.house, "buy", ID, 10, "95.5", D, s.t(), { pay: "usd" }); assert.ok(a.ok, a.reason);
  const lock = a.order.lockUsd; assert.strictEqual(lock, 95500 + Math.ceil(95500 * G.casStockFeePct(ID) / 100));
  G.casStockFix(w); G.casFxaFix(w); assert.strictEqual(w.fxa.hold.USD, lock); assert.strictEqual(w.fxa.bal.USD, 500000 - lock);
  ledOk(G, s, [w]);
  assert.ok(G.casStockCancel(w, a.order.no, D, s.t(), s.house).ok); assert.strictEqual(w.fxa.bal.USD, 500000); assert.strictEqual(w.fxa.hold.USD, 0);
  assert.strictEqual(G.casStockOrder(w, s.house, "buy", ID, 10, 95, D, s.t()).reason, G.CAS_FXA.payBad);
  assert.ok(G.casStockOrder(w, s.house, "buy", ID, 10, 95, D, s.t(), { pay: "usd" }).ok);
  const chips = w.chips, b = G.casStockOrder(w, s.house, "buy", ID2, 10, 95, D, s.t(), { pay: "twd" }); assert.ok(b.ok, b.reason);
  assert.strictEqual(chips - w.chips, b.order.hold); assert.strictEqual(w.stk.hold, b.order.hold);
  const v = G.casStockView(w, s.house, D, s.t(), []).orders;
  assert.ok(v.every(o => o.cur === "USD")); assert.strictEqual(v.find(o => o.pay === "twd").lock, b.order.hold);
  s.go(4, { [ID]: 94, [ID2]: 94 }); s.go(5, { [ID]: 130, [ID2]: 130 });
  G.casStockMatch(w, s.house, D, s.t());
  assert.strictEqual(w.stk.own[ID], 10, "美金單用觸發的價成交"); assert.ok(w.stk.cost[ID] < 95000);
  assert.strictEqual(w.fxa.q.length, 1); assert.strictEqual(w.fxa.q[0].fixPx, 94);
  sweep(G, s, w);
  assert.strictEqual(w.stk.own[ID2], 10); assert.ok(w.stk.cost[ID2] < 95000, "股價是觸發的 94，不是現在的 130");
  assert.ok(G.casStockOrder(w, s.house, "stop", ID, 10, 120, D, s.t(), { back: true }).ok);
  s.go(7, { [ID]: 119 }); G.casStockMatch(w, s.house, D, s.t());
  assert.ok(!w.stk.own[ID]); assert.ok(w.fxa.q.some(q => q.k === "sellBack"));
  s.go(8); sweep(G, s, w); assert.strictEqual(w.fxa.q.length, 0);
  ledOk(G, s, [w]); assert.strictEqual(total(G, s, [w]), t0);
});

T("配息和持有成本：稅後股利進美金帳戶、預扣稅照匯率進政府帳；持有成本先扣美金、不夠扣籌碼", G => {
  const s = world(G), w = s.w; usd(G, s, w, 100100);
  assert.ok(G.casStockBuy(w, s.house, ID, 10, D, s.t(), { pay: "usd" }).ok);
  G.casStockPegSync(w, s.house);
  const t0 = total(G, s, [w]), H = s.house.stk;
  G.casStockSetDiv(s.house, { ev: [{ id: ID, kind: "div", ex: "2026-12-05", amt: 2 }] });
  const bal = w.fxa.bal.USD, gov = s.house.gov || 0, chips = w.chips, budget = s.house.budget;
  H.day = "2026-12-05"; H.hist[H.day] = Object.assign({}, H.px);
  G.casStockPegSync(w, s.house);
  const gross = 2000, tax = Math.ceil(gross * G.NUM.casino.stock.div.taxUs / 100), hold = Math.floor(100000 * G.NUM.casino.stock.holdPct / 100);
  const fromUsd = Math.min(hold, bal + gross - tax);
  assert.strictEqual(w.fxa.bal.USD, bal + gross - tax - fromUsd);
  assert.strictEqual((s.house.gov || 0) - gov, Math.floor(tax * RATE / 100));
  assert.strictEqual(chips - w.chips, Math.floor((hold - fromUsd) * RATE / 100));
  assert.ok(s.house.budget > budget);
  ledOk(G, s, [w]); assert.strictEqual(total(G, s, [w]), t0);
});

T("美股槓桿（美金）：保證金和賺賠是美金、籌碼不動；本金上限算台幣；強平", G => {
  const s = world(G), w = s.w; usd(G, s, w, 1000000); const t0 = total(G, s, [w]);
  assert.strictEqual(G.casLevOpen(w, s.house, { id: ID, side: "long", lev: 2, margin: 500 }, D, s.t()).reason, G.CAS_FXA.payBad);
  const chips = w.chips, r = G.casLevOpen(w, s.house, { id: ID, side: "long", lev: 2, margin: "500.00", pay: "usd" }, D, s.t());
  assert.ok(r.ok, r.reason);
  const p = w.lev.pos[0];
  assert.strictEqual(p.cur, "USD"); assert.strictEqual(p.qty, 10); assert.strictEqual(p.margin, 50000); assert.strictEqual(p.mtwd, 50000 * RATE / 100);
  assert.strictEqual(w.lev.hold, 0); assert.strictEqual(w.chips, chips); ledOk(G, s, [w]);
  s.go(4, { [ID]: 110 });
  const v = G.casStockLevView(w, s.house, D, s.t()); assert.strictEqual(v.positions[0].pnl, 100); assert.strictEqual(v.positions[0].pnlTwd, 100 * RATE); assert.strictEqual(v.positions[0].margin, 500); assert.strictEqual(v.posUsed, p.mtwd);
  const bal = w.fxa.bal.USD, c = G.casLevClose(w, s.house, p.no, D, s.t());
  assert.ok(c.ok, c.reason); assert.strictEqual(c.pnl, 100); assert.strictEqual(w.fxa.bal.USD - bal, Math.round(c.back * 100)); assert.strictEqual(w.chips, chips);
  G.NUM.casino.stockLev.coolMin = 0;
  assert.ok(G.casLevOpen(w, s.house, { id: ID2, side: "long", lev: 2, qty: 10, pay: "usd" }, D, s.t()).ok);
  s.go(6, { [ID2]: 70 }); G.casLevSweep(w, s.house, D, s.t());
  assert.strictEqual(w.lev.pos.length, 0, "強平");
  ledOk(G, s, [w]); assert.strictEqual(total(G, s, [w]), t0);
});

T("美股槓桿用籌碼付：排換匯、算進本金上限；換到美金才開，用那一分鐘的價；平倉可以換回籌碼", G => {
  const s = world(G), w = s.w, t0 = total(G, s, [w]), chips = w.chips;
  const r = G.casLevOpen(w, s.house, { id: ID, side: "long", lev: 2, margin: 160000, pay: "twd" }, D, s.t());
  assert.ok(r.ok && r.queued, r.reason); assert.strictEqual(chips - w.chips, r.lock); assert.strictEqual(G.casStockLevView(w, s.house, D, s.t()).posUsed, 160000);
  s.go(3); s.go(6, { [ID]: 105 }); sweep(G, s, w);
  const p = w.lev.pos[0]; assert.ok(p, "開成了"); assert.strictEqual(p.entry, 100, "用第 3 分鐘的價"); assert.strictEqual(p.cur, "USD");
  assert.ok(p.mtwd <= 160000 && p.mtwd > 150000, String(p.mtwd)); assert.strictEqual(w.fxa.bal.USD, 0);
  ledOk(G, s, [w]);
  const c = G.casLevClose(w, s.house, p.no, D, s.t(), undefined, { back: true }); assert.ok(c.ok, c.reason);
  s.go(7); sweep(G, s, w);
  assert.strictEqual(w.fxa.bal.USD, 0); assert.ok(w.chips > chips, "賺了換回籌碼");
  assert.strictEqual(total(G, s, [w]), t0);
});

T("留倉：過夜費先扣美金不夠扣保證金；跳空賠超過保證金、美金不夠的記籌碼借款", G => {
  const s = world(G), w = s.w;
  usd(G, s, w, 51000);
  const r = G.casLevOpen(w, s.house, { id: ID, side: "long", lev: 2, qty: 10, pay: "usd", hold: true }, D, s.t()); assert.ok(r.ok, r.reason);
  const left = w.fxa.bal.USD;
  const t0 = total(G, s, [w]);
  // 下一天開盤直接跳到 20
  const next = "2026-12-07", H = s.house.stk;
  s.us.days[D] = { openIdx: 0, ser: s.us.ser, close: {}, prev: s.us.prevReal };
  const us2 = { day: next, openIdx: 0, ser: {}, prevReal: {}, R: {}, stale: {}, lag: {}, days: s.us.days };
  for (const id of G.US_IDS) { us2.ser[id] = [id === ID ? 0.2 : 1]; us2.prevReal[id] = 100; }
  H.day = next; H.hist[next] = Object.assign({}, H.px);
  const t = G.usOpenMs(next) + 1000;
  G.casStockUsApply(s.house, us2, next, t);
  G.casLevSweep(w, s.house, next, t);
  assert.strictEqual(w.lev.pos.length, 0);
  assert.strictEqual(w.fxa.bal.USD, 0, "可用美金扣光（原本剩 " + left + "）");
  const gap = w.loan.list.find(x => x.gap); assert.ok(gap, "跳空借款");
  const lost = 80000 - 50000; assert.ok(gap.amt >= Math.floor((lost - left) * RATE / 100) && gap.amt <= Math.ceil(lost * RATE / 100), String(gap.amt));
  ledOk(G, s, [w]);
});

T("帳戶子錢包：現股用籌碼排換匯、成本記籌碼、不留美金；槓桿保證金是籌碼、賺賠照即時匯率", G => {
  const s = world(G), w = Object.assign(wallet(G, 10000000), { put: 10000000, since: D }), t0 = total(G, s, [w]);
  const b = G.casStockBuyAmt(w, s.house, ID, 320000, D, s.t()); assert.ok(b.ok && b.queued, b.reason);
  s.go(3); sweep(G, s, w);
  assert.strictEqual(w.fxa.bal.USD, 0); assert.ok(w.stk.cost[ID] > 318000 && w.stk.cost[ID] <= 320000, String(w.stk.cost[ID]));
  s.go(4, { [ID]: 110 });
  const chips = w.chips, r = G.casStockSellAmt(w, s.house, ID, "max", D, s.t()); assert.ok(r.ok && r.queued, r.reason);
  s.go(5); sweep(G, s, w);
  assert.ok(w.chips > chips); assert.strictEqual(w.fxa.bal.USD, 0); assert.ok(w.stk.gain > 0);
  const o = G.casLevOpen(w, s.house, { id: ID2, side: "long", lev: 2, margin: 320000 }, D, s.t()); assert.ok(o.ok, o.reason);
  const p = w.lev.pos[0]; assert.ok(!p.cur && p.fxcv); assert.strictEqual(p.cv, RATE); assert.strictEqual(w.lev.hold, p.margin);
  s.go(7, { [ID2]: 110 }, 33);
  const before = w.chips, c = G.casLevClose(w, s.house, p.no, D, s.t()); assert.ok(c.ok, c.reason);
  assert.strictEqual(c.pnl, Math.round(1000 * p.qty / 100 * 33)); assert.ok(w.chips > before); assert.strictEqual(w.fxa.q.length, 0);
  ledOk(G, s, [w]); assert.strictEqual(total(G, s, [w]), t0);
});

T("賣股還債：美金自動換回籌碼，換到才還", G => {
  const s = world(G), w = s.w; usd(G, s, w, 200000);
  assert.ok(G.casStockBuy(w, s.house, ID, 10, D, s.t(), { pay: "usd" }).ok);
  w.loan = { limit: 100000, seq: 1, list: [{ id: 1, amt: 3000, owe: 3300, day: D, due: "2026-12-20" }] };
  const t0 = total(G, s, [w]), chips = w.chips;
  const r = G.casSellForDebt(w, s.house, ID, "max", D, s.t()); assert.ok(r.ok && r.queued, r.reason);
  assert.strictEqual(w.chips, chips); assert.strictEqual(w.loan.list.length, 1, "還沒換到不還");
  assert.strictEqual(G.casSellForDebt(w, s.house, ID, "max", D, s.t()).reason, G.CAS_DEBT.waiting);
  s.go(3); const out = sweep(G, s, w);
  assert.strictEqual(w.loan.list.length, 0, "換到就還"); assert.ok(out.some(l => l.includes("賣股還債")), out.join("／"));
  ledOk(G, s, [w]); assert.strictEqual(total(G, s, [w]), t0);
});

T("美股那一分鐘的價還沒抓到：換匯先等、單子保留；價到了才成交", G => {
  const s = world(G), w = s.w, t0 = total(G, s, [w]);
  assert.ok(G.casStockBuy(w, s.house, ID, 5, D, s.t(), { pay: "twd" }).queued);
  s.go(3);
  const U = s.house.stk.us, cut = {}; for (const id of G.US_IDS) { cut[id] = U.ser[id]; U.ser[id] = U.ser[id].slice(0, 3); }
  sweep(G, s, w); assert.strictEqual(w.fxa.q.length, 1, "還在等"); assert.ok(!w.stk.own[ID]);
  for (const id of G.US_IDS) U.ser[id] = cut[id];
  sweep(G, s, w); assert.strictEqual(w.fxa.q.length, 0); assert.strictEqual(w.stk.own[ID], 5);
  ledOk(G, s, [w]); assert.strictEqual(total(G, s, [w]), t0);
});

T("碰到價的籌碼單、子帳戶賣股：現在匯率停了也排得進去，下一個新價成交", G => {
  const s = world(G), w = s.w, t0 = total(G, s, [w]);
  assert.ok(G.casStockOrder(w, s.house, "buy", ID, 5, 95, D, s.t(), { pay: "twd" }).ok);
  s.go(4, { [ID]: 94 });
  s.house._fx = Object.assign({}, s.house._fx, { stale: { fx_usdtwd: true } });
  G.casStockMatch(w, s.house, D, s.t());
  assert.strictEqual(w.stk.orders.length, 0); assert.strictEqual(w.fxa.q.length, 1, "照樣排進換匯");
  assert.strictEqual(G.casStockBuy(w, s.house, ID, 1, D, s.t(), { pay: "twd" }).reason, G.CAS_FXA.stale, "自己下的單照樣擋");
  s.go(6); sweep(G, s, w); assert.strictEqual(w.stk.own[ID], 5);
  ledOk(G, s, [w]);
  const a = Object.assign(wallet(G, 0), { put: 1, since: D }); a.stk = JSON.parse(JSON.stringify(w.stk)); delete w.stk.own[ID]; delete w.stk.cost[ID];
  s.house._fx = Object.assign({}, s.house._fx, { stale: { fx_usdtwd: true } });
  const r = G.casStockSell(a, s.house, ID, 5, D, s.t()); assert.ok(r.ok && r.queued, r.reason); assert.strictEqual(a.fxa.bal.USD, 0, "子帳戶不留美金");
  s.go(8); sweep(G, s, a); assert.ok(a.chips > 0); assert.strictEqual(a.fxa.q.length, 0);
  ledOk(G, s, [w, a]); assert.strictEqual(total(G, s, [w, a]), t0);
});

T("搬家：籌碼一毛不動、股數不變、市值幾乎不變；掛單退籌碼；舊槓桿保證金留籌碼、賺賠一樣", G => {
  const house = G.casHouseFix(G.casHouseNew(), D).house, H = G.casStockHouseFix(house), fx = 31.5;
  G.casStockRoll(house, D, {});
  H.fx = fx; H.px[ID] = 3150; H.px[ID2] = 6300.32; H.hist[D][ID] = 3000; H.us = { day: D, st: "open", from: 0, idx: 1, ser: { [ID]: [3100, 3150] }, past: {}, pastFrom: {} };
  house.world = 1e11; house.budget = 1e9; house.inv = { hx: { [ID]: [3150, 3000] }, px: { [ID]: 3150 }, lastPx: {} };
  const w = G.casWalletFix(G.casWalletNew(), D); w.chips = 5000000;
  const S = G.casStockFix(w); S.own[ID] = 100; S.cost[ID] = 300000; S.frac[ID2] = 5000; S.cost[ID2] = 3000;
  S.orders = [{ no: 1, kind: "buy", id: ID, n: 1, px: 3000, day: D, exp: D, hold: 3010, at: null }]; S.seq = 1; w.chips -= 3010; G.casStockFix(w);
  const L = G.casLevFix(w, D); L.pos = [{ no: 1, id: ID, side: "long", lev: 2, qty: 10, entry: 3000, notional: 30000, margin: 15000, fee: 30, day: D, at: null, chk: 0, peg: H.peg.seq, px: 3150, stop: 2835, take: null }]; L.seq = 1; w.chips -= 15000; G.casLevFix(w, D);
  const t0 = G.casBookTotal(G.casBookSnap([w], house, 0, null)), chips = w.chips, pnl = G.casLevPnl(w.lev.pos[0], 3150), value = G.casStockValue(w, house) - w.stk.hold;
  G.NUM.casino.fxa.on = true;
  G.casStockPegSync(w, house);
  assert.strictEqual(w.chips, chips + 3010, "掛單退籌碼"); assert.strictEqual(w.stk.orders.length, 0);
  assert.strictEqual(G.casBookTotal(G.casBookSnap([w], house, 0, null)), t0);
  assert.strictEqual(house.stk.fxaMig.fx, fx); assert.strictEqual(house.stk.px[ID], 100); assert.strictEqual(house.stk.px[ID2], 200.01); assert.strictEqual(house.stk.hist[D][ID], Math.round(3000 / fx * 100) / 100);
  assert.strictEqual(house.inv.px[ID], 100); assert.strictEqual(house.inv.hx[ID][0], 100);
  assert.strictEqual(w.stk.own[ID], 100); assert.strictEqual(w.stk.frac[ID2], 5000); assert.strictEqual(w.stk.cost[ID], Math.round(300000 / fx * 100)); assert.strictEqual(w.fxa.mig, D);
  const p = w.lev.pos[0];
  assert.ok(p.legacy && !p.cur); assert.strictEqual(p.cv, fx); assert.strictEqual(p.margin, 15000); assert.strictEqual(w.lev.hold, 15000); assert.strictEqual(p.entry, Math.round(3000 / fx * 100) / 100); assert.strictEqual(p.stop, 90);
  assert.ok(Math.abs(G.casLevPnl(p, 100) - pnl) <= 2, G.casLevPnl(p, 100) + " vs " + pnl);
  house._fx = { day: D, idx: 0, px: { fx_usdtwd: fx * 1000 } };
  assert.ok(Math.abs(G.casStockValue(w, house) - value) <= 162, "市值 " + G.casStockValue(w, house) + " vs " + value);
  G.casStockPegSync(w, house); assert.strictEqual(w.stk.cost[ID], Math.round(300000 / fx * 100), "只搬一次"); assert.strictEqual(house.stk.px[ID], 100);
  assert.strictEqual(G.fxaOwned(w, "USD"), 0);
}, true);

T("開關開著時早上固定匯率（H.fx）算不進任何錢：改掉它結果一樣", G => {
  const run = hfx => {
    const s = world(G), w = s.w; usd(G, s, w, 1000000); s.house.stk.fx = hfx; G.NUM.casino.stockLev.coolMin = 0;
    G.casStockBuy(w, s.house, ID, 10, D, s.t(), { pay: "usd" }); G.casStockBuyAmt(w, s.house, ID2, 40000, D, s.t(), { pay: "twd" });
    G.casLevOpen(w, s.house, { id: ID, side: "long", lev: 2, qty: 5, pay: "usd" }, D, s.t());
    s.go(3, { [ID]: 108 }); s.house.stk.fx = hfx; sweep(G, s, w); G.casStockSell(w, s.house, ID, 5, D, s.t()); G.casLevClose(w, s.house, w.lev.pos[0].no, D, s.t());
    return JSON.stringify([w.chips, w.fxa.bal, w.stk.own, w.stk.cost, G.casStockValue(w, s.house)]);
  };
  assert.strictEqual(run(32), run(55));
});

// 結構：算錢的檔不讀 house.stk.fx（只有搬家那一次可以）
T("結構：美股改用美金的檔不讀早上固定匯率", () => {
  const raw = f => fs.readFileSync(path.join(__dirname, "..", "..", "shared", f), "utf8");
  const code = text => text.split(/\r?\n/).map(l => l.split("//")[0]).join(" "); // 去掉註解
  for (const f of ["stock/fxa_us.js", "stock/lev.js", "stock/fxa.js", "bank/debt.js", "bank/invest.js", "bank/advisor.js"]) assert.ok(!/\b(H|SH|stk)\.fx\b/.test(code(raw(f))), f + " 不能讀 house.stk.fx");
  const whole = raw("stock/out.js"), out = code(whole), us = code(whole.slice(whole.indexOf("美股改用美金（決定 0177、docs"), whole.indexOf("玩家按了「看過了」")));
  assert.ok(us.length > 1000); assert.ok(!/\bH\.fx\b|stk\.fx\b|stFxOf|stPxMult/.test(us), "out.js 的美金那幾條路不能用早上匯率");
  assert.ok(/stPxMult = \(H, id\) => \(casFxaUsd\(id\) \? 1 :/.test(out), "開著時美股倍數是 1");
});

T("開關關著：沒有任何美金的欄位", G => {
  const house = G.casHouseFix(G.casHouseNew(), D).house, w = wallet(G);
  G.casStockRoll(house, D, {}); G.casStockPegSync(w, house);
  const v = G.casStockView(w, house, D, null, []);
  assert.ok(!v.fxa && !house.stk.fxaMig && !w.fxa && v.list.every(x => !x.cur));
}, true);

T("訊息裡的美金：美股槓桿開倉、平倉、停損都寫「每股 $」；大金額寫完整的美金，不縮成萬（翊文 12-06 實測）", G => {
  const s = world(G), w = s.w; usd(G, s, w, 5000000);
  const o = G.casLevOpen(w, s.house, { id: ID, side: "long", lev: 2, qty: 400, pay: "usd", stop: 90 }, D, s.t()); assert.ok(o.ok, o.reason);
  assert.ok(o.lines[0].includes("每股 $100.00") && o.lines[0].includes("$90.00") && !o.lines[0].includes("萬"), o.lines[0]);
  const c = G.casLevClose(w, s.house, o.pos.no, D, s.t()); assert.ok(c.ok, c.reason); assert.ok(c.lines[0].includes("每股 $100.00"), c.lines[0]);
  assert.ok(G.casLevOpen(w, s.house, { id: ID2, side: "long", lev: 2, qty: 10, pay: "usd", stop: 90 }, D, s.t()).ok);
  G.casLevTakeNotes(w); s.go(4, { [ID2]: 85 }); G.casLevSweep(w, s.house, D, s.t());
  const note = G.casLevTakeNotes(w).join("\n"); assert.ok(note.includes("$85.00"), note);
  const bad = G.casStockOrder(w, s.house, "buy", ID, 1, 150, D, s.t(), { pay: "usd" }); assert.ok(!bad.ok && bad.reason.includes("$100.00"), bad.reason);
});
T("零碎股：滿壹萬股又有零頭，股數寫完整的數字；成交紀錄的股數留到小數四位（舊紀錄照樣讀得動）", G => {
  const s = world(G), w = s.w; usd(G, s, w, 5000000); s.go(3, { [ID]: 1 });
  const b = G.casStockBuyAmt(w, s.house, ID, "14700.46", D, s.t(), { pay: "usd" }); assert.ok(b.ok, b.reason);
  const held = G.casTradeView(w)[0].n; assert.ok(held > 14000 && held % 1 !== 0, "紀錄有零頭 " + held);
  assert.strictEqual(G.casUnitsText(147000046), "14,700.0046");
  const x = G.casStockSellAmt(w, s.house, ID, "max", D, s.t()); assert.ok(x.ok, x.reason);
  assert.ok(!x.lines[0].includes("萬"), x.lines[0]); assert.strictEqual(G.casTradeView(w)[0].n, held);
  s.go(4, { [ID]: 100 });
  const y = G.casStockBuyAmt(w, s.house, ID, "50.00", D, s.t(), { pay: "usd" }); assert.ok(y.ok, y.reason);
  const small = G.casTradeView(w)[0].n; assert.ok(small > 0 && small < 1, "不到壹股的也記得到 " + small);
  assert.strictEqual(G.casTradeView({ tl: [{ d: D, id: ID, m: "o", a: "s", p: 100 }] })[0].n, 0, "沒記股數的舊紀錄");
});
// 「我的帳戶」各行（跟 ui_bank.js 的 acctRows 壹樣）加上看不到的那幾項 ＝ 淨值 ＝ 館門口池子用的淨值
function netOk(G, s, w) {
  const v = G.casBankHall(w, D, s.house, s.t(), false, []), fxa = G.casFxaView(w, s.house, D, s.t());
  const rows = v.cash + v.save.save + v.save.terms.reduce((a, x) => a + x.amt, 0) + (v.bonds.list.reduce((a, x) => a + x.amt, 0) + v.bonds.iou) + v.stocks.total + (fxa ? fxa.total : 0) + v.copy - v.loan.list.reduce((a, x) => a + x.owe, 0);
  assert.strictEqual(v.net, G.casNetWorth(w, s.house), "銀行和池子同壹個淨值");
  assert.strictEqual(rows + v.lockedChips + v.levMargin + v.usdMargin + v.gsValue, v.net, "各行 ＋ 鎖住的 ＋ 保證金 ＝ 淨值");
  return v;
}
T("淨值：美金槓桿保證金、籌碼付排隊鎖住的籌碼、掛單、外匯和拍賣鎖住的都算壹次", G => {
  const s = world(G), w = s.w; usd(G, s, w, 5000000);
  const n0 = netOk(G, s, w).net;
  assert.ok(G.casLevOpen(w, s.house, { id: ID, side: "long", lev: 2, qty: 100, pay: "usd" }, D, s.t()).ok);
  const a = netOk(G, s, w); assert.strictEqual(a.usdMargin, 5000 * RATE); assert.strictEqual(a.levMargin, 0); assert.ok(n0 - a.net < 500, "開倉只少手續費");
  const q = G.casStockBuy(w, s.house, ID2, 10, D, s.t(), { pay: "twd" }); assert.ok(q.ok, q.reason);
  const o = G.casStockOrder(w, s.house, "buy", ID, 1, 50, D, s.t(), { pay: "twd" }); assert.ok(o.ok, o.reason);
  w.fx = Object.assign({}, w.fx, { hold: 700 }); w.auc = Object.assign({}, w.auc, { hold: 900, bids: { x: 900 } });
  const b = netOk(G, s, w); assert.ok(b.lockedChips >= 1600 + w.fxa.holdTwd + w.stk.hold && w.fxa.holdTwd > 0 && w.stk.hold > 0, "鎖住的 " + b.lockedChips);
});
T("淨值（開關關著）：籌碼保證金的槓桿算進銀行淨值", G => {
  const s = world(G), w = s.w, n0 = netOk(G, s, w).net;
  const r = G.casLevOpen(w, s.house, { id: ID, side: "long", lev: 2, qty: 100 }, D, s.t()); assert.ok(r.ok, r.reason);
  const v = netOk(G, s, w); assert.strictEqual(v.levMargin, r.pos.margin); assert.strictEqual(v.usdMargin, 0); assert.ok(n0 - v.net < n0 * 0.001, "開倉只少手續費");
}, true);
T("保險：搬過家以後開關被關掉，還是照開著算；沒搬過的莊家不受影響", G => {
  const s = world(G), px = s.house.stk.px[ID];
  assert.ok(s.house.stk.fxaMig.fx > 0);
  G.NUM.casino.fxa.on = false;
  G.casStockHouseFix(s.house);
  assert.strictEqual(G.NUM.casino.fxa.on, true); assert.strictEqual(s.house.stk.px[ID], px);
  G.NUM.casino.fxa.on = false;
  G.casStockHouseFix({});
  assert.strictEqual(G.NUM.casino.fxa.on, false);
});

T("沒有新報價超過 staleMin 分鐘（決定 0188）：用籌碼買美股照最後的匯率換、價差 quietSpread；賣股換回籌碼也是；系統代排的等新報價", G => {
  G.NUM.casino.fxa.quietEndIdx = 1439; // 這裡的世界是 17:00 的盤前；只看買賣流程，把「只在清晨做」放開（時間的界線在 fxa.test.cjs 測）
  const s = world(G), w = s.w, N = G.NUM.casino.fx.staleMin, QS = G.NUM.casino.fxa.quietSpread, t0 = total(G, s, [w]);
  // 匯率停住、美股照走
  const quiet = k => { while (s.k < k) { s.k++; for (const id of G.US_IDS) s.us.ser[id][s.k] = (s.price[id] || 100) / 100; s.fx = G.fxDocTick(s.fx, null, s.t(s.k)); } G.casFxApply(s.house, s.fx); G.casStockUsApply(s.house, s.us, D, s.t(k)); s.H = s.house.stk; };
  quiet(2 + N);
  assert.strictEqual(G.casStockView(w, s.house, D, s.t(), []).fxa.quiet, 0, "剛好 staleMin 分鐘：還是平常");
  quiet(3 + N);
  assert.strictEqual(G.casStockView(w, s.house, D, s.t(), []).fxa.quiet, QS, "畫面知道現在照最後的匯率換");
  const c0 = w.chips, b0 = s.house.budget, cost = 100000, fee = Math.ceil(cost * G.casStockFeePct(ID) / 100);
  const r = G.casStockBuy(w, s.house, ID, 10, D, s.t(), { pay: "twd" });
  assert.ok(r.ok && r.queued, r.reason);
  assert.strictEqual(r.lock, G.fxaLockFor(cost + fee, RATE, QS), "鎖的籌碼照比較大的價差算"); assert.ok(r.lock > G.fxaLockFor(cost + fee, RATE));
  assert.deepStrictEqual(JSON.parse(JSON.stringify(r.lines)), [G.casFill(G.CAS_FXA.buyQueued, { name: G.OUT_STOCKS.find(x => x.id === ID).name }), G.casFill(G.CAS_FXA.quietNote, { pct: String(QS) })]);
  quiet(4 + N);
  const notes = sweep(G, s, w);
  assert.strictEqual(w.stk.own[ID], 10, "沒有新報價也買到了");
  assert.ok(notes.includes(G.casFill(G.CAS_FXA.quietFill, { pct: String(QS) })), notes.join("｜"));
  const paid = c0 - w.chips, want = (cost + fee) * RATE / 100 / (1 - QS / 100);
  assert.ok(Math.abs(paid - want) <= 3, "付的籌碼 ＝ 美金照最後的匯率 32、加 quietSpread：" + paid + " vs " + want);
  assert.ok(s.house.budget - b0 >= Math.floor(r.lock * QS / 100), "價差進博物館資金");
  // 賣掉換回籌碼：自己按的照最後的匯率
  const c1 = w.chips, sell = G.casStockSell(w, s.house, ID, "max", D, s.t(), { back: true });
  assert.ok(sell.ok && sell.queued, sell.reason); assert.ok(sell.lines.includes(G.casFill(G.CAS_FXA.quietNote, { pct: String(QS) })));
  quiet(5 + N); sweep(G, s, w);
  assert.strictEqual(w.fxa.q.length, 0); assert.strictEqual(w.chips, c1 + Math.floor(sell.netMinor / 100 * RATE * (1 - QS / 100) + 1e-6));
  // 系統代排的（子帳戶賣股、限價單碰到價）：等新報價
  usd(G, s, w, 50000);
  const q = G.casFxaQueue(w, s.house, { kind: "sellBack", from: "USD", to: "TWD", amt: 50000, sid: ID, name: "甲" }, D, s.t(), { sys: true });
  assert.ok(q.ok, q.reason); quiet(6 + N); sweep(G, s, w); assert.strictEqual(w.fxa.q.length, 1, "等新報價");
  const c2 = w.chips; s.go(7 + N); sweep(G, s, w);
  assert.strictEqual(w.fxa.q.length, 0); assert.strictEqual(w.chips, c2 + Math.floor(500 * RATE * (1 - G.NUM.casino.fxa.spread["USD-TWD"] / 100) + 1e-6), "平常的價差");
  assert.ok(s.house.act.fxaQuietN === 2 && s.house.act.fxaQuiet > 0, "照最後匯率成交的筆數和量有記");
  ledOk(G, s, [w]); assert.strictEqual(total(G, s, [w]), t0, "籌碼守恆");
  // 白天（17:00 盤前）照設定的時間：不做，照舊暫停
  const G2 = load(); G2.NUM.casino.grants = []; G2.NUM.casino.fxa.on = true;
  const d = world(G2); while (d.k < 3 + N) { d.k++; for (const id of G2.US_IDS) d.us.ser[id][d.k] = 1; d.fx = G2.fxDocTick(d.fx, null, d.t(d.k)); }
  G2.casFxApply(d.house, d.fx); G2.casStockUsApply(d.house, d.us, D, d.t());
  assert.strictEqual(G2.casStockView(d.w, d.house, D, d.t(), []).fxa.quiet, 0);
  assert.strictEqual(G2.casStockBuy(d.w, d.house, ID, 10, D, d.t(), { pay: "twd" }).reason, G2.CAS_FXA.stale, "白天抓不到匯率：照舊暫停");
});
T("平倉、賣出的訊息：寫出美金和約多少籌碼；沒換回籌碼要說錢留在外資帳戶（12-08 館友以為籌碼不見了）", G => {
  const s = world(G), w = s.w, U = G.CAS_FXA_US, kept = U.usdKept; usd(G, s, w, 500000);
  G.NUM.casino.stockLev.coolMin = 0;
  // 手動平倉、沒換回：拿回寫「美金 $…（約 … 籌碼）」，多一句錢在哪
  assert.ok(G.casLevOpen(w, s.house, { id: ID, side: "long", lev: 2, margin: "500.00", pay: "usd" }, D, s.t()).ok);
  s.go(4, { [ID]: 110 });
  const a = G.casLevClose(w, s.house, w.lev.pos[0].no, D, s.t()); assert.ok(a.ok, a.reason);
  const back = Math.round(a.back * 100), want = "拿回 美金 " + G.fxaUsdText(back) + "（約 " + G.casNum(G.fxaChips(back, RATE)) + " 籌碼）";
  assert.ok(a.lines[0].includes(want), a.lines[0]);
  assert.strictEqual(a.lines.slice(1).join("｜"), kept);
  // 手動平倉、換回籌碼：不說留在外資帳戶，說排進換匯
  assert.ok(G.casLevOpen(w, s.house, { id: ID, side: "long", lev: 2, margin: "500.00", pay: "usd" }, D, s.t()).ok);
  const b = G.casLevClose(w, s.house, w.lev.pos[0].no, D, s.t(), undefined, { back: true }); assert.ok(b.ok, b.reason);
  assert.ok(b.lines[0].includes("拿回 美金 $"), b.lines[0]);
  assert.ok(!b.lines.join("").includes(kept), b.lines.join("｜")); assert.ok(b.lines.includes(G.CAS_FXA.sellBackQueued), b.lines.join("｜"));
  // 自動平倉（強平）的通知：也寫美金、約多少籌碼、錢在哪
  assert.ok(G.casLevOpen(w, s.house, { id: ID2, side: "long", lev: 2, qty: 10, pay: "usd" }, D, s.t()).ok);
  s.go(6, { [ID2]: 70 }); G.casLevSweep(w, s.house, D, s.t());
  const note = w.lev.notes[w.lev.notes.length - 1];
  assert.ok(note.includes("拿回 美金 $") && note.includes("籌碼）") && note.endsWith(kept), note);
  // 現股賣出、沒換回：多一句賣到的美金在哪；換回的不說
  assert.ok(G.casStockBuy(w, s.house, ID, 10, D, s.t(), { pay: "usd" }).ok);
  const c = G.casStockSell(w, s.house, ID, 4, D, s.t()); assert.ok(c.ok, c.reason);
  assert.strictEqual(c.lines[c.lines.length - 1], U.usdSold.split("{usd}").join(G.fxaUsdText(c.netMinor)).split("{n}").join(G.casNum(G.fxaChips(c.netMinor, RATE))));
  const d = G.casStockSell(w, s.house, ID, 4, D, s.t(), { back: true }); assert.ok(d.ok && d.queued, d.reason);
  assert.ok(!d.lines.join("").includes("留在外資帳戶"), d.lines.join("｜"));
});
console.log(`${pass} passed, ${fail} failed（美股改用美金）`);
process.exit(fail ? 1 : 0);
