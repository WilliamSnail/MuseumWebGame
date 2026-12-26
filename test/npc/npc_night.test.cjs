// 照次數來的旅客（stay.perWeek）和晚上去賭場的旅客（stay.night）。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
const L = require("../../tools/content/world/world_lib.cjs");
const G = load(), BASE = L.readNpcs().filter(n => !(n.stay && (n.stay.perWeek || n.stay.night)));
const make = (i, stay) => ({ id: "x-" + i, name: "試" + i, kind: "visitor", likes: [], route: { hall: 3, auction: 5 }, budget: { tier: "collector", perDay: 2000000 + i * 1000, max: 1000000 }, stay });
const NIGHT = Array.from({ length: 9 }, (_, i) => make(i, { perWeek: 1, night: true })), SOME = Array.from({ length: 6 }, (_, i) => make(20 + i, { perWeek: 1 }));
const DAYS = Array.from({ length: 90 }, (_, i) => new Date(Date.parse("2027-01-04") + i * 864e5).toISOString().slice(0, 10));
let ok = 0, fail = 0;
const T = (name, fn) => { try { fn(); ok++; console.log("✓ " + name); } catch (e) { fail++; console.log("FAIL " + name, "\n", e); } };

T("多了這些人，原本旅客的行程和各店人數完全不變", () => {
  for (const d of DAYS.slice(0, 14)) {
    const a = G.npcVisitsToday(d, "s", BASE, null), b = G.npcVisitsToday(d, "s", BASE.concat(NIGHT, SOME), null).filter(v => !v.id.startsWith("x-"));
    assert.deepStrictEqual(b, a, d);
    assert.deepStrictEqual(G.npcTrips(d, "s", BASE.concat(NIGHT, SOME), null).counts, G.npcTrips(d, "s", BASE, null).counts, d);
  }
});
T("每晚 2～3 位輪流，20:00～23:30 之間在賭場、那天只在賭場，不是同壹刻到", () => {
  const n = {}, at = new Set(), H = G.NUM.npc.nightHours.map(h => (h - 5) * 60);
  for (const d of DAYS) {
    const tonight = G.npcNightSet(d, "s", NIGHT), v = G.npcVisitsToday(d, "s", BASE.concat(NIGHT), null);
    assert.ok(tonight.size >= 2 && tonight.size <= 3, d);
    for (const id of tonight) {
      const mine = v.filter(x => x.id === id);
      assert.strictEqual(mine.length, 1); assert.strictEqual(mine[0].place, "bj");
      assert.ok(mine[0].start >= H[0] && mine[0].end <= H[1], `${d} ${mine[0].start}-${mine[0].end}`);
      at.add(mine[0].start); n[id] = (n[id] || 0) + 1;
    }
  }
  const c = Object.values(n); assert.strictEqual(c.length, 9); assert.ok(Math.max(...c) - Math.min(...c) <= 1, c.join(","));
  assert.ok(at.size > 30, "到的時間要散開");
});
T("多了這些人，館內股用的到店人數不變", () => {
  for (const d of DAYS.slice(0, 30)) assert.deepStrictEqual(G.npcShopArrive(d, "s", BASE.concat(NIGHT, SOME), null), G.npcShopArrive(d, "s", BASE, null), d);
});
T("一週大約來 perWeek 次", () => {
  let days = 0;
  for (const d of DAYS) days += new Set(G.npcVisitsToday(d, "s", BASE.concat(SOME), null).filter(v => v.id.startsWith("x-")).map(v => v.id)).size;
  const perWeek = days / SOME.length / (DAYS.length / 7);
  assert.ok(perWeek > 0.75 && perWeek < 1.25, String(perWeek));
});
console.log(`npc_night.test：${ok} 過，${fail} 沒過`); process.exit(fail ? 1 : 0);
