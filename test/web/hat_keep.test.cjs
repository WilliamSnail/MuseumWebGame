// 融合的「小孩不要用我的帽子」（web/src/panels/ui_hatkeep.js，決定 0231）：什麼時候有開關、開著真的不用手上的帽子
const assert = require("assert");
const any = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => "" : k === "length" ? 0 : k === Symbol.iterator ? [][Symbol.iterator] : any()), set: () => true, apply: () => any(), construct: () => any() }); // 載入畫面的檔
global.document = any(); global.window = global.window || any(); global.matchMedia = () => ({ matches: false, addEventListener() {} });
let n = 0; const T = (name, f) => { f(); n++; console.log("  ✓ " + name); };
Promise.all(["web/src/panels/ui_hatkeep.js", "web/src/core/ui_core.js", "shared/core/config.js", "shared/core/logic.js", "shared/social/hatcraft.js", "shared/core/systems.js"].map(f => import("../../" + f))).then(([K, C, F, L, H, S]) => {
  C.setSave(L.newSave()); C.SAVE.profiles.challenge = L.newProfile("challenge"); C.useProfile("challenge");
  const P = C.P, key = (c, hat) => L.pepeKey({ 稀有度: "普通", 心情: "開心", 顏色: c, 帽子: hat, 姿勢: "站著" }), a = key("綠", "皇冠"), a2 = key("紅", "皇冠"), bare = key("紅", "棒球帽");
  const cap = F.LIMITED_ITEMS.find(x => x.from === "deed").opt;
  F.NUM.hats.open = false; T("總開關關著：什麼都不放，開關也不算數", () => { assert.strictEqual(K.keepHats([a, a2]), null); assert.strictEqual(K.hatKeepRow([a, a2], true, () => {}), null); assert.strictEqual(K.keepOn([a, a2], true), false); });
  F.NUM.hats.open = true;
  T("爸媽戴的不會用到手上的（棒球帽、鴨舌帽）：不放", () => assert.strictEqual(K.keepHats([bare, key("綠", cap)]), null));
  T("手上沒有能用的（沒有、剩太少）：只寫壹句，開關不算數", () => {
    P.hats.list = []; P.limited.stock = {}; assert.deepStrictEqual(K.keepHats([a, bare]), { can: [], no: ["皇冠"] }); assert.strictEqual(K.keepOn([a, bare], true), false);
    H.hatAdd(P, "皇冠", F.NUM.hats.make - 1); assert.deepStrictEqual(K.keepHats([a, bare]).can, []);
  });
  T("手上有：有開關，兩個都戴同壹種只算壹種", () => { H.hatAdd(P, "皇冠"); assert.deepStrictEqual(K.keepHats([a, a2]), { can: ["皇冠"], no: [] }); assert.strictEqual(K.keepOn([a, a2], true), true); assert.strictEqual(K.keepOn([a, a2], false), false); });
  T("爸媽都戴皇冠：開著融合很多次，小孩都沒有皇冠；關著會有", () => {
    [a, a2].forEach(k => { P.pepes[k] = { n: 1 }; }); const go = on => { let hit = 0; for (let i = 0; i < 40; i++) { P.day.fusions = 0; P.day.pairs = {}; P.insp = 999; const f = S.startFusion(P, { kind: "pepe", key: a }, { kind: "pepe", key: a2 }, { noHat: K.keepOn([a, a2], on) }); assert.ok(f.ok, f.reason); if (f.child.帽子 === "皇冠") hit++; } return hit; };
    assert.strictEqual(go(true), 0); assert.ok(go(false) > 0);
  });
  T("自由模式：不放", () => { C.SAVE.profiles.free = L.newProfile("free"); C.useProfile("free"); assert.strictEqual(K.keepHats([a, a2]), null); });
  console.log(`hat_keep.test：${n} 過，0 沒過`); process.exit(0);
}).catch(e => { console.error(e); process.exit(1); });
