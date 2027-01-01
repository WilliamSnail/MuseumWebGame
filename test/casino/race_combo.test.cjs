// 賽馬的連贏、照順序（決定 0277，shared/casino/race.js、race_odds.js、race_room.js）：node test/casino/race_combo.test.cjs（npm test 也會跑）
const assert = require("assert");
const { load } = require("../load_shared.cjs");
const G = load({ __realMoney: true }), C = G.NUM.casino.race, keep = JSON.stringify(C);
const tests = [];
const T = (name, fn) => tests.push([name, fn]);
const plain = x => JSON.parse(JSON.stringify(x));
const lcg = seed => () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const DAY = "2026-12-28", rich = { bankroll: 1e9 }, capOf = () => G.casRaceCap(rich, DAY, 0);
const BASE = Date.parse(DAY + "T12:03:00+08:00"), RUN0 = G.casRaceSecs(G.casRaceTrack(Math.floor(BASE / 1000)).L).run;
const PAIRS = []; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if (i !== j) PAIRS.push([i, j]);
const NPCS = ["v-jie", "v-wei", "v-bin", "v-weima"].map(id => require("../../content/npc/" + id + ".json"));
function world(seed = 7, npcs = []) {
  const house = G.casHouseFix(null, DAY).house; house.bankroll = 1e9;
  const wallets = {};
  for (const uid of ["a", "b"]) { wallets[uid] = G.casWalletFix(null, DAY); wallets[uid].chips = 100000; }
  const ctx = { wallets, house, day: DAY, secret: "test", npcList: npcs, counters: null, rnd: lcg(seed), save: null, saveDirty: false };
  const state = G.casRaceRoomNew();
  G.casRaceRoomAdvance(state, ctx, BASE); // 第 0 場在 BASE 開（場次照場上狀態走，決定 0306）
  return { state, ctx, go: (uid, d, now) => G.casRaceRoomStep(state, ctx, uid, uid, d, now) };
}
const money = w => Object.values(w.ctx.wallets).reduce((a, x) => a + x.chips, 0) + w.ctx.house.bankroll + w.ctx.house.world + G.casRaceInplay(w.state);
const at = sec => BASE + sec * 1000, BET = C.stepSec.cheer + 1, PAY = () => C.stepSec.cheer + C.stepSec.bet + RUN0 + 1;

T("算的「誰第一 × 誰第二」跟真的跑出來一樣，加起來對得上第一、前兩名", () => {
  const r = lcg(23);
  for (let g = 0; g < 2; g++) {
    const c = { ...G.casRaceCond(r), up: null, things: [] }, P = G.casRaceProbs(c), n = P.order.map(x => x.map(() => 0)), N = 8000;
    for (let k = 0; k < N; k++) { const o = G.casRaceRun(c, r).order; n[o[0]][o[1]]++; }
    let all = 0, pairs = 0;
    for (let i = 0; i < 5; i++) {
      let lead = 0, second = 0;
      for (let j = 0; j < 5; j++) { lead += P.order[i][j]; second += P.order[j][i]; all += P.order[i][j]; if (j > i) pairs += P.pair[i][j]; assert.ok(Math.abs(n[i][j] / N - P.order[i][j]) < 0.02, `${i}→${j}：算 ${P.order[i][j]}、跑 ${n[i][j] / N}`); }
      assert.ok(Math.abs(lead - P.first[i]) < 1e-6, "第一對不上"); assert.ok(Math.abs(lead + second - P.two[i]) < 1e-6, "前兩名對不上");
    }
    assert.ok(Math.abs(all - 1) < 1e-6 && Math.abs(pairs - 1) < 1e-6);
  }
});
T("賠率：關著只有兩種；開了多兩種，機率 × 賠率 ≤ 1 − 優勢、不超過各自的最高倍數", () => {
  const r = lcg(31);
  C.combo.on = false;
  assert.deepStrictEqual(Object.keys(G.casRaceOdds({ ...G.casRaceCond(r), up: null, things: [] })), ["first", "two"]);
  C.combo.on = true;
  for (let g = 0; g < 5; g++) {
    const c = { ...G.casRaceCond(r), up: null, things: [] }, P = G.casRaceProbs(c), O = G.casRaceOdds(c);
    for (const k of ["pair", "order"]) for (const [i, j] of PAIRS) { const m = O[k][i][j]; assert.ok(m === 0 || (m >= C.low && m <= C.combo.top[k])); assert.ok(P[k][i][j] * m <= 1 - C.edge + 1e-9); }
    assert.ok(O.first.every(m => m <= C.top) && O.two.every(m => m <= C.top));
  }
});
const fixed = () => { const o = { first: [4, 4, 4, 4, 4], two: [2, 2, 2, 2, 2] }; o.pair = [0, 1, 2, 3, 4].map(i => [0, 1, 2, 3, 4].map(j => (i === j ? 0 : 9))); o.order = o.pair.map(x => x.map(m => (m ? 19 : 0))); return o; };
T("收注：關著一律不收；第二隻亂給、舊的兩種帶第二隻都不收；連贏小的存前面", () => {
  const odds = fixed(), bet = (k, p, q) => G.casRaceBetNo([], "a", k, p, 1000, odds, capOf(), 1e9, q);
  C.combo.on = false;
  assert.ok(!bet("pair", 1, 2).ok); assert.ok(!bet("order", 1, 2).ok);
  C.combo.on = true;
  for (const q of [undefined, null, 1, 5, -1, 1.5, "2"]) assert.ok(!bet("pair", 1, q).ok && !bet("order", 1, q).ok, String(q));
  assert.ok(!bet("first", 1, 2).ok); assert.ok(!bet("two", 1, 0).ok); assert.ok(bet("first", 1, null).ok); assert.ok(!bet("trio", 1, 2).ok);
  assert.deepStrictEqual(plain([bet("pair", 3, 1), bet("order", 3, 1)]).map(x => [x.ok, x.p, x.q, x.m]), [[true, 1, 3, 9], [true, 3, 1, 19]]);
});
T("上限：四種合起來照 20 種結果最壞的那種；結算對得上", () => {
  C.combo.on = true;
  const odds = fixed(), cap = { hall: 500000, one: 100000, maxBet: 100000, closed: null }, r = lcg(5), bets = [];
  for (let n = 0; n < 300; n++) {
    const uid = "u" + Math.floor(r() * 6), k = ["first", "two", "pair", "order"][Math.floor(r() * 4)], p = Math.floor(r() * 5), q = k === "pair" || k === "order" ? (p + 1 + Math.floor(r() * 4)) % 5 : undefined;
    const amt = G.NUM.casino.minBet + Math.floor(r() * 20000), x = G.casRaceBetNo(bets, uid, k, p, amt, odds, cap, 1e9, q);
    if (x.ok) bets.push({ uid, k, p: x.p, ...(x.q === undefined ? null : { q: x.q }), amt: x.amt, m: x.m });
  }
  assert.ok(["pair", "order"].every(k => bets.some(b => b.k === k)));
  assert.ok(Math.max(...G.casRaceNet(bets)) <= cap.hall);
  for (let u = 0; u < 6; u++) { const mine = bets.filter(b => b.uid === "u" + u); assert.ok(Math.max(0, ...G.casRaceNet(mine)) <= cap.one); assert.ok(mine.reduce((a, b) => a + b.amt, 0) <= cap.maxBet); }
  const row = (k, p, q) => ({ uid: "a", k, p, q, amt: 100, m: 10 }), pays = order => G.casRaceSettle([row("pair", 1, 3), row("order", 3, 1)], order).map(x => x.pay);
  assert.deepStrictEqual(plain(pays([3, 1, 0, 2, 4])), [1000, 1000]); assert.deepStrictEqual(plain(pays([1, 3, 0, 2, 4])), [1000, 0]); assert.deepStrictEqual(plain(pays([1, 0, 3, 2, 4])), [0, 0]);
});
T("丟東西改賠率以後，20 種結果的個人和全館上限都還在", () => {
  C.combo.on = true;
  const r = lcg(11), kinds = ["first", "two", "pair", "order"], cap = { hall: 300000, one: 80000, maxBet: 1e9, closed: null };
  const rand = () => { const one = () => 0.02 + r() * 0.3, grid = () => [0, 1, 2, 3, 4].map(i => [0, 1, 2, 3, 4].map(j => (i === j ? 0 : one() / 2))); return { first: [0, 1, 2, 3, 4].map(one), two: [0, 1, 2, 3, 4].map(one), pair: grid(), order: grid() }; };
  let moved = 0;
  for (let n = 0; n < 400; n++) {
    const before = rand(), after = {};
    for (const k of kinds) after[k] = before[k].map(x => (Array.isArray(x) ? x.map(v => v * (0.9 + r() * 0.2)) : x * (0.9 + r() * 0.2)));
    const bets = [];
    for (let i = 0; i < 40; i++) {
      const uid = "u" + Math.floor(r() * 5), k = kinds[Math.floor(r() * 4)], p = Math.floor(r() * 5), q = k === "pair" || k === "order" ? (p + 1 + Math.floor(r() * 4)) % 5 : undefined;
      const b = { uid, k, p, ...(q === undefined ? null : { q }), amt: 100 + Math.floor(r() * 30000), m: 1.5 + Math.floor(r() * 50) / 10 };
      const next = bets.concat(b), mine = next.filter(x => x.uid === uid);
      if (Math.max(...G.casRaceNet(next)) <= cap.hall && Math.max(...G.casRaceNet(mine)) <= cap.one) bets.push(b);
    }
    const got = G.casRaceReprice(bets, before, after, cap);
    if (!got) continue;
    moved++;
    const then = bets.map((b, i) => ({ ...b, m: got[i].m }));
    assert.ok(Math.max(...G.casRaceNet(then)) <= cap.hall);
    for (let u = 0; u < 5; u++) assert.ok(Math.max(0, ...G.casRaceNet(then.filter(b => b.uid === "u" + u))) <= cap.one);
  }
  assert.ok(moved > 20, "改得成的場次太少：" + moved);
});
T("丟東西改賠率：兩隻的照自己那一格改；超過那一種的最高倍數、變成沒機會就不收", () => {
  const cap = { hall: 1e9, one: 1e9 }, table = v => ({ pair: [[0, v], [v, 0]], order: [[0, v], [v, 0]] }), bet = { uid: "a", k: "order", p: 0, q: 1, amt: 100, m: 30 };
  const go = (a, b) => G.casRaceReprice([bet], table(a), table(b), cap);
  assert.strictEqual(go(0.03, 0.02)[0].m, 45, "超過第一那種的 20 倍也照收");
  assert.strictEqual(go(0.03, 0.005), null); assert.strictEqual(go(0.03, 0), null);
});
T("整場走完：兩種都押得進、畫面看得到第二隻、錢守恆；關著伺服器不收", () => {
  for (const on of [false, true]) {
    C.combo.on = on;
    const w = world(4), before = money(w);
    w.go("a", { act: "look" }, at(1));
    const early = G.casRaceRoomView(w.state, w.ctx.house, DAY, at(2)).was; // 看馬那步的約略賠率
    assert.strictEqual(!!early.pair && !!early.order, on);
    if (on) assert.ok(early.order[2].filter(m => m > 0).length === 4, "點了第一隻，配另外四隻各有倍數");
    w.go("a", { act: "tick" }, at(BET));
    const race = w.state.race, bet = (uid, k) => w.go(uid, { act: "bet", race, k, p: 2, q: 0, amt: 1000 }, at(BET + 1));
    if (!on) { assert.ok(!bet("a", "pair").ok && !bet("a", "order").ok); assert.ok(!("pair" in G.casRaceRoomView(w.state, w.ctx.house, DAY, at(BET + 2)).odds)); continue; }
    assert.ok(G.casRaceRoomMine(w.state, w.ctx.house, DAY, "a", w.ctx.wallets.a, null, at(BET)).max.order[2][0] > 0);
    assert.ok(bet("a", "pair").ok); assert.ok(bet("b", "order").ok); assert.strictEqual(money(w), before);
    assert.deepStrictEqual(plain(w.state.bets.map(b => [b.k, b.p, b.q])), [["pair", 0, 2], ["order", 2, 0]]);
    const v = G.casRaceRoomView(w.state, w.ctx.house, DAY, at(BET + 2));
    assert.ok(v.full.pair && v.full.order && v.odds.pair);
    w.go("a", { act: "tick" }, at(PAY()));
    assert.strictEqual(money(w), before); assert.strictEqual(G.casRaceInplay(w.state), 0);
    assert.strictEqual(G.casRaceRoomView(w.state, w.ctx.house, DAY, at(PAY() + 1)).who.find(x => x.uid === "b").bets[0].q, 0);
  }
});
T("旅客：開了以後四位常客偶爾押兩隻，兩種都押，不是每場；中了、順序反了、只中一隻各說各的", () => {
  C.combo.on = true;
  const seen = Object.fromEntries(NPCS.map(n => [n.id, []]));
  let heard = 0;
  for (let n = 1; n <= 120; n++) {
    const w = world(n, NPCS);
    w.go("a", { act: "look" }, at(1));
    for (const x of NPCS) G.casRaceNpcSit(w.state, w.ctx, x, "a", at(2));
    w.go("a", { act: "tick" }, at(BET));
    for (const b of w.state.bets) if (b.npc) { seen[b.uid.slice(4)].push(b.k); if (b.q !== undefined) assert.ok(b.q !== b.p && b.m > 0); }
    w.go("a", { act: "tick" }, at(PAY()));
    for (const y of w.state.say) { // 看說出口的句子（接話的那句沿用原話的格子名，不能看 kind）
      const b = w.state.bets.find(x => x.uid === y.uid), own = NPCS.find(x => "npc:" + x.id === y.uid).casino.race, said = k => (own[k] || []).includes(y.text);
      if (["bet2", "win2", "swap", "half"].some(said)) { assert.ok(b && b.q !== undefined, y.text); heard++; }
      if (b && b.q !== undefined) assert.ok(!said("bet") && !said("win"), y.text);
      if (said("swap")) assert.strictEqual(b.k, "order");
    }
  }
  for (const [id, list] of Object.entries(seen)) {
    const two = list.filter(k => k === "pair" || k === "order").length;
    assert.ok(list.includes("pair") && list.includes("order") && two < list.length * 0.55, `${id} ${two}／${list.length}`);
  }
  assert.ok(heard > 20, "兩隻的台詞說出來太少：" + heard);
});

let fail = 0;
for (const [name, fn] of tests) { try { fn(); } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 6).join("\n    ")); } finally { Object.assign(C, JSON.parse(keep)); } }
console.log(fail ? `連贏、照順序：${fail} 項沒過` : `連贏、照順序：${tests.length} 項都過`);
process.exit(fail ? 1 : 0);
