// 一行把現在的提交送到小測試機跑整套測試和打包（決定 0289，翊文 12-28：「留著用」）。不取代 CI：合併看的還是 GitHub 的 test。
//   npm run box                          整套測試＋打包
//   npm run box -- econ:check            跑別的 npm 指令
//   npm run box -- run node 腳本.cjs      跑任何指令（數值模擬也行）
// 只送提交過的東西；先跟最新的 main 併好再測。一次只跑一個，其他人排隊。關掉這支，那邊也會停。
// 主機別名不寫進 repo：環境變數 MUSEUM_BOX，或主資料夾的 .claude/box.json：{ "host": "別名" }（可加 "repo"、"work"）。
// 那邊跑的一半在 box_remote.cjs。
const fs = require("fs"), path = require("path"), os = require("os");
const { spawn, spawnSync } = require("./child.cjs");

const ROOT = path.join(__dirname, "..", "..");
const NO_HOST = "這台電腦沒有接小測試機。";
const howTo = cwd => `要接的話，放一個檔（不進 git）：\n  位置：${path.join(mainDir(cwd), ".claude", "box.json")}\n  內容：{ "host": "你的 ssh 主機別名" }\n（或只在這一次設環境變數 MUSEUM_BOX=別名）`;
const OFF = "小測試機現在關著，照舊用 GitHub。";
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
// 只送自己人的提交：還沒進 main 的那幾個，作者要是 main 上出現過的人
function strangers(cwd, base = "origin/main") {
  const known = new Set(out(["log", base, "--format=%ae"], cwd).split("\n"));
  return [...new Set(out(["log", `${base}..HEAD`, "--no-merges", "--format=%ae"], cwd).split("\n").filter(e => e && !known.has(e)))];
}

async function main(argv, cwd = process.cwd(), env = process.env) {
  const say = t => console.log(t), c = config(cwd, env);
  if (!c) { say(NO_HOST); say(howTo(cwd)); return 2; }
  const cmd = command(argv);
  const [ssh, ...pre] = c.ssh, sshArgs = [...pre, "-o", "BatchMode=yes", "-o", "ConnectTimeout=8", c.host];
  const probe = spawnSync(ssh, [...sshArgs, `mkdir -p '${c.work}'`], { encoding: "utf8", timeout: 10000 });
  if (probe.status !== 0) { say(OFF); return 3; }

  if (out(["status", "--porcelain"], cwd)) say("⚠ 有沒提交的改動：沒提交的沒測到（只送提交過的）。");
  if (git(["fetch", "-q", "origin", "main"], cwd).status !== 0) say("⚠ 抓不到最新的 main，用手上這份併。");
  if (strangers(cwd).length) { say("✗ 這個分支有沒進過 main 的作者。只送自己人的提交，外人的 PR 不送過去跑。"); return 2; }

  const id = `${Date.now().toString(36)}-${process.pid}`, sha = out(["rev-parse", "--short", "HEAD"], cwd);
  const push = spawnSync("git", ["push", "-q", "--no-verify", `${c.host}:${c.repo}`, `HEAD:refs/heads/box/${id}`, `refs/remotes/origin/main:refs/heads/box/${id}-main`],
    { cwd, encoding: "utf8", env: Object.assign({}, env, env.MUSEUM_BOX_SSH ? { GIT_SSH_COMMAND: env.MUSEUM_BOX_SSH, GIT_SSH_VARIANT: "ssh" } : {}), timeout: 300000 });
  if (push.status !== 0) { say(`✗ 送不過去：${(push.stderr || "").trim().slice(-400)}`); return 7; }

  const runner = `${c.work}/runner-${id}.cjs`;
  const up = spawnSync(ssh, [...sshArgs, `cat > '${runner}'`], { input: fs.readFileSync(path.join(__dirname, "box_remote.cjs")), timeout: 60000 });
  if (up.status !== 0) { say(OFF); return 3; }
  const opt = Buffer.from(JSON.stringify({ id, repo: c.repo, work: c.work, cmd, who: `${path.basename(cwd)}（${id}）` })).toString("base64");
  say(`送到小測試機：${sha}（${path.basename(cwd)}）`);
  const started = Date.now();
  const p = spawn(ssh, [...pre, "-o", "BatchMode=yes", "-o", "ConnectTimeout=8", "-o", "ServerAliveInterval=15", c.host, `node '${runner}' ${opt}; code=$?; rm -f '${runner}'; exit $code`], { stdio: ["pipe", "inherit", "inherit"] });
  const beat = setInterval(() => p.stdin.write("\n"), 10000);
  p.stdin.on("error", () => {});
  const code = await new Promise(res => { p.on("close", n => res(n === null ? 1 : n)); p.on("error", () => res(3)); });
  clearInterval(beat);
  if (code === 255) say("✗ 跟小測試機斷線了，這次不算。照舊用 GitHub。");
  say(`花了 ${Math.round((Date.now() - started) / 1000)} 秒，結束碼 ${code}。合併前看的還是 GitHub 的 test。`);
  return code;
}

module.exports = { main, config, command, strangers, NO_HOST, OFF };
if (require.main === module) main(process.argv.slice(2)).then(n => { process.exitCode = n; }, e => { console.log(e.message); process.exitCode = 2; });
