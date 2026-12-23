// 館方拍賣從出價到收標走一遍（12-24；Issue 1722：珍藏、孤品還沒出過，這條路正式站沒人走過）：
//   甲乙各出一次價 → 時間到 → 三個人同時來看（只能收一次） → 高的拿到畫、付第二高的價 → 低的退錢 → 兩個人都收到信 → 錢的總數沒變。
// 只連 127.0.0.1 的模擬器，兩個帳號要先有存檔和錢包（npm run qa:user）。
//   node tools/check/auction_walk.cjs --set 7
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
module.exports = { auctionWalk };
if (require.main === module) { let bad = 0; const i = process.argv.indexOf("--set"); auctionWalk(i > 0 ? +process.argv[i + 1] : 8, (n, ok) => { if (!ok) bad++; console.log(`${ok ? "✓" : "✗"} ${n}`); }).then(() => { console.log(bad ? `有 ${bad} 個問題` : "全部都過"); process.exit(bad ? 1 : 0); }, e => { console.error("✗", e.message); process.exit(1); }); }
