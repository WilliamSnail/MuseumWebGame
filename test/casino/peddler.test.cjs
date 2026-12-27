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
  for (let i = 0; i < 1000; i++) { const d = G.addDays("2027-01-04", i), a = G.casPedHere(d, NIGHT, "s"); assert.strictEqual(G.casPedHere(d, LATE, "s"), a); if (a) n++; }
  assert.ok(n > 1000 * G.NUM.casino.peddler.p - 30 && n < 1000 * (G.NUM.casino.peddler.p + 0.1), String(n)); // 有保底，比機率高一點
});
T("連著沒來有保底：最多隔 pity 晚一定來，半夜和晚上一樣", G => {
  G.NUM.casino.peddler.on = true;
  for (const p of [0, G.NUM.casino.peddler.p]) {
    G.NUM.casino.peddler.p = p; let gap = 0, most = 0, n = 0;
    for (let i = 0; i < 2000; i++) { const d = G.addDays("2027-01-04", i); if (G.casPedHere(d, NIGHT, "s")) { gap = 0; n++; } else most = Math.max(most, ++gap); }
    assert.ok(most <= G.NUM.casino.peddler.pity - 1, p + " " + most);
    if (p) assert.ok(n / 2000 > p && n / 2000 < p + 0.08, String(n / 2000));
  }
});
T("走了以後重送買成的那一筆：回買過了，不多扣", G => {
  const x = setup(G); assert.ok(buy(G, x, "us").ok); const chips = x.w.chips;
  const r = buy(G, x, "us", Date.parse("2026-12-28T03:00:00+08:00")); assert.ok(r.ok && r.again, r.reason); assert.strictEqual(x.w.chips, chips);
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
  for (const [opt, k, re, tweak] of [[{}, "us", /放不下/, w => (w.hdi.us = G.NUM.casino.holdem.items.cap.us - 1)], [{ chips: 100 }, "us", /籌碼不夠/], [{ gift: false }, "us", /領了開幕禮/], [{}, "ink", /沒有這樣/], [{}, "toString", /沒有這樣/]]) {
    const x = setup(G, opt); if (tweak) tweak(x.w);
    const before = JSON.stringify([x.w.chips, x.w.hdi, x.house.bankroll]);
    assert.match(buy(G, x, k).reason, re); assert.strictEqual(JSON.stringify([x.w.chips, x.w.hdi, x.house.bankroll]), before);
  }
});
T("存檔讀回來還記得今天買過", G => {
  const x = setup(G); buy(G, x, "us"); x.w = G.casWalletFix(JS(x.w), DAY); G.hiFix(x.w);
  assert.ok(buy(G, x, "us").again); assert.match(buy(G, x, "west").reason, /今天已經買過/);
});

T("美金那款的價錢進位到整百，牌子寫的就是實扣的（12-28）", G => {
  const x = setup(G, { rate: 32.123456, chips: 1e8 }), v = G.casPedView(x.w, x.house, DAY, NIGHT, "s").goods.find(g => g.k === "west");
  assert.strictEqual(v.price % 100, 0); assert.ok(v.price >= 110000 * 32.123456 && v.price - 110000 * 32.123456 < 100, String(v.price));
  const c0 = x.w.chips; assert.ok(buy(G, x, "west").ok); assert.strictEqual(c0 - x.w.chips, v.price);
});

// 伺服器送的欄位名稱，畫面和假資料要讀同壹個（12-28：畫面讀 r.ped、伺服器送 peddler，接真的伺服器客人永遠不出現，假資料跟著畫面寫所以照片看不出來）
T("畫面讀的欄位就是伺服器送的那壹個", () => {
  const read = f => require("fs").readFileSync(require("path").join(__dirname, "../..", f), "utf8");
  const key = /ped \? \{ (\w+): ped \}/.exec(read("functions/casino/core.js"))[1];
  assert.ok(read("web/src/rooms/casino/ui_casino.js").includes(`S.ped = r.${key} || null`), "ui_casino.js 要讀 r." + key);
  assert.ok(read("web/src/core/mock_net.js").includes(`r.${key} = pedMock(`), "假資料要放在 r." + key);
});

console.log(`peddler: ${pass} 通過，${fail} 失敗`);
process.exit(fail ? 1 : 0);
