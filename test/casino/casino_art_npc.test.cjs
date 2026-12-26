// 旅客逛到畫廊買畫（決定 0229、0269）：node test/casino/casino_art_npc.test.cjs
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); G.NUM.art.walkSd = 0; G.NUM.art.hoaxPct = 0; G.NUM.art.npcVisitPct = 100; G.NUM.art.npcPerShow = 9; G.NUM.art.npcGapDays = 0; /* 一趟一定買、同一天的展不限：下面各項只看各自那一條 */ try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const DAY = "2026-11-16", add = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
const npc = (id, unit, o) => ({ id, name: id, job: { unit }, budget: { tier: "collector", max: 2000000, perDay: 3000000 }, route: { auction: 1, hall: 10 }, stay: { daily: true, from: [10, 11] }, ...o });
// 三位天天來畫廊，到的時間分開（10、13、16 點後）
const LIST = [npc("v-a", "g-arts"), npc("v-b", "g-arts", { stay: { daily: true, from: [13, 14] } }), npc("v-c", "g-arts", { stay: { daily: true, from: [16, 17] } })];
const works = (G, n, tier = 0, date = add(DAY, -G.NUM.art.shelfDays)) => Array.from({ length: n }, (_, i) => ({ id: "w" + i, date, tier, title: "畫" }));
const world = G => { const house = G.casHouseFix(G.casHouseNew(), DAY).house; house.world = 10000000000; G.wuFix(house); return { house, book: G.casArtBookFix(null) }; };
const total = (G, h) => G.casBookTotal(G.casBookSnap([], h, 0, null));
const buy = (G, W, w, day = DAY, list = LIST, now) => G.casArtNpcBuy(W.house, W.book, w, day, list, "s", {}, { now });

T("一天最多 2 幅，錢從已知世界搬到莊家，總和不變，同一天只做一次", G => {
  const W = world(G), s0 = total(G, W.house), b0 = W.house.bankroll, w0 = W.house.world;
  const r = buy(G, W, works(G, 5));
  assert.strictEqual(r.length, 2);
  const paid = r[0].price + r[1].price;
  assert.strictEqual(W.house.bankroll - b0, paid); assert.strictEqual(w0 - W.house.world, paid); assert.strictEqual(total(G, W.house), s0);
  assert.notStrictEqual(r[0].npc, r[1].npc, "一位一天一幅");
  assert.ok(W.book.works[r[0].id].npcId); assert.strictEqual(buy(G, W, works(G, 5)).length, 0);
  assert.strictEqual(buy(G, W, works(G, 5), add(DAY, 1)).length, 2, "隔天再 2 幅");
});
T("架上當天的就能買；拍賣限定、有人收藏、過期太久、還沒展出的都不買", G => {
  const C = G.NUM.art, one = w => buy(G, world(G), w).length;
  assert.strictEqual(one(works(G, 2, 0, DAY)), 2);
  assert.strictEqual(one(works(G, 2).map(x => ({ ...x, auction: true }))), 0);
  assert.strictEqual(one(works(G, 2, 0, add(DAY, -C.shelfDays - C.npcLateDays))), 0);
  assert.strictEqual(one(works(G, 2, 0, add(DAY, 1))), 0);
  const W = world(G); W.house.art = { own: { w0: 1 } }; assert.strictEqual(buy(G, W, works(G, 1)).length, 0);
});
T("走到了才買：還沒到的不算；分幾次補算跟一次算一樣，同一趟不算兩次", G => {
  const base = G.npcDayStartMs(DAY), at = h => base + (h - 5) * 3600000, W = world(G), w = works(G, 5);
  assert.strictEqual(buy(G, W, w, DAY, LIST, at(9)).length, 0, "清晨沒有人買");
  const a = buy(G, W, w, DAY, LIST, at(12)); assert.strictEqual(a.length, 1); assert.ok(a[0].at >= at(10) && a[0].at <= at(12));
  assert.strictEqual(buy(G, W, w, DAY, LIST, at(12)).length, 0);
  const b = buy(G, W, w, DAY, LIST, at(23)); assert.strictEqual(b.length, 1);
  const Y = world(G), all = buy(G, Y, w, DAY, LIST, at(23));
  assert.deepStrictEqual(a.concat(b).map(x => [x.id, x.npc, x.at]), all.map(x => [x.id, x.npc, x.at]));
  assert.strictEqual(W.book.works[a[0].id].h.pop().at, a[0].at, "名冊記得幾點買的");
});
T("同一小時不連買；太早到的那一趟不算；機會是零就不買；同一天的展一共最多幾幅", G => {
  const same = [npc("v-a", "g-arts", { stay: { daily: true, from: [10, 10] } }), npc("v-b", "g-arts", { stay: { daily: true, from: [10, 10] } })];
  assert.strictEqual(buy(G, world(G), works(G, 5), DAY, same).length, 1);
  assert.strictEqual(buy(G, world(G), works(G, 5), DAY, [npc("v-a", "g-arts", { stay: { daily: true, from: [6, 7] } })]).length, 0);
  G.NUM.art.npcVisitPct = 0; assert.strictEqual(buy(G, world(G), works(G, 5)).length, 0);
  G.NUM.art.npcVisitPct = 100; G.NUM.art.npcPerShow = 1; const W = world(G);
  assert.strictEqual(buy(G, W, works(G, 5)).length, 1); assert.strictEqual(buy(G, W, works(G, 5), add(DAY, 1)).length, 0, "隔天也不能再買同一天的展");
});
T("杰哥那種（budget.shelf）：買得起尋常、不買少見，兩次至少隔 gapDays 天；存款留夠打牌，賣掉的錢回到出錢的人", G => {
  const jie = npc("v-jie", "g-arts", { job: { kind: "free" }, budget: { tier: "modest", max: 280000, perDay: 440000, week: 16000, save: 6800000, shelf: { tier: 0, gapDays: 14 } } });
  assert.strictEqual(buy(G, world(G), works(G, 2, 1), DAY, [jie]).length, 0, "少見不買");
  const bal = W => G.nwBal(W.house, "v-jie"), setBal = (W, n) => { G.nwFix(W.house); G.wuFix(W.house); G.nwMove(W.house, "pub", "v-jie", n, "npcSeed"); };
  const keep = 16000 + G.NUM.casino.npcCas.playKeep;
  const poor = world(G); setBal(poor, keep - 1000); const b0 = bal(poor), p = buy(G, poor, works(G, 2), DAY, [jie]);
  assert.strictEqual(p.length, 1); assert.strictEqual(p[0].fromWallet, 0); assert.strictEqual(bal(poor), b0, "錢少的時候存款一毛不出");
  const W = world(G); setBal(W, 5000000); const a = bal(W), r = buy(G, W, works(G, 2), DAY, [jie]);
  assert.strictEqual(r.length, 1); assert.ok(r[0].fromWallet > 0 && r[0].fromWallet <= 204000); assert.strictEqual(bal(W), a - r[0].fromWallet); assert.ok(bal(W) >= keep);
  const gap = d => buy(G, W, works(G, 2, 0, add(DAY, d)).map(x => ({ ...x, id: x.id + "-" + d })), add(DAY, d), [jie]).length;
  assert.strictEqual(gap(13), 0, "還沒隔滿"); assert.strictEqual(gap(14), 1);
  const d = add(DAY, G.NUM.art.npcHoldDays), w = works(G, 2), o = G.casArtNpcOffer(W.house, W.book, w, d, [jie])[0]; assert.ok(o, "照規則拿出來拍");
  const before = bal(W), me = { chips: o.price }, sold = G.casArtNpcSold(W.house, W.book, me, { id: o.id, price: o.price, day: d, uid: "u1", name: "小明" }, [jie]);
  assert.strictEqual(sold.unit, G.wuUnitOf(jie.job)); assert.ok(bal(W) > before, "他自己出的那一份回他的存款");
});
T("在牌桌上的那一趟不買；記下一趟幾點；旅客卡把買畫那一趟寫成畫廊", G => {
  const base = G.npcDayStartMs(DAY), at = h => base + (h - 5) * 3600000, W = world(G), w = works(G, 5), one = [LIST[0]];
  const busy = world(G); busy.house.npcCas = { at: { "v-a": { since: at(9), until: at(14) } } }; assert.strictEqual(buy(G, busy, w, DAY, one).length, 0);
  buy(G, W, w, DAY, LIST, at(9)); assert.ok(W.house.artNpc.next >= at(10) && W.house.artNpc.next < at(12));
  buy(G, W, w, DAY, LIST, at(23)); assert.strictEqual(W.house.artNpc.next, base + 86400000);
  const b = buy(G, world(G), w, DAY, one)[0], Y = world(G); buy(G, Y, w, DAY, one);
  const card = G.npcCardView("v-a", { day: DAY, nowMs: b.at + 60000, secret: "s", list: one, house: Y.house });
  assert.strictEqual(card.where.label, "畫廊"); assert.strictEqual(card.where.room, "gallery"); assert.ok(card.today.some(x => x.label === "畫廊"));
});
T("同一位隔 npcGapDays 天才再買；喜歡的稀有度先挑；今天已經付掉的算進一天上限", G => {
  G.NUM.art.npcGapDays = 7;
  const one = [LIST[0]], W = world(G), go = d => buy(G, W, works(G, 2, 0, add(DAY, d)).map(x => ({ ...x, id: x.id + "-" + d })), add(DAY, d), one).length;
  assert.strictEqual(go(0), 1); assert.strictEqual(go(6), 0); assert.strictEqual(go(7), 1);
  const mixed = works(G, 6).map((x, i) => ({ ...x, tier: i === 3 ? 1 : 0 }));
  assert.strictEqual(buy(G, world(G), mixed, DAY, [{ ...LIST[0], likes: ["少見"] }])[0].id, "w3");
  const px = buy(G, world(G), works(G, 1), DAY, one)[0].price, max = G.casArtNpcDayMax(LIST[0]);
  const paid = n => { const Y = world(G); G.casArtNpcSpend(Y.house, "v-a", n, DAY, true); return buy(G, Y, works(G, 1), DAY, one).length; };
  assert.strictEqual(paid(max - px), 1); assert.strictEqual(paid(max - px + 1000), 0);
});
T("23:50 以後到的不買；跨年：隔天數照算、今年花的歸零", G => {
  const late = (from, id) => [npc(id, "g-arts", { stay: { daily: true, from: [from, from] } })];
  assert.strictEqual(buy(G, world(G), works(G, 2), DAY, late(23.75, "v-a")).length, 1);
  assert.strictEqual(buy(G, world(G), works(G, 2), DAY, late(23.9, "v-a")).length, 0);
  G.NUM.art.npcGapDays = 7;
  const W = world(G), go = d => buy(G, W, works(G, 2, 0, d).map(x => ({ ...x, id: x.id + d })), d, [LIST[0]]).length;
  assert.strictEqual(go("2026-12-31"), 1); assert.strictEqual(go("2027-01-01"), 0); assert.strictEqual(go("2027-01-07"), 1);
  assert.strictEqual(W.house.artNpc.year, "2027");
});
T("改版那一天：舊做法今天買過了就不再買", G => {
  const W = world(G); G.casArtNpcState(W.house, DAY).day = DAY;
  assert.strictEqual(buy(G, W, works(G, 5)).length, 0); assert.strictEqual(buy(G, W, works(G, 5), add(DAY, 1)).length, 2);
});
T("煞車：集團不是一般、今年花超過上限、手上滿了、買不起，都不買", G => {
  const stop = (f, list = LIST) => { const W = world(G); f(W); return buy(G, W, works(G, 2), DAY, list).length; };
  assert.strictEqual(stop(W => { G.whFix(W.house).st["g-arts"].s = "cut"; }), 0);
  assert.strictEqual(stop(W => { G.casArtNpcState(W.house, DAY).units["g-arts"] = G.wuHave(W.house, "g-arts"); }), 0);
  assert.strictEqual(stop(W => { for (const n of LIST) for (let i = 0; i < G.NUM.art.npcHoldMax; i++) W.book.works[n.id + i] = { npcId: n.id }; }), 0);
  assert.strictEqual(stop(() => {}, [npc("v-d", "g-arts", { budget: { tier: "modest", max: 200000, perDay: 300000 } })]), 0);
  assert.strictEqual(stop(() => {}), 2);
});
T("收藏家上限放大到買得起少見", G => {
  assert.strictEqual(G.casArtNpcMax(LIST[0]), G.NUM.art.npcCollectorMax);
  assert.strictEqual(G.casArtNpcMax(npc("x", "g-arts", { budget: { tier: "modest", max: 200000, perDay: 300000 } })), 200000);
});
T("一天買畫合計上限：架上最貴的兩幅＋拍賣乘完景氣和外資，都不超過；景氣最差那天還買得起一幅珍藏", G => {
  const C = G.NUM.art, W = world(G), r = buy(G, W, works(G, 5, 1));
  assert.ok(r.length === C.npcShelfPerDay && r.reduce((a, x) => a + x.price, 0) <= G.casArtNpcShelfMax());
  for (const b of [-1, 0, 1]) for (const fp of [0, 30, 100]) assert.ok(G.casArtNpcShelfMax() + G.casArtNpcAucCap({ econ: { b } }, fp) <= C.npcBuyDay, `${b} ${fp}`);
  assert.ok(G.casArtNpcAucCap({ econ: { b: -1 } }, 0) >= C.npcCollectorMax);
  C.npcBuyDay = 0; assert.strictEqual(G.casArtNpcAucCap({}, 0), 0);
});
T("錢包先出，不夠集團補", G => {
  const W = world(G), before = G.wuHave(W.house, "g-arts");
  G.nwFix(W.house); W.house.npcw.day = DAY;
  const x = G.wuFix(W.house); x.adj["u-npcwallet"] = (x.adj["u-npcwallet"] || 0);
  const r = buy(G, W, works(G, 1));
  assert.strictEqual(r.length, 1);
  assert.ok(before - G.wuHave(W.house, "g-arts") > 0);
});
T("拿出來拍：滿兩週、一天一幅、缺錢集團先；館友買走守恆、錢回集團；流標冷卻", G => {
  const C = G.NUM.art, W = world(G), w = works(G, 3);
  buy(G, W, w); buy(G, W, w, add(DAY, 1));
  const held = Object.keys(W.book.works); assert.strictEqual(held.length, 3);
  const offer = d => G.casArtNpcOffer(W.house, W.book, w, d, LIST);
  assert.strictEqual(offer(add(DAY, C.npcHoldDays - 1)).length, 0, "沒滿兩週");
  const d = add(DAY, C.npcHoldDays), o = offer(d);
  assert.strictEqual(o.length, 1); assert.strictEqual(offer(d).length, 0, "一天一次");
  const me = { chips: o[0].price + 10 }, snap = () => G.casBookTotal(G.casBookSnap([me], W.house, 0, null));
  const s0 = snap(), b0 = W.house.budget, unit0 = G.wuHave(W.house, "g-arts");
  assert.strictEqual(G.casArtNpcSold(W.house, W.book, me, { id: o[0].id, price: o[0].price - 1, day: d, uid: "u1" }, LIST), null);
  const r = G.casArtNpcSold(W.house, W.book, me, { id: o[0].id, price: o[0].price, day: d, uid: "u1", name: "小明" }, LIST);
  assert.ok(r); assert.strictEqual(snap(), s0); assert.strictEqual(me.chips, 10); assert.strictEqual(W.house.budget - b0, r.fee);
  assert.ok(Math.abs(G.wuHave(W.house, "g-arts") - unit0 - (r.price - r.fee)) <= 5);
  assert.ok(!W.book.works[o[0].id].npcId); assert.strictEqual(W.book.works[o[0].id].own.u1, "小明");
  assert.strictEqual(W.house.art.own[o[0].id], 1); assert.strictEqual(W.house.art.paid, r.price);
  for (const x of Object.values(W.book.works)) delete x.npcAt; // 舊紀錄沒有 npcAt 也要拿得出來
  const d2 = add(d, 1), p = offer(d2)[0]; assert.ok(p && p.id !== o[0].id);
  assert.ok(G.casArtNpcUnsold(W.book, p.id, d2));
  assert.ok(!offer(add(d2, 1)).some(x => x.id === p.id), "流標要等");
  C.npcReturnAfter = 1; const q = offer(add(d2, 2)); if (q[0]) { G.casArtNpcUnsold(W.book, q[0].id, add(d2, 2)); assert.ok(!W.book.works[q[0].id].npcId); assert.strictEqual(W.book.works[q[0].id].h.pop().how, "return"); }
});
T("架上買的記進他今天花的（不算進拍賣的總額）；今天有場要收、他正領先的，加起來不超過一天上限", G => {
  const W = world(G), r = buy(G, W, works(G, 1, 1)), P = W.house.art.npcPaid; assert.strictEqual(P.day, DAY); assert.strictEqual(P.by[r[0].npc], r[0].price); assert.strictEqual(P.n, 0);
  const one = [LIST[0]], max = G.NUM.art.npcCollectorMax, go = lead => { const Y = world(G); return G.casArtNpcBuy(Y.house, Y.book, works(G, 1, 1), DAY, one, "s", lead).length; }, px = r[0].price;
  assert.strictEqual(go({}), 1); assert.strictEqual(go({ "v-a": max - px }), 1); assert.strictEqual(go({ "v-a": max - px + 1000 }), 0); assert.strictEqual(go({ "v-b": max }), 1, "別人的不算他的");
  const lot = (npc, amt, d) => ({ pub: true, base: G.casAucCloseAt(DAY, d), top: { npc, amt } }), L = G.casAucNpcLead({ open: [lot("v-a", 5, 0), lot("v-a", 7, 0), lot("v-a", 9, 1), { pub: true, base: G.casAucCloseAt(DAY, 0), top: { u: "u1", amt: 3 } }, { base: 1, bids: {} }] }, DAY);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(L)), { "v-a": 12 }, "只算今天收標的");
});
T("以前賣過的畫，旅客帶走時記成第二次賣出", G => {
  for (const again of [false, true]) { const W = world(G); if (again) { G.casArtBookAdd(W.book, "w0", { day: add(DAY, -5), how: "buy", uid: "u1", name: "甲", amt: 1 }); G.casArtBookAdd(W.book, "w0", { day: add(DAY, -4), how: "sell", uid: "u1", amt: 1 }); } const r = buy(G, W, works(G, 1)); assert.strictEqual(r.length, 1); assert.strictEqual(W.house.act.artAgain || 0, again ? r[0].price : 0); }
});
console.log(`旅客帶走架上的畫：${pass} 過 ${fail} 敗`);
process.exit(fail ? 1 : 0);
