// 到期清單（due.cjs）和長線藍圖（arc_view.cjs）
const assert = require("assert");
const { dueList, format } = require("../../tools/content/day/due.cjs");
const { render, miss } = require("../../tools/content/story/arc_view.cjs");
const G = require("../load_shared.cjs").load();
let pass = 0, fail = 0;
const T = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("✗ " + n + "：" + e.message); } };

const ledger = {
  world: { mapPlan: { list: [{ id: "m-old", name: "舊", date: "2026-11-30" }, { id: "m-soon", name: "快", date: "2026-12-14" }, { id: "m-far", name: "遠", date: "2027-01-04" }] } },
  foreshadow: [{ id: "f-open", what: "信", due: "2026-W51", closed: false }, { id: "f-done", what: "信", due: "2026-W40", closed: true }],
  main: { deliverables: { list: [{ id: "art-a", what: "圖", who: "美術", from: "2026-12-14", find: "floorplan" }] } },
};
const registry = { list: [{ id: "r-a", name: "圖", status: "planted", payoff: "2026-W50" }, { id: "r-b", name: "活", status: "live", payoff: "2026-W40" }] };
const base = { ledger, registry, spots: [], date: "2026-12-11", G };

T("四種都抓得到，太遠的和做完的不列", () => {
  assert.deepStrictEqual(dueList(base).map(r => r.id).sort(), ["art-a", "f-open", "m-old", "m-soon", "r-a"]);
});
T("過期和快到期分得出來", () => {
  const by = Object.fromEntries(dueList(base).map(r => [r.id, r.late]));
  assert.strictEqual(by["m-old"], true); assert.strictEqual(by["m-soon"], false); assert.strictEqual(by["f-open"], false);
});
T("放上地圖、檔案進了 repo 就消掉；全做完不印", () => {
  const rows = dueList(Object.assign({}, base, { spots: [{ id: "m-old" }, { id: "m-soon" }], hasFile: n => n === "floorplan" }));
  assert.ok(!rows.some(r => r.kind === "地圖" || r.id === "art-a"));
  assert.strictEqual(format([]), "");
});
const arc = { 故事: ["甲"], weeks: [{ week: "W51", 看得到: "燈|晃" }, { week: "W05（除夕）", 看得到: "鞋" }] };
T("藍圖有故事和分週，直線不會弄壞表格", () => {
  const s = render(arc, [{ what: "圖", who: "美術", from: "2026-12-14", find: "x" }]);
  assert.ok(s.includes("燈／晃") && s.includes("要交的檔") && !s.includes("undefined"));
});
T("漏看節錄只留點到的週；沒有的週會報錯", () => {
  assert.ok(miss(arc, ["W05"]).includes("鞋") && !miss(arc, ["W05"]).includes("燈"));
  assert.throws(() => miss(arc, ["W99"]));
});
const { weekPlan } = require("../../tools/content/story/week_plan.cjs");
T("下週劇本沒寫會列；寫了不列", () => {
  const L = { extend: { weeks: { "2026-W51": {}, "2026-W52": { script: {} } , "2026-W53": {} } } };
  const rows = w => dueList({ ledger: w, spots: [], registry: {}, date: "2026-12-18", G }).filter(r => r.kind === "劇本").map(r => r.id);
  assert.deepStrictEqual(rows(L), []);
  delete L.extend.weeks["2026-W52"].script;
  assert.deepStrictEqual(rows(L), ["2026-W52"]);
});
T("extend 沒排的週（2027 起）劇本沒寫也要列", () => {
  const ids = dueList({ ledger: { extend: { weeks: {} } }, spots: [], registry: {}, date: "2027-01-04", G }).filter(r => r.kind === "劇本").map(r => r.id);
  assert.deepStrictEqual(ids, ["2027-W02"]);
});
T("W52 起當天沒有佩佩的東西會擋；W51 不擋", () => {
  const { pepeMissing } = require("../../tools/content/day/day_check.cjs");
  assert.ok(pepeMissing("2026-W52", { board: "警衛把帳本闔上。" }, 2));
  assert.ok(!pepeMissing("2026-W52", { board: "佩佩蹲著，腳跟貼地。" }, 2));
  assert.ok(!pepeMissing("2026-W51", { board: "警衛把帳本闔上。" }, 2));
});
T("本週計畫：故事照藍圖、館藏照信仰線；範圍外的週不印", () => {
  const L = { main: { core: { arc: { weeks: [{ week: "W52", 看得到: "抱枕", 懂了: "墊著", 看懂: "膝蓋" }] }, relics: { line: [{ week: "2026-W52", title: "躺平經", step: "痕跡" }] } } }, extend: { weeks: { "2026-W52": {} } } };
  const s = weekPlan(L, "2026-W52");
  assert.ok(s.includes("抱枕") && s.includes("躺平經") && s.includes("劇本還沒寫"));
  assert.strictEqual(weekPlan(L, "2026-W50"), "");
  L.main.core.arc.weeks.push({ week: "2027-W01", 看得到: "紙條", 懂了: "數", 看懂: "太早" });
  L.main.core.relics.line.push({ week: "2027-W09", title: "最後一頁", step: "祂" });
  assert.ok(weekPlan(L, "2027-W01").includes("紙條") && weekPlan(L, "2027-W09").includes("最後一頁"));
});
console.log(`${pass} passed, ${fail} failed（到期清單、本週計畫、長線藍圖）`);
if (fail) process.exit(1);
