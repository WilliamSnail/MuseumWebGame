// 裝置設了「減少動態」：賽馬和拆布包照樣演、演得完、按鈕不卡住（12-27；翊文：「現在大家不需要這個功能」）。
// 換帽子、蓋章、下注、翻頁、理智水波在 fx_shot.cjs（也是開著「減少動態」跑），大標誌在 casino_wait_check.cjs，畫面交換在 swap_check.cjs。
// 每一個指令最多等 60 秒：不回應就報是哪一步、印卡住的現場、停下來，算沒過（01-01：整份空等了 24 分鐘才被停，看不出停在哪）。
// 用法：npm run cloud -- ui --screens 減少動態（在 GitHub 上跑）；本機：node tools/check/motion_walk.cjs [--out 資料夾]
"use strict";
const fs = require("fs"), path = require("path"), U = require("./ui_check.cjs"), { within, autopsy } = require("../dev/stuck_scene.cjs");
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; }, out = arg("--out", path.join(__dirname, "..", "..", ".claude/減少動態")); fs.mkdirSync(out, { recursive: true });
const LATE = 60000, sleep = ms => new Promise(r => setTimeout(r, ms));
let bad = 0; const say = (ok, t) => { if (!ok) bad++; console.log((ok ? "✓ " : "✗ ") + t); };
const HOOK = `(()=>{window.__errs=[];addEventListener('error',e=>{if(!/^ResizeObserver loop/.test(e.message))__errs.push(e.message)});addEventListener('unhandledrejection',e=>__errs.push('沒接住 '+(e.reason&&e.reason.message||e.reason)));
const P=WebGL2RenderingContext.prototype,g=P.getParameter;P.getParameter=function(k){return k===37446||k===7937?'測試用的顯示卡':g.call(this,k)};})()`;
(async () => {
  { const h = require("../dev/heavy.cjs"); h.low(); h.waitTurn("減少動態照相"); }
  const srv = arg("--url") ? { url: arg("--url") } : await U.startServer(await U.freePort()), log = path.join(out, "瀏覽器.log"), B = await U.openBrowser(false, ["--enable-unsafe-swiftshader", "--enable-logging", "--log-file=" + log]); B.log = log;
  let at = "開瀏覽器"; const stuck = async (p, what) => { const t = Date.now(), r = await within(B.again = p, LATE); if (r.e) throw new Error(r.e); if (!r.late) return r.v; await within(autopsy(B, `${at}；${what} 等了 ${Math.round((Date.now() - t) / 1000)} 秒`), 120000); throw Object.assign(new Error(`${at}：瀏覽器不回應，停在這裡，後面的沒有量`), { stuck: true }); };
  const send = (m, p) => stuck(B.send(m, p), m), E = c => stuck(B.evaluate(c), "看畫面");
  try {
    await send("Page.addScriptToEvaluateOnNewDocument", { source: HOOK });
    await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
    const until = async (js, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (await E(js).catch(e => { if (e.stuck) throw e; return false; })) return true; await sleep(100); } return false; };
    const pic = async n => { const r = await send("Page.captureScreenshot", { format: "jpeg", quality: 88 }); fs.writeFileSync(path.join(out, n + ".jpg"), Buffer.from((r.result || r).data, "base64")); };
    const open = async (q, name) => { const mark = "f=" + Date.now(); at = name + "（離開上一頁）"; await send("Page.navigate", { url: "about:blank" }); at = name; await sleep(80); await send("Page.navigate", { url: `${srv.url}/?${mark}&${q}` }); await until(`location.search.includes("${mark}")&&!!document.body`, 20000); await E("document.body.classList.add('orient-skip');1"); };
    const click = sel => E(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e||e.disabled)return false;e.click();return true})()`);
    for (const [n, w, h, ph] of [["電腦", 1366, 650, 0], ["手機", 375, 740, 1]]) {
      await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: ph ? 2 : 1, mobile: !!ph });
      say(await E("matchMedia('(prefers-reduced-motion: reduce)').matches"), n + "：瀏覽器現在是「減少動態」");
      // 賽馬：從倒數演到完。幾秒後還沒跑完＝有在演；最後要跑完
      await open("mock#race3d:play", n + "開賽馬"); const up = await until("!!window.__race&&!!document.querySelector('.race3d-demo')", 40000);
      await sleep(3000); await pic(n + "_賽馬中"); say(up && await E("!document.querySelector('.race3d-demo').dataset.done"), n + "：賽馬有在跑，不是直接跳到終點");
      say(await until("document.querySelector('.race3d-demo').dataset.done==='1'", 60000), n + "：賽馬跑得完");
      // 拆布包：掉下來、按「拆開」、演完「收起來」按得到、收得掉
      await open("mock#bundle:torch", n + "開布包"); const can = await until("(()=>{const g=document.querySelector('.bdl-go');return !!g&&!g.disabled&&!!window.__bundle})()", 40000);
      say(can && await E("!!document.querySelector('.bdl-stage canvas')"), n + "：布包是立體的"); await sleep(1200); await click(".bdl-go");
      say(await until("(()=>{const g=document.querySelector('.bdl.is-shown .bdl-go');return !!g&&!g.disabled})()", 30000), n + "：拆得開、按鈕能按"); await pic(n + "_布包開了");
      await click(".bdl-go"); say(await until("!document.querySelector('.bdl')", 20000), n + "：收得掉");
      const errs = await E("__errs.join('｜')"); say(!errs, n + "：沒有出錯 " + errs);
    }
  } finally { B.close(); if (srv.proc) srv.proc.kill(); }
  console.log(bad ? `有 ${bad} 件不對` : "都對"); process.exit(bad ? 1 : 0);
})().catch(e => { console.error("✗ " + e.stack); process.exit(1); });
