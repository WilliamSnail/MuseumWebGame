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
T("現在的帳本是綠的", () => assert.deepStrictEqual(C.checkAll(), []));
console.log(`event_check: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
