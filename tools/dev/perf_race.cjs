// 量賽馬「卡一下」：從押到結算整場照時間走一次，記每一格隔多久、五隻走到哪，分出是掉幀還是在等伺服器。
// 用法：npm run dev 開著，node tools/dev/perf_race.cjs [--port 5173] [--lag 0.2,0.8,1.5,3] [--late 0] [--cpu 4] [--size 360x640] [--list]
//   --course 7x105 隨機賽道 7 號 105 格跑一整場（不看伺服器）
//   --why 加在 --course 後面：最久的幾格，那時候瀏覽器在忙什麼（樣式、排版、哪支函式）
//   --lag 伺服器回得多慢（秒，可以給好幾個）；--late 伺服器的鐘比這台慢幾毫秒；--list 每次掉幀、停住都列出來
const { openBrowser } = require("../check/ui_check.cjs");
const a = process.argv.slice(2), val = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; }, sleep = t => new Promise(r => setTimeout(r, t)), [W, H] = val("--size", "360x640").split("x").map(Number);
// 每一格記 [現在, 演到第幾秒, 五隻的位置]
const REC = `(() => { const R = window.__rec = []; new PerformanceObserver(l => l.getEntries().forEach(e => (window.__long = window.__long || []).push([e.startTime, e.duration]))).observe({ type: "longtask" }); const go = now => { const q = window.__race3d; if (q) { const p = q.peek(); R.push([now, p.t, ...p.at]); (window.__body = window.__body || []).push([now, p.step, p.t, ...p.body]); } requestAnimationFrame(go); }; requestAnimationFrame(go); })()`;
// 那幾格的時間裡，瀏覽器的工作各花多久、程式停在哪支函式最多。marks 是 performance.now()
async function why(B, ends) {
  const got = [], ev = m => { if (m.method === "Tracing.dataCollected") got.push(...m.params.value); };
  B.on(ev); B.send("Tracing.end"); for (let n = -1; n !== got.length || !n;) { n = got.length; await sleep(1500); }
  const base = got.find(e => e.name === "TimeStamp" && e.args.data.message === "race0"); if (!base) return console.log("　沒有錄到"); const t0 = base.ts - (await B.evaluate("window.__t0")) * 1000, mine = got.filter(e => e.pid === base.pid && e.tid === base.tid);
  const prof = got.filter(e => e.name === "ProfileChunk" && e.pid === base.pid), nodes = new Map(), hits = []; let clock = (got.find(e => e.name === "Profile" && e.pid === base.pid) || { args: { data: { startTime: 0 } } }).args.data.startTime;
  for (const c of prof) { const d = c.args.data; ((d.cpuProfile && d.cpuProfile.nodes) || []).forEach(n => nodes.set(n.id, n)); ((d.cpuProfile && d.cpuProfile.samples) || []).forEach((id, i) => { clock += d.timeDeltas[i]; hits.push([clock, id]); }); }
  for (const [T, end, ms] of ends) {
    const a = t0 + (end - ms) * 1000, z = t0 + end * 1000, work = {}, fn = {}; for (const e of mine) if (e.ph === "X" && e.dur > 1000 && e.ts < z && e.ts + e.dur > a) work[e.name] = (work[e.name] || 0) + (Math.min(z, e.ts + e.dur) - Math.max(a, e.ts)) / 1000;
    for (const [t, id] of hits) if (t > a && t < z) { const seen = new Set(); for (let n = nodes.get(id); n; n = nodes.get(n.parent)) { const c = n.callFrame, k = `${c.functionName || "?"}@${(c.url || "").split("/").pop().split("?")[0]}:${c.lineNumber}`; if (!seen.has(k)) { seen.add(k); fn[k] = (fn[k] || 0) + 1; } } }
    const top = (o, n, u) => Object.entries(o).sort((x, y) => y[1] - x[1]).slice(0, n).map(([k, v]) => `${k} ${v.toFixed(0)}${u}`).join("、"); console.log(`　第 ${T.toFixed(1)} 秒 ${ms.toFixed(0)} 毫秒：${top(work, 9, "")}\n　　${top(fn, 16, "次")}`);
  }
}
// --course 種子x格數：隨機賽道真的頁面跑一整場，報每一格隔多久、三角形、記憶體
async function course(id) {
  const [seed, len] = id.split("x"), B = await openBrowser(true); try {
    await B.send("Page.addScriptToEvaluateOnNewDocument", { source: `(() => { const R = window.__gap = []; let was = 0; const go = now => { const q = window.__race3d; if (q) { const p = q.peek(); if (p.t != null) { if (was) R.push([p.t, now - was, p.calls, p.tris, now]); was = now; } } requestAnimationFrame(go); }; requestAnimationFrame(go); })()` });
    await B.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: W < 700 ? 2 : 1, mobile: W < 700 }); await B.send("Emulation.setCPUThrottlingRate", { rate: +val("--cpu", 4) });
    await B.send("Page.navigate", { url: `http://localhost:${val("--port", 5173)}/?mock&race=run&seed=${seed}&len=${len}&track=0${val("--more", "")}#casino:賽馬` });
    if (a.includes("--why")) { await sleep(5000); await B.send("Tracing.start", { categories: "devtools.timeline,v8.execute,disabled-by-default-v8.cpu_profiler,disabled-by-default-devtools.timeline,gpu", transferMode: "ReportEvents" }); await B.evaluate("console.timeStamp('race0');window.__t0=performance.now();1"); }
    await sleep(+val("--sec", 80) * 1000);
    const { gap, mem, gl } = await B.evaluate("({ gap: window.__gap, mem: performance.memory && performance.memory.usedJSHeapSize / 1048576, gl: window.__race3d.peek().gl })"), run = gap.filter(g => g[0] > 0.3), all = run.map(g => g[1]).sort((x, y) => x - y), at = k => all[Math.min(all.length - 1, Math.floor(all.length * k))], long = run.filter(g => g[1] > 50).sort((x, y) => y[1] - x[1]);
    console.log(`${seed} 號 ${len} 格 ${W}×${H}（CPU 放慢 ${val("--cpu", 4)} 倍）：${run.length} 格，從第 ${run[0][0].toFixed(0)} 秒量到第 ${run[run.length - 1][0].toFixed(0)} 秒｜平均每秒 ${(1000 * all.length / all.reduce((x, y) => x + y, 0)).toFixed(0)} 格，中間值 ${at(0.5).toFixed(0)}、95% 在 ${at(0.95).toFixed(0)} 毫秒內，最久 ${at(1).toFixed(0)} 毫秒｜超過 50 毫秒的 ${long.length} 格：${long.slice(0, 6).map(g => `${g[0].toFixed(1)} 秒 ${g[1].toFixed(0)}`).join("、") || "沒有"}`);
    console.log(`　最多 ${Math.max(...run.map(g => g[2]))} 次繪製、${Math.max(...run.map(g => g[3]))} 個三角形；形狀 ${gl.geometries}、貼圖 ${gl.textures} 張；網頁記憶體 ${mem ? mem.toFixed(0) : "?"} MB`);
    if (a.includes("--why")) { const t0 = await B.evaluate("window.__t0"); await why(B, long.filter(g => g[4] - g[1] > t0).slice(0, +val("--top", 6)).map(g => [g[0], g[4], g[1]])); }
  } finally { B.close(); }
}
require("./heavy.cjs").waitTurn("量賽馬卡頓"); // 量效能的不調低優先，只排隊
(async () => {
  if (val("--course")) return course(val("--course"));
  for (const lag of val("--lag", "0.2,0.8,1.5,3").split(",").map(Number)) {
    const B = await openBrowser(true); try {
      await B.send("Page.addScriptToEvaluateOnNewDocument", { source: REC }); await B.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: W < 700 ? 2 : 1, mobile: W < 700 });
      await B.send("Emulation.setCPUThrottlingRate", { rate: +val("--cpu", 4) });
      await B.send("Page.navigate", { url: `http://localhost:${val("--port", 5173)}/?mock&race=flow&lag=${lag}&late=${val("--late", 0)}#casino:賽跑` }); await sleep(+val("--sec", 36) * 1000);
      const { rec, long } = await B.evaluate("({ rec: window.__rec, long: window.__long || [] })"), run = rec.filter((r, i) => i && r[1] != null && r[1] < 60 && r[1] > -2.9);
      if (run.length < 50) { console.log(`回得慢 ${lag} 秒：沒有跑起來（${run.length} 格）`); continue; }
      const slow = [], stop = [], sum = r => r.slice(2).reduce((x, y) => x + y, 0) / 5; let from = null, back = 0;
      for (let i = 1; i < run.length; i++) {
        const [t0, , ...p] = run[i - 1], [t1, T, ...q] = run[i], gap = t1 - t0; if (gap > 50) slow.push([T, gap]); if (q.some((x, k) => x < p[k] - 0.05)) back++;
        const v = (sum(run[i]) - sum(run[i - 1])) / Math.max(1, gap) * 1000, race = T > 0.4 && sum(run[i]) < 25; // 剛起跑、快到終點的不算
        if (race && v < 0.6) from = from == null ? T : from; else if (from != null) { if (T - from > 0.12) stop.push([from, T - from]); from = null; }
      }
      // 佩佩（位置、身體）最久多久沒動：開跑到結算那壹步的前 5 秒。跑完停住就是量這個
      const body = await B.evaluate("window.__body || []"), pay = (body.find(b => b[1] === "pay") || [Infinity])[0], go = body.filter(b => b[2] != null && b[2] > 0.5 && b[0] < pay + 5000); let last = 0, most = [0, 0];
      for (let i = 1; i < go.length; i++) if (go[i].slice(3).some((x, k) => Math.abs(x - go[last][k + 3]) > 0.003)) { if (go[i][0] - go[last][0] > most[0]) most = [go[i][0] - go[last][0], go[last][2]]; last = i; } else if (i === go.length - 1 && go[i][0] - go[last][0] > most[0]) most = [go[i][0] - go[last][0], go[last][2]];
      const near = body.filter(b => Math.abs(b[0] - pay) < 1500), jolt = Math.max(0, ...near.slice(1).map((b, i) => b[0] - near[i][0]));
      const f = l => l.map(([t, d]) => `${t.toFixed(1)} 秒→${d < 20 ? d.toFixed(2) + " 秒" : d.toFixed(0) + " 毫秒"}`).join("、") || "沒有", rows = slow.filter(x => x[0] < 14);
      console.log(`回得慢 ${lag} 秒：停住 ${stop.length} 次，共 ${stop.reduce((s, x) => s + x[1], 0).toFixed(2)} 秒｜隔超過 50 毫秒的 ${rows.length} 格，最久 ${Math.max(0, ...rows.map(x => x[1])).toFixed(0)} 毫秒｜長工作最久 ${Math.max(0, ...long.filter(l => l[0] > run[0][0]).map(l => l[1])).toFixed(0)} 毫秒｜最久沒動 ${(most[0] / 1000).toFixed(1)} 秒（從第 ${most[1].toFixed(1)} 秒）｜換到結算前後最長壹格 ${jolt.toFixed(0)} 毫秒`);
      if (a.includes("--list")) console.log("　停住：" + f(stop) + "\n　掉幀：" + f(rows));
    } finally { B.close(); }
  }
})().catch(e => { console.error(e.message); process.exit(1); });
