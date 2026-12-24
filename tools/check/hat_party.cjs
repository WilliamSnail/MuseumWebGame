// 帽子打開前的兩人實測（決定 0231）：一起下去、磨帽子、換帽子、送人、舊分頁還沒重新整理。
//   先在要測的工作副本把 shared/core/config.js 的 NUM.hats.open 改 true、wearOdds 改 100（只為了測，不要提交），再開模擬器和網頁：
//     npm run local -- --set 3 --port 5393
//     npm run qa:user -- --set 3 --nick 甲,乙 --pepes 8
//   舊分頁那一步另外要一個「還沒打開」的網頁，接同一套模擬器（在 NUM.hats.open 還是 false 的資料夾裡開，例如主資料夾）：
//     $env:VITE_EMU_SET='3'; npx vite --port 5394 --strictPort
//   npm run heavy -- run node tools/check/hat_party.cjs --set 3 --port 5393 --old-port 5394 [--part down,swap,gift,old] [--out 資料夾]
//   down  兩人一起下去走完一場（crate_party.cjs），看兩邊帽子磨掉多少、重新整理不會再磨一次；再跑一場帽盒換帽子（--case hat）
//   swap  換帽子：換下來的回到手上、剩多少不變（圖鑑的換帽子畫面接好以前，直接叫規則）
//   gift  送人：帽子跟著走、剩多少不變、領兩次不會多一頂，兩個人加起來的帽子數不變
//   old   舊分頁做佩佩：帽子總數不能變多（打開的 PR 還沒擋舊分頁的時候，這一步會紅，是對的）
//   跑完關模擬器：npm run local -- --set 3 --stop（自己開的 vite 也要關：npm run who -- --close 5394）
const path = require("path"), fs = require("fs"), os = require("os");
const { spawnSync } = require("../dev/child.cjs");
const { load } = require("../../test/load_shared.cjs");
const { open, sleep } = require("./crate_check.cjs");
const { toFs, fromFs, firestorePort } = require("../dev/emu/emu_doc.cjs");

const args = process.argv.slice(2), val = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const SET = +val("--set", 3), PORT = val("--port", "5393"), OLD = val("--old-port", ""), USERS = val("--users", "甲,乙").split(",");
const PARTS = val("--part", "down,swap,gift,old").split(","), OUT = path.resolve(val("--out", path.join(os.tmpdir(), "hat_party")));
const G = load(), J = JSON.stringify, bad = [], line = (ok, t) => { console.log((ok ? "✓ " : "✗ ") + t); if (!ok) bad.push(t); };
const BASE = `http://127.0.0.1:${firestorePort(SET)}/v1/projects/demo-pepe4/databases/(default)/documents`, HEAD = { Authorization: "Bearer owner", "Content-Type": "application/json" };
const get = async p => (await fetch(`${BASE}/${p}`, { headers: HEAD })).json();

async function uidOf(nick) {
  const m = ((await get("members")).documents || []).find(d => (d.fields.nick || {}).stringValue === nick);
  if (!m) throw new Error(`沒有這位館友：${nick}（先跑 npm run qa:user -- --set ${SET} --nick ${USERS.join(",")} --pepes 8）`);
  return m.name.split("/").pop();
}
const readSave = async uid => { const d = await get("saves/" + uid); return { save: JSON.parse(fromFs(d.fields.data)), rev: fromFs(d.fields.rev) || 0 }; };
const readP = async uid => (await readSave(uid)).save.profiles.challenge;
async function editSave(uid, f) { // 改的時候不要有開著的分頁（它手上是舊的那份）
  const { save, rev } = await readSave(uid);
  f(save.profiles.challenge);
  const r = await fetch(`${BASE}/saves/${uid}?updateMask.fieldPaths=data&updateMask.fieldPaths=rev`, { method: "PATCH", headers: HEAD, body: J({ fields: { data: toFs(J(save)), rev: toFs(rev + 1) } }) });
  if (!r.ok) throw new Error("寫不進存檔：" + r.status);
}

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
const save = b => b.run("(async()=>{__qa.NET.flush&&await __qa.NET.flush();return true})()").then(() => sleep(1500));

const parts = {
  async down(ids) {
    for (const id of ids) await editSave(id, P => { P.pepes = {}; P.hats = G.newHats(); P.hats.v = 1; P.limited.stock = {}; }); // 上次跑剩的帽子清掉，重跑才算得準
    const has = typeof G.hatRub === "function";
    // 挑兩頂走完就會磨的（壹直有的本事）；規則三還沒合併的話隨便兩頂
    const hats = G.PEPE_PARTS.find(p => p.name === "帽子").options.map(o => o.name).filter(h => G.isUsedHat(h) && !G.isCapMat(h) && (!has || G.hatAlways(h))).slice(0, 2);
    const party = extra => spawnSync(process.execPath, ["tools/check/crate_party.cjs", "--set", String(SET), "--port", PORT, "--users", USERS.join(","), "--hats", hats.join("/"), "--out", path.join(OUT, "down"), ...extra], { stdio: "inherit", env: process.env }).status === 0;
    line(party([]), `兩人戴${hats.join("、")}一起下去走完一場（上面是 crate_party 的結果）`);
    const want = 100 - G.NUM.hats.make, after = [];
    for (let i = 0; i < 2; i++) { const x = (await readP(ids[i])).hats.list.find(y => y.on); after.push(x && x.d); }
    if (!has) console.log("－ 規則三（地下磨帽子）還沒合併：磨多少這次不查");
    else {
      const ok = d => d === want - G.NUM.hats.wear.always || d === want - G.NUM.hats.wear.small || d === want - G.NUM.hats.wear.big;
      line(G.NUM.hats.wearOdds === 100 ? after.every(ok) : after.every(d => d === want || ok(d)), `走完以後兩人的帽子剩 ${after.join("%、")}%（下去以前 ${want}%）`);
      for (let i = 0; i < 2; i++) { const b = await page(PORT, USERS[i]); await sleep(4000); await save(b); const d = (await readP(ids[i])).hats.list.find(y => y.on).d; line(d === after[i], `${USERS[i]} 重新整理以後沒有再磨一次（${d}%）`); b.close(); }
    }
    line(party(["--case", "hat"]), "帽盒換帽子（crate_party --case hat）");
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
  async old(ids) {
    if (!OLD) { console.log("－ 沒給 --old-port，舊分頁這一步跳過（怎麼開見檔頭）"); return; }
    await editSave(ids[0], P => reset(P, "毛帽", ["廚師帽"]));
    const before = hatsOfP(await readP(ids[0]));
    const o = await page(OLD, USERS[0]);
    const r = await inPage(o, `if(G.NUM.hats.open)return {stale:false};G.finishMake(U.P,${J(pick("廚師帽"))},{natural:50});U.persist();return {stale:true,n:Object.keys(U.P.pepes).length}`);
    line(!!r && r.stale, `${OLD} 是還沒打開的舊網頁`);
    await save(o); o.close();
    const n = await page(PORT, USERS[0]); await sleep(2000); await inPage(n, "U.persist();return true"); await save(n); n.close();
    const after = hatsOfP(await readP(ids[0]));
    line(after.total <= before.total, `舊分頁做完、重新整理，帽子總數沒有變多（${before.total} → ${after.total}）`);
  },
};

(async () => {
  if (!G.NUM.hats.open) { console.error("這份的 NUM.hats.open 還是 false：先改 true 再開模擬器（不要提交），見檔頭"); process.exit(1); }
  fs.mkdirSync(OUT, { recursive: true });
  try {
    const ids = [await uidOf(USERS[0]), await uidOf(USERS[1])];
    for (const p of PARTS) { console.log(`\n【${p}】`); await parts[p](ids); }
  } catch (e) { line(false, "走到一半工具壞掉：" + e.message); console.log(e.stack); }
  console.log(bad.length ? `有 ${bad.length} 個問題` : "全部都過"); process.exit(bad.length ? 1 : 0);
})();
