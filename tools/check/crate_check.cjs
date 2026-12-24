// 地下重造（決定 0207）的畫面檢查：真的開瀏覽器走壹遍，量規劃第五節「效能先評估再放」那張表，順便照圖。
//   先開網頁（npm run dev -- --port 5488），再跑：
//   node tools/check/crate_check.cjs [--port 5488] [--size 375x740] [--out 資料夾] [--fast 不量進出十次] [--js "走完以後再跑的程式"]
// 直接跑會排隊（heavy.cjs）
// 量：停著重畫幾次、壹次重畫叫幾次顯示卡、進出十次以後的形狀和貼圖、慢 4 倍時走路每秒幾格、壹格多大、最小的按鈕、有沒有出錯。
// 用的是電腦的顯示卡，不是手機：熱不熱、順不順最後還是要真手機試。
const fs = require("fs"), path = require("path"), os = require("os");
const { cdpClose, cdpPage, guardBrowser, spawn } = require("../dev/child.cjs");
const args = process.argv.slice(2), val = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; }, sleep = ms => new Promise(r => setTimeout(r, ms));
// 氣氛（水在流）只在有人玩的時候每秒 24 格，停手 8 秒就停（gl_kit.js 的 LIVE_SEC、LIVE_FPS）
// 字和底色的對比（WCAG，正在淡出的數字和畫在銅把手圖上的字量不到，跳過）：壹般的字 4.5、大字（18.7px 粗體或 24px 以上）3。底是圖或半透明的，用疊起來的顏色算
const CONTRAST = `(()=>{const P=c=>{const m=(c.match(/[\\d.]+/g)||[]).map(Number);return{r:m[0]||0,g:m[1]||0,b:m[2]||0,a:m.length>3?m[3]:1}},L=c=>{const f=v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4};return .2126*f(c.r)+.7152*f(c.g)+.0722*f(c.b)},over=(a,b)=>({r:a.r*a.a+b.r*(1-a.a),g:a.g*a.a+b.g*(1-a.a),b:a.b*a.a+b.b*(1-a.a),a:1});const out=[];for(const e of document.querySelectorAll('.crate *:not(.crate-pop):not(.crate-pick-tabs *)')){if(!e.offsetParent||![...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))continue;const cs=getComputedStyle(e);let stack=[],op=1;for(let x=e;x&&x!==document.documentElement;x=x.parentElement){const s=getComputedStyle(x);op*=+s.opacity;const g=s.backgroundImage.match(/rgba?\\([^)]*\\)/);let b=g&&/gradient/.test(s.backgroundImage)?P(g[0]):P(s.backgroundColor);if(b.a>0)stack.push(b);if(b.a>=1)break}let bg={r:15,g:11,b:14,a:1};for(const b of stack.reverse())bg=over(b,bg);const fg=P(cs.color);fg.a*=op;const f=over(fg,bg),a=L(f),b=L(bg),r=(Math.max(a,b)+.05)/(Math.min(a,b)+.05),px=parseFloat(cs.fontSize),big=px>=24||(px>=18.7&&+cs.fontWeight>=600);if(r<(big?3:4.5))out.push(e.className+'「'+e.textContent.trim().slice(0,8)+'」'+r.toFixed(1))}return JSON.stringify([...new Set(out)])})()`;
const LIMIT = { idle: 0, calls: 200, grow: 1.2, fps: 30, button: 44, shade: 1.5, mark: 3 };
const cands = ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Microsoft/Edge/Application/msedge.exe", "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/google-chrome", "/usr/bin/chromium"];

async function open(url, W, H) {
  const exe = cands.find(c => fs.existsSync(c)); if (!exe) throw new Error("找不到 Edge 或 Chrome");
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), "crate_")), br = spawn(exe, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${prof}`, "--mute-audio", "--no-first-run", "--hide-scrollbars", "--enable-unsafe-swiftshader", "about:blank"], { stdio: "ignore" }), kill = guardBrowser(prof, br);
  const page = await cdpPage(prof); if (!page) { kill(); throw new Error("測試瀏覽器 40 秒還沒開起來（電腦太忙？先看 npm run who）"); }
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise(r => ws.addEventListener("open", r, { once: true }));
  let id = 0; const wait = new Map(), errs = [], hooks = new Map(), on = (m, f) => { hooks.set(m, f); }; ws.addEventListener("message", m => { const d = JSON.parse(m.data); if (d.method && hooks.has(d.method)) hooks.get(d.method)(d.params); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } else if (/chrome-extension:/.test(m.data) && /exceptionThrown|consoleAPICalled/.test(d.method)) return; else if (d.method === "Runtime.exceptionThrown") errs.push((d.params.exceptionDetails.exception || {}).description || d.params.exceptionDetails.text); else if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errs.push(d.params.args.map(a => a.value || a.description || "").join(" ")); });
  const send = (method, params = {}) => new Promise(r => { id++; wait.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const run = async code => { const r = await send("Runtime.evaluate", { expression: code, awaitPromise: true, returnByValue: true }), x = r.result && r.result.exceptionDetails; if (x) errs.push("檢查的程式：" + ((x.exception || {}).description || x.text)); return !x && r.result && r.result.result ? r.result.result.value : undefined; };
  await send("Runtime.enable"); await send("Page.enable"); await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: W < 900 ? 2 : 1, mobile: W < 900 }); if (W < 900) await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: "performance.setResourceTimingBufferSize(3000)" }); // 檢查用載入紀錄找模組的網址，瀏覽器只留前 250 筆，後面的檔會找不到（12-24 地下多人「給道具」沒走到）
  await send("Page.navigate", { url });
  const until = async (code, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await run(code)) return true; await sleep(120); } return false; };
  return { run, send, on, until, errs, shot: async f => { fs.writeFileSync(f, Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64")); console.log("　圖 " + f); }, close() { cdpClose(ws); kill(); } };
}
// 小房間、試煉的卡片（crate_room.js）：選第 n 項（0 是第一項；沒那麼多項、或寫 -1，就選最後一項），骰子和說明一路按完，等到「回到地面」能按。
// 回 { ok 走到底了沒, pick 選了哪一項（只是陪著的沒得選，空的）, text 卡片最後的字 }。「回到地面」不在這裡按：多人的要大家都好了再一起走
async function roomCard(b, n = -1, tries = 12) {
  const pick = await b.run(`(()=>{const l=[...document.querySelectorAll('.crate-room .crate-choice')],c=l[${n}<0?l.length-1:Math.min(${n},l.length-1)];if(!c)return '';const t=c.querySelector('b').textContent;c.click();return t})()`); let ok = false;
  for (let k = 0; k < tries && !ok; k++) { await sleep(1300); ok = await b.run("(()=>{const g=document.querySelector('.crate-room .crate-go');if(g&&!g.disabled)return true;const x=[...document.querySelectorAll('button')].filter(e=>/擲骰|知道了|繼續/.test(e.innerText)&&!e.closest('.crate-room')).pop();if(x)x.click();return false})()"); }
  return { ok: !!ok, pick, text: await b.run("(document.querySelector('.crate-room')||{innerText:'沒有卡片'}).innerText.split('\\n').filter(Boolean).join('／')") };
}
module.exports = { open, sleep, CONTRAST, roomCard };
async function main() {
  { const h = require("../dev/heavy.cjs"); h.low(); h.waitTurn("地下畫面檢查"); }
  const [W, H] = val("--size", "375x740").split("x").map(Number), url = `http://localhost:${val("--port", "5488")}/?x=1#crate`, out = path.resolve(val("--out", path.join(os.tmpdir(), "crate_check"))); fs.mkdirSync(out, { recursive: true });
  const B = await open(url, W, H), bad = [], tag = `${W}x${H}`, say = (name, v, ok, unit = "") => { console.log(`${ok ? "✓" : "✗"} ${name}：${v}${unit}`); if (!ok) bad.push(name); }, info = () => B.run("(()=>{const i=(window.__crate||{}).st||(window.__board||{}).st;return JSON.stringify({f:i.frames,c:i.calls,g:i.ren.info.memory.geometries,t:i.ren.info.memory.textures})})()").then(JSON.parse);
  try {
    if (!(await B.until("window.__crate && !__crate.busy", 25000))) { console.log("✗ 木箱沒打開"); console.log(B.errs.slice(0, 5).join("\n")); process.exitCode = 1; return; }
    await B.run("document.body.classList.add('orient-skip')"); await sleep(400); let a = await info(); await sleep(1500); let b = await info(); say("木箱停著重畫", b.f - a.f, b.f - a.f <= LIMIT.idle, " 次"); say("木箱壹次重畫", b.c, b.c <= LIMIT.calls, " 次呼叫"); await B.shot(path.join(out, `木箱_${tag}.png`));
    // 號碼機（crate_npc.js）：點得到、夠大、開得出他的卡
    const npc = JSON.parse(await B.run("(async()=>{const e=document.querySelector('.crate-npc');if(!e)return '[0,0,0]';const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2),hit=!!(t&&t.closest('.crate-npc'));e.click();await new Promise(k=>setTimeout(k,400));const c=document.querySelector('.gv-open'),b=c&&[...c.querySelectorAll('button')].pop();if(b)b.click();return JSON.stringify([Math.round(Math.min(r.width,r.height)),hit?1:0,c?1:0])})()") || "[0,0,0]"); say("號碼機點得開（最窄 px、點到、開卡）", npc.join("、"), npc[0] >= LIMIT.button && !!npc[1] && !!npc[2]);
    // 畫出來的東西看不看得到（網頁的字以外的）：量畫面上那壹塊的明暗差幾倍。美術 12-22 抓到紅格跟亮地板只差 1.01 倍，光靠字的檢查量不到
    const dark = JSON.parse(await B.run("JSON.stringify((()=>{const v=__crate.view,st=__crate.st;return __crate.floors.map((f,i)=>{const m=v.marks(i),a=st.lum(m.foe[0]-4,m.foe[1]-5,8,10),w=st.lum(m.wall[0]-4,m.wall[1]-3,8,6);return [f.n,+((Math.max(a,w)+.004)/(Math.min(a,w)+.004)).toFixed(2)]})})())")); say("木箱每層黑影和牆的明暗", dark.map(d => `B${d[0]} ${d[1]}`).join("、") + " 倍", dark.every(d => d[1] >= LIMIT.shade));
    const enter = async () => { await B.run("window.__board=null;(l=>l.length&&l[l.length-1].click())([...document.querySelectorAll('.crate-place')]);document.querySelector('.crate-side .crate-go').click()"); /* 最後壹個是常設場景；前面的可能是劇情房間（卡片） */ return B.until("window.__board && !__board.busy && document.querySelector('.crate-scene')", 15000); };
    if (!(await enter())) { console.log("✗ 進不了場景"); console.log(B.errs.slice(0, 5).join("\n")); process.exitCode = 1; return; }
    await sleep(500); a = await info(); await sleep(2000); b = await info(); say("有人在玩時的氣氛（水、燈火）", Math.round((b.f - a.f) / 2), (b.f - a.f) / 2 <= 30, " 格／秒"); await sleep(9500); a = await info(); await sleep(1500); b = await info(); say("場景停手十秒後重畫", b.f - a.f, b.f - a.f <= LIMIT.idle, " 次"); say("場景壹次重畫", b.c, b.c <= LIMIT.calls, " 次呼叫"); await B.shot(path.join(out, `場景_${tag}.png`));
    const cell = JSON.parse(await B.run("JSON.stringify([__board.view.at(3,6),__board.view.at(4,6),__board.view.at(3,7)])")); console.log(`　壹格 ${Math.round(cell[1][0] - cell[0][0])}×${Math.round(cell[2][1] - cell[0][1])}px`);
    // 慢 4 倍：走路時每秒幾格。量三次取最好的：這台電腦同時在跑別的，會忽高忽低
    await B.send("Emulation.setCPUThrottlingRate", { rate: 4 }); let fps = 0; for (const y of [6, 7, 5]) fps = Math.max(fps, (await B.run(`(async()=>{const st=__board.st,f=st.frames,t=performance.now();await __board.act('you',{k:'walk',x:0,y:${y}});await __board.act('you',{k:'walk',x:5,y:${y}});return Math.round((st.frames-f)/((performance.now()-t)/1000))})()`)) || 0);
    await B.send("Emulation.setCPUThrottlingRate", { rate: 1 }); say("CPU 慢 4 倍時走路", fps, fps >= LIMIT.fps, " 格／秒");
    const small = JSON.parse(await B.run("JSON.stringify([...document.querySelectorAll('.crate button')].filter(b=>b.offsetParent&&b.offsetHeight).map(b=>[b.className,Math.min(b.offsetHeight,b.offsetWidth)]).sort((x,y)=>x[1]-y[1])[0]||[])")); say("最小的按鈕", small.join(" "), small[1] >= LIMIT.button, "px");
    // 字有沒有被框切掉、疊到隔壁（12-22 挑隊員那頁：列高被壓成最小值，字疊在壹起）
    const spill = JSON.parse(await B.run("JSON.stringify([...document.querySelectorAll('.crate button')].filter(b=>b.offsetParent&&(b.scrollHeight>b.clientHeight+3||b.scrollWidth>b.clientWidth+3)&&!/crate-act|crate-tag/.test(b.className)).map(b=>b.className.split(' ')[0]+'「'+b.textContent.slice(0,8)+'」'))")); say("按鈕裡放不下的字", spill.length ? spill.slice(0, 4).join("、") : "沒有", !spill.length);
    const cut = JSON.parse(await B.run("JSON.stringify([...document.querySelectorAll('.crate button,.crate-mate')].filter(b=>{const r=b.getBoundingClientRect();return r.width&&(r.right>innerWidth+1||r.bottom>innerHeight+1||r.left<-1||r.top<-1)}).map(b=>b.textContent.slice(0,12)))")); say("超出畫面的按鈕", cut.length ? cut.join("、") : "沒有", !cut.length);
    // 把怪物擺到燈下面、亮招，量紅格和旁邊的地板
    const mark = JSON.parse(await B.run("(async()=>JSON.stringify(await (async()=>{const rest=()=>new Promise(r=>setTimeout(r,350));const s=__board.s,u=i=>s.units.find(x=>x.id===i),y=u('you');const keep=JSON.stringify(s);s.mode='turn';s.round=1;s.units.forEach((x,i)=>{x.x=[6,6,6,6,3,0][i]??0;x.y=[6,0,1,2,2,0][i]??0});y.x=4;y.y=6;const b=s.units.find(x=>x.side==='foe');b.x=3;b.y=4;const out=[];for(const [n,san] of [[2,0],[0,2]]){b.intent=null;__board.s=s;await rest();const at=(x,yy)=>{const [a,c]=__board.view.at(x,yy),r=__board.st.canvas.getBoundingClientRect(),w=Math.abs(__board.view.at(x+1,yy)[0]-a);return __board.st.lum(a-r.left-w*.44,c-r.top-w*.3,w*.26,w*.18)};const f=at(3,5);b.intent={k:'topple',cells:[[0,1],[1,1],[-1,1]],n,san};__board.s=s;await rest();const h=at(3,5);out.push(+((Math.max(f,h)+.004)/(Math.min(f,h)+.004)).toFixed(2))}__board.s=JSON.parse(keep);return out})()))()")); // 換了狀態要等壹下再量，馬上量會量到上壹張 say("會被打的格子和亮地板的明暗", `紅 ${mark[0]}、紫 ${mark[1]} 倍`, mark.every(m => m >= LIMIT.mark));
    // 真的用滑鼠（手機用手指）按壹下「推」就要做。用程式叫 click() 量不到：滑鼠會先指到、先看結果（翊文 12-22：「電腦版的攻擊等等的要點兩下才會執行」）
    const spot = JSON.parse((await B.run(`(async()=>{const s=__board.s;window.__keep=JSON.stringify(s);s.mode='turn';s.round=1;const f=s.units.find(u=>u.side==='foe'),p=s.units.find(u=>u.kind==='pepe');s.units.filter(u=>u.side==='us').forEach((u,i)=>{u.x=i;u.y=7;u.moved=u.acted=u.bumped=false});f.x=3;f.y=4;p.x=3;p.y=5;s.high=s.high.map(()=>'0000000');__board.s=s;__board.pick(p.id);await new Promise(r=>setTimeout(r,500));const b=document.querySelector('.crate-act.k-push:not(.no)');if(!b)return 'null';const r=b.getBoundingClientRect();window.__pid=p.id;return JSON.stringify([r.left+r.width/2,r.top+r.height/2])})()`)) || "null");
    if (spot) {
      const [x, y] = spot, m = (type, o = {}) => B.send("Input.dispatchMouseEvent", Object.assign({ type, x, y, button: type === "mouseMoved" ? "none" : "left", clickCount: type === "mouseMoved" ? 0 : 1 }, o));
      if (W < 900) { await B.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] }); await sleep(60); await B.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] }); } else { await m("mouseMoved"); await sleep(300); await m("mousePressed"); await sleep(60); await m("mouseReleased"); }
      await sleep(400); const did = await B.run("__board.s.units.find(u=>u.id===__pid).acted"); await B.until("!__board.busy"); say("按壹下「推」就推了", did ? "有" : "沒有", !!did); await B.run("__board.s=JSON.parse(__keep)"); await sleep(300);
    } else say("按壹下「推」就推了", "找不到「推」", false);
    // 閃三下的提示正在變淡時會量錯：等會停的動畫跑完再量
    await B.run("Promise.race([Promise.allSettled(document.getAnimations().filter(a=>a.effect&&a.effect.getComputedTiming().iterations!==Infinity).map(a=>a.finished)),new Promise(r=>setTimeout(r,3000))]).then(()=>1)");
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
