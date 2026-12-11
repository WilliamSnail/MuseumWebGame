// 線的總表和「新拼圖」檢查（tools/content/story/story_board.cjs、read_check.cjs，12-11）
const assert = require("assert");
const { board, arcLines, mysteryLines, closeIssues } = require("../../tools/content/story/story_board.cjs");
const { before } = require("../../tools/content/story/player_text.cjs");
const { checkScript } = require("../../tools/content/story/read_check.cjs");
let pass = 0, fail = 0;
const T = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("✗ " + n + "：" + e.message); } };

const rows = [
  { week: "2026-W47", day: 1, where: "房間", text: "手套的尺寸跟你的手壹樣", live: true },
  { week: "2026-W51", day: 7, where: "書", text: "牠壹直沒有站起來。站起來，你會掉下去。", live: true },
  { week: "2026-W52", day: 2, where: "房間", text: "手套又掛出來了", live: false },
];
const reg = { list: [{ id: "glove", name: "手套", words: ["手套"], status: "live", payoff: "2027-W01" }, { id: "gone", name: "不收了", words: ["手套"], status: "dropped" }] };

T("總表：最後看到只算上線的，下一次取劇本，太久沒出現會提醒，不收的不列", () => {
  const r = board({ rows, registry: reg, today: "2026-12-19", nowWeek: "2026-W51" });
  assert.strictEqual(r.lines.length, 1);
  assert.strictEqual(r.lines[0].last.week, "2026-W47");
  assert.strictEqual(r.lines[0].next.week, "2026-W52");
  assert.strictEqual(r.lines[0].quiet, 4);
  assert.ok(r.warnings.some(x => x.includes("glove")));
});
T("收線週：collect 和 closeBy 不一樣會擋，一樣不擋", () => {
  const L = week => ({ mysteries: { list: [{ id: "m-x", closeBy: "2026-W50" }] }, extend: { collect: { rows: [{ kind: "謎", under: "m-x", week }] } } });
  assert.strictEqual(closeIssues(L("2026-W52")).length, 1);
  assert.deepStrictEqual(closeIssues(L("2026-W50")), []);
});
T("新拼圖：沒寫、翻不到舊句都擋；翻得到就過；只看更早的週", () => {
  const L = n => ({ extend: { weeks: { "2026-W52": { script: { new: n, d1: { must: [] } } } } } });
  const fact = "牠不是蹲著，是跪著，要有人墊。";
  assert.ok(checkScript(L(undefined), rows).some(x => x.includes("fact")));
  assert.ok(checkScript(L({ fact, flips: "沒有人看過的壹句話" }), rows).some(x => x.includes("找不到")));
  assert.ok(checkScript(L({ fact, flips: "手套又掛出來了" }), rows).some(x => x.includes("找不到")), "同一週的不算舊句");
  assert.deepStrictEqual(checkScript(L({ fact, flips: "牠壹直沒有站起來" }), rows), []);
  assert.strictEqual(before(rows, "2026-W51").length, 1);
});
T("禁書掛上架週：還沒上架的也算在它那一週，跟書同名的看懂跟著走", () => {
  const { load } = require("../../tools/content/story/player_text.cjs");
  const G = require("../load_shared.cjs").load();
  const rs = load({ G, today: "2026-12-01", ledger: { extend: { weeks: {} } } }).rows;
  const late = G.BOOK_SEQUELS.find(b => b.need === "from:2026-12-23");
  const mine = rs.filter(r => r.on === "2026-12-23");
  assert.ok(late && mine.length && mine.every(r => r.week === "2026-W52" && !r.live));
  assert.ok(!before(rs, "2026-W52").some(r => r.on === "2026-12-23"));
  assert.ok(before(rs, "2026-W53").some(r => r.on === "2026-12-23"));
});
T("支線：停掉的不列，沒排下一步的提醒", () => {
  const r = arcLines({ sideArcs: { list: [{ id: "a", plan: { "2026-W53": "x" } }, { id: "b", plan: { "2026-W40": "x" } }, { id: "c", stop: "不走了" }] } }, "2026-W51");
  assert.deepStrictEqual(r.lines.map(l => l.id), ["a", "b"]);
  assert.strictEqual(r.warnings.length, 1);
});
T("謎：收掉的不列，過期沒收的提醒", () => {
  const r = mysteryLines({ mysteries: { list: [{ id: "a", status: "open", closeBy: "2026-W50" }, { id: "b", status: "open", closeBy: "2026-W52" }, { id: "c", status: "closed", closeBy: "2026-W40" }] } }, "2026-W51");
  assert.deepStrictEqual(r.lines.map(m => m.id), ["a", "b"]);
  assert.strictEqual(r.warnings.length, 1);
});

console.log(`線的總表和新拼圖：${pass} 過，${fail} 沒過`);
process.exit(fail ? 1 : 0);
