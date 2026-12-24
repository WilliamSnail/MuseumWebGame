// 大廳導覽圖上有幾天才有的小東西（web/src/rooms/lobby/lobby_traces.js）：哪天出現、哪天收掉、放在圖裡面、不能按
const { test } = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const { load } = require("../load_shared.cjs");
const read = p => fs.readFileSync(path.join(__dirname, "../..", p), "utf8"), src = read("web/src/rooms/lobby/lobby_traces.js");
// 這支要瀏覽器才跑得起來：只拿出日期表和 tracesOn 來算
const { LOBBY_TRACES, tracesOn } = new Function(src.slice(src.indexOf("export const LOBBY_TRACES"), src.indexOf("function mountTraces")).replace(/export /g, "") + "return { LOBBY_TRACES, tracesOn };")();
const at = s => tracesOn(load().taipeiDay(Date.parse(s + ":00+08:00"))).map(t => t.id).join();
test("早上 05:00 出現、05:00 收掉（台灣時間）", () => {
  for (const [when, want] of [["2027-01-09T04:59", ""], ["2027-01-09T05:00", "bead"], ["2027-01-11T04:59", "bead"], ["2027-01-11T05:00", ""], ["2027-01-22T05:00", "shells"], ["2027-01-24T23:00", "shells"], ["2027-01-25T05:00", ""], ["2027-02-04T05:00", "corner"], ["2027-02-05T05:00", ""], ["2027-02-25T05:00", "stain"], ["2027-02-28T05:00", ""]])
    assert.strictEqual(at(when), want, when);
});
test("現在到二月底，同壹天最多壹樣；每樣都有圖、都小、都在圖裡面", () => {
  for (let ms = Date.parse("2026-12-24T12:00Z"); ms < Date.parse("2027-03-10T12:00Z"); ms += 86400000) assert.ok(tracesOn(new Date(ms).toISOString().slice(0, 10)).length <= 1);
  for (const t of LOBBY_TRACES) {
    assert.ok(src.includes(`\n  ${t.id}: { box:`), t.id);
    for (const [[x, y, w], W, H] of [[t.land, 1024, 572], [t.port, 572, 1024]]) assert.ok(w <= W * .12 && x - w / 2 > 0 && x + w / 2 < W && y > 0 && y < H, t.id);
  }
});
test("只是畫：不擋點擊、報讀軟體不念", () => {
  assert.match(read("web/src/css/rooms/lobby_layer.css"), /\.l2-trace \{[^}]*pointer-events: none/); assert.match(src, /"aria-hidden": "true"/);
});
