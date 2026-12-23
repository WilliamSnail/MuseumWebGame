// 九頂鴨舌帽怎麼拿（shared/social/caps.js，決定 0223）：node test/game/caps.test.cjs（npm test 也會跑）
// 每一頂：差一點沒有、剛好有、再叫一次不重複給、自由模式不給、資料是 null 不清掉。另外：舊存檔補發、壞掉的 P.caps、館友證的清單。
// 有限的：做成一隻用掉一份、失敗作不用掉、沒有就不能做、那件事再做一次才有下一份、融合不遺傳。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
const G = load();
const C = G.NUM.caps, J = x => JSON.parse(JSON.stringify(x));
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const DAY = "2026-12-01"; // 比 NUM.caps.date 早很多：關不掉帽不會混進來
const fresh = mode => G.newProfile(mode || "challenge");
const ctx = o => Object.assign({ day: DAY, meals: null, ate: null, stocks: null }, o);
const got = (P, c) => J(G.capCheck(P, c || ctx()).map(x => x.id));
const item = id => G.capItems().find(x => x.id === id);
const foes = n => Object.fromEntries(Array.from({ length: n }, (_, i) => ["foe" + i, { talk: DAY }]));
const seen = n => Object.fromEntries(Array.from({ length: n }, (_, i) => ["ex" + i, 1]));
const EMPTY = { early: [], talk: [], hold: {}, base: {}, lost: null };
const left = (P, id) => G.capLeft(P, id);
const wear = id => ({ 稀有度: "普通", 心情: "開心", 顏色: "綠", 帽子: item(id).opt, 姿勢: "站著" });
const make = (P, id, natural = 50) => G.finishMake(P, wear(id), { natural });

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
    assert.strictEqual(left(P, id), 1, "一次只有一份");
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
  assert.deepStrictEqual(got(P, ctx({ stocks: { food: 1 } })), []);
  assert.deepStrictEqual(got(P, ctx({ stocks: { [s]: 0.01 } })), ["cap-deal"]);
  assert.deepStrictEqual(got(P, ctx({ stocks: { [s]: 0.01 } })), []);
  assert.deepStrictEqual(got(fresh("free"), ctx({ stocks: { [s]: 1 } })), []);
});
T("閃電車行：第一次看到起第 days 天之後給，中間賣掉、資料是 null 都不清掉", () => {
  const P = fresh(), it = item("cap-next"), at = n => G.addDays(DAY, n);
  assert.strictEqual(G.capProgress(P, "cap-next", ctx()).note, "");
  assert.deepStrictEqual(got(P, ctx({ stocks: { [it.stock]: 1 } })), []);
  assert.strictEqual(G.capProgress(P, "cap-next", ctx()).note, "運送中：明天壹定到。");
  assert.deepStrictEqual(got(P, ctx({ day: at(1), stocks: {} })), []);
  assert.strictEqual(P.caps.hold[it.stock], DAY);
  assert.deepStrictEqual(got(P, ctx({ day: at(it.days - 1) })), []);
  assert.strictEqual(P.caps.hold[it.stock], DAY);
  assert.deepStrictEqual(got(P, ctx({ day: at(it.days) })), ["cap-next"]);
  assert.deepStrictEqual(got(P, ctx({ day: at(it.days + 1) })), []);
  const F = fresh("free"); G.capCheck(F, ctx({ stocks: { [it.stock]: 1 } })); assert.deepStrictEqual(J(F.caps.hold), {});
});
T("鑄晶坊：放滿 days 個晚上；看到沒持有就重算；null 不清掉也不給", () => {
  const P = fresh(), it = item("cap-peak"), at = n => G.addDays(DAY, n), hold = d => ctx({ day: at(d), stocks: { [it.stock]: 1 } });
  assert.deepStrictEqual(got(P, hold(0)), []);
  assert.deepStrictEqual(got(P, hold(it.days - 1)), []);
  assert.deepStrictEqual(got(P, ctx({ day: at(it.days) })), [], "不知道現在有沒有，不給");
  assert.strictEqual(P.caps.hold[it.stock], DAY, "null 不清掉");
  got(P, ctx({ day: at(it.days), stocks: {} }));
  assert.strictEqual(P.caps.hold[it.stock], undefined);
  assert.deepStrictEqual(got(P, hold(it.days)), []);
  assert.strictEqual(G.capProgress(P, "cap-peak", hold(it.days + 1)).n, 1);
  assert.deepStrictEqual(got(P, hold(it.days * 2)), ["cap-peak"]);
  assert.deepStrictEqual(got(P, hold(it.days * 2 + 1)), []);
  const F = fresh("free"); got(F, hold(0)); assert.deepStrictEqual(got(F, hold(it.days)), []);
});
T("持股：整股、零碎股都算；外資帳戶的美股同一份清單；沒有資料回 null", () => {
  const list = [{ id: "a", mine: 2 }, { id: "b", mine: 0, frac: 0.0123 }, { id: "c", mine: 0, frac: 0 }, { id: "d", mine: 1, cur: "USD" }];
  assert.deepStrictEqual(J(G.capStocks({ stocks: { list } })), { a: 2, b: 0.0123, d: 1 });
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
  assert.deepStrictEqual(J(P.caps), EMPTY);
  assert.deepStrictEqual(got(P, ctx({ day: C.date })).sort(), ["cap-more", "cap-off", "cap-really", "cap-sorry"]);
});
T("壞掉的 P.caps 丟掉壞的、留好的", () => {
  assert.deepStrictEqual(J(G.fixCaps("x")), EMPTY);
  assert.deepStrictEqual(J(G.fixCaps({ early: [DAY, DAY, 3, "昨天"], talk: ["a", "a", 5], hold: { a: DAY, b: 5 }, base: { "cap-really": 3, "cap-fish": -1, x: 2 }, lost: {} })), Object.assign({}, EMPTY, { early: [DAY], talk: ["a"], hold: { a: DAY }, base: { "cap-really": 3 } }));
  const P = fresh(); P.caps = [1]; assert.deepStrictEqual(got(P, ctx({ stocks: {} })), []); assert.strictEqual(G.capEarly(P, DAY, C.earlyFrom), true);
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
  assert.ok(v.have === 1 && m2.own && m2.desc && m2.left === 1);
  assert.strictEqual(m2.ready, false); P.caps.talk = Object.keys(foes(C.talk));
  assert.strictEqual(J(G.passCaps(P, ctx())).list.find(x => x.id === "cap-more").ready, true, "手上還有、下一份也做到了");
  make(P, "cap-more"); P.caps.talk = ["a"];
  const m3 = J(G.passCaps(P, ctx())).list.find(x => x.id === "cap-more");
  assert.deepStrictEqual([m3.own, m3.left, m3.n, m3.need], [true, 0, 1, C.talk]);
  assert.ok(m3.how.startsWith("再"));
  assert.strictEqual(J(G.passCaps(fresh("free"), ctx())).have, 9);
  assert.strictEqual(G.catalogNo(Object.assign({}, G.DEFAULT_PICK, { 帽子: "神山帽" })).split(" ")[0], "帽");
});

// ---------- 有限的（翊文 12-23）----------
T("做成一隻用掉一份；用完就不能做，換別頂可以；失敗作不用掉", () => {
  const P = fresh(); P.insp = 99; P.cellar.how = foes(C.talk); G.capCheck(P, ctx());
  assert.strictEqual(G.canMake(P, wear("cap-more")).ok, true);
  const bad = make(P, "cap-more", 99);
  assert.ok(bad.failed); assert.strictEqual(left(P, "cap-more"), 1, "失敗作：帽子還在"); assert.strictEqual(bad.pick.帽子, "沒有", "帽子拿回來了：修復台修好也不會多一頂"); assert.ok(!Object.keys(P.failed).some(k => k.includes(item("cap-more").opt))); assert.ok(P.caps.lost, "搞砸算在深刻反省帽上");
  const ok = make(P, "cap-more");
  assert.ok(!ok.failed && P.pepes[ok.key]); assert.strictEqual(left(P, "cap-more"), 0);
  const no = G.canMake(P, wear("cap-more"));
  assert.ok(!no.ok && no.reason.includes("用完了") && no.reason.includes("再用說話"), no.reason);
  const insp = P.insp; assert.strictEqual(G.startMake(P, wear("cap-more")).ok, false); assert.strictEqual(P.insp, insp, "不能做就不收靈感");
  assert.strictEqual(G.canMake(P, Object.assign(wear("cap-more"), { 帽子: "棒球帽" })).ok, true);
  assert.ok(G.isUnlocked(P, "帽子", item("cap-more").opt), "帽子還是打開的");
});
T("自由模式：用不完、不扣", () => {
  const F = fresh("free");
  for (let i = 0; i < 3; i++) { assert.strictEqual(G.canMake(F, wear("cap-more")).ok, true); G.finishMake(F, wear("cap-more"), {}); }
  assert.strictEqual(left(F, "cap-more"), Infinity); assert.deepStrictEqual(J(F.limited.stock), {});
});
T("以前的限定帽子不用材料", () => {
  const P = fresh(); P.insp = 99;
  const old = G.LIMITED_ITEMS.find(x => x.kind === "part" && x.cat === "帽子" && x.from !== "deed");
  G.grantLimited(P, old.id, DAY);
  for (let i = 0; i < 3; i++) { const pick = Object.assign(wear("cap-more"), { 帽子: old.opt }); assert.strictEqual(G.canMake(P, pick).ok, true); G.finishMake(P, pick, { natural: 50 }); }
});
// 再拿一份：給完馬上再叫沒有；那件事再做一次就有；手上還有的時候先等著，用掉了就給。again(P)：再做一次，回傳那時候的 ctx
function redo(id, first, again) {
  T(`${id}：那件事再做一次才有下一份`, () => {
    const P = fresh(), c0 = first(P);
    assert.deepStrictEqual(got(P, c0), [id]);
    make(P, id); assert.strictEqual(left(P, id), 0);
    assert.deepStrictEqual(got(P, c0), [], "沒有再做一次就沒有");
    const c1 = again(P, 1), r = G.capCheck(P, c1).filter(x => x.id === id);
    assert.deepStrictEqual(J(r), [{ id, again: true, events: [] }]);
    assert.strictEqual(left(P, id), 1);
    const c2 = again(P, 2), insp = P.insp;
    assert.deepStrictEqual(got(P, c2).filter(x => x === id), [], "手上還有：先等著");
    assert.strictEqual(left(P, id), 1);
    make(P, id);
    assert.deepStrictEqual(got(P, c2).filter(x => x === id), [id], "用掉了就給");
    make(P, id);
    assert.deepStrictEqual(got(P, c2).filter(x => x === id), []);
    assert.strictEqual(P.insp, insp, "不會換成靈感");
  });
}
const at = n => G.addDays(DAY, n);
redo("cap-more", P => { P.cellar.how = foes(C.talk + 2); return ctx(); }, P => { P.caps.talk = Object.keys(foes(C.talk)); return ctx(); });
redo("cap-sleep", P => { for (let i = 0; i < C.early; i++) G.capEarly(P, at(i), C.earlyFrom); return ctx({ day: at(5) }); }, (P, n) => { for (let i = 0; i < C.early; i++) assert.ok(G.capEarly(P, at(n * 10 + i), C.earlyFrom)); assert.strictEqual(G.capEarly(P, at(n * 10 + 8), C.earlyFrom), false, "滿了不多記"); return ctx({ day: at(n * 10 + 8) }); });
redo("cap-sorry", P => { P.failed = { x: 1 }; return ctx(); }, P => { P.caps.lost = DAY; return ctx(); });
redo("cap-really", P => { P.seen = seen(C.art); return ctx(); }, (P, n) => { P.seen = seen(C.art + C.artAgain * n); return ctx(); });
redo("cap-fish", () => ctx({ meals: C.meal, ate: 9 }), (P, n) => ctx({ meals: C.meal, ate: 9 + C.meal * n }));
redo("cap-deal", () => ctx({ stocks: { [item("cap-deal").stock]: 1 } }), (P, n) => ctx({ stocks: { [item("cap-deal").stock]: 1 + n * 0.01 } }));
T("差一點不給下一份：看畫少一幅、餐車少一份、簽到少一天、說話少一種", () => {
  const P = fresh(); P.seen = seen(C.art); P.cellar.how = foes(C.talk); for (let i = 0; i < C.early; i++) G.capEarly(P, at(i), C.earlyFrom);
  const c = ctx({ meals: C.meal, ate: 9 }); assert.strictEqual(got(P, c).length, 4);
  ["cap-more", "cap-sleep", "cap-really", "cap-fish"].forEach(id => make(P, id));
  P.seen = seen(C.art + C.artAgain - 1); P.caps.talk = Object.keys(foes(C.talk - 1)); for (let i = 0; i < C.early - 1; i++) G.capEarly(P, at(10 + i), C.earlyFrom);
  assert.deepStrictEqual(got(P, ctx({ meals: C.meal, ate: 9 + C.meal - 1 })), []);
});
T("大肥魚帽：給的時候不知道總共吃過幾份，從第一次知道的時候開始算", () => {
  const P = fresh(); got(P, ctx({ meals: C.meal })); make(P, "cap-fish");
  assert.strictEqual(G.capProgress(P, "cap-fish", ctx({ ate: 40 })).n, null);
  assert.deepStrictEqual(got(P, ctx({ ate: 40 })), []);
  assert.strictEqual(G.capProgress(P, "cap-fish", ctx({ ate: 42 })).n, 2);
  assert.deepStrictEqual(got(P, ctx({ ate: 40 + C.meal })), ["cap-fish"]);
  // 錢包的摘要有這個數字
  const w = G.casWalletNew(); w.meals = { chicken: 3, tea: 2 }; assert.strictEqual(G.casWalletView(w, DAY, null).st.ate, 5);
});
T("買越多省越多帽：賣掉再買回來也算又買了；賣掉一些不算", () => {
  const P = fresh(), s = item("cap-deal").stock, h = n => ctx({ stocks: n ? { [s]: n } : {} });
  got(P, h(10)); make(P, "cap-deal");
  assert.deepStrictEqual(got(P, h(4)), []); assert.deepStrictEqual(got(P, h(4)), []);
  assert.deepStrictEqual(got(P, h(5)), ["cap-deal"]);
  make(P, "cap-deal"); assert.deepStrictEqual(got(P, h(0)), []); assert.deepStrictEqual(got(P, ctx()), []);
  assert.deepStrictEqual(got(P, h(1)), ["cap-deal"]);
});
T("閃電車行、鑄晶坊：給完從頭等", () => {
  ["cap-next", "cap-peak"].forEach(id => {
    const P = fresh(), it = item(id), h = d => ctx({ day: at(d), stocks: { [it.stock]: 1 } });
    got(P, h(0)); assert.deepStrictEqual(got(P, h(it.days)), [id]);
    make(P, id);
    assert.deepStrictEqual(got(P, h(it.days)), []);
    assert.deepStrictEqual(got(P, h(it.days * 2 - 1)), []);
    assert.deepStrictEqual(got(P, h(it.days * 2)), [id]);
  });
});
T("關不掉帽：只有一頂，用掉就沒有了", () => {
  const P = fresh(), c = ctx({ day: C.date }); P.insp = 99;
  assert.deepStrictEqual(got(P, c), ["cap-off"]); make(P, "cap-off");
  assert.deepStrictEqual(got(P, ctx({ day: G.addDays(C.date, 30) })), []);
  assert.ok(G.canMake(P, wear("cap-off")).reason.includes("只有壹頂"));
});
T("融合：九頂不會遺傳（換成另一隻的帽子，兩隻都是就沒有戴）；別的帽子照舊；自由模式照舊", () => {
  const P = fresh(), a = "普通|開心|綠|不只是帽|站著", b = "普通|傷心|黃|棒球帽|坐著", c = "普通|傷心|黃|神山帽|坐著";
  const key = k => { const [稀有度, 心情, 顏色, 帽子, 姿勢] = k.split("|"); return { 稀有度, 心情, 顏色, 帽子, 姿勢 }; };
  const child = (Q, x, y) => { const X = { key: x, pick: G.fullPick(key(x)) }, Y = { key: y, pick: G.fullPick(key(y)) }; return Array.from({ length: 60 }, () => G.fusionChild(Q, X, Y).child.帽子); };
  const caps = G.capItems().map(x => x.opt);
  assert.ok(child(P, a, b).every(h => !caps.includes(h))); assert.ok(child(P, a, b).filter(h => h === "棒球帽").length > 40);
  assert.ok(child(P, b, a).every(h => !caps.includes(h)));
  assert.ok(child(P, a, c).every(h => !caps.includes(h))); assert.ok(child(P, a, a).every(h => h === "沒有"));
  assert.ok(child(P, b, b).every(h => h === "棒球帽"));
  assert.ok(child(fresh("free"), a, c).some(h => caps.includes(h)));
});
T("存檔讀回來材料還在", () => {
  const P = fresh(); P.cellar.how = foes(C.talk); G.capCheck(P, ctx());
  const Q = G.fixProfile(J(P), "challenge");
  assert.strictEqual(left(Q, "cap-more"), 1); assert.deepStrictEqual(got(Q, ctx()), []);
});

console.log(`九頂帽子：${pass} 通過、${fail} 失敗`);
if (fail) process.exit(1);
