// 九頂鴨舌帽怎麼拿：買賣股票或地下拿到的（shared/social/caps.js，決定 0223、0226）：node test/game/caps.test.cjs（npm test 也會跑）
// 每一頂：差一點沒有、剛好有、再叫一次不重複給、自由模式不給、資料是 null 不清掉。另外：舊存檔補發、壞掉的 P.caps、館友證的清單。
// 有限的：做成一隻用掉一份、失敗作不用掉、沒有就不能做、那件事再做一次才有下一份、融合不遺傳。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
const G = load();
const C = G.NUM.caps, J = x => JSON.parse(JSON.stringify(x));
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const DAY = "2026-12-01";
const fresh = mode => G.newProfile(mode || "challenge");
const ctx = o => Object.assign({ day: DAY, stocks: null, loss: null }, o);
const got = (P, c) => J(G.capCheck(P, c || ctx()).map(x => x.id));
const item = id => G.capItems().find(x => x.id === id);
const foes = n => Object.fromEntries(Array.from({ length: n }, (_, i) => ["foe" + i, { talk: DAY }]));
const EMPTY = { talk: [], rest: 0, sea: 0, day: {}, used: {}, gave: {}, hold: {}, base: {} };
const times = (P, kind, n) => { for (let i = 0; i < n; i++) G.capNote(P, kind, DAY); };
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
each("cap-sleep", P => times(P, "rest", C.rest - 1), P => times(P, "rest", C.rest));
each("cap-fish", P => times(P, "sea", C.sea - 1), P => times(P, "sea", C.sea));
each("cap-sorry", () => {}, P => G.capNote(P, "loss", DAY));
each("cap-really", P => G.capNote(P, "good", DAY), P => G.capNote(P, "odd", DAY));
each("cap-off", P => G.capNote(P, "bad", "昨天"), P => G.capNote(P, "bad", DAY));
T("以前的拿法都不算了：早上簽到、失敗作、看畫、餐車", () => {
  const P = fresh(); P.failed = { x: 1 }; P.badges.failed = DAY; P.seen = Object.fromEntries(Array.from({ length: 40 }, (_, i) => ["ex" + i, 1]));
  assert.deepStrictEqual(got(P, ctx({ meals: 9, ate: 99, day: "2027-03-01" })), []);
  P.insp = 99; assert.ok(make(P, "cap-sorry", 99).failed); assert.deepStrictEqual(got(P), []);
});
T("賣股票賠了錢：賣出、平倉都算，買進、賺的不算；沒有成交紀錄的資料回 null", () => {
  const hall = trades => ({ stocks: { trades } }), s = (kind, profit, day) => ({ kind, profit, day });
  assert.strictEqual(G.capLoss(null), null); assert.strictEqual(G.capLoss({ stocks: { list: [] } }), null);
  assert.strictEqual(G.capLoss(hall([])), ""); assert.strictEqual(G.capLoss(hall([s("sell", 5, DAY), s("sell", 0, DAY), s("buy", null, DAY), s("open", null, DAY)])), "");
  assert.strictEqual(G.capLoss(hall([s("sell", -1, "2026-11-20"), s("close", -9, "2026-11-28"), s("sell", 3, DAY)])), "2026-11-28");
  // 真的成交紀錄：欄位對得上
  const w = G.casWalletNew(); G.casTradeLog(w, { d: DAY, t: 1, id: "greeneye", m: "o", a: "s", n: 1, p: 10, f: 3, x: 1, g: -4 });
  assert.strictEqual(G.capLoss({ stocks: { trades: G.casTradeView(w) } }), DAY);
  const P = fresh(); assert.deepStrictEqual(got(P, ctx({ loss: "" })), []); assert.deepStrictEqual(got(P, ctx({ loss: DAY })), ["cap-sorry"]); assert.deepStrictEqual(got(P, ctx({ loss: DAY })), []);
  assert.deepStrictEqual(got(fresh("free"), ctx({ loss: DAY })), []);
});
T("一天算一次的：用掉以後，同一天再來、看到更早的都不算，隔天才算", () => {
  for (const [id, k] of [["cap-sorry", "loss"], ["cap-really", "odd"], ["cap-off", "bad"]]) {
    const P = fresh(); G.capNote(P, k, DAY); assert.deepStrictEqual(got(P), [id]); make(P, id);
    G.capNote(P, k, DAY); G.capNote(P, k, G.addDays(DAY, -3)); assert.deepStrictEqual(got(P), [], id);
    assert.deepStrictEqual(got(P, ctx({ day: G.addDays(DAY, 1) })), [], id); G.capNote(P, k, G.addDays(DAY, 1)); assert.deepStrictEqual(got(P, ctx({ day: G.addDays(DAY, 1) })), [id]);
  }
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
T("舊存檔：沒有 P.caps 補空的，用說話過了的馬上補發", () => {
  const old = J(fresh()); delete old.caps; old.cellar.how = foes(C.talk);
  const P = G.fixProfile(old, "challenge");
  assert.deepStrictEqual(J(P.caps), EMPTY);
  assert.deepStrictEqual(got(P), ["cap-more"]);
});
T("12-23 的舊格式：記過的沒過那天還在；拿到的帽子、材料都還在；其他舊的進度丟掉", () => {
  const old = J(fresh()); old.caps = { early: [DAY], talk: ["a"], hold: { flashcar: DAY }, base: { "cap-really": 3, "cap-fish": 9, "cap-deal": 2 }, lost: DAY };
  old.unlocked.帽子.push("快去睡覺帽", "買越多省越多帽"); old.limited = { got: { "cap-sleep": DAY, "cap-deal": DAY }, wear: { stand: null, frame: null }, stock: { 快去睡覺帽: 1 } };
  const P = G.fixProfile(old, "challenge");
  assert.deepStrictEqual(J(P.caps), Object.assign({}, EMPTY, { talk: ["a"], day: { loss: DAY }, hold: { flashcar: DAY }, base: { "cap-deal": 2 } }));
  assert.strictEqual(left(P, "cap-sleep"), 1); assert.ok(G.ownsLimited(P, "cap-deal"));
  assert.deepStrictEqual(got(P), ["cap-sorry"]);
  const Q = fresh(); Q.caps = { early: [], talk: ["a"], hold: {}, base: {}, lost: DAY }; G.capTalk(Q, "b"); assert.deepStrictEqual([J(Q.caps.talk), Q.caps.day.loss], [["a", "b"], DAY], "沒有重新讀檔的也會換成新的");
});
T("壞掉的 P.caps 丟掉壞的、留好的", () => {
  assert.deepStrictEqual(J(G.fixCaps("x")), EMPTY);
  assert.deepStrictEqual(J(G.fixCaps({ talk: ["a", "a", 5], rest: -2, sea: 99, day: { odd: DAY, bad: "昨天", x: DAY }, used: [1], hold: { a: DAY, b: 5 }, base: { "cap-deal": 3, "cap-peak": 1, x: 2 } })), Object.assign({}, EMPTY, { talk: ["a"], sea: C.sea, day: { odd: DAY }, hold: { a: DAY }, base: { "cap-deal": 3 } }));
  const P = fresh(); P.caps = [1]; assert.deepStrictEqual(got(P, ctx({ stocks: {} })), []); G.capNote(P, "rest"); assert.strictEqual(P.caps.rest, 1);
  P.caps = undefined; assert.ok(G.capProgress(P, "cap-sleep", ctx())); G.capNote(P, "sea"); assert.strictEqual(P.caps.sea, 1);
  const F = fresh("free"); G.capNote(F, "rest"); G.capTalk(F, "a"); assert.deepStrictEqual(J(F.caps), EMPTY);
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
  assert.deepStrictEqual([m3.own, m3.left, m3.n, m3.need], [true, 0, 1, C.talkAgain]);
  assert.ok(m3.how.startsWith("再"));
  assert.strictEqual(J(G.passCaps(fresh("free"), ctx())).have, 9);
  assert.strictEqual(G.catalogNo(Object.assign({}, G.DEFAULT_PICK, { 帽子: "神山帽" })).split(" ")[0], "帽");
});

// ---------- 有限的（翊文 12-23）----------
T("做成一隻用掉一份；用完就不能做，換別頂可以；失敗作不用掉", () => {
  const P = fresh(); P.insp = 99; P.cellar.how = foes(C.talk); G.capCheck(P, ctx());
  assert.strictEqual(G.canMake(P, wear("cap-more")).ok, true);
  const bad = make(P, "cap-more", 99);
  assert.ok(bad.failed); assert.strictEqual(left(P, "cap-more"), 1, "失敗作：帽子還在"); assert.strictEqual(bad.pick.帽子, "沒有", "帽子拿回來了：修復台修好也不會多一頂"); assert.ok(!Object.keys(P.failed).some(k => k.includes(item("cap-more").opt)));
  const ok = make(P, "cap-more");
  assert.ok(!ok.failed && P.pepes[ok.key]); assert.strictEqual(left(P, "cap-more"), 0);
  const no = G.canMake(P, wear("cap-more"));
  assert.ok(!no.ok && no.reason.includes("用完了") && no.reason.includes("再靠說話"), no.reason);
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
    const c1 = Object.assign(again(P, 1), { day: at(1) }), r = G.capCheck(P, c1).filter(x => x.id === id);
    assert.deepStrictEqual(J(r), [{ id, again: true, events: [] }]);
    assert.strictEqual(left(P, id), 1);
    const c2 = Object.assign(again(P, 2), { day: at(2) }), insp = P.insp;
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
redo("cap-more", P => { P.cellar.how = foes(C.talk + 2); return ctx(); }, P => { P.caps.talk = Object.keys(foes(C.talkAgain)); return ctx(); });
redo("cap-sleep", P => { times(P, "rest", C.rest); return ctx(); }, P => { times(P, "rest", C.rest); return ctx(); });
redo("cap-fish", P => { times(P, "sea", C.sea); return ctx(); }, P => { times(P, "sea", C.sea); return ctx(); });
redo("cap-sorry", () => ctx({ loss: DAY }), (P, n) => ctx({ loss: at(n) }));
redo("cap-really", P => { G.capNote(P, "odd", DAY); return ctx(); }, (P, n) => { G.capNote(P, "odd", at(n)); return ctx(); });
redo("cap-off", P => { G.capNote(P, "bad", DAY); return ctx(); }, (P, n) => { G.capNote(P, "bad", at(n)); return ctx(); });
redo("cap-deal", () => ctx({ stocks: { [item("cap-deal").stock]: 1 } }), (P, n) => ctx({ stocks: { [item("cap-deal").stock]: 1 + n * 0.01 } }));
T("差一點不給下一份：休息、海底撈、說話都少一次；多做的不留到下一份", () => {
  const P = fresh(); P.cellar.how = foes(C.talk); times(P, "rest", C.rest + 2); times(P, "sea", C.sea + 5);
  assert.strictEqual(got(P).length, 3); ["cap-more", "cap-sleep", "cap-fish"].forEach(id => make(P, id));
  times(P, "rest", C.rest - 1); times(P, "sea", C.sea - 1); P.caps.talk = Object.keys(foes(C.talkAgain - 1));
  assert.deepStrictEqual(got(P, ctx({ day: at(1) })), []);
});
T("買越多省越多帽：賣掉再買回來也算又買了；賣掉一些不算", () => {
  const P = fresh(), s = item("cap-deal").stock; let d = 0; const h = n => ctx({ day: at(++d), stocks: n ? { [s]: n } : {} });
  got(P, h(10)); make(P, "cap-deal");
  assert.deepStrictEqual(got(P, h(4)), []); assert.deepStrictEqual(got(P, h(4)), []);
  assert.deepStrictEqual(got(P, h(5)), ["cap-deal"]);
  make(P, "cap-deal"); assert.deepStrictEqual(got(P, h(0)), []); assert.deepStrictEqual(got(P, ctx()), []);
  assert.deepStrictEqual(got(P, h(1)), ["cap-deal"]);
});
T("每頂壹天最多拿壹份：今天用掉又買，明天才給；畫面寫明天給", () => {
  const P = fresh(), s = item("cap-deal").stock, h = (n, d) => ctx({ day: at(d), stocks: { [s]: n } }), see = c => { const p = G.capProgress(P, "cap-deal", c); return [p.left, p.ready, p.soon]; };
  assert.deepStrictEqual(got(P, h(1, 0)), ["cap-deal"]); assert.deepStrictEqual(see(h(1, 0)), [1, false, false]);
  assert.deepStrictEqual(see(h(2, 0)), [1, true, true]); make(P, "cap-deal");
  assert.deepStrictEqual(got(P, h(2, 0)), []); assert.deepStrictEqual(see(h(2, 0)), [0, false, true]);
  assert.deepStrictEqual(got(P, h(2, 1)), ["cap-deal"]); assert.deepStrictEqual(see(h(2, 1)), [1, false, false]);
});
T("平倉算真正平掉的那天（紀錄的 day 是開倉那天）；帶單子帳戶賣的沒有記賺賠，不算", () => {
  const w = G.casWalletNew(), t = Date.UTC(2026, 11, 5, 4); G.casTradeLog(w, { d: DAY, t, id: "greeneye", m: "o", a: "lc", n: 1, p: 10, g: -4, y: "l", v: 2 }); const hall = { stocks: { trades: G.casTradeView(w) } };
  assert.strictEqual(hall.stocks.trades[0].day, DAY); assert.strictEqual(G.capLoss(hall), "2026-12-05");
  const u = G.casWalletNew(); G.casTradeLog(u, { d: DAY, t, id: "greeneye", m: "o", a: "s", n: 1, p: 10, f: 3, g: 0, c: "USD" }); assert.strictEqual(G.capLoss({ stocks: { trades: G.casTradeView(u) } }), "");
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
