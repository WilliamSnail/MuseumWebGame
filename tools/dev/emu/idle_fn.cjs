// 模擬器裡閒著的功能程序收掉（12-24）：每叫過壹種功能就多壹個約 160 MB 的程序，一直留著；一套模擬器好幾個。
// 收掉以後，下次叫會自己重開（第壹次慢約 5 秒；12-24 實測）。
// local_game.cjs 開模擬器時在背景跑這支，--stop 一起關。只收這一套（firebase.emu<N>.json 底下）的。只支援 Windows。
//   node tools/dev/emu/idle_fn.cjs --set 3            閒 5 分鐘就收（環境變數 LOCAL_FN_IDLE_MIN 可改，0 ＝ 不收）
const { spawnSync } = require("../child.cjs");

const BUSY_SEC = 0.5; // 這段時間用掉的 CPU 超過這麼多秒，算有在做事
// list：[{ pid, ppid, cpu（累計秒）, cmd }]。回傳這一套底下的功能程序
function runtimesOf(list, set) {
  const mine = new Set(list.filter(p => p.cmd.includes(`firebase.emu${set}.json`)).map(p => p.pid));
  for (let grew = true; grew;) { grew = false; for (const p of list) if (!mine.has(p.pid) && mine.has(p.ppid)) { mine.add(p.pid); grew = true; } }
  return list.filter(p => mine.has(p.pid) && p.cmd.includes("functionsEmulatorRuntime"));
}
// seen：Map pid → { cpu, since }（上次有在做事的時候）。回傳閒超過 idleMs 的 pid
function pickIdle(runtimes, seen, now, idleMs) {
  for (const pid of [...seen.keys()]) if (!runtimes.some(p => p.pid === pid)) seen.delete(pid);
  return runtimes.filter(p => {
    const was = seen.get(p.pid);
    if (!was || p.cpu - was.cpu > BUSY_SEC) { seen.set(p.pid, { cpu: p.cpu, since: now }); return false; }
    return now - was.since >= idleMs;
  }).map(p => p.pid);
}
function processes() {
  const ps = "Get-CimInstance Win32_Process -Filter \"Name='node.exe' or Name='cmd.exe'\" | ForEach-Object { [string]$_.ProcessId + \"`t\" + $_.ParentProcessId + \"`t\" + (($_.KernelModeTime + $_.UserModeTime) / 1e7) + \"`t\" + $_.CommandLine }";
  const r = spawnSync("powershell", ["-NoProfile", "-Command", ps], { encoding: "utf8", windowsHide: true, timeout: 60000, maxBuffer: 1 << 24 });
  return String(r.stdout || "").split(/\r?\n/).map(l => l.split("\t")).filter(x => x.length >= 4).map(x => ({ pid: +x[0], ppid: +x[1], cpu: parseFloat(x[2]), cmd: x.slice(3).join("\t") }));
}
function main() {
  const i = process.argv.indexOf("--set"), set = Number(process.argv[i + 1]), min = Number(process.env.LOCAL_FN_IDLE_MIN == null ? 5 : process.env.LOCAL_FN_IDLE_MIN);
  if (i < 0 || !Number.isInteger(set) || !(min > 0) || process.platform !== "win32") return;
  const seen = new Map(), every = Math.min(60000, min * 30000); let gone = 0;
  setInterval(() => {
    const list = processes(); if (!list.length) return; // 這次列不出來，下次再看
    if (!list.some(p => p.cmd.includes(`firebase.emu${set}.json`))) { if (++gone >= 3) process.exit(0); return; } // 模擬器關了
    gone = 0;
    for (const pid of pickIdle(runtimesOf(list, set), seen, Date.now(), min * 60000)) { spawnSync("taskkill", ["/F", "/PID", String(pid)], { stdio: "ignore", windowsHide: true }); seen.delete(pid); }
  }, every);
}
module.exports = { runtimesOf, pickIdle };
if (require.main === module) main();
