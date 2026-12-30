// 撥日期的 fake_date.cjs：撥過以後，Date 用起來要跟真的一樣，只有「現在」不同。
// 要擋住的：測試自己再包一層 Date（class extends Date）時，包的那層不見了。12-26 餐車的測試因此只在台灣半夜 0～5 點沒過，擋掉一次部署。
const { test } = require("node:test"), assert = require("node:assert"), vm = require("vm"), { SRC } = require("./fake_date.cjs");
const DAY = 864e5, box = () => { const c = vm.createContext({}); vm.runInContext(SRC(DAY), c); return code => vm.runInContext(code, c); };

test("「現在」撥到明天；自己寫的日期不動", () => {
  const run = box(), near = v => Math.abs(v - Date.now() - DAY) < 5000;
  assert.ok(near(run("Date.now()"))); assert.ok(near(run("new Date().getTime()"))); assert.ok(near(run("Date.parse(Date())")));
  assert.strictEqual(run("new Date(0).getTime()"), 0); assert.strictEqual(run("new Date(2026, 0, 2).getDate()"), 2); assert.ok(run("new Date() instanceof Date && new Date().constructor === Date"));
});
test("再包一層 Date：改過的方法還在，也還是撥過的時間", () => {
  const run = box(); run('class Mine extends Date { toDateString() { return "明天"; } } globalThis.Mine = Mine;');
  assert.strictEqual(run("new Mine().toDateString()"), "明天"); assert.ok(run("new Mine() instanceof Mine")); assert.ok(Math.abs(run("new Mine().getTime()") - Date.now() - DAY) < 5000); assert.strictEqual(run("new Mine(0).getTime()"), 0);
});
