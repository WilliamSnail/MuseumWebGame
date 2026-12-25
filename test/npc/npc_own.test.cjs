// 旅客用自己的錢打牌、買賣畫（決定 0243）：node test/npc/npc_own.test.cjs（npm test 也會跑）
// 帶上桌的從存款出、下桌回存款；賣畫的錢照當初出的比例回本人；還沒拿到存款的照舊；錢只搬不生。
const assert = require("assert");
const { load } = require("../load_shared.cjs"), L = require("../../tools/content/world/world_lib.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load({ __realMoney: true }); G.NUM.casino.grants = []; G.NUM.casino.govSweep.on = false; G.NUM.casino.worldDoc.market.on = false; G.NUM.casino.worldDoc.trade.on = false; try { fn(G); pass++; console.log("  ✓ " + name); } catch (e) { fail++; console.log("  ✗ " + name + "\n" + e.stack); } };
const PEOPLE = L.readNpcs().filter(n => n.kind !== "trace" && n.budget), who = id => PEOPLE.find(n => n.id === id);
const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
const DAY = "2026-12-28";
const mk = (G, pay = true) => { const h = G.casHouseFix(G.casHouseNew(), DAY).house; G.whFix(h); if (pay) G.nwPayday(h, DAY, PEOPLE); return h; };
const check = (G, h, msg) => { const a = G.wuAmounts(h); assert.strictEqual(sum(a), h.world, msg + "：總和"); assert.strictEqual(a["u-wallets"], G.nwTotal(h), msg + "：存款帳"); };

T("21 點：注從存款出，退注、賠付回存款，輸掉的就少了", G => {
  const h = mk(G), id = "c-bus", b0 = G.nwBal(h, id), w0 = h.world;
  assert.strictEqual(G.npcCasTake(h, id, 1000), 1000); assert.strictEqual(G.nwBal(h, id), b0 - 1000); assert.strictEqual(h.world, w0 - 1000); check(G, h, "下注");
  G.npcCasRefund(h, id, 1000); assert.strictEqual(G.nwBal(h, id), b0); assert.strictEqual(h.world, w0); check(G, h, "退注");
  G.npcCasTake(h, id, 1000); G.npcCasPay(h, DAY, id, 1000, { payout: 2000 }); assert.strictEqual(G.nwBal(h, id), b0 + 1000); check(G, h, "贏");
  G.npcCasTake(h, id, 1000); G.npcCasPay(h, DAY, id, 1000, { payout: 0 }); assert.strictEqual(G.nwBal(h, id), b0); check(G, h, "輸");
});
T("存款高出壹半多的部分才上牌桌：名單存款的六成（至少壹週收入）不動；輸光了那部分就不邀", G => {
  const h = mk(G), C = G.NUM.casino.npcCas, id = "c-bus", n = who(id), p = G.nwPlan(n), floor = Math.max(Math.floor(p.save * C.lossKeepPct / 100), p.week);
  assert.strictEqual(G.npcCasSpare(h, n), G.nwBal(h, id) - floor); assert.ok(G.npcCasRoom(h, DAY, n).lossLeft <= G.npcCasSpare(h, n));
  G.npcCasTake(h, id, G.npcCasSpare(h, n)); const R = G.npcCasRoom(h, DAY, n); assert.strictEqual(R.ok, false); assert.strictEqual(G.npcCasSpare(h, n, 5000), 5000, "桌上的籌碼還是他的");
  check(G, h, "到底了");
});
// 別桌先佔滿、開著不動
const full = (G, h, now) => G.npcCasHold(h, DAY, "hd:other", G.NUM.casino.npcCas.dayCap, now + G.NUM.casino.npcCas.holdMs);
T("別桌佔滿全館額度：我這桌的旅客下得了注、邀得到、不會走；今天真的輸贏到上限才會", G => {
  const h = mk(G), n = who("v-bai"), now = Date.parse(DAY) + 1000, C = G.NUM.casino.npcCas;
  full(G, h, now);
  assert.ok(G.npcCasBet(n, h, DAY, 0, "bj:a", now) > 0, "下得了注");
  assert.ok(G.npcCasBet(n, h, DAY, C.holdFloor, "bj:a", now) > 0, "同桌別的旅客下了很多，他還是下得了");
  assert.strictEqual(G.npcCasRoom(h, DAY, n).ok, true, "名單和要不要走只看真的輸贏");
  G.npcCasFix(h, DAY).net = -C.dayCap; assert.strictEqual(G.npcCasBet(n, h, DAY, 0, "bj:a", now), 0); assert.strictEqual(G.npcCasRoom(h, DAY, n).ok, false);
});
T("佔住的會到期：人不見了，幾分鐘後就不算；放掉幾次都壹樣、換日歸零", G => {
  const h = mk(G), now = Date.parse(DAY) + 1000, C = G.NUM.casino.npcCas, held = at => G.npcCasHeld(G.npcCasFix(h, DAY), null, at);
  full(G, h, now); assert.strictEqual(held(now), C.dayCap); assert.strictEqual(held(now + 10 * 60000), 0, "十分鐘後");
  G.npcCasHold(h, DAY, "hd:other", 0); G.npcCasHold(h, DAY, "hd:other", 0); assert.strictEqual(held(now), 0);
  full(G, h, now); assert.strictEqual(G.npcCasHeld(G.npcCasFix(h, "2026-12-29"), null, now), 0, "換日");
});
T("別桌先佔住時，開手最多再多 holdFloor：同時好幾桌也不比以前鬆很多", G => {
  const h = mk(G), C = G.NUM.casino.npcCas, now = Date.parse(DAY) + 1000;
  let total = 0;
  for (let i = 0; i < 16; i++) { const open = G.npcCasOpen(h, DAY, "hd:" + i, now); total += open; G.npcCasHold(h, DAY, "hd:" + i, open, now + 60000); }
  assert.strictEqual(total, C.dayCap + 15 * C.holdFloor); assert.ok(total <= 1010000);
});
T("拍賣規則那句跟旅客喊價對得上：旅客的畫別的旅客也喊", G => {
  const lot = { id: "r1", kind: "npc", npc: "v-bai", pub: 1, ref: 100000, reserve: 100000, base: Date.parse(DAY) + 2 * 864e5, closeAt: Date.parse(DAY) + 2 * 864e5, tier: "rare" };
  let cried = false;
  for (let i = 0; i < 50 && !cried; i++) cried = G.casAucNpcPlan(lot, null, { npcList: PEOPLE, secret: "s" + i }).some(p => p.npc.id !== "v-bai");
  assert.ok(cried); assert.ok(!/只有館友會喊/.test(G.CAS_AUC.rule)); assert.ok(/別的旅客都會喊/.test(G.CAS_AUC.rule));
});
T("帶不出比存款多的錢；存款是 0 的不上桌", G => {
  const h = mk(G), b = G.nwBal(h, "v-student");
  assert.strictEqual(G.npcCasTake(h, "v-student", b + 5000), b); assert.strictEqual(G.nwBal(h, "v-student"), 0); check(G, h, "全拿");
  assert.strictEqual(G.npcCasTake(h, "v-student", 1000), 0); assert.strictEqual(G.npcCasRoom(h, DAY, who("c-cat")).have, 0);
});
T("還沒拿到存款的旅客照舊用已知世界的錢，一天的上限照 perDay", G => {
  const h = mk(G, false), w0 = h.world, n = who("c-bus");
  assert.strictEqual(G.npcCasLossCap(h, n), Math.floor(n.budget.perDay * G.NUM.casino.npcCas.lossPct / 100));
  assert.strictEqual(G.npcCasTake(h, n.id, 1000), 1000); G.npcCasRefund(h, n.id, 1000); assert.strictEqual(h.world, w0); assert.strictEqual(G.nwBal(h, n.id), 0);
});
T("一天輸的上限：除了存款是 0 的，上桌的旅客都坐得上最小的德州桌；全館一天的上限沒動", G => {
  const h = mk(G), bb = G.NUM.casino.holdem.levels[0][1];
  for (const n of PEOPLE) { if (!n.budget.save || (n.casino && n.casino.table === false)) continue; if (n.budget.save * 0.4 >= 2 * bb) assert.ok(Math.min(G.npcCasLossCap(h, n), G.npcCasSpare(h, n)) >= 2 * bb, n.id); }
  assert.strictEqual(G.NUM.casino.npcCas.dayCap, 300000);
});
const sell = (G, pw, price = 100000) => {
  const h = mk(G), book = G.casArtBookFix(null), n = who("v-bai"), me = { chips: 1e9 };
  G.casArtBookAdd(book, "x", { day: DAY, how: "npc", name: n.name, npcId: n.id, amt: price, pw });
  book.works.x.sale = { day: DAY, price };
  const unit = G.nwUnitOf(h, n), a0 = G.wuAmounts(h), b0 = G.nwBal(h, n.id);
  const r = G.casArtNpcSold(h, book, me, { id: "x", price, day: DAY, uid: "u1", name: "館友" }, PEOPLE);
  const a1 = G.wuAmounts(h); check(G, h, "賣畫");
  return { back: price - r.fee, mine: G.nwBal(h, n.id) - b0, unit: a1[unit] - a0[unit], book };
};
T("賣畫：自己出多少比例就分回多少，其餘回集團", G => {
  const r = sell(G, 25000); assert.strictEqual(r.mine, Math.floor(r.back * 0.25)); assert.strictEqual(r.unit, r.back - r.mine);
  assert.ok(r.book.works.x.pw === undefined && r.book.works.x.paid === undefined, "賣掉就清");
});
T("賣畫：全部自己出的全部回本人；以前買的沒記的全部回集團", G => {
  const a = sell(G, 100000); assert.strictEqual(a.mine, a.back); assert.strictEqual(a.unit, 0);
  const b = sell(G, undefined); assert.strictEqual(b.mine, 0); assert.strictEqual(b.unit, b.back);
});
T("拿出來的時候：很有錢的留 28 天，存款掉到名單八成以下的 7 天，其他 14 天", G => {
  const add = (d, k) => new Date(Date.parse(d) + k * 864e5).toISOString().slice(0, 10);
  const run = (id, age, spend) => {
    const h = mk(G), book = G.casArtBookFix(null), n = who(id), got = add(DAY, -age);
    if (spend) G.nwSpend(h, id, Math.ceil(n.budget.save * 0.3));
    G.casArtBookAdd(book, "x", { day: got, how: "npc", name: n.name, npcId: id, amt: 10000 });
    return G.casArtNpcOffer(h, book, [{ id: "x", tier: 0, date: add(got, -7) }], DAY, PEOPLE).length;
  };
  assert.strictEqual(run("v-bai", 27), 0); assert.strictEqual(run("v-bai", 28), 1);
  assert.strictEqual(run("c-cafe", 13), 0); assert.strictEqual(run("c-cafe", 14), 1);
  assert.strictEqual(run("c-cafe", 7, true), 1); assert.strictEqual(run("c-cafe", 6, true), 0);
});
T("離桌自己講輸贏：輸贏夠大才講（14 字內）；小輸小贏、沒存款的照原本的台詞", G => {
  const h = mk(G), id = "c-bus", n = who(id), play = x => { G.npcCasTake(h, id, x); G.npcCasPay(h, DAY, id, x, { payout: 0 }); };
  play(1000); assert.strictEqual(G.npcCasOwnLine(h, DAY, n), "", "小輸不講");
  play(Math.ceil(G.npcCasLossCap(h, n) / 4)); assert.ok(G.CAS_NPC_OWN_LINES.lost.includes(G.npcCasOwnLine(h, DAY, n)));
  assert.strictEqual(G.npcCasOwnLine(mk(G, false), DAY, n), "");
  assert.strictEqual(G.npcCasOwnLine(h, DAY, Object.assign({}, n, { casino: { ownLine: false } })), "");
  for (const l of G.CAS_NPC_OWN_LINES.won.concat(G.CAS_NPC_OWN_LINES.lost)) assert.ok(Array.from(l).length <= 14, l);
});
T("旅客卡寫今天買了、賣掉了哪一幅", G => {
  const h = mk(G); G.casArtNpcDid(h, "c-bus", "buy", "甲", DAY); G.casArtNpcDid(h, "c-bus", "sell", "乙", DAY);
  const c = G.npcCardView("c-bus", { day: DAY, nowMs: Date.parse(DAY + "T12:00:00+08:00"), secret: "s", list: PEOPLE, counters: null, house: h });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(c.money.did)), ["今天買了《甲》", "今天賣掉了《乙》"]);
});
console.log(`npc_own.test：${pass} 過，${fail} 沒過`); process.exit(fail ? 1 : 0);
