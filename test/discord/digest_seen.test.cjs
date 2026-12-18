// 手動提早發的館訊（digest-now）也記進發過的，18:17 那則不再列同樣的公告（12-18 翊文「修掉」）：node test/discord/digest_seen.test.cjs（npm test 也會跑）
// 不碰正式 Firebase：digestNow 塞假的 db（只有 doc(路徑).create／get／set）
const assert = require("assert"), fs = require("fs"), path = require("path");
const { load } = require("../load_shared.cjs");
const G = load();
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const later = [];
const same = (a, b, m) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), m); // 兩邊的陣列可能來自不同的載入方式，比內容就好

const L = [
  { id: "a-old", title: "很久以前", publish: "2026-11-20" },
  { id: "b-yday", title: "昨天的", publish: "2026-12-17" },
  { id: "c-today", title: "今天第一則", publish: "2026-12-18" },
  { id: "d-today", title: "今天第二則", publish: "2026-12-18" },
  { id: "e-fest", title: "特展開跑", publish: "2026-12-18", cat: "特展活動" },
  { title: "沒有 id 的", publish: "2026-12-18" },
];

T("還沒有 seen：11-28 以前發布的當發過；有 seen 就照它（給的是複本，不改原本的）", () => {
  assert.deepStrictEqual(G.dcSeenStart(L, null), ["a-old"]);
  const doc = { ids: ["x"] }, got = G.dcSeenStart(L, doc);
  assert.deepStrictEqual(got, ["x"]); got.push("y"); assert.deepStrictEqual(doc.ids, ["x"]);
});
T("加進發過的：不重複、空的不加、只留最後 DC_SEEN_MAX 個", () => {
  assert.deepStrictEqual(G.dcSeenAdd(["a", "b"], ["b", "c", "", null]), ["a", "b", "c"]);
  const many = Array.from({ length: G.DC_SEEN_MAX }, (_, i) => "n" + i), out = G.dcSeenAdd(many, ["new"]);
  assert.strictEqual(out.length, G.DC_SEEN_MAX); assert.strictEqual(out[out.length - 1], "new"); assert.ok(!out.includes("n0"));
});
T("手動那則列的就是 dcDigestText 沒給 pick 時列的：今天發布、不含特展活動、要有 id", () => {
  assert.deepStrictEqual(G.dcDigestTodayIds(L, "2026-12-18"), ["c-today", "d-today"]);
  const t = G.dcDigestText(L.filter(n => n.id), "2026-12-18", G.noticeArea, G.NOTICE_AREAS);
  assert.ok(t.includes("今天館裡改了 2 件事"), t);
});
T("手動發過今天的，18:17 只挑還沒發的（昨天的、手動之後才加的還會列）", () => {
  const day = "2026-12-18", seen = G.dcSeenAdd(G.dcSeenStart(L, { ids: [] }), G.dcDigestTodayIds(L, day));
  const later2 = L.concat([{ id: "f-late", title: "手動發完才上線的", publish: day }]);
  assert.deepStrictEqual(G.dcDigestPick(later2, day, seen).map(n => n.id), ["b-yday", "f-late"]);
  assert.deepStrictEqual(G.dcDigestPick(later2, day, []).map(n => n.id), ["b-yday", "c-today", "d-today", "f-late"], "沒記的話今天那兩則會再列（這次修的）");
});
T("18:17 那支也讀手動那則的 ids（怕 digest-now 寫 seen 那步沒成功）", () => {
  const src = fs.readFileSync(path.join(__dirname, "..", "..", "functions", "stock", "evening_post.js"), "utf8");
  assert.ok(src.includes("D.doc(`discordOutbox/digest-${day}`).get()"), "eveningRun 要讀今天手動那則");
  assert.ok(/seenStart\(c\.exists \? c\.data\(\) : null, m\.exists \? m\.data\(\) : null\)/.test(src), "讀到的 ids 要併進 seen");
  assert.ok(/dcSeenAdd\(base, manualDoc\.ids\)/.test(src));
});

// digest-now：寫進 discordOutbox（帶 ids），再記進 discordDigest/seen；同一天第二次不重寫、不動 seen
function fakeDb(init = {}) {
  const store = Object.assign({}, init);
  return {
    store,
    doc: p => ({
      async get() { return { exists: p in store, data: () => store[p] }; },
      async set(v) { store[p] = v; },
      async create(v) { if (p in store) { const e = new Error("already exists"); e.code = 6; throw e; } store[p] = v; },
    }),
  };
}
const quiet = async fn => { const log = console.log; console.log = () => {}; try { return await fn(); } finally { console.log = log; } };
later.push((async () => {
  try {
    const { digestNow } = require("../../tools/fb/fb_task.cjs");
    const pick = (G.NOTICES || []).find(n => n && n.id && n.title && n.publish && n.cat !== "特展活動");
    assert.ok(pick, "公告裡要有一則可以拿來試");
    const day = pick.publish, now = Date.parse(day + "T08:00:00Z"); // 台灣 16:00
    const want = G.dcDigestTodayIds(G.NOTICES, day);
    const db = fakeDb({ "discordDigest/seen": { ids: ["舊的"] } });
    await quiet(() => digestNow(db, now));
    const box = db.store[`discordOutbox/digest-${day}`];
    assert.ok(box && box.kind === "digest" && box.text.includes("今天的館訊"), "寫進 discordOutbox");
    same(box.ids, want, "outbox 那則記著列了哪些");
    same(db.store["discordDigest/seen"].ids, ["舊的"].concat(want), "記進發過的");
    assert.strictEqual(db.store["discordDigest/seen"].by, "digest-now");
    same(G.dcDigestPick(G.NOTICES, day, db.store["discordDigest/seen"].ids).filter(n => n.publish === day), [], "18:17 不會再列今天的");
    db.store["discordDigest/seen"] = { ids: ["別的"] };
    await quiet(() => digestNow(db, now));
    same(db.store["discordDigest/seen"].ids, ["別的"], "同一天第二次：寫過了就停，不動 seen");
    const empty = fakeDb();
    await quiet(() => digestNow(empty, Date.parse("2020-01-01T08:00:00Z")));
    assert.deepStrictEqual(Object.keys(empty.store), [], "那天沒有公告：什麼都不寫");
    const fresh = fakeDb();
    await quiet(() => digestNow(fresh, now));
    same(fresh.store["discordDigest/seen"].ids, G.dcSeenAdd(G.dcSeenStart(G.NOTICES, null), want), "還沒有 seen：照 18:17 那則第一次的規則起算");
    pass++;
  } catch (e) { fail++; console.log("FAIL digest-now 記進發過的", e.message); }
})());

Promise.all(later).then(() => { console.log(`${pass} passed, ${fail} failed（手動館訊記進發過的）`); process.exit(fail ? 1 : 0); });
