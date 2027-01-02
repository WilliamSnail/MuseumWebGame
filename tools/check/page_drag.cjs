// 書拉著翻（01-02）：滑鼠抓紙邊、手指橫著拉，真的按下去拉一遍，看翻過去、彈回來、捲頁、取消各種情形對不對，順便照相、量快慢。
// 用法：npm run cloud -- ui --screens 圖書館:拉著翻 --photos 資料夾（在 GitHub 上跑）；本機：node tools/check/page_drag.cjs [--out 資料夾] [--slow 4] [--url 網址]
//   --slow 4：處理器放慢四倍再量；--n 20：開關幾次看有沒有收乾淨。改了 core/ui_pageturn.js、fx/page_3d.js、bookReader 就跑
"use strict";
const fs = require("fs"), path = require("path"), U = require("./ui_check.cjs"), { within, autopsy } = require("../dev/stuck_scene.cjs");
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; }, out = arg("--out", path.join(__dirname, "..", "..", ".claude/拉著翻頁")), SLOW = +arg("--slow", 1), N = +arg("--n", 20); fs.mkdirSync(out, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let bad = 0; const say = (ok, t) => { if (!ok) bad++; console.log((ok ? "✓ " : "✗ ") + t); };
// 沒有顯示卡的機器遊戲會自己不演：假裝有
const HOOK = `(()=>{window.__errs=[];addEventListener('error',e=>{if(!/^ResizeObserver loop/.test(e.message))__errs.push(e.message)});addEventListener('unhandledrejection',e=>__errs.push('沒接住 '+(e.reason&&e.reason.message||e.reason)));
const P=WebGL2RenderingContext.prototype,g=P.getParameter;P.getParameter=function(k){return k===37446||k===7937?'測試用的顯示卡':g.call(this,k)};
window.__gaps=[];let l=0;const f=t=>{if(l)__gaps.push(t-l);l=t;requestAnimationFrame(f)};requestAnimationFrame(f)})()`;
const SIZES = [["電腦", 1366, 650, 0], ["大電腦", 1707, 850, 0], ["手機", 375, 740, 1], ["小手機", 360, 640, 1]];
(async () => {
  { const h = require("../dev/heavy.cjs"); h.low(); h.waitTurn("拉著翻頁照相"); }
  const srv = arg("--url") ? { url: arg("--url") } : await U.startServer(await U.freePort()), B = await U.openBrowser(false, ["--enable-unsafe-swiftshader"]); let at = "";
  const limit = async (p, what) => { const r = await within(B.again = p, 60000); if (r.e) throw new Error(r.e); if (!r.late) return r.v; await within(autopsy(B, at + "；" + what), 120000); throw new Error(at + "：瀏覽器不回應"); };
  const send = (m, p) => limit(B.send(m, p), m), E = c => limit(B.evaluate(c), "看畫面");
  const until = async (js, ms) => { const t = Date.now(); while (Date.now() - t < ms) { if (await E(js)) return true; await sleep(50); } return false; };
  const pic = async n => { const r = await send("Page.captureScreenshot", { format: "jpeg", quality: 88 }); fs.writeFileSync(path.join(out, n + ".jpg"), Buffer.from((r.result || r).data, "base64")); };
  const num = () => E("document.querySelector('.page-n').textContent"), clean = "!document.querySelector('.page-air,.gl-over')&&document.querySelectorAll('.book .page').length===1&&document.querySelector('.book .page').style.display!=='none'&&!document.querySelector('.book.dragging')";
  const words = () => E("document.querySelector('.book .page').textContent.slice(0,24)");
  try {
    await send("Page.addScriptToEvaluateOnNewDocument", { source: HOOK });
    const only = arg("--only", "") && arg("--only").split(",");
    for (const [n, w, h, ph] of SIZES.filter(s => !only || only.includes(s[0]))) {
      at = n; await send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: ph ? 2 : 1, mobile: !!ph }); await send("Emulation.setTouchEmulationEnabled", { enabled: !!ph, maxTouchPoints: ph ? 5 : 0 });
      await send("Page.navigate", { url: `${srv.url}/?d=${Date.now()}&mock#book` }); if (!await until("!!document.querySelector('.book .book-arrow.next')", 40000)) { say(false, n + "：書沒有打開"); continue; }
      await E("document.body.classList.add('orient-skip');import('/src/fx/page_3d.js').then(()=>1)");
      const hint = ph ? await until("!!document.querySelector('.page-air')", 4000) : true; if (ph) { say(hint, n + "：剛打開書，角翹一下當提示"); await sleep(420); await pic(n + "_提示"); say(await until(clean, 4000), n + "：提示自己收掉"); } else await sleep(900);
      if (SLOW > 1) await send("Emulation.setCPUThrottlingRate", { rate: SLOW });
      const b = await E("(()=>{const r=document.querySelector('.book').getBoundingClientRect();return{l:r.left,t:r.top,w:r.width,h:r.height}})()"), R = b.l + b.w - (ph ? 24 : 12), Lx = b.l + (ph ? 24 : 12), low = b.t + b.h * 0.6;
      const put = (type, x, y, timestamp) => ph ? send("Input.dispatchTouchEvent", { type: { down: "touchStart", move: "touchMove", up: "touchEnd", cancel: "touchCancel" }[type], touchPoints: type === "up" || type === "cancel" ? [] : [{ x, y }], timestamp }) : send("Input.dispatchMouseEvent", { type: { down: "mousePressed", move: "mouseMoved", up: "mouseReleased" }[type], x, y, button: "left", buttons: type === "up" ? 0 : 1, clickCount: 1, timestamp });
      const drag = async (x0, y0, x1, y1, { ms = 500, steps = 20, rest = 250, shots } = {}) => { await put("down", x0, y0); for (let i = 1; i <= steps; i++) { await put("move", x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps); await sleep(ms / steps); } await sleep(rest); if (shots) await pic(n + "_" + shots); };
      const settle = () => until(clean, 6000), p0 = await words();
      if (!ph) { await send("Input.dispatchMouseEvent", { type: "mouseMoved", x: R, y: low, button: "none", buttons: 0 }); await sleep(700); say(await E("!!document.querySelector('.page-air')"), n + "：滑鼠靠近，角翹起來"); await pic(n + "_靠近"); say((await words()) === p0, n + "：只是靠近，字沒有換"); }
      // 拉不到一半：彈回來，字、頁數都沒變
      await drag(R, low, b.l + b.w * 0.72, low - 40, { shots: "拉壹點" }); say(/^1／/.test(await num()), n + "：拉著的時候頁數不變"); await put("up", b.l + b.w * 0.72, low - 40); say(await settle() && /^1／/.test(await num()) && (await words()) === p0, n + "：不到一半，彈回來、字原樣");
      // 過一半：翻過去
      await E("__gaps.length=0"); await drag(R, low, b.l + b.w * 0.3, low - 90, { ms: 900, steps: 45, shots: "過壹半" }); await put("up", b.l + b.w * 0.3, low - 90); say(/^2／/.test(await num()), n + "：過一半放手就翻到第 2 頁"); say(await settle() && (await words()) !== p0, n + "：翻完收乾淨、字換了");
      const gaps = await E("__gaps.slice().sort((a,b)=>a-b)"); console.log(`  ${n}${SLOW > 1 ? `（處理器放慢 ${SLOW} 倍）` : ""}：一格中間 ${gaps[gaps.length >> 1].toFixed(0)} 毫秒、九成五 ${gaps[Math.floor(gaps.length * 0.95)].toFixed(0)}、最長 ${gaps[gaps.length - 1].toFixed(0)}`);
      // 往回拉
      const p1 = await words(); await drag(Lx, low, b.l + b.w * 0.45, low - 30, { shots: "往回" }); await put("up", b.l + b.w * 0.45, low - 30); await settle(); const mid = await num(); if (/^2／/.test(mid)) { await drag(Lx, low, b.l + b.w * 0.7, low - 30); await put("up", b.l + b.w * 0.7, low - 30); } say(await settle() && /^1／/.test(await num()) && (await words()) === p0 && p1 !== p0, n + "：往回拉，回到第 1 頁");
      // 甩：只拉一小段，很快。每一點自己帶時間（真的手指也是照碰到的時間算），不然機器忙的時候送得慢，就不是甩了
      const t0 = Date.now() / 1000; await put("down", R, low, t0); for (let i = 1; i <= 4; i++) await put("move", R - b.w * 0.05 * i, low, t0 + i * 0.016); await put("up", R - b.w * 0.2, low, t0 + 0.07); say(await settle() && /^2／/.test(await num()), n + "：甩得快，拉一小段也翻"); await E("document.querySelector('.book-arrow.prev').click()"); await settle();
      if (ph) { // 直的是捲頁；拉到一半被取消
        await drag(b.l + b.w / 2, low, b.l + b.w / 2 + 12, low - 160, {}); say(!await E("!!document.querySelector('.page-air')"), n + "：直的拉是捲頁，不翻"); await put("up"); say(/^1／/.test(await num()), n + "：捲完還在第 1 頁");
        await drag(b.l + b.w * 0.6, b.t + b.h * 0.4, b.l + b.w * 0.25, b.t + b.h * 0.4, { shots: "中間拉" }); say(await E("!!document.querySelector('.page-air')"), n + "：字的中間橫著拉也可以"); await put("cancel"); say(await settle() && /^1／/.test(await num()) && (await words()) === p0, n + "：拉到一半被取消，彈回原樣");
      } else { // 字上面是選字，不翻
        const t = await E("(()=>{const r=document.querySelector('.book .page p').getBoundingClientRect();return[r.left+8,r.top+r.height/2,Math.min(r.right-8,r.left+220)]})()"); await drag(t[0], t[1], t[2], t[1]); await put("up", t[2], t[1]); say(!!await E("String(getSelection())") && /^1／/.test(await num()) && await E(clean), n + "：在字上面拉是選字，不翻"); await E("getSelection().removeAllRanges()");
        await drag(R, low, b.l + b.w * 0.5, low); await E("document.querySelector('.book').dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}))"); await put("up", b.l + b.w * 0.5, low); say(await settle() && /^2／/.test(await num()), n + "：拉到一半按鍵盤，只翻一頁"); await E("document.querySelector('.book-arrow.prev').click()"); await settle();
      }
      // 拉到一半書收起來；反覆開關
      const mem = "(async()=>{const S=await import('/src/fx/gl_stage.js'),m=S.glOverlay().ren.info.memory;return[m.geometries,m.textures]})()", m0 = await E(mem); let most = 0;
      for (let i = 0; i < N; i++) { await E(`(()=>{const b=document.querySelector('.book'),r=b.getBoundingClientRect(),e=(t,x)=>b.dispatchEvent(new PointerEvent(t,{pointerId:9,isPrimary:true,pointerType:'touch',clientX:r.left+r.width*x,clientY:r.top+r.height*.6,bubbles:true}));e('pointerdown',.9);e('pointermove',.8);e('pointermove',.5);return 1})()`); await sleep(60); most = Math.max(most, (await E(mem))[0]); await E(i % 2 ? "window.dispatchEvent(new Event('resize'))" : "document.querySelector('.book').dispatchEvent(new PointerEvent('pointercancel',{pointerId:9,isPrimary:true,bubbles:true}))"); if (!await settle()) { say(false, n + "：第 " + i + " 次沒收乾淨"); break; } }
      const m1 = await E(mem); say(most > m0[0] && m1[0] <= m0[0] && m1[1] <= m0[1] && /^1／/.test(await num()), `${n}：拉了又收 ${N} 次沒有漏（形狀 ${m0[0]}→拉著 ${most}→${m1[0]}、貼圖 ${m0[1]}→${m1[1]}）`);
      await drag(R, low, b.l + b.w * 0.6, low, { rest: 60 }); await E("document.querySelector('.book').remove()"); await sleep(400); await put("up", b.l + b.w * 0.6, low); say(!await E("!!document.querySelector('.page-air,.gl-over')"), n + "：拉到一半書不見了，收得乾淨");
      // 每週的書（有「哪一週」那行小字）：讀完只算一次。拉到最後一頁又放回去不算，真的翻過去才算
      await send("Page.navigate", { url: `${srv.url}/?e=${Date.now()}&mock#book` }); await until("location.search.includes('?e=')&&!!document.querySelector('.book .book-arrow.next')", 40000); await E("document.body.classList.add('orient-skip');import('/src/fx/page_3d.js').then(()=>1)");
      if (!await E("(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));document.querySelector('.book-back').click();await W(300);const b=document.querySelector('.og-bk');if(!b)return false;b.click();await W(2200);return !!document.querySelector('.book .book-from')})()")) { say(false, n + "：每週的書沒有打開"); continue; }
      const chips = () => E("document.querySelectorAll('.gain-chip').length"), top = () => E("document.querySelector('.book .page').scrollTop"), turn = async () => { await drag(R, low, b.l + b.w * 0.25, low); await put("up", b.l + b.w * 0.25, low); await settle(); };
      const last = await E("(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),n=+document.querySelector('.page-n').textContent.split('／')[1];for(let i=0;i<n-2;i++){document.querySelector('.book-arrow.next').click();await W(60)}return n})()"); await settle();
      await E("(()=>{const p=document.querySelector('.book .page');p.lastElementChild.style.paddingBottom='700px';p.scrollTop=24;return 1})()"); const n0 = await num(), w0 = await words(); // 撐長一點，量捲到一半的時候
      await drag(R, low, b.l + b.w * 0.7, low - 20, { shots: "每週的書" }); const held = await chips(); await put("up", b.l + b.w * 0.7, low - 20); await settle(); say(held === 0 && await chips() === 0 && await num() === n0, n + "：最後一頁只露出來又放回去，不算讀完"); say(await words() === w0 && await top() === 24, n + "：彈回來還捲在原來的地方");
      if (ph) { await drag(b.l + b.w / 2, b.t + b.h * 0.7, b.l + b.w / 2 + 10, b.t + b.h * 0.4); await put("up"); await sleep(300); say(await top() > 60 && await num() === n0, `${n}：直的拉真的會捲（捲到 ${await top()}）`); }
      await turn(); const once = await chips(), fresh = await top(); await E("document.querySelector('.book-arrow.prev').click()"); await settle(); await turn(); const again = await chips(); say(last > 1 && once === 1 && again === 1 && (await num()).startsWith(last + "／"), `${n}：翻到最後一頁才算讀完，只算一次（${once}、${again}）`); say(fresh === 0, n + "：新的一頁從頭開始");
      // 附頁鎖著的書（禁書）、策展手記：假玩家打不開，直接用同一個 bookReader 翻開
      const open = js => E(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms)),{bookReader}=await import('/src/core/ui_room.js'),box=document.querySelector('.book').parentElement;window.__end=0;${js};await W(1800);return document.querySelector('.page-n').textContent})()`), look = () => E("(()=>{const q=x=>document.querySelectorAll('.book '+x).length;return [document.querySelector('.page-n').textContent,q('.page'),q('.page.locked'),q('.page-lock-t'),q('.pl-aside'),window.__end].join(' ')})()");
      await open("bookReader(box,'附頁',['第一頁的字',{locked:true,text:'還沒拿到'}],{asideAt:0,aside:'(小字)',onEnd:()=>{__end++}})"); await settle(); const k0 = await look(); await drag(R, low, b.l + b.w * 0.25, low, { shots: "附頁" }); const k1 = await look(); await put("up", b.l + b.w * 0.25, low); await settle(); const k2 = await look(); await drag(Lx, low, b.l + b.w * 0.8, low); await put("up", b.l + b.w * 0.8, low); await settle(); const k3 = await look();
      say(k0 === "1／2 1 0 0 1 0" && /^1／2 2 1 1 1 0$/.test(k1) && k2 === "2／2 1 1 1 0 1" && /^1／2 1 0 0 1 /.test(k3), `${n}：附頁鎖著、第一頁的小字，拉過去拉回來都對（${[k0, k1, k2, k3].join("｜")}）`);
      const m = await open(`const S=await import('/@fs/${require("path").join(__dirname, "../..").replace(/\\/g, "/")}/shared/story/themeshow.js'),N=Object.values(S.SHOW_NOTES).find(x=>x.pages.length>1);bookReader(box,N.title,N.pages,{onEnd:()=>{__end++}})`); await settle(); await turn(); say(m && (await num()).startsWith("2／"), n + "：策展手記也拉得過去（" + m + "）");
      const errs = await E("__errs.join('｜')"); say(!errs, n + "：沒有出錯 " + errs); if (SLOW > 1) await send("Emulation.setCPUThrottlingRate", { rate: 1 });
    }
    // 沒有顯示卡：沒有紙，手勢照樣換頁，只換字（分兩份跑的時候跟電腦那份）
    if (!only || only.includes("電腦")) { at = "沒有顯示卡"; await send("Page.addScriptToEvaluateOnNewDocument", { source: "(()=>{const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(k,...a){return /webgl/.test(k)?null:g.call(this,k,...a)}})()" }); await send("Page.navigate", { url: `${srv.url}/?g=${Date.now()}&mock#book` }); await until("location.search.includes('?g=')&&!!document.querySelector('.book .book-arrow.next')", 40000); await sleep(1500);
    const swipe = d => E(`(()=>{const b=document.querySelector('.book'),r=b.getBoundingClientRect(),e=(t,x)=>b.dispatchEvent(new PointerEvent(t,{pointerId:9,isPrimary:true,pointerType:'touch',clientX:r.left+r.width*.5+x,clientY:r.top+r.height*.5,bubbles:true}));e('pointerdown',0);e('pointermove',${d / 2});e('pointermove',${d});const air=!!document.querySelector('.page-air');e('pointerup',${d});return document.querySelector('.page-n').textContent+(air?'有紙':'')})()`);
    const f = [await swipe(-25), await swipe(-80), await swipe(80)]; say(/^1／\d+$/.test(f[0]) && /^2／\d+$/.test(f[1]) && /^1／\d+$/.test(f[2]) && !await E("__errs.join('｜')"), "沒有顯示卡：橫著滑照樣換頁，滑太短不換（" + f.join("、") + "）"); }
  } finally { B.close(); if (srv.proc) srv.proc.kill(); }
  console.log(bad ? `有 ${bad} 件不對` : "都對"); process.exit(bad ? 1 : 0);
})().catch(e => { console.error("✗ " + e.stack); process.exit(1); });
