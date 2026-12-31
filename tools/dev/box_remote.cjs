// Homelab-testbed 上跑的那一半（決定 0289）：桌機的 tools/dev/box.cjs 把這支整個傳過去再執行，所以只能用 Node 內建的東西。
//   排隊（大件一次一個；量幾個畫面的小件另一排，可以跟一件大的同時跑）→ 開自己的資料夾 → 併最新的 main → 套件（package-lock 變了才重裝）→ 跑 → 收掉。
// 桌機每 10 秒送一行；60 秒沒收到、或連線斷了，就停掉正在跑的、收掉、結束（鎖跟著放開）。
// 開遊戲（JSON 有 game）：同一個排隊和鎖，跑 npm run local，開著等到桌機叫關或斷線，再 --stop 收乾淨。
// 跑的時間有上限（排隊、等記憶體不算）：單一指令 20 分鐘、整套測試 30 分鐘、小件 30 分鐘，超過就停、放開鎖；開遊戲不算。要更久：--max。
//   01-01 出過事：一支照圖不結束，後面的人排了 40 分鐘。
// 用法（box.cjs 叫）：node box_remote.cjs <JSON>。JSON：{ id, repo, work, cmd: [..]|null, who, max 分鐘 }。
// 結束碼：0 過、1 沒過、4 記憶體不夠、5 跟 main 併不起來、6 斷線、7 準備不起來。
const fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto"), net = require("net"), cp = require("child_process"); // 這支整支傳到 Homelab-testbed 上跑，沒有 child.cjs；code_rules 的 CHILD_OK 有放行

const opt = JSON.parse(Buffer.from(process.argv[2], "base64").toString("utf8"));
const home = os.homedir(), abs = p => (path.isAbsolute(p) ? p : path.join(home, p));
const REPO = abs(opt.repo), WORK = abs(opt.work), BIG_Q = path.join(WORK, "queue"), SMALL_Q = path.join(WORK, "queue-small"), OWN = path.join(WORK, "own"), SMALL_RUN = path.join(WORK, "small-run"), REINSTALL = path.join(WORK, "reinstall"), DEPS = path.join(WORK, "deps"), RUN = path.join(WORK, "run-" + opt.id), GAME = path.join(WORK, "game.json");
// 那台是別的專案也會用的（它的 /srv/hub/AGENTS.md）：大家共用一把 heavy.lock、記憶體總共 3000 MB 以上才開跑、可用剩不到 300 MB 就停、跑完在使用紀錄寫一行
const HUB = process.env.MUSEUM_BOX_HUB || "/srv/hub", HUB_LOCK = path.join(HUB, "heavy.lock"), HUB_LOG = path.join(HUB, "使用紀錄.md");
const TOTAL_MB = +(process.env.MUSEUM_BOX_TOTAL_MB || 3000), GROW_MS = +(process.env.MUSEUM_BOX_GROW_MS || 5 * 60000);
const MIN_MB = +(process.env.MUSEUM_BOX_MIN_MB || 300), SILENT_MS = +(process.env.MUSEUM_BOX_SILENT_MS || 60000), WIN = process.platform === "win32";
const say = t => process.stdout.write(t + "\n");
const nap = ms => new Promise(r => setTimeout(r, ms));
const TICK = +(process.env.MUSEUM_BOX_TICK_MS || 500); // 多久看一次（排隊、鎖、斷線）；測試傳小的
const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
let child = null, holder = null, stopped = 0;
// 小件：只量 12 個以內畫面的版面、點擊。記憶體量過最多用 SMALL_MB，開跑時扣掉它要還剩 SPARE_MB（總量會自己變，只看現在剩多少）
const SMALL_MB = +(process.env.MUSEUM_BOX_SMALL_MB || 2300), SPARE_MB = +(process.env.MUSEUM_BOX_SPARE_MB || 800);
function isSmall(cmd) {
  const m = /^node tools\/check\/ui_(check|reach)\.cjs [^"]*--screens (?:"([^"]+)"|([^ "]+))(?: |$)/.exec(cmd || "");
  if (!m || /--jobs (?!1\b)/.test(cmd)) return false;
  // 點擊那支不寫 --jobs 會開 2 支，記憶體是照 1 支量的；一個畫面兩分半左右，所以畫面上限比版面少
  const n = (m[2] || m[3]).split(",").length; // 畫面名字常有中文（casino:德州）、有中文的指令會加引號
  return m[1] === "check" ? n <= 12 : n <= 6 && /--jobs 1\b/.test(cmd);
}
let small = isSmall(opt.cmd) && fs.existsSync(HUB_LOCK); // 沒有共用鎖的機器，一律一次一件
let queue = small ? SMALL_Q : BIG_Q;

function killTree(c) {
  if (!c || (WIN && c.exitCode !== null)) return; // Linux：外殼結束了，同一組的孫程序可能還在
  if (WIN) return cp.spawnSync("taskkill", ["/PID", String(c.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
  try { process.kill(-c.pid, "SIGKILL"); } catch (e) { try { c.kill("SIGKILL"); } catch (e2) { /* 已經結束 */ } }
}
function stop(code, why) { if (stopped) return; stopped = code; if (why) say(why); killTree(child); }
function release() { if (holder) { try { holder.stdin.end(); } catch (e) { /* 已經關了 */ } killTree(holder); holder = null; } }

// 斷線就停
let heard = Date.now();
process.stdin.on("data", () => { heard = Date.now(); });
process.stdin.on("end", () => stop(6));
process.stdin.on("error", () => stop(6));
process.stdout.on("error", () => stop(6));
for (const s of ["SIGHUP", "SIGTERM", "SIGINT"]) process.on(s, () => stop(6));
const watch = setInterval(() => { if (Date.now() - heard > SILENT_MS) stop(6); }, 2 * TICK);

const git = (args, cwd = REPO) => cp.spawnSync("git", ["-c", "user.name=box", "-c", "user.email=box@localhost", "-c", "core.autocrlf=false", ...args], { cwd, encoding: "utf8", windowsHide: true });
const need = (r, what) => { if (r.status !== 0) { say(`${what}沒做成：${(r.stderr || r.stdout || "").trim().slice(-500)}`); throw new Error("prep"); } return r.stdout.trim(); };

const ONE_MS = +(process.env.MUSEUM_BOX_LIMIT_MS || 20 * 60000), ALL_MS = +(process.env.MUSEUM_BOX_LIMIT_MS || 30 * 60000), SMALL_LIMIT_MS = +(process.env.MUSEUM_BOX_SMALL_MS || 30 * 60000), TELL_MS = +(process.env.MUSEUM_BOX_TELL_MS || 30000);
const long = ms => (ms < 90000 ? `${Math.max(1, Math.round(ms / 1000))} 秒` : `${Math.round(ms / 60000)} 分鐘`);
const myTicket = () => path.join(queue, process.pid + ".json");
// 開始跑了：單子上寫開跑時間（排在後面的人看得到跑多久了），超過上限就停
function limitRun() {
  const ms = opt.max ? opt.max * 60000 : small ? SMALL_LIMIT_MS : opt.cmd ? ONE_MS : ALL_MS;
  try { const t = JSON.parse(fs.readFileSync(myTicket(), "utf8")); fs.writeFileSync(myTicket(), JSON.stringify(Object.assign(t, { run: Date.now() }))); } catch (e) { /* 單子沒了不影響跑 */ }
  return setTimeout(() => stop(7, `✗ ${opt.who} 的「${opt.cmd || "整套測試和打包"}」跑超過 ${long(ms)}，停了、鎖放開了。是沒跑完，不是沒過。真的要跑更久：npm run box -- --max 分鐘數 …`), ms).unref();
}

// 排隊：每個人放一張單子，最前面那張才能跑。程式不在了，單子就不算
function tickets() {
  return fs.readdirSync(queue).filter(f => /^\d+\.json$/.test(f)).map(f => {
    const pid = parseInt(f, 10), p = path.join(queue, f);
    if (!alive(pid)) { fs.rmSync(p, { force: true }); return null; }
    try { return Object.assign({ pid }, JSON.parse(fs.readFileSync(p, "utf8"))); } catch (e) { return null; }
  }).filter(Boolean).sort((a, b) => a.at - b.at || a.pid - b.pid);
}
// 別的程式（或自己的另一半）正抓著這把鎖
const held = dir => { try { const pid = +fs.readFileSync(path.join(dir, "lock"), "utf8"); return pid !== process.pid && alive(pid); } catch (e) { return false; } };
function takeLock(dir = queue) {
  const lock = path.join(dir, "lock");
  fs.mkdirSync(dir, { recursive: true });
  try { fs.writeFileSync(lock, String(process.pid), { flag: "wx" }); } catch (e) {
    let pid = 0; try { pid = +fs.readFileSync(lock, "utf8"); } catch (e2) { return false; }
    if (pid && alive(pid)) return false;
    fs.rmSync(lock, { force: true }); return false; // 上一個被硬關：清掉，下一圈再拿
  }
  process.on("exit", () => unlock(dir));
  return true;
}
const unlock = dir => { const lock = path.join(dir, "lock"); try { if (+fs.readFileSync(lock, "utf8") === process.pid) fs.rmSync(lock, { force: true }); } catch (e) { /* 沒拿著 */ } };
async function waitTurn() {
  const mine = myTicket();
  fs.mkdirSync(queue, { recursive: true });
  fs.writeFileSync(mine, JSON.stringify({ at: Date.now(), who: opt.who }));
  process.on("exit", () => fs.rmSync(mine, { force: true }));
  let told = 0;
  for (;;) {
    const l = tickets(), i = l.findIndex(x => x.pid === process.pid);
    if (stopped) return;
    if (i === 0 && takeLock()) return; // 兩張單子同一瞬間放下去時，再靠這把鎖擋一次
    if (Date.now() - told > TELL_MS) { told = Date.now(); say(`Homelab-testbed 有人在用，前面是：${l.slice(0, i).map(x => x.who + (x.run ? `已經跑 ${long(Date.now() - x.run)}` : `等了 ${long(Date.now() - x.at)}、還沒開跑`)).join("、")}。排隊中…`); }
    await nap(TICK);
  }
}

const LOCKS = process.env.MUSEUM_BOX_LOCKS || "/proc/locks";
// 現在誰抓著共用鎖（別的專案的也看得到）：只寫帳號和多久，不印指令
function hubHolders() {
  try {
    const ino = fs.statSync(HUB_LOCK).ino;
    const pids = fs.readFileSync(LOCKS, "utf8").split("\n").filter(l => /FLOCK/.test(l) && !l.includes("->") && l.includes(`:${ino} `)).map(l => +l.trim().split(/\s+/)[4]);
    return [...new Set(pids)].filter(p => p && !(holder && p === holder.pid)).map(p => {
      const m = /^\s*(\S+)\s+(\d+)/.exec(cp.spawnSync("ps", ["-o", "user=,etimes=", "-p", String(p)], { encoding: "utf8" }).stdout || "");
      return m ? `帳號 ${m[1]} 的、已經跑 ${long(m[2] * 1000)}` : `程式 ${p}`;
    }).join("；");
  } catch (e) { return ""; }
}

// 有人在等整把鎖（別的專案，或還沒更新的舊版）：一起拿的那種鎖會一直插隊，看到就先不要拿
function wholeWaiting() {
  try {
    const ino = fs.statSync(HUB_LOCK).ino;
    return fs.readFileSync(LOCKS, "utf8").split("\n").some(l => /-> FLOCK .* WRITE /.test(l) && l.includes(`:${ino} `));
  } catch (e) { return false; }
}
// 共用的那把鎖（自己的大小兩件一起拿、別人拿整把）：開一支 flock 抓著，它的輸入一關就放開（這支被硬關也一樣）
async function hubLock() {
  if (!fs.existsSync(HUB_LOCK)) return;
  for (let told = 0; !stopped && wholeWaiting(); await nap(TICK)) if (Date.now() - told > 30000) { told = Date.now(); say("那台有別的工作在等整台（heavy.lock），讓它先，排隊中…"); }
  let got = false;
  holder = cp.spawn("flock", ["-s", HUB_LOCK, "sh", "-c", "echo locked; cat >/dev/null"], { detached: !WIN, stdio: ["pipe", "pipe", "inherit"], windowsHide: true });
  holder.stdout.on("data", () => { got = true; }); holder.stdin.on("error", () => {});
  let told = 0, gone = false; holder.on("error", () => { gone = true; }); holder.on("exit", () => { gone = true; });
  while (!got && !gone && !stopped) { if (Date.now() - told > TELL_MS) { if (told) { const w = hubHolders(); say(`那台有別的重工作在跑（heavy.lock${w ? "：" + w : ""}），排隊中…`); } told = Date.now(); } await nap(Math.min(200, TICK)); }
  if (gone && !got && !stopped) say("⚠ 拿不到那台的 heavy.lock，照跑");
}
// 那台的記憶體是動態的，剛開機只有 1 GB 左右、慢慢長：等它長到夠，等太久就照現在的少開幾支
async function waitMemory() {
  const from = Date.now(); let told = false;
  while (!stopped && totalMB() < TOTAL_MB && Date.now() - from < GROW_MS) { if (!told) { told = true; say(`那台記憶體還在長（現在總共 ${Math.round(totalMB())} MB），等一下…`); } await nap(5000); }
}
// 在那台的使用紀錄寫一行（時間寫台灣的）
function note(what, result) {
  try { if (fs.existsSync(HUB_LOG)) fs.appendFileSync(HUB_LOG, `${new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 16).split("T").join(" ")}｜Yuga｜${what}｜${result}｜無\n`); } catch (e) { /* 寫不進去不影響結果 */ }
}
// 誰的東西：每一趟在 own/ 放一張寫著自己程式編號的單子，程式還在就不能清（大小兩件、轉送的都在同一個資料夾）
function claimOwn() {
  fs.mkdirSync(OWN, { recursive: true });
  fs.writeFileSync(path.join(OWN, opt.id), String(process.pid));
  process.on("exit", () => fs.rmSync(path.join(OWN, opt.id), { force: true }));
}
const owned = id => { try { return alive(+fs.readFileSync(path.join(OWN, id), "utf8")); } catch (e) { return false; } };
// 上次被硬關、沒收乾淨的資料夾
function sweep() {
  for (const n of fs.readdirSync(WORK)) if (n.startsWith("run-") && !owned(n.slice(4))) {
    const dir = path.join(WORK, n);
    killUnder(dir + "/"); fs.rmSync(dir, { recursive: true, force: true });
  }
  git(["worktree", "prune"]);
  for (const b of git(["for-each-ref", "--format=%(refname:short)", "refs/heads/box/"]).stdout.split("\n").filter(Boolean)) {
    const id = b.slice(4).replace(/-main$/, "");
    if (id !== opt.id && !owned(id) && Date.now() - parseInt(id, 36) > 3600000) git(["branch", "-D", b]); // 編號開頭是時間：剛送到、還沒排上的不能刪
  }
  for (const n of fs.existsSync(OWN) ? fs.readdirSync(OWN) : []) if (!owned(n)) fs.rmSync(path.join(OWN, n), { force: true });
}

// 開跑前看剩多少記憶體：6 支量到最多用約 1.9 GB（12-28），另外留 400 MB（那台剩不到 300 就要停；12-28 剩 2265 MB 開 6 支就停了），不夠就少開
function jobsFor(mb, cores) { return Math.max(2, Math.min(8, cores, Math.floor((mb - 400) / 320))); }
const totalMB = () => os.totalmem() / 1024 ** 2;
function freeMB() {
  try { const m = /MemAvailable:\s+(\d+)/.exec(fs.readFileSync("/proc/meminfo", "utf8")); if (m) return +m[1] / 1024; } catch (e) { /* 不是 Linux */ }
  return os.freemem() / 1024 ** 2;
}
// 跑一條指令，輸出照印；記憶體快沒了就停
function run(line, cwd, env) {
  if (stopped) return Promise.resolve(1);
  say(`▶ ${line}`);
  return new Promise(res => {
    child = cp.spawn(line, { cwd, env, shell: true, detached: !WIN, stdio: ["ignore", "pipe", "pipe"], windowsHide: true });
    child.stdout.pipe(process.stdout, { end: false }); child.stderr.pipe(process.stdout, { end: false });
    const mem = setInterval(() => { const f = freeMB(); if (f < MIN_MB + (small ? 200 : 0)) stop(4, `✗ 記憶體只剩 ${Math.round(f)} MB，停了。是記憶體不夠，不是測試沒過。`); }, 1000);
    const c = child; let late = null;
    c.on("exit", () => { late = setTimeout(() => { killTree(c); c.stdout.destroy(); c.stderr.destroy(); }, 10000); }); // 留下孫程序握著輸出：不能一直握著排隊的鎖
    c.on("close", (code, sig) => { clearInterval(mem); clearTimeout(late); res(code === null ? 1 : code); });
  });
}

// 開遊戲
const up = port => new Promise(res => { const s = net.connect({ port, host: "localhost" }, () => { s.destroy(); res(true); }); s.on("error", () => res(false)); });
const anyUp = async list => (await Promise.all(list.map(up))).some(Boolean);
// 從這個資料夾跑起來、還活著的程式（模擬器的 java 有自己的群組，--stop 殺不到時靠這個）
function killUnder(dir) {
  let pids = []; try { pids = fs.readdirSync("/proc").filter(n => /^\d+$/.test(n)); } catch (e) { return; /* 不是 Linux */ }
  for (const n of pids) { try { if (+n !== process.pid && (fs.readlinkSync(`/proc/${n}/cwd`) + "/").startsWith(dir)) process.kill(+n, "SIGKILL"); } catch (e) { /* 結束了、或不是自己的 */ } }
}
async function closeGame() {
  let g; try { g = JSON.parse(fs.readFileSync(GAME, "utf8")); } catch (e) { return true; }
  cp.spawnSync(`npm run local -- --set ${+g.set} --stop`, { cwd: fs.existsSync(g.run) ? g.run : REPO, shell: true, stdio: "ignore", timeout: 90000, windowsHide: true });
  for (let i = 0; i < 40 && await anyUp(g.ports); i++) await nap(TICK);
  killUnder(g.run + "/");
  for (let i = 0; i < 10 && await anyUp(g.ports); i++) await nap(TICK);
  const clean = !(await anyUp(g.ports));
  if (clean) fs.rmSync(GAME, { force: true });
  say(clean ? "遊戲收掉了，連接埠都放開了。" : `⚠ 第 ${g.set} 套還有東西開著（連接埠沒放開），要上去看。`);
  return clean;
}
async function play(env) {
  const g = opt.game, stopFile = path.join(WORK, g.stopFile);
  fs.rmSync(stopFile, { force: true });
  // 別人手動開著的不能動：先看，有人在聽就不開、也不收
  for (const p of g.ports) if (await up(p)) { say(`✗ 那台的第 ${g.set} 套（連接埠 ${p}）有人開著，沒動它。`); return 7; }
  fs.writeFileSync(GAME, JSON.stringify({ run: RUN, set: g.set, ports: g.ports }));
  if ((await run(`npm run local -- --set ${+g.set} --port ${+g.port}`, RUN, env)) !== 0) return 1;
  if (!stopped) say(`✓ 開著：http://localhost:${g.port}/?user=小明。用完：npm run box -- game --stop，或停掉開著的這支指令。`);
  while (!stopped) {
    if (fs.existsSync(stopFile)) { fs.rmSync(stopFile, { force: true }); say("收到要關。"); break; }
    if (!(await up(g.port))) { say("網頁自己收掉了（放太久沒人用）。"); break; }
    if (freeMB() < MIN_MB) stop(4, "✗ 記憶體快沒了，停了。");
    await nap(TICK);
  }
  return 0;
}

// .gitignore 寫的是 node_modules/（資料夾），捷徑對 git 來說是檔案，會被當成沒提交的新檔：另外排除
function exclude() {
  const f = path.join(git(["rev-parse", "--path-format=absolute", "--git-common-dir"]).stdout.trim(), "info", "exclude");
  let t = ""; try { t = fs.readFileSync(f, "utf8"); } catch (e) { /* 還沒有這個檔 */ }
  if (!/^node_modules$/m.test(t)) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.appendFileSync(f, "\nnode_modules\n"); }
}
// 套件清單的指紋；這兩個提交要的套件是不是都裝好了（小件不重裝：另一件可能正在用）
const shaOf = text => crypto.createHash("sha1").update(text).digest("hex");
function depsReady() {
  return ["", "functions/"].every(sub => ["box/" + opt.id, "box/" + opt.id + "-main"].every(ref => {
    const r = git(["show", `${ref}:${sub}package-lock.json`]);
    if (r.status !== 0 && git(["cat-file", "-e", `${ref}:${sub}package.json`]).status !== 0) return true;
    try { return fs.readFileSync(path.join(DEPS, sub, "lock.sha"), "utf8") === (r.status === 0 ? shaOf(r.stdout) : "no-lock"); } catch (e) { return false; }
  }));
}
// 套件：package-lock 變了才重裝。根目錄和 functions/ 各一份
async function packages(env) {
  for (const sub of ["", "functions"]) {
    const src = path.join(RUN, sub), dst = path.join(DEPS, sub);
    if (!fs.existsSync(path.join(src, "package.json"))) continue;
    const lock = path.join(src, "package-lock.json"), sha = fs.existsSync(lock) ? shaOf(fs.readFileSync(lock)) : "no-lock";
    const mark = path.join(dst, "lock.sha");
    if (!(fs.existsSync(mark) && fs.readFileSync(mark, "utf8") === sha)) {
      // 小件正在用舊的那份：等它跑完，裝的時候也不讓新的小件開始
      fs.writeFileSync(REINSTALL, String(process.pid));
      while (!stopped && !takeLock(SMALL_RUN)) await nap(TICK);
      if (stopped) { fs.rmSync(REINSTALL, { force: true }); throw new Error("prep"); }
      fs.rmSync(mark, { force: true }); // 裝到一半被停：不能讓下一個以為裝好了
      say("套件清單變了，重裝…");
      fs.rmSync(dst === DEPS ? path.join(dst, "node_modules") : dst, { recursive: true, force: true }); fs.mkdirSync(dst, { recursive: true });
      for (const f of ["package.json", "package-lock.json", ".npmrc"]) if (fs.existsSync(path.join(src, f))) fs.copyFileSync(path.join(src, f), path.join(dst, f));
      if (fs.existsSync(lock) && (await run("npm ci --no-audit --no-fund --no-dry-run", dst, env)) !== 0) { say("套件裝不起來"); throw new Error("prep"); }
      fs.mkdirSync(path.join(dst, "node_modules"), { recursive: true }); fs.writeFileSync(mark, sha);
      unlock(SMALL_RUN); fs.rmSync(REINSTALL, { force: true });
    }
    fs.symlinkSync(path.join(dst, "node_modules"), path.join(src, "node_modules"), "junction");
  }
}
// 收掉：先拆掉套件的捷徑，免得刪資料夾時刪到共用的套件
function cleanup() {
  for (const sub of ["", "functions"]) { const l = path.join(RUN, sub, "node_modules"); try { if (fs.lstatSync(l).isSymbolicLink()) { try { fs.unlinkSync(l); } catch (e) { fs.rmdirSync(l); } } } catch (e) { /* 沒建到 */ } }
  killUnder(RUN + "/");
  fs.rmSync(RUN, { recursive: true, force: true });
  git(["worktree", "prune"]); git(["branch", "-D", "box/" + opt.id, "box/" + opt.id + "-main"]);
}

const wanted = () => { try { return alive(+fs.readFileSync(REINSTALL, "utf8")); } catch (e) { return false; } };
// 排到自己那一排、拿到共用鎖。小件再等記憶體；要用的套件還沒裝的改排大件
async function enter() {
  for (;;) {
    await waitTurn();
    if (stopped) return;
    await hubLock();
    if (!small) return;
    // 大件在跑的時候，小件要記憶體夠才開；不夠就等（大件跑完就不用等了）
    let again = false;
    for (let told = 0; !stopped; await nap(2 * TICK)) {
      // 有人在等整把鎖：我們抓著共用鎖等大件、大件那邊又在等它，會永遠互等
      if (wholeWaiting()) { again = true; break; }
      if (!(held(BIG_Q) && freeMB() - SMALL_MB < SPARE_MB) && !wanted() && takeLock(SMALL_RUN)) break;
      if (Date.now() - told > 30000) { told = Date.now(); say(`記憶體剩 ${Math.round(freeMB())} MB，旁邊還有大件，等它…`); }
    }
    if (!again && (stopped || depsReady())) return;
    // 全部放開再重排：抓著共用鎖去排大件的隊，會跟舊版互相等
    unlock(SMALL_RUN); unlock(queue); fs.rmSync(path.join(queue, process.pid + ".json"), { force: true }); release();
    if (!again) { say("套件清單變了，改排大件。"); small = false; queue = BIG_Q; }
  }
}
// 等的（排隊、共用鎖、等記憶體）和跑的分開算：混在一起看起來像測得很慢（12-28：254 秒裡有 130 秒在等記憶體）
let waitedMs = 0;
const timed = async f => { const t = Date.now(); try { return await f(); } finally { waitedMs += Date.now() - t; } };
async function main() {
  const sent = Date.now();
  const spent = () => ({ waited: Math.round(waitedMs / 1000), ran: Math.round((Date.now() - sent - waitedMs) / 1000) });
  const words = () => { const t = spent(); return `跑 ${t.ran} 秒（另外等了 ${t.waited} 秒：排隊、等記憶體）`; };
  claimOwn();
  await timed(enter);
  if (stopped) return stopped;
  let result = "沒跑起來", limit = null;
  try {
    if (!small) await closeGame(); // 上一次被硬關、遊戲還開著的話先收（小件不動：可能是大件正開著的）
    sweep();
    need(git(["worktree", "add", "--detach", "--force", RUN, "box/" + opt.id]), "開資料夾");
    const m = git(["merge", "--no-edit", "box/" + opt.id + "-main"], RUN);
    if (m.status !== 0) {
      const files = git(["diff", "--name-only", "--diff-filter=U"], RUN).stdout.trim().split("\n").filter(Boolean);
      result = "併不起來，沒跑";
      say(`✗ 跟最新的 main 併不起來，撞在：${files.join("、") || (m.stderr || m.stdout).trim()}。先在桌機上併好、提交，再送一次。`);
      return 5;
    }
    exclude();
    const env = Object.assign({}, process.env, { MUSEUM_HEAVY: "1", MUSEUM_BOX_REMOTE: "1", npm_config_userconfig: "/dev/null" }); // MUSEUM_HEAVY：heavy.cjs 要剩 5 GB 才放行，這台永遠等不到；排隊這裡自己做
    await timed(waitMemory);
    if (!opt.game) limit = limitRun(); // 排隊、等記憶體不算；重裝套件算
    await packages(env);
    if (opt.game) {
      const code = await play(env);
      result = `${code ? "沒開起來" : "開過、關了"}，${words()}`;
      return code;
    }
    const free = freeMB(), jobs = +process.env.TEST_JOBS || jobsFor(free - (!small && held(SMALL_RUN) ? SMALL_MB : 0), os.availableParallelism()); env.TEST_JOBS = String(jobs);
    say(`記憶體剩 ${Math.round(free)} MB，同時開 ${jobs} 支`);
    const lines = opt.cmd ? [opt.cmd] : ["npm test", "npm run build"], bad = [];
    for (const line of lines) if (!stopped && (await run(line, RUN, env)) !== 0) bad.push(line);
    if (stopped) return stopped;
    result = `${bad.length ? "沒過：" + bad.join("、") : "通過"}，${words()}`;
    say(`⏱ 等 ${spent().waited} 秒、跑 ${spent().ran} 秒`);
    say(bad.length ? `✗ 沒過：${bad.join("、")}` : `✓ 都過了（${lines.join("、")}）`);
    return bad.length ? 1 : 0;
  } catch (e) {
    if (e.message !== "prep") say(`Homelab-testbed 上出錯：${e.stack}`);
    return 7;
  } finally {
    clearTimeout(limit);
    if (opt.game) await closeGame();
    cleanup();
    if (stopped) result = stopped === 4 ? "記憶體不夠，停了" : stopped === 7 ? "跑太久，停了" : "連線斷了，停了";
    note(`npm run box（${opt.who}）：${opt.game ? `開遊戲（第 ${opt.game.set} 套）` : opt.cmd || "整套測試和打包"}`, result); release();
  }
}
main().then(code => { clearInterval(watch); process.exitCode = stopped || code; process.stdin.destroy(); });
