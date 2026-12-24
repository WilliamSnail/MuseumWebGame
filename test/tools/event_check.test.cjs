// 劇情大事表的檢查（tools/content/story/event_check.cjs）：node test/tools/event_check.test.cjs（npm test 也會跑）
const assert = require("assert");
const C = require("../../tools/content/story/event_check.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const ev = (id, week, day, extra = {}) => ({ id, what: id, week, day, ...extra });
const ledger = (events, rows = [], scripts = []) => ({ main: { core: { events, arc: { weeks: rows } } }, extend: { weeks: Object.fromEntries(scripts.map(w => [w, { script: {} }])) } });
const run = (L, days = {}) => C.eventErrors(L, days).join("\n");

T("週的換算：跨年、週表的寫法", () => {
  assert.strictEqual(C.prevWeek("2027-W01"), "2026-W53");
  assert.strictEqual(C.prevWeek("2027-W07"), "2027-W06");
  assert.strictEqual(C.arcWeek("W53"), "2026-W53");
  assert.strictEqual(C.arcWeek("W06（除夕後，草案）"), "2027-W06");
});
T("需要的事還沒發生就擋（名牌比取名早）", () => {
  const L = ledger([ev("plate", "2027-W07", "d1", { needs: ["named"] }), ev("named", "2027-W07", "d7")]);
  assert.ok(run(L).includes("排在它前面"));
  assert.ok(run(ledger([ev("a", "2027-W01", "d1", { needs: ["nope"] })])).includes("不在大事表"));
});
T("同一件事記兩次就擋", () => assert.ok(run(ledger([ev("hat", "2026-W53", "d7"), ev("hat", "2027-W05", "d6")])).includes("只發生一次")));
T("週表寫的週跟大事表不一樣就擋（週表停在舊版）", () => {
  const L = ledger([ev("hat", "2026-W53", "d7")], [{ week: "W05（除夕）", does: ["hat"] }]);
  assert.ok(run(L).includes("週表說"));
});
T("原句比排定的日子早出現、那天沒有，都擋；寫對的過", () => {
  const L = ledger([ev("hat", "2027-W01", "d2", { words: ["帽子在你頭上"] })]);
  assert.ok(run(L, { "2027-W01 d1": "帽子在你 頭上" }).includes("就寫出來了"));
  assert.ok(run(L, { "2027-W01 d2": "別的字" }).includes("沒有 words"));
  assert.strictEqual(run(L, { "2027-W01 d2": "帽子在你頭上", "2027-W01 d3": "帽子在你頭上" }), "");
});
T("新的週要靠上一週的事；定稿的週不查", () => {
  const rows = [{ week: "W06", does: ["b"] }];
  const a = ev("a", "2027-W05", "d7");
  assert.strictEqual(run(ledger([a, ev("b", "2027-W06", "d1", { needs: ["a"] })], rows, ["2027-W06"])), "");
  assert.ok(run(ledger([a, ev("b", "2027-W06", "d1")], rows, ["2027-W06"])).includes("對調也不會壞"));
  assert.ok(run(ledger([], [], ["2027-W06"])).includes("沒有這週的事"));
  assert.ok(run(ledger([a, ev("b", "2027-W06", "d1", { needs: ["a"] })], [], ["2027-W06"])).includes("週表沒寫"));
  assert.strictEqual(run(ledger([], [], ["2027-W01"])), "");
});
T("館外：要接館裡、要接館外上一件、每週至少一件、地圖要先有那個點", () => {
  const mk = (evs) => { const L = ledger(evs); L.world = { mapPlan: { list: [{ id: "m-port", name: "港", date: "2026-12-28" }, { id: "m-late", name: "晚", date: "2027-03-01" }] } }; return run(L); };
  const a = ev("a", "2027-W01", "d1"), o1 = ev("o1", "2027-W01", "d2", { spot: "m-port", needs: ["a"] });
  assert.strictEqual(mk([a, o1]), "");
  assert.ok(mk([a, ev("o1", "2027-W01", "d2", { spot: "m-port" })]).includes("沒有接到館裡"));
  assert.ok(mk([a, o1, ev("o2", "2027-W01", "d3", { spot: "m-port", needs: ["a"] })]).includes("沒有接到館外的上一件"));
  assert.ok(mk([a, o1, ev("b", "2027-W02", "d1", { needs: ["a"] })]).includes("這週館外沒有事"));
  assert.ok(mk([a, ev("o1", "2027-W01", "d2", { spot: "m-late", needs: ["a"] })]).includes("才有這個點"));
  assert.ok(mk([a, ev("o1", "2027-W01", "d2", { spot: "m-x", needs: ["a"] })]).includes("不在 world.mapPlan"));
  assert.strictEqual(C.dateOf(ev("x", "2027-W05", "d5")), "2027-02-05");
});
T("大事的 task：提示不能說出地名，格式要對；day:new 放進那天，改了字會擋", () => {
  const spot = { name: "舊街（門牌）" }, t = { giver: "postman", says: "那排門牌，少了壹塊。", done: "就是那裡。" };
  assert.deepStrictEqual(C.mapTaskErrors(Object.assign({}, t, { says: "你去看有燈的地方。" }), spot), []);
  assert.ok(C.mapTaskErrors(t, spot).join().includes("說出了地名「門牌」"));
  assert.ok(C.mapTaskErrors(Object.assign({}, t, { says: "港邊怪怪的。" }), { name: "港" }).join().includes("說出了地名「港」"));
  assert.deepStrictEqual(C.mapTaskErrors(Object.assign({}, t, { says: "有壹張起霧。" }), { name: "別的館的章（霧）" }), []);
  assert.ok(C.mapTaskErrors({ says: "x".repeat(41) }, spot).join().includes("giver") && C.mapTaskErrors({ says: "x".repeat(41) }, spot).join().includes("40 字"));
  assert.ok(C.mapTaskErrors(Object.assign({}, t, { at: "m-a" }), spot).join().includes("多了「at」"));
  assert.strictEqual(C.mapTaskErrors("去看看", spot).length, 1);
  const { mapJobOf } = require("../../tools/content/day/day_lib.cjs"), { skeleton } = require("../../tools/content/day/day_new.cjs"), { strictIssues } = require("../../tools/content/day/day_check.cjs");
  const L = ledger([ev("o1", "2030-W10", "d3", { spot: "m-port", task: t }), ev("o2", "2030-W10", "d4", { spot: "m-port" })]);
  assert.strictEqual(mapJobOf(L, "2030-W10", 3).at, "m-port"); assert.strictEqual(mapJobOf(L, "2030-W10", 4), null); assert.strictEqual(mapJobOf({}, "2030-W10", 3), null);
  const p = { weekday: 3, week: "2030-W10", date: "2030-03-06", market: { weekend: false } }, d = skeleton(p, null, L), got = d.daily.filter(x => x.kind === "map");
  assert.strictEqual(got.length, 1); assert.strictEqual(got[0].says, t.says); assert.ok(got[0].id); assert.strictEqual(d.daily.length, 6);
  const bad = daily => strictIssues({ p: Object.assign({ dayFile: "d3.json", dayGaps: {} }, p), day: Object.assign({}, d, { daily }), wk: {}, ledger: L, opts: {}, src: "" }).join("\n");
  assert.ok(!/去地圖上找/.test(bad(d.daily))); assert.ok(/去地圖上找/.test(bad([]))); assert.ok(/去地圖上找/.test(bad([Object.assign({}, got[0], { says: "改過的" })])));
});
T("館外寫到那天，地圖的點要換句子", () => {
  const L = ledger([ev("o1", "2027-W02", "d3", { spot: "m-port", line: "新的一句" })]), S = more => [{ id: "m-port", from: "2026-12-28", line: "舊", more }];
  assert.strictEqual(C.mapLineErrors(L, {}, S()).length, 0);
  assert.strictEqual(C.mapLineErrors(L, { "2027-W02 d3": "x" }, S()).length, 1);
  assert.strictEqual(C.mapLineErrors(L, { "2027-W02 d3": "x" }, S([{ from: "2027-01-13", line: "新的一句" }])).length, 0);
});
T("帳本每件寫了提示的，到那天骨架都放得進去（同一天有地下的任務也一樣）", () => {
  const L = JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "..", "..", "content", "story", "帳本.json"), "utf8")), { skeleton } = require("../../tools/content/day/day_new.cjs"), list = L.main.core.events.filter(e => e.task);
  assert.ok(list.length >= 14);
  list.forEach(e => { const n = +e.day.slice(1), d = skeleton({ weekday: n, week: e.week, date: C.dateOf(e), market: { weekend: n > 5 } }, null, L), got = d.daily.filter(t => t.kind === "map"); assert.ok(got.length === 1 && got[0].at === e.spot && got[0].says === e.task.says && d.daily.length === 6, `${e.id} ${C.dateOf(e)}`); });
});
T("現在的帳本是綠的", () => assert.deepStrictEqual(C.checkAll(), []));
console.log(`event_check: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
