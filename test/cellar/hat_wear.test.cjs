// 帽子在地下的磨損（決定 0231、規劃第六節）：node test/cellar/hat_wear.test.cjs（npm test 也會跑）
//   招記在牠身上（crew.js 的 crewWore）→ 走完拿出我的那份（pay.js 的 crateMine）→ 結算磨（crateSettle 的 worn）。單人、壹起下去、斷線回來補算，擲出來要壹樣。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
const J = x => JSON.parse(JSON.stringify(x)), D = "2027-01-05";
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const world = open => { const G = load(); G.NUM.hats.open = open; G.setNowClock(() => Date.parse(D + "T04:00:00Z")); return G; };
const G = world(true), OFF = world(false), H = G.NUM.hats, B = G.NUM.cellarBoard, W = G.BD_TEXT.why, CAP = G.capItems()[0].opt, ALL = Object.keys(G.CREW_HAT);
const pick = (hat, o = {}) => Object.assign({ 稀有度: "稀有", 心情: "俄國8+9", 顏色: "橘", 帽子: hat, 姿勢: "站著" }, o), keyOf = (hat, o) => G.pepeKey(pick(hat, o));
// 壹個人：收藏裡有這幾隻，頭上的帽子各剩幾 %
const own = (X, list) => { const P = X.newProfile("challenge"); if (!P.cellar) P.cellar = {}; P.sanity = 90; X.ensureDay(P, D); list.forEach(([hat, d, last, o]) => { const k = keyOf(hat, o); P.pepes[k] = { n: ((P.pepes[k] || {}).n || 0) + 1 }; if (d != null) X.hatGot(P, k, d, last); }); return P; };
const unit = (id, hat, o = {}, more = {}) => Object.assign(G.crewUnit(Object.assign({ key: keyOf(hat, o), pick: pick(hat, o) }, more)), { id, owner: more.owner || "me" }, more.lent ? { lent: true } : {});
const mk = (crew, o = {}) => G.bdNew(Object.assign({ map: Array.from({ length: B.h }, () => ".".repeat(B.w)), lamps: [], start: [3, 7], things: [], foes: [{ id: "f", foe: "f1a", hard: 3, x: 3, y: 1 }], ways: [{ kind: "push" }], players: [{ id: "me", san: 50, skills: {}, rack: ALL }], crew, seed: 7 }, o));
const act = (s, id, a, who = "me") => G.bdAct(s, who, id, a), u = (s, id) => G.bdGet(s, id), lv = (s, who = "me") => J(G.crateMine(s, who).hats), SC = G.SCENE_FLOORS[1];
const settle = (P, s, id, who = "me", o = {}, X = G) => X.crateSettle(P, SC, Object.assign({ id }, G.crateMine(s, who)), Object.assign({ day: D, when: "base" }, o));
// 找壹個磨得到、壹個磨不到的編號
const odds = (key, hit) => { for (let i = 0; i < 99; i++) if ((G.mulberry32(G.hashStr(`hat:t${i}:${key}`))() * 100 < H.wearOdds) === hit) return "t" + i; };

T("每壹種本事都分好級：大招、小招、壹直有的、代價和大小，沒有漏的", () => {
  const steady = ["skill", "look", "sanCut", "stareCut", "rest", "restAll", "minPower", "light", "swim", "pinkN", "soft", "blurt", "nap", "sorry", "hp", "auto", "bulk", "early", "later", "peak", "treat"], side = ["rallyN", "colors", "glad", "tentacleSan", "knock", "ready", "burn", "slow", "quake"];
  const all = new Set(Object.values(G.CREW_HAT).flatMap(x => Object.keys(x))); all.forEach(k => assert.strictEqual([!!G.HAT_WEAR[k], steady.includes(k), side.includes(k)].filter(Boolean).length, 1, `「${k}」要分到壹級：crew.js 的 HAT_WEAR、HAT_NOT_WEAR，或加進這裡`));
  G.HAT_TRICKS.concat("squat").forEach(k => assert.ok(G.HAT_WEAR[k], k)); Object.values(G.HAT_WEAR).forEach(v => assert.ok(H.wear[v] > 0)); assert.ok(H.wear.big > H.wear.small && H.wear.small > H.wear.always && H.wear.always > 0);
  assert.deepStrictEqual(["紳士帽", "瓜子項鍊", "神山帽", "廚師帽", "皇冠", "棒球帽", "鐵鍋帽", "火氣頭帶", "沒有", "紙箱頂"].map(G.hatAlways), [true, true, true, true, false, false, false, false, false, false]);
});
T("按了招才算，留最重的那級；沒按、沒本事的不算；壹直有的本事要開打過或牠安靜了", () => {
  const s = mk([unit("p1", "巫師帽"), unit("p2", "三層帽"), unit("p3", "紳士帽")]); assert.deepStrictEqual(lv(s), []); // 走進來就上去：不磨
  G.bdAlarm(s, [], true); assert.deepStrictEqual(lv(s), [{ key: keyOf("紳士帽"), lv: "always" }]);
  assert.ok(act(s, "p1", { k: "rally" }).ok); assert.ok(act(s, "p2", { k: "cap" }).ok); assert.deepStrictEqual(lv(s).map(x => x.lv), ["small", "big", "always"]);
  const m = { hat: {} }; G.crewWore(m, "tentacle"); G.crewWore(m, "lamp"); assert.strictEqual(m.wore, "big"); // 後面用小的，不會變輕
  assert.ok(!act(s, "p1", { k: "rally" }).ok); const q = mk([unit("p1", "燈籠帽")]); assert.ok(act(q, "p1", { k: "lamp" }).ok); assert.deepStrictEqual(lv(q).map(x => x.lv), ["small"], "還沒開打就放燈，也是用過");
  const w = mk([unit("p1", "紳士帽")]); w.over = "win"; assert.deepStrictEqual(lv(w).map(x => x.lv), ["always"], "沒開打就說動牠");
});
T("試算（bdWhy、bdCopy）不會記到真的那場", () => { const s = mk([unit("p1", "巫師帽")]); G.bdAlarm(s, [], true); const was = JSON.stringify(s); assert.strictEqual(G.bdWhy(s, "me", "p1", { k: "rally" }), ""); assert.strictEqual(JSON.stringify(s), was); });
T("重擲、大力推、撐住：先用姿勢的，用到帽子的才算；被偷走的不算", () => {
  const s = mk([unit("p1", "皇冠")], { players: [{ id: "me", san: 50, skills: {}, rack: [] }] }); u(s, "you").x = 3; u(s, "you").y = 3; for (let i = 0; i < 60 && u(s, "p1").left.reroll; i++) { u(s, "f").known = false; s.mode = "walk"; s.over = null; act(s, "you", { k: "look", to: "f" }); } assert.strictEqual(u(s, "p1").left.reroll, 0); assert.strictEqual(u(s, "p1").wore, "small");
  const b = mk([unit("p1", "觸手帽")]); G.bdAlarm(b, [], true); Object.assign(u(b, "p1"), { x: 3, y: 2 }); assert.ok(act(b, "p1", { k: "big", to: "f" }).ok); assert.strictEqual(u(b, "p1").wore, "big");
  const q = mk([unit("p1", "小枕頭髮夾", { 姿勢: "斯拉夫蹲", 心情: "開心" })]), p = u(q, "p1"); assert.strictEqual(p.left.squat, 2); G.bdAlarm(q, [], true);
  const hit = () => { const n = p.left.squat; p.hp = 1; Object.assign(u(q, "f"), { x: p.x, y: p.y - 1, intent: { k: "pounce", cells: [[0, 1]], n: 3, san: 0 } }); assert.ok(G.bdEnd(q, "me").ok); assert.strictEqual(p.left.squat, n - 1, "要打到才測得到"); };
  hit(); assert.strictEqual(p.left.squat, 1); assert.ok(!p.wore, "第壹下是姿勢的"); hit(); assert.strictEqual(p.left.squat, 0); assert.strictEqual(p.wore, "small");
  const thief = Object.keys(G.BD_FOES).find(k => (G.BD_FOES[k].trait || {}).kind === "steal"), t = mk([unit("p1", "巫師帽")], { foes: [{ id: "f", foe: thief, hard: 3, x: 3, y: 1 }] }); G.bdAlarm(t, [], true); t.round = G.BD_FOES[thief].trait.every; const ev = []; G.bdPlan(t, ev); assert.ok(ev.some(e => e.t === "steal")); assert.strictEqual(u(t, "p1").left.rally, 0); assert.deepStrictEqual(lv(t), [], "被偷走的不算用過：不能用剩幾次倒推");
});
T("戴帽盒借的、借來的佩佩、別人的，都不磨自己那頂；換回來才算", () => {
  const s = mk([unit("p1", "紳士帽")]); assert.ok(act(s, "p1", { k: "hat", hat: "巫師帽" }).ok); G.bdAlarm(s, [], true); assert.ok(act(s, "p1", { k: "rally" }).ok); assert.deepStrictEqual(lv(s), []);
  const b = mk([unit("p1", "紳士帽")]); act(b, "p1", { k: "hat", hat: "巫師帽" }); act(b, "p1", { k: "hat", hat: "" }); G.bdAlarm(b, [], true); assert.deepStrictEqual(lv(b).map(x => x.lv), ["always"]);
  const c = mk([unit("p1", "三層帽", {}, { lent: true })]); G.bdAlarm(c, [], true); assert.ok(act(c, "p1", { k: "cap" }).ok); assert.deepStrictEqual(lv(c), []);
});
T("0%：好處、代價都沒有，樣子不變；換帽盒的帽子，體力、力氣不會多扣，換得回來", () => {
  for (const hat of ALL) { const o = unit("p1", hat, {}, { out: true }), n = unit("p1", "沒有"); assert.strictEqual(o.look.帽子, hat); assert.deepStrictEqual([J(o.hat), J(o.left), o.pw, o.hp, o.mv, o.light], [J(n.hat), J(n.left), n.pw, n.hp, n.mv, n.light], hat); }
  const s = mk([unit("p1", "大肥魚帽", {}, { out: true })]), p = u(s, "p1"), was = J(p), n = u(mk([unit("p1", "沒有")]), "p1"); assert.ok(act(s, "p1", { k: "hat", hat: "巫師帽" }).ok); const m = u(mk([unit("p1", "巫師帽")]), "p1"); assert.deepStrictEqual([p.hp, p.hpMax, p.pw, p.left.rally], [m.hp, m.hpMax, m.pw, 1]);
  assert.ok(act(s, "p1", { k: "hat", hat: "毛帽" }).ok); assert.ok(act(s, "p1", { k: "hat", hat: "" }).ok); assert.deepStrictEqual(J(p), was); assert.strictEqual(p.hp, n.hp);
  const a = mk([unit("p1", "關不掉帽", {}, { out: true })]); assert.ok(act(a, "p1", { k: "hat", hat: "巫師帽" }).ok, "壞了就拿得下來"); assert.ok(act(a, "p1", { k: "hat", hat: "毛帽" }).ok); assert.strictEqual(act(mk([unit("p1", "關不掉帽"), unit("p2", "沒有")]), "p1", { k: "hat", hat: "巫師帽" }).why, W.stuckhat);
  const it = { key: "k", pick: pick("紳士帽") }; assert.ok(G.crewTraits(it).some(t => t.from === "帽子")); assert.ok(!G.crewTraits(Object.assign({ out: true }, it)).some(t => t.from === "帽子")); G.bdAlarm(s, [], true); assert.deepStrictEqual(lv(s), [], "壞了的不再磨");
});
T("收藏清單知道哪隻的帽子壞了：同樣的有壹隻還好的就不算；修好就恢復；還沒打開都不算", () => {
  const P = own(G, [["皇冠", 0], ["毛帽", 0], ["毛帽", 40], ["紳士帽", null], [CAP, 0], ["棒球帽", null]]), out = () => G.ownedItems(P, "pepe").filter(x => x.out).map(x => x.pick.帽子).sort(); assert.deepStrictEqual(J(out()), ["皇冠", CAP].sort()); assert.deepStrictEqual(Object.keys(G.hatsOut(P)).length, 2);
  P.story = P.story || {}; P.story.bag = { [G.HAT_MATS.cloth]: 1 }; assert.ok(G.mendHats(P, [G.hatOf(P, keyOf("皇冠"))]).ok); assert.deepStrictEqual(J(out()), [CAP]);
  const Q = OFF.newProfile("challenge"); Q.pepes[keyOf(CAP)] = { n: 1 }; Q.hats = { seq: 1, list: [{ id: 1, hat: CAP, d: 0, on: keyOf(CAP) }] }; assert.deepStrictEqual(J(OFF.hatsOut(Q)), {}); assert.ok(!OFF.ownedItems(Q, "pepe")[0].out);
});
T("結算：壹半機會磨，照那壹級；只列磨到的；贏、輸、先上去都磨", () => {
  const run = (hat, k, a, over) => { const s = mk([unit("p1", hat)]); G.bdAlarm(s, [], true); if (a) assert.ok(act(s, "p1", a).ok); if (over === "left") G.bdLeave(s, "me"); else { s.over = over; if (over === "win") s.settled = true; } const P = own(G, [[hat, 95]]), g = settle(P, s, odds(keyOf(hat), k)); return [J(g.worn), G.hatOf(P, keyOf(hat)).d]; };
  for (const over of ["win", "down", "left"]) { assert.deepStrictEqual(run("三層帽", true, { k: "cap" }, over), [[{ name: "三層帽", from: 95, to: 95 - H.wear.big }], 95 - H.wear.big]); assert.deepStrictEqual(run("巫師帽", true, { k: "rally" }, over), [[{ name: "巫師帽", from: 95, to: 95 - H.wear.small }], 95 - H.wear.small]); assert.deepStrictEqual(run("紳士帽", true, null, over), [[{ name: "紳士帽", from: 95, to: 95 - H.wear.always }], 95 - H.wear.always]); assert.deepStrictEqual(run("三層帽", false, { k: "cap" }, over), [[], 95]); }
  const s = mk([unit("p1", "棒球帽")]); G.bdAlarm(s, [], true); act(s, "p1", { k: "cap" }); s.over = "win"; assert.deepStrictEqual(J(settle(own(G, [["棒球帽", null]]), s, odds(keyOf("棒球帽"), true)).worn), [], "棒球帽不磨");
  let n = 0; for (let i = 0; i < 4000; i++) if (G.mulberry32(G.hashStr(`hat:b1:${1767240000000 + i * 977}:${keyOf("皇冠")}`))() * 100 < H.wearOdds) n++; assert.ok(Math.abs(n / 4000 - H.wearOdds / 100) < 0.04, "機會不對：" + n / 4000);
});
T("磨到 0 就停，不會不見；以前做的（還沒有編號）從 " + H.old + "% 開始磨；同樣的兩隻磨最完整的那頂", () => {
  const s = mk([unit("p1", "三層帽")]); G.bdAlarm(s, [], true); act(s, "p1", { k: "cap" }); s.over = "win"; const k = keyOf("三層帽"), id = odds(k, true);
  const A = own(G, [["三層帽", 7]]); assert.deepStrictEqual(J(settle(A, s, id).worn), [{ name: "三層帽", from: 7, to: 0 }]); assert.strictEqual(A.pepes[k].n, 1); assert.ok(G.hatsOut(A)[k]); assert.deepStrictEqual(J(settle(A, s, id + "x").worn), []);
  const O = own(G, [["三層帽", null]]); assert.deepStrictEqual(J(settle(O, s, id).worn), [{ name: "三層帽", from: H.old, to: H.old - H.wear.big }]); assert.deepStrictEqual(J(O.hats.list.filter(x => x.on).map(x => x.d)), [H.old - H.wear.big]);
  const Q = own(G, [["三層帽", 30], ["三層帽", 80]]); settle(Q, s, id); assert.deepStrictEqual(J(G.hatsOnHead(Q, k)).map(x => x.d), [80 - H.wear.big, 30]);
});
T("九頂：照樣磨、不能修；剩最後壹次的用出壹招就壹定壞，不看骰子；沒按招、還沒開打的留著", () => {
  const caps = G.capItems().map(x => x.opt).filter(h => ALL.includes(h)), k = keyOf(CAP), s = mk([unit("p1", CAP)]); s.over = "win"; assert.ok(caps.length >= 8);
  const A = own(G, [[CAP, 90]]); assert.deepStrictEqual(J(settle(A, s, odds(k, true)).worn).map(x => [x.name, x.from, x.noFix, !!x.last]), [[CAP, 90, true, false]]);
  for (const hit of [true, false]) { const P = own(G, [[CAP, 1, true]]); assert.deepStrictEqual(J(settle(P, s, odds(k, hit)).worn), [{ name: CAP, from: 1, to: 0, last: true, noFix: true }]); assert.strictEqual(P.pepes[k].n, 1); assert.strictEqual(G.hatOf(P, k).last, false); }
  const ask = "這是真的嗎帽", no = mk([unit("p1", ask)]); G.bdAlarm(no, [], true); no.over = "win"; const Q = own(G, [[ask, 1, true]]); assert.deepStrictEqual(J(settle(Q, no, "a1").worn), []); assert.ok(G.hatOf(Q, keyOf(ask)).last); const go = mk([unit("p1", CAP)]); G.bdLeave(go, "me"); const R = own(G, [[CAP, 1, true]]); assert.deepStrictEqual(J(settle(R, go, "a2").worn), []); assert.ok(G.hatOf(R, k).last);
});
T("同壹場只磨壹次：重複送、存檔重讀、走完再逛都不會再磨", () => {
  const k = keyOf("三層帽"), id = odds(k, true), s = mk([unit("p1", "三層帽")]); G.bdAlarm(s, [], true); act(s, "p1", { k: "cap" }); s.over = "win"; s.settled = true; let P = own(G, [["三層帽", 95]]); const r = Object.assign({ id }, G.crateMine(s, "me")), g = G.crateSettle(P, SC, r, { day: D, when: "base" }); assert.strictEqual(g.worn.length, 1); const d = 95 - H.wear.big;
  assert.deepStrictEqual(J(G.crateSettle(P, SC, r, { day: D, when: "base" }).worn), []); const c = G.bdRoam(s); G.crateMore(P, g, Object.assign({ id }, G.crateMine(c, "me")), { day: D }); assert.strictEqual(g.worn.length, 1); P = G.fixProfile(J(P), "challenge"); assert.ok(G.crateSettle(P, SC, r, { day: D, when: "base" }).dup); assert.strictEqual(G.hatOf(P, k).d, d);
});
T("壹起下去：每個人只磨自己的；當場算、斷線回來補算，擲出來壹樣；先上去的不會因為後來才開打就磨", () => {
  const P = () => own(G, [["三層帽", 95], ["紳士帽", 95]]), crew = who => [unit("p" + who, "三層帽", {}, { owner: who }), unit("q" + who, "紳士帽", {}, { owner: who })], op = () => mk(crew("a").concat(crew("b")), { players: [{ id: "a", san: 50, skills: {} }, { id: "b", san: 50, skills: {} }] });
  for (let i = 0; i < 24; i++) { const id = "party:" + i, s = op(); G.bdAlarm(s, [], true); assert.ok(act(s, "pa", { k: "cap" }, "a").ok); const early = J(s); G.bdLeave(early, "a"); const now = P(), a = settle(now, early, id, "a"); // 甲先上去，當場算
    const end = J(early); act(end, "pb", { k: "cap" }, "b"); end.round = 5; end.over = "win"; end.settled = true; const back = P(), b = settle(back, J(end), id, "a"); assert.deepStrictEqual(J(a.worn), J(b.worn), id); assert.deepStrictEqual(J(now.hats), J(back.hats)); // 斷線的人回來才算
    const solo = P(), t = J(s); t.over = "win"; assert.deepStrictEqual(J(settle(solo, t, id, "a").worn), J(a.worn), "贏和先上去擲出來壹樣"); }
  const s = op(); G.bdLeave(s, "a"); G.bdAlarm(s, [], true); s.over = "win"; s.settled = true; assert.deepStrictEqual(lv(s, "a"), []); assert.deepStrictEqual(lv(s, "b").map(x => x.lv), ["always"]);
});
T("不磨的：試玩、試煉和劇情的房間、自由模式、還沒打開；舊的紀錄沒有這幾格也不會壞", () => {
  const k = keyOf("三層帽"), id = odds(k, true), s = mk([unit("p1", "三層帽")]); G.bdAlarm(s, [], true); act(s, "p1", { k: "cap" }); s.over = "win"; const r = Object.assign({ id }, G.crateMine(s, "me")), o = { day: D, when: "base" };
  const A = own(G, [["三層帽", 95]]); assert.deepStrictEqual(J(G.crateSettle(A, SC, r, Object.assign({ trial: true }, o)).worn), []); assert.deepStrictEqual(J(G.crateSettle(A, Object.assign({}, SC, { room: "x" }), Object.assign({}, r, { id: id + "r" }), o).worn), []); assert.strictEqual(G.hatOf(A, k).d, 95);
  const F = G.newProfile("free"); F.pepes[k] = { n: 1 }; assert.deepStrictEqual(J(G.crateSettle(F, SC, r, o).worn), []); const Q = OFF.newProfile("challenge"); Q.pepes[k] = { n: 1 }; Q.pepes[keyOf(CAP)] = { n: 1 }; const was = J(Q.hats); assert.deepStrictEqual(J(OFF.crateSettle(Q, SC, Object.assign({}, r, { hats: [{ key: k, lv: "big" }, { key: keyOf(CAP), lv: "big" }] }), o).worn), []); assert.deepStrictEqual(J(Q.hats), was);
  const old = J(r); delete old.hats; assert.deepStrictEqual(J(G.crateSettle(own(G, [["三層帽", 95]]), SC, old, o).worn), []); const gone = own(G, []); assert.deepStrictEqual(J(G.crateSettle(gone, SC, Object.assign({}, r, { id: id + "g" }), o).worn), [], "那隻已經送走了");
});
T("結算以前不能把佩佩送走、換帽子；結算照出發時記的那頂磨，不會躲掉、也不會磨到別隻", () => {
  const k = keyOf("三層帽"), id = odds(k, true), s = mk([unit("p1", "三層帽")]); G.bdAlarm(s, [], true); act(s, "p1", { k: "cap" }); s.over = "win"; s.settled = true; const r = Object.assign({ id }, G.crateMine(s, "me")), o = { day: D, when: "base" }, it = { kind: "pepe", key: k };
  const P = own(G, [["三層帽", 95]]); assert.ok(G.canGive(P, it).ok); assert.ok(G.hatDown(P, id, "v0", [k], D)); assert.ok(!G.hatDown(P, id, "v0", [k], D), "同壹場只記壹次"); assert.strictEqual(G.canGive(P, it).code, "in_cellar"); assert.ok(!G.takeGift(P, it).ok); assert.ok(/地下/.test(G.swapHat(P, k, "棒球帽", {}).reason));
  assert.strictEqual(G.canGive(G.fixProfile(J(P), "challenge"), it).code, "in_cellar", "重新整理、伺服器讀存檔都擋得到"); assert.strictEqual(G.crateSettle(P, SC, r, o).worn.length, 1); assert.ok(G.canGive(P, it).ok, "走完就能送"); assert.ok(G.swapHat(P, k, "棒球帽", {}).ok);
  // 走到壹半又收到壹隻壹樣的、帽子比較新：磨的還是帶下去那頂
  const Q = own(G, [["三層帽", 60]]); G.hatDown(Q, id, "v0", [k], D); Q.pepes[k].n = 2; G.hatGot(Q, k, 100); const g = G.crateSettle(Q, SC, r, o); assert.strictEqual(g.worn[0].from, 60); assert.deepStrictEqual(J(G.hatsOnHead(Q, k)).map(x => x.d).sort((a, b) => a - b), [60 - H.wear.big, 100]);
  // 記的那頂不在了：不磨到別隻
  const N = own(G, [["三層帽", 60]]); G.hatDown(N, id, "v0", [k], D); N.hats.list = N.hats.list.filter(x => x.on !== k); G.hatShift && N.hats.list.push({ id: ++N.hats.seq, hat: "三層帽", d: 100, on: k }); assert.deepStrictEqual(J(G.crateSettle(N, SC, r, o).worn), []);
  // 剩最後壹次的：送不走，走完就壞
  const c = keyOf(CAP), m = mk([unit("p1", CAP)]); G.bdAlarm(m, [], true); u(m, "p1").wore = "big"; m.over = "win"; const L = own(G, [[CAP, 1, true]]); G.hatDown(L, "last", "v0", [c], D); assert.strictEqual(G.canGive(L, { kind: "pepe", key: c }).code, "in_cellar"); assert.deepStrictEqual(J(G.crateSettle(L, SC, Object.assign({ id: "last" }, G.crateMine(m, "me")), o).worn).map(x => x.to), [0]);
});
T("出發記的：隔天就不擋、自己再下去蓋掉上壹場、跟壹起下去的分開記；沒戴、壞了、自由模式、還沒打開都不記", () => {
  const a = keyOf("三層帽"), b = keyOf("紳士帽"), P = own(G, [["三層帽", 95], ["紳士帽", 95], ["毛帽", 0], ["棒球帽", null]]), has = k => G.giftUses(P, "pepe", k).cellar; assert.ok(!G.hatDown(P, "z", "v0", [keyOf("毛帽"), keyOf("棒球帽")], D)); assert.ok(!P.cellar.down);
  G.hatDown(P, "x", "v0", [a], D); G.hatDown(P, "y", "party", [b], D); assert.deepStrictEqual([has(a), has(b)], [1, 1]); G.hatDown(P, "x2", "v0", [keyOf("棒球帽")], D); assert.deepStrictEqual([has(a), has(b)], [0, 1]); assert.deepStrictEqual(Object.keys(G.hatUp(P, "y")), [b]); assert.strictEqual(has(b), 0); assert.deepStrictEqual(J(G.hatUp(P, "y")), {});
  G.hatDown(P, "w", "v0", [a], "2027-01-04"); assert.strictEqual(has(a), 0, "昨天的"); assert.ok(G.hatDown(P, "w", "v0", [a], D), "走過換日：還在走就重新擋"); assert.strictEqual(has(a), 1);
  const F = G.newProfile("free"); F.pepes[a] = { n: 1 }; assert.ok(!G.hatDown(F, "x", "v0", [a], D)); const Q = OFF.newProfile("challenge"); Q.pepes[a] = { n: 1 }; assert.ok(!OFF.hatDown(Q, "x", "v0", [a], D)); assert.ok(!Q.cellar.down); P.cellar.down = "壞的"; assert.strictEqual(has(a), 0); assert.deepStrictEqual(J(G.hatUp(P, "x")), {});
});
T("壹起下去沒走完就沒有我了：那格放掉，又能送、能換；還在那壹隊的、自己下去的不動；放掉以後才算的照樣磨", () => {
  const a = keyOf("三層帽"), b = keyOf("紳士帽"), c = keyOf(CAP), has = k => G.giftUses(P, "pepe", k).cellar, P = own(G, [["三層帽", 95], ["紳士帽", 95]]); G.hatDown(P, "team1234:99", "party", [a], D); G.hatDown(P, "solo", "v0", [b], D);
  assert.ok(!G.hatFree(P, "team1234"), "還在走"); assert.deepStrictEqual([has(a), has(b)], [1, 1]); assert.ok(G.hatFree(P, ""), "散了"); assert.deepStrictEqual([has(a), has(b)], [0, 1]); assert.ok(G.canGive(P, { kind: "pepe", key: a }).ok); assert.ok(!G.hatFree(P, ""), "放過了就不用再存");
  G.hatDown(P, "team1234:99", "party", [a], D); assert.ok(G.hatFree(P, "team12"), "換到別隊了，號碼只有前面壹樣也不算"); assert.strictEqual(has(a), 0);
  const m = mk([unit("p1", CAP)]); G.bdAlarm(m, [], true); u(m, "p1").wore = "big"; m.over = "win"; const L = own(G, [[CAP, 1, true]]); G.hatDown(L, "team1234:7", "party", [c], D); G.hatFree(L, ""); assert.deepStrictEqual(J(settle(L, m, "team1234:7").worn).map(x => x.to), [0]);
  for (const bad of [undefined, null, "x", {}, [null, 1, "a"], [{ id: null, who: "party" }]]) { const Q = own(G, []); Q.cellar.down = bad; assert.doesNotThrow(() => G.hatFree(Q, "team1234")); } assert.ok(!G.hatFree(null, "")); assert.ok(!G.hatFree({}, ""));
});
T("壹起下去走到壹半離開：照用過的招磨，跟走完擲的壹樣；沒用過的不磨、沒有獎勵；同壹場不磨第二次", () => {
  const a = keyOf("三層帽"), b = keyOf("紳士帽"), c = keyOf(CAP), team = (() => { for (let i = 0; i < 400; i++) { const t = "team" + i; if (G.mulberry32(G.hashStr(`hat:${t}:9:${a}`))() * 100 < H.wearOdds) return t; } })(), id = team + ":9";
  const s = mk([unit("p1", "三層帽"), unit("p2", "紳士帽"), unit("p3", CAP)]); G.bdAlarm(s, [], true); const hats = () => G.crateMine(s, "me").hats, always = J(hats()), mine = () => own(G, [["三層帽", 95], ["紳士帽", 95], [CAP, 1, true]]), P = mine(), pct = (X, k) => G.hatOf(X, k).d;
  assert.ok(!always.some(x => x.key === a), "開打了、還沒用招"); assert.ok(G.hatDown(P, id, "party", [a, b, c], D, hats())); assert.ok(!G.hatDown(P, id, "party", [a, b, c], D, hats()), "沒有新的就不用再存"); const insp = P.insp;
  act(s, "p1", { k: "cap" }); assert.deepStrictEqual(J(hats()).find(x => x.key === a), { key: a, lv: "big" }); assert.ok(G.hatDown(P, id, "party", [a, b, c], D, hats()), "用過招就要存");
  assert.strictEqual(G.crateLeft(P, team), null, "還在走"); const R = G.fixProfile(J(P), "challenge"), w = J(G.crateLeft(P, "")); assert.deepStrictEqual(w.filter(x => x.name === "三層帽").map(x => [x.from, x.to]), [[95, 95 - H.wear.big]]); assert.deepStrictEqual([G.giftUses(P, "pepe", a).cellar, P.insp, (P.cellar.paid || []).length], [0, insp, 0]);
  if (!always.some(x => x.key === b)) assert.strictEqual(pct(P, b), 95, "沒用過招的不磨"); assert.deepStrictEqual(J(G.crateLeft(R, "")), w, "存檔再讀回來（網頁關著的時候散掉的）擲的壹樣");
  assert.strictEqual(G.crateLeft(P, ""), null, "離開兩次"); assert.ok(!G.hatDown(P, id, "party", [a, b, c], D, hats()), "同壹場不再記"); s.over = "win"; s.settled = true; const Q = mine(), full = J(settle(Q, s, id).worn); assert.deepStrictEqual(J(settle(P, s, id).worn), [], "後來又結算到，不磨第二次"); assert.deepStrictEqual(full.find(x => x.name === "三層帽"), w.find(x => x.name === "三層帽"), "跟走完磨的壹樣");
  assert.ok(G.hatDown(P, team + ":10", "party", [a], D, []), "下壹場照記"); assert.strictEqual(P.cellar.down.length, 1);
});
T("壹起下去走到壹半離開：剩最後壹次的出完招就離開也會壞；退回壹步的不算；自己下去的不歸這裡管", () => {
  const c = keyOf(CAP), L = own(G, [[CAP, 1, true]]); G.hatDown(L, "t:1", "party", [c], D, [{ key: c, lv: "big" }]); assert.deepStrictEqual(J(G.crateLeft(L, "")).map(x => [x.to, x.last]), [[0, true]]);
  const M = own(G, [[CAP, 1, true]]); G.hatDown(M, "t:1", "party", [c], D, [{ key: c, lv: "big" }]); assert.ok(G.hatDown(M, "t:1", "party", [c], D, [])); assert.deepStrictEqual(J(G.crateLeft(M, "")), []); assert.ok(G.canGive(M, { kind: "pepe", key: c }).ok);
  const V = own(G, [[CAP, 1, true]]); G.hatDown(V, "solo", "v0", [c], D); assert.strictEqual(G.crateLeft(V, ""), null); assert.ok(!G.hatDown(V, "solo", "v0", [c], D)); for (const bad of [{ id: "t:1", who: "party", use: "x" }, { id: "t:1", who: "party", hats: 3, use: { 沒有的: "big" } }]) { const Q = own(G, []); Q.cellar.down = [bad]; assert.deepStrictEqual(J(G.crateLeft(Q, "")), []); }
});
T("試煉和劇情的房間：壞了的帽子加成和代價都停，修好就回來；還沒打開照舊", () => {
  const hats = Object.keys(G.CREW_HAT).filter(h => h !== "沒有"), room = { id: "t", mood: null, color: null }, C = ["橘", "綠", "粉"], ks = l => l.map((h, i) => keyOf(h, { 顏色: C[i] })), world3 = (l, d) => own(G, l.map((h, i) => [h, h === "沒有" || h === "棒球帽" ? null : d, false, { 顏色: C[i] }]));
  const sum = (P, l) => { const t = G.teamItems(P, ks(l)); return J([G.teamPower(P, t, room).total, G.teamPower(P, t, room).notes, G.limitedFx(t)]); }, none = ["沒有", "沒有", "沒有"], zero = sum(world3(none), none); let n = 0;
  for (const h of hats) { if (!G.isUsedHat(h)) continue; const l = [h, "沒有", "沒有"], out = world3(l, 0); assert.deepStrictEqual(sum(out, l), zero, h); if (JSON.stringify(sum(world3(l, 100), l)) !== JSON.stringify(zero)) n++; assert.strictEqual(G.teamItems(out, ks(l))[0].out, true); assert.strictEqual(G.fromKey(G.teamItems(out, ks(l))[0].key).帽子, h, "樣子看 key"); }
  assert.ok(n > 5, "好的時候真的有加成"); const P = world3(["巫師帽", "沒有", "沒有"], 0); G.hatsOnHead(P, ks(["巫師帽"])[0]); P.hats.list[0].d = 85; assert.notDeepStrictEqual(sum(P, ["巫師帽", "沒有", "沒有"]), zero);
});
T("帽子壞了的，可以從帽盒拿同壹種來戴，本事回來；換回來還是壞的；好的還是不行", () => {
  const s = mk([unit("p1", "三層帽", {}, { out: true })], { players: [{ id: "me", san: 50, skills: {}, rack: ["三層帽"] }] }), p = u(s, "p1"), was = J(p); assert.ok(G.bdCanHat(s, "me"), "盒子裡只有同壹種也能開"); assert.ok(act(s, "p1", { k: "hat", hat: "三層帽" }).ok); assert.strictEqual(p.left.cap, u(mk([unit("p1", "三層帽")]), "p1").left.cap); assert.ok(p.left.cap > 0); assert.deepStrictEqual(J(p.hat), J(G.crewHat("三層帽")));
  const back = J(s); assert.ok(act(back, "p1", { k: "hat", hat: "" }).ok); assert.deepStrictEqual(J(u(back, "p1")), was); G.bdAlarm(s, [], true); assert.ok(act(s, "p1", { k: "cap" }).ok); assert.deepStrictEqual(lv(s), [], "用的是盒子那頂，不磨自己的");
  const ok = mk([unit("p1", "三層帽")], { players: [{ id: "me", san: 50, skills: {}, rack: ["三層帽"] }] }); assert.ok(!G.bdCanHat(ok, "me")); assert.strictEqual(act(mk([unit("p1", "三層帽"), unit("p2", "沒有")]), "p1", { k: "hat", hat: "三層帽" }).why, W.samehat);
});
console.log(`地下磨帽子：${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
