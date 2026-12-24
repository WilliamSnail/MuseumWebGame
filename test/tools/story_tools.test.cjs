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
T("挑好的珍藏：21 天內還沒寫進那天的劇本就列，寫了就消掉，太遠的不列", () => {
  const L = add => ({ extend: { raresLater: { list: [{ date: "2030-01-17", name: "測試的畫" }, { date: "2030-03-01", name: "很遠的畫" }] }, weeks: { "2030-W03": { script: { d4: { add } } } } } });
  const rows = l => dueList({ ledger: l, spots: [], registry: { list: [] }, date: "2030-01-01", G }).filter(r => r.kind === "珍藏").map(r => r.due);
  assert.deepStrictEqual(rows(L([])), ["2030-01-17"]); assert.deepStrictEqual(rows(L([{ where: "今日特展", text: "測試的畫" }])), []);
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
T("原味只認佩佩本身的字、要在正文（12-11 審查第 7 條）", () => {
  const { pepeMissing } = require("../../tools/content/day/day_check.cjs");
  ["他吐了口氣", "雕像擦乾淨了", "戴上帽子"].forEach(t => assert.ok(pepeMissing("2026-W52", { board: t }, 2), t));
  assert.ok(pepeMissing("2026-W52", { books: [{ title: "抱枕與瓜子", lines: ["今天下雨"] }] }, 2), "書名不算");
  assert.ok(!pepeMissing("2026-W52", { books: [{ title: "雨", lines: ["有人蹲在雨裡"] }] }, 2));
});
T("W52 起沒劇本、劇本沒試讀過都擋（12-11 審查第 1 條）", () => {
  const { scriptMissing } = require("../../tools/content/day/day_check.cjs");
  const { scriptHash, SCRIPT_READERS } = require("../../tools/content/story/read_check.cjs");
  const L = s => ({ extend: { weeks: { "2026-W53": s === undefined ? {} : { script: s } } } });
  assert.deepStrictEqual(scriptMissing("2026-W51", L()), [], "W51 不查");
  assert.ok(scriptMissing("2026-W53", L())[0].includes("還沒有"));
  const days = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map(n => ["d" + n, { must: [{ where: "書", text: "第 " + n + " 天" }] }]));
  const selfcheck = Object.fromEntries(["1", "2", "3", "4", "5", "6", "7"].map(q => [q, "測試用的答案，寫在 d1"])); // 12-18 起 W53 要寫克蘇魯範本七題（read_check 的 selfcheckErrors）；這支測試 12-21 才登記進 npm test，之前沒跟上
  const s = { ...days, round: 3, readers: Object.fromEntries(SCRIPT_READERS.map(n => [n, 8])), selfcheck };
  assert.ok(scriptMissing("2026-W53", L({ ...s })).some(x => x.includes("readHash")), "沒記雜湊");
  assert.deepStrictEqual(scriptMissing("2026-W53", L({ ...s, readHash: scriptHash(s) })), []);
  assert.ok(scriptMissing("2026-W53", L({ ...s, round: 1, readHash: scriptHash(s) })).length, "只讀壹輪");
  const only1 = { d1: s.d1, round: 3, readers: s.readers }; only1.readHash = scriptHash(only1);
  assert.ok(scriptMissing("2026-W53", L(only1)).some(x => x.includes("d2、d3、d4、d5、d6、d7")), "只有 d1 要擋");
  const none = { round: 3, readers: s.readers }; none.readHash = scriptHash(none);
  assert.ok(scriptMissing("2026-W53", L(none)).some(x => x.includes("d1、")), "壹天都沒有要擋");
  const empty = { ...s, d4: { must: [] } }; empty.readHash = scriptHash(empty);
  assert.ok(scriptMissing("2026-W53", L(empty)).some(x => x.includes("缺 d4")), "空的 must 也算缺");
});
T("收尾的選擇逐欄位比，順序不同不誤擋（12-11 審查第 9 條）", () => {
  const { sameChoice } = require("../../tools/content/day/day_check.cjs");
  const a = { ask: "q", yes: { label: "是", after: "a" }, no: { label: "否", after: "b" } };
  assert.ok(sameChoice({ no: { after: "b", label: "否" }, yes: { after: "a", label: "是" }, ask: "q" }, a));
  assert.ok(!sameChoice({ ...a, ask: "x" }, a) && !sameChoice(undefined, a));
});
console.log(`${pass} passed, ${fail} failed（到期清單、本週計畫、長線藍圖）`);
if (fail) process.exit(1);
