// 館方基金（12-10，shared/bank/house_fund.js）：node test/bank/house_fund.test.cjs（npm test 也會跑）
// 淨值照持股的價、申購贖回守恆、手續費進博物館資金、收盤排單、贖回隔天入帳、換比例淨值不跳、上限。數字讀 NUM。
const assert = require("assert");
let pass = 0, fail = 0;
const load = () => { const G = require("../load_shared.cjs").load(); G.NUM.casino.stock.direct = false; G.NUM.casino.houseLoan.cultureDue = ""; G.NUM.casino.houseLoan.fix.on = false; return G; };
const T = (name, fn) => { const G = load(); try { fn(G); pass++; } catch (e) { fail++; console.error("✗ " + name + "\n  " + (e && e.stack || e)); } };
const D = "2026-12-10", D2 = "2026-12-11", t0 = Date.parse("2026-12-10T23:30:00+08:00");
const fresh = G => { const w = G.casWalletFix(G.casWalletNew(), D), house = G.casHouseFix(G.casHouseNew(), D).house; w.chips = 2000000000; G.casStockHouseFix(house); return { w, house }; };
const setMk = (s, mk, st, day = D) => { s.house.stk[mk] = Object.assign({}, s.house.stk[mk], { day, st, idx: 120, stale: {} }); };
const open0 = (G, s) => G.casBookOpening(G.casBookSnap([s.w], s.house, 0, null));
const gap = (G, s, op) => G.casBookGap(G.casBookSnap([s.w], s.house, 0, null), op);
const ids = (G, f) => G.NUM.casino.mf.funds.find(x => x.id === f).ids;
const bump = (G, s, f, r) => { for (const id of ids(G, f)) s.house.stk.px[id] = Math.round(s.house.stk.px[id] * r * 100) / 100; };

T("設定：四檔基金的股票都存在，每檔只有壹個市場", G => {
  const K = G.NUM.casino.mf;
  assert.strictEqual(K.funds.length, 4);
  for (const f of K.funds) {
    assert.ok(G.CAS_MF.funds[f.id] && G.CAS_MF.funds[f.id].name, "有名字：" + f.id);
    for (const id of f.ids) { assert.ok(G.STOCK_IDS.includes(id), "股票存在：" + id); assert.strictEqual(G.OUT_STOCKS.find(x => x.id === id).market, f.mk, id + " 跟基金同市場"); }
  }
});
T("淨值：起始 100，持股全漲 10% 就是 110；用昨天收盤價算 prev", G => {
  const s = fresh(G);
  assert.strictEqual(G.casMfNav(s.house, "growth"), 100);
  bump(G, s, "growth", 1.1);
  assert.ok(Math.abs(G.casMfNav(s.house, "growth") - 110) < 0.05, "漲 10%：" + G.casMfNav(s.house, "growth"));
  assert.strictEqual(G.casMfNav(s.house, "tech"), 100, "別檔不動");
});
T("申購（市場開著）：當場成交，手續費進博物館資金、其餘給海外；帳對得上", G => {
  const K = G.NUM.casino.mf, s = fresh(G); setMk(s, "us", "open");
  assert.ok(G.casMfOpen(s.house, "growth", D, t0), "美股開著");
  const op = open0(G, s), c0 = s.w.chips, b0 = s.house.budget, amt = 1000000;
  const r = G.casMfSub(s.w, s.house, "growth", amt, D, t0);
  assert.ok(r.ok && !r.wait, r.reason);
  const fee = Math.ceil(amt * K.inPct / 100);
  assert.strictEqual(s.w.chips, c0 - amt);
  assert.strictEqual(s.house.budget - b0, fee, "手續費進博物館資金");
  assert.ok(Math.abs(s.w.mf.h.growth.u - (amt - fee) / 100) < 1e-6, "單位 ＝（申購 − 手續費）÷ 淨值");
  assert.strictEqual(gap(G, s, op), 0, "守恆");
});
T("贖回：單位照當下淨值換錢，下壹個遊戲日才入帳；入帳前後都守恆", G => {
  const s = fresh(G); setMk(s, "us", "open");
  G.casMfSub(s.w, s.house, "growth", 1000000, D, t0);
  const op = open0(G, s);
  bump(G, s, "growth", 1.1);
  const nav = G.casMfNav(s.house, "growth"), u = s.w.mf.h.growth.u, c0 = s.w.chips;
  const r = G.casMfRed(s.w, s.house, "growth", { all: true }, D, t0);
  assert.ok(r.ok, r.reason);
  assert.strictEqual(s.w.chips, c0, "當天還沒入帳");
  assert.ok(!s.w.mf.h.growth, "單位沒了");
  const pay = Math.floor(u * nav * (1 - G.NUM.casino.mf.outPct / 100));
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.w.mf.due)), [{ amt: pay, d: D }]);
  assert.ok(G.casMfWaiting(s.w), "有錢沒入帳：要登記給排程碰");
  G.casMfTouch(s.w, s.house, D, t0 + 60000);
  assert.strictEqual(s.w.chips, c0, "同壹天碰到也不入帳");
  G.casHouseFix(s.house, D2);
  G.casMfTouch(s.w, s.house, D2, t0 + 6 * 3600000);
  assert.strictEqual(s.w.chips, c0 + pay, "隔天入帳");
  assert.ok(!s.w.mf, "都結清了，欄位拿掉");
  assert.strictEqual(gap(G, s, op), 0, "守恆（贖回的錢由海外付）");
});
T("收盤時：單排著、錢不先扣；開盤後碰到才用那時的淨值成交；可以取消", G => {
  const s = fresh(G); setMk(s, "us", "closed");
  const c0 = s.w.chips;
  const r = G.casMfSub(s.w, s.house, "tech", 500000, D, t0);
  assert.ok(r.ok && r.wait, "排著");
  assert.strictEqual(s.w.chips, c0, "錢還沒扣");
  assert.ok(G.casMfWaiting(s.w));
  G.casMfTouch(s.w, s.house, D, t0 + 60000);
  assert.strictEqual(s.w.mf.q.length, 1, "還沒開盤不成交");
  bump(G, s, "tech", 1.2); setMk(s, "us", "open");
  G.casMfTouch(s.w, s.house, D, t0 + 120000);
  assert.strictEqual(s.w.mf.q.length, 0, "開盤成交");
  assert.ok(Math.abs(s.w.mf.h.tech.u - Math.floor(500000 * 0.998) / G.casMfNav(s.house, "tech")) < 1e-4, "用開盤後的淨值");
  setMk(s, "us", "closed");
  const r2 = G.casMfSub(s.w, s.house, "tech", 300000, D, t0 + 180000);
  assert.ok(r2.wait);
  assert.ok(G.casMfCancel(s.w, s.w.mf.q[0].no).ok);
  assert.strictEqual(s.w.mf.q.length, 0);
});
T("排著的申購：成交時籌碼不夠就取消，不會變負", G => {
  const s = fresh(G); setMk(s, "tw", "closed");
  G.casMfSub(s.w, s.house, "defense", 1000000, D, t0);
  s.w.chips = 10;
  setMk(s, "tw", "open");
  G.casMfTouch(s.w, s.house, D, t0 + 60000);
  assert.strictEqual(s.w.chips, 10);
  assert.ok(!s.w.mf, "單取消了");
});
T("價位換比例：起始價跟著換，淨值不跳", G => {
  const s = fresh(G), id = ids(G, "growth")[0], H = s.house.stk;
  bump(G, s, "growth", 1.05);
  const nav0 = G.casMfNav(s.house, "growth"), from = H.px[id], to = Math.round(from * 0.25 * 100) / 100;
  H.peg.seq += 1; H.peg.ev.push({ seq: H.peg.seq, id, from, to }); H.px[id] = to;
  assert.ok(Math.abs(G.casMfNav(s.house, "growth") - nav0) < 0.01, "換之前 " + nav0 + "，換之後 " + G.casMfNav(s.house, "growth"));
});
T("上限：最少申購、每人每檔上限、贖回不能超過持有", G => {
  const K = G.NUM.casino.mf, s = fresh(G); setMk(s, "us", "open");
  assert.ok(!G.casMfSub(s.w, s.house, "growth", K.minAmt - 1, D, t0).ok);
  assert.ok(!G.casMfSub(s.w, s.house, "growth", K.cap + 1, D, t0).ok);
  assert.ok(!G.casMfSub(s.w, s.house, "nope", K.minAmt, D, t0).ok);
  assert.ok(!G.casMfRed(s.w, s.house, "growth", { all: true }, D, t0).ok, "沒持有不能贖回");
  G.casMfSub(s.w, s.house, "growth", 1000000, D, t0);
  setMk(s, "us", "closed");
  assert.ok(G.casMfRed(s.w, s.house, "growth", { all: true }, D, t0).ok);
  assert.ok(!G.casMfRed(s.w, s.house, "growth", { all: true }, D, t0).ok, "單位已經鎖在排著的贖回裡");
});
T("畫面資料：四檔、持有、總值、規則字", G => {
  const s = fresh(G); setMk(s, "us", "open");
  G.casMfSub(s.w, s.house, "leisure", 1000000, D, t0);
  const v = JSON.parse(JSON.stringify(G.casMfView(s.w, s.house, D, t0)));
  assert.strictEqual(v.funds.length, 4);
  const f = v.funds.find(x => x.id === "leisure");
  assert.ok(f.hold && f.hold.value > 0 && f.open && f.name && f.kind && f.desc);
  assert.strictEqual(v.total, f.hold.value);
  assert.ok(v.cfg.rule.includes(String(G.NUM.casino.mf.inPct)));
  const e = JSON.parse(JSON.stringify(G.casMfView(fresh(G).w, s.house, D, t0)));
  assert.strictEqual(e.total, 0, "沒買過也看得到四檔");
});
T("壞資料：亂掉的 w.mf 修得回來", G => {
  const s = fresh(G);
  s.w.mf = { h: { growth: { u: "x" }, nope: { u: 5 } }, q: [{ no: 1, f: "growth", k: "sub", amt: -5 }, null], due: [{ amt: 10, d: "壞" }], seq: "a" };
  G.casMfFix(s.w);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(s.w.mf)), { h: {}, q: [], seq: 0, due: [] });
});
T("近 7 日漲跌：拿 7 天前（含）最後壹個收盤算；資料不夠、換過價位比例不顯示", G => {
  const f = { ids: ["a", "b"], base: { a: 100, b: 200 }, nav: 110 };
  const days = { "2026-12-01": { a: [0, 0, 0, 90], b: [0, 0, 0, 180] }, "2026-12-03": { a: [0, 0, 0, 100], b: [0, 0, 0, 200] }, "2026-12-09": { a: [0, 0, 0, 999], b: [0, 0, 0, 999] } };
  assert.strictEqual(G.casMfWeek(f, days, "2026-12-10"), 0.1, "12-03 的淨值是 100");
  assert.strictEqual(G.casMfWeek(f, days, "2026-12-07"), null, "7 天前是 11-30：再早沒有收盤");
  assert.strictEqual(G.casMfWeek(f, days, "2026-12-08"), 0.2222, "12-01 的淨值是 90");
  assert.strictEqual(G.casMfWeek(Object.assign({}, f, { nav: 300 }), days, "2026-12-10"), null);
});
console.log(`house_fund.test：${pass} 過，${fail} 沒過`);
if (fail) process.exit(1);
