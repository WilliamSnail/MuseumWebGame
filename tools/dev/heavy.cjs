// 大量計算、整套測試、批次照圖排隊用電腦：等別組量測跑完、記憶體夠，才跑；讓出電腦（12-22，翊文同意 Super Intendent 的提議：「好，請它改」）。
//   low()                    把自己設成低優先，開出去的子程式會跟著。電腦閒的時候一樣全速，有人要用才讓
//   jobs()                   同時開幾支：本機最多三分之一的執行緒（這台 6 核心 12 緒 ＝ 4 支），GitHub 上用全部減一
//   npm run heavy -- 1 18:00   翊文要用電腦：到 18:00 前同時只跑壹組（過了回到 2）。-- off 取消、-- 不帶參數看現況
//   npm run heavy -- run node 我的腳本.cjs   臨時寫的腳本（fuzz、照圖）用這個包著跑，就會排隊、低優先
//   waitTurn(名字, { max })   全部 session 加起來，同時最多 max 組（沒設就看上面那份設定，預設 2）；滿了、記憶體不到 5 GB 都會等，每半分鐘說一次在等什麼。結束、被關掉都會自己讓出來
// 記在暫存資料夾 museum_heavy/<PID>.json；程式已經不在的不算。超過 3 小時沒動的單子，問系統是不是同一支程式（PID 會被別的程式拿去用）：是就留著，不是、問不到才刪。CI 不排隊。
// 等太久（20 分鐘）就不等了，免得卡死，但是一次只放最前面那一組，所以最多多一組。調低的那段時間不算等，到點才開始算（12-24：不然到點那一刻，排很久的會全部一起跑）。
const fs = require("fs"), os = require("os"), path = require("path");
const DIR = path.join(os.tmpdir(), "museum_heavy"), WAIT_MS = 20 * 60000, OLD_MS = 3 * 3600000;
const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
const nap = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
function low() { if (process.env.CI) return; try { os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch (e) { /* 設不了就照常 */ } }
function jobs(cores = os.availableParallelism ? os.availableParallelism() : os.cpus().length, ci = process.env.CI) { return Math.max(2, ci ? cores - 1 : Math.floor(cores / 3)); }
// 共用這台電腦的規矩（12-22，Super Intendent 排的，docs/操作/session分工.md）：記憶體不到 ROOM_GB 先等。整點後 10 分鐘讓給小花那條拿掉了（翊文 12-23：「不用讓路」）
const ROOM_GB = 5, freeGB = () => os.freemem() / 1024 ** 3;
// 這台電腦共用的設定：museum_heavy/limit.json { max, until }。過期、讀不到、寫壞了都照 NORMAL
const NORMAL = 2;
function limit(dir = DIR, now = Date.now()) { try { const c = JSON.parse(fs.readFileSync(path.join(dir, "limit.json"), "utf8")); return Number.isInteger(c.max) && c.max >= 1 && c.max <= 4 && c.until > now ? c.max : NORMAL; } catch (e) { return NORMAL; } }
function setLimit(max, time, dir = DIR, now = Date.now()) {
  const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(time || ""), n = +max;
  if (!Number.isInteger(n) || n < 1 || n > 4 || !m) throw new Error("寫法：npm run heavy -- 1 18:00（1～4 組，到今天幾點）");
  const until = new Date(now).setHours(+m[1], +m[2], 0, 0); if (until <= now) throw new Error(`${time} 已經過了`);
  fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, "limit.json"), JSON.stringify({ max: n, until }));
  return `到 ${time} 前，同時最多 ${n} 組`;
}
// 這支程式什麼時候開的（毫秒）；問不到是 null。問系統要一兩秒，只有 3 小時沒動的單子才問，問過就更新時間，下次再過 3 小時才問
function startedAt(pid) {
  if (pid === process.pid) return Date.now() - process.uptime() * 1000;
  const win = process.platform === "win32", [cmd, args] = win ? ["powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", `[DateTimeOffset]::new((Get-Process -Id ${+pid} -ErrorAction Stop).StartTime).ToUnixTimeMilliseconds()`]] : ["ps", ["-o", "etimes=", "-p", String(+pid)]];
  try { const x = require("./child.cjs").spawnSync(cmd, args, { encoding: "utf8", timeout: 20000 }), n = x.status === 0 ? parseInt(String(x.stdout).trim(), 10) : NaN; return Number.isFinite(n) ? (win ? n : Date.now() - n * 1000) : null; } catch (e) { return null; }
}
const touch = p => { const t = Date.now() / 1000; fs.utimesSync(p, t, t); };
// 現在誰在跑、誰在排（照開始的先後）；順手刪掉已經不在的
function running(dir = DIR, ask = startedAt) {
  let l = []; try { l = fs.readdirSync(dir).filter(f => /^\d+\.json$/.test(f)); } catch (e) { return []; }
  return l.map(f => { const pid = parseInt(f, 10), p = path.join(dir, f); let gone = !alive(pid); try { if (!gone && Date.now() - fs.statSync(p).mtimeMs > OLD_MS) { const from = ask(pid); gone = from === null || from > JSON.parse(fs.readFileSync(p, "utf8")).at + 5000; if (!gone) touch(p); } } catch (e) { return null; } if (gone) { try { fs.unlinkSync(p); } catch (e) { /* 別人刪了 */ } return null; } try { return Object.assign({ pid }, JSON.parse(fs.readFileSync(p, "utf8"))); } catch (e) { return null; } }).filter(Boolean).sort((a, b) => a.at - b.at || a.pid - b.pid);
}
function waitTurn(name, o = {}) {
  if (process.env.CI || process.env.MUSEUM_HEAVY) return () => {}; // 已經排到的那支開出來的（例如 ship 裡的 npm test）：不用再排一次
  const dir = o.dir || DIR, mine = path.join(dir, process.pid + ".json"), at = Date.now(), say = o.say || (t => console.log(t)); let told = 0, t0 = at; // at：排第幾；t0：等太久從什麼時候算
  const done = () => { try { fs.unlinkSync(mine); } catch (e) { /* 已經刪了 */ } };
  const put = () => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(mine, JSON.stringify({ name, at, where: path.basename(process.cwd()) })); };
  try { put(); } catch (e) { return () => {}; }
  process.on("exit", done);
  for (;;) {
    const now = Date.now(), max = o.max || limit(dir); if (!o.max && max < NORMAL) t0 = now; // 調低的時候（翊文在用電腦）不硬闖，也不算進等太久
    try { touch(mine); } catch (e) { try { put(); } catch (e2) { /* 下一圈再寫 */ } } // 還在等：單子不會過期。被刪掉就重寫，at 照舊，先後不變
    const l = running(dir), i = l.findIndex(x => x.pid === process.pid), k = i < 0 ? Infinity : i, free = (o.free || freeGB)(); // 找不到自己的單子：當作還沒輪到
    if (k < max && free >= ROOM_GB) break;
    if (now - told > 30000 || !told) { told = now; say(k >= max ? `前面有 ${l.slice(0, i < 0 ? l.length : i).map(x => `${x.where} 的${x.name}`).join("、")} 在跑，排隊中…` : `記憶體只剩 ${free.toFixed(1)} GB，等一下再開始…`); }
    if (k <= max && now - t0 > (o.wait || WAIT_MS)) break; // 等太久：只放最前面那一組
    nap(o.every || 2000);
  }
  process.env.MUSEUM_HEAVY = "1"; return done;
}
function main([a, ...rest]) {
  if (a === "run") {
    if (!rest.length) throw new Error("寫法：npm run heavy -- run node 腳本.cjs");
    low(); waitTurn("臨時腳本 " + path.basename(rest[rest.length > 1 ? 1 : 0]));
    const r = require("./child.cjs").spawnSync(rest[0], rest.slice(1), { stdio: "inherit" }); if (r.error) throw r.error; process.exitCode = r.status === null ? 1 : r.status; return;
  }
  if (a === "off") { try { fs.unlinkSync(path.join(DIR, "limit.json")); } catch (e) { /* 本來就沒有 */ } }
  else if (a) return console.log(setLimit(a, rest[0]));
  console.log(`現在同時最多 ${limit()} 組`); running().forEach(x => console.log(`  ${x.where} 的${x.name}`));
}
module.exports = { low, jobs, running, startedAt, waitTurn, nap, freeGB, ROOM_GB, limit, setLimit };
if (require.main === module) try { main(process.argv.slice(2)); } catch (e) { console.error("✗ " + e.message); process.exit(1); }
