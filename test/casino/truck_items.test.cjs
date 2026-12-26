// 餐車賣牌桌道具（shared/casino/truck_items.js）和藥水的掉落：node test/casino/truck_items.test.cjs（npm test 也會跑）
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load({ __realMoney: true }); try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 6).join("\n    ")); } };
const DAY = "2026-12-28", NEXT = "2026-12-29";
const setup = (G, chips = 5e6) => { const w = G.casWalletFix(G.casWalletNew(), DAY), house = G.casHouseFix(G.casHouseNew(), DAY).house; w.chips = chips; G.hiFix(w).gift = 1; return { w, house }; };
const open = G => { const C = G.NUM.casino; C.truck.goods.choco.on = C.truck.goods.ink.on = C.holdem.items.ink.on = true; };
const buy = (G, x, k, had, day = DAY) => G.casTruckBuy(x.w, x.house, k, had, day);

T("開關關著：菜單沒有、買不了、什麼都沒寫；藥水要兩個開關都開", G => {
  const x = setup(G), before = JSON.stringify([x.w, x.house]);
  assert.strictEqual(G.casTruckView(x.w, DAY), null); assert.ok(!buy(G, x, "choco", 0).ok); assert.ok(!buy(G, x, "__proto__", 0).ok); assert.strictEqual(JSON.stringify([x.w, x.house]), before);
  G.NUM.casino.truck.goods.ink.on = true; assert.ok(!buy(G, x, "ink", 0).ok);
});
T("買：扣籌碼、進道具、莊家有記帳、總錢不變；重送不多扣；舊畫面擋掉", G => {
  open(G); const x = setup(G), P = G.NUM.casino.truck.goods.choco.price, sum = () => x.w.chips + x.house.bankroll, s0 = sum();
  assert.ok(buy(G, x, "choco", 0).ok); assert.strictEqual(x.w.hdi.choco, 1); assert.strictEqual(x.w.chips, 5e6 - P); assert.strictEqual(sum(), s0);
  const r = buy(G, x, "choco", 0); assert.ok(r.ok && r.again); assert.strictEqual(x.w.hdi.choco, 1);
  assert.ok(!buy(G, x, "choco", 5).ok); assert.ok(JSON.stringify(x.house).includes("truckItem"));
});
T("一天上限，隔天重算；藥水一天壹瓶；放不下、籌碼不夠不能買", G => {
  open(G); const x = setup(G), g = G.NUM.casino.truck.goods.choco;
  for (let i = 0; i < g.perDay; i++) assert.ok(buy(G, x, "choco", i).ok);
  assert.ok(!buy(G, x, "choco", g.perDay).ok); assert.ok(buy(G, x, "choco", 0, NEXT).ok);
  assert.ok(buy(G, x, "ink", 0).ok); assert.ok(!buy(G, x, "ink", 1).ok);
  x.w.hdi.choco = G.hiRoom(x.w.hdi, "choco"); assert.ok(/放不下/.test(buy(G, x, "choco", 0, NEXT).reason));
  const y = setup(G, 0); assert.ok(/籌碼/.test(buy(G, y, "ink", 0).reason));
});
T("寶箱：藥水關著照舊；開著多壹格，其他三樣實際機率不變", G => {
  const C = G.NUM.casino.holdem.items, rate = () => { const n = {}; for (let i = 0; i < 10000; i++) { const x = setup(G), r = G.hiChest(x.w, DAY, (i + 0.5) / 10000); if (r.got) n[r.got] = (n[r.got] || 0) + 1; } return n; };
  const off = rate(); assert.ok(!off.ink); C.ink.on = true; const on = rate();
  for (const k of ["choco", "regret", "west"]) assert.ok(Math.abs(on[k] - off[k]) <= 10, k + " " + off[k] + "→" + on[k]);
  assert.ok(on.ink > 0);
});
console.log(fail ? "餐車道具：" + fail + " 項沒過" : "餐車道具：" + pass + " 項都過"); if (fail) process.exitCode = 1;
