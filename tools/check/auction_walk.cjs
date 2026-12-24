// 館方拍賣從出價到收標走一遍（12-24；Issue 1722：珍藏、孤品還沒出過，這條路正式站沒人走過）：
//   甲乙各出一次價 → 時間到 → 三個人同時來看（只能收一次） → 高的拿到畫、付第二高的價 → 低的退錢 → 兩個人都收到信 → 錢的總數沒變。
// 只連 127.0.0.1 的模擬器，兩個帳號要先有存檔和錢包（npm run qa:user）。
//   node tools/check/auction_walk.cjs --set 7
//   node tools/check/auction_walk.cjs --player --set 3 --port 5393 --users 庚,辛,壬 --out 資料夾　　玩家上架、走畫面看收標演出
//   （先 npm run local；這個資料夾要跑過 node tools/release/copy_shared.cjs；三個帳號要是當天沒買過畫的）
// 雲端的走法「拍賣」最後會跑這一段（ui_reach_mid.cjs）。
const lib = require("../dev/emu/emu_lib.cjs"), { fromFs } = require("../dev/emu/emu_doc.cjs"), { holdemTotal } = require("../dev/qa/qa_holdem.cjs");
const J = JSON.stringify, sleep = ms => new Promise(r => setTimeout(r, ms));

async function auctionWalk(set, check, log = console.log) {
  const base = `http://127.0.0.1:${lib.ports(set).fs}/v1/projects/demo-pepe4/databases/(default)/documents`, H = { Authorization: "Bearer owner", "Content-Type": "application/json" };
  const plain = d => Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, fromFs(v)])), get = async p => { const r = await fetch(`${base}/${p}`, { headers: H }); return r.ok ? plain(await r.json()) : null; }, data = async p => { const d = await get(p); return d && typeof d.data === "string" ? JSON.parse(d.data) : d; };
  const list = async p => ((await (await fetch(`${base}/${p}?pageSize=300`, { headers: H })).json()).documents || []).map(plain);
  const [A, B] = [await lib.asUser(set, "甲"), await lib.asUser(set, "乙")], art = async (u, d) => { const r = await u.call("art", d); return r.result || { ok: false, reason: (r.error || {}).message || J(r).slice(0, 160) }; };
  // 錢的總數：錢包加出價鎖住的，再加莊家和各個池子
  const total = async () => { const w = (await list("casinoWallets")).map(d => JSON.parse(d.data)); return holdemTotal(w.map(x => (+x.chips || 0) + Object.values((x.auc || {}).bids || {}).reduce((a, b) => a + b, 0)), null, await data("casinoHouse/main")).total; };
  const chips = async u => (await data("casinoWallets/" + u.uid)).chips, has = async (u, work) => { const seek = o => !!o && typeof o === "object" && ((o.own && o.own[work]) || Object.values(o).some(seek)); return seek(await data("saves/" + u.uid)); };
  const work = "qa_rare_" + Date.now(), id = "h~" + work, day = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10), reserve = 6000000; // 台灣五點換日
  const lot = wait => ({ v: 1, seq: 0, done: [], open: [{ id, kind: "house", work, title: "測試：珍藏的一幅", tier: 2, date: day, seller: null, reserve, ceil: 0, opens: day, closeAt: Date.now() + wait, bids: {} }] });
  const put = await fetch(`${base}/casinoAuction/main`, { method: "PATCH", headers: H, body: J({ fields: { data: { stringValue: J(lot(25000)) } } }) }); check("拍賣：放好一場 25 秒後收標的珍藏", put.ok); if (!put.ok) return;
  const a0 = await chips(A), b0 = await chips(B), t0 = await total();
  const low = await art(A, { act: "bid", id, amt: reserve - 1000 }); check("拍賣：低於底價出不了", low.ok === false && /底價/.test(low.reason || ""));
  const x = await art(A, { act: "bid", id, amt: 7000000 }), y = await art(B, { act: "bid", id, amt: 9000000 }); check("拍賣：甲出 700 萬、乙出 900 萬", x.ok === true && y.ok === true); if (!x.ok || !y.ok) { log("　　" + J([x.reason, y.reason])); return; }
  const down = await art(B, { act: "bid", id, amt: 8000000 }); check("拍賣：出了就不能往下改", down.ok === false);
  check("拍賣：出價鎖住的籌碼有扣", (await chips(A)) === a0 - 7000000 && (await chips(B)) === b0 - 9000000);
  const seen = J(await art(A, { act: "auctions" })); check("拍賣：甲看不到乙出多少", !/9000000/.test(seen));
  await sleep(26000);
  await Promise.all([art(A, { act: "auctions" }), art(B, { act: "auctions" }), art(A, { act: "auctions" })]); await sleep(1500); // 三個人同時來看：只能收一次
  const doc = await data("casinoAuction/main"), end = doc.done.filter(q => q.id === id), a1 = await chips(A), b1 = await chips(B); check("拍賣：收標了，只收一次", end.length === 1 && !doc.open.some(q => q.id === id));
  const price = (end[0] || {}).price; check(`拍賣：乙付第二高的價（${price}）`, price >= 7000000 && price < 9000000 && b1 === b0 - price); // 剛好有旅客出價的話，會比 700 萬高一點
  check("拍賣：甲的籌碼全退", a1 === a0); check("拍賣：畫在乙手上，甲沒有", (await has(B, work)) && !(await has(A, work)));
  const mail = async u => (await list(`mail/${u.uid}/items`)).filter(m => m.from === "拍賣行" && /珍藏的一幅/.test(m.title || "")).length; const n = [await mail(A), await mail(B)]; check(`拍賣：兩個人各收到一封信（${n.join("、")}）`, n[0] === 1 && n[1] === 1);
  const t1 = await total(); check(`拍賣：錢的總數沒變（差 ${t1 - t0}）`, t1 === t0);
  const late = await art(A, { act: "bid", id, amt: 9900000 }); check("拍賣：收標以後不能再出價", late.ok === false);
}

// 玩家拿自己的畫拍、走畫面（--player）：甲上架、丙出低的、乙出高的 → 收標時間往前調 → 甲、乙、丙各自打開畫廊的「拍賣」。
// 看收標的木槌（rooms/gallery/auction_hit.js）：乙是拍到、甲是賣出、丙不演；重開不再演；錢和畫對得上。照片放 --out。要先 qa:user 甲,乙,丙，網頁開著（--port）。
async function playerWalk(set, port, out, check, log = console.log, who = ["甲", "乙", "丙"]) {
  const path = require("path"), fs = require("fs"), { pathToFileURL } = require("url"), { open } = require("./crate_check.cjs");
  const base = `http://127.0.0.1:${lib.ports(set).fs}/v1/projects/demo-pepe4/databases/(default)/documents`, H = { Authorization: "Bearer owner", "Content-Type": "application/json" };
  const data = async p => { const r = await fetch(`${base}/${p}`, { headers: H }); return r.ok ? JSON.parse(fromFs((await r.json()).fields.data)) : null; };
  const load = f => import(pathToFileURL(path.resolve(__dirname, "../../shared", f)).href), { ART_WORKS } = await import(pathToFileURL(path.resolve(__dirname, "../../functions/shared/art_data.js")).href), { casArtTier } = await load("casino/art.js"), { NUM } = await load("core/config.js");
  const [A, B, C] = [await lib.asUser(set, who[0]), await lib.asUser(set, who[1]), await lib.asUser(set, who[2])], art = async (u, d) => { const r = await u.call("art", d); return r.result || { ok: false, reason: J(r).slice(0, 200) }; };
  const chips = async u => (await data("casinoWallets/" + u.uid)).chips, own = async (u, id) => { const seek = o => !!o && typeof o === "object" && (!!(o.own && o.own[id]) || Object.values(o).some(seek)); const r = await fetch(`${base}/saves/${u.uid}`, { headers: H }), d = await r.json(); return seek(Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, k === "data" ? JSON.parse(fromFs(v)) : fromFs(v)]))); };
  const today = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10), age = d => (Date.parse(today) - Date.parse(d)) / 86400000;
  let work = null, why = "";
  for (const [id, x] of Object.entries(ART_WORKS)) { if (!x.date || x.auction || casArtTier(x) >= NUM.auction.minTier || age(x.date) < 0 || age(x.date) >= NUM.art.shelfDays || await own(A, id) || await own(B, id) || await own(C, id)) continue; const r = await art(A, { act: "trade", op: "buy", id }); if (r.ok) { work = id; break; } why = r.reason; }
  check(`甲買到今天的畫（${work || why}）`, !!work); if (!work) return;
  const doc0 = await data("casinoWallets/" + A.uid), paid = JSON.stringify(await (async () => { const d = await (await fetch(`${base}/saves/${A.uid}`, { headers: H })).json(); return JSON.parse(fromFs(d.fields.data)); })()).match(new RegExp(`"${work}":\\{[^{}]*?"paid":(\\d+)`));
  const reserve = Math.ceil((paid ? +paid[1] : 100000) / NUM.auction.unit) * NUM.auction.unit, listed = await art(A, { act: "list", id: work, reserve });
  check(`甲上架（底價 ${reserve}）`, listed.ok === true); if (!listed.ok) { log("　　" + listed.reason); return; }
  const lot = (await data("casinoAuction/main")).open.find(q => q.work === work && q.seller === A.uid), a0 = await chips(A), b0 = await chips(B), c0 = await chips(C);
  const x = await art(C, { act: "bid", id: lot.id, amt: reserve }), y = await art(B, { act: "bid", id: lot.id, amt: Math.min(lot.ceil, reserve + 2 * NUM.auction.unit) }); check("丙、乙出價", x.ok === true && y.ok === true); if (!x.ok || !y.ok) return log("　　" + J([x.reason, y.reason]));
  const doc = await data("casinoAuction/main"); doc.open.find(q => q.id === lot.id).closeAt = Date.now() - 1000;
  check("收標時間往前調", (await fetch(`${base}/casinoAuction/main?updateMask.fieldPaths=data`, { method: "PATCH", headers: H, body: J({ fields: { data: { stringValue: J(doc) } } }) })).ok);
  fs.mkdirSync(out, { recursive: true });
  const see = async (who, label, W, Hh) => {
    const br = await open("about:blank", W, Hh), got = { fly: 0, gold: false };
    try {
      await br.send("Emulation.setDeviceMetricsOverride", { width: W, height: Hh, deviceScaleFactor: 1, mobile: W < 600 });
      await br.send("Page.navigate", { url: `http://localhost:${port}/?user=${encodeURIComponent(who)}&qa=lobby&notice` }); await br.until("window.__qaReady===true", 90000); await sleep(2500);
      const clear = "(()=>{const o=[...document.querySelectorAll('.fx-overlay,.mini-layer,.nb-layer')].pop();if(!o)return false;const b=[...o.querySelectorAll('button')].find(x=>!x.disabled&&x.getBoundingClientRect().width>0);(b||o.querySelector('.fx-card')||o).click();return true})()";
      for (let i = 0; i < 10 && await br.run(clear); i++) await sleep(900);
      await br.run("__qa.go('gallery',{tab:'auction'})");
      const t0 = Date.now(); got.loaded = await br.until("!!document.querySelector('.gal-auction')&&!/翻拍賣目錄中/.test(document.body.innerText)", 90000); got.load = ((Date.now() - t0) / 1000).toFixed(1);
      const t = Date.now(); let n = 0, last = "";
      while (Date.now() - t < 14000) {
        const st = await br.run("[document.querySelector('.got-fly')?'演':'-',document.querySelector('.gal-auction')?'拍賣頁':document.body.dataset.screen,[...document.querySelectorAll('.fx-confetti,.confetti,[class*=confetti]')].length?'金粉':''].join(' ')");
        if (st !== last) { log(`　　${label} ${((Date.now() - t) / 1000).toFixed(1)}s ${st}`); last = st; }
        if (st.startsWith("演")) await br.shot(path.join(out, `${label}_${String(got.fly++).padStart(2, "0")}.png`)); else if (n++ % 8 === 0) await br.shot(path.join(out, `${label}_頁${String(n).padStart(2, "0")}.png`));
        await sleep(150);
      }
      got.left = await br.run("document.querySelectorAll('.got-fly').length");
      await br.run("__qa.go('lobby')"); await sleep(1000); await br.run("__qa.go('gallery',{tab:'auction'})"); let again = false;
      for (let i = 0; i < 25; i++) { if (await br.run("!!document.querySelector('.got-fly')")) again = true; await sleep(200); }
      got.again = again; got.errs = br.errs.slice(0, 4);
    } finally { br.close(); }
    log(`　　${label}：載入 ${got.load} 秒、照到演出 ${got.fly} 張、剩下 ${got.left}、重開又演 ${got.again}、錯誤 ${J(got.errs)}`);
    return got;
  };
  const sa = await see(who[0], "甲賣出_1366", 1366, 650), sb = await see(who[1], "乙拍到_375", 375, 740), sc = await see(who[2], "丙沒拍到_1366", 1366, 650);
  const end = (await data("casinoAuction/main")).done.find(q => q.id === lot.id), price = end && end.price, a1 = await chips(A), b1 = await chips(B), c1 = await chips(C);
  check(`成交價 ${price}；甲 ${a1 - a0}、乙 ${b1 - b0}、丙 ${c1 - c0}`, price > 0 && b1 - b0 === -price && a1 - a0 > 0 && a1 - a0 <= price && c1 === c0);
  check("畫在乙手上、甲沒有", (await own(B, work)) && !(await own(A, work)));
  check("甲、乙有演，丙沒有", sa.fly > 0 && sb.fly > 0 && sc.fly === 0); check("重開拍賣頁不再演、沒留東西", ![sa, sb, sc].some(g => g.again || g.left));
  log(`　　畫：${work}`);
}
module.exports = { auctionWalk, playerWalk };
if (require.main === module && process.argv.includes("--player")) { const v = (k, d) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d; }; let bad = 0; playerWalk(+v("--set", 8), v("--port", "5393"), v("--out", "auction_shots"), (n, ok) => { if (!ok) bad++; console.log(`${ok ? "✓" : "✗"} ${n}`); }, console.log, v("--users", "甲,乙,丙").split(",")).then(() => { console.log(bad ? `有 ${bad} 個沒過` : "✓ 都過了"); setTimeout(() => process.exit(bad ? 1 : 0), 300); }, e => { console.error(e.stack); process.exit(1); }); }
else if (require.main === module) { let bad = 0; const i = process.argv.indexOf("--set"); auctionWalk(i > 0 ? +process.argv[i + 1] : 8, (n, ok) => { if (!ok) bad++; console.log(`${ok ? "✓" : "✗"} ${n}`); }).then(() => { console.log(bad ? `有 ${bad} 個問題` : "全部都過"); process.exit(bad ? 1 : 0); }, e => { console.error("✗", e.message); process.exit(1); }); }
