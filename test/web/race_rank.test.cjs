// 佩佩賽跑的名次欄要讀跑道演到的名次（12-26：畫面上最後壹名，名次欄卻寫第 2）。
const { test } = require("node:test"), assert = require("node:assert"), fs = require("node:fs"), path = require("node:path");
const read = f => fs.readFileSync(path.join(__dirname, "../../web/src/rooms/casino", f), "utf8");
test("名次欄用跑道的 standing()，不自己算、不讀測試用的 peek()", () => {
  const ui = read("ui_casino_race.js");
  assert.match(ui, /function updateRank[\s\S]{0,200}st\.track\.standing\(\)\.order/);
  assert.doesNotMatch(ui, /\.peek\(/);
  assert.match(ui, /standing: \(\) =>/, "平面跑道也要有 standing()");
  assert.match(read("race_3d.js"), /standing/, "立體跑道要有 standing()");
});
test("接伺服器：聽兩份畫面、時間用伺服器的、關掉要說走了", () => {
  const ui = read("ui_casino_race.js");
  for (const re of [/"raceView\/now"/, /raceView\/u\/\$\{NET\.me\.id\}/, /now: nowMs/, /act: "leave"/, /act: "tick"/]) assert.match(ui, re);
  assert.doesNotMatch(ui, /\b(v\.until|run\.start)\s*-\s*Date\.now\(\)|Date\.now\(\)\s*-\s*v\.run\.start/, "倒數和開跑不能用手機自己的時間");
});
// 12-27：平面跑道的 standing() 只回名次，小圖讀不到位置，跑的時候整頁重畫一直斷掉
test("平面跑道的 standing() 跟立體跑道的欄位一樣，小圖沒有位置也不丟錯", async () => {
  const { flatStanding } = await import("../../web/src/rooms/casino/race_time.js"), body = read("race_3d.js").match(/function standing\(\) \{[\s\S]*?\n {2}\}/)[0];
  const keys = [...body.matchAll(/return \{ (.*) \};/g)].map(m => [...m[1].matchAll(/(?:^|, )(at|pos|home|order)\b/g)].map(x => x[1]).sort());
  assert.ok(keys.length === 2 && keys.every(k => k.length === 4), "立體跑道的 standing() 改寫法了，這條要跟著改");
  const s = flatStanding([3.5, 10, 0, 10, 7], 10);
  assert.deepEqual(Object.keys(s).sort(), keys[1]);
  assert.deepEqual(s, { at: [3, 10, 0, 10, 7], pos: [3.5, 10, 0, 10, 7], home: [false, true, false, true, false], order: [1, 3, 4, 0, 2] });
  assert.match(read("ui_casino_race.js"), /standing: \(\) => flatStanding\(now, L\)/);
  assert.match(read("race_minimap.js"), /function moveDots\(el, t, at\) \{\n\s*if \(!Array\.isArray\(at\)\) return;/);
});
