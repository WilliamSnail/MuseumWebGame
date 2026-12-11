// 流程說明跟著工具改（tools/check/flow_docs.cjs，12-11）：三種「說明舊了」都抓得到，對的不誤報
const assert = require("assert");
const { flowIssues, prIssues, SKIP_PHRASE } = require("../../tools/check/flow_docs.cjs");
let pass = 0, fail = 0;
const T = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("✗ " + n + "：" + e.message); } };

const scripts = { "day:check": "node tools/content/day/day_check.cjs", "story:threads": "node tools/content/story/thread_check.cjs" };
const src = `results.push(run("追梗：線索有主", ["tools/content/story/thread_check.cjs", "--strict"]));`;
const ok = { "steps.md": "跑 `npm run day:check`，追梗用 `npm run story:threads`" };
const files = new Set(["tools/content/day/day_check.cjs", "tools/content/story/thread_check.cjs"]);
const run = (docs = ok, sc = scripts, s = src) => flowIssues({ docs, scripts: sc, exists: f => files.has(f), dayCheckSrc: s });

T("對得上就不報", () => assert.deepStrictEqual(run(), []));
T("說明寫了不存在的指令、不存在的檔", () => {
  const e = run({ "steps.md": ok["steps.md"] + "，再跑 `npm run story:old`、node tools/content/day/old_check.cjs" });
  assert.ok(e.some(x => x.includes("story:old")) && e.some(x => x.includes("old_check.cjs")), e.join("\n"));
});
T("day:check 新加的檢查，說明沒提到", () => {
  const e = run(ok, scripts, src + `\nresults.push(run("新的出處檢查", ["tools/content/story/new_check.cjs"]));`);
  assert.ok(e.some(x => x.includes("new_check.cjs")), e.join("\n"));
  assert.deepStrictEqual(run({ "steps.md": ok["steps.md"] + "；新的出處檢查會擋" }, scripts, src + `\nresults.push(run("新的出處檢查", ["tools/content/story/new_check.cjs"]));`), [], "說明寫了它的名字就算");
});
T("新的 story: 指令，說明沒提到", () => {
  const e = run(ok, { ...scripts, "story:new": "node tools/content/story/new.cjs" });
  assert.ok(e.some(x => x.includes("story:new")));
});
T("PR 改了流程工具沒改說明要擋；改了說明或日誌寫原因就過；只改測試不管", () => {
  const tool = ["tools/content/day/day_check.cjs"];
  assert.strictEqual(prIssues({ changed: tool, newLogs: [] }).length, 1);
  assert.deepStrictEqual(prIssues({ changed: tool.concat("content/schedule/steps.md"), newLogs: [] }), []);
  assert.deepStrictEqual(prIssues({ changed: tool, newLogs: [`- ${SKIP_PHRASE}：只改錯字`] }), []);
  assert.deepStrictEqual(prIssues({ changed: ["test/tools/story_tools.test.cjs", "shared/core/logic.js"], newLogs: [] }), []);
});
T("真的說明和工具現在對得上（npm test 不會紅）", () => {
  const { execFileSync } = require("../../tools/dev/child.cjs");
  const out = String(execFileSync(process.execPath, [require("path").join(__dirname, "../../tools/check/flow_docs.cjs")], { encoding: "utf8" }));
  assert.ok(out.includes("對得上"), out);
});
console.log(`flow_docs.test：${pass} 過，${fail} 沒過`);
if (fail) process.exit(1);
