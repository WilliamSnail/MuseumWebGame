"use strict";
const U = require("../check/ui_check.cjs"), sleep = ms => new Promise(r => setTimeout(r, ms)), igpu = process.argv.includes("--igpu");
(async () => {
  const srv = await U.startServer(await U.freePort()), B = await U.openBrowser(false, igpu ? ["--ignore-gpu-blocklist", "--enable-gpu", "--use-angle=gl"] : ["--enable-unsafe-swiftshader"]), E = B.evaluate;
  try {
    if (!process.argv.includes("--raw")) await B.send("Page.addScriptToEvaluateOnNewDocument", { source: "{const P=WebGL2RenderingContext.prototype,g=P.getParameter;P.getParameter=function(k){return k===37446||k===7937?'測試用的顯示卡':g.call(this,k)}}" });
    await B.send("Emulation.setDeviceMetricsOverride", { width: 375, height: 740, deviceScaleFactor: 2, mobile: true });
    await B.send("Page.navigate", { url: srv.url + "/?mock&god&ink&edit&holdem=play#casino:德州" });
    for (let i = 0; i < 100 && !(await E("!!document.querySelector('.hdi-item.ink')").catch(() => 0)); i++) await sleep(300); await sleep(3500);
    await E("document.body.classList.add('orient-skip');1");
    console.log("顯示卡", await E("(()=>{const g=document.createElement('canvas').getContext('webgl2'),x=g.getExtension('WEBGL_debug_renderer_info');return String(g.getParameter(x?x.UNMASKED_RENDERER_WEBGL:7937))})()"));
    const look = async n => { await B.send("Profiler.enable"); await B.send("Profiler.start"); const m0 = (await B.send("Performance.getMetrics")).result.metrics;
      const f = await E("new Promise(r=>{const t0=performance.now();let l=t0,n=0,top=0;const f=()=>{const t=performance.now();top=Math.max(top,t-l);l=t;n++;t-t0<4000?requestAnimationFrame(f):r([Math.round(n*1000/(t-t0)*10)/10,Math.round(top)])};requestAnimationFrame(f)})");
      const m1 = (await B.send("Performance.getMetrics")).result.metrics, d = k => { const g = m => (m.find(x => x.name === k) || {}).value || 0; return Math.round((g(m1) - g(m0)) * 1000); };
      const p = (await B.send("Profiler.stop")).result.profile, by = new Map(); p.samples.forEach((s, i) => by.set(s, (by.get(s) || 0) + p.timeDeltas[i])); const nm = new Map(); for (const x of p.nodes) { const k = `${x.callFrame.functionName || "?"} ${x.callFrame.url.split("/").pop().split("?")[0]}:${x.callFrame.lineNumber + 1}`; nm.set(k, (nm.get(k) || 0) + (by.get(x.id) || 0)); }
      console.log(`${n}：每秒 ${f[0]} 格、最長 ${f[1]} 毫秒｜程式 ${d("ScriptDuration")} 排版 ${d("LayoutDuration")} 樣式 ${d("RecalcStyleDuration")} 毫秒｜` + [...nm].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => `${k} ${Math.round(v / 1000)}`).join("、"));
      console.log("   在動的：" + await E("(()=>{const m={};for(const a of document.getAnimations({subtree:true})){if(a.playState!=='running')continue;const e=a.effect.target,k=(a.animationName||a.transitionProperty||'?')+' '+String(e.className&&e.className.baseVal!==undefined?e.className.baseVal:e.className).slice(0,40)+(a.effect.pseudoElement||'');m[k]=(m[k]||0)+1}return Object.entries(m).map(x=>x.join('×')).join('｜')})()")); };
    await B.send("Performance.enable");
    const tap = async (q, t) => { const a = Date.now(); await E(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(q)})].find(x=>${t ? `x.textContent===${JSON.stringify(t)}` : "1"});if(!e)throw new Error('沒有 '+${JSON.stringify(q)});e.click();return new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(1))))})()`); console.log(`  按 ${q} ${t || ""}：${Date.now() - a} 毫秒才畫出來`); await sleep(800); };
    await look("平常"); await tap(".hdi-item.ink"); await look("開小卡"); await tap(".hdi-go button", "寫假牌"); await look("點哪張牌"); await tap(".at-me .cas-card[data-pick]"); await look("寫成哪張"); await tap(".hdi-ranks button:not([disabled])"); await look("選好了"); await E("document.querySelector('.hdi-x').click()"); await sleep(1500); await look("收起來");
  } finally { B.close(); srv.proc.kill(); }
  process.exit(0);
})().catch(e => { console.error(e.stack); process.exit(1); });
