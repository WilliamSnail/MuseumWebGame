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
    await c.E(`(()=>{const N=__qa.NET,st=window.setTimeout,sv=N.saveSoon;window.__waits=[];window.setTimeout=(f,ms,...a)=>{const m=ms/60000,w=m===5||m===15||m===60;if(w)__waits.push(m);return st(f,w?3000:ms,...a)};window.__log='';window.__down=true;window.__noSave=window.__again=window.__pend=false;N.saveSoon=(...a)=>{__log+='存';__pend=true;return sv(...a)};
      Object.defineProperty(N,'unsaved',{configurable:true,get:()=>__pend});N.flush=async()=>{__log+='送';if(__noSave)throw new Error('斷線');__pend=false;await new Promise(r=>st(r,50));if(__again)N.saveSoon()};
      __say['taskChips']=()=>{__log+='問';if(__down)throw new Error('斷線');return {ok:true,items:[],short:false,got:0,chips:1000,seen:Object.keys(__qa.P().story.chipDue)}};__qa.P().story.chipDue={[${TODAY}(0)]:{casino:1}};return 1})()`);
    const n = () => c.calls("taskChips"), more = (k, ms = 8000) => c.E(`until(()=>__calls.filter(x=>x==='taskChips').length>${k},${ms})`), kept = () => c.E(`!!__qa.P().story.chipDue[${TODAY}(0)]`); let k = await n(); await c.next();
    c.say(await more(k), "換日以後去問"); k = await n(); await sleep(900); c.say((await n()) === k && await kept(), "斷線：留著，不會一直問"); await c.E("__log=''");
    c.say(await more(k), "隔一下自己再試"); const log = await c.E("__log"); c.say(/^存送/.test(log), "剛做完的先放進存檔、送出去，再問 " + log); await c.E("__down=false;__noSave=true"); k = await n(); c.say(await more(k), "存檔沒送到時"); await sleep(400); c.say(await kept(), "不當成結清");
    const waits = await c.E("__waits.join()"); c.say(waits.startsWith("5,15,60"), "壹直沒問成，越隔越久 " + waits);
    await c.E("__noSave=false;__again=true"); c.say(await c.E("until(()=>!Object.keys(__qa.P().story.chipDue).length,8000)"), "送到了才結清（等的時候又存了壹次，照樣算送到）"); k = await n(); await sleep(4500); c.say((await n()) === k, "結清以後不再問");
  },
  async 委託(c) { // 委託櫃台開著：換日以後自己換成今天的
    await c.open("commission"); const cards = "[...document.querySelectorAll('.cm-board .nc-text')].map(x=>x.textContent).join('|')", mine = "__qa.P().daily.list.map(x=>x.id).join(',')";
    const a = await c.E(cards), ids = await c.E(mine); await c.next();
    c.say(!!a && await c.E(`until(()=>{const b=${cards};return b&&b!==${JSON.stringify(a)}},4000)`), "牆上換成今天的委託"); c.say(ids !== await c.E(mine), "存檔裡也是今天的");
  },
  async 星盤鎖(c) { // 星盤開著、轉到壹半：換日以後換成今天的題目，不會白用壹次
    await c.open("cellarlock:lock"); const q = "[...document.querySelectorAll('.rl-lockm .rl-clues li')].map(x=>x.textContent).join('|')", L = "__qa.P().cellar.lock", go = t => `[...document.querySelectorAll('.rl-lockm button')].find(b=>b.textContent.includes('${t}')).click(),1`;
    c.say(await c.E(`until(()=>${q},8000)`), "星盤開著"); await c.E("document.querySelector('.rl-lockm .rl-rb').click(),1"); await sleep(400);
    const a = await c.E(q); await c.E("__qa.date(1),1"); await c.E(go("試著打開")); // 換日的那壹秒內就按：時鐘已經是明天，畫面還是昨天的
    c.say(await c.E(`until(()=>${q}!==${JSON.stringify(a)},4000)`), "換成今天的題目"); c.say((await c.E(L + ".tries")) === 0, "沒有用掉今天的次數");
    const b = await c.E(q); await c.next(2); c.say(b !== await c.E(q), "放著不動也會自己換");
    await c.E(go("試著打開")); c.say((await c.E(L + ".tries")) === 1, "換好以後照樣能試");
  },
  async 試煉(c) { // 上週出發的，路上換了週才走到：次數記在出發那週
    await c.open("lobby"); await c.E(`(async()=>{const P=__qa.P(),{SKILLS}=await import('/@fs/${ROOT.replace(/\\/g, "/")}/shared/core/config.js');P.cellar.best=Math.max(1,P.cellar.best||0);P.skills=Object.fromEntries(SKILLS.map(s=>[s,30]));P.story.spots=new Proxy({},{get:(o,k)=>typeof k==='string'&&k!=='toJSON'?{d:'2026-01-01',at:'2026-01-01'}:undefined});__qa.go('crate');return 1})()`);
    const place = "[...document.querySelectorAll('.crate-place')].find(x=>/試煉/.test(x.textContent))"; // 一打開停在哪一層每天不一樣：一層一層找
    c.say(await c.E(`(async()=>{await until(()=>window.__crate&&!__crate.busy&&document.querySelector('.crate-tag'),40000);for(const t of document.querySelectorAll('.crate-tag')){t.click();if(await until(()=>${place},2000))return true}return false})()`), "木箱頁有試煉"); await c.E(place + ".click(),1"); await sleep(400); await c.E("document.querySelector('.crate-side .crate-go').click(),1");
    c.say(await c.E("until(()=>window.__board&&!__board.busy,40000).then(x=>!!x)"), "走進去了"); const from = await c.E("__qa.P().day.date"); await c.next(7);
    const got = await c.E(`(async()=>{const s=__board.s;s.over='win';s.how='push';__board.finish();const ok=await until(()=>document.querySelector('.crate-room .crate-choice'),15000),x=__qa.P().cellar.run;return ok&&x&&x.extra?x.extra.day:'沒有打開卡片'})()`);
    c.say(got === from, `卡片打開，記的是出發那天（出發 ${from}，記 ${got}，現在 ${await c.E("__qa.P().day.date")}）`);
  },
  async 簽到(c) { // 卡片開著過夜：換成今天的卡，簽在今天；昨天簽過的，今天的卡不會蓋著章
    const days = "Object.keys((__qa.SAVE().signin||{}).days||{}).join()", md = n => `${TODAY}(${n}).split('-').slice(1).map(Number).join('/')`;
    await c.open("lobby"); await c.E(`(async()=>{delete __qa.SAVE().signin;(await import('/src/core/ui_core.js')).PANELS.signin();return 1})()`); await sleep(700);
    c.say(await c.E("!!document.querySelector('.sg-sign')"), "卡片打開，還沒簽"); await c.next();
    c.say(await c.E(`(()=>{const w=document.querySelector('.sg-wd.today');return !!w&&!w.classList.contains('on')&&document.querySelector('.sg-date').textContent.startsWith(${md(1)}+'（')})()`), "開著過夜：換成今天的卡");
    await c.E("document.querySelector('.sg-sign').click(),1"); await sleep(900);
    c.say((await c.E(days)) === (await c.E(`${TODAY}(1)`)), "簽在今天 " + await c.E(days)); await c.next(2);
    c.say(await c.E("!!document.querySelector('.sg-sign')&&!document.querySelector('.sg-stamp')"), "簽完沒關、又過了一夜：今天的卡沒有章，按得到");
    await c.E("__qa.date(3),document.querySelector('.sg-sign').click(),1"); await sleep(1600); // 同一段裡撥完馬上按：遊戲還沒發現換日
    c.say((await c.E(days)) === (await c.E(`[${TODAY}(1),${TODAY}(3)].join()`)), "剛好在換日那一秒按：也簽在今天 " + await c.E(days));
  },
  async 交代人(c) { // 昨天聊夠了、送過了的卡開著沒關，換日以後要能再聊、再送，也要報今天來過
    await c.open("lobby");
    await c.E(`(async()=>{const row=o=>({id:'clerk',lv:0,xp:0,next:10,left:10,dayLeft:12,taps:0,gifted:false,visited:false,recent:[],...o});window.__g={taps:8,gifted:true,visited:true};
      __say['giver:info']=()=>({ok:true,giver:{ok:true,givers:[row(__g)],offers:[],gifts:{used:0,max:3}}});__say['giver:visit']=()=>{__g.visited=true;return {ok:true,giver:{ok:true,id:'clerk',lv:0,up:false}}};
      const U=await import('/src/core/ui_core.js');U.ADDONS.giverOpen('clerk');return 1})()`);
    const acts = `[...document.querySelectorAll('.gv-open .gv-acts button')].map(b=>b.textContent+(b.disabled?'×':'')).join(',')`;
    c.say(await c.E(`until(()=>${acts}==='改天再聊×,送佩佩×',6000)`), "昨天：聊夠了、送過了，都按不了 " + await c.E(acts));
    const n0 = await c.calls("giver:info"), v0 = await c.calls("giver:visit/clerk"); await c.E("__g={taps:0,gifted:false,visited:false},1"); await c.next();
    c.say(await c.E(`until(()=>!/×|改天/.test(${acts}),3000)`), "換日以後，兩顆都能按 " + await c.E(acts));
    c.say(await c.E(`until(()=>__calls.filter(x=>x==='giver:info').length>${n0},8000)`), "自己重問壹次");
    c.say(await c.E(`until(()=>__calls.filter(x=>x==='giver:visit/clerk').length===${v0}+1,8000)`), "報今天來過，只報壹次");
    const n1 = await c.calls("giver:info"); await sleep(4000); c.say((await c.calls("giver:info")) === n1 && (await c.calls("giver:visit/clerk")) === v0 + 1, "之後不會壹直問");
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
