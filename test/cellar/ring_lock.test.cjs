// 星盤鎖和銅門（shared/cellar/ring_lock.js、copper_door.js）：node test/cellar/ring_lock.test.cjs
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(load()); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const ALL = []; for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) for (let c = 0; c < 4; c++) ALL.push([a, b, c]);
const DAY = "2027-01-04"; // 週一
const plus = (G, n) => G.addDays(DAY, n);
const P0 = G => { G.setRng(() => 0.37); return G.newProfile("challenge"); };
const ansOf = (G, P, d) => G.makeLock(P.cellar.lock.seed, d).ans;
const wrongOf = (G, P, d) => { const a = ansOf(G, P, d); return [(a[0] + 1) % 4, a[1], a[2]]; };
const solve = (G, P, d) => { G.lockView(P, d); return G.tryLock(P, ansOf(G, P, d), d); };
const codeOf = (G, w) => Array.from(G.doorQuestions(w), q => q.n());

T("每一題答案剛好一個，少任何一條線索都解不出來；每種答案都出得來（三隻同一邊不骰出來）", G => {
  const seen = new Set();
  for (let seed = 0; seed < 40; seed++) for (let d = 0; d < 60; d++) {
    const { ans, clues } = G.makeLock(seed, plus(G, d));
    assert.strictEqual(clues.length, 4);
    const fit = cs => ALL.filter(p => cs.every(c => G.clueOk(c, p)));
    assert.strictEqual(fit(clues).join("|"), ans.join());
    clues.forEach((_, i) => assert.ok(fit(clues.filter((x, j) => j !== i)).length > 1, "少一條還是解得出來"));
    assert.ok(!(ans[0] === ans[1] && ans[1] === ans[2]));
    seen.add(ans.join());
  }
  assert.strictEqual(seen.size, 60);
});
T("轉外圈帶動中圈、轉中圈帶動內圈、轉內圈只有自己動；從哪裡都轉得到每一種排法", G => {
  assert.strictEqual(G.turnRing([0, 0, 0], 0, 1).join(), "1,1,0");
  assert.strictEqual(G.turnRing([0, 0, 0], 1, -1).join(), "0,3,3");
  assert.strictEqual(G.turnRing([0, 0, 3], 2, 1).join(), "0,0,0");
  const seen = new Set(["0,0,0"]); let q = [[0, 0, 0]];
  while (q.length) { const nx = []; for (const s of q) for (const r of [0, 1, 2]) for (const d of [1, -1]) { const t = G.turnRing(s, r, d); if (!seen.has(t.join())) { seen.add(t.join()); nx.push(t); } } q = nx; }
  assert.strictEqual(seen.size, 64);
});
T("指定日子的答案照寫的，可以是三隻同一邊，照樣解得開", G => {
  G.LOCK_DAYS[DAY] = [2, 2, 2];
  const { ans, clues } = G.makeLock(5, DAY);
  assert.strictEqual(ans.join(), "2,2,2");
  assert.strictEqual(ALL.filter(p => clues.every(c => G.clueOk(c, p))).length, 1);
});
T("舊存檔沒有這一欄也能讀；讀過存檔、重新整理還是同一題；畫面拿不到答案", G => {
  const P = P0(G); P.cellar = { best: 0, cleared: {}, run: null };
  const v = G.lockView(P, DAY), again = JSON.parse(JSON.stringify(P));
  assert.deepStrictEqual(JSON.stringify(G.lockView(again, DAY)), JSON.stringify(v));
  assert.ok(!("ans" in v)); assert.strictEqual(v.hint, null);
  const kept = G.migrateSave(Object.assign(G.newSave(), { challenge: again })).challenge;
  if (kept) assert.strictEqual(kept.cellar.lock.seed, P.cellar.lock.seed);
});
T("解開給靈感和一張紙片，一天只能一次", G => {
  const P = P0(G), was = P.insp, r = solve(G, P, DAY);
  assert.ok(r.ok); assert.strictEqual(r.insp, G.NUM.lockDoor.solve); assert.strictEqual(P.insp, was + r.insp); assert.strictEqual(r.papers, 1);
  assert.strictEqual(G.tryLock(P, ansOf(G, P, DAY), DAY).reason, "done");
  assert.strictEqual(P.insp, was + r.insp);
});
T("用過提示少一點靈感，紙片照拿；提示只說對的那一環，一天一次", G => {
  const P = P0(G), h = G.hintLock(P, DAY);
  assert.strictEqual(ansOf(G, P, DAY)[h.ring], h.side); assert.strictEqual(G.hintLock(P, DAY), null);
  const r = solve(G, P, DAY); assert.strictEqual(r.insp, G.NUM.lockDoor.hinted); assert.strictEqual(r.papers, 1);
});
T("錯了說第一條對不上的線索；次數用完才能硬撬，硬撬沒有紙片；隔天重來", G => {
  const P = P0(G); G.lockView(P, DAY); const bad = wrongOf(G, P, DAY);
  assert.ok(!G.pryLock(P, DAY).ok);
  for (let i = 1; i <= G.NUM.lockDoor.tries; i++) {
    const r = G.tryLock(P, bad, DAY); assert.strictEqual(r.reason, "wrong"); assert.strictEqual(r.left, G.NUM.lockDoor.tries - i);
    assert.ok(!G.clueOk(G.lockView(P, DAY).clues[r.bad], bad));
  }
  assert.strictEqual(G.tryLock(P, ansOf(G, P, DAY), DAY).reason, "tries");
  assert.strictEqual(G.pryLock(P, DAY).insp, G.NUM.lockDoor.pry); assert.ok(!G.pryLock(P, DAY).ok);
  assert.strictEqual(G.lockView(P, DAY).papers, 0);
  assert.strictEqual(G.lockView(P, plus(G, 1)).left, G.NUM.lockDoor.tries);
});
T("累計次數（看有沒有人玩）：解開、用提示、硬撬，換日不清", G => {
  const P = P0(G), d2 = plus(G, 1), d3 = plus(G, 2);
  solve(G, P, DAY); G.hintLock(P, d2); solve(G, P, d2);
  const bad = wrongOf(G, P, d3); for (let i = 0; i < G.NUM.lockDoor.tries; i++) G.tryLock(P, bad, d3);
  G.pryLock(P, d3);
  assert.deepStrictEqual(Object.assign({}, P.cellar.lock.n), { solve: 2, hint: 1, pry: 1 });
});
T("每天開始的樣子是昨天停的、外圈被動過一格；不會一開始就是答案", G => {
  const P = P0(G);
  for (let d = 0; d < 80; d++) {
    const day = plus(G, d), last = P.cellar.lock && P.cellar.lock.last, v = G.lockView(P, day), ans = ansOf(G, P, day).join();
    assert.notStrictEqual(v.start.join(), ans);
    if (last && G.turnRing(last, 0, 1).join() !== ans) assert.strictEqual(v.start.join(), G.turnRing(last, 0, 1).join());
    solve(G, P, day);
  }
});
T("換參觀者，紙片和門都留著", G => {
  const P = P0(G); G.ensureDay(P, DAY); solve(G, P, DAY); G.nextVisitor(P);
  assert.strictEqual(G.lockView(P, DAY).papers, 1);
});
T("銅門的題目夠多、答案都是 0～9；兩年內每一週三題的答案都不一樣", G => {
  assert.ok(G.DOOR_QS.length >= 15);
  G.DOOR_QS.forEach(q => assert.ok(Number.isInteger(q.n()) && q.n() >= 0 && q.n() <= 9, `${q.id}＝${q.n()}`));
  for (let i = 0; i < 104; i++) { const c = codeOf(G, G.isoWeek(plus(G, i * 7))); assert.strictEqual(new Set(c).size, 3); }
});
T("DOOR_WEEKS、LOCK_DAYS 寫的格式對：題目 id 存在、東西有名字和字、能留的剛好兩樣", G => {
  const items = Array.from(G.DOOR_POOL);
  Object.entries(G.DOOR_WEEKS).forEach(([w, d]) => {
    assert.ok(G.isoMonday(w), w);
    if (d.qs) { assert.strictEqual(d.qs.length, 3, w); d.qs.forEach(x => { const id = x.id || x; assert.ok(G.DOOR_QS.some(q => q.id === id), `${w}：沒有 ${id} 這一題`); if (typeof x === "object") assert.ok(x.text, `${w}：${id} 沒寫字`); }); assert.strictEqual(new Set(codeOf(G, w)).size, 3, `${w}：三題的答案有一樣的`); }
    if (d.item) items.push(d.item);
  });
  items.forEach(x => { assert.ok(x.name && x.lines.length); assert.strictEqual(x.leave.length, 2, x.name); });
  Object.values(G.LOCK_DAYS).forEach(a => assert.ok(a.length === 3 && a.every(n => n >= 0 && n < 4)));
});
T("那一週可以換題目的說法，答案還是從資料算；沒換的照原本的字", G => {
  const P = P0(G), w = G.isoWeek(DAY);
  G.DOOR_WEEKS[w] = { qs: ["floors", { id: "jobs", text: "換過的說法" }, "badges"] };
  [0, 1, 2].forEach(i => solve(G, P, plus(G, i)));
  const notes = Array.from(G.doorView(P, plus(G, 2)).notes);
  assert.strictEqual(notes[1].text, "換過的說法"); assert.strictEqual(notes[0].text, G.DOOR_QS.find(q => q.id === "floors").text);
  assert.ok(G.tryDoor(P, [G.CELLAR.length, G.JOBS.length, G.ROOM_BADGES.length], plus(G, 2)).ok);
});
T("湊滿三張才開得了門；題目拿到紙片才看得到；轉錯說對幾個，一天三次；開了給靈感和東西", G => {
  const P = P0(G), w = G.isoWeek(DAY), code = codeOf(G, w);
  solve(G, P, DAY);
  assert.strictEqual(G.tryDoor(P, code, DAY).reason, "papers");
  assert.strictEqual(Array.from(G.doorView(P, DAY).notes, n => !!n.text).join(), "true,false,false");
  solve(G, P, plus(G, 1)); solve(G, P, plus(G, 2));
  const d = plus(G, 2), off = [code[0], code[1], (code[2] + 1) % 10];
  for (let i = 0; i < G.NUM.lockDoor.tries; i++) assert.strictEqual(G.tryDoor(P, off, d).right, 2);
  assert.strictEqual(G.tryDoor(P, code, d).reason, "tries");
  const was = P.insp, r = G.tryDoor(P, code, plus(G, 3));
  assert.ok(r.ok); assert.strictEqual(P.insp, was + G.NUM.lockDoor.door); assert.ok(r.item.name);
  assert.strictEqual(G.doorTarget(P, plus(G, 3)), null);
  assert.ok(!JSON.stringify(G.doorView(P, d)).includes("\"n\""));
});
T("換週：紙片歸零，門重來", G => {
  const P = P0(G); [0, 1].forEach(i => solve(G, P, plus(G, i)));
  assert.strictEqual(G.doorView(P, plus(G, 6)).have, 2);
  assert.strictEqual(G.doorView(P, plus(G, 7)).have, 0);
});
T("這週開過了，再湊三張可以補開最早沒開的那扇，補開不給靈感；沒有寫進 DOOR_WEEKS 的週不能補", G => {
  const old = G.isoWeek(plus(G, 0)), P = P0(G);
  G.DOOR_WEEKS[old] = { item: { name: "舊的", lines: ["a"], leave: ["x", "y"] } };
  [7, 8, 9, 10, 11, 12].forEach(i => solve(G, P, plus(G, i)));
  const d = plus(G, 12), now = G.isoWeek(d);
  assert.ok(G.tryDoor(P, codeOf(G, now), d).ok);
  const t = G.doorTarget(P, d); assert.strictEqual(t.week, old); assert.strictEqual(t.makeup, true);
  const was = P.insp, r = G.tryDoor(P, codeOf(G, old), d);
  assert.ok(r.ok); assert.strictEqual(r.insp, 0); assert.strictEqual(P.insp, was); assert.strictEqual(r.item.name, "舊的");
  assert.strictEqual(G.doorTarget(P, d), null);
  assert.strictEqual(Array.from(G.doorView(P, d).opened, o => o.week).join(), [old, now].join());
});
T("留一樣東西在門裡：開過的門才行，一扇只能選一次", G => {
  const P = P0(G), w = G.isoWeek(DAY);
  assert.strictEqual(G.leaveInDoor(P, w, 0, DAY), false);
  [0, 1, 2].forEach(i => solve(G, P, plus(G, i))); G.tryDoor(P, codeOf(G, w), plus(G, 2));
  assert.strictEqual(G.leaveInDoor(P, w, 5, plus(G, 2)), false);
  assert.strictEqual(G.leaveInDoor(P, w, 1, plus(G, 2)), true);
  assert.strictEqual(G.leaveInDoor(P, w, 0, plus(G, 2)), false);
  assert.strictEqual(G.doorView(P, plus(G, 2)).opened[0].left, 1);
});
T("自由模式照樣能玩，不給靈感；每種線索都有一句話", G => {
  G.setRng(() => 0.37); const P = G.newProfile("free");
  assert.strictEqual(solve(G, P, DAY).insp, 0); assert.strictEqual(P.insp, 0);
  for (let i = 0; i < 200; i++) G.makeLock(i, DAY).clues.forEach(c => { const t = G.clueText(c); assert.ok(t.endsWith("。") && !t.includes("undefined"), t); });
});
console.log(`星盤鎖和銅門：${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
