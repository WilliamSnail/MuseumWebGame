// 九頂鴨舌帽怎麼拿（shared/social/caps.js，決定 0223）：node test/game/caps.test.cjs（npm test 也會跑）
// 每一頂：差一點沒有、剛好有、再叫一次不重複給、自由模式不給、資料是 null 不清掉。另外：舊存檔補發、壞掉的 P.caps、館友證的清單。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
const G = load();
const C = G.NUM.caps, J = x => JSON.parse(JSON.stringify(x));
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const DAY = "2026-12-01"; // 比 NUM.caps.date 早很多：關不掉帽不會混進來
const fresh = mode => G.newProfile(mode || "challenge");
const ctx = o => Object.assign({ day: DAY, meals: null, stocks: null }, o);
const got = (P, c) => J(G.capCheck(P, c || ctx()).map(x => x.id));
const item = id => G.capItems().find(x => x.id === id);
const foes = n => Object.fromEntries(Array.from({ length: n }, (_, i) => ["foe" + i, { talk: DAY }]));
const seen = n => Object.fromEntries(Array.from({ length: n }, (_, i) => ["ex" + i, 1]));

// 一頂的共同檢查。short(P)：差一點；enough(P)：剛好；c：叫的時候給的 ctx
function each(id, short, enough, c = ctx()) {
  T(`${id}：差一點沒有、剛好有、再叫一次不重複、自由模式不給`, () => {
    const A = fresh(); short(A);
    assert.deepStrictEqual(got(A, c), []);
    assert.strictEqual(G.ownsLimited(A, id), false);
    const P = fresh(); enough(P);
    const r = G.capCheck(P, c);
    assert.deepStrictEqual(J(r.map(x => x.id)), [id]);
    assert.strictEqual(r[0].events[0].how, "deed");
    assert.ok(P.unlocked.帽子.includes(item(id).opt));
    const insp = P.insp;
    assert.deepStrictEqual(got(P, c), []);
    assert.strictEqual(P.insp, insp, "重複給會變成送靈感");
    const F = fresh("free"); enough(F); const before = J(F.caps);
    assert.deepStrictEqual(got(F, c), []);
    assert.deepStrictEqual(J(F.caps), before);
  });
}

each("cap-more", P => { P.cellar.how = Object.assign(foes(C.talk - 1), { other: { push: DAY, find: DAY } }); }, P => { P.cellar.how = foes(C.talk); });
each("cap-sleep", P => { for (let i = 0; i < C.early - 1; i++) G.capEarly(P, G.addDays(DAY, -i), C.earlyFrom); }, P => { for (let i = 0; i < C.early; i++) G.capEarly(P, G.addDays(DAY, -i * 3), C.earlyFrom); });
each("cap-sorry", () => {}, P => { P.failed = { x: 1 }; });
each("cap-really", P => { P.seen = seen(C.art - 2); P.story = { works: { w1: DAY } }; }, P => { P.seen = seen(C.art - 1); P.story = { works: { w1: DAY } }; });
T("大肥魚帽：吃過幾種；null 不判斷", () => {
  const P = fresh();
  assert.deepStrictEqual(got(P, ctx({ meals: C.meal - 1 })), []);
  assert.deepStrictEqual(got(P, ctx()), []);
  assert.strictEqual(G.capProgress(P, "cap-fish", ctx()).n, null);
  assert.deepStrictEqual(got(P, ctx({ meals: C.meal })), ["cap-fish"]);
  assert.deepStrictEqual(got(P, ctx({ meals: C.meal })), []);
  assert.deepStrictEqual(got(fresh("free"), ctx({ meals: C.meal })), []);
});
T("關不掉帽：到了那一天才有，怎麼拿只寫沒有人知道", () => {
  const P = fresh();
  assert.deepStrictEqual(got(P, ctx({ day: G.addDays(C.date, -1) })), []);
  assert.strictEqual(G.capHow("cap-off"), "沒有人知道。");
  assert.deepStrictEqual(got(P, ctx({ day: C.date })), ["cap-off"]);
  assert.deepStrictEqual(got(P, ctx({ day: C.date })), []);
  assert.deepStrictEqual(got(fresh("free"), ctx({ day: C.date })), []);
});
T("早上簽到：只算那個時段、同一天一次、自由模式不記", () => {
  const P = fresh();
  assert.strictEqual(G.capEarly(P, DAY, C.earlyFrom - 1), false);
  assert.strictEqual(G.capEarly(P, DAY, C.earlyTo), false);
  assert.strictEqual(G.capEarly(P, DAY, C.earlyTo - 1), true);
  assert.strictEqual(G.capEarly(P, DAY, C.earlyFrom), false);
  assert.deepStrictEqual(J(P.caps.early), [DAY]);
  assert.strictEqual(G.capEarly(fresh("free"), DAY, C.earlyFrom), false);
  assert.strictEqual(G.capHour(Date.parse("2026-12-01T06:30:00+08:00")), 6);
});
T("深刻反省帽：地下沒過（P.caps.lost）、拿過失敗的徽章也算", () => {
  const A = fresh(); A.caps.lost = DAY; assert.deepStrictEqual(got(A), ["cap-sorry"]);
  const B = fresh(); B.badges.failed = DAY; assert.deepStrictEqual(got(B), ["cap-sorry"]);
});
T("綠眼顯卡：看到持有馬上給；null、沒持有不給", () => {
  const P = fresh(), s = item("cap-deal").stock;
  assert.deepStrictEqual(got(P, ctx()), []);
  assert.deepStrictEqual(got(P, ctx({ stocks: ["food"] })), []);
  assert.deepStrictEqual(got(P, ctx({ stocks: [s] })), ["cap-deal"]);
  assert.deepStrictEqual(got(P, ctx({ stocks: [s] })), []);
  assert.deepStrictEqual(got(fresh("free"), ctx({ stocks: [s] })), []);
});
T("閃電車行：第一次看到起第 days 天之後給，中間賣掉、資料是 null 都不清掉", () => {
  const P = fresh(), it = item("cap-next"), at = n => G.addDays(DAY, n);
  assert.strictEqual(G.capProgress(P, "cap-next", ctx()).note, "");
  assert.deepStrictEqual(got(P, ctx({ stocks: [it.stock] })), []);
  assert.strictEqual(G.capProgress(P, "cap-next", ctx()).note, "運送中：明天壹定到。");
  assert.deepStrictEqual(got(P, ctx({ day: at(1), stocks: [] })), []);
  assert.strictEqual(P.caps.hold[it.stock], DAY);
  assert.deepStrictEqual(got(P, ctx({ day: at(it.days - 1) })), []);
  assert.strictEqual(P.caps.hold[it.stock], DAY);
  assert.deepStrictEqual(got(P, ctx({ day: at(it.days) })), ["cap-next"]);
  assert.deepStrictEqual(got(P, ctx({ day: at(it.days + 1) })), []);
  const F = fresh("free"); G.capCheck(F, ctx({ stocks: [it.stock] })); assert.deepStrictEqual(J(F.caps.hold), {});
});
T("鑄晶坊：放滿 days 個晚上；看到沒持有就重算；null 不清掉也不給", () => {
  const P = fresh(), it = item("cap-peak"), at = n => G.addDays(DAY, n), hold = d => ctx({ day: at(d), stocks: [it.stock] });
  assert.deepStrictEqual(got(P, hold(0)), []);
  assert.deepStrictEqual(got(P, hold(it.days - 1)), []);
  assert.deepStrictEqual(got(P, ctx({ day: at(it.days) })), [], "不知道現在有沒有，不給");
  assert.strictEqual(P.caps.hold[it.stock], DAY, "null 不清掉");
  got(P, ctx({ day: at(it.days), stocks: [] }));
  assert.strictEqual(P.caps.hold[it.stock], undefined);
  assert.deepStrictEqual(got(P, hold(it.days)), []);
  assert.strictEqual(G.capProgress(P, "cap-peak", hold(it.days + 1)).n, 1);
  assert.deepStrictEqual(got(P, hold(it.days * 2)), ["cap-peak"]);
  assert.deepStrictEqual(got(P, hold(it.days * 2 + 1)), []);
  const F = fresh("free"); got(F, hold(0)); assert.deepStrictEqual(got(F, hold(it.days)), []);
});
T("持股：整股、零碎股都算；外資帳戶的美股同一份清單；沒有資料回 null", () => {
  const list = [{ id: "a", mine: 2 }, { id: "b", mine: 0, frac: 0.0123 }, { id: "c", mine: 0, frac: 0 }, { id: "d", mine: 1, cur: "USD" }];
  assert.deepStrictEqual(J(G.capStocks({ stocks: { list } })), ["a", "b", "d"]);
  assert.strictEqual(G.capStocks(null), null);
  assert.strictEqual(G.capStocks({ stocks: null }), null);
  // 真的股票畫面：買得到的那一份清單有這兩個欄位
  const w = G.casWalletNew(), house = G.casHouseNew ? G.casHouseNew() : null;
  if (house) assert.ok(G.casStockViewAll(w, house, DAY, Date.parse(DAY + "T12:00:00+08:00")).list.every(x => "mine" in x));
});
T("怎麼拿的字：九頂都有，股票那三頂寫出股票名", () => {
  G.capItems().forEach(it => assert.ok(G.capHow(it.id).length > 3, it.id));
  ["cap-deal", "cap-next", "cap-peak"].forEach(id => assert.ok(G.capHow(id).includes(G.OUT_STOCKS.find(s => s.id === item(id).stock).name), id));
});
T("舊存檔：沒有 P.caps 補空的，做過的事馬上補發", () => {
  const old = J(fresh()); delete old.caps;
  old.cellar.how = foes(C.talk); old.failed = { "x": 1 }; old.seen = seen(C.art);
  const P = G.fixProfile(old, "challenge");
  assert.deepStrictEqual(J(P.caps), { early: [], hold: {}, lost: null });
  assert.deepStrictEqual(got(P, ctx({ day: C.date })).sort(), ["cap-more", "cap-off", "cap-really", "cap-sorry"]);
});
T("壞掉的 P.caps 丟掉壞的、留好的", () => {
  assert.deepStrictEqual(J(G.fixCaps("x")), { early: [], hold: {}, lost: null });
  assert.deepStrictEqual(J(G.fixCaps({ early: [DAY, DAY, 3, "昨天"], hold: { a: DAY, b: 5 }, lost: {} })), { early: [DAY], hold: { a: DAY }, lost: null });
  const P = fresh(); P.caps = [1]; assert.deepStrictEqual(got(P, ctx({ stocks: [] })), []); assert.strictEqual(G.capEarly(P, DAY, C.earlyFrom), true);
  P.caps = undefined; assert.ok(G.capProgress(P, "cap-sleep", ctx()));
});
T("換參觀者不跟著換（博物館的）", () => assert.ok(!G.VISITOR_KEYS.includes("caps")));
T("館友證：九頂另外一區，沒拿到寫怎麼拿、拿到寫說明", () => {
  const P = fresh(); P.cellar.how = foes(C.talk - 1);
  let v = J(G.passCaps(P, ctx()));
  assert.strictEqual(v.total, 9); assert.strictEqual(v.have, 0);
  const more = v.list.find(x => x.id === "cap-more");
  assert.deepStrictEqual([more.n, more.need, more.desc], [C.talk - 1, C.talk, ""]);
  P.cellar.how = foes(C.talk); G.capCheck(P, ctx());
  v = J(G.passCaps(P, ctx()));
  const m2 = v.list.find(x => x.id === "cap-more");
  assert.ok(v.have === 1 && m2.own && m2.desc && !m2.how);
  assert.strictEqual(J(G.passCaps(fresh("free"), ctx())).have, 9);
  assert.strictEqual(G.catalogNo(Object.assign({}, G.DEFAULT_PICK, { 帽子: "神山帽" })).split(" ")[0], "帽");
});

console.log(`九頂帽子：${pass} 通過、${fail} 失敗`);
if (fail) process.exit(1);
