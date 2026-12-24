// 明天看這裡（tools/content/day/carry.cjs，決定 0203）：昨天的 carry 讀得到、缺欄位擋得住、線的上限、重跑不會變兩行
const assert = require("assert");
const C = require("../../tools/content/day/carry.cjs"), N = require("../../tools/content/day/day_new.cjs"), R = require("../../tools/content/day/brief.cjs");
const { load } = require("../load_shared.cjs"), G = load();
let passed = 0;
const T = (name, fn) => { fn(); passed++; console.log("  ✓ " + name); };
const ONE = "因為昨天門開了，今天有人進來，回不去的是那把鎖";
const good = (x = {}) => ({ one: ONE, names: [{ name: "守夜的", means: "館裡值夜的警衛" }], facts: ["門開著"], open: ["鎖去哪了"], next: "看誰進來", ...x });

T("合格的 carry 沒有錯；每一格缺了都擋", () => {
  assert.deepStrictEqual(C.carryErrors(good()), []);
  assert.deepStrictEqual(C.carryErrors(good({ names: [], open: [] })), [], "沒有新叫法、沒有開著的線也可以");
  assert.deepStrictEqual(C.carryErrors(null), ["還沒寫"]);
  [[{ one: "今天有人進來" }, "one"], [{ facts: [] }, "facts"], [{ next: " " }, "next"], [{ names: [{ name: "守夜的", means: "" }] }, "names"], [{ open: undefined }, "open"], [{ next: "待寫" }, "待寫"], [{ facts: ["台階今天剩一級"] }, "今天、昨天"], [{ open: ["昨晚的信"] }, "今天、昨天"]]
    .forEach(([x, k]) => assert.ok(C.carryErrors(good(x)).some(e => e.includes(k)), k));
});
T("開著的線超過上限就擋，剛好不擋", () => {
  const many = n => Array.from({ length: n }, (_, i) => "線" + i);
  assert.deepStrictEqual(C.carryErrors(good({ open: many(C.OPEN_MAX) })), []);
  assert.ok(C.carryErrors(good({ open: many(C.OPEN_MAX + 1) })).some(e => e.includes("最多")));
});
T("save：抄昨天的線、加新的、收舊的；順便寫 ones、hooks；重跑不會變兩行", () => {
  const L = { weeks: { "2026-W51": { carry: { d7: good({ open: ["鎖去哪了（d7）", "燈"] }) } } } }, o = { one: ONE, fact: ["鎖在抽屜"], next: "開抽屜", name: ["抽屜＝櫃台最底下那格"], keepOpen: true, close: ["鎖"], open: ["鑰匙"] };
  const r = C.saveCarry(L, G, "2026-12-21", o); // 週一：昨天是上週 d7
  assert.deepStrictEqual(r.errors, []);
  assert.deepStrictEqual(r.carry.open, ["燈", "鑰匙"]);
  assert.deepStrictEqual(r.carry.names, [{ name: "抽屜", means: "櫃台最底下那格" }]);
  C.saveCarry(L, G, "2026-12-21", { ...o, next: "換成關抽屜" });
  assert.deepStrictEqual(L.weeks["2026-W52"].hooks, ["d1：換成關抽屜"]);
  assert.deepStrictEqual(L.weeks["2026-W52"].ones, ["d1：" + ONE]);
});
T("day:brief 的「昨天留的」：印昨天留的、這週的事實和叫法、讀者不懂的字；昨天沒有就明講", () => {
  const L = { weeks: { "2026-W52": { carry: { d1: good(), d2: good({ facts: ["鎖在抽屜"], next: "開抽屜" }) } } } };
  const s = C.carryPart({ ledger: L, G, date: "2026-12-23", reads: { "2026-W52/d2": { unknownWords: ["圓痕"] } } });
  ["開抽屜", "d1：門開著", "d2：鎖在抽屜", "守夜的＝館裡值夜的警衛", "鎖去哪了", "圓痕"].forEach(x => assert.ok(s.includes(x), x));
  assert.ok(C.carryPart({ ledger: L, G, date: "2026-12-25" }).includes("昨天沒有 carry"));
});
T("day:new 的「昨天留的鉤子」先看 carry", () => {
  const L = { weeks: { "2026-W51": { hooks: ["d7：舊的"], carry: { d7: good({ next: "新的" }) } } } };
  assert.strictEqual(N.yesterdayHook(L, "2026-W52", "2026-W51", 1), "d7：新的");
});
T("劇本要有 story 和每天的 because；W51 以前不查", () => {
  const days = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map(n => ["d" + n, { because: "因為昨天的事" }])), story = { plain: "這週在講壹把鎖", who: [{ name: "守夜的", means: "警衛" }] };
  assert.deepStrictEqual(R.storyErrors("2026-W52", { ...days, story }), []);
  assert.ok(R.storyErrors("2026-W52", days).some(e => e.includes("story.plain")));
  assert.ok(R.storyErrors("2026-W52", { ...days, story: { plain: "x", who: [] } }).some(e => e.includes("story.who")));
  assert.ok(R.storyErrors("2026-W52", { ...days, d3: {}, story }).some(e => e.includes("d3")));
  assert.deepStrictEqual(R.storyErrors("2026-W51", {}), []);
});
T("day:brief：印故事、今天為什麼、必寫句，別天的不印", () => {
  const L = { weeks: {}, extend: { weeks: { "2026-W52": { dread: { day: "d2", what: "門後的影子", where: "房間" }, horror: { day: "d4", what: "別天的展品", where: "展櫃" }, script: { story: { plain: "這週在講壹把鎖", who: [{ name: "守夜的", means: "警衛" }], hide: ["鎖是誰的"] }, d2: { because: "昨天門開了", scene: "有人進來", must: [{ where: "房間", text: "門開著。" }] }, d4: { because: "x", scene: "第四天的場景", must: [] } } } } } };
  const s = R.briefText({ ledger: L, G, date: "2026-12-22", p: { weekday: 2, week: "2026-W52", beat: {}, market: {}, dayGaps: {} } });
  ["這週在講壹把鎖", "守夜的＝警衛", "鎖是誰的", "昨天門開了", "門開著。", "門後的影子", "送讀者前"].forEach(x => assert.ok(s.includes(x), x));
  ["別天的展品", "第四天的場景"].forEach(x => assert.ok(!s.includes(x), x));
});
T("day:brief：只印到今天和明天的原因；週日印下週一；「你補的」壹件事壹行（12-22 盲測）", () => {
  const days = Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map(n => ["d" + n, { because: "原因" + n, scene: "x", must: [], free: "甲。　【乙】丙。" }]));
  const L = { weeks: {}, extend: { weeks: { "2026-W52": { script: { story: { plain: "鎖", who: [{ name: "a", means: "b" }] }, ...days } }, "2026-W53": { script: { d1: { because: "下週的原因" } } } } } };
  const run = (n, led = L) => R.briefText({ ledger: led, G, date: "2026-12-" + (20 + n), p: { weekday: n, week: "2026-W52", beat: {}, market: {}, dayGaps: {} } });
  const s = run(3), z = run(7);
  ["d1 原因1", "★d3 原因3", "原因4", "你補的：甲。\n    【乙】丙。"].forEach(x => assert.ok(s.includes(x), x));
  ["原因5", "原因7"].forEach(x => assert.ok(!s.includes(x), x));
  assert.strictEqual(s.split("原因3").length, 2, "同壹個原因只印壹次");
  assert.ok(z.includes("下週一　下週的原因"));
  assert.ok(run(7, { ...L, extend: { weeks: { "2026-W52": L.extend.weeks["2026-W52"] } } }).includes("下週的劇本還沒寫"));
});
T("day:brief 週日：讀懂的 see 和兩週一段的進展都印；第 1 週、平日不印進展", () => {
  const L = { weeks: {}, extend: { weeks: { "2026-W52": { script: { d7: { scene: "門關了", must: [{ where: "讀懂", text: "門一直是你關的。", see: "門開著" }] } } } } } };
  const p = (weekday, which) => ({ weekday, week: "2026-W52", beat: {}, market: {}, dayGaps: {}, unit: { no: 3, title: "試", which } });
  const run = (w, u) => R.briefText({ ledger: L, G, date: "2026-12-" + (20 + w), p: p(w, u) });
  const s = run(7, 2);
  ["see（抄進 understand）：門開著", "這壹段的進展", "main.units 的 written"].forEach(x => assert.ok(s.includes(x), x));
  assert.ok(!run(7, 1).includes("這壹段的進展"));
  assert.ok(!run(6, 2).includes("這壹段的進展"));
});
T("day:brief 直接印內容，不叫人去翻帳本：季節線要寫什麼、收線的理智和旁白、上週看到的（12-22 盲測）", () => {
  const L = { weeks: {}, main: { core: { arc: { weeks: [{ week: "W51", 看得到: "上週的燈" }] } } }, seasonal: { lines: [{ chapters: [{ week: "2026-W52", title: "碗", tell: ["碗空了"] }] }] }, extend: { weeks: { "2026-W52": { closes: ["m-x"], cost: { day: "d7", what: "代價那行", understand: { id: "u-m-x", san: "0/1D6", sanFloor: 1, note: "寫的人看的", successAside: "(閉嘴)", failAside: "(張嘴)" } }, script: { d7: { scene: "x", must: [] } } } } } };
  const s = R.briefText({ ledger: L, G, date: "2026-12-27", p: { weekday: 7, week: "2026-W52", beat: {}, market: {}, dayGaps: {}, chapters: [{ title: "碗", line: "季" }], unit: { no: 3, title: "試", which: 2 } } });
  ["碗空了", "u-m-x", "0/1D6", "(閉嘴)", "(張嘴)", "上週的燈"].forEach(x => assert.ok(s.includes(x), x));
  assert.ok(!s.includes("代價那行"), "收線日的代價只印壹次"); assert.ok(s.includes('"sanFloor":1') && !s.includes("寫的人看的"));
});
T("定稿後補的句子（script.dN.add，決定 0206）：day:brief 會印、--strict 當天查有沒有照放、算字數、試讀的雜湊不變", () => {
  const { strictIssues } = require("../../tools/content/day/day_check.cjs"), { checkScript, scriptHash } = require("../../tools/content/story/read_check.cjs"), { scriptLengthIssues } = require("../../tools/content/day/week_check.cjs");
  const mk = add => ({ d1: { scene: "x", must: [{ where: "前情", text: "門。" }, { where: "房間", text: "卡上縫著：門是你關的。" }], add }, d7: { must: [{ where: "前情", text: "門。" }, { where: "讀懂", text: "你關的。", see: "門是你關的" }] } });
  const led = s => ({ weeks: {}, extend: { weeks: { "2027-W09": { script: s } } } }), row = { where: "公佈欄或書", text: "門是你關的", why: "d7 要引用" };
  assert.ok(checkScript(led(mk())).join().includes("只在房間"), "只在房間要擋");
  assert.ok(!checkScript(led(mk([row]))).join().includes("只在房間"), "補在 add 就過");
  assert.ok(checkScript(led(mk([Object.assign({}, row, { where: "房間" })]))).join().includes("只在房間"));
  assert.strictEqual(scriptHash(mk()), scriptHash(mk([row])));
  const p = { week: "2027-W09", weekday: 1, date: "2027-03-01", dayFile: "d1.json", dayGaps: {}, beat: {}, market: {} };
  const b = R.briefText({ ledger: led(mk([row])), G, date: "2027-03-01", p });
  assert.ok(b.includes("公佈欄或書：門是你關的　（定稿後補的，也要原樣放：d7 要引用）"), b);
  const run = day => strictIssues({ p, day, wk: {}, ledger: led(mk([row])) }).filter(e => e.includes("公佈欄或書"));
  assert.strictEqual(run({ adds: [{ text: ["門是你關的"] }] }).length, 1);
  assert.strictEqual(run({ board: "卡上寫：門是你關的。" }).length, 0);
  assert.strictEqual(run({ books: [{ pages: ["門是你關的。"] }] }).length, 0);
  assert.ok(scriptLengthIssues(led(mk([{ where: "公佈欄", text: "壹".repeat(50), why: "x" }]))).join().includes("公佈欄"));
});
T("指令列：同一個參數可以寫很多次", () => {
  assert.deepStrictEqual(C.parseArgs(["save", "--fact", "a", "--fact", "b", "--keep-open", "--next", "c"]), { cmd: "save", fact: ["a", "b"], keepOpen: true, next: "c" });
});
T("叫法提醒：第壹次出現沒帶交代、叫法裡有讀者看不懂的字（只提醒）", () => {
  const down = { name: "下面那位", means: "館底下的那隻佩佩，用頭頂著整座館" };
  const warn = (board, x = {}) => C.termWarnings({ day: { board }, names: [down], ...x });
  assert.ok(warn("代收人：替下面那位收著抱枕的人。")[0].includes("沒帶交代"));
  assert.deepStrictEqual(warn("館底下有壹隻佩佩，用頭頂著整座館。大家叫牠下面那位。"), []);
  assert.deepStrictEqual(warn("下面那位動了。", { priorText: "昨天寫過下面那位" }), [], "以前出現過就不提");
  const hat = { name: "衣帽架", means: "掛著守夜的帽子的那個帽架" };
  assert.ok(C.termWarnings({ day: null, carryNames: [hat], unknownWords: ["守夜的帽子還掛著"] })[0].includes("衣帽架"));
  assert.deepStrictEqual(C.termWarnings({ day: null, carryNames: [hat], unknownWords: ["冬天的帳"] }), []);
});
console.log(`明天看這裡（carry）：${passed} 項通過`);
