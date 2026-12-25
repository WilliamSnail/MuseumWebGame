// 三位常客（和阿嬤）自己的打法（決定 0259，NUM.casino.npcCas.play；holdem_npc.js 的 hdNpcPlay、npc.js 的 npcCasHit）：node test/casino/trio_play.test.cjs
// 各自的特徵用固定骰子走到；沒寫打法的旅客跟以前壹樣；賭氣只有壹下；同桌互相影響三條；打很多手不卡、籌碼不多不少。
const assert = require("assert");
const fs = require("fs"), path = require("path");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load({ __realMoney: true }); try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 6).join("\n    ")); } finally { G.setRng(null); } };
const dice = (...v) => { let i = 0; return () => v[Math.min(i++, v.length - 1)]; }; // 固定骰子
const card = (r, s = 0) => (r - 1) + s * 13; // 1＝A
const PLAY = G => G.NUM.casino.npcCas.play;
const info = (over = {}) => Object.assign({ hole: [card(7, 0), card(2, 1)], board: [card(13, 0), card(9, 1), card(4, 2), card(11, 3), card(3, 0)], toCall: 8000, pot: 9000, bet: 0, curBet: 8000, minTo: 16000, maxTo: 100000, bb: 1000 }, over);

T("沒寫打法：德州、21 點都跟以前壹模壹樣", G => {
  for (const style of ["careful", "basic", "bold", "wild"]) for (let k = 0; k < 200; k++) {
    const a = info({ toCall: k % 3 ? 8000 : 0, curBet: k % 3 ? 8000 : 0 });
    G.setRng(G.mulberry32(k + 1)); const old = G.hdNpcPlan(style, a);
    G.setRng(G.mulberry32(k + 1)); const now = G.hdNpcPlay(undefined, style, a);
    assert.deepStrictEqual(now, old);
    const cards = [card(2 + k % 9), card(3 + k % 7, 1)], up = 2 + k % 10;
    G.setRng(G.mulberry32(k + 1)); const oh = G.npcCasHit(style, cards, up);
    G.setRng(G.mulberry32(k + 1)); assert.strictEqual(G.npcCasHit(style, cards, up, null, null), oh);
  }
  assert.strictEqual(G.npcCasPlayKey({ casino: { style: "bold" } }), "");
});

T("傑哥：到河牌牌不好也愛付錢看牌；21 點 17 還要牌、該要的時候停", G => {
  const P = PLAY(G).jie, a = info();
  assert.strictEqual(G.hdNpcPlan("bold", a, dice(0.99)).a, "fold", "照普通打法這手是蓋牌");
  assert.strictEqual(G.hdNpcPlay(P, "bold", a, dice(0)).a, "call");
  assert.strictEqual(G.npcCasHit("bold", [card(10), card(7, 1)], 10, P, null, dice(0)), true, "17 還要");
  assert.strictEqual(G.npcCasHit("bold", [card(10), card(3, 1)], 10, P, null, dice(0)), false, "13 對 10 反而停");
});

T("阿偉：被加回來多半蓋牌；賭氣時下很大（有上限）；傑哥全下多半蓋牌；彬彬還在更愛加注", G => {
  const P = PLAY(G).wei, H = P.holdem, a = info();
  assert.strictEqual(G.hdNpcPlay(P, "basic", Object.assign({}, a, { raised: true }), dice(0)).a, "fold");
  const big = G.hdNpcPlay(P, "basic", Object.assign({}, a, { tilt: true }), dice(0.99));
  assert.strictEqual(big.a, "raise"); assert.strictEqual(big.to, Math.max(a.minTo, a.toCall + H.tiltBB * a.bb));
  assert.strictEqual(G.hdNpcPlay(P, "basic", Object.assign({}, a, { seen: { jie: { in: true, allin: true } } }), dice(0)).a, "fold");
  const quiet = info({ toCall: 0, curBet: 0, hole: [card(13, 1), card(2, 1)] }), withBin = Object.assign({}, quiet, { seen: { bin: { in: true, allin: false } } });
  const count = x => { let n = 0; for (let k = 0; k < 2000; k++) if (G.hdNpcPlay(P, "basic", x, G.mulberry32(k + 1)).a === "raise") n++; return n; };
  assert.ok(count(withBin) > count(quiet) * 1.1, `彬彬在：${count(withBin)}，不在：${count(quiet)}`);
});

T("彬彬：不太敢加注；傑哥全下偶爾跟；21 點 12、13 就停、有時跟著傑哥要；注壹直很小", G => {
  const P = PLAY(G).bin, a = info({ toCall: 0, curBet: 0, hole: [card(1), card(1, 1)] });
  let raises = 0;
  for (let k = 0; k < 1000; k++) if (G.hdNpcPlay(P, "careful", a, G.mulberry32(k + 1)).a === "raise") raises++;
  assert.ok(raises < 120, "大牌也很少加注：" + raises);
  const facing = info({ seen: { jie: { in: true, allin: true } } });
  assert.strictEqual(G.hdNpcPlay(P, "careful", facing, dice(0)).a, "call");
  assert.strictEqual(G.hdNpcPlay(P, "careful", facing, dice(0.99)).a, "fold");
  const twelve = [card(10), card(2, 1)];
  assert.strictEqual(G.npcCasHit("careful", twelve, 10, P, {}, dice(0)), false);
  assert.strictEqual(G.npcCasHit("careful", twelve, 10, P, { jie: { hit: true } }, dice(0)), true);
  assert.ok(P.bet.mult < 1);
});

T("阿嬤：平常早早停，偶爾多要壹張或先停；17 以上不要", G => {
  const P = PLAY(G).weima;
  assert.strictEqual(G.npcCasHit("careful", [card(10), card(4, 1)], 5, P, null, dice(0)), true, "14 偶爾多要");
  assert.strictEqual(G.npcCasHit("careful", [card(10), card(4, 1)], 5, P, null, dice(0.99)), false);
  assert.strictEqual(G.npcCasHit("careful", [card(10), card(7, 1)], 10, P, null, dice(0)), false);
});

T("21 點賭氣只有壹下：輸了下壹局加倍，再輸也退回平常；贏了就退", G => {
  const run = (tilt, win) => {
    const t = G.casTNew({ pid: "p1", now: 0 }), house = G.casHouseFix(G.casHouseNew(), "2026-12-28").house;
    t.seats["npc:x"] = { uid: "npc:x", name: "x", nick: "x", npc: { id: "x", play: "wei", tilt, host: "a" }, bet: 1000, st: "stand", cards: win ? [card(10), card(10, 1)] : [card(10), card(7, 1)] };
    t.order = ["npc:x"]; t.phase = "play"; t.dealer = [card(10, 2), card(9, 3)]; t.deck = []; t.rid = "p1:1"; t.round = 1; t.turn = null;
    G.casTFinish(t, { wallets: {}, house, day: "2026-12-28", secret: "s", npcList: [], says: [] }, 1000);
    return t.seats["npc:x"].npc.tilt;
  };
  assert.strictEqual(run(false, false), true);
  assert.strictEqual(run(true, false), false);
  assert.strictEqual(run(false, true), false);
});

T("個性使出來會開口：21 點傑哥 17 還要；德州阿偉賭氣、縮回去有標記", G => {
  const DIR = path.join(__dirname, "..", "..", "content", "npc"), who = id => JSON.parse(fs.readFileSync(path.join(DIR, id + ".json"), "utf8"));
  for (const [id, keys] of [["v-jie", ["hit17", "stand", "river"]], ["v-wei", ["tilt", "back"]], ["v-bin", ["follow"]]]) for (const k of keys) assert.ok(who(id).casino.quirk[k].length, id + " " + k);
  const P = PLAY(G).wei;
  assert.strictEqual(G.hdNpcPlay(P, "basic", info({ tilt: true }), dice(0.99)).why, "tilt");
  assert.strictEqual(G.hdNpcPlay(P, "basic", info({ raised: true }), dice(0)).why, "back");
});

const manyHands = (G, seed, N) => {
  const DIR = path.join(__dirname, "..", "..", "content", "npc"), LIST = fs.readdirSync(DIR).filter(f => f.endsWith(".json")).map(f => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8"))).filter(x => x.kind !== "trace");
  const DAY = "2026-12-28", IDS = ["v-jie", "v-wei", "v-bin"];
  G.setRng(G.mulberry32(seed)); G.NUM.casino.npcCas.surePct = 100;
  const house = G.casHouseFix(G.casHouseNew(), DAY).house; G.whFix(house); G.nwPayday(house, DAY, LIST);
  const w = G.casWalletFix(G.casWalletNew(), DAY); w.chips = 1e9;
  const ctx = { wallets: { a: w }, house, day: DAY, hlog: [], secret: "s", npcList: LIST, counters: null, says: [], h0: 0 };
  const vis = G.npcVisitsToday(DAY, "s", LIST, null), at = G.npcDayStartMs(DAY) + (Math.max(...IDS.map(id => vis.find(v => v.id === id).start)) + 1) * 60000;
  const bb = G.NUM.casino.holdem.levels[0][1], t = G.casHNew({ pid: "p", lv: 0, now: at });
  const sum = () => w.chips + G.casHInplay(t) + house.bankroll + house.world;
  let now = at, hands = 0, s0 = null, idle = 0, seated = 0;
  for (let k = 0; k < N * 60 && hands < N; k++) {
    if (!t.seats.a || (t.phase !== "play" && t.seats.a.stack < 50 * bb)) { if (t.seats.a) G.casHLeave(t, "a", ctx, now); assert.ok(G.casHBuyin(t, "a", "甲", 100 * bb, w, ctx).ok); }
    if (t.phase !== "play") for (const id of IDS) if (!t.seats["npc:" + id]) G.casHNpcInvite(t, ctx, "a", id, at);
    if (s0 == null) s0 = sum();
    if (t.phase === "play" && t.toAct === "a") { const call = t.curBet > t.seats.a.bet; assert.ok(G.casHAct(t, "a", call ? "call" : "check", 0, ctx, now).ok); }
    const hand = t.hand; G.casHAdvance(t, ctx, (now += 3000));
    if (t.hand !== hand) { hands++; idle = 0; seated = Math.max(seated, IDS.filter(id => t.seats["npc:" + id]).length); } else assert.ok(++idle < 200, `卡住了：${hands} 手、${t.phase}、座位 ${Object.values(t.seats).map(s => s.uid + " " + s.stack)}、toAct ${t.toAct}`);
    ctx.says.length = 0; ctx.hlog.length = 0;
  }
  assert.ok(hands >= N, "手數 " + hands); assert.strictEqual(seated, 3); assert.strictEqual(sum(), s0, "籌碼守恆");
};
// 一桌打到換日旅客就走了，所以分成很多桌：每桌 500 手。一萬手：HANDS=10000 node test/casino/trio_play.test.cjs
for (let k = 0, all = +process.env.HANDS || 500; k * 500 < all; k++) T("三位同桌打很多手（第 " + (k + 1) + " 桌）：不卡、籌碼不多不少", G => manyHands(G, 11 + k, 500));

console.log(`trio_play：${pass} 項通過、${fail} 項失敗`);
process.exit(fail ? 1 : 0);
