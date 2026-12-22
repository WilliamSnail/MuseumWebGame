// 幕（shared/story/scenes.js，12-18）：node test/story/scenes.test.cjs（npm test 也會跑）
// 用自己拼的小內容測規則；真的字那壹週才放進 content/weeks/
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const eq = (a, b, m) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b, m); // 共用程式在另壹個 realm 跑，比之前先轉成普通物件
const T = (name, fn) => { const G = load(); try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 3).join("\n    ")); } finally { G.setNowClock(null); G.setRng(null); } };

// 2026-W47：週四 11-19 第壹幕、週五第二幕、週六第三幕；until 都是 11-29
const UNTIL = "2026-11-29";
function lib() {
  const s1 = { id: "s-one", title: "壹", until: UNTIL, plate: "blank",
    beats: [{ text: "甲" }, { ask: [{ label: "不說", again: "又敲了壹次。", max: 3 }, { label: "說" }] }, { text: "乙" }] };
  const s2 = { id: "s-two", title: "貳", until: UNTIL, plate: "back", beats: [{ text: "是 {name}", show: "glass" }] };
  const s3 = { id: "s-three", title: "參", until: UNTIL, duty: true, beats: [{ text: "丙" }, { ask: [{ label: "好" }, { label: "不好" }], record: true }, { text: "丁" }] };
  const d6 = { scene: s3, books: [{ id: "page", title: "第參頁", pages: ["a"], unlock: { type: "scene", scene: "s-three" } }] };
  return { weeks: { "2026-W47": { name: "2026-W47", week: { title: "週" }, days: { 4: { scene: s1 }, 5: { scene: s2 }, 6: d6 } } }, fallback: {}, spare: {} };
}
const player = (G, date = "2026-11-19") => { const P = G.newProfile("challenge"); G.ensureDay(P, date); return P; };

T("那天起才有；照順序演；前面沒演完不演後面的", G => {
  const L = lib(), P = player(G);
  assert.strictEqual(G.sceneNext(P, L, "2026-11-18"), null, "前壹天沒有");
  assert.strictEqual(G.sceneNext(P, L, "2026-11-19").id, "s-one");
  assert.strictEqual(G.sceneNext(P, L, "2026-11-21").id, "s-one", "隔兩天進館，先補第壹幕");
  assert.strictEqual(G.finishScene(P, L, "s-two", "", "2026-11-21").ok, false, "跳過第壹幕不行");
  assert.ok(G.finishScene(P, L, "s-one", "", "2026-11-21").ok);
  assert.strictEqual(G.sceneNext(P, L, "2026-11-21").id, "s-two");
  assert.ok(G.finishScene(P, L, "s-two", "", "2026-11-21").ok);
  assert.strictEqual(G.sceneNext(P, L, "2026-11-21").id, "s-three");
  assert.strictEqual(G.finishScene(P, L, "s-three", "", "2026-11-21").ok, false, "要記的問題要先選");
  assert.strictEqual(G.finishScene(P, L, "s-three", "隨便", "2026-11-21").ok, false, "選項以外的不收");
  assert.ok(G.finishScene(P, L, "s-three", "不好", "2026-11-21").ok);
  assert.strictEqual(P.scenes["s-three"].pick, "不好");
  assert.strictEqual(P.scenes["s-one"].pick, undefined, "沒寫 record 的不記");
  assert.strictEqual(G.sceneNext(P, L, "2026-11-21"), null, "演完了");
  const again = G.finishScene(P, L, "s-three", "好", "2026-11-22");
  assert.ok(again.ok && again.replay); assert.strictEqual(P.scenes["s-three"].pick, "不好", "重看不改");
});

T("until 以後不自己跳；圖書館照順序可以點開", G => {
  const L = lib(), P = player(G);
  assert.strictEqual(G.sceneNext(P, L, UNTIL).id, "s-one", "until 那天還會跳");
  assert.strictEqual(G.sceneNext(P, L, "2026-11-30"), null, "過了不跳");
  let shelf = G.sceneShelf(P, L, "2026-11-30");
  eq(shelf.map(x => [x.id, x.open, x.done]), [["s-one", true, false], ["s-two", false, false], ["s-three", false, false]]);
  assert.ok(G.finishScene(P, L, "s-one", "", "2026-11-30").ok, "過了 until 在圖書館也能演");
  shelf = G.sceneShelf(P, L, "2026-11-30");
  eq(shelf.map(x => x.open), [true, true, false]);
  eq(G.sceneShelf(P, L, "2026-11-19").map(x => x.id), ["s-one"], "還沒到的不列");
});

T("名牌：第壹幕後空、第二幕後回來；值班欄第三幕後才有；只看自己存檔", G => {
  const L = lib(), P = player(G), D = "2026-11-21";
  eq(G.sceneMarks(P), { blank: false, duty: false });
  assert.strictEqual(G.plateName(P, "小明"), "小明");
  G.finishScene(P, L, "s-one", "", D);
  eq(G.sceneMarks(P), { blank: true, duty: false }); assert.strictEqual(G.plateName(P, "小明"), "");
  G.finishScene(P, L, "s-two", "", D);
  eq(G.sceneMarks(P), { blank: false, duty: false });
  G.finishScene(P, L, "s-three", "好", D);
  eq(G.sceneMarks(P), { blank: false, duty: true });
  const Q = player(G); Q.scenes = { "s-two": { day: D, at: "2026-11-20", plate: "back" }, "s-one": { day: D, at: "2026-11-19", plate: "blank" } };
  assert.strictEqual(G.sceneMarks(Q).blank, false, "照幕的日期算，不照存檔的順序");
});

T("show、dream：只收登記過的 show；dream 只有 true 才算", G => {
  const l = { weeks: { "2026-W47": { name: "x", week: { title: "x" }, days: { 4: { scene: { id: "s-dz", title: "夢", dream: true, beats: [{ text: "a", show: "pencil" }, { text: "b", show: "nope" }, { text: "c", show: "hatin" }] } }, 5: { scene: { id: "s-nd", title: "平", dream: "yes", beats: [{ text: "a" }] } } } } } };
  const c = G.sceneCatalog(l, "2026-11-30");
  assert.deepStrictEqual(c.find(x => x.id === "s-dz").beats.map(b => b.show), ["pencil", "", "hatin"]);
  assert.strictEqual(c.find(x => x.id === "s-dz").dream, true);
  assert.strictEqual(c.find(x => x.id === "s-nd").dream, false);
});

T("ask 的 again：按了再問，第 max 次等於按最後壹個", G => {
  const ask = G.sceneCatalog(lib(), "2026-11-19")[0].beats[1].ask;
  eq(G.sceneAskStep(ask, 0, 1), { next: "again", label: "", line: "又敲了壹次。" });
  eq(G.sceneAskStep(ask, 0, 2), { next: "again", label: "", line: "又敲了壹次。" });
  eq(G.sceneAskStep(ask, 0, 3), { next: "go", label: "說", line: "" });
  eq(G.sceneAskStep(ask, 1, 1), { next: "go", label: "說", line: "" });
  // after：按完多出壹句再往下；按到第 max 次算最後壹個，出的也是最後壹個的
  const L2 = lib(); L2.weeks["2026-W47"].days[4].scene.beats[1].ask = [{ label: "不說", again: "又敲了壹次。", max: 2, after: "不會出現" }, { label: "說", after: "你說完，外面安靜了。" }];
  const a2 = G.sceneById(L2, "2026-11-19", "s-one").beats[1].ask; eq(G.sceneAskStep(a2, 1, 1), { next: "go", label: "說", line: "你說完，外面安靜了。" }); eq(G.sceneAskStep(a2, 0, 1), { next: "again", label: "", line: "又敲了壹次。" }); eq(G.sceneAskStep(a2, 0, 2), { next: "go", label: "說", line: "你說完，外面安靜了。" });
});

T("等某壹幕的書：演完才開，過了那週也壹樣", G => {
  const L = lib(), P = player(G, "2026-11-21");
  const W = G.storyWeekAt(L, "2026-W47", "2026-11-21"), b = W.books.find(x => x.local === "page");
  eq(b.unlock, { type: "scene", scene: "s-three" });
  assert.strictEqual(G.bookState(P, W, b), "locked");
  const past = G.storyWeekAt(L, "2026-W47", "2026-12-01");
  assert.strictEqual(G.bookState(P, past, past.books.find(x => x.local === "page")), "locked", "那週過了也還鎖著");
  ["s-one", "s-two"].forEach(id => G.finishScene(P, L, id, "", "2026-11-21")); G.finishScene(P, L, "s-three", "好", "2026-11-21");
  assert.strictEqual(G.bookState(P, W, b), "open");
});

T("壞資料、自由模式、舊存檔不丟錯", G => {
  const bad = { weeks: { "2026-W47": { days: { 4: { scene: { id: "壞", beats: [{ text: "a" }] } }, 5: { scene: { id: "s-x", beats: [] } }, 6: { scene: { id: "s-y", beats: [{ ask: [{ label: "a", again: "b" }, { label: "c", again: "d" }] }, null, 5] } } } } } };
  [null, undefined, 5, "x", {}, bad].forEach(l => { const P = player(G); assert.doesNotThrow(() => G.sceneNext(P, l, "2026-11-21")); assert.doesNotThrow(() => G.sceneShelf(P, l, "2026-11-21")); });
  eq(G.sceneCatalog(bad, "2026-11-21"), [], "壞的幕都不收（id 不對、沒有 beat、最後壹個選項有 again）");
  const F = G.newProfile("free"); G.ensureDay(F, "2026-11-21");
  assert.strictEqual(G.sceneNext(F, lib(), "2026-11-21"), null); assert.strictEqual(G.finishScene(F, lib(), "s-one", "", "2026-11-21").ok, false);
  [null, {}, { scenes: 5 }, { scenes: { a: null } }].forEach(p => assert.doesNotThrow(() => G.sceneMarks(p)));
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
