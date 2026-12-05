// tools/dev/qa/qa_copy.cjs 的純函式（跟單的模擬器實測腳本）：node test/tools/qa_copy.test.cjs
const assert = require("assert");
const { load } = require("../load_shared.cjs");
const { parseRels, usDoc, fullTime } = require("../../tools/dev/qa/qa_copy.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const G = load(), IDS = ["greeneye", "redclaw"];

T("parseRels：代號=倍數；不認得的代號、不是正數都擋", () => {
  assert.deepStrictEqual(parseRels(["greeneye=1.2", "redclaw=0.5"], IDS), { greeneye: 1.2, redclaw: 0.5 });
  for (const bad of ["nope=1", "greeneye=0", "greeneye=-1", "greeneye", "greeneye=abc"]) assert.throws(() => parseRels([bad], IDS), bad);
});
T("usDoc：沒寫到的支照舊；換了壹天回到 1；休市沒有開盤分鐘", () => {
  const a = usDoc(null, "2026-12-01", IDS, 10, { redclaw: 1.2 });
  assert.strictEqual(a.openIdx, 0); assert.strictEqual(a.ser.greeneye.length, 11); assert.strictEqual(a.ser.redclaw[10], 1.2); assert.strictEqual(a.ser.greeneye[0], 1);
  const b = usDoc(a, "2026-12-01", IDS, 10, { greeneye: 0.9 });
  assert.strictEqual(b.ser.redclaw[0], 1.2); assert.strictEqual(b.ser.greeneye[0], 0.9);
  assert.strictEqual(usDoc(a, "2026-12-02", IDS, 10, {}).ser.redclaw[0], 1);
  const c = usDoc(b, "2026-12-01", IDS, 10, {}, true);
  assert.strictEqual(c.openIdx, null); assert.strictEqual(c.closed, true);
});
T("usDoc 做出來的文件，伺服器的規則吃得下：開盤中、價 ＝ 開盤價 × 倍數", () => {
  const day = "2026-12-01", t = Date.parse("2026-12-01T23:00:00+08:00"), ids = G.US_IDS;
  const house = G.casHouseFix(G.casHouseNew(), day).house; G.casStockHouseFix(house); G.casStockRoll(house, day, {}, {});
  const base = house.stk.px.redclaw;
  G.casStockUsApply(house, usDoc(null, day, ids, G.mkLen("us", day), { redclaw: 1.5 }), day, t);
  assert.strictEqual(house.stk.us.st, "open");
  assert.ok(Math.abs(house.stk.px.redclaw / base - 1.5) < 0.01, `${house.stk.px.redclaw} / ${base}`);
});
T("fullTime：往下取到整 syncMin 分鐘（copyRun 那次會全部掃壹遍）", () => {
  const t = Date.parse("2026-12-01T22:07:31+08:00"), f = fullTime(t, 10);
  assert.ok(f <= t && t - f < 600000); assert.strictEqual(Math.floor(f / 60000) % 10, 0);
});
console.log(`${pass} passed, ${fail} failed（qa_copy）`);
process.exit(fail ? 1 : 0);
