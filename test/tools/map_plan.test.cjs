// 館外地圖的計畫表工具（tools/content/story/map_plan.cjs）：node test/tools/map_plan.test.cjs
const assert = require("assert"), M = require("../../tools/content/story/map_plan.cjs");
let pass = 0, fail = 0;
const T = (n, f) => { try { f(); pass++; } catch (e) { fail++; console.log(`✗ ${n}：${e.message}`); } };
const base = () => ({
  main: { core: { arc: { weeks: [{ week: "W01", does: ["a", "o1"] }, { week: "W02", does: ["b"] }] }, events: [
    { id: "a", what: "館裡的事", week: "2027-W01", day: "d1", needs: [] },
    { id: "o1", what: "館外的事", week: "2027-W01", day: "d2", needs: ["a"], spot: "m-port", line: "第壹句" },
    { id: "b", what: "館裡第二件", week: "2027-W02", day: "d1", needs: ["a"] }] } },
  world: { mapPlan: { list: [{ id: "m-port", name: "港", date: "2026-12-28" }, { id: "m-cafe", name: "咖啡店", date: "2026-11-16" }] } } });
const ids = L => L.main.core.events.map(e => e.id), does = (L, i) => L.main.core.arc.weeks[i].does;

T("日期換成第幾週第幾天（跨年也對）", () => {
  assert.deepStrictEqual(M.whenOf("2026-12-28"), { week: "2026-W53", day: "d1" });
  assert.deepStrictEqual(M.whenOf("2027-01-03"), { week: "2026-W53", day: "d7" });
  assert.deepStrictEqual(M.whenOf("2027-01-04"), { week: "2027-W01", day: "d1" });
  assert.throws(() => M.whenOf("3/4"), /日期要像/);
});
T("加一件：大事表照日期排好，週表的 does 也補上，不動原來那份", () => {
  const L0 = base(), r = M.change(L0, { add: { id: "o2", what: "咖啡店的事", date: "2027-01-13", spot: "m-cafe", line: "新的一句", needs: ["b", "o1"], task: { giver: "postman", says: "杯子少了。", done: "就是那裡。" } } });
  assert.deepStrictEqual(r.bad, []); assert.deepStrictEqual(ids(r.L), ["a", "o1", "b", "o2"]); assert.deepStrictEqual(does(r.L, 1), ["b", "o2"]); assert.strictEqual(ids(L0).length, 3);
  assert.strictEqual(r.L.main.core.events[3].week, "2027-W02"); assert.ok(!("date" in r.L.main.core.events[3]));
});
T("加錯的不收：沒寫句子、提示說出地名、沒接到前面、那天已經上線", () => {
  const add = (x, o) => M.change(base(), { add: Object.assign({ id: "o2", what: "事", date: "2027-01-13", spot: "m-cafe", line: "句", needs: ["b", "o1"] }, x) }, o).bad.join("\n");
  assert.ok(/要有 spot/.test(add({ line: "" }))); assert.ok(/說出了地名「咖啡店」/.test(add({ task: { giver: "postman", says: "去咖啡店。", done: "好。" } })));
  assert.ok(/沒有接到館外的上一件/.test(add({ needs: ["b"] }))); assert.ok(/改不了/.test(add({}, { written: w => w === "2027-W02" })));
});
T("改到別天：兩個地方一起改；改到需要的事前面會擋", () => {
  const r = M.change(base(), { move: { id: "o1", date: "2027-01-12" } }); assert.deepStrictEqual(does(r.L, 0), ["a"]); assert.deepStrictEqual(does(r.L, 1), ["b", "o1"]); assert.ok(r.did[0].includes("2027-01-05 → 2027-01-12"));
  assert.ok(M.change(base(), { move: { id: "zz", date: "2027-01-12" } }).bad[0].includes("沒有「zz」"));
  const L = base(); L.main.core.events[1].needs = ["b"]; L.main.core.events[1].week = "2027-W02"; assert.ok(M.change(L, { move: { id: "o1", date: "2027-01-05" } }).bad.join().includes("排在它前面"));
});
T("寫提示：沒寫誰說的就是郵差；一週超過 2 個會擋", () => {
  const t = { says: "水邊有人在等。", done: "就是那裡。" }, r = M.change(base(), { task: { o1: t } }); assert.deepStrictEqual(r.bad, []); assert.strictEqual(r.L.main.core.events[1].task.giver, "postman");
  const more = [3, 4].map(i => ({ id: "x" + i, what: "事", date: `2027-01-0${i + 3}`, spot: "m-cafe", line: "句", needs: ["a", "o1"], task: Object.assign({ giver: "postman" }, t) }));
  assert.ok(M.change(r.L, { add: more }).bad.join().includes("一週最多 2 個"));
});
T("表：看得到不會變的地方、七天內還沒寫提示的", () => { const s = M.table(base(), "2027-01-01"); assert.ok(s.includes("01-05 週二　o1　還沒寫提示")); assert.ok(s.includes("一次都不會變的 1 個：咖啡店")); assert.ok(s.includes("七天內要用、還沒寫提示的：2027-01-05 o1")); });
console.log(`map_plan: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
