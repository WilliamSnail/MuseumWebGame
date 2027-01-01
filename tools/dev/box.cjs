// 一行把現在的提交送到 Homelab-testbed 跑整套測試和打包（決定 0289，翊文 12-28：「留著用」）。不取代 CI：合併看的還是 GitHub 的 test。
//   npm run box                          整套測試＋打包
//   npm run box -- econ:check            跑別的 npm 指令
//   npm run box -- run node 腳本.cjs      跑任何指令（數值模擬也行）
//   npm run box -- --max 60 run node …   跑的時間上限改成 60 分鐘（不寫：單一指令 20、整套 30，排隊不算；開遊戲不算）
//   node tools/dev/box.cjs --sha <40碼>    送指定的提交（Homelab-testbed 上的轉送用，relay.cjs）
//   npm run box -- game                  在那台開整個遊戲（第 7 套、5507），把連接埠接到這台；要放背景跑
//   npm run box -- game --set 7 --port 5507   換一套
//   npm run box -- game --stop           關掉這個資料夾開的那一套（停掉開著的那支指令也一樣，那邊會自己收）
// 只送提交過的東西；先跟最新的 main 併好再測。一次只跑一個，其他人排隊。關掉這支，那邊也會停。
// 主機別名不寫進 repo：環境變數 MUSEUM_BOX，或主資料夾的 .claude/box.json：{ "host": "別名" }（可加 "repo"、"work"）。
// 那邊跑的一半在 box_remote.cjs。
const fs = require("fs"), path = require("path"), net = require("net");
const { spawn, spawnSync } = require("./child.cjs");
const { ports } = require("./emu/emu_lib.cjs");

const ROOT = path.join(__dirname, "..", "..");
const NO_HOST = "這台電腦沒有接 Homelab-testbed。";
const howTo = cwd => `要接的話，放一個檔（不進 git）：\n  位置：${path.join(mainDir(cwd), ".claude", "box.json")}\n  內容：{ "host": "你的 ssh 主機別名" }\n（或只在這一次設環境變數 MUSEUM_BOX=別名）`;
const OFF = "Homelab-testbed 現在關著，照舊用 GitHub。";
const git = (args, cwd) => spawnSync("git", args, { cwd, encoding: "utf8" });
const out = (args, cwd) => (git(args, cwd).stdout || "").trim();

// 主資料夾（工作副本共用的那一個）
function mainDir(cwd) { const c = out(["rev-parse", "--path-format=absolute", "--git-common-dir"], cwd); return c ? path.dirname(c) : cwd; }
function config(cwd, env = process.env) {
  let file = {}; try { file = JSON.parse(fs.readFileSync(path.join(mainDir(cwd), ".claude", "box.json"), "utf8")); } catch (e) { /* 沒有這個檔 */ }
  const host = env.MUSEUM_BOX || file.host;
  if (!host || !/^[A-Za-z0-9._@-]+$/.test(host) || host.startsWith("-")) return null;
  return { host, repo: env.MUSEUM_BOX_REPO || file.repo || "mw", work: env.MUSEUM_BOX_WORK || file.work || "mw-box", ssh: (env.MUSEUM_BOX_SSH || "ssh").split(" ") };
}
// 指令：只認英數和常見符號，免得引號在兩台之間走樣
function command(args) {
  if (!args.length) return null;
  const bad = args.find(a => !/^[^"'`$\\;&|<>\r\n]+$/.test(a));
  if (bad !== undefined) throw new Error(`指令裡不能有引號、$、;、| 這類字：${bad}（寫進腳本、提交，再用 run node 跑）`);
  const q = a => (/^[A-Za-z0-9._\/:=,@+-]+$/.test(a) ? a : `"${a}"`);
  if (args[0] === "run") { if (args.length < 2) throw new Error("寫法：npm run box -- run node 腳本.cjs"); return args.slice(1).map(q).join(" "); }
  return ["npm", "run", q(args[0]), ...(args.length > 1 ? ["--", ...args.slice(1).map(q)] : [])].join(" ");
}
// --max 分鐘：跑的時間上限。回 { max, rest }
function maxArg(args) {
  if (args[0] !== "--max") return { max: 0, rest: args };
  const max = /^\d+$/.test(args[1] || "") ? +args[1] : 0;
  if (!(max >= 1 && max <= 240)) throw new Error("寫法：npm run box -- --max 分鐘數（1～240）指令");
  return { max, rest: args.slice(2) };
}
// 開遊戲的參數；game 以外回 null
function gameArgs(args) {
  if (args[0] !== "game") return null;
  const g = { set: 7, port: 5507, stop: false };
  for (let i = 1; i < args.length; i++) {
    if (args[i] === "--stop") g.stop = true;
    else if ((args[i] === "--set" || args[i] === "--port") && /^\d+$/.test(args[i + 1] || "")) g[args[i].slice(2)] = +args[++i];
    else throw new Error("寫法：npm run box -- game [--set 7] [--port 5507]；關：npm run box -- game --stop");
  }
  const p = ports(g.set); // 網頁、登入、資料庫、函式、即時資料庫、websocket
  g.ports = [g.port, p.auth, p.fs, p.fn, p.rtdb, 9150 + 1000 * g.set];
  return g;
}
// 這台的連接埠有沒有人在聽（IPv4、IPv6 都看：瀏覽器開 localhost 會先走 IPv6，撞到別人的就測錯了）
const listening = (port, host) => new Promise(res => { const s = net.connect({ port, host }, () => { s.destroy(); res(true); }); s.on("error", () => res(false)); });
const busy = async port => (await listening(port, "127.0.0.1")) || listening(port, "::1");
const stopName = cwd => "stop-" + Buffer.from(path.basename(cwd)).toString("hex");

// 第一次連線：那台沒人用會自己關，連它就自己開（約 15 秒），所以等滿 90 秒才算不通。超過 8 秒印一行，免得看起來像卡住
async function reach(ssh, pre, host, command, say, env = process.env) {
  const limit = +(env.MUSEUM_BOX_WAIT_MS || 90000), retry = +(env.MUSEUM_BOX_RETRY_MS || 3000), from = Date.now();
  const slow = setTimeout(() => say("測試機在開機，等一下"), +(env.MUSEUM_BOX_SLOW_MS || 8000));
  try {
    for (;;) {
      const left = Math.max(8000, limit - (Date.now() - from)); // 每一次至少給 8 秒
      const r = await new Promise(res => {
        const p = spawn(ssh, [...pre, "-o", "BatchMode=yes", "-o", `ConnectTimeout=${Math.ceil(left / 1000)}`, host, command], { stdio: ["ignore", "pipe", "ignore"] });
        let stdout = ""; p.stdout.on("data", d => (stdout += d));
        const cut = setTimeout(() => p.kill(), left + 5000); // 比 ConnectTimeout 多幾秒，不然會先被砍掉
        const done = status => { clearTimeout(cut); res({ status, stdout }); };
        p.on("close", done); p.on("error", () => done(255));
      });
      // 255（或被砍掉）是沒連上；開機中會被馬上擋掉，所以要再試
      if ((r.status !== 255 && r.status !== null) || Date.now() - from + retry >= limit) return r;
      await new Promise(res => setTimeout(res, retry));
    }
  } finally { clearTimeout(slow); }
}

// 只送自己人的提交：還沒進 main 的那幾個，作者要是 main 上出現過的人
function strangers(cwd, base = "origin/main", tip = "HEAD") {
  const main = git(["log", base, "--format=%ae"], cwd), mine = git(["log", `${base}..${tip}`, "--no-merges", "--format=%ae"], cwd);
  if (main.status !== 0 || mine.status !== 0) return ["查不到作者"]; // 查不到就當外人，不能當成沒有
  const known = new Set((main.stdout || "").split("\n"));
  return [...new Set((mine.stdout || "").trim().split("\n").filter(e => e && !known.has(e)))];
}

async function main(argv, cwd = process.cwd(), env = process.env) {
  const say = t => console.log(t), c = config(cwd, env);
  if (!c) { say(NO_HOST); say(howTo(cwd)); return 2; }
  // --sha：指定送哪一個提交（轉送用，不用開出那個分支的檔案）
  let pinned = null;
  if (argv[0] === "--sha") { pinned = argv[1]; argv = argv.slice(2); if (!/^[0-9a-f]{40}$/.test(pinned || "")) { say("✗ --sha 要寫完整的 40 碼"); return 2; } }
  const tip = pinned || "HEAD";
  const { max, rest } = maxArg(argv), game = gameArgs(rest), cmd = game ? null : command(rest);
  const [ssh, ...pre] = c.ssh, sshArgs = [...pre, "-o", "BatchMode=yes", "-o", "ConnectTimeout=8", c.host];
  const probe = await reach(ssh, pre, c.host, `mkdir -p '${c.work}'`, say, env);
  if (probe.status !== 0) { say(OFF); return 3; }

  if (game && game.stop) {
    const r = spawnSync(ssh, [...sshArgs, `touch '${c.work}/${stopName(cwd)}'`], { encoding: "utf8", timeout: 20000 });
    say(r.status === 0 ? "叫那台關了；開著的那支指令會印收好了沒。" : OFF);
    return r.status === 0 ? 0 : 3;
  }
  if (game && !env.MUSEUM_BOX_NO_PORT_CHECK) for (const p of game.ports) if (await busy(p)) { say(`✗ 這台的連接埠 ${p} 有人在用（第 ${game.set} 套）：先關掉，或換一套（--set、--port）。`); return 2; }

  if (!pinned && out(["status", "--porcelain"], cwd)) say("⚠ 有沒提交的改動：沒提交的沒測到（只送提交過的）。");
  if (!pinned && git(["fetch", "-q", "origin", "main"], cwd).status !== 0) say("⚠ 抓不到最新的 main，用手上這份併。");
  if (strangers(cwd, "origin/main", tip).length) { say("✗ 這個分支有沒進過 main 的作者。只送自己人的提交，外人的 PR 不送過去跑。"); return 2; }

  const id = `${Date.now().toString(36)}-${process.pid}`, sha = out(["rev-parse", "--short", tip], cwd);
  const push = spawnSync("git", ["push", "-q", "--no-verify", `${c.host}:${c.repo}`, `${tip}:refs/heads/box/${id}`, `${env.MUSEUM_BOX_MAIN || "refs/remotes/origin/main"}:refs/heads/box/${id}-main`],
    { cwd, encoding: "utf8", env: Object.assign({}, env, env.MUSEUM_BOX_SSH ? { GIT_SSH_COMMAND: env.MUSEUM_BOX_SSH, GIT_SSH_VARIANT: "ssh" } : {}), timeout: 300000 });
  if (push.status !== 0) { say(`✗ 送不過去：${(push.stderr || "").trim().slice(-400)}`); return 7; }

  const runner = `${c.work}/runner-${id}.cjs`;
  const up = spawnSync(ssh, [...sshArgs, `cat > '${runner}'`], { input: fs.readFileSync(path.join(__dirname, "box_remote.cjs")), timeout: 60000 });
  if (up.status !== 0) { say(OFF); return 3; }
  const who = `${path.basename(cwd)}${game ? " 開遊戲" : ""}（${id}）`;
  const opt = Buffer.from(JSON.stringify({ id, repo: c.repo, work: c.work, cmd, who, max, game: game && { set: game.set, port: game.port, ports: game.ports, stopFile: stopName(cwd) } })).toString("base64");
  // 開遊戲：同一條連線把連接埠接過來，斷了就一起沒了。對面要寫 localhost（vite 只聽 IPv6）
  const tunnel = game ? ["-o", "ExitOnForwardFailure=yes", ...game.ports.flatMap(p => ["-L", `127.0.0.1:${p}:localhost:${p}`])] : [];
  say(`送到 Homelab-testbed：${sha}（${path.basename(cwd)}）`);
  const started = Date.now();
  const p = spawn(ssh, [...pre, "-o", "BatchMode=yes", "-o", "ConnectTimeout=8", "-o", "ServerAliveInterval=15", ...tunnel, c.host, `node '${runner}' ${opt}; code=$?; rm -f '${runner}'; exit $code`], { stdio: ["pipe", "inherit", "inherit"] });
  const beat = setInterval(() => p.stdin.write("\n"), 10000);
  p.stdin.on("error", () => {});
  const code = await new Promise(res => { p.on("close", n => res(n === null ? 1 : n)); p.on("error", () => res(3)); });
  clearInterval(beat);
  if (code === 255) say("✗ 跟 Homelab-testbed 斷線了，這次不算。照舊用 GitHub。");
  say(`花了 ${Math.round((Date.now() - started) / 1000)} 秒，結束碼 ${code}。${game ? "" : "合併前看的還是 GitHub 的 test。"}`);
  return code;
}

module.exports = { main, config, reach, command, maxArg, gameArgs, strangers, NO_HOST, OFF };
if (require.main === module) main(process.argv.slice(2)).then(n => { process.exitCode = n; }, e => { console.log(e.message); process.exitCode = 2; });
