// 快檢查的 on（改到什麼才跑）有沒有漏：每一支真的跑一次，記下它讀了 repo 哪些檔，跟 on 比（12-25）
//   node tools/release/quick_reads.cjs     約一分鐘。在 quick.cjs 加一支、改 on 以後跑；有漏就列出來、結束碼 1
// 只看它讀的資料；它自己用到的程式（require 進來的）不算，那些改壞了 GitHub 會擋。
const fs = require("fs"), path = require("path"), ROOT = path.join(__dirname, "..", ".."), OUT = process.env.QUICK_READS;
const rel = p => path.relative(ROOT, path.resolve(String(p))).split(path.sep).join("/");
if (OUT) { // 被 --require 進檢查裡：記下讀了哪些檔
  const seen = new Set(), o = fs.readFileSync; fs.readFileSync = function (p) { if (typeof p === "string") seen.add(rel(p)); return o.apply(this, arguments); };
  process.on("exit", () => { const own = new Set(Object.keys(require.cache).map(rel)); fs.appendFileSync(OUT, [...seen].filter(f => f && !own.has(f)).map(f => f + "\n").join("")); });
}
// on 沒寫到的（純函式，測試用）：另一槽的、repo 外面的、套件不算
const missed = (check, files) => (check.on ? [...new Set(files)].filter(f => !/^\.\.|^\w:|(^|\/)node_modules\/|^\.git\//.test(f) && f !== check.run[0] && !check.on.test(f)) : []);
module.exports = { missed };
if (require.main === module) {
  const { spawnSync } = require("../dev/child.cjs"), { CHECKS } = require("./quick.cjs"), dir = fs.mkdtempSync(path.join(require("os").tmpdir(), "quick_reads_")); let bad = 0;
  CHECKS.filter(c => c.on).forEach((c, i) => {
    const out = path.join(dir, i + ".txt"); fs.writeFileSync(out, "");
    spawnSync(process.execPath, ["--require", __filename, ...c.run], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26, env: Object.assign({}, process.env, { QUICK_READS: out }) });
    const files = fs.readFileSync(out, "utf8").split("\n").filter(Boolean), m = missed(c, files); if (m.length) bad++;
    console.log(`${m.length ? "✗" : "✓"} ${c.run.join(" ")}：讀了 ${new Set(files).size} 個檔${m.length ? `，on 沒寫到 ${m.length} 個：${m.slice(0, 6).join("、")}` : ""}`);
  });
  fs.rmSync(dir, { recursive: true, force: true }); process.exitCode = bad ? 1 : 0;
}
