// 帽子的兩人實測（決定 0231）：真的登入、真的存檔、真的伺服器。說明卡、換帽子、送人、兩人融合、一起下去磨帽子。
//   GitHub 上跑：npm run cloud -- mid --screens 帽子兩人（或 帽子下去、帽子離開、舊網頁登入）
//   本機：先 npm run local -- --set 3 --port 5393、npm run qa:user -- --set 3 --nick 甲,乙 --pepes 8
//     再 npm run heavy -- run node tools/check/hat_party.cjs --set 3 --port 5393 [--part news,swap,gift,fuse,down] [--out 資料夾]，跑完 npm run local -- --set 3 --stop
//   news  打開以前的存檔第一次進館：每種送一頂、說明卡跳出來、按了就不再跳、再進來帽子沒有變多
//   swap  換帽子：換下來的回到手上、剩多少不變（直接叫規則；畫面在點擊檢查的 codex:hats:open）
//   gift  送人：帽子跟著走、剩多少不變、領兩次不會多一頂，兩個人加起來的帽子數不變
//   fuse  兩人融合：一個人的存檔還是舊的，小孩照樣戴得到；說「不要用我的帽子」的那個人，小孩沒戴；帽子總數不變
//   down  兩人一起下去走完一場（crate_party.cjs），看兩邊帽子磨掉多少、重新整理不會再磨一次；再跑一場帽盒換帽子（--case hat）
//   走到一半送人、離開在 crate_party.cjs --case hatleave；開著的舊網頁會不會被蓋住在 old_page_walk.cjs
const path = require("path"), fs = require("fs"), os = require("os");
const { spawnSync } = require("../dev/child.cjs");
const { load } = require("../../test/load_shared.cjs");
const { open, sleep } = require("./crate_check.cjs");
const { emuSaves } = require("../dev/emu/emu_doc.cjs");

const args = process.argv.slice(2), val = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const SET = +val("--set", 3), PORT = val("--port", "5393"), USERS = val("--users", "甲,乙").split(",");
const PARTS = val("--part", "news,swap,gift,fuse,down").split(","), OUT = path.resolve(val("--out", path.join(os.tmpdir(), "hat_party")));
const G = load(), J = JSON.stringify, bad = [], line = (ok, t) => { console.log((ok ? "✓ " : "✗ ") + t); if (!ok) bad.push(t); };
const { get, uidOf, readSave, editSave: edit } = emuSaves(SET), readP = async uid => (await readSave(uid)).save.profiles.challenge, editSave = (uid, f) => edit(uid, s => f(s.profiles.challenge)); // 改的時候不要有開著的分頁（它手上是舊的那份）

// 這個帳號的帽子：每一頂（在誰頭上、剩多少）和總數（手上＋頭上；總數只有造、解開、送人這些會變）
const hatsOfP = P => ({ list: ((P.hats || {}).list || []).map(x => ({ hat: x.hat, d: x.d, on: x.on })), total: Object.keys(G.NUM.hats.cost).length && G.PEPE_PARTS.find(p => p.name === "帽子").options.map(o => o.name).filter(G.isUsedHat).reduce((n, h) => { const c = G.hatCount(P, h); return n + c.hand + c.worn; }, 0) });
const pick = hat => ({ 稀有度: "普通", 心情: "開心", 顏色: "綠", 帽子: hat, 姿勢: "站著", 耳環: "沒有", 配件: "沒有" });
// 清空收藏和帽子，做一隻戴 wear 的，手上再放 hand 那幾頂（100%）
function reset(P, wear, hand = []) {
  P.pepes = {}; P.hats = G.newHats(); P.hats.v = 1; P.limited.stock = {};
  for (const h of [wear, ...hand]) if (!P.unlocked.帽子.includes(h)) P.unlocked.帽子.push(h);
  G.hatAdd(P, wear); G.finishMake(P, pick(wear), { natural: 50 });
  for (const h of hand) G.hatAdd(P, h);
}

// ---------- 網頁裡 ----------
// 拿到網頁自己載的那幾支模組（同一份，改的是畫面手上的存檔）
const MODS = `const url=performance.getEntriesByType("resource").map(e=>e.name),at=s=>url.find(x=>x.includes(s)),L=at("shared/core/logic.js");const U=await import(at("src/core/ui_core.js")),G=await import(L),S=await import(L.replace("core/logic.js","social/hatswap.js"));`;
const inPage = (b, body) => b.run(`(async()=>{${MODS}${body}})()`);
async function page(port, nick) {
  const b = await open(`http://localhost:${port}/?user=${encodeURIComponent(nick)}&qa=lobby`, 1440, 900);
  if (!(await b.until("window.__qaReady===true", 90000))) throw new Error(`${nick} 在 ${port} 進不了大廳（模擬器、網頁開好了嗎）`);
  return b;
}
const get0 = p => fetch(`http://127.0.0.1:${require("../dev/emu/emu_lib.cjs").ports(SET).rtdb}/${p}.json?ns=demo-pepe4`, { headers: { Authorization: "Bearer owner" } }).then(r => r.json()); // 隊伍在 Realtime Database
const save = b => b.run("(async()=>{__qa.NET.flush&&await __qa.NET.flush();return true})()").then(() => sleep(1500));

const parts = {
  async down(ids) {
    for (const id of ids) await editSave(id, P => { P.pepes = {}; P.hats = G.newHats(); P.hats.v = 1; P.limited.stock = {}; if (P.cellar) { delete P.cellar.paid; delete P.cellar.down; } }); // 上次跑剩的帽子清掉，重跑才算得準
    // 四頂走完就算用過的（壹直有的本事），一人兩頂。磨不磨是一半機會，照這場的編號擲：編號存檔裡有，所以每一頂該不該磨都算得出來
    const hats = G.PEPE_PARTS.find(p => p.name === "帽子").options.map(o => o.name).filter(h => G.isUsedHat(h) && !G.isCapMat(h) && G.hatAlways(h)).slice(0, 4), N = G.NUM.hats, want = 100 - N.make;
    const party = (list, ...extra) => spawnSync(process.execPath, ["tools/check/crate_party.cjs", "--set", String(SET), "--port", PORT, "--users", USERS.join(","), "--hats", list, "--out", path.join(OUT, "down"), ...extra], { stdio: "inherit", env: process.env }).status === 0;
    line(party(`${hats[0]},${hats[1]}/${hats[2]},${hats[3]}`, "--limit", "800"), `兩人戴${hats.join("、")}一起下去走完一場（上面是 crate_party 的結果）`);
    const worn = P => P.hats.list.filter(y => y.on).map(y => y.d), after = []; let hits = 0;
    for (let i = 0; i < 2; i++) {
      const P = await readP(ids[i]), run = (P.cellar.paid || []).at(-1); line(!!run, `${USERS[i]} 這場結算過了`); after.push(J(worn(P)));
      if (run) for (const y of P.hats.list.filter(x => x.on)) { // 沒結算就不用對：沒磨是當然的
        const hit = G.mulberry32(G.hashStr(`hat:${run}:${y.on}`))() * 100 < N.wearOdds, cut = want - y.d; if (hit) hits++;
        line(hit ? Object.values(N.wear).includes(cut) : cut === 0, `${USERS[i]} 的${y.hat}：這場${hit ? "擲到要磨" : "沒擲到"}，${want}% → ${y.d}%`);
      }
    }
    console.log(hits ? `　四頂裡 ${hits} 頂要磨` : "　四頂都沒擲到：這次沒看到真的磨，再跑一次");
    for (let i = 0; i < 2; i++) { const b = await page(PORT, USERS[i]); await sleep(4000); await save(b); const d = J(worn(await readP(ids[i]))); line(d === after[i], `${USERS[i]} 重新整理以後沒有再磨一次（${d}）`); b.close(); }
    line(party(`${hats[0]}/${hats[1]}`, "--case", "hat", "--limit", "600"), "帽盒換帽子（crate_party --case hat）");
  },
  async swap(ids) {
    await editSave(ids[0], P => reset(P, "毛帽", ["廚師帽"]));
    const b = await page(PORT, USERS[0]), before = hatsOfP(await readP(ids[0]));
    const r = await inPage(b, `const key=Object.keys(U.P.pepes)[0],hand=S.swapList(U.P,key).hats.find(x=>x.hat==="廚師帽");const r=S.swapHat(U.P,key,"廚師帽",{id:hand.id});if(r.ok)U.persist();return {ok:r.ok,reason:r.reason}`);
    line(!!r && r.ok, `換上廚師帽${r && r.ok ? "" : "：" + (r && r.reason)}`);
    await save(b); b.close();
    const c = await page(PORT, USERS[0]); await sleep(2000);
    const now = hatsOfP(await readP(ids[0])), off = now.list.find(x => x.hat === "毛帽"), on = now.list.find(x => x.hat === "廚師帽");
    line(!!off && off.on === null && off.d === 100 - G.NUM.hats.make, `換下來的毛帽回到手上，還是 ${off && off.d}%`);
    line(!!on && !!on.on && on.d === 100, `廚師帽戴上去了，${on && on.d}%`);
    line(now.total === before.total, `帽子總數沒變（${before.total} → ${now.total}）`);
    await c.shot(path.join(OUT, "swap.png")); c.close();
  },
  async gift(ids) {
    await editSave(ids[0], P => reset(P, "毛帽"));
    await editSave(ids[1], P => reset(P, "廚師帽"));
    const sum = async () => (await Promise.all(ids.map(readP))).reduce((n, P) => n + hatsOfP(P).total, 0), before = await sum();
    const A = await page(PORT, USERS[0]), B = await page(PORT, USERS[1]);
    const key = Object.keys((await readP(ids[0])).pepes)[0];
    const sent = await A.run(`__qa.NET.call("sendGift",${J({ to: ids[1], item: { kind: "pepe", key } })}).then(r=>r.ok,e=>e.message)`);
    line(sent === true, `甲送出戴毛帽的那隻${sent === true ? "" : "：" + sent}`);
    const mail = (((await get(`mail/${ids[1]}/items`)).documents || []).map(d => d.name.split("/").pop()).filter(n => n.startsWith("gift-"))).pop();
    const claim = () => B.run(`__qa.NET.call("claimMail",${J({ ids: [mail] })}).then(r=>r.done.length,e=>e.message)`);
    line((await claim()) === 1, "乙領到了");
    const again = await claim();
    line(again !== 1, `同一封再領一次不會再給（回 ${again}）`);
    await sleep(2000);
    const a = hatsOfP(await readP(ids[0])), b = hatsOfP(await readP(ids[1])), got = b.list.find(x => x.hat === "毛帽");
    line(!a.list.some(x => x.hat === "毛帽"), "甲身上沒有那頂毛帽了（沒有退回手上）");
    line(!!got && got.on === key && got.d === 100 - G.NUM.hats.make, `乙那隻戴著毛帽，${got && got.d}%`);
    line((await sum()) === before, `兩個人加起來的帽子數沒變（${before} → ${await sum()}）`);
    A.close(); B.close();
  },
  async news(ids) {
    // 打開以前的樣子：沒有帽子的紀錄、沒有「要新網頁」的記號
    await edit(ids[0], S => { delete S.need; S.tutorialDone = true; const P = S.profiles.challenge; P.pepes = {}; P.limited.stock = {}; delete P.hats; for (const h of ["毛帽", "皇冠"]) if (!P.unlocked.帽子.includes(h)) P.unlocked.帽子.push(h); });
    const kinds = (await readP(ids[0])).unlocked.帽子.filter(h => G.isUsedHat(h) && !G.isCapMat(h)).length, want = kinds * G.NUM.hats.start, CARD = "!!document.querySelector('.hatnews')";
    // 照玩家的路進館（不加 qa=：加了就不會自己跳任何卡）
    const enter = async () => { const b = await open(`http://localhost:${PORT}/?user=${encodeURIComponent(USERS[0])}`, 375, 740); if (!(await b.until("window.__qa&&__qa.NET&&__qa.NET.loggedIn", 90000))) throw new Error("登不進去"); await sleep(1500); await b.run("__qa.enter()"); return b; };
    const b = await enter(); line(await b.until(CARD, 40000), "舊玩家進館：說明卡跳出來"); const t = String(await b.run("(document.querySelector('.hatnews')||{innerText:''}).innerText")).replace(/\s+/g, " ");
    line(t.includes(`送你 ${want} 頂`), `卡上寫的數字對（${want}）：${t.slice(0, 60)}`); await b.shot(path.join(OUT, "news.png"));
    await b.run("[...document.querySelectorAll('.hatnews button')].find(x=>x.textContent.includes('知道了')).click()"); await sleep(2500); await save(b); b.close();
    const S = (await readSave(ids[0])).save, P = S.profiles.challenge, got = hatsOfP(P).total;
    line(got === want && !P.hats.gift && S.need === G.NUM.need, `存檔：${got} 頂、看過了、記號 ${S.need}`);
    const c = await enter(); await c.until("__qa.P&&!!__qa.P()", 30000); await sleep(12000); line(!(await c.run(CARD)), "再進來一次：不再跳"); await save(c); c.close(); line(hatsOfP(await readP(ids[0])).total === want, "帽子沒有變多");
  },
  async fuse(ids) {
    const ready = P => { reset(P, "皇冠", ["皇冠"]); P.insp = 999; P.sanity = 90; delete P.dark; P.injured = {}; P.day.fusions = 0; P.day.pairs = {}; };
    const call = (b, fn, o) => b.run(`__qa.NET.call(${J(fn)},${J(o)}).then(r=>JSON.stringify(r||{ok:true}),e=>JSON.stringify({bad:e.message}))`).then(x => JSON.parse(x || "{}"));
    for (const [name, noHat] of [["乙的存檔還是舊的", false], ["甲說不要用我的帽子", true]]) {
      for (const id of ids) await editSave(id, ready);
      const A = await page(PORT, USERS[0]), B = await page(PORT, USERS[1]), key = Object.keys((await readP(ids[0])).pepes)[0];
      const inv = await call(A, "invite", { to: ids[1], kind: "fusion" }), at = await call(B, "inviteReply", { iid: inv.iid, accept: true }), pid = at.pid, act = (b, o) => call(b, "partyAction", Object.assign({ pid }, o));
      line(!!pid, `${name}：組好隊${pid ? "" : "：" + J([inv, at])}`); if (!pid) { A.close(); B.close(); continue; }
      await act(A, { act: "pick", keys: [key] }); await act(B, { act: "pick", keys: [key] }); if (noHat) await act(A, { act: "nohat", on: true }); await act(A, { act: "ready", ready: true }); await act(B, { act: "ready", ready: true });
      // 開始前一刻把乙的存檔改成打開以前的樣子（直接改模擬器的資料庫）：等於乙開著的是舊網頁
      if (!noHat) await edit(ids[1], S => { delete S.need; const P = S.profiles.challenge; delete P.hats; P.limited.stock = {}; });
      const n0 = await Promise.all(ids.map(async id => hatsOfP(G.fixProfile(await readP(id), "challenge")).total)), r = await act(A, { act: "start" });
      line(!!r.ok, `${name}：融合好了${r.ok ? "" : "：" + J(r)}`); await sleep(1500);
      if (r.ok) {
        const Q = (await get0(`parties/${pid}`)) || {}, res = Q.result || {}, wearOf = k => (k ? G.fromKey(k).帽子 : "（沒有小孩）"), P = await Promise.all(ids.map(readP)), S1 = (await readSave(ids[1])).save, mut = (res.mutations || []).join("、");
        const inherit = G.fromKey(G.pepeKey(res.child || {})).帽子; console.log(`　小孩本來的帽子：${inherit}${mut ? "；突變：" + mut : ""}；甲的戴 ${wearOf(res.a && res.a.key)}，乙的戴 ${wearOf(res.b && res.b.key)}`);
        if (inherit === "皇冠") { line(wearOf(res.a.key) === (noHat ? "沒有" : "皇冠"), `甲的小孩${noHat ? "沒戴" : "戴著皇冠"}`); line(wearOf(res.b.key) === "皇冠", "乙的小孩戴著皇冠"); } else console.log("　這次沒有遺傳到皇冠：只查總數");
        const n1 = P.map(p => hatsOfP(p).total), fresh = inherit !== "皇冠" && G.isUsedHat(inherit); if (!fresh) line(J(n1) === J(n0), `兩個人的帽子總數沒變（${n0} → ${n1}）`);
        line(S1.need === G.NUM.need && !!P[1].hats && P[1].hats.v === 1, "乙的存檔整理過了，也記上「要新網頁」");
      }
      await A.shot(path.join(OUT, noHat ? "fuse2.png" : "fuse1.png")); await act(A, { act: "leave" }); await act(B, { act: "leave" }); A.close(); B.close();
    }
  },
};

(async () => {
  if (!G.NUM.hats.open) { console.error("這份的 NUM.hats.open 還是 false：帽子沒打開，沒東西可以測"); process.exit(1); }
  fs.mkdirSync(OUT, { recursive: true });
  try {
    const ids = [await uidOf(USERS[0]), await uidOf(USERS[1])];
    for (const p of PARTS) { console.log(`\n【${p}】`); await parts[p](ids); }
  } catch (e) { line(false, "走到一半工具壞掉：" + e.message); console.log(e.stack); }
  console.log(bad.length ? `有 ${bad.length} 個問題` : "全部都過"); process.exit(bad.length ? 1 : 0);
})();
