// 地下收藏庫（單人）的自動玩家：只透過畫面上的隊員卡、點格子、動作鈕、結束回合玩。要先開 dev server。
//   node tools/check/crate_bot.cjs --port 5173 [--ways push,find,talk] [--times 3] [--flat] [--size 375x740] [--out 資料夾]
//     [--scene r-1a,b3-long | all | home]  不寫＝B1 那一場；all＝常設場景（shared/cellar/scene_pool.js）全部；home＝木箱頁現在列的每個地方（今天的、小房間、試煉、直接探索），真的從木箱頁點進去。跑壞的最後列出來、回傳 1
// 沒有怪物的小房間：走到那樣東西旁邊按「看看」，卡片選一項、看結果、按「回到地面」。push、find、talk 在這裡是選第一、二、三項。
// 每場印出：按了幾下、哪個動作按幾次、卡住幾次、回合、輸贏、理智、血。兩個人以上的用 crate_party.cjs。
// 它是照固定順序的貪心走法：高台、缺角多的場景常打不過。打不過不代表場景壞了，難度看 tools/content/scene/scene_play.cjs。
const fs = require("fs"), path = require("path"), os = require("os");
const { open, sleep, roomCard } = require("./crate_check.cjs");
const heavy = require("../dev/heavy.cjs"); heavy.low(); heavy.waitTurn("地下自動玩家"); // 低優先、跟別的大量計算排隊
const val = (k, d) => { const i = process.argv.indexOf(k); return i < 0 ? d : process.argv[i + 1]; };
const PORT = val("--port", "5173"), [W, H] = val("--size", "375x740").split("x").map(Number), OUT = val("--out", path.join(os.tmpdir(), "crate_shots"));
fs.mkdirSync(OUT, { recursive: true });
const ROOT = path.resolve(__dirname, "..", "..").split(path.sep).join("/"), WAYS = val("--ways", "push,find,talk"), TIMES = +val("--times", 1), flat = process.argv.includes("--flat") ? "flat" : "";
const BOT = `window.__bot=async way=>{
const R=await import('/@fs/${ROOT}/shared/cellar/board.js');
const w=ms=>new Promise(r=>setTimeout(r,ms)),$=q=>document.querySelector(q),st={way,clicks:0,acts:{},stuck:0,walkFail:0,rounds:0,why:{}};
const B=()=>window.__board,S=()=>B().s,over=()=>!!$('.crate-card')&&!$('.crate-veil').hidden;
const idle=async()=>{for(let i=0;i<150&&B()&&B().busy;i++)await w(100);if(B()&&B().busy)st.stuck++};
const click=async el=>{el.click();st.clicks++;await w(60);await idle()};
const get=id=>S().units.find(u=>u.id===id&&!u.gone);
// 這場要打的那隻：照規則自己的算法（bdMain：順便多出來的、牠生出來的不算），怪叫什麼名字都找得到
const main=()=>R.bdMain(S()),boss=()=>main().find(f=>!f.gone&&!f.quiet)||main().find(f=>!f.gone)||main()[0];
const cards=()=>[...document.querySelectorAll('.crate-mate')];
const select=async id=>{const ids=R.bdUs(S()).map(u=>u.id);const c=cards()[ids.indexOf(id)];if(c)await click(c)};
// 拿著牠缺的東西要送回去：只比直線距離，遇到高台、缺角會在同一邊來回。改比「再走幾步到得了」。
const turnsTo=(u,q,score)=>{let front=[q];const seen=new Set([q.x+','+q.y]);for(let k=0;k<5;k++){if(front.some(c=>score(c)===0))return k;const next=[];for(const c of front)for(const r of R.bdReach(S(),Object.assign({},u,{x:c.x,y:c.y}))){const key=r.x+','+r.y;if(!seen.has(key)){seen.add(key);next.push(r)}}front=next}return 5};
const walk=async(id,score,far)=>{const u=get(id);if(!u||over())return;if(S().mode==='turn'&&u.moved)return;const D=R.bdDanger(S()),cells=R.bdReach(S(),u).concat([{x:u.x,y:u.y,c:0}]);
 // 高的怪物立在前面，後面那格點下去點到的是牠、走不過去：跟真人一樣換別格
 const clickable=q=>{if(q.x===u.x&&q.y===u.y||!B().view.pick)return true;const [cx,cy]=B().view.at(q.x,q.y,0),p=B().view.pick(cx,cy);return !(p&&p.unit)};
 const best=cells.filter(clickable).map(q=>[score(q)+(far?turnsTo(u,q,score)*100:0)+D.filter(d=>d.x===q.x&&d.y===q.y).reduce((a,d)=>a+(d.n==null?2:d.n+d.san),0)*(id==='you'?30:6)+q.c*.05,q]).sort((a,b)=>a[0]-b[0])[0][1];
 if(best.x===u.x&&best.y===u.y)return;B().tap(best.x,best.y);st.clicks++;await w(150);await idle();const n=get(id);if(n&&(n.x!==best.x||n.y!==best.y))st.walkFail++};
const press=async k=>{const b=document.querySelector('.crate-acts button.k-'+k+':not(.no)');if(!b||over())return false;st.acts[k]=(st.acts[k]||0)+1;await click(b);return true};
const dist=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.y-b.y);
for(let i=0;i<60&&!over();i++){
 await idle();if(over())break;const turn=S().mode==='turn';if(turn)st.rounds=S().round;
 // 過了（或本來就沒有怪物）但這一場要走去某樣東西才算完（goalAt）
 if(S().goalAt&&(S().settled||!main().length)){const g=S().things.find(t=>t.id===S().goalAt);await select('you');await walk('you',q=>Math.abs(dist(q,g)-1)*10);await press('see');continue}
 const need=(S().ways.find(w=>w.kind==='find')||{}).need,tag=S().things.find(t=>t.id===need),crates=R.bdFoes(S()).filter(f=>f.minion||f.id!==boss().id);
 for(const id of R.bdUs(S()).map(u=>u.id)){if(over())break;let u=get(id);if(!u||u.down)continue;await select(id);const b=boss();if(!b||b.quiet)break;
  let target=b,want=1;
  if(way==='push'&&id==='you'){want=3}
  if(way==='find'&&tag){const holder=tag&&tag.held;if(!holder){if(id==='p1'){target=tag;want=0}else{want=3}}else if(holder!==id){want=id!=='you'?1:3;if(crates[0]&&id!=='you')target=crates[0]}}
  if(way==='talk'){if(id==='you'){want=b.known?2:3}else if(crates[0]){target=crates[0]}else want=2}
  await walk(id,q=>Math.abs(dist(q,target)-want)*10,way==='find'&&tag&&tag.held===id);u=get(id);if(!u||over())continue;
  await press('help');
  if(way==='find'&&tag&&tag.held===id){await press('use')}
  if(way==='talk'){if(id==='you'){if(!b.known){R.bdMain(S()).length&&await press('look')}else await press('talk')}else{await press('calm')}}
  if(id!=='you'&&!(way==='find'&&tag&&tag.held===id)){if(way==='push'){if(!await press('big'))await press('push')}else if(crates.length)await press('push');else if(way==='find'){if(!await press('push'))await press('calm')}}
  await press('cheer');if(way==='push')await press('shove');
 }
 if(over())break;
 if(S().mode==='turn'){const e=$('.crate-end');await click(e);if(e.classList.contains('sure')||/再按|確定/.test(e.textContent))await click(e);await idle()}
 else await walk('you',q=>Math.abs(dist(q,way==='find'&&tag&&!tag.held?tag:boss())-(way==='talk'?3:way==='find'?0:1))*10+i*0);
}
await w(600);st.over=S().over;st.how=S().how;st.round=S().round;st.san=S().players[0].san;st.hp=R.bdUs(S()).map(u=>u.hp+(u.down?'倒':''));st.bossHp=boss()&&boss().hp;st.title=$('.crate-card h2')&&$('.crate-card h2').textContent;if(S().things.some(t=>t.id===S().goalAt&&t.room))st.room=true;return st};`;
const HOME = "!!window.__crate && !__crate.busy && !document.querySelector('.crate-room') && !!document.querySelector('.crate-side .crate-go')", PLACE = "[...document.querySelectorAll('.crate-place')]";
(async () => {
  const want = val("--scene", "board"), bad = [], url = `http://localhost:${PORT}/?x=1${flat ? "&flat=1" : ""}#crate`; let scenes = want.split(",");
  if (want === "all") scenes = Object.keys((await import("../../shared/cellar/scene_pool.js")).SCENE_POOL);
  if (want === "home") { const B = await open(url, W, H); const on = await B.until(HOME, 40000); scenes = JSON.parse(await B.run(`JSON.stringify(${PLACE}.map(x=>x.innerText.replace(/\\s+/g,' ').trim()))`) || "[]"); B.close(); if (!on) throw new Error("木箱頁打不開"); if (!scenes.length) scenes = ["只有一個地方"]; console.log("木箱頁列了：" + scenes.join("、")); }
  for (const [at, scene] of scenes.entries()) for (const way of WAYS.split(",")) for (let g = 0; g < TIMES; g++) {
    let B; const tag = `${scene} ${way}`;
    try {
      B = await open(want === "home" ? url : `${url}:${scene}`, W, H);
      if (want === "home") { if (!(await B.until(HOME, 40000))) throw new Error("木箱頁打不開 " + B.errs[0]); await B.run(`(x=>x&&x.click())(${PLACE}[${at}])`); await sleep(500); await B.run("document.querySelector('.crate-side .crate-go').click()"); }
      if (!(await B.until("window.__board && !__board.busy", 30000))) throw new Error("進不了場景 " + B.errs[0]);
      await B.run("document.body.classList.add('orient-skip')"); await sleep(300);
      await B.run(BOT + "1");
      const r = await B.run(`__bot('${way}').catch(e=>({err:String(e&&e.stack||e)}))`);
      await B.shot(path.join(OUT, `bot_${W}_${scene.replace(/\s/g, "_")}_${way}${g}${flat}.png`));
      if (r && r.room && r.over === "win") { // 小房間：卡片選一項、看結果、回到地面
        await B.until("!!document.querySelector('.crate-room .crate-choice')", 15000); r.room = await roomCard(B, Math.max(0, ["push", "find", "talk"].indexOf(way))); await B.shot(path.join(OUT, `bot_${W}_${scene.replace(/\s/g, "_")}_${way}${g}${flat}_結果.png`));
        await B.run("(x=>x&&x.click())(document.querySelector('.crate-room .crate-go'))"); r.back = await B.until(HOME, 20000); if (!r.room.ok || !r.back) bad.push(`${tag}：${r.room.ok ? "按了回到地面，沒有回到木箱頁" : "卡片沒有走到結果"}`);
      }
      if (!r || r.err || !r.over) bad.push(`${tag}：${(r && r.err) || "走了 60 步還沒結束"}`); else if (B.errs.length) bad.push(`${tag}：${B.errs[0].slice(0, 120)}`);
      console.log(tag, `${W}x${H}`, flat || "3d", JSON.stringify(r), B.errs.length ? "錯誤:" + B.errs[0].slice(0, 200) : "");
      if (r && r.over && r.over !== "win") console.log("　沒打過：這支是貪心走法，不代表場景壞了（難度看 scene_play.cjs）");
    } catch (e) { bad.push(`${tag}：${e.message.slice(0, 120)}`); console.log(tag, "壞了", e.message.slice(0, 300)); }
    finally { if (B) B.close(); await sleep(500); }
  }
  console.log(bad.length ? `✗ ${bad.length} 場跑壞：\n` + bad.join("\n") : `✓ ${scenes.length} 個場景都跑完`);
  process.exit(bad.length ? 1 : 0);
})();
