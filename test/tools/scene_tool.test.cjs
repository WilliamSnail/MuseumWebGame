// 地下的場景工具（npm run scene，決定 0207）：骨架填完就過、沒填會擋、必寫句漏了會擋、照劇情帶進來
const assert = require("assert"), fs = require("fs"), path = require("path");
const S = require("../../tools/content/scene/scene.cjs"), G = require("../load_shared.cjs").load(), JS = x => JSON.parse(JSON.stringify(x));
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 3).join("\n    ")); } };
const fill = o => (typeof o === "string" ? (o.includes("待寫") ? "這裡寫好了。" : o) : Array.isArray(o) ? o.map(fill) : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, fill(v)])) : o);
T("每張底圖、每隻怪物的骨架，把字填上就過得了檢查", () => { for (const base of Object.keys(G.SCENE_MAPS)) for (const foe of Object.keys(G.BD_FOES)) for (const kind of ["foe", "walk"]) { const sk = S.skeleton(G, { floor: 1, base, foe, kind }); assert.ok(S.todos(sk).length > 3); assert.deepStrictEqual(JS(G.scCheck(fill(sk))), [], base + foe + kind); } });
T("場景的東西寫了 clue 會擋：遊戲不會記（只有書、房間、特展的畫會）", () => { const { dayScene } = require("../../tools/content/scene/scene_day.cjs"), sc = JS(require("../../tools/content/scene/scene_play.cjs").DEMO); assert.ok(!dayScene(G, { cellarScene: sc }).bad.some(x => x.includes("clue"))); sc.put[0].clue = "c-x"; assert.ok(dayScene(G, { cellarScene: sc }).bad.some(x => x.includes("不會記"))); });
T("沒填完找得到是哪幾處", () => assert.ok(S.todos(S.skeleton(G, { floor: 1 })).includes("title")));
T("字圖畫得出怪物、東西、樓梯口；看的時候三種過法都印", () => { const sc = require("../../tools/content/scene/scene_play.cjs").DEMO, d = S.draw(G, sc).join("\n"), l = S.lookText(G, sc).join("\n"); assert.ok(d.includes("S") && d.includes("A") && d.includes("a ")); ["推", "還牠缺的", "說話"].forEach(w => assert.ok(l.includes(w))); });
T("照那天的劇情：必寫句照抄進去、多的那天變成只走過去看、漏了會抓到", () => {
  const led = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "content", "story", "帳本.json"), "utf8")).extend.weeks, days = Object.keys(led).flatMap(w => ["d1", "d2", "d3", "d4", "d5", "d6", "d7"].map(d => w + "/" + d)).filter(d => (S.storyOf(d) || { must: [] }).must.length);
  assert.ok(days.length > 5); for (const day of days) { const st = S.storyOf(day), sk = S.skeleton(G, { day, floor: 1, must: true }); assert.deepStrictEqual(S.mustMissing(sk, day), []); assert.strictEqual(sk.ways.length === 0, st.must.length >= G.SCENE_LIMIT.mustFull, day); sk.must.pop(); assert.strictEqual(S.mustMissing(sk, day).length, 1); }
});
T("舊的二十間房間都轉得成底稿：把待寫填上就過檢查（過法太像的會說），舊的字不會不見", () => {
  const ids = G.CELLAR.flatMap(f => f.rooms.map(r => r.id)); assert.ok(ids.length >= 20); let clean = 0;
  for (const id of ids) { const { sc, old } = S.fromRoom(G, id), r = G.CELLAR.flatMap(f => f.rooms).find(x => x.id === id), all = JSON.stringify(sc) + old.join(""), alike = old.some(x => x.startsWith("過法太像"));
    r.choices.forEach(c => assert.ok(all.includes(c.label.split("一").join("壹")), id + "「" + c.label + "」不見了")); assert.ok(S.todos(sc).length > 0);
    const bad = JS(G.scCheck(fill(sc))); if (alike) assert.ok(bad.length, id + " 說太像，卻過了檢查"); else { assert.deepStrictEqual(bad, [], id); clean++; } }
  assert.ok(clean >= ids.length / 2, "一半以上直接能用，現在 " + clean);
  assert.throws(() => S.fromRoom(G, "zz"), /沒有「zz」/);
});
T("放的東西跟地圖的擺設同一張圖會提醒；場景自己寫 decor 就不會", () => { const sc = { base: "b1-pipes", put: [{ id: "a", look: "球鞋", art: "shoes", at: [6, 3] }] }; assert.strictEqual(S.twinLines(G, sc).length, 1); assert.strictEqual(S.twinLines(G, Object.assign({ decor: [["bucket", 3, 2]] }, sc)).length, 0); });
T("每張東西的圖都寫了長什麼樣；檢查會把名字和圖並排", () => { Object.keys(G.SCENE_ART).forEach(k => assert.ok(S.ART_LOOK[k], "沒寫 " + k)); const l = S.artLines(G.SCENE_TRY); assert.strictEqual(l.length, G.SCENE_TRY.put.length); assert.ok(l.every(x => x.includes("圖是"))); });
T("骨架預設不放必寫句（放 adds 的房間）；--must 才放；必寫句在 adds 裡就不算漏", () => { const led = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "content", "story", "帳本.json"), "utf8")).extend.weeks, day = Object.keys(led).flatMap(w => [1, 2, 3, 4, 5, 6, 7].map(d => w + "/d" + d)).find(d => { const s = S.storyOf(d); return s && s.must.length; }); assert.deepStrictEqual(JS(S.skeleton(G, { day, floor: 1 }).must), []); assert.ok(S.skeleton(G, { day, floor: 1, must: true }).must.length); const f = path.join(require("../tmp_dir.cjs").tmpDir("scene-"), "d1.json"); fs.writeFileSync(f, JSON.stringify({ adds: [{ lines: ["牌子上寫著「等」。"] }] })); assert.strictEqual(S.mustElsewhere(f, "牌子上寫著「等」。"), true); assert.strictEqual(S.mustElsewhere(f, "沒有這句"), false); });
T("每種怪物都寫了圖長什麼樣，骨架會提醒取名字要對得上", () => { Object.keys(G.BD_FOES).forEach(k => assert.ok(S.FOE_LOOK[k], "沒寫 " + k)); assert.ok(S.skeleton(G, { floor: 1, foe: "f1b", kind: "foe" }).put[0].name.includes("木箱")); });
T("照日子輪樓層和怪物；--map 寫進去的地圖改得動、填完過檢查", () => { const f = [1, 2, 3, 4, 5, 6, 7].map(d => S.skeleton(G, { day: "2030-W10/d" + d, kind: "foe" })); assert.deepStrictEqual([...new Set(f.map(x => x.floor))].sort(), [1, 2, 3]); assert.ok(new Set(f.map(x => x.put[0].foe)).size >= 4); assert.strictEqual(S.skeleton(G, { day: "2030-W10/d1", floor: 5, kind: "foe" }).floor, 5); for (const x of f) { const m = S.withMap(G, x, "2030-03-0" + x.floor); assert.strictEqual(m.map.length, 8); assert.deepStrictEqual(JS(G.scCheck(fill(m))), []); } });
T("最近用過的底圖會避開", () => { const dir = require("../tmp_dir.cjs").tmpDir("scn-"); fs.mkdirSync(path.join(dir, "2026-W53")); fs.writeFileSync(path.join(dir, "2026-W53", "d1.json"), JSON.stringify({ cellarScene: { base: "b1-pipes" } })); assert.deepStrictEqual(S.recentBases(14, dir), ["b1-pipes"]); fs.rmSync(dir, { recursive: true, force: true }); });
T("帳本寫好的地下場景：格式對、任務找得到、day:new 原樣帶進去；改了字會擋", () => {
  const D = require("../../tools/content/scene/scene_day.cjs"), { skeleton } = require("../../tools/content/day/day_new.cjs"), { cellarOf } = require("../../tools/content/day/day_lib.cjs"), led = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "content", "story", "帳本.json"), "utf8"));
  for (const [w, x] of Object.entries(led.extend.weeks)) for (const [k, c] of Object.entries(x.cellar || {}).filter(e => e[0] !== "note" && e[0] !== "week")) { assert.ok(/^d[1-7]$/.test(k) && cellarOf(led, w, +k[1]), w + k); assert.deepStrictEqual(JS(D.dayScene(G, { cellarScene: c.scene }).bad), [], w + k); if (c.task) assert.deepStrictEqual(JS(D.fetchTask(G, c.task, { cellarScene: c.scene }, null).bad), [], w + k); }
  const fake = { extend: { weeks: { "2030-W10": { cellar: { d3: { scene: G.SCENE_DAY, task: { kind: "fetch", at: "x" } } } } } } }, p = { weekday: 3, week: "2030-W10", date: "2030-03-06", market: { weekend: false } }, d = skeleton(p, null, fake);
  // 新的地下打開以後（12-22）：舊的今日怪物不能寫；每日任務只能指 B1；這週的主場從帳本帶進週檔
  const { strictIssues } = require("../../tools/content/day/day_check.cjs"), N = require("../../tools/content/day/day_new.cjs"), bad = (day, wk = {}, L = fake) => strictIssues({ p: Object.assign({ dayFile: "d3.json", dayGaps: {} }, p), day, wk, ledger: L, opts: {}, src: "" }).join("\n");
  assert.ok(/舊的今日怪物/.test(bad(Object.assign({}, d, { cellar: { floor: 1 } })))); assert.ok(!/舊的今日怪物/.test(bad(d))); const go = f => Object.assign({}, d, { daily: [{ kind: "cellar", floor: f }] }); assert.ok(/走到 B3/.test(bad(go(3)))); assert.ok(!/走到 B/.test(bad(go(1))));
  const cw = { rooms: { 1: "b1-pipes" } }, L2 = { extend: { weeks: { "2030-W10": { cellar: { week: cw } } } } }; assert.deepStrictEqual(JS(N.weekSkeleton(Object.assign({ monday: "2030-03-04" }, p), L2, null).cellarWeek), cw); assert.strictEqual(N.weekSkeleton(Object.assign({ monday: "2030-03-04" }, p), {}, null).cellarWeek, undefined); assert.ok(/cellarWeek 要跟帳本/.test(bad(d, {}, L2)));
  assert.deepStrictEqual(JS(d.cellarScene), JS(G.SCENE_DAY)); assert.strictEqual(d.daily.filter(t => t.kind === "fetch").length, 1); assert.strictEqual(skeleton(Object.assign({}, p, { weekday: 4 }), null, fake).cellarScene, undefined);
});
T("拚經濟的三行：帳本寫好的，週一原樣帶進週檔；改了字會擋；帳本每一組都三行、60 字以內", () => {
  const N = require("../../tools/content/day/day_new.cjs"), { strictIssues } = require("../../tools/content/day/day_check.cjs"), ea = { up: "好", flat: "普通", down: "爛" }, L = { extend: { weeks: { "2030-W10": { econArc: ea } } } }, p = { weekday: 1, week: "2030-W10", date: "2030-03-04", monday: "2030-03-04", dayFile: "d1.json", dayGaps: {}, market: { weekend: false } };
  assert.deepStrictEqual(JS(N.weekSkeleton(p, L, null).econArc), ea); assert.strictEqual(N.weekSkeleton(p, {}, null).econArc, undefined);
  const bad = (wk, led) => strictIssues({ p, day: N.skeleton(p, null, led), wk, ledger: led, opts: {}, src: "" }).join("\n"); assert.ok(/econArc 要跟帳本/.test(bad({ econArc: { ...ea, up: "改過" } }, L))); assert.ok(!/econArc/.test(bad({ econArc: ea }, L))); assert.ok(!/econArc/.test(bad({}, {})));
  const led = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "content", "story", "帳本.json"), "utf8")); for (const [w, x] of Object.entries(led.extend.weeks)) if (x.econArc) { assert.deepStrictEqual(Object.keys(x.econArc).sort(), ["down", "flat", "up"], w); Object.values(x.econArc).forEach(v => assert.ok(v && [...v].length <= 60 && !/[{}]/.test(v), w)); }
});
T("整週草稿：題本印得出那天的別處、任務和每週那樣東西；記號代碼不給讀者看；放進帳本的格式對", () => {
  const D = require("../../tools/content/scene/scene_draft.cjs"), draft = { week: "2030-W10", intro: ["上週的事"], S: { 3: G.SCENE_DAY }, TASK: { 3: { giver: "hall", says: "去找", done: "就是這個" } }, WEEK: { thing: { floor: 1, look: "單子", days: { 1: "第壹句" } } } };
  const t = D.pack(draft, { d3: { must: [{ where: "書", text: "別處的字" }] } }, 2, () => "〈標題〉　B1\n走進去　字\n有記號 coat=chair　看過的\n沒有記號　別人　→ 記 coat=box");
  ["第 2 稿", "上週的事", "書：別處的字", "堂主", "第壹句", "〈標題〉"].forEach(x => assert.ok(t.includes(x), x)); assert.ok(!/coat=/.test(t), t);
  const c = D.cellarOf(draft, "誰審過"); assert.deepStrictEqual(Object.keys(c), ["note", "week", "d3"]); assert.strictEqual(c.d3.task.giver, "hall"); assert.strictEqual(c.d3.scene, G.SCENE_DAY);
  const good = G.SCENE_DAY.put.find(p => p.look && !D.taskErrors(G, { S: draft.S, TASK: { 3: { kind: "fetch", at: p.id } } }).length), foe = G.SCENE_DAY.put.find(p => p.foe); assert.ok(good, "有東西可以當任務");
  assert.ok(/第 3 天的任務.*怪物/.test(D.taskErrors(G, { S: draft.S, TASK: { 3: { kind: "fetch", at: foe.id } } }).join())); assert.ok(D.taskErrors(G, { S: draft.S, TASK: { 3: { kind: "fetch", at: "沒這個" } } }).length); assert.deepStrictEqual(D.taskErrors(G, { S: draft.S, TASK: { 3: { kind: "fetch", at: "thing" } }, WEEK: draft.WEEK }), []);
});
T("一起下去的試走可以指定帽子：只有第一個人的第一隻戴，存起來的隊伍不會被改掉", () => {
  const P = require("../../tools/content/scene/party_play.cjs"), { crewOf } = require("../../tools/content/scene/scene_play.cjs"), was = JSON.stringify(crewOf(G, "mid", 0).crew), seen = [], open = G.bpOpen;
  const G2 = Object.assign({}, G, { bpOpen: (sc, o) => { seen.push(o.members.map(m => m.crew.map(u => (u.hat || {}).peak || 0))); return open(sc, o); } });
  const r = P.play(G2, G.SCENE_FLOORS[2], 2, 0, { stage: "mid", plan: "talk", noise: 24, hat: "神山帽" }, 0); assert.ok(r.rounds > 0); assert.deepStrictEqual(seen, [[[1, 0, 0], [0, 0, 0]]]); assert.strictEqual(JSON.stringify(crewOf(G, "mid", 0).crew), was);
});
console.log(`地下的場景工具：${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
