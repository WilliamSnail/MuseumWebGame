// 佩佩賽跑全館那一場（決定 0265，shared/casino/race_room.js、race_npc.js）：node test/casino/race_room.test.cjs（npm test 也會跑）
// 換場、凍結、押的時間過了才有結果、結算只一次、帳守恆、重送只算一次、扣抱枕、旅客來押和走掉、限額先留起來。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
const G = load({ __realMoney: true }), NUM = G.NUM, C = NUM.casino.race;
let pass = 0, fail = 0;
const tests = [];
const T = (name, fn) => tests.push([name, fn]);
const plain = x => JSON.parse(JSON.stringify(x));
const DAY = "2026-12-28", BASE = Math.ceil(Date.parse(DAY + "T12:00:00+08:00") / 80000) * 80000;
const at = (n, sec) => BASE + n * 80000 + sec * 1000;
const lcg = seed => () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const NPCS = ["v-jie", "v-wei", "v-bin", "v-weima"].map(id => require("../../content/npc/" + id + ".json"));
function world(o = {}) {
  const house = G.casHouseFix(null, DAY).house; house.bankroll = 1e9;
  const wallets = {};
  for (const uid of ["a", "b", "c"]) { wallets[uid] = G.casWalletFix(null, DAY); wallets[uid].chips = 100000; }
  const ctx = { wallets, house, day: DAY, secret: "test", npcList: o.npcs || [], counters: null, rnd: lcg(o.seed || 7), save: o.save || null, saveDirty: false };
  const state = G.casRaceRoomNew();
  return { state, ctx, go: (uid, d, now) => G.casRaceRoomStep(state, ctx, uid, uid, d, now) };
}
const make = world;
const money = w => Object.values(w.ctx.wallets).reduce((a, x) => a + x.chips, 0) + w.ctx.house.bankroll + w.ctx.house.world + G.casRaceInplay(w.state);

T("一場走完：加油、押、結算，錢守恆；下一場是公開過的那一場", () => {
  const w = make(), before = money(w);
  assert.ok(w.go("a", { act: "cheer", race: BASE / 80000, p: 2 }, at(0, 1)).ok);
  assert.ok(w.go("b", { act: "cheer", race: BASE / 80000, p: 2 }, at(0, 2)).ok);
  const next = plain(w.state.next);
  let v = G.casRaceRoomView(w.state, w.ctx.house, DAY, at(0, 3));
  assert.strictEqual(v.step, "cheer"); assert.strictEqual(v.odds, null); assert.strictEqual(v.run, null); assert.strictEqual(v.up, null); assert.strictEqual(v.cheered[2], 4);
  w.go("a", { act: "tick" }, at(0, 21));
  assert.ok(w.state.frozen); assert.strictEqual(w.state.run, null, "押的時間還沒過，還沒有結果"); assert.strictEqual(w.state.up, 2);
  assert.strictEqual(w.go("a", { act: "cheer", race: w.state.race, p: 1 }, at(0, 22)).ok, false, "凍結以後不能改");
  const p = w.state.odds.two.findIndex(m => m > 0);
  assert.ok(w.go("a", { act: "bet", race: w.state.race, k: "two", p, amt: 5000 }, at(0, 23)).ok);
  assert.ok(w.go("b", { act: "bet", race: w.state.race, k: "first", p: w.state.odds.first.findIndex(m => m > 0), amt: 3000 }, at(0, 24)).ok);
  assert.strictEqual(w.ctx.wallets.a.chips, 95000); assert.strictEqual(money(w), before);
  v = G.casRaceRoomView(w.state, w.ctx.house, DAY, at(0, 25));
  assert.strictEqual(v.run, null); assert.ok(v.who.every(x => x.bets.length === 0 && x.net === null));
  w.go("c", { act: "tick" }, at(0, 41));
  v = G.casRaceRoomView(w.state, w.ctx.house, DAY, at(0, 41));
  assert.ok(v.run && v.run.order.length === 5); assert.strictEqual(v.run.start, at(0, 43)); assert.strictEqual(w.ctx.wallets.a.chips, 95000, "第 3 步還不進錢包");
  assert.ok(v.pepe.every(x => x.last.length === 0));
  w.go("c", { act: "tick" }, at(0, 66));
  assert.strictEqual(money(w), before); assert.strictEqual(G.casRaceInplay(w.state), 0);
  const chips = w.ctx.wallets.a.chips;
  w.go("c", { act: "tick" }, at(0, 70)); assert.strictEqual(w.ctx.wallets.a.chips, chips, "只結一次");
  v = G.casRaceRoomView(w.state, w.ctx.house, DAY, at(0, 70));
  assert.strictEqual(v.who.find(x => x.uid === "a").net, chips - 100000);
  assert.strictEqual(w.ctx.wallets.a.raceFan.n[2], 1); assert.ok(v.pepe.every(x => x.last.length === 1));
  w.go("c", { act: "tick" }, at(1, 1));
  assert.deepStrictEqual(plain(w.state.cond), next); assert.strictEqual(w.state.bets.length, 0);
});
T("押完沒人在看：下一個人碰到先結掉舊的；注先從莊家今天的額度留起來", () => {
  const w = make({ seed: 3 }), before = money(w);
  w.go("a", { act: "look" }, at(0, 1)); w.go("a", { act: "tick" }, at(0, 21));
  const p = w.state.odds.two.findIndex(m => m > 0);
  assert.ok(w.go("a", { act: "bet", race: w.state.race, k: "two", p, amt: 10000 }, at(0, 22)).ok);
  assert.ok(w.ctx.house.hold.n > 0 && w.ctx.house.hold.day === DAY); assert.strictEqual(G.casRaceInplay(w.state), 10000);
  w.go("b", { act: "look" }, at(5, 1));
  assert.strictEqual(G.casRaceInplay(w.state), 0); assert.strictEqual(w.ctx.house.hold, null); assert.strictEqual(money(w), before);
});
T("時間和場次不對的不收；重送只算一次", () => {
  const w = make(); w.go("a", { act: "look" }, at(0, 1));
  assert.strictEqual(w.go("a", { act: "bet", race: w.state.race, k: "two", p: 0, amt: 1000 }, at(0, 2)).ok, false);
  assert.strictEqual(w.go("a", { act: "cheer", race: w.state.race - 1, p: 0 }, at(0, 3)).ok, false);
  w.go("a", { act: "tick" }, at(0, 21));
  const p = w.state.odds.two.findIndex(m => m > 0), d = { act: "bet", race: w.state.race, k: "two", p, amt: 1000, nonce: "n1" };
  assert.ok(w.go("a", d, at(0, 22)).ok); assert.ok(w.go("a", d, at(0, 23)).ok);
  assert.strictEqual(w.state.bets.length, 1); assert.strictEqual(w.ctx.wallets.a.chips, 99000);
  assert.strictEqual(w.go("a", { act: "bet", race: w.state.race, k: "two", p, amt: 1000 }, at(0, 41)).ok, false, "過了時間不收，不管有沒有人叫 tick");
});
T("抱枕：扣一個放上跑道；沒有的、擺在展台上唯一的那個不能丟；丟不成不扣；重送不扣兩次", () => {
  const key = G.pillowKeyOf({ 尺寸: "標準", 材質: "絨毛", 填充: "軟綿綿" }, null), P = { pillows: { [key]: 2 }, hall: [], weekly: { slots: [] } };
  const w = make({ save: P }), d = { act: "throw", race: BASE / 80000, k: "pillow", p: 1, key, nonce: "x" };
  assert.ok(w.go("a", d, at(0, 1)).ok); assert.ok(w.go("a", d, at(0, 2)).ok);
  assert.strictEqual(P.pillows[key], 1); assert.strictEqual(w.ctx.saveDirty, true); assert.strictEqual(w.state.things.length, 1);
  assert.strictEqual(w.go("b", { act: "throw", race: w.state.race, k: "pillow", p: 1, key }, at(0, 3)).ok, false); assert.strictEqual(P.pillows[key], 1);
  P.hall = [{ kind: "pillow", key }];
  assert.strictEqual(w.go("b", { act: "throw", race: w.state.race, k: "pillow", p: 2, key }, at(0, 4)).ok, false);
  P.hall = [];
  assert.ok(w.go("b", { act: "throw", race: w.state.race, k: "pillow", p: 2, key }, at(0, 5)).ok); assert.ok(!(key in P.pillows), "剩 0 個就拿掉");
  assert.ok(w.go("b", { act: "throw", race: w.state.race, k: "banana", p: 2 }, at(0, 6)).ok);
  w.go("a", { act: "tick" }, at(0, 21));
  assert.ok(w.state.things.every(t => t.at >= C.itemMin));
});
T("旅客：有人看才自己來、幫忙加油、押自己的錢、賠回去；沒人看就走；最多六位", () => {
  let came = 0, bets = 0;
  for (let n = 0; n < 40; n++) {
    const w = make({ npcs: NPCS, seed: n + 1 });
    for (const x of NPCS) G.casRaceNpcSit(w.state, w.ctx, x, "a", at(0, 0));
    const before = money(w);
    for (const s of [1, 5, 21, 25, 41, 66]) w.go("a", { act: "tick" }, at(0, s));
    assert.strictEqual(Object.keys(w.state.votes).length, 4);
    assert.ok(w.state.things.filter(t => t.npc && t.d === 1).length <= C.npcPillows);
    came++; bets += w.state.bets.filter(b => b.npc).length;
    assert.ok(new Set(w.state.bets.map(b => b.uid)).size === w.state.bets.length, "一位一場押一次");
    assert.strictEqual(money(w), before, "守恆");
    w.go("a", { act: "leave" }, at(0, 70)); G.casRaceRoomAdvance(w.state, w.ctx, at(3, 1));
    assert.strictEqual(Object.keys(w.state.npcs).length, 0, "沒人看就走");
    assert.ok(!Object.values((w.ctx.house.npcCas || {}).at || {}).some(x => x.pid === "race"));
  }
  assert.ok(bets >= came * 2, "大多有押：" + bets);
});
T("邀旅客：npcWho 列得出、npcInvite 答應了就站到跑道邊", () => {
  const w = make({ npcs: NPCS, seed: 2 }), now = at(0, 1);
  w.go("a", { act: "look" }, now);
  const list = w.go("a", { act: "npcWho" }, now).list;
  assert.ok(Array.isArray(list));
  for (const x of list) { const r = w.go("a", { act: "npcInvite", id: x.id }, now); assert.ok(r.ok, r.reason); assert.ok(r.invite.line.length > 0); if (r.invite.accepted) assert.ok(w.state.npcs[x.id]); }
  assert.strictEqual(w.go("a", { act: "npcInvite", id: "nobody" }, now).ok, false);
});
T("自己的那一份：最多能押、丟過什麼、抱枕清單", () => {
  const key = G.pillowKeyOf({ 尺寸: "標準", 材質: "絨毛", 填充: "軟綿綿" }, null), P = { pillows: { [key]: 1 } };
  const w = make({ save: P });
  w.go("a", { act: "throw", race: BASE / 80000, k: "banana", p: 0 }, at(0, 1));
  let m = G.casRaceRoomMine(w.state, w.ctx.house, DAY, "a", w.ctx.wallets.a, P, at(0, 2));
  assert.deepStrictEqual(plain(m.threw), { pillow: false, banana: true }); assert.strictEqual(m.pillows.length, 1); assert.ok(m.pillows[0].name); assert.strictEqual(m.max.first[0], 0);
  w.go("a", { act: "tick" }, at(0, 21));
  m = G.casRaceRoomMine(w.state, w.ctx.house, DAY, "a", w.ctx.wallets.a, null, at(0, 22));
  assert.ok(m.max.two.some(x => x > 0)); assert.ok(!("pillows" in m));
});

T("早上五點前押的、過後才結：賠多少算開場那天；旅客放在莊家的注不算進可賠的", () => {
  const five = Date.parse("2026-12-29T05:00:00+08:00"), n = (five - BASE) / 80000 - 1, w = make({ seed: 3 });
  w.go("a", { act: "look" }, at(n, 1)); w.go("a", { act: "tick" }, at(n, 21));
  const p = w.state.odds.two.findIndex(m => m > 0);
  assert.ok(w.go("a", { act: "bet", race: w.state.race, k: "two", p, amt: 10000 }, at(n, 22)).ok);
  w.ctx.day = "2026-12-29"; w.go("a", { act: "look" }, at(n + 3, 1));
  assert.strictEqual(w.state.lost.day, DAY);
  w.ctx.house.bankroll = 1500000; const open = G.casRaceRoomCap(w.state, w.ctx.house, "2026-12-29").hall;
  w.state.settled = false; w.state.bets = [{ uid: "npc:v-jie", npc: true, k: "two", p: 0, amt: 30000, m: 2 }];
  assert.ok(G.casRaceRoomCap(w.state, w.ctx.house, "2026-12-29").hall < open);
});

T("旅客說話：全部最多 6 句、開跑前 2 句、跑的時候 3 句；不重複、14 字內；跑的時候的話照拍子排；接得到話；通用台詞也放得下", () => {
  const S = C.say, kinds = {}; let replies = 0, last = 0;
  for (let n = 0; n < 200; n++) {
    const w = make({ npcs: NPCS, seed: n + 1 });
    for (const x of NPCS) G.casRaceNpcSit(w.state, w.ctx, x, "a", at(n, 0));
    for (const s of [1, 21, 25]) w.go("a", { act: "tick" }, at(n, s));
    assert.strictEqual(G.casRaceRoomView(w.state, w.ctx.house, DAY, at(n, 25)).say.filter(y => y.at !== null).length, 0, "押的時間還沒過，沒有跑的時候的話");
    for (const s of [41, 66]) w.go("a", { act: "tick" }, at(n, s));
    const say = w.state.say;
    last = 0;
    assert.ok(say.length <= S.cap, "全部 " + say.length);
    assert.ok(say.filter(y => y.part === "run").length <= S.run && say.filter(y => y.part === "pre").length <= S.pre);
    assert.strictEqual(new Set(say.map(y => y.text)).size, say.length, "同一句一場一次");
    for (const y of say) { assert.ok([...y.text].length <= 14, y.text); assert.ok(y.n > last, "n 只會變大"); last = y.n; kinds[y.part] = (kinds[y.part] || 0) + 1; }
    const run = say.filter(y => y.part === "run"); assert.deepStrictEqual(plain(run.map(y => y.at)), plain(run.map(y => y.at).sort((a, b) => a - b)));
    if (NPCS.some(x => (x.casino.reply || []).some(r => say.some((y, i) => y.text === r.hear && say[i + 1] && r.say.includes(say[i + 1].text))))) replies++;
  }
  assert.ok(kinds.pre > 100 && kinds.run > 200 && kinds.post > 100, JSON.stringify(kinds));
  assert.ok(replies > 0, "一次都沒接到話");
  for (const [style, group] of Object.entries(G.RACE_LINES)) for (const k of G.RACE_SAY_KINDS) { assert.ok(group[k] && group[k].length >= 2, style + " " + k); group[k].forEach(x => assert.ok([...x].length <= 14, x)); assert.ok(S.p[k] > 0, k); }
});

for (const [name, fn] of tests) { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 6).join("\n    ")); } }
console.log(fail ? `佩佩賽跑那一場：${fail} 項沒過` : `佩佩賽跑那一場：${pass} 項都過`); process.exit(fail ? 1 : 0);
