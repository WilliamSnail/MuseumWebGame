// tools/dev/par.cjs：幾支檢查同時跑。全部都要跑完、有壹支壞就算沒過、印得出是哪支、同時不超過上限
const assert = require("assert"), fs = require("fs"), path = require("path"), { tmpDir } = require("../tmp_dir.cjs"), { par } = require("../../tools/dev/par.cjs"), { spawnSync } = require("../../tools/dev/child.cjs");
(async () => {
  const d = tmpDir("par"), w = (n, s) => { const f = path.join(d, n); fs.writeFileSync(f, s); return f; };
  const beat = n => w(n, `const fs=require("fs"),l=${JSON.stringify(path.join(d, "log"))};fs.appendFileSync(l,"+");setTimeout(()=>{fs.appendFileSync(l,"-");console.log(${JSON.stringify(n)});},150);`);
  const ok = [1, 2, 3, 4].map(i => beat(`ok${i}.cjs`)), bad = w("bad.cjs", "console.error('我壞了');process.exit(3)");
  const r = await par([ok[0], bad, ...ok.slice(1), path.join(d, "沒有.cjs")], { max: 2 });
  assert.deepStrictEqual(r.map(x => x.code !== 0), [false, true, false, false, false, true], "壞的不會讓後面的不跑；檔不在也算沒過"); assert(r[1].text.includes("我壞了")); assert(r[0].text.includes("ok1"));
  let now = 0, top = 0; for (const c of fs.readFileSync(path.join(d, "log"), "utf8")) { now += c === "+" ? 1 : -1; top = Math.max(top, now); } assert(top <= 2, "同時不超過上限");
  const cli = (...a) => spawnSync(process.execPath, [path.join(__dirname, "../../tools/dev/par.cjs"), ...a], { encoding: "utf8" }), a = cli(ok[0], bad), b = cli(ok[0]);
  assert.strictEqual(a.status, 1); assert(/bad\.cjs 沒過：\r?\n我壞了/.test(a.stdout)); assert.strictEqual(b.status, 0);
  const c = spawnSync(process.execPath, [path.join(__dirname, "../../tools/dev/par.cjs"), "ok1.cjs"], { encoding: "utf8", cwd: d }); assert.strictEqual(c.status, 0, "相對路徑照現在的資料夾找");
  const arg = w("arg.cjs", "console.log(process.argv.slice(2).join('+'))"), slow = w("slow.cjs", "setTimeout(()=>{},20000)"), T = Date.now();
  const s = await par([[arg, "--base", "x"], slow, slow], { max: 2, soft: new Set([slow]), softMs: 900 });
  assert(s[0].text.includes("--base+x"), "可以帶參數"); assert(s[1].late && s[2].late && s[1].code === 0 && !s[0].late, "放得寬的跑太久就停掉，說是沒跑完，不算沒過"); assert(Date.now() - T < 12000, "真的有停");
  console.log("par ok");
})().catch(e => { console.error(e); process.exit(1); });
