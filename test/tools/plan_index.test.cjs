// 規劃的狀態和索引（tools/content/plan_index.cjs）、誰提到它（tools/dev/who_links.cjs）：node test/tools/plan_index.test.cjs（npm test 也會跑）
const assert = require("assert"), P = require("../../tools/content/plan_index.cjs"), { who } = require("../../tools/dev/who_links.cjs");
let pass = 0, fail = 0; const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const doc = s => `# 甲\n\n> 狀態：${s}\n\n內文`;
T("狀態那行看得懂；沒寫、寫別的字都擋", () => {
  assert.deepStrictEqual(P.statusOf(doc("已上線（決定 0182，12-07）")), { state: "已上線", note: "決定 0182，12-07" }); assert.strictEqual(P.statusOf(doc("開工中")), null);
  assert.strictEqual(P.check({ "docs/規劃/a/甲.md": "# 甲\n還沒寫程式" }, "").length, 1);
});
T("還沒做完的一定要在未來更新找得到：那行刪掉就會擋，叫人回來改狀態", () => {
  const plans = { "docs/規劃/a/甲.md": doc("做到一半（差入口）") };
  assert.strictEqual(P.check(plans, "- 🔶 甲（`甲.md`）").length, 0); assert.ok(/未來更新/.test(P.check(plans, "- 🔶 別的事")[0]));
  assert.strictEqual(P.check({ "docs/規劃/a/甲.md": doc("已上線（決定 0001）") }, "").length, 0, "做完的不用在待辦");
});
T("索引的狀態欄自動填；別的表、資料夾那列不動；手寫的進度擋", () => {
  const plans = { "docs/規劃/a/甲.md": doc("已上線（決定 0001）") }, t = "# a\n\n| 檔 | 是什麼 |\n|---|---|\n| `甲.md` | 說明 |\n| `圖/` | 圖 |\n\n| 別的 | 表 |\n|---|---|\n| `甲.md` | x |", n = P.fill("docs/規劃/a/README.md", t, plans);
  assert.ok(n.includes("| 檔 | 是什麼 | 狀態 |\n|---|---|---|\n| `甲.md` | 說明 | 已上線：決定 0001 |\n| `圖/` | 圖 | |") && n.endsWith("| `甲.md` | x |"), n); assert.strictEqual(P.fill("docs/規劃/a/README.md", n, plans), n, "填兩次一樣");
  assert.ok(P.check(plans, "", { "docs/規劃/a/README.md": n.replace("說明", "說明（開工中）") }).some(b => /不要寫做到哪/.test(b)));
});
T("合併撞到：只有狀態欄不一樣才自己解；多一列、改說明要人解（12-24）", () => {
  const c = (a, b) => `| 檔 | 是什麼 | 狀態 |\n<<<<<<< HEAD\n${a}\n=======\n${b}\n>>>>>>> origin/main\n`;
  assert.strictEqual(P.mergeRows(c("| `甲.md` | 說明 | 做到一半 |", "| `甲.md` | 說明 | 已上線 |")), "| 檔 | 是什麼 | 狀態 |\n| `甲.md` | 說明 | 做到一半 |\n");
  assert.strictEqual(P.mergeRows(c("| `甲.md` | 說明 | |", "| `甲.md` | 說明 | |\n| `乙.md` | 新的 | |")), null);
  assert.strictEqual(P.mergeRows(c("| `甲.md` | 說明甲 | |", "| `甲.md` | 說明乙 | |")), null);
  assert.strictEqual(P.mergeRows(c("一段字", "另壹段")), null);
});
T("真的規劃都對", () => { const L = P.load(); assert.ok(Object.keys(L.plans).length > 50); const bad = P.check(L.plans, L.todo, L.indexes); assert.deepStrictEqual(bad, []); });
T("誰提到它：檔名、決定編號、名字都查得到；自己不算；名字要整個字", () => {
  const docs = { "docs/規則/架構.md": "看 `甲.md`\n決定 0067\n用 planA()", "docs/決定/0067-x.md": "# 0067 決定 0067", "web/src/a.js": "// planAB\nplanA();", "docs/規劃/a/甲.md": "甲.md" }, at = q => who(q, docs).flatMap(g => g.rows.map(r => r.at));
  assert.deepStrictEqual(at("docs/規劃/a/甲.md"), ["docs/規則/架構.md:1"]); assert.deepStrictEqual(at("0067"), ["docs/規則/架構.md:2"]); assert.deepStrictEqual(at("planA"), ["docs/規則/架構.md:3", "web/src/a.js:2"]);
});
console.log(`規劃的狀態、誰提到它：${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
