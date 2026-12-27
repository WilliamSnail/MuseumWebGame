// 餐車賣牌桌道具（shared/casino/truck_items.js）和藥水的掉落：node test/casino/truck_items.test.cjs（npm test 也會跑）
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load({ __realMoney: true }); try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 6).join("\n    ")); } };
const DAY = "2026-12-28", NEXT = "2026-12-29";
const setup = (G, chips = 5e6) => { const w = G.casWalletFix(G.casWalletNew(), DAY), house = G.casHouseFix(G.casHouseNew(), DAY).house; w.chips = chips; G.hiFix(w).gift = 1; return { w, house }; };
const open = G => { const C = G.NUM.casino; C.truck.goods.choco.on = C.truck.goods.ink.on = C.holdem.items.ink.on = true; };
let click = 0;
const buy = (G, x, k, had, day = DAY, req) => G.casTruckBuy(x.w, x.house, k, req || { id: "c" + ++click, day, had }, day);

T("開關關著：菜單沒有、買不了、什麼都沒寫；藥水要兩個開關都開", G => {
  G.NUM.casino.truck.goods.ink.on = G.NUM.casino.holdem.items.ink.on = false;
  G.NUM.casino.truck.goods.choco.on = false; // 先全部關著
  const x = setup(G), before = JSON.stringify([x.w, x.house]);
  assert.strictEqual(G.casTruckView(x.w, DAY), null); assert.ok(!buy(G, x, "choco", 0).ok); assert.ok(!buy(G, x, "__proto__", 0).ok); assert.strictEqual(JSON.stringify([x.w, x.house]), before);
  G.NUM.casino.truck.goods.ink.on = true; assert.ok(!buy(G, x, "ink", 0).ok);
});
T("買：扣籌碼、進道具、莊家有記帳、總錢不變；重送不多扣；舊畫面擋掉", G => {
  open(G); const x = setup(G), P = G.NUM.casino.truck.goods.choco.price, sum = () => x.w.chips + x.house.bankroll, s0 = sum();
  assert.ok(buy(G, x, "choco", 0).ok); assert.strictEqual(x.w.hdi.choco, 1); assert.strictEqual(x.w.chips, 5e6 - P); assert.strictEqual(sum(), s0);
  const first = { id: "same", day: DAY, had: 1 }; assert.ok(buy(G, x, "choco", 1, DAY, first).ok);
  const r = buy(G, x, "choco", 1, DAY, first); assert.ok(r.ok && r.again); assert.strictEqual(x.w.hdi.choco, 2);
  // 跨早上 5 點重送：不再扣；第二個分頁沒買到要回沒買到
  const late = buy(G, x, "choco", 1, NEXT, first); assert.ok(late.ok && late.again); assert.ok(!G.casTruckBuy(x.w, x.house, "choco", { id: "old", day: DAY, had: 0 }, NEXT).ok);
  assert.ok(!buy(G, x, "choco", 0).ok); assert.ok(!G.casTruckBuy(x.w, x.house, "choco", { day: DAY, had: 2 }, DAY).ok); assert.strictEqual(x.w.hdi.choco, 2);
  x.w.chips += 0; assert.ok(JSON.stringify(x.house).includes("truckItem"));
});
T("一天上限，隔天重算；藥水一天壹瓶；放不下、籌碼不夠不能買", G => {
  open(G); const x = setup(G), g = G.NUM.casino.truck.goods.choco;
  for (let i = 0; i < g.perDay; i++) assert.ok(buy(G, x, "choco", i).ok);
  assert.ok(!buy(G, x, "choco", g.perDay).ok); assert.ok(buy(G, x, "choco", 0, NEXT).ok);
  assert.ok(buy(G, x, "ink", 0).ok); assert.ok(!buy(G, x, "ink", 1).ok);
  x.w.hdi.choco = G.hiRoom(x.w.hdi, "choco"); assert.ok(/放不下/.test(buy(G, x, "choco", 0, NEXT).reason));
  const y = setup(G, 0); assert.ok(/籌碼/.test(buy(G, y, "ink", 0).reason));
});
T("領過開幕禮、藥水還沒補領的：買和掉落都留著那幾瓶的位子，補領拿得到", G => {
  open(G); const x = setup(G), C = G.NUM.casino.holdem.items;
  assert.strictEqual(G.hiRoom(x.w.hdi, "ink"), C.cap.ink - C.gift.ink);
  x.w.hdi.ink = C.cap.ink - C.gift.ink; assert.ok(!buy(G, x, "ink", 0).ok);
  assert.strictEqual(G.hiGift(x.w).ink, C.gift.ink); assert.strictEqual(x.w.hdi.ink, C.cap.ink);
});
T("戒指手錶：開關關著沒有；沒定價的不賣；買壹次永久、重送不多扣、戴上、只能戴自己有的", G => {
  const x = setup(G, 3e8), R = G.NUM.casino.rings; R.on = false;
  assert.strictEqual(G.casRingView(x.w), null); assert.ok(!G.casRingBuy(x.w, x.house, "gold", "a").ok); assert.strictEqual(G.hiWorn(x.w), "jade");
  R.on = true; R.list.silver.price = null; assert.ok(/還沒開賣/.test(G.casRingBuy(x.w, x.house, "silver", "a").reason)); R.list.silver.price = 10000;
  const sum = x.w.chips + x.house.bankroll;
  assert.ok(G.casRingBuy(x.w, x.house, "gold", "b").ok); assert.strictEqual(x.w.hdi.watch, "gold"); assert.ok(!x.w.hdi.wear); assert.strictEqual(x.w.chips + x.house.bankroll, sum);
  assert.ok(G.casRingBuy(x.w, x.house, "gold", "b").again); assert.ok(!G.casRingBuy(x.w, x.house, "gold", "c").ok); assert.strictEqual(x.w.chips, 3e8 - R.list.gold.price);
  assert.ok(!G.casRingWear(x.w, "gear").ok); x.w.hdi.ring = true; assert.ok(G.casRingWear(x.w, "jade").ok); assert.strictEqual(G.hiWorn(x.w), "jade");
  G.casRingWear(x.w, "gold"); const t = { ed: "god", seats: { u: { watch: "gold" } } }, ctx = { wallets: { u: x.w } };
  assert.strictEqual(G.hiExtraMs(t, "u", ctx), 5000); assert.strictEqual(G.hiExtraMs({}, "u", ctx), 0); G.casRingWear(x.w, "nowatch"); assert.strictEqual(G.hiExtraMs(t, "u", ctx), 5000, "打到壹半拿下，這手還是算錶"); R.on = false; assert.strictEqual(G.hiExtraMs(t, "u", ctx), 0);
});
T("戒指手錶：十款都定了價、戒指和手錶越貴的排越後面", G => {
  const list = Object.entries(G.NUM.casino.rings.list).filter(([k]) => k !== "jade");
  assert.strictEqual(list.length, 10);
  for (const watch of [false, true]) { const p = list.filter(([, g]) => !!g.watch === watch).map(([, g]) => g.price); assert.ok(p.every((v, i) => Number.isInteger(v) && v > 0 && (!i || v > p[i - 1])), String(p)); }
});
T("寶箱：藥水關著照舊；開著多壹格，其他三樣實際機率不變", G => {
  G.NUM.casino.holdem.items.ink.on = false; // 這項測的是藥水還沒開放
  const C = G.NUM.casino.holdem.items, rate = () => { const n = {}; for (let i = 0; i < 10000; i++) { const x = setup(G), r = G.hiChest(x.w, DAY, (i + 0.5) / 10000); if (r.got) n[r.got] = (n[r.got] || 0) + 1; } return n; };
  const off = rate(); assert.ok(!off.ink); C.ink.on = true; const on = rate();
  for (const k of ["choco", "regret", "west"]) assert.ok(Math.abs(on[k] - off[k]) <= 10, k + " " + off[k] + "→" + on[k]);
  assert.ok(on.ink > 0);
});
T("放不下分兩種：位子留給沒領的開幕禮／真的滿了", G => {
  open(G); const cap = G.NUM.casino.holdem.items.cap.choco, gift = G.NUM.casino.holdem.items.gift.choco, why = x => G.casTruckView(x.w, DAY).find(i => i.k === "choco").why;
  const x = setup(G), h = G.hiFix(x.w); h.gift = 0; h.choco = cap - gift;
  assert.strictEqual(why(x), "先坐壹次賭神版領開幕禮，再來買。"); assert.strictEqual(buy(G, x, "choco", 0).reason, why(x));
  h.gift = 1; assert.strictEqual(why(x), ""); h.choco = cap; assert.strictEqual(why(x), "身上放不下了。");
  h.gift = 0; assert.strictEqual(why(x), "身上放不下了。");
});
console.log(fail ? "餐車道具：" + fail + " 項沒過" : "餐車道具：" + pass + " 項都過"); if (fail) process.exitCode = 1;
