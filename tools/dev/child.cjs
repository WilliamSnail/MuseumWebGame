// 開外部程式（git、gh、npm、firebase、node…）一律從這裡開，不要直接 require("child_process")（npm test 會擋：tools/check/code_rules.cjs 第 7 項）。
// 為什麼（翊文 11-21：「為什麼我的 Windows CMD 視窗會跳出來一下再不見」）：
//   Claude Code、排程這類在背景跑、沒有自己視窗的程式，叫起 git、npm 這種命令列程式時，Windows 會替每個子程式開一個新的主控台視窗，跑完就關，看起來就是一直閃。
//   Node 的 child_process 要傳 windowsHide: true 才不開視窗；這裡把它變成預設（呼叫的人自己寫 windowsHide: false 還是可以蓋掉）。
// 用法跟 child_process 一樣：const { spawnSync, execSync } = require("../dev/child.cjs");
const cp = require("child_process");

const hide = o => Object.assign({ windowsHide: true }, o || {});
// 第二個參數可以是陣列（args）或選項：照 child_process 的規矩判斷
const withArgs = fn => (cmd, args, opts, ...rest) => (Array.isArray(args) ? fn(cmd, args, hide(opts), ...rest) : typeof args === "function" ? fn(cmd, hide(), args) : fn(cmd, hide(args), opts, ...rest));
const noArgs = fn => (cmd, opts, ...rest) => (typeof opts === "function" ? fn(cmd, hide(), opts) : fn(cmd, hide(opts), ...rest));

// ---------- 無頭瀏覽器關乾淨（11-27，總督查到 24 個沒視窗的 Edge、約 290 個程序、21 GB，都是 ui_check、shot_phone 開了沒關的）----------
// 為什麼 br.kill() 不夠：Windows 上 spawn 出來的 msedge.exe 常把工作交給另壹個 browser 程序後自己先結束，kill 殺到的是已經不在的 PID；
//   出錯時直接 process.exit(1) 的腳本連 kill 都沒跑。所以照 --user-data-dir（每次開的暫存資料夾）找出所有還開著的 Edge／Chrome 程序，壹次關掉，再刪資料夾。
// killBrowserProfile(prof)：同步，可以在 process.on("exit") 裡跑。sweepStaleBrowsers()：收掉上次被硬關、沒收乾淨的（guardBrowser 會先跑壹次）。guardBrowser(prof, br)：開了就叫，回傳 close()；程式不管怎麼結束（正常、丟錯、process.exit）都會關。
const fs = require("fs");
// 12-22 查到為什麼一直積（65 支、5.9 GB）：電腦忙的時候 PowerShell 20 秒查不完，瀏覽器沒關掉，可是資料夾照刪，連 .owner 一起刪了，之後就再也認不出來。
//   現在：先照 PID 連子程式一起關（快）；關不掉才用 PowerShell 找；.owner 最後才刪，資料夾刪不掉就把它改成 0（沒人管了），下次誰開瀏覽器都會收
const PREFIX = /^(crate_|perf_|phone_|shot-|svgprev-|trailer_br_|uichk_)/, OLD_MS = 10 * 60000;
const nodePath = require("path");
function killByPath(list) { // 壹次找好幾組：PowerShell 開壹次就好
  if (!list.length) return;
  if (process.platform === "win32") {
    const any = list.map(p => "$c.Contains('" + String(p).split("'").join("''") + "')").join(" -or ");
    const ps = "Get-CimInstance Win32_Process -Filter \"Name='msedge.exe' OR Name='chrome.exe'\" | ForEach-Object { $c = [string]$_.CommandLine; if ($c -and (" + any + ")) { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue } }";
    try { cp.spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", ps], hide({ stdio: "ignore", timeout: 60000 })); } catch (e) { /* 關不到：.owner 留著，下次再收 */ }
  } else for (const p of list) { try { cp.spawnSync("pkill", ["-f", "--", String(p)], hide({ stdio: "ignore", timeout: 10000 })); } catch (e) { /* 沒有 pkill */ } }
}
// 刪設定資料夾：.owner 最後才刪。還有程序佔著就刪不掉，回 false
function dropProfile(dir) {
  let names; try { names = fs.readdirSync(dir); } catch (e) { return true; }
  for (const n of names) if (n !== ".owner") { try { fs.rmSync(nodePath.join(dir, n), { recursive: true, force: true }); } catch (e) { return false; } }
  try { fs.rmSync(dir, { recursive: true, force: true }); return true; } catch (e) { return false; }
}
const giveUp = dir => { try { fs.writeFileSync(nodePath.join(dir, ".owner"), "0"); } catch (e) { /* 資料夾已經不在 */ } };
function killBrowserProfile(prof, pid) {
  if (!prof) return; const key = String(prof);
  if (pid && process.platform === "win32") { try { cp.spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], hide({ stdio: "ignore", timeout: 15000 })); } catch (e) { /* 已經結束 */ } }
  if (dropProfile(key)) return; killByPath([key]);
  for (let k = 0; k < 3; k++) if (dropProfile(key)) return; giveUp(key);
}
// 被硬關的腳本（工具逾時、手動停止）連 process.on("exit") 都不會跑，開的瀏覽器就留下來（12-05 又留了 154 個程序）。
// 所以開瀏覽器時在設定資料夾裡留壹個 .owner（開它的 node 的 PID）；下次任何腳本開瀏覽器前先掃暫存資料夾：主人不在了（或 0、或我們的資料夾卻沒有 .owner 而且放了十分鐘以上），就照那個資料夾把瀏覽器關掉、刪資料夾
const alive = pid => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; } };
function staleProfiles(root, now = Date.now()) {
  let names = []; try { names = fs.readdirSync(root); } catch (e) { return []; }
  return names.map(n => nodePath.join(root, n)).filter(p => {
    let own = null; try { own = fs.readFileSync(nodePath.join(p, ".owner"), "utf8").trim(); } catch (e) { /* 沒有紀錄 */ }
    if (own != null) return own === "0" || (+own > 0 && +own !== process.pid && !alive(+own));
    if (!PREFIX.test(nodePath.basename(p))) return false; try { return now - fs.statSync(p).mtimeMs > OLD_MS; } catch (e) { return false; }
  });
}
function sweepStaleBrowsers(dir) { const l = staleProfiles(dir || require("os").tmpdir()); if (!l.length) return 0; const left = l.filter(p => !dropProfile(p)); if (left.length) { killByPath(left); left.filter(p => !dropProfile(p)).forEach(giveUp); } return l.length; }
// 開之前先排隊：全部 session 的測試瀏覽器加起來最多 MAX_BR 個（自己已經有一個的不用再排，兩個人連線的測試才不會互相卡住）；開完還要剩 ROOM（一個瀏覽器先算 BR_GB），不然就等。等 30 分鐘還是不行就丟錯，不硬開（12-22，同一台電腦還有別的服務）
// 照先來後到（12-23）：以前每個人每 2 秒各自看一次有沒有空位，剛好看到的就拿走，銀行比對等了十分鐘一次都沒輪到。現在先在 museum_browser_wait/ 登記，前面有人就等
// 等記憶體另外算（12-24：兩人實測乾等半小時沒人知道）：每分鐘講一次要多少、剩多少，超過 MEM_MS 就停下來，把這支用的那套模擬器一起收掉。
const MEM_MS = 10 * 60000, MEM_SAY_MS = 60000;
// 這支腳本用的是哪套模擬器：看它自己的 --set（沒有就看 --port），而且要是這份工作副本開的。認不出來就不收（主資料夾很多人用，不能亂關）
function myEmu(argv = process.argv, root = nodePath.join(__dirname, "..", ".."), dir = require("os").tmpdir()) {
  const val = k => { const i = argv.indexOf(k); return i >= 0 ? String(argv[i + 1]) : null; }, set = val("--set"), port = val("--port");
  if (!set && !port) return null;
  let names = []; try { names = fs.readdirSync(dir).filter(n => /^pepe-local-game-\d+\.json$/.test(n)); } catch (e) { return null; }
  for (const n of names) {
    let j; try { j = JSON.parse(fs.readFileSync(nodePath.join(dir, n), "utf8")); } catch (e) { continue; }
    const k = n.match(/\d+/)[0];
    if ((set ? k === set : String(j.port) === port) && j.owner && nodePath.resolve(j.owner.cwd) === nodePath.resolve(root)) return +k;
  }
  return null;
}
function stopEmu(set) { cp.spawnSync(process.execPath, [nodePath.join(__dirname, "emu", "local_game.cjs"), "--set", String(set), "--stop"], hide({ stdio: "inherit", timeout: 90000 })); }
const MAX_BR = 3, GATE_MS = 30 * 60000, BR_GB = 1.5; // BR_GB：一個瀏覽器先算多少。12-28 關掉上一頁快取後連開 10 個畫面最多 1.1～1.3 GB（之前 2.7～3.4）。以前只看開之前剩多少，三組一起開就剩 3.6 GB
function liveProfiles(root) {
  let names = []; try { names = fs.readdirSync(root); } catch (e) { return []; }
  return names.filter(n => PREFIX.test(n)).map(n => { try { return { dir: nodePath.join(root, n), own: +fs.readFileSync(nodePath.join(root, n, ".owner"), "utf8") }; } catch (e) { return null; } }).filter(x => x && x.own > 0 && alive(x.own));
}
function browserGate(args, o = {}) {
  const list = Array.isArray(args) ? args.map(String) : [], a = list.find(x => x.startsWith("--user-data-dir=")); if (!a || !list.some(x => x.startsWith("--headless")) || ((process.env.CI || process.env.MUSEUM_BOX_REMOTE) && !o.force)) return 0; // Homelab-testbed 有自己的鎖和記憶體下限（box_remote.cjs），照共用桌機的 7.5 GB 永遠等不到
  const prof = a.slice(16), root = nodePath.dirname(prof), H = require("./heavy.cjs"), free = o.free || H.freeGB, max = o.max || MAX_BR, begin = Date.now(), line = o.line || nodePath.join(root, "museum_browser_wait"), mineTicket = nodePath.join(line, process.pid + ".json"); let told = 0, lowSince = 0;
  const say = o.say || (t => console.error(t));
  const leave = () => { try { fs.unlinkSync(mineTicket); } catch (e) { /* 沒登記到，或已經刪了 */ } };
  try { fs.mkdirSync(line, { recursive: true }); fs.writeFileSync(mineTicket, JSON.stringify({ at: begin, where: nodePath.basename(process.cwd()) })); } catch (e) { /* 登記不了就照舊各自看 */ }
  for (;;) {
    const l = liveProfiles(root).filter(x => x.dir !== prof), mine = l.some(x => x.own === process.pid), ahead = Math.max(0, H.running(line).findIndex(x => x.pid === process.pid)), full = l.length + ahead >= max, need = H.ROOM_GB + BR_GB * (1 + ahead), low = free() < need; if (mine || (!full && !low)) break;
    if (Date.now() - begin > (o.wait == null ? GATE_MS : o.wait)) { leave(); throw new Error(`等不到空位開測試瀏覽器（現在開著 ${l.length} 個，剩 ${free().toFixed(1)} GB）：先看 npm run who`); }
    const short = !full && low, mem = () => `要 ${need} GB，現在 ${free().toFixed(1)}`;
    lowSince = short ? lowSince || Date.now() : 0;
    if (short && Date.now() - lowSince > (o.memWait == null ? MEM_MS : o.memWait)) {
      leave(); const mins = Math.round((Date.now() - lowSince) / 60000), set = (o.emu || myEmu)();
      if (set != null) (o.stopEmu || stopEmu)(set);
      throw new Error(`等記憶體超過 ${mins} 分鐘（${mem()}），不等了。${set != null ? `第 ${set} 套模擬器收掉了。` : "自己開的模擬器、網頁記得關：npm run who"}`);
    }
    if (!told || Date.now() - told > (short ? (o.memSay || MEM_SAY_MS) : 30000)) { told = Date.now(); say(full ? `測試瀏覽器已經開了 ${l.length} 個，前面還有 ${ahead} 個在排，等別人用完…` : `在等記憶體：${mem()}`); } H.nap(o.every || 2000);
  }
  try { fs.writeFileSync(nodePath.join(prof, ".owner"), String(process.pid)); } catch (e) { /* 資料夾還沒建好就算了 */ } leave(); return Date.now() - begin;
}
// 瀏覽器會把背景分頁的優先度調到最低。CPU 滿載時，那些程序連「結束」都排不到 CPU，已經關了還佔著記憶體（12-22 量到 147 個卡在最後一步）。加這兩個就不會自己降
const KEEP_PRI = ["--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows"];
// 只要壹頁空白的（12-24）：Edge 就算給新的資料夾，也會自己登入 Windows 的帳號、跳出同步的視窗、載入擴充功能。
//   真的不登入的是關掉下面兩個功能（量過：登入的帳號從 1 個變 0 個）；--allow-browser-signin=false 名字很像，實際開了沒有用
const BLANK = ["--disable-extensions", "--disable-component-extensions-with-background-pages", "--disable-sync"], NO_SIGNIN = "msForceBrowserSignIn,msImplicitSignin", FEAT = "--disable-features=";
// 上一頁快取也關掉（12-28）：工具一直在同一個分頁換網址，看過的頁整頁留著，疊到 8 個左右，多吃約 2 GB
const NO_BFCACHE = "BackForwardCache";
// Homelab-testbed 接了內顯（12-28）：不帶下面這兩個，瀏覽器用處理器畫，賽馬會自己換成平面版。
// 呼叫的人自己指定了怎麼畫（例如量版面的帶 swiftshader）就照他的
const BOX_GPU = ["--use-angle=gl-egl", "--ignore-gpu-blocklist"], OWN_GPU = /^--(use-angle|use-gl|disable-gpu|enable-unsafe-swiftshader)/;
const boxGpu = (args, env = process.env) => (env.MUSEUM_BOX_REMOTE && !args.some(x => OWN_GPU.test(String(x))) && fs.existsSync(env.MUSEUM_RENDER_NODE || "/dev/dri/renderD128") ? BOX_GPU : []);
// 每個無頭瀏覽器都補這些。--disable-features 寫兩次只認後面那個，所以呼叫的人自己有寫就併成壹個
function browserArgs(args, env = process.env) {
  const own = args.map(String).filter(x => x.startsWith(FEAT)).map(x => x.slice(FEAT.length)), rest = args.filter(x => !String(x).startsWith(FEAT));
  return KEEP_PRI.concat(BLANK, boxGpu(args, env)).filter(x => !rest.includes(x)).concat(FEAT + [NO_SIGNIN, NO_BFCACHE].concat(own).join(","), rest);
}
const headless = args => Array.isArray(args) && args.some(x => String(x).startsWith("--headless")) && args.some(x => String(x).startsWith("--user-data-dir="));
const openGated = fn => (cmd, args, ...rest) => { if (!headless(args)) return fn(cmd, args, ...rest); browserGate(args); return fn(cmd, browserArgs(args), ...rest); };
function guardBrowser(prof, br) {
  try { fs.writeFileSync(nodePath.join(prof, ".owner"), String(process.pid)); } catch (e) { /* 資料夾還沒建好就算了 */ }
  sweepStaleBrowsers(nodePath.dirname(prof));
  if (br && br.pid && !process.env.CI) { try { cp.spawn(process.execPath, [nodePath.join(__dirname, "browser_watch.cjs"), String(process.pid), String(prof), String(br.pid)], hide({ detached: true, stdio: "ignore" })).unref(); } catch (e) { /* 開不了看門的：下次誰開瀏覽器還是會掃 */ } }
  let done = false;
  const close = () => { if (done) return; done = true; killBrowserProfile(prof, br && br.pid); try { if (br) br.kill(); } catch (e) { /* 已經結束 */ } }; // 先收整棵，再殺主程式：主程式先死，子程式就找不到了
  process.on("exit", close);
  return close;
}
// CDP 先請瀏覽器自己關（Browser.close），比殺程序乾淨；送不出去也沒關係，後面 killBrowserProfile 會收
function cdpClose(ws) { try { ws.send(JSON.stringify({ id: 999999, method: "Browser.close" })); } catch (e) { /* 已經斷了 */ } try { ws.close(); } catch (e) { /* 已經關了 */ } }

// 測試瀏覽器的連線埠：開的時候連線埠給 0，瀏覽器自己挑沒人用的，挑好寫在這個檔。還沒寫好會丟錯，呼叫的人等一下再試。
// 不要自己抽亂數：兩個抽到同壹個，會兩邊搶同壹個分頁，量錯大小、漏量，還算「過」（12-23，雲端 76 次少 1 次才發現；npm test 會擋）
function cdpPort(prof) { return +fs.readFileSync(nodePath.join(prof, "DevToolsActivePort"), "utf8").split("\n")[0]; }
// 等瀏覽器開好，回傳自己開的那一頁（{ webSocketDebuggerUrl }）；等不到回 null。每個開瀏覽器的工具都用這個，不要自己拿第一個 page：瀏覽器自己跳出來的視窗也是 page，排在前面就會連錯（12-24 看到同步的視窗）
const cdpMine = list => (Array.isArray(list) ? list : []).find(t => t.type === "page" && t.url === "about:blank") || null;
async function cdpPage(prof, o = {}) {
  const get = o.get || (async () => (await fetch(`http://127.0.0.1:${cdpPort(prof)}/json/list`)).json()), end = Date.now() + (o.wait || 40000);
  for (;;) { let p = null; try { p = cdpMine(await get()); } catch (e) { /* 還沒好 */ } if (p || Date.now() > end) return p; await new Promise(r => setTimeout(r, o.every || 200)); }
}
// 在背景跑一支 node 工具：不等它，這邊結束了它照跑，跑壞了也不影響這邊
function runLater(file, args, cwd) { try { cp.spawn(process.execPath, [file, ...args], hide({ cwd, detached: true, stdio: "ignore" })).unref(); } catch (e) { /* 沒跑成，下次再說 */ } }

module.exports = {
  myEmu,
  runLater,
  cdpMine,
  cdpPage,
  cdpPort,
  alive,
  browserArgs,
  browserGate,
  liveProfiles,
  killBrowserProfile,
  sweepStaleBrowsers,
  staleProfiles,
  guardBrowser,
  cdpClose,
  spawn: openGated(withArgs(cp.spawn)),
  spawnSync: openGated(withArgs(cp.spawnSync)),
  execFile: withArgs(cp.execFile),
  execFileSync: withArgs(cp.execFileSync),
  exec: noArgs(cp.exec),
  execSync: noArgs(cp.execSync),
  fork: withArgs(cp.fork),
  hide,
};
