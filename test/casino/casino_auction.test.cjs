// 藝術市場第二步：畫的拍賣（11-14）：node test/casino/casino_auction.test.cjs（npm test 也會跑）
// 封閉式第二價、同價先出的得標、只有壹人出價付底價、沒人出價、鎖籌碼和退回、守恆、重複收標不會付兩次、玩家拍自己的畫（底價範圍、溢價上限、手續費、帳號年齡、取消）、畫面不洩漏別人的出價。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const DAY = "2026-11-16", WORK = "2026-W47/r1";
const T0 = Date.UTC(2026, 10, 16, 2, 0, 0); // 11-16 10:00 台灣
const world = (G, n = 3) => {
  const house = G.casHouseFix(G.casHouseNew(), DAY).house, doc = G.casAucDocFix({}), wallets = {}, saves = {};
  for (let i = 1; i <= n; i++) {
    const w = G.casWalletFix(G.casWalletNew(), DAY); w.chips = 50000000; G.casBondFix(w, DAY).born = "2026-01-01";
    wallets["u" + i] = w; saves["u" + i] = {};
  }
  return { G, house, doc, wallets, saves };
};
const sum = W => W.G.casBookTotal(W.G.casBookSnap(Object.values(W.wallets), W.house, 0, null));
const open = (W, tier = 2, date = DAY) => { W.G.casAucOpenHouse(W.doc, [{ id: WORK, date, tier, title: "珍藏的畫" }], DAY, T0, W.house); return sealed(W.doc.open[0]); };
// 上線前就開拍的場（沒有 pub）照舊的封閉式收完；下面到「公開喊價」之前的測試都是測舊場
const sealed = a => { for (const k of ["pub", "ref", "base", "top", "hist", "by"]) delete a[k]; return a; };
const bid = (W, u, amt, now = T0 + 1000) => W.G.casAucBid(W.doc, W.wallets[u], W.saves[u], u, "h~" + WORK, amt, DAY, now);
const settle = (W, now = T0 + 4 * 86400000) => W.G.casAucSettle(W.doc, "h~" + WORK, { house: W.house, wallets: W.wallets, saves: W.saves, day: "2026-11-19", nowMs: now });
const own = (W, u) => W.G.casArtFix(W.saves[u]).own;

T("收標時間：展出那天起 3 天後的台灣 22:00", G => {
  assert.strictEqual(G.casAucCloseAt("2026-11-16"), Date.UTC(2026, 10, 19, 14, 0, 0));
  assert.strictEqual(new Date(G.casAucCloseAt("2026-11-30") + 8 * 3600000).toISOString().slice(0, 16), "2026-12-03T22:00");
});
T("哪些畫開拍：珍藏孤品或標 auction；不重開；收標時間過了不補；還沒展出不開", G => {
  const W = world(G), mk = (id, date, tier, auction) => ({ id, date, tier, title: id, auction });
  const n = G.casAucOpenHouse(W.doc, [mk("a", DAY, 0), mk("b", DAY, 1), mk("c", DAY, 2), mk("d", DAY, 3), mk("e", DAY, 0, true), mk("f", "2026-11-20", 3), mk("g", "2026-11-01", 3)], DAY, T0, W.house);
  assert.strictEqual(n, 3);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(W.doc.open.map(a => a.id))), ["h~c", "h~d", "h~e"]);
  assert.strictEqual(G.casAucOpenHouse(W.doc, [mk("c", DAY, 2)], DAY, T0, W.house), 0, "已經開了不重開");
  const a = W.doc.open[0];
  assert.strictEqual(a.reserve, G.NUM.art.tiers[2].base, "館方底價 ＝ 館方價 × 100%");
  assert.strictEqual(a.seller, null);
});
T("館方的稀有畫不能直接買，只能拍", G => {
  const W = world(G);
  assert.strictEqual(G.casArtBuy(W.wallets.u1, W.house, W.saves.u1, { id: "x", date: DAY, tier: 2, title: "t", auction: true }, DAY).ok, false);
  assert.strictEqual(G.casArtBuy(W.wallets.u1, W.house, W.saves.u1, { id: "x", date: DAY, tier: 0, title: "t", auction: true }, DAY).ok, false);
  assert.strictEqual(G.casArtBuy(W.wallets.u1, W.house, W.saves.u1, { id: "x", date: DAY, tier: 1, title: "t" }, DAY).ok, true);
});
T("出價：不低於底價、只能往上加、鎖籌碼、守恆", G => {
  const W = world(G), a = open(W), t0 = sum(W), R = a.reserve;
  assert.strictEqual(bid(W, "u1", R - 1000).ok, false);
  const r = bid(W, "u1", R + 1000000);
  assert.ok(r.ok, r.reason);
  assert.strictEqual(W.wallets.u1.chips, 50000000 - R - 1000000); assert.strictEqual(W.wallets.u1.auc.hold, R + 1000000);
  assert.strictEqual(bid(W, "u1", R + 1000000).ok, false, "同價不算加");
  assert.strictEqual(bid(W, "u1", R).ok, false, "不能往下");
  assert.ok(bid(W, "u1", R + 3000000).ok);
  assert.strictEqual(W.wallets.u1.chips, 50000000 - R - 3000000, "只多鎖差額");
  assert.strictEqual(sum(W), t0, "鎖住的籌碼還算在全館總和裡");
  assert.strictEqual(bid(W, "u2", 999999999).ok, false, "籌碼不夠");
  assert.strictEqual(bid(W, "u1", R + 5000000, a.closeAt).ok, false, "收標那刻起不能出價");
});
T("出價：帳號太新、沒存檔、已經收藏、收藏架滿、人數滿都擋", G => {
  const W = world(G), a = open(W);
  G.casBondFix(W.wallets.u2, DAY).born = DAY;
  assert.strictEqual(bid(W, "u2", a.reserve).ok, false, "帳號開不到 3 天");
  assert.strictEqual(W.wallets.u2.chips, 50000000);
  const noMode = W.G.casAucBid(W.doc, W.wallets.u1, null, "u1", "h~" + WORK, a.reserve, DAY, T0);
  assert.strictEqual(noMode.ok, false);
  W.saves.u1 = { art: { own: { [WORK]: { tier: 2, date: DAY, d: DAY, paid: 1, title: "t" } } } };
  assert.strictEqual(bid(W, "u1", a.reserve).ok, false, "已經有這幅");
  W.saves.u3 = { art: { own: {} } };
  for (let i = 0; i < G.NUM.art.holdMax; i++) W.saves.u3.art.own["z" + i] = { tier: 0, date: DAY, d: DAY, paid: 1, title: "z" };
  assert.strictEqual(bid(W, "u3", a.reserve).ok, false, "收藏架滿");
  for (let i = 0; i < G.NUM.auction.maxBidders; i++) a.bids["x" + i] = { amt: a.reserve, n: i, at: 0 };
  const V = world(G); const b = open(V);
  for (let i = 0; i < G.NUM.auction.maxBidders; i++) b.bids["x" + i] = { amt: b.reserve, n: i, at: 0 };
  assert.strictEqual(bid(V, "u1", b.reserve).ok, false, "人數滿");
});
T("收標：第二高價、鎖退回、畫給得標的、錢進莊家、守恆", G => {
  const W = world(G), a = open(W), R = a.reserve, t0 = sum(W), h0 = W.house.bankroll;
  bid(W, "u1", R + 5000000); bid(W, "u2", R + 2000000); bid(W, "u3", R + 1000000);
  assert.strictEqual(sum(W), t0);
  const r = settle(W);
  assert.ok(r.ok && r.sold);
  assert.strictEqual(r.winner, "u1"); assert.strictEqual(r.price, R + 2000000, "付第二高的價");
  assert.strictEqual(W.wallets.u1.chips, 50000000 - R - 2000000);
  assert.strictEqual(W.wallets.u2.chips, 50000000); assert.strictEqual(W.wallets.u3.chips, 50000000);
  for (const u of ["u1", "u2", "u3"]) assert.strictEqual(W.wallets[u].auc.hold, 0);
  assert.ok(own(W, "u1")[WORK] && !own(W, "u2")[WORK]);
  assert.strictEqual(own(W, "u1")[WORK].paid, R + 2000000);
  assert.strictEqual(W.house.bankroll, h0 + R + 2000000); assert.strictEqual(W.house.led.flow.artAuction, R + 2000000);
  assert.strictEqual(W.house.art.own[WORK], 1);
  assert.strictEqual(sum(W), t0, "全館總和不變");
  assert.strictEqual(W.doc.open.length, 0); assert.strictEqual(W.doc.done[0].price, R + 2000000);
});
T("收標：同價先出的得標（加價的看最後加到那個價的時間）", G => {
  const W = world(G), a = open(W), R = a.reserve;
  bid(W, "u2", R + 1000000); bid(W, "u1", R + 1000000); bid(W, "u3", R);
  assert.strictEqual(settle(W).winner, "u2");
  const V = world(G), b = open(V);
  bid(V, "u1", b.reserve + 100); bid(V, "u2", b.reserve + 200); bid(V, "u1", b.reserve + 200);
  assert.strictEqual(settle(V).winner, "u2", "u1 後來才加到同價，u2 先");
});
T("收標：只有壹人出價付底價；沒人出價流標；總和不變", G => {
  const W = world(G), a = open(W), t0 = sum(W);
  bid(W, "u1", a.reserve + 9000000);
  const r = settle(W);
  assert.strictEqual(r.price, a.reserve); assert.strictEqual(W.wallets.u1.chips, 50000000 - a.reserve);
  assert.strictEqual(sum(W), t0);
  const V = world(G); open(V); const vb = V.house.bankroll;
  const r2 = settle(V);
  assert.ok(r2.ok && !r2.sold && r2.price === null);
  assert.strictEqual(V.house.bankroll, vb); assert.strictEqual(V.doc.done[0].price, null);
});
T("收標：不能重複收（不會付兩次）", G => {
  const W = world(G), a = open(W);
  bid(W, "u1", a.reserve + 1); bid(W, "u2", a.reserve);
  const r = settle(W), c = W.wallets.u1.chips, hb = W.house.bankroll;
  assert.ok(r.ok);
  assert.strictEqual(settle(W).ok, false);
  assert.strictEqual(W.wallets.u1.chips, c); assert.strictEqual(W.house.bankroll, hb);
});
T("收標：得標的人拿不了畫（已經有了／存檔不見）就換下壹個", G => {
  const W = world(G), a = open(W), R = a.reserve;
  bid(W, "u1", R + 3000000); bid(W, "u2", R + 2000000); bid(W, "u3", R + 1000000);
  W.saves.u1 = { art: { own: { [WORK]: { tier: 2, date: DAY, d: DAY, paid: 1, title: "t" } } } };
  delete W.saves.u2;
  const r = settle(W);
  assert.strictEqual(r.winner, "u3"); assert.strictEqual(r.price, R, "只剩壹個人能拿，付底價");
  assert.strictEqual(W.wallets.u1.chips, 50000000); assert.strictEqual(W.wallets.u2.chips, 50000000);
});
T("鎖對不上的出價不信（不退也不算）", G => {
  const W = world(G), a = open(W);
  a.bids.u3 = { amt: a.reserve + 5, n: 99, at: 0 }; // 文件上有出價但錢包沒鎖
  bid(W, "u1", a.reserve);
  const r = settle(W);
  assert.strictEqual(r.winner, "u1"); assert.strictEqual(W.wallets.u3.chips, 50000000);
});
T("畫面：看不到別人的出價和賣家是誰，只看得到我的、人數", G => {
  const W = world(G), a = open(W);
  bid(W, "u1", a.reserve + 7000000); bid(W, "u2", a.reserve + 1000000);
  const v = JSON.parse(JSON.stringify(W.G.casAucView(W.doc, W.wallets.u2, "u2", DAY, T0 + 5000)));
  assert.strictEqual(v.open.length, 1); assert.strictEqual(v.open[0].mine, a.reserve + 1000000); assert.strictEqual(v.open[0].bidders, 2);
  assert.strictEqual(v.open[0].sellerName, "館方");
  assert.ok(!JSON.stringify(v).includes(String(a.reserve + 7000000)), "別人的出價不能出現");
  assert.strictEqual(v.hold, a.reserve + 1000000);
  settle(W);
  const v2 = JSON.parse(JSON.stringify(W.G.casAucView(W.doc, W.wallets.u2, "u2", "2026-11-19", T0 + 4 * 86400000)));
  assert.strictEqual(v2.open.length, 0); assert.strictEqual(v2.done[0].price, a.reserve + 1000000);
  assert.ok(!("bids" in v2.done[0]) && v2.notes.length === 1);
});

// ---------- 玩家拍自己的畫 ----------
const withPainting = (W, seller = "u1", tier = 1) => { W.saves[seller] = { art: { own: { [WORK]: { tier, date: "2026-11-10", d: "2026-11-10", paid: 2500000, title: "我的畫" } } } }; };
const cur = W => W.G.casAucRange(W.saves.u1.art.own[WORK], WORK, DAY, W.house);
const list = (W, reserve, u = "u1", now = T0) => { const r = W.G.casAucList(W.doc, W.wallets[u], W.saves[u], u, W.house, WORK, reserve, DAY, now); if (r.ok) sealed(W.doc.open.find(a => a.id === r.id)); return r; };
const pbid = (W, id, u, amt) => W.G.casAucBid(W.doc, W.wallets[u], W.saves[u], u, id, amt, DAY, T0 + 1);
const psettle = (W, id) => W.G.casAucSettle(W.doc, id, { house: W.house, wallets: W.wallets, saves: W.saves, day: DAY, nowMs: W.doc.open.find(a => a.id === id).closeAt + 1 });
T("玩家拍賣：底價綁在館方價 0.8～1.5 倍、不超過現價加溢價上限；畫上鎖，不能賣回、不能再拍", G => {
  const W = world(G); withPainting(W);
  const R = cur(W);
  assert.strictEqual(R.lo, Math.ceil(R.cur * 0.8 / 1000) * 1000);
  assert.strictEqual(list(W, R.lo - 1000).ok, false); assert.strictEqual(list(W, R.hi + 1000).ok, false);
  const r = list(W, R.cur);
  assert.ok(r.ok, r.reason);
  assert.strictEqual(W.saves.u1.art.own[WORK].lock, r.id);
  assert.strictEqual(list(W, R.cur).ok, false, "不能重複拍");
  assert.strictEqual(G.casArtSell(W.wallets.u1, W.house, W.saves.u1, WORK, DAY).ok, false, "拍賣中不能賣回館方");
  const a = W.doc.open[0];
  assert.strictEqual(a.seller, "u1"); assert.strictEqual(a.ceil, R.hi);
  assert.strictEqual(pbid(W, r.id, "u1", R.cur).ok, false, "不能對自己的畫出價");
  assert.strictEqual(pbid(W, r.id, "u2", R.hi + 1000).ok, false, "出價有上限");
  assert.strictEqual(a.closeAt, G.casAucCloseAt(DAY));
});
T("玩家拍賣：成交付第二價，賣家拿價錢扣 5%，手續費進博物館資金，畫搬走，守恆", G => {
  const W = world(G); withPainting(W, "u1", 1);
  const R = cur(W), r = list(W, R.cur), t0 = sum(W), b0 = W.house.budget, h0 = W.house.bankroll;
  pbid(W, r.id, "u2", R.cur + 100000); pbid(W, r.id, "u3", R.cur + 50000);
  const s = psettle(W, r.id);
  assert.ok(s.sold); assert.strictEqual(s.winner, "u2"); assert.strictEqual(s.price, R.cur + 50000);
  const fee = Math.floor(s.price * 5 / 100);
  assert.strictEqual(s.fee, fee);
  assert.strictEqual(W.house.budget, b0 + fee); assert.strictEqual(W.house.bankroll, h0, "莊家的錢不動");
  assert.strictEqual(W.wallets.u1.chips, 50000000 + s.price - fee);
  assert.strictEqual(W.wallets.u2.chips, 50000000 - s.price); assert.strictEqual(W.wallets.u3.chips, 50000000);
  assert.ok(!own(W, "u1")[WORK] && own(W, "u2")[WORK]); assert.ok(!own(W, "u2")[WORK].lock);
  assert.strictEqual(sum(W), t0);
  assert.strictEqual(W.house.act.artFee, fee);
});
T("玩家拍賣：只有壹人出價付底價；沒人出價流標、畫解鎖", G => {
  const W = world(G); withPainting(W);
  const R = cur(W), r = list(W, R.lo);
  pbid(W, r.id, "u2", R.hi);
  const s = psettle(W, r.id);
  assert.strictEqual(s.price, R.lo);
  const V = world(G); withPainting(V);
  const r2 = list(V, cur(V).cur), s2 = psettle(V, r2.id);
  assert.ok(s2.ok && !s2.sold);
  assert.ok(V.saves.u1.art.own[WORK] && !V.saves.u1.art.own[WORK].lock, "畫還在、解鎖");
  assert.strictEqual(V.wallets.u1.chips, 50000000);
  assert.strictEqual(G.casArtSell(V.wallets.u1, V.house, V.saves.u1, WORK, DAY).ok, true, "解鎖後可以賣回");
});
T("玩家拍賣：賣家壹天收的溢價 ≤ 200 萬（照上限算價，低過底價就不賣）", G => {
  const W = world(G); withPainting(W, "u1", 3); // 孤品，現價約 1,500 萬
  const R = cur(W), r = list(W, R.hi);
  assert.ok(R.hi - R.cur <= 2000000);
  pbid(W, r.id, "u2", R.hi);
  W.saves.u1.art.prem = { [DAY]: 1500000 }; // 今天已經收了 150 萬溢價
  const s = psettle(W, r.id);
  assert.ok(!s.sold, "剩 50 萬額度，價格撐不到底價 → 流標");
  assert.strictEqual(W.wallets.u2.chips, 50000000);
  const U = world(G); withPainting(U, "u1", 3);
  const R3 = cur(U), r3 = list(U, R3.cur); pbid(U, r3.id, "u2", R3.hi); pbid(U, r3.id, "u3", R3.hi);
  const s3 = psettle(U, r3.id);
  assert.ok(s3.sold && s3.price - R3.cur <= 2000000);
  assert.strictEqual(U.saves.u1.art.prem[DAY], Math.max(0, s3.price - R3.cur));
  withPainting(U, "u1", 3);
  U.saves.u1.art.prem = { [DAY]: 2000000 };
  assert.strictEqual(list(U, R3.cur).ok, false, "今天額度用完不能再開拍");
});
T("玩家拍賣：帳號太新不能拍、沒有這幅不能拍、最多同時 2 幅、取消只有沒人出價才行", G => {
  const W = world(G); withPainting(W);
  G.casBondFix(W.wallets.u1, DAY).born = DAY;
  assert.strictEqual(list(W, cur(W).cur).ok, false);
  G.casBondFix(W.wallets.u1, DAY).born = "2026-01-01";
  assert.strictEqual(W.G.casAucList(W.doc, W.wallets.u1, W.saves.u1, "u1", W.house, "沒有", 1000000, DAY, T0).ok, false);
  W.saves.u1.art.own.b = { tier: 0, date: "2026-11-10", d: DAY, paid: 1000000, title: "b" }; W.saves.u1.art.own.c = { tier: 0, date: "2026-11-10", d: DAY, paid: 1000000, title: "c" };
  const r = list(W, cur(W).cur);
  const r2 = W.G.casAucList(W.doc, W.wallets.u1, W.saves.u1, "u1", W.house, "b", W.G.casAucRange(W.saves.u1.art.own.b, "b", DAY, W.house).cur, DAY, T0);
  assert.ok(r.ok && r2.ok, r2.reason);
  assert.strictEqual(W.G.casAucList(W.doc, W.wallets.u1, W.saves.u1, "u1", W.house, "c", 1000000, DAY, T0).ok, false, "同時最多 2 幅");
  assert.strictEqual(W.G.casAucCancel(W.doc, W.saves.u2, "u2", r.id).ok, false, "別人不能取消");
  pbid(W, r.id, "u2", cur(W).cur);
  assert.strictEqual(W.G.casAucCancel(W.doc, W.saves.u1, "u1", r.id).ok, false, "有人出價就不能取消");
  const c = W.G.casAucCancel(W.doc, W.saves.u1, "u1", r2.id);
  assert.ok(c.ok); assert.ok(!W.saves.u1.art.own.b.lock); assert.strictEqual(W.doc.open.length, 1);
});
T("壞資料：拍賣文件、錢包 auc 補得回來", G => {
  const d = G.casAucDocFix({ open: [null, { id: 1 }, { id: "x", work: "w", closeAt: 5, bids: { a: { amt: -4 }, b: { amt: 9, n: 1 } } }], done: "壞", seq: "abc" });
  assert.strictEqual(d.open.length, 1); assert.deepStrictEqual(JSON.parse(JSON.stringify(Object.keys(d.open[0].bids))), ["b"]); assert.strictEqual(d.seq, 0); assert.deepStrictEqual(JSON.parse(JSON.stringify(d.done)), []);
  const w = { auc: { bids: { a: 5, b: "x", c: -1 }, hold: 999 } };
  G.casAucWallet(w); assert.strictEqual(w.auc.hold, 5);
});
T("守恆：鎖住的籌碼算在錢包那邊（casBookSnap）", G => {
  const w = G.casWalletFix(G.casWalletNew(), DAY), h = G.casHouseFix(G.casHouseNew(), DAY).house, t = () => G.casBookTotal(G.casBookSnap([w], h, 0, null));
  const t0 = t(); w.chips -= 1000; w.auc = { hold: 1000, bids: { x: 1000 } };
  assert.strictEqual(t(), t0);
});

// ---------- 公開喊價（決定 0230） ----------
const openPub = (W, tier = 2) => { W.G.casAucOpenHouse(W.doc, [{ id: WORK, date: DAY, tier, title: "珍藏的畫" }], DAY, T0, W.house); return W.doc.open[0]; };
const cry = (W, u, amt, opt = {}, now = T0 + 1000) => {
  const a = W.doc.open[0], prev = a.top && a.top.u && a.top.u !== u ? W.wallets[a.top.u] : null;
  return W.G.casAucBid(W.doc, W.wallets[u], W.saves[u], u, a.id, amt, DAY, now, { name: "暱稱" + u, pub: true, prevWallet: prev, house: W.house, ...opt });
};
const NPCS = [{ id: "v-a", name: "白先生", budget: { max: 9e8, perDay: 9e8 }, route: { auction: 1 }, likes: [] }];
T("公開喊價：只鎖最高那位，被超過馬上退；至少多 5%；自己最高不能再喊；付自己喊的價；總和不變", G => {
  const W = world(G), a = openPub(W), R = a.reserve, s0 = sum(W);
  assert.strictEqual(cry(W, "u1", R - 1000).ok, false);
  assert.ok(cry(W, "u1", R).ok);
  assert.strictEqual(cry(W, "u1", R * 2).ok, false, "現在最高就是你");
  assert.strictEqual(cry(W, "u2", R).ok, false, "同價先到的算，後面那位沒扣錢");
  assert.strictEqual(W.wallets.u2.chips, 50000000);
  const n = G.casAucNext(a); assert.ok(n >= R * 1.05 && n < R * 1.05 + 1000);
  assert.strictEqual(cry(W, "u2", n - 1000).ok, false);
  const r = cry(W, "u2", n);
  assert.ok(r.ok, r.reason); assert.strictEqual(r.outbid, "u1");
  assert.strictEqual(W.wallets.u1.chips, 50000000); assert.strictEqual(W.wallets.u1.auc.hold, 0); assert.strictEqual(W.wallets.u2.auc.hold, n);
  assert.strictEqual(sum(W), s0);
  const x = settle(W);
  assert.strictEqual(x.winner, "u2"); assert.strictEqual(x.price, n);
  assert.strictEqual(W.wallets.u2.chips, 50000000 - n); assert.ok(own(W, "u2")[WORK]); assert.strictEqual(sum(W), s0);
});
T("公開喊價：最後 5 分鐘有人喊就延後，最多比原本晚 60 分鐘；沒人喊就流標", G => {
  const W = world(G), a = openPub(W), base = a.closeAt;
  cry(W, "u1", a.reserve, {}, base - 3600000); assert.strictEqual(a.closeAt, base);
  let t = base - 60000, who = 2;
  for (let i = 0; i < 20; i++) { const r = cry(W, "u" + who, G.casAucNext(a), {}, t); assert.ok(r.ok, r.reason); who = who === 2 ? 1 : 2; t = a.closeAt - 60000; }
  assert.strictEqual(a.closeAt, base + 60 * 60000);
  const Y = world(G), b = openPub(Y); const x = settle(Y); assert.strictEqual(x.sold, false); assert.strictEqual(Y.house.art.own[WORK], undefined); assert.ok(b);
});
T("公開喊價：畫面看得到現在最高是誰、多少、下一口；舊封閉場照樣看不到別人的", G => {
  const W = world(G), a = openPub(W); cry(W, "u1", a.reserve);
  const v = JSON.parse(JSON.stringify(G.casAucView(W.doc, W.wallets.u2, "u2", DAY, T0 + 5000))).open[0];
  assert.strictEqual(v.top, a.reserve); assert.strictEqual(v.topName, "暱稱u1"); assert.strictEqual(v.mineTop, false); assert.strictEqual(v.next, G.casAucNext(a));
  assert.ok(!JSON.stringify(v).includes('"u1"'), "不給 uid");
});
T("公開喊價：館友拍的畫喊到上限就停，先到的得標", G => {
  const W = world(G); withPainting(W);
  const r = G.casAucList(W.doc, W.wallets.u1, W.saves.u1, "u1", W.house, WORK, cur(W).cur, DAY, T0); assert.ok(r.ok, r.reason);
  const a = W.doc.open[0];
  assert.ok(cry(W, "u2", a.ceil).ok);
  assert.strictEqual(cry(W, "u3", a.ceil).ok, false);
  assert.strictEqual(W.wallets.u3.chips, 50000000);
  assert.strictEqual(G.casAucCancel(W.doc, W.saves.u1, "u1", a.id).ok, false, "有人喊了不能取消");
});
// 館友的畫開一場（底價 8 成），回傳喊價用的東西
const ownLot = (G, secret, npcList = NPCS) => {
  const W = world(G); withPainting(W);
  assert.ok(G.casAucList(W.doc, W.wallets.u1, W.saves.u1, "u1", W.house, WORK, cur(W).lo, DAY, T0).ok);
  const a = W.doc.open[0], t = { npcList, secret, day: DAY, nowMs: a.base - 3600000 };
  return { W, a, t, go: (more = 0) => G.casAucNpcCry(W.doc, a, W.house, { ...t, nowMs: t.nowMs + more }, a.top && a.top.u ? W.wallets[a.top.u] : null) };
};
const knobs = G => { G.NUM.auction.npcDay = 1e12; G.NUM.auction.npcJoinPct = 100; G.NUM.auction.npcSecondPct = 0; };
T("館友的畫：喜歡這個稀有度的旅客也一樣，扣掉手續費拿不到超過上架現價；回傳的金額就是喊的那口、不低於下限比例", G => {
  knobs(G); const C = G.NUM.auction;
  assert.ok(C.npcOwnCapPct * (100 - C.feePct) <= 10000, "上限扣掉手續費超過現價");
  const liker = [{ ...NPCS[0], likes: G.NUM.art.tiers.map(t => t.name) }];
  let n = 0;
  for (const list of [NPCS, liker]) for (let i = 0; i < 60; i++) {
    const L = ownLot(G, "like" + i, list), r = L.go(); if (!r) continue;
    n++; assert.strictEqual(r.amt, L.a.top.amt);
    assert.ok(r.amt * (100 - C.feePct) <= L.a.ref * 100, "扣掉手續費超過上架現價");
    assert.ok(r.amt >= L.a.ref * C.npcOwnLoPct / 100 * (1 - C.npcLikePct / 100) - C.unit, "喊太低 " + r.amt);
  }
  assert.ok(n > 40, String(n));
});
T("館友的畫：館友先喊了底價，旅客第一口照樣喊心裡的價；第二位旅客才照平常加", G => {
  knobs(G); G.NUM.auction.npcSecondPct = 100;
  const two = NPCS.concat([{ ...NPCS[0], id: "v-b", name: "黑先生" }]);
  let n = 0, second = 0;
  for (let i = 0; i < 400 && (n < 20 || second < 3); i++) {
    const L = ownLot(G, "first" + i, two), plan = G.casAucNpcPlan(L.a, L.W.house, L.t).sort((x, y) => x.from - y.from);
    if (plan.length < 2 || plan[1].from - plan[0].from < G.NUM.auction.npcGapMin * 60000) continue;
    L.t.nowMs = plan[0].from;
    assert.ok(cry(L.W, "u2", L.a.reserve, {}, L.t.nowMs - 60000).ok);
    const next = G.casAucNext(L.a), r = L.go(); if (!r) continue;
    n++; assert.strictEqual(r.amt, Math.max(next, Math.min(plan[0].limit, L.a.ceil)));
    const next2 = G.casAucNext(L.a), r2 = L.go(plan[1].from - plan[0].from);
    if (r2) { second++; assert.strictEqual(r2.amt, next2, "第二位旅客沒照平常加"); }
  }
  assert.ok(n >= 20 && second >= 3, n + " " + second);
});
T("館友的畫：額度只夠一部分就喊付得起的；連下一口都不夠才不喊", G => {
  knobs(G);
  let done = 0;
  for (let i = 0; i < 40 && done < 5; i++) {
    const L = ownLot(G, "budget" + i), next = G.casAucNext(L.a), p = G.casAucNpcPlan(L.a, L.W.house, L.t)[0];
    if (!p || p.limit < next + 4 * G.NUM.auction.unit) continue;
    done++;
    const room = next + 2 * G.NUM.auction.unit, of = v => [{ ...NPCS[0], budget: { max: 9e8, perDay: v } }];
    G.NUM.auction.npcDay = next - 1; assert.strictEqual(L.go(), null, "連下一口都不夠還喊");
    G.NUM.auction.npcDay = room; const r = L.go(); assert.ok(r, "付得起下一口卻不喊"); assert.strictEqual(r.amt, room); assert.strictEqual(L.a.top.amt, room);
  }
  assert.ok(done > 0);
});
T("「不低於賣回」的底價：扣手續費後不少於賣回，再低壹個單位就少於；夾在範圍裡", G => {
  const fee = G.NUM.auction.feePct, unit = G.NUM.auction.unit, net = r => r - Math.floor(r * fee / 100);
  for (const back of [1, 999, 406800, 361600, 9999999]) { const r = G.casAucBackReserve(back, 0, 1e12); assert.ok(net(r) >= back && r % unit === 0, back + " " + r); assert.ok(net(r - unit) < back, "不是最低 " + back); }
  assert.strictEqual(G.casAucBackReserve(100, 5000, 9000), 5000); assert.strictEqual(G.casAucBackReserve(1e9, 5000, 9000), 9000);
});
T("收標的現價跟上架用同一個價：同一天兩幅，記到的溢價剛好停在上限", G => {
  const W = world(G), C = G.NUM.auction, W2 = WORK + "-2"; withPainting(W, "u1", 3);
  W.saves.u1.art.own[W2] = { ...W.saves.u1.art.own[WORK] };
  const real = G.casArtPrice(W.saves.u1.art.own[WORK], WORK, DAY, W.house);
  G.casArtHouse(W.house); W.house.art.freeze = { from: DAY, until: "2026-12-31", cache: { [WORK]: Math.round(real * 1.5), [W2]: Math.round(real * 1.5) } };
  [[WORK, "u2"], [W2, "u3"]].forEach(([id, u]) => {
    const r = G.casAucList(W.doc, W.wallets.u1, W.saves.u1, "u1", W.house, id, G.casAucRange(W.saves.u1.art.own[id], id, DAY, W.house).lo, DAY, T0); assert.ok(r.ok, r.reason);
    const x = W.doc.open.find(y => y.id === r.id), b = G.casAucBid(W.doc, W.wallets[u], W.saves[u], u, r.id, x.ceil, DAY, T0 + 1000, { pub: true, house: W.house }); assert.ok(b.ok, b.reason);
  });
  for (const id of W.doc.open.map(x => x.id)) assert.ok(G.casAucSettle(W.doc, id, { house: W.house, wallets: W.wallets, saves: W.saves, day: "2026-11-19", nowMs: T0 + 4 * 86400000 }).sold);
  assert.strictEqual(W.saves.u1.art.prem["2026-11-19"], C.premiumDay);
});
T("上架的現價跟賣回館方用同一個價", G => {
  const W = world(G); withPainting(W);
  assert.strictEqual(cur(W).cur, G.casArtSellBase(W.saves.u1.art.own[WORK], WORK, DAY, W.house));
});
T("公開喊價：旅客當場回喊、只到自己的上限，被他超過的館友退錢；館友的畫他最多出現價的 105%", G => {
  G.NUM.auction.npcDay = 1e9;
  const W = world(G), a = openPub(W), ctx = { npcList: NPCS, secret: "s" };
  const limit = G.casAucNpcPlan(a, W.house, ctx)[0];
  if (!limit) return;
  const s0 = sum(W), t = limit.from + 1;
  const r = cry(W, "u1", a.reserve, ctx, t);
  assert.ok(r.ok, r.reason);
  if (a.top.npc) { assert.strictEqual(W.wallets.u1.chips, 50000000); assert.ok(r.lines[0].includes("白先生")); }
  assert.strictEqual(sum(W), s0);
  // 喊過上限就不回了
  assert.ok(cry(W, "u1", Math.max(G.casAucNext(a), limit.limit), ctx, t).ok);
  assert.strictEqual(a.top.u, "u1");
  const Y = world(G); withPainting(Y);
  G.casAucList(Y.doc, Y.wallets.u1, Y.saves.u1, "u1", Y.house, WORK, cur(Y).cur, DAY, T0);
  for (let i = 0; i < 40; i++) for (const p of G.casAucNpcPlan(Y.doc.open[0], Y.house, { npcList: NPCS, secret: "s" + i })) assert.ok(p.limit <= Y.doc.open[0].ref * G.NUM.auction.npcOwnCapPct / 100);
});
T("公開喊價：旅客對旅客要隔一陣子；架子滿了的領先者不收畫、退錢", G => {
  G.NUM.auction.npcDay = 1e12; G.NUM.auction.npcJoinPct = 100; G.NUM.auction.npcSecondPct = 100; G.NUM.auction.npcLikePct = -20;
  const two = NPCS.concat([{ ...NPCS[0], id: "v-b", name: "黑先生" }]), W = world(G), a = openPub(W), ctx = { npcList: two, secret: "g", day: DAY }, late = a.base - 3600000 * 10;
  assert.ok(G.casAucNpcCry(W.doc, a, W.house, { ...ctx, nowMs: late }, null));
  assert.strictEqual(G.casAucNpcCry(W.doc, a, W.house, { ...ctx, nowMs: late + 60000 }, null), null);
  assert.ok(G.casAucNpcCry(W.doc, a, W.house, { ...ctx, nowMs: late + 61 * 60000 }, null));
  const Y = world(G), b = openPub(Y); cry(Y, "u1", b.reserve);
  Y.saves.u1.art = { own: {} }; for (let i = 0; i < G.NUM.art.holdMax; i++) Y.saves.u1.art.own["x" + i] = { tier: 0, date: DAY, paid: 1 };
  const s0 = sum(Y), x = settle(Y); assert.strictEqual(x.sold, false); assert.strictEqual(Y.wallets.u1.chips, 50000000); assert.strictEqual(sum(Y), s0);
});
T("公開喊價：沒有館友喊，旅客到了自己喊底價，收標莊家收到錢、畫離開館方", G => {
  let done = 0;
  const day = G.NUM.auction.npcDay; { const W = world(G), a = openPub(W); G.NUM.auction.npcDay = a.reserve - 1; const p = G.casAucNpcPlan(a, W.house, { npcList: NPCS, secret: "s" })[0]; if (p) assert.strictEqual(G.casAucNpcCry(W.doc, a, W.house, { npcList: NPCS, secret: "s", day: DAY, nowMs: p.from }, null), null, "超過旅客一天總額不喊"); }
  G.NUM.auction.npcDay = 1e9;
  for (let i = 0; i < 30 && !done; i++) {
    const W = world(G), a = openPub(W), p = G.casAucNpcPlan(a, W.house, { npcList: NPCS, secret: "k" + i })[0];
    if (!p) continue;
    const s0 = sum(W);
    assert.strictEqual(G.casAucNpcCry(W.doc, a, W.house, { npcList: NPCS, secret: "k" + i, nowMs: p.from - 1 }, null), null, "還沒到");
    assert.ok(G.casAucNpcCry(W.doc, a, W.house, { npcList: NPCS, secret: "k" + i, day: DAY, nowMs: p.from }, null));
    assert.strictEqual(a.top.amt, a.reserve);
    const x = G.casAucSettle(W.doc, a.id, { house: W.house, wallets: W.wallets, saves: W.saves, day: "2026-11-19", nowMs: a.closeAt + 1 });
    assert.strictEqual(x.npcId, "v-a"); assert.strictEqual(x.price, a.reserve); assert.strictEqual(sum(W), s0); done = 1;
  }
  G.NUM.auction.npcDay = day;
  assert.ok(done);
});

T("公開喊價：說明有寫數字；旅客回喊時照樣說收標延到幾點，每位旅客用自己那句", G => {
  const C = G.NUM.auction, rule = G.casAucCryRule(); assert.ok([C.stepPct + "%", C.snipeMin + " 分鐘", C.snipeMaxMin + " 分鐘", "馬上退"].every(x => rule.includes(x)) && !/[{}]/.test(rule), rule);
  C.npcDay = 1e12; C.npcJoinPct = 100; C.npcLikePct = -20; // 旅客出得起第二口才會回喊
  const seen = new Set();
  for (const id of ["v-a", "v-b", "v-c", "v-d", "v-e", "v-f"]) for (let k = 0; k < 20; k++) {
    const W = world(G), a = openPub(W), who = [{ ...NPCS[0], id }], base = a.closeAt, r = cry(W, "u1", a.reserve, { npcList: who, secret: "z" + k }, base - 60000);
    assert.ok(r.ok, r.reason); if (!r.countered) { assert.strictEqual(a.top.u, "u1"); continue; }
    assert.ok(a.top.npc === id && r.lines[0].includes("白先生") && r.lines[0].includes("退回來了") && !/[{}]/.test(r.lines.join("")), r.lines[0]);
    assert.ok(r.lines.length === 2 && r.lines[1].includes("收標延到"), "延後那句不能不見"); assert.strictEqual(W.wallets.u1.chips, 50000000); seen.add(r.lines[0]); break;
  }
  assert.ok(seen.size >= 2, "不是每位都同一句");
});
T("公開喊價：喊得最高卻沒拿到，要說原因；賣家的溢價到上限，少付的退回來", G => {
  const Y = world(G), b = openPub(Y); cry(Y, "u1", b.reserve);
  Y.saves.u1.art = { own: {} }; for (let i = 0; i < G.NUM.art.holdMax; i++) Y.saves.u1.art.own["x" + i] = { tier: 0, date: DAY, paid: 1 };
  assert.ok(settle(Y).notes.u1.join("").includes("收藏架放滿了"));
  const sell = used => { const W = world(G); withPainting(W); const c = cur(W).cur, r = G.casAucList(W.doc, W.wallets.u1, W.saves.u1, "u1", W.house, WORK, c, DAY, T0); assert.ok(r.ok, r.reason);
    const a = W.doc.open[0], amt = a.ceil; assert.ok(cry(W, "u2", amt).ok); W.saves.u1.art.prem = { "2026-11-19": used }; const s0 = sum(W), x = G.casAucSettle(W.doc, a.id, { house: W.house, wallets: W.wallets, saves: W.saves, day: "2026-11-19", nowMs: T0 + 4 * 86400000 }); assert.strictEqual(sum(W), s0); return { W, x, amt }; };
  const full = sell(G.NUM.auction.premiumDay); assert.ok(full.x.sold && full.x.price < full.amt, "照上限收"); assert.strictEqual(full.W.wallets.u2.chips, 50000000 - full.x.price); assert.ok(full.x.notes.u2.join("").includes("少付 " + G.casNum(full.amt - full.x.price)));
  const none = sell(0); if (none.x.price === none.amt) assert.ok(!none.x.notes.u2.join("").includes("少付"));
});

T("公開喊價上線前就開拍的場：照舊規則收完，誰出多少一個字都不公開；同一份文件裡新開的場是公開喊價", G => {
  const W = world(G), R = 6000000, close = T0 + 86400000;
  // 改版前存下來的樣子（沒有 pub、top、hist…），兩個人各鎖了錢
  W.doc = G.casAucDocFix(JSON.parse(JSON.stringify({ v: 1, seq: 7, done: [{ id: "h~old", kind: "house", work: "old", title: "以前收的", tier: 2, price: 6100000, closedAt: T0 - 1 }], open: [{ id: "h~" + WORK, kind: "house", work: WORK, title: "舊場", tier: 2, date: DAY, seller: null, reserve: R, ceil: 0, opens: DAY, closeAt: close, bids: { u1: { amt: 8123000, n: 6, at: T0 - 9 }, u2: { amt: 7045000, n: 7, at: T0 - 5 } } }] })));
  for (const [u, n] of [["u1", 8123000], ["u2", 7045000]]) { W.wallets[u].chips -= n; W.wallets[u].auc = { hold: n, bids: { ["h~" + WORK]: n } }; }
  const s0 = sum(W);
  assert.strictEqual(G.casAucOpenHouse(W.doc, [{ id: WORK, date: DAY, tier: 2, title: "舊場" }, { id: "new", date: DAY, tier: 2, title: "新場" }], DAY, T0, W.house), 1, "舊場不會重開");
  const see = u => JSON.parse(JSON.stringify(G.casAucView(W.doc, W.wallets[u], u, DAY, T0 + 1))), v3 = see("u3"), old3 = v3.open.find(x => x.id === "h~" + WORK);
  assert.ok(!old3.pub && !("top" in old3) && !("topName" in old3) && !("cries" in old3) && old3.bidders === 2 && old3.mine === null);
  assert.ok(!/8123000|7045000/.test(JSON.stringify(v3)), "沒出價的人看不到金額"); assert.ok(!/8123000/.test(JSON.stringify(see("u2"))), "低的那位看不到高的");
  assert.strictEqual(v3.open.find(x => x.id === "h~new").pub, true); assert.strictEqual(v3.done[0].buyerName, "館友");
  assert.strictEqual(G.casAucNpcCry(W.doc, W.doc.open[0], W.house, { npcList: NPCS, secret: "s", nowMs: close - 1 }, W.wallets.u1), null, "旅客不會去舊場喊");
  const low = G.casAucBid(W.doc, W.wallets.u2, W.saves.u2, "u2", "h~" + WORK, 7100000, DAY, T0 + 2, { name: "乙", prevWallet: null, house: W.house });
  assert.ok(low.ok, low.reason); assert.ok(!/8123000|812/.test(JSON.stringify(low)), "加價的回覆也不洩漏"); assert.strictEqual(W.wallets.u1.auc.hold, 8123000, "舊場不會退別人的鎖");
  const r = settle(W, close + 1);
  assert.strictEqual(r.winner, "u1"); assert.strictEqual(r.price, 7100000, "付第二高的價"); assert.strictEqual(sum(W), s0);
  assert.strictEqual(W.wallets.u2.chips, 50000000); assert.strictEqual(see("u3").done[0].buyerName, "館友", "舊場的得標人照舊不寫名字");
});
T("公開喊價：之前誰喊過（新的在前、最多留幾筆、標出我的、不給 uid）；賣家寫暱稱", G => {
  const W = world(G); withPainting(W);
  const r = G.casAucList(W.doc, W.wallets.u1, W.saves.u1, "u1", W.house, WORK, cur(W).lo, DAY, T0, "賣畫的人"); assert.ok(r.ok, r.reason);
  const a = W.doc.open[0]; let n = 0;
  while (a.top === null || a.top.amt < a.ceil) { const u = n % 2 ? "u3" : "u2", x = cry(W, u, G.casAucNext(a)); assert.ok(x.ok, x.reason); n++; }
  W.doc = G.casAucDocFix(JSON.parse(JSON.stringify(W.doc))); // 存進去再讀出來
  const raw = JSON.stringify(G.casAucView(W.doc, W.wallets.u2, "u2", DAY, T0 + 5000)), v = JSON.parse(raw).open[0];
  assert.strictEqual(v.sellerName, "賣畫的人"); assert.strictEqual(v.full, true); assert.strictEqual(v.top, a.ceil);
  assert.strictEqual(v.cries.length, Math.min(n, G.NUM.auction.histKeep)); assert.strictEqual(v.cries[0].amt, v.top); assert.ok(v.cries[0].amt > v.cries[1].amt);
  assert.ok(v.cries.every(x => x.mine === (x.name === "暱稱u2"))); assert.ok(!/"u[123]"/.test(raw), "不給 uid");
  psettle(W, a.id); const d = JSON.parse(JSON.stringify(G.casAucView(W.doc, W.wallets.u3, "u3", DAY, T0 + 9e8))).done[0];
  assert.strictEqual(d.sellerName, "賣畫的人"); assert.ok(/^暱稱u[23]$/.test(d.buyerName));
});
T("公開喊價：兩個人看著同一個畫面喊同一口，只有先到的算，後到的不扣錢、告訴他現在至少要多少", G => {
  const W = world(G), a = openPub(W); cry(W, "u3", a.reserve);
  const s0 = sum(W), same = G.casAucNext(a), first = cry(W, "u1", same), late = cry(W, "u2", same);
  assert.ok(first.ok); assert.strictEqual(late.ok, false); assert.ok(late.reason.includes(G.casNum(G.casAucNext(a))), late.reason);
  assert.strictEqual(W.wallets.u2.chips, 50000000); assert.strictEqual(G.casAucWallet(W.wallets.u2).hold, 0); assert.strictEqual(a.top.u, "u1"); assert.strictEqual(a.hist.length, 2); assert.strictEqual(sum(W), s0);
});
T("公開喊價：兩個帳號互相抬價給旅客接手，拿回的錢永遠比架上買的價少；旅客不看上次成交價", G => {
  G.NUM.auction.npcDay = 1e12; G.NUM.auction.npcJoinPct = 100; G.NUM.auction.npcSecondPct = 100;
  let sold = 0;
  for (let i = 0; i < 60; i++) for (const times of [0, 1, 3, 99]) {
    const W = world(G, 2); withPainting(W); const t = { npcList: NPCS, secret: "pump" + i, day: DAY };
    const r = G.casAucList(W.doc, W.wallets.u1, W.saves.u1, "u1", W.house, WORK, cur(W).lo, DAY, T0); assert.ok(r.ok, r.reason);
    const a = W.doc.open[0], c0 = W.wallets.u1.chips + W.wallets.u2.chips, s0 = sum(W); let now = a.base - 3600000 * 20;
    const plan = JSON.stringify(G.casAucNpcPlan(a, W.house, t)); W.saves.u1.art.own[WORK].paid = 99000000; W.house.art.paid = 99000000; assert.strictEqual(JSON.stringify(G.casAucNpcPlan(a, W.house, t)), plan, "上次付多少不影響旅客");
    assert.strictEqual(G.casAucNpcMay(a, { ...t, nowMs: now }), JSON.parse(plan).length > 0);
    G.casAucNpcCry(W.doc, a, W.house, { ...t, nowMs: now }, null);
    for (let k = 0; k < times && a.top && a.top.npc && a.top.amt < a.ceil; k++) assert.ok(cry(W, "u2", G.casAucNext(a), t, now += 60000).ok);
    psettle(W, a.id);
    const still = own(W, "u1")[WORK] || own(W, "u2")[WORK], got = W.wallets.u1.chips + W.wallets.u2.chips - c0;
    if (!still) { sold++; assert.ok(got <= a.ref, `旅客付的扣掉手續費 ${got}，不能超過上架時現價 ${a.ref}`); } else assert.ok(got <= 0, "畫還在自己人手上：只會少掉手續費");
    assert.strictEqual(sum(W), s0);
  }
  assert.ok(sold > 20, "真的有賣給旅客過 " + sold);
});
T("公開喊價：被超過的那句話，畫名有怪字也對；旅客馬上回喊時寫的是旅客", G => {
  const W = world(G), a = openPub(W); a.title = "$& 夜"; cry(W, "u1", a.reserve); const r = cry(W, "u2", G.casAucNext(a));
  assert.ok(r.outbidLine.startsWith("「$& 夜」暱稱u2喊到"), r.outbidLine); assert.strictEqual(r.outbidLine, G.casAucOutLine(a));
});

// ---------- 旅客的預算、煞車、拿出來拍（決定 0229） ----------
const COL = (id, unit = "g-arts", o) => ({ id, name: "收藏家" + id, job: { unit }, budget: { tier: "collector", max: 1800000, perDay: 2400000 }, route: { auction: 1 }, likes: ["珍藏"], ...o });
const bigWorld = G => { const W = world(G); W.house.world = 100000000000; G.wuFix(W.house); G.whFix(W.house); W.book = G.casArtBookFix(null); G.NUM.art.walkSd = 0; G.NUM.art.hoaxPct = 0; G.NUM.auction.npcJoinPct = 100; G.NUM.auction.npcSecondPct = 0; return W; };
const npcCry = (W, a, list, o = {}) => { const ctx = { npcList: list, secret: "s", day: DAY, book: W.book, ...o }, p = W.G.casAucNpcPlan(a, W.house, ctx)[0]; return p ? W.G.casAucNpcCry(W.doc, a, W.house, { ...ctx, nowMs: Math.max(p.from, a.base - 3600000) }, a.top && a.top.u ? W.wallets[a.top.u] : null) : null; };
T("旅客預算：收藏家喊得起珍藏（單筆、每天都放大），其他人照自己的上限", G => {
  const W = bigWorld(G), a = openPub(W); assert.ok(a.reserve > 5000000);
  assert.ok(G.NUM.auction.npcDay >= G.NUM.art.npcCollectorMax);
  assert.ok(npcCry(W, a, [COL("v-c")]), "收藏家"); assert.strictEqual(a.top.amt, a.reserve);
  const Y = bigWorld(G), b = openPub(Y); assert.strictEqual(npcCry(Y, b, [COL("v-m", "g-arts", { budget: { tier: "comfortable", max: 900000, perDay: 1200000 } })]), null);
  for (let i = 0; i < 40; i++) for (const p of G.casAucNpcPlan(b, Y.house, { npcList: [COL("v-c")], secret: "x" + i })) assert.ok(p.limit <= G.NUM.art.npcCollectorMax);
});
T("旅客煞車：已知世界吃緊、集團缺錢、今年花太多、手上滿了、集團別場還領先著，都不喊", G => {
  const run = f => { const W = bigWorld(G), a = openPub(W); f(W, a); return !!npcCry(W, a, [COL("v-c"), COL("v-d", "g-arts", { route: { auction: 0 } })]); };
  assert.strictEqual(run(() => {}), true);
  assert.strictEqual(run(W => { W.house.world = 1000; }), false);
  assert.strictEqual(run(W => { G.whFix(W.house).st["g-arts"].s = "cut"; }), false);
  assert.strictEqual(run(W => { G.casArtNpcState(W.house, DAY).units["g-arts"] = G.wuHave(W.house, "g-arts"); }), false);
  assert.strictEqual(run(W => { for (let i = 0; i < G.NUM.art.npcHoldMax; i++) W.book.works["h" + i] = { npcId: "v-c" }; }), false);
  const owe = amt => W => { W.doc.open.push({ id: "h~other", kind: "house", work: "other", bids: {}, pub: true, ref: 1, reserve: 1, ceil: 0, base: W.doc.open[0].base + 86400000, closeAt: W.doc.open[0].base + 86400000, top: { npc: "v-d", name: "同集團", amt, at: 1 }, hist: [] }); };
  assert.strictEqual(run(owe(1)), true); assert.strictEqual(run(W => owe(G.wuHave(W.house, "g-arts"))(W)), false);
});
T("旅客得標：錢從他的錢包和集團出，記進集團今年花的；跟館方買、跟館友買都守恆", G => {
  const W = bigWorld(G), a = openPub(W), s0 = sum(W), u0 = G.wuHave(W.house, "g-arts"), list = [COL("v-c")];
  assert.ok(npcCry(W, a, list));
  const x = G.casAucSettle(W.doc, a.id, { house: W.house, wallets: W.wallets, saves: W.saves, day: DAY, nowMs: a.closeAt + 1, npcList: list, book: W.book });
  assert.strictEqual(x.npcId, "v-c"); assert.strictEqual(sum(W), s0); assert.strictEqual(G.casArtNpcState(W.house, DAY).units["g-arts"], x.price); assert.ok(Math.abs(u0 - G.wuHave(W.house, "g-arts") - x.price) <= 2);
  const Y = bigWorld(G); withPainting(Y); Y.house.art = { own: { [WORK]: 1 }, paid: 2500000 }; G.NUM.auction.npcLikePct = -20;
  assert.ok(G.casAucList(Y.doc, Y.wallets.u1, Y.saves.u1, "u1", Y.house, WORK, cur(Y).lo, DAY, T0).ok);
  const b = Y.doc.open[0], s1 = sum(Y), v0 = G.wuHave(Y.house, "g-arts"), c0 = Y.wallets.u1.chips, p0 = Y.house.budget || 0, li2 = [COL("v-c", "g-arts", { likes: [] })];
  assert.ok(npcCry(Y, b, li2));
  const y = G.casAucSettle(Y.doc, b.id, { house: Y.house, wallets: Y.wallets, saves: Y.saves, day: DAY, nowMs: b.closeAt + 1, npcList: li2, book: Y.book });
  assert.strictEqual(y.npcId, "v-c"); assert.strictEqual(sum(Y), s1); assert.strictEqual(Y.wallets.u1.chips - c0, y.price - y.fee); assert.strictEqual(Y.house.budget - p0, y.fee); assert.ok(Math.abs(v0 - G.wuHave(Y.house, "g-arts") - y.price) <= 2);
});
// 旅客手上有 WORK，拿滿兩週，開一場
const npcLot = (G, tier = 1) => {
  const W = bigWorld(G), got = new Date(Date.parse(DAY) - G.NUM.art.npcHoldDays * 864e5).toISOString().slice(0, 10);
  W.list = [COL("v-c")]; W.works = [{ id: WORK, date: "2026-10-20", tier, title: "旅客的畫" }];
  G.casArtBookAdd(W.book, WORK, { day: got, how: "npc", name: "收藏家v-c", npcId: "v-c", amt: 2500000 });
  W.open = (day = DAY, t = T0) => G.casAucOpenNpc(W.doc, W.house, W.book, W.works, day, t, W.list);
  W.settle = (a, day = DAY) => G.casAucSettle(W.doc, a.id, { house: W.house, wallets: W.wallets, saves: W.saves, day, nowMs: a.closeAt + 1, npcList: W.list, secret: "s", book: W.book });
  return W;
};
T("旅客拿出來拍：一天只開一次，底價是當天館方價；文件存讀不變；賣的人自己不喊、不能取消；畫面寫是誰的，不給代號", G => {
  const W = npcLot(G); assert.strictEqual(W.open(), 1); assert.strictEqual(W.open(), 0);
  W.doc = G.casAucDocFix(JSON.parse(JSON.stringify(W.doc))); assert.strictEqual(W.open(), 0, "存讀以後還記得今天開過");
  const a = W.doc.open[0]; assert.strictEqual(a.kind, "npc"); assert.strictEqual(a.npc, "v-c"); assert.strictEqual(a.reserve, G.casArtPrice(W.works[0], WORK, DAY, W.house)); assert.strictEqual(a.closeAt, G.casAucCloseAt(DAY));
  for (let i = 0; i < 20; i++) assert.strictEqual(G.casAucNpcPlan(a, W.house, { npcList: [COL("v-c")], secret: "n" + i }).length, 0);
  assert.strictEqual(G.casAucCancel(W.doc, { art: { own: {} } }, "u1", a.id).ok, false);
  const v = G.casAucView(W.doc, W.wallets.u1, "u1", DAY, T0).open[0]; assert.strictEqual(v.kind, "npc"); assert.ok(v.sellerName.includes("收藏家v-c")); assert.ok(!JSON.stringify(v).includes('"v-c"')); assert.strictEqual(v.canCancel, false);
});
T("旅客改名：拍賣頁的賣家和最高喊價照名單現在的名字寫", G => {
  const W = npcLot(G); W.open(); const a = W.doc.open[0], n = G.NPC_PEOPLE[0];
  a.npc = n.id; a.by = "舊名字"; a.top = { npc: n.id, name: "舊名字", amt: a.reserve, at: T0 }; a.hist = [a.top];
  const v = G.casAucView(W.doc, W.wallets.u1, "u1", DAY, T0).open[0];
  for (const s of [v.sellerName, v.topName, v.cries[0].name]) { assert.ok(s.includes(n.name), s); assert.ok(!s.includes("舊名字"), s); }
});
T("旅客拿出來拍：館友喊到就買走，付自己喊的價，5% 進博物館、其餘回他的集團；名冊換人、份數加一、總和不變", G => {
  const W = npcLot(G); W.open(); const a = W.doc.open[0], s0 = sum(W), u0 = G.wuHave(W.house, "g-arts"), b0 = W.house.budget || 0, k0 = W.house.bankroll;
  G.casArtNpcState(W.house, DAY).units["g-arts"] = 9000000;
  assert.strictEqual(cry(W, "u1", a.reserve - 1000).ok, false);
  assert.ok(cry(W, "u1", a.reserve).ok); assert.ok(cry(W, "u2", G.casAucNext(a)).ok); const amt = a.top.amt; assert.strictEqual(W.wallets.u1.chips, 50000000);
  const r = W.settle(a), fee = Math.floor(amt * G.NUM.auction.feePct / 100);
  assert.strictEqual(r.winner, "u2"); assert.strictEqual(r.price, amt); assert.strictEqual(r.fee, fee); assert.strictEqual(sum(W), s0);
  assert.strictEqual(W.wallets.u2.chips, 50000000 - amt); assert.strictEqual(G.casAucWallet(W.wallets.u2).hold, 0); assert.strictEqual(W.house.budget - b0, fee); assert.strictEqual(W.house.bankroll, k0, "莊家沒有多收");
  assert.ok(Math.abs(G.wuHave(W.house, "g-arts") - u0 - (amt - fee)) <= 2); assert.strictEqual(G.casArtNpcState(W.house, DAY).units["g-arts"], 9000000 - (amt - fee));
  assert.strictEqual(own(W, "u2")[WORK].paid, amt); assert.strictEqual(W.house.art.own[WORK], 1);
  const w = W.book.works[WORK]; assert.ok(!w.npcId && !w.sale); assert.deepStrictEqual(Object.keys(w.own), ["u2"]); assert.strictEqual(w.h[w.h.length - 1].how, "auction");
  const d = G.casAucView(W.doc, W.wallets.u1, "u1", DAY, T0).done[0]; assert.strictEqual(d.kind, "npc"); assert.strictEqual(d.price, amt); assert.ok(d.sellerName.includes("收藏家v-c"));
  assert.strictEqual(G.casAucSettle(W.doc, a.id, { house: W.house, wallets: W.wallets, saves: W.saves, day: DAY, nowMs: a.closeAt + 2, book: W.book }).ok, false, "不會收兩次"); assert.strictEqual(sum(W), s0);
});
T("旅客拿出來拍：流標隔兩週再拿，第二次流標捐回館裡；都沒有錢進出", G => {
  const W = npcLot(G), add = n => new Date(Date.parse(DAY) + n * 864e5).toISOString().slice(0, 10); W.open(); const s0 = sum(W);
  assert.strictEqual(W.settle(W.doc.open[0]).sold, false); assert.ok(!W.doc.done[0].back); assert.strictEqual(W.book.works[WORK].npcId, "v-c");
  assert.strictEqual(W.open(add(1), T0 + 864e5), 0); const d = add(G.NUM.art.npcRelistDays);
  assert.strictEqual(W.open(d, Date.parse(d)), 1); assert.strictEqual(W.settle(W.doc.open[0], d).sold, false);
  assert.ok(!W.book.works[WORK].npcId); assert.strictEqual(sum(W), s0);
  W.doc = G.casAucDocFix(JSON.parse(JSON.stringify(W.doc))); assert.strictEqual(G.casAucView(W.doc, W.wallets.u1, "u1", d, Date.parse(d)).done[0].back, true);
});
T("旅客拿出來拍：領先的人架子滿了、鎖對不上、沒給名冊，都算流標，錢退回去", G => {
  for (const how of ["full", "lock", "nobook"]) {
    const W = npcLot(G); W.open(); const a = W.doc.open[0]; assert.ok(cry(W, "u1", a.reserve).ok);
    if (how === "full") { W.saves.u1.art = { own: {} }; for (let i = 0; i < G.NUM.art.holdMax; i++) W.saves.u1.art.own["x" + i] = { tier: 0, date: DAY, paid: 1 }; }
    if (how === "lock") a.top.amt += 1000;
    if (how === "nobook") W.book = null;
    const s0 = sum(W), r = W.settle(a); assert.strictEqual(r.sold, false, how); assert.strictEqual(W.wallets.u1.chips, 50000000, how); assert.strictEqual(sum(W), s0, how); assert.ok(!own(W, "u1")[WORK], how);
    if (W.book) assert.strictEqual(W.book.works[WORK].npcId, "v-c");
  }
});
T("旅客拿出來拍，別的旅客也能買：照存款和集團付、抽 5%、其餘照當初出錢的比例還賣家和他的集團；名冊換人、重新算天數；總和不變", G => {
  for (const sameUnit of [false, true]) {
    const W = npcLot(G), buyer = COL("v-b", sameUnit ? "g-arts" : "g-daily", { likes: [] }); G.NUM.auction.npcJoinPct = 1000; G.NUM.auction.npcSecondPct = 0;
    W.list = [COL("v-c"), buyer]; G.whFix(W.house); for (const u of Object.keys(W.house.wh.st)) W.house.wh.st[u] = { s: "normal", low: 0 };
    W.book.works[WORK].pw = W.book.works[WORK].paid / 4; W.book.works[WORK].unsold = 1;
    assert.strictEqual(W.open(), 1); const a = W.doc.open[0];
    let r = null; for (let i = 0; i < 50 && !r; i++) r = G.casAucNpcCry(W.doc, a, W.house, { npcList: W.list, secret: "k" + i, book: W.book, day: DAY, nowMs: a.closeAt - 1000 });
    assert.ok(r && r.npc === "v-b", "別的旅客喊得到");
    const s0 = sum(W), u0 = G.wuHave(W.house, "g-arts"), w0 = G.nwBal(W.house, "v-c"), t0 = G.wuHave(W.house, "g-daily"), b0 = W.house.budget || 0, x = W.settle(a);
    assert.strictEqual(x.sold, true); assert.strictEqual(x.npcId, "v-b"); assert.strictEqual(sum(W), s0); assert.strictEqual(W.house.budget - b0, x.fee);
    const back = x.price - x.fee, mine = Math.floor(back / 4);
    assert.ok(Math.abs(G.nwBal(W.house, "v-c") - w0 - mine) <= 2, "賣家分回四分之一");
    assert.ok(Math.abs(G.wuHave(W.house, "g-arts") - u0 - (back - mine) + (sameUnit ? x.price : 0)) <= 2, "其餘回集團");
    if (!sameUnit) if (!sameUnit) assert.ok(Math.abs(t0 - G.wuHave(W.house, "g-daily") - x.price) <= 2, "買家的集團付");
    const w = W.book.works[WORK]; assert.strictEqual(w.npcId, "v-b"); assert.ok(!w.sale && !w.unsold); assert.strictEqual(w.npcAt, DAY); assert.strictEqual(w.paid, x.price);
  }
});

// 收回庫房滿 14 天再開一場（決定 0229 第 5 條，翊文 12-24）
const plus = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10), at10 = d => Date.parse(d + "T02:00:00Z");
const vault = (G, tier, date = DAY) => {
  const W = bigWorld(G); W.works = [{ id: WORK, date, tier, title: "庫房的畫", auction: tier >= G.NUM.auction.minTier }];
  W.re = d => G.casAucReopen(W.doc, W.house, W.book, W.works, d, at10(d));
  W.end = a => G.casAucSettle(W.doc, a.id, { house: W.house, wallets: W.wallets, saves: W.saves, day: G.casAucCloseAt ? plus(a.opens, 3) : DAY, nowMs: a.closeAt + 1, npcList: [], secret: "s", book: W.book });
  return W;
};
T("再開一場：珍藏流標，收標滿 14 天才開；底價是那天的館方價；拍三天；還是沒人要就再隔 14 天；沒有錢進出", G => {
  const W = vault(G, 2), s0 = sum(W), end = plus(DAY, 3), first = plus(end, 14);
  G.casAucOpenHouse(W.doc, W.works, DAY, T0, W.house); assert.strictEqual(W.re(plus(DAY, 1)), 0, "第一場還在拍，不重開"); W.end(W.doc.open[0]);
  for (let i = 3; i < 17; i++) assert.strictEqual(W.re(plus(DAY, i)), 0, "第 " + i + " 天還沒滿");
  assert.strictEqual(W.re(first), 1); assert.strictEqual(W.re(first), 0, "同一天不開第二場");
  W.doc = G.casAucDocFix(JSON.parse(JSON.stringify(W.doc))); assert.strictEqual(W.re(plus(first, 1)), 0, "存讀以後也不重開");
  const a = W.doc.open[0]; assert.strictEqual(a.kind, "house"); assert.strictEqual(a.pub, true); assert.strictEqual(a.closeAt, G.casAucCloseAt(first)); assert.strictEqual(a.reserve, G.casArtPrice({ tier: 2, date: DAY }, WORK, first, W.house));
  assert.strictEqual(W.end(a).sold, false); assert.strictEqual(sum(W), s0);
  for (let i = 4; i < 17; i++) assert.strictEqual(W.re(plus(first, i)), 0, "開拍後第 " + i + " 天，收標還沒滿 14 天");
  assert.strictEqual(W.re(plus(first, 17)), 1);
});
T("再開一場：館友買到就是他的，之後不再開；賣回館方，尋常的畫也滿 14 天再開；錢守恆", G => {
  const W = vault(G, 2), d = plus(DAY, 17); assert.strictEqual(W.re(d), 1); const a = W.doc.open[0], s0 = sum(W);
  const b = G.casAucBid(W.doc, W.wallets.u1, W.saves.u1, "u1", a.id, a.reserve, d, at10(d) + 1, { name: "甲", pub: true, npcList: [], secret: "s", house: W.house, book: W.book }); assert.ok(b.ok, b.reason);
  const r = W.end(a); assert.strictEqual(r.winner, "u1"); assert.strictEqual(r.price, a.reserve); assert.strictEqual(sum(W), s0); assert.strictEqual(W.house.art.own[WORK], 1);
  G.casArtBookAdd(W.book, WORK, { day: plus(d, 3), how: "auction", uid: "u1", name: "甲", amt: r.price });
  for (let i = 4; i < 60; i++) assert.strictEqual(W.re(plus(d, i)), 0, "有主人，第 " + i + " 天不能開");
  const X = vault(G, 0), sold = plus(DAY, 2); G.casArtBookAdd(X.book, WORK, { day: DAY, how: "buy", uid: "u1", name: "甲", amt: 1000000 }); G.casArtBookAdd(X.book, WORK, { day: sold, how: "sell", uid: "u1", amt: 900000 });
  for (let i = 3; i < 16; i++) assert.strictEqual(X.re(plus(DAY, i)), 0); assert.strictEqual(X.re(plus(sold, 14)), 1); assert.strictEqual(X.doc.open[0].tier, 0);
});
T("再開一場：只有那兩種。架上到期沒人買的尋常畫、旅客捐回來的尋常畫、還在旅客手上的都不開；捐回來的珍藏會", G => {
  const all = W => { let n = 0; for (let i = 0; i < 60; i++) n += W.re(plus(DAY, i)); return n; };
  assert.strictEqual(all(vault(G, 1)), 0, "架上到期的");
  const give = tier => { const W = vault(G, tier); G.casArtBookAdd(W.book, WORK, { day: DAY, how: "npc", name: "收藏家", npcId: "v-c", amt: 1 }); return W; };
  assert.strictEqual(all(give(2)), 0, "還在旅客手上");
  for (const [tier, want] of [[1, 0], [2, 1]]) { const W = give(tier); G.casArtBookAdd(W.book, WORK, { day: plus(DAY, 5), how: "return", name: "收藏家" }); assert.strictEqual(all(W), want, "捐回來的，稀有度 " + tier); if (want) assert.strictEqual(W.doc.open[0].opens, plus(DAY, 19)); }
});
T("再開一場：晚一點才有人進館也開得成，收標時間不變；名冊寫的日子就是真的開拍那天", G => {
  const W = vault(G, 2), first = plus(DAY, 17); assert.strictEqual(W.re(plus(first, 2)), 1); assert.strictEqual(W.doc.open[0].closeAt, G.casAucCloseAt(first));
  const say = d => G.casArtCatalog(W.works, W.house, W.book, { open: [] }, d, G.NUM.art.shelfDays)[0].back;
  assert.strictEqual(say(plus(DAY, 4)), first); assert.strictEqual(say(plus(first, 4)), plus(first, 17), "又流標了：寫下一場");
  const X = vault(G, 1); assert.strictEqual(G.casArtCatalog(X.works, X.house, X.book, { open: [] }, plus(DAY, 30), 7)[0].back, undefined, "不會再開的不寫");
});

// ---------- 會核對名冊、舊網頁、旅客一天的上限（12-24） ----------
// 館友 u1 拿著 WORK，名冊補完了
const booked = G => {
  const W = bigWorld(G); withPainting(W); W.house.art = { own: { [WORK]: 1 }, paid: 2500000 }; W.book.filled = true;
  G.casArtBookAdd(W.book, WORK, { day: DAY, how: "buy", uid: "u1", name: "甲", amt: 2500000 });
  W.list = () => G.casAucList(W.doc, W.wallets.u1, W.saves.u1, "u1", W.house, WORK, cur(W).cur, DAY, T0, "甲");
  W.end = (a, list = []) => G.casAucSettle(W.doc, a.id, { house: W.house, wallets: W.wallets, saves: W.saves, day: DAY, nowMs: a.closeAt + 1, npcList: list, secret: "s", book: W.book });
  return W;
};
T("會核對名冊：掛拍和賣回以拍賣文件為準，同一幅正在拍就不行；取消以後可以", G => {
  const W = booked(G), r = W.list(); assert.ok(r.ok, r.reason); delete W.saves.u1.art.own[WORK].lock;
  assert.strictEqual(W.list().ok, false); assert.strictEqual(W.doc.open.length, 1);
  assert.strictEqual(G.casAucSelling(W.doc, "u1", WORK), true); assert.strictEqual(G.casAucSelling(W.doc, "u2", WORK), false); assert.strictEqual(G.casAucSelling(W.doc, "u1", "別幅"), false);
  assert.ok(G.casAucCancel(W.doc, W.saves.u1, "u1", r.id).ok); assert.strictEqual(G.casAucSelling(W.doc, "u1", WORK), false); assert.ok(W.list().ok);
});
T("會核對名冊：收標時賣家要在名冊上，不在就流標，喊價的人拿回全部、畫不動；新舊兩種場都一樣", G => {
  for (const old of [false, true]) for (const on of [true, false]) {
    const W = booked(G); assert.ok(W.list().ok); const a = W.doc.open[0], s0 = sum(W); if (old) sealed(a);
    assert.ok((old ? pbid(W, a.id, "u2", a.reserve) : cry(W, "u2", a.reserve)).ok); if (!on) W.book.works[WORK].own = {};
    const x = W.end(a), tag = (old ? "舊場" : "公開") + (on ? "在" : "不在"); assert.strictEqual(x.sold, on, tag); assert.strictEqual(sum(W), s0, tag);
    if (!on) { assert.strictEqual(W.wallets.u2.chips, 50000000, tag); assert.strictEqual(W.wallets.u1.chips, 50000000, tag); assert.ok(own(W, "u1")[WORK] && !own(W, "u1")[WORK].lock && !own(W, "u2")[WORK], tag); assert.strictEqual(W.house.art.own[WORK], 1); }
  }
});
T("舊網頁來喊公開的場：請他重新整理，不鎖錢；改版前的封閉場照舊可以出價", G => {
  const W = world(G), a = openPub(W), old = cry(W, "u1", a.reserve, { pub: undefined });
  assert.strictEqual(old.ok, false); assert.ok(old.reason.includes("重新整理"), old.reason); assert.strictEqual(W.wallets.u1.chips, 50000000); assert.strictEqual(a.top, null);
  assert.ok(cry(W, "u1", a.reserve).ok); const Y = world(G), b = open(Y); assert.ok(bid(Y, "u1", b.reserve).ok);
});
T("旅客手上已經有同一幅（改版前買的）：不喊館友拿出來的那幅；喊了以後才變成這樣的，收標時流標", G => {
  G.NUM.auction.npcLikePct = -20; const li = [COL("v-c", "g-arts", { likes: [] })];
  for (const how of ["none", "npc", "sale", "late"]) {
    const W = booked(G); assert.ok(G.casAucList(W.doc, W.wallets.u1, W.saves.u1, "u1", W.house, WORK, cur(W).lo, DAY, T0).ok); const a = W.doc.open[0], w = W.book.works[WORK], s0 = sum(W);
    if (how === "npc") w.npcId = "v-q"; if (how === "sale") w.sale = { day: DAY, price: 1 };
    const c = npcCry(W, a, li); assert.strictEqual(!!c, how === "none" || how === "late", how); if (!c) continue;
    if (how === "late") w.npcId = "v-q";
    const x = W.end(a, li); assert.strictEqual(x.sold, how === "none", how); assert.strictEqual(sum(W), s0, how); assert.strictEqual(!!own(W, "u1")[WORK], how === "late", how);
  }
});
T("一位旅客一天的上限：同一天架上買的、已經收掉的都算進去；別天花的不算", G => {
  const max = G.NUM.art.npcCollectorMax, run = (d, spent) => { const W = bigWorld(G), a = openPub(W), end = new Date(a.base + 8 * 36e5).toISOString().slice(0, 10); W.house.art = { own: {}, paid: 0, npcPaid: { day: d || end, n: 0, by: { "v-c": spent } } }; return { c: npcCry(W, a, [COL("v-c")]), r: a.reserve }; };
  const R = run(null, 0); assert.ok(R.c); assert.ok(run(null, max - R.r).c, "剛好到上限可以"); assert.strictEqual(run(null, max - R.r + 1000).c, null, "多一點就不喊"); assert.ok(run("2026-11-17", max).c, "別天花的不算");
});
T("館方的畫第二次賣出不算新的消費：再開一場賣掉的記在 artAgain", G => {
  for (const again of [false, true]) {
    const W = vault(G, 2), d = plus(DAY, 17); if (again) { G.casArtBookAdd(W.book, WORK, { day: DAY, how: "buy", uid: "u1", name: "甲", amt: 1 }); G.casArtBookAdd(W.book, WORK, { day: plus(DAY, 3), how: "sell", uid: "u1", amt: 1 }); }
    assert.strictEqual(W.re(d), 1); const a = W.doc.open[0]; assert.ok(cry(W, "u1", a.reserve, {}, at10(d)).ok); const r = W.end(a); assert.ok(r.sold); assert.strictEqual((W.house.act || {}).artAgain || 0, again ? r.price : 0);
  }
});
// ---------- 補的兩種通知（12-25） ----------
const sellLot = G => { const W = world(G); withPainting(W); const r = G.casAucList(W.doc, W.wallets.u1, W.saves.u1, "u1", W.house, WORK, cur(W).cur, DAY, T0, "賣家"); assert.ok(r.ok, r.reason); return { W, a: W.doc.open[0] }; };
const again = (G, W) => { W.doc = G.casAucDocFix(JSON.parse(JSON.stringify(W.doc))); return W.doc.open[0]; }; // 存起來再讀出來
T("賣家的通知：第一口要跳，之後只換價；旅客喊的也算；存讀以後還記得跳過了", G => {
  const { W, a } = sellLot(G); assert.strictEqual(G.casAucSellNews(a), null, "還沒有人喊");
  const r = cry(W, "u2", a.reserve); assert.ok(r.ok, r.reason); let x = G.casAucSellNews(a);
  assert.deepStrictEqual([x.uid, x.first], ["u1", true]); assert.ok(x.text.includes("暱稱u2") && x.text.includes(G.casNum(a.reserve)) && !x.text.includes("{"), x.text);
  const b = again(G, W), n = G.casAucNext(b), y = cry(W, "u3", n); assert.strictEqual(y.outbid, "u2", "被超過的那位照樣有自己的通知"); x = G.casAucSellNews(b);
  assert.strictEqual(x.first, false); assert.ok(x.text.includes("暱稱u3") && x.text.includes(G.casNum(n)));
  const Y = sellLot(G); Y.a.top = { npc: "v-a", name: "白先生", amt: Y.a.reserve, at: T0 }; x = G.casAucSellNews(Y.a); assert.strictEqual(x.first, true); assert.ok(x.text.includes("白先生"));
});
T("賣家的通知：館方的、旅客拿出來的、改版前的場沒有賣家要通知", G => {
  const W = world(G), a = openPub(W); cry(W, "u1", a.reserve); assert.strictEqual(G.casAucSellNews(a), null); assert.ok(!a.sellTold);
  a.kind = "npc"; assert.strictEqual(G.casAucSellNews(a), null); a.kind = "player"; a.seller = "u3"; delete a.pub; assert.strictEqual(G.casAucSellNews(a), null);
});
T("快收標的提醒：喊過的人和賣家各一句，最高的那位不一樣；一場只有一次，延長以後也不再提醒", G => {
  const { W, a } = sellLot(G), H = 3600000; cry(W, "u2", a.reserve); cry(W, "u3", G.casAucNext(a), {}, T0 + 2000);
  assert.strictEqual(G.casAucSoon(a, a.base - H - 1), null, "還早"); assert.strictEqual(G.casAucSoonMay(a, a.base - H), true);
  const m = G.casAucSoon(a, a.base - 55 * 60000); assert.deepStrictEqual(Object.keys(m).sort(), ["u1", "u2", "u3"]);
  for (const t of Object.values(m)) assert.ok(t.includes("55 分鐘") && t.includes(G.casNum(a.top.amt)) && !t.includes("{"), t);
  assert.ok(m.u3.includes("還是你") && m.u2.includes("暱稱u3") && m.u1.startsWith("你的"));
  assert.strictEqual(G.casAucSoon(a, a.base - 54 * 60000), null); const b = again(G, W), was = b.closeAt; assert.ok(cry(W, "u2", G.casAucNext(b), {}, b.base - 60000).ok); assert.ok(b.closeAt > was, "延了");
  assert.strictEqual(G.casAucSoon(b, b.closeAt - 60000), null, "延長以後不再提醒");
});
T("快收標的提醒：沒人喊、收標了、改版前的場都不提醒；只有旅客喊過，提醒賣家就好；館方的場沒有賣家", G => {
  const W = world(G), a = openPub(W), near = a.base - 600000; assert.strictEqual(G.casAucSoon(a, near), null); assert.ok(!a.soonTold); cry(W, "u1", a.reserve);
  assert.strictEqual(G.casAucSoon(a, a.closeAt), null); delete a.pub; assert.strictEqual(G.casAucSoon(a, near), null); a.pub = true; assert.deepStrictEqual(Object.keys(G.casAucSoon(a, near)), ["u1"]);
  const Y = sellLot(G); Y.a.top = { npc: "v-a", name: "白先生", amt: Y.a.reserve, at: T0 }; Y.a.hist = [Y.a.top]; assert.deepStrictEqual(Object.keys(G.casAucSoon(Y.a, Y.a.base - 60000)), ["u1"]);
});
T("提醒過的記號不給畫面", G => { const { W, a } = sellLot(G); cry(W, "u2", a.reserve); G.casAucSellNews(a); G.casAucSoon(a, a.base - 60000); assert.ok(!/Told/.test(JSON.stringify(G.casAucView(W.doc, W.wallets.u2, "u2", DAY, T0 + 5000)))); });
T("上架提示：只有最低底價超過旅客上限才提醒買不起；名單上沒有旅客出得比那個上限高", G => {
  const top = G.NUM.art.npcCollectorMax;
  assert.strictEqual(G.casAucListHint("珍藏", top), "");
  assert.strictEqual(G.casAucListHint("孤品", top + 1), "孤品太貴，旅客大多買不起。");
  const over = require("../../tools/content/world/world_lib.cjs").readNpcs().filter(n => G.casArtNpcMax(n) > top).map(n => n.id);
  assert.deepStrictEqual(over, [], "有旅客出得比收藏家上限高：改 casAucListHint 的判斷");
});
T("館友的畫：底價 8 成、只有壹位旅客，喊的是心裡的價不是底價；拿到手不超過上架時現價；館友喊得更高旅客照規則加或退", G => {
  G.NUM.auction.npcDay = 1e12; G.NUM.auction.npcJoinPct = 100; G.NUM.auction.npcSecondPct = 0;
  let n = 0, outbid = 0;
  for (let i = 0; i < 40; i++) {
    const W = world(G); withPainting(W); const t = { npcList: NPCS, secret: "own" + i, day: DAY };
    assert.ok(G.casAucList(W.doc, W.wallets.u1, W.saves.u1, "u1", W.house, WORK, cur(W).lo, DAY, T0).ok);
    const a = W.doc.open[0], now = a.base - 3600000;
    if (!G.casAucNpcCry(W.doc, a, W.house, { ...t, nowMs: now }, null)) continue;
    n++; assert.ok(a.top.amt > a.reserve, "喊在底價"); assert.ok(a.top.amt * (1 - G.NUM.auction.feePct / 100) <= a.ref, "拿到手超過上架時現價");
    const limit = G.casAucNpcPlan(a, W.house, t)[0].limit, mine = G.casAucNext(a), r = cry(W, "u2", mine, t, now + 60000);
    assert.ok(r.ok, r.reason);
    if (a.top.npc) assert.ok(a.top.amt <= limit, "加超過心裡的價"); else { outbid++; assert.ok(a.top.u === "u2"); }
  }
  assert.ok(n > 20 && outbid > 0, `${n} ${outbid}`);
});
T("旅客回喊時多說自己的話（auction.lines.counter）：金額那句照舊，沒寫的不多說", G => {
  const C = G.NUM.auction; C.npcDay = 1e12; C.npcJoinPct = 100; C.npcLikePct = -20;
  for (const own of [true, false]) {
    let done = false;
    for (let k = 0; k < 30 && !done; k++) {
      const W = world(G), a = openPub(W), who = [{ ...NPCS[0], id: "v-a", ...(own ? { auction: { lines: { counter: ["我自己的話。"] } } } : {}) }], r = cry(W, "u1", a.reserve, { npcList: who, secret: "o" + k }, a.closeAt - 60000);
      if (!r.countered) continue;
      done = true; assert.ok(r.lines[0].includes("退回來了") && r.lines[0].includes(G.casNum ? G.casNum(a.top.amt) : ""), r.lines[0]);
      assert.strictEqual(r.lines[0].endsWith("白先生：「我自己的話。」"), own, r.lines[0]);
    }
    assert.ok(done, "沒有回喊");
  }
});
console.log(`拍賣：${pass} 過 ${fail} 敗`);
process.exit(fail ? 1 : 0);
