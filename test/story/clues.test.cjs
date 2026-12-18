// 線索 → 你看懂了（shared/story/clues.js）：node test/story/clues.test.cjs（npm test 也會跑）
// 用自己拼的小內容測規則；W46 第 1 天用真的 content/weeks/ 的檔
const assert = require("assert");
const { load } = require("../load_shared.cjs");
const { readWeeks } = require("../../tools/content/day/week_check.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 3).join("\n    ")); } finally { G.setNowClock(null); G.setRng(null); } };

// 一週兩天的小內容：第 1 天一本書（c-b1）、一個房間（c-r1）、一幅畫（c-w1）；第 2 天一本書（c-b2）和一組看懂
function lib(extra = {}) {
  const d1 = { day: 1, books: [{ id: "1a", clue: "c-b1", title: "甲", pages: ["a", "b"] }], adds: [{ id: "rm", clue: "c-r1", floor: 1 }], show: { works: [{ id: "s1a", clue: "c-w1" }, { id: "s1b" }] } };
  const d2 = { day: 2, books: [{ id: "2a", clue: "c-b2", title: "乙", pages: ["a", "b"] }], understand: [{ id: "u-all", need: ["c-b1", "c-r1", "c-w1", "c-b2"], from: "招領箱的帳", text: "他沒有離開。", hint: "還有壹條在地下" }] };
  return { weeks: { "2026-W47": { name: "2026-W47", week: {}, days: Object.assign({ 1: d1, 2: d2 }, extra) } }, fallback: {}, spare: {} };
}
const player = (G, date = "2026-11-17") => { const P = G.newProfile("challenge"); G.ensureDay(P, date); return P; };
const read = (G, P, id) => { const S = G.storyState(P); S.books["2026-W47/" + id] = { got: "2026-11-16", read: "2026-11-17" }; };
const found = (G, P) => { G.storyState(P).spots["s:2026-W47/rm"] = "2026-11-17"; };
const viewed = (G, P) => { G.storyState(P).works["2026-W47/s1a"] = "2026-11-17"; };
const TODAY = "2026-11-17"; // W47 的第 2 天

T("拿到線索：讀完才記，重讀、重看不重複，日期不改", G => {
  const L = lib(), P = player(G);
  G.clueSync(P, L, TODAY);
  assert.deepStrictEqual(Object.keys(P.clues), []);
  read(G, P, "1a");
  assert.strictEqual(G.clueSync(P, L, TODAY).length, 0);
  assert.strictEqual(P.clues["c-b1"], TODAY);
  P.clues["c-b1"] = "2026-11-16";
  G.storyState(P).books["2026-W47/1a"].read = "2026-11-17"; // 又讀了一次
  G.clueSync(P, L, TODAY); G.clueSync(P, L, "2026-11-18");
  assert.strictEqual(P.clues["c-b1"], "2026-11-16");
  assert.strictEqual(Object.keys(P.clues).length, 1);
});

T("集齊才跳、只跳一次、靈感只給一次、不扣理智、不發作", G => {
  const L = lib(), P = player(G);
  read(G, P, "1a"); found(G, P); viewed(G, P);
  assert.strictEqual(G.clueSync(P, L, TODAY).length, 0, "還差一條不跳");
  assert.ok(!P.understood["u-all"]);
  read(G, P, "2a");
  const san = P.sanity, insp = P.insp, myth = P.myth;
  const ev = G.clueSync(P, L, TODAY);
  assert.strictEqual(ev.length, 1);
  assert.strictEqual(ev[0].type, "understood"); assert.strictEqual(ev[0].id, "u-all"); assert.strictEqual(ev[0].text, "他沒有離開。");
  assert.strictEqual(P.understood["u-all"], TODAY);
  assert.strictEqual(P.visit.understood["u-all"], true);
  assert.strictEqual(P.insp, insp + G.NUM.story.understandInsp);
  assert.strictEqual(P.sanity, san); assert.strictEqual(P.myth, myth); assert.ok(!P.bout, "不發作");
  assert.strictEqual(G.clueSync(P, L, TODAY).length, 0);
  assert.strictEqual(G.clueSync(P, L, "2026-11-18").length, 0);
  assert.strictEqual(P.insp, insp + G.NUM.story.understandInsp, "靈感只給壹次");
});

T("提示：壹條都沒拿到不顯示；拿到部分才顯示還差幾條和 hint，不含 text", G => {
  const L = lib(), P = player(G);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(G.understandView(P, L, TODAY))), { done: [], near: [], keeps: [] });
  read(G, P, "1a");
  G.clueSync(P, L, TODAY);
  const v = G.understandView(P, L, TODAY);
  assert.strictEqual(v.near.length, 1); assert.strictEqual(v.near[0].left, 3); assert.strictEqual(v.near[0].hint, "還有壹條在地下");
  assert.ok(!JSON.stringify(v).includes("他沒有離開"), "快看懂的不給答案");
  found(G, P); viewed(G, P); read(G, P, "2a"); G.clueSync(P, L, TODAY);
  const w = G.understandView(P, L, TODAY);
  assert.strictEqual(w.near.length, 0); assert.strictEqual(w.done.length, 1); assert.strictEqual(w.done[0].text, "他沒有離開。");
});

T("沒到的天不算：第 2 天的看懂、線索，在第 1 天看不到", G => {
  const L = lib(), P = player(G, "2026-11-16");
  read(G, P, "1a"); read(G, P, "2a");
  G.clueSync(P, L, "2026-11-16");
  assert.ok(!P.clues["c-b2"]); assert.strictEqual(G.understandView(P, L, "2026-11-16").near.length, 0);
});

T("舊週拿不到的不卡：過了那週沒找到的房間、沒看的畫，need 不算", G => {
  const L = lib(), P = player(G, "2026-11-23");
  read(G, P, "1a"); read(G, P, "2a"); // 書永遠補讀得到
  const ev = G.clueSync(P, L, "2026-11-23"); // 已經是 W48
  assert.strictEqual(ev.length, 1, "房間和畫都錯過了，剩下的集齊就跳");
  const Q = player(G, "2026-11-23");
  read(G, Q, "1a"); // 另一位：書 2a 還沒讀，還拿得到
  assert.strictEqual(G.clueSync(Q, L, "2026-11-23").length, 0);
  assert.strictEqual(G.understandView(Q, L, "2026-11-23").near[0].left, 1);
});

T("這週的畫：前幾天的畫還看得到（特展下面，決定 0060），要看了才算", G => {
  const L = lib({ 3: { day: 3, books: [] } }), P = player(G);
  read(G, P, "1a"); found(G, P); read(G, P, "2a");
  // W47 的第 3 天：第 1 天的畫收在特展下面，還看得到 → 要等
  assert.strictEqual(G.clueSync(P, L, "2026-11-18").length, 0);
  viewed(G, P);
  assert.strictEqual(G.clueSync(P, L, "2026-11-18").length, 1);
  const Q = player(G, "2026-11-22");
  read(G, Q, "1a"); found(G, Q); read(G, Q, "2a");
  assert.strictEqual(G.clueSync(Q, L, "2026-11-22").length, 0, "週日回顧展還看得到第 1 天的畫，要等");
  viewed(G, Q);
  assert.strictEqual(G.clueSync(Q, L, "2026-11-22").length, 1);
});

T("舊存檔和壞資料：沒有 clues、P.story 壞掉、內容壞掉都不丟錯", G => {
  const L = lib(), P = player(G);
  delete P.clues; P.story = 5; P.understood = null;
  assert.strictEqual(G.clueSync(P, L, TODAY).length, 0);
  assert.deepStrictEqual(Object.keys(P.clues), []);
  P.clues = [1, 2]; read(G, P, "1a");
  G.clueSync(P, L, TODAY); assert.strictEqual(P.clues["c-b1"], TODAY);
  const bad = { weeks: { "2026-W47": { days: { 1: null, 2: { books: "x", adds: 3, show: 7, understand: [null, 5, { id: "u-x" }, { id: "u-y", need: [], text: "a" }, { id: "u-z", need: [3, null], text: "b" }] }, 3: "x" } }, "壞": 1, "2026-W48": null }, fallback: {}, spare: {} };
  [null, undefined, 5, "x", {}, { weeks: 3 }, bad].forEach(l => { const Q = player(G); assert.doesNotThrow(() => G.clueSync(Q, l, TODAY)); assert.doesNotThrow(() => G.understandView(Q, l, TODAY)); });
  [null, undefined, 5, "x"].forEach(p => { assert.strictEqual(G.clueSync(p, L, TODAY).length, 0); assert.doesNotThrow(() => G.understandView(p, L, TODAY)); });
  assert.strictEqual(G.clueSync(player(G), L, undefined).length, 0);
  const F = G.newProfile("free"); assert.strictEqual(G.clueSync(F, L, TODAY).length, 0, "自由模式沒有每週劇情");
});

T("存檔整理：舊存檔補 clues；週看懂不算進固定章節的 understood 條件", G => {
  const P = G.newProfile("challenge");
  assert.deepStrictEqual(JSON.parse(JSON.stringify(P.clues)), {});
  const old = JSON.parse(JSON.stringify(P)); delete old.clues;
  assert.deepStrictEqual(JSON.parse(JSON.stringify(G.fixProfile(old, "challenge").clues)), {});
  for (let i = 0; i < 6; i++) P.understood["u-week-" + i] = "2026-11-17";
  const need = G.allChapters().filter(c => c.need && c.need.understood);
  assert.ok(need.length, "有章節用 understood 當條件");
  need.forEach(c => assert.ok(!G.chapterOpen(P, c.id), "週看懂不能讓固定章節提早打開"));
  G.UNDERSTAND_TEXT.slice(0, 6).forEach(x => { P.understood[x.id] = "2026-11-17"; });
  need.forEach(c => assert.ok(G.chapterOpen(P, c.id)));
});

const J = x => JSON.parse(JSON.stringify(x));
T("撿到線索的那句話：clueNew 只回新撿到的，同壹條線索每次同壹句，不提是哪件事", G => {
  const L = lib(), P = player(G);
  assert.deepStrictEqual(J(G.clueNew(P, L, TODAY)), []);
  read(G, P, "1a"); viewed(G, P);
  const got = G.clueNew(P, L, TODAY);
  assert.deepStrictEqual(J(got).map(x => [x.clue, x.kind, x.title]), [["c-b1", "book", "甲"], ["c-w1", "work", ""]]);
  got.forEach(x => { assert.ok(G.CLUE_WHISPERS[x.kind].includes(x.text)); assert.strictEqual(x.text, G.clueWhisper(x.kind, x.clue)); assert.ok(!/招領|他沒有/.test(x.text)); });
  assert.deepStrictEqual(J(G.clueNew(P, L, TODAY)), [], "第二次就沒有了");
  assert.deepStrictEqual(J(G.clueNew(G.newProfile("free"), L, TODAY)), [], "自由模式沒有");
});
T("疑點簿：這週有疑點就列；只列撿到的出處和還差幾個地方，不給看懂的文字", G => {
  const L = lib(), P = player(G);
  L.weeks["2026-W47"].week = { title: "失物招領", question: "箱子是誰的？" };
  let v = G.casebookView(P, L, TODAY);
  assert.strictEqual(v.weeks.length, 1);
  assert.deepStrictEqual([v.weeks[0].title, v.weeks[0].question, v.weeks[0].now, v.weeks[0].got.length], ["失物招領", "箱子是誰的？", true, 0]);
  assert.strictEqual(v.weeks[0].left, 4, "今天是第 2 天：兩本書、壹個房間、第 1 天的畫都還拿得到");
  read(G, P, "1a"); G.clueNew(P, L, TODAY);
  v = G.casebookView(P, L, TODAY);
  assert.deepStrictEqual(J(v).weeks[0].got.map(g => [g.kind, g.title, g.day]), [["book", "甲", 1]]);
  assert.strictEqual(v.weeks[0].left, 3);
  assert.strictEqual(v.near.length, 1);
  assert.ok(!JSON.stringify(v).includes("他沒有離開"), "答案不在疑點簿裡");
  // 過了那壹週：撿到過的還在，沒疑點、沒撿到的週不列
  const later = G.casebookView(P, L, "2026-11-24");
  assert.deepStrictEqual(J(later).weeks.map(w => [w.week, w.now, w.left]), [["2026-W47", false, 0]]);
  assert.deepStrictEqual(J(G.casebookView(player(G), lib(), TODAY).weeks), [], "沒寫疑點、也沒撿到：空的");
  assert.deepStrictEqual(J(G.casebookView(null, L, TODAY)), { weeks: [], near: [] });
});
T("W46 第 1 天（真的內容）：招領單讀完拿到 c-small-hand-note；固定的《看懂的事》照舊", G => {
  const files = Object.fromEntries(Object.entries(readWeeks().files).filter(([k]) => k.startsWith("2026-W46/")));
  const L = G.storyLibrary(files);
  const book = L.weeks["2026-W46"].days[1].books.find(b => b.id === "1b");
  assert.strictEqual(book.clue, "c-small-hand-note");
  const P = player(G, "2026-11-09");
  G.storyState(P).books["2026-W46/1b"] = { got: "2026-11-09", read: "2026-11-09" };
  G.clueSync(P, L, "2026-11-09");
  assert.strictEqual(P.clues["c-small-hand-note"], "2026-11-09");
  assert.strictEqual(G.UNDERSTAND_TEXT.length, 32);
});

T("《看懂的事》每條都有 layer（物、人、規矩、你），四類都有（11-22）；understandList 讀得到", G => {
  G.UNDERSTAND_TEXT.forEach(x => assert.ok(G.UNDERSTAND_LAYERS.includes(x.layer), x.id + " 的 layer「" + x.layer + "」不對"));
  G.UNDERSTAND_LAYERS.forEach(l => assert.ok(G.UNDERSTAND_TEXT.some(x => x.layer === l), "沒有 " + l + " 這一類"));
  const P = player(G, "2026-11-09"); P.understood.book1 = "2026-11-09";
  assert.strictEqual(G.understandList(P).find(x => x.id === "book1").layer, "規矩");
});

T("每日檔的讀懂可以帶理智檢定：成功不扣、失敗最多 understandSanMax、只擲壹次、旁白跟著事件出來（11-22）", G => {
  const mk = () => { const L = lib(); L.weeks["2026-W47"].days[2].understand[0].san = "0/1D4"; L.weeks["2026-W47"].days[2].understand[0].successAside = "(你把手背到身後)"; L.weeks["2026-W47"].days[2].understand[0].failAside = "(你的手指也在動)"; return L; };
  for (let k = 0; k < 20; k++) {
    G.setRng(() => (k % 2 ? 0.01 : 0.99)); // 低＝擲得過、高＝失敗；固定骰子
    const L = mk(), P = player(G); read(G, P, "1a"); found(G, P); viewed(G, P); read(G, P, "2a");
    const san = P.sanity, ev = G.clueSync(P, L, TODAY);
    assert.strictEqual(ev.length, 1); assert.ok(ev[0].san, "有 san 的條目要帶檢定結果");
    assert.ok(ev[0].san.aside === "(你把手背到身後)" || ev[0].san.aside === "(你的手指也在動)");
    assert.strictEqual(ev[0].san.success, ev[0].san.aside === "(你把手背到身後)");
    if (ev[0].san.success) assert.strictEqual(P.sanity, san, "成功不扣");
    else assert.ok(san - P.sanity >= 0 && san - P.sanity <= G.NUM.story.understandSanMax, "失敗最多扣上限");
    assert.strictEqual(G.clueSync(P, L, TODAY).length, 0, "只擲壹次");
  }
  const L2 = lib(), P2 = player(G); read(G, P2, "1a"); found(G, P2); viewed(G, P2); read(G, P2, "2a");
  assert.strictEqual(G.clueSync(P2, L2, TODAY)[0].san, null, "沒寫 san 的條目不擲");
});

T("劇情遺物（11-28）：讀懂時擲理智失敗才放進 P.keeps、事件帶 keep、《看懂的事》列在口袋裡；成功不放；on: always 壹定放；沒寫 keep 不放", G => {
  const mk = on => { const L = lib(), u = L.weeks["2026-W47"].days[2].understand[0]; u.san = "0/1D4"; u.keep = Object.assign({ name: "摺得很小的紙", text: "上面什麼都沒寫。" }, on ? { on } : {}); return L; };
  const run = (L, roll) => { G.setRng(() => roll); const P = player(G); read(G, P, "1a"); found(G, P); viewed(G, P); read(G, P, "2a"); return { P, ev: G.clueSync(P, L, TODAY) }; };
  const bad = run(mk(), 0.99); assert.strictEqual(bad.ev[0].san.success, false); assert.deepStrictEqual(JSON.parse(JSON.stringify(bad.ev[0].keep)), { name: "摺得很小的紙", text: "上面什麼都沒寫。" });
  const id = bad.ev[0].id; assert.strictEqual(bad.P.keeps[id].name, "摺得很小的紙"); assert.strictEqual(bad.P.keeps[id].day, TODAY);
  const v = G.understandView(bad.P, mk(), TODAY); assert.strictEqual(v.keeps.length, 1); assert.strictEqual(v.keeps[0].text, "上面什麼都沒寫。");
  const good = run(mk(), 0.3); assert.strictEqual(good.ev[0].san.success, true); assert.strictEqual(good.ev[0].keep, null); assert.ok(!good.P.keeps || !Object.keys(good.P.keeps).length, "成功不放");
  const al = run(mk("always"), 0.3); assert.ok(al.ev[0].keep && al.P.keeps[al.ev[0].id], "always 成功也放");
  const none = run(lib(), 0.99); assert.strictEqual(none.ev[0].keep, null);
  assert.strictEqual(G.understandView(none.P, lib(), TODAY).keeps.length, 0);
});
T("收尾的選擇（12-11）：事件和《看懂的事》帶 choice；要先看懂、只能選一次、壞的 choice 不理", G => {
  const mk = c => { const L = lib(); L.weeks["2026-W47"].days[2].understand[0].choice = c; return L; };
  const good = { ask: "要登記嗎？", yes: { label: "登記", after: "帳又差一隻。" }, no: { label: "不登記", after: "牠又高了一點。" } };
  const P = player(G); read(G, P, "1a"); found(G, P); viewed(G, P); read(G, P, "2a");
  const ev = G.clueSync(P, mk(good), TODAY), id = ev[0].id;
  assert.strictEqual(ev[0].choice.yes.label, "登記");
  assert.strictEqual(G.understandView(P, mk(good), TODAY).done[0].picked, null);
  assert.strictEqual(G.chooseUnderstood(P, "沒看懂的", "yes", TODAY), false);
  assert.strictEqual(G.chooseUnderstood(P, id, "maybe", TODAY), false);
  assert.strictEqual(G.chooseUnderstood(P, id, "no", TODAY), true);
  assert.strictEqual(G.chooseUnderstood(P, id, "yes", TODAY), false, "選了不能改");
  assert.strictEqual(G.understandView(P, mk(good), TODAY).done[0].picked, "no");
  const Q = player(G); read(G, Q, "1a"); found(G, Q); viewed(G, Q); read(G, Q, "2a");
  assert.strictEqual(G.clueSync(Q, mk({ ask: "？", yes: { label: "登記" } }), TODAY)[0].choice, null);
});

T("sanFloor（12-18）：失敗最多扣到剩 sanFloor 點；剩 1 的不扣、不變黯淡；已經 0 或黯淡的不擲、照樣看懂；沒寫 sanFloor 照舊", G => {
  const mk = fl => { const L = lib(), u = L.weeks["2026-W47"].days[2].understand[0]; u.san = "0/" + G.NUM.story.understandSanMax; u.successAside = "(甲)"; u.failAside = "(乙)"; if (fl !== undefined) u.sanFloor = fl; return L; };
  const run = (san, fl, dark) => { G.setRng(() => 0.99); const P = player(G); P.sanity = san; P.dark = !!dark; read(G, P, "1a"); found(G, P); viewed(G, P); read(G, P, "2a"); return { P, ev: G.clueSync(P, mk(fl), TODAY) }; };
  [2, 3, 50].forEach(s => { const { P, ev } = run(s, 1); assert.strictEqual(P.sanity, Math.max(1, s - G.NUM.story.understandSanMax), "最多扣到剩 1：" + s); assert.strictEqual(ev[0].san.success, false); assert.strictEqual(ev[0].san.aside, "(乙)"); assert.strictEqual(P.dark, false); });
  { const { P, ev } = run(1, 1); assert.strictEqual(P.sanity, 1); assert.strictEqual(ev[0].san.loss, 0); assert.strictEqual(ev[0].san.zero, false); assert.strictEqual(P.dark, false); }
  { const { P, ev } = run(0, 1, true); assert.strictEqual(ev.length, 1, "0 的人照樣看懂"); assert.strictEqual(ev[0].san, null, "0 的人不擲"); assert.strictEqual(P.sanity, 0); assert.ok(P.understood["u-all"]); }
  { const { P, ev } = run(5, 1, true); assert.strictEqual(ev[0].san, null, "黯淡的不擲"); assert.strictEqual(P.sanity, 5); }
  { const { P } = run(2); assert.strictEqual(P.sanity, 0, "沒寫 sanFloor 照舊可以扣到 0"); assert.strictEqual(P.dark, true); }
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
