// 自動索引和漏列檢查（file_index、index_cover、recent、ship 的現況提醒）：node test/tools/indexes.test.cjs（npm test 也會跑）
const assert = require("assert");
const FI = require("../../tools/content/file_index.cjs"), { blocking } = require("../../tools/content/regen.cjs");
const IC = require("../../tools/check/index_cover.cjs");
const RC = require("../../tools/content/day/recent.cjs");
const SHIP = require("../../tools/release/ship.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const NL = String.fromCharCode(10);

T("檔頭第一句：跳過裝飾線，要有中文", () => {
  assert.strictEqual(FI.headOf(["// ====", "// 賭場的錢包", "const a = 1;"].join(NL)), "賭場的錢包");
  assert.strictEqual(FI.headOf(["const a = 1;", "// 晚到的註解"].join(NL)), "");
});
T("逐檔表：照區分、沒寫用途的會標出來", () => {
  const md = FI.render(["shared/core/a.js", "tools/dev/b.cjs", "web/src/css/x.css"], f => (f.endsWith("a.js") ? "// 規則 A" : "x"));
  assert.ok(md.includes("`shared/core/a.js` | 規則 A")); assert.ok(md.includes("（檔頭沒寫用途）")); assert.ok(!md.includes("x.css"));
  const more = FI.render(["shared/core/a.js", "shared/core/c.js", "tools/dev/b.cjs"], () => "// 規則 A").split(NL), old = FI.render(["shared/core/a.js", "tools/dev/b.cjs"], () => "// 規則 A").split(NL);
  assert.deepStrictEqual(more.filter(l => !old.includes(l)), ["| `shared/core/c.js` | 規則 A |"]); // 多一支檔只多一行：兩個 PR 都加檔，合起來才會對
});
T("漏列檢查：名字或前綴* 都算有列", () => {
  assert.ok(IC.covered("day_check", "day_*、week_check")); assert.ok(!IC.covered("night_check", "day_*"));
  const files = ["tools/dev/zzz_new.cjs", "content/newdir/a.json", "docs/規劃/經濟/新規劃.md", "package.json"];
  const src = { "tools/README.md": "", "AGENTS.md": "", "content/README.md": "", "docs/規劃/經濟/README.md": "", "package.json": JSON.stringify({ scripts: { hello: "x" } }) };
  const bad = IC.check(files, f => src[f] || "");
  assert.strictEqual(bad.length, 4, bad.join("｜"));
  // 12-28：第二層的工具、流程、固定動作也要列；整個資料夾寫一行的不用一支一支列
  const src2 = { "tools/README.md": "`tools/check/walk/`", "tools/fb/fb_task.cjs": 'const ACTIONS = ["stats", "stats-new"];', "docs/操作/伺服器除錯.md": "`stats-new`", "docs/操作/GitHub流程和金鑰.md": "`ci.yml`" };
  const bad2 = IC.check(["tools/content/scene/zzz.cjs", "tools/check/walk/yyy.cjs", ".github/workflows/ci.yml", ".github/workflows/new.yml"], f => src2[f] || "");
  assert.strictEqual(bad2.length, 3, bad2.join("｜"));
});
T("最近上線：只算日期內，文件類合成一行，每天的劇情合成一行", () => {
  const logs = [
    { file: "2026/11-29_a_週劇情 2026-W48 d7.md", date: "2026-11-29", who: "a", topic: "週劇情 2026-W48 d7", type: "內容" },
    { file: "2026/11-29_a_x.md", date: "2026-11-29", who: "a", topic: "書架", type: "修正" },
    { file: "2026/11-29_a_y.md", date: "2026-11-29", who: "a", topic: "文件整理", type: "文件" },
    { file: "2026/11-01_a_z.md", date: "2026-11-01", who: "a", topic: "很久以前", type: "修正" },
  ];
  const md = RC.render(logs, "2026-11-29", 7);
  assert.ok(md.includes("修正｜書架")); assert.ok(md.includes("文件 1 篇")); assert.ok(md.includes("劇情｜每天排程寫的今天")); assert.ok(!md.includes("很久以前"));
});
T("ship 的現況提醒：改了遊戲又超過 7 天才提醒", () => {
  const now = Date.parse("2026-11-29"), old = now - 10 * 86400000;
  assert.ok(SHIP.statusReminder(["web/src/a.js"], old, now));
  assert.strictEqual(SHIP.statusReminder(["web/src/a.js", "docs/現況.md"], old, now), "");
  assert.strictEqual(SHIP.statusReminder(["docs/a.md"], old, now), "");
  assert.strictEqual(SHIP.statusReminder(["web/src/a.js"], now - 86400000, now), "");
});
T("表過期：PR 上照樣擋，main 部署時只提醒；別的錯都照樣擋", () => {
  const stale = "docs/規則/檔案表.md 不是最新的：跑 …", dup = "docs/決定/：編號 0100 重複了", said = [], main = { GITHUB_ACTIONS: "true", GITHUB_REF: "refs/heads/main" };
  assert.deepStrictEqual(blocking([stale, dup], main, x => said.push(x)), [dup]); assert.strictEqual(said.length, 1);
  assert.deepStrictEqual(blocking(["docs/素材/README.md 不是最新的：跑 …"], main, () => {}), []);
  assert.deepStrictEqual(blocking([stale], { GITHUB_ACTIONS: "true", GITHUB_REF: "refs/pull/1/merge" }), [stale]); assert.deepStrictEqual(blocking([stale], {}), [stale]);
});
T("現在的 repo：檔案表是最新的、索引都列齊了", () => {
  assert.deepStrictEqual(blocking(FI.check()), []);
  const { execFileSync } = require("../../tools/dev/child.cjs");
  const files = execFileSync("git", ["-c", "core.quotepath=off", "ls-files"], { cwd: require("path").join(__dirname, "..", ".."), encoding: "utf8" }).split(NL).filter(Boolean);
  assert.deepStrictEqual(IC.check(files), []);
});

console.log(`${pass} passed, ${fail} failed（自動索引）`);
process.exit(fail ? 1 : 0);
