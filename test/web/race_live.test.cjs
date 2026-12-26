// 賽馬跑的時候那一行短字：說的事真的有發生、不會一直洗、最後幾格不說（12-26）
const { test } = require("node:test"), assert = require("node:assert");
test("四十場真的規則：兩句隔 4 秒以上、衝線前 6 格不說、每場有幾句", async () => {
  const [{ makeCheers }, { casTrackMake, CAS_TRACK_VER }, R, { raceTime }, { mulberry32 }, { CAS_RACE_LIVE }] = await Promise.all(["../../web/src/rooms/casino/race_live.js", "../../shared/casino/race_track.js", "../../shared/casino/race.js", "../../web/src/rooms/casino/race_time.js", "../../shared/core/logic.js", "../../shared/casino/text.js"].map(f => import(f)));
  const all = []; for (let g = 1; g <= 40; g++) {
    const L = 50 + g, track = casTrackMake(g, { ver: CAS_TRACK_VER, L }), c = { L, track: g, ver: CAS_TRACK_VER, wax: false, up: null, things: [], form: [1, 1, 1, 1, 1] }, run = { start: 0, ...R.casRaceRun(c, mulberry32(g)) }, time = raceTime({ ...c, runSec: R.casRaceRunSec(L), step: "run", run }), live = makeCheers(track, g), said = []; let old = "";
    for (let t = 0; t < time.end; t += 1 / 30) { const xs = [0, 1, 2, 3, 4].map(p => time.x(p, t)), s = live.say(t, xs); if (s && s !== old) { said.push([t, s]); assert.ok(Math.max(...xs) <= L - 6 + 0.01, "快衝線了還說"); if (CAS_RACE_LIVE.bridge.includes(s)) assert.ok(track.crossings.length, "沒有橋卻說過橋"); if (CAS_RACE_LIVE.climb.includes(s)) assert.ok(track.slopes.some(k => k.dir > 0), "沒有上坡"); } old = s; }
    for (let i = 1; i < said.length; i++) assert.ok(said[i][0] - said[i - 1][0] >= 3.99); all.push(said.length);
  }
  const mean = all.reduce((a, b) => a + b) / all.length; assert.ok(mean >= 1.5 && mean <= 10, "平均 " + mean + " 句：" + all.join()); console.log("每場平均", mean, "句", all.join());
});
test("有人喊到牠衝一下：寫誰喊的；名字放不下就不寫，不切名字", async () => {
  const { surgeLine } = await import("../../web/src/rooms/casino/race_live.js");
  assert.equal(surgeLine(["阿咪"], "綠"), "阿咪喊得好，綠衝了壹下！"); assert.equal(surgeLine(["阿咪", "小雨", "你"], "黑"), "阿咪、小雨等 3 人喊得好，黑衝了壹下！"); assert.equal(surgeLine([], "黑"), "黑衝了壹下！");
  assert.equal(surgeLine(["阿咪", "名字很長的館友"], "黑", 16), "阿咪等 2 人喊得好，黑衝了壹下！".length <= 16 ? "阿咪等 2 人喊得好，黑衝了壹下！" : "黑衝了壹下！"); assert.equal(surgeLine(["名字很長的館友"], "黑", 12), "黑衝了壹下！");
});
