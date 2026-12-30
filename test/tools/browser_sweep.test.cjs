// tools/dev/child.cjs 的 sweepStaleBrowsers：開瀏覽器的 node 已經不在（被硬關），下次開瀏覽器前要把它留下的設定資料夾收掉；還活著的不能動
const assert = require("assert"), fs = require("fs"), path = require("path"), os = require("os");
const { browserGate, myEmu, killBrowserProfile, spawnSync, staleProfiles, sweepStaleBrowsers } = require("../../tools/dev/child.cjs");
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
T("看門程式：開它的程式已經不在，就把資料夾收掉、自己結束；太久也收", () => {
  const root = tmpDir("sweep-test-"), run = (own, min) => { const p = path.join(root, "crate_w" + own); fs.mkdirSync(p); fs.writeFileSync(path.join(p, ".owner"), String(own)); const r = spawnSync(process.execPath, [path.join(__dirname, "..", "..", "tools", "dev", "browser_watch.cjs"), String(own), p, "0", String(min)], { timeout: 40000, env: Object.assign({}, process.env, { MUSEUM_WATCH_MS: "100" }) }); return r.status === 0 && !fs.existsSync(p); };
  assert.ok(run(999999, 5), "主人不在了"); assert.ok(run(process.pid, 0.002), "主人還在，但是開太久");
});
T("開瀏覽器先排隊：滿三個就等、記憶體不夠也等，等不到就丟錯；自己已經有一個的不用排；不是瀏覽器的不管", () => {
  const root = tmpDir("sweep-test-"), mk = (n, own) => { const p = path.join(root, n); fs.mkdirSync(p); if (own) fs.writeFileSync(path.join(p, ".owner"), String(own)); return p; }, said = [];
  const go = (p, o) => browserGate(["--headless=new", "--user-data-dir=" + p], Object.assign({ force: true, wait: 50, every: 20, free: () => 9, say: t => said.push(t) }, o)), a = mk("crate_1"), other = process.ppid;
  go(a); assert.strictEqual(fs.readFileSync(path.join(a, ".owner"), "utf8"), String(process.pid)); fs.rmSync(a, { recursive: true });
  assert.throws(() => go(mk("crate_2"), { free: () => 1 }), /1\.0 GB/); assert.match(said.pop(), /記憶體/);
  assert.throws(() => go(mk("crate_q"), { free: () => 6 }), /等不到/, "開完剩不到 5 GB 就不開（瀏覽器先算 1.5 GB）");
  ["crate_x", "phone_y", "uichk_z"].forEach(n => mk(n, other)); const b = mk("crate_3"); assert.throws(() => go(b), /現在開著 3 個/); assert.match(said.pop(), /3 個/);
  mk("crate_mine", process.pid); go(b); assert.strictEqual(browserGate(["a.cjs"]), 0);
});
T("照先來後到：前面有人在排就等，後來的不擋；排到或放棄都把自己的號碼收掉；人不在的號碼不算（12-23）", () => {
  const root = tmpDir("sweep-test-"), line = path.join(root, "museum_browser_wait"), mk = n => { const p = path.join(root, n); fs.mkdirSync(p); return p; }, put = (pid, at) => { fs.mkdirSync(line, { recursive: true }); fs.writeFileSync(path.join(line, pid + ".json"), JSON.stringify({ at })); }, left = () => fs.readdirSync(line).filter(f => f === process.pid + ".json").length;
  const go = (p, o) => browserGate(["--headless=new", "--user-data-dir=" + p], Object.assign({ force: true, wait: 50, every: 20, free: () => 20, quiet: () => false, max: 1, say: () => {} }, o));
  put(process.ppid, Date.now() - 60000); assert.throws(() => go(mk("crate_1")), /等不到空位/, "前面有人，只有一個空位"); assert.strictEqual(left(), 0);
  assert.throws(() => go(mk("crate_2"), { max: 3, free: () => 7.5 }), /等不到空位/, "前面那個也要用 1.5 GB，不夠兩個人開"); const a = mk("crate_3"); go(a, { max: 2 }); fs.rmSync(a, { recursive: true }); assert.strictEqual(left(), 0);
  put(process.ppid, Date.now() + 60000); const b = mk("crate_4"); go(b); fs.rmSync(b, { recursive: true }); put(999999, 1); fs.unlinkSync(path.join(line, process.ppid + ".json")); go(mk("crate_5"));
});
T("等記憶體：講要多少、剩多少；超過時間就停，把這支用的那套模擬器收掉（12-24）", () => {
  const root = tmpDir("sweep-test-"), p = path.join(root, "crate_m"), said = [], stopped = []; fs.mkdirSync(p);
  assert.throws(() => browserGate(["--headless=new", "--user-data-dir=" + p], { force: true, every: 10, memWait: 60, free: () => 6.4, say: t => said.push(t), emu: () => 3, stopEmu: n => stopped.push(n) }), /等記憶體超過.*要 6\.5 GB，現在 6\.4.*第 3 套模擬器收掉了/);
  assert.deepStrictEqual(stopped, [3]); assert.strictEqual(said[0], "在等記憶體：要 6.5 GB，現在 6.4");
});
T("只認自己的模擬器：--set 或 --port 對得上、而且是這份工作副本開的才收", () => {
  const dir = tmpDir("sweep-test-"), me = path.join(dir, "me"), put = (set, port, cwd) => fs.writeFileSync(path.join(dir, `pepe-local-game-${set}.json`), JSON.stringify({ port, owner: { cwd } }));
  put(3, 5393, me); put(4, 5394, path.join(dir, "other"));
  assert.strictEqual(myEmu(["node", "x", "--set", "3"], me, dir), 3); assert.strictEqual(myEmu(["node", "x", "--port", "5393"], me, dir), 3);
  assert.strictEqual(myEmu(["node", "x", "--set", "4"], me, dir), null, "別人開的不收"); assert.strictEqual(myEmu(["node", "x"], me, dir), null);
});
T("Homelab-testbed 上（MUSEUM_BOX_REMOTE）不照桌機的記憶體排隊：那台自己有鎖和下限，照桌機的永遠等不到（12-28）", () => {
  const root = tmpDir("sweep-test-"), p = path.join(root, "crate_b"), had = process.env.MUSEUM_BOX_REMOTE; fs.mkdirSync(p); process.env.MUSEUM_BOX_REMOTE = "1";
  try { assert.strictEqual(browserGate(["--headless=new", "--user-data-dir=" + p], { free: () => 1 }), 0); } finally { if (had === undefined) delete process.env.MUSEUM_BOX_REMOTE; else process.env.MUSEUM_BOX_REMOTE = had; }
});
console.log(`${pass} passed, ${fail} failed（無頭瀏覽器收乾淨）`);
process.exit(fail ? 1 : 0);
