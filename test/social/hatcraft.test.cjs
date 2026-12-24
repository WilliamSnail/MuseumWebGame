// 帽子要素材才造得出來、壹頂壹頂記（shared/social/hatcraft.js，決定 0231）：node test/social/hatcraft.test.cjs（npm test 也會跑）
// 最重要的壹條：不管走哪條路，帽子總數（手上＋頭上）只有寫明的那幾條會變。最後面有壹個隨便走 1,500 步的。
// 關著（NUM.hats.open 是 false）的時候跟以前壹樣，也要測：打開以後出事，就是關回去。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
const J = x => JSON.parse(JSON.stringify(x));
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const world = open => { const G = load(); G.NUM.hats.open = open; G.setNowClock(() => Date.parse("2026-12-24T04:00:00Z")); return G; };
const ON = world(true), OFF = world(false), H = ON.NUM.hats;
const DAY = "2026-12-24", CAP = ON.capItems()[0].opt, CAP_ID = ON.capItems()[0].id;
const pick = (o = {}) => Object.assign({ 稀有度: "普通", 心情: "開心", 顏色: "綠", 帽子: "沒有", 姿勢: "站著" }, o);
const fresh = (G = ON) => { const P = G.newProfile("challenge"); P.insp = 999; P.sanity = 90; G.ensureDay(P, DAY); return P; };
const open = (G, P, ...hats) => { hats.forEach(h => { if (!P.unlocked.帽子.includes(h)) P.unlocked.帽子.push(h); }); G.sortUnlocked(P, "帽子"); return P; }; // 直接打開，不送帽子
const bag = (P, cloth, clasp = 0) => { P.story = P.story || {}; P.story.bag = Object.assign({}, cloth ? { [ON.HAT_MATS.cloth]: cloth } : {}, clasp ? { [ON.HAT_MATS.clasp]: clasp } : {}); return P; };
const make = (G, P, hat, natural = 50, o = {}) => G.finishMake(P, pick(Object.assign({ 帽子: hat }, o.pick)), Object.assign({ natural }, o.res));
const reload = (G, P) => G.fixProfile(J(P), "challenge");
const HAT_AT = ON.CATS.indexOf("帽子"), used = ON.allOpts("帽子").filter(h => ON.isUsedHat(h));
// 帽子總數：自己加，不叫規則裡的 hatCount
const sum = (G, P) => Object.entries(P.limited.stock).reduce((n, [h, k]) => n + (used.includes(h) ? k : 0), 0) + Object.entries(P.pepes).reduce((n, [k, e]) => n + (used.includes(k.split("|")[HAT_AT]) ? e.n : 0), 0);
// 數量和編號那壹份對得起來
function tidy(G, P) {
  used.forEach(h => assert.strictEqual(G.hatsInHand(P, h).length, G.isUsedHat(h) ? G.hatCount(P, h).hand : 0, `手上的「${h}」對不起來`));
  Object.keys(P.pepes).forEach(k => { if (G.isUsedHat(G.hatOfKey(k))) assert.strictEqual(G.hatsOnHead(P, k).length, P.pepes[k].n, `${k} 頭上的對不起來`); });
  const ids = P.hats.list.map(x => x.id); assert.strictEqual(new Set(ids).size, ids.length, "編號重複");
  assert.ok(P.hats.list.every(x => x.d >= 0 && x.d <= 100 && x.id <= P.hats.seq));
}

// ---------- 還沒打開：跟以前壹樣 ----------
T("上線的設定打開了；棒球帽和不戴永遠不用耗", () => {
  assert.strictEqual(load().NUM.hats.open, true);
  assert.deepStrictEqual(J(H.free), ["沒有", "棒球帽"]);
  H.free.forEach(h => assert.ok(ON.allOpts("帽子").includes(h) && !ON.isUsedHat(h)));
  assert.strictEqual(used.length, ON.allOpts("帽子").length - H.free.length);
});
T("還沒打開：只有九頂要用掉，別的壹直做；不送初始帽子、解開不送、不磨", () => {
  const P = open(OFF, fresh(OFF), "皇冠", CAP);
  for (let i = 0; i < 3; i++) assert.strictEqual(OFF.fromKey(make(OFF, P, "皇冠").key).帽子, "皇冠");
  assert.strictEqual(OFF.canMake(P, pick({ 帽子: "皇冠" })).ok, true); assert.strictEqual(OFF.hatNeed(P, "皇冠"), null);
  assert.strictEqual(OFF.canMake(P, pick({ 帽子: CAP })).ok, false);
  P.limited.stock[CAP] = 1; // 以前的存檔就長這樣
  const r = make(OFF, P, CAP);
  assert.strictEqual(OFF.fromKey(r.key).帽子, CAP); assert.strictEqual(P.limited.stock[CAP], undefined);
  assert.strictEqual(OFF.hatsOnHead(P, r.key)[0].d, 100);
  const Q = reload(OFF, open(OFF, fresh(OFF), "巫師帽")); assert.strictEqual(Q.hats.v, undefined, "還沒打開不能記「送過了」"); assert.strictEqual(OFF.hatCount(Q, "巫師帽").hand, 0);
  OFF.grantOption(Q, "帽子", "毛帽", "mutant"); assert.strictEqual(OFF.hatCount(Q, "毛帽").hand, 0);
  assert.strictEqual(OFF.grantLimited(open(OFF, Q, "館員帽"), "hat-curator", DAY).dup, true, "又拿到同壹頂：照舊換靈感");
});
T("還沒打開：委託出的題跟以前壹樣（帽子那壹關不擋）", () => OFF.allOpts("帽子").filter(h => h !== CAP && !OFF.isCapMat(h)).forEach(h => assert.ok(OFF.hatReach(fresh(OFF), h))));

// ---------- 做壹隻 ----------
T("做壹隻：手上少壹頂、頭上多壹頂、磨掉壹次；用剩最少但還夠的", () => {
  const P = open(ON, fresh(), "皇冠"); const a = ON.hatAdd(P, "皇冠", 60), b = ON.hatAdd(P, "皇冠", 90), c = ON.hatAdd(P, "皇冠", H.make - 1);
  assert.strictEqual(ON.hatFor(P, "皇冠").id, a.id);
  const r = make(ON, P, "皇冠"); assert.deepStrictEqual(J(ON.hatsOnHead(P, r.key)), [{ id: a.id, d: 60 - H.make }]); assert.strictEqual(sum(ON, P), 3);
  const r2 = make(ON, P, "皇冠", 50, { res: { hat: c.id } }); assert.strictEqual(r2.noHat, null); assert.ok(ON.hatsOnHead(P, r2.key).some(x => x.id === b.id), "指定的那頂不夠，換用夠的");
  assert.strictEqual(ON.canMake(P, pick({ 帽子: "皇冠" })).ok, false, "剩的那頂不夠磨");
  assert.ok(ON.hatWhy(P, "皇冠").includes(`${H.make}%`)); tidy(ON, P);
});
T("壹頂 100% 的可以指定用哪壹頂", () => {
  const P = open(ON, fresh(), "皇冠"); ON.hatAdd(P, "皇冠", 50); const b = ON.hatAdd(P, "皇冠", 100);
  const r = make(ON, P, "皇冠", 50, { res: { hat: b.id } }); assert.deepStrictEqual(J(ON.hatsOnHead(P, r.key)), [{ id: b.id, d: 100 - H.make }]);
});
T("手上沒有就不能做；擲到壹半帽子沒了，做出來不戴，也說是哪壹頂", () => {
  const P = open(ON, fresh(), "皇冠"), can = ON.canMake(P, pick({ 帽子: "皇冠" }));
  assert.strictEqual(can.ok, false); assert.ok(can.reason.includes(`帽布 ${H.cost.皇冠.cloth}`), can.reason);
  const r = make(ON, P, "皇冠"); assert.strictEqual(r.noHat, "皇冠"); assert.strictEqual(ON.fromKey(r.key).帽子, "沒有"); assert.strictEqual(r.pick.帽子, "沒有"); assert.strictEqual(sum(ON, P), 0);
  assert.strictEqual(make(ON, P, "棒球帽").noHat, null);
});
T("做壞：帽子回到手上、不磨，失敗作沒有戴；修復台修好也不會多壹頂", () => {
  const P = open(ON, fresh(), "皇冠"); ON.hatAdd(P, "皇冠", 60);
  const r = make(ON, P, "皇冠", 99); assert.ok(r.failed); assert.strictEqual(ON.fromKey(r.key).帽子, "沒有"); assert.strictEqual(ON.hatsInHand(P, "皇冠")[0].d, 60);
  P.upgrades.repair = true; P.skills = Object.assign({}, P.skills, { 手工藝: 100 }); for (let i = 0; i < 40 && !P.repaired[r.key]; i++) { P.insp = 99; ON.repairFailed(P, r.key); }
  assert.ok(P.repaired[r.key]); assert.strictEqual(sum(ON, P), 1);
});
T("自由模式：不記、不扣、不磨", () => {
  const F = ON.fixProfile(ON.newProfile("free"), "free"); const r = ON.finishMake(F, pick({ 帽子: "皇冠" }), {});
  assert.strictEqual(ON.fromKey(r.key).帽子, "皇冠"); assert.strictEqual(r.noHat, null); assert.deepStrictEqual(J(F.hats.list), []); assert.strictEqual(ON.craftHat(F, "皇冠").ok, false); assert.strictEqual(ON.canMake(F, pick({ 帽子: "皇冠" })).ok, true);
});

// ---------- 造、修 ----------
T("造壹頂：照配方扣；帽扣不夠用帽布抵；不夠就不動", () => {
  const P = bag(open(ON, fresh(), "皇冠", "毛帽"), 2, 1), B = H.cost.base;
  assert.ok(ON.craftHat(P, "皇冠").ok); assert.deepStrictEqual(J(ON.hatHave(P)), { cloth: 0, clasp: 1 }); assert.strictEqual(ON.hatsInHand(P, "皇冠")[0].d, 100);
  const no = ON.craftHat(P, "毛帽"); assert.strictEqual(no.ok, false); assert.deepStrictEqual(J(ON.hatHave(P)), { cloth: 0, clasp: 1 }); assert.strictEqual(sum(ON, P), 1);
  bag(P, B.cloth + B.clasp * H.claspCloth); assert.strictEqual(ON.hatNeed(P, "毛帽").swap, B.clasp); assert.ok(ON.craftHat(P, "毛帽").ok); assert.deepStrictEqual(J(P.story.bag), {}, "用完的拿掉");
  bag(P, 9, 9); assert.ok(ON.craftHat(P, "毛帽").ok); assert.deepStrictEqual(J(ON.hatHave(P)), { cloth: 9 - B.cloth, clasp: 9 - B.clasp }); tidy(ON, P);
});
T("沒解開的、九頂、棒球帽不能造", () => { const P = bag(open(ON, fresh(), CAP), 99, 99); ["皇冠", CAP, "棒球帽", "沒有", "沒有這頂"].forEach(h => assert.strictEqual(ON.craftHat(P, h).ok, false, h)); assert.strictEqual(sum(ON, P), 0); });
T("修：不管剩多少都補滿；滿的、九頂、沒帽布不修", () => {
  const P = bag(open(ON, fresh(), "皇冠", CAP), H.mend * 2); const a = ON.hatAdd(P, "皇冠", 0), b = ON.hatAdd(P, "皇冠"), c = ON.hatAdd(P, CAP, 10);
  const r = ON.mendHat(P, a.id); assert.ok(r.ok && r.from === 0); assert.strictEqual(ON.hatHave(P).cloth, H.mend);
  assert.strictEqual(ON.mendHat(P, b.id).ok, false); assert.strictEqual(ON.mendHat(P, c.id).ok, false); assert.strictEqual(ON.mendHat(P, 999).ok, false); assert.strictEqual(ON.hatHave(P).cloth, H.mend);
  const k = make(ON, P, "皇冠").key, on = ON.hatsOnHead(P, k)[0]; assert.strictEqual(on.d, 100 - H.make); assert.ok(ON.mendHat(P, on.id).ok, "戴著的也能修"); assert.strictEqual(ON.mendHat(P, a.id).ok, false);
});
T("畫面要的：每壹頂剩幾 %、在哪、能不能修、做新的變幾 %", () => {
  const P = bag(open(ON, fresh(), "皇冠", CAP), 1), a = ON.hatAdd(P, "皇冠", 85), b = ON.hatAdd(P, "皇冠", 10), old = ON.pepeKey(pick({ 帽子: "皇冠", 顏色: "黑" }));
  P.pepes[old] = { n: 1, s: 1, d: DAY }; const L = ON.hatList(P, "皇冠");
  const no = { last: false, again: null }; assert.deepStrictEqual(J(L), [{ id: a.id, hat: "皇冠", d: 85, on: null, fix: true, why: "", never: false, to: 85 - H.make, ...no }, { id: b.id, hat: "皇冠", d: 10, on: null, fix: true, why: "", never: false, to: null, ...no }, { id: 0, hat: "皇冠", d: H.old, on: old, fix: false, why: "這頂還是滿的，不用修", never: false, to: 100 - H.make, ...no }]);
  P.story.bag = {}; assert.strictEqual(ON.hatList(P, "皇冠")[0].why, "帽布不夠：要 1，還差 1；帽扣不夠：要 1，還差 1"); bag(P, 0, 1); assert.ok(ON.hatList(P, "皇冠")[0].fix, "只有帽扣也能修"); P.story.bag = {};
  const k = make(ON, P, "皇冠").key; assert.strictEqual(ON.hatOf(P, k).d, 85 - H.make); assert.strictEqual(ON.hatOf(P, k).on, k); assert.strictEqual(ON.hatOf(P, make(ON, P, "棒球帽").key), null);
  ON.hatAdd(P, CAP, 40); const c = ON.hatList(P, CAP)[0]; assert.ok(c.never && !c.fix && c.why); assert.strictEqual(ON.hatAfter(85), 85 - H.make); assert.strictEqual(ON.hatAfter(H.make - 1), null);
  assert.deepStrictEqual(J(ON.hatList(P, "棒球帽")), []); assert.ok(H.low > 0 && H.low < 100);
});
T("壹次修好幾頂：要嘛全修、要嘛都不動；滿的和九頂跳過；差幾塊會說", () => {
  const P = bag(open(ON, fresh(), "皇冠", CAP), 1); [40, 0, 100].forEach(d => ON.hatAdd(P, "皇冠", d)); ON.hatAdd(P, CAP, 0); const all = () => [...ON.hatList(P, "皇冠"), ...ON.hatList(P, CAP)];
  const no = ON.mendHats(P, all()); assert.deepStrictEqual([no.ok, no.short, no.n], [false, 1, 2]); assert.ok(no.reason.includes("還差 1")); assert.deepStrictEqual(J(ON.hatsInHand(P, "皇冠").map(x => x.d)), [0, 40, 100]); assert.strictEqual(ON.hatHave(P).cloth, 1);
  bag(P, 5); const r = ON.mendHats(P, [...all(), ...all()]); assert.deepStrictEqual([r.ok, r.n, r.paid.cloth], [true, 2, 2 * H.mend], "同壹頂給兩次只算壹次"); assert.strictEqual(ON.hatHave(P).cloth, 5 - 2 * H.mend); assert.ok(ON.hatsInHand(P, "皇冠").every(x => x.d === 100)); assert.strictEqual(ON.hatsInHand(P, CAP)[0].d, 0);
  assert.strictEqual(ON.mendHats(P, all()).ok, false); assert.strictEqual(ON.mendHats(P, []).ok, false); tidy(ON, P);
});
T("修理自己選帽布或帽扣：沒選就是帽布；只扣選的那種，不夠就不修，不會自己換", () => {
  const P = bag(open(ON, fresh(), "皇冠", CAP), 0, 5), all = () => ON.hatList(P, "皇冠"), left = () => J(ON.hatHave(P)); [40, 0].forEach(d => ON.hatAdd(P, "皇冠", d)); ON.hatAdd(P, CAP, 10);
  assert.strictEqual(H.make, 50); assert.strictEqual(H.mend, 1); assert.strictEqual(H.mendClasp, 1);
  assert.deepStrictEqual(J(ON.hatMendCost(P, 2)), { cloth: { need: 2, have: 0, short: 2, ok: false }, clasp: { need: 2, have: 5, short: 0, ok: true } });
  const no = ON.mendHats(P, all()); assert.deepStrictEqual([no.ok, no.by, no.short], [false, "cloth", 2]); assert.ok(no.reason.startsWith("帽布不夠")); assert.strictEqual(ON.mendHat(P, all()[0].id).ok, false); assert.deepStrictEqual(left(), { cloth: 0, clasp: 5 }, "沒選帽扣就不能花掉");
  for (const by of ["button", "toString", ""]) assert.strictEqual(ON.mendHats(P, all(), by).ok, false, "不認得的不修"); assert.deepStrictEqual(left(), { cloth: 0, clasp: 5 });
  const r = ON.mendHats(P, all(), "clasp"); assert.deepStrictEqual(J([r.ok, r.by, r.n, r.paid]), [true, "clasp", 2, { cloth: 0, clasp: 2 }]); assert.deepStrictEqual(left(), { cloth: 0, clasp: 3 }); assert.ok(all().every(x => x.d === 100));
  bag(P, 4, 1); P.hats.list.filter(x => x.hat === "皇冠").forEach(x => { x.d = 5; }); const few = ON.mendHats(P, all(), "clasp"); assert.deepStrictEqual([few.ok, few.short], [false, 1]); assert.ok(few.reason.startsWith("帽扣不夠")); assert.deepStrictEqual(left(), { cloth: 4, clasp: 1 });
  const one = ON.mendHat(P, all()[0].id, null, "clasp"); assert.deepStrictEqual(J([one.ok, one.from, one.paid]), [true, 5, { cloth: 0, clasp: 1 }]); assert.deepStrictEqual(left(), { cloth: 4, clasp: 0 });
  bag(P, 9, 9); assert.strictEqual(ON.mendHat(P, ON.hatsInHand(P, CAP)[0].id, null, "clasp").ok, false, "九頂用帽扣也不能修"); tidy(ON, P);
});
T("以前做的佩佩頭上那頂也修得到（old 之後調低的話）", () => {
  const P = bag(open(ON, fresh(), "皇冠"), 3), k = ON.pepeKey(pick({ 帽子: "皇冠" })), was = H.old; P.pepes[k] = { n: 2, s: 1, d: DAY };
  H.old = 30; try { assert.strictEqual(ON.hatOf(P, k).fix, true); assert.ok(ON.mendHat(P, 0, k).ok); assert.deepStrictEqual(J(ON.hatsOnHead(P, k).map(x => x.d)), [100, 30]); assert.strictEqual(ON.mendHat(P, 0).ok, false); tidy(ON, P); } finally { H.old = was; }
});
T("每壹頂都有再拿壹頂的路：九頂寫著怎麼拿，其他的都造得出來", () => used.forEach(h => {
  const cap = ON.capItems().find(x => x.opt === h); if (cap) { assert.ok(ON.capHow(cap.id, true), h); return; }
  const P = bag(open(ON, fresh(), h), 99, 99); assert.ok(ON.craftHat(P, h).ok, h); assert.ok(ON.hatNeedText(h).startsWith("帽布 "), h);
}));
T("做完那壹刻的字：還能不能再做，跟規則壹樣；鴨舌帽不寫修", () => {
  for (const d of [0, 1, H.make - 1, H.make, 100]) { const t = ON.hatMadeText("皇冠", d); assert.strictEqual(/不能再做新的/.test(t), ON.hatAfter(d) === null, d + "：" + t); assert.strictEqual(t.includes(ON.hatMendText()), d === 0, t); }
  const cap = used.find(ON.isCapMat); for (const d of [0, 1, H.last, H.last + 1, 100]) { const t = ON.hatMadeText(cap, d); assert.ok(!/修/.test(t), t); assert.strictEqual(/還能做最後壹隻/.test(t), d > 0 && d <= H.last, d + "：" + t); }
  assert.strictEqual(ON.hatMadeText(cap, 1, true), "剩最後壹次。");
});
T("帽布、帽扣不會被兌換所拿去換週章，也不會出現在能直接用的道具裡", () => {
  const P = bag(fresh(), 9, 9); assert.strictEqual(ON.matCount(P), 0); assert.strictEqual(ON.passBag(P).total, 0);
  Object.values(ON.HAT_MATS).forEach(id => { assert.ok(ON.STORY_ITEMS[id] && ON.itemDesc(id)); assert.strictEqual(ON.itemUsable(P, id).ok, false); });
});

// ---------- 解開、舊存檔 ----------
T("解開的當下送壹頂：花靈感、直接給、神話夠了，都只送壹次；九頂不送", () => {
  const P = fresh(); Object.assign(P, { insp: 999, done: 99, myth: 99 }); P.badges = Object.fromEntries(ON.BADGES.map(b => [b.id, DAY])); P.seen = Object.fromEntries(ON.EXHIBITS.map(e => [e.id, 1]));
  assert.ok(ON.doUnlock(P, "帽子", "巫師帽").ok); assert.strictEqual(ON.hatCount(P, "巫師帽").hand, H.unlock); assert.strictEqual(ON.doUnlock(P, "帽子", "巫師帽").ok, false);
  ON.grantOption(P, "帽子", "毛帽", "mutant"); ON.grantOption(P, "帽子", "毛帽", "mutant"); assert.strictEqual(ON.hatCount(P, "毛帽").hand, H.unlock);
  ON.mythUnlocks(P); ON.mythUnlocks(P); assert.strictEqual(ON.hatCount(P, "觸手帽").hand, H.unlock);
  ON.grantOption(P, "帽子", CAP, "deed"); assert.strictEqual(ON.hatCount(P, CAP).hand, 0); tidy(ON, P);
});
T("打開那天：解開過的各送壹頂，只送壹次；九頂、不用耗的不送，九頂原本那份還在", () => {
  const P = J(open(OFF, fresh(OFF), "巫師帽", "皇冠", CAP)); P.limited.stock[CAP] = 1; delete P.hats; // 12-24 以前的存檔
  const A = reload(ON, P); ["巫師帽", "皇冠"].forEach(h => assert.strictEqual(ON.hatCount(A, h).hand, H.start, h)); assert.strictEqual(ON.hatCount(A, CAP).hand, 1); assert.strictEqual(ON.hatCount(A, "棒球帽").hand, 0); assert.strictEqual(A.hats.v, 1);
  const B = reload(ON, A); assert.strictEqual(sum(ON, B), sum(ON, A)); make(ON, B, "皇冠"); const C = reload(ON, B); assert.strictEqual(ON.hatCount(C, "皇冠").hand, 0, "用完了不能再送"); tidy(ON, C);
  const D = reload(ON, reload(OFF, P)); assert.strictEqual(ON.hatCount(D, "皇冠").hand, H.start, "還沒打開時讀過的，打開那天照樣送");
});
T("說明卡：送過的才要看，看過就不再跳；換裝置、重讀都記得；新玩家、自由模式、關著的不跳", () => {
  const P = J(open(OFF, fresh(OFF), "巫師帽", "皇冠", CAP)); delete P.hats; const A = reload(ON, P); assert.strictEqual(ON.hatGift(A), 2 * H.start); assert.strictEqual(ON.hatGift(reload(ON, A)), 2 * H.start, "還沒看，下次照跳");
  make(ON, A, "皇冠"); assert.strictEqual(ON.hatGift(A), 2 * H.start, "寫的是送了幾頂，不是手上剩幾頂"); ON.hatGiftSeen(A); assert.strictEqual(ON.hatGift(A), 0); assert.strictEqual(ON.hatGift(reload(ON, reload(ON, A))), 0);
  assert.deepStrictEqual([ON.hatGift(fresh()), ON.hatGift(ON.newProfile("free")), ON.hatGift(null), OFF.hatGift(reload(OFF, P)), ON.hatGift(reload(ON, Object.assign(J(open(OFF, fresh(OFF))), { hats: undefined })))], [0, 0, 0, 0, 0]);
});
T("新開的博物館不會多送：打開以後才解開的只有解開送的那壹頂", () => {
  const P = fresh(); ON.grantOption(P, "帽子", "皇冠", "x"); assert.strictEqual(ON.hatCount(reload(ON, P), "皇冠").hand, H.unlock);
});
T("以前做的佩佩，頭上的帽子從 NUM.hats.old 算", () => {
  const P = open(ON, fresh(), "皇冠"), k = ON.pepeKey(pick({ 帽子: "皇冠" })); P.pepes[k] = { n: 2, s: 1, d: DAY }; ON.hatAdd(P, "皇冠"); make(ON, P, "皇冠");
  assert.deepStrictEqual(J(ON.hatsOnHead(P, k).map(x => x.d)), [H.old, H.old, 100 - H.make]); tidy(ON, reload(ON, P));
});
T("還開著舊網頁的人：用掉壹頂、送走壹隻，回來以後數量照舊網頁的，不多也不少", () => {
  const P = open(ON, fresh(), "皇冠"); for (let i = 0; i < 3; i++) ON.hatAdd(P, "皇冠"); const k = make(ON, P, "皇冠").key; // 手上 2、頭上 1
  P.limited.stock.皇冠 = 1; P.pepes[k].n = 2; const A = reload(ON, P); assert.deepStrictEqual(J(ON.hatCount(A, "皇冠")), { hand: 1, worn: 2 }); tidy(ON, A);
  delete A.pepes[k]; const B = reload(ON, A); assert.deepStrictEqual(J(ON.hatCount(B, "皇冠")), { hand: 1, worn: 0 }); tidy(ON, B);
  B.limited.stock.皇冠 = 3; assert.strictEqual(ON.hatsInHand(B, "皇冠").length, 3); tidy(ON, B);
});
T("壞掉的紀錄丟掉，不會把遊戲弄壞；數量還是對的", () => {
  const P = open(ON, fresh(), "皇冠"); ON.hatAdd(P, "皇冠", 70); const base = J(P);
  [null, 5, [], { list: 3 }, { list: [null, 1, { id: 1 }, { id: "x", d: 5 }, { id: 2, hat: "沒有這頂", d: 5, on: null }, { id: 3, hat: "皇冠", d: 999, on: null }, { id: 3, hat: "皇冠", d: 5, on: null }] }].forEach(bad => { const Q = reload(ON, Object.assign(J(base), { hats: bad && bad.list ? Object.assign({ v: 1 }, bad) : bad })); tidy(ON, Q); assert.ok(ON.hatCount(Q, "皇冠").hand >= 1); });
});
T("簽到、特展又拿到同壹頂：手上多壹頂，不是換靈感", () => { const P = fresh(); ON.grantLimited(P, "hat-curator", DAY); const n = P.insp, g = ON.grantLimited(P, "hat-curator", DAY); assert.strictEqual(g.dup, false); assert.strictEqual(g.n, 1); assert.strictEqual(P.insp, n); assert.strictEqual(ON.hatCount(P, "館員帽").hand, H.unlock + 1); });

// ---------- 融合 ----------
const parents = (P, hat) => { ["紅", "藍"].forEach(c => { P.pepes[ON.pepeKey(pick({ 帽子: hat, 顏色: c }))] = { n: 1, s: 1, d: DAY }; }); return ["紅", "藍"].map(c => ({ kind: "pepe", key: ON.pepeKey(pick({ 帽子: hat, 顏色: c })) })); };
const fixedDice = v => ON.setRng(() => v); // 0.01＝每壹類都照爸爸；0.95＝突變
const fuse = (P, hat, opt) => { const [a, b] = parents(P, hat); P.day.fusions = 0; P.day.pairs = {}; const f = ON.startFusion(P, a, b, opt); assert.ok(f.ok, f.reason); return ON.finishMake(P, f.child, { natural: 50, fusion: { blood: 0, title: f.title } }); };
T("融合：遺傳到帽子就用掉手上壹頂、照做新的磨；手上沒有就不戴；可以說不要用我的帽子", () => {
  fixedDice(0.01);
  const P = open(ON, fresh(), "皇冠"); ON.hatAdd(P, "皇冠"); ON.hatAdd(P, "皇冠"); parents(P, "皇冠"); const n = sum(ON, P);
  const no = fuse(P, "皇冠", { noHat: true }); assert.strictEqual(ON.fromKey(no.key).帽子, "沒有"); assert.strictEqual(no.noHat, null); assert.strictEqual(ON.hatCount(P, "皇冠").hand, 2);
  const yes = fuse(P, "皇冠"); assert.strictEqual(ON.fromKey(yes.key).帽子, "皇冠"); assert.strictEqual(ON.hatCount(P, "皇冠").hand, 1); assert.ok(ON.hatsOnHead(P, yes.key).some(x => x.d === 100 - H.make));
  fuse(P, "皇冠"); const none = fuse(P, "皇冠"); assert.strictEqual(none.noHat, "皇冠"); assert.strictEqual(ON.fromKey(none.key).帽子, "沒有"); assert.strictEqual(sum(ON, P), n, "融合不會多出帽子"); tidy(ON, P);
  ON.setRng(null);
});
T("融合突變出沒解開的帽子：解開送的那頂剛好給牠戴；說不要用就留在手上", () => {
  fixedDice(0.95); const mut = ON.partOf("帽子").options.find(o => o.mutant).name;
  const P = fresh(), r = fuse(P, "沒有"); assert.ok(P.unlocked.帽子.includes(mut)); assert.strictEqual(ON.fromKey(r.key).帽子, mut); assert.deepStrictEqual(J(ON.hatCount(P, mut)), { hand: H.unlock - 1, worn: 1 });
  const Q = fresh(), q = fuse(Q, "沒有", { noHat: true }); assert.ok(Q.unlocked.帽子.includes(mut)); assert.strictEqual(ON.fromKey(q.key).帽子, "沒有"); assert.strictEqual(ON.hatCount(Q, mut).hand, H.unlock); ON.setRng(null);
});
T("兩個人壹起融合：各用各的，手上沒有的那個人的小孩沒戴；各自能說不要用", () => {
  fixedDice(0.2); // 照爸爸，稀有度那顆擲出 22
  const run = (na, nb, opt) => { const A = open(ON, fresh(), "皇冠"), B = open(ON, fresh(), "皇冠"); for (let i = 0; i < na; i++) ON.hatAdd(A, "皇冠"); for (let i = 0; i < nb; i++) ON.hatAdd(B, "皇冠"); const a = parents(A, "皇冠")[0], b = parents(B, "皇冠")[1], n = [sum(ON, A), sum(ON, B)]; const r = ON.fuseTogether(A, a, B, b, opt); assert.ok(r.ok, r.reason); assert.deepStrictEqual([sum(ON, A), sum(ON, B)], n); tidy(ON, A); tidy(ON, B); return [r.a.made, r.b.made].map(m => ON.fromKey(m.key).帽子); };
  assert.deepStrictEqual(run(1, 0), ["皇冠", "沒有"]); assert.deepStrictEqual(run(1, 1, { a: { noHat: true } }), ["沒有", "皇冠"]); ON.setRng(null);
});

T("兩個人壹起融合：壹個人的存檔還是舊的（還沒開過新網頁），先整理就戴得到打開那天送的", () => {
  const raw = () => { const S = OFF.newSave(), P = S.profiles.challenge = open(OFF, fresh(OFF), "皇冠"); P.pepes[OFF.pepeKey(pick({ 帽子: "皇冠", 顏色: "藍" }))] = { n: 1, perfect: false, s: 1, d: DAY }; delete P.hats; return JSON.stringify(S); };
  const run = tidyUp => { fixedDice(0.2); const SA = ON.migrateSave(JSON.parse(raw())), SB = tidyUp(JSON.parse(raw())), A = SA.profiles.challenge, B = SB.profiles.challenge, k = Object.keys(B.pepes)[0], a = parents(A, "皇冠")[0]; const r = ON.fuseTogether(A, a, B, { kind: "pepe", key: k }); assert.ok(r.ok, r.reason); ON.setRng(null); return [ON.fromKey(r.b.made.key).帽子, ON.hatCount(B, "皇冠").hand, SB.need]; };
  assert.deepStrictEqual(run(ON.migrateSave), ["皇冠", H.start - 1, load().NUM.need], "送的那頂給小孩戴；存檔也記上「要新網頁」"); assert.strictEqual(run(s => s)[0], "沒有", "沒整理就戴不到：這就是要修的");
  const src = require("fs").readFileSync(require("path").join(__dirname, "../../functions/coop/party.js"), "utf8"); assert.strictEqual(src.split("migrateSave(JSON.parse(").length, 3, "兩個人的存檔都要先整理");
});

// ---------- 送禮 ----------
T("存檔還是舊的就先收到館友送的：收到的在，打開那天送的也照樣拿得到", () => {
  const A = open(ON, fresh(), "皇冠"); ON.hatAdd(A, "皇冠", 70); const key = make(ON, A, "皇冠").key, hat = ON.hatTake(A, key);
  const B = open(OFF, fresh(OFF), "皇冠", "巫師帽"); delete B.hats; B.pepes[key] = { n: 1, perfect: false, s: 9, d: DAY }; ON.hatGot(B, key, hat && hat.d != null ? hat.d : hat); assert.ok(!B.hats || !B.hats.v, "伺服器先寫的不能當作送過了");
  const Q = reload(ON, B); assert.deepStrictEqual(["皇冠", "巫師帽"].map(x => ON.hatCount(Q, x).hand), [H.start, H.start]); assert.strictEqual(ON.hatCount(Q, "皇冠").worn, 1); tidy(ON, Q);
});
T("送給館友：帽子帶著剩幾 % 走，收到的壹樣；送來送去不會變新", () => {
  const A = open(ON, fresh(), "皇冠"), B = fresh(); ON.hatAdd(A, "皇冠"); const k = make(ON, A, "皇冠").key, d = 100 - H.make;
  const g = ON.takeGift(A, { kind: "pepe", key: k }); assert.strictEqual(g.gift.hat, d); assert.strictEqual(sum(ON, A), 0); assert.deepStrictEqual(J(ON.cleanGiftItem(g.gift)), J(g.gift));
  assert.ok(ON.sendMail(B, { id: "m1", title: "x", gift: { pepe: g.gift } }, DAY)); assert.ok(ON.claimMail(B, "m1", DAY)); assert.strictEqual(ON.hatsOnHead(B, k)[0].d, d); assert.strictEqual(sum(ON, B), 1); tidy(ON, B);
  assert.strictEqual(B.unlocked.帽子.includes("皇冠"), false, "收到不算解開"); assert.strictEqual(ON.takeGift(B, { kind: "pepe", key: k }).gift.hat, d);
});
T("好幾隻疊在壹起：送出去的是最完整的那頂；沒戴、棒球帽的不多寫；以前寄的信當以前做的", () => {
  const P = open(ON, fresh(), "皇冠"); [100, 60].forEach(d => ON.hatAdd(P, "皇冠", d)); make(ON, P, "皇冠"); const k = make(ON, P, "皇冠").key;
  assert.strictEqual(ON.takeGift(P, { kind: "pepe", key: k }).gift.hat, 100 - H.make); assert.deepStrictEqual(J(ON.hatsOnHead(P, k).map(x => x.d)), [60 - H.make]);
  const b = make(ON, P, "棒球帽").key; assert.ok(!("hat" in ON.takeGift(P, { kind: "pepe", key: b }).gift));
  const Q = fresh(); ON.putGift(Q, { kind: "pepe", key: k }, DAY); assert.strictEqual(ON.hatsOnHead(Q, k)[0].d, H.old); ON.putGift(Q, { kind: "pepe", key: k, hat: 9999 }, DAY); assert.strictEqual(ON.hatsOnHead(Q, k)[1].d, H.old, "亂寫的不收");
});

T("手上全部的清單：不分種類，壞了的也列，剩最少的在前面；頭上的、不用記的不列；重讀不變", () => {
  const P = bag(open(ON, fresh(), "皇冠", "巫師帽", CAP), 1); [["皇冠", 100], ["巫師帽", 0], [CAP, 30], ["皇冠", 60]].forEach(([h, d]) => ON.hatAdd(P, h, d)); const k = make(ON, P, "皇冠").key;
  const L = ON.hatHand(P); assert.deepStrictEqual(J(L.map(x => [x.hat, x.d])), [["巫師帽", 0], [CAP, 30], ["皇冠", 100]]); assert.deepStrictEqual(J(L[2]), J(ON.hatList(P, "皇冠")[0]), "格式跟 hatList 壹樣"); assert.ok(L[1].again.ok && L[1].never && L[0].fix); assert.ok(P.pepes[k]);
  assert.deepStrictEqual(J(ON.hatHand(reload(ON, P))), J(L)); assert.deepStrictEqual(J(ON.hatHand(ON.newProfile("free"))), []); assert.deepStrictEqual(J(OFF.hatHand(fresh(OFF))), []);
});

// ---------- 委託 ----------
T("委託只出弄得到的帽子：手上沒有也造不出來就不出；造得出來、有佩佩戴著就會出", () => {
  const asks = P => { const out = new Set(); for (let i = 0; i < 60; i++) { P.daily = null; ON.dailyCommissions(P, ON.addDays(DAY, i)).forEach(c => { const n = c.need && c.need.帽子; if (typeof n === "string") out.add(n); }); } return [...out]; };
  const P = open(ON, fresh(), "巫師帽", "皇冠"); assert.deepStrictEqual(asks(P).filter(ON.isUsedHat), []);
  assert.ok(asks(bag(P, 9, 9)).includes("皇冠")); P.story.bag = {}; P.pepes[ON.pepeKey(pick({ 帽子: "皇冠" }))] = { n: 1, s: 1, d: DAY }; const a = asks(P); assert.ok(a.includes("皇冠") && !a.includes("巫師帽"));
  assert.strictEqual(ON.needSatisfiable(P, { kind: "line", need: { 帽子: "巫師帽" } }), false);
});

// ---------- 九頂 ----------
T("九頂：手上和頭上都壞了才能再拿，給的是補滿壹頂；別人送的不會被蓋掉", () => {
  const P = open(ON, fresh(), CAP), it = ON.capItems()[0], enough = Q => { const n = ON.NUM.caps; Q.cellar.how = Object.fromEntries(Array.from({ length: n.talk }, (_, i) => ["f" + i, { talk: DAY }])); Q.caps.talk = Array.from({ length: n.talk }, (_, i) => "f" + i); }, ctx = { day: DAY, stocks: null, loss: null };
  assert.strictEqual(it.deed, "talk"); enough(P); assert.strictEqual(ON.capCheck(P, ctx).length, 1); const k = make(ON, P, CAP).key; assert.strictEqual(ON.hatCount(P, CAP).hand, 0);
  enough(P); assert.strictEqual(ON.capCheck(P, ctx).length, 0, "頭上那頂還能用"); assert.strictEqual(ON.capProgress(P, CAP_ID, ctx).ready, true);
  const x = P.hats.list.find(y => y.on === k); x.d = 0; assert.strictEqual(ON.capCheck(P, ctx).length, 1); assert.strictEqual(x.d, 100, "補滿壞的那頂"); assert.strictEqual(sum(ON, P), 1);
  const Q = fresh(); ON.hatAdd(Q, CAP, 50); ON.hatAdd(Q, CAP, 50); enough(Q); assert.strictEqual(ON.capCheck(Q, ctx).length, 1, "第壹次做到壹定給"); assert.strictEqual(ON.hatCount(Q, CAP).hand, 3);
});
T("九頂剩最後壹次：剩 1～50% 花帽布 1 還能做最後壹隻；連做兩次、沒有帽布、壞了的都擋；別種帽子不行", () => {
  const P = bag(open(ON, fresh(), CAP, "皇冠"), 2), can = () => ON.canMake(P, pick({ 帽子: CAP })), row = () => ON.hatList(P, CAP).filter(x => x.on === null)[0];
  const a = ON.hatAdd(P, CAP); const k1 = make(ON, P, CAP).key; assert.strictEqual(a.d, 100 - H.make); assert.strictEqual(ON.hatHave(P).cloth, 2, "51% 以上照舊，不用帽布"); assert.strictEqual(ON.hatOf(P, k1).last, false);
  assert.deepStrictEqual(J([can().ok, can().reason.includes("先拿下來")]), [false, true], "戴在頭上：叫人先拿下來"); assert.ok(ON.swapHat(P, k1, "沒有").ok); assert.strictEqual(a.d, 50);
  assert.deepStrictEqual(J([row().d, row().to, row().last, row().again]), [50, null, false, { cloth: H.lastCloth, ok: true }], "剛好 50% 也算"); assert.ok(can().ok);
  P.story.bag = {}; assert.strictEqual(can().ok, false); assert.ok(can().reason.includes("帽布 1") && can().reason.includes("還差 1")); assert.strictEqual(row().again.ok, false); const none = make(ON, P, CAP); assert.strictEqual(none.noHat, CAP); assert.strictEqual(a.d, 50, "沒有帽布：不會用掉"); bag(P, 2);
  const bad = make(ON, P, CAP, 100); if (bad.failed) assert.strictEqual(ON.hatHave(P).cloth, 2, "做壞不收帽布");
  const k2 = make(ON, P, CAP).key; assert.strictEqual(ON.fromKey(k2).帽子, CAP); assert.strictEqual(ON.hatHave(P).cloth, 1); const on = ON.hatOf(P, k2); assert.ok(on.last && on.d > 0 && on.again === null && on.to === null && on.never && !on.fix, "不是 0%，不能修、不能再做");
  assert.ok(ON.swapHat(P, k2, "沒有").ok, "可以拿下來"); assert.ok(row().last); assert.strictEqual(can().ok, false); assert.ok(can().reason.includes("剩最後壹次")); assert.strictEqual(ON.hatHave(P).cloth, 1); assert.strictEqual(make(ON, P, CAP).noHat, CAP);
  assert.ok(ON.swapHat(P, ON.pepeKey(pick()), CAP).ok, "可以換給別隻"); assert.ok(ON.hatOf(P, ON.pepeKey(pick({ 帽子: CAP }))).last); assert.ok(ON.hatOf(reload(ON, P), ON.pepeKey(pick({ 帽子: CAP }))).last, "重讀還在");
  ON.hatAdd(P, "皇冠", 49); assert.strictEqual(ON.canMake(P, pick({ 帽子: "皇冠" })).ok, false); assert.strictEqual(ON.hatList(P, "皇冠")[0].again, null);
  const Q = bag(open(ON, fresh(), CAP), 2); [0, 1, 51].forEach(d => ON.hatAdd(Q, CAP, d)); assert.deepStrictEqual(J(ON.hatList(Q, CAP).map(x => [x.d, x.to, !!x.again])), [[51, 1, false], [1, null, true], [0, null, false]]); assert.strictEqual(ON.hatFor(Q, CAP).d, 51, "不用花帽布的先用");
  P.hats.list = []; P.pepes = {}; P.limited.stock = {}; assert.ok(/手上沒有.*要再拿壹頂/.test(ON.capOut(P, CAP)), "送走了：不說材料用完"); ON.hatAdd(P, CAP, 0); assert.ok(ON.capOut(P, CAP).includes("壞了")); assert.strictEqual(can().ok, false);
});
T("九頂剩最後壹次：不算還能用，再做到就多壹頂新的，舊的留著；用出壹招壹定壞", () => {
  const P = bag(open(ON, fresh(), CAP), 1), ctx = { day: DAY, stocks: null, loss: null }, again = () => { P.cellar.how = {}; P.caps.talk = ["a", "b", "c"]; return ON.capCheck(P, ctx).length; };
  P.limited.got[CAP_ID] = DAY; const a = ON.hatAdd(P, CAP, 50), k = make(ON, P, CAP).key; assert.ok(a.last); assert.strictEqual(ON.hatAlive(P, CAP), 0); assert.strictEqual(ON.capProgress(P, CAP_ID, ctx).alive, 0);
  assert.strictEqual(again(), 1); assert.strictEqual(sum(ON, P), 2, "多壹頂，不是把那頂補滿"); assert.deepStrictEqual(J(ON.hatList(P, CAP).map(x => [x.d === 100, x.last])), [[true, false], [false, true]]); assert.strictEqual(again(), 0, "新的還能用，不再給");
  assert.strictEqual(ON.hatSpend(P, ON.hatList(P, CAP)[0].id), null, "不是剩最後壹次的不歸這支管"); const r = ON.hatSpend(P, a.id); assert.deepStrictEqual(J(r), { name: CAP, from: 1, to: 0, last: true, noFix: true }, "結算 got.worn 的壹筆"); assert.strictEqual(ON.hatOf(P, k).d, 0); assert.strictEqual(ON.hatOf(P, k).last, false); assert.strictEqual(ON.hatSpend(P, a.id), null);
  P.hats.list.find(x => x.d === 100).d = 0; assert.strictEqual(again(), 1); assert.strictEqual(sum(ON, P), 2, "都壞了：補滿壹頂");
  { const S = bag(open(ON, fresh(), CAP), 1), give = () => { S.cellar.how = {}; S.caps.talk = ["a", "b", "c"]; return ON.capCheck(S, ctx)[0]; }; S.limited.got[CAP_ID] = DAY; ON.hatAdd(S, CAP, 100); const key = make(ON, S, CAP).key; S.hats.list[0].d = 0;
    assert.strictEqual(give().on, key, "補滿的是頭上那頂：卡片不能叫人去手作坊戴上"); assert.strictEqual(ON.hatsInHand(S, CAP).length, 0); S.hats.list[0].d = 0; ON.hatAdd(S, CAP, 0); assert.strictEqual(give().on, undefined, "手上也有壞的：先補手上那頂"); }
});
T("送禮：剩最後壹次跟著走，送來送去不會變回能做", () => {
  const A = bag(open(ON, fresh(), CAP), 1), B = fresh(); ON.hatAdd(A, CAP, 30); const k = make(ON, A, CAP).key, g = ON.takeGift(A, { kind: "pepe", key: k }).gift; assert.strictEqual(g.last, true); assert.strictEqual(ON.cleanGiftItem(J(g)).last, true);
  ON.putGift(B, J(g), DAY); assert.ok(ON.hatOf(B, k).last); assert.ok(!("last" in ON.cleanGiftItem({ kind: "pepe", key: k, hat: 40 }))); ON.putGift(B, { kind: "pepe", key: ON.pepeKey(pick({ 帽子: "皇冠" })), hat: 40, last: true }, DAY); assert.strictEqual(ON.hatOf(B, ON.pepeKey(pick({ 帽子: "皇冠" }))).last, false, "別種帽子沒有這回事");
});

// ---------- 隨便走 ----------
T("隨便走 1,500 步：每壹步以後，帽子總數只照寫明的變", () => {
  const seed = ON.mulberry32(20261224), pickOf = a => a[Math.floor(seed() * a.length)]; ON.setRng(ON.mulberry32(7));
  let P = open(ON, fresh(), "皇冠", "巫師帽", CAP), Q = fresh(); const seen = {};
  for (let i = 0; i < 1500; i++) {
    P.insp = 999; P.sanity = 90; P.dark = false; P.quirks = []; P.bout = null; bag(P, 3, seed() < 0.5 ? 1 : 0);
    const before = sum(ON, P), other = sum(ON, Q), hats0 = P.unlocked.帽子.length, keys = Object.keys(P.pepes), act = pickOf(["craft", "make", "make", "make", "fuse", "gift", "back", "mend", "wear", "load", "cap", "unlock", "swap", "swap"]); let want = 0, wantQ = 0;
    if (act === "craft") want = ON.craftHat(P, pickOf(P.unlocked.帽子)).ok ? 1 : 0;
    if (act === "make") { const hat = pickOf(P.unlocked.帽子), r = make(ON, P, hat, 1 + Math.floor(seed() * 100), { pick: { 顏色: pickOf(["紅", "綠"]), 姿勢: pickOf(["站著", "坐著"]) } }); if (r.failed) assert.ok(!ON.isUsedHat(ON.fromKey(r.key).帽子)); }
    if (act === "fuse" && keys.length > 1) { P.day.fusions = 0; P.day.pairs = {}; const f = ON.startFusion(P, { kind: "pepe", key: pickOf(keys) }, { kind: "pepe", key: pickOf(keys) }, { noHat: seed() < 0.3 }); if (f.ok) ON.finishMake(P, f.child, { natural: 1 + Math.floor(seed() * 100), fusion: { blood: 0, fixed: f.fixed } }); }
    if (act === "gift" && keys.length) { const g = ON.takeGift(P, { kind: "pepe", key: pickOf(keys) }); if (g.ok) { ON.putGift(Q, g.gift, DAY); if ("hat" in g.gift) { want = -1; wantQ = 1; } } }
    if (act === "back" && Object.keys(Q.pepes).length) { const g = ON.takeGift(Q, { kind: "pepe", key: pickOf(Object.keys(Q.pepes)) }); if (g.ok) { ON.putGift(P, g.gift, DAY); if ("hat" in g.gift) { want = 1; wantQ = -1; } } }
    if (act === "mend" && P.hats.list.length) ON.mendHat(P, pickOf(P.hats.list).id, null, pickOf(["cloth", "clasp"]));
    if (act === "wear" && P.hats.list.length) { const x = pickOf(P.hats.list); x.d = Math.max(0, x.d - 20); }
    if (act === "swap" && keys.length) { const key = pickOf(keys), L = ON.swapList(P, key), t = pickOf(L.hats), made = ON.codexCount(P), n = Object.values(P.pepes).reduce((a, e) => a + e.n, 0); if (seed() < 0.3) P.pepes[key].nm = "名" + i; if (t) { const r = ON.swapHat(P, key, t.hat, { id: t.id }); if (!r.ok && r.names) assert.ok(ON.swapHat(P, key, t.hat, { id: t.id, keep: pickOf(r.names) }).ok); else assert.ok(r.ok, r.reason); } assert.strictEqual(ON.codexCount(P), made, "換帽子圖鑑不變"); assert.strictEqual(Object.values(P.pepes).reduce((a, e) => a + e.n, 0), n, "佩佩不會變多變少"); }
    if (act === "load") P = reload(ON, P);
    if (act === "cap") { const dead = P.hats.list.some(x => x.hat === CAP && x.d <= 0); P.cellar.how = {}; P.caps.talk = ["a", "b", "c"]; const g = ON.capCheck(P, { day: DAY, stocks: null, loss: null }).length; want = g && !dead ? 1 : 0; }
    if (act === "unlock" && seed() < 0.05) { const h = pickOf(used.filter(x => !ON.isCapMat(x) && !P.unlocked.帽子.includes(x))); if (h) ON.grantOption(P, "帽子", h, "x"); }
    if (act !== "cap") want += (P.unlocked.帽子.length - hats0) * H.unlock; // 這壹步解開的（融合突變、大成功送的也算）
    assert.strictEqual(sum(ON, P) - before, want, `第 ${i} 步 ${act}`); assert.strictEqual(sum(ON, Q) - other, wantQ, `第 ${i} 步 ${act}（對方）`); if (i % 60 === 0) tidy(ON, P); seen[act] = (seen[act] || 0) + 1;
  }
  tidy(ON, P); tidy(ON, Q); ON.setRng(null); assert.ok(Object.keys(seen).length === 11 && Object.keys(P.pepes).length > 20);
});

console.log(`${pass} passed, ${fail} failed（帽子要素材、壹頂壹頂記）`);
process.exit(fail ? 1 : 0);
