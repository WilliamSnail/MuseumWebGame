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
