// iPhone 的 Safari 看畫面（12-24）：GitHub 的 Mac 機器上開 iPhone 模擬器，開網址，網頁自己量好回報，再照整個螢幕（看得到 Safari 自己的工具列）。
// 不用 safaridriver：Intel 的 Mac 上它接不上模擬器的 Safari（12-24，等到逾時）。所以捲動是程式捲的，手指滑的感覺量不到。
// 只開帶 #畫面 的開發網址：不登入、不碰正式資料、沒有聲音。只能在 Mac 上跑，平常這樣叫（手動按，不跟著 PR 跑）：
//   npm run cloud -- iphone [--screens lobby,codex] [--photos 資料夾]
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
let gl = false; try { const g = document.createElement("canvas").getContext("webgl2"); if (g) { gl = true; const x = g.getExtension("WEBGL_debug_renderer_info"); gl = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)); } } catch (e) {}
return { drawn: !!document.querySelector("#room .screen, .crate, .m-door"), vw: innerWidth, vh: vv ? vv.height + vv.offsetTop : innerHeight, sh: screen.height, y: pg.scrollTop, x: pg.scrollLeft + (vv ? vv.offsetLeft : 0), long: pg.scrollHeight - pg.clientHeight, wide: Math.max(0, pg.scrollWidth - pg.clientWidth), bar, gl, canvas: [...document.querySelectorAll("canvas")].filter(vis).length, room: document.body.dataset.screen || "", need3d: /^#crate/.test(location.hash), nofile: ((document.querySelector("#nofile b") || {}).textContent || "") };`;
// 塞進網頁最前面：畫好了量一次、捲到底量一次、捲回來量一次。每次回報都等這邊照完相才繼續
const PAGE = `<script>(async () => { const Z = ms => new Promise(r => setTimeout(r, ms)), look = () => { ${LOOK} }, n = (/[?&]iphone=(\\d+)/.exec(location.search) || [])[1]; if (!n) return;
const errs = [], add = t => { if (errs.length < 6) errs.push(String(t).slice(0, 160)); };
addEventListener("error", e => { const q = e.target || {}; add(e.message || "沒載到 " + (q.src || q.href || q.tagName)); }, true); addEventListener("unhandledrejection", e => add("沒接住的錯誤：" + ((e.reason && e.reason.message) || e.reason)));
const say = (step, o) => fetch("/__said", { method: "POST", body: JSON.stringify(Object.assign({ n: +n, step, errs }, o)) });
const born = Date.now(); let alive = true; (async () => { while (alive) { await say("tick", { at: Math.round((Date.now() - born) / 1000), cv: document.querySelectorAll("canvas").length, screen: !!document.querySelector("#room .screen, .crate, .m-door") }).catch(() => {}); await Z(3000); } })(); // 網頁當掉就什麼都不剩，所以邊跑邊報做到哪
const again = /[?&]again=1/.test(location.search); // 「館門打不開」：像人壹樣按壹次重新整理，還是不行才回報
for (let k = 0; k < 180; k++) { await Z(500); let r = null; try { r = look(); } catch (e) {} if (!r) continue; if (r.nofile === "館門打不開" && !again) { await say("reload", r); location.search += "&again=1"; return; } if (r.drawn && r.room !== "title" && (!r.need3d || r.canvas)) break; }
const imgs = () => [...document.images].filter(e => { const q = e.getBoundingClientRect(); return q.width > 2 && q.bottom > 0 && q.top < innerHeight; }), wait = () => imgs().filter(e => !e.complete), t0 = Date.now(); // 看得到的圖都到了才照，最多等 20 秒
while (wait().length && Date.now() - t0 < 20000) await Z(300);
await Z(4000); await say("open", Object.assign(look(), { late: Date.now() - t0 - 4000, noimg: imgs().filter(e => !e.complete || !e.naturalWidth).map(e => (e.getAttribute("src") || "").split("/").pop()) }));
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
  const phones = pick(JSON.parse(sh("xcrun", ["simctl", "list", "devices", "available", "-j"]))), t0 = Date.now(), sec = () => Math.round((Date.now() - t0) / 1000); let bad = 0, turn = 0;
  if (phones.some(p => !p)) throw new Error("這台 Mac 沒有要的 iPhone 模擬器：改 iphone_shot.cjs 的 PHONES");
  // Safari 的網頁當掉時，Mac 會留紀錄：只印怎麼死的和死在哪幾層
  const DIR = path.join(require("os").homedir(), "Library/Logs/DiagnosticReports"), seen = new Set(), crashes = () => { let l = []; try { l = fs.readdirSync(DIR).filter(f => /WebContent|WebKit\.GPU|Safari|JetsamEvent/i.test(f) && !seen.has(f)); } catch (e) { return []; } return l.map(f => { seen.add(f); try { const t = fs.readFileSync(path.join(DIR, f), "utf8"), j = JSON.parse(t.slice(t.indexOf("\n") + 1)), th = (j.threads || []).find(x => x.triggered) || { frames: [] }; return `${f}：${JSON.stringify(j.exception || {}).slice(0, 200)} ${JSON.stringify(j.termination || {}).slice(0, 200)}｜${th.frames.slice(0, 10).map(x => x.symbol || "?").join(" < ").slice(0, 700)}`; } catch (e) { return f + "（讀不懂）"; } }); };
  crashes();
  let want = null; const R = await relay(base, m => { if (want && m.n === want.n) want.got(m); });
  try {
    for (const p of phones) {
      try {
        sh("xcrun", ["simctl", "bootstatus", p.udid, "-b"], 10); console.log(`${p.as}：${p.name}，iOS ${p.os}，開好了（${sec()} 秒）`);
        const photo = n => { let f; for (let k = 1; !f || (k < 9 && fs.existsSync(f)); k++) f = path.join(out, `${p.as}_${n.replace(/:/g, "-")}${k > 1 ? `_第${k}次` : ""}.jpg`); return sh("xcrun", ["simctl", "io", p.udid, "screenshot", "--type=jpeg", f]); };
        for (const id of [WARM, ...ids]) { // 第一次開 Safari 會跳它自己的提示，蓋住右下角；先空開一次，提示就不再出現，網頁也載過一次
          if (id === WARM) console.log(`   ${p.as}：先空開一次`);
          const n = ++turn, m = {}; let end, last = null, again = 0; const done = new Promise(ok => { end = ok; });
          want = { n, got: x => { if (x.step === "tick") { if (last && x.at < last.at) again++; last = x; return; } if (x.step === "reload") last = null; m[x.step] = x; if (x.step === "reload") console.log(`   ${p.as} ${id}：第一次出現「${x.nofile}」，重新整理一次。${x.errs.join("；") || "沒有記到錯誤"}`); else if (x.step === "bg") console.log(`   ${p.as} ${id}：背景圖 ${x.bg0.all} 張，還沒到的：${x.bg0.miss.join("、") || "沒有"}`); else if (x.step !== "back") { if (x.bg) console.log(`   ${p.as} ${id}：多等 5 秒，還沒到的：${x.bg.miss.join("、") || "沒有"}`); if (id !== WARM) photo(id + ({ down: "_捲到底", later: "_多等5秒" }[x.step] || "")); } else end(true); } };
          try {
            const open = () => sh("xcrun", ["simctl", "openurl", p.udid, `${R.url}/?iphone=${n}${turn > 1 && id === ids[0] && ids.indexOf(id) === ids.lastIndexOf(id) ? "&later=1" : ""}#${encodeURIComponent(id === WARM ? ids[0] : id).replace(/%3A/g, ":")}`], 3);
            // 剛開機的模擬器很忙，開網址會逾時：等一下再試，最多三次（12-25 小手機前三個廳都沒開起來）
            for (let k = 1; ; k++) { try { open(); break; } catch (e) { if (k === 3 || !/timed out/i.test(e.message)) throw e; console.log(`   ${p.as} ${id}：開網址逾時，等 30 秒再試（第 ${k} 次）`); await sleep(30000); } }
            const ok = await Promise.race([done, sleep(240000).then(() => false)]); want = null;
            if (!ok) { photo(id + "_沒回報"); throw new Error("四分鐘還沒量完（量到：" + (Object.keys(m).join("、") || "沒有") + `）；網頁自己重開 ${again} 次；最後壹次回報：${last ? `開了 ${last.at} 秒，畫布 ${last.cv} 張，畫面${last.screen ? "有" : "沒有"}` : "沒有"}`); }
            if (id === WARM) continue;
            const r = { ...m.open, side: Math.abs(m.down.x), back: Math.round(m.back.y) }, b = [...new Set([...judge(r), ...judge({ ...m.down, side: 0, back: 0 }).map(t => "捲到底，" + t), ...(m.back.errs || []).map(e => "程式出錯：" + e)])]; bad += b.length;
            console.log(`${b.length ? "✗" : "✓"} ${p.as} ${id}：看得到 ${Math.round(r.vw)}×${Math.round(r.vh)}（螢幕高 ${r.sh}），下面那排 ${r.bar ? Math.round(r.bar.top) + "～" + Math.round(r.bar.bottom) : "沒有"}，整頁能捲 ${Math.round(r.long)}，等圖 ${Math.round((r.late || 0) / 100) / 10} 秒，立體 ${r.gl || "開不了"}，畫布 ${r.canvas} 張（${sec()} 秒）${b.map(t => "\n   " + t).join("")}`);
            if (again) { bad++; console.log(`✗ ${p.as} ${id}：網頁自己重開 ${again} 次（Safari 當掉會重新載入）`); }
          } catch (e) { bad++; console.log(`✗ ${p.as} ${id}：${e.message}`); }
          for (const l of crashes()) console.log(`   ${p.as} ${id}：當機紀錄 ${l}`);
        }
      } catch (e) { bad++; console.log(`✗ ${p.as}（${p.name}）：${e.message}`); }
      try { sh("xcrun", ["simctl", "shutdown", p.udid]); } catch (e) { console.log("⚠ 模擬器沒關好：" + e.message); }
    }
  } finally { R.close(); }
  console.log(`${bad ? `✗ ${bad} 件要看` : "✓ 都過了"}（${sec()} 秒）`);
  return bad ? 1 : 0;
}
module.exports = { SCREENS, PHONES, pick, judge, relay };
if (require.main === module) main(process.argv.slice(2)).then(c => process.exit(c), e => { console.error("✗ " + e.message); process.exit(1); });
