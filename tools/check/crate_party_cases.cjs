// 壹起下地下的各種狀況（crate_party.cjs --case 名字 叫進來，進場以後接手）。新狀況加在 CASES。
//   reload   第二個人重新整理（走到壹半）      reloadA  隊長重新整理
//   reopen   第二個人關掉分頁、3 秒後再開      gone     關掉 25 秒不回來，再開
//   offline5／offline30  第二個人斷網幾秒      endundo  按結束又取消      bothend  兩個人同壹瞬間按結束
//   race     兩個人同時走同壹格、同時推同壹隻  leaveA   隊長中途離開      leaveall 全部離開，旅客回不回館裡
//   spam     兩邊快速亂點
//   ghost    同帳號另一個分頁關掉
//   inv-casino／inv-cellar／inv-noflag  收到邀請時在賭場／舊地下／沒開開關
//   inv-late 邀的人自己先下去了，被邀的才按接受
const { open, sleep } = require("./crate_check.cjs");

const J = JSON.stringify;
const IN = "window.__board&&!__board.busy&&!!document.querySelector('.crate-scene')";
const SEE = `({scene:!!document.querySelector('.crate-scene'),home:!!document.querySelector('.crate-seats,.crate-people'),busy:!!(window.__board&&__board.busy),card:(document.querySelector('.crate-veil:not([hidden]) h2')||{}).textContent||'',mates:[...document.querySelectorAll('.crate-matec')].map(e=>e.textContent),hint:(document.querySelector('.crate-hint')||{}).textContent||'',end:(document.querySelector('.crate-end')||{}).textContent||'',notes:[...document.querySelectorAll('.note,.toast,.inv-note,[class*=note]')].map(e=>e.textContent).filter(Boolean).slice(-3)})`;

function helpers(c) {
  const { line, ids } = c, see = b => b.run(SEE), st = b => b.run("window.__board?JSON.stringify(__board.s):''").then(x => (x ? JSON.parse(x) : null));
  // 兩邊的壹場是不是壹樣
  const same = async (L, label) => { const s = await Promise.all(L.map(st)); line(s.every(Boolean) && new Set(s.map(J)).size === 1, `${label}：兩邊狀態壹樣`); return s[0]; };
  // 走到回合制
  const fight = async L => {
    const [A] = L;
    for (let i = 0; i < 14; i++) {
      const k = i % L.length, b = L[k], s = await st(b); if (!s || s.mode === "turn" || s.over) break;
      const G = c.G, you = s.units.find(u => u.kind === "you" && u.owner === ids[k]), f = G.bdMain(s)[0], p = you && G.bdReach(s, you).sort((x, y) => G.bdDist(x, f) - G.bdDist(y, f))[0];
      if (!p) continue; await b.run(`__board.act(${J(you.id)},{k:"walk",x:${p.x},y:${p.y}})`); await sleep(1200); await b.until("!__board.busy", 15000);
    }
    await sleep(2500); const s = await st(A); line(!!s && s.mode === "turn", "走到回合制了"); return s;
  };
  const pressEnd = b => b.run("(async()=>{const c=()=>document.querySelector('.crate-end').click();c();await new Promise(r=>setTimeout(r,250));if(/再按/.test(document.querySelector('.crate-end').textContent))c();return document.querySelector('.crate-end').textContent})()");
  // 照玩家的路重新進館（不加 qa=，不然它會自己再叫壹次 go）
  const comeBack = async (b, note) => {
    await b.send("Page.navigate", { url: `http://localhost:${c.port}/?user=${encodeURIComponent(b.u)}&crate=1` });
    await sleep(1500); const ok = await b.until("window.__qa&&__qa.NET&&__qa.NET.loggedIn", 60000); if (!ok) return line(false, note + "：重新進來登不進去"); await sleep(800); await b.run("__qa.enter()");
    const back = await b.until(IN, 25000); line(back, `${note}：回到走到壹半的那場`); if (!back) console.log("　　看到", J(await see(b))); return back;
  };
  return { see, st, same, fight, pressEnd, comeBack };
}

const CASES = {
  async reload(c, H) { const [A, B] = c.L; await H.fight(c.L); const before = await H.st(A); await c.shot(B, "r0重整前"); if (await H.comeBack(B, "重新整理")) { await sleep(1500); const s = await H.same([A, B], "重新整理後"); c.line(!!s && s.round === before.round, "回合沒有跳掉"); } console.log("　　隊長看到", J(await H.see(A))); await c.shot(B, "r1重整後"); },
  async reloadA(c, H) { const [A, B] = c.L; await H.fight(c.L); await c.shot(B, "r0重整前"); if (await H.comeBack(A, "隊長重新整理")) { await sleep(1500); await H.same([A, B], "隊長重整後"); } console.log("　　另壹個人看到", J(await H.see(B))); },
  async reopen(c, H) { await away(c, H, 3000, "關掉 3 秒再開"); },
  async gone(c, H) { await away(c, H, 25000, "關掉 25 秒再開"); },
  // 同一個帳號另開一個分頁再關掉：舊連線斷掉不能讓還在玩的人變成離線（在線狀態一個帳號只有一格）
  async ghost(c, H) {
    const [A, B] = c.L; await H.fight(c.L); const g = await open(`http://localhost:${c.port}/?user=${encodeURIComponent(B.u)}`, ...c.size(1)); await g.until("window.__qa&&__qa.NET.loggedIn", 60000); await sleep(3000); await g.send("Page.navigate", { url: "about:blank" }); await sleep(c.PARTY_WAIT); g.close();
    const seen = await A.run(`(__qa.NET.roster.find(r=>r.id===${J(c.ids[1])})||{}).status`), n = await A.run("Object.keys((__crate.people.party||{members:{}}).members).length"); c.line(seen === "online", `關掉另一個分頁以後，隊友看到他還在線（${seen}）`); c.line(n === 2, `隊伍還是兩個人（${n}）`); await c.shot(A, "h0");
  },
  async offline5(c, H) { await offline(c, H, 5000); },
  async offline30(c, H) { await offline(c, H, 30000); const v = await H.see(c.L[1]); c.line(!v.scene && v.home, "離線太久被移出的人回到木箱頁（不是停在舊畫面）"); },
  async endundo(c, H) {
    const [A, B] = c.L; await H.fight(c.L); const round = (await H.st(A)).round; await H.pressEnd(B); await sleep(2500);
    console.log("　　B 按結束後 A 看到", J((await H.see(A)).end), "B 看到", J((await H.see(B)).end)); await c.shot(A, "u0倒數");
    await B.run("document.querySelector('.crate-end').click()"); await sleep(2500);
    console.log("　　B 取消後 A 看到", J((await H.see(A)).end), "B 看到", J((await H.see(B)).end)); c.line(!/秒/.test((await H.see(A)).end), "取消以後倒數停掉"); await sleep(c.G.NUM.cellarBoard.party.endMs + 3000);
    c.line((await H.st(A)).round === round, "取消以後時間過了也不會自己往下走"); await H.same([A, B], "取消後");
  },
  async bothend(c, H) { const [A, B] = c.L; await H.fight(c.L); const round = (await H.st(A)).round; await Promise.all([A, B].map(H.pressEnd)); await sleep(9000); const s = await H.same([A, B], "同時按結束"); c.line(!!s && (s.over || s.round === round + 1), `只過壹回合（${round} → ${s && s.round}）`); for (const b of [A, B]) c.line(!(await H.see(b)).busy, `${b.u} 沒有卡住`); },
  async race(c, H) {
    const [A, B] = c.L, G = c.G; await H.fight(c.L);
    let s = await H.st(A); const yous = c.ids.map(id => s.units.find(u => u.kind === "you" && u.owner === id)), r = yous.map(u => G.bdReach(s, u)), both = r[0].find(p => r[1].some(q => q.x === p.x && q.y === p.y));
    if (both) {
      await Promise.all([A, B].map((b, i) => b.run(`__board.act(${J(yous[i].id)},{k:"walk",x:${both.x},y:${both.y}})`))); await sleep(5000);
      s = await H.same([A, B], "搶同壹格"); const there = s.units.filter(u => u.x === both.x && u.y === both.y && !u.gone); c.line(there.length === 1, `那格只站壹個（${there.length}）`);
      for (const b of [A, B]) { const v = await H.see(b); c.line(!v.busy, `${b.u} 沒有卡住`); console.log(`　　${b.u} 提示「${v.hint}」`); }
    } else console.log("　　這局沒有兩個人都走得到的格子");
    // 同時各拿自己的佩佩推同壹隻
    s = await H.st(A); const seqs = c.ids.map(id => { const u = s.units.find(x => x.kind === "pepe" && x.owner === id && !x.acted && !x.down), foe = G.bdFoes(s)[0]; if (!u || !foe) return null; const spot = G.bdReach(s, u).concat([{ x: u.x, y: u.y }]).find(p => G.bdDist(p, foe) === 1); return spot ? { u: u.id, spot, foe: foe.id } : null; });
    if (seqs.every(Boolean)) {
      await Promise.all([A, B].map((b, i) => b.run(`(async()=>{const W=ms=>new Promise(r=>setTimeout(r,ms));await __board.act(${J(seqs[i].u)},{k:"walk",x:${seqs[i].spot.x},y:${seqs[i].spot.y}});for(let i=0;i<60&&__board.busy;i++)await W(100);await __board.act(${J(seqs[i].u)},{k:"push",to:${J(seqs[i].foe)}})})()`)));
      await sleep(6000); await H.same([A, B], "同時推同壹隻"); for (const b of [A, B]) c.line(!(await H.see(b)).busy, `${b.u} 沒有卡住`);
    } else console.log("　　這局沒有兩邊都推得到的站位");
  },
  async leaveA(c, H) {
    const [A, B] = c.L; await H.fight(c.L); await A.run("document.querySelector('.crate-scene .crate-back').click()"); await sleep(500); await A.run("document.querySelector('.crate-scene .crate-back')?.click()"); await sleep(3000);
    console.log("　　隊長看到", J(await H.see(A))); console.log("　　留下的人看到", J(await H.see(B))); await c.shot(B, "l0隊長走了");
    const s = await H.st(B); c.line(!!s && !s.units.some(u => u.owner === c.ids[0] && !u.gone), "留下的人看到隊長上去了");
    await H.pressEnd(B); await sleep(9000); const t = await H.st(B); c.line(!!t && (t.over || t.round > s.round), "只剩壹個人能把回合走下去"); await c.shot(B, "l1");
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
    await sleep(c.G.NUM.cellarBoard.party.endMs + 8000); await H.same(c.L, "亂點以後"); for (const b of c.L) { const v = await H.see(b); c.line(!v.busy, `${b.u} 沒有卡住`); console.log(`　　${b.u}`, J(v.end), J(v.hint)); } await c.shot(c.L[0], "s0");
  },
};
// 收邀請的各種情況。away：第二個人按接受之前在哪裡
const invite = async (c, H) => { const [A, B] = c.L; await A.run("document.querySelector('.crate-ask').click()"); await sleep(2500); const ok = await A.run(`(()=>{const li=[...document.querySelectorAll(".crate-asks li")].find(x=>x.textContent.includes(${J(B.u)}));const g=li&&li.querySelector("button.go");if(!g)return false;g.click();return true})()`); c.line(ok, "隊長按得到邀請"); const card = await B.until("!!document.querySelector('.inv-in')", 20000); c.line(card, "被邀的人看到邀請卡"); return card; };
const accept = b => b.run("(()=>{const x=[...document.querySelectorAll('.inv-in button')].find(k=>k.textContent.trim().startsWith('接受'));if(!x)return false;const r=x.getBoundingClientRect(),e=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);x.click();return !!e&&(x===e||x.contains(e))})()");
async function invAway(c, H, note, prep) {
  const [A, B] = c.L; await prep(B); await sleep(2500); await c.shot(B, "i0在別處"); if (!(await invite(c, H))) return; await c.shot(B, "i1邀請卡");
  c.line(await accept(B), note + "：接受鈕按得到（沒被蓋住）"); await sleep(5000); await c.shot(B, "i2接受後"); await c.shot(A, "i3隊長");
  const v = await H.see(B); c.line(v.home, note + "：接受後到木箱頁"); console.log("　　被邀的人看到", J(v)); c.line(await A.until("Object.keys((__crate.people.party||{members:{}}).members).length>=2", 15000), note + "：隊長看到他進隊");
}
CASES["inv-casino"] = (c, H) => invAway(c, H, "在賭場時", b => b.run("__qa.go('casino')"));
CASES["inv-cellar"] = (c, H) => invAway(c, H, "在舊地下時", b => b.run("__qa.go('cellar')"));
CASES["inv-noflag"] = (c, H) => invAway(c, H, "沒開開關", async b => { await b.run("localStorage.removeItem('pm4_crate');__qa.go('lobby')"); });
CASES["inv-late"] = async (c, H) => {
  const [A, B] = c.L; if (!(await invite(c, H))) return; await A.run("(()=>{const s=[...document.querySelectorAll('.crate-asks button')].find(x=>x.textContent.trim()==='好了');s&&s.click()})()"); await sleep(500);
  console.log("　　隊長的大按鈕", J(await A.run("(document.querySelector('.crate-go')||{}).textContent")));
  await A.run("document.querySelector('.crate-go').click()"); const solo = await A.until(IN, 20000); c.line(solo, "邀請還沒回，隊長自己先下去");
  await c.shot(B, "j0卡還在"); await accept(B); c.line(await B.until("document.body.textContent.includes('先下去了')", 8000), "晚接受的人看到「他先下去了」"); await sleep(3000); console.log("　　按接受的人看到", J(await H.see(B))); console.log("　　先下去的人看到", J(await H.see(A))); await c.shot(B, "j1"); await c.shot(A, "j2");
  c.line(!(await H.see(A)).busy && !!(await A.run("!!document.querySelector('.crate-scene')")), "先下去的人那場沒有被拆掉");
};

// 關掉分頁幾毫秒再開壹個同壹個人
async function away(c, H, ms, note) {
  const [A, B] = c.L; await H.fight(c.L); B.close(); await sleep(ms); console.log("　　他不在的時候隊長看到", J(await H.see(A))); await c.shot(A, "g0他不在");
  const b = Object.assign(await open(`http://localhost:${c.port}/?user=${encodeURIComponent(B.u)}&crate=1`, ...c.size(1)), { u: B.u, i: 1 }); c.L[1] = b;
  if (ms > 10000) { // 已經被移出隊伍：回來只到大廳，要跳一句說明
    await b.until("window.__qa&&__qa.NET.loggedIn", 60000); await sleep(800); await b.run("__qa.enter()");
    c.line(await b.until("document.body.textContent.includes('你離線太久，隊伍先走了')", 8000), "回來的人看到為什麼只剩大廳"); console.log("　　隊長看到", J(await H.see(A))); await c.shot(b, "g1回來"); await c.shot(A, "g2隊長"); if (ok) await H.same([A, b], note);
    await c.shot(b, "g1回來"); return;
  }
  const ok = await H.comeBack(b, note); await sleep(1500); console.log("　　回來的人看到", J(await H.see(b)));
}
async function offline(c, H, ms) {
  const [A, B] = c.L; await H.fight(c.L); const net = off => B.send("Network.emulateNetworkConditions", { offline: off, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  await B.send("Network.enable"); await net(true); await sleep(1000);
  await H.pressEnd(B); await sleep(ms); console.log("　　斷網中 B 看到", J(await H.see(B))); console.log("　　斷網中 A 看到", J(await H.see(A))); await c.shot(B, "o0斷網"); await c.shot(A, "o1隊長");
  await net(false); await sleep(10000); console.log("　　接回後 B 看到", J(await H.see(B))); console.log("　　接回後 A 看到", J(await H.see(A))); await c.shot(B, "o2接回");
  if (ms > 10000) return; // 離線超過 10 秒會被移出，下面比兩邊狀態就沒意義
  const s = await Promise.all([A, B].map(H.st)); c.line(!!s[0] && !!s[1] && J(s[0]) === J(s[1]), `斷網 ${ms / 1000} 秒接回來：兩邊狀態壹樣`); c.line(!(await H.see(B)).busy, "斷網的人沒有卡住");
}

exports.names = Object.keys(CASES);
exports.run = async (name, c) => {
  if (!CASES[name]) throw new Error("沒有這個狀況：" + name + "（有：" + exports.names.join("、") + "）");
  await CASES[name](c, helpers(c));
  for (const b of c.L) { const e = [...new Set(b.errs)].filter(x => !/favicon|ERR_|net::/.test(x)); c.line(!e.length, `${b.u} 的畫面沒有出錯` + (e.length ? "：" + e.slice(0, 3).join("｜").slice(0, 400) : "")); }
};
