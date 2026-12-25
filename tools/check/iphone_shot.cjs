// iPhone 的 Safari 看畫面（12-24）：GitHub 的 Mac 機器上開 iPhone 模擬器，開網址，網頁自己量好回報，再照整個螢幕（看得到 Safari 自己的工具列）。
// 不用 safaridriver：Intel 的 Mac 上它接不上模擬器的 Safari（12-24，等到逾時）。所以捲動是程式捲的，手指滑的感覺量不到。
// 只開帶 #畫面 的開發網址：不登入、不碰正式資料、沒有聲音。只能在 Mac 上跑，平常這樣叫（手動按，不跟著 PR 跑）：
//   npm run cloud -- iphone [--screens lobby,codex] [--sizes 小手機] [--photos 資料夾]
//   畫面後面可以加 +先賭場（同一頁先去賭場再過去）、+不準備（不先準備別的立體）
// 同一個畫面可以寫好幾次（查偶爾才壞的）：最後會合計開幾次、壞幾次；要拿沒有立體的畫面輪流開，當對照
// 看三件：下面那排鈕有沒有被工具列蓋住、整頁有沒有捲錯、立體畫面開不開得了。模擬器用 Mac 的顯示卡，快慢不能當成真的手機。
"use strict";
const fs = require("fs"), path = require("path");
const SCREENS = ["lobby", "workshop", "crate:board", "codex", "casino"], PHONES = [["小手機", /^iPhone 1\de$/], ["大手機", /^iPhone \d+ Pro Max$/]];
const WARM = "先空開";
const sleep = ms => new Promise(r => setTimeout(r, ms));
// 每種大小挑最新的系統、最新的那支
function pick(json, phones = PHONES) {
  const l = Object.entries(json.devices).flatMap(([k, v]) => { const m = /iOS-(\d+)-(\d+)/.exec(k); return m ? v.filter(d => d.isAvailable !== false).map(d => ({ name: d.name, udid: d.udid, os: `${m[1]}.${m[2]}`, n: +m[1] * 100 + +m[2] })) : []; });
  return phones.map(([as, re]) => { const x = l.filter(d => re.test(d.name)).sort((a, b) => b.n - a.n || b.name.localeCompare(a.name))[0]; return x && { ...x, as }; });
}
// 量到的有沒有問題（純的，test/tools/cloud_check.test.cjs 會測）
function judge(r) {
  const bad = [];
  if (r.nofile) bad.push(`出現「${r.nofile}」`);
  if (!r.drawn) bad.push("畫面沒有開起來"); else if (r.room === "title") bad.push("還停在標題，沒有進到這個畫面");
  else if (r.need3d && !r.canvas) bad.push("立體畫面沒有畫出來");
  if (r.bar && r.bar.bottom > r.vh + 1) bad.push(`下面那排鈕有 ${Math.round(r.bar.bottom - r.vh)} px 在看得到的範圍外面`);
  if (r.bar && r.bar.miss.length) bad.push(`下面那排鈕按不到：${r.bar.miss.join("、")}`);
  if (r.noimg && r.noimg.length) bad.push(`圖沒有出來：${r.noimg.slice(0, 6).join("、")}`);
  if (r.wide > 1) bad.push(`整頁可以左右捲 ${r.wide} px`);
  if (r.side > 1) bad.push(`捲到底以後，整頁歪了 ${r.side} px`);
  if (r.back > 2) bad.push(`捲回最上面，還差 ${r.back} px`);
  if (r.gl === false) bad.push("這支手機開不了立體畫面（WebGL2）");
  return bad;
}
const LOOK = `const vv = window.visualViewport, t = document.querySelector(".tabbar"), pg = document.scrollingElement, vis = e => { const r = e.getBoundingClientRect(); return r.width > 2 && r.height > 2; };
let bar = null; if (t && vis(t)) { const r = t.getBoundingClientRect(); bar = { top: r.top, bottom: r.bottom, miss: [...t.querySelectorAll("button")].filter(vis).filter(b => { const q = b.getBoundingClientRect(), h = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return !(h && (h === b || b.contains(h) || h.contains(b))); }).map(b => b.innerText.trim().split("\\n")[0].slice(0, 6)) }; if (bar.miss.length > 1 && bar.miss.length === [...t.querySelectorAll("button")].filter(vis).length) bar = null; /* 每一顆都按不到＝整片蓋著別的畫面（賭場），不算這排的事 */ }
let gl = window.__glName; if (gl === undefined) { gl = false; try { const g = document.createElement("canvas").getContext("webgl2"); if (g) { gl = true; const x = g.getExtension("WEBGL_debug_renderer_info"); gl = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)); const q = g.getExtension("WEBGL_lose_context"); if (q) q.loseContext(); } } catch (e) {} window.__glName = gl; } // 只開壹次、開完就收：以前每半秒開壹張不收，超過瀏覽器准的張數，被關掉的是遊戲的棋盤（12-25）
return { drawn: !!document.querySelector("#room .screen, .crate, .m-door"), vw: innerWidth, vh: vv ? vv.height + vv.offsetTop : innerHeight, sh: screen.height, y: pg.scrollTop, x: pg.scrollLeft + (vv ? vv.offsetLeft : 0), long: pg.scrollHeight - pg.clientHeight, wide: Math.max(0, pg.scrollWidth - pg.clientWidth), bar, gl, canvas: [...document.querySelectorAll("canvas")].filter(vis).length, room: document.body.dataset.screen || "", need3d: /^#crate/.test(location.hash), nofile: ((document.querySelector("#nofile b") || {}).textContent || "") };`;
// 塞進網頁最前面：畫好了量一次、捲到底量一次、捲回來量一次。每次回報都等這邊照完相才繼續
const PAGE = `<script>(async () => { const Z = ms => new Promise(r => setTimeout(r, ms)), look = () => { ${LOOK} }, n = (/[?&]iphone=(\\d+)/.exec(location.search) || [])[1]; if (!n) return;
// 立體畫布開了幾張、哪壹張掉了（webglcontextlost）：顯示卡那邊出事，網頁自己不壹定會當
if (/[?&]v=nowarm/.test(location.search)) Object.defineProperty(navigator, "connection", { value: { saveData: true }, configurable: true }); // 不先準備立體（gl_warm.js 省流量就不做）：比壹比差多少
const cvs = [], sizes = () => cvs.filter(c => c.className).map(c => c.className + " " + c.width + "×" + c.height + (c.isConnected ? "" : "（沒放在畫面上）")).join("、") + "，倍率 " + devicePixelRatio + "，先準備：" + (document.documentElement.dataset.warm3d || "還沒開始") + "，畫面上：地下的框" + (document.querySelector(".crate-box") ? "有" : "沒有") + "、棋盤畫布" + (document.querySelector(".crate-canvas") ? "有" : "沒有");
const trail = [], step = s => { trail.push(new Date().toISOString().slice(11, 23) + " " + s); if (trail.length > 60) trail.shift(); }; step("網頁開始"); // 做過什麼、幾點做的：跟系統紀錄對時間（都是世界時間）
new MutationObserver(l => { for (const m of l) if (m.type === "attributes") step("先準備：" + document.documentElement.dataset.warm3d); else for (const e of m.addedNodes) if (e.nodeType === 1) for (const k of ["crate-box", "crate-canvas", "crate-scene"]) if (e.classList.contains(k) || e.querySelector("." + k)) step("放上 " + k); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-warm3d"], childList: true, subtree: true });
setInterval(() => { const n = Date.now(); if (n - beat > 1500) step("網頁卡住 " + (n - beat) + " 毫秒"); beat = n; }, 250); let beat = Date.now();
const glx = { made: 0, lost: 0, at: [], all: "" }, gc = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { const c = gc.call(this, k, ...a); if (/webgl/.test(k) && c && !this.__g && "__glName" in window) { // 第壹張是量的人自己開的，不算
    this.__g = 1; glx.made++; step("開立體畫布第 " + glx.made + " 張"); cvs.push(this); this.addEventListener("webglcontextlost", () => { if (!this.className) return; step("掉了 " + this.className); if (!glx.lost) glx.when = sizes(); /* 遊戲自己試開不開得了的那張，試完就收，不算 */ glx.lost++; glx.at.push(Math.round(performance.now() / 1000) + " 秒 " + (this.className || "沒有名字")); }); } return c; };
const errs = [], add = t => { if (errs.length < 6) errs.push(String(t).slice(0, 160)); };
addEventListener("error", e => { const q = e.target || {}; add(e.message || "沒載到 " + (q.src || q.href || q.tagName)); }, true); addEventListener("unhandledrejection", e => add("沒接住的錯誤：" + ((e.reason && e.reason.message) || e.reason)));
const say = (step, o) => (glx.all = sizes(), glx.trail = trail) && fetch("/__said", { method: "POST", body: JSON.stringify(Object.assign({ n: +n, step, errs, glx, card: ((document.querySelector(".crate-card h2") || {}).textContent || "") }, o)) });
const born = Date.now(); let alive = true; (async () => { while (alive) { await say("tick", { at: Math.round((Date.now() - born) / 1000), cv: document.querySelectorAll("canvas").length, screen: !!document.querySelector("#room .screen, .crate, .m-door") }).catch(() => {}); await Z(3000); } })(); // 網頁當掉就什麼都不剩，所以邊跑邊報做到哪
const again = /[?&]again=1/.test(location.search); // 「館門打不開」：像人壹樣按壹次重新整理，還是不行才回報
for (let k = 0; k < 180; k++) { await Z(500); let r = null; try { r = look(); } catch (e) {} if (!r) continue; if (r.nofile === "館門打不開" && !again) { await say("reload", r); location.search += "&again=1"; return; } if (r.drawn && r.room !== "title" && (!r.need3d || r.canvas)) break; }
if (/[?&]v=casino/.test(location.search)) { await say("casino", {}); await Z(12000); document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); await Z(1500); await say(document.querySelector(".nb-casino") ? "casino_open" : "casino_shut", {}); location.hash = "#" + decodeURIComponent((/[?&]to=([^&]+)/.exec(location.search) || [])[1] || ""); await import("/src/core/debug_boot.js?again"); for (let k = 0; k < 120; k++) { await Z(500); const r = look(); if (r.room !== "casino" && r.canvas && document.querySelector(".crate-canvas")) break; } } // 同壹頁先去賭場再下去
const imgs = () => [...document.images].filter(e => { const q = e.getBoundingClientRect(); return q.width > 2 && q.bottom > 0 && q.top < innerHeight; }), wait = () => imgs().filter(e => !e.complete), t0 = Date.now(); // 看得到的圖都到了才照，最多等 20 秒
while (wait().length && Date.now() - t0 < 20000) await Z(300);
const late = Date.now() - t0;
// 樣式裡的背景圖也要到了才照（心情的圖示、天數的紅底都是背景圖，慢的模擬器上沒等到就照，看起來像不見了，12-25）。自己再要壹次：到了的會馬上好。最多等 40 秒，沒到的印出來
const bgUrls = () => { const u = new Set(); for (const e of document.querySelectorAll("#status *, #status, #nav *, .tabbar *, #room *")) for (const p of [null, "::before", "::after"]) for (const m of getComputedStyle(e, p).backgroundImage.matchAll(/url\\("?([^")]+)/g)) if (!m[1].startsWith("data:")) u.add(m[1]); return [...u]; };
const bgMiss = new Set(bgUrls()); await Promise.race([Z(40000), Promise.all([...bgMiss].map(u => new Promise(ok => { const i = new Image(); i.onload = () => { bgMiss.delete(u); ok(); }; i.onerror = ok; i.src = u; })))]);
await Z(4000); await say("open", Object.assign(look(), { late, noimg: [...bgMiss].map(u => "背景 " + u.split("/").pop()).concat(imgs().filter(e => !e.complete || !e.naturalWidth).map(e => (e.getAttribute("src") || "").split("/").pop())) }));
// 樣式裡的背景圖：到了沒（名字從畫面上的元素抓）。到了、照片上卻沒有，就是 Safari 沒畫
const bgs = () => { const u = new Set(); for (const e of document.querySelectorAll("#status *, #status, #nav *, .tabbar *, #room *")) for (const p of [null, "::before", "::after"]) for (const m of getComputedStyle(e, p).backgroundImage.matchAll(/url\\("?([^")]+)/g)) if (!m[1].startsWith("data:")) u.add(m[1]); const got = new Set(performance.getEntriesByType("resource").filter(r => r.responseEnd > 0).map(r => r.name)); return { all: u.size, miss: [...u].filter(x => !got.has(x)).map(x => x.split("/").pop()) }; };
if (/[?&]later=1/.test(location.search)) { const b0 = bgs(); await say("bg", { bg0: b0 }); await Z(5000); await say("later", Object.assign(look(), { bg: bgs() })); } scrollTo(0, 1e6); await Z(1500); await say("down", look()); scrollTo(0, 0); await Z(1200); alive = false; await say("back", look()); })();</script>`;
// 站在中間轉給開發伺服器，只多塞上面那段；onSay 照完相才回網頁
function relay(base, onSay) {
  const http = require("http"), to = new URL(base);
  const srv = http.createServer((q, s) => {
    if (q.url === "/__said") { let b = ""; q.on("data", d => { b += d; }).on("end", () => { try { onSay(JSON.parse(b)); } catch (e) { console.log("⚠ 回報讀不懂：" + e.message); } s.end("ok"); }); return; }
    const up = http.request({ host: to.hostname, port: to.port, path: q.url, method: q.method, headers: { ...q.headers, host: to.host, "accept-encoding": "identity" } }, a => {
      if (!/text\/html/.test(a.headers["content-type"] || "")) { s.writeHead(a.statusCode, a.headers); a.pipe(s); return; }
      const l = []; a.on("data", d => l.push(d)).on("end", () => { const h = { ...a.headers }; delete h["content-length"]; delete h.etag; s.writeHead(a.statusCode, h); s.end(Buffer.concat(l).toString("utf8").replace("<head>", () => "<head>" + PAGE)); });
    });
    up.on("error", () => { s.statusCode = 502; s.end(); }); q.pipe(up);
  });
  return new Promise(ok => srv.listen(0, "localhost", () => ok({ url: "http://localhost:" + srv.address().port, close: () => srv.close() })));
}
async function main(a) {
  const val = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; }, out = path.resolve(val("--out", "cloud_out/iphone")), base = val("--url", ""), ids = (val("--screens", "") || SCREENS.join(",")).split(",");
  const { spawnSync } = require("../dev/child.cjs"), sh = (c, args, min = 5) => { const r = spawnSync(c, args, { encoding: "utf8", timeout: min * 60000, maxBuffer: 1 << 26 }); if (r.status) throw new Error(`${c} ${args.slice(0, 3).join(" ")}：${(r.stderr || r.error || "").toString().trim().slice(0, 300)}`); return r.stdout; };
  if (process.platform !== "darwin") throw new Error("只能在 Mac 上跑：用 npm run cloud -- iphone");
  if (!base) throw new Error("要給 --url（cloud_check 會給）");
  fs.mkdirSync(out, { recursive: true });
  const only = val("--phones", "").split(",").filter(Boolean), phones = pick(JSON.parse(sh("xcrun", ["simctl", "list", "devices", "available", "-j"])), PHONES.filter(x => !only.length || only.includes(x[0]))), t0 = Date.now(), sec = () => Math.round((Date.now() - t0) / 1000); let bad = 0, turn = 0;
  if (phones.some(p => !p)) throw new Error("這台 Mac 沒有要的 iPhone 模擬器：改 iphone_shot.cjs 的 PHONES");
  // Safari 的網頁當掉時，Mac 會留紀錄：只印怎麼死的和死在哪幾層
  const DIR = path.join(require("os").homedir(), "Library/Logs/DiagnosticReports"), seen = new Set(), crashes = () => { let l = []; try { l = fs.readdirSync(DIR).filter(f => /WebContent|WebKit\.GPU|Safari|JetsamEvent/i.test(f) && !seen.has(f)); } catch (e) { return []; } return l.map(f => { seen.add(f); try { const t = fs.readFileSync(path.join(DIR, f), "utf8"), j = JSON.parse(t.slice(t.indexOf("\n") + 1)), th = (j.threads || []).find(x => x.triggered) || { frames: [] }; return `${f}：${JSON.stringify(j.exception || {}).slice(0, 200)} ${JSON.stringify(j.termination || {}).slice(0, 200)}｜${th.frames.slice(0, 10).map(x => x.symbol || "?").join(" < ").slice(0, 700)}`; } catch (e) { return f + "（讀不懂）"; } }); };
  crashes();
  const tally = {};
  // 模擬器的程式就是 Mac 上的程式：量 Safari 的網頁、顯示卡那兩支現在吃多少記憶體（MB）
  const mem = () => { const o = { GPU: 0, WebContent: 0 }; try { for (const l of spawnSync("ps", ["-axo", "rss,command"], { encoding: "utf8", timeout: 8000 }).stdout.split("\n")) { const m = /^\s*(\d+) .*CoreSimulator.*WebKit\.(GPU|WebContent)/.exec(l); if (m) o[m[2]] = Math.max(o[m[2]], Math.round(+m[1] / 1024)); } } catch (e) {} return o; };
  // 模擬器裡 Safari 自己寫的：網頁或顯示卡那支程式為什麼死（Crash、ExceededMemoryLimit…）
  const syslog = (udid, from) => { try { const r = spawnSync("xcrun", ["simctl", "spawn", udid, "log", "show", "--style", "compact", "--last", Math.ceil((Date.now() - from) / 60000) + "m", "--predicate", 'eventMessage CONTAINS[c] "DidTerminate" OR eventMessage CONTAINS[c] "termination reported" OR eventMessage CONTAINS[c] "exited due to" OR eventMessage CONTAINS[c] "unresponsive" OR eventMessage CONTAINS[c] "gpuProcessExited" OR eventMessage CONTAINS[c] "IPC timeout" OR eventMessage CONTAINS[c] "GPU Hang" OR eventMessage CONTAINS[c] "kIOGPUCommandBuffer" OR eventMessage CONTAINS[c] "jetsam" OR eventMessage CONTAINS[c] "processDidClose" OR eventMessage CONTAINS[c] "memory limit" OR eventMessage CONTAINS[c] "context lost" OR eventMessage CONTAINS[c] "WebProcess crash" OR eventMessage CONTAINS[c] "GPUProcess crash"'], { encoding: "utf8", timeout: 90000, maxBuffer: 1 << 26 }); return [...new Set((r.stdout || "").split("\n").filter(l => /WebKit|WebContent|GPU|WebGL/i.test(l) && !/^(Timestamp|Filtering)|Ignoring memory limit|Memory Limits: active|Periodic Run States|didCreateContextForVis|sendPrepareToSuspend/.test(l) && /unresponsive|terminat|exited|crash|limit|lost|jetsam|hang/i.test(l)).map(l => l.length > 420 ? l.slice(11, 24) + ((/WebKit\.\w+/.exec(l) || [])[0] || "") + " … " + l.slice(-330) : l))].slice(0, 16); } catch (e) { return ["讀不到：" + e.message]; } };
  let want = null; const R = await relay(base, m => { if (want && m.n === want.n) want.got(m); });
  try {
    for (const p of phones) {
      try {
        sh("xcrun", ["simctl", "bootstatus", p.udid, "-b"], 10); console.log(`${p.as}：${p.name}，iOS ${p.os}，開好了（${sec()} 秒）`);
        const photo = n => { let f; for (let k = 1; !f || (k < 9 && fs.existsSync(f)); k++) f = path.join(out, `${p.as}_${n.replace(/:/g, "-")}${k > 1 ? `_第${k}次` : ""}.jpg`); return sh("xcrun", ["simctl", "io", p.udid, "screenshot", "--type=jpeg", f]); };
        for (const id of [WARM, ...ids]) { // 第一次開 Safari 會跳它自己的提示，蓋住右下角；先空開一次，提示就不再出現，網頁也載過一次
          if (id === WARM) console.log(`   ${p.as}：先空開一次`);
          const n = ++turn, m = {}; const peak = {}; let walk = []; let end, last = null, again = 0, glx = null, card = "", state = "當掉或沒回報"; const from = Date.now(); let oddOne = false; const done = new Promise(ok => { end = ok; });
          want = { n, got: x => { if (x.glx && x.glx.trail) walk = x.glx.trail; if (x.glx && (x.glx.made || x.glx.lost)) glx = x.glx; if (x.card) card = x.card; if (x.step === "tick" && !(x.glx && x.glx.lost)) { const v = mem(); for (const k in v) peak[k] = Math.max(peak[k] || 0, v[k]); } if (x.step === "tick") { if (last && x.at < last.at) again++; last = x; return; } if (x.step === "reload") last = null; m[x.step] = x; if (x.step === "reload") console.log(`   ${p.as} ${id}：第一次出現「${x.nofile}」，重新整理一次。${x.errs.join("；") || "沒有記到錯誤"}`); else if (x.step === "bg") console.log(`   ${p.as} ${id}：背景圖 ${x.bg0.all} 張，還沒到的：${x.bg0.miss.join("、") || "沒有"}`); else if (x.step !== "back") { if (x.bg) console.log(`   ${p.as} ${id}：多等 5 秒，還沒到的：${x.bg.miss.join("、") || "沒有"}`); if (id !== WARM) photo(id + ({ down: "_捲到底", later: "_多等5秒" }[x.step] || "")); } else end(true); } };
          try {
            const [scr, opt] = (id === WARM ? ids[0] : id).split("+"), via = opt === "先賭場", more = via ? `&v=casino&to=${scr}` : opt === "不準備" ? "&v=nowarm" : "";
            const open = () => sh("xcrun", ["simctl", "openurl", p.udid, `${R.url}/?iphone=${n}${more}${turn > 1 && id === ids[0] && ids.indexOf(id) === ids.lastIndexOf(id) ? "&later=1" : ""}#${encodeURIComponent(via ? "casino" : scr).replace(/%3A/g, ":")}`], 3);
            // 剛開機的模擬器很忙，開網址會逾時：等一下再試，最多三次（12-25 小手機前三個廳都沒開起來）
            // 先把 Safari 整個關掉：開網址每次都是新分頁，舊的還在跑，會跟這次搶顯示卡（12-25 開到第五次時，有七個網頁程式一起沒回應）
            try { sh("xcrun", ["simctl", "terminate", p.udid, "com.apple.mobilesafari"], 1); } catch (e) { /* 本來就沒開 */ } await sleep(1500);
            for (let k = 1; ; k++) { try { open(); break; } catch (e) { if (k === 3 || !/timed out/i.test(e.message)) throw e; console.log(`   ${p.as} ${id}：開網址逾時，等 30 秒再試（第 ${k} 次）`); await sleep(30000); } }
            const ok = await Promise.race([done, sleep(240000).then(() => false)]); want = null;
            if (!ok) { photo(id + "_沒回報"); throw new Error("四分鐘還沒量完（量到：" + (Object.keys(m).join("、") || "沒有") + `）；網頁自己重開 ${again} 次；最後壹次回報：${last ? `開了 ${last.at} 秒，畫布 ${last.cv} 張，畫面${last.screen ? "有" : "沒有"}` : "沒有"}`); }
            if (id === WARM) { for (const l of syslog(p.udid, from).filter(l => /unresponsive/i.test(l)).slice(0, 2)) console.log(`   ${p.as} 先空開的那次：系統紀錄 ${l}\n     網頁做過的：${walk.join("；")}`); continue; }
            const r = { ...m.open, side: Math.abs(m.down.x), back: Math.round(m.back.y) }, b = [...new Set([...judge(r), ...judge({ ...m.down, side: 0, back: 0 }).map(t => "捲到底，" + t), ...(m.back.errs || []).map(e => "程式出錯：" + e)])]; bad += b.length; state = "量完了"; oddOne = b.length > 0;
            console.log(`${b.length ? "✗" : "✓"} ${p.as} ${id}：看得到 ${Math.round(r.vw)}×${Math.round(r.vh)}（螢幕高 ${r.sh}），下面那排 ${r.bar ? Math.round(r.bar.top) + "～" + Math.round(r.bar.bottom) : "沒有"}，整頁能捲 ${Math.round(r.long)}，等圖 ${Math.round((r.late || 0) / 100) / 10} 秒，立體 ${r.gl || "開不了"}，畫布 ${r.canvas} 張（${sec()} 秒）${b.map(t => "\n   " + t).join("")}`);
            if (again) { bad++; console.log(`✗ ${p.as} ${id}：網頁自己重開 ${again} 次（Safari 當掉會重新載入）`); }
          } catch (e) { bad++; console.log(`✗ ${p.as} ${id}：${e.message}`); }
          if (glx && glx.lost) { bad++; console.log(`✗ ${p.as} ${id}：立體畫面掉了 ${glx.lost} 次（${glx.at.join("、")}），開過 ${glx.made} 張；掉的那壹刻：${glx.when}${card ? `，畫面上寫「${card}」` : ""}`); }
          { const c = tally[p.as + " " + id] = tally[p.as + " " + id] || { n: 0, down: 0, again: 0, lost: 0, odd: 0 }; if (id !== WARM) { c.n++; if (state !== "量完了") c.down++; else if (state === "量完了" && oddOne) c.odd++; if (again) c.again++; if (glx && glx.lost) c.lost++; } }
          if (id !== WARM && glx) console.log(`   ${p.as} ${id}：最後的畫布 ${glx.all}`);
          if (id !== WARM) { console.log(`   ${p.as} ${id}：記憶體最多，顯示卡那支 ${peak.GPU || "？"} MB、網頁那支 ${peak.WebContent || "？"} MB`); (tally[p.as + " " + id].gpu = tally[p.as + " " + id].gpu || []).push(`${peak.GPU || "？"}${glx && glx.lost ? "（掉了）" : ""}`); }
          if (id !== WARM && (state !== "量完了" || oddOne || (glx && glx.lost))) console.log(`   ${p.as} ${id}：網頁做過的 ${walk.join("；")}`);
          if (state !== "量完了" || oddOne || (glx && glx.lost)) for (const l of syslog(p.udid, from)) console.log(`   ${p.as} ${id}：系統紀錄 ${l}`);
          for (const l of crashes()) console.log(`   ${p.as} ${id}：當機紀錄 ${l}`);
        }
      } catch (e) { bad++; console.log(`✗ ${p.as}（${p.name}）：${e.message}`); }
      try { sh("xcrun", ["simctl", "shutdown", p.udid]); } catch (e) { console.log("⚠ 模擬器沒關好：" + e.message); }
    }
  } finally { R.close(); }
  for (const [k, c] of Object.entries(tally)) if (c.n) console.log(`合計 ${k}：開 ${c.n} 次，沒量完 ${c.down}、網頁自己重開 ${c.again}、立體畫面掉了 ${c.lost}（還沒量完就停的也算）、有量完但畫面不對 ${c.odd}；顯示卡那支每次最多 ${c.gpu.join("、")} MB`);
  console.log(`${bad ? `✗ ${bad} 件要看` : "✓ 都過了"}（${sec()} 秒）`);
  return bad ? 1 : 0;
}
module.exports = { SCREENS, PHONES, pick, judge, relay };
if (require.main === module) main(process.argv.slice(2)).then(c => process.exit(c), e => { console.error("✗ " + e.message); process.exit(1); });
