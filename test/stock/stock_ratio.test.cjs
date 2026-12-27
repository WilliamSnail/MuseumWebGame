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
T("台股一天價差超過 25%：之前開的留倉單那天不強平不停損，隔天照常；跌停 10% 照樣強平", G => {
  G.NUM.casino.stockLev.levByCredit = [[0, 5]];
  const run = (next, stop) => {
    const h = G.casHouseFix(G.casHouseNew(), D1).house; h.bankroll = 500000000; G.casStockHouseFix(h).day = D1;
    const w = G.casWalletFix(G.casWalletNew(), D1); w.chips = 10000000;
    let px = 1000, today = D1;
    const src = () => ({ now: () => ({ px, idx: 0, open: true, lag: null, stale: false }), path: (id, d, from) => (d === today && d !== D1 && from < 0 ? [px] : []), close: () => null });
    const r = G.casLevOpen(w, h, { id: ID, side: "long", lev: 5, qty: 100, hold: true, stop }, D1, at(D1, 10), src());
    assert.ok(r.ok, r.reason);
    const sweep = d => { today = d; G.casStockHouseFix(h).day = d; G.casLevSweep(w, h, d, at(d, 10), src()); return w.lev.pos.length; };
    px = next;
    return [sweep(D2), sweep(D3)];
  };
  assert.deepStrictEqual(run(700), [1, 0], "大跳那天留著，隔天照常");
  assert.deepStrictEqual(run(700, 950), [1, 0], "停損也一樣");
  assert.deepStrictEqual(run(900), [0, 0], "跌停照樣強平");
  assert.deepStrictEqual(run(900, 950), [0, 0], "跌停照樣停損");
});
T("大跳那天放過以後的換日：在線、隔天才回來、後天才回來，都不照那天的價平；做多做空一樣", G => {
  G.NUM.casino.stockLev.levByCredit = [[0, 5]];
  const run = (side, jump, later, days) => {
    const h = G.casHouseFix(G.casHouseNew(), D1).house; h.bankroll = 500000000; G.casStockHouseFix(h).day = D1;
    const w = G.casWalletFix(G.casWalletNew(), D1); w.chips = 10000000;
    let today = D1; const P = { [D1]: 1000, [D2]: jump, [D3]: later, [D4]: later };
    const src = () => ({ now: () => ({ px: P[today], idx: 0, open: true, lag: null, stale: false }), path: (id, d, from) => (d !== D1 && from < 0 && d <= today ? [P[d]] : []), close: () => null });
    const r = G.casLevOpen(w, h, { id: ID, side, lev: 5, qty: 100, hold: true }, D1, at(D1, 10), src());
    assert.ok(r.ok, r.reason);
    return days.map(d => { today = d; G.casStockHouseFix(h).day = d; const o = G.casLevSweep(w, h, d, at(d, 10), src()); return o.length ? o[0].px : "在"; });
  };
  for (const [side, jump] of [["long", 700], ["short", 1300]]) {
    const L = side + " ";
    assert.deepStrictEqual(run(side, jump, 1000, [D2, D3]), ["在", "在"], L + "價回來：在線");
    assert.deepStrictEqual(run(side, jump, 1000, [D3]), ["在"], L + "價回來：隔天才回來");
    assert.deepStrictEqual(run(side, jump, 1000, [D4]), ["在"], L + "價回來：後天才回來");
    assert.deepStrictEqual(run(side, jump, jump, [D2, D3]), ["在", jump], L + "價沒回來：隔天照常");
    assert.deepStrictEqual(run(side, jump, jump, [D3]), [jump], L + "價沒回來：離線");
  }
});
T("週五大跳、週末休市：週一價回來就保住，沒回來才平；做多做空、在線離線一樣", G => {
  G.NUM.casino.stockLev.levByCredit = [[0, 5]];
  const TH = "2026-11-19", FR = "2026-11-20", SA = "2026-11-21", SU = "2026-11-22", MO = "2026-11-23";
  const run = (side, jump, mon, days) => {
    const h = G.casHouseFix(G.casHouseNew(), TH).house; h.bankroll = 500000000; G.casStockHouseFix(h).day = TH;
    const w = G.casWalletFix(G.casWalletNew(), TH); w.chips = 10000000;
    let today = TH; const P = { [TH]: 1000, [FR]: jump, [MO]: mon };
    const src = () => ({ now: () => ({ px: P[today] || jump, idx: 0, open: !!P[today], lag: null, stale: false }), path: (id, d, from) => (d !== TH && from < 0 && d <= today && P[d] ? [P[d]] : []), close: () => null });
    const r = G.casLevOpen(w, h, { id: ID, side, lev: 5, qty: 100, hold: true }, TH, at(TH, 10), src());
    assert.ok(r.ok, r.reason);
    return days.map(d => { today = d; G.casStockHouseFix(h).day = d; const o = G.casLevSweep(w, h, d, at(d, 10), src()); return o.length ? o[0].px : "在"; });
  };
  for (const [side, jump] of [["long", 700], ["short", 1300]]) {
    const L = side + " ";
    assert.deepStrictEqual(run(side, jump, 1000, [FR, SA, SU, MO]), ["在", "在", "在", "在"], L + "價回來：在線");
    assert.deepStrictEqual(run(side, jump, 1000, [SU]), ["在"], L + "價回來：週日上線");
    assert.deepStrictEqual(run(side, jump, 1000, [MO]), ["在"], L + "價回來：週一上線");
    assert.deepStrictEqual(run(side, jump, jump, [FR, SA, SU, MO]), ["在", "在", "在", jump], L + "價沒回來：在線");
    assert.deepStrictEqual(run(side, jump, jump, [MO]), [jump], L + "價沒回來：離線");
  }
});
T("放行寫了補換、日期打錯：不放行", G => {
  const x = start(G);
  step(G, x, D2, 2000, 2000); stopped(G, x, D2);
  G.NUM.casino.stock.unhold = { [ID]: D2 };
  G.NUM.casino.stock.unholdSp = { [ID]: { day: D1, ex: D2, r: 0.5 } };
  step(G, x, D3, 2000, 2000); assert.ok(x.doc.stale[ID], "日期不對，照舊停著");
  G.NUM.casino.stock.unholdSp = { [ID]: D1 };
  step(G, x, D4, 2000, 2000); assert.ok(x.doc.stale[ID]);
});
T("沒有持股紀錄的舊錢包：換股數時不另外寫紀錄", G => {
  const x = start(G), w = x.w; G.casStockFix(w).own[ID] = 100; G.casStockPegSync(w, x.house); w.stk.dv = { done: {}, start: {}, last: null }; // 舊錢包的樣子：持股紀錄是空的
  x.house.stk.peg.ev.push({ seq: ++x.house.stk.peg.seq, id: ID, from: 1000, to: 10000, split: true, day: D2, r: 0.1, ex: D2 });
  x.house.stk.day = D3; G.casStockPegSync(w, x.house);
  assert.strictEqual(w.stk.dv.since, D3, "不從除權日起算");
  assert.strictEqual(w.stk.own[ID], 10);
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
T("股數合併資料晚超過 5 天：停住；放行並補換，股數照比例換一次", G => {
  const x = start(G), v = value(G, x.house, x.w), ev = info([split(D2, 2 / 3)]);
  for (const d of [D2, D3, D4, "2026-11-20", "2026-11-23"]) step(G, x, d, 1500, 1500);
  G.casStockSetDiv(x.house, ev); step(G, x, "2026-11-24", 1500, 1500, ev);
  stopped(G, x, "2026-11-24");
  G.NUM.casino.stock.unhold = G.NUM.casino.stock.unholdSp = { [ID]: x.doc.hold[ID] };
  step(G, x, "2026-11-25", 1500, 1500, ev); step(G, x, "2026-11-26", 1500, 1500, ev);
  assert.ok(!x.doc.stale[ID]);
  assert.strictEqual(G.casStockFix(x.w).own[ID], 6);
  assert.ok(value(G, x.house, x.w) <= v, "不多給");
});
T("換股之後才回來、除權日以前的股利又晚到：照換之前的股數發（分割、合股、配股）", G0 => {
  for (const r of [10, 60, 0.1, 1.1]) {
    const run = offline => {
      const G = load(); G.NUM.casino.grants = []; G.NUM.casino.stock.holdPct = 0;
      const x = start(G); G.casStockFix(x.w).own[ID] = 1000; x.house.stk.held[ID] = 1000; G.casStockPegSync(x.w, x.house);
      const DS = [D2, D3, D4, "2026-11-20", "2026-11-23", "2026-11-24"], other = G.casWalletFix(G.casWalletNew(), D1), c = x.w.chips;
      let paid = null;
      for (let i = 0; i < DS.length; i++) {
        const px = i >= 1 ? 1000 / r : 1000, ev = [];
        if (i >= 1) ev.push(split(D3, r));
        if (!offline || i >= 4) ev.push({ id: ID, kind: "div", ex: D2, amt: 30, r: 0 });
        G.casStockSetDiv(x.house, info(ev));
        x.doc = day(G, x.house, offline && i < 3 ? other : x.w, x.doc, DS[i], px, px, info(ev));
        for (const n of x.w.stk.notes || []) if (n.includes("除息")) paid = n.slice(n.indexOf("持有"));
        x.w.stk.notes = [];
      }
      return { own: x.w.stk.own[ID], paid, gain: x.w.chips - c };
    };
    const a = run(false), b = run(true);
    assert.ok(a.paid && a.paid.includes("1,000 股"), r + " 準時 " + a.paid);
    assert.strictEqual(b.paid, a.paid, r + " 晚到");
    assert.strictEqual(b.own, a.own, r + " 股數");
    assert.ok(b.gain <= a.gain + 1, r + " 不多給 " + (b.gain - a.gain));
  }
});
T("除息和換股前後腳：除息在前、同壹天、除息在後，上線或沒上線都照除息那天的股數", G0 => {
  const DS = [D2, D3, D4, "2026-11-20", "2026-11-23", "2026-11-24"];
  for (const r of [10, 60, 0.1, 1.5, 1.1]) for (const dd of [0, 1, 2]) for (const [late, offline] of [[false, false], [false, true], [true, true], [true, false]]) {
    const G = load(); G.NUM.casino.grants = []; G.NUM.casino.stock.holdPct = 0;
    const x = start(G); G.casStockFix(x.w).own[ID] = 1000; x.house.stk.held[ID] = 1000; G.casStockPegSync(x.w, x.house);
    const other = G.casWalletFix(G.casWalletNew(), D1), X = 1, ex = DS[dd], paid = [];
    for (let i = 0; i < DS.length; i++) {
      const px = i >= X ? Math.floor(100000 / r) / 100 : 1000, ev = [];
      if (i >= X) ev.push(split(DS[X], r));
      if (i >= (late ? 4 : dd)) ev.push({ id: ID, kind: "div", ex, amt: 30, r: 0 });
      G.casStockSetDiv(x.house, info(ev));
      x.doc = day(G, x.house, offline && i < 3 ? other : x.w, x.doc, DS[i], px, px, info(ev));
      for (const n of x.w.stk.notes || []) if (n.includes("除息")) paid.push(n);
      x.w.stk.notes = [];
    }
    const want = dd <= X ? 1000 : Math.floor(1000 * r + 1e-9), tag = "r=" + r + " 除息第" + dd + "天 " + (late ? "晚到" : "準時") + (offline ? " 沒上線" : "");
    assert.strictEqual(paid.length, 1, tag + " 發 " + paid.length + " 次");
    assert.ok(paid[0].includes("持有的 " + G.casNum(want) + " 股"), tag + " 要 " + want + "：" + paid[0]);
  }
});
T("放行可以自己寫倍數：沒有除權資料也照倍數換一次；寫錯的倍數不放行", G => {
  const x = start(G), v = value(G, x.house, x.w);
  step(G, x, D2, 1500, 1500);
  G.NUM.casino.stock.jump = 1.4; step(G, x, D3, 2250, 2250); stopped(G, x, D3);
  const held = x.doc.hold[ID];
  G.NUM.casino.stock.unhold = { [ID]: held };
  G.NUM.casino.stock.unholdSp = { [ID]: { day: held, ex: D2, r: 2 } };
  step(G, x, D4, 2250, 2250); assert.ok(x.doc.stale[ID], "2 倍不收");
  G.NUM.casino.stock.unholdSp = { [ID]: { day: held, ex: D2, r: 2 / 3 } };
  step(G, x, "2026-11-20", 2250, 2250); step(G, x, "2026-11-23", 2250, 2250);
  assert.ok(!x.doc.stale[ID]);
  assert.strictEqual(G.casStockFix(x.w).own[ID], 6);
  assert.ok(value(G, x.house, x.w) <= v * 1.5, "照倍數換了");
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

// ---------- 晚到、停住期間 ----------
T("資料晚到以前用舊價開的槓桿（當天開的也一樣）：股數和進場價照換，賺賠不變", G => {
  G.NUM.casino.stockLev.levByCredit = [[0, 5]];
  const x = start(G);
  step(G, x, D2, 1000, 1000);
  assert.ok(G.casLevOpen(x.w, x.house, { id: ID, side: "long", lev: 2, qty: 100 }, D2, at(D2, 0)).ok);
  assert.ok(G.casLevOpen(x.w, x.house, { id: ID, side: "short", lev: 2, qty: 50 }, D2, at(D2, 0)).ok);
  const list = () => G.casLevFix(x.w).pos, eq = () => list().reduce((a, p) => a + G.casLevEquity(p, x.house.stk.px[ID]), 0), before = eq();
  const i = info([split(D2, 0.1)]);
  G.casStockSetDiv(x.house, i);
  minute(G, x, D2, 1, { px: NEW, prev: NEW, lag: 0 }, i);
  assert.ok(!x.doc.stale[ID]);
  G.casLevSweep(x.w, x.house, D2, at(D2, 1));
  assert.strictEqual(list().map(p => p.qty).join(), "10,5", "兩張都還在，股數照換");
  assert.ok(Math.abs(eq() - before) <= 2, "權益 " + before + " → " + eq());
});
T("收下新比例之後那支一直沒有新價：隔天不會再換一次", G => {
  const x = start(G), v = worth(G, x.house, x.w), i = info([split(D2, 0.1)]);
  step(G, x, D2, 1000, 1000);
  G.casStockSetDiv(x.house, i);
  minute(G, x, D2, 1, { px: NEW, prev: NEW, lag: 0 }, i);
  G.casStockPegSync(x.w, x.house);
  for (const d of [D3, D4]) {
    G.casStockRoll(x.house, d, {}, G.casStockReals(x.house, x.doc, null));
    x.doc = G.twDocRoll(x.doc, d, 5);
    assert.ok(G.twApply(x.doc, G.twNeed(x.doc, 0), 0, { islandforge: { open: 500, prev: 500, px: 500, lag: 0 } }, "祕密", "tw", i));
    G.casStockTwApply(x.house, x.doc, d, at(d, 0)); G.casStockPegSync(x.w, x.house);
    assert.strictEqual(G.casStockFix(x.w).own[ID], 1);
    assert.strictEqual(x.house.stk.px[ID], NEW);
    assert.strictEqual(worth(G, x.house, x.w), v);
  }
});
T("比例接近 1、資料晚到：價只換一次", G => {
  const x = start(G);
  G.casStockRoll(x.house, D2, {});
  x.house.stk.tw = { day: D2, st: "open" };
  x.house.stk.px[ID] = x.house.stk.prev[ID] = 1250; // 價已經是新比例的
  G.casStockTwApply(x.house, { day: D2, sp: { [ID]: { day: D2, ex: D2, r: 0.8, old: 1000 / G.NUM.casino.stock.peg.tw } } }, D2, at(D2, 0));
  assert.strictEqual(x.house.stk.px[ID], 1250);
});
T("開盤價跟記的一樣、現價差很多：一樣停", G => {
  const x = start(G);
  x.doc = G.twDocRoll(x.doc, D2, 5);
  assert.ok(G.twApply(x.doc, G.twNeed(x.doc, 0), 0, { [ID]: { open: 1000, prev: 1000, px: 10000, lag: 0 }, islandforge: { open: 500, prev: 500, px: 500, lag: 0 } }, "祕密", "tw"));
  assert.ok(x.doc.hold[ID], "要停");
});
T("停住的時候掛著的單可以取消，錢退回來", G => {
  const x = start(G), chips = x.w.chips;
  const o = G.casStockOrder(x.w, x.house, "buy", ID, 3, 900, D1, at(D1, 0)); assert.ok(o.ok, o.reason);
  step(G, x, D2, NEW, NEW);
  stopped(G, x, D2);
  const r = G.casStockCancel(x.w, G.casStockFix(x.w).orders[0].no, D2, at(D2, 0), x.house); assert.ok(r.ok, r.reason);
  assert.strictEqual(x.w.chips, chips);
});
T("大分割的館方持股：股數照股數比例，不會多出幾百股", G => {
  const x = start(G), I = G.casInvestFix(x.house);
  I.pool[IV].own[ID] = 1000; I.pool[IV].cost[ID] = 1000000;
  step(G, x, D2, 16.67, 16.67, info([split(D2, 60)]));
  G.casInvestFix(x.house);
  assert.strictEqual(I.pool[IV].own[ID], 60000);
});
T("帳戶裡有停住的股票：館方基金、館友基金的申購贖回先排著，看得出在等什麼", G => {
  const x = start(G), fund = G.NUM.casino.mf.funds.find(f => f.ids.includes("greeneye"));
  x.house.stk.hold = { greeneye: D2 };
  const r = G.casMfSub(x.w, x.house, fund.id, 100000, D2, at(D2, 0)); assert.ok(r.ok && r.wait, r.reason);
  assert.ok(r.lines[0].includes("暫停買賣"), r.lines[0]);
  assert.ok(G.casMfView(x.w, x.house, D2, at(D2, 0)).funds.find(f => f.id === fund.id).held);
  const lead = G.casWalletFix(G.casWalletNew(), D2); lead.chips = 100000000; G.casLevFix(lead, D2);
  G.casCopyFix(lead).lead = lead.cp.lead || G.casCopyFix(lead).lead;
  assert.strictEqual(G.casFundPendWhy({ held: true, wait: ["tw"] }), "held");
});

T("館方基金：裡面的股票換股數，淨值不跳（價晚到、早到都一樣）", G => {
  const fund = G.NUM.casino.mf.funds.find(f => f.ids.includes("greeneye")), US = "greeneye";
  for (const [r, px] of [[0.1, 100], [60, 100], [0.1, 1000]]) { // 第三組：價早就是新比例的
    const house = G.casHouseFix(G.casHouseNew(), D1).house, H = G.casStockHouseFix(house);
    H.day = D1; H.px[US] = 100; G.casMfHouseFix(house);
    const nav = G.casMfNav(house, fund.id);
    H.px[US] = px;
    G.casStockUsApply(house, { day: D2, sp: { [US]: { day: D2, ex: D2, r, old: 100 } } }, D2, at(D2, 0));
    assert.ok(Math.abs(G.casMfNav(house, fund.id) - nav) < 0.05, "r=" + r + " px=" + px + "：" + nav + " → " + G.casMfNav(house, fund.id));
  }
});

T("停住時經理人領不走帶單帳戶的現金", G => {
  const house = G.casHouseFix(G.casHouseNew(), D1).house, H = G.casStockHouseFix(house);
  H.day = D1; H.px[ID] = 1000; H.tw = { day: D1, st: "open" };
  const w = G.casWalletFix(G.casWalletNew(), D1); w.chips = 100000000; w.bond = Object.assign(w.bond || {}, { born: "2026-11-01" }); G.casLevFix(w, D1); w.lev.cr.pts = 100;
  assert.ok(G.casCopyLeadPut(w, 4000000, D1, house).ok !== false); G.casCopyLeadSet(w, true, house, D1);
  assert.ok(G.casStockBuy(w.cp.lead, house, ID, 100, D1, null).ok);
  w.cp.lead.ext = 1;
  house.stk.hold = { [ID]: D1 };
  const c = w.chips, r = G.casCopyLeadTake(w, 100000, D1, house);
  assert.ok(!r.ok && r.reason.includes("暫停買賣"), r.reason); assert.strictEqual(w.chips, c);
  delete house.stk.hold[ID];
  assert.ok(G.casCopyLeadTake(w, 100000, D1, house).ok);
});
T("停住的當沖單隔天不照舊價平掉；恢復後照新價", G => {
  G.NUM.casino.stockLev.levByCredit = [[0, 5]];
  const h = G.casHouseFix(G.casHouseNew(), D1).house; h.bankroll = 500000000; G.casStockHouseFix(h).day = D1;
  const w = G.casWalletFix(G.casWalletNew(), D1); w.chips = 10000000;
  const src = (o, px) => ({ now: () => ({ px, idx: 0, open: o, lag: null, stale: false }), path: () => [], close: () => null });
  assert.ok(G.casLevOpen(w, h, { id: ID, side: "long", lev: 2, qty: 100 }, D1, at(D1, 10), src(true, 1000)).ok);
  h.stk.hold = { [ID]: D1 };
  G.casLevSweep(w, h, D2, at(D2, 30), src(false, 1000));
  assert.strictEqual(w.lev.pos.length, 1, "停住時不平");
  delete h.stk.hold[ID];
  const out = G.casLevSweep(w, h, D3, at(D3, 30), src(true, 900));
  assert.strictEqual(out.length, 1); assert.strictEqual(out[0].px, 900);
});

T("比例接近 1、資料晚一天：補換除權日開始時的股數；那天以後才買的不換", G => {
  const x = start(G), real = Math.round(100000 / 0.952) / 100, late = G.casWalletFix(G.casWalletNew(), D1); late.chips = 1e9;
  G.casStockPegSync(x.w, x.house);
  step(G, x, D2, real, real);
  G.casStockPegSync(late, x.house);
  assert.ok(G.casStockBuy(late, x.house, ID, 100, D2, at(D2, 0)).ok, "沒停，買得到");
  const before = 10 * 1000 * G.NUM.casino.stock.peg.tw, c = x.w.chips, i = info([split(D2, 0.952)]);
  G.casStockSetDiv(x.house, i);
  step(G, x, D3, real, real, i);
  G.casStockPegSync(x.w, x.house); G.casStockPegSync(late, x.house);
  assert.ok(!x.doc.hold || !x.doc.hold[ID]);
  assert.strictEqual(G.casStockFix(x.w).own[ID], 9);
  assert.strictEqual(G.casStockFix(late).own[ID], 100, "除權日才買的不換");
  assert.ok(Math.abs(x.w.chips - c + 9 * x.house.stk.px[ID] - before) <= 2, "總值照舊");
  step(G, x, "2026-11-19", real, real, i); G.casStockPegSync(x.w, x.house);
  assert.strictEqual(G.casStockFix(x.w).own[ID], 9, "不換第二次");
});
T("比例接近 1、晚到很多天看不出那天換過沒有：停那支", G => {
  const x = start(G), real = Math.round(100000 / 0.952) / 100, i = info([split(D2, 0.952)]);
  for (const d of [D2, D3, D4, "2026-11-20", "2026-11-23", "2026-11-24", "2026-11-25"]) step(G, x, d, real, real);
  step(G, x, "2026-11-26", real, real, i);
  assert.ok(x.doc.hold[ID], "停住");
  assert.strictEqual(G.casStockFix(x.w).own[ID], 10);
});
T("館方基金：2～50 倍分割，資料到了淨值不掉", G => {
  const fund = G.NUM.casino.mf.funds.find(f => f.ids.includes("greeneye")), US = "greeneye";
  const house = G.casHouseFix(G.casHouseNew(), D1).house, H = G.casStockHouseFix(house);
  H.day = D1; H.px[US] = 100;
  const nav = G.casMfNav(house, fund.id);
  H.day = D2; H.px[US] = 25;
  G.casStockSetDiv(house, info([{ id: US, kind: "split", ex: D2, amt: 0, r: 4 }]));
  assert.strictEqual(G.casMfNav(house, fund.id), nav);
  assert.strictEqual(G.casMfNav(house, fund.id), nav, "只調一次");
});

// 帶單、跟單、基金做高放空：同一次換股，每個帳戶的錢都不變
function accounts(G) {
  const x = start(G), mk = () => { const w = G.casWalletFix(G.casWalletNew(), D1); w.chips = 100000000; w.bond = Object.assign(w.bond || {}, { born: "2026-11-01" }); G.casLevFix(w, D1); w.lev.cr.pts = 100; return w; };
  x.lead = mk(); x.fol = mk(); x.lv = mk(); x.house.bankroll = 1e10;
  assert.ok(G.casCopyLeadPut(x.lead, 4000000, D1, x.house).ok); assert.ok(G.casCopyLeadSet(x.lead, true, x.house, D1).ok);
  assert.ok(G.casStockBuy(x.lead.cp.lead, x.house, ID, 200, D1, at(D1, 0)).ok);
  x.snap = d => G.casCopySnap(x.lead, x.house, "帶單者", d);
  const r = G.casCopyFollow(x.fol, "L1", x.snap(D1), { amt: 10000000, stop: 0 }, D1); assert.ok(r.ok, r.reason);
  G.casCopySync(x.fol.cp.f.L1, x.snap(D1), x.house, D1, at(D1, 0), undefined, x.fol);
  x.go = d => { for (const w of [x.lead, x.fol]) G.casCopyTouch(w, x.house, d, at(d, 0)); };
  x.money = () => [G.casCopyNav(x.lead.cp.lead, x.house), G.casCopyEquity(x.fol.cp.f.L1, x.house)];
  x.go(D1);
  return x;
}
T("帶單者淨值、跟單者的錢：合股、分割準時和晚一天都不變（館友基金和旅客買的基金照淨值算）", G => {
  G.NUM.casino.copy.on = true;
  for (const r of [0.1, 0.25, 4]) for (const late of [0, 1]) {
    const x = accounts(G), before = x.money(), real = Math.round(1000 / r * 100) / 100, i = info([split(D2, r)]), tag = `r=${r} 晚 ${late} 天`;
    assert.ok(G.casStockFix(x.fol.cp.f.L1).own[ID] > 0, "跟單者有這支");
    if (late) { step(G, x, D2, real, real); x.go(D2); x.money().forEach((v, k) => assert.ok(Math.abs(v / before[k] - 1) < 0.001, tag + " 停住時 " + v + " " + before[k])); }
    G.casStockSetDiv(x.house, i);
    step(G, x, late ? D3 : D2, real, real, i); x.go(late ? D3 : D2); x.go(late ? D3 : D2);
    x.money().forEach((v, k) => assert.ok(Math.abs(v / before[k] - 1) < 0.01, tag + " " + k + " " + v + " " + before[k]));
  }
});
T("有股票停住：帶單帳戶不能收申購贖回（旅客和館友基金用同一個判斷）", G => {
  G.NUM.casino.copy.on = true;
  const x = accounts(G);
  assert.ok(!G.casCopyFrozen(x.lead.cp.lead, x.house));
  step(G, x, D2, 10100, 10000);
  assert.ok(G.casCopyFrozen(x.lead.cp.lead, x.house));
});

// ---------- 隨機：什麼都有、資料什麼時候到都一樣 ----------
T("隨機：現股、槓桿多空、掛單、館方投資一起換；準時、晚一天、晚好幾天、重跑，總值差不超過零頭", G => {
  G.NUM.casino.stockLev.levByCredit = [[0, 5]];
  for (const m of ["tw", "us"]) Object.assign(G.NUM.casino.stockLev.byMk[m], { interestPct: 0, borrowPct: 0 });
  let seed = 7;
  const rnd = n => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (let k = 0; k < 48; k++) {
    const r = [0.1, 0.25, 0.5, 60, 100][rnd(5)], when = ["準時", "晚一天", "晚好幾天", "重跑"][k % 4], tag = "第 " + k + " 次 r=" + r + " " + when;
    const x = start(G), more = 20 + rnd(500), L = 100 + rnd(300), S = 100 + rnd(300);
    assert.ok(G.casStockBuy(x.w, x.house, ID, more, D1, at(D1, 0)).ok);
    assert.ok(G.casLevOpen(x.w, x.house, { id: ID, side: "long", lev: 2, qty: L, hold: true }, D1, at(D1, 0)).ok);
    assert.ok(G.casLevOpen(x.w, x.house, { id: ID, side: "short", lev: 2, qty: S, hold: true }, D1, at(D1, 0)).ok);
    const I = G.casInvestFix(x.house); I.pool[IV].own[ID] = 100 + rnd(900); I.pool[IV].cost[ID] = 1;
    const total = () => x.w.chips + (G.casStockFix(x.w).own[ID] || 0) * x.house.stk.px[ID] + G.casLevFix(x.w).pos.reduce((a, p) => a + G.casLevEquity(p, x.house.stk.px[ID]), 0)
      + (I.pool[IV].own[ID] || 0) * x.house.stk.px[ID] + I.pool[IV].pnl;
    const before = total();
    assert.ok(G.casStockOrder(x.w, x.house, "buy", ID, 3, 500, D1, at(D1, 0)).ok);
    assert.ok(G.casStockOrder(x.w, x.house, "sell", ID, 5, 3000, D1, at(D1, 0)).ok);
    const real = Math.round(1000 / r * 100) / 100, i = info([split(D2, r)]);
    const late = when === "晚一天" ? [D2] : when === "晚好幾天" ? [D2, D3, D4] : [];
    for (const d of late) step(G, x, d, real, real);
    const d = late.length === 0 ? D2 : late.length === 1 ? D3 : "2026-11-20";
    step(G, x, d, real, real, i);
    assert.ok(!x.doc.stale[ID], tag + "：要開");
    const settle = () => { G.casStockPegSync(x.w, x.house); G.casLevSweep(x.w, x.house, d, at(d, 0)); G.casInvestFix(x.house); };
    settle();
    if (when === "重跑") for (let n = 0; n < 2; n++) { G.casStockTwApply(x.house, x.doc, d, at(d, 0)); G.casStockReals(x.house, x.doc, null); settle(); }
    assert.strictEqual(G.casStockFix(x.w).orders.length, 0, tag + "：掛單取消");
    assert.strictEqual(G.casLevFix(x.w).pos.length, 2, tag + "：槓桿單都在");
    const shares = G.casStockFix(x.w).own[ID] + G.casLevFix(x.w).pos.reduce((a, p) => a + p.qty, 0) + I.pool[IV].own[ID];
    const slack = 10 + shares * 0.011; // 新價捨到分
    assert.ok(Math.abs(total() - before) <= slack, tag + "：" + before + " → " + total() + "（容許 " + Math.round(slack) + "）");
  }
});

console.log(`股價比例：${pass} 過、${fail} 沒過`);
process.exit(fail ? 1 : 0);
