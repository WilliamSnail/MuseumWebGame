// 館友證的廳徽章（12-10，shared/social/room_badges.js）：node test/social/room_badges.test.cjs（npm test 也會跑）
// 九枚都有字、從現有紀錄算得出來、只記兩枚、賭場要伺服器的資料、自由模式不顯示、壞資料、館友證有這一塊。
const assert = require("assert");
let pass = 0, fail = 0;
const load = () => require("../load_shared.cjs").load();
const T = (name, fn) => { const G = load(); try { fn(G); pass++; } catch (e) { fail++; console.error("✗ " + name + "\n  " + (e && e.stack || e)); } };
const D = "2026-12-10";
const fresh = G => G.newProfile("challenge");
const got = (v, id) => v.list.find(x => x.id === id).got;

T("九枚：順序照貼紙、每枚都有名字和條件", G => {
  assert.strictEqual(G.ROOM_BADGES.length, 9);
  for (const id of G.ROOM_BADGES) { const t = G.ROOM_BADGE_TEXT[id]; assert.ok(t && t.name && t.need, id); }
});
T("新玩家：九枚都沒有，賭場沒給資料時標成不知道", G => {
  const v = G.roomBadgesView(fresh(G));
  assert.strictEqual(v.have, 0); assert.strictEqual(v.total, 9);
  assert.strictEqual(v.list.find(x => x.id === "casino").known, false);
  assert.strictEqual(v.list.find(x => x.id === "lobby").known, true);
});
T("從現有紀錄算：圖鑑、館長室、展廳、融合、地下、畫廊", G => {
  const P = fresh(G);
  P.fullRows = { r1: "2026-12-03" }; P.upgrades = { bg: true }; P.hallVisitors = 2; P.stats.fused = 1;
  P.cellar.best = 1; P.cellar.floorsDone = { 1: "2026-12-05" };
  P.art = { own: {}, buys: { "2026-12-07": 1 }, sells: {} };
  const v = G.roomBadgesView(P);
  assert.strictEqual(got(v, "codex"), "2026-12-03");
  assert.strictEqual(got(v, "office"), true);
  assert.strictEqual(got(v, "hall"), true);
  assert.strictEqual(got(v, "fusion"), true);
  assert.strictEqual(got(v, "cellar"), "2026-12-05");
  assert.strictEqual(got(v, "gallery"), "2026-12-07");
  assert.strictEqual(v.have, 6);
});
T("地下：沒走完壹整層不算；畫廊：只持有、沒有買賣日子也算", G => {
  const P = fresh(G);
  P.cellar.best = 0; P.art = { own: { a: { tier: 1 } } };
  const v = G.roomBadgesView(P);
  assert.strictEqual(got(v, "cellar"), null);
  assert.strictEqual(got(v, "gallery"), true);
});
T("賭場：伺服器的統計打完壹局才算", G => {
  const P = fresh(G);
  assert.strictEqual(got(G.roomBadgesView(P, { casinoSt: { hands: 0 } }), "casino"), null);
  assert.strictEqual(got(G.roomBadgesView(P, { casinoSt: { hands: 3 } }), "casino"), true);
});
T("大廳、公佈欄：要記才有；記第二次不改日子；不認得的不記", G => {
  const P = fresh(G);
  assert.strictEqual(G.roomBadgeMark(P, "lobby", D), true);
  assert.strictEqual(G.roomBadgeMark(P, "lobby", "2026-12-11"), false);
  assert.strictEqual(P.roomBadges.lobby, D);
  assert.strictEqual(G.roomBadgeMark(P, "codex", D), false, "算得出來的不另外記");
  assert.strictEqual(G.roomBadgeMark(P, "board", "壞日子"), false);
  assert.ok(G.roomBadgeMark(P, "board", D));
  const v = G.roomBadgesView(P);
  assert.strictEqual(got(v, "lobby"), D); assert.strictEqual(got(v, "board"), D);
});
T("壞資料：亂掉的 roomBadges 修得回來，空的就拿掉", G => {
  const P = fresh(G);
  P.roomBadges = { lobby: "x", board: D, codex: D, junk: 1 };
  assert.deepStrictEqual(JSON.parse(JSON.stringify(G.roomBadgesFix(P))), { board: D });
  P.roomBadges = { lobby: 5 };
  G.roomBadgesFix(P);
  assert.strictEqual(P.roomBadges, undefined);
  P.roomBadges = "壞"; P.stats = null; P.cellar = null; P.art = "壞";
  assert.strictEqual(G.roomBadgesView(P).have, 0);
});
T("館友證：passView 有 roomBadges；自由模式是 null", G => {
  const P = fresh(G);
  P.stats.fused = 2;
  const v = G.passView(P, { today: D, casinoSt: { hands: 1 } });
  assert.ok(v.roomBadges && v.roomBadges.have === 2, "融合和賭場");
  const F = G.newProfile("free");
  assert.strictEqual(G.passView(F, { today: D }).roomBadges, null);
});
console.log(`room_badges.test：${pass} 過，${fail} 沒過`);
if (fail) process.exit(1);
