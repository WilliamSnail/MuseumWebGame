// 自己挑幾份東西（決定 0236，shared/cellar/treat.js）、限時活動「壹起下去」給什麼（pay.js 的 payGift）、籌碼（find.js 的 casCoopGift）：不會多拿、不會少拿、滿了不能挑。數字讀 NUM
const assert = require("assert");
const G = require("../load_shared.cjs").load(), B = G.NUM.events.coopBoost, KEEP = G.NUM.cellarBoard.item.keep, JS = x => JSON.parse(JSON.stringify(x)), F = G.SCENE_FLOORS;
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 3).join("\n    ")); } };
const D = "2026-12-28", D2 = "2026-12-29", P0 = (free) => { const P = G.newProfile(free ? "free" : "challenge"); G.ensureDay(P, D); P.sanity = 60; P.insp = 10; return P; };
const bag = P => G.storyState(P).bag, idOf = k => G.CELLAR_ITEMS[k].bag, RULE = { n: 3, cloth: 2, insp: 2 };
const put = (P, n) => { G.POCKET_KINDS.forEach((k, i) => { bag(P)[idOf(k)] = Array.isArray(n) ? n[i] : n; }); return P; };
// 身上全部有幾份：帽布、道具各算壹份，靈感 2 點算壹份
const worth = (P, rec) => G.TREAT_KINDS.reduce((s, k) => s + (k === "insp" ? P.insp / rec.insp : G.treatHave(P, rec, k)), 0);
const ev = (d = D) => ({ id: "w/" + d, kind: "coopBoost", title: "壹起下去的晚上", until: Date.parse(d + "T23:30:00+08:00") });
let no = 0; const go = (P, o = {}, r = {}, sc = F[1]) => G.crateSettle(P, sc, Object.assign({ id: "run" + ++no, over: "win", how: "push", settled: true, san0: 60, san: 60, hurt: [], marks: [], used: [], players: 3, crew: ["乙", "丙"] }, r), Object.assign({ day: D, when: "base", boost: ev() }, o));

T("先幫他挑好、已經放進背包：帽布挑到最多，再來是家裡最少的道具", () => {
  const P = put(P0(), [2, 1, 0, 2]), was = G.TREAT_KINDS.map(k => G.treatHave(P, { mat: G.treatMat() }, k)), rec = G.treatOpen(P, RULE); assert.strictEqual(rec.got.length, 3); assert.strictEqual(rec.got.filter(k => k === "cloth").length, 2); assert.strictEqual(rec.got[2], G.POCKET_KINDS[2]);
  G.TREAT_KINDS.forEach((k, i) => assert.strictEqual(G.treatHave(P, rec, k) - was[i], rec.got.filter(x => x === k).length * (k === "insp" ? rec.insp : 1), k)); assert.deepStrictEqual(JS(JSON.parse(JSON.stringify(rec))), JS(rec));
});
T("來回換兩千次：身上的總份數不變，道具不會超過上限，帽布不會超過兩份", () => {
  const P = put(P0(), 1), rec = G.treatOpen(P, RULE), sum = worth(P, rec), rnd = G.mulberry32(7); let ok = 0;
  for (let n = 0; n < 2000; n++) { const i = Math.floor(rnd() * 3), k = G.TREAT_KINDS[Math.floor(rnd() * G.TREAT_KINDS.length)], b = JS([P.insp, bag(P), rec.got]), r = G.treatSwap(P, rec, i, k); if (r.ok) ok++; else assert.deepStrictEqual(JS([P.insp, bag(P), rec.got]), b, "沒換成就什麼都不動"); assert.strictEqual(worth(P, rec), sum); assert.ok(rec.got.filter(x => x === "cloth").length <= rec.cloth); G.POCKET_KINDS.forEach(x => assert.ok(G.treatHave(P, rec, x) <= KEEP)); }
  assert.ok(ok > 800, "大部分換得成：" + ok);
});
T("道具只剩壹格：挑得進壹個，第二個寫「滿了」；那壹格自己換自己不算滿", () => {
  const P = put(P0(), KEEP); bag(P)[idOf("cocoa")] = KEEP - 1; const rec = G.treatOpen(P, RULE); assert.strictEqual(rec.got[2], "cocoa"); assert.strictEqual(G.treatWhy(P, rec, "cocoa", 2), ""); assert.strictEqual(G.treatWhy(P, rec, "cocoa", 0), "full"); assert.strictEqual(JS(G.treatSwap(P, rec, 0, "cocoa")).why, "full");
  assert.ok(G.treatSwap(P, rec, 2, "insp").ok); assert.ok(G.treatSwap(P, rec, 0, "cocoa").ok, "空出來就放得下");
});
T("四種道具全滿：剩下的給靈感；帽布已經兩份，第三份不能再挑帽布", () => {
  const P = put(P0(), KEEP), i0 = P.insp, rec = G.treatOpen(P, RULE); assert.deepStrictEqual(JS(rec.got), ["cloth", "cloth", "insp"]); assert.strictEqual(P.insp - i0, RULE.insp); G.POCKET_KINDS.forEach(k => assert.strictEqual(G.treatWhy(P, rec, k, 2), "full")); assert.strictEqual(G.treatWhy(P, rec, "cloth", 2), "max"); assert.strictEqual(G.treatWhy(P, rec, "cloth", 0), "");
});
T("已經用掉的那份不能換成別的；不認得的不換", () => {
  const P = put(P0(), 0), rec = G.treatOpen(P, RULE); bag(P)[rec.mat] = 0; assert.strictEqual(G.treatSwap(P, rec, 0, "insp").why, "used"); bag(P)[rec.mat] = 1; assert.ok(G.treatSwap(P, rec, 0, "insp").ok); assert.strictEqual(G.treatSwap(P, rec, 1, "insp").why, "used", "只剩壹塊，換掉壹份就沒有第二份了");
  P.insp = 1; assert.strictEqual(G.treatSwap(P, rec, 0, "cocoa").why, "used", "靈感花掉了"); for (const [i, k] of [[0, "__proto__"], [9, "cocoa"], [-1, "cocoa"], [0, null]]) assert.strictEqual(G.treatSwap(P, rec, i, k).why, "none"); assert.strictEqual(G.treatSwap(P, null, 0, "cocoa").why, "none");
});
T("可以挑的都在一張表：每一列都有圖、上限、順序；多一列，挑和換就認得", () => {
  assert.deepStrictEqual(JS(G.TREAT_KINDS), JS(G.TREATS.map(x => x.id))); for (const x of G.TREATS) { assert.ok(["mat", "pocket", "insp"].includes(x.icon), x.id); assert.ok(typeof x.cap === "function" && typeof x.keep === "function" && x.auto > 0, x.id); if (x.bag) assert.ok(G.STORY_ITEMS[x.bag({ mat: G.treatMat() })], x.id + " 背包裡有名字"); }
  G.TREATS.push({ id: "新的", bag: () => "mat:測試", icon: "mat", cap: () => 1, keep: () => 9, auto: 9 });
  try { const P = P0(), rec = G.treatOpen(P, RULE), r = G.treatSwap(P, rec, 0, "新的"); assert.ok(r.ok); assert.strictEqual(bag(P)["mat:測試"], 1); assert.strictEqual(G.treatSwap(P, rec, 1, "新的").why, "max"); assert.ok(G.treatSwap(P, rec, 0, "insp").ok); assert.strictEqual(bag(P)["mat:測試"], undefined); }
  finally { G.TREATS.pop(); }
});
T("帽子還沒打開：帽布那格放舊畫布", () => { const was = G.NUM.hats.open; try { G.NUM.hats.open = false; const P = P0(), rec = G.treatOpen(P, RULE); assert.strictEqual(rec.mat, "mat:畫布"); assert.strictEqual(bag(P)["mat:畫布"], 2); G.NUM.hats.open = true; assert.notStrictEqual(G.treatMat(), "mat:畫布"); } finally { G.NUM.hats.open = was; } });

T("活動：兩個人、三個人、四個人各給幾份、靈感多幾點；平常「有人壹起」那份照舊", () => {
  for (const [crew, n] of [[["乙"], 2], [["乙", "丙"], 3], [["乙", "丙", "丁"], 4]]) { const P = P0(), g = go(P, {}, { crew, players: n }), x = g.gift, m = g.insp.find(y => y.why === "mate"); assert.strictEqual(x.insp, Math.min(B.mateMax, n - 1) * B.mate); assert.strictEqual(G.crateGift(P, x.run).got.length, B.picks[n]); assert.strictEqual(x.chips, B.chips); assert.strictEqual(m.n, Math.min(G.NUM.cellarPay.mateMax, n - 1) * G.NUM.cellarPay.mate); }
});
T("壹場活動壹個人壹次：第二趟只寫跟誰走完；下壹場活動又有；白天跟人走過了，晚上照樣給", () => {
  const P = P0(); assert.strictEqual(go(P, { boost: null }).gift, null, "白天沒有活動"); const a = go(P); assert.strictEqual(a.gift.again, false); assert.ok(a.gift.insp > 0); assert.ok(!a.insp.some(y => y.why === "mate"), "平常那份白天拿過了");
  const b0 = JS([P.insp, bag(P)]), b = go(P, {}, { over: "win" }); assert.strictEqual(b.gift.again, true); assert.deepStrictEqual(JS(b.gift.crew), ["乙", "丙"]); assert.strictEqual(b.gift.chips + b.gift.insp, 0); assert.strictEqual(G.crateGift(P, b.gift.run), null); assert.ok(G.crateGift(P, a.gift.run), "第壹趟挑的還在"); assert.ok(G.crateGiftSeen(P, ev().id)); assert.ok(P.insp >= b0[0]);
  assert.strictEqual(go(P, { day: D2, boost: ev(D2) }).gift.again, false);
});
T("斷線補算不給兩次：同壹場算第二遍什麼都不多", () => {
  const P = P0(), r = { id: "same", over: "win", how: "push", settled: true, san0: 60, san: 60, hurt: [], marks: [], used: [], players: 2, crew: ["乙"] }, o = { day: D, when: "base", boost: ev() }; assert.ok(G.crateSettle(P, F[1], r, o).gift); const was = JS([P.insp, bag(P), P.cellar.gift]); const g = G.crateSettle(P, F[1], r, o); assert.ok(g.dup); assert.strictEqual(g.gift, null); assert.deepStrictEqual(JS([P.insp, bag(P), P.cellar.gift]), was);
});
T("自己走、只有旅客、沒走完、自由模式、試玩、試煉的房間：都沒有活動這份", () => {
  assert.strictEqual(go(P0(), {}, { crew: [], players: 1, npc: true }).gift, null); for (const over of ["left", "dark", "gone"]) assert.strictEqual(go(P0(), {}, { over, settled: false }).gift, null, over); assert.strictEqual(go(P0(true)).gift, null); assert.strictEqual(go(P0(), { trial: true }).gift, null); assert.strictEqual(go(P0(), {}, { over: "win" }, Object.assign({}, F[1], { room: "r1" })).gift, null); assert.strictEqual(go(P0(), { boost: { id: "t", kind: "trialBoost" } }).gift, null);
});
T("換過的記在存檔裡：重新整理還在，換的時候認場次", () => {
  const P = P0(), run = go(P).gift.run, Q = JS(P); assert.strictEqual(G.crateGiftSwap(Q, run, 0, "insp").ok, true); assert.strictEqual(G.crateGift(JS(Q), run).got[0], "insp"); assert.strictEqual(G.crateGiftSwap(Q, "別場", 0, "cocoa").why, "none"); assert.strictEqual(G.crateGiftSwap({}, run, 0, "cocoa").why, "none"); for (const bad of [null, {}, { cellar: null }, { cellar: { gift: "x" } }, { cellar: { gift: { run, got: 5 } } }]) assert.strictEqual(G.crateGift(bad, run), null);
});
T("籌碼還沒領到就留著記號；領到才清掉；別場的不清", () => { const P = P0(); assert.strictEqual(G.crateGiftOwe(P), ""); const run = go(P).gift.run; assert.strictEqual(G.crateGiftOwe(P), run); assert.strictEqual(G.crateGiftPaid(P, "別場"), false); assert.strictEqual(G.crateGiftOwe(P), run); assert.strictEqual(G.crateGiftPaid(P, run), true); assert.strictEqual(G.crateGiftOwe(P), ""); assert.strictEqual(G.crateGiftPaid(P, run), false); assert.ok(G.crateGift(P, run), "挑的那幾份還在"); });
T("記住的活動不會愈長愈多", () => { const P = P0(); for (let i = 0; i < 30; i++) { const d = G.addDays(D, i); go(P, { day: d, boost: ev(d) }); } assert.ok(P.cellar.gift.seen.length <= 12); assert.ok(G.crateGiftSeen(P, ev(G.addDays(D, 29)).id)); });

T("算幾個人看牠安靜的那壹刻：後來先上去的也算，早就走掉的、旅客不算；沒走完是空的", () => {
  const pl = (id, o = {}) => Object.assign({ id, name: id + "名", san0: 60, san: 60 }, o), s = { over: "win", how: "push", settled: true, there: ["a", "b"], things: [], units: [], marks: [], players: [pl("a"), pl("b", { away: true }), pl("c", { away: true }), pl("n", { npc: true })] };
  assert.deepStrictEqual(JS(G.crateMine(s, "a").crew), ["b名"]); assert.deepStrictEqual(JS(G.crateMine(s, "b").crew), ["a名"], "自己先上去了也算走完"); assert.deepStrictEqual(JS(G.crateMine(s, "c").crew), []); assert.deepStrictEqual(JS(G.bpDone({ s })), ["a", "b"]); assert.deepStrictEqual(JS(G.bpDone({ s: Object.assign({}, s, { over: "dark", settled: false }) })), []); assert.deepStrictEqual(JS(G.bpDone(null)), []); assert.deepStrictEqual(JS(G.bpDone({ s: { over: "win" } })), []);
});
T("真的走完壹場：在場的真人記下來，旅客不記", () => {
  const pepe = () => G.crewUnit({ key: "k", pick: { 稀有度: "稀有", 心情: "生氣", 顏色: "綠", 帽子: "沒有", 姿勢: "站著" } }), hu = id => ({ id, name: id, san: 60, skills: { 說服: 90, 偵查: 90, 手工藝: 90 }, bag: [], crew: [pepe(), pepe()] }); let won = 0;
  for (let seed = 1; seed <= 12 && !won; seed++) {
    const r = G.bpOpen(F[1], { id: "r", members: [hu("a"), hu("b")], npcs: [{ npc: "n", name: "旅客", role: "carry", san: 70, skills: { 說服: 35 }, crew: [pepe()] }], seed }), end = () => r.s.over || r.s.settled;
    for (let k = 0; k < 40 && !end(); k++) for (const id of ["a", "b"]) { for (let j = 0; j < 14 && !end(); j++) { const seq = G.aiStep(r.s, { who: id, plan: "push" }); if (!seq) break; let any = false; for (const [u, x] of seq) if (G.bpStep(r, id, "act", { id: u, a: x }, k * 1000).ok) any = true; if (!any) break; } if (!end()) G.bpStep(r, id, "end", {}, k * 1000); }
    if (r.s.over === "win" || r.s.settled) { won++; assert.deepStrictEqual(JS(G.bpDone(r)).sort(), ["a", "b"]); }
  }
  assert.ok(won, "十二場裡至少走完壹場");
});

T("籌碼：壹場活動壹個人壹次、莊家出、總量不變；補領比較舊的不給；別種活動不給", () => {
  const w = G.casWalletFix(G.casWalletNew(), D), house = G.casHouseFix(G.casHouseNew(), D).house, e = d => ({ kind: "coopBoost", date: d }), c0 = w.chips, h0 = house.bankroll;
  const r = G.casCoopGift(w, house, e(D)); assert.ok(r.ok); assert.strictEqual(r.found, B.chips); assert.strictEqual(w.chips - c0, B.chips); assert.strictEqual(h0 - house.bankroll, B.chips); const was = JS([w, house]); assert.strictEqual(G.casCoopGift(w, house, e(D)).dup, true); assert.strictEqual(G.casCoopGift(w, house, e("2026-12-19")).dup, true); assert.deepStrictEqual(JS([w, house]), was);
  for (const bad of [null, {}, { kind: "cellarChips", date: D2 }, { kind: "coopBoost" }]) assert.strictEqual(G.casCoopGift(w, house, bad).ok, false); assert.deepStrictEqual(JS([w, house]), was); assert.ok(G.casCoopGift(w, house, e(D2)).ok); assert.strictEqual(JS(G.casWalletFix(JS(w), D2)).coopGift, D2, "整理錢包不會把記號洗掉");
});

console.log(`自己挑幾份、活動送的：${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
