// 量立體的畫面第壹次出現時，平面的看得到多久、時間花在哪（翊文 12-23：「立體的21點也會先顯示平面一秒，然後才變成立體的，其他介面的骰子也是」）。
// 從大廳開始：等它畫好（有先準備的話等準備好），再打開 21 點、擲骰，每壹格看現在是平的、同色的底（等）還是立體的。
// 用法：npm run dev 開著，node tools/dev/perf_gl.cjs 21點|轉盤|骰子|自動骰|賽跑 [--port 5173] [--cpu 4] [--size 375x740] [--cold]
//   賽跑：另外開 #race3d:play，壹直重跑 60 秒，量每壹格隔多久、東西有沒有越來越多（--sec 換秒數）
//   --cold：不等先準備（玩家壹進館就打開）；--cpu 4：CPU 放慢 4 倍，比較像手機。數字會隨電腦忙不忙差很多，改前改後要接著量
const { openBrowser } = require("../check/ui_check.cjs");
const a = process.argv.slice(2), val = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; }, sleep = t => new Promise(r => setTimeout(r, t));
const ROLL = auto => ({ root: ".fx-tray", solid: "is-3d", wait: "is-wait3d", go: `import("/src/fx/fx_dice.js").then(m => { window.__gl.start = performance.now(); m.rollOverlay({ title: "試擲", spec: "d100", result: 57, auto: ${auto}, hold: 4000 }); return 1; })` });
const CASES = {
  "21點": { root: ".blackjack", solid: "gl", wait: "gl-wait", go: `import("/src/rooms/casino/ui_casino.js").then(m => { window.__gl.start = performance.now(); m.openCasino(); return 1; })` },
  "轉盤": { root: ".wh-stage", solid: "gl", wait: "gl-wait", go: `import("/src/rooms/casino/ui_casino.js").then(m => { window.__gl.start = performance.now(); m.openCasino(); const t = setInterval(() => { const b = [...document.querySelectorAll(".bj-g")].find(x => x.textContent.includes("轉盤")); if (b) { b.click(); if (document.querySelector(".wh-stage")) clearInterval(t); } }, 20); return 1; })` },
  // 手作坊帽子頁的說明卡：平面的先出來、載好才換立體的，所以「平面看得到」不是 0；另外量動著的時候畫壹格幾毫秒
  "帽子": { root: ".wb-hp", solid: "gl", wait: "gl-wait", frame: true, go: `Promise.all([import("/src/core/mock/hat_seed.js"), import("/src/core/ui_core.js")]).then(([S, C]) => { S.seedHats(C.P, "hats"); C.P.wsPick.帽子 = "觸手帽"; C.P.unlocked.帽子.push("觸手帽"); window.__gl.start = performance.now(); C.go("workshop", { tab: "帽子" }); return 1; })` },
  "骰子": ROLL(false), "自動骰": ROLL(true),
  "賽跑": { long: true, hash: "race3d:play" },
};
const name = a.find(x => CASES[x]), C = CASES[name]; if (!C) { console.error("用法：node tools/dev/perf_gl.cjs " + Object.keys(CASES).join("|") + " [--port 5173] [--cpu 4] [--size 375x740] [--cold]"); process.exit(1); }
const [W, H] = val("--size", "375x740").split("x").map(Number), cold = a.includes("--cold"), url = `http://localhost:${val("--port", 5173)}/?mock${cold ? "" : "&warm"}#lobby`;
const LONG = `import("/src/fx/gl_stage.js").then(async G => { const st = G.glTable(), ren = st.ren, gl = ren.getContext(), dbg = gl.getExtension("WEBGL_debug_renderer_info"), sec = ${+val("--sec", 60)}, gap = [], late = [], mem = () => ren.info.memory.geometries + " 個形狀、" + ren.info.memory.textures + " 張圖", v = st.view, was = v.draw, cost = [];
  v.draw = r => { const a = performance.now(); was(r); cost.push(performance.now() - a); }; window.__again(); await new Promise(r => setTimeout(r, 20000)); const m0 = mem(); let last = performance.now(), go = true, from = last; const t0 = last; cost.length = 0; const tick = t => { const n = performance.now(); gap.push(n - last); if (n - last > 50) late.push(((last - from) / 1000).toFixed(1)); last = n; if (go) requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  while (performance.now() - t0 < sec * 1000) { from = performance.now(); window.__again(); await new Promise(r => setTimeout(r, 19500)); } go = false; v.draw = was; const s = a => a.sort((x, y) => x - y), at = (a, k) => a[Math.floor((a.length - 1) * k)].toFixed(1), n = gap.length, all = (last - t0) / 1000; s(gap); s(cost);
  return "　顯示卡：" + (dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : "不知道") + "\\n　" + all.toFixed(0) + " 秒，每秒 " + (n / all).toFixed(1) + " 格；隔多久：中間 " + at(gap, .5) + "、最慢的壹成 " + at(gap, .9) + "、百分之壹 " + at(gap, .99) + "、最慢 " + at(gap, 1) + " 毫秒；超過 50 毫秒的 " + gap.filter(x => x > 50).length + " 格（在每輪的第幾秒：" + late.slice(0, 12).join("、") + (late.length > 12 ? "…" : "") + "）\\n　畫壹格：中間 " + at(cost, .5) + "、最慢的壹成 " + at(cost, .9) + " 毫秒\\n　東西：開頭 " + m0 + "，最後 " + mem(); })`;
// 裝在頁面裡：記 WebGL 每種事花多久、最長的壹段工作、每壹格是什麼樣子
const HOOK = `(() => { const T = window.__gl = { start: 0, ctx: 0, prog: 0, tex: 0, long: 0, warmLong: 0, seen: [] }, now = () => performance.now();
  const wrap = (o, k, f) => { const was = o[k]; o[k] = function (...x) { const t = now(), r = was.apply(this, x); f(now() - t, x); return r; }; };
  wrap(HTMLCanvasElement.prototype, "getContext", (d, x) => { if (/webgl/.test(x[0])) T.ctx += d; }); const P = WebGL2RenderingContext.prototype;
  for (const k of ["compileShader", "linkProgram", "getProgramParameter", "getProgramInfoLog", "getShaderInfoLog", "getActiveUniform", "getActiveAttrib", "getUniformLocation"]) wrap(P, k, d => { T.prog += d; });
  for (const k of ["texImage2D", "texSubImage2D", "texStorage2D", "generateMipmap"]) wrap(P, k, d => { T.tex += d; });
  new PerformanceObserver(l => l.getEntries().forEach(e => { const k = T.start && e.startTime + e.duration > T.start ? "long" : "warmLong"; if (e.startTime > (T.from || 1e9)) T[k] = Math.max(T[k], e.duration); })).observe({ type: "longtask" });
  const see = () => { if (T.start) { const e = document.querySelector(${JSON.stringify(C.root)}), s = !e ? "還沒有" : e.classList.contains(${JSON.stringify(C.wait)}) ? "底" : e.classList.contains(${JSON.stringify(C.solid)}) ? "立體" : "平面", l = T.seen[T.seen.length - 1]; if (!l || l[0] !== s) T.seen.push([s, Math.round(now() - T.start)]); } requestAnimationFrame(see); }; requestAnimationFrame(see); })()`;
require("./heavy.cjs").waitTurn("量立體出現時間"); // 量效能的不調低優先，只排隊
(async () => {
  const B = await openBrowser(true), ask = "document.documentElement.dataset.warm3d || ''";
  try {
    await B.send("Page.addScriptToEvaluateOnNewDocument", { source: HOOK });
    await B.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: W < 700 ? 2 : 1, mobile: W < 700 });
    if (C.long) { await B.send("Page.navigate", { url: `http://localhost:${val("--port", 5173)}/?mock#${C.hash}` }); for (let i = 0; i < 100 && !(await B.evaluate("!!window.__again")); i++) await sleep(200); await B.send("Emulation.setCPUThrottlingRate", { rate: +val("--cpu", 4) }); console.log(`${name}　${W}×${H}　CPU 放慢 ${val("--cpu", 4)} 倍\n` + await B.evaluate(LONG)); return; }
    await B.send("Page.navigate", { url }); for (let i = 0; i < 100; i++) { await sleep(200); if (await B.evaluate("document.documentElement.dataset.drawn === '1'")) break; }
    await B.send("Emulation.setCPUThrottlingRate", { rate: +val("--cpu", 4) }); await B.evaluate("window.__gl.from = performance.now()");
    if (cold) await sleep(1500); else for (let i = 0; i < 150; i++) { await sleep(200); if (/^(好了|不用)/.test(await B.evaluate(ask)) || i > 40 && !(await B.evaluate(ask))) break; }
    const warm = await B.evaluate(ask), base = await B.evaluate("({ ...window.__gl })"); await B.evaluate(C.go); await sleep(7000);
    const T = await B.evaluate("window.__gl"), r = Math.round; console.log(`${name}　${W}×${H}　CPU 放慢 ${val("--cpu", 4)} 倍　先準備：${cold ? "不等" : warm || "沒有"}`);
    console.log("　看到的（毫秒）：" + T.seen.map(([s, t]) => `${t} ${s}`).join(" → ")); const p = T.seen.findIndex(x => x[0] === "平面"); console.log("　平面看得到：" + (p < 0 ? "0" : T.seen[p + 1] ? T.seen[p + 1][1] - T.seen[p][1] : "壹直") + " 毫秒");
    console.log(`　打開時：最長壹段工作 ${r(T.long)}、建畫布 ${r(T.ctx - base.ctx)}、編畫法 ${r(T.prog - base.prog)}、傳圖 ${r(T.tex - base.tex)}；先準備時最長壹段 ${r(base.warmLong)}`);
    if (C.frame) console.log("　動著的時候畫壹格：" + await B.evaluate(`import("/src/fx/gl_stage.js").then(async G => { const st = G.glTable(), v = st.view, was = v.draw, t = []; v.draw = r => { const a = performance.now(); was(r); t.push(performance.now() - a); }; st.wake(); await new Promise(r => setTimeout(r, 4000)); v.draw = was; t.sort((a, b) => a - b); return t.length + " 格，中間 " + t[t.length >> 1].toFixed(1) + "、最慢的壹成 " + t[Math.floor(t.length * 0.9)].toFixed(1) + " 毫秒"; })`));
  } finally { B.close(); }
})().catch(e => { console.error(e.message); process.exit(1); });
