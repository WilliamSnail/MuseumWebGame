// 佩佩賽跑的時間軸和牆上的畫：畫出來的名次、位置要跟規則算的一樣；沒展出的、可怕的畫不能掛出來
const { test } = require("node:test"), assert = require("node:assert"); let T, S; const load = async () => { T = T || await import("../../web/src/rooms/casino/race_time.js"); S = S || await import("../../shared/story/shown.js"); };
let seed = 7; const rnd = n => { seed = (seed * 48271) % 2147483647; return seed % n; };
// 用另一種寫法跑一場（踩到就從跑道上拿掉），才對得出來
function game() {
  const L = [20, 28, 36][rnd(3)], up = rnd(6), things = []; for (let p = 0; p < 5; p++) { const a = 4 + rnd(L - 11); if (rnd(2)) things.push({ p, at: a, d: 1, key: "k" + p, by: "u" }); if (rnd(2)) { const b = 4 + rnd(L - 11); if (Math.abs(a - b) > 1) things.push({ p, at: b, d: -1, by: "u" }); } }
  const pos = [0, 1, 2, 3, 4].map(p => (p === up ? 1 : 0)), left = things.slice(), fin = [], beats = [], walk = [];
  while (fin.length < 5) { const row = [0, 1, 2, 3, 4].map(() => rnd(5)); beats.push(row); const now = []; for (let p = 0; p < 5; p++) { if (fin.some(f => f.p === p)) continue; const from = pos[p]; pos[p] += row[p]; left.filter(c => c.p === p).sort((a, b) => a.at - b.at).forEach(c => { if (from < c.at && pos[p] >= c.at) { pos[p] += c.d; left.splice(left.indexOf(c), 1); } }); if (pos[p] >= L) now.push({ p, over: pos[p] - L, r: rnd(1000) }); } walk.push(pos.slice()); fin.push(...now.sort((a, b) => b.over - a.over || a.r - b.r).map(f => ({ ...f, b: beats.length }))); }
  const close = fin[0].b === fin[1].b; return { L, up: up === 5 ? null : up, things, walk, fin, run: { start: 0, beatMs: 850, beats, order: fin.map(f => f.p), close, tie: close && fin[0].over === fin[1].over } };
}
test("三百場：衝線的先後跟名次一樣、每拍站的格子跟規則一樣、踩到的只算一次", async () => {
  await load(); for (let g = 0; g < 300; g++) { const v = game(), t = T.raceTime(v), o = v.run.order; for (let i = 1; i < 5; i++) assert.ok(t.cross[o[i]] > t.cross[o[i - 1]], "名次不對"); if (v.run.tie) assert.ok(t.cross[o[1]] - t.cross[o[0]] < 0.02, "一樣遠要同時到");
    for (let p = 0; p < 5; p++) { let before = t.x(p, 0); for (let s = 0; s < t.end; s += 0.05) { const x = t.x(p, s); assert.ok(Math.abs(x - before) < 0.9, "跳太遠"); before = x; if (s < t.cross[p]) assert.ok(x < v.L + 1e-6, "還沒到就過線"); } assert.ok(Math.abs(t.x(p, t.cross[p]) - v.L) < 0.01); }
    v.walk.forEach((row, b) => row.forEach((x, p) => { const at = (b + 1) * t.B + 0.43; if (at < v.fin.find(f => f.p === p).b * t.B - t.B && !v.run.beats[b + 1][p]) assert.ok(Math.abs(t.x(p, at) - x) < 0.02 || t.hits.some(h => h.p === p && Math.abs(h.t - at) < 0.9), `第 ${b} 拍 ${p} 在 ${t.x(p, at)}，要在 ${x}`); }));
    assert.strictEqual(new Set(t.hits.map(h => h.p + ":" + h.at)).size, t.hits.length); assert.ok(t.end + 4 < 45); assert.strictEqual(!!t.slow, v.run.close); }
});
test("真的規則跑三百場：衝線的先後、衝很近、看照片，都跟規則給的一樣", async () => {
  await load(); const R = await import("../../shared/casino/race.js"), { NUM } = await import("../../shared/core/config.js");
  for (let g = 0; g < 300; g++) { const { L, up, things } = game(), c = { L, wax: !!rnd(2), up, things, form: [0, 1, 2, 3, 4].map(() => rnd(3)) }, run = R.casRaceRun(c, () => rnd(1e6) / 1e6), t = T.raceTime({ ...c, run: { ...run, start: 0 } }); if (up != null) assert.strictEqual(t.x(up, 0), NUM.casino.race.cheerPlus);
    for (let i = 1; i < 5; i++) assert.ok(t.cross[run.order[i]] > t.cross[run.order[i - 1]], "名次不對"); const gap = t.cross[run.order[1]] - t.cross[run.order[0]]; assert.strictEqual(gap < 0.01, run.tie); if (run.close) assert.ok(gap < t.B); assert.strictEqual(!!t.slow, run.close || run.tie); }
});
test("牆上的畫：沒展出的、可怕的不掛；這週的在前，不夠用以前的補", async () => {
  await load(); const w = (id, day, san) => ({ id, day, san }), old = { past: true, works: [w("a1", 1), w("a7", 7)] }, last = { past: true, works: [w("b2", 2), w("b3", 3, "0/1D3")] }, now = { dayNo: 3, works: [w("c1", 1), w("c3", 3), w("c4", 4), w("c2", 2, "1/1D4")] };
  assert.deepStrictEqual(S.shownWorks([old, last, now], 9).map(x => x.id), ["c3", "c1", "b2", "a7", "a1"]); assert.deepStrictEqual(S.shownWorks([old, last, now], 3).map(x => x.id), ["c3", "c1", "b2"]); assert.deepStrictEqual(S.shownWorks([], 3), []);
});
