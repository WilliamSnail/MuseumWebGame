// 德州賭神版的牌桌道具（shared/casino/holdem_items.js，決定 0272）：node test/casino/holdem_items.test.cjs（npm test 也會跑）
// 開幕送禮、傳統版拒絕、次數和冷卻、重送不多扣、眼鏡和假牌、變牌牌不重複、後悔眼鏡、戒指和旅客、看到的樣子不漏牌。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load({ __realMoney: true }); try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 6).join("\n    ")); } finally { G.setRng(null); } };
const DAY = "2026-12-27", NOW = 1_000_000;
const lcg = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const JS = x => JSON.parse(JSON.stringify(x));
const wallet = (G, chips) => { const w = G.casWalletFix(G.casWalletNew(), DAY); w.chips = chips; return w; };
// n 個館友坐好、發好第一手、叫過 hiStart。回 { t, ctx, a（輪到的人）, others, hand }
function setup(G, { n = 2, ed = "god", seed = 7, gift = true } = {}) {
  const house = G.casHouseFix(G.casHouseNew(), DAY).house, ctx = { wallets: {}, house, day: DAY, hlog: [] }, t = G.casHNew({ pid: "p1", lv: 0, now: NOW });
  if (ed) t.ed = ed;
  G.setRng(lcg(seed));
  ["A", "B", "C"].slice(0, n).forEach(u => { ctx.wallets[u] = wallet(G, 1e7); if (gift) G.hiGift(ctx.wallets[u]); assert.ok(G.casHBuyin(t, u, u, 100000, ctx.wallets[u], ctx).ok); });
  assert.ok(G.casHStart(t, ctx, NOW).ok); G.hiStart(t, ctx);
  return { t, ctx, a: t.toAct, others: t.order.filter(u => u !== t.toAct), hand: t.hand };
}
// 牌堆、手牌、公共牌合起來沒有重複
const noDup = t => { const all = t.deck.concat(t.board, ...t.order.map(u => t.seats[u].hole)); assert.strictEqual(new Set(all).size, all.length, "牌重複了"); };

T("開幕送禮只給一次，每種放得下", G => {
  G.NUM.casino.holdem.items.ink.on = false; // 這項測的是藥水還沒開放
  const w = wallet(G, 0), got = G.hiGift(w), C = G.NUM.casino.holdem.items;
  const { ink, ...first } = C.gift; assert.deepStrictEqual(JS(got), Object.assign(first, { ring: 1 }));
  assert.strictEqual(G.hiGift(w), null); assert.strictEqual(w.hdi.choco, C.gift.choco); assert.ok(w.hdi.ring);
  for (const k of G.HI_KINDS) assert.ok(C.cap[k] >= C.gift[k], k);
});
T("傳統版（和沒寫版本的舊桌）每個動作都拒絕，不扣東西", G => {
  const { t, ctx, a, others, hand } = setup(G, { ed: null }), before = JS(ctx.wallets[a].hdi);
  for (const r of [G.hiChoco(t, a, ctx, hand), G.hiRing(t, a, ctx, hand), G.hiPeek(t, a, "us", others[0], ctx, hand), G.hiPeek(t, a, "west", others[0], ctx, hand), G.hiSwap(t, a, 0, ctx, hand), G.hiRegret(t, a, ctx, hand)]) assert.ok(!r.ok);
  assert.deepStrictEqual(JS(ctx.wallets[a].hdi), before); assert.strictEqual(G.hiView(t, a, ctx), null); assert.strictEqual(G.hiNpcTurn(t, a, ctx), null);
});
T("巧克力：多十五秒、扣一塊、重送不多扣、沒輪到不能吃", G => {
  const { t, ctx, a, others, hand } = setup(G), d = t.deadline;
  assert.ok(!G.hiChoco(t, others[0], ctx, hand).ok);
  assert.ok(G.hiChoco(t, a, ctx, hand).ok); const again = G.hiChoco(t, a, ctx, hand);
  assert.ok(again.ok && again.again); assert.strictEqual(t.deadline, d + 15000); assert.strictEqual(ctx.wallets[a].hdi.choco, G.NUM.casino.holdem.items.gift.choco - 1);
  assert.ok(G.hiChoco(t, a, ctx, hand - 1).stale);
});
T("美國款：看到的是真的那張、全桌知道有人戴、只有被看的人知道哪一張", G => {
  const { t, ctx, a, others, hand } = setup(G, { n: 3 }), [o, p] = others;
  const r = G.hiPeek(t, a, "us", o, ctx, hand, () => 0.9);
  assert.ok(r.ok); assert.strictEqual(r.card, t.seats[o].hole[r.idx]);
  assert.deepStrictEqual(JS(G.hiPeek(t, a, "us", o, ctx, hand).card), r.card); assert.ok(!G.hiPeek(t, a, "us", p, ctx, hand).ok);
  assert.strictEqual(G.hiView(t, o, ctx).pub[0].idx, r.idx); assert.strictEqual(G.hiView(t, p, ctx).pub[0].idx, undefined);
  assert.strictEqual(G.hiView(t, a, ctx).seen.card, r.card); assert.strictEqual(G.hiView(t, o, ctx).seen, undefined);
  // 免費那次用掉，送的沒動
  const gus = G.NUM.casino.holdem.items.gift.us; assert.strictEqual(ctx.wallets[a].hdi.us, gus); assert.strictEqual(G.hiView(t, a, ctx).have.us, gus);
});
T("美國款的免費那次一天一次：開新桌不會再給", G => {
  const x = setup(G, { gift: false }), w = x.ctx.wallets[x.a];
  assert.ok(G.hiPeek(x.t, x.a, "us", x.others[0], x.ctx, x.hand).ok);
  const y = setup(G, { gift: false }); y.ctx.wallets[y.a] = w; w.hdi.n += 10;
  assert.match(G.hiWhy(y.t, y.a, "us", y.ctx), /沒有眼鏡/);
  y.ctx.day = "2026-12-28"; assert.strictEqual(G.hiWhy(y.t, y.a, "us", y.ctx), "");
});
T("一手只能用一樣；每種自己打滿 10 手才能再用，換桌不重置", G => {
  const { t, ctx, a, others, hand } = setup(G);
  assert.ok(G.hiPeek(t, a, "us", others[0], ctx, hand).ok);
  assert.ok(!G.hiSwap(t, a, 0, ctx, hand).ok); assert.ok(!G.hiPeek(t, a, "west", others[0], ctx, hand).ok);
  const fresh = setup(G, { gift: false }), w = ctx.wallets[a]; // 新開一桌，拿同一個錢包
  fresh.ctx.wallets[fresh.a] = w;
  assert.match(G.hiWhy(fresh.t, fresh.a, "us", fresh.ctx), /再打 \d+ 手/);
  w.hdi.n = w.hdi.at.eye + 10;
  assert.strictEqual(G.hiWhy(fresh.t, fresh.a, "us", fresh.ctx), "");
});
T("西德款：別人看不出來；用美國款看他的人看到假的，假牌不跟桌面、自己的牌、他的真牌重複，也不會發出來", G => {
  for (let seed = 1; seed <= 60; seed++) {
    const { t, ctx, a, others, hand } = setup(G, { seed }), o = others[0], acts = t.acts, log = JS(t.log), d = t.deadline;
    assert.ok(G.hiPeek(t, a, "west", o, ctx, hand).ok);
    assert.strictEqual(t.acts, acts); assert.deepStrictEqual(JS(t.log), log); assert.strictEqual(t.deadline, d);
    assert.strictEqual(G.hiView(t, o, ctx).pub.length, 0); assert.strictEqual(ctx.wallets[a].hdi.west, G.NUM.casino.holdem.items.gift.west - 1);
    t.toAct = o;
    const r = G.hiPeek(t, o, "us", a, ctx, hand, lcg(seed * 3));
    assert.ok(r.ok);
    const future = t.deck.slice(t.deck.length - 5);
    assert.ok(!t.seats[a].hole.includes(r.card) && !t.seats[o].hole.includes(r.card) && !future.includes(r.card) && t.deck.includes(r.card), "假牌 " + r.card);
  }
});
T("變牌：換掉的不回牌堆、公共牌順序不變、不重複、重送不換第二次", G => {
  const { t, ctx, a, hand } = setup(G), old = t.seats[a].hole.slice(), top = t.deck.slice(-5), len = t.deck.length;
  const r = G.hiSwap(t, a, 1, ctx, hand);
  assert.ok(r.ok); assert.strictEqual(t.seats[a].hole[1], r.card); assert.strictEqual(t.seats[a].hole[0], old[0]);
  assert.strictEqual(t.deck.length, len - 1); assert.ok(!t.deck.includes(old[1])); assert.deepStrictEqual(JS(t.deck.slice(-5)), JS(top)); noDup(t);
  const again = G.hiSwap(t, a, 1, ctx, hand); assert.ok(again.again && again.card === r.card); assert.strictEqual(t.deck.length, len - 1);
  assert.ok(!G.hiSwap(t, a, 0, ctx, hand).ok);
});
T("全下、蓋牌、公共牌發完以後不能用", G => {
  const { t, ctx, a, others, hand } = setup(G);
  t.seats[a].st = "allin"; assert.ok(!G.hiSwap(t, a, 0, ctx, hand).ok && !G.hiPeek(t, a, "us", others[0], ctx, hand).ok); t.seats[a].st = "in";
  t.seats[others[0]].st = "fold"; assert.ok(!G.hiPeek(t, a, "us", others[0], ctx, hand).ok);
  t.board = [0, 1, 2, 3, 4]; assert.ok(!G.hiSwap(t, a, 0, ctx, hand).ok);
});
T("後悔眼鏡：手打完、自己蓋牌、公共牌沒發完才能用；看到的就是本來會發的；用一次扣一副", G => {
  const { t, ctx, a, others, hand } = setup(G), o = others[0];
  const expect = t.deck.slice(-5).reverse();
  assert.ok(!G.hiRegret(t, a, ctx, hand).ok);
  t.seats[a].st = "fold"; t.phase = "over"; t.res = { how: "fold", winners: [o] }; G.hiSettle(t, ctx);
  assert.ok(!G.hiRegret(t, o, ctx, hand).ok, "沒蓋牌的不能用");
  const r = G.hiRegret(t, a, ctx, hand);
  assert.ok(r.ok); assert.deepStrictEqual(JS(r.cards), JS(expect)); const left = G.NUM.casino.holdem.items.gift.regret - 1; assert.strictEqual(ctx.wallets[a].hdi.regret, left);
  assert.ok(G.hiRegret(t, a, ctx, hand).again); assert.strictEqual(ctx.wallets[a].hdi.regret, left);
  assert.strictEqual(G.hiView(t, o, ctx).rest, undefined);
  t.board = [0, 1, 2, 3, 4]; G.hiSettle(t, ctx); assert.match(G.hiWhy(t, a, "regret", ctx), /發完/);
});
T("西德款用過：手打完才說有人用了，不說是誰、看了誰", G => {
  const { t, ctx, a, others, hand } = setup(G);
  G.hiPeek(t, a, "west", others[0], ctx, hand);
  assert.strictEqual(G.hiView(t, others[0], ctx).west, false);
  t.phase = "over"; t.res = { how: "fold", winners: [a] }; G.hiSettle(t, ctx);
  assert.strictEqual(G.hiView(t, others[0], ctx).west, true);
  assert.ok(!JSON.stringify(G.hiView(t, others[0], ctx)).includes('"to"'));
});
T("隱形眼鏡看兩張：就是對方那兩張；重送回一樣的；只有用的人看得到", G => {
  const { t, ctx, a, others, hand } = setup(G, { n: 3 }), [o, p] = others;
  const r = G.hiPeek(t, a, "west", o, ctx, hand);
  assert.strictEqual(r.idx, 0);
  assert.ok(r.ok); assert.deepStrictEqual(JS(r.cards), JS(t.seats[o].hole)); assert.strictEqual(r.card, r.cards[0]);
  const again = G.hiPeek(t, a, "west", o, ctx, hand); assert.ok(again.again); assert.deepStrictEqual(JS(again.cards), JS(r.cards));
  assert.deepStrictEqual(JS(G.hiView(t, a, ctx).seen), { kind: "west", to: o, cards: JS(r.cards), card: r.cards[0], idx: 0 });
  r.cards[0] = -5; assert.notStrictEqual(t.seats[o].hole[0], -5, "回的是抄本");
  for (const u of [o, p]) assert.ok(!/"cards"|"seen"/.test(JSON.stringify(G.hiView(t, u, ctx))));
});
T("看過的人後來換牌：看的人畫面標舊了，別人沒有", G => {
  const { t, ctx, a, others: [o, p], hand } = setup(G, { n: 3 });
  G.hiPeek(t, a, "west", o, ctx, hand); assert.ok(!G.hiView(t, a, ctx).seen.old);
  t.toAct = o; assert.ok(G.hiSwap(t, o, 0, ctx, hand).ok);
  assert.strictEqual(G.hiView(t, a, ctx).seen.old, true); assert.ok(!/"old"/.test(JSON.stringify(G.hiView(t, p, ctx))));
});
T("隱形眼鏡看幾張照設定", G => {
  G.NUM.casino.holdem.items.westCards = 1;
  const { t, ctx, a, others: [o], hand } = setup(G), r = G.hiPeek(t, a, "west", o, ctx, hand, () => 0.9);
  assert.strictEqual(r.card, t.seats[o].hole[1]); assert.strictEqual(r.idx, 1);
});
T("舊格式的座位資料（隱形只有 card、idx）照樣看得到、不出錯", G => {
  const { t, ctx, a, others: [o], hand } = setup(G);
  t.seats[a].hi = { used: "west", to: o, card: 11, idx: 1 };
  assert.deepStrictEqual(JS(G.hiView(t, a, ctx).seen), { kind: "west", to: o, card: 11, idx: 1 });
  const r = G.hiPeek(t, a, "west", o, ctx, hand); assert.ok(r.again); assert.strictEqual(r.card, 11);
});
T("下一手開始：上一手的東西清掉，手數加一", G => {
  const { t, ctx, a } = setup(G);
  G.hiChoco(t, a, ctx, t.hand); const n = ctx.wallets[a].hdi.n;
  G.hiStart(t, ctx);
  assert.strictEqual(t.seats[a].hi, undefined); assert.strictEqual(t.hiPub.length, 0); assert.strictEqual(ctx.wallets[a].hdi.n, n + 1);
});
// 一位旅客坐 N 號位，A 轉戒指下注
function ringTable(G) {
  const x = setup(G), { t, ctx } = x, npc = x.others[0];
  t.seats[npc].npc = { id: "jie", style: "careful" };
  return Object.assign(x, { npc });
}
// A 在這條街下了注
const bet = (t, a, npc) => { t.curBet = t.seats[npc].bet + 1000; t.seats[a].bet = t.curBet; t.log = [{ uid: a, a: "raise", amt: t.curBet, street: t.street }]; };
T("戒指：旅客有的信有的不信；大牌不蓋；一次轉只想一次", G => {
  const { t, ctx, a, npc, hand } = ringTable(G), plan = { a: "call", to: 0 };
  assert.ok(G.hiRing(t, a, ctx, hand).ok); t.curBet = t.seats[npc].bet + 1000;
  assert.strictEqual(G.hiNpcPlan(t, npc, plan, 1, ctx, () => 0).a, "call", "不是他下的注，戒指沒用"); bet(t, a, npc);
  assert.strictEqual(G.hiNpcPlan(t, npc, plan, 4, ctx, () => 0).a, "call", "大牌不蓋");
  assert.strictEqual(G.hiNpcPlan(t, npc, plan, 1, ctx, () => 0).a, "fold");
  assert.strictEqual(G.hiNpcPlan(t, npc, plan, 1, ctx, () => 0).a, "call", "同一次不再想");
  assert.strictEqual(G.hiNpcPlan(t, npc, { a: "check", to: 0 }, 0, ctx, () => 0).a, "check");
});
T("戒指：騙人被攤牌抓到，旅客今天比較不信；轉太多次就沒人理", G => {
  const { t, ctx, a, npc, hand } = ringTable(G), C = G.NUM.casino.holdem.items, plan = { a: "call", to: 0 };
  G.hiRing(t, a, ctx, hand);
  t.res = { how: "showdown", winners: [npc] }; t.phase = "over"; G.hiSettle(t, ctx);
  assert.strictEqual(ctx.wallets[a].hdi.read.fake, 1);
  t.phase = "play"; bet(t, a, npc);
  const believe = C.ringBelieve.careful * (1 - C.ringDoubt);
  assert.strictEqual(G.hiNpcPlan(t, npc, plan, 1, ctx, () => believe + 0.01).a, "call");
  ctx.wallets[a].hdi.read = { day: DAY, n: C.ringPerDay + 1, fake: 0 }; t.hand++;
  assert.strictEqual(G.hiNpcPlan(t, npc, plan, 1, ctx, () => 0).a, "call");
});
T("旅客用眼鏡和變牌：只記在桌上，牌不重複，冷卻一樣", G => {
  let used = { us: 0, swap: 0 };
  for (let seed = 1; seed <= 200; seed++) {
    const { t, ctx, a } = setup(G, { seed });
    t.seats[a].npc = { id: "jie", style: "bold" }; const w = JS(ctx.wallets[a]);
    if (seed % 2) { t.hiBy = { [a]: { us: true } }; t.board = [t.deck.pop(), t.deck.pop(), t.deck.pop()]; } // 一半：眼鏡用掉了、翻牌了，只剩變牌
    const r = G.hiNpcTurn(t, a, ctx, lcg(seed));
    if (r) { used[r.k]++; assert.ok(!G.hiNpcTurn(t, a, ctx, () => 0), "一手只能一樣"); }
    noDup(t); assert.deepStrictEqual(JS(ctx.wallets[a]), w);
  }
  assert.ok(used.us > 0 && used.swap > 0, JSON.stringify(used));
});
T("看到的樣子：別人的底牌、牌堆、假牌都不在裡面", G => {
  const { t, ctx, a, others, hand } = setup(G, { n: 3 });
  G.hiPeek(t, a, "west", others[0], ctx, hand);
  for (const u of t.order) {
    const v = JSON.stringify(G.hiView(t, u, ctx));
    assert.ok(!/"deck"|"fake"|"hole"/.test(v), v);
    if (u !== a) assert.ok(!/"cards?"|"seen"/.test(v), v);
  }
});
T("假牌不會被變牌拿走、兩張假牌也不一樣", G => {
  for (let seed = 1; seed <= 20; seed++) {
    const { t, ctx, a, others, hand } = setup(G, { n: 3, seed }), [o, p] = others;
    assert.ok(G.hiPeek(t, a, "west", o, ctx, hand).ok);
    t.toAct = o;
    const at = t.deck.slice(0, t.deck.length - 5).indexOf(t.deck[0]); // 讓假牌剛好抽到牌堆底那張
    const fake = G.hiPeek(t, o, "us", a, ctx, hand, () => at / (t.deck.length - 5)).card;
    assert.strictEqual(fake, t.deck[0]);
    t.toAct = p;
    const got = G.hiSwap(t, p, 0, ctx, hand);
    assert.ok(got.ok && got.card !== fake && t.deck.includes(fake)); noDup(t);
  }
});
T("兩種眼鏡合起來每 10 手一次，變牌自己算", G => {
  const { t, ctx, a, others, hand } = setup(G);
  assert.ok(G.hiPeek(t, a, "west", others[0], ctx, hand).ok);
  G.hiStart(t, ctx); t.toAct = a;
  assert.match(G.hiWhy(t, a, "us", ctx), /再打 \d+ 手/); assert.match(G.hiWhy(t, a, "west", ctx), /再打 \d+ 手/);
  assert.strictEqual(G.hiWhy(t, a, "swap", ctx), "");
});
T("有人全下以後，眼鏡和變牌都不能用", G => {
  const { t, ctx, a, others, hand } = setup(G, { n: 3 });
  t.seats[others[1]].st = "allin";
  for (const r of [G.hiPeek(t, a, "us", others[0], ctx, hand), G.hiPeek(t, a, "west", others[0], ctx, hand), G.hiSwap(t, a, 0, ctx, hand)]) assert.ok(!r.ok);
});
T("戒指：跟注型的全下不算他自己下的注", G => {
  const { t, ctx, a, npc, hand } = ringTable(G), plan = { a: "call", to: 0 };
  assert.ok(G.hiRing(t, a, ctx, hand).ok);
  bet(t, a, npc); t.log = [{ uid: "B", a: "raise", amt: t.curBet, street: t.street }, { uid: a, a: "allin", amt: t.curBet, street: t.street }];
  assert.strictEqual(G.hiNpcPlan(t, npc, plan, 1, ctx, () => 0).a, "call");
});
T("旅客座位問巧克力、戒指、後悔眼鏡：回原因，不丟錯", G => {
  const { t, ctx, npc } = ringTable(G);
  for (const k of ["choco", "ring", "regret"]) assert.ok(G.hiWhy(t, npc, k, ctx));
});
// ---------- 隱形藥水（做記號） ----------
function inkTable(G, seed = 7) { G.NUM.casino.holdem.items.ink.on = true; return setup(G, { n: 3, seed }); }
// 換一手：同一批人，照指定的手牌發
function deal(G, x, holes) {
  const { t, ctx } = x; t.hand++; G.hiStart(t, ctx);
  t.order.forEach(u => { if (holes[u]) t.seats[u].hole = holes[u].slice(); t.seats[u].st = "in"; });
  const out = Object.values(holes).flat(); t.deck = t.deck.concat(t.board).filter(c => !out.includes(c)); t.board = []; t.phase = "play"; t.log = [];
}
T("藥水：沒開放不能用、也不送；開放以後領過開幕禮的補送一次", G => {
  G.NUM.casino.holdem.items.ink.on = false; // 這項測的是藥水還沒開放
  const w = wallet(G, 0); assert.strictEqual(G.hiGift(w).ink, undefined); assert.strictEqual(w.hdi.ink, 0);
  const x = setup(G); assert.match(G.hiWhy(x.t, x.a, "ink", x.ctx), /還沒開放/);
  G.NUM.casino.holdem.items.ink.on = true;
  assert.deepStrictEqual(JS(G.hiGift(w)), { ink: G.NUM.casino.holdem.items.gift.ink }); assert.strictEqual(G.hiGift(w), null);
});
T("藥水：做了記號別人的畫面和桌上紀錄一個字都沒變；重送不多扣", G => {
  const x = inkTable(G), { t, ctx, a, others, hand } = x, see = () => others.map(u => JSON.stringify(G.hiView(t, u, ctx))), before = see(), keep = JSON.stringify([t.acts, t.log, t.deadline, t.hiPub]);
  const n = ctx.wallets[a].hdi.ink;
  assert.ok(G.hiInk(t, a, 0, ctx, hand).ok); assert.ok(G.hiInk(t, a, 0, ctx, hand).again); assert.ok(!G.hiInk(t, a, 1, ctx, hand).ok);
  assert.strictEqual(ctx.wallets[a].hdi.ink, n - 1);
  assert.deepStrictEqual(see(), before); assert.strictEqual(JSON.stringify([t.acts, t.log, t.deadline, t.hiPub]), keep);
});
T("藥水：那張牌到別人手上只有做記號的人看得到；蓋掉、過了 10 手、離桌就沒了", G => {
  const x = inkTable(G), { t, ctx, a, others: [o, p], hand } = x, card = t.seats[a].hole[0];
  G.hiInk(t, a, 0, ctx, hand);
  const rest = [0, 1, 2, 3, 4, 5].filter(c => c !== card);
  deal(G, x, { [a]: [rest[0], rest[1]], [o]: [rest[2], card], [p]: [rest[3], rest[4]] });
  assert.deepStrictEqual(JS(G.hiView(t, a, ctx).glow), [{ uid: o, idx: 1, card }]);
  assert.deepStrictEqual(JS(G.hiView(t, o, ctx).glow), []); assert.deepStrictEqual(JS(G.hiView(t, p, ctx).glow), []);
  assert.ok(!JSON.stringify(G.hiView(t, o, ctx)).includes('"ink":[{'));
  t.seats[o].st = "fold"; assert.deepStrictEqual(JS(G.hiView(t, a, ctx).glow), []); t.seats[o].st = "in";
  t.hand = hand + 10; assert.strictEqual(G.hiView(t, a, ctx).glow.length, 1); assert.strictEqual(G.hiView(t, a, ctx).marks[0].left, 0);
  t.hand++; assert.strictEqual(G.hiView(t, a, ctx).glow.length, 0); G.hiStart(t, ctx); assert.strictEqual(t.seats[a].ink.length, 0);
  t.hand = hand; t.seats[a].ink = [{ card, hand, n: 1 }]; t.seats[a].leaving = true; assert.strictEqual(G.hiView(t, a, ctx).marks.length, 0);
});
T("藥水：上限每人自己算；別人做幾個，我的記號、清單、亮法都不變", G => {
  const x = inkTable(G), { t, ctx, a, others: [o, p], hand } = x, card = t.seats[a].hole[0];
  t.toAct = a; assert.ok(G.hiInk(t, a, 0, ctx, hand).ok);
  const rest = [0, 1, 2, 3, 4, 5].filter(c => c !== card);
  t.seats[o].hole = [card, t.seats[o].hole[1]]; // 甲做過記號的那張現在在別人手上
  const mine = () => { const v = G.hiView(t, a, ctx); return JSON.stringify([v.marks, v.glow]); }, before = mine();
  for (const u of [o, p]) { t.toAct = u; assert.ok(G.hiInk(t, u, 1, ctx, hand).ok, u); }
  assert.strictEqual(mine(), before, "同一手裡別人做記號，原主的畫面不變");
  for (const u of [o, p]) t.seats[u].ink.push({ card: rest[5], hand, n: 90 }, { card: rest[4], hand, n: 91 });
  deal(G, x, { [a]: [rest[0], rest[1]], [o]: [card, rest[2]], [p]: [rest[3], rest[4]] });
  const v = G.hiView(t, a, ctx); assert.deepStrictEqual(JS(v.marks.map(m => !!m.over)), [false]); assert.deepStrictEqual(JS(v.glow), [{ uid: o, idx: 0, card }], "別人做再多，我的照亮");
});
T("藥水：自己超過上限，從下一手起換掉自己最舊的", G => {
  const x = inkTable(G), { t, ctx, a, others: [o], hand } = x, over = u => G.hiView(t, u, ctx).marks.map(m => !!m.over);
  t.seats[a].ink = [{ card: 1, hand, n: 1 }, { card: 4, hand, n: 4 }, { card: 5, hand, n: 5 }]; t.seats[o].ink = [{ card: 2, hand, n: 2 }, { card: 3, hand, n: 3 }];
  assert.deepStrictEqual(JS(over(a)), [false, false, false], "手打到一半不動");
  t.hand++; G.hiStart(t, ctx);
  assert.deepStrictEqual(JS(over(a)), [true, false, false]); assert.deepStrictEqual(JS(over(o)), [false, false]);
});
T("藥水：到期給本人一行，只算真的亮給他看過的手數", G => {
  const x = inkTable(G), { t, ctx, a, others: [o, p], hand } = x, card = t.seats[a].hole[0];
  G.hiInk(t, a, 0, ctx, hand);
  const free = [0, 1, 2, 3, 4, 5].filter(c => c !== card);
  const hands = (n, st) => { for (let i = 0; i < n; i++) { deal(G, x, { [a]: [free[0], free[1]], [o]: [free[2], card], [p]: [free[3], free[4]] }); t.seats[o].st = st; G.hiSeeGlow(t); G.hiSeeGlow(t); } };
  hands(3, "in"); hands(2, "fold"); hands(5, "in"); assert.ok(!G.hiView(t, a, ctx).inkDone);
  const next = () => deal(G, x, {});
  next(); assert.deepStrictEqual(JS(G.hiView(t, a, ctx).inkDone), [{ card, seen: 8 }]);
  assert.ok(!("inkDone" in G.hiView(t, o, ctx))); assert.ok(!JSON.stringify(G.casHView(t, o, NOW, ctx)).includes("inkDone"));
  next(); assert.ok(!G.hiView(t, a, ctx).inkDone);
});
T("藥水：沒帶在哪一張不算重送", G => {
  const x = inkTable(G), { t, ctx, a, hand } = x;
  const r = G.hiInk(t, a, undefined, ctx, hand); assert.ok(!r.ok && !r.again);
});
T("藥水關著：畫面沒有藥水的任何欄位", G => {
  G.NUM.casino.holdem.items.ink.on = false; // 這項測的是藥水還沒開放
  const x = setup(G), v = G.hiView(x.t, x.a, x.ctx);
  assert.ok(!("marks" in v) && !("glow" in v) && !("ink" in v.have) && !("ink" in v.why));
});
T("藥水跟隱形眼鏡的假牌：記號優先；假牌不挑做過記號的牌", G => {
  for (let seed = 1; seed <= 40; seed++) {
    const x = inkTable(G, seed), { t, ctx, a, others: [o, p], hand } = x, card = t.seats[a].hole[0];
    G.hiInk(t, a, 0, ctx, hand);
    const rest = [0, 1, 2, 3, 4, 5].filter(c => c !== card);
    deal(G, x, { [a]: [rest[0], rest[1]], [o]: [card, card === rest[2] ? rest[5] : rest[2]], [p]: [rest[3], rest[4]] });
    ctx.wallets[o].hdi.at = {}; ctx.wallets[a].hdi.at = {};
    t.toAct = o; assert.ok(G.hiPeek(t, o, "west", a, ctx, t.hand).ok);
    t.toAct = a; assert.strictEqual(G.hiPeek(t, a, "us", o, ctx, t.hand, () => 0).card, card, "做過記號的那張看到真的");
    // 別人看 o 拿到的假牌，不能是做過記號的那張
    t.toAct = p; const at = t.deck.indexOf(card);
    assert.strictEqual(at, -1); const r = G.hiPeek(t, p, "us", o, ctx, t.hand, lcg(seed)); assert.ok(r.ok && !t.seats[a].ink.some(m => m.card === r.card));
  }
});
T("地下寶箱：4 成有東西、同一個箱子一天一次、滿了換下一樣", G => {
  G.NUM.casino.holdem.items.ink.on = false; // 這項測的是藥水還沒開放
  const C = G.NUM.casino.holdem.items, w = wallet(G, 0); G.hiFix(w).gift = 1;
  assert.strictEqual(G.hiChest(w, "d1", 0.4, "a").got, null); assert.ok(G.hiChest(w, "d1", 0, "a").again); assert.strictEqual(w.hdi.choco, 0);
  assert.strictEqual(G.hiChest(w, "d2", 0, "a").got, "choco"); assert.strictEqual(G.hiChest(w, "d3", 0.39, "a").got, "west");
  assert.strictEqual(G.hiChest(w, "d4", 0.21, "a").got, "regret"); assert.strictEqual(G.hiChest(w, "d5", 0.33, "a").got, "regret");
  w.hdi.west = C.cap.west; assert.strictEqual(G.hiChest(w, "d6", 0.39, "a").got, "choco");
  w.hdi.choco = C.cap.choco; w.hdi.regret = C.cap.regret; const f = G.hiChest(w, "d7", 0, "a"); assert.strictEqual(f.got, null); assert.ok(f.full); assert.ok(!G.hiChest(w, "d8", 0.5, "a").full);
  C.on = false; const n = wallet(G, 0); assert.strictEqual(G.hiChest(n, "d1", 0).write, false); assert.ok(!(n.hdi && n.hdi.chest));
});
T("地下寶箱：一天最多六次；第二次以後只有巧克力、後悔眼鏡，滿了也不會換成別的", G => {
  const C = G.NUM.casino.holdem.items, w = wallet(G, 0); G.hiFix(w).gift = 1;
  assert.strictEqual(G.hiChest(w, "d1", 0.5, "a").got, null);
  for (const box of ["b", "c", "d", "e", "f"]) { const x = G.hiChest(w, "d1", 0.399, box); assert.strictEqual(x.got, "regret", box); }
  const x = G.hiChest(w, "d1", 0, "g"); assert.ok(x.done && !x.write && !x.got); assert.ok(G.hiChest(w, "d1", 0, "b").again);
  w.hdi.choco = C.cap.choco; w.hdi.regret = C.cap.regret; G.hiChest(w, "d2", 0.5, "a");
  const full = G.hiChest(w, "d2", 0.1, "b"); assert.ok(full.full && !full.got); assert.strictEqual(w.hdi.west, 0);
  C.ink.on = true; const v = wallet(G, 0); G.hiFix(v).gift = 1; v.hdi.inkGift = 1;
  G.hiChest(v, "d1", 0.5, "a"); for (const box of ["b", "c", "d"]) assert.notStrictEqual(G.hiChest(v, "d1", 0.399, box).got, "ink"); assert.strictEqual(v.hdi.ink, 0); assert.strictEqual(v.hdi.west, 0);
  assert.strictEqual(G.hiChest(v, "d2", 0.459, "a").got, "ink"); C.ink.on = false;
});
T("地下寶箱：舊存檔今天骰過的算一次", G => {
  const w = wallet(G, 0); G.hiFix(w).gift = 1; w.hdi.chest = { day: "d1", got: "choco" };
  for (const box of ["a", "b", "c", "d", "e"]) assert.ok(G.hiChest(w, "d1", 0.5, box).write, box);
  assert.ok(G.hiChest(w, "d1", 0, "f").done);
});
T("打牌拿：今天 5 手巧克力、10 手後悔眼鏡、累計 40 手隱形眼鏡；翻牌前蓋的不算", G => {
  const { t, ctx, a, others: [o] } = setup(G), h = G.hiFix(ctx.wallets[a]);
  Object.assign(h, { choco: 0, regret: 0, west: 0 });
  const hand = (day, st, foldAt) => { ctx.day = day; Object.assign(t.seats[a], { st, foldAt }); G.hiPlayed(t, ctx); };
  hand("d1", "fold", 0); hand("d1", "fold", undefined); assert.ok(!h.play);
  for (let i = 0; i < 4; i++) hand("d1", "in"); assert.strictEqual(h.choco, 0);
  hand("d1", "fold", 3); assert.strictEqual(h.choco, 1);
  for (let i = 0; i < 5; i++) hand("d1", "allin"); assert.strictEqual(h.regret, 1); assert.strictEqual(h.west, 0);
  for (let i = 0; i < 30; i++) hand("d2", "in"); assert.strictEqual(h.west, 1); assert.strictEqual(h.choco, 2);
  for (let i = 0; i < 80; i++) hand("d2", "in"); assert.strictEqual(h.west, 1, "一天一個"); assert.strictEqual(h.play.roll, 40);
  hand("d3", "in"); assert.strictEqual(h.west, 2); assert.strictEqual(h.play.roll, 0);
  h.west = G.NUM.casino.holdem.items.cap.west; h.play.roll = 39; hand("d4", "in"); assert.strictEqual(h.play.roll, 40); assert.strictEqual(h.west, G.NUM.casino.holdem.items.cap.west);
});
T("打牌拿：傳統桌打完一手也算（接在結算上）", G => {
  const { t, ctx, a } = setup(G); delete t.ed;
  let n = 0; while (t.phase === "play" && n++ < 20) { const u = t.toAct; G.casHAct(t, u, "call", 0, ctx, 0); if (t.phase === "play" && t.toAct === u) G.casHAct(t, u, "check", 0, ctx, 0); }
  assert.notStrictEqual(t.phase, "play"); assert.strictEqual(ctx.wallets[a].hdi.play.n, 1);
});
T("地下寶箱：存檔讀回來還記得今天骰過哪些；換天才再骰", G => {
  let w = wallet(G, 0); G.hiFix(w).gift = 1; G.hiChest(w, "2026-12-27", 0, "a");
  w = G.casWalletFix(JSON.parse(JSON.stringify(w)), "2026-12-27"); G.hiFix(w);
  assert.ok(G.hiChest(w, "2026-12-27", 0, "a").again); assert.strictEqual(w.hdi.choco, 1);
  assert.ok(G.hiChest(w, "2026-12-28", 0, "a").write); assert.strictEqual(w.hdi.choco, 2);
});
T("地下寶箱：開幕禮還沒領就先拿到的，之後開幕禮照樣領得齊", G => {
  const C = G.NUM.casino.holdem.items, w = wallet(G, 0);
  let got = 0; for (let d = 0; d < 20; d++) if (G.hiChest(w, "d" + d, d % 2 ? 0.39 : 0, "a").got) got++;
  const room = ["choco", "regret", "west"].reduce((n, k) => n + C.cap[k] - C.gift[k], 0);
  assert.strictEqual(got, room); assert.strictEqual(w.hdi.west, 0);
  G.hiGift(w); for (const k of ["choco", "regret", "west"]) assert.strictEqual(w.hdi[k], C.cap[k], k);
});
T("打牌拿：還差幾手只給本人，拿過的、滿的不算", G => {
  G.NUM.casino.holdem.items.ink.on = false; // 這項測的是藥水還沒開放
  const { t, ctx, a } = setup(G), h = G.hiFix(ctx.wallets[a]);
  Object.assign(h, { choco: 0, regret: 0, west: 0, play: { day: ctx.day, n: 5, roll: 12 } });
  assert.deepStrictEqual(JS(G.casHView(t, a, 0, ctx).play), { choco: null, regret: 5, west: 28 });
  h.regret = G.NUM.casino.holdem.items.cap.regret; h.play.west = ctx.day;
  assert.deepStrictEqual(JS(G.casHView(t, a, 0, ctx).play), { choco: null, regret: null, west: null });
  assert.strictEqual(G.casHView(t, "nobody", 0, ctx).play, undefined);
});
// 打牌拿的邊角：超時、離桌、沒領開幕禮、跨日
function playOut(G, x) { const { t, ctx } = x; let n = 0; while (t.phase === "play" && n++ < 40) { const u = t.toAct; G.casHAct(t, u, "call", 0, ctx, 0); if (t.phase === "play" && t.toAct === u) G.casHAct(t, u, "check", 0, ctx, 0); } }
const nPlay = (x, u) => ((x.ctx.wallets[u].hdi.play || {}).n || 0);
T("打牌拿：翻牌前超時自動蓋的不算", G => {
  const x = setup(G), { t, ctx, a, others: [o] } = x;
  G.casHAdvance(t, ctx, t.deadline);
  assert.notStrictEqual(t.phase, "play"); assert.strictEqual(nPlay(x, a), 0); assert.strictEqual(nPlay(x, o), 1);
});
T("打牌拿：翻牌前中途離桌的不算，留下的算一次，不丟錯", G => {
  for (const who of [0, 1]) {
    const x = setup(G, { n: 3 }), { t, ctx, a, others } = x, u = who ? others[0] : a;
    assert.ok(G.casHLeave(t, u, ctx, 0).ok); assert.strictEqual(nPlay(x, u), 0);
    playOut(G, x);
    assert.strictEqual(nPlay(x, u), 0); for (const id of others.concat(a).filter(i => i !== u)) assert.strictEqual(nPlay(x, id), 1, id);
  }
});
T("打牌拿：沒領開幕禮就打滿 5 手，之後開幕禮照樣領得齊", G => {
  const x = setup(G, { ed: null, gift: false }), { t, ctx, a } = x, C = G.NUM.casino.holdem.items;
  for (let i = 0; i < 60; i++) G.hiPlayed(t, ctx);
  const h = ctx.wallets[a].hdi;
  assert.strictEqual(h.west, 0); assert.strictEqual(h.choco, 1);
  G.hiGift(ctx.wallets[a]);
  assert.strictEqual(h.choco, C.gift.choco + 1); assert.strictEqual(h.regret, C.gift.regret + 1); assert.strictEqual(h.west, C.gift.west);
});
T("打牌拿：跨日打到一半的那手，只算在打完那天、只算一次；拿到的只有本人看得到", G => {
  const x = setup(G), { t, ctx, a, others: [o] } = x, h = G.hiFix(ctx.wallets[a]);
  Object.assign(h, { choco: 0, play: { day: "2026-12-27", n: 4, roll: 4 } });
  ctx.day = "2026-12-28"; playOut(G, x);
  assert.strictEqual(h.play.day, "2026-12-28"); assert.strictEqual(h.play.n, 1); assert.strictEqual(h.choco, 0);
  h.play.n = 4; Object.assign(t.seats[a], { hole: [1, 2], st: "in" }); G.hiPlayed(t, ctx); assert.strictEqual(h.choco, 1);
  assert.deepStrictEqual(JS(G.casHView(t, a, 0, ctx).playGot), ["choco"]); assert.strictEqual(G.casHView(t, o, 0, ctx).playGot, undefined);
  G.hiStart(t, ctx); assert.strictEqual(G.casHView(t, a, 0, ctx).playGot, undefined);
});
T("寶箱那一行：同一場只問一次，後面的結算不會問到第二次", G => {
  let n = 0; const ask = G.crateOnce(r => (r.chest ? "問" + ++n : null));
  assert.strictEqual(ask({}), null); assert.strictEqual(ask({ chest: "good" }), "問1"); assert.strictEqual(ask({ chest: "good" }), null); assert.strictEqual(n, 1);
});
T("地下寶箱伺服器那一下：沒有錢包不建；同一人同一天固定；重送不多給", G => {
  const src = require("fs").readFileSync(require("path").join(__dirname, "../../functions/casino/holdem.js"), "utf8");
  assert.ok(/act === "chest"\) return chestItem\(me\.uid, d\.box\)/.test(src)); assert.ok(/s\.exists \? casWalletFix/.test(src)); assert.ok(/if \(x\.write\) put\(tx, walletRef\(uid\), w\)/.test(src));
  assert.strictEqual(G.hiChestFor(null, "u", "2026-12-27", "s").write, false);
  let hit = 0;
  for (let i = 0; i < 400; i++) {
    const w = wallet(G, 0), v = wallet(G, 0); G.hiFix(w).gift = 1; G.hiFix(v).gift = 1;
    const a = G.hiChestFor(w, "u" + i, "2026-12-27", "s", "x"), b = G.hiChestFor(v, "u" + i, "2026-12-27", "s", "y");
    assert.strictEqual(a.got, b.got, "換箱子名字骰不出別的"); assert.ok(G.hiChestFor(w, "u" + i, "2026-12-27", "s", "x").again); if (a.got) hit++;
  }
  assert.ok(hit > 110 && hit < 210, String(hit));
});
T("打牌拿：翻牌前自己蓋的不算，翻牌後才蓋、才離桌的算", G => {
  let x = setup(G, { n: 3 }); const first = x.a;
  G.casHAct(x.t, first, "fold", 0, x.ctx, 0); playOut(G, x); assert.strictEqual(nPlay(x, first), 0);
  x = setup(G, { n: 3 }); const { t, ctx, others: [o] } = x;
  let n = 0; while (!t.board.length && n++ < 9) { const u = t.toAct; G.casHAct(t, u, "call", 0, ctx, 0); if (t.toAct === u) G.casHAct(t, u, "check", 0, ctx, 0); }
  assert.ok(t.board.length >= 3 && t.phase === "play"); assert.ok(G.casHLeave(t, o, ctx, 0).ok);
  playOut(G, x); assert.strictEqual(nPlay(x, o), 1);
});
T("打牌拿：拿不到的那樣桌上不寫（沒領開幕禮的隱形眼鏡、存滿的）", G => {
  const w = wallet(G, 0), C = G.NUM.casino.holdem.items;
  assert.strictEqual(G.hiPlayLeft(w, "d").west, null); assert.strictEqual(G.hiPlayLeft(w, "d").choco, C.play.choco);
  w.hdi.choco = C.cap.choco - C.gift.choco; assert.strictEqual(G.hiPlayLeft(w, "d").choco, null);
});
T("戒指款式：在意的旅客比較信；黑石戒被抓忘得快；佩佩戒多壹次；關著就跟玉尾戒壹樣", G => {
  const plan = { a: "call", to: 0 }, run = (style, { id = "v-bin", r = 0.2, fake = 0, n = 1, on = true } = {}) => {
    const x = ringTable(G), { t, ctx, a, npc, hand } = x; G.NUM.casino.rings.on = on; t.seats[npc].npc = { id, style: "wild" };
    ctx.wallets[a].hdi.wear = style; t.seats[a].worn = style; assert.ok(G.hiRing(t, a, ctx, hand).ok); Object.assign(ctx.wallets[a].hdi.read, { n, fake }); bet(t, a, npc);
    return G.hiNpcPlan(t, npc, plan, 1, ctx, () => r).a;
  };
  assert.strictEqual(run("silver"), "fold"); assert.strictEqual(run("silver", { id: "v-jie" }), "call"); assert.strictEqual(run("silver", { on: false }), "call");
  assert.strictEqual(run("ruby", { fake: 1 }), "call"); assert.strictEqual(run("black", { fake: 1, r: 0.17 }), "fold"); assert.strictEqual(run("ruby", { fake: 1, r: 0.17 }), "call");
  const per = G.NUM.casino.holdem.items.ringPerDay;
  assert.strictEqual(run("pepe", { n: per + 1 }), "fold"); assert.strictEqual(run("pepe", { n: per + 2 }), "call"); assert.strictEqual(run("silver", { n: per + 1 }), "call");
  // 先戴佩佩戒轉過、再換別只：多的那次只算佩佩戒的
  const x = ringTable(G), { t, ctx, a, npc, hand } = x, h = ctx.wallets[a].hdi; G.NUM.casino.rings.on = true; t.seats[npc].npc = { id: "v-bin", style: "wild" };
  h.wear = "pepe"; t.seats[a].worn = "pepe"; assert.ok(G.hiRing(t, a, ctx, hand).ok); t.seats[a].hi = {}; h.wear = "black"; t.seats[a].worn = "black"; h.read.n = per; assert.ok(G.hiRing(t, a, ctx, hand).ok); bet(t, a, npc);
  assert.strictEqual(h.read.n, per + 1); assert.strictEqual(G.hiNpcPlan(t, npc, plan, 1, ctx, () => 0).a, "call");
});
T("戒指款式：壹手只算壹款（開牌時記下），打到壹半換下壹手才算", G => {
  G.NUM.casino.rings.on = true;
  for (const [first, then] of [["silver", "pepe"], ["pepe", "silver"]]) {
    const { t, ctx, a, hand } = ringTable(G), h = ctx.wallets[a].hdi;
    h.wear = first; h.watch = "gold"; G.hiStart(t, ctx); h.wear = then; h.watch = "gear";
    assert.strictEqual(G.hiExtraMs(t, a, ctx), 5000);
    assert.ok(G.hiRing(t, a, ctx, hand).ok); assert.strictEqual(t.seats[a].hi.style, first);
    const v = G.hiView(t, a, ctx); assert.deepStrictEqual([v.wear, v.wearNext, v.watch, v.watchNext], [first, then, "gold", "gear"]);
  }
});
T("看手錶：不算轉戒指騙人，旅客不會照它蓋牌，攤牌輸了也不記；戒指另外照轉", G => {
  G.NUM.casino.rings.on = true;
  const x = ringTable(G), { t, ctx, a, npc, hand } = x; t.seats[npc].npc = { id: "v-bin", style: "wild" }; t.seats[a].watch = "gold"; ctx.wallets[a].hdi.watch = "gold";
  assert.ok(G.hiWatch(t, a, ctx, hand).ok); assert.ok(G.hiWatch(t, a, ctx, hand).again); assert.strictEqual((ctx.wallets[a].hdi.read || {}).n || 0, 0); bet(t, a, npc);
  assert.strictEqual(G.hiNpcPlan(t, npc, { a: "call", to: 0 }, 1, ctx, () => 0).a, "call");
  t.res = { how: "showdown", winners: [npc] }; G.hiSettle(t, ctx); assert.strictEqual((ctx.wallets[a].hdi.read || {}).fake || 0, 0);
});
T("換了戒指：上壹手戴的跟這手不壹樣才算；第壹手、換成手錶、開關關著都不算", G => {
  G.NUM.casino.rings.on = true;
  const { t, ctx, a } = ringTable(G), h = ctx.wallets[a].hdi, deal = k => { h.wear = k; return G.hiStart(t, ctx); };
  delete t.seats[a].lastWorn;
  assert.strictEqual(deal("silver"), null, "第壹手"); assert.strictEqual(deal("silver"), null); assert.strictEqual(deal("ruby"), a); h.watch = "gold"; assert.strictEqual(deal("ruby"), null, "只換手錶");
  assert.strictEqual(deal("jade"), a); G.NUM.casino.rings.on = false; assert.strictEqual(deal("ruby"), null); assert.strictEqual(deal("silver"), null);
});
T("座位看得到戴的款式：關著、玉尾戒、旅客不送；打到一半換款還是舊的", G => {
  const { t, ctx, a, others } = setup(G), b = others[0], R = G.NUM.casino.rings, h = ctx.wallets[a].hdi, seat = u => G.casHView(t, b, NOW, ctx).seats.find(s => s.uid === u);
  h.wear = "ruby"; h.watch = "gold"; t.seats[a].worn = "ruby"; t.seats[a].watch = "gold"; R.on = false;
  assert.ok(!("worn" in seat(a)) && !("watch" in seat(a)));
  R.on = true;
  assert.deepStrictEqual(JSON.stringify([seat(a).worn, seat(a).watch]), JSON.stringify(["ruby", "gold"])); assert.ok(!("worn" in seat(b)) && !("watch" in seat(b)), "玉尾戒、沒戴手錶不送");
  h.wear = "silver"; delete h.watch; assert.strictEqual(seat(a).worn, "ruby", "這手算舊的那款"); assert.strictEqual(seat(a).watch, "gold");
  t.phase = "wait"; assert.strictEqual(seat(a).worn, "silver", "沒開局送現在戴的"); assert.ok(!("watch" in seat(a)));
  t.seats[a].npc = { id: "v-bin" }; assert.ok(!("worn" in seat(a)));
});
T("舊資料手錶記在戒指那格：照樣算手錶、戒指是玉尾戒；換過就搬到手錶那格", G => {
  G.NUM.casino.rings.on = true;
  const { t, ctx, a, hand } = ringTable(G), w = ctx.wallets[a], h = w.hdi;
  h.wear = "gold"; delete h.watch; t.seats[a].worn = "gold"; delete t.seats[a].watch;
  assert.strictEqual(G.hiWorn(w), "jade"); assert.strictEqual(G.hiWatchOn(w), "gold"); assert.strictEqual(G.hiExtraMs(t, a, ctx), 5000, "舊牌桌資料接得上");
  h.rings = ["gold", "silver"];
  assert.ok(G.casRingWear(w, "silver").ok); assert.deepStrictEqual(JSON.stringify([h.wear, h.watch]), JSON.stringify(["silver", "gold"]));
  assert.ok(G.casRingWear(w, "nowatch").ok); assert.strictEqual(G.hiWatchOn(w), ""); assert.strictEqual(G.hiWorn(w), "silver");
  assert.ok(!("note" in G.casRingWear(w, "gold", false)), "不在牌桌上不提醒"); assert.ok(G.casRingWear(w, "gold", true).note);
});
T("手錶和巧克力可以疊加：每款錶再吃巧克力，截止時間多兩樣加起來，重送不再加，戴戒指也一樣", G => {
  G.NUM.casino.rings.on = true;
  for (const [k, secs] of [["gold", 5], ["square", 6], ["chain", 7], ["gear", 8]]) {
    const { t, ctx, a, hand } = ringTable(G), h = ctx.wallets[a].hdi, C = G.NUM.casino.holdem.items;
    h.wear = "ruby"; h.watch = k; G.hiStart(t, ctx);
    assert.strictEqual(G.hiExtraMs(t, a, ctx), secs * 1000);
    t.toAct = a; t.deadline = 1000000 + G.hiExtraMs(t, a, ctx); h.choco = 2;
    assert.ok(G.hiChoco(t, a, ctx, hand).ok); assert.strictEqual(t.deadline, 1000000 + secs * 1000 + C.chocoMs);
    assert.ok(G.hiChoco(t, a, ctx, hand).again); assert.strictEqual(t.deadline, 1000000 + secs * 1000 + C.chocoMs); assert.strictEqual(h.choco, 1);
  }
});
T("同一手轉戒指又看錶：兩樣都做、旅客最多接一句；看錶不讓旅客多信一次", G => {
  G.NUM.casino.rings.on = true; G.NUM.casino.holdem.say.p.ring = 100; G.NUM.casino.holdem.say.p.watch = 100; G.NUM.casino.holdem.say.p.ringrich = 100;
  const { t, ctx, a, npc, hand } = ringTable(G), h = ctx.wallets[a].hdi; t.seats[npc].npc = { id: "v-bin", style: "wild" };
  h.wear = "pepe"; h.watch = "gold"; t.seats[a].worn = "pepe"; t.seats[a].watch = "gold"; t.toAct = a; t.seats[npc].st = "in"; t.talk = []; t.said = 0;
  const n = () => (t.talk || []).length;
  assert.ok(G.casHItem(t, a, { item: "ring", hand }, ctx).ok); const one = n(); assert.strictEqual(one, 1);
  assert.ok(G.casHItem(t, a, { item: "watch", hand }, ctx).ok); assert.strictEqual(n(), one);
  assert.strictEqual(h.read.n, 1);
});
T("旅客因為信了戒指蓋牌：原因另外記 ringfold；開關關著完全照舊", G => {
  G.NUM.casino.rings.on = true;
  const run = on => { const x = ringTable(G), { t, ctx, a, npc, hand } = x; G.NUM.casino.rings.on = on; t.seats[npc].npc = { id: "v-bin", style: "wild" };
    ctx.wallets[a].hdi.wear = "silver"; t.seats[a].worn = "silver"; assert.ok(G.hiRing(t, a, ctx, hand).ok); bet(t, a, npc);
    return G.hiNpcPlan(t, npc, { a: "call", to: 0 }, 1, ctx, () => 0).why; };
  assert.strictEqual(run(true), "ringfold"); assert.strictEqual(run(false), "back");
});
T("新台詞場合：信了戒指蓋牌的那位自己說；佩佩戒、黑石戒旁人用 ringrich", G => {
  G.NUM.casino.rings.on = true; Object.assign(G.NUM.casino.holdem.say.p, { ringfold: 100, ringrich: 100 });
  const open = G.HD_ITEM_OPEN, mine = k => open[k]["v-bin"].flatMap(x => x.split("｜"));
  const { t, ctx, a, npc, hand } = ringTable(G), h = ctx.wallets[a].hdi; t.seats[npc].npc = { id: "v-bin", style: "wild", quirk: "ringfold" };
  t.talk = []; t.said = 0; t.seats[npc].st = "fold"; G.hdSayAct(t, ctx, t.seats[npc], "fold", []);
  assert.ok((t.talk || []).some(x => mine("ringfold").includes(x.text)), JSON.stringify(t.talk));
  t.talk = []; t.said = 0; t.seats[npc].npc.said = 0; t.seats[npc].st = "in"; h.wear = "black"; t.seats[a].worn = "black"; t.toAct = a;
  assert.ok(G.casHItem(t, a, { item: "ring", hand }, ctx).ok);
  assert.ok(t.talk.length && mine("ringrich").includes(t.talk[0].text), JSON.stringify(t.talk));
});
console.log(`holdem_items: ${pass} 通過，${fail} 失敗`);
process.exit(fail ? 1 : 0);
