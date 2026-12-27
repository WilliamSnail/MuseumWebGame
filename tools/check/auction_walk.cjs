// 館方拍賣從出價到收標走一遍（12-24；Issue 1722：珍藏、孤品還沒出過，這條路正式站沒人走過）：
//   三場一起走（12-24 公開喊價，決定 0230）：改版前就開拍的舊場（封閉、付第二高的價）、公開喊價（兩個人同時喊同一口、被超過馬上退錢、付自己喊的價）、最後兩分鐘有人喊會延後。
//   時間到 → 三個人同時來看（只能收一次） → 畫、錢、信都對 → 錢的總數沒變。
// 接著走兩個人同壹秒買同壹幅架上的畫（shelfRaceWalk）、旅客來喊價（npcCryWalk）、旅客拿出來拍（npcLotWalk，決定 0229）：伺服器自己開場、館友喊到買走、流標第二次捐回館裡；賣回館方的滿 14 天再開一場（reopenWalk）、會核對名冊的時候買、掛拍、收標、賣回（bookWalk）、退版前退鎖住的籌碼（unlockWalk）。
// 只連 127.0.0.1 的模擬器，甲、乙、丙三個帳號要先有存檔和錢包（npm run qa:user）。
//   node tools/check/auction_walk.cjs --set 7　　（加 --npc 只走旅客那兩段）
//   node tools/check/auction_walk.cjs --player --set 3 --port 5393 --users 庚,辛,壬 --out 資料夾　　玩家上架、走畫面看收標演出
//   （先 npm run local；這個資料夾要跑過 node tools/release/copy_shared.cjs；三個帳號要是當天沒買過畫的）
// 雲端的走法「拍賣」最後會跑這一段（ui_reach_mid.cjs）。
const lib = require("../dev/emu/emu_lib.cjs"), { fromFs } = require("../dev/emu/emu_doc.cjs"), { holdemTotal } = require("../dev/qa/qa_holdem.cjs");
const J = JSON.stringify, sleep = ms => new Promise(r => setTimeout(r, ms));

// 兩段走法共用：讀寫模擬器、甲乙兩個帳號、算錢
async function kit(set) {
  const base = `http://127.0.0.1:${lib.ports(set).fs}/v1/projects/demo-pepe4/databases/(default)/documents`, H = { Authorization: "Bearer owner", "Content-Type": "application/json" };
  const plain = d => Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, fromFs(v)])), get = async p => { const r = await fetch(`${base}/${p}`, { headers: H }); return r.ok ? plain(await r.json()) : null; }, data = async p => { const d = await get(p); return d && typeof d.data === "string" ? JSON.parse(d.data) : d; };
  const list = async p => ((await (await fetch(`${base}/${p}?pageSize=300`, { headers: H })).json()).documents || []).map(plain);
  const [A, B] = [await lib.asUser(set, "甲"), await lib.asUser(set, "乙")], art = async (u, d) => { const r = await u.call("art", d); return r.result || { ok: false, reason: (r.error || {}).message || J(r).slice(0, 160) }; };
  // 錢的總數：錢包加出價鎖住的，再加莊家和各個池子
  const total = async () => { const w = (await list("casinoWallets")).map(d => JSON.parse(d.data)); return holdemTotal(w.map(x => (+x.chips || 0) + Object.values((x.auc || {}).bids || {}).reduce((a, b) => a + b, 0)), null, await data("casinoHouse/main")).total; };
  const chips = async u => (await data("casinoWallets/" + u.uid)).chips, has = async (u, work) => { const seek = o => !!o && typeof o === "object" && ((o.own && o.own[work]) || Object.values(o).some(seek)); return seek(await data("saves/" + u.uid)); };
  const save = async (p, o) => (await fetch(`${base}/${p}?updateMask.fieldPaths=data`, { method: "PATCH", headers: H, body: J({ fields: { data: { stringValue: J(o) } } }) })).ok;
  return { base, H, list, data, save, A, B, art, total, chips, has };
}

async function auctionWalk(set, check, log = console.log) {
  const { base, H, list, data, A, B, art, total, chips, has } = await kit(set);
  const stamp = Date.now(), day = new Date(stamp + 3 * 3600e3).toISOString().slice(0, 10), reserve = 6000000; // 台灣五點換日
  const old = "qa_old_" + stamp, fresh = "qa_new_" + stamp, ext = "qa_ext_" + stamp, lid = w => "h~" + w, HOUR = 3600e3;
  const lot = (work, title, closeAt, more) => ({ id: lid(work), kind: "house", work, title, tier: 2, date: day, seller: null, reserve, ceil: 0, opens: day, closeAt, bids: {}, ...more });
  // ref 0：真的旅客不會來喊，每次結果才壹樣（旅客喊價另外走 npcCryWalk）
  // 三場：舊的封閉場（改版前存的樣子，沒有 pub）、公開喊價（已經延到最晚了，不會再延）、公開喊價（剩兩分鐘，喊了會延）
  const end = Date.now() + 60000, late = end + 60000, open = [lot(old, "測試：舊場的一幅", end), lot(fresh, "測試：珍藏的一幅", end, { pub: true, ref: 0, base: end - HOUR, top: null, hist: [] }), lot(ext, "測試：會延後的一幅", late, { pub: true, ref: 0, base: late, top: null, hist: [] })];
  const put = await fetch(`${base}/casinoAuction/main`, { method: "PATCH", headers: H, body: J({ fields: { data: { stringValue: J({ v: 1, seq: 0, done: [], open }) } } }) }); check("拍賣：放好三場（舊場、公開喊價、會延後的）", put.ok); if (!put.ok) return;
  const a0 = await chips(A), b0 = await chips(B), t0 = await total(), bid = (u, work, amt) => art(u, { act: "bid", id: lid(work), amt, pub: true }), seeLot = async (u, work) => (((await art(u, { act: "auctions" })).auctions || {}).open || []).find(q => q.id === lid(work)) || {};
  const mails = async (u, re) => (await list(`mail/${u.uid}/items`)).filter(m => m.from === "拍賣行" && re.test(m.title || "")).length;
  const liveAt = async () => { const r = await fetch(`http://127.0.0.1:${lib.ports(set).rtdb}/auctionLive.json?ns=demo-pepe4`, { headers: { Authorization: "Bearer owner" } }); return ((await r.json()) || {}).at || 0; };
  // 一、舊場：照封閉的規則，看不到別人出多少
  const x = await bid(A, old, 7000000), y = await bid(B, old, 9000000); check("舊場：甲出 700 萬、乙出 900 萬", x.ok === true && y.ok === true); if (!x.ok || !y.ok) { log("　　" + J([x.reason, y.reason])); return; }
  check("舊場：兩個人的錢都鎖著", (await chips(A)) === a0 - 7000000 && (await chips(B)) === b0 - 9000000);
  const sealed = await art(A, { act: "auctions" }), oldLot = sealed.auctions.open.find(q => q.id === lid(old)); check("舊場：甲看不到乙出多少、不寫現在最高", !/9000000/.test(J(sealed)) && oldLot.pub === undefined && oldLot.top === undefined && oldLot.bidders === 2);
  // 二、公開喊價：兩個人同時喊同一口，只有一個算數
  const low = await bid(A, fresh, reserve - 1000); check("喊價：低於底價不行", low.ok === false && /底價/.test(low.reason || ""));
  const a1 = await chips(A), b1 = await chips(B), l0 = await liveAt(), both = await Promise.all([bid(A, fresh, reserve), bid(B, fresh, reserve)]), wins = both.filter(r => r.ok).length;
  check(`喊價：同時喊同一口，只有一個成功（${wins} 個）`, wins === 1); if (wins !== 1) { log("　　" + J(both.map(r => r.reason || r.lines))); return; }
  const [win, lose, w1, o1] = both[0].ok ? [A, B, a1, b1] : [B, A, b1, a1]; check("喊價：成功的鎖底價，另一個沒扣錢", (await chips(win)) === w1 - reserve && (await chips(lose)) === o1);
  check("喊價：開著拍賣頁的人聽得到有變", (await liveAt()) > l0); check("喊價：回覆沒有別人的 uid", !J(both).includes(A.uid) && !J(both).includes(B.uid));
  const s1 = await seeLot(lose, fresh); check(`喊價：另一個看得到現在最高 ${s1.top}、下一口 ${s1.next}`, s1.pub === true && s1.top === reserve && s1.mineTop === false && !!s1.topName && s1.next === reserve * 1.05 && s1.cries.length === 1);
  const over = await bid(lose, fresh, s1.next); check("喊價：加一口，換他最高", over.ok === true); if (!over.ok) { log("　　" + over.reason); return; }
  check("喊價：被超過的馬上退錢、收到信", (await chips(win)) === w1 && (await mails(win, /有人出更高價.*珍藏的一幅/)) === 1); check("快收標：壹小時內有人來看拍賣，喊過的那位收到壹封提醒（後來再看不會再寄）；還沒喊過的沒有", (await mails(win, /快收標了.*珍藏的一幅/)) === 1 && (await mails(lose, /快收標了.*珍藏的一幅/)) === 0 && (await data("casinoAuction/main")).open.find(q => q.id === lid(fresh)).soonTold === true); check("喊價：自己最高不能再加", (await bid(lose, fresh, 9900000)).ok === false);
  // 三、最後幾分鐘有人喊：收標延後
  const e0 = (await seeLot(A, ext)).closeAt, ex = await bid(A, ext, reserve), e1 = await seeLot(A, ext); check(`延後：剩兩分鐘時喊，收標晚了 ${((e1.closeAt - e0) / 60000).toFixed(1)} 分鐘`, ex.ok === true && e1.closeAt > e0 + 60000 && e1.late === true && e1.lastAt === late + HOUR); if (e1.lastAt !== late + HOUR) log("　　" + J({ ok: ex.ok, reason: ex.reason, e0, late, closeAt: e1.closeAt, isLate: e1.late, lastAt: e1.lastAt }));
  check("拍賣：還沒收標，錢的總數沒變", (await total()) === t0);
  // 四、收標：三個人同時來看，只能收一次
  await sleep(Math.max(0, end + 1500 - Date.now())); await Promise.all([art(A, { act: "auctions" }), art(B, { act: "auctions" }), art(A, { act: "auctions" })]); await sleep(1500);
  const doc = await data("casinoAuction/main"), done = w => doc.done.filter(q => q.id === lid(w)); check("收標：兩場都收了、各只收一次，會延後的那場還開著", done(old).length === 1 && done(fresh).length === 1 && doc.open.length === 1 && doc.open[0].id === lid(ext));
  const p1 = (done(old)[0] || {}).price, p2 = (done(fresh)[0] || {}).price; check(`收標：舊場乙付第二高的價（${p1}）`, p1 >= 7000000 && p1 < 9000000); check(`收標：公開喊價付自己喊的價（${p2}）`, p2 === s1.next); // 剛好有旅客出價的話，舊場會比 700 萬高一點
  const paid = u => (u === B ? p1 : 0) + (u === lose ? p2 : 0) + (u === A ? reserve : 0); check("收標：甲、乙的錢剛好少了該付的（甲還鎖著會延後的那場）", (await chips(A)) === a0 - paid(A) && (await chips(B)) === b0 - paid(B));
  check("收標：舊場的畫在乙手上，甲沒有", (await has(B, old)) && !(await has(A, old))); check("收標：公開喊價的畫在最後最高的人手上", (await has(lose, fresh)) && !(await has(win, fresh)));
  const n = [await mails(A, /收標.*舊場/), await mails(B, /收標.*舊場/), await mails(lose, /(?<!快)收標.*珍藏的一幅/), await mails(win, /(?<!快)收標.*珍藏的一幅/)]; /* 不算「快收標了」那封提醒 */ const { casAucIsMail } = await import(require("url").pathToFileURL(require("path").resolve(__dirname, "../../functions/shared/casino/auction.js")).href), got = [].concat(...await Promise.all([A, B].map(u => list(`mail/${u.uid}/items`)))).filter(m => m.from === "拍賣行"); check(`拍賣行寄的 ${got.length} 封信，信箱都認得（有「去看拍賣」的鈕）`, got.length > 3 && got.every(m => casAucIsMail(m.id))); check(`收標：信（舊場兩人各一封；公開喊價只寄得標的）${n.join("、")}`, n.join() === "1,1,1,0");
  const t1 = await total(); check(`拍賣：錢的總數沒變（差 ${t1 - t0}）`, t1 === t0); check("拍賣：收標以後不能再喊", (await bid(A, fresh, 9900000)).ok === false);
}

// 架上的畫：甲、乙同壹秒按同壹幅，只有壹個買到，另壹個壹毛都沒少（決定 0229 第 1 條）
async function shelfRaceWalk(set, check, log = console.log) {
  const { data, A, B, art, total, chips, has } = await kit(set), all = async () => (await art(A, { act: "catalog" })).works || [];
  const w = (await all()).filter(x => x.where === "shelf" && x.price > 0).sort((x, y) => x.price - y.price)[0]; check(`架上：找得到壹幅還沒賣的（${w ? w.price : "沒有"}）`, !!w); if (!w) return;
  const t0 = await total(), a0 = await chips(A), b0 = await chips(B), buy = u => art(u, { act: "trade", op: "buy", id: w.id });
  const r = await Promise.all([buy(A), buy(B)]), wins = r.filter(x => x.ok).length; check(`架上：兩個人同壹秒買同壹幅，只有壹個買到（${wins} 個）`, wins === 1); if (wins !== 1) { log("　　" + J(r.map(x => x.reason || x.lines))); return; }
  const [win, lose, w0, l0, no] = r[0].ok ? [A, B, a0, b0, r[1]] : [B, A, b0, a0, r[0]];
  check(`架上：沒買到的沒扣錢，看得到原因（${no.reason}）`, (await chips(lose)) === l0 && !(await has(lose, w.id)) && !!no.reason); check("架上：買到的付架上價，畫在他手上", (await chips(win)) === w0 - w.price && (await has(win, w.id)));
  const b = (await data("casinoArtBook/main")).works[w.id] || {}, h = await data("casinoHouse/main"); check("架上：名冊和館方都只記壹份、主人是買到的那位", J(Object.keys(b.own || {})) === J([win.uid]) && h.art.own[w.id] === 1);
  const now = (await all()).find(x => x.id === w.id) || {}; check("架上：名冊換成在館友手上", now.where === "player" && now.copies === 1); const t1 = await total(); check(`架上：錢的總數沒變（差 ${t1 - t0}）`, t1 === t0);
}

// 旅客來喊價：照伺服器的祕密先算好「哪個編號壹定有旅客來、出多少」，再放那壹場。走旅客自己來喊、館友喊了當場回、收標買走、名冊記名
async function npcCryWalk(set, check, log = console.log) {
  const path = require("path"), { pathToFileURL } = require("url"), { base, H, data, save, A, B, art, total, chips } = await kit(set), load = f => import(pathToFileURL(path.resolve(__dirname, "../../functions/shared", f)).href);
  await art(A, { act: "auctions" }); // 祕密第壹次用到才會建
  const seedDoc = await (await fetch(`${base}/stocksTwSecret/main`, { headers: H })).json(), secret = process.env.STOCK_TW_SEED || (seedDoc.fields && fromFs(seedDoc.fields.seed)); check("旅客喊價：讀得到模擬器的祕密種子", !!secret); if (!secret) return;
  const { casAucNpcPlan, casAucNext } = await load("casino/auction.js"), { NPC_LIST } = await load("npc_list_data.js"), { ECON_EVENTS } = await load("npc_data.js"), { casEconActive } = await load("world/econ_events.js");
  const stamp = Date.now(), day = new Date(stamp + 3 * 3600e3).toISOString().slice(0, 10), econ = casEconActive(ECON_EVENTS, day), end = stamp + 3600e3, ref = 1000000, reserve = 800000;
  const mk = i => ({ id: `h~qa_cry_${stamp}_${i}`, kind: "house", work: `qa_cry_${stamp}_${i}`, title: "測試：旅客要的壹幅", tier: 0, date: day, seller: null, reserve, ceil: 0, opens: day, closeAt: end, bids: {}, pub: true, ref, base: end, top: null, hist: [] });
  let lot = null, plan = []; for (let i = 0; i < 300 && !lot; i++) { const a = mk(i), p = casAucNpcPlan(a, null, { npcList: NPC_LIST, secret, econ, day }); if (p.length === 1 && p[0].from <= stamp && p[0].limit >= 930000) { lot = a; plan = p; } }
  check("旅客喊價：找得到壹定會有旅客來的壹場", !!lot); if (!lot) return;
  const d0 = Object.assign({ v: 1, seq: 0, done: [] }, await data("casinoAuction/main"), { open: [lot] }), h0 = await data("casinoHouse/main"); if (h0.art) delete h0.art.npcPaid; check("旅客喊價：放好壹場", (await save("casinoAuction/main", d0)) && (await save("casinoHouse/main", h0)));
  const t0 = await total(), a0 = await chips(A), see = async u => (((await art(u, { act: "auctions" })).auctions || {}).open || []).find(q => q.id === lot.id) || {};
  const s1 = await see(B); check(`旅客喊價：有人打開拍賣，旅客自己喊底價（${s1.topName} ${s1.top}）`, s1.topNpc === true && s1.top === reserve && s1.topName.includes(plan[0].npc.name));
  const r = await art(A, { act: "bid", id: lot.id, amt: s1.next, pub: true }), s2 = await see(A); check(`旅客喊價：甲喊 ${s1.next}，旅客當場回 ${s2.top}，甲沒有被扣錢`, r.ok === true && r.countered === true && s2.topNpc === true && s2.top === casAucNext({ top: { amt: s1.next }, ceil: 0 }) && (await chips(A)) === a0); if (!r.ok) log("　　" + r.reason);
  const d1 = await data("casinoAuction/main"); d1.open.find(q => q.id === lot.id).closeAt = Date.now() - 1000; await save("casinoAuction/main", d1); await Promise.all([art(A, { act: "auctions" }), art(B, { act: "auctions" })]);
  const done = (await data("casinoAuction/main")).done.filter(q => q.id === lot.id), w = ((await data("casinoArtBook/main")) || { works: {} }).works[lot.work] || {}, h1 = await data("casinoHouse/main");
  check("旅客喊價：收壹次，旅客買走，名冊記他的名字，記進他集團今年花的", done.length === 1 && done[0].price === s2.top && w.npcId === plan[0].npc.id && Object.values((h1.artNpc || {}).units || {}).reduce((x, y) => x + y, 0) === Object.values((h0.artNpc || {}).units || {}).reduce((x, y) => x + y, 0) + s2.top);
  const t1 = await total(); check(`旅客喊價：錢的總數沒變（差 ${t1 - t0}）`, t1 === t0 && (await chips(A)) === a0);
}

// 旅客拿出來拍：在名冊放兩幅「旅客拿夠久了」的畫（很有錢的旅客放得最久，天數照 NUM），讓伺服器自己開場（真的走 npcOfferTouch），喊、收標、流標都用真的入口
async function npcLotWalk(set, check, log = console.log) {
  const path = require("path"), { pathToFileURL } = require("url"), { data, save, A, B, art, total, chips, has } = await kit(set), load = f => import(pathToFileURL(path.resolve(__dirname, "../../functions/shared", f)).href);
  const { ART_WORKS } = await load("art_data.js"), { NPC_LIST } = await load("npc_list_data.js"), { NUM } = await load("core/config.js"), DAY = 864e5, dayOf = n => new Date(Date.now() + 3 * 3600e3 + n * DAY).toISOString().slice(0, 10);
  const held = NUM.art.npcHoldRichDays + 2, who = NPC_LIST.find(n => n.budget && n.budget.tier === "collector"), house0 = await data("casinoHouse/main"), taken = ((house0 || {}).art || {}).own || {}, book = Object.assign({ v: 1, works: {} }, await data("casinoArtBook/main"));
  const ids = []; for (const [id, x] of Object.entries(ART_WORKS)) if (ids.length < 2 && x.date && x.date < dayOf(-22) && !taken[id] && !book.works[id] && !(await has(A, id)) && !(await has(B, id))) ids.push(id);
  if (ids.length < 2) { check("旅客的畫：找得到兩幅沒人收藏的舊畫", false); return; }
  // 今天重新看壹次：把「今天看過了」的記號拿掉，別場先收起來
  const again = async work => { const h = await data("casinoHouse/main"), d = Object.assign({ v: 1, seq: 0, done: [] }, await data("casinoAuction/main"), { open: [] }); if (h.artNpc) delete h.artNpc.listDay; delete d.offerDay; const b = Object.assign({ v: 1, works: {} }, await data("casinoArtBook/main")); for (const k of Object.keys(b.works)) if (b.works[k].npcId && k !== work) b.works[k].relist = dayOf(30); return (await save("casinoHouse/main", h)) && (await save("casinoAuction/main", d)) && (await save("casinoArtBook/main", b)); };
  const give = async (work, more) => { const b = Object.assign({ v: 1, works: {} }, await data("casinoArtBook/main")); b.works[work] = { own: {}, at: {}, npc: who.name, npcId: who.id, npcAt: dayOf(-held), h: [{ d: dayOf(-held), to: who.name, amt: 1000000, how: "npc" }], ...more }; return save("casinoArtBook/main", b); };
  const early = async id => { const d = await data("casinoAuction/main"); d.open.find(q => q.id === id).closeAt = Date.now() - 1000; return save("casinoAuction/main", d); };
  const [sold, back] = ids; check("旅客的畫：名冊放好壹幅", (await give(sold)) && (await again(sold)));
  // 兩個人同時打開拍賣：只開壹場
  const t0 = await total(), a0 = await chips(A), b0 = await chips(B); await Promise.all([art(A, { act: "auctions" }), art(B, { act: "auctions" })]);
  const v = ((await art(A, { act: "auctions" })).auctions || {}).open || [], lot = v.find(q => q.work === sold), raw = (await data("casinoAuction/main")).open.filter(q => q.kind === "npc");
  check(`旅客的畫：伺服器自己開了壹場（${raw.length} 場），賣家寫旅客的名字，沒有代號`, raw.length === 1 && !!lot && lot.kind === "npc" && lot.sellerName.includes(who.name) && !J(v).includes(who.id)); if (!lot) return;
  const cat = ((await art(A, { act: "catalog" })).works || []).find(q => q.id === sold) || {}; check("旅客的畫：名冊寫拍賣中", cat.where === "auction");
  const x = await art(A, { act: "bid", id: lot.id, amt: lot.reserve, pub: true }), nx = (((await art(B, { act: "auctions" })).auctions || {}).open || []).find(q => q.id === lot.id), y = await art(B, { act: "bid", id: lot.id, amt: nx.next, pub: true });
  check("旅客的畫：甲喊底價、乙超過，旅客沒有跟著喊，甲的錢退回來", x.ok === true && y.ok === true && (await chips(A)) === a0 && (await chips(B)) === b0 - nx.next && nx.topNpc === false); if (!y.ok) { log("　　" + J([x.reason, y.reason])); return; }
  await early(lot.id); await Promise.all([art(A, { act: "auctions" }), art(B, { act: "auctions" }), art(A, { act: "auctions" })]);
  const d1 = await data("casinoAuction/main"), done = d1.done.filter(q => q.id === lot.id), w1 = (await data("casinoArtBook/main")).works[sold], h1 = await data("casinoHouse/main");
  check(`旅客的畫：收壹次，乙付自己喊的價（${done[0] && done[0].price}），畫到乙手上`, done.length === 1 && done[0].price === nx.next && (await chips(B)) === b0 - nx.next && (await has(B, sold)) && !(await has(A, sold)));
  check("旅客的畫：名冊換成乙、全館多壹份、博物館資金有收到手續費", !w1.npcId && !w1.sale && J(Object.keys(w1.own)) === J([B.uid]) && h1.art.own[sold] === 1 && h1.budget >= (house0.budget || 0) + Math.floor(nx.next * NUM.auction.feePct / 100));
  const t1 = await total(); check(`旅客的畫：錢的總數沒變（差 ${t1 - t0}）`, t1 === t0);
  // 流標過壹次的再流標：捐回館裡
  check("旅客的畫：放壹幅流標過壹次的", (await give(back, { unsold: NUM.art.npcReturnAfter - 1 })) && (await again(back))); await art(A, { act: "auctions" });
  const l2 = (await data("casinoAuction/main")).open.find(q => q.work === back); check("旅客的畫：又開了壹場", !!l2); if (!l2) return;
  await early(l2.id); await art(B, { act: "auctions" });
  const w2 = (await data("casinoArtBook/main")).works[back], v2 = (((await art(A, { act: "auctions" })).auctions || {}).done || []).find(q => q.id === l2.id) || {}; check("旅客的畫：沒人喊，捐回館裡，沒有錢進出", !w2.npcId && !w2.sale && w2.h[w2.h.length - 1].how === "return" && v2.price === null && v2.back === true && (await total()) === t1);
}

// 賣回館方的畫滿 14 天再開一場（決定 0229 第 5 條）：差一天不開、名冊寫哪天；滿了只開一場；甲買走，錢的總數沒變。名冊的賣回紀錄直接寫好，不用真的等
async function reopenWalk(set, check) {
  const path = require("path"), { pathToFileURL } = require("url"), { data, save, A, B, art, total, chips, has } = await kit(set), load = f => import(pathToFileURL(path.resolve(__dirname, "../../functions/shared", f)).href);
  const { ART_WORKS } = await load("art_data.js"), { NUM } = await load("core/config.js"), dayOf = n => new Date(Date.now() + 3 * 3600e3 + n * 864e5).toISOString().slice(0, 10), N = NUM.auction.reopenDays;
  const taken = (((await data("casinoHouse/main")) || {}).art || {}).own || {}, book0 = Object.assign({ v: 1, works: {} }, await data("casinoArtBook/main")); let work = null;
  for (const [id, x] of Object.entries(ART_WORKS)) if (x.date && x.date < dayOf(-22) && !taken[id] && !book0.works[id] && !(await has(A, id)) && !(await has(B, id))) { work = id; break; }
  if (!work) { check("再開一場：找得到壹幅沒人收藏的舊畫", false); return; }
  const back = async ago => { const b = Object.assign({ v: 1, works: {} }, await data("casinoArtBook/main")), d = Object.assign({ v: 1, seq: 0, done: [] }, await data("casinoAuction/main"), { open: [] }); delete d.offerDay; b.works[work] = { own: {}, at: {}, h: [{ d: dayOf(-ago), to: "", amt: 900000, how: "sell" }] }; return (await save("casinoArtBook/main", b)) && (await save("casinoAuction/main", d)); };
  const seek = async () => ((await data("casinoAuction/main")).open || []).filter(q => q.work === work), cat = async () => ((await art(A, { act: "catalog" })).works || []).find(q => q.id === work) || {};
  check("再開一場：放好壹幅還差壹天的", await back(N - 1)); await art(A, { act: "auctions" }); const c0 = await cat();
  check(`再開一場：還沒滿不開，名冊寫明天再拿出來拍（${c0.back}）`, (await seek()).length === 0 && c0.where === "vault" && c0.back === dayOf(1));
  check("再開一場：改成滿了", await back(N)); const t0 = await total(), a0 = await chips(A); await Promise.all([art(A, { act: "auctions" }), art(B, { act: "auctions" })]);
  const l = await seek(), lot = l[0]; check(`再開一場：兩個人同時看，只開壹場（${l.length} 場），館方的、公開喊價`, l.length === 1 && lot.kind === "house" && lot.pub === true && (await cat()).where === "auction"); if (!lot) return;
  const o = await art(A, { act: "bid", id: lot.id, amt: lot.reserve }); check("再開一場：舊網頁來喊，請他重新整理，沒有扣錢", o.ok === false && String(o.reason).includes("重新整理") && (await chips(A)) === a0);
  const r = await art(A, { act: "bid", id: lot.id, amt: lot.reserve, pub: true }); check(`再開一場：甲喊底價 ${lot.reserve}${r.ok ? "" : "：" + r.reason}`, r.ok === true); if (!r.ok) return;
  const d = await data("casinoAuction/main"), q = d.open.find(x => x.id === lot.id), px = q.top.amt; q.closeAt = Date.now() - 1000; await save("casinoAuction/main", d); await Promise.all([art(B, { act: "auctions" }), art(A, { act: "auctions" })]);
  const won = await has(A, work), w = (await data("casinoArtBook/main")).works[work], t1 = await total(), last = w.h[w.h.length - 1];
  check(`再開一場：收壹次，${won ? "甲買到，付自己喊的" : "旅客喊得更高買走，甲的錢退回來"}`, won ? J(Object.keys(w.own)) === J([A.uid]) && (await chips(A)) === a0 - px : last.how === "npc" && (await chips(A)) === a0);
  check(`再開一場：錢的總數沒變（差 ${t1 - t0}）`, t1 === t0); if (!won) return;
  // 會核對名冊：正在拍的不能賣回、不能再掛一場（以拍賣文件為準）
  const S = () => data("saves/" + A.uid), px2 = await art(A, { act: "quote" }), mine = ((px2.art || {}).mine || []).find(q => q.id === work) || {}, l1 = await art(A, { act: "list", id: work, reserve: mine.price });
  check(`會核對名冊：甲把畫拿去拍${l1.ok ? "" : "：" + l1.reason}`, l1.ok === true); if (!l1.ok) return;
  const s = await S(); delete s.profiles.challenge.art.own[work].lock; await save("saves/" + A.uid, s); const c1 = await chips(A), sell = await art(A, { act: "trade", op: "sell", id: work }), l2 = await art(A, { act: "list", id: work, reserve: mine.price });
  check(`會核對名冊：正在拍的不能賣回（${sell.reason}）、不能再掛（${l2.reason}）`, sell.ok !== true && String(sell.reason).includes("正在拍賣") && l2.ok === false && (await seek()).length === 1 && (await chips(A)) === c1);
  const c = await art(A, { act: "cancel", id: l1.id }); check("會核對名冊：取消以後畫還在，錢的總數沒變", c.ok === true && (await seek()).length === 0 && (await has(A, work)) && (await total()) === t1);
}

// 會核對名冊的時候，一幅畫從頭走到尾：丙買架上的 → 拿去拍沒人喊、流標 → 再拍一次乙買走 → 乙拿去拍又取消 → 乙賣回館方。每一步都看錢、畫、名冊
// 跑完名冊留在「會核對」的樣子，後面走畫面的也是這樣量
async function bookWalk(set, check, log = console.log) {
  const path = require("path"), { pathToFileURL } = require("url"), { NUM } = await import(pathToFileURL(path.resolve(__dirname, "../../functions/shared/core/config.js")).href), { list: rows, data, save, A, B, art, total, chips, has } = await kit(set), C = await lib.asUser(set, "丙"), day = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10), N = "會核對名冊：";
  const book = async () => Object.assign({ v: 1, works: {} }, await data("casinoArtBook/main")), who = async id => J(Object.keys(((await book()).works[id] || {}).own || {})), auc = async () => Object.assign({ v: 1, seq: 0, open: [], done: [] }, await data("casinoAuction/main"));
  const works = async () => (await art(C, { act: "catalog" })).works || [], copies = async id => (((await data("casinoHouse/main")).art || {}).own || {})[id] || 0, mine = async (u, id) => (((await art(u, { act: "quote" })).art || {}).mine || []).find(q => q.id === id) || {};
  await works(); check(N + "放好", (await save("casinoArtBook/main", Object.assign(await book(), { filled: true }))) && (await save("casinoAuction/main", Object.assign(await auc(), { open: [], offerDay: day })))); // offerDay：今天的旅客和再開一場都看過了，不會插進來
  const w = (await works()).filter(x => x.where === "shelf" && x.price > 0).sort((x, y) => y.price - x.price)[0]; check(N + `架上找得到一幅（${w ? w.price : "沒有"}）`, !!w); if (!w) return;
  const id = w.id, t0 = await total(), c0 = await chips(C), same = async what => { const t = await total(); check(N + `${what}，錢的總數沒變（差 ${t - t0}）`, t === t0); };
  // 一、買架上的
  const buy = await art(C, { act: "trade", op: "buy", id }); check(N + "丙買下架上的，付架上價，名冊寫丙" + (buy.ok ? "" : "：" + buy.reason), buy.ok === true && (await chips(C)) === c0 - w.price && (await has(C, id)) && (await who(id)) === J([C.uid]) && (await copies(id)) === 1); if (!buy.ok) return;
  // 二、名冊對不上的不能賣回、不能掛拍，錢和畫都不動
  const keep = await book(), off = JSON.parse(J(keep)); off.works[id].own = {}; await save("casinoArtBook/main", off); const p0 = (await mine(C, id)).price, c1 = await chips(C), s0 = await art(C, { act: "trade", op: "sell", id }), l0 = await art(C, { act: "list", id, reserve: p0 });
  check(N + "對不上的不能賣回、不能掛拍，錢和畫都沒動", [s0, l0].every(r => r.ok !== true && String(r.reason).includes("名冊")) && (await chips(C)) === c1 && (await has(C, id)) && !(await auc()).open.some(q => q.work === id)); await save("casinoArtBook/main", keep);
  // 掛一場；旅客不來喊（ref 0），結果每次一樣。over：時間到，兩個人同時來看
  const list = async (u, name) => { const r = await art(u, { act: "list", id, reserve: (await mine(u, id)).price }), d = await auc(), q = d.open.find(x => x.id === r.id); check(N + name + (r.ok ? "" : "：" + r.reason), r.ok === true && !!q && d.open.filter(x => x.work === id).length === 1); if (!r.ok || !q) return null; q.ref = 0; await save("casinoAuction/main", d); return q; };
  const over = async lot => { const d = await auc(); d.open.find(q => q.id === lot.id).closeAt = Date.now() - 1000; await save("casinoAuction/main", d); await Promise.all([art(A, { act: "auctions" }), art(B, { act: "auctions" }), art(C, { act: "auctions" })]); return (await auc()).done.filter(q => q.id === lot.id); };
  // 三、沒人喊：流標，畫解鎖
  const l1 = await list(C, "丙拿去拍"); if (!l1) return; const e1 = await over(l1);
  check(N + "沒人喊就流標，畫還是丙的、解鎖了，錢沒動", e1.length === 1 && e1[0].price === null && (await has(C, id)) && !(await mine(C, id)).lock && (await who(id)) === J([C.uid]) && (await chips(C)) === c1);
  // 四、再拍一次，乙喊、收標
  const news = async () => (await rows(`mail/${C.uid}/items`)).filter(m => /你的畫有人喊價/.test(m.title || "")).length, m0 = await news();
  const l2 = await list(C, "流標以後可以再拍"); if (!l2) return; const b0 = await chips(B), g0 = (await data("casinoHouse/main")).budget || 0, next = (((await art(B, { act: "auctions" })).auctions || {}).open || []).find(q => q.id === l2.id).next, y = await art(B, { act: "bid", id: l2.id, amt: next, pub: true });
  check(N + `乙喊 ${next}，錢鎖著` + (y.ok ? "" : "：" + y.reason), y.ok === true && (await chips(B)) === b0 - next); if (!y.ok) return; check(N + "賣家丙收到信：自己的畫有人喊價；回給乙的沒有丙的 uid", (await news()) === m0 + 1 && !J(y).includes(C.uid));
  const e2 = await over(l2), fee = Math.floor(next * NUM.auction.feePct / 100), g1 = (await data("casinoHouse/main")).budget || 0;
  check(N + `收一次，乙付自己喊的，丙拿到扣掉手續費的，手續費 ${fee} 進博物館資金`, e2.length === 1 && e2[0].price === next && (await chips(B)) === b0 - next && (await chips(C)) === c1 + next - fee && g1 === g0 + fee);
  check(N + "畫和名冊都換成乙，全館還是一份", (await has(B, id)) && !(await has(C, id)) && (await who(id)) === J([B.uid]) && (await copies(id)) === 1); await same("收標以後");
  const c2 = await chips(C), no = [await art(C, { act: "trade", op: "sell", id }), await art(C, { act: "list", id, reserve: next })]; check(N + "賣掉的丙不能再賣回、不能再掛拍", no.every(r => r.ok !== true) && (await chips(C)) === c2);
  // 五、得標的人：掛拍、取消、賣回館方
  const l3 = await list(B, "乙得標以後可以拿去拍"); if (!l3) return; const x = await art(B, { act: "cancel", id: l3.id }); check(N + "乙取消，畫解鎖", x.ok === true && !(await mine(B, id)).lock && (await has(B, id)));
  const m = await mine(B, id), b1 = await chips(B), s = await art(B, { act: "trade", op: "sell", id }), h = ((await book()).works[id] || {}).h || []; check(N + `乙賣回館方拿 ${m.sellPrice}` + (s.ok ? "" : "：" + s.reason), s.ok === true && m.sellPrice > 0 && (await chips(B)) === b1 + m.sellPrice);
  check(N + "賣回以後畫回館方，名冊沒有主人、經過都在", !(await has(B, id)) && (await who(id)) === "[]" && (await copies(id)) === 0 && h.slice(-3).map(q => q.how).join() === "buy,auction,sell"); await same("賣回以後");
}

// 退版前退鎖住的籌碼（tools/fb/auction_unlock.cjs，固定動作 auction-unlock）：真的喊、真的鎖，再叫那支工具。只看 → 寫 → 再看；上一版寫回過（pub、top 不見）的也退得掉
async function unlockWalk(set, check, log = console.log) {
  const { data, save, A, B, art, total, chips } = await kit(set), C = await lib.asUser(set, "丙"), N = "退鎖住的籌碼：", stamp = Date.now(), day = new Date(stamp + 3 * 3600e3).toISOString().slice(0, 10), end = stamp + 3600e3;
  const db = await require("../dev/qa/qa_copy.cjs").adminDb(set), { FieldValue } = require("module").createRequire(require("path").resolve(__dirname, "../../functions/package.json"))("firebase-admin/firestore"), run = write => require("../fb/auction_unlock.cjs").auctionUnlock(db, FieldValue, write, s => log("　　" + s));
  const auc = async () => Object.assign({ v: 1, seq: 0, open: [], done: [] }, await data("casinoAuction/main")), held = async u => Object.values(((await data("casinoWallets/" + u.uid)).auc || {}).bids || {}).reduce((x, y) => x + y, 0), all = async f => Promise.all([A, B, C].map(f));
  const house = n => ({ id: `h~qa_un_${stamp}_${n}`, kind: "house", work: `qa_un_${stamp}_${n}`, title: "測試：退版前的一幅", tier: 2, date: day, seller: null, reserve: 6000000, ceil: 0, opens: day, closeAt: end, bids: {}, pub: true, ref: 0, base: end, top: null, hist: [] });
  const only = async open => save("casinoAuction/main", Object.assign(await auc(), { open, offerDay: day })), cry = async (u, id, amt) => { const r = await art(u, { act: "bid", id, amt, pub: true }); if (!r.ok) log("　　" + r.reason); return r.ok === true; };
  // 一、館方的一場甲最高、丙拿自己的畫出來拍乙最高
  const w = ((await art(C, { act: "catalog" })).works || []).filter(x => x.where === "shelf" && x.price > 0).sort((x, y) => y.price - x.price)[0], l1 = house(1); check(N + "放好館方的一場", await only([l1])); const buy = w ? await art(C, { act: "trade", op: "buy", id: w.id }) : { reason: "架上沒有畫" };
  const px = (((await art(C, { act: "quote" })).art || {}).mine || []).find(q => q.id === (w || {}).id) || {}, mine = buy.ok ? await art(C, { act: "list", id: w.id, reserve: px.price }) : buy; check(N + "丙買一幅拿去拍" + (mine.ok ? "" : "：" + mine.reason), mine.ok === true); if (!mine.ok) return;
  const d1 = await auc(); d1.open.find(q => q.id === mine.id).ref = 0; await save("casinoAuction/main", d1); const next = (((await art(B, { act: "auctions" })).auctions || {}).open || []).find(q => q.id === mine.id).next;
  check(N + "甲、乙各喊一場", (await cry(A, l1.id, l1.reserve)) && (await cry(B, mine.id, next)));
  const t0 = await total(), c0 = await all(chips), h0 = await all(held), sum = h0.reduce((x, y) => x + y, 0), doc0 = J(await auc()), a = await run(false);
  check(N + `只看：看得到兩位、${a.chips} 籌碼，什麼都沒動`, a.people === 2 && a.chips === sum && a.lots >= 2 && J(await auc()) === doc0 && J(await all(chips)) === J(c0) && J(await all(held)) === J(h0));
  const b = await run(true); check(N + "寫：每個人鎖著的都退回去、沒有剩", b.people === 0 && b.gave.chips === sum && J(await all(chips)) === J(c0.map((x, i) => x + h0[i])) && (await all(held)).every(x => x === 0)); const t1 = await total(); check(N + `錢的總數沒變（差 ${t1 - t0}）`, t1 === t0);
  const again = await art(C, { act: "list", id: w.id, reserve: px.price }), off = again.ok ? await art(C, { act: "cancel", id: again.id }) : again, back = off.ok ? await art(C, { act: "trade", op: "sell", id: w.id }) : off; check(N + "丙的畫解鎖了，可以再拿去拍、取消、賣回" + (back.ok ? "" : "：" + back.reason), back.ok === true);
  // 二、上一版寫回過一次：pub、top 不見了，錢還鎖著
  const l2 = house(2); await only([l2]); const c1 = await chips(A), said = await cry(A, l2.id, l2.reserve), d2 = await auc(); d2.open = d2.open.map(({ pub: _p, ref: _r, base: _b, top: _t, hist: _h, ...x }) => x); await save("casinoAuction/main", d2);
  const e = await run(false), f = await run(true); check(N + "上一版寫回過的，照錢包也找得到、退得掉", said && e.people === 1 && e.chips === l2.reserve && f.people === 0 && f.gave.chips === l2.reserve && (await chips(A)) === c1 && (await total()) === t0);
  const g = await run(true); check(N + "再跑一次，退 0 位、0 籌碼", g.gave.people === 0 && g.gave.chips === 0 && (await chips(A)) === c1);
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
  const x = await art(C, { act: "bid", id: lot.id, amt: reserve, pub: true }), y = await art(B, { act: "bid", id: lot.id, amt: Math.min(lot.ceil, Math.ceil(reserve * (1 + NUM.auction.stepPct / 100) / NUM.auction.unit) * NUM.auction.unit), pub: true }); // 公開喊價：至少多一口
  check("丙、乙出價", x.ok === true && y.ok === true); if (!x.ok || !y.ok) return log("　　" + J([x.reason, y.reason]));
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
module.exports = { auctionWalk, shelfRaceWalk, npcCryWalk, npcLotWalk, reopenWalk, bookWalk, unlockWalk, playerWalk };
if (require.main === module && process.argv.includes("--player")) { const v = (k, d) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d; }; let bad = 0; playerWalk(+v("--set", 8), v("--port", "5393"), v("--out", "auction_shots"), (n, ok) => { if (!ok) bad++; console.log(`${ok ? "✓" : "✗"} ${n}`); }, console.log, v("--users", "甲,乙,丙").split(",")).then(() => { console.log(bad ? `有 ${bad} 個沒過` : "✓ 都過了"); setTimeout(() => process.exit(bad ? 1 : 0), 300); }, e => { console.error(e.stack); process.exit(1); }); }
else if (require.main === module) { let bad = 0; const i = process.argv.indexOf("--set"); const S = i > 0 ? +process.argv[i + 1] : 8, C = (n, ok) => { if (!ok) bad++; console.log(`${ok ? "✓" : "✗"} ${n}`); }; (process.argv.includes("--npc") ? Promise.resolve() : auctionWalk(S, C).then(() => shelfRaceWalk(S, C))).then(() => npcCryWalk(S, C)).then(() => npcLotWalk(S, C)).then(() => reopenWalk(S, C)).then(() => bookWalk(S, C)).then(() => unlockWalk(S, C)).then(() => { console.log(bad ? `有 ${bad} 個問題` : "全部都過"); process.exit(bad ? 1 : 0); }, e => { console.error("✗", e.message); process.exit(1); }); }
