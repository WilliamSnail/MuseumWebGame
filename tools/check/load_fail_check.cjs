// 檔案沒載到的時候玩家看到什麼（12-24）：node tools/check/load_fail_check.cjs [--dist 資料夾] [--out 照片資料夾] [--before]
//   在 GitHub 上跑：npm run cloud -- ui --screens 檔案沒載到
//   用打包好的版本（沒給 --dist 就先 npm run build），自己開一個小伺服器，一次擋一個檔：首頁一開始載的每一個、boot、全部的程式、卡住不回、後來才載的。
//   看的是「重新整理」那顆鈕：看得到、上面沒東西蓋著、夠大、在畫面裡、按了檔案回來就開得了館。不是只比字。--before：只照相，不判斷（看改以前）
//   正式的 Firebase 全部擋掉，不會連出去。找過工具：ui_check、ui_reach 都用開發版，開發版的檔案跟玩家拿到的不一樣。
"use strict";
const fs = require("fs"), http = require("http"), path = require("path"), U = require("./ui_check.cjs"), { spawnSync } = require("../dev/child.cjs"), heavy = require("../dev/heavy.cjs");
const arg = (n, d) => { const i = process.argv.indexOf(n); return i < 0 ? d : process.argv[i + 1]; }, sleep = ms => new Promise(r => setTimeout(r, ms));
const ROOT = path.join(__dirname, "..", ".."), DIST = path.resolve(arg("--dist", path.join(ROOT, "dist"))), OUT = path.resolve(arg("--out", "cloud_out/nofile")), BEFORE = process.argv.includes("--before");
const TYPE = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".webp": "image/webp", ".svg": "image/svg+xml", ".json": "application/json", ".png": "image/png", ".woff2": "font/woff2" };
const SIZES = { 電腦: [1366, 650, 1, false], 手機: [375, 740, 2, true], 小手機: [360, 640, 2, true] };
const rule = { bad: () => false, hang: false, swap: false }; let waiting = [];
function serve(req, res) {
  const u = decodeURIComponent(new URL(req.url, "http://x").pathname), f = path.join(DIST, u === "/" ? "index.html" : u);
  const send = () => { let b = null; try { if (!fs.statSync(f).isFile()) throw 0; b = fs.readFileSync(f); } catch (e) { res.writeHead(404); return res.end("404"); } if (rule.swap && u === "/index.html") b = Buffer.from(String(b).replace(/index-[\w-]+\.js/, "index-NEWBUILD.js")); res.writeHead(200, { "Content-Type": TYPE[path.extname(f)] || "application/octet-stream", "Cache-Control": "no-store" }); res.end(b); };
  if (!rule.bad(u)) return send();
  if (rule.hang) waiting.push(send); else { res.writeHead(404); res.end("404"); }
}
const BTN = `(()=>{const b=document.querySelector('#nofile button');if(!b)return null;const r=b.getBoundingClientRect(),t=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return{on:t===b||b.contains(t),w:Math.round(r.width),h:Math.round(r.height),x:r.left+r.width/2,y:r.top+r.height/2,inside:r.left>=0&&r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight,full:(()=>{const q=document.querySelector('#nofile').getBoundingClientRect();return q.width>=innerWidth-20&&q.height>=innerHeight-1})(),say:document.querySelector('#nofile b').textContent}})()`;
const OPEN = "!!(document.querySelector('.m-door')||(document.querySelector('#room')&&document.querySelector('#room').firstElementChild))";
(async () => {
  if (!arg("--dist")) { const r = spawnSync(process.execPath, [path.join(ROOT, "node_modules/vite/bin/vite.js"), "build"], { cwd: ROOT, encoding: "utf8" }); if (r.status) throw new Error("打包失敗：" + r.stderr); }
  heavy.low(); heavy.waitTurn("檔案沒載到的檢查"); fs.mkdirSync(OUT, { recursive: true });
  const html = fs.readFileSync(path.join(DIST, "index.html"), "utf8"), first = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(m => m[1]), all = fs.readdirSync(path.join(DIST, "assets")), boot = "/assets/" + all.find(f => /^boot-.*\.js$/.test(f));
  const srv = http.createServer(serve); await new Promise(r => srv.listen(0, "127.0.0.1", r)); const base = `http://127.0.0.1:${srv.address().port}/`, B = await U.openBrowser(false, ["--enable-unsafe-swiftshader"]), E = c => B.evaluate(c); let bad = 0;
  const say = (ok, t) => { if (!ok && !BEFORE) bad++; console.log((BEFORE ? "・" : ok ? "✓ " : "✗ ") + t + (BEFORE ? (ok ? "：有" : "：沒有") : "")); };
  const until = async (js, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await E(js).catch(() => false)) return true; await sleep(100); } return false; };
  const pic = async n => { const r = await B.send("Page.captureScreenshot", { format: "jpeg", quality: 85 }); fs.writeFileSync(path.join(OUT, n + ".jpg"), Buffer.from(r.result.data, "base64")); };
  const size = n => { const [w, h, d, m] = SIZES[n]; return B.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: d, mobile: m }); };
  const open = async (q = "") => { await B.send("Page.navigate", { url: "about:blank" }); await sleep(60); await B.send("Page.navigate", { url: base + q }); await sleep(150); };
  const set = (f, o = {}) => { rule.bad = f; rule.hang = !!o.hang; rule.swap = !!o.swap; waiting = []; };
  const click = async b => { for (const type of ["mousePressed", "mouseReleased"]) await B.send("Input.dispatchMouseEvent", { type, x: b.x, y: b.y, button: "left", clickCount: 1 }); };
  const good = b => !!b && b.on && b.inside && b.w >= 120 && b.h >= 44;
  try {
    await B.send("Network.enable"); await B.send("Network.setCacheDisabled", { cacheDisabled: true }); await B.send("Network.setBlockedURLs", { urls: ["*googleapis.com*", "*firebaseio.com*", "*firebasedatabase.app*", "*cloudfunctions.net*", "*gstatic.com*"] });
    await size("電腦"); set(() => false); await open(); say(await until(OPEN, 15000), "平常：開得了館"); await sleep(1500); say(!(await E(BTN)), "平常：沒有那張卡");
    await E("setTimeout(()=>{throw new Error('擴充套件的錯')},0);1"); await sleep(1200); say(!(await E(BTN)), "開館以後別的程式出錯：不跳");
    // 一次擋一個：首頁一開始就載的、boot、全部的程式（剛部署完的舊網頁）
    const cases = [...first.map(f => [path.basename(f).replace(/-[\w-]{8}\./, "."), u => u === f]), ["boot.js", u => u === boot], ["全部的程式", u => u.startsWith("/assets/")]];
    for (const [name, f] of cases) {
      set(f); await open(); const up = await until("!!document.querySelector('#nofile button')", 9000), b = await E(BTN); await sleep(300); await pic("沒有" + name + "_電腦");
      say(up && good(b), `沒有 ${name}：看得到「重新整理」${b ? `（${b.say}，${b.w}×${b.h}）` : ""}`); if (BEFORE) { console.log("    頁面上的字：" + JSON.stringify(await E("document.body.innerText.trim().slice(0,60)"))); continue; }
      say(!!b && b.full, `沒有 ${name}：蓋滿整頁，不會一半是壞的畫面`);
      set(() => false); if (b) await click(b); await sleep(400); say(await until(OPEN + "&&!document.querySelector('#nofile')", 15000), `沒有 ${name}：檔案回來以後按下去，開得了館`);
    }
    for (const n of ["手機", "小手機"]) { await size(n); set(u => u === first[0]); await open(); await until("!!document.querySelector('#nofile button')", 9000); await sleep(300); await pic("沒有程式_" + n); say(good(await E(BTN)), n + "：鈕在畫面裡、按得到");
      const c = first.find(f => f.endsWith(".css")); set(u => u === c); await open(); await until("!!document.querySelector('#nofile button')", 9000); await sleep(600); await pic("沒有樣式_" + n); say(good(await E(BTN)), n + "：沒有樣式時，鈕按得到"); }
    // 網路慢：過很久才說，後來載到了自己收掉
    await size("手機"); set(u => u === first[0], { hang: true }); await open(); await sleep(8000); say(!(await E(BTN)), "慢：8 秒還不說"); say(await until("!!document.querySelector('#nofile button')", 12000), "慢：超過 15 秒說一句"); await pic("很慢_手機");
    rule.bad = () => false; waiting.forEach(f => f()); say(await until(OPEN + "&&!document.querySelector('#nofile')", 15000), "慢：後來載到了，自己收掉、館開了");
    // 後來才載的（骰子）沒載到，而且館裡更新過：上面那條「館裡更新了」馬上出來
    await size("電腦"); set(() => false); await open("?warm"); await until(OPEN, 15000); await sleep(1500); set(u => /\/assets\/(gl_dice|page_3d|got_3d|seal_3d|casino_cards_3d|econ_town_3d|gl_mats)/.test(u), { swap: true });
    say(await until("!!document.querySelector('.upd-bar .btn.primary')", 40000), "後來才載的沒載到、又更新過：跳「館裡更新了」"); console.log("    " + (await E("document.documentElement.dataset.warm3d||''"))); await sleep(500); await pic("後來才載的_電腦");
    say(await E("(()=>{const b=document.querySelector('.upd-bar .btn.ghost');if(!b)return false;const c=getComputedStyle(b).color.match(/\\d+/g).map(Number);return c[0]+c[1]+c[2]<250})()"), "「等壹下」是深色字，看得到"); await size("手機"); await sleep(400); await pic("後來才載的_手機");
    say(await E("(()=>{const k=document.querySelector('.upd-keep');if(!k)return false;const r=document.createRange();r.selectNodeContents(k);return r.getClientRects().length===1})()"), "手機：「存檔不會不見」在同一行，沒有斷開");
    // 進館以後，後來才載的樣式沒來：不能整頁蓋住（玩到一半）
    await E("(()=>{const l=document.createElement('link');l.rel='stylesheet';l.href='/assets/crate_ui-none.css';document.head.append(l)})();1"); await sleep(1200); say(!(await E(BTN)), "玩到一半，後來才載的樣式沒來：不蓋住整頁");
  } finally { B.close(); srv.close(); }
  console.log(bad ? `✗ ${bad} 件不對` : BEFORE ? "照好了" : "✓ 都對"); process.exit(bad ? 1 : 0);
})().catch(e => { console.error("✗ " + e.stack); process.exit(1); });
