// 換亂數的幾處：同樣的輸入同樣的結果、換了祕密就不一樣；舊的一局和舊的日子照原來的抽法
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const views = (G, r) => JSON.stringify(Array.from({ length: 40 }, (_, i) => G.casRoundView(Object.assign({}, r, { id: "局" + i }), "甲").player));
T("看錯牌：舊局（沒有 ws）不看祕密；新局換祕密就不一樣；同一局每次看到的一樣", () => {
  const G = load(), deck = Array.from({ length: 52 }, (_, i) => i);
  const old = G.casNewRound({ id: "a", bet: 100, san: 1, deck }); assert.ok(!old.ws);
  const was = views(G, old); G.casInSecret("甲"); assert.strictEqual(views(G, old), was);
  const neu = G.casNewRound({ id: "a", bet: 100, san: 1, deck }); assert.strictEqual(neu.ws, 1);
  const a = views(G, neu); assert.strictEqual(views(G, neu), a); G.casInSecret("乙"); assert.notStrictEqual(views(G, neu), a);
});
T("看錯牌：多人 21 點也一樣——舊桌照舊、新發的局跟著祕密；祕密沒設就丟錯", () => {
  const G = load(), seat = { uid: "甲", nick: "甲", san: 1, bet: 100, st: "play", cards: [0, 14] };
  const table = ws => Object.assign({ pid: "p", rid: "r", phase: "play", seats: { 甲: seat }, order: ["甲"], dealer: [3, 20], seq: 0 }, ws ? { ws: 1 } : {});
  const see = ws => JSON.stringify(Array.from({ length: 40 }, (_, i) => G.casTView(Object.assign(table(ws), { rid: "r" + i }), "甲", 0).seats[0].cards));
  assert.throws(() => see(true), /祕密/);
  const was = see(false); G.casInSecret("甲"); assert.strictEqual(see(false), was);
  const a = see(true); assert.strictEqual(see(true), a); G.casInSecret("乙"); assert.notStrictEqual(see(true), a);
});
T("散客時刻表：之前的日子照舊，這天起換；同一天重算一樣", () => {
  const G = load(), J = x => JSON.stringify(x), before = "2026-12-28", from = G.CROWD_RNG_FROM;
  for (const f of ["crowdVisitsToday", "crowdShopToday"]) {
    assert.strictEqual(J(G[f](from, "甲")), J(G[f](from, "甲"))); assert.notStrictEqual(J(G[f](from, "甲")), J(G[f](from, "乙")));
    assert.ok(G[f](before, "甲").length > 0);
  }
});
Promise.resolve().then(() => { console.log(`${pass} passed, ${fail} failed（換亂數的幾處）`); process.exit(fail ? 1 : 0); });
