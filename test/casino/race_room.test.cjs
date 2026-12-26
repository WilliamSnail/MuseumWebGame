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
T("旅客的話照場況挑；不帶條件的句子不講場況", () => {
  const all = [...Object.values(G.RACE_LINES), ...NPCS.map(n => (n.casino && n.casino.race) || {})];
  for (const group of all) for (const [k, list] of Object.entries(group)) {
    const tag = k.split("@")[1]; if (tag !== undefined) { assert.ok(G.RACE_SAY_TAG.test(tag), k); continue; }
    for (const x of list) assert.ok(!/打蠟|地板亮|想睡\S*[那喔了。]|睜不開|跑道好長|彬彬/.test(x), k + " 要加條件：" + x);
  }
  const state = { cond: { L: 36, wax: true, form: [2, 0, 1, 1, 1] }, npcs: { "v-wei": {}, "v-bin": {} }, bets: [], votes: { "npc:v-wei": { p: 0 } } };
  assert.deepStrictEqual(plain(G.casRaceSayTags(state, "v-wei")), ["wax", "long", "sleepy", "mine-sleepy", "with:v-bin"]);
  state.cond = { L: 20, wax: false, form: [1, 1, 1, 1, 1] }; state.npcs = { "v-wei": {} };
  assert.deepStrictEqual(plain(G.casRaceSayTags(state, "v-wei")), ["dry", "short"]);
});
T("場次只往前；押的時間過了不收", () => {
  const w = make(); w.go("a", { act: "look" }, at(1, 1)); w.go("a", { act: "tick" }, at(1, 41));
  const race = w.state.race, frozen = plain([w.state.cond, w.state.run, w.state.things, w.state.bets]), p = w.state.odds.two.findIndex(m => m > 0);
  for (const when of [at(0, 25), at(1, 1), at(1, 25), at(1, 42)]) for (const d of [{ act: "bet", race, k: "two", p, amt: 1000 }, { act: "cheer", race, p: 1 }, { act: "throw", race, k: "banana", p: 1 }]) assert.strictEqual(w.go("a", d, when).ok, false, d.act + " " + when);
  assert.strictEqual(w.state.race, race); assert.deepStrictEqual(plain([w.state.cond, w.state.run, w.state.things, w.state.bets]), frozen);
  w.state.run = null; w.state.settled = true; assert.strictEqual(w.go("a", { act: "bet", race, k: "two", p, amt: 1000 }, at(1, 25)).ok, false, "結算過的不收");
});
T("沒有變化就不寫：同一步裡再 tick 一次，狀態、莊家、錢包一個字都不變", () => {
  const w = make({ npcs: NPCS, seed: 4 });
  for (const x of NPCS) G.casRaceNpcSit(w.state, w.ctx, x, "a", at(0, 0));
  for (const s of [1, 21, 41, 66]) {
    w.go("a", { act: "tick" }, at(0, s));
    const before = JSON.stringify([w.state, w.ctx.house, w.ctx.wallets]);
    w.go("a", { act: "tick" }, at(0, s + 2));
    assert.strictEqual(JSON.stringify([w.state, w.ctx.house, w.ctx.wallets]), before, "第 " + s + " 秒");
  }
});
T("丟抱枕只認抱枕的 key；最後一位館友離開旅客就走；回來看得到上一場的輸贏", () => {
  const key = G.pillowKeyOf({ 尺寸: "標準", 材質: "絨毛", 填充: "軟綿綿" }, null);
  assert.ok(G.casRacePillowKey(key)); assert.ok(G.casRacePillowKey(G.pillowKeyOf({ 尺寸: "標準", 材質: "絨毛", 填充: "軟綿綿" }, "p:" + G.CATS.map(c => G.allOpts(c)[0]).join("|"))));
  for (const bad of ["x", "<b>|絨毛|軟綿綿|", key + "p:<img>", key + "zz", "a".repeat(500), "", null]) assert.ok(!G.casRacePillowKey(bad), String(bad).slice(0, 30));
  const w = make({ npcs: NPCS, save: { pillows: { "<b>壞東西</b>": 3 } } });
  assert.strictEqual(w.go("a", { act: "throw", race: BASE / 80000, k: "pillow", p: 0, key: "<b>壞東西</b>" }, at(0, 1)).ok, false); assert.strictEqual(w.state.things.length, 0);
  for (const x of NPCS) G.casRaceNpcSit(w.state, w.ctx, x, "a", at(0, 1));
  w.go("a", { act: "leave" }, at(0, 2)); assert.strictEqual(Object.keys(w.state.npcs).length, 0);
  w.go("b", { act: "tick" }, at(1, 21));
  const p = w.state.odds.two.findIndex(m => m > 0); assert.ok(w.go("b", { act: "bet", race: w.state.race, k: "two", p, amt: 1000 }, at(1, 22)).ok);
  w.go("a", { act: "look" }, at(3, 1));
  const m = G.casRaceRoomMine(w.state, w.ctx.house, DAY, "b", w.ctx.wallets.b, null, at(3, 2));
  assert.strictEqual(m.lastNet.net, w.ctx.wallets.b.chips - 100000); assert.strictEqual(m.net, null);
});
T("三個館友加四位旅客隨機玩很多場：錢守恆（含桌上的），莊家留起來的跨天就失效", () => {
  const w = make({ npcs: NPCS, seed: 11 }), rnd = lcg(99), pick = n => Math.floor(rnd() * n), before = money(w);
  let bets = 0;
  for (let n = 0; n < 150; n++) for (const s of [1, 8, 22, 30, 39, 43, 67]) {
    const uid = ["a", "b", "c"][pick(3)], race = BASE / 80000 + n, p = pick(5);
    const d = [{ act: "tick" }, { act: "cheer", race, p }, { act: "throw", race, k: "banana", p }, { act: "bet", race, k: rnd() < 0.5 ? "two" : "first", p, amt: 100 + pick(3000) }, { act: "leave" }, { act: "npcInvite", id: NPCS[pick(4)].id }][pick(6)];
    if (rnd() < 0.85) { const r = w.go(uid, d, at(n, s)); if (d.act === "bet" && r.ok) bets++; }
    assert.strictEqual(money(w), before, "第 " + n + " 場第 " + s + " 秒 " + d.act);
  }
  assert.ok(bets > 50, "押太少：" + bets);
  const h = w.ctx.house, left = G.casPayLeft(Object.assign({}, h, { hold: null }), DAY);
  h.hold = { day: DAY, n: 12345 };
  assert.strictEqual(G.casPayLeft(h, DAY), Math.max(0, left - 12345), "別的遊戲少掉留起來的");
  assert.strictEqual(G.casPayLeft(h, "2027-01-05"), G.casPayLeft(Object.assign({}, h, { hold: null }), "2027-01-05"), "隔天失效");
});

T("舊時間算出來的畫面不推：押的最後一刻、這一場的最後一刻，晚到都蓋不掉新的", () => {
  for (const [late, fresh] of [[39.99, 40.01], [79.99, 80.01]]) {
    const w = make({ seed: 5 });
    w.go("a", { act: "look" }, at(0, 1)); w.go("a", { act: "tick" }, at(0, 21));
    if (late > 40) w.go("a", { act: "tick" }, at(0, 66));
    w.go("a", { act: "tick" }, at(0, fresh));
    w.state.rev = 7;
    const now = G.casRaceRoomView(w.state, w.ctx.house, DAY, at(0, fresh)), cur = { r: 7, j: JSON.stringify(now) };
    for (const d of [{ act: "look" }, { act: "bet", race: BASE / 80000, k: "two", p: 0, amt: 1000 }]) {
      const before = JSON.stringify(w.state), r = w.go("a", d, at(0, late));
      assert.strictEqual(r.ok, d.act === "look"); assert.strictEqual(JSON.stringify(w.state), before);
      assert.ok(G.casRaceBehind(w.state, at(0, late)), "晚到的算落後");
      assert.ok(G.casRacePubSkip(cur, G.casRaceRoomView(w.state, w.ctx.house, DAY, at(0, late))), "公開那份不能被蓋回去");
    }
    assert.ok(!G.casRaceBehind(w.state, at(0, fresh)));
    assert.ok(G.casRacePubSkip(cur, now), "一樣的不重寫"); assert.ok(!G.casRacePubSkip({ r: 6, j: cur.j }, now), "上次沒推成功的補推"); assert.ok(!G.casRacePubSkip(null, now));
  }
});
T("被別桌請走的旅客不在賽跑這邊再押", () => {
  const w = make({ npcs: NPCS, seed: 6 });
  for (const x of NPCS) G.casRaceNpcSit(w.state, w.ctx, x, "a", at(0, 0));
  w.go("a", { act: "tick" }, at(0, 1));
  w.ctx.house.npcCas.at["v-jie"].pid = "other";
  w.go("a", { act: "tick" }, at(0, 21));
  assert.ok(!w.state.bets.some(b => b.uid === "npc:v-jie")); assert.ok(w.state.bets.some(b => b.uid === "npc:v-wei"));
});

T("旅客說的話也算有變：同一步再 tick 不多不少，往下走只往後加，不重說", () => {
  let lines = 0;
  for (let n = 0; n < 30; n++) {
    const w = make({ npcs: NPCS, seed: n + 1 });
    for (const x of NPCS) G.casRaceNpcSit(w.state, w.ctx, x, "a", at(0, 0));
    let prev = JSON.stringify([]);
    for (const s of [1, 21, 41, 66]) {
      const before = JSON.stringify(w.state), had = w.state.say.length;
      w.go("a", { act: "tick" }, at(0, s));
      if (w.state.say.length !== had) assert.notStrictEqual(JSON.stringify(w.state), before, "有新話要寫得進去");
      const now = JSON.stringify(w.state.say);
      w.go("a", { act: "tick" }, at(0, s + 2));
      assert.strictEqual(JSON.stringify(w.state.say), now);
      assert.ok(now.startsWith(prev.slice(0, -1)), "說過的不能不見");
      assert.strictEqual(new Set(w.state.say.map(y => y.text)).size, w.state.say.length);
      prev = now;
    }
    lines += w.state.say.length;
  }
  assert.ok(lines > 60, "說太少：" + lines);
});

T("帶 nonce 的動作丟例外就再做一次，拿到同一個結果；沒帶、本來就該丟的不重做", async () => {
  const w = world(), d = { act: "cheer", race: BASE / 80000, p: 2, nonce: "n1" };
  let n = 0;
  const out = await G.casRaceTwice(async () => { const r = w.go("a", d, at(0, 1)); if (!n++) throw new Error("寫完才丟"); return r; }, "n1", () => false);
  assert.ok(out.ok && out.again && n === 2);
  for (const [nonce, fatal] of [["", false], ["n1", true]]) { let k = 0; await assert.rejects(G.casRaceTwice(async () => { k++; throw new Error("x"); }, nonce, () => fatal)); assert.strictEqual(k, 1); }
  const src = require("fs").readFileSync(require("path").join(__dirname, "..", "..", "functions", "casino", "race.js"), "utf8");
  assert.ok(/publish\(out\)\.catch\(quiet\)/.test(src) && /why: "casino" \}\)\.catch\(quiet\)/.test(src), "做完以後推畫面、寄通知失敗不能讓它變成錯誤");
});

T("結算那一步自己那份有：你挺的第幾、你丟的那一隻第幾", () => {
  const w = world(), race = BASE / 80000;
  w.go("a", { act: "cheer", race, p: 2 }, at(0, 1)); assert.ok(w.go("a", { act: "throw", race, k: "banana", p: 3 }, at(0, 2)).ok);
  w.go("a", { act: "tick" }, at(0, 41));
  assert.strictEqual(G.casRaceRoomMine(w.state, w.ctx.house, DAY, "a", w.ctx.wallets.a, null, at(0, 41)).end, null, "還沒結算不給");
  w.go("a", { act: "tick" }, at(0, 66));
  const end = G.casRaceRoomMine(w.state, w.ctx.house, DAY, "a", w.ctx.wallets.a, null, at(0, 66)).end, order = w.state.run.order;
  assert.strictEqual(end.cheer.place, order.indexOf(2) + 1);
  assert.deepStrictEqual(plain(end.threw), [{ d: -1, p: 3, place: order.indexOf(3) + 1 }]);
  assert.strictEqual(G.casRaceEnd(w.state, "b").cheer, null);
});

const run = async () => {
for (const [name, fn] of tests) { try { await fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 6).join("\n    ")); } }
console.log(fail ? `佩佩賽跑那一場：${fail} 項沒過` : `佩佩賽跑那一場：${pass} 項都過`);
};
run().then(() => process.exit(fail ? 1 : 0));
