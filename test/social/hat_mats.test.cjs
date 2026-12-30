// 哪裡給帽布、帽扣（決定 0231、規劃第三節）：node test/social/hat_mats.test.cjs（npm test 也會跑）
//   簽到、今天領到第 2 個每日任務、地下今天第壹次走贏 → 帽布；好的寶箱而且走贏、每週任務全做完 → 帽扣。還沒打開、自由模式、補簽、補做、輸了都不多給。
const assert = require("assert");
const { load } = require("../load_shared.cjs"), { readWeeks } = require("../../tools/content/day/week_check.cjs");
const J = x => JSON.parse(JSON.stringify(x)), D = "2026-11-10"; // 星期二
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const world = open => { const G = load(); G.NUM.hats.open = open; G.setNowClock(() => Date.parse(D + "T04:00:00Z")); return G; };
const G = world(true), OFF = world(false), V = G.NUM.hats.give, CLOTH = G.HAT_MATS.cloth, CLASP = G.HAT_MATS.clasp;
const fresh = (X = G, mode = "challenge") => { const P = X.newProfile(mode); P.sanity = 90; X.ensureDay(P, D); X.storyState(P); return P; };
const has = (X, P) => { const h = X.hatHave(P); return [h.cloth, h.clasp]; };
const SC = G.SCENE_FLOORS[1];
const run = (P, id, o = {}, day = D, X = G) => X.crateSettle(P, SC, Object.assign({ id, over: "win", how: "push", settled: true, san0: 50, san: 50 }, o), { day, when: "base" });
const FILES = Object.fromEntries(Object.entries(readWeeks().files).filter(([k]) => k.startsWith("備用/"))), week = X => X.storyWeek(X.storyLibrary(FILES), D), did = (P, W, list) => list.forEach(t => { G.storyState(P).tasks[t.id] = { done: D }; });

T("給的東西背包裡都有名字；數字都在 NUM.hats.give", () => { ["sign", "task", "win", "chest", "week"].forEach(k => { const g = G.hatGiveOf(fresh(), k); assert.ok(G.STORY_ITEMS[g.id], k); assert.strictEqual(g.n, V[k]); }); assert.strictEqual(G.hatGiveOf(fresh(), "x"), null); });
T("簽到：壹天壹份帽布；同壹天再按沒有；補簽沒有", () => {
  const P = fresh(), save = {}, r = G.signIn(save, P, D); assert.ok(r.ok); assert.deepStrictEqual(J(r.gains.filter(g => g.kind === "hat")), [{ kind: "hat", id: CLOTH, n: V.sign, why: "day" }]); assert.deepStrictEqual(has(G, P), [V.sign, 0]);
  G.signIn(save, P, D); assert.deepStrictEqual(has(G, P), [V.sign, 0]); const S = G.storyState(P); S.stamps = 9; const m = G.signMakeup(save, P, G.addDays(D, -1), D, S); assert.ok(m.ok, m.reason); assert.ok(!m.gains.some(g => g.kind === "hat")); assert.deepStrictEqual(has(G, P), [V.sign, 0]);
});
T("每日任務：今天領到第 " + G.NUM.hats.taskAt + " 個才給，壹天壹份；補做的照領的那天算；每週任務不算在內", () => {
  const P = fresh(), W = week(G), all = W.daily; assert.ok(all.length >= 5, "這週的每日任務不夠測"); did(P, W, all.concat(W.weekly));
  assert.ok(G.claimTask(P, W, W.weekly[0].id, D).ok); assert.deepStrictEqual(has(G, P), [0, 0]); const got = all.slice(0, 5).map(t => G.claimTask(P, W, t.id, D)); // 裡面有前壹天的（補做）
  assert.deepStrictEqual(J(got.map(r => r.reward.items.filter(x => x === CLOTH).length)), [0, V.task, 0, 0, 0]); assert.deepStrictEqual(has(G, P), [V.task, 0]); assert.ok(G.rewardText(got[1].reward).includes("帽布"));
  assert.ok(!all.some(t => t.reward.items.includes(CLOTH)), "不能改到任務本身"); assert.strictEqual(G.claimTask(P, W, all[1].id, D).ok, false); assert.deepStrictEqual(has(G, P), [V.task, 0]);
  const Q = fresh(), N = G.addDays(D, 1); did(Q, W, all); G.claimTask(Q, W, all[0].id, D); G.claimTask(Q, W, all[1].id, N); assert.deepStrictEqual(has(G, Q), [0, 0], "昨天領的不能跟今天的加起來"); G.claimTask(Q, W, all[2].id, N); assert.deepStrictEqual(has(G, Q), [V.task, 0]);
});
T("每週任務全做完：帽扣，壹週壹次；任務板先寫的跟真的給的壹樣", () => {
  const P = fresh(), W = week(G); did(P, W, W.weekly); const say = J(G.weekBonusReward(P, W)), r = G.claimWeekBonus(P, W, D); assert.ok(r.ok, r.reason); assert.deepStrictEqual(J(r.reward), say); assert.ok(say.items.includes(CLASP)); assert.deepStrictEqual(has(G, P), [0, V.week]); assert.strictEqual(G.claimWeekBonus(P, W, D).ok, false); assert.deepStrictEqual(has(G, P), [0, V.week]); assert.ok(!W.weeklyBonus.items.includes(CLASP));
});
T("地下：今天第壹次走贏給帽布，重走也算、壹天壹份；輸了、先上去、同壹場重算都沒有", () => {
  const P = fresh(); assert.deepStrictEqual(J(run(P, "a", { over: "down", settled: false }).mats), []); assert.deepStrictEqual(J(run(P, "b", { over: "left", settled: false }).mats), []); const g = run(P, "c"); assert.deepStrictEqual(J(g.mats), [{ id: CLOTH, n: V.win, why: "win" }]);
  assert.deepStrictEqual(J(run(P, "c").mats), []); assert.deepStrictEqual(J(run(P, "d").mats), []); assert.deepStrictEqual(has(G, P), [V.win, 0]); const Q = G.fixProfile(J(P), "challenge"); assert.deepStrictEqual(J(run(Q, "e").mats), [], "重讀存檔也壹樣");
  assert.deepStrictEqual(J(run(P, "f", {}, G.addDays(D, 1)).mats), [{ id: CLOTH, n: V.win, why: "win" }]); const row = G.crateGot(g).find(x => x.k === "hat"); assert.deepStrictEqual([row.t, row.n, row.s], ["帽布", "+" + V.win, "今天第壹次走贏"]);
});
T("寶箱：好的而且走贏給帽扣，壹天壹個；壞的、怪的沒有帽扣；怪的多壹塊帽布、壹天壹次；輸了都沒有；走完再逛才開的，補在第二張結果卡", () => {
  const P = fresh(), odd = G.NUM.cellarParcel.oddCloth; ["bad", "odd"].forEach(k => assert.ok(!run(P, k, { chest: k }).mats.some(m => m.id === CLASP), k)); assert.deepStrictEqual(has(G, P), [V.win + odd, 0]); assert.deepStrictEqual(J(run(P, "odd2", { chest: "odd" }).mats), []); assert.deepStrictEqual(J(run(P, "l", { chest: "good", over: "down", settled: false }).mats), []); const g = run(P, "w", { chest: "good" }); assert.deepStrictEqual(J(g.mats), [{ id: CLASP, n: V.chest, why: "chest" }]); assert.deepStrictEqual(J(run(P, "w2", { chest: "good" }).mats), []); assert.deepStrictEqual(has(G, P), [V.win + odd, V.chest]);
  const Q = fresh(), r = { id: "z", over: "win", how: "push", settled: true, san0: 50, san: 50 }, a = G.crateSettle(Q, SC, r, { day: D, when: "base" }); assert.ok(G.crateMore(Q, a, Object.assign({}, r, { chest: "good" }), { day: D })); assert.deepStrictEqual(J(a.extra.mats), [{ id: CLASP, n: V.chest, why: "chest" }], "第二張只列新的"); assert.deepStrictEqual(J(a.mats.map(m => m.why)), ["win", "chest"]); G.crateMore(Q, a, Object.assign({}, r, { chest: "good" }), { day: D }); assert.deepStrictEqual(has(G, Q), [V.win, V.chest]);
});
T("還沒打開、自由模式：什麼都不給，獎勵跟以前壹樣", () => {
  const P = fresh(OFF), W = week(OFF); did(P, W, W.daily.concat(W.weekly)); assert.ok(!OFF.signIn({}, P, D).gains.some(g => g.kind === "hat")); W.daily.slice(0, 3).forEach(t => { const r = OFF.claimTask(P, W, t.id, D); assert.ok(r.ok); assert.deepStrictEqual(J(r.reward.items), J(t.reward.items)); });
  assert.deepStrictEqual(J(OFF.claimWeekBonus(P, W, D).reward), J(Object.assign({}, W.weeklyBonus, { stamps: (W.weeklyBonus.stamps || 0) + OFF.NUM.story.stampAllBonus }))); const g = run(P, "c", { chest: "good" }, D, OFF); assert.deepStrictEqual(J(g.mats), []); assert.ok(!OFF.crateGot(g).some(x => x.k === "hat")); assert.deepStrictEqual(has(OFF, P), [0, 0]); assert.ok(!Object.keys(P.story.bag).some(k => k.startsWith("hm:")));
  const F = fresh(G, "free"); assert.strictEqual(G.hatGive(F, "win"), null); assert.deepStrictEqual(J(run(F, "f", { chest: "good" }).mats), []);
});
T("壹天最多：帽布 " + (V.sign + V.task + V.win) + "、帽扣 " + V.chest + "（週任務另外）；拿到的真的能造帽子、修帽子", () => {
  const P = fresh(), W = week(G); did(P, W, W.daily); G.signIn({}, P, D); W.daily.forEach(t => G.claimTask(P, W, t.id, D)); for (let i = 0; i < 6; i++) run(P, "n" + i, { chest: "good" }); assert.deepStrictEqual(has(G, P), [V.sign + V.task + V.win, V.chest]);
  if (!P.unlocked.帽子.includes("巫師帽")) P.unlocked.帽子.push("巫師帽"); const before = G.hatHave(P).cloth, r = G.craftHat(P, "巫師帽"); assert.ok(r.ok, r.reason); assert.strictEqual(G.hatHave(P).cloth, before - G.NUM.hats.cost.巫師帽.cloth);
});
console.log(`哪裡給帽布、帽扣：${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
