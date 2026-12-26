// 拚經濟小遊戲「追加預算」（決定 0200）：node test/casino/casino_econ_card.test.cjs（npm test 也會跑）
// 卡（排程的、常備的）、機率讀 NUM、每壹步守恆、追加中不動錢、爆掉沒有油水、不能重擲、每日上限、凍結、換日自動收手、
// 換日結算（明天的政策、推市場景氣、壹人壹票、往下推要多人、週結果）、wmTick 吃推力、畫面資料、台詞不接卡名、簡單版還能用。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); G.casInSecret("測試用的祕密"); try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } finally { G.setRng(null); } };
const D1 = "2026-12-21", D2 = "2026-12-22"; // D1 是週壹
const fresh = (G, day = D1) => { const w = G.casWalletFix(G.casWalletNew(), day); G.casEconFix(w, day); return { w, house: G.casHouseFix(G.casHouseNew(), day).house }; };
const seq = (...xs) => { let i = 0; return () => xs[Math.min(i++, xs.length - 1)]; };
const sum = s => s.house.budget + s.house.sea + s.house.bankroll + s.w.chips;
const same = (a, b, m) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), m); // 打包的陣列跟這裡的不同 realm
const WIN = () => 0, LOSE = () => 0.999;
const rOf = (G, r) => (r + 0.5) / (G.NUM.casino.econCard.sinkR + 1); // 讓沉的 r 剛好是某個整數

T("今天的卡：排程寫的 3 張合格就用；不合格用常備卡（3 張不重複、同壹天壹樣）；市場照卡、沒寫照政策效果", G => {
  const C = G.NUM.casino.econCard;
  const pol = [{ title: "港口加開夜班", line: "碼頭的燈多亮了兩個小時。", fx: "tourism", market: "tourism" }, { title: "學校多壹間教室", line: "走廊盡頭多了壹扇門。" }, { title: "老街修屋頂", line: "工人在雨停的空檔爬上去。", fx: "cellar" }];
  const a = G.casEconCards(D1, pol);
  same(a.map(c => c.tier), C.tiers.map(t => t.key));
  assert.ok(a.every(c => !c.stock));
  same(a.map(c => c.market), ["tourism", C.push.fallback, C.fxMarket.cellar]);
  const bad = G.casEconCards(D1, [pol[0], pol[1], { title: "這個標題超過了十四個字所以不合格的", line: "壹句" }]);
  assert.ok(bad.every(c => c.stock), "有壹張不合格就整組用常備卡");
  assert.strictEqual(new Set(bad.map(c => c.title)).size, 3);
  same(G.casEconCards(D1, null), bad, "同壹天常備卡壹樣");
  for (let i = 0; i < 30; i++) { const d = G.casAddDays(D1, i), c = G.casEconCards(d, null); assert.strictEqual(new Set(c.map(x => x.title)).size, 3, d); assert.ok(c.every(x => G.CAS_ECON.policies.includes(x.title) || G.CAS_ECON.stockCards.some(y => y.title === x.title)), d); }
  assert.ok(!G.casEconCardOk({ title: "壹", line: "壹", market: "moon" }) && !G.casEconCardOk({ title: "壹", line: "壹", fx: "rich" }));
});
T("機率讀 NUM：第壹關照 p1，之後照這張卡的 q（險卡最後壹關加 topOdds）；超過關數是 0", G => {
  const C = G.NUM.casino.econCard;
  C.tiers.forEach((t, i) => { assert.strictEqual(G.casEconOdds(i, 1), t.p1); for (let s = 2; s <= C.stages; s++) assert.strictEqual(G.casEconOdds(i, s), Math.min(95, t.q[s - 2] + (t.perk === "top" && s === C.stages ? t.topOdds : 0))); assert.strictEqual(G.casEconOdds(i, C.stages + 1), 0); });
});
T("開拚成功、追加成功：不動錢（只記在 w.ec.run）；撥款 ＝ a1 × 這張卡的倍數", G => {
  const C = G.NUM.casino.econCard, s = fresh(G), t0 = sum(s), b0 = s.house.budget;
  let r = G.casEconStart(s.w, s.house, D1, "u1", 2, null, WIN);
  assert.ok(r.ok && r.win && r.stage === 1 && r.pend === C.tiers[2].a1); assert.strictEqual(sum(s), t0); assert.strictEqual(s.house.budget, b0);
  r = G.casEconMore(s.w, s.house, D1, "u1", WIN);
  assert.ok(r.ok && r.win && r.stage === 2 && r.pend === Math.floor(C.tiers[2].a1 * C.tiers[2].mult)); assert.strictEqual(sum(s), t0);
  assert.strictEqual(s.w.ec.n, 1, "追加不算次數");
});
T("收手：博物館資金 → 莊家，守恆；記壹次成功；同壹次不能收兩次", G => {
  const C = G.NUM.casino.econCard, s = fresh(G), t0 = sum(s), h0 = s.house.bankroll, b0 = s.house.budget;
  G.casEconStart(s.w, s.house, D1, "u1", 1, null, WIN); G.casEconMore(s.w, s.house, D1, "u1", WIN);
  const pend = Math.floor(C.tiers[1].a1 * C.tiers[1].mult), r = G.casEconStop(s.w, s.house, D1, "u1", LOSE);
  assert.ok(r.ok && r.amount === pend && r.stage === 2);
  assert.strictEqual(s.house.bankroll, h0 + pend); assert.strictEqual(s.house.budget, b0 - pend); assert.strictEqual(sum(s), t0);
  assert.strictEqual(s.w.ec.wins, 1); assert.strictEqual(s.house.act.econWin, 1); assert.strictEqual(s.w.ec.run, null);
  assert.ok(!G.casEconStop(s.w, s.house, D1, "u1", LOSE).ok, "不能再收壹次");
  assert.ok(!G.casEconMore(s.w, s.house, D1, "u1", WIN).ok, "收手後不能追加");
});
T("追加爆掉：撥款沒下來、莊家沉 r × losePer 到海底、沒有油水、守恆；記爆掉", G => {
  const E = G.NUM.casino.econ, s = fresh(G);
  G.casEconStart(s.w, s.house, D1, "u1", 0, null, WIN);
  const t0 = sum(s), sea0 = s.house.sea, chips0 = s.w.chips, b0 = s.house.budget;
  const r = G.casEconMore(s.w, s.house, D1, "u1", seq(0.999, rOf(G, 20), 0));
  assert.ok(r.ok && r.bust && !r.win && r.lost > 0);
  assert.strictEqual(s.house.sea, sea0 + 20 * E.losePer); assert.strictEqual(s.w.chips, chips0, "爆掉沒有油水"); assert.strictEqual(s.house.budget, b0);
  assert.strictEqual(sum(s), t0); assert.strictEqual(s.house.act.econBust, 1); assert.strictEqual(s.w.ec.run, null);
});
T("追加爆掉：錢沒撥下來，對世界的效果照爆掉前那筆的 bustWorld% 記；第壹關失敗記 0；最高關只算收手的（決定 0205）", G => {
  const C = G.NUM.casino.econCard, t = C.tiers[1], s = fresh(G), half = Math.floor(t.a1 * C.bustWorld / 100);
  G.casEconStart(s.w, s.house, D1, "u1", 1, null, WIN);
  const b0 = s.house.budget, r = G.casEconMore(s.w, s.house, D1, "u1", LOSE);
  assert.ok(r.bust && half > 0 && r.world === half); assert.strictEqual(s.house.budget, b0, "錢沒動");
  assert.strictEqual(s.house.ecd.c[1].paid, half); assert.strictEqual(s.house.ecw.paid, half); assert.strictEqual(s.house.ecd.top, 0);
  assert.ok(r.lines.some(l => l.includes(C.bustWorld + "%")), "畫面要說外面照樣動");
  G.casEconStart(s.w, s.house, D1, "u1", 1, null, LOSE);
  assert.strictEqual(s.house.ecw.paid, half, "第壹關失敗不加"); assert.strictEqual(s.house.ecw.n, 2);
  const all = JSON.stringify([G.CAS_ECON.cardHelp, G.CAS_ECON.ui, G.CAS_ECON.weekNote]);
  assert.ok(!all.includes("壹半") || C.bustWorld === 50, "說明寫「壹半」，改 bustWorld 要壹起改字");
});
T("穩卡保底：對世界的效果取保底和 bustWorld% 大的那個，只記壹次", G => {
  const C = G.NUM.casino.econCard, t = C.tiers[0], s = fresh(G);
  G.casEconStart(s.w, s.house, D1, "u1", 0, null, WIN); G.casEconMore(s.w, s.house, D1, "u1", WIN);
  const r = G.casEconMore(s.w, s.house, D1, "u1", LOSE);
  assert.ok(r.bust && r.floor > 0); assert.strictEqual(s.house.ecw.n, 1);
  assert.strictEqual(s.house.ecw.paid, Math.max(G.casEconFloor(0, 2), Math.floor(Math.floor(t.a1 * t.mult) * C.bustWorld / 100)));
});
T("換門檻：since 之前的週照舊門檻（prev），那週起用新的", G => {
  const K = G.NUM.casino.econCard.week, p = { a: 1, b: 1, c: 1 }, idx = Math.floor((K.good + K.prev.good) / 2), W = wk => ({ wk, n: K.minRuns, paid: idx * K.minRuns, p });
  assert.strictEqual(G.casEconWeekRes(W("2026-12-14")), "up"); assert.strictEqual(G.casEconWeekRes(W(K.since)), "flat");
  assert.strictEqual(G.casEconCardView(fresh(G).w, fresh(G).house, "2026-12-20").week.good, K.prev.good);
});
T("第壹關失敗：跟簡單版壹樣，沉到海底或撈到油水（同額），守恆", G => {
  const E = G.NUM.casino.econ;
  let s = fresh(G), t0 = sum(s), c0 = s.w.chips;
  let r = G.casEconStart(s.w, s.house, D1, "u1", 1, null, seq(0.999, rOf(G, 10), 0));
  assert.ok(r.ok && !r.win && r.loot === 10 * E.losePer && s.w.chips === c0 + r.loot && sum(s) === t0);
  s = fresh(G); t0 = sum(s);
  r = G.casEconStart(s.w, s.house, D1, "u1", 1, null, seq(0.999, rOf(G, 10), 0.999));
  assert.ok(r.ok && !r.win && r.loot === 0 && r.sink === 10 * E.losePer && sum(s) === t0);
});
T("每日上限、還沒收手不能再開、壞的卡號什麼都不改", G => {
  const E = G.NUM.casino.econ, s = fresh(G);
  G.casEconStart(s.w, s.house, D1, "u1", 0, null, WIN);
  const before = JSON.stringify([s.w, s.house]);
  let r = G.casEconStart(s.w, s.house, D1, "u1", 1, null, WIN);
  assert.ok(!r.ok && r.reason === G.CAS_ECON.cardBusy); assert.strictEqual(JSON.stringify([s.w, s.house]), before);
  G.casEconStop(s.w, s.house, D1, "u1", LOSE);
  assert.ok(!G.casEconStart(s.w, s.house, D1, "u1", 7, null, WIN).ok);
  for (let i = 1; i < E.perDay; i++) { G.casEconStart(s.w, s.house, D1, "u1", 0, null, LOSE); }
  r = G.casEconStart(s.w, s.house, D1, "u1", 0, null, WIN);
  assert.ok(!r.ok && r.reason === G.CAS_ECON.none);
  assert.strictEqual(G.casEconCardView(s.w, s.house, D1).left, 0);
});
T("最多到第 stages 關，超過只能收手；凍結時不能追加、收手只撥 freezeKeep%", G => {
  const C = G.NUM.casino.econCard, E = G.NUM.casino.econ, s = fresh(G);
  G.casEconStart(s.w, s.house, D1, "u1", 0, null, WIN);
  for (let i = 2; i <= C.stages; i++) assert.ok(G.casEconMore(s.w, s.house, D1, "u1", WIN).win);
  const r = G.casEconMore(s.w, s.house, D1, "u1", WIN);
  assert.ok(!r.ok && r.reason === G.CAS_ECON.cardTop);
  assert.ok(s.w.ec.run.pend <= C.runCap);
  s.house.budget = 0;
  const t = fresh(G); t.house.budget = 0;
  G.casEconStart(t.w, t.house, D1, "u1", 1, null, WIN);
  assert.ok(!G.casEconMore(t.w, t.house, D1, "u1", WIN).ok, "凍結不能追加");
  const t0 = sum(t), x = G.casEconStop(t.w, t.house, D1, "u1", LOSE);
  assert.ok(x.frozen && x.amount === Math.floor(C.tiers[1].a1 * E.freezeKeep / 100) && sum(t) === t0);
});
T("博物館資金低於 tightAt：撥款照剩多少打折、說預算吃緊；還能追加；守恆（決定 0202）", G => {
  const C = G.NUM.casino.econCard, E = G.NUM.casino.econ, t = fresh(G); t.house.budget = E.tightAt / 2;
  G.casEconStart(t.w, t.house, D1, "u1", 1, null, WIN);
  const t0 = sum(t), x = G.casEconStop(t.w, t.house, D1, "u1", LOSE);
  assert.ok(!x.frozen && x.tight === 50 && x.amount === Math.floor(C.tiers[1].a1 / 2) && sum(t) === t0, JSON.stringify({ tight: x.tight, amount: x.amount }));
  assert.ok(x.lines.some(l => l.includes("吃緊") && l.includes("50%")));
  const u = fresh(G); u.house.budget = E.tightAt / 2; G.casEconStart(u.w, u.house, D1, "u1", 1, null, WIN); assert.ok(G.casEconMore(u.w, u.house, D1, "u1", WIN).ok, "吃緊還能追加（只有 ≤ 0 才不能）");
});
T("打折壹天只算壹次：同壹天第壹筆撥款鎖住，後面的人資金變了也打壹樣的折；隔天重算；畫面只讀不鎖（決定 0202）", G => {
  const E = G.NUM.casino.econ, h = { budget: E.tightAt * 0.8 };
  assert.strictEqual(G.casEconBudgetPct(h, D1), 80); assert.ok(!h.ecbp, "沒 lock 不寫");
  assert.strictEqual(G.casEconBudgetPct(h, D1, true), 80); h.budget = E.tightAt * 0.3;
  assert.strictEqual(G.casEconBudgetPct(h, D1, true), 80, "同壹天照第壹筆"); assert.strictEqual(G.casEconBudgetPct(h), 30, "不給日子就看現在");
  const D2 = new Date(Date.parse(D1 + "T00:00:00Z") + 86400000).toISOString().slice(0, 10); assert.strictEqual(G.casEconBudgetPct(h, D2, true), 30, "隔天重算");
});
T("換日還沒收手：下次碰到就自動收手，算在那天；不會重擲", G => {
  const C = G.NUM.casino.econCard, s = fresh(G);
  G.casEconStart(s.w, s.house, D1, "u1", 1, null, WIN);
  const t0 = sum(s), h0 = s.house.bankroll;
  const r = G.casEconStart(s.w, s.house, D2, "u1", 0, null, LOSE);
  assert.ok(r.auto && r.auto.amount === C.tiers[1].a1, "自動收手");
  assert.strictEqual(s.house.bankroll - h0, C.tiers[1].a1 - (r.sink === undefined ? 0 : 0) + (r.loot ? -r.loot : 0) - (r.sink || 0));
  assert.strictEqual(sum(s), t0);
  assert.strictEqual(s.w.ec.n, 1, "D2 那次照算");
});
T("昨天沒收手，換日後按收手、追加：昨天那場照數收手、不擲，而且壹定寫得回去（以前回 ok: false，伺服器不寫回，網頁就壹直卡在那場）", G => {
  for (const op of ["casEconStop", "casEconMore"]) {
    const C = G.NUM.casino.econCard, s = fresh(G); G.casEconStart(s.w, s.house, D1, "u1", 1, null, WIN);
    const v = G.casEconCardView(s.w, s.house, D2, null); assert.strictEqual(v.run.today, false); assert.strictEqual(v.run.canMore, false, "昨天的不能追加");
    const h0 = s.house.bankroll, t0 = sum(s), r = G[op](s.w, s.house, D2, "u1", LOSE);
    assert.strictEqual(r.ok, true, op + "：回沒辦法就不會寫回"); assert.strictEqual(r.amount, C.tiers[1].a1); assert.strictEqual(s.house.bankroll - h0, C.tiers[1].a1); assert.strictEqual(sum(s), t0, "錢只是搬家");
    const x = G.casEconRes(op === "casEconMore" ? "more" : "stop", r); assert.strictEqual(x.op, "stop", "網頁照收手演"); assert.ok(!x.win && !x.bust && /自動收手/.test(x.auto) && Array.isArray(x.lines));
    assert.strictEqual(G.casEconCardView(s.w, s.house, D2, null).run, null, "回得到選卡"); assert.strictEqual(s.w.ec.n, 0, "不用掉今天的次數");
    const again = G[op](s.w, s.house, D2, "u1", WIN); assert.ok(!again.ok && !again.auto, "再按壹次就真的沒有在拚的");
  }
});
T("之前開的那場：畫面寫多少就撥多少，都照開拚那天算；今天的卡照今天的政策（12-25）", G => {
  for (const fx of ["grant", "tighten"]) for (const at of [D1, D2]) {
    const s = fresh(G), pol = { idx: 0, fx, day: at }; if (at === D1) s.house.pol = pol; // 政策哪天來的：開拚那天就有，或是隔天才來
    G.casEconStart(s.w, s.house, D1, "u1", 1, null, WIN); const day0 = G.casEconCardView(s.w, s.house, D1, null).run; s.house.pol = pol;
    const v = G.casEconCardView(s.w, s.house, D2, null), h0 = s.house.bankroll, r = G.casEconStop(s.w, s.house, D2, "u1", LOSE);
    assert.strictEqual(r.amount, v.run.pend, fx + at); assert.strictEqual(s.house.bankroll - h0, v.run.pend); same([v.run.pend, v.run.nextPend, v.run.floor, v.run.perkText], [day0.pend, day0.nextPend, day0.floor, day0.perkText], "跟開拚那天看到的一樣");
    if (at === D2) assert.notStrictEqual(v.cards[1].pend, v.run.pend, "今天的卡照今天的政策");
  }
});
T("昨天那場自動收手，不會把今天鎖住的撥款成數改掉", G => {
  const E = G.NUM.casino.econ, s = fresh(G); G.casEconStart(s.w, s.house, D1, "u1", 1, null, WIN);
  s.house.budget = E.tightAt * 0.8; assert.strictEqual(G.casEconBudgetPct(s.house, D2, true), 80);
  s.house.budget = E.tightAt * 0.3; G.casEconStop(s.w, s.house, D2, "u1", WIN);
  assert.strictEqual(G.casEconBudgetPct(s.house, D2, true), 80, "今天的人照舊打壹樣的折");
});
T("換日結算：撥最多的卡 → 明天的政策（名字照卡）；推力壹人壹票、人少打折、往下推要多人", G => {
  const C = G.NUM.casino.econCard, P = C.push, s = fresh(G);
  const cards = G.casEconCards(D1, [{ title: "港口加開夜班", line: "碼頭的燈。", fx: "tourism", market: "tourism" }, { title: "學校多壹間教室", line: "多壹扇門。", fx: "grant", market: "school" }, { title: "老街修屋頂", line: "雨停了。", fx: "cellar", market: "arts" }]);
  // 卡 2（險）三個人都追加到第 3 關收手：成績很高 → 推 +max；卡 0 壹個人收第壹關 → 照人數打折
  for (const u of ["a", "b", "c"]) { G.casEconStart(s.w, s.house, D1, u, 2, cards, WIN); G.casEconMore(s.w, s.house, D1, u, WIN); G.casEconMore(s.w, s.house, D1, u, WIN); G.casEconStop(s.w, s.house, D1, u, LOSE); s.w.ec.n = 0; }
  G.casEconStart(s.w, s.house, D1, "d", 0, cards, WIN); G.casEconStop(s.w, s.house, D1, "d", LOSE); s.w.ec.n = 0;
  // 卡 1 壹個人故意爆掉 → 成績很低，但只有壹個人，不往下推
  G.casEconStart(s.w, s.house, D1, "e", 1, cards, WIN); G.casEconMore(s.w, s.house, D1, "e", LOSE);
  const out = G.casEconDaily(s.house, D2);
  assert.ok(out && out.pol && out.pol.fx === "cellar" && out.pol.name === "老街修屋頂" && out.pol.day === D1);
  assert.strictEqual(G.casPolicyView(s.house, D2).name, "老街修屋頂");
  assert.strictEqual(s.house.ecp.day, D2);
  assert.strictEqual(s.house.ecp.v.arts, P.max);
  const s0 = Math.max(-1, Math.min(1, (C.tiers[0].a1 - P.mid) / P.half));
  assert.ok(Math.abs(s.house.ecp.v.tourism - Math.round(P.max * s0 / P.full * 1000) / 1000) < 1e-9, "壹個人 ÷ full");
  assert.ok(!("school" in s.house.ecp.v), "壹個人不能往下推");
  assert.strictEqual(s.house.ecd.day, D2, "今天的重新開始");
});
T("往下推：至少 downPeople 人都拚得爛才推 −max", G => {
  const C = G.NUM.casino.econCard, s = fresh(G), cards = G.casEconCards(D1, null);
  for (let i = 0; i < C.push.downPeople; i++) { G.casEconStart(s.w, s.house, D1, "p" + i, 1, cards, WIN); G.casEconMore(s.w, s.house, D1, "p" + i, LOSE); s.w.ec.n = 0; }
  G.casEconDaily(s.house, D2);
  assert.strictEqual(s.house.ecp.v[cards[1].market], -C.push.max);
});
T("wmTick 吃推力：同壹天同樣的雜訊，有推力的市場景氣比較高；用過就清掉", G => {
  const mk = () => { const h = G.casHouseFix(G.casHouseNew(), D1).house; G.wmFix(h); h.mk.day = D1; return h; };
  const a = mk(), b = mk();
  b.ecp = { day: D2, v: { tourism: 0.1 }, c: 0.03 };
  G.wmTick(a, D2, {}); G.wmTick(b, D2, {});
  assert.ok(b.mk.b.tourism > a.mk.b.tourism + 0.05, `${b.mk.b.tourism} vs ${a.mk.b.tourism}`);
  assert.ok(b.mk.c > a.mk.c, "共同因子");
  assert.ok(b.mk.b.tech >= a.mk.b.tech, "共同因子讓別的市場也動壹點");
  assert.strictEqual(b.ecp, null);
  const c = mk(); c.ecp = { day: "2026-12-30", v: { tourism: 0.1 } }; G.wmTick(c, D2, {}); assert.strictEqual(c.mk.b.tourism, a.mk.b.tourism, "別天的不用");
});
T("換週：本週結果（好、普通、爛）存起來，好、爛推共同因子；人太少算普通", G => {
  const C = G.NUM.casino.econCard, cards = G.casEconCards(D1, null);
  const play = (s, n, ppl, stop) => { for (let i = 0; i < n; i++) { const u = "u" + (i % ppl); G.casEconStart(s.w, s.house, D1, u, 1, cards, WIN); for (let k = 1; k < stop; k++) G.casEconMore(s.w, s.house, D1, u, stop > 4 ? LOSE : WIN); G.casEconStop(s.w, s.house, D1, u, LOSE); s.w.ec.n = 0; s.w.ec.run = null; } };
  const nextMon = "2026-12-28";
  let s = fresh(G); play(s, C.week.minRuns, C.week.minPeople, 3); let o = G.casEconDaily(s.house, nextMon);
  assert.strictEqual(o.week.res, "up"); assert.strictEqual(s.house.ecw.res[D1], "up"); assert.strictEqual(s.house.ecp.c, C.week.cPush); assert.strictEqual(s.house.ecw.wk, nextMon); assert.strictEqual(s.house.ecw.n, 0);
  s = fresh(G); play(s, C.week.minRuns, C.week.minPeople, 5); o = G.casEconDaily(s.house, nextMon);
  assert.strictEqual(o.week.res, "down"); assert.strictEqual(s.house.ecp.c, -C.week.cPush);
  s = fresh(G); play(s, C.week.minRuns, 1, 3); o = G.casEconDaily(s.house, nextMon);
  assert.strictEqual(o.week.res, "flat", "人太少");
  s = fresh(G); assert.strictEqual(G.casEconDaily(s.house, D2), null, "沒人玩：什麼都不動");
});
T("莊家換日（casHouseFix）會叫 casEconDaily：政策換成昨天撥最多的卡", G => {
  const s = fresh(G);
  G.casEconStart(s.w, s.house, D1, "a", 0, null, WIN); G.casEconStop(s.w, s.house, D1, "a", LOSE);
  const fx = G.casEconCards(D1, null)[0].fx;
  G.casHouseFix(s.house, D2);
  if (fx) assert.ok(s.house.pol && s.house.pol.fx === fx && s.house.pol.idx === -1);
  assert.strictEqual(s.house.ecd.day, D2);
});
T("畫面資料：今天全館的進度人少不給；在拚的那次給下壹關機率和撥款；本週的段", G => {
  const C = G.NUM.casino.econCard, s = fresh(G);
  G.casEconStart(s.w, s.house, D1, "a", 2, null, WIN); G.casEconStop(s.w, s.house, D1, "a", LOSE); s.w.ec.n = 0;
  assert.strictEqual(G.casEconCardView(s.w, s.house, D1).today, null, "壹個人：不給");
  for (const u of ["b", "c"]) { G.casEconStart(s.w, s.house, D1, u, 1, null, WIN); G.casEconMore(s.w, s.house, D1, u, u === "b" ? WIN : LOSE); if (u === "b") G.casEconStop(s.w, s.house, D1, u, LOSE); s.w.ec.n = 0; }
  G.casEconStart(s.w, s.house, D1, "me", 1, null, WIN);
  const v = G.casEconCardView(s.w, s.house, D1);
  assert.ok(v.today && v.today.people === C.crowdMin && v.today.runs === 3 && v.today.bust === 1 && v.today.top === 2 && v.today.more === 2, JSON.stringify(v.today));
  assert.ok(v.run && v.run.stage === 1 && v.run.nextOdds === C.tiers[1].q[0] && v.run.nextPend === Math.floor(C.tiers[1].a1 * C.tiers[1].mult) && v.run.canMore);
  assert.strictEqual(v.cards.length, 3); assert.ok(v.cards.every(c => c.tierName && c.marketName && c.mult > 1));
  assert.ok(["up", "flat", "down"].includes(v.week.band) && v.week.ready === false);
});
T("台詞：失敗、爆掉的句子不接卡名；有照關數輪的句子；用「壹」", G => {
  const s = fresh(G), title = "港口加開夜班", cards = G.casEconCards(D1, [{ title, line: "燈。" }, { title: "學校多壹間教室", line: "門。" }, { title: "老街修屋頂", line: "雨。" }]);
  G.casEconStart(s.w, s.house, D1, "a", 0, cards, WIN);
  const b = G.casEconMore(s.w, s.house, D1, "a", seq(0.999, 0, 0));
  assert.ok(b.bust && b.lines.every(l => !l.includes(title)));
  s.w.ec.n = 0;
  const f = G.casEconStart(s.w, s.house, D1, "a", 0, cards, seq(0.999, 0, 0.999));
  assert.ok(!f.win && f.lines.every(l => !l.includes(title)));
  const E = G.CAS_ECON;
  for (let k = 1; k <= G.NUM.casino.econCard.stages; k++) assert.ok(E.cardOkBy[k] && E.cardOkBy[k].length >= 2, "成功 " + k);
  for (let k = 2; k <= G.NUM.casino.econCard.stages; k++) assert.ok(E.cardBustBy[k] && E.cardBustBy[k].length >= 2, "爆掉 " + k);
  const all = [].concat(...Object.values(E.cardOkBy), ...Object.values(E.cardBustBy), ...Object.values(E.cardFailBy));
  assert.ok(all.every(l => !l.includes("一")), "用壹");
});
T("簡單版還能用，跟小遊戲共用每天的次數", G => {
  const E = G.NUM.casino.econ, s = fresh(G);
  const r = G.casEconPlay(s.w, s.house, D1, seq(0.5, 0.3, 0.99));
  assert.ok(r.ok);
  G.casEconStart(s.w, s.house, D1, "a", 0, null, LOSE);
  assert.strictEqual(G.casEconCardView(s.w, s.house, D1).left, E.perDay - 2);
});
T("穩卡保底：第 2 關以後追加爆掉，還撥 floorPct% 的第 2 關撥款，守恆；第 1 關後爆掉沒有保底", G => {
  const C = G.NUM.casino.econCard, t = C.tiers[0], fl = Math.floor(t.a1 * t.mult * t.floorPct / 100);
  let s = fresh(G);
  G.casEconStart(s.w, s.house, D1, "a", 0, null, WIN);
  let r = G.casEconMore(s.w, s.house, D1, "a", seq(0.999, 0, 0));
  assert.ok(r.bust && r.floor === 0, "第 1 關後爆掉沒有保底");
  s = fresh(G); const t0 = sum(s), b0 = s.house.budget;
  G.casEconStart(s.w, s.house, D1, "a", 0, null, WIN); G.casEconMore(s.w, s.house, D1, "a", WIN);
  r = G.casEconMore(s.w, s.house, D1, "a", seq(0.999, 0, 0));
  assert.ok(r.bust && r.floor === fl, JSON.stringify(r.floor)); assert.strictEqual(b0 - s.house.budget, fl); assert.strictEqual(sum(s), t0);
  assert.strictEqual(s.w.ec.run, null); assert.strictEqual(s.w.ec.best || 0, 0, "保底不算自己的紀錄");
});
T("中卡跟風：今天全館這張卡追加成功、爆掉會加減下壹關成功率，夾 ±crowdMax；別張卡不受影響", G => {
  const C = G.NUM.casino.econCard, t = C.tiers[1], s = fresh(G);
  for (let i = 0; i < t.crowdMax + 3; i++) { G.casEconStart(s.w, s.house, D1, "u" + i, 1, null, WIN); G.casEconMore(s.w, s.house, D1, "u" + i, WIN); G.casEconStop(s.w, s.house, D1, "u" + i, LOSE); s.w.ec.n = 0; }
  assert.strictEqual(G.casEconBonus(s.house, D1, 1), t.crowdMax);
  assert.strictEqual(G.casEconBonus(s.house, D1, 0), 0);
  assert.strictEqual(G.casEconOdds(1, 2, G.casEconBonus(s.house, D1, 1)), t.q[0] + t.crowdMax);
  G.casEconStart(s.w, s.house, D1, "me", 1, null, WIN);
  assert.strictEqual(G.casEconCardView(s.w, s.house, D1).run.nextOdds, t.q[0] + t.crowdMax);
  assert.strictEqual(G.casEconBonus(s.house, D2, 1), 0, "換日歸零");
});
T("險卡翻身：最後壹關的倍數是 topMult，頂到 runCap", G => {
  const C = G.NUM.casino.econCard, t = C.tiers[2], s = fresh(G);
  G.casEconStart(s.w, s.house, D1, "a", 2, null, WIN);
  for (let k = 2; k < C.stages; k++) G.casEconMore(s.w, s.house, D1, "a", WIN);
  const before = s.w.ec.run.pend, v = G.casEconCardView(s.w, s.house, D1);
  assert.strictEqual(v.run.mult, t.topMult);
  G.casEconMore(s.w, s.house, D1, "a", WIN);
  assert.strictEqual(s.w.ec.run.pend, Math.min(C.runCap, Math.floor(before * t.topMult)));
});
T("自己的紀錄：歷來最高、今天最高、連續幾天有收手（斷壹天重算）；成就用的 st.econBest 跟著記", G => {
  const C = G.NUM.casino.econCard, s = fresh(G);
  G.casEconStart(s.w, s.house, D1, "a", 0, null, WIN); G.casEconMore(s.w, s.house, D1, "a", WIN); G.casEconMore(s.w, s.house, D1, "a", WIN); G.casEconStop(s.w, s.house, D1, "a", LOSE);
  let me = G.casEconCardView(s.w, s.house, D1).me;
  assert.ok(me.best === 3 && me.today === 3 && me.streak === 1 && s.w.st.econBest === 3, JSON.stringify(me));
  G.casEconStart(s.w, s.house, D2, "a", 0, null, WIN); G.casEconStop(s.w, s.house, D2, "a", LOSE);
  me = G.casEconCardView(s.w, s.house, D2).me;
  assert.ok(me.best === 3 && me.today === 1 && me.streak === 2, JSON.stringify(me));
  const D4 = "2026-12-24";
  G.casEconStart(s.w, s.house, D4, "a", 0, null, WIN); G.casEconStop(s.w, s.house, D4, "a", LOSE);
  assert.strictEqual(G.casEconCardView(s.w, s.house, D4).me.streak, 1, "斷了壹天");
  assert.strictEqual(G.casEconCardView(s.w, s.house, "2026-12-27").me.streak, 0, "好幾天沒收手");
});
T("常備卡多了虛構的館務，挑得到；卡的特殊規則文字都有", G => {
  const seen = new Set(); for (let i = 0; i < 60; i++) G.casEconCards(G.casAddDays(D1, i), null).forEach(c => seen.add(c.title));
  assert.ok(G.CAS_ECON.stockCards.filter(c => seen.has(c.title)).length >= 8, "60 天看得到大部分常備卡");
  assert.ok(G.CAS_ECON.stockCards.every(c => G.casEconCardOk(c)), "常備卡的格式跟排程的壹樣");
  const v = G.casEconCardView(fresh(G).w, fresh(G).house, D1);
  assert.ok(v.cards.every(c => c.perk && c.perkName && c.perkText && !c.perkText.includes("{")));
});
T("險卡翻身：最後壹關成功率加 topOdds，而且到第 4 關再追加是賺的；別的卡最後壹關不加", G => {
  const C = G.NUM.casino.econCard, t = C.tiers[2];
  assert.strictEqual(G.casEconOdds(2, C.stages), Math.min(95, t.q[C.stages - 2] + t.topOdds));
  assert.strictEqual(G.casEconOdds(2, C.stages - 1), t.q[C.stages - 3]);
  assert.strictEqual(G.casEconOdds(0, C.stages), C.tiers[0].q[C.stages - 2]);
  assert.ok(G.casEconOdds(2, C.stages) * t.topMult > 100, "最後壹步期望 > 收手");
  const s = fresh(G); G.casEconStart(s.w, s.house, D1, "a", 2, null, WIN);
  for (let k = 2; k < C.stages; k++) G.casEconMore(s.w, s.house, D1, "a", WIN);
  assert.strictEqual(G.casEconCardView(s.w, s.house, D1).run.nextOdds, G.casEconOdds(2, C.stages));
});
T("併進現有收藏：每週收藏記拚了幾次、追加到 deepAt 關的天數（壹天壹次）；賭場成就看收手的最高關；不動籌碼", G => {
  const C = G.NUM.casino.econCard, s = fresh(G), at = C.deepAt;
  G.casWalletFix(s.w, D1);
  const go = (day, to) => { s.w.ec.n = 0; G.casEconStart(s.w, s.house, day, "a", 0, null, WIN); let r; for (let k = 2; k <= to; k++) r = G.casEconMore(s.w, s.house, day, "a", WIN); G.casEconStop(s.w, s.house, day, "a", LOSE); return r; };
  go(D1, at - 1);
  assert.strictEqual(G.casWkValue(s.w.wk.c, { type: "econ" }), 1);
  assert.strictEqual(G.casWkValue(s.w.wk.c, { type: "econDeep" }), 0);
  const chips = s.w.chips, r = go(D1, at);
  assert.ok(r.deep && r.lines.some(t => t.includes(String(at))), "算到了要說");
  assert.strictEqual(G.casWkValue(s.w.wk.c, { type: "econDeep" }), 1);
  assert.ok(!go(D1, at).deep && G.casWkValue(s.w.wk.c, { type: "econDeep" }) === 1, "同壹天不再算");
  go(D2, C.stages);
  assert.strictEqual(G.casWkValue(s.w.wk.c, { type: "econDeep" }), 2);
  assert.strictEqual(G.casWkValue(s.w.wk.c, { type: "econ" }), 4);
  assert.ok(G.casWkCondProblems({ type: "econDeep", n: 3 }).length === 0 && G.casWkCondText({ type: "econDeep", n: 3 }).includes(String(at)));
  const got = G.casAchCheck(s.w, D2).map(a => a.id);
  assert.ok(["econ3", "econ4", "econ5"].every(id => got.includes(id)), JSON.stringify(got));
  assert.ok(s.w.chips >= chips, "收藏和成就不發籌碼（只有收手的撥款進莊家）");
});
T("推到外面：拚經濟的推力記進 house.mk.e（每天退 decay）、集團股基本價和畫價跟著動、拚經濟頁和財報看得到", G => {
  const K = G.NUM.casino.worldDoc.market.econ, house = G.casHouseFix(G.casHouseNew(), D1).house;
  G.wmFix(house); house.mk.day = "2026-12-20";
  house.ecp = { day: D1, v: { tourism: 0.1 } };
  G.wmTick(house, D1, {});
  assert.strictEqual(house.mk.e.tourism, 0.1);
  assert.strictEqual(G.wmEconPct(house, "tourism"), Math.round(K.grpW * 0.1 * 1000) / 10);
  G.wmTick(house, D2, {});
  assert.strictEqual(house.mk.e.tourism, Math.round(0.1 * (1 - K.decay) * 1000) / 1000, "沒人推就退");
  const list = G.wmEconList(house);
  assert.ok(list.length === 1 && list[0].id === "tourism", JSON.stringify(list));
  const s = fresh(G); s.house.mk = house.mk;
  assert.ok(G.casEconCardView(s.w, s.house, D2).outside.some(x => x.id === "tourism"));
  const item = { tier: "rare", date: D1 }, p0 = G.casArtPrice(item, "x", D2, { mk: { e: {} } }, true), p1 = G.casArtPrice(item, "x", D2, { mk: { e: { arts: 1 } } }, true);
  assert.ok(p1 > p0, "文化藝術推上去，畫價變高");
});
T("劇情接口 econArc：照上週結果挑一行；沒紀錄算普通；沒寫就空的；檢查擋壞的", G => {
  const wk = { econArc: { up: "壹", flat: "貳", down: "參" } };
  same([G.casEconArc(wk, "up"), G.casEconArc(wk, "down"), G.casEconArc(wk, null), G.casEconArc({}, "up"), G.casEconArc(null, "up")], ["壹", "參", "貳", "", ""]);
  const { checkContent } = require("../../tools/content/day/week_check.cjs");
  const errs = econArc => checkContent({ files: { "2026-W47/week.json": { week: "2026-W47", start: "2026-11-16", econArc } } }).errors.map(String).concat([]).filter(x => x.includes("econArc"));
  assert.strictEqual(errs({ up: "壹", flat: "貳", down: "參" }).length, 0);
  assert.ok(errs({ up: "壹", flat: "貳" }).length, "少一版要擋");
  assert.ok(errs({ up: "一點", flat: "貳", down: "參" }).length, "要用壹");
  assert.ok(errs({ up: "{petName}", flat: "貳", down: "參" }).length, "不能大括號");
});
console.log(`拚經濟小遊戲：${pass} 過，${fail} 失敗`);
process.exit(fail ? 1 : 0);
