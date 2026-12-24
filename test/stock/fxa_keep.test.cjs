// 外資帳戶的排隊單不能挑回來的時間（決定 0177）：node test/stock/fxa_keep.test.cjs（npm test 也會跑）
// 排程登記的判斷、舊日子另存和讀回（很久才回來結果跟當天一樣）、資料不在就一直等（不退款、不改用現在的價）、functions 的讀寫、開關關著不讀不寫。
const assert = require("assert"), path = require("path"), fs = require("fs");
const { pathToFileURL } = require("url");
const { load } = require("../load_shared.cjs");
const { tmpDir, copyShared } = require("../tmp_dir.cjs");
let pass = 0, fail = 0;
const tests = [];
const T = (name, fn) => tests.push([name, fn]);
const D = "2026-12-04", ID = "greeneye", RATE = 32; // D 是週五
const LATER = ["2026-12-07", "2026-12-08", "2026-12-09"], MUCH = LATER.concat(["2026-12-10", "2026-12-11", "2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18"]);
const copy = x => JSON.parse(JSON.stringify(x));

// 美股、匯率一分鐘一分鐘餵；換日時照伺服器的做法另存被清掉的日子
function world(G) {
  const house = G.casHouseFix(G.casHouseNew(), D).house, H = G.casStockHouseFix(house);
  G.casStockRoll(house, D, {});
  for (const id of G.US_IDS) { H.peg.dir[id] = G.NUM.casino.stock.peg.us; H.px[id] = 100; H.prev[id] = 100; H.hist[D][id] = 100; }
  house.world = 1e11; house.bankroll = 1e9; house.budget = 1e9;
  const s = { house, fx: null, k: -1, price: 100, day: D, usOld: {}, fxOld: {} };
  s.us = { day: D, openIdx: 0, closed: false, ser: {}, prevReal: {}, R: {}, stale: {}, lag: {}, days: {}, fx: 31 };
  for (const id of G.US_IDS) { s.us.ser[id] = []; s.us.prevReal[id] = 100; }
  s.t = () => G.usOpenMs(s.day) + s.k * 60000 + 1000;
  s.go = (k, px) => {
    if (px) s.price = px;
    while (s.k < k) {
      s.k++;
      for (const id of G.US_IDS) { s.us.ser[id][s.k] = s.price / s.us.prevReal[id]; s.us.R[id] = { px: s.price, seg: s.k }; }
      const ms = s.t(), old = s.fx;
      s.fx = G.fxDocTick(old, G.fxFromQuotes({ USDTWD: RATE, USDJPY: 160, EURUSD: 1.08 }, { t: { USDTWD: ms, USDJPY: ms, EURUSD: ms } }), ms);
      for (const [d, r] of G.casFxDropped(old, s.fx)) s.fxOld[d] = copy(r);
    }
    G.casFxApply(house, s.fx); G.casStockUsApply(house, s.us, s.day, s.t());
  };
  s.next = day => {
    const prev = s.price, old = s.us;
    s.us = G.usDocRoll(old, day, 5);
    const x = G.casUsClosed(old, s.us); if (x) s.usOld[x[0]] = copy(x[1]);
    s.us.openIdx = 0; s.day = day; s.k = -1; s.us.ser = {}; s.us.R = {};
    for (const id of G.US_IDS) { s.us.ser[id] = []; s.us.prevReal[id] = prev; }
    G.casFxApply(house, s.fx); G.casStockUsSettle(house, s.us, day); G.casStockRoll(house, day, {}, G.casStockReals(house, null, s.us)); s.go(3);
  };
  s.go(2);
  s.w = G.casWalletFix(G.casWalletNew(), D); s.w.chips = 100000000;
  return s;
}
// 伺服器碰一次錢包（playCore 的順序）。saved ＝ 有沒有把另存的舊日子讀回來
function touch(G, s, saved) {
  const w = s.w, t = s.t(), need = G.casFxaNeedDays(w, s.day), fx = {}, us = {};
  if (saved) {
    for (const d of need.fx) if (!s.fx.days[d] && s.fxOld[d]) fx[d] = s.fxOld[d];
    for (const d of need.us) { const r = s.us.day === d ? s.us : s.us.days[d]; const x = r && r.ser && Object.keys(r.ser).length ? r : s.usOld[d]; if (x) us[d] = x; }
  }
  G.casStockUsOld(s.house, us);
  G.casFxApply(s.house, G.casFxWithOld(s.fx, fx));
  G.casLevSweep(w, s.house, s.day, t); G.casStockPegSync(w, s.house); G.casFxaSweep(w, s.house, s.day, t); G.casLevSweep(w, s.house, s.day, t); G.casStockMatch(w, s.house, s.day, t);
}
const order = (G, s, kind, hold) => {
  const r = kind === "spot" ? G.casStockBuy(s.w, s.house, ID, 1000, D, s.t(), { pay: "twd" }) : G.casLevOpen(s.w, s.house, { id: ID, side: "long", lev: 2, margin: 10000000, pay: "twd", hold }, D, s.t());
  assert.ok(r.ok && r.queued, r.reason);
};
const result = w => ({ chips: w.chips, own: w.stk.own[ID] || 0, cost: w.stk.cost[ID] || 0, pos: w.lev.pos.length, queue: w.fxa.q.length });

T("登記：排隊、掛單、美股掛單、子帳戶的單都算在等行情；沒有單、開關關著不算", G => {
  const s = world(G);
  assert.strictEqual(G.casFxaWaiting(s.w), false);
  order(G, s, "spot");
  assert.strictEqual(G.casFxaWaiting(s.w), true);
  const q = s.w.fxa.q[0];
  for (const w of [{ cp: { lead: { fxa: { q: [q] } } } }, { cp: { f: { u1: { fxa: { o: [q] } } } } }, { stk: { orders: [{ cur: "USD" }] } }]) assert.strictEqual(G.casFxaWaiting(w), true);
  assert.strictEqual(G.casFxaWaiting({ stk: { orders: [{ id: "x" }] } }), false, "台股掛單不算");
  s.go(3); touch(G, s, true);
  assert.strictEqual(G.casFxaWaiting(s.w), false, "成交了就不用掃");
  G.NUM.casino.fxa.on = false;
  assert.strictEqual(G.casFxaWaiting({ fxa: { q: [q] } }), false);
  assert.deepStrictEqual(copy(G.casFxaNeedDays({ fxa: { q: [q] } }, "2026-12-30")), { fx: [], us: [] });
});

for (const kind of ["spot", "lev", "levHold"]) for (const end of [130, 70]) for (const [name, days] of [["三個交易日", LATER], ["十個交易日", MUCH]]) {
  T(`籌碼付的${kind}單，漲跌到 ${end}、${name}後才回來：跟當天回來一樣照原來那一分鐘的價`, G => {
    const run = late => {
      const s = world(G); order(G, s, kind === "spot" ? "spot" : "lev", kind === "levHold");
      s.go(4); s.go(20, end);
      if (!late) touch(G, s, true);
      for (const d of days) { s.next(d); if (!late) touch(G, s, true); }
      touch(G, s, true);
      return { s, r: result(s.w) };
    };
    const a = run(false), b = run(true);
    assert.strictEqual(b.r.queue, 0, "成交了");
    if (kind === "spot") { assert.strictEqual(b.r.own, 1000); assert.strictEqual(b.r.cost, a.r.cost, "成本一樣"); }
    else assert.strictEqual(b.r.pos, a.r.pos, "部位一樣");
    if (kind === "lev") assert.strictEqual(b.s.w.fxa.bal.USD, a.s.w.fxa.bal.USD, "當沖拿回的美金一樣");
    if (kind === "levHold" && end < 100) assert.strictEqual(b.s.w.fxa.bal.USD, a.s.w.fxa.bal.USD, "強平拿回的一樣");
  });
}

for (const kind of ["spot", "lev"]) T(`另存的資料也不在：${kind}單一直等，不退款、不改用現在的價`, G => {
  const s = world(G); order(G, s, kind);
  const chips = s.w.chips;
  s.go(4); s.go(20, 70);
  for (const d of LATER) s.next(d);
  touch(G, s, false); s.go(8); touch(G, s, false);
  assert.strictEqual(s.w.chips, chips); assert.strictEqual(s.w.fxa.q.length, 1); assert.strictEqual(s.w.fxa.q[0].day, D); assert.strictEqual(s.w.lev.pos.length, 0); assert.ok(!s.w.stk.own[ID]);
  touch(G, s, true); assert.strictEqual(s.w.fxa.q.length, 0, "資料接回來就照原來的價處理");
});

T("換匯超過外匯留的天數：另存的接回來照原來的價；接不回來一直等", G => {
  const s = world(G);
  assert.ok(G.casFxaSwap(s.w, s.house, { from: "TWD", to: "USD", amt: 320000 }, D, s.t()).ok);
  s.go(3);
  for (const d of MUCH) s.next(d);
  assert.ok(s.fxOld[D] && !s.fx.days[D], "那天已經清掉、有另存");
  touch(G, s, false);
  assert.strictEqual(s.w.fxa.q.length, 1); assert.strictEqual(s.w.fxa.q[0].day, D);
  touch(G, s, true);
  assert.strictEqual(s.w.fxa.q.length, 0); assert.strictEqual(s.w.fxa.hist[0].day, D);
});

T("換匯掛單：碰到價的那天清掉了，不能當成沒碰到、到期退款", G => {
  const s = world(G), w = s.w;
  assert.ok(G.casFxaOrder(w, s.house, { from: "TWD", to: "USD", amt: 320000, rate: 31.9, days: 2 }, D, s.t()).ok);
  const chips = w.chips;
  for (const d of MUCH) s.next(d);
  touch(G, s, false);
  assert.strictEqual(w.fxa.o.length, 1, "資料不在：等"); assert.strictEqual(w.chips, chips);
  touch(G, s, true);
  assert.strictEqual(w.fxa.o.length, 0, "整段看完了沒碰到：到期"); assert.strictEqual(w.chips, chips + 320000);
});

// functions/stock/archive.js：用假的交易和資料庫跑
async function archive() {
  const dir = tmpDir("fxa-keep-");
  copyShared(path.join(dir, "shared"));
  fs.mkdirSync(path.join(dir, "stock"));
  fs.copyFileSync(path.join(__dirname, "..", "..", "functions", "stock", "archive.js"), path.join(dir, "stock", "archive.js"));
  fs.writeFileSync(path.join(dir, "package.json"), '{ "type": "module" }\n');
  const A = await import(pathToFileURL(path.join(dir, "stock", "archive.js")).href);
  const { NUM } = await import(pathToFileURL(path.join(dir, "shared", "core", "config.js")).href);
  const store = {}, log = { r: 0, w: 0 };
  const db = { doc: p => p }, tx = { get: async p => { log.r++; return { exists: !!store[p], data: () => store[p] }; }, set: (p, v) => { log.w++; store[p] = v; } };
  const w = { fxa: { q: [{ k: "lev", day: D, from: "TWD", to: "USD" }], o: [] } };
  const fxNew = { days: { "2026-12-17": {} } }, usNew = { day: "2026-12-17", days: {} };
  const usOld = { day: D, ser: {} }, usRolled = { day: "2026-12-07", days: { [D]: { openIdx: 0, ser: { greeneye: [1] } } } };
  NUM.casino.fxa.on = false;
  A.keepFxDays(tx, db, { days: { [D]: { ser: {} } } }, fxNew); A.keepUsDay(tx, db, usOld, usRolled);
  const off = await A.oldDays(tx, db, w, "2026-12-17", fxNew, usNew);
  assert.deepStrictEqual(log, { r: 0, w: 0 }, "開關關著不讀不寫"); assert.strictEqual(off.fxDoc, fxNew);
  NUM.casino.fxa.on = true;
  await A.oldDays(tx, db, { fxa: { q: [], o: [] } }, "2026-12-17", fxNew, usNew);
  assert.strictEqual(log.r, 0, "沒有單不讀");
  A.keepFxDays(tx, db, { days: { [D]: { ser: { a: [1] } } } }, fxNew); A.keepUsDay(tx, db, usOld, usRolled); A.keepUsDay(tx, db, usRolled, usRolled);
  assert.strictEqual(log.w, 2); assert.ok(store["stocksFxDays/" + D] && store["stocksUsDays/" + D]);
  const got = await A.oldDays(tx, db, w, "2026-12-17", fxNew, usNew);
  assert.deepStrictEqual(got.fxDoc.days[D], { ser: { a: [1] } }); assert.strictEqual(got.fxDoc.liveFrom, "2026-12-17"); assert.deepStrictEqual(got.us[D].ser, { greeneye: [1] });
  assert.ok(!fxNew.days[D], "不改原本（快取）的文件");
}

// 12-24：保證金帳戶的部位、單子沒算進「要不要定時看」，不上線就沒人看停損和強平
T("保證金帳戶有部位、排隊單、掛單就要定時看（子帳戶的也算）；空的、開關關著不用", G => {
  const pos = { no: 1, id: "fx_usdjpy", day: D, at: 0, qty: 1, hold: true }, q = { k: "open", day: D }, o = { id: "fx_usdjpy", day: D, exp: D, px: 1 };
  G.NUM.casino.fxm.on = true;
  for (const [name, fxm] of [["留倉部位", { pos: [pos] }], ["當沖部位", { pos: [Object.assign({}, pos, { hold: false })] }], ["排隊單", { q: [q] }], ["掛單", { o: [o] }]]) {
    assert.ok(G.casHoldNow({ fxm }), name);
    assert.ok(G.casHoldNow({ cp: { lead: { fxm } } }), name + "（帶單帳戶）"); assert.ok(G.casHoldNow({ cp: { f: { a: { fxm } } } }), name + "（跟單帳戶）");
  }
  assert.ok(!G.casHoldNow({})); assert.ok(!G.casHoldNow({ fxm: { pos: [], q: [], o: [], bal: { TWD: 5 } } }));
  assert.ok(G.casHoldNow({ lev: { pos: [{ hold: true }] } }), "原本的留倉單照舊");
  G.NUM.casino.fxm.on = false; assert.ok(!G.casHoldNow({ fxm: { pos: [pos] } }));
});
T("很久才回來：保證金帳戶的部位從上次看到的那天讀回舊的每分鐘價", G => {
  G.NUM.casino.fxm.on = true;
  const need = w => G.casFxaNeedDays(w, "2026-12-17").fx;
  const held = need({ fxm: { pos: [{ day: "2026-12-04" }], at: { d: "2026-12-07", i: 3 } } });
  assert.deepStrictEqual([held[0], held[held.length - 1]], ["2026-12-07", "2026-12-16"]);
  assert.strictEqual(need({ fxm: { pos: [{ day: "2026-12-04" }] } })[0], "2026-12-04");
  assert.ok(need({ fxm: { q: [{ k: "open", day: "2026-12-04" }] } }).includes("2026-12-04"));
  assert.ok(need({ fxm: { o: [{ day: "2026-12-04", exp: "2026-12-08" }] } }).includes("2026-12-08"));
});

(async () => {
  for (const [name, fn] of tests) { const G = load(); G.NUM.casino.grants = []; G.NUM.casino.fxa.on = true; try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 5).join("\n    ")); } }
  try { await archive(); pass++; } catch (e) { fail++; console.log("FAIL functions 的另存和讀回\n   ", e.stack.split("\n").slice(0, 5).join("\n    ")); }
  console.log(`${pass} passed, ${fail} failed（外資帳戶的排隊單不能挑時間）`);
  process.exit(fail ? 1 : 0);
})();
