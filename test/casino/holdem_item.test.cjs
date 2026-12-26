// 德州的牌桌道具（shared/casino/holdem_item.js，決定 0272）：node test/casino/holdem_item.test.cjs（npm test 也會跑）
// 總開關、拿到、巧克力、戒指、後悔眼鏡、重送和換手、看不到不該看的。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load({ __realMoney: true }); try { G.NUM.casino.holdem.items.on = true; fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 6).join("\n    ")); } finally { G.setRng(null); } };
const DAY = "2026-11-21", NOW = 1_000_000;
const lcg = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const card = (r, s = 0) => r + 13 * s;
const wallet = (G, chips) => { const w = G.casWalletFix(G.casWalletNew(), DAY); w.chips = chips; return w; };
function setup(G, { rng = 7, hdi = null } = {}) {
  const house = G.casHouseFix(G.casHouseNew(), DAY).house, ctx = { wallets: {}, house, day: DAY, hlog: [] };
  const t = G.casHNew({ pid: "p1", lv: 2, now: NOW }), bb = G.NUM.casino.holdem.levels[2][1];
  ctx.wallets.A = wallet(G, 1e9); ctx.wallets.B = wallet(G, 1e9);
  for (const k of ["A", "B"]) if (hdi) ctx.wallets[k].hdi = Object.assign({ day: DAY }, hdi);
  G.setRng(lcg(rng));
  assert.ok(G.casHBuyin(t, "A", "甲", bb * 100, ctx.wallets.A, ctx).ok); assert.ok(G.casHBuyin(t, "B", "乙", bb * 100, ctx.wallets.B, ctx).ok);
  assert.ok(G.casHStart(t, ctx, NOW).ok);
  const a = t.toAct, b = t.order.find(x => x !== a);
  return { t, ctx, a, b, bb };
}
// 這手打到翻牌：小盲跟、大盲過
const toFlop = (G, s) => { assert.ok(G.casHAct(s.t, s.a, "call", 0, s.ctx, NOW).ok); assert.ok(G.casHAct(s.t, s.b, "check", 0, s.ctx, NOW).ok); assert.strictEqual(s.t.board.length, 3); };
const at = t => `${t.hand}.${t.acts | 0}`;
const use = (G, s, uid, item) => G.casHItem(s.t, uid, item, s.ctx, NOW, at(s.t));

T("總開關關著：不能用、不記手數、畫面拿不到", G => {
  G.NUM.casino.holdem.items.on = false;
  const s = setup(G, { hdi: { choco: 2 } });
  assert.ok(!use(G, s, s.a, "choco").ok);
  assert.ok(G.casHAct(s.t, s.a, "fold", 0, s.ctx, NOW).ok);
  assert.strictEqual(s.ctx.wallets.A.hdi.hands, undefined); assert.strictEqual(s.t.peek, undefined);
  assert.strictEqual(G.casHView(s.t, "A", NOW, s.ctx).items, undefined);
});
T("打滿 5 手一塊巧克力、10 手一副眼鏡；最多存 5 個；換日手數歸零、東西留著", G => {
  const s = setup(G);
  for (let i = 1; i <= 12; i++) {
    assert.ok(G.casHAct(s.t, s.t.toAct, "fold", 0, s.ctx, NOW).ok);
    const x = s.ctx.wallets.A.hdi; assert.strictEqual(x.hands, i);
    assert.strictEqual(x.choco, i >= 5 ? 1 : 0); assert.strictEqual(x.glasses, i >= 10 ? 1 : 0);
    assert.ok(G.casHStart(s.t, s.ctx, NOW).ok);
  }
  const x = G.hdItemFix(s.ctx.wallets.A, "2026-11-22"); assert.strictEqual(x.hands, 0); assert.strictEqual(x.choco, 1);
  Object.assign(x, { choco: 5, hands: 4 }); s.ctx.day = "2026-11-22";
  assert.ok(G.casHAct(s.t, s.t.toAct, "fold", 0, s.ctx, NOW).ok); assert.strictEqual(x.choco, 5);
});
T("巧克力：輪到自己才能吃、多 15 秒、一手一次、重送不多扣、換手的舊請求不做", G => {
  const s = setup(G, { hdi: { choco: 3 } }), d0 = s.t.deadline, old = at(s.t);
  assert.ok(!use(G, s, s.b, "choco").ok, "還沒輪到");
  assert.ok(use(G, s, s.a, "choco").ok);
  assert.strictEqual(s.t.deadline, d0 + G.NUM.casino.holdem.items.chocoMs);
  const again = use(G, s, s.a, "choco"); assert.ok(again.ok); assert.strictEqual(again.write, false);
  assert.strictEqual(s.ctx.wallets[s.a].hdi.choco, 2); assert.strictEqual(s.t.fx.length, 1);
  assert.ok(G.casHView(s.t, s.b, NOW, s.ctx).fx.some(f => f.uid === s.a && f.item === "choco"), "全桌看得到");
  assert.ok(G.casHAct(s.t, s.a, "fold", 0, s.ctx, NOW).ok); assert.ok(G.casHStart(s.t, s.ctx, NOW).ok);
  assert.ok(G.casHItem(s.t, s.a, "choco", s.ctx, NOW, old).stale);
  assert.strictEqual(s.ctx.wallets[s.a].hdi.choco, 2); assert.strictEqual(s.t.seats[s.a].choco, undefined);
});
T("後悔眼鏡：蓋牌、那手結束、公共牌沒發完才能看；只給用的人；看到的就是本來會發的；重送不多扣", G => {
  const s = setup(G, { hdi: { glasses: 2 } });
  toFlop(G, s);
  const rest = s.t.deck.slice(-2).reverse(), folder = s.t.toAct, winner = s.t.order.find(x => x !== folder);
  assert.ok(!use(G, s, folder, "glasses").ok, "手還沒打完");
  assert.ok(G.casHAct(s.t, folder, "fold", 0, s.ctx, NOW).ok); assert.strictEqual(s.t.phase, "over");
  for (const u of ["A", "B"]) { const v = G.casHView(s.t, u, NOW, s.ctx); assert.strictEqual(v.items.peek, undefined, "沒用之前誰都看不到"); assert.ok(!JSON.stringify(v).includes('"cards"')); }
  assert.ok(!use(G, s, winner, "glasses").ok, "沒蓋牌的人不能看");
  assert.ok(use(G, s, folder, "glasses").ok); assert.ok(use(G, s, folder, "glasses").ok);
  assert.strictEqual(s.ctx.wallets[folder].hdi.glasses, 1);
  assert.deepStrictEqual(Array.from(G.casHView(s.t, folder, NOW, s.ctx).items.peek), Array.from(rest));
  assert.strictEqual(G.casHView(s.t, winner, NOW, s.ctx).items.peek, undefined);
  assert.ok(G.casHStart(s.t, s.ctx, NOW).ok); assert.strictEqual(s.t.peek, undefined, "下一手收掉");
});
T("後悔眼鏡：公共牌發完了（攤牌）不能用、不扣", G => {
  const s = setup(G, { hdi: { glasses: 1 } });
  assert.ok(G.casHAct(s.t, s.a, "allin", 0, s.ctx, NOW).ok); assert.ok(G.casHAct(s.t, s.b, "call", 0, s.ctx, NOW).ok);
  const r = use(G, s, "A", "glasses"); assert.ok(!r.ok); assert.ok(r.reason.includes("發完"));
  assert.strictEqual(s.ctx.wallets.A.hdi.glasses, 1);
});
T("戒指怎麼拿：翻牌後下注、對手蓋、自己沒湊到牌型，累計 3 次；有牌型的不算", G => {
  const bluff = (G, s, made) => {
    const first = s.t.toAct, other = s.t.order.find(x => x !== first);
    s.t.seats[first].hole = made ? [card(0), card(0, 1)] : [card(1), card(6, 1)]; s.t.seats[other].hole = [card(12), card(11, 1)];
    s.t.deck = [card(8), card(9, 1), card(10, 2), card(3, 3), card(4, 2)].reverse();
    assert.ok(G.casHAct(s.t, first, "call", 0, s.ctx, NOW).ok); assert.ok(G.casHAct(s.t, other, "check", 0, s.ctx, NOW).ok);
    const u = s.t.toAct, v = s.t.order.find(x => x !== u);
    s.t.seats[u].hole = made ? [card(0), card(0, 1)] : [card(1), card(6, 1)]; s.t.seats[v].hole = [card(12), card(11, 1)];
    assert.ok(G.casHAct(s.t, u, "raise", s.bb, s.ctx, NOW).ok); assert.ok(G.casHAct(s.t, v, "fold", 0, s.ctx, NOW).ok);
    return u;
  };
  const s = setup(G), got = {};
  for (let i = 0; i < 8; i++) {
    const u = bluff(G, s, false); got[u] = (got[u] || 0) + 1;
    const x = s.ctx.wallets[u].hdi; assert.strictEqual(x.ring, got[u] >= 3);
    assert.ok(G.casHStart(s.t, s.ctx, NOW).ok);
  }
  const t = setup(G, { rng: 9 }), u = bluff(G, t, true); assert.strictEqual(t.ctx.wallets[u].hdi.bluffs, 0);
});
T("戒指：一手一次、轉了全桌看得到；旅客只有『跟』那一下可能改成蓋，大牌不理；假的太多就不信", G => {
  const s = setup(G, { hdi: { ring: true } }), me = s.a;
  assert.ok(use(G, s, me, "ring").ok); const again = use(G, s, me, "ring"); assert.ok(again.ok && again.write === false);
  assert.strictEqual(s.t.fx.length, 1);
  assert.ok(G.casHAct(s.t, me, "raise", 3 * s.bb, s.ctx, NOW).ok);
  const npc = { uid: "npc:x", bet: 0, npc: { style: "careful" } }, call = { a: "call", to: 0 };
  G.setRng(() => 0);
  assert.strictEqual(G.hdItemRingFold(s.t, npc, s.ctx, call, true).a, "call", "大牌不理");
  assert.strictEqual(G.hdItemRingFold(s.t, npc, s.ctx, { a: "raise", to: 1 }, false).a, "raise");
  assert.strictEqual(G.hdItemRingFold(s.t, npc, s.ctx, call, false).a, "fold");
  assert.strictEqual(G.hdItemRingFold(s.t, npc, s.ctx, call, false).a, "call", "同一位這一轉只擲一次");
  Object.assign(s.ctx.wallets[me].hdi, { fake: 3, real: 0 });
  assert.strictEqual(G.hdItemRingFold(s.t, { uid: "npc:y", bet: 0, npc: { style: "careful" } }, s.ctx, call, false).a, "call", "騙多了不信");
});
T("戒指：轉完攤牌記真假；一天有作用的次數到了只剩動作", G => {
  const s = setup(G, { hdi: { ring: true, spins: 10 } }), me = s.a;
  assert.ok(use(G, s, me, "ring").ok); assert.strictEqual(s.t.ring, undefined); assert.strictEqual(s.t.fx.length, 1);
  s.t.seats[me].hole = [card(1), card(6, 1)]; s.t.seats[s.b].hole = [card(12), card(11, 1)];
  s.t.deck = [card(8), card(9, 1), card(10, 2), card(3, 3), card(4, 2)].reverse();
  assert.ok(G.casHAct(s.t, me, "allin", 0, s.ctx, NOW).ok); assert.ok(G.casHAct(s.t, s.b, "call", 0, s.ctx, NOW).ok);
  assert.strictEqual(s.ctx.wallets[me].hdi.fake, 1); assert.strictEqual(s.ctx.wallets[me].hdi.real, 0);
});
console.log(fail ? `德州牌桌道具：${fail} 項沒過（${pass} 項過）` : `德州牌桌道具：${pass} 項都過`);
process.exitCode = fail ? 1 : 0;
