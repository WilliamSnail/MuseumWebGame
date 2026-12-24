// 本機網頁（vite）沒人用就自己關，也說得出自己是哪個資料夾開的。vite.config.js 會掛上，怎麼開都算，不用自己跑。
// 為什麼（12-23，翊文：「這個確定一下，我們的流程和檢查有什麼問題」）：停掉背景工作會回報「成功」，底下的 vite 卻可能還活著（實測：前面加 exec 的 npx vite 兩次都停不掉；npm run dev 停得掉）。
//   那天留了兩個在跑四個小時，還佔著埠，差點看到別份程式。測試瀏覽器早就有人看著（browser_watch.cjs），網頁沒有。
// 規則：沒有頁面開著、30 分鐘沒人要東西 → 關。頁面開著但 3 小時沒人要東西（忘了關的分頁）→ 也關。
//   5173（npm run dev，人自己開的）不關。不想關：環境變數 MUSEUM_WEB_KEEP=1
// npm run local 開的（MUSEUM_LOCAL_SET）：2 小時沒人要網頁、模擬器的 firebase-debug.log 也沒動 → 整套收掉（local_game.cjs --stop，模擬器一起停）；頁面開著等兩倍。模擬器開著佔幾 GB，不排隊佔位（12-24）
// 看誰開著：npm run who；關掉自己開的：npm run who -- --close 5497
const path = require("path"), fs = require("fs");
const ROOT = path.join(__dirname, "..", ".."), KEEP_PORT = 5173, INFO = "/__web";
const IDLE_MIN = () => Number(process.env.MUSEUM_WEB_IDLE_MIN) || 30, PAGE_TIMES = 6; // 有頁面開著的，等 6 倍久
const LOCAL_MIN = () => Number(process.env.MUSEUM_LOCAL_IDLE_MIN) || 120, LOCAL_PAGE_TIMES = 2;
// 模擬器多久沒動靜（分鐘）：不開網頁、直接叫 Functions 的測試也算有人用
const emuIdle = root => { try { return (Date.now() - fs.statSync(path.join(root, "firebase-debug.log")).mtimeMs) / 60000; } catch (e) { return Infinity; } };
// 收整套：這支網頁也在要收的裡面，先開一支 --orphan 再轉一手，taskkill /T 才不會把收的人一起收掉
function stopLocal(root, set) { require("./child.cjs").spawn(process.execPath, [path.join(root, "tools/dev/emu/local_game.cjs"), "--set", String(set), "--stop", "--orphan"], { cwd: root, detached: true, stdio: "ignore", windowsHide: true }).unref(); }

// 該不該關：回要說的原因，不用關回 null
function whyClose({ port, pages, idleMin, limit = 30, keep = false, local = false }) {
  if (keep || (port === KEEP_PORT && !local)) return null;
  const times = local ? LOCAL_PAGE_TIMES : PAGE_TIMES;
  if (!pages && idleMin >= limit) return `${Math.round(idleMin)} 分鐘沒人用`;
  if (pages && idleMin >= limit * times) return `頁面開著，可是 ${Math.round(idleMin)} 分鐘沒動靜`;
  return null;
}
function webIdlePlugin(root = ROOT) {
  return { name: "web-idle", apply: "serve", configureServer(server) {
    if (!server.httpServer) return;
    const born = Date.now(); let last = born;
    const pages = () => (server.ws && server.ws.clients ? server.ws.clients.size : 0), min = t => (Date.now() - t) / 60000;
    server.middlewares.use((req, res, next) => {
      if (String(req.url).split("?")[0] !== INFO) { last = Date.now(); return next(); }
      res.setHeader("Content-Type", "application/json; charset=utf-8"); // 問這個不算有人用
      res.end(JSON.stringify({ root: path.resolve(root), pid: process.pid, upMin: Math.round(min(born)), idleMin: Math.round(min(last)), pages: pages(), keep: !!(process.env.MUSEUM_WEB_KEEP || process.env.MUSEUM_LOCAL_SET) }));
    });
    const set = process.env.MUSEUM_LOCAL_SET, limit = set ? LOCAL_MIN() : IDLE_MIN(), timer = setInterval(() => {
      const a = server.httpServer.address(), why = whyClose({ port: a && a.port, pages: pages(), idleMin: set ? Math.min(min(last), emuIdle(root)) : min(last), limit, keep: !!process.env.MUSEUM_WEB_KEEP, local: !!set });
      if (!why) return;
      if (set) { clearInterval(timer); console.log(`第 ${set} 套自己收了：${why}`); return stopLocal(root, set); }
      clearInterval(timer); console.log(`本機網頁自己關了：${why}。要用再開一次`);
      setTimeout(() => process.exit(0), 3000).unref(); server.close().then(() => process.exit(0), () => process.exit(0));
    }, Math.min(60000, limit * 15000));
    timer.unref(); server.httpServer.on("close", () => clearInterval(timer));
  } };
}
// 問這個網址是哪個資料夾開的。舊分支開的、連不上的回 null
async function askWeb(url) {
  try { const r = await fetch(new URL(INFO, url), { signal: AbortSignal.timeout(3000) }), o = await r.json(); return o && o.root ? o : null; } catch (e) { return null; }
}
module.exports = { whyClose, webIdlePlugin, askWeb, ROOT };
