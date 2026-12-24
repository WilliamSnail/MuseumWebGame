// 地下重造：幾個人壹起下去，真的開幾個瀏覽器走壹遍（邀請 → 準備 → 進場 → 打完），比對每個人的畫面是不是同壹個狀態。
//   先開模擬器和網頁：npm run local -- --set 7 --port 5507；備帳號：npm run qa:user -- --set 7 --nick 甲,乙 --pepes 8
//   node tools/check/crate_party.cjs --port 5507 --users 甲,乙 [--trial 1 去試煉，每個人各做各的題目；2 第二個人自己不能練，只是陪著] [--npc 1] [--sizes 375x740,1440x960] [--out 資料夾] [--rounds 8] [--quit 2 第幾回合第二個人離開] [--idle 1 第二個人不按結束，等倒數] [--walk 1 照玩家的路從門口走進來，不跳過選職業和公佈欄] [--case 名字 進場以後走壹種狀況，名字見 crate_party_cases.cjs] [--limit 300 超過幾秒就收掉] [--hats 甲帽一,甲帽二/乙帽一,乙帽二 開場前把每個人的佩佩換成戴這些帽子的，進場後兩邊都要看得到]
// 每個人怎麼動用 shared/cellar/board_ai.js（跟場景試走、旅客同壹份），所以是真的在打，不是亂按。
// 每按壹顆鈕之前，先看它有沒有被別的東西蓋住（蓋住就報錯，寫是誰蓋的）。
// 量：進場花多久、壹個動作從按下去到別人看到多久、兩邊狀態壹不壹樣、有沒有出錯；圖放在 --out。
const fs = require("fs"), path = require("path"), os = require("os");
const { open, sleep } = require("./crate_check.cjs");
const { load } = require("../../test/load_shared.cjs");
const heavy = require("../dev/heavy.cjs"); heavy.low(); heavy.waitTurn("地下多人實測"); // 低優先、跟別的大量計算排隊
const args = process.argv.slice(2), val = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const PORT = val("--port", "5507"), USERS = val("--users", "甲,乙").split(","), SIZES = val("--sizes", "375x740,1440x960").split(",").map(x => x.split("x").map(Number)), NPC = +val("--npc", 0), TRIAL = +val("--trial", 0), OUT = val("--out", path.join(os.tmpdir(), "crate_party")), ROUNDS = +val("--rounds", 8), QUIT = +val("--quit", 0), IDLE = +val("--idle", 0), WALK = +val("--walk", 0), CASE = val("--case", ""), LIMIT = +val("--limit", 300), HATS = val("--hats", "").split("/").filter(Boolean).map(x => x.split(","));
const G = load(), J = JSON.stringify, bad = [], line = (ok, t) => { console.log((ok ? "✓ " : "✗ ") + t); if (!ok) bad.push(t); };
// 找到字開頭是 t 的按鈕，沒被蓋住才按。蓋住的記在 window.__cover
const click = t => `(()=>{const b=[...document.querySelectorAll("button")].filter(x=>x.getBoundingClientRect().width>0&&!x.disabled&&x.getAttribute("aria-disabled")!=="true").find(x=>x.textContent.trim().startsWith(${J(t)}));if(!b)return false;b.scrollIntoView({block:"nearest"});const r=b.getBoundingClientRect(),e=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);if(!e||!(b===e||b.contains(e))){(window.__cover=window.__cover||[]).push(${J(t)}+" 被 "+(e?(e.closest("[class]")||e).className:"畫面外面")+" 蓋住");return false}b.click();return true})()`;

// 身上只剩戴指定帽子的佩佩（模擬器的存檔直接改；要先有帳號）
async function wearHats() {
  const { toFs, fromFs, firestorePort } = require("../dev/emu/emu_doc.cjs"), base = `http://127.0.0.1:${firestorePort(+val("--set", 3))}/v1/projects/demo-pepe4/databases/(default)/documents`, H = { Authorization: "Bearer owner", "Content-Type": "application/json" };
  const get = async p => (await fetch(`${base}/${p}`, { headers: H })).json(), members = (await get("members")).documents || [];
  for (let i = 0; i < USERS.length && i < HATS.length; i++) {
    const m = members.find(d => (d.fields.nick || {}).stringValue === USERS[i]); if (!m) throw new Error("沒有這位館友：" + USERS[i]);
    const uid = m.name.split("/").pop(), d = await get("saves/" + uid), save = JSON.parse(fromFs(d.fields.data)), P = save.profiles.challenge;
    P.pepes = {};
    for (const h of HATS[i]) { if (!P.unlocked.帽子.includes(h)) P.unlocked.帽子.push(h); G.hatAdd(P, h); /* 手上沒有的話做出來沒有戴（決定 0231） */ G.finishMake(P, { 稀有度: "普通", 心情: "開心", 顏色: "綠", 帽子: h, 姿勢: "站著", 耳環: "沒有", 配件: "沒有" }, { natural: 50 }); }
    const r = await fetch(`${base}/saves/${uid}?updateMask.fieldPaths=data&updateMask.fieldPaths=rev`, { method: "PATCH", headers: H, body: J({ fields: { data: toFs(J(save)), rev: toFs((fromFs(d.fields.rev) || 0) + 1) } }) });
    line(r.ok, `${USERS[i]} 換上 ${HATS[i].join("、")}`);
  }
}

(async () => {
  if (HATS.length) await wearHats();
  { const { rtdb } = require("../dev/emu/emu_lib.cjs").ports(+val("--set", 3)); for (const p of ["parties", "partyOf", "boardRun"]) await fetch(`http://127.0.0.1:${rtdb}/${p}.json?ns=demo-pepe4`, { method: "DELETE", headers: { Authorization: "Bearer owner" } }).catch(() => {}); } // 上壹種走法的隊伍還沒散的話，壹進來就被帶回舊的那場（12-24）
  fs.mkdirSync(OUT, { recursive: true }); const L = await Promise.all(USERS.map(async (u, i) => Object.assign(await open(`http://localhost:${PORT}/?user=${encodeURIComponent(u)}&crate=1${WALK ? "" : "&qa=crate"}`, ...(SIZES[i] || SIZES[0])), { u, i })));
  if (process.env.GITHUB_ACTIONS) for (const b of L) { const f = b.until.bind(b); b.until = (js, ms) => f(js, ms && ms * 3); } // GitHub 的機器慢：都等三倍久（12-24：進場要 33 秒，只等 30 秒，人明明進去了）
  const all = f => Promise.all(L.map(f)), shot = (b, n) => b.shot(path.join(OUT, `${n}_${b.i + 1}.png`));
  setTimeout(() => { console.log(`✗ 超過 ${LIMIT} 秒還沒走完，把瀏覽器收掉（--limit 改上限）`); L.forEach(b => b.close()); setTimeout(() => process.exit(2), 1500); }, LIMIT * 1000); // 卡住的話瀏覽器會一直開著吃記憶體（12-22 卡過壹趟）
  try {
    const inn = await all(async b => { if (WALK) { if (!(await b.until("window.__qa&&__qa.NET&&__qa.NET.loggedIn", 60000))) return false; await sleep(1200); await b.until("(async()=>{if(!__qa.P())await __qa.enter();return !!__qa.P()})()", 60000); /* 慢的機器：標題還沒出來就按，存檔是空的，木箱頁會打不開（12-24） */ for (let k = 0; k < 14; k++) { if (!(await b.run("(()=>{const v=e=>e.getBoundingClientRect().width>0,m=[...document.querySelectorAll('.job-modal')].find(v);if(m){const l=[...m.querySelectorAll('button')].filter(v),o=l.find(x=>/知道了/.test(x.textContent));(o||l[Math.min(3,l.length-1)]).click();return true}const x=[...document.querySelectorAll('.nb-x')].find(v);if(x){x.click();return true}return false})()")) && k > 3) break; await sleep(600); } // 第壹次進館會跳選職業、公佈欄：先關掉
      await b.run("window.__PM_NODOOR__=true;[...document.querySelectorAll('.nb-x')].filter(e=>e.getBoundingClientRect().width>0).forEach(e=>e.click());__qa.go('crate')"); /* 簽到卡晚幾秒才自己跳：正好在換頁那一下跳，會蓋在木箱頁上（12-24） */ } else if (!(await b.until("window.__qaReady", 90000))) return false; return b.until("window.__crate&&!__crate.busy&&document.querySelector('.crate-seats')", 40000); });
    line(inn.every(Boolean), "每個人都進到木箱頁"); if (!inn.every(Boolean)) { for (const b of L) { console.log(b.u, [...new Set(b.errs)].slice(0, 4)); await shot(b, "0卡住"); } return; }
    if (TRIAL) { // 試煉要先走過 B1：直接改畫面上的存檔（伺服器不看這個），再重進壹次。重放過存檔的帳號還沒選職業、沒有技能，補一份
      const up = `(async()=>{const n=performance.getEntriesByType("resource").map(e=>e.name).find(x=>x.includes("src/core/ui_core.js")),u=await import(n);for(let i=0;i<10&&!(u.P&&u.P.skills);i++)await new Promise(r=>setTimeout(r,300));if(!u.P.skills)u.P.skills={偵查:20,鑑賞:20,神秘學:20,幸運:20,手工藝:20,說服:20};u.P.cellar.best=1;u.P.cellar.floorsDone[1]="2026-12-01";window.__P=()=>u.P;window.__crate=null;u.go("lobby",{}, {action:false});await new Promise(r=>setTimeout(r,800));u.go("crate",{}, {action:false})})()`;
      await all(b => b.run(TRIAL === 2 && b.i === 1 ? up.replace("window.__P=", () => "Object.keys(u.P.skills).forEach(k=>{u.P.skills[k]=99});window.__P=") : up)); line((await all(b => b.until("window.__crate&&!__crate.busy&&document.querySelector('.crate-seats')", 40000))).every(Boolean), "改好存檔，重進入口");
    }
    await all(b => b.until(click("知道了"), 4000)); await sleep(500); // 新帳號的「小優點小缺點」晚幾秒才跳出來，蓋住下面的按鈕
    if (CASE.startsWith("inv")) { await require("./crate_party_cases.cjs").run(CASE, { L, G, line, shot, sleep, port: PORT, size: i => SIZES[i] || SIZES[0] }); return; } // 邀請的狀況要在組隊之前走
    // 邀請：第壹個人邀其他人
    const [A, ...rest] = L; await A.run("document.querySelector('.crate-ask').click()"); await sleep(2500); await shot(A, "1找人");
    const FAKE = +val("--fake-npc", 0); if (FAKE) {
      await A.until("!!__crate.people.pid", 10000); const pid = await A.run("__crate.people.pid"), rtdb = require("../dev/emu/emu_lib.cjs").ports(+val("--set", 3)).rtdb;
      const { NPC_LIST } = await import(require("url").pathToFileURL(path.resolve("functions/shared/npc_list_data.js")).href); for (const n of NPC_LIST.filter(x => x && G.npcCoopOk(x, G.todayStr())).slice(0, FAKE)) { const i = G.npcCoopInfo(n), r = await fetch(`http://127.0.0.1:${rtdb}/parties/${pid}/npcs/${n.id}.json?ns=demo-pepe4`, { method: "PUT", headers: { Authorization: "Bearer owner" }, body: J({ name: i.name, role: i.role, style: i.style || "basic" }) }); line(r.ok, `旅客「${i.name}」放進隊伍`); }
      line(await A.until(`Object.keys((__crate.people.party||{}).npcs||{}).length===${FAKE}`, 8000), "隊伍裡看得到旅客"); await sleep(1000); await shot(A, "2旅客");
    }
    if (NPC) { for (let k = 0; k < NPC; k++) { const got = await A.run(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));for(let i=0;i<24;i++){const b=[...document.querySelectorAll(".crate-asks section")].filter(x=>/旅客/.test(x.firstChild.textContent)&&!/這隊/.test(x.firstChild.textContent)).flatMap(x=>[...x.querySelectorAll("button.go")]).find(x=>!x.disabled);if(b){const n=document.querySelectorAll(".crate-asks section li").length;b.click();for(let j=0;j<30;j++){await W(200);const s=document.querySelector(".crate-asksay");if(s&&!b.isConnected){if(/答應/.test(s.textContent))return s.textContent;break}}}await W(500)}return ""})()`); console.log("　旅客：" + (got || "沒有人答應")); } await shot(A, "2旅客"); }
    for (const b of rest) { const ok = await A.run(`(()=>{const li=[...document.querySelectorAll(".crate-asks li")].find(x=>x.textContent.includes(${J(b.u)}));const g=li&&li.querySelector("button.go");if(!g)return false;g.click();return true})()`); line(ok, `看得到「${b.u}」在線、按得到邀請`); const c = await b.until(click("接受").replace(/^\(\(\)=>/, "(()=>"), 20000); line(c, `${b.u} 收到邀請、按了接受`); line(await A.until(`Object.keys((__crate.people.party||{members:{}}).members).length>=${b.i + 1}`, 60000), `${b.u} 加進隊伍`); }
    await sleep(1200); await all(b => shot(b, "3壹起")); await A.run(click("好了")); await sleep(300);
    if (!TRIAL) await A.run("(b=>b&&b.click())(document.querySelector('.crate-place.k-base'))"); // 走過 B1 的帳號會先列試煉：沒說要試煉就去常設場景
    if (TRIAL) { line(await A.run("(()=>{const b=[...document.querySelectorAll('.crate-place')].find(x=>/試煉/.test(x.textContent));if(!b)return false;b.click();return true})()"), "隊長選了試煉"); const p0 = Date.now(); await all(b => b.until("/試煉/.test((document.querySelector('.crate-place.on')||{textContent:''}).textContent)", 15000)); console.log(`　大家都看到要去哪：${((Date.now() - p0) / 1000).toFixed(1)} 秒`); const on = await all(b => b.run("(document.querySelector('.crate-place.on')||document.querySelector('.crate-side .crate-go')||{textContent:''}).textContent")); line(on.every(t => /試煉/.test(t)), "每個人都看得到要去試煉：" + on.join("｜")); }
    await all(b => b.run(click("知道了"))); await sleep(400); for (const b of rest) { await b.run(click("知道了")); await sleep(300); line(await b.until(click("我準備好了"), 8000), `${b.u} 按了「我準備好了」`); } await sleep(1200); await all(b => shot(b, "4準備好"));
    const t0 = Date.now(); line(await A.until(click("提燈去"), 8000), "隊長按出發"); const on = await all(b => b.until("window.__board&&!__board.busy&&document.querySelector('.crate-scene')", 30000)); line(on.every(Boolean), `大家都進場（${((Date.now() - t0) / 1000).toFixed(1)} 秒）`); if (!on.every(Boolean)) { for (const b of L) await shot(b, "5卡住"); return; }
    await sleep(600); await all(b => shot(b, "5進場"));
    if (HATS.length) for (const b of L) { const seen = JSON.parse(await b.run("JSON.stringify(__board.s.units.filter(u=>u.look).map(u=>u.look.帽子))")), miss = HATS.flat().filter(h => !seen.includes(h)); line(!miss.length, `${b.u} 的場上看得到 ${seen.join("、")}` + (miss.length ? "（少了 " + miss.join("、") + "）" : "")); }
    for (const b of L) { const o = await b.run("(()=>{const W=innerWidth,sc=document.querySelector('.crate-scene');const wide=[...sc.querySelectorAll('*')].filter(e=>e.getBoundingClientRect().width>W+1).map(e=>e.className+':'+Math.round(e.getBoundingClientRect().width));return JSON.stringify({W,scene:Math.round(sc.getBoundingClientRect().width),doc:document.documentElement.scrollWidth,wide:wide.slice(0,6)})})()"), v = JSON.parse(o); line(!v.wide.length && v.scene <= v.W + 1, `${b.u} 的場景沒有比畫面寬` + (v.wide.length || v.scene > v.W + 1 ? "：" + o : "")); }
    if (CASE && !["pay", "gift"].includes(CASE)) { await require("./crate_party_cases.cjs").run(CASE, { L, G, line, shot, sleep, port: PORT, size: i => SIZES[i] || SIZES[0], PARTY_WAIT: 16000, ids: await all(b => b.run("__qa.me().id")) }); return; } // 各種狀況：見 crate_party_cases.cjs
    const state = b => b.run("JSON.stringify(__board.s)").then(x => (x ? JSON.parse(x) : null)), idle = b => b.until("!__board.busy||!!__board.s.over", 25000), ids = await all(b => b.run("__qa.me().id")), slow = [];
    const online = async when => { for (const b of L) { const off = await b.run("(()=>{const N=__qa.NET,p=__crate.people.party;return p?Object.keys(p.members).filter(id=>id!==N.me.id&&(N.roster.find(r=>r.id===id)||{}).status!=='online').map(id=>p.members[id].nick+':'+((N.roster.find(r=>r.id===id)||{}).status||'不在名單')).join():'沒有隊伍'})()"); if (off) console.log(`　　[${when}] ${b.u} 看到 ${off}`); } };
    await online("剛進場");
    if (rest[0]) { // 說壹句、指壹格：對方的畫面要出現
      line(await A.until(click("說"), 6000), "按得到「說」"); await sleep(250); await shot(A, "5a短句"); await A.until(click("壹起推"), 4000); line(await rest[0].until("[...document.querySelectorAll('.crate-heard')].some(e=>/壹起推/.test(e.textContent))", 5000), `${rest[0].u} 看得到「壹起推」`);
      await sleep(1000); await A.until(click("說"), 4000); await sleep(200); await A.until(click("看這裡"), 4000); await sleep(200); await A.run("__board.tap(3,5)"); line(await rest[0].until("!!document.querySelector('.crate-heard.ring')", 5000), `${rest[0].u} 看得到指的那壹格`); await sleep(300); await all(b => shot(b, "5b指壹格"));
    }
    let left = false; for (let r = 0; r < ROUNDS * 2; r++) {
      await online("第" + (r + 1) + "輪");
      let s = await state(A); if (!s || s.over) break;
      console.log(`　第 ${r + 1} 輪：第 ${s.round} 回合（${Math.round(process.uptime())} 秒）`); // 超過時間時看得出是慢還是停住
      await all(async b => { // 大家同時動
        if (left && b.i === 1) return; for (let k = 0; k < (QUIT || IDLE ? 1 : 8); k++) { await idle(b); const c = await state(b); // 要測倒數、離開的時候打慢壹點，不然兩回合就贏了
          if (!c || c.over || c.settled) return; const seq = G.aiStep(c, { who: ids[b.i], plan: b.i ? "push" : "mix" }); if (!seq) { if (c.mode === "walk") { const you = c.units.find(u => u.kind === "you" && u.owner === ids[b.i]), f = G.bdMain(c)[0], p = you && G.bdReach(c, you).sort((x, y) => G.bdDist(x, f) - G.bdDist(y, f))[0]; if (p && b.i === 0) await b.run(`__board.act(${J(you.id)},{k:"walk",x:${p.x},y:${p.y}})`); } return; }
          for (const [id, a] of seq) { await idle(b); const n0 = await state(b), at = Date.now(); await b.run(`__board.act(${J(id)},${J(a)})`); const o = L[(b.i + 1) % L.length]; if (o !== b && !left && a.k === "walk" && n0) { if (await o.until(`(()=>{const u=__board.s.units.find(x=>x.id===${J(id)});return !u||(u.x===${a.x}&&u.y===${a.y})})()`, 6000)) slow.push(Date.now() - at); } } } });
      if (r === 1) await all(b => shot(b, "6壹起打")); s = await state(A); if (!s || s.over) break; if (s.settled) { const you = s.units.find(u => u.kind === "you" && u.owner === ids[0]), g = s.things.find(t => t.id === s.goalAt); if (g && you) { const p = G.bdReach(s, you).find(q => G.bdDist(q, g) <= 1); if (p) await A.run(`__board.act(${J(you.id)},{k:"walk",x:${p.x},y:${p.y}})`); await idle(A); await A.run(`__board.act(${J(you.id)},{k:"see",to:${J(g.id)}})`); } continue; }
      if (s.mode !== "turn") continue; if (QUIT && s.round >= QUIT && !left && rest[0]) { left = true; await rest[0].run("document.querySelector('.crate-back').click()"); await sleep(400); await rest[0].run("document.querySelector('.crate-back').click()"); line(await rest[0].until("!document.querySelector('.crate-scene')&&document.querySelector('.crate-seats')", 12000), "離開的人回到木箱頁"); line(await A.until(`!__board.s.units.some(u=>u.owner===${J(ids[1])}&&!u.gone)`, 12000), "留下的人看到他上去了"); await shot(A, "7他先上去"); }
      const wait = IDLE && r === 1 && rest.length && !left, who = wait ? [A] : L.filter(b => !(left && b.i === 1)); const round = s.round; for (const b of who) { // 按過的再按是「我還要動」，所以先看有沒有按過
        for (let k = 0; k < 6; k++) { await idle(b); if (await b.run(`(()=>{const s=__board.s,p=s.players.find(x=>x.id===${J(ids[b.i])});return !!s.over||s.round!==${round}||!!(p&&p.done)})()`)) break; await b.run("document.querySelector('.crate-end').click()"); await sleep(350); }
        if (b === A && who.length > 1) { await sleep(500); await shot(A, "8等別人"); } }
      if (wait) { const w0 = Date.now(); await sleep(1500); await all(b => shot(b, "9倒數")); line(await A.until(`__board.s.round>${round}||!!__board.s.over`, G.NUM.cellarBoard.party.endMs + 15000), `沒按的人時間到，自己往下走（${Math.round((Date.now() - w0) / 1000)} 秒）`); }
      await A.until(`__board.s.round>${round}||!!__board.s.over`, 30000); await sleep(400); await all(b => (left && b.i === 1 ? null : b.until(`__board.s.round>${round}||!!__board.s.over`, 30000))); await all(b => (left && b.i === 1 ? null : idle(b))); // 每個人都演到新回合才比（以前只等隊長，另壹邊還在演就被當成不壹樣）
     
      const l = L.filter(b => !(left && b.i === 1)), ss = await Promise.all(l.map(state)); if (new Set(ss.map(x => J(x))).size !== 1) { line(false, `第 ${round} 回合之後兩邊狀態不壹樣`); for (const b of l) console.log("　　" + b.u, await b.run("(()=>{const r=__crate.people.net().run,e=document.querySelector('.crate-end');return JSON.stringify({server_n:r&&r.n,server_round:r&&r.s.round,screen_round:__board.s.round,busy:__board.busy,end:e&&e.textContent,log:r&&r.log.map(x=>x.n+':'+x.by.slice(0,4)+':'+x.k+(x.ended?'*':''))})})()")), await shot(b, "x不壹樣"); const [x, y] = ss; Object.keys(x || {}).filter(k => J(x[k]) !== J((y || {})[k])).forEach(k => console.log("　　" + k, String(J(x[k])).slice(0, 200), "｜", String(J((y || {})[k])).slice(0, 200))); break; }
    }
    await sleep(1500); const end = await state(A); line(!!(end && end.over), `打完了：${end && end.over}（第 ${end && end.round} 回合）`); await all(b => (left && b.i === 1 ? null : shot(b, "a結果")));
    if (slow.length) { slow.sort((a, b) => a - b); line(slow[Math.floor(slow.length / 2)] < (process.env.GITHUB_ACTIONS ? 15000 : 1500) /* GitHub 的機器沒有顯示卡，畫面用算的，量到 6～10 秒；快不快在自己的電腦量 */, `壹個人走路，另壹個人看到：中間值 ${slow[Math.floor(slow.length / 2)]} 毫秒（${slow.length} 次，最慢 ${slow[slow.length - 1]}）`); }
    if (TRIAL) { // 走到了：每個人各開各的卡片、各選各的
      line((await all(b => b.until(TRIAL === 2 && b.i === 1 ? "/陪朋友/.test((document.querySelector('.crate-room')||{innerText:''}).innerText)" : "!!document.querySelector('.crate-room .crate-choice')", 12000))).every(Boolean), TRIAL === 2 ? "隊長打開了題目，另壹個人看到是陪朋友來的" : "每個人都打開了題目"); await all(b => shot(b, "b題目")); console.log("　" + (await all(b => b.run("document.querySelector('.crate-room').innerText.split('\\n').filter(Boolean).slice(-6).join('／')"))).join("｜"));
      const sk = b => b.run("JSON.stringify(__P().skills)"), before = await all(sk); await all(b => b.run("(c=>c&&c.click())([...document.querySelectorAll('.crate-choice')].pop())")); for (let k = 0; k < 12; k++) { await sleep(1300); await all(b => b.run("(()=>{const g=document.querySelector('.crate-room .crate-go');if(g)return;const b=[...document.querySelectorAll('button')].filter(x=>/擲骰|知道了|繼續/.test(x.innerText)&&!x.closest('.crate-room')).pop();if(b)b.click()})()")); if ((await all(b => b.run("(g=>!!g&&!g.disabled)(document.querySelector('.crate-room .crate-go'))"))).every(Boolean)) break; }
      await all(b => shot(b, "c結果")); const after = await all(sk), txt = await all(b => b.run("(document.querySelector('.crate-room')||{innerText:'沒有卡片'}).innerText.split('\\n').filter(Boolean).join('／')")); L.forEach((b, i) => { const passed = /試煉過了/.test(txt[i]); line(passed === (before[i] !== after[i]), `${b.u}：${txt[i]}`); });
    }
    if (CASE === "pay" || CASE === "gift") { await require("./crate_party_cases.cjs").run(CASE, { L, G, line, shot, sleep, port: PORT, size: i => SIZES[i] || SIZES[0], ids }); return; }
    if (+val("--fake-npc", 0) && end && end.over === "win") { // 帶旅客走完：伺服器真的有加好感度（12-22 抓到以前壹次都沒加過）
      const fsPort = require("../dev/emu/emu_lib.cjs").ports(+val("--set", 3)).fs, bond = async id => { const d = await (await fetch(`http://127.0.0.1:${fsPort}/v1/projects/demo-pepe4/databases/(default)/documents/casinoWallets/${id}`, { headers: { Authorization: "Bearer owner" } })).json(); return d.fields ? Object.values(JSON.parse(d.fields.data.stringValue).npcRel || {}).filter(x => x.today && x.today.cellar).length : -1; };
      await sleep(2500); const got = await Promise.all(ids.map(bond)); line(got.every(n => n > 0), `每個人跟旅客的好感度都加了（${got.join("、")} 位；-1 ＝ 沒有錢包）`);
    }
    if (!left && L.length > 1) { await online("打完"); await all(b => b.run(click("回到地面"))); await sleep(2500); await online("回地面"); await all(b => shot(b, "b回到地面")); line((await all(b => b.run("document.querySelectorAll('.crate-who').length"))).every(n => n >= L.length), "回到地面，還是同壹隊");
      // 走完以後再邀旅客（12-22 正式站有人連續五次叫不到：隊伍還停在「走完了」，伺服器說現在不能邀）
      await A.run("window.__calls=[];(()=>{const N=__qa.NET,o=N.call.bind(N);N.call=async(n,d)=>{try{const r=await o(n,d);__calls.push(n+':'+(d&&d.act)+' 好');return r}catch(e){__calls.push(n+':'+(d&&d.act)+' 不行 '+e.message);throw e}}})();document.querySelector('.crate-seat').click()"); await sleep(3500); const calls = await A.run("__calls.join('｜')"); await shot(A, "d再邀"); line(/coopNpc:who 好/.test(calls) && !/不行/.test(calls), `走完再打開邀人頁，叫得到旅客（${calls}）`); await A.run(click("好了"));
    }
    for (const b of L) { const c = [...new Set((await b.run("window.__cover||[]")) || [])]; line(!c.length, `${b.u} 的按鈕沒有被蓋住` + (c.length ? "：" + c.join("、").slice(0, 300) : "")); }
    for (const b of L) { const e = [...new Set(b.errs)].filter(x => !/favicon|ERR_|net::/.test(x)); line(!e.length, `${b.u} 的畫面沒有出錯` + (e.length ? "：" + e.slice(0, 3).join("｜").slice(0, 400) : "")); }
  } catch (e) { line(false, "走到壹半工具壞掉：" + e.message); console.log(e.stack); // 以前壞掉也寫「全部都過」（12-24）
  } finally { L.forEach(b => b.close()); console.log(bad.length ? `有 ${bad.length} 個問題` : "全部都過"); setTimeout(() => process.exit(bad.length ? 1 : 0), 400); }
})();
