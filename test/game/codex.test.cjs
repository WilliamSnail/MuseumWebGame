// 圖鑑室的牆（12-24）：壹種長相壹格、星星、整排還缺幾顆。最要緊的是舊存檔壹個都不會少：node test/game/codex.test.cjs
const assert = require("assert"), { load } = require("../load_shared.cjs");
const G = load(), J = x => JSON.parse(JSON.stringify(x));
let pass = 0; const T = (n, f) => { try { f(); pass++; } catch (e) { console.log("FAIL", n, "\n  ", e.stack.split("\n").slice(0, 4).join("\n   ")); process.exitCode = 1; } };
const look = (r, m = "開心", c = "綠", h = "沒有", po = "站著", o = {}) => G.pepeKey(Object.assign({ 稀有度: r, 心情: m, 顏色: c, 帽子: h, 姿勢: po, 背景: "沒有", 手上拿的東西: "沒有" }, o));
const fresh = pepes => { const P = G.newProfile("challenge"); Object.assign(P.pepes, Object.fromEntries(pepes.map(k => [k, { n: 1 }]))); return P; };
// 改版前的算法，照抄壹份放在這裡：做過的核心組合（含稀有度）有幾種
const oldCount = P => { const s = new Set(); Object.keys(P.pepes).filter(k => !P.pepes[k].x).concat(Object.keys(P.made || {})).forEach(k => { const p = G.fromKey(k); if (p && G.isBasePick(p)) s.add(["稀有度", "心情", "顏色", "帽子", "姿勢"].map(c => p[c]).join("|")); }); return s.size; };

T("320 種長相、16 小頁、每頁 20 格，沒有重複；1,280 和賭場頭像的取樣沒有動", () => {
  const pages = G.lookPages(), ids = pages.flatMap(p => p.looks.map(G.lookKey));
  assert.deepStrictEqual([G.LOOK_TOTAL, pages.length, new Set(ids).size, G.CORE_TOTAL, G.BASE_TOTAL], [320, 16, 320, 1280, 1280]);
  assert.ok(pages.every(p => p.looks.length === 20 && p.looks.every(l => l.心情 === p.心情 && l.顏色 === p.顏色 && G.isBasePick(l))));
  const all = new Set(Array.from({ length: 1280 }, (_, i) => G.lookKey(G.codexPick(i)))); assert.ok(ids.every(i => all.has(i)) && all.size === 320, "牆上的長相就是原本 1,280 格的那些");
  assert.deepStrictEqual(J([0, 777, 1279].map(i => G.coreKey(G.codexPick(i)))), ["普通|開心|紅|沒有|站著", "超稀有|傷心|黃|皇冠|躺平", "傳說級稀有|俄國8+9|黑|皇冠|斯拉夫蹲"]);
});
T("舊存檔：重讀之後「收藏」跟改版前壹樣，每壹件都在牆上找得到", () => {
  G.setRng(G.mulberry32(7));
  for (const n of [0, 1, 40, 700]) {
    const P = fresh([]); for (let i = 0; i < n; i++) { const p = G.codexPick(Math.floor(G.RNG() * 1280)); if (i % 5 === 0) p.背景 = "星空"; P.pepes[G.pepeKey(p)] = { n: 1 }; }
    const gone = Object.keys(P.pepes).slice(0, 3); gone.forEach(k => { delete P.pepes[k]; P.made[k] = 1; }); // 送走的
    if (n > 40) Object.values(P.pepes)[5].x = 1; // 換帽子換來的
    const was = oldCount(P), Q = G.fixProfile(J(P), "challenge"), made = G.madeLooks(Q);
    assert.strictEqual(G.codexCount(Q), was); assert.strictEqual([...made.values()].reduce((a, e) => a + e.stars.size, 0), was, "牆上的星星加起來就是「收藏」");
    G.madeKeys(Q).forEach(k => assert.ok(made.get(G.lookKey(G.fromKey(k))).stars.has(G.fromKey(k).稀有度), k));
  }
  G.setRng(null);
});
T("同壹種長相：好幾級算壹格，框照最高的；背景不壹樣不多算", () => {
  const P = fresh([look("普通"), look("超稀有"), look("普通", "開心", "綠", "沒有", "站著", { 背景: "星空" }), look("稀有", "傷心")]), m = G.madeLooks(P), e = m.get("開心|綠|沒有|站著");
  assert.strictEqual(G.lookCount(P), 2); assert.strictEqual(e.best, "超稀有"); assert.deepStrictEqual(J([...e.stars]).sort(), ["普通", "超稀有"].sort()); assert.strictEqual(G.codexCount(P), 3);
  assert.strictEqual(G.madeLooks(P, p => p.背景 === "星空").size, 1);
});
T("換帽子換來的、限定和禁忌的樣子不亮；送走的繼續亮", () => {
  const P = fresh([look("稀有", "開心", "紅", "皇冠")]); Object.values(P.pepes)[0].x = 1; assert.strictEqual(G.lookCount(P), 0);
  P.made[look("普通", "生氣")] = 1; assert.strictEqual(G.lookCount(P), 1);
  const odd = G.allOpts("帽子").find(h => !G.baseOpts("帽子").includes(h)); P.pepes[look("普通", "開心", "綠", odd)] = { n: 1 }; assert.strictEqual(G.lookCount(P), 1);
});
T("整排：長相全亮、星星沒滿才列，寫還缺幾顆；獎勵和結局照舊看四顆星全收", () => {
  const looks = G.lookPages().flatMap(p => p.looks), P = fresh(looks.filter(l => l.心情 === "傷心").map(G.pepeKey));
  assert.deepStrictEqual(J(G.rowsLeft(P)), [{ cat: "心情", opt: "傷心", full: true, left: 240 }]);
  G.progressEvents(P); assert.ok(!P.fullRows["心情:傷心"]); assert.strictEqual(G.rowsLeft(fresh([look("普通")])).length, 0);
  const all = fresh(looks.map(G.pepeKey)); assert.strictEqual(G.lookCount(all), 320); all.hall = []; assert.strictEqual(G.endingDue(all), null, "320 格全亮還不是策展人結局（第三支才改）");
  G.STARS.forEach(r => looks.filter(l => l.心情 === "傷心").forEach(l => { P.pepes[G.pepeKey(Object.assign({}, l, { 稀有度: r }))] = { n: 1 }; }));
  assert.ok(!G.rowsLeft(P).some(r => r.opt === "傷心")); G.progressEvents(P); assert.ok(P.fullRows["心情:傷心"]);
});
T("舊存檔：拿過的徽章、整排獎勵都還在，也不會再發壹次", () => {
  const P = fresh(G.lookPages().flatMap(p => p.looks).filter(l => l.心情 === "傷心").flatMap(l => G.STARS.map(r => G.pepeKey(Object.assign({}, l, { 稀有度: r })))));
  G.progressEvents(P); const had = J({ b: P.badges, r: P.fullRows, i: P.insp, s: P.san }); assert.ok(Object.keys(had.b).length && had.r["心情:傷心"]);
  const Q = G.fixProfile(J(P), "challenge"), ev = G.progressEvents(Q);
  assert.deepStrictEqual(J({ b: Q.badges, r: Q.fullRows, i: Q.insp, s: Q.san }), had); assert.ok(!ev.some(e => e.type === "badge" || e.type === "row"));
});
T("小頁獎勵：滿了給一次，舊存檔補發合成一則；自由模式不給", () => {
  const pages = G.lookPages(), keys = i => pages[i].looks.map(G.pepeKey), P = fresh([...keys(0), ...keys(1), ...keys(2).slice(1)]), insp = P.insp;
  const ev = G.progressEvents(P).filter(e => e.type === "codexPage"), Cl = G.NUM.hats.open ? 4 : 0;
  assert.deepStrictEqual(J([ev.length, ev[0].pages.length, ev[0].insp, ev[0].cloth]), [1, 2, 24, Cl]); assert.strictEqual(G.hatHave(P).cloth, Cl);
  assert.ok(P.insp >= insp + 24);
  const Q = G.fixProfile(J(P), "challenge"); assert.ok(!G.progressEvents(Q).some(e => e.type === "codexPage")); assert.strictEqual(Object.keys(Q.codexPaid).length, 2);
  Q.pepes[keys(2)[0]] = { n: 1 }; assert.deepStrictEqual(J(G.progressEvents(Q).find(e => e.type === "codexPage").pages), [pages[2].id]);
  const F = G.newProfile("free"); Object.assign(F.pepes, P.pepes); assert.ok(!G.progressEvents(F).some(e => e.type === "codexPage"));
});
T("裝飾：一種心情 4 頁都亮過才送，只送一次；以前就滿的補得到；自由模式不給", () => {
  const moodPages = G.lookPages().filter(p => p.心情 === "傷心"), keys = ps => ps.flatMap(p => p.looks.map(G.pepeKey)), deco = P => G.progressEvents(P).filter(e => e.type === "codexDeco");
  const P = fresh(keys(moodPages.slice(1))); assert.strictEqual(deco(P).length, 0);
  keys(moodPages.slice(0, 1)).forEach(k => { P.pepes[k] = { n: 1 }; }); assert.deepStrictEqual(J(deco(P)[0].ids), ["mood-sad"]); assert.ok(G.ownsLimited(P, "mood-sad")); assert.strictEqual(deco(P).length, 0);
  delete P.limited.got["mood-sad"]; P.pepes = {}; assert.deepStrictEqual(J(deco(P)[0].ids), ["mood-sad"], "照 codexPaid 補，佩佩送走了也算");
  const F = G.newProfile("free"); Object.assign(F.pepes, fresh(keys(moodPages)).pepes); assert.strictEqual(deco(F).length, 0);
});
console.log(`圖鑑的牆：${pass} passed`);
