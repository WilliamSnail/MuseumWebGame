// 好不好玩審查的日誌檢查（翊文 12-18：「好不好玩都要審查」；tools/check/log_lib.cjs 的 funNeeded）
// node test/tools/log_fun.test.cjs（npm test 也會跑）
const assert = require("assert"), fs = require("fs"), path = require("path");
const { tmpDir } = require("../tmp_dir.cjs");
const L = require("../../tools/check/log_lib.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const dir = tmpDir("logfun-"), ydir = path.join(dir, "2026");
fs.mkdirSync(ydir);
const mk = (day, type, scope, extra = "") => {
  const f = path.join(ydir, `${day.slice(5)}_翊文_測試.md`);
  fs.writeFileSync(f, `---\n日期: ${day} 10:00:00\n作者: 翊文\nAI: 無\n類型: ${type}\n範圍: [${scope}]\nPR: 無\n版本: 2026.12.19-1\n測試: npm test\n狀態: 待合併\n相關: []\n---\n\n## 為什麼要改\n\n## 改了什麼\n\n## 怎麼確認的\n\n- npm test${extra}\n\n## 還沒做、要注意\n\n## 給下一個人\n`);
  return L.check(f).filter(e => e.includes("好不好玩"));
};
T("新功能改 shared：沒寫會擋", () => assert.strictEqual(mk("2026-12-19", "新功能", "shared/casino/econ_card.js").length, 1));
T("平衡改 web：沒寫會擋", () => assert.strictEqual(mk("2026-12-20", "平衡", "web/src/ui_core.js").length, 1));
T("寫了審查結果就過", () => assert.strictEqual(mk("2026-12-19", "新功能", "shared/a.js", "\n- 好不好玩：審查 5 分，改了倍率").length, 0));
T("寫不適用加原因也過；只寫不適用三個字不過", () => {
  assert.strictEqual(mk("2026-12-19", "新功能", "shared/a.js", "\n- 好不好玩：不適用：只改工具").length, 0);
  assert.strictEqual(mk("2026-12-19", "新功能", "shared/a.js", "\n- 好不好玩：不適用").length, 1);
});
T("舊日誌、修正、文件、只改 tools 不擋", () => {
  assert.strictEqual(mk("2026-12-18", "新功能", "shared/a.js").length, 0);
  assert.strictEqual(mk("2026-12-19", "修正", "shared/a.js").length, 0);
  assert.strictEqual(mk("2026-12-19", "文件", "docs/a.md").length, 0);
  assert.strictEqual(mk("2026-12-19", "新功能", "tools/check/a.cjs").length, 0);
});
T("doc:new 的 fun 欄會變成那一行，而且過得了檢查", () => {
  const { logText } = require("../../tools/content/new_doc.cjs");
  const t = logText({ topic: "x", type: "新功能", test: "快檢查", scope: ["shared/a.js"], fun: "審查 6 分" }, "2026-12-19 10:00:00", "2026.12.19-1");
  assert.ok(/^- 好不好玩：審查 6 分$/m.test(t));
  const f = path.join(ydir, "12-19_翊文_文.md"); fs.writeFileSync(f, t);
  assert.strictEqual(L.check(f).length, 0, L.check(f).join("\n"));
});
T("doc:new 的原因：why 不加引號，said 才加；舊的 reason 要擋、舊的習慣要提醒", () => {
  const { logText, decisionText, whyHint } = require("../../tools/content/new_doc.cjs"), mk = o => logText(Object.assign({ topic: "x", type: "文件", test: "快檢查" }, o), "2026-12-24 10:00:00", "1");
  assert.ok(mk({ why: ["自己的話", "第二段"] }).includes("## 為什麼要改\n\n自己的話\n\n第二段\n\n## 改了什麼"), "why 不能自動加引號");
  assert.ok(mk({ why: "自己的話", said: "原話" }).includes("## 為什麼要改\n\n自己的話\n\n> 「原話」\n\n## 改了什麼"), "said 才加引號");
  assert.throws(() => mk({ why: ["原話"], reason: ["自己的話"] }), /reason 這格沒有了：原因寫 why.*said/);
  const d = decisionText({ title: "x", why: ["因為"], said: ["好"], body: "## 決定", outdated: [] }, "0001", "2026-12-24"); assert.ok(d.includes("## 背景\n\n因為\n\n翊文：\n\n> 「好」\n\n## 決定"));
  const only = decisionText({ title: "x", why: ["因為"], body: "## 決定", outdated: [] }, "0001", "2026-12-24"); assert.ok(only.includes("## 背景\n\n因為\n\n## 決定") && !only.includes("「"), "決定也一樣：沒有原話就不能看起來像誰說的");
  assert.throws(() => decisionText({ title: "x", reason: ["a"], body: "b", outdated: [] }, "0001", ""), /reason/);
  assert.ok(/放 said/.test(whyHint({ why: ["改成這樣"] })) && /搬到 said/.test(whyHint({ why: ["「改成這樣」"], said: ["好"] }))); assert.strictEqual(whyHint({ why: ["a"], said: ["b"] }), ""); assert.strictEqual(whyHint({ said: ["b"] }), "");
});
console.log(`好不好玩審查的日誌檢查：${pass} 過，${fail} 沒過`);
process.exit(fail ? 1 : 0);
