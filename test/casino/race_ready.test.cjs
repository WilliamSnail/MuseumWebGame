// 賽馬按「好了」提早開跑、場次照場上狀態走（決定 0306）：node test/casino/race_ready.test.cjs（npm test 也會跑）
const assert = require("assert");
const { load } = require("../load_shared.cjs");
const G = load({ __realMoney: true }), C = G.NUM.casino.race;
const tests = [];
const T = (name, fn) => tests.push([name, fn]);
const plain = x => JSON.parse(JSON.stringify(x));
const lcg = seed => () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const DAY = "2026-12-28", BASE = Date.parse(DAY + "T12:03:00+08:00"), s = n => BASE + Math.round(n * 1000);
const NPCS = ["v-jie", "v-wei", "v-bin", "v-weima"].map(id => require("../../content/npc/" + id + ".json"));
function world(npcs = []) {
  const house = G.casHouseFix(null, DAY).house; house.bankroll = 1e9;
  const wallets = {};
  for (const uid of ["a", "b"]) { wallets[uid] = G.casWalletFix(null, DAY); wallets[uid].chips = 100000; }
  const ctx = { wallets, house, day: DAY, secret: "test", npcList: npcs, counters: null, rnd: lcg(7), save: null, saveDirty: false };
  const state = G.casRaceRoomNew();
  const go = (uid, d, now) => G.casRaceRoomStep(state, ctx, uid, uid, d, now);
  const ready = (uid, step, now, on) => G.casRaceRoomLight(state, uid, uid, { act: "ready", race: state.race, step, on }, now);
  return { state, ctx, go, ready, at: now => G.casRaceAt(state, now) };
}
const money = w => Object.values(w.ctx.wallets).reduce((a, x) => a + x.chips, 0) + w.ctx.house.bankroll + w.ctx.house.world + G.casRaceInplay(w.state);
const first = w => w.state.odds.first.findIndex(m => m > 0);
const total = st => G.casRaceLen(st.sec);

T("一個人：看馬按好了馬上押；押按好了馬上進開跑倒數，那三秒不能再改", () => {
  const w = world(); w.go("a", { act: "look" }, s(0));
  assert.ok(w.ready("a", "cheer", s(2.5)).ok);
  assert.strictEqual(w.at(s(2.5)).step, "cheer", "只動場子的那條不往前走");
  assert.ok(G.casRaceAllReady(w.state, s(2.5))); assert.ok(!G.casRaceIdle(w.state, "a", "a", s(2.5)), "要進完整交易");
  w.go("a", { act: "tick" }, s(2.5));
  assert.strictEqual(w.at(s(2.5)).step, "bet"); assert.ok(w.state.frozen); assert.strictEqual(w.state.sec.cheer, 2.5); assert.strictEqual(w.state.run, null);
  assert.ok(w.go("a", { act: "bet", race: w.state.race, k: "first", p: first(w), amt: 1000 }, s(3)).ok);
  assert.ok(w.ready("a", "bet", s(4)).ok); w.go("a", { act: "tick" }, s(4));
  assert.strictEqual(w.at(s(4)).step, "run"); assert.strictEqual(w.state.run.beats.length, C.segBeats, "第一段在按下去那一刻抽");
  assert.strictEqual(G.casRaceRoomView(w.state, w.ctx.house, DAY, s(4)).run.start, s(4) + 3000);
  assert.strictEqual(w.go("a", { act: "bet", race: w.state.race, k: "first", p: first(w), amt: 100 }, s(5)).ok, false);
  assert.strictEqual(w.ready("a", "bet", s(5), false).ok, false, "不能取消了");
});
T("有一位沒按就照原本時間；全好以前可以取消、改注；離開的人不算；中途進來的要等他", () => {
  const w = world(); w.go("a", { act: "look" }, s(0)); w.go("b", { act: "look" }, s(0));
  w.ready("a", "cheer", s(1)); w.go("a", { act: "tick" }, s(5));
  assert.strictEqual(w.at(s(5)).step, "cheer");
  assert.deepStrictEqual(plain(G.casRaceRoomView(w.state, w.ctx.house, DAY, s(5)).ready), { n: 1, of: 2 });
  assert.strictEqual(G.casRaceRoomMine(w.state, w.ctx.house, DAY, "a", w.ctx.wallets.a, null, s(5)).ready, true);
  assert.deepStrictEqual(plain(G.casRaceRoomView(w.state, w.ctx.house, DAY, s(5)).who.map(x => [x.uid, !!x.ready])), [["a", true], ["b", false]], "按了的名單給頭像打勾");
  assert.ok(w.ready("a", "cheer", s(6), false).ok); w.ready("b", "cheer", s(7)); w.go("b", { act: "tick" }, s(7));
  assert.strictEqual(w.at(s(7)).step, "cheer", "a 取消了");
  w.ready("a", "cheer", s(8)); w.ready("c", "cheer", s(8), false); // c 剛進來、還沒按
  w.go("a", { act: "tick" }, s(8)); assert.strictEqual(w.at(s(8)).step, "cheer", "中途進來的還沒按");
  w.go("c", { act: "leave" }, s(9)); assert.strictEqual(w.at(s(9)).step, "bet", "剩下的都按了");
  assert.deepStrictEqual(plain(G.casRaceRoomView(w.state, w.ctx.house, DAY, s(9)).ready), { n: 0, of: 2 }, "換步就清空");
});
T("兩個人同時按好了只往前一步；重送、舊步驟、舊場次不收", () => {
  const w = world(); w.go("a", { act: "look" }, s(0)); w.go("b", { act: "look" }, s(0));
  w.ready("a", "cheer", s(1)); w.ready("b", "cheer", s(1));
  w.go("a", { act: "tick" }, s(1)); const sec = plain(w.state.sec);
  w.go("b", { act: "tick" }, s(1.2));
  assert.strictEqual(w.at(s(1.2)).step, "bet"); assert.deepStrictEqual(plain(w.state.sec), sec);
  assert.strictEqual(w.ready("b", "cheer", s(1.3)).ok, false, "晚到的看馬好了不算押的好了");
  assert.strictEqual(G.casRaceRoomLight(w.state, "a", "a", { act: "ready", race: w.state.race - 1, step: "bet" }, s(1.3)).ok, false);
});
T("押注和最後一個好了同時到：注先到就收下，好了先走完就擋掉、籌碼不扣", () => {
  for (const betFirst of [true, false]) {
    const w = world(); w.go("a", { act: "look" }, s(0)); w.go("b", { act: "look" }, s(0));
    w.ready("a", "cheer", s(1)); w.ready("b", "cheer", s(1)); w.go("a", { act: "tick" }, s(1));
    const before = money(w), d = { act: "bet", race: w.state.race, k: "first", p: first(w), amt: 1000 };
    w.ready("a", "bet", s(2));
    if (betFirst) { assert.ok(w.go("b", d, s(3)).ok); w.ready("b", "bet", s(3)); w.go("b", { act: "tick" }, s(3)); }
    else { w.ready("b", "bet", s(3)); assert.strictEqual(w.go("a", { ...d }, s(3)).ok, false); }
    assert.strictEqual(w.at(s(3)).step, "run");
    assert.strictEqual(w.ctx.wallets.a.chips + w.ctx.wallets.b.chips, 200000 - (betFirst ? 1000 : 0));
    assert.strictEqual(money(w), before);
  }
});
T("好了按兩次、沒按就取消：算沒有變（伺服器不寫）", () => {
  const w = world(); w.go("a", { act: "look" }, s(0)); w.go("b", { act: "look" }, s(0));
  assert.strictEqual(w.ready("a", "cheer", s(1), false).again, true);
  assert.ok(!w.ready("a", "cheer", s(1)).again);
  assert.strictEqual(w.ready("a", "cheer", s(2)).again, true);
  assert.ok(!w.ready("a", "cheer", s(3), false).again);
});
T("別版規則的場子：下一場照新抽的賽道算跑幾秒", () => {
  const w = world(); w.go("a", { act: "look" }, s(0));
  w.state.rules = 99; w.go("a", { act: "look" }, s(10));
  assert.strictEqual(w.state.sec.run, G.casRaceRunSec(w.state.cond.L));
});
T("旅客不用按，但注要先下完才開跑", () => {
  const w = world(NPCS); for (const x of NPCS) G.casRaceNpcSit(w.state, w.ctx, x, "a", s(0));
  w.go("a", { act: "look" }, s(0)); w.ready("a", "cheer", s(1)); w.go("a", { act: "tick" }, s(1));
  assert.ok(w.state.bets.some(b => b.npc), "進押注那一下就下了"); w.ready("a", "bet", s(2)); w.go("a", { act: "tick" }, s(2));
  assert.strictEqual(w.at(s(2)).step, "run");
});
T("提早開跑的那一場走完結得掉、錢守恆；下一場接在後面、是公開過的那一場、號碼變大", () => {
  const w = world(); w.go("a", { act: "look" }, s(0)); const before = money(w), next = plain(w.state.next), num = w.state.race;
  w.ready("a", "cheer", s(1.234)); w.go("a", { act: "tick" }, s(1.234));
  w.go("a", { act: "bet", race: num, k: "first", p: first(w), amt: 1000 }, s(2));
  w.ready("a", "bet", s(3)); w.go("a", { act: "tick" }, s(3));
  const end = w.state.start + total(w.state);
  assert.strictEqual(end, s(3) + (w.state.sec.run + w.state.sec.pay) * 1000);
  w.go("a", { act: "tick" }, end - 1000); assert.ok(w.state.settled); assert.strictEqual(money(w), before);
  w.go("a", { act: "tick" }, end + 800);
  assert.strictEqual(w.state.start, end, "剛走完：接著上一場的結束時間");
  assert.ok(w.state.race > num); assert.strictEqual(w.state.prev, num); assert.strictEqual(w.state.ready, null);
  assert.deepStrictEqual(plain(w.state.cond), { ...next, race: w.state.race });
  assert.strictEqual(w.state.sec.cheer, C.stepSec.cheer, "下一場秒數回到原本");
});
T("斷掉很久再進來：舊場結掉、從現在開一場完整的", () => {
  const w = world(); w.go("a", { act: "look" }, s(0)); const before = money(w), num = w.state.race;
  w.ready("a", "cheer", s(1)); w.go("a", { act: "tick" }, s(1));
  w.go("a", { act: "bet", race: num, k: "first", p: first(w), amt: 1000 }, s(2));
  w.go("a", { act: "look" }, s(3600));
  assert.strictEqual(w.state.start, s(3600)); assert.strictEqual(w.state.race, Math.floor(s(3600) / 1000)); assert.strictEqual(money(w), before); assert.strictEqual(w.at(s(3600)).step, "cheer");
});
T("換版時正在跑的那一場（舊號碼＝天 × 1000、沒有 ready、prev）：照原本秒數跑完、注結得掉", () => {
  const w = world(); w.go("a", { act: "look" }, s(0)); const before = money(w);
  w.go("a", { act: "tick" }, s(31));
  w.go("a", { act: "bet", race: w.state.race, k: "first", p: first(w), amt: 1000 }, s(32));
  const old = Math.floor(BASE / 86400000) * 1000 + 180;
  w.state.race = old; delete w.state.ready; delete w.state.prev; delete w.state.next.race;
  const end = w.state.start + total(w.state);
  assert.strictEqual(w.at(s(33)).race, old); assert.strictEqual(w.at(s(33)).until, s(50));
  w.go("a", { act: "tick" }, end - 1000); assert.ok(w.state.settled); assert.strictEqual(money(w), before);
  w.go("a", { act: "tick" }, end + 500); assert.strictEqual(w.state.start, end); assert.ok(w.state.race > old + 1000000);
});
T("退回舊版：新號碼跟舊算法差超過 1000，舊程式當換算法、照常結掉換場；狀態還是有 start、sec", () => {
  const w = world(); w.go("a", { act: "look" }, s(0));
  const oldNow = Math.floor(BASE / 86400000) * 1000 + 999;
  assert.ok(w.state.race - oldNow >= 1000);
  assert.ok(Number.isFinite(w.state.start) && w.state.sec.run > 0);
});

let fail = 0;
for (const [name, fn] of tests) {
  try { fn(); console.log("✓ " + name); } catch (e) { fail++; console.log("FAIL " + name); console.log("    " + String(e.stack).split("\n").slice(0, 12).join("\n    ")); }
}
if (fail) { console.log(`賽馬提早開跑：${fail} 項沒過`); process.exit(1); }
console.log(`賽馬提早開跑：${tests.length} 項都過`);
