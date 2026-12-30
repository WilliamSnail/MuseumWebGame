// 留下痕跡（shared/coop/trace.js）：node test/coop/coop_trace.test.cjs（npm test 也會跑）
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let G = load();
let pass = 0, fail = 0;
const T = (name, fn) => { try { G = load(); fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 3).join("\n    ")); } };
const NOW = 1_800_000_000_000, DATE = "2026-11-09";
const J = x => JSON.parse(JSON.stringify(x));
const KEY = () => { const P = G.newProfile("challenge"); G.ensureDay(P, DATE); return G.finishMake(P, { 稀有度: "普通", 心情: "開心", 顏色: "紅", 帽子: "沒有", 姿勢: "站著" }, { natural: 50 }).key; };

T("留言牌：固定格式，字只能選清單上的；房間要存在", () => {
  assert.strictEqual(G.signProblem("1a", "ahead", "東西"), null);
  assert.strictEqual(G.signText("ahead", "東西"), "前面有東西");
  assert.strictEqual(G.signText("try", "推開"), "試試推開");
  assert.strictEqual(G.signText("dont", "門"), "別相信門");
  assert.ok(G.signProblem("zz", "ahead", "東西"));
  assert.ok(G.signProblem("1a", "free", "東西"));
  assert.ok(G.signProblem("1a", "ahead", "自己打的字"));
  assert.ok(G.signProblem("1a", "ahead", "推開"), "別的格式的字也不行");
});
T("留言牌：每人最多 10 則，再留一則換掉最舊的", () => {
  const mine = {};
  for (let i = 0; i < G.TRACE.signMax - 1; i++) mine["s" + i] = { room: "1a", at: i };
  assert.deepStrictEqual(J(G.signsToDrop(mine)), [], "還沒滿不用換");
  mine.s9 = { room: "2b", at: 100 };
  mine.old = { room: "1b", at: -5 };
  const drop = J(G.signsToDrop(mine));
  assert.strictEqual(drop.length, 2);
  assert.strictEqual(drop[0].id, "old");
  assert.strictEqual(drop[0].room, "1b");
  assert.strictEqual(drop[1].id, "s0");
});
T("按讚：不能讚自己；一個人一則一次；牌子不見了不行", () => {
  const s = G.newSign({ id: "s", uid: "a", nick: "小明", room: "1a", tpl: "ahead", word: "牠", now: NOW });
  assert.ok(G.likeProblem(s, "a"));
  assert.strictEqual(G.likeProblem(s, "b"), null);
  s.likedBy = { b: true };
  assert.ok(G.likeProblem(s, "b"));
  assert.ok(G.likeProblem(null, "b"));
});
T("領讚的靈感：一天有上限，沒領完的留給明天；存檔讀回來還在；不跟著參觀者換", () => {
  const P = G.newProfile("challenge"); G.ensureDay(P, DATE); P.insp = 0;
  const n = G.TRACE.likeDayMax + 3;
  let r = G.claimLikes(P, n, DATE);
  assert.strictEqual(r.gain, G.TRACE.likeDayMax * G.TRACE.likeInsp);
  assert.strictEqual(r.left, 3);
  assert.strictEqual(P.insp, r.gain);
  r = G.claimLikes(P, 3, DATE);
  assert.strictEqual(r.gain, 0);
  assert.strictEqual(r.left, 3);
  r = G.claimLikes(P, 3, "2026-11-10");
  assert.strictEqual(r.gain, 3 * G.TRACE.likeInsp);
  assert.strictEqual(r.left, 0);
  assert.ok(!G.VISITOR_KEYS.includes("coopLikeDay"));
  const save = G.newSave(); save.profiles.challenge = P;
  assert.strictEqual(G.migrateSave(J(save)).profiles.challenge.coopLikeDay.date, "2026-11-10");
});
T("影子：字從房間的選項拿；房間不存在就沒有；太多留最新的", () => {
  const s = G.newShadow({ nick: "小明", room: "1a", choice: 0, now: NOW });
  assert.strictEqual(s.choice, G.cellarFloor(1).rooms[0].choices[0].label);
  assert.strictEqual(s.floor, 1);
  assert.strictEqual(G.newShadow({ nick: "小明", room: "1a", choice: "亂寫", now: NOW }).choice, null);
  assert.strictEqual(G.newShadow({ nick: "小明", room: "zz", choice: 0, now: NOW }), null);
  const all = {};
  for (let i = 0; i < G.TRACE.shadowKeep + 2; i++) all["x" + i] = { at: i };
  assert.deepStrictEqual(J(G.shadowsToDrop(all)), ["x1", "x0"]);
});
T("幽影：最近才看得到，不算自己，壞掉的不算", () => {
  const key = KEY();
  const all = {
    me: { nick: "我", key, at: NOW },
    a: { nick: "小明", key, at: NOW - 1000 },
    old: { nick: "老人", key, at: NOW - (G.TRACE.wispDays + 1) * 86400000 },
    bad: { nick: "壞", key: "壞掉", at: NOW },
  };
  const list = J(G.recentWisps(all, "me", NOW));
  assert.strictEqual(list.length, 1);
  assert.strictEqual(list[0].id, "a");
  assert.ok(G.okWispKey(key));
  assert.ok(!G.okWispKey("壞掉"));
  assert.ok(!G.okWispKey(null));
});
T("新的地下的場景也有牌子和影子：認不認得由伺服器給 place", () => {
  assert.ok(G.traceSceneId("r-1a")); assert.ok(G.traceSceneId("s-2026-w52-d4")); assert.ok(G.traceSceneId("st-0009"), "庫存的機關房（st-）也能留牌子"); ["1a", "sx-1", "room:x", "r-1a/b", "", null, "r-" + "a".repeat(50)].forEach(x => assert.ok(!G.traceSceneId(x), String(x)));
  assert.ok(G.signProblem("r-1a", "ahead", "東西"), "伺服器不認得就不行"); assert.strictEqual(G.signProblem("r-1a", "ahead", "東西", { title: "舊海報牆", floor: 1 }), null); assert.ok(G.signProblem("r-1a", "ahead", "亂寫", { title: "舊海報牆", floor: 1 }));
  assert.deepStrictEqual(J(G.newShadow({ nick: "小明", room: "r-1a", choice: 1, now: NOW, place: { title: "舊海報牆", floor: 1 } })), { nick: "小明", room: "r-1a", floor: 1, title: "舊海報牆", choice: null, at: NOW });
});
T("每天換的那場：牌子的路徑用去掉週名的編號；存檔記的是有週名的，走過沒有要對得上", () => {
  assert.strictEqual(G.traceRoomKey("2026-W52/s-2026-w52-d4"), "s-2026-w52-d4"); for (const x of ["r-1a", "1a", "s-2026-w52-d4", "", null, undefined, "2026-W52/a/b"]) assert.strictEqual(G.traceRoomKey(x), x === "2026-W52/a/b" ? "a/b" : x); assert.ok(!G.traceSceneId(G.traceRoomKey("2026-W52/a/b")), "拿掉週名還有斜線的：不認得");
  const c = { cleared: { "1a": 2 }, scenes: { "2026-W52/s-2026-w52-d4": { n: 1 }, "r-1b": { n: 2 }, "r-1c": { n: 0 }, "2026-W52/s-x": null } };
  for (const x of ["1a", "r-1b", "s-2026-w52-d4"]) assert.ok(G.traceWalked(c, x), x + " 走過了"); for (const x of ["1b", "r-1c", "s-x", "s-2026-w52-d5", "", null]) assert.ok(!G.traceWalked(c, x), x + " 沒走過"); assert.ok(!G.traceWalked(null, "1a")); assert.ok(!G.traceWalked({}, "1a"));
  // 真的內容：每壹場的編號都做得出牌子的路徑
  const fs = require("fs"), path = require("path"), dir = path.join(__dirname, "..", "..", "content", "weeks"); let n = 0;
  for (const w of fs.readdirSync(dir).filter(x => /^\d{4}-W\d{2}$/.test(x))) for (const f of fs.readdirSync(path.join(dir, w)).filter(x => /^d[1-7]\.json$/.test(x))) { const s = JSON.parse(fs.readFileSync(path.join(dir, w, f), "utf8")).cellarScene; if (!s) continue; n++; assert.ok(G.traceSceneId(G.traceRoomKey(`${w}/${s.id}`)), `${w} ${f}：編號 ${s.id} 留不了牌子（小寫、數字、減號，r-、s-、st- 開頭，40 字內）`); }
  assert.ok(n, "內容裡至少有壹場");
});
T("展廳牆上的探險報告：掛上、換壹張、拿下來，拿下來以後還掛得回去（翊文 12-23）", () => {
  const P = { coopReports: [{ id: "a" }, { id: "b" }], hallReport: "a" }, ids = () => { const r = G.hallReports(P); return [r.rep && r.rep.id, J(r.rest.map(x => x.id))]; };
  assert.deepStrictEqual(ids(), ["a", ["b"]]);
  P.hallReport = "b"; assert.deepStrictEqual(ids(), ["b", ["a"]]);
  P.hallReport = null; assert.deepStrictEqual(ids(), [null, ["a", "b"]]);
  P.hallReport = "沒有這張"; assert.deepStrictEqual(ids(), [null, ["a", "b"]]);
  assert.deepStrictEqual(J(G.hallReports({}).rest), []);
});
T("借一隻（決定 0224）：借得到的是館友七天內帶下去走過的；自己的、太久的、認不得的不列；同一隻只列一次", () => {
  const D = 86400000, k = (c, m = "開心") => G.pepeKey({ 稀有度: "稀有", 心情: m, 顏色: c, 帽子: "皇冠", 姿勢: "站著" }), w = (key, d, nick = "小華") => ({ nick, key, at: NOW - d * D });
  const floors = [null, { wisps: { a: w(k("紅"), 3), me: w(k("綠"), 0), b: w(k("黑"), 8, "小明") } }, { wisps: { a: w(k("紅"), 1), c: { nick: "x", key: 5, at: NOW } } }, { wisps: { a: w(k("藍"), 2) } }, { wisps: { a: w(k("黃"), 0) } }]; // 即時資料庫的數字鍵會變成陣列，第 0 格是空的
  const l = J(G.lendList(floors, "me", NOW));
  assert.deepStrictEqual(l.map(x => [x.id, x.key, x.floor]), [["a", k("黃"), 4], ["a", k("紅"), 2]], "每位館友最多兩隻，新的在前面；同一隻留最近那層");
  assert.deepStrictEqual(J(G.lendList({ 1: { wisps: { a: w(k("紅"), 0), b: w(k("黑"), 5, "小明") } }, 2: { wisps: { a: w(k("藍"), 1) } } }, "me", NOW)).map(x => x.id), ["a", "b", "a"], "先每人一隻，再第二隻：常玩的那位不會佔滿前面");
  assert.deepStrictEqual(J(G.lendList(null, "me", NOW)), []);
  assert.ok(G.lendOk(floors, "a", k("藍"), NOW), "沒列出來的也是真的帶過"); assert.ok(!G.lendOk(floors, "b", k("黑"), NOW), "太久了"); assert.ok(!G.lendOk(floors, "a", k("黑"), NOW)); assert.ok(!G.lendOk(floors, undefined, k("紅"), NOW)); assert.ok(!G.lendOk(null, "a", k("紅"), NOW));
  assert.deepStrictEqual(J(G.lentNews({ b: w(k("紅"), 2), c: w(k("紅"), 0, "小明"), d: w(k("紅"), 9, "小美"), e: w(k("紅"), 31, "太久") }, NOW)).map(x => x.nick), ["小明", "小華", "小美"], "主人三十天內都看得到誰借過");
  const at = Date.parse("2026-12-24T12:00:00+08:00"); assert.strictEqual(G.lendWhen(at - 3600000, at), "今天"); assert.strictEqual(G.lendWhen(at - D, at), "昨天"); assert.strictEqual(G.lendWhen(at - 3 * D, at), "3 天前");
});
console.log(`${pass} passed, ${fail} failed（留下痕跡）`);
process.exit(fail ? 1 : 0);
