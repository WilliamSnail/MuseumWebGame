// 天天來、待比較久的常客（旅客檔的 stay）：node test/npc/npc_stay.test.cjs（npm test 也會跑）
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const add = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const D0 = "2026-11-16";
const reg = (id, route) => ({ id, name: id, kind: "traveler", likes: [], route, arc: [], budget: { tier: "drifter", perDay: 10000, max: 5000 }, stay: { daily: true, mul: 1.5 } });
const REG = [reg("v-reg1", { hall: 8, food: 6, bj: 6 }), reg("v-reg2", { hall: 6, food: 8 }), reg("v-reg3", { hall: 10, craft: 3 })];
const J = x => JSON.stringify(x); // G 在另一個 vm，用字串比

T("加了常客，其他人每天的行程、各店人數一模一樣", G => {
  for (let i = 0; i < 200; i++) {
    const d = add(D0, i), a = G.NPC_ROSTER, b = a.concat(REG), others = v => v.filter(x => !REG.some(r => r.id === x.id));
    assert.strictEqual(J(others(G.npcVisitsToday(d, "祕密", b, null))), J(G.npcVisitsToday(d, "祕密", a, null)), d);
    assert.strictEqual(J(G.npcTrips(d, "祕密", b, null).counts), J(G.npcTrips(d, "祕密", a, null).counts), d);
    assert.strictEqual(J(G.npcShopArrive(d, "祕密", b, null)), J(G.npcShopArrive(d, "祕密", a, null)), d);
  }
});
T("常客每天都來、route 寫的地方都去、早上到、三站平均一天 5～8 小時", G => {
  const list = G.NPC_ROSTER.concat(REG), sum = {}; const days = 200;
  for (let i = 0; i < days; i++) {
    const v = G.npcVisitsToday(add(D0, i), "祕密", list, null);
    for (const r of REG) {
      const mine = v.filter(x => x.id === r.id);
      assert.strictEqual(J(mine.map(x => x.place).sort()), J(Object.keys(r.route).sort()), r.id);
      assert.ok(mine[0].start >= 240 && mine[0].start <= 460, "第一站 " + mine[0].start);
      assert.ok(mine.every(x => x.end > x.start && x.end <= 1440));
      sum[r.id] = (sum[r.id] || 0) + mine.reduce((s, x) => s + x.end - x.start, 0);
    }
  }
  const h = sum["v-reg1"] / days / 60; assert.ok(h > 5 && h < 8, "三站平均 " + h.toFixed(1) + " 小時");
});
console.log(`npc_stay.test：${pass} 過，${fail} 沒過`);
if (fail) process.exit(1);
