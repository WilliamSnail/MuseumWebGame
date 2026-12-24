// 小房間哪天開（web/src/panels/ui_walk.js 的 WALK_FROM）要跟帳本的劇本同一天
// 哪一天不寫在這裡：從帳本找出寫到這間房的那天，再用週次算日期。劇本搬日子，這支會擋
const { test } = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path");
const { dateOf } = require("../../tools/content/story/event_check.cjs");
const read = p => fs.readFileSync(path.join(__dirname, "../..", p), "utf8");
const weeks = JSON.parse(read("content/story/帳本.json")).extend.weeks;
const days = Object.keys(weeks).flatMap(week => Object.entries(weeks[week].script || {})
  .filter(([, s]) => s && Array.isArray(s.must) && s.must.some(m => m.where === "房間" && /黑白格.*三步/.test(m.text))).map(([day]) => ({ week, day })));
test("小房間開的日期跟帳本同一天", () => {
  assert.strictEqual(days.length, 1, `帳本裡寫到小房間的要剛好一天，現在 ${days.length} 天：句子改過的話，這支的找法也要跟著換`);
  const from = (read("web/src/panels/ui_walk.js").match(/WALK_FROM = "(\d{4}-\d{2}-\d{2})"/) || [])[1];
  assert.ok(from === dateOf(days[0]), "ui_walk.js 的 WALK_FROM 跟帳本不是同一天：照帳本改（哪天看 content/story/帳本.json 的 script）");
});
