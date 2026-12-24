// 收支紀錄（翊文 12-11，shared/casino/cashflow.js）：node test/casino/cashflow.test.cjs（npm test 也會跑）
// 只多記不動錢、同類併筆、別處改的記成 other、只留 7 天和上限、壞資料。
const assert = require("assert");
let pass = 0, fail = 0;
const load = () => require("../load_shared.cjs").load();
const T = (name, fn) => { const G = load(); try { fn(G); pass++; } catch (e) { fail++; console.error("✗ " + name + "\n  " + (e && e.stack || e)); } };
const D = "2026-12-11", t0 = Date.parse(D + "T12:00:00+08:00");

T("第壹次只記起點，以前的不補", G => {
  const w = { chips: 1000 };
  G.casCfStart(w, D, t0);
  assert.strictEqual(w.cf.length, 0); assert.strictEqual(w.cfc, 1000); assert.strictEqual(w.chips, 1000);
});
T("記進出、30 分鐘內同壹類併成壹筆，不改籌碼", G => {
  const w = { chips: 1000 };
  G.casCfStart(w, D, t0);
  w.chips = 800; G.casCfMark(w, "deal", D, t0);
  w.chips = 1300; G.casCfMark(w, "deal", D, t0 + 60e3);
  assert.strictEqual(w.chips, 1300);
  assert.strictEqual(w.cf.length, 1);
  assert.strictEqual(w.cf[0].i, 500); assert.strictEqual(w.cf[0].o, 200); assert.strictEqual(w.cf[0].n, 2);
  w.chips = 1200; G.casCfMark(w, "deal", D, t0 + 3600e3);
  assert.strictEqual(w.cf.length, 2, "隔太久另記壹筆");
  G.casCfMark(w, "deal", D, t0 + 3600e3);
  assert.strictEqual(w.cf.length, 2, "沒差額不記");
});
T("別處改的記成 other，進出加起來等於籌碼的變化", G => {
  const w = { chips: 1000 };
  G.casCfStart(w, D, t0);
  w.chips = 700; // 牌桌、館友之類
  G.casCfStart(w, D, t0 + 1000);
  w.chips = 900; G.casCfMark(w, "bank:take", D, t0 + 2000);
  assert.strictEqual(w.cf[0].k, "other");
  assert.strictEqual(w.cf.reduce((n, r) => n + r.i - r.o, 0), w.chips - 1000);
});
T("真的存活存：記壹筆，錢照舊", G => {
  const w = G.casWalletNew();
  const n = G.NUM.casino.bank.min;
  w.chips = n * 10;
  G.casCfStart(w, D, t0);
  assert.ok(G.casBankPut(w, n).ok);
  G.casCfMark(w, "bank:put", D, t0);
  assert.strictEqual(w.chips, n * 9);
  assert.strictEqual(w.cf[0].o, n);
});
T("只留 7 天、最多 CAS_CF_MAX 筆；給畫面的新的在前", G => {
  const w = { chips: 0 };
  G.casCfStart(w, "2026-12-01", t0);
  w.chips = 1; G.casCfMark(w, "a", "2026-12-01", t0);
  for (let i = 0; i < G.CAS_CF_MAX + 5; i++) { w.chips++; G.casCfMark(w, "k" + i, D, t0 + i); }
  assert.strictEqual(w.cf.length, G.CAS_CF_MAX);
  assert.ok(w.cf.every(r => r.d === D));
  const v = G.casCfView(w, D);
  assert.strictEqual(v.since, "2026-12-01");
  assert.strictEqual(v.list[0].k, "k" + (G.CAS_CF_MAX + 4));
  assert.strictEqual(G.casCfView(w, "2026-12-30").list.length, 0);
});
T("沒開始記的錢包、壞資料不會壞", G => {
  const w = { chips: 5 };
  G.casCfMark(w, "x", D, t0);
  assert.strictEqual(w.cf, undefined);
  assert.strictEqual(G.casCfView(w, D).list.length, 0);
});

T("跟地下撈籌碼一起用（12-14：地下也用 w.cf 記次數，撈到就整個交易失敗、沒撈到就洗掉收支紀錄）", G => {
  const w = G.casWalletFix(G.casWalletNew(), D), house = G.casHouseFix(G.casHouseNew(), D).house, B4 = id => ({ id, floor: 4 }); house.sea = 1e9;
  G.casCfStart(w, D, t0);
  w.chips += 100; G.casCfMark(w, "job", D, t0);
  const c0 = w.chips, hit = G.casCellarDive(w, house, B4("a"), D, () => 0); assert.ok(hit.ok && hit.found > 0); // 撈到
  G.casCfMark(w, "cellarDive", D, t0 + 1000);
  assert.strictEqual(w.chips, c0 + hit.found);
  assert.deepStrictEqual(Array.from(w.cf, r => [r.k, r.i]), [["job", 100], ["cellarDive", hit.found]]);
  G.casCfStart(w, D, t0 + 2000);
  assert.strictEqual(G.casCellarDive(w, house, { id: "b", floor: 1 }, D, () => 0.999999).found, 0); // 沒撈到
  G.casCfMark(w, "cellarDive", D, t0 + 2000);
  G.casCfStart(w, D, t0 + 3000); // 下一次碰到錢包：以前的紀錄還在，走過的場次也還記得
  assert.strictEqual(w.cf.length, 2);
  assert.ok(G.casCellarDive(w, house, B4("a"), D, () => 0).dup && G.casCellarDive(w, house, { id: "b", floor: 1 }, D, () => 0).dup);
});

console.log(`收支紀錄：${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
