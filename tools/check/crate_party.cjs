// 地下重造：幾個人壹起下去，真的開幾個瀏覽器走壹遍（邀請 → 準備 → 進場 → 打完），比對每個人的畫面是不是同壹個狀態。
//   先開模擬器和網頁：npm run local -- --set 7 --port 5507；備帳號：npm run qa:user -- --set 7 --nick 甲,乙 --pepes 8
//   node tools/check/crate_party.cjs --port 5507 --users 甲,乙 [--npc 1] [--sizes 375x740,1440x960] [--out 資料夾] [--rounds 8] [--quit 2 第幾回合第二個人離開] [--idle 1 第二個人不按結束，等倒數] [--walk 1 照玩家的路從門口走進來，不跳過選職業和公佈欄] [--case 名字 進場以後走壹種狀況，名字見 crate_party_cases.cjs] [--limit 300 超過幾秒就收掉]
// 每個人怎麼動用 shared/cellar/board_ai.js（跟場景試走、旅客同壹份），所以是真的在打，不是亂按。
// 每按壹顆鈕之前，先看它有沒有被別的東西蓋住（蓋住就報錯，寫是誰蓋的）。
// 量：進場花多久、壹個動作從按下去到別人看到多久、兩邊狀態壹不壹樣、有沒有出錯；圖放在 --out。
const fs = require("fs"), path = require("path"), os = require("os");
const { open, sleep } = require("./crate_check.cjs");
const { load } = require("../../test/load_shared.cjs");
const args = process.argv.slice(2), val = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const PORT = val("--port", "5507"), USERS = val("--users", "甲,乙").split(","), SIZES = val("--sizes", "375x740,1440x960").split(",").map(x => x.split("x").map(Number)), NPC = +val("--npc", 0), OUT = val("--out", path.join(os.tmpdir(), "crate_party")), ROUNDS = +val("--rounds", 8), QUIT = +val("--quit", 0), IDLE = +val("--idle", 0), WALK = +val("--walk", 0), CASE = val("--case", ""), LIMIT = +val("--limit", 300);
const G = load(), J = JSON.stringify, bad = [], line = (ok, t) => { console.log((ok ? "✓ " : "✗ ") + t); if (!ok) bad.push(t); };
// 找到字開頭是 t 的按鈕，沒被蓋住才按。蓋住的記在 window.__cover
const click = t => `(()=>{const b=[...document.querySelectorAll("button")].filter(x=>x.getBoundingClientRect().width>0&&!x.disabled&&x.getAttribute("aria-disabled")!=="true").find(x=>x.textContent.trim().startsWith(${J(t)}));if(!b)return false;b.scrollIntoView({block:"nearest"});const r=b.getBoundingClientRect(),e=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);if(!e||!(b===e||b.contains(e))){(window.__cover=window.__cover||[]).push(${J(t)}+" 被 "+(e?(e.closest("[class]")||e).className:"畫面外面")+" 蓋住");return false}b.click();return true})()`;

(async () => {
  fs.mkdirSync(OUT, { recursive: true }); const L = await Promise.all(USERS.map(async (u, i) => Object.assign(await open(`http://localhost:${PORT}/?user=${encodeURIComponent(u)}&crate=1${WALK ? "" : "&qa=crate"}`, ...(SIZES[i] || SIZES[0])), { u, i })));
  const all = f => Promise.all(L.map(f)), shot = (b, n) => b.shot(path.join(OUT, `${n}_${b.i + 1}.png`));
  setTimeout(() => { console.log(`✗ 超過 ${LIMIT} 秒還沒走完，把瀏覽器收掉（--limit 改上限）`); L.forEach(b => b.close()); setTimeout(() => process.exit(2), 1500); }, LIMIT * 1000); // 卡住的話瀏覽器會一直開著吃記憶體（12-22 卡過壹趟）
  try {
    const inn = await all(async b => { if (WALK) { if (!(await b.until("window.__qa&&__qa.NET&&__qa.NET.loggedIn", 60000))) return false; await sleep(1200); await b.run("__qa.enter()"); for (let k = 0; k < 14; k++) { if (!(await b.run("(()=>{const v=e=>e.getBoundingClientRect().width>0,m=[...document.querySelectorAll('.job-modal')].find(v);if(m){const l=[...m.querySelectorAll('button')].filter(v),o=l.find(x=>/知道了/.test(x.textContent));(o||l[Math.min(3,l.length-1)]).click();return true}const x=[...document.querySelectorAll('.nb-x')].find(v);if(x){x.click();return true}return false})()")) && k > 3) break; await sleep(600); } // 第壹次進館會跳選職業、公佈欄：先關掉
      await b.run("__qa.go('crate')"); } else if (!(await b.until("window.__qaReady", 90000))) return false; return b.until("window.__crate&&!__crate.busy&&document.querySelector('.crate-people')", 40000); });
    line(inn.every(Boolean), "每個人都進到木箱頁"); if (!inn.every(Boolean)) { for (const b of L) { console.log(b.u, [...new Set(b.errs)].slice(0, 4)); await shot(b, "0卡住"); } return; }
    // 邀請：第壹個人邀其他人
    const [A, ...rest] = L; await A.run("document.querySelector('.crate-ask').click()"); await sleep(2500); await shot(A, "1找人");
    if (NPC) { for (let k = 0; k < NPC; k++) { const got = await A.run(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));for(let i=0;i<24;i++){const b=[...document.querySelectorAll(".crate-asks section")].filter(x=>/旅客/.test(x.firstChild.textContent)&&!/這隊/.test(x.firstChild.textContent)).flatMap(x=>[...x.querySelectorAll("button.go")]).find(x=>!x.disabled);if(b){const n=document.querySelectorAll(".crate-asks section li").length;b.click();for(let j=0;j<30;j++){await W(200);const s=document.querySelector(".crate-asksay");if(s&&!b.isConnected){if(/答應/.test(s.textContent))return s.textContent;break}}}await W(500)}return ""})()`); console.log("　旅客：" + (got || "沒有人答應")); } await shot(A, "2旅客"); }
    for (const b of rest) { const ok = await A.run(`(()=>{const li=[...document.querySelectorAll(".crate-asks li")].find(x=>x.textContent.includes(${J(b.u)}));const g=li&&li.querySelector("button.go");if(!g)return false;g.click();return true})()`); line(ok, `看得到「${b.u}」在線、按得到邀請`); const c = await b.until(click("接受").replace(/^\(\(\)=>/, "(()=>"), 20000); line(c, `${b.u} 收到邀請、按了接受`); line(await A.until(`Object.keys((__crate.people.party||{members:{}}).members).length>=${b.i + 1}`, 60000), `${b.u} 加進隊伍`); }
    await sleep(1200); await all(b => shot(b, "3壹起")); await A.run(click("好了")); await sleep(300); for (const b of rest) { line(await b.until(click("我準備好了"), 8000), `${b.u} 按了「我準備好了」`); } await sleep(1200); await all(b => shot(b, "4準備好"));
    const t0 = Date.now(); line(await A.until(click("提燈去"), 8000), "隊長按出發"); const on = await all(b => b.until("window.__board&&!__board.busy&&document.querySelector('.crate-scene')", 30000)); line(on.every(Boolean), `大家都進場（${((Date.now() - t0) / 1000).toFixed(1)} 秒）`); if (!on.every(Boolean)) { for (const b of L) await shot(b, "5卡住"); return; }
    await sleep(600); await all(b => shot(b, "5進場"));
    if (CASE) { await require("./crate_party_cases.cjs").run(CASE, { L, G, line, shot, sleep, port: PORT, size: i => SIZES[i] || SIZES[0], ids: await all(b => b.run("__qa.me().id")) }); return; } // 各種狀況：見 crate_party_cases.cjs
    const state = b => b.run("JSON.stringify(__board.s)").then(x => (x ? JSON.parse(x) : null)), idle = b => b.until("!__board.busy||!!__board.s.over", 25000), ids = await all(b => b.run("__qa.me().id")), slow = [];
    let left = false; for (let r = 0; r < ROUNDS * 2; r++) {
      let s = await state(A); if (!s || s.over) break;
      await all(async b => { // 大家同時動
        if (left && b.i === 1) return; for (let k = 0; k < (QUIT || IDLE ? 1 : 8); k++) { await idle(b); const c = await state(b); // 要測倒數、離開的時候打慢壹點，不然兩回合就贏了
          if (!c || c.over || c.settled) return; const seq = G.aiStep(c, { who: ids[b.i], plan: b.i ? "push" : "mix" }); if (!seq) { if (c.mode === "walk") { const you = c.units.find(u => u.kind === "you" && u.owner === ids[b.i]), f = G.bdMain(c)[0], p = you && G.bdReach(c, you).sort((x, y) => G.bdDist(x, f) - G.bdDist(y, f))[0]; if (p && b.i === 0) await b.run(`__board.act(${J(you.id)},{k:"walk",x:${p.x},y:${p.y}})`); } return; }
          for (const [id, a] of seq) { await idle(b); const n0 = await state(b), at = Date.now(); await b.run(`__board.act(${J(id)},${J(a)})`); const o = L[(b.i + 1) % L.length]; if (o !== b && !left && a.k === "walk" && n0) { if (await o.until(`(()=>{const u=__board.s.units.find(x=>x.id===${J(id)});return !u||(u.x===${a.x}&&u.y===${a.y})})()`, 6000)) slow.push(Date.now() - at); } } } });
      if (r === 1) await all(b => shot(b, "6壹起打")); s = await state(A); if (!s || s.over) break; if (s.settled) { const you = s.units.find(u => u.kind === "you" && u.owner === ids[0]), g = s.things.find(t => t.id === s.goalAt); if (g && you) { const p = G.bdReach(s, you).find(q => G.bdDist(q, g) <= 1); if (p) await A.run(`__board.act(${J(you.id)},{k:"walk",x:${p.x},y:${p.y}})`); await idle(A); await A.run(`__board.act(${J(you.id)},{k:"see",to:${J(g.id)}})`); } continue; }
      if (s.mode !== "turn") continue; if (QUIT && s.round >= QUIT && !left && rest[0]) { left = true; await rest[0].run("document.querySelector('.crate-back').click()"); await sleep(400); await rest[0].run("document.querySelector('.crate-back').click()"); line(await rest[0].until("!document.querySelector('.crate-scene')&&document.querySelector('.crate-people')", 12000), "離開的人回到木箱頁"); line(await A.until(`!__board.s.units.some(u=>u.owner===${J(ids[1])}&&!u.gone)`, 12000), "留下的人看到他上去了"); await shot(A, "7他先上去"); }
      const wait = IDLE && r === 1 && rest.length && !left, who = wait ? [A] : L.filter(b => !(left && b.i === 1)); const round = s.round; for (const b of who) { // 按過的再按是「我還要動」，所以先看有沒有按過
        for (let k = 0; k < 6; k++) { await idle(b); if (await b.run(`(()=>{const s=__board.s,p=s.players.find(x=>x.id===${J(ids[b.i])});return !!s.over||s.round!==${round}||!!(p&&p.done)})()`)) break; await b.run("document.querySelector('.crate-end').click()"); await sleep(350); }
        if (b === A && who.length > 1) { await sleep(500); await shot(A, "8等別人"); } }
      if (wait) { const w0 = Date.now(); await sleep(1500); await all(b => shot(b, "9倒數")); line(await A.until(`__board.s.round>${round}||!!__board.s.over`, G.NUM.cellarBoard.party.endMs + 15000), `沒按的人時間到，自己往下走（${Math.round((Date.now() - w0) / 1000)} 秒）`); }
      await A.until(`__board.s.round>${round}||!!__board.s.over`, 30000); await sleep(400); await all(b => (left && b.i === 1 ? null : b.until(`__board.s.round>${round}||!!__board.s.over`, 30000))); await all(b => (left && b.i === 1 ? null : idle(b))); // 每個人都演到新回合才比（以前只等隊長，另壹邊還在演就被當成不壹樣）
     
      const l = L.filter(b => !(left && b.i === 1)), ss = await Promise.all(l.map(state)); if (new Set(ss.map(x => J(x))).size !== 1) { line(false, `第 ${round} 回合之後兩邊狀態不壹樣`); const [x, y] = ss; Object.keys(x || {}).filter(k => J(x[k]) !== J((y || {})[k])).forEach(k => console.log("　　" + k, String(J(x[k])).slice(0, 200), "｜", String(J((y || {})[k])).slice(0, 200))); break; }
    }
    await sleep(1500); const end = await state(A); line(!!(end && end.over), `打完了：${end && end.over}（第 ${end && end.round} 回合）`); await all(b => (left && b.i === 1 ? null : shot(b, "a結果")));
    if (slow.length) { slow.sort((a, b) => a - b); line(slow[Math.floor(slow.length / 2)] < 1500, `壹個人走路，另壹個人看到：中間值 ${slow[Math.floor(slow.length / 2)]} 毫秒（${slow.length} 次，最慢 ${slow[slow.length - 1]}）`); }
    if (!left) { await all(b => b.run(click("回到木箱"))); await sleep(2500); await all(b => shot(b, "b回木箱")); line((await all(b => b.run("document.querySelectorAll('.crate-who').length"))).every(n => n >= L.length), "回到木箱，還是同壹隊"); }
    for (const b of L) { const c = [...new Set((await b.run("window.__cover||[]")) || [])]; line(!c.length, `${b.u} 的按鈕沒有被蓋住` + (c.length ? "：" + c.join("、").slice(0, 300) : "")); }
    for (const b of L) { const e = [...new Set(b.errs)].filter(x => !/favicon|ERR_|net::/.test(x)); line(!e.length, `${b.u} 的畫面沒有出錯` + (e.length ? "：" + e.slice(0, 3).join("｜").slice(0, 400) : "")); }
  } finally { L.forEach(b => b.close()); console.log(bad.length ? `有 ${bad.length} 個問題` : "全部都過"); setTimeout(() => process.exit(bad.length ? 1 : 0), 400); }
})();
