// 單人 21 點連按「要牌」會不會卡（12-24）：真的在網頁上打幾局，量每壹格花多久，最慢的那幾格在忙什麼。
// 用假牌局（?mock），不用模擬器、不用登入，每局都發壹樣的牌：要三張、五張沒爆贏。改前、改後各打包壹份再比，--minify false 才看得到函式的名字：
//   NODE_ENV=development npx vite build --mode development --minify false --outDir 資料夾   （開發版才有假牌局）
// 用法：
//   npm run qa:bj-lag -- --url http://localhost:5520 [--size 1366x650] [--rounds 4] [--slow 4] [--top 3] [--json 檔案] [--cold] [--gpu]
//   --slow 4：CPU 放慢成四分之壹，像比較舊的手機；--top：最慢的幾格要列出在忙什麼
//   平常會等「先準備立體的畫面」（fx/gl_warm.js）做完才進賭場，跟玩家壹樣；自動化的瀏覽器要網址加 &warm 才會準備，沒加的話量到的卡頓是玩家不會遇到的（12-24 就量錯過）
//   --cold：不等準備好，壹進遊戲就衝進賭場
//   --gpu：多錄顯示卡那邊在忙什麼（網頁程式閒著、畫面卻停住的時候用）
// 電腦忙的時候量不準：開始前先跑 npm run who，忙超過五成就等壹下。只准 localhost（openBrowser 會擋）。
const fs = require("fs"), os = require("os");
const { openBrowser, sleep } = require("../../assets/trailer/cdp.cjs");

const args = process.argv.slice(2), val = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const URL0 = val("--url", "http://localhost:5520"), [W, H] = val("--size", "1366x650").split("x").map(Number);
const ROUNDS = +val("--rounds", 4), SLOW = +val("--slow", 1), TOP = +val("--top", 3), JSONF = val("--json", null), COLD = args.includes("--cold"), GPU = args.includes("--gpu");
const btn = re => `[...document.querySelectorAll('button')].find(b=>b.offsetParent&&!b.disabled&&${re}.test(b.textContent.trim()))`;

// 在網頁裡跑，中間不跟它說話：連按要牌，記每壹格的時間；開頭空轉 6 毫秒當記號，拿來對 CPU 紀錄的時間
const play = rounds => `(async()=>{const S=ms=>new Promise(r=>setTimeout(r,ms)),find=re=>[...document.querySelectorAll('button')].find(b=>b.offsetParent&&!b.disabled&&re.test(b.textContent.trim()));
  for(let i=0;i<40&&!find(/^(發牌|下注)/);i++){const s=find(/^停牌/);if(s)s.click();await S(700)}await S(1500);
  const loaf=[];try{new PerformanceObserver(l=>l.getEntries().forEach(e=>loaf.push({at:e.startTime,ms:e.duration,render:e.renderStart?e.startTime+e.duration-e.renderStart:0,style:e.styleAndLayoutStart?e.startTime+e.duration-e.styleAndLayoutStart:0,js:e.scripts.map(s=>[Math.round(s.duration),s.invoker,Math.round(s.forcedStyleAndLayoutDuration)])}))).observe({type:'long-animation-frame'})}catch(e){}
  const mark=performance.now();(function __lagMark(){while(performance.now()-mark<6);})();
  const f=[],said=[];let on=true,p=performance.now();const g=()=>{const n=performance.now();f.push([p,n-p]);p=n;if(on)requestAnimationFrame(g)};requestAnimationFrame(g);let hits=0,done=0;
  for(let k=0;k<${rounds};k++){const i=document.querySelector('#casBet');if(i){i.value='1000';i.dispatchEvent(new Event('input',{bubbles:true}))}const d=find(/^(發牌|下注)/);if(!d)break;said.push([performance.now(),'發牌']);d.click();done++;
    for(let j=0;j<60;j++){await S(120);const h=find(/^要牌/);if(h){said.push([performance.now(),'要牌']);h.click();hits++}if(j>12&&find(/^(發牌|下注)/))break}
    for(let j=0;j<30&&!find(/^(發牌|下注)/);j++){const s=find(/^停牌/);if(s)s.click();await S(500)}await S(400)}
  on=false;await S(200);return {mark,f:f.slice(3),said,loaf,gl:!!document.querySelector('.blackjack.gl'),hits,done}})()`;

// 那壹格的時間裡，每個函式自己花了多久、連同它叫的壹共多久
function busy(cpu, from, to) {
  const by = new Map(cpu.nodes.map(n => [n.id, n])), up = new Map(), self = new Map(), all = new Map();
  cpu.nodes.forEach(n => (n.children || []).forEach(c => up.set(c, n.id)));
  const name = n => `${n.callFrame.functionName || "（沒名字）"} ${(n.callFrame.url || "").split("/").pop()}:${n.callFrame.lineNumber + 1}`;
  let t = cpu.startTime;
  cpu.samples.forEach((id, i) => {
    t += cpu.timeDeltas[i]; if (t < from || t > to) return;
    const ms = (cpu.timeDeltas[i + 1] || 0) / 1000, seen = new Set();
    self.set(name(by.get(id)), (self.get(name(by.get(id))) || 0) + ms);
    for (let k = id; k != null; k = up.get(k)) { const s = name(by.get(k)); if (!seen.has(s)) { seen.add(s); all.set(s, (all.get(s) || 0) + ms); } }
  });
  const list = m => [...m].filter(x => x[1] >= 3).sort((a, b) => b[1] - a[1]).map(([k, v]) => [Math.round(v), k]);
  return { self: list(self).slice(0, 14), all: list(all).filter(x => !/^\((root|program)\)/.test(x[1])).slice(0, 30) };
}

// 整段裡最花時間的幾行（排版被哪壹行逼出來，看函式看不出來，要看行）
const hotLines = cpu => cpu.nodes.flatMap(n => (n.positionTicks || []).map(p => [p.ticks, `${n.callFrame.functionName || "（沒名字）"} ${(n.callFrame.url || "").split("/").pop()}:${p.line}`])).filter(x => !/^\(/.test(x[1])).reduce((m, [t, k]) => m.set(k, (m.get(k) || 0) + t), new Map());

require("../heavy.cjs").waitTurn("量 21 點卡頓"); // 量效能的不調低優先，只排隊
(async () => {
  const B = await openBrowser(W, H), born = Date.now();
  try {
    const until = async (c, what, ms = 40000) => { const t = Date.now(); while (Date.now() - t < ms) { let r = false; try { r = await B.run(`(()=>!!(${c}))()`); } catch (e) { /* 還在換頁 */ } if (r) return; await sleep(300); } throw new Error("等不到：" + what); };
    if (W < 768) { await B.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 2, mobile: true }); await B.send("Emulation.setTouchEmulationEnabled", { enabled: true }); }
    await B.goto(`${URL0}/?mock&warm&hand=1,8,14,22,2,15,27#lobby`); await until("document.querySelector('.l2-room')", "大廳"); await sleep(1500);
    if (!COLD) await until("/^(好了|不用)/.test(document.documentElement.dataset.warm3d||'')", "立體的畫面準備好", 90000); const warm = await B.run("document.documentElement.dataset.warm3d||''");
    for (let i = 0; i < 4; i++) { await B.run("document.querySelector('.nb-x')?.click()"); await sleep(400); }
    await B.run("[...document.querySelectorAll('.l2-room')].find(e=>/^賭場/.test(e.getAttribute('aria-label')||'')).click()"); await until("document.querySelector('.nb-casino')", "賭場");
    for (let i = 0; i < 7; i++) { await sleep(700); await B.run("[...document.querySelectorAll('button')].filter(b=>b.offsetParent&&/^知道了/.test(b.textContent.trim())).forEach(b=>b.click())"); }
    if (!COLD) await sleep(Math.max(0, 34000 - (Date.now() - born))); // 瀏覽器開起來 25 秒左右會自己開壹次 WebGPU，整個停 0.4 秒；空白頁也有，不是遊戲的（12-24）。等過了再量
    if (SLOW > 1) await B.send("Emulation.setCPUThrottlingRate", { rate: SLOW });
    await B.send("Profiler.enable"); await B.send("Profiler.setSamplingInterval", { interval: 500 }); await B.send("Profiler.start");
    const trace = []; let traced = null; B.on(d => { if (d.method === "Tracing.dataCollected") trace.push(...d.params.value.filter(e => e.ph === "X" && e.dur > 8000)); if (d.method === "Tracing.tracingComplete" && traced) traced(); });
    if (GPU) await B.send("Tracing.start", { categories: "toplevel,gpu,viz,cc,devtools.timeline,disabled-by-default-gpu.service,gpu.angle", transferMode: "ReportEvents" });
    const r = await B.run(play(ROUNDS)), cpu = (await B.send("Profiler.stop")).result.profile;
    if (GPU) { const fin = new Promise(ok => { traced = ok; }); await B.send("Tracing.end"); await fin; }
    if (!r.done) { const p = require("path").join(os.tmpdir(), "bj_lag.png"); fs.writeFileSync(p, await B.shot()); throw new Error("壹局都沒打到，畫面存在 " + p); }
    const markId = new Set(cpu.nodes.filter(n => n.callFrame.functionName === "__lagMark").map(n => n.id));
    let t = cpu.startTime, zero = null; cpu.samples.forEach((id, i) => { t += cpu.timeDeltas[i]; if (zero == null && markId.has(id)) zero = t - r.mark * 1000; });
    const slow = [...r.f].sort((a, b) => b[1] - a[1]), n = ms => r.f.filter(x => x[1] > ms).length;
    const link = new Set(cpu.nodes.filter(n => /^(getProgramInfoLog|getShaderInfoLog|getProgramParameter|onFirstUse)$/.test(n.callFrame.functionName)).map(n => n.id)), waits = Math.round(cpu.samples.reduce((a, id, i) => a + (link.has(id) ? (cpu.timeDeltas[i + 1] || 0) : 0), 0) / 1000); // 玩到壹半才編畫法，總共等了多久
    console.log(JSON.stringify({ 大小: `${W}x${H}`, 放慢: SLOW, 先準備: warm, 立體: r.gl, 局: r.done, 要牌: r.hits, 最慢: slow.slice(0, 5).map(x => Math.round(x[1])), 超過100: n(100), 超過50: n(50), 等編畫法: waits, 格: r.f.length, 剩GB: +(os.freemem() / 2 ** 30).toFixed(1) }));
    const top = slow.slice(0, TOP).map(([at, ms]) => {
      const last = r.said.filter(s => s[0] <= at + ms).pop(), l = r.loaf.filter(x => x.at < at + ms && x.at + x.ms > at);
      return { ms: Math.round(ms), 在: last ? `按「${last[1]}」後 ${Math.round(at - last[0])} 毫秒` : "", 長格: l, 顯示卡: zero == null ? [] : trace.filter(e => e.ts < zero + (at + ms) * 1000 && e.ts + e.dur > zero + at * 1000).sort((a, b) => b.dur - a.dur).slice(0, 16).map(e => `${Math.round(e.dur / 1000)} ${e.name}@${e.pid} ${JSON.stringify(e.args || {}).slice(0, 130)}`), ...(zero == null ? {} : busy(cpu, zero + at * 1000, zero + (at + ms) * 1000)) };
    });
    for (const x of top) {
      console.log(`\n—— ${x.ms} 毫秒，${x.在}`);
      x.長格.forEach(l => console.log(`  長格 ${Math.round(l.ms)}：畫面 ${Math.round(l.render)}、樣式排版 ${Math.round(l.style)}；程式 ${JSON.stringify(l.js)}`));
      if (x.顯示卡.length) console.log("  顯示卡：\n    " + x.顯示卡.join("\n    "));
      console.log("  自己：" + (x.self || []).map(s => `${s[0]} ${s[1]}`).join("｜")); console.log("  連同叫的：" + (x.all || []).map(s => `${s[0]} ${s[1]}`).join("｜"));
    }
    console.log("\n整段最花時間的行：" + [...hotLines(cpu)].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, t]) => `${Math.round(t / 2)} ${k}`).join("｜")); // 每 0.5 毫秒取壹次
    if (JSONF) fs.writeFileSync(JSONF, JSON.stringify({ r, top }));
  } finally { B.close(); await sleep(800); }
  process.exit(0);
})().catch(e => { console.error("✗", e.message); process.exit(1); });
