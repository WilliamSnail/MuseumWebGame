// 每天的淨值（shared/bank/net_hist.js）、館內 GDP 走勢（gdp.js 的 casGdpHistAdd）：node test/bank/net_hist.test.cjs（npm test 也會跑）
const assert = require("assert");
let pass = 0, fail = 0;
const load = () => require("../load_shared.cjs").load();
const T = (name, fn) => { const G = load(); try { fn(G); pass++; } catch (e) { fail++; console.error("✗ " + name + "\n  " + (e && e.stack || e)); } };
const J = x => JSON.parse(JSON.stringify(x));

T("壹天壹筆：同壹天蓋掉，換天接在後面，不動籌碼", G => {
  const w = { chips: 1000 };
  G.casNetMark(w, 100, "2026-12-20"); G.casNetMark(w, 150.9, "2026-12-20"); G.casNetMark(w, -30, "2026-12-23");
  assert.deepStrictEqual(J(w), { chips: 1000, nh: [["2026-12-20", 150], ["2026-12-23", -30]] });
});
T("畫面：最後壹筆是現在的淨值，不用等寫進錢包", G => {
  const w = { nh: [["2026-12-19", 80], ["2026-12-20", 100]] };
  assert.deepStrictEqual(J(G.casNetView(w, 130, "2026-12-20")), [{ d: "2026-12-19", n: 80 }, { d: "2026-12-20", n: 130 }]);
  assert.deepStrictEqual(J(G.casNetView({}, 5, "2026-12-20")), [{ d: "2026-12-20", n: 5 }], "第壹天只有今天");
  assert.strictEqual(w.nh[1][1], 100, "看畫面不改錢包");
});
T("只留最近的幾筆；壞資料丟掉", G => {
  const w = { nh: [null, ["x", 1], ["2026-01-01", "9"], ["2026-12-31", 7]] };
  G.casNetMark(w, 1, "2026-12-20");
  assert.deepStrictEqual(J(w.nh), [["2026-12-20", 1]], "比今天晚的也丟");
  for (let i = 0; i < G.CAS_NH_MAX + 20; i++) G.casNetMark(w, i, G.addDays("2026-12-21", i));
  assert.strictEqual(w.nh.length, G.CAS_NH_MAX); assert.strictEqual(w.nh[w.nh.length - 1][1], G.CAS_NH_MAX + 19);
  const before = J(w); G.casNetMark(w, NaN, "2027-12-20"); G.casNetMark(w, 1, null); assert.deepStrictEqual(J(w), before);
});
T("過錢包修補（casWalletFix）還在", G => {
  const w = G.casWalletNew(); G.casNetMark(w, 42, "2026-12-20");
  assert.deepStrictEqual(J(G.casWalletFix(J(w), "2026-12-21").nh), [["2026-12-20", 42]]);
});
T("GDP 走勢：照日子排、同壹天用後面給的、只留幾天；財報給得出來，舊資料沒有就是空的", G => {
  assert.deepStrictEqual(J(G.casGdpHistAdd([["2026-12-19", 5]], [["2026-12-18", 4], ["2026-12-19", 6.7]], [["壞", 1], null])), [["2026-12-18", 4], ["2026-12-19", 6]]);
  const many = []; for (let i = 0; i < 50; i++) many.push([G.addDays("2026-11-01", i), i]);
  assert.strictEqual(G.casGdpHistAdd(many).length, G.CAS_GDP_HIST);
  assert.deepStrictEqual(J(G.casBankEcon({ econ: { day: "2026-12-20", perDay: 6, b: 0, hist: [["2026-12-19", 6]] } }).hist), [{ d: "2026-12-19", gdp: 6 }]);
  assert.deepStrictEqual(J(G.casBankEcon({ econ: { day: "2026-12-20", perDay: 6, b: 0 } }).hist), []);
});
console.log(`net_hist：${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
