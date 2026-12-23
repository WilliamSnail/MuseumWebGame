// 樓梯口的帽盒（shared/cellar/hatbox.js、crew.js 的 crewWear、board.js 的 hat）：每天三頂、同壹頂壹天壹次、沒開打不算、換下來整個還原、本人的樣子不變
const assert = require("assert");
const G = require("../load_shared.cjs").load(), B = G.NUM.cellarBoard, JS = x => JSON.parse(JSON.stringify(x)), W = G.BD_TEXT.why, D = "2027-01-05";
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 3).join("\n    ")); } };
const pepe = (id, hat, o = {}) => Object.assign(G.crewUnit({ key: "k-" + id, pick: Object.assign({ 稀有度: "稀有", 心情: "俄國8+9", 顏色: "橘", 帽子: hat, 姿勢: "站著" }, o) }), { id, owner: "me" });
const ALL = Object.keys(G.CREW_HAT);
const mk = (crew, rack = ALL, o = {}) => G.bdNew(Object.assign({ map: Array.from({ length: B.h }, () => ".".repeat(B.w)), lamps: [[0, 0]], start: [3, 7], things: [], foes: [{ id: "f", foe: "f1a", hard: 3, x: 3, y: 1 }], ways: [{ kind: "push" }], players: [{ id: "me", san: 50, skills: {}, rack }], crew, seed: 7 }, o));
const wear = (s, id, hat, who = "me") => G.bdAct(s, who, id, { k: "hat", hat }), me = s => s.players[0], u = (s, id) => G.bdGet(s, id);
const P0 = hats => { const P = G.newProfile("challenge"); if (!P.cellar) P.cellar = {}; P.unlocked.帽子 = ["沒有"].concat(hats); return P; };

T("每天三頂，只有自己有、在地下有本事的；九頂鴨舌帽不放；今天跟明天不壹樣", () => {
  const P = P0(ALL.concat("紙箱頂")); let seen = new Set();
  for (let i = 0; i < 40; i++) { const a = JS(G.hatboxOf(P, G.addDays(D, i))).map(x => x.hat), b = JS(G.hatboxOf(P, G.addDays(D, i + 1))).map(x => x.hat); assert.strictEqual(new Set(a).size, 3); assert.notDeepStrictEqual(a.slice().sort(), b.slice().sort()); a.forEach(x => { seen.add(x); assert.ok(!G.isCapMat(x) && G.CREW_HAT[x]); }); }
  assert.strictEqual(seen.size, ALL.filter(x => !G.isCapMat(x)).length); // 每壹頂都輪得到
  assert.deepStrictEqual(JS(G.hatboxOf(P0(["棒球帽"]), D)), [{ hat: "棒球帽", used: false }]); assert.strictEqual(G.hatboxOf(P0([]), D).length, 0);
  const four = P0(["棒球帽", "皇冠", "毛帽", "紳士帽"]); for (let i = 0; i < 9; i++) assert.notDeepStrictEqual(JS(G.hatboxOf(four, G.addDays(D, i))).map(x => x.hat).sort(), JS(G.hatboxOf(four, G.addDays(D, i + 1))).map(x => x.hat).sort());
});
T("戴過的今天不能再戴，明天又可以；記兩次只算壹次；沒有的帽子記不進去", () => {
  const P = P0(["棒球帽", "皇冠"]); assert.ok(G.hatboxUse(P, D, "皇冠")); assert.ok(!G.hatboxUse(P, D, "皇冠")); assert.deepStrictEqual(JS(G.hatboxReady(P, D)), ["棒球帽"]); assert.deepStrictEqual(JS(P.cellar.hats), { date: D, used: ["皇冠"] });
  assert.strictEqual(G.hatboxReady(P, G.addDays(D, 1)).length, 2); assert.ok(!G.hatboxUse(P, D, "假的")); assert.ok(!G.hatboxUse({}, D, "皇冠"));
});
T("戴上：原本那頂整個停，本事、力氣、體力、次數照新的算；戴回來跟沒動過壹模壹樣", () => {
  for (const own of ["沒有"].concat(ALL.filter(x => x !== "關不掉帽"))) for (const hat of ALL.filter(x => x !== own && !G.isCapMat(x))) {
    const s = mk([pepe("p1", own, { 顏色: "黃" })]), was = JSON.stringify(u(s, "p1")); assert.ok(wear(s, "p1", hat).ok, own + "→" + hat); const x = u(s, "p1"), want = G.crewUnit({ key: "k", pick: Object.assign({}, x.look) });
    ["pw", "hpMax", "hp", "light", "hat", "left"].forEach(k => assert.deepStrictEqual(JS(x[k]), JS(want[k]), `${own}→${hat} ${k}`)); assert.strictEqual(x.key, "k-p1"); assert.strictEqual(x.look.帽子, hat);
    assert.ok(wear(s, "p1", "").ok); assert.strictEqual(JSON.stringify(Object.entries(JS(u(s, "p1"))).sort()), JSON.stringify(Object.entries(JSON.parse(was)).sort()), own + "→" + hat + "→回來"); assert.strictEqual(me(s).wear, null);
  }
});
T("完美多的體力、參觀者加的力氣，換帽子以後還在；最多還是 4", () => {
  const it = pepe("p1", "大肥魚帽"), full = Object.assign(G.crewUnit({ key: "k", pick: it.look, perfect: true }), { id: "p1", owner: "me" }); G.crewBoost([full], 1); const s = mk([full]); assert.ok(wear(s, "p1", "棒球帽").ok);
  assert.strictEqual(u(s, "p1").hpMax, full.hpMax - 2); assert.strictEqual(u(s, "p1").pw, 3); const t = mk([Object.assign(pepe("p1", "沒有", { 稀有度: "普通" }), { pw: 2 })]); assert.ok(wear(t, "p1", "縫過的領結").ok); assert.strictEqual(u(t, "p1").pw, B.powerMax);
});
T("壹趟壹頂：換給別隻，前壹隻戴回自己的；開打以前換幾次都可以，開打就鎖住", () => {
  const s = mk([pepe("p1", "棒球帽"), pepe("p2", "皇冠")]); assert.ok(wear(s, "p1", "巫師帽").ok); assert.ok(wear(s, "p2", "巫師帽").ok); assert.strictEqual(u(s, "p1").look.帽子, "棒球帽"); assert.strictEqual(u(s, "p2").left.rally, 1); assert.strictEqual(u(s, "p2").left.reroll, 0); assert.strictEqual(me(s).wear, "巫師帽");
  assert.ok(wear(s, "p2", "毛帽").ok); assert.strictEqual(G.crateMine(s, "me").wore, null); // 還沒開打：不算戴過
  G.bdAlarm(s, []); assert.strictEqual(wear(s, "p2", "").why, W.locked); assert.ok(!G.bdCanHat(s, "me")); assert.strictEqual(G.crateMine(s, "me").wore, "毛帽");
});
T("關不掉帽拿不下來；借來的佩佩、別人的、你自己、盒子裡沒有的、本來就戴著的都不行", () => {
  const s = mk([pepe("p1", "關不掉帽"), Object.assign(pepe("p2", "沒有"), { lent: true }), pepe("p3", "皇冠"), Object.assign(pepe("p4", "沒有"), { owner: "you2" })], ["巫師帽", "皇冠"], { players: [{ id: "me", san: 50, skills: {}, rack: ["巫師帽", "皇冠"] }, { id: "you2", san: 50, skills: {} }] });
  assert.strictEqual(wear(s, "p1", "巫師帽").why, W.stuckhat); assert.ok(!wear(s, "p2", "巫師帽").ok); assert.ok(!wear(s, "p4", "巫師帽").ok); assert.ok(!wear(s, "you", "巫師帽").ok); assert.ok(!wear(s, "p3", "毛帽").ok); assert.strictEqual(wear(s, "p3", "皇冠").why, W.samehat); assert.ok(wear(s, "p3", "巫師帽").ok); assert.ok(!G.bdCanHat(s, "you2"));
  assert.ok(!G.bdCanHat(mk([pepe("p1", "關不掉帽")]), "me")); assert.ok(!G.bdCanHat(mk([pepe("p1", "沒有")], []), "me")); assert.ok(!G.bdCanHat(mk([Object.assign(pepe("p1", "沒有"), { lent: true })]), "me"));
});
T("代價也跟著停：火氣頭帶被蓋掉就不扣；換成火氣頭帶就要扣。走完的休息看現在戴的", () => {
  const a = mk([pepe("p1", "火氣頭帶")]); assert.ok(wear(a, "p1", "棒球帽").ok); G.bdAlarm(a, []); assert.strictEqual(me(a).san, 50); const b = mk([pepe("p1", "棒球帽")]); assert.ok(wear(b, "p1", "火氣頭帶").ok); G.bdAlarm(b, []); assert.strictEqual(me(b).san, 48);
  const c = mk([pepe("p1", "快去睡覺帽")]); assert.strictEqual(G.crateMine(c, "me").nap, 1); wear(c, "p1", "棒球帽"); assert.strictEqual(G.crateMine(c, "me").nap, 0);
});
T("逛的時候就用過的招（燈籠帽）：不能再換，不然壹趟用好幾頂；自己的燈用掉了，換壹圈回來也不會變出來", () => {
  const s = mk([pepe("p1", "沒有"), pepe("p2", "沒有")]); assert.ok(wear(s, "p1", "燈籠帽").ok); assert.ok(G.bdAct(s, "me", "p1", { k: "lamp" }).ok); assert.ok(G.bdHatStuck(s, "me")); assert.strictEqual(wear(s, "p2", "巫師帽").why, W.hatused); assert.ok(!wear(s, "p1", "").ok);
  const t = mk([pepe("p1", "燈籠帽")]); assert.ok(G.bdAct(t, "me", "p1", { k: "lamp" }).ok); assert.ok(wear(t, "p1", "巫師帽").ok); assert.ok(wear(t, "p1", "").ok); assert.strictEqual(u(t, "p1").left.lamp, 0);
});
T("廚師帽的熱可可跟著帽子走，不會多出來", () => {
  const s = mk([pepe("p1", "沒有")]), n = () => me(s).found.filter(x => x.id === "cocoa").length; assert.strictEqual(n(), 0); wear(s, "p1", "廚師帽"); assert.strictEqual(n(), 1); wear(s, "p1", "巫師帽"); assert.strictEqual(n(), 0); wear(s, "p1", "廚師帽"); wear(s, "p1", ""); assert.strictEqual(n(), 0);
  const t = mk([pepe("p1", "廚師帽"), pepe("p2", "沒有")]); assert.strictEqual(me(t).found.length, 1); wear(t, "p1", "巫師帽"); assert.strictEqual(me(t).found.length, 0); wear(t, "p1", ""); assert.strictEqual(me(t).found.length, 1); wear(t, "p2", "廚師帽"); assert.strictEqual(me(t).found.length, 1);
});
T("試算、沒有帽盒的舊場：跟以前壹樣；試算不會動到真的", () => {
  const s = mk([pepe("p1", "棒球帽")]), was = JSON.stringify(s), c = G.bdCopy(s); assert.ok(wear(c, "p1", "巫師帽").ok); assert.strictEqual(JSON.stringify(s), was); const old = mk([pepe("p1", "棒球帽")]); delete me(old).rack; delete me(old).wear; assert.ok(!G.bdCanHat(old, "me")); assert.strictEqual(G.crateMine(old, "me").wore, null);
});
T("幾個人壹起：各換各的，只能換伺服器記下來的那幾頂；斷線回來補算也記得戴過", () => {
  const sc = G.SCENE_TRY, m = (id, rack) => ({ id, name: id, san: 50, skills: {}, rack, crew: [pepe(id, "棒球帽")] }), run = G.bpOpen(sc, { id: "r", members: [m("a", ["巫師帽"]), m("b", ["毛帽"])], seed: 3 }), of = w => run.s.units.find(x => x.kind === "pepe" && x.owner === w);
  assert.ok(G.bpStep(run, "a", "act", { id: of("a").id, a: { k: "hat", hat: "巫師帽" } }).ok); assert.ok(!G.bpStep(run, "a", "act", { id: of("a").id, a: { k: "hat", hat: "毛帽" } }).ok); assert.ok(!G.bpStep(run, "a", "act", { id: of("b").id, a: { k: "hat", hat: "巫師帽" } }).ok); assert.ok(!G.bpStep(run, "b", "act", { id: of("b").id, a: { k: "hat", hat: { x: 1 } } }).ok || run.s.players[1].wear === null);
  assert.strictEqual(of("a").look.帽子, "巫師帽"); assert.strictEqual(of("b").look.帽子, "棒球帽"); G.bdAlarm(run.s, []); const P = P0(["巫師帽", "毛帽"]); run.s.over = "down"; G.crateSettle(P, sc, Object.assign({ id: "r" }, G.crateMine(run.s, "a")), { day: D, when: "base" }); assert.deepStrictEqual(JS(P.cellar.hats.used), ["巫師帽"]);
});
T("不開打、用說的或還東西就過關：也算戴過；靠它看懂以後不能再換第二頂", () => {
  const s = mk([pepe("p1", "沒有")]); u(s, "you").x = 3; u(s, "you").y = 3; assert.ok(wear(s, "p1", "館員帽").ok); assert.ok(G.bdAct(s, "me", "you", { k: "look", to: "f" }).ok); assert.strictEqual(wear(s, "p1", "黑絨領結").why, W.hatused); assert.strictEqual(G.crateMine(s, "me").wore, "館員帽");
  const t = mk([pepe("p1", "沒有")]); u(t, "you").x = 3; u(t, "you").y = 3; assert.ok(G.bdAct(t, "me", "you", { k: "look", to: "f" }).ok); assert.strictEqual(t.mode, "walk"); assert.ok(wear(t, "p1", "黑絨領結").ok); assert.strictEqual(G.crateMine(t, "me").wore, null); t.over = "win"; assert.strictEqual(G.crateMine(t, "me").wore, "黑絨領結"); // 先看懂牠、再挑帽子可以；過了就算戴過
});
T("寶箱的道具跟廚師帽的熱可可分開算", () => {
  const s = mk([pepe("p1", "沒有")]); me(s).found.push({ id: "crib", home: true }); assert.ok(G.bdAct(s, "me", "you", { k: "item", item: "crib", got: true }).ok); assert.ok(wear(s, "p1", "廚師帽").ok); assert.strictEqual(me(s).found.length, 1); assert.ok(!G.bdHatStuck(s, "me")); u(s, "p1").hp--; assert.ok(G.bdAct(s, "me", "you", { k: "item", item: "cocoa", to: "p1", got: true }).ok); assert.ok(G.bdHatStuck(s, "me"));
});
T("盒子裡的每壹頂大家都戴著：不放鈕", () => { assert.ok(!G.bdCanHat(mk([pepe("p1", "棒球帽")], ["棒球帽"]), "me")); assert.ok(G.bdCanHat(mk([pepe("p1", "棒球帽"), pepe("p2", "沒有")], ["棒球帽"]), "me")); });
T("字：按鈕上的原因 8 個字以內；帽盒的字不寫「借」", () => { ["hatused", "stuckhat", "samehat"].forEach(k => assert.ok(W[k].length <= 8, k)); Object.values(G.BD_TEXT.hat).forEach(t => assert.ok(!t.includes("借"), t)); });
console.log("樓梯口的帽盒：" + pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
