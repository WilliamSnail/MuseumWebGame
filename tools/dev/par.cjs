// 幾支互不相干的檢查同時跑：node tools/dev/par.cjs tools/check/code_rules.cjs tools/check/repo_rules.cjs …（12-23，翊文：「整個流程的效率真的可以有考慮」）
// 全部都會跑完；有沒過的，把那幾支印的東西照順序印出來，結束碼 1。同時最多 heavy.cjs 的 jobs() 支。上線（ship.cjs）的快檢查用這支。
const path = require("path"), { spawn } = require("./child.cjs"), { jobs } = require("./heavy.cjs");
async function par(files, { max = jobs(), cwd = process.cwd() } = {}) { // 照「現在在哪個資料夾」找檔，不照這支放在哪：從別的副本叫，會去檢查錯的那份還印「✓」（12-23）
  const out = new Array(files.length); let next = 0;
  const one = i => new Promise(done => {
    const t = Date.now(); let text = "";
    const c = spawn(process.execPath, [path.resolve(cwd, files[i])], { cwd, stdio: ["ignore", "pipe", "pipe"] });
    c.stdout.on("data", d => { text += d; }); c.stderr.on("data", d => { text += d; });
    const end = code => { out[i] = { file: files[i], code, text, ms: Date.now() - t }; done(); };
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
