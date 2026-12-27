// 股價比例對不上就先停那支：node test/stock/stock_ratio.test.cjs（npm test 也會跑）
// 新的前收對不上我們記的上一個收盤（股數合併、除權資料還沒到）：那支不收價、不能買賣、持股的錢不變。平常大漲大跌不停。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); G.NUM.casino.grants = []; G.NUM.casino.stock.holdPct = 0; /* 持有成本另外有測試 */ try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const D1 = "2026-11-16", D2 = "2026-11-17", D3 = "2026-11-18", D4 = "2026-11-19", ID = "handbrain";
const at = (day, idx) => Date.parse(day + "T09:00:00+08:00") + idx * 60000;
// 一個交易日：開盤一分鐘。px、prev 是真實價；回傳 doc
function open(G, doc, day, px, prev, info) {
  doc = G.twDocRoll(doc, day, 5);
  assert.ok(G.twApply(doc, G.twNeed(doc, 0), 0, { [ID]: { open: px, prev, px, lag: 0 }, islandforge: { open: 500, prev: 500, px: 500, lag: 0 } }, "祕密", "tw", info), "要做成");
  return doc;
}
// 換日：用前一天的收盤調價，再套上今天的盤中
function day(G, house, w, doc0, d, px, prev, info) {
  if (doc0) G.casStockRoll(house, d, {}, G.casStockReals(house, doc0, null));
  const doc = open(G, doc0, d, px, prev, info);
  G.casStockTwApply(house, doc, d, at(d, 0));
  G.casStockPegSync(w, house);
  return doc;
}
// 第一天：價 1000，買 10 股
function start(G) {
  const house = G.casHouseFix(G.casHouseNew(), D1).house; G.casStockHouseFix(house); G.casStockRoll(house, D1, {});
  const w = G.casWalletFix(G.casWalletNew(), D1); w.chips = 1e9;
  const doc = day(G, house, w, null, D1, 1000, 1000);
  assert.ok(G.casStockBuy(w, house, ID, 10, D1, at(D1, 0)).ok, "第一天買得到");
  return { house, w, doc };
}
const value = (G, house, w) => G.casStockFix(w).own[ID] * house.stk.px[ID];
const stopped = (G, x, d) => { assert.ok(x.doc.stale[ID], "要停"); assert.ok(G.casStockIdHalt(x.house, ID, d, at(d, 0)), "不能買賣"); assert.ok(!G.casStockSell(x.w, x.house, ID, 1, d, at(d, 0)).ok, "賣不掉"); };
const info = (ev, extra) => Object.assign({ at: Date.parse(D4 + "T12:00:00+08:00"), ev, failed: [], close: {} }, extra);
const split = (ex, r) => ({ id: ID, kind: "split", ex, amt: 0, r });
const step = (G, x, d, px, prev, i) => { x.doc = day(G, x.house, x.w, x.doc, d, px, prev, i); return x; };

T("10 併 1（資料還沒到）：停那支，價和持股的錢不變；隔天再跑還是停", G => {
  const x = start(G), v = value(G, x.house, x.w), px = x.house.stk.px[ID];
  step(G, x, D2, 10100, 10000);
  stopped(G, x, D2);
  assert.strictEqual(x.house.stk.px[ID], px); assert.strictEqual(value(G, x.house, x.w), v);
  step(G, x, D3, 10100, 10000);
  stopped(G, x, D3);
  assert.strictEqual(x.house.stk.px[ID], px); assert.strictEqual(value(G, x.house, x.w), v);
  assert.ok(!x.doc.stale.islandforge, "別支照開");
});
T("資料說今天股數合併、前收還沒調整：也停", G => {
  const x = start(G), v = value(G, x.house, x.w);
  step(G, x, D2, 2000, 1000, info([split(D2, 0.5)]));
  stopped(G, x, D2); assert.strictEqual(value(G, x.house, x.w), v);
  step(G, x, D3, 2000, 2000, info([split(D2, 0.5)]));
  assert.ok(!x.doc.stale[ID], "前收也對上了就開");
  assert.strictEqual(G.casStockFix(x.w).own[ID], 5); assert.strictEqual(value(G, x.house, x.w), v);
});
T("平常的大漲大跌（開盤就差四成）不停；前收差一點點也不停", G => {
  const x = start(G);
  step(G, x, D2, 1400, 1000); assert.ok(!x.doc.stale[ID]);
  step(G, x, D3, 800, 1430); assert.ok(!x.doc.stale[ID]);
  assert.strictEqual(x.house.stk.px[ID], 800 * G.NUM.casino.stock.peg.tw);
});
T("分割：除權資料先到就照常；晚到先停，到了才開，股數照給", G => {
  const a = start(G), v = value(G, a.house, a.w);
  step(G, a, D2, 500, 500, info([split(D2, 2)]));
  assert.ok(!a.doc.stale[ID]); assert.strictEqual(G.casStockFix(a.w).own[ID], 10, "股數由配股那段給（要有 casStockSetDiv）");
  const b = start(G);
  step(G, b, D2, 500, 500);
  stopped(G, b, D2); assert.strictEqual(value(G, b.house, b.w), v);
  G.casStockSetDiv(b.house, info([split(D2, 2)]));
  assert.ok(G.twApply(b.doc, G.twNeed(b.doc, 1), 1, { [ID]: { prev: 500, px: 500, lag: 0 } }, "祕密", "tw", info([split(D2, 2)])));
  G.casStockTwApply(b.house, b.doc, D2, at(D2, 1)); G.casStockPegSync(b.w, b.house);
  assert.ok(!b.doc.stale[ID], "資料到了就開");
  assert.strictEqual(G.casStockFix(b.w).own[ID], 20);
  assert.strictEqual(value(G, b.house, b.w), v, "總值不變");
});
T("超過門檻、沒有除權資料：過幾天、收盤沒調整也不會自己打開；寫進放行名單才開", G => {
  const x = start(G);
  step(G, x, D2, 400, 400);
  stopped(G, x, D2);
  for (const d of [D3, D4]) { step(G, x, d, 400, 400, info([], { close: { [ID]: { [D1]: 1000 } } })); stopped(G, x, d); }
  G.NUM.casino.stock.unhold = { [ID]: D2 };
  step(G, x, "2026-11-20", 400, 400);
  assert.ok(!x.doc.stale[ID] && !x.doc.hold[ID] && !x.house.stk.hold[ID], "放行了");
  step(G, x, "2026-11-23", 400, 400); assert.ok(!x.doc.stale[ID], "隔天照常");
});
T("斷很久（超過 10 天）回來價差很多：一樣停", G => {
  const x = start(G);
  step(G, x, "2026-12-14", 100, 100);
  stopped(G, x, "2026-12-14");
});
T("開盤價跟記的差兩倍、前收沒跟著調：停", G => {
  const x = start(G), v = value(G, x.house, x.w);
  step(G, x, D2, 500, 1000);
  stopped(G, x, D2); assert.strictEqual(value(G, x.house, x.w), v);
});
const minute = (G, x, d, i, row, inf) => { assert.ok(G.twApply(x.doc, G.twNeed(x.doc, i), i, row ? { [ID]: row, islandforge: { px: 500, prev: 500, lag: 0 } } : {}, "祕密", "tw", inf)); G.casStockTwApply(x.house, x.doc, d, at(d, i)); };
T("盤中才停：分鐘、收盤、換日都跑得下去，停住的價不進收盤", G => {
  const x = start(G);
  step(G, x, D2, 1000, 1000);
  const px = x.house.stk.px[ID];
  minute(G, x, D2, 1, { px: 10000, prev: 10000, lag: 0 }); // 來源的前收突然變了
  minute(G, x, D2, 2, { px: 10000, prev: 10000, lag: 0 });
  minute(G, x, D2, 3, null); // 這分鐘沒抓到
  assert.ok(x.doc.stale[ID] && x.doc.hold[ID] === D2);
  assert.strictEqual(x.house.stk.px[ID], px);
  assert.ok(G.casStockIdHalt(x.house, ID, D2, at(D2, 3)));
  const end = G.NUM.casino.stock.tw.len;
  for (let i = end; i <= end + 3; i++) { const need = G.twNeed(x.doc, i); if (need) assert.ok(G.twApply(x.doc, need, i, { [ID]: { px: 10000, prev: 10000, lag: 0 } }, "祕密", "tw")); }
  assert.strictEqual(x.doc.ser[ID][x.doc.ser[ID].length - 1], x.doc.ser[ID][0], "收盤價沒寫進去");
  const next = G.twDocRoll(x.doc, D3, 5);
  assert.strictEqual(next.ref[ID][0], 1000, "記的價還是停住以前收下的");
  assert.strictEqual(next.days[D2].close[ID], undefined);
  assert.strictEqual(next.hold[ID], D2);
  G.casStockRoll(x.house, D3, {}, G.casStockReals(x.house, next, null));
  assert.strictEqual(x.house.stk.px[ID], px);
  step(G, x, D3, 10000, 10000); stopped(G, x, D3);
});
T("停住的那支：館方投資不買也不賣", G => {
  const x = start(G);
  step(G, x, D2, 10000, 10000);
  assert.ok(x.house.stk.hold[ID]);
  x.house.bankroll = G.NUM.casino.invest.reserve + 1e9; x.house.budget = G.NUM.casino.invest.budgetKeep + 1e9;
  for (const d of [D3, D4, "2026-11-20"]) G.casInvestRun(x.house, G.casStockHouseFix(x.house), d, "祕密", 0);
  const I = G.casInvestFix(x.house), owned = Object.values(I.pool).map(p => p.own);
  assert.ok(owned.some(o => Object.keys(o).length), "有在買別支");
  assert.ok(owned.every(o => !o[ID]), "停住的不買");
});
T("停住的那支：留倉單不收過夜費；當沖單盤中不被立刻平掉", G => {
  G.NUM.casino.stockLev.levByCredit = [[0, 5]];
  const open = hold => {
    const h = G.casHouseFix(G.casHouseNew(), D1).house; h.bankroll = 500000000; G.casStockHouseFix(h).day = D1;
    const w = G.casWalletFix(G.casWalletNew(), D1); w.chips = 10000000;
    assert.ok(G.casLevOpen(w, h, { id: ID, side: "long", lev: 2, qty: 100, hold }, D1, at(D1, 10), src(true)).ok);
    h.stk.hold = { [ID]: D1 };
    return { h, w };
  };
  const src = o => ({ now: () => ({ px: 1000, idx: 0, open: o, lag: null, stale: false }), path: () => [], close: () => null });
  const a = open(false);
  G.casLevSweep(a.w, a.h, D1, at(D1, 30), src(false));
  assert.strictEqual(a.w.lev.pos.length, 1, "當沖單還在");
  const b = open(true), m = b.w.lev.pos[0].margin, c = b.w.chips;
  G.casLevSweep(b.w, b.h, D4, at(D4, 30), src(false));
  assert.strictEqual(b.w.lev.pos.length, 1); assert.strictEqual(b.w.lev.pos[0].margin, m); assert.strictEqual(b.w.chips, c, "沒收過夜費");
});
T("帶單（基金）帳戶和跟單帳戶：併股時股數照換、零頭進那個帳戶，錢不多不少", G => {
  const house = G.casHouseFix(G.casHouseNew(), D1).house, H = G.casStockHouseFix(house);
  H.day = D1; H.px[ID] = 1000; H.tw = { day: D1, st: "open" };
  const mk = () => { const w = G.casWalletFix(G.casWalletNew(), D1); w.chips = 100000000; w.bond = Object.assign(w.bond || {}, { born: "2026-11-01" }); G.casLevFix(w, D1); w.lev.cr.pts = 100; return w; };
  const lead = mk(), fan = mk();
  assert.ok(G.casCopyLeadPut(lead, 4000000, D1, house).ok !== false); G.casCopyLeadSet(lead, true, house, D1);
  assert.ok(G.casStockBuy(lead.cp.lead, house, ID, 25, D1, null).ok);
  G.casCopyFix(fan).f.L1 = { nick: "帶單的", chips: 1000000 }; G.casCopyFix(fan);
  assert.ok(G.casStockBuy(fan.cp.f.L1, house, ID, 15, D1, null).ok);
  G.casCopyTouch(lead, house, D1, at(D1, 0)); G.casCopyTouch(fan, house, D1, at(D1, 0));
  const subs = [[lead, lead.cp.lead, 2], [fan, fan.cp.f.L1, 1]];
  const before = subs.map(([, a]) => ({ v: a.chips + G.casStockFix(a).own[ID] * house.stk.px[ID] }));
  const total = () => G.casBookTotal(G.casBookSnap([lead, fan], house, 0, null)), t0 = total();
  G.casStockTwApply(house, { day: D2, sp: { [ID]: { day: D2, r: 0.1 } } }, D2, at(D2, 0));
  for (let n = 0; n < 2; n++) subs.forEach(([w, a, shares], i) => {
    G.casCopyTouch(w, house, D1, at(D1, 0));
    assert.strictEqual(G.casStockFix(a).own[ID], shares);
    assert.strictEqual(a.chips + shares * house.stk.px[ID], before[i].v, "帳戶總值不變");
  });
  assert.strictEqual(total(), t0);
});
T("美金帳戶：併股時股數照換、零頭是美金", G => {
  G.NUM.casino.fxa.on = true;
  const house = G.casHouseFix(G.casHouseNew(), D1).house, H = G.casStockHouseFix(house), US = "greeneye";
  H.day = D1; H.px[US] = 100; H.peg.dir[US] = G.NUM.casino.stock.peg.us;
  const w = G.casWalletFix(G.casWalletNew(), D1); w.chips = 1000000;
  G.casStockFix(w).own[US] = 15; G.casStockPegSync(w, house);
  const usd = G.casFxaFix(w).bal.USD;
  G.casStockUsApply(house, { day: D2, sp: { [US]: { day: D2, r: 0.1 } } }, D2, at(D2, 0));
  G.casStockPegSync(w, house); G.casStockPegSync(w, house);
  assert.strictEqual(house.stk.px[US], 1000);
  assert.strictEqual(G.casStockFix(w).own[US], 1);
  assert.strictEqual(G.casFxaFix(w).bal.USD - usd, 50000, "零頭 500 美元");
});
T("同一分鐘重跑、早上補收盤：停著的那支不會被收進去", G => {
  const x = start(G);
  step(G, x, D2, 10000, 10000);
  assert.strictEqual(G.twNeed(x.doc, 0), null);
  const doc = G.twDocRoll(x.doc, D4, 5);
  assert.ok(G.twBackfill(doc, D3, { [ID]: 10000, islandforge: 505 }, { [ID]: 10000, islandforge: 500 }));
  assert.strictEqual(doc.days[D3].close[ID], undefined);
  assert.strictEqual(doc.days[D3].close.islandforge, 505);
  assert.strictEqual(doc.ref[ID][0], 1000);
});

// ---------- 照比例換股數 ----------
const NEW = 10000, IV = "house";
// 錢包＋籌碼＋持股現在值多少
const worth = (G, house, w) => w.chips + (G.casStockFix(w).own[ID] || 0) * house.stk.px[ID];

T("10 併 1：15 股 → 1 股＋零頭 5 股的現金，總值一毛不差；掛單取消退回；重跑兩次不再換；之後才買的照新股數", G => {
  const x = start(G);
  assert.ok(G.casStockBuy(x.w, x.house, ID, 5, D1, at(D1, 0)).ok);
  const beforeOrder = x.w.chips, o = G.casStockOrder(x.w, x.house, "buy", ID, 3, 900, D1, at(D1, 0)); assert.ok(o.ok, o.reason);
  assert.ok(x.w.chips < beforeOrder, "買單鎖籌碼");
  const v = worth(G, x.house, x.w) + (beforeOrder - x.w.chips), held = x.house.stk.held[ID], i = info([split(D2, 0.1)]);
  G.casStockSetDiv(x.house, i);
  step(G, x, D2, NEW, NEW, i);
  assert.ok(!x.doc.stale[ID]);
  assert.strictEqual(x.house.stk.px[ID], NEW);
  assert.strictEqual(x.house.stk.hist[D1][ID], NEW, "舊價也換");
  assert.strictEqual(G.casStockFix(x.w).own[ID], 1);
  assert.strictEqual(G.casStockFix(x.w).orders.length, 0);
  assert.strictEqual(worth(G, x.house, x.w), v, "總值不變");
  assert.strictEqual(x.house.stk.held[ID], Math.floor(held / 10));
  const snap = JSON.stringify([x.w.chips, x.w.stk, x.house.stk.peg, x.house.stk.hist]);
  for (let k = 0; k < 2; k++) { G.casStockTwApply(x.house, x.doc, D2, at(D2, 0)); G.casStockReals(x.house, x.doc, null); G.casStockPegSync(x.w, x.house); }
  assert.strictEqual(JSON.stringify([x.w.chips, x.w.stk, x.house.stk.peg, x.house.stk.hist]), snap, "重跑不變");
  assert.ok(G.casStockBuy(x.w, x.house, ID, 7, D2, at(D2, 0)).ok);
  G.casStockPegSync(x.w, x.house);
  assert.strictEqual(G.casStockFix(x.w).own[ID], 8, "換之後才買的不再換");
  step(G, x, D3, NEW, NEW, i);
  assert.ok(!x.doc.stale[ID]); assert.strictEqual(G.casStockFix(x.w).own[ID], 8); assert.strictEqual(x.house.stk.px[ID], NEW);
});
T("1 拆 60：股數乘 60，總值不變", G => {
  const x = start(G), v = worth(G, x.house, x.w);
  step(G, x, D2, 16.67, 16.67, info([split(D2, 60)]));
  assert.ok(!x.doc.stale[ID]);
  assert.strictEqual(G.casStockFix(x.w).own[ID], 600);
  assert.ok(Math.abs(worth(G, x.house, x.w) - v) <= 6, "差超過新價的四捨五入（600 股 × 0.01）：" + (worth(G, x.house, x.w) - v));
});
T("資料晚兩天到：之前停著，到了才換；錢包隔很多天才回來也照換", G => {
  const x = start(G), v = worth(G, x.house, x.w);
  step(G, x, D2, NEW, NEW);
  stopped(G, x, D2);
  assert.strictEqual(G.casStockFix(x.w).own[ID], 10); assert.strictEqual(worth(G, x.house, x.w), v);
  const i = info([split(D2, 0.1)]);
  // 別人先碰到莊家（換日、套盤中），這個錢包沒上線
  G.casStockRoll(x.house, D4, {}, G.casStockReals(x.house, x.doc, null));
  x.doc = open(G, x.doc, D4, NEW, NEW, i);
  assert.ok(!x.doc.stale[ID]);
  G.casStockTwApply(x.house, x.doc, D4, at(D4, 0)); G.casStockPegSync(x.w, x.house);
  assert.strictEqual(G.casStockFix(x.w).own[ID], 1);
  assert.strictEqual(worth(G, x.house, x.w), v);
});
T("當天沒人碰、隔天才換日：收盤的新價不會套在舊股數上", G => {
  const x = start(G), v = worth(G, x.house, x.w), i = info([split(D2, 0.1)]);
  const d2 = open(G, x.doc, D2, NEW, NEW, i); // 只有行情文件收到了
  G.casStockRoll(x.house, D3, {}, G.casStockReals(x.house, d2, null));
  G.casStockPegSync(x.w, x.house);
  assert.strictEqual(G.casStockFix(x.w).own[ID], 1);
  assert.strictEqual(x.house.stk.px[ID], NEW);
  assert.strictEqual(worth(G, x.house, x.w), v);
});
T("槓桿單：股數、進場價、停損停利一起換，賺賠一毛不差，沒有被平掉", G => {
  G.NUM.casino.stockLev.levByCredit = [[0, 5]];
  const x = start(G);
  const r = G.casLevOpen(x.w, x.house, { id: ID, side: "long", lev: 2, qty: 100, stop: 800, take: 1500 }, D1, at(D1, 0)); assert.ok(r.ok, r.reason);
  const pos = () => G.casLevFix(x.w).pos[0], eq = p => G.casLevEquity(p, x.house.stk.px[ID]), before = eq(pos());
  pos().hold = true;
  step(G, x, D2, NEW, NEW, info([split(D2, 0.1)]));
  G.casLevSweep(x.w, x.house, D2, at(D2, 0));
  assert.strictEqual(G.casLevFix(x.w).pos.length, 1, "沒有被平掉");
  const p = pos();
  assert.deepStrictEqual([p.qty, p.entry, p.stop, p.take], [10, 10000, 8000, 15000]);
  assert.ok(Math.abs(eq(p) - before) <= 1, "權益 " + before + " → " + eq(p));
  G.casLevSweep(x.w, x.house, D2, at(D2, 0));
  assert.strictEqual(pos().qty, 10, "只換一次");
});
T("館方投資：股數照換、零頭補現金", G => {
  const x = start(G);
  const I = G.casInvestFix(x.house); I.pool[IV].own[ID] = 25; I.pool[IV].cost[ID] = 25000;
  const pnl = I.pool[IV].pnl;
  step(G, x, D2, NEW, NEW, info([split(D2, 0.1)]));
  G.casInvestFix(x.house);
  assert.strictEqual(I.pool[IV].own[ID], 2); assert.strictEqual(I.pool[IV].cost[ID], 25000);
  assert.strictEqual(I.pool[IV].pnl - pnl, 5000);
});

T("K 線：換股數那天以前的價照比例換", G => {
  const x = start(G);
  step(G, x, D2, NEW, NEW, info([split(D2, 0.1)]));
  const a = G.stockSplitHist({ days: { [D1]: { [ID]: [990, 1010, 980, 1000], islandforge: [1, 2, 3, 4] }, [D2]: { [ID]: [10000, 10100, 9900, 10000] } }, bars: { [D1]: { w: 60, [ID]: [[0, 990, 1010, 980, 1000]] } } }, x.doc.sp);
  const same = (p, q) => assert.strictEqual(JSON.stringify(p), JSON.stringify(q));
  same(a.days[D1][ID], [9900, 10100, 9800, 10000]); same(a.days[D1].islandforge, [1, 2, 3, 4]);
  same(a.days[D2][ID], [10000, 10100, 9900, 10000]); same(a.bars[D1][ID], [[0, 9900, 10100, 9800, 10000]]);
});

console.log(`股價比例：${pass} 過、${fail} 沒過`);
process.exit(fail ? 1 : 0);
