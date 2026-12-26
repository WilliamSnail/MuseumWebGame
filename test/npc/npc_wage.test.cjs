// 旅客週薪和存款（決定 0240，shared/world/core.js 的 nwPayday）：node test/npc/npc_wage.test.cjs（npm test 也會跑）
// 第一次的存款只給一次、從公共搬、總和不變；每週第一次有人進館發薪水（星期一沒人也補得到、不會兩次）；生活費交回家計；
// 被裁的沒有薪水；領得少的門票家裡付；零用是一週的上限；買畫一個月最多拿存款的 artMonthPct%；舊資料沒有新欄位不壞。
const assert = require("assert");
const { load } = require("../load_shared.cjs"), L = require("../../tools/content/world/world_lib.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load({ __realMoney: true }); G.NUM.casino.grants = []; G.NUM.casino.govSweep.on = false; G.NUM.casino.worldDoc.market.on = false; G.NUM.casino.worldDoc.trade.on = false; try { fn(G); pass++; } catch (e) { fail++; console.log("✗", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const all = L.readNpcs(), PEOPLE = all.filter(n => n.kind !== "trace" && n.budget);
const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
const SEED = "2026-11-11", MON = "2026-11-16", TUE = "2026-11-17", WED = "2026-11-18", NEXT = "2026-11-23";
const mk = G => { const h = G.casHouseFix(G.casHouseNew(), SEED).house; G.whFix(h); for (const u of Object.keys(h.wh.st)) h.wh.st[u] = { s: "normal", low: 0 }; return h; };
const who = id => PEOPLE.find(n => n.id === id);
const bal = (G, h) => Object.fromEntries(PEOPLE.map(n => [n.id, G.nwBal(h, n.id)]));
const check = (G, h, msg) => { const a = G.wuAmounts(h); assert.strictEqual(sum(a), h.world, msg + "：總和"); assert.strictEqual(a["u-wallets"], G.nwTotal(h), msg + "：存款帳"); };

T("第一次：每人拿到名單上的存款，從公共搬，已知世界不變；隔天不會再給", G => {
  const h = mk(G), a0 = G.wuAmounts(h), w0 = h.world;
  assert.ok(G.nwPayday(h, SEED, PEOPLE));
  for (const n of PEOPLE) assert.strictEqual(G.nwBal(h, n.id), n.budget.save, n.id);
  const a = G.wuAmounts(h); assert.strictEqual(h.world, w0); assert.ok(Math.abs((a0.pub - a.pub) - G.nwTotal(h)) <= 5, "從公共出"); check(G, h, "第一次");
  assert.ok(!G.nwPayday(h, SEED, PEOPLE)); G.nwSpend(h, "c-bus", 1000); G.nwPayday(h, "2026-11-12", PEOPLE); assert.strictEqual(G.nwBal(h, "c-bus"), who("c-bus").budget.save - 1000, "花掉的不補");
});
T("名單多一位：只有他拿到第一次的存款", G => {
  const h = mk(G); G.nwPayday(h, SEED, PEOPLE.filter(n => n.id !== "c-bus")); assert.strictEqual(G.nwBal(h, "c-bus"), 0);
  const b0 = G.nwBal(h, "c-cafe"); G.nwPayday(h, "2026-11-12", PEOPLE); assert.strictEqual(G.nwBal(h, "c-bus"), who("c-bus").budget.save); assert.strictEqual(G.nwBal(h, "c-cafe"), b0); check(G, h, "多一位");
});
T("舊錢包（沒有 seed、payWeek）：舊的錢先還集團，換成名單上的存款", G => {
  const h = mk(G); h.npcw = { day: "2026-11-10", bal: {}, lay: {}, job: {}, ev: [] }; G.nwFix(h);
  G.nwMove(h, "g-daily", "c-bus", 40000, "wageNpc"); G.nwPayday(h, SEED, PEOPLE); assert.strictEqual(G.nwBal(h, "c-bus"), who("c-bus").budget.save); check(G, h, "舊資料");
});
T("星期一沒有人進館：星期三第一次進館一樣發，只發一次；下週再發", G => {
  const h = mk(G); G.nwPayday(h, SEED, PEOPLE); const b0 = bal(G, h);
  G.nwPayday(h, WED, PEOPLE); const b1 = bal(G, h); assert.ok(b1["c-bus"] > b0["c-bus"], "公車司機有多");
  G.nwPayday(h, "2026-11-19", PEOPLE); assert.deepStrictEqual(bal(G, h), b1, "同一週不再發");
  G.nwPayday(h, NEXT, PEOPLE); assert.ok(G.nwBal(h, "c-bus") > b1["c-bus"]); check(G, h, "兩週");
  const C = G.NUM.casino.worldDoc.wallet, bus = who("c-bus").budget, keep = Math.min(Math.floor(bus.week * C.keepMaxPct / 100), Math.floor(bus.save * C.keepPct / 100));
  const pocket = Math.max(Math.floor(bus.week * C.pocketPct / 100), G.NUM.casino.npcSpend.ticket * C.pocketTickets);
  assert.strictEqual(b1["c-bus"] - b0["c-bus"], Math.min(bus.week, pocket + keep), "薪水扣掉生活費");
  assert.ok(sum(h.led.units) > 0 && Object.keys(h.led.units).some(k => k.startsWith("npcLiving|u-wallets|u-household")), "生活費交回家計");
});
T("跳過好幾週沒人進館：只發一次", G => {
  const a = mk(G), b = mk(G); for (const h of [a, b]) G.nwPayday(h, SEED, PEOPLE);
  G.nwPayday(a, MON, PEOPLE); G.nwPayday(b, "2026-12-07", PEOPLE); assert.strictEqual(G.nwBal(a, "c-bus"), G.nwBal(b, "c-bus"));
});
T("被裁的沒有薪水；集團減薪，薪水跟著打折", G => {
  const h = mk(G); G.nwPayday(h, SEED, PEOPLE); const b0 = G.nwBal(h, "c-bus"); G.NUM.casino.worldDoc.wallet.layoffPct = 0; G.NUM.casino.worldDoc.wallet.findPct = 0; h.npcw.lay["c-bus"] = { since: MON }; h.wh.st["g-daily"].s = "layoff";
  G.nwPayday(h, MON, PEOPLE); assert.strictEqual(G.nwBal(h, "c-bus"), b0); assert.ok(G.nwFamilyTicket(h, "c-bus"), "沒收入：門票家裡付"); check(G, h, "被裁");
});
T("零用是一週在館裡花的上限（很有錢的不設限）；存款不會花到零", G => {
  const h = mk(G), list = all; G.casNpcSpend(h, SEED, "s", list, null);
  for (let i = 1; i < 40; i++) { const d = new Date(Date.parse(SEED + "T00:00:00Z") + i * 86400000).toISOString().slice(0, 10); G.casHouseFix(h, d); G.casNpcSpend(h, d, "s" + i, list, null); assert.strictEqual(sum(G.wuAmounts(h)), h.world, "第 " + i + " 天守恆"); }
  for (const n of PEOPLE.filter(x => x.budget.save > 0)) assert.ok(G.nwBal(h, n.id) > n.budget.save * 0.9 || n.budget.save >= 5e7, n.id + " " + G.nwBal(h, n.id) + " / " + n.budget.save);
  assert.ok(G.nwPocket(h, who("c-first")) === Infinity);
});
T("領得少的門票家裡付：存款不動、記在家計", G => {
  const h = mk(G); G.casNpcSpend(h, SEED, "s", all, null); const kid = who("v-kid"); assert.ok(G.nwFamilyTicket(h, kid.id)); assert.strictEqual(G.nwBal(h, "c-cat"), 0); assert.ok(h.npcs.byUnit["u-household"] > 0);
});
T("買畫：一個月最多從存款拿 artMonthPct%，下個月重算", G => {
  const h = mk(G); G.nwPayday(h, SEED, PEOPLE); const n = who("v-stamp"), lim = Math.floor(n.budget.save * G.NUM.casino.worldDoc.wallet.artMonthPct / 100);
  assert.strictEqual(G.nwArtMoney(h, n, SEED), lim); G.nwArtUsed(h, n.id, SEED, lim - 100); assert.strictEqual(G.nwArtMoney(h, n, WED), 100); G.nwArtUsed(h, n.id, WED, 500); assert.strictEqual(G.nwArtMoney(h, n, WED), 0); assert.strictEqual(G.nwArtMoney(h, n, "2026-12-01"), lim);
});
T("換日：存款跟著已知世界同一個成長率長，不另外生錢；同一天只長一次；吃緊不撥；沒撥的照舊分給集團", G => {
  const h = mk(G); G.nwPayday(h, SEED, PEOPLE); G.casHouseFix(h, SEED);
  const b0 = bal(G, h), w0 = h.world, a0 = G.wuAmounts(h);
  G.casHouseFix(h, "2026-11-12"); const g = h.world - w0; assert.ok(g > 0); check(G, h, "成長後");
  const n = PEOPLE.slice().sort((a, b) => b.budget.save - a.budget.save)[0]; assert.ok(Math.abs(G.nwBal(h, n.id) - b0[n.id] * (1 + g / w0)) < b0[n.id] * 0.00002, "同一個成長率（換日時流水也動了一點）");
  assert.strictEqual(G.nwBal(h, "c-cat"), 0);
  const b1 = bal(G, h); G.casHouseFix(h, "2026-11-12"); assert.deepStrictEqual(bal(G, h), b1, "同一天不再長");
  G.NUM.casino.world.lowPct = 100000; G.casHouseFix(h, "2026-11-13"); assert.deepStrictEqual(bal(G, h), b1, "吃緊不撥");
});
T("公共不夠發整筆：不發、不記，下次再來", G => {
  const h = mk(G), n = who("c-bus"); h.wu.adj["u-household"] = (h.wu.adj["u-household"] || 0) + G.wuAmounts(h).pub - 1000; // 公共只剩 1,000
  G.nwPayday(h, SEED, [n]); assert.ok(!h.npcw.seed[n.id]); assert.strictEqual(G.nwBal(h, n.id), 0); check(G, h, "不夠");
  h.wu.adj["u-household"] -= n.budget.save; G.nwPayday(h, "2026-11-12", [n]); assert.strictEqual(G.nwBal(h, n.id), n.budget.save); check(G, h, "夠了");
});
T("舊資料 npcw.day 是今天、沒有 seed：當天就給存款和零用，不發薪", G => {
  const h = mk(G); G.nwFix(h); h.npcw.day = SEED; G.nwPayday(h, SEED, PEOPLE);
  for (const n of PEOPLE) assert.strictEqual(G.nwBal(h, n.id), n.budget.save, n.id);
  assert.ok(G.nwVisitAmt(h, who("c-bus")) > 0); G.casNpcSpend(h, SEED, "s", all, null); assert.ok(h.npcs.shop > 0, "當天店裡有人花"); assert.strictEqual(h.npcw.payWeek, null); check(G, h, "同一天補");
});
T("從名單拿掉的：存款不再跟著世界長", G => {
  const h = mk(G); G.nwPayday(h, SEED, PEOPLE); const b0 = G.nwBal(h, "c-bus"), c0 = G.nwBal(h, "c-cafe");
  G.nwPayday(h, "2026-11-12", PEOPLE.filter(n => n.id !== "c-bus")); const g = G.casWorldGrow(h, Math.floor(h.world * 0.01)); G.wuGrow(h, g, { savings: true });
  assert.strictEqual(G.nwBal(h, "c-bus"), b0); assert.ok(G.nwBal(h, "c-cafe") > c0); check(G, h, "拿掉");
});
T("名單沒寫 week、save（舊的）：照預設，不壞", G => {
  const h = mk(G), old = [{ id: "x", kind: "visitor", budget: { tier: "modest", perDay: 200000, max: 100000 } }];
  G.nwPayday(h, SEED, old); assert.strictEqual(G.nwBal(h, "x"), G.NUM.casino.worldDoc.wallet.defSave); G.nwPayday(h, MON, old); assert.ok(G.nwVisitSpend(old[0]) > 0); check(G, h, "預設");
});
T("調高存款（budget.topup）：拿過的人從公共補壹次、重跑不重複；公共不夠下次再補；第壹次拿的不重補", G => {
  const low = PEOPLE.map(n => (n.id === "v-wei" ? { ...n, budget: { ...n.budget, save: 58000, topup: undefined } } : n)), h = mk(G);
  G.nwPayday(h, SEED, low); assert.strictEqual(G.nwBal(h, "v-wei"), 58000);
  const add = who("v-wei").budget.topup, w0 = h.world, pub = G.wuAmounts(h).pub;
  assert.strictEqual(who("v-wei").budget.save, 58000 + add, "名單：新的存款 ＝ 舊的 ＋ topup");
  G.nwPayday(h, SEED, PEOPLE); assert.strictEqual(G.nwBal(h, "v-wei"), 58000 + add, "同壹天也補得到"); assert.strictEqual(h.world, w0); assert.ok(Math.abs(pub - G.wuAmounts(h).pub - add) <= 5); check(G, h, "補");
  G.nwPayday(h, SEED, PEOPLE); G.nwSpend(h, "v-wei", 1000); G.nwPayday(h, "2026-11-12", PEOPLE); assert.strictEqual(G.nwBal(h, "v-wei"), 58000 + add - 1000, "不重複補"); check(G, h, "重跑");
  const h2 = mk(G); G.nwPayday(h2, SEED, low); const big = PEOPLE.map(n => (n.id === "v-wei" ? { ...n, budget: { ...n.budget, topup: 1e15 } } : n));
  G.nwPayday(h2, SEED, big); assert.strictEqual(G.nwBal(h2, "v-wei"), 58000, "公共不夠：不補"); G.nwPayday(h2, SEED, PEOPLE); assert.strictEqual(G.nwBal(h2, "v-wei"), 58000 + add, "下次再補"); check(G, h2, "下次");
  const again = PEOPLE.map(n => (n.id === "v-wei" ? { ...n, budget: { ...n.budget, save: n.budget.save + 500, topup: n.budget.topup + 500 } } : n)), b1 = G.nwBal(h, "v-wei"); G.nwPayday(h, "2026-11-12", again); G.nwPayday(h, "2026-11-12", again); assert.strictEqual(G.nwBal(h, "v-wei"), b1 + 500, "第二次再調高：只補多出來的"); check(G, h, "第二次");
  const h3 = mk(G); G.nwPayday(h3, SEED, PEOPLE); G.nwPayday(h3, SEED, PEOPLE); assert.strictEqual(G.nwBal(h3, "v-wei"), who("v-wei").budget.save, "第壹次拿的不重補");
});
T("補發：那一週才拿到第一次存款的人補一次薪水，同一天也補得到；只補一次；總和不變；星期一照常發", G => {
  const C = G.NUM.casino.worldDoc.wallet, FRI = "2026-11-13"; C.backWeek = null;
  const h = mk(G); G.nwPayday(h, FRI, PEOPLE); const b0 = bal(G, h), w0 = h.world, bus = who("c-bus"), rich = who("v-stamp");
  G.nwUsePocket(h, "c-bus", 1e9); assert.strictEqual(G.nwPocket(h, bus), 0);
  C.backWeek = "2026-11-09"; h.npcw.lay["c-cafe"] = { since: FRI }; G.nwPayday(h, FRI, PEOPLE); const b1 = bal(G, h);
  const gain = n => Math.max(Math.floor(n.budget.week * C.pocketPct / 100), G.NUM.casino.npcSpend.ticket * C.pocketTickets) + Math.min(Math.floor(n.budget.week * C.keepMaxPct / 100), Math.floor(n.budget.save * C.keepPct / 100));
  assert.strictEqual(b1["c-bus"] - b0["c-bus"], gain(bus)); assert.ok(b1[rich.id] > b0[rich.id]); assert.ok(G.nwPocket(h, bus) >= 3500, "零用補滿"); assert.strictEqual(b1["c-cafe"], b0["c-cafe"], "被裁的沒有");
  assert.strictEqual(h.world, w0); check(G, h, "補發"); assert.strictEqual(h.npcw.back, "2026-11-09");
  G.nwPayday(h, FRI, PEOPLE); G.nwPayday(h, "2026-11-14", PEOPLE); assert.deepStrictEqual(bal(G, h), b1, "不補第二次");
  G.nwPayday(h, MON, PEOPLE); assert.ok(G.nwBal(h, "c-bus") > b1["c-bus"], "星期一照常發"); check(G, h, "星期一");
  C.backWeek = null; const h2 = mk(G); G.nwPayday(h2, FRI, PEOPLE); const c0 = G.nwBal(h2, "c-bus"); G.nwPayday(h2, "2026-11-14", PEOPLE); C.backWeek = "2026-11-09"; G.nwPayday(h2, MON, PEOPLE);
  assert.strictEqual(G.nwBal(h2, "c-bus") - c0, gain(bus) * 2, "拖到星期一才有人進館：補發加這週的，各一次"); check(G, h2, "拖到星期一");
  const h3 = mk(G); G.nwPayday(h3, "2026-11-04", PEOPLE); const d0 = bal(G, h3); G.nwPayday(h3, "2026-11-04", PEOPLE); assert.deepStrictEqual(bal(G, h3), d0, "別週就有存款的不補");
  const h4 = mk(G); G.nwPayday(h4, FRI, PEOPLE); const e0 = bal(G, h4); G.nwPayday(h4, FRI, PEOPLE); assert.deepStrictEqual(bal(G, h4), e0, "新的莊家：第一次給存款那天不另外補");
});
console.log(`npc_wage.test：${pass} 過，${fail} 沒過`);
process.exit(fail ? 1 : 0);
