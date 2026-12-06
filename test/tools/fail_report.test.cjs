// 每日排程看「自動流程失敗通報」（tools/check/fail_report.cjs）：node test/tools/fail_report.test.cjs（npm test 也會跑）
const assert = require("assert");
const F = require("../../tools/check/fail_report.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const now = Date.parse("2026-12-07T01:00:00Z");
const h = n => new Date(now - n * 3600e3).toISOString();
const row = id => `- **Firebase 固定動作**：失敗 1 次，最近一次 2026-12-06 11:50（UTC） https://github.com/x/y/actions/runs/${id}`;

T("只算最近 36 小時的；舊的不算；抓出執行 id", () => {
  const r = F.newFailures({ body: row(1), created_at: h(100) }, [{ body: row(2), created_at: h(5) }], now);
  assert.deepStrictEqual(r.runs, ["2"]); assert.strictEqual(r.checked, false); assert.strictEqual(r.lines.length, 1);
});

T("排程在最新的失敗之後留過言就算查過；之後又有新的失敗就要再查", () => {
  const c = [{ body: row(2), created_at: h(6) }, { body: F.MARK + "原因：…", created_at: h(4) }];
  assert.strictEqual(F.newFailures({ body: "", created_at: h(200) }, c, now).checked, true);
  c.push({ body: row(3), created_at: h(1) });
  const r = F.newFailures({ body: "", created_at: h(200) }, c, now);
  assert.strictEqual(r.checked, false); assert.deepStrictEqual(r.runs, ["2", "3"]);
});

T("沒有新的失敗：lines 是空的", () => {
  assert.deepStrictEqual(F.newFailures({ body: row(1), created_at: h(50) }, [], now).lines, []);
});

T("紀錄：切掉 Post job cleanup 之後的雜訊再取最後幾行", () => {
  assert.strictEqual(F.tail("a\nb\nError: x\nPost job cleanup.\ngit config", 2), "b\nError: x");
});

T("排程清單有寫這一步、package.json 有 fail:check", () => {
  const fs = require("fs"), path = require("path"), root = path.join(__dirname, "..", "..");
  assert.ok(/fail:check/.test(fs.readFileSync(path.join(root, "content", "schedule", "README.md"), "utf8")));
  assert.ok(JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).scripts["fail:check"]);
});

console.log(`${pass} passed, ${fail} failed（排程看失敗通報）`);
process.exit(fail ? 1 : 0);
