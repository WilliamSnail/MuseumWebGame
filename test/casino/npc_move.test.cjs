// 邀正在別桌的旅客（決定 0278）：node test/casino/npc_move.test.cjs（npm test 也會跑）
// 打完那一手才走、走了新桌才收、一次只在一個位子；每一種取消；兩桌搶同一位；中間斷掉清得乾淨、錢不多不少。
const assert = require("assert"), fs = require("fs"), path = require("path");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 6).join("\n    ")); } finally { G.setRng(null); } };
const DAY = "2026-11-16", SEC = "祕密", S = 1000, MIN = 60000;
const LIST = fs.readdirSync(path.join(__dirname, "..", "..", "content", "npc")).filter(f => f.endsWith(".json")).map(f => JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "content", "npc", f), "utf8")));

// 一間賭場、館友 a b c、任意幾張桌子（共用同一個莊家和錢包）
function mk(G) {
  G.setRng(G.mulberry32(7));
  const house = G.casHouseFix(G.casHouseNew(), DAY).house, wallets = {};
  for (const id of ["a", "b", "c"]) { wallets[id] = G.casWalletFix(G.casWalletNew(), DAY); wallets[id].chips = 5000000; }
  const ctx = { wallets, house, day: DAY, secret: SEC, npcList: LIST, counters: null, says: [], hlog: [], now: 0 };
  const W = { G, house, wallets, ctx, tables: [] };
  // 找壹位現在在館裡、付得起德州的旅客和那一刻
  const v = G.npcVisitsToday(DAY, SEC, LIST, null).filter(x => LIST.find(n => n.id === x.id && n.budget && n.budget.perDay > 100000));
  for (const x of v) { const at = G.npcDayStartMs(DAY) + (x.start + 5) * MIN; if (G.casTNpcWho(ctx, at).some(y => y.id === x.id)) { W.id = x.id; W.at = at; break; } }
  assert.ok(W.id, "找得到在館裡的旅客");
  return W;
}
function bj(W, pid, uid) {
  const t = W.G.casTNew({ pid, now: W.at }); W.G.casTSit(t, uid, "館友" + uid); W.wallets[uid].tablePid = pid; W.tables.push(t);
  return t;
}
function hd(W, pid, uid) {
  const t = W.G.casHNew({ pid, lv: 0, now: W.at }); W.tables.push(t);
  assert.ok(W.G.casHBuyin(t, uid, "館友" + uid, W.G.casHBuyLimits(t).max, W.wallets[uid], W.ctx, W.at).ok);
  return t;
}
const seat = (t, id) => t.seats["n~" + id] || t.seats["npc:" + id];
// 世界上的錢：莊家帳＋錢包＋館友在桌上的籌碼和下了的注（旅客在桌上的錢本來就記在莊家帳裡）
const money = W => { const G = W.G, on = W.tables.reduce((a, t) => a + Object.values(t.seats).reduce((x, s) => x + (s.npc ? 0 : s.stack !== undefined ? s.stack + s.put : s.out == null ? s.bet : 0), 0), 0); const sn = G.casBookSnap(Object.values(W.wallets), W.house, on, DAY); return G.casBookTotal(sn) - G.casBookMinted(sn) + G.casBookBurned(sn); };
// 邀到答應為止（清冷卻、次數再擲；不管機率）
function invite(W, t, uid, at) {
  const G = W.G;
  for (let k = 0; k < 40; k++) {
    G.npcCasFix(W.house, DAY); W.house.npcCas.cool = {}; if (W.house.npcCas.by[W.id]) W.house.npcCas.by[W.id].n = 0;
    const r = (t.game === "holdem" ? G.casHNpcInvite : G.casTNpcInvite)(t, W.ctx, uid, W.id, at);
    if (!r.ok || r.accepted) return r;
  }
  throw new Error("一直被拒絕");
}
const adv = (W, t, at) => (t.game === "holdem" ? W.G.casHAdvance : W.G.casTAdvance)(t, W.ctx, at);
const same = (a, b, m) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), m);
const chairs = W => W.tables.filter(t => seat(t, W.id)).length;
const why = (W, t, uid, at) => ((t.game === "holdem" ? W.G.casHNpcOff : W.G.casTNpcOff)(W.ctx, at, uid, t).find(x => x.id === W.id) || {}).why;

// 21 點桌上坐著他、館友 a 下注發牌中（牌局在打）
function playingBj(W) {
  const t = bj(W, "p1", "a");
  assert.ok(invite(W, t, "a", W.at).accepted);
  W.G.casTBet(t, "a", "100", { san: 99, bonusPct: 0 }, W.ctx, W.at + S);
  for (let k = 0; k < 5 && t.phase === "bet"; k++) adv(W, t, t.deadline);
  assert.strictEqual(t.phase, "play", "在打");
  return t;
}
function finishBj(W, t) { for (let k = 0; k < 20 && t.phase === "play"; k++) adv(W, t, t.deadline); for (let k = 0; k < 5 && seat(t, W.id); k++) adv(W, t, t.deadline == null ? W.at : t.deadline); }

T("21 點打到一半被德州桌約：這手打完、錢結清才走，再坐進德州；一路只有一個位子、錢不多不少", W => {
  W = mk(W); const G = W.G, b = playingBj(W), h = hd(W, "p2", "b"), at = b.deadline - 5 * S, was = money(W);
  const who = G.casHNpcWho(W.ctx, at, "b", h, true).find(x => x.id === W.id);
  assert.ok(who && who.from === "bj", "名單上寫他在哪一種桌");
  const r = invite(W, h, "b", at);
  assert.ok(r.accepted && r.coming); assert.ok(!seat(h, W.id), "還沒走過來"); same(h.coming.map(x => x.id), [W.id]);
  assert.strictEqual(money(W), was, "約好的時候錢不動");
  adv(W, b, at); assert.ok(seat(b, W.id), "打到一半不走"); assert.strictEqual(seat(b, W.id).npc.going, "德州");
  adv(W, h, at); assert.ok(!seat(h, W.id), "原桌沒放人，新桌不收"); assert.strictEqual(chairs(W), 1);
  finishBj(W, b); assert.ok(!seat(b, W.id), "打完走了"); assert.strictEqual(chairs(W), 0);
  adv(W, h, at + 30 * S); assert.ok(seat(h, W.id), "坐進德州"); assert.strictEqual(chairs(W), 1);
  assert.ok(!W.house.npcCas.wait[W.id]); assert.strictEqual(W.house.npcCas.at[W.id].pid, "p2"); assert.ok(!h.coming);
  assert.strictEqual(money(W), was, "走過去以後館友和莊家合起來沒變");
});
T("德州被 21 點桌約：牌打著先不走，打完籌碼退回存款，再坐進 21 點", W => {
  W = mk(W); const G = W.G, h = hd(W, "p1", "a");
  G.casHBuyin(h, "c", "館友c", G.casHBuyLimits(h).max, W.wallets.c, W.ctx, W.at);
  assert.ok(invite(W, h, "a", W.at).accepted);
  if (h.phase !== "play") G.casHStart(h, W.ctx, W.at);
  assert.strictEqual(h.phase, "play");
  const b = bj(W, "p2", "b"), was = money(W);
  const r = invite(W, b, "b", W.at + S);
  assert.ok(r.accepted && r.coming, r.reason);
  adv(W, h, W.at + 2 * S); assert.ok(seat(h, W.id), "打到一半不走");
  let now = W.at + 2 * S, stack = 0, world = 0;
  for (let k = 0; k < 30 && seat(h, W.id); k++) { now = Math.max(now + S, h.deadline || now); if (seat(h, W.id)) { stack = seat(h, W.id).stack; world = W.house.world; } adv(W, h, now); }
  assert.ok(!seat(h, W.id), "走了"); assert.strictEqual(money(W), was);
  assert.ok(stack > 0 && W.house.world - world >= stack, "德州籌碼照離桌退回");
  adv(W, b, now + S);
  assert.ok(seat(b, W.id), "坐進 21 點"); assert.strictEqual(chairs(W), 1);
  assert.strictEqual(money(W), was);
});
T("原桌閒著：下一次推一下就放人、馬上過來；剛換過 5 分鐘內不能再約", W => {
  W = mk(W); const G = W.G, b = bj(W, "p1", "a"), h = hd(W, "p2", "b");
  assert.ok(invite(W, b, "a", W.at).accepted);
  assert.ok(invite(W, h, "b", W.at + S).coming);
  same(G.npcMvTouch(W.house, W.at + S, "p2", "holdem"), [{ pid: "p1", g: "bj" }]);
  adv(W, b, W.at + 2 * S); assert.ok(!seat(b, W.id));
  same(G.npcMvTouch(W.house, W.at + 2 * S, "p1", "bj"), [{ pid: "p2", g: "holdem" }]);
  adv(W, h, W.at + 2 * S); assert.ok(seat(h, W.id));
  assert.strictEqual(why(W, b, "a", W.at + 3 * S), "剛換過桌，5 分鐘後再邀");
  assert.strictEqual(invite(W, b, "a", W.at + 3 * S).ok, false);
  assert.strictEqual(why(W, b, "a", W.at + G.NUM.casino.npcCas.move.restMs + 3 * S), undefined);
});
T("一次只有一桌能等他：第二桌看到有人約他了，邀不成", W => {
  W = mk(W); const b = playingBj(W), h = hd(W, "p2", "b"), c = bj(W, "p3", "c"), at = b.deadline - 5 * S;
  assert.ok(invite(W, h, "b", at).coming);
  assert.strictEqual(why(W, c, "c", at), "有人約他了");
  same(invite(W, c, "c", at), { ok: false, reason: "有人約他了" });
  assert.strictEqual(W.house.npcCas.wait[W.id].to, "p2");
});
T("走過來問的和原本的名單，不會把人從別桌拉走", W => {
  W = mk(W); const G = W.G; playingBj(W); const h = hd(W, "p2", "b");
  assert.ok(!G.casHNpcWho(W.ctx, W.at, null, h).some(x => x.id === W.id));
  assert.ok(!G.casTNpcWho(W.ctx, W.at, "c", bj(W, "p3", "c")).some(x => x.id === W.id));
});
T("取消：約的人自己收回／約的人走了／等超過 3 分鐘／新桌收掉。原桌的人照舊坐著、錢不動", W => {
  for (const how of ["cancel", "leave", "late", "close"]) {
    const X = mk(load()), G = X.G, b = playingBj(X), h = hd(X, "p2", "b"), at = b.deadline - 5 * S;
    assert.ok(invite(X, h, "b", at).coming);
    const was = money(X), t1 = at + S;
    if (how === "cancel") { assert.strictEqual(G.casHNpcCancel(h, X.ctx, "a", X.id, t1).ok, false, "別人不能取消"); assert.ok(G.casHNpcCancel(h, X.ctx, "b", X.id, t1).ok); }
    if (how === "leave") G.casHLeave(h, "b", X.ctx, t1);
    if (how === "late") adv(X, h, at + G.NUM.casino.npcCas.move.waitMs + S);
    if (how === "close") G.casHClose(h, X.ctx, t1);
    assert.ok(!G.npcMvWait(X.house, X.id, how === "late" ? at + G.NUM.casino.npcCas.move.waitMs + S : t1), how);
    assert.ok(!(h.coming || []).length, how + "：畫面上的字拿掉");
    assert.ok(seat(b, X.id), how); assert.strictEqual(chairs(X), 1, how); assert.strictEqual(money(X), was, how);
    adv(X, b, t1); assert.ok(seat(b, X.id) && !seat(b, X.id).npc.going, how + "：原桌不再寫他要走");
  }
});
T("新桌滿了：人到的時候坐不下就取消，回到誰都能邀、錢不多不少", W => {
  W = mk(W); const G = W.G, b = bj(W, "p1", "a"), h = hd(W, "p2", "b");
  assert.ok(invite(W, b, "a", W.at).accepted); assert.ok(invite(W, h, "b", W.at + S).coming);
  adv(W, b, W.at + 2 * S);
  const was = money(W);
  G.NUM.casino.holdem.seats = 1; adv(W, h, W.at + 3 * S);
  assert.ok(!seat(h, W.id)); assert.ok(!W.house.npcCas.wait[W.id]); assert.strictEqual(chairs(W), 0); assert.strictEqual(money(W), was);
  assert.ok(G.casTNpcWho(W.ctx, W.at + 4 * S, "c", bj(W, "p3", "c")).some(x => x.id === W.id), "誰都能邀");
});
T("放了人、新桌一直沒來收（中間斷掉）：過期就清掉，人回到誰都能邀，錢不多不少", W => {
  W = mk(W); const G = W.G, b = bj(W, "p1", "a"), h = hd(W, "p2", "b");
  assert.ok(invite(W, b, "a", W.at).accepted); assert.ok(invite(W, h, "b", W.at + S).coming);
  const was = money(W);
  adv(W, b, W.at + 2 * S); assert.strictEqual(chairs(W), 0); assert.strictEqual(money(W), was);
  const c = bj(W, "p3", "c"), late = W.at + G.NUM.casino.npcCas.move.waitMs + 2 * S;
  assert.ok(!G.casTNpcWho(W.ctx, W.at + 3 * S, "c", c).some(x => x.id === W.id), "還在等的時候別桌拿不走");
  assert.ok(G.casTNpcWho(W.ctx, late, "c", c).some(x => x.id === W.id), "過期了誰都能邀");
  assert.ok(!W.house.npcCas.wait[W.id]); assert.ok(!W.house.npcCas.at[W.id]); assert.strictEqual(money(W), was);
});
T("原桌早就沒有他的椅子、記號還在：原桌推一下就清掉，新桌收得到", W => {
  W = mk(W); const G = W.G, b = bj(W, "p1", "a"), h = hd(W, "p2", "b");
  G.npcCasFix(W.house, DAY); W.house.npcCas.at[W.id] = { pid: "p1", host: "a", since: W.at, until: W.at - MIN, g: "bj" };
  assert.ok(invite(W, h, "b", W.at).coming);
  assert.ok(adv(W, b, W.at + S), "有改到，要寫回去"); assert.ok(!W.house.npcCas.at[W.id]);
  adv(W, h, W.at + 2 * S); assert.ok(seat(h, W.id));
});

T("等超過 3 分鐘：新桌說壹句再收掉（21 點、德州都要）", W0 => {
  for (const g of ["bj", "holdem"]) {
    const W = mk(load()), G = W.G, from = g === "bj" ? hd(W, "p1", "a") : bj(W, "p1", "a"), to = g === "bj" ? bj(W, "p2", "b") : hd(W, "p2", "b");
    assert.ok(invite(W, from, "a", W.at).accepted);
    assert.ok(invite(W, to, "b", W.at + S).coming, g);
    W.ctx.says.length = 0; const late = W.at + S + G.NUM.casino.npcCas.move.waitMs + S;
    if (g === "bj") G.casTNpcMove ? G.casTNpcMove(to, W.ctx, late) : adv(W, to, late); else adv(W, to, late);
    const text = JSON.stringify(g === "bj" ? W.ctx.says : to.talk || []);
    assert.ok(/打太久/.test(text), g + text); assert.ok(!to.coming, g);
  }
});
// ---------- 審查抓到的（過期的記號、行程、補錢、取消） ----------
const at = (W, o) => { W.G.npcCasFix(W.house, DAY); W.house.npcCas.at[W.id] = Object.assign({ pid: "old", host: "a", since: W.at - 100 * MIN, until: W.at - 200 * MIN }, o); };
const listed = (W, t, uid, when) => (t.game === "holdem" ? W.G.casHNpcWho : W.G.casTNpcWho)(W.ctx, when, uid, t, true).some(x => x.id === W.id);
T("過期的賽馬記號當沒有：直接邀得到、馬上坐下", W0 => {
  for (const g of ["race"]) {
    const W = mk(load()), G = W.G, h = bj(W, "p2", "b"); at(W, { pid: g === "race" ? "race" : "old", g });
    assert.strictEqual(G.npcMvWhere(W.house, W.id, W.at, "p2", "bj"), "free", g);
    assert.ok(listed(W, h, "b", W.at), g);
    const r = invite(W, h, "b", W.at); assert.ok(r.accepted && !r.coming && seat(h, W.id), g + JSON.stringify(r));
  }
});
T("過期但德州桌還留著籌碼：邀得到、走過來問的名單也有；原桌先退錢才坐下，錢不多不少", W => {
  W = mk(W); const G = W.G, old = hd(W, "p1", "a"), b = bj(W, "p2", "b");
  assert.ok(invite(W, old, "a", W.at).accepted);
  W.house.npcCas.at[W.id].until = W.at - 200 * MIN; const was = money(W);
  assert.ok(G.casTNpcWho(W.ctx, W.at, "b", b).some(x => x.id === W.id), "不帶 move（走過來問）也有他");
  const r = invite(W, b, "b", W.at); assert.ok(r.accepted && r.coming, JSON.stringify(r)); assert.ok(!seat(b, W.id), "原桌沒退錢不坐");
  adv(W, old, W.at + S); for (let k = 0; k < 20 && seat(old, W.id); k++) adv(W, old, old.deadline || W.at + S);
  assert.ok(!seat(old, W.id), "原桌放人"); adv(W, b, W.at + 2 * S);
  assert.ok(seat(b, W.id)); assert.strictEqual(chairs(W), 1); assert.strictEqual(money(W), was);
});
T("今天沒行程的旅客，記號還在別桌也不列、邀不動", W => {
  W = mk(W); const G = W.G, b = bj(W, "p1", "a"), h = hd(W, "p2", "b");
  assert.ok(invite(W, b, "a", W.at).accepted); assert.ok(listed(W, h, "b", W.at));
  const night = G.npcDayStartMs(DAY) + 30 * MIN; W.house.npcCas.at[W.id].until = night + 60 * MIN; // 換日剛過、人還沒進館
  assert.ok(!listed(W, h, "b", night));
  const r = G.casHNpcInvite(h, W.ctx, "b", W.id, night); assert.ok(!r.ok, JSON.stringify(r));
});
T("常客沒錢時走過來：先補錢再看坐不坐得起（21 點）", W => {
  W = mk(W); const G = W.G, from = hd(W, "p1", "a"), to = bj(W, "p2", "b");
  assert.ok(invite(W, from, "a", W.at).accepted); assert.ok(invite(W, to, "b", W.at + S).coming);
  // 換掉沙盒裡那兩支（G 只能讀）：沒補錢之前身上是 0，補了才坐得起
  const g = G.npcCasSpare.constructor("return this")(); let topped = false;
  g.npcCasSpare = () => (topped ? 1e9 : 0); g.npcCasTopNews = () => { topped = true; return false; };
  adv(W, from, W.at + 2 * S); for (let k = 0; k < 20 && seat(from, W.id); k++) adv(W, from, from.deadline || W.at + 2 * S);
  adv(W, to, W.at + 3 * S);
  assert.ok(seat(to, W.id), JSON.stringify(W.ctx.says));
});
T("取消以後原桌要再推一下，「打完去哪」拿掉", W => {
  W = mk(W); const G = W.G, b = playingBj(W), h = hd(W, "p2", "b"), when = b.deadline - 5 * S;
  assert.ok(invite(W, h, "b", when).coming); adv(W, b, when); assert.strictEqual(seat(b, W.id).npc.going, "德州");
  assert.ok(G.casHNpcCancel(h, W.ctx, "b", W.id, when).ok);
  assert.ok((W.ctx.mvAlso || []).some(x => x.pid === "p1" && x.g === "bj"), JSON.stringify(W.ctx.mvAlso));
  adv(W, b, when + S); assert.ok(!seat(b, W.id).npc.going); assert.ok(seat(b, W.id), "人還坐著");
});
T("21 點桌上坐著、記號過期了（館友一直不下注）：別桌邀走要原桌先放人，兩張椅子不會都有他", W => {
  W = mk(W); const b = bj(W, "p1", "a"), h = hd(W, "p2", "b");
  assert.ok(invite(W, b, "a", W.at).accepted); W.house.npcCas.at[W.id].until = W.at - 200 * MIN; const was = money(W);
  const r = invite(W, h, "b", W.at); assert.ok(r.accepted && r.coming, JSON.stringify(r)); assert.strictEqual(chairs(W), 1);
  adv(W, b, W.at + S); assert.ok(!seat(b, W.id), "原桌放人"); adv(W, h, W.at + 2 * S);
  assert.ok(seat(h, W.id)); assert.strictEqual(chairs(W), 1); assert.strictEqual(money(W), was);
});
T("舊記號沒寫哪種桌：記號還沒過期時不清（他可能坐在同壹隊的另壹種桌）；過期了照樣清、邀得過來", W0 => {
  for (const [make, other] of [[bj, hd], [hd, bj]]) {
    const W = mk(load()), sits = make(W, "p1", "a"), twin = other(W, "p1", "a"), to = make(W, "p2", "b");
    W.G.npcCasFix(W.house, DAY); W.house.npcCas.at[W.id] = { pid: "p1", host: "a", since: W.at, until: W.at + 20 * MIN };
    assert.ok(invite(W, to, "b", W.at).coming); adv(W, twin, W.at + S);
    assert.ok(W.house.npcCas.at[W.id], "另壹種桌推進，記號要留著"); assert.ok(!seat(to, W.id) && sits);
    const later = W.at + 31 * MIN; // 過期以後
    invite(W, to, "b", later); adv(W, twin, later + S); adv(W, to, later + 2 * S);
    assert.ok(seat(to, W.id), "過期的邀得過來"); assert.strictEqual(chairs(W), 1);
  }
});
// ---------- 賽馬那桌（全館一場） ----------
// 先開好這一場、關掉「沒有旅客就自己來一兩位」：W.at 那一刻是看馬步，要靠邀的那位才站在跑道邊
function race(W) {
  W.ctx.rnd = W.G.mulberry32(11);
  const st = W.G.casRaceRoomNew(); W.G.casRaceRoomAdvance(st, W.ctx, W.at - 1); st.autoRace = st.race;
  return st;
}
const rstep = (W, st, uid, d, at) => W.G.casRaceRoomStep(st, W.ctx, uid, uid, d, at);
function rinvite(W, st, uid, at) {
  for (let k = 0; k < 40; k++) {
    W.G.npcCasFix(W.house, DAY); W.house.npcCas.cool = {}; if (W.house.npcCas.by[W.id]) W.house.npcCas.by[W.id].n = 0;
    const r = rstep(W, st, uid, { act: "npcInvite", id: W.id }, at);
    if (!r.ok || r.invite.accepted) return r;
  }
  throw new Error("一直被拒絕");
}
T("跑道邊的旅客被 21 點桌約：押的那注沒結算先不走；結算完走，新桌收，只有一個位子", W => {
  W = mk(W); const G = W.G, st = race(W);
  assert.ok(rinvite(W, st, "a", W.at).invite.accepted); assert.ok(st.npcs[W.id]); assert.strictEqual(W.house.npcCas.at[W.id].g, "race");
  const b = bj(W, "p2", "b"), r = invite(W, b, "b", W.at); assert.ok(r.accepted && r.coming, JSON.stringify(r));
  st.bets.push({ uid: "npc:" + W.id, name: "x", npc: true, k: "first", p: 0, amt: 1, m: 2 }); st.settled = false;
  G.casRaceNpcMove(st, W.ctx, W.at + S, ["a"]); assert.ok(st.npcs[W.id], "押著不走");
  adv(W, b, W.at + S); assert.ok(!seat(b, W.id));
  st.settled = true; G.casRaceNpcMove(st, W.ctx, W.at + 2 * S, ["a"]); assert.ok(!st.npcs[W.id]);
  adv(W, b, W.at + 3 * S); assert.ok(seat(b, W.id)); assert.strictEqual(chairs(W), 1);
});
T("21 點桌上的旅客被賽馬邀：打完那手才走，跑道邊下一次動作收人，錢不多不少", W => {
  W = mk(W); const b = playingBj(W), st = race(W), at = b.deadline - 5 * S, was = money(W);
  const r = rinvite(W, st, "b", at); assert.ok(r.invite.accepted && r.invite.coming, JSON.stringify(r));
  same(st.coming.map(x => x.id), [W.id]); assert.ok(!st.npcs[W.id]);
  finishBj(W, b); assert.ok(!seat(b, W.id));
  rstep(W, st, "b", { act: "tick" }, at + 2 * S);
  assert.ok(st.npcs[W.id], "站到跑道邊"); assert.ok(!st.coming); assert.strictEqual(W.house.npcCas.at[W.id].pid, "race");
  assert.ok(!W.house.npcCas.wait[W.id]); assert.strictEqual(money(W), was);
});
T("沒人邀自己來的旅客，不帶走別桌約好的", W => {
  W = mk(W); const G = W.G, st = race(W);
  for (const v of G.npcCasInvitable(W.house, DAY, W.at, SEC, LIST, null)) G.npcMvBook(W.house, DAY, v.id, W.at, "p9", "bj", "c");
  for (let k = 0; k < 6; k++) { st.autoRace = null; G.casRaceNpcDrop(st, W.ctx, W.at); }
  same(Object.keys(st.npcs), []);
});
T("賽馬這邊取消、約人的走了：約定收掉，原桌「打完去哪」拿掉", W => {
  W = mk(W); const b = playingBj(W), st = race(W), at = b.deadline - 5 * S;
  assert.ok(rinvite(W, st, "b", at).invite.coming); adv(W, b, at); assert.strictEqual(seat(b, W.id).npc.going, "賽馬");
  assert.ok(rstep(W, st, "b", { act: "npcCancel", npc: W.id }, at).ok); assert.ok(!W.house.npcCas.wait[W.id]); assert.ok(!st.coming);
  assert.ok((W.ctx.mvAlso || []).some(x => x.pid === "p1" && x.g === "bj"));
  assert.ok(rinvite(W, st, "b", at + S).invite.coming); rstep(W, st, "b", { act: "leave" }, at + 2 * S);
  assert.ok(!W.house.npcCas.wait[W.id]); assert.ok(!st.coming);
});
T("賽馬頁直接關掉分頁、房裡沒有人了：別桌邀得走，不用等記號過期", W => {
  W = mk(W); const st = race(W), h = bj(W, "p2", "b");
  assert.ok(rinvite(W, st, "a", W.at).invite.accepted); const at = W.at + 3 * MIN; // a 沒按離開就不見了
  const r = invite(W, h, "b", at); assert.ok(r.accepted && r.coming, JSON.stringify(r));
  W.G.casRaceRoomAdvance(st, W.ctx, at); assert.ok(!st.npcs[W.id], "跑道邊放人"); // 伺服器同一個請求裡推賽馬那邊
  adv(W, h, at + S); assert.ok(seat(h, W.id)); assert.strictEqual(chairs(W), 1);
});
T("約到跑道邊沒站成（滿了、超時）要說壹聲；沒押就被約走的，加油紀錄拿掉", W0 => {
  for (const why of ["full", "late", "left"]) {
    const W = mk(load()), G = W.G, st = race(W), h = bj(W, "p2", "b");
    if (why === "left") {
      assert.ok(rinvite(W, st, "a", W.at).invite.accepted); st.votes["npc:" + W.id] = { p: 1, npc: true, name: "x" };
      assert.ok(invite(W, h, "b", W.at + S).coming); G.casRaceNpcMove(st, W.ctx, W.at + 2 * S, ["a"]);
      assert.ok(!st.npcs[W.id] && !st.votes["npc:" + W.id], "名單上不留他"); continue;
    }
    assert.ok(invite(W, h, "b", W.at).accepted && seat(h, W.id)); // 先坐在 21 點
    const r = rinvite(W, st, "a", W.at + S); assert.ok(r.invite.coming, JSON.stringify(r));
    G.casRaceNpcMove(st, W.ctx, W.at + 2 * S, ["a"]); assert.ok(st.coming, "寫著要過來");
    if (why === "full") { adv(W, h, W.at + 3 * S); G.NUM.casino.race.watchers = 0; G.casRaceNpcMove(st, W.ctx, W.at + 4 * S, ["a"]); }
    else G.casRaceNpcMove(st, W.ctx, W.at + 30 * MIN, ["a"]);
    const last = st.say[st.say.length - 1] || {};
    assert.strictEqual(last.text, why === "full" ? "坐滿了啊，下次吧。" : "我那手打太久了，下次吧。", why + JSON.stringify(st.say));
  }
});
// ---------- 名單走伺服器那一層；館友坐滿 ----------
T("伺服器給的名單：在別桌的也邀得到；可邀＋灰色合起來包含他", W0 => {
  for (const [make, other, fn] of [[bj, hd, "casHNpcList"], [hd, bj, "casTNpcList"]]) {
    const W = mk(load()), a = make(W, "p1", "a"), b = other(W, "p2", "b");
    assert.ok(invite(W, a, "a", W.at).accepted);
    const l = W.G[fn](W.ctx, W.at, "b", b);
    assert.ok(l.who.some(x => x.id === W.id && x.from !== undefined), fn + " " + JSON.stringify(l.who.map(x => x.id)));
    assert.ok(!l.off.some(x => x.id === W.id));
  }
  for (const [f, fn] of [["table", "casTNpcList"], ["holdem", "casHNpcList"]]) assert.ok(new RegExp('case "npcWho":[^\\n]*\\.\\.\\.' + fn + "\\(").test(fs.readFileSync(path.join(__dirname, "..", "..", "functions", "casino", f + ".js"), "utf8")), "functions/casino/" + f + ".js 的 npcWho 要用 " + fn);
});
function guests(W, t, n) { // 再坐進 n 位館友（真的走坐下那條路）
  for (let k = 0; k < n; k++) {
    const id = "g" + k; W.wallets[id] = W.G.casWalletFix(W.G.casWalletNew(), DAY); W.wallets[id].chips = 5000000;
    const r = t.game === "holdem" ? W.G.casHBuyin(t, id, id, W.G.casHBuyLimits(t).max, W.wallets[id], W.ctx, W.at) : W.G.casTSit(t, id, id, W.ctx, W.at);
    assert.ok(r.ok, JSON.stringify(r));
  }
}
T("約好以後館友把位子坐滿：當場取消，旅客留在原桌；已經離開原桌的可以再邀，錢不多不少", W0 => {
  for (const [from, to] of [[bj, hd], [hd, bj]]) for (const left of [false, true]) {
    const W = mk(load()), C = W.G.NUM.casino; C.seats = C.holdem.seats = 3;
    const a = from(W, "p1", "a"), b = to(W, "p2", "b");
    assert.ok(invite(W, a, "a", W.at).accepted); assert.ok(invite(W, b, "b", W.at).coming);
    if (left) { for (let k = 0; k < 20 && seat(a, W.id); k++) adv(W, a, a.deadline || W.at + S); assert.ok(!seat(a, W.id)); }
    const tag = (b.game === "holdem" ? "德州" : "21 點") + left;
    guests(W, b, 1); assert.ok(W.house.npcCas.wait[W.id], tag + "：還有一個位子，照約");
    { const id = "z"; W.wallets[id] = W.G.casWalletFix(W.G.casWalletNew(), DAY); W.wallets[id].chips = 5000000; const r = b.game === "holdem" ? W.G.casHBuyin(b, id, id, W.G.casHBuyLimits(b).max, W.wallets[id], W.ctx, W.at) : W.G.casTSit(b, id, id, W.ctx, W.at); assert.ok(r.ok, JSON.stringify(r)); }
    assert.ok(!W.house.npcCas.wait[W.id], tag + "：坐滿就取消"); assert.ok(!b.coming, tag);
    assert.ok((W.ctx.mvAlso || []).some(x => x.pid === "p1"), tag + "：原桌要再推一下");
    adv(W, a, W.at + 2 * S); assert.strictEqual(!!seat(a, W.id), !left, tag); assert.ok(!seat(b, W.id), tag);
    if (seat(a, W.id)) assert.ok(!seat(a, W.id).npc.going, tag + "：「打完去哪」拿掉");
    const c = to(W, "p3", "c"), r = invite(W, c, "c", W.at + 3 * S); assert.ok(r.accepted, tag + " " + JSON.stringify(r));
  }
});
console.log(`邀別桌的旅客：${pass} 過，${fail} 沒過`);
process.exit(fail ? 1 : 0);
