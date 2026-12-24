// 每間房整頁重做（重畫）一次卡多久、效能：組畫面幾毫秒、排版和畫幾毫秒、畫面上幾個元素（12-24，路線圖「重畫只換有變的地方」）。
// 收藏補到 200 隻（清單越長越慢）；手機照慢 4 倍的電腦算，像中階手機。只是量，不判對錯。
// 用法：npm run cloud -- ui --screens 重畫時間:全部（在 GitHub 上跑，不佔這台）；本機：node tools/check/redraw_cost.cjs [--only 展廳,銀行] [--url http://localhost:5173]
//       --css "樣式"：每間再加上這段樣式量一次，看有沒有比較快
// GitHub 的機器比一般電腦慢，也會忽快忽慢：看每間差幾倍，不要看單一個數字。加一間：ROOMS 加一行
"use strict";
const path = require("path"), ROOT = path.join(__dirname, "..", "..").replace(/\\/g, "/");
const ROOMS = { 大廳: "#lobby", 畫廊: "#gallery", 圖書館: "#origin", 手作坊: "#workshop", 融合台: "#fusion", 抱枕: "#pillow", 展廳: "#hall", 圖鑑: "#codex", 館長室: "#office", 委託: "#commission", 設定: "#settings", 銀行股票: "mock#bank:股票" };
const SIZES = [["電腦", 1366, 650, 0, 1], ["手機慢4倍", 375, 740, 1, 4]], PEPES = 200, TIMES = 12;
module.exports = { ROOMS };
if (require.main !== module) return;

const U = require("./ui_check.cjs"), sleep = ms => new Promise(r => setTimeout(r, ms)), arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; }, only = arg("--only", ""), css = arg("--css", "");
// 量到「那一格畫完」：在 requestAnimationFrame 裡開始，瀏覽器接著排版、畫，再輪到 MessageChannel。只讀 offsetHeight 的話，content-visibility 還沒補排看得到的，會量得太好看（12-24）
// 在頁面裡跑：補佩佩到 n 隻，重做 TIMES 次
const RUN = n => `(async()=>{const C=await import('/src/core/ui_core.js'),L=await import('/@fs/${ROOT}/shared/core/logic.js'),P=C.P;if(!P)throw new Error('沒有參觀者');
let i=0;while(Object.keys(P.pepes).length<${n}&&i<5000){const k=L.pepeKey(L.codexPick((i++*7919)%L.BASE_TOTAL));if(!P.pepes[k])P.pepes[k]={n:1,perfect:false,s:++P.serial,d:L.todayStr()}}
const W=()=>new Promise(r=>requestAnimationFrame(()=>setTimeout(r,30))),mid=a=>a.sort((x,y)=>x-y)[a.length>>1],make=[],lay=[],all=[],END=()=>new Promise(r=>{const m=new MessageChannel();m.port1.onmessage=()=>r();m.port2.postMessage(0)});C.rerender();await W();await W();
for(let j=0;j<${TIMES};j++){await new Promise(r=>requestAnimationFrame(r));const a=performance.now();C.rerender();const b=performance.now();await END();const c=performance.now();make.push(b-a);lay.push(c-b);all.push(c-a);await W()}
return {now:Object.keys(P.pepes).length,screen:document.body.dataset.screen,nodes:document.querySelectorAll('#room *').length,make:mid(make),lay:mid(lay),mid:mid(all),max:Math.max(...all)}})()`;
(async () => {
  const want = only ? only.split(",") : Object.keys(ROOMS), no = want.filter(k => !ROOMS[k]); if (no.length) throw new Error(`沒有這一間：${no.join("、")}（有：${Object.keys(ROOMS).join("、")}）`);
  if (!arg("--url")) { const h = require("../dev/heavy.cjs"); h.low(); h.waitTurn("量重畫時間"); }
  const srv = arg("--url") ? { url: arg("--url") } : await U.startServer(await U.freePort()), B = await U.openBrowser(true), E = c => B.evaluate(c); let bad = 0;
  try {
    for (const [name, w, h, ph, slow] of SIZES) for (const k of want) for (const add of css ? ["", css] : [""]) {
      await B.send("Emulation.setCPUThrottlingRate", { rate: 1 }); await B.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: ph ? 2 : 1, mobile: !!ph });
      const at = "f=" + Date.now(), id = /#(\w+)/.exec(ROOMS[k])[1]; await B.send("Page.navigate", { url: "about:blank" }); await sleep(80); await B.send("Page.navigate", { url: `${srv.url}/?${at}${ROOMS[k][0] === "#" ? "" : "&"}${ROOMS[k]}` });
      let ok = false; for (let i = 0; i < 150 && !ok; i++) { await sleep(200); ok = await E(`location.search.includes("${at}")&&document.body.dataset.screen==="${id}"&&!!document.querySelector('#room .screen')`).catch(() => false); }
      if (!ok) { bad++; console.log(`✗ ${name}｜${k}：畫面沒有出來`); break; }
      await sleep(2500); await B.send("Emulation.setCPUThrottlingRate", { rate: slow });
      try { if (add) await E(`document.head.append(Object.assign(document.createElement("style"),{textContent:${JSON.stringify(add)}}));1`); const r = await E(RUN(PEPES)), f = x => x.toFixed(0); console.log(`  ${name}｜${k}${add ? "（加樣式）" : ""}｜佩佩 ${r.now} 隻｜一次 ${f(r.mid)} 毫秒（組 ${f(r.make)}、排版和畫 ${f(r.lay)}），最慢 ${f(r.max)}｜${r.nodes} 個元素${r.screen === id ? "" : `｜✗ 跑到 ${r.screen}`}`); } catch (e) { bad++; console.log(`✗ ${name}｜${k}：${e.message.split("\n")[0]}`); }
    }
  } finally { B.close(); if (srv.proc) srv.proc.kill(); }
  console.log(bad ? `有 ${bad} 間沒量到` : "都量完了"); process.exit(bad ? 1 : 0);
})().catch(e => { console.error("✗ " + e.stack); process.exit(1); });
