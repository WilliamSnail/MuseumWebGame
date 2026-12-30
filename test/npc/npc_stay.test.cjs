// 天天來、待比較久的常客（旅客檔的 stay）：node test/npc/npc_stay.test.cjs（npm test 也會跑）
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const add = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const D0 = "2026-11-16";
const reg = (id, route) => ({ id, name: id, kind: "traveler", likes: [], route, arc: [], budget: { tier: "drifter", perDay: 10000, max: 5000 }, stay: { daily: true, mul: 1.5 } });
const REG = [reg("v-reg1", { hall: 8, food: 6, bj: 6 }), reg("v-reg2", { hall: 6, food: 8 }), reg("v-reg3", { hall: 10, craft: 3 })];
const NPCS = require("fs").readdirSync("content/npc").sort().map(f => JSON.parse(require("fs").readFileSync("content/npc/" + f, "utf8"))); // 整份檔（名單 roster 沒有 stay）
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
T("名單上的常客：都有展廳留言、每天換壹句、連續 6 天不重複；別人照舊用故事線的字", G => {
  const reg = G.NPC_ROSTER.filter(n => n.talk); assert.ok(reg.length >= 3);
  for (const n of reg) for (let i = 0; i < 60; i++) {
    const six = [0, 1, 2, 3, 4, 5].map(k => G.npcStoryLine(n.id, add(D0, i + k), null).text);
    assert.strictEqual(new Set(six).size, 6, n.id); assert.ok(six.every(s => n.talk.includes(s)));
  }
  const o = G.NPC_ROSTER.find(n => !n.talk && n.arc.length), d = o.arc[0].from;
  assert.strictEqual(G.npcStoryLine(o.id, d, null).text, o.arc[0].text);
});
T("晚上才到的常客每天輪壹位下午 1～2 點就來（12-31 起），其他人晚上 7～8 點到；四位都輪得到、時間沒被切掉", G => {
  const all = NPCS.filter(G.npcTakesTurn).map(n => n.id).sort(), seen = [];
  assert.deepStrictEqual(all, ["v-bin", "v-jie", "v-wei", "v-weima"]);
  for (let i = 0; i < 120; i++) {
    const day = add("2026-12-31", i), vs = G.npcVisitsToday(day, "祕密" + i, NPCS, null), pm = [];
    for (const id of all) {
      const v = vs.filter(x => x.id === id), first = v[0].start;
      assert.ok(v.every(x => x.end > x.start) && v[v.length - 1].end <= 1440, id + " " + day);
      if (first < 780) { pm.push(id); assert.ok(first >= 480 && first <= 540, id + " " + first); } else assert.ok(first >= 840 && first <= 900, id + " " + first);
    }
    assert.strictEqual(pm.length, 1, day + " " + pm);
    seen.push(pm[0]);
  }
  for (let i = 0; i + 4 <= seen.length; i++) assert.strictEqual(new Set(seen.slice(i, i + 4)).size, 4, "連續四天四位都不一樣");
});
T("12-31 之前的行程照舊：不輪、有名字的旅客也用原本的比重；之後下午的比重比較高", G => {
  assert.strictEqual(G.npcEarlyToday("2026-12-30", NPCS), null);
  const run = () => J(G.npcVisitsToday("2026-12-30", "祕密", NPCS, null)), before = run();
  G.NUM.npc.pmFrom = "9999-01-01";
  assert.strictEqual(run(), before);
  G.NUM.npc.pmFrom = "2026-12-31";
  assert.strictEqual(J(G.npcHourWeights("2026-12-30")), J(G.NUM.casino.npcSpend.npcWeights));
  const w = G.npcHourWeights("2026-12-31"), pm = a => a.slice(8, 14).reduce((x, y) => x + y, 0) / a.reduce((x, y) => x + y, 0);
  assert.strictEqual(w.length, 24);
  assert.ok(pm(w) > pm(G.NUM.casino.npcSpend.npcWeights) * 1.2);
});
T("名單上的三位常客：每天都在，展廳去得到，一天平均 5～8 小時", G => {
  for (const id of ["v-wei", "v-bin", "v-jie"]) { let sum = 0; for (let i = 0; i < 60; i++) { const v = G.npcVisitsToday(add("2026-12-25", i), "祕密", NPCS, null).filter(x => x.id === id); assert.ok(v.some(x => x.place === "hall"), id); sum += v.reduce((s, x) => s + x.end - x.start, 0); } const h = sum / 3600; assert.ok(h >= 5 && h <= 8, id + " " + h.toFixed(1)); console.log("  ", id, h.toFixed(1), "小時"); }
});
T("三位常客（stay.until）：到了以後一路都在館裡，待到晚上 11:50 以後；到的時間跟沒寫 until 一樣", G => {
  const old = NPCS.map(n => (n.stay && n.stay.until ? { ...n, stay: { ...n.stay, until: undefined } } : n)), end = (23 - 5) * 60 + 50;
  for (let i = 0; i < 200; i++) {
    const d = add("2026-12-25", i), a = G.npcVisitsToday(d, "祕密", NPCS, null), b = G.npcVisitsToday(d, "祕密", old, null);
    assert.strictEqual(J(a.map(v => [v.key, v.start])), J(b.map(v => [v.key, v.start])), d);
    for (const id of ["v-wei", "v-bin", "v-jie"]) { const v = a.filter(x => x.id === id); assert.ok(v[v.length - 1].end >= end, id + " " + d); for (let k = 1; k < v.length; k++) assert.strictEqual(v[k - 1].end, v[k].start, id + " 中間離開了"); }
  }
});
T("三位常客：晚上 8 點到 11:50 三位每天都在館裡（翊文 12-25）", G => {
  for (let i = 0; i < 300; i++) for (const id of ["v-wei", "v-bin", "v-jie"]) { const d = add("2026-12-25", i), v = G.npcVisitsToday(d, "祕密", NPCS, null).filter(x => x.id === id); assert.ok(v[0].start <= (20 - 5) * 60 && v[v.length - 1].end >= (23 - 5) * 60 + 50, id + " " + d + " " + v[0].start); }
});
console.log(`npc_stay.test：${pass} 過，${fail} 沒過`);
if (fail) process.exit(1);
