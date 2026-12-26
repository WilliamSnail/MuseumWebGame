// 佩佩賽跑的時間軸和牆上的畫：畫出來的名次、位置要跟規則算的一樣；沒展出的、可怕的畫不能掛出來
const { test } = require("node:test"), assert = require("node:assert"); let T, S, C, R; const load = async () => { T = T || await import("../../web/src/rooms/casino/race_time.js"); S = S || await import("../../shared/story/shown.js"); C = (await import("../../shared/core/config.js")).NUM.casino.race; R = await import("../../shared/casino/race.js"); };
let seed = 7; const rnd = n => { seed = (seed * 48271) % 2147483647; return seed % n; };
// 用另一種寫法跑一場（踩到就從跑道上拿掉），才對得出來
function game() {
  const L = C.Lmin + rnd(C.Lmax - C.Lmin + 1), up = rnd(6), things = []; for (let p = 0; p < 5; p++) { const a = 4 + rnd(L - 11); if (rnd(2)) things.push({ p, at: a, d: 1, key: "k" + p, by: "u" }); if (rnd(2)) { const b = 4 + rnd(L - 11); if (Math.abs(a - b) > 1) things.push({ p, at: b, d: -1, by: "u" }); } }
  const pos = [0, 1, 2, 3, 4].map(p => (p === up ? 1 : 0)), left = things.slice(), fin = [], beats = [], walk = [];
  while (fin.length < 5) { const row = [0, 1, 2, 3, 4].map(() => rnd(5)); beats.push(row); const now = []; for (let p = 0; p < 5; p++) { if (fin.some(f => f.p === p)) continue; const from = pos[p]; pos[p] += row[p]; left.filter(c => c.p === p).sort((a, b) => a.at - b.at).forEach(c => { if (from < c.at && pos[p] >= c.at) { pos[p] += c.d; left.splice(left.indexOf(c), 1); } }); if (pos[p] >= L) now.push({ p, over: pos[p] - L, r: rnd(1000) }); } walk.push(pos.slice()); fin.push(...now.sort((a, b) => b.over - a.over || a.r - b.r).map(f => ({ ...f, b: beats.length }))); }
  const close = fin[0].b === fin[1].b; return { L, runSec: R.casRaceRunSec(L), up: up === 5 ? null : up, things, walk, fin, run: { start: 0, beatMs: 850, beats, order: fin.map(f => f.p), close, tie: close && fin[0].over === fin[1].over } };
}
test("三百場：衝線的先後跟名次一樣、每拍站的格子跟規則一樣、踩到的只算一次", async () => {
  await load(); for (let g = 0; g < 300; g++) { const v = game(), t = T.raceTime(v), o = v.run.order; for (let i = 1; i < 5; i++) assert.ok(t.cross[o[i]] > t.cross[o[i - 1]], "名次不對"); if (v.run.tie) assert.ok(t.cross[o[1]] - t.cross[o[0]] < 0.02, "一樣遠要同時到");
    for (let p = 0; p < 5; p++) { let before = t.x(p, 0); for (let s = 0; s < t.end; s += 0.05) { const x = t.x(p, s); assert.ok(Math.abs(x - before) < 0.9, "跳太遠"); before = x; if (s < t.cross[p]) assert.ok(x < v.L + 1e-6, "還沒到就過線"); } assert.ok(Math.abs(t.x(p, t.cross[p]) - v.L) < 0.01); }
    v.walk.forEach((row, b) => row.forEach((x, p) => { const at = (b + 1) * t.B + 0.43; if (at < v.fin.find(f => f.p === p).b * t.B - t.B && !v.run.beats[b + 1][p]) assert.ok(Math.abs(t.x(p, at) - x) < 0.02 || t.hits.some(h => h.p === p && Math.abs(h.t - at) < 0.9), `第 ${b} 拍 ${p} 在 ${t.x(p, at)}，要在 ${x}`); }));
    assert.strictEqual(new Set(t.hits.map(h => h.p + ":" + h.at)).size, t.hits.length); assert.ok(t.end + 4 < v.runSec - 3 + C.stepSec.pay); assert.strictEqual(!!t.slow, v.run.close && t.end + 6 <= v.runSec - 3); }
});
test("真的規則跑三百場：衝線的先後、衝很近、看照片，都跟規則給的一樣", async () => {
  await load(); const R = await import("../../shared/casino/race.js"), { NUM } = await import("../../shared/core/config.js");
  for (let g = 0; g < 300; g++) { const { L, up, things } = game(), c = { L, wax: !!rnd(2), up, things, form: [0, 1, 2, 3, 4].map(() => rnd(3)) }, run = R.casRaceRun(c, () => rnd(1e6) / 1e6), runSec = R.casRaceRunSec(L), t = T.raceTime({ ...c, runSec, run: { ...run, start: 0 } }); if (up != null) assert.strictEqual(t.x(up, 0), NUM.casino.race.cheerPlus);
    for (let i = 1; i < 5; i++) assert.ok(t.cross[run.order[i]] > t.cross[run.order[i - 1]], "名次不對"); const gap = t.cross[run.order[1]] - t.cross[run.order[0]]; assert.strictEqual(gap < 0.01, run.tie); if (run.close) assert.ok(gap < t.B); assert.strictEqual(!!t.slow, (run.close || run.tie) && t.end + 6 <= runSec - 3); }
});
// 真的規則分段抽、隨機丟東西。回傳每一段抽好那時候給畫面的樣子（最後一個有名次）
async function live() {
  const R = await import("../../shared/casino/race.js"), { L, up, things } = game(), c = { L, wax: !!rnd(2), up, things, form: [0, 1, 2, 3, 4].map(() => rnd(3)) }, run = R.casRaceRunNew(c), seg = 4, views = [], all = things.slice();
  while (!run.order) { const now = [0, 1, 2, 3, 4].flatMap(p => [1, -1].map(d => ({ p, at: null, d, by: "x" + p + d, beat: run.beats.length }))).filter(t => !run.fin[t.p] && !rnd(4) && (t.d > 0 || run.pos[t.p] > 0)); all.push(...now); R.casRaceRunSeg(c, run, now, () => rnd(1e6) / 1e6); views.push(JSON.parse(JSON.stringify({ ...c, runSec: R.casRaceRunSec(L), things: all, run: { start: 0, beatMs: 850, seg, next: null, beats: run.beats, order: run.order, close: run.close, tie: run.tie } }))); }
  return { views, run, L, all };
}
test("分段給和一次全給：走到的位置一樣，踩到的、名次跟規則一樣，沒有名次就不重看", async () => {
  await load(); const O = await import("../../shared/casino/race_odds.js"), { NUM } = await import("../../shared/core/config.js"), C = NUM.casino.race; let hit = 0;
  for (let g = 0; g < 200; g++) {
    const { views, run, L, all } = await live(), full = T.raceTime(views[views.length - 1]), B = full.B;
    views.forEach((v, i) => { const t = T.raceTime(v), n = v.run.beats.length, last = i === views.length - 1; assert.strictEqual(t.end === Infinity, !last); if (!last) assert.strictEqual(t.slow, null); for (let p = 0; p < 5; p++) for (let s = 0; s <= (n - 1) * B; s += 0.21) assert.ok(Math.abs(t.x(p, s) - full.x(p, s)) < (t.cross[p] != null && s > t.cross[p] - B ? 0.1 : 0.001), `第 ${i} 段 ${p} 在 ${s} 秒：${t.x(p, s)}／${full.x(p, s)}`); });
    for (let p = 0; p < 5; p++) { const lane = O.casRaceLane(all, p), used = O.casRaceUsed(run.beats, p, lane, all.length && views[0].up === p ? C.cheerPlus : 0, all.filter(t => t.beat != null)); assert.deepStrictEqual(full.hits.filter(h => h.p === p && !h.live).map(h => h.at).sort(), lane.filter((_, i) => used >> i & 1).map(c => c.at).sort()); assert.ok(full.x(p, full.cross[p] + 0.001) >= L - 0.05); }
    for (let i = 1; i < 5; i++) assert.ok(full.cross[run.order[i]] > full.cross[run.order[i - 1]], "名次不對"); assert.strictEqual(full.lead, run.order[0]); hit += full.hits.filter(h => h.live).length;
    assert.ok(full.end >= (Math.ceil(run.beats.length / 4) - 1) * 4 * B - C.lockSec + 0.99, "名次還沒出來就重看"); assert.ok(full.total + 3 < R.casRaceRunSec(L) + C.stepSec.pay, "結算完了還在演 " + full.total);
  }
  assert.ok(hit > 200);
});
test("下一段晚到：自己慢慢往前走著等，不過線、不碰還沒踩到的東西；接上以後不往回跳，追得上", async () => {
  await load(); let walk = 0, still = 0; for (let g = 0; g < 60; g++) { const { views } = await live(); for (let i = 0; i + 1 < views.length; i++) for (const late of [-0.4, 0.3, 2.5]) {
    const a = T.raceTime(views[i]), b = T.raceTime(views[i + 1]), n = views[i].run.beats.length, at = n * a.B + late, j = T.raceJoin(a, b, at), back = new Set(b.hits.filter(h => h.d < 0).map(h => h.p));
    for (let p = 0; p < 5; p++) { assert.ok(Math.abs(a.x(p, at) - j.x(p, at)) < 0.01, "接的那一刻跳了"); let was = j.x(p, at); for (let s = at; s < at + 5; s += 0.05) { const x = j.x(p, s); if (!back.has(p)) assert.ok(x > was - 0.03, `往回跳 ${was}→${x}`); assert.ok(x - was < 1.3, "一下跳太遠 " + (x - was)); was = x; } if (at + 4.9 < b.B * (views[i + 1].run.beats.length + 9)) { const over = j.x(p, at + 5) - b.x(p, at + 5); assert.ok(over > -0.05 && over < (a.x(p, at) > b.x(p, at) ? 2.5 : 0.05), "沒追上 " + over); }
      const end = n * a.B, step = views[i].run.beats[n - 1][p]; if (a.cross[p] == null) { const go = a.x(p, end + 0.5) - a.x(p, end); walk += step > 0 && go > 0.2; still += step > 0; for (let s = end + 0.5; s < end + 20; s += 0.5) { assert.ok(a.x(p, s) < a.L - 0.9, "等的時候過線"); assert.ok(a.x(p, s + 0.5) >= a.x(p, s) - 1e-9); } } }
  } } assert.ok(walk > still * 0.6, `還是停在原地 ${walk}／${still}`);
});
test("等名次：等很久才寫「等名次出來」，一等就等到名次出來；重看來不及在結算前演完就跳過", async () => {
  await load(); let long = 0, skip = 0;
  for (let g = 0; g < 600; g++) {
    const { views, run, L } = await live(), short = g % 2 === 0, budget = short ? Math.round(12 + L * 0.42) - 6 : R.casRaceRunSec(L); // 一半故意給短一點：現在的時間很寬，不然走不到跳過重看那條路
    views.forEach(v => (v.runSec = budget));
    const t = T.raceTime(views[views.length - 1]), ripe = [...t.cross].sort((a, b) => a - b)[2] + 0.35, wait = t.end - ripe;
    for (let s = 0; s < t.total; s += 0.1) { if (t.waits(s)) assert.ok(s > ripe && s < t.end); if (wait > 1.5 && s > ripe + 0.5 && s < t.end) assert.ok(t.waits(s), "沒寫"); if (wait < 1.4) assert.ok(!t.waits(s), "閃一下"); }
    if (wait > 1.5) long++;
    if (t.slow) assert.ok(t.total <= budget - 3 + 1e-9, "重看被結算切掉"); else if (run.close) { skip++; assert.ok(t.total + T.SLOW_SEC > budget - 3, "來得及卻沒重看"); }
    const before = T.raceTime(views[views.length - 2] || views[0]); for (const s of [ripe + 3, ripe + 20]) if (before.end === Infinity && before.cross.filter(c => c != null).length > 2) assert.ok(before.waits(s), "名次一直沒來，要寫"); // 伺服器晚到
  }
  assert.ok(long > 5 && skip > 0, long + "／" + skip);
});
test("牆上的畫：沒展出的、可怕的不掛；這週的在前，不夠用以前的補", async () => {
  await load(); const w = (id, day, san) => ({ id, day, san }), old = { past: true, works: [w("a1", 1), w("a7", 7)] }, last = { past: true, works: [w("b2", 2), w("b3", 3, "0/1D3")] }, now = { dayNo: 3, works: [w("c1", 1), w("c3", 3), w("c4", 4), w("c2", 2, "1/1D4")] };
  assert.deepStrictEqual(S.shownWorks([old, last, now], 9).map(x => x.id), ["c3", "c1", "b2", "a7", "a1"]); assert.deepStrictEqual(S.shownWorks([old, last, now], 3).map(x => x.id), ["c3", "c1", "b2"]); assert.deepStrictEqual(S.shownWorks([], 3), []);
});
test("衝一下：還沒送到畫面的那一拍不先說；時間照拍子算", async () => {
  await load(); const v = { L: 28, things: [], up: null, run: { beatMs: 850, start: 0, beats: [[2, 2, 2, 2, 2], [3, 2, 2, 2, 2]], surge: [{ p: 0, beat: 1, by: ["a"] }, { p: 1, beat: 5, by: [] }] } }, t = T.raceTime(v);
  assert.deepStrictEqual(t.surges, [{ p: 0, t: 0.85, by: ["a"] }]); assert.deepStrictEqual(T.raceTime({ ...v, run: { ...v.run, surge: undefined } }).surges, []);
});
