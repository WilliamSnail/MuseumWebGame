// 原味量測（tools/content/story/flavor.cjs，12-11）：量法、每天有沒有佩佩的東西、警告、跳過帳本的謎底欄位
const assert = require("assert");
const { measure, dayHasPepe, warn, strings, LIMIT } = require("../../tools/content/story/flavor.cjs");
let pass = 0, fail = 0;
const T = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("✗ " + n + "：" + e.message); } };

T("第 2 代禁書那樣的三句：佩佩、迷因、括號都量得到", () => {
  const m = measure(["作者在莫斯科住了八年。\n每天早上，窗外都蹲著壹隻佩佩，腳跟貼地，穿著運動服。", "(你發現自己也蹲了下來)"]);
  assert.strictEqual(m.lines, 3);
  assert.ok(m.pepe > 0 && m.meme > 0);
  assert.strictEqual(m.asides.length, 1);
  assert.ok(m.top.some(x => x.startsWith("蹲")));
});
T("跑團規則字：理智、1D6、扣拾都算", () => {
  assert.strictEqual(measure(["理智值扣拾"]).rule, 100);
  assert.strictEqual(measure(["讀了要擲 1D6"]).rule, 100);
  assert.strictEqual(measure(["今天天氣很好"]).rule, 0);
});
T("一天有沒有佩佩的東西：提到佩佩或任一樣迷因的東西就算", () => {
  assert.ok(dayHasPepe(["櫃台後面蹲著壹個人"]));
  assert.ok(dayHasPepe(["佩佩今天沒來"]));
  assert.ok(!dayHasPepe(["警衛換了新電池。"]));
});
T("警告：沒佩佩的那天、沒括號、句子太長、沒規則字", () => {
  const long = "壹".repeat(LIMIT.avgLen * 3);
  const days = [["d1", ["佩佩蹲著"]], ["d2", [long]]];
  const w = warn(days, measure(days.flatMap(d => d[1])));
  assert.ok(w.some(x => x.startsWith("d2")));
  assert.ok(w.some(x => x.includes("括號")));
  assert.ok(w.some(x => x.includes("平均")));
  assert.ok(w.some(x => x.includes("規則 15")));
  const ok = [["d1", ["佩佩蹲著，理智 1D6", "(你覺得這很合理)"]]];
  assert.deepStrictEqual(warn(ok, measure(ok[0][1])), []);
});
T("帳本的謎底欄位不算進來", () => {
  const got = strings({ must: [{ where: "書", text: "帽子在動。" }], truth: "這是謎底的字", understood: ["讀懂的字"], note: "寫劇本的備註" });
  assert.deepStrictEqual(got, ["帽子在動。"]);
});
T("命令列：跑得起來、印出基準（不檢查數字，數字跟著劇情變）", () => {
  const { execFileSync } = require("../../tools/dev/child.cjs");
  const text = String(execFileSync(process.execPath, [require("path").join(__dirname, "../../tools/content/story/flavor.cjs"), "--week", "2000-W01"], { encoding: "utf8" }));
  assert.ok(text.includes("基準"), text.slice(0, 200));
});
T("每天排程用：沒有佩佩的東西、週三館藏日沒放、週日看整週", () => {
  const { dayFlavor, relicTitle } = require("../../tools/content/story/flavor.cjs");
  assert.strictEqual(relicTitle("館藏日 d3：禁書《躺平經》。本經共壹頁"), "躺平經");
  const plain = { books: [{ title: "值班表", text: "警衛換了新電池。" }] };
  assert.ok(dayFlavor({ day: plain, weekday: 2 }).warnings.some(x => x.includes("沒有佩佩")));
  const wed = { books: [{ title: "今日", text: "佩佩蹲著。" }] };
  assert.ok(dayFlavor({ day: wed, weekday: 3, relic: "禁書《躺平經》" }).warnings.some(x => x.includes("館藏日")));
  const wedOk = { books: [{ title: "躺平經", text: "佩佩說：不要站起來。" }] };
  assert.ok(!dayFlavor({ day: wedOk, weekday: 3, relic: "禁書《躺平經》" }).warnings.some(x => x.includes("館藏日")));
  const sun = dayFlavor({ day: wedOk, weekDays: { 7: wedOk }, weekday: 7 });
  assert.ok(sun.warnings.some(x => x.includes("規則 14")) && sun.warnings.some(x => x.includes("規則 15")));
  assert.deepStrictEqual(dayFlavor({ day: null, weekday: 2 }).warnings, []);
});
T("信仰線：一次一步、祂不能提早、links 要找得到", () => {
  const { lineCheck } = require("../../tools/content/story/flavor.cjs");
  const reg = { list: [{ id: "guard" }] }, map = { spots: [{ id: "m-sluice" }] };
  const led = (line) => ({ taskGivers: [{ id: "clerk" }], mysteries: [{ id: "m-capital" }], main: { core: { relics: { line } } } });
  assert.ok(lineCheck({}, reg, map).warnings[0].includes("還沒有"));
  const ok = lineCheck(led([{ week: "2026-W52", title: "躺平經", step: "痕跡", links: ["guard", "m-sluice"] }, { week: "2026-W53", title: "手冊", step: "用具", links: ["clerk", "m-capital"] }]), reg, map);
  assert.deepStrictEqual([ok.errors, ok.warnings], [[], []]);
  assert.strictEqual(ok.reached, "用具");
  assert.deepStrictEqual(Object.keys(ok.kinds).sort(), ["交代人", "設定", "謎", "館外"].sort());
  const jump = lineCheck(led([{ week: "2026-W52", title: "a", step: "人", links: ["guard"] }]), reg, map);
  assert.ok(jump.warnings.some(x => x.includes("一次只走一步")));
  const early = lineCheck(led([{ week: "2026-W52", title: "a", step: "痕跡", links: ["guard"], text: "祂在看" }]), reg, map);
  assert.ok(early.errors.some(x => x.includes("不能出現")));
  const bad = lineCheck(led([{ week: "2026-W52", title: "a", step: "痕跡", links: ["沒有這個"] }]), reg, map);
  assert.ok(bad.errors.some(x => x.includes("找不到")));
  const none = lineCheck(led([{ week: "2026-W52", title: "a", step: "痕跡" }]), reg, map);
  assert.ok(none.warnings.some(x => x.includes("沒有掛到")));
});
console.log(`story_flavor.test：${pass} 過，${fail} 沒過`);
if (fail) process.exit(1);
