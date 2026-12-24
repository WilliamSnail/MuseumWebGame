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
// 推開以後的字放在 web/public/walk/after.json，跟圖壹起放才會有；有放就要跟帳本那天的原句一樣，圖也要齊
test("推開以後的字跟帳本一樣，圖都有放", { skip: !fs.existsSync(path.join(__dirname, "../../web/public/walk/after.json")) }, () => {
  const d = JSON.parse(read("web/public/walk/after.json")), { week, day } = days[0], lines = weeks[week].script[day].must.map(m => m.text);
  for (const k of ["first", "look", "out"]) for (const t of d[k].text) assert.ok(lines.includes(t), k + " 有一句跟帳本不一樣：照帳本改 after.json");
  for (const f of [d.pic, ...d.layers.map(l => l.src), "step1.jpg", "step2.jpg", "step3.jpg"]) assert.ok(fs.existsSync(path.join(__dirname, "../../web/public/walk", f)), "少了 web/public/walk/" + f);
});
