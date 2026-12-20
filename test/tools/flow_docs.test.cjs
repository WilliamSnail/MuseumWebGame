// 流程說明跟著工具改（tools/check/flow_docs.cjs，12-11）：三種「說明舊了」都抓得到，對的不誤報
const assert = require("assert");
const { flowIssues, prIssues, dupIssues, lenIssues, MAX_LEN, DUP_DOCS, SKIP_PHRASE } = require("../../tools/check/flow_docs.cjs");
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
T("同一段規矩寫在兩份說明要擋；壹和一當一樣；引文、程式碼、白名單不擋", () => {
  const rule = "文化部沒有人臉只有缺壹角的方章和空著的承辦人欄每兩三段露一次";
  const e = dupIssues({ "a.md": "第一行\n" + rule, "b.md": rule.split("壹").join("一") + "。" });
  assert.strictEqual(e.length, 1, e.join("\n"));
  assert.ok(e[0].includes("a.md:2") && e[0].includes("b.md:1"), e[0]);
  assert.deepStrictEqual(dupIssues({ "a.md": rule, "b.md": "照 a.md 那條（連結）" }), [], "另一份只放連結就過");
  const quote = "翊文：「我們可以延伸世界觀也可以一週劇情不要提到佩佩本佩但是要依附在感受」";
  assert.deepStrictEqual(dupIssues({ "a.md": quote, "b.md": quote }), [], "引用翊文的話可以兩份都有");
  assert.deepStrictEqual(dupIssues({ "a.md": "`" + rule + "`", "b.md": "`" + rule + "`" }), [], "程式碼不比");
  assert.deepStrictEqual(dupIssues({ "a.md": rule, "b.md": rule }, 20, { [rule.split("壹").join("一")]: "測試" }), [], "白名單");
  assert.deepStrictEqual(dupIssues({ "a.md": rule + "\n" + rule }), [], "同一份裡重複不管");
});
T("說明超過字數上限要擋；換行的寫法不算字；每一份都有上限", () => {
  assert.deepStrictEqual(lenIssues({ "a.md": "壹二三\r\n" }, { "a.md": 4 }), []);
  const e = lenIssues({ "a.md": "壹二三四五" }, { "a.md": 4 });
  assert.strictEqual(e.length, 1);
  assert.ok(e[0].includes("5 字") && e[0].includes("上限 4"), e[0]);
  for (const f of DUP_DOCS) assert.ok(MAX_LEN[f], f + " 沒有上限");
});
T("真的說明和工具現在對得上（npm test 不會紅）", () => {
  const { execFileSync } = require("../../tools/dev/child.cjs");
  const out = String(execFileSync(process.execPath, [require("path").join(__dirname, "../../tools/check/flow_docs.cjs")], { encoding: "utf8" }));
  assert.ok(out.includes("對得上"), out);
});
console.log(`flow_docs.test：${pass} 過，${fail} 沒過`);
if (fail) process.exit(1);
