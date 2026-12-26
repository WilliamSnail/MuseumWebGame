// 賽馬多人壓測（12-26）：幾個無頭畫面＋幾個只叫 Functions 的帳號一起在跑道邊跑幾場，量換步那一刻。改賽馬伺服器、改畫面的催，合併前跑這支。
// 用法：先 npm run local -- --set 3 --port 5393（放背景），再
//   node tools/dev/race_load.cjs --set 3 --port 5393 [--screens 2] [--api 6] [--races 3] [--repeat 2] [--out 資料夾] [--root 開模擬器的那個工作副本（讀它的 firebase-debug.log；不給＝自己這份）]
// 每場另外查：八個帳號的籌碼差額等於結算、時間過了的押注要被拒、最後一場中途關掉一個畫面比賽照常。
// 量：交易鎖逾時行數、伺服器回錯的呼叫、換步前後的呼叫多慢、畫面換步晚幾秒、單一畫面同時幾個沒回來的催、名次和籌碼、最後一秒的加油和押有沒有算進去。
// 要比兩版就在同壹台電腦、同樣參數各跑一次。結果印在最後，細節存 --out 的 race_load.json。只連本機模擬器。
// 注意：模擬器是單機，鎖的行為和正式站不一定一樣。
const fs = require("fs"), path = require("path"), os = require("os");
const { open, sleep } = require("../check/crate_check.cjs");
const heavy = require("./heavy.cjs");
const { asUser, ports } = require("./emu/emu_lib.cjs");
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i < 0 ? d : process.argv[i + 1]; };
const SET = +arg("set", 3), PORT = +arg("port", 5393), SCREENS = +arg("screens", 2), API = +arg("api", 6), RACES = +arg("races", 3), REPEAT = +arg("repeat", 1);
const OUT = arg("out", path.join(os.tmpdir(), "race_load")), LOG = path.join(arg("root", path.join(__dirname, "..", "..")), "firebase-debug.log");
const CYCLE = 80000, STEPS = { cheer: 0, bet: 20, run: 40, pay: 65 }, SIZES = [[1366, 650], [375, 740], [360, 640], [1707, 850]];
const sec = t => (t % CYCLE) / 1000, stepAt = t => (sec(t) < 20 ? "cheer" : sec(t) < 40 ? "bet" : sec(t) < 65 ? "run" : "pay");
const until = async s => { while (sec(Date.now()) < s) await sleep(50); };
const waitStep = async s => { while (stepAt(Date.now()) !== s) await sleep(200); };
const freeGB = () => +(os.freemem() / 2 ** 30).toFixed(1);
const lockLines = () => (fs.existsSync(LOG) ? fs.readFileSync(LOG, "utf8").split("Transaction lock timeout").length - 1 : 0);
const db = at => fetch(`http://127.0.0.1:${ports(SET).rtdb}/${at}.json?ns=demo-pepe4`, { headers: { Authorization: "Bearer owner" } }).then(r => r.json());
const view = async () => { const v = await db("raceView/now"); return v && v.j ? JSON.parse(v.j) : {}; };

// 畫面裡：記每一步什麼時候換、同時幾個 casinoRace 沒回來、每個呼叫花多久、主控台的錯
const WATCH = `window.__s=[];window.__c=[];window.__e=[];window.__f=0;window.__max=0;
addEventListener('error',e=>__e.push(e.message));addEventListener('unhandledrejection',e=>__e.push(String(e.reason&&e.reason.message||e.reason)));
const of=window.fetch;window.fetch=function(u,...a){if(!String(u&&u.url||u).includes('casinoRace'))return of.call(this,u,...a);const t=Date.now();__max=Math.max(__max,++__f);return of.call(this,u,...a).then(r=>{__c.push([t,Date.now()-t,r.status]);return r},x=>{__c.push([t,Date.now()-t,0]);throw x}).finally(()=>{__f--})};
let last='';setInterval(()=>{const s=document.querySelector('.race')?.dataset.step||'';if(s!==last){last=s;__s.push([Date.now(),s])}},100)`;
const click = (B, re) => B.run(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.offsetParent&&!b.disabled&&${re}.test(b.textContent.trim()));if(!b)return false;b.click();return true})()`);
const pickCard = (B, i) => B.run(`document.querySelectorAll('.race-runs .race-pepe')[${i}]?.click()`);
async function screen(name, [W, H]) {
  const B = await open(`http://localhost:${PORT}/?user=${encodeURIComponent(name)}`, W, H);
  await B.until("!!window.__qa", 30000); await sleep(2500);
  if (await B.run(`!!document.querySelector('input')&&/開發版：打名字/.test(document.body.innerText)`)) {
    await B.run(`(()=>{const i=document.querySelector('input');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(i,${JSON.stringify(name)});i.dispatchEvent(new Event('input',{bubbles:true}))})()`);
    await click(B, "/^登入$/"); await sleep(5000);
  }
  await B.run("__qa.enter('賭場','自由模式')"); await sleep(2500);
  for (let i = 0; i < 8; i++) { if (await B.run("!!document.querySelector('.race')")) break; await click(B, "/^知道了|^看懂了/"); await click(B, "/^賽馬$/"); await sleep(1500); }
  if (!(await B.run("!!document.querySelector('.race')"))) { fs.mkdirSync(OUT, { recursive: true }); const at = path.join(OUT, "進不去_" + name + ".png"); await B.shot(at); throw new Error(`${name} 進不了賽馬畫面（截圖 ${at}）：${String(await B.run("document.body.innerText.slice(0,300)")).replace(/\s+/g, " ")}`); }
  await B.run(WATCH);
  return B;
}

async function batch(no) {
  const out = { no, startFree: freeGB(), minFree: freeGB(), calls: [], races: [], screens: [] };
  const names = Array.from({ length: SCREENS + API }, (_, i) => "壓" + (i + 1)), ui = names.slice(0, SCREENS), api = names.slice(SCREENS);
  const users = {}; for (const n of names) users[n] = await asUser(SET, n);
  const Bs = []; for (let i = 0; i < ui.length; i++) Bs.push(await screen(ui[i], SIZES[i % SIZES.length]));
  const act = async (n, d, tag) => {
    const t = Date.now(), r = await users[n].call("casinoRace", Object.assign({ nonce: n + t + Math.random() }, d)).catch(e => ({ error: { status: e.message } }));
    const res = r.result || { ok: false, reason: r.error && r.error.status };
    out.calls.push({ n, tag, at: +sec(t).toFixed(1), ms: Date.now() - t, err: r.error ? r.error.status : null, ok: res.ok !== false, why: res.reason });
    return res;
  };
  for (const n of api) await act(n, { act: "look" }, "look");
  let live = true;
  // 只叫 Functions 的帳號照真的網頁催：換步時錯開 0～1.5 秒、跑的時候下一段到了催一次；上一個沒回來不送下一個
  const loops = api.map(async n => {
    let key = "", asked = 0;
    while (live) {
      const v = await view().catch(() => ({})), st = stepAt(Date.now());
      if (st !== key) { key = st; await sleep(Math.random() * 1500); await act(n, { act: "tick" }, "tick"); }
      else if (v.run && v.run.next && asked !== v.run.next && Date.now() >= v.run.next) { asked = v.run.next; await sleep(Math.random() * 400); await act(n, { act: "tick" }, "tick"); }
      await sleep(150);
    }
  });
  const memory = setInterval(() => { out.minFree = Math.min(out.minFree, freeGB()); }, 2000);
  await waitStep("pay"); await waitStep("cheer");
  for (const B of Bs) await B.run("__s.length=0;__c.length=0;__e.length=0;__max=__f");
  out.calls.length = 0;
  const a = i => api[i % api.length];
  const wallet = async n => (await users[n].call("casino", { act: "peek" })).result?.chips;
  let closed = -1;
  for (let r = 1; r <= RACES; r++) {
    const sent = {}, R = { race: r }, before = {};
    await waitStep("cheer"); for (const n of names) before[n] = await wallet(n); await until(2.5);
    { const v = await view(); await act(a(0), { act: "cheer", p: r % 5, race: v.race }, "cheer"); }
    await until(19.2); { const v = await view(); sent.cheer = (await act(a(1), { act: "cheer", p: (r + 2) % 5, race: v.race }, "last-cheer")).ok; }
    await waitStep("bet"); await until(24);
    R.odds = []; for (const B of Bs) R.odds.push(await B.run(`[...document.querySelectorAll('.race-runs .race-pepe')].map(e=>(e.querySelector('.race-odd')?.childNodes[0]?.textContent||'?')+(e.querySelector('.race-up')?'↑':'')).join(' ')`));
    for (let i = 0; i < Bs.length; i++) { await click(Bs[i], "/^前兩名/"); await pickCard(Bs[i], (r + i) % 5); await sleep(200); await click(Bs[i], "/^押/"); }
    await until(39.2); { const v = await view(); sent.bet = (await act(a(2), { act: "bet", k: "first", p: r % 5, amt: 1000, race: v.race }, "last-bet")).ok; }
    await waitStep("run"); await until(40.3); { const v = await view(); R.lateBet = (await act(a(4), { act: "bet", k: "first", p: r % 5, amt: 1000, race: v.race }, "late-bet")).ok; }
    // 最後一場跑到一半關掉最後一個畫面：比賽要照常開出結果、他的帳照結
    if (r === RACES && Bs.length > 1) { await until(41.5); closed = Bs.length - 1; out.closedScreen = await Bs[closed].run("({steps:__s,calls:__c,max:__max,left:0,errors:__e})"); Bs[closed].close(); }
    await until(42.5); { const v = await view(); await act(a(3), { act: "throw", k: "banana", p: (r + 3) % 5, race: v.race }, "throw"); }
    await waitStep("pay"); await until(77);
    const v = await view(), who = v.who || [], mine = n => who.find(w => w.name === n) || {};
    Object.assign(R, { order: (v.run && v.run.order) || null, sent, lostCheer: !!sent.cheer && mine(a(1)).cheer !== (r + 2) % 5, lostBet: !!sent.bet && !(mine(a(2)).bets || []).length, npc: who.filter(w => w.npc).length, chips: [] });
    R.books = []; for (const n of names) { const after = await wallet(n), net = mine(n).net || 0; if (after - before[n] !== net) R.books.push(`${n} 差 ${after - before[n]} 結算 ${net}`); }
    for (let i = 0; i < Bs.length; i++) {
      if (i === closed) continue;
      const own = await db(`raceView/u/${users[ui[i]].uid}`), real = own && own.j ? JSON.parse(own.j).chips : null;
      const shown = await Bs[i].run(`(()=>{const t=document.querySelector('.cas-chips b')?.textContent||'';const n=parseFloat(t.replace(/,/g,''));return /億/.test(t)?n*1e8:/萬/.test(t)?n*1e4:n})()`);
      R.chips.push({ shown, real, ok: real != null && Math.abs(shown - real) < 100 });
    }
    out.races.push(R);
    console.log(`第 ${no} 輪第 ${r} 場：名次 ${R.order ? R.order.join("") : "沒跑出來"}｜籌碼 ${R.chips.map(c => (c.ok ? "對" : `錯(${c.shown}/${c.real})`)).join(" ")}｜八個帳本 ${R.books.length ? R.books.join("、") : "都對"}｜旅客 ${R.npc}`);
  }
  live = false; clearInterval(memory); await Promise.all(loops);
  for (let i = 0; i < Bs.length; i++) {
    if (i === closed) { out.screens.push(Object.assign(out.closedScreen, { closed: true })); continue; }
    out.screens.push(await Bs[i].run("({steps:__s,calls:__c,max:__max,left:__f,errors:__e})"));
    Bs[i].close();
  }
  return out;
}

function report(batches, locks) {
  const bad = [], pct = (l, p) => (l.length ? l[Math.min(l.length - 1, Math.floor(l.length * p))] : 0);
  const near = t => Object.keys(STEPS).find(k => { let d = sec(t) - STEPS[k]; if (d < -40) d += 80; return d >= -0.5 && d < 5; }) || "其他";
  for (const b of batches) {
    const lat = {}, add = (k, ms) => (lat[k] || (lat[k] = [])).push(ms);
    b.screens.forEach(s => s.calls.forEach(([t, ms]) => add(near(t), ms)));
    console.log(`\n第 ${b.no} 輪：可用記憶體 開始 ${b.startFree}、最低 ${b.minFree} GB`);
    for (const k of [...Object.keys(STEPS), "其他"]) if (lat[k]) { const l = lat[k].sort((x, y) => x - y); console.log(`  畫面的呼叫（${k}）${l.length} 次，中位 ${pct(l, 0.5)} 毫秒，最慢 ${l[l.length - 1]}`); }
    const errs = b.calls.filter(c => c.err), slow = b.calls.map(c => c.ms).sort((x, y) => x - y);
    console.log(`  API 帳號 ${b.calls.length} 次，回錯 ${errs.length}，中位 ${pct(slow, 0.5)} 毫秒，最慢 ${slow[slow.length - 1] || 0}`);
    b.screens.forEach((s, i) => {
      const lag = s.steps.filter(([, k]) => k in STEPS).map(([t, k]) => { let d = sec(t) - STEPS[k]; if (d < -40) d += 80; return { k, d: +d.toFixed(1) }; });
      const late = lag.filter(x => x.d > (x.k === "pay" ? 8 : 3)), failed = s.calls.filter(c => c[2] !== 200).length; // 結算要等跑道演完，放寬到 8 秒
      console.log(`  畫面 ${i + 1}：換步 ${lag.length} 次，晚超過門檻 ${late.length}${late.length ? "（" + late.map(x => x.k + "+" + x.d + "秒").join("、") + "）" : ""}；同時沒回來的呼叫最多 ${s.max}、結束時還剩 ${s.left}；回錯 ${failed}；主控台錯 ${s.errors.length}`);
      if (late.length || (!s.closed && lag.length < RACES * 4 - 1)) bad.push(`第 ${b.no} 輪畫面 ${i + 1} 換步晚或少換`);
      if (failed || s.errors.length) bad.push(`第 ${b.no} 輪畫面 ${i + 1} 有錯`);
    });
    if (errs.length) bad.push(`第 ${b.no} 輪 API 回錯 ${errs.length} 次`);
    for (const r of b.races) {
      if (!r.order) bad.push(`第 ${b.no} 輪第 ${r.race} 場沒跑出名次`);
      if (r.chips.some(c => !c.ok)) bad.push(`第 ${b.no} 輪第 ${r.race} 場籌碼不對`);
      if (r.books.length) bad.push(`第 ${b.no} 輪第 ${r.race} 場帳本對不上：${r.books.join("、")}`);
      if (r.lateBet) bad.push(`第 ${b.no} 輪第 ${r.race} 場時間過了還收押注`);
      if (r.lostCheer || r.lostBet) bad.push(`第 ${b.no} 輪第 ${r.race} 場最後一秒的${r.lostCheer ? "加油" : "押"}回了好但沒算進去`);
      if (new Set(r.odds).size > 1) console.log(`  第 ${r.race} 場各畫面的賠率不一樣（押的途中有人下注也會）：${r.odds.join(" ｜ ")}`);
    }
  }
  console.log(`\n交易鎖逾時的紀錄行數：${locks}`);
  console.log(bad.length ? "沒過：\n  " + bad.join("\n  ") : "全過");
  return bad.length;
}

// 別的賽馬實測也借進畫面、等時間這幾支
module.exports = { screen, click, pickCard, view, waitStep, until, sec, sleep };
if (require.main === module) (async () => {
  heavy.low(); heavy.waitTurn("賽馬多人壓測");
  if (!(await fetch(`http://localhost:${PORT}/`).then(r => r.ok, () => false))) throw new Error(`localhost:${PORT} 沒開：先 npm run local -- --set ${SET} --port ${PORT}`);
  fs.mkdirSync(OUT, { recursive: true });
  const before = lockLines(), batches = [];
  for (let i = 1; i <= REPEAT; i++) batches.push(await batch(i));
  const locks = lockLines() - before;
  fs.writeFileSync(path.join(OUT, "race_load.json"), JSON.stringify({ args: { SCREENS, API, RACES, REPEAT }, locks, batches }));
  const n = report(batches, locks);
  console.log("細節：" + path.join(OUT, "race_load.json"));
  process.exit(n ? 1 : 0);
})().catch(e => { console.error(e.message); process.exit(2); });
