// npm run box（送到 Homelab-testbed 跑測試，決定 0289）：用假的 ssh（在暫存資料夾裡假裝那台）跑一遍。不連任何機器。
const assert = require("assert"), fs = require("fs"), path = require("path");
const { spawn, spawnSync } = require("../../tools/dev/child.cjs");
const { command, maxArg, gameArgs, NO_HOST, OFF } = require("../../tools/dev/box.cjs");
const tmp = require("../tmp_dir.cjs"); // 暫存資料夾結束時自己刪

const BOX = path.join(__dirname, "..", "..", "tools", "dev", "box.cjs");
const write = (p, t) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); };
const slash = p => p.replace(/\\/g, "/"), CHILD = JSON.stringify(slash(path.join(__dirname, "..", "..", "tools", "dev", "child.cjs")));
const git = (cwd, ...args) => { const r = spawnSync("git", ["-c", "user.name=a", "-c", "core.autocrlf=false", ...args], { cwd, encoding: "utf8" }); assert.strictEqual(r.status, 0, `git ${args.join(" ")}：${r.stderr}`); return r.stdout.trim(); };
const commit = (cwd, msg, who = "me@example.com") => { git(cwd, "add", "-A"); git(cwd, "-c", `user.email=${who}`, "commit", "-qm", msg); };
const nap = ms => new Promise(r => setTimeout(r, ms));
const until = async (ok, what) => { for (let i = 0; i < 1500; i++) { if (ok()) return; await nap(20); } assert.fail(typeof what === "function" ? what() : what); };

const running = new Set(); // 有一組沒過：別組開著的要關掉，不然放行檔永遠等不到
// 一套假的兩台：每一組自己一套，才能同時跑、互不排隊
function fixture() {
  const dir = tmp.tmpDir("box-test-"), at = (...p) => path.join(dir, ...p);
  // 假的 ssh：只認 box.cjs 和 git 會下的那四種指令，在「那台的家目錄」裡做
  write(at("ssh.cjs"), `const fs = require("fs"), path = require("path"), cp = require(${CHILD});
  const a = process.argv.slice(2); while (a[0] === "-o" || a[0] === "-L") a.splice(0, 2);
  const host = a.shift(), line = a.join(" "), home = ${JSON.stringify(slash(at("home")))};
  if (host === "off") process.exit(255);
  process.chdir(home); if (host === "waking" && !fs.existsSync("woken")) { fs.writeFileSync("woken", ""); process.exit(255); } const env = Object.assign({}, process.env, { HOME: home, USERPROFILE: home });
  let m;
  if ((m = /^mkdir -p '(.+)'$/.exec(line))) fs.mkdirSync(m[1], { recursive: true });
  else if ((m = /^touch '(.+)'$/.exec(line))) fs.writeFileSync(m[1], "");
  else if ((m = /^cat > '(.+)'$/.exec(line))) fs.writeFileSync(m[1], fs.readFileSync(0));
  else if ((m = /^git-receive-pack '(.+)'$/.exec(line))) process.exit(cp.spawnSync("git", ["receive-pack", m[1]], { stdio: "inherit", env }).status);
  else if ((m = /^node '(.+?)' (\\S+);/.exec(line))) { const r = cp.spawn("node", [m[1], m[2]], { stdio: ["pipe", "inherit", "inherit"], env }); process.stdin.pipe(r.stdin); r.stdin.on("error", () => {});
    const cut = setInterval(() => { if (fs.existsSync(${JSON.stringify(slash(at("cut")))})) { clearInterval(cut); process.stdin.unpipe(r.stdin); r.stdin.end(); } }, 50); // 假裝連線斷了
    r.on("close", c => { fs.rmSync(m[1], { force: true }); process.exit(c === null ? 1 : c); }); }
  else { console.log("假 ssh 不認得：" + line); process.exit(9); }`);
  // 原始的 repo、桌機的副本、那台上的 clone
  const origin = at("origin.git"), desk = at("desk");
  fs.mkdirSync(at("home"), { recursive: true });
  git(dir, "init", "-q", "--bare", "-b", "main", origin);
  git(dir, "clone", "-q", origin, desk);
  write(at("desk", "package.json"), JSON.stringify({ name: "x", private: true, scripts: { test: "node t.js", build: "node b.js" } }));
  write(at("desk", "t.js"), "console.log('測試跑了')");
  write(at("desk", "b.js"), "console.log('打包了')");
  write(at("desk", "shared.txt"), "原本\n");
  commit(desk, "起頭"); git(desk, "push", "-q", "origin", "HEAD:main"); git(desk, "fetch", "-q");
  git(dir, "clone", "-q", origin, at("home", "mw"));
  // 假的 /srv/hub：共用鎖、使用紀錄
  write(at("hub", "使用紀錄.md"), "# 使用紀錄\n"); write(at("hub", "heavy.lock"), "");
  const ENV = Object.assign({}, process.env, { MUSEUM_BOX_HUB: at("hub"), MUSEUM_BOX_TOTAL_MB: "1", MUSEUM_BOX_TICK_MS: "50", MUSEUM_BOX: "fake", MUSEUM_BOX_SSH: `node ${slash(at("ssh.cjs"))}` });
  const start = (args, env = {}) => { const p = spawn("node", [BOX, ...args], { cwd: desk, env: Object.assign({}, ENV, env), stdio: ["ignore", "pipe", "pipe"] }); p.text = ""; p.stdout.on("data", d => (p.text += d)); p.stderr.on("data", d => (p.text += d)); p.done = new Promise(res => p.on("close", res)); running.add(p); p.done.then(() => running.delete(p)); return p; };
  const box = async (args = [], env = {}) => { const p = start(args, env), late = setTimeout(() => p.kill(), 60000), code = await p.done; clearTimeout(late); return { code, text: p.text }; };
  const leftovers = () => fs.readdirSync(at("home", "mw-box")).filter(n => /^(run-|runner-)/.test(n));
  // 「跑很久的工作」：不睡固定秒數，看到放行檔才結束。held(名字, 結束時印的那句) 寫出腳本；go(名字) 放行、hold(名字) 收回
  const gate = n => at("go-" + n), go = n => write(gate(n), "1"), hold = n => fs.rmSync(gate(n), { force: true });
  const held = (n, say) => `const fs = require("fs"); const t = setInterval(() => { if (fs.existsSync(${JSON.stringify(slash(gate(n)))})) { clearInterval(t); clearTimeout(late); console.log(${say}) } }, 20), late = setTimeout(() => process.exit(1), 60000)`;
  return { dir, at, origin, desk, start, box, leftovers, go, hold, held };
}
const SMALL = ["run", "node", "tools/check/ui_check.cjs", "--screens", "lobby,casino:德州"], FIT = { MUSEUM_BOX_SMALL_MB: "1", MUSEUM_BOX_SPARE_MB: "1" };
// 大件：開一個、等它真的開始
const bigOne = async f => { f.hold("big"); const p = f.start(["run", "node", "big.js"]); await until(() => p.text.includes("▶"), () => "大件沒開始\n" + p.text); return p; };
const bigFiles = f => write(f.at("desk", "big.js"), f.held("big", `require("fs").existsSync("big.js") ? "大件的資料夾還在" : "不見了"`));

// 指令怎麼拼、送過去跑、結果、不送的情形
async function basics() {
  const { at, desk, box, leftovers } = fixture();
  // 指令怎麼拼
  assert.strictEqual(command([]), null); assert.strictEqual(command(["econ:check"]), "npm run econ:check"); assert.strictEqual(command(["run", "node", "a b.cjs", "1000"]), 'node "a b.cjs" 1000');
  for (const bad of ["a;rm", "$(x)", 'a"b', "a|b"]) assert.throws(() => command(["run", "node", bad]), /不能有/, bad);

  let r = await box([], { MUSEUM_BOX: "" }); assert.deepStrictEqual([r.code, r.text.includes(NO_HOST), /box\.json/.test(r.text) && /"host"/.test(r.text)], [2, true, true], r.text);
  const t0 = Date.now(); r = await box([], { MUSEUM_BOX: "off", MUSEUM_BOX_WAIT_MS: "1" }); assert.deepStrictEqual([r.code, r.text.includes(OFF)], [3, true], r.text); assert.ok(Date.now() - t0 < 10000, "連不到要 10 秒內回");
  // 那台睡著：第一次連不上要再試；等太久印一行；等滿才算不通
  r = await box(["run", "node", "b.js"], { MUSEUM_BOX: "waking", MUSEUM_BOX_RETRY_MS: "20", MUSEUM_BOX_SLOW_MS: "1" }); assert.strictEqual(r.code, 0, r.text); assert.ok(r.text.includes("測試機在開機") && fs.existsSync(at("home", "woken")), r.text);
  r = await box([], { MUSEUM_BOX: "off", MUSEUM_BOX_WAIT_MS: "600", MUSEUM_BOX_RETRY_MS: "100", MUSEUM_BOX_SLOW_MS: "1" }); assert.deepStrictEqual([r.code, r.text.includes(OFF), r.text.includes("測試機在開機")], [3, true, true], r.text);

  r = await box(); assert.strictEqual(r.code, 0, r.text); assert.ok(/測試跑了/.test(r.text) && /打包了/.test(r.text) && /✓ 都過了/.test(r.text), r.text); assert.ok(!/沒提交/.test(r.text), r.text); assert.ok(/同時開 [2-8] 支/.test(r.text), r.text);
  assert.deepStrictEqual(leftovers(), [], "跑完要收掉");
  assert.ok(/｜Yuga｜npm run box（desk（.*整套測試和打包｜通過，跑 \d+ 秒（另外等了 \d+ 秒：排隊、等記憶體）｜無/.test(fs.readFileSync(at("hub", "使用紀錄.md"), "utf8")), "使用紀錄要寫一行");
}

// 那台忙不過來、記憶體不夠，和不該送的情形
async function refused() {
  const { at, desk, start, box, origin, dir } = fixture(); let r;
  // 那台別的專案抓著共用鎖：要等它放開（有 flock 的機器才測得到）
  if (spawnSync("flock", ["--version"], { encoding: "utf8" }).status === 0) {
    const other = spawn("flock", [at("hub", "heavy.lock"), "sh", "-c", "echo locked; cat >/dev/null"], { stdio: ["pipe", "pipe", "inherit"] }); let got = false; other.stdout.on("data", () => (got = true)); await until(() => got, "別人的鎖沒拿到");
    const p = start(["run", "node", "b.js"], { MUSEUM_BOX_TELL_MS: "300" }); await until(() => fs.existsSync(at("home", "mw-box", "queue", "lock")), () => "沒排到\n" + p.text);
    await until(() => /heavy\.lock：帳號 \S+ 的、已經跑/.test(p.text), () => "要說是誰握著鎖、多久了\n" + p.text);
    await nap(1500); assert.ok(!p.text.includes("▶") && !fs.readdirSync(at("home", "mw-box")).some(n => n.startsWith("run-")), "共用鎖沒有擋住：" + p.text); other.stdin.end(); assert.strictEqual(await p.done, 0, p.text);
  }

  write(at("desk", "t.js"), "process.exit(1)");
  r = await box(); assert.ok(/沒提交的沒測到/.test(r.text) && r.code === 0, "沒提交的不會送過去：" + r.text);
  const good = git(desk, "rev-parse", "HEAD");
  git(desk, "checkout", "-qb", "work"); commit(desk, "弄壞");
  r = await box(["--sha", good]); assert.strictEqual(r.code, 0, "--sha 送指定的提交，不是現在這個：" + r.text);
  r = await box(["--sha", "abc"]); assert.strictEqual(r.code, 2, r.text);
  r = await box(); assert.strictEqual(r.code, 1, r.text); assert.ok(/✗ 沒過：npm test/.test(r.text), r.text);

  // 記憶體不夠：停下來、講清楚不是測試沒過
  write(at("desk", "slow.js"), "setInterval(() => {}, 20)"); commit(desk, "慢的"); // 不會自己結束：記憶體那一關停掉它
  r = await box(["run", "node", "slow.js"], { MUSEUM_BOX_MIN_MB: "99999999" }); assert.strictEqual(r.code, 4, r.text); assert.ok(/是記憶體不夠，不是測試沒過/.test(r.text), r.text);

  // 併不起來
  const other = at("other"); git(dir, "clone", "-q", origin, other); write(at("other", "shared.txt"), "別人改的\n"); commit(other, "別人"); git(other, "push", "-q", "origin", "HEAD:main");
  write(at("desk", "shared.txt"), "我改的\n"); commit(desk, "撞");
  r = await box(); assert.strictEqual(r.code, 5, r.text); assert.ok(/併不起來/.test(r.text) && /shared\.txt/.test(r.text), r.text);

  // 外人的提交不送
  git(desk, "checkout", "-qb", "outside", "origin/main"); write(at("desk", "o.js"), "1"); commit(desk, "外人", "stranger@example.com");
  r = await box(); assert.strictEqual(r.code, 2, r.text); assert.ok(/外人/.test(r.text), r.text);
}

// 大件一次一個、後面的排隊；不是小件的照舊排隊；小件卡住有上限
async function queueing() {
  const f = fixture(), { at, desk, start, box, leftovers, go, hold, held } = f;
  write(at("desk", "slow.js"), held("slow", "'慢的跑完'")); bigFiles(f); write(at("desk", "tools", "check", "ui_check.cjs"), "console.log('小件跑了')"); commit(desk, "排隊用");
  // 一次一個，後面的排隊、看得到前面是誰
  hold("slow"); const a = start(["run", "node", "slow.js"]); await until(() => a.text.includes("▶"), "第一個沒開始");
  const b = start(["run", "node", "b.js"]); await until(() => /前面是：desk（/.test(b.text), () => b.text); assert.ok(!b.text.includes("▶"), b.text); go("slow");
  assert.deepStrictEqual([await a.done, await b.done], [0, 0], a.text + b.text);
  // 不是「量幾個畫面」的、畫面太多的：照舊排隊
  for (const args of [["run", "node", "b.js"], ["run", "node", "tools/check/ui_check.cjs"]]) {
    const big = await bigOne(f), next = start(args, FIT); await until(() => /前面是：desk（/.test(next.text), () => next.text); go("big");
    assert.deepStrictEqual([await big.done, await next.done], [0, 0], next.text);
  }
  write(at("desk", "tools", "check", "ui_check.cjs"), "setInterval(() => {}, 1000)"); commit(desk, "小件卡住");
  const stuck = await box(SMALL, Object.assign({ MUSEUM_BOX_SMALL_MS: "1000" }, FIT)); assert.strictEqual(stuck.code, 7, stuck.text); assert.ok(/不是沒過/.test(stuck.text), stuck.text);
  assert.deepStrictEqual(leftovers(), [], "跑完要收掉");
  // 大件也有上限：超過就停、說是誰的哪一件、鎖放開，下一個接得上
  assert.deepStrictEqual([maxArg(["--max", "60", "econ:check"]), maxArg(["econ:check"]).max], [{ max: 60, rest: ["econ:check"] }, 0]);
  for (const bad of ["0", "x", "999"]) assert.throws(() => maxArg(["--max", bad]), /寫法/, bad);
  write(at("desk", "hang.js"), "setInterval(() => {}, 1000)"); commit(desk, "大件卡住");
  const over = start(["run", "node", "hang.js"], { MUSEUM_BOX_LIMIT_MS: "4000" }); await until(() => over.text.includes("▶"), () => over.text);
  const after = start(["run", "node", "b.js"], { MUSEUM_BOX_TELL_MS: "200" }); await until(() => /前面是：desk（[^）]*）已經跑/.test(after.text), () => "排隊要印前面的跑多久了\n" + after.text);
  assert.deepStrictEqual([await over.done, await after.done], [7, 0], over.text + after.text);
  assert.ok(/desk（[^）]*） 的「node hang\.js」跑超過/.test(over.text) && /不是沒過/.test(over.text), over.text);
  assert.ok(/node hang\.js｜跑太久，停了/.test(fs.readFileSync(at("hub", "使用紀錄.md"), "utf8")), "使用紀錄要寫");
  // --max 蓋過預設
  const short = await box(["--max", "1", "run", "node", "b.js"], { MUSEUM_BOX_LIMIT_MS: "1" }); assert.strictEqual(short.code, 0, short.text);
  assert.deepStrictEqual(leftovers(), [], "跑完要收掉");
}

// 一大一小：量幾個畫面的小件不用等大件；大件的資料夾不能被它清掉；記憶體不夠就等大件跑完
async function smallBeside() {
  const f = fixture(), { at, desk, start, leftovers, go } = f;
  write(at("desk", "tools", "check", "ui_check.cjs"), "console.log('小件跑了')"); bigFiles(f); commit(desk, "一大一小");
  let big = await bigOne(f);
  let little = start(SMALL, FIT); assert.strictEqual(await little.done, 0, little.text); assert.ok(big.exitCode === null && /小件跑了/.test(little.text), "小件應該不用等大件：" + little.text);
  go("big"); assert.strictEqual(await big.done, 0, big.text); assert.ok(/大件的資料夾還在/.test(big.text), big.text);
  big = await bigOne(f);
  little = start(SMALL, { MUSEUM_BOX_SMALL_MB: "1", MUSEUM_BOX_SPARE_MB: "99999999" });
  await until(() => little.text.includes("旁邊還有大件"), () => "記憶體不夠要等：" + little.text); await nap(300); assert.ok(!little.text.includes("▶"));
  go("big"); assert.deepStrictEqual([await big.done, await little.done], [0, 0], big.text + little.text);
  // 小件在等記憶體時，有人在等整把鎖：要先放開，不能互相等
  big = await bigOne(f);
  little = start(SMALL, { MUSEUM_BOX_SMALL_MB: "1", MUSEUM_BOX_SPARE_MB: "99999999", MUSEUM_BOX_LOCKS: at("locks") });
  await until(() => little.text.includes("旁邊還有大件"), () => little.text);
  write(at("locks"), `1: -> FLOCK  ADVISORY  WRITE 1 08:01:${fs.statSync(at("hub", "heavy.lock")).ino} 0 EOF\n`);
  await until(() => little.text.includes("讓它先"), () => "要讓給等整把鎖的：" + little.text); write(at("locks"), ""); go("big");
  assert.deepStrictEqual([await big.done, await little.done], [0, 0], big.text + little.text);
  assert.deepStrictEqual(leftovers(), [], "跑完要收掉");
}

// 連線斷了、或桌機那邊很久沒聲音：那邊的程式要停、收掉、鎖要放開
async function cutOff() {
  const { at, desk, start, leftovers } = fixture();
  write(at("desk", "hang.js"), `require("fs").writeFileSync(${JSON.stringify(slash(at("hang.pid")))}, String(process.pid)); setInterval(() => {}, 1000)`); commit(desk, "卡住的");
  const gone = async (how, env, cutIt) => {
    fs.rmSync(at("hang.pid"), { force: true }); fs.rmSync(at("cut"), { force: true });
    const c = start(["run", "node", "hang.js"], env); await until(() => fs.existsSync(at("hang.pid")) && fs.readFileSync(at("hang.pid"), "utf8"), how + "：卡住的那支沒開始\n" + c.text);
    const pid = +fs.readFileSync(at("hang.pid"), "utf8"); if (cutIt) write(at("cut"), "1");
    assert.strictEqual(await c.done, 6, how + "\n" + c.text);
    await until(() => { try { process.kill(pid, 0); return false; } catch (e) { return true; } }, how + "：那邊的程式沒停");
    assert.ok(!leftovers().some(n => n.startsWith("run-")) && !fs.existsSync(at("home", "mw-box", "queue", "lock")), how + "：沒收掉、鎖沒放開");
  };
  await gone("斷線", {}, true); await gone("很久沒聲音", { MUSEUM_BOX_SILENT_MS: "3000" }, false);
  fs.rmSync(at("cut"), { force: true });

}

// 開遊戲：開得起來、--stop 收得乾淨、斷線也收、別人開著的不動
async function playing() {
  const { at, desk, start, box, leftovers } = fixture(); let r;
  assert.strictEqual(gameArgs(["econ:check"]), null); assert.deepStrictEqual(gameArgs(["game"]).ports, [5507, 16099, 15180, 12101, 16100, 16150]);
  assert.throws(() => gameArgs(["game", "--set", "x"]), /寫法/);
  const port = 20000 + (process.pid % 20000), GAME = ["game", "--set", "37", "--port", String(port)];
  write(at("desk", "local.js"), `const fs = require("fs"), cp = require(${CHILD}), pid = ${JSON.stringify(slash(at("game.pid")))};
const a = process.argv.slice(2), port = a[a.indexOf("--port") + 1];
if (a.includes("--stop")) { try { process.kill(+fs.readFileSync(pid, "utf8")); fs.rmSync(pid); } catch (e) {} }
else { const s = cp.spawn("node", ["-e", "require('net').createServer(c => c.destroy()).listen(" + port + ", '127.0.0.1')"], { detached: true, stdio: "ignore" }); s.unref(); fs.writeFileSync(pid, String(s.pid));
  const t = setInterval(() => require("net").connect(+port, "127.0.0.1", () => { console.log("好了：" + port); process.exit(0); }).on("error", () => {}), 20); }`);
  write(at("desk", "package.json"), JSON.stringify({ name: "x", private: true, scripts: { test: "node t.js", build: "node b.js", local: "node local.js" } })); commit(desk, "假遊戲");
  const net = require("net"), isUp = () => new Promise(res => net.connect(port, "127.0.0.1", function () { this.destroy(); res(true); }).on("error", () => res(false)));
  const closed = async (how) => { assert.strictEqual(await isUp(), false, how + "：遊戲還開著"); assert.ok(!leftovers().some(n => n.startsWith("run-")) && !fs.existsSync(at("home", "mw-box", "game.json")) && !fs.existsSync(at("home", "mw-box", "queue", "lock")), how + "：沒收乾淨"); };
  let g = start(GAME); await until(() => g.text.includes("✓ 開著"), "遊戲沒開起來\n" + g.text); assert.strictEqual(await isUp(), true);
  r = await box(["game", "--stop"]); assert.strictEqual(r.code, 0, r.text);
  assert.strictEqual(await g.done, 0, g.text); await closed("--stop");
  g = start(GAME); await until(() => g.text.includes("✓ 開著"), "第二次沒開起來\n" + g.text); write(at("cut"), "1");
  assert.strictEqual(await g.done, 6, g.text); await closed("斷線"); fs.rmSync(at("cut"));
  const taken = net.createServer(c => c.destroy()); await new Promise(res => taken.listen(port, "127.0.0.1", res));
  g = start(GAME); assert.strictEqual(await g.done, 2, g.text); assert.ok(/這台的連接埠/.test(g.text), g.text);
  g = start(GAME, { MUSEUM_BOX_NO_PORT_CHECK: "1" }); assert.strictEqual(await g.done, 7, g.text); assert.ok(/有人開著，沒動它/.test(g.text), g.text); assert.strictEqual(await isUp(), true);
  taken.close();

}

(async () => {
  await Promise.all([basics(), refused(), queueing(), smallBeside(), cutOff(), playing()]);
  console.log("box（Homelab-testbed 一行指令）：過了");
})().catch(e => { console.error(e); for (const p of running) p.kill(); process.exit(1); });
