// 元宇宙眼鏡（shared/casino/holdem_meta.js，決定 0288）：node test/casino/holdem_meta.test.cjs（npm test 也會跑）
// 開關、精品部買、問一次扣錢一次、次數、跟別的眼鏡擇一、勝算不看藏著的牌、網頁拿不到「講錯沒有」、對手習慣。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load({ __realMoney: true }); try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 6).join("\n    ")); } finally { G.setRng(null); } };
const DAY = "2026-12-29", NOW = 1_000_000, CHIPS = 1e7;
const lcg = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const JS = x => JSON.parse(JSON.stringify(x));
const M = G => G.NUM.casino.holdem.items.meta;
// n 個館友坐好、發好第一手。own：誰買了眼鏡。回 { t, ctx, a（輪到的人）, others, hand }
function setup(G, { n = 2, ed = "god", seed = 7, on = true, own = ["A", "B", "C"] } = {}) {
  M(G).on = on; M(G).wrong = 0;
  const house = G.casHouseFix(G.casHouseNew(), DAY).house, ctx = { wallets: {}, house, day: DAY, hlog: [], secret: "s" }, t = G.casHNew({ pid: "p1", lv: 0, now: NOW });
  if (ed) t.ed = ed;
  G.setRng(lcg(seed));
  ["A", "B", "C"].slice(0, n).forEach(u => {
    const w = (ctx.wallets[u] = G.casWalletFix(G.casWalletNew(), DAY)); w.chips = CHIPS; G.hiGift(w); if (own.includes(u)) G.hiFix(w).meta = 1;
    assert.ok(G.casHBuyin(t, u, u, 100000, w, ctx, NOW).ok);
  });
  if (t.phase !== "play") assert.ok(G.casHStart(t, ctx, NOW).ok);
  return { t, ctx, a: t.toAct, others: t.order.filter(u => u !== t.toAct), hand: t.hand };
}
const ask = (G, x, who, what, to, hand = x.t.hand) => G.casHItem(x.t, who, { item: "meta", ask: what, to, hand }, x.ctx, NOW);
const view = (G, x, who) => JS(G.casHView(x.t, who, NOW, x.ctx));
// 大家過牌、跟注到這手結束
function toShowdown(G, x) {
  for (let i = 0; i < 40 && x.t.phase === "play"; i++) { const u = x.t.toAct, s = x.t.seats[u]; assert.ok(G.casHAct(x.t, u, x.t.curBet > s.bet ? "call" : "check", 0, x.ctx, NOW).ok); }
  assert.strictEqual(x.t.res.how, "showdown");
}

T("勝算帶著問的時候翻了幾張，後來再翻牌也不變", G => {
  const x = setup(G), step = () => { const u = x.t.toAct, s = x.t.seats[u]; assert.ok(G.casHAct(x.t, u, x.t.curBet > s.bet ? "call" : "check", 0, x.ctx, NOW).ok); };
  const r = ask(G, x, x.a, "odds"); assert.strictEqual(r.meta.open, 0);
  for (let i = 0; i < 10 && x.t.board.length < 3; i++) step();
  assert.strictEqual(x.t.board.length, 3); assert.deepStrictEqual(view(G, x, x.a).hi.meta, JS(r.meta), "翻牌以後還是問的時候那份");
  const other = x.others[0]; for (let i = 0; i < 4 && x.t.toAct !== other; i++) step();
  assert.strictEqual(ask(G, x, other, "odds").meta.open, x.t.board.length);
  assert.deepStrictEqual(Object.keys(view(G, x, other).hi.meta).sort(), ["k", "open", "pct"], "網頁只拿到這三樣");
});
T("出貨時兩個開關都開著（翊文 12-28）；關掉的時候問不到、買不到、畫面沒有多任何欄位", G => {
  assert.strictEqual(M(G).on, true); assert.strictEqual(M(G).sell, true); M(G).on = M(G).sell = false;
  const x = setup(G, { on: false }), w = x.ctx.wallets[x.a], r = ask(G, x, x.a, "odds");
  assert.ok(!r.ok); assert.strictEqual(w.chips, CHIPS - 100000);
  assert.strictEqual(G.casMetaShop(w), null); assert.ok(!G.casMetaBuy(w, x.ctx.house, "id1").ok);
  const v = view(G, x, x.a);
  assert.ok(!("meta" in v.hi.have) && !("meta" in v.hi.why)); assert.ok(x.t.order.every(u => !x.t.seats[u].habit));
});
T("精品部：扣一次錢、重送不多扣、有了不能再買、錢不夠不扣", G => {
  M(G).sell = true;
  const house = G.casHouseFix(G.casHouseNew(), DAY).house, w = G.casWalletFix(G.casWalletNew(), DAY), P = M(G).price;
  w.chips = P - 1; assert.ok(!G.casMetaBuy(w, house, "a").ok); assert.strictEqual(w.chips, P - 1); assert.strictEqual(G.casMetaShop(w).why, "籌碼不夠。");
  w.chips = P * 2; assert.ok(G.casMetaBuy(w, house, "a").ok); assert.strictEqual(w.chips, P); assert.ok(w.hdi.meta);
  const again = G.casMetaBuy(w, house, "a"); assert.ok(again.ok && again.again); assert.strictEqual(w.chips, P);
  assert.ok(!G.casMetaBuy(w, house, "b").ok); assert.strictEqual(w.chips, P); assert.ok(G.casMetaShop(w).owned);
});
T("問一次扣兩成大盲、進莊家；重送不多扣；同一手不能再問另一樣", G => {
  const x = setup(G), w = x.ctx.wallets[x.a], fee = Math.round(x.t.bl[1] * M(G).ask), before = w.chips, hb = JSON.stringify(x.ctx.house);
  const r = ask(G, x, x.a, "odds");
  assert.ok(r.ok && r.meta.k === "odds" && r.meta.pct >= 1 && r.meta.pct <= 99);
  assert.strictEqual(w.chips, before - fee); assert.notStrictEqual(JSON.stringify(x.ctx.house), hb); assert.ok(JSON.stringify(x.ctx.house).includes("metaAsk"));
  const again = ask(G, x, x.a, "odds"); assert.ok(again.again && again.meta.pct === r.meta.pct); assert.strictEqual(w.chips, before - fee);
  assert.ok(!ask(G, x, x.a, "habit", x.others[0]).ok); assert.ok(ask(G, x, x.a, "odds", "", x.hand - 1).stale); assert.strictEqual(w.chips, before - fee);
});
T("沒有眼鏡、沒輪到、錢不夠、今天問滿、有人全下、傳統版：都不扣", G => {
  const x = setup(G, { own: ["A", "B"] }), w = x.ctx.wallets[x.a], keep = w.chips;
  assert.ok(!ask(G, x, x.others[0], "odds").ok);
  w.chips = 1; assert.strictEqual(ask(G, x, x.a, "odds").reason, "籌碼不夠。"); assert.strictEqual(w.chips, 1); w.chips = keep;
  G.hiFix(w).metaDay = { day: DAY, n: M(G).perDay }; assert.strictEqual(ask(G, x, x.a, "odds").reason, "今天問滿了。");
  w.hdi.metaDay = { day: "2026-12-28", n: M(G).perDay }; x.t.seats[x.others[0]].st = "allin"; assert.ok(!ask(G, x, x.a, "odds").ok); x.t.seats[x.others[0]].st = "in";
  w.hdi.meta = 0; assert.strictEqual(ask(G, x, x.a, "odds").reason, "你沒有元宇宙眼鏡。"); w.hdi.meta = 1;
  assert.strictEqual(w.chips, keep); assert.ok(ask(G, x, x.a, "odds").ok); assert.strictEqual(w.hdi.metaDay.n, 1);
  const y = setup(G, { ed: null }); assert.ok(!ask(G, y, y.a, "odds").ok); assert.strictEqual(y.ctx.wallets[y.a].chips, CHIPS - 100000);
});
T("有框、隱形、元宇宙同一手只能用一樣；變牌照舊", G => {
  const x = setup(G), to = x.others[0];
  assert.ok(ask(G, x, x.a, "odds").ok);
  assert.ok(!G.hiPeek(x.t, x.a, "us", to, x.ctx, x.hand).ok); assert.ok(!G.hiPeek(x.t, x.a, "west", to, x.ctx, x.hand).ok);
  assert.ok(G.hiSwap(x.t, x.a, 0, x.ctx, x.hand).ok);
  const y = setup(G, { seed: 9 }); assert.ok(G.hiPeek(y.t, y.a, "us", y.others[0], y.ctx, y.hand).ok); assert.ok(!ask(G, y, y.a, "odds").ok);
  const z = setup(G, { seed: 11 }); assert.ok(G.hiSwap(z.t, z.a, 0, z.ctx, z.hand).ok); assert.ok(ask(G, z, z.a, "odds").ok);
});
T("勝算只看自己的牌、桌面和人數：換掉對手的牌和牌堆，答案一樣", G => {
  const run = hide => {
    const x = setup(G, { n: 3 });
    if (hide) { x.t.deck.reverse(); const o = x.others[0], tmp = x.t.seats[o].hole; x.t.seats[o].hole = [x.t.deck[0], x.t.deck[1]]; x.t.deck.splice(0, 2, ...tmp); }
    return ask(G, x, x.a, "odds").meta.pct;
  };
  assert.strictEqual(run(false), run(true));
});
T("勝算大致對：一對一拿 AA 約八成五，2、7 不同花約三成五", G => {
  const pct = hole => { const x = setup(G); x.t.seats[x.a].hole = hole; return ask(G, x, x.a, "odds").meta.pct; };
  const aa = pct([0, 13]), bad = pct([1, 19]);
  assert.ok(aa >= 80 && aa <= 90, "AA " + aa); assert.ok(bad >= 30 && bad <= 40, "72 " + bad);
});
T("網頁拿不到「講錯沒有」；別人的畫面看不出問哪一樣；名牌亮到打完", G => {
  const run = what => { const x = setup(G, { n: 3 }); M(G).wrong = 1; const r = ask(G, x, x.a, what, x.others[0]); assert.ok(r.ok, r.reason); return { x, r }; };
  const p = run("odds"), q = run("habit");
  assert.ok(!JSON.stringify([p.r, view(G, p.x, p.x.a)]).includes("wrong"));
  assert.deepStrictEqual(view(G, p.x, p.x.others[0]), view(G, q.x, q.x.others[0]));
  const v = view(G, p.x, p.x.others[0]);
  assert.ok(v.seats.find(s => s.uid === p.x.a).lit); assert.ok(!v.hi.meta); assert.ok(v.hi.pub.some(e => e.k === "meta" && e.uid === p.x.a));
  toShowdown(G, p.x); assert.ok(!view(G, p.x, p.x.others[0]).seats.some(s => s.lit));
});
T("講錯的那手走到攤牌，打完大家看到一句；打著的時候、蓋牌收場、講對的手都沒有", G => {
  const x = setup(G); M(G).wrong = 1;
  assert.ok(ask(G, x, x.a, "odds").ok); assert.ok(x.t.seats[x.a].hi.meta.wrong);
  assert.ok(!view(G, x, x.others[0]).hi.metaOops);
  toShowdown(G, x);
  for (const u of x.t.order) { const v = view(G, x, u); assert.ok(G.HD_META.oops.includes(v.hi.metaOops)); }
  const y = setup(G); M(G).wrong = 1; assert.ok(ask(G, y, y.a, "odds").ok); assert.ok(G.casHAct(y.t, y.a, "fold", 0, y.ctx, NOW).ok);
  assert.ok(!view(G, y, y.others[0]).hi.metaOops);
  const z = setup(G); assert.ok(ask(G, z, z.a, "odds").ok); toShowdown(G, z); assert.ok(!view(G, z, z.a).hi.metaOops);
});
T("講錯的時候照設定的差距往上或往下，夾在 1～99", G => {
  const x = setup(G), real = ask(G, x, x.a, "odds").meta.pct, y = setup(G); M(G).wrong = 1;
  const off = ask(G, y, y.a, "odds").meta.pct, up = Math.min(99, real + M(G).off), down = Math.max(1, real - M(G).off);
  assert.ok(off === up || off === down, `${real} → ${off}`);
});
T("對手習慣：打了幾手、加注幾次、詐唬被抓到；離座重算", G => {
  const x = setup(G), a = x.a, b = x.others[0];
  const min = x.t.curBet + x.t.lastRaise;
  assert.ok(G.casHAct(x.t, a, "raise", min, x.ctx, NOW).ok);
  // 換成一定是高牌輸的牌面：a 拿雜牌、b 拿一對 A，公共牌湊不出東西
  x.t.seats[a].hole = [1, 19]; x.t.seats[b].hole = [0, 13]; // 牌號 c % 13：0＝A、1＝2
  x.t.deck = x.t.deck.filter(c => ![1, 19, 0, 13, 29, 11, 22, 36, 47].includes(c)).concat([29, 11, 22, 36, 47]);
  toShowdown(G, x);
  assert.deepStrictEqual(JS(x.t.seats[a].habit), { hands: 1, raises: 1, caught: 1 }, JSON.stringify(x.t.board));
  assert.deepStrictEqual(JS(x.t.seats[b].habit), { hands: 1, raises: 0, caught: 0 });
  assert.ok(G.casHStart(x.t, x.ctx, NOW + 60000).ok);
  const u = x.t.toAct, o = x.t.order.find(id => id !== u), r = ask(G, x, u, "habit", o);
  assert.ok(r.ok, r.reason); assert.deepStrictEqual(JS(r.meta), { k: "habit", to: o, nick: o, hands: 2, raises: o === a ? 1 : 0, caught: o === a ? 1 : 0 });
  assert.ok(G.casHLeave(x.t, o, x.ctx, NOW + 61000).ok); assert.ok(!x.t.seats[o] || !x.t.seats[o].habit);
});

T("看習慣只能看這桌坐著的人：特殊名字不扣錢、不弄髒共用的東西", G => {
  const x = setup(G), w = x.ctx.wallets[x.a], keep = w.chips;
  for (const to of ["constructor", "toString", "__proto__", "Z", x.a, ""]) assert.ok(!ask(G, x, x.a, "habit", to).ok, to);
  assert.strictEqual(w.chips, keep); assert.strictEqual(({}).habit, undefined);
});
T("公共牌是兩對、手上的小對子用不到：加注輸了算詐唬被抓到", G => {
  const x = setup(G), a = x.a, b = x.others[0];
  assert.ok(G.casHAct(x.t, a, "raise", x.t.curBet + x.t.lastRaise, x.ctx, NOW).ok);
  x.t.seats[a].hole = [1, 14]; x.t.seats[b].hole = [0, 13]; // a 一對 2、b 一對 A；公共牌 8 8 9 9 5
  const board = [7, 20, 8, 21, 4];
  x.t.deck = x.t.deck.filter(c => ![1, 14, 0, 13, ...board].includes(c)).concat(board);
  toShowdown(G, x);
  assert.strictEqual(x.t.seats[a].habit.caught, 1);
});

T("伺服器那樣每一步存檔再讀回：打到河牌、攤牌，加注過又只有高牌照樣算詐唬被抓到", G => {
  const x = setup(G), a = x.a, b = x.others[0], store = () => { x.t = JS(x.t); };
  assert.ok(G.casHAct(x.t, a, "raise", x.t.curBet + x.t.lastRaise, x.ctx, NOW).ok); store();
  for (let i = 0; i < 20 && x.t.street !== 3; i++) { const u = x.t.toAct; assert.ok(G.casHAct(x.t, u, x.t.curBet > x.t.seats[u].bet ? "call" : "check", 0, x.ctx, NOW).ok); store(); }
  assert.strictEqual(x.t.board.length, 5);
  x.t.seats[a].hole = [1, 19]; x.t.seats[b].hole = [0, 13]; x.t.board = [29, 47, 4, 23, 38]; store();
  toShowdown(G, x);
  assert.deepStrictEqual([x.t.seats[a].habit.raises, x.t.seats[a].habit.caught, x.t.seats[b].habit.caught], [1, 1, 0]);
});

T("收支紀錄：問一次記成自己那一類，不混進其他往來；畫面上兩類都有名字", G => {
  const x = setup(G), w = x.ctx.wallets[x.a], fee = Math.round(x.t.bl[1] * M(G).ask);
  assert.ok(ask(G, x, x.a, "odds").ok);
  const last = w.cf[w.cf.length - 1]; assert.strictEqual(last.k, "metaAsk"); assert.strictEqual(last.o, fee); assert.strictEqual(w.cfc, w.chips);
  const src = require("fs").readFileSync(require("path").join(__dirname, "../../web/src/rooms/bank/bank_cash.js"), "utf8");
  for (const k of ["metaBuy", "metaAsk"]) assert.ok(new RegExp("\\b" + k + ": \"").test(src), k);
});

console.log(`\n${pass} 過、${fail} 沒過`);
if (fail) process.exit(1);
