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
  assert.strictEqual(G.npcCasSpare(h, n), G.nwBal(h, id) - floor); assert.strictEqual(G.npcCasRoom(h, DAY, n).have, G.npcCasSpare(h, n));
  G.npcCasTake(h, id, G.npcCasSpare(h, n)); const R = G.npcCasRoom(h, DAY, n); assert.strictEqual(R.ok, false); assert.strictEqual(G.npcCasSpare(h, n, 5000), 5000, "桌上的籌碼還是他的");
  check(G, h, "到底了");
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
T("還沒拿到存款的旅客照舊用已知世界的錢，一天輸贏沒有上限", G => {
  const h = mk(G, false), w0 = h.world, n = who("c-bus");
  assert.strictEqual(G.npcCasTake(h, n.id, 1000), 1000); G.npcCasRefund(h, n.id, 1000); assert.strictEqual(h.world, w0); assert.strictEqual(G.nwBal(h, n.id), 0);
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
  play(Math.ceil(G.nwPlan(n).save * G.NUM.casino.npcCas.ownLinePct / 100)); assert.ok(G.CAS_NPC_OWN_LINES.lost.includes(G.npcCasOwnLine(h, DAY, n)));
  assert.strictEqual(G.npcCasOwnLine(mk(G, false), DAY, n), "");
  assert.strictEqual(G.npcCasOwnLine(h, DAY, Object.assign({}, n, { casino: { ownLine: false } })), "");
  for (const l of G.CAS_NPC_OWN_LINES.won.concat(G.CAS_NPC_OWN_LINES.lost)) assert.ok(Array.from(l).length <= 14, l);
});
T("旅客卡寫今天買了、賣掉了哪一幅", G => {
  const h = mk(G); G.casArtNpcDid(h, "c-bus", "buy", "甲", DAY); G.casArtNpcDid(h, "c-bus", "sell", "乙", DAY);
  const c = G.npcCardView("c-bus", { day: DAY, nowMs: Date.parse(DAY + "T12:00:00+08:00"), secret: "s", list: PEOPLE, counters: null, house: h });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(c.money.did)), ["今天買了《甲》", "今天賣掉了《乙》"]);
});
T("三位常客坐不起最小的德州大桌時，換日從出錢的單位補到名單存款；一天一次；那邊錢不夠就不補（決定 0258）", G => {
  const h = mk(G), K = G.NUM.casino.npcCas, three = K.sure;
  assert.deepStrictEqual(PEOPLE.filter(n => n.budget.refill).map(n => n.id).sort(), [...three].sort());
  const empty = () => three.forEach(id => G.npcCasTake(h, id, G.npcCasSpare(h, who(id))));
  empty(); const bin = G.nwBal(h, "v-bin"), pot = G.wuAmounts(h)["u-culture"];
  G.nwPayday(h, DAY, PEOPLE); assert.strictEqual(G.nwBal(h, "v-bin"), bin, "同一天不補");
  G.nwPayday(h, "2026-12-29", PEOPLE);
  for (const id of three) assert.ok(G.npcCasSpare(h, who(id)) >= 2 * K.refillBB, id + " 坐得下了");
  assert.strictEqual(h.npcw.refill.n, three.length); assert.ok(pot - G.wuAmounts(h)["u-culture"] >= h.npcw.refill.sum - 2, "從文化部出");
  check(G, h, "補完");
  empty(); const low = G.nwBal(h, "v-bin");
  const poor = PEOPLE.map(n => (n.budget && n.budget.refill ? { ...n, budget: { ...n.budget, save: 1e13 } } : n));
  G.nwPayday(h, "2026-12-30", poor); assert.ok(G.nwBal(h, "v-bin") < low + 1e12, "那邊錢不夠就不補"); assert.strictEqual(h.npcw.refill.n, three.length);
});
T("當天見底就當場補一筆小的，不限次數；別的旅客不補", G => {
  const h = mk(G), K = G.NUM.casino.npcCas, n = who("v-bin");
  for (let k = 0; k < 3; k++) {
    G.npcCasTake(h, n.id, G.npcCasSpare(h, n));
    assert.strictEqual(G.npcCasSpare(h, n), 0); assert.ok(G.npcCasTop(h, n) > 0); assert.strictEqual(G.npcCasSpare(h, n), K.refillTop);
    assert.strictEqual(G.npcCasTop(h, n), 0, "還有錢不補");
  }
  const other = PEOPLE.find(x => x.budget && x.budget.save && !K.sure.includes(x.id));
  assert.strictEqual(G.npcCasTop(h, { ...other, budget: { ...other.budget, refill: "u-culture" } }), 0);
  check(G, h, "當場補完");
});
T("補到錢的那幾句（輸光、又有錢、餐車）有日期開關：那天以前照補、不出聲也不記", G => {
  const K = G.NUM.casino.npcCas, n = who("v-bin"), before = new Date(Date.parse(K.newsFrom + "T00:00:00Z") - 86400000).toISOString().slice(0, 10);
  for (const [day, say] of [[before, false], [K.newsFrom, true]]) {
    const h = mk(G); G.npcCasTake(h, n.id, G.npcCasSpare(h, n));
    assert.strictEqual(G.npcCasTopNews(h, day, n), say, day); assert.strictEqual(G.npcCasSpare(h, n), K.refillTop, "錢照補");
    assert.strictEqual(G.npcCasRich(h, day).includes(n.id), say);
    assert.strictEqual(G.npcCasTopNews(h, day, n), say, "還沒講（被拒、坐不下）：下次還講得到");
    G.npcCasTold(h, day, n.id); assert.strictEqual(G.npcCasTopNews(h, day, n), false, "講過就不再講");
    assert.strictEqual(G.npcCasRich(h, day).includes(n.id), say, "餐車那組還在");
  }
  for (const id of ["v-jie", "v-wei", "v-bin", "v-weima"]) {
    const p = who(id); assert.ok(p.casino.lines.broke.length >= 3 && p.casino.lines.again.length >= 3, id);
    for (const r of p.casino.reply || []) if (/阿嬤匯的|借他們放|好可怕|不要花光/.test(r.hear)) assert.ok(who(r.who).casino.lines.again.includes(r.hear), id + " " + r.hear);
  }
});
T("文化部第二次撥款只撥一次，已知世界總額不變", G => {
  const h = mk(G), world = h.world, C = G.NUM.casino.govSweep; C.on = true;
  G.govGrant(h); assert.strictEqual(h.govGrant, C.cultureGrant); assert.ok(h.govGrant2 > 0 && h.govGrant2 <= C.cultureGrant2, "公共機構帳上不夠就搬得出的");
  const a = G.wuAmounts(h)["u-culture"]; assert.strictEqual(G.govGrant(h), 0); assert.strictEqual(h.world, world); assert.strictEqual(G.wuAmounts(h)["u-culture"], a);
});

T("早上補：持股基金算他的錢，錢還在就不補；換日前還在桌上的跳過；投資時留一筆打牌的錢", G => {
  const h = mk(G), K = G.NUM.casino.npcCas, n = who("v-bin"), take = () => G.npcCasTake(h, n.id, G.npcCasSpare(h, n));
  take(); h.npcFund = { p: { "v-bin": { mf: { x: [1, n.budget.save] }, cp: {} } } }; const b = G.nwBal(h, n.id);
  G.nwPayday(h, "2026-12-29", PEOPLE); assert.strictEqual(G.nwBal(h, n.id), b, "投資在外面，不補");
  assert.ok(G.npcCasTop(h, n) > 0, "手上沒錢還是有一小筆打牌");
  delete h.npcFund; take(); h.npcCas = { day: DAY, by: {}, at: { "v-bin": { pid: "p", until: Date.parse("2026-12-30T05:00:00+08:00") } } }; const c = G.nwBal(h, n.id);
  G.nwPayday(h, "2026-12-30", PEOPLE); assert.strictEqual(G.nwBal(h, n.id), c, "還在桌上不補");
  assert.strictEqual(G.nwPlayKeep(n), n.budget.week + K.playKeep); assert.strictEqual(G.nwPlayKeep({ budget: { week: 1 } }), 0);
});

console.log(`npc_own.test：${pass} 過，${fail} 沒過`); process.exit(fail ? 1 : 0);
