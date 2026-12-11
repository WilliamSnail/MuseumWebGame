// 交接資料夾整理（tools/dev/handoff_tidy.cjs，12-11）
const assert = require("assert"), fs = require("fs"), path = require("path");
const { tmpDir } = require("../tmp_dir.cjs");
const { plan, run } = require("../../tools/dev/handoff_tidy.cjs");
let pass = 0, fail = 0;
const T = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("✗ " + n + "：" + e.message); } };
const DAY = 86400000, NOW = Date.UTC(2026, 11, 11, 4);

T("判斷：舊的搬去舊/年-月，圖搬去舊/截圖；新的、素材、README、repo 提到的、撞名的都留", () => {
  const items = [
    { name: "11-20_舊交辦.md", touched: NOW - 21 * DAY },
    { name: "12-10_新交辦.md", touched: NOW - 1 * DAY },
    { name: "牌桌.png", touched: NOW - 30 * DAY },
    { name: "音效", touched: NOW - 30 * DAY, isDir: true },
    { name: "README.md", touched: NOW - 30 * DAY },
    { name: "決定提到的.md", touched: NOW - 30 * DAY },
    { name: "11-01_撞名.md", touched: NOW - 30 * DAY },
  ];
  const r = Object.fromEntries(plan(items, { now: NOW, isMentioned: n => n === "決定提到的.md", taken: to => to.includes("撞名") }).map(x => [x.name, x]));
  assert.strictEqual(r["11-20_舊交辦.md"].to, "舊/2026-11/11-20_舊交辦.md");
  assert.strictEqual(r["牌桌.png"].to, "舊/截圖/牌桌.png");
  for (const n of ["12-10_新交辦.md", "音效", "README.md", "決定提到的.md", "11-01_撞名.md"]) assert.ok(!r[n].to && r[n].keep, n);
  assert.ok(!r["牌桌.png"].named && r["11-20_舊交辦.md"].named, "檔名格式");
});
T("--days 調得動門檻", () => {
  const items = [{ name: "12-05_x.md", touched: NOW - 6 * DAY }];
  assert.ok(!plan(items, { now: NOW }).some(x => x.to));
  assert.ok(plan(items, { now: NOW, days: 5 }).some(x => x.to));
});
T("真的搬：只搬不刪、記進搬移紀錄、沒加 --do 不動", () => {
  const dir = tmpDir("handoff-");
  const f = path.join(dir, "11-01_很舊.md"); fs.writeFileSync(f, "x");
  const old = (NOW - 40 * DAY) / 1000; fs.utimesSync(f, old, old);
  run({ dir, now: NOW, log: () => {}, isMentioned: () => false });
  assert.ok(fs.existsSync(f), "沒加 --do 不動");
  run({ dir, now: NOW, apply: true, log: () => {}, isMentioned: () => false });
  assert.ok(!fs.existsSync(f) && fs.existsSync(path.join(dir, "舊", "2026-11", "11-01_很舊.md")));
  assert.ok(fs.readFileSync(path.join(dir, "舊", "搬移紀錄.txt"), "utf8").includes("11-01_很舊.md\t舊/2026-11/11-01_很舊.md"));
});

T("審查補的：git 出錯當有提到、--days 不是數字不動、同組一起留、跨月照台灣時間、搬之前同名就跳過", () => {
  const { mentioned } = require("../../tools/dev/handoff_tidy.cjs");
  assert.strictEqual(mentioned("x", ".", () => ({ status: 1 })), false, "沒找到");
  assert.strictEqual(mentioned("x", ".", () => ({ status: 0 })), true, "找到");
  assert.strictEqual(mentioned("x", ".", () => ({ status: 128 })), true, "git 壞了寧可不搬");
  assert.strictEqual(mentioned("x", ".", () => ({ status: null })), true, "沒裝 git");
  assert.strictEqual(run({ dir: ".", days: NaN, log: () => {} }), null);
  assert.strictEqual(run({ dir: ".", days: -1, log: () => {} }), null);
  const old = NOW - 30 * DAY;
  const r = Object.fromEntries(plan([
    { name: "11-10_交辦.md", touched: old }, { name: "11-10_交辦_圖", touched: NOW - DAY, isDir: true },
    { name: "11-09_單獨.md", touched: old },
  ], { now: NOW }).map(x => [x.name, x]));
  assert.ok(!r["11-10_交辦.md"].to && r["11-10_交辦.md"].keep.includes("同組"), "圖還在用，md 不能單獨搬");
  assert.ok(r["11-09_單獨.md"].to);
  const edge = Date.UTC(2026, 10, 30, 17); // UTC 11-30 17:00＝台灣 12-01 01:00
  assert.strictEqual(plan([{ name: "a.md", touched: edge }], { now: edge + 30 * DAY })[0].to, "舊/2026-12/a.md");
  const dir = tmpDir("handoff-");
  const f = path.join(dir, "11-01_撞.md"); fs.writeFileSync(f, "新"); const t0 = (NOW - 40 * DAY) / 1000; fs.utimesSync(f, t0, t0);
  fs.mkdirSync(path.join(dir, "舊", "2026-11"), { recursive: true }); fs.writeFileSync(path.join(dir, "舊", "2026-11", "11-01_撞.md"), "舊的");
  run({ dir, now: NOW, apply: true, log: () => {}, isMentioned: () => false });
  assert.strictEqual(fs.readFileSync(path.join(dir, "舊", "2026-11", "11-01_撞.md"), "utf8"), "舊的", "不能蓋掉");
  assert.ok(fs.existsSync(f));
});
console.log(`交接資料夾整理：${pass} 過，${fail} 沒過`);
process.exit(fail ? 1 : 0);
