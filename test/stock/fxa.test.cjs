// 外資帳戶的換匯（決定 0177，shared/stock/fxa.js）：node test/stock/fxa.test.cjs（npm test 也會跑）
// 下一個價成交、掛單補算和到期和取消、上限、欠錢擋和強制換回、週末週一、外幣互換、排給別的系統用、守恆、開關關著。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); G.NUM.casino.grants = []; G.NUM.casino.fxa.on = true; try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const D = "2026-12-04"; // 週五
const at = (day, hh, mm = 0) => { const [y, m, d] = day.split("-").map(Number); return Date.UTC(y, m - 1, d, hh - 8, mm); }; // 台灣時間
const Q = { USDTWD: 33.0, USDJPY: 160.0, EURUSD: 1.08 };
const plain = x => JSON.parse(JSON.stringify(x));
// 從 hh:00 起每分鐘一個報價，先走到第 minutes 分鐘
function world(G, minutes = 2, day = D, hh = 6) {
  const house = G.casHouseFix(G.casHouseNew(), day).house; G.casStockHouseFix(house);
  const w = G.casWalletFix(G.casWalletNew(), day); w.chips = 100000000;
  const s = { house, w, day, doc: null, m: -1, t: m => at(day, hh, m) };
  // 走到第 m 分鐘；q 只用在第 m 分鐘，null ＝ 那一分鐘沒抓到
  s.tick = (m, q = Q) => { for (let i = s.m + 1; i <= m; i++) s.doc = G.fxDocTick(s.doc, i === m && q === null ? null : G.fxFromQuotes(i === m ? q : Q), s.t(i)); s.m = m; G.casFxApply(house, s.doc); };
  s.sweep = (m, d = day, w2 = w) => G.casFxaSweep(w2, house, d, s.t(m));
  s.tick(minutes);
  s.base = total(G, s);
  return s;
}
const total = (G, s) => G.casBookTotal(G.casBookSnap([s.w], s.house, 0, null));
// 籌碼總和不變；每種外幣：帳 ＝ 錢包（和小錢包）手上的
function books(G, s, why) {
  assert.strictEqual(total(G, s), s.base, "籌碼守恆 " + why);
  const all = [s.w].concat(s.w.cp ? G.casCopySubs(s.w) : []);
  for (const id of G.FXA_IDS) {
    const led = Object.values(G.casFxaHouseFix(s.house).led[id]).reduce((a, b) => a + b, 0);
    assert.strictEqual(led, all.reduce((a, w) => a + (w.fxa ? G.fxaOwned(w, id) : 0), 0), id + " 帳 " + why);
  }
}
const give = (G, s, id, minor) => G.fxaGet(s.w, s.house, id, minor, "test", Math.floor(G.casFxaTwd(s.house, id, minor)));

T("下一個價成交：沒抓到的分鐘不算；籌碼進海外、價差進博物館資金、拿到的量捨去", G => {
  const s = world(G), c0 = s.w.chips, ext0 = s.house.ext, b0 = s.house.budget;
  const r = G.casFxaSwap(s.w, s.house, { from: "TWD", to: "USD", amt: 330000 }, D, s.t(2));
  assert.ok(r.ok, r.reason);
  assert.strictEqual(s.w.chips, c0 - 330000); assert.strictEqual(s.w.fxa.holdTwd, 330000);
  s.sweep(2); assert.strictEqual(s.w.fxa.q.length, 1, "下一個價還沒出來");
  s.tick(3, null); s.sweep(3); assert.strictEqual(s.w.fxa.q.length, 1, "沒抓到的分鐘不成交");
  s.tick(4, Object.assign({}, Q, { USDTWD: 33.1 })); s.sweep(4);
  assert.strictEqual(s.w.fxa.q.length, 0);
  const fee = Math.ceil(330000 * 0.03 / 100 - 1e-6), got = Math.floor((330000 - fee) / 33.1 * 100);
  assert.strictEqual(s.w.fxa.bal.USD, got, "用下一個價 33.1");
  assert.strictEqual(s.house.budget, b0 + fee); assert.strictEqual(s.house.ext, ext0 + 330000 - fee);
  assert.strictEqual(s.w.fxa.cost.USD, 330000); assert.strictEqual(s.w.fxa.hist.length, 1); assert.strictEqual(G.casFxaTakeNotes(s.w).length, 1); assert.strictEqual(s.w.fxa.notes.length, 0);
  books(G, s, "換美金");
});
T("換回台幣：海外付、匯兌賺賠；美金可以付兩位小數；全部", G => {
  const s = world(G); give(G, s, "USD", 100000);
  const c0 = s.w.chips; s.base = total(G, s);
  assert.ok(G.casFxaSwap(s.w, s.house, { from: "USD", to: "TWD", amt: "123.45" }, D, s.t(2)).ok);
  assert.strictEqual(s.w.fxa.bal.USD, 100000 - 12345); assert.strictEqual(s.w.fxa.hold.USD, 12345);
  s.tick(3); s.sweep(3);
  const net = Math.floor(123.45 * 33 * (1 - 0.03 / 100));
  assert.strictEqual(s.w.chips, c0 + net);
  assert.strictEqual(s.w.fxa.gain, net - Math.floor(33000 * 12345 / 100000), "匯兌賺賠 ＝ 拿回的 － 那些美金的成本");
  assert.ok(G.casFxaSwap(s.w, s.house, { from: "USD", to: "TWD", amt: "max" }, D, s.t(3)).ok);
  assert.strictEqual(s.w.fxa.bal.USD, 0); s.tick(4); s.sweep(4);
  assert.strictEqual(G.fxaOwned(s.w, "USD"), 0); assert.strictEqual(s.w.fxa.cost.USD, 0);
  books(G, s, "換回");
});
T("外幣互換：不動籌碼、三個報價同一分鐘、成本帶過去", G => {
  const s = world(G); give(G, s, "USD", 1000000); s.base = total(G, s);
  const c0 = s.w.chips, cost = s.w.fxa.cost.USD;
  assert.ok(G.casFxaSwap(s.w, s.house, { from: "USD", to: "JPY", amt: 10000 }, D, s.t(2)).ok);
  s.tick(3); s.sweep(3);
  assert.strictEqual(s.w.chips, c0); assert.strictEqual(s.w.fxa.bal.JPY, Math.floor(10000 * 160 * (1 - 0.02 / 100) + 1e-6));
  assert.strictEqual(s.w.fxa.cost.JPY, cost);
  assert.ok(G.casFxaSwap(s.w, s.house, { from: "JPY", to: "EUR", amt: "max" }, D, s.t(3)).ok);
  s.tick(4); s.sweep(4);
  assert.ok(s.w.fxa.bal.EUR > 0 && s.w.fxa.bal.EUR < 1000000 / 1.08, "只會少一點價差");
  books(G, s, "互換");
});
T("下單的檢查：同一種錢、看不懂、太少、不夠、沒新價、匯率太舊", G => {
  const s = world(G), sw = a => G.casFxaSwap(s.w, s.house, a, D, s.t(2));
  assert.strictEqual(sw({ from: "TWD", to: "TWD", amt: 5000 }).reason, G.CAS_FXA.same);
  assert.strictEqual(sw({ from: "TWD", to: "GBP", amt: 5000 }).reason, G.CAS_FXA.bad);
  assert.strictEqual(sw({ from: "TWD", to: "USD", amt: -1 }).reason, G.CAS_FXA.bad);
  assert.ok(!sw({ from: "TWD", to: "USD", amt: G.NUM.casino.fxa.minTwd - 1 }).ok);
  assert.ok(!sw({ from: "USD", to: "TWD", amt: 1 }).ok);
  s.w.chips = 500; assert.ok(!sw({ from: "TWD", to: "USD", amt: 5000 }).ok);
  assert.strictEqual(G.casFxaSwap(s.w, s.house, { from: "TWD", to: "USD", amt: 500 }, D, s.t(30)).reason, G.CAS_FXA.stale, "匯率很久沒更新");
  // 單一分鐘沒新價不擋（12-07 翊文買美股被擋）：排得進去，但那一分鐘不成交；連續超過 staleMin 分鐘才擋；新價來了才成交
  const N = G.NUM.casino.fx.staleMin, ask = m => G.casFxaSwap(s.w, s.house, { from: "TWD", to: "USD", amt: 5000 }, D, s.t(m));
  s.w.chips = 100000;
  s.tick(3, null); const one = ask(3); assert.ok(one.ok, one.reason);
  s.sweep(3); assert.strictEqual(s.w.fxa.q.length, 1, "沒新價的那一分鐘不成交");
  for (let m = 4; m < 3 + N; m++) s.tick(m, null);
  assert.ok(ask(2 + N).ok, "連續 " + N + " 分鐘還不擋");
  s.tick(3 + N, null); assert.strictEqual(ask(3 + N).reason, G.CAS_FXA.stale, "超過 staleMin 分鐘才擋");
  s.sweep(3 + N); assert.strictEqual(s.w.fxa.q.length, 2, "一直沒新價：兩張都還排著");
  s.tick(4 + N); s.sweep(4 + N); assert.strictEqual(s.w.fxa.q.length, 0, "新價來了才成交");
});
T("上限：只擋台幣換外幣、排著的算進去、隨信用放大", G => {
  const s = world(G), lim = G.NUM.casino.fxa.capLimit, sw = a => G.casFxaSwap(s.w, s.house, a, D, s.t(2));
  assert.ok(!sw({ from: "TWD", to: "USD", amt: lim + 1 }).ok);
  assert.ok(sw({ from: "TWD", to: "USD", amt: "max" }).ok);
  assert.strictEqual(s.w.fxa.holdTwd, lim);
  assert.ok(!sw({ from: "TWD", to: "JPY", amt: 5000 }).ok, "排著的算進去");
  assert.ok(!sw({ from: "TWD", to: "JPY", amt: "max" }).ok);
  s.w.lev = { cr: { pts: G.NUM.casino.stockLev.credit.ptsPerLevel } };
  assert.strictEqual(G.casFxaCapLimit(s.w), Math.floor(lim * (100 + G.NUM.casino.stockLev.stepPct) / 100));
  assert.ok(sw({ from: "TWD", to: "JPY", amt: 5000 }).ok);
  give(G, s, "EUR", 1000000000);
  assert.ok(sw({ from: "EUR", to: "USD", amt: 1000 }).ok, "超過上限照樣能外幣互換");
  assert.ok(sw({ from: "EUR", to: "TWD", amt: 1000 }).ok, "換回台幣永遠可以");
});
T("欠錢和逾期：台幣換外幣擋；換回可以；排了之後欠錢就取消退回", G => {
  const s = world(G); give(G, s, "USD", 100000);
  s.w.loan.list.push({ id: 1, amt: 1000, owe: 1100, day: "2026-11-01", due: "2026-11-08" });
  assert.strictEqual(G.casFxaSwap(s.w, s.house, { from: "TWD", to: "USD", amt: 5000 }, D, s.t(2)).reason, G.CAS_FXA.owe);
  assert.ok(G.casFxaSwap(s.w, s.house, { from: "USD", to: "TWD", amt: 100 }, D, s.t(2)).ok);
  s.w.loan.list = [];
  const c0 = s.w.chips; s.base = total(G, s);
  assert.ok(G.casFxaSwap(s.w, s.house, { from: "TWD", to: "JPY", amt: 5000 }, D, s.t(2)).ok);
  s.w.loan.list.push({ id: 2, amt: 1000, owe: 1100, day: "2026-11-01", due: "2026-11-08" });
  s.tick(3); s.sweep(3);
  assert.strictEqual(s.w.fxa.bal.JPY, 0); assert.ok(s.w.chips >= c0, "鎖住的籌碼退回");
  assert.ok(s.w.fxa.notes.includes(G.CAS_FXA.fillOwe));
  books(G, s, "欠錢取消");
});
T("週末休市不能下單、取消；週一 09:00 前有台幣的不成交，外幣之間照成交", G => {
  const s = world(G);
  assert.strictEqual(G.casFxaSwap(s.w, s.house, { from: "TWD", to: "USD", amt: 5000 }, "2026-12-05", at("2026-12-05", 10)).reason, G.CAS_FXA.halt);
  G.casFxaFix(s.w).o.push({ k: "swap", no: 9, from: "TWD", to: "USD", amt: 5000, lock: 5000, day: D, idx: 60, rate: 30, pair: "USD-TWD", exp: "2026-12-10" });
  assert.strictEqual(G.casFxaCancel(s.w, s.house, 9, "2026-12-05", at("2026-12-05", 10)).reason, G.CAS_FXA.halt);
  const m = world(G, 5, "2026-12-07", 8); give(G, m, "USD", 100000); m.base = total(G, m);
  assert.ok(G.casFxaSwap(m.w, m.house, { from: "TWD", to: "USD", amt: 5000 }, m.day, m.t(5)).ok);
  assert.ok(G.casFxaSwap(m.w, m.house, { from: "USD", to: "EUR", amt: 500 }, m.day, m.t(5)).ok);
  m.tick(6); m.sweep(6);
  assert.deepStrictEqual(plain(m.w.fxa.q.map(x => x.from)), ["TWD"]);
  m.tick(59); m.sweep(59); assert.strictEqual(m.w.fxa.q.length, 1);
  m.tick(60, Object.assign({}, Q, { USDTWD: 34 })); m.sweep(60); assert.strictEqual(m.w.fxa.q.length, 0);
  assert.strictEqual(m.w.fxa.hist[m.w.fxa.hist.length - 1].time, "09:00");
  books(G, m, "週一");
});
T("掛單：方向檢查；碰到之後用下一個價；玩家不在線上補算結果一樣", G => {
  const run = live => {
    const s = world(G), od = a => G.casFxaOrder(s.w, s.house, Object.assign({ from: "TWD", to: "USD", amt: 330000, rate: 32.9, days: 2 }, a), D, s.t(2));
    assert.strictEqual(od({ rate: 33.1 }).reason, G.CAS_FXA.rateSide);
    assert.strictEqual(od({ rate: "x" }).reason, G.CAS_FXA.rateBad);
    assert.ok(!od({ days: G.NUM.casino.fxa.orderDays + 1 }).ok);
    assert.ok(od().ok);
    for (const [m, v] of [[3, 32.95], [4, 32.88], [5, 32.96], [6, 32.5]]) { s.tick(m, Object.assign({}, Q, { USDTWD: v })); if (live) s.sweep(m); }
    s.sweep(6); books(G, s, "掛單"); assert.strictEqual(s.w.fxa.o.length, 0);
    return [s.w.chips, s.w.fxa.bal.USD, s.house.budget];
  };
  const a = run(true), b = run(false);
  assert.deepStrictEqual(a, b);
  assert.strictEqual(a[1], Math.floor((330000 - 99) / 32.96 * 100), "第 4 分鐘碰到，用第 5 分鐘的價");
});
T("掛單：外幣換出要掛得比現在高；交叉匯率；到期取消、不收費", G => {
  const s = world(G); give(G, s, "USD", 100000); s.base = total(G, s);
  assert.strictEqual(G.casFxaOrder(s.w, s.house, { from: "USD", to: "JPY", amt: 500, rate: 159, days: 1 }, D, s.t(2)).reason, G.CAS_FXA.rateSide);
  assert.ok(G.casFxaOrder(s.w, s.house, { from: "USD", to: "JPY", amt: 500, rate: 161, days: 1 }, D, s.t(2)).ok);
  s.tick(3, Object.assign({}, Q, { USDJPY: 161.5 })); s.tick(4, Object.assign({}, Q, { USDJPY: 161.2 })); s.sweep(4);
  assert.strictEqual(s.w.fxa.bal.JPY, Math.floor(500 * 161.2 * (1 - 0.02 / 100) + 1e-6));
  const c0 = s.w.chips;
  assert.ok(G.casFxaOrder(s.w, s.house, { from: "TWD", to: "USD", amt: 5000, rate: 20, days: 1 }, D, s.t(4)).ok);
  assert.ok(G.casFxaOrder(s.w, s.house, { from: "USD", to: "TWD", amt: 100, rate: 40, days: 1 }, D, s.t(4)).ok);
  const usd = G.fxaOwned(s.w, "USD");
  s.sweep(4, "2026-12-05");
  assert.strictEqual(s.w.fxa.o.length, 0); assert.strictEqual(s.w.chips, c0); assert.strictEqual(s.w.fxa.bal.USD, usd); assert.strictEqual(s.w.fxa.holdTwd, 0);
  books(G, s, "到期");
});
T("掛單取消：下一個價才生效；那個價碰到照樣成交", G => {
  const run = (v3, v4) => {
    const s = world(G), c0 = s.w.chips;
    const r = G.casFxaOrder(s.w, s.house, { from: "TWD", to: "USD", amt: 5000, rate: 32.9, days: 2 }, D, s.t(2));
    assert.ok(G.casFxaCancel(s.w, s.house, r.no, D, s.t(2)).ok);
    s.sweep(2); assert.strictEqual(s.w.fxa.o.length, 1, "還在");
    s.tick(3, Object.assign({}, Q, { USDTWD: v3 })); s.tick(4, Object.assign({}, Q, { USDTWD: v4 })); s.sweep(4);
    books(G, s, "取消");
    return { s, c0 };
  };
  const a = run(32.8, 32.85); assert.ok(a.s.w.fxa.bal.USD > 0, "下一個價碰到：成交");
  const b = run(33, 32.8); assert.strictEqual(b.s.w.fxa.bal.USD, 0); assert.strictEqual(b.s.w.chips, b.c0); assert.strictEqual(b.s.w.fxa.o.length, 0);
});
T("下單那天的價已經沒留了：一直等，不改用現在的價（另存和讀回在 fxa_keep.test.cjs）", G => {
  const s = world(G);
  assert.ok(G.casFxaSwap(s.w, s.house, { from: "TWD", to: "USD", amt: 5000 }, D, s.t(2)).ok);
  s.w.fxa.q[0].day = "2026-11-02";
  s.sweep(2); s.tick(3); s.sweep(3);
  assert.strictEqual(s.w.fxa.q.length, 1); assert.strictEqual(s.w.fxa.q[0].day, "2026-11-02"); assert.strictEqual(s.w.fxa.bal.USD, 0);
  books(G, s, "舊單");
});
T("排給別的系統：buy 換好交給 fill；ready 不過整張取消退回；sellBack 換回籌碼", G => {
  const s = world(G), seen = [];
  let ok = true;
  G.FXA_FILL.buy = { ready: () => (ok ? true : "收盤了"), fill: (w, house, q, usd) => { seen.push([q.sid, usd, q.lock]); G.fxaSpend(w, house, "USD", usd, "testBuy"); return ["買到了"]; } };
  const q = a => G.casFxaQueue(s.w, s.house, Object.assign({ kind: "buy", from: "TWD", to: "USD", amt: 330000, sid: "x", name: "甲", n: 3 }, a), D, s.t(s.m));
  assert.ok(!q({ from: "USD" }).ok); assert.ok(!q({ amt: s.w.chips + 1 }).ok);
  const big = world(G);
  assert.ok(G.casFxaQueue(big.w, big.house, { kind: "lev", from: "TWD", to: "USD", amt: G.NUM.casino.fxa.capLimit + 1000 }, D, big.t(2)).ok, "不受外幣上限");
  const r = q(); assert.ok(r.ok, r.reason); assert.strictEqual(r.q.n, 3);
  s.tick(3); s.sweep(3);
  assert.deepStrictEqual(plain(seen), [["x", 999700, 330000]]); assert.ok(s.w.fxa.notes.includes("買到了"));
  books(G, s, "buy");
  ok = false; const c0 = s.w.chips; assert.ok(q().ok); s.tick(4); s.sweep(4);
  assert.strictEqual(s.w.chips, c0); assert.strictEqual(seen.length, 1); assert.ok(s.w.fxa.notes.some(x => x.includes("籌碼退回")));
  give(G, s, "USD", 10000); s.base = total(G, s);
  const c1 = s.w.chips;
  assert.ok(G.casFxaQueue(s.w, s.house, { kind: "sellBack", from: "USD", to: "TWD", amt: 10000, sid: "x", name: "甲" }, D, s.t(4)).ok);
  assert.strictEqual(G.casFxaView(s.w, s.house, D, s.t(4)).queue[0].amt, 100);
  s.tick(5); s.sweep(5); assert.strictEqual(s.w.chips, c1 + Math.floor(100 * 33 * (1 - 0.0003)));
  s.w.chips = -1; assert.strictEqual(q({ kind: "lev" }).reason, G.CAS_FXA.owe);
});
T("跟單的小錢包也能排單、成交，帳照樣對得上", G => {
  const s = world(G); s.w.bond = Object.assign(s.w.bond || {}, { born: "2026-11-01" });
  assert.ok(G.casCopyLeadPut(s.w, 2000000, D, s.house).ok); s.base = total(G, s);
  const L = s.w.cp.lead;
  G.FXA_FILL.buy = { ready: () => true, fill: () => [] };
  assert.ok(G.casFxaQueue(L, s.house, { kind: "buy", from: "TWD", to: "USD", amt: 330000, name: "甲" }, D, s.t(2)).ok);
  books(G, s, "小錢包排隊");
  s.tick(3); s.sweep(3, D, L); assert.strictEqual(L.fxa.bal.USD, 999700);
  assert.ok(G.casFxaQueue(L, s.house, { kind: "sellBack", from: "USD", to: "TWD", amt: 999700, name: "甲" }, D, s.t(3)).ok);
  s.tick(4); s.sweep(4, D, L); assert.strictEqual(G.fxaOwned(L, "USD"), 0);
  books(G, s, "小錢包換回");
});
T("錢包是負的：外幣照即時中間價扣價差換回來，只換需要的；不夠再退排著的籌碼", G => {
  const s = world(G); give(G, s, "USD", 100000); s.base = total(G, s);
  assert.ok(G.casFxaSwap(s.w, s.house, { from: "TWD", to: "JPY", amt: 50000 }, D, s.t(2)).ok);
  const move = s.w.chips + 10000; s.w.chips -= move; s.house.bankroll += move; // 欠 10,000
  s.sweep(2);
  assert.ok(s.w.chips >= 0 && s.w.chips < 40, "剛好補滿：" + s.w.chips);
  assert.ok(s.w.fxa.bal.USD > 0 && s.w.fxa.bal.USD < 100000); assert.strictEqual(s.w.fxa.holdTwd, 50000, "外幣夠就不動排著的");
  books(G, s, "強制換回");
  const r = G.casFxaLiquidate(s.w, s.house, 1000000, D, s.t(2));
  assert.strictEqual(G.fxaOwned(s.w, "USD"), 0); assert.strictEqual(s.w.fxa.q.length, 0); assert.ok(r.got > 50000 && r.got < 1000000);
  books(G, s, "全部換回");
});
T("鎖在單子裡的外幣也換得回來，只動需要的部分", G => {
  const s = world(G); give(G, s, "USD", 100000); s.base = total(G, s);
  assert.ok(G.casFxaOrder(s.w, s.house, { from: "USD", to: "TWD", amt: "max", rate: 40, days: 2 }, D, s.t(2)).ok);
  const r = G.casFxaLiquidate(s.w, s.house, 3300, D, s.t(2));
  assert.ok(r.got >= 3300 && r.got < 3340);
  assert.strictEqual(s.w.fxa.o.length, 1); assert.strictEqual(s.w.fxa.bal.USD, 0); assert.ok(s.w.fxa.hold.USD > 89000);
  books(G, s, "鎖住的");
});
T("借款到期扣款：莊家有匯率就先把外幣換回來", G => {
  const s = world(G); give(G, s, "USD", 100000);
  s.w.loan.list.push({ id: 1, amt: 1000, owe: 1100, day: "2026-11-20", due: "2026-12-03" });
  s.w.chips = 100; G.casLoanRoll(s.w, D); assert.ok(s.w.chips < 0); s.base = total(G, s);
  G.casLoanToHouse(s.w, s.house);
  assert.ok(s.w.chips >= 0); books(G, s, "到期扣款");
});
T("淨值算外幣和鎖住的籌碼；畫面欄位", G => {
  const s = world(G), n0 = G.casNetWorth(s.w, s.house);
  assert.ok(G.casFxaSwap(s.w, s.house, { from: "TWD", to: "USD", amt: 330000 }, D, s.t(2)).ok);
  assert.strictEqual(G.casNetWorth(s.w, s.house), n0, "排著的不影響淨值");
  s.tick(3); s.sweep(3);
  assert.ok(Math.abs(G.casNetWorth(s.w, s.house) - (n0 - 99)) <= 1);
  assert.strictEqual(G.casBankHall(s.w, D, s.house, s.t(3)).net, G.casNetWorth(s.w, s.house));
  const v = G.casFxaView(s.w, s.house, D, s.t(3));
  assert.deepStrictEqual(Object.keys(v).sort(), ["blocked", "cap", "cash", "curs", "gain", "hist", "minTwd", "notes", "on", "open", "orderDays", "orders", "pairs", "queue", "rates", "total"]);
  assert.deepStrictEqual(plain(v.curs.map(c => [c.id, c.sym])), [["USD", "$"], ["JPY", "¥"], ["EUR", "€"]]);
  assert.strictEqual(v.curs[0].spread, G.NUM.casino.fxa.spread["USD-TWD"]);
  assert.strictEqual(v.curs[0].bal, 9997); assert.strictEqual(v.curs[0].cost, 330000); assert.strictEqual(v.pairs.length, 6); assert.strictEqual(v.cash, s.w.chips);
  assert.ok(Math.abs(v.pairs.find(p => p.id === "USD-JPY").rate - 160) < 1e-9);
});
T("開關關著：動作回 off、畫面 null、沒有帳戶的錢包完全不變", G => {
  const s = world(G); G.NUM.casino.fxa.on = false; delete s.w.fxa;
  const a = { from: "TWD", to: "USD", amt: 5000 };
  for (const r of [G.casFxaSwap(s.w, s.house, a, D, s.t(2)), G.casFxaOrder(s.w, s.house, a, D, s.t(2)), G.casFxaCancel(s.w, s.house, 1, D, s.t(2)), G.casFxaQueue(s.w, s.house, Object.assign({ kind: "buy" }, a), D, s.t(2))]) assert.strictEqual(r.reason, G.CAS_FXA.off);
  assert.strictEqual(G.casFxaView(s.w, s.house, D, s.t(2)), null);
  s.w.chips = -500;
  assert.strictEqual(G.casFxaSweep(s.w, s.house, D, s.t(2)).length, 0);
  G.casLoanToHouse(s.w, s.house);
  assert.strictEqual(G.casNetWorth(s.w, s.house), -500);
  assert.strictEqual(s.w.fxa, undefined); assert.strictEqual(s.w.chips, -500);
});
T("零頭：全部換回籌碼不受最低金額限制，打數字的照擋", G => {
  const s = world(G); give(G, s, "USD", 5); s.base = total(G, s);
  assert.ok(!G.casFxaSwap(s.w, s.house, { from: "USD", to: "TWD", amt: 0.05 }, D, s.t(2)).ok);
  const r = G.casFxaSwap(s.w, s.house, { from: "USD", to: "TWD", amt: "max" }, D, s.t(2));
  assert.ok(r.ok, r.reason); s.tick(3); s.sweep(3); assert.strictEqual(s.w.fxa.bal.USD, 0); books(G, s, "零頭");
});
console.log(`${pass} passed, ${fail} failed（外資帳戶換匯）`);
process.exit(fail ? 1 : 0);
