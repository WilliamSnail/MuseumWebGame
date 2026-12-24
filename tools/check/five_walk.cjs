// 網頁開著過了早上五點：昨天做到一半、昨天讀到的東西，換日以後對不對（12-25）。
// 用法：npm run cloud -- ui --screens 過五點:網頁　　本機：node tools/check/five_walk.cjs [--url http://localhost:5173] [--only 籌碼]
// 做法：假伺服器（?mock）加 __qa.date(1) 把網頁的今天往後撥一天，遊戲自己每秒的檢查會換日。不用登入、不用模擬器。
// 伺服器那一半（錢包、撥款）看 tools/dev/qa/qa_five.cjs；整台機器撥時鐘、每個房間走一遍看 clock_walk.cjs。
// 修了一種就加一格：CASES 的名字: async c => …。c.E 在網頁裡跑一段、c.say 記一條、c.calls(動作) 回那個動作叫了幾次、c.next() 換到明天。
const fs = require("fs"), path = require("path"), ROOT = path.join(__dirname, "..", ".."), U = require("./ui_check.cjs");
const sleep = ms => new Promise(r => setTimeout(r, ms)), arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; }, only = arg("--only", ""), out = arg("--out", path.join(ROOT, ".claude/過五點"));
const TODAY = "(d=>new Date(Date.now()+3*36e5+d*864e5).toISOString().slice(0,10))"; // 遊戲的今天：台北時間早上五點換日
// 假伺服器的回應換成這裡給的；沒給的照舊。叫過什麼都記在 __calls
const HOOK = `window.__errs=[];addEventListener('error',e=>{if(!/^ResizeObserver loop/.test(e.message))__errs.push(e.message)});addEventListener('unhandledrejection',e=>__errs.push(String(e.reason&&e.reason.message||e.reason)));
window.__calls=[];window.__say={};window.__spy=()=>{const N=__qa.NET,old=N.call;if(N.__spied)return;N.__spied=true;N.call=async(fn,d)=>{const k=[d&&d.act,d&&d.op].filter(Boolean).join(':');__calls.push(k+(d&&d.id?'/'+d.id:''));return __say[k]?__say[k](d):old.call(N,fn,d)}};
window.until=async(f,ms=15000)=>{const t=Date.now();while(Date.now()-t<ms){const r=f();if(r)return r;await new Promise(r=>setTimeout(r,60))}return null};`;

const CASES = {
  async 籌碼(c) { // 昨天做完、資金不夠沒領到的，換日以後會再去問一次；結清了就不再問
    await c.open("lobby");
    await c.E(`(()=>{const S=__qa.P().story;S.chipDue={[${TODAY}(0)]:{casino:1}};window.__short=true;__say['taskChips']=()=>({ok:true,items:[],short:__short,got:0,chips:1000,seen:Object.keys(__qa.P().story.chipDue)});return 1})()`);
    await sleep(2500); const n0 = await c.calls("taskChips"); await c.next();
    c.say(await c.E(`until(()=>__calls.filter(x=>x==='taskChips').length>${n0},8000)`), "換日以後，去問昨天沒領到的");
    c.say(await c.E(`!!__qa.P().story.chipDue[${TODAY}(0)]`), "資金還是不夠：留著，下次再問");
    const n1 = await c.calls("taskChips"); await sleep(3500); c.say((await c.calls("taskChips")) === n1, "同一天不會一直問");
    await c.E("__short=false"); await c.next(2); c.say(await c.E(`until(()=>!Object.keys(__qa.P().story.chipDue).length,8000)`), "結清了：拿掉，不再問");
    await c.E(`(async()=>{const {isoWeek}=await import('/@fs/${ROOT.replace(/\\/g, "/")}/shared/story/core.js');__qa.P().story.weeks={[isoWeek(${TODAY}(-4))]:{miles:{500:${TODAY}(0)}}};return 1})()`); const n2 = await c.calls("taskChips"); await c.next(3);
    c.say(await c.E(`until(()=>__calls.filter(x=>x==='taskChips').length>${n2},8000)`), "每週積分領過的：隔天進館也會問"); const n3 = await c.calls("taskChips"); await sleep(3000); c.say((await c.calls("taskChips")) === n3, "一天問一次");
  },
  async 籌碼沒問成(c) { // 斷線、存檔沒送到：不算問過，隔一下再試；送到了才結清
    await c.open("lobby");
    await c.E(`(()=>{const N=__qa.NET,st=window.setTimeout,sv=N.saveSoon;window.setTimeout=(f,ms,...a)=>st(f,ms===300000?3000:ms,...a);window.__log='';window.__down=true;window.__noSave=false;N.saveSoon=(...a)=>{__log+='存';return sv(...a)};N.flush=async()=>{__log+='送';if(__noSave)throw new Error('斷線')};
      __say['taskChips']=()=>{__log+='問';if(__down)throw new Error('斷線');return {ok:true,items:[],short:false,got:0,chips:1000,seen:Object.keys(__qa.P().story.chipDue)}};__qa.P().story.chipDue={[${TODAY}(0)]:{casino:1}};return 1})()`);
    const n = () => c.calls("taskChips"), more = (k, ms = 8000) => c.E(`until(()=>__calls.filter(x=>x==='taskChips').length>${k},${ms})`), kept = () => c.E(`!!__qa.P().story.chipDue[${TODAY}(0)]`); let k = await n(); await c.E("__log=''"); await c.next();
    c.say(await more(k), "換日以後去問"); const log = await c.E("__log"); c.say(/存送存*問/.test(log), "先把存檔送出去再問 " + log); k = await n(); await sleep(900); c.say((await n()) === k && await kept(), "斷線：留著，不會一直問");
    c.say(await more(k), "隔一下自己再試"); await c.E("__down=false;__noSave=true"); k = await n(); c.say(await more(k), "存檔沒送到時"); await sleep(400); c.say(await kept(), "不當成結清");
    await c.E("__noSave=false"); c.say(await c.E("until(()=>!Object.keys(__qa.P().story.chipDue).length,8000)"), "送到了才結清"); k = await n(); await sleep(4500); c.say((await n()) === k, "結清以後不再問");
  },
};

(async () => {
  const srv = arg("--url") ? { url: arg("--url") } : await U.startServer(await U.freePort()), B = await U.openBrowser(false, ["--enable-unsafe-swiftshader"]), E = x => B.evaluate(x); let bad = 0; fs.mkdirSync(out, { recursive: true });
  try {
    await B.send("Page.addScriptToEvaluateOnNewDocument", { source: HOOK }); await B.send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 650, deviceScaleFactor: 1, mobile: false });
    for (const [name, run] of Object.entries(CASES)) {
      if (only && !only.split(",").includes(name)) continue;
      const say = (ok, t) => { if (!ok) bad++; console.log(`${ok ? "✓" : "✗"} ${name}：${t}`); };
      const c = { E, say, calls: k => E(`__calls.filter(x=>x===${JSON.stringify(k)}).length`), next: async (n = 1) => { await E(`__qa.date(${n})`); await sleep(1600); },
        pic: async n => { const r = await B.send("Page.captureScreenshot", { format: "jpeg", quality: 85 }); fs.writeFileSync(path.join(out, `${name}_${n}.jpg`), Buffer.from((r.result || r).data, "base64")); },
        open: async hash => { const at = "f=" + Date.now(); await B.send("Page.navigate", { url: "about:blank" }); await sleep(80); await B.send("Page.navigate", { url: `${srv.url}/?${at}&mock#${encodeURIComponent(hash)}` });
          for (let i = 0; i < 300; i++) { if (await E(`location.search.includes("${at}")&&!!window.__qa&&!!__qa.P()&&__qa.NET.loggedIn&&!!document.querySelector('#room .screen')`).catch(() => false)) break; await sleep(200); }
          await E("__spy()"); await sleep(900); await E(U.DISMISS); await sleep(500); } };
      try { await run(c); } catch (e) { say(false, "走到一半出錯：" + e.message); }
      const errs = await E("__errs.join('｜')"); say(!errs, "沒有出錯 " + errs); if (bad) await c.pic("最後");
    }
  } finally { B.close(); if (srv.proc) srv.proc.kill(); }
  console.log(bad ? `有 ${bad} 件不對` : "都對"); process.exit(bad ? 1 : 0);
})().catch(e => { console.error("✗ " + e.stack); process.exit(1); });
