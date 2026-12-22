// 大量計算、整套測試：讓出電腦、排隊（12-22，翊文同意 Super Intendent 的提議：「好，請它改」）。
//   low()                    把自己設成低優先，開出去的子程式會跟著。電腦閒的時候一樣全速，有人要用才讓
//   jobs()                   同時開幾支：本機最多三分之一的執行緒（這台 6 核心 12 緒 ＝ 4 支），GitHub 上用全部減一
//   waitTurn(名字, { max })   全部 session 加起來，同時最多 max 組（預設 2）；滿了、記憶體不到 5 GB、整點後 10 分鐘都會等，每半分鐘說一次在等什麼。結束、被關掉都會自己讓出來
// 記在暫存資料夾 museum_heavy/<PID>.json；程式已經不在的、超過 3 小時的不算（PID 會被別的程式拿去用）。等太久（20 分鐘）就不等了，免得卡死。CI 不排隊。
const fs = require("fs"), os = require("os"), path = require("path");
const DIR = path.join(os.tmpdir(), "museum_heavy"), WAIT_MS = 20 * 60000, OLD_MS = 3 * 3600000;
const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
const nap = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
function low() { if (process.env.CI) return; try { os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch (e) { /* 設不了就照常 */ } }
function jobs(cores = os.availableParallelism ? os.availableParallelism() : os.cpus().length, ci = process.env.CI) { return Math.max(2, ci ? cores - 1 : Math.floor(cores / 3)); }
// 共用這台電腦的規矩（12-22，Super Intendent 排的，docs/操作/session分工.md）：記憶體不到 ROOM_GB 先等；9:30～19:30 每個整點後 10 分鐘，讓給小花（同一台電腦上的語音服務）
const ROOM_GB = 5, freeGB = () => os.freemem() / 1024 ** 3;
const quietHour = (d = new Date()) => { const m = d.getHours() * 60 + d.getMinutes(); return m >= 9 * 60 + 30 && m <= 19 * 60 + 30 && d.getMinutes() < 10; };
// 現在誰在跑（照開始的先後）；順手刪掉已經不在的
function running(dir = DIR) {
  let l = []; try { l = fs.readdirSync(dir).filter(f => /^\d+\.json$/.test(f)); } catch (e) { return []; }
  return l.map(f => { const pid = parseInt(f, 10), p = path.join(dir, f); let old = false; try { old = Date.now() - fs.statSync(p).mtimeMs > OLD_MS; } catch (e) { return null; } if (old || !alive(pid)) { try { fs.unlinkSync(p); } catch (e) { /* 別人刪了 */ } return null; } try { return Object.assign({ pid }, JSON.parse(fs.readFileSync(p, "utf8"))); } catch (e) { return null; } }).filter(Boolean).sort((a, b) => a.at - b.at || a.pid - b.pid);
}
function waitTurn(name, o = {}) {
  if (process.env.CI || process.env.MUSEUM_HEAVY) return () => {}; // 已經排到的那支開出來的（例如 ship 裡的 npm test）：不用再排一次
  const dir = o.dir || DIR, max = o.max || 2, mine = path.join(dir, process.pid + ".json"), t0 = Date.now(), say = o.say || (t => console.log(t)); let told = 0;
  const done = () => { try { fs.unlinkSync(mine); } catch (e) { /* 已經刪了 */ } };
  try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(mine, JSON.stringify({ name, at: t0, where: path.basename(process.cwd()) })); } catch (e) { return () => {}; }
  process.on("exit", done);
  for (;;) { const l = running(dir), k = l.findIndex(x => x.pid === process.pid); const free = (o.free || freeGB)(), hush = (o.quiet || quietHour)(); if (k < max && free >= ROOM_GB && !hush) break; if (Date.now() - told > 30000 || !told) { told = Date.now(); say(k >= max ? `前面有 ${l.slice(0, k).map(x => `${x.where} 的${x.name}`).join("、")} 在跑，排隊中…` : hush ? "整點後 10 分鐘先讓給別的服務，等一下再開始…" : `記憶體只剩 ${free.toFixed(1)} GB，等一下再開始…`); } if (Date.now() - t0 > (o.wait || WAIT_MS)) break; nap(o.every || 2000); }
  process.env.MUSEUM_HEAVY = "1"; return done;
}
module.exports = { low, jobs, running, waitTurn, nap, freeGB, quietHour, ROOM_GB };
