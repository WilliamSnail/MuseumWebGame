// 賽馬的立體跑道（web/src/rooms/casino/race_3d.js）：真的跑那支程式，只有網頁元件和顯示卡是假的，時間自己往前推。
// 要擋住的：離開或切分頁以後卡住、中途進來對不上時間、換下一場時舊的還在演、鏡頭抖或第一名跑出畫面、賽道翻面、一場一場跑下來東西越積越多。
// 沒給 track 的是換版以前的直線場；給了的是隨機賽道（固定幾條種子）。要掃幾百條用 race_scan.cjs。
const { test } = require("node:test"), assert = require("node:assert"), { El, F, doc, pass, stage } = require("./fake_gl.cjs"), { scan } = require("./race_scan.cjs");
for (const k of ["setInterval", "setTimeout"]) { const was = globalThis[k]; globalThis[k] = (...a) => was(...a).unref(); } globalThis.document = doc; // ui_core.js 會留著計時器，不放掉的話測完關不掉
let X, T; const open = async (w = 890, h = 300) => { X = X || await import("../../web/src/rooms/casino/race_3d.js"); T = T || await import("../../web/src/rooms/casino/race_time.js"); F.jobs = []; F.still = false; F.gpu = true; F.pictures = true; doc.hidden = false; const host = new El("div", w, h); return { host, it: await X.makeRace({ host, now: () => F.now * 1000 }) }; };
const BEATS = [[3, 1, 2, 1, 2], [3, 2, 2, 1, 2], [2, 3, 3, 2, 3], [4, 2, 2, 1, 2], [2, 2, 3, 0, 3], [1, 3, 2, 3, 2], [2, 3, 3, 3, 2], [1, 2, 3, 4, 3], [2, 2, 3, 4, 2], [1, 3, 2, 3, 3], [2, 4, 4, 4, 2], [3, 3, 3, 3, 3], [2, 2, 2, 2, 2]];
const V = (step, more = {}) => ({ race: 41, step, L: 28, wax: false, up: 1, pepe: [1, 0, 1, 2, 1].map(form => ({ form })), who: [{ uid: "me", name: "你" }], things: [{ p: 3, at: 12, d: -1, by: "me" }, { p: 1, at: 9, d: 1, by: "me" }], run: step === "run" || step === "pay" ? { start: (F.now + 3) * 1000, beatMs: 850, beats: BEATS, order: [1, 2, 3, 4, 0], close: true, tie: false } : null, ...more });
const until = async (p, max = 30) => { let done = false; p.then(() => { done = true; }); const t = F.now; while (!done && F.now - t < max) await pass(0.05); assert.ok(done, "演不完"); return F.now - t; }, count = () => { let n = 0; stage.view.draw(stage.ren); stage.ren.scene.traverse(() => n++); return n; };
const out = host => host.kids.find(k => k.className === "r3-out").kids.filter(t => t.className === "r3-far" && t.style.visibility === "visible").map(t => t.kids[1].data);

test("沒有顯示卡：回 null，畫面檔用平面的", async () => { await open(); F.gpu = false; assert.strictEqual(await X.makeRace({ host: new El("div", 300, 300) }), null); });
test("立體佩佩：每個動作從頭到尾都不壞、停著的動作會回到地上；五隻加起來不超過 45000 面，影子只畫一半以下", async () => { // 手機要畫兩次（影子、本人），加東西先看這裡
  await open(); const { troopOf } = await import("../../web/src/rooms/casino/race_troop.js"), { ACTS } = await import("../../web/src/fx/pepe_body.js"), { RACE_WHO } = await import("../../web/src/rooms/casino/race_who.js"), t = await troopOf(RACE_WHO); assert.ok(t.tris < 45000, t.tris + " 面");
  t.group.traverse(o => { if (!o.isMesh || !o.onBeforeShadow || !Object.hasOwn(o, "onBeforeShadow")) return; const all = o.geometry.getIndex().count; o.onBeforeShadow(); assert.ok(o.geometry.drawRange.count > 0 && o.geometry.drawRange.count < all / 2); o.onAfterShadow(); assert.strictEqual(o.geometry.drawRange.count, Infinity); });
  for (const name of Object.keys(ACTS)) for (let i = 0; i < 5; i++) for (let s = 0; s < 3; s += 0.1) { t.put(i, 1, 2, 3, 0.5, 1.2); t.act(i, name, s, { hug: s > 1, dash: s % 1, climb: s % 1, top: s % 1, tired: 1, fall: 1 - s % 1, crest: s % 1, land: s % 1, slow: s % 1, oops: [Math.floor(s), s % 1] }); assert.ok(t.pose(i).every((x, k) => Number.isFinite(x) && (k === 2 || Math.abs(x) < 1)), name); }
  for (const name of ["eager", "jump", "stand", "sad"]) { t.act(0, name, 0.4, { much: 0 }); assert.ok(Math.abs(t.pose(0)[0]) < 1e-6, name + " 停不下來"); } t.free();
});
test("從倒數演到完：時間對，最後停在第一名", async () => { const { it } = await open(); it.set(V("bet")); const v = V("run"), all = T.raceTime(v).total + 3, sec = await until(it.play(v)); assert.ok(Math.abs(sec - all) < 0.3, sec + " / " + all); assert.ok(all < 25, "比跑的那一步還長：" + all); assert.match(it.peek().say, /第壹名　黃/); it.free(); });
test("中途進來：從現在那一秒接著演，前面的不補", async () => { const { it } = await open(), v = V("run"); v.run.start = (F.now - 5) * 1000; const p = it.play(v); await pass(0.1); const t = T.raceTime(v); it.peek().at.forEach((x, i) => assert.ok(Math.abs(x - t.x(i, 5.05)) < 0.4)); assert.ok(await until(p) < t.total - 4.5); it.free(); });
test("結算：直接站上頒獎台，彩帶落完就停；同一場又叫一次不會重撒", async () => {
  for (const [w, h, side, top] of [[322, 311, 0, 311 / 3], [337, 470, 0, 470 / 3], [1250, 412, 380, 0], [1590, 610, 380, 0]]) {
    const { it } = await open(w, h), v = V("pay"); v.run.start = (F.now - 60) * 1000; it.set(v); assert.strictEqual(it.peek().say, ""); const at = [1, 2, 3].map(p => it.spot(p));
    at.forEach(([x, y]) => assert.ok(x > side + 10 && x < w - side - 10 && y > top && y < h - 20, `${w}×${h}：${x},${y}`)); assert.ok(at[1][0] < at[0][0] && at[0][0] < at[2][0], "第一名在中間，第二名在左邊"); assert.ok(at[0][1] < at[1][1] && at[1][1] < at[2][1], "第一名最高");
    await pass(2); it.set(v); assert.strictEqual(F.jobs.length, 1); await pass(3.8); assert.strictEqual(F.jobs.length, 0, "彩帶落完還在畫"); it.set(v); assert.strictEqual(F.jobs.length, 0, "又撒了一次"); it.free();
  }
});
test("跑完接著結算：走上頒獎台，最後跟直接進來的一樣；減少動態直接站好", async () => {
  const { it } = await open(1250, 412), v = V("run"); v.run.start = (F.now - 60) * 1000; await until(it.play(v)); const w = { ...v, step: "pay" }; it.set(w); await pass(0.4); const mid = it.spot(1); await pass(8); const end = it.spot(1); assert.ok(Math.abs(mid[0] - end[0]) + Math.abs(mid[1] - end[1]) > 5, "沒有走過去"); assert.strictEqual(F.jobs.length, 0); it.free();
  const b = (await open(1250, 412)).it; F.still = true; b.set(w); assert.strictEqual(F.jobs.length, 0); b.spot(1).forEach((x, i) => assert.ok(Math.abs(x - end[i]) < 6)); b.set(V("cheer", { race: 42, things: [] })); assert.deepStrictEqual(b.standing().pos, [0, 0, 0, 0, 0], "下一場沒有回到起點"); F.still = false; b.free();
});
test("動畫減量：不演，馬上是結果", async () => { const { it } = await open(); F.still = true; it.set(V("bet")); assert.ok(await until(it.play(V("run"))) < 0.2); F.still = false; it.free(); });
test("演到一半換下一場、離開：舊的停下來，不會改到新的", async () => { const { it, host } = await open(); let p = it.play(V("run")); await pass(5); it.set(V("cheer", { race: 42, things: [] })); await until(p); await pass(5); assert.deepStrictEqual(it.peek().at, [0, 0, 0, 0, 0]); assert.strictEqual(it.peek().things, 0); p = it.play(V("run", { race: 43 })); await pass(4); it.free(); await until(p); assert.ok(!stage.view && !host.kids.length); it.free(); });
const SEEDS = [[undefined, 28], [4, 71], [7, 105], [11, 58], [23, 50], [49, 99]], TRACK = ([track, L]) => (track === undefined ? { L } : { L, track, ver: 1, runSec: 60 }), WIDE = w => { globalThis.innerWidth = w < 520 ? w + 50 : w + 120; };
test("看馬、押：不管起點朝哪邊，五隻都在畫面裡、夠大、不躲在頭像後面", async () => {
  for (const [w, h, step, hud] of [[310, 262, "bet", [310, 90]], [325, 330, "bet", [325, 90]], [310, 300, "cheer", [310, 90]], [1234, 216, "cheer", [540, 85]], [1234, 275, "bet", [540, 85]], [1590, 430, "cheer", [540, 85]]]) for (const s of SEEDS) {
    WIDE(w); const { it } = await open(w, h), name = `${step} ${w}×${h} ${s}`; it.set(V(step, TRACK(s))); assert.ok(it.peek().high >= 36, `${name} 只有 ${it.peek().high}`);
    for (let i = 0; i < 5; i++) { const [x, y] = it.spot(i); assert.ok(x > 0 && x < w && y < h * 0.95 && y > -14 && (x > hud[0] || y > hud[1] - 14), `${name} 第 ${i} 隻：${x},${y}`); } it.free();
  }
});
test("隨機賽道整場：路面不翻面、鏡頭不碰到橋、第一名一直看得到、佩佩夠大、五隻不會同時被橋擋住超過 2 秒", async () => {
  for (const phone of [false, true]) for (const s of [4, 7, 11, 23, 49, 128, 173]) { const r = await scan(s, 50 + (s * 17) % 56, phone, 0.2), name = `${phone ? "手機" : "電腦"} ${s} 號 ${JSON.stringify(r)}`; assert.ok(!r.flip && !r.dive, name); assert.ok(r.blind <= 3, name + " 被橋蓋住卻沒有開洞"); assert.ok(r.off > 0 && r.off <= 25, "跑步沒有面對跑道 " + name); assert.ok(r.lost <= 1 && r.hidden <= 2 && r.small >= 36, name); assert.ok(r.jump < (phone ? 900 : 1300), "鏡頭甩太快 " + name); }
});
test("最後直線：電腦往右、手機往上；格數、坡都沒動，小圖跟大畫面同一個方向", async () => {
  const { turnTrack } = await import("../../web/src/rooms/casino/race_turn.js"), { casTrackMake } = await import("../../shared/casino/race_track.js");
  for (let s = 201; s < 260; s++) { const t = casTrackMake(s, { ver: 1, L: 60 + s % 40 }), small = s % 2 === 1, u = turnTrack(t, small), a = u.lane(t.L, 2).方向角, p = u.at(t.L - 1), q = u.at(t.L); assert.ok(small ? q.y < p.y - 1 && Math.abs(q.x - p.x) < 0.01 : q.x > p.x + 1 && Math.abs(q.y - p.y) < 0.01, s + " 方向不對"); assert.ok(Math.abs(Math.cos(a) - (small ? 0 : 1)) < 1e-6); assert.strictEqual(u.L, t.L); assert.deepStrictEqual(u.cells, t.cells); assert.strictEqual(turnTrack(t, !small).lane(3, 1).x, u.lane(3, 1).x, "同一場中途轉方向了"); }
});
test("跑很多場：東西不會越來越多，停著不會還在畫", async () => { const { it } = await open(), go = async n => { it.set(V("cheer", { race: n, wax: n % 2 === 1, L: [20, 28, 36][n % 3] })); await pass(5); await until(it.play(V("run", { race: n, wax: n % 2 === 1, L: 28 }))); it.set(V("cheer", { race: 100 + n })); await pass(5); }; await go(1); const n = count(); for (let i = 2; i < 6; i++) await go(i); assert.strictEqual(count(), n); assert.strictEqual(F.jobs.length, 0); it.free(); });
test("框收起來（高 0）再打開：不會壞；看馬的東西上有是誰丟的，開跑就收", async () => {
  const { it, host } = await open(322, 211), seen = () => host.kids.find(k => k.className === "r3-out").kids.filter(e => e.className === "r3-name" && e.style.visibility === "visible").map(e => e.kids[0].data); it.set(V("cheer", { things: [{ p: 0, at: null, d: 1, by: "me" }] })); assert.deepStrictEqual(seen(), ["你"]);
  const v = V("run"), p = it.play(v); assert.deepStrictEqual(seen(), []); await pass(3); host.clientHeight = 0; host.eyes.forEach(fn => fn()); await until(p); const w = V("pay"); w.run.start = v.run.start; it.set(w); assert.ok(it.peek().at.every(Number.isFinite)); host.clientHeight = 211; host.eyes.forEach(fn => fn()); it.set(V("cheer", { race: 42, things: [] })); assert.ok(it.peek().high >= 36); it.free();
});
test("宣布第一名的時候：第一名在畫面裡", async () => {
  const R = await import("../../shared/casino/race.js"), { mulberry32 } = await import("../../shared/core/logic.js");
  for (const [w, h] of [[310, 344], [1234, 306]]) for (const s of SEEDS) { WIDE(w); const { it } = await open(w, h), c = { ...TRACK(s), wax: false, up: null, things: [], fav: [], form: [1, 1, 1, 1, 1] }, v = V("run", c); v.run = { ...R.casRaceRun(c, mulberry32(9)), start: (F.now + 3) * 1000 }; const p = it.play(v), t = T.raceTime(v); while (F.now - v.run.start / 1000 < t.total - 0.05) { await pass(0.1); if (F.now - v.run.start / 1000 > t.total - T.WIN_SEC + 0.1) { const [x, y] = it.spot(v.run.order[0]); assert.ok(x > 0 && x < w && y > -14 && y < h, `${w} ${s}：${x},${y}`); } } await until(p); it.free(); }
});
test("名次：跟畫面上的位置一樣，放慢重看不倒退，最後跟結果一樣", async () => {
  const { it } = await open(); it.set(V("bet")); assert.deepStrictEqual(it.standing().at, [0, 0, 0, 0, 0]); const v = V("run"), p = it.play(v), t = T.raceTime(v); let home = 0, slow = 0;
  for (let k = 0; k < 90; k++) { await pass(0.2); const s = it.standing(), n = s.home.filter(Boolean).length, sec = F.now - v.run.start / 1000; assert.ok(n >= home, "衝線的變少了"); home = n; assert.deepStrictEqual([...s.order].sort(), [0, 1, 2, 3, 4]); if (sec > 0.5 && sec < t.end - 0.1) { it.peek().at.forEach((x, i) => assert.strictEqual(s.at[i], Math.min(v.L, Math.floor(x + 0.01)))); s.order.slice(1).forEach((q, i) => assert.ok(s.at[s.order[i]] >= s.at[q])); } if (sec > t.end + 0.1) { slow++; assert.deepStrictEqual(s.order, v.run.order); } }
  assert.ok(home >= 3 && slow > 10); await until(p); it.free();
});
test("手機看馬：東西丟滿也不會有名字疊在一起，一條最多一個；看照片的時候箭頭不跟著變黑白", async () => {
  const outs = (host, cls) => host.kids.find(k => k.className === "r3-out").kids.filter(e => e.className === cls && e.style.visibility === "visible"), full = [0, 1, 2, 3, 4].flatMap(p => [1, -1].map(d => ({ p, at: null, d, by: "a" + (p + d + 1) }))), who = [0, 1, 2, 3, 4, 5, 6].map(i => ({ uid: "a" + i, name: "名字很長的人" + i }));
  for (const [w, h] of [[322, 211], [337, 380], [1250, 232]]) { const { it, host } = await open(w, h); it.set(V("cheer", { things: full, who })); const l = outs(host, "r3-name").map(e => [parseInt(e.style.left), parseInt(e.style.top)]); assert.ok(l.length >= 3 && l.length <= (w < 520 ? 5 : 10), w + " 寫了 " + l.length); l.forEach((a, i) => l.slice(i + 1).forEach(b => assert.ok(Math.abs(a[0] - b[0]) >= 43 || Math.abs(a[1] - b[1]) >= 15, "疊在一起"))); it.free(); }
  const { it, host } = await open(), v = V("run"); v.run.tie = true; const p = it.play(v, { bets: [{ k: "two", p: 0 }, { k: "two", p: 1 }] }), t = T.raceTime(v); let saw = 0;
  while (F.now - v.run.start / 1000 < t.total) { await pass(0.1); const gray = /grayscale/.test(it.canvas.style.filter), n = outs(host, "r3-mark").length; assert.strictEqual(n, gray ? 2 : 0); if (gray) saw++; } assert.ok(saw > 3); await until(p); it.free();
});
test("跑的時候分段給：從第一段演到頒獎，中間不停、不壞；丟的東西看得到飛過來、寫是誰的", async () => {
  const { it, host } = await open(1250, 322), full = V("run"), start = full.run.start, seen = () => host.kids.find(k => k.className === "r3-out").kids.filter(e => e.className === "r3-name" && e.style.visibility === "visible").map(e => e.kids[0].data); it.set(V("bet"));
  const part = (n, things = []) => ({ ...full, things: [...full.things, ...things], run: { ...full.run, seg: 4, next: 1, ...(n < 99 ? { beats: BEATS.slice(0, n), order: null, close: null, tie: null } : {}) } }), toss = [{ p: 2, at: null, d: -1, by: "me", beat: 4 }, { p: 0, at: null, d: 1, by: "me", beat: 8 }];
  let names = 0; it.play(part(0)); await pass(1); let before = it.peek().at; it.play(part(4)); it.play(part(4));
  const go = async sec => { for (let i = 0; i < sec * 20; i++) { await pass(0.05); const at = it.peek().at; at.forEach((x, p) => assert.ok(x > before[p] - 0.35 && x < before[p] + 0.9, `${p} 從 ${before[p]} 跳到 ${x}`)); before = at; if (seen().includes("你")) names++; } };
  await go(4); it.play(part(8, toss.slice(0, 1))); await go(3.4); it.play(part(12, toss)); await go(1.7); assert.ok(names > 20, "沒看到誰丟的"); assert.ok(it.standing().order.length === 5); await go(2); assert.strictEqual(it.peek().say, "", "名次還沒出來就宣布了");
  const p = it.play(part(99, toss)); await until(p, 30); assert.match(it.peek().say, /第壹名/); it.set({ ...part(99, toss), step: "pay" }); await pass(8); assert.strictEqual(F.jobs.length, 0); assert.deepStrictEqual(seen(), []); assert.ok(F.now * 1000 > start); it.free();
});
test("動畫減量又分段給：名次還沒出來，停在抽好的最後一拍，不壞、不宣布", async () => {
  const { it } = await open(), v = V("run"), T0 = T.raceTime(v), part = n => ({ ...v, run: { ...v.run, seg: 4, beats: BEATS.slice(0, n), order: null, close: null, tie: null } }); F.still = true; it.set(V("bet"));
  for (const n of [0, 4, 8]) { await until(it.play(part(n))); it.peek().at.forEach((x, p) => assert.ok(Math.abs(x - T0.x(p, n * T0.B)) < 1, `${n} 拍 ${p} 在 ${x}`)); assert.strictEqual(it.peek().say, n ? "" : "跑！"); }
  await until(it.play(v)); assert.match(it.peek().say, /第壹名/); F.still = false; it.free();
});
test("跑完到領獎：三種長度都沒有停住超過 1 秒；第四、五名跑完；台上接著演不重走，還沒結算不撒彩帶", async () => {
  const R = await import("../../shared/casino/race.js"), { NUM } = await import("../../shared/core/config.js"), S = NUM.casino.race.stepSec; let seed = 11; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (const L of [20, 28, 36]) for (let g = 0; g < 4; g++) {
    const { it } = await open(360, 312), c = { L, wax: false, up: 1, things: [], form: [0, 1, 2, 0, 1] }, run = R.casRaceRun(c, rnd), start = (F.now + 3) * 1000, v = V("run", { ...c, race: 50 + g, until: start + (S.run - 3) * 1000 }); v.run = { ...run, start }; const t = T.raceTime(v), p = it.play(v);
    let was = null, at = F.now, most = 0, said = "", home = 0; const look = () => { const b = it.peek().body; if (!was || b.some((x, i) => Math.abs(x - was[i]) > 0.003)) { was = b; at = F.now; } most = Math.max(most, F.now - at); };
    while (F.now * 1000 < v.until - 60) { await pass(0.05); if (F.now * 1000 > start + 500) look(); if (/領獎/.test(it.peek().say)) said = it.peek().say; const sec = F.now - start / 1000; if (sec > t.end && sec < t.total) home = Math.max(home, ...it.peek().at.map((x, i) => (i === run.order[4] ? x : 0))); }
    if (t.total < S.run - 3 - 2) { assert.match(said, /^1 秒後領獎$/); assert.ok(home >= L - 0.1, "最後一名沒跑完 " + home); }
    const stand = it.peek().body; it.set({ ...v, step: "pay" }); await pass(0.05); const now = it.peek().body; if (t.total < S.run - 3 - 2) for (let i = 0; i < 20; i += 4) assert.ok(Math.abs(now[i] - stand[i]) < 0.05, "又重走了一次"); assert.strictEqual(it.peek().say, ""); for (let k = 0; k < 60; k++) { await pass(0.05); look(); }
    assert.ok(most < 1, `${L} 格停住 ${most.toFixed(1)} 秒`); it.free(); await p;
  }
});

test("白天晚上：看開場那一刻台灣幾點，六點換；同一場從頭到尾一樣", async () => {
  const { skyOf } = await import("../../web/src/rooms/casino/race_hall.js"), { casRaceAt } = await import("../../shared/casino/race.js"), day = Date.UTC(2026, 11, 26) - 8 * 3600000, sky = ms => skyOf({ until: casRaceAt(ms).until });
  [[5, "night"], [7, "day"], [17, "day"], [19, "night"], [0, "night"], [23, "night"]].forEach(([hour, want]) => assert.strictEqual(sky(day + hour * 3600000), want, hour + " 點"));
  // 跨過傍晚六點的那一場：每一步都跟開場一樣
  const six = casRaceAt(day + 18 * 3600000 - 1000), seen = new Set(); for (let ms = six.start; casRaceAt(ms).race === six.race; ms += 1000) seen.add(sky(ms)); assert.deepStrictEqual([...seen], ["day"]);
});
test("上坡、下坡：畫成一階一階，每階靠高的那邊亮、過了邊變暗；平的路沒有", async () => { // 朝鏡頭的直坡只看得到路面，整段一個顏色會像平的（翊文 12-27）
  await open(); const { makeCourse } = await import("../../web/src/rooms/casino/race_course.js"), { CAS_TRACK_VER } = await import("../../shared/casino/race_track.js"), ver = CAS_TRACK_VER;
  for (const track of [8, 10, 38]) {
    const g = makeCourse({ race: track, L: 88, track, ver, wax: false }, { arts: [], small: false, ready() {} }), { at, track: T } = g.userData, road = []; g.traverse(o => { if (o.isMesh && o.renderOrder === 1 && o.geometry.getAttribute("color")) road.push(o); });
    const P = road[0].geometry.getAttribute("position"), C = road[0].geometry.getAttribute("color"), red = d => { const q = at(d, 2 - 0.46); let best = -1, far = 1e9; for (let i = 0; i < P.count; i++) { const m = Math.hypot(P.getX(i) - q.x, P.getZ(i) - q.z, P.getY(i) - q.y - 0.004); if (m < far) { far = m; best = i; } } return C.getX(best); };
    assert.ok(T.slopes.length); for (const s of T.slopes) { const e = s.from + (s.dir > 0 ? s.cells - 1 : 1), [low, top] = s.dir > 0 ? [e + 0.004, e - 0.004] : [e - 0.004, e + 0.004]; assert.ok(red(top) > red(low) * 1.8, `${track} 號第 ${e} 格看不出一階`); }
  }
});
test("開跑到衝線：每一隻都不會站著不動，0 格的那一拍先絆倒、連著的換別的動作，腳一直在動；踩香蕉皮又 0 格的不會再絆一次", async () => {
  const zero = [[3, 0, 2, 0, 2], [2, 0, 2, 2, 0], [2, 0, 0, 2, 2], [3, 2, 0, 0, 2]], beats = [[0, 2, 2, 2, 2], ...BEATS.slice(0, 3), ...zero, ...BEATS.slice(3), ...BEATS.slice(8)], { it } = await open(), v = V("run", { track: 7, ver: 1, L: 50, things: [{ p: 3, at: 11, d: -1, by: "me" }] }); v.run.beats = beats.slice(0, 8); v.run.order = null; v.run.close = false; v.run.seg = 4; it.set(V("bet", { track: 7, ver: 1, L: 50 })); it.play(v);
  const seen = [0, 1, 2, 3, 4].map(() => []); let was = null, n = 0; for (let k = 0; k < 230; k++) { await pass(0.05); const q = it.peek(), t = F.now - v.run.start / 1000; if (t < 0.05) continue; n++; // 八拍以後資料沒來：也要繼續原地小步跑
    q.acts.forEach((a, p) => { assert.notStrictEqual(a, "stand", `第 ${p} 隻在 ${t.toFixed(2)} 秒站著`); if (was) assert.ok(q.steps[p] - was[p] > 0.04 && q.steps[p] - was[p] < 0.6, `第 ${p} 隻在 ${t.toFixed(2)} 秒腳跨了 ${q.steps[p] - was[p]}`); const o = q.oops[p]; if (o !== seen[p][seen[p].length - 1]) seen[p].push(o); }); was = q.steps; }
  assert.ok(n > 150); assert.deepStrictEqual(seen[0].filter(x => x != null), [0], "起跑就 0 格"); assert.deepStrictEqual(seen[1].filter(x => x != null), [0, 1, 2]); assert.deepStrictEqual(seen[2].filter(x => x != null), [0, 1]); it.free();
});
test("平鋪在地毯上的牌子：不蓋到起跑線的名字、終點格線、橋底下的路", async () => {
  await open(); const { makeCourse } = await import("../../web/src/rooms/casino/race_course.js"), { CAS_TRACK_VER: ver } = await import("../../shared/casino/race_track.js"), bad = []; let n = 0;
  for (let race = 1; race <= 60; race++) { const L = 50 + (race * 17) % 56, small = race % 2 > 0, { at, laid, track } = makeCourse({ race, L, track: race, ver, wax: false }, { arts: [], small, ready() {} }).userData, hit = (q, d, i, w, h) => { const p = at(d, i); return Math.abs(p.x - q.x) < (q.w + w) / 2 && Math.abs(p.z - q.z) < (q.h + h) / 2 && Math.abs(p.y - q.y) < 1; };
    laid.forEach(q => { n++; for (let i = 0; i < 5; i++) { if (hit(q, 1.05, i, 0.8, 0.5)) bad.push(`${race} 名字`); if (hit(q, L, i, 0.3, 0.3)) bad.push(`${race} 終點`); } for (const c of track.crossings) if (Math.abs(c.under - q.d) < 3) { const o = at(c.over, 2), p = at(q.d, 2); if (Math.hypot(o.x - p.x, o.z - p.z) < 3.2) bad.push(`${race} 橋`); } }); }
  assert.ok(n > 10, "只有 " + n); assert.deepStrictEqual(bad, []);
});
test("跑步的樣子照坡慢慢換；會爬坡的喘得少", async () => {
  const { makeGait, tiredOf } = await import("../../web/src/rooms/casino/race_gait.js"), g = makeGait({ L: 40, slopes: [{ from: 5, cells: 8, dir: 1 }, { from: 20, cells: 4, dir: -1 }] });
  assert.ok(g.at(8).climb > 0.9 && g.at(22).fall > 0.9 && !g.at(17).climb && !g.at(30).fall && g.at(14).crest > 0.5 && g.at(24.7).land > 0.5); assert.ok(g.at(12).top > g.at(8).top); for (let d = 0; d < 46; d += 0.1) { const a = g.at(d), b = g.at(d + 0.1); for (const k in a) assert.ok(Math.abs(a[k] - b[k]) < 0.25, k + " 在 " + d + " 一下就換"); }
  const { NUM } = await import("../../shared/core/config.js"), c = NUM.casino.race.pepe.map(p => p.climb), t = c.map((_, p) => tiredOf(p)); c.forEach((x, i) => c.forEach((y, j) => assert.ok(x <= y || t[i] < t[j])));
});
test("爬坡一秒跨幾步：五隻、三十條賽道都比平路慢很多，越爬越慢；下坡、平路換過去不會突然變", async () => {
  const { makeGait, stepsOf, tiredOf } = await import("../../web/src/rooms/casino/race_gait.js"), { raceTime } = await import("../../web/src/rooms/casino/race_time.js"), { casTrackMake, CAS_TRACK_VER: ver } = await import("../../shared/casino/race_track.js"), R = await import("../../shared/casino/race.js"), { mulberry32 } = await import("../../shared/core/logic.js"), bad = [], all = [0, 1, 2, 3, 4].map(() => ({ flat: [0, 0], up: [0, 0], early: [0, 0], late: [0, 0] }));
  for (let track = 1; track <= 30; track++) { const L = 50 + (track * 17) % 56, v = { race: track, L, track, ver, wax: false, up: null, who: [], things: [], form: [1, 1, 1, 1, 1], runSec: R.casRaceRunSec(L) }, t = raceTime({ ...v, run: R.casRaceRun(v, mulberry32(track * 7 + 1)) }), course = casTrackMake(track, { ver, L }), gait = makeGait(course), ups = course.slopes.filter(s => s.dir > 0);
    for (let p = 0; p < 5; p++) { const flat = [0, 0], hill = ups.map(() => [0, 0]), add = (q, n) => { q[0] += n; q[1]++; }; let was = null;
      for (let s = 0.5; s < Math.min(t.cross[p], 60); s += 0.05) { const d = t.x(p, s), g = gait.at(d), { rate } = stepsOf(Math.max(0, t.speed(p, s)), g, tiredOf(p), was, 0.05), i = ups.findIndex(u => d >= u.from && d < u.from + u.cells); if (was && Math.abs(rate - was) > 1.2) bad.push(`${track} 號第 ${p} 隻第 ${s.toFixed(1)} 秒突然變 ${was.toFixed(1)}→${rate.toFixed(1)}`); was = rate; if (g.climb < 0.01 && g.fall < 0.01) { add(flat, rate); add(all[p].flat, rate); } if (i >= 0 && g.climb > 0.9) { add(hill[i], rate); add(all[p].up, rate); add(g.worn < 0.4 ? all[p].early : all[p].late, rate); } }
      hill.forEach((h, i) => { if (h[1] && h[0] / h[1] > 0.9 * flat[0] / flat[1]) bad.push(`${track} 號第 ${p} 隻第 ${i} 段上坡 ${(h[0] / h[1]).toFixed(2)}，平路 ${(flat[0] / flat[1]).toFixed(2)}`); }); } }
  assert.deepStrictEqual(bad, []); const avg = q => q[0] / q[1], k = all.map(o => avg(o.up) / avg(o.flat)); if (process.env.SHOW) console.log("上坡是平路的幾成", k.map(x => x.toFixed(2)).join("、"));
  k.forEach((x, p) => assert.ok(x > 0.55 && x < 0.75, `第 ${p} 隻 ${x.toFixed(2)}`)); all.forEach((o, p) => assert.ok(avg(o.late) < 0.95 * avg(o.early), `第 ${p} 隻沒有越爬越慢`));
  const o = { climb: 1, top: 0, worn: 0.5, fall: 0, crest: 0, land: 0 }; assert.ok(stepsOf(2, o, 0).rate > stepsOf(2, o, 1).rate, "會爬坡的慢得少一點"); assert.ok(stepsOf(2.4, { ...o, climb: 0, worn: 0, fall: 1 }, 0).long === 1);
});
test("上坡、下坡的牌子：不管立在路邊還是鋪在地上，都不會蓋到跑過去的佩佩", async () => {
  await open(); const { makeCourse } = await import("../../web/src/rooms/casino/race_course.js"), { CAS_TRACK_VER: ver } = await import("../../shared/casino/race_track.js"); let up = 0, lay = 0;
  for (let track = 1; track <= 24; track++) { const L = 50 + (track * 17) % 56, { at, signs } = makeCourse({ race: track, L, track, ver, wax: false }, { arts: [], small: false, ready() {} }).userData;
    signs.forEach(q => { if (!q) return lay++; up++; const see = p => p.y * 0.65 - p.z * 0.76, low = see(q) + 0.3; let hit = 0; for (let d = 0; d < L; d += 0.5) for (let i = 0; i < 5; i++) { const p = at(d, i), u = see(p); if (p.z < q.z && Math.abs(p.x - q.x) < 0.95 && u < low + 0.6 && u + 0.7 > low) hit++; } assert.ok(hit <= 1, `${track} 號有牌子蓋到 ${hit} 格`); }); }
  assert.ok(up > lay * 2, `立著的 ${up}、鋪地上的 ${lay}`);
});
test("賽道合起來畫：整條最多 16 塊，白天晚上一樣多", async () => { // 手機整場最多 110 次，這裡放寬的話展品就沒地方了
  const { makeCourse } = await import("../../web/src/rooms/casino/race_course.js"); for (const [track, L] of [[7, 105], [4, 71], [23, 50]]) { const n = ["day", "night"].map(sky => { let k = 0; makeCourse({ L, track, ver: 1, wax: true, sky }, { arts: [], small: true, ready() {} }).traverse(o => { if (o.isMesh) k++; }); return k; }); assert.strictEqual(n[0], n[1]); assert.ok(n[0] <= 16, `${track} 號 ${n[0]} 塊`); }
});
test("展品：每件都有地方放，離跑道一格以上（手機半格）、不擋到路，一個畫面最多四件；同一條賽道大家看到的一樣", async () => {
  const { makeCourse } = await import("../../web/src/rooms/casino/race_course.js"), make = (track, L, small) => { WIDE(small ? 310 : 1234); return makeCourse({ L, track, ver: 1, wax: false, sky: "day" }, { arts: [], small, ready() {} }).userData; };
  for (const small of [false, true]) for (const [track, L] of [[4, 71], [7, 105], [11, 58], [23, 50], [49, 99]]) {
    const U = make(track, L, small), { spots, at } = U; assert.deepStrictEqual(make(track, L, small).spots, spots); assert.ok(spots.length >= 13, `${track} 號只放了 ${spots.length} 件`); assert.strictEqual(new Set(spots.map(q => q.kind)).size, 9, "每種都有");
    for (let d = 0; d <= L; d += 0.5) { const p = at(d, 2); spots.forEach(q => assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 2.04 + (small ? 0.4 : 1.5) + q.r, `${track} 號 ${q.kind} 太靠近第 ${d} 格`)); assert.ok(spots.filter(q => Math.abs(q.x - p.x) < (small ? 3 : 8.5) && Math.abs(q.z - p.z + 0.87 * p.y) < (small ? 4.6 : 3.2)).length <= 4, `${track} 號第 ${d} 格看到太多件`); }
  }
});
test("五隻佩佩的銅像：每條賽道都到齊，一隻一座，照跑道的順序；形狀夠省", async () => {
  const { makeCourse } = await import("../../web/src/rooms/casino/race_course.js");
  for (const small of [false, true]) for (let track = 1; track <= 60; track++) { WIDE(small ? 310 : 1234); const { spots } = makeCourse({ L: 50 + (track * 17) % 56, track, ver: 1, wax: false, sky: "day" }, { arts: [], small, ready() {} }).userData, count = {}; spots.forEach(q => { count[q.kind] = (count[q.kind] || 0) + 1; }); assert.deepStrictEqual(spots.filter(q => q.kind === "statue").map(q => q.lane).sort(), [0, 1, 2, 3, 4], `${track} 號`); Object.entries(count).forEach(([k, n]) => assert.ok(n <= ({ statue: 5, plant: 2 }[k] || 1), `${track} 號 ${k} 放了 ${n} 件`)); }
  const { statueOf } = await import("../../web/src/fx/pepe_body.js"), g = statueOf(["黑", "俄國8+9"], null); assert.ok(g.index.count / 3 < 2600, `一座 ${g.index.count / 3} 個三角形`); assert.ok(!g.attributes.skinIndex, "站著不動，不用骨頭");
});
test("看馬的時候跑道藏著，名字牌整層拿掉（只靠 visibility 會漏出來，疊在旅客名字上）", () => {
  const css = require("node:fs").readFileSync(require("node:path").join(__dirname, "../../web/src/css/rooms/casino/race_3d.css"), "utf8"); assert.match(css, /\.race\[data-step="cheer"\] \.r3-out \{ display: none; \}/);
});
