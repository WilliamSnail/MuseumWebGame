// 快檢查的 on（改到什麼才跑）有沒有漏：每一支真的跑一次，記下它讀了 repo 哪些檔，跟 on 比（12-25）
//   node tools/release/quick_reads.cjs     約一分鐘。在 quick.cjs 加一支、改 on 以後跑；有漏就列出來、結束碼 1
//   node tools/release/quick_reads.cjs --who content/story/帳本.json   反過來問：改到這個檔，哪些測試會讀它、各要幾秒、快檢查會不會跑，約三分鐘（12-25：整支沒放進清單的，上面那個看不到）
// 只看它讀的資料；它自己用到的程式（require 進來的）不算，那些改壞了 GitHub 會擋。
const fs = require("fs"), path = require("path"), ROOT = path.join(__dirname, "..", ".."), OUT = process.env.QUICK_READS;
const rel = p => path.relative(ROOT, path.resolve(String(p))).split(path.sep).join("/");
if (OUT) { // 被 --require 進檢查裡：記下讀了哪些檔
  const seen = new Set(), o = fs.readFileSync; fs.readFileSync = function (p) { if (typeof p === "string") seen.add(rel(p)); return o.apply(this, arguments); };
  process.on("exit", () => { const used = Object.keys(require.cache).map(rel), own = new Set(used.filter(f => !/\.json$/.test(f))); fs.appendFileSync(OUT, [...new Set([...seen, ...used])] /* 用 require 讀的 .json 也是資料 */.filter(f => f && !own.has(f)).map(f => f + "\n").join("")); });
}
// on 沒寫到的（純函式，測試用）：另一槽的、repo 外面的、套件不算
//   part：只在改到那幾個資料夾時跑，別的交給 GitHub，不算漏
const missed = (check, files) => (check.on && !check.part ? [...new Set(files)].filter(f => !/^\.\.|^\w:|(^|\/)node_modules\/|^\.git\//.test(f) && f !== check.run[0] && !check.on.test(f)) : []);
// 測試檔往下 require 到哪些程式（純看字，不跑）：先挑出「可能會讀那個檔」的，才不用每支都真的跑一次
const memo = new Map(), isFile = f => fs.existsSync(f) && fs.statSync(f).isFile();
const near = f => {
  if (memo.has(f)) return memo.get(f); const text = fs.readFileSync(f, "utf8"), dir = path.dirname(f), out = [];
  for (const m of text.matchAll(/(?:require|import)\(\s*["'](\.[^"']+)["']/g)) out.push(path.resolve(dir, m[1]));
  for (const m of text.matchAll(/path\.join\((?:__dirname|ROOT),([^)]*\.cjs["'])\)/g)) { const p = [...m[1].matchAll(/["']([^"']+)["']/g)].map(x => x[1]); out.push(path.resolve(dir, ...p), path.resolve(ROOT, ...p)); }
  for (const m of text.matchAll(/["']((?:tools|test)\/[^"'\s]+\.cjs)["']/g)) out.push(path.resolve(ROOT, m[1])); // 叫另一支工具起來跑的
  const r = { text, next: out.map(x => [x, x + ".cjs", x + ".js"].find(isFile)).filter(Boolean) }; memo.set(f, r); return r;
};
const mentions = (test, word) => { const seen = new Set(), q = [test]; while (q.length) { const f = q.pop(); if (seen.has(f)) continue; seen.add(f); const n = near(f); if (n.text.includes(word)) return true; q.push(...n.next); } return false; };
// GitHub 會跑的每一項（test/run_all.cjs 的 STEPS），連參數一起：照原樣跑，才不會把只看的跑成會寫檔的
const steps = text => [...text.matchAll(/^ {2}\["[^\n]*?", (\["[^\]]+\])\],?/gm)].map(m => JSON.parse(m[1]));
// 改到 file 時，讀了它的測試裡快檢查不會跑的（純函式，測試用）
const skipped = (readers, file, checks) => readers.filter(t => !checks.some(c => c.run[0] === t && (!c.on || c.on.test(file))));
module.exports = { missed, mentions, skipped, steps };
if (require.main === module) {
  const { spawnSync } = require("../dev/child.cjs"), { CHECKS, SLOW } = require("./quick.cjs"), who = process.argv.indexOf("--who"), dir = fs.mkdtempSync(path.join(require("os").tmpdir(), "quick_reads_")); let bad = 0;
  const reads = (run, n) => { // 它叫起來的別支也一起記（NODE_OPTIONS）
    const out = path.join(dir, n + ".txt"), at = Date.now(); fs.writeFileSync(out, "");
    const r = spawnSync(process.execPath, run, { cwd: ROOT, encoding: "utf8", timeout: 120000, maxBuffer: 1 << 26, env: Object.assign({}, process.env, { QUICK_READS: out, NODE_OPTIONS: `--require "${__filename.split(path.sep).join("/")}"` }) });
    return { files: fs.readFileSync(out, "utf8").split("\n").filter(Boolean), sec: (Date.now() - at) / 1000, code: r.status };
  };
  if (who > 0) {
    const file = rel(process.argv[who + 1] || ""), word = path.basename(file), all = steps(fs.readFileSync(path.join(ROOT, "test/run_all.cjs"), "utf8"));
    if (!isFile(path.join(ROOT, file))) { console.log("沒有這個檔：" + file); process.exit(1); }
    const maybe = all.filter(a => mentions(path.join(ROOT, a[0]), word)), hit = []; console.log(`GitHub 會跑的 ${all.length} 項裡，${maybe.length} 支的程式提到 ${word}，一支一支真的跑：`);
    maybe.forEach((a, i) => { const t = a[0], r = reads(a, i); if (!r.files.includes(file)) return; hit.push(t); console.log(`　${r.sec.toFixed(1)} 秒　${t}${skipped([t], file, CHECKS).length ? SLOW[t] ? "　（快檢查不跑：" + SLOW[t] + "）" : "　✗ 快檢查不會跑" : ""}${r.code ? "　（自己沒過）" : ""}`); });
    const no = skipped(hit, file, CHECKS).filter(t => !SLOW[t]); console.log(no.length ? `✗ ${hit.length} 支真的讀了，${no.length} 支改到 ${word} 時快檢查不會跑：放進 quick.cjs，太慢的寫進 SLOW` : `✓ ${hit.length} 支真的讀了，快檢查都有跑，或寫了為什麼不放`); if (no.length) bad++;
  } else CHECKS.filter(c => c.on).forEach((c, i) => {
    const { files } = reads(c.run, i), m = missed(c, files); if (m.length) bad++;
    console.log(`${m.length ? "✗" : "✓"} ${c.run.join(" ")}：讀了 ${new Set(files).size} 個檔${m.length ? `，on 沒寫到 ${m.length} 個：${m.slice(0, 6).join("、")}` : ""}`);
  });
  fs.rmSync(dir, { recursive: true, force: true }); process.exitCode = bad ? 1 : 0;
}
