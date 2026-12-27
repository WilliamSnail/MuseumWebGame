// 賭神版接上牌桌以後（shared/casino/holdem.js 的 casHItem、casHView，決定 0272）：node test/casino/holdem_items_table.test.cjs（npm test 也會跑）
// 道具規則本身在 holdem_items.test.cjs；這裡看的是「別人的畫面拿不到什麼」、開關和版本、牌不重複、旅客上桌也走得通。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load({ __realMoney: true }); try { G.NUM.casino.holdem.items.on = true; fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 6).join("\n    ")); } finally { G.setRng(null); } };
const DAY = "2026-11-21", NOW = 1_000_000;
const lcg = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const wallet = (G, chips) => { const w = G.casWalletFix(G.casWalletNew(), DAY); w.chips = chips; return w; };
function setup(G, { ed = "god", rng = 7, gift = true, lv = 2 } = {}) {
  const house = G.casHouseFix(G.casHouseNew(), DAY).house, ctx = { wallets: {}, house, day: DAY, hlog: [] };
  const t = G.casHNew({ pid: "p1", lv, ed, now: NOW }), bb = G.NUM.casino.holdem.levels[lv][1];
  G.setRng(lcg(rng));
  for (const [u, n] of [["A", "甲"], ["B", "乙"], ["C", "丙"]]) { ctx.wallets[u] = wallet(G, 1e9); if (gift) G.hiGift(ctx.wallets[u]); assert.ok(G.casHBuyin(t, u, n, bb * 100, ctx.wallets[u], ctx, NOW).ok); }
  assert.ok(G.casHStart(t, ctx, NOW).ok);
  const a = t.toAct, [b, c] = ["A", "B", "C"].filter(x => x !== a);
  return { t, ctx, a, b, c, bb };
}
const use = (G, s, uid, d) => G.casHItem(s.t, uid, Object.assign({ hand: s.t.hand }, d), s.ctx);
// 一個人拿到的整包畫面（不算時間）
const seen = (G, s, uid) => { const v = G.casHView(s.t, uid, NOW, s.ctx); delete v.now; return JSON.stringify(v); };
const unique = (t, what) => { const all = [].concat(...t.order.map(id => t.seats[id].hole), t.board, t.deck); assert.strictEqual(new Set(all).size, all.length, what + "：牌重複"); };

T("開關和版本：關著開不出賭神版；傳統版和舊桌用道具一律拒絕、畫面沒有道具", G => {
  for (const ed of ["trad", undefined]) {
    const s = setup(G, { ed: ed || null });
    assert.strictEqual(s.t.ed, undefined);
    for (const item of ["choco", "ring", "us", "west", "swap", "regret"]) assert.ok(!use(G, s, s.a, { item, to: s.b, idx: 0 }).ok, item);
    const v = G.casHView(s.t, s.a, NOW, s.ctx); assert.strictEqual(v.ed, "trad"); assert.strictEqual(v.hi, undefined); assert.strictEqual(G.casHPublic(s.t).ed, undefined);
  }
  const g = setup(G); assert.strictEqual(G.casHView(g.t, g.a, NOW, g.ctx).ed, "god"); assert.strictEqual(G.casHPublic(g.t).ed, "god");
  G.NUM.casino.holdem.items.on = false;
  assert.strictEqual(G.casHNew({ pid: "p", lv: 0, ed: "god", now: NOW }).ed, undefined);
  assert.ok(!use(G, g, g.a, { item: "choco" }).ok, "開關關掉，已經開的桌也當傳統版");
  assert.strictEqual(G.casHView(g.t, g.a, NOW, g.ctx).hi, undefined);
});
T("隱形藥水：別人的整包畫面一個字都沒變、掛安靜旗號、記號不外流；關著用不了、開幕禮不提", G => {
  G.NUM.casino.holdem.items.ink.on = false; // 這項測的是藥水還沒開放
  const off = setup(G); assert.ok(!use(G, off, off.a, { item: "ink", idx: 0 }).ok);
  assert.ok(!("ink" in G.casHView(off.t, off.a, NOW, off.ctx).giftNew), "關著的時候開幕禮沒有藥水");
  G.NUM.casino.holdem.items.ink.on = true;
  const s = setup(G), before = [seen(G, s, s.b), seen(G, s, s.c)], keep = [s.t.acts | 0, s.t.deadline, JSON.stringify(s.t.log), s.t.rev];
  assert.ok(G.casHView(s.t, s.a, NOW, s.ctx).giftNew.ink > 0);
  const r = use(G, s, s.a, { item: "ink", idx: 1 }); assert.ok(r.ok && r.quiet, r.reason);
  assert.deepStrictEqual([s.t.acts | 0, s.t.deadline, JSON.stringify(s.t.log), s.t.rev], keep);
  assert.deepStrictEqual([seen(G, s, s.b), seen(G, s, s.c)], before);
  const hi = G.casHView(s.t, s.a, NOW, s.ctx).hi; assert.strictEqual(hi.marks.length, 1); assert.strictEqual(hi.marks[0].card, s.t.seats[s.a].hole[1]); assert.ok(hi.why.ink);
  const again = use(G, s, s.a, { item: "ink", idx: 1 }); assert.ok(again.ok && again.write === false && !again.quiet);
  assert.ok(!JSON.stringify(G.casHPublic(s.t)).includes("ink"));
});
T("補送藥水：看過開幕禮的人另外跳壹張只有藥水的卡，按收下就沒了", G => {
  G.NUM.casino.holdem.items.ink.on = false; // 這項測的是藥水還沒開放
  const s = setup(G), w = s.ctx.wallets[s.a];
  G.casHGiftSeen(s.t, s.a, s.ctx); G.NUM.casino.holdem.items.ink.on = true;
  assert.ok(G.hiGift(w).ink > 0);
  assert.deepStrictEqual(Object.keys(G.casHView(s.t, s.a, NOW, s.ctx).giftNew), ["ink"]);
  assert.strictEqual(G.casHGiftSeen(s.t, s.a, s.ctx).quiet, true); assert.strictEqual(G.casHView(s.t, s.a, NOW, s.ctx).giftNew, undefined);
});
T("藥水：離桌、收桌、重坐以後記號不跟著", G => {
  G.NUM.casino.holdem.items.ink.on = true;
  const s = setup(G); assert.ok(use(G, s, s.a, { item: "ink", idx: 0 }).ok);
  for (let i = 0; i < 5 && s.t.phase === "play"; i++) assert.ok(G.casHAct(s.t, s.t.toAct, "fold", 0, s.ctx, NOW).ok);
  assert.ok(G.casHLeave(s.t, s.a, s.ctx, NOW).ok); assert.strictEqual(s.t.seats[s.a], undefined);
  assert.ok(G.casHBuyin(s.t, s.a, "甲", s.bb * 100, s.ctx.wallets[s.a], s.ctx, NOW).ok);
  assert.deepStrictEqual(Array.from(G.casHView(s.t, s.a, NOW, s.ctx).hi.marks), []);
  G.casHClose(s.t, s.ctx); assert.deepStrictEqual(Array.from(s.t.order), []);
});
T("美國款：看到的那張只在用的人畫面裡；被看的人只知道第幾張", G => {
  const s = setup(G), r = use(G, s, s.a, { item: "us", to: s.b });
  assert.ok(r.ok && !r.quiet);
  assert.strictEqual(G.casHView(s.t, s.a, NOW, s.ctx).hi.seen.card, r.card);
  for (const u of [s.b, s.c]) { const h = G.casHView(s.t, u, NOW, s.ctx).hi; assert.strictEqual(h.seen, undefined); const e = h.pub.find(x => x.k === "us"); assert.strictEqual(e.card, undefined); assert.strictEqual(e.idx, u === s.b ? r.idx : undefined); }
});
T("西德款：用了以後別人的整包畫面一個字都沒變、不推版本的旗號有掛；手打完才說有人用過", G => {
  const s = setup(G), before = [seen(G, s, s.b), seen(G, s, s.c)], keep = [s.t.acts | 0, s.t.deadline, JSON.stringify(s.t.log), JSON.stringify(s.t.talk)];
  const r = use(G, s, s.a, { item: "west", to: s.b });
  assert.ok(r.ok && r.quiet, r.reason);
  assert.deepStrictEqual([seen(G, s, s.b), seen(G, s, s.c)], before);
  assert.deepStrictEqual([s.t.acts | 0, s.t.deadline, JSON.stringify(s.t.log), JSON.stringify(s.t.talk)], keep);
  const again = use(G, s, s.a, { item: "west", to: s.b }); assert.ok(again.ok && again.write === false && !again.quiet);
  assert.strictEqual(G.casHView(s.t, s.b, NOW, s.ctx).hi.west, false);
  G.casHClose(s.t, s.ctx, NOW);
});
T("晚到的舊推送：版本號一樣、安靜動作比較少的不能蓋掉本人看到的牌", G => {
  assert.strictEqual(G.casHViewStale({ r: 5, q: 1 }, 5, 0), true);
  assert.strictEqual(G.casHViewStale({ r: 5 }, 5, 1), false);
  assert.strictEqual(G.casHViewStale({ r: 5, q: 1 }, 6, 0), false);
  assert.strictEqual(G.casHViewStale({ r: 6 }, 5, 3), true);
  assert.strictEqual(G.casHViewStale(null, 0), false);
  const s = setup(G); s.t.q = { [s.a]: 2 };
  assert.strictEqual(G.casHView(s.t, s.a, NOW, s.ctx).q, 2); assert.strictEqual(G.casHView(s.t, s.b, NOW, s.ctx).q, undefined, "別人看不到");
  assert.ok(G.casHItem(s.t, s.a, { item: "choco", hand: String(s.t.hand) }, s.ctx).ok, "hand 傳字串也認得");
});
T("舊網頁擋下、怪值拒絕不丟錯、開幕禮按收下才算看過", G => {
  const s = setup(G, { gift: false });
  assert.ok(G.casHOldPage(s.t).includes("重新整理")); assert.strictEqual(G.casHOldPage(s.t, true), null);
  assert.strictEqual(G.casHOldPage(G.casHNew({ pid: "p", lv: 0, now: NOW })), null, "傳統版不用擋");
  for (const d of [{ item: { toString: 1 } }, { item: "us", to: { toString: 1 }, hand: s.t.hand }, { item: "choco", hand: [1] }, { item: "swap", idx: {}, hand: s.t.hand }, null]) assert.strictEqual(G.casHItem(s.t, s.a, d, s.ctx).ok, false);
  for (const to of ["__proto__", "constructor", "nobody"]) assert.strictEqual(use(G, s, s.a, { item: "us", to }).ok, false, to);
  assert.strictEqual(G.casHView(s.t, s.a, NOW, s.ctx).giftNew, undefined, "還沒送");
  G.hiGift(s.ctx.wallets[s.a]);
  assert.strictEqual(G.casHView(s.t, s.a, NOW, s.ctx).giftNew.ring, 1); assert.strictEqual(G.casHView(s.t, s.b, NOW, s.ctx).giftNew, undefined);
  assert.strictEqual(G.casHGiftSeen(s.t, s.a, s.ctx).quiet, true); assert.strictEqual(G.casHView(s.t, s.a, NOW, s.ctx).giftNew, undefined);
  assert.strictEqual(G.casHGiftSeen(s.t, s.a, s.ctx).write, false);
  G.NUM.casino.holdem.items.on = false; assert.strictEqual(G.casHOldPage(s.t), null);
});
T("戴西德款的人被美國款看到假牌：回傳長得跟真的一樣，不是他的牌、不在桌面、不是看的人的牌", G => {
  for (let rng = 1; rng <= 30; rng++) {
    const s = setup(G, { rng });
    assert.ok(use(G, s, s.a, { item: "west", to: s.c }).ok);
    assert.ok(G.casHAct(s.t, s.a, "call", 0, s.ctx, NOW).ok);
    const u = s.t.toAct, r = use(G, s, u, { item: "us", to: s.a });
    assert.ok(r.ok, r.reason);
    const h = G.casHView(s.t, u, NOW, s.ctx).hi;
    assert.deepStrictEqual(Object.keys(h.seen).sort(), ["card", "idx", "kind", "to"]);
    assert.ok(![].concat(s.t.seats[s.a].hole, s.t.seats[u].hole, s.t.board).includes(h.seen.card), "假牌撞到看得到的牌");
    assert.ok(!seen(G, s, u).includes('"fake"'));
  }
});
T("後悔眼鏡：手打完、蓋牌的人才看得到剩下的公共牌；別人的畫面沒有", G => {
  const s = setup(G), deck = s.t.deck.slice();
  assert.ok(G.casHAct(s.t, s.t.toAct, "fold", 0, s.ctx, NOW).ok); const folded = s.a;
  assert.ok(G.casHAct(s.t, s.t.toAct, "fold", 0, s.ctx, NOW).ok); assert.strictEqual(s.t.phase, "over");
  for (const u of ["A", "B", "C"]) assert.strictEqual(G.casHView(s.t, u, NOW, s.ctx).hi.rest, undefined);
  const r = use(G, s, folded, { item: "regret" }); assert.ok(r.ok && r.quiet, r.reason);
  assert.deepStrictEqual(Array.from(G.casHView(s.t, folded, NOW, s.ctx).hi.rest), Array.from(deck.slice(-5).reverse()));
  assert.strictEqual(G.casHView(s.t, s.b, NOW, s.ctx).hi.rest, undefined);
});
T("亂打 200 手（含變牌）：牌永遠不重複、錢守恆", G => {
  const s = setup(G, { rng: 11 }), rnd = lcg(99), sum = () => Object.values(s.ctx.wallets).reduce((a, w) => a + w.chips, 0) + G.casHInplay(s.t) + s.ctx.house.bankroll;
  const s0 = sum(); let swaps = 0, hands = 0, guard = 0;
  while (hands < 200 && guard++ < 6000) {
    if (s.t.phase !== "play") { for (const u of ["A", "B", "C"]) { const x = s.t.seats[u]; if (x && x.stack < 4 * s.bb) G.casHBuyin(s.t, u, u, 100 * s.bb - x.stack, s.ctx.wallets[u], s.ctx, NOW); } if (!G.casHStart(s.t, s.ctx, NOW).ok) break; hands++; continue; }
    const u = s.t.toAct, roll = rnd();
    if (roll < 0.3) { if (use(G, s, u, { item: "swap", idx: rnd() < 0.5 ? 0 : 1 }).ok) swaps++; }
    else if (roll < 0.4) use(G, s, u, { item: "us", to: s.t.order.find(x => x !== u) });
    unique(s.t, `第 ${hands} 手`);
    const toCall = s.t.curBet - s.t.seats[u].bet;
    G.casHAct(s.t, u, rnd() < 0.15 && toCall > 0 ? "fold" : toCall > 0 ? "call" : "check", 0, s.ctx, NOW);
    unique(s.t, "動作後");
    assert.strictEqual(sum(), s0);
  }
  assert.ok(hands >= 100 && swaps > 10, `${hands} 手、變 ${swaps} 次`);
});
T("旅客上賭神版：邀得到、會自己打、牌不重複", G => {
  const fs = require("fs"), path = require("path"), dir = path.join(__dirname, "..", "..", "content", "npc");
  const list = fs.readdirSync(dir).filter(f => f.endsWith(".json")).map(f => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"))).filter(x => x.kind !== "trace").map(n => Object.assign({}, n, { budget: { perDay: 3000000 } }));
  const house = G.casHouseFix(G.casHouseNew(), DAY).house, ctx = { wallets: { H: wallet(G, 1e9) }, house, day: DAY, hlog: [], secret: "s", npcList: list, counters: null };
  const t = G.casHNew({ pid: "p1", lv: 0, ed: "god", now: 1000 }), bb = G.NUM.casino.holdem.levels[0][1];
  G.setRng(lcg(3));
  assert.ok(G.casHBuyin(t, "H", "甲", 100 * bb, ctx.wallets.H, ctx).ok);
  const start = G.npcDayStartMs(DAY); let now = null;
  for (let m = 0; m < 1440 && now == null; m += 5) if (G.casHNpcWho(ctx, start + m * 60000, null).some(x => x.id === "c-math")) now = start + m * 60000;
  let ok = false;
  for (let k = 0; k < 60 && !ok; k++) { ctx.secret = "s" + k; ctx.house.npcCas = null; const r = G.casHNpcInvite(t, ctx, "H", "c-math", now); ok = r.ok && r.accepted; }
  assert.ok(ok);
  let n = 0, used = 0;
  while (n++ < 400 && t.seats["npc:c-math"]) {
    if (t.phase !== "play") { if (!G.casHStart(t, ctx, now).ok) break; continue; }
    unique(t, "旅客桌"); used += (t.hiPub || []).length;
    const toCall = t.curBet - t.seats.H.bet;
    G.casHAct(t, "H", toCall > 0 ? "call" : "raise", t.curBet + 2 * bb, ctx, now);
    if (t.phase === "play" && t.toAct === "H") G.casHAct(t, "H", t.curBet > t.seats.H.bet ? "call" : "check", 0, ctx, now);
    if (t.seats.H.stack < 4 * bb && t.phase !== "play") G.casHBuyin(t, "H", "甲", 100 * bb - t.seats.H.stack, ctx.wallets.H, ctx, now);
  }
  assert.ok(used > 0, "旅客一次道具都沒用過");
});
T("寫假牌：開關關著用不了；開了以後戴眼鏡的人看到寫的那張，別人的畫面不動，打完才說有人寫過", G => {
  G.NUM.casino.holdem.items.ink.on = true;
  G.NUM.casino.holdem.items.ink.edit = false;
  const off = setup(G); assert.ok(!use(G, off, off.a, { item: "relabel", idx: 0, card: 0 }).ok, "開關關著");
  assert.strictEqual(G.casHView(off.t, off.a, NOW, off.ctx).hi.why.relabel, undefined);
  G.NUM.casino.holdem.items.ink.edit = true;
  const s = setup(G), t = s.t, me = t.seats[s.a];
  const later = () => t.deck.slice(t.deck.length - (5 - t.board.length)), used = () => [].concat(...t.order.map(id => t.seats[id].hole), t.board, later());
  const card = [...Array(52).keys()].find(c => !used().includes(c));
  assert.ok(!use(G, s, s.a, { item: "relabel", idx: 0, card: me.hole[1] }).ok, "自己另一張");
  for (const bad of [52, -1, 1.5, "3", undefined, {}]) assert.ok(!use(G, s, s.a, { item: "relabel", idx: 0, card: bad }).ok, String(bad));
  const before = [seen(G, s, s.b), seen(G, s, s.c)], keep = JSON.stringify([t.acts | 0, t.deadline, t.log, t.rev, t.talk]), ink = s.ctx.wallets[s.a].hdi.ink;
  const r = use(G, s, s.a, { item: "relabel", idx: 0, card }); assert.ok(r.ok && r.quiet, r.reason);
  assert.strictEqual(s.ctx.wallets[s.a].hdi.ink, ink - 1);
  assert.strictEqual(JSON.stringify([t.acts | 0, t.deadline, t.log, t.rev, t.talk]), keep);
  assert.deepStrictEqual([seen(G, s, s.b), seen(G, s, s.c)], before);
  const again = use(G, s, s.a, { item: "relabel", idx: 0, card }); assert.ok(again.ok && again.write === false);
  assert.ok(!use(G, s, s.a, { item: "relabel", idx: 1, card }).ok, "一手一次");
  assert.ok(G.casHAct(t, s.a, "call", 0, s.ctx, NOW).ok);
  const b = t.toAct, got = use(G, s, b, { item: "west", to: s.a }); assert.ok(got.ok, got.reason);
  assert.deepStrictEqual(Array.from(got.cards), [card, me.hole[1]]);
  assert.strictEqual(G.casHView(t, b, NOW, s.ctx).hi.edited, false);
  for (let i = 0; i < 9 && t.phase === "play"; i++) assert.ok(G.casHAct(t, t.toAct, "fold", 0, s.ctx, NOW).ok);
  assert.strictEqual(G.casHView(t, b, NOW, s.ctx).hi.edited, true);
});
T("做記號：打到一半別人看不出來，打完才說有人用過，不說誰", G => {
  G.NUM.casino.holdem.items.ink.on = true;
  const s = setup(G), t = s.t, keep = JSON.stringify([t.acts | 0, t.log, t.talk]);
  assert.ok(use(G, s, s.a, { item: "ink", idx: 0 }).ok);
  assert.strictEqual(JSON.stringify([t.acts | 0, t.log, t.talk]), keep);
  assert.strictEqual(G.casHView(t, s.b, NOW, s.ctx).hi.inked, false);
  for (let i = 0; i < 9 && t.phase === "play"; i++) assert.ok(G.casHAct(t, t.toAct, "fold", 0, s.ctx, NOW).ok);
  assert.strictEqual(G.casHView(t, s.b, NOW, s.ctx).hi.inked, true);
});
T("寫假牌：有人全下不能改；寫的是看的人做過記號的牌，看到的是另一張", G => {
  G.NUM.casino.holdem.items.ink.on = G.NUM.casino.holdem.items.ink.edit = true;
  const s = setup(G), t = s.t, b = [s.b, s.c][0], marked = t.deck[0];
  t.seats[s.c].st = "allin"; assert.ok(!use(G, s, s.a, { item: "relabel", idx: 0, card: marked }).ok); t.seats[s.c].st = "in";
  assert.ok(use(G, s, s.a, { item: "relabel", idx: 0, card: marked }).ok);
  t.seats[b].ink = [{ card: marked, hand: t.hand, n: 1 }]; t.toAct = b;
  const got = use(G, s, b, { item: "west", to: s.a }); assert.ok(got.ok, got.reason); assert.notStrictEqual(got.cards[0], marked);
});
T("寫假牌：寫完把那張換掉，就不再給寫的字、打完也不說有人寫過", G => {
  G.NUM.casino.holdem.items.ink.on = G.NUM.casino.holdem.items.ink.edit = true;
  const s = setup(G), t = s.t, card = t.deck[0];
  assert.ok(use(G, s, s.a, { item: "relabel", idx: 0, card }).ok);
  assert.ok(G.casHView(t, s.a, NOW, s.ctx).hi.relabel);
  assert.ok(use(G, s, s.a, { item: "swap", idx: 0 }).ok);
  assert.strictEqual(G.casHView(t, s.a, NOW, s.ctx).hi.relabel, undefined);
  for (let i = 0; i < 9 && t.phase === "play"; i++) assert.ok(G.casHAct(t, t.toAct, "fold", 0, s.ctx, NOW).ok);
  assert.strictEqual(G.casHView(t, s.b, NOW, s.ctx).hi.edited, false);
});
T("寫假牌：寫的牌跟看的人手上撞到，看到的是另一張；做過記號的人看到真的", G => {
  G.NUM.casino.holdem.items.ink.on = G.NUM.casino.holdem.items.ink.edit = true;
  for (const mine of [false, true]) {
    const s = setup(G), t = s.t, me = t.seats[s.a];
    assert.ok(G.casHAct(t, s.a, "call", 0, s.ctx, NOW).ok);
    const b = t.toAct, other = t.seats[b]; assert.ok(G.casHAct(t, b, "call", 0, s.ctx, NOW).ok);
    // 輪回 a 之前先借他的回合改：直接指定輪到 a
    t.toAct = s.a;
    assert.ok(use(G, s, s.a, { item: "relabel", idx: 0, card: other.hole[0] }).ok, "看不到的牌不擋");
    t.toAct = b;
    if (mine) other.ink = [{ card: me.hole[0], hand: t.hand, n: 1 }];
    const got = use(G, s, b, { item: "west", to: s.a }); assert.ok(got.ok, got.reason);
    if (mine) assert.strictEqual(got.cards[0], me.hole[0]);
    else assert.ok(got.cards[0] !== other.hole[0] && got.cards[0] !== other.hole[1] && got.cards[0] !== got.cards[1] && !t.board.includes(got.cards[0]));
  }
});
// 寫假牌的退藥水（決定 0285）
const fakeHand = G => { G.NUM.casino.holdem.items.ink.on = G.NUM.casino.holdem.items.ink.edit = true; const s = setup(G), w = s.ctx.wallets[s.a], had = w.hdi.ink, card = s.t.deck[0];
  assert.ok(use(G, s, s.a, { item: "relabel", idx: 0, card }).ok); assert.strictEqual(w.hdi.ink, had - 1); return Object.assign(s, { w, had, card }); };
const foldOut = (G, s) => { for (let i = 0; i < 9 && s.t.phase === "play"; i++) assert.ok(G.casHAct(s.t, s.t.toAct, "fold", 0, s.ctx, NOW).ok); assert.strictEqual(s.t.phase, "over"); };
const peek = (G, s, kind, idx) => { const b = s.t.toAct === s.a ? s.b : s.t.toAct; s.t.toAct = b; const r = G.hiPeek(s.t, b, kind, s.a, s.ctx, s.t.hand, () => (idx ? 0.9 : 0)); assert.ok(r.ok, r.reason); return b; };
const back = (G, s, n) => {
  assert.strictEqual(s.w.hdi.ink, s.had - 1 + n);
  assert.strictEqual(!!G.casHView(s.t, s.a, NOW, s.ctx).hi.inkBack, n === 1);
  for (const u of [s.b, s.c]) assert.strictEqual(G.casHView(s.t, u, NOW, s.ctx).hi.inkBack, undefined, "只告訴寫的人");
};
T("寫假牌：沒人用有框看那一張就退一瓶，只退一次（全部蓋牌提早結束、寫的人自己蓋牌也算）", G => {
  const s = fakeHand(G); assert.ok(G.casHAct(s.t, s.a, "fold", 0, s.ctx, NOW).ok); foldOut(G, s); back(G, s, 1);
  const again = use(G, s, s.a, { item: "relabel", idx: 0, card: s.card }); assert.ok(!again.write); assert.strictEqual(s.w.hdi.ink, s.had, "打完重送不會再退、也不會再扣");
});
T("寫假牌：有框看了那一張不退；看另一張、用隱形看照樣退", G => {
  for (const [kind, idx, n] of [["us", 0, 0], ["us", 1, 1], ["west", 0, 1]]) { const s = fakeHand(G); peek(G, s, kind, idx); foldOut(G, s); back(G, s, n); }
});
T("寫假牌：看的人自己做過記號、看到真的，也不退", G => {
  const s = fakeHand(G), b = s.t.toAct === s.a ? s.b : s.t.toAct; s.t.seats[b].ink = [{ card: s.t.seats[s.a].hole[0], hand: s.t.hand, n: 1 }];
  peek(G, s, "us", 0); foldOut(G, s); back(G, s, 0);
});
T("寫假牌：自己把那張換掉，沒人看過就退；換之前被看過不退", G => {
  for (const look of ["no", "before", "after"]) {
    const s = fakeHand(G); if (look === "before") peek(G, s, "us", 0);
    s.t.toAct = s.a; assert.ok(use(G, s, s.a, { item: "swap", idx: 0 }).ok);
    if (look === "after") peek(G, s, "us", 0);
    foldOut(G, s); back(G, s, look === "before" ? 0 : 1);
  }
  G.NUM.casino.holdem.items.ink.edit = true; const s = setup(G), b = peek(G, s, "us", 0), had = s.ctx.wallets[s.a].hdi.ink; // 寫之前看的不算
  s.t.toAct = s.a; assert.ok(use(G, s, s.a, { item: "relabel", idx: 0, card: s.t.deck[0] }).ok); foldOut(G, s); assert.strictEqual(s.ctx.wallets[s.a].hdi.ink, had); assert.ok(b);
});
T("寫假牌：打到一半離桌，藥水照樣退進錢包；帶滿了不退也不說", G => {
  const s = fakeHand(G); assert.ok(G.casHLeave(s.t, s.a, s.ctx, NOW).ok); foldOut(G, s); assert.strictEqual(s.w.hdi.ink, s.had);
  const m = fakeHand(G), cap = m.w.hdi.ink = G.NUM.casino.holdem.items.cap.ink; foldOut(G, m); assert.strictEqual(m.w.hdi.ink, cap); assert.ok(!G.casHView(m.t, m.a, NOW, m.ctx).hi.inkBack);
});
T("寫假牌：沒退的時候只告訴寫的人誰看了、他蓋了沒；看的人中途離座也算看過", G => {
  for (const out of ["stay", "fold", "leave"]) {
    const s = fakeHand(G), b = peek(G, s, "us", 0), nick = s.t.seats[b].nick;
    if (out === "fold") assert.ok(G.casHAct(s.t, b, "fold", 0, s.ctx, NOW).ok);
    if (out === "leave") { assert.ok(G.casHLeave(s.t, b, s.ctx, NOW).ok); assert.ok(s.t.seats[b] && s.t.seats[b].leaving, "座位留到這手結束"); }
    if (out === "stay") { for (let i = 0; i < 40 && s.t.phase === "play"; i++) { const u = s.t.toAct, need = s.t.curBet > s.t.seats[u].bet; assert.ok(G.casHAct(s.t, u, u === b ? (need ? "call" : "check") : "fold", s.t.curBet, s.ctx, NOW).ok); } }
    else foldOut(G, s);
    back(G, s, 0);
    assert.deepStrictEqual(JSON.parse(JSON.stringify(G.casHView(s.t, s.a, NOW, s.ctx).hi.inkSeen)), [{ nick, folded: out !== "stay", card: s.card }], out);
    for (const u of [s.b, s.c]) if (s.t.seats[u]) assert.strictEqual(G.casHView(s.t, u, NOW, s.ctx).hi.inkSeen, undefined);
  }
  const s = fakeHand(G); foldOut(G, s); assert.strictEqual(G.casHView(s.t, s.a, NOW, s.ctx).hi.inkSeen, undefined, "退了就沒有這句");
});
T("寫假牌：旅客看過又蓋牌，看到真的假的都記；沒人寫字就不記；台詞還沒寫不出聲", G => {
  for (const mine of [false, true]) {
    const s = fakeHand(G), b = s.t.toAct === s.a ? s.b : s.t.toAct; if (mine) s.t.seats[b].ink = [{ card: s.t.seats[s.a].hole[0], hand: s.t.hand, n: 1 }];
    peek(G, s, "us", 0); Object.assign(s.t.seats[b], { npc: { id: "v-wei" }, st: "fold" }); G.hiSettle(s.t, s.ctx);
    assert.deepStrictEqual(Array.from(s.t.hiLast.peekFold), [b], String(mine));
  }
  const s = setup(G), b = peek(G, s, "us", 0); Object.assign(s.t.seats[b], { npc: { id: "v-wei" }, st: "fold" }); G.hiSettle(s.t, s.ctx); assert.deepStrictEqual(Array.from(s.t.hiLast.peekFold), []);
});
T("寫假牌：兩人同一手都寫，各自都看得到公布；只有自己寫就不跳", G => {
  for (const two of [true, false]) {
    const s = fakeHand(G), b = s.t.toAct === s.a ? s.b : s.t.toAct;
    if (two) { s.t.toAct = b; assert.ok(use(G, s, b, { item: "relabel", idx: 0, card: s.t.deck[1] }).ok); }
    foldOut(G, s);
    assert.strictEqual(G.casHView(s.t, s.a, NOW, s.ctx).hi.edited, two, "寫的人 " + two);
    assert.strictEqual(G.casHView(s.t, b, NOW, s.ctx).hi.edited, true);
  }
});
T("寫假牌：打牌中那句說的是看到寫字那張的人，不是第一個看的人", G => {
  G.NUM.casino.holdem.items.ink.on = G.NUM.casino.holdem.items.ink.edit = true;
  const s = setup(G), t = s.t, early = peek(G, s, "us", 0), late = [s.b, s.c].find(x => x !== early);
  t.toAct = s.a; assert.ok(use(G, s, s.a, { item: "relabel", idx: 0, card: t.deck[0] }).ok);
  assert.strictEqual(G.casHView(t, s.a, NOW, s.ctx).hi.relabel.by, undefined);
  t.toAct = late; assert.ok(G.hiPeek(t, late, "us", s.a, s.ctx, t.hand, () => 0).ok);
  assert.strictEqual(G.casHView(t, s.a, NOW, s.ctx).hi.relabel.by, t.seats[late].nick);
});
console.log(fail ? `賭神版牌桌：${fail} 項沒過（${pass} 項過）` : `賭神版牌桌：${pass} 項都過`);
process.exitCode = fail ? 1 : 0;
