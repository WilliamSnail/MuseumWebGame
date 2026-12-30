// 滿桌時旅客讓位給館友（決定 0246）：node test/casino/seat_yield.test.cjs（npm test 也會跑）。規則 shared/casino/seat_yield.js，21 點、德州共用。
// 兩手之間馬上讓、打到一半不趕人、排到的位子不被插走、不等了／離桌／超時就取消、全是館友照舊坐滿、錢的總和不變。
const assert = require("assert"), fs = require("fs"), path = require("path");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load({ __realMoney: true }); try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 5).join("\n    ")); } finally { G.setRng(null); } };
const DAY = "2026-11-16", SEC = "祕密", DIR = path.join(__dirname, "..", "..", "content", "npc"), MIN = 60000;
const LIST = fs.readdirSync(DIR).filter(f => f.endsWith(".json")).map(f => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8"))).map(n => (n.budget ? Object.assign({}, n, { budget: Object.assign({}, n.budget, { perDay: 3000000 }) }) : n));
const names = t => t.order.filter(u => t.seats[u].npc);

// 開一桌：humans 位館友、旅客坐到滿（最多 3 位，都是第一位館友帶的）
function mk(G, game, humans = game === "hd" ? 3 : 1, npcs = 3) {
  G.setRng(G.mulberry32(7));
  const house = G.casHouseFix(G.casHouseNew(), DAY).house, wallets = {}, ctx = { wallets, house, day: DAY, secret: SEC, npcList: LIST, counters: null, says: [], hlog: [] };
  const m = { game, ctx, house, wallets, bb: G.NUM.casino.holdem.levels[0][1] };
  for (const id of ["a", "b", "c", "d", "e", "f", "b2"]) { wallets[id] = G.casWalletFix(G.casWalletNew(), DAY); wallets[id].chips = 1000000; }
  const invitable = at => (game === "hd" ? G.casHNpcWho(ctx, at, null) : G.casTNpcWho(ctx, at, null));
  for (let k = 0; k < 24 * 6 && !m.now; k++) { const at = G.npcDayStartMs(DAY) + k * 10 * MIN; if (invitable(at).length >= 4) m.now = at; }
  assert.ok(m.now, "找得到很多旅客在館裡的時候");
  m.t = game === "hd" ? G.casHNew({ pid: "p1", lv: 0, now: m.now }) : G.casTNew({ pid: "p1", now: m.now });
  for (const id of ["a", "b", "c"].slice(0, humans)) assert.ok(sit(G, m, id).ok, id + " 坐下");
  for (const x of invitable(m.now)) {
    if (names(m.t).length >= npcs) break;
    const r = (game === "hd" ? G.casHNpcInvite : G.casTNpcInvite)(m.t, ctx, "a", x.id, m.now, true);
    if (r.ok) continue;
  }
  assert.strictEqual(names(m.t).length, npcs, "旅客坐好");
  return m;
}
const sit = (G, m, id, at = m.now, amount = 100 * m.bb) => (m.game === "hd" ? G.casHBuyin(m.t, id, "館友" + id, amount, m.wallets[id], m.ctx, at) : G.casTSit(m.t, id, "館友" + id, m.ctx, at));
const view = (G, m, id, at = m.now) => (m.game === "hd" ? G.casHView(m.t, id, at, m.ctx) : G.casTView(m.t, id, at));
const adv = (G, m, at) => (m.game === "hd" ? G.casHAdvance : G.casTAdvance)(m.t, m.ctx, at);
const leave = (G, m, id, at = m.now) => (m.game === "hd" ? G.casHLeave : G.casTLeave)(m.t, id, m.ctx, at);
// 錢的總和：錢包＋桌上（21 點是還沒結算的注、德州是籌碼和底池）＋莊家帳和外面世界（旅客的存款、桌上的籌碼都在裡面）
const total = m => Object.values(m.wallets).reduce((a, w) => a + w.chips, 0) + m.t.order.map(u => m.t.seats[u]).filter(s => !s.npc).reduce((a, s) => a + (m.game === "hd" ? s.stack + s.put : s.out == null ? s.bet : 0), 0) + m.house.bankroll + m.house.world;
// 把這一手打到結束（館友能過牌就過牌，不然跟／停）
function finish(G, m, at) {
  for (let k = 0; k < 60 && m.t.phase === "play"; k++) {
    if (m.game === "hd") { const id = m.t.toAct, leg = G.casHView(m.t, id, at, m.ctx).legal; assert.ok(G.casHAct(m.t, id, leg.check ? "check" : "call", 0, m.ctx, at).ok); }
    else assert.ok(G.casTAct(m.t, m.t.turn, "stand", m.t.seq, m.ctx, at).ok);
  }
  assert.notStrictEqual(m.t.phase, "play");
}
// 兩手之間、桌上滿的
function between(G, m) { if (m.game === "hd" && m.t.phase === "play") finish(G, m, m.now); return m.now; }
// 打到一半
function playing(G, m) {
  if (m.game === "hd") { assert.strictEqual(m.t.phase, "play"); return; }
  assert.ok(G.casTBet(m.t, "a", "1000", { san: 99 }, m.ctx, m.now).ok);
  if (m.t.phase === "bet") adv(G, m, m.t.deadline);
  assert.strictEqual(m.t.phase, "play");
}
const nextHand = (G, m) => { const at = m.t.deadline + 1; adv(G, m, at); return at; };

for (const game of ["bj", "hd"]) {
  const g = game === "hd" ? "德州" : "21 點", waiters = game === "hd" ? ["d", "e"] : ["b", "c"];
  T(g + "：兩手之間兩位館友想坐，讓兩位、先讓坐最久的；旅客說一句、記進 asked、不佔好感度", G => {
    const m = mk(G, game), at = between(G, m), before = names(m.t).slice(), sum = total(m), yields = [];
    for (const id of waiters) { const r = sit(G, m, id, at); assert.ok(r.ok && !r.waiting, r.reason); assert.ok(m.t.seats[id]); yields.push(m.t.gave.at(-1).npc); assert.ok(G.CAS_YIELD_LINES.includes(m.t.gave.at(-1).line)); }
    assert.strictEqual(view(G, m, "a", at).gave.length, 2, "兩位讓位都看得到");
    assert.ok(yields.every(u => !m.t.seats[u] && m.t.asked[u.replace(/^(n~|npc:)/, "")] === at), "旅客走了、記下什麼時候問過");
    assert.strictEqual(yields[0], before[0], "第一位讓位的是坐最久的"); assert.strictEqual(names(m.t).length, 1);
    assert.strictEqual(m.t.order.length, game === "hd" ? 6 : 4); assert.strictEqual(total(m), sum, "錢不變");
    for (const id of waiters) assert.strictEqual(m.wallets[id].chips, 1000000 - (game === "hd" ? 100 * m.bb : 0));
    for (const u of yields) assert.ok(!(m.house.npcCas.at || {})[u.replace(/^(n~|npc:)/, "")], "從在賭場的名單拿掉");
  });
  T(g + "：打到一半不趕人，打完下一手開始前才換；排隊時不扣錢、位子不被插走", G => {
    const m = mk(G, game); playing(G, m);
    const before = names(m.t).slice(), sum = total(m), id = waiters[0], r = sit(G, m, id);
    assert.ok(r.ok && r.waiting, r.reason); assert.ok(!m.t.seats[id]); assert.deepStrictEqual(names(m.t), before, "一位都沒走");
    assert.strictEqual(m.wallets[id].chips, 1000000, "還沒扣錢"); assert.strictEqual(view(G, m, id).wait.name, m.t.seats[before[0]].nick);
    const late = (game === "hd" ? G.casHNpcInvite : G.casTNpcInvite)(m.t, m.ctx, "a", "c-math", m.now, true); assert.strictEqual(late.ok, false);
    assert.strictEqual(view(G, m, "a").full, game === "hd" ? undefined : true);
    finish(G, m, m.now); assert.ok(!m.t.seats[id], "看結果的時候還沒換");
    nextHand(G, m); assert.ok(m.t.seats[id], "下一手開始前坐下"); assert.ok(!m.t.seats[before[0]]); assert.ok(!(m.t.yield || []).length); assert.strictEqual(total(m), sum);
  });
  T(g + "：打到一半兩位排隊，指定兩位不同的旅客；沒有旅客可指定就坐滿", G => {
    const m = mk(G, game, game === "hd" ? 3 : 1); playing(G, m);
    const list = game === "hd" ? ["d", "e", "f"] : ["b", "c", "d"];
    for (const id of list) assert.ok(sit(G, m, id).waiting);
    assert.strictEqual(new Set(m.t.yield.map(q => q.npc)).size, 3, "每位指定不同的旅客");
    const r = sit(G, m, game === "hd" ? "b2" : "e", m.now); assert.strictEqual(r.ok, false); assert.ok(/坐滿/.test(r.reason), r.reason);
  });
  T(g + "：不等了、離桌就取消，旅客不用走", G => {
    const m = mk(G, game); playing(G, m); const [x, y] = waiters;
    assert.ok(sit(G, m, x).waiting); assert.ok(sit(G, m, y).waiting);
    (game === "hd" ? G.casHUnwait : G.casTUnwait)(m.t, x); leave(G, m, y); assert.ok(!(m.t.yield || []).length);
    finish(G, m, m.now); nextHand(G, m); assert.ok(!m.t.seats[x] && !m.t.seats[y]); assert.strictEqual(m.wallets[x].chips, 1000000);
    assert.strictEqual(m.t.gave, undefined, "沒有人被請走");
  });
  T(g + "：超過時限就取消，旅客不用走，畫面拿得到原因", G => {
    const m = mk(G, game); playing(G, m); const id = waiters[0]; assert.ok(sit(G, m, id).waiting);
    const late = m.now + G.NUM.casino.yieldMs + 1; for (const q of m.t.yield) q.seen = late; /* 人還在，只是等太久 */ adv(G, m, late);
    assert.ok(!m.t.seats[id] && !(m.t.yield || []).length); assert.strictEqual(m.t.gave, undefined); assert.ok(view(G, m, id, late).no.reason); assert.strictEqual(m.wallets[id].chips, 1000000);
  });
  T(g + "：全是館友的桌子照舊坐滿", G => {
    const m = mk(G, game, game === "hd" ? 3 : 1, 0);
    for (const id of game === "hd" ? ["d", "e", "f"] : ["b", "c", "d"]) assert.ok(sit(G, m, id).ok);
    m.wallets.z = G.casWalletFix(G.casWalletNew(), DAY); m.wallets.z.chips = 1000000;
    const r = sit(G, m, "z"); assert.strictEqual(r.ok, false); assert.ok(/坐滿/.test(r.reason), r.reason); assert.ok(!(m.t.yield || []).length); assert.strictEqual(view(G, m, "z").canSit, false);
  });
  T(g + "：收桌清掉排隊的，不扣他的錢，總和不變", G => {
    const m = mk(G, game); playing(G, m); const id = waiters[0]; assert.ok(sit(G, m, id).waiting); const sum = total(m);
    if (game === "hd") G.casHClose(m.t, m.ctx, m.now); else G.casTNpcDrop(m.t, m.ctx);
    assert.ok(!(m.t.yield || []).length && !m.t.seats[id]); assert.strictEqual(m.wallets[id].chips, 1000000);
    if (game === "hd") assert.strictEqual(total(m), sum);
  });
  T(g + "：等的時候換日，照樣換得成、錢不變", G => {
    const m = mk(G, game); playing(G, m); const id = waiters[0]; assert.ok(sit(G, m, id).waiting);
    m.ctx.day = "2026-11-17"; m.wallets[id] = G.casWalletFix(m.wallets[id], m.ctx.day); const sum = total(m);
    finish(G, m, m.now); nextHand(G, m); assert.ok(m.t.seats[id], JSON.stringify(m.t.yieldNo)); assert.strictEqual(total(m), sum);
  });
}
T("21 點：等的時候有位子空出來（館友走了），直接給他，不多趕一位旅客", G => {
  const m = mk(G, "bj", 2, 2); playing(G, m); const before = names(m.t).slice();
  assert.ok(sit(G, m, "c").waiting); leave(G, m, "b");
  assert.ok(m.t.seats.c, "直接坐下"); assert.deepStrictEqual(names(m.t), before); assert.strictEqual(m.t.gave, undefined);
});
for (const game of ["bj", "hd"]) T((game === "hd" ? "德州" : "21 點") + "：排隊的人一直沒回報（關網頁、斷線）：取消、不扣錢、旅客不走", G => {
  const m = mk(G, game); playing(G, m); const id = game === "hd" ? "d" : "b", n = names(m.t).length, chips = m.wallets[id].chips; assert.ok(sit(G, m, id).waiting);
  adv(G, m, m.now + G.NUM.casino.yieldSeenMs + 1); assert.ok(!(m.t.yield || []).length && !m.t.seats[id]); assert.strictEqual(m.wallets[id].chips, chips); assert.strictEqual(names(m.t).length, n);
  assert.match(view(G, m, id, m.now + G.NUM.casino.yieldSeenMs + 1).no.reason, /離開太久/);
});
T("21 點：很久沒人叫、一次補好幾局時，回報不夠新的人不會被坐下", G => {
  const m = mk(G, "bj"); playing(G, m); const id = "b", n = names(m.t).length; assert.ok(sit(G, m, id).waiting);
  finish(G, m, m.now); const late = m.now + G.NUM.casino.yieldFreshMs + 5000; adv(G, m, late);
  assert.ok(!m.t.seats[id], "不夠新就先不換"); assert.strictEqual(names(m.t).length, n); assert.strictEqual((m.t.yield || []).length, 1);
});
T("德州：下一手開始前有旅客自己要走了，給排隊的那個位子，不多趕一位", G => {
  const m = mk(G, "hd"); playing(G, m); assert.ok(sit(G, m, "d").waiting);
  const target = m.t.yield[0].npc, other = names(m.t).find(u => u !== target);
  finish(G, m, m.now); const sum = total(m); m.t.seats[other].npc.bye = true; nextHand(G, m);
  assert.ok(m.t.seats.d); assert.ok(!m.t.seats[other]); assert.ok(m.t.seats[target], "本來指定的那位不用走");
  assert.strictEqual(names(m.t).length, 2, "只走一位"); assert.strictEqual(m.t.gave, undefined); assert.strictEqual(total(m), sum);
});
T("德州：排隊時就檢查買入（籌碼不夠、太少、太多都不排）；讓位那一刻再檢查，過不了就取消、旅客不走、告訴他原因", G => {
  const m = mk(G, "hd"); playing(G, m);
  for (const n of [10, 39 * m.bb, 201 * m.bb]) { const r = sit(G, m, "d", m.now, n); assert.strictEqual(r.ok, false, String(n)); assert.ok(!(m.t.yield || []).length); }
  m.wallets.d.chips = 50 * m.bb; assert.strictEqual(sit(G, m, "d", m.now, 100 * m.bb).reason, "籌碼不夠。");
  assert.ok(sit(G, m, "d", m.now, 50 * m.bb).waiting); m.wallets.d.chips = 10;
  finish(G, m, m.now); const sum = total(m); nextHand(G, m);
  assert.ok(!m.t.seats.d); assert.ok(!(m.t.yield || []).length); assert.strictEqual(m.t.gave, undefined); assert.strictEqual(m.wallets.d.chips, 10); assert.strictEqual(view(G, m, "d").no.reason, "籌碼不夠。"); assert.strictEqual(total(m), sum);
});
T("德州：排隊中再按一次不會扣兩次，坐下只扣一次", G => {
  const m = mk(G, "hd"); playing(G, m); assert.ok(sit(G, m, "d").waiting); assert.ok(sit(G, m, "d").waiting); assert.strictEqual(m.t.yield.length, 1);
  finish(G, m, m.now); nextHand(G, m); assert.strictEqual(m.wallets.d.chips, 1000000 - 100 * m.bb);
});
T("讓位的話最多 10 個字", G => { assert.strictEqual(G.CAS_YIELD_LINES.length, 3); for (const s of G.CAS_YIELD_LINES) assert.ok([...s].length <= 10, s); });

console.log(`${pass} 過、${fail} 沒過`); if (fail) process.exitCode = 1;
