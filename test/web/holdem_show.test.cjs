// 德州攤牌的演出（web/src/rooms/casino/holdem_show.js）：牌還沒翻完，不可以看得出誰贏。
const { test } = require("node:test"), assert = require("node:assert");
const mod = import("../../web/src/rooms/casino/holdem_show.js");
const seat = (uid, stack, o) => Object.assign({ uid, stack, put: 0, bet: 0, st: "idle", me: uid === "a", hole: [] }, o);
// 甲乙各放 10 萬、乙多放的已經退還；抽水 3,000。甲贏
const over = () => ({ phase: "over", hand: 1, street: 3, board: [1, 2, 3, 4, 5], pot: 0, deadline: 9000, talk: [{ uid: "b", nick: "乙", text: "可惡" }],
  seats: [seat("a", 281000), seat("b", 0), seat("c", 50000)],
  res: { hand: 1, how: "showdown", winners: ["a"], pot: 200000, rake: 3000, net: { a: 97000, b: -100000, c: 0 }, cards: { a: [10, 11], b: [20, 21] }, names: { a: "順子", b: "高牌" }, pots: [{ amount: 200000, winners: ["a"], elig: ["a", "b"] }] } });
test("從翻牌圈全下：還要翻第 4、5 張；翻牌前全下要翻三次", async () => { const { showSteps } = await mod; assert.deepEqual([showSteps(3), showSteps(0), showSteps(5)], [[4, 5], [3, 4, 5], []]); });
test("只有同壹手打到攤牌才演：都蓋牌、換壹手、重新整理進來都不演", async () => {
  const { isShowdown } = await mod, v = over(), was = { phase: "play", hand: 1 };
  assert.equal(isShowdown(was, v), true); assert.equal(isShowdown(null, v), false); assert.equal(isShowdown({ phase: "play", hand: 0 }, v), false); assert.equal(isShowdown({ phase: "over", hand: 1 }, v), false);
  v.res.how = "fold"; assert.equal(isShowdown(was, v), false);
});
test("演到壹半：籌碼是贏之前的、別人的牌蓋著、公共牌只到翻開的那張", async () => {
  const { showView } = await mod, v = over(), x = showView(v, { board: 3, up: false, mine: [10, 11] });
  assert.deepEqual(x.seats.map(s => s.stack), [84000, 0, 50000]); assert.deepEqual(x.seats.map(s => s.hole), [[10, 11], [-1, -1], []]);
  assert.deepEqual([x.board, x.street, x.pot, x.phase, x.deadline], [[1, 2, 3], 1, 200000, "play", null]);
  assert.deepEqual(showView(v, { board: 4, up: true }).seats[1].hole, [20, 21]); assert.equal(v.seats[0].stack, 281000, "伺服器給的那份不能被改到");
});
test("旅客的話照動作的順序冒：第幾個動作就等多久，兩句不擠在壹起，也不會拖太久", async () => {
  const { sayTimes, SAY_MS: M } = await mod;
  assert.deepEqual(sayTimes([1], 1000, 0), [1000], "剛剛那個動作：馬上冒"); assert.deepEqual(sayTimes([2, 5], 1000, 0), [1000 + M.act, 1000 + M.act * 4]);
  assert.deepEqual(sayTimes([3, 3], 0, 0), [M.act * 2, M.act * 2 + M.gap], "同壹個動作有兩句：隔開"); assert.deepEqual(sayTimes([0], 1000, 900), [900 + M.gap], "前壹句還沒說完，排在後面");
  assert.deepEqual(sayTimes([1, 1], 1000, 0, ["a", "b"], {}, [undefined, true]), [1000, 1000 + M.reply], "回話：先那句，隔一下再回");
  assert.equal(sayTimes([40], 0, 0)[0], M.most); { const { sayAfter } = await mod; assert.deepEqual([sayTimes([0], 10900, sayAfter(0, 10000))[0], sayTimes([0], 14000, sayAfter(0, 10000))[0]], [10000 + M.cards, 14000], "攤牌：翻開的牌先看得到，翻夠久了就馬上說"); }
  assert.deepEqual(sayTimes([1, 2, 2], 0, 0, ["a", "a", "b"]), [M.gap, M.gap + M.same, M.gap * 2 + M.same], "同壹個人連兩句：隔久壹點，不會蓋掉前壹句"); assert.deepEqual(sayTimes([1], 5000, 0, ["a"], { a: 4000 }), [4000 + M.same], "他上壹次說的也算");
});
test("主池、邊池分給不同的人：各自扣掉拿到的", async () => {
  const { showView } = await mod, v = over(); v.res.pots = [{ amount: 150000, winners: ["b"] }, { amount: 50000, winners: ["a"] }]; v.res.rake = 4000; v.seats[0].stack = 49000; v.seats[1].stack = 147000;
  assert.deepEqual(showView(v, { board: 5, up: true }).seats.map(s => s.stack), [0, 0, 50000]);
});
test("公布輸贏以後留 8 秒看：打到最後才攤牌、翻牌前就全下都壹樣", async () => {
  const { SHOW_MS: M } = await mod, { NUM } = await import("../../shared/core/config.js"), C = NUM.casino.holdem, base = M.pot + M.cards + M.result;
  [[0, 0], [1, M.street], [2, M.street * 2], [3, M.flop + M.street * 2]].forEach(([late, more]) => { const left = C.showMs + late * C.showCardMs - base - more; assert.ok(left >= 8000 && left <= 9000, `多翻 ${late} 次：剩 ${left} 毫秒`); });
});
test("平分：每個池子都有份才算；只分到邊池、自己壹個人贏都不算", async () => {
  const { isSplit } = await mod, r = (...w) => ({ pots: w.map(winners => ({ amount: 1, winners })) });
  assert.equal(isSplit(r(["a", "b"]), "a"), true); assert.equal(isSplit(r(["a"]), "a"), false); assert.equal(isSplit(r(["a", "b"], ["b"]), "a"), false); assert.equal(isSplit(r(["b", "c"]), "a"), false);
});

test("手機攤牌以後，左右四位的泡泡最多再留 3 秒（名字和輸贏要看得到）", async () => {
  const { BUBBLE_MS, SHOWN_SAY_MS, bubbleEnd } = await mod, b = { at: 10000, until: 10000 + BUBBLE_MS };
  assert.ok(SHOWN_SAY_MS <= 3000, "伺服器只給大約 8 秒看結果，蓋住名牌的泡泡不要改長");
  assert.equal(bubbleEnd(b, 0, true), b.until, "還沒掀牌：照舊");
  assert.equal(bubbleEnd(b, 12000, true), 15000, "掀牌前就冒出來的：掀牌後 3 秒收");
  assert.equal(bubbleEnd(b, 9000, true), 13000, "掀牌後才冒的：冒出來 3 秒收");
  assert.equal(bubbleEnd(b, 14000, true), b.until, "本來就快收了：不會留比較久");
  assert.equal(bubbleEnd(b, 12000, false), b.until, "電腦、上面那位：照舊");
});
test("座位自己加的 class 不能跟按鍵的 class 重複（holdem.css 用 :has(.那個) 認攤牌）", () => {
  const src = require("node:fs").readFileSync(require("node:path").join(__dirname, "../../web/src/rooms/casino/ui_casino_holdem_table.js"), "utf8");
  const seats = [...src.matchAll(/el\.classList\.add\("([\w-]+)"\)/g)].map(m => m[1]), keys = [...src.match(/^const KIND = .*$/m)[0].matchAll(/\/, "([\w-]+)"\]/g)].map(m => m[1]);
  assert.ok(seats.includes("hd-shown") && keys.includes("hd-up"), "抓法壞了：這兩個壹定要抓得到");
  assert.deepEqual(seats.filter(c => keys.includes(c)), []);
});
test("旅客一位一位：還在想的時候，公共牌、籌碼、結果都停在那一下之前；演完回原樣", async () => {
  const { thinkPending, thinkView } = await mod;
  const v = { phase: "over", hand: 1, street: 3, board: [1, 2, 3, 4, 5], acts: 3, talk: [], res: { how: "fold", pots: [{ amount: 400, winners: ["b"] }], pot: 400, rake: 0 },
    hi: { pub: [{ k: "ring", uid: "c", at: 2 }], west: true },
    seats: [seat("a", 900, { put: 100, st: "allin" }), seat("b", 1300, { put: 200, st: "in" }), seat("c", 800, { put: 100, st: "fold" })],
    log: [{ uid: "a", a: "call", amt: 100, street: 0, after: [900, 100, 100, "in"] },
      { uid: "b", a: "check", amt: 0, street: 0, after: [900, 100, 100, "in"], k: 2, pre: [900, 100, 100, "in"], think: 1000 },
      { uid: "c", a: "fold", amt: 0, street: 1, after: [800, 0, 100, "fold"], k: 3, pre: [800, 0, 100, "in"], think: 1200 }] };
  assert.equal(thinkPending(v, 0).length, 2); assert.equal(thinkPending(v, 2).length, 1);
  const x = thinkView(v, 0);
  assert.deepEqual([x.toAct, x.phase, x.board, x.res, x.deadline, x.thinking], ["b", "play", [], null, null, true]);
  assert.deepEqual(x.seats.map(s => s.st), ["in", "in", "in"]); assert.equal(x.seats[0].bet, 100); assert.equal(x.hi.pub.length, 0); assert.equal(x.hi.west, false);
  const y = thinkView(v, 2); assert.deepEqual([y.toAct, y.board, y.seats[2].st, y.hi.pub.length], ["c", [1, 2, 3], "in", 1]);
  assert.equal(thinkView(v, 3), v); assert.equal(v.seats[2].st, "fold", "伺服器給的那份不能被改到");
});
test("打牌拿到的動畫要等旅客一位一位演完：兩個「還在演」的判斷都看 think", () => {
  const src = require("fs").readFileSync(require("path").join(__dirname, "../../web/src/rooms/casino/holdem_got.js"), "utf8");
  assert.equal(src.split("st.show || st.think ||").length - 1, 2);
});
test("賭神版的信封：剛全下的才算；新的一手、本來就全下、蓋牌的不算", async () => {
  const { newAllIn } = await mod, at = (hand, ...st) => ({ pid: "p", hand, seats: st.map((s, i) => ({ uid: "u" + i, st: s })) });
  assert.deepEqual(newAllIn(at(1, "in", "in", "allin"), at(1, "allin", "in", "allin")), ["u0"]);
  assert.deepEqual(newAllIn(at(1, "in", "in"), at(2, "allin", "in")), [], "下盲注就沒了"); assert.deepEqual(newAllIn(null, at(1, "allin")), [], "剛坐下不重演"); assert.deepEqual(newAllIn(at(1, "in"), at(1, "fold")), []);
});
test("旅客還在想、伺服器已經打完清牌：我的底牌留在桌上，攤牌也不用重發", async () => {
  const { keepHole, thinkView } = await mod, at = (hand, hole, o) => Object.assign({ pid: "p", hand, seats: [seat("a", 900, { hole, st: "in" }), seat("b", 900, { st: "in" })] }, o);
  let kept = keepHole(null, at(1, [10, 11], { phase: "play" })); kept = keepHole(kept, at(1, [10, 12], { phase: "play" })); assert.deepEqual(kept.hole, [10, 12], "變牌以後記新的");
  const done = at(1, [], { phase: "over", street: 3, board: [1, 2, 3, 4, 5], log: [{ uid: "b", a: "call", amt: 100, street: 3, after: [800, 100, 100, "in"], k: 2, pre: [900, 0, 0, "in"], think: 1000 }] });
  kept = keepHole(kept, done); assert.deepEqual(thinkView(done, 1, kept.hole).seats.map(s => s.hole), [[10, 12], [-1, -1]]);
  assert.deepEqual(keepHole(kept, at(2, [], { phase: "play" })).hole, [], "換一手：舊的不能留"); assert.deepEqual(keepHole(kept, Object.assign(at(1, []), { pid: "q" })).hole, [], "換一桌也是");
});
test("賭神版的信封：全下以後這手就打完的也算，只演一次", async () => {
  const { newAllIn } = await mod, st = (phase, list, log = []) => ({ pid: "p", hand: 1, phase, log, seats: list.map((x, i) => ({ uid: "u" + i, st: x })) }), log = [{ uid: "u0", a: "allin" }, { uid: "u1", a: "allin" }];
  const last = st("play", ["allin", "in", "in"], log.slice(0, 1)), over = st("over", ["idle", "idle", "idle"], log);
  assert.deepEqual(newAllIn(last, over), ["u1"], "先全下的演過了，沒全下的不算"); assert.deepEqual(newAllIn(over, over), []);
  assert.deepEqual(newAllIn(st("play", ["in", "in"]), st("play", ["in", "in"], log)), [], "還沒演到的不先說");
});
