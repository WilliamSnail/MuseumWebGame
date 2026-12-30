// 幾支互不相干的檢查同時跑：node tools/dev/par.cjs tools/check/code_rules.cjs tools/check/repo_rules.cjs …（12-23，翊文：「整個流程的效率真的可以有考慮」）
// 全部都會跑完；有沒過的，把那幾支印的東西照順序印出來，結束碼 1。同時最多 heavy.cjs 的 jobs() 支。推之前的快檢查（tools/release/quick.cjs）用這支。
//   par([檔, [檔, 參數…]], { max, cwd, soft, softMs })   soft 裡的檔，從開始算過了 softMs 毫秒還沒跑完就停掉（late: true），不算沒過
const path = require("path"), { spawn } = require("./child.cjs"), { jobs } = require("./heavy.cjs");
async function par(list, { max = jobs(), cwd = process.cwd(), soft = new Set(), softMs = 0 } = {}) { // 照「現在在哪個資料夾」找檔，不照這支放在哪：從別的副本叫，會去檢查錯的那份還印「✓」（12-23）
  const files = list.map(x => [].concat(x)[0]), args = list.map(x => [].concat(x).slice(1)), out = new Array(files.length), t0 = Date.now(); let next = 0;
  const one = i => new Promise(done => {
    const t = Date.now(), left = soft.has(files[i]) ? softMs - (t - t0) : 0; let text = "", late = false, timer = null;
    if (soft.has(files[i]) && left <= 0) { out[i] = { file: files[i], code: 0, text, ms: 0, late: true }; done(); return; }
    const c = spawn(process.execPath, [path.resolve(cwd, files[i]), ...args[i]], { cwd, stdio: ["ignore", "pipe", "pipe"] }); if (left > 0) timer = setTimeout(() => { late = true; c.kill(); }, left);
    c.stdout.on("data", d => { text += d; }); c.stderr.on("data", d => { text += d; });
    const end = code => { clearTimeout(timer); out[i] = Object.assign({ file: files[i], code: late ? 0 : code, text, ms: Date.now() - t }, late ? { late } : null); done(); };
    c.on("error", e => { text += String(e.message); end(1); }); c.on("close", code => end(code === null ? 1 : code)); // 被關掉（code 是 null）也算沒過
  });
  const line = async () => { while (next < files.length) await one(next++); };
  await Promise.all(Array.from({ length: Math.min(max, files.length) }, line));
  return out;
}
module.exports = { par };
if (require.main === module) par(process.argv.slice(2)).then(r => {
  const bad = r.filter(x => x.code !== 0);
  for (const x of r) console.log(`${x.code ? "✗" : "✓"} ${x.file}（${(x.ms / 1000).toFixed(1)} 秒）`);
  for (const x of bad) console.log(`\n✗ ${x.file} 沒過：\n${x.text}`);
  process.exitCode = bad.length ? 1 : 0;
});
