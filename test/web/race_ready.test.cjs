// 賽馬「好了」鈕按下去算不算（決定 0306）
const { test } = require("node:test"), assert = require("node:assert");
const load = () => import("../../web/src/rooms/casino/race_ready.js");
const view = (step, n = 0, of = 2, race = 7, until = 100000) => ({ race, step, until, ready: { n, of } });

test("換步後一秒內不收：連按兩下不會跳過下注", async () => {
  const { readyNew, readyTake, readyPress } = await load(), r = readyNew(), cheer = view("cheer"), bet = view("bet");
  readyTake(r, null, cheer, null, 10000);
  assert.strictEqual(readyPress(r, cheer, 0, 10001), "on", "看馬那步按一次就算（剛打開也是）");
  readyTake(r, cheer, bet, null, 11000);
  assert.strictEqual(readyPress(r, bet, 0, 11300), "ignore");
  assert.strictEqual(readyPress(r, bet, 1, 11999), "ignore", "押了的也一樣");
  assert.strictEqual(readyPress(r, bet, 1, 12000), "on");
});

test("押那步沒押的人要按兩下：0.4 秒內不算，3 秒後變回來，押了注就不用", async () => {
  const { readyNew, readyTake, readyPress, readySay, SURE_MS } = await load(), r = readyNew(), bet = view("bet");
  readyTake(r, null, bet, null, 0);
  assert.strictEqual(readyPress(r, bet, 0, 5000), "sure"); r.sureAt = 5000;
  assert.strictEqual(readySay(r, bet, 0, 5100), "沒押，再按壹次才算");
  assert.strictEqual(readyPress(r, bet, 0, 5300), "ignore");
  assert.strictEqual(readyPress(r, bet, 0, 5400), "on");
  assert.strictEqual(readyPress(r, bet, 0, 5000 + SURE_MS), "sure", "過了要重來");
  assert.strictEqual(readyPress(r, bet, 1, 5100), "on", "中間押了注，按一次就算");
  readyTake(r, bet, view("run"), null, 5500);
  assert.strictEqual(r.sureAt, 0, "換步作廢");
});

test("按了再按是取消；換步後上一步的「按了」不算", async () => {
  const { readyNew, readyTake, readyPress, readyOn, readySay } = await load(), r = readyNew(), cheer = view("cheer", 1, 3);
  readyTake(r, null, cheer, { ready: true }, 0);
  assert.strictEqual(readyOn(r, cheer), true);
  assert.strictEqual(readySay(r, cheer, 0, 2000), "還差 2 人，再按取消");
  assert.strictEqual(readyPress(r, cheer, 0, 2000), "off");
  const bet = view("bet", 0, 3);
  readyTake(r, cheer, bet, null, 3000);
  assert.strictEqual(readyOn(r, bet), false);
});

test("只剩我還沒按：標題寫大家在等你；一個人、還差兩人、自己按了都不寫", async () => {
  const { readyNew, readyTake, readySay } = await load(), r = readyNew(), one = view("cheer", 1, 2);
  readyTake(r, null, one, { ready: false }, 0);
  assert.strictEqual(readySay(r, one, 0, 2000), "大家在等你");
  assert.strictEqual(readySay(r, view("cheer", 0, 1), 0, 2000), "");
  assert.strictEqual(readySay(r, view("cheer", 1, 3), 0, 2000), "");
  r.want = true;
  assert.strictEqual(readySay(r, one, 0, 2000), "");
});

test("押那步提早結束才算大家按好了；時間到的照原本", async () => {
  const { readyNew, readyTake } = await load(), cut = readyNew(), timeUp = readyNew();
  readyTake(cut, view("bet", 1, 2, 7, 20000), view("run"), null, 8000);
  readyTake(timeUp, view("bet", 1, 2, 7, 20000), view("run"), null, 20100);
  assert.strictEqual(cut.cut, 7);
  assert.strictEqual(timeUp.cut, null);
});
