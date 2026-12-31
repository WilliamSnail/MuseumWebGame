// 壹起下地下的各種狀況（crate_party.cjs --case 名字 叫進來，進場以後接手）。新狀況加在 CASES。
//   reload   第二個人重新整理（走到壹半）      reloadA  隊長重新整理
//   reopen   第二個人關掉分頁、3 秒後再開      gone     關掉 25 秒不回來，再開
//   offline5／offline30／offline80  第二個人斷網幾秒（80 會被移出隊伍）      endundo  按結束又取消      bothend  兩個人同壹瞬間按結束
//   race     兩個人同時走同壹格、同時推同壹隻  leaveA   隊長中途離開      leaveall 全部離開，旅客回不回館裡
//   spam     兩邊快速亂點
//   bag      走進去以後各換各的道具；甲開寶箱拿到、當場用；壹個人開著那頁的時候隊友先動手：那頁收掉、寫來不及；開打以後換不了（帳號要有道具：qa:user 加 --extras）
//   hat      帽盒：甲換壹頂給自己的佩佩戴，乙看得到；開打以後換不了，甲的存檔記得今天戴過、佩佩本人的帽子沒變
//   hatleave 戴著帽子走到一半：送不走；沒用過招就離開不磨；離開以後送得走；另一個人關掉網頁再回來也不會多磨（12-24）
//   ghost    同帳號另一個分頁關掉
//   inv-casino／inv-cellar／inv-noflag  收到邀請時在賭場／舊地下／沒開開關
//   talk     帶一位旅客（--fake-npc 1）：短句別人看得到、旅客回一句；旅客累了那排寫分級；理智低的人說的話，別人看到的不一樣
//   lostgl   手機切出去，回來立體畫面被收走（WebGL 掉了）：按「再打開」直接回到同一場（12-24）
//   alone    同伴走了、只剩隊長還在走：隊長重新整理，回到原本那場；再重新整理，走下樓梯的路上、場景還在載入的時候隊伍散了：都回木箱頁，不會變成自己下去（12-24）
//   inv-late 邀的人自己先下去了，被邀的才按接受
//   inv-day  選好地方、兩個人都準備好，過了換日那個地方今天沒開：說清楚、留在準備的樣子，不會不出聲換成別的場景（12-24）
//   inv-keep 一個人：打到一半重新整理 → 提示 → 接著走，場面一樣；骰完馬上重新整理，還是同一個結果；再重新整理 → 先上來，照中途離開結算（--users 甲；crate_keep.js，12-24）
//   inv-lend 甲帶佩佩走過一層 → 乙借得到、帶下去、走完就還、今天不能再借 → 甲看得到誰借了（決定 0224；記在伺服器）
//   結算（要先在工作副本把 NUM.casino.sea.chance 改 1 才撈得到；不要提交；模擬器 --set 3）
//   grab 兩人同時走上同壹樣東西／shove 兩人的佩佩同時推同壹隻（直接改模擬器裡的站位，一定走得到）
//   reach 一路停在玩到一半的各個畫面，13 種大小真的點（ui_reach_live.cjs；--users 甲 --fake-npc 2 --limit 900 只開一個瀏覽器）
//     pay 打完兩人都記到、重進不重複、撈籌碼進錢包／latepay 關掉馬上走完、回來補拿／latelead 隊長走完時不在，半分鐘後回來／lategone 離太久才回來
//   gift 限時活動「壹起下去」走完（決定 0236）：兩張結果卡、籌碼進錢包、換壹份、重進不重複；隊長收掉那場以後，斷線的人還領得到。要在活動的時間裡走：npm run cloud -- mid --screens 活動送的（那台機器會撥時鐘）
//   parcel／parcellate 寶箱的布包：兩個人都快滿保底，甲開箱、各自拆到自己的、重進不重複；late：乙開完箱就關掉，走完才回來補拿
//   today    選今天的每日場景壹起下去（要撥到有的那天）
//   inv-dive 自己走今天的每日場景，走完有海底撈（要撥到有的那天）
//   inv-keepday 自己走到壹半、過了五點重開再接：照出發那天算（要撥到隔天）
//   nextday  走完時乙不在，過了早上五點才回來：常設的那場，布包照出發那天骰；昨天的每日場景，今天的清單裡沒有，也補得到（12-25）
const { open, sleep } = require("./crate_check.cjs");

const J = JSON.stringify, fs2 = require("fs");
const IN = "window.__board&&!__board.busy&&!!document.querySelector('.crate-scene')";
const SEE = `({scene:!!document.querySelector('.crate-scene'),home:!!document.querySelector('.crate-seats,.crate-people'),busy:!!(window.__board&&__board.busy),card:(document.querySelector('.crate-veil:not([hidden]) h2')||{}).textContent||'',mates:[...document.querySelectorAll('.crate-matec')].map(e=>e.textContent),hint:(document.querySelector('.crate-hint')||{}).textContent||'',end:(document.querySelector('.crate-end')||{}).textContent||'',notes:[...document.querySelectorAll('.note,.toast,.inv-note,[class*=note]')].map(e=>e.textContent).filter(Boolean).slice(-3)})`;

function helpers(c) {
  const { line, ids } = c, see = b => b.run(SEE), st = b => b.run("window.__board?JSON.stringify(__board.s):''").then(x => (x ? JSON.parse(x) : null));
  // 兩邊的壹場是不是壹樣
  const same = async (L, label) => { let s; for (let k = 0; k < 20; k++) { s = await Promise.all(L.map(st)); if (s.every(Boolean) && new Set(s.map(J)).size === 1) break; await sleep(500); } /* 還在傳的那一瞬間本來就不一樣：等 10 秒還不一樣才算（12-24） */ line(s.every(Boolean) && new Set(s.map(J)).size === 1, `${label}：兩邊狀態壹樣`); return s[0]; };
  // 走到回合制
  const fight = async L => {
    const [A] = L;
    for (let i = 0; i < 14; i++) {
      const k = i % L.length, b = L[k], s = await st(b); if (!s || s.mode === "turn" || s.over) break;
      const G = c.G, you = s.units.find(u => u.kind === "you" && u.owner === ids[k]), f = G.bdMain(s)[0], p = you && G.bdReach(s, you).sort((x, y) => G.bdDist(x, f) - G.bdDist(y, f))[0];
      if (!p) continue; await b.run(`__board.act(${J(you.id)},{k:"walk",x:${p.x},y:${p.y}})`); await sleep(1200); await b.until("!__board.busy", 15000);
    }
    await sleep(2500); let s = await st(A);
    if (s && s.mode !== "turn" && !s.over) { // 走到旁邊牠不一定先動手：把隊長的佩佩擺過去推壹下開打
      const u = s.units.find(x => x.id !== "box" && x.kind === "pepe" && x.owner === s.players[0].id), foe = c.G.bdFoes(s)[0];
      if (u && foe && await place(c, { st }, [u.id], foe)) { await A.run(`__board.act(${J(u.id)},{k:"push",to:${J(foe.id)}})`); await sleep(4000); s = await st(A); }
    }
    line(!!s && s.mode === "turn", "走到回合制了");return s;
  };
  const pressEnd = b => b.run("(async()=>{const c=()=>document.querySelector('.crate-end').click();c();await new Promise(r=>setTimeout(r,250));if(/再按/.test(document.querySelector('.crate-end').textContent))c();return document.querySelector('.crate-end').textContent})()");
  // 照玩家的路重新進館（不加 qa=，不然它會自己再叫壹次 go）
  const comeBack = async (b, note) => {
    await b.send("Page.navigate", { url: `http://localhost:${c.port}/?user=${encodeURIComponent(b.u)}&crate=1` });
    await sleep(1500); const ok = await b.until("window.__qa&&__qa.NET&&__qa.NET.loggedIn", 60000); if (!ok) return line(false, note + "：重新進來登不進去"); await sleep(800); await b.run("__qa.enter()");
    const back = await b.until(IN, 25000); line(back, `${note}：回到走到壹半的那場`); if (!back) console.log("　　看到", J(await see(b))); return back;
  };
  const free = b => b.until("!!window.__board&&!window.__board.busy", 20000); // 演完、又能按了。慢的機器演得久，等 20 秒，不是看當下那一刻（12-24）
  return { see, st, same, fight, pressEnd, comeBack, free };
}

const CASES = {
  async bag(c, H) {
    const [A, B] = c.L, me = (s, i) => s.players.find(p => p.id === c.ids[i]), bar = b => b.run("(()=>{const e=document.querySelector('.crate-swapbag');return e&&!e.hidden?e.textContent:''})()"), click = (b, q) => b.run(`(()=>{const e=document.querySelector(${J(q)});if(!e)return false;e.click();return true})()`);
    let s = await H.same(c.L, "進場"); c.line(me(s, 0).pocket.length > 3 && me(s, 1).pocket.length > 3, `記下能換的（${me(s, 0).pocket.length}、${me(s, 1).pocket.length} 樣）`); for (const b of c.L) c.line(/可以換/.test(await bar(b)), `${b.u} 看得到換道具`);
    for (const b of c.L) { await click(b, ".crate-swapbag"); await sleep(400); await click(b, ".crate-bagone.on"); await sleep(200); } await c.shot(A, "b0換道具");
    const want = []; for (const [i, b] of c.L.entries()) { if (!i) { await b.run("[...document.querySelectorAll('.crate-bagone:not(.on):not(.no)')].pop().click()"); await sleep(200); } /* 甲換壹樣，乙只放下壹樣 */ want.push(await b.run("[...document.querySelectorAll('.crate-bagone.on b')].map(e=>e.textContent.split(' ')[0]).sort().join()")); await click(b, ".crate-bagsheet .crate-go"); }
    // 量：伺服器記好、甲看到、乙看到，各花幾秒。量兩次：模擬器第壹次叫函式要重新載入，兩個人同時送還會再叫醒壹個，所以時間只印出來看，不拿來判過不過
    const pid = await A.run("__crate.people.pid"), timed = async (label, full) => { const t0 = Date.now(), at = {}; for (let k = 0; k < 60 && Object.keys(at).length < 3; k++) { const l = await Promise.all([db("boardRun/" + pid, "GET").then(r => JSON.parse(r.j).s), H.st(A), H.st(B)]); ["伺服器", "甲", "乙"].forEach((n, i) => { if (!(n in at) && l[i] && J(c.ids.map(id => l[i].players.find(p => p.id === id).bag.length)) === J(full)) at[n] = Math.round((Date.now() - t0) / 100) / 10; }); await sleep(200); } return [at, await H.same(c.L, `${label}（${Object.entries(at).map(([k, v]) => k + " " + v + " 秒").join("、")}）`)]; };
    s = (await timed("各換各的", want.map(w => w.split(",").length)))[1]; c.L.forEach((b, i) => { const got = me(s, i).bag.map(k => c.G.BD_TEXT.items[k][0]).sort().join(); c.line(got === want[i], `${b.u} 換成「${got}」`); });
    const keep = c.L.map((b, i) => me(s, i).bag.slice()), youOf = i => s.units.find(x => x.kind === "you" && x.owner === c.ids[i]).id, put = l => Promise.all(c.L.map((b, i) => b.run(`__board.act(${J(youOf(i))},{k:"bag",list:${J(l[i])}})`)));
    await put([[], []]); await timed("同時再換壹次", [0, 0]); await put(keep); s = (await timed("換回來", keep.map(l => l.length)))[1];
    // 寶箱：甲站到旁邊、箱子改成好的（直接改模擬器）。甲開了拿到，乙看得到他拿到、自己沒有；甲用掉不算自己帶的
    { const run = JSON.parse((await db("boardRun/" + pid, "GET")).j), x = run.s, box = x.things.find(q => q.chest), u = x.units.find(q => q.kind === "you" && q.owner === c.ids[0]), at = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dx, dy]) => ({ x: box.x + dx, y: box.y + dy })).find(p => !["#", undefined].includes(c.G.bdTile(x, p.x, p.y)) && !c.G.bdBlocked(x, p.x, p.y) && !x.units.some(q => !q.gone && q.x === p.x && q.y === p.y)); Object.assign(box, { chest: "good", item: "crib", san: 0 }); u.x = at.x; u.y = at.y; run.n++; await db("boardRun/" + pid, "PUT", { r: run.n, j: J(run) }); await sleep(3000);
      const until = async (label, ok) => { let y = null; for (let k = 0; k < 60; k++) { y = await H.st(B); if (y && ok(y)) break; await sleep(250); } c.line(!!y && ok(y), label); }, F = (y, i) => (me(y, i).found || []).length;
      await A.run(`__board.act(${J(u.id)},{k:"see",to:${J(box.id)}})`); await until("甲開寶箱拿到道具，乙沒有", y => F(y, 0) === 1 && F(y, 1) === 0); c.line(/帶回去|用掉吧/.test((await H.see(A)).hint), `甲看到「${(await H.see(A)).hint}」`); await c.shot(A, "b2寶箱"); await c.shot(B, "b2寶箱");
      await A.run(`__board.act(${J(u.id)},{k:"item",item:"crib",got:true})`); await until("甲當場用掉，不算自己帶的", y => F(y, 0) === 0 && !me(y, 0).used.length); s = await H.same(c.L, "寶箱以後"); }
    await click(B, ".crate-swapbag"); await sleep(400); const u = s.units.find(x => x.kind === "pepe" && x.owner === c.ids[0]), foe = c.G.bdFoes(s)[0]; c.line(await place(c, H, [u.id], foe), "把甲的佩佩擺到牠旁邊"); await A.run(`__board.act(${J(u.id)},{k:"push",to:${J(foe.id)}})`); await sleep(5000);
    s = await H.st(B); c.line(!!s && s.mode === "turn", "甲先動手，開打了"); c.line(!(await B.run("!!document.querySelector('.crate-bagsheet')")) && !(await bar(B)), "乙開著的那頁收掉、鈕也不見了"); const hint = (await H.see(B)).hint; c.line(/來不及/.test(hint), `乙看到「${hint}」`); await c.shot(B, "b1來不及");
    const was = J(me(s, 1).bag), you = s.units.find(x => x.kind === "you" && x.owner === c.ids[1]); await B.run(`__board.act(${J(you.id)},{k:"bag",list:[]})`); await sleep(2500); s = await H.same(c.L, "開打以後"); c.line(J(me(s, 1).bag) === was, "開打以後換不了");
  },
  async reload(c, H) { const [A, B] = c.L; await H.fight(c.L); const before = await H.st(A); await c.shot(B, "r0重整前"); if (await H.comeBack(B, "重新整理")) { await sleep(1500); const s = await H.same([A, B], "重新整理後"); c.line(!!s && s.round === before.round, "回合沒有跳掉"); } console.log("　　隊長看到", J(await H.see(A))); await c.shot(B, "r1重整後"); },
  async reloadA(c, H) { const [A, B] = c.L; await H.fight(c.L); await c.shot(B, "r0重整前"); if (await H.comeBack(A, "隊長重新整理")) { await sleep(1500); await H.same([A, B], "隊長重整後"); } console.log("　　另壹個人看到", J(await H.see(B))); },
  async reopen(c, H) { await away(c, H, 3000, "關掉 3 秒再開"); },
  async gone(c, H) { await away(c, H, 80000, "關掉 80 秒再開"); },
  // 同一個帳號另開一個分頁再關掉：舊連線斷掉不能讓還在玩的人變成離線（在線狀態一個帳號只有一格）
  async ghost(c, H) {
    const [A, B] = c.L; await H.fight(c.L); const g = await open(`http://localhost:${c.port}/?user=${encodeURIComponent(B.u)}`, ...c.size(1)); await g.until("window.__qa&&__qa.NET.loggedIn", 60000); await sleep(3000); await g.send("Page.navigate", { url: "about:blank" }); await sleep(c.PARTY_WAIT); g.close();
    const seen = await A.run(`(__qa.NET.roster.find(r=>r.id===${J(c.ids[1])})||{}).status`), n = await A.run("Object.keys((__crate.people.party||{members:{}}).members).length"); c.line(seen === "online", `關掉另一個分頁以後，隊友看到他還在線（${seen}）`); c.line(n === 2, `隊伍還是兩個人（${n}）`); await c.shot(A, "h0");
  },
  async offline5(c, H) { await offline(c, H, 5000); },
  async offline80(c, H) { await offline(c, H, 80000); const v = await H.see(c.L[1]); c.line(!v.scene && v.home, "離線太久被移出的人回到木箱頁（不是停在舊畫面）"); },
  async offline30(c, H) { // 手機切出去半分鐘：隊長按結束不用等 40 秒，他的佩佩先自己動；回來還在同一場
    const [A, B] = c.L, X = c.G.BD_TEXT.ui; await H.fight(c.L); const net = off => B.send("Network.emulateNetworkConditions", { offline: off, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }), was = await H.st(A), t0 = Date.now();
    await B.send("Network.enable"); await net(true); await sleep(2000); await H.pressEnd(A); await sleep(1500); await c.shot(A, "f0等他");
    const saw = A.until(`(document.querySelector('.crate-banner:not([hidden])')||{textContent:''}).textContent.includes(${J(X.offs.replace(/\{t\}/g, ""))})`, 34000).then(async ok => { if (ok) await c.shot(A, "f1他的佩佩自己動"); return ok; });
    c.line(await A.until(`window.__board.s.round>${was.round}||!!window.__board.s.over`, 34000), `他斷線，隊長 ${Math.round((Date.now() - t0) / 1000)} 秒就輪到下一回合`); console.log("　　寫了「斷線了，他的佩佩先自己動」", await saw); await sleep(Math.max(0, 30000 - (Date.now() - t0)));
    await net(false); await sleep(12000); const s = await Promise.all([A, B].map(H.st)), v = await H.see(B); await c.shot(B, "f2回來了"); console.log("　　回來的人看到", J(v)); c.line(!!v.scene && !!s[0] && J(s[0]) === J(s[1]), "半分鐘後回來：還在同一場，兩邊一樣"); c.line(await H.free(B), "沒有卡住");
  },
  async endundo(c, H) {
    const [A, B] = c.L; await H.fight(c.L); const round = (await H.st(A)).round; await H.pressEnd(B); await sleep(2500);
    console.log("　　B 按結束後 A 看到", J((await H.see(A)).end), "B 看到", J((await H.see(B)).end)); await c.shot(A, "u0倒數");
    await B.run("document.querySelector('.crate-end').click()"); await sleep(2500);
    console.log("　　B 取消後 A 看到", J((await H.see(A)).end), "B 看到", J((await H.see(B)).end)); c.line(!/秒/.test((await H.see(A)).end), "取消以後倒數停掉"); await sleep(c.G.NUM.cellarBoard.party.endMs + 3000);
    c.line((await H.st(A)).round === round, "取消以後時間過了也不會自己往下走"); await H.same([A, B], "取消後");
  },
  async bothend(c, H) { const [A, B] = c.L; await H.fight(c.L); const round = (await H.st(A)).round; await Promise.all([A, B].map(H.pressEnd)); await sleep(9000); const s = await H.same([A, B], "同時按結束"); c.line(!!s && (s.over || s.round === round + 1), `只過壹回合（${round} → ${s && s.round}）`); for (const b of [A, B]) c.line(await H.free(b), `${b.u} 沒有卡住`); },
  async race(c, H) {
    const [A, B] = c.L, G = c.G; await H.fight(c.L);
    let s = await H.st(A); const yous = c.ids.map(id => s.units.find(u => u.kind === "you" && u.owner === id)), r = yous.map(u => G.bdReach(s, u)), both = r[0].find(p => r[1].some(q => q.x === p.x && q.y === p.y));
    if (both) {
      await Promise.all([A, B].map((b, i) => b.run(`__board.act(${J(yous[i].id)},{k:"walk",x:${both.x},y:${both.y}})`))); await sleep(5000);
      s = await H.same([A, B], "搶同壹格"); const there = s.units.filter(u => u.x === both.x && u.y === both.y && !u.gone); c.line(there.length === 1, `那格只站壹個（${there.length}）`);
      for (const b of [A, B]) { const v = await H.see(b); c.line(await H.free(b), `${b.u} 沒有卡住`); console.log(`　　${b.u} 提示「${v.hint}」`); }
    } else console.log("　　這局沒有兩個人都走得到的格子");
    // 同時各拿自己的佩佩推同壹隻
    s = await H.st(A); const seqs = c.ids.map(id => { const u = s.units.find(x => x.kind === "pepe" && x.owner === id && !x.acted && !x.down), foe = G.bdFoes(s)[0]; if (!u || !foe) return null; const spot = G.bdReach(s, u).concat([{ x: u.x, y: u.y }]).find(p => G.bdDist(p, foe) === 1); return spot ? { u: u.id, spot, foe: foe.id } : null; });
    if (seqs.every(Boolean)) {
      await Promise.all([A, B].map((b, i) => b.run(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));await __board.act(${J(seqs[i].u)},{k:"walk",x:${seqs[i].spot.x},y:${seqs[i].spot.y}});for(let i=0;i<60&&__board.busy;i++)await W(100);await __board.act(${J(seqs[i].u)},{k:"push",to:${J(seqs[i].foe)}})})()`)));
      await sleep(6000); await H.same([A, B], "同時推同壹隻"); for (const b of [A, B]) c.line(await H.free(b), `${b.u} 沒有卡住`);
    } else console.log("　　這局沒有兩邊都推得到的站位");
  },
  async leaveA(c, H) {
    const [A, B] = c.L; await H.fight(c.L); await A.run("document.querySelector('.crate-scene .crate-back').click()"); await sleep(500); await A.run("document.querySelector('.crate-scene .crate-back')?.click()"); await sleep(3000);
    console.log("　　隊長看到", J(await H.see(A))); console.log("　　留下的人看到", J(await H.see(B))); await c.shot(B, "l0隊長走了");
    const s = await H.st(B); c.line(!!s && !s.units.some(u => u.owner === c.ids[0] && !u.gone), "留下的人看到隊長上去了");
    await H.pressEnd(B); await sleep(9000); const t = await H.st(B); c.line(!!t && (t.over || t.round > s.round), "只剩壹個人能把回合走下去"); await c.shot(B, "l1");
  },
  // 帽子（決定 0231）：走到一半，戴著下去的那隻送不走；沒用過招就離開不會磨；離開以後又送得走。要加 --hats 皇冠/毛帽（皇冠要用招才磨；毛帽是一直有的本事，開打了就算用過）
  async hatleave(c, H) {
    const [A, B] = c.L; await H.fight(c.L); const s = await H.st(A), u = s.units.find(x => x.kind === "pepe" && x.owner === c.ids[0] && x.key && !x.lent), hats = "JSON.stringify(((__qa.P().hats||{}).list||[]).filter(x=>x.on).map(x=>x.d))";
    const gift = () => A.run(`(async()=>{__qa.NET.flush&&await __qa.NET.flush();await new Promise(r=>setTimeout(r,2500));return __qa.NET.call("sendGift",{to:${J(c.ids[1])},item:{kind:"pepe",key:${J(u.key)}}}).then(()=>"送出去了",e=>e.message)})()`), was = await A.run(hats), no = await gift();
    c.line(/正在地下/.test(no), `走到一半送牠，伺服器說「${no}」`); const wore = ((await H.st(A)).units.find(x => x.id === u.id) || {}).wore; await A.run("document.querySelector('.crate-scene .crate-back').click()"); await sleep(500); await A.run("document.querySelector('.crate-scene .crate-back')?.click()"); await sleep(5000);
    const now = await A.run(hats); const N = c.G.NUM.hats.wear, cut = JSON.parse(was)[0] - JSON.parse(now)[0], can = wore ? N[wore] : c.G.hatAlways(c.G.fromKey(u.key).帽子) ? N.always : 0; /* 機會是壹半，所以磨到、沒磨到都對 */ c.line(cut === 0 || cut === can, `離開以後帽子剩 ${was} → ${now}（${can ? "最多磨 " + can : "沒用過招，不磨"}）`); await c.shot(A, "hl0離開"); const yes = await gift(); c.line(yes === "送出去了", `離開以後再送：${yes}`);
    const t = await H.st(B); c.line(!!t, "留下的人還在那場"); if (await H.comeBack(B, "留下的人關掉網頁再回來")) { const b0 = await B.run(hats); await sleep(1500); c.line(b0 === await B.run(hats), `他的帽子沒有因為重新整理磨掉（${b0}）`); } await c.shot(B, "hl1回來");
  },
  async leaveall(c, H) {
    await H.fight(c.L);
    for (const b of c.L) { await b.run("document.querySelector('.crate-scene .crate-back')?.click()"); await sleep(500); await b.run("document.querySelector('.crate-scene .crate-back')?.click()"); await sleep(3000); console.log(`　　${b.u} 看到`, J(await H.see(b))); }
    const [A] = c.L; await A.run("document.querySelector('.crate-ask')?.click()"); await sleep(3000); await c.shot(A, "la0再找人");
    console.log("　　再打開找人", J(await A.run("[...document.querySelectorAll('.crate-asks section')].map(e=>e.textContent.slice(0,120))")));
  },
  async spam(c, H) {
    await H.fight(c.L);
    await Promise.all(c.L.map(b => b.run("(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));for(let i=0;i<60;i++){const bs=[...document.querySelectorAll('.crate-scene .crate-mate,.crate-scene .crate-act,.crate-end,.crate-undo')].filter(x=>x.tagName==='BUTTON');bs.length&&bs[(i*7)%bs.length].click();__board&&__board.tap(i%7,(i*3)%8);await W(40)}})()")));
    await sleep(c.G.NUM.cellarBoard.party.endMs + 8000); await H.same(c.L, "亂點以後"); for (const b of c.L) { const v = await H.see(b); c.line(await H.free(b), `${b.u} 沒有卡住`); console.log(`　　${b.u}`, J(v.end), J(v.hint)); } await c.shot(c.L[0], "s0");
  },
};
// 收邀請的各種情況。away：第二個人按接受之前在哪裡
const invite = async (c, H) => { const [A, B] = c.L; await A.run("document.querySelector('.crate-ask').click()"); await sleep(2500); const ok = await A.run(`(()=>{const li=[...document.querySelectorAll(".crate-asks li")].find(x=>x.textContent.includes(${J(B.u)}));const g=li&&li.querySelector("button.go");if(!g)return false;g.click();return true})()`); c.line(ok, "隊長按得到邀請"); const card = await B.until("!!document.querySelector('.inv-in')", 20000); c.line(card, "被邀的人看到邀請卡"); return card; };
const accept = b => b.run("(()=>{const x=[...document.querySelectorAll('.inv-in button')].find(k=>k.textContent.trim().startsWith('接受'));if(!x)return false;const r=x.getBoundingClientRect(),e=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);x.click();return !!e&&(x===e||x.contains(e))})()");
async function invAway(c, H, note, prep) {
  const [A, B] = c.L; await prep(B); await sleep(2500); await c.shot(B, "i0在別處"); if (!(await invite(c, H))) return; await c.shot(B, "i1邀請卡");
  c.line(await accept(B), note + "：接受鈕按得到（沒被蓋住）"); await sleep(5000); await c.shot(B, "i2接受後"); await c.shot(A, "i3隊長");
  const v = await H.see(B); c.line(v.home, note + "：接受後到木箱頁"); c.line(await B.run("!document.querySelector('.nb-layer')"), note + "：沒有公佈欄蓋在上面"); console.log("　　被邀的人看到", J(v)); c.line(await A.until("Object.keys((__crate.people.party||{members:{}}).members).length>=2", 15000), note + "：隊長看到他進隊");
}
CASES["inv-casino"] = (c, H) => invAway(c, H, "在賭場時", b => b.run("__qa.go('casino')"));
CASES["inv-cellar"] = (c, H) => invAway(c, H, "在舊地下時", b => b.run("__qa.go('cellar')"));
CASES["inv-noflag"] = (c, H) => invAway(c, H, "沒開開關", async b => { await b.run("localStorage.removeItem('pm4_crate');__qa.go('lobby')"); });
// 在自由模式收到邀請（12-24）：卡片寫會換回誰，按接受就換回挑戰模式的那位、進隊伍
CASES["inv-free"] = async (c, H) => {
  const B = c.L[1]; await invAway(c, H, "在自由模式時", async b => { await b.run("__qa.go('title')"); await sleep(1500); c.line(await b.run("(()=>{const x=[...document.querySelectorAll('button')].find(k=>k.textContent.trim()==='自由模式');if(!x)return false;x.click();return true})()"), "進得去自由模式"); await sleep(2500); });
  c.line(await B.run("!/自由模式/.test((document.querySelector('.crate-home')||{textContent:'自由模式'}).textContent)&&!!__crate.people.pid"), "換回挑戰模式的參觀者"); await B.run("__qa.go('lobby')"); await sleep(2500); await c.shot(B, "i4回大廳"); console.log("　　回大廳看到", J(await B.run("document.body.innerText.replace(/\\s+/g,' ').slice(0,160)")));
};
CASES["inv-late"] = async (c, H) => {
  const [A, B] = c.L; if (!(await invite(c, H))) return; await A.run("(()=>{const s=[...document.querySelectorAll('.crate-asks button')].find(x=>x.textContent.trim()==='好了');s&&s.click()})()"); await sleep(500);
  console.log("　　隊長的大按鈕", J(await A.run("(document.querySelector('.crate-go')||{}).textContent")));
  await A.run("document.querySelector('.crate-go').click()"); const solo = await A.until(IN, 20000); c.line(solo, "邀請還沒回，隊長自己先下去");
  await c.shot(B, "j0卡還在"); await accept(B); c.line(await B.until("document.body.textContent.includes('先下去了')", 8000), "晚接受的人看到「他先下去了」"); await sleep(3000); console.log("　　按接受的人看到", J(await H.see(B))); console.log("　　先下去的人看到", J(await H.see(A))); await c.shot(B, "j1"); await c.shot(A, "j2");
  c.line(!(await H.see(A)).busy && !!(await A.run("!!document.querySelector('.crate-scene')")), "先下去的人那場沒有被拆掉");
};

CASES["inv-day"] = async (c, H) => {
  const [A, B] = c.L; if (!(await invite(c, H))) return; await accept(B); c.line(await A.until("Object.keys((__crate.people.party||{members:{}}).members).length>=2", 20000), "乙進隊了"); await B.run("document.querySelector('.crate-go').click()"); await sleep(3000);
  const pid = await A.run("__crate.people.pid"), set = String(arg("--set", 3));
  await db(`parties/${pid}/scene`, "PUT", "day-gone"); // 換日以後，昨天那個地方伺服器認不得
  const { asUser } = require("../dev/emu/emu_lib.cjs"), me = await asUser(set, A.u), you = await asUser(set, B.u);
  for (const [b, u] of [[A, me], [B, you]]) { await db(`parties/${pid}/members/${u.uid}/pick`, "PUT", [await b.run("__crate.team[0]")]); await db(`parties/${pid}/members/${u.uid}/ready`, "PUT", true); } // 帶的佩佩、準備好了：這裡只看換日那句，直接寫
  const r = await me.call("boardStep", { pid, act: "start" }).catch(e => ({ error: e.message })); console.log("　　伺服器回", J(r).slice(0, 160)); await sleep(1500);
  c.line(/日子換了/.test(J(r)), "說得出日子換了"); c.line((await db(`parties/${pid}/phase`, "GET")) === "lobby", "隊伍回到準備的樣子"); c.line(!(await A.run("!!document.querySelector('.crate-scene')")), "沒有被帶去別的場景"); await c.shot(A, "d0換日");
};
//   inv-owe  同上，但是看到帳單就關掉網頁：下次進館理智照扣，只扣一次（crateOwe）
CASES["inv-owe"] = c => keepCase(c, true); CASES["inv-keep"] = c => keepCase(c);
// 自己走到一半，網頁開著過了早上五點又走一步，重開再接著走：照出發那天、那天的每日場景算，不要當成常設場景。做法：存著的那場改成昨天晚上出發的每日場景
CASES["inv-keepday"] = async c => {
  const [A] = c.L, G = c.G, Y = G.addDays(G.todayStr(), -1), { CELLAR_DATA } = await import(require("url").pathToFileURL(require("path").resolve("functions/shared/cellar_day_data.js")).href), D = CELLAR_DATA.days[Y] || {}, daily = D.scene && D.week + "/" + D.scene.id; c.line(!!daily, "昨天有每日場景（要撥到隔天）"); if (!daily) return;
  const uid = await A.run("__qa.me().id"), key = "Object.keys(localStorage).find(k=>k.startsWith('pm4_crate_run'))"; await A.run("(b=>b&&b.click())(document.querySelector('.crate-place.k-base'))"); await sleep(500); await A.run("document.querySelector('.crate-go').click()"); c.line(await A.until(IN, 40000), "一個人下去了");
  await helpers(Object.assign(c, { ids: ["me"] })).fight([A]); await sleep(1500); await A.until("!__board.busy", 20000); const id = daily + ":" + Date.parse(Y + "T23:00:00+08:00");
  c.line(await A.run(`(()=>{const k=${key};if(!k)return false;const x=JSON.parse(localStorage.getItem(k));x.id=${J(id)};x.sc=Object.assign({},x.sc,{id:${J(daily)}});x.s.over=null;localStorage.setItem(k,JSON.stringify(x));return true})()`), "存著的那場改成昨天的每日場景");
  const B = A; await A.send("Page.navigate", { url: `http://localhost:${c.port}/?user=${encodeURIComponent(A.u)}&crate=1&again=1` }); await sleep(1500); /* 同一個瀏覽器重新整理：走到一半的那場只存在這裡 */ await A.until("window.__qa&&__qa.NET&&__qa.NET.loggedIn", 60000); await sleep(800); await A.run("__qa.enter()"); await sleep(2000); await A.run("document.querySelectorAll('.nb-layer').forEach(l=>l.nbClose&&l.nbClose())"); await B.run("__qa.go('crate')"); c.line(await B.until("!!document.querySelector('.crate-kept')", 40000), "回來會問要不要接著走"); await B.run("document.querySelector('.crate-kept .crate-go').click()"); c.line(await B.until(IN, 40000), "接回來了");
  await B.run("(()=>{const s=__board.s;s.over='win';s.how='push';__board.finish()})()"); c.line(await B.until("!!document.querySelector('.crate-res')", 30000), "看到結果卡"); await c.shot(B, "kd結果"); let s = {}; for (let k = 0; k < 30; k++) { s = ((await doc("saves/" + uid)).profiles.challenge || {}).cellar || {}; if ((s.paid || []).includes(id)) break; await sleep(500); }
  console.log("　　", J({ paid: s.paid, scenes: s.scenes, pay: s.pay, box: s.box })); c.line((s.paid || []).includes(id) && !!(s.scenes || {})[daily], "記到昨天的每日場景"); const why = await B.run("(document.querySelector('.crate-res')||{}).textContent||''"); c.line(why.includes("今天的場景"), "結果卡有「今天的場景」那壹份：照出發那天算才有，當成常設場景就沒有"); c.line(!!s.pay && s.pay.today !== daily, "不佔今天的每日場景");
};
// 一樓的常設場景：燈預設停在今天有新東西的那層，那層的場景不一定有寶箱、樓層也不一定是一樓。照玩家的做法：點一樓那格，再點常設
exports.floor1 = async (b, sleep) => {
  await b.until("!!document.querySelector('.crate-tags .crate-tag')", 20000);
  await b.run("(t=>{if(t&&!t.classList.contains('on'))t.click()})(document.querySelector('.crate-tags .crate-tag'))"); await sleep(600);
};
exports.baseB1 = async (b, sleep) => {
  await exports.floor1(b, sleep);
  await b.run("(p=>p&&p.click())(document.querySelector('.crate-place.k-base'))"); await sleep(500);
};
const CLOSE = "document.querySelectorAll('.nb-layer').forEach(l=>l.nbClose&&l.nbClose());(d=>d&&d.click())(document.querySelector('.wkc-done'))";
async function keepCase(c, owe) {
  const [A] = c.L, H = helpers(Object.assign(c, { ids: ["me"] })), SAVED = "JSON.parse(localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('pm4_crate_run')))||'null')", press = t => A.run(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.offsetParent&&x.textContent.trim().startsWith(${J(t)}));if(!b)return false;const r=b.getBoundingClientRect(),e=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);if(!e||!(b===e||b.contains(e)))return false;b.click();return true})()`); // 被別的東西蓋住就不算按到
  const wide = async n => { const set = (w, h, m) => A.send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: m ? 2 : 1, mobile: m }), [w, h] = c.size(0); await set(1366, 650, false); await sleep(1800); await c.shot(A, n + "電腦"); await set(w, h, true); await sleep(1800); }; // 開著卡片換大小：卡片要還在
  // 照玩家的路重新進館：選完職業、關掉公佈欄，看右下角的提示，按下去回到地下
  const again = async note => {
    await A.send("Page.navigate", { url: `http://localhost:${c.port}/?user=${encodeURIComponent(A.u)}&crate=1&notice=1` }); await sleep(1500); if (!(await A.until("window.__qa&&__qa.NET&&__qa.NET.loggedIn", 60000))) { c.line(false, note + "：登不進去"); return false; } await sleep(800); await A.run("__qa.enter()");
    const hint = await A.until("(()=>{" + CLOSE + ";return [...document.querySelectorAll('.inv-card')].some(e=>e.offsetParent&&/走到壹半/.test(e.textContent))})()", 40000); c.line(hint, note + "：回到館裡看得到提示"); await c.shot(A, "k1提示" + note);
    let back = false; for (let k = 0; hint && !back && k < 12; k++) { await A.run(CLOSE); await sleep(400); back = await press("回去接著走"); } /* 簽到卡會蓋在提示上面：玩家也是先關掉才按得到 */ c.line(back, note + "：按得到「回去接著走」"); if (!back) await A.run("__qa.go('crate')"); const ask = await A.until("!!document.querySelector('.crate-kept')", 40000); c.line(ask, note + "：先問要不要接著走"); await sleep(600); c.line(await A.run("![...document.querySelectorAll('.nb-layer,.wkc-layer')].some(e=>e.getBoundingClientRect().width>0)"), note + "：沒有別的東西跟過來蓋住"); await c.shot(A, "k2問" + note); if (note === "第壹次") { await wide("k2問"); c.line(await A.run("document.querySelectorAll('.crate-kept').length===1"), "換過大小，那張卡還在"); } return ask;
  };
  await exports.baseB1(A, sleep); // 建議的那場可能是試煉、沒有牠的：固定走常設場景
  await A.run("document.querySelector('.crate-go').click()"); c.line(await A.until(IN, 40000), "一個人下去了");
  const w0 = await H.st(A), rack = w0.players[0].rack || [], who = c.G.bdHatPals(w0, "me").find(u => rack.some(k => k !== u.look.帽子)), hat = who && rack.find(k => k !== who.look.帽子); if (who) { await A.run(`__board.act(${J(who.id)},{k:"hat",hat:${J(hat)}})`); await A.until(`__board.s.players[0].wear===${J(hat)}`, 8000); await A.until("!__board.busy", 8000); } // 戴著帽盒的帽子打：接回來要還戴著
  await H.fight([A]); await H.pressEnd(A); await sleep(1500); await A.until("!__board.busy", 20000); await sleep(500);
  const s0 = await H.st(A); await c.shot(A, "k0打到壹半"); c.line(!!(await A.run(SAVED + "?.s")), "存著這壹場"); if (!s0 || s0.over) { console.log("　　還沒重新整理就走完了", s0 && s0.over); return; }
  if (!(await again("第壹次"))) return; c.line(await press("接著走"), "按得到「接著走」"); c.line(await A.until(IN, 40000), "接回來了"); const s1 = await H.st(A); c.line(J(s0) === J(s1), `場面一樣（第 ${s0.round} 回合）`); if (who) { c.line(s1.players[0].wear === hat && s1.units.find(u => u.id === who.id).look.帽子 === hat, `接回來還戴著帽盒的${hat}`); c.line(await A.run(`__qa.P().cellar.hats.used.includes(${J(hat)})`), "這頂今天算戴過"); } await c.shot(A, "k3接回來");
  // 按結束，牠們一動就馬上重新整理：存的已經是動完的樣子
  await H.pressEnd(A); await sleep(300); const kept = await A.run(`JSON.stringify(${SAVED}?.s||null)`), k = JSON.parse(kept); c.line(!!k && (k.round > s1.round || !!k.over), "還沒演完就先存了"); if (!k) return;
  if (owe) await A.run("(k=>{const x=JSON.parse(localStorage.getItem(k)),p=x.s.players[0];p.san=Math.min(p.san,p.san0-5);localStorage.setItem(k,JSON.stringify(x))})(Object.keys(localStorage).find(k=>k.startsWith('pm4_crate_run')))"); // 骰運好的時候沒掉理智，就沒東西可以驗：一定讓它掉 5 點
  if (!(await again("演到壹半"))) return; if (k.over) { await press("看結果"); c.line(await A.until("!!document.querySelector('.crate-res')", 40000), "走完的：看得到結果"); await c.shot(A, "k4結果"); return; }
  const id = await A.run(SAVED + ".id"), hurt = k.units.filter(u => u.kind === "pepe" && u.down).length; c.line(await press("先上來"), "按得到「先上來」"); await sleep(2500); await c.shot(A, "k5先上來"); if (owe) { // 停在帳單就關掉網頁
    const bill = await A.run("+((/理智\\s*−(\\d+)/.exec(document.querySelector('.crate-bill').textContent)||[])[1]||0)"), was = await A.run("__qa.P().sanity"), into = async () => { await A.send("Page.navigate", { url: `http://localhost:${c.port}/?user=${encodeURIComponent(A.u)}&crate=1&notice=1` }); await sleep(1500); await A.until("window.__qa&&__qa.NET&&__qa.NET.loggedIn", 60000); await sleep(800); await A.run("__qa.enter()"); await sleep(6000); return A.run("__qa.P().sanity"); };
    c.line(bill > 0, `帳單寫理智 −${bill}`); await sleep(5000); const a = await into(); await c.shot(A, "k6補扣"); c.line(a === was - bill, `下次進館補扣：${was} → ${a}`); await sleep(5000); const b = await into(); c.line(b === a, `只扣一次：${b}`); return;
  }
  await wide("k5先上來");
  c.line(await A.run("/你上來了/.test((document.querySelector('.crate-bill')||{}).textContent||'')"), "先上來：看得到掉了什麼"); c.line(await press("知道了"), "按得到「知道了」"); await sleep(4000); await A.run("__qa.go('lobby')"); await sleep(1500); await A.run("__qa.go('crate')"); await sleep(4000); c.line(await A.run("!document.querySelector('.crate-kept,.crate-bill')"), "先上來以後不再問"); c.line(await A.run(`__qa.P().cellar.paid.includes(${J(id)})`), `結算過了（蹲下 ${hurt} 隻）`); c.line((await A.run("Object.keys(__qa.P().injured||{}).length")) >= hurt, "蹲下的要休息");
};
CASES["talk"] = async (c, H) => {
  const [A, B] = c.L, X = c.G.BD_TEXT, pid = await A.run("__crate.people.pid"), at = require("../dev/emu/emu_lib.cjs").ports(+(process.argv[process.argv.indexOf("--set") + 1] || 3)).rtdb;
  const run = async f => { const u = `http://127.0.0.1:${at}/boardRun/${pid}.json?ns=demo-pepe4`, o = { headers: { Authorization: "Bearer owner" } }, v = await (await fetch(u, o)).json(), r = JSON.parse(v.j); if (f) { f(r); r.n++; await fetch(u, Object.assign({ method: "PUT", body: J({ r: r.n, j: J(r) }) }, o)); } return r; };
  const heard = (b, t) => b.until(`[...document.querySelectorAll('.crate-heard')].some(e=>${J([].concat(t))}.some(t=>e.textContent.includes(t)))`, 7000), press = (b, t) => b.run(`(()=>{const x=[...document.querySelectorAll('.crate-talk button')].find(k=>k.textContent.trim().startsWith(${J(t)}));if(!x)return false;x.click();return true})()`), say = async (b, t) => { await press(b, "說"); await sleep(300); return press(b, t); };
  const { NPC_LIST } = await import(require("url").pathToFileURL(require("path").resolve("functions/shared/npc_list_data.js")).href), mate = (await run()).s.players.find(p => p.npc).npc, own = ((NPC_LIST.find(n => n.id === mate) || {}).cellar || {}).hear || {}, back = k => (own[k] && own[k].length ? own[k] : X.hear[k]); // 旅客有自己的字就用自己的（board_ui.js hearBack）
  const apart = b => b.run("(()=>{const l=[...document.querySelectorAll('.crate-heard:not(.ring)')].map(e=>e.getBoundingClientRect());return l.every((a,i)=>l.every((q,k)=>k<=i||a.right<=q.left+8||q.right<=a.left+8||a.bottom<=q.top+2||q.bottom<=a.top+2))})()"); // 站得近，泡泡會疊（12-24 照片看到的）
  c.line(await say(A, "先別動"), "甲按得到「先別動」"); c.line(await heard(B, "先別動"), "乙看得到"); c.line(await heard(B, back("walk")), "旅客回一句，乙看得到"); await say(A, "先別動"); await heard(A, back("walk")); await c.shot(A, "t1旅客回話");
  await run(r => { r.s.players.find(p => p.npc).san = 45; r.s.players.find(p => p.id === c.ids[1]).san = 30; }); await sleep(1200);
  c.line(await say(B, "壹起推"), "乙（理智 30）按「壹起推」"); c.line(await heard(A, X.sayLow[1]), "甲聽到的變成「" + X.sayLow[1] + "」"); c.line(await heard(A, back("odd")), "旅客也聽出怪怪的"); c.line(await apart(A) && await apart(B), "頭上的話沒有疊在一起"); await c.shot(A, "t2聽到的不一樣"); await c.shot(B, "t2聽到的不一樣"); c.line(!(await B.run(`[...document.querySelectorAll('.crate-heard')].some(e=>e.textContent.includes(${J(X.sayLow[1])}))`)), "乙自己看到的還是原本的字");
  c.line(await A.until("[...document.querySelectorAll('.crate-matec')].some(e=>/有點累/.test(e.textContent))", 6000), "隊伍那排寫旅客「有點累」");
  await run(r => { r.s.players.find(p => p.npc).san = 32; }); await sleep(1200); await say(A, "快扶人"); c.line(await heard(A, back("lost")), "旅客不安：聽不進去，回的話不一樣"); c.line(await A.until("!!document.querySelector('.crate-matec.low')", 6000), "隊伍那排寫「不安」"); await c.shot(A, "t3不安"); await c.shot(B, "t3不安");
  await run(r => { r.s.players.find(p => p.npc).san = 70; r.s.players.find(p => p.id === c.ids[1]).san = 70; }); await sleep(1200); // 說完按結束：這回合真的照做
  if ((await H.st(A)).mode !== "turn") await H.fight(c.L);
  const said = t => A.until(`(document.querySelector('.crate-banner:not([hidden])')||{textContent:''}).textContent.includes(${J(t)})`, 30000); await say(A, "先別動"); await sleep(500); await H.pressEnd(A); await H.pressEnd(B); c.line(await said(X.ui.holds.split("{t}").join("")), "旅客這回合聽你的，沒有動"); await c.shot(A, "t4沒有動");
};
CASES["inv-lend"] = async (c, H) => {
  const [A, B] = c.L, plates = b => b.run("[...document.querySelectorAll('.crate-seats:not(.small) .crate-plate')].map(x=>x.textContent)"), press = (b, sel, t) => b.run(`(()=>{const x=[...document.querySelectorAll(${J(sel)})].find(k=>k.textContent.trim().startsWith(${J(t)}));if(!x)return false;x.click();return true})()`), aid = await A.run("__qa.me().id"), bid = await B.run("__qa.me().id");
  const own = await A.run("__crate.team[0]"), pass = await A.run(`__qa.NET.call('coopTrace',{act:'pass',floor:1,key:${J(own)}}).then(r=>JSON.stringify(r),e=>'錯：'+e.message)`); c.line(/"ok":true/.test(pass), "甲帶一隻走過 B1，伺服器記得：" + pass);
  await B.run("__qa.go('gallery')"); await sleep(1500); await B.run("__qa.go('crate')"); c.line(await B.until("!!document.querySelector('.crate-seat.or')", 30000), "有得借了，乙的第一個空位寫「找人或借」：" + J(await plates(B))); await B.run("document.querySelector('.crate-seat.or').click()"); c.line(await B.until("[...document.querySelectorAll('.crate-lend button')].some(x=>x.textContent==='借牠')", 10000), "乙看得到館友的佩佩"); await sleep(500); await c.shot(B, "k0借得到的"); await grow(c, H, B, "借佩佩", ".crate-lend");
  c.line(await press(B, ".crate-lend button", "借牠"), "按得到「借牠」"); await press(B, ".crate-asks button", "好了"); await sleep(500); const p1 = await plates(B); c.line(p1[1] === `借${A.u}的`, "位子上寫著借誰的：" + J(p1)); await c.shot(B, "k1借了");
  await exports.baseB1(B, sleep); await B.run("[...document.querySelectorAll('.crate-side .crate-go')].pop().click()"); c.line(await B.until(IN, 40000), "帶著牠進場"); await sleep(1500);
  const u = JSON.parse(await B.run("JSON.stringify(__board.s.units.filter(x=>x.kind==='pepe').map(x=>[!!x.lent,x.key]))")); c.line(u.filter(x => x[0]).length === 1 && u.filter(x => !x[0]).length === 2 && u.find(x => x[0])[1] === own, "場上：自己兩隻，加借來的那一隻"); await c.shot(B, "k2場上"); c.line(await B.until("[...document.querySelectorAll('.crate-label.who')].some(x=>x.textContent===" + J(A.u + "的") + ")", 8000), "牠頭上寫著誰的"); c.line(await B.until("(document.querySelector('.crate-say')||{textContent:''}).textContent.includes(" + J(A.u) + ")", 9000), "牠進場說一句，提到主人"); await c.shot(B, "k2b牠說話");
  await B.run("(()=>{const s=__board.s;s.over='win';s.how='push';__board.finish()})()"); c.line(await B.until("/借來的/.test((document.querySelector('.crate-res')||{textContent:''}).textContent)", 12000), "結果卡寫牠回去了"); await sleep(1500); await c.shot(B, "k3結果");
  let got = null; for (let i = 0; i < 20 && !got; i++) { got = JSON.parse(await A.run(`__qa.NET.read('traces/lent/${aid}').then(x=>JSON.stringify((x||{})[${J(bid)}]||null),()=>'null')`)); if (!got) await sleep(1000); } c.line(!!got && got.key === own && got.floor === 1 && got.how === "push", "伺服器記下誰借了、走過哪一層：" + J(got && { nick: got.nick, floor: got.floor }));
  await press(B, ".crate-res button", "回到地面"); c.line(await B.until("window.__crate&&!__crate.busy&&!!document.querySelector('.crate-seats')", 40000), "乙回到木箱頁"); await sleep(800); const p2 = await plates(B); c.line(p2[1] === "找人", "走完就還，今天不能再借：" + J(p2)); await B.run("document.querySelectorAll('.crate-seats .crate-seat')[1].click()"); await sleep(1500); c.line(await B.run("document.querySelector('.crate-lend').textContent.includes('今天借過了')"), "單子上寫「今天借過了」"); await c.shot(B, "k4借過了");
  await A.run("__qa.go('lobby')"); await sleep(1500); await A.run("__qa.go('crate')"); c.line(await A.until("document.body.textContent.includes('借了你的')", 20000), "甲走到木箱前，看到誰借了他的佩佩"); await sleep(400); await c.shot(A, "k5主人看到"); console.log("　　乙的錯誤", J([...new Set(B.errs)].slice(0, 3)), "甲的錯誤", J([...new Set(A.errs)].slice(0, 3)));
};

// 關掉分頁幾毫秒再開壹個同壹個人
async function away(c, H, ms, note) {
  const [A, B] = c.L; await H.fight(c.L); const who = await B.run("__qa.me().id"); B.close(); await sleep(ms); if (ms > 10000) console.log("　　他的信箱", J(await db("inbox/" + who, "GET"))); console.log("　　他不在的時候隊長看到", J(await H.see(A))); await c.shot(A, "g0他不在");
  const b = Object.assign(await open(`http://localhost:${c.port}/?user=${encodeURIComponent(B.u)}&crate=1`, ...c.size(1)), { u: B.u, i: 1 }); c.L[1] = b;
  if (ms > 10000) { // 已經被移出隊伍：回來只到大廳，要跳一句說明
    await b.until("window.__qa&&__qa.NET.loggedIn", 60000); await sleep(800); await b.run("__qa.enter()");
    c.line(await b.until("document.body.textContent.includes('你離線太久，隊伍先走了')", 8000), "回來的人看到為什麼只剩大廳"); console.log("　　隊長看到", J(await H.see(A))); await c.shot(b, "g1回來"); await c.shot(A, "g2隊長"); return;
  }
  const ok = await H.comeBack(b, note); await sleep(1500); console.log("　　回來的人看到", J(await H.see(b)));
}
async function offline(c, H, ms) {
  const [A, B] = c.L; await H.fight(c.L); const net = off => B.send("Network.emulateNetworkConditions", { offline: off, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await B.send("Network.enable"); await net(true); await sleep(1000);
  await H.pressEnd(B); await sleep(ms); console.log("　　斷網中 B 看到", J(await H.see(B))); console.log("　　斷網中 A 看到", J(await H.see(A))); await c.shot(B, "o0斷網"); await c.shot(A, "o1隊長");
  await net(false); await sleep(10000); console.log("　　接回後 B 看到", J(await H.see(B))); console.log("　　接回後 A 看到", J(await H.see(A))); await c.shot(B, "o2接回");
  if (ms > 10000) return; // 離線太久（NUM.cellarBoard.party.goneMs）會被移出，下面比兩邊狀態就沒意義
  const s = await Promise.all([A, B].map(H.st)); c.line(!!s[0] && !!s[1] && J(s[0]) === J(s[1]), `斷網 ${ms / 1000} 秒接回來：兩邊狀態壹樣`); c.line(await H.free(B), "斷網的人沒有卡住");
}

CASES.lostgl = async (c, H) => {
  const [A, B] = c.L; const was = await H.fight(c.L); await B.run("(()=>{const x=document.querySelector('.crate-scene canvas'),g=x.getContext('webgl2');g.getExtension('WEBGL_lose_context').loseContext()})()");
  c.line(await B.until("/燈閃了/.test((document.querySelector('.crate-card h2')||{}).textContent||'')", 8000), "畫面被收走：說清楚，不是一片黑"); console.log("　　寫了", J(await B.run("(document.querySelector('.crate-card p')||{}).textContent"))); await c.shot(B, "x0燈閃了");
  const s = await H.st(A); c.line(!!s && !s.over && s.round === was.round, "隊友那邊照走"); await B.run("[...document.querySelectorAll('.crate-card button')].find(b=>/再打開/.test(b.textContent)).click()");
  const back = await B.until(IN, 30000); c.line(back, "按「再打開」直接回到那壹場，不用再按一次"); await sleep(1500); if (back) await H.same([A, B], "回來以後"); else console.log("　　看到", J(await H.see(B))); await c.shot(B, "x1回來");
};
CASES.alone = async (c, H) => {
  const [A, B] = c.L; await H.fight(c.L); const pid = await A.run("__crate.people.pid"), left = () => db(`parties/${pid}/members`, "GET").then(m => Object.keys(m || {}).length); await B.run("__qa.go('lobby')");
  let n = 2; for (let k = 0; k < 40 && n !== 1; k++) { await sleep(500); n = await left(); } c.line(n === 1, `同伴走了，隊伍剩 ${n} 個人`); await sleep(1500); await c.shot(A, "l0剩一個人");
  const srv = async () => JSON.parse((await db("boardRun/" + pid, "GET")).j).s, was = await srv(); if (await H.comeBack(A, "只剩一個人時重新整理")) { await sleep(1500); const s = await H.st(A); c.line(!!s && J(s) === J(await srv()) && s.round === was.round, `是原本那場，不是新的（第 ${s && s.round} 回合，原本第 ${was.round} 回合）`); } await c.shot(A, "l1回來");
  // 隊伍散掉的時間點由頁面自己抓：看到那個畫面出現就刪（從外面問會慢半拍）。散了再把隊伍放回去，切下一個時間點
  const paths = ["parties/" + pid, "partyOf/" + c.ids[0], "boardRun/" + pid], keep = await Promise.all(paths.map(p => db(p, "GET")));
  for (const [i, [sel, when]] of [[".crate-walk", "走下樓梯的路上"], [".crate-scene", "場景還在載入的時候"]].entries()) {
    await Promise.all(paths.map((p, k) => db(p, "PUT", keep[k]))); await A.send("Page.navigate", { url: `http://localhost:${c.port}/?user=${encodeURIComponent(A.u)}&crate=1` }); await sleep(1500); await A.until("window.__qa&&__qa.NET&&__qa.NET.loggedIn", 60000); await sleep(800);
    await A.run(`(()=>{const o=new MutationObserver(()=>{if(!document.querySelector(${J(sel)}))return;o.disconnect();window.__cut=window.__board?"太晚":"趕上";${J(paths.slice(0, 2))}.forEach(p=>fetch("http://127.0.0.1:${emu().rtdb}/"+p+".json?ns=demo-pepe4",{method:"DELETE",headers:{Authorization:"Bearer owner"}}))});o.observe(document.body,{childList:true,subtree:true})})();__qa.enter()`);
    await A.until("!!window.__cut", 25000); const cut = await A.run("window.__cut"); await sleep(600); c.line(cut === "趕上" && !(await db(paths[0], "GET")), `${when}，隊伍散了`);
    c.line(await A.until("!document.querySelector('.crate-scene,.crate-walk')&&!!document.querySelector('.crate-seats')&&!!window.__crate&&!__crate.busy", 20000), when + "散了：回到木箱頁，沒有變成自己下去"); await sleep(4000); c.line(!(await A.run("!!document.querySelector('.crate-scene')")), "之後也沒有自己跑進去"); await c.shot(A, "l" + (2 + i) + "回木箱頁");
  }
};

// ---------- 結算：直接讀模擬器裡的存檔、錢包；改走到一半的那場讓它馬上走完 ----------
const arg = (k, d) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d; }; // --set 哪壹套模擬器、--trial 在走試煉
const emu = () => require("../dev/emu/emu_lib.cjs").ports(+arg("--set", 3)), OWNER = { Authorization: "Bearer owner" };
const fsUrl = p => `http://127.0.0.1:${emu().fs}/v1/projects/demo-pepe4/databases/(default)/documents/${p}`;
const doc = async p => { const r = await (await fetch(fsUrl(p), { headers: OWNER })).json(); return r.fields ? JSON.parse(r.fields.data.stringValue) : null; };
const paid = async id => { const s = await doc("saves/" + id), P = s && s.profiles.challenge, c = (P && P.cellar) || {}; return { insp: P && P.insp, paid: c.paid || [], scenes: c.scenes || {}, pay: c.pay || null }; };
const chips = async id => { const w = await doc("casinoWallets/" + id); return w ? w.chips : null; };
const db = (p, method, body) => fetch(`http://127.0.0.1:${emu().rtdb}/${p}.json?ns=demo-pepe4`, { method, headers: OWNER, body: body === undefined ? undefined : J(body) }).then(r => r.json());
const VEIL = +arg("--trial", 0) ? "!!document.querySelector('.crate-veil .crate-room')" : "[...document.querySelectorAll('.crate-veil h2')].some(e=>e.textContent.includes('你不在的時候走完了'))"; // 試煉：回來直接打開題目
async function reenter(c, i, u) {
  const b = Object.assign(await open(`http://localhost:${c.port}/?user=${encodeURIComponent(u)}&crate=1`, ...c.size(i)), { u, i }); c.L[i] = b;
  await b.until("window.__qa&&__qa.NET.loggedIn", 60000); await sleep(800); await b.run("__qa.enter()"); await sleep(2000); return b;
}
CASES.pay = async c => {
  await sleep(6000); const before = []; console.log("　　帳號", J(c.ids), J(await Promise.all(c.L.map(b => b.run("__qa.me().id+' '+__qa.me().nick")))));
  for (const [i, b] of c.L.entries()) {
    const s = await paid(c.ids[i]), w = await chips(c.ids[i]); before.push(s); console.log(`　　${b.u}`, J({ 靈感: s.insp, paid: s.paid, scenes: s.scenes, pay: s.pay, 籌碼: w })); console.log(`　　${b.u} 結果卡`, J(await b.run("(document.querySelector('.crate-res')||{}).textContent")));
    c.line(s.paid.length === 1 && Object.keys(s.scenes).length === 1, `${b.u} 的存檔記到這一場`); await c.shot(b, "p0結果");
  }
  for (const [i, b] of c.L.entries()) { b.close(); const n = await reenter(c, i, b.u); await n.run("__qa.go('crate')"); await sleep(5000); c.line(!(await n.run(VEIL)), `${n.u} 重新進來不會再跳補發`); const s = await paid(c.ids[i]); c.line(J([s.insp, s.paid, s.scenes, s.pay]) === J([before[i].insp, before[i].paid, before[i].scenes, before[i].pay]), `${n.u} 重新進來存檔沒有多拿`); }
  // 撈籌碼：直接叫伺服器，對錢包
  const [A] = c.L, house = await doc("casinoHouse/main"); house.sea = 1e7;
  await fetch(fsUrl("casinoHouse/main") + "?updateMask.fieldPaths=data", { method: "PATCH", headers: OWNER, body: J({ fields: { data: { stringValue: J(house) } } }) });
  let had = await chips(c.ids[0]), n = 0; console.log("　　撈之前錢包", had, "今天撈過", J(((await doc("casinoWallets/" + c.ids[0])) || {}).dive));
  for (const id of ["demo-stack", "demo-glove", "demo-cloth", "demo-shadow", "demo-page", "demo-line"]) {
    const r = await A.run(`__qa.casino({act:"cellarDive",scene:${J(id)}}).then(r=>r,e=>({error:e.message}))`), now = await chips(c.ids[0]); console.log(`　　撈 ${id}`, J(r), "錢包", now);
    if (r && r.found) { n++; c.line(now - had === r.found, `撈到 ${r.found}，錢包多了 ${now - had}`); } else c.line(now === had, `沒撈到（${id}）錢包不動`);
    had = now;
  }
  const d = ((await doc("casinoWallets/" + c.ids[0])) || {}).cellarDive; console.log("　　今天撈的紀錄", J(d)); c.line(!!d && d.n <= 3, `一天最多三次（${d && d.n}）`);
};
CASES.gift = async c => {
  const B = c.G.NUM.events.coopBoost, saved = async id => { const s = await doc("saves/" + id), P = s.profiles.challenge; return { gift: P.cellar.gift || {}, insp: P.insp, bag: P.story && P.story.bag }; }, wallet = id => doc("casinoWallets/" + id);
  const putWallet = (id, w) => fetch(fsUrl("casinoWallets/" + id) + "?updateMask.fieldPaths=data", { method: "PATCH", headers: OWNER, body: J({ fields: { data: { stringValue: J(w) } } }) });
  const ask = (b, run) => b.run(`__qa.casino({act:"coopGift",run:${J(run)}}).then(r=>r,e=>({error:e.message}))`), card = b => b.run("(document.querySelector('.crate-gift')||{}).textContent||''"); let run = "";
  for (const [i, b] of c.L.entries()) {
    c.line(await b.until("!!document.querySelector('.crate-gift .crate-gift-kinds')", 30000), `${b.u} 的結果卡有「活動送的」`); await sleep(3000); const t = await card(b); console.log("　　", t); c.line(t.includes(c.L[1 - i].u) && t.includes(B.chips.toLocaleString("en-US")), "寫跟誰走完、籌碼多少"); await c.shot(b, "g0活動送的");
    const t0 = Date.now(); while (Date.now() - t0 < 40000 && ((await wallet(c.ids[i])).coopGift === undefined || (await saved(c.ids[i])).gift.chips !== undefined)) await sleep(1000); // 雲端的機器慢，等伺服器給了、存檔也記了再看
    const w = await wallet(c.ids[i]), s = await saved(c.ids[i]); run = s.gift.run; c.line(w.coopGift === "2026-12-19", `錢包記到這場活動（${w.coopGift}）`); c.line(s.gift.got && s.gift.got.length === B.picks[2] && s.gift.chips === undefined, "存檔：挑好 " + J(s.gift.got) + "，籌碼領到了");
    const had = w.chips, r = await ask(b, run); c.line(r && !r.ok && r.dup, "再領壹次：不給 " + J(r)); c.line((await wallet(c.ids[i])).chips === had, "錢包沒有多");
    for (const bad of ["", "亂寫", run.split(":")[0] + ":1797000000000", "-Oxxxxxxxxxxxxxxxxxx:" + run.split(":")[1]]) { const x = await ask(b, bad); c.line(x && !x.ok && !x.found, `假的場次「${bad.slice(0, 12)}」不給`); }
  }
  const flow = (((await doc("casinoHouse/main")).led || {}).flow || {}).coopGift; c.line(flow === -2 * B.chips, `莊家的帳：${flow}`);
  // 甲換壹份：第壹份帽布換成靈感
  const [A, Z] = c.L, was = await saved(c.ids[0]); await A.run("[...document.querySelectorAll('.crate-gift-kinds button')].pop().click()"); await sleep(400); await c.shot(A, "g1換壹份"); await A.run("__qa.NET.flush()"); await sleep(1500);
  const now = await saved(c.ids[0]); c.line(now.gift.got[0] === "insp" && now.insp - was.insp === B.insp, `換成靈感：${J(was.gift.got)} → ${J(now.gift.got)}，靈感 ${was.insp} → ${now.insp}`);
  // 隊長收掉那場（再下去），乙的錢包退回「還沒領」：留的紀錄還領得到，只給壹次
  await Promise.all(c.L.map(b => b.run("(b=>b&&b.click())([...document.querySelectorAll('.crate-res button,.crate-veil button')].find(x=>x.textContent.trim().startsWith('回到地面')))"))); await sleep(5000); const pid = run.split(":")[0]; await A.run(`__qa.NET.call("boardStep",{pid:${J(pid)},act:"again"})`); await sleep(1500);
  c.line(!(await db("boardRun/" + pid, "GET")), "那場收掉了"); c.line((await db("boardGift/" + c.ids[1], "GET")) === run, "乙的紀錄還在"); const w = await wallet(c.ids[1]); delete w.coopGift; await putWallet(c.ids[1], w);
  const late = await ask(Z, run); c.line(late && late.ok && late.found === B.chips, "收掉以後還領得到 " + J(late)); c.line((await ask(Z, run)).dup, "只給壹次");
  // 重新進來：存檔壹樣、入口寫拿過了
  const n = await reenter(c, 0, A.u); await n.run("__qa.go('crate')"); await n.until("!!document.querySelector('.crate-tonight')", 20000); c.line(await n.run("!!document.querySelector('.crate-tonight.done')"), "入口寫今晚拿過了"); await c.shot(n, "g2入口"); const s = await saved(c.ids[0]); c.line(J([s.insp, s.gift.got]) === J([now.insp, now.gift.got]), "重新進來存檔壹樣");
};
async function missed(c, H, gone, who = 1) { // who：第幾個人離開（0 是隊長）
  const A = c.L[1 - who], B = c.L[who]; await H.fight(c.L); const pid = await A.run("__crate.people.pid"); B.close(); await sleep(gone);
  const run = JSON.parse((await db("boardRun/" + pid, "GET")).j); run.s.over = "win"; run.s.how = "find"; run.s.there = run.s.players.filter(p => !p.npc && !p.away).map(p => p.id); /* 真的走完時 board.js 會記 */ run.n++;
  await db("boardRun/" + pid, "PUT", { r: run.n, j: J(run) }); await db(`parties/${pid}/phase`, "PUT", "done"); await sleep(1500);
  console.log("　　重開前隊伍", J(Object.keys(((await db("parties/" + pid, "GET")) || { members: {} }).members)), "走完後隊長那邊", J(await H.see(A)));
  const b = await reenter(c, who, B.u), veil = await b.until(VEIL, 30000); /* 慢的機器木箱頁還在「點燈中」：等 30 秒（12-24） */ await c.shot(b, "m0回來"); await c.shot(A, "m1在場的"); const s = await paid(c.ids[who]);
  console.log("　　回來的人", J({ 補發: veil, paid: s.paid, scenes: s.scenes, insp: s.insp }), "隊伍", J(Object.keys(((await db("parties/" + pid, "GET")) || { members: {} }).members))); console.log("　　回來的人看到", J(await b.run("document.body.innerText.replace(/\\s+/g,' ').slice(0,200)")));
  const a = await paid(c.ids[1 - who]); c.line(a.paid.includes(run.id), "在場的那位有記到");
  return { b, run, veil, s };
}
CASES.latepay = async (c, H) => {
  const { b, run, veil } = await missed(c, H, 1500); c.line(veil, "走完時不在的人，回來看到補發"); if (+arg("--trial", 0)) { console.log("　　" + (await b.run("(document.querySelector('.crate-room')||{innerText:''}).innerText.split('\\n').filter(Boolean).join('／')"))); return; }
  if (+arg("--gift", 0)) { await sleep(3000); const t = await b.run("(document.querySelector('.crate-veil .crate-gift')||{}).textContent||''"); console.log("　　", t); c.line(/挑/.test(t) && t.includes(c.L[0].u), "補發的卡上也有活動送的、能自己挑"); for (const t0 = Date.now(); Date.now() - t0 < 40000 && !((await doc("casinoWallets/" + c.ids[1])) || {}).coopGift;) await sleep(1000); c.line(!!((await doc("casinoWallets/" + c.ids[1])) || {}).coopGift, "籌碼也領到了"); await c.shot(b, "m2活動補發"); }
  if (!veil) return; await b.run("(()=>{const x=[...document.querySelectorAll('.crate-veil button')].find(k=>k.textContent.trim()==='收下');x&&x.click()})()"); await sleep(4000);
  const s = await paid(c.ids[1]); c.line(s.paid.includes(run.id), "補發有記進存檔");
  b.close(); const n = await reenter(c, 1, b.u); await n.run("__qa.go('crate')"); await sleep(5000); const t = await paid(c.ids[1]); c.line(!(await n.run(VEIL)) && J(t) === J(s), "再進來一次不會拿兩次");
};
// 寶箱的布包（shared/cellar/parcel.js）：兩個人的保底都先擺到快滿，甲開箱、乙看著。late：乙開完箱就關掉，走完才回來補拿
const parcelCase = async (c, H, late) => {
  const [A, B] = c.L, day = c.G.todayStr(), box = async id => { const P = (await doc("saves/" + id)).profiles.challenge; return { box: (P.cellar || {}).box || {}, finds: (P.cellar || {}).finds || {}, cloth: ((P.story || {}).bag || {})[c.G.treatMat()] || 0 }; };
  await Promise.all(c.L.map(b => b.run("(()=>{const P=__qa.P();(P.cellar=P.cellar||{}).box={dry:50,day:'2026-12-01',wk:'2026-12-01'}})()"))); const was = await Promise.all(c.ids.map(box)), pid = await A.run("__crate.people.pid");
  { const run = JSON.parse((await db("boardRun/" + pid, "GET")).j), x = run.s, t = x.things.find(q => q.chest), u = x.units.find(q => q.kind === "you" && q.owner === c.ids[0]), at = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dx, dy]) => ({ x: t.x + dx, y: t.y + dy })).find(p => !["#", undefined].includes(c.G.bdTile(x, p.x, p.y)) && !c.G.bdBlocked(x, p.x, p.y) && !x.units.some(q => !q.gone && q.x === p.x && q.y === p.y));
    Object.assign(t, { chest: "odd", item: null, san: 0 }); u.x = at.x; u.y = at.y; run.n++; await db("boardRun/" + pid, "PUT", { r: run.n, j: J(run) }); await sleep(3000); await A.run(`__board.act(${J(u.id)},{k:"see",to:${J(t.id)}})`); }
  for (const b of c.L) { c.line(await b.until("/箱底還有壹層|下面還有壹層/.test(document.querySelector('.crate-board,.crate-scene').parentElement.textContent)", 40000), `${b.u} 看到箱底有布包（開箱的是甲）`); await c.shot(b, "p0開箱"); }
  const see = async (b, i, n) => {
    c.line(await b.until("!!document.querySelector('.bdl-go')", 60000), `${b.u} 跳出拆布包`); await c.shot(b, "p1拆以前" + n); await b.run("document.querySelector('.bdl-go').click()"); c.line(await b.until("!!document.querySelector('.bdl.is-shown')", 30000), `${b.u} 拆開了：${await b.run("(document.querySelector('.bdl-what')||{}).textContent")}`); await c.shot(b, "p2拆開" + n);
    await sleep(600); await b.run("document.querySelector('.bdl-go').click()"); c.line(await b.until("!document.querySelector('.bdl')&&!!document.querySelector('.crate-parcel:not(.is-wrapped)')", 20000), `${b.u} 收進結果卡：${await b.run("(document.querySelector('.crate-parcel')||{}).textContent")}`); await c.shot(b, "p3結果卡" + n);
    let s; for (let k = 0; k < 30; k++) { s = await box(c.ids[i]); if (s.box.open === day) break; await sleep(500); } console.log("　　", b.u, J(s)); c.line(s.finds.glove === day && s.box.open === day && !s.box.parcel, `${b.u} 存檔記到今天拆過、東西進去了、手上沒有沒拆的`); c.line(s.cloth - was[i].cloth >= c.G.NUM.cellarParcel.oddCloth, `${b.u} 怪箱子的帽布進背包（${was[i].cloth} → ${s.cloth}）`); return s;
  };
  if (late) { const { b, veil } = await missed(c, H, 1500); c.line(veil, "乙回來看到補發"); const s = await see(b, 1, "補"); b.close(); const n = await reenter(c, 1, b.u); await n.run("__qa.go('crate')"); await sleep(5000); c.line(!(await n.run("!!document.querySelector('.bdl')")) && J(await box(c.ids[1])) === J(s), "再進來一次不會再拆"); return; }
  const run = JSON.parse((await db("boardRun/" + pid, "GET")).j); run.s.over = "win"; run.s.how = "find"; run.s.there = c.ids; run.n++; await db("boardRun/" + pid, "PUT", { r: run.n, j: J(run) }); await db(`parties/${pid}/phase`, "PUT", "done");
  const got = []; for (const [i, b] of c.L.entries()) got.push(await see(b, i, ""));
  for (const [i, b] of c.L.entries()) { b.close(); const n = await reenter(c, i, b.u); await n.run("__qa.go('crate')"); await n.until("!!document.querySelector('.crate-seats,.crate-people')", 20000); await sleep(3000); c.line(!(await n.run("!!document.querySelector('.bdl')")) && J(await box(c.ids[i])) === J(got[i]), `${n.u} 重新進來不會再拆、存檔壹樣`); }
};
CASES.parcel = (c, H) => parcelCase(c, H); CASES.parcellate = (c, H) => parcelCase(c, H, true);
// 隔天才回來：乙關掉以後，把伺服器上那場的編號改成昨天晚上十壹點出發（編號最後就是出發的時間），再讓他進來
CASES.nextday = async (c, H) => {
  const G = c.G, today = G.todayStr(), Y = G.addDays(today, -1), id = c.ids[1], cellar = async () => ((await doc("saves/" + id)).profiles.challenge || {}).cellar || {}, take = "(()=>{const x=[...document.querySelectorAll('.crate-veil button')].find(k=>k.textContent.trim()==='收下');x&&x.click()})()";
  const { CELLAR_DATA } = await import(require("url").pathToFileURL(require("path").resolve("functions/shared/cellar_day_data.js")).href), D = CELLAR_DATA.days[Y] || {}, daily = D.scene && D.week + "/" + D.scene.id; // 網頁用的編號前面有週名
  let B = c.L[1], kept = false; await B.run("(async()=>{const P=__qa.P();(P.cellar=P.cellar||{}).box={dry:50,day:'2026-12-01',wk:'2026-12-01'};(await import('/src/core/ui_core.js')).persistNow()})()"); // 只改 P 再 flush 不會送：沒有排過要存的。要看伺服器上真的有了（12-25）
  for (let k = 0; k < 30 && !kept; k++) { kept = ((await cellar()).box || {}).dry === 50; if (!kept) await sleep(500); } c.line(kept, "保底擺到快滿，伺服器上存好了"); if (!kept) return;
  await H.fight(c.L); const pid = await c.L[0].run("__crate.people.pid"); B.close(); await sleep(1500);
  const run = JSON.parse((await db("boardRun/" + pid, "GET")).j), was = run.s.things.find(t => t.chest); run.s.over = "win"; run.s.how = "find"; run.s.there = c.ids;
  const back = async (n, change) => { run.id = G.bpRunId(pid, Date.parse(Y + "T23:00:00+08:00") + n); change(); run.n++; await db("boardRun/" + pid, "PUT", { r: run.n, j: J(run) }); await db(`parties/${pid}/phase`, "PUT", "done"); await sleep(1500); B = await reenter(c, 1, B.u); const seen = await B.until(VEIL + "||!!document.querySelector('.bdl')", 30000); await c.shot(B, "n" + n + "回來"); return seen; };
  c.line(!!was, "這場有寶箱"); c.line(await back(1, () => Object.assign(was, { chest: "odd", item: null, san: 0, opened: true, seen: true })), "常設的那場：隔天回來看到補發");
  if (await B.until("!!document.querySelector('.bdl-go')", 15000)) { await B.run("document.querySelector('.bdl-go').click()"); await B.until("!!document.querySelector('.bdl.is-shown')", 30000); await sleep(600); await B.run("document.querySelector('.bdl-go').click()"); await sleep(1500); }
  let s; for (let k = 0; k < 30; k++) { s = await cellar(); if ((s.paid || []).includes(run.id)) break; await sleep(500); } console.log("　　", J(s.box)); const b = s.box || {};
  c.line(b.day === Y && b.got === Y && b.odd === Y, `開箱、找到布包都記在出發那天 ${Y}`); c.line(b.open === today && !b.parcel, "布包是今天拆的"); await B.run(take); await sleep(4000); B.close();
  c.line(!!daily, "昨天有每日場景（npm run cloud -- mid --screens 隔天補拿 會撥到有的那天）"); if (!daily) return;
  c.line(await back(2, () => { run.scene = daily; run.s.things = run.s.things.filter(t => !t.chest); }), "昨天的每日場景：隔天回來也看到補發");
  for (let k = 0; k < 30; k++) { s = await cellar(); if ((s.paid || []).includes(run.id)) break; await sleep(500); } console.log("　　", J({ scenes: s.scenes, pay: s.pay, walk: s.walk }));
  c.line(!!(s.scenes || {})[daily] && s.pay.today !== daily, "記在昨天的那場，今天的那場沒有被當成走過"); let sea; for (let k = 0; k < 30; k++) { sea = ((await doc("casinoWallets/" + id)) || {}).cellarDive || {}; if ((sea.ids || []).includes(daily)) break; await sleep(500); } c.line((sea.ids || []).includes(daily) && sea.day === today, "海底撈認得昨天的每日場景，次數算今天的：" + J(sea)); await B.run(take); await sleep(4000); B.close();
  const n = await reenter(c, 1, B.u); await n.run("__qa.go('crate')"); await sleep(5000); const z = await cellar(); c.line(!(await n.run(VEIL)) && J([z.paid, z.scenes, z.box]) === J([s.paid, s.scenes, s.box]), "再進來一次不會再給");
};
// 今天的每日場景：兩個人真的進到那壹場（不是悄悄換成別的），海底撈也認得（12-25：伺服器認不得網頁的編號）
CASES.today = async (c, H) => {
  const s = await H.same(c.L, "進場"), pid = await c.L[0].run("__crate.people.pid"), run = JSON.parse((await db("boardRun/" + pid, "GET")).j), { CELLAR_DATA } = await import(require("url").pathToFileURL(require("path").resolve("functions/shared/cellar_day_data.js")).href), D = CELLAR_DATA.days[c.G.todayStr()] || {};
  c.line(!!D.scene && run.scene === D.week + "/" + D.scene.id, "進的是今天的每日場景：" + run.scene); c.line(!!s && !!D.scene && D.scene.put.every(p => s.units.concat(s.things).some(x => x.id === p.id || x.id.startsWith(p.id))), "裡面擺的是那壹場的東西");
  const r = await c.L[0].run(`__qa.NET.call("casino",{act:"cellarDive",scene:${J(run.scene)}}).then(r=>JSON.stringify(r))`); console.log("　　海底撈", r); c.line(!/不認得/.test(r), "海底撈認得這壹場");
};
// 自己走今天的每日場景：每個人各走各的，走完要跟伺服器說、錢包要記到這壹場、撈到的籌碼要真的進錢包。撈到有機率（B1 四成）：都沒撈到就把今天的紀錄清掉再問，問到有為止
CASES["inv-dive"] = async c => {
  const { CELLAR_DATA } = await import(require("url").pathToFileURL(require("path").resolve("functions/shared/cellar_day_data.js")).href), D = CELLAR_DATA.days[c.G.todayStr()] || {}, id = D.scene && D.week + "/" + D.scene.id; c.line(!!id, "今天有每日場景"); if (!id) return;
  const ids = await Promise.all(c.L.map(b => b.run("__qa.me().id"))), wallet = i => doc("casinoWallets/" + ids[i]), put = (p, x) => fetch(fsUrl(p) + "?updateMask.fieldPaths=data", { method: "PATCH", headers: OWNER, body: J({ fields: { data: { stringValue: J(x) } } }) }); let got = 0;
  await c.L[0].run('__qa.casino({act:"info"}).catch(()=>0)'); const house = (await doc("casinoHouse/main")) || {}; house.sea = 1e7; await put("casinoHouse/main", house);
  for (const [i, b] of c.L.entries()) {
    const w0 = await wallet(i), had = w0.chips; delete w0.cellarDive; await put("casinoWallets/" + ids[i], w0); /* 前一種走法撈過的不算 */ c.line(await b.run("(b=>{if(b)b.click();return !!b})(document.querySelector('.crate-place.k-today'))"), `${b.u} 選了今天的每日場景`); await sleep(500); await b.run("document.querySelector('.crate-go').click()"); c.line(await b.until(IN, 40000), `${b.u} 自己下去了`);
    const s = JSON.parse(await b.run("JSON.stringify(__board.s)") || "null"); c.line(!!s && D.scene.put.every(p => s.units.concat(s.things).some(x => x.id === p.id || x.id.startsWith(p.id))), "進的是那壹場"); await b.run("(()=>{const s=__board.s;s.over='win';s.how='push';__board.finish()})()");
    c.line(await b.until("!!document.querySelector('.crate-res')", 30000), `${b.u} 看到結果卡`); let w; for (let k = 0; k < 40; k++) { w = await wallet(i); if (((w.cellarDive || {}).ids || []).includes(id)) break; await sleep(500); }
    c.line(((w.cellarDive || {}).ids || []).includes(id), `${b.u} 走完，伺服器記到撈過這壹場`); await sleep(1500); await c.shot(b, "d1結果"); const n = w.chips - had, card = await b.run("(document.querySelector('.crate-res')||{}).textContent||''"); console.log("　　", b.u, "撈到", n, "錢包", had, "→", w.chips);
    if (n > 0) { got++; c.line(card.includes(n.toLocaleString("en-US")), `${b.u} 的結果卡寫了 ${n.toLocaleString("en-US")}`); }
    // 留言牌：路徑用去掉週名的編號（shared/coop/trace.js 的 traceRoomKey）。第壹個人留，後面的人看得到、讚得到
    const key = c.G.traceRoomKey(id), tap = t => b.until(`(()=>{const x=[...document.querySelectorAll('.tr-form button')].find(k=>k.textContent.trim()===${J(t)});if(!x)return false;x.click();return true})()`, 10000), signs = async () => Object.values((await db(`traces/rooms/${key}/signs`, "GET")) || {});
    if (i) { c.line(await b.until("[...document.querySelectorAll('.tr-sign')].some(e=>e.textContent.includes('前面有東西'))", 15000), `${b.u} 看得到 ${c.L[0].u} 留的牌子`); if (i === 1) { await b.run("(x=>x&&x.click())(document.querySelector('.tr-like'))"); let l = []; for (let k = 0; k < 30; k++) { l = await signs(); if (l.some(x => x.likes > 0)) break; await sleep(500); } c.line(l.some(x => x.likes > 0), `${b.u} 讚得到`); } continue; }
    c.line((await tap("留壹塊牌子")) && (await tap("前面有＿＿")) && (await tap("前面有東西")), `${b.u} 按得到「留壹塊牌子」`); let l = []; for (let k = 0; k < 30; k++) { l = await signs(); if (l.length) break; await sleep(500); }
    c.line(l.length === 1 && l[0].by === ids[0] && l[0].room === key, "牌子留好了：" + J(l.map(x => [x.room, x.tpl, x.word]))); await c.shot(b, "d2牌子");
  }
  const A = c.L[0]; for (let k = 0; k < 20 && !got; k++) { const w = await wallet(0), had = w.chips; delete w.cellarDive; await put("casinoWallets/" + ids[0], w); const r = await A.run(`__qa.casino({act:"cellarDive",scene:${J(id)}}).then(r=>r,e=>({error:e.message}))`); if (r && r.found) { got++; c.line((await wallet(0)).chips - had === r.found, `再問 ${k + 1} 次：撈到 ${r.found}，錢包真的多了`); } else if (!r || !r.ok) { console.log("　　", J(r)); break; } }
  c.line(got > 0, "每日場景真的撈得到籌碼");
};
// 隊長在走完的時候剛好不在，半分鐘後回來：還在隊伍裡，拿得到那一場（以前 10 秒就被移走）
CASES.latelead = async (c, H) => { const { veil } = await missed(c, H, 28000, 0); c.line(veil, "隊長走完時不在，半分鐘後回來看到補發"); };
CASES.lategone = async (c, H) => { const { veil, s, run } = await missed(c, H, 80000); console.log("　　離開 80 秒才回來：" + (veil || s.paid.includes(run.id) ? "有補發" : "沒有補發")); };

// ---------- 同時撿、同時推：把兩個人擺到目標旁邊，再一起出手 ----------
async function place(c, H, ids, target) {
  const G = c.G, pid = await c.L[0].run("__crate.people.pid"), run = JSON.parse((await db("boardRun/" + pid, "GET")).j), s = run.s, used = [];
  for (const id of ids) {
    const u = s.units.find(x => x.id === id), near = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([x, y]) => ({ x: target.x + x, y: target.y + y })).filter(p => !(["#", "~", undefined].includes(G.bdTile(s, p.x, p.y))) && !G.bdBlocked(s, p.x, p.y) && !used.some(q => q.x === p.x && q.y === p.y));
    const taken = p => s.units.find(x => x !== u && !x.gone && x.x === p.x && x.y === p.y), cell = near.find(p => !taken(p)) || near[0], other = cell && taken(cell); if (u && other) { other.x = u.x; other.y = u.y; } // 旁邊都站了人：換位子
    if (!u || !cell) return null; u.x = cell.x; u.y = cell.y; u.acted = false; u.moved = false; used.push(cell);
  }
  run.n++; run.ev = []; await db("boardRun/" + pid, "PUT", { r: run.n, j: J(run) }); await sleep(3000); return H.st(c.L[0]);
}
const both = (c, list) => Promise.all(c.L.map((b, i) => b.run(`__board.act(${J(list[i][0])},${J(list[i][1])})`)));
CASES.grab = async (c, H) => {
  let s = await H.fight(c.L); const t = s.things.find(x => x.take && !x.held && !x.gone); if (!t) return c.line(false, "這一局沒有撿得起來的東西");
  const ids = c.ids.map(o => s.units.find(u => u.kind === "you" && u.owner === o).id); s = await place(c, H, ids, t); c.line(!!s, "兩個人擺到東西旁邊了"); if (!s) return;
  await both(c, ids.map(id => [id, { k: "walk", x: t.x, y: t.y }])); await sleep(6000); s = await H.same(c.L, "同時撿"); const got = s.things.find(x => x.id === t.id), there = s.units.filter(u => !u.gone && u.x === t.x && u.y === t.y);
  console.log("　　", t.id, "在誰手上", got.held, "那格站著", J(there.map(u => u.id))); c.line(there.length === 1 && got.held === there[0].id, "只有站上去的那一個拿到");
  for (const b of c.L) { const v = await H.see(b); c.line(await H.free(b), `${b.u} 沒有卡住`); console.log(`　　${b.u} 提示「${v.hint}」`); await c.shot(b, "t1撿完"); }
};
CASES.shove = async (c, H) => {
  let s = await H.fight(c.L); const foe = c.G.bdFoes(s).find(x => !x.quiet); const ids = c.ids.map(o => (s.units.find(u => u.kind === "pepe" && u.owner === o && !u.down) || {}).id);
  s = await place(c, H, ids, foe); c.line(!!s, "兩隻佩佩擺到同壹隻旁邊了"); if (!s) return; const hp = s.units.find(u => u.id === foe.id).hp;
  await both(c, ids.map(id => [id, { k: "push", to: foe.id }])); await sleep(7000); s = await H.same(c.L, "同時推"); const after = s.units.find(u => u.id === foe.id), acted = ids.map(id => s.units.find(u => u.id === id).acted);
  console.log("　　血", hp, "→", after.gone ? "安靜了" : after.hp, "兩隻出手了嗎", J(acted), "結束", J(s.over)); c.line(after.gone || s.over || acted.every(Boolean), "兩個人的推都算到了");
  for (const b of c.L) { const v = await H.see(b); c.line(await H.free(b), `${b.u} 沒有卡住`); console.log(`　　${b.u} 提示「${v.hint}」`); await c.shot(b, "t2推完"); }
};

// ---------- 玩到一半的畫面：13 種大小真的點 ----------
// 單子開著改大小（ui_reach_live 的 resizeOpen），改完回到這個瀏覽器原本的大小
const grow = (c, H, b, name, box) => { const [w, h] = c.size(b.i); return require("./ui_reach_live.cjs").resizeOpen(b, name, box, { out: require("path").join(require("path").dirname(__dirname), "..", "cloud_out", "改大小"), check: (t, ok) => c.line(ok, t), end: [w, h, w < 900] }); };
CASES.hat = async (c, H) => {
  const [A, B] = c.L, me = s => s.players.find(p => p.id === c.ids[0]), mine = s => s.units.filter(u => u.kind === "pepe" && u.owner === c.ids[0]), click = (b, q) => b.run(`(()=>{const e=document.querySelector(${J(q)});if(!e)return false;e.click();return true})()`);
  let s = await H.same(c.L, "進場"); c.line(me(s).rack.length === 3, `盒子裡有 ${me(s).rack.join("、")}`); const keys = mine(s).map(u => u.key), was = mine(s).map(u => u.look.帽子);
  c.line(await click(A, ".crate-hatb"), "甲看得到換帽子，按得開"); await sleep(500); await click(A, ".crate-hats .crate-bagone"); await sleep(300); await c.shot(A, "h0帽盒"); await grow(c, H, A, "帽盒", ".crate-hats"); await click(A, ".crate-bagsheet .crate-go");
  const hat = me(s).rack[0]; for (let k = 0; k < 60; k++) { s = await H.st(B); if (s && me(s).wear === hat) break; await sleep(250); } c.line(!!s && me(s).wear === hat && mine(s).filter(u => u.look.帽子 === hat).length === was.filter(x => x === hat).length + 1 /* 進場時可能已經有壹隻自己戴著同壹款（帳號的佩佩、今天盒裡的帽子都會變），所以看多了壹頂 */, `乙看到甲的佩佩戴上${hat}`); await sleep(1500); await c.shot(A, "h1戴上"); await c.shot(B, "h1戴上"); s = await H.same(c.L, "戴上以後");
  const u = mine(s)[0], foe = c.G.bdFoes(s)[0]; c.line(await place(c, H, [u.id], foe), "把甲的佩佩擺到牠旁邊"); await A.run(`__board.act(${J(u.id)},{k:"push",to:${J(foe.id)}})`); await sleep(5000); s = await H.st(A); c.line(!!s && s.mode === "turn" && me(s).wear === hat, "開打了，還戴著"); c.line(!(await A.run("(e=>!!e&&!e.hidden)(document.querySelector('.crate-hatb'))")), "換帽子的鈕不見了");
  await A.run(`__board.act(${J(u.id)},{k:"hat",hat:""})`); await sleep(2500); s = await H.same(c.L, "開打以後"); c.line(me(s).wear === hat, "開打以後換不了");
  let P = null; for (let k = 0; k < 40; k++) { const d = await doc("saves/" + c.ids[0]); P = d && d.profiles.challenge; if (P && P.cellar && P.cellar.hats) break; await sleep(500); } c.line(!!P && !!P.cellar.hats && P.cellar.hats.used.join() === hat, "存檔記得今天戴過這頂"); c.line(!!P && keys.every(k => P.pepes[k]) && mine(s).every((x, i) => x.key === keys[i]), `佩佩本人沒變（原本 ${was.join("、")}）`);
};
CASES.reach = async (c, H) => {
  const { measure, report } = require("./ui_reach_live.cjs"), [A, B] = c.L, rows = [], out = process.env.REACH_OUT || require("path").join(require("os").tmpdir(), "crate_reach");
  const m = (b, name, ready) => measure(b, name, rows, { out, back: c.size(b.i), ready }), click = (b, js) => b.run(js).then(() => sleep(900));
  const tapText = t => `(()=>{const x=[...document.querySelectorAll('button')].find(k=>k.offsetParent&&k.textContent.trim().startsWith(${J(t)}));x&&x.click();return !!x})()`;
  const must = async (label, js) => { const ok = await A.run(js); if (!ok) c.line(false, "沒走到：" + label); return ok; };
  await m(A, "走棋盤·逛"); await A.run("(document.querySelector('.crate-swapbag')||{click(){}}).click()"); await sleep(500); if (await must("換道具", "!!document.querySelector('.crate-bagsheet')")) { await m(A, "走棋盤·換道具"); await A.run("document.querySelector('.crate-bagsheet .crate-go').click()"); await sleep(500); } await A.run("(document.querySelector('.crate-hatb')||{click(){}}).click()"); await sleep(500); if (await must("帽盒", "!!document.querySelector('.crate-hats')")) { await m(A, "走棋盤·帽盒"); await A.run("document.querySelector('.crate-bagsheet .crate-go').click()"); await sleep(500); } await A.run("document.querySelector('.crate-scene .crate-back').click()"); await sleep(400); if (await must("離開前確認", "!!document.querySelector('.crate-scene')")) await m(A, "離開前確認·逛");
  await sleep(3000); await H.fight(c.L); await m(A, "走棋盤·回合制");
  await click(A, "document.querySelector('.crate-scene .crate-back').click()"); await m(A, "離開前確認·回合制"); await sleep(3000);
  await must("說", tapText("說")); await sleep(600); await m(A, "短句展開"); await A.run("[...document.querySelectorAll('.crate-sayb')].length && " + tapText("說")); await sleep(600);
  await must("道具", tapText("道具")); await sleep(600); await A.run("document.querySelector('.crate-say-x')?.click()"); await sleep(500); await m(A, "道具匣"); /* 敘述卡按 ✕ 就收掉，收掉再量 */ await A.run("document.querySelector('.crate-traybk')?.click()"); await sleep(600);
  await A.run("document.querySelectorAll('.crate-mate')[1]?.click()"); await sleep(900); await m(A, "選了佩佩·動作列");
  if (B) { await H.pressEnd(B); await sleep(2500); await m(A, "隊友按了結束·倒數"); await sleep(9000); }
  const pid = await A.run("__crate.people.pid"), run = JSON.parse((await db("boardRun/" + pid, "GET")).j); run.s.over = "win"; run.s.how = "find"; run.n++; run.ev = [];
  await db("boardRun/" + pid, "PUT", { r: run.n, j: J(run) }); await db(`parties/${pid}/phase`, "PUT", "done"); await sleep(8000); await m(A, "結果卡");
  for (const b of c.L) { await b.run(tapText("回到地面")); } await sleep(6000);
  await m(A, "走完回地面·隊長"); if (B) await m(B, "走完回地面·隊員");
  await click(A, "(document.querySelector('.crate-who')||document.querySelector('.crate-ask'))?.click()"); await sleep(1500); await m(A, "找誰壹起下去·有隊伍", "(()=>{if(!document.querySelector('.crate-asks'))document.querySelector('.crate-ask, .crate-who')?.click()})()");
  report(rows); fs2.writeFileSync(require("path").join(out, "rows.json"), J(rows));
};

exports.names = Object.keys(CASES);
exports.run = async (name, c) => {
  if (!CASES[name]) throw new Error("沒有這個狀況：" + name + "（有：" + exports.names.join("、") + "）");
  await CASES[name](c, helpers(c));
  for (const b of c.L) { const e = [...new Set(b.errs)].filter(x => !/favicon|ERR_|net::/.test(x)); c.line(!e.length, `${b.u} 的畫面沒有出錯` + (e.length ? "：" + e.slice(0, 3).join("｜").slice(0, 400) : "")); }
};
