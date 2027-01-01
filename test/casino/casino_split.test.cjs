// 21 點拆牌（決定 0305）：node test/casino/casino_split.test.cjs（npm test 也會跑）
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); G.NUM.casino.split.on = true; try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } finally { G.setRng(null); } };
const JS = x => JSON.parse(JSON.stringify(x));
const DAY = "2026-11-09", T0 = 1_000_000;
const card = (r, s = 0) => (r - 1) + s * 13;
const c = (...rs) => rs.map(r => card(r));
const deck = rs => c(...rs).reverse(); // 照寫的順序發

const wallet = G => G.casWalletFix(G.casWalletNew(), DAY);
const houseOf = G => G.casHouseFix(G.casHouseNew(), DAY).house;
// 單人：擺好一局（注已經扣了）
const solo = (G, player, dealer, rest, bet = 1000) => {
  const w = wallet(G), house = houseOf(G);
  w.chips -= bet;
  const round = { v: 1, id: "r", state: "playing", seq: 0, bet, bonusPct: 0, san: 99, deck: deck(rest), player: c(...player), dealer: c(...dealer), out: null };
  return { w, house, round, day: DAY, P: null };
};
const money = x => x.w.chips + x.house.bankroll;

T("同點才能拆（10、J、Q、K 互拆）；拆過不能再拆；開關關著誰都不能拆", G => {
  assert.ok(G.casCanSplit({ player: c(11, 13) }, "player"));
  assert.ok(G.casCanSplit({ player: c(1, 1) }, "player"));
  assert.ok(!G.casCanSplit({ player: c(9, 10) }, "player"));
  assert.ok(!G.casCanSplit({ player: c(8, 8), split: {} }, "player"));
  G.NUM.casino.split.on = false;
  assert.ok(!G.casCanSplit({ player: c(8, 8) }, "player"));
  const x = solo(G, [8, 8], [10, 7], [2, 3]);
  assert.ok(!G.casStepSplit(x, 0).ok);
});
T("單人：拆了再扣一份、兩手輪著打、各自比莊家；錢守恆；一局只算一手", G => {
  const x = solo(G, [8, 8], [10, 7], [3, 10, 9]), chips = x.w.chips, all = money(x) + 1000;
  const r = G.casStepSplit(x, 0);
  assert.ok(r.ok); assert.strictEqual(x.w.chips, chips - 1000);
  assert.deepStrictEqual(JS([x.round.player, x.round.split.cards, x.round.at]), JS([c(8, 3), c(8, 10), 0]));
  assert.ok(!r.view.canSplit);
  assert.ok(!G.casStepSplit(x, 0).ok, "重送：seq 舊的"); assert.strictEqual(x.w.chips, chips - 1000);
  assert.ok(G.casStepHit(x, 1).ok); // 8+3+9＝20
  assert.strictEqual(x.round.state, "playing"); assert.strictEqual(x.round.at, 0);
  G.casStepStand(x, 2); assert.strictEqual(x.round.at, 1);
  const end = G.casStepStand(x, 3); // 第二手 18 對 17
  assert.strictEqual(x.round.state, "done");
  assert.deepStrictEqual(JS(x.round.outs.map(o => o.kind)), ["win", "win"]);
  assert.strictEqual(x.round.out.net, 2000); assert.strictEqual(x.round.out.payout, 4000);
  assert.strictEqual(money(x), all);
  assert.strictEqual(x.w.st.hands, 1); assert.strictEqual(x.w.st.wins, 1); assert.strictEqual(x.w.st.streak, 1);
  assert.strictEqual(end.view.split.total, 18);
});
T("單人：一贏一輸算平手，連贏不斷也不加；爆牌照每手算", G => {
  const x = solo(G, [8, 8], [10, 7], [5, 10, 10]);
  x.w.st.streak = 2;
  G.casStepSplit(x, 0); // 第一手 13、第二手 18
  G.casStepHit(x, 1); // 第一手爆
  assert.strictEqual(x.round.at, 1); assert.strictEqual(x.round.state, "playing");
  G.casStepStand(x, 2);
  assert.strictEqual(x.round.out.kind, "push");
  assert.strictEqual(x.w.st.pushes, 1); assert.strictEqual(x.w.st.streak, 2); assert.strictEqual(x.w.st.busts, 1);
});
T("拆 A：各補一張就結束；A＋10 只賠 1 倍", G => {
  const x = solo(G, [1, 1], [10, 7], [10, 5]), all = money(x) + 1000;
  const r = G.casStepSplit(x, 0);
  assert.strictEqual(x.round.state, "done");
  assert.strictEqual(x.round.outs[0].kind, "win"); assert.strictEqual(x.round.outs[0].net, 1000);
  assert.strictEqual(x.round.outs[1].kind, "lose"); // A＋5＝16
  assert.strictEqual(x.w.st.blackjacks, 0); assert.ok(r.view.outs); assert.strictEqual(money(x), all);
});
T("拆完的手照樣有過五關（兩倍）", G => {
  const x = solo(G, [2, 2], [10, 7], [3, 10, 2, 2, 3]);
  G.casStepSplit(x, 0); // 第一手 2+3
  G.casStepHit(x, 1); G.casStepHit(x, 2); G.casStepHit(x, 3); // 2+3+2+2+3 五張
  assert.strictEqual(x.round.at, 1);
  G.casStepStand(x, 4);
  assert.strictEqual(x.round.outs[0].kind, "charlie"); assert.strictEqual(x.round.outs[0].net, 2000); assert.strictEqual(x.w.st.charlies, 1);
});
T("籌碼不夠、今天賠不起兩份：不能拆，錢沒動", G => {
  const x = solo(G, [8, 8], [10, 7], [2, 3]);
  x.w.chips = 999; assert.ok(!G.casStepSplit(x, 0).ok); assert.strictEqual(x.w.chips, 999);
  x.w.chips = 5000; x.house.bankroll = -1;
  const left = G.casPayLeft(x.house, DAY);
  x.round.bet = Math.floor(left / (2 * G.NUM.casino.risk.betMult)) + 1; x.w.chips = x.round.bet * 2;
  assert.ok(!G.casStepSplit(x, 0).ok); assert.ok(!x.round.split);
});
T("看錯牌的人：第二手打牌中給假牌、結算翻回真的", G => {
  const x = solo(G, [8, 8], [10, 7], [2, 3]); x.round.san = 0;
  G.casStepSplit(x, 0);
  const v = G.casRoundView(x.round, "me");
  assert.strictEqual(v.split.cards.length, 2);
  G.casStepStand(x, 1); G.casStepStand(x, 2);
  assert.deepStrictEqual(JS(G.casRoundView(x.round, "me").split.cards), JS(x.round.split.cards));
});

// ---------- 同桌 ----------
const table = (G, players, dealer, rest, bets = 1000) => {
  G.setRng(G.mulberry32(1));
  const t = G.casTNew({ pid: "p1", now: T0 }), wallets = {}, ids = ["a", "b"].slice(0, players.length);
  const ctx = { wallets, house: houseOf(G), day: DAY };
  ids.forEach(id => { G.casTSit(t, id, id); wallets[id] = wallet(G); wallets[id].tablePid = "p1"; });
  ids.forEach((id, i) => { wallets[id].chips -= bets; Object.assign(t.seats[id], { bet: bets, st: "play", cards: c(...players[i]) }); });
  Object.assign(t, { phase: "play", dealer: c(...dealer), deck: deck(rest), deadline: T0 + 1000, rid: "p1:1", round: 1, turn: ids[0] });
  t.seats[ids[0]].canSplit = G.casSplitOk(t.seats[ids[0]], "cards", wallets[ids[0]], ctx.house, DAY);
  return { t, ctx, ids, all: () => Object.values(wallets).reduce((s, w) => s + w.chips, 0) + ctx.house.bankroll + (t.phase === "result" ? 0 : G.casTSeats(t).reduce((s, x) => s + G.casStake(x), 0)) };
};
T("同桌：輪到才能拆、重送不扣兩次、第二手重新給時間、打完換下一位", G => {
  const m = table(G, [[8, 8], [9, 9]], [10, 7], [2, 3, 10]), all = m.all(), chips = m.ctx.wallets.a.chips;
  assert.ok(G.casTView(m.t, "a", T0).seats[0].canSplit);
  assert.ok(!G.casTView(m.t, "b", T0).seats[0].canSplit, "別人看不到我能不能拆");
  assert.ok(!G.casTAct(m.t, "b", "split", m.t.seq, m.ctx, T0).ok);
  const seq = m.t.seq;
  assert.ok(G.casTAct(m.t, "a", "split", seq, m.ctx, T0).ok);
  assert.ok(!G.casTAct(m.t, "a", "split", seq, m.ctx, T0).ok); assert.ok(!G.casTAct(m.t, "a", "split", m.t.seq, m.ctx, T0).ok);
  assert.strictEqual(m.ctx.wallets.a.chips, chips - 1000); assert.strictEqual(m.all(), all);
  assert.ok(G.casTAct(m.t, "a", "stand", m.t.seq, m.ctx, T0 + 500).ok);
  assert.strictEqual(m.t.turn, "a"); assert.strictEqual(m.t.seats.a.at, 1); assert.strictEqual(m.t.deadline, T0 + 500 + G.NUM.casino.turnMs);
  assert.strictEqual(G.casTView(m.t, "b", T0).seats[0].split.cards.length, 2);
  G.casTAct(m.t, "a", "stand", m.t.seq, m.ctx, T0 + 600);
  assert.strictEqual(m.t.turn, "b"); assert.ok(m.t.seats.b.canSplit);
  G.casTAct(m.t, "b", "stand", m.t.seq, m.ctx, T0 + 700);
  assert.strictEqual(m.t.phase, "result"); assert.strictEqual(m.t.seats.a.outs.length, 2); assert.strictEqual(m.all(), all);
  assert.strictEqual(m.ctx.wallets.a.st.hands, 1);
  m.t.deadline = T0 + 800; G.casTAdvance(m.t, m.ctx, T0 + 900);
  assert.ok(!m.t.seats.a.split && !m.t.seats.a.outs && m.t.seats.a.at === undefined);
});
T("同桌：超時一手一手停，第二手照樣有時間", G => {
  const m = table(G, [[8, 8]], [10, 7], [2, 3]);
  G.casTAct(m.t, "a", "split", m.t.seq, m.ctx, T0);
  const d = m.t.deadline;
  G.casTAdvance(m.t, m.ctx, d + 1);
  assert.strictEqual(m.t.phase, "play"); assert.strictEqual(m.t.seats.a.at, 1); assert.ok(m.t.deadline > d + 1);
  G.casTAdvance(m.t, m.ctx, m.t.deadline + 1);
  assert.strictEqual(m.t.phase, "result");
});
T("同桌：打牌中離桌，兩手都停牌、都結算", G => {
  const m = table(G, [[8, 8], [10, 10]], [10, 7], [10, 10]), all = m.all();
  m.t.seats.b.st = "play";
  G.casTAct(m.t, "a", "split", m.t.seq, m.ctx, T0);
  assert.ok(G.casTLeave(m.t, "a", m.ctx, T0).ok);
  assert.strictEqual(m.t.turn, "b"); assert.strictEqual(m.all(), all);
  G.casTAct(m.t, "b", "stand", m.t.seq, m.ctx, T0);
  assert.strictEqual(m.t.seats.a.out.net, 2000); assert.strictEqual(m.all(), all);
});

console.log(fail ? `21 點拆牌：${fail} 項沒過` : `21 點拆牌：${pass} 項都過`);
process.exit(fail ? 1 : 0);
