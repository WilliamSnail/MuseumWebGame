// 離開地下的立體棋盤會不會卡住（12-28）：反覆進出，一不回應就記下哪支程序在忙、停在哪裡。
// 用法：node tools/dev/board_leave.cjs [--mode nav|app|check] [--n 20] [--url http://localhost:5173] [--screen crate:board] [--igpu]
//   nav：跟版面檢查一樣，每次都換網頁（手機、電腦尺寸輪流）。app：同一頁裡在大廳和棋盤之間來回，跟玩家一樣；順便看記憶體有沒有一直漲
//   check：照版面檢查的順序量一串畫面（--screens a,b,c），每個畫面 --sizes 各一次，重複 n 輪
//   --igpu：在 Homelab-testbed 上用內顯畫（不加就是用處理器畫，看開頭印的顯示卡名字）
const fs = require("fs"), path = require("path"), os = require("os"), U = require("../check/ui_check.cjs");
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; }, sleep = ms => new Promise(r => setTimeout(r, ms));
const MODE = arg("mode", "nav"), N = +arg("n", 20), SCREEN = arg("screen", "crate:board"), LATE = +arg("late", 20) * 1000;
const within = (p, ms) => { let t; return Promise.race([p.then(v => ({ v }), e => ({ e: e.message })), new Promise(r => { t = setTimeout(() => r({ late: true }), ms); })]).finally(() => clearTimeout(t)); };

async function link(url) { // 另外接一條線，跟量的那條不相干
  const ws = new WebSocket(url), wait = new Map(); let id = 0; await new Promise((r, no) => { ws.addEventListener("open", r, { once: true }); ws.addEventListener("error", no, { once: true }); });
  const heard = []; ws.addEventListener("message", m => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { wait.get(d.id)(d); wait.delete(d.id); } else heard.push(d); });
  return { heard, close: () => ws.close(), send: (method, params = {}, sessionId) => new Promise(r => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); }) };
}
const portOf = B => fs.readFileSync(path.join(B.prof, "DevToolsActivePort"), "utf8").split("\n");
async function procs(L) { const r = await within(L.send("SystemInfo.getProcessInfo"), 5000); return r.v ? r.v.result.processInfo : []; }
const threads = pid => { try { return fs.readdirSync(`/proc/${pid}/task`).map(t => { const s = fs.readFileSync(`/proc/${pid}/task/${t}/stat`, "utf8").split(") ")[1].split(" "); let w = ""; try { w = fs.readFileSync(`/proc/${pid}/task/${t}/wchan`, "utf8"); } catch (e) { /* 看不到 */ } return { name: fs.readFileSync(`/proc/${pid}/task/${t}/comm`, "utf8").trim(), t, state: s[0], cpu: +s[11] + +s[12], w }; }); } catch (e) { return []; } };
const mem = pid => { try { return Math.round(+/VmRSS:\s+(\d+)/.exec(fs.readFileSync(`/proc/${pid}/status`, "utf8"))[1] / 1024); } catch (e) { return null; } };

async function autopsy(B, at) { // 卡住的現場
  console.log(`\n✗ 卡住：${at}；還在等的指令：${B.pending()}`); const [port, tail] = portOf(B), L = await link(`ws://127.0.0.1:${port}${tail}`);
  const a = await procs(L), ta = new Map(a.map(p => [p.id, threads(p.id)])); await sleep(4000); const b = await procs(L); console.log(`瀏覽器本身${b.length ? "還會回" : "也不回"}`);
  for (const p of b) { const o = a.find(x => x.id === p.id) || { cpuTime: 0 }, was = new Map((ta.get(p.id) || []).map(x => [x.t, x.cpu])); console.log(`  ${p.type} ${p.id}：4 秒用了 ${(p.cpuTime - o.cpuTime).toFixed(2)} 秒 CPU，記憶體 ${mem(p.id)} MB`);
    if (/renderer|GPU/i.test(p.type)) for (const x of threads(p.id)) { const d = x.cpu - (was.get(x.t) || 0); if (d > 5 || x.state !== "S" || /Main|CrGpu|Compositor|VizCompositor|^chrome|Viz/.test(x.name)) console.log(`      ${x.name}(${x.t}) ${x.state} CPU+${d} 停在 ${x.w}`); } }
  const all = await within(L.send("Target.getTargets"), 5000), page = all.v && all.v.result.targetInfos.find(t => t.type === "page" && /localhost|about:blank/.test(t.url)); console.log("  那一頁：" + (page ? page.url.slice(0, 90) : "找不到"));
  const on = page && await within(L.send("Target.attachToTarget", { targetId: page.targetId, flatten: true }), 5000); if (on && on.late) console.log("  那一頁接不上去");
  if (on && on.v && on.v.result) { const id = on.v.result.sessionId, e = await within(L.send("Runtime.evaluate", { expression: "location.href+' '+document.readyState", returnByValue: true }, id), 5000); console.log("  那一頁的主執行緒：" + (e.late ? "不回" : JSON.stringify(e.v.result && e.v.result.result.value)));
    L.send("Debugger.enable", {}, id); L.send("Debugger.pause", {}, id); await sleep(3000); const hit = L.heard.find(d => d.method === "Debugger.paused"); console.log("  程式停在：" + (hit ? hit.params.callFrames.slice(0, 12).map(f => `${f.functionName || "?"} ${f.url.split("/").pop().split("?")[0]}:${f.location.lineNumber + 1}`).join(" ← ") : "沒有在跑程式，或停不下來")); await within(L.send("Debugger.resume", {}, id), 2000); await within(L.send("Debugger.disable", {}, id), 2000); L.send("Target.detachFromTarget", { sessionId: id }); }
  const t = await within(L.send("Target.createTarget", { url: "about:blank" }), 8000); console.log("  開新分頁：" + (t.late ? "不回" : "可以"));
  if (t.v) { const s = (await L.send("Target.attachToTarget", { targetId: t.v.result.targetId, flatten: true })).result.sessionId, g = await within(L.send("Runtime.evaluate", { expression: "(()=>{const t=performance.now(),g=document.createElement('canvas').getContext('webgl2');if(!g)return '沒有 webgl';g.clear(16384);g.finish();const d=new Uint8Array(4);g.readPixels(0,0,1,1,6408,5121,d);return 'webgl 可以，'+Math.round(performance.now()-t)+' 毫秒'})()", returnByValue: true }, s), 10000); console.log("  新分頁的顯示卡：" + (g.late ? "不回" : g.v.result.result.value)); }
  const log = B.log; if (fs.existsSync(log)) console.log("  瀏覽器紀錄最後幾行：\n" + fs.readFileSync(log, "utf8").trim().split("\n").slice(-12).map(l => "    " + l.slice(0, 260)).join("\n"));
  const more = await within(B.again, 30000); console.log("  再等 30 秒：" + (more.late ? "還是沒回" : "回了")); L.close();
}

(async () => {
  const srv = arg("url") ? { url: arg("url") } : await U.startServer(await U.freePort()), logDir = fs.mkdtempSync(path.join(os.tmpdir(), "leave_")), log = path.join(logDir, "c.log");
  const open = async () => { const B = await U.openBrowser(false, ["--enable-logging", "--log-level=1", "--log-file=" + log, ...(process.argv.includes("--igpu") ? ["--use-angle=gl-egl", "--ignore-gpu-blocklist"] : [])]); Object.defineProperty(B, "log", { value: log }); return B; }; let B = await open(), bad = 0;
  const step = async (name, p, ms = LATE) => { B.again = p; const t = Date.now(), r = await within(p, ms); if (r.late) { bad++; await autopsy(B, name); B.close(); B = await open(); return null; } if (r.e) throw new Error(name + "：" + r.e); return { ms: Date.now() - t, v: r.v }; };
  try {
    const gpu = await (async () => { const [port, tail] = portOf(B), L = await link(`ws://127.0.0.1:${port}${tail}`), i = (await L.send("SystemInfo.getInfo")).result; L.close(); return i.gpu.auxAttributes && i.gpu.auxAttributes.glRenderer; })(); console.log("顯示卡：" + gpu);
    if (MODE === "nav") for (let i = 0; i < N; i++) {
      const s = i % 2 ? { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false } : { width: 375, height: 667, deviceScaleFactor: 2, mobile: true };
      if (!await step(`第 ${i} 次換尺寸`, B.send("Emulation.setDeviceMetricsOverride", s).then(() => B.send("Emulation.setTouchEmulationEnabled", { enabled: s.mobile, maxTouchPoints: s.mobile ? 5 : 0 })))) continue;
      const a = await step(`第 ${i} 次離開（換到空白頁）`, B.send("Page.navigate", { url: "about:blank" })); if (!a) continue; await sleep(150);
      if (!await step(`第 ${i} 次開棋盤`, B.send("Page.navigate", { url: `${srv.url}/?uichk=${Date.now()}&taskbar#${encodeURIComponent(SCREEN)}` }))) continue; await sleep(3500);
      let ok = false; for (let k = 0; k < 40 && !ok; k++) { const r = await step(`第 ${i} 次等畫面`, B.evaluate("document.documentElement.dataset.drawn === '1' && !!window.__board")); if (!r) break; ok = r.v; if (!ok) await sleep(500); }
      await sleep(900); console.log(`${i} ${s.width}：離開 ${a.ms} 毫秒，棋盤${ok ? "開了" : "沒開"}`);
    } else if (MODE === "check") {
      const list = arg("screens", SCREEN).split(","), sizes = arg("sizes", "phone,desktop").split(","); for (let i = 0; i < N; i++) { const t0 = Date.now(); for (const id of list) for (const size of sizes) {
        const z = U.SIZES[size], c = U.SCREENS.find(x => x.id === id) || { id }, tag = `第 ${i} 輪 ${id}@${size}`, slow = { ms: 90000 };
        if (!await step(tag + " 換尺寸", B.send("Emulation.setDeviceMetricsOverride", { width: z.w, height: z.h, deviceScaleFactor: z.dpr, mobile: z.mobile }).then(() => B.send("Emulation.setTouchEmulationEnabled", { enabled: z.mobile, maxTouchPoints: z.mobile ? 5 : 0 })))) continue;
        if (!await step(tag + " 開畫面", U.openDrawn(B, `${srv.url}/?uichk=${Date.now()}&taskbar${c.q ? "&" + c.q : ""}#${encodeURIComponent(id)}`, 3500), slow.ms)) continue;
        await step(tag + " 量", B.evaluate(`document.body.classList.add('orient-skip');window.__W=${z.w};window.__H=${z.h};window.__TAP=false;window.__TAP_MIN=${U.TAP_MIN};window.__TABS=true;window.__HEAD=${!!z.mobile};window.__HEAD_MAX=1;window.__TALL=false;window.__TALL_MAX=${U.TALL_MAX};window.__TALL_MAIN=${U.TALL_MAIN};`).then(() => sleep(400)).then(() => B.evaluate(U.MEASURE)), slow.ms);
      } console.log(`第 ${i} 輪：${list.length * sizes.length} 格，${Math.round((Date.now() - t0) / 1000)} 秒`); }
    } else {
      await B.send("Page.navigate", { url: `${srv.url}/?mock#lobby` }); await sleep(6000);
      await B.evaluate("window.__gap=0;(()=>{let l=performance.now();const f=()=>{const n=performance.now();window.__gap=Math.max(window.__gap,n-l);l=n;requestAnimationFrame(f)};f()})()");
      for (let i = 0; i < N; i++) {
        const into = await step(`第 ${i} 次進棋盤`, B.evaluate("(async()=>{window.__gap=0;const C=await import('/src/core/ui_core.js'),D=await import('/src/core/ui_dom.js');window.__board=null;D.UI.crateShow='board';C.go('crate',{},{action:false});for(let k=0;k<75&&(!window.__board||window.__board.busy);k++)await new Promise(r=>setTimeout(r,200));const ok=!!window.__board;await new Promise(r=>setTimeout(r,1500));const g=window.__gap;window.__gap=0;return{ok,gap:Math.round(g)}})()")); if (!into) break;
        const away = await step(`第 ${i} 次離開棋盤`, B.evaluate("(async()=>{const C=await import('/src/core/ui_core.js'),S=await import('/src/fx/gl_stage.js');C.go('lobby',{},{action:false});await new Promise(r=>setTimeout(r,1500));const st=S.stage(),f=st.frames;await new Promise(r=>setTimeout(r,500));const m=st.ren.info.memory;return{gap:Math.round(window.__gap),moving:st.frames-f,view:!!st.view,geo:m.geometries,tex:m.textures,prog:st.ren.info.programs.length,canvas:document.querySelectorAll('canvas').length}})()")); if (!away) break;
        await B.send("HeapProfiler.collectGarbage"); const heap = (await B.send("Runtime.getHeapUsage")).result.usedSize / 1048576;
        console.log(`${i} 進：${into.v.ok ? "開了" : "沒開"}、最長停頓 ${into.v.gap}；離開：最長停頓 ${away.v.gap}、還在畫 ${away.v.moving}、形狀 ${away.v.geo}、貼圖 ${away.v.tex}、著色器 ${away.v.prog}、畫布 ${away.v.canvas}、記憶體 ${heap.toFixed(1)} MB`);
      }
    }
    console.log(bad ? `✗ 卡住 ${bad} 次` : "✓ 都沒有卡住");
  } finally { B.close(); if (srv.proc) srv.proc.kill(); }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log("✗ " + e.message); process.exit(2); });
