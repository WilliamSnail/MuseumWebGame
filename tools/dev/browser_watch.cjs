// 看著一個測試瀏覽器（child.cjs 的 guardBrowser 會開，不用自己跑）：node tools/dev/browser_watch.cjs <開它的 PID> <設定資料夾> <瀏覽器 PID> [最多幾分鐘]
// 為什麼（12-22）：開它的程式被硬關（工具逾時、手動停止）時，process.on("exit") 不會跑，瀏覽器就一直開著。那天一下午漏了三十個、25 GB，連同一台電腦上別的服務都變慢。
//   試過 --remote-debugging-pipe（程式死了，線斷，瀏覽器自己關）：Edge 會把工作交給另一個程序，線早就斷了，不可靠
// 每 3 秒看一次：主人不在了，或開太久（預設 40 分鐘，環境變數 MUSEUM_BROWSER_MIN 可以改），就關掉、刪資料夾，自己也結束。資料夾已經不在（正常關掉的）就直接結束
const fs = require("fs"), { alive, killBrowserProfile } = require("./child.cjs");
const [, , owner, prof, pid, min] = process.argv, t0 = Date.now(), MAX = (Number(min) || Number(process.env.MUSEUM_BROWSER_MIN) || 40) * 60000;
if (!(+owner > 0) || !prof) process.exit(1);
const tick = () => { if (!fs.existsSync(prof)) process.exit(0); if (alive(+owner) && Date.now() - t0 < MAX) return; killBrowserProfile(prof, +pid || 0); process.exit(0); };
setInterval(tick, Number(process.env.MUSEUM_WATCH_MS) || 3000); tick();
