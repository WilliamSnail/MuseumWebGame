// 退版前退鎖住的籌碼（tools/fb/auction_unlock.cjs）：node test/tools/auction_unlock.test.cjs（npm test 也會跑）。不連 Firebase
// 不引用 shared/：退版以後這支測試也要照樣過
const assert = require("assert"), fs = require("fs"), path = require("path"), U = require("../../tools/fb/auction_unlock.cjs");
let pass = 0, fail = 0; const J = x => JSON.parse(JSON.stringify(x)), later = [], T = (name, fn) => later.push(async () => { try { await fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 3).join("\n    ")); } });
// 假的 Firestore：doc／collection／runTransaction，寫的時候記下來；busy：第一次交易寫到一半有人動過，要重跑
function fakeDb(docs, busy = 0) {
  const M = new Map(Object.entries(docs).map(([k, v]) => [k, v])), log = { writes: [], runs: 0 };
  const ref = p => ({ path: p, id: p.split("/").pop(), get: async () => snap(p) }), snap = p => ({ exists: M.has(p), ref: ref(p), id: p.split("/").pop(), data: () => J(M.get(p)) });
  return { log, M, doc: ref, collection: c => ({ get: async () => ({ docs: [...M.keys()].filter(k => k.startsWith(c + "/")).map(snap) }) }),
    runTransaction: async fn => { for (;;) { log.runs++; const w = [], tx = { get: async r => { assert.strictEqual(w.length, 0, "讀要在寫之前"); return snap(r.path); }, set: (r, v) => { w.push([r.path, v]); } }; const out = await fn(tx); if (busy-- > 0) continue; for (const [p, v] of w) { M.set(p, v); log.writes.push(p); } return out; } } };
}
const d = o => ({ data: JSON.stringify(o), rev: 4 }), read = (db, p) => JSON.parse(db.M.get(p).data), FV = { serverTimestamp: () => "now" };
const wallet = (chips, bids = {}) => ({ chips, bank: 7, auc: { bids, notes: ["舊的"], hold: Object.values(bids).reduce((a, b) => a + b, 0) } });
const lot = (id, more) => ({ id, kind: "house", work: "w" + id.slice(2), title: "畫", tier: 2, seller: null, reserve: 100, closeAt: 9, bids: {}, ...more }), pub = (id, top, more) => lot(id, { pub: true, top, hist: [], ...more });
const art = own => ({ profiles: { challenge: { art: { own } } } });
// 五場：館方公開（甲最高）、館友公開（乙的畫，丙最高）、旅客的（沒人喊）、再開的（旅客最高）、改版前的封閉場（甲、丙出過）。丁有一筆找不到場的鎖
const world = () => ({
  "casinoAuction/main": d({ v: 1, seq: 9, offerDay: "今天", done: [{ id: "h~old", price: 5 }], open: [pub("h~a", { u: "u1", amt: 300 }), pub("p~1", { u: "u3", amt: 500 }, { kind: "player", seller: "u2", work: "wp", by: "乙" }), pub("n~2", null, { kind: "npc", npc: "v", work: "wn" }), pub("r~3", { npc: "v", amt: 400 }), lot("h~s", { bids: { u1: { amt: 50, n: 1 }, u3: { amt: 60, n: 2 } } })] }),
  "casinoArtBook/main": d({ v: 1, works: { wn: { npcId: "v", sale: { price: 9 } }, wx: { npcId: "q", sale: { price: 8 } } } }),
  "casinoWallets/u1": d(wallet(1000, { "h~a": 300, "h~s": 50 })), "casinoWallets/u2": d(wallet(2000)), "casinoWallets/u3": d(wallet(3000, { "p~1": 500, "h~s": 60 })), "casinoWallets/u4": d(wallet(4000, { "h~gone": 70 })),
  "saves/u2": d({ nick: "乙", ...art({ wp: { paid: 1, lock: "p~1" }, wq: { paid: 2, lock: "p~9" } }) }), "saves/u1": d(art({})) });
const money = db => ["u1", "u2", "u3", "u4"].reduce((s, u) => { const w = read(db, "casinoWallets/" + u); return s + w.chips + Object.values(w.auc.bids).reduce((a, b) => a + b, 0); }, 0);

T("只看：什麼都不寫，印得出幾場、幾位、多少；不印是誰", async () => {
  const db = fakeDb(world()), out = [], r = await U.auctionUnlock(db, FV, false, s => out.push(s)); assert.deepStrictEqual(db.log.writes, []); assert.strictEqual(db.log.runs, 0);
  assert.deepStrictEqual([r.lots, r.odd, r.sellers, r.people, r.chips], [4, 2, 1, 3, 870]); assert.match(out[0], /^只看、沒有寫：公開的場 4 場（其中 n~、r~ 開頭 2 場）.*1 位；要退 3 位、870 籌碼/); assert.ok(!/u[1-4]|乙|畫」/.test(out.join("")));
});
T("寫：公開的場收掉、籌碼退回、畫解鎖；改版前的場和它的鎖都不動；錢的總數一樣", async () => {
  const db = fakeDb(world()), t0 = money(db), r = await U.auctionUnlock(db, FV, true, () => {}), doc = read(db, "casinoAuction/main"), w = u => read(db, "casinoWallets/" + u);
  assert.deepStrictEqual(r.gave, { people: 3, chips: 870, lots: 4, freed: 1 }); assert.deepStrictEqual(doc.open, [read(fakeDb(world()), "casinoAuction/main").open[4]]); assert.strictEqual(doc.offerDay, "今天");
  assert.deepStrictEqual(doc.done.map(x => [x.id, x.price]), [["h~old", 5], ["h~a", null], ["p~1", null], ["n~2", null], ["r~3", null]]);
  assert.deepStrictEqual([w("u1").chips, w("u1").auc.bids, w("u1").auc.hold], [1300, { "h~s": 50 }, 50]); assert.deepStrictEqual([w("u3").chips, w("u3").auc.bids], [3500, { "h~s": 60 }]); assert.deepStrictEqual([w("u4").chips, w("u4").auc.bids, w("u4").auc.hold, w("u4").bank], [4070, {}, 0, 7]); assert.strictEqual(money(db), t0);
  const S = db.M.get("saves/u2"), own = JSON.parse(S.data).profiles.challenge.art.own; assert.strictEqual(S.rev, 5); assert.deepStrictEqual(own, { wp: { paid: 1 }, wq: { paid: 2, lock: "p~9" } }); assert.strictEqual(JSON.parse(S.data).nick, "乙");
  const b = read(db, "casinoArtBook/main").works; assert.deepStrictEqual(b, { wn: { npcId: "v" }, wx: { npcId: "q", sale: { price: 8 } } }); assert.ok(!db.log.writes.includes("casinoWallets/u2") && !db.log.writes.includes("saves/u1"), "沒關係的不寫");
});
T("重跑沒事：第二次退 0 位、什麼都不寫；交易中途有人動過，重算也不會退兩次", async () => {
  const db = fakeDb(world(), 3), t0 = money(db); assert.deepStrictEqual((await U.auctionUnlock(db, FV, true, () => {})).gave, { people: 3, chips: 870, lots: 4, freed: 1 }); assert.strictEqual(money(db), t0);
  db.log.writes.length = 0; const r = await U.auctionUnlock(db, FV, true, () => {}); assert.deepStrictEqual(r.gave, { people: 0, chips: 0, lots: 0, freed: 0 }); assert.deepStrictEqual(db.log.writes, []);
});
T("上一版寫回過一次（pub、top、npc 都不見了）：鎖還在錢包裡，照錢包退；n~、r~ 照樣收掉，館友的場留給上一版自己收", async () => {
  const W = world(), doc = JSON.parse(W["casinoAuction/main"].data); doc.open = doc.open.map(({ pub: p, top, hist, npc, by, ...a }) => ({ ...a, kind: a.kind === "player" ? "player" : "house" })); doc.open[3].bids = { u4: { amt: 80, n: 3 } }; W["casinoAuction/main"] = d(doc); W["casinoWallets/u4"] = d(wallet(4000, { "r~3": 80 }));
  const db = fakeDb(W), t0 = money(db), a = await U.auctionUnlock(db, FV, false, () => {}); assert.deepStrictEqual([a.lots, a.odd, a.people, a.chips], [2, 2, 3, 880]);
  const r = await U.auctionUnlock(db, FV, true, () => {}); assert.deepStrictEqual([r.gave.people, r.gave.chips, r.gave.lots, r.people, r.lots], [3, 880, 2, 0, 0]); assert.strictEqual(money(db), t0);
  assert.deepStrictEqual(read(db, "casinoAuction/main").open.map(x => x.id), ["h~a", "p~1", "h~s"]); assert.strictEqual(JSON.parse(db.M.get("saves/u2").data).profiles.challenge.art.own.wp.lock, "p~1"); assert.strictEqual(read(db, "casinoWallets/u4").chips, 4080);
});
T("拍賣文件讀不出來就停，不寫；沒有拍賣文件，鎖著的全退；壞的錢包跳過", async () => {
  const W = world(); W["casinoAuction/main"] = { data: "{壞的" }; const db = fakeDb(W); await assert.rejects(U.auctionUnlock(db, FV, true, () => {}), /讀不出來/); assert.deepStrictEqual(db.log.writes, []);
  const X = world(); delete X["casinoAuction/main"]; X["casinoWallets/u9"] = { data: "壞的" }; const d2 = fakeDb(X), r = await U.auctionUnlock(d2, FV, true, () => {}); assert.deepStrictEqual([r.gave.people, r.gave.chips, r.bad], [3, 980, 1]);
  const w = { chips: null, auc: { bids: { x: 5 } } }; assert.throws(() => U.giveBack({}, "u", w), /不是數字/); assert.strictEqual(w.auc.bids.x, 5);
});
T("這支工具不引用 shared/：退版以後還要能跑", () => { const s = fs.readFileSync(path.join(__dirname, "..", "..", "tools/fb/auction_unlock.cjs"), "utf8"); assert.ok(!/require\(|import\(|\bfrom "/.test(s)); });
(async () => { for (const f of later) await f(); console.log(`退鎖住的籌碼：${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); })();
