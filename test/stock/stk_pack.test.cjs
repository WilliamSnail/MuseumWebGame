// 莊家文件瘦身（決定 0251）：打包再解開要一模一樣，不然錢會算錯
const assert = require("assert"), fs = require("fs"), path = require("path");
const { load } = require("../load_shared.cjs");
const G = load({ __realMoney: true });
let pass = 0, fail = 0;
const T = (n, f) => { try { f(); pass++; } catch (e) { fail++; console.log("FAIL " + n + "：" + e.message); } };
const copy = o => JSON.parse(JSON.stringify(o));
const on = f => { const s = G.NUM.casino.stock, was = s.packHouse; s.packHouse = true; try { return f(); } finally { s.packHouse = was; } };
// 存一次再讀回來（跟 Firestore 一樣走 JSON）
const trip = h => on(() => G.casStkUnpack(copy(G.casStkPack(h))));
const same = (a, b) => assert.deepStrictEqual(copy(a), copy(b)); // vm 裡的陣列跟外面的原型不同，走一次 JSON 再比
const ids = n => Array.from({ length: n }, (_, i) => "s" + i);
// 走勢：每分鐘小跳，偶爾大跳
const walk = (len, seed, p0) => { let x = seed, p = p0; return Array.from({ length: len }, () => { x = (x * 48271) % 2147483647; p = Math.max(1, Math.round((p + ((x % 7) - 3) * (x % 97 === 0 ? 40 : 0.07)) * 100) / 100); return p; }); };
const market = (n, len, days) => ({ day: "2026-12-17", st: "open", from: 3, idx: len + 2, ser: Object.fromEntries(ids(n).map((id, i) => [id, walk(len, i + 5, 90 + i * 130)])), past: Object.fromEntries(days.map((d, k) => [d, Object.fromEntries(ids(n).map((id, i) => [id, walk(len, i + 11 + k, 90 + i * 130)]))])), pastFrom: Object.fromEntries(days.map(d => [d, 0])), pastBase: {} });
const house = stk => ({ bankroll: 5, stk: Object.assign({ day: "2026-12-17", px: {} }, stk) });

T("來回完全一樣：一整天、兩天、空的、缺幾分鐘、只有部分支", () => {
  for (const tw of [market(3, 270, []), market(3, 270, ["2026-12-16"]), market(0, 0, []), market(2, 1, []), { day: "2026-12-17", ser: { a: [], b: [0, 0, -1.5, 12345678.91], c: [1.005, 2], d: [1, null, 3] }, past: { "2026-12-16": {} } }, { day: null, st: "pre", ser: {}, past: {} }]) {
    const h = house({ tw, us: market(2, 30, ["2026-12-16"]) });
    same(trip(h), h);
  }
});
T("打包不改到傳進來的莊家；開關開著，關掉原樣回傳", () => {
  const h = house({ tw: market(2, 20, []) }), before = JSON.stringify(h);
  const z = on(() => G.casStkPack(h));
  assert.ok(typeof z.stk.tw.serZ === "string" && !("ser" in z.stk.tw)); assert.strictEqual(JSON.stringify(h), before);
  const s = G.NUM.casino.stock; assert.strictEqual(s.packHouse, true, "開關開著（要退才改回 false）");
  s.packHouse = false; try { assert.strictEqual(G.casStkPack(h), h); } finally { s.packHouse = true; }
});
T("差值超過安全整數的那支照原樣放", () => {
  const h = house({ tw: { day: "2026-12-17", ser: { a: [-9e13, 9e13] }, past: {} } });
  assert.deepStrictEqual(copy(JSON.parse(on(() => G.casStkPack(h)).stk.tw.serZ).v.a), [-9e13, 9e13]); same(trip(h), h);
});
T("不是整數分的那支照原樣放，不四捨五入", () => {
  const h = house({ tw: { day: "2026-12-17", ser: { a: [1.005, 2], b: [3, 4] }, past: {} } });
  const v = JSON.parse(on(() => G.casStkPack(h)).stk.tw.serZ).v;
  assert.deepStrictEqual(v.a, [1.005, 2]); assert.strictEqual(typeof v.b, "string");
});
T("casStockHouseFix 碰到打包的莊家：先解開，不會補成空的蓋掉", () => {
  const h = house({ tw: market(2, 50, ["2026-12-16"]) }), z = copy(on(() => G.casStkPack(h)));
  G.casStockHouseFix(z); same(z.stk.tw.ser, h.stk.tw.ser); same(z.stk.tw.past, h.stk.tw.past); assert.ok(!("serZ" in z.stk.tw));
});
T("舊程式寫回一次再由新程式讀", () => {
  const h = house({ tw: market(2, 50, ["2026-12-16"]) }), z = () => copy(on(() => G.casStkPack(h)));
  const a = z(); a.stk.tw.ser = {}; a.stk.tw.past = {}; G.casStkUnpack(a); same(a.stk.tw.ser, h.stk.tw.ser); // 舊程式只補了空的
  const b = z(); b.stk.tw.ser = { s0: [7] }; G.casStkUnpack(b); same(b.stk.tw.ser, { s0: [7] }); assert.ok(!("serZ" in b.stk.tw)); // 舊程式寫了新的價：以它為準
  const c = z(); c.stk.tw.day = "2026-12-18"; c.stk.tw.ser = {}; G.casStkUnpack(c); same(c.stk.tw.ser, {}); // 舊程式換過日：昨天打包的不能當今天的
});
T("stock-reroll 清掉 stk.day 之後第一次讀", () => {
  const h = house({ tw: market(2, 50, []) }), z = copy(on(() => G.casStkPack(h))); delete z.stk.day;
  G.casStkUnpack(z); same(z.stk.tw.ser, h.stk.tw.ser);
});
T("高峰大小：台股 16 支三天、美股 32 支兩天，打包後小於上限的一半", () => {
  const h = house({ tw: market(16, 270, ["2026-12-15", "2026-12-16"]), us: market(32, 1435, ["2026-12-16"]) });
  const fat = JSON.stringify(h).length, slim = JSON.stringify(on(() => G.casStkPack(h))).length;
  assert.ok(slim < 524288 && slim < fat / 2, `胖 ${fat}、打包 ${slim}`);
});
T("core.js 讀進來會解開、寫回去會打包（不准刪）", () => {
  const s = fs.readFileSync(path.join(__dirname, "..", "..", "functions", "casino", "core.js"), "utf8");
  // 比整行開頭：被註解掉要擋得住
  const a = s.search(/^\s*casStkUnpack\(house\);/m), b = s.indexOf("casStockTwSettle(house, tw, day)");
  assert.ok(a > 0 && a < b, "解開要在任何掃描以前"); assert.ok(/^\s*put\(tx, houseRef\(\), casStkPack\(ctx\.house\)\);/m.test(s));
});
console.log(`${pass} 過、${fail} 沒過`); process.exitCode = fail ? 1 : 0;
