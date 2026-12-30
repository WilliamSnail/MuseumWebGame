// 新的地下收藏庫走完一場怎麼算（shared/cellar/pay.js，12-22 第五步）：第一次的照舊、不能刷、存檔只加不刪
const assert = require("assert");
const G = require("../load_shared.cjs").load(), X = G.NUM.cellarPay, J = x => JSON.parse(JSON.stringify(x));
let pass = 0, fail = 0;
const T = (n, f) => { try { f(); pass++; } catch (e) { fail++; console.log("FAIL", n, "\n   ", e.stack.split("\n").slice(0, 3).join("\n    ")); } };
const D = "2026-12-23", D2 = "2026-12-24", F = G.SCENE_FLOORS; G.setRng(() => 0.5);
const P0 = (o = {}) => { const P = G.newProfile(o.free ? "free" : "challenge"); G.ensureDay(P, D); P.sanity = 60; return P; };
let no = 0; const res = (o = {}) => Object.assign({ id: "run" + ++no, over: "win", how: "push", settled: true, san0: 60, san: 60, hurt: [], marks: [], used: [], players: 1 }, o), go = (P, sc, r, when = "base", day = D) => G.crateSettle(P, sc, res(r), { day, when }), sum = o => o.insp.reduce((n, x) => n + x.n, 0);

T("第一次走過一層：靈感、解鎖、鑰匙、書、結局、最深走到哪，跟舊的一模一樣", () => {
  for (let f = 1; f <= 5; f++) { const A = P0(), B = P0(); A.cellar.best = B.cellar.best = f - 1; for (let i = 1; i < f; i++) A.cellar.floorsDone[i] = B.cellar.floorsDone[i] = D; A.cellar.walk = { best: f - 1, done: {} };
    const i0 = A.insp, o = go(A, F[f]); const j0 = B.insp; B.cellar.run = { floor: f, idx: G.cellarFloor(f).rooms.length - 1, team: [], used: {}, log: [] }; const old = G.cellarAdvance(B);
    assert.strictEqual(o.floor.first, true); assert.strictEqual(A.cellar.best, f); assert.strictEqual(G.badgeEarned(A, "cellar5"), f === 5, "新的地下走過 B5，就有「地下館長」徽章"); assert.ok(A.cellar.floorsDone[f]); assert.strictEqual(A.insp - i0 - sum(o), B.insp - j0); assert.deepStrictEqual(J(A.keys), J(B.keys)); const drop = o.drops.map(id => (G.LIMITED_ITEMS.find(x => x.id === id) || {}).opt); assert.deepStrictEqual(J(Object.fromEntries(Object.entries(A.unlocked).map(([k, l]) => [k, l.filter(n => !drop.includes(n) || B.unlocked[k].includes(n))]))), J(B.unlocked)); assert.strictEqual(o.floor.ending || null, old.ending || null); assert.deepStrictEqual(J(A.endings), J(B.endings)); assert.strictEqual(A.cellar.run, null); }
});
T("大家從零開始：以前走到 B5 的人，新的從 B1 走起；靈感再給一次，解開的、章節、結局都不動", () => {
  const P = P0(); P.cellar.best = 5; for (let i = 1; i <= 5; i++) P.cellar.floorsDone[i] = "2026-11-20"; P.keys.bg = "2026-11-20"; P.endings = Object.assign(P.endings || {}, { cellar: "2026-11-20" }); const was = J({ b: P.cellar.best, f: P.cellar.floorsDone, k: P.keys, e: P.endings });
  assert.deepStrictEqual(J(G.crateWalk(P)), { best: 0, done: {} }); assert.strictEqual(go(P, F[2], {}).floor, null, "不能跳到 B2"); let sumInsp = 0; for (let f = 1; f <= 5; f++) { const o = go(P, F[f], {}); assert.ok(o.floor && o.floor.first); assert.strictEqual(o.floor.ending, null); sumInsp += o.floor.reward.insp; assert.strictEqual(G.crateWalk(P).best, f); assert.strictEqual(go(P, F[f], {}).floor.first, false); }
  assert.strictEqual(sumInsp, Object.values(G.CELLAR_REWARDS).reduce((n, r) => n + r.insp, 0)); assert.deepStrictEqual(J({ b: P.cellar.best, f: P.cellar.floorsDone, k: P.keys, e: P.endings }), was);
});
T("理智先記著：坐下來休息加回來的也記著；逛的時候才掉的，那場本來沒掉也要記（12-24 重看抓到的）", () => {
  const P = P0(), o = go(P, F[1], { san: 50 }), n = P.cellar.owe.n; const c = G.restSit(P, o, "san", D); assert.ok(c && c.san > 0); assert.strictEqual(P.cellar.owe.back, c.san); const w = G.crateOwe(P); assert.strictEqual(w ? w.n : 0, Math.max(0, n - c.san));
  const A = P0(), r = res({}), g = G.crateSettle(A, F[1], r, { day: D, when: "base" }); assert.ok(!A.cellar.owe); assert.ok(G.crateMore(A, g, Object.assign({}, r, { san: 57 }), { day: D })); assert.deepStrictEqual(J(G.crateOwe(A)), { n: 3, src: `cellar:1:${F[1].id}` });
  const B = P0(), q = go(B, F[1], { san: 50 }); B.cellar.owe.v = 99; G.restSit(B, q, "san", D); assert.strictEqual(B.cellar.owe.back, undefined, "別位參觀者的不動");
});
T("算過的場次記得夠久：同一天再走 40 場，第一場也不會再算一次", () => {
  const P = P0(), r = res({ san: 50 }); G.crateSettle(P, F[1], r, { day: D, when: "base" }); for (let i = 0; i < 40; i++) go(P, F[1], {}); assert.strictEqual(G.crateSettle(P, F[1], r, { day: D, when: "base" }).dup, true);
});
T("理智先記著：停在結果卡就關掉的，下次拿得到、只拿一次；自由模式和別位參觀者的不算；沒熄燈的不會補扣到熄燈", () => {
  const P = P0(), o = go(P, F[1], { san: 52 }); assert.strictEqual(P.cellar.owe.n, o.sanLoss); assert.ok(o.sanLoss >= 8); const Q = J(P); Q.visitor = 99; assert.strictEqual(G.crateOwe(Q), null); assert.ok(Q.cellar.owe, "別位參觀者的：留著");
  P.sanity = 5; assert.deepStrictEqual(J(G.crateOwe(P)), { n: 4, src: `cellar:1:${F[1].id}` }); assert.strictEqual(G.crateOwe(P), null); assert.strictEqual(P.sanity, 5, "這裡不扣，交給畫面");
  const A = P0(); go(A, F[1], {}); assert.strictEqual(G.crateOwe(A), null, "沒掉就沒有"); const B = P0({ free: true }); go(B, F[1], { san: 40 }); assert.strictEqual(G.crateOwe(B), null);
  const C = P0(); C.sanity = 30; go(C, F[1], { over: "dark", settled: false, san0: 30, san: 0 }); assert.ok(G.crateOwe(C).n >= 30, "熄燈的照樣熄"); assert.strictEqual(G.crateOwe({}), null); assert.strictEqual(G.crateOwe(null), null);
});
T("借來的佩佩（決定 0224）：蹲下不算受傷，長相跟自己的壹樣也不會記到自己的；牠戴快去睡覺帽，不會多休息", () => {
  const mk = 帽子 => G.pepeKey({ 稀有度: "稀有", 心情: "開心", 顏色: "紅", 帽子, 姿勢: "站著" }), key = mk("快去睡覺帽"), unit = (id, k, more) => Object.assign(G.crewUnit({ key: k, pick: G.fromKey(k) }), { id, owner: "me" }, more), open = lent => G.scOpen(F[1], { players: [{ id: "me", san: 50, skills: {} }], crew: [unit("p1", mk("皇冠")), unit("p2", key, lent ? { lent: true } : {})], seed: 7 });
  const s = open(true); s.over = "win"; s.units.filter(u => u.kind === "pepe").forEach(u => { u.down = true; }); const r = G.crateMine(s, "me"); assert.deepStrictEqual(J(r.hurt), [mk("皇冠")]); assert.strictEqual(r.nap, 0); assert.strictEqual(G.crateMine(open(false), "me").nap, 1);
  s.units.find(u => u.id === "p1").key = key; assert.deepStrictEqual(J(G.crateMine(s, "me").hurt), [key], "自己那隻蹲了照樣記，只記壹次");
});
T("借佩佩一天一次（決定 0224）：走完才算，沒過的還能再試，換日再借；自己下去不算", () => {
  const P = P0(), run = (over, lent, day) => go(P, F[1], { over, lent }, "base", day); assert.strictEqual(G.crateLent(P, D), false);
  run("home", true); assert.strictEqual(G.crateLent(P, D), false, "沒過不算"); run("win", false); assert.strictEqual(G.crateLent(P, D), false, "沒借不算"); run("win", true); assert.strictEqual(G.crateLent(P, D), true); assert.strictEqual(G.crateLent(P, D2), false, "換日再借");
  run("win", false, D2); assert.strictEqual(G.crateLent(P, D2), false, "昨天的記號要清掉");
});
T("新的還沒走，舊的走過 B3 才有的東西還在", () => { const P = P0(); P.cellar.best = 3; go(P, F[1], {}); assert.strictEqual(P.cellar.best, 3); assert.strictEqual(P.cellar.walk.best, 1); });
T("昨天的每日場景，過了早上五點才算（壹起下去斷線，12-25）：該給的給壹次；今天的那場照樣拿得到、也不會多拿壹次", () => {
  const Y = Object.assign(J(F[1]), { id: "y" }), N = Object.assign(J(F[1]), { id: "n" }), end = (P, sc, from) => G.crateSettle(P, sc, res({}), { day: D2, from, when: "today" }), got = o => o.insp.filter(x => x.why === "today").length;
  for (const first of [true, false]) { const P = P0(); let n = 0; if (first) n += got(end(P, N, D2)); const y = end(P, Y, D); assert.ok(y.today && got(y) === 1, "昨天的補得到"); assert.strictEqual(y.floor, null, "每日場景不算走過那層"); assert.strictEqual(got(end(P, Y, D)), 0, "同壹個場景只給壹次"); n += got(end(P, N, D2)); assert.strictEqual(n, 1, "今天的剛好壹次"); assert.strictEqual(P.cellar.pay.today, "n"); }
  const Q = P0(); assert.strictEqual(got(go(Q, Y, {}, "today", D)), 1); assert.strictEqual(got(end(Q, Y, D)), 0, "昨天自己走過了，壹起的那場不再給"); assert.strictEqual(got(end(P0(), N, undefined)), 1, "沒寫出發那天的照今天算");
});
T("還走不到的那層：今天的場景進得去、有獎勵，但是不算走過那層；常設的跳著走也不算", () => { const P = P0(), o = go(P, Object.assign(J(F[4]), { id: "t4" }), {}, "today"); assert.ok(o.today && sum(o) > 0); assert.strictEqual(P.cellar.best, 0); assert.strictEqual(o.floor, null); const q = go(P, F[3], {}); assert.strictEqual(q.floor, null); assert.strictEqual(P.cellar.best, 0); assert.strictEqual(G.crateWalk(P).best, 0); });
T("每天拿得到的有上限：今天的場景一天一次；走過的再過最多 againDay 次；換日再來", () => {
  const P = P0(), t = Object.assign(J(F[1]), { id: "tt" }); P.cellar.walk = { best: 1, done: { 1: D } }; const a = go(P, t, {}, "today"); assert.ok(a.insp.some(x => x.why === "today")); assert.strictEqual(a.items.length, 1); const b = go(P, t, {}, "today"); assert.ok(!b.insp.some(x => x.why === "today")); assert.strictEqual(b.items.length, 0);
  let n = 0; for (let i = 0; i < 20; i++) n += sum(go(P, t, {}, "today")) + sum(go(P, F[1], { how: "push" })); assert.ok(n <= X.first + X.way + X.againDay * X.again, "多刷了 " + n); assert.ok(go(P, t, {}, "today", D2).today);
});
T("同一場只算一次：斷線回來、重複送都不會多拿", () => { const P = P0(), r = res(); G.crateSettle(P, F[1], r, { day: D, when: "base" }); const was = J(P), o = G.crateSettle(P, F[1], r, { day: D, when: "base" }); assert.ok(o.dup); assert.deepStrictEqual(J(P), was); });
T("參觀者的本事：怕黑多扣、探險燈少扣；力氣加在力氣最大的那隻，最少 1、最多滿；找朋友走完看懂壹句", () => {
  const loss = f => { const P = P0(); f(P); return go(P, F[1], { san0: 50, san: 45 }).sanLoss; }, base = loss(() => {}); const X2 = G.cellarDarkLoss; assert.strictEqual(typeof X2, "function"); assert.strictEqual(base, 5);
  const flaw = G.FLAWS.find(x => x.cellarSan), P = P0(); P.flaw = flaw.id; assert.ok(G.cellarDarkLoss(P, 5) > 0); assert.strictEqual(go(P, F[1], { san0: 50, san: 45 }).sanLoss, 5 + G.cellarDarkLoss(P, 5));
  const c = [{ pw: 2 }, { pw: 3 }]; assert.deepStrictEqual(J(G.crewBoost(J(c), 1)).map(u => u.pw), [2, 4]); assert.deepStrictEqual(J(G.crewBoost(J(c), -1)).map(u => u.pw), [2, 2]); assert.deepStrictEqual(J(G.crewBoost([{ pw: 1 }], -1)), [{ pw: 1 }]); const max = G.NUM.cellarBoard.powerMax; assert.deepStrictEqual(J(G.crewBoost([{ pw: max }, { pw: 1 }], 1)).map(u => u.pw), [max, 2]);
  const Q = P0(), a = go(Q, F[1], { players: 2 }); assert.strictEqual(a.line, "coop_dust"); assert.ok(Q.understood.coop_dust); assert.ok(!go(Q, F[1], { players: 2 }).line, "同壹句不重複"); assert.ok(!go(P0(), F[1], { players: 1, npc: true }).line, "旅客不算朋友"); assert.ok(G.crateGot(a).some(x => x.k === "line"));
});
T("試煉壹起下去：編號伺服器認得、牠的不安照人數加；館友在旁邊好過壹點、旅客不算、只加壹次；劇情的房間不加", () => {
  const T = G.TRIAL_ROOMS, ids = T.map(r => G.scRoomScene(r, "", true).id); assert.strictEqual(new Set(ids).size, T.length); ids.forEach((id, i) => { assert.strictEqual(id, "room:" + T[i].id); assert.ok(id.length <= 40); });
  const m = id => ({ id, name: id, san: 50, skills: {}, bag: [], crew: [G.crewUnit({ key: "k", pick: { 稀有度: "普通", 心情: "生氣", 顏色: "紅", 帽子: "沒有", 姿勢: "站著" } })] }), hp = n => G.bdMain(G.bpOpen(G.scRoomScene(T[0], "", true), { id: "r", members: Array.from({ length: n }, (_, i) => m("u" + i)), npcs: [], seed: 5 }).s)[0].hpMax; assert.strictEqual(hp(3), Math.round(hp(1) * (1 + G.NUM.cellarBoard.party.hp * 2)));
  const P = P0(), S = G.NUM.shop, open = r => { P.cellar.run = { floor: 1, idx: 0, team: [], used: {}, log: [], extra: { id: r.id, trial: r.skill || undefined, choices: r.choices } }; return P.cellar.run.extra; };
  let ex = open(T[0]); const sk = T[0].choices.findIndex(c => c.check.type === "skill"), pw = T[0].choices.findIndex(c => c.check.type === "power"); assert.strictEqual(G.trialHelp(P, 0), 0); assert.strictEqual(G.trialHelp(P, 2), 2 * S.trialMate); assert.strictEqual(ex.choices[sk].check.mod, (T[0].choices[sk].check.mod || 0) + 2 * S.trialMate); if (pw >= 0) assert.strictEqual(ex.choices[pw].check.target, T[0].choices[pw].check.target - 2); assert.strictEqual(G.trialHelp(P, 2), 0, "只加壹次");
  open(T[0]); assert.strictEqual(G.trialHelp(P, 9), S.trialMateMax); assert.ok(!T[0].choices[sk].check.mod, "原本的資料不能被改到"); open({ id: "x", choices: T[0].choices }); assert.strictEqual(G.trialHelp(P, 2), 0);
});
T("人多多一點：每多一個真人多 mate、有上限、一天一次；旅客不算", () => { const m = (n, npc) => { const P = P0(), o = go(P, F[1], { players: n, npc }); return (o.insp.find(x => x.why === "mate") || { n: 0 }).n; }; assert.deepStrictEqual([m(1), m(1, true), m(2), m(4), m(9)], [0, 0, X.mate, 3 * X.mate, X.mateMax * X.mate]); const P = P0(); go(P, F[1], { players: 4 }); assert.ok(!go(P, F[1], { players: 4 }).insp.some(x => x.why === "mate")); });
T("理智：回傳掉多少，不自己扣；不會加回來。受傷、道具照算；沒過也一樣", () => {
  const P = P0(), key = Object.keys(P.pepes)[0] || "k1"; if (!P.pepes[key]) P.pepes[key] = { n: 1 }; P.story = P.story || {}; const s0 = P.sanity, o = go(P, F[1], { over: "fail", settled: false, san0: 60, san: 52, hurt: [key, "沒有這隻"] }); assert.strictEqual(o.win, false); assert.strictEqual(o.sanLoss, 8); assert.strictEqual(P.sanity, s0); assert.deepStrictEqual(J(o.injured.map(x => x.key)), [key]); assert.ok(P.injured[key] > D); assert.strictEqual(sum(o), 0); assert.strictEqual(P.cellar.best, 0); assert.strictEqual(go(P, F[1], { san0: 40, san: 55 }).sanLoss, 0);
});
T("用說話過的守門記進 P.caps.talk（下一份不只是帽）：每種一次，推過、找到的不記，自由模式不記", () => {
  const talk = (o, p) => { const P = P0(p); go(P, F[1], o); go(P, F[1], o, "base", "2027-01-05"); return (P.caps || {}).talk || []; };
  assert.strictEqual(talk({ how: "talk" }).length, 1); assert.deepStrictEqual([...talk({ how: "push" })], []); assert.deepStrictEqual([...talk({ how: "talk" }, { free: true })], []);
});
T("深刻反省帽：只有真的沒過才記（P.caps.loss）；過了、自己先上去、走到試煉房間（room）、自由模式都不記", () => {
  const lost = (o, p) => { const P = P0(p); go(P, F[1], o); return (P.caps || {}).loss || null; }, no = { settled: false };
  assert.strictEqual(lost({ over: "fail", ...no }), 1); for (const over of ["win", "left", "gone", "room"]) assert.strictEqual(lost({ over, ...no }), null, over); assert.strictEqual(lost({ over: "fail", ...no }, { free: true }), null);
  const P = P0(); go(P, F[1], { over: "fail", ...no }); go(P, F[1], { over: "fail", ...no }, "base", "2027-01-05"); assert.strictEqual(P.caps.loss, 1); // 兩次還是一份
});
T("怪的、壞的箱子送鴨舌帽的材料（P.caps.odd、bad）：沒過也算、走完又逛才翻到的也算；好的箱子、自由模式不記", () => {
  const box = (o, p) => { const P = P0(p); go(P, F[1], o); return [P.caps.odd, P.caps.bad]; };
  assert.deepStrictEqual(box({ chest: "odd" }), [1, 0]); assert.deepStrictEqual(box({ chest: "bad", over: "left", settled: false }), [0, 1]); assert.deepStrictEqual(box({ chest: "good" }), [0, 0]); assert.deepStrictEqual(box({}), [0, 0]); assert.deepStrictEqual(box({ chest: "odd" }, { free: true }), [0, 0]);
  const P = P0(), r = { san0: 60, san: 60 }, g = go(P, F[1], r); assert.strictEqual(P.caps.odd, 0); G.crateMore(P, g, Object.assign({}, r, { chest: "odd" }), { day: D }); assert.strictEqual(P.caps.odd, 1);
});
T("一起下去：從那一場拿出每個人自己的那份；先上去的不算過；旅客不算人數", () => {
  const crew = o => [G.crewUnit({ key: o + "-a", pick: G.fromKey(Object.keys(P0().pepes)[0] || "普通|開心|紅|沒有|站著|沒有|沒有") })], run = G.bpOpen(F[1], { id: "r1", members: ["甲", "乙"].map(n => ({ id: n, name: n, san: 50, skills: {}, bag: ["cocoa"], crew: crew(n) })), npcs: [], seed: 5 }), s = run.s;
  s.over = "win"; s.how = "push"; s.settled = true; s.marks = ["a=b"]; s.players[0].san = 44; s.players[1].used = ["cocoa"]; const pe = s.units.find(u => u.kind === "pepe" && u.owner === "乙"); pe.down = true; const a = G.crateMine(s, "甲"), b = G.crateMine(s, "乙");
  assert.deepStrictEqual([a.san0 - a.san, a.hurt.length, a.players, a.over], [6, 0, 2, "win"]); assert.deepStrictEqual(J([b.used, b.hurt]), [["cocoa"], [pe.key]]); assert.strictEqual(G.crateMine(s, "丙"), null);
  s.players[1].away = true; const c = G.crateMine(s, "乙"), P = P0(), o = G.crateSettle(P, F[1], Object.assign({ id: "r1" }, c), { day: D, when: "base" }); assert.strictEqual(o.win, false); assert.strictEqual(P.cellar.best, 0); assert.deepStrictEqual(J(G.crateMarks(P)), []);
});
T("圖鑑：安靜下來的都記；守門第一次掉東西；怎麼過的各一格，每格第一次給一點", () => {
  const P = P0(), a = go(P, F[1], { how: "push" }), b = go(P, F[1], { how: "talk" }), c = go(P, F[1], { how: "talk" }), id = F[1].put.find(p => p.foe && !p.extra).foe; assert.ok(a.foes.includes(id)); assert.ok(P.cellar.foes[id]); assert.deepStrictEqual(Object.keys(P.cellar.how[id]).sort(), ["push", "talk"]); assert.ok(b.insp.some(x => x.why === "way") && !c.insp.some(x => x.why === "way")); assert.strictEqual(b.foes.length, 0);
});
T("守門掉的帽子：第壹次過才掉、打開帽子；同壹隻不重複記圖鑑；再掉就多壹頂（決定 0231）", () => {
  const P = P0(), a = go(P, F[1], { how: "push" }), b = go(P, F[1], { how: "find" }); assert.deepStrictEqual(J(a.drops), ["foe-f1g"]); assert.strictEqual(b.drops.length, 0); assert.ok(P.limited.got["foe-f1g"]); assert.ok(G.isUnlocked(P, "帽子", "紙箱頂"));
  assert.ok(!G.foeLog(P, "f1g"), "記過了"); assert.ok(!G.foeLog(P, "no-such-foe"), "不在清單的不記"); const n = G.hatCount(P, "紙箱頂").hand; G.foeDrop(P, "f1g"); assert.strictEqual(G.hatCount(P, "紙箱頂").hand, n + 1);
});
T("入口頁的過法：還沒過的不顯示；過了哪種亮哪種；剩幾種、換一種多給幾點；三種都過了；自由模式不寫靈感；沒有牠的不顯示", () => {
  const P = P0(), see = () => J(G.crateWays(P, F[1])); assert.strictEqual(G.crateWays(P, F[1]), null); go(P, F[1], { over: "lose", settled: false }); assert.strictEqual(G.crateWays(P, F[1]), null, "沒過不算");
  go(P, F[1], { how: "talk" }); assert.deepStrictEqual(see(), { ways: [{ k: "push", got: false }, { k: "find", got: false }, { k: "talk", got: true }], left: 2, more: X.way }); const i0 = P.insp, o = go(P, F[1], { how: "push" }); assert.strictEqual(o.insp.find(x => x.why === "way").n, X.way, "寫的真的會給"); assert.ok(P.insp > i0);
  go(P, F[1], { how: "find" }); assert.deepStrictEqual([see().left, see().more], [0, 0]); assert.strictEqual(G.crateWays(P, { put: [] }), null); assert.strictEqual(G.crateWays(P, null), null); assert.strictEqual(G.crateWays({}, F[1]), null);
  const Q = P0({ free: true }); go(Q, F[1], { how: "push" }); assert.strictEqual(G.crateWays(Q, F[1]).more, 0); const one = J(F[1]); one.ways = one.ways.filter(w => w.kind === "push"); assert.strictEqual(G.crateWays(P, one).ways.length, 1, "這場只有一種過法就只列一種");
});
T("做過的事留下來：記號存起來給場景看；八週後忘掉", () => { const P = P0(); go(P, F[1], { marks: ["coat=chair", "壞的"] }); assert.deepStrictEqual(J(G.crateMarks(P)), ["coat=chair"]); go(P, F[1], { marks: ["coat=box"] }); assert.deepStrictEqual(J(G.crateMarks(P)), ["coat=box"]); go(P, F[1], {}, "base", "2027-03-30"); assert.deepStrictEqual(J(G.crateMarks(P)), []); });
T("第壹次走完壹層的那句：只有第壹次說；舊的走過的人，講書和鑰匙的那三句不說", () => {
  const P = P0(), say = o => (G.crateGot(o).find(x => x.k === "floor") || {}).s; for (let f = 1; f <= 5; f++) { const t = G.cellarFloor(f).clear; assert.ok(t); assert.strictEqual(say(go(P, F[f], {})), t); assert.strictEqual(say(go(P, F[f], {})), undefined); }
  const Q = P0(); for (let f = 1; f <= 5; f++) Q.cellar.floorsDone[f] = "2026-11-20"; for (let f = 1; f <= 5; f++) { const w = G.CELLAR_REWARDS[f]; assert.strictEqual(say(go(Q, F[f], {})), w.key || w.book ? "" : G.cellarFloor(f).clear); }
});
T("再遇到守門：說的是上次的過法；沒過過、輸了、過了八週、不是守門，都不說", () => {
  const P = P0(), id = F[1].put.find(p => p.foe && !p.extra).foe, A = G.FOE_TEXT[id].again, say = (d = D) => G.crateAgain(P, F[1], d); assert.strictEqual(say(), ""); go(P, F[1], { over: "lose", settled: false, how: "push" }); assert.strictEqual(say(), "");
  go(P, F[1], { how: "push" }); assert.strictEqual(say(), A.push); go(P, F[1], { how: "talk" }); assert.strictEqual(say(), A.talk); go(P, F[1], { how: "push" }, "base", D2); assert.strictEqual(say(D2), A.push, "用過的過法再用壹次，也算最近壹次");
  assert.strictEqual(say("2027-03-30"), ""); assert.deepStrictEqual(J(G.crateMarks(P)), []); assert.strictEqual(G.crateAgain(P, F[2], D), ""); assert.strictEqual(G.crateAgain({}, F[1], D), ""); assert.strictEqual(G.crateAgain(P, { put: [] }, D), "");
  const Q = P0(); Q.cellar.how = { [id]: { push: "2026-12-20", find: "2026-12-22" } }; assert.strictEqual(G.crateAgain(Q, F[1], D), A.find, "記號是 12-23 才有的：更早過的看最晚的那天");
});
T("怪物名單：五層各兩隻以上、壹隻守門；每隻都有名字、在新的地下會動", () => { assert.strictEqual(new Set(G.CELLAR_FOES.map(f => f.id)).size, 15); for (let f = 1; f <= 5; f++) { const L = G.CELLAR_FOES.filter(x => x.floor === f); assert.strictEqual(L.filter(x => x.boss).length, 1); assert.ok(L.length >= 3); } G.CELLAR_FOES.forEach(f => { assert.ok(G.FOE_TEXT[f.id].name, f.id); assert.ok(G.BD_FOES[f.id], f.id); }); });
T("守門的話：五個都有三句、不超過 30 字、沒有不能寫的字", () => { for (let f = 1; f <= 5; f++) { const A = (G.FOE_TEXT["f" + f + "g"] || {}).again; assert.deepStrictEqual(Object.keys(A), ["push", "find", "talk"]); for (const t of Object.values(A)) { assert.ok([...t].length <= 30, t); assert.ok(!/倒下|打倒|流血|死掉|蛙|一/.test(t), t); } } });
T("任務認得：今天走到第幾層、有沒有帶旅客", () => { const P = P0(); go(P, F[3], { over: "left", settled: false, npc: true }); assert.deepStrictEqual(J(P.cellar.coopDeep), { date: D, floor: 3 }); assert.strictEqual(P.cellar.coopNpc.date, D); go(P, F[1], {}); assert.strictEqual(P.cellar.coopDeep.floor, 3); });
T("自由模式：沒有靈感、不受傷、不扣理智；壞存檔不會當掉；舊存檔沒有新欄位也可以", () => { const P = P0({ free: true }), i = P.insp, o = go(P, F[1], { san0: 60, san: 1 }); assert.strictEqual(sum(o), 0); assert.strictEqual(o.sanLoss, 0); assert.strictEqual(P.insp, i); for (const b of [null, {}, { cellar: null }]) assert.strictEqual(G.crateSettle(b, F[1], res(), { day: D, when: "base" }).ok, false); const Q = P0(); Object.assign(Q.cellar, { pay: "x", paid: 3, how: [], marks: null, scenes: 5 }); assert.ok(go(Q, F[1], {}).win); });
T("新存檔欄位存得起來、讀得回來", () => { const P = P0(); go(P, F[1], { marks: ["a=b"] }); const Q = J(P); assert.deepStrictEqual(Q.cellar, J(P.cellar)); });
T("給人看的層數只有壹個地方：新的地下打開以後看新的那本", () => { const P = P0(); P.cellar.best = 5; assert.strictEqual(G.cellarDeep(P), 0); go(P, F[1], {}); assert.strictEqual(G.cellarDeep(P), 1); assert.strictEqual(P.cellar.best, 5); assert.strictEqual(G.cellarDeep(null), 0); });
console.log(`新的地下怎麼算獎勵：${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
