// 賭場等待的大標誌，載好以後淡出：照圖（等、淡到一半、淡完）、淡到一半真的按籌碼、各種要直接收掉的情況（12-23）。
// 用法：npm run cloud -- ui --screens 大標誌 --photos 照片資料夾（在 GitHub 上跑，不佔這台）；本機：node tools/check/casino_wait_check.cjs [--url http://localhost:5173] [--out 照片資料夾]
// 改了 casino_mark.js 後半段就跑
const fs = require("fs"), path = require("path"), ROOT = path.join(__dirname, "..", ".."), U = require(ROOT + "/tools/check/ui_check.cjs");
const sleep = ms => new Promise(r => setTimeout(r, ms)), arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; }, out = arg("--out", path.join(ROOT, ".claude/大標誌")); fs.mkdirSync(out, { recursive: true });
let bad = 0; const say = (ok, t) => { if (!ok) bad++; console.log((ok ? "✓ " : "✗ ") + t); };
const HOOK = `(()=>{const st=window.setTimeout;window.__freeze=location.search.includes('&hold=1');window.setTimeout=(f,ms,...a)=>st(f,window.__freeze&&ms===900?1e7:ms,...a);window.__errs=[];addEventListener('error',e=>{if(!/^ResizeObserver loop/.test(e.message))__errs.push(e.message)});addEventListener('unhandledrejection',e=>__errs.push(String(e.reason)));
window.__log=[];const tick=()=>{const w=document.querySelector('.cas-wait'),o=document.querySelector('.cas-wait.out');if(w)__log.push([Math.round(performance.now()),o?'out':'in',+(+getComputedStyle(o||w).opacity).toFixed(2),document.querySelectorAll('.cas-wait').length]);if(o&&window.__freeze&&!o.__f){o.__f=1;const a=o.getAnimations()[0];a.pause();a.currentTime=230;}requestAnimationFrame(tick)};requestAnimationFrame(tick);
window.until=async(f,ms=15000)=>{const t=Date.now();while(Date.now()-t<ms){const r=f();if(r)return r;await new Promise(r=>st(r,30))}return null};try{localStorage.setItem('pm-cas-tabs4','1')}catch(e){}})()`;
(async () => {
  const srv = arg("--url") ? { url: arg("--url") } : await U.startServer(await U.freePort()), B = await U.openBrowser(false, ["--enable-unsafe-swiftshader"]);
  try {
    await B.send("Page.addScriptToEvaluateOnNewDocument", { source: HOOK });
    // GitHub 的機器關掉了系統動畫，瀏覽器會當成「減少動態」：先明講要動畫
    const motion = v => B.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: v }] });
    console.log("這台機器原本是減少動態：" + await B.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches")); await motion("no-preference");
    const size = (w, h, ph) => B.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: ph ? 2 : 1, mobile: !!ph }).then(() => B.send("Emulation.setTouchEmulationEnabled", { enabled: !!ph, maxTouchPoints: ph ? 5 : 0 }));
    // 停格寫在網址裡：開新頁的時候，馬上跑的程式可能還在舊頁
    const go = async (q, id = "casino", hold) => {
      const at = "f=" + Date.now(); await B.send("Page.navigate", { url: "about:blank" }); await sleep(80);
      await B.send("Page.navigate", { url: `${srv.url}/?${at}&${q}${hold ? "&hold=1" : ""}#${encodeURIComponent(id)}` });
      for (let i = 0; i < 100; i++) { if (await B.evaluate(`location.search.includes("${at}") && !!document.body && !!window.until`).catch(() => false)) break; await sleep(50); }
      await B.evaluate("document.body.classList.add('orient-skip')");
    };
    const pic = async n => { const r = await B.send("Page.captureScreenshot", { format: "jpeg", quality: 88 }); fs.writeFileSync(path.join(out, n + ".jpg"), Buffer.from((r.result || r).data, "base64")); };
    const E = c => B.evaluate(c), dismiss = async () => { await E(U.DISMISS); await sleep(250); };
    for (const [n, w, h, ph] of [["手機", 375, 740, 1], ["電腦", 1366, 650, 0]]) {
      await size(w, h, ph); await go("mock&play=1&hang=open&hangms=2500", "casino", true);
      await E(`until(()=>{const w=document.querySelector('.cas-wait');return w&&getComputedStyle(w).opacity>.99})`); say(await E(`until(()=>!document.querySelector('.sy-pill.on'),1200)`), n + "：等的時候沒有「往下滑」"); await pic(n + "_1等");
      const o = await E(`until(()=>{const o=document.querySelector('.cas-wait.out');return o&&o.__f&&{hid:o.getAttribute('aria-hidden'),role:o.getAttribute('role'),par:o.parentNode.className}})`); say(o && o.hid === "true" && !o.role, `${n}：淡出中 ${JSON.stringify(o)}`);
      await dismiss(); await sleep(1200); await pic(n + "_2淡到一半");
      const p = await E(`(()=>{const b=[...document.querySelectorAll('.blackjack-chip')].find(x=>!x.disabled);if(!b)return null;b.scrollIntoView({block:'nearest'});const r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,e=document.elementFromPoint(x,y);const i=document.querySelector("input[aria-label='下注的籌碼']");return{x,y,hit:!!(e&&e.closest('.blackjack-chip')===b),was:i?i.value:null}})()`);
      if (!p) say(false, n + "：找不到籌碼"); else {
        for (const t of ["mousePressed", "mouseReleased"]) await B.send("Input.dispatchMouseEvent", { type: t, x: p.x, y: p.y, button: "left", clickCount: 1 }); await sleep(300);
        const a = await E(`({now:(document.querySelector("input[aria-label='下注的籌碼']")||{}).value,ghosts:document.querySelectorAll('.cas-wait').length,same:!!(document.querySelector('.cas-wait.out')||{}).__f})`);
        say(p.hit && a.now !== p.was && a.ghosts === 1 && a.same, `${n}：淡出中按籌碼 ${JSON.stringify(p)} → ${JSON.stringify(a)}`);
      }
      await E(`(()=>{const o=document.querySelector('.cas-wait.out');if(o)o.getAnimations()[0].play()})()`); await sleep(700); say(await E(`!document.querySelector('.cas-wait')`), n + "：淡完收乾淨"); await sleep(500); await pic(n + "_3淡完");
    }
    // 不停格，看真的長度和有沒有跳
    const log = async () => E(`(()=>{const o=__log.filter(x=>x[1]==='out');return{out:o.length,ms:o.length?o[o.length-1][0]-o[0][0]:0,max:Math.max(0,...__log.map(x=>x[3])),first:o[0]&&o[0][2],lastIn:(__log.filter(x=>x[1]==='in').pop()||[])[2],up:o.some((x,i)=>i&&x[2]>o[i-1][2]+.02),errs:__errs}})()`);
    const done = `until(()=>document.querySelector('.nb-surface .cas-row,.nb-surface .seats')&&!document.querySelector('.cas-wait'))`;
    await go("mock&play=1&hang=open&hangms=1500"); await E(done); let L = await log(); say(L.out && !L.up && L.max === 1 && !L.errs.length, "打開賭場 " + JSON.stringify(L));
    await go("mock&play=1&hang=open&hangms=30"); await E(done); await sleep(300); L = await log(); say(!L.out, "很快就好：不演 " + JSON.stringify(L));
    for (const [id, t] of [["casino:差壹畫", "差壹畫"], ["casino:轉盤", "轉盤"]].filter(x => x[1] !== "差壹畫" || !require("../../test/load_shared.cjs").load().NUM.casino.race.on)) { await go("mock&play=1&hang=sbInfo&hangms=3000", id); await E(`until(()=>{const w=document.querySelector('.bj-main .cas-wait');return w&&getComputedStyle(w).opacity>.99})`); await E(`import('/src/rooms/casino/ui_casino.js').then(m=>{for(let i=0;i<3;i++)m.casinoRefresh()})`); await sleep(100); const mid = await E(`(()=>{const w=document.querySelector('.cas-wait');return w&&+getComputedStyle(w).opacity})()`); await E(`until(()=>!document.querySelector('.cas-wait'))`); L = await log(); say(L.out && !L.up && L.max === 1 && mid > .5, `${t}（等的時候重畫三次，深淺 ${mid}） ` + JSON.stringify(L)); }
    await go("mock&table=play&hang=join&hangms=1500"); await sleep(300); await E(`until(()=>[...document.querySelectorAll('button')].find(b=>/開壹桌/.test(b.textContent))).then(b=>b&&b.click())`); await E(`until(()=>document.querySelector('.nb-table .cas-wait'))`); await E(`until(()=>document.querySelector('.seats')&&!document.querySelector('.cas-wait'))`); L = await log(); say(L.out && L.max === 1, "同桌 21 點 " + JSON.stringify(L));
    const mid = async (t, js, ok) => { await go("mock&play=1&hang=open&hangms=1500", "casino", true); await E(`until(()=>(document.querySelector('.cas-wait.out')||{}).__f)`); await E(js); await sleep(150); say(await E(ok), t + "　" + (await E("__errs.join('｜')"))); };
    await mid("淡到一半換頁籤", `[...document.querySelectorAll('[role=tab]')].find(b=>/餐車/.test(b.textContent)).click()`, `!document.querySelector('.cas-wait')`);
    await mid("淡到一半關掉賭場", `document.querySelector('.nb-x').click()`, `!document.querySelector('.cas-wait')&&!document.querySelector('.nb-layer')`);
    await mid("淡到一半出現訊息", `(()=>{const p=document.createElement('p');p.className='nb-empty';p.textContent='連不上賭場。';document.querySelector('.nb-surface').replaceChildren(p)})()`, `!document.querySelector('.cas-wait')`);
    await go("mock&play=1&hang=open"); await E(`until(()=>{const w=document.querySelector('.cas-wait');return w&&getComputedStyle(w).opacity>.99})`); await E(`(()=>{const p=document.createElement('p');p.className='nb-empty';p.textContent='連不上賭場。';document.querySelector('.nb-surface').replaceChildren(p)})()`); await sleep(100); say(await E(`!document.querySelector('.cas-wait')`), "等的時候連不上：直接收掉");
    await motion("reduce"); await go("mock&play=1&hang=open&hangms=1500"); await E(done); L = await log(); say(!L.out, "減少動態：不演 " + JSON.stringify(L));
  } finally { B.close(); if (srv.proc) srv.proc.kill(); }
  console.log(bad ? `有 ${bad} 件不對` : "都對"); process.exit(bad ? 1 : 0);
})().catch(e => { console.error("✗ " + e.stack); process.exit(1); });
