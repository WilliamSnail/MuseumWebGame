// 拚經濟：真的拚一輪，每一步照相，量「現在該看的字」有沒有露出來、被什麼蓋住（12-24，翊文：「拚的時候顯示的字詞似乎會被擋住」）。
// 用法：npm run cloud -- ui --screens 拚經濟電腦,拚經濟手機 --photos 照片資料夾（在 GitHub 上跑，不佔這台）；本機：node tools/check/econ_play_check.cjs [--url http://localhost:5173] [--out 照片資料夾] [--only 手機] [--part 選卡|追加|爆掉|昨天]
//   沒寫 --only 就自己拆成「大小 × 段落」，同時跑兩份（--at 幾份）
// 改了 ui_casino_econ.js、econ.css、賭場的外框和頁籤就跑。資料是假伺服器（?mock&econ=…），規則是真的
const fs = require("fs"), path = require("path"), ROOT = path.join(__dirname, "..", ".."), U = require("./ui_check.cjs");
const sleep = ms => new Promise(r => setTimeout(r, ms)), arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; }, out = arg("--out", path.join(ROOT, ".claude/拚經濟")), only = arg("--only", ""); fs.mkdirSync(out, { recursive: true });
let bad = 0; const say = (ok, t) => { if (!ok) bad++; console.log((ok ? "✓ " : "✗ ") + t); };
const HOOK = `try{localStorage.setItem('pm-cas-tabs4','1')}catch(e){};window.__errs=[];addEventListener('error',e=>{if(!/^ResizeObserver loop/.test(e.message))__errs.push(e.message)});addEventListener('unhandledrejection',e=>__errs.push(String(e.reason&&e.reason.message||e.reason)));
window.until=async(f,ms=15000)=>{const t=Date.now();while(Date.now()-t<ms){const r=f();if(r)return r;await new Promise(r=>setTimeout(r,30))}return null};
// 一個元素露出來幾成；蓋住它的是誰
window.seen=e=>{const r=e.getBoundingClientRect();if(!r.width||!r.height)return{p:0,by:'沒有大小'};let n=0,by={};for(const x of[.04,.3,.6,.96])for(const y of[.15,.5,.85]){const X=r.left+r.width*x,Y=r.top+r.height*y,t=X<0||Y<0||X>innerWidth||Y>innerHeight?null:document.elementFromPoint(X,Y);if(t&&(t===e||e.contains(t)||t.contains(e)&&!t.matches('.cas-body,.nb-surface')))n++;else{const k=!t?'在螢幕外':(t.className&&String(t.className).split(' ').slice(0,2).join('.'))||t.tagName;by[k]=(by[k]||0)+1}}return{p:Math.round(n/12*100),by:Object.keys(by).join('、')}};
window.look=()=>['.ec-say p.last','.ec-roll','.ec-rres','.ec-pend','.ec-seal','.ec-end','.ec-acts'].map(s=>{const e=document.querySelector(s);if(!e||!(e.textContent||'').trim()&&s!=='.ec-roll')return null;const v=seen(e);return{s,t:(e.textContent||'').trim().slice(0,22),p:v.p,by:v.by}}).filter(Boolean);`;
const SIZES = [["電腦", 1366, 650, 0], ["大電腦", 1707, 850, 0], ["手機", 375, 740, 1], ["小手機", 360, 640, 1]], PARTS = ["選卡", "追加", "爆掉", "昨天"], part = arg("--part", "");
async function split() { // 每份各開自己的瀏覽器，共用同壹個伺服器
  const srv = arg("--url") ? { url: arg("--url") } : await U.startServer(await U.freePort()), jobs = SIZES.filter(s => !only || only.split(",").includes(s[0])).flatMap(s => PARTS.map(p => [s[0], p])); let fail = 0;
  const one = ([n, p]) => new Promise(ok => { const c = require("../dev/child.cjs").spawn(process.execPath, [__filename, "--url", srv.url, "--out", out, "--only", n, "--part", p]); let t = ""; c.stdout.on("data", d => { t += d; }); c.stderr.on("data", d => { t += d; }); c.on("close", x => { if (x) fail++; console.log(t.trim()); ok(); }); });
  try { await Promise.all(Array.from({ length: Number(arg("--at", 2)) }, async () => { while (jobs.length) await one(jobs.shift()); })); } finally { if (srv.proc) srv.proc.kill(); }
  console.log(fail ? `✗ ${fail} 份有不對的` : "✓ 拚經濟：每壹份都對"); process.exit(fail ? 1 : 0);
}
if (!part) split().catch(e => { console.error("✗ " + e.stack); process.exit(1); }); else (async () => {
  const srv = arg("--url") ? { url: arg("--url") } : await U.startServer(await U.freePort()), B = await U.openBrowser(false, ["--enable-unsafe-swiftshader"]), E = c => B.evaluate(c);
  try {
    await B.send("Page.addScriptToEvaluateOnNewDocument", { source: HOOK }); await B.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
    const size = (w, h, ph) => B.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: ph ? 2 : 1, mobile: !!ph }).then(() => B.send("Emulation.setTouchEmulationEnabled", { enabled: !!ph, maxTouchPoints: ph ? 5 : 0 }));
    const pic = async n => { const r = await B.send("Page.captureScreenshot", { format: "jpeg", quality: 85 }); fs.writeFileSync(path.join(out, n + ".jpg"), Buffer.from((r.result || r).data, "base64")); };
    const go = async (mode, id = "casino:econ") => { const at = "f=" + Date.now(); await B.send("Page.navigate", { url: "about:blank" }); await sleep(80); await B.send("Page.navigate", { url: `${srv.url}/?${at}&mock&econ=${mode}#${encodeURIComponent(id)}` });
      for (let i = 0; i < 200; i++) { if (await E(`location.search.includes("${at}")&&!!window.until&&!!document.querySelector('.nb-surface ${id === "casino" ? ".nb-tabs" : ".ec"}')`).catch(() => false)) break; await sleep(100); }
      await E("document.body.classList.add('orient-skip')"); await sleep(900); await E(U.DISMISS); await sleep(500); await E(U.DISMISS); await sleep(300); for (let i = 0; i < 60 && await E("document.getAnimations().some(a=>a.effect&&a.effect.target&&a.effect.target.closest('.nb-surface')&&a.effect.getTiming().iterations===1&&a.playState==='running')"); i++) await sleep(50); };
    const click = async js => { const p = await E(`(()=>{const e=${js};if(!e)return null;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}})()`); if (!p) return false; for (const type of ["mousePressed", "mouseReleased"]) await B.send("Input.dispatchMouseEvent", { type, x: p.x, y: p.y, button: "left", clickCount: 1 }); return true; };
    // 一段演出：每 130 毫秒看一次，字換了就照一張；該看的字要露出八成
    const watch = async (n, t) => { let last = "", i = 0, worst = {}, tall = new Set(); const t0 = Date.now(); while (Date.now() - t0 < 8000) { tall.add(await E("(e=>e?Math.round(e.getBoundingClientRect().height):0)(document.querySelector('.ec-scene'))")); const L = await E("look()"), k = L.map(x => x.s + x.t).join("|"); for (const x of L) if (/last|roll|rres/.test(x.s)) { const w = worst[x.s]; if (!w || x.p < w.p) worst[x.s] = x; } if (k !== last) { last = k; await pic(`${n}_${t}${i++}`); } if (await E("!document.querySelector('.ec-stop:disabled')&&!/跳過/.test((document.querySelector('.ec')||{}).textContent||'')") && Date.now() - t0 > 700) break; await sleep(130); }
      say(await E("(()=>{const d=document.querySelector('.ec-desk'),a=document.querySelector('.ec-acts');if(!d||!a)return true;const A=a.getBoundingClientRect();return [...d.children].every(c=>{const r=c.getBoundingClientRect();return !r.height||r.bottom<=A.top||r.right<=A.left||r.top>=A.bottom})})()"), `${n} ${t}：說明的字沒有壓到按鈕`);
      tall.delete(0); say(Math.max(...tall) - Math.min(...tall) <= 2, `${n} ${t}：街的高度沒有跳（${[...tall].join("、")}）`);
      for (const x of Object.values(worst)) say(x.p >= 80, `${n} ${t}：「${x.t}」（${x.s}）最少露出 ${x.p}%${x.by ? "，被 " + x.by + " 擋住" : ""}`); };
    for (const [n, w, h, ph] of SIZES) {
      if (only && !only.split(",").includes(n)) continue; await size(w, h, ph);
      if (part === "選卡") { await go("", "casino"); say(await E("(()=>{const t=[...document.querySelectorAll('.nb-surface [role=tab]')].find(b=>/拚經濟/.test(b.textContent));return !!t&&seen(t).p>=80})()"), n + "：一進賭場就看得到「拚經濟」頁籤"); await pic(n + "_0進賭場"); await go("crowd"); await pic(n + "_1拚經濟");
      say(await click("document.querySelectorAll('.ec-pick .btn, .ec-pick button')[1]"), n + "：選得到卡"); await watch(n, "2選卡"); await sleep(300); await pic(n + "_3選卡後"); }
      if (part === "追加") { await go("run"); await pic(n + "_4第二關"); say(await click("document.querySelector('.ec-more')"), n + "：按得到追加"); await watch(n, "5追加"); await sleep(300); await pic(n + "_6追加後");
      if (!(await E("!!document.querySelector('.ec-stop:not(:disabled)')"))) await go("run"); /* 擲到失敗：重開壹局，收手那段壹定要量到 */ { say(await click("document.querySelector('.ec-stop')"), n + "：按得到收手"); await watch(n, "7收手"); say(await E("until(()=>{const e=document.querySelector('.ec-seal');return e&&seen(e).p>=80},4000)"), n + "：「撥款」章蓋好以後沒有被擋"); await sleep(200); await pic(n + "_8收手後"); } }
      if (part === "爆掉") { await go("bust"); say(await click("document.querySelector('.ec-more')"), n + "：爆掉那次按得到追加"); await watch(n, "9爆掉"); await sleep(400); await pic(n + "_9爆掉後"); }
      // 昨天開的沒收手（12-25）：以前按什麼都說「現在沒有在拚的」，選卡的畫面出不來
      if (part === "昨天") for (const [mode, t, b] of [["late", "今天才打開", ".ec-stop"], ["cross", "開著過五點才按追加", ".ec-more"]]) { await go(mode);
        if (mode === "late") { await pic(n + "_a昨天的那場"); say(await E("!document.querySelector('.ec-more')&&/昨天開的/.test((document.querySelector('.ec-risk')||{}).textContent||'')"), `${n} ${t}：說這場是昨天開的，只剩收手`); }
        say(await click(`document.querySelector('${b}')`), `${n} ${t}：按得到`); await watch(n, "b" + t); say(await E("until(()=>{const e=document.querySelector('.ec-seal');return e&&seen(e).p>=80},4000)"), `${n} ${t}：蓋了「撥款」章，不是失敗`); await pic(n + "_c" + t);
        say(await click("document.querySelector('.ec-back')") && await E("until(()=>document.querySelectorAll('.ec-pick').length===3,4000)"), `${n} ${t}：回得到今天的三張卡`); }
      say(!(await E("__errs.length")), `${n} ${part}：沒有出錯 ${await E("__errs.join('｜')")}`);
    }
  } finally { B.close(); if (srv.proc) srv.proc.kill(); }
  console.log(bad ? `有 ${bad} 件不對` : "都對"); process.exit(bad ? 1 : 0);
})().catch(e => { console.error("✗ " + e.stack); process.exit(1); });
