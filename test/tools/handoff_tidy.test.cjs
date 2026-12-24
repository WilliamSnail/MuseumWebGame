// 交接資料夾整理（tools/dev/handoff_tidy.cjs，12-11；12-24 改成照地方分、三天就搬）
const assert = require("assert"), fs = require("fs"), path = require("path");
const { tmpDir } = require("../tmp_dir.cjs");
const { plan, run, auto, find, big, placeOf, mentionedSet } = require("../../tools/dev/handoff_tidy.cjs");
let pass = 0, fail = 0;
const T = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("✗ " + n + "：" + e.message); } };
const DAY = 86400000, NOW = Date.UTC(2026, 11, 11, 4);
const none = () => new Set(), quiet = () => {};
const make = (dir, rel, days = 40, text = "x") => {
  const f = path.join(dir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text);
  const t = (NOW - days * DAY) / 1000; fs.utimesSync(f, t, t); return f;
};

T("判斷：舊的搬去舊/年-月/地方；新的、素材、README、repo 提到的、撞名的都留", () => {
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
  assert.strictEqual(r["11-20_舊交辦.md"].to, "舊/2026-11/其他/11-20_舊交辦.md");
  assert.strictEqual(r["牌桌.png"].to, "舊/2026-11/其他/牌桌.png");
  for (const n of ["12-10_新交辦.md", "音效", "README.md", "決定提到的.md", "11-01_撞名.md"]) assert.ok(!r[n].to && r[n].keep, n);
  assert.ok(!r["牌桌.png"].named && r["11-20_舊交辦.md"].named, "檔名格式");
});
T("預設三天沒動就搬，--days 調得動", () => {
  const two = [{ name: "12-05_x.md", touched: NOW - 2 * DAY }];
  assert.ok(!plan(two, { now: NOW }).some(x => x.to));
  assert.ok(plan(two, { now: NOW, days: 2 }).some(x => x.to));
  assert.ok(plan([{ name: "12-05_x.md", touched: NOW - 3 * DAY }], { now: NOW }).some(x => x.to));
});
T("地方：名字寫了給誰就是誰，不然看字，認不出來放其他；地方資料夾裡的搬到同一個地方", () => {
  assert.strictEqual(placeOf("12-24_日報排版_給美術統籌.md"), "美術統籌");
  assert.strictEqual(placeOf("12-22_劇情骨架_討論.md"), "延伸劇情世界");
  assert.strictEqual(placeOf("12-22_招領箱和鞋"), "其他");
  assert.strictEqual(plan([{ name: "a.md", from: "測試", touched: NOW - 30 * DAY }], { now: NOW })[0].to, "舊/2026-11/測試/a.md");
});
T("真的搬：只搬不刪、記進搬移紀錄、沒加 --do 不動", () => {
  const dir = tmpDir("handoff-"), f = make(dir, "11-01_很舊.md");
  run({ dir, now: NOW, log: quiet, mentioned: none });
  assert.ok(fs.existsSync(f), "沒加 --do 不動");
  run({ dir, now: NOW, apply: true, log: quiet, mentioned: none });
  assert.ok(!fs.existsSync(f) && fs.existsSync(path.join(dir, "舊", "2026-11", "其他", "11-01_很舊.md")));
  assert.ok(fs.readFileSync(path.join(dir, "舊", "搬移紀錄.txt"), "utf8").includes("11-01_很舊.md\t舊/2026-11/其他/11-01_很舊.md"));
});
T("開工順便搬：地方資料夾裡的也搬、只回一行、搬壞不丟錯；找得到搬去哪", () => {
  const dir = tmpDir("handoff-");
  make(dir, "測試/11-02_找我.md");
  assert.ok(auto({ dir, now: NOW, mentioned: none }).includes("1 項"));
  assert.deepStrictEqual(find("找我", dir), ["舊/2026-11/測試/11-02_找我.md"]);
  assert.ok(fs.existsSync(path.join(dir, "測試")), "地方資料夾本身不搬");
  assert.strictEqual(auto({ dir, now: NOW, mentioned: none }), "", "沒東西搬就不說話");
  make(dir, "11-03_再一個.md");
  assert.strictEqual(auto({ dir, now: NOW, mentioned: () => { throw new Error("壞了"); } }), "");
  make(dir, "大圖/a.png", 1, Buffer.alloc(6 * 1048576));
  assert.deepStrictEqual(big(dir), [{ name: "大圖", mb: 6 }]);
});
T("審查補的：維護日誌不算提到、git 出錯當有提到、--days 不是數字不動、同組一起留、跨月照台灣時間、同名不蓋", () => {
  let args;
  const m = status => [...mentionedSet(["甲.md", "乙.md"], ".", (c, a) => { args = a; return { status, stdout: "看 甲.md\n" }; })];
  assert.deepStrictEqual(m(0), ["甲.md"]);
  assert.ok(args.includes(":!docs/維護日誌"));
  assert.deepStrictEqual(m(1), [], "沒找到");
  assert.deepStrictEqual(m(128), ["甲.md", "乙.md"], "git 壞了寧可不搬");
  assert.deepStrictEqual(m(null), ["甲.md", "乙.md"], "沒裝 git");
  assert.strictEqual(run({ dir: ".", days: NaN, log: quiet }), null);
  assert.strictEqual(run({ dir: ".", days: -1, log: quiet }), null);
  const old = NOW - 30 * DAY;
  const r = Object.fromEntries(plan([
    { name: "11-10_交辦.md", touched: old }, { name: "11-10_交辦_圖", touched: NOW - DAY, isDir: true },
    { name: "11-09_單獨.md", touched: old },
  ], { now: NOW }).map(x => [x.name, x]));
  assert.ok(!r["11-10_交辦.md"].to && r["11-10_交辦.md"].keep.includes("同組"), "圖還在用，md 不能單獨搬");
  assert.ok(r["11-09_單獨.md"].to);
  const edge = Date.UTC(2026, 10, 30, 17); // UTC 11-30 17:00＝台灣 12-01 01:00
  assert.strictEqual(plan([{ name: "a.md", touched: edge }], { now: edge + 30 * DAY })[0].to, "舊/2026-12/其他/a.md");
  const dir = tmpDir("handoff-"), f = make(dir, "11-01_撞.md", 40, "新");
  const had = make(dir, "舊/2026-11/其他/11-01_撞.md", 40, "舊的");
  run({ dir, now: NOW, apply: true, log: quiet, mentioned: none });
  assert.strictEqual(fs.readFileSync(had, "utf8"), "舊的", "不能蓋掉");
  assert.ok(fs.existsSync(f));
});
T("留著.txt 裡寫的不搬", () => {
  const dir = tmpDir("handoff-"), f = make(dir, "11-01_要用很久.md");
  make(dir, "留著.txt", 40, "# 說明\r\n11-01_要用很久.md\r\n");
  run({ dir, now: NOW, apply: true, log: quiet, mentioned: none });
  assert.ok(fs.existsSync(f) && fs.existsSync(path.join(dir, "留著.txt")));
});
console.log(`交接資料夾整理：${pass} 過，${fail} 沒過`);
process.exit(fail ? 1 : 0);
