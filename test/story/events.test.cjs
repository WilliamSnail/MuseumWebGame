// 限時活動（shared/story/events.js，決定 0041）：node test/story/events.test.cjs（npm test 也會跑）
// 開始、結束的邊界、台灣時間、換日、開始時在活動內就算到走完、不在活動內沒加成、壞資料不丟錯、多 1 趟只在活動內、試煉的加成。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let G = load();
let pass = 0, fail = 0;
const T = (name, fn) => { try { G = load(); G.setRng(G.mulberry32(21)); fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const J = x => JSON.parse(JSON.stringify(x));
// 台灣時間 → 毫秒（台灣 = UTC+8）
const tw = (date, hm, sec = 0, ms = 0) => { const [y, m, d] = date.split("-").map(Number), [h, mi] = hm.split(":").map(Number); return Date.UTC(y, m - 1, d, h - 8, mi, sec, ms); };
const RAW = { id: "double11", kind: "coopBoost", date: "2026-11-11", from: "20:00", to: "22:00", title: "雙 11 的招領箱加班夜", words: "邀館友壹起下去翻箱底。" };
const WEEK = { start: "2026-11-09", events: [RAW, { id: "winter", kind: "trialBoost", date: "2026-11-14", from: "20:00", to: "22:00", title: "冬衣試煉夜", words: "壹個人、壹起都行。" }] };
const list = () => G.eventsFromWeeks({ "2026-W46": J(WEEK) });
const first = () => list()[0];

// ---------- 一起下去：看出發，不看走完（翊文 12-24） ----------
T("活動 20:00～23:30：裡面出發就有送，外面出發就沒有；隔天才補算也照出發算；編號壞掉當作沒有活動", () => {
  const ev = G.eventsFromWeeks({ "2026-W46": { start: "2026-11-09", events: [Object.assign({}, RAW, { to: "23:30" })] } }), D = "2026-11-11", B = G.NUM.events.coopBoost;
  const F1 = Object.values(G.SCENE_FLOORS)[1] || Object.values(G.SCENE_FLOORS)[0];
  const gift = (id, day = D) => { const P = G.newProfile("challenge"), g = G.crateSettle(P, F1, { id, over: "win", how: "calm", players: 3, crew: ["乙", "丙"], used: [], found: [], marks: [] }, { day, when: "base", boost: G.eventRunOf(G.eventLive(ev, "coopBoost", G.bpRunAt(id))) }), m = g.insp.find(x => x.why === "mate"); assert.strictEqual(m && m.n, 2 * G.NUM.cellarPay.mate, "平常「有人壹起」那份不變"); return g.gift && g.gift.chips; };
  const at = (d, hm) => G.bpRunId("p1", tw(d, hm));
  assert.strictEqual(gift(at(D, "23:20")), B.chips, "23:20 出發，23:35 才走完：有");
  assert.strictEqual(gift(at(D, "19:50")), null, "19:50 出發，20:10 走完：沒有");
  assert.strictEqual(gift(at(D, "23:20"), "2026-11-12"), B.chips, "斷線，隔天才補算：有");
  assert.strictEqual(gift(at(D, "23:30")), null, "23:30 整出發：沒有");
  for (const bad of ["", "p1", "p1:", "p1:abc", "p1:123", undefined, null, 5, {}]) assert.strictEqual(G.bpRunAt(bad), null, String(bad)); assert.strictEqual(gift("壞掉的"), null);
});
T("編號、查活動的時間，兩邊都用同一支（改了格式才不會查不到）", () => {
  const read = f => require("fs").readFileSync(require("path").join(__dirname, "..", "..", f), "utf8");
  assert.ok(/bpRunId\(pid, t\)/.test(read("functions/coop/board.js"))); const ui = read("web/src/rooms/cellar/crate_ui.js"), srv = read("functions/coop/gift.js");
  assert.ok(/tonight\(String\(id\)\)/.test(ui) && /runEvent\(start, \["coopBoost"\]\)/.test(ui), "壹起下去"); assert.ok(/runEvent\(id \|\| nowMs\(\), \["trialBoost"\]\)/.test(ui), "兩個人的試煉也看出發"); assert.ok(/bpEvent\([^;]*\["coopBoost"\]\)/.test(srv), "伺服器給籌碼也看出發");
  for (const x of [ui, srv]) assert.ok(!/liveEvent\(|eventLive\(/.test(x), "地下這兩支不自己查時間，都問 bpEvent"); assert.strictEqual(G.bpRunAt(G.bpRunId("-Oab_c:1", 1798000000000)), 1798000000000);
});

T("這場算不算活動（bpEvent）：編號和進場時間都問得到，看出發；不是那種活動、不知道幾點就沒有", () => {
  const D = "2026-11-11", ev = G.eventsFromWeeks({ "2026-W46": { start: "2026-11-09", events: [Object.assign({}, RAW, { to: "23:30" })] } }), on = tw(D, "23:20"), off = tw(D, "23:30"), id = t => G.bpRunId("p1", t), ask = (x, k = ["coopBoost"]) => { const e = G.bpEvent(ev, x, k); return e && e.kind; };
  assert.strictEqual(ask(id(on)), "coopBoost"); assert.strictEqual(ask(on), "coopBoost", "自己下去的給時間"); assert.strictEqual(ask(id(off)), null); assert.strictEqual(ask(off), null);
  assert.strictEqual(ask(on, ["cellarChips"]), null, "別種活動不算"); assert.strictEqual(ask(on, ["cellarChips", "coopBoost"]), "coopBoost", "可以問好幾種"); assert.strictEqual(ask(on, []), null);
  for (const bad of ["", "亂寫", "p1:123", null, undefined, 0, NaN]) assert.strictEqual(ask(bad), null, String(bad));
});

// ---------- 時間 ----------
T("台灣時間換成毫秒：20:00 ＝ UTC 12:00；壞的格式回傳 null", () => {
  assert.strictEqual(G.eventAt("2026-11-11", "20:00"), Date.UTC(2026, 10, 11, 12, 0));
  assert.strictEqual(G.eventAt("2026-11-11", "05:00"), Date.UTC(2026, 10, 10, 21, 0));
  ["25:00", "7:00", "20:60", "", null, 20].forEach(x => assert.strictEqual(G.eventAt("2026-11-11", x), null));
  ["2026-13-01", "2026-02-30", "11/11", "", null].forEach(d => assert.strictEqual(G.eventAt(d, "20:00"), null));
});
T("邊界：20:00 整開始、21:59:59 還在、22:00 整結束、差 1 毫秒也對", () => {
  const ev = first();
  assert.strictEqual(G.eventPhase(ev, tw("2026-11-11", "19:59", 59, 999)), "before");
  assert.strictEqual(G.eventPhase(ev, tw("2026-11-11", "20:00")), "live");
  assert.strictEqual(G.eventPhase(ev, tw("2026-11-11", "21:59", 59, 999)), "live");
  assert.strictEqual(G.eventPhase(ev, tw("2026-11-11", "22:00")), "over");
  assert.strictEqual(G.eventLive(list(), "coopBoost", tw("2026-11-11", "20:00")).local, "double11");
  assert.strictEqual(G.eventLive(list(), "coopBoost", tw("2026-11-11", "21:59", 59)).local, "double11");
  assert.strictEqual(G.eventLive(list(), "coopBoost", tw("2026-11-11", "22:00")), null);
  assert.strictEqual(G.eventLive(list(), "coopBoost", tw("2026-11-11", "19:59", 59)), null);
});
T("種類不同不會混：合作的活動時間試煉看不到", () => {
  const t = tw("2026-11-11", "21:00");
  assert.ok(G.eventLive(list(), "coopBoost", t));
  assert.strictEqual(G.eventLive(list(), "trialBoost", t), null);
  assert.ok(G.eventLive(list(), "trialBoost", tw("2026-11-14", "20:30")));
});
T("不在活動內：別的日子、同一天的別的時間都沒有", () => {
  [tw("2026-11-10", "21:00"), tw("2026-11-12", "21:00"), tw("2026-11-11", "12:00"), tw("2026-11-11", "23:30")].forEach(t => assert.strictEqual(G.eventLive(list(), "coopBoost", t), null));
});
T("電腦的時區不影響：用 UTC 算（日期用台灣的日曆）", () => {
  const old = process.env.TZ;
  try { process.env.TZ = "America/Los_Angeles"; const ev = first(); assert.strictEqual(ev.start, Date.UTC(2026, 10, 11, 12, 0)); assert.strictEqual(ev.end, Date.UTC(2026, 10, 11, 14, 0)); }
  finally { if (old === undefined) delete process.env.TZ; else process.env.TZ = old; }
});

// ---------- 大廳那一條 ----------
T("大廳：05:00 換日之後「今晚」出現；沒開始寫幾點，進行中倒數，結束就消失", () => {
  const L = list();
  assert.deepStrictEqual(J(G.eventBars(L, tw("2026-11-11", "04:59", 59))), [], "還是前一天（05:00 換日）");
  const soon = G.eventBars(L, tw("2026-11-11", "05:00"));
  assert.strictEqual(soon.length, 1);
  assert.strictEqual(soon[0].phase, "soon");
  assert.strictEqual(G.eventBarText(soon[0]), "今晚 20:00～22:00：雙 11 的招領箱加班夜");
  const live = G.eventBars(L, tw("2026-11-11", "20:00"));
  assert.strictEqual(live[0].phase, "live");
  assert.strictEqual(live[0].left, 2 * 3600000);
  assert.strictEqual(G.eventBarText(live[0]), "限時活動進行中：雙 11 的招領箱加班夜（還剩 2 小時 0 分）");
  assert.ok(/還剩 0 分 01 秒/.test(G.eventBarText(G.eventBars(L, tw("2026-11-11", "21:59", 59))[0])));
  assert.deepStrictEqual(J(G.eventBars(L, tw("2026-11-11", "22:00"))), []);
  assert.deepStrictEqual(J(G.eventBars(L, tw("2026-11-12", "00:30"))), [], "過了午夜也沒有");
});
T("大廳：前一天看不到（不提早預告）；下午的活動寫「今天」；壞的時間不丟錯", () => {
  assert.deepStrictEqual(J(G.eventBars(list(), tw("2026-11-10", "20:00"))), []);
  const L = G.eventsFromWeeks({ "2026-W46": { start: "2026-11-09", events: [{ id: "pm", kind: "trialBoost", date: "2026-11-14", from: "14:00", to: "16:00", title: "下午場", words: "壹起。" }] } });
  assert.strictEqual(G.eventBarText(G.eventBars(L, tw("2026-11-14", "09:00"))[0]), "今天 14:00～16:00：下午場");
  [NaN, undefined, null, "x"].forEach(t => assert.deepStrictEqual(J(G.eventBars(list(), t)), []));
  assert.deepStrictEqual(J(G.eventBars(null, 5)), []);
});

// ---------- 壞資料 ----------
T("壞資料不丟錯：丟掉壞的，留下好的", () => {
  const bad = [null, 5, "x", [], {}, { id: "a" }, Object.assign({}, RAW, { id: "k", kind: "nope" }), Object.assign({}, RAW, { id: "d", date: "2026-11-20" }),
    Object.assign({}, RAW, { id: "t1", from: "22:00", to: "20:00" }), Object.assign({}, RAW, { id: "t2", from: "04:00", to: "06:00" }), Object.assign({}, RAW, { id: "t3", from: "20:00", to: "20:10" }),
    Object.assign({}, RAW, { id: "t4", from: "06:00", to: "23:00" }), Object.assign({}, RAW, { id: "x", title: "" }), Object.assign({}, RAW, { id: "y", words: 5 }), Object.assign({}, RAW, { id: "z".repeat(40) }),
    Object.assign({}, RAW, { id: "long", title: "這個名字太長了太長了太長了太長了太長了" })];
  const out = G.cleanEvents(bad.concat([RAW]), "2026-11-09", "2026-W46");
  assert.deepStrictEqual(J(out.map(e => e.local)), ["double11"]);
  [undefined, null, 5, "x", {}, true].forEach(x => assert.deepStrictEqual(J(G.cleanEvents(x, "2026-11-09", "w")), []));
  [undefined, null, 5, "x", [], { a: 1 }, { a: { start: 5, events: [RAW] } }, { a: { start: "2026-11-09", events: "x" } }].forEach(x => assert.deepStrictEqual(J(G.eventsFromWeeks(x)), []));
});
T("同一個 id 只留第一個；一週最多 NUM.events.perWeek 場；不同週的 id 可以一樣", () => {
  const dup = G.cleanEvents([RAW, Object.assign({}, RAW, { from: "10:00", to: "11:00" })], "2026-11-09", "2026-W46");
  assert.strictEqual(dup.length, 1);
  const many = Array.from({ length: 6 }, (_, i) => Object.assign({}, RAW, { id: "e" + i, from: `${10 + i}:00`, to: `${10 + i}:30` }));
  assert.strictEqual(G.cleanEvents(many, "2026-11-09", "2026-W46").length, G.NUM.events.perWeek);
  const two = G.eventsFromWeeks({ "2026-W46": { start: "2026-11-09", events: [RAW] }, "2026-W47": { start: "2026-11-16", events: [Object.assign({}, RAW, { date: "2026-11-18" })] } });
  assert.deepStrictEqual(J(two.map(e => e.id)), ["2026-W46/double11", "2026-W47/double11"]);
});
T("eventProblems 說得出哪裡不對", () => {
  const p = (o, re) => assert.ok(G.eventProblems(Object.assign({}, RAW, o), "2026-11-09").some(x => re.test(x)), JSON.stringify(o));
  p({ kind: "x" }, /kind/); p({ date: "2026-11-16" }, /這週之內/); p({ from: "25:00" }, /from/); p({ to: "9" }, /to/);
  p({ from: "04:30", to: "06:00" }, /早於 05:00/); p({ to: "19:00" }, /晚於 from/); p({ to: "20:10" }, /太短/); p({ from: "06:00" }, /太長/);
  assert.deepStrictEqual(J(G.eventProblems(RAW, "2026-11-09")), []);
  assert.deepStrictEqual(J(G.eventProblems(RAW)), []);
});

// ---------- 數字 ----------
T("eventScale：沒有活動原樣；×1.5 小數用亂數進位；整數不擲骰；不會變少", () => {
  assert.strictEqual(G.eventScale(null, 7), 7);
  assert.strictEqual(G.eventScale({ mult: 1.5 }, 0), 0);
  assert.strictEqual(G.eventScale({ mult: 0.5 }, 4), 4);
  assert.strictEqual(G.eventScale({ mult: 1.5 }, 8), 12);
  G.setRng(() => 0.1); assert.strictEqual(G.eventScale({ mult: 1.5 }, 1), 2);
  G.setRng(() => 0.9); assert.strictEqual(G.eventScale({ mult: 1.5 }, 1), 1);
  let calls = 0; G.setRng(() => { calls++; return 0.5; }); G.eventScale({ mult: 1.5 }, 8); G.eventScale(null, 3);
  assert.strictEqual(calls, 0, "整數、沒有活動都不擲骰");
  G.setRng(G.mulberry32(3)); let sum = 0; for (let i = 0; i < 4000; i++) sum += G.eventScale({ mult: 1.5 }, 1);
  assert.ok(Math.abs(sum / 4000 - 1.5) < 0.05, "平均 1.5：" + sum / 4000);
  assert.ok(G.eventScale({ mult: 99 }, 10) <= 50, "倍率有上限");
});
T("eventRunOf／eventRunFix：記下來的樣子；壞的變 null；以前記的「多 1 趟」（extra）讀得進來", () => {
  const r = G.eventRunOf(first());
  assert.deepStrictEqual(J(r), { id: "2026-W46/double11", kind: "coopBoost", title: "雙 11 的招領箱加班夜", mult: 1, extra: 0, until: first().end });
  assert.deepStrictEqual(J(G.eventRunFix(J(r))), J(r));
  [null, 5, "x", [], {}, { kind: "zzz" }].forEach(x => assert.strictEqual(G.eventRunFix(x), null));
  assert.strictEqual(G.eventRunOf(null), null);
  assert.strictEqual(G.eventRunFix({ kind: "coopBoost", mult: "abc", extra: 9 }).extra, 1);
});

// ---------- 一個館友 ----------
const DATE = "2026-11-11", NOW = tw(DATE, "21:30");
const BASE = { 稀有度: "普通", 心情: "開心", 顏色: "紅", 帽子: "沒有", 姿勢: "站著" };
function person(turns = 0) {
  const P = G.newProfile("challenge"); G.ensureDay(P, DATE);
  P.tutorialDone = true; P.insp = 100; P.sanity = 60; G.assignJob(P, "detective");
  G.SKILLS.forEach(s => { P.skills[s] = 20; });
  P.day.quirkGiven = true;
  if (turns) P.coopDay = { date: DATE, n: turns };
  return P;
}
const mk = (P, o = {}) => G.finishMake(P, Object.assign({}, BASE, o), { natural: 50 }).key;
// ---------- 試煉 ----------
function trialP() {
  const P = person(); P.cellar.best = 1;
  P.skills.偵查 = 20;
  for (let i = 0; i < 4; i++) mk(P, { 顏色: ["紅", "綠", "黃", "藍"][i] });
  return P;
}
const TB = { kind: "trialBoost", mult: 1.5, extra: 0, id: "x", title: "t", until: 0 };
T("試煉：走進去那一刻在活動內，過關的成長 ×1.5；沒有活動照舊；活動記在這一間裡", () => {
  const grow = (boost, seed) => {
    const P = trialP(); G.setRng(G.mulberry32(seed));
    const keys = Object.keys(P.pepes).slice(0, 3);
    const s = G.startTrial(P, "t:look", keys, DATE, boost);
    assert.ok(s.ok, s.reason);
    assert.strictEqual(!!P.cellar.run.extra.boost, !!(boost && boost.kind === "trialBoost"));
    return G.trialWin(P, G.currentRoom(P), DATE);
  };
  let boosted = 0, plain = 0;
  for (let seed = 1; seed <= 30; seed++) {
    const a = grow(null, seed), b = grow(TB, seed);
    assert.ok(a && b);
    plain += a.after - a.before; boosted += b.after - b.before;
    assert.ok(b.after - b.before >= a.after - a.before, "活動不會變少");
  }
  assert.ok(boosted > plain * 1.25, `活動中比較多：${boosted} vs ${plain}`);
  assert.strictEqual(grow({ kind: "coopBoost", mult: 1.5 }, 1).boost, null, "別種活動不影響試煉");
});
T("試煉：一週還是只拿一次（活動不多給次數）", () => {
  const P = trialP();
  const keys = Object.keys(P.pepes).slice(0, 3);
  assert.ok(G.startTrial(P, "t:look", keys, DATE, TB).ok);
  assert.ok(G.trialWin(P, G.currentRoom(P), DATE));
  assert.strictEqual(G.trialWin(P, G.currentRoom(P), DATE), null, "同一週第二次不給成長");
  assert.strictEqual(G.trialState(P, "t:look", DATE).state, "done");
});

// ---------- Functions 拿得到同一份 ----------
// tools/release/copy_shared.cjs 把 content/weeks/*/week.json 的 events 打包成 functions/shared/events_data.js；Functions 用同一份規則（shared/story/events.js）算
T("那晚開箱子多什麼：兩種地下的活動都寫，別種不寫；數字讀設定；大廳和 Discord 用的是同一句", () => {
  const C = G.NUM.cellarParcel;
  for (const kind of C.events) { const t = G.eventEffect({ kind }); assert.ok(t.includes(`多 ${C.eventCloth} 塊帽布`) && t.includes("布包多壹倍"), t); assert.ok(!/。$/.test(t), "句點由叫的人加：" + t); }
  for (const kind of ["trialBoost", "casinoBoost"]) assert.ok(!G.eventEffect({ kind }).includes("布包"), kind);
  assert.strictEqual(G.eventEffect(null), "");
  // 大廳那條短的：數字跟長的壹樣，24 個字以內才放得下（1366 寬的電腦只有 269 點）
  for (const kind of C.events) { const t = G.eventShort({ kind }); assert.ok(t.includes(`帽布 +${C.eventCloth}`) && t.includes("布包多壹倍") && t.length <= 24, t + t.length); }
  assert.strictEqual(G.eventShort({ kind: "trialBoost" }), G.eventEffect({ kind: "trialBoost" }));
});

T("開跑通知（決定 0045）：進行中才跳、跳過的不再跳、快結束不跳、壞的時間不跳", () => {
  const G = load();
  const list = G.cleanEvents([{ id: "a", kind: "coopBoost", date: "2026-11-11", from: "20:00", to: "22:00", title: "加班夜", words: "字" }], "2026-11-09", "W");
  const at = hm => G.eventAt("2026-11-11", hm), id = list[0].id;
  assert.strictEqual(G.eventsToNotify(list, at("19:59"), []).length, 0, "還沒開始");
  assert.strictEqual(G.eventsToNotify(list, at("20:00"), []).length, 1, "剛開始");
  assert.strictEqual(G.eventsToNotify(list, at("21:00"), []).length, 1, "活動中才打開遊戲");
  assert.strictEqual(G.eventsToNotify(list, at("20:00"), [id]).length, 0, "跳過了");
  assert.strictEqual(G.eventsToNotify(list, at("21:55"), []).length, 1, "還剩 5 分鐘");
  assert.strictEqual(G.eventsToNotify(list, at("21:56"), []).length, 0, "快結束了");
  assert.strictEqual(G.eventsToNotify(list, at("22:00"), []).length, 0, "結束了");
  assert.strictEqual(G.eventsToNotify(list, NaN, []).length, 0);
  assert.strictEqual(G.eventsToNotify(list, at("20:00"), null).length, 1, "沒有紀錄");
  assert.strictEqual(G.eventsToNotify(null, at("20:00"), []).length, 0);
  const text = G.eventNoticeText(list[0]);
  assert.ok(text.includes("加班夜") && text.includes(G.coopBoostText()), text);
});

(async () => {
  try {
    const packed = require("../tmp_dir.cjs").copyShared();
    const url = require("url").pathToFileURL(require("path").join(packed, "events_data.js")).href;
    const { EVENT_WEEKS } = await import(url);
    const real = require("../../content/weeks/2026-W46/week.json");
    assert.ok(EVENT_WEEKS["2026-W46"], "W46 的活動要打包進去");
    assert.deepStrictEqual(EVENT_WEEKS["2026-W46"].events, real.events);
    assert.ok(!Object.keys(EVENT_WEEKS).some(k => !/^\d{4}-W\d{2}$/.test(k)), "備用週不打包");
    const L = G.eventsFromWeeks(EVENT_WEEKS);
    assert.strictEqual(G.eventLive(L, "coopBoost", tw("2026-11-11", "20:00")).local, "double11", "Functions 看得到 11/11 的活動");
    assert.strictEqual(G.eventLive(L, "coopBoost", tw("2026-11-11", "22:00")), null);
    assert.strictEqual(G.eventLive(L, "trialBoost", tw("2026-11-14", "21:00")).local, "winter-trial");
    pass++;
  } catch (e) { fail++; console.log("FAIL Functions 拿得到同一份活動", e.stack); }
  console.log(`限時活動 ${pass} 項過，${fail} 項沒過`);
  process.exit(fail ? 1 : 0);
})();
T("固定時段（11-27，翊文：「以後限時活動可以改成8點到11:30」）：since 那天起只准 20:00～23:30；之前的照舊", () => {
  const W = G.NUM.events.window; assert.strictEqual(W.from, "20:00"); assert.strictEqual(W.to, "23:30");
  const ev = o => Object.assign({}, RAW, { date: "2026-11-30" }, o);
  assert.strictEqual(G.eventProblems(ev({ from: "20:00", to: "23:30" })).length, 0);
  assert.ok(G.eventProblems(ev({ from: "20:00", to: "22:00" })).some(x => /固定/.test(x)));
  assert.ok(G.eventProblems(ev({ from: "14:00", to: "16:00" })).some(x => /固定/.test(x)));
  assert.ok(!G.eventProblems(Object.assign({}, RAW, { date: "2026-11-11", from: "20:00", to: "22:00" })).some(x => /固定/.test(x)), "since 以前的不擋");
});
