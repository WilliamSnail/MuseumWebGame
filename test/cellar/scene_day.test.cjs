// 地下跟著每天、每週的劇情（決定 0207 第三步）：排程寫得出來的，遊戲裡要看得到；任務指的東西大家都找得到
const assert = require("assert");
const { load } = require("../load_shared.cjs");
const D = require("../../tools/content/scene/scene_day.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(load()); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 3).join("\n    ")); } };
const J = x => JSON.parse(JSON.stringify(x));
// 一週的假內容：週一有地下的場景、一個去找東西的任務、這週慢慢變的那樣東西
const week = (G, o = {}) => ({ weeks: { "2026-W47": { week: { title: "t", lines: [{ id: "w", kind: "week", name: "線" }], weekly: [], cellarWeek: { thing: { floor: 1, look: "傘架", days: { 1: "插著五把傘。", 3: "都是濕的。" } } } }, days: { 1: Object.assign({ cellarScene: J(G.SCENE_DAY), daily: [{ id: "a", kind: "fetch", at: "glove" }, { id: "b", kind: "fetch", at: "thing" }] }, o) } } }, fallback: {}, spare: {} });
const at = (G, lib, day) => G.storyWeekAt(lib, "2026-W47", day);
const P0 = G => { const P = G.newProfile("challenge"); G.ensureDay(P, "2026-11-16"); return P; };

T("每日檔的 cellarScene 進得到遊戲；沒寫的日子是 null，不會撞到「幕」的 scene", G => { const W = at(G, week(G), "2026-11-16"), d = G.todayOf(W); assert.ok(d.cellarScene); assert.strictEqual(d.cellarScene.floor, 1); assert.strictEqual(d.cellarScene.local, "demo-glove"); assert.notStrictEqual(d.cellarScene.id, "demo-glove"); assert.ok(W.cellarWeek.thing); const W2 = at(G, week(G, { cellarScene: undefined, scene: { id: "x", title: "幕", beats: [] } }), "2026-11-16"); assert.strictEqual(G.todayOf(W2).cellarScene, null); });
T("排程寫的每壹欄，打開場景都還在（樣子、東西、過法、字）", G => { const sc = G.todayOf(at(G, week(G), "2026-11-16")).cellarScene, s = G.scOpen(sc, { players: [{ id: "me", san: 50, skills: {} }], crew: [], seed: 1 }); sc.put.forEach(p => { if (p.foe) { const f = G.bdGet(s, p.id); assert.strictEqual(f.name, p.name); assert.deepStrictEqual([f.x, f.y], Array.from(p.at)); } else { const t = G.bdThing(s, p.id); assert.strictEqual(t.name, p.look); assert.strictEqual(t.text, p.text); assert.strictEqual(t.art, p.art); } }); assert.strictEqual(s.ways.length, sc.ways.length); sc.ways.forEach((w, i) => assert.strictEqual(s.ways[i].kind, w.kind)); });
T("任務寫得出要找什麼、點了直接到那層；找到了才算完成", G => { const W = at(G, week(G), "2026-11-16"), P = P0(G), [a, b] = G.todayOf(W).daily; assert.strictEqual(G.taskText(a, W), "去地下找「左手的手套」"); assert.strictEqual(G.taskText(b, W), "去地下找「傘架」"); assert.deepStrictEqual(J(G.taskGo(a, W)), { room: "crate", params: { floor: 1, scene: G.todayOf(W).cellarScene.id } }); assert.strictEqual(G.taskCount(P, W, a), 0); G.fetchMark(P, [G.fetchOf(a, W).key], "2026-11-16"); assert.strictEqual(G.taskCount(P, W, a), 1); assert.strictEqual(G.taskCount(P, W, b), 0); G.syncStory(P, W, "2026-11-16"); assert.ok(G.taskDone(P, a)); assert.ok(!G.taskDone(P, b)); });
T("前幾天的任務補做得到：週二還找得到週壹的；記號八週後清掉", G => { const lib = week(G), W = at(G, lib, "2026-11-17"), t = W.days[0].daily[0], P = P0(G); assert.ok(G.fetchOf(t, W)); G.fetchMark(P, [G.fetchOf(t, W).key], "2026-11-17"); assert.strictEqual(G.taskCount(P, W, t), 1); G.pruneStory(G.storyState(P), "2027-02-01"); assert.ok(!Object.keys(G.storyState(P).spots).some(k => k.startsWith("f:"))); });
T("這週那樣東西擺進同壹層的常設房：走得到、燈照得到、不會疊在別的東西上；別層的不擺", G => { const W = at(G, week(G), "2026-11-18"), t = G.scWeekThing(W, 3); assert.strictEqual(t.text, "都是濕的。"); for (const base of [G.SCENE_TRY, G.SCENE_DAY]) { const sc = G.scWithThing(base, t), p = sc.put.find(x => x.id === "thing"); assert.ok(p); assert.strictEqual(base.put.some(x => x.id === "thing"), false); assert.deepStrictEqual(J(G.scCheck(sc)), []); } assert.strictEqual(G.scWithThing(G.SCENE_TRY, Object.assign({}, t, { floor: 2 })), G.SCENE_TRY); assert.strictEqual(G.scWithThing(G.SCENE_TRY, null), G.SCENE_TRY); });
T("檢查：任務不能指到怪物、理智低才看到的、暗處的、不存在的", G => { const d = { cellarScene: J(G.SCENE_DAY) }, bad = (t, x = d) => D.fetchTask(G, Object.assign({ kind: "fetch" }, t), x, { cellarWeek: null }).bad; assert.deepStrictEqual(bad({ at: "glove" }), []); assert.ok(bad({ at: "box" })[0].includes("怪物")); assert.ok(bad({ at: "nope" }).length); assert.ok(bad({ at: "thing" }).length); const low = J(d); low.cellarScene.put.find(p => p.id === "glove").low = true; assert.ok(bad({ at: "glove" }, low)[0].includes("理智低")); const dark = J(d); dark.cellarScene.put.find(p => p.id === "glove").at = [0, 0]; assert.ok(bad({ at: "glove" }, dark).some(m => m.includes("暗處"))); });
T("檢查：場景沒填完、格式錯會擋；沒寫就沒事", G => { assert.deepStrictEqual(D.dayScene(G, {}).bad, []); assert.deepStrictEqual(D.dayScene(G, { cellarScene: J(G.SCENE_DAY) }).bad, []); const x = J(G.SCENE_DAY); x.open = "待寫（30 字內）"; assert.ok(D.dayScene(G, { cellarScene: x }).bad[0].includes("沒填")); assert.ok(D.dayScene(G, { cellarScene: "x" }).bad.length); const y = J(G.SCENE_DAY); y.put[0].foe = "zzz"; assert.ok(D.dayScene(G, { cellarScene: y }).bad.length); });
T("跨過早上五點（12-25）：照出發那天找，昨天的每日場景、上禮拜的常設場景都找得到，跟伺服器開的那場壹模壹樣；照今天找就沒有", G => {
  const lib = week(G), mon = "2026-11-16", at = (d, hm) => G.bpDay(G.bpRunId("p".repeat(12), Date.parse(`${d}T${hm}:00+08:00`))), dayOf = d => G.scOfDay(d < mon ? null : G.storyWeek(lib, d, P0(G)), d);
  const night = at("2026-11-17", "04:59"), morn = at("2026-11-17", "05:00"); assert.strictEqual(night, mon); assert.strictEqual(morn, "2026-11-17"); const A = dayOf(night), B = dayOf(morn), id = A.day.id; assert.ok(id); assert.ok(G.scFind(A, id), "五點以前出發的找得到"); assert.strictEqual(G.scFind(B, id), null, "五點以後的清單裡沒有昨天那場");
  let gone = 0; for (const d of ["2026-11-15", mon, "2026-11-17", "2026-11-18"]) { const X = dayOf(d), W = X.W, raw = W && lib.weeks[W.label].days[W.dayNo], o = { data: W ? { days: { [d]: { week: W.label, n: W.dayNo, scene: raw && raw.cellarScene } /* 照 copy_shared 打包的樣子：編號沒有週名 */ }, weeks: { [W.label]: W.cellarWeek } } : {}, today: d }, m = G.weekMonday(d), bases = G.scBases(m, W, G.SCENE_POOL, G.SCENE_FLOORS, d), more = [G.SCENE_DAY].concat(Object.values(G.scGates(m, bases, G.SCENE_POOL, G.SCENE_FLOORS, d)));
    for (const sc of X.scenes) { const mine = J(G.scFind(X, sc.id)); delete mine.local; delete mine.day; assert.deepStrictEqual(mine, J(G.scTogether(sc.id, Object.assign({ bases, more }, o))), d + " " + sc.id); } if (d < mon) gone = Object.values(X.bases).filter(sc => !G.scFind(A, sc.id)).length; }
  assert.ok(gone > 0, "星期壹換了常設場景：照今天找，上禮拜的找不到"); assert.strictEqual(G.scFind(A, "沒有這場"), null);
});
T("當天的劇情場景也有一個寶箱（決定 0253）：好的機率比常設的低；寫 chest: false 的不放；機關房放大小兩個（決定 0296）", G => {
  const base = J(G.SCENE_FLOORS[1]); base.put = base.put.filter(p => p.id !== "chest"); const has = sc => (G.scDayChest(sc, "2026-11-17").put || []).filter(p => p.id === "chest");
  assert.strictEqual(has(base).length, 1); assert.strictEqual(has(base)[0].story, true); assert.strictEqual(has(Object.assign({}, base, { chest: false })).length, 0); const m = Object.values(G.SCENE_POOL).concat(Object.values(G.SCENE_FLOORS)).find(x => G.scBase(x).machine); const mm = G.scDayChest(m, "2026-11-17"), box = mm.put.find(p => p.id === "chest"); assert.ok(box.story); assert.strictEqual(mm.put.filter(p => p.deck).length, 1);
  const n = [0, 0]; for (let i = 0; i < 2000; i++) { n[0] += G.chestOf(i).chest === "good"; n[1] += G.chestOf(i, G.NUM.cellarMap.dayChestOdds).chest === "good"; } assert.ok(Math.abs(n[1] / 2000 - G.NUM.cellarMap.dayChestOdds[0]) < 0.04 && n[1] < n[0]);
});
T("劇情場景那天另外開的機關房（決定 0296）：兩場都找得到、都算今天的；「今天的場景」那份只給壹次", G => {
  const story = Object.assign(J(G.SCENE_FLOORS[1]), { id: "s-a" }), room = Object.assign(J(Object.values(G.SCENE_POOL).find(x => G.scBase(x).machine)), { id: "st-9999" });
  const data = { days: { "2027-03-10": { week: "2027-W10", n: 3, scene: story, mach: room } }, weeks: {} };
  for (const id of ["st-9999", "2027-W10/st-9999"]) assert.strictEqual(G.scTogether(id, { data, today: "2027-03-10", bases: {} }).id, "2027-W10/st-9999", id);
  const places = G.scPlaces({ today: [story, room], base: G.SCENE_FLOORS[2] }); assert.deepStrictEqual(J(places.map(p => p.when)), ["today", "today", "base"]);
  const P = P0(G), settle = sc => G.crateSettle(P, sc, { over: "win", how: "push", san0: 60, san: 60, players: 1, found: [], foes: [], used: [], crew: [], hurt: [] }, { day: "2027-03-10", when: "today" });
  assert.ok(!G.todayTaken(P, "2027-03-10"));
  const a = settle(story), b = settle(room);
  assert.ok(G.todayTaken(P, "2027-03-10") && !G.todayTaken(P, "2027-03-11"));
  assert.strictEqual(a.today, true); assert.strictEqual(b.today, false); assert.strictEqual(b.todayGiven, true);
  assert.ok(G.crateGot(b).some(x => x.t === G.BD_TEXT.got.todayGiven)); assert.ok(G.sceneDone(P, { id: "s-a" }, "2027-03-10") && G.sceneDone(P, { id: "st-9999" }, "2027-03-10"));
  const c = settle(room); assert.ok(!c.todayGiven && !c.today && c.insp.some(x => x.why === "again"), "第二間重走：不再說，「再走壹次」照給");
});
T("每層壹場示範：格式過、在對的層、名字不重複、三種過法", G => { const l = Object.entries(G.SCENE_FLOORS); assert.strictEqual(l.length, 5); assert.strictEqual(new Set(l.map(([, x]) => x.id)).size, 5); for (const [n, x] of l) { assert.deepStrictEqual(J(G.scCheck(x)), [], x.id); assert.strictEqual(x.floor, +n); assert.deepStrictEqual(J(x.ways.map(w => w.kind)), ["push", "find", "talk"]); } });
T("每週輪流：輪到哪張底圖就開寫在那張上的場景；沒有人寫就用原來的；劇本指定的主場優先；壹張好幾場照週數輪", G => {
  const F = G.SCENE_FLOORS, mk = (id, base) => Object.assign(J(F[1]), { id, base }), pool = { a: mk("a", "b1-aisle"), b: mk("b", "b1-pipes"), c: mk("c", "b1-pipes") }, at = (m, w, p) => G.scBases(m, w, p || pool, F), mondays = ["2026-12-21", "2026-12-28", "2027-01-04", "2027-01-11", "2027-01-18", "2027-01-25"];
  for (const m of mondays) { const r = at(m, null); assert.deepStrictEqual(Object.keys(r), ["1", "2", "3", "4", "5"]); assert.strictEqual(r[1].base, G.scWeekBase(1, m)); assert.strictEqual(r[3].id, F[3].id); for (const [n, sc] of Object.entries(at(m, null, {}))) assert.strictEqual(sc.id, F[n].id); }
  assert.strictEqual(new Set(mondays.map(m => at(m, null)[1].base)).size, 3); assert.deepStrictEqual([...new Set(mondays.map(m => at(m, { cellarWeek: { rooms: { 1: "b1-pipes" } } })[1].id))].sort(), ["b", "c"]);
});
T("常設場景：同壹張底圖有兩場、三場、四場，都輪得到，連著兩次不會壹樣", G => {
  const F = G.SCENE_FLOORS, mk = (id, base) => Object.assign(J(F[1]), { id, base }), weeks = Array.from({ length: 60 }, (_, i) => G.addDays("2026-12-21", i * 7));
  for (const n of [2, 3, 4]) { const pool = Object.fromEntries(Array.from({ length: n }, (_, i) => ["x" + i, mk("x" + i, "b1-aisle")])), ids = weeks.filter(m => G.scWeekBase(1, m) === "b1-aisle").map(m => G.scBases(m, null, pool, F)[1].id); assert.strictEqual(new Set(ids).size, n, `${n} 場只輪到 ${new Set(ids).size} 場`); ids.slice(1).forEach((x, i) => assert.notStrictEqual(x, ids[i])); }
  const late = { n: Object.assign(mk("n", "b1-aisle"), { since: "2026-12-28" }) }; assert.notStrictEqual(G.scBases("2026-12-21", null, late, F)[1].id, "n", "since 以前不排"); assert.ok(weeks.some(m => G.scBases(m, null, late, F)[1].id === "n"), "since 以後排得到");
});
T("場景自己指定的擺設，每天換位置以後還在，也不會跟別的東西疊在同壹格", () => {
  const G = load(), own = Object.values(G.SCENE_POOL).filter(s => s.decor); assert.ok(own.length >= 3);
  for (const sc of own) for (let i = 0; i < 30; i++) {
    const x = G.scDaily(sc, G.addDays("2026-12-28", i)), why = sc.id + " 第 " + i + " 天"; assert.deepStrictEqual(J(x.decor.map(d => d[0])), J(sc.decor.map(d => d[0])), why);
    if (x !== sc) x.decor.forEach(d => assert.ok(!x.put.some(p => p.at[0] === d[1] && p.at[1] === d[2]), why + "：" + d[0] + " 跟東西疊在壹起"));
  }
});
T("每天的擺法：每場示範擺到那層每張底圖、連續兩個月都過檢查；同壹天大家壹樣；天天不太壹樣；字和過法不變", G => {
  const days = Array.from({ length: 60 }, (_, i) => G.addDays("2026-12-23", i)); let kept = 0, all = 0; for (const [f, sc] of Object.entries(G.SCENE_FLOORS)) for (const base of Object.keys(G.SCENE_MAPS).filter(k => G.SCENE_MAPS[k].floor === +f)) {
    const seen = new Set(); for (const d of days) { const x = G.scDaily(sc, d, base); all++; if (x === sc) kept++; assert.deepStrictEqual(J(G.scCheck(x)), [], `${sc.id} ${base} ${d}`); seen.add(JSON.stringify([x.map, x.start, x.put.map(p => p.at)])); assert.deepStrictEqual(J(x.ways), J(sc.ways)); assert.deepStrictEqual(J(x.put.map(p => [p.id, p.foe, p.text])), J(sc.put.map(p => [p.id, p.foe, p.text]))); }
    assert.ok(seen.size >= 12, `${sc.id} ${base} 兩個月只有 ${seen.size} 種`); } assert.ok(kept / all < 0.02, "退回原來擺法的太多：" + kept + "／" + all);
  assert.deepStrictEqual(J(G.scDaily(G.SCENE_TRY, "2026-12-25")), J(G.scDaily(G.SCENE_TRY, "2026-12-25"))); const own = Object.assign(J(G.SCENE_TRY), { map: G.SCENE_MAPS["b1-shelf"].map }); assert.strictEqual(G.scDaily(own, "2026-12-25"), own); assert.strictEqual(J(G.scBases("2026-12-21", null, {}, G.SCENE_FLOORS, "2026-12-23"))[1].base, G.scWeekBase(1, "2026-12-21"));
});
T("壹起下去：伺服器找得到今天的場景，別天的、不認得的開不了；常設場景裡也擺著這週那樣東西，跟網頁壹樣", G => {
  const W = week(G).weeks["2026-W47"].week.cellarWeek, sc = Object.assign(J(G.SCENE_DAY), { id: "s-a" }), o = d => ({ data: { days: { "2026-11-16": { week: "2026-W47", n: 1, scene: sc }, "2026-11-18": { week: "2026-W47", n: 3 } }, weeks: { "2026-W47": W } }, today: d, bases: G.SCENE_FLOORS, more: [G.SCENE_DAY] });
  const day = G.scTogether("2026-W47/s-a", o("2026-11-16")); assert.deepStrictEqual([day && day.title, day && day.id], [sc.title, "2026-W47/s-a"], "網頁送的編號前面有週名：要認得，回去的編號也要壹樣"); assert.strictEqual(G.scTogether("2026-W46/s-a", o("2026-11-16")), null, "別週的不行"); assert.strictEqual(G.scTogether("2026-W47/s-a", o("2026-11-18")), null, "別天的不行");
  assert.deepStrictEqual(J(G.scTogether("s-a", o("2026-11-16"))), J(day), "送沒有週名的，回去也是有週名的：每場只用壹種編號"); assert.strictEqual(G.scTogether("s-a", o("2026-11-18")), null); assert.strictEqual(G.scTogether("沒有這場", o("2026-11-16")), null); assert.strictEqual(G.scTogether("constructor", o("2026-11-16")), null);
  const mine = G.scWithThing(G.SCENE_TRY, G.scWeekThing({ cellarWeek: W }, 3)); assert.deepStrictEqual(J(G.scTogether(G.SCENE_TRY.id, o("2026-11-18"))), J(mine)); assert.ok(mine.put.some(p => p.id === "thing")); assert.deepStrictEqual(J(G.scTogether(G.SCENE_FLOORS[3].id, o("2026-11-18"))), J(G.SCENE_FLOORS[3]));
  assert.strictEqual(G.scTogether(G.SCENE_TRY.id, { today: "2026-11-18", bases: G.SCENE_FLOORS }).id, G.SCENE_TRY.id);
});
T("打包給伺服器的：每天的場景和這週那樣東西，不帶書和任務", () => {
  const fs = require("fs"), path = require("path"), dir = require("../tmp_dir.cjs").copyShared(), m = { exports: {} }; new Function("module", fs.readFileSync(path.join(dir, "cellar_day_data.js"), "utf8").split("export const CELLAR_DATA =").join("module.exports ="))(m);
  assert.ok(m.exports.days && m.exports.weeks); for (const [d, x] of Object.entries(m.exports.days)) { assert.match(d, /^\d{4}-\d{2}-\d{2}$/); assert.deepStrictEqual(Object.keys(x).filter(k => !["week", "n", "scene", "mach"].includes(k)), []); }
});
T("示範的「今天」：格式過、每種過法都有人過得了，要找的東西不用打贏就拿得到", G => { assert.deepStrictEqual(J(G.scCheck(G.SCENE_DAY)), []); assert.strictEqual(G.SCENE_DAY.put.filter(p => p.want).length, 1); const s = G.scOpen(G.SCENE_DAY, { players: [{ id: "me", san: 50, skills: {} }], crew: [], seed: 1 }), t = G.bdThing(s, "glove"); assert.ok(G.bdReach(s, G.bdGet(s, "you")).some(p => G.bdDist(p, t) <= 1)); assert.ok(G.bdFoes(s).every(f => G.bdDist(f, t) > 1)); });

T("守門每週都找得到：常設場景沒有守門的那層另外開一場；全館同一天一樣；走過那層才看得到；四格時守門不擠掉別的", G => {
  const boss = sc => sc.put.some(p => p.foe && !p.extra && G.CELLAR_FOES.find(f => f.id === p.foe).boss); let had = 0;
  for (let w = 0; w < 16; w++) { const mon = G.addDays("2026-12-21", w * 7), day = G.addDays(mon, w % 7), b = G.scBases(mon, null, G.SCENE_POOL, G.SCENE_FLOORS, day), g = G.scGates(mon, b, G.SCENE_POOL, G.SCENE_FLOORS, day); assert.deepStrictEqual(J(g), J(G.scGates(mon, b, G.SCENE_POOL, G.SCENE_FLOORS, day)));
    for (const f of [1, 2, 3, 4, 5]) { assert.ok(boss(b[f]) !== !!g[f], mon + " B" + f); if (g[f]) { had++; assert.ok(boss(g[f])); assert.strictEqual(g[f].floor, f); assert.notStrictEqual(g[f].id, b[f].id); assert.deepStrictEqual(J(G.scCheck(g[f])), []); } } } assert.ok(had > 20);
  assert.ok(!G.scCanGo(2, 1, "gate")); assert.ok(G.scCanGo(2, 2, "gate")); assert.ok(G.scCanGo(2, 1, "base")); const r = id => ({ id, title: id }), p = G.scPlaces({ today: [r("a")], rooms: [r("c"), r("d")], gate: r("g"), base: r("z") }); assert.deepStrictEqual(J(p.map(x => x.id + x.when)), ["atoday", "cweek", "ggate", "zbase"]);
});
T("擺設（scStray）：最多壹樣、只動可以動的；只到空的地方，不壓到也不貼著人和東西；只變近；不改 s；理智夠就沒有；每次問都壹樣", G => {
  const ok = ["umbrella", "bucket", "shoes", "carpet", "sewing"], open = (sc, san, ids = ["me"]) => G.scOpen(sc, { players: ids.map(id => ({ id, san, skills: {} })), crew: [{ owner: ids[0], kind: "pepe", left: {}, hat: {}, hp: 1, hpMax: 1, mv: 1, pw: 1 }], seed: 1 }), edge = G.NUM.cellarBoard.stray, kinds = new Set(); let n = 0;
  for (const [id, base] of Object.entries(G.SCENE_POOL)) for (let d = 0; d < 20; d++) {
    const sc = G.scDaily(base, G.addDays("2026-12-24", d)), s = open(sc, edge - 1), was = JSON.stringify(s), q = G.scStray(s, "me"), why = id + " " + d; assert.strictEqual(JSON.stringify(s), was, why); assert.deepStrictEqual(J(G.scStray(open(sc, edge - 1), "me")), J(q), why); assert.strictEqual(G.scStray(open(sc, edge), "me"), null, why); if (!q) continue;
    n++; const [k, x0, y0] = s.decor[q.i], you = s.units.find(u => u.kind === "you"), far = (x, y) => (x - you.x) ** 2 + (y - you.y) ** 2; kinds.add(k); assert.ok(ok.includes(k), why + " " + k);
    for (const o of s.units.concat(s.things)) assert.ok(!(o.x === x0 && o.y >= y0 && o.y <= y0 + 2) && !(Math.abs(o.x - x0) === 1 && o.y === y0 + 1), `${why} 平常就看不到的不換（看起來會像多出壹個）：${k} 被 ${o.id} 擋著`); assert.ok(!s.things.some(t => t.art === k), why + " 跟可以拿的東西同壹張圖：" + k); assert.ok(q.x !== x0 || q.y !== y0, why); assert.ok(far(q.x, q.y) <= far(x0, y0), why); assert.strictEqual(G.bdTile(s, q.x, q.y) === "#", G.bdTile(s, x0, y0) === "#", why); assert.ok(G.bdTile(s, q.x, q.y) === "#" || q.y === 0, why + " 擋到路");
    for (const o of s.units.concat(s.things)) assert.ok(Math.abs(o.x - q.x) > 1 || (Math.abs(o.y - q.y) > 1 && !(o.x === q.x && o.y === q.y + 2)) || (o.y === q.y - 1 && o.x !== q.x) /* 斜後面的名牌在它自己上面，疊不到；正前方兩格都不行，會被擋住 */, `${why} 貼著 ${o.id}`); for (const [x, y] of s.lamps.concat(s.decor.map(z => [z[1], z[2]]))) assert.ok(x !== q.x || y !== q.y, why + " 疊到");
  }
  assert.ok(n > 40, "太少：" + n); assert.ok(kinds.has("umbrella") && !kinds.has("bucket"), "雨傘平常要看得到；水桶那兩場都站著牠，不換：" + [...kinds]);
  const sc = G.scDaily(Object.values(G.SCENE_POOL).find(x => x.base === "b1-aisle"), "2026-12-24"), two = open(sc, edge - 1, ["a", "b"]); two.players[1].san = 90; assert.ok(G.scStray(two, "a")); assert.strictEqual(G.scStray(two, "b"), null, "看自己的理智，不看隊友的");
  const wet = G.SCENE_POOL["r-1d"]; assert.ok(wet.put.some(p => p.art === "bucket") && G.scOpen(wet).decor.some(x => x[0] === "bucket"), "躲水那場要有兩個桶子，這條才測得到");
});
// 真的內容、真的伺服器那支（functions/coop/scenes.js ＋ 打包出來的 shared）：網頁算出來的編號，拿去問伺服器，每壹場都要認得（12-25：編號不壹樣，壹起去不了、沒有海底撈，假資料的測試卻壹直過）
async function realDays() {
  const fs = require("fs"), path = require("path"), tmp = require("../tmp_dir.cjs"), G = load(), root = tmp.tmpDir("scene-of-"), weeks = path.join(__dirname, "..", "..", "content", "weeks"), files = {}, P = P0(G);
  tmp.copyShared(path.join(root, "shared")); fs.writeFileSync(path.join(root, "package.json"), '{ "type": "module" }'); fs.mkdirSync(path.join(root, "coop")); fs.copyFileSync(path.join(__dirname, "..", "..", "functions", "coop", "scenes.js"), path.join(root, "coop", "scenes.js"));
  const { sceneOf } = await import(require("url").pathToFileURL(path.join(root, "coop", "scenes.js")).href), dates = [];
  for (const w of fs.readdirSync(weeks).filter(n => /^\d{4}-W\d{2}$/.test(n))) for (const f of fs.readdirSync(path.join(weeks, w)).filter(n => /^(week|d[1-7])\.json$/.test(n))) { const j = files[`${w}/${f}`] = JSON.parse(fs.readFileSync(path.join(weeks, w, f), "utf8")); if (j.cellarScene) dates.push(j.date); }
  const lib = G.storyLibrary(files); assert.ok(dates.length, "內容裡至少有壹天有每日場景，不然這條什麼都沒測到");
  for (const d of dates) {
    const web = J(G.scOfDay(G.storyWeek(lib, d, P), d).day), got = sceneOf(web.id, d); assert.ok(got, `${d}：伺服器不認得網頁的編號 ${web.id}`); delete web.local; delete web.day; assert.deepStrictEqual(J(got), web, d + "：兩邊的場景要壹模壹樣"); assert.strictEqual(sceneOf(web.id, G.addDays(d, 1)), null, d + "：隔天就開不了");
  }
}
realDays().then(() => { pass++; }, e => { fail++; console.log("FAIL 真的每日場景，伺服器都認得", "\n   ", e.stack.split("\n").slice(0, 3).join("\n    ")); }).then(() => { console.log(`地下跟著劇情：${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0); });
