// 地下收藏庫從海底撈籌碼（決定 0047，12-22 起改成海底打撈）：node test/casino/casino_find.test.cjs（npm test 也會跑）
// 機率、數量範圍、一天上限、換日、同壹場不重複、海底守恆、壞資料、沒建過錢包的人、文字乾淨、限時活動。數字讀 NUM。舊錢包的 cellarFind 讀得進來：test/coop/old_cellar.test.cjs
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } finally { G.setRng(null); } };
const JS = x => JSON.parse(JSON.stringify(x));
const eq = (a, b) => assert.deepStrictEqual(JS(a), JS(b));
const D1 = "2026-11-09", D2 = "2026-11-10";
const fresh = (G, day = D1) => ({ w: G.casWalletFix(G.casWalletNew(), day), house: G.casHouseFix(G.casHouseNew(), day).house });
const sea = G => { const o = fresh(G); o.house.sea = 1e9; return o; }, B4 = id => ({ id, floor: 4 }); // 海底很多、B4 壹定撈得到
const HIT = () => 0, MISS = () => 0.999999;
// 依序給固定的亂數
const seq = (...xs) => { let i = 0; return () => xs[Math.min(i++, xs.length - 1)]; };

T("海底打撈：錢從海底搬到錢包、總量不變；同壹場壹天壹次、壹天三次、換日歸零；海底太少不撈", G => {
  const C = G.NUM.casino.sea, sc = (id, floor = 4) => ({ id, floor }), { w, house } = fresh(G); house.sea = 5890000; const c0 = w.chips, h0 = house.bankroll;
  const r = G.casCellarDive(w, house, sc("a"), D1, () => 0.5); assert.ok(r.ok && r.found > 0); assert.strictEqual(r.found % C.step, 0); assert.strictEqual(w.chips - c0, r.found); assert.strictEqual(5890000 - house.sea, r.found); assert.strictEqual(house.bankroll, h0, "莊家不出錢"); assert.strictEqual(house.led.flow.dive, -r.found); assert.strictEqual(w.st.findChips, r.found);
  assert.ok(Math.abs(r.found - 5890000 * C.pct / 100) <= 5890000 * C.pct / 100 * 0.15); assert.ok(G.casCellarDive(w, house, sc("a"), D1, () => 0.5).dup); for (const id of ["b", "c"]) assert.ok(G.casCellarDive(w, house, sc(id), D1, () => 0.5).found > 0); assert.ok(G.casCellarDive(w, house, sc("d"), D1, () => 0.5).capped); assert.ok(G.casCellarDive(w, house, sc("a"), D2, () => 0.5).found > 0);
  const low = fresh(G); low.house.sea = C.low - 1; eq(G.casCellarDive(low.w, low.house, sc("a"), D1, HIT), { ok: true, found: 0 }); assert.strictEqual(low.house.sea, C.low - 1);
});
T("海底打撈：愈深愈容易、B4 壹定撈得到；最多最少有框；壞資料什麼都不改", G => {
  const C = G.NUM.casino.sea; assert.strictEqual(C.chance.length, 5); assert.strictEqual(C.chance[3], 1); for (const sea of [C.low, 1e6, 1e9]) for (const x of [0, 0.5, 0.999]) { const { w, house } = fresh(G); house.sea = sea; const f = G.casCellarDive(w, house, { id: "x", floor: 4 }, D1, () => x).found; assert.ok(f >= C.min * 0.9 && f <= C.max * 1.2, sea + " " + x + " " + f); assert.ok(house.sea >= 0); }
  const { w, house } = fresh(G); house.sea = 1e7; assert.strictEqual(G.casCellarDive(w, house, { id: "m", floor: 1 }, D1, () => 0.9).found, 0); for (const bad of [null, {}, { id: "" }, { id: 3 }, { id: "x".repeat(200) }]) { const b = JSON.stringify([w, house]); assert.strictEqual(G.casCellarDive(w, house, bad, D1, HIT).ok, false); assert.strictEqual(JSON.stringify([w, house]), b); }
});
T("海底打撈：存進資料庫再讀回來不會重撈；次數欄位壞掉當作沒撈過", G => {
  const { w, house } = sea(G); assert.ok(G.casCellarDive(w, house, B4("a"), D1, HIT).found > 0);
  assert.ok(G.casCellarDive(G.casWalletFix(JS(w), D1), house, B4("a"), D1, HIT).dup);
  for (const bad of [null, 5, "x", [], { day: D1, n: "abc", ids: 7 }, { day: D1, n: -4, ids: [1, null] }]) { const o = sea(G); o.w.cellarDive = bad; assert.ok(G.casCellarDive(o.w, o.house, B4("a"), D1, HIT).found > 0, JSON.stringify(bad)); assert.strictEqual(o.w.cellarDive.n, 1); }
});
T("沒建過錢包的人：撈到是開場的數字加上撈到的；之後再進賭場不會再給開戶禮", G => {
  const start = G.NUM.casino.startChips, { house } = sea(G), w = G.casWalletFix(null, D1); assert.strictEqual(w.chips, start); // Functions 讀不到錢包時就是這樣建的；狀態列 peek 看到的也是 startChips
  const r = G.casCellarDive(w, house, B4("a"), D1, HIT), later = G.casWalletFix(JS(w), D2); // 隔天第一次進賭場：讀到的是存在的錢包
  assert.strictEqual(later.chips, start + r.found, "沒有第二份開戶禮"); assert.strictEqual(later.legacy, null, "不影響舊資料認領"); assert.strictEqual(later.st.hands, 0);
});
T("不動到別的帳：救濟、大禮包、換小獎的欄位原封不動", G => {
  const { w, house } = sea(G), pick = () => JS({ rel: w.rel, pk: w.pk, ex: w.ex, tickets: w.tickets, ach: w.ach, props: w.props, meals: w.meals, wk: w.wk }), keep = pick();
  assert.ok(G.casCellarDive(w, house, B4("a"), D1, HIT).found > 0); eq(pick(), keep);
});
T("用全域 RNG（Functions 的做法 setRng）也行，同一個種子結果一樣", G => {
  const a = sea(G), b = sea(G); G.setRng(G.mulberry32(11)); const ra = G.casCellarDive(a.w, a.house, B4("a"), D1); G.setRng(G.mulberry32(11)); eq(ra, G.casCellarDive(b.w, b.house, B4("a"), D1));
});
T("文字：幾句輪流、畫面用壹、不寫錢和賭博多賺、不鼓勵下注", G => {
  const L = G.CAS_FIND_TEXT.dive, banned = ["一", "錢", "賺", "贏", "下注", "賭", "現金", "真錢", "儲值", "提款", "台幣", "$", "差壹隻"]; assert.ok(L.length >= 4 && new Set(L).size === L.length);
  L.forEach(s => banned.forEach(b => assert.ok(!s.includes(b), `「${s}」不能有「${b}」`)));
});

// 限時活動 cellarChips（翊文 11-12）：撈到的那次多 min～max；沒撈到不給；別種活動、沒有活動都照舊；海底到錢包照樣守恆
T("限時活動：撈到的那次多壹把，沒撈到不給；活動中撈到的機會至少是 chance", G => {
  const B = G.NUM.events.cellarChips, EV = { kind: "cellarChips", id: "w/x" }, B1 = { id: "a", floor: 1 }; assert.ok(B.min > 0 && B.max >= B.min && B.step > 0);
  let s = sea(G); const c0 = s.w.chips, s0 = s.house.sea; let r = G.casCellarDive(s.w, s.house, B4("a"), D1, HIT, EV);
  assert.strictEqual(r.bonus, B.min); assert.strictEqual(s.w.chips - c0, r.found); assert.strictEqual(s0 - s.house.sea, r.found);
  s = sea(G); r = G.casCellarDive(s.w, s.house, B4("a"), D1, seq(0, 0.999999, 0), EV); assert.strictEqual(r.bonus, B.max, "最大那級");
  if (B.chance > G.NUM.casino.sea.chance[0]) { s = sea(G); assert.ok(G.casCellarDive(s.w, s.house, B1, D1, () => B.chance - 1e-9, EV).found > 0, "活動中的機率是 B.chance"); s = sea(G); assert.strictEqual(G.casCellarDive(s.w, s.house, B1, D1, () => B.chance - 1e-9).found, 0, "沒有活動照平常的機率"); }
  s = sea(G); eq(G.casCellarDive(s.w, s.house, B1, D1, MISS, EV), { ok: true, found: 0 });
  for (const ev of [{ kind: "casinoBoost" }, null]) { s = sea(G); assert.strictEqual(G.casCellarDive(s.w, s.house, B4("a"), D1, HIT, ev).bonus, 0); }
});
T("限時活動的字：約幾萬、單人多人都算", G => {
  const t = G.eventEffect({ kind: "cellarChips" }), B = G.NUM.events.cellarChips;
  assert.ok(t.includes(String(Math.round((B.min + B.max) / 2 / 10000))) && t.includes("多人"), t);
  assert.ok(G.EVENT_KINDS.cellarChips);
});

console.log(`${pass} passed, ${fail} failed（地下撈籌碼）`);
process.exit(fail ? 1 : 0);
