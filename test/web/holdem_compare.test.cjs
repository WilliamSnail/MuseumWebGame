// 德州攤牌的比牌（web/src/rooms/casino/holdem_compare.js）：亮對五張、那句話跟伺服器判的輸贏一樣；沒掀開的牌不能透露。
const { test } = require("node:test"), assert = require("node:assert");
const mod = import("../../web/src/rooms/casino/holdem_compare.js"), mock = import("../../web/src/core/mock/holdem_mock.js"), core = import("../../shared/casino/core.js"), ev = import("../../shared/casino/holdem_eval.js");
const cards = async t => { const { CAS_RANKS, CAS_SUITS } = await core; return t.split(" ").map(x => { const c = CAS_RANKS.indexOf(x.slice(0, -1)) + 13 * CAS_SUITS.indexOf(x.slice(-1)); assert.ok(c >= 0 && CAS_SUITS.includes(x.slice(-1)), x); return c; }); };
const say = async (board, win, lose, who = ["你", "阿福", true]) => { const { whyBigger } = await mod, b = await cards(board); return whyBigger((await cards(win)).concat(b), (await cards(lose)).concat(b), ...who); };
const at = async mode => (await mock).holdemAnswer(mode, { act: "tick" }, "me").view;

test("牌型不同：誰的什麼比誰的什麼大", async () => {
  assert.equal(await say("K♠ 9♥ 4♣ 2♦ 7♠", "K♥ K♦", "8♠ 8♥"), "你的三條 K，比阿福的壹對 8 大");
  assert.equal(await say("7♠ 8♥ 9♣ K♦ 2♠", "10♥ J♦", "K♠ 9♦", ["阿福", "老K", false]), "阿福的順子，比老K 的兩對大");
  assert.equal(await say("K♠ K♥ 9♣ 4♦ 2♠", "9♥ 9♠", "K♦ Q♠"), "你的葫蘆，比阿福的三條 K 大"); assert.equal(await say("10♠ J♠ Q♠ 3♦ 4♥", "K♠ A♠", "8♠ 9♠"), "你的皇家同花順，比阿福的同花順大");
  assert.equal(await say("K♠ 9♥ 4♣ 2♦ 7♠", "4♦ A♠", "A♥ Q♦"), "你的壹對 4，比阿福的高牌 A 大");
});
test("牌型一樣：比到哪一張寫哪一張", async () => {
  assert.equal(await say("3♠ 9♥ 4♣ 2♦ 7♠", "K♥ K♦", "8♠ 8♥"), "都是壹對，K 比 8 大"); assert.equal(await say("K♠ 9♥ 4♣ 2♦ 7♠", "K♥ A♦", "K♦ Q♥"), "都是壹對 K，比剩下的牌：A 比 Q 大");
  assert.equal(await say("K♠ 9♥ 4♣ 4♦ 7♠", "K♥ 2♦", "9♦ 2♥"), "都是兩對，比大的那對：K 比 9 大"); assert.equal(await say("K♠ 9♥ 4♣ 2♦ 7♠", "K♥ 9♦", "K♦ 7♥"), "都是兩對，大的壹樣，比小的那對：9 比 7 大"); assert.equal(await say("K♠ K♥ 4♣ 4♦ 7♠", "A♥ 2♦", "Q♦ 2♥"), "都是壹樣的兩對，比剩下的牌：A 比 Q 大");
  assert.equal(await say("K♠ K♥ 4♣ 3♦ 7♠", "K♦ A♦", "K♣ Q♥"), "都是三條 K，比剩下的牌：A 比 Q 大"); assert.equal(await say("9♠ 9♥ 9♣ 9♦ 7♠", "A♦ 2♦", "K♣ Q♥"), "都是四條 9，比剩下的牌：A 比 K 大");
  assert.equal(await say("K♠ Q♥ 9♣ 3♦ 7♠", "A♦ 2♦", "J♣ 2♥"), "都沒湊成牌型，比最大那張：A 比 K 大"); assert.equal(await say("K♠ Q♥ 9♣ 3♦ 7♠", "J♦ 2♦", "10♣ 2♥"), "都沒湊成牌型，比到第 3 張：J 比 10 大");
});
test("同花比點數、葫蘆先比三張的、A2345 是最小的順子", async () => {
  assert.equal(await say("K♠ 9♠ 4♠ 2♦ 7♥", "A♠ 3♠", "Q♠ J♠"), "都是同花，A 比 K 大"); assert.equal(await say("A♠ 9♠ 4♠ 2♦ 7♥", "K♠ 3♠", "Q♠ J♠"), "都是同花，比到第 2 張：K 比 Q 大");
  assert.equal(await say("K♠ 9♥ 9♣ K♦ 7♥", "K♥ 2♠", "9♠ 2♦"), "都是葫蘆，比三張的：K 比 9 大"); assert.equal(await say("K♠ K♥ K♣ 3♦ 7♥", "Q♥ Q♠", "9♠ 9♦"), "都是葫蘆，三張的壹樣，比那壹對：Q 比 9 大");
  assert.equal(await say("3♠ 4♥ 5♣ K♦ K♥", "6♥ 7♠", "A♠ 2♦"), "都是順子，7 比 5 大（A2345 的 A 算 1）"); assert.equal(await say("7♠ 8♥ 9♣ K♦ 2♥", "10♥ J♠", "5♠ 6♦"), "都是順子，J 比 9 大");
  assert.equal(await say("3♠ 9♥ 4♣ 2♦ 7♠", "K♥ K♦", "8♠ 8♥", ["阿福", "老K", false]), "都是壹對，阿福的 K 比老K 的 8 大", "沒參加的人看：要寫是誰的");
});
test("平分：亮平分的那幾位，整副都在桌上就亮桌上五張", async () => {
  const { compareOf } = await mod, v = await at("tie"), x = compareOf(v); assert.equal(x.line, "五張壹樣大，平分"); assert.equal(x.first, null); assert.ok(x.last.includes(0) && x.last.includes(13) && !x.last.includes(1), "兩張 A 都亮，2 沒用到");
  v.res.board = v.board = await cards("10♠ J♥ Q♠ K♦ A♠"); v.res.cards = { me: await cards("2♥ 3♥"), "u-fu": await cards("A♥ 4♥") }; assert.deepEqual(compareOf(v).last, v.board);
});
test("我輸了先亮我的、我贏了先亮第二大的，之後停在贏家的；邊池只看主池", async () => {
  const { compareOf } = await mod, win = compareOf(await at("over")), lose = compareOf(await at("lose")); for (const x of [win, lose]) assert.deepEqual([x.first.length, x.last.length], [5, 5]);
  assert.ok(win.last.includes(12) && win.last.includes(25)); assert.match(win.line, /^你的三條 K，比阿福的壹對/); assert.ok(lose.first.includes(12) && !lose.last.includes(12)); assert.match(lose.line, /^阿福的順子，比你的三條 K 大$/);
});
test("蓋牌就贏、還在演、還沒打完：什麼都不說", async () => {
  const { compareOf } = await mod; for (const m of ["win", "zero", "play", "wait"]) assert.equal(compareOf(await at(m)), null, m); assert.equal(compareOf(Object.assign(await at("over"), { showing: true })), null); assert.equal(compareOf(null), null);
});
test("隨便發一萬次：亮的五張真的是最好的那五張，每一種情況都有字", async () => {
  const { compareOf } = await mod, { holdemScore } = await ev; let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let k = 0; k < 10000; k++) {
    const d = []; while (d.length < 9) { const c = Math.floor(rnd() * 52); if (!d.includes(c)) d.push(c); } const board = d.slice(4), hole = { me: d.slice(0, 2), b: d.slice(2, 4) }, sc = u => holdemScore(hole[u].concat(board)), top = Math.max(sc("me"), sc("b")), winners = ["me", "b"].filter(u => sc(u) === top);
    const x = compareOf({ phase: "over", board, seats: [{ uid: "me", me: true, nick: "我" }, { uid: "b", nick: "乙" }], res: { how: "showdown", board, cards: hole, pots: [{ amount: 1, winners, elig: ["me", "b"] }] } });
    assert.ok(x.line && !/undefined|NaN/.test(x.line) && [...x.line].length <= 32, x.line); if (winners.length === 1) { assert.equal(holdemScore(x.last), top); assert.equal(holdemScore(x.first), sc(winners[0] === "me" ? "b" : "me")); }
  }
});
