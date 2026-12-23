// 地下收藏庫（單人）的亂按實測：調暗灰階、演的時候亂按、連按結束回合、演到一半按上去、切走再回來、背景重畫、WebGL 掉了、離開再進來。要先開 dev server。
//   node tools/check/crate_abuse.cjs --port 5173 [--size 375x740] [--out 資料夾]
const fs = require("fs"), path = require("path"), os = require("os");
const { open, sleep } = require("./crate_check.cjs");
const heavy = require("../dev/heavy.cjs"); heavy.low(); heavy.waitTurn("地下亂按實測"); // 低優先、跟別的大量計算排隊
const val = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; };
const PORT = val("--port", "5173"), [W, H] = val("--size", "375x740").split("x").map(Number), OUT = val("--out", path.join(os.tmpdir(), "crate_shots"));
fs.mkdirSync(OUT, { recursive: true });
const out = f => path.join(OUT, f), url = `http://localhost:${PORT}/?x=1#crate:board`;
const HELP = `window.__t={w:ms=>new Promise(r=>setTimeout(r,ms)),idle:async()=>{for(let i=0;i<150&&__board&&__board.busy;i++)await __t.w(100);return !(__board&&__board.busy)},
 state:()=>{const s=__board.s;return {mode:s.mode,round:s.round,over:s.over,san:s.players[0].san,u:s.units.map(u=>u.id+':'+u.x+','+u.y+':'+u.hp).join(' ')}},
 alarm:async()=>{for(const p of [[3,4],[3,3],[4,3],[4,2]]){if(__board.s.mode==='turn')break;__board.tap(p[0],p[1]);await __t.w(200);await __t.idle()}return __board.s.mode},
 alive:()=>({card:!!document.querySelector('.crate-veil:not([hidden]) .crate-card'),board:!!document.querySelector('.crate-scene'),canvas:!!document.querySelector('.crate-scene canvas'),busy:__board&&__board.busy,text:(document.querySelector('.crate-veil:not([hidden]) h2')||{}).textContent||''}),
 spam:async(n)=>{for(let i=0;i<n;i++){const bs=[...document.querySelectorAll('.crate-mate,.crate-act,.crate-end,.crate-undo')].filter(b=>b.tagName==='BUTTON');const b=bs[(i*7)%bs.length];b&&b.click();__board&&__board.tap(i%7,(i*3)%8);document.dispatchEvent(new KeyboardEvent('keydown',{key:['1','2','3','Enter','Tab','z','Escape'][i%7]}));await __t.w(25)}}};1`;
async function boot() {
  const B = await open(url, W, H);
  if (!(await B.until("window.__board && !__board.busy", 40000))) throw new Error("進不了場景");
  await B.run("document.body.classList.add('orient-skip')"); await B.run(HELP); await sleep(300);
  return B;
}
const J = async (B, c) => JSON.stringify(await B.run(c));
async function part(name, fn) { let B; try { B = await boot(); await fn(B); console.log("　" + name + " 出錯：", B.errs.length ? B.errs.slice(0, 2).join("｜").slice(0, 300) : "沒有"); } catch (e) { console.log(name, "壞了", e.message.slice(0, 300)); } finally { if (B) B.close(); await sleep(500); } }
(async () => {
  await part("調暗灰階", async B => {
    console.log("進回合", await J(B, "__t.alarm()"), await J(B, "__t.state()"));
    await B.run("document.querySelectorAll('.crate-say-x').forEach(b=>b.click())"); await sleep(1600);
    await B.shot(out(`t_${W}.png`));
    await B.run("document.querySelector('.crate').style.filter='grayscale(1)'"); await sleep(300); await B.shot(out(`t_${W}_gray.png`));
    await B.run("document.querySelector('.crate').style.filter='brightness(0.45)'"); await sleep(300); await B.shot(out(`t_${W}_dim.png`));
  });
  await part("演的時候亂按", async B => {
    await B.run("__t.alarm()");
    console.log("亂按前", await J(B, "__t.state()"));
    await B.run("(async()=>{document.querySelector('.crate-end').click();await __t.w(50);document.querySelector('.crate-end').click();await __t.spam(80)})()");
    await B.run("__t.idle()"); await sleep(1000);
    console.log("亂按後", await J(B, "__t.state()"), await J(B, "__t.alive()"));
  });
  await part("連按結束回合", async B => {
    await B.run("__t.alarm()"); await B.run("(async()=>{for(let i=0;i<40;i++){document.querySelector('.crate-end')?.click();await __t.w(30)}})()");
    await B.run("__t.idle()"); await sleep(800); console.log("連按 40 下後", await J(B, "__t.state()"), await J(B, "__t.alive()"));
  });
  await part("演到一半按上去", async B => {
    await B.run("__t.alarm()");
    console.log("按上去時", await J(B, "(async()=>{const e=document.querySelector('.crate-end');e.click();await __t.w(60);if(e.classList.contains('sure'))e.click();await __t.w(250);const busy=__board.busy;document.querySelector('.crate-scene .crate-back').click();await __t.w(100);return {busy,stillBoard:!!document.querySelector('.crate-scene')}})()"));
    await B.run("__t.idle()"); await sleep(800);
    console.log("演完後", await J(B, "__t.alive()"));
    console.log("再按一次上去", await J(B, "(async()=>{document.querySelector('.crate-scene .crate-back')?.click();await __t.w(1500);return {board:!!document.querySelector('.crate-scene'),home:!!document.querySelector('.crate-home'),card:(document.querySelector('.crate-card h2')||{}).textContent||''}})()"));
  });
  await part("切走再回來", async B => {
    await B.run("__t.alarm()");
    await B.run("(()=>{const e=document.querySelector('.crate-end');e.click();if(e.classList.contains('sure'))e.click()})()"); await sleep(150);
    // 不用 Page.setWebLifecycleState 凍結：開發伺服器斷線接回會自己重載整頁，測到的不是遊戲
    await B.run("Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'))"); await sleep(1500);
    await B.run("Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});document.dispatchEvent(new Event('visibilitychange'))");
    console.log("回來後能收尾", await J(B, "__t.idle()"), await J(B, "__t.alive()"), await J(B, "__t.state()"));
  });
  await part("背景資料重畫", async B => {
    await B.run("__t.alarm()");
    console.log("重畫前", await J(B, "__t.state()"));
    console.log("演到一半重畫", await J(B, "(async()=>{const m=await import('/src/core/ui_core.js');window.__old=document.querySelector('.crate-scene');const e=document.querySelector('.crate-end');e.click();if(e.classList.contains('sure'))e.click();await __t.w(200);m.rerender();await __t.w(100);m.refreshQuiet();await __t.w(600);await __t.idle();return {same:window.__old===document.querySelector('.crate-scene'),canvas:!!document.querySelector('.crate-scene canvas')}})()"), await J(B, "__t.state()"));
    await B.shot(out(`t_${W}_rerender.png`));
  });
  await part("WebGL 掉了", async B => {
    await B.run("__t.alarm()");
    console.log("掉了以後", await J(B, "(async()=>{const c=document.querySelector('.crate-scene canvas'),g=c.getContext('webgl2')||c.getContext('webgl');g.getExtension('WEBGL_lose_context').loseContext();await __t.w(1500);return {title:(document.querySelector('.crate-card h2')||{}).textContent||'',board:!!document.querySelector('.crate-scene')}})()"));
    console.log("再打開", await J(B, "(async()=>{const b=document.querySelector('.crate-card button');b&&b.click();await __t.w(4000);return {home:!!document.querySelector('.crate-home'),canvas:!!document.querySelector('.crate-stage canvas'),err:(document.querySelector('.crate-wait')||{}).textContent||''}})()"));
    await B.shot(out(`t_${W}_lost.png`));
  });
  await part("離開再進來", async B => {
    console.log("回大廳又進來", await J(B, "(async()=>{const m=await import('/src/core/ui_core.js');await __t.alarm();m.go('lobby',{}, {action:false});await __t.w(600);const gone=!document.querySelector('.crate');m.go('crate',{},{action:false});await __t.w(4000);return {gone,home:!!document.querySelector('.crate-home'),headHidden:document.body.className}})()"));
    await B.shot(out(`t_${W}_reenter.png`));
  });
  process.exit(0);
})();
