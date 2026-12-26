// 晚上兜售眼鏡的人（shared/casino/peddler.js，決定 0274）：node test/casino/peddler.test.cjs（npm test 也會跑）
// 開關、只在晚上、全館同一晚、價錢一晚固定、錢進莊家有記帳、一晚一副、放不下不能買、重送不多扣。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load({ __realMoney: true }); try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 6).join("\n    ")); } };
const DAY = "2026-12-27", NIGHT = Date.parse("2026-12-27T21:00:00+08:00"), NOON = Date.parse("2026-12-27T12:00:00+08:00"), LATE = Date.parse("2026-12-28T01:00:00+08:00");
const JS = x => JSON.parse(JSON.stringify(x));
function setup(G, { on = true, p = 1, chips = 2e7, gift = true, rate = 32 } = {}) {
  const C = G.NUM.casino.peddler; C.on = on; C.p = p;
  const w = G.casWalletFix(G.casWalletNew(), DAY), house = G.casHouseFix(G.casHouseNew(), DAY).house;
  w.chips = chips; (house.stk || (house.stk = {})).fx = rate;
  if (gift) { G.hiGift(w); w.hdi.west = 0; w.hdi.us = 0; } else G.hiFix(w);
  return { w, house };
}
const buy = (G, x, k, t = NIGHT, day = DAY) => G.casPedBuy(x.w, x.house, k, day, t, "s");

T("開關關著：沒有這個人、買不了、什麼都沒寫", G => {
  const x = setup(G, { on: false }), before = JSON.stringify([x.w, x.house]);
  assert.strictEqual(G.casPedView(x.w, x.house, DAY, NIGHT, "s"), null); assert.ok(!buy(G, x, "us").ok); assert.strictEqual(JSON.stringify([x.w, x.house]), before);
});
T("只在晚上八點到兩點；道具總開關關著也沒有", G => {
  const x = setup(G);
  assert.ok(G.casPedView(x.w, x.house, DAY, NIGHT, "s")); assert.ok(G.casPedView(x.w, x.house, DAY, LATE, "s")); assert.strictEqual(G.casPedView(x.w, x.house, DAY, NOON, "s"), null);
  G.NUM.casino.holdem.items.on = false; assert.strictEqual(G.casPedView(x.w, x.house, DAY, NIGHT, "s"), null);
});
T("哪一晚來由祕密種子決定，照機率，全館一樣", G => {
  G.NUM.casino.peddler.on = true; let n = 0;
  for (let i = 0; i < 1000; i++) { const d = "d" + i, a = G.casPedHere(d, NIGHT, "s"); assert.strictEqual(G.casPedHere(d, LATE, "s"), a); if (a) n++; }
  assert.ok(n > 1000 * G.NUM.casino.peddler.p - 70 && n < 1000 * G.NUM.casino.peddler.p + 70, String(n));
});
T("價錢：美金那樣照當晚第一次看到的匯率，一晚不變", G => {
  const x = setup(G), C = G.NUM.casino.peddler.goods;
  const at = () => G.casPedView(x.w, x.house, DAY, NIGHT, "s").goods.find(g => g.k === "west").price;
  assert.strictEqual(at(), C.west.usd * 32); x.house.stk.fx = 40; assert.strictEqual(at(), C.west.usd * 32);
  assert.strictEqual(G.casPedView(x.w, x.house, "2026-12-28", NIGHT, "s").goods[0].price, C.west.usd * 40);
});
T("買：扣籌碼、次數加上去、錢進莊家有記來源、總量不變；重送不多扣", G => {
  const x = setup(G), C = G.NUM.casino.peddler.goods, sum = () => x.w.chips + x.house.bankroll, s0 = sum(), h0 = x.house.bankroll;
  const r = buy(G, x, "us"); assert.ok(r.ok, r.reason); assert.strictEqual(r.price, C.us.chips);
  assert.strictEqual(x.w.hdi.us, C.us.n); assert.strictEqual(x.w.chips, 2e7 - C.us.chips); assert.strictEqual(x.house.bankroll, h0 + C.us.chips);
  assert.strictEqual(x.house.led.flow.peddler, C.us.chips); assert.strictEqual(sum(), s0);
  const again = buy(G, x, "us"); assert.ok(again.ok && again.again); assert.strictEqual(x.w.chips, 2e7 - C.us.chips); assert.strictEqual(x.w.hdi.us, C.us.n);
});
T("一晚最多一副；換一晚可以再買", G => {
  const x = setup(G); assert.ok(buy(G, x, "us").ok);
  assert.match(buy(G, x, "west").reason, /今天已經買過/); assert.match(G.casPedView(x.w, x.house, DAY, LATE, "s").goods[0].why, /今天已經買過/);
  assert.ok(buy(G, x, "west", NIGHT, "2026-12-28").ok);
});
T("放不下、籌碼不夠、沒領開幕禮、沒這樣東西：都不扣錢", G => {
  for (const [opt, k, re, tweak] of [[{}, "us", /放不下/, w => (w.hdi.us = G.NUM.casino.holdem.items.cap.us - 1)], [{ chips: 100 }, "us", /籌碼不夠/], [{ gift: false }, "us", /坐下壹次/], [{}, "ink", /沒有這樣/], [{}, "toString", /沒有這樣/]]) {
    const x = setup(G, opt); if (tweak) tweak(x.w);
    const before = JSON.stringify([x.w.chips, x.w.hdi, x.house.bankroll]);
    assert.match(buy(G, x, k).reason, re); assert.strictEqual(JSON.stringify([x.w.chips, x.w.hdi, x.house.bankroll]), before);
  }
});
T("存檔讀回來還記得今天買過", G => {
  const x = setup(G); buy(G, x, "us"); x.w = G.casWalletFix(JS(x.w), DAY); G.hiFix(x.w);
  assert.ok(buy(G, x, "us").again); assert.match(buy(G, x, "west").reason, /今天已經買過/);
});

console.log(`peddler: ${pass} 通過，${fail} 失敗`);
process.exit(fail ? 1 : 0);
