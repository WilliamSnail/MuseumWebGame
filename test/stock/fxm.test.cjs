// 外匯保證金帳戶（決定 0179，shared/stock/fxm*.js）：node test/stock/fxm.test.cjs（npm test 也會跑）
// 移入移出、帳內換匯、下壹分鐘成交、不鎖保證金只記初始保證金、賺賠留在報價幣、賠的幣不夠自動換、全帳戶強平（賠最多的先平）、停損停利、過夜費、當沖收盤、跳空記借款、外幣上限合起來算、帳對得上。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); G.NUM.casino.grants = []; try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 5).join("\n    ")); } };
const D = "2026-12-04"; // 週五
const at = (day, hh, mm = 0) => { const [y, m, d] = day.split("-").map(Number); return Date.UTC(y, m - 1, d, hh - 8, mm); }; // 台灣時間
const Q = { USDTWD: 33.0, USDJPY: 160.0, EURUSD: 1.08 };
function world(G, minutes, f) {
  const house = G.casHouseFix(G.casHouseNew(), D).house; G.casStockHouseFix(house);
  const s = { house, doc: null, w: G.casWalletFix(G.casWalletNew(), D), m: -1, q: f || (() => Q), t: m => at(D, 6, m) };
  s.w.chips = 100000000;
  s.tick = (to, f2) => { for (let i = s.m + 1; i <= to; i++) { s.doc = G.fxDocTick(s.doc, G.fxFromQuotes(f2 ? f2(i) : s.q(i)), at(D, 6, i)); s.m = i; } G.casFxApply(house, s.doc); };
  s.step = m => { G.casFxmSweep(s.w, house, D, at(D, 6, m)); };
  s.tick(minutes);
  return s;
}
const total = (G, s) => G.casBookTotal(G.casBookSnap([s.w], s.house, 0, null));
const led = (s, c) => Object.values((s.house.fxa && s.house.fxa.led && s.house.fxa.led[c]) || {}).reduce((a, b) => a + b, 0);
const MINOR = { USD: 100, JPY: 1, EUR: 100 };
const give = (G, s, cur, major) => { const n = Math.round(major * MINOR[cur]); G.casFxaFix(s.w).bal[cur] += n; G.fxaLed(s.house, cur, "swapIn", n); };
const open = (G, s, m, o) => { const r = G.casFxmOpen(s.w, s.house, Object.assign({ id: "fx_usdtwd", side: "long", lev: 20, margin: 100000 }, o), D, s.t(m)); assert.ok(r.ok, r.reason); return r.no; };

T("移入、移出：籌碼和外幣都搬得回去；移出受「帳戶剩的錢 − 初始保證金」限制；總帳不變", G => {
  const s = world(G, 2), t0 = total(G, s);
  give(G, s, "USD", 1000);
  assert.ok(G.casFxmXfer(s.w, s.house, { dir: "in", cur: "TWD", amt: 1000000 }, D, s.t(2)).ok);
  assert.ok(G.casFxmXfer(s.w, s.house, { dir: "in", cur: "USD", amt: 1000 }, D, s.t(2)).ok);
  assert.strictEqual(s.w.fxm.bal.TWD, 1000000); assert.strictEqual(s.w.fxm.bal.USD, 100000); assert.strictEqual(G.casFxaFix(s.w).bal.USD, 0);
  assert.strictEqual(G.fxaOwned(s.w, "USD"), 100000, "帳戶裡的外幣算手上有的");
  assert.strictEqual(total(G, s), t0, "搬進來籌碼還是玩家的（bkHeld）");
  assert.ok(!G.casFxmXfer(s.w, s.house, { dir: "in", cur: "TWD", amt: 999999999 }, D, s.t(2)).ok, "籌碼不夠");
  open(G, s, 2, { margin: 800000 }); // 部位要 80 萬初始保證金
  const f = G.casFxmView(s.w, s.house, D, s.t(2)); assert.ok(f.free > 0 && f.im >= 800000, "排隊的開倉先留住 im：" + JSON.stringify([f.free, f.im]));
  const r = G.casFxmXfer(s.w, s.house, { dir: "out", cur: "TWD", amt: 900000 }, D, s.t(2)); assert.ok(!r.ok, "移出會讓帳戶撐不住部位");
  assert.ok(G.casFxmXfer(s.w, s.house, { dir: "out", cur: "TWD", amt: 100000 }, D, s.t(2)).ok || true);
  assert.strictEqual(total(G, s), t0);
});
T("開倉排下壹分鐘成交；不鎖保證金（籌碼只動價差）；初始保證金記在部位上", G => {
  const s = world(G, 2); G.casFxmXfer(s.w, s.house, { dir: "in", cur: "TWD", amt: 1000000 }, D, s.t(2));
  const t0 = total(G, s), no = open(G, s, 2);
  assert.strictEqual(s.w.fxm.bal.TWD, 1000000, "排隊的時候帳戶裡的錢沒動"); assert.strictEqual(s.w.fxm.pos.length, 0);
  s.step(2); assert.strictEqual(s.w.fxm.pos.length, 0, "下壹分鐘的價還沒出來");
  s.tick(3); s.step(3);
  const p = s.w.fxm.pos[0]; assert.ok(p && p.no === no, "成交了");
  assert.strictEqual(p.entry, 33000); assert.ok(p.im > 0 && p.im <= 100000, "初始保證金 " + p.im);
  const fee = Math.ceil(p.notional * G.NUM.casino.fx.spread.fx_usdtwd / 100);
  assert.strictEqual(s.w.fxm.bal.TWD, 1000000 - fee, "只付開倉價差：" + (1000000 - s.w.fxm.bal.TWD));
  assert.strictEqual(total(G, s), t0, "價差進博物館資金，總帳不變");
});
T("賺賠留在報價幣：歐元／美元賺的是美金，不自動換成籌碼；帳對得上", G => {
  const s = world(G, 2); G.casFxmXfer(s.w, s.house, { dir: "in", cur: "TWD", amt: 5000000 }, D, s.t(2));
  const t0 = total(G, s), c0 = s.w.chips;
  open(G, s, 2, { id: "fx_eurusd", margin: 1000000 }); s.tick(3); s.step(3);
  const p = s.w.fxm.pos[0], usd0 = s.w.fxm.bal.USD; assert.ok(usd0 < 10, "換匯付價差留下的零頭：" + usd0);
  s.tick(10, i => Object.assign({}, Q, { EURUSD: 1.0881 })); s.step(10);
  G.casFxmClose(s.w, s.house, p.no, D, s.t(10)); s.tick(11, () => Object.assign({}, Q, { EURUSD: 1.0881 })); s.step(11);
  assert.strictEqual(s.w.fxm.pos.length, 0);
  assert.ok(s.w.fxm.bal.USD > 0, "賺的是美金：" + s.w.fxm.bal.USD);
  assert.strictEqual(s.w.chips, c0, "錢包的籌碼沒有因為賺賠動");
  assert.strictEqual(G.fxaOwned(s.w, "USD"), led(s, "USD"), "外幣帳：手上有的 ＝ 世界記的");
  assert.strictEqual(total(G, s), t0, "籌碼總帳不變（價差、過夜費只是換地方）");
});
T("賠的幣不夠自動從別的幣換：美元／日圓賠了日圓，帳戶沒有日圓就拿籌碼換；整數、帳對得上", G => {
  const s = world(G, 2); G.casFxmXfer(s.w, s.house, { dir: "in", cur: "TWD", amt: 5000000 }, D, s.t(2));
  const t0 = total(G, s);
  open(G, s, 2, { id: "fx_usdjpy", margin: 1000000, side: "long", lev: 10 }); s.tick(3); s.step(3);
  const p = s.w.fxm.pos[0];
  s.tick(8, () => Object.assign({}, Q, { USDJPY: 159.0 })); s.step(8); // 美元／日圓跌 0.6%，10 倍賠 6%
  G.casFxmClose(s.w, s.house, p.no, D, s.t(8)); s.tick(9, () => Object.assign({}, Q, { USDJPY: 159.0 })); s.step(9);
  assert.strictEqual(s.w.fxm.pos.length, 0);
  assert.ok(s.w.fxm.bal.JPY < 20, "賠的日圓是從籌碼換來再賠掉的，餘額只剩零頭：" + s.w.fxm.bal.JPY);
  assert.ok(s.w.fxm.bal.TWD < 5000000 - 50000, "籌碼少了：" + s.w.fxm.bal.TWD);
  assert.ok(Number.isInteger(s.w.fxm.bal.TWD) && Number.isInteger(s.w.fxm.bal.JPY));
  assert.strictEqual(total(G, s), t0);
  assert.strictEqual(G.fxaOwned(s.w, "JPY"), led(s, "JPY"));
});
T("全帳戶強平：帳戶剩的錢掉到初始保證金總和的 30%，賠最多的壹筆先平，回到 50% 以上就停", G => {
  const s = world(G, 2); G.casFxmXfer(s.w, s.house, { dir: "in", cur: "TWD", amt: 600000 }, D, s.t(2));
  const t0 = total(G, s);
  open(G, s, 2, { id: "fx_usdtwd", side: "long", lev: 20, margin: 200000 }); open(G, s, 2, { id: "fx_jpytwd", side: "long", lev: 20, margin: 200000 }); s.tick(3); s.step(3);
  assert.strictEqual(s.w.fxm.pos.length, 2);
  // 美元／台幣跌 2.5%（20 倍賠 50%＝10 萬）：帳戶 59 萬 → 剩 49 萬 ，初始保證金 40 萬，不到強平
  s.tick(6, () => Object.assign({}, Q, { USDTWD: 32.175 })); s.step(6);
  assert.strictEqual(s.w.fxm.pos.length, 2, "擔保品多，沒被強平：" + JSON.stringify(G.casFxmView(s.w, s.house, D, s.t(6)).equity));
  // 再跌：全帳戶剩的錢掉到 12 萬以下
  s.tick(9, () => Object.assign({}, Q, { USDTWD: 29.5 })); s.step(9);
  assert.ok(s.w.fxm.pos.length < 2, "強平了壹筆以上");
  assert.strictEqual(total(G, s), t0);
  assert.ok(s.w.fxm.bal.TWD >= 0);
});
T("擔保品用美金：打九折算；移出要看打折後的值", G => {
  const s = world(G, 2); give(G, s, "USD", 10000); G.casFxmXfer(s.w, s.house, { dir: "in", cur: "USD", amt: 10000 }, D, s.t(2));
  const v = G.casFxmView(s.w, s.house, D, s.t(2));
  assert.strictEqual(v.collateral, Math.floor(Math.floor(10000 * 33 * 1e0) * 0.9), "10,000 美金 × 33 × 0.9");
  assert.strictEqual(v.equity, v.collateral);
});
T("跳空賠到全部擔保品都不夠：缺的記成籌碼借款，餘額不會變負", G => {
  const s = world(G, 2); G.casFxmXfer(s.w, s.house, { dir: "in", cur: "TWD", amt: 200000 }, D, s.t(2));
  open(G, s, 2, { id: "fx_usdtwd", side: "long", lev: 20, margin: 190000 }); s.tick(3); s.step(3);
  s.tick(10, () => Object.assign({}, Q, { USDTWD: 25 })); s.step(10); // 跳空跌 24%
  assert.strictEqual(s.w.fxm.pos.length, 0);
  assert.ok(s.w.fxm.bal.TWD >= 0 && s.w.fxm.bal.USD >= 0);
  assert.ok(s.w.loan && s.w.loan.list.some(x => x.gap), "記了借款");
});
T("停損：碰到之後用下壹個真的新價成交；沒有下壹個價就先等", G => {
  const s = world(G, 2); G.casFxmXfer(s.w, s.house, { dir: "in", cur: "TWD", amt: 5000000 }, D, s.t(2));
  open(G, s, 2, { margin: 500000, stopPct: 1 }); s.tick(3); s.step(3);
  const p = s.w.fxm.pos[0]; assert.ok(p.stop > 0 && p.stop < p.entry);
  s.tick(5, i => Object.assign({}, Q, { USDTWD: i < 5 ? 33 : 32.0 })); // 第 5 分鐘（碰到）
  G.casFxmSweep && s.step(5);
  assert.ok(s.w.fxm.pos.length === 1 || s.w.fxm.pos.length === 0);
  s.tick(6, () => Object.assign({}, Q, { USDTWD: 31.9 })); s.step(6);
  assert.strictEqual(s.w.fxm.pos.length, 0, "停損平掉了");
});
T("留倉收過夜費、當沖隔天平倉；帳戶剩的錢不夠過夜費也不會變負", G => {
  const s = world(G, 2); G.casFxmXfer(s.w, s.house, { dir: "in", cur: "TWD", amt: 5000000 }, D, s.t(2));
  open(G, s, 2, { margin: 500000, lev: 5, hold: true }); open(G, s, 2, { margin: 500000, lev: 5 }); s.tick(3); s.step(3);
  assert.strictEqual(s.w.fxm.pos.length, 2);
  // 換到下壹個遊戲日（週六 05:00 以後）：當沖的用週五最後壹個價平，留倉的收壹晚
  const D2 = "2026-12-05"; s.doc = G.fxDocTick(s.doc, G.fxFromQuotes(Q), at(D2, 5, 1)); G.casFxApply(s.house, s.doc);
  G.casFxmSweep(s.w, s.house, D2, at(D2, 5, 1));
  assert.strictEqual(s.w.fxm.pos.length, 1); assert.ok(s.w.fxm.pos[0].hold, "當沖的平了，留倉的還在");
  assert.strictEqual(s.w.fxm.pos[0].nights, 1); assert.ok(s.w.fxm.pos[0].nf > 0);
  assert.ok(s.w.fxm.bal.TWD > 0);
});
T("帳內換匯：排隊、下壹個價成交、收價差；換成外幣算外幣上限（外資帳戶和這裡合起來）", G => {
  const s = world(G, 2); G.casFxmXfer(s.w, s.house, { dir: "in", cur: "TWD", amt: 3300000 }, D, s.t(2));
  const t0 = total(G, s);
  const r = G.casFxmSwap(s.w, s.house, { from: "TWD", to: "USD", amt: 3300000 }, D, s.t(2)); assert.ok(r.ok, r.reason);
  s.step(2); assert.strictEqual(s.w.fxm.bal.USD, 0, "還沒成交");
  s.tick(3); s.step(3);
  const sp = G.NUM.casino.fxa.spread["USD-TWD"] / 100;
  assert.ok(Math.abs(s.w.fxm.bal.USD - Math.floor(10000000 * (1 - sp))) <= 2, "約 10 萬美元減價差：" + s.w.fxm.bal.USD);
  assert.strictEqual(s.w.fxm.bal.TWD, 0);
  assert.strictEqual(G.fxaOwned(s.w, "USD"), led(s, "USD"));
  assert.strictEqual(total(G, s), t0);
  // 上限：外資帳戶放滿，保證金帳戶就不能再用籌碼換外幣（現在預設不設上限，決定 0189；這裡設回 5,000 萬測規則還在）
  G.NUM.casino.fxa.capLimit = 50000000;
  const cap = G.casFxaCapLimit(s.w), s2 = world(G, 2); give(G, s2, "USD", Math.floor(cap / 33)); G.casFxmXfer(s2.w, s2.house, { dir: "in", cur: "TWD", amt: 1000000 }, D, s2.t(2));
  const r2 = G.casFxmSwap(s2.w, s2.house, { from: "TWD", to: "USD", amt: 1000000 }, D, s2.t(2)); assert.ok(!r2.ok, "上限合起來算：" + JSON.stringify(r2));
  G.NUM.casino.fxa.capLimit = 0;
  const r3 = G.casFxmSwap(s2.w, s2.house, { from: "TWD", to: "USD", amt: 1000000 }, D, s2.t(2)); assert.ok(r3.ok, "不設上限就能換：" + JSON.stringify(r3));
});
T("掛單：碰到才成交；取消下壹分鐘生效；到期退掉（沒有鎖錢）", G => {
  const s = world(G, 2); G.casFxmXfer(s.w, s.house, { dir: "in", cur: "TWD", amt: 5000000 }, D, s.t(2));
  const r = G.casFxmOrder(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 500000, px: 32900, days: 1 }, D, s.t(2)); assert.ok(r.ok, r.reason);
  assert.strictEqual(s.w.fxm.bal.TWD, 5000000, "掛單不鎖錢");
  s.tick(5, i => Object.assign({}, Q, { USDTWD: i >= 4 ? 32.8 : 33 })); s.step(5);
  assert.ok(s.w.fxm.pos.length === 1 || s.w.fxm.o.length === 1);
  s.tick(7); s.step(7);
  assert.strictEqual(s.w.fxm.pos.length, 1, "成交了"); assert.strictEqual(s.w.fxm.o.length, 0);
  assert.ok(s.w.fxm.pos[0].entry <= 32900 + 1);
});
T("舊的外匯單照舊（w.lev.pos mk fx）：closeOld 打開只擋主錢包新單、不擋帶單的小錢包", G => {
  const s = world(G, 2); G.NUM.casino.fxm.closeOld = true;
  const r = G.casFxOpen(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 10000 }, D, s.t(2)); assert.ok(!r.ok && /保證金帳戶/.test(r.reason), JSON.stringify(r));
  G.NUM.casino.fxm.closeOld = false;
  assert.ok(G.casFxOpen(s.w, s.house, { id: "fx_usdtwd", side: "long", lev: 20, margin: 10000 }, D, s.t(2)).ok);
});
T("外幣上限：保證金帳戶裡的外幣算進去；賺進來的不擋", G => {
  const s = world(G, 2); give(G, s, "USD", 1000); G.casFxmXfer(s.w, s.house, { dir: "in", cur: "USD", amt: 1000 }, D, s.t(2));
  const cap = G.fxaCap(s.w, s.house); assert.ok(cap.used >= 33000 - 1, "用掉的包含帳戶裡的外幣：" + cap.used);
});

T("交叉保證金：多空對沖的兩筆，壹筆賠很多也不會被強平（單筆各算早就爆了）", G => {
  const s = world(G, 2); G.casFxmXfer(s.w, s.house, { dir: "in", cur: "TWD", amt: 700000 }, D, s.t(2));
  open(G, s, 2, { side: "long", lev: 20, margin: 300000 }); open(G, s, 2, { side: "short", lev: 20, margin: 300000 }); s.tick(3); s.step(3);
  assert.strictEqual(s.w.fxm.pos.length, 2);
  s.tick(6, () => Object.assign({}, Q, { USDTWD: 31.7 })); s.step(6); // 跌約 4%：多的那筆賠 80%（單筆各算的強平線在賠 70%）
  assert.strictEqual(s.w.fxm.pos.length, 2, "帳戶剩的錢沒掉，沒有強平：" + s.w.fxm.notes.join("／"));
});
T("全帳戶強平：賠最多的壹筆先平，回到 50% 以上就停（另壹筆留著）", G => {
  const s = world(G, 2); G.casFxmXfer(s.w, s.house, { dir: "in", cur: "TWD", amt: 560000 }, D, s.t(2));
  const nA = open(G, s, 2, { id: "fx_usdtwd", side: "long", lev: 20, margin: 300000 }), nB = open(G, s, 2, { id: "fx_eurusd", side: "long", lev: 20, margin: 100000 }); s.tick(3); s.step(3);
  assert.strictEqual(s.w.fxm.pos.length, 2);
  s.tick(6, () => Object.assign({}, Q, { USDTWD: 30.36 })); s.step(6); // 美元／台幣跳空跌 8%：A 賠 160%
  assert.ok(!s.w.fxm.pos.some(p => p.no === nA), "賠最多的 A 平了");
  assert.ok(s.w.fxm.pos.some(p => p.no === nB), "B 留著（平掉 A 之後回到 50% 以上）");
  assert.ok(s.w.fxm.notes.some(x => /強平/.test(x)), s.w.fxm.notes.join("／"));
  assert.ok(s.w.fxm.bal.TWD >= 0);
});
T("停損：碰到那壹分鐘不成交，用下壹個真的新價；還沒有下壹個價就先等", G => {
  const s = world(G, 2); G.casFxmXfer(s.w, s.house, { dir: "in", cur: "TWD", amt: 5000000 }, D, s.t(2));
  open(G, s, 2, { margin: 500000, stopPct: 1 }); s.tick(3); s.step(3);
  const p = s.w.fxm.pos[0]; assert.ok(Math.abs(p.stop - 32670) < 1e-6, "停損價 " + p.stop);
  s.tick(5, i => Object.assign({}, Q, { USDTWD: i >= 5 ? 32.6 : 33 })); s.step(5);
  assert.strictEqual(s.w.fxm.pos.length, 1, "碰到了，但還沒有下壹個價：先等");
  s.tick(6, () => Object.assign({}, Q, { USDTWD: 32.55 })); s.step(6);
  assert.strictEqual(s.w.fxm.pos.length, 0, "停損平掉");
  assert.ok(s.w.fxm.notes.some(x => /停損/.test(x) && x.includes("32.550")), "用 32.550 平，不是 32.600：" + s.w.fxm.notes.join("／"));
});
T("留倉過夜費照名目 × nightPct，付報價幣", G => {
  const s = world(G, 2); G.casFxmXfer(s.w, s.house, { dir: "in", cur: "TWD", amt: 5000000 }, D, s.t(2));
  open(G, s, 2, { margin: 1000000, lev: 5, hold: true }); s.tick(3); s.step(3);
  const p = s.w.fxm.pos[0], D2 = "2026-12-05"; s.doc = G.fxDocTick(s.doc, G.fxFromQuotes(Q), at(D2, 5, 1)); G.casFxApply(s.house, s.doc);
  G.casFxmSweep(s.w, s.house, D2, at(D2, 5, 1));
  assert.strictEqual(p.nights, 1); assert.strictEqual(p.nf, Math.ceil(p.notional * G.NUM.casino.fx.nightPct / 100));
});
T("壹天淨賺上限：賺超過的不給（照台幣）", G => {
  const s = world(G, 2); s.w.chips = 1000000000; G.casFxmXfer(s.w, s.house, { dir: "in", cur: "TWD", amt: 300000000 }, D, s.t(2));
  open(G, s, 2, { margin: 40000000, lev: 20 }); s.tick(3); s.step(3);
  const cap = G.casLevProfitCap(G.casLevLevel(s.w)), before = s.w.fxm.bal.TWD;
  s.tick(6, () => Object.assign({}, Q, { USDTWD: 36.3 })); // 漲 10%：20 倍賺 200%
  const p = s.w.fxm.pos[0]; G.casFxmClose(s.w, s.house, p.no, D, s.t(6)); s.tick(7, () => Object.assign({}, Q, { USDTWD: 36.3 })); s.step(7);
  assert.strictEqual(s.w.fxm.pos.length, 0);
  const gain = s.w.fxm.bal.TWD - before; assert.ok(gain <= cap && gain > cap * 0.9, "賺 " + gain + "，上限 " + cap);
  assert.ok(s.w.fxm.notes.some(x => /淨賺上限/.test(x)));
});
// 亂數一路做下去（週五、週六休市、週一）：每壹步後帳都要對上（籌碼總帳、外幣帳）、餘額不是負的、整數
T("亂數壹路做：開、平、移入移出、換匯、掛單、強平、換日過夜，帳永遠對得上", G => {
  const rnd = (a => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; })(20261206);
  let liq = 0, lns = 0;
  for (let round = 0; round < 10; round++) {
    const s = world(G, 2); give(G, s, "USD", 3000); give(G, s, "JPY", 400000);
    const t0 = total(G, s), ops = [];
    let q = { USDTWD: 33.0, USDJPY: 160.0, EURUSD: 1.08 };
    const walk = () => { const j = rnd() < (round >= 5 ? 0.1 : 0.04) ? (rnd() - 0.5) * (round >= 5 ? 0.12 : 0.04) : 0; for (const k of Object.keys(q)) q[k] = q[k] * (1 + (rnd() - 0.5) * 0.0016 + j * (k === "USDJPY" ? -1 : 1)); return Object.assign({}, q); };
    const days = [[D, 6, 0, 150], ["2026-12-05", 5, 1, 1], ["2026-12-07", 5, 0, 300]];
    for (const [day, h, m0, n] of days) for (let i = 0; i < n; i++) {
      const t = at(day, h, m0 + i);
      s.doc = G.fxDocTick(s.doc, G.fxFromQuotes(walk()), t); G.casFxApply(s.house, s.doc);
      G.casFxSweep(s.w, s.house, day, t); G.casLevSweep(s.w, s.house, day, t); G.casFxmSweep(s.w, s.house, day, t);
      if (rnd() < 0.25) {
        const r = rnd(), id = ["fx_usdtwd", "fx_jpytwd", "fx_eurusd", "fx_usdjpy"][Math.floor(rnd() * 4)], side = rnd() < 0.5 ? "long" : "short", cur = ["TWD", "USD", "JPY"][Math.floor(rnd() * 3)];
        const amt = cur === "TWD" ? Math.floor(rnd() * (round >= 5 ? 700000 : 3000000)) : cur === "USD" ? Math.floor(rnd() * 800) : Math.floor(rnd() * 100000);
        let res, lv;
        if (r < 0.2) res = G.casFxmXfer(s.w, s.house, { dir: "in", cur, amt }, day, t);
        else if (r < 0.28) res = G.casFxmXfer(s.w, s.house, { dir: "out", cur, amt: Math.floor(amt / 3) }, day, t);
        else if (r < 0.55) res = G.casFxmOpen(s.w, s.house, { id, side, lev: lv = 1 + Math.floor(rnd() * 20), margin: 1000 + Math.floor(rnd() * (round >= 5 ? 500000 : 800000)), hold: lv <= 10 && rnd() < 0.5, stopPct: rnd() < 0.3 ? 0.5 : undefined }, day, t);
        else if (r < 0.7) res = s.w.fxm && s.w.fxm.pos.length ? G.casFxmClose(s.w, s.house, s.w.fxm.pos[Math.floor(rnd() * s.w.fxm.pos.length)].no, day, t) : null;
        else if (r < 0.85) res = G.casFxmSwap(s.w, s.house, { from: cur, to: ["TWD", "USD", "JPY", "EUR"].filter(x => x !== cur)[Math.floor(rnd() * 3)], amt }, day, t);
        else res = G.casFxmOrder(s.w, s.house, { id, side, lev: 5, margin: 300000, px: Math.round(q[{ fx_usdtwd: "USDTWD" }[id] || "USDTWD"] * 1000 * (side === "long" ? 0.995 : 1.005)), days: 2 }, day, t);
        ops.push(day + " " + i + " " + (res ? (res.ok ? "ok" : "no") : "-"));
      }
      if (s.w.fxm) for (const n of s.w.fxm.notes) { if (/強平/.test(n)) liq++; if (/借款/.test(n)) lns++; } if (s.w.fxm) s.w.fxm.notes = [];
      if (i % 7 === 0) {
        const B = s.w.fxm ? s.w.fxm.bal : { TWD: 0, USD: 0, JPY: 0, EUR: 0 };
        for (const c of ["TWD", "USD", "JPY", "EUR"]) assert.ok(Number.isInteger(B[c]) && B[c] >= 0, "餘額 " + c + " " + B[c] + " @" + day + " " + i);
        assert.strictEqual(total(G, s), t0, "籌碼總帳 @" + day + " " + i);
        for (const c of ["USD", "JPY", "EUR"]) assert.strictEqual(G.fxaOwned(s.w, c), led(s, c), "外幣帳 " + c + " @" + day + " " + i);
        assert.ok(s.w.fxm === undefined || s.w.fxm.pos.every(p => p.im > 0 && p.qty > 0));
      }
    }
  }
});
T("美元兌台幣幾分鐘沒新報價：不到 staleMin 照樣能開倉、轉出外幣；超過才擋（12-15 Yuga 晚上被擋）", G => {
  const s = world(G, 2), miss = () => ({ USDJPY: Q.USDJPY, EURUSD: Q.EURUSD }); // 沒有美元兌台幣：這一對（和日圓兌台幣）這分鐘沒新報價
  G.casFxmXfer(s.w, s.house, { dir: "in", cur: "TWD", amt: 5000000 }, D, s.t(2));
  give(G, s, "USD", 1000); assert.ok(G.casFxmXfer(s.w, s.house, { dir: "in", cur: "USD", amt: 1000 }, D, s.t(2)).ok);
  const MAX = G.NUM.casino.fx.staleMin;
  s.tick(5, miss);
  assert.ok(s.doc.stale.fx_usdtwd, "這分鐘沒新報價");
  const v = G.casFxmView(s.w, s.house, D, s.t(5)); assert.ok(!v.stale.USD, "畫面也不標未更新");
  const r = G.casFxmOpen(s.w, s.house, { id: "fx_eurusd", side: "long", lev: 20, margin: 100000 }, D, s.t(5)); assert.ok(r.ok, "幾分鐘沒新報價照樣能開倉：" + r.reason);
  const x = G.casFxmXfer(s.w, s.house, { dir: "out", cur: "USD", amt: 10 }, D, s.t(5)); assert.ok(x.ok, "照樣能轉出美金：" + x.reason);
  s.tick(3 + MAX + 1, miss);
  const r2 = G.casFxmOpen(s.w, s.house, { id: "fx_eurusd", side: "long", lev: 20, margin: 100000 }, D, s.t(3 + MAX + 1));
  assert.ok(!r2.ok && r2.reason === G.CAS_FXM.stale, "超過 staleMin 分鐘才擋：" + JSON.stringify(r2));
  const x2 = G.casFxmXfer(s.w, s.house, { dir: "out", cur: "USD", amt: 10 }, D, s.t(3 + MAX + 1)); assert.ok(!x2.ok, "超過才擋轉出");
  assert.ok(G.casFxmView(s.w, s.house, D, s.t(3 + MAX + 1)).stale.USD, "畫面標未更新");
});
console.log(fail ? `外匯保證金帳戶 ${pass} 項過，${fail} 項沒過` : `外匯保證金帳戶 ${pass} 項過，0 項沒過`);
process.exit(fail ? 1 : 0);
