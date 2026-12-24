// 寶箱箱底的布包（shared/cellar/parcel.js）、怪箱子和活動的帽布：不會多骰、不會多拿、不會漏掉。數字讀 NUM
const assert = require("assert");
const G = require("../load_shared.cjs").load(), C = G.NUM.cellarParcel, JS = x => JSON.parse(JSON.stringify(x)), F = G.SCENE_FLOORS;
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 3).join("\n    ")); } };
const [[A1], G2, [LATE], G4] = C.order, ALL = C.order.flat();
const MON = "2027-01-04", day = n => G.addDays(MON, n), P0 = free => { const P = G.newProfile(free ? "free" : "challenge"); G.ensureDay(P, MON); P.sanity = 60; P.insp = 10; return P; };
const see = (P, d, o = {}) => G.parcelSee(P, Object.assign({ day: d, floor: 1, who: "我" }, o)), take = (P, d, who = "我") => G.parcelTake(P, { day: d, who }), cloth = P => +G.storyState(P).bag[G.treatMat()] || 0;
const own = P => ALL.filter(k => G.parcelHas(P, k)), rate = (n, f) => { let x = 0; for (let i = 0; i < n; i++) if (f(i)) x++; return x / n * 100; };
const near = (a, b, d, m) => assert.ok(Math.abs(a - b) < d, `${m || ""} 要 ${b}，量到 ${a.toFixed(1)}`);
const sceneOn = d => { const f = Object.values(F)[0]; return Object.assign({}, f, { put: f.put.filter(p => p.id !== "chest").concat({ id: "chest", look: "寶箱", at: [0, 0], chest: d }) }); };
let no = 0; const go = (P, d, r = {}, o = {}) => G.crateSettle(P, sceneOn(o.box || d), Object.assign({ id: "r" + ++no, over: "win", how: "push", settled: true, san0: 60, san: 60, hurt: [], marks: [], used: [], players: 1, crew: [], chest: "bad" }, r), Object.assign({ day: d, when: "base", who: "我" }, o));
const hold = (P, d, ev) => { P.cellar.box = Object.assign({ dry: 0, day: d, wk: d, got: d, parcel: { day: d } }, P.cellar.box); if (ev) P.cellar.box.parcel.ev = ev; return P; };

T("九樣都真的在遊戲裡、還沒拿過就拿得到（名字、說明、圖那邊各有自己的測試）", () => { assert.strictEqual(ALL.length, 9); ALL.forEach(id => { const d = G.LIMITED_ITEMS.find(x => x.id === id); assert.ok(d ? !d.soon && d.from === "chest" : G.isFind(id) && G.BD_TEXT.finds[id].length === 2, id); }); assert.strictEqual(G.LIMITED_ITEMS.filter(x => x.from === "chest").length + G.FIND_KINDS.length, 9, "布包給的就是全部"); });
T("機率照樓層；這週第壹天三倍、活動兩倍，取大的不相乘", () => {
  const seen = P => { P.cellar.box = { dry: 0, day: day(1), wk: day(0), got: day(-9) }; return P; };
  C.odds.forEach((p, i) => { near(rate(4000, n => G.parcelSee(seen(P0()), { day: day(2), floor: i + 1, who: "u" + n }).found), p, 2.5, "平常 B" + (i + 1)); near(rate(4000, n => G.parcelSee(seen(P0()), { day: day(2), floor: i + 1, who: "u" + n, ev: "e" }).found), p * C.event, 3, "活動 B" + (i + 1)); });
  assert.strictEqual(G.parcelOdds(P0(), day(0), 5), C.odds[4] * C.week / 100); assert.strictEqual(G.parcelOdds(P0(), day(0), 5, "e"), C.odds[4] * Math.max(C.week, C.event) / 100, "不相乘");
  assert.strictEqual(G.parcelOdds(P0(), day(0), 99), G.parcelOdds(P0(), day(0), 5), "超過 B5 照 B5");
});
T("壹天只有壹個骰子：關掉重進、換隊長、開幾次都壹樣；往下走才會變好", () => {
  for (let i = 0; i < 300; i++) { const a = P0(), b = P0(), w = "u" + i, x = see(a, day(0), { who: w }).found; for (let j = 0; j < 4; j++) if (!x) assert.ok(!see(a, day(0), { who: w }).found); assert.strictEqual(see(b, day(0), { who: w }).found, x); assert.strictEqual(a.cellar.box.day, day(0)); assert.strictEqual(a.cellar.box.dry, x ? 0 : 1, "開幾次都算壹個開箱日"); if (x) assert.ok(see(P0(), day(0), { who: w, floor: 5 }).found, "B1 有，B5 壹定有"); }
  assert.ok(rate(300, i => { const P = P0(); return !see(P, day(0), { who: "u" + i }).found && see(P, day(0), { who: "u" + i, floor: 5 }).found; }) > 10, "同壹天 B1 沒有、下到 B5 有");
});
T("保底：第壹個最多第 4 個開箱日，之後最多每 7 個；滿的那天箱子透光", () => {
  for (let i = 0; i < 400; i++) { const P = P0(); let dry = 0, first = true; for (let d = 0; d < 60; d++) { const glow = G.parcelGlow(P, day(d)), r = see(P, day(d), { who: "u" + i }); dry++; assert.ok(!glow || r.found, "透光就壹定有"); const max = first ? C.first : C.again; assert.strictEqual(glow, dry === max); assert.ok(dry <= max); if (r.found) { dry = 0; first = false; assert.ok(!G.parcelGlow(P, day(d))); take(P, day(d), "u" + i); } } }
});
T("沒開箱的日子不算；沒過也算開箱日", () => {
  const P = P0(); P.cellar.box = { dry: 2, day: day(0), wk: day(0), got: day(-9) }; const g = go(P, day(1), { over: "lose", settled: false, chest: null }); assert.strictEqual(P.cellar.box.dry, 2); assert.ok(!g.held);
  let k = 0; while (see(P0(), day(3), { who: "u" + k }).found || see(Object.assign(P0(), {}), day(3), { who: "u" + k, floor: 5 }).found) k++;
  go(P, day(3), { over: "lose", settled: false }, { who: "u" + k }); assert.strictEqual(P.cellar.box.dry, 3); assert.strictEqual(P.cellar.box.day, day(3));
});
T("這週第壹次開箱那壹整天都是三倍；換週重來（星期壹起）", () => {
  const P = P0(), o = d => Math.round(G.parcelOdds(P, d, 1) * 100), base = C.odds[0]; P.cellar.box = { dry: 0, got: day(-20), day: day(-20), wk: day(-20) }; const no = d => { let i = 0; while (see(JS(P), d, { who: "n" + i, floor: 1 }).found) i++; see(P, d, { who: "n" + i }); };
  assert.strictEqual(o(day(2)), base * C.week); no(day(2)); assert.strictEqual(o(day(2)), base * C.week, "同壹天還是三倍"); assert.strictEqual(o(day(3)), base, "第二天就沒了"); assert.strictEqual(o(day(6)), base, "星期日還是同壹週"); assert.strictEqual(o(day(7)), base * C.week, "星期壹換週");
});
T("沒過先收著，手上有壹個就不會再找到；過了就拆，不用再開箱", () => {
  const P = hold(P0(), day(0)), g = go(P, day(0), { over: "lose", settled: false }); assert.ok(g.held && !g.parcel); assert.ok(G.crateGot(g).some(x => x.t === G.BD_TEXT.parcel.keep));
  for (let d = 1; d < 20; d++) assert.ok(!see(P, day(d), { floor: 5 }).found, "手上有壹個"); const h = go(P, day(20), { chest: null }); assert.strictEqual(h.parcel.id, A1); assert.ok(!h.held && G.parcelHas(P, A1)); assert.strictEqual(P.cellar.finds[A1], day(20));
});
T("壹天只拆壹個；同壹場結算兩次不會多", () => {
  const P = hold(P0(), day(0)), a = go(P, day(1), { chest: null, id: "同" }); assert.ok(a.parcel); hold(P, day(1)); assert.ok(!go(P, day(1), { chest: null }).parcel, "今天拆過了"); const again = go(P, day(1), { id: "同" }); assert.ok(again.dup && !again.parcel); assert.ok(G.parcelHeld(P)); assert.ok(go(P, day(2), { chest: null }).parcel, "隔天就能拆");
});
T("今天的場景、試煉、劇情的房間不拆；自由模式什麼都沒有", () => {
  for (const o of [{ when: "today" }, { trial: true }]) { const P = hold(P0(), day(0)); assert.ok(!go(P, day(1), { chest: null }, o).parcel); assert.ok(G.parcelHeld(P)); }
  const Q = P0(true); assert.deepStrictEqual(JS(see(Q, day(0), { floor: 5 })), { found: false, held: false }); assert.strictEqual(Q.cellar.box, undefined); assert.ok(!G.parcelGlow(Q, day(0)));
});
T("走完再逛才開到：當場拆，跟結算合起來還是壹天壹個", () => {
  for (const had of [false, true]) { const P = P0(); P.cellar.box = { dry: C.again - 1, day: day(0), wk: day(0), got: day(-9) }; if (had) P.cellar.box.open = day(1);
    const g = go(P, day(1), { chest: null, id: "逛" + had }), r = { san0: 60, san: 60, chest: "odd" }, o = { day: day(1), sc: sceneOn(day(1)), who: "我", when: "base" }; assert.ok(!g.parcel); assert.ok(G.crateMore(P, g, r, o)); assert.strictEqual(!!g.parcel, !had); assert.strictEqual(!!g.extra.parcel, !had); assert.strictEqual(!!G.parcelHeld(P), had);
    const b = JS([P.cellar.box, G.storyState(P).bag]); assert.ok(!G.crateMore(P, g, r, o), "再看壹次沒有新的"); assert.deepStrictEqual(JS([P.cellar.box, G.storyState(P).bag]), b); }
});
T("怪箱子的帽布壹天壹塊，過了才給；別種箱子沒有", () => {
  const P = P0(); P.cellar.box = { dry: 0, got: day(0), day: day(1), wk: day(0) }; go(P, day(1), { over: "lose", settled: false, chest: "odd" }); const n0 = cloth(P); const g = go(P, day(1), { chest: "odd" }), row = g.mats.filter(x => x.why === "odd"); assert.strictEqual(row.length, 1); assert.strictEqual(row[0].n, C.oddCloth); const n1 = cloth(P); assert.ok(n1 - n0 >= C.oddCloth); go(P, day(1), { chest: "odd" }); assert.strictEqual(cloth(P), n1, "同壹天第二次沒有");
  for (const c of ["good", "bad", null]) assert.ok(!go(P0(), day(1), { chest: c }).mats.some(x => x.why === "odd"));
});
T("活動的帽布壹場活動壹次，哪種箱子都有；沒開箱沒有；自己下去的，活動要是今天的", () => {
  const ev = d => ({ id: "w/" + d, date: d }), n = (P, d, r, e) => go(P, d, r, { ev: e }).mats.filter(x => x.why === "event").reduce((a, x) => a + x.n, 0);
  for (const c of ["good", "odd", "bad"]) { const P = P0(); assert.strictEqual(n(P, day(1), { chest: c }, ev(day(1))), C.eventCloth); assert.strictEqual(n(P, day(1), { chest: c }, ev(day(1))), 0, "第二次沒有"); assert.strictEqual(n(P, day(8), { chest: c }, ev(day(8))), C.eventCloth, "下壹場又有"); }
  assert.strictEqual(n(P0(), day(1), { chest: null }, ev(day(1))), 0); assert.strictEqual(n(P0(), day(1), {}, null), 0); assert.strictEqual(n(P0(), day(2), {}, ev(day(1))), 0, "網頁記的昨天的活動不給"); assert.strictEqual(n(P0(), day(2), {}, Object.assign(ev(day(1)), { sure: true })), C.eventCloth, "壹起下去的看伺服器的時間，隔天補算也有"); assert.strictEqual(n(P0(), day(1), { over: "lose", settled: false }, ev(day(1))), 0, "沒過沒有");
});
T("活動 23:30 結束：23:20 出發、23:40 走完算；23:30 出發不算", () => {
  const list = G.eventsFromWeeks({ "2027-W01": { start: MON, events: [{ id: "chips", kind: "cellarChips", date: day(1), from: "20:00", to: "23:30", title: "撿籌碼的晚上", words: "下去看看。" }] } }), at = hm => Date.parse(day(1) + "T" + hm + ":00+08:00"); const e = G.bpEvent(list, at("23:20"), C.events); assert.ok(e && e.date === day(1), "找得到活動"); assert.strictEqual(G.bpEvent(list, at("23:30"), C.events), null);
  assert.strictEqual(go(P0(), day(1), {}, { ev: e }).mats.filter(x => x.why === "event").length, 1);
});
T("手上那個還沒拆的，結果卡說的每壹句都是真的：沒過先收著、今天拆過了明天、今天的場景要到直接探索那場", () => {
  const W = G.BD_TEXT.parcel, said = g => G.crateGot(g).filter(x => [W.keep, W.next, W.walk].includes(x.t)).map(x => x.t).join();
  assert.strictEqual(said(go(hold(P0(), day(0)), day(1), { chest: null, over: "lose", settled: false })), W.keep); const P = hold(P0(), day(0)); assert.strictEqual(said(go(P, day(1), { chest: null }, { when: "today" })), W.walk, "走贏今天的場景：不能說又找到、也不能說明天");
  assert.strictEqual(said(go(P, day(1), { chest: null })), "", "拆掉了就不說"); hold(P, day(1)); assert.strictEqual(said(go(P, day(1), { chest: null })), W.next); assert.strictEqual(said(go(P, day(1), { chest: null }, { when: "today" })), W.next); assert.strictEqual(said(go(P0(), day(1), { chest: null })), "", "手上沒有就不說");
});
T("活動那晚開了箱沒過：說帽布還在箱子裡；過了、平常、拿過了都不說。活動多給的排最前面", () => {
  const ev = { id: "w/1", date: day(1), sure: true }, T1 = G.BD_TEXT.got, miss = g => G.crateGot(g).filter(x => x.t === T1.missed).length, no = { over: "lose", settled: false }; const P = P0();
  assert.strictEqual(miss(go(P, day(1), no, { ev })), 1); assert.strictEqual(miss(go(P, day(1), no)), 0, "平常"); assert.strictEqual(miss(go(P, day(1), Object.assign({ chest: null }, no), { ev })), 0, "沒開箱"); assert.ok(!G.parcelPaid(P, ev));
  const g = go(P, day(1), {}, { ev }), l = G.crateGot(g); assert.strictEqual(miss(g), 0); assert.strictEqual(l[0].tag, T1.tag); assert.ok(G.parcelPaid(P, ev)); assert.strictEqual(miss(go(P, day(1), no, { ev })), 0, "拿過了");
});
T("怪箱子的帽布：沒過要說還在箱子裡（不貼活動牌）；今天拿過就不說；入口那句照手上的狀況寫", () => {
  const T1 = G.BD_TEXT.got, no = { over: "lose", settled: false }, row = g => G.crateGot(g).find(x => x.t === T1.missed), P = P0(); const m = row(go(P, day(1), Object.assign({}, no, { chest: "odd" }))); assert.ok(m && !m.tag); assert.ok(!row(go(P, day(1), Object.assign({}, no, { chest: "good" }))));
  assert.strictEqual(go(P, day(1), { chest: "odd" }).mats.filter(x => x.why === "odd").length, 1); assert.ok(G.parcelOdd(P, day(1))); assert.ok(!row(go(P, day(1), Object.assign({}, no, { chest: "odd" }))), "今天拿過了");
  const Q = P0(); assert.strictEqual(G.parcelNote(Q, day(0)), "week"); Q.cellar.box = { wk: day(0), day: day(0), dry: 1, got: day(1) }; assert.strictEqual(G.parcelNote(Q, day(1)), "found"); assert.strictEqual(G.parcelNote(Q, day(2)), ""); assert.strictEqual(G.parcelNote(Q, day(7)), "week");
  hold(Q, day(2)); assert.strictEqual(G.parcelNote(Q, day(2)), "held"); Q.cellar.box.open = day(2); assert.strictEqual(G.parcelNote(Q, day(2)), "next"); assert.strictEqual(G.parcelNote(Q, day(3)), "held");
});
T("打開寶箱：找到布包回 found，跟字分開（怪箱子那句不壹樣，金光和叮壹聲照樣要有）；沒找到、手上已經有、看過了都不是", () => {
  const T1 = G.BD_TEXT.parcel, full = () => { const P = P0(); P.cellar.box = { dry: 50, day: day(0), wk: day(0) }; return P; }, open = (P, o) => JS(G.parcelSay(P, Object.assign({ day: day(1), floor: 1, who: "me", kind: "good" }, o)));
  for (const [kind, head] of [["good", T1.roam], ["odd", T1.oddSee], ["bad", T1.roam]]) { assert.deepStrictEqual(open(full(), { kind }), { found: true, held: true, say: head + T1.tight }, kind); assert.strictEqual(open(full(), { kind, roam: true }).say, head); }
  const P = full(); open(P, { kind: "odd" }); assert.deepStrictEqual(open(P, { kind: "odd", again: true }), { found: false, held: true, say: "" }); const Q = P0(); Q.cellar.box = { dry: 0, day: day(1), wk: day(0), got: day(1) }; assert.deepStrictEqual(open(Q, { kind: "odd" }), { found: false, held: false, say: T1.odd + T1.oddTight });
  assert.strictEqual(C.oddCloth, G.NUM.hats.give.win, "規矩頁「帽布」那格把走贏和怪的寶箱寫在壹起，兩個要壹樣多");
});
T("活動的「多壹倍」只在真的有多的時候寫：這週第壹次開箱那壹整天本來就是 3 倍", () => {
  const P = P0(); P.cellar.box = { dry: 1, day: day(1), wk: day(1) }; assert.strictEqual(G.parcelNote(P, day(1)), "first"); assert.strictEqual(G.parcelNote(P, day(2)), "");
  for (let d = 0; d < 7; d++) for (const b of [{}, { wk: day(0), day: day(0) }, { wk: day(1), day: day(1) }, { wk: day(0), day: day(1), got: day(1) }]) { const Q = P0(); Q.cellar.box = Object.assign({ dry: 0 }, b); const more = G.parcelOdds(Q, day(d), 1, "w/1") > G.parcelOdds(Q, day(d), 1, null) && b.got !== day(d); assert.strictEqual(G.parcelNote(Q, day(d)) === "", more, `${JSON.stringify(b)} 第 ${d} 天`); }
});
T("第幾樣：照拿到的順序數；都有了給料，不寫第幾樣", () => { const P = P0(); for (let n = 1; n <= 3; n++) { hold(P, day(n * 2)); assert.strictEqual(go(P, day(n * 2), { chest: null }).parcel.nth, n); P.cellar.box = {}; } });
T("活動時找到的布包，換天才拆也貼活動的牌子", () => { const g = go(hold(P0(), day(0), "w/1"), day(3), { chest: null }); assert.strictEqual(g.parcel.event, true); assert.strictEqual(go(hold(P0(), day(0)), day(3), { chest: null }).parcel.event, false); });
T("順序：第壹個固定、不會重複、每樣都拿得到；都有了給帽子的料", () => {
  const firsts = new Set(); for (let i = 0; i < 60; i++) { const P = P0(), got = []; for (let d = 0; got.length < ALL.length; d++) { hold(P, day(d)); got.push(take(P, day(d), "u" + i).id); } assert.strictEqual(got[0], A1); assert.deepStrictEqual(got.slice(1, 1 + G2.length).sort(), JS(G2).sort()); assert.strictEqual(got[1 + G2.length], LATE); assert.deepStrictEqual(got.slice().sort(), JS(ALL).sort()); firsts.add(got[1]);
    const n = cloth(P), c = +G.storyState(P).bag[G.HAT_MATS.clasp] || 0; hold(P, day(50)); const x = take(P, day(50), "u" + i); assert.strictEqual(x.id, "mats"); assert.strictEqual(cloth(P) - n, C.spare.cloth); assert.strictEqual(G.storyState(P).bag[G.HAT_MATS.clasp] - c, C.spare.clasp); }
  assert.strictEqual(firsts.size, G2.length, "同壹組裡哪壹樣都可能先來");
});
T("還沒到日子的先跳過，到了排在下壹個；還沒放進遊戲的也跳過", () => {
  const from = C.from[LATE], P = P0(), full = [A1, ...G2]; P.cellar.finds = {}; full.forEach(id => { if (/-/.test(id)) G.grantLimited(P, id, MON); else P.cellar.finds[id] = MON; });
  assert.ok(G4.includes(G.parcelNext(P, G.addDays(from, -1), "我"))); assert.strictEqual(G.parcelNext(P, from, "我"), LATE);
  const it = G.CELLAR_ITEMS[A1]; try { delete G.CELLAR_ITEMS[A1]; assert.ok(G2.includes(G.parcelNext(P0(), day(0), "我"))); } finally { G.CELLAR_ITEMS[A1] = it; }
});
T("展台和畫框記在限定品，地下的道具記在 finds，不會兩邊都記；存檔存讀壹次都還在", () => {
  const P = P0(); for (let d = 0; own(P).length < ALL.length; d++) { hold(P, day(d)); take(P, day(d)); } Object.keys(P.cellar.finds).forEach(k => assert.ok(!P.limited.got[k])); ALL.filter(k => /-/.test(k)).forEach(k => assert.ok(!P.cellar.finds[k] && P.limited.got[k]));
  hold(P, day(40), "w/2"); const Q = G.fixProfile(JS(P), "challenge"); assert.deepStrictEqual(JS(Q.cellar.box), JS(P.cellar.box)); assert.deepStrictEqual(JS(Q.cellar.finds), JS(P.cellar.finds));
});
// 壹起下去走到壹半斷線，過了早上五點才回來補算（12-25）：場景照出發那天找（scene_day.js），箱子上是出發那天的日期
const at = (d, hm) => Date.parse(`${d}T${hm}:00+08:00`), ran = (d, hm) => G.bpDay(G.bpRunId("p".repeat(12), at(d, hm))), sees = (d, w, o) => G.parcelSee(P0(), Object.assign({ day: d, floor: 1, who: w }, o)).found, pick = f => { for (let i = 0; i < 9999; i++) if (f("u" + i)) return "u" + i; throw new Error("找不到這種骰子"); };
T("跨過早上五點：4:59 出發算前壹天、5:00 出發算當天；箱子上的日期跟著出發那天", () => {
  assert.strictEqual(ran(day(3), "04:59"), day(2)); assert.strictEqual(ran(day(3), "05:00"), day(3)); assert.strictEqual(ran(day(2), "23:50"), day(2)); assert.strictEqual(G.bpDay("r-1a:abc"), null);
  for (const hm of ["04:59", "05:00"]) { const d = ran(day(3), hm), X = G.scOfDay(null, d); for (const sc of Object.values(X.bases)) assert.strictEqual(sc.put.find(p => p.chest).chest, d, sc.id); }
});
T("昨天出發、今天補算：骰的是昨天的那顆。昨天看過沒有就是沒有，不會多骰壹次；昨天有、那時候斷線沒看到的補得到", () => {
  const Y = day(2), N = day(3), o = P => { P.cellar.box = { dry: 0, got: day(-9), day: day(0), wk: day(0) }; return P; }, no = pick(w => !G.parcelSee(o(P0()), { day: Y, floor: 1, who: w }).found && G.parcelSee(o(P0()), { day: N, floor: 1, who: w }).found), yes = pick(w => G.parcelSee(o(P0()), { day: Y, floor: 1, who: w }).found && !G.parcelSee(o(P0()), { day: N, floor: 1, who: w }).found);
  const P = o(P0()); see(P, Y, { who: no }); const b = JS(P.cellar.box), g = go(P, N, {}, { box: Y, from: Y, who: no }); assert.ok(!g.parcel && !g.held, "昨天沒有就是沒有"); assert.deepStrictEqual(JS(P.cellar.box), b, "同壹個箱子，不會多算壹個開箱日");
  const Q = o(P0()), h = go(Q, N, {}, { box: Y, from: Y, who: yes }); assert.ok(h.parcel, "補得到"); assert.strictEqual(Q.cellar.box.got, Y); assert.strictEqual(Q.cellar.box.open, N, "拆是今天拆的，壹天還是壹個");
  assert.ok(go(o(P0()), N, {}, { box: N, from: N, who: no }).parcel, "五點以後才出發的，骰今天的");
});
T("今天先自己開過箱子，再補算昨天的：開箱日、這週第壹次、怪箱子的帽布都不往回改，今天不會又變成沒開過", () => {
  const Y = day(2), N = day(3), base = () => { const P = P0(); P.cellar.box = { dry: 0, got: day(-9), day: day(0), wk: day(0) }; return P; };
  const none = pick(w => [Y, N].every(d => !sees(d, w, { floor: 5, ev: "e" }))), P = base(); see(P, N, { who: none }); const b = JS(P.cellar.box); assert.ok(!see(P, Y, { who: none }).found); assert.deepStrictEqual(JS(P.cellar.box), b);
  const late = pick(w => { const p = base(); return !see(p, N, { who: w }).found && see(p, Y, { who: w }).found; }), Q = base(); see(Q, N, { who: late }); assert.ok(see(Q, Y, { who: late }).found, "昨天骰到的補得到"); assert.strictEqual(Q.cellar.box.day, N); assert.strictEqual(Q.cellar.box.got, Y); assert.strictEqual(Q.cellar.box.dry, 1, "找到以後今天開過壹天");
  const R = base(); Object.assign(R.cellar.box, { got: N, day: N, dry: 0 }); for (let i = 0; i < 300; i++) assert.ok(!see(R, Y, { who: "u" + i, floor: 5 }).found, "今天已經找到過了，昨天的不再給"); assert.strictEqual(R.cellar.box.got, N);
  const S = base(); S.cellar.box.odd = N; const n = cloth(S); assert.ok(!go(S, N, { chest: "odd" }, { box: Y, from: Y, who: none }).mats.some(x => x.why === "odd")); assert.strictEqual(S.cellar.box.odd, N); go(S, N, { chest: "odd" }, { who: none }); assert.ok(cloth(S) - n <= 1, "今天的怪箱子不會再給壹塊");
});
T("今天先開過，再補算昨天的：保底不會提早、三倍不會重來", () => {
  const Y = day(7), Sun = day(6), box = o => { const P = P0(); P.cellar.box = Object.assign({ got: day(-20) }, o); return P; };
  assert.strictEqual(Math.round(G.parcelOdds(box({ dry: 1, day: Y, wk: Y }), Sun, 1) * 100), C.odds[0], "今天是星期壹、補算星期天的：那週開過沒有不知道，不給三倍"); assert.strictEqual(Math.round(G.parcelOdds(box({ dry: 1, day: day(3), wk: day(3) }), day(2), 1) * 100), C.odds[0] * C.week, "這週第壹次其實是昨天");
  assert.ok(G.parcelOdds(box({ dry: C.again - 1, day: day(3), wk: day(0) }), day(2), 1) < 1, "還差壹天就不是保底"); assert.strictEqual(G.parcelOdds(box({ dry: C.again - 1, day: day(2), wk: day(0) }), day(3), 1), 1);
});
T("舊存檔、壞掉的欄位不會出錯", () => {
  for (const bad of [undefined, null, [], "x", 5, { dry: "x", wk: 5 && undefined, parcel: "y" }]) { const P = P0(); P.cellar.box = bad; P.cellar.finds = bad && typeof bad === "object" ? [] : bad; assert.ok(!G.parcelHeld(P)); G.parcelGlow(P, day(0)); const r = see(P, day(0)); assert.strictEqual(typeof r.found, "boolean"); assert.strictEqual(P.cellar.box.day, day(0)); delete P.cellar.box.parcel; take(hold(P, day(1)), day(1)); assert.strictEqual(P.cellar.finds[A1], day(1)); }
});
console.log(`寶箱的布包：${pass} passed, ${fail} failed`); if (fail) process.exit(1);
