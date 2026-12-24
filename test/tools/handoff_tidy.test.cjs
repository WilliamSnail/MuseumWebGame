// 交接資料夾整理（tools/dev/handoff_tidy.cjs，12-11；12-24 改成做完的搬到 to_delete）
const assert = require("assert"), fs = require("fs"), path = require("path");
const { tmpDir } = require("../tmp_dir.cjs");
const { plan, run, auto, find, big, placeOf, trashDir, mentionedSet, memorySet } = require("../../tools/dev/handoff_tidy.cjs");
let pass = 0, fail = 0;
const T = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("✗ " + n + "：" + e.message); } };
const DAY = 86400000, NOW = Date.UTC(2026, 11, 11, 4);
const none = () => new Set(), quiet = () => {};
// 假的整包：root/main/.claude/交接 → 搬到 root/to_delete/交接
const box = () => { const root = tmpDir("handoff-"), dir = path.join(root, "main", ".claude", "交接"), to = path.join(root, "to_delete", "交接"); fs.mkdirSync(dir, { recursive: true }); return { root, dir, to }; };
const make = (dir, rel, days = 40, text = "x") => {
  const f = path.join(dir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text);
  const t = (NOW - days * DAY) / 1000; fs.utimesSync(f, t, t); return f;
};
const go = (dir, more) => run({ dir, now: NOW, apply: true, log: quiet, repo: none, memory: none, ...more });

T("這些不搬：新的、素材、玩家回報、repo 或記憶提到的、劇情的、撞名的", () => {
  const items = ["11-20_舊交辦.md", "音效", "README.md", "11-20_貼紙素材", "11-20_玩家回報重現.md", "決定提到.md", "記憶提到.md", "11-18_導演本草稿", "11-18_地下W05", "11-01_撞名.md"]
    .map(name => ({ name, touched: NOW - 30 * DAY }));
  items.push({ name: "12-10_新交辦.md", touched: NOW - DAY }, { name: "11-20_照片", isDir: true, inner: ["玩家回報_1.png"], touched: NOW - 30 * DAY });
  const r = Object.fromEntries(plan(items, { now: NOW, repo: n => n === "決定提到.md", memory: n => n === "記憶提到.md", taken: to => to.includes("撞名") }).map(x => [x.name, x]));
  assert.strictEqual(r["11-20_舊交辦.md"].to, "2026-11/其他/11-20_舊交辦.md");
  for (const x of Object.values(r)) if (x.name !== "11-20_舊交辦.md") assert.ok(!x.to && x.keep, x.name);
});
T("預設七天沒動才搬，--days 調得動", () => {
  const six = [{ name: "12-05_x.md", touched: NOW - 6 * DAY }];
  assert.ok(!plan(six, { now: NOW }).some(x => x.to));
  assert.ok(plan(six, { now: NOW, days: 6 }).some(x => x.to));
  assert.ok(plan([{ name: "12-05_x.md", touched: NOW - 7 * DAY }], { now: NOW }).some(x => x.to));
});
T("地方：照名字分，認不出來放其他；地方資料夾和舊/地方/ 裡的搬到同一個地方", () => {
  const want = { "12-18_導演本_第00張圖.md": "劇情", "12-19_W51d7_提醒.md": "劇情", "12-19_今天的書冷讀.md": "劇情", "12-18_解謎範例": "地下", "12-18_星盤銅門重審": "地下",
    "基金周邊_說明書.md": "銀行股票", "股票走勢.md": "銀行股票", "12-08_手機排法.md": "介面", "防止分支堆積.md": "流程工具", "12-23_九頂帽子": "帽子", "12-18_圖書館頁籤": "圖書館", "12-22_招領箱和鞋": "其他" };
  for (const [n, p] of Object.entries(want)) assert.strictEqual(placeOf(n), p, n);
  assert.strictEqual(placeOf("x.md", "基金和股票。畫面"), "銀行股票", "名字看不出來看內容");
  for (const from of ["銀行股票", "舊/2026-11/銀行股票"]) assert.strictEqual(plan([{ name: "a.md", from, touched: NOW - 30 * DAY }], { now: NOW })[0].to, "2026-11/銀行股票/a.md");
});
T("開工（npm run wt）真的有叫自動搬", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "..", "tools", "dev", "new_worktree.cjs"), "utf8");
  assert.ok(/require\("\.\/handoff_tidy\.cjs"\)\.auto\(\)/.test(src));
});
T("真的搬：搬到 to_delete、舊/ 一起搬、紀錄搬到頂層、沒加 --do 不動、同名不蓋", () => {
  const { dir, to } = box(), f = make(dir, "11-01_很舊.md"), shot = make(dir, "舊/截圖/牌桌.png"), kept = make(dir, "舊/2026-11/11-02_還提到.md");
  make(dir, "舊/搬移紀錄.txt", 40, "早\t舊/早\n");
  const clash = make(dir, "11-03_撞.md", 40, "新"), had = make(to, "2026-11/其他/11-03_撞.md", 40, "舊的");
  const opt = { repo: () => new Set(["11-02_還提到.md"]) };
  run({ dir, now: NOW, log: quiet, memory: none, ...opt });
  assert.ok(fs.existsSync(f), "沒加 --do 不動");
  go(dir, opt);
  assert.ok(!fs.existsSync(f) && fs.existsSync(path.join(to, "2026-11", "其他", "11-01_很舊.md")));
  assert.ok(!fs.existsSync(shot) && fs.existsSync(path.join(to, "2026-11", "賭場", "牌桌.png")));
  assert.ok(fs.existsSync(kept) && fs.existsSync(clash));
  assert.strictEqual(fs.readFileSync(had, "utf8"), "舊的");
  const log = fs.readFileSync(path.join(dir, "搬移紀錄.txt"), "utf8");
  assert.ok(log.startsWith("早\t舊/早\n") && log.includes("11-01_很舊.md\tto_delete/交接/2026-11/其他/11-01_很舊.md"));
});
T("--now：不看天數只搬指定的；擋的照擋，劇情的要 storyOk", () => {
  const { dir } = box(), a = make(dir, "12-10_做完.md", 0), b = make(dir, "12-10_別的.md", 0), c = make(dir, "12-10_導演本.md", 0), d = make(dir, "12-10_提到.md", 0);
  const opt = { repo: () => new Set(["12-10_提到.md"]) };
  go(dir, { ...opt, only: ["12-10_做完.md", "12-10_導演本.md", "12-10_提到.md"] });
  assert.ok(!fs.existsSync(a) && [b, c, d].every(x => fs.existsSync(x)));
  go(dir, { ...opt, only: ["12-10_導演本.md"], storyOk: true });
  assert.ok(!fs.existsSync(c));
  assert.strictEqual(go(dir, { only: ["沒有這個"] }), null);
});
T("開工順便搬：預設關著，放了 自動搬.txt 才搬；之後只回一行、壞了不丟錯；找得到、大檔列得出", () => {
  const { dir, to } = box();
  make(dir, "銀行股票/11-02_找我.md");
  const opt = { dir, now: NOW, repo: none, memory: none };
  fs.mkdirSync(to, { recursive: true });
  assert.strictEqual(auto(opt), "", "沒開就不搬");
  make(dir, "自動搬.txt");
  assert.ok(auto(opt).includes("1 項"));
  assert.deepStrictEqual(find("找我", dir), ["to_delete/交接/2026-11/銀行股票/11-02_找我.md"]);
  assert.strictEqual(auto(opt), "", "沒東西搬就不說話");
  make(dir, "11-03_再一個.md");
  assert.strictEqual(auto({ ...opt, repo: () => { throw new Error("壞了"); } }), "");
  make(dir, "大圖/a.png", 1, Buffer.alloc(6 * 1048576));
  assert.deepStrictEqual(big(dir), [{ name: "大圖", mb: 6 }]);
  assert.strictEqual(trashDir(dir), to);
});
T("提到的怎麼查：日誌不算、git 壞了寧可不搬；記憶讀專案的 memory/", () => {
  let args;
  const m = status => [...mentionedSet(["甲.md", "乙.md"], ".", (c, a) => { args = a; return { status, stdout: "看 甲.md\n" }; })];
  assert.deepStrictEqual(m(0), ["甲.md"]);
  assert.ok(args.includes(":!docs/維護日誌"));
  assert.deepStrictEqual(m(1), [], "沒找到");
  assert.deepStrictEqual(m(128), ["甲.md", "乙.md"], "git 壞了寧可不搬");
  const { root, dir } = box(), projects = path.join(root, "projects");
  make(projects, `${path.resolve(root).replace(/[^A-Za-z0-9]/g, "-")}-main/memory/a.md`, 1, "用 .claude/交接/乙.md");
  assert.deepStrictEqual([...memorySet(["甲.md", "乙.md"], dir, projects)], ["乙.md"]);
  assert.deepStrictEqual([...memorySet(["甲.md"], dir, path.join(root, "沒有"))], ["甲.md"], "讀不到就不搬");
  assert.strictEqual(run({ dir: ".", days: NaN, log: quiet }), null);
});
T("同組一起留、跨月照台灣時間", () => {
  const old = NOW - 30 * DAY;
  const r = Object.fromEntries(plan([
    { name: "11-10_交辦.md", touched: old }, { name: "11-10_交辦_圖", touched: NOW - DAY, isDir: true }, { name: "11-09_單獨.md", touched: old },
  ], { now: NOW }).map(x => [x.name, x]));
  assert.ok(!r["11-10_交辦.md"].to && r["11-10_交辦.md"].keep.includes("同組"), "圖還在用，md 不能單獨搬");
  assert.ok(r["11-09_單獨.md"].to);
  const edge = Date.UTC(2026, 10, 30, 17); // UTC 11-30 17:00＝台灣 12-01 01:00
  assert.strictEqual(plan([{ name: "a.md", touched: edge }], { now: edge + 30 * DAY })[0].to, "2026-12/其他/a.md");
});
T("翊文給的原檔不搬；提到時沒寫副檔名也算", () => {
  const r = plan([{ name: "bot-翊文給的.webp", touched: NOW - 30 * DAY }, { name: "12-11_卷二15題.md", touched: NOW - 30 * DAY }], { now: NOW });
  assert.ok(r.every(x => !x.to));
  assert.deepStrictEqual([...mentionedSet(["甲乙.md"], ".", () => ({ status: 0, stdout: "看 甲乙 那份\n" }))], ["甲乙.md"]);
});
console.log(`交接資料夾整理：${pass} 過，${fail} 沒過`);
process.exit(fail ? 1 : 0);
