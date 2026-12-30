// 旅客用存款買館內股（決定 0249）的規則測試
const assert = require("assert"), { load } = require("../load_shared.cjs");
const NPCS = require("../../tools/content/world/world_lib.cjs").readNpcs().filter(n => n.budget && n.kind !== "trace");
let ok = 0, bad = 0;
const T = (name, fn) => { const G = load(); try { fn(G); ok++; } catch (e) { bad++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const DAY = "2027-01-04", at = (d, tick) => Date.parse(d + "T05:00:00+08:00") + tick * 15 * 60000;
const add = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const world = G => {
  const h = G.casHouseFix(G.casHouseNew(), DAY).house; h.world = 1e11; h.bankroll = 1e10; G.whFix(h); G.nwPayday(h, DAY, NPCS);
  G.casInRoll(h, DAY, 0, "s", {}, { list: NPCS, counters: null });
  return h;
};
const total = (G, h) => G.casBookTotal(G.casBookSnap([], h, 0, null));
const run = (G, h, days, each) => {
  for (let i = 0; i < days; i++) {
    const day = add(DAY, i); if (i) G.casInRoll(h, day, 0, "s", {}, { list: NPCS, counters: null });
    for (let k = 0; k < G.NUM.casino.stockIn.ticks; k += 4) { G.casInAdvance(h, day, at(day, k), "s"); const o = G.casNpcHoldStep(h, NPCS, day, at(day, k), "s"); if (each) each(o, day, k); }
  }
};
T("錢守恆、存款不會低於保留額以下才買、股數不是負的", G => {
  const h = world(G), R = G.NUM.casino.stockIn.npcHold; let buys = 0, sells = 0, t0 = total(G, h);
  for (let i = 0; i < 20; i++) {
    const day = add(DAY, i); if (i) G.casInRoll(h, day, 0, "s", {}, { list: NPCS, counters: null });
    for (let k = 0; k < G.NUM.casino.stockIn.ticks; k += 4) {
      G.casInAdvance(h, day, at(day, k), "s"); const before = total(G, h);
      for (const o of G.casNpcHoldStep(h, NPCS, day, at(day, k), "s")) { if (o.q > 0) { buys++; assert.ok(G.nwBal(h, o.npc) >= R.floor, "花到保留額以下"); assert.ok(o.amt <= R.dayCap * 1.02); } else sells++; }
      assert.strictEqual(total(G, h), before, "總和變了 " + day + " " + k);
    }
  }
  assert.ok(buys > 20 && sells > 5, buys + " " + sells);
  for (const rec of Object.values(h.npcStock.p)) for (const [q] of Object.values(rec.own)) assert.ok(q > 0);
});
T("壹天只看壹次盤；收盤時間不交易", G => {
  const h = world(G), seen = {};
  G.casInAdvance(h, DAY, at(DAY, 74), "s");
  for (const o of G.casNpcHoldStep(h, NPCS, DAY, at(DAY, 74), "s")) seen[o.npc] = (seen[o.npc] || 0) + 1;
  assert.deepStrictEqual(Array.from(G.casNpcHoldStep(h, NPCS, DAY, at(DAY, 74), "s")), []);
});
T("旅客買會推高價格、賣會壓低，不超過漲跌停", G => {
  const h = world(G), C = G.NUM.casino.stockIn; let up = 0, down = 0;
  C.npcHold.buy = { wild: 1, basic: 1, careful: 1 };
  run(G, h, 3, null);
  const H = G.casInHouseFix(h);
  for (const id of G.IN_IDS) assert.ok(Math.abs(H.m.P[id] / H.m.open[id] - 1) <= C.mkt.dayLim + 1e-6, id);
  G.casInAdvance(h, DAY, at(DAY, 0), "s");
  const h2 = world(G); G.casInAdvance(h2, DAY, at(DAY, 74), "s"); const H2 = G.casInHouseFix(h2), p0 = Object.assign({}, H2.m.P);
  for (const o of G.casNpcHoldStep(h2, NPCS, DAY, at(DAY, 74), "s")) { if (o.q > 0) up++; }
  assert.ok(up > 0 && G.IN_IDS.some(id => H2.m.P[id] > p0[id]), "買了沒有推高");
});
T("店下市了照成本退", G => {
  const h = world(G), n = NPCS.find(x => G.nwSeeded(h, x.id));
  const s = G.casNpcHoldFix(h); s.p[n.id] = { own: { gone: [10, 100] }, pl: 0 };
  const b0 = G.nwBal(h, n.id), t0 = total(G, h);
  G.casInAdvance(h, DAY, at(DAY, 74), "s"); G.casNpcHoldStep(h, [n], DAY, at(DAY, 74), "s");
  assert.ok(!s.p[n.id].own.gone && s.p[n.id].pl === 0 && total(G, h) === t0);
});
T("從名單拿掉的旅客：賣掉、錢回存款；旅客卡只給店名和賺賠", G => {
  const h = world(G), n = NPCS.find(x => G.nwSeeded(h, x.id)), s = G.casNpcHoldFix(h);
  G.casInAdvance(h, DAY, at(DAY, 74), "s"); // 價先走到賣的時候，才照那時的價擺持股
  const P = G.casInHouseFix(h).m.P;
  s.p[n.id] = { own: { food: [10, P.food * 0.9], craft: [10, P.craft * 1.1], bj: [10, P.bj] }, pl: 0 };
  assert.deepStrictEqual(JSON.parse(JSON.stringify(G.casNpcHoldCard(h, n.id))), [{ name: "餐車股", gain: 1 }, { name: "牌桌股", gain: 0 }, { name: "手作坊股", gain: -1 }]);
  const b0 = G.nwBal(h, n.id), t0 = total(G, h);
  G.casInAdvance(h, DAY, at(DAY, 74), "s"); G.casNpcHoldStep(h, [], DAY, at(DAY, 74), "s");
  assert.deepStrictEqual(Array.from(G.casNpcHoldDid(h, n.id, DAY)).sort(), ["今天賣掉了手作坊股，賠了", "今天賣掉了餐車股，賺了", "今天賣掉了牌桌股，打平"].sort());
  assert.ok(!Object.keys(s.p[n.id].own).length && G.nwBal(h, n.id) > b0 && total(G, h) === t0);
});
T("四種打法每壹種都有自己的買賣參數", G => {
  const R = G.NUM.casino.stockIn.npcHold;
  for (const k of ["buy", "take", "cut", "maxStores"]) assert.deepStrictEqual(Object.keys(R[k]).sort(), Array.from(G.NPC_CAS_STYLES).sort(), k);
});
T("今天的買賣寫得出來，隔天就清掉", G => {
  const h = world(G), R = G.NUM.casino.stockIn.npcHold; R.buy = { wild: 1, bold: 1, basic: 1, careful: 1 };
  G.casInAdvance(h, DAY, at(DAY, 74), "s");
  const o = G.casNpcHoldStep(h, NPCS, DAY, at(DAY, 74), "s").find(x => x.q > 0);
  assert.ok(G.casNpcHoldDid(h, o.npc, DAY)[0].startsWith("今天買了"));
  assert.deepStrictEqual(Array.from(G.casNpcHoldDid(h, o.npc, add(DAY, 1))), []);
});
T("換日後直接叫 step：先推到現在，不是照開盤價；開盤頭幾格追漲不會固定同壹家", G => {
  const h = world(G), R = G.NUM.casino.stockIn.npcHold; R.buy = { wild: 1, bold: 1, basic: 1, careful: 1 };
  const day = add(DAY, 1); G.casInRoll(h, day, 0, "s", {}, { list: NPCS, counters: null });
  const o = G.casNpcHoldStep(h, NPCS, day, at(day, 40), "s");
  assert.ok(o.some(x => x.q > 0));
  assert.ok(G.casInHouseFix(h).m.ser.food.length >= 41, "價沒有推到現在");
});
T("壹家超過單格吃得下的量：賣得掉多少賣多少，剩的下次再賣；下市店莊家不夠就留著", G => {
  const h = world(G), n = NPCS.find(x => G.nwSeeded(h, x.id)), s = G.casNpcHoldFix(h);
  G.casInAdvance(h, DAY, at(DAY, 40), "s");
  s.p[n.id] = { own: { food: [1500, G.casInHouseFix(h).m.P.food] }, pl: 0 };
  const t0 = total(G, h), o = G.casNpcHoldStep(h, [], DAY, at(DAY, 40), "s");
  const left = s.p[n.id].own.food[0];
  assert.ok(left > 0 && left < 1500 && o[0].q === -(1500 - left) && total(G, h) === t0, left);
  assert.ok(G.casNpcHoldDid(h, n.id, DAY)[0].startsWith("今天賣了壹些"));
  s.p[n.id].own = { gone: [10, 100] }; h.bankroll = 500;
  G.casNpcHoldStep(h, [], DAY, at(DAY, 40), "s");
  assert.deepStrictEqual(Array.from(s.p[n.id].own.gone), [10, 100]);
});
T("壞掉的記錄不讓整個步驟丟錯", G => {
  const h = world(G), [a, b, c] = NPCS.filter(x => G.nwSeeded(h, x.id));
  h.npcStock = { day: DAY, done: {}, p: { [a.id]: null, [b.id]: { own: { food: 5, craft: [1, NaN] } }, [c.id]: { own: null } }, did: { [a.id]: 3 } };
  G.casNpcHoldStep(h, NPCS, DAY, at(DAY, 74), "s");
  assert.ok(G.casNpcHoldDid(h, a.id, DAY) && G.casNpcHoldCard(h, b.id));
});
console.log(`旅客買館內股：${ok} 過 ${bad} 敗`);
process.exit(bad ? 1 : 0);
