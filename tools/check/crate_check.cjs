// 地下重造（決定 0207）的畫面檢查：真的開瀏覽器走壹遍，量規劃第五節「效能先評估再放」那張表，順便照圖。
//   先開網頁（npx vite --port 5488），再跑：
//   node tools/check/crate_check.cjs [--port 5488] [--size 375x740] [--out 資料夾] [--fast 不量進出十次] [--js "走完以後再跑的程式"]
// 量：停著重畫幾次、壹次重畫叫幾次顯示卡、進出十次以後的形狀和貼圖、慢 4 倍時走路每秒幾格、壹格多大、最小的按鈕、有沒有出錯。
// 用的是電腦的顯示卡，不是手機：熱不熱、順不順最後還是要真手機試。
const fs = require("fs"), path = require("path"), os = require("os");
const { cdpClose, guardBrowser, spawn } = require("../dev/child.cjs");
const args = process.argv.slice(2), val = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; }, sleep = ms => new Promise(r => setTimeout(r, ms));
// 氣氛（水在流）只在有人玩的時候每秒 24 格，停手 8 秒就停（gl_kit.js 的 LIVE_SEC、LIVE_FPS）
// 字和底色的對比（WCAG）：壹般的字 4.5、大字（18.7px 粗體或 24px 以上）3。底是圖或半透明的，用疊起來的顏色算
const CONTRAST = `(()=>{const P=c=>{const m=(c.match(/[\\d.]+/g)||[]).map(Number);return{r:m[0]||0,g:m[1]||0,b:m[2]||0,a:m.length>3?m[3]:1}},L=c=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(c.r)+.7152*f(c.g)+.0722*f(c.b)},over=(a,b)=>({r:a.r*a.a+b.r*(1-a.a),g:a.g*a.a+b.g*(1-a.a),b:a.b*a.a+b.b*(1-a.a),a:1});const out=[];for(const e of document.querySelectorAll('.crate *')){if(!e.offsetParent||![...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))continue;const cs=getComputedStyle(e);let stack=[],op=1;for(let x=e;x&&x!==document.documentElement;x=x.parentElement){const s=getComputedStyle(x);op*=+s.opacity;const g=s.backgroundImage.match(/rgba?\\([^)]*\\)/);let b=g&&/gradient/.test(s.backgroundImage)?P(g[0]):P(s.backgroundColor);if(b.a>0)stack.push(b);if(b.a>=1)break}let bg={r:15,g:11,b:14,a:1};for(const b of stack.reverse())bg=over(b,bg);const fg=P(cs.color);fg.a*=op;const f=over(fg,bg),a=L(f),b=L(bg),r=(Math.max(a,b)+.05)/(Math.min(a,b)+.05),px=parseFloat(cs.fontSize),big=px>=24||(px>=18.7&&+cs.fontWeight>=600);if(r<(big?3:4.5))out.push(e.className+'「'+e.textContent.trim().slice(0,8)+'」'+r.toFixed(1))}return JSON.stringify([...new Set(out)])})()`;
const LIMIT = { idle: 0, calls: 200, grow: 1.2, fps: 30, button: 44 };
const cands = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"];

async function open(url, W, H) {
  const exe = cands.find(c => fs.existsSync(c)); if (!exe) throw new Error("找不到 Edge 或 Chrome");
  const port = 9300 + Math.floor(Math.random() * 500), prof = fs.mkdtempSync(path.join(os.tmpdir(), "crate_")), br = spawn(exe, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, "--mute-audio", "--no-first-run", "--hide-scrollbars", "--enable-unsafe-swiftshader", "about:blank"], { stdio: "ignore" }), kill = guardBrowser(prof, br);
  let list = null; for (let i = 0; i < 50 && !list; i++) { await sleep(200); try { list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); } catch (e) { /* 還沒好 */ } }
  const ws = new WebSocket(list.find(t => t.type === "page").webSocketDebuggerUrl); await new Promise(r => ws.addEventListener("open", r, { once: true }));
  let id = 0; const wait = new Map(), errs = []; ws.addEventListener("message", m => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } else if (d.method === "Runtime.exceptionThrown") errs.push((d.params.exceptionDetails.exception || {}).description || d.params.exceptionDetails.text); else if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errs.push(d.params.args.map(a => a.value || a.description || "").join(" ")); });
  const send = (method, params = {}) => new Promise(r => { id++; wait.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const run = async code => { const r = await send("Runtime.evaluate", { expression: code, awaitPromise: true, returnByValue: true }), x = r.result && r.result.exceptionDetails; if (x) errs.push("檢查的程式：" + ((x.exception || {}).description || x.text)); return r.result && r.result.result ? r.result.result.value : undefined; };
  await send("Runtime.enable"); await send("Page.enable"); await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: W < 900 ? 2 : 1, mobile: W < 900 }); if (W < 900) await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await send("Page.navigate", { url });
  const until = async (code, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await run(code)) return true; await sleep(120); } return false; };
  return { run, send, until, errs, shot: async f => { fs.writeFileSync(f, Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64")); console.log("　圖 " + f); }, close() { cdpClose(ws); kill(); } };
}
module.exports = { open, sleep, CONTRAST };
async function main() {
  const [W, H] = val("--size", "375x740").split("x").map(Number), url = `http://localhost:${val("--port", "5488")}/?x=1#crate`, out = path.resolve(val("--out", path.join(os.tmpdir(), "crate_check"))); fs.mkdirSync(out, { recursive: true });
  const B = await open(url, W, H), bad = [], tag = `${W}x${H}`, say = (name, v, ok, unit = "") => { console.log(`${ok ? "✓" : "✗"} ${name}：${v}${unit}`); if (!ok) bad.push(name); }, info = () => B.run("(()=>{const i=(window.__crate||{}).st||(window.__board||{}).st;return JSON.stringify({f:i.frames,c:i.calls,g:i.ren.info.memory.geometries,t:i.ren.info.memory.textures})})()").then(JSON.parse);
  try {
    if (!(await B.until("window.__crate && !__crate.busy", 25000))) { console.log("✗ 木箱沒打開"); console.log(B.errs.slice(0, 5).join("\n")); process.exitCode = 1; return; }
    await B.run("document.body.classList.add('orient-skip')"); await sleep(400); let a = await info(); await sleep(1500); let b = await info(); say("木箱停著重畫", b.f - a.f, b.f - a.f <= LIMIT.idle, " 次"); say("木箱壹次重畫", b.c, b.c <= LIMIT.calls, " 次呼叫"); await B.shot(path.join(out, `木箱_${tag}.png`));
    const enter = async () => { await B.run("window.__board=null;document.querySelector('.crate-side .crate-go').click()"); return B.until("window.__board && !__board.busy && document.querySelector('.crate-scene')", 15000); };
    if (!(await enter())) { console.log("✗ 進不了場景"); console.log(B.errs.slice(0, 5).join("\n")); process.exitCode = 1; return; }
    await sleep(500); a = await info(); await sleep(2000); b = await info(); say("有人在玩時的氣氛（水、燈火）", Math.round((b.f - a.f) / 2), (b.f - a.f) / 2 <= 30, " 格／秒"); await sleep(9500); a = await info(); await sleep(1500); b = await info(); say("場景停手十秒後重畫", b.f - a.f, b.f - a.f <= LIMIT.idle, " 次"); say("場景壹次重畫", b.c, b.c <= LIMIT.calls, " 次呼叫"); await B.shot(path.join(out, `場景_${tag}.png`));
    const cell = JSON.parse(await B.run("JSON.stringify([__board.view.at(3,6),__board.view.at(4,6),__board.view.at(3,7)])")); console.log(`　壹格 ${Math.round(cell[1][0] - cell[0][0])}×${Math.round(cell[2][1] - cell[0][1])}px`);
    // 慢 4 倍：走路時每秒幾格
    await B.send("Emulation.setCPUThrottlingRate", { rate: 4 }); const fps = await B.run("(async()=>{const st=__board.st,f=st.frames,t=performance.now();await __board.act('you',{k:'walk',x:0,y:6});await __board.act('you',{k:'walk',x:6,y:6});return Math.round((st.frames-f)/((performance.now()-t)/1000))})()"); await B.send("Emulation.setCPUThrottlingRate", { rate: 1 }); say("CPU 慢 4 倍時走路", fps, fps >= LIMIT.fps, " 格／秒");
    const small = JSON.parse(await B.run("JSON.stringify([...document.querySelectorAll('.crate button')].filter(b=>b.offsetParent&&b.offsetHeight).map(b=>[b.className,Math.min(b.offsetHeight,b.offsetWidth)]).sort((x,y)=>x[1]-y[1])[0]||[])")); say("最小的按鈕", small.join(" "), small[1] >= LIMIT.button, "px");
    const cut = JSON.parse(await B.run("JSON.stringify([...document.querySelectorAll('.crate button,.crate-mate')].filter(b=>{const r=b.getBoundingClientRect();return r.width&&(r.right>innerWidth+1||r.bottom>innerHeight+1||r.left<-1||r.top<-1)}).map(b=>b.textContent.slice(0,12)))")); say("超出畫面的按鈕", cut.length ? cut.join("、") : "沒有", !cut.length);
    const dim = JSON.parse((await B.run(CONTRAST)) || "[]"); say("看不清楚的字", dim.length ? dim.slice(0, 6).join("、") : "沒有", !dim.length);
    for (const js of args.flatMap((x, i) => (x === "--js" ? [args[i + 1]] : []))) { await B.run(js); await sleep(700); } if (args.includes("--js")) await B.shot(path.join(out, `之後_${tag}.png`));
    if (!args.includes("--fast")) {
      const leave = async () => { await B.until("!__board.busy"); await B.run("window.__crate=null;document.querySelector('.crate-top .crate-back').click()"); await B.until("window.__crate && !__crate.busy && document.querySelector('.crate-home')"); };
      await leave(); await enter(); const m0 = await info(); for (let i = 0; i < 10; i++) { await leave(); await enter(); } const m1 = await info(); say("進出十次以後的形狀", `${m0.g} → ${m1.g}`, m1.g <= m0.g * LIMIT.grow); say("進出十次以後的貼圖", `${m0.t} → ${m1.t}`, m1.t <= m0.t * LIMIT.grow);
    }
    say("出錯", B.errs.length ? [...new Set(B.errs)].slice(0, 4).join("｜") : "沒有", !B.errs.length); console.log(bad.length ? `✗ ${bad.length} 項沒過：${bad.join("、")}` : "全部都過"); if (bad.length) process.exitCode = 1;
  } finally { B.close(); }
}
if (require.main === module) main().then(() => process.exit(process.exitCode || 0)).catch(e => { console.error("✗", e.message); process.exit(1); });
