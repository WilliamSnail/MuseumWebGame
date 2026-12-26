// 同壹句重複太多天（tools/content/day/repeat_check.cjs）：node test/tools/repeat_check.test.cjs（npm test 也會跑）
const assert = require("assert");
const R = require("../../tools/content/day/repeat_check.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const line = "叫號下壹位叫完號紙條上多留了壹格空白";
const week = n => Object.fromEntries(Array.from({ length: 7 }, (_, i) => [`d${i + 1}`, { board: i < n ? `今天也壹樣。${line}。` : ["月光照在空畫框上", "雨停了大廳很安靜", "有人在樓梯口咳嗽", "櫃台的燈閃了兩下", "招領箱比昨天重", "鐘慢了三分鐘吧", "瓜子殼掉在地上"][i] }]));

T("出現三天不報", () => { assert.deepStrictEqual(R.repeatsInWeek(week(R.MAX_DAYS)), []); });
T("出現四天要報，併成壹句", () => {
  const r = R.repeatsInWeek(week(R.MAX_DAYS + 1));
  assert.strictEqual(r.length, 1); assert.ok(r[0].text.includes("多留了壹格空白")); assert.strictEqual(r[0].days, R.MAX_DAYS + 1);
});
T("同壹天出現好幾次只算壹天", () => {
  const w = { d1: { a: line, b: line, c: [line, line] }, d2: { a: line } };
  assert.deepStrictEqual(R.repeatsInWeek(w), []);
});
T("svg、英文、標點不算", () => {
  const w = Object.fromEntries([1, 2, 3, 4, 5].map(i => [`d${i}`, { art: "<svg><text>重複的字重複的字重複</text></svg>", id: "w48-plates-very-long-id" }]));
  assert.deepStrictEqual(R.repeatsInWeek(w), []);
});
T("固定的開頭不算", () => {
  const w = Object.fromEntries([1, 2, 3, 4, 5].map(i => [`d${i}`, { log: `${R.FRAMES[0]}：第${i}晚很安靜` }]));
  assert.deepStrictEqual(R.repeatsInWeek(w), []);
});
T("劇本必寫句不算", () => {
  const w = week(R.MAX_DAYS + 1), fixed = Object.fromEntries(Object.keys(w).map(d => [d, [line + "。"]]));
  assert.deepStrictEqual(R.repeatsInWeek(w, fixed), []);
});
T("現在的 repo：新週沒有違規", () => {
  const { errors } = R.checkAll();
  assert.deepStrictEqual(errors, []);
});

console.log(`${pass} passed, ${fail} failed（同壹句重複）`);
process.exit(fail ? 1 : 0);
