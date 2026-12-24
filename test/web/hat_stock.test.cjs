// 手作坊的帽子庫存（web/src/rooms/workshop/workshop_stock.js，決定 0231）：按「做」會用哪一頂、要不要先造、做不了的原因；總開關沒開跟以前一樣
const assert = require("assert");
const any = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => "" : k === "length" ? 0 : k === Symbol.iterator ? [][Symbol.iterator] : any()), set: () => true, apply: () => any(), construct: () => any() }); // 載入畫面的檔要有 document：給一個什麼都收的
global.document = any(); global.window = global.window || any(); global.matchMedia = () => ({ matches: false, addEventListener() {} });
let n = 0; const T = (name, f) => { f(); n++; console.log("  ✓ " + name); };
Promise.all(["web/src/rooms/workshop/workshop_stock.js", "web/src/core/ui_core.js", "shared/core/config.js", "shared/core/logic.js", "shared/social/hatcraft.js", "web/src/core/ui_dom.js"].map(f => import("../../" + f))).then(([S, C, K, L, H, D]) => {
  C.setSave(L.newSave()); C.SAVE.profiles.challenge = L.newProfile("challenge"); C.useProfile("challenge");
  const P = C.P, bag = P.story.bag, pick = Object.assign({}, P.wsPick, { 帽子: "皇冠" }), mats = (cloth, clasp) => { bag[H.HAT_MATS.cloth] = cloth; bag[H.HAT_MATS.clasp] = clasp; };
  const hand = (...ds) => { P.hats.list = []; P.limited.stock = {}; ds.forEach(d => H.hatAdd(P, "皇冠", d)); D.UI.wsHat = null; };
  P.insp = 50; if (!P.unlocked.帽子.includes("皇冠")) P.unlocked.帽子.push("皇冠");
  K.NUM.hats.open = false; T("總開關關著、不用記的帽子：沒有庫存，手作坊照舊", () => { assert.strictEqual(S.makePlan(pick), null); K.NUM.hats.open = true; assert.strictEqual(S.makePlan(Object.assign({}, pick, { 帽子: "棒球帽" })), null); });
  T("手上有：用剩最少但還夠的，寫做完剩多少；挑了就用挑的", () => {
    hand(100, 60, 10); const a = S.makePlan(pick); assert.deepStrictEqual([a.way, a.from, a.to], ["use", 60, 10]);
    D.UI.wsHat = { name: "皇冠", id: P.hats.list[0].id }; const b = S.makePlan(pick); assert.deepStrictEqual([b.from, b.to], [100, 50]);
    D.UI.wsHat = { name: "巫師帽", id: P.hats.list[0].id }; assert.strictEqual(S.makePlan(pick).from, 60, "挑的是別種帽子就不算");
  });
  T("手上沒有、素材夠：先造再做；看的時候不會扣素材", () => {
    hand(); mats(5, 2); const a = S.makePlan(pick); assert.strictEqual(a.way, "craft"); assert.ok(a.can.ok);
    assert.deepStrictEqual(H.hatHave(P), { cloth: 5, clasp: 2 }); assert.strictEqual(P.hats.list.length, 0); assert.ok(!P.limited.stock.皇冠);
    P.insp = 0; assert.ok(!S.makePlan(pick).can.ok, "靈感不夠就不能造了做"); P.insp = 50;
    assert.ok(S.readyHat(S.makePlan(pick), "皇冠").ok); assert.strictEqual(H.hatHave(P).cloth, 3); assert.strictEqual(S.makePlan(pick).way, "use");
  });
  T("手上有磨到的：先修好再做，帽布夠用帽布，沒有帽布才用帽扣，看的時候不會扣", () => {
    hand(20, 0); mats(5, 2); let a = S.makePlan(pick); assert.deepStrictEqual([a.way, a.by, a.was, a.to], ["fix", "cloth", 20, 50]); assert.ok(a.can.ok);
    mats(0, 2); a = S.makePlan(pick); assert.deepStrictEqual([a.way, a.by], ["fix", "clasp"]); assert.deepStrictEqual(H.hatHave(P), { cloth: 0, clasp: 2 }); assert.deepStrictEqual(P.hats.list.map(x => x.d), [20, 0]);
    P.insp = 0; assert.ok(!S.makePlan(pick).can.ok, "靈感不夠就不能修了做"); P.insp = 50;
    assert.ok(S.readyHat(a, "皇冠").ok); assert.strictEqual(H.hatHave(P).clasp, 1); const b = S.makePlan(pick); assert.deepStrictEqual([b.way, b.from, b.to], ["use", 100, 50]);
  });
  T("鴨舌帽剩不到壹半：花帽布再做最後壹隻，做完剩最後壹次；帽布不夠寫還差幾塊；剩最後壹次的不能再做", () => {
    const cap = K.LIMITED_ITEMS.find(x => x.from === "deed").opt, cp = Object.assign({}, pick, { 帽子: cap }); if (!P.unlocked.帽子.includes(cap)) P.unlocked.帽子.push(cap);
    P.hats.list = []; P.limited.stock = {}; H.hatAdd(P, cap, 45); D.UI.wsHat = null; mats(5, 0); let a = S.makePlan(cp); assert.deepStrictEqual([a.way, a.from, a.last, a.cloth], ["use", 45, true, K.NUM.hats.lastCloth]);
    mats(0, 3); a = S.makePlan(cp); assert.strictEqual(a.way, "no", "鴨舌帽不能用帽扣修"); assert.strictEqual(a.why, `再做壹隻還差帽布 ${K.NUM.hats.lastCloth}`);
    mats(5, 5); P.hats.list[0].last = 1; P.hats.list[0].d = 1; a = S.makePlan(cp); assert.deepStrictEqual([a.way, a.why], ["no", "剩最後壹次的不能拿來做"]);
  });
  T("手上沒有、戴在頭上的還能用：先說從頭上拿；受傷的那隻不算", () => {
    P.hats.list = []; P.limited.stock = {}; D.UI.wsHat = null; mats(0, 0); const id = H.hatAdd(P, pick.帽子).id, on = L.finishMake(P, Object.assign({}, pick, { 顏色: "紅" }), { natural: 20, hat: id }).key;
    P.hats.list.filter(x => x.on === on).forEach(x => { x.d = 100; }); let a = S.makePlan(pick); assert.strictEqual(a.way, "no"); assert.ok(a.why.includes("頭上"), a.why);
    P.injured = { [on]: "2099-01-01" }; a = S.makePlan(pick); assert.ok(!a.why.includes("頭上"), a.why); P.injured = {}; delete P.pepes[on]; P.hats.list = [];
  });
  T("別人送的、自己沒解開的：不能造、不能做，磨到的看得到、可以修；解開過的、沒有的不畫", () => {
    const g = "巫師帽", had = P.unlocked.帽子.includes(g); P.unlocked.帽子 = P.unlocked.帽子.filter(x => x !== g); P.hats.list = []; P.limited.stock = {}; mats(2, 0);
    assert.strictEqual(S.giftBox(g, {}), null, "沒有這頂"); const on = L.pepeKey(Object.assign({}, pick, { 帽子: g })); P.pepes[on] = { n: 1 }; P.hats.list.push({ id: ++P.hats.seq, hat: g, d: 0, on });
    assert.strictEqual(S.hatStock(g), null); assert.ok(S.giftBox(g, {}), "戴在頭上的壞了"); const r = H.hatList(P, g)[0]; assert.ok(r.on === on && H.mendHat(P, r.id, r.on, "cloth").ok, "沒解開也修得好"); assert.strictEqual(H.hatList(P, g)[0].d, 100);
    P.unlocked.帽子.push(g); assert.strictEqual(S.giftBox(g, {}), null, "解開了走原本那條"); if (!had) P.unlocked.帽子.pop(); delete P.pepes[on]; P.hats.list = [];
  });
  T("做不了：寫還差幾塊；修比造便宜，就寫修還差的", () => { hand(); mats(0, 0); let a = S.makePlan(pick); assert.strictEqual(a.way, "no"); assert.strictEqual(a.why, `造壹頂還差帽布 ${H.hatNeed(P, "皇冠").cloth}`); hand(20); a = S.makePlan(pick); assert.strictEqual(a.way, "no"); assert.strictEqual(a.why, `修好還差帽布 ${K.NUM.hats.mend}`); });
  console.log(`hat_stock.test：${n} 過，0 沒過`); process.exit(0);
}).catch(e => { console.error(e); process.exit(1); });
