// 瀏覽器卡住的現場（12-28 從 board_leave.cjs 開始，01-01 拆出來給別的檢查用）：等太久就印哪支程序在忙、程式停在哪一行、別的分頁還能不能用。
//   within(p, 毫秒)  等到就回 { v } 或 { e }，等不到回 { late: true }
//   autopsy(B, 哪一步)  印現場。B 是 ui_check.cjs 的 openBrowser；B.log 是瀏覽器紀錄檔、B.again 是還在等的那件（都可以沒有）
"use strict";
const fs = require("fs"), path = require("path"), sleep = ms => new Promise(r => setTimeout(r, ms));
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
  const log = B.log; if (log && fs.existsSync(log)) console.log("  瀏覽器紀錄最後幾行：\n" + fs.readFileSync(log, "utf8").trim().split("\n").slice(-12).map(l => "    " + l.slice(0, 260)).join("\n"));
  const more = await within(B.again || new Promise(() => {}), 30000); console.log("  再等 30 秒：" + (more.late ? "還是沒回" : "回了")); L.close();
}

module.exports = { within, link, portOf, autopsy };
