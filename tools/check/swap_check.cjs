// 畫面交換的動畫（web/src/core/ui_swap.js）：照中途的樣子、播的時候按不按得到、播完收乾淨、不支援的瀏覽器照原本的樣子（12-24）。
// 用法：npm run cloud -- ui --screens 畫面交換 --photos 照片資料夾（在 GitHub 上跑，不佔這台）；本機：node tools/check/swap_check.cjs [--url http://localhost:5173] [--out 照片資料夾]
// 改了 ui_swap.js、swap.css、看畫那一頁就跑
// --only 看畫／換房：GitHub 上分兩份跑（01-02：換房間那段偶爾停住，整支 24 分鐘沒量完）
const fs = require("fs"), path = require("path"), ROOT = path.join(__dirname, "..", ".."), U = require("./ui_check.cjs");
const ONLY = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : "", on = k => !ONLY || ONLY === k;
const sleep = ms => new Promise(r => setTimeout(r, ms)), arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; }, out = arg("--out", path.join(ROOT, ".claude/畫面交換")); fs.mkdirSync(out, { recursive: true });
let bad = 0; const say = (ok, t) => { if (!ok) bad++; console.log((ok ? "✓ " : "✗ ") + t); };
const HOOK = `window.__errs=[];addEventListener('error',e=>{if(!/^ResizeObserver loop/.test(e.message))__errs.push(e.message)});addEventListener('unhandledrejection',e=>__errs.push('沒接住 '+(e.reason&&e.reason.message||e.reason)));
window.until=async(f,ms=15000)=>{const t=Date.now();while(Date.now()-t<ms){const r=f();if(r)return r;await new Promise(r=>setTimeout(r,30))}return null};
window.vt=()=>document.getAnimations().filter(a=>a.effect&&/^::view-transition/.test(a.effect.pseudoElement||''));
window.freeze=ms=>{document.getAnimations().forEach(a=>{a.pause();a.currentTime=ms})};window.thaw=()=>document.getAnimations().forEach(a=>a.play());
window.open1=()=>{const b=document.querySelector('.focus-actions .btn');return !!b&&!b.disabled&&!document.documentElement.dataset.vt};window.shut1=()=>!document.querySelector('.focus-layer')&&!document.documentElement.dataset.vt;`;
(async () => {
  const srv = arg("--url") ? { url: arg("--url") } : await U.startServer(await U.freePort()), B = await U.openBrowser(false), E = c => B.evaluate(c);
  try {
    await B.send("Page.addScriptToEvaluateOnNewDocument", { source: HOOK }); await B.send("Animation.enable");
    const motion = v => B.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: v }] }), rate = v => B.send("Animation.setPlaybackRate", { playbackRate: v }); await motion("reduce"); // 裝置設了「減少動態」也要照演（12-27）
    const size = async (w, h, ph) => { const up = h > w; await B.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: ph ? 2 : 1, mobile: !!ph, screenOrientation: { type: up ? "portraitPrimary" : "landscapePrimary", angle: up ? 0 : 90 } }); await B.send("Emulation.setTouchEmulationEnabled", { enabled: !!ph, maxTouchPoints: ph ? 5 : 0 }); };
    const pic = async n => { const r = await B.send("Page.captureScreenshot", { format: "jpeg", quality: 88 }); fs.writeFileSync(path.join(out, n + ".jpg"), Buffer.from((r.result || r).data, "base64")); };
    const go = async tab => {
      const at = "f=" + Date.now(); await B.send("Page.navigate", { url: "about:blank" }); await sleep(80); await B.send("Page.navigate", { url: `${srv.url}/?${at}#gallery` });
      for (let i = 0; i < 200; i++) { if (await E(`location.search.includes("${at}")&&!!window.until&&!!document.querySelector('#room .gw-hang .frame')`).catch(() => false)) break; await sleep(100); }
      await E(`(async()=>{document.body.classList.add('orient-skip');const m=await import('/src/core/ui_core.js');m.go('gallery',{tab:'${tab}'},{action:false});return 1})()`); await sleep(1500);
    };
    const click = async sel => { const p = await E(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return null;e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}})()`); if (!p) return false; for (const type of ["mousePressed", "mouseReleased"]) await B.send("Input.dispatchMouseEvent", { type, x: p.x, y: p.y, button: "left", clickCount: 1 }); return true; };
    const tap = sel => E(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return false;e.click();return true})()`); // 平板直拿的畫面是放大過的，用座標會點歪
    const F = k => `[data-pic="${k}"] .frame`, BACK = ".focus-actions .btn", errs = () => E("__errs.join('｜')");
    const fit = () => E("(()=>{const l=document.querySelector('.focus-layer'),b=document.querySelector('.focus-actions .btn').getBoundingClientRect(),r=l.getBoundingClientRect(),a=document.querySelector('.focus-art'),q=a.getBoundingClientRect(),v=(a.querySelector('svg')||a).getBoundingClientRect();return '框 '+Math.round(q.width)+'x'+Math.round(q.height)+'，畫 '+Math.round(v.width)+'x'+Math.round(v.height)+'，'+a.className+'，按鈕'+(b.bottom<=r.bottom+1?'第一眼看得到':'要往下捲 '+Math.round(b.bottom-r.bottom)+'px')})()");
    for (const [n, w, h, ph] of on("看畫") ? [["電腦", 1366, 650, 0], ["手機", 375, 740, 1]] : []) {
      await size(w, h, ph); await go("main");
      const L = await E("[...document.querySelectorAll('#room [data-pic]:not(.locked)')].filter(e=>!e.querySelector('.ex-san')).map(e=>e.dataset.pic)"); say(L.length > 1, `${n}：牆上不用擲理智的 ${L.length} 件`); const [key, other] = L;
      await pic(n + "_0牆"); await rate(0.01); await click(F(key));
      say(await E("until(()=>vt().some(a=>/vt-art/.test(a.effect.pseudoElement)))"), n + "：打開有飛"); await sleep(400);
      for (const [i, ms] of [[1, 80], [2, 170], [3, 290]]) { await E(`freeze(${ms})`); await sleep(250); await pic(`${n}_${i}放大中${ms}`); }
      await rate(1); await E("thaw()"); say(await E("until(open1)"), n + "：飛到定位、按鈕能按"); await sleep(400); await pic(n + "_4整頁");
      console.log(`  ${n}：` + await fit());
      say(await E("['.focus-info','.focus-actions','.focus-art'].every(s=>{const e=document.querySelector(s),r=e.getBoundingClientRect();return getComputedStyle(e).opacity==='1'&&r.width>20})&&!document.querySelector('[style*=view-transition]')&&!vt().length"), n + "：說明牌、按鈕、畫都看得到，沒有留下東西");
      await rate(0.01); await click(BACK); say(await E("until(()=>vt().some(a=>/vt-art/.test(a.effect.pseudoElement)))"), n + "：關掉有飛回去"); await sleep(400); await E("freeze(110)"); await sleep(250); await pic(n + "_5飛回中");
      const want = await E(`document.querySelector('[data-pic="${other}"]').getAttribute('aria-label')`); await click(F(other)); const got = await E("until(()=>{const l=document.querySelector('.focus-layer');return l&&l.getAttribute('aria-label')},4000)"); say(!!got && want.includes(got), `${n}：還在飛就點別幅「${want}」，開的是「${got}」`);
      await rate(1); await E("thaw()"); await E("until(open1)"); await click(BACK); say(await E("until(shut1)"), n + "：關掉收乾淨"); say(!(await errs()), n + "：沒有出錯 " + await errs());
    }
    // 整頁的樣子：今日特展、收藏的畫（框照牆上那款）。要擲理智的會被骰子蓋住，不照
    if (on("看畫")) for (const [n, w, h, ph] of [["電腦", 1366, 650, 0], ["手機", 375, 740, 1], ["小手機", 360, 640, 1], ["平板直", 820, 1106, 1], ["平板橫", 1180, 746, 1]]) for (const [tab, sel, name] of [["show", "#room [data-pic]:not(:has(.ex-san)) .frame", "特展"], ["collect", ".gw-bar .btn.primary", "收藏"]]) {
      await size(w, h, ph); await go(tab); if (!(await tap(sel))) { console.log(`  ${n}${name}：今天沒有可以照的`); continue; }
      const ok = await E("until(open1)"); await sleep(500); await pic(`${n}_整頁_${name}`); console.log(`  ${n}${name}：${await fit()}`); say(ok && !(await errs()), `${n}${name}：開得起來 ${await errs()}`);
    }
    // 換房間：照中途、播的時候再按別間、只播一段、量要等多久
    const at = r => `document.body.dataset.screen==='${r}'`, nav = r => E(`import('/src/core/ui_core.js').then(m=>{m.navTo('${r}');return 1})`);
    if (on("換房")) {
    for (const [n, w, h, ph] of [["電腦", 1366, 650, 0], ["手機", 375, 740, 1]]) {
      await size(w, h, ph); await go("main"); await nav("lobby"); await E(`until(()=>${at("lobby")}&&!document.documentElement.dataset.vt)`); await sleep(900);
      await pic(n + "_房0大廳"); await rate(0.01); if (ph) await nav("gallery"); else await click('.nav-link[data-room="gallery"]');
      say(await E(`until(()=>${at("gallery")}&&vt().some(a=>/vt-page/.test(a.effect.pseudoElement)))`), n + "：換房間有轉場"); await sleep(400);
      const names = await E("document.getAnimations().filter(a=>a.effect&&a.effect.target&&a.effect.target.matches&&a.effect.target.matches('#room > .screen')).map(a=>a.animationName).join()"); say(!names, `${n}：「進房間」不再播一次 ${names}`);
      for (const [i, ms] of [[1, 30], [2, 70], [3, 110]]) { await E(`freeze(${ms})`); await sleep(250); await pic(`${n}_房${i}中途${ms}`); }
      console.log(`  ${n}：播的時候房間中間按到的是 ` + await E("(()=>{const e=document.elementFromPoint(innerWidth/2,innerHeight/2);return e?e.tagName+'.'+e.className:'沒有'})()"));
      await click(ph ? '.tb-room[data-room="lobby"]' : '.nav-link[data-room="hall"]'); const next = ph ? "lobby" : "hall"; say(await E(`until(()=>${at(next)},4000)`), n + "：還在播就按別間，馬上換過去");
      await rate(1); await E("thaw()"); say(await E("until(()=>!document.documentElement.dataset.vt&&!vt().length&&!document.querySelector('#room > .screen.enter'))"), n + "：換房間收乾淨"); await sleep(500); await pic(n + "_房4到了"); say(!(await errs()), n + "：換房間沒有出錯 " + await errs());
      // 捲到一半才換：舊的要留在原位淡掉，不能跳回最上面
      let y = 0, from = ""; for (from of ["office", "codex", "commission", "settings"]) { await nav(from); await E(`until(()=>${at(from)}&&!document.documentElement.dataset.vt)`); await sleep(700); await E("scrollTo(0,260)"); await sleep(300); y = await E("Math.round(scrollY)"); if (y > 60) break; } await pic(n + "_捲0之前"); await rate(0.01); await nav("lobby"); await E("until(()=>vt().some(a=>/vt-page/.test(a.effect.pseudoElement)))"); await E("freeze(5)"); await sleep(250); await pic(n + "_捲1剛換");
      console.log(`  ${n}：${from} 捲了 ${y}px 才換房間，舊的挪 ` + await E("document.documentElement.style.getPropertyValue('--vt-y')")); await rate(1); await E("thaw()"); await E("until(()=>!document.documentElement.dataset.vt)");
      for (const slow of ph ? [4] : [1]) { await B.send("Emulation.setCPUThrottlingRate", { rate: slow }); const t = await E(`(async()=>{const m=await import('/src/core/ui_core.js'),R=['gallery','origin','hall','lobby'],o={轉場:{},直接:{}},F=()=>new Promise(r=>requestAnimationFrame(r));
        for(let k=0;k<4;k++)for(const way of ['直接','轉場']){if(way==='直接')document.startViewTransition=undefined;else delete document.startViewTransition;for(const r of R){await new Promise(r=>setTimeout(r,700));const t=performance.now();m.navTo(r);do await F();while(document.body.dataset.screen!==r||(way==='轉場'&&document.documentElement.dataset.vt&&!vt().length));await F();if(k)(o[way][r]=o[way][r]||[]).push(Math.round(performance.now()-t))}}
        delete document.startViewTransition;return R.map(r=>r+' '+['直接','轉場'].map(w=>o[w][r].sort((a,b)=>a-b)[1]).join('→')).join('、')})()`); console.log(`  ${n}（慢 ${slow} 倍）從按到新房間出現，毫秒，直接→轉場：${t}`); await B.send("Emulation.setCPUThrottlingRate", { rate: 1 }); }
    }
    // 每個房間都走一遍（賭場、銀行這些要登入的會開框或顯示要登入，只看有沒有出錯）
    await size(1366, 650, 0); await go("main"); const all = await E("[...new Set([...document.querySelectorAll('.nav-link[data-room]')].map(a=>a.dataset.room))]"), here = [];
    for (const r of all) { await nav(r); await E(`until(()=>${at(r)}&&!document.documentElement.dataset.vt,3000)`); await sleep(500); if (await E(at(r))) here.push(r); }
    say(here.length > 7 && !(await errs()), `用轉場走過 ${here.length} 個房間（${here.join("、")}），沒有出錯 ${await errs()}`);
    const plain = async t => { const key = await E("[...document.querySelectorAll('#room [data-pic]:not(.locked)')].find(e=>!e.querySelector('.ex-san')).dataset.pic"); await E("window.__n=0;(function k(){if(document.documentElement.dataset.vt)__n++;requestAnimationFrame(k)})()"); await click(F(key)); const a = await E("until(open1)"); await click(BACK); const b = await E("until(shut1)"); say(a && b && !(await E("__n")) && !(await errs()), `${t}：直接換，開得起來、關得掉 ${await errs()}`); };
    await go("main"); await E("document.startViewTransition=undefined"); await plain("不支援的瀏覽器");
    }
  } finally { B.close(); if (srv.proc) srv.proc.kill(); }
  console.log(bad ? `有 ${bad} 件不對` : "都對"); process.exit(bad ? 1 : 0);
})().catch(e => { console.error("✗ " + e.stack); process.exit(1); });
