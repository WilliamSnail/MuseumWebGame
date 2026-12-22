// tools/dev/child.cjs 的 sweepStaleBrowsers：開瀏覽器的 node 已經不在（被硬關），下次開瀏覽器前要把它留下的設定資料夾收掉；還活著的不能動
const assert = require("assert"), fs = require("fs"), path = require("path"), os = require("os");
const { killBrowserProfile, staleProfiles, sweepStaleBrowsers } = require("../../tools/dev/child.cjs");
const { tmpDir } = require("../tmp_dir.cjs");
let pass = 0, fail = 0;
const T = (n, f) => { try { f(); pass++; } catch (e) { fail++; console.log("FAIL", n, "\n   ", e.message); } };
T("PID 已經不在的收掉、還活著的留著", () => {
  const root = tmpDir("sweep-test-"), dead = path.join(root, "a"), live = path.join(root, "b");
  fs.mkdirSync(dead); fs.mkdirSync(live); fs.writeFileSync(path.join(dead, ".owner"), "999999"); fs.writeFileSync(path.join(live, ".owner"), String(process.pid));
  const n = sweepStaleBrowsers(root);
  assert.strictEqual(n, 1); assert.ok(!fs.existsSync(dead), "死掉的資料夾刪了"); assert.ok(fs.existsSync(live), "自己的留著");
});
T("標成 0 的、沒有紀錄的舊資料夾也收；剛開的、不是我們的不動（12-22：紀錄被刪掉的 65 支再也收不到）", () => {
  const root = tmpDir("sweep-test-"), mk = (n, own, old) => { const p = path.join(root, n); fs.mkdirSync(p); if (own != null) fs.writeFileSync(path.join(p, ".owner"), own); if (old) { const t = new Date(Date.now() - 3600000); fs.utimesSync(p, t, t); } return p; };
  const zero = mk("crate_zero", "0"), lost = mk("crate_lost", null, true), fresh = mk("crate_fresh", null), other = mk("EBWebView", null, true);
  assert.deepStrictEqual(staleProfiles(root).map(p => path.basename(p)).sort(), ["crate_lost", "crate_zero"]);
  assert.strictEqual(sweepStaleBrowsers(root), 2); [zero, lost].forEach(p => assert.ok(!fs.existsSync(p))); [fresh, other].forEach(p => assert.ok(fs.existsSync(p)));
});
T("資料夾刪不掉（還有程式佔著）：紀錄留著、標成 0，下次還認得出來", () => {
  const root = tmpDir("sweep-test-"), p = path.join(root, "crate_busy"); fs.mkdirSync(p); fs.writeFileSync(path.join(p, ".owner"), String(process.pid)); fs.writeFileSync(path.join(p, "lock"), "x");
  const rm = fs.rmSync; fs.rmSync = (f, o) => { if (String(f).endsWith("lock")) throw Object.assign(new Error("busy"), { code: "EBUSY" }); return rm(f, o); };
  try { killBrowserProfile(p); } finally { fs.rmSync = rm; }
  assert.strictEqual(fs.readFileSync(path.join(p, ".owner"), "utf8"), "0"); assert.deepStrictEqual(staleProfiles(root), [p]);
});
console.log(`${pass} passed, ${fail} failed（無頭瀏覽器收乾淨）`);
process.exit(fail ? 1 : 0);
