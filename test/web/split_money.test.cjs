// 21 點拆牌的兩個畫面問題（決定 0305）：同桌座位小牌寫兩手合計；單人要牌打完時，翻牌演出前不先露結果
const { test } = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const load = async () => ({ ...await import("../../web/src/rooms/casino/ui_casino_split.js"), C: await import("../../shared/casino/core.js") });
const DEALER = [9, 6]; // 10、7＝17
const HAND = { win: [9, 8], lose: [9, 5], push: [9, 19] }; // 10+9、10+6、10+7
const seat = (C, a, b) => { const x = { bet: 1000, cards: HAND[a] }; if (b) x.split = { cards: HAND[b], bet: 1000 }; C.casScore(x, "cards", DEALER, 0); return x; };

test("拆了的座位小牌寫兩手合計", async () => {
  const { seatMoney, C } = await load(), say = (a, b) => seatMoney(seat(C, a, b));
  assert.strictEqual(say("lose", "lose"), `輸 ${C.casNum(2000)}`);
  assert.strictEqual(say("push", "push"), `退回 ${C.casNum(2000)}`);
  assert.strictEqual(say("win", "win"), `贏 ${C.casNum(2000)}`);
  assert.strictEqual(say("win", "lose"), `退回 ${C.casNum(2000)}`);
  assert.strictEqual(say("win", "push"), `贏 ${C.casNum(1000)}`);
  assert.strictEqual(say("lose", "push"), `輸 ${C.casNum(1000)}`);
});
test("沒拆的照舊：輸寫注、打平寫退回的注、贏寫淨賺", async () => {
  const { seatMoney, C } = await load();
  for (const [k, word] of [["lose", "輸"], ["push", "退回"], ["win", "贏"]]) assert.strictEqual(seatMoney(seat(C, k)), `${word} ${C.casNum(1000)}`);
});
test("單人要牌打完：第一次重畫前就把莊家暗牌蓋住", async () => {
  const { coverTillFinish } = await load(), s = { shown: null };
  coverTillFinish(s, { state: "playing" }); assert.strictEqual(s.shown, null);
  coverTillFinish(s, { state: "done" }); assert.strictEqual(s.shown, 0);
  const src = fs.readFileSync(path.join(__dirname, "../../web/src/rooms/casino/ui_casino.js"), "utf8");
  const hit = src.slice(src.indexOf('if (kind === "hit") {'), src.indexOf('} else if (kind === "stand")'));
  assert.ok(hit.includes("coverTillFinish(S, v)") && hit.indexOf("coverTillFinish(S, v)") < hit.indexOf("draw()"), "要在要牌那段的第一個 draw() 之前");
});
